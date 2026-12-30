import { describe, expect, test } from "bun:test";
import { decodePolyline, duration, moveStop, type Arrangement, planAlerts } from "./route-format";

const routes: Arrangement = [
  { id: "r1", driverId: "d1", stopIds: ["a", "b", "c"] },
  { id: "r2", driverId: null, stopIds: ["d"] },
];
const stops = (value: Arrangement) => value.map((route) => route.stopIds.join(""));

describe("acomodo de rutas", () => {
  test("mueve entre camiones, reordena y quita", () => {
    expect(stops(moveStop(routes, "b", "r2"))).toEqual(["ac", "db"]);
    expect(stops(moveStop(routes, "b", "r2", "d"))).toEqual(["ac", "bd"]);
    expect(stops(moveStop(routes, "c", "r1", "a"))).toEqual(["cab", "d"]);
    expect(stops(moveStop(routes, "a", null))).toEqual(["bc", "d"]);
  });

  test("soltarla sobre sí misma no cambia nada", () => {
    expect(moveStop(routes, "a", "r1", "a")).toBe(routes);
  });

  test("lee el trazo del motor y escribe duraciones", () => {
    expect(decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]);
    expect([duration(45), duration(60), duration(134)]).toEqual(["45 min", "1 h", "2 h 14 min"]);
  });
});

test("planAlerts dice qué falta y calla cuando todo está listo", () => {
  const truck = { id: "a", code: "T1", driverName: "Ana", stops: 3, containers: 5, capacityContainers: 10, distanceKm: 8, late: 0, returnTime: "14:00" };
  const plan = {
    id: "p", date: "2026-12-30", status: "draft" as const, balance: "stops" as const, trucks: 1, stops: 3, orders: 3, unassigned: 0,
    distanceKm: 8, departureTime: "08:00", returnLimit: "19:00", collect: 0, approvedBy: null, routes: [truck],
    pending: { added: 0, removed: 0, unlocated: 0 },
  };
  expect(planAlerts(plan)).toEqual([]);
  // Un camión que no sale no cuenta como pendiente.
  expect(planAlerts({ ...plan, routes: [truck, { ...truck, stops: 0, containers: 0, driverName: null, returnTime: null }] })).toEqual([]);
  expect(planAlerts({
    ...plan, unassigned: 2, routes: [{ ...truck, driverName: null, containers: 11, late: 1, returnTime: "19:30" }],
    pending: { added: 1, removed: 0, unlocated: 35 },
  })).toEqual([
    "2 paradas sin asignar", "1 camión sin chofer", "1 camión con sobrecarga", "1 camión regresa tarde",
    "1 parada fuera de horario", "1 pedido nuevo sin incluir", "35 pedidos sin ubicar",
  ]);
});
