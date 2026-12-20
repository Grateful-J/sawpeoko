// How each piece of bought hardware goes in, for the "Hardware guide" pages at the front of Assembly sheets.pdf. One guide
// for each kind the project's cabinets take, in the order they are fitted. Every step is the maker's (or a trade source's)
// own, from docs/research/hardware-install-sources.md; a source is named in words, never by a research key. Pure: it reads
// the cabinets' assembly data and changes nothing.
import { faceFit } from "../../plugins/cabinet-generator/cabinet.js";
import type { Assembly } from "./assembly";
import type { Lengths } from "./units";

export type GuideId =
  | "confirmat"
  | "plates"
  | "runners"
  | "cups"
  | "locks"
  | "faces"
  | "drawers"
  | "doors"
  | "pulls"
  | "edgepull"
  | "tipon"
  | "latch"
  | "trash"
  | "spice"
  | "pins";

/** A drawing of the guide's own (guideDrawings.ts), or none. */
export type DrawingId = "locks" | "faces" | "hooks";

export interface HardwareGuide {
  id: GuideId;
  title: string;
  /** What it is and where it goes, in a line or two. */
  what: string;
  tools: string[];
  /** The screws, or what holds it. */
  screws: string[];
  steps: string[];
  /** What right looks like. */
  right: string[];
  /** Who says so, in words. */
  source: string;
  drawing: DrawingId | null;
}

const IN = 0.0254;

/** QuikDrawers sells its washer-head drawer-front screws in these lengths (docs/research/hardware-install-sources.md, 7). */
const FRONT_SCREWS = [1, 1.125, 1.25];
/** "pick a screw length that will penetrate to within 1/4" - 1/8" of the thickness of the drawer front" (the same page). */
const SHORT_OF_FACE: [number, number] = [0.25, 0.125];

const inches = (v: number) => {
  const whole = Math.floor(v + 1e-9);
  const eighths = Math.round((v - whole) * 8);
  const frac = eighths === 0 ? "" : eighths % 4 === 0 ? `${eighths / 4}/2` : eighths % 2 === 0 ? `${eighths / 2}/4` : `${eighths}/8`;
  return whole && frac ? `${whole} ${frac}` : whole ? `${whole}` : frac;
};

/** The box fronts' and faces' thicknesses (metres) of every drawer with an applied face: one pair a cabinet. */
export function facePairs(cabinets: readonly Assembly[]): { box: number; face: number }[] {
  const out: { box: number; face: number }[] = [];
  for (const a of cabinets) {
    if (a.error) continue;
    const thin = (name: string) => (a.fact.plan?.parts ?? []).filter((p) => p.name === name).map((p) => (p.finished ?? p.blank)[1]);
    const box = thin("Drawer sub-front");
    const face = thin("Drawer front");
    for (const b of new Set(box)) for (const f of new Set(face)) out.push({ box: b, face: f });
  }
  return out;
}

/** The face screws' length for these drawers: the QuikDrawers rule worked out on each box front and face. */
export function faceScrewText(pairs: readonly { box: number; face: number }[], L: Lengths): string {
  if (!pairs.length || pairs.some(({ box, face }) => !Number.isFinite(box + face) || box <= 0 || face <= 0))
    return "Measure each box front and finished face before choosing screws";
  const lo = Math.max(...pairs.map(({box, face}) => box + face - SHORT_OF_FACE[0] * IN));
  const hi = Math.min(...pairs.map(({box, face}) => box + face - SHORT_OF_FACE[1] * IN));
  const box = Math.max(...pairs.map(p => p.box));
  // Same tie break as Drawer screw test. A whole-mm approximation can pierce the safety margin.
  const len = FRONT_SCREWS.find(n => n * IN > box && n * IN >= lo - 1e-9 && n * IN <= hi + 1e-9);
  if (len) return L.short === "in" ? `#8 x ${inches(len)} in washer-head drawer-front screws` : `#8 washer-head drawer-front screws, ${+(len * 25.4).toFixed(3)} mm (${inches(len)} in)`;
  const min = Math.ceil(lo * 1e6) / 1000, max = Math.floor(hi * 1e6) / 1000;
  if (min <= max && min > box * 1000) return `#8 washer-head drawer-front screws, between ${min} and ${max} mm long`;
  return "Check each drawer separately. The screw must enter the face and stop 1/8 to 1/4 in short of the show side";
}

