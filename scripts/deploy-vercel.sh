#!/usr/bin/env bash
# Build Cadence on this Mac and deploy the finished build to Vercel production (docs/v3/DEPLOY.md).
#
# Why prebuilt: `motion-plus` installs from the private Motion+ registry with MOTION_TOKEN, and
# building here keeps that token on this machine. Why .env.local is moved out during the build:
# Next's file tracing ships every `.env*` file at the project root inside the server functions,
# so an uploaded prebuilt output would carry the tokens. The script checks the output for both
# before uploading anything, and always puts .env.local back.
set -euo pipefail
cd "$(dirname "$0")/.."

NODE24=/opt/homebrew/opt/node@24/bin
[ -x "$NODE24/node" ] || { echo "Node 24 not found at $NODE24 (brew install node@24)"; exit 1; }
export PATH="$NODE24:$PATH"

[ -f .env.local ] || { echo ".env.local is missing"; exit 1; }
MOTION_TOKEN="$(grep '^MOTION_TOKEN=' .env.local | cut -d= -f2- | tr -d '"')"
export MOTION_TOKEN
[ -n "$MOTION_TOKEN" ] || { echo "MOTION_TOKEN is not set in .env.local"; exit 1; }

HOLD="$(cd .. && pwd)/.cadence-env-local.hold"
mv .env.local "$HOLD"
trap 'mv "$HOLD" "$PWD/.env.local"' EXIT

rm -rf .vercel/output
vercel build --prod

if grep -rqhoE '"[^"]*\.env[^"/]*"' .vercel/output/functions/*/.vc-config.json; then
  echo "Stopped: an .env file is listed in the build output. Nothing was uploaded."; exit 1
fi
if grep -rqF "$MOTION_TOKEN" .vercel/output; then
  echo "Stopped: the Motion+ token is in the build output. Nothing was uploaded."; exit 1
fi

vercel deploy --prebuilt --prod --yes
