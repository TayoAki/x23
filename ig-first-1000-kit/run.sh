#!/usr/bin/env bash
# IG First 1000 Kit — pipeline runner.
#   engagers (commenters / taggers / likers of complementary brands) -> score -> follow list
# Dry run by default: the paid stage prints an estimate and spends nothing. Nothing here follows
# anyone: the follow list is for the user to work through by hand.
# Compatible with macOS bash 3.2.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
SK="$ROOT/skills"

usage() {
  cat <<'USAGE'
Usage: ./run.sh [mode] [options] [brand ...]

Brands are complementary Instagram accounts to pull engagers from. With none given, "sources" in
brand-config.json is used.

Modes (pick one; default --dry-run):
  --dry-run            estimate only for the paid stage; local stages still run
  --live               call treg for real. Spends: get the user's approval of the estimate first.
  --fixture            run against the local mock (evals only; needs IGK_OFFLINE=1 and
                       IGK_TREG_BASE pointing at 127.0.0.1/localhost)

Options:
  --ig-opt-in          required with --live/--fixture: the user accepted the Instagram data notice
  --config FILE        brand config (default ./brand-config.json)
  --out DIR            run directory (default ./output/<run-id>)
  --limit N            handles in today's follow list (default follow.daily_cap)
  --tiers AB           tiers for the follow list (default follow.tiers)
  --posts N            recent posts per brand (1-12)
  --days N             only posts from the last N days
  --comment-pages N    comment pages per post (~15 comments each)
  --likers             also collect likers (weak signal)
  --no-tagged          skip people who tagged the brand
  --max-spend USD      hard cap for this run's treg spend
  --no-track           write the follow list without adding it to the tracker
  -h, --help           this help

Outputs (in the run directory): 01-engagers.json 02-scored.json 03-follow-list.txt
03-follow-list.json run-manifest.json
USAGE
}

die() { echo "ERROR: $1" >&2; exit "${2:-1}"; }

MODE="dry"
OPTIN=""
CONFIG=""
OUT=""
LIMIT=""
TIERS=""
NOTRACK=""
MINE_ARGS=()
BRANDS=()

while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) MODE="dry"; shift ;;
    --live) MODE="live"; shift ;;
    --fixture) MODE="fixture"; shift ;;
    --ig-opt-in) OPTIN="--ig-opt-in"; shift ;;
    --config) CONFIG="${2:-}"; shift 2 ;;
    --out) OUT="${2:-}"; shift 2 ;;
    --limit) LIMIT="${2:-}"; shift 2 ;;
    --tiers) TIERS="${2:-}"; shift 2 ;;
    --no-track) NOTRACK="--no-track"; shift ;;
    --posts|--days|--comment-pages|--max-spend) MINE_ARGS+=("$1" "${2:-}"); shift 2 ;;
    --likers|--no-tagged) MINE_ARGS+=("$1"); shift ;;
    -h|--help) usage; exit 0 ;;
    --*) die "unknown option: $1 (see --help)" 2 ;;
    *) BRANDS+=("$1"); shift ;;
  esac
done

command -v node >/dev/null 2>&1 || die "node (>= 20) is required"
command -v jq >/dev/null 2>&1 || die "jq is required"

LIVE=""
if [ "$MODE" = "live" ]; then LIVE="--live"; fi
if [ "$MODE" = "fixture" ]; then
  [ "${IGK_OFFLINE:-}" = "1" ] || die "--fixture requires IGK_OFFLINE=1" 2
  case "${IGK_TREG_BASE:-}" in
    http://127.0.0.1*|http://localhost*) ;;
    *) die "--fixture requires IGK_TREG_BASE to point at the local mock server (got '${IGK_TREG_BASE:-}')" 2 ;;
  esac
  LIVE="--live"
fi
if [ "$MODE" != "dry" ] && [ -z "$OPTIN" ] && [ "${IGK_IG_OPT_IN:-}" != "1" ]; then
  die "live runs need --ig-opt-in after the user accepts the Instagram data notice (README, 'Data Sources, Terms and Compliance')" 3
fi

# Config: explicit > IGK_CONFIG > ./brand-config.json > kit copy. Dry runs may fall back to the example.
if [ -z "$CONFIG" ]; then
  if [ -n "${IGK_CONFIG:-}" ]; then CONFIG="$IGK_CONFIG"
  elif [ -f "./brand-config.json" ]; then CONFIG="./brand-config.json"
  elif [ -f "$ROOT/brand-config.json" ]; then CONFIG="$ROOT/brand-config.json"
  elif [ "$MODE" = "dry" ]; then
    CONFIG="$ROOT/brand-config.example.json"
    echo "WARN: no brand-config.json; dry run is using brand-config.example.json (cp it and fill it in)" >&2
  else
    die "no brand-config.json found (cp brand-config.example.json brand-config.json)" 2
  fi
