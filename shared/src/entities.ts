import type { FactoryProgress } from "./pos-restock-v2";
import type { ContainerMaterial } from "./constants";
import type {
  AbcClass,
  BranchType,
  FactoryReturnReason,
  InventoryCountItemStatus,
  InventoryCountSelection,
  InventoryCountKind,
  InventoryCountStatus,
  InventoryMovementType,
  NotificationType,
  PosPaymentMethod,
  PosSaleKind,
  PosSaleStatus,
  PosReturnReason,
  PosSaleUnit,
  PricingTier,
  RestockItemUnit,
  RestockOrderStatus,
  RestockOrigin,
  Role,
} from "./constants";
import type { BranchHealth } from "./pos-health";
import type { BranchSyncState } from "./pos-sync";
import type { BranchOpeningHours, StoreDayEvaluation } from "./pos-store-hours";
import type { TicketSettings } from "./utils/pos-ticket-settings";
import type { PermissionMap } from "./permissions";
import type { SupervisorAccess } from "./supervisor-access";
import type { WeeklySurveyStatus } from "./pos-weekly-survey";
import type { RestockTruckNotice } from "./pos-restock-notice";

export interface Profile {
  id: string;
  organizationId?: string;
  name: string;
  description?: string | null;
  permissions: PermissionMap;
  createdAt?: string;
  updatedAt?: string;
}

export interface Team {
  id: string;
  organizationId?: string;
  name: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role | string;
  organizationId?: string;
  isActive?: boolean;
  profileId?: string | null;
  profile?: Profile | null;
  teamId?: string | null;
  team?: Team | null;
  /** Sucursal del POS a la que está fijado el usuario (cajero o franquicia). */
  branchId?: string | null;
  branch?: Branch | null;
  /** Matriz del supervisor de caja por sucursal (null = sin límite; ver supervisor-access.ts). */
  supervisorAccess?: SupervisorAccess | null;
  /** true mientras el usuario siga usando la contraseña que le puso el admin. */
  mustChangePassword?: boolean;
  /** Última vez que el usuario eligió su propia contraseña. */
  passwordChangedAt?: string | null;
  /** Resumen de la organización que cualquier rol necesita (viene de /auth/me). */
  organization?: { timezone: string };
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  street?: string;
  colony?: string;
  postalCode?: string;
  address?: string;
  city?: string;
  zone?: string;
  notes?: string;
  source?: string;
  pricingTier?: "retail" | "wholesale";
  /** Fecha de nacimiento (DATEONLY); la captura la caja al registrar en mostrador. */
  birthday?: string | null;
  /**
   * Datos de facturación del cliente como receptor de CFDI 4.0. Todo-o-nada:
   * con RFC son obligatorios razón social, régimen, uso y CP fiscal (el
   * correo es opcional). Reglas en `utils/customer-billing.ts`.
   */
  taxId?: string | null;
  legalName?: string | null;
  taxRegime?: string | null;
  cfdiUse?: string | null;
  taxPostalCode?: string | null;
  billingEmail?: string | null;
  totalOrders?: number;
  totalSpent?: string | number;
  lastOrderAt?: string | null;
  /**
   * Compras en sucursal, contadas aparte de los pedidos del CRM: una venta de
   * mostrador no altera `totalOrders`/`totalSpent`/`lastOrderAt`, así que no
   * mueve Seguimiento ni Reactivación.
   */
  posSalesCount?: number;
  posSpent?: string | number;
  lastPosSaleAt?: string | null;
  createdBy?: string | null;
  creator?: { id: string; name: string } | null;
  teamId?: string | null;
  team?: Team | null;
  /** Sucursal donde la caja registró al cliente; null para los del CRM. */
  originBranchId?: string | null;
  originBranch?: Pick<Branch, "id" | "code" | "name"> | null;
  createdAt?: string;
  tags?: Array<{ id: string; name: string; color: string }>;
  locations?: CustomerLocation[];
}

export interface CustomerLocation {
  id: string;
  customerId: string;
  label?: string | null;
  street?: string | null;
  colony?: string | null;
  postalCode?: string | null;
  city?: string | null;
  zone?: string | null;
  reference?: string | null;
  googleMapsUrl?: string | null;
  latitude?: string | number | null;
  longitude?: string | number | null;
  isDefault: boolean;
  sortOrder: number;
  formattedAddress?: string;
}

export interface Product {
  id: string;
  name: string;
  sku?: string;
  description?: string;
  unit: string;
  unitType?: string | null;
  unitsPerPackage?: number | null;
  /** Caja de otra pieza: vender la caja descuenta `unitsPerPackage` piezas de esa pieza. */
  packOfProductId?: string | null;
  price: string | number;
  wholesalePrice?: string | number;
  cost?: string | number;
  stock: string | number;
  minStock?: string | number;
  /** true = no depende del inventario: existencias infinitas. */
  unlimitedStock?: boolean;
  isAvailable: boolean;
  /** Código de barras del envase; lo escanea la caja. */
  barcode?: string | null;
  /** Línea de líquido a la que pertenece: su inventario en sucursal va en litros. */
  lineId?: string | null;
  line?: ProductLine | null;
  /** Litros que representa UNA unidad de este producto (1, 4, 20, 0.5…). */
  litersPerUnit?: string | number | null;
  variants?: Record<string, unknown>;
  category?: { id: string; name: string; externalCode?: string };
}

/**
 * Línea de líquido: el conjunto de presentaciones (1 L, 4 L, 20 L) que comparten
 * producto y que en sucursal se inventarían como un solo saldo en litros.
 */
