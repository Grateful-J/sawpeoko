# Hardware tests

What hardware was tried against what the files cut, how it went, and what was done about it. A line is **Passed** only when the real hardware was in a real hole. The sizes are in [`owned.json`](../tests/fixtures/hardware/owned.json), typed from the makers' documents and calipers, and a test holds every written file against them.

**2026-12-16:** the owner cut the [hardware board](#the-hardware-board) and laid the hardware on it: "everything looks locked in and good". No sizes were sent back, so a line passed on that board is a fit, not a measurement.

## The log

| Hardware | What the file cuts | Tried | Result | Cause, and what was done |
|---|---|---|---|---|
| Hinge cup, Blum 71B3550 (34.75 mm by calipers) | 35 mm across, 13 mm deep, its centre 22.5 mm from the door's edge | First test door, late Nov 2026; measured 2026-12-15 | **Failed:** the hole is 33 mm | Not settled. That day's file draws 35 mm with nothing left. Which file was run is not known. 0.5 mm of stock to leave gives 34.0; a file set for the 8 mm bit, cut with the 1/4 in, gives 33.35. Neither is 33.0. **Passed 2026-12-16, hardware board:** the hinge fits its cup, from a file set for the #214 |
| The hinge's two screws | Nothing then. Now, when asked for, two marks 4 mm across and 2 mm deep, 45 mm apart and 9.5 mm past the cup's centre | Same door | **Failed:** no holes | The planner never drew them. Marks added, off until scrap is cut. The pilot is 2.5 mm, under the smallest bit, so it is drilled by hand. **Passed 2026-12-16, hardware board:** the hinge's holes sit over the marks. The owner said yes the same day: every door has them now, and Project setup > Cabinets > Screw marks turns them off |
| Hinge plate, Blum 173L8100 | Two 5 mm holes, 11.5 mm deep, 32 mm apart, 37 mm from the front | 2026-12-16, hardware board | **Passed** | The holes line up with the plate. Whether its own screws were driven home was not said: do that on the first cabinet before the rest are cut |
| Runner, Blum 563H5330B, 21 in | 5 mm holes at 37, 261 and 517 mm from the front | First test cabinet, late Nov 2026 | **Lines up.** Not screwed on yet: the screws are not here | The places in that day's file are the ones cut now. Mount it when the screws come |
| Runner's rear hooks | 6 mm holes, 10 mm deep, 7 mm from each end of the drawer's back | 2026-12-16, hardware board | **Passed** for size and depth | The board is solid under the holes, where a real drawer is open, so the place is proved by the first drawer |
| Locking device, Blum T51.1901 | Nothing: placed with Blum's template | | Not tried | On the first drawer, or scrap file 2 |
| Goldenwarm edge pull, 5 in | Two 4 mm holes, 4 mm deep, 8 mm from the edge, 128 mm apart | 2026-12-16, hardware board | **Passed:** "works out perfect" | 128 is the maker's. The 8 is in no listing or drawing: it is right because the pull fits. Its screws are labelled both 1 in and 18 mm: a 1 in screw comes out through a door's front, so measure them before a pull goes on |
| Shelf pins, 5 mm | 5 mm holes, 10 mm deep | 2026-12-16, hardware board | **Passed** | |
| Trash pull-out, Rev-A-Shelf 4VLWCSC-1550DM-1 (Value Line) | Optional four floor and four front starter marks | | Verify on the physical kit | Use the [Value Line drawing and installation sheet](research/rev-a-shelf-4vlwcsc-sources.md). Check the strap and all eight positions. The full kit below has a different pattern. |
| Trash pull-out, Rev-A-Shelf 4WCSC-1550DM-1 | Twelve marks, 4 mm across and 2 mm deep. Cabinet bottom: 282.8 mm apart side to side, 37, 67, 499 and 529 mm from the front. Back of the front: 72.4 and 301 mm above the cabinet's floor | | Not tried | From [the makers' sheets](research/hardware-sources.md#the-4wcscs-screws). Before its cabinet is cut, measure the frame: 11 1/8 in between the screw holes side to side, 19 3/8 in from the first to the last |
| Push latch, Zenyoung | Nothing | | Not tried | Whether it opens a door against a soft-close hinge. By hand, on the first door |
| Dados, and putting a box together | The dados as planned | First test cabinet, late Nov 2026 | **Passed** by the owner: "so far so good" | |

## Cuts new since that cabinet

| What | Right is | Result |
|---|---|---|
| #214 8 mm compression bit: outlines and cups | No chips, top or bottom; the door 352.4 x 200.0 mm | The hardware board's file is set for it, 2026-12-16: the cups fit. Chips and the outline's size were not reported |
| Holding tabs | 12 mm wide; 3 mm thick in 3/4 in, 1.35 to 2.6 mm in 1/2 in by its thickness, 1.5 mm in 1/4 in; nothing moves; trims flush | Four on the hardware board, drawn 3 mm thick, 2026-12-16: nothing reported wrong. Not cut yet in 1/2 in or 1/4 in |
| 1/4 in sheet, 0.217 in and over | No chips on the top edge | Not cut yet |
| 1/4 in sheet, 0.210 in | Check the top edge for chips, including at the tabs. The app now generates the same outline as the scrap probe with the Sharpro 1/4 in compression bit. | **Not cut yet.** Simulate in Carbide Create and test on scrap before using a kitchen sheet. |
| A door from a sheet the dealer laminated, 0.780 in | No chips in the laminate: the front's edges, where a tab was, the cup's rim, the small holes. The cup 13 mm deep | Not cut yet. **Scrap file 4** |
| The dog bone corner: an ear at the blind end of a side's groove and a dog bone in the top's notch, beside today's corner | Dry, no glue: the top drops into both sides with no rocking and its front is level with theirs. At the right corner the hole is a 1/32 in line and two slivers under 1/16 in wide; at the left it is today's 1/4 x 9/32 in. Nothing new shows on the right side's inside face | **Not cut yet.** No cabinet is cut this way. [The dog bone corner](#the-dog-bone-corner) |
| A sheet that is not 48 x 48 in | Opens in Carbide Create at its own size | Not opened yet |

Rooms, walls, uppers over bases and the panels' buttons cut nothing: there is nothing to try in scrap.

## Doors the dealer laminated

The owner's doors come laminated on both faces (said 2026-12-16). Their project was set to laminate glued on by hand, which bores each cup a layer shallow, 11.98 mm with the 1.016 mm typed, for the laminate to make up. On a laminated sheet that cup is too shallow for the hinge. **Project setup > Stock > Dealer laminated both sides of the fronts** bores the full 13 mm; type the sheet's whole thickness under it. A test holds both.

A door lies front down, so its tabs are in the front's laminate, and nothing is glued over them afterwards. Cut file 4 from a corner of the laminated sheet, after file 1 has passed and before any door.

## Stock that cannot be used as typed

- **1/2 in sheet at 0.45 in:** every drawer is refused. Blum's table for these runners starts at 12 mm (0.472 in); the app goes down to 11.5 mm (0.453 in), its own starting value. Measure the sheet before anything is cut for it.
- **1/2 in sheet under 0.464 in, with the #214 and tabs:** refused. The bit has to stay 10.58 mm deep, or its up-cut part chips the top face, and what is left under it is too thin for a tab. The way over is the 1/4 in compression bit for that sheet's outlines, or another way to hold it. At 0.470 in the tabs are 1.35 mm thick, against 3 mm in 3/4 in: watch that sheet first.
- **Thin backs and drawer bottoms with the Sharpro 1/4 in compression bit** need an outline deeper than 5.5 mm, including the minimum 0.3 mm cut past the sheet. The app refuses this bit for sheets 5.2 mm or thinner (including 0.204 in). The scrap file ranges below apply only to those test files.

## The hardware board

One offcut with every hole on it, so no sample door or drawer is cut: the owner's choice, 2026-12-16. Do this first for any new hardware.

The board is 270 x 180 mm, from a 14 x 10 in offcut of 0.640 to 0.794 in. It has two hinge cups with their screw marks, one hinge plate, one pull, three shelf pins and the two rear hooks, each as far from the board's edge as on the real part. It was made with the app's own writer from the sizes in `owned.json`, read back a second time without the app's code, and set for the 1/8 in down-cut and the #214. The owner has the files; the code that made them is not in the repository.

It does not show the runner's screw holes, the locking devices, how a closed door sits, or anything in 1/2 in or 1/4 in sheets.

## The scrap files

| File | Scrap | For a sheet that measures |
|---|---|---|
| `1 hinges - 3-4 scrap 0.720` | 16 x 16 in | 0.700 to 0.731 in |
| `1 hinges - 3-4 scrap 0.752` | 16 x 16 in | 0.732 to 0.762 in |
| `4 door - laminated 0.780` | 16 x 10 in, of the laminated sheet | 0.763 to 0.794 in |
| `2 drawer - 1-2 scrap 0.470` | 14 x 10 in | 0.465 to 0.480 in |
| `2 drawer - 1-2 scrap 0.490` | 14 x 10 in | 0.481 to 0.500 in |
| `2 drawer - 1-2 scrap 0.520` | 14 x 10 in | 0.501 to 0.530 in |
| `3 thin - 1-4 scrap 0.210` | 12 x 10 in | 0.200 to 0.218 in |
| `3 thin - 1-4 scrap 0.230` | 12 x 10 in | 0.219 to 0.240 in |
| `3 thin - 1-4 scrap 0.252` | 12 x 10 in | 0.241 to 0.262 in |

Every file cuts 0.5 mm (0.020 in) past the thickness it is for. At the top of a range it still cuts through; at the bottom, where the tabs come out thinner by the difference, 1.2 mm of a tab is left. The test holds each file to its range.

The pieces are parts of real small cabinets, through the same planner, nesting and writer as the kitchen. To write the files again, into a folder that exists:

```bash
HARDWARE_TEST=<folder> npx vitest run src/fit/hardware.wasm.test.ts
```

## The dog bone corner

A scrap test, asked for on 2026-12-18. A round bit cannot square the blind end of a groove or the inside corner of a notch, so a top level with the end of its sides is notched back from the groove's stop and an open square is left at each front corner: 1/4 x 9/32 in. The owner saw a dog bone used for this on someone's cabinets and asked whether it could close the square without touching squareness or any other size.

**No cabinet is cut this way.** The file cuts two short sides and a top from one piece of 3/4 in scrap, so the two corners can be held side by side before any cabinet code is written.

| Corner | The side's groove | The top's notch | Left open |
|---|---|---|---|
| Left: as cut today | Stops 1/2 in from the front | 25/32 in: the stop, a 1/4 in bit and 1/32 in | 1/4 x 9/32 in |
| Right: the proposal | The same, and an ear 9/32 in wide and 9/64 in long at its front end, along the wall the top's underside sits on | 17/32 in: the stop and 1/32 in. Its inside corner is rounded out on a circle through the corner, 1/64 in bigger in radius than the 8 mm bit | A 1/32 in line and two slivers under 1/16 in wide |

The ear is cut by the 1/4 in compression bit that cuts the groove, the dog bone by the #214 that cuts the outline: two toolpaths, as for any sheet with dados. The app's own estimate puts the ear and the dog bone at under a second for the corner. The tongue, the groove's width and depth and the 1/2 in stop are the same at both corners. In front of the groove 23/64 in of wood is left at the ear, 1/2 in elsewhere.

An ear at the end of a dado is an option in Mozaik ("T Bone" and "Dog Bone", Dado Corners in its online help) and Carbide Create draws dog bone corners. Pointing the ear to the front, where the top covers it, is this fork's choice and comes from no source. The 1/64 in by which each is drawn bigger than its bit is a starting value.

| File | Scrap, at least | For a thickness of |
|---|---|---|
| `dog bone corner - 3-4 scrap 0.720` | 8 in across X, 14 in along Y | 0.700 to 0.731 in |
| `dog bone corner - 3-4 scrap 0.752` | 8 in across X, 14 in along Y | 0.732 to 0.762 in |

What to look for, in this order:

1. **In Carbide Create, before cutting.** In the simulation the groove of the side nearest the front of the machine has a small ear at its left end, and the top (the part farthest back) has a round bite in its lower left corner on the screen. If either is missing the bit did not go in: stop and say so.
2. **Dry fit.** Stand the sides up with their grooves facing each other and their grooved ends up. The side with the ear goes at the corner of the top with the round bite. The top should drop in by hand at both corners and sit level with the sides' ends and fronts.
3. **Square.** With the top in, a square in each inside corner. The right corner should be as square as the left.

To write the files again, into a folder that exists:

```bash
BONE_CORNER=<folder> npx vitest run src/fit/boneCorner.wasm.test.ts
```

## Adding a result

1. Put the date, what was measured and the result in the log. A failure keeps its line: the cause and the fix go beside it.
2. If a hole has to change, change its size in `owned.json` first, with where the number is from. The test then fails until the planner cuts it.
3. Cut the scrap again and add that result too.
