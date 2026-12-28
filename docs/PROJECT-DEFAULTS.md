# Project defaults

What Project setup (`src/cam/project.ts`, the dialog in `src/components/ProjectSetupDialog.tsx`)
holds for the cabinet plugin, where it is stored, and who reads it. Nothing is assumed: a
thickness nobody typed stays empty and nothing is cut from it.

## Set up once

Open **Project setup** from the empty model or the Shop menu. You can jump straight to any step.

1. **Shop** sets a default cut order on this device. Stock order keeps the existing sequence. Group carcasses, Lowers first and Uppers first reorder whole sheets and boards. In **Nesting**, pick a particular run or cabinet for this job. If the selected group is unavailable or the nest is incomplete, the list uses stock order.
2. **Router** sets hold-down, cut-through allowance, chip and narrow-part warnings, labels and DXF layers. Choose VFD spindle to use the speed in the cutting program. Project setup preserves valid saved speeds and offers a reset for invalid ones. See [Carbide 3D’s guide](https://guides.carbide3d.com/65mm-vfd-er16/).
3. **Stock** sets measured thicknesses for laminated and unlaminated carcasses, drawer boxes, and the shared backs and drawer bottoms. When the four measurements match ¾, ¾, ½ and ¼ in, fill them together in an empty setup. These are starting sizes supplied by the shop. Check finished stock with calipers first. Leave unused fields blank. The first sheet starts new cabinets. Pick the other sheet in Materials on the cabinet. Named carcass finishes close enough to tie on thickness get separate CNC stock assignments. Choose the default material for feeds and exceptions by sheet name here. Check the material again after renaming a sheet.
4. **Bits** shows automatic outline selection first. For measured CNC jobs the planner weighs cutting time and bit changes across sheets. Turn it off to prefer the selected outline bit where safe. **Bit overrides** also sets dado, narrow groove and hole cutters. Check the bits in hand.
5. **Cabinets** sets heights and shared construction choices. Full overlay covers the box edges. Inset sits inside the opening and leaves the edges visible. Pick **None** for bare edges, **Edge banding** for measured tape, **Laminate faces** for sheet laminate or leave edges to each cabinet. Edge banding is separate from laminate facing and creates no ladder skin. The optional `edgeBand` field is false for bare edges or stores the band name and measured thickness in metres. Without this field, legacy projects keep their existing behavior.
6. **Check** shows the measurements, exceptions to the default material, hold-down warnings and cabinet choices. Each edit link goes to its own step. **Apply** saves the choices. **Cancel** discards the draft. Existing cabinet dimensions stay as drawn.

**A file that has its own project** (`withFileProject`): the dialog opens on the file's sheets, base, heights, edges, pulls and shared fronts, and on the sheet size in its stock. The machine, head, bits, grain and cut order are this computer's. The line at the top says so. Apply on an untouched dialog writes back what the file had.

**Thicknesses are looked at as they are typed** (`src/cam/stockNotes.ts`). One more than 3/32 in from every size sold (1/4, 3/8, 1/2, 5/8, 3/4, 1 in) is asked about. The 3/32 in is a starting value: room for thin plywood and for a laminate on both faces. When moving the decimal point, or reading it in the other units, gives a sheet of that kind, one button puts that in. Two digits the wrong way round get no button: measure again. A line never stops Apply.

The cut order is an optional `cutOrder` in the setup on the device. CNC preferences use the same local settings as **CNC setup** and **Check Carbide Create file**. They apply across models on this device. An open file is checked again on Apply. The model keeps the sheet library and cabinet settings described below.

**Parts held by** starts at **Tabs**. It puts tabs in the Carbide Create files ([Holding tabs](HOLDING-TABS.md)) and makes missing tabs a problem in the checker. A DXF has none: add them in Carbide Create. **Onion skin** flags outlines that cut through, and the automatic .c2d writer blocks enabled through profiles: use the DXF and set up the skin in Carbide Create, or finish on the saw. See [demo files for tabs and spindle](CAM-CARBIDE-CREATE.md#demo-files-for-tabs-and-spindle).

## What the project holds

- **Carcass sheets**: the main one (`carcassName`, thickness `thickness.carcass`) and up to 3 more
  (`moreCarcass`: a required, unique name and a caliper thickness each). Laminated and plain
  3/4 in do not measure the same, so each is its own sheet in the stock library, named
  `<footprint> sheet, <nominal> (<name>)`, for example `4 x 4 sheet, 3/4 (Baltic birch)`. A main
  sheet with no name keeps its old name, `4 x 4 sheet, 3/4`.
- **Grain** (`grain`): one answer for every sheet. `"free"`: every sheet in Stock has grain `"none"`,
  measured here or not, and **Share sheets** is turned on, so parts turn to fit and materials on one
  stock share its sheets. `"length"`: every sheet has its grain back; Share sheets stays as it is.
  Absent (a setup kept from before): the boxes below decide, as they did. `defaultSetup()` has none;
  this fork's `shopSetup()` starts on `"free"`. The laminate's own No grain box is apart from it.
- **No grain** (`carcassNoGrain` for the main sheet, `noGrain` on each extra one; off to start,
  absent in answers from before, which read as off). A laminate both sides has no grain: its parts
  may turn 90 degrees when nested. Ticked, `stockPlan` sets the sheet's stock to grain `"none"` on
  each footprint (the CNC's, and 4 x 8 with the track saw). Not ticked, the sheet keeps the grain it
  has. `cabinetProject` does not carry it: the cabinet plugin does not read grain.
- **Base**: `"toekick"` (each cabinet says) or `"frame"` (no toe kicks, every row on a ladder base).
  `defaultSetup()` starts on `"toekick"` and a setup kept on the device is read as it was saved.
  This fork's `shopSetup()`, what the dialog opens with when nothing is kept, starts on `"frame"`
  (the shop builds no toe kicks) with the track saw on, grain free; the heights stay unset.
- **Facing**: laminate on the plywood edges instead of edge banding: its measured thickness
  (0.1 mm to 6.35 mm, the plugin's limits for a measured band) and a name (default "Laminate").
  `null` when each cabinet says how its edges are done. A facing not yet measured is `null` here.
  **Comes as** says whether it is a roll for the edges or sheets you cut and glue on. For sheets
  ([LAMINATE.md](LAMINATE.md)): the sheet's size (starts at 4 x 10 ft), how much larger each piece is
  cut (starts at 1/2 in, what Wilsonart says), both faces of the doors and drawer faces or edges only,
  what goes under the uppers (the same laminate, another one, or nothing), and whether a piece may turn
  on the sheet.
- **Pulls** live under Shop. Tick **Same pulls on every cabinet**, then pick a style for each of four places: upper doors, upper drawers, lower doors and lower drawers. Styles are bar, arch, knob, cup (drawers), the Goldenwarm edge pull, holes only, and none. Type how far apart the holes are and pick one finish. **Same on all four** copies the upper doors' pick. Tall cabinets take the lower ones.
- The pulls are drawn on their holes. They are bought, so they are never in the cut list, and the shopping list names the style, finish and hole spacing. How thick or deep one looks is drawn by eye. Only the holes are cut, and those are the sizes typed here.
- **Where they sit** is folded: the pull hole, how far from a door's end and edge, drawer pulls centered or near the top, the width a drawer takes two pulls from, and saved pulls.
- New cabinets take them. **Use the project's pulls** changes the selected cabinet, and **Use the project's pulls on … cabinets** changes every one that is off, in one undo step. For one cabinet, open **3 · Fronts and pulls** and set **Pulls** to **This cabinet's own**. It is then left alone.
- **Edge pull · Goldenwarm** needs three sizes measured in your stock: from the finished edge to the rear screw's center, the pilot's diameter and its blind depth. Add a unit such as `mm` in an inch document. Check the front and back in **Cuts & holes** before machining. A front with hardware drilling turned off needs it on for the pilots.
- A project saved before there were styles shows as **Holes only** (or the edge pull) and cuts what it did until you change it.
- **Every cabinet** (`shared`), under Cabinets: fronts (full overlay or inset), the gap between them, hinges (soft close or self-closing) and shelves (on pins or fixed). Each starts at **Each cabinet says**. New cabinets take what is set. **Use the project's settings on … cabinets** changes the ones made before, in one undo step. One of these changed by hand on a cabinet is that cabinet's own, and is left alone.
  - Blind corners, farmhouse sinks and cabinets in sections take full overlay fronts only, so they keep them. Push-to-open hinges, shelf slots and a spice rack's shelves stay as the cabinet has them.
  - Inset drawer fronts sit inside the box, so a runner of the same length needs a deeper cabinet. The panel says so when one does not fit.
- **The first cabinet** of a project, or of a file just opened, starts on these sheets as the ones after it do (`fitDraft` in the plugin's nextdraft.js): the main sheet, or the one of the name picked in Materials, as the project measures it.
- **Drawer box and back** thicknesses (`null`: the project has none).
- **Sizes to 1/32 in** (`shopSizes`, on to start; a setup saved before reads as on). New cabinets
  take the cabinet's Shop sizes (`shopStep`: 1/32 in, 1 mm in a metric document): every part a
  person measures on a whole step, rounded down by letting the planner's gaps grow, never shrink.
  `cabinetProject` writes `shop: true`; the plugin's `readProject(raw, metric)` turns it into
  `shopStep`, `nextDraft` gives it to new cabinets, and **Rows and base frames** lists the cabinets
  without it as one line with one button ("Sizes to 1/32 in: all 7"). Off: nothing is written, and
  cabinets keep the exact sizes. Why 1/32 in: [research/shop-tolerance-sources.md](research/shop-tolerance-sources.md).
- **Heights** (`heights`, `null`: not used; Cabinets step, "Set the heights"). Metres, from the
  floor: `ceiling`, `ceilingGap` (uppers and tall cabinets stop this far below the ceiling),
  `counter` (the finished top), `counterThickness` (the slab), `ladder` (the ladder base's height,
  the default for every row), `ladderStock` (`"lumber"` or `"plywood"`), `upperBottom` (the
  uppers' bottoms). Starting values: 96 in, 3 in, 36 in, 30 mm, 3 1/2 in (a 2x4 on edge), lumber,
  54 in; metric 2440, 75, 915, 30, 89, 1370 mm. The 3 cm slab and the 18 in above the counter are
  starting values, to be confirmed against the slab bought.

### The arithmetic

`heightsOf(h, base, grid)` (src/cam/project.ts) is the one place on the app side; the cabinet
panel (`project.js`) and the room (`room.js`) round the same way. Each box is rounded **down** to
`grid` (`heightGrid`: 1/16 in, 1 mm in a metric document; 0 rounds nothing), so the counter or the
ceiling line is at most a step above the boxes and a shim takes it up. Worked numbers (ceiling
96 in, gap 3 in, counter 36 in, slab 30 mm, ladder 3.5 in, uppers from 54 in, ladder base):

| | Rule | Exact | On the 1/16 in grid |
|---|---|---|---|
| `baseBox` | `counter - counterThickness - ladder` on a ladder base, else without the ladder (a toe-kick cabinet's height includes its kick), rounded down | 31.3189 in | 31 5/16 in |
| `cabinetTop` | the ladder (on a ladder base) plus `baseBox` | 34.8189 in | 34 13/16 in |
| `upperTop` | `ceiling - ceilingGap` (not rounded: the line nothing goes over) | 93 in | 93 in |
| `upperHeight` | `upperTop - upperBottom`, rounded down | 39 in | 39 in |
| `tallBox` | `upperTop - ladder` on a ladder base, else `upperTop`, rounded down | 89.5 in | 89 1/2 in |

Apply is refused when: a value is not more than 0; `ceilingGap` is not less than `ceiling`;
`upperBottom` is not above `counter`; `upperHeight` is not more than 0; `baseBox` is under 12 in
(305 mm); `counterThickness` is over 4 in. `readSetup` makes anything else `null`.

An upper hung more than 1/2 in (a starting value) above `upperBottom` is over something: a refrigerator, a hood, a window.
Its height is its own, so **Differs from Project setup** does not list it (`hungHigher` in differ.js).

## Where it is stored

`cabinetProject(setup)` (src/cam/project.ts) is plain JSON, in metres:

```ts
interface CabinetProject {
  v: 1;
  stocks: { name: string; thickness: number }[]; // main sheet first; name "" = unnamed main sheet
  base: "toekick" | "frame";
  facing: {
    thickness: number;
    name: string;
    sheets?: { // absent: a roll, by the metre
      width: number; length: number; extra: number; noGrain: boolean; fronts: boolean;
      under: "none" | "same" | "other"; underName?: string; underThickness?: number;
    };
  } | null;
  box: number | null;
  back: number | null;
  heights: ProjectHeights | null; // as above; null when not used
}
```

`stocks` is `[]` when the main carcass thickness is not typed. Every entry has a thickness and
every extra sheet a name. Project setup's **Apply** writes the same object, key `project`, in two
places for the cabinet plugin (`com.sawhorse3d.cabinet-generator`) and the same two for the room
plugin (`com.sawhorse3d.room-layout`, so `heights` reaches both; each is reloaded if enabled):

| Store | How the plugin reads it | Used for |
|---|---|---|
| App store (localStorage) | `storage.app.get("project")` | A new document starts from it. |
| Document store (in the .shz, `plugin-data.json`) | `storage.document.get("project")` | The project this document was built under. Saved and opened with the file; New clears it. |

**A new document** (File > New, Close, and the one the app opens with) starts on Project setup's sheets, sheet size, spacing and 2x4s (`src/cam/newFile.ts`), with nothing to undo, and carries the project. With nothing set up it has 4 x 4 sheets at 23/32, 15/32 and 7/32 in (18, 12 and 6 mm in a metric file), the thicknesses the cabinet panel draws with. These are starting values: the first cut file asks **Measured with calipers?** Applying Project setup to it takes over a sheet still at its starting thickness, however far off yours is.

Absent (`null`) when Apply has never run: the plugin behaves as before. The document store is
written from the app, not by the plugin, so a plugin must read it and never assume it is
current: Apply in one document does not update other open documents, and a plugin may write its
own copy back.

**Marked changed?** Nothing marks a plugin's document store as changed (`DocStore.set` has no
hook, and the unsaved-changes mark follows the kernel's log length). Apply always sends a stock
batch to the kernel (it ends with `set_nest_settings`), so the document is unsaved after Apply;
the store is written in the same step, before any save can read it.

## What each consumer does

- **Stock library and nesting** (`stockPlan`): one sheet per carcass sheet at the CNC's footprint
  (and 4 x 8 with the track saw), set to its caliper thickness. An existing sheet within 1.5 mm is
  renamed and retuned, not duplicated; two carcass sheets never claim the same one. A sheet ticked
  No grain is grain `"none"`; the summary line says so. With one **Grain** answer, the sheets not
  measured here change too, counted in one line.
- **Cabinet panel, new cabinets** (`cabinetDraft`, app store key `sizes`): as before
  (`thickness`, `frontThickness`, `drawerThickness`, `backThickness`, `bit`), and `stock`, the main
  carcass sheet's name, when it has one. The cabinet panel starts each later new cabinet from the
  project again, not from the last cabinet (`nextdraft.js`): its sheet and name, thicknesses, ladder
  base, height for its kind, pulls and facing come from the project; only the last cabinet's size,
  layout, shelves, drawers, doors and hinge side carry over. The first one, and one being set up when
  the project changes, is fitted to the project's base, height and size step once (`fitDraft`); a
  typed height is kept. With a facing it also
  sets edge banding to a measured band: `band: true`, `bandCount: 1`, `band1Size: "custom"`,
  `band1Thick: <facing thickness>`, `band1Name: <facing name>`, and `bandFronts`, `bandCarcass`,
  `bandShelves` all `"1"` (the edges the plugin bands by default). Without a facing it sets no
  banding key. `band1Width` is left as the plugin has it.
- **Laminate from sheets** is put on by the plugin (`withFacing` in its `project.js`), as the underside
  depends on the cabinet's kind: a wall cabinet takes it, unless a microwave hangs under it. A cabinet
  that does not have the project's is listed under **Differs from Project setup**, with **Use the
  project's laminate** for one or all of them. Stored sheets that make no sense drop the whole facing.
- **A sheet measured again** (`remeasured.js`): a cabinet's sheet is the project's of the same name. When
  that one has another thickness now, or the drawer boxes' or the back's has, the cabinet is listed with
  both numbers and **Redraw** draws it for the new one. A sheet with no name is the cabinet's only within
  1/8 in, half the step between 1/4, 1/2 and 3/4 in sheets (a starting value). Any other thickness is left
  to its "not a project sheet" line. A base frame made of plywood keeps its own thickness: check it there.
- **The plugin (to build)**: reads `project` to choose among `stocks` for a cabinet, to put new
  rows on a ladder base when `base` is `"frame"`, and to tell which cabinets do not match the
  project (a thickness not among `stocks`, a toe kick under a frame base, banding that is not the
  facing).
- **Review file** (`src/review`): reads the saved setup, not this object.

## Checking an existing layout

**Check** compares the current layout with the measurements you propose. The total includes every copy of a sheet part and excludes lumber. Each row shows a part count, drawn thickness and sheet. The names below it are examples. Unplaced parts have their own warning even when their thickness matches.

The check follows sheet renames and includes track-saw sheets. If a sheet has no measurement here, check it in Stock. Changing to a different sheet size may require a new layout. Review the resulting nest after Apply.

The preview and CNC warnings both use the existing inclusive 0.1 mm limit. For example, 18.0 and 18.1 mm match, while 18.0 and 18.101 mm trigger a warning. The comparison allows for floating-point rounding in the subtraction. The 1.5 mm search for an existing stock record serves a separate purpose. It cannot clear a cut warning. A stock name containing the word MDF is eligible for automatic reassignment only to a project sheet also named MDF.

## Wall measurements

1. Draw the walls in **Kitchen → Room layout**. Open **Shop → Project setup → Shop → Wall measurements**. You can do this before adding cabinets or measuring stock.
2. Face the wall and select its number. Add a round vent, an outlet or a named rectangle such as a plumbing access area. Width and height can both stay blank for an outlet center. Use the full envelope to reserve room for access. Mark what could be moved.
3. For each measurement choose where the tape starts and which edge or center you read. Changing the reference converts an existing reading in place. Enter the measurement afterward to move the feature. Use inches or mm, or type a unit suffix.
4. For a stud choose the corner the tape starts from and type both its edges. Studs side by side, at a window or a doorway, can be one wide stud. The room check then names each upper that catches too few.
5. For a round vent on a wall with a range, preview the Samsung ME19CB704112AA. Compare the modeled cooktop, saved project counter, upper cabinet line, panel thickness, service space and storage. Use **Match upper bottoms** to copy the saved height. See the [measurement example and limits](research/wall-survey.md).
6. **Update measurements** changes this model independently of Apply. Save the model to keep the survey in its .shz. Back discards edits in this pane. Existing models have no survey. Measurements stay off the device defaults.

Moving the range leaves the openings in place. Room layout and the review file flag offsets, cabinet coverage on runs and service space conflicts. If a wall changes, check the references before confirming the new wall. Check loose cabinets, corners and depth separately. These planning checks leave the existing appliance geometry and machining untouched.

## Hardware on hand

Open **Shop → Project setup → Hardware** at any time. The tab counts the parts in the current design, including hidden cabinets. It uses the Shopping list preference for excluded rows. A pair stays a pair and a kit counts once. **Used on** shows the parts behind each quantity. Only hardware attached to parts can be counted. Check separately for installation supplies and items missing from older models.

Match the printed model number or description to the box. Enter the quantity you have and press Enter or leave the field. Tick **Checked** when you have verified both. A zero count can be checked. Changing a quantity here or in Shopping list clears that check. Both views share on-hand counts on this device across projects. Changes save independently of **Apply**. Opening a smaller test project does not reserve or consume inventory.

**Unchecked** shows what to verify. **To buy** shows the remaining order after subtracting matching inventory. Shortages are calculated separately for each model and unit before extras. Suggested purchases use Shopping list pack sizes and overage. When the item description specifies a pack and no pack size is set, the tab also shows how many such packs cover the order. Set the pack size in Shopping list for pricing.

**Drawer runners.** A fresh inch draft starts with the ordered 21-inch Blum TANDEM 563H5330B and T51.1901 locking devices. Applying Project setup or changing display units keeps the draft’s runner selection.

- For a shallow box, review any proposed depth and pull position against the room and adjacent doors. The pull screw needs to clear the cabinet.
- If you have different runners, choose **Hardware → Length**. **Automatic** picks the longest runner that fits. Check the part number before cutting.

Standard full-overlay soft-close doors use 71B3550 hinges and 173L8100 plates.

New inventory starts with the order entry for one **4VLWCSC-1550DM-1** Value Line kit. Match the full kit number on the order or carton before checking it off. A stamp on the base or slide alone cannot confirm the complete kit. Existing counts stay as entered. Choose **Use order (1)** if this kit is missing from the saved inventory. The first waste preset is **Value Line 4VLWCSC-1550DM-1**. The slim **4WCSC-1550DM-1** requires a different kit.

Under Layout, **Kit marks** starts off. Check the actual frame and brackets against [the Value Line drawing and fit checklist](research/rev-a-shelf-4vlwcsc-sources.md) before choosing **Fit checked · 8 marks**. These shallow locating marks are independent of hinge marks. An older cabinet with all eight matching pockets shows **Keep 8 saved marks**. Check the hardware before cutting that cabinet too. A partial match needs review. Choose Off only to remove the kit marks.

On a fresh device, CNC and Project setup start with the Shapeoko 5 Pro 4 × 4 and VFD spindle. After Apply, look for “spindle” on both the machine label and the start card. The existing spindle profile starts at 18,000 RPM with automatic bit choice. The preferred outline bit is the #214, for 1/2 in sheets. The Sharpro 1/4 in compression bit cuts the outlines of thicker and thinner ones and handles suitable pockets and the 1/8 in down-cut handles narrow grooves and holes. The #201 and #213 are also in the kit. Verify tools, workholding, thicknesses, speeds and feeds before export. Existing settings stay in place. To switch from a stored Compact Router setup, choose the VFD spindle in Project setup and check the Bits tab.

### Ripped CNC sheets

Under **Project setup → Stock**, **Rip 48″ X stock to 47″** starts on. This shop cuts two 47″ blanks along the 96″ dimension of a full plywood sheet. Allow for kerf and check both blanks. Enter the nominal size. A 48″ X becomes 47″ (1193.8 mm) before nesting. Y stays as entered. A 47″ X already cut to size stays 47″. The normal edge margin still applies. The track saw keeps its full sheet.

Apply saves the actual sheet dimensions in the project and remembers the preference on this device. Opening a saved batch keeps its layout. Back up recorded progress before changing stock or exporting a replacement batch. Use the matching sheet files and labels.
