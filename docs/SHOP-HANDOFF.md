# From the design computer to the bench

## One person, one working copy

1. **Upstairs** — Name the project with **File > Save As**. Move the latest `.shz` to the shop. Close the upstairs copy before editing downstairs.
2. **Shop** — Open that file. Check **Project setup** and **CNC setup** here. Machine, head, bits, grain preferences and cut order can differ between computers. Check the measured stock and resolve warnings before exporting.
3. **Before cutting** — Nest the job. Export Carbide Create files, then save the project again to keep that plan. Export **Build plans** and the Nesting PDF for labels from the same layout. Keep these separate downloads together. Match the sheet numbers and part tags to the actual export before using them, especially after a re-layout.
4. **At the machine** — Follow the [shop workflow](SHOP-WORKFLOW.md#shop-setup-and-layout) and run sheet. In **Cut list > Progress**, mark the sheet you actually cut. Mark failed parts before moving on. Label good parts as they come off. Keep the cabinet, part tag and source sheet together.
5. **At the bench** — Gather each cabinet from the parts checklist. Check hand work, edge treatments and hardware against its assembly sheet. Follow the numbered drawings, then use the install plan for placement. Keep a paper check beside each cabinet through assembly and installation.
6. **Switching computers** — Save the project after the last mark. Transfer the latest `.shz` back, keep the job files with it and check the counts on reopening. Two independently edited copies cannot be merged automatically. If they disagree, stop and reconcile them with the physical pieces.

## Clean start review, 2026-12-16

Chromium at 1280 × 720, empty profile, basic downloads, one Base cabinet, 9 parts on 4 sheets. This exercise used test stock and simulated marks. No machine was run.

| Observation | Consequence | Focused change and acceptance test |
|---|---|---|
| The export reports a saved ZIP. Progress has no indication that the project still needs saving. | The other computer can open an older plan. | 1. Show pending progress and use the existing project save. Open the saved bytes in a second empty browser context and compare marks, including a failed part. |
| Run sheet starts at 01, Progress at 02. The latter tries to finish cabinets and keep space for recuts. The run sheet also calls multiple files sheet 1 within their material. | The operator has to guess which sequence and number to use. | 2. Explain the two orders and show the exact saved filename beside each remaining sheet. Check a sheet marked out of sequence. Leave file contents and scheduling alone. |
| The illustrated assembly steps are short. The first dry-fit instruction comes at step 6, after closing the box. | A person following one drawing at a time can glue too soon. | 3. Move the dry-fit cue to step 1 of each glued box. Keep screw-only instructions separate. Verify stacked boxes and printed PDFs. |
| A fully marked sheet count can hide a failed part. Unplaced parts are outside the Progress totals. | One view can look complete while pieces are missing. | 4. Distinguish sheet marks from verified part completion. Check failed, unplaced and replaced parts. |
| Separate exports use the same project and date. Build plans use a fresh whole-job nest. Recuts can have new sheet numbers. | A matching date or tag alone cannot identify a batch. | 5. Tested a left side on S2 replaced on S5. The whole-job checklist still printed S2. Use Progress for verified sheet numbers and print Check for unmatched rows. Next, propose a batch index mapping each saved filename to sheet, tag, cabinet and part. Keep existing CNC names. Flag mismatches before printing. |
| The checklist is paper. Cut marks end before assembly. | A cut cabinet can still need banding, hardware or installation. | 6. Add independent cabinet milestones after reliable identity across rename, duplication, split and rebuild. Never infer installation from cutting. Test reopen, undo and invalidation after edits. |

The long workflow works as a reference. Keep the immediate action and identifier visible in the app, and put explanations behind a disclosure. Test the next pass with a run, a drawer stack, an oversized part and a failed recut.

## Storage decision

The project already carries a versioned cut log in `plugin-data.json`. [Progress](PROGRESS.md) also keeps a best-effort recovery copy in [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API), local to that browser and origin. The project does not contain the exported CNC files. A matching revision number alone cannot prove two copies have the same marks.

For sequential use, keep the file handoff. SQLite on each computer would still require synchronization. [SQLite documents risks with network file locking and write ordering](https://www.sqlite.org/useovernet.html). Avoid putting a live database on a share or syncing its files between computers.

For live visibility, a small authenticated service on one reachable computer could own [a local SQLite file](https://www.sqlite.org/whentouse.html). Start with one shop writer and a read-only upstairs view. Bind updates to a project ID, exported batch and expected revision. Reject a stale write, preserve both copies and require reconciliation. Test disconnect, retry, duplicate submission, simultaneous edits and restore before relying on it. Keep the portable project usable without the service. No new dependency is needed for the file workflow.
