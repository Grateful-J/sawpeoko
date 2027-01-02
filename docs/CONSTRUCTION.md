# Build what is rendered

## What failed

In the V26 pantries, two cabinets × four trays × two sides gave 16 strips. Their three slide bores each gave 48 runner positions. The strip backs and the mating sides had no CNC attachment pattern. The generator had assigned that joint to a hand instruction. The hardware count skipped strips, and comparing a saved solid with the same incomplete plan could never detect the omission. Check assembly was separate from file export.

A1 has a second problem. The bottom left strip covers a filler screw location. Even a correct bore can leave the strip unable to seat. Keep the joint on hold until head clearance, registration and attachment are resolved. No recovery procedure is authorized here.

## What stops a file

- Before drawing, the generator checks the part type, blank, solid and copies. Only purchased display parts take the separate display path. The cabinet panel flags incomplete legacy designs as previews.
- On a machine save, Check assembly compares the settings, selectable children, included occurrences and nested tags. It uses the same measured faces and bores that feed the export. Existing DXF and Carbide Create checks still run on the files.
- A missing attachment stops release even if every planned bore matches. The drawer check pairs through holes with the face pilots. The strip check stays closed until there is an approved joint. The clearance check flags a side bore whose centre falls under a strip. It cannot establish clearance for a head whose centre lies outside the strip.
- Enable **Mark the hinge screws** for hinged doors. Applied drawer faces need a matched pattern. The existing **Match drawer faces** option requires supported Goldenwarm pulls and compatible construction. When no supported pattern exists, leave the design on hold.
- **Check assembly** opens the findings. A reviewed site note cannot release a hold. The cut list and design views remain available for diagnosis.

## Adding a feature

1. Use the cabinet setting to create each physical copy. Give it a name and an installed position. Include the blank in the plan and keep bought items separate.
2. Define how it is located and fastened. Use the same working face throughout. Document any operation physically impossible on the machine or requiring a flip and re-registration. An underside lock or an edge pilot can require a different approach. The reachable face still gets every feasible registration and pilot.
3. Add the part to the generator's construction checks only with independent evidence of its connection. In the real kernel check the support, orientation, entry face, depth, alignment, clearance and assembly sequence. Remove a pilot, shift a joint and exclude a copy in negative tests. Verify that no save option can pass those failures.
4. Compare before and after files and inspect the emitted operations. A successful software check cannot prove tool access, physical fit, strength or a successful cut.

## Corners and fillers

The drawing and the selected cutter can disagree. On V26 the modeled filler screw went through an 18.30 mm side. The selected bit had 15 mm flutes. The job sheet left 1 mm of reach in reserve and converted the cut to a 14 mm start, leaving 4.30 mm. The old hand-drill rule is superseded. The release check now examines the job sheet's depth conversion. A short bit stops a cabinet job. Changing a bit setting requires a real measured, suitable bit.

Treat the filler, supporting side and anything standing in front of its screw heads as one joint. Verify the pilot and access at both ends. On D1 a shelf crosses a screw axis. The gap is the difference between the modeled side and the shelf end. Require evidence of clearance before release. Separate installation trim also needs a support and mounting plan.

For a cabinet fitted to a void, keep separate checks for the following work.

- The deck profiles and their matching dados locate the box. The backs still need verified fastening locations for the specified assembly.
- The filler joins its cleat. The cleat joins the post. Check both attachments with the door in its installed position.
- A round profile establishes disc size. Use the actual bearing pattern to check mounting on the disc and deck, driver access, insertion and removal. Reserve the opposite face setup only for operations that actually need it.
- Confirm the intended structural support separately. Cabinet joinery cannot establish wall conditions.

These checks withhold incomplete work. They do not assign a new fastening system or authorize machining a part that was already cut.
