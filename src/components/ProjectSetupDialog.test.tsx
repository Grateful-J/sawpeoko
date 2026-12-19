import { base, kitchen, room12x10, run } from "../review/kitchen.testkit";
import { defaultShopPrefs } from "../cutlist/shopping";
import { bookshelf, row } from "../cutlist/fixture";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultSetup, startHeights, startPulls } from "../cam/project";
import { withProjectBits } from "../cam/project";
import { smallNesting } from "../nesting/fixture";
import { ProjectSetupDialog } from "./ProjectSetupDialog";

afterEach(() => cleanup());

const IN = 0.0254;
const next = () => fireEvent.click(screen.getByRole("button", { name: "Next" }));

describe("Project setup", () => {
  it("shows incomplete nesting and unverified hardware with a shortcut to the inventory", async () => {
    const cutList = vi.fn(async () => ({ ...bookshelf(), rows: [
      row("Drawer", 19, [1,2,3], { bom: [{ item: "Runner", sku: "563H5330B", qty: 1, unit: "pair" as const }] }),
    ] }));
    const nesting = { ...smallNesting(), visible_only: true };
    render(<ProjectSetupDialog units="frac-in" rounding="sixteenth" start="check" nesting={nesting}
      inventory={{ prefs: defaultShopPrefs(), revision: 1, save: vi.fn() }} kernel={{ cutList, stockLibrary: vi.fn() }}
      tools={withProjectBits([])} initial={defaultSetup()} onApply={vi.fn()} onClose={vi.fn()} />);
    const check = within(screen.getByRole("region", { name: "Before cutting" }));
    expect(check.getByText(/visible parts only/i)).toBeTruthy();
    expect(await check.findByText(/1 unchecked.*1 short/)).toBeTruthy();
    fireEvent.click(check.getByText("Review hardware"));
    expect(await screen.findByText("563H5330B")).toBeTruthy();
    expect(cutList).toHaveBeenCalledWith(expect.objectContaining({ visible_only: false }));
  });

  it("brings the modeled sill conflict into Check without making stock changes", async () => {
    const room = room12x10();
    const a = run("A", 0, 0, 60);
    room.runs = [a];
    room.top.on = true;
    room.top.thickness = 1.5 * IN;
    room.openings = [{ id: 1, kind: "window", wall: 0, from: 10 * IN, to: 40 * IN, sill: 35 * IN, head: 72 * IN }];
    const k = kitchen(room, [{ sizes: base(), run: a, t: 0 }]);
    const apply = vi.fn();
    render(<ProjectSetupDialog units="frac-in" rounding="sixteenth" start="check" nesting={null}
      wallData={{ nodes: k.nodes, definitions: k.definitions, cabinets: k.cabinetStore, rooms: k.roomStore, raw: null, project: null, save: vi.fn() }}
      tools={withProjectBits([])} initial={defaultSetup()} onApply={apply} onClose={vi.fn()} />);
    expect(await screen.findByText(/above the window's sill/)).toBeTruthy();
    expect(apply).not.toHaveBeenCalled();
  });

  it("walks shop, router, stock, bits, cabinets and check, and will not apply until the carcass is measured", () => {
    const onApply = vi.fn();
    render(<ProjectSetupDialog units="frac-in" rounding="sixteenth" nesting={smallNesting()} tools={withProjectBits([])} initial={defaultSetup()} onApply={onApply} onClose={vi.fn()} />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["1 · Shop", "2 · Router", "3 · Stock", "4 · Bits", "5 · Cabinets", "6 · Check"]);
    next();
    next();
    // Stock: the sheet starts at 48 x 48, the thickness is not assumed.
    expect((screen.getByLabelText("Sheet width") as HTMLInputElement).value).toBe("48 in");
    expect((screen.getByLabelText("Laminated carcass") as HTMLInputElement).value).toBe("");
    next();
    next();
    next();
    expect(screen.getByRole("button", { name: "Apply" }).hasAttribute("disabled")).toBe(true);
    expect(document.querySelector("[data-problem]")?.textContent).toMatch(/calipers/);
    fireEvent.click(screen.getByRole("tab", { name: "3 · Stock" }));
    const t = screen.getByLabelText("Laminated carcass");
    fireEvent.change(t, { target: { value: "0.752" } });
    fireEvent.keyDown(t, { key: "Enter" });
    fireEvent.click(screen.getByRole("tab", { name: "6 · Check" }));
    expect(screen.getByRole("list", { name: "Sheet changes" }).textContent).toContain("0.752 in");
    fireEvent.click(screen.getByRole("tab", { name: "4 · Bits" }));
    expect((screen.getByRole("combobox", { name: "Outlines" }) as HTMLSelectElement).value).toBe("sharpro-compression-14");
    fireEvent.click(screen.getByRole("tab", { name: "6 · Check" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0][0].thickness.carcass).toBeCloseTo(0.752 * IN, 9);
  });

  it("without the CNC asks only shop, stock, cabinets and check", () => {
    render(<ProjectSetupDialog units="frac-in" rounding="sixteenth" nesting={null} tools={withProjectBits([])} initial={{ ...defaultSetup(), cnc: false }} onApply={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["1 · Shop", "2 · Stock", "3 · Cabinets", "4 · Check"]);
  });

  it("the numbers stay in order when the CNC is ticked or not, and Check is always last", () => {
    render(<ProjectSetupDialog units="frac-in" rounding="sixteenth" nesting={null} tools={withProjectBits([])} initial={defaultSetup()} onApply={vi.fn()} onClose={vi.fn()} />);
    const names = () => screen.getAllByRole("tab").map((t) => t.textContent);
    expect(names().at(-1)).toBe("6 · Check");
    fireEvent.click(screen.getByLabelText(/^CNC: Shapeoko 5 Pro/));
    expect(names()).toEqual(["1 · Shop", "2 · Stock", "3 · Cabinets", "4 · Check"]);
    fireEvent.click(screen.getByLabelText(/^CNC: Shapeoko 5 Pro/));
    expect(names()).toEqual(["1 · Shop", "2 · Router", "3 · Stock", "4 · Bits", "5 · Cabinets", "6 · Check"]);
  });

  const commit = (label: string, value: string) => {
    const f = screen.getByLabelText(label);
    fireEvent.change(f, { target: { value } });
    fireEvent.keyDown(f, { key: "Enter" });
  };
  const open = (initial: ReturnType<typeof defaultSetup> = { ...defaultSetup(), thickness: { carcass: 0.752 * IN, box: null, back: null } }, onApply = vi.fn()) => {
    render(<ProjectSetupDialog units="mm" rounding="sixteenth" nesting={smallNesting()} tools={withProjectBits([])} initial={initial} onApply={onApply} onClose={vi.fn()} />);
    return onApply;
  };
  const tab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));

  it("adds carcass sheets, up to three, each with a name and a thickness, and removes one", () => {
    const onApply = open();
    tab("3 · Stock");
    expect(screen.getByLabelText("Carcass name")).toBeTruthy();
    const add = () => fireEvent.click(screen.getByRole("button", { name: "Add a carcass sheet" }));
    add();
    fireEvent.change(screen.getByLabelText("Carcass 2 name"), { target: { value: "Baltic birch" } });
    commit("Carcass 2", "18");
    add();
    add();
    expect(screen.queryByRole("button", { name: "Add a carcass sheet" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Remove carcass 4" }));
    expect(screen.getByRole("button", { name: "Add a carcass sheet" })).toBeTruthy();
    // The third sheet has no name or thickness yet: nothing is applied.
    tab("6 · Check");
    expect(document.querySelector("[data-problem]")?.textContent).toMatch(/Name/);
    expect(screen.getByRole("button", { name: "Apply" }).hasAttribute("disabled")).toBe(true);
    tab("3 · Stock");
    fireEvent.click(screen.getByRole("button", { name: "Remove carcass 3" }));
    tab("6 · Check");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[0][0].moreCarcass).toEqual([{ name: "Baltic birch", thickness: expect.closeTo(0.018, 9) }]);
  });

  it("plain sheets alone: the unlaminated carcass is the carcass sheet, and the laminated one can still be typed after it", () => {
    const onApply = open(defaultSetup());
    tab("3 · Stock");
    commit("Unlaminated carcass", "18");
    expect((screen.getByLabelText("Unlaminated carcass") as HTMLInputElement).value).toBe("18 mm");
    expect((screen.getByLabelText("Laminated carcass") as HTMLInputElement).value).toBe("");
    tab("6 · Check");
    expect(document.querySelector("[data-problem]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[0][0]).toMatchObject({ carcassName: "Unlaminated carcass", moreCarcass: [], thickness: { carcass: expect.closeTo(0.018, 9) } });
    tab("3 · Stock");
    commit("Laminated carcass", "19.8");
    expect((screen.getByLabelText("Unlaminated carcass") as HTMLInputElement).value).toBe("18 mm");
    tab("6 · Check");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[1][0]).toMatchObject({ carcassName: "Laminated carcass", moreCarcass: [{ name: "Unlaminated carcass", thickness: expect.closeTo(0.018, 9) }], thickness: { carcass: expect.closeTo(0.0198, 9) } });
  });

  it("a sheet the person named is still asked for when the unlaminated one is typed", () => {
    open({ ...defaultSetup(), carcassName: "Maple" });
    tab("3 · Stock");
    commit("Unlaminated carcass", "18");
    tab("6 · Check");
    expect(document.querySelector("[data-problem]")?.textContent).toMatch(/Measure the carcass sheet|carcass thickness/i);
    expect(screen.getByRole("button", { name: "Apply" }).hasAttribute("disabled")).toBe(true);
  });

  it("Cabinets: toe kick or ladder base, edges as each cabinet says or a laminate facing with its thickness and name", () => {
    const onApply = open();
    tab("5 · Cabinets");
    expect((screen.getByLabelText("Toe kick in each cabinet") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("As each cabinet says") as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByLabelText("Facing thickness")).toBeNull();
    fireEvent.click(screen.getByLabelText("Ladder base, no toe kicks"));
    fireEvent.click(screen.getByLabelText("Laminate faces"));
    fireEvent.change(screen.getByLabelText("Laminate comes as"), { target: { value: "roll" } });
    // Not measured: not assumed, and not applied.
    tab("6 · Check");
    expect(document.querySelector("[data-problem]")?.textContent).toMatch(/Facing/);
    tab("5 · Cabinets");
    commit("Facing thickness", "0.9");
    fireEvent.change(screen.getByLabelText("Facing name"), { target: { value: "White laminate" } });
    tab("6 · Check");
    expect(screen.getByRole("list", { name: "Cabinet defaults" }).textContent).toBe("Ladder base, no toe kicksEvery cabinet: hinge and trash pull-out screws markedWhite laminate facing, 0.90 mm");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    const a = onApply.mock.calls[0][0];
    expect([a.base, a.facing.name, Math.round(a.facing.thickness * 1e6)]).toEqual(["frame", "White laminate", 900]);
  });

  it("laminate bought as sheets: its sheet, what it covers, and another one under the uppers", () => {
    const onApply = open();
    tab("5 · Cabinets");
    fireEvent.click(screen.getByLabelText("Laminate faces"));
    commit("Facing thickness", "0.9");
    fireEvent.change(screen.getByLabelText("Facing name"), { target: { value: "Test blue" } });
    expect(screen.getByLabelText("Laminate sheet length")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Plain color: pieces may turn on the sheet"));
    fireEvent.change(screen.getByLabelText("Laminate under the uppers"), { target: { value: "other" } });
    // Another laminate is named and measured before anything is applied.
    tab("6 · Check");
    expect(document.querySelector("[data-problem]")?.textContent).toMatch(/Name the laminate under the uppers/);
    tab("5 · Cabinets");
    fireEvent.change(screen.getByLabelText("Name of the laminate under the uppers"), { target: { value: "Oak" } });
    commit("Its thickness", "0.7");
    tab("6 · Check");
    expect(screen.getByRole("list", { name: "Cabinet defaults" }).textContent).toBe("Every cabinet: hinge and trash pull-out screws markedTest blue, 0.90 mm, from 1219 x 3048 mm sheets: edges, both faces of the fronts. Under the uppers: Oak, 0.70 mm");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[0][0].facing).toEqual({ thickness: expect.closeTo(0.0009, 9), name: "Test blue", sheets: { width: 48 * IN, length: 120 * IN, extra: 0.5 * IN, noGrain: true, fronts: true, under: "other", underName: "Oak", underThickness: expect.closeTo(0.0007, 9) } });
    // Back to a roll: the sheets are forgotten.
    tab("5 · Cabinets");
    fireEvent.change(screen.getByLabelText("Laminate comes as"), { target: { value: "roll" } });
    tab("6 · Check");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[1][0].facing).toEqual({ thickness: expect.closeTo(0.0009, 9), name: "Test blue" });
  });

  it("Check lists the extra sheets with the others, and says nothing of the base or facing when they are the defaults", () => {
    open({ ...defaultSetup(), thickness: { carcass: 0.752 * IN, box: null, back: null }, carcassName: "Laminated birch", moreCarcass: [{ name: "Baltic birch", thickness: 0.018 }] });
    tab("6 · Check");
    const sheets = within(screen.getByRole("list", { name: "Sheet changes" })).getAllByRole("listitem").map((l) => l.textContent);
    expect(sheets.some((x) => x?.includes("(Laminated birch)"))).toBe(true);
    expect(sheets.some((x) => x?.includes("(Baltic birch)") && x.includes("added at"))).toBe(true);
    expect(screen.getByRole("list", { name: "Cabinet defaults" }).textContent).toBe("Every cabinet: hinge and trash pull-out screws marked");
  });

  it("Cabinets: heights are off to start; on shows the fields and the read-out, which follows a typed ceiling; Apply passes them", () => {
    const onApply = vi.fn();
    render(<ProjectSetupDialog units="mm" rounding="half_mm" nesting={smallNesting()} tools={withProjectBits([])} initial={{ ...defaultSetup(), thickness: { carcass: 0.752 * IN, box: null, back: null } }} onApply={onApply} onClose={vi.fn()} />);
    tab("5 · Cabinets");
    expect((screen.getByLabelText("Set the heights") as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByLabelText("Ceiling")).toBeNull();
    fireEvent.click(screen.getByLabelText("Set the heights"));
    expect(["Ceiling", "Below the ceiling", "Counter height", "Countertop", "Uppers start at"].every((l) => screen.queryByLabelText(l))).toBe(true);
    // Toe kicks: no ladder fields.
    expect(screen.queryByLabelText("Ladder height")).toBeNull();
    fireEvent.click(screen.getByLabelText("Ladder base, no toe kicks"));
    expect((screen.getByLabelText("Ladder height") as HTMLInputElement).value).toBe("89 mm");
    expect(Array.from((screen.getByLabelText("Ladder stock") as HTMLSelectElement).options).map((o) => o.text)).toEqual(["2x4 lumber", "Plywood strips"]);
    const readout = () => document.querySelector('[data-readout="cabinets"]')?.textContent;
    expect(readout()).toBe("Base boxes 796 mm, uppers 995 mm, tall 2276 mm");
    commit("Ceiling", "2500");
    expect(readout()).toBe("Base boxes 796 mm, uppers 1055 mm, tall 2336 mm");
    tab("6 · Check");
    expect(document.querySelector('[data-readout="check"]')?.textContent).toBe("Base boxes 796 mm, uppers 1055 mm, tall 2336 mm");
    tab("6 · Check");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[0][0].heights).toMatchObject({ ceiling: 2.5, ladderStock: "lumber", ladder: 0.089 });
  });

  it("the read-out in fractions: Base boxes 31 5/16 in, uppers 39 in, tall 89 1/2 in; with toe kicks it says with the kick", () => {
    const initial = { ...defaultSetup(), thickness: { carcass: 0.752 * IN, box: null, back: null }, base: "frame" as const, heights: startHeights(false) };
    render(<ProjectSetupDialog units="frac-in" rounding="sixteenth" nesting={null} tools={withProjectBits([])} initial={initial} onApply={vi.fn()} onClose={vi.fn()} />);
    tab("5 · Cabinets");
    expect(document.querySelector('[data-readout="cabinets"]')?.textContent).toBe("Base boxes 31 5/16 in, uppers 39 in, tall 89 1/2 in");
    fireEvent.click(screen.getByLabelText("Toe kick in each cabinet"));
    expect(document.querySelector('[data-readout="cabinets"]')?.textContent).toMatch(/^Base cabinets 34 13\/16 in with the kick, uppers 39 in, tall 93 in$/);
    expect(screen.queryByLabelText("Ladder height")).toBeNull();
  });

  const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const val = (label: string) => (screen.getByLabelText(label) as HTMLInputElement | HTMLSelectElement).value;
  const applied = (onApply: ReturnType<typeof open>) => {
    tab("6 · Check");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    return onApply.mock.calls[0][0].pulls;
  };

  it("Shop: pulls are off to start; on shows four places, one finish and where they sit, and Apply passes the starting values as they are", () => {
    const onApply = open();
    expect((screen.getByLabelText("Same pulls on every cabinet") as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByLabelText("Upper doors")).toBeNull();
    fireEvent.click(screen.getByLabelText("Same pulls on every cabinet"));
    expect(["Upper doors", "Upper drawers", "Lower doors", "Lower drawers"].map(val)).toEqual(["bar", "bar", "bar", "bar"]);
    expect(val("Pull finish")).toBe("champagne");
    expect(val("Lower doors: hole spacing")).toBe("96 mm");
    expect(val("Pull hole")).toBe("5 mm");
    expect(val("Tall doors: from the bottom")).toBe("760 mm");
    expect(val("Drawers: height")).toBe("center");
    expect(applied(onApply)).toEqual(startPulls(true));
  });

  it("Shop: pulls are asked in one place, not again under Cabinets", () => {
    open();
    fireEvent.click(screen.getByLabelText("Same pulls on every cabinet"));
    tab("5 · Cabinets");
    expect(screen.queryByLabelText("Same pulls on every cabinet")).toBeNull();
    expect(screen.queryByLabelText("Upper doors")).toBeNull();
  });

  it("Shop: each place has its own style and spacing; the lower doors' go on the tall doors, and nothing else moves", () => {
    const onApply = open();
    fireEvent.click(screen.getByLabelText("Same pulls on every cabinet"));
    pick("Upper doors", "knob");
    // A knob has one screw: no spacing and no direction to ask.
    expect(screen.queryByLabelText("Upper doors: hole spacing")).toBeNull();
    expect(screen.queryByLabelText("Upper doors: direction")).toBeNull();
    pick("Lower drawers", "cup");
    commit("Lower drawers: hole spacing", "76");
    commit("Lower doors: hole spacing", "160");
    pick("Lower doors: direction", "horizontal");
    pick("Pull finish", "black");
    const was = startPulls(true);
    const got = applied(onApply);
    expect(got.style).toEqual({ finish: "black", upperDoor: "knob", upperDrawer: "bar", lowerDoor: "bar", lowerDrawer: "cup" });
    expect(got.base).toEqual({ ...was.base, type: "horizontal", spacing: 0.16 });
    expect(got.tall).toEqual({ ...was.tall, type: "horizontal", spacing: 0.16 });
    expect(got.wall).toEqual(was.wall);
    expect(got.drawer).toEqual({ ...was.drawer, spacing: 0.076 });
    // The upper drawers keep what they were.
    expect(got.upperDrawer).toEqual(was.drawer);
  });

  it("Shop: Same on all four copies the upper doors' style and spacing; None asks nothing more; a cup is a drawer's only", () => {
    const onApply = open();
    fireEvent.click(screen.getByLabelText("Same pulls on every cabinet"));
    expect([...(screen.getByLabelText("Upper doors") as HTMLSelectElement).options].map((o) => o.value)).toEqual(["bar", "arch", "knob", "edge", "holes", "none"]);
    expect([...(screen.getByLabelText("Lower drawers") as HTMLSelectElement).options].map((o) => o.value)).toEqual(["bar", "arch", "knob", "cup", "edge", "holes", "none"]);
    pick("Upper doors", "arch");
    commit("Upper doors: hole spacing", "128");
    fireEvent.click(screen.getByRole("button", { name: "Same on all four" }));
    expect(["Upper doors", "Upper drawers", "Lower doors", "Lower drawers"].map(val)).toEqual(["arch", "arch", "arch", "arch"]);
    expect(["Upper drawers", "Lower doors", "Lower drawers"].map((k) => val(`${k}: hole spacing`))).toEqual(["128 mm", "128 mm", "128 mm"]);
    pick("Upper drawers", "none");
    expect(screen.queryByLabelText("Upper drawers: hole spacing")).toBeNull();
    tab("6 · Check");
    expect(screen.getByRole("list", { name: "Cabinet defaults" }).textContent).toContain("Pulls: upper doors arch, 128 mm · upper drawers none · lower doors arch, 128 mm · lower drawers arch, 128 mm · champagne bronze");
    const got = applied(onApply);
    expect([got.upperDrawer.type, got.drawer.type, got.drawer.spacing, got.tall.spacing]).toEqual(["none", "center", 0.128, 0.128]);
  });

  it("Shop: a saved pull shows its spacing, a place takes it, and Apply passes it", () => {
    const onApply = open();
    fireEvent.click(screen.getByLabelText("Same pulls on every cabinet"));
    pick("Saved pull name", "Amerock 128");
    commit("Saved pull spacing", "128");
    fireEvent.click(screen.getByRole("button", { name: "Save pull" }));
    expect(screen.getByRole("list", { name: "Saved pulls" }).textContent).toContain("Amerock 128: 128 mm");
    pick("Lower doors: saved pull", "Amerock 128");
    expect(val("Lower doors: hole spacing")).toBe("128 mm");
    const got = applied(onApply);
    expect(got.base.spacing).toBeCloseTo(0.128, 9);
    expect(got.saved).toEqual([{ name: "Amerock 128", spacing: 0.128 }]);
  });

  it("Shop: the edge pull on one place waits for its three pilot measurements, and goes when no place has it", () => {
    const onApply = open();
    fireEvent.click(screen.getByLabelText("Same pulls on every cabinet"));
    pick("Lower drawers", "edge");
    expect(val("Pilot diameter")).toBe("");
    // The others still are screwed through the front.
    expect(val("Pull hole")).toBe("5 mm");
    tab("6 · Check");
    expect((screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(true);
    tab("1 · Shop");
    pick("Lower drawers", "bar");
    expect(screen.queryByLabelText("Pilot diameter")).toBeNull();
    pick("Upper doors", "edge");
    fireEvent.click(screen.getByRole("button", { name: "Same on all four" }));
    expect(screen.queryByLabelText("Pull hole")).toBeNull();
    commit("From finished edge to screw center", "9");
    commit("Pilot diameter", "2.5");
    commit("Blind depth from back", "11");
    const got = applied(onApply);
    expect(got.goldenwarm).toEqual({ edgeSetback: 9 * 0.001, edgeDiameter: 0.0025, edgeDepth: 0.011 });
    expect(got.style).toEqual({ finish: "champagne", upperDoor: "edge", upperDrawer: "edge", lowerDoor: "edge", lowerDrawer: "edge" });
  });

  it("Cabinets: fronts, gap, hinges and shelves start at Each cabinet says; a pick is listed at Check, passed, and can be taken back", () => {
    const onApply = open();
    tab("5 · Cabinets");
    expect(["Fronts", "Gap between fronts", "Hinges", "Shelves"].map(val)).toEqual(["", "", "", ""]);
    expect(val("Screw marks")).toBe("on");
    pick("Fronts", "inset");
    expect(screen.getByText(/stay full overlay/)).toBeTruthy();
    commit("Gap between fronts", "3");
    pick("Hinges", "self");
    pick("Shelves", "fixed");
    pick("Hinges", "");
    tab("6 · Check");
    expect(screen.getByRole("list", { name: "Cabinet defaults" }).textContent).toContain("Every cabinet: inset fronts, 3 mm gaps, hinge and trash pull-out screws marked, fixed shelves");
    tab("5 · Cabinets");
    commit("Gap between fronts", "20");
    tab("6 · Check");
    expect((screen.getByRole("button", { name: "Apply" }) as HTMLButtonElement).disabled).toBe(true);
    tab("5 · Cabinets");
    commit("Gap between fronts", "3");
    tab("6 · Check");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[0][0].shared).toEqual({ front: "inset", gap: 0.003, shelfType: "fixed", hingeMarks: true });
  });

  it("Cabinets: the hinge screws are marked unless turned off, and off stays off", () => {
    const onApply = open();
    tab("5 · Cabinets");
    pick("Screw marks", "off");
    tab("6 · Check");
    expect(screen.getByRole("list", { name: "Cabinet defaults" }).textContent).toContain("hinge and trash pull-out screws not marked");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[0][0].shared).toEqual({ hingeMarks: false });
  });

  it("Shop: a project saved before the styles shows what it had and is applied as it was", () => {
    const { style: _style, ...old } = startPulls(true);
    for (const [pulls, shown] of [[old, "holes"], [{ ...old, goldenwarm: { edgeSetback: 0.009, edgeDiameter: 0.0025, edgeDepth: 0.011 } }, "edge"]] as const) {
      const onApply = open({ ...defaultSetup(), thickness: { carcass: 0.752 * IN, box: null, back: null }, pulls: pulls as ReturnType<typeof startPulls> });
      expect((screen.getByLabelText("Same pulls on every cabinet") as HTMLInputElement).checked).toBe(true);
      expect(["Upper doors", "Upper drawers", "Lower doors", "Lower drawers"].map(val)).toEqual([shown, shown, shown, shown]);
      expect(applied(onApply)).toEqual(pulls);
      cleanup();
    }
  });
});

describe("No grain on a carcass sheet", () => {
  const measured = { ...defaultSetup(), thickness: { carcass: 0.752 * IN, box: null, back: null } };
  const render1 = (initial = measured, onApply = vi.fn()) => {
    render(<ProjectSetupDialog units="frac-in" rounding="sixteenth" nesting={smallNesting()} tools={withProjectBits([])} initial={initial} onApply={onApply} onClose={vi.fn()} />);
    return onApply;
  };
  const tab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
  const box = (field: string) => document.querySelector<HTMLInputElement>(`input[data-field="${field}"]`)!;

  it("is off to start; ticking it on the main sheet is applied, and the summary line says no grain", () => {
    const onApply = render1();
    tab("3 · Stock");
    expect(box("carcass-no-grain").checked).toBe(false);
    fireEvent.click(box("carcass-no-grain"));
    tab("6 · Check");
    expect(screen.getByRole("list", { name: "Sheet changes" }).textContent).toContain("no grain");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[0][0].carcassNoGrain).toBe(true);
  });

  it("one Grain answer for every sheet takes the place of the boxes, and the check says what it changes", () => {
    const onApply = render1({ ...measured, moreCarcass: [{ name: "Baltic birch", thickness: 0.709 * IN }] });
    tab("3 · Stock");
    const grain = screen.getByRole<HTMLSelectElement>("combobox", { name: "Grain" });
    expect(grain.value).toBe("");
    fireEvent.change(grain, { target: { value: "free" } });
    expect(box("carcass-no-grain")).toBeNull();
    expect(box("carcass-no-grain-2")).toBeNull();
    tab("6 · Check");
    const list = screen.getByRole("list", { name: "Sheet changes" }).textContent;
    expect(list).toContain("no grain");
    expect(list).toContain("share its sheets");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[0][0].grain).toBe("free");
    expect(onApply.mock.calls[0][0].carcassNoGrain).toBe(false);
  });

  it("each extra carcass sheet has its own box, and its reason is under Why?", () => {
    const onApply = render1({ ...measured, moreCarcass: [{ name: "Baltic birch", thickness: 0.709 * IN }] });
    tab("3 · Stock");
    fireEvent.click(box("carcass-no-grain-2"));
    expect(document.querySelector("details summary")?.textContent).toBe("Why?");
    tab("6 · Check");
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply.mock.calls[0][0].moreCarcass[0].noGrain).toBe(true);
    expect(onApply.mock.calls[0][0].carcassNoGrain).toBe(false);
  });

  it("the saw box reads Finish on the saw, its sentence under it", () => {
    render1({ ...measured, cnc: true, tableSaw: true });
    tab("1 · Shop");
    const label = box("finish-saw").closest("label")!;
    expect(label.textContent).toBe("Finish on the saw");
    expect(label.nextElementSibling?.textContent).toBe("The CNC cuts the dados and holes and scores each outline; the saw cuts the parts out along the scores.");
  });
});
