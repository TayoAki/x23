#!/usr/bin/env bash
# follow-tracker: follow-back report from the tracker. Local, free.
# Thin wrapper: logic lives in lib/report.mjs (Node >= 20, stdlib only). Run with --help for usage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
exec node "$ROOT/lib/report.mjs" "$@"
