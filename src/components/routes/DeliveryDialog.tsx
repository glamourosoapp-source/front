"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Switch, TextField, Typography,
} from "@mui/material";
import { toast } from "sonner";
import type { RouteDelivery } from "@glamouroso/shared/schemas/routes";
import { getApiErrorMessage, httpClient } from "@/services/http-client";

const EMPTY = {
  start: "", end: "", priority: false, note: "",
  siteStart: "", siteEnd: "", minutes: "", contactName: "", contactPhone: "", instructions: "",
};
type Form = typeof EMPTY;

function toForm({ order, location }: RouteDelivery): Form {
  return {
    start: order.window?.start ?? "", end: order.window?.end ?? "", priority: order.priority, note: order.driverNote ?? "",
    siteStart: location?.window?.start ?? "", siteEnd: location?.window?.end ?? "",
    minutes: String(location?.serviceMinutes ?? ""), contactName: location?.contactName ?? "",
    contactPhone: location?.contactPhone ?? "", instructions: location?.instructions ?? "",
  };
}

const range = (start: string, end: string) => (start || end ? { start, end } : null);

interface Props {
  orderId: string;
  customerName: string;
  onClose: (saved: boolean) => void;
}

/** Lo que la ruta necesita y el pedido no trae: a qué hora reciben, quién y cómo se entra. */
export function DeliveryDialog({ orderId, customerName, onClose }: Props) {
  const [form, setForm] = useState<Form | null>(null);
  const [hasLocation, setHasLocation] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    httpClient
      .get<RouteDelivery>(`/routes/orders/${orderId}/delivery`)
      .then((delivery) => {
        setForm(toForm(delivery));
        setHasLocation(delivery.location !== null);
      })
      .catch((err) => setError(getApiErrorMessage(err, "No se pudieron cargar los datos de entrega")));
  }, [orderId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form) return;
    if (Boolean(form.start) !== Boolean(form.end) || Boolean(form.siteStart) !== Boolean(form.siteEnd)) {
      setError("El horario necesita la hora inicial y la final");
      return;
    }
    setBusy(true);
    setError(null);
    const input: RouteDelivery = {
      order: { window: range(form.start, form.end), priority: form.priority, driverNote: form.note || null },
      location: hasLocation
        ? {
            window: range(form.siteStart, form.siteEnd),
            serviceMinutes: form.minutes ? Number(form.minutes) : null,
            contactName: form.contactName || null,
            contactPhone: form.contactPhone || null,
            instructions: form.instructions || null,
          }
        : null,
    };
    try {
      await httpClient.put(`/routes/orders/${orderId}/delivery`, { ...input });
      toast.success("Datos de entrega guardados");
      onClose(true);
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudo guardar"));
      setBusy(false);
    }
  }

  const field = (name: Exclude<keyof Form, "priority">) => ({
    fullWidth: true,
    value: form?.[name] ?? "",
    onChange: (event: { target: { value: string } }) => form && setForm({ ...form, [name]: event.target.value }),
  });
  const time = { slotProps: { inputLabel: { shrink: true } }, type: "time" };
  const pair = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 };
  return (
    <Dialog open onClose={() => (busy ? undefined : onClose(false))} fullWidth maxWidth="sm">
      <form onSubmit={submit}>
        <DialogTitle>Datos de entrega de {customerName}</DialogTitle>
        <DialogContent sx={{ display: "grid", gap: 2 }}>
          {error ? <Alert severity="error">{error}</Alert> : null}
          {!form ? (error ? null : <p>Cargando…</p>) : (
            <>
              <Typography variant="subtitle1" component="h3" fontWeight={700}>Solo en este pedido</Typography>
              <div style={pair}>
                <TextField label="Entregar desde" {...time} {...field("start")} />
                <TextField label="Entregar hasta" {...time} {...field("end")} />
              </div>
              <FormControlLabel
                control={<Switch checked={form.priority} onChange={(_, priority) => setForm({ ...form, priority })} />}
                label="Urgente: no puede quedarse sin camión"
              />
              <TextField label="Nota para el chofer" multiline minRows={2} {...field("note")} />
              {hasLocation ? (
                <>
                  <Typography variant="subtitle1" component="h3" fontWeight={700}>Siempre en este domicilio</Typography>
                  <div style={pair}>
                    <TextField label="Reciben desde" {...time} {...field("siteStart")} />
                    <TextField label="Reciben hasta" {...time} {...field("siteEnd")} />
                    <TextField label="Quién recibe" {...field("contactName")} />
                    <TextField label="Teléfono de quien recibe" type="tel" {...field("contactPhone")} />
                  </div>
                  <TextField
                    label="Minutos para entregar"
                    type="number"
                    helperText="Vacío: los de la bodega"
                    {...field("minutes")}
                    slotProps={{ htmlInput: { min: 1, max: 240 } }}
                  />
                  <TextField label="Cómo entrar o dónde estacionarse" multiline minRows={2} {...field("instructions")} />
                </>
              ) : (
                <Alert severity="info">El pedido no tiene domicilio ligado; lígalo para guardar horario y contacto fijos.</Alert>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => onClose(false)} disabled={busy}>Cancelar</Button>
          <Button type="submit" variant="contained" disabled={busy || !form}>Guardar</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
