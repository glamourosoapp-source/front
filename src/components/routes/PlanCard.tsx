import Link from "next/link";
import { useId, useState } from "react";
import { AlertTriangle, ChevronDown } from "lucide-react";
import type { RoutePlanSummary, RoutePlanTruck } from "@glamouroso/shared/schemas/routes";
import { formatDateOnly } from "@/lib/format-date-only";
import { formatMoneyShort } from "@/lib/format-money";
import { planAlerts, plural } from "./route-format";
import { Truck } from "./RouteArt";

interface Props {
  plan: RoutePlanSummary;
  /** «Hoy» o «Mañana»; los demás días solo llevan la fecha. */
  near: string | null;
  /** Cómo aparece al entrar; después se abre y se cierra a mano. */
  defaultOpen: boolean;
}

/** Un día de reparto: lo que sale, qué lleva cada camión y qué falta revisar. */
export function PlanCard({ plan, near, defaultOpen }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  const href = `/dashboard/rutas/planes/${plan.id}`;
  const { routes } = plan;
  const containers = routes.reduce((total, route) => total + route.containers, 0);
  const capacity = routes.reduce((total, route) => total + (route.stops ? route.capacityContainers : 0), 0);
  const lastReturn = routes.map((route) => route.returnTime).filter((time) => time !== null).sort().at(-1);
  const alerts = planAlerts(plan);
  const facts: [string, string, string?][] = [
    ["Pedidos", String(plan.orders), plural(plan.stops, "parada", "paradas")],
    ["Bidones", String(containers), `caben ${capacity}`],
    ["Recorrido", `${plan.distanceKm} km`, plural(plan.trucks, "camión", "camiones")],
    ["Horario", `${plan.departureTime} a ${lastReturn ?? "—"}`, `límite ${plan.returnLimit}`],
    ["Por cobrar", formatMoneyShort(plan.collect)],
  ];
  return (
    <article className="rt-plan">
      <header className="rt-plan-head">
        <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
          <ChevronDown size={18} aria-hidden="true" />
          <span>
            <strong className="rt-date">{near ? `${near} · ` : ""}{formatDateOnly(plan.date, { weekday: "long", day: "numeric", month: "long" })}</strong>
            <small>
              {open
                ? `${plan.balance === "hours" ? "Horas parejas" : "Paradas parejas"}${plan.approvedBy ? ` · Aprobó ${plan.approvedBy}` : ""}`
                : [plural(plan.trucks, "camión", "camiones"), plural(plan.orders, "pedido", "pedidos"), `${plan.distanceKm} km`, `${formatMoneyShort(plan.collect)} por cobrar`].join(" · ")}
            </small>
          </span>
          <span className={`rt-state is-${plan.status}`}>{plan.status === "approved" ? "Aprobado" : "En borrador"}</span>
        </button>
        <Link href={href} className="rt-button">Ver plan</Link>
      </header>
      {alerts.length ? (
        <p className="rt-plan-alerts">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{alerts.join(" · ")}</span>
        </p>
      ) : null}
      <div id={bodyId} hidden={!open}>
        <div className="rt-plan-facts">
          {facts.map(([label, value, detail]) => (
            <span key={label}><small>{label}</small><b>{value}</b>{detail ? <small>{detail}</small> : null}</span>
          ))}
        </div>
        {plan.routes.map((route, index) => (route.stops ? <TruckLine key={route.id} route={route} index={index} /> : null))}
      </div>
    </article>
  );
}

function TruckLine({ route, index }: { route: RoutePlanTruck; index: number }) {
  const over = route.containers > route.capacityContainers;
  return (
    <span className="rt-plan-truck">
      <Truck route={index} width={58} />
      <span className="rt-plan-who"><b>{route.code}</b><small className={route.driverName ? undefined : "is-missing"}>{route.driverName ?? "Sin chofer"}</small></span>
      <span className={`rt-plan-load${over ? " is-over" : ""}`}>
        <small>{route.containers} de {route.capacityContainers} bidones</small>
        <i><i style={{ width: `${Math.min(100, (route.containers / route.capacityContainers) * 100)}%` }} /></i>
      </span>
      <span><b>{route.stops}</b> <small>{route.stops === 1 ? "parada" : "paradas"}</small></span>
      <span><b>{route.distanceKm}</b> <small>km</small></span>
      <span><small>Regresa</small> <b>{route.returnTime ?? "—"}</b></span>
    </span>
  );
}
