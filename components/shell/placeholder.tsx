import Link from "next/link";

/** Temporary page body until the real screen lands (Steps 5, 6, 8). */
export function Placeholder({
  title,
  line,
  step,
  link,
}: {
  title: string;
  line: string;
  step: string;
  link?: { href: string; label: string };
}) {
  return (
    <section className="flex flex-col gap-4 pt-6">
      <p className="font-mono text-xs uppercase tracking-widest text-text-faint">{step}</p>
      <h1 className="font-display text-5xl">{title}</h1>
      <p className="max-w-xl text-text-muted">{line}</p>
      {link && (
        <Link
          href={link.href}
          className="w-fit rounded-pill border border-border-strong px-4 py-2 text-sm text-text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          {link.label}
        </Link>
      )}
    </section>
  );
}
