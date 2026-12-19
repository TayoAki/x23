# IG First 1000 Kit

**Find your brand's first Instagram followers by borrowing a complementary brand's engaged audience. Agent skills that collect the handles who recently commented on, tagged or liked brands your customer already loves, rank them by how strongly they engage, hand you a daily follow list (handles only), and track who follows back.**

Adapted from Matt Berman's [first-1000-kit](https://github.com/TheMattBerman/first-1000-kit) (MIT), which does the same job for B2B email. This version is for Instagram and uses [treg.to](https://treg.to) for data. It is not made or endorsed by Matt Berman.

Plain `SKILL.md` skills plus small bash/Node scripts. Works with any agent that reads skills: Claude Code, Codex, and others.

---

## What It Does

```text
(find similar brands) → collect engagers → score + tier → daily follow list → you follow by hand → track follow-backs
```

Example: you're launching a hat brand.

1. **Pick complementary brands**: same customer, different product (streetwear tees, sneakers, skate). `brand-finder` can suggest some from a brand you like.
2. **Collect engagers** from each brand's recent posts: people who **tagged** the brand in their own posts (strongest), **commented** (strong), and optionally **liked** (weak).
3. **Score** every handle. Repeat engagement beats one-off actions, and real comments beat emoji. Spam, promo pages, businesses, verified accounts and the brands themselves are filtered out, each with a reason.
4. **Follow list**: today's top handles, one per line, capped at 25 a day by default.
5. **You follow them by hand** in the Instagram app. Nothing in this kit follows anyone.
6. **Track follow-backs**: a check of your own followers list marks who followed back. The report shows the follow-back rate by source brand, so you know whose audience to pull from next.

**You stay in control:** every paid call shows an estimate and waits for your OK, live runs need a one-time opt-in, and every run stops at a spend cap ($2 by default).

---

## Quick Start

```bash
cd ig-first-1000-kit
./install.sh                 # → ~/.claude/skills/ig-first-1000-kit   (add --codex for Codex)
cp .env.example .env         # TREG_TOKEN is only needed for --live runs
cp brand-config.example.json brand-config.json   # your handle + source brands
./doctor.sh                  # checks tools, exec bits, config; never prints the token
./evals/run.sh               # offline test suite: local mock, no token, no spend
./run.sh --dry-run some_brand another_brand      # estimate only, nothing called or spent
```

Then ask your agent: *"Find people to follow from @some_brand's audience"* or *"Did anyone follow back this week?"*. It runs the dry run, shows the estimate, and goes live only when you say so.

Requirements: bash (macOS 3.2+ is fine), Node ≥ 20, jq. See [SETUP.md](SETUP.md).

---

## Which Signal Is Strongest?

| Signal | Strength | Why |
|---|---|---|
| Tagged the brand in their own post | strongest | They bought it and showed it off |
| Commented on 2+ recent posts, or on 2+ brands | very strong | A repeat fan |
| One real comment (words, not just 🔥) | good | Intent; the text also lets the kit drop bots and promo pages |
| Liked several recent posts | ok | Repeat likes beat one-off ones |
| One like | weak | Low effort; Instagram also caps how many likers you can see |

Comments are on by default, tags too, likes are opt-in (`--likers`). See `skills/audience-scorer/SKILL.md` for the exact points.

---

## The Skills

| Skill | What it does | Spends? |
|---|---|---|
| `brand-finder` (optional) | Accounts similar to a seed brand, with follower counts to pick mid-sized ones | treg (a few calls) |
| `engager-miner` | Commenters, taggers and (optionally) likers of each source brand's recent posts | treg |
| `audience-scorer` | 0–100 score, A/B/C/D tier, exclusions with reasons | free |
| `follow-list` | Today's handles to follow, one per line; queued in the tracker | free |
| `follow-tracker` | Pulls your followers (and following), marks follow-backs, reports rates by source/tier/signal, lists who hasn't followed back | `track.sh`: treg; `report.sh`, `mark.sh`: free |

The root [`SKILL.md`](SKILL.md) orchestrates them. Each skill also runs standalone; see `skills/<name>/SKILL.md`.

---

## Approval Gates

| Step | Without approval | Needs your explicit OK |
|---|---|---|
| Any Instagram data call | Dry run prints the data notice and the estimate | `--ig-opt-in` once you've read the notice (or `IGK_IG_OPT_IN=1` in `.env`) |
| find-brands, mine, track | Prints "dry run: would spend up to N treg call(s), about $X" and stops | Re-running with `--live` |
| Every live run | — | Stops before passing `max_spend_usd` ($2) or `--max-spend` |
| Scoring, follow list, report, mark | Runs | — |
| Following / unfollowing | Never done by the kit | You, by hand, in the app |

