import { describe, expect, it } from "bun:test";
import { orderPresentation } from "@glamouroso/shared";
import type { Product } from "@/types";
import { lineItemsError, newLineItem, orderTotals, sortPresentations, withPresentation } from "./OrderItemsEditor";

const category = { id: "c", name: "Líquidos" };
const cloro20 = { id: "c20", name: "CLORO 20 LITROS", unit: "litro", price: 130, lineId: "l", category } as Product;
const cloro5 = { id: "c5", name: "CLORO 5 LITROS", unit: "litro", price: 45, lineId: "l", category } as Product;

describe("cambio de presentación en una partida", () => {
  it("cambia al SKU de la presentación, con su precio y su bidón", () => {
    const item = { ...newLineItem(cloro20, "retail"), quantity: 2 };
    expect(orderTotals([item]).containersCount).toBe(2);
    const next = withPresentation(item, "5L", [cloro5, cloro20]);
    expect(next.productId).toBe("c5");
    expect(next.unitPrice).toBe(45);
    expect(next.quantity).toBe(2);
    expect(orderTotals([next]).containersCount).toBe(0);
    expect(lineItemsError([next])).toBeNull();
  });

  it("una presentación que no existe marca error y no se puede guardar", () => {
    const item = newLineItem(cloro20, "retail");
    const wrong = withPresentation(item, "Caja", [cloro5, cloro20]);
    expect(wrong.productId).toBe("c20");
    expect(lineItemsError([wrong])).toContain("no existe en Caja");
    expect(orderTotals([wrong]).subtotal).toBe(0);
    const fixed = withPresentation(wrong, orderPresentation(cloro20), [cloro5, cloro20]);
    expect(lineItemsError([fixed])).toBeNull();
  });

  it("un producto sin precio no se puede guardar en $0", () => {
    const item = newLineItem({ ...cloro20, price: 0 } as Product, "retail");
    expect(lineItemsError([item])).toContain("no tiene precio");
  });
});

it("las presentaciones se listan de menor a mayor y sin repetir", () => {
  expect(sortPresentations(["20L", "2L", "Caja", "10L", "1/2L", "1L", "Pieza", "2L"])).toEqual([
    "Pieza", "Caja", "1/2L", "1L", "2L", "10L", "20L",
  ]);
});
