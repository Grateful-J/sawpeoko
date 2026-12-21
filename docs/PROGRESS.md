# What is cut and what is left

**Cut list > Progress** keeps the job's place: what is cut, what to cut next, what failed, and what a change to the model does to parts already cut. The code is in `src/progress/`.

## Check pieces as they come off

After export, open **Check parts after cutting** and match the filename and batch. Tap **Good** or **Failed** by label. Tap again to clear. When all pieces are checked, **Confirm sheet** records the sheet and its failures together. Save the project. Skip the separate **It is cut** step for that sheet.

Partial marks stay in this browser. [Optional shop sync](SHOP-SYNC.md) shares marks with a second computer. Review any disagreements against the pieces before confirming.

## From cutting to assembly

Open **Production board** after tracking a layout. It includes cabinets, frames and trim groups. Find an ID, name, saved note or complete tag like `#12a`. Include the sheet or board (`S3 #12a` or `B2 #6`) to check the recorded placement. Use **Show matches** to clear a status filter. Verify the batch before using the part.

In Home Assistant, open **Assemble** and search for the tag. Expand **Assembly steps** for the specific copy, matching steps, hardware guides and racks. A hold pauses instructions. Use the ladder saw plan for frame lumber. Match trim and loose parts to the install plan by hand. **Last** returns to the most recent bench entry. **Next** favors work you already started. An assembly on hold stays under **Waiting**.

1. **Gather the kit.** Expand **Still needed** for tags, failed parts and sheet numbers. S means sheet and B means board. When one ready sheet could complete several kits, the board shows the one completing the most. Otherwise it suggests a kit needing the fewest remaining sheets. Follow the actual run sheet for CAM order.
2. **Prepare.** Check off each tagged edge treatment in **Edge prep**. A check covers the banding or laminate listed for that piece. Check the assembly sheet for additional hand work and bought parts.
3. **Dry fit and assemble.** Follow the printed steps. Verify the kit, check both diagonals and record each stage when complete. A missing door, drawer or tray can wait until test fit. The board keeps shelves, unfamiliar names and strips in the first check. Confirm the assembly order at the bench.
4. **Test fit and install.** Finish remaining edges and check hardware and moving parts. Test fit requires all tracked parts. Mark installed only after checking the work in the room. Use **Back one step** for a correction or **Undo last mark** for the latest change.
5. **Leave a note.** Record a rack location, missing hardware or next task with **Keep note**. Use **Put on hold** to pause that assembly. **Save project** carries bench marks to another computer. Use the updated app on both machines. Older builds may drop bench marks on save. Cloudflare shop sync shares unload marks only.

**Ready** refers to the next step for parts in the tracked cut list. Check for intentionally excluded parts and hardware yourself. Unplaced parts block the affected assembly. An assembly with nothing placed has no row. Resolve these in Nesting.

Changing the design, replacing checked pieces or losing a verified match can pause checks. Review the labels and pieces, then **Restart checks, keep note**. Renamed or removed assemblies can leave unmatched records. Give duplicates unique names. **Compare progress** highlights differences between saved copies without applying them.

### Pack hardware by cabinet

Label one bag with the same ID as the parts. In **Production board**, choose **To pack** and open the cabinet's **Hardware bag**. You can do this before cutting.

- Tick a line when the full quantity is in the bag. Clear it to start that line over. Use **+** or **−** for partial quantities. A pair counts as one pair.
- Search by SKU to find the cabinets that use it. Expand **Hardware** above the filters for the quantities left across all listed assemblies, even when searching.
- Put the bag with the parts. Save a bin or rack location in the note. **Save project** carries the counts to the other computer. **Compare progress** shows differences. Live sync covers unloading only.

The counts come from hardware attached to parts, including parts excluded from wood totals. No spares or pack rounding are added. Check **Shopping** for the full project and shared tools. Verify hand work and anything missing from the model separately.

Packing is independent of the cut and assembly checks. An incomplete bag prompts a check before test fit. Use **Put on hold** if the shortage stops work. A hold also locks packing until released. Restarting changed checks clears packing marks for that assembly.

## At the machine

