import { diagonal, shopLength } from "./ladderMarks";
import { layoutOf } from "./ladderLayout";
import { expect, it } from "vitest";
import { applyPreset, defaults, plan } from "../../plugins/cabinet-generator/cabinet.js";
import { IDENTITY, translation } from "../../plugins/cabinet-generator/row.js";
import { readPdf } from "../cutlist/pdf";
import type { V3 } from "../kernel/types";
import type { ReviewInput } from "../review/packet";
import { checkBores } from "./bores";
import { ladderPdf } from "./ladderPdf";
import { crosscuts, laddersOf, sawKerf } from "./ladders";
import { alignedMounts, atPlan, pullFit } from "./review";

/** A small ladder base. `moved`: the whole frame was moved by this with the Move tool after it was made. */
function frame(moved: V3 = [0, 0, 0]) {
  const parts: [string, V3, V3][] = [
    ["Front rail A", [0, 0, 0], [0.5, 0.04, 0.09]],
    ["Back rail A", [0, 0.36, 0], [0.5, 0.04, 0.09]],
    ["Sleeper A1", [0, 0.04, 0], [0.04, 0.32, 0.09]],
    ["Sleeper A2", [0.46, 0.04, 0], [0.04, 0.32, 0.09]],
  ];
  // A node's transform takes its definition to the model, not to its parent: a moved frame's members hold the move too.
  const nodes = parts.map(([label, at], id) => ({ id, label, parent: 8, xform: translation(at.map((v, k) => v + moved[k]) as V3), definition: id }));
  const definitions = parts.map(([name, , max], id) => ({ id, name, min: [0, 0, 0], max }));
  const placements = parts.map((_, node) => {
    const dx = node < 2 ? 0.5 : 0.32;
    return { tag: "part" + node, item: { node }, x: node * 0.51, y: 0, dx, dy: 0.09, size: [0.04, 0.09, dx] };
  });
  const stock = { kind: "board", width: 0.09, length: 2, thickness: 0.04, trim: 0.01, index: 1, placements, stock: "Pine" };
  const input = {
    nodes: [...nodes, { id: 8, label: "Base frame 8", parent: null, xform: translation(moved) }],
    definitions,
    nesting: { pieces: [stock] },
  } as unknown as ReviewInput;
  const sizes = {
    stock: "lumber",
    joints: "butt",
    thickness: 0.04,
    height: 0.09,
    spacing: 0.46,
    maxLength: 2,
    skin: "none",
    setback: 0,
    backInset: 0,
    ends: "none",
  };
  /** The six faces of each member where it stands, as the kernel measures a plain block. */
  const measured = () => {
    const solids = new Map(
      parts.map(([, at, size], id) => {
        const lo = at.map((v, k) => v + moved[k]) as V3;
        const faces = [0, 1, 2].flatMap((k) => {
          const area = size[(k + 1) % 3] * size[(k + 2) % 3];
          const hi = lo.map((v, j) => (j === k ? v + size[k] : v)) as V3;
          const n = (sign: number) => [0, 1, 2].map((j) => (j === k ? sign : 0)) as V3;
          return [
            { origin: lo, normal: n(-1), area },
            { origin: hi, normal: n(1), area },
          ];
        });
        return [id, faces] as const;
      }),
    );
    return { solids, features: new Map(), axes: new Map(parts.map((_, id) => ["part" + id, true])) } as unknown as Parameters<typeof laddersOf>[3];
  };
  return {
    nodes,
    stock,
    sizes,
    measured,
    read: (measure?: Parameters<typeof laddersOf>[3]) => laddersOf(input, { n8: { sizes, frame: IDENTITY, p: 0, n: 4 } }, undefined, measure),
  };
}
it("prints the actual board in cut order and a matching top view, reserving both trims and every cut", () => {
  const l = frame().read();
  expect(l.errors).toEqual([]);
  const [s] = crosscuts(l, 0.003);
  expect(s.left).toBeCloseTo((2000 - 20 - 2 * 500 - 2 * 320 - 4 * 3) / 1000, 9);
  expect(s.parts[1].start).toBeCloseTo(0.513, 9);
  const pdf = readPdf(ladderPdf(l, 0.003, "Demo"));
  expect(pdf.pages).toBe(2);
  for (const page of pdf.text) {
    expect(page.join(" ").match(/#part\d(?:-S)?/g)?.sort()).toEqual(["#part0", "#part1", "#part2-S", "#part3-S"]);
  }
  expect(pdf.text[1].join(" ")).toContain("~18 1/8 in");
  expect(pdf.text.flat().join(" ")).not.toMatch(/\d+\.\d+ in/);
  expect(pdf.text[1].join(" ")).toContain("25 3/16 in");
  expect(
    readPdf(ladderPdf(l, null, "Demo"))
      .text.flat()
      .join(" "),
  ).toContain("Waste incl. cuts");
  for (const k of [0, -1, NaN, 0.09]) expect(() => crosscuts(l, k)).toThrow();
});
it("refuses open ends, duplicate members, a changed section or the wrong recipe", () => {
  const a = frame();
  a.nodes[2].xform = translation([0, 0.041, 0]);
  expect(() => crosscuts(a.read(), 0.003)).toThrow(/meet/);
  const b = frame();
  b.stock.placements.push(b.stock.placements[0]);
  expect(() => crosscuts(b.read(), 0.003)).toThrow(/one solid/);
  const c = frame();
  c.stock.width = 0.1;
  expect(() => crosscuts(c.read(), 0.003)).toThrow(/rip/);
  const d = frame();
  d.sizes.stock = "plywood";
  expect(() => crosscuts(d.read(), 0.003)).toThrow(/disagrees/);
});
it("checks rear Goldenwarm pilots separately from return clearance", () => {
  const s = {
    ...applyPreset(defaults(false), "drawers", false),
    drawerPull: "goldenwarm" as const,
    drawerTwoAt: 0,
    edgeSetback: 0.008,
    edgeDiameter: 0.004,
    edgeDepth: 0.004,
    hardware: true,
  };
  const p = plan(s, false);
  expect(p.error).toBeNull();
  const face = p.parts.find((p) => p.name === "Drawer front")!;
  const [w, t, h] = face.blank;
  const bores = [-0.064, 0.064].map((dx) => ({ axis: 1, through: false, diameter: 0.004, depth: 0.004, center: [w / 2 + dx, t, h - 0.008] as V3 }));
  expect(checkBores(face, bores, s)).toEqual([]);
  for (const change of [{ through: true }, { depth: 0.003 }, { center: [w / 2 - 0.064, 0, h - 0.008] as V3 }])
    expect(checkBores(face, [{ ...bores[0], ...change }, bores[1]], s).join(" ")).toContain("Goldenwarm");
  expect(checkBores(face, [], s).join(" ")).toContain("Goldenwarm");
  const box = p.parts.find((p) => p.name === "Drawer sub-front")!;
  const top = face.copies[0].at[2] + h;
  box.copies[0].at[2] = top - 0.005 - box.blank[2];
  const note = pullFit([face, box], s)[0].text;
  expect(note).toContain("5 mm");
  expect(note).toContain("8 mm");
  expect(note).toContain("Hold");
  expect(note).toContain("screw heads");
  box.copies[0].at[2] -= 0.004;
  const edge = pullFit([face, box], s)[0].text;
  expect(edge).toContain("Measure");
  expect(edge).not.toContain("centers");
  box.copies[0].at[2] -= 0.02;
  expect(pullFit([face, box], s).some(row => row.name === box.copies[0].name)).toBe(false);
  expect(note).not.toMatch(/clamp/i);
});

it("keeps an unknown kerf visible and rejects impossible entries", () => {
  expect(sawKerf("3,175")).toBeCloseTo(0.003175);
  expect(sawKerf(" ")).toBeNull();
  const l = frame().read();
  for (const k of ["0", "1e-12", "0x03", "3.0008"]) expect(() => crosscuts(l, sawKerf(k))).toThrow();
  const many = { ...l, sticks: Array(5).fill(l.sticks[0]) };
  const pdf = readPdf(ladderPdf(many, null, "Frame"));
  const cuts = pdf.text.map((p) => p.join(" ")).filter((p) => p.includes("Crosscuts"));
  expect(cuts.length).toBeGreaterThan(1);
  for (const page of cuts) expect(page).toContain("PLANNING ONLY");
});
it("keeps close stops distinct and checks the outside diagonal on a sixteenth tape", () => {
  expect(shopLength(0.5517)).toBe("~21 3/4 in");
  expect(shopLength(17.5041667 * 0.0254)).toBe("~17 1/2 in");
  expect(shopLength(53.8375 * 0.0254)).toBe("~53 13/16 in");
  expect(shopLength(0.55245)).toBe("21 3/4 in");
  expect(diagonal(Math.hypot(13.75, 21) * 0.0254)).toBe("~25 1/8 in");
});

it("rejects an unmeasured solid and a replacement sleeper even at the same size", () => {
  const a = frame();
  const m = { solids: new Map(), features: new Map(), axes: new Map() } as unknown as Parameters<typeof laddersOf>[3];
  expect(() => crosscuts(a.read(m), 0.003)).toThrow(/rectangular/);
  a.nodes[2].id = 11;
  a.stock.placements[2].item.node = 11;
  expect(() => crosscuts(a.read(), 0.003)).toThrow(/saved frame/);
});
it("reads a ladder base that was moved with the Move tool as the same ladder", () => {
  const still = frame();
  const moved = frame([1.25, -0.4, 0]);
  // Unmoved and measured: the fixture's blocks agree with the plan.
  expect(still.read(still.measured()).errors).toEqual([]);
  // Moved: nothing to review, and the same boards and cuts.
  const l = moved.read(moved.measured());
  expect(l.errors).toEqual([]);
  // The same but for the last digit of a float: the move is added to each member and taken off again.
  const round = (v: unknown) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === "number" ? Math.round(x * 1e9) / 1e9 : x)));
  expect(round(crosscuts(l, 0.003))).toEqual(round(crosscuts(still.read(still.measured()), 0.003)));
  expect(moved.read().errors).toEqual([]);
});
it("still refuses a sleeper out of place in a ladder base that was moved", () => {
  const a = frame([1.25, -0.4, 0]);
  a.nodes[2].xform = translation([1.25, -0.4 + 0.041, 0]);
  expect(() => crosscuts(a.read(), 0.003)).toThrow(/meet/);
  // And a member whose solid is not where its node says it is: measured where the frame stood before the move.
  const b = frame([1.25, -0.4, 0]);
  expect(() => crosscuts(b.read(frame().measured()), 0.003)).toThrow(/rectangular/);
});

