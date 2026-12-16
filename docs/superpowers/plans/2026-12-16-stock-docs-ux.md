# Бараа орлого / Залруулга UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Goods-in and adjustment lists show real product names and photos, are searchable by product/number/supplier/note (and reason), open documents in a side panel, and the product picker ranks, shows photos and stock, and works by keyboard and scanner.

**Architecture:** The backend attaches a `variants` map (id → product card) to both list answers and takes `q`/`reason`; the variant search ranks and adds image, brand and on-hand. The dashboard gets a small shared kit (`components/stock/docs.jsx`) and rebuilds the two list pages and the picker on it.

**Tech Stack:** Node/Express/Prisma/Postgres (vitest unit + embedded-PG db tests); Next.js client components with inline styles (vitest).

**Spec:** `ayo-dashboard/docs/superpowers/specs/2026-12-16-stock-docs-ux-design.md`

Worktrees: `c:/Work/Clients/project-ayo/.wt/ayo-back-stock-docs-ux` and `.wt/ayo-dashboard-stock-docs-ux`, branch `feat/stock-docs-ux` in both.

## Global Constraints

- No change to how documents are created, costed or stored; no stock or cost number changes.
- Existing response fields stay; new fields are additions (`variants`, `brand`, `imageUrl`, `onHand`).
- Cards come from all variants (no sold-in-store filter); the picker search keeps the sellable rule.
- `q` is trimmed; under 2 characters it is ignored.
- Mongolian UI copy, sentence case; inline px styles (Remos sets `html{font-size:62.5%}`); colours from `C`.
- Never run `prisma migrate`; no schema change is needed.

## Review Focus

- A receipt line whose variant was deleted: the card is missing → the line shows "Бараа #id" with an initials tile, never crashes. (Task 4 test.)
- Search text with `%`, `_` or Cyrillic capitals: matched literally and case-insensitively. (Task 2 test with "ТОНЕР" finding "тонер".)
- Adjustment search matching more than 200 variants: the result is still correct for the first 200 and the request does not fail. (Task 2 test caps at 200.)
- A barcode typed fast then Enter before the search answers: the scanner path waits for the answer and adds the exact match, never the previous result list. (Task 6 test.)
- Filters changed while an older request is still in flight: the older answer must not overwrite the newer list. (Task 5: requests are tagged, stale answers dropped.)

---

### Task 1: Product cards (backend)

**Files:**
- Create: `ayo-back/src/services/stock/variantCards.js`
- Test: `ayo-back/src/services/stock/__dbtests__/variantCards.dbtest.js`

**Interfaces:**
- Produces: `loadVariantCards(db, ids: number[]) -> Promise<Record<number, {id, name, variantLabel, sku, barcode, brand: string|null, imageUrl: string|null}>>`

- [ ] **Step 1: Failing db test** — seed with `seedBasics` + `addVariant`; add a brand on the product, a product primary image, and on a second variant a variant image. Assert:
  - card for variant 1 has `name`, `sku`, `brand: "<brand name>"`, `imageUrl` = product primary image.
  - card for variant 2 has the variant image (variant image beats product image).
  - a variant whose product has `soldInStore: false` still gets a card.
  - unknown id 999999 is absent; `loadVariantCards(db, [])` → `{}`.
- [ ] **Step 2:** `npm run test:db -- variantCards` → FAIL (module missing).
- [ ] **Step 3: Implement.** One `findMany` on `productVariant` with `id in ids`, selecting attributes (label = option values joined ", "), `images` (isPrimary desc, id asc, take 1), `product { name, brand { name }, images where variantId null, isPrimary desc, id asc, take 1 }`. Dedupe ids first.
- [ ] **Step 4:** Test passes.
- [ ] **Step 5: Commit** `feat(stock): product cards for stock documents`.

### Task 2: List search and cards on goods-in and adjustments (backend)

**Files:**
- Modify: `ayo-back/src/services/stock/goodsReceipts.js` (`list`), `ayo-back/src/services/stock/adjustments.js` (`list`), `ayo-back/src/routes/backofficeStockOpsRouter.js`
- Create: `ayo-back/src/services/stock/variantMatch.js`
- Test: `__dbtests__/goodsReceipts.dbtest.js`, `__dbtests__/adjustments.dbtest.js`, `src/__tests__/backofficeStockOps.test.js`

