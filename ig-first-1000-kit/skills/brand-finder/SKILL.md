---
name: brand-finder
description: "Optional first step. Find complementary Instagram brands to use as audience sources: accounts Instagram considers similar to a seed brand the user likes, optionally with follower counts to pick mid-sized ones. Use when the user asks 'which brands should I pull from', 'find brands like X', or has no sources yet. Spends a few treg calls; needs approval and the Instagram data opt-in."
---

# Brand Finder

The best source brands share your customer but don't sell your product. For a hat brand: streetwear tees, sneakers, skate, surf, outdoor or golf apparel, depending on the hat. Competitor hat brands work too: their audience already buys hats.

Mid-sized brands (roughly 10k–250k followers) usually beat giant ones. Giant brands attract bots, giveaway hunters and celebrities; mid-sized brands' commenters are real fans.

## Gates

- Paid: one treg call for the similar-accounts list, plus one per candidate with `--with-profiles`. Run without `--live` first, show the estimate, and wait for a yes.
- Needs the Instagram data opt-in (`--ig-opt-in` or `IGK_IG_OPT_IN=1`).
- Show the candidates to the user and let them choose. Don't add sources to `brand-config.json` without asking.

## Invocation

```bash
# estimate only
./skills/brand-finder/scripts/find-brands.sh some_brand_you_like --with-profiles
# after approval
./skills/brand-finder/scripts/find-brands.sh some_brand_you_like --with-profiles --live --ig-opt-in --out output/brands.json
```

Options: `--limit N` (profiles to look up, default 20), `--min-followers` / `--max-followers` (the "good size" range, default 10,000–250,000).

## Inputs / Outputs

- In: a seed handle. Env: `TREG_TOKEN`.
- Out: `{meta, candidates:[{handle, full_name, is_verified, already_a_source, followers?, posts_count?, biography?, good_size?}]}`. Private accounts are dropped: their posts can't be read.
- Very large seeds sometimes return nothing (the provider refuses them and doesn't charge). Try a smaller brand as the seed.

Next: add the chosen handles to `sources` in `brand-config.json` (with the user's OK), then `engager-miner`.
