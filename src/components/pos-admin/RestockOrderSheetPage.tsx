"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Switch,
  Tab,
  Tabs,
  TextField,
} from "@mui/material";
import { ArrowLeft, Download, RotateCcw, Save, ShieldAlert, Truck } from "lucide-react";
import { RestockSteps, type RestockStep } from "./RestockSteps";
import { toast } from "sonner";
import type { FactoryForm, FactoryFormRow } from "@glamouroso/shared";
import { BRANCH_TYPES, RESTOCK_ORDER_STATUS, RESTOCK_ORIGIN } from "@glamouroso/shared/constants";
import { config } from "@/config";
import { httpClient, getApiErrorMessage } from "@/services/http-client";
import { usePermissions } from "@/lib/permissions";
import { formatMoney, formatQuantity } from "@/lib/format-money";
import { exportFactoryFormPdf, RESTOCK_ORDER_FORM_OPTIONS } from "@/lib/export-factory-form";
import type { RestockOrder, RestockOrderItem } from "@/types";
import {
  FactoryFormSheet,
  allRows,
  filledCount,
  round2,
  sheetPages,
  targetLabel,
  targetTotals,
  unitOf,
  type SheetValues,
} from "./FactoryFormSheet";
import {
  capturedRows,
  capturedTotals,
  chargeQuantityInputs,
  formWithValues,
  initialValues,
  sheetCharges,
} from "./factory-form-values";
import {
  RESTOCK_ORIGIN_LABELS,
  restockStatusColor,
  restockStatusLabel,
  formatDateTime,
  isAwaitingFactoryArrival,
  restockSentDetail,
  unitLabel,
  RESTOCK_FOLIO_COLOR,
  restockFolio,
} from "./pos-labels";
import { usePosLinks } from "./pos-links";
import { RestockOrderDetail } from "./RestockOrderCard";
import { RestockOrderActions } from "./RestockOrderActions";
import { markFormPrinted } from "./useFactoryFormDownload";
import { useRestockFlowV2 } from "./useRestockFlowV2";

function itemKey(item: RestockOrderItem): string {
  return item.lineId ? `line:${item.lineId}` : `product:${item.productId}`;
}

/**
 * Una línea o producto cambiado contra cómo estaba el pedido. Si el formato lo
 * reparte en varios renglones, se compara la suma: es una sola partida.
 */
interface Change {
  key: string;
  /** Primer renglón: empaque, etiqueta y línea/producto. */
  row: FactoryFormRow;
  label: string;
  before: number;
  after: number;
  item: RestockOrderItem | null;
}

/** En qué paso de los 3 va un pedido según su estado. */
function sheetStep(status: string): RestockStep {
  if (status === RESTOCK_ORDER_STATUS.RECEIVED) return "received";
  if (status === RESTOCK_ORDER_STATUS.PENDING) return "review";
  return "transit";
}

/**
 * La hoja del formato de un pedido de surtido: cómo quedó (lo que se envía, o
 * lo pedido si nadie lo ha tocado) y, con `?modo=editar`, la misma captura que
 * la entrada de surtido para corregir lo que sale de fábrica. Antes de enviar
 * solo cambia el pedido; ya enviado, la diferencia entra o sale del inventario
 * de la sucursal. El total del pedido se recalcula con lo que se envía.
 */
