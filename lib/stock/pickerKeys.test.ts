import { describe, expect, it } from "vitest";
import { exactMatch, nextIndex } from "./pickerKeys";

const hits = [
  { id: 1, sku: "12345-DEFAULT", barcode: null },
  { id: 2, sku: "TN-9", barcode: "8801234" },
];

describe("exactMatch", () => {
  it("finds the product a scanner or a typed SKU names", () => {
    expect(exactMatch(hits, "8801234")?.id).toBe(2);
    expect(exactMatch(hits, " tn-9 ")?.id).toBe(2);
    expect(exactMatch(hits, "12345")).toBeUndefined();
    expect(exactMatch([], "x")).toBeUndefined();
  });
});

describe("nextIndex", () => {
  it("moves through the list and wraps", () => {
    expect(nextIndex(-1, 1, 3)).toBe(0);
    expect(nextIndex(2, 1, 3)).toBe(0);
    expect(nextIndex(0, -1, 3)).toBe(2);
    expect(nextIndex(-1, -1, 3)).toBe(2);
    expect(nextIndex(0, 1, 0)).toBe(-1);
  });
});
