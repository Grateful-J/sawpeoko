// The words a by-hand piece's step gets, from the cabinet's own by-hand note (the planner's rows marked "Hand"), and null for a
// piece with no words here.
import { describe, expect, it } from "vitest";
import { handWords } from "./handWords";

const hand = (label: string, text: string, how = "Hand") => [label, text, "-", "-", how];

const RUNNER =
  "Glue and screw one to each side under every tray, flush with the side's front edge: bottoms 0 mm (0.000 in), 279.4 mm (11.000 in), " +
  "558.8 mm (22.000 in), 838.2 mm (33.000 in) up from the cabinet's floor. Screws shorter than the two thicknesses. They keep the trays " +
  "clear of the open hinges (Blum: 21.5 mm)";
const BLIND_STILE =
  "101.6 mm (4.000 in) wide, 23/32 in thick, 738.2 mm (29.063 in) tall, carcass plywood, grain up its height. Butted, nothing cut: stand " +
  "it on the bottom with its face flush with the carcass front, 401.6 mm (15.813 in) from the cabinet's left side, behind the blind panel. " +
  "Screw down through the front stretcher and up through the bottom into its ends; not drilled";
const BLIND_PANEL =
  "203.2 mm (8.000 in) x 771.5 mm (30.375 in) in door plywood, 23/32 in, fixed (no hinges, no holes), 3.2 mm (0.125 in) from the door's " +
  "edge: screw it to the blind stile from inside the cabinet";
const SINK =
  "A rail 15.9 mm (0.625 in) below the top on each side, on two posts: construction adhesive and screws, shorter than the two thicknesses. " +
  "Kohler asks the frame to hold 300 lb (136 kg)";
const END_PANEL =
  "Finished end in carcass plywood, 23/32 in: its front flush with the doors, down to the floor, over the toe kick. Screw it on from inside " +
  "the cabinet (1-1/8 in screws, as Decor Cabinets' installation guide does); not drilled, as no source gives a hole pattern";

describe("handWords", () => {
  it("a tray's runner strip: how it glues and screws on, and where its bottoms sit", () => {
    expect(handWords("Tray 1 left runner strip", [hand("Runner strip", RUNNER)])).toEqual([
      "Glue and screw one to each side under every tray, flush with the side's front edge.",
      "Their bottoms: 0 mm (0.000 in), 279.4 mm (11.000 in), 558.8 mm (22.000 in), 838.2 mm (33.000 in) up from the cabinet's floor.",
    ]);
  });

  it("a blind stile: where it stands, and what its screws go through", () => {
    expect(handWords("Blind stile", [hand("Blind stile", BLIND_STILE)])).toEqual([
      "Stand it on the bottom, 401.6 mm (15.813 in) from the cabinet's left side, its face flush with the carcass front.",
      "Screw into its ends: down through the front stretcher, up through the bottom.",
    ]);
  });

  it("a blind panel: screwed on from inside, with the gap to the door", () => {
    expect(handWords("Blind panel", [hand("Blind panel", BLIND_PANEL)])).toEqual([
      "Screw it to the blind stile from inside the cabinet.",
      "Leave 3.2 mm (0.125 in) between it and the door.",
    ]);
  });

  it("a sink's rails and posts: the rail's height from the top, and the sink tried first", () => {
    const rows = [hand("Sink support", SINK)];
    expect(handWords("Left sink rail", rows)).toEqual([
      "One on its two posts each side, 15.9 mm (0.625 in) below the top: construction adhesive and screws.",
      "Try the sink itself before you fix the rails.",
    ]);
    expect(handWords("Left sink posts", rows)).toEqual(["Two to each side, under where the rail goes: construction adhesive and screws."]);
  });

  it("a microwave's rails and side strips: one line each, with no note needed", () => {
    expect(handWords("Microwave rail", [])).toEqual(["Glue and screw each rail to the shelf it meets, its face flush with the carcass front."]);
    expect(handWords("Microwave side strip", [])).toEqual([
      "Glue and screw one to each side from inside the opening, its face flush with the carcass front.",
    ]);
  });

  it("the microwave side strip is not a runner strip", () => {
    expect(handWords("Microwave side strip", [hand("Runner strip", RUNNER)])).toEqual([
      "Glue and screw one to each side from inside the opening, its face flush with the carcass front.",
    ]);
  });

  it("an end panel: its front flush with the doors, and the screws from inside", () => {
    expect(handWords("Left end panel", [hand("Left end panel", END_PANEL)])).toEqual([
      "Clamp it on, its front flush with the doors.",
      "Screw it on from inside the cabinet, 1 1/8 in screws.",
    ]);
  });

  it("does not invent an alignment when an end panel has no usable note", () => {
    expect(handWords("Left end panel", [])).toBeNull();
  });

  it("a toe kick skin: glued and pinned in front of the toe kick, scribed to the floor", () => {
    expect(handWords("Toe kick skin", [])).toEqual(["In front of the toe kick: glue it, and pin or screw it from behind.", "Scribe it to the floor as needed."]);
  });

  it("a row that is not Hand is ignored", () => {
    expect(handWords("Tray 1 left runner strip", [hand("Runner strip", RUNNER, "CNC")])).toEqual([
      "Glue and screw one to each side under every tray, flush with the side's front edge.",
    ]);
  });

  it("a piece with no words here is null", () => {
    expect(handWords("Shelf", [hand("Shelf", "anything")])).toBeNull();
  });

  it("with no note, a blind stile gets the two fallback lines", () => {
    expect(handWords("Blind stile", [])).toEqual([
      "Stand it on the bottom behind the blind panel, its face flush with the carcass front.",
      "Screw into its ends: down through the top, up through the bottom.",
    ]);
  });
});

describe("the planner's own piece names", () => {
  // As cabinet.js names them: a tray's strips by tray and side, a sink's posts by number, a microwave's rails and strips by where they are.
  it("a tray's strip gets the runner strip's words", () => {
    expect(handWords("Tray 1 left strip", [])).toEqual(handWords("Tray 1 left runner strip", []));
    expect(handWords("Tray 4 right strip", [])?.[0]).toBe("Glue and screw one to each side under every tray, flush with the side's front edge.");
  });
  it("a numbered sink post, a microwave rail and a microwave side strip get their words", () => {
    expect(handWords("Left sink post 1", [])).toEqual(["Two to each side, under where the rail goes: construction adhesive and screws."]);
    expect(handWords("Right sink post 2", [])).toEqual(handWords("Left sink post 1", []));
    expect(handWords("Microwave rail, top", [])).toEqual(["Glue and screw each rail to the shelf it meets, its face flush with the carcass front."]);
    expect(handWords("Microwave rail, bottom", [])).toEqual(handWords("Microwave rail, top", []));
    expect(handWords("Microwave side strip, left", [])).toEqual(["Glue and screw one to each side from inside the opening, its face flush with the carcass front."]);
  });
  it("a shelf, a side and a drawer's parts get none", () => {
    for (const n of ["Shelf", "Left side", "Drawer 1 left side", "Tray 1 left side", "Toe kick"]) expect(handWords(n, []), n).toBeNull();
  });
});

describe.each([
  ["Blind stile", BLIND_STILE],
  ["Blind panel", BLIND_PANEL],
])("the note for %s", (label, text) => {
  it("is read from the Hand rows only", () => {
    expect(handWords(label, [hand(label, text, "CNC")])).toEqual(handWords(label, []));
  });
});
