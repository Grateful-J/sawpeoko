// Part of the lazy Project setup dialog. Keep attention on mismatches in the current layout.
import type { DrawnCheck } from "../cam/project";
import { diffU, exactU, type Units } from "../nesting/format";
import "./ProjectPartsCheck.css";

export function ProjectPartsCheck({ rows, units }: { rows: DrawnCheck[]; units: Units }) {
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const issues = rows.reduce((sum, r) => sum + (r.status === "ok" ? 0 : r.count), 0);
  const sorted = [...rows].sort((a, b) => Number(a.status === "ok") - Number(b.status === "ok"));
  return (
    <section className="part-check" aria-label="Parts in the model">
      <h5>Sheet parts · {total} total · {issues ? `${issues} to review` : "Thicknesses match"}</h5>
      <ul aria-label="Parts by thickness">
        {sorted.map((row) => (
          <li key={JSON.stringify([row.stock, row.drawn, row.status])} data-status={row.status}>
            <div>
              <b>{row.count} {row.count === 1 ? "part" : "parts"} · {exactU(row.drawn, units)}</b>
              <span>{row.stock ?? "No assigned sheet"}</span>
            </div>
            {row.status === "off" && row.sheet !== null && <p>
              Sheet measures {exactU(row.sheet, units)}, {diffU(row.sheet - row.drawn, units)} {row.sheet > row.drawn ? "thicker" : "thinner"}. Check Materials and rebuild affected cabinets before cutting.
            </p>}
            {row.status === "none" && <p>Check the measurement for this sheet under Stock.</p>}
            {row.status === "unplaced" && <p>Unplaced in the current layout. Review these parts in Nesting.</p>}
            <small>{row.parts.slice(0, 6).join(", ")}{row.parts.length > 6 && ` and ${row.parts.length - 6} more names`}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}
