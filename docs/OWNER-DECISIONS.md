# What the owner has decided

**Read this before you ask the owner anything.** If the answer is here, do not ask again: build to it. If the owner decides something new, add it here the same day, with the date, in the pull request that acts on it.

Each line is a decision the owner made, in their words where they are short. "My reading" marks what an agent took from their words and they have not confirmed.

Architecture decisions (kernel, file formats, plugins) are a different list: [DECISIONS.md](DECISIONS.md). What is built and what is next: [ROADMAP.md](ROADMAP.md).

## 2027-01-01 · Build what is rendered

- Every new cabinet feature must be selectable and buildable as pictured. Each made piece needs a cut-list entry and its CNC work, including pilots and registration for how it attaches. Check the support as well as the piece mounted on it.
- No hand assembly work in place of CNC operations unless the operation is physically impossible on the CNC or requires flipping and re-registering stock. This supersedes earlier instructions to leave feasible operations to hand work. Missing engineering is a hold. No new fastening pattern or machine time was approved by this decision.

## 2026-12-29 · Ladder installation

- Mark inside struts with `-S` after the original part tag. These fit between the two full-width rails even where the struts are longer. Preserve the original nest and part IDs.
- Use fractional inches for manual measurements and tape checks. Reserve mm for small caliper measurements and CNC data. Use a 1/16″ tape on the saw sheets and board map. Transfer close fits from the work. Do not give decimal inches for manual checks.

- Give ladders their own identifiers. D is reserved for upper cabinets. Use cabinet names only to show where a ladder goes. All V26 panels are cut. The owner assembled LB-22 and confirmed I1 fits with a 3″ front recess. Favor simple rectangular frames and repeatable square cuts under raised returns, preserving the cabinet fit and checking support.
- The owner bought 2½″ construction screws for joining the 2×4s, 3″ T25 construction screws for securing the ladders to walls, and 2½″ cabinet screws for securing the finished cabinets to walls. Show these separately in the installation notes.
- The V26 carcasses are already cut. Use the production nest locally for the ladder-only installation view. Keep cut diagram labels, allow isolation and reversible steps, and show a red part only for a detected problem.

## 2026-12-27 · No 8 mm bit in 3/4 in sheets

- The #214 8 mm compression bit kept locking up in 3/4 in sheets, and on sheet 62 it grabbed the wood and crashed the machine. "The 1/4" bits dont seem to have this issue." "Please replace all the 8mm compression cuts with the 1/4" bit that seems to be working fine", in the files and in the app. The cause is not to be looked for now: "not willing to diagnose this".
- 1/2 in sheets may keep it: "we could probably leave 1/2" stock compression alone."
- My reading: 3/4 in means every sheet over 1/2 in, the 20.40 mm door sheets with it, and the hinge cups as well as the outlines.

## 2026-12-26 · Kitchen V26

- The owner confirmed the two-flute #214E has a 6 mm up-cut, 26 mm of flute and 75 mm overall length. The 6.35 mm three-pass outline at 83.7 IPM and 18,000 RPM passed on secured stock. Keep the 8 mm bit and accept the extra lap. (Changed on 2026-12-27, above: not in 3/4 in sheets.)
- Provide separate copies for unstarted sheets in the existing batch, then merge the app change into dev. Keep the current nest and completed work. Door widths and clearance need a separate review.

## V25 decisions on 2026-12-21

- **24 in is box depth before doors.** Change the 23¼ in cabinets A1, A2, B1, C1, C2, F1, G1 and G2. Keep all deeper boxes, intentional shallow furniture and other wall uppers as designed. Keep the V25 adjustable shelf settings in L1 and the upper pantry sections. Use V24 measured stock and drawer fit.
- **G1** uses Kraus Bellucci KGUW2-33MBL, metallic black, replacing the out-of-stock Kore. Open about 75% of the back through the panel. Keep all four edges in their grooves.
- **O1** gets a centered 16 in wide by 6½ in deep rear notch in the mounting floor, retaining 7 in per side from the outside. Owner approved the extra CNC time for both openings. Check the actual Samsung top template before cutting.

## V26 production decisions on 2026-12-21

- Promote the combined shop fixes through dev and main and publish one Home Assistant update. Verify the published package separately from the installed server.

- I1 uses the Rev-A-Shelf 4VLWCSC-1550DM-1. The owner confirmed the full kit and all eight starter marks. The saved checked state covers these marks. A legacy saved pattern still needs confirmation.
- Keep known job details in the production project. Check assembly displays saved layout notes as reference only. They cannot select tools, confirm ownership, release cuts, approve warnings or mark a part finished. The owner reported successful hardware tests. Individual machine simulations and the live printer remain separate checks.

