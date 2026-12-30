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

/* ---------- Pedidos del día, flota, tripulación y bodega ---------- */

export const routeStopParamsSchema = z.object({ id: z.string().uuid(), locationId: z.string().uuid() });

export const routeDayQuerySchema = z.object({ date: z.string().date("Fecha inválida") });

export interface RouteTimeWindow {
  start: string;
  end: string;
}

export interface RouteDayOrder {
  id: string;
  orderNumber: string;
  routeFolio: number | null;
  status: string;
  customerName: string;
  phone: string | null;
  address: string;
  reference: string | null;
  /** Hora de recibir: la del pedido o, si no tiene, la del domicilio. */
  window: RouteTimeWindow | null;
  priority: boolean;
  containers: number;
  total: number;
  /** Lo que el chofer debe cobrar; 0 si ya está pagado. */
  collect: number;
  paymentMethod: string | null;
  locationId: string | null;
  /** no_location: el pedido no tiene domicilio ligado · lo demás, como en la bandeja · null: listo. */
  issue: "no_location" | "none" | "changed" | null;
  point: { latitude: number; longitude: number } | null;
}

export interface RouteDayResponse {
  date: string;
  orders: RouteDayOrder[];
  /** `stops`: domicilios distintos ya ubicados; dos pedidos al mismo domicilio son una parada. */
  summary: { orders: number; located: number; stops: number; containers: number };
}

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida");
const optionalCount = (max: number) => z.number().int("Usa un número entero").min(1, "Debe ser mayor a cero").max(max).nullable();

export const saveRouteDepotSchema = z
  .object({
    name: z.string().trim().min(1, "Escribe el nombre").max(80),
    address: z.string().trim().min(1, "Escribe la dirección").max(300),
    latitude,
    longitude,
    departureTime: clock,
    returnTime: clock,
    serviceMinutes: z.number().int().min(1, "Mínimo 1 minuto").max(120, "Máximo 120 minutos"),
    /** Tiempo extra de manejo por tráfico; el motor calcula con calles vacías. */
    trafficPercent: z.number().int().min(0).max(300, "Máximo 300 %"),
  })
  .refine((depot) => depot.returnTime > depot.departureTime, {
    path: ["returnTime"],
    message: "El regreso debe ser después de la salida",
  });

export const saveRouteVehicleSchema = z.object({
  code: z.string().trim().min(1, "Escribe el nombre del camión").max(40),
  plates: z.string().trim().toUpperCase().max(20).nullable(),
  capacityContainers: z.number().int("Usa un número entero").min(1, "Debe ser mayor a cero").max(2000),
  capacityBoxes: optionalCount(5000),
  maxStops: optionalCount(200),
  isActive: z.boolean(),
});

/** driver: chofer, usará la app · helper: ayudante. */
export const ROUTE_CREW_ROLES = ["driver", "helper"] as const;

export const saveRouteCrewMemberSchema = z.object({
  name: z.string().trim().min(1, "Escribe el nombre").max(120),
  phone: z.string().trim().max(20).nullable(),
  role: z.enum(ROUTE_CREW_ROLES),
  vehicleId: z.string().uuid().nullable(),
  isActive: z.boolean(),
});

export type RouteDayQuery = z.infer<typeof routeDayQuerySchema>;
export type SaveRouteDepotInput = z.infer<typeof saveRouteDepotSchema>;
export type SaveRouteVehicleInput = z.infer<typeof saveRouteVehicleSchema>;
export type SaveRouteCrewMemberInput = z.infer<typeof saveRouteCrewMemberSchema>;
export type RouteDepot = SaveRouteDepotInput;
export type RouteVehicle = SaveRouteVehicleInput & { id: string };
export type RouteCrewMember = SaveRouteCrewMemberInput & { id: string };

export interface RouteFleetResponse {
  depot: RouteDepot | null;
  vehicles: RouteVehicle[];
  crew: RouteCrewMember[];
}

/* ---------- Datos de entrega que el CRM no tenía ---------- */

