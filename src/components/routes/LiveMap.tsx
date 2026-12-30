"use client";

import { useMemo } from "react";
import type { RouteLiveDay } from "@glamouroso/shared/schemas/routes";
import { depotPin } from "./DayMap";
import { STOP_STATE, stopTime } from "./live-format";
import type { MapLine, MapPin } from "./map-pin";
import { MapView } from "./MapView";
import { decodePolyline, routeColor } from "./route-format";

interface Props {
  day: RouteLiveDay;
  routeId: string | null;
  stopId: string | null;
  onSelect: (stopId: string | null, routeId: string) => void;
}

/** Línea punteada: lo planeado. Línea llena: por dónde ha pasado el camión. */
export function LiveMap({ day, routeId, stopId, onSelect }: Props) {
  const { depot, routes } = day;
  const lines = useMemo(
    () =>
      routes.flatMap((route, index): MapLine[] => {
        const dim = routeId !== null && routeId !== route.id;
        const line = { color: routeColor(index), weight: 4 };
        return [
          { ...line, key: `plan-${route.id}-${dim}`, points: route.geometry ? decodePolyline(route.geometry) : [], weight: 2, opacity: dim ? 0.1 : 0.5, dashed: true },
          { ...line, key: `paso-${route.id}-${dim}`, points: route.trail, opacity: dim ? 0.2 : 0.9, dashed: false },
        ].filter((item) => item.points.length > 1);
      }),
    [routes, routeId]
  );
  const pins = useMemo(
    () => [
      depotPin(depot),
      ...routes.flatMap((route, index): MapPin[] => {
        const dim = routeId !== null && routeId !== route.id;
        const stops = route.stops.map((stop, position): MapPin => {
          const selected = stop.id === stopId;
          const { label, color, symbol } = STOP_STATE[stop.state];
          return {
            key: stop.id, latitude: stop.latitude, longitude: stop.longitude, shape: "dot", text: symbol || String(position + 1), color,
            title: `${stop.customerName} · ${label} · ${stopTime(stop)}`, size: selected ? 38 : 24, focus: selected, dim: dim && !selected,
            z: selected ? 1000 : 0, onClick: () => onSelect(stop.id, route.id),
          };
        });
        if (!route.position) return stops;
        return [...stops, {
          key: `camion-${route.id}`, latitude: route.position.latitude, longitude: route.position.longitude, shape: "truck", color: routeColor(index),
          title: `${route.vehicleCode} · ${route.driverName ?? "Sin chofer"} · ${route.position.at}`, size: 42, dim, z: 2000,
          onClick: () => onSelect(null, route.id),
        }];
      }),
    ],
    [depot, routes, routeId, stopId, onSelect]
  );
  const route = routes.find((item) => item.id === routeId);
  const focus = route?.stops.find((stop) => stop.id === stopId) ?? route?.position;
  return (
    <MapView
      frameKey={day.planId}
      frame={[depot, ...routes.flatMap((item) => item.stops)]}
      pins={pins}
      lines={lines}
      focus={focus ? { latitude: focus.latitude, longitude: focus.longitude, zoom: 13 } : null}
    />
  );
}
