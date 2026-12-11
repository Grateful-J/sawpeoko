// The Plugins pane (lane 11): the running plugins' panels as collapsible sections under each
// plugin's name, then every plugin the app knows (bundled samples, installed, loaded) with
// its state, permissions and last error, and Enable / Disable, Reload, Open folder
// (desktop), Uninstall and the developer console (the plugin's log lines).
import { useCallback, useEffect, useRef, useState } from "react";
import { pluginsItems } from "../../packages/plugin-api/src/asks.ts";
import { PERMISSION_TEXT, type Permission } from "../../packages/plugin-api/src/manifest.ts";
import type { PluginEntry, PluginManager, PluginStatus } from "../plugins/manager";
import type { UnitSystem } from "../lib/units";
import { PluginPanel } from "./PluginPanel";

export interface PluginsPaneProps {
  manager: PluginManager;
  /** Bumped when anything in the manager changes. */
  version: number;
  units: UnitSystem;
  desktop: boolean;
  canLoadFolder: boolean;
  onEnable: (id: string) => void;
  onInstall: (session: boolean) => void;
  onLoadFolder: () => void;
  onStatus: (text: string, kind: "info" | "warning" | "error") => void;
  /** Bumped to bring the plugin list up (Manage Plugins…, an install): it sits under the panels. */
  focusManage?: number;
  /** The tab is shown: the list is brought up once it can be scrolled to. */
  shown?: boolean;
}

const STATUS_WORDS: Record<PluginStatus, string> = {
  disabled: "Off",
  invalid: "Cannot load",
  starting: "Starting",
  running: "Running",
  unresponsive: "Not responding",
  crashed: "Crashed",
  stopped: "Stopped",
  failed: "Did not start",
};

/** Lane 16: an error is shown cut to 600 characters (its text can quote what a plugin sent). */
const clipText = (t: string) => (t.length > 600 ? `${t.slice(0, 600)}…` : t);

const SOURCE_WORDS: Record<PluginEntry["source"], string> = { bundled: "sample", installed: "installed", unpacked: "folder", session: "this session" };

function Row({ e, props }: { e: PluginEntry; props: PluginsPaneProps }) {
  const { manager } = props;
  const [consoleOpen, setConsoleOpen] = useState(false);
  const m = e.pkg?.manifest;
  const act = (what: string, run: () => Promise<unknown> | void) => {
    try {
      const r = run();
      if (r) void r.catch((err: unknown) => props.onStatus(`${e.name}: could not ${what}: ${err instanceof Error ? err.message : String(err)}`, "error"));
    } catch (err) {
      props.onStatus(`${e.name}: could not ${what}: ${err instanceof Error ? err.message : String(err)}`, "error");
    }
  };
  const alive = e.status === "running" || e.status === "starting" || e.status === "unresponsive";
  return (
    <li className="plugin-row" data-plugin={e.id} data-status={e.status}>
      <div className="plugin-head">
        <b>{e.name}</b>
        {e.version ? <small>{e.version}</small> : null}
        <span className={`plugin-state s-${e.status}`} data-state={e.status}>
          {STATUS_WORDS[e.status]}
        </span>
      </div>
      <div className="plugin-meta">
        {SOURCE_WORDS[e.source]}
        {m ? ` · ${m.author} · ${m.license}` : ""}
      </div>
      {m ? (
        // What it does and may do, folded: the Enable dialog shows both in full before it starts.
        <details className="plugin-about">
          <summary>About</summary>
          {m.description ? <p className="plugin-desc">{m.description}</p> : null}
          <ul className="plugin-chips" aria-label="Permissions">
            {m.permissions.length ? (
              m.permissions.map((p) => (
                <li key={p} title={`${PERMISSION_TEXT[p as Permission].title}: ${PERMISSION_TEXT[p as Permission].detail}${p === "net" ? ` (${m.net.join(", ")})` : p === "plugins" ? ` (${pluginsItems(m).join("; ")})` : ""}`}>
                  {p}
                </li>
              ))
            ) : (
              <li>no permissions</li>
            )}
          </ul>
        </details>
      ) : null}
      {e.errors.length ? (
        <ul className="plugin-errors">
          {e.errors.slice(0, 6).map((x, i) => (
            <li key={i}>{clipText(x)}</li>
          ))}
        </ul>
      ) : e.lastError ? (
        <p className="plugin-error" data-last-error>
          {clipText(e.lastError)}
        </p>
      ) : null}
      <div className="btnrow">
        {e.pkg ? (
          e.enabled ? (
            <button type="button" className="btn" data-do="disable" onClick={() => act("disable", () => manager.disable(e.id))}>
              Disable
            </button>
          ) : (
            <button type="button" className="btn primary" data-do="enable" onClick={() => props.onEnable(e.id)}>
              Enable…
            </button>
          )
        ) : null}
        {e.enabled ? (
          <button type="button" className="btn" data-do="reload" title={e.source === "unpacked" ? "Read the folder again and restart" : "Restart the plugin"} onClick={() => act("reload", () => manager.reload(e.id))}>
            Reload
          </button>
        ) : null}
        {alive ? (
          <button type="button" className="btn" data-do="stop" onClick={() => act("stop", () => manager.stopNow(e.id))}>
            Stop
          </button>
        ) : null}
        {props.desktop && e.location ? (
          <button type="button" className="btn" data-do="folder" onClick={() => act("open its folder", () => manager.openFolder(e.id))}>
            Open folder
          </button>
        ) : null}
        {e.source !== "bundled" ? (
          <button type="button" className="btn" data-do="uninstall" onClick={() => act("uninstall", () => manager.uninstall(e.id))}>
            {e.source === "installed" ? "Uninstall" : "Remove"}
          </button>
        ) : null}
        <button type="button" className="btn" data-do="console" aria-expanded={consoleOpen} onClick={() => setConsoleOpen((o) => !o)}>
          Console{e.logs.length ? ` (${e.logs.length})` : ""}
        </button>
      </div>
      {consoleOpen ? (
        <pre className="plugin-console" aria-label={`${e.name} console`}>
          {e.logs.length ? e.logs.slice(-200).map((l) => `${new Date(l.at).toLocaleTimeString()} ${l.level.padEnd(5)} ${l.text}`).join("\n") : "(nothing logged yet: console.log in the plugin writes here)"}
        </pre>
      ) : null}
    </li>
  );
}

