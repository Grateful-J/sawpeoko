// The plugin system in the app (lane 11): one PluginManager for the session, wired to the
// app through an AppBridge, and everything the window shows for it: the rail's plugin
// group, the Plugins menu, the Plugins pane's props, the dialogs (permissions before
// enabling, a plugin's prompt and confirm), plugin shortcuts, and the events plugins listen
// to (selection, document, tool, units).
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import type { Data } from "../../packages/plugin-api/src/rpc.ts";
import type { MenuItem } from "../components/TopBar";
import { PluginDialog } from "../components/PluginDialog";
import type { PluginsPaneProps } from "../components/PluginsPane";
import type { Entity, SceneData } from "../kernel/types";
import { pickFile } from "../io/files";
import { setPluginTools, type PluginToolId, type ToolDef, type ToolId } from "../lib/tools";
import type { UnitSystem } from "../lib/units";
import { PluginTool } from "../tools/plugin";
import type { Tool, ToolHost } from "../tools/tool";
import { PluginManager, permissionLines, type AppBridge } from "./manager";
import { selectionOf } from "./model";
import { dropOldRecords } from "./oldRecords";
import { pluginPlatform } from "./platform";
import { keptIds, offPluginsOf, offPluginsText, onPluginsText } from "./offPlugins";
import { useDialogs } from "./useDialogs";

export interface UsePluginsArgs {
  bridge: Omit<AppBridge, "dialog">;
  toolHost: ToolHost;
  scene: SceneData | null;
  selection: Entity[];
  toolId: ToolId;
  units: UnitSystem;
  /** Bring the Plugins pane forward. */
  showPane: () => void;
}

const ZIP = { description: "Plugin (.zip)", mime: "application/zip", extensions: [".zip"] };

