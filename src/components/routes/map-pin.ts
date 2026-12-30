import type { Coordinates } from "@glamouroso/shared";
import { DEPOT_IMAGE } from "./depot-image";

export interface MapPin extends Coordinates {
  key: string;
  title: string;
  shape: "dot" | "depot" | "draft" | "truck";
  color: string;
  size: number;
  text?: string;
  /** Halo amarillo de la parada elegida. */
  focus?: boolean;
  dim?: boolean;
  z?: number;
  onClick?: () => void;
  onDrag?: (point: Coordinates) => void;
}

export interface MapLine {
  key: string;
  points: [number, number][];
  color: string;
  weight: number;
  opacity: number;
  dashed: boolean;
}

export interface MapViewProps {
  /** Al cambiar, se vuelve a encuadrar; mover un pin no debe quitar la vista. */
  frameKey: string;
  frame: Coordinates[];
  pins: MapPin[];
  lines?: MapLine[];
  /** Punto elegido: el mapa se mueve si no está a la vista. */
  focus?: (Coordinates & { zoom: number }) | null;
  onClick?: (point: Coordinates) => void;
}

const escape = (text: string) => text.replace(/[<>&"]/g, (char) => `&#${char.charCodeAt(0)};`);

/** El mismo pin para los dos mapas. */
export function pinSvg({ shape, color, size, text = "", focus }: MapPin): string {
  const middle = size / 2;
  const label = (y: number, fill: string) =>
    `<text x="${middle}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="Inter,system-ui,sans-serif" font-weight="700" font-size="${Math.round(size * 0.46)}" fill="${fill}">${escape(text)}</text>`;
  const body =
    shape === "draft"
      ? `<path d="M${middle} ${size - 1}C${size * 0.3} ${size * 0.72} ${size * 0.16} ${size * 0.55} ${size * 0.16} ${size * 0.37}a${size * 0.34} ${size * 0.34} 0 1 1 ${size * 0.68} 0c0 ${size * 0.18}-${size * 0.14} ${size * 0.35}-${size * 0.34} ${size * 0.6}z" fill="${color}" stroke="#fff" stroke-width="2"/><circle cx="${middle}" cy="${size * 0.37}" r="${size * 0.13}" fill="#ffe443"/>`
      : shape === "depot"
        ? `<rect x="1" y="1" width="${size - 2}" height="${size - 2}" rx="${size * 0.24}" fill="${color}" stroke="#262d60" stroke-width="2"/><image href="${DEPOT_IMAGE}" x="${size * 0.1}" y="${size * 0.16}" width="${size * 0.8}" height="${size * 0.65}"/>`
        : shape === "truck"
          ? `<circle cx="${middle}" cy="${middle}" r="${middle - 2}" fill="#fff" stroke="${color}" stroke-width="4"/><g transform="translate(${size * 0.24} ${size * 0.24}) scale(${(size * 0.52) / 24})" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></g>`
          : `${focus ? `<circle cx="${middle}" cy="${middle}" r="${middle}" fill="#ffe443"/>` : ""}<circle cx="${middle}" cy="${middle}" r="${middle - (focus ? 5 : 1)}" fill="${color}" stroke="#fff" stroke-width="2"/>${label(middle, "#fff")}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`;
}

/** Punto del pin que toca el lugar exacto. */
export const pinAnchor = ({ shape, size }: MapPin): [number, number] => [size / 2, shape === "draft" ? size - 1 : size / 2];

export const roundPoint = (latitude: number, longitude: number): Coordinates => ({
  latitude: Number(latitude.toFixed(7)),
  longitude: Number(longitude.toFixed(7)),
});
