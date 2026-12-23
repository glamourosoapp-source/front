import { CONTAINER_UNIT_PRICE, POS_SALE_UNITS, PRICING_TIERS } from "@glamouroso/shared/constants";
import type { PricingTier } from "@glamouroso/shared/constants";
import { bulkUnitPrices, priceBulkLiters, pricePieces } from "@glamouroso/shared/pos-pricing";
import type { BulkGarrafaCharge } from "@glamouroso/shared/pos-pricing";
import type { PosCatalog, PosCatalogLine, PosCatalogProduct } from "@/types";

/**
 * Una partida del ticket en la caja.
 *
 * Dos formas, como en el servidor: `piece` es un envase del catálogo y `liter`
 * son litros sueltos servidos de una línea. Los precios que calcula este módulo
 * son **vista previa**: el importe que se cobra lo resuelve el Back.
 */
export interface PosLine {
  key: string;
  kind: "piece" | "liter";
  productId: string | null;
  lineId: string | null;
  /** Lo que se muestra en la columna Código: sku, código de barras o id del POS. */
  code: string;
  name: string;
  unit: string;
  quantity: number;
  priceTier: PricingTier;
}

export interface PricedLine extends PosLine {
  unitPrice: number;
  total: number;
  appliedTier: PricingTier;
  /**
   * Existencia de la sucursal: litros si la partida toca una línea, piezas si
   * no. `null` cuando el servidor no la manda —el cajero no ve inventario— o
   * cuando el producto ya no está en el catálogo cargado.
   */
  stock: number | null;
  stockUnit: "litro" | "pieza";
  /** Litros que descontará esta partida (envases de una línea también descuentan). */
  litersDeducted: number | null;
  breakdown: {
    bidones: number;
    garrafas: BulkGarrafaCharge[];
    restLiters: number;
    bidonPrice: number;
    literPrice: number;
  } | null;
  /** Aviso para el cajero: pidió mayoreo y no hay precio de mayoreo cargado. */
  wholesaleFellBack: boolean;
}

