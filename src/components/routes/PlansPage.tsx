"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { RouteDayResponse, RoutePlanSummary } from "@glamouroso/shared/schemas/routes";
import { businessTimeZone } from "@/lib/business-time";
import { localDateOnly } from "@/lib/format-date-only";
import { usePermissions } from "@/lib/permissions";
import { getApiErrorMessage, httpClient } from "@/services/http-client";
import { FleetHead } from "./FleetHead";
import { PlanCard } from "./PlanCard";
import { planAlerts, plural } from "./route-format";
import { RouteEmpty, TruckLoading } from "./RouteArt";
import { TrucksDialog } from "./TrucksDialog";

/** Rutas → Planes: un plan por día de entrega. */
export function PlansPage() {
  const router = useRouter();
  const editable = usePermissions().can("routes", "update");
  const [plans, setPlans] = useState<RoutePlanSummary[] | null>(null);
  /** Lo que se entrega mañana, solo si todavía no tiene plan. */
  const [unplanned, setUnplanned] = useState<RouteDayResponse["summary"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const today = localDateOnly(0, businessTimeZone());
  const tomorrow = localDateOnly(1, businessTimeZone());

  const load = useCallback(async () => {
    try {
      const list = await httpClient.get<RoutePlanSummary[]>("/routes/plans");
      setPlans(list);
      setError(null);
      if (list.some((plan) => plan.date === tomorrow)) return setUnplanned(null);
      // Es un aviso: si falla, la lista de planes sigue sirviendo.
      httpClient.get<RouteDayResponse>("/routes/orders", { date: tomorrow })
        .then((day) => setUnplanned(day.summary.orders ? day.summary : null))
        .catch(() => setUnplanned(null));
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudieron cargar los planes"));
    }
  }, [tomorrow]);

  useEffect(() => {
    void load();
  }, [load]);

  const upcoming = (plans ?? []).filter((plan) => plan.date >= today).reverse();
  const past = (plans ?? []).filter((plan) => plan.date < today);
  // La lista viene del día más nuevo al más viejo.
  const lastApproved = plans?.find((plan) => plan.status === "approved")?.id;
  const card = (plan: RoutePlanSummary) => (
    <PlanCard
      key={plan.id}
      plan={plan}
      defaultOpen={plan.date >= today || plan.id === lastApproved}
      near={plan.date === today ? "Hoy" : plan.date === tomorrow ? "Mañana" : null}
    />
  );

  return (
    <section className="rt-screen is-page">
      <div className="rt-fleet-page">
        <FleetHead
          title="Planes de ruta"
          hint="Qué camión lleva cada pedido, día por día."
          stats={plans?.length ? [
            { label: "Próximas salidas", value: upcoming.length },
            { label: "Por aprobar", value: upcoming.filter((plan) => plan.status === "draft").length, warn: true },
            { label: "Con algo por revisar", value: upcoming.filter((plan) => planAlerts(plan).length).length, warn: true },
          ] : []}
          action={editable ? { label: "Crear plan", onClick: () => setCreating(true) } : null}
        />
        {unplanned ? (
          <div className="rt-plan-missing">
            <span>
              <strong>Mañana aún no tiene plan</strong>
              {plural(unplanned.orders, "pedido", "pedidos")} · {unplanned.located} ya en el mapa · {plural(unplanned.containers, "bidón", "bidones")}
            </span>
            <Link href="/dashboard/rutas/pedidos" className="rt-button">Ver pedidos</Link>
          </div>
        ) : null}
        {error ? (
          <div className="rt-card rt-empty">
            <p>{error}</p>
            <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
          </div>
        ) : !plans ? <TruckLoading>Cargando planes…</TruckLoading> : plans.length === 0 ? (
          <RouteEmpty>Aún no hay planes. Crea el primero: eliges el día y los camiones, y las rutas se arman solas.</RouteEmpty>
        ) : (
          <>
            {upcoming.length ? <h3>Próximas salidas</h3> : null}
            {upcoming.map(card)}
            {past.length ? <h3>Días anteriores</h3> : null}
            {past.map(card)}
          </>
        )}
      </div>
      {creating ? (
        <TrucksDialog
          date={tomorrow}
          balance={plans?.[0]?.balance ?? "stops"}
          onClose={() => setCreating(false)}
          onDone={(plan) => router.push(`/dashboard/rutas/planes/${plan.id}`)}
        />
      ) : null}
    </section>
  );
}
