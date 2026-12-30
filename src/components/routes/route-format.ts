import type { RoutePlanSummary } from "@glamouroso/shared/schemas/routes";
import { shiftDateOnly } from "@/components/pos-admin/pos-labels";

/** Colores de ruta: contrastan entre sí, con el mapa y con texto blanco. */
const COLORS = ["#0077a3", "#c2410c", "#7e22ce", "#15803d", "#be123c", "#262d60", "#92610a", "#475569"];

export const routeColorIndex = (index: number) => index % COLORS.length;

/** Cada color tiene su camión en `public/branding/rutas/camion-N.webp`. */
export const routeColor = (index: number) => COLORS[routeColorIndex(index)];

/** Trazo codificado del motor (polyline de precisión 5) → puntos del mapa. */
export function decodePolyline(text: string): [number, number][] {
  const points: [number, number][] = [];
  const value = [0, 0];
  let index = 0;
  while (index < text.length) {
    for (const axis of [0, 1]) {
      let result = 0;
      let shift = 0;
      let byte: number;
      do {
        byte = text.charCodeAt(index++) - 63;
        result |= (byte & 31) << shift;
        shift += 5;
      } while (byte >= 32);
      value[axis] += result & 1 ? ~(result >> 1) : result >> 1;
    }
    points.push([value[0] / 1e5, value[1] / 1e5]);
  }
  return points;
}

/** Hasta dónde deja agendar el calendario: un año. */
export const lastRouteDay = (today: string) => shiftDateOnly(today, 365);

export function clockMinutes(clock: string): number {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}

export function duration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return [hours ? `${hours} h` : null, minutes % 60 || !hours ? `${minutes % 60} min` : null].filter(Boolean).join(" ");
}

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Paradas de cada ruta, por id. Es lo que se edita al acomodar a mano. */
export type Arrangement = { id: string; driverId: string | null; stopIds: string[] }[];

/** Pone la parada en una ruta (nula = sin asignar) antes de otra, o al final. */
export function moveStop(routes: Arrangement, stopId: string, routeId: string | null, beforeId: string | null = null): Arrangement {
  if (stopId === beforeId) return routes;
  return routes.map((route) => {
    const stopIds = route.stopIds.filter((id) => id !== stopId);
    if (route.id === routeId) {
      const at = beforeId ? stopIds.indexOf(beforeId) : -1;
      stopIds.splice(at < 0 ? stopIds.length : at, 0, stopId);
    }
    return { ...route, stopIds };
  });
}

/** Lo que conviene revisar de un plan antes de que salga, en palabras. */
export function planAlerts(plan: RoutePlanSummary): string[] {
  const routes = (plan.routes ?? []).filter((route) => route.stops);
  const late = routes.reduce((total, route) => total + route.late, 0);
  const alerts: [number, string, string][] = [
    [plan.unassigned, "parada sin asignar", "paradas sin asignar"],
    [routes.filter((route) => !route.driverName).length, "camión sin chofer", "camiones sin chofer"],
    [routes.filter((route) => route.containers > route.capacityContainers).length, "camión con sobrecarga", "camiones con sobrecarga"],
    [routes.filter((route) => route.returnTime && route.returnTime > plan.returnLimit).length, "camión regresa tarde", "camiones regresan tarde"],
    [late, "parada fuera de horario", "paradas fuera de horario"],
    [plan.pending?.added ?? 0, "pedido nuevo sin incluir", "pedidos nuevos sin incluir"],
    [plan.pending?.removed ?? 0, "pedido que ya no va", "pedidos que ya no van"],
    [plan.pending?.unlocated ?? 0, "pedido sin ubicar", "pedidos sin ubicar"],
  ];
  return alerts.filter(([count]) => count > 0).map(([count, one, many]) => plural(count, one, many));
}
