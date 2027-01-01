import { storeCivilDate, storeCivilInstant } from "./pos-store-hours";

/**
 * Aviso en la caja de que fábrica ya envió el pedido de la sucursal
 * (2027-01-01), para que preparen bidón vacío y devolución antes de que llegue
 * el camión. Spec: docs/product-specs/pos-aviso-camion.md
 *
 * - Enviado antes de las 17:00: el camión ya va en camino.
 * - Enviado a las 17:00 o después: sale al día siguiente a las 8:00. Esa tarde
 *   se avisa que saldrá mañana; al día siguiente, desde que abren la caja, que
 *   sale hoy, y desde las 8:00, que va en camino.
 */

/** Desde esta hora (zona del negocio) lo enviado ya no sale ese día. */
export const RESTOCK_TRUCK_CUTOFF_TIME = "17:00";
/** Hora a la que sale, al día siguiente, lo enviado después del corte. */
export const RESTOCK_TRUCK_DEPARTURE_TIME = "08:00";
/**
 * Cuánto se sigue avisando después de la salida. La oficina puede tardar días
 * en marcar Recibido y el aviso no debe salir con el camión ya descargado; dos
 * días alcanzan para la tienda que no abre el domingo.
 */
export const RESTOCK_TRUCK_NOTICE_HOURS = 48;

export type RestockTruckPhase = "leaves_tomorrow" | "leaves_today" | "on_the_way";

/** Lo que la sesión de la caja trae cuando hay un pedido que avisar. */
export interface RestockTruckNotice {
  orderId: string;
  phase: RestockTruckPhase;
}

export const RESTOCK_TRUCK_MESSAGES: Record<RestockTruckPhase, { title: string; body: string }> = {
  on_the_way: {
    title: "Pedido en camino",
    body: "Prepara bidón vacío y devolución, por favor.",
  },
  leaves_tomorrow: {
    title: "El pedido saldrá mañana a las 8:00",
    body: "Al abrir, prepara bidón y devolución, por favor.",
  },
  leaves_today: {
    title: "El pedido sale hoy a las 8:00",
    body: "Prepara bidón vacío y devolución, por favor.",
  },
};

/** Qué avisar en `now` de un pedido enviado en `sentAt`; `null` = nada. */
export function restockTruckPhase(sentAt: Date, now: Date, timeZone: string): RestockTruckPhase | null {
  const sentDate = storeCivilDate(sentAt, timeZone);
  let departure = sentAt;
  if (sentAt.getTime() >= storeCivilInstant(sentDate, RESTOCK_TRUCK_CUTOFF_TIME, timeZone).getTime()) {
    const [y, m, d] = sentDate.split("-").map(Number);
    const nextDate = new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
    departure = storeCivilInstant(nextDate, RESTOCK_TRUCK_DEPARTURE_TIME, timeZone);
    if (now.getTime() < departure.getTime()) {
      return storeCivilDate(now, timeZone) === sentDate ? "leaves_tomorrow" : "leaves_today";
    }
  }
  const limit = departure.getTime() + RESTOCK_TRUCK_NOTICE_HOURS * 3_600_000;
  return now.getTime() < limit ? "on_the_way" : null;
}
