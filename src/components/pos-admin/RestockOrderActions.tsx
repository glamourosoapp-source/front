"use client";

import { useState, type MouseEvent } from "react";
import Link from "next/link";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  TextField,
} from "@mui/material";
import { Check, Eye, FileDown, MoreHorizontal, PackageCheck, PackagePlus, Pencil, Send, X } from "lucide-react";
import { toast } from "sonner";
import { RESTOCK_ORDER_STATUS, RESTOCK_ORIGIN } from "@glamouroso/shared/constants";
import { restockCancelBlocker } from "@glamouroso/shared/pos-restock";
import { config } from "@/config";
import { httpClient, getApiErrorMessage } from "@/services/http-client";
import type { RestockOrder } from "@/types";
import { approvedRestockMessage, formatDateTime, isAwaitingFactoryArrival, restockSentDetail } from "./pos-labels";
import { usePosLinks } from "./pos-links";
import { RestockSendDialog } from "./RestockSendDialog";
import { useFactoryFormDownload } from "./useFactoryFormDownload";
import { useRestockFlowV2 } from "./useRestockFlowV2";

/** Pendiente, aprobado o en preparación: todavía no llega a la sucursal. */
export function isOpenRestockOrder(order: Pick<RestockOrder, "status">): boolean {
  return (
    order.status === RESTOCK_ORDER_STATUS.PENDING ||
    order.status === RESTOCK_ORDER_STATUS.APPROVED ||
    order.status === RESTOCK_ORDER_STATUS.PREPARING
  );
}

/** Abierto o enviado: lo que la sucursal todavía tiene "por recibir". */
export function isAwaitingRestockOrder(order: Pick<RestockOrder, "status">): boolean {
  return isOpenRestockOrder(order) || order.status === RESTOCK_ORDER_STATUS.SENT;
}

/** Hoja de llegada de surtido precargada con este pedido. */
export function restockArrivalHref(order: Pick<RestockOrder, "id" | "branchId">): string {
  return `/dashboard/pos/sucursales/${order.branchId}/entrada?order=${order.id}`;
}

interface RestockOrderActionsProps {
  order: RestockOrder;
  /** `posRestock:update`: aprobar, cancelar y confirmar la llegada. */
  canUpdate: boolean;
  /** `posRestock:update` + `posInventory:update`: registrar la llegada y corregir el envío (mueven inventario). */
  canDispatch: boolean;
  onChanged: () => void;
  /** En la hoja del pedido no se ofrece "Ver pedido" ni se repite la descarga. */
  inSheet?: boolean;
  size?: "small" | "medium";
}

/**
 * Las acciones de un pedido de surtido: UNA acción principal según en qué va y
 * todo lo demás en el menú "⋯". Es el mismo juego de botones en la tabla de
 * pedidos, en la tarjeta y en la hoja del pedido.
 *
 * Con fábrica apagada (lo normal hoy) el ciclo es enviar → recibir:
 * - pendiente ("Por enviar": viejos, del corte automático o creados sin enviar)
 *   → **Revisar y enviar** (la revisión abre ese pedido), y "Recibir" en el
 *   menú por si ya llegó;
 * - enviado a fábrica (`approved`/`preparing`) → **Recibir** (la hoja de
 *   entrada precargada; el pedido queda recibido y sube al inventario);
 * - enviado por fábrica desde su app (`sent` sin `stockLoadedAt`) →
 *   **Confirmar llegada**: la hoja de entrada precargada con lo que mandó
 *   fábrica; al guardar sube al inventario lo que de verdad llegó;
 * - enviado viejo (se marcó en el panel y ya cargó) → **Confirmar llegada**,
 *   que solo lo pasa a recibido: su inventario ya subió al enviarse;
 * - recibido → sin acción principal; "Corregir lo recibido" en el menú.
 * No hay "Aprobar" ni "Enviado a sucursal": nadie actúa sobre un pedido
 * aprobado y los dos botones de entrada dejaban el pedido en estados distintos.
 * Con fábrica prendida se conserva el flujo de fábrica (aprobar y enviar).
 * Con el pedido a fábrica v2 un pedido abierto ("Por preparar" o "En
 * preparación") no tiene acción principal: fábrica elige qué preparar (el Back
 * ya no acepta "Revisar y enviar", 409) y mientras lo surte todavía no sale, así
 * que "Recibir" de un clic lo sacaría de la app de fábrica a medio surtir. La
 * acción vuelve con "Confirmar llegada" cuando fábrica lo marca En camino;
 * "Recibir" queda en el menú por si llegó sin que fábrica lo marcara.
 */
