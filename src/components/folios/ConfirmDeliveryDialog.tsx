"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  MenuItem,
  TextField,
  Tooltip,
} from "@mui/material";
import { Minus, Plus, Undo2, X } from "lucide-react";
import {
  FOLIO_NOTE_MAX_LENGTH,
  ORDER_PAYMENT_METHODS,
  PAYMENT_STATUS,
  defaultDeliveredOn,
  defaultFolioPayment,
  folioComputedTotal,
  folioTotalIsAdjusted,
  folioTypedContainerExchange,
  isPaidOnDelivery,
  knownOrderPaymentMethod,
} from "@glamouroso/shared";
import type { FolioLines } from "@glamouroso/shared";
import { toast } from "sonner";
import { FilterSegmented } from "@/components/pos-admin/FilterBar";
import { DayPicker } from "@/components/pos-admin/PeriodPicker";
import { shiftDateOnly } from "@/components/pos-admin/pos-labels";
import { orderCreatorLabel, paymentMethodLabel, paymentStatusLabel } from "@/constants/orders";
import { businessTimeZone } from "@/lib/business-time";
import { formatDateOnly } from "@/lib/format-date-only";
import { formatMoney } from "@/lib/format-money";
import { httpClient, getApiErrorMessage } from "@/services/http-client";
import type { FolioRow } from "@/types";

type FolioPaymentStatus = "paid" | "unpaid" | "partial";

const PAYMENT_OPTIONS: Array<{ value: FolioPaymentStatus; label: string }> = [
  { value: PAYMENT_STATUS.PAID, label: "Pagado" },
  { value: PAYMENT_STATUS.UNPAID, label: "Sin pagar" },
  { value: PAYMENT_STATUS.PARTIAL, label: "Parcial" },
];

interface ConfirmDeliveryDialogProps {
  /** El folio que se confirma o se corrige; `null` = cerrado. */
  row: FolioRow | null;
  /** Hoy en la zona del negocio (lo manda el servidor con la lista). */
  today: string;
  /** Hay otro renglón por confirmar después de este en la página. */
  hasNext: boolean;
  onClose: () => void;
  /** `next`: el usuario pidió seguir con el siguiente renglón. */
  onConfirmed: (row: FolioRow, options: { next: boolean }) => void;
  /**
   * Escribir el importe a mano es de administradores; los demás solo rebajan
   * productos o bidones y el importe se calcula solo (el servidor lo exige igual).
   */
  canAdjustTotal: boolean;
}

