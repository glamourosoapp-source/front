import { CONTAINER_CATEGORIES, extractPresentation, normalizeCategory } from "./catalog-units";

/**
 * Presentaciones que el equipo elige al levantar un pedido (las del Excel
 * anterior). Un producto puede tener otras (2L, Galón, Tira…): esas se agregan
 * a la lista cuando existen.
 */
export const ORDER_PRESENTATIONS = ["Pieza", "Caja", "1L", "5L", "10L", "20L"] as const;

/** Todo lo que se puede fijar a mano en el catálogo cuando la deducción no acierta. */
export const CATALOG_PRESENTATIONS = [
  ...ORDER_PRESENTATIONS,
  "1/2L",
  "2L",
  "4L",
  "9L",
  "Galón",
  "Litro",
  "Kilo",
  "Paquete",
  "Rollo",
  "Tira",
  "Par",
] as const;

export interface PresentationProduct {
  name: string;
  unit?: string | null;
  lineId?: string | null;
  packOfProductId?: string | null;
  /** `presentacionPedido`: la que se fijó a mano en el catálogo; manda sobre la deducida. */
  variants?: Record<string, unknown> | null;
  category?: { name?: string | null; externalCode?: string | null } | null;
}

/** Artículos que llevan litros en el nombre pero se surten por pieza. */
const HOLLOWWARE =
  /^(?:(?:CUBETA|CESTO|CONTENEDOR|PALANGANA|CAJA|TAPA|ENVASE|TARRO|HIELERA|JARRA)\b|E\.)/i;

function isLiquid(product: PresentationProduct): boolean {
  if (product.lineId) return true;
  const category = product.category?.name ?? product.category?.externalCode ?? null;
  if (category && CONTAINER_CATEGORIES.has(normalizeCategory(category))) return true;
  // Un líquido en otra categoría (la creolina está en Jarciería) o una partida
  // sin producto en el catálogo: quedan la unidad y el nombre.
  const unit = (product.unit ?? "").toLowerCase();
  return (unit === "litro" || unit === "galón") && !HOLLOWWARE.test(product.name.trim());
}

/** "0.5L" → "1/2L"; "500ml" → "500ML"; "20L" igual. */
function sizeLabel(size: string): string {
  return size === "0.5L" ? "1/2L" : size.toUpperCase();
}

/**
 * Lo que almacén tiene que separar por cada unidad de la partida: "20L",
 * "Caja", "Pieza"… La unidad del catálogo ("litro", "pieza") no basta: 3
 * "litros" de un producto de 20 L son 3 bidones, y 6 "piezas" de higiénico
 * C/12 son 6 cajas.
 *
 * El nombre manda sobre los litros por unidad porque el envase de "1 LITRO"
 * lleva 0.91 L. `unitsPerPackage` no sirve para reconocer cajas: también lo
 * traen las piezas sueltas (cuántas vienen por caja de fábrica); la caja es la
 * que está ligada a su pieza (`packOfProductId`).
 */
export function orderPresentation(product: PresentationProduct): string {
  const fixed = product.variants?.presentacionPedido;
  if (typeof fixed === "string" && fixed.trim()) return fixed.trim();
  return inferPresentation(product);
}

/** La deducida del nombre, la unidad y la categoría, sin mirar la fijada a mano. */
export function inferPresentation(product: PresentationProduct): string {
  const name = product.name.toUpperCase();
  const unit = (product.unit ?? "").toLowerCase();
  const size = extractPresentation(product.name);

  if (unit === "kilo") return size && /kg$/i.test(size) ? sizeLabel(size) : "Kilo";
  // La bolsa negra "(25KG)" viene en caja de 25 kg, pero se vende por kilo.
  if (/^BOLSA NEGRA\b.*\(25\s*KG\)/.test(name)) return "Kilo";
  // Polvos y pastillas en bote: el peso es el del envase. En bolsas y rollos no.
  if (size && /kg$/i.test(size) && !/^(BOLSA|ROLLO)\b/.test(name)) return sizeLabel(size);
  if (isLiquid(product)) {
    // "GEL ANTIBACTERIAL 500 CON BOMBA": al nombre le faltan los ML.
    const bareMl = name.match(/\b(\d{3})\s+CON (?:BOMBA|PISTOLA)\b/);
    if (!size && bareMl) return `${bareMl[1]}ML`;
    if (size) return sizeLabel(size);
    if (unit === "galón") return "Galón";
    if (unit === "litro") return "Litro";
  }
  if (/\bPAQUETE\b/.test(name)) return "Paquete";
  if (product.packOfProductId) {
    if (/\bTIRA\b/.test(name)) return "Tira";
    if (/\bROLLO$/.test(name.trim())) return "Rollo";
    // Las pastillas de cloro se venden en bolsita de 5 o de 10, no en caja.
    if (/^PASTILLA\b/.test(name)) return "Paquete";
    return "Caja";
  }
  if (/\bPAR$/.test(name.trim())) return "Par";
  return "Pieza";
}

/** Presentación de una partida guardada; sin producto se deduce de su nombre y unidad. */
export function orderItemPresentation(item: {
  productName: string;
  unit?: string | null;
  product?: PresentationProduct | null;
}): string {
  return orderPresentation(item.product ?? { name: item.productName, unit: item.unit });
}
