"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField } from "@mui/material";
import {
  FOLIO_NOTE_MAX_LENGTH,
  ORDER_PAYMENT_METHODS,
  PAYMENT_STATUS,
  defaultDeliveredOn,
  defaultFolioPayment,
  knownOrderPaymentMethod,
} from "@glamouroso/shared";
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
}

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
 * Venta a domicilio de una sucursal: ya se cobró en la caja, así que el pago se
 * muestra bloqueado y no viaja (el servidor tampoco lo aceptaría).
 */
export function ConfirmDeliveryDialog({ row: incoming, today, hasNext, onClose, onConfirmed }: ConfirmDeliveryDialogProps) {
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
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  const rowId = row?.id ?? null;
  const correcting = Boolean(row?.deliveryConfirmedAt);
  const fromPos = Boolean(row?.posSaleId);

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
  const invalid = Boolean(dateError || methodError);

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
      maxWidth="sm"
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
                <dt>Importe</dt>
                <dd>{formatMoney(row.total)}</dd>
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
                  {row.paymentMethod ? ` · ${paymentMethodLabel(row.paymentMethod)}` : ""}), así que aquí solo se
                  confirma el día de entrega.
                </Alert>
              ) : (
                <>
                  <div className="folio-confirm-field">
                    <span className="folio-confirm-label">Pago</span>
                    <FilterSegmented
                      label="Pago"
                      options={PAYMENT_OPTIONS}
                      value={paymentStatus}
                      onChange={setPaymentStatus}
                    />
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
                label="Nota (opcional)"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ej. la recibió la vecina, pagará el viernes…"
                InputLabelProps={{ shrink: true }}
                inputProps={{ maxLength: FOLIO_NOTE_MAX_LENGTH }}
                helperText={
                  note.length > FOLIO_NOTE_MAX_LENGTH - 100 ? `${note.length} / ${FOLIO_NOTE_MAX_LENGTH}` : undefined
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
