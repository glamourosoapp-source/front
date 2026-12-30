"use client";

import { useState, type FormEvent } from "react";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Switch, TextField,
} from "@mui/material";
import type { RouteCrewMember, RouteVehicle, SaveRouteCrewMemberInput } from "@glamouroso/shared/schemas/routes";
import { usePermissions } from "@/lib/permissions";
import type { DriverDevice } from "@glamouroso/shared/schemas/driver";
import { DriverAccess, deviceLabel, useDriverDevices } from "./DriverAccess";
import { Avatar, FleetHead } from "./FleetHead";
import { Truck, TruckLoading } from "./RouteArt";
import { useFleet, useSave } from "./use-fleet";

/** Rutas → Tripulación: choferes y ayudantes. Aquí se da y se quita el acceso a la app de chofer. */
export function CrewPage() {
  const editable = usePermissions().can("routes", "update");
  const { fleet, error, load } = useFleet();
  const { devices, load: loadDevices } = useDriverDevices();
  const deviceOf = (id: string) => devices?.find((device) => device.driverId === id);
  const [editing, setEditing] = useState<{ row: RouteCrewMember | null } | null>(null);
  const vehicleOf = (id: string | null) => fleet?.vehicles.find((vehicle) => vehicle.id === id);
  const active = fleet?.crew.filter((member) => member.isActive) ?? [];
  const retired = fleet?.crew.filter((member) => !member.isActive) ?? [];

  const card = (member: RouteCrewMember) => {
    const vehicle = vehicleOf(member.vehicleId);
    const device = deviceOf(member.id);
    return (
      <button key={member.id} type="button" className={`rt-unit is-person${member.isActive ? "" : " is-off"}`} disabled={!editable} onClick={() => setEditing({ row: member })}>
        <span className="rt-member">
          <Avatar name={member.name} />
          <span>
            <strong>{member.name}</strong>
            <span className="rt-muted">{member.role === "driver" ? "Chofer" : "Ayudante"} · {member.phone || "sin teléfono"}</span>
            {device ? <span className="rt-muted">{deviceLabel(device)}</span> : null}
          </span>
        </span>
        <span className="rt-unit-foot">
          <Truck width={64} off={!member.isActive || !vehicle} />
          {vehicle ? <span>{member.role === "driver" ? "Maneja" : "Va en"} <b>{vehicle.code}</b></span> : <span className="rt-state">Sin camión</span>}
        </span>
      </button>
    );
  };

  return (
    <section className="rt-screen is-page">
      <article className="rt-fleet-page">
        <FleetHead
          title="Tripulación"
          hint="Choferes y ayudantes, y el camión que llevan de costumbre."
          stats={fleet?.crew.length ? [
            { label: "Choferes", value: active.filter((member) => member.role === "driver").length },
            { label: "Ayudantes", value: active.filter((member) => member.role === "helper").length },
            { label: "Sin camión", value: active.filter((member) => !vehicleOf(member.vehicleId)).length, warn: true },
          ] : []}
          action={editable ? { label: "Agregar tripulante", onClick: () => setEditing({ row: null }) } : null}
        />
        {error ? (
          <div className="rt-empty">
            <p>{error}</p>
            <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
          </div>
        ) : !fleet ? <TruckLoading>Cargando tripulación…</TruckLoading> : fleet.crew.length === 0 ? (
          <p className="rt-empty">Aún no hay tripulación. Agrega a los choferes y elige el camión que manejan de costumbre.</p>
        ) : (
          <>
            <div className="rt-fleet">{active.map(card)}</div>
            {retired.length ? <><h3>Dados de baja</h3><div className="rt-fleet">{retired.map(card)}</div></> : null}
          </>
        )}
      </article>
      {editing ? (
        <CrewDialog
          row={editing.row}
          vehicles={fleet?.vehicles ?? []}
          device={editing.row ? deviceOf(editing.row.id) : undefined}
          onAccess={() => void loadDevices()}
          onClose={(saved) => {
            setEditing(null);
            // Quizá el chofer ya entró con el código que se le dio.
            void loadDevices();
            if (saved) void load();
          }}
        />
      ) : null}
    </section>
  );
}

interface CrewDialogProps {
  row: RouteCrewMember | null;
  vehicles: RouteVehicle[];
  device: DriverDevice | undefined;
  onAccess: () => void;
  onClose: (saved: boolean) => void;
}

function CrewDialog({ row, vehicles, device, onAccess, onClose }: CrewDialogProps) {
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
          {row?.role === "driver" && row.isActive ? <DriverAccess driverId={row.id} device={device} onChange={onAccess} /> : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => onClose(false)} disabled={busy}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={busy}>Guardar</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
