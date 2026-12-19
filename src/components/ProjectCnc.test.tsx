import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { loadOptions, OPTIONS_KEY } from "../c2d/options-store";
import { type ProjectSetup, cabinetDraft, cabinetProject, defaultSetup, readSetup, stockPlan, withProjectBits } from "../cam/project";
import { smallNesting } from "../nesting/fixture";
import { ProjectSetupDialog } from "./ProjectSetupDialog";
import { C2dCheck } from "./C2dCheck";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

const initial = { ...defaultSetup(), thickness: { carcass: 0.0191, box: 0.012, back: 0.006 } };
const tools = withProjectBits([]);
const nest = smallNesting();
function openSetup(kernel?: { stockLibrary(): Promise<typeof nest.library> }) {
  const apply = vi.fn();
  render(<ProjectSetupDialog units="mm" rounding="half_mm" nesting={kernel ? null : nest} kernel={kernel}
    tools={tools} initial={initial} onApply={apply} onClose={vi.fn()} />);
  return apply;
}
const dialog = () => within(screen.getByRole("dialog", { name: "Project setup" }));
const change = (label: string, value: string) => fireEvent.change(dialog().getByLabelText(label), { target: { value } });
const tab = (name: RegExp) => fireEvent.click(dialog().getByRole("tab", { name }));
const applyButton = () => dialog().getByRole("button", { name: "Apply" });

it("previews measured stock before nesting, stages changes and rechecks a previously opened file on Apply", async () => {
  render(<C2dCheck />);
  fireEvent.change(screen.getByTestId("c2d-hold"), { target: { value: "other" } });
  const before = localStorage.getItem(OPTIONS_KEY);
  const file = new File([new Uint8Array(readFileSync("tests/fixtures/c2d/test-3-4-01.c2d"))], "part.c2d");
  fireEvent.change(screen.getByTestId("c2d-input"), { target: { files: [file] } });
  expect((await screen.findByTestId("c2d-problems")).textContent).not.toContain("Add tabs to every part.");
  const apply = openSetup({ stockLibrary: async () => nest.library });
  change("Default cut order", "lowers");
  tab(/Router/);
  fireEvent.click(dialog().getByText("Carbide Create samples for tabs and spindle"));
  expect(dialog().getByText(/Choose the spindle in Carbide Motion/)).toBeTruthy();
  change("Parts held by", "tabs");
  change("Cut through by (mm)", "0.8");
  tab(/Stock/);
  change("Job sheet material", "baltic-birch");
  const sheets = await dialog().findAllByLabelText(/^Material for /);
  fireEvent.change(sheets[0], { target: { value: "mdf" } });
  tab(/Router/);
  const threshold = dialog().getByLabelText("Flag parts narrower than");
  fireEvent.change(threshold, { target: { value: "80 mm" } });
  fireEvent.blur(threshold);
  fireEvent.click(dialog().getByLabelText("Sheet chips easily"));
  tab(/Check/);
  const stock = dialog().getByRole("group", { name: "Measured thicknesses" }).textContent;
  expect(stock).toMatch(/19.10 mm.*12.00 mm.*6.00 mm/);
  expect(dialog().getByText(/come with the tabs in them/)).toBeTruthy();
  expect(localStorage.getItem(OPTIONS_KEY)).toBe(before);
  fireEvent.click(applyButton());
  expect(apply.mock.calls[0][0].cutOrder).toBe("lowers");
  expect(apply.mock.calls[0][1]).toEqual({ material: "baltic-birch", materials: { [sheets[0].getAttribute("aria-label")!.replace(/^Material for /, "")]: "mdf" }, holdDown: 0.08 });
  expect(loadOptions()).toEqual({ hold: "tabs", through: 0.8, chips: true });
  expect(screen.getByTestId("c2d-problems").textContent).toContain("Add tabs to every part.");
  expect((screen.getByTestId("c2d-through") as HTMLInputElement).value).toBe("0.8");
});

it("starts with the parts held by tabs", () => {
  openSetup();
  tab(/Router/);
  expect((dialog().getByLabelText("Parts held by") as HTMLSelectElement).value).toBe("tabs");
});

it("keeps old settings on Cancel and on a saw-only Apply", () => {
  const apply = openSetup();
  tab(/Router/);
  change("Parts held by", "skin");
  change("Label paper", "a4");
  tab(/Shop/);
  fireEvent.click(dialog().getByLabelText(/^CNC:/));
  tab(/Check/);
  fireEvent.click(applyButton());
  expect(apply.mock.calls[0][1]).toBeUndefined();
  expect(localStorage.getItem(OPTIONS_KEY)).toBeNull();
  cleanup();
  const cancel = openSetup();
  tab(/Router/);
  change("Parts held by", "tabs");
  fireEvent.click(dialog().getByText("Cancel"));
  expect(cancel).not.toHaveBeenCalled();
  expect(localStorage.getItem(OPTIONS_KEY)).toBeNull();
});

it("blocks invalid depths and a storage failure instead of losing a required hold", () => {
  const apply = openSetup();
  for (const v of ["", "0.29", "3.1"]) {
    tab(/Router/);
    change("Cut through by (mm)", v);
    tab(/Check/);
    expect(applyButton().hasAttribute("disabled")).toBe(true);
  }
  tab(/Router/);
  change("Cut through by (mm)", "0.5");
  change("Parts held by", "tabs");
  tab(/Check/);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  fireEvent.click(applyButton());
  expect(dialog().getByText(/Allow local storage/)).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
});

