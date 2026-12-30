import { expect, test } from "bun:test";
import { fleetTotals, groupRows, percent } from "./fleet-totals";

const row = (date: string, vehicleId: string, values = {}) => ({
  date, vehicleId, code: vehicleId, driverName: "Ana", capacityContainers: 70, containers: 7, stops: 4, visited: 3, late: 0,
  distanceKm: 50.5, driveMinutes: 120, serviceMinutes: 40, workMinutes: 160, delivered: 3, partial: 1, cancelled: 0, pending: 1, ...values,
});

test("suma la flota sin contar dos veces el mismo día", () => {
  const rows = [row("2026-12-22", "a"), row("2026-12-22", "b", { cancelled: 2 }), row("2026-12-23", "a")];
  expect(fleetTotals(rows)).toMatchObject({ days: 2, trips: 3, stops: 12, distanceKm: 151.5, closed: 14, orders: 17, capacityContainers: 210 });
  expect(groupRows(rows, "vehicleId").map((group) => group.length)).toEqual([2, 1]);
  expect(groupRows(rows, "date").map((group) => group[0].date)).toEqual(["2026-12-22", "2026-12-23"]);
});

test("sin base no inventa un porcentaje", () => {
  expect([percent(1, 3), percent(0, 5), percent(0, 0)]).toEqual(["33%", "0%", "—"]);
});
