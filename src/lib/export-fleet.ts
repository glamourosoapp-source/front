import type { RouteTruckDay } from "@glamouroso/shared/schemas/routes";
import { downloadBlob } from "@/lib/node-to-image";

const COLUMNS: [string, number, (row: RouteTruckDay) => string | number][] = [
  ["Fecha", 12, (row) => row.date],
  ["Camión", 12, (row) => row.code],
  ["Chofer", 22, (row) => row.driverName ?? "Sin chofer"],
  ["Paradas", 10, (row) => row.stops],
  ["Domicilios visitados", 20, (row) => row.visited],
  ["Llegan fuera de horario", 22, (row) => row.late],
  ["Km planeados", 14, (row) => row.distanceKm],
  ["Horas planeadas", 16, (row) => Math.round((row.workMinutes / 60) * 100) / 100],
  ["Minutos manejando", 18, (row) => row.driveMinutes],
  ["Minutos entregando", 18, (row) => row.serviceMinutes],
  ["Bidones", 10, (row) => row.containers],
  ["Capacidad", 11, (row) => row.capacityContainers],
  ["Entregados completos", 20, (row) => row.delivered],
  ["Entregados parciales", 20, (row) => row.partial],
  ["Cancelados", 12, (row) => row.cancelled],
  ["Pendientes", 12, (row) => row.pending],
];

/** Un renglón por camión y día, listo para filtrar o hacer una tabla dinámica. */
export async function exportFleetToXlsx(rows: RouteTruckDay[], range: { from: string; to: string }): Promise<void> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Glamouroso";
  const sheet = workbook.addWorksheet("Análisis de flota", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = COLUMNS.map(([header, width]) => ({ header, width }));
  sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF262D60" } };
  for (const row of rows) sheet.addRow(COLUMNS.map(([, , value]) => value(row)));
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNS.length } };
  const buffer = await workbook.xlsx.writeBuffer();
  downloadBlob(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `analisis-flota-${range.from}-a-${range.to}.xlsx`
  );
}
