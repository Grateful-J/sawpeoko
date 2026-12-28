# The VFD spindle: first day

For swapping the Carbide Compact Router for the Carbide 3D 65 mm VFD spindle on the Shapeoko 5 Pro. Every step is from [Carbide's guide](https://guides.carbide3d.com/65mm-vfd-er16/) unless it says otherwise. Sources and what is still unknown: [`docs/research/vfd-spindle-sources.md`](research/vfd-spindle-sources.md).

> Carbide's guide is the authority. If anything here disagrees with it, follow the guide and tell us.

## Before you start

- **Power:** a 15 A outlet at 110 V. Whether it can be a GFCI outlet is a question for a licensed electrician: some owners report trips from VFD noise.
- **Room temperature:** 15 to 30 °C (59 to 86 °F).
- **On hand:** the kit's 22 mm and 16 mm wrenches, the **8 mm ER-16 collet** for the #213 and #214 (the kit has only 1/8, 1/4 and 3/8 in), calipers, and hearing protection.

## Mount and wire

1. Jog the carriage to the front with Z in the middle, then power off and unplug the machine.
2. Take out the Compact Router and its cable.
3. Move the spindle mount to the **middle M6 holes** (four M6 x 35). Lower the spindle until its nose is **4 to 5 in below the mount's bottom**.
4. Run the spindle cable through the drag chain with slack, and check that nothing pinches through the full travel.
5. Connect the VFD as the guide shows: the Pro adapter (communication) cable, the spindle's power lead and the mains cable. Keep the VFD's vents clear.

## Carbide Motion

6. Power on. Run the **New Machine Setup Wizard** and choose **VFD Spindle**. Turn **BitRunner off**.
7. Power the VFD and press **Spindle Enable** (it must be lit, or the spindle will not run).
8. Run the **warm-up cycle** from **Quick Actions**. Run it again before cutting after more than 2 days idle, or below 15 °C.
9. **Check the speeds.** In the MDI, send `M3 S8000` and read the VFD's display, then `M3 S16000`, `M3 S18000` and `M3 S24000`. Stop with `M5`. Write the four readings down: forum owners report 5 to 10% under at high speed (opinion), and Sawpeoko will keep your own correction.
10. **Re-measure your tools.** The spindle is a different length than the router: let the BitSetter measure each bit again.

## Collets and bits

11. Seat the **collet in the nut first**, then put the bit in at least to the back of the collet, and snug the nut with both wrenches. Carbide gives no torque figure.
12. To change bits, take the bit out before separating the nut from the collet.
13. **Check the #214E tip.** The owner confirmed a 6 mm up-cut on 2026-12-26. The library retains the older 3/8 in estimate for previous jobs. The three-pass outline tried that day is not in the app: see [the shop trial](HARDWARE-TESTS.md#three-passes-on-plain-birch).
14. Check the clearance from the shortest bit to the spoilboard, and that the dust shoe fits. The spindle is longer than the router.

## Carbide Create (876)

15. **The spindle is not set here.** Carbide Motion's setup wizard (step 6) is the only place. Keep the post processor on **Shapeoko**. RPM is set per tool and goes into the file (`M3 S…`). There is no dial.
16. Note whether you are asked to set 24,000 RPM when a job starts. An older build did (forum).

## Sawpeoko

17. **Project setup > Router**: pick **VFD spindle** and press **Apply**. A new spindle setup starts at 18,000 RPM. Valid saved speeds are retained. Review the programmed speed in CNC setup before cutting. That also spaces the parts for the 8 mm bit, which needs a wider gap. A layout still spaced for a smaller bit is stopped when you save, with **Re-nest for my bit** to press.

| Cut | 3/4 in sheets | 1/2 in sheets | 1/4 in sheets |
|---|---|---|---|
| Outlines | 1/4 in compression | #214, 8 mm | 1/4 in compression |
| 35 mm hinge cups | 1/4 in compression | | |
| Dados and grooves | 1/4 in compression | 1/4 in compression | |
| 5 and 6 mm holes, and what the 1/4 in does not fit | 1/8 in down-cut | 1/8 in down-cut | 1/8 in down-cut |

**The #214 stays out of 3/4 in sheets.** It has [bound in them and stopped the machine](HARDWARE-TESTS.md#three-passes-on-plain-birch). With it set for the outlines, any sheet over 14.2 mm gets the 1/4 in instead. With no 1/4 in compression bit in hand the file is refused.

**Bit changes.** Project setup > Bits > **Minutes for a bit change** starts at 4, a guess: time one and type it. With it, each 1/2 in sheet's outlines get the #214 or the 1/4 in compression bit, whichever finishes the whole job sooner with the changes counted, and the run sheet says when the bit **STILL IN** from the last sheet starts the next. Cut the sheets in the **Cut order** picked under Nesting: in another order it costs extra changes, never a wrong cut. Blank, the table above is used on every sheet.

The #214 stays out of 1/4 in sheets and dados because its up-cut part is longer than they are deep. The #213 rougher is on no job: it is an up-cut bit, and it lifts a prefinished face.

## First cut

18. Open and simulate each file. Check the actual posted feed on every descent, including tab exits. Stop if a vertical cut inherits the full horizontal feed. The #214's 10.58 mm pass bogged in long slots.
19. Cut scrap of the real sheet first: one small part, and in 1/2 in one with the #214. Look at the top and bottom edge for chipping, listen for the bit loading up, and check the part's size. The #214's feed, 2,126 mm/min (84 in/min), is a starting value.
20. Then one real sheet, then the rest.

## If it stops

- The guide lists the VFD's fault codes: Err01 over-current, Err04 or Err08 supply voltage (110 V ±10%), Err31 spindle wiring.
