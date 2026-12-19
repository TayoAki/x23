// Follow tracker: one JSON file (state/tracker.json, gitignored) that remembers every handle put on a
// follow list and what happened next. It stores handles, source brands, score/tier and dates only.
//
// Statuses:
//   queued             on a follow list; not seen in your following yet
//   followed           you follow them (first seen in your following list)
//   followed_back      they follow you back
//   followed_us_first  they followed you before you followed them
//   dropped            they followed back, then unfollowed you
//   unfollowed         you followed them, then unfollowed (without a follow-back)
// Dates are when a check first saw the change, not the exact moment it happened.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, normalizeHandle, daysSince } from './core.mjs';

export const STATUSES = ['queued', 'followed', 'followed_back', 'followed_us_first', 'dropped', 'unfollowed'];

export function trackerPath() {
  if (process.env.IGK_TRACKER_FILE) return path.resolve(process.env.IGK_TRACKER_FILE);
  const local = path.resolve('state', 'tracker.json');
  if (fs.existsSync(local)) return local;
  const kit = path.join(ROOT, 'state', 'tracker.json');
  if (fs.existsSync(kit)) return kit;
  return local;
}

export function emptyTracker() {
  const now = new Date().toISOString();
  return { version: 1, account: null, created_at: now, updated_at: now, checks: [], handles: {} };
}

export function loadTracker(file = trackerPath()) {
  if (!fs.existsSync(file)) return emptyTracker();
  try {
    const s = JSON.parse(fs.readFileSync(file, 'utf8'));
    s.handles = s.handles || {};
    s.checks = Array.isArray(s.checks) ? s.checks : [];
    return s;
  } catch (e) {
    throw new Error(`tracker ${file} is not valid JSON (${e.message}); fix or move it before continuing`);
  }
}

export function saveTracker(state, file = trackerPath()) {
  state.updated_at = new Date().toISOString();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

/** Add handles from a follow list. Existing records are never overwritten. Returns handles added. */
export function queue(state, entries, now = new Date().toISOString()) {
  const added = [];
  for (const e of entries) {
    const h = normalizeHandle(e.handle);
    if (!h || state.handles[h]) continue;
    state.handles[h] = {
      status: 'queued',
      sources: e.sources || [],
      tier: e.tier || null,
      score: e.score ?? null,
      top_signal: e.top_signal || null,
      run_id: e.run_id || null,
      queued_at: now,
      followed_at: null,
      followed_back_at: null,
    };
    added.push(h);
  }
  return added;
}

/** Record follows by hand (no paid list pull). Returns handles changed. */
export function markFollowed(state, handles, now = new Date().toISOString()) {
  const changed = [];
  for (const raw of handles) {
    const h = normalizeHandle(raw);
    const r = h && state.handles[h];
    if (!r || r.status !== 'queued') continue;
    r.status = 'followed';
    r.followed_at = now;
    r.followed_source = 'marked';
    changed.push(h);
  }
  return changed;
}

export function markUnfollowed(state, handles, now = new Date().toISOString()) {
  const changed = [];
  for (const raw of handles) {
    const h = normalizeHandle(raw);
    const r = h && state.handles[h];
    if (!r) continue;
    if (r.status === 'followed') { r.status = 'unfollowed'; r.unfollowed_at = now; changed.push(h); }
    else if (r.status === 'followed_back' || r.status === 'dropped') { r.we_unfollowed_at = now; changed.push(h); }
  }
  return changed;
}

/**
 * Apply one check of your account's lists. following/followers are Sets of handles or null (not
 * pulled). A handle missing from a list only counts as "gone" when that list was pulled completely.
 */
export function applyCheck(state, { following = null, followingComplete = false, followers = null, followersComplete = false }, now = new Date().toISOString()) {
  const changes = { followed: [], followed_back: [], followed_us_first: [], unfollowed: [], dropped: [] };
  for (const [h, r] of Object.entries(state.handles)) {
    if (following) {
      if (following.has(h)) {
        r.last_seen_in_following = now;
        if (r.status === 'queued' || r.status === 'unfollowed') {
          r.status = 'followed';
          r.followed_at = r.followed_at || now;
          changes.followed.push(h);
        }
      } else if (followingComplete) {
        if (r.status === 'followed') {
          r.status = 'unfollowed';
          r.unfollowed_at = now;
          changes.unfollowed.push(h);
        } else if ((r.status === 'followed_back' || r.status === 'dropped') && !r.we_unfollowed_at) {
          r.we_unfollowed_at = now;
        }
      }
    }
    if (followers) {
      if (followers.has(h)) {
        r.last_seen_in_followers = now;
        if (r.status === 'followed' || r.status === 'unfollowed' || r.status === 'dropped') {
          r.status = 'followed_back';
          r.followed_back_at = r.followed_back_at || now;
          changes.followed_back.push(h);
        } else if (r.status === 'queued') {
          r.status = 'followed_us_first';
          r.followed_us_at = now;
          changes.followed_us_first.push(h);
        }
      } else if (followersComplete && (r.status === 'followed_back' || r.status === 'followed_us_first')) {
        r.status = 'dropped';
        r.dropped_at = now;
        changes.dropped.push(h);
      }
    }
  }
  return changes;
}

function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const rate = (a, b) => (b ? Number((a / b).toFixed(3)) : null);

function bucket(map, key, rec) {
  const k = key || 'unknown';
  const b = (map[k] = map[k] || { followed: 0, followed_back: 0 });
  b.followed++;
  if (rec.followed_back_at) b.followed_back++;
}

/** Follow-back report. Only handles you actually followed count toward the rates. */
export function report(state, { staleDays = 7, now = Date.now() } = {}) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const bySource = {};
  const byTier = {};
  const bySignal = {};
  const lag = [];
  const stale = [];
  let followed = 0;
  let followedBack = 0;
  for (const [h, r] of Object.entries(state.handles)) {
    counts[r.status] = (counts[r.status] || 0) + 1;
    if (!r.followed_at) continue;
    followed++;
    if (r.followed_back_at) {
      followedBack++;
      const d = (Date.parse(r.followed_back_at) - Date.parse(r.followed_at)) / 86400000;
      if (Number.isFinite(d)) lag.push(Math.max(0, d));
    }
    for (const s of (r.sources && r.sources.length ? r.sources : ['unknown'])) bucket(bySource, s, r);
    bucket(byTier, r.tier, r);
    bucket(bySignal, r.top_signal, r);
    if (r.status === 'followed' && daysSince(r.followed_at, now) >= staleDays) stale.push(h);
  }
  const withRates = (m) => Object.fromEntries(Object.entries(m)
    .sort((a, b) => b[1].followed - a[1].followed)
    .map(([k, v]) => [k, { ...v, rate: rate(v.followed_back, v.followed) }]));
  const last = state.checks.length ? state.checks[state.checks.length - 1] : null;
  return {
    account: state.account,
    tracked: Object.keys(state.handles).length,
    counts,
    followed,
    followed_back: followedBack,
    follow_back_rate: rate(followedBack, followed),
    median_days_to_follow_back: lag.length ? Number(median(lag).toFixed(1)) : null,
    by_source: withRates(bySource),
    by_tier: withRates(byTier),
    by_signal: withRates(bySignal),
    stale_after_days: staleDays,
    stale: stale.sort(),
    last_check: last,
  };
}
