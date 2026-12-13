import {
  DEFAULT_ORDER_PAYMENT_METHOD,
  ORDER_PAYMENT_METHODS,
  ORDER_STATUS,
  PAYMENT_STATUS,
} from "../constants";
import type { OrderPaymentMethod } from "../constants";
import { civilDateAndMinutes } from "./delivery-schedule";

/**
 * Reglas puras de Folios (Operación → Folios): el doble check de lo que salió a
 * repartir. Las comparten el Back (validaciones y días en entregar) y el Front
 * (lo que trae prellenado el modal "Confirmar entrega" y los colores de la
 * tabla), así las dos copias dicen lo mismo.
 */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Día civil "YYYY-MM-DD" de un instante en la timezone del negocio. */
export function civilDateOnly(at: Date | string, timeZone: string): string | null {
  const date = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(date.getTime())) return null;
  const { year, month, day } = civilDateAndMinutes(date, timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Días civiles de `from` a `to` (los dos "YYYY-MM-DD"); null si alguno no es fecha. */
export function civilDaysBetween(
  from: string | null | undefined,
  to: string | null | undefined
): number | null {
  const a = DATE_ONLY.exec(from ?? "");
  const b = DATE_ONLY.exec(to ?? "");
  if (!a || !b) return null;
  const start = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  const end = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
  return Math.round((end - start) / 86_400_000);
}

/**
 * Fecha de entrega que propone el modal: la agendada si ya llegó (hoy o antes),
 * porque casi todo se entrega el día que tocaba; si la agendada es futura o el
 * pedido no trae, hoy. Nunca propone una fecha anterior al día en que salió.
 */
export function defaultDeliveredOn(
  scheduledDeliveryDate: string | null | undefined,
  today: string,
  sentOn?: string | null
): string {
  const scheduled = DATE_ONLY.test(scheduledDeliveryDate ?? "") ? (scheduledDeliveryDate as string) : null;
  let proposal = scheduled && scheduled <= today ? scheduled : today;
  if (sentOn && DATE_ONLY.test(sentOn) && proposal < sentOn) proposal = sentOn <= today ? sentOn : today;
  return proposal;
}

/** Forma de pago del pedido si es una de las que ofrece el panel; si no, null. */
export function knownOrderPaymentMethod(value: string | null | undefined): OrderPaymentMethod | null {
  const normalized = (value ?? "").trim().toLowerCase();
  return ORDER_PAYMENT_METHODS.find((method) => method.value === normalized)?.value ?? null;
}

/**
 * Pago que propone el modal: **Pagado** (casi todo se cobra contra entrega) con
 * la forma de pago del pedido, o efectivo si no trae. Un pedido que ya estaba
 * en Parcial conserva Parcial: alguien lo capturó así a propósito.
 */
export function defaultFolioPayment(order: {
  paymentStatus?: string | null;
  paymentMethod?: string | null;
}): { paymentStatus: string; paymentMethod: OrderPaymentMethod } {
  return {
    paymentStatus:
      order.paymentStatus === PAYMENT_STATUS.PARTIAL ? PAYMENT_STATUS.PARTIAL : PAYMENT_STATUS.PAID,
    paymentMethod: knownOrderPaymentMethod(order.paymentMethod) ?? DEFAULT_ORDER_PAYMENT_METHOD,
  };
}

/** Estados desde los que se puede confirmar (o corregir) la entrega de un folio. */
export const FOLIO_CONFIRMABLE_STATUSES: string[] = [
  ORDER_STATUS.NEW,
  ORDER_STATUS.PROCESSING,
  ORDER_STATUS.DELIVERED,
];

export type FolioTone = "confirmed" | "unpaid" | "overdue" | "pending" | "void";

/**
 * Color del renglón: verde = confirmado y pagado; rojo = confirmado sin pagar,
 * parcial o con el importe ajustado a mano (un ajuste nunca cuenta como pagado completo); ámbar = por confirmar con la entrega agendada ya vencida; sin color
 * = por confirmar a tiempo. Cancelados y eliminados salen apagados.
 */
export function folioTone(
  row: {
    status: string;
    paymentStatus?: string | null;
    scheduledDeliveryDate?: string | null;
    deliveryConfirmedAt?: string | Date | null;
    deliveryAdjustment?: string | number | null;
  },
  today: string
): FolioTone {
  if (!FOLIO_CONFIRMABLE_STATUSES.includes(row.status)) return "void";
  if (row.deliveryConfirmedAt) {
    const adjusted = Number(row.deliveryAdjustment || 0) !== 0;
    return row.paymentStatus === PAYMENT_STATUS.PAID && !adjusted ? "confirmed" : "unpaid";
  }
  const scheduled = row.scheduledDeliveryDate ?? "";
  return DATE_ONLY.test(scheduled) && scheduled < today ? "overdue" : "pending";
}

/** Un renglón del pedido tal como lo ve el modal de Folios (lo entregado y lo regresado). */
export interface FolioLineInput {
  /** Cantidad que salió en la nota (lo que había antes de cualquier regreso). */
  originalQuantity: number;
  /** Cantidad que el cliente se quedó: 0 si lo regresó todo; puede pasar de `originalQuantity` si se le entregó de más. */
  deliveredQuantity: number;
  unitPrice: number;
  /** El producto lleva bidón retornable: regresarlo también quita el cargo del envase. */
  carriesContainer?: boolean;
}

const cents = (value: number) => Math.round(value * 100) / 100;

/**
 * Importe de la nota después de los regresos, sin ajuste manual: lo entregado a
 * su precio pactado + envío + bidones de lo que se quedó − descuento. Los
 * bidones parten de los que traía la nota (`containersBaseline`), bajan con
 * los productos que llevan bidón y se regresaron, y con los vacíos que el
 * cliente entregó a cambio (`containersExchanged`). Lo comparten el modal (para
 * mostrar el importe en vivo) y el Back (que es quien lo guarda).
 */
export function folioComputedTotal(input: {
  lines: FolioLineInput[];
  deliveryFee?: number | string | null;
  discount?: number | string | null;
  containersBaseline?: number | null;
  containerUnitPrice: number;
  /** Bidones vacíos que el cliente entregó a cambio: cada uno descuenta su costo. */
  containersExchanged?: number | null;
}): {
  subtotal: number;
  /** Bidones que se cobran después de regresos y cambio. */
  containersCount: number;
  containersFee: number;
  /** Bidones que llevó la entrega (los que se podían dar a cambio). */
  containersAvailable: number;
  /** Bidones a cambio que cuentan (nunca más de los que llevó). */
  containersExchanged: number;
  total: number;
} {
  let subtotal = 0;
  let returnedContainers = 0;
  for (const line of input.lines) {
    subtotal += line.deliveredQuantity * line.unitPrice;
    // Regresado resta bidones; entregado de más los suma.
    if (line.carriesContainer) returnedContainers += line.originalQuantity - line.deliveredQuantity;
  }
  const containersAvailable = Math.max(0, Math.trunc(Number(input.containersBaseline || 0) - returnedContainers));
  const containersExchanged = Math.min(
    containersAvailable,
    Math.max(0, Math.trunc(Number(input.containersExchanged || 0)))
  );
  const containersCount = containersAvailable - containersExchanged;
  const containersFee = containersCount * input.containerUnitPrice;
  const total = subtotal + Number(input.deliveryFee || 0) + containersFee - Number(input.discount || 0);
  return {
    subtotal: cents(subtotal),
    containersCount,
    containersFee: cents(containersFee),
    containersAvailable,
    containersExchanged,
    total: cents(Math.max(total, 0)),
  };
}

/**
 * El importe capturado a mano difiere del calculado (más de medio centavo): es
 * un ajuste y pide nota obligatoria.
 */
export function folioTotalIsAdjusted(computed: number, typed: number | null | undefined): boolean {
  if (typed == null || !Number.isFinite(typed)) return false;
  return Math.abs(cents(typed) - cents(computed)) >= 0.005;
}

/**
 * Importe escrito a mano que baja justo N bidones (N × precio del bidón, sin
 * pasar de los que se están cobrando): el cliente entregó vacíos y el
 * repartidor descontó el importe en lugar de usar "Bidones a cambio". Cuenta
 * como bidones a cambio, no como ajuste: el pago sigue Pagado y el folio verde.
 * Devuelve cuántos bidones más van a cambio (0 si no es ese caso).
 */
export function folioTypedContainerExchange(input: {
  /** Importe calculado con los bidones a cambio que ya traía. */
  computedTotal: number;
  typed: number | null | undefined;
  /** Bidones que todavía se cobran (los que se pueden dar a cambio). */
  containersCount: number;
  containerUnitPrice: number;
}): number {
  const { computedTotal, typed, containersCount, containerUnitPrice } = input;
  if (typed == null || !Number.isFinite(typed) || !(containerUnitPrice > 0)) return 0;
  const diff = cents(computedTotal - typed);
  if (diff <= 0) return 0;
  const count = Math.round(diff / containerUnitPrice);
  if (count < 1 || count > containersCount) return 0;
  return Math.abs(cents(count * containerUnitPrice) - diff) < 0.005 ? count : 0;
}
