/**
 * The "Зураг" box's photos, in the shape the product form stores them.
 *
 * The API returns every photo of the product in one list: the product's own
 * photos have no variantId, each variant's photos carry its id. A variant
 * product's box shows only its own photos (variant photos are edited in the
 * variants table). Showing them all made every variant's main photo appear here
 * marked Үндсэн, and saving would have copied them into the gallery.
 *
 * A simple product keeps its photos on its one variant, so its box shows them all.
 *
 * The main photo comes first and is the only one marked isPrimary; the form
 * treats the first photo as main.
 */

export interface FormImage {
  imageUrl: string;
  altText: string;
  isPrimary: boolean;
}

interface ApiImage {
  imageUrl?: string;
  url?: string;
  altText?: string;
  alt?: string;
  isPrimary?: boolean;
  variantId?: number | null;
}

export function galleryFromProduct(
  rawImages: ApiImage[] | undefined | null,
  { hasVariants, fallbackAlt }: { hasVariants: boolean; fallbackAlt: string }
): FormImage[] {
  const seen = new Set<string>();
  const images: (FormImage & { wantsPrimary: boolean })[] = [];

  for (const img of rawImages || []) {
    if (hasVariants && img.variantId != null) continue;
    const imageUrl = img.imageUrl || img.url;
    if (!imageUrl || seen.has(imageUrl)) continue;
    seen.add(imageUrl);
    images.push({
      imageUrl,
      // imageSchema requires a non-empty altText, or the untouched product fails on save
      altText: img.altText || img.alt || fallbackAlt,
      isPrimary: false,
      wantsPrimary: img.isPrimary === true,
    });
  }

  const primary = Math.max(0, images.findIndex((i) => i.wantsPrimary));
  if (images.length > 0) images.unshift(...images.splice(primary, 1));
  return images.map(({ imageUrl, altText }, index) => ({ imageUrl, altText, isPrimary: index === 0 }));
}

/** Make the photo at `index` the main one: it moves to the front. */
export function makeMainImage(images: FormImage[], index: number): FormImage[] {
  if (index <= 0 || index >= images.length) return withFirstAsMain(images);
  const next = [...images];
  next.unshift(...next.splice(index, 1));
  return withFirstAsMain(next);
}

/** The first photo is main and no other is: keeps isPrimary true to what is shown. */
export function withFirstAsMain(images: FormImage[]): FormImage[] {
  return images.map((img, index) => ({ ...img, isPrimary: index === 0 }));
}
