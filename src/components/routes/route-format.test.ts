import { describe, expect, test } from "bun:test";
import { decodePolyline, duration, moveStop, type Arrangement } from "./route-format";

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
