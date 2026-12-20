# Installing the hardware: sources

Researched 2026-12-18 for the hardware guide in `Assembly sheets.pdf` (`src/plans/hardwareGuide.ts`). Every row was read in the document named, opened during this research; the PDFs were read as text and their drawings looked at as pictures. Sizes are quoted as printed. Blum's drawings are not copied into the app: the guide draws its own.

**Confidence**: **High**, a maker's own document. **Medium**, a trade magazine's article by a named author, or a seller's product page. **Low**, a forum.

## Documents

| Key | Document | URL |
|---|---|---|
| BL-H002 | Blum, Inc., "KIT INSTRUCTIONS - H002, CLIP top BLUMOTION 110° (soft close) hinge" (© 2025), 7 pages | https://d2.blum.com/services/BEC003/cme198264_ma_dok_bus_%24sen-us_%24aof_%24v1.pdf |
| BL-HNG25 | Blum, Inc., Concealed hinges (© 2025), pp. 48, 86, 88, 89 | https://d2.blum.com/services/BEC003/concealedhinges_ep_dok_bus_%24sen-us_%24aof_%24v18.pdf |
| BL-HNG-ADJ | Blum, Inc., "CLIP top BLUMOTION, three-dimensional adjustment", LIT.HNG5100.08.10 (© 2010), 2 pages | https://d2.blum.com/services/BEC003/cliptopbmn_ma_dok_bus_%24sen-us_%24aof_%24v1.pdf |
| BL-USE | Blum, Inc., "Using TANDEM plus BLUMOTION" and "Drawer preparation", catalogue pp. 10 and 11 (© 2013) | https://cdn.shopify.com/s/files/1/2444/1465/files/blumtandemblumotionhowto.pdf (Blum's pages, hosted by a retailer) |
| BL-563-INST | Blum, Inc., "TANDEM plus BLUMOTION 563H/563. installation instructions", INST-TDM563H-563.01.13 (© 2013), 6 pages | https://xcart.wurthlac.com/skin/common_files/files/specs/B563H2290B_Installation%20Instruction.pdf (hosted by a distributor) |
| BL-LOCK | Blum, Inc., locking devices, catalogue pp. 9, 30, 31 (© 2012) | https://quikdrawers.com/Product_Instructions/b563&569_lockingdevices.pdf (hosted by a distributor) |
| PW-DRW | Popular Woodworking, Greg Larson, "How to Install a Cabinet Drawer" (posted August 26, 2026) | https://popularwoodworking.com/techniques/how-to-install-the-cabinet-drawer |
| QD-DFS | QuikDrawers, "Drawer Front Screws" (a seller's product page) | https://quikdrawers.com/drawer-front-screws |
| WW-DF | WOODWEB Knowledge Base, "How to attach a drawer front" (forum thread) | https://woodweb.com/knowledge_base/How_to_attach_a_drawer_front.html |

Already in the repo and used as they stand: `push-open.md` (TIP-ON and the Zenyoung latch), `hardware-sources.md` (the 4WCSC's screws, the cup screws), `pulls-sources.md` (the Goldenwarm pull), `tested-joinery-sources.md` (AWI's rule for screwing a drawer front on), `rev-a-shelf-4vlwcsc-sources.md`, `upper-spice-pullout-sources.md`.

## 1. Hinge cups into the doors (screw-on CLIP top)

| Item | As printed | Source | Conf. |
|---|---|---|---|
| Set the cup | "Place hinge cup into drilled hole"; "Ensure the front edge of the hinge is parallel with the door edge."; "To ensure accurate alignment of the hinge cup to the door edge, use a square edge tool." | BL-H002 step 4 | High |
| Pilots | "Pre-drill two 3 mm (1/8”) holes to a depth less than 5/8”." | BL-H002 step 5 | High |
| Screws | "Using included #6 x 5/8” wood screws (2ct), attach the hinge cup to your door." | BL-H002 step 5 | High |
| The screw | "#6 x 5/8", #2 Phillips 606N"; "#6 x 5/8", #2 POZI 606P"; "Deep thread wood screws – For attaching hinges and mounting plates" | BL-HNG25 p. 86 | High |
| Screw-on | "Hinge-to-Door Attachment / Screw-on / Use #6 wood screws" | BL-HNG25 p. 88 | High |

## 2. Mounting plates onto the cabinet sides

| Item | As printed | Source | Conf. |
|---|---|---|---|
| 173L8100 | "Attached with pre-mounted Ø5 mm system screws (668.1450.EH)"; "Height adjustment ±3 mm"; "0 plate height (H) 8.5 NI 173L8100"; drawing: 37, 32, "min 11.5", "5±0.1" | BL-HNG25 p. 48 | High |
| The system screw | "Pan head system screw … Pilot bore Ø5 (3/16") hole … #7 x 14.5 mm, #2 POZI 668.1450.EH" | BL-HNG25 p. 86 | High |
| The driver | "A POZI screwdriver (different from Phillips) is the most crucial tool you can use to assure that full torque is applied to all Blum mounting screws." | BL-HNG25 p. 86 | High |
| Which way up | "Ensure plate is mounted in the correct direction, with the arrow on the top of the plate pointing towards the cabinet opening." | BL-H002 step 6e | High |
| A plate with no holes drilled | "Measure 37 mm (1-7/16”) from the front edge of the cabinet opening"; "the distance between the mounting plate screw holes is 32 mm (1-1/4”)"; "Measure 16 mm (5/8”) below the centerline and 16 mm (5/8”) above the centerline"; "pre-drill two 3 mm (1/8”) holes to a depth less than 5/8”"; "Attach mounting plate to the side of the cabinet using included #6 x 5/8” wood screws (2ct)." | BL-H002 steps 6c to 6e (for the kit's wood-screw plate) | High |

## 3. Doors on, off and adjusted

| Item | As printed | Source | Conf. |
|---|---|---|---|
| On | "Align hinge arm with the center of the mounting plate."; "Ensure contact between the hinge arm and mounting plate at point (A). Then, push hinge arm firmly onto the mounting plate until it securely clips into place (B)." | BL-H002 steps 7a, 7b | High |
| Off | "To unclip or remove the hinge from the mounting plate, first fully open the door. Pull the release lever (A), then pull the hinge away from the mounting plate (B)." | BL-H002 step 7 | High |
| Side | "Rotate the front cam screw to increase or decrease door side overlay." "Range = +/–2 mm (3/32”)" | BL-H002 step 8a | High |
| Height | "Rotate cam screw on mounting plate to adjust door position up and down." The kit's range: "+/– 2 mm". The 173L8100's: "Height adjustment ±3 mm" | BL-H002 step 8b; BL-HNG25 p. 48 | High |
| Depth | "Rotate the rear cam screw to increase or decrease door gap." "Range = +3 mm, –2 mm (+1/8”, –3/32”)" | BL-H002 step 8c | High |
| Driver | "Use #2 Phillips or #2 POZI driver" | BL-H002 step 8 | High |
| Plates with no cam | "On non-cam mounting plates, loosen screws, adjust door and retighten screws." | BL-HNG-ADJ p. 1 | High |
| Soft close off | "For small or light doors, the BLUMOTION can be deactivated on one of the hinges"; "Door must be closed once for the deactivation to be complete." | BL-HNG25 p. 89 | High |

## 4. Runners into the cabinet (TANDEM plus BLUMOTION 563H)

| Item | As printed | Source | Conf. |
|---|---|---|---|
| Panel (frameless) cabinet | side view: "mounting position 37 (1-15/32")", "setback 3 (1/8")", "cabinet face" | BL-563-INST p. 4 | High |
| Mounting | "Mount each runner using at least two of the elongated holes. Install the drawer to check the position of the drawer front." | BL-563-INST p. 6 | High |
| Adjusting the depth | "Remove the drawer, loosen screws and make adjustments if necessary, ±4.5 (3/16")." | BL-563-INST p. 6 | High |
| Finishing | "Tighten the screws, verify the drawer front position and finish mounting the runners using the screw locations indicated by the orange dots." | BL-563-INST p. 6 | High |
| Screws | the system screw 662.1150.HG, #6 x 11.5 mm, for 5 mm holes, as `plugins/cabinet-generator/cabinet.js` cites it (TANDEM plus BLUMOTION © 2025 pp. 14, 34) | the code's own citation | High (not opened again here) |
| A trade's view of the same | "The slides mount in the cabinet’s 5mm dia. system holes"; "you simply screw in the drawer slides, using 5mm x 13 mm Euro screws" | PW-DRW | Medium |

