"use client";

/**
 * Pieces the stock document pages (goods in, adjustments) share: a product's
 * photo and name, a short list of the products on a document, the side panel a
 * document opens in, the search box and "Цааш үзэх". Inline px styles, like the
 * rest of the stock pages (Remos sets html{font-size:62.5%}).
 */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button, C, inputStyle, keepFocusInside, labelStyle, useModalFocus } from "@/components/pos/ui";
import { cardTitle, formatWhen, initials, mergePage } from "@/lib/stock/docs";

/** The product's photo, or its initials on a grey tile when it has none (or it fails to load). */
export function ProductThumb({ card, size = 36 }) {
  const [broken, setBroken] = useState(false);
  const box = {
    width: size, height: size, flex: `0 0 ${size}px`, borderRadius: 8, border: `1px solid ${C.line}`,
    backgroundColor: C.grayBg, overflow: "hidden", display: "inline-flex", alignItems: "center", justifyContent: "center",
  };
  if (card?.imageUrl && !broken) {
    return (
      <span style={box}>
        <img
          src={card.imageUrl}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          onError={() => setBroken(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      </span>
    );
  }
  return (
    <span aria-hidden="true" style={{ ...box, color: C.muted, fontSize: Math.round(size * 0.36), fontWeight: 600 }}>
      {initials(card?.name)}
    </span>
  );
}

/** Photo, name and variant, then brand, SKU and barcode underneath. */
export function ProductLine({ card, id, size = 36 }) {
  const details = [card?.brand, card?.sku, card?.barcode].filter(Boolean).join(" · ");
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
      <ProductThumb card={card} size={size} />
      <div style={{ minWidth: 0 }}>
        <div style={{ color: card ? C.text : C.muted, fontWeight: 500, lineHeight: "20px" }}>{cardTitle(card, id)}</div>
        {details && <div style={{ color: C.muted, fontSize: 12, lineHeight: "18px" }}>{details}</div>}
      </div>
    </div>
  );
}

/**
 * The first few products on a document, each with its photo, name and quantity,
 * then "+N бараа". `qty(line)` renders a line's quantity.
 */
export function ProductStrip({ lines, cards, qty, limit = 3 }) {
  const shown = lines.slice(0, limit);
  const rest = lines.length - shown.length;
  return (
    <div style={{ display: "grid", gap: 4, minWidth: 0, maxWidth: 560, lineHeight: "20px" }}>
      {shown.map((l, i) => (
        <div key={`${l.variantId}-${i}`} style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <ProductThumb card={cards[l.variantId]} size={26} />
          <span
            title={cardTitle(cards[l.variantId], l.variantId)}
            style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, color: cards[l.variantId] ? C.text : C.muted }}
          >
            {cardTitle(cards[l.variantId], l.variantId)}
          </span>
          <span style={{ marginLeft: "auto", paddingLeft: 8, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{qty(l)}</span>
        </div>
      ))}
      {rest > 0 && <div style={{ color: C.muted, fontSize: 13, paddingLeft: 34 }}>+{rest} бараа</div>}
    </div>
  );
}

/** When a document happened: the date on top, its age underneath. */
export function When({ iso }) {
  const { date, age } = formatWhen(iso);
  return (
    <span style={{ display: "block", whiteSpace: "nowrap" }}>
      <span style={{ display: "block", color: C.text, fontWeight: 400, lineHeight: "20px" }}>{date}</span>
      <span style={{ display: "block", color: C.muted, fontSize: 12, fontWeight: 400, lineHeight: "18px" }}>{age}</span>
    </span>
  );
}

const PANEL_CSS = `
@keyframes stock-panel-in { from { transform: translateX(24px); opacity: 0 } to { transform: none; opacity: 1 } }
.stock-panel { animation: stock-panel-in 180ms ease-out }
@media (prefers-reduced-motion: reduce) { .stock-panel { animation: none } }
`;

/**
 * A document opened beside the list: slides in from the right, full width on a
 * phone. Behaves like Dialog: named, keeps Tab inside, Escape or a click on the
 * dimmed list closes it, and focus goes back to the row that opened it.
 */
export function SidePanel({ title, subtitle, onClose, children, width = 760 }) {
  const titleId = useId();
  const panel = useRef(null);
  useModalFocus(panel);

  return (
    <div
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      style={{ position: "fixed", inset: 0, backgroundColor: "rgba(15,23,42,0.45)", zIndex: 9999, display: "flex", justifyContent: "flex-end" }}
    >
      <style>{PANEL_CSS}</style>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="stock-panel"
        onKeyDown={(event) => keepFocusInside(panel.current, event, onClose)}
        style={{
          backgroundColor: "#fff", width: "100%", maxWidth: width, height: "100%", display: "flex", flexDirection: "column",
          boxShadow: "-12px 0 40px rgba(15,23,42,0.18)",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "18px 22px", borderBottom: `1px solid ${C.line}` }}>
          <div style={{ minWidth: 0 }}>
            <div id={titleId} style={{ fontSize: 18, fontWeight: 600, color: C.text }}>
              {title}
            </div>
            {subtitle && <div style={{ fontSize: 14, color: C.muted, marginTop: 4 }}>{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Хаах"
            style={{ background: "none", border: "none", cursor: "pointer", fontSize: 26, lineHeight: 1, color: C.muted, width: 44, height: 44, flex: "0 0 44px" }}
          >
            &times;
          </button>
        </div>
        <div style={{ padding: "18px 22px", overflowY: "auto", flex: 1 }}>{children}</div>
      </div>
    </div>
  );
}

/**
 * A search field that reports what was typed once typing stops (300ms), or at
 * once on Enter. × clears it.
 */
export function SearchBox({ value, onChange, label, placeholder, style }) {
  const [draft, setDraft] = useState(value ?? "");
  const id = useId();
  const latest = useRef(onChange);
  latest.current = onChange;

  useEffect(() => setDraft(value ?? ""), [value]);
  useEffect(() => {
    if (draft === (value ?? "")) return undefined;
    const timer = setTimeout(() => latest.current(draft), 300);
    return () => clearTimeout(timer);
    // value is the parent's copy; only typing starts the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  return (
    <div style={{ position: "relative", ...style }}>
      {label && (
        <label htmlFor={id} style={labelStyle}>
          {label}
        </label>
      )}
      <div style={{ position: "relative" }}>
        <input
          id={id}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") onChange(draft);
          }}
          placeholder={placeholder}
          aria-label={label ? undefined : placeholder}
          style={{ ...inputStyle, paddingRight: 40 }}
        />
        {draft && (
          <button
            type="button"
            aria-label="Хайлт цэвэрлэх"
            onClick={() => {
              setDraft("");
              onChange("");
            }}
            style={{
              position: "absolute", right: 2, top: "50%", transform: "translateY(-50%)", width: 40, height: 40,
              background: "none", border: "none", cursor: "pointer", color: C.muted, fontSize: 20,
            }}
          >
            &times;
          </button>
        )}
      </div>
    </div>
  );
}

/** A row's opener that a keyboard can reach: the row itself opens on click too. */
export function OpenButton({ onOpen, label, children }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      aria-label={label}
      style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: C.blue, fontWeight: 600, fontSize: 14, textAlign: "left", whiteSpace: "nowrap" }}
    >
      {children}
    </button>
  );
}

