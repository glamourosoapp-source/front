import type { FactoryReturn, PosSale, PosSaleItem } from "@/types";
import { FACTORY_RETURN_REASON_LABELS, POS_RETURN_REASON_LABELS } from "@glamouroso/shared/constants";
import type { CustomerReturnTicket } from "@/lib/pos/customer-return";
import type { TicketEmphasis, TicketSettings } from "@glamouroso/shared";
import { ticketFooterLines, ticketHeaderBlock } from "@glamouroso/shared";
import { POS_PAYMENT_METHODS, isPaidOnDelivery, posPaymentMethodLabel } from "@glamouroso/shared/constants";
import { bulkBreakdownParts, type BulkBreakdown } from "@/lib/pos/bulk-breakdown";
import { deliveryTicketLines, isHomeDeliverySale } from "@/lib/pos/delivery-ticket";

/**
 * Ticket térmico en comandos ESC/POS.
 *
 * Se genera en el navegador y se manda al Conector de impresión, que lo escribe en RAW a
 * la impresora USB de la sucursal. Así el ticket sale sin diálogo, como en
 * eleventa, en vez de pasar por la hoja de impresión del navegador.
 *
 * Todo lo que se imprime sale de `TicketSettings` (datos de facturación,
 * tipografía y qué bloques se muestran), ya resuelto por el servidor: default de
 * la organización + override de la sucursal.
 */

const ESC = 0x1b;
const GS = 0x1d;

/** Columnas por ancho de papel: fuente A (12x24) y fuente B (9x17), más angosta. */
const COLUMNS: Record<number, { a: number; b: number }> = {
  58: { a: 32, b: 42 },
  80: { a: 48, b: 64 },
};

/** Separación entre renglones en puntos (`ESC 3 n`). */
const LINE_SPACING_DOTS = { tight: 24, normal: 30, loose: 42 } as const;

/** `GS ! n`: bits altos ancho, bits bajos alto. 0x01 doble alto, 0x11 doble todo. */
const EMPHASIS_BYTES: Record<TicketEmphasis, number> = {
  normal: 0x00,
  large: 0x01,
  xlarge: 0x11,
};

class EscPosBuilder {
  private bytes: number[] = [];
  /**
   * Lo que se va a leer en el papel, renglón por renglón.
   *
   * No se puede sacar de `bytes`: los parámetros de los comandos son bytes
   * imprimibles (`ESC t 2` deja un "t" y un "2" sueltos), así que la vista
   * previa saldría con basura. Se anota aparte, al escribir cada renglón.
   */
  private transcript: string[] = [];
  readonly columns: number;
  /** Tamaño del cuerpo: al que se vuelve tras una línea destacada. */
  private readonly baseSize: number;

  constructor(private readonly settings: TicketSettings) {
    const widths = COLUMNS[settings.paperWidthMm] ?? COLUMNS[80];
    const smallFont = settings.fontSize === "small";
    this.columns = smallFont ? widths.b : widths.a;
    this.baseSize = settings.fontSize === "large" ? 0x01 : 0x00;
  }

  raw(...values: number[]): this {
    this.bytes.push(...values);
    return this;
  }

  /** Bloque ya armado (el logo rasterizado): se copia byte a byte, sin spread. */
  rawBytes(values: Uint8Array): this {
    for (const value of values) this.bytes.push(value);
    return this;
  }

  /**
   * CP850 es la tabla que traen casi todas las térmicas económicas; sin esto los
   * acentos y la ñ salen como basura. Los caracteres fuera de la tabla se
   * transliteran a su versión sin acento antes de codificar.
   */
  text(value: string): this {
    const normalized = EscPosBuilder.plain(value);
    for (let i = 0; i < normalized.length; i += 1) {
      this.bytes.push(normalized.charCodeAt(i) & 0xff);
    }
    return this;
  }

  static plain(value: string): string {
    return value
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      // La apertura de exclamación y de interrogación no existe en ASCII y salía
      // impresa como "?": mejor quitarla, "Gracias!" se lee bien y "?Gracias!" no.
      .replace(/[¡¿]/g, "")
      .replace(/[^\x20-\x7E]/g, "?");
  }

  line(value = ""): this {
    this.transcript.push(EscPosBuilder.plain(value));
    return this.text(value).raw(0x0a);
  }

