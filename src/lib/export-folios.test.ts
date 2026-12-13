import { describe, expect, test } from "bun:test";
import type { FolioRow } from "@/types";
import { FOLIOS_EXPORT_HEADERS, folioExportStatus, folioToExportRow } from "./export-folios";

const TZ = "America/Mexico_City";

function row(overrides: Partial<FolioRow> = {}): FolioRow {
  return {
    id: "o1",
    routeFolio: 60940,
    orderNumber: "ORD-20261203-0007",
    status: "new",
    paymentStatus: "unpaid",
    paymentMethod: "efectivo",
    total: "620.00",
    source: "manual",
    // 3 dic 23:30 en México = 4 dic 05:30 UTC: la fecha del Excel es el día del negocio.
    createdAt: "2026-12-04T05:30:00.000Z",
    printedAt: "2026-12-04T16:00:00.000Z",
    sentOn: "2026-12-04",
    scheduledDeliveryDate: "2026-12-05",
    deliveredOn: null,
    daysToDeliver: null,
    deliveryConfirmedAt: null,
    deliveryConfirmer: null,
    deliveryNote: null,
    posSaleId: null,
    posSale: null,
    customer: { id: "c1", name: "Cliente Uno" },
    creator: { id: "u1", name: "Max", team: { id: "t1", name: "Glamouroso" } },
    ...overrides,
  };
}

const day = (value: unknown) => (value instanceof Date ? value.toISOString().slice(0, 10) : value);

describe("exportación de Folios a Excel", () => {
  test("un renglón por confirmar no inventa pago ni fecha de entrega", () => {
    const cells = folioToExportRow(row(), TZ);
    expect(cells).toHaveLength(FOLIOS_EXPORT_HEADERS.length);
    expect(cells[0]).toBe(60940);
    expect(day(cells[1])).toBe("2026-12-03");
    expect(day(cells[2])).toBe("2026-12-04");
    expect(cells[3]).toBe("Cliente Uno");
    expect(cells[4]).toBe("Max");
    // Sin desglose del servidor: las columnas quedan vacías, no en cero.
    expect(cells[5]).toBeNull();
    expect(cells[7]).toBeNull();
    expect(cells[13]).toBe(620);
    expect(cells[14]).toBe("Por confirmar");
    expect(cells[15]).toBe("");
    expect(cells[16]).toBeNull();
    expect(cells[17]).toBeNull();
    expect(cells[18]).toBe("");
  });

  test("confirmado: estatus de pago, forma de pago, fecha real y días en entregar", () => {
    const cells = folioToExportRow(
      row({
        status: "delivered",
        paymentStatus: "paid",
        paymentMethod: "transferencia",
        deliveredOn: "2026-12-06",
        daysToDeliver: 2,
        deliveryConfirmedAt: "2026-12-06T18:00:00.000Z",
        deliveryNote: "La recibió la vecina",
      }),
      TZ
    );
    expect(cells[14]).toBe("Pagado");
    expect(cells[15]).toBe("Transferencia");
    expect(day(cells[16])).toBe("2026-12-06");
    expect(cells[17]).toBe(2);
    expect(cells[18]).toBe("La recibió la vecina");
  });

  test("desglose: productos + envío + bidones − descuento + ajuste = cantidad", () => {
    // Llevó 3 bidones: dio 1 vacío a cambio y se le cobraron 2.
    const cells = folioToExportRow(
      row({
        total: "585.00",
        subtotal: "540.00",
        deliveryFee: "30.00",
        containersCount: 2,
        containersFee: "50.00",
        deliveryContainersExchanged: 1,
        discount: "20.00",
        deliveryAdjustment: "-15.00",
      }),
      TZ
    );
    expect(cells.slice(5, 14)).toEqual([540, 30, 3, 2, 50, 1, 20, -15, 585]);
    const [productos, envio, , , bidones, , descuento, ajuste, cantidad] = cells.slice(5, 14) as number[];
    expect(productos + envio + bidones - descuento + ajuste).toBe(cantidad);
  });

  test("venta a domicilio de caja: el asesor es la sucursal", () => {
    const cells = folioToExportRow(
      row({ posSaleId: "s1", posSale: { branch: { id: "b1", code: "TES", name: "Tesistán" } } }),
      TZ
    );
    expect(cells[4]).toBe("Sucursal Tesistán");
  });

  test("cancelados y eliminados conservan el folio y dicen su estado", () => {
    expect(folioExportStatus(row({ status: "cancelled" }))).toBe("Cancelado");
    expect(folioExportStatus(row({ status: "deleted" }))).toBe("Eliminado");
    expect(folioExportStatus(row({ status: "delivered" }))).toBe("Por confirmar");
  });
});
