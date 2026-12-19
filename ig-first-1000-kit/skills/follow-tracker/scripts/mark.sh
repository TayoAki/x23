#!/usr/bin/env bash
# follow-tracker: record follows/unfollows by hand. Local, free.
# Thin wrapper: logic lives in lib/mark.mjs (Node >= 20, stdlib only). Run with --help for usage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
exec node "$ROOT/lib/mark.mjs" "$@"