## 5. Locking devices under the drawer box (T51.1901)

| Item | As printed | Source | Conf. |
|---|---|---|---|
| Bit | "Position the 2.5 mm drill bit into the extension chuck so that it will bore 10 (13/32") deep" | BL-USE p. 11, step 1 | High |
| Template | "Place template into the front corner of the drawer" | BL-USE p. 11, step 2 | High |
| Holes | "Bore two holes and repeat on other side" | BL-USE p. 11, step 3 | High |
| Screws | "Attach locking devices with #6 x 5/8" deep thread wood screws (606N or 606P)" | BL-USE p. 11, step 4 | High |
| Angle and fit | "The mounting screws must go in at a precise angle and the locking device must fit flush to the drawer bottom to ensure proper function of the complete drawer system"; the drawing marks the screw "75°" from upright | BL-USE p. 11 | High |
| The template | "Use of the T65.1600 template is essential for accurate location and angle of pre-bored locking device holes and accurate boring for rear hook holes" | BL-563-INST p. 2 | High |
| Where the screws go, from the drawings | The drawer is drawn upside down. The device lies on the underside of the bottom in a front corner; its two screw holes are in a tab against the back of the box front (sub-front), and the screws go through the tab into the box front. Read from the drawings, not from words | BL-USE p. 11; BL-563-INST p. 2 (both pictures) | Medium (read from a drawing) |
| The same in a trade magazine | "These clips are installed on the underside front corners of the drawer (Photo 4). The screws are installed at a slight angle for them to hold properly, so the jig is very handy in this case." | PW-DRW | Medium |
| Why a vertical-mount device exists | T51.1901.20: "Vertical mount locking device used to minimize sub front splitting"; "Minimum sub front thickness 16 (5/8")"; "Designed for 13 (1/2") drawer bottom recess" | BL-LOCK p. 30 | High |
| One of each | "One right and one left required per drawer"; "Installation screw 606N or 606P" | BL-LOCK p. 30 | High |
| Which corner R and L go in | NOT FOUND in words | – | – |
| A 3-axis router drilling the pilot | Not possible here: the hole is at 75° and 2.5 mm, under the shop's smallest bit (1/8 in, 3.175 mm). Arithmetic, not a source | – | – |

## 6. Drawers in, out and adjusted

| Item | As printed | Source | Conf. |
|---|---|---|---|
| In | "Extend the drawer runners fully. Place the drawer on the runners and close. The locking devices automatically engage with the runners. Make adjustments if necessary." | BL-USE p. 10, step 5 | High |
| Out | "Squeeze orange handles on locking devices and pull drawer straight out and up." | BL-USE p. 10, step 6 | High |
| Rear hooks | "Drawers require 6 mm holes bored on each side in the back panel to accept the hooks in the back of TANDEM runners"; "Ø6 x 10" | BL-USE p. 11 | High |
| Side, at the front | "Rotate side adjustment left or right equally on both locking devices. Drawer front moves in the same direction as rotation."; "Maximum 1.5 (1/16") to left or right (tool-free)" | BL-LOCK p. 9 | High |
| Side, at the back | "After front side adjustment is made with the locking devices, rotate the rear side adjustment left or right to re-align the back of the drawer box with the front." | BL-LOCK p. 9 | High |
| Height | "Press up on adjustment tab"; "Push towards back of drawer"; "Maximum 3 (1/8") rise of drawer front (tool-free)" | BL-LOCK p. 9 | High |
| Tilt | "Rotate the tilt adjustment lever on the rear of each runner to lift the back of the drawer and tilt the top of the drawer front forward."; "Maximum 5 (3/16") rise of drawer back (tool-free)" | BL-563-INST p. 1 | High |

