"use client";

import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { Coordinates } from "@glamouroso/shared";
import type { ResolveMapsLinkResponse, RouteDepot, RouteFleetResponse } from "@glamouroso/shared/schemas/routes";
import { LocationMap } from "./LocationMap";
import { TruckLoading, Warehouse } from "./RouteArt";
import { usePermissions } from "@/lib/permissions";
import { getApiErrorMessage, httpClient } from "@/services/http-client";

const NONE: never[] = [];
const ignore = () => undefined;
const TOAST = { position: "top-center" } as const;

/** Rutas → Bodega: de dónde salen los camiones y en qué horario. */
export function DepotPage() {
  const { can } = usePermissions();
  const editable = can("routes", "update");
  const [form, setForm] = useState({ name: "Bodega", address: "", departureTime: "08:00", returnTime: "19:00", serviceMinutes: "10", trafficPercent: "100" });
  const [point, setPoint] = useState<Coordinates | null>(null);
  const [frame, setFrame] = useState(0);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    httpClient
      .get<RouteFleetResponse>("/routes/fleet")
      .then(({ depot }) => {
        if (depot) {
          const { latitude, longitude, serviceMinutes, trafficPercent, ...rest } = depot;
          setForm({ ...rest, serviceMinutes: String(serviceMinutes), trafficPercent: String(trafficPercent) });
          setPoint({ latitude, longitude });
          setFrame(1);
        }
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);

  const field = (key: keyof typeof form) => ({
    value: form[key],
    required: true,
    disabled: !editable,
    onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }),
  });

  async function readLink() {
    if (!link.trim()) return;
    setBusy(true);
    try {
      setPoint(await httpClient.post<ResolveMapsLinkResponse>("/routes/locations/resolve-link", { url: link }));
      setFrame((n) => n + 1);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "No se pudo leer el link"), TOAST);
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!point) return;
    setBusy(true);
    try {
      const input: RouteDepot = {
        ...form, latitude: point.latitude, longitude: point.longitude, serviceMinutes: Number(form.serviceMinutes),
        trafficPercent: Number(form.trafficPercent),
      };
      await httpClient.put("/routes/depot", { ...input });
      toast.success("Bodega guardada", TOAST);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "No se pudo guardar la bodega"), TOAST);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rt-screen">
      <LocationMap
        frameKey={String(frame)}
        draft={point}
        stalePoint={null}
        suggestions={NONE}
        selectedKey={null}
        editable={editable && state === "ready"}
        onPlace={setPoint}
        onSelect={ignore}
      />
      <aside className="rt-panel">
        <div className="rt-panel-head rt-detail-head">
          <div>
            <h2>Bodega y horarios</h2>
            <p>De aquí salen los camiones y aquí regresan.</p>
          </div>
          <Warehouse width={92} />
        </div>
        {state === "ready" ? (
          <form className="rt-form" onSubmit={save}>
            <div className="rt-list rt-detail">
              <label className="rt-field">Nombre<input maxLength={80} {...field("name")} /></label>
              <label className="rt-field">Dirección<input maxLength={300} placeholder="Calle, número, colonia y municipio" {...field("address")} /></label>
              {editable ? (
                <label className="rt-field">
                  Punto en el mapa
                  <span className="rt-link">
                    <input
                      value={link}
                      onChange={(event) => setLink(event.target.value)}
                      placeholder="Link de Maps o coordenadas"
                      onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.preventDefault();
                        void readLink();
                      }}
                    />
                    <button type="button" className="rt-button" disabled={busy || !link.trim()} onClick={() => void readLink()}>Leer</button>
                  </span>
                  <small>También puedes tocar el mapa y arrastrar el pin.</small>
                </label>
              ) : null}
              <div className="rt-fields">
                <label className="rt-field">Salida<input type="time" {...field("departureTime")} /></label>
                <label className="rt-field">Regreso a más tardar<input type="time" {...field("returnTime")} /></label>
              </div>
              <label className="rt-field">Minutos por parada<input type="number" min={1} max={120} {...field("serviceMinutes")} /></label>
              <label className="rt-field">
                Tiempo extra por tráfico (%)
                <input type="number" min={0} max={300} step={5} {...field("trafficPercent")} />
                <small>El mapa calcula con calles vacías. Con 100, un tramo de 10 minutos cuenta como 20.</small>
              </label>
            </div>
            {editable ? (
              <div className="rt-save">
                <span>{point ? "Revisa que el pin esté en la entrada" : "Falta el punto en el mapa"}</span>
                <button type="submit" className="rt-button is-primary" disabled={busy || !point}>Guardar bodega</button>
              </div>
            ) : null}
          </form>
        ) : (
          state === "loading" ? <TruckLoading>Cargando bodega…</TruckLoading> : <p className="rt-empty">No se pudo cargar la bodega. Recarga la página.</p>
        )}
      </aside>
    </section>
  );
}
