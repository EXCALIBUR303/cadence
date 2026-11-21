"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId } from "react";
import { Pulse } from "@/components/pulse/pulse";
import { ReminderProvider } from "@/components/pulse/reminder-provider";
import { usePrefs, type ThemeMode } from "@/lib/prefs";
import { formatClock } from "@/lib/schedule/format";
import { NAV, isActive, isChromeHidden, useShell, type QuickAddKind } from "@/lib/shell";
import { useTransition } from "@/lib/use-transition";
import { BackupDialog } from "./backup-dialog";
import { CommandPalette } from "./command-palette";
import { QuickAddHost } from "./quick-add-host";
import { Shortcuts } from "./shortcuts";
import { ThemeToggle } from "./theme-toggle";
import { StorageBadge } from "./storage-badge";
import { CheckIcon, NavScheduleIcon, NavSubjectsIcon, NavTodayIcon, PlusIcon, SearchIcon, StarIcon, UserIcon } from "./icons";

const NAV_ICON = { "/today": NavTodayIcon, "/subjects": NavSubjectsIcon, "/schedule": NavScheduleIcon } as const;

const menu =
  "z-50 min-w-48 rounded-card border border-border-strong bg-surface-3 p-1.5 shadow-elev-3";
const menuItem =
  "flex cursor-pointer select-none items-center justify-between gap-6 rounded-chip px-3 py-2 text-sm text-text-muted outline-none data-[disabled]:cursor-default data-[disabled]:opacity-50 data-[highlighted]:bg-surface-2 data-[highlighted]:text-text";