it("checks the actual corner turn and location, including angled backs", () => {
  const turn = [[0,-1,0],[1,0,0],[0,0,1]];
  const frame = { ...translation([.1,.2,.3]), linear: turn };
  expect(atPlan(frame, [.1,.2,.3], turn)).toBe(true);
  expect(atPlan(frame, [.1,.2,.3])).toBe(false);
  expect(atPlan(frame, [.1,.2,.301], turn)).toBe(false);
});

it("matches each through hole once to a measured rear pilot in the mating plane", () => {
  const box = { box: true, name: "sub-front", at: [.02,.0204,.01] as V3, thickness: .01175,
    bores: [.03,.2].map(x => ({ axis: 1, center: [x,0,.07] as V3, through: true, diameter: .00635, depth: .01175 })) };
  const face = { box: false, name: "front", at: [0,0,0] as V3, thickness: .0204,
    bores: [.05,.22].map(x => ({ axis: 1, center: [x,.0204,.08] as V3, through: false, diameter: .003175, depth: .01365 })) };
  expect(alignedMounts(box, face, .01365)).toBe(true);
  expect(alignedMounts(box, face, .005)).toBe(false);
  expect(alignedMounts(box, { ...face, bores: [face.bores[0],face.bores[0]] }, .01365)).toBe(false);
  face.bores[1].center[0] += .001;
  expect(alignedMounts(box, face, .01365)).toBe(false);
});

