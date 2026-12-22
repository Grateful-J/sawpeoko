# Holding tabs

Sawpeoko's Carbide Create files come with tabs in them, unless **Project setup > Router > Parts held by** says the parts are held another way. This page says where they go, why, and how to take them off. The documents behind it are in [holding-tabs-sources.md](research/holding-tabs-sources.md).

**Not cut yet (2026-12-15).** Open a file in Carbide Create, look at the simulation, and cut scrap before a real sheet.

## What a tab is

A bridge of wood across the bit's slot, left at the **bottom** of the sheet by the last pass: 12 mm wide and 3 mm thick in 1/2 in and 3/4 in plywood, 1.5 mm thick in 1/4 in. It is on the face that is **down** on the machine:

- **A side, top or bottom:** its outside face, since dados are cut face up.
- **A door:** its front, since the hinge cups are bored from the back. A chip there shows on a bare or prefinished door. Where laminate is glued on after cutting, it covers the chip, so trim the tabs before the laminate goes on. On a door from a sheet the dealer laminated nothing covers it: cut the scrap door first ([Hardware tests](HARDWARE-TESTS.md#doors-the-dealer-laminated)).

## Where they go

In this order of importance:

1. **The part holds.** Four tabs at least, spread along it and round its middle, so it cannot turn or tip. Every part has three separate ways through the tabs to the sheet's edge.
2. **The trim router sits flat.** Tabs are on straight edges, 2 in from a corner to the tab's middle. A part too narrow for that (a 4 in stretcher's end) gets them 1 in from the corner, and the run sheet says which. A round part has no corners: its tabs go anywhere on its rim, and the bit's bearing follows the curve.
3. **The bearing has an edge to ride.** Under a dado, at least 6 mm of clean edge is left between the dado's floor and the tab, or no tab goes there.
4. **Edges that show are left alone.** Tabs go first on edges that end up inside a joint, then on back and end edges. A cabinet's front edges and a drawer's top edges get one only when the part cannot be held without it, and the run sheet says so. A door shows all round, so its tabs are trimmed and sanded like any door edge.
5. **Parts side by side share tabs.** They are a bit's width apart, so a tab on one is opposite a tab on the next. Otherwise the second part's cut takes the first one's tab away.

A part that cannot be held this way is refused by its tag, and no file is saved. Hold that sheet with tape, screws or vacuum.

## Hold the waste too

A tab holds a part to the waste, so it holds only as well as the waste is held. Along the sheet's edge the waste is a thin strip: with the 1/2 in edge margin and the 8 mm bit, 4.7 mm (3/16 in) wide. Sawpeoko puts a tab on a wider piece when there is one as good, but a full sheet has many on that strip. Screw or clamp every wide piece of waste, and tape or clamp the strip along its length, not only at the corners.

**An opening has no tabs.** The middle of an opening through a part (a sink base's service opening) is waste, and its cut goes all the way round, so it comes free under the bit. The sheet's page draws it dashed and the run sheet draws it dotted, each with its size and one line before the cut: screw or tape that middle down. Tabs there would be a new kind of cut, and none has been tried on scrap.

## The numbers

**Every number here is a starting value.** No standard, plywood maker or bit maker gives one for cabinet parts, and the guides that give figures do not agree. They are in one place, the top of `src/nesting/tabs.ts`.

| What | Value | What it rests on |
|---|---|---|
| Width | 12 mm | Carbide Create's own, as the shop's files have it |
| Thickness | 3 mm, never over half the sheet | Carbide Create's own; guides say 0.6 to 3.8 mm |
| Thinnest allowed | 1.2 mm | More wood than the guide that gives figures for a heavy panel starts at |
| Tabs on a part | 4 or more | Guides say 3 to 4 on a small part, 6 to 10 on a large one |
| Along the part | no point over 300 mm from a tab in 1/2 in and 3/4 in, 200 mm in 1/4 in | Ours. Up to 500 mm in 3/4 in and 360 mm in 1/2 in, only to keep a tab off an edge that shows |
| From a corner | 50 mm, or 25 mm where there is no room | Ours: a bit over half a 3 1/2 in router base. Guides say "never on corners" and give no distance |
| Clean edge for the bearing | 6 mm | Ours |

**Why 3 mm is typed as 3.5 mm.** On a Contour toolpath Carbide Create measures a tab from the bottom of the cut, and the cut goes 0.5 mm past the sheet. So the file says 3.5 mm to leave 3 mm.

**Why a Contour and not a Cutout.** A Cutout can choose by itself to go round twice and cut a wider slot. These parts are one bit plus 1/16 in apart, so a wider slot would cut into the next part. A Contour always cuts one bit wide.

**Why 3 mm is the most with a compression bit.** The bit rises over each tab. If it rises too far, its up-cut part reaches the top face and chips it. In 1/4 in plywood there is no room to avoid that, so the top face may chip over a tab. Those parts are backs and drawer bottoms, whose edges sit in grooves.

## What it costs

About one second of machine time a tab: one lift and one plunge, in the last pass. No bit change. The run sheet's time counts each one; the time on screen counts four a part. The trimming is by hand, about four tabs a part.

## Taking them off

The run sheet's map marks each tab **T**.

1. **Saw or chisel through each tab**, across its middle. Do not lever the part out: a torn tab takes veneer with it. On a door, tape the front along the edge first.
2. **Turn the part over, tabs up**, and clamp it.
3. **Set a flush-trim bit with its bearing on the end** so the cutter reaches just past the tab (4 mm below the base) and the bearing rides the clean edge under it. Check this on a part with a dado along its edge: the bearing must be above the dado.
4. **Keep the base flat on the part**, with your weight over the part and not over the edge. Near a corner, clamp a scrap of the same thickness beside the part for the base to sit on.
5. **Move with the part on the left of the bit**, as the router's manual says. Start on clean edge before the tab, and end on clean edge after it.
6. **Sand what is left.** On a joint's edge a bump holds the joint open: run a straightedge along it.

## If something is wrong

- **A tab tears the bottom face:** check the spoilboard is whole under it, then lower the outline bit's plunge rate. One shop on Carbide 3D's forum had less tearing at 30 in/min than at 80. Sawpeoko writes a fifth of the feed at most: 17 in/min for the 8 mm bit.
- **A tab is missing in the simulation:** do not cut. The check in Sawpeoko (**Check Carbide Create file**) says when a tab would be cut away.
- **A part moved:** stop. Say which part and sheet, and hold the next one another way until it is understood.

## Not known

- Whether Carbide Create's tab width is the wood left or the bit's travel over it. If it is the travel, the 8 mm bit leaves 4 mm of wood at the narrowest, not 12. The tests hold every part either way, with any two tabs gone. Measure the first one.
- How much the thin strip at the sheet's edge gives when the bit pushes on a part tabbed to it. Watch it on scrap.
- How hard a tab can be pushed before it breaks. No source was found, and nothing here was worked out from a load.
