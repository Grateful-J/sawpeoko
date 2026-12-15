# Short CNC blanks on a Shapeoko 5 Pro

## What has to clear

The [Sweepy Pro manual, p. 1](https://guides.carbide3d.com/files/manuals/s5-sweepy-pro.pdf#page=1) calls out the BitSetter as an obstruction and requires removing the lower boot and fully raising the top for a tool change. [Owners have reported contact](https://community.carbide3d.com/t/low-profile-bitsetter-to-safely-coexist-with-sweepy-pro/106602). Their mounting positions and modifications do not establish clearance on another machine.

The [Hybrid Table](https://carbide3d.com/shapeoko/hybrid-table/) has aluminum supports and fasteners under the MDF. [Essential clamps](https://shop.carbide3d.com/products/essential-clamps) and [owners' experience securing large sheets](https://community.carbide3d.com/t/clamps-hold-downs-of-front-and-back-edges-of-the-4x4-so5-pro/78407) give no universal edge allowance. Cupping can change how well a blank sits. Inspect attachment locations and depth on the actual table.

Install repeatable stops square to the axes. Check stock size, seating, flatness, clamp reach, holder and boot overhang at working height and every travel move, including probing, tool changes and return. A rear stop and a change in depth move the front-left origin. The [BitZero V2 guide](https://guides.carbide3d.com/files/pdf/BitZero_V2_Shapeoko.pdf#page=14) covers Z-only probing. Verify the actual workpiece top on each load. [BitSetter](https://shop.carbide3d.com/products/bitsetter) accounts for a change in tool length. It cannot measure stock thickness or seating.

## Front-left registration

With a fixed front-left reference, shortening X pulls the right edge away from a front-right obstruction. Shortening Y moves only the rear edge. The [5 Pro assembly manual, section 7.2](https://guides.carbide3d.com/files/pdf/shapeoko5pro_assembly_2.pdf#page=53) positions the BitSetter near the front. The [advertised 4 × 4 area](https://carbide3d.com/blog/introducing-shapeoko-5-pro/) and [one 5 Pro owner's origin problem](https://community.carbide3d.com/t/48x48-why-won-t-it-cut/100650) give no calibrated offset from any particular bracket.

Carbide 3D pairs the [S5P corner square](https://carbide3d.com/3d-print/corner-square/) with the [S5P edge guide](https://carbide3d.com/3d-print/edge-guide/). The guide uses M6 hardware with Teez Nuts. Try a second contact farther up the left edge. Verify alignment against actual machine motion, allow room for the probe and keep separate hold-downs. A printed locator alone does not restrain uplift.

## Math

X runs along the stock length, Y across the width. Use measured stock limits for the actual registration and fixture setup. The published machine travel is only an outer limit. The batch tool does not model machine obstacles.

- A starting example uses a 45 in target, a 1/2 in band and 1/4 in of positioning error on each edge. These are trial values. Measure the entire footprint that must stay clear. Allow for the largest combined inward error from cutting, squareness and registration.
- For an outside profile the bit centre runs one radius outside the part and the cutting edge another radius. Pocket extensions are bounded by half the nested gap. Expand each part rectangle by the greater of the widest assigned cutter diameter and half the gap, plus the error. Use the larger of this expansion plus the band, existing trim and kerf for the margin. With an 8 mm cutter and a 25/64 in gap this gives 1.06496 in per side, leaving about 45.8701 × 44.3701 in on a 48 × 46.5 in blank.
- Minimize sheet count at the selected maxima. Prefer more short sheets on ties and retry each remaining sheet at the target with the same parts. Allow only the stock's legal orientations. A sheet that fails the retry keeps its full dimensions. Saw sheets and lumber have their own allowances. A tighter maximum or wider band can add blanks and move parts to the track saw.
- For each part, a square at the front right can extend by the greater of its right and front gaps before touching it. Take the minimum across all rectangles. Put the emptiest corner at the front right by moving rectangles as whole units, preserving machining faces and matched groups. The map measures after expansion, rounded down. Even a large square cannot certify clearance for a particular dust boot or rapid move.
- Report actual stock area after trimming. Efficiency excludes the crosscut offcut. For a two-up crosscut, check both lengths plus saw loss and end allowances against the measured parent sheet. Count each thickness and material separately. Keep saw stock separate.
