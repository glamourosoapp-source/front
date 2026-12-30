"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, CarFront, Check, ChevronDown, GripVertical, RefreshCw, Shuffle, TriangleAlert, Undo2 } from "lucide-react";
import { toast } from "sonner";
import type { RouteCrewMember, RouteFleetResponse, RoutePlan, RoutePlanRoute, RouteStop } from "@glamouroso/shared/schemas/routes";
import { formatDateOnly } from "@/lib/format-date-only";
import { formatMoney } from "@/lib/format-money";
import { usePermissions } from "@/lib/permissions";
import { getApiErrorMessage, httpClient } from "@/services/http-client";
import { DeliveryDialog } from "./DeliveryDialog";
import { useMapProvider } from "./google-maps";
import { PlanMap } from "./PlanMap";
import { PlanTimeline } from "./PlanTimeline";
import { duration, moveStop, plural, routeColor, type Arrangement } from "./route-format";
import { Truck, TruckLoading } from "./RouteArt";
import { TrucksDialog } from "./TrucksDialog";

const TOAST = { position: "top-center" } as const;

const toArrangement = (plan: RoutePlan): Arrangement =>
  plan.routes.map((route) => ({ id: route.id, driverId: route.driverId, stopIds: route.stops.map((stop) => stop.id) }));

