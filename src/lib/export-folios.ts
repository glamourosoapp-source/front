import { FOLIO_CONFIRMABLE_STATUSES, civilDateOnly } from "@glamouroso/shared";
import { orderCreatorLabel, orderStatusLabel, paymentMethodLabel, paymentStatusLabel } from "@/constants/orders";
import { businessTimeZone } from "@/lib/business-time";
import {
  BRAND,
  LOGO_ASPECT,
  argb,
  exportFileStamp,
  loadLogoPng,
  triggerDownload,
} from "@/lib/export-orders-list";
import type { FolioRow } from "@/types";

/**
 * Las columnas de la hoja "FOLIOS DE RUTAS" que esta pantalla reemplaza, más
 * "Salió" (los días en entregar se cuentan desde ese día, no desde el pedido) y
 * el desglose de "Cantidad": Productos + Envío + Importe bidones − Descuento +
 * Ajuste = Cantidad.
 */
export const FOLIOS_EXPORT_HEADERS = [
  "Folio",
  "Fecha",
  "Salió",
  "Cliente",
  "Asesor",
  "Productos",
  "Envío",
  "Bidones en pedido",
  "Bidones cobrados",
  "Importe bidones",
  "Bidones a cambio",
  "Descuento",
  "Ajuste",
  "Cantidad",
  "Estatus",
  "Forma de pago",
  "Fecha de entrega",
  "Días en entregar",
  "Nota",
] as const;

const DATE_COLUMNS = [1, 2, 16];
const MONEY_COLUMNS = [5, 6, 9, 11, 12, 13];
const NUMBER_COLUMNS = [0, 7, 8, 10, 17];
/** Columnas que se suman en el renglón Total (dinero y conteos de bidones). */
const SUM_COLUMNS = [5, 6, 7, 8, 9, 10, 11, 12, 13];
const FIRST_SUM_COLUMN = 5;

/** Monto del desglose; null si el servidor todavía no lo manda. */
function money(value: string | number | null | undefined): number | null {
  if (value === undefined) return null;
  return Number(value || 0);
}

/** "YYYY-MM-DD" → fecha de Excel del mismo día civil (exceljs escribe en UTC). */
function excelDate(value: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  return match ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) : null;
}

/** Lo que la hoja llamaba "Estatus": el pago una vez confirmada la entrega. */
export function folioExportStatus(row: FolioRow): string {
  if (!FOLIO_CONFIRMABLE_STATUSES.includes(row.status)) return orderStatusLabel(row.status);
  return row.deliveryConfirmedAt ? paymentStatusLabel(row.paymentStatus) : "Por confirmar";
}

export function folioToExportRow(row: FolioRow, timeZone: string): Array<string | number | Date | null> {
  const confirmed = Boolean(row.deliveryConfirmedAt);
  return [
    row.routeFolio,
    excelDate(civilDateOnly(row.createdAt, timeZone)),
    excelDate(row.sentOn),
    row.customer?.name ?? "",
    orderCreatorLabel(row),
    money(row.subtotal),
    money(row.deliveryFee),
    // Los que llevó la entrega: cobrados + a cambio.
    row.containersCount != null ? row.containersCount + Number(row.deliveryContainersExchanged || 0) : null,
    row.containersCount ?? null,
    money(row.containersFee),
    Number(row.deliveryContainersExchanged || 0),
    money(row.discount),
    Number(row.deliveryAdjustment || 0),
    Number(row.total || 0),
    folioExportStatus(row),
    // Sin confirmar, la forma de pago del pedido todavía es una suposición.
    confirmed && row.paymentMethod ? paymentMethodLabel(row.paymentMethod) : "",
    confirmed ? excelDate(row.deliveredOn) : null,
    row.daysToDeliver,
    row.deliveryNote ?? "",
  ];
}