function NavLinks({ className = "", stacked = false }: { className?: string; stacked?: boolean }) {
  const pathname = usePathname();
  const spring = useTransition("snappy");
  const id = useId(); // desktop + mobile navs both mount; keep their indicators separate
  return (
    <nav aria-label="Main" className={`flex items-center gap-1 ${className}`}>
      {NAV.map((n) => {
        const active = isActive(pathname, n.href);
        const Icon = NAV_ICON[n.href];
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`relative flex items-center rounded-pill text-sm transition-colors ${
              stacked ? "flex-col gap-0.5 px-5 py-1 text-xs" : "gap-2 px-3.5 py-1.5"
            } ${active ? "text-text" : "text-text-muted hover:text-text"}`}
          >
            {active && (
              <motion.span
                layoutId={`nav-active-${id}`}
                className="absolute inset-0 -z-10 border border-border bg-surface-2"
                style={{ borderRadius: 999 }}
                transition={spring}
              />
            )}
            <Icon width={stacked ? 20 : 16} height={stacked ? 20 : 16} />
            <span className={stacked ? undefined : "sr-only lg:not-sr-only"}>{n.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function QuickAdd() {
  const items: Array<{ label: string; kind: QuickAddKind }> = [
    { label: "Deadline", kind: "deadline" },
    { label: "Exam", kind: "exam" },
    { label: "Upload PDFs", kind: "upload" },
    { label: "Subject", kind: "subject" },
  ];
  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        aria-label="Quick add"
        className="grid size-9 place-items-center rounded-pill border border-border bg-surface-1 text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
      >
        <PlusIcon />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={8} className={menu}>
          <Dropdown.Label className="px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-text-faint">
            Quick add
          </Dropdown.Label>
          {items.map((i) => (
            <Dropdown.Item key={i.kind} className={menuItem} onSelect={() => useShell.getState().setQuickAdd(i.kind)}>
              {i.label}
            </Dropdown.Item>
          ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

/**
 * Today's sun times (approximate until the student shares a location) and the location opt-in.
 * Location is asked for only when this item is chosen, once, and stored rounded to 1°.
 */
function SunSettings() {
  const { sky, location, setLocation, forgetLocation } = usePrefs();
  const ask = () =>
    navigator.geolocation?.getCurrentPosition(
      (p) => setLocation({ lat: p.coords.latitude, lon: p.coords.longitude }),
      () => {},
      { maximumAge: 24 * 3600_000, timeout: 15_000 },
    );
  return (
    <>
      {sky && (
        <p className="tabular px-3 pb-1 text-xs text-text-faint" data-testid="sun-times">
          Sunrise {formatClock(sky.times.rise)} · Sunset {formatClock(sky.times.set)}
          {sky.approx ? " · approximate" : ""}
        </p>
      )}
      {location ? (
        <Dropdown.Item className={menuItem} onSelect={forgetLocation}>
          Forget my location
        </Dropdown.Item>
      ) : (
        <Dropdown.Item className={menuItem} onSelect={ask}>
          Use my location for sunrise and sunset
        </Dropdown.Item>
      )}
    </>
  );
}

function Settings() {
  const { mode, setMode, reducedMotion, setReducedMotion } = usePrefs();
  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        aria-label="Settings"
        className="grid size-9 place-items-center rounded-pill border border-border bg-surface-1 text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
      >
        <UserIcon />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={8} className={menu}>
          <Dropdown.Label className="px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-text-faint">
            Appearance
          </Dropdown.Label>
          <Dropdown.RadioGroup value={mode} onValueChange={(v) => setMode(v as ThemeMode)}>
            {(["light", "dark", "auto"] as const).map((m) => (
              <Dropdown.RadioItem key={m} value={m} className={menuItem}>
                {m === "light" ? "Light" : m === "dark" ? "Dark" : "Auto (follows the sun)"}
                <Dropdown.ItemIndicator>
                  <CheckIcon width={14} height={14} />
                </Dropdown.ItemIndicator>
              </Dropdown.RadioItem>
            ))}
          </Dropdown.RadioGroup>
          {mode === "auto" && <SunSettings />}
          <Dropdown.CheckboxItem checked={reducedMotion} onCheckedChange={setReducedMotion} className={menuItem}>
            Reduce motion
            <Dropdown.ItemIndicator>
              <CheckIcon width={14} height={14} />
            </Dropdown.ItemIndicator>
          </Dropdown.CheckboxItem>
          <Dropdown.Separator className="my-1.5 h-px bg-border" />
          <Dropdown.Item className={menuItem} onSelect={() => useShell.getState().setBackupOpen(true)}>
            Back up & storage…
          </Dropdown.Item>
          <Dropdown.Item className={menuItem} onSelect={() => useShell.getState().setShortcutsOpen(true)}>
            Keyboard shortcuts
            <kbd className="tabular text-xs text-text-faint">?</kbd>
          </Dropdown.Item>
          {process.env.NODE_ENV !== "production" && (
            <>
              <Dropdown.Separator className="my-1.5 h-px bg-border" />
              <Dropdown.Item asChild className={menuItem}>
                <Link href="/dev/pulse">Dev: Pulse tools</Link>
              </Dropdown.Item>
            </>
          )}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

/**
 * Three destinations, a Pulse that's always present, ⌘K and Quick Add.
 * No sidebar tree (blueprint §A1). Below `md` the nav moves to a bottom bar.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const setPaletteOpen = useShell((s) => s.setPaletteOpen);
  const pathname = usePathname();
  const revealed = useShell((s) => s.chromeRevealed);
  const hidden = isChromeHidden(pathname, revealed);
  const drop = useTransition("gentle");
  // Header keeps its space while hidden, so the page below never shifts when it drops in.
  const chrome = {
    initial: false as const,
    animate: hidden ? { y: "-110%", opacity: 0 } : { y: "0%", opacity: 1 },
    transition: hidden ? { duration: 0.2 } : drop,
    inert: hidden,
    "aria-hidden": hidden || undefined,
  };
  return (
    <ReminderProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-pill focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:text-accent-fg"
      >
        Skip to content
      </a>
      <motion.header {...chrome} className="sticky top-0 z-30 border-b border-border bg-bg">
        <div className="mx-auto grid max-w-[1240px] grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 px-4 py-3 sm:grid-cols-[1fr_auto_1fr] sm:px-8">
          <div className="flex items-center gap-6">
            <Link href="/today" className="flex items-baseline gap-1.5 font-display text-[1.7rem] leading-none tracking-tight" style={{ fontWeight: 480 }}>
              Cadence
              <StarIcon width={11} height={11} className="relative -top-2 text-accent" />
            </Link>
            <NavLinks className="hidden md:flex" />
          </div>

          {/* Phones: Pulse gets its own row under the bar; ≥sm it sits centred between the two groups. */}
          <div className="col-span-2 row-start-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <Pulse />
          </div>

          <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 sm:col-start-3">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden h-9 items-center gap-2 whitespace-nowrap rounded-pill border border-border bg-surface-1 pl-3 pr-2 text-sm text-text-faint transition-colors hover:bg-surface-2 hover:text-text-muted lg:flex"
            >
              <SearchIcon width={15} height={15} />
              Search or jump
              <kbd className="tabular rounded-chip border border-border px-1.5 text-xs">⌘K</kbd>
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              className="grid size-9 place-items-center rounded-pill border border-border bg-surface-1 text-text-muted lg:hidden"
            >
              <SearchIcon />
            </button>
            <ThemeToggle />
            <QuickAdd />
            <Settings />
          </div>
        </div>
      </motion.header>

      <main id="main" className={`mx-auto w-full max-w-[1240px] flex-1 px-4 pt-8 sm:px-8 ${isActive(pathname, "/today") ? "pb-28 md:pb-14" : "pb-8"}`}>
        {children}
      </main>
      {!hidden && !isActive(pathname, "/today") && (
        <footer className="mx-auto flex w-full max-w-[1240px] justify-start px-4 pb-28 sm:px-8 md:pb-10">
          <StorageBadge />
        </footer>
      )}

      <motion.div
        {...chrome}
        animate={hidden ? { y: "110%", opacity: 0 } : { y: "0%", opacity: 1 }}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg px-4 py-2 md:hidden"
      >
        <NavLinks className="justify-around" stacked />
      </motion.div>

      <CommandPalette />
      <QuickAddHost />
      <BackupDialog />
      <Shortcuts />
    </ReminderProvider>
  );
}