export function RestockOrderSheetPage() {
  const flowV2 = useRestockFlowV2();
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const router = useRouter();
  const searchParams = useSearchParams();
  const editing = searchParams.get("modo") === "editar";
  const { can } = usePermissions();
  const links = usePosLinks();
  // La caja de una sucursal que hace su pedido (`/pos/pedido`) ve los suyos, con montos.
  const canView = can("posRestock", "view") || Boolean(links.cashierRestock);
  // El supervisor de caja ve el pedido con montos, igual que el administrador.
  const canSeeCosts = can("productCosts", "view") || can("posSupervisor", "view") || Boolean(links.cashierRestock);

  const [order, setOrder] = useState<RestockOrder | null>(null);
  const [form, setForm] = useState<FactoryForm | null>(null);
  const [values, setValues] = useState<SheetValues>({});
  const [baseline, setBaseline] = useState<SheetValues>({});
  const [page, setPage] = useState(1);
  const [onlyFilled, setOnlyFilled] = useState(!editing);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  /** Fuera de edición: la hoja del formato o las partidas (pedido contra enviado, devoluciones). */
  // Resumen (lo pedido contra lo que llegó) primero; la hoja del formato en su pestaña.
  const [view, setView] = useState<"formato" | "partidas">("partidas");
  const [saving, setSaving] = useState(false);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [dispatchNote, setDispatchNote] = useState("");

  const load = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    try {
      const [orderData, formData] = await Promise.all([
        httpClient.get<RestockOrder>(`/pos/restock/orders/${orderId}`),
        httpClient.get<FactoryForm>(`/pos/restock/orders/${orderId}/form`),
      ]);
      const initial = initialValues(formData);
      setOrder(orderData);
      setForm(formData);
      setValues(initial);
      setBaseline(initial);
      // Abrir en la primera hoja que trae cantidades: un pedido de fibras abría
      // en la Hoja 1 (líquidos) diciendo "Esta hoja no trae cantidades".
      const firstFilled = sheetPages(formData).find((p) => filledCount(p, initial) > 0);
      if (firstFilled) setPage(firstFilled.page);
      setReasons({});
      setDispatchNote(orderData.dispatchNotes ?? "");
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo cargar el pedido"));
    } finally {
      setLoading(false);
    }
  }, [canView, orderId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setOnlyFilled(!editing);
  }, [editing]);

  const isFranchise = order?.origin === RESTOCK_ORIGIN.FRANCHISE || order?.branch?.type === BRANCH_TYPES.FRANCHISE;
  const isCancelled = order?.status === RESTOCK_ORDER_STATUS.CANCELLED;
  const alreadySent =
    order?.status === RESTOCK_ORDER_STATUS.SENT || order?.status === RESTOCK_ORDER_STATUS.RECEIVED;
  const isOpen = Boolean(order) && !alreadySent && !isCancelled;
  // Fábrica lo envió desde su app y falta confirmar la llegada: su inventario todavía no sube.
  const awaitingArrival = order ? isAwaitingFactoryArrival(order) : false;
  // Ya subió al inventario: corregir mueve la diferencia por kardex.
  const stockLoaded = alreadySent && !awaitingArrival;
  const canDispatch =
    can("posRestock", "update") && can("posInventory", "update") && !isFranchise && !isCancelled;
  const canEdit = editing && canDispatch;

  const rows = useMemo(() => (form ? allRows(form) : []), [form]);
  const pages = useMemo(() => (form ? sheetPages(form) : []), [form]);
  const captured = useMemo(() => capturedRows(rows, values), [rows, values]);
  const totals = useMemo(() => capturedTotals(captured), [captured]);
  // Los cargos que trae el pedido: publicidad, envío y los bidones/cajas a mano o devueltos.
  const charges = useMemo(
    () =>
      sheetCharges(
        captured,
        form?.charges,
        { publicity: form?.publicity?.amount ?? 0, shipping: form?.shipping?.amount ?? 0 },
        chargeQuantityInputs(form)
      ),
    [captured, form]
  );
  const estimatedTotal = round2(totals.amount + charges.total - charges.returned.amount);

  const itemsByKey = useMemo(() => {
    const map = new Map<string, RestockOrderItem>();
    for (const item of order?.items ?? []) if (!map.has(itemKey(item))) map.set(itemKey(item), item);
    return map;
  }, [order?.items]);

  const changes: Change[] = useMemo(() => {
    const before = targetTotals(rows, baseline);
    return [...targetTotals(rows, values).values()]
      .filter((total) => total.packs !== (before.get(total.key)?.packs ?? 0))
      .map((total) => ({
        key: total.key,
        row: total.rows[0]!,
        label: targetLabel(total),
        before: before.get(total.key)?.packs ?? 0,
        after: total.packs,
        item: itemsByKey.get(total.key) ?? null,
      }));
  }, [rows, values, baseline, itemsByKey]);

  // Con cambios sin guardar, salir de la pestaña pide confirmación.
  useEffect(() => {
    if (!changes.length || saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes.length, saving]);

  async function save(thenSend: boolean) {
    if (!order) return;
    setSaving(true);
    try {
      if (changes.length) {
        await httpClient.put<RestockOrder>(`/pos/restock/orders/${order.id}/dispatch`, {
          items: changes.map(({ key, row, after, item }) => ({
            ...(item
              ? { itemId: item.id }
              : row.lineId
                ? { lineId: row.lineId }
                : { productId: row.productId }),
            dispatchedQty: after,
            ...(reasons[key]?.trim() ? { notes: reasons[key]!.trim() } : {}),
          })),
          notes: dispatchNote.trim() || null,
        });
      }
      if (thenSend) {
        await httpClient.post(`/pos/restock/orders/${order.id}/send`, {});
        toast.success(`Pedido enviado a ${order.branch?.name ?? "la sucursal"}: subió al inventario`);
      } else {
        toast.success(
          stockLoaded ? "Envío corregido y el inventario de la sucursal ajustado" : "Envío actualizado"
        );
      }
      setConfirmOpen(false);
      router.replace(links.orderSheet(order.id));
      await load();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo guardar el envío"));
    } finally {
      setSaving(false);
    }
  }

  async function exportPdf() {
    if (!form) return;
    setExporting(true);
    try {
      await exportFactoryFormPdf(formWithValues(form, values, charges, canSeeCosts), RESTOCK_ORDER_FORM_OPTIONS);
      if (order) {
        // Impreso: desde ahora el pedido ya no se puede cancelar.
        await markFormPrinted(`/pos/restock/orders/${order.id}/form-printed`);
        // Solo el pedido: recargar todo borraría lo que se esté capturando en la hoja.
        setOrder(await httpClient.get<RestockOrder>(`/pos/restock/orders/${order.id}`));
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo generar el PDF"));
    } finally {
      setExporting(false);
    }
  }

  function leave() {
    if (changes.length && !window.confirm("Hay cambios sin guardar. ¿Salir sin guardarlos?")) return;
    if (window.history.length > 1) router.back();
    else router.push(links.inbox);
  }

  if (!canView) {
    return (
      <div className="page-stack">
        <div className="panel p-5 flex items-center gap-3">
          <ShieldAlert size={20} style={{ color: "var(--glam-blue)" }} />
          <div>
            <h2 style={{ margin: 0 }}>Sin acceso</h2>
            <p className="page-kicker" style={{ margin: 0 }}>
              La hoja del pedido necesita el permiso de Faltantes y surtido del punto de venta.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const shownTotal = changes.length ? estimatedTotal : (order?.total ?? form?.grandTotal ?? null);

  return (
    <div className="page-stack msf-page">
      <div className="toolbar">
        <div>
          <button
            type="button"
            onClick={leave}
            className="mb-2 inline-flex items-center gap-1 text-sm text-[var(--muted)] hover:text-[var(--glam-navy)]"
          >
            <ArrowLeft size={16} />
            {links.backLabel ?? "Volver a los pedidos"}
          </button>
          {order && !isFranchise && order.status !== RESTOCK_ORDER_STATUS.CANCELLED ? (
            <div style={{ margin: "4px 0 8px" }}>
              <RestockSteps current={sheetStep(order.status)} compact />
            </div>
          ) : null}
          <h1 className="page-title" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Truck size={22} style={{ color: "var(--glam-blue)", flex: "0 0 auto" }} />
            <span>
              {canEdit
                ? config.factoryModuleEnabled || awaitingArrival
                  ? "Corregir envío"
                  : "Corregir lo recibido"
                : "Pedido a fábrica"}
              {order?.branch ? ` · ${order.branch.code} · ${order.branch.name}` : ""}
            </span>
            {restockFolio(order?.folio) ? (
              <span style={{ color: RESTOCK_FOLIO_COLOR, fontWeight: 800, whiteSpace: "nowrap" }}>
                Folio {restockFolio(order?.folio)}
              </span>
            ) : null}
          </h1>
          {order ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <Chip
                size="small"
                label={restockStatusLabel(order.status, flowV2)}
                color={restockStatusColor(order.status, flowV2)}
              />
              <Chip size="small" variant="outlined" label={RESTOCK_ORIGIN_LABELS[order.origin] ?? order.origin} />
              <span className="page-kicker" style={{ margin: 0 }}>
                Pedido {formatDateTime(order.createdAt)}
                {/* Con fábrica apagada, al recibir se anota la misma hora como salida: no se repite. */}
                {order.status === RESTOCK_ORDER_STATUS.SENT && order.sentAt
                  ? ` · enviado por fábrica ${restockSentDetail(order)}`
                  : order.sentAt && (config.factoryModuleEnabled || !order.receivedAt)
                    ? ` · ${config.factoryModuleEnabled ? "enviado" : "salió"} ${formatDateTime(order.sentAt)}`
                    : ""}
                {order.receivedAt ? ` · recibido ${formatDateTime(order.receivedAt)}` : ""}
              </span>
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {shownTotal != null && !isFranchise && !form?.amountsHidden ? (
            <div style={{ textAlign: "right", marginRight: 8 }}>
              <div className="page-kicker" style={{ margin: 0 }}>
                {changes.length ? "Total estimado con los cambios" : "Total del pedido"}
              </div>
              <strong style={{ fontSize: 22 }}>{formatMoney(shownTotal)}</strong>
              {changes.length && order?.total != null ? (
                <div className="page-kicker" style={{ margin: 0 }}>
                  antes {formatMoney(order.total)}
                </div>
              ) : null}
            </div>
          ) : null}
          <Button
            variant="outlined"
            startIcon={<Download size={16} />}
            onClick={() => void exportPdf()}
            disabled={!form || exporting}
          >
            {exporting ? "Generando…" : "Descargar PDF"}
          </Button>
          {!editing && order ? (
            <RestockOrderActions
              order={order}
              canUpdate={can("posRestock", "update")}
              canDispatch={canDispatch}
              onChanged={() => void load()}
              inSheet
              size="medium"
            />
          ) : null}
        </div>
      </div>

      {order ? (
        canEdit ? (
          <Alert severity={stockLoaded ? "warning" : "info"}>
            {awaitingArrival
              ? "Fábrica ya lo envió y la llegada no se ha confirmado: corregir aquí solo cambia lo que viene en camino. El inventario sube al confirmar la llegada."
              : stockLoaded
              ? `Este pedido ya se ${config.factoryModuleEnabled ? "envió" : "recibió"}: al guardar, lo que bajes sale del inventario de la sucursal y lo que subas o agregues entra.`
              : config.factoryModuleEnabled
                ? "Todavía no se envía: corrige lo que de verdad sale de fábrica (lo que no hay, déjalo vacío). El inventario sube cuando lo marques como enviado."
                : "Todavía no llega: corrige lo que de verdad va a salir de fábrica (lo que no hay, déjalo vacío). El inventario sube al recibirlo."}{" "}
            Se captura en empaques, como en el papel: <strong>2</strong> en un bidón son 40 L. Enter baja al siguiente
            renglón.
          </Alert>
        ) : (
          <p className="page-kicker" style={{ margin: 0 }}>
            {awaitingArrival
              ? canDispatch
                ? "Lo que mandó fábrica (con su motivo si mandó menos). Cuando llegue, \"Confirmar llegada\" abre la hoja precargada con esto para capturar lo que de verdad llegó; ahí sube al inventario."
                : "Lo que mandó fábrica (con su motivo si mandó menos). Cuando llegue, la oficina confirma la llegada en el panel."
              : alreadySent
              ? config.factoryModuleEnabled
                ? "Cómo salió de fábrica: lo que se envió a la sucursal."
                : "Lo que llegó a la sucursal."
              : isCancelled
                ? "Pedido cancelado: así estaba cuando se canceló."
                : config.factoryModuleEnabled
                  ? "Cómo va el pedido: lo que se va a enviar (lo pedido, o lo que ya se corrigió)."
                  : canDispatch
                    ? "Lo que se pidió. Cuando llegue, \"Recibir\" abre la hoja precargada para capturar lo que de verdad llegó."
                    : "Lo que se pidió. Cuando llegue, la oficina lo recibe en el panel."}
            {order.dispatchNotes
              ? ` ${config.factoryModuleEnabled || awaitingArrival ? "Nota de fábrica" : "Nota de la llegada"}: ${order.dispatchNotes}`
              : ""}
          </p>
        )
      ) : null}

      {editing && !canDispatch && order ? (
        <Alert severity="warning">
          {isCancelled
            ? "Un pedido cancelado no se edita."
            : isFranchise
              ? "Los pedidos de franquicia no se editan aquí."
              : "Editar el envío pide los permisos de Faltantes y surtido y de Inventario (editar)."}
        </Alert>
      ) : null}

      {loading && !form ? <p className="page-kicker">Cargando hoja...</p> : null}

      {!canEdit && order ? (
        <Tabs value={view} onChange={(_e, value) => setView(value)} sx={{ borderBottom: "1px solid var(--border)" }}>
          <Tab
            value="partidas"
            label={
              order.returns?.length
                ? `Resumen · ${order.items?.length ?? 0} · con devolución`
                : `Resumen · ${order.items?.length ?? 0}`
            }
          />
          <Tab value="formato" label="Formato" />
        </Tabs>
      ) : null}

      {view === "partidas" && !canEdit && order ? (
        <section className="panel p-5">
          <RestockOrderDetail order={order} />
        </section>
      ) : (
        <>
          {form ? (
            <FormControlLabel
              control={<Switch checked={onlyFilled} onChange={(event) => setOnlyFilled(event.target.checked)} />}
              label="Solo renglones con cantidad"
              sx={{ m: 0 }}
            />
          ) : null}

          <FactoryFormSheet
            pages={pages}
            page={page}
            onPageChange={setPage}
            values={values}
            baseline={baseline}
            onChange={(key, value) => setValues((prev) => ({ ...prev, [key]: value }))}
            disabled={!canEdit || saving}
            readOnly={!canEdit}
            onlyFilled={onlyFilled}
            qtyHeader="Cant"
            inputLabel="Cantidad de"
          />
        </>
      )}

      {form && (canEdit || view === "formato") ? (
        <div className={`msf-savebar${canEdit && changes.length ? " msf-savebar--active" : ""}`}>
          <span>
            {captured.length} {captured.length === 1 ? "renglón" : "renglones"} · {formatQuantity(totals.liters)} L ·{" "}
            {formatQuantity(totals.pieces)} pz
            {canEdit && changes.length
              ? ` · ${changes.length} cambiado${changes.length === 1 ? "" : "s"}`
              : ""}
          </span>
          {canEdit ? (
            <div style={{ display: "flex", gap: 8 }}>
              <Button
                color="inherit"
                startIcon={<RotateCcw size={15} />}
                disabled={!changes.length || saving}
                onClick={() => setValues(baseline)}
              >
                Volver a como estaba
              </Button>
              <Button color="inherit" onClick={leave} disabled={saving}>
                Cancelar
              </Button>
              <Button
                variant="contained"
                startIcon={<Save size={15} />}
                disabled={!changes.length || saving}
                onClick={() => setConfirmOpen(true)}
              >
                Guardar cambios
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <Dialog open={confirmOpen} onClose={() => (saving ? null : setConfirmOpen(false))} fullWidth maxWidth="md">
        <DialogTitle>{alreadySent ? "Corregir lo que se envió" : "Guardar lo que se envía"}</DialogTitle>
        <DialogContent dividers>
          <p className="page-kicker" style={{ marginTop: 0 }}>
            {awaitingArrival
              ? "Fábrica ya lo envió y la llegada no se ha confirmado: el inventario no se mueve hasta confirmarla."
              : stockLoaded
              ? `El pedido ya se envió: la diferencia entra o sale del inventario de ${order?.branch?.name ?? "la sucursal"}.`
              : "Todavía no se envía: el inventario no se mueve hasta marcarlo como enviado."}
          </p>
          <div className="table-container-premium" style={{ maxHeight: 340, overflow: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th style={{ textAlign: "right" }}>Antes</th>
                  <th style={{ textAlign: "right" }}>Ahora</th>
                  {stockLoaded ? <th style={{ textAlign: "right" }}>Inventario</th> : null}
                  <th>Motivo</th>
                </tr>
              </thead>
              <tbody>
                {changes.map(({ key, row, label, before, after, item }) => {
                  const delta = round2((after - before) * Math.max(1, row.packSize));
                  const pack = (qty: number) =>
                    `${formatQuantity(qty)} ${unitLabel(qty, row.lineId ? "bidon" : "pieza", row.packLabel)}`;
                  return (
                    <tr key={key}>
                      <td>
                        {label}
                        {!item ? (
                          <div className="page-kicker" style={{ margin: 0 }}>
                            no venía en el pedido: se agrega
                          </div>
                        ) : null}
                      </td>
                      <td style={{ textAlign: "right" }}>{pack(before)}</td>
                      <td style={{ textAlign: "right", fontWeight: 700 }}>{pack(after)}</td>
                      {stockLoaded ? (
                        <td style={{ textAlign: "right", color: delta < 0 ? "#b91c1c" : "#15803d" }}>
                          {delta > 0 ? "+" : ""}
                          {formatQuantity(delta)} {unitOf(row)}
                        </td>
                      ) : null}
                      <td>
                        <TextField
                          size="small"
                          placeholder={after < before ? "No hay en fábrica" : "Motivo"}
                          value={reasons[key] ?? ""}
                          onChange={(event) =>
                            setReasons((prev) => ({ ...prev, [key]: event.target.value }))
                          }
                          inputProps={{ maxLength: 500, "aria-label": `Motivo de ${label}` }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!isFranchise && order?.total != null ? (
            <p style={{ marginBottom: 0 }}>
              Total del pedido: {formatMoney(order.total)} → <strong>{formatMoney(estimatedTotal)}</strong>{" "}
              <span className="page-kicker">(estimado; al guardar se recalcula con el formato)</span>
            </p>
          ) : null}
          <TextField
            label="Nota del envío (opcional)"
            value={dispatchNote}
            onChange={(event) => setDispatchNote(event.target.value)}
            fullWidth
            size="small"
            sx={{ mt: 2 }}
            inputProps={{ maxLength: 500 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)} disabled={saving}>
            Seguir editando
          </Button>
          {isOpen && config.factoryModuleEnabled ? (
            <Button variant="outlined" onClick={() => void save(true)} disabled={saving}>
              Guardar y marcar enviado
            </Button>
          ) : null}
          <Button variant="contained" onClick={() => void save(false)} disabled={saving}>
            {saving ? "Guardando…" : "Guardar cambios"}
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
