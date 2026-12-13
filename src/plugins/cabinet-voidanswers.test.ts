// The Cabinet generator's answers about void fillers ("void-offers", "make-void", "voids"), from the plugin's real entry against a
// stand-in host whose model holds what its batches make: one batch a press, the old one taken out when a filler is made again, kept
// under a key of its own, and nothing kept or changed for a document without one. The planning is tested in cabinet-void.test.ts.
import { beforeAll, describe, expect, it, vi } from "vitest";
import { askOf, alcove, bay } from "./void.testkit";

interface FakeNode { id: number; kind: string; name: string | null; label: string; parent: number | null; definition: number | null; transform: unknown; visible: boolean }
const host = {
  answers: {} as Record<string, (data: unknown, from: object) => Promise<unknown>>,
  batches: [] as string[],
  nodes: [] as FakeNode[],
  next: 10,
  docStore: new Map<string, unknown>(),
  full: 0,
  notes: [] as string[],
};

vi.mock("sawhorse", () => {
  const any = (): unknown => new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : any()), apply: () => any() });
  const IDENTITY = { linear: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], translation: [0, 0, 0] };
  const size = () => [...host.docStore.values()].reduce((n: number, v) => n + JSON.stringify(v).length, 0);
  const storage = {
    app: { get: async () => undefined, set: async () => {} },
    document: {
      get: async (k: string) => { const v = host.docStore.get(k); return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); },
      set: async (k: string, v: unknown) => {
        const was = host.docStore.get(k);
        host.docStore.set(k, v);
        if (host.full && size() > host.full) { if (was === undefined) host.docStore.delete(k); else host.docStore.set(k, was); throw new RangeError("the plugin's document store would be over 64 KB"); }
      },
    },
  };
  const known: Record<string, unknown> = {
    nodes: async () => host.nodes,
    selection: async () => [],
    select: async () => {},
    document: async () => ({ context: null }),
    solids: async () => [],
    bounds: async () => null,
    materials: async () => [],
    batch: (title: string) => {
      const gone: number[] = [];
      let name = "";
      let copies = 0;
      const builder: unknown = new Proxy(function () {}, {
        get: (_t, k) => {
          if (k === "then") return undefined;
          if (k === "op") return (o: { op: string; nodes?: unknown[] }) => { if (o.op === "import") copies = o.nodes!.length; return builder; };
          if (k === "rename") return (_r: unknown, n: string) => { name = n; };
          if (k === "delete") return (r: { node: number }) => void gone.push(r.node);
          if (k === "commit") return async () => {
            host.batches.push(title);
            const id = host.next++;
            host.nodes.push({ id, kind: "instance", name, label: name, parent: null, definition: id, transform: IDENTITY, visible: true });
            for (let i = 0; i < copies; i++) host.nodes.push({ id: host.next++, kind: "instance", name: "part", label: "part", parent: id, definition: 1, transform: IDENTITY, visible: true });
            host.nodes = host.nodes.filter((n) => !gone.includes(n.id) && !gone.includes(n.parent ?? -1));
            return { value: () => id };
          };
          return builder;
        },
        apply: () => builder,
      });
      return builder;
    },
  };
  const model = new Proxy(known, { get: (t, k) => (typeof k === "string" && k in t ? t[k] : any()) });
  const ui = new Proxy({} as Record<string, unknown>, { get: (_t, k) => (k === "notify" ? async (t: string) => void host.notes.push(t) : () => Promise.resolve({ id: "x", setBody: async () => {}, update: async () => {} })) });
  return { plugin: { answer: async (id: string, fn: never) => void (host.answers[id] = fn) }, events: { on: () => {} }, model, storage, ui, units: { system: () => "frac-in", format: (m: number) => `${(m / 0.0254).toFixed(3)} in`, short: () => "in" } };
});

const from = { id: "com.sawhorse3d.room-layout", name: "Room layout" };
const ask = (id: string, data: unknown = null) => host.answers[id](data, from);
const tops = () => host.nodes.filter((n) => n.parent === null).map((n) => [n.id, n.name]);
type Listed = { id: number; name: string; by: string; outline: [number, number][]; width: number; height: number; proud: number }[];