export interface TicketTotals {
  subtotal: number;
  /** Unidades vendidas (piezas + litros): va al registro de la venta y a los reportes. */
  itemsCount: number;
  /** Partidas distintas en el ticket: lo que el cajero cuenta como "artículos" en pantalla. */
  linesCount: number;
  lines: PricedLine[];
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function productCode(product: PosCatalogProduct): string {
  return product.barcode || product.sku || product.posId || "";
}

/** Litros que representa una unidad del producto (para descontar de su línea). */
export function litersPerUnitOf(product: PosCatalogProduct): number | null {
  const liters = Number(product.litersPerUnit ?? 0);
  return Number.isFinite(liters) && liters > 0 ? liters : null;
}

export function lineFromProduct(product: PosCatalogProduct, tier: PricingTier, quantity = 1): PosLine {
  return {
    key: crypto.randomUUID(),
    kind: "piece",
    productId: product.id,
    lineId: product.lineId ?? null,
    code: productCode(product),
    name: product.name,
    unit: product.unit,
    quantity,
    priceTier: tier,
  };
}

/** Litros sueltos: siempre a mayoreo, sin importar la lista del cliente. */
export function lineFromBulk(line: PosCatalogLine, liters: number): PosLine {
  return {
    key: crypto.randomUUID(),
    kind: "liter",
    productId: null,
    lineId: line.id,
    code: "GRANEL",
    name: `${line.name} (litro)`,
    unit: "litro",
    quantity: liters,
    priceTier: PRICING_TIERS.WHOLESALE,
  };
}

/** El bidón y el litro de una línea como fuentes de precio (menudeo y mayoreo). */
function bulkSources(line: PosCatalogLine | undefined) {
  return {
    bidon: { price: line?.bidonPrice ?? 0, wholesalePrice: line?.bidonWholesalePrice ?? null },
    liter: { price: line?.literPrice ?? 0, wholesalePrice: line?.literWholesalePrice ?? null },
  };
}

/** Lo que cuesta a granel el litro y el bidón de una línea, para mostrarlo al buscar. */
export function bulkPricesOf(line: PosCatalogLine): { bidonPrice: number; literPrice: number } {
  const { bidon, liter } = bulkSources(line);
  const prices = bulkUnitPrices(bidon, liter);
  return { bidonPrice: prices.bidon.unitPrice, literPrice: prices.liter.unitPrice };
}

/**
 * Precio e impacto en inventario de cada partida, con los mismos helpers que
 * usa el servidor (`priceBulkLiters` / `pricePieces` de shared), para que la
 * pantalla y el ticket coincidan con lo que se cobra.
 */
export function priceTicket(lines: PosLine[], catalog: PosCatalog | null): TicketTotals {
  const productById = new Map((catalog?.products ?? []).map((p) => [p.id, p]));
  const lineById = new Map((catalog?.lines ?? []).map((l) => [l.id, l]));

  const priced: PricedLine[] = lines.map((line) => {
    if (line.kind === "liter") {
      const catalogLine = lineById.get(line.lineId!);
      const { bidon, liter } = bulkSources(catalogLine);
      const result = priceBulkLiters(
        line.quantity,
        bidon,
        liter,
        Number(catalogLine?.litersPerBidon ?? 20),
        // Las garrafas de la línea ponen el precio de 5 y 10 L sueltos.
        (catalog?.products ?? [])
          .filter((product) => product.lineId === line.lineId)
          .map((product) => ({
            price: product.price,
            wholesalePrice: product.wholesalePrice ?? null,
            liters: Number(product.litersPerUnit ?? 0),
          }))
      );
      return {
        ...line,
        unitPrice: result.literPrice,
        total: result.total,
        appliedTier: result.appliedTier,
        stock: catalogLine?.stockLiters == null ? null : Number(catalogLine.stockLiters),
        stockUnit: "litro",
        litersDeducted: round2(line.quantity),
        breakdown: {
          bidones: result.bidones,
          garrafas: result.garrafas,
          restLiters: result.restLiters,
          bidonPrice: result.bidonPrice,
          literPrice: result.literPrice,
        },
        wholesaleFellBack: result.appliedTier === PRICING_TIERS.RETAIL,
      };
    }

    const product = productById.get(line.productId!);
    const result = pricePieces(
      line.quantity,
      { price: product?.price ?? 0, wholesalePrice: product?.wholesalePrice ?? null },
      line.priceTier
    );
    const liters = product ? litersPerUnitOf(product) : null;
    return {
      ...line,
      unitPrice: result.unitPrice,
      total: result.total,
      appliedTier: result.appliedTier,
      stock: product?.stock == null ? null : Number(product.stock),
      stockUnit: product?.lineId ? "litro" : "pieza",
      litersDeducted: product?.lineId && liters ? round2(line.quantity * liters) : null,
      breakdown: null,
      wholesaleFellBack:
        line.priceTier === PRICING_TIERS.WHOLESALE && result.appliedTier === PRICING_TIERS.RETAIL,
    };
  });

  return {
    subtotal: round2(priced.reduce((sum, line) => sum + line.total, 0)),
    itemsCount: round2(priced.reduce((sum, line) => sum + line.quantity, 0)),
    linesCount: priced.length,
    lines: priced,
  };
}

/**
 * Bidones de una venta a domicilio: 1 por pieza de un producto que lo lleva
 * (20L líquido o `variants.bidon`, marcado por el catálogo), a
 * `CONTAINER_UNIT_PRICE`, como en un pedido del CRM. Es vista previa: el
 * servidor agrega el renglón al ticket con la misma regla.
 */
export function deliveryContainers(
  lines: PosLine[],
  catalog: PosCatalog | null
): { count: number; fee: number } {
  const carries = new Set(
    (catalog?.products ?? []).filter((p) => p.returnableContainer).map((p) => p.id)
  );
  const count = Math.trunc(
    lines.reduce(
      (sum, line) =>
        sum + (line.kind === "piece" && line.productId && carries.has(line.productId) ? line.quantity : 0),
      0
    )
  );
  return { count, fee: round2(count * CONTAINER_UNIT_PRICE) };
}

/** Cuerpo de `POST /pos/sales`: solo lo que el servidor acepta (nunca precios). */
export function salePayload(lines: PosLine[]) {
  return lines.map((line) => ({
    saleUnit: line.kind === "liter" ? POS_SALE_UNITS.LITER : POS_SALE_UNITS.PIECE,
    productId: line.kind === "piece" ? line.productId : null,
    lineId: line.kind === "liter" ? line.lineId : null,
    quantity: line.quantity,
    priceTier: line.priceTier,
  }));
}
