import { describe, it, expect } from 'vitest';
import { galleryFromProduct, makeMainImage, withFirstAsMain } from './productGallery';

const u = (n: string) => `https://cdn/${n}.webp`;

describe('galleryFromProduct', () => {
  // Product 505335: 6 variant photos, each saved as main, all shown as Үндсэн.
  const rows = [
    { imageUrl: u('rd01'), altText: 'x', isPrimary: true, variantId: 1 },
    { imageUrl: u('pk03'), altText: 'x', isPrimary: true, variantId: 2 },
    { imageUrl: u('own'), altText: 'own', isPrimary: false, variantId: null },
    { imageUrl: u('main'), altText: 'main', isPrimary: true, variantId: null },
  ];

  it("shows a variant product's own photos only, main first", () => {
    expect(galleryFromProduct(rows, { hasVariants: true, fallbackAlt: 'Бараа' })).toEqual([
      { imageUrl: u('main'), altText: 'main', isPrimary: true },
      { imageUrl: u('own'), altText: 'own', isPrimary: false },
    ]);
  });

  it('shows every photo of a simple product, once each, with one main', () => {
    const simple = [
      { imageUrl: u('a'), isPrimary: true, variantId: 5 },
      { url: u('b'), isPrimary: true, variantId: 5 },
      { imageUrl: u('a'), variantId: null },
    ];
    expect(galleryFromProduct(simple, { hasVariants: false, fallbackAlt: 'Бараа' })).toEqual([
      { imageUrl: u('a'), altText: 'Бараа', isPrimary: true },
      { imageUrl: u('b'), altText: 'Бараа', isPrimary: false },
    ]);
  });

  it('is empty for a variant product with no photos of its own', () => {
    expect(galleryFromProduct(rows.slice(0, 2), { hasVariants: true, fallbackAlt: 'Бараа' })).toEqual([]);
    expect(galleryFromProduct(undefined, { hasVariants: true, fallbackAlt: 'Бараа' })).toEqual([]);
  });
});

describe('makeMainImage', () => {
  const list = [
    { imageUrl: u('a'), altText: 'a', isPrimary: true },
    { imageUrl: u('b'), altText: 'b', isPrimary: false },
    { imageUrl: u('c'), altText: 'c', isPrimary: false },
  ];

  it('moves the chosen photo to the front as the only main', () => {
    expect(makeMainImage(list, 2).map((i) => [i.imageUrl, i.isPrimary])).toEqual([
      [u('c'), true],
      [u('a'), false],
      [u('b'), false],
    ]);
  });

  it('leaves the order alone for the current main or a bad index', () => {
    expect(makeMainImage(list, 0)).toEqual(list);
    expect(makeMainImage(list, 9)).toEqual(list);
  });
});

describe('withFirstAsMain', () => {
  it('re-marks the main after the first photo is removed', () => {
    const afterRemove = [{ imageUrl: u('b'), altText: 'b', isPrimary: false }];
    expect(withFirstAsMain(afterRemove)[0].isPrimary).toBe(true);
  });
});
