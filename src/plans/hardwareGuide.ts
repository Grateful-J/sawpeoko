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
      what: "Häfele 7 mm Confirmat screws, in the holes the machine drilled: through a side, into the edge of the panel it meets.",
      tools: ["#3 Pozi bit", "Clamps"],
      screws: ["Häfele Confirmat 7 mm, 50 or 70 mm (264.44.190, 264.44.194)"],
      steps: ["Clamp the panels flush at the front.", "Drive each screw home.", "Check square before the last screws."],
      right: ["No gap at the joint.", "Heads flush."],
      source: "Häfele's catalogue: Confirmat 7 mm, 264.44.190 and 264.44.194, Pozi drive size 3. Häfele gives no spacing: the screws go where its dowels go.",
      drawing: null,
    });

  if (has(f, /mounting plate/i)) {
    out.push({
      id: "plates",
      title: "Hinge plates onto the sides",
      what: "Blum 173L8100 plate, in the two 5 mm holes 37 mm from the finished front, 32 mm apart. No holes, or an inset door: use Blum's template for your hinge and plate first.",
      tools: ["#2 POZI driver"],
      screws: ["Blum system screws, #7 x 14.5 mm (668.1450.EH), two a plate"],
      steps: ["Arrow on the plate toward the opening.", "Its two screws in the two holes.", "Drive them tight."],
      right: ["Plate flat on the side.", "Both screws tight."],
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
      what: (holesOff ? "Blum TANDEM runners screw to the cabinet's sides. No runner holes (hardware holes off, or inset fronts): place the runners by Blum's sheet in the box." : "Blum TANDEM runners, in the 5 mm holes the machine drilled from 37 mm back.") + " To move a drawer in or out later: loosen the screws and slide the runner, up to 4.5 mm (3/16 in)." + (europe ? " Blum Europe runners (560H, 760H): follow Blum's own sheet in the box." : ""),
      tools: ["#2 POZI driver"],
      screws: ["Blum system screws, #6 x 11.5 mm (662.1150.HG)", ...(holesOff ? ["Where no holes are drilled: the screws Blum's sheet gives"] : [])],
      steps: [
        ...(strips ? ["Trays: glue and screw the runner strips to the sides first."] : []),
        "Runner on its holes, 3 mm (1/8 in) back from the front.",
        "Two screws in the long holes. Both runners alike.",
        "Try the drawer: is the face where you want it?",
        "Then drive the rest of the screws.",
      ],
      right: ["Both runners level, equally far back."],
      source: `${BLUM_563H}, pp. 4 and 6.`,
      drawing: null,
    });
  }

  if (hinges)
    out.push({
      id: "cups",
      title: "Hinges into the doors",
      what: "Blum CLIP top screw-on hinge, in the 35 mm cup on the back of the door. No cup: use the exact hinge template and try the depth on scrap first.",
      tools: ["Drill, 1/8 in (3 mm) bit", "#2 driver", "Square"],
      screws: ["Blum 606N or 606P wood screws, #6 x 5/8 in, two a hinge"],
      steps: ["Door face down. Cup in its hole.", "Square the hinge to the door's edge.", "Pre-drill on the two marks, under 5/8 in deep.", "Drive the two screws."],
      right: ["Cup flat in its hole.", "Arm square to the edge."],
      source: `${BLUM_HINGE_KIT}, steps 4 and 5; ${BLUM_HINGES}, p. 86.`,
      drawing: null,
    });

  if (locks)
    out.push({
      id: "locks",
      title: "Locking devices under each drawer box",
      what: "Blum T51.1901, one R and one L a drawer, under the bottom in each front corner; they are mirror images. The machine cannot drill for them: the holes are angled, and 2.5 mm is under its smallest bit." + (europe ? " Blum Europe devices (T51.1700.04, T51.7601): Blum's T65.1000.02 template and its sheet." : ""),
      tools: ["Blum T65.1600 template", "2.5 mm bit, set to 10 mm (13/32 in) deep"],
      screws: ["Blum 606N or 606P wood screws, #6 x 5/8 in, two a device"],
      steps: ["Glue the box up. Turn it upside down.", "Template in a front corner. Bore its two holes.", "Device in the corner, its tab against the box front.", "Two screws through the tab into the box front, nearly level.", "Never up into the bottom."],
      right: ["Device flat on the bottom.", "No screw tip shows."],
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
      what: "The box front is part of the drawer; the finished face is the panel you see. It is screwed on from inside the box." + (matched.length ? " A face the machine drilled has its number: it goes on the box with the same number, and the listed washer-head screws go through the box's holes into the face's blind pilots." : "") + " Keep screws clear of the bottom groove, the locking devices and the pull. Measure both parts and check how far the screw enters the face before buying.",
      tools: ["Shims", ...(manual ? ["Scrap backing, clearance bit, pilot bit with a depth stop"] : [])],
      screws: [...matched, ...(manual ? [`Estimate only. ${faceScrewText(unbored, L)}`] : [])],
      steps: [
        ...(matched.length ? ["Fit the edge pull to the face first."] : []),
        "Drawer sliding freely. Hold the face on with shims.",
        ...(manual ? [(matched.length ? "Faces with no holes: drill" : "Drill") + " through the box front only, scrap behind.", "Mark the face through the holes. Face off, drill shallow pilots."] : []),
        matched.length ? "Screws from inside, into the face's pilots. Set the gaps. Tighten." : "Screw on from inside. Set the gaps. Tighten.",
      ],
      right: ["No bulge on the face.", "The drawer runs without rubbing."],
      source: "Popular Woodworking, How to Install a Cabinet Drawer. QuikDrawers, Drawer Front Screws. The drawing shows direction only.",
      drawing: "faces",
    });

  if (runners)
    out.push({
      id: "drawers",
      title: "Drawers in, out and adjusted",
      what: `The hooks at the back of the runners go in the two 6 mm holes${f.hooksOff ? "" : " the machine drilled"} in the drawer's back; the locking devices catch at the front. Everything adjusts by hand: side up to 1.5 mm (1/16 in), then the rear side adjustment on each runner to line the back up with the front; height up to 3 mm (1/8 in); tilt up to 5 mm (3/16 in) at the back.` + (f.hooksOff ? " A drawer with hardware holes off has no hook holes: bore them with the template, 6 mm, 10 mm deep, 7 mm in from each side's inside face, 24 mm up from the bottom of the box." : ""),
      tools: [...(f.hooksOff ? ["Blum T65.1600 template and a 6 mm bit"] : []), "None"],
      screws: ["None"],
      steps: ["In: runners out, drawer on, push shut. It catches.", "Out: squeeze the orange handles and lift.", "Side: turn both locking devices the same way.", "Height: press the device's tab up and push it back.", "Tilt: the lever behind each runner."],
      right: ["Even gaps round the face.", "Closes softly, all the way."],
      source: `${BLUM_TANDEM}, pp. 10 and 11; Blum's locking device pages (2012), p. 9; ${BLUM_563H}, p. 1.`,
      drawing: "hooks",
    });

  if (hinges)
    out.push({
      id: "doors",
      title: "Doors on, off and adjusted",
      what: "Each hinge clips onto its plate with no tools. Three screws set the door: side ±2 mm, height up to ±3 mm on the 173L8100, depth +3 mm or −2 mm. A small, light door: switch the soft close off on one hinge, then close the door once.",
      tools: ["#2 driver, to adjust"],
      screws: ["None"],
      steps: ["On: front of the arm to the plate, push until it clips.", "Off: door open, pull the release lever.", "Side: the front screw on the arm.", "Height: the cam screw on the plate.", "Depth: the rear cam screw."],
      right: ["Even gaps between doors.", "Each closes softly and fully."],
      source: `${BLUM_HINGE_KIT}, steps 7 and 8; ${BLUM_HINGES}, pp. 48 and 89.`,
      drawing: null,
    });

  // A Goldenwarm edge pull is a "Pull, Goldenwarm ..." row of its own, with its own guide below.
  if (f.items.some((i) => /^Pull screw|^Pull, |^Pull ·|knob/i.test(i) && !/Goldenwarm/.test(i)))
    out.push({
      id: "pulls",
      title: "Pulls and knobs",
      what: "Pulls and knobs that bolt through the front. Not for Goldenwarm edge pulls. A drawer's screws go through the face and the box front: check they reach the pull's thread.",
      tools: ["#2 Phillips driver", "Drill bit the size of the screw's shank"],
      screws: ["The screws in the pull's box"],
      steps: ["Door: screws from the back, into the pull.", "Drawer: pull on last, after the face is set.", "Drill through the box front at the face's holes.", "Screws from inside the box, into the pull."],
      right: ["Pull tight. No screw tip shows."],
      source: "Popular Woodworking, \"How to Install a Cabinet Drawer\" (2026).",
      drawing: null,
    });

  if (has(f, /Goldenwarm/))
    out.push({
      id: "edgepull",
      title: "Edge pulls (Goldenwarm)",
      what: "Two blind pilots a pull in the back of the finished front. Never drill through for this pull. No pilots: set the layout and depth on scrap first.",
      tools: ["#2 Phillips driver"],
      screws: ["The pull's own screws: check both tips stop inside the front"],
      steps: ["Short leg on the back, handle on the outside.", "Drawer: on the top edge. Door: top, bottom or opening edge.", "Leg on its two pilots. Drive both screws.", "Hold the face to the box: it must sit flat."],
      right: ["Pull tight on the edge.", "No screw tip shows."],
      source: "Goldenwarm's product page; the pilot's place, size and depth are your own measurements, in Project setup.",
      drawing: null,
    });

  if (has(f, /TIP-ON/))
    out.push({
      id: "tipon",
      title: "Push to open (Blum TIP-ON)",
      what: "Blum TIP-ON pushes the door open: unsprung hinges (70T3550.TL), a short adapter (956.1201) on the side opposite the hinges, and the magnetic TIP-ON (956.1004) in it. Nothing for it is drilled by the machine. The adapter is its own template: its screws are 20 mm and 37 mm back from the finished front edge. Fitted, it holds the door 2 mm off the cabinet.",
      tools: ["Drill", "#2 driver"],
      screws: ["Blum 606N or 606P wood screws, #6 x 5/8 in, two for the adapter", "The catch's screw, in the TIP-ON's box"],
      steps: ["Hang the door on its hinges first.", "Screw the adapter on, opposite the hinges.", "TIP-ON into the adapter.", "Mark the catch on the door from it. Screw it on."],
      right: ["One press opens. Closes flush."],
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
      steps: ["Latch on the door's opening edge. Mark it, screw it on.", "Catch on the latch, tape off, close the door.", "Screw the catch where it stuck.", "Try one door before the rest."],
      right: ["A press opens it.", "A push closes it."],
      source: "Zenyoung's installation pictures on its ten-pack listing.",
      drawing: null,
    });

  if (has(f, /4WCSC|4VLWCSC/)) {
    const full = has(f, /4WCSC-1550DM/) && !has(f, /4VLWCSC/);
    out.push({
      id: "trash",
      title: "Trash pull-out (Rev-A-Shelf)",
      what: full
        ? "A wood frame on slides fixed to the cabinet floor, with brackets on the back of the front. Check the kit number before drilling. Floor marks, if present: 37, 67, 499 and 529 mm back from the front edge, 282.8 mm apart. Marks on the back of the door, if present: 72.4 mm and 301 mm up from the cabinet's floor."
        : "A wood frame on slides fixed to the cabinet floor, with brackets on the back of the front. The 4VLWCSC and 4WCSC use different mounting holes, and the slides alone do not say which you have. A front strap that matches leaves the rear slots and door brackets unchecked.",
      tools: ["Drill", "#2 driver", "The template for this kit"],
      screws: ["The screws in the kit"],
      steps: full
        ? ["Slides to the floor by the kit's template.", "Frame onto the slides.", "Door onto the frame's brackets.", "Bin in."]
        : ["Match the full kit number on the box.", "Hold any sheet whose marks you have not checked.", "Slides, frame, then the front. Bin last.", "No marks on the door: mark its brackets from the fitted frame."],
      right: ["Door closes flush.", "Bin slides clear of the sides."],
      source: full ? "Rev-A-Shelf's instruction sheet I-4WCD-0511 and its drawing of the 4WCSC-1550DM-1; Blum's floor template for the slides." : "Rev-A-Shelf I-4VLWCSC-0926, pp. 1 and 2 for Value Line. Use the matching kit sheet for other models.",
      drawing: null,
    });
  }

  if (has(f, /Rev-A-Shelf two-tier spice/))
    out.push({
      id: "spice",
      title: "Spice pull-outs (Rev-A-Shelf)",
      what: "A two-tier rack on its own ball-bearing slides. No sheet for it was read here: follow the one in the box.",
      tools: ["Drill", "#2 Phillips driver"],
      screws: ["The screws in the kit"],
      steps: ["Hold it in the opening: it must clear the door and hinges.", "Fit it by the sheet in the box."],
      right: ["Full travel, touching nothing."],
      source: "Rev-A-Shelf's sheet in the box.",
      drawing: null,
    });

  if (has(f, /Hillman ¼″ nickel shelf pins/i))
    out.push({
      id: "pins",
      title: "Shelves on pins",
      what: has(f, /5 mm shelf pins/i)
        ? "Match each cabinet to its shelf pins. Use 5 mm pins in 5 mm holes. Test the larger pins in a matching scrap bore first."
        : "Match the selected bore on scrap first. Seat each pin by hand in the 10 mm deep hole.",
      tools: ["None"],
      screws: ["Four matching pins per shelf"],
      steps: ["Use the same row at all four corners.", "Seat each pin flush and fit the shelf."],
      right: ["Shelf level, no rock."],
      source: "Hillman 881486 calls for a ¼″ hole. The 6.25 mm shop trial is for pins measured at 6.20 mm.",
      drawing: null,
    });
  else if (has(f, /shelf pins/i))
    out.push({
      id: "pins",
      title: "Shelves on pins",
      what: "5 mm shelf pins in the holes the machine drilled, four a shelf. Blum sells none: any 5 mm pin.",
      tools: ["None"],
      screws: ["Four 5 mm shelf pins a shelf"],
      steps: ["A pin in the same row at all four corners.", "Shelf on."],
      right: ["Shelf level, no rock."],
      source: "The holes are Blum's System 32 grid: 5 mm, 32 mm apart, 37 mm from the front (Blum's Process 32 drawing).",
      drawing: null,
    });

  return out;
}
