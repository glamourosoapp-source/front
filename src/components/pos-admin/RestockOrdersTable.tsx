"use client";

import { Chip } from "@mui/material";
import { useRouter } from "next/navigation";
import { config } from "@/config";
import { RESTOCK_ORDER_STATUS } from "@glamouroso/shared/constants";
import { formatMoney } from "@/lib/format-money";
import type { RestockOrder } from "@/types";
import {
  RESTOCK_FOLIO_COLOR,
  RESTOCK_ORIGIN_LABELS,
  restockStatusColor,
  restockStatusLabel,
  formatDateTime,
  isAwaitingFactoryArrival,
  relativeDays,
  restockFolio,
  restockOrderSheetHref,
  restockSentDetail,
} from "./pos-labels";
import { RestockOrderActions, isOpenRestockOrder } from "./RestockOrderActions";
import { useRestockFlowV2 } from "./useRestockFlowV2";

interface RestockOrdersTableProps {
  orders: RestockOrder[];
  canUpdate: boolean;
  canDispatch: boolean;
  onChanged: () => void;
  /** En la bandeja de todas las sucursales se pinta la columna Sucursal. */
  showBranch?: boolean;
  /** Pedidos por recibir: la antigüedad importa más que la fecha exacta. */
  showAge?: boolean;
  emptyText: string;
  loading?: boolean;
}

/** "Recibido 28 sep" / "Enviado por fábrica 30 oct · Juan" / "Salió 12 sep" / "—". */
function arrivalLabel(order: RestockOrder, flowV2: boolean): string {
  if (order.receivedAt) return `Recibido ${formatDateTime(order.receivedAt)}`;
  // Flujo v2: "En camino" ya está en el estado; aquí va cuándo salió y quién lo envió.
  if (flowV2 && order.sentAt) return `Salió ${restockSentDetail(order)}`;
  if (order.status === RESTOCK_ORDER_STATUS.SENT && order.sentAt) return `Enviado por fábrica ${restockSentDetail(order)}`;
  if (order.sentAt) return `${config.factoryModuleEnabled ? "Enviado" : "Salió"} ${formatDateTime(order.sentAt)}`;
  return "—";
}

/**
 * Pedidos a fábrica en una fila cada uno: fecha, estado, partidas, total y la
 * acción que le toca. Clic en la fila abre la hoja del pedido (partidas,
 * devoluciones y formato); la tarjeta completa de antes dejaba el historial
 * como un scroll infinito donde un cancelado pesaba lo mismo que un pendiente.
 */
export function RestockOrdersTable({
  orders,
  canUpdate,
  canDispatch,
  onChanged,
  showBranch = false,
  showAge = false,
  emptyText,
  loading = false,
}: RestockOrdersTableProps) {
  const flowV2 = useRestockFlowV2();
  const router = useRouter();

  return (
    <div className="table-container-premium">
      <table className="table restock-orders-table">
        <thead>
          <tr>
            <th>Folio</th>
            {showBranch ? <th>Sucursal</th> : null}
            <th>Pedido</th>
            <th>Estado</th>
            <th style={{ textAlign: "right" }}>Productos</th>
            <th style={{ textAlign: "right" }}>Total</th>
            <th>Llegada</th>
            <th style={{ textAlign: "right" }} aria-label="Acciones" />
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const items = order.items ?? [];
            const shortItems = items.filter(
              (item) => item.dispatchedQty != null && Number(item.dispatchedQty) < Number(item.requestedQty)
            ).length;
            const returns = order.returns ?? [];
            const href = restockOrderSheetHref(order.id);
            const folio = restockFolio(order.folio);
            return (
              <tr
                key={order.id}
                className="clickable-row"
                onClick={() => router.push(href)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && event.target === event.currentTarget) router.push(href);
                }}
                tabIndex={0}
                style={{ cursor: "pointer" }}
              >
                {/* Sin folio todavía: lo recibe cuando fábrica empieza a prepararlo. */}
                <td
                  style={{ whiteSpace: "nowrap", fontWeight: 800, color: folio ? RESTOCK_FOLIO_COLOR : "var(--muted)" }}
                  title={folio ? undefined : "Recibe folio cuando fábrica empieza a prepararlo"}
                >
                  {folio ?? "—"}
                </td>
                {showBranch ? (
                  <td>
                    <strong>{order.branch?.code}</strong>
                    <div className="page-kicker" style={{ margin: 0 }}>
                      {order.branch?.name}
                    </div>
                  </td>
                ) : null}
                <td style={{ whiteSpace: "nowrap" }}>
                  <strong>{formatDateTime(order.createdAt)}</strong>
                  <div className="page-kicker" style={{ margin: 0 }}>
                    {RESTOCK_ORIGIN_LABELS[order.origin] ?? order.origin}
                    {showAge && isOpenRestockOrder(order) ? ` · ${relativeDays(order.createdAt)}` : ""}
                  </div>
                </td>
                <td>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <Chip
                      size="small"
                      label={restockStatusLabel(order.status, flowV2)}
                      color={restockStatusColor(order.status, flowV2)}
                    />
                    {returns.length ? (
                      <Chip
                        size="small"
                        variant="outlined"
                        label={returns.length === 1 ? "Devolución" : `${returns.length} devoluciones`}
                        sx={{ color: "#b91c1c", borderColor: "#fecaca" }}
                      />
                    ) : null}
                  </div>
                </td>
                <td style={{ textAlign: "right" }}>
                  {items.length}
                  {shortItems ? (
                    <div className="page-kicker" style={{ margin: 0, color: "#92400e", whiteSpace: "nowrap" }}>
                      {isAwaitingFactoryArrival(order)
                        ? shortItems === 1
                          ? "1 va corto"
                          : `${shortItems} van cortos`
                        : shortItems === 1
                          ? "1 llegó incompleto"
                          : `${shortItems} llegaron incompletos`}
                    </div>
                  ) : null}
                </td>
                <td style={{ textAlign: "right", fontWeight: 700 }}>
                  {order.total != null ? formatMoney(order.total) : "—"}
                </td>
                <td className="page-kicker" style={{ margin: 0, whiteSpace: "nowrap" }}>
                  {arrivalLabel(order, flowV2)}
                </td>
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  <RestockOrderActions
                    order={order}
                    canUpdate={canUpdate}
                    canDispatch={canDispatch}
                    onChanged={onChanged}
                  />
                </td>
              </tr>
            );
          })}
          {!orders.length ? (
            <tr>
              <td colSpan={showBranch ? 8 : 7} style={{ textAlign: "center", padding: 24, color: "var(--muted)" }}>
                {loading ? "Cargando..." : emptyText}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
