"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { Marker, Tooltip, useMap } from "react-leaflet";
import type { RouteDayOrder, RouteDepot } from "@glamouroso/shared/schemas/routes";
import { BaseMap, Frame } from "./LocationMap";

export interface DayStop {
  locationId: string;
  latitude: number;
  longitude: number;
  orders: RouteDayOrder[];
}

function stopIcon(count: number, selected: boolean) {
  const size = selected ? 28 : count > 1 ? 22 : 16;
  return L.divIcon({
    className: "rt-marker",
    html: `<span class="rt-pin is-stop${selected ? " is-selected" : ""}" style="width:${size}px;height:${size}px">${count > 1 ? count : ""}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export const DEPOT_ICON = L.divIcon({
  className: "rt-marker",
  html: '<span class="rt-pin is-depot">B</span>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

function Focus({ stop }: { stop: DayStop | null }) {
  const map = useMap();
  useEffect(() => {
    if (!stop) return;
    const zoom = Math.max(map.getZoom(), 14);
    // El panel derecho tapa parte del mapa: se centra en lo que queda a la vista.
    const shift = window.innerWidth > 900 ? 212 : 0;
    const center = map.unproject(map.project([stop.latitude, stop.longitude], zoom).add([shift, 0]), zoom);
    map.setView(center, zoom);
  }, [stop, map]);
  return null;
}

interface Props {
  frameKey: string;
  stops: DayStop[];
  depot: RouteDepot | null;
  selectedId: string | null;
  onSelect: (locationId: string) => void;
}

export default function DayMap({ frameKey, stops, depot, selectedId, onSelect }: Props) {
  const selected = useMemo(() => stops.find((stop) => stop.locationId === selectedId) ?? null, [stops, selectedId]);
  return (
    <BaseMap>
      <Frame frameKey={frameKey} points={depot ? [...stops, depot] : stops} />
      <Focus stop={selected} />
      {depot ? (
        <Marker position={[depot.latitude, depot.longitude]} icon={DEPOT_ICON} zIndexOffset={500}>
          <Tooltip direction="top" offset={[0, -16]}>{depot.name}</Tooltip>
        </Marker>
      ) : null}
      {stops.map((stop) => (
        <Marker
          key={stop.locationId}
          position={[stop.latitude, stop.longitude]}
          icon={stopIcon(stop.orders.length, stop.locationId === selectedId)}
          zIndexOffset={stop.locationId === selectedId ? 1000 : 0}
          eventHandlers={{ click: () => onSelect(stop.locationId) }}
        >
          <Tooltip direction="top" offset={[0, -10]}>
            {stop.orders[0].customerName}
            {stop.orders.length > 1 ? ` · ${stop.orders.length} pedidos` : ""}
          </Tooltip>
        </Marker>
      ))}
    </BaseMap>
  );
}
