import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DialogRequest } from "./manager";
import { useDialogs } from "./useDialogs";

const confirm = (title: string): DialogRequest => ({ kind: "confirm", plugin: "Cabinet generator", title, text: "", ok: "Remove" });
const shown = (r: { current: ReturnType<typeof useDialogs> }) => (r.current.dialog?.kind === "plugin" && "title" in r.current.dialog.req ? r.current.dialog.req.title : r.current.dialog?.kind ?? null);
/** Ask, and hold what it is answered with. */
function ask(r: { current: ReturnType<typeof useDialogs> }, req: DialogRequest, signal?: AbortSignal) {
  const got: { answer?: string | boolean | null } = {};
  act(() => void r.current.ask(req, signal).then((v) => (got.answer = v)));
  return got;
}
const settle = () => act(async () => {});

describe("a plugin's question and the document it was asked on", () => {
  it("another document opened: the question shown and the ones behind it go, each answered as cancelled", async () => {
    const { result } = renderHook(() => useDialogs());
    const [a, b] = [ask(result, confirm("Remove 3 cabinets?")), ask(result, { kind: "prompt", plugin: "Room", title: "Name?", label: "", value: "", ok: "OK" })];
    expect(shown(result)).toBe("Remove 3 cabinets?");
    act(() => result.current.documentChanged());
    await settle();
    expect(shown(result)).toBeNull();
    expect([a.answer, b.answer]).toEqual([null, null]);
    // A question asked on the new document is shown as ever.
    const c = ask(result, confirm("New one?"));
    expect(shown(result)).toBe("New one?");
    act(() => {
      const d = result.current.dialog!;
      result.current.closeDialog();
      if (d.kind === "plugin") d.resolve(true);
    });
    await settle();
    expect(c.answer).toBe(true);
  });

  it("an answer given stays given, and a later document changes nothing", async () => {
    const { result } = renderHook(() => useDialogs());
    const a = ask(result, confirm("Remove it?"));
    act(() => {
      const d = result.current.dialog!;
      result.current.closeDialog();
      if (d.kind === "plugin") d.resolve(true);
    });
    act(() => result.current.documentChanged());
    await settle();
    expect(a.answer).toBe(true);
  });

  it("the app's own dialogs and a file on its way to the downloads stay", async () => {
    const { result } = renderHook(() => useDialogs());
    const file = ask(result, { kind: "download", plugin: "Room", name: "plan.dxf", bytes: 10 });
    act(() => result.current.openDialog({ kind: "permissions", name: "Room", version: "1", author: "", description: "", lines: [], resolve: () => {} }));
    act(() => result.current.documentChanged());
    await settle();
    expect(result.current.dialog).toMatchObject({ kind: "plugin", req: { kind: "download" } });
    expect(file).toEqual({});
    act(() => result.current.closeDialog());
    expect(shown(result)).toBe("permissions");
  });

  it("a plugin that stops takes its own question, not another's", async () => {
    const { result } = renderHook(() => useDialogs());
    const stop = new AbortController();
    const [a, b] = [ask(result, confirm("First?"), stop.signal), ask(result, confirm("Second?"))];
    act(() => stop.abort());
    await settle();
    expect(a.answer).toBeNull();
    expect(b).toEqual({});
    expect(shown(result)).toBe("Second?");
    const late = ask(result, confirm("Too late?"), stop.signal);
    await settle();
    expect(late.answer).toBeNull();
    expect(shown(result)).toBe("Second?");
  });
});