interface Found {
  items: string[];
  partNames: string[];
  pairs: { box: number; face: number }[];
  /** A cabinet with runners and hardware holes off: nothing is drilled for the runners' rear hooks. */
  hooksOff: boolean;
}

/** The hardware list's line for runner screws where no runner holes are drilled (hardware holes off, or inset fronts). */
const RUNNER_HOLES_OFF = /Runner screws for a pair of runners/;

const RUNNERS = /\b(TANDEM|MOVENTO)\b.* runners/;

function found(cabinets: readonly Assembly[]): Found {
  const ok = cabinets.filter((a) => !a.error);
  return {
    items: ok.flatMap((a) => a.hardware.map((h) => `${h.item} ${h.sku ?? ""}`)),
    partNames: ok.flatMap((a) => a.parts.map((p) => p.name)),
    pairs: facePairs(ok),
    hooksOff: ok.some((a) => !a.fact.sizes?.hardware && a.hardware.some((h) => RUNNERS.test(`${h.item} ${h.sku ?? ""}`))),
  };
}

const has = (f: Found, re: RegExp) => f.items.some((i) => re.test(i));

const BLUM_HINGE_KIT = "Blum's kit sheet for the CLIP top BLUMOTION 110° hinge (2025)";
const BLUM_HINGES = "Blum's Concealed hinges catalogue (2025)";
const BLUM_TANDEM = "Blum's TANDEM plus BLUMOTION drawer pages (2013)";
const BLUM_563H = "Blum's installation instructions for TANDEM plus BLUMOTION 563H (2013)";

