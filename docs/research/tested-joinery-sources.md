<!-- Why this file exists: on 2026-12-13 the owner asked what the open square at the front corners of every top was, and whether the app's joints are "based in facts, and engineered properly". It holds only what the sources say. The plugin's numbers from it: plugins/cabinet-generator/joints.js. -->

# Carcass, back and drawer joints: the standard's rules and the tested drawings

Read 2026-12-13. The PDFs were downloaded and their text extracted; the drawings were rendered and viewed (marked **[drawing]**). Nothing here comes from a search snippet.

**Documents**

| Key | Document | URL |
|---|---|---|
| AWS2-FULL | AWI/AWMAC/WI *Architectural Woodwork Standards*, 2nd ed., October 1, 2014, the whole book. Section 10, "10.4.7 Assembly Rules" | https://woodworkinstitute.com/wp-content/uploads/2018/04/2ndEdAWS_SmBkMrkd_141001.pdf |
| AWI-METHODS | AWI, "Testing Methodologies": the list of tested construction drawings | https://awinet.org/testing/testing-methodologies |
| AWI-B2 | AWI drawing BC00002.2: base cabinet, 3/4 in veneer core, 7 x 50 mm Confirmat, 1/4 in captured back, separate base. **Performance Duty Level 4** | https://awinet.org/wp-content/uploads/2023/10/BC000022-DL4-75-VENEER-CORE-CONFIRMAT-25-CAPTURED-BACK-SEPARATE-BASE.pdf |
| AWI-B1 | AWI drawing BC00001.2: the same cabinet with 8 mm dowels. **Duty Level 4** | https://awinet.org/wp-content/uploads/2023/10/BC000012-DL4-75-VENEER-CORE-DOWEL-25-CAPTURED-BACK-SEPARATE-BASE.pdf |
| AWI-W2 | AWI drawing WC00002.2: wall cabinet, 3/4 in veneer core, Confirmat, nailer strip. **Duty Level 4** | https://awinet.org/wp-content/uploads/2023/10/WC000022-DL4-75-VENEER-CORE-CONFIRMAT-25-CAPTURED-BACK-NAILER-STRIP.pdf |
| AWI-T2 | AWI drawing TC00002.2: tall cabinet, 3/4 in veneer core, Confirmat. **Duty Level 3** | https://awinet.org/wp-content/uploads/2023/10/TC000022-DL3-75-VENEER-CORE-CONFIRMAT-25-CAPTURED-BACK-SEPARATE-BASE.pdf |
| AWI-D12 | AWI drawing 7.3: drawer box, 1/2 in veneer core, lock joint. **Duty Level 4** | https://awinet.org/wp-content/uploads/2023/10/2020-DL4-DRAWER-BOX-VC12-LOCKJOINT.pdf |

AWI says of the drawings: they "indicate the construction methods that have been tested and proven to meet the indicated Performance Duty Level by the AWI National Testing Center". It also says the drawings alone "will not indicate compliance with AWI Standards": a shop needs its own test report and an audit. **So the app may say "the layout AWI tested", never "AWI certified".**

## 1. The standard's joinery rules (AWS2-FULL, printed p. 322, rule 22)

| Rule | Words |
|---|---|
| Methods | "Cabinet members to be SECURELY FASTENED together, using one or more of the approved methods, at the manufacturer's choice, including: Dadoes, lock joints, plows, rabbets, dowels, dowel screws, or biscuit splines." |
| Glue and fasteners | "All joints be SECURELY GLUED, with: Mechanical fasteners for cabinet body, back, and/or drawer construction, a maximum of 4" (101.6 mm) on center with a minimum of two fasteners per joint" |
| No fastener needed | "at dovetail, miter fold, mortise and tenon, and lock miter joints." **A dado is not on that list: it takes glue and fasteners.** |
| Dowels | "a minimum of 5/16" x 1-3/16" (8 mm x 30 mm)"; "Be glued and clamped."; "Minimum of two dowels per joint."; first "a maximum of 2" (51 mm) from the front"; drawing: 96 mm maximum apart |
| Dowel screws (Confirmat) | "a minimum of 9/32" x 2" (7 mm x 50 mm)"; first "a maximum of 2" (51 mm) from the front"; then "a maximum of 5" (127 mm) on center"; **"Glue is not required."** |
| Where fasteners may show | "Exposed fasteners are not permitted at exposed exterior surfaces." |
| Square | "not to exceed 1/32" (0.8 mm) difference in measurement at top versus bottom, and 1/16" (1.6 mm) diagonally" |

