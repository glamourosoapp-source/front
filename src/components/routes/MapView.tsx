"use client";

import dynamic from "next/dynamic";
import { useMapProvider } from "./google-maps";
import type { MapViewProps } from "./map-pin";

const loading = () => <div className="rt-map" />;
const GoogleMapView = dynamic(() => import("./GoogleMapView"), { ssr: false, loading });
const LeafletMapView = dynamic(() => import("./LeafletMapView"), { ssr: false, loading });

/** Mapa de Rutas: Google si hay clave que funcione; si no, OpenStreetMap. */
export function MapView(props: MapViewProps) {
  const provider = useMapProvider();
  if (provider === "loading") return <div className="rt-map" />;
  return provider === "google" ? <GoogleMapView {...props} /> : <LeafletMapView {...props} />;
}
