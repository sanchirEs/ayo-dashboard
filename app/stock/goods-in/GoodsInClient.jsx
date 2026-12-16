"use client";

/**
 * Бараа орлого: goods received from a supplier, with the unit cost of each line.
 * Cost feeds the company-wide weighted-average cost even at a branch still on
 * Dayansoft; only branches on the Ayo ledger get stock (spec 10.2, D24).
 * A 0₮ cost is allowed: a free gift from the supplier.
 */

import { useCallback, useEffect, useState } from "react";
import { DOC_PAGE, createSupplier, listGoodsReceipts, listSuppliers, receiveGoods, updateSupplier } from "@/lib/api/stock";
import { formatMnt } from "@/lib/partners/format";
import { formatMntCents, landedUnitCost, parseCargoCostMnt } from "@/lib/cargo/screens";
import { Button, C, Dialog, ErrorText, Field, Pill, Table, inputStyle, labelStyle } from "@/components/pos/ui";
import { SMALL, LinesEditor, LocationSelect, Toolbar, useLocations, useToken } from "@/components/stock/shared";
import { LoadMore, OpenButton, ProductStrip, SearchBox, When, useDocList } from "@/components/stock/docs";
import { DocLinesPanel } from "@/components/stock/DocLinesPanel";
import { formatWhen, lineSummary } from "@/lib/stock/docs";

function NewReceipt({ token, locations, suppliers, onClose, onSaved }) {
  const [locationId, setLocationId] = useState(null);
  const [supplierId, setSupplierId] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState([]);
  const [cargoText, setCargoText] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const total = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unitCost) || 0), 0);
  // Blank or 0 = no cargo cost; NaN = not a positive whole number (checked on save).
  const cargoCostMnt = parseCargoCostMnt(cargoText);

  const save = async () => {
    if (locationId == null) return setError("Аль салбарт орох вэ гэдгийг сонгоно уу");
    if (lines.some((l) => !Number.isInteger(l.qty) || l.qty <= 0)) return setError("Тоо ширхэг эерэг бүхэл тоо байх ёстой");
    if (lines.some((l) => !Number.isInteger(l.unitCost) || l.unitCost < 0)) return setError("Өртөг 0 буюу түүнээс их бүхэл тоо байх ёстой (үнэгүй бол 0)");
    if (Number.isNaN(cargoCostMnt)) return setError("Карго зардал эерэг бүхэл тоо байх ёстой");
    setBusy(true);
    setError(null);
    try {
      await receiveGoods(
        {
          locationId,
          supplierId: supplierId === "" ? null : Number(supplierId),
          note: note.trim() || undefined,
          // Only sent when there is one; the backend reads its absence as no cargo.
          ...(cargoCostMnt ? { cargoCostMnt } : {}),
          lines: lines.map((l) => ({ variantId: l.variant.id, qty: l.qty, unitCost: l.unitCost })),
        },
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
    <Dialog title="Бараа орлого авах" onClose={onClose} width={780}>
      <Toolbar>
        <LocationSelect locations={locations} value={locationId} onChange={setLocationId} label="Аль салбарт" />
        <label>
          <span style={labelStyle}>Нийлүүлэгч</span>
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} style={{ ...inputStyle, minWidth: 220 }}>
            <option value="">Тодорхойгүй</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
      </Toolbar>
      <LinesEditor token={token} lines={lines} onChange={setLines} withCost locationId={locationId} />
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 14 }}>
        <label style={{ flex: "1 1 260px" }}>
          <span style={labelStyle}>Тайлбар</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} style={inputStyle} />
        </label>
        <label style={{ flex: "0 1 220px" }}>
          <span style={labelStyle}>Карго зардал (нийт ₮)</span>
          <input
            value={cargoText}
            onChange={(e) => setCargoText(e.target.value)}
            inputMode="numeric"
            placeholder="Заавал биш"
            style={inputStyle}
          />
        </label>
      </div>
      <p style={{ textAlign: "right", margin: "14px 0 0", color: C.muted }}>
        Нийт өртөг: <strong style={{ color: C.text }}>{formatMnt(total)}</strong>
        {cargoCostMnt > 0 && <> + карго <strong style={{ color: C.text }}>{formatMnt(cargoCostMnt)}</strong></>}
      </p>
      <ErrorText>{error}</ErrorText>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
        <Button kind="secondary" onClick={onClose}>Болих</Button>
        <Button onClick={save} disabled={busy || lines.length === 0}>{busy ? "Хадгалж байна…" : "Орлого батлах"}</Button>
      </div>
    </Dialog>
  );
}

