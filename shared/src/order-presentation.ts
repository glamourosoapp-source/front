import { CONTAINER_CATEGORIES, extractPresentation, normalizeCategory } from "./catalog-units";

/**
 * Presentaciones que el equipo elige al levantar un pedido (las del Excel
 * anterior). Un producto puede tener otras (2L, Galón, Tira…): esas se agregan
 * a la lista cuando existen.
 */
export const ORDER_PRESENTATIONS = ["Pieza", "Caja", "1L", "5L", "10L", "20L"] as const;

export interface PresentationProduct {
  name: string;
  unit?: string | null;
  lineId?: string | null;
  packOfProductId?: string | null;
  category?: { name?: string | null; externalCode?: string | null } | null;
}

/** Artículos que llevan litros en el nombre pero se surten por pieza. */
const HOLLOWWARE =
  /^(?:(?:CUBETA|CESTO|CONTENEDOR|PALANGANA|CAJA|TAPA|ENVASE|TARRO|HIELERA|JARRA)\b|E\.)/i;

function isLiquid(product: PresentationProduct): boolean {
  if (product.lineId) return true;
  const category = product.category?.name ?? product.category?.externalCode ?? null;
  if (category) return CONTAINER_CATEGORIES.has(normalizeCategory(category));
  // Partida sin producto en el catálogo: solo quedan la unidad y el nombre.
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
  const name = product.name.toUpperCase();
  const unit = (product.unit ?? "").toLowerCase();
  const size = extractPresentation(product.name);

  if (unit === "kilo") return size && /kg$/i.test(size) ? sizeLabel(size) : "Kilo";
  if (isLiquid(product)) {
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
