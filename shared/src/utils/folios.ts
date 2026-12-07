import {
  DEFAULT_ORDER_PAYMENT_METHOD,
  ORDER_PAYMENT_METHODS,
  ORDER_STATUS,
  PAYMENT_STATUS,
} from "../constants";
import type { OrderPaymentMethod } from "../constants";
import { civilDateAndMinutes } from "./delivery-schedule";

/**
 * Reglas puras de Folios (Operación → Folios): el doble check de lo que salió a
 * repartir. Las comparten el Back (validaciones y días en entregar) y el Front
 * (lo que trae prellenado el modal "Confirmar entrega" y los colores de la
 * tabla), así las dos copias dicen lo mismo.
 */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Día civil "YYYY-MM-DD" de un instante en la timezone del negocio. */
export function civilDateOnly(at: Date | string, timeZone: string): string | null {
  const date = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(date.getTime())) return null;
  const { year, month, day } = civilDateAndMinutes(date, timeZone);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Días civiles de `from` a `to` (los dos "YYYY-MM-DD"); null si alguno no es fecha. */
export function civilDaysBetween(
  from: string | null | undefined,
  to: string | null | undefined
): number | null {
  const a = DATE_ONLY.exec(from ?? "");
  const b = DATE_ONLY.exec(to ?? "");
  if (!a || !b) return null;
  const start = Date.UTC(Number(a[1]), Number(a[2]) - 1, Number(a[3]));
  const end = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
  return Math.round((end - start) / 86_400_000);
}

/**
 * Fecha de entrega que propone el modal: la agendada si ya llegó (hoy o antes),
 * porque casi todo se entrega el día que tocaba; si la agendada es futura o el
 * pedido no trae, hoy. Nunca propone una fecha anterior al día en que salió.
 */
export function defaultDeliveredOn(
  scheduledDeliveryDate: string | null | undefined,
  today: string,
  sentOn?: string | null
): string {
  const scheduled = DATE_ONLY.test(scheduledDeliveryDate ?? "") ? (scheduledDeliveryDate as string) : null;
  let proposal = scheduled && scheduled <= today ? scheduled : today;
  if (sentOn && DATE_ONLY.test(sentOn) && proposal < sentOn) proposal = sentOn <= today ? sentOn : today;
  return proposal;
}

/** Forma de pago del pedido si es una de las que ofrece el panel; si no, null. */
export function knownOrderPaymentMethod(value: string | null | undefined): OrderPaymentMethod | null {
  const normalized = (value ?? "").trim().toLowerCase();
  return ORDER_PAYMENT_METHODS.find((method) => method.value === normalized)?.value ?? null;
}

/**
 * Pago que propone el modal: **Pagado** (casi todo se cobra contra entrega) con
 * la forma de pago del pedido, o efectivo si no trae. Un pedido que ya estaba
 * en Parcial conserva Parcial: alguien lo capturó así a propósito.
 */
export function defaultFolioPayment(order: {
  paymentStatus?: string | null;
  paymentMethod?: string | null;
}): { paymentStatus: string; paymentMethod: OrderPaymentMethod } {
  return {
    paymentStatus:
      order.paymentStatus === PAYMENT_STATUS.PARTIAL ? PAYMENT_STATUS.PARTIAL : PAYMENT_STATUS.PAID,
    paymentMethod: knownOrderPaymentMethod(order.paymentMethod) ?? DEFAULT_ORDER_PAYMENT_METHOD,
  };
}

/** Estados desde los que se puede confirmar (o corregir) la entrega de un folio. */
export const FOLIO_CONFIRMABLE_STATUSES: string[] = [
  ORDER_STATUS.NEW,
  ORDER_STATUS.PROCESSING,
  ORDER_STATUS.DELIVERED,
];

export type FolioTone = "confirmed" | "unpaid" | "overdue" | "pending" | "void";

/**
 * Color del renglón: verde = confirmado y pagado; rojo = confirmado sin pagar o
 * parcial; ámbar = por confirmar con la entrega agendada ya vencida; sin color
 * = por confirmar a tiempo. Cancelados y eliminados salen apagados.
 */
export function folioTone(
  row: {
    status: string;
    paymentStatus?: string | null;
    scheduledDeliveryDate?: string | null;
    deliveryConfirmedAt?: string | Date | null;
  },
  today: string
): FolioTone {
  if (!FOLIO_CONFIRMABLE_STATUSES.includes(row.status)) return "void";
  if (row.deliveryConfirmedAt) {
    return row.paymentStatus === PAYMENT_STATUS.PAID ? "confirmed" : "unpaid";
  }
  const scheduled = row.scheduledDeliveryDate ?? "";
  return DATE_ONLY.test(scheduled) && scheduled < today ? "overdue" : "pending";
}
