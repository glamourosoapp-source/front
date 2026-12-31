import { z } from "zod";
import { paginationSchema } from "./common";
import {
  FACTORY_RETURN_REASONS,
  POS_DELIVERY_PAYMENT_METHOD_VALUES,
  POS_PAYMENT_METHOD_VALUES,
  POS_SALE_KINDS,
  POS_SALE_STATUS,
  POS_SALE_UNITS,
  PRICING_TIERS,
} from "../constants";
import { WEEKLY_SURVEY_CAPS, WEEKLY_SURVEY_TEXT_MAX } from "../pos-weekly-survey";

const optionalString = z.union([z.string(), z.literal(""), z.null()]).optional();

/** Máximo de decimales de una cantidad en litros (mililitro más cercano no aplica en caja). */
const LITER_DECIMALS = 2;

function hasTooManyDecimals(value: number, decimals: number): boolean {
  const factor = 10 ** decimals;
  return Math.abs(value * factor - Math.round(value * factor)) > 1e-9;
}

/**
 * Partida del ticket. Dos formas:
 * - `piece`: `productId` + cantidad entera (envase cerrado del catálogo).
 * - `liter`: `lineId` + litros con hasta dos decimales (servidos del bidón).
 *
 * El precio NUNCA viaja en el body: lo resuelve el servidor con
 * `priceBulkLiters`/`pricePieces` contra el catálogo de la organización.
 */
const saleItemFields = {
  saleUnit: z.enum([POS_SALE_UNITS.PIECE, POS_SALE_UNITS.LITER]),
  productId: z.union([z.string().uuid(), z.null()]).optional(),
  lineId: z.union([z.string().uuid(), z.null()]).optional(),
  quantity: z.coerce.number().positive().max(100_000),
};

/** Pieza entera con producto, o litros (dos decimales) con línea: la venta y la devolución a fábrica. */
function refineSaleItem(
  value: { saleUnit: string; productId?: string | null; lineId?: string | null; quantity: number },
  ctx: z.RefinementCtx
) {
  if (value.saleUnit === POS_SALE_UNITS.PIECE) {
    if (!value.productId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Una partida por pieza necesita productId",
        path: ["productId"],
      });
    }
    if (!Number.isInteger(value.quantity)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Las piezas se venden en cantidades enteras",
        path: ["quantity"],
      });
    }
    return;
  }
  if (!value.lineId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Una partida por litro necesita lineId",
      path: ["lineId"],
    });
  }
  if (hasTooManyDecimals(value.quantity, LITER_DECIMALS)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Los litros admiten hasta dos decimales",
      path: ["quantity"],
    });
  }
}

export const posSaleItemSchema = z
  .object({
    ...saleItemFields,
    priceTier: z.enum([PRICING_TIERS.RETAIL, PRICING_TIERS.WHOLESALE]).optional(),
    notes: optionalString,
  })
  .superRefine(refineSaleItem);

export const createPosSaleSchema = z.object({
  /** Solo la manda un admin sin sucursal fija; el cajero la toma de su usuario. */
  branchId: z.union([z.string().uuid(), z.null()]).optional(),
  /** Generada por la caja al abrir el modal de cobro: reintentar no duplica el ticket. */
  idempotencyKey: z.string().min(8).max(120),
  /** null o ausente = venta de mostrador (cliente genérico). */
  customerId: z.union([z.string().uuid(), z.null()]).optional(),
  items: z.array(posSaleItemSchema).min(1).max(200),
  discount: z.coerce.number().min(0).max(1_000_000).default(0),
  paymentMethod: z.enum(POS_PAYMENT_METHOD_VALUES).default(POS_PAYMENT_METHOD_VALUES[0]),
  amountTendered: z.coerce.number().min(0).max(1_000_000),
  notes: optionalString,
});

/**
 * Venta a domicilio desde la caja: se cobra como cualquier venta, pero la
 * surte la fábrica, así que no descuenta inventario de la sucursal y nace con
 * un pedido del CRM ligado. Necesita red (el pedido y el cliente viven en el
 * servidor), así que el folio lo pone la caja y viaja aquí como en la cola.
 *
 * Solo envases y piezas: un pedido del CRM va por producto del catálogo, y
 * los litros sueltos de una línea no lo son.
 */
export const createPosHomeDeliverySchema = z.object({
  /** Solo la manda un admin sin sucursal fija; el cajero la toma de su usuario. */
  branchId: z.union([z.string().uuid(), z.null()]).optional(),
  /** Reintentar con la misma clave devuelve el mismo ticket y el mismo pedido. */
  idempotencyKey: z.string().min(8).max(120),
  /** Folio que puso la caja (`SUC-YYYYMMDD-NNNN`); ausente = lo asigna el servidor. */
  ticketNumber: z.union([z.string().min(3).max(40), z.null()]).optional(),
  /** Cliente registrado: obligatorio, el pedido del CRM siempre lleva uno. */
  customerId: z.string().uuid(),
  /** Domicilio guardado del cliente adonde se entrega: obligatorio. */
  customerLocationId: z.string().uuid(),
  items: z
    .array(
      posSaleItemSchema.refine((item) => item.saleUnit === POS_SALE_UNITS.PIECE, {
        message: "La venta a domicilio no acepta litros sueltos: solo envases y piezas",
        path: ["saleUnit"],
      })
    )
    .min(1)
    .max(200),
  discount: z.coerce.number().min(0).max(1_000_000).default(0),
  paymentMethod: z.enum(POS_DELIVERY_PAYMENT_METHOD_VALUES).default(POS_PAYMENT_METHOD_VALUES[0]),
  amountTendered: z.coerce.number().min(0).max(1_000_000),
  /** Notas del ticket (las del cobro, F4). */
  notes: optionalString,
  /** Nota para el repartidor: referencias, horario. Va al pedido. */
  deliveryNotes: z.union([z.string().max(500), z.literal(""), z.null()]).optional(),
});

