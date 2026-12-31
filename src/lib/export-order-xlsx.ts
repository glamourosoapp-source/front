import * as XLSX from "xlsx";
import { orderCreatorLabel, orderTeamLabel, paymentMethodLabel, paymentStatusLabel } from "@/constants/orders";
import { businessTimeZone } from "@/lib/business-time";
import { formatDateOnly } from "@/lib/format-date-only";
import { orderItemPresentation, orderNoteAddress } from "@glamouroso/shared";
import type { Order } from "@/types";

const statusLabels: Record<string, string> = {
  new: "Nuevo",
  processing: "En proceso",
  delivered: "Entregado",
  cancelled: "Cancelado",
};

// Timestamp en la timezone del negocio, no la del navegador que exporta.
function formatDate(value: string | Date | undefined) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-MX", {
    timeZone: businessTimeZone(),
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function money(value: string | number | undefined) {
  return Number(value || 0).toFixed(2);
}

export function exportOrderToXlsx(order: Order) {
  const customer = order.customer;
  const items = order.items || [];
  // Mismo domicilio que imprime la nota: el elegido para el pedido.
  const address = orderNoteAddress(order);

  const infoRows: (string | number)[][] = [
    ["Folio", order.orderNumber],
    ["Fecha", formatDate(order.createdAt)],
    ["Estado", statusLabels[order.status] || order.status],
    ["Estado de pago", paymentStatusLabel(order.paymentStatus)],
    ["Metodo de pago", paymentMethodLabel(order.paymentMethod)],
    ["Creado por", orderCreatorLabel(order)],
    ["Teléfono de quien creó", order.creator?.phone || "—"],
    ["Equipo", orderTeamLabel(order)],
    ["Cliente", customer?.name || "—"],
    ["WhatsApp", customer?.phone || "—"],
    ["Calle y número", address.street || "—"],
    ["Colonia", address.colony || "—"],
    ["Municipio", address.city || "—"],
    ["Código postal", address.postalCode || "—"],
    ["Direccion de entrega", order.deliveryAddress || "—"],
    ["Zona de entrega", (order as { deliveryZone?: string }).deliveryZone || "—"],
    [
      "Fecha de entrega",
      order.scheduledDeliveryDate
        ? formatDateOnly(order.scheduledDeliveryDate, {
            weekday: "long",
            day: "2-digit",
            month: "long",
            year: "numeric",
          })
        : "Sin fecha",
    ],
    ["Horario de entrega", order.deliveryTimeWindow || "—"],
    ["Notas del cliente", (order as { customerNotes?: string }).customerNotes || "—"],
    ["Notas internas", (order as { internalNotes?: string }).internalNotes || "—"],
    [],
    ["Producto", "Presentación", "Cantidad", "Lista", "Precio unit.", "Subtotal"],
  ];

  const itemRows = items.map((item) => [
    item.productName,
    orderItemPresentation(item),
    Number(item.quantity),
    item.priceTier === "wholesale" ? "Mayoreo" : "Menudeo",
    Number(item.unitPrice),
    Number(item.total),
  ]);

  const subtotal = (order as { subtotal?: string | number }).subtotal;
  const deliveryFee = (order as { deliveryFee?: string | number }).deliveryFee;
  const containersCount = (order as { containersCount?: number }).containersCount;
  const containersFee = (order as { containersFee?: string | number }).containersFee;
  const discount = (order as { discount?: string | number }).discount;

  const totalsRows: (string | number)[][] = [
    [],
    ["", "", "", "", "Subtotal", money(subtotal ?? order.total)],
  ];

  if (Number(containersFee || 0) > 0) {
    totalsRows.push(["", "", "", "", `Bidones (${Number(containersCount || 0)})`, money(containersFee)]);
  }
  if (Number(deliveryFee || 0) > 0) {
    totalsRows.push(["", "", "", "", "Envio", money(deliveryFee)]);
  }
  if (Number(discount || 0) > 0) {
    totalsRows.push(["", "", "", "", "Descuento", money(discount)]);
  }
  totalsRows.push(["", "", "", "", "Total", money(order.total)]);

  const sheetData = [...infoRows, ...itemRows, ...totalsRows];
  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  worksheet["!cols"] = [{ wch: 28 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 14 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Pedido");

  const filename = `${order.orderNumber.replace(/[^\w-]/g, "_")}.xlsx`;
  XLSX.writeFile(workbook, filename);
}
