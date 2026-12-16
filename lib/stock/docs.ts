/**
 * Small pure helpers for the stock document pages (goods in, adjustments): how a
 * product is named, its initials tile, when a document happened, and line totals.
 */

import type { VariantCard } from "@/lib/api/stock";
import { ago } from "@/components/pos/ui";

/** "Name · 50ml", or "Бараа #id" when the product is gone. */
export function cardTitle(card: VariantCard | undefined, id: number): string {
  if (!card) return `Бараа #${id}`;
  return card.variantLabel ? `${card.name} · ${card.variantLabel}` : card.name;
}

/** First letters of the first two words, for a product with no photo. */
export function initials(name: string | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return words
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
}

const two = (n: number) => String(n).padStart(2, "0");

/**
 * "12-р сарын 14, 15:20" this year, "2025.03.03, 08:05" otherwise, in the viewer's
 * zone, plus the age ("2 өдрийн өмнө"). Written out by hand like formatDateTime.
 */
export function formatWhen(iso: string, nowMs: number = Date.now()): { date: string; age: string } {
  const d = new Date(iso);
  const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  const date =
    d.getFullYear() === new Date(nowMs).getFullYear()
      ? `${d.getMonth() + 1}-р сарын ${d.getDate()}, ${time}`
      : `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}, ${time}`;
  return { date, age: ago(iso, nowMs) ?? "" };
}

/** How many products and how many units (by size, whatever the sign). */
export function lineSummary(lines: { qty: number }[]): { kinds: number; units: number } {
  return { kinds: lines.length, units: lines.reduce((s, l) => s + Math.abs(l.qty), 0) };
}

export const signedTotal = (lines: { qty: number }[]): number => lines.reduce((s, l) => s + l.qty, 0);

/** A filter box's test: name, variant, SKU or barcode contains the text. Blank text matches all. */
export function matchesCard(card: VariantCard | undefined, text: string): boolean {
  const t = text.trim().toLowerCase();
  if (!t) return true;
  if (!card) return false;
  return [card.name, card.variantLabel, card.sku, card.barcode].some((v) => (v ?? "").toLowerCase().includes(t));
}

/**
 * The list after a page arrives: page 0 replaces, a later page appends. A backend
 * from before product cards sends no `variants`; the lines then show "Бараа #id".
 */
export function mergePage<D>(
  docs: D[] | null,
  cards: Record<number, VariantCard>,
  page: { docs: D[]; variants?: Record<number, VariantCard> },
  skip: number,
): { docs: D[]; cards: Record<number, VariantCard> } {
  const incoming = page.variants ?? {};
  return skip > 0 ? { docs: [...(docs ?? []), ...page.docs], cards: { ...cards, ...incoming } } : { docs: page.docs, cards: incoming };
}
