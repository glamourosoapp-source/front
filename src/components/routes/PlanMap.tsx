"use client";

import { useMemo } from "react";
import type { RoutePlan, RouteStop } from "@glamouroso/shared/schemas/routes";
import { depotPin } from "./DayMap";
import type { MapPin } from "./map-pin";
import { MapView } from "./MapView";
import { decodePolyline, routeColor } from "./route-format";

interface Props {
  plan: RoutePlan;
  /** Ruta abierta: las demás se atenúan. */
  routeId: string | null;
  stopId: string | null;
  onSelect: (stopId: string, routeId: string | null) => void;
}

export function PlanMap({ plan, routeId, stopId, onSelect }: Props) {
  const { depot, routes, unassigned } = plan;
  const lines = useMemo(
    () =>
      routes
        .map((route, index) => ({
          key: `${route.id}-${routeId}`,
          points: route.geometry
            ? decodePolyline(route.geometry)
            : route.stops.length
              ? [depot, ...route.stops, depot].map((point) => [point.latitude, point.longitude] as [number, number])
              : [],
          color: routeColor(index),
          weight: routeId === route.id ? 6 : 4,
          opacity: routeId && routeId !== route.id ? 0.2 : 0.85,
          dashed: !route.geometry,
        }))
        .filter((line) => line.points.length),
    [routes, depot, routeId]
  );
  const pins = useMemo(() => {
    const pin = (stop: RouteStop, text: string, color: string, route: string | null, dim: boolean): MapPin => {
      const selected = stop.id === stopId;
      return {
        key: stop.id, latitude: stop.latitude, longitude: stop.longitude, shape: "dot", text, color, dim: dim && !selected,
        title: `${stop.customerName} · ${stop.arrival ?? "sin asignar"}`, size: selected ? 38 : 26, focus: selected,
        z: selected ? 1000 : dim ? 0 : 100, onClick: () => onSelect(stop.id, route),
      };
    };
    return [
      depotPin(depot),
      ...routes.flatMap((route, index) =>
        route.stops.map((stop, position) =>
          pin(stop, String(position + 1), routeColor(index), route.id, routeId !== null && routeId !== route.id)
        )
      ),
      ...unassigned.map((stop) => pin(stop, "?", "#64748b", null, false)),
    ];
  }, [depot, routes, unassigned, routeId, stopId, onSelect]);
  const stops = [...routes.flatMap((route) => route.stops), ...unassigned];
  const selected = stops.find((stop) => stop.id === stopId);
  return (
    <MapView
      frameKey={`${plan.id}-${stops.length}`}
      frame={[depot, ...stops]}
      pins={pins}
      lines={lines}
      focus={selected ? { ...selected, zoom: 10 } : null}
    />
  );
}
