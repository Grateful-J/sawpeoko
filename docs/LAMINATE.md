# Laminate you glue on yourself

For a color with no edge banding to match: buy the laminate in sheets, glue it on and flush trim it. The sources are in [research/laminate-sheet-sources.md](research/laminate-sheet-sources.md).

## What the sizes mean

Every size you type is the finished one. The laminate comes off the wood.

| Face | What the wood does |
|---|---|
| Door, drawer face, blind panel: both faces | The wood is its sheet's thickness. The finished front is two layers thicker, and stands that much further out. |
| Any edge with a strip | The wood is cut one layer short at that edge. |
| A side | The box is one layer narrower. |
| Underneath | The box is one layer shorter and starts one layer up. Only with no toe kick. |
| End panel: both faces | Two layers thicker. The row makes room for it. |
| Filler, toe kick, toe kick skin: the face | The wood of a filler or a skin stands one layer back. |
| Top, back, insides | Nothing. |

A hole is measured from the finished face. A hinge cup is 13 mm deep once the laminate is on, so with 0.9 mm laminate the router bores 12.1 mm. A door needs 3 mm of wood left behind the cup, or it is refused.

A door's weight counts its laminate at 1,350 kg/m3, the least the makers give. A heavy door can need one more hinge than the same door bare.

The model shows the wood as it is cut. The fit report (`src/fit`) puts each layer back on before it measures a gap.

## Setting it up

1. **Project setup > 5 · Cabinets > Laminate facing.** Type the laminate's own thickness, measured with calipers, and its name. Set **Comes as** to **Sheets I cut and glue**.
2. Check the sheet size. Tick **Plain color** if a piece may turn on the sheet.
3. Pick what goes on the doors and under the uppers. A wood tone under the uppers is **Another laminate**, with its own name and thickness. It keeps its grain.
4. Press **Apply**. New cabinets take it. For cabinets already drawn, press **Use the project's laminate** in **Rows and base frames**.
5. On each cabinet with a side that shows, set that side to **Laminated by hand** in **11 · Ends, fillers and openings**.

One cabinet can differ: its picks are at the top of **10 · Edge banding**. A bottom set to **Bare** there stays bare and is not listed as a difference.

## The order

1. Glue each edge strip on and trim it flush.
2. Then the faces, over the strips.
3. Open the hinge cups and pull holes through the laminate, from the holes in the wood.
4. Assemble the box and check it is square. Then the bottom, then the sides.

## The pieces

Each piece is on the shopping list of the part it covers, at its finished size: `Laminate, <name>, 0.9 mm: door face 765.2 x 606.4 mm`. The first number runs along the sheet, the way the part's grain is set to run. `readPiece` in `plugins/cabinet-generator/laminate.js` reads it back.

## How many sheets

The shopping list has a **Laminate** group: the sheets to buy, a price for each, and spares. **Laminate cut plan** shows every sheet drawn, each piece numbered, and which part it goes on. **Save as PDF** is the same for the bench.

- Each piece is cut larger than it finishes by what Project setup says. Between two pieces is the track saw's kerf.
- Every cut goes straight across, so a track saw can make it.
- The count is a real layout, not areas added up. It is the best of 48 tries, and the plan says what the area alone would ask for. No layout can use fewer than that.
- A second check works out each sheet again: every piece there once, on the sheet, a saw cut apart. A layout that fails it shows no count.
- A piece larger than the sheet is named and not counted. Use a bigger sheet, or plan a seam.
- The 10% for spares is a starting value of ours, rounded up to a whole sheet. Set your own.

The layout is in `src/cutlist/laminate.ts`.

## Lights under the uppers

- **Room layout > 6 · Under-cabinet lights** plans from the face of the laminate. Height over the counter, spacing and lit lengths are the finished cabinets'.
- Glue the laminate under the uppers first, then fix the channel to it. Drill its screw and wire holes through the laminate and the bottom.
- An upper with laminate under it and a bare one hang level at their finished bottoms, so one channel runs across both.

