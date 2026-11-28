"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Field, SubjectSelect, ghostBtn, inputCls, primaryBtn } from "@/components/schedule/form-ui";
import type { ID, MaterialGroup, Subject } from "@/lib/db/types";
import { checkFile, hasPdfHeader, titleFromFilename } from "@/lib/materials/ingest";
import { NEW_UNIT, UNSORTED, groupValue, planImport, summary, type StagedFile, type UnitValue } from "@/lib/materials/import-plan";
import { indexPdfText } from "@/lib/materials/page-text";
import { PdfReadError, readPdf } from "@/lib/materials/pdf";
import { getRepositories } from "@/lib/repositories";
import { subjectHref } from "@/lib/routes";
import { useSurface } from "@/lib/surfaces";
import { useFocusReturn } from "@/lib/use-focus-return";
import { useMotionAllowed } from "@/lib/use-motion-allowed";

/**
 * Import from laptop (docs/v3/IMPORT-FLOW.md): choose files → subject and unit → details → import.
 * Files are read as soon as they are chosen (page count, page-1 thumbnail) but nothing is written
 * until Import; Cancel leaves the database exactly as it was.
 */
type Step = 1 | 2 | 3 | "saving" | "done";

interface Loaded {
  file: File;
  thumb: Blob | null;
}

const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const STEP_TITLE: Record<1 | 2 | 3, string> = { 1: "Choose files", 2: "Subject and unit", 3: "Details" };

