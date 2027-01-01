"use client";

import {
  FormEvent,
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Ban,
  Copy,
  Droplets,
  Printer,
  Receipt,
  Search,
  Settings,
  ClipboardList,
  ShoppingCart,
  Store,
  Tag,
  Trash2,
  UserRound,
  Wifi,
  WifiOff,
  MonitorDown,
  CloudOff,
  CloudUpload,
  TriangleAlert,
  Undo2,
  DoorClosed,
  Truck,
  Ellipsis,
  Factory,
} from "lucide-react";
import { Menu, MenuItem, ListItemIcon, ListItemText } from "@mui/material";
import { httpClient, getApiErrorMessage } from "@/services/http-client";
import { useAuthStore } from "@/stores/auth.store";
import { usePermissions } from "@/lib/permissions";
import { useRealtime } from "@/components/realtime/RealtimeProvider";
import { usePosStore } from "@/stores/pos.store";
import { usePosShortcuts } from "@/hooks/usePosShortcuts";
import { useStoreDay } from "@/hooks/useStoreDay";
import { PosCloseStoreConfirm, PosStoreDayGate } from "@/components/pos/PosStoreDayGate";
import { PosWeeklySurveyGate } from "@/components/pos/PosWeeklySurveyGate";
import { PosRestockNotice, useRestockNotice } from "@/components/pos/PosRestockNotice";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { usePosOffline } from "@/hooks/usePosOffline";
import { posSync } from "@/lib/pos-offline/sync";
import { buildLocalSale, buildSaleEvent } from "@/lib/pos-offline/sale-event";
import {
  nextFolio,
  nextReturnFolio,
  readMeta,
  findSaleByEvent,
  saveSale,
  type LocalSale,
} from "@/lib/pos-offline/store";
import { buildCustomerReturn, type CustomerReturnTicket } from "@/lib/pos/customer-return";
import { formatMoney, formatQuantity } from "@/lib/format-money";
import { businessStamp } from "@/lib/business-time";
import {
  deliveryContainers,
  lineFromBulk,
  lineFromProduct,
  priceTicket,
  salePayload,
  type PosLine,
} from "@/lib/pos/ticket";
import { bulkBreakdownParts } from "@/lib/pos/bulk-breakdown";
import {
  detectPrintAgent,
  loadPrintAgentConfig,
  printRaw,
  type PrintAgentConfig,
} from "@/lib/print/print-agent-client";
import {
  buildCustomerReturnEscPos,
  buildFactoryReturnEscPos,
  buildTicketEscPos,
} from "@/lib/print/escpos";
import { rasterizeLogo } from "@/lib/print/logo-raster";
import { PosQuantityDialog } from "@/components/pos/PosQuantityDialog";
import { PosSearchDialog } from "@/components/pos/PosSearchDialog";
import {
  PosCodeSuggestions,
  usePosSuggestions,
  type PosSuggestion,
} from "@/components/pos/PosCodeSuggestions";
import { PosCustomerDialog } from "@/components/pos/PosCustomerDialog";
import {
  PosChargeDialog,
  type PosChargeParams,
} from "@/components/pos/PosChargeDialog";
import { PosDaySalesDialog } from "@/components/pos/PosDaySalesDialog";
import { PosTicketSheet } from "@/components/pos/PosTicketSheet";
import { PosFactoryReturnDialog } from "@/components/pos/PosFactoryReturnDialog";
import { FactoryReturnSheet } from "@/components/pos/FactoryReturnSheet";
import {
  PosCustomerReturnDialog,
  type CustomerReturnRequest,
} from "@/components/pos/PosCustomerReturnDialog";
import { CustomerReturnSheet } from "@/components/pos/CustomerReturnSheet";
import { PosDeliveryDialog } from "@/components/pos/PosDeliveryDialog";
import {
  CONTAINER_UNIT_PRICE,
  PRICING_TIERS,
  POS_PAYMENT_METHODS,
  POS_RETURNABLE_CONTAINER_ITEM_NAME,
  isPaidOnDelivery,
  posPaymentMethodLabel,
} from "@glamouroso/shared/constants";
import { POS_CLOCK_SKEW_WARN_MS } from "@glamouroso/shared/pos-sync";
import { DEFAULT_TICKET_SETTINGS, isAdminRole, type RestockTruckNotice, type WeeklySurveyAnswers, type WeeklySurveyStatus } from "@glamouroso/shared";
import type {
  PosCatalog,
  PosCatalogLine,
  PosCatalogProduct,
  PosSale,
  PosSession,
} from "@/types";
import type { Customer, FactoryReturn } from "@/types";
import { toast } from "sonner";

type DialogName =
  | "search"
  | "stock"
  | "customer"
  | "charge"
  | "daySales"
  | "return"
  | "delivery"
  | "customerReturn"
  | null;
type QuantityIntent =
  | { mode: "multi" }
  | { mode: "editLine"; key: string; allowDecimals: boolean; current: number }
  | { mode: "bulk"; line: PosCatalogLine };

/** Los 7 primeros caracteres del commit del deploy (fijado en `next.config.ts`). */
const POS_COMMIT = (process.env.NEXT_PUBLIC_BUILD_ID ?? "dev").slice(0, 7);
/** v1.0.N, calculada en `next.config.ts`; si no se pudo calcular, el commit. */
const POS_VERSION = process.env.NEXT_PUBLIC_POS_VERSION || `Versión ${POS_COMMIT}`;
const POS_VERSION_TITLE = process.env.NEXT_PUBLIC_BUILD_TIME
  ? `Publicada el ${new Date(process.env.NEXT_PUBLIC_BUILD_TIME).toLocaleString("es-MX", { timeZone: "America/Mexico_City" })} · commit ${POS_COMMIT}`
  : `Commit ${POS_COMMIT}`;

