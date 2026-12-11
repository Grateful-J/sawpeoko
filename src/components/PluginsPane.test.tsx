import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PanelState, PluginManager } from "../plugins/manager";
import { MANAGE, PluginsPane, type PluginsPaneProps } from "./PluginsPane";

afterEach(cleanup);

function pane(panels: Pick<PanelState, "key" | "pluginName" | "title">[]) {
  const manager = {
    list: () => [],
    panels: new Map(panels.map((p) => [p.key, { ...p, plugin: "x", id: p.key, fields: [] } as PanelState])),
    samplesPending: () => false,
    panelEvent: vi.fn(),
  } as unknown as PluginManager;
  const props: PluginsPaneProps = {
    manager,
    version: 0,
    units: "frac-in",
    desktop: false,
    canLoadFolder: false,
    onEnable: () => {},
    onInstall: () => {},
    onLoadFolder: () => {},
    onStatus: () => {},
  };
  return render(<PluginsPane {...props} />);
}

describe("the Kitchen tab's jump bar", () => {
  it("has a chip for each panel, then Plugins, and a chip brings its panel up, opened", () => {
    const scrolled: string[] = [];
    const was = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      scrolled.push(this.dataset.jump ?? "");
    };
    try {
      const { container } = pane([
        { key: "room/room", pluginName: "Room layout", title: "Room layout" },
        { key: "cab/cabinet", pluginName: "Cabinet generator", title: "Cabinet" },
        { key: "cab/rows", pluginName: "Cabinet generator", title: "Rows and base frames" },
      ]);
      const chips = screen.getAllByRole("button").filter((b) => b.classList.contains("jump"));
      expect(chips.map((c) => c.textContent)).toEqual(["Room", "Cabinet", "Rows", "Plugins"]);
      expect(chips.map((c) => c.title)).toEqual(["Room layout", "Cabinet", "Rows and base frames", "Plugins"]);
      // Folded by hand, then its chip: open again, and at the top.
      const cabinet = container.querySelector<HTMLDetailsElement>('[data-panel="cab/cabinet"]')!;
      cabinet.open = false;
      fireEvent.click(chips[1]);
      expect(cabinet.open).toBe(true);
      expect(chips[1].getAttribute("aria-current")).toBe("true");
      fireEvent.click(chips[3]);
      expect(scrolled).toEqual(["cab/cabinet", MANAGE]);
      expect(chips[1].getAttribute("aria-current")).toBeNull();
      expect(chips[3].getAttribute("aria-current")).toBe("true");
    } finally {
      HTMLElement.prototype.scrollIntoView = was;
    }
  });

  it("is not shown with no panel running: the tab is headed Plugins, as before", () => {
    pane([]);
    expect(screen.queryByRole("navigation", { name: "Go to" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Plugins" })).toBeTruthy();
  });
});
