# Deploying Cadence (Vercel)

Live: **https://cadence-alpha-three.vercel.app** (project `cadence` on the `excalibur303` Vercel
account, first deployed 2026-11-28).

## Redeploy

From the project folder:

```bash
./scripts/deploy-vercel.sh
```

It builds on this Mac with Node 24 and uploads only the finished build (`vercel deploy --prebuilt`).

## Why it is done this way

- **The Motion+ token stays here.** `motion-plus` installs from the private Motion+ registry with
  `MOTION_TOKEN` (`.npmrc`). Building locally means Vercel never needs the token.
- **`.env.local` is moved out of the folder during the build.** Next's file tracing lists every
  `.env*` file at the project root as a file the server functions need, so a prebuilt upload would
  carry `MOTION_TOKEN` and the Vercel OIDC token. The script moves the file to the parent folder,
  checks the output for any `.env` file and for the token, and only then uploads. The file is
  always put back.
- **Node 24.** Vercel does not run Node 26 (this Mac's default); `package.json` pins `engines.node`
  to `24.x` and the script builds with Homebrew's `node@24`.

## What visitors get

Cadence is local-first: each visitor's semester, subjects and PDFs live in their own browser
(IndexedDB). There is no server data and nothing to configure. The `/dev/*` pages ship in every
build on purpose (demos); seeding asks first when the device already has data.

## A bug only the CDN showed

Vercel serves one prerendered shell for every `/subjects/<id>` URL. `useParams()` in that shell
holds the build's placeholder, so every subject page said "Subject not found". The ids are now
read from the pathname (`lib/use-route-ids.ts`), which is always the real URL. `next start` renders
on demand, so local tests could not see this; the live run of the import, study and notes specs did.
