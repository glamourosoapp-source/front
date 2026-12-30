"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Button } from "@mui/material";
import { toast } from "sonner";
import type { DriverAccessCode, DriverDevice } from "@glamouroso/shared/schemas/driver";
import { businessTimeZone } from "@/lib/business-time";
import { getApiErrorMessage, httpClient } from "@/services/http-client";
import { plural } from "./route-format";

const when = (value: string, options: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleString("es-MX", { ...options, timeZone: businessTimeZone() });

/** El celular con el que cada chofer usa la app. */
export function useDriverDevices() {
  const [devices, setDevices] = useState<DriverDevice[] | null>(null);
  const load = useCallback(async () => {
    try {
      setDevices(await httpClient.get<DriverDevice[]>("/routes/crew/devices"));
    } catch {
      // La tripulación se puede administrar aunque esto no cargue.
      setDevices(null);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { devices, load };
}

export const deviceLabel = (device: DriverDevice) =>
  `App: ${when(device.lastSeenAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${device.pending ? ` · ${device.pending} sin enviar` : ""}`;

/** Dar o quitar el acceso a la app de chofer. */
export function DriverAccess({ driverId, device, onChange }: { driverId: string; device: DriverDevice | undefined; onChange: () => void }) {
  const [code, setCode] = useState<DriverAccessCode | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(getApiErrorMessage(err, "No se pudo cambiar el acceso"));
    } finally {
      setBusy(false);
    }
  };
  const create = () => run(async () => setCode(await httpClient.post<DriverAccessCode>(`/routes/crew/${driverId}/access`, {})));
  const revoke = () => run(async () => {
    await httpClient.delete(`/routes/crew/${driverId}/access`);
    setCode(null);
    setConfirming(false);
    toast.success("Acceso quitado");
    onChange();
  });

  return (
    <div className="rt-access">
      <strong>App de chofer</strong>
      <span className="rt-muted">
        {device
          ? `${device.model ?? "Celular"} · última conexión ${when(device.lastSeenAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${device.pending ? ` · ${plural(device.pending, "registro sin enviar", "registros sin enviar")}` : ""}`
          : "Todavía no entra en ningún celular."}
      </span>
      {error ? <Alert severity="error">{error}</Alert> : null}
      {code ? (
        <div className="rt-access-code" role="status">
          <b>{code.code}</b>
          <span className="rt-muted">Escríbelo en el celular. Sirve una vez y vence a las {when(code.expiresAt, { hour: "numeric", minute: "2-digit" })}</span>
        </div>
      ) : null}
      {confirming ? (
        <Alert severity="warning">Su celular deja de recibir rutas. Lo que no haya enviado se queda guardado ahí hasta que vuelva a entrar.</Alert>
      ) : null}
      <div className="rt-access-actions">
        <Button size="small" variant="outlined" disabled={busy} onClick={() => void create()}>{device ? "Cambiar de celular" : "Dar acceso"}</Button>
        {device ? (
          <Button size="small" color="error" disabled={busy} onClick={() => (confirming ? void revoke() : setConfirming(true))}>
            {confirming ? "Sí, quitar acceso" : "Quitar acceso"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
