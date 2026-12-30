"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { ChevronDown, TriangleAlert } from "lucide-react";
import type { RouteLiveDay, RouteLiveStop, RouteLiveTruck } from "@glamouroso/shared/schemas/routes";
import { DayPicker } from "@/components/pos-admin/PeriodPicker";
import { businessTimeZone } from "@/lib/business-time";
import { localDateOnly } from "@/lib/format-date-only";
import { getApiErrorMessage, httpClient } from "@/services/http-client";
import { LiveMap } from "./LiveMap";
import { STOP_STATE, countStates, nextStop, stopTime, truckStatus } from "./live-format";
import { PlanTimeline } from "./PlanTimeline";
import { plural } from "./route-format";
import { RouteEmpty, Truck, TruckLoading } from "./RouteArt";
import { StopReports } from "./StopReports";

const REFRESH_MS = 20_000;
const TALLY = ["pending", "delivered", "partial", "failed"] as const;

/** Rutas → En vivo: dónde va cada camión y qué ha entregado. */
export function LivePage() {
  const today = localDateOnly(0, businessTimeZone());
  const [date, setDate] = useState(today);
  // `undefined` = cargando; nulo = ese día no tiene plan.
  const [day, setDay] = useState<RouteLiveDay | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [routeId, setRouteId] = useState<string | null>(null);
  const [stopId, setStopId] = useState<string | null>(null);

  const load = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const next = await httpClient.get<RouteLiveDay | null>("/routes/live", { date });
      if (!isCurrent()) return;
      setDay(next);
      setError(null);
    } catch (err) {
      if (isCurrent()) setError(getApiErrorMessage(err, "No se pudo consultar a los camiones"));
    }
  }, [date]);

  useEffect(() => {
    let current = true;
    const refresh = () => {
      if (document.visibilityState === "visible") void load(() => current);
    };
    setDay(undefined);
    setRouteId(null);
    setStopId(null);
    void load(() => current);
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  const select = useCallback((stop: string | null, route: string) => {
    setStopId(stop);
    setRouteId(route);
  }, []);

  // Al elegirla en el mapa o en el horario, su renglón puede estar fuera de la vista.
  useEffect(() => {
    if (stopId) document.querySelector(".rt-live-stop.is-selected")?.scrollIntoView({ block: "nearest" });
  }, [stopId]);

  const picker = <DayPicker label="Día de reparto" value={date} onChange={setDate} today={today} max={today} />;
  if (!day) {
    return (
      <section className="rt-screen is-page">
        <div className="rt-fleet-page">
          <div className="rt-filters">{picker}</div>
          {error ? (
            <div className="rt-card rt-empty">
              <p>{error}</p>
              <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
            </div>
          ) : day === undefined ? <TruckLoading>Buscando a los camiones…</TruckLoading> : (
            <>
              <RouteEmpty>Este día no tiene un plan de ruta.</RouteEmpty>
              <Link className="rt-text-link" style={{ justifySelf: "center" }} href="/dashboard/rutas/planes">Ir a Planes de ruta</Link>
            </>
          )}
        </div>
      </section>
    );
  }

  const count = countStates(day.routes);
  const total = Object.values(count).reduce((sum, value) => sum + value, 0);
  return (
    <section className="rt-screen has-timeline">
      <LiveMap day={day} routeId={routeId} stopId={stopId} onSelect={select} />
      <PlanTimeline
        plan={day}
        now={day.nowMinutes}
        mark={(stop) => {
          const live = stop as RouteLiveStop;
          return { time: stopTime(live), color: STOP_STATE[live.state].color, label: STOP_STATE[live.state].label };
        }}
        stopId={stopId}
        onSelect={select}
      />
      <aside className="rt-panel">
        <div className="rt-panel-head">
          {picker}
          <dl className="rt-tally">
            {TALLY.map((state) => (
              <div key={state}>
                <dt><i style={{ background: STOP_STATE[state].color }} />{["Pendientes", "Entregadas", "Parciales", "No entreg."][TALLY.indexOf(state)]}</dt>
                {/* Mientras nadie la marque, una visitada sigue pendiente. */}
                <dd>{count[state] + (state === "pending" ? count.visited : 0)}</dd>
              </div>
            ))}
          </dl>
          <p className="rt-muted">{plural(total, "parada", "paradas")} · {day.nowMinutes === null ? "día cerrado" : "se actualiza cada 20 segundos"}</p>
          {error ? <p className="rt-warning" role="status">{error}. Ves lo último que llegó.</p> : null}
          {day.status === "draft" ? <p className="rt-warning">Este plan está en borrador: los choferes todavía no lo reciben.</p> : null}
          {day.unassigned ? <p className="rt-warning">{plural(day.unassigned, "parada sin asignar", "paradas sin asignar")} a un camión.</p> : null}
        </div>
        <div className="rt-list">
          {day.routes.map((route, index) => (
            <TruckRow
              key={route.id}
              planId={day.planId}
              truck={route}
              index={index}
              open={route.id === routeId}
              stopId={stopId}
              onToggle={() => {
                setRouteId(route.id === routeId ? null : route.id);
                setStopId(null);
              }}
              onStop={(stop) => select(stop, route.id)}
            />
          ))}
        </div>
      </aside>
    </section>
  );
}

interface TruckRowProps {
  planId: string;
  truck: RouteLiveTruck;
  index: number;
  open: boolean;
  stopId: string | null;
  onToggle: () => void;
  onStop: (stopId: string) => void;
}

function TruckRow({ planId, truck, index, open, stopId, onToggle, onStop }: TruckRowProps) {
  const done = truck.stops.filter((stop) => stop.state !== "pending" && stop.state !== "visited");
  const next = nextStop(truck);
  return (
    <section>
      <button type="button" className="rt-route" aria-expanded={open} onClick={onToggle}>
        <Truck route={index} width={84} off={truck.status === "waiting"} />
        <span>
          <strong>{truck.vehicleCode} · {truck.driverName ?? "Sin chofer"}</strong>
          <span>{done.length} de {plural(truck.stops.length, "parada", "paradas")} · {truckStatus(truck)}</span>
          <span className="rt-live-bar" aria-hidden="true">
            {truck.stops.map((stop) => <i key={stop.id} style={{ flex: 1, background: stop.state === "pending" ? undefined : STOP_STATE[stop.state].color }} />)}
          </span>
          {next && truck.status === "on_route" ? <span>Sigue {next.customerName} · {next.eta ?? next.arrival}</span> : null}
          {truck.alerts.map((alert) => <b key={alert}><TriangleAlert size={13} aria-hidden="true" /> {alert}</b>)}
        </span>
        <ChevronDown size={18} className={open ? "is-open" : undefined} />
      </button>
      {open ? truck.stops.map((stop, position) => {
        const { label, color, symbol } = STOP_STATE[stop.state];
        return (
          <Fragment key={stop.id}>
          <button type="button" className={`rt-live-stop${stop.id === stopId ? " is-selected" : ""}`} onClick={() => onStop(stop.id)}>
            <b style={{ background: color }}>{symbol || position + 1}</b>
            <span>
              <strong>{stop.customerName}</strong>
              <span className="rt-muted">{label}{stop.reason ? `: ${stop.reason}` : ""} · {stop.orders.map((order) => order.orderNumber).join(", ")}</span>
            </span>
            <time>{stop.at || stop.state === "pending" ? stopTime(stop) : ""}<small>{stop.at ? `plan ${stop.arrival}` : stop.eta ? "estimada" : stop.state === "pending" ? "plan" : "Folios"}</small></time>
          </button>
          {stop.id === stopId && stop.at ? <StopReports planId={planId} locationId={stop.locationId} version={`${stop.state}${stop.at}`} /> : null}
          </Fragment>
        );
      }) : null}
    </section>
  );
}
