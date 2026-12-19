#!/usr/bin/env bash
# brand-finder: accounts similar to a seed brand (spend-gated).
# Thin wrapper: logic lives in lib/find-brands.mjs (Node >= 20, stdlib only). Run with --help for usage.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
exec node "$ROOT/lib/find-brands.mjs" "$@"
