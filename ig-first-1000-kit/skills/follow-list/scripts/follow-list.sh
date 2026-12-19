#!/usr/bin/env bash
# follow-list: today's handles to follow, one per line; queues them in the tracker. Local, free.
# Thin wrapper: logic lives in lib/follow-list.mjs (Node >= 20, stdlib only). Run with --help for usage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
exec node "$ROOT/lib/follow-list.mjs" "$@"
