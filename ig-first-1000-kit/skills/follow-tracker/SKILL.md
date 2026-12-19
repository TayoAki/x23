---
name: follow-tracker
description: "Track who followed back. Pull the brand's own Instagram followers (and following) lists through treg.to, update every handle from the follow lists (queued, followed, followed back, dropped, unfollowed), and report follow-back rates overall, by source brand, tier and signal, plus who hasn't followed back after N days. Use for 'did they follow back', 'follow-back rate', 'which brand's audience works best', 'who should I unfollow'. track.sh spends treg credits; report.sh and mark.sh are free."
---

# Follow Tracker

| Status | Meaning |
|---|---|
| `queued` | on a follow list; not seen in your following yet |
| `followed` | you follow them |
| `followed_back` | they follow you back |
| `followed_us_first` | they followed you before you followed them |
| `dropped` | they followed back, then unfollowed you |
| `unfollowed` | you followed them, then unfollowed, with no follow-back |

Dates are when a check first saw the change, not the exact moment. A list that was cut short (page cap, Instagram ending it early, spend cap) is treated as incomplete: it can add follows and follow-backs, but nobody is marked unfollowed or dropped from it.

The report counts only handles you actually followed, and breaks the follow-back rate down by source brand, tier and top signal. That tells the user which complementary brands to pull from next. The "no follow-back after N days" list is a set of unfollow candidates; whether to unfollow is the user's call, done by hand and gently (mass unfollowing is what Instagram flags most).

## Gates

- `track.sh` is paid: about 1 call per 35–47 followers plus 1 per 200 following. Run it without `--live` first, show the estimate, and wait for a yes. It also needs the Instagram data opt-in.
- `--followers-only` halves the cost when the user records follows with `mark.sh` (free).
- `report.sh` and `mark.sh` are local and free.
- The account must be public for its lists to be readable.

## Invocation

```bash
# after the user follows today's list (free)
./skills/follow-tracker/scripts/mark.sh followed --file today.txt
# a few days later: estimate, then the real check
./skills/follow-tracker/scripts/track.sh --followers-only
./skills/follow-tracker/scripts/track.sh --followers-only --live --ig-opt-in --stale-out unfollow-candidates.txt
# any time, free
./skills/follow-tracker/scripts/report.sh
```

Options (`track.sh`): `--account HANDLE` (default `brand.instagram`), `--max-pages N`, `--stale-days N`, `--stale-out FILE`, `--max-spend USD`, `--out FILE`.

## Inputs / Outputs

- In: the tracker (`state/tracker.json`, or `IGK_TRACKER_FILE`). Env: `TREG_TOKEN`.
- Out: the updated tracker (one entry per check under `checks`), and a report `{tracked, counts, followed, followed_back, follow_back_rate, median_days_to_follow_back, by_source, by_tier, by_signal, stale}`.
