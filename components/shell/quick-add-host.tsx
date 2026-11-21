"use client";

import { useParams, usePathname, useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useReminderFeed } from "@/components/pulse/reminder-provider";
import { DeadlineDialog } from "@/components/schedule/deadlines-panel";
import { ExtraClassDialog } from "@/components/schedule/extra-class-dialog";
import { ExamDialog } from "@/components/schedule/exams-panel";
import { Field, FormDialog, SubjectSelect, inputCls } from "@/components/schedule/form-ui";
import { useUploads } from "@/components/subjects/use-uploads";
import { getRepositories } from "@/lib/repositories";
import { subjectHref } from "@/lib/routes";
import { subjectColorAt } from "@/lib/seeds/catalog";
import { useScheduleData, type ScheduleData } from "@/lib/schedule/use-schedule-data";
import { useShell } from "@/lib/shell";

/**
 * Renders whichever quick-add dialog is open (header "+" menu or ⌘K). Mounted only
 * while one is open, so it costs nothing the rest of the time. The deadline and exam
 * dialogs are the same ones the Schedule tab uses, with the current subject pre-picked.
 */
export function QuickAddHost() {
  const kind = useShell((s) => s.quickAdd);
  const editId = useShell((s) => s.editDeadlineId);
  if (editId) return <Host kind="deadline" editDeadlineId={editId} />;
  if (!kind) return null;
  return <Host kind={kind} />;
}

function Host({ kind, editDeadlineId }: { kind: NonNullable<ReturnType<typeof useShell.getState>["quickAdd"]>; editDeadlineId?: string }) {
  const close = () => {
    useShell.getState().setQuickAdd(null);
    useShell.getState().setEditDeadline(null);
  };
  const data = useScheduleData();
  const { now } = useReminderFeed();
  const pathname = usePathname();
  const params = useParams<{ subjectId?: string }>();
  // on a subject's page (or in its Study Mode) the new item belongs to that subject
  const subjectId = pathname.startsWith("/subjects/") ? params.subjectId : undefined;

  if (data === undefined) return null; // first read in flight: the dialog appears a beat later
  if (data === null) return <NeedsSetup onClose={close} />;

  if (editDeadlineId) {
    const deadline = data.deadlines.find((d) => d.id === editDeadlineId);
    if (!deadline) return null; // deleted meanwhile
    return <DeadlineDialog key={deadline.id} editing={{ mode: "edit", deadline }} data={data} now={now} onClose={close} />;
  }
  if (kind === "deadline") return <DeadlineDialog editing={{ mode: "new" }} data={data} now={now} onClose={close} defaultSubjectId={subjectId} />;
  if (kind === "exam") return <ExamDialog editing={{ mode: "new" }} data={data} now={now} onClose={close} defaultSubjectId={subjectId} />;
  if (kind === "extra") return <ExtraClassDialog data={data} now={now} onClose={close} defaultSubjectId={subjectId} />;
  if (kind === "subject") return <SubjectDialog data={data} onClose={close} />;
  return <UploadDialog data={data} defaultSubjectId={subjectId} onClose={close} />;
}

function NeedsSetup({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Set up Cadence first"
      description="Your semester and subjects come from the quick setup."
      submitLabel="Start setup"
      onSubmit={() => {
        onClose();
        router.push("/onboarding");
      }}
    >
      <p className="text-sm text-text-muted">Once that’s done, you can add deadlines, exams, subjects and PDFs from anywhere with ⌘K.</p>
    </FormDialog>
  );
}

function SubjectDialog({ data, onClose }: { data: ScheduleData; onClose: () => void }) {
  const uid = useId();
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const n = name.trim();
    if (!n) return setError("Give the subject a name.");
    if (data.subjects.some((s) => s.name.toLowerCase() === n.toLowerCase())) return setError("You already have a subject with that name.");
    const created = await getRepositories().subjects.create({
      semesterId: data.semester.id,
      name: n,
      code: code.trim() || undefined,
      color: subjectColorAt(data.subjects.length),
      glyph: "book",
    });
    onClose();
    router.push(subjectHref(created.id));
  };

  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title="Add subject" description="You can rename it or add PDFs on its page." submitLabel="Add subject" onSubmit={() => void save()} error={error}>
      <Field label="Name" htmlFor={`${uid}-name`}>
        <input id={`${uid}-name`} autoFocus className={inputCls} value={name} maxLength={60} placeholder="Fluid Mechanics" onChange={(e) => { setName(e.target.value); setError(null); }} />
      </Field>
      <Field label="Course code (optional)" htmlFor={`${uid}-code`}>
        <input id={`${uid}-code`} className={inputCls} value={code} maxLength={16} placeholder="ME204" onChange={(e) => setCode(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

function UploadDialog({ data, defaultSubjectId, onClose }: { data: ScheduleData; defaultSubjectId?: string; onClose: () => void }) {
  const uid = useId();
  const router = useRouter();
  const [subjectId, setSubjectId] = useState(defaultSubjectId ?? data.subjects[0]?.id ?? "");
  const { pending, messages, upload, dismiss } = useUploads(subjectId);
  const [done, setDone] = useState(0);
  const busy = pending.length > 0;

  if (data.subjects.length === 0) {
    return (
      <FormDialog open onOpenChange={(o) => !o && onClose()} title="Upload PDFs" submitLabel="Add a subject first" onSubmit={() => useShell.getState().setQuickAdd("subject")}>
        <p className="text-sm text-text-muted">PDFs live inside a subject. Add one first and then drop your files in.</p>
      </FormDialog>
    );
  }

  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Upload PDFs"
      description="They land in Unsorted inside the subject; you can file them into units there."
      submitLabel={done > 0 && !busy ? "Open subject" : busy ? "Reading…" : "Done"}
      busy={busy}
      onSubmit={() => {
        onClose();
        if (done > 0) router.push(subjectHref(subjectId));
      }}
    >
      <Field label="Subject" htmlFor={`${uid}-subject`}>
        <SubjectSelect id={`${uid}-subject`} value={subjectId} onChange={setSubjectId} subjects={data.subjects} />
      </Field>
      <Field label="PDF files" htmlFor={`${uid}-files`} hint="Up to 50 MB each is comfortable; the file stays on this device.">
        <input
          id={`${uid}-files`}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          disabled={busy}
          className="text-sm text-text-muted file:mr-3 file:rounded-pill file:border file:border-border-strong file:bg-surface-1 file:px-4 file:py-2 file:text-sm file:text-text"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void upload(files).then((added) => setDone((n) => n + added));
          }}
        />
      </Field>
      {pending.map((p) => (
        <p key={p.key} className="text-sm text-text-muted" role="status">
          Reading {p.name}…
        </p>
      ))}
      {messages.map((m) => (
        <p key={m.id} role="alert" className="flex items-start justify-between gap-3 text-sm" style={{ color: m.kind === "error" ? "var(--urgency-now)" : "var(--urgency-near)" }}>
          <span>{m.text}</span>
          <button type="button" onClick={() => dismiss(m.id)} className="shrink-0 text-text-faint hover:text-text" aria-label="Dismiss message">
            ✕
          </button>
        </p>
      ))}
      {done > 0 && !busy && (
        <p role="status" className="text-sm text-text-muted">
          {done === 1 ? "1 file added." : `${done} files added.`}
        </p>
      )}
    </FormDialog>
  );
}
