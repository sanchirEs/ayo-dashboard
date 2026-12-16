/** Keyboard and scanner rules for the product picker. */

type Matchable = { sku: string; barcode: string | null };

/** The hit whose barcode equals the text, or whose SKU does (any letter case): what a scanner or a typed SKU means. */
export function exactMatch<T extends Matchable>(hits: T[], text: string): T | undefined {
  const t = text.trim();
  if (!t) return undefined;
  return hits.find((h) => h.barcode === t) ?? hits.find((h) => h.sku.toLowerCase() === t.toLowerCase());
}

/** Arrow-key move through `length` options, wrapping at both ends; -1 means none. */
export function nextIndex(current: number, delta: number, length: number): number {
  if (length === 0) return -1;
  if (current < 0) return delta > 0 ? 0 : length - 1;
  return (current + delta + length) % length;
}
