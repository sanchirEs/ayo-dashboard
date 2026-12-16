"use client";

/**
 * Залруулга: write-offs and finds with a reason (damaged, expired, tester, lost,
 * gift) or a find (spec 10.4). The reason rides on the movement so reports can
 * keep testers out of both sales and losses. FOUND adds stock; the rest take it out,
 * so the person enters a plain count and the page signs it.
 */

import { useState } from "react";
import { DOC_PAGE, createAdjustment, listAdjustments } from "@/lib/api/stock";
import { ADJUSTMENT_LABEL, ADJUSTMENT_REASONS, adjustmentSign, signed } from "@/lib/stock/labels";
import { Button, C, Dialog, ErrorText, Pill, Table, inputStyle, labelStyle } from "@/components/pos/ui";
import { LinesEditor, LocationSelect, Toolbar, useLocations, useToken } from "@/components/stock/shared";
import { LoadMore, OpenButton, ProductStrip, SearchBox, When, useDocList } from "@/components/stock/docs";
import { DocLinesPanel } from "@/components/stock/DocLinesPanel";
import { formatWhen, signedTotal } from "@/lib/stock/docs";

function NewAdjustment({ token, locations, onClose, onSaved }) {
  const [locationId, setLocationId] = useState(null);
  const [reason, setReason] = useState("DAMAGED");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const sign = adjustmentSign(reason);

  const save = async () => {
    if (locationId == null) return setError("Салбараа сонгоно уу");
    if (lines.some((l) => !Number.isInteger(l.qty) || l.qty <= 0)) return setError("Тоо ширхэг эерэг бүхэл тоо байх ёстой");
    setBusy(true);
    setError(null);
    try {
      await createAdjustment(
        { locationId, reason, note: note.trim() || undefined, lines: lines.map((l) => ({ variantId: l.variant.id, qty: sign * l.qty })) },
        token,
      );
      onSaved();
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };

  return (
    <Dialog title="Шинэ залруулга" onClose={onClose} width={720}>
      <Toolbar>
        <LocationSelect locations={locations} value={locationId} onChange={setLocationId} />
        <label>
          <span style={labelStyle}>Шалтгаан</span>
          <select value={reason} onChange={(e) => setReason(e.target.value)} style={{ ...inputStyle, minWidth: 200 }}>
            {ADJUSTMENT_REASONS.map((r) => (
              <option key={r} value={r}>{ADJUSTMENT_LABEL[r]}</option>
            ))}
          </select>
        </label>
      </Toolbar>
      <p style={{ margin: "0 0 12px", fontSize: 14, color: sign > 0 ? C.green : C.amber }}>
        {sign > 0 ? "Олдсон бараа үлдэгдэлд нэмэгдэнэ." : "Эдгээр бараа үлдэгдлээс хасагдана."}
      </p>
      <LinesEditor token={token} lines={lines} onChange={setLines} locationId={locationId} qtyLabel={sign > 0 ? "Олдсон тоо" : "Хасах тоо"} />
      <label style={{ display: "block", marginTop: 14 }}>
        <span style={labelStyle}>Тайлбар</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} style={inputStyle} />
      </label>
      <ErrorText>{error}</ErrorText>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
        <Button kind="secondary" onClick={onClose}>Болих</Button>
        <Button onClick={save} disabled={busy || lines.length === 0}>{busy ? "Хадгалж байна…" : "Хадгалах"}</Button>
      </div>
    </Dialog>
  );
}

const toneOf = (reason) => (reason === "FOUND" ? "green" : reason === "TESTER" ? "blue" : "amber");
const qtyText = (qty) => <strong style={{ color: qty < 0 ? C.red : C.green }}>{signed(qty)}</strong>;

/** Бүгд plus one chip per reason; the chosen one is filled. */
function ReasonChips({ value, onChange }) {
  const chip = (key, label) => {
    const on = value === key;
    return (
      <button
        key={key ?? "all"}
        type="button"
        aria-pressed={on}
        onClick={() => onChange(key)}
        style={{
          padding: "0 14px", height: 36, borderRadius: 999, fontSize: 14, cursor: "pointer", whiteSpace: "nowrap",
          border: `1px solid ${on ? C.blue : C.line}`, backgroundColor: on ? C.blue : "#fff", color: on ? "#fff" : C.text,
        }}
      >
        {label}
      </button>
    );
  };
  return (
    <div role="group" aria-label="Шалтгаанаар шүүх" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
      {chip(null, "Бүгд")}
      {ADJUSTMENT_REASONS.map((r) => chip(r, ADJUSTMENT_LABEL[r]))}
    </div>
  );
}

