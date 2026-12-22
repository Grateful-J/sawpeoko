## 2026.12.21.2139

Back up shared projects and app data before updating. Reopen the sidebar on each device. Keep existing batches together with their original sheet files and stickers.

- The sheet PDF and run sheet now show openings with loose centers. Secure the waste separately before running the sheet. This changes the instructions only.
- Check assembly groups repeated reminders, matches corner parts and measured drawer pilots, and shows saved project notes. Room checks remain available for review.
- Carbide Create recognizes a matching drill pilot. Reach, collet and pocket clearance checks remain active.
- New B1 Pro sheet pages print on the detected 40 × 20 or 50 × 30 mm roll. Scan one sticker before printing a batch.
- Drilled fillers accept the measured 1.05 mm loose laminate limit. Holes that touch actual cuts are still refused.

Confirm stock and tools and simulate each sheet in Carbide Create before cutting.

## 2026.12.21.1415

Back up projects and app data before updating. Reopen the sidebar on every device.

- Project setup → Stock now reserves 1″ on nominal 48″ X CNC stock at any Y. A 48″ square nests and exports as 47″ × 48″. Clear the checkbox to use full squares. Check the displayed dimensions before applying.
- New adjustable shelf drafts start with a 6.25 mm shop trial for pins measured at 6.20 mm. Construction → Shelf pins also offers nominal ¼″ and 5 mm holes. All three are 10 mm deep. Test actual pins in matching scrap first.
- Existing saved runs keep their stock and labels. Use the original files with each batch. Simulate before cutting. Do not use an old 48″ job on ripped stock.

## 2026.12.21.1400

Back up shared projects and app data before updating. Reopen Sawpeoko on every device. Use the same saved project and batch for cutting, printing labels and assembly.

- Carbide Create files come as one folder per sheet, numbered in cut order. Each has a PDF of the sheet on the bed with every part's tag where it lies, then its bits and toolpaths, the sheet's B1 Pro stickers, and two scripts to double-click: **Print labels**, and **Mark done**, which moves the folder to the bottom as `zDONE-…`.
- Exported from the sidebar, each sticker's QR opens the part's card here, and the export sends the cards. The stickers use the roll and layout last used in Shop Mode.
- macOS asks once per export before running a downloaded script: **System Settings → Privacy & Security → Open Anyway**.

- Project setup includes the December 21 stock measurements. Matched drawer faces can use 5 mm deep pull pilots and a 1″ washer-head screw on the measured 11.75 mm box and 20.40 mm face.
- Full-depth panels can preserve the specified box depth after edge banding. The Kraus Bellucci KGUW2-33MBL requires a 36″ × 24″ cabinet before doors.
- An undermount sink base can keep a 2⅛″ border around a service opening. A 30″ microwave upper can have a 16″ × 6½″ rear notch. Check the appliance templates and secure the center waste separately.

Simulate files in Carbide Create and confirm the tooling and first fit. Opening an existing model does not regenerate its saved cutting batch.

## 2026.12.21.0858

Save and back up open projects before updating. Reopen Sawpeoko in the Home Assistant sidebar afterwards. Nothing new that cuts has been cut yet: simulate it and test on scrap.

- Corner uppers can have slide-out trays on their levels, or a pull-out under the door. With Tips on, the Room panel says where one more corner upper would fit.
- A cabinet with a filler can have the filler's screw holes drilled on the router. It is on for the first filler you add to a cabinet. Saved cabinets are unchanged.
- Phone cards cover corner uppers and fillers. Phone reports show on every Shop Mode tab, can be cleared at the computer, and a Broken piece goes to the recut queue in one press.
- Hardware guides say each step in a few words. A piece fixed by hand says how it attaches.
- Fixed: a moved cabinet no longer fails Check assembly, checks read a corner upper right, its underside laminate is listed at its real size, and stud warnings are no longer cut off the list.
- Opening a kitchen with its plugins off offers one button that turns them on.
- Plugins can no longer save .svg files. A plugin .zip that lists a file twice is refused.

## 2026.12.19.2223

- Save open projects before updating. Reopen Sawpeoko in the Home Assistant sidebar after the update. The browser now checks for a new label page even when two releases have the same file size and timestamp.
- Your configured Home Assistant hostname opens the read-only part card. In Shop Mode choose **Test phone link** on the sticker to prepare it before scanning. Printing and saving still prepare the cards automatically. Recreate earlier PDFs or saved print jobs to replace old links.
- Includes wall stud checks and the corner upper cabinet with optional turntables. The new cabinet has not been cut yet.

## 2026.12.19.1922

Save and back up open projects before updating.

- Print a sheet or one replacement sticker in Shop Mode. Scan a new label to open the exact saved part and update its bench status through Home Assistant.
- Enter your domain under **Home Assistant hostname for labels**, save and restart Sawpeoko. Anyone with a new sticker can read that part. **Edit in Home Assistant** requires sign-in. A blank hostname keeps scans signed-in only.
- No proxy changes. The app requests the Home Assistant configuration mount with AppArmor limits for guest cards in www/sawpeoko. If this creates your first www directory, restart Home Assistant once. Reprint earlier test labels.
- Matching assembly plans now show where the part goes. Swipe for illustrated steps. Tap a status to save.
- Includes updated drawer face screw choices. Verify the fit and simulate before cutting. Not cut yet.

## 2026.12.19.1826

Save open projects and back up Sawpeoko before updating. Update the existing app in Home Assistant.

- **Shop → Shop Mode** opens the saved cut run at **Parts & labels**. Match the folder code and select the exact sheet by step and filename. **Print all** prints that selection. **Print this sticker** reprints one part.
- Nesting saves labels and sheet order by default. Save the project after exporting, then open **File → Home Assistant projects → Shop Mode** on the printer computer.
- **Shop → B1 Pro printer** tests the printer before a job. On a local HTTP address, save a B1 Pro print job and open the downloaded file in desktop Chrome or Edge.
- For phone scans, enter only **Home Assistant hostname for labels** in Configuration. HTTPS and the private port 8765 are preset. Keep editor recovery off. Save and restart. On your proxy, send guest GET and HEAD requests for `/P/SHOP-…` to that port over HTTP with the original Host and path. Restrict access to shop Wi-Fi. See the Documentation tab for an example. Scan a preview before printing the batch.
- A blank hostname keeps the phone service off. An upgraded app may retain a blank or custom network mapping. Check it if the card fails to open. Reprint local test stickers for permanent phone links.
- Project setup includes V20 stock measurements. Optional matched drawer holes use measured pull reach, extra gap and screw length. Keep this option off until you verify the fit, simulate and test on scrap. Not cut yet.

## 2026.12.19

Back up Sawpeoko and save any open work before updating. Keep the current app installed. The network port is still optional.

- Save, open and back up shared projects. Search assembly steps, parts, racks and hardware guides from the sidebar.
- Check fit and assembly before cutting. Review new exports separately from files already in use.
- Print part-first B1 Pro stickers on 40 × 20 or 50 × 30 mm white rolls, or save a sticker for Niimbell.
- Pair a phone from Shop Mode to record Complete, Broken or Needs re-pass with a note. Reopen the job to see report history and saved label settings.
- Phone reports leave cutting and machine commands unchanged. The Documentation tab includes a first-pass checklist.
- Optional screw holes in the waste are off by default. They create a separate file. Not cut yet.
