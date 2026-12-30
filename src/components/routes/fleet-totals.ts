import type { RouteTruckDay } from "@glamouroso/shared/schemas/routes";

const COUNTS = [
  "containers", "capacityContainers", "stops", "visited", "late", "distanceKm", "driveMinutes", "serviceMinutes", "workMinutes",
  "delivered", "partial", "cancelled", "pending",
] as const;

export type FleetTotals = Record<(typeof COUNTS)[number], number> & {
  /** Salidas: un camión en un día. */
  trips: number;
  days: number;
  /** Pedidos ya revisados en Folios (entregados, parciales o cancelados) y todos los del plan. */
  closed: number;
  orders: number;
};

export function fleetTotals(rows: RouteTruckDay[]): FleetTotals {
  const sum = Object.fromEntries(COUNTS.map((key) => [key, rows.reduce((total, row) => total + row[key], 0)])) as Record<(typeof COUNTS)[number], number>;
  const closed = sum.delivered + sum.partial + sum.cancelled;
  return { ...sum, trips: rows.length, days: new Set(rows.map((row) => row.date)).size, closed, orders: closed + sum.pending };
}

/** Agrupa conservando el orden en que aparece cada llave. */
export function groupRows(rows: RouteTruckDay[], key: "date" | "vehicleId"): RouteTruckDay[][] {
  const groups = new Map<string, RouteTruckDay[]>();
  for (const row of rows) groups.set(row[key], [...(groups.get(row[key]) ?? []), row]);
  return [...groups.values()];
}

/** Porcentaje entero; sin base no hay porcentaje, no es 0. */
export const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "—");
