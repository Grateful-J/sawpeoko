# Kreg table planner: sources

Sizes behind **Shop › Kreg table** (`src/kreg/`). The bench and the drawers were researched 2026-12-16 to 2026-12-18 for the planner page this replaces; the cables on 2026-12-18.

**Kinds of number.** *Maker*: a maker's own page. *Owner's tape*: the owner of this table. *Another owner's tape*: one post on Carbide 3D's forum, so one sample. *Photo*: worked out from the owner's photos, to be taped before cutting. *Starting value*: a choice, not yet tried in wood.

## Cables, as shipped

| Cable | Length used | Kind | Source |
|---|---|---|---|
| E-stop (power pendant) | 78 in | Another owner's tape, "~6.5 ft" | https://community.carbide3d.com/t/5-pro-electronics-box-dimensions/59644. A dealer says "2-meter tether" (79 in): https://ultimate3dprintingstore.com/collections/carbide-3d/products/shapeoko-5-pro-cnc-router |
| Same, made longer | not supported | Maker's forum | https://community.carbide3d.com/t/power-pendant-extension/86805 |
| Spindle, whole | 6 m | Maker | https://guides.carbide3d.com/65mm-vfd-er16/ |
| Spindle, left free at the Z end | 65 cm | Maker | Same guide |
| Spindle, between the drag chains | 15 cm | Maker | Same guide |
| Spindle, in the 4 x 4's chains | 144 in, "almost 12 feet long" | Another owner's tape | https://community.carbide3d.com/t/what-s-the-size-of-the-vfd/72681 |
| **Spindle, left at the back left corner** | **60.7 in** | Worked out: 236.2 - 144 - 25.6 - 5.9 | |
| Spindle control cable | 96 in, "only about 8'" | Another owner's tape | Same thread (72681). The 5 Pro's adapter adds a little, not counted |
| Motor wires, from the back of the machine | 36 in | Another owner's tape | Thread 59644 |
| Limit switch wires, from the back of the machine | 30 in | Another owner's tape | Thread 59644 |
| USB | 72 in | Maker | https://shop.carbide3d.com/products/replacement-usb-cable. Staff: "6' is the max. official length", longer wants an active repeater or a powered hub: https://community.carbide3d.com/t/shapeoko-5-max-length-usb-cable/62052 |
| Spindle power cord, controller power cord, BitZero | **not found** | | The planner asks for them. The 80 mm kit's power cord is 5.5 ft (another owner's tape: https://community.carbide3d.com/t/80mm-vfd-spindle-power-cord-length/107110); it is shown as a note and not used |

**A check against a real table.** One owner of a 66 x 66 in table with the controller at the rear right found the 6 m spindle cable too short to put the VFD at the front. Carbide had no longer one and said splicing ends the warranty: https://community.carbide3d.com/t/shapeoko-5-pro-4-x-4-vfd-spindle-install/91621. The planner gives the same answer (68.8 in needed, 60.7 left), and a test holds it to that.

**Where the cables leave the machine.** The spindle's chain is fixed at the rear of the left rail (fig. 5-3) and the motor and switch harness leaves at the rear of the right rail (fig. 4-2): https://guides.carbide3d.com/files/pdf/shapeoko5pro_assembly_2.pdf. The 5.1 manual could not be read (the link is dead).

**How a length is worked out.** Along the frame: right angles only, round the cabinets. Pulled straight: the shortest way round them. From the top to under it, over the nearest good place on the top's edge. 4 in of slack is added at each plug (starting value). Nothing is added for ties, loops or a box's plug being on its far side.

## Boxes

| Number | Value | Kind | Source |
|---|---|---|---|
| Controller | 13 1/4 x 6 3/4 x 3 1/2 in | Another owner's tape | Thread 59644 |
| Spindle box (VFD) | 7 x 7 x 13 in | Photo | An older kit's is 10 1/4 x 6 x 7 in (another owner's tape, thread 72681) |
| Air round the spindle box | 30 cm, vents on its left side | Maker | https://guides.carbide3d.com/65mm-vfd-er16/ |
| Its Spindle Enable button has to be easy to get at | | Maker | Same guide |
| Its outlet | 110 V, 15 A; it draws 12 A | Maker | Same guide |
| Machine, 4 x 4 | 60 x 59 in | Maker | https://carbide3d.com/shapeoko/shapeoko5pro-specs/ |
| Machine's weight | 288 lb, shipped | Maker | Same page, the five boxes added up |

## Bench

| Number | Value | Kind | Source |
|---|---|---|---|
| Outside, leg to leg | 64 in | Maker | https://www.kregtool.com/shop/gifts/trending-this-month/64-x-64-universal-bench-with-standard-height-legs/KBS6464.html |
| What it holds | 600 lb | Maker | https://www.kregtool.com/shop/gifts/best-sellers/standard-height-leg-set/KBS1000.html |
| Between the legs, between the 2x4s, shelf to top | 60, 23 1/4, 18 in | Owner's tape | |
| Rail, top to bottom | 2.92 in | Photo (2.7 to 3.05) | Kreg prints none. It sets the drawers' height |
| Cross-block, light switch, grey panel, E-stop box, laptop arm | in the planner, marked "from your photos" | Photo | |

## Drawers with no slides

No source was found for this drawer (its bottom riding in a slot in the cabinet's side). **All of it is a starting value until one is cut and tried.**

| Number | Value | Kind | Source |
|---|---|---|---|
| Slot over the bottom's thickness | 1/32 in | Starting value | |
| Slot depth | 1/4 in | The cabinet generator's own dado depth | `docs/research/dado-clearance-sources.md` |
| Comes out | 14 1/2 of 22 3/16 in | Starting value: a third stays in the slots | |
| Friction, dry wood on wood | 0.25 to 0.5 | Reference table | https://www.engineeringtoolbox.com/friction-coefficients-d_778.html. None was found for waxed wood |
| Pull at full reach | 1.9 times the pull from shut | Statics | |
| Runners, when they are used | Blum's | Maker | `docs/research/hardware-sources.md` |

## Estimates

Plywood 42 lb a cubic foot, MDF 46. MDF's stiffness 427,000 psi, 2x4s 1,400,000 psi; sag is 5wL^4 / 384EI with the load spread evenly. What is in the drawers (20 lb each), on the table (60 lb) and the spindle (15 lb) are guesses. The shelf's height over the floor (17 1/4 in) is for the picture only.
