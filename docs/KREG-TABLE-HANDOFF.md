# Kreg table planner: handoff

For whoever works on this next, person or agent. Read [KREG-TABLE.md](KREG-TABLE.md) first for what it does. State on 2026-12-18: built and tested on `feature/kreg-table`. **Nothing from it has been cut, and no file from it has been opened in Carbide Create.**

## What the owner asked for

- A designer for the whole Kreg table, in Sawpeoko, with the spindle box at the north west and the controller at the north east. North is the back.
- The cables that ship with the machine have to really reach after any move. Their example: the E-stop at the south west corner must fail.
- The E-stop **never goes back out front** (it was pressed while moving stock) and has to stay easy to reach.
- Drawers with no slide hardware. Their 18 in Blum runners are going back to the store.
- Stay within the 2x4s already there. Real parts and sourced numbers only.

## Still to be answered by the owner

1. **Is a notch in the grey panel OK?** The starting E-stop place (right bay, behind the 2x4) needs one, 4 3/4 x 5 in, and leaves about 1 in of cable. **Right side, behind the leg** needs no notch and leaves 14 in, if that side of the table can be walked up to.
2. **The tape.** The rail's height (2.92 in, from photos) sets every drawer's height. Then the three sheets by caliper.
3. **Their own cables.** The E-stop's first: 1 in to spare on somebody else's tape is not a margin. Both power cords and the BitZero cable have no published length.
4. **The red toolbox** stands against the spindle box in the photos. Carbide asks for 30 cm of air. The planner checks cabinets and the controller, and cannot see the toolbox.

## Where things are

| File in `src/kreg/` | What it holds |
|---|---|
| `bench.ts` | Every size with its source, the bays, the boxes (`GEAR`), the starting design, the layouts, and `readDesign`, which checks a saved design field by field |
| `cables.ts` | Cable lengths, where each leaves the machine, and `reaches`: the way along the frame and the way pulled straight |
| `drawers.ts` | Drawers with no slides. The empty cabinet is the cabinet generator's; the slots and drawers are added with its part builder |
| `review.ts` | Everything together: cabinets, checks, order of work, weight, sag. `ok` is false when anything is a stop. `fitted` drops drawers that no longer fit |
| `model.ts` | A design as one batch for the kernel |
| `TableDialog.tsx`, `PlanView.tsx` | The screen and its two drawings |
| `TableWindow.tsx` | The open document: what is saved where, and "Put it in the model" |

`App.tsx` has only the menu entry, the lazy load and `tableHost`. Inches inside the folder, metres out of `model.ts`.

## Things that will bite

- **Delete the old table last in the batch.** Deleted first, its ids are reused and the kernel refuses the whole batch ("came out differently").
- **No closed ring grooves.** The Carbide Create writer keeps only a pocket's outer edge, so a ring is milled out whole. The drawer bottom has two straight grooves for that reason. `model.test.ts` compares the area pocketed with the area the parts call for; keep that test.
- **A cabinet is cached by its sizes** in `review.ts`. Anything new that changes its parts has to be in the key.
- **The design shown is `fitted(wish)`.** Save and change `wish`, never the fitted one, or moving the E-stop loses the drawers that were chosen.
- **The south west corner fails by the slack.** Pulled dead straight with none, the cable would just touch (74 of 78 in). It fails with 4 in at each plug, and by 3 ft along the frame. If `SLACK` is ever lowered, look at that case again.
- The project's dialog CSS is global. The plan is drawn in inches, so a 2 px outline from elsewhere becomes 2 in.

## Checks

```bash
npx vitest run src/kreg                         # 5 files, the last through the real kernel to .c2d files
npx playwright test e2e/kreg-table.spec.ts      # served as AGENTS.md says
```

The tests hold: the cables by numbers worked out by hand, the south west corner, the forum owner's failure, every layout x E-stop place x slide type for clashes with the drawers shut, half out and out, the stop pins, one undo step, the bench left out of the cut list, and the cut files read back.

## Next

1. The owner's answers above.
2. One slot and one strip of 1/2 in sheet on scrap. The 1/32 in of play is a starting value.
3. A `.c2d` from it opened and simulated in Carbide Create by the owner, then one cabinet.
4. Not built: the filler strips as parts (they are in the order of work, with sizes), the panel's notch as a cut file, the toolbox on the plan, other bench sizes (the 4 x 4 needs the 64 in one).

The standalone page it replaces is `shopProjects/kreg-table`. Its drafts in `cut/` were made before the cables were checked.