export interface ProductLine {
  id: string;
  organizationId?: string;
  name: string;
  categoryId?: string | null;
  /** SKU de 20 L: unidad de surtido de fábrica y precio del bidón completo. */
  bidonProductId: string | null;
  bidonProduct?: Product | null;
  /** SKU de 1 L: precio de los litros sueltos. */
  literProductId: string | null;
  literProduct?: Product | null;
  litersPerBidon: string | number;
  /** Envase en que se venden sus presentaciones: PET, o polietileno para las líneas agresivas. */
  containerMaterial?: ContainerMaterial | null;
  isActive: boolean;
  /** true si tiene los dos SKU y puede venderse por litro. */
  canSellByLiter?: boolean;
  productsCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Renglón de Folios (GET /orders/folios): el pedido resumido, sin partidas.
 * `sentOn` es el día civil en que salió a repartir (su primera impresión) y
 * `daysToDeliver` los días de ahí a la entrega real (null si no se ha confirmado).
 */
export interface FolioRow {
  id: string;
  routeFolio: number;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string | null;
  total: string | number;
  source: string;
  createdAt: string;
  printedAt: string | null;
  sentOn: string | null;
  scheduledDeliveryDate: string | null;
  deliveredOn: string | null;
  daysToDeliver: number | null;
  deliveryConfirmedAt: string | null;
  deliveryConfirmer: { id: string; name: string } | null;
  /** Nota que se dejó al confirmar la entrega (o el motivo, si se canceló desde Folios). */
  deliveryNote: string | null;
  /** Cuándo se canceló el pedido (null si no está cancelado). */
  cancelledAt: string | null;
  /** Importe de la nota antes de regresos o ajustes al confirmar; null si no cambió. */
  deliveryOriginalTotal: string | number | null;
  /** Ajuste manual del importe al confirmar (puede ser negativo); null si no hubo. */
  deliveryAdjustment: string | number | null;
  /** Bidones vacíos que el cliente entregó a cambio al confirmar; null si ninguno. */
  deliveryContainersExchanged?: number | null;
  /** Desglose del importe (ya con lo entregado si se confirmó): productos, envío, bidones cobrados y descuento. */
  subtotal?: string | number;
  deliveryFee?: string | number | null;
  containersCount?: number;
  containersFee?: string | number;
  discount?: string | number | null;
  posSaleId: string | null;
  /** `paymentMethod` es el de la caja: con "on_delivery" el pago se confirma en Folios. */
  posSale: { paymentMethod?: string; branch?: { id: string; code: string; name: string } | null } | null;
  customer: { id: string; name: string } | null;
  creator: { id: string; name: string; team?: { id: string; name: string } | null } | null;
}

/**
 * Un producto de la nota en el modal de Folios: lo que salió y lo que el cliente se
 * quedó. `id` es el de la partida (o el que tenía si se regresó completa).
 */
export interface FolioLine {
  id: string;
  productId: string | null;
  productName: string;
  unit: string;
  unitPrice: number;
  originalQuantity: number;
  deliveredQuantity: number;
  carriesContainer: boolean;
}

/** Respuesta de GET /orders/:id/folio-lines: productos y cargos para recalcular el importe. */
export interface FolioLines {
  lines: FolioLine[];
  deliveryFee: number;
  discount: number;
  /** Bidones que traía la nota antes de cualquier regreso o cambio. */
  containersBaseline: number;
  /** Bidones vacíos que el cliente entregó a cambio (0 si ninguno). */
  containersExchanged: number;
  containerUnitPrice: number;
  /** Ajuste manual vigente (0 si no hay). */
  adjustment: number;
  total: number;
  originalTotal: number;
}

/** Respuesta de GET /orders/folios: la página más lo que falta por cerrar. */
export interface FolioList {
  items: FolioRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  /** Por confirmar en total y cuántos de esos ya tienen la entrega agendada vencida. */
  counts: { pending: number; overdue: number };
  /** Asesores con algún pedido en Folios (para el filtro de la pantalla). */
  sellers: Array<{ id: string; name: string }>;
  /** Número con el que arrancó la numeración; null = Folios todavía no se prende. */
  startAt: number | null;
  /**
   * Instante (ISO) desde el que cuentan los pedidos: solo los levantados de ahí en
   * adelante reciben folio al imprimirse. null = cualquier pedido que se imprima.
   */
  startsAt: string | null;
  /** Último folio asignado (null si aún no hay ninguno). */
  lastFolio: number | null;
  /** Hoy en la timezone del negocio ("YYYY-MM-DD"): contra esto se mide "atrasado". */
  today: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod?: string | null;
  total: string | number;
  deliveryAddress?: string;
  /** Domicilio guardado del cliente que se eligió al capturar el pedido. */
  customerLocationId?: string | null;
  deliveryLocation?: CustomerLocation | null;
  deliveryZone?: string | null;
  scheduledDeliveryDate?: string | null;
  deliveryTimeWindow?: string | null;
  customerNotes?: string | null;
  internalNotes?: string | null;
  subtotal?: string | number;
  deliveryFee?: string | number;
  containersCount?: number;
  containersFee?: string | number;
  discount?: string | number;
  createdAt: string;
  source?: string;
  createdBy?: string | null;
  creator?: {
    id: string;
    name: string;
    phone?: string | null;
    teamId?: string | null;
    team?: { id: string; name: string } | null;
  } | null;
  /** Primera impresión de la nota; una reimpresión no la modifica. */
  printedAt?: string | null;
  printedBy?: string | null;
  printer?: { id: string; name: string } | null;
  /** Eliminado no destructivo (status "deleted"): rastro para la papelera. */
  deletedAt?: string | null;
  deletedBy?: string | null;
  deleter?: { id: string; name: string } | null;
  /** Estado al que vuelve el pedido si se restaura. */
  deletedFromStatus?: string | null;
  /**
   * Folio de ruta: consecutivo por organización que el pedido recibe al
   * imprimirse su nota por primera vez (cuando sale a repartir). null = no ha
   * salido, o se imprimió antes de prender Folios.
   */
  routeFolio?: number | null;
  /** Instante en que el pedido pasó a "Entregado". */
  deliveredAt?: string | null;
  /** Día real de entrega ("YYYY-MM-DD") que se capturó al confirmar en Folios. */
  deliveredOn?: string | null;
  /** Doble check de Folios: cuándo y quién confirmó la entrega y el pago. */
  deliveryConfirmedAt?: string | null;
  deliveryConfirmedBy?: string | null;
  deliveryConfirmer?: { id: string; name: string } | null;
  /** Nota que dejó quien confirmó la entrega en Folios. */
  deliveryNote?: string | null;
  /** Ticket de la caja del que nació (venta a domicilio); null = pedido del CRM o del agente. */
  posSaleId?: string | null;
  posSale?: {
    id: string;
    ticketNumber: string;
    status: PosSaleStatus;
    paymentMethod?: string;
    branch?: { id: string; code: string; name: string } | null;
  } | null;
  customer?: Customer;
  items?: Array<{
    id: string;
    productId?: string | null;
    productName: string;
    unit?: string;
    quantity: string | number;
    unitPrice: string | number;
    total: string | number;
    /**
     * Lista de precios con la que se cobró ESTA partida. Se elige por fila al
     * capturar el pedido; el default es la lista del cliente.
     */
    priceTier?: "retail" | "wholesale";
    notes?: string | null;
    product?: {
      id: string;
      name: string;
      unit: string;
      price: string | number;
      wholesalePrice?: string | number | null;
      /** Con estos dos y la categoría se deduce la presentación (20L, Caja…). */
      lineId?: string | null;
      packOfProductId?: string | null;
      category?: { id: string; name: string; externalCode?: string } | null;
    } | null;
  }>;
}

export interface FAQ {
  id: string;
  question: string;
  answer: string;
  category: string;
  isActive?: boolean;
  embeddingStatus: "pending" | "ready" | "failed";
  score?: number;
}

export type MediaType = "image" | "audio" | "document" | "video" | "sticker";

export interface MessageMedia {
  type: MediaType;
  url: string;
  mimeType?: string;
  fileName?: string;
  byteSize?: number;
  caption?: string;
}

export interface ConversationMessage {
  id: string;
  role: string;
  content: string;
  createdAt: string;
  metadata?: { media?: MessageMedia } & Record<string, unknown>;
}

/**
 * Resumen que deja el agente al escalar a una persona: por que escalo, que
 * paso y que conviene hacer. Lo escribe `handoff_to_human` en
 * `conversations.metadata`.
 */
export interface HandoffBrief {
  reason?: string;
  summary?: string;
  customerMessage?: string;
  suggestedAction?: string;
}

export interface Conversation {
  id: string;
  contactName?: string;
  contactPhone?: string;
  status: string;
  isAgentActive: boolean;
  needsHumanReview: boolean;
  derivationReason?: string;
  lastMessageAt?: string;
  metadata?: { handoffBrief?: HandoffBrief; handoffBriefAt?: string } & Record<string, unknown>;
  customer?: Customer;
  messages?: ConversationMessage[];
}

export interface ConversationPatch {
  isAgentActive: boolean;
  needsHumanReview: boolean;
  status: string;
  derivationReason?: string | null;
  contactName?: string | null;
  lastMessageAt?: string | null;
}

export type ConversationStreamEvent =
  | { type: "message_created"; conversationId: string; message: ConversationMessage }
  | { type: "agent_typing"; conversationId: string; on: boolean }
  | { type: "conversation_updated"; conversationId: string; patch: ConversationPatch };

export interface Notification {
  id: string;
  organizationId: string;
  userId: string;
  type: string;
  title: string;
  message?: string | null;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  readAt?: string | null;
  createdAt: string;
}

/** Señal de refetch de pedidos: sin datos del pedido para respetar los scopes own/team del server. */
export interface OrdersChangedEvent {
  type: "orders_changed";
  action: "created" | "updated" | "deleted";
  orderId: string;
}

/** Eventos de control del transporte realtime (no llegan a los subscribers de la app). */
export type RealtimeControlEvent = { type: "connected" } | { type: "heartbeat" };

/** Notificación tal como viaja por el stream (validable con notificationEventSchema). */
export interface NotificationStreamEvent {
  type: NotificationType;
  notification: Notification;
}

/** Todo lo que el server puede empujar por el canal realtime (WS, y SSE durante la transición). */
export type RealtimeServerEvent =
  | ConversationStreamEvent
  | OrdersChangedEvent
  | PosSalesChangedEvent
  | RestockOrdersChangedEvent
  | NotificationStreamEvent
  | RealtimeControlEvent;

/** Sucursal con POS, o franquicia que solo levanta pedidos a fábrica. */
export interface Branch {
  id: string;
  organizationId?: string;
  /** Prefijo del folio de ticket, p. ej. "SUC01". */
  code: string;
  name: string;
  type: BranchType;
  street?: string | null;
  colony?: string | null;
  city?: string | null;
  postalCode?: string | null;
  phone?: string | null;
  isActive: boolean;
  /** Día de la semana (0 domingo … 6 sábado) en que se calculan los faltantes. */
  restockCutoffDow?: number | null;
  /** La caja revisa, edita y envía su propio pedido a fábrica (menú "Más"). */
  cashierRestock?: boolean;
  ticketSettings?: Record<string, unknown> | null;
  /** Lo que la caja de esta sucursal reportó en su último contacto. */
  syncState?: BranchSyncState | null;
  /** Horario semanal de apertura y cierre de tienda. */
  openingHours?: BranchOpeningHours | null;
  /** Lista de precios de la ciudad; null = precio general del catálogo. */
  priceListId?: string | null;
  priceList?: { id: string; name: string } | null;
  notes?: string | null;
  usersCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

/** Existencia de una sucursal: litros de una línea, o piezas de un producto. */
export interface BranchInventoryRow {
  id: string;
  branchId: string;
  productId?: string | null;
  product?: Product | null;
  lineId?: string | null;
  line?: ProductLine | null;
  stock: string | number;
  /** Stock mínimo de ESTA sucursal; es el nivel ideal que repone el surtido. */
  minStock: string | number;
  updatedAt?: string;
}

export interface InventoryMovement {
  id: string;
  branchId: string;
  productId?: string | null;
  product?: Product | null;
  lineId?: string | null;
  line?: ProductLine | null;
  type: InventoryMovementType;
  quantity: string | number;
  balanceAfter: string | number;
  refType?: string | null;
  refId?: string | null;
  userId?: string | null;
  user?: { id: string; name: string } | null;
  notes?: string | null;
  createdAt?: string;
}

export interface PosSaleItem {
  id: string;
  saleId: string;
  productId?: string | null;
  product?: Product | null;
  lineId?: string | null;
  line?: ProductLine | null;
  productName: string;
  sku?: string | null;
  saleUnit: PosSaleUnit;
  quantity: string | number;
  /** Litros descontados del inventario de la línea (null si se cobró por pieza sin línea). */
  litersDeducted?: string | number | null;
  unitPrice: string | number;
  priceTier: PricingTier;
  /**
   * Lo que el servidor habría cobrado con el catálogo actual, cuando difiere de
   * `unitPrice`. Solo pasa si el precio cambió mientras la caja estaba sin red:
   * manda lo que se cobró, y esto queda para que el administrador lo vea.
   */
  serverUnitPrice?: string | number | null;
  /** Desglose de bidones + litros sueltos cuando la partida se cobró por litro. */
  pricingBreakdown?: Record<string, unknown> | null;
  /** Envase y tapa que se descontaron con esta partida (presentaciones envasadas de una línea). */
  containerProductId?: string | null;
  capProductId?: string | null;
  /** Por qué NO se descontó envase (p. ej. polietileno de 2 L sin regla). null = sin problema. */
  containerWarning?: string | null;
  /** Acompañante que se descontó con la partida (el palo de una escoba) y cuántos. */
  companionProductId?: string | null;
  companionQuantity?: string | number | null;
  total: string | number;
}

/** Regla de envase y tapa por material × litros, editable por organización. */
export interface PosContainerRule {
  id?: string;
  organizationId?: string;
  material: ContainerMaterial;
  liters: string | number;
  containerProductId: string | null;
  containerProduct?: Product | null;
  capProductId: string | null;
  capProduct?: Product | null;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Producto que sale además con cada pieza vendida de otro: la escoba lleva
 * `quantity` PALOS. Editable por organización (Punto de venta → Líneas →
 * Palos y accesorios).
 */
export interface PosProductCompanion {
  id?: string;
  organizationId?: string;
  productId: string;
  product?: Product | null;
  companionProductId: string;
  companionProduct?: Product | null;
  quantity: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface PosSale {
  id: string;
  organizationId?: string;
  branchId: string;
  branch?: Branch | null;
  ticketNumber: string;
  cashierUserId: string;
  cashier?: { id: string; name: string } | null;
  customerId?: string | null;
  customer?: Customer | null;
  status: PosSaleStatus;
  /** Ausente en tickets viejos = mostrador. */
  kind?: PosSaleKind;
  /** Pedido del CRM de una venta a domicilio. */
  deliveryOrder?: {
    id: string;
    orderNumber: string;
    status: string;
    deliveryAddress?: string | null;
    scheduledDeliveryDate?: string | null;
    customerNotes?: string | null;
  } | null;
  subtotal: string | number;
  discount: string | number;
  total: string | number;
  paymentMethod: PosPaymentMethod;
  amountTendered: string | number;
  changeAmount: string | number;
  itemsCount: string | number;
  notes?: string | null;
  soldAt: string;
  printedAt?: string | null;
  printTarget?: string | null;
  voidedAt?: string | null;
  voidedBy?: string | null;
  voidReason?: string | null;
  /** Se cobró sin conexión y subió después. */
  recordedOffline?: boolean;
  /** Cuándo llegó al servidor (null = nació en línea). */
  syncedAt?: string | null;
  /** Versión del catálogo con la que cobró la caja. */
  catalogVersion?: string | null;
  /** Alguna partida se cobró a un precio distinto al del catálogo actual. */
  priceMismatch?: boolean;
  /** El folio de la caja chocaba con uno ya existente; se guardó igual. */
  syncConflict?: Record<string, unknown> | null;
  /** Desfase del reloj de la PC al cobrar, en ms. */
  clockSkewMs?: number | null;
  deviceId?: string | null;
  items?: PosSaleItem[];
  /** Devoluciones de cliente de este ticket (sin orden garantizado: ordenar por `returnedAt`). */
  returns?: PosReturn[];
}

/** Partida de una devolución de cliente, ligada a la partida del ticket original. */
export interface PosReturnItem {
  id: string;
  returnId: string;
  saleItemId: string;
  productId?: string | null;
  lineId?: string | null;
  productName: string;
  sku?: string | null;
  saleUnit: PosSaleUnit;
  quantity: string | number;
  /** Lo regresado por unidad (precio pagado, con el descuento del ticket repartido). */
  unitPrice: string | number;
  /** Lo regresado por la partida: lo que dice el papel que firmó el cliente. */
  total: string | number;
  /** Lo que calculó el servidor cuando difiere de lo que regresó la caja. */
  serverTotal?: string | number | null;
  reason: PosReturnReason;
  /** true = volvió al inventario de la sucursal; false = merma. */
  restock: boolean;
  /** Sobre qué cayó la entrada al inventario (solo si `restock`). */
  inventoryProductId?: string | null;
  inventoryLineId?: string | null;
  inventoryQuantity?: string | number | null;
  containerProductId?: string | null;
  capProductId?: string | null;
}

/**
 * Devolución de cliente: regresa dinero por la misma forma de pago del ticket
 * y, por partida, producto al anaquel o a merma. Resta en Cortes el día en que
 * se devolvió; la venta original no cambia.
 */
export interface PosReturn {
  id: string;
  organizationId?: string;
  branchId: string;
  branch?: Branch | null;
  saleId: string;
  sale?: Pick<PosSale, "id" | "ticketNumber" | "soldAt" | "total"> | null;
  /** `DCL-SUC01-20261014-0001` */
  returnNumber: string;
  cashierUserId: string;
  cashier?: { id: string; name: string } | null;
  customerId?: string | null;
  customer?: Customer | null;
  paymentMethod: PosPaymentMethod;
  total: string | number;
  itemsCount: string | number;
  notes?: string | null;
  returnedAt: string;
  /** Id del evento de la caja con que subió: la caja lo usa para no contarla dos veces. */
  clientEventId?: string | null;
  recordedOffline?: boolean;
  /** Lo que regresó la caja difiere de lo que calcula el servidor (se guarda lo de la caja). */
  refundMismatch?: boolean;
  syncConflict?: Record<string, unknown> | null;
  items?: PosReturnItem[];
  createdAt?: string;
}

/**
 * Evento que el servidor no pudo aplicar (producto borrado, sucursal inactiva…).
 *
 * No se descarta nunca: el dinero ya entró a la caja. Queda aquí hasta que un
 * administrador lo reintente o lo descarte con motivo, desde el detalle de la
 * sucursal.
 */
export interface PosSyncRejection {
  id: string;
  branchId: string;
  branch?: Branch | null;
  deviceId: string | null;
  cashierUserId?: string | null;
  cashier?: { id: string; name: string } | null;
  clientEventId: string;
  eventType: string;
  payload: Record<string, unknown>;
  reason: string;
  occurredAt: string;
  resolvedAt?: string | null;
  resolvedBy?: string | null;
  resolvedByUser?: { id: string; name: string } | null;
  resolution?: string | null;
  notes?: string | null;
  createdAt?: string;
}

/** Lo que la caja necesita al abrir: sucursal, ticket y cajero. */
export interface PosSession {
  branch: Branch;
  ticketSettings: TicketSettings;
  walkInCustomerName: string;
  cashier: { id: string; name: string };
  lastSale?: PosSale | null;
  catalogVersion: string;
  /** Apertura/cierre de HOY según el servidor (otra PC pudo haber abierto). */
  storeDay?: StoreDayEvaluation | null;
  /** Encuesta de los lunes: si está pendiente, la caja no cobra hasta contestarla. */
  weeklySurvey?: WeeklySurveyStatus | null;
  /** Fábrica ya envió el pedido de esta sucursal: la caja avisa que preparen bidón y devolución. */
  restockNotice?: RestockTruckNotice | null;
}

/** Producto tal como lo consume la caja (catálogo ligero, sin embeddings ni descripción). */
export interface PosCatalogProduct {
  id: string;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  posId?: string | null;
  unit: string;
  price: string | number;
  wholesalePrice?: string | number | null;
  categoryName?: string | null;
  lineId?: string | null;
  litersPerUnit?: string | number | null;
  /**
   * Lleva bidón retornable (presentación 20L líquida o `variants.bidon`): la
   * venta a domicilio lo cobra aparte, como un pedido del CRM.
   */
  returnableContainer?: boolean;
  /**
   * Existencia en la sucursal: piezas del producto, o litros si tiene línea.
   * `null` cuando quien consulta no tiene `posInventory:view` (el cajero no ve
   * inventario, ni en pantalla ni en la respuesta).
   */
  stock: string | number | null;
}

/** Línea de líquido vista por la caja, con su existencia en litros. */
export interface PosCatalogLine {
  id: string;
  name: string;
  bidonProductId: string | null;
  literProductId: string | null;
  bidonPrice: string | number | null;
  bidonWholesalePrice?: string | number | null;
  literPrice: string | number | null;
  literWholesalePrice?: string | number | null;
  litersPerBidon: string | number;
  canSellByLiter: boolean;
  /** `null` sin `posInventory:view`, igual que `stock` del producto. */
  stockLiters: string | number | null;
  /** `null` sin `posInventory:view`. */
  minStockLiters: string | number | null;
}

export interface PosCatalog {
  version: string;
  products: PosCatalogProduct[];
  lines: PosCatalogLine[];
}

export interface CashCut {
  id: string;
  organizationId?: string;
  branchId?: string | null;
  branch?: Branch | null;
  periodStart: string;
  periodEnd: string;
  granularity: string;
  generatedBy?: string | null;
  generatedByUser?: { id: string; name: string } | null;
  summary: Record<string, unknown>;
  createdAt?: string;
}

export interface RestockOrderItem {
  id: string;
  restockOrderId: string;
  productId?: string | null;
  product?: Product | null;
  lineId?: string | null;
  line?: ProductLine | null;
  productName: string;
  unit: RestockItemUnit;
  requestedQty: string | number;
  dispatchedQty?: string | number | null;
  /** Lo que fábrica dijo que salió; no cambia al confirmar la llegada (ahí `dispatchedQty` pasa a ser lo que llegó). */
  factorySentQty?: string | number | null;
  /** Litros por unidad despachada (20 para bidones); congela la conversión del surtido. */
  litersPerUnit?: string | number | null;
  /** Piezas por empaque despachado (24 para una caja de latas); congela la conversión del surtido. */
  unitsPerPackage?: string | number | null;
  prepared: boolean;
  unitPrice?: string | number | null;
  /** Por qué esta partida se despachó distinto de lo pedido. Lo escribe fábrica. */
  notes?: string | null;
  /** Pedido a fábrica v2: hoja del formato (1 líquidos; 2–4 jarcería), congelada al elegir. */
  sheet?: number | null;
  /** v2: separated (azul) | loaded (verde/amarillo) | missing (rojo). */
  factoryMark?: string | null;
  /** v2: lo que se separó o cargó, en empaques; null = lo pedido. */
  factoryQty?: string | number | null;
  separatedAt?: string | null;
  loadedAt?: string | null;
  /** v2: el renglón vino ajustado a mano (supervisor | cashier | office). */
  editedSource?: string | null;
}

/**
 * Un mensaje del pedido a fábrica entre las tablets de la app de fábrica. Solo
 * se ve en la app: no sale en la hoja impresa ni en el panel.
 */
export interface RestockOrderMessage {
  id: string;
  orderId: string;
  authorId?: string | null;
  author?: { id: string; name: string } | null;
  body: string;
  createdAt: string;
}

export interface RestockOrder {
  id: string;
  organizationId?: string;
  branchId: string;
  branch?: Branch | null;
  origin: RestockOrigin;
  status: RestockOrderStatus;
  generatedForDate?: string | null;
  requestedBy?: string | null;
  approvedBy?: string | null;
  sentBy?: string | null;
  sentAt?: string | null;
  /** Cuándo se mandó a fábrica (pasó a `approved`); null en borradores y pedidos viejos. */
  submittedAt?: string | null;
  receivedBy?: string | null;
  receivedAt?: string | null;
  /** Cuándo subió al inventario de la sucursal (null = enviado por fábrica sin confirmar, o franquicia). */
  stockLoadedAt?: string | null;
  /** Nota de quien pidió. */
  notes?: string | null;
  /** Nota de fábrica sobre el envío. Separada para no pisar la de quien pidió. */
  dispatchNotes?: string | null;
  /** Mensajes entre las tablets de fábrica (solo lo llenan los endpoints de `/factory`). */
  messagesCount?: number;
  /** Primera impresión del formato de pedido; desde ahí ya no se cancela. */
  formPrintedAt?: string | null;
  formPrintedBy?: string | null;
  /** Motivo de la cancelación (obligatorio al cancelar un pedido ya enviado a fábrica). */
  cancelReason?: string | null;
  cancelledBy?: string | null;
  cancelledAt?: string | null;
  /** Publicidad que se pidió con este pedido (pie del formato). */
  publicityQty?: number | null;
  /** Lo que se cobra de publicidad y de envío (flete), en pesos. */
  publicityAmount?: number | string | null;
  shippingAmount?: number | string | null;
  /** Bidones vacíos y cajas azules corregidos a mano; `null` = los calcula el formato. */
  bidonTransparentQty?: number | string | null;
  bidonColorQty?: number | string | null;
  blueBoxQty?: number | string | null;
  /** Vacíos que la sucursal regresó a fábrica al recibir (al cambio). */
  returnedBidonTransparentQty?: number | string | null;
  returnedBidonColorQty?: number | string | null;
  returnedBlueBoxQty?: number | string | null;
  items?: RestockOrderItem[];
  /** Cuántas partidas tiene; viene en la lista resumida (`summary`), que no trae `items`. */
  itemsCount?: number;
  /** Partidas despachadas por menos de lo pedido; viene en la lista resumida. */
  shortItemsCount?: number;
  /** Devoluciones a fábrica ligadas al pedido; viene en la lista resumida, que no trae `returns`. */
  returnsCount?: number;
  /** Devoluciones a fábrica ligadas a este pedido: lo que el transportista se llevó de regreso. */
  returns?: FactoryReturn[];
  /**
   * Total del formato de pedido (precio de tienda + bidones vacíos, cajas
   * azules y publicidad) con lo que se envía: cambia al editar lo despachado.
   * `null` en los pedidos de franquicia, que suman su precio de mayoreo congelado.
   */
  total?: number | null;
  /** Desglose de `total`: el producto y cada cargo de fábrica. `null` en franquicias. */
  charges?: RestockOrderCharges | null;
  // Pedido a fábrica v2 (Richi elige, Alex separa, Richi carga, la oficina confirma).
  /** `v2` = elegido con el flujo nuevo. */
  flow?: string | null;
  pickedAt?: string | null;
  /** Consecutivo del pedido; lo recibe al empezar a prepararse (antes, null). */
  folio?: number | null;
  /** Último ajuste del faltante antes de elegirlo ("Editado"): supervisor | cashier | office. */
  editedAt?: string | null;
  editedSource?: string | null;
  separationStartedAt?: string | null;
  hardwareReadyAt?: string | null;
  loadingStartedAt?: string | null;
  senderEntryId?: string | null;
  truckEntryId?: string | null;
  driverEntryId?: string | null;
  /** v2 (detalle): nombres de quién envió, camión y chofer. */
  senderEntry?: { id: string; name: string } | null;
  truckEntry?: { id: string; name: string } | null;
  driverEntry?: { id: string; name: string } | null;
  /** v2 (detalle): cuántos renglones de cada color y cuántos faltan para enviar. */
  progress?: FactoryProgress | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Bidones vacíos y cajas azules que la sucursal regresó a fábrica (al cambio), con su descuento. */
export interface FactoryFormReturned {
  transparent: { qty: number; amount: number };
  color: { qty: number; amount: number };
  blueBoxes: { qty: number; amount: number };
  /** Suma de los tres importes (positiva: se resta). */
  amount: number;
}

/** Lo que se cobra en un pedido a fábrica: el producto y los cargos del pie del formato. */
export interface RestockOrderCharges {
  /** Renglones a precio de tienda (con OTROS). */
  productAmount: number;
  bidones: FactoryFormBidones;
  blueBoxes: { qty: number; amount: number };
  /** Vacíos regresados a fábrica al recibir: importes positivos que se restan. */
  returned: FactoryFormReturned;
  publicity: { amount: number };
  shipping: { amount: number };
  /** Bidones + cajas azules + publicidad + envío, sin devoluciones: Producto + Cargos − Devoluciones = Total. */
  total: number;
  /** Qué cantidades se capturaron a mano (las demás las calculó el formato). */
  manual: { bidonTransparent: boolean; bidonColor: boolean; blueBox: boolean };
}

/** Partida de una devolución a fábrica: se capturó como una venta y descontó lo mismo. */
export interface FactoryReturnItem {
  id: string;
  factoryReturnId: string;
  /** Partida del pedido de surtido con el mismo producto o línea, si el pedido lo traía. */
  restockOrderItemId: string | null;
  productId: string | null;
  lineId: string | null;
  productName: string;
  sku: string | null;
  saleUnit: PosSaleUnit;
  quantity: number;
  /** Sobre qué cayó el descuento: la línea (litros) o el producto (piezas; la pieza de una caja). */
  inventoryLineId: string | null;
  inventoryProductId: string | null;
  /** Lo que salió del inventario de la sucursal: litros si hay `inventoryLineId`, si no piezas. */
  inventoryQuantity: number;
  reason: FactoryReturnReason;
  /** Precio a tienda por unidad de la partida (del formato o el costo del catálogo); null si no hay. */
  unitValue: number | null;
  total: number | null;
}

/**
 * Devolución a fábrica: producto roto o echado a perder que el transportista
 * se lleva de regreso. Sale del inventario de la sucursal (kardex
 * `factory_return`), no toca dinero de la caja y se liga al pedido de surtido.
 */
export interface FactoryReturn {
  id: string;
  organizationId?: string;
  branchId: string;
  branch?: { id: string; code: string; name: string } | null;
  restockOrderId: string | null;
  /** `DEV-SUC01-20260928-0001` */
  folio: string;
  notes: string | null;
  userId: string | null;
  user?: { id: string; name: string } | null;
  /** Importe a precio de tienda; informativo: no cambia el total del pedido. */
  total: number;
  items: FactoryReturnItem[];
  createdAt: string;
}

/** Faltante calculado de una sucursal, listo para convertirse en pedido de surtido. */
export interface BranchShortage {
  lineId?: string | null;
  productId?: string | null;
  name: string;
  unit: RestockItemUnit;
  /** Litros o piezas en existencia (puede ser negativo). */
  stock: number;
  minStock: number;
  /** Litros o piezas que faltan para el mínimo. */
  shortage: number;
  /** Empaques (bidones, garrafas, cajas o piezas) a pedir, ya redondeados por medio empaque. */
  requestedQty: number;
  litersPerUnit?: number | null;
  /** Piezas por empaque para productos por pieza (1 = pieza suelta). */
  unitsPerPackage?: number | null;
  /** Cómo se llama el empaque en el formato de fábrica: bidón, garrafa, caja, bolsa, paquete, pieza. */
  packLabel?: string | null;
}

/**
 * Producto o línea que la sucursal vendió (o dejó en negativo) sin estar ligado
 * a ningún renglón activo del formato de pedido a fábrica: nunca va a entrar al
 * surtido hasta que alguien lo ligue.
 */
export interface UnlinkedRestockItem {
  branchId: string;
  branchCode: string;
  branchName: string;
  lineId: string | null;
  productId: string | null;
  name: string;
  sku: string | null;
  /** Litros para una línea de líquidos, piezas para un producto. */
  unit: "liters" | "pieces";
  /** Existencia actual (normalmente negativa: se vendió sin surtido). */
  stock: number;
  /** Vendido neto (ventas menos anulaciones) desde el primer movimiento. */
  sold: number;
  lastSoldAt: string | null;
}

/** Tipo de renglón del formato de pedido a fábrica. */
export type FactoryFormRowKind = "product" | "section" | "blank";

/**
 * Un renglón del formato de pedido a fábrica (4 hojas, 4 bloques por hoja),
 * ya resuelto para una sucursal o un pedido. `qty` en empaques; `null` cuando
 * el renglón no lleva cantidad (se imprime en blanco para llenar a mano). Una
 * línea o producto ligado a varios renglones (uno por color/aroma) trae en cada
 * uno su parte del reparto, en empaques enteros y el sobrante a los primeros.
 */
export interface FactoryFormRow {
  page: number;
  block: number;
  row: number;
  kind: FactoryFormRowKind;
  label: string;
  packSize: number;
  packLabel: string;
  productId?: string | null;
  lineId?: string | null;
  qty: number | null;
  /** Costo por pieza (`products.cost`). */
  unitCost: number | null;
  /** `qty × unitPrice` si el renglón trae precio a tienda; si no, `qty × packSize × unitCost`. */
  amount: number | null;
  /** Precio a tienda por unidad de Cant (por bidón, garrafa, caja o pieza), del formato de tiendas. */
  unitPrice?: number | null;
  /** Viaja en bidón vacío de 20 L: transparente o de color (HIPOCLORITO, CLORO 20L). */
  bidon?: "transparent" | "color" | null;
  /** Cada caja pedida lleva una caja azul. */
  blueBox?: boolean;
  /**
   * Solo en el formato de stock mínimo (`source.kind = "min_stock"`): el mínimo
   * de la sucursal en su unidad base (litros para líneas, piezas para
   * productos). `qty` es ese mismo mínimo expresado en empaques. Repartido
   * entre renglones, cada uno trae su parte (0 = ligado pero sin parte).
   */
  minStock?: number | null;
}

export interface FactoryFormPage {
  page: number;
  /** Cuatro bloques de columnas, cada uno con sus renglones en orden. */
  blocks: FactoryFormRow[][];
  /** Suma de `amount` de la hoja. */
  total: number;
}

/** Conteo y costo de bidones vacíos del pedido (pie de la hoja 1). */
export interface FactoryFormBidones {
  transparent: { qty: number; amount: number };
  color: { qty: number; amount: number };
}

/** Un renglón del formato tal como lo administra el panel (Punto de venta → Formato de pedido). */
export interface FactoryFormAdminRow {
  id: string;
  page: number;
  block: number;
  row: number;
  kind: FactoryFormRowKind;
  label: string;
  packSize: number;
  packLabel: string;
  unitPrice: number | null;
  bidon: "transparent" | "color" | null;
  blueBox: boolean;
  lineId: string | null;
  productId: string | null;
  /** Nombre de la línea o producto del catálogo al que está ligado. */
  targetName: string | null;
}

/** El formato completo para administrarlo y descargarlo en Excel. */
export interface FactoryFormAdmin {
  rows: FactoryFormAdminRow[];
  charges: FactoryFormCharges;
}

/** Línea o producto del catálogo que se puede ligar a un renglón. */
export interface FactoryFormTarget {
  type: "line" | "product";
  id: string;
  name: string;
  /** Litros por bidón (línea) o piezas por empaque (producto). */
  packSize: number;
  /** Costo del catálogo por empaque, como sugerencia del precio a tienda. */
  cost: number;
  /** Ya está en otro renglón del formato. */
  inForm: boolean;
}

/** Precios de los cargos del pie del formato. */
export interface FactoryFormCharges {
  bidonTransparent: number;
  bidonColor: number;
  blueBox: number;
  publicity: number;
}

/** Un pedido de surtido todavía abierto (pendiente, aprobado o en preparación). */
export interface FactoryFormOpenOrder {
  id: string;
  origin: string;
  status: string;
  createdAt: string;
  itemsCount: number;
}

/** Con qué se precargó la entrada de surtido. */
export interface FactoryFormEntryBasis {
  /** `order`: las partidas de un pedido abierto; `shortages`: el faltante de hoy; `blank`: nada. */
  kind: "order" | "shortages" | "blank";
  orderId?: string | null;
  /** Pedidos abiertos de la sucursal, el más reciente primero. */
  openOrders: FactoryFormOpenOrder[];
}

/** Formato de pedido a fábrica completo, listo para dibujarse en PDF. */
export interface FactoryForm {
  /**
   * Fuente: faltantes recién calculados, un pedido de surtido, los stocks
   * mínimos de la sucursal (la misma hoja, con el mínimo en `Cant`), o la
   * captura de una entrada de surtido (`entry`, precargada y editable).
   */
  source: {
    kind: "shortages" | "order" | "min_stock" | "entry";
    branchId: string;
    orderId?: string | null;
  };
  /** Solo con `source.kind = "entry"`: de dónde salió lo precargado y qué pedidos siguen abiertos. */
  entry?: FactoryFormEntryBasis | null;
  /** Folio del pedido (desde que empieza a prepararse): sale en rojo en todas las hojas impresas. */
  folio?: number | null;
  /** Fecha del pedido o del cálculo (YYYY-MM-DD). */
  date: string;
  /** Sucursal o franquicia: nombre y código. */
  name: string;
  code?: string | null;
  pages: FactoryFormPage[];
  /** Faltantes o partidas que no están en el formato: sección OTROS al final. */
  extras: FactoryFormRow[];
  bidones: FactoryFormBidones;
  /** Cajas azules: una por cada caja pedida de los renglones que la llevan. */
  blueBoxes?: { qty: number; amount: number };
  /** Publicidad del pedido (pie de la hoja 4). */
  publicity?: { qty: number; amount: number };
  /** Envío (flete) del pedido, en pesos (pie de la hoja 4). */
  shipping?: { amount: number };
  /** Precios de los cargos del pie (configurables por organización). */
  charges?: FactoryFormCharges;
  /**
   * Bidones vacíos y cajas azules que el pedido trae capturados a mano (ya
   * puestos en `bidones` y `blueBoxes`); `null` = calculados con las partidas.
   */
  manualCharges?: { bidonTransparent: number | null; bidonColor: number | null; blueBox: number | null };
  /** Vacíos que la sucursal regresó a fábrica al recibir: se restan del total de la última hoja. */
  returned?: FactoryFormReturned;
  /** Suma de las hojas + OTROS + bidones + cajas azules + publicidad. */
  grandTotal: number;
  /**
   * El Back quitó los montos (supervisor de caja): precios e importes en
   * `null` y totales en 0. No se pintan, ni en pantalla ni en el PDF.
   */
  amountsHidden?: boolean;
}

/** Ventas de un periodo en el resumen de sucursal. */
export interface BranchSalesPeriod {
  total: number;
  tickets: number;
  avgTicket: number;
}

/**
 * Resumen de una sucursal o franquicia para el panel: ventas por periodo,
 * inventario bajo mínimo, surtido y la salud derivada. `sales` llega en null
 * sin `posReports:view` e `inventory` sin `posInventory:view`.
 */
export interface BranchStats {
  branchId: string;
  code: string;
  name: string;
  type: BranchType;
  isActive: boolean;
  city: string | null;
  restockCutoffDow: number | null;
  usersCount: number;
  sales: {
    today: BranchSalesPeriod;
    week: BranchSalesPeriod;
    month: BranchSalesPeriod;
    last30: BranchSalesPeriod;
    prev30: BranchSalesPeriod;
    lifetimeTickets: number;
    customersCount: number;
    lastSaleAt: string | null;
  } | null;
  inventory: { belowMinCount: number; trackedCount: number } | null;
  /** Apertura/cierre de hoy contra el horario; null en franquicias. */
  storeToday: StoreDayEvaluation | null;
  restock: {
    openCount: number;
    oldestOpenAt: string | null;
    lastOrderAt: string | null;
    monthCount: number;
  };
  health: BranchHealth;
}

export interface BranchOverview {
  branch: Branch;
  stats: BranchStats;
}

/** Cliente registrado en una sucursal: lo que compró AHÍ con su teléfono. */
export interface BranchCustomerRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  birthday: string | null;
  pricingTier: PricingTier | string;
  source: string | null;
  purchases: number;
  spent: number;
  lastPurchaseAt: string | null;
  firstPurchaseAt: string | null;
}

/** Señal de refetch: hubo una venta (o anulación) en una sucursal. */
export interface PosSalesChangedEvent {
  type: "pos_sales_changed";
  action: "created" | "voided";
  branchId: string;
  saleId: string;
}

/** Señal de refetch: cambió un pedido de surtido (creado, aprobado, enviado, recibido). */
export interface RestockOrdersChangedEvent {
  type: "restock_orders_changed";
  action: "created" | "updated" | "sent" | "received" | "cancelled";
  branchId: string;
  restockOrderId: string;
}

/**
 * Un renglón de un conteo cíclico. Ciego: mientras el conteo está abierto no
 * trae lo esperado; al cerrar, quien no ve existencias (`posInventory`) recibe
 * solo la diferencia, y quien no ve montos (supervisor) recibe `varianceAmount`
 * en `null`.
 */
export interface InventoryCountItem {
  id: string;
  countId: string;
  lineId: string | null;
  productId: string | null;
  name: string;
  sku?: string | null;
  /** `liters` para líneas de líquido, `pieces` para productos (envases y tapas incluidos). */
  unit: "liters" | "pieces";
  /** Litros por bidón/garrafa o piezas por caja: para capturar "envases llenos + abierto". */
  packSize: number;
  /** "bidón", "garrafa", "caja", "pieza"… */
  packLabel: string;
  /** Envase, tapa o similar (categoría Envase o producto de una regla de envase de la caja). */
  isContainer: boolean;
  /** Categoría del catálogo (Líquidos, Jarciería…), para agrupar el inventario completo; solo al leer el conteo. */
  category?: string | null;
  abcClass: AbcClass;
  selectionReason: InventoryCountSelection;
  countedQty: number | null;
  countedAt: string | null;
  recountQty: number | null;
  recountedAt: string | null;
  /** Fuera de tolerancia con el primer conteo: hay que recontar antes de cerrar. */
  needsRecount: boolean;
  /** Lo esperado a la hora del conteo; null si el conteo sigue abierto o si quien pregunta no ve existencias. */
  expectedQty: number | null;
  /** Contado (o recontado) − esperado; null mientras está abierto. */
  varianceQty: number | null;
  /** Diferencia a precio de tienda; null para quien no ve montos. */
  varianceAmount: number | null;
  status: InventoryCountItemStatus;
  revertedAt?: string | null;
  revertReason?: string | null;
}

export interface InventoryCount {
  id: string;
  organizationId?: string;
  branchId: string;
  branch?: { id: string; code: string; name: string } | null;
  status: InventoryCountStatus;
  /** `random` = cíclico (30 al azar); `full` = inventario completo de la sucursal. */
  kind: InventoryCountKind;
  startedBy: string | null;
  startedByUser?: { id: string; name: string } | null;
  startedAt: string;
  closedAt: string | null;
  closedBy: string | null;
  closedByUser?: { id: string; name: string } | null;
  cancelledAt?: string | null;
  /** La caja tenía ventas sin subir al cerrar: la diferencia se recalcula al sincronizar. */
  pendingSync: boolean;
  notes: string | null;
  items?: InventoryCountItem[];
  /** Renglones contados / total (en listados, sin `items`). */
  countedItems?: number;
  totalItems?: number;
  /** Renglones cuyo ajuste revirtió el administrador. */
  revertedItems?: number;
  /** Renglones del conteo cerrado con diferencia distinta de 0 (ajustados o revertidos). */
  varianceItems?: number;
  /** % (0–100, 1 decimal) de renglones dentro de tolerancia al cerrar (exactitud del conteo); null si está abierto. */
  accuracy?: number | null;
  /** Suma de diferencias a precio de tienda (negativo = merma); null para quien no ve montos. */
  netVarianceAmount?: number | null;
}

/** Indicadores de conteos por sucursal en un periodo (panel). */
export interface InventoryCountBranchStats {
  branchId: string;
  code: string;
  name: string;
  counts: number;
  itemsCounted: number;
  /** % (0–100, 1 decimal) de renglones dentro de tolerancia en el periodo. */
  accuracy: number | null;
  /** Merma neta a precio de tienda (negativo = faltante). */
  netVarianceAmount: number;
  /** % (0–100, 1 decimal) del catálogo de la sucursal contado en el periodo. */
  coverage: number | null;
  lastCountAt: string | null;
}

export interface InventoryCountStats {
  from: string;
  to: string;
  branches: InventoryCountBranchStats[];
  /** Productos con más diferencia en el periodo (por valor absoluto en pesos). */
  topVariances: Array<{
    lineId: string | null;
    productId: string | null;
    name: string;
    unit: "liters" | "pieces";
    varianceQty: number;
    varianceAmount: number;
    counts: number;
  }>;
}

/** Lista de precios de una ciudad (Tepic, Tapachula…). */
export interface PriceList {
  id: string;
  organizationId?: string;
  name: string;
  notes?: string | null;
  /** Renglones con precio propio. */
  itemsCount?: number;
  branches?: Array<{ id: string; code: string; name: string }>;
  createdAt?: string;
  updatedAt?: string;
}

/** Producto del catálogo con su precio general y, si lo trae, el de la lista. */
export interface PriceListProductRow {
  productId: string;
  name: string;
  sku: string | null;
  categoryName: string | null;
  basePrice: number;
  baseWholesalePrice: number | null;
  /** null = la lista no trae este producto: cobra el precio general. */
  listPrice: number | null;
  listWholesalePrice: number | null;
  updatedAt: string | null;
}

export interface PriceListDetail extends PriceList {
  products: PriceListProductRow[];
}

/** Vista previa del Excel de eleventa contra el catálogo. No escribe nada. */
export interface PriceListImportPreviewRow {
  /** Posición en el Excel (renglón de eleventa). */
  row: number | null;
  posId: string | null;
  name: string;
  price: number;
  wholesalePrice: number | null;
  /** Producto empatado por nombre; null = hay que ligarlo a mano. */
  product: { id: string; name: string; sku: string | null; basePrice: number; baseWholesalePrice: number | null } | null;
  /** Lo que la lista tiene hoy para ese producto. */
  currentPrice: number | null;
  currentWholesalePrice: number | null;
  /** new = no estaba en la lista, changed = cambia, same = igual. */
  status: "new" | "changed" | "same" | "unmatched";
  /**
   * Cómo se empató: con lo ligado en una importación anterior (saved), por
   * nombre, o propuesto por el código de eleventa cuando el nombre no coincide
   * (llega sin marcar para que se confirme).
   */
  matchedBy: "saved" | "name" | "code" | null;
  /** El Back propone marcarlo: empate por nombre sin dudas y con algo que guardar. */
  suggestInclude: boolean;
  warnings: string[];
}

export interface PriceListImportPreview {
  rows: PriceListImportPreviewRow[];
  summary: { total: number; matched: number; unmatched: number; changed: number; same: number; newItems: number; warnings: number };
  /** Productos del catálogo que el Excel no trae: cobrarán el precio general. */
  notInSheet: Array<{ id: string; name: string; sku: string | null; basePrice: number }>;
}

/** Sucursal con caja y la lista con la que cobra (null = precio general). */
export interface PriceListBranch {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  priceListId: string | null;
}

/** Las listas lado a lado: precio general y, por lista, el suyo si lo trae. */
export interface PriceListComparison {
  lists: PriceList[];
  branches: PriceListBranch[];
  products: Array<{
    productId: string;
    name: string;
    sku: string | null;
    categoryName: string | null;
    basePrice: number;
    baseWholesalePrice: number | null;
    /** Por id de lista; la lista que no trae el producto no aparece. */
    prices: Record<string, { price: number; wholesalePrice: number | null }>;
  }>;
}