**Interfaces:**
- Consumes: `loadVariantCards` (Task 1).
- Produces:
  - `matchVariantIds(db, q: string, cap = 200) -> Promise<number[]>` (name, SKU or barcode contains, insensitive; ordered by id).
  - `goodsReceipts.list({ locationId, q, take, skip }) -> { receipts, variants }`
  - `adjustments.list({ locationId, reason, q, take, skip }) -> { adjustments, variants }`
  - `GET /goods-receipts?locationId&q&take&skip` → `{ success, receipts, variants }`; `GET /adjustments?locationId&reason&q&take&skip` → `{ success, adjustments, variants }`.

- [ ] **Step 1: Failing db tests.**
  - goods-in: two receipts (supplier "Корея трейд", note "декабрь"), lines on two variants named "Тонер X" and "Серум Y". `q:"тонер"` → only the receipt with Тонер; `q:"ТОНЕР"` same; `q:"корея"` → supplier match; `q: receipt.number` → that one; `q:"де"` matches note; `q:"x"` (1 char) → both. `variants` has a card for every line variant of the returned receipts only.
  - adjustments: TESTER and DAMAGED adjustments on different variants. `reason:"TESTER"` → one; `reason:"NOPE"` rejects 400; `q:"Серум"` → the one holding Серум; `q` matching a note works; `variants` covers returned lines.
  - cap: with 201 variants named "Ширхэг n", `matchVariantIds(db,"Ширхэг")` returns 200 ids.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.**
  - goods-in `where`: `AND` locationId filter with `OR [number contains, note contains, supplier.name contains, lines.some.variantId in matchIds]` (all `mode: "insensitive"`). Skip the `lines` clause when no ids match.
  - adjustments: `OR [note contains, ...ids.map(id => ({ lines: { array_contains: [{ variantId: id }] } }))]`; validate `reason` against `REASONS`.
  - After the query, `variants = await loadVariantCards(db, all line variantIds)`.
  - Router: pass `q: req.query.q`, `reason: req.query.reason || undefined`; spread the service result into the answer.
- [ ] **Step 4: Update router unit test** — `GET /goods-receipts?locationId=2&q=toner` calls list with `{ locationId: 2, q: "toner", … }` and the answer has `receipts` and `variants`; same for `/adjustments?reason=TESTER&q=x`. Spies return `{ receipts: [], variants: {} }` / `{ adjustments: [], variants: {} }`.
- [ ] **Step 5:** `npm test -- backofficeStockOps` and `npm run test:db -- goodsReceipts adjustments` pass. Check `grep -rn "goodsReceipts.list\|adjustments.list" src` for any other caller and adapt it.
- [ ] **Step 6: Commit** `feat(stock): search goods-in and adjustments, send product cards`.

### Task 3: Ranked variant search with photo and stock (backend)

**Files:**
- Modify: `ayo-back/src/services/pos/posVariantSearch.js`, `ayo-back/src/controllers/backofficePosController.js`
- Test: `ayo-back/src/services/pos/__dbtests__/posVariantSearch.dbtest.js` (create)

**Interfaces:**
- Produces: `search(q, { locationId? }) -> hit[]`, hit = existing fields + `brand`, `imageUrl`, and `onHand: number` only when `locationId` given. `GET /backoffice/pos/variants?q&locationId`.

- [ ] **Step 1: Failing db test.** Variants: A sku "12345-DEFAULT", B sku "12" , C barcode "8801234", D name "12 Hour cream". `search("12")` → first B (exact SKU), then D (name starts with), then A. `search("8801234")` → C first. With a StockBalance of 7 for B at location 2, `search("12",{locationId:2})[0].onHand === 7` and a variant without a balance has `onHand: 0`. Hits carry `imageUrl` (or null) and `brand`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** Fetch up to 60 candidates with the current `where`, sort in JS by rank (0 exact barcode, 1 exact SKU (insensitive), 2 name starts with, 3 SKU starts with, 4 rest; then name), keep 20; add brand/image from the same select as Task 1 (share the select/row helpers by exporting them from `variantCards.js`); `onHand` from one `stockBalance.findMany({ variantId in, locationId })`. Controller passes `locationId` (positive int or ignored).
- [ ] **Step 4:** Tests pass; `npm test` (unit suite) still green.
- [ ] **Step 5: Commit** `feat(pos): rank variant search, add photo, brand and branch stock`.