function Suppliers({ token, onClose, onChanged }) {
  const [rows, setRows] = useState(null);
  const [draft, setDraft] = useState({ name: "", phone: "", country: "" });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await listSuppliers(token, true));
    } catch (e) {
      setError(e.message);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createSupplier({ name: draft.name, phone: draft.phone, country: draft.country }, token);
      setDraft({ name: "", phone: "", country: "" });
      await load();
      onChanged();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  const toggle = async (s) => {
    setError(null);
    try {
      await updateSupplier(s.id, { active: !s.active }, token);
      await load();
      onChanged();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <Dialog title="Нийлүүлэгчид" onClose={onClose} width={680}>
      <form onSubmit={add} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 16 }}>
        <Field label="Нэр" style={{ flex: "2 1 180px" }}>
          {(props) => <input {...props} required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />}
        </Field>
        <Field label="Утас" style={{ flex: "1 1 120px" }}>
          {(props) => <input {...props} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />}
        </Field>
        <Field label="Улс" style={{ flex: "1 1 100px" }}>
          {(props) => <input {...props} value={draft.country} onChange={(e) => setDraft({ ...draft, country: e.target.value })} />}
        </Field>
        <Button type="submit" disabled={busy || !draft.name.trim()}>Нэмэх</Button>
      </form>
      <ErrorText>{error}</ErrorText>
      <Table
        cols={[
          { key: "name", label: "Нэр" },
          { key: "phone", label: "Утас", width: 130 },
          { key: "country", label: "Улс", width: 100 },
          { key: "act", label: "", width: 130 },
        ]}
        rows={(rows ?? []).map((s) => ({
          key: s.id,
          name: (
            <span>
              {s.name} {!s.active && <Pill>идэвхгүй</Pill>}
            </span>
          ),
          phone: s.phone ?? "—",
          country: s.country ?? "—",
          act: (
            <Button kind="secondary" onClick={() => toggle(s)} style={SMALL}>
              {s.active ? "Идэвхгүй болгох" : "Идэвхжүүлэх"}
            </Button>
          ),
        }))}
        empty={rows === null ? "Ачаалж байна…" : "Нийлүүлэгч алга."}
      />
    </Dialog>
  );
}

