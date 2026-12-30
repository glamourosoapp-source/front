"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import L from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents, ZoomControl } from "react-leaflet";
import { pinAnchor, pinSvg, roundPoint, type MapPin, type MapViewProps } from "./map-pin";

function Camera({ frameKey, frame, focus, onClick }: MapViewProps) {
  const map = useMap();
  useEffect(() => {
    if (!frame.length) return;
    map.fitBounds(L.latLngBounds(frame.map((p) => [p.latitude, p.longitude] as L.LatLngTuple)), { padding: [48, 48], maxZoom: 17, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar lo que se está viendo
  }, [frameKey, map]);
  const spot = focus ? `${focus.latitude},${focus.longitude}` : null;
  useEffect(() => {
    if (!focus) return;
    const center: L.LatLngTuple = [focus.latitude, focus.longitude];
    if (map.getZoom() >= focus.zoom && map.getBounds().contains(center)) return;
    map.setView(center, Math.max(map.getZoom(), focus.zoom));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al elegir otro punto
  }, [spot, map]);
  useMapEvents({ click: ({ latlng }) => onClick?.(roundPoint(latlng.lat, latlng.wrap().lng)) });
  return null;
}

const icon = (pin: MapPin) =>
  L.divIcon({ className: "rt-marker", html: pinSvg(pin), iconSize: [pin.size, pin.size], iconAnchor: pinAnchor(pin) });

/** Mapa libre, para cuando no hay clave de Google. La atribución de OpenStreetMap debe quedar visible. */
export default function LeafletMapView(props: MapViewProps) {
  const { pins, lines = [] } = props;
  return (
    <MapContainer center={[20.6736, -103.344]} zoom={12} zoomControl={false} className="rt-map">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      <ZoomControl position="bottomleft" />
      <Camera {...props} />
      {lines.map((line) => (
        <Polyline
          key={line.key}
          positions={line.points}
          interactive={false}
          pathOptions={{ color: line.color, weight: line.weight, opacity: line.opacity, dashArray: line.dashed ? "4 8" : undefined }}
        />
      ))}
      {pins.map((pin) => (
        <Marker
          key={pin.key}
          position={[pin.latitude, pin.longitude]}
          icon={icon(pin)}
          opacity={pin.dim ? 0.35 : 1}
          zIndexOffset={pin.z ?? 0}
          draggable={Boolean(pin.onDrag)}
          eventHandlers={{
            click: () => pin.onClick?.(),
            dragend: ({ target }) => {
              const at = (target as L.Marker).getLatLng().wrap();
              pin.onDrag?.(roundPoint(at.lat, at.lng));
            },
          }}
        >
          {pin.onDrag ? null : <Tooltip direction="top" offset={[0, -pin.size / 2]}>{pin.title}</Tooltip>}
        </Marker>
      ))}
    </MapContainer>
  );
}