export function RestockOrderActions({
  order,
  canUpdate,
  canDispatch,
  onChanged,
  inSheet = false,
  size = "small",
}: RestockOrderActionsProps) {
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [confirm, setConfirm] = useState<"cancel" | "receive" | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [sending, setSending] = useState(false);
  /** La lista resumida no trae partidas: el diálogo de envío las pide al abrirse. */
  const [fullOrder, setFullOrder] = useState<RestockOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const { download, downloading } = useFactoryFormDownload();
  const links = usePosLinks();
  const flowV2 = useRestockFlowV2();

  const factoryOn = config.factoryModuleEnabled;
  const isFranchise = order.origin === RESTOCK_ORIGIN.FRANCHISE || order.branch?.type === "franchise";
  const open = isOpenRestockOrder(order);
  const pending = order.status === RESTOCK_ORDER_STATUS.PENDING;
  const sent = order.status === RESTOCK_ORDER_STATUS.SENT;
  const received = order.status === RESTOCK_ORDER_STATUS.RECEIVED;
  const dispatch = canDispatch && !isFranchise;
  // Fábrica lo envió desde su app: falta confirmar qué llegó (y ahí sube al inventario).
  const awaitingArrival = isAwaitingFactoryArrival(order);
  // Con fábrica apagada se cancela hasta que llegue; con fábrica, solo pendiente y sin imprimir.
  const cancelBlocker = restockCancelBlocker(order, { factoryModuleEnabled: factoryOn });
  // Ya enviado a fábrica (o con su formato impreso): cancelar pide motivo.
  const cancelNeedsReason = !pending || Boolean(order.formPrintedAt);
  const canCancel = canUpdate && open && !cancelBlocker;
  // Lo que fábrica envió y no se ha confirmado se corrige al confirmar la llegada.
  const canCorrect = dispatch && ((sent && !awaitingArrival) || received);

  async function openSend() {
    if (order.items) {
      setSending(true);
      return;
    }
    setBusy(true);
    try {
      setFullOrder(await httpClient.get<RestockOrder>(`/pos/restock/orders/${order.id}`));
      setSending(true);
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo abrir el pedido"));
    } finally {
      setBusy(false);
    }
  }

  async function run(action: "approve" | "cancel" | "receive") {
    setBusy(true);
    try {
      if (action === "approve") {
        await httpClient.put(`/pos/restock/orders/${order.id}`, { status: RESTOCK_ORDER_STATUS.APPROVED });
        toast.success(approvedRestockMessage());
      } else if (action === "cancel") {
        await httpClient.post(`/pos/restock/orders/${order.id}/cancel`, { reason: cancelReason.trim() || null });
        toast.success(cancelNeedsReason ? "Pedido cancelado: avísale a fábrica" : "Pedido cancelado");
      } else {
        await httpClient.post(`/pos/restock/orders/${order.id}/receive`, {});
        toast.success(
          awaitingArrival
            ? "Llegada confirmada: lo que mandó fábrica subió al inventario"
            : "Llegada confirmada: el pedido quedó recibido"
        );
      }
      setConfirm(null);
      onChanged();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "No se pudo actualizar el pedido"));
    } finally {
      setBusy(false);
    }
  }

  // La acción principal: lo siguiente que le toca a este pedido.
  let primary: React.ReactNode = null;
  if (awaitingArrival) {
    primary = dispatch ? (
      <Button
        size={size}
        variant="contained"
        color="success"
        startIcon={<PackageCheck size={14} />}
        component={Link}
        href={links.arrival(order)}
        title={`Enviado por fábrica ${restockSentDetail(order)}. Captura lo que llegó, precargado con lo que mandó fábrica: queda recibido y sube al inventario`}
      >
        Confirmar llegada
      </Button>
    ) : null;
  } else if (factoryOn) {
    if (canUpdate && order.status === RESTOCK_ORDER_STATUS.PENDING) {
      primary = (
        <Button size={size} variant="contained" startIcon={<Check size={14} />} disabled={busy} onClick={() => void run("approve")}>
          Aprobar
        </Button>
      );
    } else if (sent && canUpdate) {
      primary = (
        <Button size={size} variant="contained" color="success" startIcon={<PackageCheck size={14} />} onClick={() => setConfirm("receive")}>
          Confirmar llegada
        </Button>
      );
    }
  } else if (open && flowV2) {
    // Flujo v2: el panel ya no manda pedidos (fábrica los elige) y uno en
    // preparación todavía no sale de fábrica. Sin acción principal.
    primary = null;
  } else if (pending && canUpdate) {
    // Un pedido "Por enviar" se revisa antes de mandarlo: la revisión lo abre a él.
    primary = (
      <Button
        size={size}
        variant="contained"
        startIcon={<Send size={14} />}
        component={Link}
        href={links.review(order.branchId)}
        title="Revisa el pedido y envíalo a fábrica; se descarga su PDF para mandárselo"
      >
        Revisar y enviar
      </Button>
    );
  } else if (open && dispatch) {
    primary = (
      <Button
        size={size}
        variant="contained"
        color="success"
        startIcon={<PackagePlus size={14} />}
        component={Link}
        href={links.arrival(order)}
        title="Captura lo que llegó, precargado con este pedido: queda recibido y sube al inventario"
      >
        Recibir
      </Button>
    );
  } else if (sent && canUpdate) {
    primary = (
      <Button
        size={size}
        variant="contained"
        color="success"
        startIcon={<PackageCheck size={14} />}
        onClick={() => setConfirm("receive")}
        title="Ya se marcó como enviado y su inventario ya subió: solo falta pasarlo a recibido"
      >
        Confirmar llegada
      </Button>
    );
  }

  const closeMenu = () => setMenuAnchor(null);
  const menuItems: React.ReactNode[] = [];
  if (!inSheet) {
    menuItems.push(
      <MenuItem key="view" component={Link} href={links.orderSheet(order.id)} onClick={closeMenu}>
        <ListItemIcon><Eye size={16} /></ListItemIcon>
        <ListItemText>Ver pedido</ListItemText>
      </MenuItem>,
      <MenuItem
        key="download"
        disabled={downloading}
        onClick={() => {
          closeMenu();
          void download(`/pos/restock/orders/${order.id}/form`, undefined, {
            printedUrl: `/pos/restock/orders/${order.id}/form-printed`,
            onPrinted: onChanged,
          });
        }}
      >
        <ListItemIcon><FileDown size={16} /></ListItemIcon>
        <ListItemText>{downloading ? "Generando..." : "Descargar PDF"}</ListItemText>
      </MenuItem>
    );
  }
  if (!factoryOn && dispatch && (pending || (flowV2 && open))) {
    menuItems.push(
      <MenuItem key="arrival" component={Link} href={links.arrival(order)} onClick={closeMenu}>
        <ListItemIcon><PackagePlus size={16} /></ListItemIcon>
        <ListItemText
          primary="Recibir"
          secondary={flowV2 ? "Si ya llegó sin que fábrica lo marcara enviado" : "Si ya llegó sin haberlo enviado aquí"}
        />
      </MenuItem>
    );
  }
  if (factoryOn && open && dispatch) {
    menuItems.push(
      <MenuItem key="arrival" component={Link} href={links.arrival(order)} onClick={closeMenu}>
        <ListItemIcon><PackagePlus size={16} /></ListItemIcon>
        <ListItemText>Registrar llegada</ListItemText>
      </MenuItem>,
      <MenuItem
        key="send"
        onClick={() => {
          closeMenu();
          void openSend();
        }}
      >
        <ListItemIcon><Send size={16} /></ListItemIcon>
        <ListItemText>Enviado a sucursal</ListItemText>
      </MenuItem>,
      <MenuItem key="edit" component={Link} href={links.orderSheet(order.id, true)} onClick={closeMenu}>
        <ListItemIcon><Pencil size={16} /></ListItemIcon>
        <ListItemText>Editar envío</ListItemText>
      </MenuItem>
    );
  }
  if (awaitingArrival && dispatch) {
    // Un clic desde la lista; sirve también si fábrica mandó todo en 0 (la hoja no tendría qué capturar).
    menuItems.push(
      <MenuItem
        key="receive-as-sent"
        onClick={() => {
          closeMenu();
          setConfirm("receive");
        }}
      >
        <ListItemIcon><PackageCheck size={16} /></ListItemIcon>
        <ListItemText primary="Llegó tal cual lo mandó fábrica" secondary="Sube al inventario lo enviado, sin capturar" />
      </MenuItem>
    );
  }
  if (canCorrect) {
    menuItems.push(
      <MenuItem key="correct" component={Link} href={links.orderSheet(order.id, true)} onClick={closeMenu}>
        <ListItemIcon><Pencil size={16} /></ListItemIcon>
        <ListItemText
          primary={factoryOn ? "Corregir envío" : "Corregir lo recibido"}
          secondary="La diferencia entra o sale del inventario"
        />
      </MenuItem>
    );
  }
  if (canCancel) {
    menuItems.push(
      <MenuItem
        key="cancel"
        onClick={() => {
          closeMenu();
          setConfirm("cancel");
        }}
        sx={{ color: "error.main" }}
      >
        <ListItemIcon sx={{ color: "inherit" }}><X size={16} /></ListItemIcon>
        <ListItemText>Cancelar pedido</ListItemText>
      </MenuItem>
    );
  } else if (canUpdate && (open || awaitingArrival) && cancelBlocker) {
    menuItems.push(
      <MenuItem key="cancel" disabled>
        <ListItemIcon><X size={16} /></ListItemIcon>
        <ListItemText primary="Cancelar pedido" secondary={cancelBlocker} />
      </MenuItem>
    );
  }

  const stop = (event: MouseEvent) => event.stopPropagation();

  return (
    <span
      className="restock-actions"
      onClick={stop}
      style={{ display: "inline-flex", gap: 6, alignItems: "center", justifyContent: "flex-end" }}
    >
      {primary}
      {menuItems.length ? (
        <>
          <IconButton
            size="small"
            aria-label="Más acciones del pedido"
            aria-haspopup="menu"
            onClick={(event) => setMenuAnchor(event.currentTarget)}
          >
            <MoreHorizontal size={18} />
          </IconButton>
          <Menu
            anchorEl={menuAnchor}
            open={Boolean(menuAnchor)}
            onClose={closeMenu}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
          >
            {menuItems}
          </Menu>
        </>
      ) : null}

      <Dialog open={confirm !== null} onClose={busy ? undefined : () => setConfirm(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{confirm === "cancel" ? "Cancelar pedido" : "Confirmar llegada"}</DialogTitle>
        <DialogContent dividers>
          <p style={{ margin: 0 }}>
            {confirm === "cancel"
              ? `El pedido del ${formatDateTime(order.createdAt)} se cancela y ya no se surte. No mueve inventario.`
              : awaitingArrival
                ? `El pedido del ${formatDateTime(order.createdAt)} pasa a recibido y sube al inventario exactamente lo que mandó fábrica. Si algo llegó distinto, usa Confirmar llegada para capturarlo.`
                : `El pedido del ${formatDateTime(order.createdAt)} pasa a recibido. Su inventario ya subió cuando se marcó como enviado, así que no se mueve de nuevo.`}
          </p>
          {confirm === "cancel" && cancelNeedsReason ? (
            <>
              <p className="page-kicker" style={{ margin: "10px 0" }}>
                Este pedido ya se envió a fábrica: <strong>avísale a fábrica que se canceló</strong>.
              </p>
              <TextField
                label="¿Por qué se cancela?"
                value={cancelReason}
                onChange={(event) => setCancelReason(event.target.value)}
                fullWidth
                required
                multiline
                minRows={2}
                inputProps={{ maxLength: 300 }}
                autoFocus
              />
            </>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirm(null)} disabled={busy}>
            Volver
          </Button>
          <Button
            variant="contained"
            color={confirm === "cancel" ? "error" : "success"}
            disabled={busy || (confirm === "cancel" && cancelNeedsReason && cancelReason.trim().length < 3)}
            onClick={() => confirm && void run(confirm)}
          >
            {confirm === "cancel" ? "Cancelar pedido" : "Pasar a recibido"}
          </Button>
        </DialogActions>
      </Dialog>

      {sending ? (
        <RestockSendDialog
          order={order.items ? order : (fullOrder ?? order)}
          editHref={links.orderSheet(order.id, true)}
          onClose={() => setSending(false)}
          onSent={() => {
            setSending(false);
            onChanged();
          }}
        />
      ) : null}
    </span>
  );
}
