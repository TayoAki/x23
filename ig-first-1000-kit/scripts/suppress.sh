#!/usr/bin/env bash
# Add handles to the do-not-follow list.
# Thin wrapper: logic lives in lib/suppress.mjs (Node >= 20, stdlib only). Run with --help for usage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
exec node "$ROOT/lib/suppress.mjs" "$@"
