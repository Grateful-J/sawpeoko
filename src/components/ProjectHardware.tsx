import { useEffect, useMemo, useState } from "react";
import type { CutList, CutOptions } from "../kernel/types";
import { roundingOf, type Units } from "../nesting/format";
import { amountText, boughtText, checkText, haveOf, ORDERED, priceList, shoppingList, withCount, type PricedRow, type ShopPrefs } from "../cutlist/shopping";
import { MAX_PRICE } from "../cutlist/shop-store";
import "./ProjectHardware.css";

export interface Inventory {
  prefs: ShopPrefs;
  save: (prefs: ShopPrefs) => boolean;
  revision: unknown;
}

type Props = Inventory & {
  kernel?: { cutList?(options: CutOptions): Promise<CutList> } | null;
  rounding: Units;
  summary?: boolean;
};

// Never reuse the visible-only or possibly stale list in the Cut list pane.
export default function ProjectHardware({ kernel, revision, rounding, ...shop }: Props) {
  const [list, setList] = useState<CutList | null>();
  const [attempt, retry] = useState(0);
  const r = roundingOf(rounding);
  useEffect(() => {
    let closed = false;
    setList(undefined);
    if (!kernel?.cutList) setList(null);
    else void kernel.cutList({ rounding: r, visible_only: false }).then(
      value => { if (!closed) setList(value.visible_only ? null : value); },
      () => { if (!closed) setList(null); },
    );
    return () => { closed = true; };
  }, [kernel, revision, r, attempt]);

  if (list === undefined) return <p role="status">Counting hardware…</p>;
  if (!list) return <p role="alert">Couldn’t count the full design. <button className="btn" onClick={() => retry(attempt + 1)}>Retry</button></p>;
  return <HardwareList {...shop} list={list} />;
}

function totals(rows: PricedRow[], count: (row: PricedRow) => number) {
  let pieces = 0, pairs = 0;
  for (const row of rows) {
    if (row.unit === "pair") pairs += count(row);
    else pieces += count(row);
  }
  return [pieces && `${pieces} piece${pieces === 1 ? "" : "s"}`, pairs && amountText(pairs, "pair")].filter(Boolean).join(" + ") || "0";
}

function HardwareList({ list, prefs, save, summary }: Omit<Props, "revision" | "rounding" | "kernel"> & { list: CutList }) {
  const [filter, setFilter] = useState("all");
  const [blocked, setBlocked] = useState(false);
  const update = (p: ShopPrefs) => setBlocked(!save(p));
  const shop = useMemo(() => shoppingList(list, null, { countLeftOut: prefs.countLeftOut }), [list, prefs.countLeftOut]);
  const rows = useMemo(() => priceList(shop, prefs).rows.filter(r => r.category === "hardware"), [shop, prefs]);
  const countable = (r: PricedRow) => (r.unit === "each" || r.unit === "pair") && Number.isSafeInteger(r.need) && r.need > 0;
  const valid = rows.filter(countable);
  const checked = (r: PricedRow) => prefs.verified?.[r.key] === (haveOf(r, prefs) ?? 0);
  const shortage = (r: PricedRow) => Math.max(0, r.need - (haveOf(r, prefs) ?? 0));
  const buy = valid.filter(r => r.buyOver.count > 0);
  const review = valid.filter(r => !checked(r));
  const low = valid.filter(r => {
    const spare = (haveOf(r, prefs) ?? 0) - r.need;
    return spare >= 0 && spare < 3;
  });
  if (summary) return <>
    <span>{valid.length ? `Hardware models · ${review.length} unchecked · ${valid.filter(shortage).length} short · ${low.length} with low spares` : "No hardware counted. Check the parts list."}</span>
    {(rows.length !== valid.length || shop.check.length > 0 || (shop.excluded > 0 && !prefs.countLeftOut)) &&
      <span> Review excluded or uncertain counts in Hardware.</span>}
  </>;
  const shown = filter === "buy" ? buy : filter === "check" ? review : filter === "low" ? low : valid;
  return <section className="inventory" aria-label="Hardware inventory">
    {shop.excluded > 0 && !prefs.countLeftOut && <p className="note warn">Hardware on {shop.excluded} excluded cut list rows omitted. Change in Shopping list.</p>}
    {shop.check.map(c => <p className="note warn" key={JSON.stringify(c)}>{checkText(c)}</p>)}
    {rows.filter(r => !countable(r)).map(r => <p key={r.key} className="warn" role="alert">Check the unit and quantity for {r.sku || r.name} before ordering. Excluded from totals.</p>)}
    {!rows.length && <p>No hardware listed. Check that your cabinet parts include hardware.</p>}
    {valid.length > 0 && <>
      <div className="inventory-summary">
        <div><small>Design</small><strong>{totals(valid, r => r.need)}</strong></div>
        <div><small>On hand</small><strong>{totals(valid, r => haveOf(r, prefs) ?? 0)}</strong></div>
        <div><small>Short before spares</small><strong className={valid.some(shortage) ? "warn" : ""}>{totals(valid, shortage)}</strong></div>
        <div><small>Checked</small><strong>{valid.length - review.length} of {valid.length}</strong></div>
      </div>
      <p className="note">Check the model and count against each box. Edits save to Shopping list on this device for all projects.</p>
      <div className="inventory-filter" role="group" aria-label="Show hardware">
        {([["all", "All", valid], ["buy", "To buy", buy], ["check", "Unchecked", review], ["low", "Low spares", low]] as const).map(([id, label, items]) =>
          <button key={id} type="button" className="btn" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label} · {items.length}</button>)}
        <small>{prefs.countLeftOut || !shop.excluded ? "Full design" : "Included rows"} · {prefs.overage.hardware}% extra</small>
      </div>
      {filter === "low" && <p className="note">Zero to two pieces or pairs left after this design. Confirm unchecked models before relying on those counts.</p>}
      {blocked && <p role="alert" className="warn">Storage unavailable. These changes last until the page closes.</p>}
      {!shown.length && <p role="status">{filter === "buy" ? "No purchases suggested for the counted hardware." : filter === "low" ? "No covered items with low spares." : "All listed counts checked."}</p>}
      <ul aria-label="Hardware by model">
        {shown.map(row => <HardwareRow key={row.key} row={row} prefs={prefs} save={update} checked={checked(row)} />)}
      </ul>
      <details className="note"><summary>Why these counts?</summary>
        Hardware comes from the parts, including hidden cabinets.
        {shop.excluded > 0 && prefs.countLeftOut && <> Hardware on {shop.excluded} excluded cut list rows still counts. </>} A kit counts once and runner pairs stay together.
        Low spares means zero to two units left after this design. It does not change the order.
        A blank on-hand count means zero. Verify by description where the design has no model number.
        Change pack sizes and extra percentages in Shopping list. Tools are listed separately there.
      </details>
    </>}
  </section>;
}

