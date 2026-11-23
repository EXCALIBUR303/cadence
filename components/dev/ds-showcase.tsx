"use client";

import { useState } from "react";
import { Button, ButtonLink } from "@/components/ds/button";
import { Card } from "@/components/ds/card";
import { Chip } from "@/components/ds/chip";
import { EmptyState } from "@/components/ds/empty-state";
import { HoldToConfirm } from "@/components/ds/hold-to-confirm";
import { IconButton } from "@/components/ds/icon-button";
import { Kbd } from "@/components/ds/kbd";
import { ProgressRule } from "@/components/ds/progress-rule";
import { Section } from "@/components/ds/section";
import { Segmented } from "@/components/ds/segmented";
import { Skeleton } from "@/components/ds/skeleton";
import { Stat } from "@/components/ds/stat";
import { Surface } from "@/components/ds/surface";

const LEVELS = [
  { level: 0, name: "0 well", note: "sunken: chart plots, tab tracks" },
  { level: 2, name: "2 paper", note: "cards, the ledger" },
  { level: 3, name: "3 lifted", note: "hovered or dragged cards" },
  { level: 4, name: "4 floating", note: "popovers, menus, dialogs" },
] as const;

function Plus() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

/**
 * The V3 design system on one page (docs/v3/ARCHITECTURE.md §1, §4): every primitive in every
 * state. Toggle the theme and "Reduce motion" at the top of /dev/tokens to see both families.
 */