- Keep the 47″ X nest on nominal 48″ stock, even when blanks are ripped to roughly 47½″. Leave the extra material on the right for possible workholding. Do not re-export the current run. Tested widths through 48″ gave the same sheet counts.
- The old N1 window sills are coming out. Finish the new sill around the counter later. P1/D1 trim is accepted. Confirm backing separately. Keep other projects’ warnings. Group repeated assembly reminders and allow site review marks without changing cuts.
- Field-fit the dishwasher connections in the adjacent G1 sink base per the [DW80BB7070 installation instructions](research/bespoke-appliances.md). No CNC service hole. Keep the measured O1 wall survey and microwave opening. The mounting pattern remains a separate fit check.

- Rip 48″ X CNC stock to 47″ by default at any Y. Keep the normal edge trim. The owner approved the added cutting time.
- New adjustable shelves start with 6.25 mm holes, 10 mm deep for a measured 6.20 mm pin. The Hillman 881486 nominal specification is ¼″. Check actual samples before cutting. V26 uses full-height pin rows on A1, A2, D1, D2, E1, E2, E3, L1 and P1. Keep the lower drawers in the pantries and L1’s fixed divider and two doors.
- The current sink selection is Karran QUWS-875-BL-PK2. Check the actual clips and template before fitting G1. The earlier Kraus decision below is historical.

## At the machine, decided on 2026-12-21

- **Each `.c2d` has a PDF beside it** showing where each part is on the table by the tag its sticker carries, and a quick overview of what is cut.
- **Each sheet's folder prints its own labels** with one script: the B1 Pro sticker page for that sheet, opened in Chrome.
- **A script marks the folder done** by renaming it. The owner wrote `[zDONE]-`; built as `zDONE-` so Finder lists done folders last (my reading of what the z was for).
- **Clickable, "as mindless as possible":** the scripts are `.command` files run by a double-click.
- **Exported from Home Assistant as one zip** with all the `.c2d` files, the labels matching the server, organized to click through while building.

## The rule above the others

- **Every piece is made by a cabinet setting, cut and drilled on the CNC, with how it attaches.** "Just drawing it in cad does me no good, if I dont know how it attaches, or how it is assembled." "I want 99.99% of this to be cut and planned on the CNC." (2026-12-20)
- **By hand, two things only:** a piece too big for the 48 x 48 in bed (track saw), and laminating a face that is seen. (2026-12-20)
- **Nothing is hand-drawn.** A loose rectangle in a kitchen is a defect. If no setting makes a piece, the setting is the work. The assembly check lists such pieces under **Manual fit**; a kitchen is not ready while that list has anything in it. (2026-12-20)
- **Never a flip.** Every cut on a part is from one face. "I absolutely positively do not want to have to flip it." (2026-12-13)
- **Nothing made up.** Joints, gaps and holes come from a source the owner can see, or are asked first with a picture. No joinery code before the research is read. (2026-12-13)
- **A design choice is asked first, with a picture, not told afterwards.** (2026-12-20, after 12 cabinets were given loose 3/4 in backs nobody asked for)
- **Do not re-invent the wheel.** "Your questions have me thinking you are re-inventing the wheel." (2026-12-20) Where the trade or a maker's guide has a standard way, or the app already has a setting for it, use that and say so in one line: do not ask. Ask the owner only for what only they can give: a measurement, a look at something, a choice between two finished results that no standard settles.
- **The track saw is only for pieces too long for the bed.** "I want to make sure that everything cut from this project is via cnc and only large pieces are from track saw." (2026-12-20) The 2x4 ladder bases (below, 2026-12-03) are cut on the miter saw; the owner was told so the same day and has not changed that.

## How a cabinet is built

- **Carcass joint:** blind dados, glued, held with clamps or brads. Screws in a dado are not the default. (2026-12-13)
- **Backs:** 1/4 in, in a groove, the cabinet hung on its nailers. Every cabinet, uppers and shallow bar cabinets too. (2026-12-20: "I thought the backs were all 1/4 and we fasten via nailers?")
- **The groove for a thin back:** "choose the largest bit possible that keeps the fits accurate and easy to assemble." The owner has a 1/8 in and a 1/16 in down-cut for this. (2026-12-20)
- **Drawer and tray boxes:** the original box: walls butted between the sides, bottom in blind grooves. "The drawer box should be made with blind dados, so that I can easily CNC it." (2026-12-20) The **step in the sides** was built and turned down for machine time: "thats hours of extra machine time." (2026-12-13) My reading: "blind dados" here is the bottom's stopped groove, not a corner joint.
- **Drawer faces:** fixed to the box through holes the CNC drills (**Match drawer faces**). (2026-12-20, not cut yet)
- **Edge pulls (Goldenwarm, 128 mm):** "the shallow depth goes inside, and the deep handle goes on the outside of the drawer face." (2026-12-20)
- **Fillers and end panels:** real parts of the cabinet beside them, with their screw holes drilled on the CNC, to "whatever is the industry standard". (2026-12-20)
- **Hardware holes are on by default** once a hole pattern has passed on scrap. Find the maker's drawing before saying "by hand". (2026-12-16)
- **Base:** ladder bases of 2x4 lumber, no toe kicks, project-wide. (2026-12-03)
- **A cabinet's typed width is its finished width**, laminate included. Depth is the box. (in [AGENTS.md](../AGENTS.md))
- **The floor is the ladder's top or 0**, never a height someone clicked. (2026-12-05)

