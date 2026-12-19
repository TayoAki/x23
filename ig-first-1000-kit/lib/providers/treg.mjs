// treg.to adapter: every Instagram data call in the kit goes through here, so a tool can be swapped
// in one place. treg proxies each call to a third-party data provider and bills it per call.
//   Base URL: IGK_TREG_BASE (default https://treg.to; tests point it at the local mock).
//   Auth:     TREG_TOKEN, sent as the X-Treg-Token header (optional where a proxy injects it).
//             TREG_ORG, sent as X-Treg-Org, only for a personal sign-in token.
// Response shapes were checked against live treg calls on 2026-12-19 (see docs/live-smoke.md).
import { request, assertAllowedUrl } from '../http.mjs';
import { baseUrl, die, log, normalizeHandle, toIso, truncate } from '../core.mjs';

// Catalog tool ids and list prices in micro-USD (1,000,000 = $1). Prices are for estimates only:
// the real charge is read from each answer's X-Treg-Cost-Micro header.
export const TOOLS = {
  posts: { id: 'treg.instagram.user.posts', method: 'POST', micro: 900, what: "a brand's recent posts (up to 12)" },
  comments: { id: 'treg.instagram.post.comments', method: 'POST', micro: 2000, what: 'one page of comments (~15)' },
  likers: { id: 'anyapi.instagram.post_likers', method: 'POST', micro: 2400, what: 'likers of one post (up to 100)' },
  tagged: { id: 'tikhub.x.instagram-v2-fetch-user-tagged-posts', method: 'GET', micro: 2000, what: 'one page of posts tagging a brand (~21)' },
  followers: { id: 'tikhub.x.instagram-v2-fetch-user-followers', method: 'GET', micro: 2000, what: 'one page of followers (~35-47)' },
  following: { id: 'tikhub.x.instagram-v2-fetch-user-following', method: 'GET', micro: 2000, what: 'one page of following (~200)' },
  similar: { id: 'tikhub.x.instagram-v2-fetch-similar-users', method: 'GET', micro: 2000, what: 'accounts similar to a brand (~80)' },
  profile: { id: 'treg.instagram.user.profile', method: 'POST', micro: 940, what: "one account's public profile" },
};

// Smallest page sizes seen live, so estimates err high (followers pages came back with 36-47).
export const PAGE_SIZE = { comments: 15, followers: 35, following: 200, tagged: 21 };

export function config() {
  return { base: baseUrl('IGK_TREG_BASE', 'https://treg.to') };
}

function headers() {
  const h = {};
  if (process.env.TREG_TOKEN) h['x-treg-token'] = process.env.TREG_TOKEN;
  if (process.env.TREG_ORG) h['x-treg-org'] = process.env.TREG_ORG;
  return h;
}

export class SpendCapReached extends Error {
  constructor(spent, cap) {
    super(`spend cap reached (${spent} of ${cap} micro-USD)`);
    this.name = 'SpendCapReached';
  }
}

/** Tracks calls and real spend for one run. capMicro stops the run before it would pass the cap. */
export function ledger(capMicro = Infinity) {
  return { calls: 0, micro: 0, failed: 0, capMicro, byTool: {} };
}

export function spendSummary(l) {
  return { calls: l.calls, failed: l.failed, usd: Number((l.micro / 1e6).toFixed(4)), by_tool: l.byTool };
}

/**
 * Call one catalog tool. Returns the parsed body, or null for a miss the run can skip
 * (unknown account, provider failure that is not billed). Auth, balance and treg's own errors exit.
 */
export async function call(name, { query, body } = {}, l = ledger()) {
  const tool = TOOLS[name];
  if (!tool) die(`unknown treg tool ${name}`, 1);
  if (l.micro + tool.micro > l.capMicro) throw new SpendCapReached(l.micro, l.capMicro);
  const { base } = config();
  assertAllowedUrl(base);
  let url = `${base}/call/${tool.id}`;
  if (query) {
    const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== ''));
    const s = qs.toString();
    if (s) url += `?${s}`;
  }
  const res = await request(url, { method: tool.method, headers: headers(), body: tool.method === 'POST' ? (body || {}) : undefined, label: `treg ${name}` });
  const cost = Number(res.headers.get('x-treg-cost-micro')) || 0;
  l.calls++;
  l.micro += cost;
  const t = (l.byTool[name] = l.byTool[name] || { calls: 0, micro: 0 });
  t.calls++;
  t.micro += cost;

  if (res.status === 0) die(`treg ${name}: network error (${res.error}).`, 1);
  if (res.status === 401 || res.status === 403) {
    die(`treg ${name}: HTTP ${res.status}. treg did not accept the credentials. Set TREG_TOKEN in .env (a treg.to API key; see SETUP.md), or check TREG_ORG.${process.env.HTTPS_PROXY && process.env.NODE_USE_ENV_PROXY !== '1' ? ' HTTPS_PROXY is set: if your proxy injects treg credentials, re-run with NODE_USE_ENV_PROXY=1.' : ''}`, 3);
  }
  if (res.status === 402) die(`treg ${name}: HTTP 402 payment required. The treg team balance is empty, or no TREG_TOKEN was sent.`, 3);
  if (res.status === 429) die(`treg ${name}: still rate-limited (429) after retries. Stop and try again later.`, 4);
  if (res.status === 404 && res.headers.get('x-treg-error')) {
    die(`treg ${name}: the catalog tool ${tool.id} was not found. It may have been renamed; check https://treg.to/catalog/endpoints/${tool.id}.`, 1);
  }
  if (!res.ok) {
    l.failed++;
    const why = (res.json && (res.json.detail?.message || res.json.detail || res.json.message)) || `HTTP ${res.status}`;
    log(`treg ${name}: skipped (${truncate(typeof why === 'string' ? why : JSON.stringify(why), 160)})${cost ? '' : ', not charged'}`);
    return null;
  }
  if (res.headers.get('x-treg-upstream-failed')) {
    l.failed++;
    log(`treg ${name}: provider reported a failure inside a 2xx; skipped`);
    return null;
  }
  return res.json || {};
}

