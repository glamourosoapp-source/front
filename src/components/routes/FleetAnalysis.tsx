"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Boxes, CalendarDays, Clock, Download, MapPinCheck, PackageCheck, Route, Truck as TruckIcon, ClipboardCheck } from "lucide-react";
import { toast } from "sonner";
import type { RouteTruckDay } from "@glamouroso/shared/schemas/routes";
import { FilterSegmented } from "@/components/pos-admin/FilterBar";
import { RangePicker } from "@/components/pos-admin/PeriodPicker";
import { shiftDateOnly } from "@/components/pos-admin/pos-labels";
import { businessTimeZone } from "@/lib/business-time";
import { formatDateOnly, localDateOnly } from "@/lib/format-date-only";
import { getApiErrorMessage, httpClient } from "@/services/http-client";
import { fleetTotals, groupRows, percent, type FleetTotals } from "./fleet-totals";
import { duration } from "./route-format";
import { RouteEmpty, Truck, TruckLoading } from "./RouteArt";

type Tab = "trips" | "plans" | "deliveries";

const TABS: { value: Tab; label: string }[] = [
  { value: "trips", label: "Recorrido" },
  { value: "plans", label: "Planes" },
  { value: "deliveries", label: "Entregas" },
];

const DELIVERY = [
  { key: "delivered", label: "Completas", color: "#0486b5" },
  { key: "partial", label: "Parciales", color: "#d99a00" },
  { key: "cancelled", label: "Canceladas", color: "#c2410c" },
  { key: "pending", label: "Pendientes", color: "#c3cad8" },
] as const;

const number = (value: number) => value.toLocaleString("es-MX", { maximumFractionDigits: 1 });
const shortDay = (date: string) => formatDateOnly(date, { day: "numeric", month: "short" });
const longDay = (date: string) => formatDateOnly(date, { weekday: "long", day: "numeric", month: "long" });

/** Flota → Análisis: cómo trabajaron los camiones en un periodo. */
export function FleetAnalysis() {
  const today = localDateOnly(0, businessTimeZone());
  const month = useMemo(() => ({ from: shiftDateOnly(today, -29), to: today }), [today]);
  const [range, setRange] = useState(month);
  const [vehicleId, setVehicleId] = useState("");
  const [tab, setTab] = useState<Tab>("trips");
  const [rows, setRows] = useState<RouteTruckDay[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isCurrent: () => boolean = () => true) => {
    setError(null);
    setRows(null);
    try {
      const data = await httpClient.get<RouteTruckDay[]>("/routes/analytics", range);
      if (isCurrent()) setRows(data);
    } catch (err) {
      if (isCurrent()) setError(getApiErrorMessage(err, "No se pudo cargar el análisis"));
    }
  }, [range]);

  useEffect(() => {
    let current = true;
    void load(() => current);
    return () => {
      current = false;
    };
  }, [load]);

  const vehicles = useMemo(
    () => groupRows(rows ?? [], "vehicleId").sort((a, b) => a[0].code.localeCompare(b[0].code, "es", { numeric: true })),
    [rows]
  );
  // El camión elegido puede no haber salido en el periodo nuevo.
  const chosen = vehicles.some((group) => group[0].vehicleId === vehicleId) ? vehicleId : "";
  const shown = useMemo(() => (rows ?? []).filter((row) => !chosen || row.vehicleId === chosen), [rows, chosen]);
  const days = useMemo(() => groupRows(shown, "date").map((group) => ({ date: group[0].date, ...fleetTotals(group) })), [shown]);
  const total = fleetTotals(shown);

  async function download() {
    try {
      const { exportFleetToXlsx } = await import("@/lib/export-fleet");
      await exportFleetToXlsx(shown, range);
    } catch {
      toast.error("No se pudo descargar el Excel");
    }
  }

  return (
    <>
      <div className="rt-filters">
        <RangePicker
          label="Periodo del análisis"
          from={range.from}
          to={range.to}
          today={today}
          // Sin periodo no hay análisis: la ✕ regresa a los últimos 30 días.
          onChange={(next) => setRange(next.from && next.to ? next : month)}
        />
        <select aria-label="Camión" value={chosen} onChange={(event) => setVehicleId(event.target.value)}>
          <option value="">Toda la flota</option>
          {vehicles.map(([row]) => <option key={row.vehicleId} value={row.vehicleId}>{row.code}</option>)}
        </select>
        <button type="button" className="rt-button" disabled={!shown.length} onClick={() => void download()}><Download size={15} /> Excel</button>
      </div>
      {error ? (
        <div className="rt-card rt-empty">
          <p>{error}</p>
          <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
        </div>
      ) : !rows ? <TruckLoading>Calculando el análisis…</TruckLoading> : !rows.length ? (
        <RouteEmpty>No hay rutas aprobadas en estas fechas. Elige otro periodo o aprueba un plan de ruta.</RouteEmpty>
      ) : (
        <>
          <dl className="rt-kpis">
            <Kpi icon={<CalendarDays />} label="Días de reparto" value={String(total.days)} />
            <Kpi icon={<TruckIcon />} label="Camiones por día" value={number(total.trips / total.days)} />
            <Kpi icon={<Clock />} label="Horas por camión al día" value={duration(Math.round(total.workMinutes / total.trips))} />
            <Kpi icon={<Route />} label="Km por camión al día" value={number(total.distanceKm / total.trips)} />
            <Kpi icon={<MapPinCheck />} label="Domicilios visitados" value={percent(total.visited, total.stops)} hint={`${total.visited} de ${total.stops}`} />
            <Kpi icon={<ClipboardCheck />} label="Pedidos revisados en Folios" value={percent(total.closed, total.orders)} hint={`${total.closed} de ${total.orders}`} />
            <Kpi icon={<PackageCheck />} label="Entregados completos" value={percent(total.delivered, total.closed)} hint="de los revisados" />
            <Kpi icon={<Boxes />} label="Carga usada" value={percent(total.containers, total.capacityContainers)} hint={`${total.containers} bidones`} />
          </dl>
          <div className="rt-charts">
            <ChartCard title="Camiones por día">
              <DayBars data={days} series={[{ key: "trips", label: "Camiones", color: "#0486b5" }]} />
            </ChartCard>
            <ChartCard title="Entregas por día" legend={DELIVERY}>
              <DayBars data={days} series={DELIVERY} />
            </ChartCard>
          </div>
          <FilterSegmented label="Detalle por camión" options={TABS} value={tab} onChange={setTab} />
          <FleetTable tab={tab} groups={chosen ? vehicles.filter(([row]) => row.vehicleId === chosen) : vehicles} />
          <p className="rt-muted">Solo cuentan los planes aprobados. Km y horas son los del plan; los reales se verán cuando los choferes usen su app.</p>
        </>
      )}
    </>
  );
}

