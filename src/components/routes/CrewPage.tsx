"use client";

import { useState, type FormEvent } from "react";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Switch, TextField,
} from "@mui/material";
import { Plus } from "lucide-react";
import type { RouteCrewMember, RouteVehicle, SaveRouteCrewMemberInput } from "@glamouroso/shared/schemas/routes";
import { usePermissions } from "@/lib/permissions";
import { LoadingScene, RouteEmpty, Truck, TruckLoading } from "./RouteArt";
import { useFleet, useSave } from "./use-fleet";

/** Rutas → Tripulación: choferes y ayudantes. Los choferes usarán la app de chofer. */
export function CrewPage() {
  const editable = usePermissions().can("routes", "update");
  const { fleet, error, load } = useFleet();
  const [editing, setEditing] = useState<{ row: RouteCrewMember | null } | null>(null);
  const vehicleOf = (id: string | null) => fleet?.vehicles.find((vehicle) => vehicle.id === id)?.code ?? "Sin camión asignado";

  return (
    <section className="rt-screen is-page">
      <article className="rt-card is-wide">
        <header>
          <h2><LoadingScene width={150} /> Tripulación</h2>
          {editable ? (
            <button type="button" className="rt-button is-primary" onClick={() => setEditing({ row: null })}><Plus size={15} /> Agregar tripulante</button>
          ) : null}
        </header>
        {error ? (
          <div className="rt-empty">
            <p>{error}</p>
            <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
          </div>
        ) : !fleet ? <TruckLoading>Cargando tripulación…</TruckLoading> : fleet.crew.length === 0 ? (
          <RouteEmpty>Aún no hay tripulación. Agrega a los choferes y elige el camión que manejan de costumbre.</RouteEmpty>
        ) : fleet.crew.map((member) => (
          <button
            key={member.id}
            type="button"
            className={`rt-row has-truck is-${member.isActive ? "ok" : "none"}`}
            disabled={!editable}
            onClick={() => setEditing({ row: member })}
          >
            <Truck width={92} off={!member.isActive || !member.vehicleId} />
            <span className="rt-row-top"><strong>{member.name}</strong><span className="rt-folio">{member.phone}</span></span>
            <span>{member.role === "driver" ? "Chofer" : "Ayudante"}</span>
            <span className="rt-row-note">{member.isActive ? vehicleOf(member.vehicleId) : "Dado de baja"}</span>
          </button>
        ))}
      </article>
      {editing ? (
        <CrewDialog
          row={editing.row}
          vehicles={fleet?.vehicles ?? []}
          onClose={(saved) => {
            setEditing(null);
            if (saved) void load();
          }}
        />
      ) : null}
    </section>
  );
}

function CrewDialog({ row, vehicles, onClose }: { row: RouteCrewMember | null; vehicles: RouteVehicle[]; onClose: (saved: boolean) => void }) {
  const [name, setName] = useState(row?.name ?? "");
  const [phone, setPhone] = useState(row?.phone ?? "");
  const [role, setRole] = useState<RouteCrewMember["role"]>(row?.role ?? "driver");
  const [vehicleId, setVehicleId] = useState(row?.vehicleId ?? "");
  const [isActive, setActive] = useState(row?.isActive ?? true);
  const { busy, error, save } = useSave<SaveRouteCrewMemberInput>("/routes/crew", row?.id, "Tripulante guardado", onClose);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save({ name, phone: phone.trim() || null, role, vehicleId: vehicleId || null, isActive });
  };
  return (
    <Dialog open onClose={() => (busy ? undefined : onClose(false))} fullWidth maxWidth="xs">
      <form onSubmit={submit}>
        <DialogTitle>{row ? `Editar a ${row.name}` : "Agregar tripulante"}</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2, pt: "8px !important" }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          <TextField label="Nombre" required autoFocus fullWidth value={name} onChange={(event) => setName(event.target.value)} />
          <TextField label="Puesto" select fullWidth value={role} onChange={(event) => setRole(event.target.value as RouteCrewMember["role"])}>
            <MenuItem value="driver">Chofer</MenuItem>
            <MenuItem value="helper">Ayudante</MenuItem>
          </TextField>
          <TextField label="Teléfono (opcional)" type="tel" fullWidth value={phone} onChange={(event) => setPhone(event.target.value)} />
          <TextField label="Camión de costumbre" select fullWidth value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}>
            <MenuItem value="">Sin asignar</MenuItem>
            {vehicles.filter((vehicle) => vehicle.isActive || vehicle.id === row?.vehicleId).map((vehicle) => (
              <MenuItem key={vehicle.id} value={vehicle.id}>{vehicle.code}</MenuItem>
            ))}
          </TextField>
          {row ? <FormControlLabel control={<Switch checked={isActive} onChange={(_, value) => setActive(value)} />} label="Trabajando" /> : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => onClose(false)} disabled={busy}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={busy}>Guardar</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