it("keeps legacy setup, cabinet and nesting output byte identical and accepts only reusable priorities", () => {
  const output = (s: ProjectSetup) => JSON.stringify([cabinetDraft(s, tools), cabinetProject(s), stockPlan(nest.library, s, true, 0.00635)]);
  for (const key of ["run-E", "box-1", "__proto__", 2, null, undefined, "all", "lowers", "uppers"]) {
    const read = readSetup({ ...initial, cutOrder: key });
    if (["all", "lowers", "uppers"].includes(String(key))) expect(read.cutOrder).toBe(key);
    else expect(JSON.stringify(read)).toBe(JSON.stringify(readSetup(initial)));
    expect(output(read)).toBe(output(initial));
  }
});

it("keeps a bad caliper entry visible and refuses measurements the saved setup cannot read back", () => {
  openSetup();
  tab(/Stock/);
  const input = dialog().getByLabelText("Drawer boxes");
  fireEvent.change(input, { target: { value: "typo" } });
  fireEvent.blur(input);
  tab(/Check/);
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: "60 mm" } });
  fireEvent.blur(input);
  tab(/Check/);
  expect(applyButton().hasAttribute("disabled")).toBe(true);
  expect(dialog().getByText(/50.8 mm/)).toBeTruthy();
});

it("keeps dealer fronts separate from the carcass at the same measured thickness", () => {
  openSetup();
  tab(/Stock/);
  fireEvent.click(dialog().getByLabelText("Dealer laminated both sides of the fronts"));
  const field = dialog().getByLabelText("Double-faced sheet");
  fireEvent.change(field, { target: { value: "19.1 mm" } });
  fireEvent.blur(field);
  expect(dialog().getByLabelText(/^Material for .*Baltic birch/)).toBeTruthy();
  fireEvent.change(dialog().getByLabelText(/^Material for .*Double-faced/), { target: { value: "laminate-bb" } });
  tab(/Check/);
  const group = within(dialog().getByRole("group", { name: "Measured thicknesses" }));
  expect(group.getAllByText("19.10 mm")).toHaveLength(2);
  expect(group.getByText("Double-faced fronts")).toBeTruthy();
});

it("keeps the saved spindle speed, and offers a repair for invalid old setups without an RPM field", () => {
  for (const rpm of [16000, 30000, null]) {
    const onApply = vi.fn();
    render(<ProjectSetupDialog units="mm" rounding="half_mm" nesting={nest} tools={tools}
      initial={{ ...initial, head: "spindle", spindleRpm: rpm }} onApply={onApply} onClose={vi.fn()} />);
    tab(/Router/);
    expect(dialog().queryByLabelText(/RPM/)).toBeNull();
    tab(/Check/);
    if (rpm !== 16000) {
      expect(applyButton().hasAttribute("disabled")).toBe(true);
      fireEvent.click(dialog().getByText("Review spindle"));
      fireEvent.click(dialog().getByText(/Use the starting speed/));
      tab(/Check/);
    }
    fireEvent.click(applyButton());
    expect(onApply.mock.calls[0][0].spindleRpm).toBe(rpm === 16000 ? rpm : 18000);
    cleanup();
  }
});

it("round trips measured edge banding separately from laminate and leaves old drafts alone", () => {
  for (const edgeBand of [false, { name: "Oak", thickness: 0.001 }] as const) {
    const setup = readSetup(JSON.parse(JSON.stringify({ ...initial, edgeBand })));
    expect(cabinetProject(setup)).toMatchObject({ edgeBand, facing: null });
    expect(cabinetDraft(setup, tools)).toMatchObject(edgeBand ? { band: true, band1Thick: 0.001, band1Name: "Oak" } : { band: false });
  }
  for (const edgeBand of [undefined, true, "none", {}, { thickness: 1 }]) {
    const setup = readSetup({ ...initial, edgeBand });
    expect(JSON.stringify(cabinetProject(setup))).toBe(JSON.stringify(cabinetProject(initial)));
    expect(JSON.stringify(cabinetDraft(setup, tools))).toBe(JSON.stringify(cabinetDraft(initial, tools)));
  }
});

it("asks for both T-tracks before it gives screw holes, and keeps nothing until Apply", async () => {
  const KEY = "sawhorse.cam.bed";
  const apply = openSetup();
  tab(/Router/);
  expect(dialog().queryByLabelText("Sheet edge to first T-track")).toBeNull();
  fireEvent.click(dialog().getByLabelText("Screw holes in the waste"));
  const type = (label: string, value: string) => {
    fireEvent.change(dialog().getByLabelText(label), { target: { value } });
    fireEvent.blur(dialog().getByLabelText(label));
  };
  expect(dialog().getByTestId("screw-holes-note").textContent).toContain("Measure to the middle");
  type("Sheet edge to first T-track", "50 mm");
  type("Sheet edge to last T-track", "1100 mm");
  expect(dialog().getByTestId("screw-holes-note").textContent).toContain("whole number");
  tab(/Check/);
  expect((applyButton() as HTMLButtonElement).disabled).toBe(true);
  tab(/Router/);
  type("Sheet edge to last T-track", "1178.6 mm");
  expect(dialog().getByTestId("screw-holes-note").textContent).toContain("second file to run first");
  expect(localStorage.getItem(KEY)).toBeNull();
  tab(/Check/);
  expect(dialog().getByText("In the waste")).toBeTruthy();
  fireEvent.click(applyButton());
  expect(apply).toHaveBeenCalledOnce();
  expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ on: true, first: 50, last: 1178.6 });
});
