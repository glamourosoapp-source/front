import { useSyncExternalStore } from "react";
import { config } from "@/config";

/** Lo que se usa de Google Maps; evita instalar sus tipos por unas cuantas clases. */
interface LatLng { lat: () => number; lng: () => number }
interface Listener { remove: () => void }
type LatLngLiteral = { lat: number; lng: number };
export interface GoogleMap {
  fitBounds: (bounds: GoogleBounds, padding: number) => void;
  getBounds: () => GoogleBounds | undefined;
  getZoom: () => number | undefined;
  setZoom: (zoom: number) => void;
  panTo: (center: LatLngLiteral) => void;
  addListener: (event: string, handler: (event: { latLng: LatLng | null }) => void) => Listener;
}
export interface GoogleBounds {
  extend: (point: LatLngLiteral) => void;
  contains: (point: LatLngLiteral) => boolean;
}
export interface GoogleOverlay {
  setMap: (map: GoogleMap | null) => void;
  addListener: (event: string, handler: (event: { latLng: LatLng | null }) => void) => Listener;
}
export interface GoogleApi {
  importLibrary: (name: string) => Promise<unknown>;
  Map: new (element: HTMLElement, options: object) => GoogleMap;
  Marker: new (options: object) => GoogleOverlay;
  Polyline: new (options: object) => GoogleOverlay;
  LatLngBounds: new () => GoogleBounds;
  Size: new (width: number, height: number) => object;
  Point: new (x: number, y: number) => object;
  ControlPosition: { LEFT_BOTTOM: number };
}

declare global {
  interface Window {
    google?: { maps: GoogleApi };
    /** Google la llama si la clave no sirve o no tiene facturación. */
    gm_authFailure?: () => void;
    rutasMapaListo?: () => void;
  }
}

export type MapProvider = "loading" | "google" | "leaflet";

let provider: MapProvider = config.googleMapsKey ? "loading" : "leaflet";
let started = false;
const listeners = new Set<() => void>();

function set(next: MapProvider) {
  provider = next;
  listeners.forEach((listener) => listener());
}

function start() {
  if (started || provider !== "loading") return;
  started = true;
  // Sin clave válida, el mapa libre: la operación no se detiene por Google.
  window.gm_authFailure = () => set("leaflet");
  window.rutasMapaListo = () => {
    Promise.all(["maps", "marker", "core"].map((name) => window.google!.maps.importLibrary(name)))
      .then(() => provider === "loading" && set("google"))
      .catch(() => set("leaflet"));
  };
  const script = document.createElement("script");
  script.src = `https://maps.googleapis.com/maps/api/js?key=${config.googleMapsKey}&v=quarterly&loading=async&language=es&region=MX&callback=rutasMapaListo`;
  script.async = true;
  script.onerror = () => set("leaflet");
  document.head.append(script);
}

/** Qué mapa se está usando. Los tiempos de Google solo pueden verse sobre el suyo. */
export function useMapProvider(): MapProvider {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      start();
      return () => listeners.delete(listener);
    },
    () => provider,
    () => "loading"
  );
}
