"use client";

import { Fragment, useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  orderCreatorLabel,
  orderStatusLabel,
  orderTeamLabel,
  paymentMethodLabel,
  paymentStatusLabel,
} from "@/constants/orders";
import { businessTimeZone } from "@/lib/business-time";
import { formatDateOnly } from "@/lib/format-date-only";
import { orderItemPresentation, orderNoteAddress, taxRegimeLabel, type PresentationProduct } from "@glamouroso/shared";
import type { Order } from "@/types";

function money(value: string | number | undefined) {
  return `$${Number(value || 0).toFixed(2)}`;
}

// La nota impresa lleva la hora del negocio, no la del navegador que imprime.
function formatCreatedAt(value: string | Date | undefined) {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-MX", {
    timeZone: businessTimeZone(),
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export interface PrintableOrder extends Omit<Order, "items"> {
  items?: Array<{
    id: string;
    productName: string;
    unit?: string;
    quantity: string | number;
    unitPrice: string | number;
    /** "wholesale" pinta la partida de rojo y le agrega la marca MAYOREO. */
    priceTier?: "retail" | "wholesale";
    total: string | number;
    notes?: string | null;
    /** De aquí sale la presentación (20L, Caja…); null si ya no está en el catálogo. */
    product?: PresentationProduct | null;
  }>;
}

const labelCell: CSSProperties = {
  background: "#d9d9d9",
  border: "1px solid #111",
  padding: "2px 6px",
  fontWeight: 700,
  fontSize: 9,
  textTransform: "uppercase",
  letterSpacing: 0.3,
  textAlign: "center",
};

const valueCell: CSSProperties = {
  border: "1px solid #111",
  padding: "3px 6px",
  fontSize: 11,
  textAlign: "center",
  minHeight: 18,
};

const productHeadCell: CSSProperties = {
  background: "#404040",
  color: "#fff",
  border: "1px solid #111",
  padding: "3px 6px",
  fontWeight: 700,
  fontSize: 9,
  textTransform: "uppercase",
};

const productCell: CSSProperties = {
  border: "1px solid #111",
  padding: "3px 6px",
  fontSize: 11,
};

/**
 * Partida de mayoreo dentro de la nota. Va en rojo, pero la impresión puede
 * salir en blanco y negro: por eso además lleva la marca textual "MAYOREO" y
 * negritas, que sí sobreviven a una impresora monocromática.
 * `printColorAdjust` obliga al navegador a respetar el color al imprimir.
 */
const wholesaleCell: CSSProperties = {
  color: "#c62828",
  fontWeight: 700,
  WebkitPrintColorAdjust: "exact",
  printColorAdjust: "exact",
};

const wholesaleTag: CSSProperties = {
  fontSize: 8,
  fontWeight: 700,
  letterSpacing: 0.4,
  border: "1px solid #c62828",
  borderRadius: 2,
  padding: "0 3px",
  marginLeft: 4,
  whiteSpace: "nowrap",
};

/**
 * Cuerpo de la nota de remisión de un pedido. Replica el acomodo de la nota
 * física de Glamouroso. Sin logo ni folio de remisión: se imprime sobre hojas
 * membretadas que ya los traen preimpresos, por eso arranca con espacio arriba.
 * No se monta solo: lo envuelven OrderPrintSheet (un pedido) u OrdersPrintSheets
 * (varios, una nota por hoja) para imprimir, y OrderNotePreviewDialog para verla
 * en pantalla y bajarla como imagen sin marcar el pedido como impreso.
 */
export function OrderNote({ order }: { order: PrintableOrder }) {
  const items = order.items || [];
  const customer = order.customer;
  // Bloque de domicilio: el elegido para el pedido, no el principal del cliente.
  const address = orderNoteAddress(order);
  const deliveryDate = order.scheduledDeliveryDate
    ? formatDateOnly(order.scheduledDeliveryDate, {
        weekday: "long",
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : "Sin fecha";

  // Cada fila del bloque de datos es un par [etiqueta gris, valor], en 3 columnas.
  const infoRows: Array<Array<[string, string]>> = [
    [
      ["Nombre", customer?.name || "—"],
      ["Teléfono", customer?.phone || "—"],
      // Con folio de ruta (lo recibe al imprimirse por primera vez) va primero:
      // es el número con el que la entrega se cierra en Folios.
      order.routeFolio
        ? ["Folio · Número de pedido", `${order.routeFolio} · ${order.orderNumber}`]
        : ["Número de pedido", order.orderNumber],
    ],
    [
      ["Calle y número", address.street || "—"],
      ["Colonia", address.colony || "—"],
      ["Fecha", formatCreatedAt(order.createdAt)],
    ],
    [
      ["Municipio", address.city || "—"],
      ["Código postal", address.postalCode || "—"],
      ["Estatus", `${orderStatusLabel(order.status)} · ${paymentStatusLabel(order.paymentStatus)}`],
    ],
    // Solo cuando el cliente factura: la nota de los demás no cambia de alto.
    ...(customer?.taxId
      ? [
          [
            ["RFC", customer.taxId],
            ["Razón social", customer.legalName || "—"],
            ["Régimen fiscal", taxRegimeLabel(customer.taxRegime) || customer.taxRegime || "—"],
          ] as Array<[string, string]>,
        ]
      : []),
    [
      ["Zona de entrega", order.deliveryZone || "—"],
      ["Fecha de entrega", deliveryDate],
      ["Horario", order.deliveryTimeWindow || "—"],
    ],
    [
      ["Asesor", orderCreatorLabel(order)],
      ["Teléfono asesor", order.creator?.phone || "—"],
      ["Equipo", orderTeamLabel(order)],
    ],
  ];

  return (
    <div
      style={{
        fontFamily: "Arial, sans-serif",
        color: "#111",
        fontSize: 11,
        // Deja libre la franja superior donde la hoja membretada trae el
        // logotipo y el folio de la nota de remisión.
        paddingTop: 90,
      }}
    >
      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 10 }}>
        <tbody>
          {infoRows.map((row, i) => (
            <Fragment key={i}>
              <tr>
                {row.map(([label]) => (
                  <td key={label} style={{ ...labelCell, width: "33.33%" }}>
                    {label}
                  </td>
                ))}
              </tr>
              <tr>
                {row.map(([label, value]) => (
                  <td key={label} style={valueCell}>
                    {value}
                  </td>
                ))}
              </tr>
            </Fragment>
          ))}
          <tr>
            <td style={labelCell} colSpan={2}>
              Dirección de entrega
            </td>
            <td style={labelCell}>Método de pago</td>
          </tr>
          <tr>
            <td style={valueCell} colSpan={2}>
              {order.deliveryAddress || customer?.address || "—"}
            </td>
            <td style={valueCell}>{paymentMethodLabel(order.paymentMethod)}</td>
          </tr>
          {order.customerNotes || order.internalNotes ? (
            <>
              <tr>
                <td style={labelCell} colSpan={3}>
                  Notas
                </td>
              </tr>
              <tr>
                <td style={{ ...valueCell, textAlign: "left" }} colSpan={3}>
                  {order.customerNotes ? <div>Cliente: {order.customerNotes}</div> : null}
                  {order.internalNotes ? <div>Internas: {order.internalNotes}</div> : null}
                </td>
              </tr>
            </>
          ) : null}
        </tbody>
      </table>

      <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: 10 }}>
        <thead>
          <tr>
            <th style={{ ...productHeadCell, width: 70 }}>Cantidad</th>
            <th style={{ ...productHeadCell, width: 90 }}>Presentación</th>
            <th style={{ ...productHeadCell, textAlign: "left" }}>Producto</th>
            {/* Columna vacía para palomear a la entrega, como en la nota física. */}
            <th style={{ ...productHeadCell, width: 24 }}>✓</th>
            <th style={{ ...productHeadCell, width: 90, textAlign: "right" }}>Precio unitario</th>
            <th style={{ ...productHeadCell, width: 90, textAlign: "right" }}>Precio total</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const wholesale = item.priceTier === "wholesale";
            const cell: CSSProperties = wholesale
              ? { ...productCell, ...wholesaleCell }
              : productCell;
            return (
              <tr key={item.id}>
                <td style={{ ...cell, textAlign: "center" }}>{Number(item.quantity)}</td>
                <td style={{ ...cell, textAlign: "center", fontWeight: 700 }}>{orderItemPresentation(item)}</td>
                <td style={cell}>
                  {item.productName}
                  {wholesale ? <span style={wholesaleTag}>MAYOREO</span> : null}
                  {item.notes ? <div style={{ fontSize: 9, color: "#555" }}>{item.notes}</div> : null}
                </td>
                <td style={cell} />
                <td style={{ ...cell, textAlign: "right" }}>{money(item.unitPrice)}</td>
                <td style={{ ...cell, textAlign: "right" }}>{money(item.total)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <tbody>
          <tr>
            <td style={{ verticalAlign: "top", paddingRight: 16, fontSize: 9, color: "#333" }}>
              <div>
                Al recibir confirmo que el producto está completo; si algo no se entrega o no está
                en condiciones de recibir, solicitar descontar de la nota o hacer la anotación para
                la reposición.
              </div>
              <div style={{ fontWeight: 700, marginTop: 4 }}>
                Una vez recibido no hay cambios ni devoluciones.
              </div>
            </td>
            <td style={{ width: 220, verticalAlign: "top" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  <tr>
                    <td style={labelCell}>Subtotal</td>
                    <td style={{ ...valueCell, textAlign: "right" }}>
                      {money(order.subtotal ?? order.total)}
                    </td>
                  </tr>
                  {Number(order.containersFee || 0) > 0 ? (
                    <tr>
                      <td style={labelCell}>
                        Bidones ({Number(order.containersCount || 0)} ×{" "}
                        {money(
                          Number(order.containersFee) /
                            Math.max(1, Number(order.containersCount || 0))
                        )}
                        )
                      </td>
                      <td style={{ ...valueCell, textAlign: "right" }}>
                        {money(order.containersFee)}
                      </td>
                    </tr>
                  ) : null}
                  {Number(order.deliveryFee || 0) > 0 ? (
                    <tr>
                      <td style={labelCell}>Envío</td>
                      <td style={{ ...valueCell, textAlign: "right" }}>{money(order.deliveryFee)}</td>
                    </tr>
                  ) : null}
                  {Number(order.discount || 0) > 0 ? (
                    <tr>
                      <td style={labelCell}>Descuento</td>
                      <td style={{ ...valueCell, textAlign: "right" }}>-{money(order.discount)}</td>
                    </tr>
                  ) : null}
                  <tr>
                    <td style={{ ...labelCell, fontSize: 11 }}>Total</td>
                    <td style={{ ...valueCell, textAlign: "right", fontWeight: 700, fontSize: 13 }}>
                      {money(order.total)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Solo en cliente: el portal necesita document.body. */
function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

/**
 * Hoja imprimible de UN pedido: solo visible al imprimir (clase print-only).
 * Se monta por portal como hijo directo de <body> para que al imprimir el resto
 * del dashboard se pueda sacar del flujo (ver @media print en globals.css) y la
 * hoja ocupe solo su propio alto, sin páginas en blanco al final.
 */
export function OrderPrintSheet({ order }: { order: PrintableOrder }) {
  const mounted = useMounted();
  if (!mounted) return null;
  return createPortal(
    <div className="print-only">
      <OrderNote order={order} />
    </div>,
    document.body
  );
}

/**
 * Varias notas en una sola impresión (botón "Imprimir notas" del listado):
 * una nota por hoja, salto de página entre notas y ninguno después de la
 * última para no dejar una página en blanco al final.
 */
export function OrdersPrintSheets({ orders }: { orders: PrintableOrder[] }) {
  const mounted = useMounted();
  if (!mounted || !orders.length) return null;
  return createPortal(
    <div className="print-only">
      {orders.map((order, index) => (
        <div
          key={order.id}
          style={{ breakAfter: index < orders.length - 1 ? "page" : "auto" }}
        >
          <OrderNote order={order} />
        </div>
      ))}
    </div>,
    document.body
  );
}
