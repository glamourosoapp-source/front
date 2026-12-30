"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { Marker, Polyline, Tooltip, useMap } from "react-leaflet";
import type { RoutePlan, RouteStop } from "@glamouroso/shared/schemas/routes";
import { DEPOT_ICON } from "./DayMap";
import { BaseMap, Frame } from "./LocationMap";
import { decodePolyline, routeColor } from "./route-format";

function stopIcon(text: string, color: string, selected: boolean) {
  const size = selected ? 32 : 24;
  return L.divIcon({
    className: "rt-marker",
    html: `<span class="rt-pin${selected ? " is-focus" : ""}" style="width:${size}px;height:${size}px;background:${color}">${text}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

/** Acerca la parada elegida solo si no está a la vista. */
function Focus({ stop }: { stop: RouteStop | null }) {
  const map = useMap();
  useEffect(() => {
    if (!stop) return;
    const spot = map.latLngToContainerPoint([stop.latitude, stop.longitude]);
    const size = map.getSize();
    const right = window.innerWidth > 900 ? 440 : 20;
    if (spot.x > 20 && spot.y > 20 && spot.x < size.x - right && spot.y < size.y - 180) return;
    const zoom = Math.max(map.getZoom(), 12);
    const shift = window.innerWidth > 900 ? 212 : 0;
    map.setView(map.unproject(map.project([stop.latitude, stop.longitude], zoom).add([shift, 60]), zoom), zoom);
  }, [stop, map]);
  return null;
}

interface Props {
  plan: RoutePlan;
  /** Ruta abierta: las demás se atenúan. */
  routeId: string | null;
  stopId: string | null;
  onSelect: (stopId: string, routeId: string | null) => void;
}

export default function PlanMap({ plan, routeId, stopId, onSelect }: Props) {
  const { depot, routes, unassigned } = plan;
  const lines = useMemo(
    () =>
      routes.map((route) =>
        route.geometry
          ? decodePolyline(route.geometry)
          : route.stops.length
            ? [depot, ...route.stops, depot].map((point) => [point.latitude, point.longitude] as [number, number])
            : []
      ),
    [routes, depot]
  );
  const stops = [...routes.flatMap((route) => route.stops), ...unassigned];
  const marker = (stop: RouteStop, text: string, color: string, route: string | null, dim: boolean) => (
    <Marker
      key={stop.id}
      position={[stop.latitude, stop.longitude]}
      icon={stopIcon(text, color, stop.id === stopId)}
      opacity={dim ? 0.35 : 1}
      zIndexOffset={stop.id === stopId ? 1000 : dim ? 0 : 100}
      eventHandlers={{ click: () => onSelect(stop.id, route) }}
    >
      <Tooltip direction="top" offset={[0, -12]}>
        {stop.customerName}
        {stop.arrival ? ` · ${stop.arrival}` : " · sin asignar"}
      </Tooltip>
    </Marker>
  );
  return (
    <BaseMap>
      <Frame frameKey={`${plan.id}-${stops.length}`} points={[depot, ...stops]} bottom={190} />
      <Focus stop={stops.find((stop) => stop.id === stopId) ?? null} />
      {routes.map((route, index) =>
        lines[index].length ? (
          <Polyline
            key={`${route.id}-${routeId === route.id}`}
            positions={lines[index]}
            pathOptions={{
              color: routeColor(index),
              weight: routeId === route.id ? 6 : 4,
              opacity: routeId && routeId !== route.id ? 0.2 : 0.85,
              dashArray: route.geometry ? undefined : "4 8",
            }}
          />
        ) : null
      )}
      <Marker position={[depot.latitude, depot.longitude]} icon={DEPOT_ICON} zIndexOffset={500}>
        <Tooltip direction="top" offset={[0, -16]}>{depot.name}</Tooltip>
      </Marker>
      {routes.map((route, index) =>
        route.stops.map((stop, position) =>
          marker(stop, String(position + 1), routeColor(index), route.id, routeId !== null && routeId !== route.id)
        )
      )}
      {unassigned.map((stop) => marker(stop, "?", "#64748b", null, false))}
    </BaseMap>
  );
}
