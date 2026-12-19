#!/usr/bin/env bash
# Offline eval suite. No network, no token, no spend.
# Each test file starts its own local mock of treg (evals/mock-server.mjs) on 127.0.0.1 and tears it
# down when done; IGK_OFFLINE=1 makes every script refuse any other host (exit 97).
# Prints one PASS/FAIL line per test and exits non-zero on any failure.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

command -v node >/dev/null 2>&1 || { echo "FAIL: node >= 20 is required"; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || { echo "FAIL: node >= 20 is required (found $(node --version))"; exit 1; }

export IGK_OFFLINE=1
export IGK_NO_DOTENV=1
unset TREG_TOKEN TREG_ORG IGK_LIVE IGK_IG_OPT_IN IGK_TREG_BASE IGK_CONFIG IGK_TRACKER_FILE IGK_SUPPRESSION_FILE 2>/dev/null || true

FILES=""
for f in evals/tests/*.test.mjs; do FILES="$FILES $f"; done
# shellcheck disable=SC2086
exec node --test --test-reporter=./evals/reporter.mjs $FILES