function Kpi({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint?: string }) {
  return (
    <div>
      <span aria-hidden="true">{icon}</span>
      <dt>{label}</dt>
      <dd>{value}{hint ? <small>{hint}</small> : null}</dd>
    </div>
  );
}

interface Series { key: string; label: string; color: string }

function ChartCard({ title, legend, children }: { title: string; legend?: readonly Series[]; children: ReactNode }) {
  return (
    <figure className="rt-card rt-chart">
      <figcaption>
        <strong>{title}</strong>
        {legend?.map(({ key, label, color }) => <span key={key}><i style={{ background: color }} />{label}</span>)}
      </figcaption>
      <div>{children}</div>
    </figure>
  );
}

function DayBars({ data, series }: { data: ({ date: string } & FleetTotals)[]; series: readonly Series[] }) {
  const tick = { fontSize: 12, fill: "var(--muted)" };
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
        <CartesianGrid stroke="#edf0f5" vertical={false} />
        <XAxis dataKey="date" tickFormatter={shortDay} tickLine={false} axisLine={false} tick={tick} minTickGap={12} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={tick} />
        <Tooltip
          cursor={{ fill: "#f4f7fb" }}
          labelFormatter={(date) => longDay(String(date))}
          contentStyle={{ borderRadius: 10, border: "1px solid var(--border)", fontSize: 13 }}
          itemStyle={{ color: "var(--glam-navy)" }}
        />
        {series.map(({ key, label, color }) => (
          <Bar key={key} dataKey={key} name={label} stackId="day" fill={color} stroke="#fff" strokeWidth={1} maxBarSize={24} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

type Column = [string, (total: FleetTotals) => ReactNode];

const COLUMNS: Record<Tab, Column[]> = {
  trips: [
    ["Salidas", (t) => t.trips],
    ["Horas", (t) => duration(t.workMinutes)],
    ["Distancia", (t) => `${number(t.distanceKm)} km`],
    ["Velocidad promedio", (t) => (t.driveMinutes ? `${Math.round(t.distanceKm / (t.driveMinutes / 60))} km/h` : "—")],
    ["Manejando", (t) => <Meter part={t.driveMinutes} whole={t.workMinutes} color="#0486b5" />],
    ["Entregando", (t) => <Meter part={t.serviceMinutes} whole={t.workMinutes} color="#262d60" />],
  ],
  plans: [
    ["Domicilios visitados", (t) => <Meter part={t.visited} whole={t.stops} color="#0486b5" count />],
    ["Paradas por día", (t) => number(t.stops / t.trips)],
    ["Llegan fuera de horario", (t) => t.late],
    ["Bidones por día", (t) => number(t.containers / t.trips)],
    ["Carga usada", (t) => <Meter part={t.containers} whole={t.capacityContainers} color="#262d60" />],
  ],
  deliveries: [
    ["Pedidos", (t) => t.orders],
    ["Revisados", (t) => <Meter part={t.closed} whole={t.orders} color="#262d60" />],
    ...DELIVERY.slice(0, 3).map(({ key, label, color }): Column => [label, (t) => <Meter part={t[key]} whole={t.closed} color={color} />]),
    ["Pendientes", (t) => t.pending],
  ],
};

function Meter({ part, whole, color, count }: { part: number; whole: number; color: string; count?: boolean }) {
  return (
    <span className="rt-meter">
      {count ? `${part} de ${whole}` : percent(part, whole)}
      <i aria-hidden="true"><i style={{ width: `${whole ? Math.min(100, (part / whole) * 100) : 0}%`, background: color }} /></i>
    </span>
  );
}

function FleetTable({ tab, groups }: { tab: Tab; groups: RouteTruckDay[][] }) {
  const columns = COLUMNS[tab];
  const cells = (total: FleetTotals) => columns.map(([label, render]) => <td key={label}>{render(total)}</td>);
  return (
    <div className="rt-card rt-table" tabIndex={0} role="region" aria-label="Detalle por camión">
      <table>
        <thead><tr><th scope="col">Camión</th>{columns.map(([label]) => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>
          {groups.length > 1 ? <tr className="is-total"><th scope="row">Toda la flota</th>{cells(fleetTotals(groups.flat()))}</tr> : null}
          {groups.map((group) => (
            <tr key={group[0].vehicleId}>
              <th scope="row"><span><Truck width={44} />{group[0].code}</span></th>
              {cells(fleetTotals(group))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
