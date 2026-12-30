"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, type ReactNode } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents, ZoomControl } from "react-leaflet";
import type { Coordinates } from "@glamouroso/shared";
import type { RouteLocationSuggestion } from "@glamouroso/shared/schemas/routes";

const GUADALAJARA: L.LatLngTuple = [20.6736, -103.344];

export const suggestionLetter = (index: number) => String.fromCharCode(65 + index);

function icon(kind: "draft" | "option" | "old", text: string, selected = false) {
  const size = kind === "draft" ? 34 : 26;
  return L.divIcon({
    className: "rt-marker",
    html: `<span class="rt-pin is-${kind}${selected ? " is-selected" : ""}">${text}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, kind === "draft" ? size + 5 : size / 2],
  });
}

const DRAFT_ICON = icon("draft", "");
const OLD_ICON = icon("old", "×");

/** Mapa base de Rutas; la atribución de OpenStreetMap debe quedar visible. */
export function BaseMap({ children }: { children: ReactNode }) {
  return (
    <MapContainer center={GUADALAJARA} zoom={12} zoomControl={false} className="rt-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ZoomControl position="bottomleft" />
      {children}
    </MapContainer>
  );
}

/** Encuadra al abrir otro domicilio; mover el pin no debe quitar la vista. */
export function Frame({ frameKey, points, bottom = 60 }: { frameKey: string; points: Coordinates[]; bottom?: number }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    const wide = window.innerWidth > 900;
    map.fitBounds(L.latLngBounds(points.map((p) => [p.latitude, p.longitude] as L.LatLngTuple)), {
      paddingTopLeft: [40, 40],
      paddingBottomRight: wide ? [460, bottom] : [40, 60],
      maxZoom: 17,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar de domicilio o pegar un link
  }, [frameKey, map]);
  return null;
}

function ClickToPlace({ onPlace }: { onPlace: (point: Coordinates) => void }) {
  useMapEvents({ click: (event) => onPlace(toPoint(event.latlng)) });
  return null;
}

const toPoint = (latLng: L.LatLng): Coordinates => ({
  latitude: Number(latLng.lat.toFixed(7)),
  longitude: Number(latLng.wrap().lng.toFixed(7)),
});

interface Props {
  frameKey: string;
  draft: Coordinates | null;
  /** Punto anterior, guardado con otra dirección. */
  stalePoint: Coordinates | null;
  suggestions: RouteLocationSuggestion[];
  selectedKey: string | null;
  editable: boolean;
  onPlace: (point: Coordinates) => void;
  onSelect: (suggestion: RouteLocationSuggestion) => void;
}

export default function LocationMap(props: Props) {
  const { frameKey, draft, stalePoint, suggestions, selectedKey, editable, onPlace, onSelect } = props;
  const points = useMemo(
    () => [...(draft ? [draft] : []), ...(draft ? [] : [...suggestions, ...(stalePoint ? [stalePoint] : [])])],
    [draft, suggestions, stalePoint]
  );
  return (
    <BaseMap>
      <Frame frameKey={frameKey} points={points} />
      {editable ? <ClickToPlace onPlace={onPlace} /> : null}
      {stalePoint ? (
        <Marker position={[stalePoint.latitude, stalePoint.longitude]} icon={OLD_ICON} interactive={false} />
      ) : null}
      {suggestions.map((suggestion, index) => (
        <Marker
          key={suggestion.key}
          position={[suggestion.latitude, suggestion.longitude]}
          icon={icon("option", suggestionLetter(index), suggestion.key === selectedKey)}
          eventHandlers={editable ? { click: () => onSelect(suggestion) } : undefined}
        >
          <Tooltip direction="top" offset={[0, -14]}>{suggestion.address ?? "Pin que mandó el cliente"}</Tooltip>
        </Marker>
      ))}
      {draft ? (
        <Marker
          position={[draft.latitude, draft.longitude]}
          icon={DRAFT_ICON}
          draggable={editable}
          zIndexOffset={1000}
          eventHandlers={{ dragend: (event) => onPlace(toPoint((event.target as L.Marker).getLatLng())) }}
        />
      ) : null}
    </BaseMap>
  );
}