export async function exportFoliosToXlsx(rows: FolioRow[], scopeLabel: string) {
  const ExcelJS = (await import("exceljs")).default;
  const logoPng = await loadLogoPng(480);
  const timeZone = businessTimeZone();
  const generatedAt = new Date().toLocaleString("es-MX", { timeZone });
  const lastColumn = String.fromCharCode(64 + FOLIOS_EXPORT_HEADERS.length);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Folios", { views: [{ showGridLines: false, state: "frozen", ySplit: 6 }] });
  sheet.columns = [
    { width: 11 },
    { width: 13 },
    { width: 13 },
    { width: 34 },
    { width: 22 },
    { width: 13 },
    { width: 11 },
    { width: 10 },
    { width: 10 },
    { width: 12 },
    { width: 10 },
    { width: 12 },
    { width: 11 },
    { width: 13 },
    { width: 15 },
    { width: 16 },
    { width: 17 },
    { width: 16 },
    { width: 44 },
  ];

  if (logoPng) {
    const imageId = workbook.addImage({ base64: logoPng, extension: "png" });
    sheet.addImage(imageId, {
      tl: { col: 0.2, row: 0.4 },
      ext: { width: 180, height: Math.round(180 / LOGO_ASPECT) },
    });
  }
  sheet.mergeCells(`E2:${lastColumn}2`);
  const title = sheet.getCell("E2");
  title.value = `Folios de rutas — ${scopeLabel}`;
  title.font = { name: "Calibri", size: 16, bold: true, color: { argb: argb(BRAND.navy) } };
  title.alignment = { horizontal: "right", vertical: "middle" };
  sheet.mergeCells(`E3:${lastColumn}3`);
  const subtitle = sheet.getCell("E3");
  subtitle.value = `Generado: ${generatedAt} · ${rows.length} ${rows.length === 1 ? "folio" : "folios"}`;
  subtitle.font = { name: "Calibri", size: 10, color: { argb: argb(BRAND.textMuted) } };
  subtitle.alignment = { horizontal: "right", vertical: "middle" };
  sheet.getRow(2).height = 22;

  sheet.mergeCells(`A5:${lastColumn}5`);
  sheet.getCell("A5").fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(BRAND.yellow) } };
  sheet.getRow(5).height = 4;

  const headerRow = sheet.getRow(6);
  FOLIOS_EXPORT_HEADERS.forEach((header, index) => {
    const cell = headerRow.getCell(index + 1);
    cell.value = header;
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(BRAND.navy) } };
    cell.alignment = {
      vertical: "middle",
      horizontal: MONEY_COLUMNS.includes(index) || NUMBER_COLUMNS.includes(index) ? "right" : "left",
      wrapText: true,
    };
  });
  headerRow.height = 30;

  rows.forEach((item, index) => {
    const row = sheet.getRow(7 + index);
    folioToExportRow(item, timeZone).forEach((value, colIndex) => {
      const cell = row.getCell(colIndex + 1);
      cell.value = value;
      cell.font = { name: "Calibri", size: 10, color: { argb: argb(BRAND.text) } };
      if (index % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(BRAND.rowAlt) } };
      }
      cell.border = { bottom: { style: "thin", color: { argb: argb(BRAND.divider) } } };
      if (DATE_COLUMNS.includes(colIndex)) {
        cell.numFmt = "dd/mm/yyyy";
        cell.alignment = { horizontal: "left" };
      }
      if (MONEY_COLUMNS.includes(colIndex)) {
        cell.numFmt = '"$"#,##0.00';
        cell.alignment = { horizontal: "right" };
      }
      if (NUMBER_COLUMNS.includes(colIndex)) cell.alignment = { horizontal: "right" };
    });
  });

  // Totales de lo exportado, bajo cada columna del desglose y de "Cantidad".
  const totalRow = sheet.getRow(7 + rows.length);
  const label = totalRow.getCell(FIRST_SUM_COLUMN);
  label.value = "Total";
  const exported = rows.map((item) => folioToExportRow(item, timeZone));
  const sums = SUM_COLUMNS.map((colIndex) => {
    const cell = totalRow.getCell(colIndex + 1);
    const total = exported.reduce((acc, cells) => acc + Number(cells[colIndex] ?? 0), 0);
    cell.value = Number(total.toFixed(2));
    if (MONEY_COLUMNS.includes(colIndex)) cell.numFmt = '"$"#,##0.00';
    return cell;
  });
  [label, ...sums].forEach((cell) => {
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: argb(BRAND.navy) } };
    cell.alignment = { horizontal: "right" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: argb(BRAND.yellow) } };
    cell.border = { top: { style: "medium", color: { argb: argb(BRAND.navy) } } };
  });

  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(buffer as ArrayBuffer, `folios-${exportFileStamp()}.xlsx`);
}
