# Live smoke test

The eval suite runs entirely against a local mock of treg. The mock's response shapes were copied from
real treg answers. Before relying on a new release, run one minimal call per tool with your own token
and record the result here. Don't follow anyone as part of this test.

## 2026-12-19: shape check while building the kit

Calls made directly against treg.to on public brand accounts. Only structure was recorded: no handles
were saved, and none are in the fixtures.

| Tool | Served by | Charged | Result |
|---|---|---|---|
| `treg.instagram.user.posts` | crawl4ai | $0.0009 | 12 posts: `code`, `caption`, `comments` (count), `likes`, `taken_at` (ISO), `url`. Doesn't page. |
| `treg.instagram.post.comments` | tikhub | $0.002 / page | ~15 per page; `user.username`, `is_private`, `is_verified`, `text`, `created_at` (unix); `output.next_cursor` pages correctly (`cursor` in the body), with no overlap between pages. |
| `anyapi.instagram.post_likers` | AnyAPI | $0.00105 | 100 likers (`username`, `private`, `verified`), `totalLikes`; no cursor. |
| `tikhub.x.instagram-v2-fetch-user-tagged-posts` | tikhub | $0.002 | ~21 per page, `user.username` and `account_type`, `taken_at` (unix), `data.pagination_token`. Not sorted by date, so the kit filters by age. |
| `tikhub.x.instagram-v2-fetch-user-followers` | tikhub | $0.002 | 36–47 per page. For very large accounts the list ended after page 1 (no token), so the kit treats a short list as incomplete. |
| `tikhub.x.instagram-v2-fetch-user-following` | tikhub | $0.002 | 200 per page with `pagination_token`. |
| `tikhub.x.instagram-v2-fetch-similar-users` | tikhub | $0.002 | 80 accounts for a mid-sized brand. A very large brand got HTTP 400, not charged. |
| `treg.instagram.user.profile` | crawl4ai | $0.00094 | `followers`, `following`, `posts_count`, `biography`. |

## Before a release

| Check | Command | Cost | Date | Result |
|---|---|---|---|---|
| Whole pipeline, one brand, 1 post, 1 comment page | `./run.sh --live --ig-opt-in --posts 1 --comment-pages 1 --no-tagged --limit 5 --no-track <brand>` | $0.0029 (estimate $0.0029) | 2026-12-19 | pass: 15 commenters, 14 scored (B 6, C 8), 1 verified excluded; 5-line handles-only list |
| Follower list pull, 1 page, on a very large public account | `./skills/follow-tracker/scripts/track.sh --account <brand> --followers-only --max-pages 1 --live --ig-opt-in` | $0.002 | 2026-12-19 | pass: 36 followers parsed; list correctly treated as incomplete (36 of ~5.5M) |
| Follow-back check on your own public account | `./skills/follow-tracker/scripts/track.sh --followers-only --live --ig-opt-in` | ~$0.002 per 35 followers | — | not run (needs the brand's own account) |

Note: both live runs above went through an HTTPS egress proxy, which Node's built-in `fetch` only uses
with `NODE_USE_ENV_PROXY=1` (Node >= 22.21). Without it, the proxy's injected treg credentials were
not applied and treg answered 401.
