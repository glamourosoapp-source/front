"use client";

import { useMemo } from "react";
import type { RouteDayOrder, RouteDepot } from "@glamouroso/shared/schemas/routes";
import type { MapPin } from "./map-pin";
import { MapView } from "./MapView";

export interface DayStop {
  locationId: string;
  latitude: number;
  longitude: number;
  orders: RouteDayOrder[];
}

export const depotPin = ({ latitude, longitude, name }: RouteDepot): MapPin => ({
  key: "bodega", latitude, longitude, title: name, shape: "depot", color: "#ffe443", size: 34, text: "B", z: 500,
});

interface Props {
  frameKey: string;
  stops: DayStop[];
  depot: RouteDepot | null;
  selectedId: string | null;
  onSelect: (locationId: string) => void;
}

export function DayMap({ frameKey, stops, depot, selectedId, onSelect }: Props) {
  const pins = useMemo(
    () => [
      ...(depot ? [depotPin(depot)] : []),
      ...stops.map((stop): MapPin => {
        const selected = stop.locationId === selectedId;
        const count = stop.orders.length;
        return {
          key: stop.locationId, latitude: stop.latitude, longitude: stop.longitude, shape: "dot",
          title: `${stop.orders[0].customerName}${count > 1 ? ` · ${count} pedidos` : ""}`,
          text: count > 1 ? String(count) : "", size: selected ? 34 : count > 1 ? 24 : 18, focus: selected,
          color: selected ? "#262d60" : "#0077a3", z: selected ? 1000 : 0, onClick: () => onSelect(stop.locationId),
        };
      }),
    ],
    [stops, depot, selectedId, onSelect]
  );
  const selected = stops.find((stop) => stop.locationId === selectedId);
  return (
    <MapView frameKey={frameKey} frame={depot ? [...stops, depot] : stops} pins={pins} focus={selected ? { ...selected, zoom: 14 } : null} />
  );
}