## Stock and finish

- **Boxes:** prefinished 3/4 in birch. **Doors and drawer faces:** bought already laminated on both faces. (2026-12-16)
- **Laminate by hand:** on sides a client sees and on the uppers' bottoms, after the box is square. Never the tops. From 4 x 10 ft sheets, glued on and flush trimmed; there is no matching edge band. (2026-12-13)
- **V24 stock** (2026-12-21) replaces the earlier 5/8 in plan. In mm use 18.30 carcass, 20.40 finished laminated doors and faces, 11.75 drawer and tray boxes, 5.60 backs and bottoms. The box reading is in.
- **Drawer test** (2026-12-21) passed on earlier stock. Keep the pull centers, use the ⅛″ × 5 mm deep pilot on the first run, use zero extra gap under the 20 mm pull and keep the 1″ washer head for that exact new stack. Owner approved the extra profiling time. See [V24 fit](HARDWARE-TESTS.md#v24-stock).
- **Measured sheets** are in [AGENTS.md](../AGENTS.md) and [HARDWARE-TESTS.md](HARDWARE-TESTS.md#v24-stock). Never assume a nominal thickness.
- **Grain is free by default:** parts turn to fit, to use the fewest sheets. (2026-12-15)

## The machine, bits and holding

- **Machine:** Shapeoko 5 Pro 4 x 4, VFD spindle. Sheets are 48 x 48 in.
- **Largest bit that works, fewest bit changes.** The 1/8 in bit only for fine detail a client sees, or where a 1/4 in bit does not fit. (2026-11-29, 2026-12-04)
- **The owner's 1/4 in bit is the Carbide #201**, an up-cut. Do not ask again whether they own a 1/4 in bit. (2026-12-05)
- **Small bits in hand:** 1/8 in down-cut and 1/16 in down-cut. (2026-12-20)
- **Say the machine time and the bit before proposing a cut change.** More time needs the owner's yes first. (2026-12-13)
- **Nesting:** fewest sheets and loads first; never less than 1/2 in at a sheet's edge, because a sheet can sit 1/2 in out of square. (2026-11-30)
- **Holding:** tabs by default. (2026-12-15, not cut yet)
- **The thin skin left under outlines** is cleaned up with a flush-trim bit. The files go 0.5 mm past the sheet; do not raise it. (2026-11-30)
- **No scrap in hand yet** (2026-12-20): a scrap trial cannot be asked for until there is.

## Hardware in hand

- 70 Blum 71B3550 hinges and 70 173L8100 plates; 18 pairs of TANDEM 563H5330B 21 in runners; 18 T51.1901 locking devices each hand; one Rev-A-Shelf Value Line 4VLWCSC-1550DM-1 waste pull-out. (2026-12-03, in [ROADMAP.md](ROADMAP.md))
- **Install screws:** 100 #8 x 2 1/2 in washer-head cabinet screws. (2026-12-20)
- **Turntable bearings:** Triangle flat square lazy Susan, 6 in, 5/16 in thick, 500 lb, from Woodcraft. No drawing came with them. (2026-12-20)

## Screens, words and pictures

- **Short screens:** a few words, the control and the answer first, reasons under "Why?". Fix a layout in place of warning about it; one button when the app knows the fix. (in [AGENTS.md](../AGENTS.md))
- **Set once per project**, with an override on the cabinet. A new option is a choice in a list that exists, not a new menu. (2026-12-05)
- **One flow, no menu inside a menu.** Buttons for one job sit together where you click. (2026-12-05)
- **On a phone, pictures first:** where the part goes, then the step, one line of words, the rest folded. "Its a phone its meant to be concise." (2026-12-19)
- **Every part in the catalogue has a phone picture and step by step.** (2026-12-20)
- **Hardware instructions are too wordy:** simplify them. (2026-12-20)
- **Plain shop words.** "Front wall of the drawer box", not "sub-front". Show the whole part first, then a close-up. Research keys stay in `docs/research`, never on a screen. (2026-12-13)
- **When waiting on the owner, say exactly what is needed:** the action, the path, the steps, what right looks like, what to send back.

## Phones and Home Assistant

- A scan opens **the part's card**, with its status and a note. (2026-12-18)
- **A phone's Broken puts the piece in the recut queue.** (2026-12-20; built as one press at the computer. The owner may still ask for automatic.)
- **One Home Assistant release when all the fixes are in**, not one per fix. (2026-12-20)
- **No test or preview server is left running** after a job.

## Plugins

- **A plugin may not save an .svg file.** (2026-12-20)

## The kitchen being built (V24)

The questions these answer, with pictures, are in the owner's `Kitchen-V24-questions/questions.md`. Their answers, 2026-12-20:

| # | About | Decided |
|---|---|---|
| 1 | Replacing the 12 loose backs | 1/4 in in a groove, on nailers. See item 5 for O1 |
| 2 | Filler screw holes | drilled on the CNC, to the industry's standard |
| 3 | The 6 1/2 in space behind the dishwasher end | closed: E1 is made deeper. "Id rather have the usable space." Nothing is in the space; the pipes come in to the right of the dishwasher |
| 4 | The panel beside the range | the whole panel if the countertop needs it for support, otherwise a 4 in filler |
| 5 | The cabinet over the microwave (O1) | nailers at the top and above the open bay, a 1/4 in back behind the storage only |
| 6 | Drawer faces on C1, C2, F1 | holes on the CNC; the box as in "How a cabinet is built" |
| 7 | Drawer and tray sheet | Updated 2026-12-21 to 11.75 mm |
| 8 | Turntable bearing | the Triangle 6 in bearing above |
| 9 | Install screws on the shopping list | yes, the #8 x 2 1/2 in washer-heads |
| 10 | Plugins saving .svg | refused |

### Where the work for these answers stands (2026-12-20)

So nobody builds one twice. "In dev" means merged, not cut.

| # | State |
|---|---|
| 1 | **Settings available, and used in the copy** (below) for the 12 cabinets. See the V23 back inventory below. A dry run with both nailers produced a back and two nailers for each of the 12 cabinets at both laminate limits. The 5.40 mm back fits a 5.8 mm groove routed with the 1/8 in down-cut. |
| 2 | **In dev** (PR 257): "Drill the fillers' screw holes" under Ends, fillers and openings. 5 mm through the side, in line with the middle of the filler's edge; 2 up to 24 in, 3 up to 36 in, 4 above. The app's filler stands flush with the **carcass front**, as the picture the owner answered showed; V23's hand-drawn ones stand in the door plane |
| 3 | E1 deeper is a depth setting. **Not built:** a setting that makes the dishwasher's far end panel and says how it is held |
| 4 | **Not built:** a panel wider than a filler, with a cleat on the wall. Countertop makers' support rules are in `docs/research/peninsula-seating-hood-bench-sources.md` |
| 5 | **Not built:** a nailer above a section, and a back that stops there |
| 6 | Earlier drawer test passed. V24 uses the December 21 measurements above. Check the new pilots and runner fit on the first parts. |
| 8 | The maker's drawing is read (`docs/research/turntable-bearings.md`). **Not built:** the holes |
| 9 | **Not built** |
| 10 | **In dev** (PR 254) |

#### V23 back inventory for the conversion

- **12 loose backs** (objects 319–330). Replace each with a grooved back and both nailers. B1, D1, D2, L1 and P1 already have both nailers. Enable both on E1, E2, E3, J1, K1, M1 and N1.
- To keep the same outside depth, add the depth occupied by the removed back to the box. Each loose back occupies 18.288 mm (0.720 in) in V23. This is a model dimension only. Use measured stock for the new parts. Account for E1's extra depth in item 3 separately.
- **O1** has two loose rails (objects 311 and 312) and no loose back. Keep the microwave bay open. Follow item 5 for the storage above it. Q1's structural backs are separate from this conversion.

Also in dev from the same day: phone reports and Recut (PRs 251, 253); shorter hardware guides (258); by-hand steps that say how a piece attaches, and a test that every catalogue cabinet has a step, a picture and a place for every piece on the phone (259). Cut-to-space cabinets (corner uppers, void fillers) on the phone (261) and a line with one button when a file's plugins are off (262) are in dev too. Base frames still have no phone card. Nothing from that day has been cut, and the Home Assistant app has not been released with any of it.

**Kitchen-V24 is part made** (2026-12-20): the owner's `Desktop/Kitchen-V24/Kitchen-V24-so-far.shz`, made from V23 through the app's own panels and its Move tool, nothing drawn. In it: the 12 backs in grooves, each box 0.720 in deeper and slid back so its front stays put; both nailers on E1, E2, E3 and N1 (the five uppers had them); 8 fillers as cabinet settings with their screw holes (A1 left 2 1/2 in, B1 both sides 2 1/2, D1 left 1 1/2, J1 right and K1 left 2 1/4, N1 right and E1 left 3 7/16); every ladder base set to lumber (V23 had them saved as plywood strips); M1 and N1 on one ladder; 22 of the 28 loose rectangles deleted. Every cabinet stands where V23 had it. It nests 415 of 415 pieces (347 on the CNC, 1 on the track saw, 67 of 2x4) on 65 sheets (33 of 3/4 in plain where V23 had 37, 16 of 1/4 in where V23 had 10) and 15 boards. Check assembly: 52 items where V23 had 86. **Still loose in it:** the dishwasher end and its return, the two returns (F1, G2) and O1's two rails: 3, 4 and 5.

What making it found, for whoever goes on:

- **Both nailers make J1, K1 and M1 uppers.** `heightKind` (plugins/cabinet-generator/project.js) reads a cabinet with a full top and nailers top and bottom as a wall cabinet. Tried on a copy: the room check says each "stands on the floor: an upper hangs at 54 in", and M1 is lifted 1 mm for laminate under it. E1, E2, E3 and N1 have stretcher tops, stay bases and took both nailers. So J1, K1 and M1 have no nailers in the copy: a base with a full top needs a nailer that does not change what it is. Not built.
- **Original V24-so-far** still has the earlier project and sheet library values. Use the separate measured copy for the December 21 stock.
- **A new filler pushes the cabinets after it along the row.** Add the filler, then slide the pushed cabinets back by its width with the Move tool (select them together, so a ladder under two of them stays whole). A left filler moves its own cabinet over by its width too.
- **A deeper box grows forward.** Slide it back by the same amount.
- **The 1 1/4 in strips on C2's and D2's ends were left out.** D2's end is laminated and the strips reach no wall. Taken by default; the owner can overrule.
- **Check assembly reported every part of a moved cabinet** (fixed, PR 265).
- **Not fixed yet, both in the checks, neither in the wood:** (a) the room check says E1 and K1 overlap. They do not: E1's corner strip stops 1 mm short of K1's blind panel; the check measures K1 out to its pull. N1 and J1, the same corner mirrored, are not reported. (b) A ladder under a corner strip is reported either way: run under the strip, the check counts the next cabinet (its pull overhangs the ladder by 3/4 in) as standing on it; with that end set back (Rows and base frames, Ends), the check says the ladder is 3 in short. `src/plans/frames.ts` compares a ladder with the cabinets' whole boxes, pulls included, and does not read the ladder's Ends.
- **A filler on a cabinet with laminate under it** reaches 1 mm lower than the box, and the room check then takes the cabinet's bottom 1 mm lower again: B1 reads 71.21 in up where the fridge wants 71.25. The filler should stop at the box's bottom.

## Still wanted from the owner

Ask for these once, exactly, and tick them off here when they come:

- [x] Box sheet confirmed at 11.75 mm on 2026-12-21.
- [ ] Their look at the **phone cards on a real phone**.
- [ ] **Bit change time** with the spindle (the app starts at 4 minutes, a guess).
- [ ] The window trim's width beside P1, and that the two blocks are in the wall behind it.

### Taken by default, not asked (2026-12-20)

After "you are re-inventing the wheel", these seven were taken off the list above and settled the standard way. The owner can overrule any of them; nobody asks.

- **Superseded on 2027-01-01. A short bit alone no longer authorizes hand drilling.** Previously for **holes the 1/8 in bit cannot finish** (its flutes are 15 mm; a 5 mm hole through 3/4 in is bored 14 mm): finished with a hand drill, as pull holes are today. A longer bit, if bought, is a bit setting.
- **The dishwasher's end panel:** a cleat on the wall, brackets to the floor, the countertop screwed down into it.
- **The 1 1/4 in strips on C2's and D2's ends:** left out. The end is laminated; the strips reach no wall.
- **The outlet and duct behind O1:** not needed. With answer 5 the bay is open at the back.
- **The turntable bearing's holes:** to the maker's drawing (`docs/research/turntable-bearings.md`).
- **"( measure here: )" in answer 3:** not needed. The space is empty.
- **The drawer box:** the original box, as "How a cabinet is built" says above.
