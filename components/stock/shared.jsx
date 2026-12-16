"use client";

/**
 * Pieces every stock page needs: the session token, the branch list, a branch
 * picker, a variant search and an editable list of lines. Inline px styles on
 * purpose (Remos sets html{font-size:62.5%}, which shrinks rem sizes to two thirds).
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { listLocations, searchVariants, variantsByIds } from "@/lib/api/pos";
import { Button, C, Pill, inputStyle, labelStyle } from "@/components/pos/ui";
import { ProductThumb } from "@/components/stock/docs";
import { exactMatch, nextIndex } from "@/lib/stock/pickerKeys";

/** The session token. It is undefined on the first render, so effects depend on it. */
export function useToken() {
  const { data: session } = useSession();
  return session?.user?.accessToken;
}

/** Locations that hold stock: real branches, partner shops on the POS, and the TST test location. */
export function useLocations(token) {
  const [locations, setLocations] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!token) return;
    listLocations(token)
      .then((all) => setLocations(all.filter((l) => ["BRANCH", "PARTNER", "TEST"].includes(l.kind))))
      .catch((e) => setError(e.message));
  }, [token]);

  const nameOf = useCallback((id) => locations.find((l) => l.id === id)?.name ?? `#${id}`, [locations]);
  return { locations, nameOf, error };
}

