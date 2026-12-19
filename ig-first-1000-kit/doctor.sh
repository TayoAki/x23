#!/usr/bin/env bash
# IG First 1000 Kit — environment check. Never prints token values. Compatible with macOS bash 3.2.
# Exit 0 unless something required is broken; a missing token/config is a warning.
# Adapted from first-1000-kit (MIT, Matt Berman).
set -uo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
WORKDIR="$(pwd)"
CI=0
CONFIG=""

while [ $# -gt 0 ]; do
  case "$1" in
    --ci) CI=1; shift ;;
    --config) CONFIG="${2:-}"; shift 2 ;;
    -h|--help)
      echo "Usage: ./doctor.sh [--ci] [--config brand-config.json]"
      echo "  --ci       no .env expected (CI); validates brand-config.example.json structure"
      exit 0 ;;
    *) echo "Unknown arg: $1" >&2; exit 2 ;;
  esac
done

PASS=0; FAIL=0; WARN=0
pass() { echo "PASS: $1"; PASS=$((PASS+1)); }
fail() { echo "FAIL: $1"; FAIL=$((FAIL+1)); }
warn() { echo "WARN: $1"; WARN=$((WARN+1)); }

echo "IG First 1000 Kit doctor ($(cat "$ROOT/VERSION" 2>/dev/null || echo '?'))"

# Tools
pass "bash ${BASH_VERSION}"
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
  if [ "$NODE_MAJOR" -ge 20 ] 2>/dev/null; then pass "node $(node --version)"; else fail "node >= 20 required (found $(node --version))"; fi
else
  fail "node >= 20 is required (https://nodejs.org)"
fi
if command -v jq >/dev/null 2>&1; then pass "jq $(jq --version 2>/dev/null)"; else fail "jq is required (run.sh summaries)"; fi

# Structure
for f in SKILL.md CLAUDE.md AGENTS.md README.md SETUP.md VERSION LICENSE .env.example brand-config.example.json run.sh install.sh uninstall.sh evals/run.sh; do
  if [ -f "$ROOT/$f" ]; then pass "file: $f"; else fail "missing file: $f"; fi
done

# Exec bits on every shell script
BAD=0
while IFS= read -r f; do
  if [ ! -x "$f" ]; then fail "not executable: ${f#$ROOT/}"; BAD=1; fi
done <<EOF
$(find "$ROOT" -name '*.sh' -not -path '*/.git/*' -not -path '*/output/*' -not -path '*/node_modules/*')
EOF
[ "$BAD" -eq 0 ] && pass "all *.sh are executable"

# .env and token (values are never printed)
ENV_FILE=""
if [ -f "$WORKDIR/.env" ]; then ENV_FILE="$WORKDIR/.env"; elif [ -f "$ROOT/.env" ]; then ENV_FILE="$ROOT/.env"; fi
if [ -n "$ENV_FILE" ]; then pass ".env found"
elif [ "$CI" -eq 1 ]; then pass "no .env (expected in CI)"
else warn "no .env yet: cp .env.example .env (only needed for --live runs)"; fi

env_set() {
  local k="$1" v
  v="${!k:-}"
  if [ -n "$v" ]; then return 0; fi
  [ -n "$ENV_FILE" ] && grep -Eq "^(export )?${k}=.+" "$ENV_FILE"
}
if env_set TREG_TOKEN; then pass "TREG_TOKEN is set"; else warn "TREG_TOKEN not set (needed for --live, unless your environment injects treg credentials)"; fi
if env_set IGK_IG_OPT_IN; then pass "IGK_IG_OPT_IN is set (Instagram data notice accepted)"; else warn "IGK_IG_OPT_IN not set: live runs need --ig-opt-in (read the README terms note first)"; fi

# Brand config
check_config() {
  local file="$1" mode="${2:-}" out rc
  out="$(node "$ROOT/lib/config-check.mjs" "$file" $mode 2>&1)"; rc=$?
  [ -n "$out" ] && echo "$out" | while IFS= read -r line; do echo "  $line"; done
  return $rc
}
if [ -n "$CONFIG" ]; then
  if check_config "$CONFIG" --for-live; then pass "config ready for live runs: $CONFIG"; else fail "config not ready: $CONFIG"; fi
elif [ -f "$WORKDIR/brand-config.json" ] || [ -f "$ROOT/brand-config.json" ]; then
  CFG="$WORKDIR/brand-config.json"; [ -f "$CFG" ] || CFG="$ROOT/brand-config.json"
  if check_config "$CFG" --for-live; then pass "brand-config.json ready for live runs"; else fail "brand-config.json: fix the problems above before a live run"; fi
else
  if check_config "$ROOT/brand-config.example.json"; then pass "brand-config.example.json parses"; else fail "brand-config.example.json is invalid"; fi
  [ "$CI" -eq 1 ] || warn "no brand-config.json yet: cp brand-config.example.json brand-config.json and fill in your handle + sources"
fi

# Tracker
TRACKER="${IGK_TRACKER_FILE:-$WORKDIR/state/tracker.json}"
if [ -f "$TRACKER" ]; then
  if node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$TRACKER" 2>/dev/null; then pass "tracker: $TRACKER"; else fail "tracker is not valid JSON: $TRACKER"; fi
elif [ "$CI" -eq 0 ]; then
  warn "no tracker yet ($TRACKER); follow-list.sh creates it"
fi

echo ""
echo "Summary: PASS=$PASS WARN=$WARN FAIL=$FAIL"
[ "$FAIL" -eq 0 ]