### Task 4: Dashboard API types and shared kit

**Files:**
- Modify: `ayo-dashboard/lib/api/stock.ts`, `ayo-dashboard/lib/api/pos.ts`, `ayo-dashboard/components/stock/shared.jsx` (`useVariantNames` chunks)
- Create: `ayo-dashboard/components/stock/docs.jsx`, `ayo-dashboard/lib/stock/docs.ts`
- Test: `ayo-dashboard/lib/stock/docs.test.ts`

**Interfaces:**
- Produces:
  - `type VariantCard = { id; name; variantLabel; sku; barcode: string|null; brand: string|null; imageUrl: string|null }`
  - `listGoodsReceipts(token, { locationId?, q?, skip? }) -> Promise<{ receipts: GoodsReceipt[]; variants: Record<number, VariantCard> }>`
  - `listAdjustments(token, { locationId?, reason?, q?, skip? }) -> Promise<{ adjustments: Adjustment[]; variants: Record<number, VariantCard> }>` (take 50)
  - `searchVariants(q, token, locationId?)`; `VariantHit` gains `brand`, `imageUrl`, `onHand?`.
  - `lib/stock/docs.ts`: `cardTitle(card|undefined, id) -> string` ("Бараа #id" when missing), `initials(name) -> string` (first letters of first two words, upper, "?" when empty), `formatWhen(iso, now?) -> { date: "12-р сарын 14, 15:20", age: string }` (year added when not the current year), `lineSummary(lines) -> { kinds: number; units: number }` (units = sum of |qty|), `signedTotal(lines) -> number`.
  - `docs.jsx`: `ProductThumb({ card, size=36 })`, `ProductLine({ card, id, sub? })`, `ProductStrip({ ids, cards, extra? })` (3 shown, then "+N бараа"), `SidePanel({ title, subtitle, onClose, children, width=720 })` (same focus trap/Escape/opener return as `Dialog`, fixed right, full width under 760px), `SearchBox({ value, onChange, placeholder })` (calls onChange 300ms after typing stops, clear button), `LoadMore({ onClick, busy })`.
- [ ] **Step 1: Failing tests** for `lib/stock/docs.ts`: `cardTitle(undefined, 5) === "Бараа #5"`; with label → `"Name · 50ml"`; `initials("Hera gold set") === "HG"`; `initials("") === "?"`; `formatWhen("2026-12-14T07:20:00Z", Date.parse("2026-12-16T00:00:00Z")).date` contains "12-р сарын 14" (Ulaanbaatar time, 15:20); a 2025 date includes "2025"; `lineSummary([{qty:-2},{qty:3}])` → `{kinds:2, units:5}`; `signedTotal` → 1.
- [ ] **Step 2:** `npx vitest run lib/stock/docs.test.ts` → FAIL.
- [ ] **Step 3:** Implement `docs.ts` (use `Intl.DateTimeFormat` with `timeZone: "Asia/Ulaanbaatar"` to get parts), then the API changes and `docs.jsx`. `useVariantNames`: request missing ids in chunks of 100.
- [ ] **Step 4:** Tests pass; `npx tsc --noEmit` shows no new errors in touched files.
- [ ] **Step 5: Commit** `feat(stock): shared pieces for stock documents`.

### Task 5: Goods-in and adjustments pages

**Files:**
- Modify: `ayo-dashboard/app/stock/goods-in/GoodsInClient.jsx`, `ayo-dashboard/app/stock/adjustments/AdjustmentsClient.jsx`
- Create: `ayo-dashboard/components/stock/DocLinesPanel.jsx`

**Interfaces:**
- Consumes: Task 4 API and kit.
- Produces: `DocLinesPanel({ title, subtitle, meta, lines, cards, columns, footer, onClose })` — side panel with a filter box (matches name, variant, SKU, barcode) above a table whose first column is `ProductLine`.

