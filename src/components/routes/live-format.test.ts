import { expect, test } from "bun:test";
import type { RouteLiveStop, RouteLiveTruck } from "@glamouroso/shared/schemas/routes";
import { countStates, nextStop, stopTime, truckStatus } from "./live-format";

const stop = (id: string, state: RouteLiveStop["state"], times: Partial<RouteLiveStop> = {}) => ({ id, state, at: null, eta: null, arrival: "09:00", ...times }) as RouteLiveStop;
const truck = { status: "on_route", startedAt: "08:00", position: null, stops: [stop("1", "delivered", { at: "09:12" }), stop("2", "visited"), stop("3", "pending", { eta: "10:20" })] } as unknown as RouteLiveTruck;

test("resume el avance de un camión", () => {
  expect(countStates([truck, truck])).toEqual({ pending: 2, visited: 2, delivered: 2, partial: 0, failed: 0 });
  expect(nextStop(truck)?.id).toBe("3");
  expect(truck.stops.map(stopTime)).toEqual(["09:12", "09:00", "10:20"]);
});

test("dice si no hay ubicación en vez de aparentarla", () => {
  expect(truckStatus(truck)).toBe("En ruta desde las 08:00 · sin ubicación");
  expect(truckStatus({ ...truck, status: "waiting" })).toBe("No ha iniciado en la app");
});
