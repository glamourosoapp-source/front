"use client";

import { Chip } from "@mui/material";
import { PackageCheck, Truck } from "lucide-react";
import { GlamLoader } from "@/components/ui/GlamLoader";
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
  formatDateTimeShort,
  isAwaitingFactoryArrival,
  relativeDays,
  restockFolio,
  restockOrderSheetHref,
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

/** Envío y llegada en dos renglones: lo último que pasó arriba y el detalle (quién, camión, chofer) abajo. */
function shipment(order: RestockOrder, flowV2: boolean): { arrived: boolean; main: string; sub: string | null } | null {
  const sender = order.senderEntry?.name ?? (order as { sender?: { name?: string | null } | null }).sender?.name?.trim();
  const crew = [
    sender,
    order.truckEntry?.name ? `Camión ${order.truckEntry.name}` : null,
    order.driverEntry?.name ? `Chofer ${order.driverEntry.name}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  if (order.receivedAt) {
    return {
      arrived: true,
      main: `Recibido ${formatDateTimeShort(order.receivedAt)}`,
      sub: order.sentAt ? [`Salió ${formatDateTimeShort(order.sentAt)}`, crew].filter(Boolean).join(" · ") : null,
    };
  }
  if (!order.sentAt) return null;
  // Flujo v2: "En camino" ya está en el estado; aquí va cuándo salió y quién lo envió.
  const verb = flowV2
    ? "Salió"
    : order.status === RESTOCK_ORDER_STATUS.SENT
      ? "Enviado por fábrica"
      : config.factoryModuleEnabled
        ? "Enviado"
        : "Salió";
  return { arrived: false, main: `${verb} ${formatDateTimeShort(order.sentAt)}`, sub: crew || null };
}

/**
 * Pedidos a fábrica en una fila cada uno: folio, sucursal, fecha, estado,
 * envío y llegada, productos, total y la acción que le toca. Clic en la fila
 * abre la hoja del pedido (partidas, devoluciones y formato). Acepta el pedido
 * completo o el de la lista resumida (`itemsCount`, `shortItemsCount`,
 * `returnsCount`, sin `items`), que es el que pide la bandeja paginada.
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

  // Primera carga (o filtro sin filas todavía): el cargador ocupa el lugar de la tabla.
  if (loading && !orders.length) {
    return (
      <div className="table-container-premium restock-orders-wrap">
        <GlamLoader label="Cargando pedidos…" />
      </div>
    );
  }

  if (!orders.length) {
    return emptyText ? (
      <div className="table-container-premium restock-orders-wrap restock-orders-empty">{emptyText}</div>
    ) : null;
  }

  return (
    <div className={`table-container-premium restock-orders-wrap${loading ? " is-loading" : ""}`} aria-busy={loading}>
      {/* Cambio de página o de filtro: la tabla se atenúa y el cargador va encima, sin brincos. */}
      {loading ? (
        <div className="restock-orders-veil">
          <GlamLoader label="Cargando pedidos…" />
        </div>
      ) : null}
      <table className="table restock-orders-table">
        <thead>
          <tr>
            <th>Folio</th>
            {showBranch ? <th>Sucursal</th> : null}
            <th>Pedido</th>
            <th>Estado y envío</th>
            <th className="is-num">Total</th>
            <th className="restock-orders-action" aria-label="Acciones" />
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const items = order.items ?? [];
            const itemsCount = order.itemsCount ?? items.length;
            const shortItems =
              order.shortItemsCount ??
              items.filter((item) => item.dispatchedQty != null && Number(item.dispatchedQty) < Number(item.requestedQty))
                .length;
            const returnsCount = order.returnsCount ?? order.returns?.length ?? 0;
            const href = restockOrderSheetHref(order.id);
            const folio = restockFolio(order.folio);
            const tone = restockStatusColor(order.status, flowV2);
            const ship = shipment(order, flowV2);
            // "5 dic" arriba y la hora con el origen abajo: la fecha completa en un renglón ensanchaba la tabla.
            const created = formatDateTimeShort(order.createdAt);
            const cut = created.lastIndexOf(", ");
            const createdDay = cut > 0 ? created.slice(0, cut) : created;
            const createdTime = cut > 0 ? created.slice(cut + 2) : "";
            return (
              <tr
                key={order.id}
                className={`clickable-row is-${tone}`}
                onClick={() => router.push(href)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && event.target === event.currentTarget) router.push(href);
                }}
                tabIndex={0}
              >
                {/* Sin folio todavía: lo recibe cuando fábrica empieza a prepararlo. */}
                <td
                  className="restock-orders-folio"
                  style={{ color: folio ? RESTOCK_FOLIO_COLOR : "var(--muted)" }}
                  title={folio ? undefined : "Recibe folio cuando fábrica empieza a prepararlo"}
                >
                  {folio ?? "—"}
                </td>
                {showBranch ? (
                  <td className="restock-orders-branch">
                    <strong>{order.branch?.code}</strong>
                    <small title={order.branch?.name}>{order.branch?.name}</small>
                  </td>
                ) : null}
                <td className="restock-orders-date">
                  <strong>{createdDay}</strong>
                  <small>
                    {[createdTime, RESTOCK_ORIGIN_LABELS[order.origin] ?? order.origin].filter(Boolean).join(" · ")}
                    {showAge && isOpenRestockOrder(order) ? ` · ${relativeDays(order.createdAt)}` : ""}
                  </small>
                </td>
                {/* El estado y, debajo, cuándo salió o llegó y con quién. */}
                <td className="restock-orders-ship">
                  <div className="restock-orders-chips">
                    <Chip
                      size="small"
                      label={restockStatusLabel(order.status, flowV2)}
                      color={restockStatusColor(order.status, flowV2)}
                    />
                    {returnsCount ? (
                      <Chip
                        size="small"
                        variant="outlined"
                        label={returnsCount === 1 ? "Devolución" : `${returnsCount} devoluciones`}
                        sx={{ color: "#b91c1c", borderColor: "#fecaca" }}
                      />
                    ) : null}
                  </div>
                  {ship ? (
                    <>
                      <span className={`restock-orders-ship-main${ship.arrived ? " is-arrived" : ""}`}>
                        {ship.arrived ? <PackageCheck size={15} /> : <Truck size={15} />}
                        {ship.main}
                      </span>
                      {ship.sub ? <small>{ship.sub}</small> : null}
                    </>
                  ) : null}
                </td>
                {/* Total, y debajo cuántos productos trae y cuántos no salieron completos. */}
                <td className="is-num restock-orders-total">
                  <strong>{order.total != null ? formatMoney(order.total) : "—"}</strong>
                  <small>{itemsCount === 1 ? "1 producto" : `${itemsCount} productos`}</small>
                  {shortItems ? (
                    <small className="restock-orders-short">
                      {isAwaitingFactoryArrival(order)
                        ? shortItems === 1
                          ? "1 va corto"
                          : `${shortItems} van cortos`
                        : shortItems === 1
                          ? "1 llegó incompleto"
                          : `${shortItems} llegaron incompletos`}
                    </small>
                  ) : null}
                </td>
                <td className="restock-orders-action">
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
        </tbody>
      </table>
    </div>
  );
}
