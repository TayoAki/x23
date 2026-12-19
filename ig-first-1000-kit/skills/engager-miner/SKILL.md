---
name: engager-miner
description: "Collect the Instagram handles that recently engaged with complementary brands: commenters on their recent posts, people who tagged them in their own posts, and (optionally) likers, via treg.to. Use when the user asks who engages with a brand, wants people to follow, or runs the pipeline. Spends treg credits; needs approval and the Instagram data opt-in."
---

# Engager Miner

Pulls each source brand's recent posts, then the people who engaged with them:

| Signal | Collected | Why |
|---|---|---|
| Tagged the brand in their own post | `--tagged` (on in the default config) | They bought it and showed it off |
| Commented on a recent post | always | Takes effort; the text lets the scorer drop bots and promo accounts |
| Liked a recent post | `--likers` (off by default) | Weak and capped at 100 per post, but cheap |

Skipped automatically: posts older than the window, giveaway posts (their commenters are entering a contest, not fans), and the brand replying on its own posts.

## Gates

- Paid. Run without `--live` first and show the estimate: for each brand, 1 posts call + posts × comment pages + (likers: 1 per post) + tagged pages. With the default config that is up to 35 calls, about $0.07, per brand.
- Needs the Instagram data opt-in (`--ig-opt-in` or `IGK_IG_OPT_IN=1`). Show the notice in the README first; never add the flag yourself.
- Every live run stops before passing `max_spend_usd` (default $2) or `--max-spend`.

## Invocation

```bash
# estimate only (brands from "sources" in brand-config.json)
./skills/engager-miner/scripts/mine.sh
# or name the brands
./skills/engager-miner/scripts/mine.sh brand_one brand_two --days 14
# after approval
./skills/engager-miner/scripts/mine.sh --live --ig-opt-in --out output/<run>/01-engagers.json
```

Options: `--posts N` (1–12), `--days N`, `--comment-pages N` (~15 comments each), `--likers`, `--no-tagged`, `--tagged-pages N`, `--include-giveaways`, `--max-spend USD`.

## Inputs / Outputs

- In: brand handles (arguments or `sources`). Env: `TREG_TOKEN`.
- Out: `{meta:{source_brands, posts_processed, comments, likes, tags, unique_engagers, posts:[…], spend:{calls, usd}}, engagers:[{handle, full_name, is_private, is_verified, account_type?, events:[{type, brand, post, at, text?}]}]}`. Comment text is capped at 140 characters and stays in this file only; the scorer doesn't carry it forward.

Next: `audience-scorer`.
