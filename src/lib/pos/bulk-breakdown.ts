import type { BulkGarrafaCharge } from "@glamouroso/shared/pos-pricing";

/** Cómo se cobró una partida de granel. Los tickets de antes de 2026-12-23 no traen `garrafas`. */
export interface BulkBreakdown {
  bidones?: number;
  garrafas?: BulkGarrafaCharge[];
  restLiters?: number;
  bidonPrice?: number;
  literPrice?: number;
}

/** Tramos del cobro en texto: "1 bidón × $178.00", "1 garrafa 5 L × $57.00", "2 L × $14.00". */
export function bulkBreakdownParts(
  breakdown: BulkBreakdown | null | undefined,
  money: (value: number) => string,
  quantity: (value: number) => string
): string[] {
  if (!breakdown) return [];
  const parts: string[] = [];
  const bidones = Number(breakdown.bidones ?? 0);
  const rest = Number(breakdown.restLiters ?? 0);
  if (bidones > 0) {
    parts.push(`${bidones} ${bidones === 1 ? "bidón" : "bidones"} × ${money(Number(breakdown.bidonPrice ?? 0))}`);
  }
  for (const garrafa of breakdown.garrafas ?? []) {
    parts.push(
      `${garrafa.count} ${garrafa.count === 1 ? "garrafa" : "garrafas"} ${quantity(garrafa.liters)} L × ${money(garrafa.price)}`
    );
  }
  if (rest > 0) parts.push(`${quantity(rest)} L × ${money(Number(breakdown.literPrice ?? 0))}`);
  return parts;
}