const optionalText = (max: number) => z.string().trim().max(max).nullable();
const timeWindow = z
  .object({ start: clock, end: clock })
  .refine((window) => window.end > window.start, { path: ["end"], message: "La hora final debe ser después de la inicial" })
  .nullable();

export const saveRouteDeliverySchema = z.object({
  /** Solo este pedido. */
  order: z.object({ window: timeWindow, priority: z.boolean(), driverNote: optionalText(500) }),
  /** Siempre en este domicilio; nulo si el pedido no tiene domicilio ligado. */
  location: z
    .object({
      window: timeWindow,
      serviceMinutes: z.number().int().min(1).max(240).nullable(),
      contactName: optionalText(120),
      contactPhone: optionalText(20),
      instructions: optionalText(500),
    })
    .nullable(),
});
export type RouteDelivery = z.infer<typeof saveRouteDeliverySchema>;

/* ---------- En vivo ---------- */

/** `visited`: el camión se detuvo ahí y nadie marcó el resultado. */
export type RouteStopState = "pending" | "visited" | "delivered" | "partial" | "failed";

/** Todas las horas son "HH:MM" del negocio. */
export interface RouteLiveStop extends RouteStop {
  state: RouteStopState;
  /** Cuándo se marcó o se detuvo el camión; nula si se confirmó en Folios sin la app. */
  at: string | null;
  /** Por qué no se entregó o quedó parcial. */
  reason: string | null;
  /** Llegada corregida con el retraso; nula si no va en camino. */
  eta: string | null;
}

export interface RouteLiveTruck extends Omit<RoutePlanRoute, "stops"> {
  stops: RouteLiveStop[];
  status: "waiting" | "on_route" | "finished";
  startedAt: string | null;
  finishedAt: string | null;
  position: { latitude: number; longitude: number; at: string; speedKmh: number | null } | null;
  /** Por dónde ha pasado, en [latitud, longitud]. */
  trail: [number, number][];
  /** Negativo si va adelantado. */
  delayMinutes: number | null;
}

export interface RouteLiveDay {
  planId: string;
  date: string;
  status: RoutePlanStatus;
  depot: RouteDepot;
  /** Minutos desde la medianoche; nulo si el plan no es de hoy. */
  nowMinutes: number | null;
  unassigned: number;
  routes: RouteLiveTruck[];
}

/* ---------- Análisis de la flota ---------- */

export const routeAnalyticsQuerySchema = z
  .object({ from: z.string().date("Fecha inválida"), to: z.string().date("Fecha inválida") })
  .refine(({ from, to }) => from <= to, { path: ["to"], message: "El fin debe ser después del inicio" })
  .refine(({ from, to }) => Date.parse(to) - Date.parse(from) <= 366 * 86_400_000, { path: ["to"], message: "Elige un año como máximo" });
export type RouteAnalyticsQuery = z.infer<typeof routeAnalyticsQuerySchema>;

/** Un camión en un día con plan aprobado. Km y minutos son los planeados. */
export interface RouteTruckDay {
  date: string;
  vehicleId: string;
  code: string;
  driverName: string | null;
  capacityContainers: number;
  containers: number;
  stops: number;
  /** Paradas con al menos un pedido entregado. */
  visited: number;
  /** Paradas a las que el plan llega después de su horario. */
  late: number;
  distanceKm: number;
  driveMinutes: number;
  serviceMinutes: number;
  /** De la salida al regreso. */
  workMinutes: number;
  /** Pedidos, según lo confirmado en Folios. */
  delivered: number;
  partial: number;
  cancelled: number;
  pending: number;
}

/* ---------- Planes: los pedidos de un día repartidos en camiones ---------- */

const version = z.number().int().min(1);
const vehicleIds = z.array(z.string().uuid()).min(1, "Elige al menos un camión").max(50);

/** Qué queda parejo entre camiones: el número de paradas o las horas de trabajo. */
const balance = z.enum(["stops", "hours"]).default("stops");
export type RouteBalance = z.infer<typeof balance>;