describe("void fillers, asked for by the Room layout", () => {
  beforeAll(async () => {
    // @ts-expect-error the plugin entry has no declaration file (it is a script, not a module others import)
    await import("../../plugins/cabinet-generator/main.js");
    await new Promise((r) => setTimeout(r, 300));
  });

  it("offers change nothing, and a document without one says none and keeps no key for them", async () => {
    expect(await ask("void-offers", { spaces: [askOf(alcove)] })).toMatchObject([{ info: { doors: 2 } }]);
    expect(await ask("voids")).toEqual([]);
    expect(host.batches).toEqual([]);
    expect(host.docStore.has("voids")).toBe(false);
  });

  it("one press, one batch; kept under its own key, and no cabinet of the panel's", async () => {
    const made = (await ask("make-void", { ...askOf(alcove), by: "line:cab:7" })) as { id: number; name: string };
    expect(made).toMatchObject({ id: 10, name: "Void filler 1" });
    expect(host.batches).toEqual(["Make Void filler 1"]);
    expect(Object.keys(host.docStore.get("voids") as object)).toEqual(["n10"]);
    expect(Object.keys((host.docStore.get("cabinets") as object) ?? {})).toEqual([]);
    const [v] = (await ask("voids")) as Listed;
    expect(v).toMatchObject({ id: 10, name: "Void filler 1", by: "line:cab:7" });
    expect(v.outline[2][0] / 0.0254).toBeCloseTo(30, 4);
    // For its countertop: its top off the floor (no project here: 34 1/2 in, its 4 in kick in it), and its doors' thickness.
    expect(v.height / 0.0254).toBeCloseTo(34.5, 4);
    expect(v.proud / 0.0254).toBeCloseTo(23 / 32, 4);
  });

  it("a second in the same space is refused; made again it keeps its name and the old one goes, in one batch", async () => {
    await expect(ask("make-void", askOf(alcove))).rejects.toThrow("Void filler 1 is already in this space. Select it to change it.");
    host.batches = [];
    const again = (await ask("make-void", { ...askOf(bay), replace: 10 })) as { id: number; name: string };
    expect(again.name).toBe("Void filler 1");
    expect(host.batches).toEqual(["Refit Void filler 1"]);
    expect(tops()).toEqual([[again.id, "Void filler 1"]]);
    expect(((await ask("voids")) as Listed).map((v) => v.id)).toEqual([again.id]);
    await expect(ask("make-void", { ...askOf(bay), replace: 10 })).rejects.toThrow("no longer in the model");
    expect(host.batches).toHaveLength(1);
  });

  it("one moved by hand is listed where it stands now", async () => {
    const node = host.nodes.find((n) => n.name === "Void filler 1")!;
    const [was] = (await ask("voids")) as Listed;
    const kept = node.transform;
    // A quarter turn, then 2 m along x.
    node.transform = { linear: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], translation: [2, 0, 0] };
    const [now] = (await ask("voids")) as Listed;
    now.outline.forEach(([x, y], i) => {
      expect(x).toBeCloseTo(2 - was.outline[i][1], 9);
      expect(y).toBeCloseTo(was.outline[i][0], 9);
    });
    node.transform = kept;
  });

  it("a full store gives up the cabinets' undone states, not the filler and not a cabinet", async () => {
    const far = { ...askOf(alcove), front: { at: [5, 0], dir: [1, 0], width: alcove.width * 0.0254 }, outline: alcove.outline.map(([x, y]) => [5 + x * 0.0254, y * 0.0254]) };
    const live = host.nodes[0].id;
    host.docStore.set("cabinets", { n900: { d: { note: "x".repeat(50_000) } }, [`n${live}`]: { d: { note: "kept" } } });
    host.full = [...host.docStore.values()].reduce((n: number, v) => n + JSON.stringify(v).length, 0) + 100;
    host.notes = [];
    const made = (await ask("make-void", far)) as { id: number };
    expect(Object.keys(host.docStore.get("voids") as object)).toContain(`n${made.id}`);
    expect(Object.keys(host.docStore.get("cabinets") as object)).toEqual([`n${live}`]);
    expect(host.notes).toEqual([]);
    host.full = 0;
  });
});
