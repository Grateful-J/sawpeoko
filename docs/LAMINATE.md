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

## Settings a cabinet keeps

`lamName`, `lamThick`, `lamEdges`, `lamFronts`, `lamUnder` (`same` or `other`), `lamUnderName`, `lamUnderThick`. None of them is stored for a cabinet without laminate.