export default function GoodsInClient() {
  const token = useToken();
  const { locations, nameOf, error: locationError } = useLocations(token);
  const [locationId, setLocationId] = useState(null);
  const [q, setQ] = useState("");
  const [suppliers, setSuppliers] = useState([]);
  const [supplierError, setSupplierError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [managing, setManaging] = useState(false);
  const [openId, setOpenId] = useState(null);

  const list = useDocList(
    async (skip) => {
      const page = await listGoodsReceipts(token, { locationId: locationId ?? undefined, q: q.trim() || undefined, skip });
      return { docs: page.receipts, variants: page.variants };
    },
    token ? `${locationId ?? ""}|${q.trim()}` : null,
    DOC_PAGE,
  );

  const loadSuppliers = useCallback(async () => {
    if (!token) return;
    try {
      setSuppliers(await listSuppliers(token));
    } catch (e) {
      setSupplierError(e.message);
    }
  }, [token]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const receipts = list.docs ?? [];
  const cards = list.cards;
  const rows = receipts.map((r) => {
    const cost = r.lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
    const { kinds, units } = lineSummary(r.lines);
    return {
      key: r.id,
      at: <When iso={r.receivedAt} />,
      number: <OpenButton onOpen={() => setOpenId(r.id)} label={`${r.number} орлогыг нээх`}>{r.number}</OpenButton>,
      location: (
        <div>
          <div>{nameOf(r.locationId)}</div>
          {!r.stockApplied && <div style={{ marginTop: 4 }}><Pill tone="amber">үлдэгдэлд нөлөөлөөгүй</Pill></div>}
        </div>
      ),
      supplier: r.supplier?.name ?? <span style={{ color: C.faint }}>Тодорхойгүй</span>,
      products: <ProductStrip lines={r.lines} cards={cards} qty={(l) => <span style={{ color: C.muted }}>{l.qty} ш</span>} />,
      count: (
        <div style={{ whiteSpace: "nowrap" }}>
          <div>{units} ш</div>
          <div style={{ color: C.muted, fontSize: 12 }}>{kinds} төрөл</div>
        </div>
      ),
      cost: (
        <span>
          {formatMnt(cost)}
          {r.cargoCostMnt > 0 && <span style={{ display: "block", fontSize: 12, color: C.muted }}>+ карго {formatMnt(r.cargoCostMnt)}</span>}
        </span>
      ),
      receipt: r,
    };
  });

  const open = openId && receipts.find((r) => r.id === openId);
  const searching = q.trim().length > 0;

  return (
    <div className="wg-box">
      <Toolbar>
        <LocationSelect locations={locations} value={locationId} onChange={setLocationId} allowAll label="Салбар" />
        <SearchBox
          label="Хайх"
          value={q}
          onChange={setQ}
          placeholder="Бараа, баркод, дугаар, нийлүүлэгч…"
          style={{ flex: "1 1 280px", maxWidth: 440 }}
        />
        <div style={{ flex: 1 }} />
        <Button kind="secondary" onClick={() => setManaging(true)}>Нийлүүлэгчид</Button>
        <Button onClick={() => setCreating(true)} disabled={locations.length === 0}>Орлого авах</Button>
      </Toolbar>
      <ErrorText>{list.error || locationError || supplierError}</ErrorText>
      <Table
        cols={[
          { key: "at", label: "Огноо", width: 150 },
          { key: "number", label: "Дугаар", width: 110 },
          { key: "location", label: "Салбар", width: 200 },
          { key: "supplier", label: "Нийлүүлэгч", width: 150 },
          { key: "products", label: "Бараа" },
          { key: "count", label: "Тоо", width: 90 },
          { key: "cost", label: "Нийт өртөг", align: "right", width: 130 },
        ]}
        rows={rows}
        onRowClick={(row) => setOpenId(row.receipt.id)}
        empty={list.docs === null || (list.busy && receipts.length === 0) ? "Ачаалж байна…" : searching ? "Ийм орлого олдсонгүй." : "Орлого алга."}
      />
      {list.hasMore && <LoadMore onClick={list.loadMore} busy={list.busy} />}
      {open && <ReceiptPanel receipt={open} cards={cards} locationName={nameOf(open.locationId)} onClose={() => setOpenId(null)} />}
      {creating && <NewReceipt token={token} locations={locations} suppliers={suppliers} onClose={() => setCreating(false)} onSaved={list.reload} />}
      {managing && <Suppliers token={token} onClose={() => setManaging(false)} onChanged={loadSuppliers} />}
    </div>
  );
}

/** One receipt beside the list; cargo columns only when the receipt carried cargo, as before. */
function ReceiptPanel({ receipt, cards, locationName, onClose }) {
  const hasCargo = receipt.lines.some((l) => Number(l.cargoUnitCost) > 0);
  const landedOf = (l) => landedUnitCost(l.unitCost, l.cargoUnitCost);
  const sumOf = (l) => (hasCargo ? l.qty * landedOf(l) : l.qty * l.unitCost);
  const total = receipt.lines.reduce((s, l) => s + sumOf(l), 0);
  const { kinds, units } = lineSummary(receipt.lines);
  const money = hasCargo ? formatMntCents : formatMnt;

  return (
    <DocLinesPanel
      title={`${receipt.number} · ${locationName}`}
      subtitle={`${kinds} төрөл, ${units} ширхэг`}
      facts={[
        ["Огноо", formatWhen(receipt.receivedAt).date],
        ["Нийлүүлэгч", receipt.supplier?.name ?? "Тодорхойгүй"],
        ...(receipt.cargoCostMnt > 0 ? [["Карго зардал", formatMnt(receipt.cargoCostMnt)]] : []),
        ...(receipt.note ? [["Тайлбар", receipt.note]] : []),
        ...(!receipt.stockApplied ? [["Үлдэгдэл", "Энэ салбар Dayansoft дээр тул үлдэгдэлд нөлөөлөөгүй"]] : []),
      ]}
      lines={receipt.lines}
      cards={cards}
      columns={[
        { key: "qty", label: "Тоо", render: (l) => l.qty },
        { key: "unitCost", label: "Нэгж өртөг", render: (l) => formatMnt(l.unitCost) },
        ...(hasCargo
          ? [
              { key: "cargo", label: "Карго", render: (l) => (Number(l.cargoUnitCost) > 0 ? formatMntCents(l.cargoUnitCost) : "—") },
              { key: "landed", label: "Бүрэн өртөг", render: (l) => formatMntCents(landedOf(l)) },
            ]
          : []),
        { key: "sum", label: "Дүн", render: (l) => money(sumOf(l)) },
      ]}
      footer={{ qty: units, sum: money(total) }}
      onClose={onClose}
    />
  );
}
