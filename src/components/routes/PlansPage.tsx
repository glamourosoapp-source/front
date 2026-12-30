"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { RoutePlanSummary } from "@glamouroso/shared/schemas/routes";
import { businessTimeZone } from "@/lib/business-time";
import { formatDateOnly, localDateOnly } from "@/lib/format-date-only";
import { usePermissions } from "@/lib/permissions";
import { getApiErrorMessage, httpClient } from "@/services/http-client";
import { plural } from "./route-format";
import { LoadingScene, RouteEmpty, Truck, TruckLoading } from "./RouteArt";
import { TrucksDialog } from "./TrucksDialog";

/** Rutas → Planes: un plan por día de entrega. */
export function PlansPage() {
  const router = useRouter();
  const { can } = usePermissions();
  const [plans, setPlans] = useState<RoutePlanSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setPlans(await httpClient.get<RoutePlanSummary[]>("/routes/plans"));
      setError(null);
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudieron cargar los planes"));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="rt-screen is-page">
      <article className="rt-card is-wide">
        <header>
          <h2><LoadingScene width={150} /> Planes de ruta</h2>
          {can("routes", "update") ? (
            <button type="button" className="rt-button is-primary" onClick={() => setCreating(true)}><Plus size={15} /> Crear plan</button>
          ) : null}
        </header>
        {error ? (
          <div className="rt-empty">
            <p>{error}</p>
            <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
          </div>
        ) : !plans ? <TruckLoading>Cargando planes…</TruckLoading> : plans.length === 0 ? (
          <RouteEmpty>Aún no hay planes. Crea el primero: eliges el día y los camiones, y las rutas se arman solas.</RouteEmpty>
        ) : plans.map((plan) => (
          <Link key={plan.id} href={`/dashboard/rutas/planes/${plan.id}`} className={`rt-row is-${plan.status === "approved" ? "ok" : "hint"}`}>
            <span className="rt-row-top">
              <strong className="rt-date">{formatDateOnly(plan.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</strong>
              <span className={`rt-state is-${plan.status}`}>{plan.status === "approved" ? "Aprobado" : "En borrador"}</span>
            </span>
            <span>
              {[
                plural(plan.trucks, "camión", "camiones"), plural(plan.stops, "parada", "paradas"),
                plural(plan.orders, "pedido", "pedidos"), `${plan.distanceKm} km`,
              ].join(" · ")}
            </span>
            <span className="rt-convoy" aria-hidden="true">
              {Array.from({ length: Math.min(plan.trucks, 8) }, (_, index) => <Truck key={index} route={index} width={46} />)}
            </span>
            {plan.unassigned ? <span className="rt-row-note"><b>{plural(plan.unassigned, "parada sin asignar", "paradas sin asignar")}</b></span> : null}
          </Link>
        ))}
      </article>
      {creating ? (
        <TrucksDialog
          date={localDateOnly(1, businessTimeZone())}
          balance={plans?.[0]?.balance ?? "stops"}
          onClose={() => setCreating(false)}
          onDone={(plan) => router.push(`/dashboard/rutas/planes/${plan.id}`)}
        />
      ) : null}
    </section>
  );
}
