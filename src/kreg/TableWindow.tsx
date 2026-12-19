// The planner with the open document under it: what is saved where, and one undo step for "Put it in the model". Loaded with the
// dialog, so the app's start carries none of it.
import { IN, type Design } from "./bench";
import { madeNodes, readPlaced, tableOps, type PlacedNode } from "./model";
import type { Review } from "./review";
import { TableDialog, type ProjectSheets } from "./TableDialog";
import { AppStore, type DocStore } from "../plugins/store";

/** Where the design is kept: in the document once it is in the model, and the last one planned on this computer. */
export const STORE = "com.sawpeoko.kreg-table";

export interface TableHost {
  doc: () => DocStore | undefined;
  /** The document has something to save that no model step shows. */
  touched: () => void;
  nodes: () => PlacedNode[];
  materials: () => string[];
  /** The model's right-hand edge, metres; null when it is empty. */
  right: () => number | null;
  /** One undo step. Rejects with the kernel's reason when it is refused. */
  batch: (name: string, ops: unknown[], said: string) => Promise<unknown[]>;
  /** Project setup's sheets, metres. */
  sheets: () => { thickness: { carcass: number | null; box: number | null; back: number | null }; carcassName: string };
}

export function TableWindow({ host, onClose }: { host: TableHost; onClose: () => void }) {
  const app = new AppStore(STORE), own = host.doc()?.get(STORE, "design") ?? null, { thickness: t, carcassName } = host.sheets();
  const sheets: ProjectSheets = {};
  for (const [k, v] of [["box", t.carcass], ["drawer", t.box], ["thin", t.back]] as const) if (v) sheets[k] = Math.round((v / IN) * 1000) / 1000;
  const save = (d: Design) => {
    try {
      app.set("design", d);
    } catch {
      /* storage blocked: the document's copy is the one that counts */
    }
    const doc = host.doc();
    if (!doc?.get(STORE, "design")) return;
    doc.set(STORE, "design", d);
    host.touched();
  };
  const put = async (d: Design, r: Review, wish: Design): Promise<string | null> => {
    const doc = host.doc();
    if (!doc) return "Wait for the model to load.";
    const was = readPlaced(doc.get(STORE, "placed")), right = host.right(), at: [number, number] = was?.at ?? [right === null ? 0 : Math.ceil(right / IN + 24), 0];
    const { ops, made } = tableOps(d, r, was, host.nodes(), at, host.materials()), n = Object.keys(r.cabs).length;
    const out = await host.batch("Kreg table", ops, `The Kreg table is in the model${n ? `: ${n} ${n === 1 ? "cabinet" : "cabinets"} in the cut list` : ""}. The bench and machine are drawn only. Ctrl+Z undoes it in one step.`);
    doc.set(STORE, "placed", { nodes: madeNodes(out, made), at });
    doc.set(STORE, "design", wish);
    host.touched();
    onClose();
    return null;
  };
  return <TableDialog saved={own ?? app.get("design")} sheets={sheets} stock={carcassName.trim()} onSave={save} onPut={put} onClose={onClose} />;
}