## 7. Faces onto the drawer boxes

**How to use these sources.** [Architectural Woodwork Standards, second edition, printed page 312, rule 7.13.2](https://woodworkinstitute.com/wp-content/uploads/2018/04/2ndEdAWS_SmBkMrkd_141001.pdf#page=314) sets spacing under that specification. Extending both end pairs into two full rows was an assumption. Neither that passage nor the [seller’s general advice](https://quikdrawers.com/drawer-front-screws) establishes a purchase quantity for this kitchen. The through-pull example below cannot be applied to a rear-mounted edge pull.

| Item | As printed | Source | Conf. |
|---|---|---|---|
| The box front's holes | "Start by drilling two 5/16″ holes in the front of the drawer box, 1″ down from the top and 1-1/2″ from the inside face of the side. To avoid tear-out when drilling the holes, use a brad point bit and a piece of scrap wood as a backer." | PW-DRW | Medium |
| Placing the face | "Trim the drawer front to fit the opening with 3/32″ gaps all around and use shims to center it" | PW-DRW | Medium |
| Pilots in the face | "mark pilot hole locations on its back by pushing the same drill bit through each hole from inside the box and twisting it (Photo 7). Use these marks to drill #8 pilot holes into the back of the drawer front." | PW-DRW | Medium |
| Screws | "Attach the drawer front to the drawer box using #8 x 1-1/8″ washer-head drawer-front mounting screws. The oversized holes in the drawer box allow nearly 1/16″ adjustment in any direction" | PW-DRW | Medium |
| Pulls last | "do not install the pull until the cabinet is installed and final centering adjustments are made to the drawer front. To mount the pull, drill holes sized to match the shanks of the mounting screws through both the drawer front and the drawer box" | PW-DRW | Medium |
| Tall fronts | "To better secure a tall drawer front, angle additional screws up from the bottom of the drawer box front into the applied front." | PW-DRW | Medium |
| Hole size | "Just drill an oversized hole for the screw (3/16" to 1/4")"; "The 1/2" wide washer head will cover up that oversized hole" | QD-DFS | Medium |
| Screw length | "add the thickness of the drawer box to the thickness of the drawer front and pick a screw length that will penetrate to within 1/4" - 1/8" of the thickness of the drawer front. Use 2 to 4 screws per drawer front." Example: "5/8" + 3/4" = 1-3/8". Use a 1-1/8" length screw"; "Available in 1", 1-1/8" & 1-1/4"" | QD-DFS | Medium |
| How many, where | "a minimum of two screws at each end a maximum of 1-1/2" (38.1 mm) from the inside corners of the drawer box and a maximum of 12" (305 mm) on center"; a pull's screws through both count | `tested-joinery-sources.md` section 3 (AWI, Architectural Woodwork Standards, 2nd ed.) | High (a standard) |
| Holding it while you drive | "I use a couple strips of double-sided tape (the 3M thin stuff) on the back of the drawer front and press the front against the box front." | WW-DF | Low |

## 8. Already researched, used as it stands

- **TIP-ON push to open** (`push-open.md`): 70T3550.TL unsprung hinges; the 956.1201 adapter's screws "20 mm setback, 17 mm apart", "606N or 606P", "Door gap factory setting 2 mm"; the catch's place transferred from the fitted actuator. **The Zenyoung latch** (same file): a locator on the finished edge, the catch transferred with its tape; nothing drilled by the machine.
- **Rev-A-Shelf 4WCSC-1550DM-1** (`hardware-sources.md`): "Follow Blum template steps 1-6 for slide installation"; "Use provided screws to attach your door to wood frame"; the machine marks the floor at 37, 67, 499 and 529 mm back and 282.8 mm apart, and the back of the door 72.4 and 301 mm up.
- **Rev-A-Shelf 4VLWCSC-1550DM-1** uses a separate [Value Line drawing and installation sheet](rev-a-shelf-4vlwcsc-sources.md). Check any starter marks against the physical kit.
- **Spice pull-outs** use the sheet in the box (`upper-spice-pullout-sources.md`).
- **Goldenwarm edge pull** (`pulls-sources.md`): "Each handle comes with 2 M4 1 inch & 1.57 inch machine screws"; the pilot's place, size and depth are the owner's measurement.
- **Shelf pins**: the 5 mm holes the machine drills (`cabinet.js`, `PIN`); "Blum sells no shelf pins" (a note in `cabinet.js`); four pins to a loose shelf, as the planner lists them.

## Not found

- Which corner the R and the L locking device go in, in words.
- A maker's figure for a drawer face's screws other than QD-DFS, a seller.
- An installation sheet for the spice pull-outs (not read).

### Drawer screw trial, 2026-12-18

The scrap test uses the clearance hole and remaining wood range from section 7. The 6 × 4 inch blank and the four positions (1½ inches in and 1 inch from top and bottom) are starting values for scrap only. No box groove, side joinery or locking devices in this sample. Check the assembled stack including any face laminate and verify the actual thread engagement on an offcut.

The manufacturer lists #8 adjusting screws with a half-inch washer head in [1 inch, 12932](https://quickscrews.com/product/12932) and [1⅛ inches, 6004](https://quickscrews.com/product/6004). At 12 mm plus 19.05 mm, 25.4 mm leaves 5.65 mm. At 12 mm plus 19.812 mm, 28.575 mm leaves 3.237 mm, only 0.062 mm beyond the minimum. Check actual stock, screws and seating before committing to a length.

### V20+ paired fronts, 2026-12-19

The shop measured the Goldenwarm return at 20 mm and cleared it by lowering a test area. A further 5 mm for heads and handling is a starting allowance. Leave 3 mm around the ends of the 150 mm flange (the planner's usual web). The top must be straight on the next trial. Check actual screw heads, side clearance and seating. Keep the locking devices below the bottom and the lower row a full inch above the groove.

[QuickScrews 12932](https://quickscrews.com/product/12932) is a #8 × 1 inch adjusting screw with a ½ inch head. [MISUMI's wood screw chart](https://us.misumi-ec.com/blog/pilot-hole-sizes-wood-screws/) gives a straight ⅛ inch hardwood pilot for #8. This is a starting fit for coarse threads in birch plywood. Test it on an offcut with the actual screw before relying on the grip. Pilot depth starts at the screw projection through the box, assuming flat seating without a countersink. At 11.60 mm box thickness the depth is 13.80 mm. A 19.80 mm face leaves 6.00 mm. Use section 7's clearance and remaining wood limits. Two rows, extending the end pairs to stay within 12 inches between columns, are a shop layout for testing. Verify the ⅛ inch cutter cuts on center and has sufficient flute length.

### Matched screw count by size, 2026-12-19

The owner specified four mounting screws on 36″ and deep drawers, two centered on shallow drawers. Width is the cabinet width. A 36″ or wider cabinet takes precedence. The **6″ lowered sub-front height** threshold is an adjustable starting value between the V20 refit's shallow top and its taller box fronts. The pair spans half the inside width up to 12″, a starting spacing that spreads support symmetrically. Each washer must clear the bottom groove by the existing 3 mm web. The four positions retain the original outside columns and rows. This is a shop layout for a fit test. Wide four-screw fronts can exceed the architectural specification's spacing in section 7. Earlier matched cabinets retain their two rows until switched.
