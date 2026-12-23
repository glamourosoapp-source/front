import { BIDON_LITERS, PRICING_TIERS, type PricingTier } from "./constants";
import { resolveProductPricing, type ProductPriceSource } from "./product-pricing";

/** Garrafas cuyo mayoreo se cobra también a granel (5 L sueltos = la garrafa de 5 L). */
export const BULK_GARRAFA_LITERS: readonly number[] = [5, 10];

/** Garrafa de la línea que puede ponerle precio al granel. */
export interface BulkGarrafaSource extends ProductPriceSource {
  liters: number;
}

/** Garrafas cobradas dentro de una partida de granel. */
export interface BulkGarrafaCharge {
  liters: number;
  count: number;
  price: number;
}

/** Desglose del cobro de litros sueltos servidos de una línea de líquido. */
export interface BulkLitersPrice {
  /** Importe total de la partida. */
  total: number;
  /** Bidones completos cobrados a precio de bidón. */
  bidones: number;
  /** Tramos de 10 y 5 L cobrados al mayoreo de su garrafa, del mayor al menor. */
  garrafas: BulkGarrafaCharge[];
  /** Litros que no completan bidón ni garrafa, cobrados a precio de litro. */
  restLiters: number;
  /** Precio unitario del bidón aplicado (lista resuelta). */
  bidonPrice: number;
  /** Precio por litro aplicado (lista resuelta). */
  literPrice: number;
  /** Lista realmente aplicada: `wholesale` solo si todos los componentes la aplicaron. */
  appliedTier: PricingTier;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Precios del granel de una línea: SIEMPRE los de mayoreo del bidón y del litro,
 * sin importar la lista del cliente. Es líquido puro: el cliente trae su envase.
 * Un componente sin mayoreo cargado cae a su precio de menudeo.
 */
export function bulkUnitPrices(bidonProduct: ProductPriceSource, literProduct: ProductPriceSource) {
  return {
    bidon: resolveProductPricing(bidonProduct, PRICING_TIERS.WHOLESALE),
    liter: resolveProductPricing(literProduct, PRICING_TIERS.WHOLESALE),
  };
}

/**
 * Cobro de litros sueltos de una línea de líquido.
 *
 * Regla del negocio: los litros se parten del tamaño más grande al más chico
 * (bidón, garrafa de 10 L, garrafa de 5 L) y cada tramo completo se cobra al
 * mayoreo de esa presentación; lo que sobra, al mayoreo del SKU de 1 L. Ejemplos
 * con Ajax Hespel (mayoreo: $14 el litro, $57 la de 5 L, $106 la de 10 L, $178 el
 * bidón): 5 L = $57, 7 L = $57 + 2 × $14 = $85, 25 L = $178 + $57 = $235.
 *
 * Solo intervienen las garrafas de `BULK_GARRAFA_LITERS`; 2 y 4 L van por litro.
 * Es precio nada más: el granel no descuenta envase. Una línea sin garrafa de
 * ese tamaño cobra esos litros sueltos.
 */
export function priceBulkLiters(
  liters: number,
  bidonProduct: ProductPriceSource,
  literProduct: ProductPriceSource,
  litersPerBidon: number = BIDON_LITERS,
  garrafaProducts: BulkGarrafaSource[] = []
): BulkLitersPrice {
  const { bidon, liter } = bulkUnitPrices(bidonProduct, literProduct);
  const perBidon = litersPerBidon > 0 ? litersPerBidon : BIDON_LITERS;

  const safeLiters = Number.isFinite(liters) && liters > 0 ? liters : 0;

  // Una garrafa por tamaño. Si el catálogo trae dos iguales gana la más barata,
  // para que la caja y el servidor elijan siempre la misma. El tamaño del bidón
  // de la línea (en algunas es de 5 L) ya lo cubre el bidón.
  const garrafaBySize = new Map<number, ReturnType<typeof resolveProductPricing>>();
  for (const product of garrafaProducts) {
    if (!BULK_GARRAFA_LITERS.includes(product.liters) || product.liters === perBidon) continue;
    const pricing = resolveProductPricing(product, PRICING_TIERS.WHOLESALE);
    if (!(pricing.unitPrice > 0)) continue;
    const current = garrafaBySize.get(product.liters);
    if (!current || pricing.unitPrice < current.unitPrice) garrafaBySize.set(product.liters, pricing);
  }

  let restLiters = round2(safeLiters);
  let total = 0;
  let bidones = 0;
  const garrafas: BulkGarrafaCharge[] = [];
  const tiers = [bidon.appliedTier, liter.appliedTier];
  for (const size of [perBidon, ...garrafaBySize.keys()].sort((a, b) => b - a)) {
    const count = Math.floor(restLiters / size);
    if (count <= 0) continue;
    restLiters = round2(restLiters - count * size);
    if (size === perBidon) {
      bidones = count;
      total += count * bidon.unitPrice;
      continue;
    }
    const garrafa = garrafaBySize.get(size)!;
    garrafas.push({ liters: size, count, price: garrafa.unitPrice });
    tiers.push(garrafa.appliedTier);
    total += count * garrafa.unitPrice;
  }
  total = round2(total + restLiters * liter.unitPrice);

  return {
    total,
    bidones,
    garrafas,
    restLiters,
    bidonPrice: bidon.unitPrice,
    literPrice: liter.unitPrice,
    appliedTier: tiers.every((tier) => tier === PRICING_TIERS.WHOLESALE)
      ? PRICING_TIERS.WHOLESALE
      : PRICING_TIERS.RETAIL,
  };
}

/** Precio de una partida por pieza (envase cerrado del catálogo). */
export function pricePieces(
  quantity: number,
  product: ProductPriceSource,
  tier: PricingTier = PRICING_TIERS.RETAIL
): { total: number; unitPrice: number; appliedTier: PricingTier } {
  const { unitPrice, appliedTier } = resolveProductPricing(product, tier);
  return { total: round2(quantity * unitPrice), unitPrice, appliedTier };
}
