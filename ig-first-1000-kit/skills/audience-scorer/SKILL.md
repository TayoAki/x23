---
name: audience-scorer
description: "Score each engaged Instagram handle 0-100 by how strongly and how often it engaged with the source brands, assign A/B/C/D tiers, and exclude spam, promo pages, businesses, verified accounts, your own account, the source brands, suppressed and already-tracked handles, each with a reason. Use when the user asks to rank, filter or tier the people found. Local and free."
---

# Audience Scorer

Repeat engagement beats a single action. Tagging the brand beats commenting; commenting beats liking.

| Points | For | Config (`scoring.weights`) |
|---|---|---|
| 35 (+10 each extra, max 2) | tagged a source brand in their own post | `tag`, `extra_tag` |
| 20 (+12 each extra post, max 3) | commented on recent posts | `comment_first`, `comment_extra_post` |
| 10 | at least one real comment (3+ words, not just emoji or @mentions) | `quality` |
| 5 | a comment mentions one of `scoring.keywords` (hat, cap, need, where, size, restock…) | `keyword` |
| 4 each (max 4 posts) | liked recent posts (only when likers were collected) | `like` |
| 10 | engaged with two or more source brands | `multi_brand` |
| 5 | engaged in the last `recent_days` (7) | `recent` |

Tiers (`scoring.tiers`): **A** ≥ 50, **B** ≥ 30, **C** ≥ 15, **D** below. One real comment is a B; a repeat commenter or a tagger who also comments is an A; a single like is a D.

Excluded, with `excluded_reason`: your own account, the source brands, `suppression.csv`, `scoring.exclude_handles`, handles already in the tracker (unless `--include-tracked`), verified accounts, business accounts when the data says so, names matching `scoring.exclude_name_patterns` (shop, store, boutique, official, agency, marketing, media, promo, wholesale), and anyone whose comment looks like spam or promotion ("check out my page", "DM us", "send pic", "collab", crypto…; add your own in `scoring.spam_patterns`). Private accounts stay by default (following them sends a request); set `exclude_private` to drop them.

## Gates

None: scoring is local. Changing weights, keywords or exclusions is the user's call.

## Invocation

```bash
./skills/audience-scorer/scripts/score.sh output/<run>/01-engagers.json --out output/<run>/02-scored.json
```

## Inputs / Outputs

- In: `engager-miner` output; config from `--config`, `IGK_CONFIG` or `./brand-config.json`.
- Out: `{meta.score:{total, tier_a…tier_d, excluded, excluded_by_reason}, engagers:[{handle, score, tier, top_signal, sources, is_private, signals, last_engaged_at, reasons}], excluded:[{handle, excluded_reason, sources}]}`, best first. No comment text.

Next: `follow-list`.