// Normalizers: provider shapes -> the kit's shapes. Routed tools (treg.*) can be served by
// different providers, so every reader accepts more than one layout.

function userFields(u = {}) {
  return {
    handle: normalizeHandle(u.username || u.user_name || u.handle),
    full_name: u.full_name || u.fullName || u.displayName || u.display_name || null,
    is_private: Boolean(u.is_private ?? u.private ?? u.isPrivate ?? false),
    is_verified: Boolean(u.is_verified ?? u.verified ?? u.isVerified ?? false),
    ...(u.account_type !== undefined ? { account_type: u.account_type } : {}),
  };
}

export function postsOf(json) {
  const o = (json && json.output) || json || {};
  const list = o.posts || o.items || o.data || [];
  return (Array.isArray(list) ? list : []).map((p) => {
    const code = p.code || p.shortcode || p.short_code || null;
    const caption = typeof p.caption === 'string' ? p.caption : (p.caption && p.caption.text) || p.text || '';
    const commentCount = typeof p.comments === 'number' ? p.comments : (p.comment_count ?? p.comments_count ?? null);
    return {
      code,
      url: p.url || (code ? `https://www.instagram.com/p/${code}/` : null),
      taken_at: toIso(p.taken_at ?? p.timestamp ?? p.created_at),
      caption: truncate(caption, 300),
      comment_count: commentCount,
      like_count: typeof p.likes === 'number' ? p.likes : (p.like_count ?? p.likes_count ?? null),
    };
  }).filter((p) => p.code);
}

export function commentsOf(json) {
  const o = (json && json.output) || json || {};
  const list = o.comments || o.items || (o.data && o.data.comments) || [];
  const comments = (Array.isArray(list) ? list : []).map((c) => {
    const u = c.user || c.owner || c.author || { username: c.username || c.owner_username };
    return {
      id: c.id || c.pk || null,
      ...userFields(u),
      text: String(c.text || c.comment || ''),
      created_at: toIso(c.created_at ?? c.created_at_utc ?? c.timestamp),
    };
  }).filter((c) => c.handle);
  return { comments, next: o.next_cursor || o.cursor_next || null };
}

export function likersOf(json) {
  const o = (json && json.output) || json || {};
  const d = o.data || o;
  const list = d.likers || d.users || d.items || [];
  return {
    likers: (Array.isArray(list) ? list : []).map(userFields).filter((u) => u.handle),
    total: d.totalLikes ?? d.total ?? null,
  };
}

/** tikhub list answers: { data: { data: { items, count, total }, pagination_token } } */
function tikhubList(json) {
  const d = (json && json.data) || {};
  const inner = d.data || d;
  return { items: Array.isArray(inner.items) ? inner.items : [], total: inner.total ?? null, next: d.pagination_token || null };
}

export function taggedOf(json) {
  const { items, total, next } = tikhubList(json);
  return {
    total,
    next,
    tags: items.map((it) => ({
      code: it.code || null,
      taken_at: toIso(it.taken_at),
      ...userFields(it.user || it.owner || {}),
    })).filter((t) => t.handle),
  };
}

export function usersOf(json) {
  const { items, total, next } = tikhubList(json);
  return { total, next, users: items.map(userFields).filter((u) => u.handle) };
}

export function profileOf(json) {
  const o = (json && json.output) || json || {};
  return {
    handle: normalizeHandle(o.username),
    full_name: o.full_name || null,
    followers: o.followers ?? o.follower_count ?? null,
    following: o.following ?? o.following_count ?? null,
    posts_count: o.posts_count ?? o.media_count ?? null,
    is_private: Boolean(o.is_private),
    is_verified: Boolean(o.is_verified),
    biography: truncate(o.biography || '', 200),
  };
}

// Opt-in gate --------------------------------------------------------------

export const NOTICE = `Instagram data in this kit comes from third-party providers through treg.to, not from Instagram's
official API. Automated collection of Instagram data conflicts with Instagram's Terms of Use, Meta has
taken legal action against scrapers, and providers can change or disappear. Never give any tool your
Instagram login or session cookies, and follow people by hand. Using this data is your decision (not
legal advice). To proceed after the user agrees, add --ig-opt-in (or set IGK_IG_OPT_IN=1 in .env).`;

export function optedIn(args) {
  return Boolean(args.ig_opt_in) || process.env.IGK_IG_OPT_IN === '1';
}

/** Dry runs print the notice; live runs without the opt-in stop with exit 3. */
export function requireOptIn(args, live) {
  if (optedIn(args)) return;
  process.stderr.write(`\n${NOTICE}\n\n`);
  if (live) die('refusing to call treg for Instagram data without --ig-opt-in.', 3);
}
