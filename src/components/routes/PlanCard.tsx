import Link from "next/link";
import { AlertTriangle, ChevronRight } from "lucide-react";
import type { RoutePlanSummary, RoutePlanTruck } from "@glamouroso/shared/schemas/routes";
import { formatDateOnly } from "@/lib/format-date-only";
import { formatMoneyShort } from "@/lib/format-money";
import { planAlerts, plural } from "./route-format";
import { Truck } from "./RouteArt";

interface Props {
  plan: RoutePlanSummary;
  /** «Hoy» o «Mañana»; los demás días solo llevan la fecha. */
  near: string | null;
}

/** Un día de reparto: lo que sale, qué lleva cada camión y qué falta revisar. */
export function PlanCard({ plan, near }: Props) {
  // El Back puede ir una versión atrás del panel: sin sus datos nuevos, la tarjeta muestra el resumen de siempre.
  const routes = plan.routes ?? [];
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
    <Link href={`/dashboard/rutas/planes/${plan.id}`} className="rt-plan">
      <span className="rt-plan-head">
        <span>
          <strong className="rt-date">{near ? `${near} · ` : ""}{formatDateOnly(plan.date, { weekday: "long", day: "numeric", month: "long" })}</strong>
          <small>
            {plan.balance === "hours" ? "Horas parejas" : "Paradas parejas"}
            {plan.approvedBy ? ` · Aprobó ${plan.approvedBy}` : ""}
          </small>
        </span>
        <span className={`rt-state is-${plan.status}`}>{plan.status === "approved" ? "Aprobado" : "En borrador"}</span>
        <ChevronRight size={18} aria-hidden="true" />
      </span>
      {alerts.length ? (
        <span className="rt-plan-alerts">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{alerts.join(" · ")}</span>
        </span>
      ) : null}
      {routes.length ? (
        <>
          <span className="rt-plan-facts">
            {facts.map(([label, value, detail]) => (
              <span key={label}><small>{label}</small><b>{value}</b>{detail ? <small>{detail}</small> : null}</span>
            ))}
          </span>
          <span className="rt-plan-trucks">
            {routes.map((route, index) => (route.stops ? <TruckLine key={route.id} route={route} index={index} /> : null))}
          </span>
        </>
      ) : (
        <span className="rt-plan-alerts is-plain">
          {[plural(plan.trucks, "camión", "camiones"), plural(plan.stops, "parada", "paradas"), plural(plan.orders, "pedido", "pedidos"), `${plan.distanceKm} km`].join(" · ")}
        </span>
      )}
    </Link>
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
