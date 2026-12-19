# Hold-down screws on the Shapeoko 5 Pro bed: the sources

Researched 2026-12-19, for screws that hold a 4 x 4 sheet to the MDF slats of Carbide 3D's Hybrid Table without a screw reaching a T-track or the bit reaching a screw.

**The short of it.** The maker gives the spacing of the T-tracks and a drawing of the slats. It does not say where the first track lies from X zero, so that is measured at the machine. A #8 coarse-thread screw with a washer or truss head is the screw for MDF. No source gives a number of screws, a spacing, or a pull-out strength in MDF.

**Confidence.** High: the maker's page or drawing, read. Medium: a trade page, a seller or a fastener maker. Low: a forum. NOT FOUND: looked for, not found.

## Documents

| Key | Document | URL |
|---|---|---|
| HYBRID | Carbide 3D, "About the Hybrid Table" | https://carbide3d.com/shapeoko/hybrid-table/ |
| SPECS | Carbide 3D, "Shapeoko 5.1 Pro Specifications" (titled 5.1; not checked against the 5) | https://carbide3d.com/shapeoko/shapeoko5pro-specs/ |
| SLAT | Carbide 3D, "S5 4x4 - MDF Filler", 2 pages (page 2: the 4x2 and 2x2 slat) | https://my.carbide3d.com/pdf/CS-S5-MDF-REFERENCE.pdf |
| SWEEPY | Carbide 3D, "Sweepy Pro S5 Pro Instructions" | https://my.carbide3d.com/pdf/sweepy-pro-s5-instructions.pdf |
| FRM-DIA | Carbide 3D community, "Hybrid Table Slat Diagram/Model" (July 2026; wmoy is Carbide 3D staff) | https://community.carbide3d.com/t/hybrid-table-slat-diagram-model/105041 |
| FRM-BOLT | Carbide 3D community, "I need bolt hole pattern for hybrid table" (November 2026; users) | https://community.carbide3d.com/t/i-need-bolt-hole-pattern-for-hybrid-table-on-a-shapeoko-5pro/108191 |
| LAGUNA | Laguna Tools, "CNC hold-down strategies" | https://info.lagunatools.com/cnc-hold-down-strategies |
| ETB | Engineering ToolBox, "US Wood Screws - Pilot Holes" | https://www.engineeringtoolbox.com/wood-screws-holes-d_1519.html |
| TRUSS | "Modified Truss Head Drywall Screws, Fine Thread", a size sheet ("offered as a guide") | https://cdn2.shopify.com/s/files/1/0056/7856/3437/files/Stdrywallmodt.pdf |
| KREG | Rockler, "Kreg #8 Coarse-Thread Washer-Head Pocket Hole Screws" | https://www.rockler.com/kregreg-coarse-fine-maxi-loc-square-drive-washer-head-pocket-hole-screws-8-screws |
| BIGT | Do it Best, "Big Timber #8 x 3/4 In. Modified Truss Head Sharp Point Wood Screw" (search summary only) | https://www.doitbest.com/product/225736/big-timber-8-x-3-4-in-modified-truss-head-sharp-point-wood-screw-1-lb-225736/ |
| RAPTOR | Raptor Nails & Staples, application and technical pages | https://www.raptornails.com/product-applications/ and https://raptornails.com/technical-information/polymer-composite-nails.php |

## The bed

| Fact | Value | Source | Conf. |
|---|---|---|---|
| Between T-track middles | 4.04 in ("Center-to-center"); 102.6 mm | SPECS; FRM-DIA | High |
| Slat thickness | 18.00 mm | SLAT page 1 | High |
| Slat length, 4x4 | 1244.60 mm | SLAT page 1 | High |
| Slat width | 75.00 mm, on the 4x2 and 2x2 page; the 4x4 page gives no width, and its picture scales to about the same | SLAT | High for page 2, read off for page 1 |
| Slat bolts | on the slat's centre line, in 11.00 mm counterbores; on a 4x4 slat 25.4, 423.4, 821.2 and 1219.2 mm from one end | SLAT | High |
| Slat over the track | "it will stand proud of the t-slots by approximately 3mm" | HYBRID | High |
| Travel, 4x4 | 48.7 x 48.7 in | SPECS | High |
| First track from X zero or from the bed's edge | NOT FOUND. A user: the drawing "gives the Y location but not the X" | FRM-BOLT | Low |
| Bolts against the drawing | "there are slight tolerances in how the holes are milled and how the extrusions butt up" | FRM-BOLT | Low |
| Dust boot | its clear ring about 2 mm over the work | SWEEPY | High |

## The screw

| Fact | Value | Source | Conf. |
|---|---|---|---|
| Thread for MDF | "Coarse thread pocket hole screws ... Their threads provide a good grip in the MDF spoil board." | LAGUNA | Medium |
| #8 clearance hole | 11/64 in (4.37 mm); the shank is 0.164 in | ETB | Medium |
| #8 modified truss head | 0.401 to 0.441 in across, 0.070 to 0.083 in high | TRUSS | Medium |
| Lengths sold, washer head | 1, 1-1/4, 1-1/2 in | KREG | Medium |
| Length sold, truss head | 3/4 in | BIGT | Low |
| Kreg's #8 washer head, width and height | NOT FOUND | | |
| Pull-out from MDF; screws a sheet; their spacing | NOT FOUND | | |

## The method

- "When you're planning on screwing your workpiece to the spoil board it's best to include the screw locations in the design and toolpaths. This allows you to double-check the locations to make sure the router bit won't hit the screws" (LAGUNA).
- Tape the work, run a first toolpath that only finds the screws' places, then drill and drive them, then run the rest (LAGUNA).
- Double-faced tape: pieces about 1 x 1 in every 4 to 6 in, both faces clean and flat, 60 °F or warmer (LAGUNA).

## Where no screw fits

Composite (plastic) nails: "Cut, shape, and sand without damaging bits, blades, or abrasives"; the maker lists "Spoilboard fastening" for CNC work; "Only 3/8 in penetration into bottom layer required" and "Shortest nail length recommended"; a 15 gauge one holds 113 lb in withdrawal and 43 lb in shear; "Nail must be broken to separate" (RAPTOR, Medium, the maker's own claims). Which nailers drive them, and how they do in birch plywood: not read.

## What Sawpeoko does with it

| Number | Value | Where from |
|---|---|---|
| Between tracks | 102.6 mm, and as measured when that agrees within 0.5 mm a space | SPECS |
| From a slat's middle | 12 to 27.5 mm: 12 clears an 11 mm counterbore with a 4.2 mm screw by 4.4 mm; 27.5 is 10 mm inside a 75 mm slat's edge | SLAT, then our arithmetic |
| Screw head allowed for | 11.2 mm | TRUSS, the widest |
| Head to the nearest cut | 3 mm | our starting value |
| Screw to the sheet's edge | 19 mm | our starting value: 1/2 in out of square, and half a head |
| Into the slat | 9 to 14 mm, so 4 mm is left over the aluminium | our starting value; an 18 mm slat, not yet skimmed |
| Between screws | 250 mm, 120 when a sheet gets fewer than four; 12 at most | our starting values |
| Hole | 5 mm, or 7 under a 1/4 in bit; 1 mm is left at the bottom | ETB for the least; our starting values |
