// Test helper (needs `npm run wasm`): a scrap corner for the open square a top leaves at the front of
// a blind dado. Two short sides and a top between them. The left corner is cut as the planner cuts it
// today. The right corner is the proposal: an ear at the blind end of the side's groove, and a dog bone
// in the top's notch, so the top comes up to the groove's stop. Nested on one piece of scrap with the
// shop's bits for the spindle and tabs, and written by the app's own writer. Not imported by the app:
// no cabinet is cut this way.
import { defaults, importOp, materialsFor, normalize, plan, type Part } from "../../plugins/cabinet-generator/cabinet.js";
import { partMesh, type Mesh, type Prism, type V3 } from "../../plugins/cabinet-generator/mesh.js";
import { IDENTITY } from "../../plugins/cabinet-generator/row.js";
import { PROJECT_BITS, applyToShop, defaultBits, defaultSetup } from "../cam/project";
import { profileBit } from "../cam/shop";
import { defaultShop } from "../cam/store";
import type { Placement, StockPiece } from "../kernel/types";
import { sheetC2d, type SheetC2d } from "../nesting/c2dJob";
import { partsNest } from "../nesting/cabinetNest.testkit";
import { nestingDxf } from "../nesting/dxf";
import { jobSheets } from "../nesting/jobsheet";
import { lastCheck, leadProblems } from "../nesting/sheetGate";
import { renestPatch } from "../nesting/spacingFix";
import { edgeUses } from "../nesting/tabEdges";
import { cncDxfOptions } from "../nesting/tool-layers";

const IN = 0.0254;
const MM = 0.001;
/** A rail's tongue stops this short of its dado's floor, and a notch runs this far past what it clears (cabinet.js RELIEF, PANEL_GAP). */
const RELIEF = 0.5 * MM;
const PANEL_GAP = IN / 32;
/** An ear and a dog bone are drawn this much bigger in radius than the bit that cuts them, so the bit goes in.
 * A starting value: no maker's or standard's figure was found. */
export const MORE = IN / 64;
/** Straight runs each part of the dog bone is drawn in. */
const RUNS = 8;

export interface CornerSheet {
  /** The file's name, without ".c2d". */
  file: string;
  /** The scrap's thickness the file is for, and the least size it can be, inches. */
  thick: number;
  scrap: [number, number];
  /** What the real scrap may measure, inches (the hardware tests' own ranges for these two sheets). */
  fits: [number, number];
}
/** The two 3/4 in thicknesses the owner typed (0.72 on 2026-12-15, 0.752 before). */
export const CORNERS: CornerSheet[] = [
  { file: "dog bone corner - 3-4 scrap 0.720", thick: 0.72, scrap: [14, 8], fits: [0.7, 0.731] },
  { file: "dog bone corner - 3-4 scrap 0.752", thick: 0.752, scrap: [14, 8], fits: [0.732, 0.762] },
];

/** The parts' sizes, inches: front to back, the sides' height, and the opening between the sides. */
export const SIZE = { deep: 6, tall: 3.5, between: 4 };

/** A flat part of thickness `t` with the outline `loop` (counter-clockwise from above), as a mesh. */
function slab(name: string, loop: [number, number][], t: number): Mesh {
  const n = loop.length;
  const positions: V3[] = [...loop.map(([x, y]): V3 => [x, y, 0]), ...loop.map(([x, y]): V3 => [x, y, t])];
  const faces: number[][][] = [[loop.map((_, i) => n + i)], [loop.map((_, i) => n - 1 - i)]];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    faces.push([[i, j, n + j, n + i]]);
  }
  return { name, positions, faces, merge_coplanar: false };
}

/**
 * The three parts, in place as a box: the left side and the top's left corner as cut today, the right
 * side and the top's right corner the proposal. `outline` is the diameter of the bit that cuts the
 * outlines, metres: the dog bone is sized for it. The groove's ear is sized for the cabinet's Bit.
 * `proposal` false: both corners as cut today, to time what the ear and the dog bone add.
 */
