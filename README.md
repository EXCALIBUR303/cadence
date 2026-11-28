# Cadence

A local-first study platform for one semester: your timetable, exams and deadlines, your lecture PDFs
organised into subjects and units, a focus timer, and analytics of how the semester is going.
Everything lives in your own browser (IndexedDB). There is no account and no server holding your data.

**Live:** https://cadence-alpha-three.vercel.app

## What is in it

- **Today**: what is on now and next, deadlines, exams in season, and a quiet day instrument.
- **Subjects**: PDFs filed into units, with revision progress, notes and highlights.
- **Import PDFs**: choose files from your computer, pick the subject and unit, edit the titles, import.
- **Study and Focus**: a PDF reader with page text search, and a distraction-free focus timer.
- **Schedule**: week and month calendar, exams, deadlines, and the semester itself.
- **Analytics**: semester progress, unit coverage, exam readiness, weekly activity, deadline load.
- **A landing page** with an interactive desk that opens onto a 3D campus gate.

Built with Next.js 16, React, TypeScript, Tailwind, Dexie (IndexedDB), GSAP, Motion, Three.js and pdf.js.

## Run it

You need Node 24 (`brew install node@24` on a Mac).

```bash
npm install
npm run dev        # http://localhost:3100
```

**Motion+ is a paid package.** Cadence imports `motion-plus` from the private Motion+ registry, so
`npm install` needs a Motion+ licence and `MOTION_TOKEN=<your token>` in `.env.local` (see `.npmrc`).
Without one, the install of that single package fails; the licence is Motion's, not this repo's.

## Checks

```bash
npm run typecheck
npm run lint
npm test           # unit tests (vitest)
npm run e2e:all    # end-to-end tests against a production build (Playwright, uses your Chrome)
```

## Deploying

`./scripts/deploy-vercel.sh` builds locally and deploys the finished build to Vercel without
shipping `.env.local`. How and why: [docs/v3/DEPLOY.md](docs/v3/DEPLOY.md).

## Docs

The design and decisions are in [docs/v3](docs/v3): architecture, the landing page, the import flow,
the audit and the progress log.

## Licence

[MIT](LICENSE). Motion+ is not included and is licensed separately by Motion.
