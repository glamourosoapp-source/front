"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  TextField,
} from "@mui/material";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { FOLIO_CONFIRMABLE_STATUSES, FOLIO_VIEWS, ORDER_PAYMENT_METHODS } from "@glamouroso/shared";
import type { FolioView } from "@glamouroso/shared";
import { FilterBar, FilterMeta, FilterSearch, FilterSegmented } from "@/components/pos-admin/FilterBar";
import { RangePicker } from "@/components/pos-admin/PeriodPicker";
import { shiftDateOnly } from "@/components/pos-admin/pos-labels";
import { useRealtime } from "@/components/realtime/RealtimeProvider";
import { ListPagination } from "@/components/ui/ListPagination";
import { businessTimeZone } from "@/lib/business-time";
import { usePermissions } from "@/lib/permissions";
import { httpClient, getApiErrorMessage } from "@/services/http-client";
import type { FolioList, FolioRow } from "@/types";
import { ConfirmDeliveryDialog } from "./ConfirmDeliveryDialog";
import { FoliosTable } from "./FoliosTable";

const VIEWS: Array<{ value: FolioView; label: string }> = [
  { value: FOLIO_VIEWS.PENDING, label: "Por confirmar" },
  { value: FOLIO_VIEWS.CONFIRMED, label: "Confirmados" },
  { value: FOLIO_VIEWS.CANCELLED, label: "Cancelados" },
  { value: FOLIO_VIEWS.ALL, label: "Todos" },
];

