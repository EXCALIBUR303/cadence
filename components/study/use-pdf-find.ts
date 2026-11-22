"use client";

import { useEffect, useMemo, useState } from "react";
import type { PDFDocumentProxy } from "@/lib/study/pdf-document";
import {
  findInPage,
  foldQuery,
  indexOfMatch,
  orderMatches,
  pickStart,
  stepMatch,
  type MatchRef,
  type PageMatch,
  type PageText,
} from "@/lib/study/pdf-search";
import { pageTexts, scanPages } from "@/lib/study/pdf-text";

/** The search as the viewer is told it: what to look for, and the page it was opened on. */
export interface FindQuery {
  query: string;
  /** reading page when the search opened: the first match shown is the first one from here on */
  from: number;
  /** one opening of the bar: a match chosen in an earlier opening is forgotten */
  session: number;
  /** the bar has closed and the highlights are fading out */
  closing?: boolean;
}

export interface FindStatus {
  total: number;
  /** 1-based position of the current match; 0 when there is none (yet) */
  index: number;
  /** pages read so far */
  read: number;
  pageCount: number;
  done: boolean;
}

const NONE = new Map<number, PageMatch[]>();

/**
 * ⌘F's engine inside the viewer: reads the PDF's text while the search is open (from the cache
 * after the first time), matches the query on every page read so far, and keeps track of the
 * current match. The first match chosen is never replaced by one found later.
 */
export function usePdfFind(doc: PDFDocumentProxy | null, cacheKey: string, find: FindQuery | null) {
  const open = find !== null;
  const [texts, setTexts] = useState<ReadonlyMap<number, PageText>>(() => new Map(pageTexts(cacheKey)));
  const from = find?.from ?? 1;

  useEffect(() => {
    if (!open || !doc) return;
    const pages = pageTexts(cacheKey);
    return scanPages(doc, pages, from, () => setTexts(new Map(pages)));
    // the start page only matters when the search opens, not as the reader scrolls
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, doc, cacheKey]);

  const folded = foldQuery(find?.query ?? "");
  const byPage = useMemo(() => {
    if (!folded) return NONE;
    const m = new Map<number, PageMatch[]>();
    for (const pt of texts.values()) {
      const ms = findInPage(pt, folded);
      if (ms.length) m.set(pt.page, ms);
    }
    return m;
  }, [texts, folded]);
  const list = useMemo(() => orderMatches(byPage), [byPage]);

  // the match the reader moved to (Enter, the arrows); before that, the first one from `from` on
  const session = find?.session ?? 0;
  const [chosen, setChosen] = useState<{ ref: MatchRef | null; ring: number; query: string; session: number }>({
    ref: null,
    ring: 0,
    query: "",
    session: 0,
  });
  const pageCount = doc?.numPages ?? 0;
  const own = chosen.query === folded && chosen.session === session ? chosen : null;
  const auto = useMemo(() => {
    if (own?.ref || !folded) return null;
    const picked = pickStart(byPage, new Set(texts.keys()), pageCount, from);
    return picked === "pending" ? null : picked;
  }, [own?.ref, folded, byPage, texts, pageCount, from]);
  const active = open ? (own?.ref ?? auto) : null;

  const step = (dir: 1 | -1) => {
    if (list.length === 0) return;
    setChosen({ ref: stepMatch(list, active, dir), ring: (own?.ring ?? 0) + 1, query: folded, session });
  };

  const status: FindStatus = {
    total: list.length,
    index: indexOfMatch(list, active) + 1,
    read: texts.size,
    pageCount,
    done: pageCount > 0 && texts.size >= pageCount,
  };

  return {
    byPage: open ? byPage : NONE,
    active,
    /** bumps on every move, so the current match's ring settles in again even on the same match */
    ring: own?.ring ?? 0,
    status,
    step,
  };
}
