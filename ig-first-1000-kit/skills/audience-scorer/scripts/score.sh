#!/usr/bin/env bash
# audience-scorer: score and tier engaged handles. Local, free.
# Thin wrapper: logic lives in lib/score.mjs (Node >= 20, stdlib only). Run with --help for usage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
exec node "$ROOT/lib/score.mjs" "$@"