/** Rutas → Planes → un día: rutas en el mapa, orden de paradas y cambios a mano. */
export function PlanPage({ id }: { id: string }) {
  const { can } = usePermissions();
  const [plan, setPlan] = useState<RoutePlan | null>(null);
  const [crew, setCrew] = useState<RouteCrewMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [routeId, setRouteId] = useState<string | null>(null);
  const [stopId, setStopId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [repeating, setRepeating] = useState(false);
  const [editing, setEditing] = useState<{ orderId: string; customerName: string } | null>(null);
  const dragged = useRef<string | null>(null);
  const provider = useMapProvider();

  const load = useCallback(async () => {
    try {
      const [current, fleet] = await Promise.all([
        httpClient.get<RoutePlan>(`/routes/plans/${id}`),
        httpClient.get<RouteFleetResponse>("/routes/fleet"),
      ]);
      setPlan(current);
      setCrew(fleet.crew);
      setError(null);
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudo cargar el plan"));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Los tiempos de Google no pueden verse junto a otro mapa: si el suyo falla, vuelven las estimadas.
  const wrongMap = plan?.liveTraffic && provider !== "google";
  useEffect(() => {
    if (wrongMap) void load();
  }, [wrongMap, load]);

  const select = useCallback((stop: string, route: string | null) => {
    setRouteId(route);
    setStopId((current) => (current === stop ? null : stop));
  }, []);

  useEffect(() => {
    if (stopId) document.querySelector(`[data-stop="${stopId}"]`)?.scrollIntoView({ block: "nearest" });
  }, [stopId, routeId]);

  /** Todo cambio regresa el plan completo; si alguien más lo cambió, se recarga. */
  async function run(action: () => Promise<RoutePlan>, done?: string) {
    if (busy) return;
    setBusy(true);
    try {
      setPlan(await action());
      if (done) toast.success(done, TOAST);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "No se pudo guardar el cambio"), TOAST);
      await load();
    } finally {
      setBusy(false);
    }
  }

  if (!plan) {
    return (
      <section className="rt-screen is-page">
        {error ? (
          <div className="rt-empty">
            <p>{error}</p>
            <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
          </div>
        ) : <TruckLoading>Cargando plan…</TruckLoading>}
      </section>
    );
  }

  const editable = can("routes", "update") && plan.status === "draft";
  const step = (action: "approve" | "reopen" | "refresh", done: string) =>
    run(() => httpClient.post<RoutePlan>(`/routes/plans/${id}/${action}`, { version: plan.version }), done);
  const arrange = (next: Arrangement) =>
    run(() => httpClient.put<RoutePlan>(`/routes/plans/${id}/arrangement`, { version: plan.version, routes: next }));
  const move = (stop: string, route: string | null, before: string | null = null) => {
    if (stop === before) return;
    void arrange(moveStop(toArrangement(plan), stop, route, before));
  };
  const drop = (route: string | null, before: string | null = null) => {
    const stop = dragged.current;
    dragged.current = null;
    if (stop) move(stop, route, before);
  };
  const setDriver = (route: string, driverId: string | null) =>
    // Un chofer lleva un solo camión: si ya tenía otro, ese se queda sin chofer.
    arrange(toArrangement(plan).map((item) =>
      item.id === route ? { ...item, driverId } : { ...item, driverId: item.driverId === driverId ? null : item.driverId }
    ));

  const stops = plan.routes.reduce((sum, route) => sum + route.stops.length, 0);
  const km = Math.round(plan.routes.reduce((sum, route) => sum + route.distanceKm, 0));
  const { added, removed } = plan.changes;
  const row = (stop: RouteStop, index: number, route: RoutePlanRoute | null) => (
    <StopRow
      key={stop.id}
      stop={stop}
      label={route ? String(index + 1) : "?"}
      color={route ? routeColor(plan.routes.indexOf(route)) : "#64748b"}
      selected={stop.id === stopId}
      editable={editable}
      busy={busy}
      routes={plan.routes}
      routeId={route?.id ?? null}
      onSelect={() => select(stop.id, route?.id ?? null)}
      onMove={(target) => move(stop.id, target)}
      onUp={route && index > 0 ? () => move(stop.id, route.id, route.stops[index - 1].id) : null}
      onDown={route && index < route.stops.length - 1 ? () => move(stop.id, route.id, route.stops[index + 2]?.id ?? null) : null}
      onDrag={() => (dragged.current = stop.id)}
      onDrop={() => drop(route?.id ?? null, route ? stop.id : null)}
      onEdit={(orderId) => setEditing({ orderId, customerName: stop.customerName })}
    />
  );

  return (
    <section className="rt-screen has-timeline">
      <PlanMap plan={plan} routeId={routeId} stopId={stopId} onSelect={select} />
      <PlanTimeline plan={plan} stopId={stopId} onSelect={select} />
      <aside className="rt-panel" aria-busy={busy}>
        <div className="rt-panel-head">
          <div className="rt-title">
            <Link className="rt-icon" href="/dashboard/rutas/planes" aria-label="Volver a planes"><ArrowLeft size={18} /></Link>
            <h2 className="rt-date">{formatDateOnly(plan.date, { weekday: "long", day: "numeric", month: "long" })}</h2>
            <span className={`rt-state is-${plan.status}`}>{plan.status === "approved" ? "Aprobado" : "En borrador"}</span>
          </div>
          <p className="rt-muted">
            {plural(stops, "parada", "paradas")} · {km} km · {plan.balance === "hours" ? "horas parejas" : "paradas parejas"}
            {plan.unlocated ? (
              <> · <Link className="rt-text-link" href="/dashboard/rutas/pedidos">{plural(plan.unlocated, "pedido sin ubicar", "pedidos sin ubicar")}</Link></>
            ) : null}
          </p>
          {plan.approximate ? <p className="rt-warning">Km y horas aproximados: se calcularon en línea recta, sin el mapa de calles.</p> : null}
          {plan.liveTraffic ? <p className="rt-note">Horas con el tráfico que Google espera ese día. Al cambiar algo, vuelve a consultarlo.</p> : null}
          {added || removed ? (
            <div className="rt-warning rt-change">
              <span>
                Cambió el día:{" "}
                {[added ? plural(added, "pedido nuevo", "pedidos nuevos") : null, removed ? `${removed} ya no se ${removed === 1 ? "entrega" : "entregan"}` : null]
                  .filter(Boolean).join(" y ")}.
              </span>
              {editable ? <button type="button" className="rt-button" disabled={busy} onClick={() => void step("refresh", "Plan actualizado")}>Traer cambios</button> : null}
            </div>
          ) : null}
          {can("routes", "update") ? (
            <div className="rt-actions">
              {plan.trafficAvailable && provider === "google" && !plan.liveTraffic ? (
                <button
                  type="button" className="rt-button" disabled={busy}
                  onClick={() => void run(() => httpClient.post<RoutePlan>(`/routes/plans/${id}/traffic`), "Horas actualizadas con el tráfico")}
                >
                  <CarFront size={15} /> Ver con tráfico
                </button>
              ) : null}
              {editable ? (
                <>
                  <button type="button" className="rt-button is-primary" disabled={busy} onClick={() => void step("approve", "Plan aprobado")}>
                    <Check size={15} /> Aprobar plan
                  </button>
                  <button type="button" className="rt-button" disabled={busy} onClick={() => setRepeating(true)}>
                    <Shuffle size={15} /> Volver a repartir
                  </button>
                  <button
                    type="button" className="rt-button" disabled={busy} title="Traer horarios, notas y pedidos nuevos"
                    onClick={() => void step("refresh", "Plan actualizado")}
                  >
                    <RefreshCw size={15} /> Actualizar
                  </button>
                </>
              ) : (
                <button type="button" className="rt-button" disabled={busy} onClick={() => void step("reopen", "Plan abierto para cambios")}>
                  <Undo2 size={15} /> Volver a editar
                </button>
              )}
            </div>
          ) : null}
        </div>
        <div className="rt-list">
          {plan.unassigned.length ? (
            <section onDragOver={(event) => event.preventDefault()} onDrop={() => drop(null)}>
              <h3 className="rt-group">Sin asignar · {plan.unassigned.length}</h3>
              {plan.unassigned.map((stop, index) => row(stop, index, null))}
            </section>
          ) : null}
          {plan.routes.map((route, index) => {
            const open = route.id === routeId;
            return (
              <section key={route.id} onDragOver={(event) => event.preventDefault()} onDrop={() => drop(route.id)}>
                <button
                  type="button"
                  className="rt-route"
                  aria-expanded={open}
                  onClick={() => {
                    setRouteId(open ? null : route.id);
                    setStopId(null);
                  }}
                >
                  <Truck route={index} width={84} />
                  <span>
                    <strong>{route.vehicleCode} · {route.driverName ?? "Sin chofer"}</strong>
                    <span>
                      {plural(route.stops.length, "parada", "paradas")} · {route.containers} de {route.capacityContainers} bidones · {route.distanceKm} km
                    </span>
                    {route.returnTime ? <span>{duration(route.driveMinutes)} al volante · regresa {route.returnTime}</span> : null}
                    {route.alerts.map((alert) => <b key={alert}><TriangleAlert size={13} aria-hidden="true" /> {alert}</b>)}
                  </span>
                  <ChevronDown size={18} className={open ? "is-open" : undefined} />
                </button>
                {open ? (
                  <>
                    {editable ? (
                      <label className="rt-driver">
                        Chofer
                        <select value={route.driverId ?? ""} disabled={busy} onChange={(event) => void setDriver(route.id, event.target.value || null)}>
                          <option value="">Sin chofer</option>
                          {crew
                            .filter((member) => member.role === "driver" && (member.isActive || member.id === route.driverId))
                            .map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                        </select>
                      </label>
                    ) : null}
                    {route.stops.length ? route.stops.map((stop, position) => row(stop, position, route)) : <p className="rt-empty">Sin paradas. Arrastra una aquí.</p>}
                  </>
                ) : null}
              </section>
            );
          })}
        </div>
      </aside>
      {repeating ? (
        <TrucksDialog
          balance={plan.balance}
          plan={plan}
          date={plan.date}
          onClose={() => setRepeating(false)}
          onDone={(next) => {
            setRepeating(false);
            setRouteId(null);
            setStopId(null);
            setPlan(next);
            toast.success("Rutas armadas de nuevo", TOAST);
          }}
        />
      ) : null}
      {editing ? (
        <DeliveryDialog
          {...editing}
          onClose={(saved) => {
            setEditing(null);
            if (saved) void step("refresh", "Plan actualizado con los datos nuevos");
          }}
        />
      ) : null}
    </section>
  );
}

interface StopRowProps {
  stop: RouteStop;
  label: string;
  color: string;
  selected: boolean;
  editable: boolean;
  busy: boolean;
  routes: RoutePlanRoute[];
  routeId: string | null;
  onSelect: () => void;
  onMove: (routeId: string | null) => void;
  onUp: (() => void) | null;
  onDown: (() => void) | null;
  onDrag: () => void;
  onDrop: () => void;
  onEdit: (orderId: string) => void;
}

function StopRow(props: StopRowProps) {
  const { stop, label, color, selected, editable, busy, routes, routeId } = props;
  const collect = stop.orders.reduce((sum, order) => sum + order.collect, 0);
  return (
    <div
      className={`rt-stop${selected ? " is-selected" : ""}`}
      data-stop={stop.id}
      draggable={editable && !busy}
      onDragStart={props.onDrag}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.stopPropagation();
        props.onDrop();
      }}
    >
      <button type="button" className="rt-stop-main" aria-expanded={selected} onClick={props.onSelect}>
        <b style={{ background: color }}>{label}</b>
        <span>
          <span className="rt-row-top">
            <strong>{stop.customerName}</strong>
            {stop.arrival ? <time className={stop.late ? "is-late" : undefined}>{stop.arrival}</time> : null}
          </span>
          <span className="rt-row-address">{stop.address}</span>
          <span className="rt-row-note">
            {stop.priority ? <b>Urgente · </b> : null}
            {[
              stop.window ? `Recibe ${stop.window.start}–${stop.window.end}` : null,
              stop.containers ? plural(stop.containers, "bidón", "bidones") : null,
              stop.orders.length > 1 ? `${stop.orders.length} pedidos` : null,
              collect ? `Cobrar ${formatMoney(collect)}` : "Pagado",
            ].filter(Boolean).join(" · ")}
          </span>
        </span>
        {editable ? <GripVertical size={16} aria-hidden="true" /> : null}
      </button>
      {selected ? (
        <div className="rt-stop-more">
          <p>{stop.address}</p>
          {stop.reference ? <p className="rt-reference">{stop.reference}</p> : null}
          {stop.instructions ? <p>{stop.instructions}</p> : null}
          {stop.contact || stop.phone ? <p>{stop.contact ? `Recibe: ${stop.contact}` : `Teléfono: ${stop.phone}`}</p> : null}
          {stop.orders.map((order) => (
            <p key={order.id}>
              <Link className="rt-text-link" href={`/dashboard/orders/${order.id}`}>
                {order.routeFolio ? `Folio ${order.routeFolio}` : order.orderNumber}
              </Link>{" "}
              · {formatMoney(order.total)}{order.collect ? " por cobrar" : " pagado"}{order.note ? ` · ${order.note}` : ""}
            </p>
          ))}
          {editable ? (
            <div className="rt-actions">
              <button type="button" className="rt-button" aria-label="Subir parada" disabled={busy || !props.onUp} onClick={() => props.onUp?.()}><ArrowUp size={15} /></button>
              <button type="button" className="rt-button" aria-label="Bajar parada" disabled={busy || !props.onDown} onClick={() => props.onDown?.()}><ArrowDown size={15} /></button>
              <select
                className="rt-button" aria-label="Mover la parada a otro camión" disabled={busy} value={routeId ?? ""}
                onChange={(event) => props.onMove(event.target.value || null)}
              >
                {routes.map((route) => <option key={route.id} value={route.id}>{route.vehicleCode}</option>)}
                <option value="">Sin asignar</option>
              </select>
              <button type="button" className="rt-button" disabled={busy} onClick={() => props.onEdit(stop.orders[0].id)}>Datos de entrega</button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
