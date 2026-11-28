"use client";

import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
import { Bell, UnseenBadge } from "@/components/pulse/bell";
import { Pulse } from "@/components/pulse/pulse";
import { ReminderProvider } from "@/components/pulse/reminder-provider";
import { useMe } from "@/lib/me";
import { usePrefs, type ThemeMode } from "@/lib/prefs";
import { formatClock } from "@/lib/schedule/format";
import { NAV, isActive, isChromeHidden, useShell, type QuickAddKind } from "@/lib/shell";
import { useTransition } from "@/lib/use-transition";
import { PeriodStepper } from "@/components/schedule/period-stepper";
import { DateStepper } from "@/components/today/date-stepper";
import { FocusTicker } from "./focus-ticker";
import { BackupDialog } from "./backup-dialog";
import { CommandPalette } from "./command-palette";
import { QuickAddHost } from "./quick-add-host";
import { Shortcuts } from "./shortcuts";
import { ThemeToggle } from "./theme-toggle";
import { StorageBadge } from "./storage-badge";
import { CheckIcon, GearIcon, MoreIcon, NavAnalyticsIcon, NavCalendarIcon, NavPulseIcon, NavScheduleIcon, NavStudyIcon, NavSubjectsIcon, NavTodayIcon, PlusIcon, SearchIcon } from "./icons";
import { Sidebar } from "./sidebar";
import { Wordmark } from "./wordmark";
import { useStudyLink } from "@/lib/study/use-study-link";

const NAV_ICON = { "/today": NavTodayIcon, "/subjects": NavSubjectsIcon, "/schedule": NavScheduleIcon, "/progress": NavAnalyticsIcon } as const;

const menu =
  "surface-pop z-50 min-w-48 rounded-card border border-border-strong surface-l4 p-1.5";
const menuItem =
  "flex cursor-pointer select-none items-center justify-between gap-6 rounded-chip px-3 py-2 text-sm text-text-muted outline-none data-[disabled]:cursor-default data-[disabled]:opacity-50 data-[highlighted]:bg-surface-2 data-[highlighted]:text-text";

