"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getRepositories } from "@/lib/repositories";
import { checkFile, hasPdfHeader, titleFromFilename } from "@/lib/materials/ingest";
import { indexPdfText } from "@/lib/materials/page-text";
import { PdfReadError, readPdf } from "@/lib/materials/pdf";

export interface PendingUpload {
  key: string;
  name: string;
}

const FRESH_MS = 5000;

/**
 * Upload PDFs into a subject: validate → read page count + page-1 thumbnail with pdf.js →
 * store file and thumbnail in IndexedDB. Files land in Unsorted. One at a time, so a big
 * batch never hogs memory; each shows a placeholder until it is ready.
 */
export function useUploads(subjectId: string) {
  const [pending, setPending] = useState<PendingUpload[]>([]);
  const [messages, setMessages] = useState<{ id: number; kind: "error" | "warning"; text: string }[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const timers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const seq = useRef(0);
  const busy = useRef(Promise.resolve());

  useEffect(() => {
    const live = timers.current;
    return () => live.forEach(clearTimeout);
  }, []);

  const say = useCallback((kind: "error" | "warning", text: string) => {
    setMessages((m) => [...m, { id: ++seq.current, kind, text }]);
  }, []);

  const processOne = useCallback(
    async (file: File): Promise<boolean> => {
      const verdict = checkFile(file);
      if (!verdict.ok) {
        say("error", verdict.reason);
        return false;
      }
      if (verdict.warning) say("warning", verdict.warning);

      const key = `${file.name}-${++seq.current}`;
      setPending((p) => [...p, { key, name: file.name }]);
      try {
        if (!hasPdfHeader(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))) {
          throw new PdfReadError("This file isn't a real PDF (wrong contents).");
        }
        const info = await readPdf(file);
        const repos = getRepositories();
        const material = await repos.materials.create(
          { subjectId, title: titleFromFilename(file.name), kind: "pdf", pageCount: info.pageCount, sizeBytes: file.size },
          file,
        );
        if (info.thumbnail) await repos.materials.setThumbnail(material.id, info.thumbnail);
        void indexPdfText(material.id); // its text, for ⌘K: in the background, the card is ready now
        setFresh((f) => new Set(f).add(material.id));
        const t = setTimeout(() => {
          timers.current.delete(t);
          setFresh((f) => {
            const n = new Set(f);
            n.delete(material.id);
            return n;
          });
        }, FRESH_MS);
        timers.current.add(t);
        return true;
      } catch (e) {
        say("error", `${file.name}: ${e instanceof PdfReadError ? e.message : "couldn't be added."}`);
        return false;
      } finally {
        setPending((p) => p.filter((x) => x.key !== key));
      }
    },
    [subjectId, say],
  );

  /** Queue files; resolves with how many were actually added once this batch is done. */
  const upload = useCallback(
    (files: File[]): Promise<number> => {
      let added = 0;
      busy.current = busy.current.then(async () => {
        for (const f of files) if (await processOne(f)) added++;
      });
      return busy.current.then(() => added);
    },
    [processOne],
  );

  const dismiss = useCallback((id: number) => setMessages((m) => m.filter((x) => x.id !== id)), []);

  return { pending, messages, fresh, upload, dismiss };
}