/** The guides these cabinets need, in the order the hardware goes in. */
export function guidesFor(cabinets: readonly Assembly[], L: Lengths): HardwareGuide[] {
  const f = found(cabinets);
  const out: HardwareGuide[] = [];
  const europe = has(f, /\b(560H|760H)\b|T51\.1700|175L8100|609\.1700/);
  const hinges = has(f, /CLIP top/);
  const runners = has(f, RUNNERS);
  const locks = has(f, /locking device/i);

  if (has(f, /Confirmat/))
    out.push({
      id: "confirmat",
      title: "Confirmat screws",
      what: "Häfele 7 mm Confirmat screws hold the box together: through a side, into the edge of the panel it meets, in the holes the machine drilled.",
      tools: ["#3 Pozi driver bit", "Clamps"],
      screws: ["Häfele 7 mm Confirmat screws, 50 or 70 mm (264.44.190, 264.44.194), as the cabinet's hardware list says"],
      steps: ["Clamp the two panels in place, flush at the front.", "Drive each screw home with the #3 Pozi bit.", "Check the box is square before the last screws (the cabinet's own step says how)."],
      right: ["The joint is closed, with no gap.", "Each head sits flush."],
      source: "Häfele's catalogue: Confirmat 7 mm, 264.44.190 and 264.44.194, Pozi drive size 3. Häfele gives no spacing: the screws go where its dowels go.",
      drawing: null,
    });

  if (has(f, /mounting plate/i)) {
    out.push({
      id: "plates",
      title: "Hinge plates onto the sides",
      what: "For pre-bored overlay sides, check the 0 mm plate (173L8100) against both 5 mm holes, 37 mm from the finished front, 32 mm apart.",
      tools: ["#2 POZI driver (Blum: the tool that gets its screws fully tight)"],
      screws: ["For 173L8100 only: two Blum system screws, #7 x 14.5 mm (668.1450.EH)"],
      steps: [
        "No holes or inset door? Use the template, setback and fixings for your exact hinge and plate before proceeding.",
        "Turn the plate so the arrow on its top points to the cabinet's opening.",
        "Set its two screws in the two drilled holes.",
        "Drive them home with the POZI driver.",
      ],
      right: ["The plate lies flat on the side.", "Both screws are tight."],
      source: `${BLUM_HINGES}, pp. 48 and 86; ${BLUM_HINGE_KIT}, step 6.`,
      drawing: null,
    });
  }

  if (runners) {
    const holesOff = has(f, RUNNER_HOLES_OFF);
    const strips = f.partNames.some((n) => / strip$/i.test(n));
    out.push({
      id: "runners",
      title: "Drawer runners into the cabinet",
      what: holesOff ? "Blum TANDEM runners screw to the cabinet's sides." : "Blum TANDEM runners screw to the sides, in the 5 mm holes the machine drilled from 37 mm back.",
      tools: ["#2 POZI driver"],
      screws: ["Blum system screws, #6 x 11.5 mm (662.1150.HG), for the 5 mm holes", ...(holesOff ? ["Where no holes are drilled: the screws Blum's sheet gives"] : [])],
      steps: [
        ...(holesOff ? ["A cabinet with no runner holes (hardware holes off, or inset fronts): skip these steps and place its runners by Blum's sheet in the box."] : []),
        ...(strips ? ["Trays with runner strips: glue and screw the strips to the sides first (By hand, on the cabinet's first page)."] : []),
        "Set each runner on its holes, its front 3 mm (1/8 in) back from the cabinet's front edge.",
        "Drive screws in at least two of the runner's long holes. Both runners alike.",
        "Put the drawer in and look where its face sits.",
        "To move it in or out: drawer out, loosen the screws, slide the runner up to 4.5 mm (3/16 in) either way, tighten.",
        "When the face is right, drive the rest of the screws (Blum marks them with orange dots).",
        ...(europe ? ["Blum Europe runners (560H, 760H): follow Blum's own sheet in the box. These steps are Blum Inc.'s."] : []),
      ],
      right: ["Both runners at the same height and the same distance back.", "The face sits where you want it, front to back."],
      source: `${BLUM_563H}, pp. 4 and 6.`,
      drawing: null,
    });
  }

  if (hinges)
    out.push({
      id: "cups",
      title: "Hinges into the doors",
      what: "Blum CLIP top screw-on hinges: check for a 35 mm cup bore on the back. If missing, use the exact hinge template and verify depth on scrap first.",
      tools: ["Drill with a 1/8 in (3 mm) bit", "#2 Phillips or #2 POZI driver", "A square"],
      screws: ["#6 x 5/8 in deep-thread wood screws (Blum 606N or 606P), two a hinge"],
      steps: [
        "Lay the door face down. Set the hinge's cup in its hole.",
        "Square the hinge: its front edge parallel with the door's edge.",
        "Pre-drill its two screw holes, 1/8 in (3 mm), less than 5/8 in deep. Where the machine left small marks, drill on them.",
        "Drive the two screws.",
      ],
      right: ["The cup sits flat in its hole.", "The arm is square to the door's edge."],
      source: `${BLUM_HINGE_KIT}, steps 4 and 5; ${BLUM_HINGES}, p. 86.`,
      drawing: null,
    });

  if (locks)
    out.push({
      id: "locks",
      title: "Locking devices under each drawer box",
      what: "Blum T51.1901, one R and one L to a drawer. Each lies under the bottom in a front corner, and two screws go through its tab into the back of the box front. The machine cannot drill them: the holes are angled, and 2.5 mm is under its smallest bit.",
      tools: ["Blum T65.1600 drilling template", "2.5 mm bit in an extension chuck, set to bore 10 mm (13/32 in) deep"],
      screws: ["#6 x 5/8 in deep-thread wood screws (Blum 606N or 606P), two a device"],
      steps: [
        "Glue the box up first. Turn it upside down on the bench.",
        "Try each device in a front corner: it must lie flat on the bottom with its tab against the box front. R and L are mirror images; one fits each corner.",
        "Put the template into a front corner. Bore its two holes. Do the other corner.",
        "Lay the device in its corner and drive its two screws through the tab into the box front, at the template's angle: 75° from straight up, so nearly level. Never up into the bottom.",
        ...(europe ? ["Blum Europe devices (T51.1700.04, T51.7601): Blum's T65.1000.02 template and its sheet."] : []),
      ],
      right: ["The device lies flush on the bottom: Blum says it must.", "No screw tip shows through the bottom, or on the front of the box front."],
      source: `${BLUM_TANDEM}, p. 11; ${BLUM_563H}, p. 2.`,
      drawing: "locks",
    });

  const matched = cabinets.flatMap(a => {
    const s = a.fact.sizes;
    const fit = !a.error && s?.faceMount ? faceFit(s) : null;
    return fit && s ? [`${s.name} · #8 × ${+(fit.screw * 1000).toFixed(3)} mm washer heads`] : [];
  });
  const unbored = facePairs(cabinets.filter(a => !a.fact.sizes?.faceMount));
  const manual = unbored.length > 0;
  if (f.pairs.length)
    out.push({
      id: "faces",
      title: "Faces onto the drawer boxes",
      what: "The box front is part of the drawer. The finished face is the panel you see when it closes. Attach it from inside the box.",
      tools: ["Shims for the gaps between faces", ...(manual ? ["Scrap backing, clearance bit and depth stop for the pilot bit"] : [])],
      screws: [...matched, ...(manual ? [`Estimate only. ${faceScrewText(unbored, L)}`] : []), "Measure both parts and check how far the screw enters the face before buying."],
      steps: [
        "After the drawer slides freely, hold the face in position with shims. Check that it sits flat and clears its neighbors.",
        "Check the mounting method for your hardware. Keep screws clear of the bottom groove, locks and pull. Edge pulls attach only to the face.",
        ...(matched.length ? ["For CNC-matched fronts, fit the edge pull first. Pair each numbered face with its box. Start the listed washer-head screws loosely through the box into the existing blind pilots."] : []),
        ...(manual ? [
          (matched.length ? "On unbored pairs only, " : "For washer-head screws, ") + "make clearance holes through the box front only. Use scrap behind it. Check that the heads cover the holes after adjustment.",
          "With the face aligned, mark its back through the holes. Remove the face and drill shallow pilots to suit the screws.",
        ] : []),
        "Fasten from inside. Adjust the gaps and tighten.",
      ],
      right: ["The screw tips stay inside the face. The outside has no bulge.", "The drawer opens and closes without rubbing."],
      source: "Popular Woodworking, How to Install a Cabinet Drawer. QuikDrawers, Drawer Front Screws. The drawing shows direction only.",
      drawing: "faces",
    });

  if (runners)
    out.push({
      id: "drawers",
      title: "Drawers in, out and adjusted",
      what: `The hooks at the back of the runners go in the two 6 mm holes${f.hooksOff ? "" : " the machine drilled"} in the drawer's back. The locking devices catch at the front.`,
      tools: [...(f.hooksOff ? ["Blum T65.1600 drilling template and a 6 mm bit, for a drawer with hardware holes off"] : []), "None to adjust: every adjustment turns by hand"],
      screws: ["None"],
      steps: [
        ...(f.hooksOff ? ["A drawer with hardware holes off has no hook holes. Bore them with the template: 6 mm, 10 mm deep, 7 mm in from each side's inside face, 24 mm up from the bottom of the box."] : []),
        "Pull both runners all the way out.",
        "Set the drawer on them and push it closed. It catches on its own.",
        "Out: squeeze the orange handles under the front and lift the drawer out.",
        "Side: turn the side adjustment on both locking devices the same way, up to 1.5 mm (1/16 in). The face moves the way you turn.",
        "Then the rear side adjustment on each runner, to line the back up with the front.",
        "Height: press up on the locking device's tab and push it toward the back: up to 3 mm (1/8 in) higher.",
        "Tilt: turn the lever at the back of each runner. It lifts the back up to 5 mm (3/16 in) and tips the top of the face forward.",
      ],
      right: ["Even gaps around the face.", "The drawer closes softly all the way."],
      source: `${BLUM_TANDEM}, pp. 10 and 11; Blum's locking device pages (2012), p. 9; ${BLUM_563H}, p. 1.`,
      drawing: "hooks",
    });

  if (hinges)
    out.push({
      id: "doors",
      title: "Doors on, off and adjusted",
      what: "Each hinge clips onto its plate with no tools. Three screws on the hinge set the door.",
      tools: ["#2 POZI or #2 Phillips driver, to adjust"],
      screws: ["None"],
      steps: [
        "Line the hinge arm up with the centre of its plate.",
        "Touch the front of the arm to the plate first, then push the arm firmly until it clips. Every hinge of the door.",
        "Off: open the door all the way, pull the release lever, pull the hinge off the plate.",
        "Side: the front screw on the arm, ±2 mm.",
        "Height: the cam screw on the plate, up to ±3 mm on the 173L8100.",
        "Depth (the gap to the cabinet): the rear cam screw, +3 mm or −2 mm.",
        "A small, light door: switch the soft close off on one hinge, then close the door once.",
      ],
      right: ["The gaps between doors are even.", "Each door closes softly and fully."],
      source: `${BLUM_HINGE_KIT}, steps 7 and 8; ${BLUM_HINGES}, pp. 48 and 89.`,
      drawing: null,
    });

  // A Goldenwarm edge pull is a "Pull, Goldenwarm ..." row of its own, with its own guide below.
  if (f.items.some((i) => /^Pull screw|^Pull, |^Pull ·|knob/i.test(i) && !/Goldenwarm/.test(i)))
    out.push({
      id: "pulls",
      title: "Pulls and knobs",
      what: "Through-bolt pulls only. Check the front for through holes. Skip this guide for Goldenwarm edge pulls.",
      tools: ["#2 Phillips driver", "A drill bit the size of the screw's shank, for a drawer"],
      screws: ["The screws in the pull's box. A drawer's go through the face and the box front: check they reach the pull's thread"],
      steps: [
        "A door: screws from the back of the door into the pull.",
        "A drawer: put the pull on last, after the face is adjusted.",
        "Drill through the box front at the face's holes, the size of the screw's shank.",
        "Screws from inside the box, through both, into the pull.",
      ],
      right: ["The pull sits tight. No screw tip shows."],
      source: "Popular Woodworking, \"How to Install a Cabinet Drawer\" (2026).",
      drawing: null,
    });

  if (has(f, /Goldenwarm/))
    out.push({
      id: "edgepull",
      title: "Edge pulls (Goldenwarm)",
      what: "Two blind pilots per pull in the back of the finished front. Never through-drill for this pull.",
      tools: ["#2 Phillips driver"],
      screws: ["Check the actual screws through the flange. Both tips must stop inside the front."],
      steps: ["Match the flange to both rear pilots. Drawers use the top edge. Doors can use the top, bottom or opening edge.", "If pilots are missing, confirm the layout and depth on scrap first.", "Once the drawer is built, fit the pull. Hold the face against the box. Stop if the metal lip or screw heads keep it from sitting flat."],
      right: ["The pull sits tight on the edge.", "No screw tip shows on the face."],
      source: "Goldenwarm's product page; the pilot's place, size and depth are your own measurements, in Project setup.",
      drawing: null,
    });

  if (has(f, /TIP-ON/))
    out.push({
      id: "tipon",
      title: "Push to open (Blum TIP-ON)",
      what: "Unsprung hinges (70T3550.TL), a short adapter (956.1201) on the side opposite the hinges, and the magnetic TIP-ON (956.1004), which pushes the door open. Nothing for it is drilled by the machine.",
      tools: ["Drill", "#2 POZI or Phillips driver"],
      screws: ["#6 x 5/8 in wood screws (Blum 606N or 606P), two for the adapter", "The catch's screw, in the TIP-ON's box"],
      steps: [
        "Hang the door on its unsprung hinges first (Doors on).",
        "Screw the adapter to the side opposite the hinges, where you will press: its screws 20 mm and 37 mm back from the finished front edge. The adapter is its own template.",
        "Fit the TIP-ON in the adapter. It holds the door 2 mm off the cabinet.",
        "Mark the catch's place on the door from the fitted TIP-ON, then screw the catch on.",
        "Press the door: it opens. Push it shut: it stays.",
      ],
      right: ["The door opens with one press and closes flush."],
      source: "Blum's TIP-ON adapter specifications (US), p. 2; Blum's TIP-ON for doors, assembly pages.",
      drawing: null,
    });

  if (has(f, /Zenyoung/))
    out.push({
      id: "latch",
      title: "Push latches (Zenyoung)",
      what: "A push latch with its catch, one to each door that opens. Nothing for it is drilled by the machine.",
      tools: ["Drill", "#2 Phillips driver"],
      screws: ["The screws in the latch's kit"],
      steps: [
        "Set the latch's locator on the door's finished edge, on the side that opens. Mark and screw the latch on.",
        "Put the catch on the latch, peel its tape, and close the door on it. That places the catch.",
        "Screw the catch on.",
        "Try one door before you fit the rest.",
      ],
      right: ["A press opens the door; a push closes it and it holds."],
      source: "Zenyoung's installation pictures on its ten-pack listing.",
      drawing: null,
    });

  if (has(f, /4WCSC|4VLWCSC/)) {
    const full = has(f, /4WCSC-1550DM/) && !has(f, /4VLWCSC/);
    out.push({
      id: "trash",
      title: "Trash pull-out (Rev-A-Shelf)",
      what: "A wood frame on slides fixed to the cabinet floor, with brackets on the back of the front. Check the kit number before drilling.",
      tools: ["Drill", "#2 POZI or Phillips driver", "The template for this kit"],
      screws: ["The screws in the kit"],
      steps: full
        ? [
            "Fit the slides to the floor by the kit's Blum template, steps 1 to 6. If present, check the floor marks 37, 67, 499 and 529 mm back from the front edge, 282.8 mm apart.",
            "Set the frame on the slides as the sheet shows.",
            "Screw the door to the frame's brackets with the kit's screws. If present, check marks on the back of the door 72.4 mm and 301 mm up from the cabinet's floor.",
            "Drop the bin in.",
          ]
        : [
            "Match the full kit number on the box or order. The slides alone do not identify it. The 4VLWCSC and 4WCSC use different mounting holes.",
            "Hold sheets with unverified starter marks. A front strap match leaves the rear slots and door brackets unchecked.",
            "For Value Line, mark the adjustable door brackets from the fitted frame if the door is unmarked.",
            "Use the kit instructions for unmarked parts. Fit slides, frame and front before the bin.",
          ],
      right: ["The door closes flush.", "The bin slides out clear of the sides."],
      source: full ? "Rev-A-Shelf's instruction sheet I-4WCD-0511 and its drawing of the 4WCSC-1550DM-1; Blum's floor template for the slides." : "Rev-A-Shelf I-4VLWCSC-0926, pp. 1 and 2 for Value Line. Use the matching kit sheet for other models.",
      drawing: null,
    });
  }

  if (has(f, /Rev-A-Shelf two-tier spice/))
    out.push({
      id: "spice",
      title: "Spice pull-outs (Rev-A-Shelf)",
      what: "A two-tier rack on its own ball-bearing slides.",
      tools: ["Drill", "#2 Phillips driver"],
      screws: ["The screws in the kit"],
      steps: [
        "Before you screw it down, hold it in the opening: it must pull out clear of the door and the hinges.",
        "Follow the installation sheet in the box. No sheet for it was read here.",
      ],
      right: ["It slides out its full travel without touching the door or a hinge."],
      source: "Rev-A-Shelf's sheet in the box.",
      drawing: null,
    });

  if (has(f, /shelf pins/i))
    out.push({
      id: "pins",
      title: "Shelves on pins",
      what: "5 mm shelf pins in the holes the machine drilled, four to a shelf. Blum sells none: buy any 5 mm pin.",
      tools: ["None"],
      screws: ["Four 5 mm shelf pins a shelf"],
      steps: ["Push a pin into the same row of holes at each of the four corners.", "Set the shelf on them."],
      right: ["The shelf sits level and rocks on none of its pins."],
      source: "The holes are Blum's System 32 grid: 5 mm, 32 mm apart, 37 mm from the front (Blum's Process 32 drawing).",
      drawing: null,
    });

  return out;
}