/** The phone's bottom bar: four destinations and More (the sidebar's job on wider screens). */
function Dock() {
  const pathname = usePathname();
  const spring = useTransition("snappy");
  const id = useId();
  return (
    <nav aria-label="Main" className="flex items-center justify-around gap-1">
      {NAV.map((n) => {
        const active = isActive(pathname, n.href);
        const Icon = NAV_ICON[n.href];
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-11 flex-col items-center gap-0.5 rounded-pill px-3.5 py-1 text-xs transition-colors ${active ? "text-text" : "text-text-muted hover:text-text"}`}
          >
            {active && (
              <motion.span
                layoutId={`nav-active-${id}`}
                className="absolute inset-0 -z-10 border border-border bg-surface-2"
                style={{ borderRadius: 999 }}
                transition={spring}
              />
            )}
            <Icon width={20} height={20} />
            <span>{n.label}</span>
          </Link>
        );
      })}
      <Settings more />
    </nav>
  );
}

function QuickAdd() {
  const items: Array<{ label: string; kind: QuickAddKind }> = [
    { label: "Deadline", kind: "deadline" },
    { label: "Exam", kind: "exam" },
    { label: "Extra class", kind: "extra" },
    { label: "Import PDFs", kind: "upload" },
    { label: "Subject", kind: "subject" },
  ];
  const open = useShell((s) => s.quickAddMenuOpen);
  const setOpen = useShell((s) => s.setQuickAddMenuOpen);
  return (
    <Dropdown.Root open={open} onOpenChange={setOpen}>
      <Dropdown.Trigger
        aria-label="Quick add"
        className="hit relative grid size-9 shrink-0 place-items-center rounded-pill border border-border bg-surface-1 text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
      >
        <PlusIcon />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content align="end" sideOffset={8} className={menu}>
          <Dropdown.Label className="px-3 py-1.5 type-label">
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

/**
 * Settings: the gear in the sidebar's profile block (md and up), or on phones "More", the last
 * item of the bottom bar: the same menu with Study and search on top, because the phone has no
 * sidebar and no room in the top bar for them.
 */
function Settings({ more = false }: { more?: boolean }) {
  const { mode, setMode, reducedMotion, setReducedMotion } = usePrefs();
  const study = useStudyLink();
  const me = useMe();
  return (
    <Dropdown.Root>
      <Dropdown.Trigger
        aria-label={more ? "More" : "Settings"}
        className={
          more
            ? "relative flex min-h-11 flex-col items-center gap-0.5 rounded-pill px-5 py-1 text-xs text-text-muted transition-colors hover:text-text"
            : "hit relative grid size-9 shrink-0 place-items-center rounded-pill border border-border bg-surface-1 text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
        }
      >
        {more ? (
          <>
            <MoreIcon width={20} height={20} />
            <span>More</span>
          </>
        ) : (
          <GearIcon />
        )}
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          align={more ? "end" : "start"}
          side={more ? "top" : "right"}
          sideOffset={8}
          collisionPadding={12}
          className={menu}
        >
          {me && (
            <Dropdown.Label data-profile-head className="flex items-center gap-3 px-3 py-2">
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-pill border border-border-strong bg-surface-2 font-display text-base text-text">
                {me.name?.[0]?.toUpperCase() ?? "·"}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm text-text">{me.name || "Your semester"}</span>
                <span className="type-label block">Semester {me.semester}</span>
              </span>
            </Dropdown.Label>
          )}
          {me && <Dropdown.Separator className="my-1.5 h-px bg-border" />}
          {more && (
            <>
              <Dropdown.Item asChild className={menuItem}>
                <Link href={study.href}>
                  <span className="flex items-center gap-2.5">
                    <NavStudyIcon width={15} height={15} />
                    {study.resumable ? "Study" : "Study: open a PDF"}
                  </span>
                </Link>
              </Dropdown.Item>
              <Dropdown.Item asChild className={menuItem}>
                <Link href="/schedule?tab=calendar&view=month">
                  <span className="flex items-center gap-2.5">
                    <NavCalendarIcon width={15} height={15} />
                    Calendar
                  </span>
                </Link>
              </Dropdown.Item>
              <Dropdown.Item asChild className={menuItem}>
                <Link href="/pulse">
                  <span className="flex items-center gap-2.5">
                    <NavPulseIcon width={15} height={15} />
                    Pulse
                  </span>
                  <UnseenBadge />
                </Link>
              </Dropdown.Item>
              <Dropdown.Item className={menuItem} onSelect={() => useShell.getState().setPaletteOpen(true)}>
                <span className="flex items-center gap-2.5">
                  <SearchIcon width={15} height={15} />
                  Search or jump
                </span>
              </Dropdown.Item>
              <Dropdown.Separator className="my-1.5 h-px bg-border" />
            </>
          )}
          <Dropdown.Label className="px-3 py-1.5 type-label">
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
          <Dropdown.Item asChild className={menuItem}>
            <Link href="/welcome">About Cadence</Link>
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

/** True once the page has scrolled, so the sticky top bar can step up to level 3. */
function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return scrolled;
}

/**
 * The shell (docs/v3/ARCHITECTURE.md §6.1): a dark sidebar on tablets and desktops, a top bar with
 * the live Pulse, search, theme and Quick add, and below `md` a bottom bar. The top bar's wordmark
 * is only for phones; wider screens have it in the sidebar.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const setPaletteOpen = useShell((s) => s.setPaletteOpen);
  const pathname = usePathname();
  const revealed = useShell((s) => s.chromeRevealed);
  const hidden = isChromeHidden(pathname, revealed);
  const drop = useTransition("gentle");
  const scrolled = useScrolled();
  // The top bar keeps its space while hidden, so the page below never shifts when it drops in.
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
      <div className="flex min-h-dvh flex-1">
        <Sidebar
          hidden={hidden}
          settings={<Settings />}
        />
        <div className="flex min-w-0 flex-1 flex-col">
          {/* shell-header / shell-dock / shell-sidebar: named in globals.css so page transitions slide under them */}
          <motion.header {...chrome} data-scrolled={scrolled ? "" : undefined} className="shell-header sticky top-0 z-30 border-b border-border bg-bg">
            {/* One row at every width. Phones: wordmark · Pulse (fills the middle) · +. */}
            <div className="mx-auto grid max-w-[1240px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 sm:px-8 md:grid-cols-[1fr_auto_1fr] md:gap-x-4">
              <div className="flex items-center gap-6">
                <Wordmark className="text-[1.3rem] min-[380px]:text-[1.45rem] md:hidden" />
                {/* Today's day stepper lives here from tablet up; on a phone it sits in the masthead (one row, ≤ 64 px) */}
                {isActive(pathname, "/today") && (
                  <Suspense fallback={null}>
                    <DateStepper className="hidden md:flex" />
                  </Suspense>
                )}
                {/* Schedule's stepper moves the visible week or month; it shows with the Calendar tab only */}
                {isActive(pathname, "/schedule") && (
                  <Suspense fallback={null}>
                    <PeriodStepper className="hidden md:flex" />
                  </Suspense>
                )}
              </div>

              <div className="min-w-0">
                <Pulse />
              </div>

              <div className="flex items-center justify-end gap-2">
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
                  className="hit relative hidden size-9 place-items-center rounded-pill border border-border bg-surface-1 text-text-muted md:grid lg:hidden"
                >
                  <SearchIcon />
                </button>
                <div className="hidden md:contents">
                  <ThemeToggle />
                </div>
                <Bell />
                <QuickAdd />
              </div>
            </div>
          </motion.header>

          {/* Full width and clipped sideways, so decoration that reaches past the column (the rings
              behind Today's dial) is cut at the window edge, never adds sideways scroll. */}
          <main id="main" className="w-full flex-1 overflow-x-clip">
            <div className={`mx-auto w-full max-w-[1240px] px-4 pt-8 sm:px-8 ${isActive(pathname, "/today") ? "pb-28 md:pb-14" : "pb-8"}`}>{children}</div>
          </main>
          {!hidden && !isActive(pathname, "/today") && (
            <footer className="mx-auto flex w-full max-w-[1240px] justify-start px-4 pb-28 sm:px-8 md:pb-10">
              <StorageBadge />
            </footer>
          )}
        </div>
      </div>

      <motion.div
        {...chrome}
        animate={hidden ? { y: "110%", opacity: 0 } : { y: "0%", opacity: 1 }}
        className="shell-dock fixed inset-x-0 bottom-0 z-30 border-t border-border bg-bg px-4 py-2 md:hidden"
      >
        <Dock />
      </motion.div>

      <FocusTicker />
      <CommandPalette />
      <QuickAddHost />
      <BackupDialog />
      <Shortcuts />
    </ReminderProvider>
  );
}