---

## Data Sources, Terms and Compliance (read before going live)

*Not legal advice. You are responsible for how you use this kit.*

- **Where the data comes from.** Every Instagram call goes through [treg.to](https://treg.to), which routes it to third-party data providers. This is **not** Instagram's official API. Automated collection of Instagram data conflicts with Instagram's Terms of Use, Meta has taken legal action against scrapers, and providers can change or disappear. That's why live runs need `--ig-opt-in`. Whether to use it is your call.
- **Never give any tool your Instagram login** or session cookies, and don't automate following, liking or DMs. That's the fastest way to get your brand account restricted. The kit only reads public data and never acts on Instagram.
- **Follow at a human pace.** Instagram doesn't publish its follow limits, and new accounts get blocked fastest. The default is 25 follows a day. Spread them out, raise the cap slowly, and unfollow gently (mass unfollowing is what Instagram flags most).
- **Personal data.** Handles of real people are personal data in many places (GDPR in the EU/UK, for example). The kit keeps the minimum: handles, source brand, score and dates in the tracker. Comment snippets (≤140 characters) stay only in run output, which `./scripts/purge.sh` deletes after `retention_days` (30). Don't sell or share the lists.
- **People who say no.** If someone asks to be left alone or blocks you: `./scripts/suppress.sh <handle>`. They are never listed again.
- **What this is not.** A follow is not consent to marketing. Don't mass-DM these people. Follow, post good content, and let them come to you, then send them to your lead form (the opted-in route).

---

## Costs

Per-call prices on treg as of December 2026. The real charge is read from every answer and reported. Prices change: check `https://treg.to/catalog/endpoints/<tool id>` before you budget.

| Call | treg tool | About |
|---|---|---|
| A brand's recent posts (up to 12) | `treg.instagram.user.posts` | $0.0009 |
| A page of comments (~15) | `treg.instagram.post.comments` | $0.002 |
| Likers of a post (up to 100) | `anyapi.instagram.post_likers` | $0.001–0.0024 |
| A page of posts tagging a brand (~21) | `tikhub.x.instagram-v2-fetch-user-tagged-posts` | $0.002 |
| A page of your followers (~35–47) / following (~200) | `tikhub.x.instagram-v2-fetch-user-followers` / `-following` | $0.002 |
| Similar accounts (~80) | `tikhub.x.instagram-v2-fetch-similar-users` | $0.002 |
| One profile (follower count, bio) | `treg.instagram.user.profile` | $0.0009 |

**Typical spend:** up to about $0.07 per source brand with the default config (8 posts × 4 comment pages + 2 tagged pages). A follow-back check for an account with 500 followers is about $0.02–0.03. A month of daily lists from 3–5 brands, plus weekly checks, is a few dollars.

---

## Using It From Claude Code, Codex or Other Agents

- **Claude Code:** `./install.sh`, then ask in plain language. `CLAUDE.md` has the stage contracts.
- **Codex:** `./install.sh --codex`. `AGENTS.md` has the short rules.
- **Any other agent or a plain shell:** every stage is a script with `--help`; `./run.sh` chains collect → score → list.

The kit needs no LLM API key.

---

## File Structure

```text
ig-first-1000-kit/
├── SKILL.md                 # orchestrator skill (stage order, gates)
├── CLAUDE.md / AGENTS.md    # agent guides
├── README.md / SETUP.md
├── run.sh                   # collect → score → follow list (dry run by default)
├── doctor.sh / install.sh / uninstall.sh
├── .env.example / brand-config.example.json
├── lib/                     # stdlib Node modules behind every script
│   └── providers/treg.mjs   # every Instagram data call goes through here
├── scripts/                 # suppress.sh, purge.sh
├── skills/<name>/           # SKILL.md + scripts/
├── evals/                   # offline tests, mock treg server, fixtures (made-up handles)
└── docs/                    # live smoke-test log
```

Your `.env`, `brand-config.json`, `output/`, `state/` (the tracker) and `suppression.csv` are gitignored and never installed.

---

## License

MIT. See [LICENSE](LICENSE). Includes code adapted from first-1000-kit, © 2026 Matt Berman, under the MIT license.
