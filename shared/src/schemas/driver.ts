import { z } from "zod";
import { ORDER_PAYMENT_METHOD_VALUES } from "../constants";
import type { RouteTimeWindow } from "./routes";

/** Contrato de la app de chofer (`/api/driver`). Plan: docs/exec-plans/active/app-chofer.md. */

/** Los motivos que los choferes ya usaban en Driv.in. */
export const DRIVER_PARTIAL_REASONS = ["No se quedó todo", "Faltó producto", "Otro"] as const;
export const DRIVER_FAILED_REASONS = [
  "No había nadie",
  "Pidió reprogramar",
  "No tenía dinero",
  "No alcanzó el horario",
  "No lo pidió",
  "Otro",
] as const;
export const DRIVER_NO_PHOTO_REASONS = ["La cámara no funciona", "El cliente no quiso", "Otro"] as const;
export const DRIVER_PAUSE_REASONS = ["Comida", "Falla mecánica", "Llanta ponchada"] as const;

export const DRIVER_MAX_PHOTOS = 3;
export const DRIVER_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const DRIVER_EVENTS_PER_REQUEST = 50;
export const DRIVER_POSITIONS_PER_REQUEST = 200;

/* ---------- Acceso ---------- */

export const driverPairSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/, "El código tiene 8 letras y números"),
  model: z.string().trim().max(80).nullable(),
  appVersion: z.string().trim().max(40).nullable(),
});
export type DriverPairInput = z.infer<typeof driverPairSchema>;

export interface DriverSession {
  token: string;
  driver: { id: string; name: string };
}

/** Lo que da la oficina: se enseña una vez y vence pronto. */
export interface DriverAccessCode {
  code: string;
  expiresAt: string;
}

export interface DriverDevice {
  driverId: string;
  model: string | null;
  appVersion: string | null;
  lastSeenAt: string;
  /** Entregas y fotos que ese celular dijo tener sin enviar. */
  pending: number;
}

/* ---------- Ruta del día ---------- */

export interface DriverProduct {
  id: string;
  name: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  carriesContainer: boolean;
}

export interface DriverOrder {
  id: string;
  orderNumber: string;
  routeFolio: number | null;
  containers: number;
  total: number;
  /** Para recalcular el cobro con la regla de Folios si regresa productos o entrega bidones vacíos. */
  deliveryFee: number;
  discount: number;
  /** partial: tiene un abono y la oficina debe decir cuánto falta. */
  payment: "due" | "paid" | "partial";
  paymentMethod: string | null;
  note: string | null;
  cancelled: boolean;
  products: DriverProduct[];
}

export type DriverResult = "delivered" | "partial" | "failed";

export interface DriverStop {
  locationId: string;
  customerName: string;
  phone: string | null;
  address: string;
  reference: string | null;
  contact: string | null;
  instructions: string | null;
  latitude: number;
  longitude: number;
  window: RouteTimeWindow | null;
  priority: boolean;
  /** "HH:MM" estimada. */
  arrival: string | null;
  containers: number;
  orders: DriverOrder[];
  /** Último resultado que tiene el servidor, lo haya marcado este chofer u otro. */
  result: { type: DriverResult; at: string; reason: string | null; mine: boolean } | null;
}

export interface DriverRoute {
  planId: string;
  /** "YYYY-MM-DD" del negocio. */
  date: string;
  version: number;
  vehicleId: string;
  vehicleCode: string;
  driverName: string;
  departureTime: string;
  depot: { name: string; latitude: number; longitude: number };
  /** La oficina reabrió el plan: esta es la última versión que se aprobó. */
  changing: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  stops: DriverStop[];
}

/* ---------- Eventos ---------- */

const position = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).nullable(),
});

const text = (max: number) => z.string().trim().max(max).nullable().default(null);

const orderResult = z.object({
  id: z.string().uuid(),
  result: z.enum(["delivered", "partial", "failed"]),
  /** Nulo si no había que cobrar; `none`: no pagó. */
  payment: z.enum([...ORDER_PAYMENT_METHOD_VALUES, "none"]).nullable().default(null),
  /** Productos que el cliente no se quedó. */
  returned: z.array(z.object({ id: z.string().uuid(), quantity: z.number().positive().max(100_000) })).max(200).default([]),
});

