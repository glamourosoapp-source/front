"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Button, Chip, Tooltip } from "@mui/material";
import { ArrowRight, CalendarClock, CheckCircle2, ClipboardList, Package, PackageCheck, Truck, UserRound } from "lucide-react";
import { RESTOCK_ORDER_STATUS } from "@glamouroso/shared/constants";
import { editedSourceLabel, type FactoryBoardRow } from "@glamouroso/shared";
import { formatMoney } from "@/lib/format-money";
import { GlamLoader } from "@/components/ui/GlamLoader";
import type { Branch, RestockOrder } from "@/types";
import { FilterBar, FilterMeta, FilterSearch, FilterSegmented } from "./FilterBar";
import { restockArrivalHref } from "./RestockOrderActions";
import {
  RESTOCK_FOLIO_COLOR,
  businessDayOf,
  formatDateTime,
  formatSentAt,
  isAwaitingFactoryArrival,
  posWeekStart,
  relativeDays,
  restockFolio,
  restockOrderSheetHref,
  sentThisPosWeek,
} from "./pos-labels";

/**
 * En qué va la sucursal esta semana del punto de venta (viernes a jueves). El
 * color lo pone el estado del pedido: verde solo lo recibido, azul marino lo
 * enviado y azul claro lo que fábrica prepara.
 * - `sent`: su pedido ya salió de fábrica esta semana y falta confirmar la llegada (azul marino).
 * - `done`: su pedido salió o se recibió esta semana y ya está recibido (verde).
 * - `transit` / `stuck`: sigue en camino uno de una semana anterior (rojo si lleva días).
 * - `preparing`: fábrica lo está preparando (azul).
 * - `pending`: todavía no se le envía nada esta semana (ámbar).
 * - `idle`: sin faltante y sin envío.
 */
type WeekStep = "sent" | "done" | "transit" | "stuck" | "preparing" | "pending" | "idle";
type WeekFilter = "all" | "pending" | "preparing" | "sent";

/** Un pedido en camino por más de esto se marca: nadie ha confirmado la llegada. */
const STUCK_DAYS = 3;

const WEEK_FILTERS: Array<{ value: WeekFilter; label: string }> = [
  { value: "all", label: "Todas" },
  { value: "sent", label: "Enviados" },
  { value: "preparing", label: "En preparación" },
  { value: "pending", label: "Por preparar" },
];

const STEP_LABELS: Record<WeekStep, string> = {
  sent: "En camino",
  done: "Recibido",
  transit: "En camino",
  stuck: "Atorado",
  preparing: "En preparación",
  pending: "Por preparar",
  idle: "Sin faltante",
};

/** Arriba lo que está en marcha: lo enviado sin recibir, lo que se prepara y lo ya recibido de la semana. */
const STEP_ORDER: Record<WeekStep, number> = {
  stuck: 0,
  sent: 1,
  transit: 1,
  preparing: 2,
  done: 3,
  pending: 4,
  idle: 5,
};

interface WeekRow {
  branch: Branch;
  board: FactoryBoardRow;
  step: WeekStep;
  /** Id del pedido que manda en la tarjeta: el abierto o el enviado de esta semana. */
  orderId: string | null;
  /** El mismo pedido como viene en la lista (folio, total, partidas, camión y chofer); puede faltar. */
  order: RestockOrder | null;
  sentAt: string | null;
  /** Enviado hace más de `STUCK_DAYS` y sin confirmar la llegada. */
  late: boolean;
  /** Otro pedido que ya salió esta semana (cuando la tarjeta muestra uno en preparación). */
  alsoSentAt: string | null;
  lastReceived: RestockOrder | null;
}

