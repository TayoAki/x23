#!/usr/bin/env bash
# follow-tracker: pull your following/followers lists and update follow-backs (spend-gated).
# Thin wrapper: logic lives in lib/track.mjs (Node >= 20, stdlib only). Run with --help for usage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
exec node "$ROOT/lib/track.mjs" "$@"
