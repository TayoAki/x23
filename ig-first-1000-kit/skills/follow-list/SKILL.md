---
name: follow-list
description: "Write today's batch of Instagram handles to follow (plain text, one handle per line, best first) from the scored audience, capped per day, and queue them in the follow tracker so follow-backs can be measured and nobody is listed twice. Use when the user asks for 'the list', 'who should I follow today', or the next batch. Local and free; the user does the following by hand."
---

# Follow List

The output is handles only, ready to work through in the Instagram app. Each handle is also recorded in the tracker (`state/tracker.json`) with its source brands, tier, score and top signal, so `follow-tracker` can report which brands' audiences follow back best.

## Gates

- Local and free, no approval needed.
- Nothing here follows anyone. The user follows by hand. Never automate it (no browser automation, no tools that need their Instagram login).
- The default batch is `follow.daily_cap` (25). Instagram doesn't publish its follow limits and blocks new accounts fastest; suggest starting low, spreading follows through the day, and raising the cap slowly. Don't raise it in the config without the user.

## Invocation

```bash
./skills/follow-list/scripts/follow-list.sh output/<run>/02-scored.json --out today.txt
# tomorrow: the next batch from the same scores (already-queued handles are skipped)
./skills/follow-list/scripts/follow-list.sh output/<run>/02-scored.json --out today.txt
# preview C-tier without queueing anything
./skills/follow-list/scripts/follow-list.sh output/<run>/02-scored.json --tiers C --no-track
```

Options: `--limit N`, `--tiers AB`, `--json FILE` (the batch with scores and sources, for review), `--no-track`.

## Inputs / Outputs

- In: `audience-scorer` output.
- Out: a text file, one handle per line. Tracker: each handle added as `queued`.

Next: the user follows them, then `./skills/follow-tracker/scripts/mark.sh followed --file today.txt` (free), and `follow-tracker` a few days later.