  init(): this {
    // Reset + tabla de caracteres PC850 (multilingüe latino) + fuente y
    // separación de renglones elegidas en la configuración.
    this.raw(ESC, 0x40).raw(ESC, 0x74, 0x02);
    this.raw(ESC, 0x4d, this.settings.fontSize === "small" ? 0x01 : 0x00);
    this.raw(ESC, 0x33, LINE_SPACING_DOTS[this.settings.lineSpacing]);
    return this.size("normal");
  }

  align(mode: "left" | "center" | "right"): this {
    const value = mode === "center" ? 1 : mode === "right" ? 2 : 0;
    return this.raw(ESC, 0x61, value);
  }

  bold(on: boolean): this {
    return this.raw(ESC, 0x45, on ? 1 : 0);
  }

  /** Impresión en negativo (blanco sobre negro): la franja de DEVOLUCIÓN. */
  invert(on: boolean): this {
    return this.raw(GS, 0x42, on ? 1 : 0);
  }

  /** Tamaño de una línea destacada; "normal" vuelve al tamaño del cuerpo. */
  size(mode: TicketEmphasis): this {
    const value = mode === "normal" ? this.baseSize : EMPHASIS_BYTES[mode];
    return this.raw(GS, 0x21, value);
  }

  separator(): this {
    return this.line(this.settings.separatorChar.repeat(this.columns));
  }

  /** Etiqueta a la izquierda e importe a la derecha, rellenando con espacios. */
  row(left: string, right: string): this {
    const room = this.columns - right.length;
    const label = left.length > room ? `${left.slice(0, Math.max(0, room - 1))} ` : left;
    return this.line(`${label.padEnd(Math.max(0, room))}${right}`);
  }

  /**
   * Código de barras del folio (CODE39, función A).
   *
   * CODE39 solo admite mayúsculas, dígitos y `- . $ / + %`: el folio
   * (`SUC01-20260912-0007`) entra tal cual, y cualquier otro carácter se
   * descarta para no mandar a la impresora un código que no puede dibujar.
   */
  barcode(value: string): this {
    const data = EscPosBuilder.plain(value)
      .toUpperCase()
      .replace(/[^0-9A-Z\-. $/+%]/g, "");
    if (!data) return this;
    this.raw(GS, 0x68, 60); // alto en puntos
    this.raw(GS, 0x77, this.settings.paperWidthMm === 58 ? 0x02 : 0x03); // ancho de módulo
    this.raw(GS, 0x48, 0x02); // texto legible debajo
    this.raw(GS, 0x6b, 0x04); // m = 4: CODE39, terminado en NUL
    this.text(data).raw(0x00);
    this.transcript.push(data);
    return this;
  }

  /**
   * Pulso que abre el cajón de dinero (`ESC p m t1 t2`).
   *
   * El cajón va conectado a la impresora térmica y solo se abre cuando ella le
   * manda este pulso. Eleventa lo mandaba en cada venta; la caja nueva no, y en
   * las sucursales el cajón se quedaba cerrado. Se manda a los dos pines (2 y 5)
   * porque cada cajón viene cableado a uno u otro y el pin libre lo ignora.
   * 25 y 250 (×2 ms) son los tiempos de fábrica de Epson, que aceptan las
   * POS-80C, XP-80C y GTP de las sucursales.
   */
  openDrawer(): this {
    return this.raw(ESC, 0x70, 0x00, 0x19, 0xfa).raw(ESC, 0x70, 0x01, 0x19, 0xfa);
  }

  /** Avance configurado y corte (si la impresora de la sucursal lo tiene). */
  feedAndCut(): this {
    for (let i = 0; i < this.settings.feedLines; i += 1) this.raw(0x0a);
    if (this.settings.cutPaper) this.raw(GS, 0x56, 0x42, 0x00);
    return this;
  }

  build(): Uint8Array {
    return new Uint8Array(this.bytes);
  }

  /** El ticket como texto, con las columnas reales del rollo. */
  preview(): string {
    return this.transcript.join("\n");
  }
}

