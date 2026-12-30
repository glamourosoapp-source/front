"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, MapPin, Moon, Search, Sun, X } from "lucide-react";
import { toast } from "sonner";
import type { Coordinates } from "@glamouroso/shared";
import type {
  ResolveMapsLinkResponse,
  RouteLocationDetail,
  RouteLocationItem,
  RouteLocationsQuery,
  RouteLocationsResponse,
  RouteLocationSuggestion,
  SetRouteLocationPointInput,
} from "@glamouroso/shared/schemas/routes";
import { formatDateOnly } from "@/lib/format-date-only";
import { usePermissions } from "@/lib/permissions";
import { getApiErrorMessage, httpClient } from "@/services/http-client";

const LocationMap = dynamic(() => import("./LocationMap"), { ssr: false, loading: () => <div className="rt-map" /> });

const PAGE_SIZE = 50;
/** Al centro: arriba a la derecha taparía el nombre del cliente. */
const TOAST = { position: "top-center" } as const;
const ACTIVITY: { value: RouteLocationsQuery["activity"]; label: string }[] = [
  { value: "upcoming", label: "Por entregar" },
  { value: "recent", label: "Últimos 90 días" },
  { value: "all", label: "Todos" },
];
const MATCH_LABEL: Record<RouteLocationSuggestion["matchedBy"], string> = {
  phone: "mismo teléfono",
  customer: "mismo cliente",
  name: "mismo nombre",
  pin: "pin del cliente",
};
const SOURCE_LABEL = { manual: "puesto a mano", maps_link: "de un link de Maps", drivin: "de Driv.in", pin: "pin del cliente" };

type Draft = Coordinates & { source: SetRouteLocationPointInput["source"]; suggestion: RouteLocationSuggestion | null };

function draftFrom(suggestion: RouteLocationSuggestion): Draft {
  return { latitude: suggestion.latitude, longitude: suggestion.longitude, source: suggestion.source, suggestion };
}

function toInput(draft: Draft, fingerprint: string): SetRouteLocationPointInput {
  if (draft.source === "drivin") {
    return { source: "drivin", fingerprint, importedAddressId: draft.suggestion?.importedAddressId ?? "" };
  }
  if (draft.source === "pin") return { source: "pin", fingerprint };
  return { source: draft.source, fingerprint, latitude: draft.latitude, longitude: draft.longitude };
}

