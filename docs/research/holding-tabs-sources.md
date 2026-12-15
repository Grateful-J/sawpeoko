# Holding tabs: the sources

Researched 2026-12-15 for tabs that hold a nested part through its last pass and are then taken off with a flush-trim bit in a trim router.

The questions: how big, how many and how far apart; where on a part and where not; how Carbide Create sizes and stores them; what goes wrong when they are cut and when they are trimmed off.

**The short of it.** No standard or maker's table for tabs in plywood was found. The figures are from CAM guides and forums and they do not agree: 0.6 to 3.8 mm thick, 2 to 12 mm wide, 3 to 10 a part. They do agree on where: on straight edges, spread round the part, not at corners. Carbide 3D's own staff say how the program measures a tab, and it is not the same for its two outline toolpaths.

**Confidence.** High: the maker's staff or manual, or a file the program saved, read. Medium: a trade publication or a CAM maker's help. Low: a forum, a blog or a reseller. "Search summary only" means the page was not opened. NOT FOUND: looked for, not found.

## Documents

| Key | Document | URL |
|---|---|---|
| C3D-CUTOUT | Carbide 3D community, "New Settings for Cutout" (July 2026; William Adams is Carbide 3D staff) | https://community.carbide3d.com/t/new-settings-for-cutout/104909 |
| C3D-NEWCUT | Carbide 3D community, "New cutout tool path" (April and May 2026) | https://community.carbide3d.com/t/new-cutout-tool-path/102791 |
| C3D-WIDTH | Carbide 3D community, "Setting width of a cutout" (September 2026; Rob Grzesek is Carbide 3D) | https://community.carbide3d.com/t/setting-width-of-a-cutout/106370 |
| C3D-853 | Carbide 3D community, "New Cutout toolpath in CC v8 Beta Build 853" (July 2026) | https://community.carbide3d.com/t/new-cutout-toolpath-in-cc-v8-beta-build-853/104722 |
| C3D-STATUS | Carbide 3D community, "Status of Cutout toolpath" (July 2026) | https://community.carbide3d.com/t/status-of-cutout-toolpath/104804 |
| C3D-846 | Carbide 3D community, "Create Build 846" (May 2026), both pages | https://community.carbide3d.com/t/create-build-846/103505 |
| C3D-POLL | Carbide 3D community, "Poll: How to handle tabs on through cuts" (March 2022) | https://community.carbide3d.com/t/poll-how-to-handle-tabs-on-through-cuts/43116 |
| C3D-CONCEPT | Carbide 3D community, "Tabs conceptual error" (August 2025) | https://community.carbide3d.com/t/tabs-conceptual-error/95903 |
| C3D-TEAR | Carbide 3D community, "How do I avoid tab tear out?" (June 2023) | https://community.carbide3d.com/t/how-do-i-avoid-tab-tear-out/64641 |
| C3D-DEFAULT | Carbide 3D community, "Default tab size" (January 2025) | https://community.carbide3d.com/t/default-tab-size/86152 |
| C3D-V7 | Carbide 3D, "Carbide Create V7" | https://carbide3d.com/blog/carbide-create-v7/ |
| POPWOOD | Popular Woodworking, "CNC Linker Logs & Blanket Hut" | https://popularwoodworking.com/projects/cnc-linker-logs-blanket-hut |
| VEC-TABS | Vectric, Aspire 11 help, "Toolpath Tabs" | https://docs.vectric.com/docs/V11.0/Aspire/ENU/Help/form/Toolpath%20Tabs |
| FUSION | Autodesk, Fusion help, "Tabs reference" | https://help.autodesk.com/cloudhelp/ENU/Fusion-CAM/files/MFG-REF-2D-CONTOUR-TABS.htm |
| MICROV | Microvellum, "Overview & Tutorials: Nest Tabbing" (2026-11-11) | https://intercom.help/microvellum-knowledge-base/en/articles/14858821-overview-tutorials-nest-tabbing |
| FORGE | DesktopCNC Forge, "Using Tabs in CAM Software" (2026-06-25) | https://desktopcncforge.com/cnc-tabs-cam-guide/ |
| CNCDAD | CNC Dad, "CNC Work Holding 101" | https://www.cnc-dad.com/blog/work-holding-101/ |
| CRAFTG | Craftgineer, "10 Common CNC Routing Mistakes" | https://craftgineer.com/blog/cnc-routing-mistakes |
| GLUEIT | glue-it.com, "CNC Holding Tabs" (2021) | https://www.glue-it.com/tools/milling-machines/cnc-holding-tabs/ |
| WWGOA-HAND | WoodWorkers Guild of America, "How to Remove CNC Tabs" | https://wwgoa.com/video/remove-cnc-tabs-016433 |
| WWGOA-TABLE | WoodWorkers Guild of America, "Cutting CNC Tabs with a Router Table" | https://wwgoa.com/video/cutting-cnc-tabs-router-table-015599 |
| WOODCRAFT | Woodcraft, "Handheld Routing" | https://www.woodcraft.com/blogs/shop-knowledge-guides/handheld-routing |
| FWW-EDGE | Fine Woodworking, "Trim Edging Dead-Flush Every Time" (2012-04-02) | https://www.finewoodworking.com/2012/04/02/trim-edging-dead-flush-every-time |
| MAKITA | Makita, RT0700C / RT0701C trimmer, instruction manual | https://www.makita.ca/data/upload/owners_manuals/RT0701C%20-%20EN%20FR%20SP_Bill29.pdf |
| CRAFTED | Crafted Elements, 6 in base plate for the Makita RT0701C (reseller) | https://craftedelements.com/products/makita-rt0701c-xtr01z-drt50-palm-trim-router-base-plate-6-round |
| SAVED | Projects saved by Carbide Create 876: the shop's files (`tests/fixtures/c2d/`, and a private demo with tabs) | read 2026-12-15 |