/** Cantidad sin ceros de más ("3", "1.5"). */
function qty(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

const round2 = (value: number) => Math.round(value * 100) / 100;

function sentLabel(row: FolioRow): string {
  if (!row.printedAt) return "—";
  return new Date(row.printedAt).toLocaleString("es-MX", {
    timeZone: businessTimeZone(),
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * El doble check de un folio. Llega prellenado con lo que casi siempre pasó
 * (se entregó el día agendado y se pagó) para que solo se corrija lo que
 * cambió; Enter confirma. El mismo modal sirve para corregir uno ya confirmado:
 * entonces abre con lo que se capturó.
 *
 * La fecha se elige con el calendario del selector de periodo (`DayPicker`), no
 * con el del navegador: solo deja los días entre que salió el pedido y hoy.
 *
 * Productos: la lista de la nota, para quitar o bajar lo que el cliente
 * regresó; el importe se recalcula solo. El importe también se puede escribir a
 * mano (otro motivo: redondeo, descuento acordado…); entonces es un ajuste y la
 * nota pasa a ser obligatoria. Quitar productos no pide nota. Mover productos
 * o ajustar el importe deja el pago en Parcial; los bidones a cambio solos no.
 *
 * Bidones a cambio: los vacíos que entregó el cliente; cada uno descuenta el
 * costo del bidón del importe.
 *
 * Venta a domicilio de una sucursal: ya se cobró en la caja, así que el pago se
 * muestra bloqueado y no viaja; productos, bidones e importe sí se corrigen.
 */
export function ConfirmDeliveryDialog({
  row: incoming,
  today,
  hasNext,
  onClose,
  onConfirmed,
  canAdjustTotal,
}: ConfirmDeliveryDialogProps) {
  // Al cerrar, el modal conserva el último renglón mientras termina su animación.
  const [remembered, setRemembered] = useState<FolioRow | null>(incoming);
  useEffect(() => {
    if (incoming) setRemembered(incoming);
  }, [incoming]);
  const row = incoming ?? remembered;
  const [deliveredOn, setDeliveredOn] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<FolioPaymentStatus>(PAYMENT_STATUS.PAID);
  const [paymentMethod, setPaymentMethod] = useState<string>("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [lineData, setLineData] = useState<FolioLines | null>(null);
  const [linesError, setLinesError] = useState("");
  /** Lo que el cliente se quedó de cada producto, por id de partida. */
  const [delivered, setDelivered] = useState<Record<string, number>>({});
  /** Importe escrito a mano; null = el calculado. */
  const [typedTotal, setTypedTotal] = useState<string | null>(null);
  /** Bidones vacíos que el cliente entregó a cambio. */
  const [exchanged, setExchanged] = useState(0);
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  const rowId = row?.id ?? null;
  const correcting = Boolean(row?.deliveryConfirmedAt);
  /** Ya se cobró en la caja: el pago no se toca. Con "Efectivo al entregar" se confirma aquí. */
  const payOnDelivery = isPaidOnDelivery(row?.posSale?.paymentMethod);
  const fromPos = Boolean(row?.posSaleId) && !payOnDelivery;

  // Cada renglón abre con sus propios valores: los capturados si ya estaba
  // confirmado, los de omisión si no.
  useEffect(() => {
    if (!row) return;
    if (row.deliveryConfirmedAt) {
      setDeliveredOn(row.deliveredOn ?? defaultDeliveredOn(row.scheduledDeliveryDate, today, row.sentOn));
      setPaymentStatus(
        row.paymentStatus === PAYMENT_STATUS.PAID || row.paymentStatus === PAYMENT_STATUS.PARTIAL
          ? row.paymentStatus
          : PAYMENT_STATUS.UNPAID
      );
      setPaymentMethod(knownOrderPaymentMethod(row.paymentMethod) ?? "");
    } else {
      const payment = defaultFolioPayment(row);
      setDeliveredOn(defaultDeliveredOn(row.scheduledDeliveryDate, today, row.sentOn));
      setPaymentStatus(payment.paymentStatus as FolioPaymentStatus);
      setPaymentMethod(payment.paymentMethod);
    }
    setNote(row.deliveryNote ?? "");
    setLineData(null);
    setLinesError("");
    setDelivered({});
    setTypedTotal(null);
    setExchanged(0);
    let cancelled = false;
    httpClient
      .get<FolioLines>(`/orders/${row.id}/folio-lines`)
      .then((data) => {
        if (cancelled) return;
        setLineData(data);
        setDelivered(Object.fromEntries(data.lines.map((line) => [line.id, line.deliveredQuantity])));
        const baseExchanged = data.containersExchanged ?? 0;
        setExchanged(baseExchanged);
        if (data.adjustment) {
          // Un ajuste que es justo N bidones (capturado antes como cifra) abre ya
          // como N bidones a cambio en su contador, y con Pagado: así se guarda.
          const current = folioComputedTotal({
            lines: data.lines,
            deliveryFee: data.deliveryFee,
            discount: data.discount,
            containersBaseline: data.containersBaseline,
            containerUnitPrice: data.containerUnitPrice,
            containersExchanged: baseExchanged,
          });
          const asContainers = folioTypedContainerExchange({
            computedTotal: current.total,
            typed: data.total,
            containersCount: current.containersCount,
            containerUnitPrice: data.containerUnitPrice,
          });
          if (asContainers) {
            setExchanged(current.containersExchanged + asContainers);
            if (row.paymentStatus === PAYMENT_STATUS.PARTIAL) setPaymentStatus(PAYMENT_STATUS.PAID as FolioPaymentStatus);
          } else {
            // Un importe ya ajustado abre como escrito a mano, para que se vea y se pueda quitar.
            setTypedTotal(data.total.toFixed(2));
          }
        }
      })
      .catch((error) => {
        if (!cancelled) setLinesError(getApiErrorMessage(error, "No se pudieron cargar los productos"));
      });
    return () => {
      cancelled = true;
    };
    // Solo al cambiar de renglón: un refresco en vivo no debe pisar lo que se está capturando.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowId]);

  const charged = paymentStatus !== PAYMENT_STATUS.UNPAID;
  const dateError = !deliveredOn
    ? "Indica el día en que se entregó"
    : deliveredOn > today
      ? "La entrega no puede ser en una fecha futura"
      : row?.sentOn && deliveredOn < row.sentOn
        ? "No puede ser anterior al día en que salió"
        : "";
  const methodError = !fromPos && charged && !paymentMethod ? "Indica la forma de pago" : "";

  const lines = useMemo(
    () =>
      (lineData?.lines ?? []).map((line) => ({
        ...line,
        deliveredQuantity: delivered[line.id] ?? line.deliveredQuantity,
      })),
    [lineData, delivered]
  );
  const computed = useMemo(
    () =>
      lineData
        ? folioComputedTotal({
            lines,
            deliveryFee: lineData.deliveryFee,
            discount: lineData.discount,
            containersBaseline: lineData.containersBaseline,
            containerUnitPrice: lineData.containerUnitPrice,
            containersExchanged: exchanged,
          })
        : null,
    [lineData, lines, exchanged]
  );
  const linesChanged = Boolean(
    lineData?.lines.some((line) => Math.abs((delivered[line.id] ?? line.deliveredQuantity) - line.deliveredQuantity) > 0.0001)
  );
  const returnedSomething = lines.some((line) => Math.abs(line.deliveredQuantity - line.originalQuantity) > 0.0001);
  const typedValue = typedTotal === null || typedTotal.trim() === "" ? null : Number(typedTotal);
  // Bajar a mano justo N bidones = N bidones a cambio (el cliente entregó vacíos), no ajuste.
  const typedExchange =
    computed && lineData && typedTotal !== null
      ? folioTypedContainerExchange({
          computedTotal: computed.total,
          typed: typedValue,
          containersCount: computed.containersCount,
          containerUnitPrice: lineData.containerUnitPrice,
        })
      : 0;
  const adjusted = Boolean(
    computed && typedTotal !== null && !typedExchange && folioTotalIsAdjusted(computed.total, typedValue)
  );
  const finalTotal = computed
    ? (adjusted || typedExchange) && typedValue != null
      ? round2(typedValue)
      : computed.total
    : Number(row?.total ?? 0);
  const totalError =
    typedTotal !== null && (typedValue == null || !Number.isFinite(typedValue) || typedValue < 0)
      ? "Escribe un importe válido"
      : "";
  const allReturned = Boolean(lineData && lines.length && !lines.some((line) => line.deliveredQuantity > 0));
  const linesError2 = allReturned ? "Si el cliente regresó todo, cancela el pedido en lugar de confirmar la entrega." : "";
  const noteError = adjusted && !note.trim() ? "Escribe por qué cambió el importe" : "";
  const invalid = Boolean(dateError || methodError || totalError || noteError || linesError2 || (!lineData && !linesError));

  // Importe ajustado a mano o productos movidos (regresó o se entregó de más): no
  // se cobró lo de la nota, el pago pasa a Parcial (el servidor hace lo mismo).
  // Los bidones a cambio por sí solos no. Sin cambios se puede volver a elegir Pagado.
  const paymentLocked = (adjusted || returnedSomething) && !fromPos;
  useEffect(() => {
    if (paymentLocked && paymentStatus === PAYMENT_STATUS.PAID) setPaymentStatus(PAYMENT_STATUS.PARTIAL);
  }, [paymentLocked, paymentStatus]);
  const paymentOptions = useMemo(
    () =>
      PAYMENT_OPTIONS.map((option) =>
        option.value === PAYMENT_STATUS.PAID ? { ...option, disabled: paymentLocked } : option
      ),
    [paymentLocked]
  );

  /** Se puede regresar hasta 0 o entregar de más; sin tope arriba más que el sentido común. */
  function setLineQuantity(id: string, value: number) {
    setDelivered((current) => ({ ...current, [id]: Math.min(100_000, Math.max(0, round2(value))) }));
  }

  /** Atajos de la fecha: solo los días que caen entre que salió y hoy. */
  const shortcuts = useMemo(() => {
    if (!row || !today) return [];
    const min = row.sentOn ?? "";
    const allowed = (day: string) => day <= today && (!min || day >= min);
    const yesterday = shiftDateOnly(today, -1);
    const options: Array<{ value: string; label: string }> = [];
    const scheduled = row.scheduledDeliveryDate ?? "";
    if (scheduled && allowed(scheduled) && scheduled !== today && scheduled !== yesterday) {
      options.push({ value: scheduled, label: `Agendada · ${formatDateOnly(scheduled, { day: "numeric", month: "short" })}` });
    }
    if (allowed(yesterday)) options.push({ value: yesterday, label: "Ayer" });
    options.push({ value: today, label: "Hoy" });
    return options;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowId, today]);

  async function confirm(next: boolean) {
    if (!row || saving || invalid) return;
    setSaving(true);
    try {
      await httpClient.post(`/orders/${row.id}/confirm-delivery`, {
        deliveredOn,
        note: note.trim() || null,
        ...(fromPos ? {} : { paymentStatus, paymentMethod: charged ? paymentMethod : paymentMethod || null }),
        ...(lineData && computed
          ? {
              items: lines.map((line) => ({ id: line.id, quantity: line.deliveredQuantity })),
              containersExchanged: computed.containersExchanged + typedExchange,
              // Solo un importe escrito a mano viaja: si no, el servidor usa el calculado
              // (y conserva un ajuste que ya hubiera si no se tocó).
              // Un ajuste que ya traía y se quitó (o pasó a bidones a cambio) también manda el
              // calculado: sin importe el servidor conservaría el ajuste viejo.
              ...(typedTotal !== null && !typedExchange
                ? { total: adjusted && typedValue != null ? round2(typedValue) : computed!.total }
                : lineData.adjustment
                  ? { total: round2(computed.total - typedExchange * lineData.containerUnitPrice) }
                  : {}),
            }
          : {}),
      });
      toast.success(
        correcting ? `Folio ${row.routeFolio} corregido` : `Entrega del folio ${row.routeFolio} confirmada`
      );
      onConfirmed(row, { next });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo confirmar la entrega"));
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void confirm(false);
  }

  return (
    <Dialog
      open={Boolean(incoming)}
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth="md"
      // El foco trampa de MUI pasa por el papel del diálogo al abrir; al terminar
      // la transición se pone en Confirmar para que Enter confirme sin tocar el ratón.
      TransitionProps={{ onEntered: () => confirmRef.current?.focus() }}
    >
      {row ? (
        <form onSubmit={submit}>
          <DialogTitle>
            {correcting ? "Corregir entrega" : "Confirmar entrega"} · Folio {row.routeFolio}
          </DialogTitle>
          <DialogContent dividers>
            <dl className="folio-confirm-head">
              <div>
                <dt>Cliente</dt>
                <dd>{row.customer?.name ?? "—"}</dd>
              </div>
              <div>
                <dt>Asesor</dt>
                <dd>{orderCreatorLabel(row)}</dd>
              </div>
              <div>
                <dt>Importe de la nota</dt>
                <dd>{formatMoney(lineData?.originalTotal ?? row.deliveryOriginalTotal ?? row.total)}</dd>
              </div>
              <div>
                <dt>Pedido</dt>
                <dd>{row.orderNumber}</dd>
              </div>
              <div>
                <dt>Salió</dt>
                <dd>{sentLabel(row)}</dd>
              </div>
              <div>
                <dt>Entrega agendada</dt>
                <dd>{row.scheduledDeliveryDate ? formatDateOnly(row.scheduledDeliveryDate) : "Sin fecha"}</dd>
              </div>
            </dl>

            <div className="folio-confirm-fields">
              <div className="folio-confirm-field">
                <span className="folio-confirm-label">
                  Productos · suma o resta lo que cambió en la entrega
                </span>
                {linesError ? (
                  <Alert severity="warning">{linesError}. Puedes confirmar la entrega sin cambiar productos.</Alert>
                ) : !lineData ? (
                  <div className="folio-lines-loading">
                    <CircularProgress size={18} /> Cargando productos…
                  </div>
                ) : (
                  <table className="folio-lines">
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th className="is-num">Precio</th>
                        <th className="is-center">Entregado</th>
                        <th className="is-num">Importe</th>
                        <th aria-label="Quitar" />
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((line) => {
                        const removed = line.deliveredQuantity <= 0;
                        const returned = round2(line.originalQuantity - line.deliveredQuantity);
                        const extra = -returned;
                        return (
                          <tr
                            key={line.id}
                            className={removed ? "is-removed" : returned > 0 ? "is-partial" : extra > 0 ? "is-extra" : undefined}
                          >
                            <td>
                              <span className="folio-lines-name">{line.productName}</span>
                              {returned > 0 ? (
                                <small className="folio-lines-returned">
                                  {removed ? "Regresado" : `Regresó ${qty(returned)} de ${qty(line.originalQuantity)}`}
                                </small>
                              ) : extra > 0 ? (
                                <small className="folio-lines-extra">
                                  Entregó {qty(extra)} de más (salieron {qty(line.originalQuantity)})
                                </small>
                              ) : null}
                            </td>
                            <td className="is-num">{formatMoney(line.unitPrice)}</td>
                            <td className="is-center">
                              {(
                                <div className="folio-lines-stepper">
                                  <IconButton
                                    size="small"
                                    aria-label={`Uno menos de ${line.productName}`}
                                    disabled={line.deliveredQuantity <= 0}
                                    onClick={() => setLineQuantity(line.id, Math.ceil(line.deliveredQuantity) - 1)}
                                  >
                                    <Minus size={14} />
                                  </IconButton>
                                  <span>
                                    {qty(line.deliveredQuantity)}
                                    <small> / {qty(line.originalQuantity)}</small>
                                  </span>
                                  <IconButton
                                    size="small"
                                    aria-label={`Uno más de ${line.productName}`}
                                    onClick={() => setLineQuantity(line.id, Math.floor(line.deliveredQuantity) + 1)}
                                  >
                                    <Plus size={14} />
                                  </IconButton>
                                </div>
                              )}
                            </td>
                            <td className="is-num">{formatMoney(line.deliveredQuantity * line.unitPrice)}</td>
                            {(
                              <td className="is-center">
                                {returned !== 0 ? (
                                  <Tooltip title="Volver a lo que salió">
                                    <IconButton
                                      size="small"
                                      aria-label={`Reponer ${line.productName}`}
                                      onClick={() => setLineQuantity(line.id, line.originalQuantity)}
                                    >
                                      <Undo2 size={15} />
                                    </IconButton>
                                  </Tooltip>
                                ) : (
                                  <Tooltip title="Lo regresó: quitar">
                                    <IconButton
                                      size="small"
                                      aria-label={`Quitar ${line.productName}`}
                                      onClick={() => setLineQuantity(line.id, 0)}
                                    >
                                      <X size={15} />
                                    </IconButton>
                                  </Tooltip>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                      {computed && computed.containersAvailable > 0 ? (
                        <tr className={computed.containersExchanged > 0 ? "is-exchange" : undefined}>
                          <td>
                            <span className="folio-lines-name">Bidones a cambio</span>
                            <small className="folio-lines-hint">
                              Vacíos que entregó el cliente: cada uno descuenta {formatMoney(lineData.containerUnitPrice)}
                            </small>
                          </td>
                          <td className="is-num">−{formatMoney(lineData.containerUnitPrice)}</td>
                          <td className="is-center">
                            <div className="folio-lines-stepper">
                              <IconButton
                                size="small"
                                aria-label="Un bidón a cambio menos"
                                disabled={computed.containersExchanged <= 0}
                                onClick={() => setExchanged(computed.containersExchanged - 1)}
                              >
                                <Minus size={14} />
                              </IconButton>
                              <span>
                                {computed.containersExchanged}
                                <small> / {computed.containersAvailable}</small>
                              </span>
                              <IconButton
                                size="small"
                                aria-label="Un bidón a cambio más"
                                disabled={computed.containersExchanged >= computed.containersAvailable}
                                onClick={() => setExchanged(computed.containersExchanged + 1)}
                              >
                                <Plus size={14} />
                              </IconButton>
                            </div>
                          </td>
                          <td className="is-num">
                            {computed.containersExchanged
                              ? `−${formatMoney(computed.containersExchanged * lineData.containerUnitPrice)}`
                              : formatMoney(0)}
                          </td>
                          <td className="is-center">
                            {computed.containersExchanged > 0 ? (
                              <Tooltip title="Sin bidones a cambio">
                                <IconButton size="small" aria-label="Quitar bidones a cambio" onClick={() => setExchanged(0)}>
                                  <Undo2 size={15} />
                                </IconButton>
                              </Tooltip>
                            ) : (
                              <Tooltip title="Entregó todos los vacíos">
                                <IconButton
                                  size="small"
                                  aria-label="Todos los bidones a cambio"
                                  onClick={() => setExchanged(computed.containersAvailable)}
                                >
                                  <Plus size={15} />
                                </IconButton>
                              </Tooltip>
                            )}
                          </td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                )}
                {lineData && computed ? (
                  <dl className="folio-lines-summary">
                    <div>
                      <dt>Productos</dt>
                      <dd>{formatMoney(computed.subtotal)}</dd>
                    </div>
                    {lineData.deliveryFee ? (
                      <div>
                        <dt>Envío</dt>
                        <dd>{formatMoney(lineData.deliveryFee)}</dd>
                      </div>
                    ) : null}
                    {computed.containersFee ? (
                      <div>
                        <dt>Bidones cobrados ({computed.containersCount})</dt>
                        <dd>{formatMoney(computed.containersFee)}</dd>
                      </div>
                    ) : null}
                    {computed.containersExchanged ? (
                      <div>
                        <dt>Bidones a cambio</dt>
                        <dd>{computed.containersExchanged}</dd>
                      </div>
                    ) : null}
                    {lineData.discount ? (
                      <div>
                        <dt>Descuento</dt>
                        <dd>−{formatMoney(lineData.discount)}</dd>
                      </div>
                    ) : null}
                    <div className="is-total">
                      <dt>Total</dt>
                      <dd>{formatMoney(computed.total)}</dd>
                    </div>
                  </dl>
                ) : null}
                {linesError2 ? <small className="folio-confirm-error">{linesError2}</small> : null}
              </div>

              {lineData && computed ? (
                <div className="folio-confirm-total">
                  <TextField
                    label="Importe a cobrar"
                    type="number"
                    value={typedTotal ?? computed.total.toFixed(2)}
                    disabled={!canAdjustTotal}
                    onChange={(event) => setTypedTotal(event.target.value)}
                    onBlur={() => {
                      // Al salir del campo, el descuento de bidones pasa al renglón "Bidones a cambio".
                      if (typedExchange) {
                        setExchanged(computed.containersExchanged + typedExchange);
                        setTypedTotal(null);
                      }
                    }}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ min: 0, step: "0.01", inputMode: "decimal" }}
                    InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
                    error={Boolean(totalError)}
                    helperText={
                      !canAdjustTotal
                        ? "Se calcula con lo entregado: rebaja arriba los productos o bidones que no se quedaron. Solo un administrador cambia el importe a mano."
                        : totalError ||
                          (typedExchange
                            ? `Cuenta como ${typedExchange} ${typedExchange === 1 ? "bidón" : "bidones"} a cambio (no es ajuste).`
                            : adjusted
                              ? `Ajustado a mano: ${typedValue! > computed.total ? "+" : "−"}${formatMoney(Math.abs(round2(typedValue! - computed.total)))} sobre el calculado. La nota es obligatoria.`
                              : linesChanged || returnedSomething || computed.containersExchanged > 0
                                ? "Recalculado con lo que el cliente se quedó. Edítalo solo si cambió por otro motivo."
                                : "Edítalo solo si el importe cambió por otro motivo (pide nota).")
                    }
                    sx={{ maxWidth: 260 }}
                  />
                  {typedTotal !== null ? (
                    <Button size="small" onClick={() => setTypedTotal(null)}>
                      Usar el calculado
                    </Button>
                  ) : null}
                  {finalTotal !== Number(lineData.originalTotal) ? (
                    <span className="folio-confirm-total-diff">
                      Antes {formatMoney(lineData.originalTotal)} → <strong>{formatMoney(finalTotal)}</strong>
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div className="folio-confirm-field">
                <span className="folio-confirm-label">Fecha de entrega</span>
                <div className="folio-confirm-date">
                  <DayPicker
                    label="Fecha de entrega"
                    value={deliveredOn}
                    onChange={setDeliveredOn}
                    today={today}
                    min={row.sentOn}
                    hint="El día en que el cliente recibió el pedido: entre que salió y hoy."
                  />
                  {shortcuts.length > 1 ? (
                    <FilterSegmented
                      label="Atajos de fecha"
                      options={shortcuts}
                      value={shortcuts.some((item) => item.value === deliveredOn) ? deliveredOn : null}
                      onChange={setDeliveredOn}
                    />
                  ) : null}
                </div>
                {dateError ? <small className="folio-confirm-error">{dateError}</small> : null}
              </div>

              {fromPos ? (
                <Alert severity="info">
                  Venta a domicilio de la sucursal{" "}
                  <strong>{row.posSale?.branch?.name ?? row.posSale?.branch?.code ?? ""}</strong>: se cobró en la
                  caja ({paymentStatusLabel(row.paymentStatus)}
                  {row.paymentMethod ? ` · ${paymentMethodLabel(row.paymentMethod)}` : ""}), así que el pago no se
                  cambia aquí. Productos, bidones e importe sí se corrigen arriba.
                </Alert>
              ) : (
                <>
                  {payOnDelivery ? (
                    <Alert severity="warning">
                      Venta a domicilio de la sucursal{" "}
                      <strong>{row.posSale?.branch?.name ?? row.posSale?.branch?.code ?? ""}</strong>: se cobra en
                      efectivo al entregar. Confirma si se recibió el pago.
                    </Alert>
                  ) : null}
                  <div className="folio-confirm-field">
                    <span className="folio-confirm-label">Pago</span>
                    <FilterSegmented
                      label="Pago"
                      options={paymentOptions}
                      value={paymentStatus}
                      onChange={setPaymentStatus}
                    />
                    {paymentLocked ? (
                      <small className="folio-lines-hint">
                        {adjusted
                          ? "Con el importe ajustado a mano el pago queda como Parcial."
                          : "Con productos regresados o entregados de más el pago queda como Parcial."}
                      </small>
                    ) : null}
                  </div>
                  <TextField
                    select
                    label="Forma de pago"
                    value={paymentMethod}
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    InputLabelProps={{ shrink: true }}
                    SelectProps={{ displayEmpty: true }}
                    error={Boolean(methodError)}
                    helperText={methodError || (charged ? "" : "Opcional mientras no se haya cobrado")}
                    fullWidth
                  >
                    <MenuItem value="">Sin especificar</MenuItem>
                    {ORDER_PAYMENT_METHODS.map((method) => (
                      <MenuItem key={method.value} value={method.value}>
                        {method.label}
                      </MenuItem>
                    ))}
                  </TextField>
                </>
              )}

              <TextField
                label={adjusted ? "Nota (obligatoria: por qué cambió el importe)" : "Nota (opcional)"}
                required={adjusted}
                error={Boolean(noteError)}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ej. la recibió la vecina, pagará el viernes…"
                InputLabelProps={{ shrink: true }}
                inputProps={{ maxLength: FOLIO_NOTE_MAX_LENGTH }}
                helperText={
                  noteError ||
                  (note.length > FOLIO_NOTE_MAX_LENGTH - 100 ? `${note.length} / ${FOLIO_NOTE_MAX_LENGTH}` : undefined)
                }
                multiline
                minRows={2}
                maxRows={5}
                fullWidth
              />
            </div>
          </DialogContent>
          <DialogActions>
            <Button onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            {hasNext && !correcting ? (
              <Button variant="outlined" disabled={saving || invalid} onClick={() => void confirm(true)}>
                Confirmar y siguiente
              </Button>
            ) : null}
            <Button ref={confirmRef} type="submit" variant="contained" disabled={saving || invalid}>
              {correcting ? "Guardar corrección" : "Confirmar"}
            </Button>
          </DialogActions>
        </form>
      ) : null}
    </Dialog>
  );
}