const base = {
  id: z.string().uuid(),
  planId: z.string().uuid(),
  vehicleId: z.string().uuid(),
  occurredAt: z.string().datetime({ offset: true }),
};

const stopDetail = {
  comment: text(500),
  receivedBy: text(120),
  emptyContainers: z.number().int().min(0).max(1000).nullable().default(null),
  /** Trazo de la firma en un cuadro de 300 × 150; solo M, L y números. */
  signature: z.string().max(30_000).regex(/^[ML0-9 .-]*$/, "Firma inválida").nullable().default(null),
  photos: z.number().int().min(0).max(DRIVER_MAX_PHOTOS),
  noPhotoReason: z.enum(DRIVER_NO_PHOTO_REASONS).nullable().default(null),
  position: position.nullable().default(null),
  orders: z.array(orderResult).min(1).max(50),
};
const stopBase = { ...base, locationId: z.string().uuid() };

export const driverEventSchema = z
  .discriminatedUnion("type", [
    z.object({ ...base, type: z.enum(["start", "finish", "resume"]), detail: z.object({ position: position.nullable().default(null) }) }),
    z.object({ ...base, type: z.literal("pause"), detail: z.object({ reason: z.enum(DRIVER_PAUSE_REASONS), position: position.nullable().default(null) }) }),
    z.object({ ...stopBase, type: z.literal("reopened"), detail: z.object({}) }),
    z.object({ ...stopBase, type: z.literal("delivered"), detail: z.object({ ...stopDetail, reason: z.null().default(null) }) }),
    z.object({ ...stopBase, type: z.literal("partial"), detail: z.object({ ...stopDetail, reason: z.enum(DRIVER_PARTIAL_REASONS) }) }),
    z.object({ ...stopBase, type: z.literal("failed"), detail: z.object({ ...stopDetail, reason: z.enum(DRIVER_FAILED_REASONS) }) }),
  ])
  .superRefine((event, ctx) => {
    if ("photos" in event.detail && event.detail.photos === 0 && !event.detail.noPhotoReason) {
      ctx.addIssue({ code: "custom", message: "Falta la foto o el motivo", path: ["detail", "photos"] });
    }
  });
export type DriverEvent = z.infer<typeof driverEventSchema>;

/** Cada evento se valida aparte: uno malo no detiene a los demás. */
export const driverEventsSchema = z.object({ events: z.array(z.unknown()).min(1).max(DRIVER_EVENTS_PER_REQUEST) });

/** review: se guardó, pero la oficina debe revisarlo · rejected: no se guardó. */
export interface DriverEventReceipt {
  id: string | null;
  status: "saved" | "review" | "rejected";
  message: string | null;
}

/* ---------- Ubicación ---------- */

export const driverPositionsSchema = z.object({
  planId: z.string().uuid(),
  vehicleId: z.string().uuid(),
  positions: z
    .array(position.extend({ speed: z.number().min(0).nullable(), recordedAt: z.string().datetime({ offset: true }) }))
    .min(1)
    .max(DRIVER_POSITIONS_PER_REQUEST),
});
export type DriverPositionsInput = z.infer<typeof driverPositionsSchema>;

export const driverPhotoQuerySchema = z.object({ event: z.string().uuid() });
export const driverRouteQuerySchema = z.object({ pending: z.coerce.number().int().min(0).max(10_000).default(0) });

/* ---------- Lo que ve la oficina de una parada ---------- */

export interface DriverStopReport {
  id: string;
  type: DriverResult | "reopened";
  at: string;
  receivedAt: string;
  driverName: string | null;
  vehicleCode: string;
  /** Por qué hay que revisarlo; nulo si todo cuadra. */
  review: string | null;
  reason: string | null;
  comment: string | null;
  receivedBy: string | null;
  emptyContainers: number | null;
  signature: string | null;
  noPhotoReason: string | null;
  /** Metros entre donde se marcó y el punto del cliente. */
  distanceM: number | null;
  orders: z.infer<typeof orderResult>[];
  /** Enlaces que caducan en 5 minutos. */
  photos: { id: string; url: string }[];
  /** Fotos que el chofer tomó y aún no llegan. */
  photosPending: number;
}
