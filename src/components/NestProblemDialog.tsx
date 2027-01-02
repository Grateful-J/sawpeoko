// Asked before a nesting is saved for cutting when it has gone wrong (parts on no stock,
// glued up, off the sheet their material names, drawn at a thickness their sheet is not, with
// cuts that would be left out of the file, or on a sheet that is not the router's): what, part
// by part, and whether to save anyway. Esc is Cancel. Parts too close for the bit, no profile
// bit, a thickness that is not the drawing's, a thickness not yet measured and a file that fails
// its last check are blocking: no "Save anyway", only their fix, a way to change it, and Cancel.
import { isBlocking, type NestProblem } from "../nesting/cnc";
import { sameProblem, sheetsOf } from "../nesting/sameProblem";
import { MARGIN_NAME, MARGIN_TEXT } from "../nesting/sheetGate";

export interface NestProblemRequest {
  /** What is about to be saved ("the CNC files"). */
  what: string;
  problems: NestProblem[];
  onSave: () => void;
  onStock: () => void;
  onCnc?: () => void;
  /** One-click fixes, offered first (space the parts for the router, use a bit). */
  fixes?: { label: string; title?: string; run: () => void }[];
}

/** The heading: what is wrong, in a few words. */
function heading(problems: NestProblem[]): string {
  const kinds = new Set(problems.map((p) => p.kind));
  if (kinds.has("assembly")) return "Resolve cabinet assembly before cutting";
  if (kinds.has("measure")) return "Measured with calipers?";
  if (kinds.has("nobit")) return "No outline bit chosen";
  if (kinds.has("spacing")) return problems.every((p) => p.kind !== "spacing" || p.text === MARGIN_TEXT) ? "No sheet margin" : problems.every((p) => p.kind !== "spacing" || p.name === MARGIN_NAME) ? "Sheet margin too small" : "Parts too close for the bit";
  if (kinds.has("sheetcheck")) return "A file failed its check";
  if ([...kinds].every((k) => k === "toolfit")) return "Check your bits";
  if ([...kinds].every((k) => k === "thickness")) return "Sheet thickness doesn't match the drawing";
  if ([...kinds].every((k) => PER_PART.includes(k))) return `Fix ${problems.length} part${problems.length === 1 ? "" : "s"} before you cut`;
  return "Fix these before you cut";
}

/** Problems that are one part each: a heading can count them. The others (a thickness, cuts
 * left out, a sheet of another size) each name several parts, or a sheet. */
const PER_PART: NestProblem["kind"][] = ["unplaced", "glued", "material"];

/** How many parts a line names before "and 12 more"; all of them are in its tooltip. */
const NAMED = 6;

export function NestProblemDialog({ req, onClose }: { req: NestProblemRequest; onClose: () => void }) {
  const fixes = req.fixes ?? [];
  const kinds = new Set(req.problems.map((p) => p.kind));
  const blocking = isBlocking(req.problems);
  const needBit = kinds.has("nobit");
  const setup = !!req.onCnc && !needBit && (kinds.has("toolfit") || kinds.has("sheetcheck"));
  const stock = [...kinds].some((k) => !["assembly", "spacing", "cuts", "toolfit", "nobit", "sheetcheck"].includes(k));
  const lead = setup && blocking && !fixes.length && !stock;
  return (
    <section
      className="name-dialog nest-problem-dialog"
      role="dialog"
      aria-label="The nesting has problems"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") onClose();
      }}
    >
      <header>
        <b>{heading(req.problems)}</b>
      </header>
      <ul className="nest-problems">
        {sameProblem(req.problems).map((g, i) => {
          const sheets = sheetsOf(g.items);
          const more = sheets ? 0 : Math.max(0, g.items.length - NAMED);
          return (
            <li key={i} title={more ? g.items.map((p) => `${p.tag} ${p.name}`.trim()).join(", ") : undefined}>
              {sheets ? <b>{sheets}</b> : g.items.slice(0, NAMED).map((p, k) => (
                <span key={k}>
                  {k ? ", " : null}
                  {p.tag ? <span className="tag">{p.tag}</span> : null} <b>{p.name}</b>
                </span>
              ))}
              {more ? ` and ${more} more` : null}: {g.text}
              {g.detail ? <div className="detail">{g.detail}</div> : null}
            </li>
          );
        })}
      </ul>
      {req.problems.some((p) => p.kind === "toolfit") ? <p className="note">Simulate every toolpath in CAM before cutting. Carbide Create can drill matching holes straight down. Check that the bit can plunge. Pockets need a smaller bit.</p> : null}
      <div className="btnrow">
        {req.onCnc && needBit ? (
          <button type="button" className="btn primary" autoFocus onClick={() => { onClose(); req.onCnc?.(); }}>
            CNC setup…
          </button>
        ) : null}
        {setup ? <button type="button" className={lead ? "btn primary" : "btn"} autoFocus={lead} onClick={() => { onClose(); req.onCnc?.(); }}>CNC setup…</button> : null}
        {fixes.map((f, i) => (
          <button
            key={f.label}
            type="button"
            className={i === 0 && !needBit ? "btn primary" : "btn"}
            autoFocus={i === 0 && !needBit}
            title={f.title}
            onClick={() => {
              onClose();
              f.run();
            }}
          >
            {f.label}
          </button>
        ))}
        {stock ? (
          <button
            type="button"
            className={fixes.length ? "btn" : "btn primary"}
            autoFocus={!fixes.length}
            onClick={() => {
              onClose();
              req.onStock();
            }}
          >
            Stock…
          </button>
        ) : null}
        {blocking ? null : (
          <button
            type="button"
            className="btn"
            onClick={() => {
              onClose();
              req.onSave();
            }}
          >
            Save {req.what} anyway
          </button>
        )}
        {/* Some control always has the focus: Esc is heard only from inside. */}
        <button type="button" className="btn" autoFocus={!(needBit && req.onCnc) && !(fixes.length && !needBit) && !(stock && !fixes.length) && !lead} onClick={onClose}>
          Cancel
        </button>
      </div>
    </section>
  );
}