export default function PosPage() {
  const user = useAuthStore((s) => s.user);
  const { can } = usePermissions();
  const { subscribe, connectionState } = useRealtime();
  const pwa = usePwaInstall();

  const {
    session,
    catalog,
    tickets,
    activeTicketId,
    selectedLineKey,
    lastSale,
    setSession,
    setCatalog,
    setLastSale,
    newTicket,
    openReturnTicket,
    openDeliveryTicket,
    closeTicket,
    selectTicket,
    updateTicket,
    addOrIncrement,
    addLine,
    updateLine,
    removeLine,
    selectLine,
    clearActiveTicket,
    finishActiveTicket,
  } = usePosStore();

  const ticket =
    tickets.find((row) => row.id === activeTicketId) ?? tickets[0]!;
  const isReturn = ticket.kind === "return";
  const isDelivery = ticket.kind === "delivery";
  const codeRef = useRef<HTMLInputElement>(null);
  /** Versión del catálogo que ya tiene la caja: si no cambió, no se transfiere. */
  const catalogVersionRef = useRef<string | null>(null);
  const [code, setCode] = useState("");
  /** Texto con el que abre el buscador, para no perder lo ya escrito. */
  const [searchTerm, setSearchTerm] = useState("");
  const [dialog, setDialog] = useState<DialogName>(null);
  /**
   * Para qué se abrió el diálogo de cliente: `F8` solo lo asigna; `F12` lo
   * pide antes de cobrar y, elegido, sigue directo al cobro.
   */
  const [customerIntent, setCustomerIntent] = useState<"assign" | "charge">(
    "assign",
  );
  const [quantityIntent, setQuantityIntent] = useState<QuantityIntent | null>(
    null,
  );
  const [charging, setCharging] = useState(false);
  /** Overlay tras cobrar: el cambio si fue efectivo, o "cobrado con tarjeta/transferencia". */
  const [successChange, setSuccessChange] = useState<{
    change: number;
    total: number;
    paymentMethod: PosSale["paymentMethod"];
  } | null>(null);
  const [printConfig, setPrintConfig] = useState<PrintAgentConfig>(
    loadPrintAgentConfig(),
  );
  const [printerOnline, setPrinterOnline] = useState(false);
  const [sheetSale, setSheetSale] = useState<PosSale | null>(null);
  /** La hoja de respaldo también tiene que decir que es reimpresión. */
  const [sheetReprint, setSheetReprint] = useState(false);
  const [sheetReturn, setSheetReturn] = useState<FactoryReturn | null>(null);
  const [sheetCustomerReturn, setSheetCustomerReturn] = useState<CustomerReturnTicket | null>(null);
  /** Folio con el que abre la devolución de cliente ("Devolver" en Ventas del día). */
  const [customerReturnTicket, setCustomerReturnTicket] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  /** Overlay tras devolver: cuánto entregarle al cliente y por dónde. */
  const [successRefund, setSuccessRefund] = useState<{
    total: number;
    paymentMethod: PosSale["paymentMethod"];
  } | null>(null);
  const [clock, setClock] = useState("");
  /**
   * El servidor contestó que este usuario no tiene sucursal: la caja no puede
   * cobrar ni subir nada. Es configuración del usuario, no falta de internet.
   */
  const [noBranch, setNoBranch] = useState(false);
  const [closeStoreOpen, setCloseStoreOpen] = useState(false);
  /** Menú "Más" de la barra superior: lo que se usa poco (configuración, devolución a fábrica). */
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
  /**
   * Apertura y cierre de tienda: sin "Abrir tienda" la caja no cobra, y después
   * de "Cerré la tienda" tampoco hasta reabrir o hasta mañana. Un usuario sin
   * sucursal (admin revisando la caja) no registra nada.
   */
  const storeDay = useStoreDay(session?.storeDay);
  const storeLocked = Boolean(session?.branch.code) && !noBranch && storeDay.loaded && storeDay.status !== "open";
  /**
   * Encuesta de los lunes (2026-12-20): ya con la tienda abierta, el lunes la
   * caja no cobra hasta que alguna caja de la sucursal la conteste. Solo la
   * pide la sesión fresca del servidor: sin red la caja sigue cobrando (no hay
   * a dónde mandarla) y la pide la próxima vez que abra con red.
   */
  const [weeklySurvey, setWeeklySurvey] = useState<WeeklySurveyStatus | null>(null);
  /** Fábrica ya envió el pedido de la sucursal: franja para que preparen bidón y devolución. */
  const [restockNotice, setRestockNotice] = useState<RestockTruckNotice | null>(null);
  const restockAlert = useRestockNotice(restockNotice);
  const surveyLocked =
    Boolean(session?.branch.code) && !noBranch && !storeLocked && storeDay.status === "open" && weeklySurvey?.pending === true;
  /** Algo tapa la caja (tienda sin abrir o encuesta del lunes): no se cobra. */
  const salesLocked = storeLocked || surveyLocked;

  /**
   * La caja escribe en la PC primero y sube después, con o sin internet.
   *
   * Arranca con lo que quedó guardado —catálogo, sesión, cola— así que abre y
   * cobra aunque el servidor no conteste, y aunque la PC se haya reiniciado.
   */
  const offline = usePosOffline({
    onCatalog: setCatalog,
    onSession: (saved) => {
      // Solo mientras no haya llegado la sesión fresca del servidor.
      if (!usePosStore.getState().session) setSession(saved);
    },
  });
  const {
    status: syncStatus,
    storageReady,
    restored,
    backup,
    persistSession,
  } = offline;

  /**
   * La caja cobra; no informa.
   *
   * Existencias y ventas del día son datos de la empresa, no del mostrador: el
   * perfil Cajero no trae `posInventory` ni `posReports`, así que no ve la
   * columna Existencia, ni F3, ni F4. El Back tampoco se los manda. Un
   * administrador que abra `/pos` sí los ve, por el bypass del rol.
   */
  const canSeeStock = can("posInventory", "view");
  const canSeeDaySales = can("posReports", "view");
  /**
   * Devolución a fábrica (menú "Más"): una pestaña que se captura como una venta pero
   * que F12 registra en vez de cobrar. Sin cliente, sin mayoreo, sin dinero.
   */
  const canReturn = can("posReturns", "create");
  /**
   * Venta a domicilio: la puede hacer cualquiera que cobre. Se captura como una
   * venta, pero la surte la fábrica (no descuenta existencias) y crea un pedido
   * del CRM con el cliente y su domicilio. Necesita red.
   */
  const canDeliver = can("pos", "create");
  /**
   * Devolución de cliente (F2): de un ticket de esta sucursal, hasta 7 días
   * después (un administrador, cualquiera). Funciona sin red, como el cobro.
   */
  const canCustomerReturn = can("posCustomerReturns", "create");
  const isAdmin = isAdminRole(user?.role);

  useEffect(() => {
    catalogVersionRef.current = catalog?.version ?? null;
  }, [catalog?.version]);

  const ticketSettings = session?.ticketSettings ?? DEFAULT_TICKET_SETTINGS;
  const walkInName = session?.walkInCustomerName ?? "Mostrador";
  const totals = useMemo(
    () => priceTicket(ticket.lines, catalog),
    [ticket.lines, catalog],
  );
  /**
   * Venta a domicilio: los bidones se cobran aparte, como en un pedido del CRM
   * (1 por producto de 20 L). El servidor agrega el mismo renglón al ticket.
   */
  const containers = useMemo(
    () =>
      isDelivery
        ? deliveryContainers(ticket.lines, catalog)
        : { count: 0, fee: 0 },
    [isDelivery, ticket.lines, catalog],
  );
  const total = useMemo(
    () =>
      Math.max(
        0,
        Math.round((totals.subtotal + containers.fee - ticket.discount) * 100) /
          100,
      ),
    [totals.subtotal, containers.fee, ticket.discount],
  );

  const focusCode = useCallback(() => {
    window.setTimeout(() => codeRef.current?.focus(), 30);
  }, []);

  /** Sesión y catálogo de la sucursal del cajero. */
  /**
   * Sesión de la sucursal. Si el servidor no contesta no se avisa con un error
   * rojo: la caja ya abrió con la sesión guardada y el cajero está atendiendo.
   */
  const loadSession = useCallback(async () => {
    try {
      const data = await httpClient.get<PosSession>("/pos/session");
      setSession(data);
      setLastSale(data.lastSale ?? null);
      setWeeklySurvey(data.weeklySurvey ?? null);
      setRestockNotice(data.restockNotice ?? null);
      setNoBranch(false);
      await persistSession(data);
    } catch (error) {
      // 400 = usuario sin sucursal fija (típicamente un admin): hay que decirlo.
      // Sin red la caja sigue con la sesión que guardó la última vez.
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      if (status === 400) setNoBranch(true);
    }
    // `persistSession` es estable; depender del objeto `offline` entero volvía a
    // crear esta función en cada render y relanzaba el efecto que la llama.
  }, [setSession, setLastSale, persistSession]);

  /**
   * Catálogo: se pide solo si cambió, y lo que llega se guarda en la PC. Es lo
   * que la caja usa para cobrar cuando no hay a quién preguntarle un precio.
   */
  const loadCatalog = useCallback(async () => {
    await posSync.refreshOfflineData(catalogVersionRef.current);
  }, []);

  useEffect(() => {
    void loadSession();
    void loadCatalog();
  }, [loadSession, loadCatalog]);

  // La caja se queda abierta todo el día: cada 5 minutos (y al volver a la
  // ventana) vuelve a preguntar la sesión, para que la encuesta del lunes
  // aparezca aunque la PC venga prendida desde antes.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void loadSession();
    };
    const timer = window.setInterval(refresh, 5 * 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loadSession]);

  useEffect(() => {
    const tick = () =>
      setClock(
        new Date().toLocaleTimeString("es-MX", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  /** Estado del Conector de impresión: se refleja en la barra superior. */
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const status = await detectPrintAgent(printConfig);
      if (!cancelled)
        setPrinterOnline(status.online && Boolean(printConfig.printerName));
    };
    void check();
    const timer = window.setInterval(check, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [printConfig]);

  // Otra caja de la misma sucursal cobró: la existencia del catálogo cambió.
  useEffect(() => {
    const unsubscribe = subscribe((event) => {
      if (
        event.type === "pos_sales_changed" &&
        event.branchId === session?.branch.id
      ) {
        void loadCatalog();
      }
    });
    return unsubscribe;
  }, [subscribe, session?.branch.id, loadCatalog]);

  // Fábrica envió (o la oficina recibió) el pedido de esta sucursal: se vuelve a
  // pedir la sesión, que dice si hay que avisar. Con espera corta porque preparar
  // un pedido puede mandar muchas señales seguidas.
  useEffect(() => {
    let timer: number | undefined;
    const unsubscribe = subscribe((event) => {
      if (event.type !== "restock_orders_changed" || event.branchId !== session?.branch.id) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void loadSession(), 1_500);
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [subscribe, session?.branch.id, loadSession]);

  useEffect(() => {
    focusCode();
  }, [activeTicketId, focusCode]);

  // ---- Altas de partidas ----

  const tier = ticket.customerTier;

  const addProduct = useCallback(
    (product: PosCatalogProduct, quantity = 1) => {
      addOrIncrement(lineFromProduct(product, tier, quantity));
      focusCode();
    },
    [addOrIncrement, tier, focusCode],
  );

  /** Un pedido del CRM va por producto del catálogo: la venta a domicilio no lleva litros sueltos. */
  const deliveryRejectsLiters = useCallback(() => {
    toast.info("La venta a domicilio no lleva litros sueltos: agrega el envase (garrafa, bidón).");
  }, []);

  const addBulk = useCallback(
    (line: PosCatalogLine, liters: number) => {
      if (usePosStore.getState().activeTicket().kind === "delivery") {
        deliveryRejectsLiters();
        return;
      }
      addLine(lineFromBulk(line, liters));
      focusCode();
    },
    [addLine, focusCode, deliveryRejectsLiters],
  );

  /**
   * Un código es lo que escribe el lector: dígitos, y a veces guiones. Si el
   * cajero teclea algo con letras está buscando por nombre, así que se va
   * directo al buscador en vez de fallar con "código no encontrado".
   */
  const looksLikeCode = (value: string) => /^[0-9][0-9-]*$/.test(value);

  const lookupCode = useCallback(
    async (raw: string, quantity = 1) => {
      const clean = raw.trim();
      if (!clean) return;

      const local = catalog?.products.find(
        (product) =>
          product.barcode === clean ||
          product.sku === clean ||
          product.posId === clean,
      );
      if (local) {
        addProduct(local, quantity);
        setCode("");
        return;
      }

      // Nombre o marca: abrir el buscador YA con esa búsqueda hecha.
      if (!looksLikeCode(clean)) {
        setSearchTerm(clean);
        setDialog("search");
        return;
      }

      try {
        const product = await httpClient.get<PosCatalogProduct>(
          "/pos/products/lookup",
          {
            code: clean,
          },
        );
        addProduct(product, quantity);
        setCode("");
      } catch {
        // Código que no existe: se avisa y se ofrece el buscador con el texto.
        toast.error(`Sin producto con el código ${clean}`);
        setSearchTerm(clean);
        setDialog("search");
      }
    },
    [catalog, addProduct],
  );

  function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void lookupCode(code);
  }

  // ---- Sugerencias al escribir (3+ letras) ----

  const suggestions = usePosSuggestions(catalog, code);
  /** Fila resaltada con las flechas; -1 = ninguna, para que Enter busque el código exacto. */
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  /** ESC oculta la lista hasta que el cajero vuelva a escribir. */
  const [suggestionsHidden, setSuggestionsHidden] = useState(false);
  const showSuggestions =
    dialog === null && !suggestionsHidden && suggestions.length > 0;

  const pickSuggestion = useCallback(
    (item: PosSuggestion) => {
      setCode("");
      setActiveSuggestion(-1);
      if (item.kind === "product") {
        addProduct(item.product);
      } else {
        setQuantityIntent({ mode: "bulk", line: item.line });
      }
    },
    [addProduct],
  );

  function onCodeChange(value: string) {
    setCode(value);
    setActiveSuggestion(-1);
    setSuggestionsHidden(false);
  }

  function onCodeKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!showSuggestions) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveSuggestion((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveSuggestion((index) =>
        index <= 0 ? suggestions.length - 1 : index - 1,
      );
    } else if (event.key === "Escape") {
      event.preventDefault();
      setSuggestionsHidden(true);
      setActiveSuggestion(-1);
    } else if (event.key === "Enter" && activeSuggestion >= 0) {
      // Con una fila resaltada, Enter la agrega en vez de mandar el formulario.
      event.preventDefault();
      pickSuggestion(suggestions[activeSuggestion]);
    }
  }

  // ---- Acciones del ticket ----

  const selectedLine =
    ticket.lines.find((row) => row.key === selectedLineKey) ?? null;

  const toggleWholesale = useCallback(() => {
    if (!selectedLine) {
      toast.info("Elige una partida del ticket para cambiarle la lista");
      return;
    }
    if (selectedLine.kind === "liter") {
      toast.info("Los litros sueltos siempre se cobran a mayoreo");
      return;
    }
    updateLine(selectedLine.key, {
      priceTier:
        selectedLine.priceTier === PRICING_TIERS.WHOLESALE
          ? PRICING_TIERS.RETAIL
          : PRICING_TIERS.WHOLESALE,
    });
    focusCode();
  }, [selectedLine, updateLine, focusCode]);

  const deleteSelected = useCallback(() => {
    if (!selectedLine) return;
    removeLine(selectedLine.key);
    focusCode();
  }, [selectedLine, removeLine, focusCode]);

  const openBulkForSelected = useCallback(() => {
    if (isDelivery) {
      deliveryRejectsLiters();
      return;
    }
    // F7: litros sueltos de la línea del producto seleccionado, o de la primera
    // línea que coincida con lo escrito en el campo de código.
    const fromSelected = selectedLine?.lineId
      ? catalog?.lines.find((line) => line.id === selectedLine.lineId)
      : undefined;
    const line =
      fromSelected ?? catalog?.lines.find((row) => row.canSellByLiter);
    if (!line) {
      toast.info(
        "No hay líneas de líquidos configuradas para vender por litro",
      );
      return;
    }
    setQuantityIntent({ mode: "bulk", line });
  }, [selectedLine, catalog, isDelivery, deliveryRejectsLiters]);

  const editQuantity = useCallback(() => {
    if (!selectedLine) {
      toast.info("Elige una partida para cambiarle la cantidad");
      return;
    }
    setQuantityIntent({
      mode: "editLine",
      key: selectedLine.key,
      allowDecimals: selectedLine.kind === "liter",
      current: selectedLine.quantity,
    });
  }, [selectedLine]);

  /**
   * Baja la existencia del catálogo que la caja tiene en memoria.
   *
   * Sin red nadie va a refrescarlo: si no se descuenta aquí, el cajero cobra
   * diez garrafas y `F3` le sigue diciendo que hay las mismas de la mañana.
   * Es una proyección local hasta el siguiente catálogo del servidor, que es la
   * versión buena.
   */
  const deductLocalStock = useCallback(
    (
      lines: {
        lineId: string | null;
        productId: string | null;
        quantity: number;
        litersDeducted: number | null;
      }[],
    ) => {
      const current = usePosStore.getState().catalog;
      if (!current) return;

      const byLine = new Map<string, number>();
      const byProduct = new Map<string, number>();
      for (const line of lines) {
        if (line.lineId) {
          const liters = line.litersDeducted ?? line.quantity;
          byLine.set(line.lineId, (byLine.get(line.lineId) ?? 0) + liters);
        } else if (line.productId) {
          byProduct.set(
            line.productId,
            (byProduct.get(line.productId) ?? 0) + line.quantity,
          );
        }
      }

      setCatalog({
        ...current,
        products: current.products.map((product) => {
          // Un envase de una línea descuenta litros de la línea, no piezas de sí
          // mismo: su existencia se lee del saldo de la línea.
          const fromLine = product.lineId
            ? byLine.get(product.lineId)
            : undefined;
          const fromOwn = byProduct.get(product.id);
          const drop = fromLine ?? fromOwn;
          if (!drop || product.stock == null) return product;
          return { ...product, stock: Number(product.stock) - drop };
        }),
        lines: current.lines.map((line) => {
          const drop = byLine.get(line.id);
          if (!drop || line.stockLiters == null) return line;
          return { ...line, stockLiters: Number(line.stockLiters) - drop };
        }),
      });
    },
    [setCatalog],
  );

  /**
   * Lo que la barra superior dice de la sincronización.
   *
   * El cajero no tiene por qué saber qué es una cola: le importa si sus ventas
   * ya están a salvo y, si no, cuántas faltan y desde cuándo.
   */
  const syncLabel = useMemo(() => {
    const { online, syncing, pendingCount, oldestPendingAt, lastSyncedAt } =
      syncStatus;
    if (syncing && pendingCount)
      return { tone: "warn" as const, text: `Subiendo ${pendingCount}…` };
    if (pendingCount) {
      const since = oldestPendingAt
        ? new Date(oldestPendingAt).toLocaleTimeString("es-MX", {
            hour: "2-digit",
            minute: "2-digit",
          })
        : null;
      return {
        tone: online ? ("warn" as const) : ("off" as const),
        text: `${pendingCount} ${pendingCount === 1 ? "venta" : "ventas"} por subir${since ? ` desde ${since}` : ""}`,
      };
    }
    if (!online) return { tone: "off" as const, text: "Sin conexión" };
    // Hay conexión pero el servidor rechaza la caja: se dice por qué.
    if (noBranch) return { tone: "warn" as const, text: "Usuario sin sucursal" };
    if (syncStatus.lastError) return { tone: "warn" as const, text: syncStatus.lastError };
    const at = lastSyncedAt
      ? new Date(lastSyncedAt).toLocaleTimeString("es-MX", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;
    return { tone: "ok" as const, text: at ? `Al día · ${at}` : "En línea" };
  }, [syncStatus, noBranch]);

  /** El reloj corrido no bloquea nada, pero se avisa: mueve el día del ticket. */
  const clockWarning = useMemo(() => {
    const skew = Math.abs(syncStatus.clockOffsetMs);
    if (skew < POS_CLOCK_SKEW_WARN_MS) return null;
    const hours = Math.round(skew / 3_600_000);
    return hours >= 1
      ? `El reloj de esta computadora está ${hours} ${hours === 1 ? "hora" : "horas"} fuera de hora`
      : `El reloj de esta computadora está ${Math.round(skew / 60_000)} minutos fuera de hora`;
  }, [syncStatus.clockOffsetMs]);

  /**
   * Cerrar la caja con ventas sin subir es perder dinero si alguien limpia el
   * navegador antes de que vuelva la red. Se avisa, aunque Chrome muestre su
   * propio texto.
   */
  useEffect(() => {
    if (!syncStatus.pendingCount) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [syncStatus.pendingCount]);

  /** Este navegador no puede guardar ventas: hay que decirlo antes del primer cobro. */
  useEffect(() => {
    if (storageReady === false) {
      toast.error(
        "Esta ventana no puede guardar las ventas de la caja. Ábrela en Chrome, fuera del modo privado.",
        { duration: Infinity },
      );
    }
  }, [storageReady]);

  useEffect(() => {
    if (restored) {
      toast.warning(
        "Se recuperaron ventas pendientes del Conector de impresión. Revisa que el total del día cuadre.",
      );
    }
  }, [restored]);

  // ---- Impresión ----

  /**
   * "Por dónde salió el ticket" solo tiene sentido para un ticket que el
   * servidor conoce. Un ticket recién cobrado sin red todavía no existe allá,
   * así que marcar su impresión sería un 404 por cada venta.
   */
  const markPrinted = useCallback(async (sale: PosSale, target: string) => {
    const local = await findSaleByEvent(sale.id);
    if (local && !local.serverId) return;
    await httpClient
      .post(`/pos/sales/${local?.serverId ?? sale.id}/printed`, { target })
      .catch(() => null);
  }, []);

  const printSale = useCallback(
    async (sale: PosSale, reprint = false) => {
      if (printConfig.printerName && printerOnline) {
        try {
          // El logo se rasteriza una vez y queda memorizado: la térmica no
          // entiende PNG. Si no se puede (sin CORS, sin red), el ticket sale igual.
          const logo =
            ticketSettings.logoPosition !== "none"
              ? await rasterizeLogo(
                  ticketSettings.logoUrl,
                  ticketSettings.paperWidthMm,
                )
              : null;
          await printRaw(
            printConfig,
            buildTicketEscPos(sale, ticketSettings, {
              reprint,
              openDrawer: true,
              logo,
              walkInCustomerName: walkInName,
            }),
          );
          void markPrinted(sale, "agent");
          return;
        } catch (error) {
          toast.error(
            `${getApiErrorMessage(error, "La impresora no respondió")}. Se abrirá el diálogo del navegador.`,
          );
        }
      }
      // Respaldo: hoja térmica por el diálogo del navegador.
      setSheetReturn(null);
      setSheetCustomerReturn(null);
      setSheetReprint(reprint);
      setSheetSale(sale);
      window.setTimeout(() => {
        window.print();
        void markPrinted(sale, "browser");
      }, 150);
    },
    [printConfig, printerOnline, ticketSettings, walkInName, markPrinted],
  );

  /** Ticket de devolución: dos ejemplares marcados, por el conector o el navegador. */
  const printFactoryReturn = useCallback(
    async (ret: FactoryReturn) => {
      if (printConfig.printerName && printerOnline) {
        try {
          await printRaw(printConfig, buildFactoryReturnEscPos(ret, ticketSettings));
          return;
        } catch (error) {
          toast.error(
            `${getApiErrorMessage(error, "La impresora no respondió")}. Se abrirá el diálogo del navegador.`,
          );
        }
      }
      setSheetSale(null);
      setSheetCustomerReturn(null);
      setSheetReturn(ret);
      window.setTimeout(() => window.print(), 150);
    },
    [printConfig, printerOnline, ticketSettings],
  );

  /** Devolución de cliente: dos ejemplares (cliente y sucursal); abre el cajón si es efectivo. */
  const printCustomerReturn = useCallback(
    async (ret: CustomerReturnTicket) => {
      if (printConfig.printerName && printerOnline) {
        try {
          await printRaw(
            printConfig,
            buildCustomerReturnEscPos(ret, ticketSettings, {
              openDrawer: true,
              walkInCustomerName: walkInName,
            }),
          );
          return;
        } catch (error) {
          toast.error(
            `${getApiErrorMessage(error, "La impresora no respondió")}. Se abrirá el diálogo del navegador.`,
          );
        }
      }
      setSheetSale(null);
      setSheetReturn(null);
      setSheetCustomerReturn(ret);
      window.setTimeout(() => window.print(), 150);
    },
    [printConfig, printerOnline, ticketSettings, walkInName],
  );

  /**
   * Registra una devolución de cliente como el cobro: en la PC primero, con
   * folio de la caja, y la sube la cola. No espera al servidor, así que
   * funciona sin red mientras el ticket esté guardado aquí.
   */
  const registerCustomerReturn = useCallback(
    async (request: CustomerReturnRequest) => {
      if (salesLocked) {
        toast.error(surveyLocked ? "Contesta la encuesta del lunes antes de hacer una devolución." : "Abre la tienda antes de hacer una devolución.");
        return;
      }
      if (storageReady === false) {
        toast.error(
          "Este navegador no puede guardar las devoluciones. Abre la caja en Chrome, fuera de una ventana privada.",
        );
        return;
      }
      if (!session?.branch.code) {
        toast.error("La caja todavía no sabe de qué sucursal es. Espera a que abra.");
        return;
      }
      setReturning(true);
      try {
        const returnedAt = new Date();
        const returnNumber = await nextReturnFolio(session.branch.code, businessStamp(returnedAt));
        const eventId = crypto.randomUUID();
        const { event, record, ticket: paper, total: refunded } = buildCustomerReturn(
          {
            sale: request.sale,
            rows: request.rows,
            selections: request.selections,
            returnNumber,
            returnedAt,
            notes: request.notes,
            recordedOffline: !posSync.getStatus().online,
            serverSaleId: request.serverSaleId,
          },
          eventId,
        );
        const printable: CustomerReturnTicket = {
          ...paper,
          branch: { code: session.branch.code, name: session.branch.name },
          cashierName: session.cashier.name,
        };

        // Lo devuelto se anota junto al ticket: la caja no deja devolver dos
        // veces lo mismo aunque no haya red para preguntarle al servidor.
        const sale = request.sale;
        const stored: LocalSale = request.local ?? {
          localId: `srv-${sale.id}`,
          eventId: `srv-${sale.id}`,
          ticketNumber: sale.ticketNumber,
          soldAt: sale.soldAt,
          total: Number(sale.total),
          paymentMethod: sale.paymentMethod,
          amountTendered: Number(sale.amountTendered),
          changeAmount: Number(sale.changeAmount),
          itemsCount: Number(sale.itemsCount),
          customerName: sale.customer?.name ?? null,
          cashierName: sale.cashier?.name ?? null,
          status: "completed",
          recordedOffline: Boolean(sale.recordedOffline),
          serverId: sale.id,
          syncStatus: "synced",
          sale,
        };
        await saveSale({ ...stored, returns: [...(stored.returns ?? []), record] });
        await posSync.push(event);
        void backup();

        setDialog(null);
        setCustomerReturnTicket(null);
        setSuccessRefund({ total: refunded, paymentMethod: sale.paymentMethod });
        window.setTimeout(() => setSuccessRefund(null), 3200);
        toast.success(`Devolución ${returnNumber} registrada`);
        void printCustomerReturn(printable);
        void loadCatalog();
        focusCode();
      } catch (error) {
        toast.error(getApiErrorMessage(error, "No se pudo guardar la devolución en esta computadora"));
      } finally {
        setReturning(false);
      }
    },
    [salesLocked, surveyLocked, storageReady, session, backup, printCustomerReturn, loadCatalog, focusCode],
  );

  const openCustomerReturn = useCallback((ticketNumber: string | null = null) => {
    setCustomerReturnTicket(ticketNumber);
    setDialog("customerReturn");
  }, []);

  /** La devolución quedó registrada: imprime, baja la existencia local y cierra la pestaña. */
  const onReturnRegistered = useCallback(
    (ret: FactoryReturn) => {
      setDialog(null);
      deductLocalStock(totals.lines);
      closeTicket(ticket.id);
      toast.success(`Devolución ${ret.folio} registrada`);
      void printFactoryReturn(ret);
      void loadCatalog();
      focusCode();
    },
    [deductLocalStock, totals.lines, closeTicket, ticket.id, printFactoryReturn, loadCatalog, focusCode],
  );

  // ---- Cobro ----

  /**
   * F12: antes de cobrar se pide el cliente. Con teléfono registrado basta
   * ese dato; si no existe, se registra ahí mismo (nombre y teléfono como
   * mínimo). Un ticket que ya trae cliente va directo al cobro.
   */
  const startCharge = useCallback(() => {
    if (!ticket.lines.length) return;
    // Venta a domicilio: cliente y domicilio son obligatorios (van al pedido).
    if (ticket.kind === "delivery") {
      setDialog(ticket.customerId && ticket.delivery ? "charge" : "delivery");
      return;
    }
    if (ticket.customerId) {
      setDialog("charge");
      return;
    }
    setCustomerIntent("charge");
    setDialog("customer");
  }, [ticket.lines.length, ticket.customerId, ticket.kind, ticket.delivery]);

  /**
   * Cobra una venta a domicilio. A diferencia del cobro de mostrador va directo
   * al servidor (el pedido del CRM y el domicilio viven allá): sin red no se
   * cobra y el ticket se queda en su pestaña. El folio lo sigue poniendo la
   * caja, y la misma clave al reintentar devuelve el mismo ticket. No baja la
   * existencia local: la mercancía la surte la fábrica.
   */
  const chargeDelivery = useCallback(
    async ({ paymentMethod, amountTendered, print, notes }: PosChargeParams) => {
      if (!session?.branch.code) return;
      if (!ticket.customerId || !ticket.delivery) {
        setDialog("delivery");
        return;
      }
      setCharging(true);
      try {
        const idempotencyKey = ticket.idempotencyKey ?? crypto.randomUUID();
        if (!ticket.idempotencyKey) updateTicket(ticket.id, { idempotencyKey });
        const ticketNumber = await nextFolio(session.branch.code, businessStamp(new Date()));
        const sale = await httpClient.post<PosSale>("/pos/home-deliveries", {
          idempotencyKey,
          ticketNumber,
          customerId: ticket.customerId,
          customerLocationId: ticket.delivery.customerLocationId,
          deliveryNotes: ticket.delivery.notes || null,
          items: salePayload(ticket.lines),
          discount: ticket.discount,
          paymentMethod,
          amountTendered,
          notes: notes || null,
        });

        setDialog(null);
        setLastSale(sale);
        setSuccessChange({
          change: Number(sale.changeAmount),
          total: Number(sale.total),
          paymentMethod: sale.paymentMethod,
        });
        window.setTimeout(() => setSuccessChange(null), 2600);
        closeTicket(ticket.id);
        const done = isPaidOnDelivery(sale.paymentMethod)
          ? "Venta a domicilio registrada, se cobra al entregar"
          : "Venta a domicilio cobrada";
        toast.success(
          sale.deliveryOrder ? `${done}: pedido ${sale.deliveryOrder.orderNumber}` : done,
        );
        if (print) void printSale(sale);
        focusCode();
      } catch (error) {
        toast.error(
          getApiErrorMessage(
            error,
            "No se pudo cobrar la venta a domicilio. Necesita internet: revisa la conexión y vuelve a intentar.",
          ),
        );
      } finally {
        setCharging(false);
      }
    },
    [session, ticket, updateTicket, setLastSale, closeTicket, printSale, focusCode],
  );

  /**
   * Cobra: escribe el ticket en la PC, imprime y lo encola para subir.
   *
   * No espera al servidor. El folio lo pone la caja, los precios son los que
   * están en pantalla y la hora es la del mostrador, así que el cobro tarda lo
   * mismo con internet que sin él y el papel que se lleva el cliente siempre
   * coincide con lo que acabará en el sistema.
   */
  const charge = useCallback(
    async ({
      paymentMethod,
      amountTendered,
      print,
      notes,
    }: PosChargeParams) => {
      if (!ticket.lines.length) return;
      if (salesLocked) {
        toast.error(surveyLocked ? "Contesta la encuesta del lunes antes de cobrar." : "Abre la tienda antes de cobrar.");
        return;
      }
      if (storageReady === false) {
        toast.error(
          "Este navegador no puede guardar las ventas. Abre la caja en Chrome, fuera de una ventana privada.",
        );
        return;
      }
      if (!session?.branch.code) {
        toast.error(
          "La caja todavía no sabe de qué sucursal es. Espera a que abra.",
        );
        return;
      }
      if (ticket.kind === "delivery") {
        await chargeDelivery({ paymentMethod, amountTendered, print, notes });
        return;
      }

      setCharging(true);
      try {
        const soldAt = new Date();
        const meta = await readMeta();
        const ticketNumber = await nextFolio(
          session.branch.code,
          businessStamp(soldAt),
        );
        const eventId = ticket.idempotencyKey ?? crypto.randomUUID();

        const input = {
          ticketNumber,
          soldAt,
          lines: totals.lines,
          subtotal: totals.subtotal,
          discount: ticket.discount,
          total,
          paymentMethod,
          amountTendered,
          itemsCount: totals.itemsCount,
          notes: notes || null,
          customerId: ticket.customerId,
          localCustomer: null,
          customerName: ticket.customerName,
          session,
          catalogVersion: catalog?.version ?? null,
          recordedOffline: !posSync.getStatus().online,
          clockOffsetMs: meta.clockOffsetMs,
        };

        const localSale = buildLocalSale(input, eventId);
        await posSync.push(buildSaleEvent(input, eventId), localSale);
        void backup();

        setDialog(null);
        setLastSale(localSale.sale);
        setSuccessChange({
          change: localSale.changeAmount,
          total: localSale.total,
          paymentMethod: localSale.sale.paymentMethod,
        });
        window.setTimeout(() => setSuccessChange(null), 2600);
        finishActiveTicket();
        if (print) void printSale(localSale.sale);
        focusCode();
        // La existencia del catálogo local baja con la venta: el siguiente
        // ticket ya tiene que ver el saldo correcto aunque no haya red.
        deductLocalStock(totals.lines);
      } catch (error) {
        toast.error(
          getApiErrorMessage(
            error,
            "No se pudo guardar la venta en esta computadora",
          ),
        );
      } finally {
        setCharging(false);
      }
    },
    [
      ticket,
      totals,
      total,
      session,
      catalog?.version,
      storageReady,
      salesLocked,
      surveyLocked,
      backup,
      setLastSale,
      finishActiveTicket,
      printSale,
      focusCode,
      deductLocalStock,
      chargeDelivery,
    ],
  );

  // ---- Flechas: mover la selección y ajustar cantidad ----

  /**
   * Las flechas solo manejan el ticket cuando el campo de código está vacío.
   * Con algo escrito ahí, el cursor manda: el cajero está corrigiendo un código
   * y no debe perder el texto porque una flecha se lo llevó al grid.
   */
  const arrowsControlGrid = code.trim() === "";

  /**
   * Se lee el estado del store en el momento de aplicar, no el del render: dos
   * pulsaciones rápidas (o la tecla sostenida) ocurren antes de que React
   * vuelva a pintar, y con el valor congelado del render la segunda se perdía.
   */
  const moveSelection = useCallback((delta: number) => {
    const state = usePosStore.getState();
    const current = state.activeTicket();
    if (!current.lines.length) return;
    const index = current.lines.findIndex(
      (row) => row.key === state.selectedLineKey,
    );
    const next =
      index < 0
        ? delta > 0
          ? 0
          : current.lines.length - 1
        : Math.min(current.lines.length - 1, Math.max(0, index + delta));
    state.selectLine(current.lines[next]!.key);
  }, []);

  /**
   * Suma o resta una unidad a la fila seleccionada. En litros el paso es de un
   * litro; al llegar a cero la partida se quita, que es lo que espera quien
   * está corrigiendo una captura.
   */
  const bumpQuantity = useCallback((delta: number) => {
    const state = usePosStore.getState();
    const current = state.activeTicket();
    const line =
      current.lines.find((row) => row.key === state.selectedLineKey) ??
      current.lines.at(-1);
    if (!line) return;
    const next = Math.round((line.quantity + delta) * 100) / 100;
    if (next <= 0) {
      state.removeLine(line.key);
      return;
    }
    if (line.key !== state.selectedLineKey) state.selectLine(line.key);
    state.updateLine(line.key, { quantity: next });
  }, []);

  // ---- Atajos ----
  const shortcutsEnabled = dialog === null && quantityIntent === null && !salesLocked && !closeStoreOpen;

  usePosShortcuts(
    useMemo(
      () => ({
        // F3 y F4 se registran igual sin permiso, con handler vacío: así la tecla
        // no se le escapa al navegador (F3 abre su buscador) en plena venta.
        F2: () => {
          if (canCustomerReturn) openCustomerReturn();
        },
        F3: () => {
          if (canSeeStock) setDialog("stock");
        },
        F4: () => {
          if (canSeeDaySales) setDialog("daySales");
        },
        F5: () => editQuantity(),
        F6: () => {
          newTicket();
          toast.success("Ticket guardado como pendiente");
        },
        F7: () => openBulkForSelected(),
        F8: () => {
          if (isReturn) return;
          // En la venta a domicilio el cliente va con su domicilio.
          if (isDelivery) {
            setDialog("delivery");
            return;
          }
          setCustomerIntent("assign");
          setDialog("customer");
        },
        F10: () => {
          // Con algo escrito en el código, F10 arranca la búsqueda con ese texto.
          setSearchTerm(code.trim());
          setDialog("search");
        },
        F11: () => {
          if (!isReturn) toggleWholesale();
        },
        F12: () => {
          if (isReturn) {
            if (ticket.lines.length) setDialog("return");
          } else startCharge();
        },
        Insert: () => setQuantityIntent({ mode: "multi" }),
        Delete: () => deleteSelected(),
        // Flechas sobre el ticket: arriba/abajo eligen la fila, derecha/izquierda
        // suman y restan una unidad. Solo con el campo de código vacío.
        ArrowUp: (event) => {
          if (!arrowsControlGrid) return;
          event.preventDefault();
          moveSelection(-1);
        },
        ArrowDown: (event) => {
          if (!arrowsControlGrid) return;
          event.preventDefault();
          moveSelection(1);
        },
        ArrowRight: (event) => {
          if (!arrowsControlGrid) return;
          event.preventDefault();
          bumpQuantity(1);
        },
        ArrowLeft: (event) => {
          if (!arrowsControlGrid) return;
          event.preventDefault();
          bumpQuantity(-1);
        },
        // Un SKU puede traer guion, así que + y - también esperan el campo vacío.
        "+": () => {
          if (arrowsControlGrid) bumpQuantity(1);
        },
        "-": () => {
          if (arrowsControlGrid) bumpQuantity(-1);
        },
      }),
      [
        editQuantity,
        newTicket,
        openBulkForSelected,
        toggleWholesale,
        deleteSelected,
        startCharge,
        ticket.lines.length,
        code,
        canSeeStock,
        canSeeDaySales,
        arrowsControlGrid,
        moveSelection,
        bumpQuantity,
        isReturn,
        isDelivery,
        canCustomerReturn,
        openCustomerReturn,
      ],
    ),
    shortcutsEnabled,
  );

  const canVoid = can("pos", "update");

  return (
    <main className={`pos ${isReturn ? "pos-return-mode" : ""} ${isDelivery ? "pos-delivery-mode" : ""} ${noBranch || restockAlert.visible ? "pos-has-banner" : ""}`}>
      {/* 1. Barra superior */}
      <header className="pos-topbar">
        <span className="pos-brand">
          <Image
            className="pos-logo"
            src="/branding/glamouroso-logo-azul-sobre-blanco.svg"
            alt="Glamouroso"
            width={478}
            height={117}
            priority
          />
          <span className="pos-brand-label">
            Punto de venta
            {/* Para saber de un vistazo (o por AnyDesk) si la caja ya tomó el último deploy. */}
            <span className="pos-version" title={POS_VERSION_TITLE}>
              {POS_VERSION}
            </span>
          </span>
        </span>
        <span className="pos-branch-chip">
          <Store size={13} />
          {session?.branch.code ?? "—"} ·{" "}
          {session?.branch.name ?? "Sin sucursal"}
        </span>
        <div className="pos-topbar-spacer" />
        <div className="pos-topbar-meta">
          <span>
            Le atiende: <strong>{user?.name}</strong>
          </span>
          <span>{clock}</span>
          <span
            className="pos-status"
            title={
              syncStatus.pendingCount
                ? "Ventas cobradas que todavía están en esta computadora"
                : `Conexión ${connectionState}`
            }
          >
            <span
              className={`pos-status-dot ${syncLabel.tone === "ok" ? "" : syncLabel.tone}`}
            />
            {syncLabel.tone === "ok" ? (
              <Wifi size={13} />
            ) : syncStatus.syncing ? (
              <CloudUpload size={13} />
            ) : syncStatus.online ? (
              <CloudUpload size={13} />
            ) : (
              <CloudOff size={13} />
            )}
            <span className="pos-status-text">{syncLabel.text}</span>
          </span>
          {clockWarning ? (
            <span className="pos-status" title={clockWarning}>
              <span className="pos-status-dot warn" />
              <TriangleAlert size={13} />
            </span>
          ) : null}
          <span className="pos-status" title="Conector de impresión">
            <span className={`pos-status-dot ${printerOnline ? "" : "warn"}`} />
            <Printer size={13} />
          </span>
          {/*
            Solo aparece en la PC donde la caja todavía corre en una pestaña: al
            instalarla, Chrome deja de ofrecer el evento y el botón desaparece
            para siempre. Es la vía para que el cajero abra la caja desde el
            escritorio con la G de Glamouroso.
          */}
          {pwa.available && !pwa.installed ? (
            <button
              className="pos-action pos-action-accent"
              onClick={() => {
                void pwa.install().then((outcome) => {
                  if (outcome === "accepted")
                    toast.success("Caja instalada en el escritorio");
                });
              }}
              title={`Instalar la caja como app y dejarla en el ${pwa.target}`}
            >
              <MonitorDown size={14} />
              Instalar en el {pwa.target}
            </button>
          ) : null}
          {/*
            Lo que se usa poco va en "Más": la configuración de la caja y la
            devolución a fábrica (solo cuando llega el transportista). Así en
            la barra de acciones "Devolución" es siempre la del cliente.
          */}
          <button
            className="pos-action"
            onClick={(event) => setMoreAnchor(event.currentTarget)}
            aria-haspopup="menu"
            aria-expanded={Boolean(moreAnchor)}
          >
            <Ellipsis size={14} />
            Más
          </button>
          <Menu
            anchorEl={moreAnchor}
            open={Boolean(moreAnchor)}
            onClose={() => setMoreAnchor(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
          >
            {canReturn ? (
              <MenuItem
                onClick={() => {
                  setMoreAnchor(null);
                  openReturnTicket();
                }}
              >
                <ListItemIcon>
                  <Factory size={16} />
                </ListItemIcon>
                <ListItemText
                  primary="Devolución a fábrica"
                  secondary="Lo roto o echado a perder que se lleva el transportista"
                />
              </MenuItem>
            ) : null}
            {/*
              Pedido a fábrica: solo en las sucursales con "La caja hace su
              pedido a fábrica" (Editar datos de la sucursal en el panel).
            */}
            {session?.branch.cashierRestock && !noBranch ? (
              <MenuItem component={Link} href="/pos/pedido" onClick={() => setMoreAnchor(null)}>
                <ListItemIcon>
                  <ClipboardList size={16} />
                </ListItemIcon>
                <ListItemText primary="Pedido a fábrica" secondary="Revisa, edita y envía el pedido de esta sucursal" />
              </MenuItem>
            ) : null}
            <MenuItem component={Link} href="/pos/configuracion" onClick={() => setMoreAnchor(null)}>
              <ListItemIcon>
                <Settings size={16} />
              </ListItemIcon>
              <ListItemText primary="Configuración" secondary="Impresora y tickets de esta caja" />
            </MenuItem>
          </Menu>
          {session?.branch.code && !noBranch ? (
            <button
              className="pos-action"
              onClick={() => setCloseStoreOpen(true)}
              disabled={storeDay.status !== "open"}
              title="Registrar que la tienda cerró por hoy"
            >
              <DoorClosed size={14} />
              Cerrar tienda
            </button>
          ) : null}
        </div>
      </header>

      {noBranch ? (
        <div className="pos-no-branch" role="alert">
          Tu usuario (<strong>{user?.name}</strong>) no tiene sucursal asignada, así que esta caja no
          puede cobrar ni registrar devoluciones. Entra con el usuario de caja de la sucursal, o
          asígnale una sucursal en Usuarios.
        </div>
      ) : restockAlert.visible ? (
        <PosRestockNotice
          notice={restockAlert.visible}
          onAcknowledge={() => {
            restockAlert.acknowledge();
            focusCode();
          }}
        />
      ) : null}

      {/* 2. Captura */}
      <section className="pos-capture">
        <div className="pos-capture-title">
          {isReturn
            ? "Devolución a fábrica · lo roto o echado a perder que se lleva el transportista"
            : isDelivery
              ? "Venta a domicilio · la surte la fábrica, no sale de la tienda"
              : `Venta · ${ticket.label}`}
        </div>
        <form className="pos-capture-body" onSubmit={submitCode}>
          <label className="pos-code-label" htmlFor="pos-code">
            Código del producto:
          </label>
          <div className="pos-code-wrap">
            <input
              id="pos-code"
              ref={codeRef}
              className="pos-code-input"
              value={code}
              onChange={(event) => onCodeChange(event.target.value)}
              onKeyDown={onCodeKeyDown}
              placeholder="Escanea o teclea el código, o escribe 3 letras del nombre"
              autoComplete="off"
              autoFocus
              role="combobox"
              aria-expanded={showSuggestions}
              aria-controls="pos-code-suggestions"
              aria-activedescendant={
                activeSuggestion >= 0
                  ? `pos-suggestion-${activeSuggestion}`
                  : undefined
              }
            />
            {showSuggestions ? (
              <PosCodeSuggestions
                items={suggestions}
                activeIndex={activeSuggestion}
                onHover={setActiveSuggestion}
                onPick={pickSuggestion}
              />
            ) : null}
          </div>
          <button type="submit" className="pos-action">
            <ShoppingCart size={14} />
            Enter · Agregar
          </button>
        </form>
        <div className="pos-actions">
          <button
            className="pos-action"
            onClick={() => setQuantityIntent({ mode: "multi" })}
          >
            <span className="pos-action-key">INS</span> Varios
          </button>
          <button
            className="pos-action"
            onClick={() => {
              setSearchTerm(code.trim());
              setDialog("search");
            }}
          >
            <span className="pos-action-key">F10</span>
            <Search size={14} /> Buscar
          </button>
          <button
            className="pos-action"
            onClick={toggleWholesale}
            // Una devolución no lleva precios: mayoreo no aplica (F11 ya lo ignora).
            disabled={!selectedLine || isReturn}
          >
            <span className="pos-action-key">F11</span>
            <Tag size={14} /> Mayoreo
          </button>
          <button
            className="pos-action"
            onClick={openBulkForSelected}
            // La venta a domicilio va por envase: sin litros sueltos.
            disabled={isDelivery}
          >
            <span className="pos-action-key">F7</span>
            <Droplets size={14} /> Litros
          </button>
          <button
            className="pos-action"
            onClick={() => {
              if (isDelivery) {
                setDialog("delivery");
                return;
              }
              setCustomerIntent("assign");
              setDialog("customer");
            }}
            // Una devolución no lleva cliente (F8 ya lo ignora).
            disabled={isReturn}
          >
            <span className="pos-action-key">F8</span>
            <UserRound size={14} /> Cliente
          </button>
          <button
            className="pos-action"
            onClick={deleteSelected}
            disabled={!selectedLine}
          >
            <span className="pos-action-key">DEL</span>
            <Trash2 size={14} /> Borrar artículo
          </button>
          {canSeeStock ? (
            <button className="pos-action" onClick={() => setDialog("stock")}>
              <span className="pos-action-key">F3</span> Existencias
            </button>
          ) : null}
          {canCustomerReturn ? (
            <button
              className="pos-action pos-action-return"
              onClick={() => openCustomerReturn()}
              title="El cliente regresa producto de un ticket de esta sucursal: se le devuelve su dinero"
            >
              <span className="pos-action-key">F2</span>
              <Undo2 size={14} /> Devolución
            </button>
          ) : null}
          {canDeliver ? (
            <button
              className="pos-action pos-action-delivery"
              onClick={() => openDeliveryTicket()}
              title="Se cobra aquí y la entrega la surte la fábrica: no descuenta existencias de la tienda"
            >
              <Truck size={14} /> Venta a domicilio
            </button>
          ) : null}
        </div>
      </section>

      {/* 3. Tickets pendientes */}
      <nav className="pos-tabs">
        {tickets.map((row) => (
          <button
            key={row.id}
            className={`pos-tab ${row.id === activeTicketId ? "active" : ""} ${row.kind === "return" ? "pos-tab-return" : ""} ${row.kind === "delivery" ? "pos-tab-delivery" : ""}`}
            onClick={() => selectTicket(row.id)}
          >
            {row.kind === "return" ? (
              <Undo2 size={13} />
            ) : row.kind === "delivery" ? (
              <Truck size={13} />
            ) : (
              <Receipt size={13} />
            )}
            {row.label}
            {row.lines.length ? (
              <span className="pos-tab-count">{row.lines.length}</span>
            ) : null}
            {tickets.length > 1 ? (
              <span
                className="pos-tab-close"
                role="button"
                aria-label={`Cerrar ${row.label}`}
                onClick={(event) => {
                  event.stopPropagation();
                  closeTicket(row.id);
                }}
              >
                ×
              </span>
            ) : null}
          </button>
        ))}
        <button
          className="pos-tab"
          onClick={() => newTicket()}
          title="Nuevo ticket pendiente (F6)"
        >
          <Copy size={13} /> Nuevo
        </button>
      </nav>

      {/* 4. Grid del ticket */}
      <div className="pos-grid-wrap">
        {isReturn ? (
          <div className="pos-watermark" aria-hidden>
            DEVOLUCIÓN
          </div>
        ) : isDelivery ? (
          <div className="pos-watermark pos-watermark-delivery" aria-hidden>
            A DOMICILIO
          </div>
        ) : null}
        <table className="pos-grid">
          <thead>
            <tr>
              <th style={{ width: 120 }}>Código</th>
              <th>Descripción del producto</th>
              <th style={{ width: 120, textAlign: "right" }}>Precio</th>
              <th style={{ width: 110, textAlign: "right" }}>Cant.</th>
              <th style={{ width: 130, textAlign: "right" }}>Importe</th>
              {canSeeStock ? (
                <th style={{ width: 130, textAlign: "right" }}>Existencia</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {totals.lines.map((line) => (
              <tr
                key={line.key}
                className={`${line.key === selectedLineKey ? "selected" : ""} ${
                  line.appliedTier === PRICING_TIERS.WHOLESALE
                    ? "wholesale"
                    : ""
                }`}
                onClick={() => selectLine(line.key)}
              >
                <td className="code">{line.code || "—"}</td>
                <td className="name">
                  {line.name}
                  {line.breakdown ? (
                    <span className="pos-breakdown">
                      {bulkBreakdownParts(
                        line.breakdown,
                        formatMoney,
                        formatQuantity,
                      ).join(" + ")}
                    </span>
                  ) : null}
                  {line.litersDeducted && line.kind === "piece" ? (
                    <span className="pos-breakdown">
                      descuenta {formatQuantity(line.litersDeducted)} L de su
                      línea
                    </span>
                  ) : null}
                  {line.wholesaleFellBack ? (
                    <span
                      className="pos-breakdown"
                      style={{ color: "#d97706" }}
                    >
                      sin precio de mayoreo: se cobra menudeo
                    </span>
                  ) : null}
                </td>
                <td className="num">
                  {/* La devolución se valúa a precio de tienda en el servidor: el de venta confundiría. */}
                  {isReturn ? "—" : formatMoney(line.unitPrice)}
                  {!isReturn && line.kind === "liter" ? " / L" : ""}
                </td>
                <td className="num">
                  <span className="pos-qty-cell">
                    <input
                      className="pos-qty-input"
                      value={line.quantity}
                      onChange={(event) => {
                        const parsed = Number(
                          event.target.value.replace(",", "."),
                        );
                        if (!Number.isFinite(parsed) || parsed <= 0) return;
                        if (line.kind === "piece" && !Number.isInteger(parsed))
                          return;
                        updateLine(line.key, { quantity: parsed });
                      }}
                      inputMode={line.kind === "liter" ? "decimal" : "numeric"}
                      aria-label={`Cantidad de ${line.name}`}
                    />
                    {line.kind === "liter" ? (
                      <span className="pos-qty-unit">L</span>
                    ) : null}
                  </span>
                </td>
                <td className="num amount">{isReturn ? "—" : formatMoney(line.total)}</td>
                {canSeeStock ? (
                  <td
                    className={`num ${line.stock !== null && line.stock < 0 ? "stock-negative" : ""}`}
                  >
                    {line.stock === null
                      ? "—"
                      : `${formatQuantity(line.stock)} ${line.stockUnit === "litro" ? "L" : "pz"}`}
                  </td>
                ) : null}
              </tr>
            ))}
            {containers.count > 0 ? (
              <tr className="pos-container-charge">
                <td className="code">—</td>
                <td className="name">
                  {POS_RETURNABLE_CONTAINER_ITEM_NAME}
                  <span className="pos-breakdown">
                    1 por cada producto de 20 L, como en los pedidos del CRM
                  </span>
                </td>
                <td className="num">{formatMoney(CONTAINER_UNIT_PRICE)}</td>
                <td className="num">{containers.count}</td>
                <td className="num amount">{formatMoney(containers.fee)}</td>
                {canSeeStock ? <td className="num">—</td> : null}
              </tr>
            ) : null}
            {!totals.lines.length ? (
              <tr>
                <td colSpan={canSeeStock ? 6 : 5} className="pos-empty">
                  Escanea un código, escribe 3 letras del nombre para ver
                  sugerencias, o presiona <strong>F10</strong> para buscar. Con
                  partidas capturadas, las flechas eligen la fila y suman
                  cantidad.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {/* 5. Pie */}
      <footer>
        <div className="pos-footer">
          <div className="pos-footer-left">
            <span className="pos-count">
              <strong>{totals.linesCount}</strong>{" "}
              {totals.linesCount === 1 ? "producto" : "productos"} en la venta
              actual
            </span>
            {ticket.lines.length ? (
              <span className="pos-hint">
                <kbd>↑</kbd>
                <kbd>↓</kbd> elegir fila
                <kbd>→</kbd>
                <kbd>←</kbd> sumar o quitar
              </span>
            ) : null}
            <button
              className="pos-action"
              onClick={editQuantity}
              disabled={!selectedLine}
            >
              <span className="pos-action-key">F5</span> Cambiar cantidad
            </button>
            <button className="pos-action" onClick={() => newTicket()}>
              <span className="pos-action-key">F6</span> Pendiente
            </button>
            <button
              className="pos-action"
              onClick={() => clearActiveTicket()}
              disabled={!ticket.lines.length}
            >
              <Ban size={14} /> Eliminar venta
            </button>
            {isReturn ? null : isDelivery ? (
              <span className="pos-count" title={ticket.delivery?.addressLabel ?? undefined}>
                Entregar a:{" "}
                <strong>
                  {ticket.customerName && ticket.delivery
                    ? `${ticket.customerName} · ${ticket.delivery.addressLabel}`
                    : "falta cliente y domicilio (F8)"}
                </strong>
              </span>
            ) : (
              <span className="pos-count">
                Cliente: <strong>{ticket.customerName ?? walkInName}</strong>
              </span>
            )}
          </div>

          {isReturn ? (
            <button
              className="pos-charge pos-charge-return"
              onClick={() => setDialog("return")}
              disabled={!ticket.lines.length}
            >
              <span className="pos-action-key">F12</span> Registrar devolución
            </button>
          ) : (
            <button
              className="pos-charge"
              onClick={() => startCharge()}
              disabled={!ticket.lines.length}
            >
              <span className="pos-action-key">F12</span>{" "}
              {isDelivery ? "Cobrar a domicilio" : "Cobrar"}
            </button>
          )}

          <div className="pos-total">
            <div className="pos-total-label">{isReturn ? "A devolver (no se cobra)" : "Total"}</div>
            <div className="pos-total-value">
              {isReturn ? `${totals.linesCount} ${totals.linesCount === 1 ? "partida" : "partidas"}` : formatMoney(total)}
            </div>
          </div>
        </div>

        <div className="pos-lastsale">
          {lastSale ? (
            <>
              <span>
                Última venta <b>{lastSale.ticketNumber}</b>
              </span>
              <span>
                Total: <b>{formatMoney(lastSale.total)}</b>
              </span>
              <span>
                Forma de pago:{" "}
                <b>{posPaymentMethodLabel(lastSale.paymentMethod)}</b>
              </span>
              {lastSale.paymentMethod === POS_PAYMENT_METHODS.CASH ? (
                <>
                  <span>
                    Pagó con: <b>{formatMoney(lastSale.amountTendered)}</b>
                  </span>
                  <span>
                    Cambio: <b>{formatMoney(lastSale.changeAmount)}</b>
                  </span>
                </>
              ) : null}
              <button
                className="pos-action"
                onClick={() => void printSale(lastSale, true)}
              >
                <Printer size={14} /> Reimprimir último ticket
              </button>
            </>
          ) : (
            <span>Sin ventas todavía en esta caja.</span>
          )}
          {canSeeDaySales ? (
            <button
              className="pos-action"
              onClick={() => setDialog("daySales")}
            >
              <span className="pos-action-key">F4</span> Ventas del día
            </button>
          ) : null}
        </div>
      </footer>

      {/* Diálogos */}
      <PosSearchDialog
        open={dialog === "search" || (dialog === "stock" && canSeeStock)}
        catalog={catalog}
        readOnly={dialog === "stock"}
        showStock={canSeeStock}
        initialTerm={dialog === "search" ? searchTerm : ""}
        onClose={() => {
          setDialog(null);
          setSearchTerm("");
          focusCode();
        }}
        onPickProduct={(product) => {
          addProduct(product);
          setCode("");
          setSearchTerm("");
        }}
        onPickLine={(line) => {
          setCode("");
          setSearchTerm("");
          setQuantityIntent({ mode: "bulk", line });
        }}
      />

      <PosCustomerDialog
        open={dialog === "customer"}
        walkInName={walkInName}
        purpose={customerIntent}
        onClose={() => {
          setDialog(null);
          focusCode();
        }}
        onPick={(customer: Customer | null) => {
          updateTicket(ticket.id, {
            customerId: customer?.id ?? null,
            customerName: customer?.name ?? null,
            customerTier:
              (customer?.pricingTier as typeof PRICING_TIERS.RETAIL) ??
              PRICING_TIERS.RETAIL,
          });
          // Pedido desde F12: con el cliente resuelto se pasa directo al cobro.
          if (customerIntent === "charge") {
            setDialog("charge");
          } else {
            setDialog(null);
            focusCode();
          }
        }}
      />

      <PosChargeDialog
        open={dialog === "charge"}
        total={total}
        linesCount={totals.linesCount}
        customerName={
          isDelivery
            ? `${ticket.customerName ?? "—"} · a domicilio`
            : (ticket.customerName ?? walkInName)
        }
        charging={charging}
        printerReady={printerOnline}
        allowPayOnDelivery={isDelivery}
        onClose={() => {
          setDialog(null);
          focusCode();
        }}
        onCharge={charge}
      />

      <PosDeliveryDialog
        open={dialog === "delivery" && isDelivery}
        initialCustomer={
          ticket.customerId && ticket.customerName
            ? { id: ticket.customerId, name: ticket.customerName }
            : null
        }
        initialDelivery={ticket.delivery ?? null}
        onClose={() => {
          setDialog(null);
          focusCode();
        }}
        onConfirm={({ customer, delivery }) => {
          updateTicket(ticket.id, {
            customerId: customer.id,
            customerName: customer.name,
            customerTier:
              (customer.pricingTier as typeof PRICING_TIERS.RETAIL) ??
              PRICING_TIERS.RETAIL,
            delivery,
          });
          // Con productos capturados, sigue directo al cobro.
          if (ticket.lines.length) setDialog("charge");
          else {
            setDialog(null);
            focusCode();
          }
        }}
      />

      <PosDaySalesDialog
        open={dialog === "daySales" && canSeeDaySales}
        canVoid={canVoid}
        canReturn={canCustomerReturn}
        onClose={() => {
          setDialog(null);
          focusCode();
        }}
        onReprint={(sale) => void printSale(sale, true)}
        onReturn={(sale) => openCustomerReturn(sale.ticketNumber)}
        onVoided={() => {
          void loadCatalog();
          void loadSession();
        }}
      />

      {quantityIntent ? (
        <PosQuantityDialog
          open
          title={
            quantityIntent.mode === "bulk"
              ? `Litros de ${quantityIntent.line.name}`
              : quantityIntent.mode === "multi"
                ? "Varios del mismo producto"
                : "Cambiar cantidad"
          }
          label={quantityIntent.mode === "bulk" ? "Litros" : "Cantidad"}
          allowDecimals={
            quantityIntent.mode === "bulk"
              ? true
              : quantityIntent.mode === "editLine"
                ? quantityIntent.allowDecimals
                : false
          }
          initialValue={
            quantityIntent.mode === "editLine" ? quantityIntent.current : 1
          }
          helperText={
            quantityIntent.mode === "bulk"
              ? `Siempre a mayoreo: cada ${formatQuantity(quantityIntent.line.litersPerBidon)} L completos a precio de bidón, y 10 y 5 L al de su garrafa.`
              : quantityIntent.mode === "multi"
                ? "Después escanea o teclea el código del producto."
                : undefined
          }
          onClose={() => {
            setQuantityIntent(null);
            focusCode();
          }}
          onConfirm={(quantity) => {
            if (quantityIntent.mode === "bulk")
              addBulk(quantityIntent.line, quantity);
            else if (quantityIntent.mode === "editLine")
              updateLine(quantityIntent.key, { quantity });
            else if (code.trim()) void lookupCode(code, quantity);
            else toast.info("Escribe el código y vuelve a presionar INS");
          }}
        />
      ) : null}

      {successChange !== null ? (
        <div className="pos-success" onClick={() => setSuccessChange(null)}>
          <div>
            <div className="pos-total-label" style={{ color: "#ffe443" }}>
              {successChange.paymentMethod === POS_PAYMENT_METHODS.CASH
                ? "Cambio a entregar"
                : isPaidOnDelivery(successChange.paymentMethod)
                  ? "Por cobrar al entregar"
                  : `Cobrado con ${posPaymentMethodLabel(successChange.paymentMethod).toLowerCase()}`}
            </div>
            <div className="change">
              {successChange.paymentMethod === POS_PAYMENT_METHODS.CASH
                ? formatMoney(successChange.change)
                : formatMoney(successChange.total)}
            </div>
            <p style={{ opacity: 0.8 }}>Toca para continuar</p>
          </div>
        </div>
      ) : null}

      {successRefund !== null ? (
        <div className="pos-success pos-success-refund" onClick={() => setSuccessRefund(null)}>
          <div>
            <div className="pos-total-label" style={{ color: "#ffe443" }}>
              {successRefund.paymentMethod === POS_PAYMENT_METHODS.CASH
                ? "Entrega al cliente"
                : `Regresa por ${posPaymentMethodLabel(successRefund.paymentMethod).toLowerCase()}`}
            </div>
            <div className="change">{formatMoney(successRefund.total)}</div>
            <p style={{ opacity: 0.8 }}>Pide que firme la copia de la sucursal · Toca para continuar</p>
          </div>
        </div>
      ) : null}

      <PosFactoryReturnDialog
        open={dialog === "return" && isReturn}
        lines={ticket.lines}
        onClose={() => {
          setDialog(null);
          focusCode();
        }}
        onRegistered={onReturnRegistered}
      />

      <FactoryReturnSheet ret={sheetReturn} settings={ticketSettings} />

      <PosCustomerReturnDialog
        open={dialog === "customerReturn" && canCustomerReturn}
        initialTicket={customerReturnTicket}
        branchCode={session?.branch.code ?? null}
        branchId={session?.branch.id ?? null}
        isAdmin={isAdmin}
        saving={returning}
        onClose={() => {
          setDialog(null);
          setCustomerReturnTicket(null);
          focusCode();
        }}
        onSubmit={(request) => void registerCustomerReturn(request)}
      />

      <CustomerReturnSheet ret={sheetCustomerReturn} settings={ticketSettings} walkInName={walkInName} />

      <PosTicketSheet
        sale={sheetSale}
        settings={ticketSettings}
        reprint={sheetReprint}
        walkInCustomerName={walkInName}
      />
      {storeLocked ? (
        <PosStoreDayGate
          status={storeDay.status}
          date={storeDay.date}
          closedAt={storeDay.closedAt}
          autoClosed={storeDay.autoClosed}
          canOpen={storeDay.canOpen}
          branchName={session?.branch.name ?? ""}
          cashierName={user?.name ?? ""}
          onOpen={async () => {
            const day = await storeDay.open();
            toast.success(`Tienda abierta a las ${new Date(day.openedAt ?? Date.now()).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`);
            // La PC pudo quedarse prendida desde el domingo: se vuelve a
            // preguntar al servidor si hoy toca la encuesta del lunes.
            void loadSession();
            focusCode();
          }}
        />
      ) : null}
      {surveyLocked ? (
        <PosWeeklySurveyGate
          branchName={session?.branch.name ?? ""}
          cashierName={user?.name ?? ""}
          onSubmit={async (answers: WeeklySurveyAnswers) => {
            const result = await httpClient.post<{ status: WeeklySurveyStatus }>("/pos/weekly-survey", { ...answers });
            setWeeklySurvey(result.status);
            toast.success("Encuesta enviada. ¡Buena venta!");
            focusCode();
          }}
        />
      ) : null}
      <PosCloseStoreConfirm
        open={closeStoreOpen}
        pendingTickets={tickets.filter((row) => row.lines.length > 0).length}
        onCancel={() => setCloseStoreOpen(false)}
        onConfirm={async () => {
          await storeDay.close();
          setCloseStoreOpen(false);
          toast.success("Tienda cerrada por hoy");
        }}
      />
    </main>
  );
}
