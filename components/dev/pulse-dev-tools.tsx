"use client";

import { useEffect, useRef, useState } from "react";
import { HoldToConfirm } from "@/components/ds/hold-to-confirm";
import { useReminderFeed } from "@/components/pulse/reminder-provider";
import { useClock } from "@/lib/clock";
import { safeAppPath } from "@/lib/dev/safe-path";
import { readHasUser } from "@/lib/landing/destination";
import { addAlarmIn, addClassIn, addDeadlineIn, addExamIn, clearAll, ensureDemoBase, noonToday, seedStudyDemo, seedTodayDemo, type TodayDemoOptions } from "@/lib/dev/demo";
import { makeSamplePdf } from "@/lib/dev/sample-pdf";
import { indexPdfText } from "@/lib/materials/page-text";
import { readPdf } from "@/lib/materials/pdf";
import { studyHref } from "@/lib/routes";
import { useRouter } from "next/navigation";
import { useFocus } from "@/lib/focus";
import { getRepositories } from "@/lib/repositories";
import { formatClock, formatUntil } from "@/lib/schedule/format";

type DemoLink = { demo: "busy" | "study"; history: number; go: string };

/** App time (real time + dev offset), read at click time. */
const now = () => Date.now() + useClock.getState().offsetMs;

const btn =
  "rounded-pill border border-border-strong px-3.5 py-1.5 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text active:scale-[0.97]";

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-mono text-xs uppercase tracking-widest text-text-faint">{title}</h2>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

