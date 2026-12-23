import { describe, expect, it } from "bun:test";
import { CONTAINER_UNIT_PRICE, PRICING_TIERS } from "@glamouroso/shared/constants";
import { bulkBreakdownParts } from "./bulk-breakdown";
import type { PosCatalog, PosCatalogLine } from "@/types";
import { bulkPricesOf, deliveryContainers, lineFromBulk, priceTicket, type PosLine } from "./ticket";

const catalog = {
  version: "v",
  products: [
    { id: "cloro20", name: "CLORO 20 LITROS", unit: "litro", price: 200, stock: null, returnableContainer: true },
    { id: "cloro4", name: "CLORO 4 LITROS", unit: "litro", price: 55, stock: null, returnableContainer: false },
    { id: "escoba", name: "ESCOBA", unit: "pieza", price: 45, stock: null },
  ],
  lines: [],
} as unknown as PosCatalog;

function piece(productId: string, quantity: number): PosLine {
  return {
    key: productId,
    kind: "piece",
    productId,
    lineId: null,
    code: productId,
    name: productId,
    unit: "pieza",
    quantity,
    priceTier: PRICING_TIERS.RETAIL,
  };
}

describe("deliveryContainers", () => {
  it("cobra 1 bidón por pieza de un producto que lo lleva, como el CRM", () => {
    const result = deliveryContainers([piece("cloro20", 3), piece("cloro4", 2), piece("escoba", 1)], catalog);
    expect(result).toEqual({ count: 3, fee: 3 * CONTAINER_UNIT_PRICE });
  });

  it("sin productos de 20 L, o sin catálogo, no cobra bidones", () => {
    expect(deliveryContainers([piece("escoba", 4)], catalog)).toEqual({ count: 0, fee: 0 });
    expect(deliveryContainers([piece("cloro20", 1)], null)).toEqual({ count: 0, fee: 0 });
  });
});

describe("litros sueltos (granel)", () => {
  const ajax = {
    id: "ajax",
    name: "AJAX HESPEL",
    bidonPrice: 178,
    bidonWholesalePrice: 178,
    literPrice: 16,
    literWholesalePrice: 14,
    litersPerBidon: 20,
  } as unknown as PosCatalogLine;
  const conLinea = { ...catalog, lines: [ajax] } as PosCatalog;

  it("se cobran a mayoreo sin que el cajero lo pida", () => {
    const [line] = priceTicket([lineFromBulk(ajax, 25)], conLinea).lines;
    expect(line!.total).toBe(178 + 5 * 14);
    expect(line!.appliedTier).toBe(PRICING_TIERS.WHOLESALE);
    expect(bulkPricesOf(ajax)).toEqual({ bidonPrice: 178, literPrice: 14 });
  });

  it("5 y 10 L toman el mayoreo de la garrafa de su línea", () => {
    const garrafa = (liters: number, wholesalePrice: number, lineId = "ajax") => ({
      id: `${lineId}-${liters}`, name: `${liters} L`, unit: "litro", price: wholesalePrice + 8, wholesalePrice, litersPerUnit: liters, lineId, stock: null,
    });
    const conGarrafas = {
      ...conLinea,
      products: [garrafa(5, 57), garrafa(10, 106), garrafa(5, 1, "otra")],
    } as unknown as PosCatalog;
    const total = (liters: number) => priceTicket([lineFromBulk(ajax, liters)], conGarrafas).subtotal;
    expect(total(5)).toBe(57);
    expect(total(10)).toBe(106);
    expect(total(25)).toBe(235);
    const [line] = priceTicket([lineFromBulk(ajax, 27)], conGarrafas).lines;
    expect(bulkBreakdownParts(line!.breakdown, (v) => `$${v}`, String)).toEqual([
      "1 bidón × $178",
      "1 garrafa 5 L × $57",
      "2 L × $14",
    ]);
  });

  it("un ticket pendiente guardado en menudeo también se cobra a mayoreo", () => {
    const vieja = { ...lineFromBulk(ajax, 7), priceTier: PRICING_TIERS.RETAIL };
    expect(priceTicket([vieja], conLinea).subtotal).toBe(98);
  });
});
