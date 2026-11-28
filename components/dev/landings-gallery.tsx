"use client";

import { useState } from "react";
import { CONCEPTS, type ConceptId } from "@/components/landing/concepts";
import { useStageScale } from "@/components/landing/shared/use-stage-scale";
import { Button, ButtonLink } from "@/components/ds/button";
import { Segmented } from "@/components/ds/segmented";
import { Surface } from "@/components/ds/surface";

/** Real device sizes (docs/v3/ARCHITECTURE.md §5.5). */
const DEVICES = {
  Desktop: { width: 1440, height: 900 },
  Tablet: { width: 834, height: 1194 },
  Phone: { width: 390, height: 844 },
} as const;
type Device = keyof typeof DEVICES;
type Motion = "Full" | "Reduced";

const NAMES = Object.fromEntries(CONCEPTS.map((c) => [c.id, c.name])) as Record<ConceptId, string>;

/**
 * The comparison gallery: the four landing concepts in one place. One concept runs at a time, in
 * an iframe at the chosen device's real size, scaled to fit, because four 3D or timeline-driven
 * pages running together would misrepresent how any one of them performs. It never decides the
 * production landing page: `/welcome` stays as it is until that is chosen separately.
 */
export function LandingsGallery() {
  const [concept, setConcept] = useState<ConceptId>("gate");
  const [device, setDevice] = useState<Device>("Desktop");
  const [motion, setMotion] = useState<Motion>("Full");
  const [replays, setReplays] = useState(0);

  const { width, height } = DEVICES[device];
  // measured before the first paint, so a phone never flashes the full-size stage (and never scrolls sideways)
  const { ref: box, scale } = useStageScale(width);
  const route = CONCEPTS.find((c) => c.id === concept)!.route;
  const src = motion === "Reduced" ? `${route}?motion=reduced` : route;

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1500px] flex-col gap-6 px-5 py-8 sm:px-8">
      <header className="flex flex-col gap-2">
        <p className="type-label">Dev · landing concepts</p>
        <h1 className="type-section">Landing gallery</h1>
        <p className="max-w-[60ch] text-sm text-text-muted">
          One concept at a time, at a real device size. The landing at <code className="tabular">/welcome</code> is the Desk → Gate; the V2 landing is
          at <code className="tabular">/welcome/v2</code>.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3" role="toolbar" aria-label="Gallery controls">
        <Segmented label="Concept" options={CONCEPTS.map((c) => c.id)} value={concept} onChange={setConcept} format={(id) => NAMES[id].replace("The ", "")} />
        <Segmented label="Device" options={Object.keys(DEVICES) as Device[]} value={device} onChange={setDevice} />
        <Segmented label="Motion" options={["Full", "Reduced"] as const} value={motion} onChange={setMotion} />
        <Button onClick={() => setReplays((n) => n + 1)}>Replay</Button>
        <ButtonLink href={src} target="_blank" rel="noopener">
          Open full page
        </ButtonLink>
      </div>

      <div ref={box} className="w-full min-w-0 overflow-x-clip">
        <Surface level={0} radius="panel" bordered className="mx-auto overflow-hidden" style={{ width: width * scale, height: height * scale }} data-testid="gallery-stage">
          <iframe
            // a new key reloads the page, which is what Replay means for a timeline that plays on load
            key={`${src}#${replays}`}
            title={`${NAMES[concept]} at ${device.toLowerCase()} size${motion === "Reduced" ? ", reduced motion" : ""}`}
            src={src}
            width={width}
            height={height}
            className="block border-0 bg-bg"
            style={{ width, height, transform: `scale(${scale})`, transformOrigin: "top left" }}
          />
        </Surface>
        <p className="mt-2 text-center text-xs text-text-faint tabular">
          {device} {width} × {height} · shown at {Math.round(scale * 100)}%
        </p>
      </div>

      <section aria-labelledby="posters" className="flex flex-col gap-3">
        <h2 id="posters" className="type-label">
          The four, side by side
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {CONCEPTS.filter((c) => !c.candidate).map((c) => (
            <li key={c.id} className="min-w-0">
              <Surface level={2} className="flex h-full flex-col gap-1 overflow-hidden">
                {/* the finished first screen of each concept (public/dev/posters, made by e2e-shots/posters.spec.ts) */}
                {/* eslint-disable-next-line @next/next/no-img-element -- a small local still for a dev page */}
                <img src={`/dev/posters/${c.id}.jpg`} alt={`${c.name}, finished first screen`} width={640} height={400} loading="lazy" className="aspect-[8/5] w-full max-w-full object-cover" />
                <div className="flex flex-col gap-1 p-4">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-sm text-text-muted">{c.tagline}</p>
                  <button type="button" onClick={() => setConcept(c.id)} className="mt-1 w-fit text-xs text-accent underline-offset-2 hover:underline">
                    Show in the frame above
                  </button>
                </div>
              </Surface>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
