"use client";

import { useEffect, useState } from "react";
import { Check, Truck } from "lucide-react";
import { RESTOCK_TRUCK_MESSAGES, type RestockTruckNotice } from "@glamouroso/shared";

const ACK_KEY = "glam-pos-restock-notice-ack";

/** El aviso de la tarde y el de "en camino" se confirman por separado. */
function ackValue(notice: RestockTruckNotice): string {
  return `${notice.orderId}:${notice.phase}`;
}

/** Último aviso confirmado en esta PC (si el navegador no deja guardar, vuelve a salir al recargar). */
export function useRestockNotice(notice: RestockTruckNotice | null) {
  const [acked, setAcked] = useState<string | null>(null);

  useEffect(() => {
    try {
      setAcked(window.localStorage.getItem(ACK_KEY));
    } catch {
      /* sin almacenamiento: se muestra */
    }
  }, []);

  const acknowledge = () => {
    if (!notice) return;
    const value = ackValue(notice);
    setAcked(value);
    try {
      window.localStorage.setItem(ACK_KEY, value);
    } catch {
      /* queda confirmado mientras no se recargue */
    }
  };

  return { visible: notice && ackValue(notice) !== acked ? notice : null, acknowledge };
}

/**
 * Fábrica ya envió el pedido de esta sucursal. Es una franja y no una ventana a
 * propósito: llega a media venta y no debe quitarle el foco al lector de códigos
 * ni cerrarse sola con el Enter que manda. Se queda hasta tocar "Enterado".
 */
export function PosRestockNotice({ notice, onAcknowledge }: { notice: RestockTruckNotice; onAcknowledge: () => void }) {
  const message = RESTOCK_TRUCK_MESSAGES[notice.phase];
  return (
    <div className="pos-restock-notice" role="alert">
      <Truck size={30} aria-hidden />
      <div className="pos-restock-notice-text">
        <strong>{message.title}</strong>
        <span>{message.body}</span>
      </div>
      <button type="button" onClick={onAcknowledge}>
        <Check size={18} aria-hidden /> Enterado
      </button>
    </div>
  );
}
