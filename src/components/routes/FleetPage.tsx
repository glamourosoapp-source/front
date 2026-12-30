"use client";

import { useState, type FormEvent } from "react";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Switch, TextField,
} from "@mui/material";
import { Plus } from "lucide-react";
import type { RouteVehicle, SaveRouteVehicleInput } from "@glamouroso/shared/schemas/routes";
import { usePermissions } from "@/lib/permissions";
import { LoadingScene, RouteEmpty, Truck, TruckLoading } from "./RouteArt";
import { useFleet, useSave } from "./use-fleet";

/** Rutas → Flota: los camiones y lo que cargan. */
export function FleetPage() {
  const editable = usePermissions().can("routes", "update");
  const { fleet, error, load } = useFleet();
  const [editing, setEditing] = useState<{ row: RouteVehicle | null } | null>(null);
  const crewOf = (id: string) =>
    fleet?.crew.filter((member) => member.isActive && member.vehicleId === id).map((member) => member.name).join(" y ") || "Sin chofer";

  return (
    <section className="rt-screen is-page">
      <article className="rt-card is-wide">
        <header>
          <h2><LoadingScene width={150} /> Flota</h2>
          {editable ? (
            <button type="button" className="rt-button is-primary" onClick={() => setEditing({ row: null })}><Plus size={15} /> Agregar camión</button>
          ) : null}
        </header>
        {error ? (
          <div className="rt-empty">
            <p>{error}</p>
            <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
          </div>
        ) : !fleet ? <TruckLoading>Cargando flota…</TruckLoading> : fleet.vehicles.length === 0 ? (
          <RouteEmpty>Aún no hay camiones. Agrega el primero con su capacidad en bidones.</RouteEmpty>
        ) : <div className="rt-fleet">{fleet.vehicles.map((vehicle) => (
          <button
            key={vehicle.id}
            type="button"
            className={`rt-unit is-${vehicle.isActive ? "ok" : "none"}`}
            disabled={!editable}
            onClick={() => setEditing({ row: vehicle })}
          >
            <Truck width={170} off={!vehicle.isActive} />
            <span className="rt-row-top"><strong>{vehicle.code}</strong><span className="rt-folio">{vehicle.plates}</span></span>
            <span>
              {[
                `${vehicle.capacityContainers} bidones`,
                vehicle.capacityBoxes ? `${vehicle.capacityBoxes} cajas` : null,
                vehicle.maxStops ? `hasta ${vehicle.maxStops} paradas` : "sin tope de paradas",
              ].filter(Boolean).join(" · ")}
            </span>
            <span className="rt-row-note">{vehicle.isActive ? crewOf(vehicle.id) : "Dado de baja"}</span>
          </button>
        ))}</div>}
      </article>
      {editing ? (
        <VehicleDialog
          row={editing.row}
          onClose={(saved) => {
            setEditing(null);
            if (saved) void load();
          }}
        />
      ) : null}
    </section>
  );
}

const count = (value: string) => (value.trim() ? Number(value) : null);

function VehicleDialog({ row, onClose }: { row: RouteVehicle | null; onClose: (saved: boolean) => void }) {
  const [form, setForm] = useState({
    code: row?.code ?? "",
    plates: row?.plates ?? "",
    capacityContainers: String(row?.capacityContainers ?? ""),
    capacityBoxes: String(row?.capacityBoxes ?? ""),
    maxStops: String(row?.maxStops ?? ""),
  });
  const [isActive, setActive] = useState(row?.isActive ?? true);
  const { busy, error, save } = useSave<SaveRouteVehicleInput>("/routes/vehicles", row?.id, "Camión guardado", onClose);
  const field = (name: keyof typeof form) => ({
    value: form[name],
    fullWidth: true,
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [name]: event.target.value }),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save({
      code: form.code, plates: form.plates.trim() || null, capacityContainers: Number(form.capacityContainers),
      capacityBoxes: count(form.capacityBoxes), maxStops: count(form.maxStops), isActive,
    });
  };
  const number = { htmlInput: { min: 1, step: 1 } };
  return (
    <Dialog open onClose={() => (busy ? undefined : onClose(false))} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>{row ? `Editar ${row.code}` : "Agregar camión"}</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "8px !important" }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <TextField label="Nombre o número" required autoFocus {...field("code")} />
          <TextField label="Placas (opcional)" {...field("plates")} />
          <TextField label="Capacidad en bidones" type="number" required slotProps={number} {...field("capacityContainers")} />
          <TextField label="Capacidad en cajas (opcional)" type="number" slotProps={number} {...field("capacityBoxes")} />
          <TextField label="Máximo de paradas (opcional)" type="number" helperText="Vacío: sin tope" slotProps={number} {...field("maxStops")} />
          {row ? <FormControlLabel control={<Switch checked={isActive} onChange={(_, value) => setActive(value)} />} label="En servicio" /> : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => onClose(false)} disabled={busy}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={busy}>Guardar</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
