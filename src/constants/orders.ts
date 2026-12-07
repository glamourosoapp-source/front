import { ORDER_PAYMENT_METHODS } from "@glamouroso/shared";

// Las formas de pago viven en el contrato (`ORDER_PAYMENT_METHODS`): son las
// mismas que acepta la confirmación de entrega de Folios.
export const PAYMENT_METHOD_OPTIONS = [
  { value: "", label: "Sin especificar" },
  ...ORDER_PAYMENT_METHODS,
] as const;

export const PAYMENT_STATUS_OPTIONS = [
  { value: "unpaid", label: "Sin pagar" },
  { value: "paid", label: "Pagado" },
  { value: "partial", label: "Parcial" },
  { value: "refunded", label: "Reembolsado" },
] as const;

/** Estados elegibles en selects; "draft" queda fuera: solo se entra/sale por guardar borrador y confirmar. */
export const ORDER_STATUS_OPTIONS = [
  { value: "new", label: "Nuevo" },
  { value: "processing", label: "En proceso" },
  { value: "delivered", label: "Entregado" },
  { value: "cancelled", label: "Cancelado" },
] as const;

export function orderStatusLabel(value: string | null | undefined) {
  if (value === "draft") return "Borrador";
  // Eliminado: no está en el select porque no se llega por edición, sino con
  // el botón de eliminar (y se sale restaurando desde la papelera).
  if (value === "deleted") return "Eliminado";
  if (!value) return "—";
  return ORDER_STATUS_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function paymentMethodLabel(value: string | null | undefined) {
  if (!value) return "—";
  const found = PAYMENT_METHOD_OPTIONS.find((o) => o.value === value);
  return found?.label ?? value;
}

export function paymentStatusLabel(value: string | null | undefined) {
  if (!value) return "—";
  const found = PAYMENT_STATUS_OPTIONS.find((o) => o.value === value);
  return found?.label ?? value;
}

export function orderCreatorLabel(order: {
  source?: string;
  creator?: { name: string } | null;
  posSale?: { branch?: { code: string; name: string } | null } | null;
}) {
  if (order.source === "whatsapp") return "Agente IA";
  // Venta a domicilio: el vendedor es la sucursal (su usuario de caja).
  if (order.posSale?.branch) return `Sucursal ${order.posSale.branch.name}`;
  return order.creator?.name ?? "—";
}

/** Equipo del creador; los pedidos históricos de WhatsApp sin creador caen a "Glamouroso IA". */
export function orderTeamLabel(order: {
  source?: string;
  creator?: { team?: { name: string } | null } | null;
}) {
  if (order.creator?.team?.name) return order.creator.team.name;
  return order.source === "whatsapp" ? "Glamouroso IA" : "—";
}
