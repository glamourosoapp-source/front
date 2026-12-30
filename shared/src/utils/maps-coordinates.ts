export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** Caja que cubre México: fuera de aquí la coordenada está mal (o al revés). */
export const MEXICO_BOUNDS = { minLat: 14, maxLat: 33, minLng: -119, maxLng: -86 } as const;

export function isInMexico({ latitude, longitude }: Coordinates): boolean {
  return (
    latitude >= MEXICO_BOUNDS.minLat &&
    latitude <= MEXICO_BOUNDS.maxLat &&
    longitude >= MEXICO_BOUNDS.minLng &&
    longitude <= MEXICO_BOUNDS.maxLng
  );
}

const PAIR = "(-?\\d{1,3}\\.\\d+)(?:,|%2C)(?:\\s|\\+|%20)*(-?\\d{1,3}\\.\\d+)";
/**
 * Del más exacto al menos: el pin del lugar (`!3d…!4d…`), un punto buscado
 * (`q=`, `query=`, `/search/`) y al final el centro de la vista (`/@…`), que
 * puede quedar a varias cuadras del pin.
 */
const PATTERNS = [
  /!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/,
  new RegExp(`[?&](?:q|query|ll|destination|daddr)=(?:loc:)?${PAIR}`),
  new RegExp(`/(?:search|place|dir)/${PAIR}`),
  new RegExp(`/@${PAIR}`),
];

/** Lee coordenadas de un link largo de Google Maps o de un texto "20.67, -103.34". */
export function parseMapsCoordinates(value: string | null | undefined): Coordinates | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const plain = new RegExp(`^${PAIR}$`).exec(text);
  const match = plain ?? PATTERNS.map((pattern) => pattern.exec(text)).find(Boolean);
  if (!match) return null;
  const found = { latitude: Number(match[1]), longitude: Number(match[2]) };
  return isInMexico(found) ? found : null;
}