export default function AdjustmentsClient() {
  const token = useToken();
  const { locations, nameOf, error: locationError } = useLocations(token);
  const [locationId, setLocationId] = useState(null);
  const [reason, setReason] = useState(null);
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);

  const list = useDocList(
    async (skip) => {
      const page = await listAdjustments(token, { locationId: locationId ?? undefined, reason: reason ?? undefined, q: q.trim() || undefined, skip });
      return { docs: page.adjustments, variants: page.variants };
    },
    token ? `${locationId ?? ""}|${reason ?? ""}|${q.trim()}` : null,
    DOC_PAGE,
  );

  const docs = list.docs ?? [];
  const cards = list.cards;
  const open = openId && docs.find((a) => a.id === openId);
  const filtered = q.trim().length > 0 || reason != null;

  return (
    <div className="wg-box">
      <Toolbar>
        <LocationSelect locations={locations} value={locationId} onChange={setLocationId} allowAll />
        <SearchBox label="Хайх" value={q} onChange={setQ} placeholder="Бараа, баркод, тайлбар…" style={{ flex: "1 1 280px", maxWidth: 440 }} />
        <div style={{ flex: 1 }} />
        <Button onClick={() => setCreating(true)} disabled={locations.length === 0}>Шинэ залруулга</Button>
      </Toolbar>
      <ReasonChips value={reason} onChange={setReason} />
      <ErrorText>{list.error || locationError}</ErrorText>
      <Table
        cols={[
          { key: "at", label: "Огноо", width: 150 },
          { key: "location", label: "Салбар", width: 200 },
          { key: "reason", label: "Шалтгаан", width: 150 },
          { key: "items", label: "Бараа" },
          { key: "total", label: "Нийт", align: "right", width: 90 },
        ]}
        rows={docs.map((a) => {
          const total = signedTotal(a.lines);
          return {
            key: a.id,
            at: (
              <OpenButton onOpen={() => setOpenId(a.id)} label="Залруулгыг нээх">
                <When iso={a.createdAt} />
              </OpenButton>
            ),
            location: nameOf(a.locationId),
            reason: <Pill tone={toneOf(a.reason)}>{ADJUSTMENT_LABEL[a.reason] ?? a.reason}</Pill>,
            items: (
              <div>
                <ProductStrip lines={a.lines} cards={cards} qty={(l) => qtyText(l.qty)} />
                {a.note && <div style={{ color: C.muted, fontSize: 13, marginTop: 6 }}>{a.note}</div>}
              </div>
            ),
            total: (
              <div>
                {qtyText(total)}
                <div style={{ color: C.muted, fontSize: 12 }}>{a.lines.length} төрөл</div>
              </div>
            ),
            adjustment: a,
          };
        })}
        onRowClick={(row) => setOpenId(row.adjustment.id)}
        empty={list.docs === null || (list.busy && docs.length === 0) ? "Ачаалж байна…" : filtered ? "Ийм залруулга олдсонгүй." : "Залруулга алга."}
      />
      {list.hasMore && <LoadMore onClick={list.loadMore} busy={list.busy} />}
      {open && (
        <DocLinesPanel
          title={`${ADJUSTMENT_LABEL[open.reason] ?? open.reason} · ${nameOf(open.locationId)}`}
          subtitle={`${open.lines.length} төрөл, нийт ${signed(signedTotal(open.lines))} ширхэг`}
          facts={[["Огноо", formatWhen(open.createdAt).date], ...(open.note ? [["Тайлбар", open.note]] : [])]}
          lines={open.lines}
          cards={cards}
          columns={[{ key: "qty", label: "Тоо", render: (l) => qtyText(l.qty) }]}
          footer={{ qty: qtyText(signedTotal(open.lines)) }}
          onClose={() => setOpenId(null)}
        />
      )}
      {creating && <NewAdjustment token={token} locations={locations} onClose={() => setCreating(false)} onSaved={list.reload} />}
    </div>
  );
}
