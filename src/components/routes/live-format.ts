import type { RouteLiveStop, RouteLiveTruck, RouteStopState } from "@glamouroso/shared/schemas/routes";

/** El símbolo va en el mapa y en la lista: el estado no depende solo del color. */
export const STOP_STATE: Record<RouteStopState, { label: string; color: string; symbol: string }> = {
  pending: { label: "Pendiente", color: "#64748b", symbol: "" },
  visited: { label: "Visitada sin marcar", color: "#7e22ce", symbol: "?" },
  delivered: { label: "Entregada", color: "#15803d", symbol: "✓" },
  partial: { label: "Parcial", color: "#b45309", symbol: "½" },
  failed: { label: "No entregada", color: "#b42318", symbol: "✕" },
};

/** Lo ya hecho a la hora real; lo pendiente, a la que se espera. */
export const stopTime = (stop: RouteLiveStop) => stop.at ?? stop.eta ?? stop.arrival!;

export const nextStop = (truck: RouteLiveTruck) => truck.stops.find((stop) => stop.state === "pending") ?? null;

export function countStates(trucks: RouteLiveTruck[]): Record<RouteStopState, number> {
  const count = { pending: 0, visited: 0, delivered: 0, partial: 0, failed: 0 };
  for (const truck of trucks) for (const stop of truck.stops) count[stop.state]++;
  return count;
}

export function truckStatus(truck: RouteLiveTruck): string {
  if (truck.status === "finished") return `Terminó a las ${truck.finishedAt}`;
  if (truck.status === "on_route") return truck.position ? `En ruta · ubicación de las ${truck.position.at}` : `En ruta desde las ${truck.startedAt} · sin ubicación`;
  return "No ha iniciado en la app";
}