- [ ] **Step 1:** Goods-in per the spec's layout: toolbar (branch, `SearchBox` "Бараа, дугаар, нийлүүлэгч…", Нийлүүлэгчид, Орлого авах); columns Огноо (date over age), Дугаар, Салбар (+ the Dayansoft pill), Нийлүүлэгч, Бараа (`ProductStrip`), Тоо (`N төрөл · M ш`), Нийт өртөг (+ cargo). Row opens `DocLinesPanel` with today's cost columns (cargo columns only with cargo) and a totals footer. Results reload on branch/search change; "Цааш үзэх" appends with `skip`. Each load carries an increasing request tag; answers whose tag is not the latest are dropped. Empty text: with a search "Ийм орлого олдсонгүй.", else "Орлого алга.".
- [ ] **Step 2:** Adjustments: toolbar (branch, search, Шинэ залруулга) and a row of reason chips (Бүгд + `ADJUSTMENT_REASONS` with `ADJUSTMENT_LABEL`, `aria-pressed`). Columns Огноо, Салбар, Шалтгаан (Pill as today), Бараа (first 3 lines as thumb + name + signed qty in red/green, "+N бараа", note on its own line in `C.muted` 13px), Нийт (signed total, coloured). Row opens `DocLinesPanel` with Тоо column signed.
- [ ] **Step 3:** Pass `locationId` from each "new" dialog into `LinesEditor` (Task 6 uses it).
- [ ] **Step 4:** `npm test` and `npx next lint --dir app/stock --dir components/stock` clean; `npm run build` succeeds.
- [ ] **Step 5: Commit** `feat(stock): searchable goods-in and adjustments with product photos`.

### Task 6: Product picker

**Files:**
- Modify: `ayo-dashboard/components/stock/shared.jsx` (`VariantPicker`, `LinesEditor`)
- Create: `ayo-dashboard/lib/stock/pickerKeys.ts`; Test: `ayo-dashboard/lib/stock/pickerKeys.test.ts`

**Interfaces:**
- Consumes: `searchVariants(q, token, locationId)` and `ProductThumb` (Task 4).
- Produces: `VariantPicker({ token, onPick, locationId?, pickedIds?: number[], autoFocus? })`, `LinesEditor` gains `locationId`; `exactMatch(hits, term) -> hit|undefined` (barcode equal, or SKU equal ignoring case), `nextIndex(current, delta, length) -> number` (wraps; -1 when length 0).

- [ ] **Step 1: Failing tests** for `pickerKeys.ts`: `exactMatch` finds by barcode and by SKU in other case, undefined otherwise; `nextIndex(-1, 1, 3) === 0`, `nextIndex(2, 1, 3) === 0`, `nextIndex(0, -1, 3) === 2`, `nextIndex(0, 1, 0) === -1`.
- [ ] **Step 2:** Run → FAIL; implement; pass.
- [ ] **Step 3:** Picker UI: combobox semantics (`role="combobox"`, `aria-expanded`, `aria-activedescendant`, listbox options); each option 56px+ tall with `ProductThumb` 40px, name + variant, "SKU · barcode" muted, right side "Үлдэгдэл: N" (red when ≤ 0) when `locationId`, and "Нэмсэн" pill when in `pickedIds`. ↑/↓ move, Enter picks the active option, or — when no option is active — waits for the in-flight search of the current text and picks `exactMatch`, else the only hit; Escape clears. Picking keeps focus in the input. Hint under the box when no branch is chosen: "Салбар сонговол үлдэгдэл харагдана."
- [ ] **Step 4:** `LinesEditor` rows show `ProductThumb` 36px beside the name; passes `pickedIds` and `locationId`.
- [ ] **Step 5:** `npm test`, lint, `npm run build` pass.
- [ ] **Step 6: Commit** `feat(stock): product picker with photos, stock and keyboard`.

### Task 7: Check in the browser

- [ ] Start `ayo-back` (needs `DATABASE_URL` from Railway in the main checkout's `.env`; if unavailable, say so) and the dashboard on 3002; open both pages, search by a product, open a panel, add lines with the picker by keyboard; screenshot at 1440 and 390.
- [ ] Report what was and was not verified.
