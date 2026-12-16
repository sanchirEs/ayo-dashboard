"use client";

/**
 * One goods receipt or adjustment, opened from its list: facts at the top, then
 * every line with the product's photo and name, filtered as you type.
 */

import { useState } from "react";
import { C, inputStyle } from "@/components/pos/ui";
import { matchesCard } from "@/lib/stock/docs";
import { ProductLine, SidePanel } from "@/components/stock/docs";

const cell = { padding: "10px 8px", border: "none", borderBottom: `1px solid ${C.grayBg}`, verticalAlign: "middle" };
const head = { ...cell, color: C.muted, fontWeight: 600, fontSize: 13, borderBottom: `1px solid ${C.line}`, whiteSpace: "nowrap" };

/**
 * `facts`: [[label, value]] shown above the lines. `columns`: [{ key, label, render(line) }]
 * after the product column, right-aligned. `footer`: the totals row's cells, keyed like columns.
 */
export function DocLinesPanel({ title, subtitle, facts = [], lines, cards, columns, footer, onClose }) {
  const [filter, setFilter] = useState("");
  const shown = lines.filter((l) => matchesCard(cards[l.variantId], filter));

  return (
    <SidePanel title={title} subtitle={subtitle} onClose={onClose}>
      {facts.length > 0 && (
        <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "6px 16px", margin: "0 0 18px", fontSize: 14 }}>
          {facts.map(([label, value]) => (
            <div key={label} style={{ display: "contents" }}>
              <dt style={{ color: C.muted }}>{label}</dt>
              <dd style={{ margin: 0, color: C.text }}>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {lines.length > 6 && (
        <input
          type="text"
          inputMode="search"
          autoComplete="off"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={`${lines.length} бараанаас хайх…`}
          aria-label="Энэ баримтын бараанаас хайх"
          style={{ ...inputStyle, marginBottom: 10 }}
        />
      )}
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14, border: "none", tableLayout: "auto" }}>
          <thead>
            <tr>
              <th style={{ ...head, textAlign: "left", minWidth: 240 }}>Бараа</th>
              {columns.map((c) => (
                <th key={c.key} style={{ ...head, textAlign: "right", width: "1%" }}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((l, i) => (
              <tr key={l.id ?? `${l.variantId}-${i}`}>
                <td style={{ ...cell, minWidth: 240 }}>
                  <ProductLine card={cards[l.variantId]} id={l.variantId} size={40} />
                </td>
                {columns.map((c) => (
                  <td key={c.key} style={{ ...cell, textAlign: "right", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    {c.render(l)}
                  </td>
                ))}
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={columns.length + 1} style={{ ...cell, textAlign: "center", color: C.faint, padding: "22px 8px" }}>
                  Ийм бараа энэ баримтад алга.
                </td>
              </tr>
            )}
          </tbody>
          {footer && !filter.trim() && (
            <tfoot>
              <tr>
                <td style={{ ...cell, fontWeight: 600, borderBottom: "none" }}>Нийт</td>
                {columns.map((c) => (
                  <td key={c.key} style={{ ...cell, textAlign: "right", fontWeight: 600, whiteSpace: "nowrap", borderBottom: "none" }}>
                    {footer[c.key] ?? ""}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </SidePanel>
  );
}
