"use client";

import { useMemo } from "react";
import type { Coordinates } from "@glamouroso/shared";
import type { RouteLocationSuggestion } from "@glamouroso/shared/schemas/routes";
import type { MapPin } from "./map-pin";
import { MapView } from "./MapView";

export const suggestionLetter = (index: number) => String.fromCharCode(65 + index);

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

/** Mapa para poner o corregir un punto. */
export function LocationMap(props: Props) {
  const { frameKey, draft, stalePoint, suggestions, selectedKey, editable, onPlace, onSelect } = props;
  const pins = useMemo(() => {
    const list: MapPin[] = suggestions.map((suggestion, index) => ({
      key: suggestion.key, latitude: suggestion.latitude, longitude: suggestion.longitude,
      title: suggestion.address ?? "Pin que mandó el cliente", shape: "dot", size: 28, text: suggestionLetter(index),
      color: suggestion.key === selectedKey ? "#262d60" : "#0077a3",
      onClick: editable ? () => onSelect(suggestion) : undefined,
    }));
    if (stalePoint) list.push({ key: "anterior", ...stalePoint, title: "Punto anterior", shape: "dot", size: 26, text: "×", color: "#64748b" });
    if (draft) {
      list.push({
        key: "nuevo", latitude: draft.latitude, longitude: draft.longitude, title: "Punto elegido", shape: "draft", size: 46,
        color: "#262d60", z: 1000, onDrag: editable ? onPlace : undefined,
      });
    }
    return list;
  }, [draft, stalePoint, suggestions, selectedKey, editable, onPlace, onSelect]);
  const frame = draft ? [draft] : [...suggestions, ...(stalePoint ? [stalePoint] : [])];
  return <MapView frameKey={frameKey} frame={frame} pins={pins} onClick={editable ? onPlace : undefined} />;
}