export function LocationSelect({ locations, value, onChange, label = "Салбар", allowAll = false, style }) {
  return (
    <label style={{ display: "inline-block", ...style }}>
      <span style={labelStyle}>{label}</span>
      <select value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} style={{ ...inputStyle, minWidth: 200 }}>
        {allowAll && <option value="">Бүх салбар</option>}
        {!allowAll && value == null && <option value="">Сонгох…</option>}
        {locations.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
            {l.stockMode === "DAYANSOFT" ? " (Dayansoft)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

export const variantTitle = (v) => (v?.variantLabel ? `${v.name} · ${v.variantLabel}` : v?.name ?? "");

/** id -> variant, fetched once per id. Lines in documents carry only variantId. */
export function useVariantNames(ids, token) {
  const [byId, setById] = useState({});
  const key = useMemo(() => [...new Set(ids)].sort((a, b) => a - b).join(","), [ids]);

  useEffect(() => {
    if (!token || !key) return;
    const missing = key.split(",").map(Number).filter((id) => !byId[id]);
    if (missing.length === 0) return;
    // The backend answers at most 100 ids a request; a long list is asked for in parts.
    for (let i = 0; i < missing.length; i += 100) {
      variantsByIds(missing.slice(i, i + 100), token)
        .then((found) => setById((prev) => ({ ...prev, ...Object.fromEntries(found.map((v) => [v.id, v])) })))
        .catch(() => {});
    }
    // byId is deliberately not a dependency: it would refetch after every answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, token]);

  return useCallback((id) => (byId[id] ? variantTitle(byId[id]) : `Бараа #${id}`), [byId]);
}

/**
 * Type to search products, then pick with a click or ↑ ↓ Enter. A scanned barcode
 * or a typed SKU followed by Enter picks that product at once, even before the
 * list has shown. `locationId` shows stock there; null (a branch picker not yet
 * used) shows a hint instead; leave it out where branches don't apply.
 * `pickedIds` marks products already on the document.
 */
export function VariantPicker({ token, onPick, placeholder = "Нэр, SKU эсвэл баркодоор хайх…", autoFocus, locationId, pickedIds = [] }) {
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState({ term: "", hits: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const latest = useRef(0);
  const input = useRef(null);
  const listId = useId();
  const term = q.trim();
  const hits = answer.term === term ? answer.hits : [];

  const ask = useCallback(
    async (text) => {
      const mine = ++latest.current;
      setBusy(true);
      setError(null);
      try {
        const found = await searchVariants(text, token, locationId);
        if (mine === latest.current) {
          setAnswer({ term: text, hits: found });
          setActive(-1);
        }
        return found;
      } catch (e) {
        if (mine === latest.current) setError(e.message);
        return null;
      } finally {
        if (mine === latest.current) setBusy(false);
      }
    },
    [token, locationId],
  );

  useEffect(() => {
    if (!token || term.length < 2) {
      latest.current += 1;
      setBusy(false);
      return undefined;
    }
    const timer = setTimeout(() => ask(term), 250);
    return () => clearTimeout(timer);
  }, [term, token, ask]);

  const pick = (v) => {
    onPick(v);
    setQ("");
    setAnswer({ term: "", hits: [] });
    setActive(-1);
    input.current?.focus();
  };

  const onKeyDown = async (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActive((i) => nextIndex(i, event.key === "ArrowDown" ? 1 : -1, hits.length));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active >= 0 && hits[active]) return pick(hits[active]);
      if (term.length < 2) return undefined;
      // A scanner types fast and presses Enter: ask now rather than use an older list.
      const found = answer.term === term ? answer.hits : await ask(term);
      const match = found && (exactMatch(found, term) ?? (found.length === 1 ? found[0] : undefined));
      if (match) pick(match);
      else setOpen(true);
    } else if (event.key === "Escape" && q) {
      // Clear the search first; a second Escape reaches the dialog and closes it.
      event.stopPropagation();
      setQ("");
      setActive(-1);
    }
    return undefined;
  };

  const showList = open && term.length >= 2 && (hits.length > 0 || busy || error || answer.term === term);
  const optionId = (i) => `${listId}-o${i}`;

  return (
    <div style={{ position: "relative" }}>
      <input
        ref={input}
        type="text"
        inputMode="search"
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? optionId(active) : undefined}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label="Бараа хайх"
        autoFocus={autoFocus}
        style={{ ...inputStyle, fontSize: 16, padding: "12px 14px" }}
      />
      {locationId === null && <div style={{ fontSize: 13, color: C.muted, marginTop: 6 }}>Салбар сонговол үлдэгдэл харагдана.</div>}
      {showList && (
        <div
          id={listId}
          role="listbox"
          aria-label="Олдсон бараа"
          style={{
            position: "absolute", zIndex: 20, left: 0, right: 0, top: 50, maxHeight: 380, overflowY: "auto",
            backgroundColor: "#fff", border: `1px solid ${C.line}`, borderRadius: 10, boxShadow: "0 12px 32px rgba(15,23,42,0.16)", padding: 4,
          }}
        >
          {busy && hits.length === 0 && <div style={{ padding: 12, color: C.muted, fontSize: 14 }}>Хайж байна…</div>}
          {error && <div style={{ padding: 12, color: C.red, fontSize: 14 }}>{error}</div>}
          {!busy && !error && answer.term === term && hits.length === 0 && (
            <div style={{ padding: 12, color: C.muted, fontSize: 14 }}>"{term}" гэсэн бараа олдсонгүй.</div>
          )}
          {hits.map((v, i) => {
            const picked = pickedIds.includes(v.id);
            return (
              <div
                key={v.id}
                id={optionId(i)}
                role="option"
                aria-selected={i === active}
                // Keep focus in the input so typing and arrows carry on.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(v)}
                onMouseEnter={() => setActive(i)}
                style={{
                  display: "flex", alignItems: "center", gap: 12, padding: "8px 10px", minHeight: 56, borderRadius: 8, cursor: "pointer",
                  backgroundColor: i === active ? "#eff6ff" : "transparent",
                }}
              >
                <ProductThumb card={v} size={40} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ color: C.text, fontSize: 14, fontWeight: 500, lineHeight: "20px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {variantTitle(v)}
                  </div>
                  <div style={{ color: C.muted, fontSize: 12, lineHeight: "18px" }}>{[v.brand, v.sku, v.barcode].filter(Boolean).join(" · ")}</div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, flex: "0 0 auto", fontSize: 13, lineHeight: "18px" }}>
                  {v.onHand !== undefined && (
                    <div style={{ color: v.onHand > 0 ? C.text : C.red, whiteSpace: "nowrap" }}>Үлдэгдэл: {v.onHand}</div>
                  )}
                  {picked && <Pill tone="green">Нэмсэн</Pill>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Compact button: the template gives .tf-button a tall fixed height, so size it explicitly (as the sync-issues page does). */
export const SMALL = { padding: "0 14px", height: 36, fontSize: 14, lineHeight: "20px" };

const numberInput = { ...inputStyle, width: 110, textAlign: "right", padding: "7px 10px" };

/**
 * Lines of a document: [{ variant, qty, unitCost? }]. `withCost` adds a unit-cost
 * column (goods in). `signedQty` lets a quantity go negative (adjustments).
 */
export function LinesEditor({ token, lines, onChange, withCost = false, qtyLabel = "Тоо", min = 1, locationId }) {
  const add = (variant) => {
    if (lines.some((l) => l.variant.id === variant.id)) return;
    onChange([...lines, { variant, qty: min > 0 ? 1 : -1, ...(withCost ? { unitCost: 0 } : {}) }]);
  };
  const patch = (id, change) => onChange(lines.map((l) => (l.variant.id === id ? { ...l, ...change } : l)));
  const toInt = (raw) => (raw === "" || raw === "-" ? raw : Math.trunc(Number(raw)));

  return (
    <div>
      <VariantPicker token={token} onPick={add} locationId={locationId} pickedIds={lines.map((l) => l.variant.id)} />
      <div style={{ marginTop: 12 }}>
        {lines.length === 0 ? (
          <div style={{ color: C.faint, fontSize: 14, padding: "14px 0", textAlign: "center" }}>Бараа нэмээгүй байна</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, border: "none" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "6px 8px", color: C.muted, border: "none", borderBottom: `1px solid ${C.line}` }}>Бараа</th>
                <th style={{ textAlign: "right", padding: "6px 8px", color: C.muted, border: "none", borderBottom: `1px solid ${C.line}` }}>{qtyLabel}</th>
                {withCost && <th style={{ textAlign: "right", padding: "6px 8px", color: C.muted, border: "none", borderBottom: `1px solid ${C.line}` }}>Нэгж өртөг (₮)</th>}
                <th style={{ border: "none", borderBottom: `1px solid ${C.line}`, width: 44 }} />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.variant.id}>
                  <td style={{ padding: "6px 8px", border: "none", borderBottom: `1px solid ${C.grayBg}` }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <ProductThumb card={l.variant} size={36} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ lineHeight: "20px" }}>{variantTitle(l.variant)}</div>
                        <div style={{ color: C.muted, fontSize: 12, lineHeight: "18px" }}>{l.variant.sku}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: "6px 8px", textAlign: "right", border: "none", borderBottom: `1px solid ${C.grayBg}` }}>
                    <input
                      type="number"
                      inputMode="numeric"
                      step={1}
                      value={l.qty}
                      onChange={(e) => patch(l.variant.id, { qty: toInt(e.target.value) })}
                      aria-label={`${qtyLabel}: ${variantTitle(l.variant)}`}
                      style={numberInput}
                    />
                  </td>
                  {withCost && (
                    <td style={{ padding: "6px 8px", textAlign: "right", border: "none", borderBottom: `1px solid ${C.grayBg}` }}>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        value={l.unitCost}
                        onChange={(e) => patch(l.variant.id, { unitCost: toInt(e.target.value) })}
                        aria-label={`Нэгж өртөг: ${variantTitle(l.variant)}`}
                        style={numberInput}
                      />
                    </td>
                  )}
                  <td style={{ padding: "6px 0", border: "none", borderBottom: `1px solid ${C.grayBg}`, textAlign: "center" }}>
                    <button
                      type="button"
                      onClick={() => onChange(lines.filter((x) => x.variant.id !== l.variant.id))}
                      aria-label={`Хасах: ${variantTitle(l.variant)}`}
                      style={{ background: "none", border: "none", cursor: "pointer", fontSize: 20, color: C.muted, width: 36, height: 36 }}
                    >
                      &times;
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/** A row of controls above a table. */
export function Toolbar({ children }) {
  return <div style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 16 }}>{children}</div>;
}

/** Page tabs that behave like tabs: one is selected, arrow keys are not needed for two or three. */
export function Tabs({ tabs, value, onChange }) {
  return (
    <div role="tablist" style={{ display: "flex", gap: 8, marginBottom: 16 }}>
      {tabs.map(([key, label]) => (
        <Button key={key} kind={value === key ? "primary" : "secondary"} role="tab" aria-selected={value === key} onClick={() => onChange(key)} style={SMALL}>
          {label}
        </Button>
      ))}
    </div>
  );
}
