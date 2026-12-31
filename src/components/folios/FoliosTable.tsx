"use client";

import Link from "next/link";
import { Button, Chip, IconButton, Tooltip } from "@mui/material";
import { Ban, StickyNote, Undo2 } from "lucide-react";
import { ORDER_STATUS, PAYMENT_STATUS, civilDaysBetween, folioTone, isPaidOnDelivery } from "@glamouroso/shared";
import type { FolioTone } from "@glamouroso/shared";
import { GlamLoader } from "@/components/ui/GlamLoader";
import {
  orderCreatorLabel,
  orderStatusLabel,
  orderTeamLabel,
  paymentMethodLabel,
  paymentStatusLabel,
} from "@/constants/orders";
import { businessTimeZone } from "@/lib/business-time";
import { formatDateOnly } from "@/lib/format-date-only";
import { formatMoney } from "@/lib/format-money";
import type { FolioRow } from "@/types";

interface FoliosTableProps {
  rows: FolioRow[];
  /** Hoy en la zona del negocio, como lo manda el servidor. */
  today: string;
  loading: boolean;
  canUpdate: boolean;
  /** Corregir o deshacer una entrega ya confirmada es solo de administradores. */
  canEditConfirmed: boolean;
  /** Puede cancelar el pedido desde Folios (permiso `orderFolios:delete`). */
  canCancel: boolean;
  onConfirm: (row: FolioRow) => void;
  onUndo: (row: FolioRow) => void;
  /** Cancelar el pedido (solo administradores, igual que corregir). */
  onCancel: (row: FolioRow) => void;
  emptyText: string;
}

/** Clase de la franja y el fondo del renglón según su tono. */
const TONE_CLASS: Record<FolioTone, string> = {
  confirmed: "is-success",
  unpaid: "is-error",
  overdue: "is-warning",
  pending: "is-pending",
  void: "is-void",
};

function instant(value: string | null, options: Intl.DateTimeFormatOptions): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("es-MX", { timeZone: businessTimeZone(), ...options });
}

function daysLabel(days: number | null): string {
  if (days == null) return "";
  if (days <= 0) return "el mismo día";
  return days === 1 ? "1 día" : `${days} días`;
}

function paymentColor(status: string): "success" | "error" | "warning" | "default" {
  if (status === PAYMENT_STATUS.PAID) return "success";
  if (status === PAYMENT_STATUS.PARTIAL) return "warning";
  if (status === PAYMENT_STATUS.UNPAID) return "error";
  return "default";
}

/**
 * Folios en una fila cada uno: folio, fechas, cliente, asesor, importe, pago y
 * entrega, con la acción que le toca (Confirmar entrega o Corregir). El color
 * dice el estado de un vistazo: verde = confirmado y pagado, rojo = confirmado
 * sin pagar o parcial, ámbar = por confirmar con la entrega ya vencida.
 */