export function ImportDialog({
  subjects,
  groupsBySubject,
  defaultSubjectId,
  onClose,
}: {
  subjects: Subject[];
  groupsBySubject: Record<ID, MaterialGroup[]>;
  defaultSubjectId?: string;
  onClose: () => void;
}) {
  const uid = useId();
  const router = useRouter();
  const surface = useSurface("adaptive");
  const focusReturn = useFocusReturn();
  const motionOk = useMotionAllowed();

  const [step, setStep] = useState<Step>(1);
  const [files, setFiles] = useState<StagedFile[]>([]);
  const loaded = useRef(new Map<string, Loaded>());
  // thumbnail object URLs, by file key (state: they are drawn)
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const urls = useRef(new Set<string>());
  const queue = useRef(Promise.resolve());
  const seq = useRef(0);
  const alive = useRef(true);

  const [subjectId, setSubjectId] = useState(() => (defaultSubjectId && subjects.some((s) => s.id === defaultSubjectId) ? defaultSubjectId : subjects[0]?.id ?? ""));
  const groups = useMemo(() => groupsBySubject[subjectId] ?? [], [groupsBySubject, subjectId]);
  const [batchUnit, setBatchUnit] = useState<UnitValue>(UNSORTED);
  const [newUnitName, setNewUnitName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(0);
  const [result, setResult] = useState<{ text: string; failures: string[] } | null>(null);
  const [dragging, setDragging] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // object URLs for thumbnails die with the dialog
  useEffect(() => {
    const live = urls.current;
    alive.current = true;
    return () => {
      alive.current = false;
      live.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // each step change (not the opening, where the dialog focuses Choose PDFs) puts focus on the
  // step's heading, so a screen reader hears where it is
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const patch = useCallback((key: string, p: Partial<StagedFile>) => setFiles((fs) => fs.map((f) => (f.key === key ? { ...f, ...p } : f))), []);

  const readOne = useCallback(
    async (key: string, file: File) => {
      try {
        if (!hasPdfHeader(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))) throw new PdfReadError("This file isn't a real PDF (wrong contents).");
        const info = await readPdf(file);
        if (!alive.current) return;
        loaded.current.set(key, { file, thumb: info.thumbnail });
        if (info.thumbnail) {
          const url = URL.createObjectURL(info.thumbnail);
          urls.current.add(url);
          setThumbUrls((t) => ({ ...t, [key]: url }));
        }
        patch(key, { status: "ready", pageCount: info.pageCount });
      } catch (e) {
        if (!alive.current) return;
        patch(key, { status: "rejected", reason: e instanceof PdfReadError ? e.message : "It couldn't be read." });
      }
    },
    [patch],
  );

  const add = useCallback(
    (list: File[]) => {
      if (list.length === 0) return;
      setError(null);
      const staged: StagedFile[] = list.map((file) => {
        const key = `f${++seq.current}`;
        const verdict = checkFile(file);
        return {
          key,
          name: file.name,
          sizeBytes: file.size,
          status: verdict.ok ? "reading" : "rejected",
          reason: verdict.ok ? undefined : verdict.reason.replace(`${file.name}: `, ""),
          warning: verdict.ok ? verdict.warning?.replace(`${file.name} is `, "") : undefined,
          title: titleFromFilename(file.name),
          unit: null,
        };
      });
      setFiles((fs) => [...fs, ...staged]);
      // one at a time, so a big batch never holds every PDF in pdf.js at once
      staged.forEach((s, i) => {
        if (s.status === "reading") queue.current = queue.current.then(() => readOne(s.key, list[i]));
      });
    },
    [readOne],
  );

  const remove = (key: string) => {
    const url = thumbUrls[key];
    if (url) {
      URL.revokeObjectURL(url);
      urls.current.delete(url);
    }
    loaded.current.delete(key);
    setFiles((fs) => fs.filter((f) => f.key !== key));
  };

  const ready = files.filter((f) => f.status === "ready");
  const reading = files.some((f) => f.status === "reading");
  const subject = subjects.find((s) => s.id === subjectId);
  const unitLabel = (u: UnitValue): string =>
    u === UNSORTED ? "Unsorted" : u === NEW_UNIT ? newUnitName.trim() || "New unit" : (groups.find((g) => groupValue(g.id) === u)?.name ?? "Unsorted");

  const changeSubject = (id: string) => {
    setSubjectId(id);
    setBatchUnit(UNSORTED); // units belong to a subject
    setFiles((fs) => fs.map((f) => ({ ...f, unit: null })));
  };

  const next = () => {
    setError(null);
    if (step === 1) {
      if (reading) return setError("Wait until every file has been read.");
      if (ready.length === 0) return setError("Choose at least one PDF.");
      return setStep(2);
    }
    if (step === 2) {
      if (!subject) return setError("Choose a subject.");
      if (batchUnit === NEW_UNIT && !newUnitName.trim()) return setError("Name the new unit.");
      return setStep(3);
    }
    if (step === 3) void save();
  };

  const back = () => {
    setError(null);
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
  };

  const save = async () => {
    const plan = planImport(files, batchUnit, newUnitName, groups);
    if (!plan.ok) return setError(plan.error);
    setStep("saving");
    setSaved(0);
    const repos = getRepositories();
    let newGroupId: ID | null = null;
    const failures: string[] = [];
    const names: string[] = [];
    let added = 0;
    if (plan.newUnitName) newGroupId = (await repos.materialGroups.create({ subjectId, name: plan.newUnitName })).id;
    for (const item of plan.items) {
      const staged = files.find((f) => f.key === item.key)!;
      const l = loaded.current.get(item.key);
      try {
        if (!l) throw new Error("missing");
        const groupId = item.target.kind === "group" ? item.target.id : item.target.kind === "new" ? (newGroupId ?? undefined) : undefined;
        const material = await repos.materials.create({ subjectId, groupId, title: item.title, kind: "pdf", pageCount: staged.pageCount ?? 1, sizeBytes: staged.sizeBytes }, l.file);
        if (l.thumb) await repos.materials.setThumbnail(material.id, l.thumb);
        void indexPdfText(material.id); // its text, for ⌘K, in the background
        added++;
        names.push(item.target.kind === "unsorted" ? "Unsorted" : item.target.kind === "new" ? plan.newUnitName! : (groups.find((g) => g.id === (item.target as { id: ID }).id)?.name ?? "Unsorted"));
      } catch {
        failures.push(staged.name);
      }
      if (alive.current) setSaved((n) => n + 1);
    }
    if (!alive.current) return;
    setResult({ text: added > 0 ? summary(added, subject?.name ?? "the subject", names) : "Nothing was added.", failures });
    setStep("done");
  };

  const openSubject = () => {
    onClose();
    router.push(subjectHref(subjectId));
  };

  const stepNo = typeof step === "number" ? step : 3;
  const title = step === "saving" ? "Importing…" : step === "done" ? "Imported" : `Step ${step} of 3: ${STEP_TITLE[step]}`;
  const primary =
    step === 1 ? "Next" : step === 2 ? "Next" : step === 3 ? (ready.length === 1 ? "Import 1 PDF" : `Import ${ready.length} PDFs`) : step === "done" ? "Open subject" : "Importing…";

  const stopDrag = (e: React.DragEvent) => {
    // the subject page listens for drops on the whole window; a drop here belongs to the dialog only
    e.stopPropagation();
    if (e.type !== "drop") e.preventDefault();
  };

  return (
    <Dialog.Root
      open
      onOpenChange={(o) => {
        if (!o && step !== "saving") onClose();
      }}
    >
      <AnimatePresence>
        <Dialog.Portal forceMount>
          <Dialog.Overlay asChild forceMount>
            <motion.div className="fixed inset-0 z-50 grid place-items-end bg-black/55 backdrop-blur-sm sm:place-items-center sm:p-4" {...surface.scrim}>
              <Dialog.Content asChild forceMount aria-describedby={`${uid}-desc`} {...focusReturn}>
                <motion.form
                  data-testid="import-dialog"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (step === "done") openSubject();
                    else next();
                  }}
                  onDragEnter={stopDrag}
                  onDragOver={stopDrag}
                  onDragLeave={stopDrag}
                  onDrop={stopDrag}
                  className="flex max-h-[92dvh] w-full max-w-2xl flex-col gap-5 overflow-y-auto surface-l4 rounded-t-panel border border-border-strong p-6 sm:rounded-panel"
                  data-top=""
                  {...surface.panel}
                >
                  <div className="flex flex-col gap-2">
                    <Dialog.Title className="type-section">Import PDFs</Dialog.Title>
                    <Dialog.Description id={`${uid}-desc`} className="text-sm text-text-muted">
                      From this computer into a subject and unit. The files stay on this device.
                    </Dialog.Description>
                    <ol className="mt-1 flex gap-1.5" aria-hidden>
                      {[1, 2, 3].map((n) => (
                        <li key={n} className={`h-1 flex-1 rounded-pill ${n <= stepNo ? "bg-accent" : "bg-surface-2"}`} />
                      ))}
                    </ol>
                    <h3 ref={heading} tabIndex={-1} className="type-label outline-none" data-testid="import-step">
                      {title}
                    </h3>
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={String(step)}
                      initial={motionOk ? { opacity: 0 } : false}
                      animate={{ opacity: 1 }}
                      exit={motionOk ? { opacity: 0, transition: { duration: 0.08 } } : { opacity: 1 }}
                      transition={{ duration: 0.12, ease: "linear" }}
                      className="flex flex-col gap-4"
                    >
                      {step === 1 && (
                        <>
                          <div
                            onDragEnter={(e) => {
                              stopDrag(e);
                              setDragging(true);
                            }}
                            onDragOver={stopDrag}
                            onDragLeave={(e) => {
                              stopDrag(e);
                              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setDragging(false);
                              add([...e.dataTransfer.files]);
                            }}
                            className={`flex flex-col items-center gap-3 rounded-card border border-dashed px-4 py-8 text-center transition-colors ${dragging ? "border-accent bg-surface-2" : "border-border-strong"}`}
                          >
                            <button type="button" className={primaryBtn} onClick={() => fileInput.current?.click()}>
                              Choose PDFs
                            </button>
                            <input
                              ref={fileInput}
                              id={`${uid}-files`}
                              type="file"
                              accept="application/pdf,.pdf"
                              multiple
                              className="sr-only"
                              aria-label="Choose PDF files from this computer"
                              onChange={(e) => {
                                add([...(e.target.files ?? [])]);
                                e.target.value = "";
                              }}
                            />
                            <p className="text-sm text-text-muted">or drop them here. PDFs only; up to 50 MB each is comfortable.</p>
                          </div>
                          <FileList files={files} thumbs={thumbUrls} onRemove={remove} />
                        </>
                      )}

                      {step === 2 && (
                        <>
                          <Field label="Subject" htmlFor={`${uid}-subject`}>
                            <SubjectSelect id={`${uid}-subject`} value={subjectId} onChange={changeSubject} subjects={subjects} />
                          </Field>
                          <Field label="Unit" htmlFor={`${uid}-unit`} hint={groups.length === 0 ? "This subject has no units yet: keep them in Unsorted or start one." : undefined}>
                            <UnitSelect id={`${uid}-unit`} value={batchUnit} onChange={setBatchUnit} groups={groups} />
                          </Field>
                          {batchUnit === NEW_UNIT && (
                            <Field label="New unit name" htmlFor={`${uid}-newunit`} hint={groups.some((g) => g.name.trim().toLowerCase() === newUnitName.trim().toLowerCase()) ? "A unit with this name exists; the PDFs will go into it." : "It is created when you import."}>
                              <input id={`${uid}-newunit`} autoFocus className={inputCls} value={newUnitName} maxLength={60} placeholder="Unit 3 — Entropy" onChange={(e) => { setNewUnitName(e.target.value); setError(null); }} />
                            </Field>
                          )}
                        </>
                      )}

                      {step === 3 && (
                        <ul className="flex flex-col gap-3" aria-label="PDFs to import">
                          {ready.map((f) => (
                            <li key={f.key} className="flex gap-3 rounded-card border border-border p-3" data-testid="import-row">
                              <Thumb src={thumbUrls[f.key] ?? null} />
                              <div className="flex min-w-0 flex-1 flex-col gap-2">
                                <label className="sr-only" htmlFor={`${uid}-t-${f.key}`}>
                                  Title for {f.name}
                                </label>
                                <input id={`${uid}-t-${f.key}`} className={inputCls} value={f.title} maxLength={120} onChange={(e) => patch(f.key, { title: e.target.value })} />
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-text-faint tabular">
                                  <span>
                                    {f.pageCount} {f.pageCount === 1 ? "page" : "pages"} · {kb(f.sizeBytes)}
                                  </span>
                                  <label className="sr-only" htmlFor={`${uid}-u-${f.key}`}>
                                    Unit for {f.name}
                                  </label>
                                  <select
                                    id={`${uid}-u-${f.key}`}
                                    className={`${inputCls} h-8 w-auto min-w-0 max-w-full text-xs`}
                                    value={f.unit ?? ""}
                                    onChange={(e) => patch(f.key, { unit: (e.target.value || null) as UnitValue | null })}
                                  >
                                    <option value="">As chosen: {unitLabel(batchUnit)}</option>
                                    <option value={UNSORTED}>Unsorted</option>
                                    {groups.map((g) => (
                                      <option key={g.id} value={groupValue(g.id)}>
                                        {g.name}
                                      </option>
                                    ))}
                                    {batchUnit === NEW_UNIT && newUnitName.trim() && <option value={NEW_UNIT}>{newUnitName.trim()} (new)</option>}
                                  </select>
                                  <button type="button" onClick={() => remove(f.key)} className="ml-auto text-text-faint underline-offset-2 hover:text-text hover:underline pointer-coarse:min-h-11">
                                    Remove<span className="sr-only"> {f.name}</span>
                                  </button>
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}

                      {step === "saving" && (
                        <p role="status" className="text-sm text-text-muted tabular">
                          Saving {Math.min(saved + 1, ready.length)} of {ready.length}…
                        </p>
                      )}

                      {step === "done" && result && (
                        <div className="flex flex-col gap-2">
                          <p role="status" className="text-sm">
                            {result.text}
                          </p>
                          {result.failures.length > 0 && (
                            <p role="alert" className="text-sm text-urgency-now">
                              Couldn’t save: {result.failures.join(", ")}.
                            </p>
                          )}
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  {error && (
                    <p role="alert" className="rounded-chip border border-urgency-now/40 px-3 py-2 text-sm text-urgency-now">
                      {error}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button type="submit" disabled={step === "saving" || (step === 1 && (reading || ready.length === 0)) || (step === 3 && ready.length === 0)} className={primaryBtn}>
                      {step === 1 && reading ? "Reading…" : primary}
                    </button>
                    {(step === 2 || step === 3) && (
                      <button type="button" onClick={back} className={ghostBtn}>
                        Back
                      </button>
                    )}
                    {step !== "saving" && (
                      <Dialog.Close asChild>
                        <button type="button" className={`${ghostBtn} ${step === 2 || step === 3 ? "ml-auto" : ""}`}>
                          {step === "done" ? "Close" : "Cancel"}
                        </button>
                      </Dialog.Close>
                    )}
                  </div>
                </motion.form>
              </Dialog.Content>
            </motion.div>
          </Dialog.Overlay>
        </Dialog.Portal>
      </AnimatePresence>
    </Dialog.Root>
  );
}

function UnitSelect({ id, value, onChange, groups }: { id: string; value: UnitValue; onChange: (v: UnitValue) => void; groups: MaterialGroup[] }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value as UnitValue)} className={inputCls}>
      <option value={UNSORTED}>Unsorted</option>
      {groups.map((g) => (
        <option key={g.id} value={groupValue(g.id)}>
          {g.name}
        </option>
      ))}
      <option value={NEW_UNIT}>New unit…</option>
    </select>
  );
}

function Thumb({ src }: { src: string | null }) {
  return (
    <div className="surface-l0 h-[72px] w-[54px] shrink-0 overflow-hidden rounded-chip border border-border">
      {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
      {src ? <img src={src} alt="" className="h-full w-full object-cover object-top" /> : null}
    </div>
  );
}

function FileList({ files, thumbs, onRemove }: { files: StagedFile[]; thumbs: Record<string, string>; onRemove: (key: string) => void }) {
  if (files.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" aria-label="Chosen files" aria-live="polite">
      {files.map((f) => (
        <li key={f.key} className="flex items-center gap-3 rounded-card border border-border px-3 py-2" data-testid="staged-file" data-status={f.status}>
          {f.status !== "rejected" && <Thumb src={thumbs[f.key] ?? null} />}
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm" title={f.name}>
              {f.name}
            </span>
            <span className={`text-xs tabular ${f.status === "rejected" ? "text-urgency-now" : "text-text-faint"}`}>
              {f.status === "reading" && "Reading…"}
              {f.status === "ready" && `${f.pageCount} ${f.pageCount === 1 ? "page" : "pages"} · ${kb(f.sizeBytes)}${f.warning ? ` · ${f.warning}` : ""}`}
              {f.status === "rejected" && `Left out: ${f.reason}`}
            </span>
          </div>
          <button type="button" onClick={() => onRemove(f.key)} className="shrink-0 text-xs text-text-faint underline-offset-2 hover:text-text hover:underline pointer-coarse:min-h-11">
            Remove<span className="sr-only"> {f.name}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