function ageDays(value: string | null | undefined): number {
  if (!value) return 0;
  return Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function WeekStepLight({ step }: { step: WeekStep }) {
  const Icon =
    step === "done" || step === "idle" ? CheckCircle2 : step === "preparing" ? Package : step === "pending" ? ClipboardList : Truck;
  return (
    <span className={`store-light restock-light is-${step}`}>
      <span className="store-light-dot">
        <Icon size={16} />
      </span>
      <span className="store-light-label">{STEP_LABELS[step]}</span>
    </span>
  );
}

interface RestockWeekBoardProps {
  branches: Branch[];
  /** `GET /pos/restock/board`; `null` mientras carga. */
  board: FactoryBoardRow[] | null;
  /** Los pedidos recientes de sucursales (sin franquicias). */
  recent: RestockOrder[];
  canDispatch: boolean;
  onOpenBranch: (branch: Branch) => void;
}

/**
 * Faltantes y surtido con el pedido a fábrica v2: una tarjeta por sucursal con
 * los estados de la app de fábrica. La semana manda el color: **verde** si su
 * pedido ya salió de fábrica esta semana (con el día y la hora en que salió) y
 * **ámbar** si todavía no; el viernes, al empezar la semana, todas regresan a
 * ámbar. Arriba van las que están en marcha: enviadas sin recibir, en
 * preparación y las ya recibidas de la semana.
 */
export function RestockWeekBoard({ branches, board, recent, canDispatch, onOpenBranch }: RestockWeekBoardProps) {
  const [filter, setFilter] = useState<WeekFilter>("all");
  const [search, setSearch] = useState("");

  const rows: WeekRow[] = useMemo(() => {
    if (!board) return [];
    const branchById = new Map(branches.map((branch) => [branch.id, branch]));
    return board
      .flatMap((entry) => {
        const branch = branchById.get(entry.branch.id);
        if (!branch) return [];
        const mine = recent.filter((order) => order.branchId === branch.id);
        // El último que salió de fábrica en la semana que corre (recibido o no).
        const weekSent =
          mine
            .filter((order) => order.status !== RESTOCK_ORDER_STATUS.CANCELLED && sentThisPosWeek(order.sentAt))
            .sort((a, b) => String(b.sentAt).localeCompare(String(a.sentAt)))[0] ?? null;
        // Recibido esta semana aunque haya salido la anterior (salió el jueves, llegó el viernes).
        const weekReceived =
          mine
            .filter((order) => order.status === RESTOCK_ORDER_STATUS.RECEIVED && sentThisPosWeek(order.receivedAt))
            .sort((a, b) => String(b.receivedAt).localeCompare(String(a.receivedAt)))[0] ?? null;
        const weekDone = weekSent ?? weekReceived;
        const open = entry.order ? (mine.find((order) => order.id === entry.order?.id) ?? null) : null;

        let step: WeekStep;
        let orderId: string | null = entry.order?.id ?? null;
        let order: RestockOrder | null = open;
        let sentAt: string | null = null;
        let late = false;
        let alsoSentAt: string | null = null;
        if (entry.state === "preparing") {
          step = "preparing";
          alsoSentAt = weekSent?.sentAt ?? null;
        } else if (entry.state === "on_the_way") {
          sentAt = entry.order?.sentAt ?? null;
          late = ageDays(sentAt) > STUCK_DAYS;
          step = sentThisPosWeek(sentAt) ? "sent" : late ? "stuck" : "transit";
        } else if (weekDone) {
          step = "done";
          orderId = weekDone.id;
          order = weekDone;
          sentAt = weekDone.sentAt ?? null;
        } else {
          // Un pedido del flujo anterior sin elegir también espera a fábrica.
          step = entry.shortage.lines > 0 || entry.order ? "pending" : "idle";
        }
        return [
          {
            branch,
            board: entry,
            step,
            orderId,
            order,
            sentAt,
            late,
            alsoSentAt,
            lastReceived: mine.find((item) => item.status === RESTOCK_ORDER_STATUS.RECEIVED) ?? null,
          },
        ];
      })
      .sort((a, b) => {
        const rank = (row: WeekRow) => (row.late ? 0 : STEP_ORDER[row.step]);
        // En preparación: primero los que ya están listos para enviar.
        const ready = (row: WeekRow) =>
          row.step === "preparing" && row.board.order && row.board.order.progress.total > 0 && !row.board.order.progress.pending ? 0 : 1;
        return rank(a) - rank(b) || ready(a) - ready(b) || a.branch.code.localeCompare(b.branch.code);
      });
  }, [board, branches, recent]);

  const kpis = useMemo(() => {
    const weekStart = posWeekStart(businessDayOf(new Date().toISOString()));
    const receivedThisWeek = recent.filter(
      (order) => order.status === RESTOCK_ORDER_STATUS.RECEIVED && businessDayOf(order.receivedAt) >= weekStart
    );
    const preparing = rows.filter((row) => row.step === "preparing");
    return {
      pending: rows.filter((row) => row.step === "pending").length,
      preparing: preparing.length,
      ready: preparing.filter((row) => row.board.order && row.board.order.progress.total > 0 && !row.board.order.progress.pending)
        .length,
      sentWeek: rows.filter((row) => row.step === "sent" || row.step === "done").length,
      awaiting: rows.filter((row) => row.step === "sent" || row.step === "transit" || row.step === "stuck").length,
      late: rows.filter((row) => row.late).length,
      receivedCount: receivedThisWeek.length,
      receivedTotal: receivedThisWeek.reduce((sum, order) => sum + Number(order.total ?? 0), 0),
    };
  }, [rows, recent]);

  const shown = rows.filter((row) => {
    if (filter === "pending" && row.step !== "pending") return false;
    if (filter === "preparing" && row.step !== "preparing") return false;
    if (filter === "sent" && !["sent", "done", "transit", "stuck"].includes(row.step)) return false;
    const term = search.trim().toLowerCase();
    return !term || `${row.branch.code} ${row.branch.name}`.toLowerCase().includes(term);
  });

  return (
    <>
      <section className="grid grid-4">
        <div className="card metric">
          <div className="metric-head">
            <span>Por preparar</span>
          </div>
          <strong style={{ color: kpis.pending ? "#b45309" : undefined }}>{kpis.pending}</strong>
          <small>{kpis.pending === 1 ? "Sucursal sin envío esta semana" : "Sucursales sin envío esta semana"}</small>
        </div>
        <div className="card metric">
          <div className="metric-head">
            <span>En preparación</span>
          </div>
          <strong style={{ color: "var(--glam-blue)" }}>{kpis.preparing}</strong>
          <small>
            {kpis.ready ? `${plural(kpis.ready, "lista", "listas")} para enviar` : "Fábrica las está surtiendo"}
          </small>
        </div>
        <div className="card metric">
          <div className="metric-head">
            <span>Enviados esta semana</span>
          </div>
          <strong style={{ color: "#15803d" }}>{kpis.sentWeek}</strong>
          <small style={kpis.late ? { color: "#c62828", fontWeight: 700 } : undefined}>
            {kpis.awaiting
              ? `${plural(kpis.awaiting, "pedido", "pedidos")} sin confirmar la llegada${
                  kpis.late ? ` · ${kpis.late} con más de ${STUCK_DAYS} días` : ""
                }`
              : "Todo lo enviado ya se recibió"}
          </small>
        </div>
        <div className="card metric">
          <div className="metric-head">
            <span>Recibido esta semana</span>
          </div>
          <strong>{formatMoney(kpis.receivedTotal)}</strong>
          <small>
            {plural(kpis.receivedCount, "pedido", "pedidos")} · semana de viernes a jueves
          </small>
        </div>
      </section>

      <FilterBar>
        <FilterSegmented label="Estado" options={WEEK_FILTERS} value={filter} onChange={setFilter} />
        <FilterSearch value={search} onChange={setSearch} placeholder="Buscar sucursal por código o nombre" />
        <FilterMeta>
          <Link
            href="/dashboard/pos/formato?vista=no-ligados"
            className="inline-flex items-center gap-1 text-sm"
            style={{ color: "var(--glam-blue)", fontWeight: 600 }}
          >
            Productos vendidos fuera del formato <ArrowRight size={14} />
          </Link>
        </FilterMeta>
      </FilterBar>

      <div className="restock-rows restock-week">
        {!board ? <GlamLoader label="Cargando sucursales…" /> : null}
        {board && !shown.length ? <p className="page-kicker">Ninguna sucursal con este filtro.</p> : null}
        {shown.map((row) => {
          const { board: entry, order, step } = row;
          const progress = entry.order?.progress ?? null;
          const folio = restockFolio(order?.folio);
          const shipped = step === "sent" || step === "done" || step === "transit" || step === "stuck";
          const awaiting = step === "sent" || step === "transit" || step === "stuck";

          let action: React.ReactNode = null;
          if (awaiting && order && canDispatch && isAwaitingFactoryArrival(order)) {
            // Fábrica ya lo envió: la oficina confirma qué llegó y ahí sube al inventario.
            action = (
              <Button
                size="small"
                variant="contained"
                color="success"
                startIcon={<PackageCheck size={14} />}
                component={Link}
                href={restockArrivalHref(order)}
              >
                Confirmar llegada
              </Button>
            );
          } else if (row.orderId && step !== "pending") {
            action = (
              <Button size="small" variant="outlined" component={Link} href={restockOrderSheetHref(row.orderId)}>
                Ver pedido
              </Button>
            );
          }

          return (
            <section key={row.branch.id} className={`pos-day pos-cut pos-branch restock-branch is-${step}`}>
              <div
                className="pos-day-head"
                role="link"
                tabIndex={0}
                onClick={() => onOpenBranch(row.branch)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && event.target === event.currentTarget) onOpenBranch(row.branch);
                }}
              >
                <WeekStepLight step={step} />
                <span className="pos-day-date">
                  <span className="pos-day-weekday">
                    {row.branch.code} · {row.branch.name}
                  </span>
                  <span className="pos-day-fulldate">
                    {row.branch.city ? `${row.branch.city} · ` : ""}
                    {row.lastReceived?.receivedAt
                      ? `último surtido recibido ${relativeDays(row.lastReceived.receivedAt)}`
                      : "sin surtido recibido todavía"}
                  </span>
                </span>
                <span className="pos-branch-status">
                  {shipped ? (
                    <>
                      {/* Cada renglón con su icono: cuándo salió, en qué camión y con quién, y la llegada. */}
                      <span>
                        <CalendarClock size={15} className="pos-branch-status-icon" />
                        <span>
                          {folio ? (
                            <strong style={{ color: RESTOCK_FOLIO_COLOR, marginRight: 6 }}>Folio {folio}</strong>
                          ) : null}
                          <strong>Enviado el {formatSentAt(row.sentAt)}</strong>
                        </span>
                      </span>
                      {order?.truckEntry?.name || order?.driverEntry?.name ? (
                        <span className="restock-week-crew">
                          {order.truckEntry?.name ? (
                            <span>
                              <Truck size={15} className="pos-branch-status-icon" />
                              <span>
                                Camión <strong>{order.truckEntry.name}</strong>
                              </span>
                            </span>
                          ) : null}
                          {order.driverEntry?.name ? (
                            <span>
                              <UserRound size={15} className="pos-branch-status-icon" />
                              <span>
                                Chofer <strong>{order.driverEntry.name}</strong>
                              </span>
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                      <span className={row.late ? undefined : "pos-branch-muted"}>
                        <PackageCheck size={15} className="pos-branch-status-icon" />
                        {step === "done" ? (
                          <span>Recibido el {formatDateTime(order?.receivedAt)}</span>
                        ) : row.late ? (
                          <strong style={{ color: "#c62828" }}>
                            {/* Un enviado del flujo anterior ya subió al inventario: solo falta darlo por recibido. */}
                            {order && !isAwaitingFactoryArrival(order)
                              ? `Lleva ${ageDays(row.sentAt)} días en camino: revisa si ya llegó`
                              : `Lleva ${ageDays(row.sentAt)} días sin confirmar la llegada`}
                          </strong>
                        ) : (
                          <span>En camino: falta confirmar la llegada</span>
                        )}
                      </span>
                    </>
                  ) : step === "preparing" ? (
                    <>
                      <span>
                        <Package size={15} className="pos-branch-status-icon" />
                        <span>
                          {folio ? (
                            <strong style={{ color: RESTOCK_FOLIO_COLOR, marginRight: 6 }}>Folio {folio}</strong>
                          ) : null}
                          <strong>En preparación</strong>
                          {entry.order?.pickedAt ? ` desde ${relativeDays(entry.order.pickedAt)}` : ""}
                          {progress?.total ? (
                            <>
                              {" · "}
                              {progress.total - progress.pending} de {plural(progress.total, "renglón listo", "renglones listos")}
                            </>
                          ) : null}
                        </span>
                      </span>
                      {entry.order?.hardwareReadyAt || (progress?.total && !progress.pending) || row.alsoSentAt ? (
                        <span style={{ flexWrap: "wrap", alignItems: "center" }}>
                          {progress?.total && !progress.pending ? (
                            <Chip size="small" color="success" label="Listo para enviar" />
                          ) : null}
                          {entry.order?.hardwareReadyAt ? (
                            <Chip size="small" color="primary" variant="outlined" label="Jarcería lista" />
                          ) : null}
                          {row.alsoSentAt ? (
                            <span className="pos-branch-muted">Ya salió otro esta semana: {formatSentAt(row.alsoSentAt)}</span>
                          ) : null}
                        </span>
                      ) : null}
                    </>
                  ) : step === "pending" ? (
                    <>
                      <span>
                        <ClipboardList size={15} className="pos-branch-status-icon" />
                        <span>
                          <strong>Sin envío esta semana</strong>
                          {entry.shortage.lines ? (
                            <>
                              {entry.shortage.lines === 1 ? " · falta " : " · faltan "}
                              {plural(entry.shortage.lines, "renglón", "renglones")}
                            </>
                          ) : null}
                          {entry.order ? <span className="pos-branch-muted"> · mandado con el flujo anterior</span> : null}
                        </span>
                      </span>
                      {entry.edited ? (
                        <span className="pos-branch-muted">
                          <PackageCheck size={15} className="pos-branch-status-icon" />
                          <span>
                            {editedSourceLabel(entry.edited.source)}
                            {entry.edited.by?.name ? ` · ${entry.edited.by.name}` : ""} · {relativeDays(entry.edited.at)}
                          </span>
                        </span>
                      ) : null}
                    </>
                  ) : (
                    <span className="pos-branch-muted">
                      <CheckCircle2 size={15} className="pos-branch-status-icon" />
                      <span>Completa en su stock, sin envío esta semana</span>
                    </span>
                  )}
                </span>
                <span className="pos-day-stats">
                  {shipped || step === "preparing" ? (
                    <>
                      <span className="pos-day-stat">
                        <small>Productos</small>
                        <b>{order?.itemsCount ?? order?.items?.length ?? progress?.total ?? entry.shortage.lines}</b>
                      </span>
                      <span className="pos-day-stat is-total">
                        <small>Pedido</small>
                        <b>{order?.total != null ? formatMoney(order.total) : "—"}</b>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="pos-day-stat">
                        <small>Renglones</small>
                        <b>{entry.shortage.lines}</b>
                      </span>
                      <span className="pos-day-stat">
                        <small>Bidones</small>
                        <b>{entry.shortage.bidones}</b>
                      </span>
                      <span className="pos-day-stat">
                        <small>Empaques</small>
                        <b>{entry.shortage.packages}</b>
                      </span>
                    </>
                  )}
                </span>
                <span className="restock-branch-action" onClick={(event) => event.stopPropagation()}>
                  {action ?? (
                    <Tooltip title="Abrir la sucursal">
                      <ArrowRight size={18} className="pos-branch-go" />
                    </Tooltip>
                  )}
                </span>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
