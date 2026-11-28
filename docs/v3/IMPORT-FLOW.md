# Import from laptop — design

Status: **built** (2026-11-28, Opus 5.5 High), approved by Sid ("Yes, build it").

Built as: `lib/materials/import-plan.ts` (pure rules, `tests/import-plan.test.ts`), `components/materials/import-dialog.tsx` (the dialog), opened by Quick add → **Import PDFs**, ⌘K, Today's add-PDF links, and the subject page's **Import into a unit…** button. E2E: `e2e/import.spec.ts`, `e2e/import-more.spec.ts`, `e2e/import-a11y.spec.ts`.

Deviations: the subject page keeps its one-click **Add PDFs** (straight to Unsorted) beside the new button, so nothing that worked before is removed. On a phone the dialog is the app's usual bottom sheet (92% of the screen), not a separate full-screen view.

The flow ARCHITECTURE.md §6.4 kept room for: import PDFs from the laptop, choose the subject and
unit, edit the details, save. Nothing about storage changes: files stay on the device (IndexedDB),
units are the existing `MaterialGroup`s, and the save path is the one uploads already use
(`materials.create` + thumbnail + background text index for ⌘K). No schema change.

## What exists today

- **Upload PDFs** quick-add dialog (header "+", ⌘K, Today's empty states): pick a subject, pick
  files, they are saved at once into **Unsorted**. No unit, no title editing.
- **Subject page board:** an upload button / drop that also lands in Unsorted; filing into units is
  by dragging afterwards.

## The new flow: one dialog, three steps

1. **Choose files.** A file picker (multiple PDFs) and a drop zone. Each file is checked and read
   right away (real-PDF header, size limits, page count, page-1 thumbnail) but **nothing is saved
   yet**. Bad files show their reason in the list and are left out.
2. **Subject and unit.** One subject and one unit for the batch:
   - subject defaults to the subject whose page you are on, else the first;
   - unit is a list of that subject's units plus **Unsorted** and **New unit…** (type a name; the
     unit is only created when you import).
3. **Details.** One row per file: thumbnail, editable title (from the filename), pages, size, and a
   per-file unit override; a remove button per row. The button reads **Import 3 PDFs**.

Then saving shows progress per file and ends with "3 PDFs added to Thermodynamics · Unit 2" and
**Open subject**. Back moves between steps without losing anything; Esc / Cancel discards the
staged files (nothing was written).

## Where it opens

- The existing **Upload PDFs** entries (header "+", ⌘K, Today's "Add the first PDF") open the new
  flow instead of the old one-step dialog. The entry is renamed **Import PDFs**. This replaces the
  old dialog: same entry, more steps, nothing lost (Unsorted is still one choice).
- The subject page's materials toolbar gets **Import** that opens it with that subject chosen.
  The board's existing drop-to-Unsorted stays exactly as it is.

## Rules

- Real data only: subjects and units come from the repositories; no sample files.
- Keyboard and screen reader: steps are headed ("Step 2 of 3: Subject and unit"), focus moves to the
  step heading, every control labelled, live region for read/save progress.
- Phone: the same dialog full-screen, one column.
- Motion: the existing dialog motion only; step change is a short crossfade, none under reduced motion.

## Tests

- Unit: the staging logic (accept/reject, titles, per-file unit, new-unit creation once).
- E2E: pick 2 real fixture PDFs → choose subject + new unit → rename one → import → both appear in
  that unit on the subject page with the new title; a non-PDF is rejected with its reason; Cancel
  writes nothing; opening from a subject page pre-picks it.

## Then: Vercel

Deploy with the `vercel` CLI (signed in as `excalibur303`): a new project `cadence`, production
build, no environment variables (the app is local-first, so each visitor's data stays in their own
browser). The production URL is reported back.
