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