/**
 * Devolución a fábrica desde la caja: el producto roto o echado a perder que
 * se lleva el transportista. Las partidas se capturan como en una venta (así
 * descuentan lo mismo: litros de la línea, envase y tapa) y cada una lleva su
 * motivo. Se liga al pedido de surtido que llegó (el que trae el transportista).
 */
export const createFactoryReturnSchema = z.object({
  /** Solo la manda un admin sin sucursal fija; el cajero la toma de su usuario. */
  branchId: z.union([z.string().uuid(), z.null()]).optional(),
  /** Reintentar no duplica la devolución. */
  idempotencyKey: z.string().min(8).max(120),
  restockOrderId: z.union([z.string().uuid(), z.null()]).optional(),
  items: z
    .array(
      z
        .object({
          ...saleItemFields,
          reason: z.enum([
            FACTORY_RETURN_REASONS.BROKEN,
            FACTORY_RETURN_REASONS.SPOILED,
            FACTORY_RETURN_REASONS.EXPIRED,
            FACTORY_RETURN_REASONS.OTHER,
          ]),
        })
        .superRefine(refineSaleItem)
    )
    .min(1)
    .max(200),
  notes: z.union([z.string().max(500), z.literal(""), z.null()]).optional(),
});

export const voidPosSaleSchema = z.object({
  reason: z.string().min(3).max(200),
});

export const markPosSalePrintedSchema = z.object({
  /** Por dónde salió el ticket: agente local, diálogo del navegador, o no se imprimió. */
  target: z.enum(["agent", "browser", "none"]).default("agent"),
});

export const queryPosSalesSchema = paginationSchema.extend({
  branchId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
  customerId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
  cashierUserId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
  status: z
    .union([
      z.enum([POS_SALE_STATUS.COMPLETED, POS_SALE_STATUS.VOIDED]),
      z.literal(""),
      z.null(),
    ])
    .optional(),
  kind: z
    .union([
      z.enum([POS_SALE_KINDS.COUNTER, POS_SALE_KINDS.HOME_DELIVERY]),
      z.literal(""),
      z.null(),
    ])
    .optional(),
  /** Día de negocio (YYYY-MM-DD) en la zona de la organización. */
  date: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(""), z.null()]).optional(),
  from: z.union([z.string(), z.literal(""), z.null()]).optional(),
  to: z.union([z.string(), z.literal(""), z.null()]).optional(),
});

/**
 * Ticket por folio para devolverlo desde la caja: el escáner lee el folio
 * impreso, o el cajero lo teclea. Solo de la sucursal de la caja.
 */
export const lookupPosSaleSchema = z.object({
  ticketNumber: z.string().trim().min(5).max(40),
  branchId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
});

/** Devoluciones de cliente para el panel: por sucursal, rango de días o ticket. */
export const queryPosReturnsSchema = paginationSchema.extend({
  branchId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
  saleId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
  from: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(""), z.null()]).optional(),
  to: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(""), z.null()]).optional(),
});

export const queryPosCatalogSchema = z.object({
  branchId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
  /** Versión que ya tiene la caja: si coincide, el server responde sin cuerpo. */
  version: z.union([z.string().max(64), z.literal(""), z.null()]).optional(),
});

export const lookupPosProductSchema = z.object({
  /** Código de barras, sku de eleventa o posId. */
  code: z.string().min(1).max(64),
  branchId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
});

export const searchPosProductsSchema = z.object({
  q: z.string().min(1).max(80),
  branchId: z.union([z.string().uuid(), z.literal(""), z.null()]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

/** Alta rápida de cliente desde la caja: lo que se puede pedir sin frenar la fila. */
export const posCustomerSchema = z.object({
  name: z.string().min(2).max(140),
  phone: z.string().min(7).max(24),
  birthday: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(""), z.null()]).optional(),
  email: z.union([z.string().email(), z.literal(""), z.null()]).optional(),
});

export const lookupPosCustomerSchema = z.object({
  phone: z.string().min(4).max(24),
});

export type CreatePosSaleInput = z.infer<typeof createPosSaleSchema>;
export type CreatePosHomeDeliveryInput = z.infer<typeof createPosHomeDeliverySchema>;
export type CreateFactoryReturnInput = z.infer<typeof createFactoryReturnSchema>;
export type PosSaleItemInput = z.infer<typeof posSaleItemSchema>;

/**
 * Encuesta de los lunes (2026-12-20): tapas que necesita la sucursal (varias o
 * ninguna) y sugerencias de color de microfibra, en texto libre y opcionales.
 */
const surveyText = z
  .union([z.string().trim().max(WEEKLY_SURVEY_TEXT_MAX), z.null()])
  .optional()
  .transform((value) => (value ? value : null));

export const posWeeklySurveySchema = z.object({
  branchId: z.string().uuid().optional(),
  caps: z.array(z.enum(WEEKLY_SURVEY_CAPS)).max(WEEKLY_SURVEY_CAPS.length).default([]),
  microfiberColor: surveyText,
  microfiber50x100Color: surveyText,
  microfiberKitchenColor: surveyText,
});
export type PosWeeklySurveyInput = z.infer<typeof posWeeklySurveySchema>;

/** Fábrica lee las respuestas de una semana (por omisión, la en curso). */
export const queryWeeklySurveysSchema = z.object({
  weekDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  branchId: z.string().uuid().optional(),
});