## In the room

The model holds the wood. Room layout asks the Cabinet generator how far each cabinet's laminate stands out past it, and spaces the finished cabinets: a 30 in opening between two laminated sides is 30 in clear once they are glued up. With the Cabinet generator off, it measures the wood.

## Settings a cabinet keeps

`lamName`, `lamThick`, `lamEdges`, `lamFronts`, `lamUnder` (`same`, `other`, or `none` for a bottom left bare on purpose), `lamUnderName`, `lamUnderThick`. None of them is stored for a cabinet without laminate.

## Order 4 × 8 sheets for the 4 × 4 bed

Open **Cut list → Shopping list → 4 × 8 sheet order** with the full cut list. The estimate runs on a copy and leaves the model, undo history, machining files and shop's stock settings alone. Use it in place of adding up the regular shopping rows for these parts.

- It assumes the dealer has already laminated both faces of the doors and drawer fronts. Turn off rotation for directional fronts. The rest of the cabinet plywood goes to plain Baltic birch. Drawer boxes, back stock, purchased fittings and lumber stay on their own regular rows.
- Thicknesses come from the cut list. Check the actual material with calipers. Changing thickness or edge treatment calls for rebuilding the cabinet. If loose laminate is still specified for front faces, the estimate asks for that correction first.
- One supplier sheet makes two shorter blanks. Each blank is 48 in across and half of (96 in less the saw kerf) along the grain. With a ⅛ in splitting cut this is 47 15/16 in. Nesting takes the CNC margin off that actual blank. Oversize parts take full sheets with saw spacing and trim. With no overflow settings, the shop's editable saw starting values are a ⅛ in kerf and ¼ in trim.
- For each stock and thickness take half the number of short blanks rounded up, then add the number of full sheets. The stock groups never share a sheet. A missing placement stops the count. An odd half is left over. No spares are added. The result is one achievable layout. Other cutting sequences can use fewer sheets.
- Set loose laminate to **Sheets I cut and glue** and update existing cabinets first. Edge strips and other actual pieces come from the included parts. **Paint visible faces** adds temporary allowances for unassigned ends and upper bottoms. Choose which ends show. These use the whole finished rectangular face and leave the cabinet sizes unchanged until you update the cabinet. Faces already in the model stay in the list.
- Set the extra **per edge**. With ¼ in on each edge, a 24 × 36 in face takes a 24½ × 36½ in blank. A separate gap at least as wide as the saw cut stays between blanks. Allow for damaged factory edges before ordering. Choose the sheet size and check the pattern. An impossible placement blocks the laminate total and CSV.
- Expand a sheet for a numbered drawing. Save the layout CSV before closing. Coordinates start at the upper left of each diagram, in inches. This is a measuring plan for oversize rectangles. Use the regular checked machining workflow for cabinet files.

### Fronts already laminated by the dealer

In Project setup → Stock, check **Dealer laminated both sides of the fronts**. Measure the plain Baltic birch and the finished double-faced sheet separately, even if both are sold as ¾ inch. Only doors and drawer faces use that second sheet. The two materials can share the same measured thickness. Drawer box, bottom, back and lumber settings stay separate.

Choose sheet laminate for strips and exposed surfaces. Pick the underside treatment for uppers. In **Edge banding**, check the exposed left or right side on each cabinet. An end already occupied by a filler or panel stays under Ends. Rebuilding accounts for the laminate inside the finished cabinet size. Only the edges of factory-faced fronts take loose strips.

For existing cabinets use **Rows and base frames → Use plain boxes and dealer-faced fronts**, then apply the project laminate to any remaining cabinets with roll banding. Each rebuild can be undone separately. Review custom assemblies, voids and base frames separately before cutting. Check the cut list for any older thicknesses. In **4 × 8 sheet order** the side buttons reserve extra blanks for pricing only. Choose rotation only for nondirectional finishes. The CSV is a measuring layout, with trim allowance included on loose pieces. Rebuild with the measured sheets and regenerate toolpaths before cutting.