export function DsShowcase() {
  const [range, setRange] = useState<"Week" | "Month">("Week");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState(true);
  const [held, setHeld] = useState(0);
  return (
    <div data-testid="ds-showcase" className="flex flex-col gap-12 border-t border-border pt-12">
      <header>
        <p className="type-label">V3 · design system</p>
        <h2 className="type-display mt-2">The paper desk</h2>
        <p className="mt-3 max-w-2xl text-text-muted">Five levels of depth, one set of controls, and the states every control shares. Light falls from a window at the top left.</p>
      </header>

      <Section label="Surface levels">
        <div className="grid gap-4 rounded-panel bg-bg p-6 ring-1 ring-border sm:grid-cols-2 lg:grid-cols-4">
          {LEVELS.map((l) => (
            <Surface key={l.level} level={l.level} className="flex h-32 flex-col justify-end p-4" top={l.level === 4}>
              <span className="type-label">{l.name}</span>
              <span className="text-sm text-text-muted">{l.note}</span>
            </Surface>
          ))}
        </div>
        <p className="text-xs text-text-faint">Level 1 is the desk itself (this background). Level 4 is the whiter top sheet in light.</p>
      </Section>

      <Section label="Engraving and light">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ["stone", "var(--stone)"],
            ["stone-faint", "var(--stone-faint)"],
            ["sunlight", "var(--sunlight)"],
            ["surface-0", "var(--surface-0)"],
            ["surface-4", "var(--surface-4)"],
          ].map(([n, v]) => (
            <div key={n} className="flex flex-col gap-2">
              <div className="h-14 rounded-card border border-border" style={{ background: v }} />
              <span className="font-mono text-[10px] text-text-faint">{n}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 rounded-card bg-surface-0 p-5 shadow-elev-0">
          <p className="type-label">remaining is always hatched</p>
          <div className="h-6 w-full rounded-chip border border-border" style={{ background: "var(--hatch)" }} />
        </div>
      </Section>

      <Section label="Type roles">
        <Card className="flex flex-col gap-4 p-6">
          <p className="type-display-xl">Cadence</p>
          <p className="type-display">Good morning, Sid.</p>
          <p className="type-section">Exam readiness</p>
          <p className="type-label">Subjects · 8 of 10</p>
          <p className="type-figure text-6xl">03<span className="tabular ml-1 text-base text-text-muted">d</span> 05<span className="tabular ml-1 text-base text-text-muted">h</span></p>
          <p className="type-annotation text-text-muted">1240 · 24 h · 08–20</p>
        </Card>
      </Section>

      <Section label="Buttons">
        <div className="flex flex-col gap-4">
          {(["primary", "quiet", "ghost", "danger"] as const).map((v) => (
            <div key={v} className="flex flex-wrap items-center gap-3">
              <span className="w-16 font-mono text-xs text-text-faint">{v}</span>
              <Button variant={v} size="sm">Small 32</Button>
              <Button variant={v}>Default 40</Button>
              <Button variant={v} size="lg">Large 48</Button>
              <Button variant={v} icon={<Plus />}>With icon</Button>
              <Button variant={v} disabled>Disabled</Button>
              <Button variant={v} loading={busy} onClick={() => { setBusy(true); setTimeout(() => setBusy(false), 1800); }}>
                {busy ? "Saving" : "Save (loads)"}
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <span className="w-16 font-mono text-xs text-text-faint">link</span>
            <ButtonLink href="/today" variant="primary">Open Today</ButtonLink>
            <ButtonLink href="/subjects" variant="quiet">Subjects</ButtonLink>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="w-16 font-mono text-xs text-text-faint">icon</span>
            <IconButton label="Add"><Plus /></IconButton>
            <IconButton label="Pinned" selected={selected} onClick={() => setSelected((v) => !v)}><Plus /></IconButton>
            <IconButton label="Unavailable" disabled><Plus /></IconButton>
          </div>
        </div>
      </Section>

      <Section label="Cards, hover and context actions">
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="flex h-36 flex-col justify-end p-5">
            <span className="type-label">static</span>
            <span className="text-sm text-text-muted">Level 2. Does nothing on hover.</span>
          </Card>
          <Card interactive className="flex h-36 flex-col justify-end p-5">
            <span className="type-label">interactive</span>
            <span className="text-sm text-text-muted">Rises 2 px and casts level 3 on hover (pointer devices).</span>
          </Card>
          <Card
            interactive
            className="flex h-36 flex-col justify-end p-5"
            actions={<IconButton label="Add a deadline"><Plus /></IconButton>}
          >
            <span className="type-label">with actions</span>
            <span className="text-sm text-text-muted">The control appears on hover or focus, always on touch.</span>
          </Card>
        </div>
      </Section>

      <Section label="Progress and stats">
        <div className="grid gap-6 sm:grid-cols-2">
          <Card className="flex flex-col gap-4 p-5">
            <ProgressRule value={0.67} label="Thermodynamics revised" tint="var(--subject-1)" ticks={6} />
            <ProgressRule value={0.33} label="Engineering Maths revised" tint="var(--subject-3)" />
            <ProgressRule value={0} label="Nothing revised yet" thick />
            <ProgressRule value={1} label="All revised" tint="var(--subject-6)" ticks={4} />
          </Card>
          <Card className="grid grid-cols-3 gap-4 p-5">
            <Stat value={46} unit="%" label="Semester" detail="week 8 of 17" />
            <Stat value={3} label="Due this week" detail="1 overdue" tone="now" />
            <Stat value="12:14" label="Next class" detail="Signals · 204" tone="accent" />
          </Card>
        </div>
      </Section>

      <Section label="Controls and chips">
        <div className="flex flex-wrap items-center gap-4">
          <Segmented label="Range" options={["Week", "Month"] as const} value={range} onChange={setRange} />
          <Chip dot="var(--subject-1)">Thermodynamics</Chip>
          <Chip dot="var(--subject-3)" selected>Selected</Chip>
          <Chip as="button" selected={selected} onClick={() => setSelected((v) => !v)}>Toggle chip</Chip>
          <span className="flex items-center gap-1"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
          <HoldToConfirm label="Hold to delete" onConfirm={() => setHeld((n) => n + 1)} />
          <span aria-live="polite" className="text-xs text-text-faint">confirmed {held}×</span>
        </div>
      </Section>

      <Section label="Empty and loading">
        <div className="grid gap-4 sm:grid-cols-2">
          <EmptyState title="Nothing to read yet" action={<Button variant="primary" size="sm">Add PDFs</Button>}>
            Read a PDF in Study and your reading time appears here.
          </EmptyState>
          <Card className="flex flex-col gap-3 p-5">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </Card>
        </div>
      </Section>
    </div>
  );
}
