// The plugins' dialogs, one at a time: the one shown and those waiting behind it. A question is about the document it was
// asked on and the plugin that asked: either gone, it goes too, answered "cancelled", shown or still waiting.
import { useCallback, useRef, useState } from "react";
import type { PluginDialogState } from "../components/PluginDialog";
import type { DialogRequest } from "./manager";

export function useDialogs() {
  const [dialog, setDialog] = useState<PluginDialogState | null>(null);
  const queue = useRef<PluginDialogState[]>([]);
  /** Calls off each question not yet answered. */
  const open = useRef(new Set<() => void>());

  const openDialog = useCallback((d: PluginDialogState) => {
    setDialog((cur) => {
      if (cur) {
        queue.current.push(d);
        return cur;
      }
      return d;
    });
  }, []);
  const closeDialog = useCallback(() => setDialog(queue.current.shift() ?? null), []);
  /** Take a dialog away, shown or queued. */
  const dropDialog = useCallback((d: PluginDialogState) => {
    queue.current = queue.current.filter((x) => x !== d);
    setDialog((cur) => (cur === d ? (queue.current.shift() ?? null) : cur));
  }, []);

  /** A plugin's question. `signal` aborts when the plugin stops. */
  const ask = useCallback(
    (req: DialogRequest, signal?: AbortSignal) =>
      new Promise<string | boolean | null>((answer) => {
        if (signal?.aborted) return answer(null);
        const resolve = (v: string | boolean | null) => {
          open.current.delete(callOff);
          answer(v);
        };
        const d: PluginDialogState = { kind: "plugin", req, resolve };
        const callOff = () => {
          dropDialog(d);
          resolve(null);
        };
        // A download is the plugin's finished file, whatever is open now: only its plugin can call it off.
        if (req.kind !== "download") open.current.add(callOff);
        signal?.addEventListener("abort", callOff, { once: true });
        openDialog(d);
      }),
    [openDialog, dropDialog],
  );
  /** Another document is open: "Remove 3 cabinets?" asked of the last one must not be answered for this one. */
  const documentChanged = useCallback(() => {
    for (const callOff of [...open.current]) callOff();
  }, []);

  return { dialog, openDialog, closeDialog, ask, documentChanged };
}