## 1. How Carbide Create sizes and places a tab

| Item | As printed, or as saved | Source | Conf. |
|---|---|---|---|
| Height, **Contour** toolpath | "tab height is dependent on the bottom of the toolpath (for Contour) but invariant (for Cutout)" (staff) | C3D-CUTOUT | High |
| The same, worked | A user asks whether a 0.04 tab on a contour cut 0.010 past the bottom is 0.03 tall, and still 0.04 on a Cutout with 0.010 breakthrough. Staff: "Correct." | C3D-CUTOUT | High |
| The same, seen on a cut | "they seem to be keyed to the maximum cut depth, and not the bottom of the stock" | C3D-CONCEPT, C3D-POLL | Low |
| What makes tabs vanish | "cutting to a depth greater than Stock Thickness \| Tab Height"; "setting 'Stock to Leave' large in comparison to other parameters" (staff) | https://community.carbide3d.com/t/tab-issue-doesnt-show-up/80754 | High |
| Default height | "Tab Height (default == 3mm)" (staff) | C3D-846 p. 2 | High |
| Default size, as saved | Contour: `tab_height` 3, `tab_width` 11.999 or 12 mm, in files whose owner did not set them | SAVED | Medium (that they are the defaults is inferred) |
| Width | "The width of the tab is the narrowest point" | GLUEIT | Low |
| Whether the width is the wood left or the bit's travel | NOT FOUND from Carbide 3D. Measure one | – | – |
| Least width | "Looks like the min. tab width is 2mm or so" (staff, Cutout, build 853) | C3D-853 | Medium |
| Where tabs are kept | "Tabs are now a part of the vectors, not contour toolpaths" | C3D-V7 | High |
| A tab as saved | On the shape: `"tabs": [{ "index": 0, "pos": [x, y], "u": 0 }]`, `pos` on the outline in sheet millimetres, `index` and `u` 0 in every one of 60 read, on imported outlines and on rectangles. On the toolpath: `ignore_tabs` false, `tab_height`, `tab_width` | SAVED | High for what was read |
| Ramps and tabs | "Ramp doesn't honor the tab in CC" | C3D-TEAR | Low |

## 2. The Cutout toolpath

| Item | As printed | Source | Conf. |
|---|---|---|---|
| It may cut a wider slot | "Cutout Type allows selecting whether the tool will only make a narrow cut, or if it will make two passes around the perimeter, or if the software will choose automatically betwixt those two options" (staff) | C3D-NEWCUT | High |
| When it does | "It switches to a double path if you're likely to end up slotting too deep" (Carbide 3D) | C3D-WIDTH | High |
| What it goes by | "auto choosing normal or wide is determined by an interaction between the diameter of the tool and the thickness of the stock" (staff) | C3D-STATUS | High |
| Seen in birch | 18 mm: "The software automatically chose dual (wide) paths." 12 mm: "it chose a single (normal) path" (bit not given) | C3D-STATUS | Low |
| How much wider | "It uses the default stepover, which is the radius of the tool" | C3D-WIDTH | Low |
| One width, always | "If you just want to cut the width of the tool ('slotting'), you can use a contour cut" | C3D-WIDTH | Low |
| Depth per pass | "it seems to calculate the number of Z axis passes and then changes the depth per pass that you specify with an average depth value" (build 845 beta) | C3D-NEWCUT | Low |
| Tabs that come and go | "Sometimes when I run the simulation the tabs show up and sometimes they don't. Same thing on the actual run" (build 853 era). Staff saw none in that file until the toolpath was rebuilt | C3D-STATUS | Low |
| Any of these in build 876 | NOT FOUND | – | – |

## 3. Size, count and spacing

