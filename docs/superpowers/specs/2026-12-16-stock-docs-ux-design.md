# Бараа орлого and Залруулга: products you can see and find

Date: 2026-12-16. Repos: `ayo-back`, `ayo-dashboard`. Branch `feat/stock-docs-ux` in both.

## Why

On /stock/goods-in and /stock/adjustments every product shows as "Бараа #1264", the lists
can't be searched, and the product search box in the "new" dialogs is a bare text list.
Admins need two things from these pages: find one receipt or adjustment, and see everything
that happened to one product (when it came in, where, what was written off).

## Cause of "Бараа #id"

The pages ask `GET /backoffice/pos/variants?ids=…` for every variant on every listed
document at once. The backend refuses more than 100 ids (400), the page swallows the error
and falls back to `Бараа #id`. That endpoint also skips variants that are not sold in store,
so those would stay unnamed even under 100.

## Goals

- Every line shows the product's name, variant, SKU and photo.
- Both lists search by product (name, SKU, barcode), document number, supplier, note.
- Adjustments filter by reason.
- A document opens in a wide side panel with every line, searchable.
- The product picker ranks exact barcode/SKU first, shows photo, variant, SKU, barcode and
  stock at the chosen branch, works with ↑ ↓ Enter, and adds a scanned barcode at once.

Non-goals: changing how receipts or adjustments are created, costed or stored; new
permissions; editing or deleting documents; a new visual style (the dashboard's own
`components/pos/ui` look stays).

Anti-goals: any change to stock or cost numbers; a list slower than today.

## Approaches

1. **Backend attaches product cards to the list answers (picked).** `GET /goods-receipts`
   and `GET /adjustments` return `variants: { [id]: card }` beside the documents, built
   from all variants (sold in store or not), and take `q` (and `reason` for adjustments).
   One request, no id limit, search covers products. Old clients ignore the new field.
2. Dashboard splits the id lookup into chunks of 100. Fixes names only; non-store
   variants stay unnamed, and searching by product would need every document client-side.
3. A new "product history" page instead of list search. Answers the product question but
   not the "find this receipt" one, and is a bigger build.

## Design

### Backend (`ayo-back`)

- `services/stock/variantCards.js`: `cards(db, ids)` → `{ [id]: { id, name, variantLabel,
  sku, barcode, brand, imageUrl } }`. No sellable filter. Image: the variant's primary
  image, else any of its images, else the product's primary, else any of the product's;
  `null` when none.
- `goodsReceipts.list({ locationId, q, take, skip })`: `q` (trimmed, 2+ chars) matches
  receipt number, supplier name, note (contains, case-insensitive) or any line whose
  variant matches by name/SKU/barcode.
- `adjustments.list({ locationId, reason, q, take, skip })`: `reason` must be one of the
  reasons (400 otherwise); `q` matches note or any line whose variant matches. Lines are
  JSON, so matching variant ids are found first (at most 200) and documents are filtered
  with `lines @> [{"variantId": id}]` for each.
- Router: both GETs pass `q` (and `reason`), and answer `{ receipts|adjustments, variants }`.
- `posVariantSearch.search(q, { locationId })`: same sellable rule; returns up to 20 ranked
  exact barcode, exact SKU, name starts with, then the rest; each hit adds `brand`,
  `imageUrl` and, when `locationId` is given, `onHand` at that location (0 when no balance).
  The `/backoffice/pos/variants` endpoint passes `locationId` through.

### Dashboard (`ayo-dashboard`)

- `components/stock/docs.jsx`: `ProductThumb` (photo or initials tile), `ProductLine`
  (thumb, name, variant, SKU), `ProductStrip` (first 3 thumbs + names, "+N бараа"),
  `SidePanel` (right-hand drawer with the Dialog's focus/Escape behaviour), `SearchBox`
  (debounced), `formatWhen` (real date + time, with the relative age under it).
- Goods in: toolbar = branch, search, Нийлүүлэгчид, Орлого авах. Columns: Огноо, Дугаар,
  Салбар, Нийлүүлэгч, Бараа (strip), Тоо, Нийт өртөг. Row opens the panel: header (number,
  branch, supplier, date, note, cargo), a filter box, lines with photo, name, SKU, qty,
  costs as today (cargo columns only when there is cargo), totals. "Цааш үзэх" loads 50 more.
- Adjustments: toolbar = branch, search, reason chips (Бүгд + each reason), Шинэ залруулга.
  Columns: Огноо, Салбар, Шалтгаан, Бараа (first 3 lines with signed qty, "+N бараа"),
  Нийт (signed sum). The note shows on its own line in the row. Row opens the same panel.
- `VariantPicker`: results show photo, name, variant, SKU, barcode and "Үлдэгдэл: N" when a
  branch is chosen; ↑ ↓ moves, Enter picks, Escape clears; an exact barcode/SKU match on
  Enter is picked directly (scanner); already-added items are marked "Нэмсэн".
  `LinesEditor` lines show the photo. The picker gets `locationId` from the dialog.
- `useVariantNames` stays for the other stock pages, but asks in chunks of 100 so they stop
  failing the same way.

## Left to the builder

Exact spacing, the panel width (about 720px, full width on phones), empty and loading text.
