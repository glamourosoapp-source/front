"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup,
} from "@mui/material";
import type { RouteBalance, RouteFleetResponse, RoutePlan } from "@glamouroso/shared/schemas/routes";
import { FilterSegmented } from "@/components/pos-admin/FilterBar";
import { DayPicker } from "@/components/pos-admin/PeriodPicker";
import { shiftDateOnly } from "@/components/pos-admin/pos-labels";
import { businessTimeZone } from "@/lib/business-time";
import { formatDateOnly, localDateOnly } from "@/lib/format-date-only";
import { getApiErrorMessage, httpClient } from "@/services/http-client";
import { lastRouteDay } from "./route-format";
import { Truck, TruckLoading } from "./RouteArt";

interface Props {
  /** Plan que se vuelve a repartir; sin él, se crea uno nuevo para `date`. */
  plan?: RoutePlan;
  date: string;
  /** Reparto que aparece elegido: el último que se usó. */
  balance: RouteBalance;
  onClose: () => void;
  onDone: (plan: RoutePlan) => void;
}

const BALANCES: { value: RouteBalance; label: string; hint: string }[] = [
  { value: "stops", label: "Paradas parejas", hint: "Todos llevan un número parecido de entregas." },
  { value: "hours", label: "Horas parejas", hint: "Todos regresan a una hora parecida, aunque lleven distinto número de entregas." },
];

/** Con qué camiones se arma el día y qué se empareja entre ellos. */
export function TrucksDialog({ plan, date: initialDate, balance: initialBalance, onClose, onDone }: Props) {
  const [fleet, setFleet] = useState<RouteFleetResponse | null>(null);
  const [date, setDate] = useState(initialDate);
  const [chosen, setChosen] = useState<string[]>([]);
  const [balance, setBalance] = useState(initialBalance);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    httpClient
      .get<RouteFleetResponse>("/routes/fleet")
      .then((data) => {
        setFleet(data);
        const active = data.vehicles.filter((vehicle) => vehicle.isActive).map((vehicle) => vehicle.id);
        const withDriver = data.crew.filter((member) => member.isActive && member.role === "driver").map((member) => member.vehicleId);
        const before = plan?.routes.map((route) => route.vehicleId) ?? withDriver;
        setChosen(active.filter((id) => before.includes(id)));
      })
      .catch((err) => setError(getApiErrorMessage(err, "No se pudo cargar la flota")));
  }, [plan]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(
        plan
          ? await httpClient.post<RoutePlan>(`/routes/plans/${plan.id}/optimize`, { version: plan.version, vehicleIds: chosen, balance })
          : await httpClient.post<RoutePlan>("/routes/plans", { date, vehicleIds: chosen, balance })
      );
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudieron armar las rutas"));
      setBusy(false);
    }
  }

  const today = localDateOnly(0, businessTimeZone());
  const nearby = ["Hoy", "Mañana", "Pasado mañana"].map((label, days) => ({ label, value: shiftDateOnly(today, days) }));
  const vehicles = fleet?.vehicles.filter((vehicle) => vehicle.isActive) ?? [];
  const driverOf = (id: string) =>
    fleet?.crew.find((member) => member.isActive && member.role === "driver" && member.vehicleId === id)?.name ?? "sin chofer";
  return (
    <Dialog open onClose={() => (busy ? undefined : onClose())} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>{plan ? `Volver a repartir el ${formatDateOnly(plan.date)}` : "Crear plan"}</DialogTitle>
        {busy ? <TruckLoading>Buscando el mejor recorrido para cada camión…</TruckLoading> : null}
        <DialogContent sx={{ display: busy ? "none" : "grid", gap: 1.5, pt: "8px !important" }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          {plan ? (
            <Alert severity="warning">Se arma de nuevo con los pedidos de este momento y se pierden los cambios hechos a mano.</Alert>
          ) : (
            <div className="rt-when">
              <strong>Día de entrega</strong>
              <DayPicker compact label="Día de entrega" value={date} onChange={setDate} today={today} max={lastRouteDay(today)} hint="Toca el día en que se entregan los pedidos." />
              <FilterSegmented label="Días cercanos" options={nearby} value={nearby.some((day) => day.value === date) ? date : null} onChange={setDate} />
            </div>
          )}
          {fleet && !fleet.depot ? (
            <Alert severity="info">Primero registra de dónde salen los camiones en <Link href="/dashboard/rutas/bodega">Bodega y horarios</Link>.</Alert>
          ) : null}
          {fleet && !vehicles.length ? (
            <Alert severity="info">Agrega un camión en <Link href="/dashboard/rutas/flota">Flota</Link>.</Alert>
          ) : null}
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid" }}>
            <legend style={{ fontWeight: 700, padding: 0 }}>Camiones que salen</legend>
            {vehicles.map((vehicle) => (
              <FormControlLabel
                key={vehicle.id}
                control={
                  <Checkbox
                    checked={chosen.includes(vehicle.id)}
                    onChange={(_, on) => setChosen(on ? [...chosen, vehicle.id] : chosen.filter((id) => id !== vehicle.id))}
                  />
                }
                label={
                  <span className="rt-truck-option">
                    <Truck width={58} off={!chosen.includes(vehicle.id)} />
                    <span><strong>{vehicle.code}</strong><small>{driverOf(vehicle.id)} · {vehicle.capacityContainers} bidones</small></span>
                  </span>
                }
              />
            ))}
          </fieldset>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend id="rt-balance" style={{ fontWeight: 700, padding: 0 }}>Cómo repartir</legend>
            <RadioGroup aria-labelledby="rt-balance" value={balance} onChange={(_, value) => setBalance(value as RouteBalance)}>
              {BALANCES.map(({ value, label, hint }) => (
                <FormControlLabel
                  key={value} value={value} control={<Radio />} sx={{ alignItems: "flex-start", mt: 0.5 }}
                  label={<span style={{ display: "block", paddingTop: 9 }}>{label}<small style={{ display: "block", color: "var(--muted)" }}>{hint}</small></span>}
                />
              ))}
            </RadioGroup>
          </fieldset>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={busy || !chosen.length || !fleet?.depot}>
            {busy ? "Armando rutas…" : "Armar rutas"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