fi
[ -f "$CONFIG" ] || die "config not found: $CONFIG" 2

RUN_ID="$(date +%Y%m%d-%H%M%S)-$$"
OUT="${OUT:-./output/$RUN_ID}"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
TSV="$OUT/.stages.tsv"
: > "$TSV"
STARTED="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

banner() { echo "" >&2; echo "━━ $1" >&2; }
record() { printf '%s\t%s\t%s\t%s\t%s\n' "$1" "$2" "$MODE" "$3" "${4:-}" >> "$TSV"; }

echo "IG First 1000 Kit — mode: $MODE — output: $OUT" >&2

banner "1/3 collect engagers from complementary brands"
# "${arr[@]+...}" keeps bash 3.2 happy with empty arrays under set -u.
"$SK/engager-miner/scripts/mine.sh" ${BRANDS[@]+"${BRANDS[@]}"} ${MINE_ARGS[@]+"${MINE_ARGS[@]}"} --config "$CONFIG" $LIVE $OPTIN --out "$OUT/01-engagers.json"
record mine 01-engagers.json treg

banner "2/3 score and tier"
"$SK/audience-scorer/scripts/score.sh" "$OUT/01-engagers.json" --config "$CONFIG" --out "$OUT/02-scored.json"
record score 02-scored.json ""

banner "3/3 today's follow list"
FL_ARGS=(--config "$CONFIG" --out "$OUT/03-follow-list.txt" --json "$OUT/03-follow-list.json")
[ -n "$LIMIT" ] && FL_ARGS+=(--limit "$LIMIT")
[ -n "$TIERS" ] && FL_ARGS+=(--tiers "$TIERS")
if [ "$MODE" = "dry" ] || [ -n "$NOTRACK" ]; then FL_ARGS+=(--no-track); fi
"$SK/follow-list/scripts/follow-list.sh" "$OUT/02-scored.json" "${FL_ARGS[@]}"
record follow-list 03-follow-list.txt "" "$([ "$MODE" = "dry" ] || [ -n "$NOTRACK" ] && echo "not tracked" || echo "queued in tracker")"

BRAND_LIST="$(jq -r '.meta.source_brands | join(",")' "$OUT/01-engagers.json")"
node "$ROOT/lib/manifest.mjs" "$OUT" "$TSV" "mode=$MODE" "brands=$BRAND_LIST" "started_at=$STARTED"
rm -f "$TSV"

SPENT="$(jq -r 'if .meta.dry_run then "none (dry run; estimate up to $\(.meta.estimated_usd) for \(.meta.estimated_calls) call(s))" else "$\(.meta.spend.usd) in \(.meta.spend.calls) call(s)\(if .meta.stopped_reason then " (stopped: \(.meta.stopped_reason))" else "" end)" end' "$OUT/01-engagers.json")"

if [ "$MODE" = "dry" ]; then
  cat >&2 <<EOF

━━ Summary (dry run)
  source brands:   $(echo "$BRAND_LIST" | sed 's/,/, /g')
  treg spend:      $SPENT
  manifest:        $OUT/run-manifest.json

Nothing was called or spent. After the user approves the estimate (and has read the Instagram data
notice above), run the same command with --live --ig-opt-in.
EOF
  exit 0
fi

cat >&2 <<EOF

━━ Summary ($MODE)
  source brands:   $(echo "$BRAND_LIST" | sed 's/,/, /g')
  handles found:   $(jq '.engagers | length' "$OUT/01-engagers.json")
  tiers A/B/C/D:   $(jq -r '.meta.score | "\(.tier_a)/\(.tier_b)/\(.tier_c)/\(.tier_d) (excluded \(.excluded))"' "$OUT/02-scored.json")
  follow list:     $(grep -c . "$OUT/03-follow-list.txt" || true) handle(s) in $OUT/03-follow-list.txt
  treg spend:      $SPENT
  manifest:        $OUT/run-manifest.json

Nobody was followed. Next:
  1. Follow the handles in 03-follow-list.txt by hand in the Instagram app, spread through the day.
  2. Record it (free):  $SK/follow-tracker/scripts/mark.sh followed --file $OUT/03-follow-list.txt
  3. In 3-7 days, check follow-backs (dry run first, it shows the cost):
                        $SK/follow-tracker/scripts/track.sh --followers-only
  4. Tomorrow's batch from the same scores (free):
                        $SK/follow-list/scripts/follow-list.sh $OUT/02-scored.json --out today.txt
EOF