export function FoliosTable({
  rows,
  today,
  loading,
  canUpdate,
  canEditConfirmed,
  canCancel,
  onConfirm,
  onUndo,
  onCancel,
  emptyText,
}: FoliosTableProps) {
  if (loading && !rows.length) {
    return (
      <div className="table-container-premium restock-orders-wrap">
        <GlamLoader label="Cargando folios…" />
      </div>
    );
  }

  if (!rows.length) {
    return <div className="table-container-premium restock-orders-wrap restock-orders-empty">{emptyText}</div>;
  }

  return (
    <div className={`table-container-premium restock-orders-wrap${loading ? " is-loading" : ""}`} aria-busy={loading}>
      {loading ? (
        <div className="restock-orders-veil">
          <GlamLoader label="Cargando folios…" />
        </div>
      ) : null}
      <table className="table restock-orders-table folios-table">
        <thead>
          <tr>
            <th>Folio</th>
            <th>Fechas</th>
            <th>Cliente</th>
            <th>Asesor</th>
            <th className="is-num">Productos</th>
            <th className="is-num folios-th-stack">
              Bidones
              <br />
              en pedido
            </th>
            <th className="is-num folios-th-stack">
              Bidones
              <br />
              cobrados
            </th>
            <th className="is-num folios-th-stack">
              Bidones
              <br />
              a cambio
            </th>
            <th className="is-num">Total</th>
            <th>Pago</th>
            <th>Entrega</th>
            <th className="restock-orders-action" aria-label="Acciones" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const tone = folioTone(row, today);
            const confirmed = Boolean(row.deliveryConfirmedAt);
            const isVoid = tone === "void";
            const team = orderTeamLabel(row);
            const outDays = civilDaysBetween(row.sentOn, today);
            // Bidones que llevó la entrega = los que se cobraron + los que dio a cambio.
            const containersCharged = Number(row.containersCount || 0);
            const containersExchanged = Number(row.deliveryContainersExchanged || 0);
            const containersInOrder = row.containersCount != null ? containersCharged + containersExchanged : null;
            return (
              <tr key={row.id} className={TONE_CLASS[tone]}>
                <td className="restock-orders-folio folios-folio">
                  <strong>{row.routeFolio}</strong>
                  <small>
                    <Link href={`/dashboard/orders/${row.id}`} title="Abrir el pedido">
                      {row.orderNumber}
                    </Link>
                  </small>
                </td>
                <td className="restock-orders-date">
                  <strong>{instant(row.createdAt, { day: "2-digit", month: "short" })}</strong>
                  <small>
                    {row.printedAt
                      ? `Salió ${instant(row.printedAt, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}`
                      : ""}
                  </small>
                </td>
                <td className="folios-customer">
                  {row.customer ? (
                    <Link href={`/dashboard/customers/${row.customer.id}`} title="Abrir el cliente">
                      {row.customer.name}
                    </Link>
                  ) : (
                    "—"
                  )}
                </td>
                <td>
                  {orderCreatorLabel(row)}
                  {team !== "—" ? <small>{team}</small> : null}
                </td>
                <td className="is-num folios-breakdown">
                  {row.subtotal != null ? formatMoney(row.subtotal) : "—"}
                  {Number(row.deliveryFee || 0) ? <small>+ envío {formatMoney(row.deliveryFee as number | string)}</small> : null}
                  {Number(row.discount || 0) ? <small>− desc. {formatMoney(row.discount as number | string)}</small> : null}
                </td>
                <td className="is-num folios-breakdown">
                  {containersInOrder != null ? (
                    containersInOrder || <span className="folios-breakdown-empty">—</span>
                  ) : (
                    <span className="folios-breakdown-empty">—</span>
                  )}
                </td>
                <td className="is-num folios-breakdown">
                  {containersCharged ? (
                    <>
                      {containersCharged}
                      <small>{formatMoney(row.containersFee as number | string)}</small>
                    </>
                  ) : (
                    <span className="folios-breakdown-empty">—</span>
                  )}
                </td>
                <td className="is-num folios-breakdown">
                  {containersExchanged ? (
                    <span title="Vacíos que el cliente entregó a cambio">{containersExchanged}</span>
                  ) : (
                    <span className="folios-breakdown-empty">—</span>
                  )}
                </td>
                <td className="is-num restock-orders-total">
                  <strong>{formatMoney(row.total)}</strong>
                  {row.deliveryOriginalTotal != null && Number(row.deliveryOriginalTotal) !== Number(row.total) ? (
                    <small
                      className="folios-total-before"
                      title={
                        Number(row.deliveryAdjustment || 0)
                          ? "Importe ajustado a mano al confirmar"
                          : Number(row.deliveryContainersExchanged || 0)
                            ? "Bidones a cambio o productos regresados al entregar"
                            : "Regresaron productos al entregar"
                      }
                    >
                      antes {formatMoney(row.deliveryOriginalTotal)}
                    </small>
                  ) : null}
                </td>
                <td>
                  <Chip
                    size="small"
                    label={paymentStatusLabel(row.paymentStatus)}
                    color={paymentColor(row.paymentStatus)}
                    variant={confirmed ? "filled" : "outlined"}
                  />
                  <small>
                    {row.posSaleId && !isPaidOnDelivery(row.posSale?.paymentMethod)
                      ? `Cobrado en caja${row.paymentMethod ? ` · ${paymentMethodLabel(row.paymentMethod)}` : ""}`
                      : row.posSaleId && !confirmed
                        ? "Efectivo al entregar"
                        : row.paymentMethod
                        ? paymentMethodLabel(row.paymentMethod)
                        : ""}
                  </small>
                </td>
                <td className="folios-delivery">
                  {isVoid ? (
                    <>
                      <Chip size="small" variant="outlined" label={orderStatusLabel(row.status)} />
                      {row.cancelledAt ? (
                        <small>
                          {new Date(row.cancelledAt).toLocaleDateString("es-MX", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </small>
                      ) : null}
                      {row.deliveryNote ? (
                        <small className="folios-note" title={row.deliveryNote}>
                          <StickyNote size={13} />
                          <span>{row.deliveryNote}</span>
                        </small>
                      ) : null}
                    </>
                  ) : confirmed ? (
                    <>
                      <strong>{formatDateOnly(row.deliveredOn) || "—"}</strong>
                      <small>
                        {row.daysToDeliver != null
                          ? row.daysToDeliver <= 0
                            ? "Entregado el día que salió"
                            : `${daysLabel(row.daysToDeliver)} en entregar`
                          : "Entregado"}
                        {row.deliveryConfirmer?.name ? ` · confirmó ${row.deliveryConfirmer.name}` : ""}
                      </small>
                      {row.deliveryNote ? (
                        <small className="folios-note" title={row.deliveryNote}>
                          <StickyNote size={13} />
                          <span>{row.deliveryNote}</span>
                        </small>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <strong>
                        {row.scheduledDeliveryDate ? formatDateOnly(row.scheduledDeliveryDate) : "Sin fecha"}
                      </strong>
                      <small className={tone === "overdue" ? "folios-overdue" : undefined}>
                        {tone === "overdue" ? "Atrasado" : "Agendada"}
                        {outDays != null && outDays > 0 ? ` · salió hace ${daysLabel(outDays)}` : ""}
                        {row.status === ORDER_STATUS.DELIVERED ? " · marcado entregado en Pedidos" : ""}
                      </small>
                    </>
                  )}
                </td>
                <td className="restock-orders-action">
                  {!isVoid && canCancel ? (
                    <Tooltip title="Cancelar el pedido" arrow>
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => onCancel(row)}
                        aria-label={`Cancelar el pedido del folio ${row.routeFolio}`}
                      >
                        <Ban size={16} />
                      </IconButton>
                    </Tooltip>
                  ) : null}
                  {isVoid || !canUpdate ? null : confirmed ? (
                    canEditConfirmed ? (
                      <>
                        <Tooltip title="Deshacer la confirmación" arrow>
                          <IconButton size="small" onClick={() => onUndo(row)} aria-label={`Deshacer la confirmación del folio ${row.routeFolio}`}>
                            <Undo2 size={16} />
                          </IconButton>
                        </Tooltip>
                        <Button size="small" onClick={() => onConfirm(row)}>
                          Corregir
                        </Button>
                      </>
                    ) : null
                  ) : (
                    <Button size="small" variant="contained" onClick={() => onConfirm(row)}>
                      Confirmar entrega
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
