# From the design computer to the bench

For one shared project, use [Home Assistant](HOME-ASSISTANT.md#one-project-for-the-shop) and save before changing devices. Use the separate-copy workflow below when working offline.

## Both computers may edit or go offline

1. **Share a starting point.** Save a named project. Once the shop has a tracked plan, save again and give both computers that same `.shz`. A new, separately generated plan gets its own identity.
2. **Work on separate copies.** Use **Save As** for identifiable upstairs and shop copies. Keep the common starting file. Save local edits before disconnecting or switching. Avoid two editors saving over the same path.
3. **Reconcile.** Bring the other saved copy over. In **Cut list > Progress > Switch computers**, choose **Compare progress**. This reads the other file's cut record without opening it over your design. Compare actual marks and failures against the labelled parts. A different layout needs a fresh review. Equal counts or revision numbers do not prove the histories agree.
4. **Resume deliberately.** Keep both originals. Choose one working copy, account for verified marks in Progress and review any design edits separately. Recheck the model, sheets and CAM files before resuming. There is no automatic merge. While disconnected, coordinate who is physically cutting a given batch.

## Match an export to the pieces on the bench

1. In **Cut list > Nesting**, leave **Save labels and sheet order** on (the default) when saving **Carbide Create files** or **CNC files**. Save the project afterward. Move the whole folder or ZIP with the project.
2. Match the eight characters at the end of the folder name to the batch shown beside each sheet in **Progress**. Hover over the batch for the full ID. If the IDs disagree, stop and find the matching folder.
3. Follow `Run sheet.txt` or `Job sheets.txt` for CAM. Write the batch, sheet and tag on the piece as it comes off. For example, `A12B34CD S5 #3a` means sheet 5 and tag 3a from one export.
4. Use `Part index.txt` to gather pieces by cabinet. The first table maps sheet numbers to files. Boards and track saw pieces have no CNC file. The boxes below are for ticking pieces off at the bench.
5. Keep earlier folders for sheets still in Progress. A recut index lists only the new export. Use the replacement piece's batch and sheet even when its tag matches the failed piece.

Each indexed save gets a new full ID, even for another export of the same layout. The short code is a convenience. Compare the full ID at the foot of the index when in doubt. `Batch.json` records the sheet paths, tags, cabinet and item references, and SHA-256 of each original CNC file. The app does not verify files edited after export. Cabinet numbers such as `[N12]` distinguish identical names within that export only. Rebuild and undo can change or reuse them. The **Build plans** checklist prints the folder code next to each sheet that Progress can verify. **No ID** means the sheet came from an unindexed export or a tracked layout. **Check** means the sheet or code needs review. Diagram downloads remain separate.

## Before printing

Read the result after **Build plans**. A saved draft is available to review even while parts need attention. A **Draft** message also appears on the checklist and in the install and assembly footers. For unplaced pieces, check the stock and thickness in Nesting. For unmatched rows, compare the cabinet and its labels against the saved layout. Resolve frame warnings and export again. An empty room has no parts to build.

A checklist covers the listed parts only. Room previews and excluded objects can look like cabinets. Select each intended cabinet in **Kitchen** and confirm that **Cabinet** opens its settings. Check its parts, assembly sheet and assigned stock. Confirm any separate hand work and purchased items. A complete checklist cannot verify a physical measurement, toolpath simulation or hardware fit.

## Sync implementation plan

The two machines can both edit. They need independent durable copies, change history and conflict handling. A larger revision counter or later clock cannot settle a disagreement.

| Stage | Scope | Acceptance test |
|---|---|---|
| 1. Compare offline copies | Read-only sheet and failure differences for a shared cut record. Warn about competing local marks. | Two offline copies mark different sheets at the same revision. Compare without changing the open design, save target or marks. Reject unrelated and damaged files. |
| 2. Identify the work | Persist a project ID before the first export, stable cabinet and part IDs, and an immutable ID per exported batch. Give each saved design a content digest and parent versions. Attach a batch manifest to the existing folder, preserving CNC filenames. | Rename, duplicate and rebuild a cabinet. Re-export twice on the same day. A changed layout never inherits another batch's marks by number. |
| 3. Record local changes | Persist a unique event ID, device, parents, batch, part and action atomically with an outgoing queue. Keep cut, failed, re-cut, banded, assembled and installed separate. Undo records a correction. Keep portable snapshots in project saves. | Crash offline, reopen and replay twice without losing or doubling marks. Test blocked storage, quotas and restoring a backup. |
| 4. Exchange changes | Both clients send and fetch missing events through an authenticated service when reachable. Show pending count, last confirmed exchange and unresolved conflicts. One service may own a local SQLite database. Keep IndexedDB for browser queues. | Disconnect either computer, edit both, reconnect in either order. Duplicate uploads, retries and clock skew have the same outcome. |
| 5. Reconcile | Combine independent marks only on the same verified batch. Preserve both sides of competing marks, design edits or changed toolpaths. Resolve against the physical work before advancing affected items. Keep machine preferences local. | Cut versus failed, changed hole versus previously cut part, two edits to the same cabinet, and a deleted cabinet with offline marks must all require review. |

Choose where the service runs and how devices authenticate before adding a dependency or exposing a listener. Start with a read-only exchange test on copies. Enabling remote marks to affect cut eligibility is a separate production cut change.

## When only one computer is editing

1. **Upstairs** — Name the project with **File > Save As**. Move the latest `.shz` to the shop. Close the upstairs copy before editing downstairs.
2. **Shop** — Open that file. Check **Project setup** and **CNC setup** here. Machine, head, bits, grain preferences and cut order can differ between computers. Check the measured stock and resolve warnings before exporting.
3. **Before cutting** — Nest the job. Export Carbide Create files, then save the project again to keep that plan. Export **Build plans** and the Nesting PDF for labels from the same layout. Keep these separate downloads together. Match the sheet numbers and part tags to the actual export before using them, especially after a re-layout.
4. **At the machine** — Follow the [shop workflow](SHOP-WORKFLOW.md#shop-setup-and-layout) and run sheet. In **Cut list > Progress**, mark the sheet you actually cut. Mark failed parts before moving on. Label good parts as they come off. Keep the cabinet, part tag and source sheet together.
5. **At the bench** — Gather each cabinet from the parts checklist. Check hand work, edge treatments and hardware against its assembly sheet. Follow the numbered drawings, then use the install plan for placement. Use the [Production board](PROGRESS.md#from-cutting-to-assembly) for edge and assembly checks, holds and locations. Save the project before moving to another computer.
6. **Switching computers** — Save the project after the last mark. Transfer the latest `.shz` back, keep the job files with it and check the counts on reopening. Two independently edited copies cannot be merged automatically. If they disagree, stop and reconcile them with the physical pieces.

## Clean start review, 2026-12-16

Chromium at 1280 × 720, empty profile, basic downloads, one Base cabinet, 9 parts on 4 sheets. This exercise used test stock and simulated marks. No machine was run.

| Observation | Consequence | Focused change and acceptance test |
|---|---|---|
| The export reports a saved ZIP. Progress has no indication that the project still needs saving. | The other computer can open an older plan. | 1. Show pending progress and use the existing project save. Open the saved bytes in a second empty browser context and compare marks, including a failed part. |
| Run sheet starts at 01, Progress at 02. The latter tries to finish cabinets and keep space for recuts. The run sheet also calls multiple files sheet 1 within their material. | The operator has to guess which sequence and number to use. | 2. Explain the two orders and show the exact saved filename beside each remaining sheet. Check a sheet marked out of sequence. Leave file contents and scheduling alone. |
| The illustrated assembly steps are short. The first dry-fit instruction comes at step 6, after closing the box. | A person following one drawing at a time can glue too soon. | 3. Move the dry-fit cue to step 1 of each glued box. Keep screw-only instructions separate. Verify stacked boxes and printed PDFs. |
| A fully marked sheet count can hide a failed part. Unplaced parts are outside the Progress totals. | One view can look complete while pieces are missing. | 4. Distinguish sheet marks from verified part completion. Check failed, unplaced and replaced parts. |
| Separate exports use the same project and date. Build plans use a fresh whole-job nest. Recuts can have new sheet numbers. | A matching date or tag alone cannot identify a batch. | 5. Tested a left side on S2 replaced on S5. The whole-job checklist still printed S2. Use Progress for verified sheet numbers and print Check for unmatched rows. Batch indexes link each saved filename to sheet, tag, cabinet and part. CNC names stay the same. Print verified batch codes and mark incomplete plans as drafts. |
| The checklist is paper. Cut marks end before assembly. | A cut cabinet can still need banding, hardware or installation. | 6. Add independent cabinet milestones after reliable identity across rename, duplication, split and rebuild. Never infer installation from cutting. Test reopen, undo and invalidation after edits. |

The long workflow works as a reference. Keep the immediate action and identifier visible in the app, and put explanations behind a disclosure. Test the next pass with a run, a drawer stack, an oversized part and a failed recut.

## Storage decision

The project already carries a versioned cut log in `plugin-data.json`. [Progress](PROGRESS.md) also keeps a best-effort recovery copy in [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API), local to that browser and origin. The project does not contain the exported CNC files. A matching revision number alone cannot prove two copies have the same marks.

For sequential use, keep the file handoff. SQLite on each computer would still require synchronization. [SQLite documents risks with network file locking and write ordering](https://www.sqlite.org/useovernet.html). Avoid putting a live database on a share or syncing its files between computers.

[SQLite changesets](https://www.sqlite.org/sessionintro.html) provide row-level change capture and conflict callbacks. The application must still decide whether two changes are compatible. [CouchDB’s replication guide](https://docs.couchdb.org/en/stable/replication/conflicts.html) illustrates why divergent versions need explicit handling. Use these principles with the existing file format. Keep automatic sync off until the offline tests above pass.
