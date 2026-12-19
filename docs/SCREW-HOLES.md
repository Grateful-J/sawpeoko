# Screw holes in the waste

Project setup > Router > **Screw holes in the waste**. Off until you turn it on. Not cut yet.

With it on, **Carbide Create files** saves a second file beside each sheet's: `... - screw holes.c2d`. Run it first, drive the screws, then run the sheet's own file. The sheet's own file is the same with the setting on or off.

## Set it up once

1. Set X zero where the left edge of a sheet sits. Put stops there, so every sheet sits in the same place.
2. Take the sheet off. Jog until the bit is over the middle of the first T-track right of zero. Read X in Carbide Motion.
3. Do the same at the last T-track a sheet covers.
4. Type both. They must be a whole number of 4.04 in (102.6 mm) spaces apart, or no holes are given.

## Where a hole goes

In the waste, never in a part. Over the MDF, clear of the T-tracks and the slats' bolts. A screw's head stays 3 mm or more from every cut. Each hole stops short of the bottom, so the bit never reaches the bed.

The holes are cut with the bit the sheet's own file starts with: no extra bit change.

| First bit | Hole | By hand |
|---|---|---|
| 1/8 in | 5 mm | in 3/4 in sheets, the last 4 to 6 mm: its flutes are 15 mm long |
| 1/4 in | 7 mm | nothing |
| 8 mm | a 2 mm deep mark | drill it through: 8 mm is too wide for a #8 screw's head |

## The screws

#8 coarse thread, with a washer head or a modified truss head. Not a longer one: it would reach the aluminium under the MDF. Raise the dust boot over the heads: its ring rides about 2 mm over the sheet, and a head is about 2 mm high.

| Sheet | Screw |
|---|---|
| 3/4 in | 1-1/4 in |
| 1/2 in | 1 in |
| 1/4 in | 3/4 in |

## Where no screw fits

The parts are packed into the far left corner, so the waste is along the near and right edges. The run sheet names each corner no screw is near. Use double-sided tape there, or composite nails, which a bit can cut. The bit cuts where a clamp would sit.

The sources: [research/hold-down-sources.md](research/hold-down-sources.md).
