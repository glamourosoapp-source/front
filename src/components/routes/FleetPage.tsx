"use client";

import { useState, type FormEvent } from "react";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Switch, TextField,
} from "@mui/material";
import type { RouteVehicle, SaveRouteVehicleInput } from "@glamouroso/shared/schemas/routes";
import { FilterSegmented } from "@/components/pos-admin/FilterBar";
import { usePermissions } from "@/lib/permissions";
import { FleetAnalysis } from "./FleetAnalysis";
import { Avatar, FleetHead } from "./FleetHead";
import { Truck, TruckLoading } from "./RouteArt";
import { useFleet, useSave } from "./use-fleet";

/** Rutas → Flota: los camiones y lo que cargan. */
export function FleetPage() {
  const editable = usePermissions().can("routes", "update");
  const { fleet, error, load } = useFleet();
  const [view, setView] = useState<"trucks" | "analysis">("trucks");
  const [editing, setEditing] = useState<{ row: RouteVehicle | null } | null>(null);
  const crewOf = (id: string) => fleet?.crew.filter((member) => member.isActive && member.vehicleId === id) ?? [];
  const hasDriver = (id: string) => crewOf(id).some((member) => member.role === "driver");
  const active = fleet?.vehicles.filter((vehicle) => vehicle.isActive) ?? [];
  const retired = fleet?.vehicles.filter((vehicle) => !vehicle.isActive) ?? [];

  const card = (vehicle: RouteVehicle) => {
    const crew = crewOf(vehicle.id);
    const ready = hasDriver(vehicle.id);
    return (
      <button key={vehicle.id} type="button" className="rt-unit" disabled={!editable} onClick={() => setEditing({ row: vehicle })}>
        <span className="rt-unit-stage"><Truck width={168} off={!vehicle.isActive} /></span>
        <span className="rt-unit-title">
          <strong>{vehicle.code}</strong>
          <span className={`rt-state is-${!vehicle.isActive ? "off" : ready ? "approved" : "draft"}`}>
            {!vehicle.isActive ? "De baja" : ready ? "Listo" : "Sin chofer"}
          </span>
        </span>
        <span className="rt-facts">
          <span><b>{vehicle.capacityContainers}</b> bidones</span>
          {vehicle.capacityBoxes ? <span><b>{vehicle.capacityBoxes}</b> cajas</span> : null}
          <span>{vehicle.maxStops ? <>Hasta <b>{vehicle.maxStops}</b> paradas</> : "Sin tope de paradas"}</span>
          {vehicle.plates ? <span>Placas <b>{vehicle.plates}</b></span> : null}
        </span>
        {vehicle.isActive ? (
          <span className="rt-unit-foot">
            {crew.length ? crew.map((member) => <span key={member.id} className="rt-person"><Avatar name={member.name} /> {member.name}</span>)
              : <span className="rt-muted">Asígnale chofer en Tripulación</span>}
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <section className="rt-screen is-page">
      <article className="rt-fleet-page">
        <FleetHead
          title="Flota"
          hint="Los camiones que reparten y cuánto carga cada uno."
          stats={fleet?.vehicles.length ? [
            { label: "En servicio", value: active.length },
            { label: "Bidones por salida", value: active.reduce((sum, vehicle) => sum + vehicle.capacityContainers, 0) },
            { label: "Sin chofer", value: active.filter((vehicle) => !hasDriver(vehicle.id)).length, warn: true },
          ] : []}
          action={editable ? { label: "Agregar camión", onClick: () => setEditing({ row: null }) } : null}
        />
        <FilterSegmented
          label="Qué ver de la flota"
          options={[{ value: "trucks", label: "Camiones" }, { value: "analysis", label: "Análisis" }]}
          value={view}
          onChange={setView}
        />
        {view === "analysis" ? <FleetAnalysis /> : error ? (
          <div className="rt-empty">
            <p>{error}</p>
            <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
          </div>
        ) : !fleet ? <TruckLoading>Cargando flota…</TruckLoading> : fleet.vehicles.length === 0 ? (
          <p className="rt-empty">Aún no hay camiones. Agrega el primero con su capacidad en bidones.</p>
        ) : (
          <>
            <div className="rt-fleet">{active.map(card)}</div>
            {retired.length ? <><h3>Dados de baja</h3><div className="rt-fleet">{retired.map(card)}</div></> : null}
          </>
        )}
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