export function cornerParts(thick: number, outline: number, proposal = true): Part[] {
  const s = defaults(false);
  const made = plan(normalize({ ...s } as Record<string, unknown>, false), false);
  const material = made.parts.find((p) => p.name === "Left side")!.material;
  const t = thick * IN;
  const [D, H, W] = [SIZE.deep * IN, SIZE.tall * IN, SIZE.between * IN];
  const [d, stop, fit] = [s.dadoDepth, s.dadoStop, s.fit];
  const tongue = d - RELIEF;
  const low = H - t - fit / 2;
  // The groove for a top level with the side's end, as cabinet.js sidePrisms cuts it.
  const groove = (x0: number, x1: number): Prism => ({ min: [x0, stop, low], max: [x1, D, H + fit / 2] });
  // The ear: from the groove's stop toward the front, along the groove's lower wall, as deep as the groove.
  const ear: Prism = { min: [0, stop - (s.bit / 2 + MORE), low], max: [d, stop, low + s.bit + 2 * MORE] };
  const side = (name: string, prisms: Prism[], x: number): Part => ({ name, material, blank: [t, D, H], copies: [{ at: [x, 0, 0], name }], mesh: partMesh(name, [t, D, H], prisms), grain: "none" });

  // The top, seen from above: x across, y from the front.
  const L = W + 2 * tongue;
  const now = stop + s.bit + PANEL_GAP;
  const closed = stop + PANEL_GAP;
  // The dog bone: a circle through the notch's inside corner, its middle in the notch on the corner's diagonal.
  const r = outline / 2 + MORE;
  const k = r * Math.SQRT1_2;
  const [cx, cy] = [L - tongue + k, closed - k];
  const at = (deg: number): [number, number] => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  // It leaves the tongue through its end (the 8 mm bit is wider than the tongue is long): where, as an angle.
  const out = (Math.asin(Math.min(1, (tongue - k) / r)) * 180) / Math.PI;
  const end = tongue - k < r ? 90 - out : 45;
  const arc = (from: number, to: number) => Array.from({ length: RUNS - 1 }, (_, i) => at(from + ((to - from) * (i + 1)) / RUNS));
  const plain: [number, number][] = [[tongue, 0], [L - tongue, 0], [L - tongue, now], [L, now], [L, D], [0, D], [0, now], [tongue, now]];
  const loop: [number, number][] = !proposal ? plain : [
    [tongue, 0],
    [L - tongue, 0],
    [L - tongue, closed - 2 * k],
    ...arc(225, 135),
    [L - tongue, closed],
    ...arc(135, end),
    tongue - k < r ? [L, cy + Math.sqrt(r * r - (tongue - k) ** 2)] : [L - tongue + 2 * k, closed],
    ...(tongue - k < r ? [] : [[L, closed] as [number, number]]),
    [L, D],
    [0, D],
    [0, now],
    [tongue, now],
  ];
  const top: Part = { name: "Top", material, blank: [L, D, t], copies: [{ at: [t - tongue, 0, H - t], name: "Top" }], mesh: slab("Top", loop, t), grain: "none" };
  return [side("Left side", [groove(t - d, t)], 0), side("Right side", proposal ? [groove(0, d), ear] : [groove(0, d)], t + W), top];
}

/** The scrap's Carbide Create file, as the app would save it. */
export async function cornerFile(sheet: CornerSheet, proposal = true): Promise<{ piece: StockPiece; made: SheetC2d; outline: number }> {
  const shop = applyToShop(defaultShop(), { ...defaultSetup(), head: "spindle", spindleRpm: 18000, ...defaultBits("spindle"), owned: PROJECT_BITS.map((b) => b.id) });
  const stock = `Scrap ${sheet.thick}`;
  const bit = profileBit(shop)!;
  const [width, length] = sheet.scrap;
  const parts = cornerParts(sheet.thick, bit.diameter!, proposal);
  const { all, n, measured } = await partsNest(sheet.file, importOp(parts, [0, 0, 0], "Dog bone corner", "Dog bone corner", materialsFor("", "")), false, { ...renestPatch(bit.diameter!, false, 0), mix: true }, {
    name: stock, kind: "sheet", width: width * IN, length: length * IN, thickness: sheet.thick * IN, nominal: null, grain: "none",
  });
  if (n.pieces.length !== 1) throw new Error(`${sheet.file}: ${n.pieces.length} pieces of scrap, not 1: ${JSON.stringify(n.pieces.map((p) => [p.stock, p.thickness, p.width, p.length, p.placements.map((q) => [q.name, q.dx, q.dy])]))}`);
  const piece = n.pieces[0];
  const [job] = jobSheets(all, measured, shop, "sixteenth", "Dog bone corner", () => null);
  const dxf = nestingDxf(n, "lwpolyline", measured.features, { piece: 0, overcut: true, ...cncDxfOptions(job) });
  const stops = [...leadProblems(all, "sixteenth", bit), ...lastCheck(n, [{ index: 0, text: dxf }], bit)];
  if (stops.length) throw new Error(`${sheet.file}: ${JSON.stringify(stops)}`);
  const edges = (q: Placement) => edgeUses(q.name, measured.axes?.get(q.tag), IDENTITY);
  const r = sheetC2d({ n, index: 0, sheet: job, dxf, shop, edges, options: { hold: "tabs", through: 0.5, chips: true } });
  if (!r.ok) throw new Error(`${sheet.file}: ${r.why.join(" | ")}`);
  return { piece, made: r.sheet, outline: bit.diameter! };
}
