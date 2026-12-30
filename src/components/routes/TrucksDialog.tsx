"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, TextField,
} from "@mui/material";
import type { RouteFleetResponse, RoutePlan } from "@glamouroso/shared/schemas/routes";
import { formatDateOnly } from "@/lib/format-date-only";
import { getApiErrorMessage, httpClient } from "@/services/http-client";

interface Props {
  /** Plan que se vuelve a repartir; sin él, se crea uno nuevo para `date`. */
  plan?: RoutePlan;
  date: string;
  onClose: () => void;
  onDone: (plan: RoutePlan) => void;
}

/** Con qué camiones se arma el día. */
export function TrucksDialog({ plan, date: initialDate, onClose, onDone }: Props) {
  const [fleet, setFleet] = useState<RouteFleetResponse | null>(null);
  const [date, setDate] = useState(initialDate);
  const [chosen, setChosen] = useState<string[]>([]);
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
          ? await httpClient.post<RoutePlan>(`/routes/plans/${plan.id}/optimize`, { version: plan.version, vehicleIds: chosen })
          : await httpClient.post<RoutePlan>("/routes/plans", { date, vehicleIds: chosen })
      );
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudieron armar las rutas"));
      setBusy(false);
    }
  }

  const vehicles = fleet?.vehicles.filter((vehicle) => vehicle.isActive) ?? [];
  const driverOf = (id: string) =>
    fleet?.crew.find((member) => member.isActive && member.role === "driver" && member.vehicleId === id)?.name ?? "sin chofer";
  return (
    <Dialog open onClose={() => (busy ? undefined : onClose())} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>{plan ? `Volver a repartir el ${formatDateOnly(plan.date)}` : "Crear plan"}</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 1.5, pt: "8px !important" }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          {plan ? (
            <Alert severity="warning">Se arma de nuevo con los pedidos de este momento y se pierden los cambios hechos a mano.</Alert>
          ) : (
            <TextField
              label="Día de entrega" type="date" required fullWidth value={date}
              slotProps={{ inputLabel: { shrink: true } }} onChange={(event) => setDate(event.target.value)}
            />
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
                label={`${vehicle.code} · ${driverOf(vehicle.id)} · ${vehicle.capacityContainers} bidones`}
              />
            ))}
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
