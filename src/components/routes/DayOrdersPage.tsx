"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Circle } from "lucide-react";
import type { RouteDayOrder, RouteDayResponse, RouteFleetResponse } from "@glamouroso/shared/schemas/routes";
import { shiftDateOnly } from "@/components/pos-admin/pos-labels";
import { businessTimeZone } from "@/lib/business-time";
import { formatDateOnly, localDateOnly } from "@/lib/format-date-only";
import { formatMoney } from "@/lib/format-money";
import { usePermissions } from "@/lib/permissions";
import { getApiErrorMessage, httpClient } from "@/services/http-client";
import { DeliveryDialog } from "./DeliveryDialog";
import type { DayStop } from "./DayMap";

const DayMap = dynamic(() => import("./DayMap"), { ssr: false, loading: () => <div className="rt-map" /> });

const ISSUE_LABEL = {
  no_location: "Sin domicilio ligado: corrige el pedido",
  none: "Falta ubicarlo en el mapa",
  changed: "Cambió la dirección: confirma el punto",
};

/** Rutas → Pedidos: lo que se entrega un día y lo que falta para poder armar las rutas. */
export function DayOrdersPage() {
  // Las rutas se preparan un día antes: abre en mañana.
  const [date, setDate] = useState(() => localDateOnly(1, businessTimeZone()));
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [data, setData] = useState<RouteDayResponse | null>(null);
  const [fleet, setFleet] = useState<RouteFleetResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<RouteDayOrder | null>(null);
  const editable = usePermissions().can("routes", "update");

  const seq = useRef(0);
  const load = useCallback(async () => {
    const current = ++seq.current;
    setError(null);
    setData(null);
    setSelectedId(null);
    try {
      const [day, ready] = await Promise.all([
        httpClient.get<RouteDayResponse>("/routes/orders", { date }),
        httpClient.get<RouteFleetResponse>("/routes/fleet"),
      ]);
      if (current !== seq.current) return;
      setData(day);
      setFleet(ready);
    } catch (err) {
      if (current === seq.current) setError(getApiErrorMessage(err, "No se pudieron cargar los pedidos"));
    }
  }, [date]);

  useEffect(() => {
    void load();
  }, [load]);

  const stops = useMemo(() => {
    const byLocation = new Map<string, DayStop>();
    for (const order of data?.orders ?? []) {
      if (!order.point || !order.locationId) continue;
      const stop = byLocation.get(order.locationId);
      if (stop) stop.orders.push(order);
      else byLocation.set(order.locationId, { locationId: order.locationId, ...order.point, orders: [order] });
    }
    return [...byLocation.values()];
  }, [data]);

  useEffect(() => {
    if (selectedId) document.querySelector(`[data-location="${selectedId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  const missing = data ? data.summary.orders - data.summary.located : 0;
  // Primero lo que hay que resolver; lo demás ya viene por folio.
  const orders = (data?.orders ?? [])
    .filter((order) => !onlyMissing || order.issue)
    .sort((a, b) => Number(Boolean(b.issue)) - Number(Boolean(a.issue)));

  return (
    <section className="rt-screen">
      <DayMap
        frameKey={`${data?.date ?? ""}-${stops.length}`}
        stops={stops}
        depot={fleet?.depot ?? null}
        selectedId={selectedId}
        onSelect={(id) => {
          setOnlyMissing(false);
          setSelectedId(id);
        }}
      />
      <aside className="rt-panel">
        <div className="rt-panel-head">
          <div className="rt-day">
            <button type="button" className="rt-icon" aria-label="Día anterior" onClick={() => setDate(shiftDateOnly(date, -1))}>
              <ChevronLeft size={18} />
            </button>
            <label>
              <strong>{formatDateOnly(date, { weekday: "long", day: "numeric", month: "long" })}</strong>
              <input type="date" value={date} aria-label="Día de entrega" onChange={(event) => event.target.value && setDate(event.target.value)} />
            </label>
            <button type="button" className="rt-icon" aria-label="Día siguiente" onClick={() => setDate(shiftDateOnly(date, 1))}>
              <ChevronRight size={18} />
            </button>
          </div>
          {data ? (
            <p className="rt-muted">
              {data.summary.orders} {data.summary.orders === 1 ? "pedido" : "pedidos"} · {data.summary.stops}{" "}
              {data.summary.stops === 1 ? "parada ubicada" : "paradas ubicadas"} · {data.summary.containers} bidones
            </p>
          ) : null}
          {data && fleet && data.orders.length > 0 ? <Checklist missing={missing} fleet={fleet} /> : null}
          <div className="rt-chips">
            {[false, true].map((value) => (
              <button
                key={String(value)}
                type="button"
                className={`rt-chip${onlyMissing === value ? " is-active" : ""}`}
                aria-pressed={onlyMissing === value}
                onClick={() => setOnlyMissing(value)}
              >
                {value ? "Por resolver" : "Todos"} {data ? (value ? missing : data.summary.orders) : ""}
              </button>
            ))}
          </div>
        </div>
        <div className="rt-list">
          {error ? (
            <div className="rt-empty">
              <p>{error}</p>
              <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
            </div>
          ) : !data ? (
            <p className="rt-empty">Cargando…</p>
          ) : orders.length === 0 ? (
            <p className="rt-empty">{data.orders.length ? "Todos los pedidos están ubicados." : "No hay entregas agendadas para este día."}</p>
          ) : (
            orders.map((order) => (
              <OrderRow
                key={order.id}
                order={order}
                selected={selectedId !== null && order.locationId === selectedId}
                onSelect={() => setSelectedId(order.locationId)}
                onEdit={editable ? () => setEditing(order) : null}
              />
            ))
          )}
        </div>
      </aside>
      {editing ? (
        <DeliveryDialog
          orderId={editing.id}
          customerName={editing.customerName}
          onClose={(saved) => {
            setEditing(null);
            if (saved) void load();
          }}
        />
      ) : null}
    </section>
  );
}

/** Lo que hace falta antes de armar rutas. */
function Checklist({ missing, fleet }: { missing: number; fleet: RouteFleetResponse }) {
  const vehicles = fleet.vehicles.filter((vehicle) => vehicle.isActive);
  const ids = new Set(vehicles.map((vehicle) => vehicle.id));
  const withDriver = fleet.crew.filter((member) => member.isActive && member.role === "driver" && member.vehicleId && ids.has(member.vehicleId)).length;
  const items = [
    { done: missing === 0, label: missing ? `${missing} por resolver` : "Pedidos ubicados", href: null },
    { done: fleet.depot !== null, label: fleet.depot ? `Salida: ${fleet.depot.name}` : "Falta la bodega", href: "/dashboard/rutas/bodega" },
    {
      done: withDriver > 0,
      label: !vehicles.length ? "Faltan los camiones" : `${withDriver} de ${vehicles.length} camiones con chofer`,
      href: "/dashboard/rutas/flota",
    },
  ];
  return (
    <div className="rt-checklist">
      <h2>Antes de armar rutas</h2>
      <ul>
        {items.map((item) => (
          <li key={item.label} className={item.done ? "is-done" : undefined}>
            {item.done ? <Check size={15} aria-label="Listo" /> : <Circle size={15} aria-label="Pendiente" />}
            {item.href ? <Link href={item.href}>{item.label}</Link> : item.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function OrderRow({ order, selected, onSelect, onEdit }: {
  order: RouteDayOrder;
  selected: boolean;
  onSelect: () => void;
  onEdit: (() => void) | null;
}) {
  const className = `rt-row is-${order.issue ? "hint" : "ok"}${selected ? " is-selected" : ""}`;
  const content = (
    <>
      <span className="rt-row-top">
        <strong>{order.customerName}</strong>
        <span className="rt-folio">{order.routeFolio ? `Folio ${order.routeFolio}` : order.orderNumber}</span>
      </span>
      <span className="rt-row-address">{order.address || "Sin dirección escrita"}</span>
      <span className="rt-row-note">
        {order.issue ? <b>{ISSUE_LABEL[order.issue]} · </b> : null}
        {[
          order.containers ? `${order.containers} ${order.containers === 1 ? "bidón" : "bidones"}` : "Sin bidones",
          order.priority ? "Urgente" : null,
          order.window ? `Recibe ${order.window.start}–${order.window.end}` : null,
          formatMoney(order.total),
        ].filter(Boolean).join(" · ")}
      </span>
    </>
  );
  if (!order.issue) {
    return (
      <>
        <button type="button" className={className} data-location={order.locationId} aria-pressed={selected} onClick={onSelect}>
          {content}
        </button>
        {selected ? (
          <div className="rt-stop-more is-order">
            {order.reference ? <p className="rt-reference">{order.reference}</p> : null}
            <div className="rt-actions">
              {onEdit ? <button type="button" className="rt-button is-primary" onClick={onEdit}>Datos de entrega</button> : null}
              <Link className="rt-button" href={`/dashboard/orders/${order.id}`}>Ver pedido</Link>
            </div>
          </div>
        ) : null}
      </>
    );
  }
  const href = order.locationId ? `/dashboard/rutas/por-ubicar?domicilio=${order.locationId}` : `/dashboard/orders/${order.id}`;
  return <Link className={className} href={href}>{content}</Link>;
}
