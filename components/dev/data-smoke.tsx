"use client";

import { useState } from "react";
import { createThrowawayRepositories } from "@/lib/repositories";
import { expandOccurrences } from "@/lib/schedule/recurrence";
import { evaluateReminders } from "@/lib/schedule/reminders";

type Row = { name: string; ok: boolean; detail?: string };

/** Runs the repository layer against the browser's real IndexedDB (throwaway database). */
async function run(): Promise<Row[]> {
  const rows: Row[] = [];
  const check = (name: string, ok: boolean, detail?: string) => rows.push({ name, ok, detail });
  const { repos, dispose } = createThrowawayRepositories(`cadence-smoke-${Date.now()}`);
  try {
    const user = await repos.users.save({
      name: "Smoke", field: "engineering", discipline: "cse", year: 2, semester: 3,
      accent: "iris", theme: "dark", reducedMotion: false,
    });
    const sem = await repos.semesters.create({
      userId: user.id, label: "S", startDate: "2026-11-02", endDate: "2026-12-18",
      weekRotation: "none", firstWeekType: "A", holidays: [],
    });
    const sub = await repos.subjects.create({ semesterId: sem.id, name: "Signals", color: "subject-3", glyph: "chart" });
    check("create user/semester/subject", !!(await repos.subjects.get(sub.id)));

    const pdfBytes = new Blob(["%PDF-1.4 smoke"], { type: "application/pdf" });
    const mat = await repos.materials.create(
      { subjectId: sub.id, title: "u1.pdf", kind: "pdf", pageCount: 1, sizeBytes: pdfBytes.size },
      pdfBytes,
    );
    const back = await repos.materials.getBlob(mat.id);
    check("PDF blob round-trips through IndexedDB", (await back?.text()) === "%PDF-1.4 smoke", back?.type);

    const slot = await repos.slots.create({
      semesterId: sem.id, subjectId: sub.id, dayOfWeek: 1, start: "09:00", end: "10:00", kind: "lecture", weekFilter: "all",
    });
    await repos.reminders.setOffsets("slot", slot.id, [15]);
    const rem = await repos.reminders.forSource("slot", slot.id);
    check("compound index [sourceType+sourceId]", rem?.offsetsMin[0] === 15);

    const occ = expandOccurrences({
      slots: await repos.slots.listBySemester(sem.id),
      exceptions: [],
      semester: sem,
      from: new Date(2026, 10, 16),
      to: new Date(2026, 10, 18),
    });
    const ev = evaluateReminders({
      now: new Date(2026, 10, 16, 8, 51).getTime(),
      occurrences: occ,
      exams: [],
      deadlines: [],
      reminders: await repos.reminders.listAll(),
    });
    check("recurrence + reminders from stored data", ev.events[0]?.level === "nudge" && ev.events[0].minutesUntil === 9);

    await repos.subjects.remove(sub.id);
    check(
      "cascade delete leaves nothing behind",
      !(await repos.materials.get(mat.id)) && !(await repos.materials.getBlob(mat.id)) && (await repos.reminders.listAll()).length === 0,
    );
  } catch (e) {
    check("unexpected error", false, e instanceof Error ? e.message : String(e));
  } finally {
    await dispose();
  }
  return rows;
}

export function DataSmoke() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-8 py-12">
      <div>
        <p className="font-mono text-xs uppercase tracking-widest text-text-faint">Cadence · dev</p>
        <h1 className="font-display text-4xl">Data layer smoke test</h1>
        <p className="mt-2 text-sm text-text-muted">
          Exercises the repositories against this browser&apos;s real IndexedDB using a throwaway database.
        </p>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setRows(await run());
          setBusy(false);
        }}
        className="w-fit rounded-pill bg-accent px-5 py-2 text-sm font-medium text-accent-fg disabled:opacity-50"
      >
        {busy ? "Running…" : "Run"}
      </button>
      <ul className="flex flex-col gap-2" data-testid="results">
        {rows?.map((r) => (
          <li key={r.name} className="rounded-card border border-border bg-surface-1 px-4 py-3 text-sm">
            <span className={r.ok ? "text-subject-5" : "text-danger"}>{r.ok ? "PASS" : "FAIL"}</span>{" "}
            {r.name}
            {r.detail ? <span className="text-text-faint"> — {r.detail}</span> : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