/** Rutas → Por ubicar: poner en el mapa los domicilios que aún no tienen punto confiable. */
export function PendingLocationsPage() {
  const { can } = usePermissions();
  const editable = can("routes", "update");

  const [status, setStatus] = useState<"pending" | "located">("pending");
  const [activity, setActivity] = useState<RouteLocationsQuery["activity"]>("recent");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RouteLocationsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RouteLocationDetail | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [frame, setFrame] = useState(0);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [dark, setDark] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  const listSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++listSeq.current;
    try {
      const response = await httpClient.get<RouteLocationsResponse>("/routes/locations", {
        status, activity, page, limit: PAGE_SIZE, ...(search ? { search } : {}),
      });
      if (seq !== listSeq.current) return;
      setData(response);
      setError(null);
    } catch (err) {
      if (seq === listSeq.current) setError(getApiErrorMessage(err, "No se pudo cargar la bandeja"));
    }
  }, [status, activity, page, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const detailSeq = useRef(0);
  const open = useCallback(async (id: string | null) => {
    const seq = ++detailSeq.current;
    setSelectedId(id);
    setDetail(null);
    setDraft(null);
    setLink("");
    if (!id) return;
    try {
      const response = await httpClient.get<RouteLocationDetail>(`/routes/locations/${id}`);
      if (seq !== detailSeq.current) return;
      setDetail(response);
      // Solo se adelanta la que coincide en calle y número; lo demás lo elige la persona.
      const best = response.suggestions.find((s) => s.sameAddress && s.matchedBy !== "name");
      if (response.point && !response.pendingReason) {
        setDraft({ ...response.point, suggestion: null });
      } else if (best) setDraft(draftFrom(best));
      setFrame((n) => n + 1);
    } catch (err) {
      if (seq !== detailSeq.current) return;
      toast.error(getApiErrorMessage(err, "No se pudo abrir el domicilio"), TOAST);
      setSelectedId(null);
    }
  }, []);

  function place(point: Coordinates) {
    if (detail) setDraft({ ...point, source: "manual", suggestion: null });
  }

  async function readLink(url: string) {
    if (!url.trim()) return;
    const seq = detailSeq.current;
    setBusy(true);
    try {
      const point = await httpClient.post<ResolveMapsLinkResponse>("/routes/locations/resolve-link", { url });
      if (seq !== detailSeq.current) return;
      setDraft({ ...point, source: "maps_link", suggestion: null });
      setFrame((n) => n + 1);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "No se pudo leer el link"), TOAST);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!detail || !draft) return;
    setBusy(true);
    try {
      await httpClient.put(`/routes/locations/${detail.id}/point`, toInput(draft, detail.fingerprint));
      toast.success(`${detail.customerName}: domicilio ubicado`, TOAST);
      const items = data?.items ?? [];
      const index = items.findIndex((item) => item.id === detail.id);
      const next = status === "pending" ? items[index + 1] ?? items[index - 1] ?? null : null;
      void open(next?.id ?? null);
      // Al vaciar la última página se regresa una; el cambio de página ya recarga.
      if (status === "pending" && items.length === 1 && page > 1) setPage(page - 1);
      else await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "No se pudo guardar el punto"), TOAST);
    } finally {
      setBusy(false);
    }
  }

  function filter(change: () => void) {
    change();
    setPage(1);
    void open(null);
  }

  const savedPoint = detail?.point && !detail.pendingReason ? detail.point : null;
  const unchanged =
    Boolean(savedPoint && draft) &&
    savedPoint?.latitude === draft?.latitude &&
    savedPoint?.longitude === draft?.longitude;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <main className="rt-screen">
      <LocationMap
        dark={dark}
        frameKey={`${selectedId}-${frame}`}
        draft={draft}
        stalePoint={detail?.pendingReason === "changed" ? detail.point : null}
        suggestions={detail?.suggestions ?? []}
        selectedKey={draft?.suggestion?.key ?? null}
        editable={editable && Boolean(detail)}
        onPlace={place}
        onSelect={(suggestion) => setDraft(draftFrom(suggestion))}
      />

      <header className="rt-bar">
        <nav className="rt-pill" aria-label="Rutas">
          <Link href="/dashboard" className="rt-icon" aria-label="Volver al panel" title="Volver al panel">
            <ArrowLeft size={16} />
          </Link>
          <span className="rt-muted">Rutas</span>
          <span className="rt-muted">›</span>
          <h1>Por ubicar</h1>
        </nav>
        <div className="rt-pill">
          {(["pending", "located"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={`rt-tab${status === value ? " is-active" : ""}`}
              aria-pressed={status === value}
              onClick={() => filter(() => setStatus(value))}
            >
              {value === "pending" ? "Por ubicar" : "Ubicados"} <b>{data ? data.summary[value] : "—"}</b>
            </button>
          ))}
          <button
            type="button"
            className="rt-icon"
            onClick={() => setDark((v) => !v)}
            aria-label={dark ? "Mapa claro" : "Mapa oscuro"}
            title={dark ? "Mapa claro" : "Mapa oscuro"}
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </header>

      <aside className="rt-panel">
        {selectedId ? (
          <Detail
            detail={detail}
            draft={draft}
            editable={editable}
            busy={busy}
            unchanged={unchanged}
            link={link}
            onLink={setLink}
            onReadLink={readLink}
            onSelect={(suggestion) => {
              setDraft(draftFrom(suggestion));
              setFrame((n) => n + 1);
            }}
            onSave={save}
            onClose={() => void open(null)}
          />
        ) : (
          <>
            <div className="rt-panel-head">
              <label className="rt-search">
                <Search size={15} aria-hidden="true" />
                <input
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder="Cliente, teléfono o calle"
                  aria-label="Buscar domicilio"
                />
              </label>
              <div className="rt-chips">
                {ACTIVITY.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`rt-chip${activity === option.value ? " is-active" : ""}`}
                    aria-pressed={activity === option.value}
                    onClick={() => filter(() => setActivity(option.value))}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              {data && data.upcomingOrdersWithoutLocation > 0 ? (
                <p className="rt-warning">
                  {data.upcomingOrdersWithoutLocation === 1
                    ? "1 pedido por entregar no tiene domicilio ligado y no sale aquí."
                    : `${data.upcomingOrdersWithoutLocation} pedidos por entregar no tienen domicilio ligado y no salen aquí.`}
                </p>
              ) : null}
            </div>
            <div className="rt-list">
              {error ? (
                <div className="rt-empty">
                  <p>{error}</p>
                  <button type="button" className="rt-button" onClick={() => void load()}>Reintentar</button>
                </div>
              ) : !data ? (
                <p className="rt-empty">Cargando…</p>
              ) : data.items.length === 0 ? (
                <p className="rt-empty">
                  {search ? "Nada coincide con la búsqueda." : status === "pending" ? "Todo está ubicado." : "Aún no hay domicilios ubicados."}
                </p>
              ) : (
                data.items.map((item) => <Row key={item.id} item={item} onOpen={() => void open(item.id)} />)
              )}
            </div>
            {pages > 1 ? (
              <footer className="rt-pager">
                <button type="button" className="rt-button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
                <span>{page} de {pages}</span>
                <button type="button" className="rt-button" disabled={page >= pages} onClick={() => setPage(page + 1)}>Siguiente</button>
              </footer>
            ) : null}
          </>
        )}
      </aside>
    </main>
  );
}

