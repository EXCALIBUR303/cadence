"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useId, type ReactNode } from "react";
import { UnseenBadge } from "@/components/pulse/bell";
import { useMe } from "@/lib/me";
import { isActive } from "@/lib/shell";
import { useStudyLink } from "@/lib/study/use-study-link";
import { useTransition } from "@/lib/use-transition";
import { cx } from "@/lib/cx";
import { NavAnalyticsIcon, NavCalendarIcon, NavPulseIcon, NavScheduleIcon, NavStudyIcon, NavSubjectsIcon, NavTodayIcon } from "./icons";
import { Wordmark } from "./wordmark";

type Item = { key: string; href: string; label: string; Icon: typeof NavTodayIcon; active: boolean; title?: string; badge?: boolean };

/** The unseen count: a small corner badge on the icon rail, inline at the end of the row at full width. */
function PulseBadge() {
  return (
    <span className="absolute right-1.5 top-1.5 xl:static xl:ml-auto">
      <UnseenBadge />
    </span>
  );
}

/** The sidebar's links; the active one carries the sliding pill. Calendar and Schedule share a route, told apart by `?view=month`. */
function SidebarNav({ search }: { search: string }) {
  const pathname = usePathname();
  const study = useStudyLink();
  const spring = useTransition("snappy");
  const id = useId();
  const q = new URLSearchParams(search);
  const onSchedule = isActive(pathname, "/schedule");
  const monthView = (q.get("tab") ?? "calendar") === "calendar" && q.get("view") === "month";
  const items: Item[] = [
    { key: "today", href: "/today", label: "Today", Icon: NavTodayIcon, active: isActive(pathname, "/today") },
    { key: "subjects", href: "/subjects", label: "Subjects", Icon: NavSubjectsIcon, active: isActive(pathname, "/subjects") },
    {
      key: "study",
      href: study.href,
      label: "Study",
      Icon: NavStudyIcon,
      active: false,
      title: study.resumable ? `Continue ${study.title}` : "Open a PDF to start studying",
    },
    { key: "schedule", href: "/schedule", label: "Schedule", Icon: NavScheduleIcon, active: onSchedule && !monthView },
    { key: "calendar", href: "/schedule?tab=calendar&view=month", label: "Calendar", Icon: NavCalendarIcon, active: onSchedule && monthView },
    { key: "analytics", href: "/progress", label: "Analytics", Icon: NavAnalyticsIcon, active: isActive(pathname, "/progress") },
    { key: "pulse", href: "/pulse", label: "Pulse", Icon: NavPulseIcon, active: isActive(pathname, "/pulse"), badge: true },
  ];

  return (
    <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
      {items.map((n) => (
        <Link
          key={n.key}
          href={n.href}
          title={n.title ?? n.label}
          aria-current={n.active ? "page" : undefined}
          className={cx(
            "relative flex h-11 items-center justify-center gap-3 rounded-card text-sm transition-colors xl:justify-start xl:px-3",
            n.active ? "text-text" : "text-text-muted hover:bg-surface-1 hover:text-text",
          )}
        >
          {n.active && (
            <motion.span
              layoutId={`side-active-${id}`}
              className="absolute inset-0 -z-10 rounded-card border border-border bg-surface-2"
              transition={spring}
            />
          )}
          <n.Icon width={20} height={20} />
          <span className="sr-only xl:not-sr-only">{n.label}</span>
          {n.badge && <PulseBadge />}
        </Link>
      ))}
    </nav>
  );
}

function SidebarNavWithParams() {
  return <SidebarNav search={useSearchParams().toString()} />;
}

/**
 * The desktop and tablet navigation (docs/v3/ARCHITECTURE.md §6.1, A1). Always dark: the
 * `data-theme="dark"` subtree resolves the Lamplight tokens inside it, in either theme. 232 px
 * with labels from `xl` (1280), a 72 px icon rail from `md` (768); phones have the dock instead.
 * Every item has a page (A8); Pulse carries the inbox's unseen count; Calendar is Schedule's Month view.
 *
 * `hidden` (onboarding before its reveal, Study) slides it out and takes it out of the tab order,
 * but its space stays reserved so the page never shifts when it comes in.
 */
export function Sidebar({ hidden, settings }: { hidden: boolean; settings: ReactNode }) {
  const me = useMe();
  const drop = useTransition("gentle");

  return (
    // the column keeps its width while hidden; the panel inside slides
    <div className="shell-sidebar relative z-30 hidden shrink-0 md:block md:w-[72px] xl:w-[232px]">
      <motion.aside
        data-theme="dark"
        initial={false}
        animate={hidden ? { x: "-100%", opacity: 0 } : { x: "0%", opacity: 1 }}
        transition={hidden ? { duration: 0.2 } : drop}
        inert={hidden}
        aria-hidden={hidden || undefined}
        className="sticky top-0 flex h-dvh flex-col border-r border-border bg-bg px-3 py-6 text-text xl:px-4"
      >
        <div className="flex h-10 items-center justify-center px-1 xl:justify-start xl:px-3">
          <Wordmark className="text-[1.5rem] xl:hidden" short />
          <Wordmark className="hidden text-[1.7rem] xl:inline" />
        </div>

        <Suspense fallback={<SidebarNav search="" />}>
          <SidebarNavWithParams />
        </Suspense>

        <div className="mt-auto flex flex-col items-center gap-3 xl:flex-row xl:px-1">
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-pill border border-border-strong bg-surface-2 font-display text-base">
            {me?.name?.[0]?.toUpperCase() ?? "·"}
          </span>
          <div className="hidden min-w-0 flex-1 xl:block">
            <p className="truncate text-sm text-text">{me?.name ?? "Your semester"}</p>
            {me && <p className="type-label truncate">Semester {me.semester}</p>}
          </div>
          {settings}
        </div>
      </motion.aside>
    </div>
  );
}
