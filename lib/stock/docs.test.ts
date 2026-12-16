import { describe, expect, it } from "vitest";
import { cardTitle, formatWhen, initials, lineSummary, matchesCard, mergePage, signedTotal } from "./docs";

const card = { id: 5, name: "Hera gold set", variantLabel: "50ml", sku: "HG-50", barcode: "8801", brand: "Hera", imageUrl: null };

describe("cardTitle", () => {
  it("names the product and its variant", () => {
    expect(cardTitle(card, 5)).toBe("Hera gold set · 50ml");
    expect(cardTitle({ ...card, variantLabel: "" }, 5)).toBe("Hera gold set");
  });
  it("falls back to the number when the product is gone", () => {
    expect(cardTitle(undefined, 5)).toBe("Бараа #5");
  });
});

describe("initials", () => {
  it("takes the first letters of the first two words", () => {
    expect(initials("Hera gold set")).toBe("HG");
    expect(initials("тонер")).toBe("Т");
    expect(initials("  ")).toBe("?");
  });
});

describe("formatWhen", () => {
  const now = new Date(2026, 11, 16, 9, 0).getTime();
  it("writes the day and time, with the age beside it", () => {
    expect(formatWhen(new Date(2026, 11, 14, 15, 20).toISOString(), now)).toEqual({ date: "12-р сарын 14, 15:20", age: "2 өдрийн өмнө" });
  });
  it("adds the year when it is not this year", () => {
    expect(formatWhen(new Date(2025, 2, 3, 8, 5).toISOString(), now).date).toBe("2025.03.03, 08:05");
  });
});

describe("lineSummary and signedTotal", () => {
  const lines = [{ qty: -2 }, { qty: 3 }];
  it("counts kinds and units", () => {
    expect(lineSummary(lines)).toEqual({ kinds: 2, units: 5 });
  });
  it("adds the signed quantities", () => {
    expect(signedTotal(lines)).toBe(1);
  });
});

describe("matchesCard", () => {
  it("matches name, variant, SKU or barcode, any letter case", () => {
    expect(matchesCard(card, "GOLD")).toBe(true);
    expect(matchesCard(card, "hg-5")).toBe(true);
    expect(matchesCard(card, "8801")).toBe(true);
    expect(matchesCard(card, "50ML")).toBe(true);
    expect(matchesCard(card, "toner")).toBe(false);
    expect(matchesCard(undefined, "x")).toBe(false);
    expect(matchesCard(undefined, "  ")).toBe(true);
  });
});

describe("mergePage", () => {
  it("works with a backend that sends no product cards yet", () => {
    expect(mergePage(null, {}, { docs: [{ id: "a" }] }, 0)).toEqual({ docs: [{ id: "a" }], cards: {} });
    expect(mergePage([{ id: "a" }], { 1: card }, { docs: [{ id: "b" }] }, 1)).toEqual({ docs: [{ id: "a" }, { id: "b" }], cards: { 1: card } });
  });
  it("a first page replaces, a later page appends", () => {
    expect(mergePage([{ id: "a" }], { 1: card }, { docs: [{ id: "c" }], variants: {} }, 0)).toEqual({ docs: [{ id: "c" }], cards: {} });
  });
});
