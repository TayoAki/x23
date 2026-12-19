#!/usr/bin/env bash
# engager-miner: handles that commented on, liked or tagged source brands (spend-gated).
# Thin wrapper: logic lives in lib/mine.mjs (Node >= 20, stdlib only). Run with --help for usage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
exec node "$ROOT/lib/mine.mjs" "$@"