function Row({ item, onOpen }: { item: RouteLocationItem; onOpen: () => void }) {
  const tone = item.pendingReason === null ? "ok" : item.hasSuggestions || item.hasMapsLink ? "hint" : "none";
  return (
    <button type="button" className={`rt-row is-${tone}`} onClick={onOpen}>
      <span className="rt-row-top">
        <strong>{item.customerName}</strong>
        {item.nextDeliveryDate ? <time>{formatDateOnly(item.nextDeliveryDate)}</time> : null}
      </span>
      <span className="rt-row-address">{item.address || "Sin dirección escrita"}</span>
      <span className="rt-row-note">
        {item.pendingReason === null
          ? `Ubicado · ${item.point ? SOURCE_LABEL[item.point.source] : ""}`
          : item.pendingReason === "changed"
            ? "Cambió la dirección"
            : item.hasSuggestions
              ? "Con sugerencias"
              : item.hasMapsLink
                ? "Con link de Maps"
                : "Sin pistas"}
        {item.recentOrders ? ` · ${item.recentOrders} ${item.recentOrders === 1 ? "pedido" : "pedidos"} en 90 días` : ""}
      </span>
    </button>
  );
}

interface DetailProps {
  detail: RouteLocationDetail | null;
  draft: Draft | null;
  editable: boolean;
  busy: boolean;
  unchanged: boolean;
  link: string;
  onLink: (value: string) => void;
  onReadLink: (url: string) => void;
  onSelect: (suggestion: RouteLocationSuggestion) => void;
  onSave: () => void;
  onClose: () => void;
}

function Detail(props: DetailProps) {
  const { detail, draft, editable, busy, unchanged, link, onLink, onReadLink, onSelect, onSave, onClose } = props;
  return (
    <>
      <div className="rt-panel-head rt-detail-head">
        <div>
          <h2>{detail?.customerName ?? "Cargando…"}</h2>
          {detail ? (
            <p>
              {[detail.phone, detail.label, detail.nextDeliveryDate ? `Entrega ${formatDateOnly(detail.nextDeliveryDate)}` : null]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
        </div>
        <button type="button" className="rt-icon" onClick={onClose} aria-label="Volver a la lista">
          <X size={17} />
        </button>
      </div>
      {detail ? (
        <div className="rt-list rt-detail">
          {detail.pendingReason === "changed" ? (
            <p className="rt-warning">La dirección cambió después de ubicarla. La × gris marca el punto anterior.</p>
          ) : null}
          <section>
            <h3>Dirección en el CRM</h3>
            <p className="rt-address">{detail.address || "Sin dirección escrita"}</p>
            {detail.reference ? <p className="rt-reference">{detail.reference}</p> : null}
            <div className="rt-actions">
              {detail.address ? (
                <a
                  className="rt-button"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(detail.address)}`}
                >
                  Buscar en Google Maps <ExternalLink size={13} />
                </a>
              ) : null}
              {detail.mapsUrl && editable ? (
                <button type="button" className="rt-button" disabled={busy} onClick={() => onReadLink(detail.mapsUrl ?? "")}>
                  Usar su link de Maps
                </button>
              ) : null}
            </div>
          </section>

          <section>
            <h3>Sugerencias</h3>
            {detail.suggestions.length === 0 ? (
              <p className="rt-muted">No hay direcciones de este cliente en Driv.in.</p>
            ) : (
              detail.suggestions.map((suggestion, index) => (
                <button
                  key={suggestion.key}
                  type="button"
                  className={`rt-option${draft?.suggestion?.key === suggestion.key ? " is-selected" : ""}`}
                  aria-pressed={draft?.suggestion?.key === suggestion.key}
                  disabled={!editable}
                  onClick={() => onSelect(suggestion)}
                >
                  <b>{String.fromCharCode(65 + index)}</b>
                  <span>
                    <strong>{suggestion.address ?? "Pin que mandó el cliente"}</strong>
                    <small>
                      {[suggestion.sameAddress && suggestion.source === "drivin" ? "Misma calle y número" : null, MATCH_LABEL[suggestion.matchedBy], suggestion.name, suggestion.locality]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </span>
                </button>
              ))
            )}
          </section>

          {editable ? (
            <section>
              <h3>Pegar link o coordenadas</h3>
              <form
                className="rt-link"
                onSubmit={(event) => {
                  event.preventDefault();
                  onReadLink(link);
                }}
              >
                <input
                  value={link}
                  onChange={(event) => onLink(event.target.value)}
                  placeholder="https://maps.app.goo.gl/… o 20.67, -103.34"
                  aria-label="Link de Google Maps o coordenadas"
                />
                <button type="submit" className="rt-button" disabled={busy || !link.trim()}>Ver</button>
              </form>
            </section>
          ) : null}
        </div>
      ) : (
        <div className="rt-list" />
      )}
      {editable && detail ? (
        <footer className="rt-save">
          <span>
            <MapPin size={15} />
            {draft
              ? unchanged && detail.point
                ? `Ubicado · ${SOURCE_LABEL[detail.point.source]}`
                : "Revisa el pin; puedes arrastrarlo"
              : "Toca el mapa para poner el punto"}
          </span>
          <button type="button" className="rt-button is-primary" disabled={!draft || busy || unchanged} onClick={onSave}>
            Guardar punto
          </button>
        </footer>
      ) : null}
    </>
  );
}