1. In **Nesting**, save the Carbide Create files (or CNC files). Leave [Save labels and sheet order](SHOP-HANDOFF.md#match-an-export-to-the-pieces-on-the-bench) on to identify the folder for each sheet. Save the project after exporting to carry this record to another computer.
2. **Next** suggests a sheet by cabinet. For CAM order, follow `Run sheet.txt`. Under **Remaining sheets**, match the full filename, then press **It is cut** on the sheet you actually cut. The number within a material can repeat. The Cut tick needs all sheets marked and all parts accounted for.
3. Click any part that failed. Press **The whole sheet failed** if it did.
4. **Cabinets** lists how far each one is. Tick **first** on the one you want done soonest and its sheets move up.

The order finishes the cabinet that needs the fewest more sheets, then the next. The minutes left are Sawpeoko's estimate of the cutting; moves between cuts and bit changes are not in it.

This order is not the **Cut order** in Nesting. With **Minutes for a bit change** set, the files are planned for the Cut order, so following **Next** instead can cost more bit changes. Every file still cuts right in any order.

## A part failed

Open **Recut queue** to see the labels, cabinets, materials and thicknesses that need a layout. Keep working until you want to group the replacements. Failed parts and other changes that need a new layout are listed separately by status. Compatible parts can share a sheet. Different thicknesses need separate stock even within one order.

A piece a phone reported Broken is put in this queue from **Shop Mode → Phone reports → Recut**.

For identical copies, the planner prefers the original tag after checking the cabinet, material and machining. Saving a replacement takes it out of the queue. Mark the replacement sheet cut when finished. Choose one of these actions to make a layout.

| Button | What you get |
|---|---|
| **Lay out everything left** | Fewest sheets: the part fills a gap on a sheet you still have to cut. You save new files for every sheet left. |
| **Only these, keep my other files** | A layout of the failed and changed parts alone. The files you have stay good. |

New sheets always get numbers no earlier file had, so an old file is never taken for a new one. Once anything is cut, the whole job cannot be saved again: it would cut those sheets twice.

**Print the parts checklist again** after saving replacement files. With a cut record, **Build plans** checks each label against Progress. A verified replacement gets its new sheet number. **Check** means there is no confirmed match. Compare the physical part, its label and the recorded sheet before using it.

### Use the waste

The emptiest sheet of each stock is kept for last. A part that fails can then go in its empty area instead of on a new sheet (what is left always shares a stock's sheets between doors, fronts and boxes, whatever **Share sheets** says): press **Lay out everything left** while that sheet is still uncut. When it is the last of its stock and a part is on no sheet yet, **Next** says so. Ticking a cabinet **first** that needs the sheet moves it up.

The app does not lay parts on offcuts of sheets already cut, or on a failed part.

## A measurement was off

Change the cabinet as usual. Every part is compared with the model: cabinet, name, material, size, holes and dados, to 0.1 mm.

- **Sheets not cut yet** with a changed part on them, or whose stock you measured again at another thickness, say **Do not cut**. Save new files for them.
- A sheet or a cabinet that only got another name is one button for all its parts.
- **Parts already cut** that still match stay done. One that does not is asked about, and a new one is cut unless you say:
  - **Use it for …**: it is exactly a part another cabinet still needs. Write the new label on it.
  - **I trimmed it**: the new part is inside the old one. A drawing shows the strip to saw off.
  - **Use it as it is**: your call.

Trimming is offered only when every hole, dado and notch lands where the new part needs it. A base cabinet made 1/8 in narrower: its sides still count, its shelf, back, rear stretcher and toe kick can be trimmed, and its door, bottom and front stretcher are cut again (a notch at both ends, or hinge cups on one edge and the pull on the other).

## Two people or two offline copies

Start from the same saved plan. In **Switch computers**, press **Compare progress** and pick the other saved project. Check sheet numbers, failures and any changed layouts against the labelled pieces. This compares cut records only. Keep both files and reconcile design edits separately. A revision number counts local changes, so two different histories can share a number.

## Where it is kept

**Save project** in Progress saves the model and cut record together. When switching computers, take the latest `.shz` and the separate cut files. See [the handoff checklist](SHOP-HANDOFF.md). The project also carries the record through Save As. Undo in the model does not change it; **Undo last mark** does. This browser also keeps the newest one, and offers it if you open a file that was saved before your last marks.

A record that cannot be read is never guessed at: nothing is marked cut, the app says so, and it stays in the file.

## Not in it yet

- Offcuts of cut sheets, and failed parts, as stock. In the owner's kitchen the room is nearly all on the last sheet of each stock, which is kept for this.
- The bits and feeds a saved file was made with: change CNC setup and the saved files are as they were.

## Shop Mode

Save the project after exporting with **Save labels and sheet order** on (the default), then open **Shop → Shop Mode**. **Sheet plan** preserves the step numbers in that export, including board and track saw work. Retained batches stay ahead of replacements. Match the full filename and batch. For earlier projects without saved steps, use the original guide. The first unconfirmed step opens for review. The printed run sheet and actual loaded bit take precedence over the final tool in a previous file.

**Verify files** reads one extracted folder locally. It finds each file in `CNC/` or in its sheet's folder there, renamed or not. Original means the bytes match the SHA-256 in the saved project at check time. Keep an untouched export and review Carbide Create saves separately. An exact match says nothing about later design changes or physical readiness.

**Mark interrupted** records a stop in the project. Save and inspect the stock, setup and any partial work before clearing it. Check unload marks before proceeding. **Check parts** opens the selected sheet. Confirm the pieces that actually came off. **Assemble** opens the production board. Save the project to carry changes between devices.

### One-sided registration

Use the [front-left square and optional edge guide](research/short-blanks.md#front-left-registration). Compare the straight edge with actual axis motion at separated points and check both axes. Check the machine separately with Test cuts. Enter measured usable travel from the stock corner for this setup only. The blank comparison uses stock length along X and width along Y, with [published travel](https://carbide3d.com/shapeoko/shapeoko5pro-specs/) as an upper bound. Limits and checkboxes clear on setup changes. Confirm workholding, travel, probing, tool changes and simulation independently. The indicator cannot detect obstacles.

### Match the printer to the cutting computer

From a matching Nesting diagram, choose **Labels for sheet** or **Labels for board**. On a [second computer](HOME-ASSISTANT.md#print-from-another-computer) open **Shop Mode** beside the saved Home Assistant project.

Match **Export folder** to the batch code at the end of the job folder. Under **Sheet or board**, step numbers give the saved order, including the saw work. The sheet number identifies the physical layout even if the step differs. Match the file name under **CNC/** against the cutting computer. A Carbide Create file is in its sheet's own folder there. Board and track saw entries have no CNC file.

| What you need | What to select |
| --- | --- |
| One sheet | Choose the file and clear the search. Check the piece count before **Print all**. |
| A batch | Choose the batch and **Entire batch**. Only pieces still in this project and eligible to print are included. |
| One replacement sticker | Select a part under **Sticker to reprint**, or type its exact tag like `#6` into **Find a piece**. Verify the batch and sheet, then **Print this sticker**. |
| Next sheet | Use **Next sheet**. Moving through the list or printing never marks a sheet cut. |

Use **Check parts** after cutting. The printer stays connected while you switch tabs inside Shop Mode. Use direct printing for a continuous run. Niimbell stores each imported sticker separately. Multi-sticker files use lossless one-bit PNGs to save browser space. If storage fills up, import one sheet at a time.

### IDs and staging

Use **Shop Mode → Parts & labels** to select a sheet or search by role, name, kit or part ID, material, rack or hardware bag location. Enter the location on a piece and save the project. A cleared field removes the location. Compare progress reports location differences.

An indexed export gives each assembly and its members IDs stored with the project. A surviving model link can carry them through a rename. A unique matching name can carry them through a rebuild. Duplicate names and changed links need review. The short role code (such as I1-LS) may repeat. Match the batch, sheet and tag on the label. A new export gives the physical copy a different QR even for the same design role. Its rack starts empty. Mark failed parts in Progress and set them aside.

Print the matching original pieces to a Letter PDF and check a plain-paper print before making labels. The miniature map shows the nested position viewed from above with the front at the bottom. The face and band information comes from the job. Use the assembly drawing for unverified edge directions. Scan into the search box with a keyboard scanner or paste decoded text. With [phone links configured in Home Assistant](HOME-ASSISTANT.md#phone-links-on-labels), printing and saving labels automatically prepare the cards. Scan a sticker on shop Wi-Fi to read the card without logging in. Otherwise the QR contains a local lookup key. Scanning never changes progress or sends a machine command.

### B1 Pro stickers

To check the printer without a project, open **Shop → B1 Pro printer**. Connect, check the detected size against the roll and choose **Print one test sticker**. The full border should be visible.

1. Save CNC or Carbide Create files with **Save labels and sheet order** on. In **Shop → Shop Mode** or **Nesting → B1 Pro & PDF labels**, choose a sheet or search for the pieces you want. The B1 Pro and Letter PDF use the same eligible pieces. A Carbide Create export also puts each sheet's stickers in its folder: double-click **Print labels** to open `Labels - B1 Pro.html` in Chrome or Edge, then **Connect USB** and **Print all**. They are the stickers Shop Mode prints for that sheet, on the job's roll and layout, else the ones last used here. The page also holds them drawn for the other roll: on connecting it uses the roll the printer reports. Only a roll someone chose is saved for the job.
2. Under **NIIMBOT B1 Pro**, match the white roll to **40 × 20 mm** or **50 × 30 mm**. The first number is across the head. Check the loaded roll yourself. The printer may not report its size. The default is gap labels, with black marks supported when reported.
3. In Chrome or Edge on HTTPS or localhost, use **Connect Bluetooth** or **Connect USB** (Web Serial). Close other apps using the printer. Choose the B1 Pro (on Mac, look for `usbmodem`). On [Home Assistant over local HTTP](HOME-ASSISTANT.md#print-from-another-computer), choose **Save B1 Pro print job**, open the downloaded file in desktop Chrome or Edge and connect there.
4. Use **Previous** and **Next** to find a sticker. **Print this sticker** sends one. Check alignment, batch, sheet and tag, then scan the QR. Long names may be shortened. Use the assembly drawing for edge details.
5. **Print all** includes the test piece and every other printable match. **Stop sending** stops before the next sticker. The printer can finish stickers it has already received. Check the last printed tag before retrying.

If the browser cannot reach the printer, **Save for Niimbell** saves the displayed sticker as a JSON file. **Save all** puts the selected stickers in one file. Import once and load each sticker separately. In [Niimbell](https://github.com/Grateful-J/niimbell), choose the storage icon → **Import**, click the part tag below the download icon, then **Load → Preview**. Check the roll before printing. Treat the file like a part label, including any phone link.

Example stickers for a sample piece, with a local lookup code. The images show the printable area.

| 40 × 20 mm | 50 × 30 mm |
| --- | --- |
| ![Left side of Base 1 on the smaller roll](labels/40x20.png) | ![The same part on the larger roll](labels/50x30.png) |

The **Part first** layout leads with the name and cabinet. Type the printed reference such as `Sheet 2 · #2` or `Batch BC133A81` into **Find a piece**. Choose **ID first** to put the shop role at the top instead. The QR is the same in both layouts. **Save roll and layout** in the Home Assistant sidebar remembers both choices for this job. A job with none of its own opens on the ones last used on this computer.

[Pair a phone](HOME-ASSISTANT.md#report-a-piece-from-its-sticker) for job-specific bench reports. Choose **Phone updates → Refresh reports** to review broken pieces and requests for another pass. **Report history** includes earlier notes and replaced labels. [Recall a job](HOME-ASSISTANT.md#recall-a-job) explains server backups.

### Credit a finished pilot once

1. Use an indexed export made with Shop Mode for the standalone test. Confirm every physical piece in Progress. Save the test project separately.
2. In a fresh, untouched kitchen, use **Track this layout without saving files**. Keep a backup. In **Shop Mode → Pilot** choose the saved test project.
3. Check each actual part against the old batch and new tag, including material, grain, face, hardware and physical fit. Check both identical sleepers separately. Retire all pending kitchen files before accepting. Do not reuse a shared sheet program.
4. Apply the new tag to each accepted piece, save the project and choose **Lay out everything left**. Review the new layout and simulate the new files. Undo the import before exporting if needed.

A partial, failed, altered or previously imported pilot cannot be credited. The comparison requires the same named assembly, stock, material, thickness, size, hardware and grain data, with exact recorded machining on both faces. A half-turn is allowed. Grain groups and glue-ups are excluded. The old physical QR still finds the piece. Shop Mode does not sign off its fit.

### Measured remnants

**Remnants** keeps labeled rectangular pieces with the project. Record the usable area after defects, measured thickness, material, grain and rack. Mark consumed pieces before relying on the list again. Review possible recuts by size, thickness, material and grain. Check actual clearances, saw loss, trim, deficits and stock setup separately. This list does not nest an offcut or issue a CNC file.