| For | Thick | Wide | How many | Source | Conf. |
|---|---|---|---|---|---|
| Thin plywood, small part | 0.6 to 1.0 mm | 3 to 5 mm | 3 to 4 | FORGE | Low |
| Large heavy panel | 1.5 to 2.0 mm | 6 to 8 mm | 6 to 10 | FORGE | Low |
| General | "Half your material thickness, or about 1/16" to 1/8" (1.5-3mm)" | 1/8 to 1/4 in | "3-4 per cutout for small parts, 6-8 for larger profiles" | CNCDAD | Low |
| General | half the thickness | 3 to 5 mm | "one every 4 to 6 inches of perimeter, minimum three per piece" | CRAFTG | Low |
| Plywood parts with no waste between them | 0.1 in | 1 in | – | POPWOOD | Medium |
| 1/2 to 3/4 in Baltic birch, compression bit, 2 passes | 0.15 in | 0.4 in | 2 to 6 | C3D-TEAR | Low (and it tore: section 5) |
| One user's habit | 0.125 in | 0.25 in | – | C3D-DEFAULT | Low |

- Thin or thick: "thinner-but-more beats thicker-but-fewer"; thick tabs "tear out grain" (FORGE, about tabs snapped or sawn off).
- Long thin parts: "put a tab near each end and one in the middle so the part cannot vibrate" (FORGE).
- Scrap: "Scrap parts can also come free and ruin your day"; with two tabs a piece "would have a chance to rotate" (GLUEIT).
- A standard, a plywood maker's or a bit maker's figure: NOT FOUND.

## 4. Where on the part

| Rule | As printed | Source | Conf. |
|---|---|---|---|
| Not at corners | "try to avoid placing the tabs at corners, whilst still trying to use the options above" (Avoid corners and curved regions) | VEC-TABS | Medium |
| The same | "Place tabs on straight edges, never on corners or delicate features, and spread them evenly" | FORGE | Low |
| The same | "on straight edges, not corners or inside curves" | CRAFTG | Low |
| Spread round | "Distribute them evenly around the perimeter. Don't cluster them all on one side" | CNCDAD | Low |
| **Parts with no waste between them** | "Since there is no waste material between most of the parts, tabs need to be added opposite of each other" | POPWOOD | Medium |
| Away from the sheet's edge | "Minimum Distance from Sheet Edge" is a setting; no figure | MICROV | Medium |
| On an edge that will not show, or off a joint's edge | NOT FOUND as a rule. Section 5 says what a tab does to the edge it is on | – | – |

## 5. What a tab does to the edge

| Item | As printed | Source | Conf. |
|---|---|---|---|
| Tear-out | Baltic birch, compression bit: "small tearout on the plunge-side of the tab … enough to cause a ~1/4" sliver to be broken off and essentially ruins the component" | C3D-TEAR | Low |
| Which face | "the plunge back down is putting stress on the bottom of the board and basically pushes the material out" | C3D-TEAR | Low |
| Plunge speed | 80 in/min tore badly; 30 in/min "better, but still there" | C3D-TEAR | Low |
| What is under it | "If it's right over one of the Hybrid Table T-Slots, there will be no MDF behind it to provide support" (Winston Moy, Carbide 3D) | C3D-TEAR | Medium |
| Compression bit set too shallow | its first pass must be deeper than its up-cut tip, or the top chips | [feeds-speeds-sources.md](feeds-speeds-sources.md) | as there |

## 6. Taking them off with a trim router

| Item | As printed | Source | Conf. |
|---|---|---|---|
| The way | "Remove using a handheld router and a panel pilot router bit" and "Sand any remaining bumps. The router bit might leave behind some small bumps" | WWGOA-HAND | Medium |
| Or on a router table | "This can be done using a router table or hand-held router" | WWGOA-TABLE | Medium |
| A flush-trim bit works well | "Remove the connecting tabs. A straight flush-trim bit works well for this" | POPWOOD | Medium |
| The bearing needs an edge to ride | "The bottom-mounted bearing on a flush-trim bit rides along a reference surface below the piece to be trimmed" | WOODCRAFT | Medium |
| Tipping | "it's important to prevent the router from tipping. To keep it flat, orient one handle over the workpiece, applying firm downward pressure" | WOODCRAFT | Medium |
| At a corner | "When rounding a corner, rotate the router to maintain handle orientation and downward pressure over the workpiece" | WOODCRAFT | Medium |
| Small bases tip | "Most compact trim routers come with small OEM base plates that tilt or tip while in use due to their small footprint" | CRAFTED | Low (sells the larger plate) |
| On an edge, by hand | "Balancing a handheld router on a workpiece edge is an awkward and error-prone way to flush-trim" | FWW-EDGE | Medium |
| Feed direction | "When doing edge cutting, the workpiece surface should be on the left side of the bit in the feed direction" | MAKITA p. 5 | High |
| End of a cross-grain cut | "the unsupported fibers at the end of a cross-grain cut are likely to blow out to some degree" | WOODCRAFT | Medium |
| A trim router's base size | 3 1/2 in for the RT0701C | McMaster-Carr, search summary only | Low |
| How far from a corner to keep a tab | NOT FOUND | – | – |
