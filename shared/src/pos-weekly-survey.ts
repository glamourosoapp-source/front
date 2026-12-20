/**
 * Encuesta de los lunes en la caja (2026-12-20).
 *
 * Cada lunes, antes de la primera venta, la caja de cada sucursal contesta qué
 * tapas necesita (1 L, 5 L, galón: varias o ninguna) y sugiere colores de
 * microfibra (normal, 50 x 100 y de cocina). Una respuesta por sucursal por
 * semana: basta con que una caja de la tienda conteste. Fábrica (Richi y Alex)
 * la lee en su app para armar los pedidos.
 * Spec: docs/product-specs/pos-encuesta-lunes.md
 */

export const WEEKLY_SURVEY_CAPS = ["1l", "5l", "galon"] as const;
export type WeeklySurveyCap = (typeof WEEKLY_SURVEY_CAPS)[number];

export const WEEKLY_SURVEY_CAP_LABELS: Record<WeeklySurveyCap, string> = {
  "1l": "Tapa de 1 L",
  "5l": "Tapa de 5 L",
  galon: "Tapa de galón",
};

/** Largo máximo de cada sugerencia de color. */
export const WEEKLY_SURVEY_TEXT_MAX = 200;

/** Lo que contesta la caja. */
export interface WeeklySurveyAnswers {
  caps: WeeklySurveyCap[];
  microfiberColor: string | null;
  microfiber50x100Color: string | null;
  microfiberKitchenColor: string | null;
}

/** Una respuesta guardada: la semana se nombra por su lunes. */
export interface WeeklySurveyResponse extends WeeklySurveyAnswers {
  id: string;
  branchId: string;
  branch?: { id: string; code?: string | null; name: string } | null;
  /** Lunes de la semana, "YYYY-MM-DD". */
  weekDate: string;
  answeredBy?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt?: string;
}

/** Lo que la sesión de la caja dice de la encuesta de hoy. */
export interface WeeklySurveyStatus {
  /** Lunes de la semana en curso, "YYYY-MM-DD". */
  weekDate: string;
  /** Hoy es lunes en la zona del negocio. */
  isSurveyDay: boolean;
  /** Ya contestó alguna caja de la sucursal esta semana. */
  answered: boolean;
  /** Hoy es lunes y nadie ha contestado: la caja no cobra hasta contestar. */
  pending: boolean;
}

/** Lunes ("YYYY-MM-DD") de la semana de una fecha civil "YYYY-MM-DD". */
export function weeklySurveyMonday(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const utc = Date.UTC(y!, (m ?? 1) - 1, d ?? 1);
  const dow = new Date(utc).getUTCDay(); // 0 domingo … 6 sábado
  const back = (dow + 6) % 7; // días desde el lunes
  return new Date(utc - back * 86_400_000).toISOString().slice(0, 10);
}

/** La fecha civil "YYYY-MM-DD" cae en lunes. */
export function isWeeklySurveyDay(date: string): boolean {
  return weeklySurveyMonday(date) === date;
}

/** Texto corto de las tapas pedidas: "1 L, galón" o "Ninguna". */
export function weeklySurveyCapsLabel(caps: readonly string[] | null | undefined): string {
  const picked = WEEKLY_SURVEY_CAPS.filter((cap) => caps?.includes(cap));
  if (!picked.length) return "Ninguna";
  return picked.map((cap) => WEEKLY_SURVEY_CAP_LABELS[cap].replace("Tapa de ", "")).join(", ");
}

/** Lo que lee fábrica: las respuestas de una semana y quién falta. */
export interface WeeklySurveyWeek {
  weekDate: string;
  items: WeeklySurveyResponse[];
  /** Sucursales activas que no han contestado esa semana. */
  missing: Array<{ id: string; code?: string | null; name: string }>;
}
