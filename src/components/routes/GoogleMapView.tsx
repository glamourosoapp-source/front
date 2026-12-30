"use client";

import { useEffect, useRef, useState } from "react";
import type { GoogleMap } from "./google-maps";
import { pinAnchor, pinSvg, roundPoint, type MapViewProps } from "./map-pin";

export default function GoogleMapView({ frameKey, frame, pins, lines = [], focus, onClick }: MapViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<GoogleMap | null>(null);
  const api = window.google!.maps;

  useEffect(() => {
    setMap(
      new api.Map(box.current!, {
        center: { lat: 20.6736, lng: -103.344 },
        zoom: 12,
        maxZoom: 20,
        disableDefaultUI: true,
        zoomControl: true,
        zoomControlOptions: { position: api.ControlPosition.LEFT_BOTTOM },
        streetViewControl: true,
        streetViewControlOptions: { position: api.ControlPosition.LEFT_BOTTOM },
        clickableIcons: false,
        gestureHandling: "greedy",
        styles: [{ featureType: "poi.business", stylers: [{ visibility: "off" }] }],
      })
    );
  }, [api]);

  useEffect(() => {
    if (!map || !frame.length) return;
    const bounds = new api.LatLngBounds();
    frame.forEach((point) => bounds.extend({ lat: point.latitude, lng: point.longitude }));
    if (frame.length === 1) {
      map.setZoom(17);
      map.panTo({ lat: frame[0].latitude, lng: frame[0].longitude });
    } else map.fitBounds(bounds, 48);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar lo que se está viendo
  }, [map, frameKey]);

  const spot = focus ? `${focus.latitude},${focus.longitude}` : null;
  useEffect(() => {
    if (!map || !focus) return;
    const center = { lat: focus.latitude, lng: focus.longitude };
    if ((map.getZoom() ?? 0) >= focus.zoom && map.getBounds()?.contains(center)) return;
    map.setZoom(Math.max(map.getZoom() ?? 0, focus.zoom));
    map.panTo(center);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al elegir otro punto
  }, [map, spot]);

  useEffect(() => {
    if (!map || !onClick) return;
    const listener = map.addListener("click", ({ latLng }) => latLng && onClick(roundPoint(latLng.lat(), latLng.lng())));
    return () => listener.remove();
  }, [map, onClick]);

  useEffect(() => {
    if (!map) return;
    const drawn = lines.map(
      (line) =>
        new api.Polyline({
          map,
          path: line.points.map(([lat, lng]) => ({ lat, lng })),
          strokeColor: line.color,
          strokeWeight: line.weight,
          strokeOpacity: line.dashed ? 0 : line.opacity,
          icons: line.dashed
            ? [{ icon: { path: "M 0,-1 0,1", strokeOpacity: line.opacity, scale: line.weight }, offset: "0", repeat: "18px" }]
            : [],
          clickable: false,
        })
    );
    return () => drawn.forEach((line) => line.setMap(null));
  }, [api, map, lines]);

  useEffect(() => {
    if (!map) return;
    const drawn = pins.map((pin) => {
      const [x, y] = pinAnchor(pin);
      const marker = new api.Marker({
        map,
        position: { lat: pin.latitude, lng: pin.longitude },
        title: pin.title,
        icon: {
          url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(pinSvg(pin))}`,
          scaledSize: new api.Size(pin.size, pin.size),
          anchor: new api.Point(x, y),
        },
        opacity: pin.dim ? 0.35 : 1,
        zIndex: pin.z ?? 0,
        clickable: Boolean(pin.onClick),
        draggable: Boolean(pin.onDrag),
      });
      if (pin.onClick) marker.addListener("click", pin.onClick);
      if (pin.onDrag) marker.addListener("dragend", ({ latLng }) => latLng && pin.onDrag!(roundPoint(latLng.lat(), latLng.lng())));
      return marker;
    });
    return () => drawn.forEach((marker) => marker.setMap(null));
  }, [api, map, pins]);

  return <div ref={box} className="rt-map" />;
}
