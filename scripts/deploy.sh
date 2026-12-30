#!/usr/bin/env bash
# Builds the site and puts it on Cloudflare. Run `pnpm exec wrangler login` once first.
set -euo pipefail
cd "$(dirname "$0")/.."

BUILD_FILES=1 pnpm build

# Only the keys the site needs. The owner key stays on this computer.
secrets="$(mktemp)"
trap 'rm -f "$secrets"' EXIT
grep -E '^(AGENT_KEY|RECORDER_KEY|ATTACKER_KEY|GROQ_API_KEY|GROQ_MODEL)=.' .env.local > "$secrets"

pnpm exec wrangler deploy --secrets-file "$secrets"