function HardwareRow({ row, prefs, checked, save }: {
  row: PricedRow; prefs: ShopPrefs; checked: boolean; save: (p: ShopPrefs) => void;
}) {
  const { key, name, sku, unit, need, buyOver, buy } = row;
  const have = haveOf(row, prefs) ?? 0;
  const short = need - have;
  const id = sku || name;
  const checkKit = !checked && key === "sku|4VLWCSC-1550DM-1|each";
  // Some descriptions (e.g. Goldenwarm) specify the retail pack even without a saved price per pack.
  const pack = row.pack === null && unit === "each" ? Number(/\(([1-9]\d{0,5})-pack\)$/.exec(name)?.[1]) : 0;
  const [text, setText] = useState(String(have));
  const invalid = !/^\d*$/.test(text) || Number(text) > MAX_PRICE;
  const commit = () => {
    if (invalid) return;
    const count = Number(text);
    setText(String(count));
    if (count !== have) save(withCount(prefs, key, count));
  };
  const verify = () => {
    const verified = { ...prefs.verified };
    if (checked) delete verified[key];
    else verified[key] = have;
    save({ ...prefs, verified });
  };
  return <li data-item={key}>
    <div className="inventory-model">
      <b>{sku || "No model number"}</b>
      <div>{name}</div>
      {checkKit && <small>Match the full kit number on the carton or order. A slide stamp alone cannot confirm it.</small>}
      <details><summary>Used on</summary>{row.parts?.map(p => <div key={p.name}>{p.name} · {amountText(p.qty, unit)}</div>)}</details>
    </div>
    <div className="inventory-count"><small>Need</small><b>{amountText(need, unit)}</b></div>
    <div className="inventory-count">
      <label>{unit === "pair" ? "Pairs on hand" : "On hand"}
        <input aria-label={`On hand · ${id}`} inputMode="numeric" value={text} aria-invalid={invalid}
          onChange={e => setText(e.currentTarget.value)} onBlur={commit}
          onKeyDown={e => {
            if (e.key === "Enter" && !invalid) e.currentTarget.blur();
            if (e.key === "Escape") { e.stopPropagation(); setText(String(have)); }
          }} />
      </label>
      {invalid && <small className="warn" role="alert">Enter 0–{MAX_PRICE} in whole units.</small>}
      {!have && ORDERED[key] && <button type="button" className="linkish" onClick={() => {
        setText(String(ORDERED[key]));
        save(withCount(prefs, key, ORDERED[key]));
      }}>Use order ({ORDERED[key]})</button>}
    </div>
    <div className="inventory-result">
      <b className={checkKit || short > -3 ? "warn" : ""}>{checkKit ? "Check kit model" : short > 0 ? `${amountText(short, unit)} short` : short < 0 ? `${amountText(-short, unit)} spare` : "Enough"}</b>
      {!checkKit && buyOver.count > 0 && <div>Buy {boughtText(row, buyOver)}{buyOver.count !== buy.count && " incl. extra"}</div>}
      {!checkKit && pack > 1 && buyOver.count > 0 && <div>{Math.ceil(buyOver.count / pack)} × {pack}-pack</div>}
      <label className="check"><input type="checkbox" aria-label={`Confirm model and count · ${id}`} checked={checked} disabled={invalid} onChange={verify} />Checked</label>
    </div>
  </li>;
}