export const createRoutePlanSchema = z.object({ date: z.string().date("Fecha inválida"), vehicleIds, balance });
export const optimizeRoutePlanSchema = z.object({ version, vehicleIds, balance });
export const routePlanVersionSchema = z.object({ version });
/** El acomodo completo. Una parada que no venga en ninguna ruta queda sin asignar. */
export const arrangeRoutePlanSchema = z.object({
  version,
  routes: z
    .array(
      z.object({
        id: z.string().uuid(),
        driverId: z.string().uuid().nullable(),
        stopIds: z.array(z.string().uuid()).max(300),
      })
    )
    .max(50),
});
export type CreateRoutePlanInput = z.infer<typeof createRoutePlanSchema>;
export type OptimizeRoutePlanInput = z.infer<typeof optimizeRoutePlanSchema>;
export type ArrangeRoutePlanInput = z.infer<typeof arrangeRoutePlanSchema>;
export type RoutePlanStatus = "draft" | "approved";

export interface RouteStopOrder {
  id: string;
  orderNumber: string;
  routeFolio: number | null;
  containers: number;
  total: number;
  collect: number;
  paymentMethod: string | null;
  note: string | null;
}

export interface RouteStop {
  id: string;
  locationId: string;
  latitude: number;
  longitude: number;
  customerName: string;
  phone: string | null;
  address: string;
  reference: string | null;
  contact: string | null;
  instructions: string | null;
  window: RouteTimeWindow | null;
  priority: boolean;
  serviceMinutes: number;
  containers: number;
  /** Hora estimada de llegada; nula si no está en una ruta. */
  arrival: string | null;
  late: boolean;
  orders: RouteStopOrder[];
}

export interface RoutePlanRoute {
  id: string;
  vehicleId: string;
  vehicleCode: string;
  capacityContainers: number;
  maxStops: number | null;
  driverId: string | null;
  driverName: string | null;
  containers: number;
  distanceKm: number;
  driveMinutes: number;
  returnTime: string | null;
  /** Trazo por calles (polyline de precisión 5); nulo si el cálculo fue aproximado. */
  geometry: string | null;
  alerts: string[];
  stops: RouteStop[];
}

export interface RoutePlan {
  id: string;
  date: string;
  status: RoutePlanStatus;
  version: number;
  balance: RouteBalance;
  /** Sin motor de calles: km y horas son estimados en línea recta. */
  approximate: boolean;
  /** Hay clave de Google para consultar el tráfico. */
  trafficAvailable: boolean;
  /** Estas horas traen el tráfico de Google: se enseñan solo sobre su mapa y no se guardan. */
  liveTraffic: boolean;
  depot: RouteDepot;
  routes: RoutePlanRoute[];
  unassigned: RouteStop[];
  /** Pedidos del día que no entran por no estar ubicados. */
  unlocated: number;
  /** Lo que cambió en el CRM desde que se armó. */
  changes: { added: number; removed: number };
}

/** Un camión del plan en la lista. Van todos, también los que se quedaron sin paradas: su lugar da el color. */
export interface RoutePlanTruck {
  id: string;
  code: string;
  driverName: string | null;
  stops: number;
  containers: number;
  capacityContainers: number;
  distanceKm: number;
  /** Paradas a las que llega después de su horario. */
  late: number;
  returnTime: string | null;
}

export interface RoutePlanSummary {
  id: string;
  date: string;
  status: RoutePlanStatus;
  balance: RouteBalance;
  trucks: number;
  stops: number;
  orders: number;
  unassigned: number;
  distanceKm: number;
  departureTime: string;
  /** Hora límite de regreso a la bodega. */
  returnLimit: string;
  /** Lo que los choferes deben cobrar. */
  collect: number;
  approvedBy: string | null;
  routes: RoutePlanTruck[];
  /** Lo que falta por revisar en el CRM; nulo en los días que ya pasaron. */
  pending: { added: number; removed: number; unlocated: number } | null;
}
