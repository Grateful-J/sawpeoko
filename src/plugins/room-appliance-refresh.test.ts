// A pending model refresh can change the space available before an appliance is added.
// Drive the real panel with a controllable host, including a delayed read of the room.
import { afterEach, expect, it, vi } from "vitest";
import { emptyRoom } from "../../plugins/room-layout/room.js";

type Panel = {
  onAction(id: string): Promise<unknown>;
  onChange(id: string, values: Record<string, unknown>): Promise<unknown>;
};
const host = vi.hoisted(() => ({
  panel: null as Panel | null,
  events: new Map<string, () => void>(),
  rooms: new Map<string, unknown>(),
  read: vi.fn(async () => {}),
  batch: vi.fn(() => { throw new Error("An appliance must not be added to the stale run"); }),
  notify: vi.fn(),
}));

vi.mock("sawhorse", () => {
  const any = (): unknown => new Proxy(function () {}, { get: (_t, k) => k === "then" ? undefined : any(), apply: () => any() });
  const open = <T extends object>(base: T) => new Proxy(base, { get: (t, k) => k in t ? Reflect.get(t, k) : any() });
  const ui = open({
    registerPanel: async (cfg: Panel) => {
      host.panel = cfg;
      return { setBody: async () => {} };
    },
    notify: host.notify,
  });
  const model = open({
    nodes: async () => [{ id: 1, kind: "group", parent: null }],
    solids: async () => [], definitions: async () => [], selection: async () => [],
    document: async () => ({ context: null }), batch: host.batch,
  });
  const storage = {
    app: { get: async () => undefined },
    document: { get: async (key: string) => {
      if (key === "rooms") await host.read();
      return host.rooms.get(key);
    } },
  };
  const events = { on: (name: string, callback: () => void) => host.events.set(name, callback) };
  return { plugin: any(), model, events, ui, storage, units: { system: () => "frac-in", short: () => "in", format: String } };
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
  vi.clearAllMocks();
});

it.each(["pending", "running"])("checks the updated run before Add while a room refresh is %s", async (phase) => {
  const room = emptyRoom(false);
  room.walls.pts = [[0, 0], [3, 0], [3, 2], [0, 2]];
  room.walls.closed = true;
  room.runs = [{ id: "A", kind: "base", wall: 0, from: 0, to: 2, depth: 0.6, height: 0.88, bottom: 0 }];
  host.rooms.set("rooms", { g1: room });
  // @ts-expect-error The plugin entry is a script without a declaration file.
  await import("../../plugins/room-layout/main.js");
  const panel = host.panel!;
  await panel.onChange("appKind", { appKind: "dishwasher" });
  vi.useFakeTimers();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  host.read.mockImplementationOnce(() => gate);
  host.events.get("documentChanged")!();
  if (phase === "running") await vi.runOnlyPendingTimersAsync();
  const adding = panel.onAction("appAdd");
  // The edited run is now too short. Using the old two-metre run would start a batch.
  host.rooms.set("rooms", { g1: { ...room, runs: [{ ...room.runs[0], to: 0.4 }] } });
  release();
  await adding;
  expect(host.batch).not.toHaveBeenCalled();
  expect(host.notify).toHaveBeenCalledWith(expect.stringContaining("widest gap"), { kind: "error" });
});