/** "lun 7 dic, 3:00 p.m.": el corte de arranque en la hora del negocio. */
function startLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("es-MX", {
    timeZone: businessTimeZone(),
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Las entregas agendadas van hacia adelante: el filtro por fecha de entrega deja elegir hasta aquí. */
const DELIVERY_FILTER_DAYS_AHEAD = 30;

/** A qué fecha aplica el rango de la barra. */
type DateField = "order" | "delivery";

/** Tope de la exportación: 200 por petición, hasta 5,000 folios. */
const EXPORT_PAGE = 200;
const EXPORT_MAX_PAGES = 25;

const EMPTY_TEXT: Record<FolioView, string> = {
  [FOLIO_VIEWS.PENDING]: "No hay entregas por confirmar con este filtro.",
  [FOLIO_VIEWS.CONFIRMED]: "No hay entregas confirmadas con este filtro.",
  [FOLIO_VIEWS.CANCELLED]: "No hay pedidos cancelados con este filtro.",
  [FOLIO_VIEWS.ALL]: "No hay folios con este filtro.",
};

/**
 * Operación → Folios: el doble check de lo que salió a repartir, que antes se
 * llevaba en la hoja "FOLIOS DE RUTAS". Un pedido entra aquí cuando se imprime
 * su nota (ahí recibe folio) y sale de "Por confirmar" cuando alguien confirma
 * que se entregó, con el día real y cómo se pagó.
 */
export function FoliosPage() {
  const { can, isAdmin } = usePermissions();
  const canView = can("orderFolios", "view");
  const canUpdate = can("orderFolios", "update");
  // Cancelar desde Folios es su propio permiso (los administradores lo tienen siempre).
  const canCancel = can("orderFolios", "delete");
  const { subscribe } = useRealtime();

  const [view, setView] = useState<FolioView>(FOLIO_VIEWS.PENDING);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [seller, setSeller] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [dateField, setDateField] = useState<DateField>("order");
  const [range, setRange] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(50);

  const [data, setData] = useState<FolioList | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [confirming, setConfirming] = useState<FolioRow | null>(null);
  const [undoing, setUndoing] = useState<FolioRow | null>(null);
  const [undoSaving, setUndoSaving] = useState(false);
  const [cancelling, setCancelling] = useState<FolioRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSaving, setCancelSaving] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const tableTop = useRef<HTMLDivElement | null>(null);

  // El buscador filtra al dejar de teclear, no en cada letra.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const filters = useMemo(
    () => ({
      view,
      ...(search ? { search } : {}),
      ...(seller ? { createdBy: seller } : {}),
      ...(paymentStatus ? { paymentStatus } : {}),
      ...(paymentMethod ? { paymentMethod } : {}),
      ...(range.from ? { [dateField === "order" ? "dateFrom" : "deliveryFrom"]: range.from } : {}),
      ...(range.to ? { [dateField === "order" ? "dateTo" : "deliveryTo"]: range.to } : {}),
    }),
    [view, search, seller, paymentStatus, paymentMethod, dateField, range.from, range.to]
  );

  /** `silent`: recarga por un aviso en vivo o tras confirmar, sin tapar la tabla. */
  const load = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!canView) return;
      if (!options.silent) setLoading(true);
      try {
        const result = await httpClient.get<FolioList>("/orders/folios", { ...filters, page, limit });
        setData(result);
        // Se confirmó lo último de la página: a la última que exista.
        const lastPage = Math.max(1, result.totalPages);
        if (page > lastPage) setPage(lastPage);
      } catch (error) {
        toast.error(getApiErrorMessage(error, "No se pudieron cargar los folios"));
      } finally {
        setLoading(false);
      }
    },
    [canView, filters, page, limit]
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Una nota que se imprime o un pedido que cambia en otra pantalla mueve la lista.
  useEffect(() => {
    return subscribe((event) => {
      if (event.type === "orders_changed") void load({ silent: true });
    });
  }, [subscribe, load]);

  const rows = data?.items ?? [];
  const started = data ? data.startAt != null : true;

  /** El siguiente renglón sin confirmar de la página, para "Confirmar y siguiente". */
  const nextPending = useCallback(
    (after: FolioRow): FolioRow | null => {
      const index = rows.findIndex((item) => item.id === after.id);
      return rows.slice(index + 1).find((item) => !item.deliveryConfirmedAt && canConfirmRow(item)) ?? null;
    },
    [rows]
  );

  async function undo() {
    if (!undoing) return;
    setUndoSaving(true);
    try {
      await httpClient.post(`/orders/${undoing.id}/unconfirm-delivery`);
      toast.success(`El folio ${undoing.routeFolio} volvió a Por confirmar`);
      setUndoing(null);
      void load({ silent: true });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo deshacer la confirmación"));
    } finally {
      setUndoSaving(false);
    }
  }

  async function cancelOrder() {
    if (!cancelling || cancelReason.trim().length < 3) return;
    setCancelSaving(true);
    try {
      await httpClient.post(`/orders/${cancelling.id}/cancel-folio`, { reason: cancelReason.trim() });
      toast.success(`Pedido del folio ${cancelling.routeFolio} cancelado`);
      setCancelling(null);
      void load({ silent: true });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo cancelar el pedido"));
    } finally {
      setCancelSaving(false);
    }
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const all: FolioRow[] = [];
      for (let current = 1; current <= EXPORT_MAX_PAGES; current += 1) {
        const chunk = await httpClient.get<FolioList>("/orders/folios", { ...filters, page: current, limit: EXPORT_PAGE });
        all.push(...chunk.items);
        if (current >= chunk.totalPages) break;
      }
      if (!all.length) {
        toast.info("No hay folios que exportar con este filtro");
        return;
      }
      const { exportFoliosToXlsx } = await import("@/lib/export-folios");
      await exportFoliosToXlsx(all, VIEWS.find((item) => item.value === view)?.label ?? "Folios");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo exportar a Excel"));
    } finally {
      setExporting(false);
    }
  }

  if (!canView) {
    return (
      <div className="page-stack">
        <h1 className="page-title">Folios</h1>
        <p className="page-kicker">Tu perfil no tiene acceso a los folios de entrega.</p>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <div className="toolbar">
        <div>
          <h1 className="page-title">Folios</h1>
          <p className="page-kicker">
            Lo que salió a repartir, con su folio. Confirma cada entrega con el día en que se entregó y cómo se
            pagó; un pedido entra aquí cuando se imprime su nota.
            {data?.startsAt ? ` Llevan folio los pedidos levantados desde el ${startLabel(data.startsAt)}.` : ""}
            {data?.lastFolio != null ? ` Último folio: ${data.lastFolio}.` : ""}
          </p>
        </div>
        <div className="folios-toolbar-actions">
          {isAdmin && canUpdate && data && started ? (
            <Button size="small" onClick={() => setStartOpen(true)}>
              Numeración
            </Button>
          ) : null}
          <Button
            variant="outlined"
            startIcon={<Download size={16} />}
            onClick={() => void exportExcel()}
            disabled={exporting || !data?.total}
          >
            {exporting ? "Exportando…" : "Excel"}
          </Button>
        </div>
      </div>

      {data && !started ? (
        <section className="card folios-start">
          <h2>Folios todavía no está prendido</h2>
          <p>
            Mientras no se indique el número del primer folio, imprimir notas no asigna folios y esta pantalla queda
            vacía. Al prenderlo, cada nota que se imprima por primera vez recibe el siguiente número, empezando por
            el que captures aquí (el que sigue en la hoja de FOLIOS DE RUTAS).
          </p>
          {isAdmin && canUpdate ? (
            <Button variant="contained" onClick={() => setStartOpen(true)}>
              Indicar el primer folio
            </Button>
          ) : (
            <p className="folios-start-note">Pídele a un administrador que lo prenda.</p>
          )}
        </section>
      ) : null}

      <FilterBar>
        <FilterSegmented
          label="Vista"
          options={VIEWS}
          value={view}
          onChange={(next) => {
            setView(next);
            setPage(1);
          }}
        />
        <FilterSearch
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Buscar por folio, número de pedido o cliente"
        />
        <FilterMeta>
          <strong>{(data?.counts.pending ?? 0).toLocaleString("es-MX")}</strong> por confirmar
          {data?.counts.overdue ? (
            <span className="folios-overdue-count">
              · <strong>{data.counts.overdue.toLocaleString("es-MX")}</strong>{" "}
              {data.counts.overdue === 1 ? "atrasado" : "atrasados"}
            </span>
          ) : null}
        </FilterMeta>
      </FilterBar>

      <FilterBar>
        <TextField
          select
          size="small"
          label="Asesor"
          value={seller}
          onChange={(event) => {
            setSeller(event.target.value);
            setPage(1);
          }}
          InputLabelProps={{ shrink: true }}
          SelectProps={{ displayEmpty: true }}
          sx={{ minWidth: 190 }}
        >
          <MenuItem value="">Todos</MenuItem>
          {(data?.sellers ?? []).map((item) => (
            <MenuItem key={item.id} value={item.id}>
              {item.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Pago"
          value={paymentStatus}
          onChange={(event) => {
            setPaymentStatus(event.target.value);
            setPage(1);
          }}
          InputLabelProps={{ shrink: true }}
          SelectProps={{ displayEmpty: true }}
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="">Todos</MenuItem>
          <MenuItem value="paid">Pagado</MenuItem>
          <MenuItem value="unpaid">Sin pagar</MenuItem>
          <MenuItem value="partial">Parcial</MenuItem>
        </TextField>
        <TextField
          select
          size="small"
          label="Forma de pago"
          value={paymentMethod}
          onChange={(event) => {
            setPaymentMethod(event.target.value);
            setPage(1);
          }}
          InputLabelProps={{ shrink: true }}
          SelectProps={{ displayEmpty: true }}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">Todas</MenuItem>
          {ORDER_PAYMENT_METHODS.map((method) => (
            <MenuItem key={method.value} value={method.value}>
              {method.label}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Fecha de"
          value={dateField}
          onChange={(event) => {
            setDateField(event.target.value as DateField);
            setPage(1);
          }}
          sx={{ minWidth: 130 }}
        >
          <MenuItem value="order">Pedido</MenuItem>
          <MenuItem value="delivery">Entrega</MenuItem>
        </TextField>
        <RangePicker
          label={dateField === "order" ? "Fecha del pedido" : "Fecha de entrega"}
          from={range.from}
          to={range.to}
          today={data?.today || undefined}
          max={dateField === "delivery" && data?.today ? shiftDateOnly(data.today, DELIVERY_FILTER_DAYS_AHEAD) : undefined}
          onChange={(next) => {
            setRange(next);
            setPage(1);
          }}
        />
        <FilterMeta>
          <strong>{(data?.total ?? 0).toLocaleString("es-MX")}</strong> {data?.total === 1 ? "folio" : "folios"}
        </FilterMeta>
      </FilterBar>

      <div ref={tableTop} style={{ scrollMarginTop: 96 }} />
      <FoliosTable
        rows={rows}
        today={data?.today ?? ""}
        loading={loading}
        canUpdate={canUpdate}
        canEditConfirmed={isAdmin}
        canCancel={canCancel}
        onConfirm={setConfirming}
        onUndo={setUndoing}
        onCancel={(row) => {
          setCancelReason("");
          setCancelling(row);
        }}
        emptyText={
          started
            ? EMPTY_TEXT[view]
            : "Aquí aparecerán los pedidos conforme se impriman sus notas, una vez prendido Folios."
        }
      />
      <ListPagination
        page={page}
        totalPages={Math.max(1, data?.totalPages ?? 1)}
        total={data?.total ?? 0}
        limit={limit}
        onPageChange={(next) => {
          setPage(next);
          tableTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
        onLimitChange={(next) => {
          setLimit(next);
          setPage(1);
        }}
      />

      <ConfirmDeliveryDialog
        row={confirming}
        today={data?.today ?? ""}
        hasNext={Boolean(confirming && nextPending(confirming))}
        canAdjustTotal={isAdmin}
        onClose={() => setConfirming(null)}
        onConfirmed={(row, { next }) => {
          setConfirming(next ? nextPending(row) : null);
          void load({ silent: true });
        }}
      />

      <Dialog open={Boolean(undoing)} onClose={undoSaving ? undefined : () => setUndoing(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Deshacer la confirmación</DialogTitle>
        <DialogContent>
          <DialogContentText>
            El folio {undoing?.routeFolio} regresa a Por confirmar: el pedido vuelve a estado Nuevo y se borran la
            fecha de entrega y la nota capturadas. El pago se queda como está.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUndoing(null)} disabled={undoSaving}>
            Cancelar
          </Button>
          <Button variant="contained" color="error" onClick={() => void undo()} disabled={undoSaving}>
            Deshacer
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(cancelling)}
        onClose={cancelSaving ? undefined : () => setCancelling(null)}
        maxWidth="xs"
        fullWidth
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void cancelOrder();
          }}
        >
          <DialogTitle>Cancelar el pedido · Folio {cancelling?.routeFolio}</DialogTitle>
          <DialogContent>
            <DialogContentText sx={{ mb: 2 }}>
              {cancelling?.orderNumber} de {cancelling?.customer?.name ?? "—"}. El pedido queda Cancelado y pasa a
              la pestaña Cancelados; el folio no se reutiliza.
              {cancelling?.posSaleId ? " Es venta a domicilio de sucursal: también se anula su ticket de caja." : ""}
            </DialogContentText>
            <TextField
              label="Motivo (obligatorio)"
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="Ej. el cliente ya no lo quiso, se devolvió completo…"
              autoFocus
              required
              multiline
              minRows={2}
              fullWidth
              inputProps={{ maxLength: 500 }}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCancelling(null)} disabled={cancelSaving}>
              Volver
            </Button>
            <Button
              type="submit"
              variant="contained"
              color="error"
              disabled={cancelSaving || cancelReason.trim().length < 3}
            >
              Cancelar pedido
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      <FolioStartDialog
        open={startOpen}
        startAt={data?.startAt ?? null}
        lastFolio={data?.lastFolio ?? null}
        onClose={() => setStartOpen(false)}
        onSaved={() => {
          setStartOpen(false);
          void load({ silent: true });
        }}
      />
    </div>
  );
}

/** Cancelados y eliminados conservan su folio pero no se confirman. */
function canConfirmRow(row: FolioRow): boolean {
  return FOLIO_CONFIRMABLE_STATUSES.includes(row.status);
}

/**
 * Número con el que arranca (o sigue) la numeración. Solo administradores. El
 * servidor rechaza un número que no sea mayor al último folio ya usado, así que
 * después del arranque solo sirve para saltar hacia adelante.
 */
function FolioStartDialog({
  open,
  startAt,
  lastFolio,
  onClose,
  onSaved,
}: {
  open: boolean;
  startAt: number | null;
  lastFolio: number | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) setValue("");
  }, [open]);

  const number = Number(value);
  const valid = /^\d{1,10}$/.test(value) && number >= 1 && number <= 2_000_000_000;
  const tooLow = valid && lastFolio != null && number <= lastFolio;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || tooLow) return;
    setSaving(true);
    try {
      await httpClient.put("/orders/folios/settings", { startAt: number });
      toast.success(`La siguiente nota que se imprima llevará el folio ${number}`);
      onSaved();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo guardar el número de folio"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      maxWidth="xs"
      fullWidth
      TransitionProps={{ onEntered: () => inputRef.current?.focus() }}
    >
      <form onSubmit={save}>
        <DialogTitle>{startAt == null ? "Número del primer folio" : "Numeración de folios"}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            {startAt == null
              ? "Captura el folio que sigue en la hoja de FOLIOS DE RUTAS. Desde ese momento, cada nota que se imprima por primera vez recibe el siguiente número; lo impreso antes no entra."
              : lastFolio != null
                ? `El último folio usado es el ${lastFolio}. Si la numeración debe saltar, captura el número que llevará la siguiente nota (mayor a ${lastFolio}).`
                : `La numeración arranca en ${startAt} y todavía no se imprime ninguna nota. Puedes corregir el número.`}
          </DialogContentText>
          <TextField
            label={startAt == null ? "Primer folio" : "Siguiente folio"}
            value={value}
            onChange={(event) => setValue(event.target.value.replace(/\D/g, ""))}
            inputRef={inputRef}
            InputLabelProps={{ shrink: true }}
            inputProps={{ inputMode: "numeric", maxLength: 10 }}
            error={tooLow}
            helperText={tooLow ? `Debe ser mayor al último folio usado (${lastFolio})` : " "}
            fullWidth
            autoFocus
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={saving || !valid || tooLow}>
            Guardar
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
