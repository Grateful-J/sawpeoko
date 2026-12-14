// The laminate's cut plan (docs/LAMINATE.md): every sheet with its pieces, each numbered in the list under it, and a PDF of the same
// for the bench. Loaded when it is first opened.
import { useMemo } from "react";
import type { CutList, Item } from "../kernel/types";
import { laminateLayouts, tooBigText, type LaminateLayout, type LaminateStock } from "../cutlist/laminate";
import { laminatePdf, PLAN_NOTE, planFill, planRows, planTitle } from "../cutlist/laminatePlan";
import { fitSize } from "../nesting/diagram";
import { lenU, type Units } from "../nesting/format";
import { FoldedNote } from "./FoldedNote";
import "./LaminatePlanDialog.css";

export interface LaminatePlanDialogProps {
  list: CutList | null;
  stock: LaminateStock | null;
  countLeftOut: boolean;
  /** The cabinet a part is in, for the list of what each piece goes on. */
  ownerOf: (item: Item) => string | null;
  title: string;
  units: Units;
  metric: boolean;
  /** Why the plan cannot be saved now, or null. */
  blocked: string | null;
  onSave: (pdf: Uint8Array) => void;
  onClose: () => void;
}

/** One sheet, its length left to right, in millimetres. */
function SheetDrawing({ l, sheet, index, units }: { l: LaminateLayout; sheet: LaminateLayout["sheets"][number]; index: number; units: Units }) {
  const mm = (m: number) => m * 1000;
  const label = `Sheet ${index + 1} of ${l.sheets.length}`;
  return (
    <figure className="lam-sheet">
      <figcaption>{label}</figcaption>
      <svg className="nest-diagram" viewBox={`0 0 ${mm(l.stock.length)} ${mm(l.stock.width)}`} role="img" aria-label={`${label}: ${sheet.length} pieces`}>
        <rect className="stock" x={0} y={0} width={mm(l.stock.length)} height={mm(l.stock.width)} />
        {sheet.map((p, i) => {
          const no = String(p.need + 1);
          return (
            <g key={i} className="part">
              <title>{`${no}: ${l.needs[p.need].what}, cut ${lenU(p.w, units)} x ${lenU(p.h, units)}`}</title>
              <rect x={mm(p.x)} y={mm(p.y)} width={mm(p.w)} height={mm(p.h)} />
              <text x={mm(p.x + p.w / 2)} y={mm(p.y + p.h / 2)} fontSize={fitSize(mm(p.w), mm(p.h), no.length, 80)}>
                {no}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function LaminatePlanDialog(p: LaminatePlanDialogProps) {
  const { list, stock, countLeftOut, ownerOf, units } = p;
  const layouts = useMemo(() => (stock ? laminateLayouts(list, stock, countLeftOut, ownerOf) : []), [list, stock, countLeftOut, ownerOf]);
  const say = (m: number) => lenU(m, units);
  return (
    <section
      className="name-dialog stock-dialog cam-dialog lam-dialog"
      role="dialog"
      aria-label="Laminate cut plan"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") p.onClose();
      }}
    >
      <header>
        <b>Laminate cut plan</b>
      </header>
      <div className="cam-panel">
        {layouts.length ? <FoldedNote text={PLAN_NOTE} /> : <p className="note">No part takes laminate from sheets.</p>}
        {layouts.map((l) => {
          const big = tooBigText(l, say);
          return (
            <section key={`${l.name}|${l.thickness}`} aria-label={l.name}>
              <h5>{planTitle(l, p.metric)}</h5>
              {l.error ? (
                <p className="note err" role="alert">
                  {l.error}
                </p>
              ) : null}
              {big ? (
                <p className="note err" role="alert">
                  {big}
                </p>
              ) : null}
              <p className="note">{planFill(l)}</p>
              {l.sheets.map((sheet, i) => (
                <SheetDrawing key={i} l={l} sheet={sheet} index={i} units={units} />
              ))}
              <table>
                <thead>
                  <tr>
                    <th className="n">No.</th>
                    <th>Covers</th>
                    <th>Cut at</th>
                    <th>Finished</th>
                    <th className="n">Pieces</th>
                    <th>On</th>
                  </tr>
                </thead>
                <tbody>
                  {planRows(l, units).map((r) => (
                    <tr key={r.no} className={r.tooBig ? "err" : undefined}>
                      <td className="n">{r.no}</td>
                      <td>{r.what}</td>
                      <td>{r.tooBig ? "too big" : r.cut}</td>
                      <td>{r.finished}</td>
                      <td className="n">{r.qty}</td>
                      <td>{r.on}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })}
      </div>
      <div className="btnrow">
        <button type="button" className="btn" onClick={p.onClose} autoFocus>
          Close
        </button>
        <button type="button" className="btn primary" disabled={!layouts.length || !!p.blocked} title={p.blocked ?? "The pieces and every sheet, for the bench"} onClick={() => p.onSave(laminatePdf(layouts, p.title, units, p.metric))}>
          Save as PDF
        </button>
      </div>
    </section>
  );
}