/** Asks for the next page under a list. */
export function LoadMore({ onClick, busy }) {
  return (
    <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
      <Button kind="secondary" onClick={onClick} disabled={busy}>
        {busy ? "Ачаалж байна…" : "Цааш үзэх"}
      </Button>
    </div>
  );
}

/**
 * A page-by-page document list. `fetchPage(skip)` answers { docs, variants }.
 * It reloads from the start whenever `key` changes (the filters), appends on
 * loadMore, and drops an answer that a newer request has overtaken, so a slow
 * old search never replaces the list for the current one.
 */
export function useDocList(fetchPage, key, pageSize) {
  const [docs, setDocs] = useState(null);
  const [cards, setCards] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const latest = useRef(0);
  const cardsRef = useRef({});
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const run = useCallback(async (skip, current) => {
    const mine = ++latest.current;
    setBusy(true);
    setError(null);
    try {
      const page = await fetchRef.current(skip);
      if (mine !== latest.current) return;
      const next = mergePage(current, cardsRef.current, page, skip);
      cardsRef.current = next.cards;
      setDocs(next.docs);
      setCards(next.cards);
      setHasMore(page.docs.length === pageSize);
    } catch (e) {
      if (mine === latest.current) setError(e.message);
    }
    if (mine === latest.current) setBusy(false);
  }, [pageSize]);

  useEffect(() => {
    if (key == null) return;
    run(0, null);
  }, [key, run]);

  return {
    docs, cards, error, busy, hasMore,
    loadMore: () => run(docs?.length ?? 0, docs),
    reload: () => run(0, null),
  };
}
