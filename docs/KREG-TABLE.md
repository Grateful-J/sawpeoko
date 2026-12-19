# The Kreg table planner

**Shop › Kreg table…** plans a 64 x 64 in Kreg bench with a 4 x 4 Shapeoko on it: where the machine's boxes stand, whether their cables reach, and the drawers and shelves underneath.

1. **Look at the top line.** It says whether the table works. When it does not, it says why and what to change.
2. **Drag a box** on the plan, or click it and use the arrow keys (Shift for 4 in). The spindle box starts at the back left and the controller at the back right, where the machine's own cables come out.
3. **Read the cable.** Solid green reaches along the frame. Dashed orange reaches only cutting across under the table. Dotted red does not reach. Dotted grey has no published length.
4. **Pick what goes underneath**: a layout, or each bay by itself, and what the drawers run on.
5. Open **Measurements**, tape what came from photos, caliper the three sheets, and tick **I measured these**. Changing a measurement or applying project sheets clears this check. Missing or invalid saved measurements also clear it. Recheck before placing the cabinets. Until then the parts are named DRAFT.
6. **Put it in the model.** Each cabinet becomes a component in the cut list, nested and exported like any other. The bench, the machine and the cables are drawn in a locked group and never cut. Press it again after a change: the old table is replaced. One undo takes it back.

## Cables

Most lengths are one owner's tape from Carbide's forum, because Carbide prints few of them. **Measure yours** and type it in the last column; it is used from then on. Clear the box to go back to the shipped length. Takes 20 ft, 6 ft 6 in or 78.

A machine cable that is too short stops the table from going in the model. A USB cable or a power cord only warns, since a longer one can be bought.

## The E-stop

Never out front, never more than 14 in under the table, and never behind a cabinet. There are four ready places with the cable's slack beside each. A cabinet under the E-stop is built 4 in lower, so a hand goes in over it.

## Where it is kept

In the project file once it is in the model, and the last one planned on this computer. **Open a design** also reads the `.json` files the older planner page saved.

Where every number is from: [research/kreg-table-sources.md](research/kreg-table-sources.md). Changing the planner: [KREG-TABLE-HANDOFF.md](KREG-TABLE-HANDOFF.md).