## 2. Backs, nailers, stretchers (AWS2-FULL, printed pp. 319 to 321)

| Part | Words |
|---|---|
| Back not in a groove | "shall be screwed to the case body, divisions, and/or fixed shelves at a maximum of 4" (101.6 mm) on center" |
| Back in a groove | "with a minimum shoulder of 1/2" (12.7 mm), shall be securely nailed or stapled to the case body at a maximum of 4" (101.6 mm) on center"; "Are not required to be glued." |
| Nailers ("anchor strips") | at least 1/2 in thick, 2-1/2 in wide; "Be securely glued and mechanically fastened at 4" (101.6 mm) on center"; over 60 in tall, one between; "at the top and bottom" |
| Stretchers | solid or veneer core plywood: at least 3/4 in thick and 2 in wide; front and back |
| Dados and edge banding | "DADOES or LOCK JOINTS shall not run through the edgeband." (printed p. 311) |

## 3. Drawer boxes (AWS2-FULL, printed p. 312, rule 7)

| Rule | Words |
|---|---|
| Sides | Manufacturer's choice: "Nailed to sub fronts and backs", rabbeted, dovetailed, doweled or dowel screwed, biscuit splined, lock jointed and nailed |
| Fasteners | "Minimum of two mechanical fasteners (dowels, biscuit splines, nails, screws) per joint"; "A maximum of 3" (76 mm) on center for biscuit splines, nails, or screws"; dowels 32 mm apart in joints up to 4 in, 64 mm over 4 in |
| Glue | "JOINTS to be securely glued." |
| Fronts | screwed to the sub front, "a minimum of two screws at each end a maximum of 1-1/2" (38.1 mm) from the inside corners of the drawer box and a maximum of 12" (305 mm) on center"; a pull's screws through both count |

AWI's tested 1/2 in veneer core drawer box (AWI-D12) is a lock joint with 1/8 in grooves **[drawing]**. A 1/4 in bit does not cut it.

## 4. The tested layout (AWI-B2, AWI-B1, AWI-W2, AWI-T2) **[drawing]**

| Item | Value |
|---|---|
| Parts | Plain rectangles. **No dado, notch or tongue** holds a top, bottom or stretcher |
| Screw | 7 x 50 mm Confirmat through the side into the edge, centred in the edge, "for 5 mm hole" |
| Along a side's bottom or top | first 25.4 mm (1 in) from the front, then every 96 mm. 6 in a 587.38 mm (23 1/8 in) side, 3 in a 282.58 mm (11 1/8 in) wall side |
| Last one to the back's groove | 56.6 mm in the base cabinet, 39.8 mm in the wall cabinet (worked out from the drawing) |
| Stretchers and nailers | 127 mm (5 in) wide, two each end: 25.4 mm from one edge, then 64 mm. "Typical at all stretchers, nailers, & intermediate stretchers". Width tolerance +/- 1/16 in |
| Dowels instead | 8 x 30 mm, glued, at the same places; holes 11.11 mm into the side, 22.23 mm into the edge |
| Back | 1/4 in in a 7.14 x 7.13 mm (9/32 in) groove, 3/4 in nailers behind it, top and bottom |
| Material | 3/4 in veneer core plywood, raw faces; cabinet 36 in wide |
| May change | "Cabinet size and configuration may be altered as long as joinery, spacing, and location requirements are followed."; "Additional fasteners and/or adhesive may be used" |
| May not | "Machined joinery and fasteners used for structural performance must maintain spacing pattern"; machining +/- 1 mm |

Not on AWI's list: **a dado carcass joint**. Dados are an approved method in the standard, with glue and fasteners; no lab result for one was found here.

## 5. What was not found

| Looked for | Result |
|---|---|
| A maker's or standard's drawing of a stopped dado that leaves an open pocket on a flush top or bottom | NOT FOUND |
| How the tested cabinets' backs were fastened | The drawings do not say; section 2's rule is the standard's |
| A Confirmat pilot's depth | Not given; the drawing shows a 50 mm screw through 19.05 mm of side, so 30.95 mm in the edge |
| Glue on laminated or prefinished faces | Not read in these documents |