export function PulseDevTools() {
  const feed = useReminderFeed();
  const offset = useClock((s) => s.offsetMs);
  const setOffset = useClock((s) => s.setOffset);
  const focusActive = useFocus((s) => s.active);
  const setFocus = useFocus((s) => s.setActive);
  const [log, setLog] = useState("");
  const router = useRouter();

  const run = (label: string, fn: () => Promise<unknown>) => async () => {
    try {
      await fn();
      setLog(label);
    } catch (e) {
      setLog(`${label} failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const repos = () => getRepositories();

  // /dev/pulse?demo=busy&go=/today seeds the busy demo and moves on: lets an auditor with a fresh browser land on a populated screen.
  // Seeding replaces everything on the device, and this page is in every build, so a link alone never does it to a
  // device that already has a semester: that asks first (hold to confirm). `go` only ever leads to a page of this site.
  const seeded = useRef(false);
  const [pendingDemo, setPendingDemo] = useState<DemoLink | null>(null);
  const seedFromLink = async (link: DemoLink) => {
    const noon = noonToday(Date.now());
    useClock.getState().setOffset(noon - Date.now());
    await seedTodayDemo(getRepositories(), noon, { subjects: 8, exams: 3, timetable: true, materials: true, deadlines: true, history: link.history });
    if (link.demo === "study") {
      // ?demo=study also adds a 100-page PDF and opens it in Study Mode (the stage 12 audit of Study)
      const pdf = makeSamplePdf({ title: "Unit 4 - Entropy", pages: 100, prose: true });
      const ids = await seedStudyDemo(getRepositories(), noon, pdf);
      router.replace(studyHref(ids.subjectId, ids.materialId));
      return;
    }
    router.replace(link.go);
  };
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const demo = q.get("demo");
    if (demo !== "busy" && demo !== "study") return;
    // React's development double-run of effects would seed twice (and Dexie reports duplicate keys)
    if (seeded.current) return;
    seeded.current = true;
    // &history=28 adds 28 days of study sessions and focus blocks (for the Progress charts)
    const link: DemoLink = { demo, history: Number(q.get("history") ?? 0) || 0, go: safeAppPath(q.get("go")) };
    void (async () => {
      if (await readHasUser(getRepositories)) setPendingDemo(link);
      else await seedFromLink(link);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per visit; seedFromLink only closes over the router
  }, [router]);

  return (
    <div className="flex flex-col gap-10 pt-4">
      <header>
        <p className="font-mono text-xs uppercase tracking-widest text-text-faint">Cadence · dev</p>
        <h1 className="font-display text-4xl">Pulse tools</h1>
        <p className="mt-2 max-w-xl text-sm text-text-muted">
          Writes demo data into this browser&apos;s real local database and shifts the app clock so you can watch
          reminders fire. This page is in every build but linked from nowhere; the demo buttons below replace
          everything on this device.
        </p>
      </header>

      {pendingDemo && (
        <section role="alertdialog" aria-labelledby="demo-confirm-title" aria-describedby="demo-confirm-body" className="flex flex-col gap-3 rounded-card border border-border-strong bg-surface-1 p-5" data-demo-confirm>
          <h2 id="demo-confirm-title" className="font-display text-2xl">Replace your data with the demo?</h2>
          <p id="demo-confirm-body" className="max-w-xl text-sm text-text-muted">
            This link loads a demo semester. This device already has your own, and the demo deletes it first: every
            subject, PDF, note, exam and deadline. It can&apos;t be undone, unless you have a backup.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <HoldToConfirm label="Hold to replace my data" onConfirm={() => { const link = pendingDemo; setPendingDemo(null); void run("Seeded from link", () => seedFromLink(link))(); }} />
            <button type="button" className={btn} onClick={() => router.replace("/today")}>Keep my data</button>
          </div>
        </section>
      )}

      <Group title="Today demo (replaces everything on this device; sets the app clock to 12:00 today)">
        {(
          [
            ["8 subjects · 3 exams", { subjects: 8, exams: 3, timetable: true, materials: true, deadlines: true }],
            ["A month of study history, busy semester", { subjects: 8, exams: 3, timetable: true, materials: true, deadlines: true, history: 28 }],
            ["1 subject · no exams", { subjects: 1, exams: 0, timetable: true, materials: false, deadlines: false }],
            ["Fresh (as after onboarding)", { subjects: 7, exams: 0, timetable: false, materials: false, deadlines: false }],
            ["Quiet (exams 9 d+ only)", { subjects: 5, exams: 2, timetable: true, materials: true, deadlines: true, skipSeason: true }],
          ] as Array<[string, TodayDemoOptions & { skipSeason?: boolean }]>
        ).map(([label, opts]) => (
          <button
            key={label}
            className={btn}
            onClick={run(`Seeded: ${label}`, async () => {
              const noon = noonToday(Date.now());
              setOffset(noon - Date.now());
              await seedTodayDemo(repos(), noon, opts.skipSeason ? { ...opts, exams: 3 } : opts);
              if (opts.skipSeason) {
                // drop the 3-day exam so only 9 d / 40 d remain
                const first = (await repos().exams.listAll())[0];
                if (first) await repos().exams.remove(first.id);
              }
            })}
          >
            {label}
          </button>
        ))}
      </Group>

      <Group title="Seed">
        <button className={btn} onClick={run("Demo base ready", () => ensureDemoBase(repos(), now()))}>Create demo semester + subjects</button>
        <button
          className={btn}
          onClick={run("Study demo ready", async () => {
            const pdf = makeSamplePdf({ title: "Unit 4 - Entropy", pages: 100, prose: true });
            const ids = await seedStudyDemo(repos(), now(), pdf);
            const info = await readPdf(new Blob([pdf as BlobPart], { type: "application/pdf" }));
            if (info.thumbnail) await repos().materials.setThumbnail(ids.materialId, info.thumbnail);
            void indexPdfText(ids.materialId); // for ⌘K, in the background
            router.push(studyHref(ids.subjectId, ids.materialId));
          })}
        >
          Study demo: 100-page PDF
        </button>
        <HoldToConfirm label="Hold to wipe all data" holdingLabel="Keep holding to wipe…" onConfirm={() => void run("Wiped", () => clearAll(repos()))()} />
      </Group>

      <Group title="Add a class that starts in…">
        {[9, 25, 90].map((m) => (
          <button key={m} className={btn} onClick={run(`Class in ${m} min`, () => addClassIn(repos(), now(), m))}>{m} min</button>
        ))}
      </Group>

      <Group title="Add a deadline due in…">
        {[25, 100, 600].map((m) => (
          <button key={m} className={btn} onClick={run(`Deadline in ${m} min`, () => addDeadlineIn(repos(), now(), m))}>{m} min</button>
        ))}
      </Group>

      <Group title="Add an exam starting in…">
        {[90, 180, 4320].map((m) => (
          <button key={m} className={btn} onClick={run(`Exam in ${m} min`, () => addExamIn(repos(), now(), m))}>{m >= 1440 ? `${m / 1440} days` : `${m} min`}</button>
        ))}
      </Group>

      <Group title="Custom alarm in…">
        <button className={btn} onClick={run("Alarm in 1 min", () => addAlarmIn(repos(), now(), 1))}>1 min</button>
        <button className={btn} onClick={run("Alarm in 5 min", () => addAlarmIn(repos(), now(), 5))}>5 min</button>
      </Group>

      <Group title={`App clock (offset ${Math.round(offset / 60000)} min)`}>
        {[1, 5, 10, 60].map((m) => (
          <button key={m} className={btn} onClick={() => setOffset(useClock.getState().offsetMs + m * 60_000)}>+{m >= 60 ? `${m / 60}h` : `${m}m`}</button>
        ))}
        <button className={btn} onClick={() => setOffset(0)}>Reset</button>
        <button className={btn} onClick={() => setFocus(!focusActive)}>Focus timer: {focusActive ? "on" : "off"}</button>
      </Group>

      {log && <p className="text-sm text-text-muted" data-testid="log">{log}</p>}

      <section className="flex flex-col gap-2 rounded-card border border-border bg-surface-1 p-4 text-sm" data-testid="debug">
        <h2 className="font-mono text-xs uppercase tracking-widest text-text-faint">Engine state</h2>
        <p>app clock: <span className="tabular">{formatClock(feed.now)}</span> · ready: {String(feed.ready)} · semester: {String(feed.hasSemester)}</p>
        <p>context events: <span className="tabular">{feed.evaluation.events.length}</span> · showing: <span className="tabular" data-testid="show-count">{feed.show.length}</span> · queued: <span className="tabular">{feed.queued.length}</span></p>
        <ul className="flex flex-col gap-1 text-text-muted">
          {feed.evaluation.targets.slice(0, 8).map((t) => (
            <li key={t.id} className="tabular">{formatClock(t.at)} · {t.kind} · {t.title} · in {formatUntil(t.at, feed.now)}</li>
          ))}
          {feed.evaluation.targets.length === 0 && <li>no upcoming targets</li>}
        </ul>
      </section>
    </div>
  );
}