/** A jump chip's word: the panel title's first word ("Rows and base frames" is Rows), so four fit the narrowest panel. */
export const jumpLabel = (title: string) => title.trim().split(/\s+/)[0] || title;

/** The plugin list's place in the jump bar. */
export const MANAGE = "manage";

/**
 * The Kitchen tab's jump bar: a chip for each running panel and one for the plugin list. A chip
 * brings its panel to the top of the tab (opening it if folded); the chip of the panel at the
 * top is lit. Watched by an IntersectionObserver, so scrolling does no work of its own.
 */
function useJumps(keys: string[]) {
  const bar = useRef<HTMLElement>(null);
  const places = useRef(new Map<string, HTMLElement>());
  const [here, setHere] = useState<string | null>(null);
  const keyList = keys.join("\n");
  useEffect(() => {
    const root = bar.current?.closest(".pane") ?? null;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const order = keyList.split("\n");
    const inBand = new Set<string>();
    // A band just under the bar: the panel crossing it is the one being read.
    const io = new IntersectionObserver(
      (seen) => {
        for (const s of seen) {
          const k = (s.target as HTMLElement).dataset.jump;
          if (!k) continue;
          if (s.isIntersecting) inBand.add(k);
          else inBand.delete(k);
        }
        const first = order.find((k) => inBand.has(k));
        if (first) setHere(first);
      },
      { root, rootMargin: "-48px 0px -80% 0px" },
    );
    for (const k of order) {
      const el = places.current.get(k);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [keyList]);
  const place = (key: string) => (el: HTMLElement | null) => {
    if (el) places.current.set(key, el);
    else places.current.delete(key);
  };
  const go = useCallback((key: string) => {
    const el = places.current.get(key);
    if (!el) return;
    if (el instanceof HTMLDetailsElement) el.open = true;
    el.scrollIntoView?.({ block: "start" });
    setHere(key);
  }, []);
  return { bar, place, go, here };
}

export function PluginsPane(props: PluginsPaneProps) {
  const { manager, units } = props;
  const entries = manager.list();
  const panels = [...manager.panels.values()];
  const { bar, place, go, here } = useJumps([...panels.map((p) => p.key), MANAGE]);
  const { focusManage = 0, shown = true } = props;
  const managed = useRef(focusManage);
  useEffect(() => {
    if (!shown || focusManage === managed.current) return;
    managed.current = focusManage;
    go(MANAGE);
  }, [focusManage, shown, go]);
  return (
    <div className="plugins">
      {panels.length ? (
        <nav className="jumps" ref={bar} aria-label="Go to">
          {[...panels.map((p) => ({ key: p.key, title: p.title })), { key: MANAGE, title: "Plugins" }].map((j) => (
            <button key={j.key} type="button" className="jump" data-jump-to={j.key} aria-current={here === j.key ? "true" : undefined} aria-label={`Go to ${j.title}`} title={j.title} onClick={() => go(j.key)}>
              {jumpLabel(j.title)}
            </button>
          ))}
        </nav>
      ) : (
        <h3>Plugins</h3>
      )}
      {panels.map((p) => (
        <details className="plugin-section" key={p.key} open data-panel={p.key} data-jump={p.key} ref={place(p.key)}>
          <summary>
            {/* The panel's own name first; the plugin's after it, unless it is the same words. */}
            <b>{p.title}</b> {p.pluginName !== p.title ? <small>{p.pluginName}</small> : null}
          </summary>
          <PluginPanel panelKey={p.key} fields={p.fields} units={units} onChange={(id, v) => void manager.panelEvent(p.key, "change", id, v)} onAction={(id) => manager.panelEvent(p.key, "action", id)} />
        </details>
      ))}
      <div className="plugin-manage" data-jump={MANAGE} ref={place(MANAGE)}>
        <h4>Installed</h4>
        {manager.samplesPending() ? <p className="note">Loading the sample plugins…</p> : null}
        <ul className="plugin-list">
          {entries.map((e) => (
            <Row key={e.id} e={e} props={props} />
          ))}
        </ul>
        <div className="btnrow">
          <button type="button" className="btn" data-do="install" onClick={() => props.onInstall(false)}>
            Install from .zip…
          </button>
          {props.canLoadFolder ? (
            <button type="button" className="btn" data-do="load-folder" onClick={props.onLoadFolder}>
              Load unpacked folder…
            </button>
          ) : (
            <button type="button" className="btn" data-do="load-session" onClick={() => props.onInstall(true)}>
              Load from .zip for this session…
            </button>
          )}
        </div>
        <p className="note">Plugins run in their own sandboxes and can do only what they asked for when you enabled them.</p>
      </div>
    </div>
  );
}