export function usePlugins({ bridge, toolHost, scene, selection, toolId, units, showPane }: UsePluginsArgs) {
  const { dialog, openDialog, closeDialog, ask, documentChanged } = useDialogs();

  const managerRef = useRef<PluginManager | null>(null);
  if (!managerRef.current) {
    managerRef.current = new PluginManager(
      {
        ...bridge,
        // Lane 16: a plugin that stops takes its dialog with it (shown or still queued).
        dialog: ask,
      },
      pluginPlatform(),
    );
  }
  const manager = managerRef.current;
  const version = useSyncExternalStore(manager.subscribe, manager.version);

  // A plugin that was on and is off because an update asks for more is asked about once, at
  // start, with its dialog: without this its panels were gone and nothing said why.
  const askAgain = useRef<(id: string, then?: () => void) => void>(() => undefined);
  /** Counts the documents opened: what is found out later about one is said only while it is still the one open. */
  const openedSeq = useRef(0);
  const asked = useRef(new Set<string>());
  useEffect(() => {
    void manager.init().then(() => {
      for (const e of manager.askingMore()) {
        if (asked.current.has(e.id)) continue;
        asked.current.add(e.id);
        askAgain.current(e.id);
      }
    });
    // Developer and test hooks (read the state, load a plugin's files for this session, enable
    // one without the dialog). Lane 17: `enable` grants a whole manifest with no consent, so
    // any script in the page could have used it; the hooks exist only in the dev server, the
    // unit tests and the end-to-end build (vite.config.ts, testHooks), never in a release.
    if (__SAWHORSE_TEST_HOOKS__) {
      const w = window as unknown as { __sawhorse?: Record<string, unknown> };
      w.__sawhorse = {
        ...(w.__sawhorse ?? {}),
        plugins: {
          // scripts/check-test-hooks.mjs looks for this string in a build.
          build: "sawhorse-test-hooks",
          list: () => manager.list().map((e) => ({ id: e.id, name: e.name, version: e.version, source: e.source, enabled: e.enabled, status: e.status, lastError: e.lastError, errors: e.errors, logs: e.logs.map((l) => `${l.level}: ${l.text}`) })),
          loadSession: async (files: Record<string, string>) => (await manager.loadSession(files)).id,
          enable: (id: string) => manager.enable(id),
          disable: (id: string) => manager.disable(id),
          commands: () => [...manager.commands.keys()],
          run: (key: string) => manager.runCommand(key),
        },
      };
    }
    return () => manager.dispose();
  }, [manager]);

  // ---- tools --------------------------------------------------------------------------------
  const toolsRef = useRef(new Map<string, PluginTool>());
  const toolDefs = useMemo<ToolDef[]>(() => {
    void version;
    return [...manager.tools.values()].map((t) => ({ id: t.key as PluginToolId, label: t.def.title, key: "", keyCap: t.shortcut ?? "", hint: t.def.hint ?? `${t.def.title} (${t.pluginName})`, vcb: t.def.vcb ?? null, icon: t.def.icon, plugin: t.pluginName }));
  }, [manager, version]);
  setPluginTools(toolDefs);
  useEffect(() => {
    const live = new Set(manager.tools.keys());
    for (const [k, t] of toolsRef.current)
      if (!live.has(k)) {
        t.dispose();
        toolsRef.current.delete(k);
      }
  }, [manager, version]);
  const toolFor = useCallback(
    (id: ToolId): Tool | null => {
      if (!id.startsWith("plugin:") || !manager.tools.has(id)) return null;
      let t = toolsRef.current.get(id);
      if (!t) {
        t = new PluginTool(toolHost, manager, id as PluginToolId);
        toolsRef.current.set(id, t);
      }
      return t;
    },
    [manager, toolHost],
  );

  // ---- events plugins listen to -------------------------------------------------------------
  const hash = scene?.state.stats.hash ?? "";
  const logLen = scene?.state.log_len ?? 0;
  useEffect(() => {
    if (!scene) return;
    const t = setTimeout(() => manager.emit("documentChanged", { hash, canUndo: !!scene.state.can_undo }), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manager, hash, logLen]);
  useEffect(() => {
    manager.emit("selectionChanged", { selection: selectionOf(selection, scene?.state ?? null) as unknown as Data });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manager, selection]);
  useEffect(() => manager.emit("toolChanged", { tool: toolId }), [manager, toolId]);
  useEffect(() => manager.emit("unitsChanged", { units }), [manager, units]);

  /** New or opened: document-scoped stores reset (or come from the file's plugin-data.json,
   * which the kernel read, lane 16), plugins hear it. */
  const documentOpened = useCallback(
    (name: string | null, pluginData?: string | null, nodes: readonly { id: number; parent: number | null }[] = []) => {
      if (typeof pluginData === "string") {
        manager.doc.loadJson(pluginData);
        dropOldRecords(manager.doc, nodes);
      } else manager.doc.clear();
      documentChanged();
      manager.emit("documentOpened", { name });
      // A file made with plugins that are here but off: say so, with one press that turns them on (each shows what it asks for first).
      const mine = ++openedSeq.current;
      const tell = () => {
        // Another file was opened while the plugins were being listed: this one's line is not said.
        if (mine !== openedSeq.current) return;
        const off = offPluginsOf(pluginData, manager.list());
        if (!off.length) return;
        const turnOn = () => {
          const queue = [...off];
          const next = () => {
            const e = queue.shift();
            if (!e) {
              // All on: the line that said they were off goes.
              if (off.every((x) => manager.get(x.id)?.enabled)) bridge.status(onPluginsText(off), "info");
              return;
            }
            if (manager.get(e.id)?.enabled) next();
            else askAgain.current(e.id, next);
          };
          showPane();
          next();
        };
        bridge.status(offPluginsText(off), "warning", [{ label: off.length === 1 ? `Turn on ${off[0].name}` : "Turn them on", run: turnOn }]);
      };
      // The plugins that come with the app are listed on first need (the Plugins pane). A file that kept something for a
      // plugin not listed yet needs them listed, to know whether its maker is here and off. Nothing is turned on by this.
      if (keptIds(pluginData).some((id) => !manager.get(id))) void manager.loadSamples().then(tell);
      else tell();
    },
    [manager, documentChanged, bridge, showPane],
  );

  // ---- installing -------------------------------------------------------------------------------
  const installZip = useCallback(
    async (session: boolean) => {
      try {
        // #134: installing a plugin is not work on a model. The dialog starts where Open
        // starts, and the zip's folder (often Downloads) is not kept for the next Open or Save.
        const f = await pickFile([ZIP], { keepFolder: false });
        if (!f) return;
        const e = await manager.installZip(f.bytes, { session });
        bridge.status(`${e.name} ${e.version} ${session ? "loaded for this session" : "installed"}${e.enabled ? "" : ": enable it in the Plugins pane (its permissions are shown first)"}.`, "info");
        showPane();
      } catch (err) {
        bridge.status(`Could not ${session ? "load" : "install"} the plugin: ${err instanceof Error ? err.message : String(err)}`, "error");
      }
    },
    [manager, bridge, showPane],
  );
  const loadFolder = useCallback(async () => {
    try {
      const e = await manager.loadFolder();
      if (e) bridge.status(e.pkg ? `${e.name} loaded from its folder${e.enabled ? "" : ": enable it to run it"}.` : `${e.name}: ${e.errors[0]}`, e.pkg ? "info" : "error");
      showPane();
    } catch (err) {
      bridge.status(`Could not load the folder: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  }, [manager, bridge, showPane]);

  /** Enable after showing what the plugin asks for. */
  const askEnable = useCallback(
    (id: string, then?: () => void) => {
      const e = manager.get(id);
      if (!e?.pkg) return;
      const m = e.pkg.manifest;
      openDialog({
        kind: "permissions",
        name: m.name,
        version: m.version,
        author: m.author,
        description: m.description,
        ...(e.source === "bundled" ? { bundled: true } : {}),
        ...(e.replaces ? { replaces: e.replaces } : {}),
        ...(e.more ? { more: e.more.permissions } : {}),
        lines: permissionLines(m),
        resolve: (ok) => {
          if (ok) void manager.enable(id).then(() => then?.()).catch((err) => bridge.status(`Could not enable ${m.name}: ${err instanceof Error ? err.message : String(err)}`, "error"));
          else if (e.more) bridge.status(`${m.name} stays off. Enable it in the Plugins pane.`, "warning");
        },
      });
    },
    [manager, openDialog, bridge],
  );
  askAgain.current = askEnable;

  // ---- the Plugins menu and shortcuts -------------------------------------------------------------
  const menu = useMemo<MenuItem[]>(() => {
    void version;
    const byPlugin = new Map<string, MenuItem[]>();
    for (const c of manager.commands.values()) {
      const list = byPlugin.get(c.pluginName) ?? [];
      list.push({ label: c.title, keys: c.shortcut, onSelect: () => void manager.runCommand(c.key) });
      byPlugin.set(c.pluginName, list);
    }
    for (const t of manager.tools.values()) {
      const list = byPlugin.get(t.pluginName) ?? [];
      list.push({ label: `${t.def.title} (tool)`, keys: t.shortcut, onSelect: () => bridge.activateTool(t.key) });
      byPlugin.set(t.pluginName, list);
    }
    const items: MenuItem[] = [...byPlugin.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, items]) => ({ label, items }));
    if (!items.length) items.push({ label: "No plugin commands yet", disabled: true, onSelect: () => undefined });
    items.push("-", { label: "Manage Plugins…", onSelect: showPane });
    items.push({ label: "Install from .zip…", title: "Install a plugin (a .zip of its folder); it is kept for next time", onSelect: () => void installZip(false) });
    if (manager.canInstallFolders()) items.push({ label: "Load Unpacked Folder…", title: "A plugin folder you are working on: Reload reads it again", onSelect: () => void loadFolder() });
    else items.push({ label: "Load from .zip for This Session…", title: "Run a plugin until this tab closes, without installing it", onSelect: () => void installZip(true) });
    return items;
  }, [manager, version, bridge, showPane, installZip, loadFolder]);

  /** A plugin shortcut (Alt+Shift+C ...): returns whether it was one. */
  const shortcut = useCallback(
    (e: KeyboardEvent): boolean => {
      if (!(e.ctrlKey || e.altKey || e.metaKey) || e.key.length === 0) return false;
      const key = /^F\d+$/.test(e.key) ? e.key : e.code.startsWith("Key") ? e.code.slice(3) : e.code.startsWith("Digit") ? e.code.slice(5) : e.key.toUpperCase();
      const combo = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta", key].filter(Boolean).join("+");
      for (const c of manager.commands.values())
        if (c.shortcut === combo) {
          e.preventDefault();
          void manager.runCommand(c.key);
          return true;
        }
      for (const t of manager.tools.values())
        if (t.shortcut === combo) {
          e.preventDefault();
          bridge.activateTool(t.key);
          return true;
        }
      return false;
    },
    [manager, bridge],
  );

  const pane: PluginsPaneProps = {
    manager,
    version,
    units,
    desktop: manager.isDesktop(),
    canLoadFolder: manager.canInstallFolders(),
    onEnable: askEnable,
    toolId,
    onTool: bridge.activateTool,
    onInstall: (session) => void installZip(session),
    onLoadFolder: () => void loadFolder(),
    onStatus: bridge.status,
  };

  const dialogs: ReactNode = dialog ? <PluginDialog state={dialog} onClose={closeDialog} /> : null;

  return { manager, version, toolDefs, toolFor, menu, shortcut, pane, dialogs, documentOpened };
}
