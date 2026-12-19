# IG First 1000 Kit — Setup Guide

From clone to your first follow list and your first follow-back check. Everything up to step 4 spends nothing.

---

## Step 1: Install and check

```bash
cd ig-first-1000-kit
./install.sh            # Claude Code: ~/.claude/skills/ig-first-1000-kit
./install.sh --codex    # also Codex: ${CODEX_HOME:-~/.codex}/skills/ig-first-1000-kit
./doctor.sh
./evals/run.sh          # offline; should end with "0 failed"
```

Needs bash (macOS 3.2 is fine), Node ≥ 20 and jq.

---

## Step 2: Your brand and source brands

```bash
cp brand-config.example.json brand-config.json
```

Fill in:

- `brand.instagram`: your brand's handle. It is used to track follow-backs, and is never put on a follow list. **The account must be public** for follow-backs to be checked.
- `sources`: 2–5 complementary brands (same customer, different product). Mid-sized brands (roughly 10k–250k followers) give cleaner audiences than giant ones. Not sure which? Step 5 shows how to get suggestions.
- `scoring.keywords`: words that show interest in what you sell (the example has hat words).
- `follow.daily_cap`: follows per day (default 25). Start low on a new account.
- `max_spend_usd`: hard cap per live run (default $2).

Then `./doctor.sh` should show "brand-config.json ready for live runs".

---

## Step 3: treg token and the opt-in

```bash
cp .env.example .env
```

| Variable | For | Notes |
|---|---|---|
| `TREG_TOKEN` | every Instagram data call | A treg.to API key (dashboard → API keys). Calls are billed per call to the team's prepaid balance. Leave it empty only if your environment's proxy injects treg credentials. |
| `TREG_ORG` | optional | Only with a personal sign-in token: the team slug. |
| `IGK_IG_OPT_IN=1` | live runs | Set it only after reading "Data Sources, Terms and Compliance" in the README. Same as passing `--ig-opt-in`. |

The token is only read from the environment or `.env`, and is sent in a header.

---

## Step 4: Dry run

```bash
./run.sh --dry-run                     # uses "sources" from brand-config.json
./run.sh --dry-run brand_one brand_two # or name them
```

You'll see the data notice and an estimate such as "would spend up to 70 treg call(s), about $0.14". Nothing is called.

---

## Step 5 (optional): Find source brands

```bash
./skills/brand-finder/scripts/find-brands.sh a_brand_you_like --with-profiles                       # estimate
./skills/brand-finder/scripts/find-brands.sh a_brand_you_like --with-profiles --live --ig-opt-in --out output/brands.json
```

Pick the ones marked `good_size` that share your customer, and add them to `sources`.

---

## Step 6: First live run

```bash
./run.sh --live --ig-opt-in
```

You get `output/<run>/03-follow-list.txt`: today's handles, one per line, best first. They are also queued in `state/tracker.json`.

---

## Step 7: Follow, record, check

1. Follow the handles by hand in the Instagram app, spread through the day.
2. Record it (free):

```bash
./skills/follow-tracker/scripts/mark.sh followed --file output/<run>/03-follow-list.txt
```

3. Tomorrow's batch from the same scores (free):

```bash
./skills/follow-list/scripts/follow-list.sh output/<run>/02-scored.json --out today.txt
```

4. After 3–7 days, check follow-backs (estimate first, then live):

```bash
./skills/follow-tracker/scripts/track.sh --followers-only
./skills/follow-tracker/scripts/track.sh --followers-only --live --ig-opt-in --stale-out unfollow-candidates.txt
./skills/follow-tracker/scripts/report.sh      # any time, free
```

Pull new engagers every week or two: the people commenting today are the warmest.

---

## Troubleshooting

- **`HTTP 401` / `HTTP 402` from treg**: the token is missing or wrong, or the team balance is empty. Check `TREG_TOKEN` (and `TREG_ORG` for a personal sign-in token) and your balance on treg.to.
- **Behind a corporate or sandbox proxy** (`HTTPS_PROXY` is set): Node's built-in `fetch` ignores it unless you start the scripts with `NODE_USE_ENV_PROXY=1` (Node >= 22.21), e.g. `NODE_USE_ENV_PROXY=1 ./run.sh --live --ig-opt-in`. It has to be in the shell, not `.env`.
- **"no posts returned"**: the brand is private, renamed, or has no posts. Check the handle.
- **"treated as incomplete"** during `track.sh`: the list was cut short (the page cap, the spend cap, or Instagram ending it early on big accounts). Follow-backs still count; nobody is marked unfollowed or dropped from a partial list.

---

## Housekeeping

```bash
./scripts/suppress.sh some_handle --reason "asked to be left alone"   # never list them again
./scripts/purge.sh --dry-run                                         # run output older than retention_days
./scripts/purge.sh
```
