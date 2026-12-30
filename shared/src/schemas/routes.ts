import { z } from "zod";
import { MEXICO_BOUNDS } from "../utils/maps-coordinates";

/** Módulo de rutas (solo staging). Plan: docs/exec-plans/active/rutas-entregas.md. */

export const ROUTE_LOCATION_STATUSES = ["pending", "located", "all"] as const;
export const ROUTE_LOCATION_ACTIVITY = ["upcoming", "recent", "all"] as const;
/** "Pidió hace poco": días hacia atrás. */
export const ROUTE_LOCATION_RECENT_DAYS = 90;

export const routeLocationsQuerySchema = z.object({
  status: z.enum(ROUTE_LOCATION_STATUSES).default("pending"),
  activity: z.enum(ROUTE_LOCATION_ACTIVITY).default("recent"),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const routeLocationParamsSchema = z.object({ id: z.string().uuid() });

const latitude = z.number().min(MEXICO_BOUNDS.minLat, "El punto está fuera de México").max(MEXICO_BOUNDS.maxLat, "El punto está fuera de México");
const longitude = z.number().min(MEXICO_BOUNDS.minLng, "El punto está fuera de México").max(MEXICO_BOUNDS.maxLng, "El punto está fuera de México");
/** Huella de la dirección que la persona tenía a la vista al elegir el punto. */
const fingerprint = z.string().max(400);

export const setRouteLocationPointSchema = z.discriminatedUnion("source", [
  z.object({ source: z.literal("manual"), fingerprint, latitude, longitude }),
  z.object({ source: z.literal("maps_link"), fingerprint, latitude, longitude }),
  /** Las coordenadas salen del directorio o del domicilio, no del navegador. */
  z.object({ source: z.literal("drivin"), fingerprint, importedAddressId: z.string().uuid() }),
  z.object({ source: z.literal("pin"), fingerprint }),
]);

export const resolveMapsLinkSchema = z.object({ url: z.string().trim().min(1).max(2000) });

export type RouteLocationsQuery = z.infer<typeof routeLocationsQuerySchema>;
export type SetRouteLocationPointInput = z.infer<typeof setRouteLocationPointSchema>;
export type ResolveMapsLinkInput = z.infer<typeof resolveMapsLinkSchema>;

export type RoutePointSource = "manual" | "maps_link" | "drivin" | "pin";

export interface RouteLocationPoint {
  latitude: number;
  longitude: number;
  source: RoutePointSource;
  confirmedAt: string | null;
}

export interface RouteLocationItem {
  id: string;
  customerId: string;
  customerName: string;
  phone: string | null;
  label: string | null;
  address: string;
  reference: string | null;
  /** none: nunca se ubicó · changed: se ubicó con otra dirección · null: ubicado. */
  pendingReason: "none" | "changed" | null;
  point: RouteLocationPoint | null;
  hasSuggestions: boolean;
  hasMapsLink: boolean;
  nextDeliveryDate: string | null;
  lastOrderAt: string | null;
  recentOrders: number;
}

export interface RouteLocationsResponse {
  items: RouteLocationItem[];
  total: number;
  page: number;
  limit: number;
  /** Del filtro de actividad y la búsqueda, sin el de estado. */
  summary: { pending: number; located: number };
  /** Pedidos por entregar sin domicilio ligado: no pueden salir en esta bandeja. */
  upcomingOrdersWithoutLocation: number;
}

export interface RouteLocationSuggestion {
  key: string;
  source: "drivin" | "pin";
  importedAddressId: string | null;
  name: string | null;
  address: string | null;
  locality: string | null;
  latitude: number;
  longitude: number;
  /** Misma calle y número que el domicilio del CRM. */
  sameAddress: boolean;
  matchedBy: "phone" | "name" | "customer" | "pin";
}

export interface RouteLocationDetail extends RouteLocationItem {
  fingerprint: string;
  mapsUrl: string | null;
  suggestions: RouteLocationSuggestion[];
}

export interface ResolveMapsLinkResponse {
  latitude: number;
  longitude: number;
}