it("locates a failed joint by node without colouring a sound frame for a bearing check", () => {
  const a = frame();
  const good = a.read();
  good.errors.push("Check cabinet bearing");
  expect(good.faults.size).toBe(0);
  a.nodes[2].xform = translation([0, 0.041, 0]);
  const bad = a.read();
  expect([...bad.faults.keys()]).toEqual([2]);
  expect(bad.faults.get(2)?.join()).toMatch(/meet/);
  expect(() => crosscuts(bad, null)).toThrow(/meet/);
  a.nodes[2].xform = translation([0.44, 0.04, 0]);
  expect([...a.read().faults.keys()].sort()).toEqual([2, 3]);
});

it("places a turned ladder in world space and preserves saw tags, board order and files", () => {
  const a = frame([1, 2, 0]);
  const plan = a.read();
  const original = ladderPdf(plan, null, "Demo");
  const ladder = plan.ladders[0];
  ladder.world = { linear: [[0,-1,0],[1,0,0],[0,0,1]], translation: [1,2,0] };
  const parts = layoutOf(plan);
  expect(parts.map(p => p.mark)).toEqual(["#part1", "#part2-S", "#part3-S", "#part0"]);
  expect(parts.map(p => [p.member.tag, p.cut])).toEqual([["part1",2],["part2",3],["part3",4],["part0",1]]);
  expect(parts[2].center[0]).toBeCloseTo(0.8);
  expect(parts[2].center[1]).toBeCloseTo(2.48);
  expect(parts[2].left).toBeCloseTo(0.46);
  expect(parts[2].axis).toBeCloseTo(0.48);
  expect(ladderPdf(plan, null, "Demo")).toEqual(original);
});