function money(value: string | number | null | undefined): string {
  return `$${Number(value ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function quantity(value: string | number): string {
  const amount = Number(value ?? 0);
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

/** Desglose del granel, un tramo por renglón: "1 bidon x $178.00", "1 garrafa 5 L x $57.00". */
function breakdownLines(item: PosSaleItem): string[] {
  return bulkBreakdownParts(item.pricingBreakdown as BulkBreakdown | null | undefined, money, quantity).map(
    (part) => `  ${part.replace("bidón", "bidon").replace("×", "x")}`
  );
}

export interface BuildTicketOptions {
  reprint?: boolean;
  /**
   * Abrir el cajón de dinero antes de imprimir. Va en cada venta nueva (como
   * hacía eleventa) y en la impresión de prueba; nunca en una reimpresión, que
   * no mueve dinero.
   */
  openDrawer?: boolean;
  /** Nombre a imprimir cuando la venta no tiene cliente (configurable). */
  walkInCustomerName?: string;
  /** Logo ya rasterizado en comandos ESC/POS (ver `logo-raster.ts`). */
  logo?: Uint8Array | null;
}

/** Un ejemplar del ticket; `copyLabel` marca las copias para la sucursal. */
function appendTicket(
  builder: EscPosBuilder,
  sale: PosSale,
  settings: TicketSettings,
  options: BuildTicketOptions,
  copyLabel: string | null
): void {
  const items = sale.items ?? [];
  const header = ticketHeaderBlock(settings, sale.branch ?? null);

  builder.init().align("center");
  if (settings.logoPosition === "header" && options.logo?.length) builder.rawBytes(options.logo);

  builder.bold(true).size(settings.headerSize);
  builder.line(header.title);
  builder.size("normal").bold(false);
  for (const headerLine of header.lines) builder.line(headerLine);
  builder.separator();

  // Venta a domicilio: la franja dice que esta mercancía no sale de la tienda.
  if (isHomeDeliverySale(sale)) {
    builder.align("center").bold(true).invert(true).size("large");
    builder.line(" VENTA A DOMICILIO ");
    builder.invert(false).size("normal").bold(false);
  }

  builder.align("left");
  builder.line(`Ticket: ${sale.ticketNumber}`);
  builder.line(
    `Fecha: ${new Date(sale.soldAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}`
  );
  if (settings.showCashier && sale.cashier?.name) builder.line(`Le atiende: ${sale.cashier.name}`);
  if (settings.showCustomer) {
    builder.line(`Cliente: ${sale.customer?.name || options.walkInCustomerName || "Mostrador"}`);
  }
  if (options.reprint) builder.line("** REIMPRESION **");
  if (copyLabel) builder.line(copyLabel);
  const delivery = deliveryTicketLines(sale);
  if (delivery.length) {
    builder.separator();
    for (const line of delivery) builder.line(line);
  }
  builder.separator();

  for (const item of items) {
    const code = settings.showItemCodes && item.sku ? `${item.sku} ` : "";
    builder.line(`${code}${item.productName}`);
    const detail = `${quantity(item.quantity)}${item.saleUnit === "liter" ? " L" : ""} x ${money(item.unitPrice)}`;
    builder.row(`  ${detail}`, money(item.total));
    if (settings.showBreakdown) {
      for (const part of breakdownLines(item)) builder.line(part);
    }
  }

  builder.separator();
  if (Number(sale.discount) > 0) {
    builder.row("Subtotal", money(sale.subtotal));
    builder.row("Descuento", `-${money(sale.discount)}`);
  }

  builder.bold(true).size(settings.totalSize);
  builder.row("TOTAL", money(sale.total));
  builder.size("normal").bold(false);
  if (isPaidOnDelivery(sale.paymentMethod)) {
    // Va siempre, aunque el detalle de pago esté apagado: el repartidor cobra con este papel.
    builder.bold(true).row("POR COBRAR AL ENTREGAR", money(sale.total));
    builder.bold(false);
  } else if (settings.showPaymentDetail) {
    // Con tarjeta o transferencia no hay cambio que verificar: va la forma de pago.
    if (sale.paymentMethod === POS_PAYMENT_METHODS.CASH || !sale.paymentMethod) {
      builder.row("Pago con", money(sale.amountTendered));
      builder.row("Cambio", money(sale.changeAmount));
    } else {
      builder.row("Forma de pago", posPaymentMethodLabel(sale.paymentMethod));
    }
  }
  builder.separator();

  builder.align("center");
  if (settings.logoPosition === "footer" && options.logo?.length) builder.rawBytes(options.logo);
  for (const footerLine of ticketFooterLines(settings)) builder.line(footerLine);
  if (settings.showFolioBarcode) builder.line().barcode(sale.ticketNumber);
  builder.feedAndCut();
}

export function buildTicketEscPos(
  sale: PosSale,
  settings: TicketSettings,
  options: BuildTicketOptions = {}
): Uint8Array {
  const builder = new EscPosBuilder(settings);
  // Primero el cajón, para que abra mientras el ticket sale. Una sola vez
  // aunque se impriman copias.
  // El pago al entregar no mete dinero a la caja: el cajón se queda cerrado.
  if (options.openDrawer && !options.reprint && !isPaidOnDelivery(sale.paymentMethod)) builder.openDrawer();
  // Cada copia se imprime completa y con su propio corte: la primera es del
  // cliente y las siguientes quedan marcadas como copia de la sucursal.
  for (let copy = 0; copy < settings.copies; copy += 1) {
    appendTicket(builder, sale, settings, options, copy === 0 ? null : "** COPIA **");
  }
  return builder.build();
}

/**
 * Vista previa en texto del mismo ticket, para la pantalla de configuración.
 *
 * Solo muestra el primer ejemplar: las copias son idénticas salvo la marca.
 */
export function ticketPreviewText(sale: PosSale, settings: TicketSettings): string {
  const builder = new EscPosBuilder(settings);
  appendTicket(builder, sale, settings, {}, null);
  return builder.preview();
}

/** Columnas que caben con la configuración actual (para dibujar la vista previa). */
export function ticketColumns(settings: TicketSettings): number {
  const widths = COLUMNS[settings.paperWidthMm] ?? COLUMNS[80];
  return settings.fontSize === "small" ? widths.b : widths.a;
}

/**
 * Franja en negativo que marca el papel como devolución: es lo más parecido a
 * una marca de agua que una térmica puede imprimir. Va arriba y abajo para que
 * ningún pedazo del rollo se confunda con un ticket de venta.
 */
function returnBanner(builder: EscPosBuilder): void {
  builder.align("center").bold(true).invert(true).size("xlarge");
  builder.line(" DEVOLUCION ");
  builder.size("large");
  builder.line(" A FABRICA ");
  builder.invert(false).size("normal").bold(false);
}

function appendFactoryReturn(
  builder: EscPosBuilder,
  ret: FactoryReturn,
  settings: TicketSettings,
  options: BuildTicketOptions,
  copyLabel: string
): void {
  const header = ticketHeaderBlock(settings, ret.branch ?? null);
  builder.init();
  returnBanner(builder);
  builder.line();
  builder.bold(true).line(header.title).bold(false);
  builder.separator();

  builder.align("left");
  builder.line(`Folio: ${ret.folio}`);
  builder.line(
    `Fecha: ${new Date(ret.createdAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}`
  );
  if (ret.branch) builder.line(`Sucursal: ${ret.branch.code} ${ret.branch.name}`);
  if (ret.user?.name) builder.line(`Entrega: ${ret.user.name}`);
  if (ret.restockOrderId) builder.line(`Pedido: ${ret.restockOrderId.slice(0, 8).toUpperCase()}`);
  if (options.reprint) builder.line("** REIMPRESION **");
  builder.bold(true).line(copyLabel).bold(false);
  builder.separator();

  for (const item of ret.items) {
    const code = settings.showItemCodes && item.sku ? `${item.sku} ` : "";
    builder.line(`${code}${item.productName}`);
    const detail = `${quantity(item.quantity)}${item.saleUnit === "liter" ? " L" : " pz"} - ${FACTORY_RETURN_REASON_LABELS[item.reason] ?? item.reason}`;
    builder.row(`  ${detail}`, item.total === null ? "" : money(item.total));
  }
  builder.separator();
  builder.bold(true).row("VALOR A PRECIO TIENDA", money(ret.total)).bold(false);
  builder.line("No es venta: no entra a la caja.");
  if (ret.notes) builder.line(`Nota: ${ret.notes}`);
  builder.line();
  builder.line();
  builder.line("______________________________");
  builder.line("Entrega (sucursal)");
  builder.line();
  builder.line();
  builder.line("______________________________");
  builder.line("Recibe (transportista)");
  builder.line();
  returnBanner(builder);
  if (settings.showFolioBarcode) builder.line().barcode(ret.folio);
  builder.feedAndCut();
}

/**
 * Ticket de devolución a fábrica: siempre dos ejemplares, uno se queda en la
 * sucursal y el otro firmado se lo lleva el transportista, sin importar cuántas
 * copias tenga configuradas la venta.
 */
export function buildFactoryReturnEscPos(
  ret: FactoryReturn,
  settings: TicketSettings,
  options: BuildTicketOptions = {}
): Uint8Array {
  const builder = new EscPosBuilder(settings);
  appendFactoryReturn(builder, ret, settings, options, "ORIGINAL - SUCURSAL");
  appendFactoryReturn(builder, ret, settings, options, "COPIA - TRANSPORTISTA");
  return builder.build();
}

/** Franja de la devolución de cliente: igual que la de fábrica, con otro rótulo. */
function customerReturnBanner(builder: EscPosBuilder): void {
  builder.align("center").bold(true).invert(true).size("xlarge");
  builder.line(" DEVOLUCION ");
  builder.size("large");
  builder.line(" DE CLIENTE ");
  builder.invert(false).size("normal").bold(false);
}

function appendCustomerReturn(
  builder: EscPosBuilder,
  ret: CustomerReturnTicket,
  settings: TicketSettings,
  options: BuildTicketOptions,
  copy: "client" | "branch"
): void {
  const header = ticketHeaderBlock(settings, ret.branch);
  const dateTime = (iso: string) =>
    new Date(iso).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });
  builder.init();
  customerReturnBanner(builder);
  builder.line();
  builder.bold(true).line(header.title).bold(false);
  builder.separator();

  builder.align("left");
  builder.line(`Folio: ${ret.returnNumber}`);
  builder.line(`Fecha: ${dateTime(ret.returnedAt)}`);
  builder.line(`Ticket: ${ret.saleTicketNumber}`);
  builder.line(`Compra: ${dateTime(ret.saleSoldAt)}`);
  if (ret.branch) builder.line(`Sucursal: ${ret.branch.code} ${ret.branch.name}`);
  if (ret.cashierName) builder.line(`Atendio: ${ret.cashierName}`);
  builder.line(`Cliente: ${ret.customerName || options.walkInCustomerName || "Mostrador"}`);
  if (options.reprint) builder.line("** REIMPRESION **");
  builder.bold(true).line(copy === "client" ? "ORIGINAL - CLIENTE" : "COPIA - SUCURSAL").bold(false);
  builder.separator();

  for (const item of ret.items) {
    const code = settings.showItemCodes && item.code ? `${item.code} ` : "";
    builder.line(`${code}${item.name}`);
    const unit = item.saleUnit === "liter" ? " L" : " pz";
    const reason = POS_RETURN_REASON_LABELS[item.reason] ?? item.reason;
    builder.row(`  ${quantity(item.quantity)}${unit} - ${reason}`, money(item.total));
    if (copy === "branch") builder.line(item.restock ? "  Regresa al anaquel" : "  Merma");
  }
  builder.separator();
  builder.bold(true).size("large").row("DEVUELTO", money(ret.total)).size("normal").bold(false);
  builder.line(`Se regresa en: ${posPaymentMethodLabel(ret.paymentMethod)}`);
  if (ret.notes) builder.line(`Nota: ${ret.notes}`);
  builder.line();
  if (copy === "branch") {
    builder.line();
    builder.line("______________________________");
    builder.line(`Recibi ${money(ret.total)}`);
    builder.line("Nombre y firma del cliente");
  } else {
    builder.align("center").line("Conserve este comprobante").align("left");
  }
  builder.line();
  customerReturnBanner(builder);
  if (settings.showFolioBarcode) builder.line().barcode(ret.returnNumber);
  builder.feedAndCut();
}

/**
 * Ticket de devolución de cliente: siempre dos ejemplares, el del cliente y el
 * que firma de recibido y se queda en la sucursal. Abre el cajón solo si el
 * dinero sale en efectivo.
 */
export function buildCustomerReturnEscPos(
  ret: CustomerReturnTicket,
  settings: TicketSettings,
  options: BuildTicketOptions = {}
): Uint8Array {
  const builder = new EscPosBuilder(settings);
  if (options.openDrawer && !options.reprint && ret.paymentMethod === POS_PAYMENT_METHODS.CASH) builder.openDrawer();
  appendCustomerReturn(builder, ret, settings, options, "client");
  appendCustomerReturn(builder, ret, settings, options, "branch");
  return builder.build();
}
