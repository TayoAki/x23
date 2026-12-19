// brand-config.json: resolution, defaults and validation. No script hardcodes a brand or source.
// Adapted from first-1000-kit (MIT, Matt Berman).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, die, normalizeHandle } from './core.mjs';

export const PLACEHOLDER = /^REPLACE_ME/i;

export const DEFAULT_WEIGHTS = {
  tag: 35, // tagged the source brand in their own post
  extra_tag: 10, // each further tag (max 2)
  comment_first: 20, // first comment on a recent post
  comment_extra_post: 12, // each further post they commented on (max 3)
  quality: 10, // at least one comment with real words, not just emoji or @mentions
  keyword: 5, // a comment mentions one of scoring.keywords
  like: 4, // each liked post (max 4); only with likers on
  multi_brand: 10, // engaged with two or more source brands
  recent: 5, // last engagement within scoring.recent_days
};

export const DEFAULT_TIERS = { A: 50, B: 30, C: 15 };

export const DEFAULTS = {
  mining: {
    posts_per_brand: 8,
    max_post_age_days: 30,
    comment_pages_per_post: 4,
    include_likers: false,
    include_tagged: true,
    tagged_pages: 2,
    skip_giveaway_posts: true,
  },
  scoring: {
    keywords: [],
    spam_patterns: [],
    exclude_handles: [],
    exclude_name_patterns: ['shop', 'store', 'boutique', 'official', 'agency', 'marketing', 'media', 'promo', 'wholesale'],
    exclude_verified: true,
    exclude_private: false,
    exclude_business: true,
    recent_days: 7,
  },
  follow: { daily_cap: 25, tiers: 'AB', stale_after_days: 7, max_list_pages: 40 },
  max_spend_usd: 2,
  retention_days: 30,
};

export function resolveConfigPath(explicit) {
  const candidates = [explicit, process.env.IGK_CONFIG, path.resolve('brand-config.json'), path.join(ROOT, 'brand-config.json')];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return path.resolve(c);
  }
  return null;
}

export function readConfigFile(p) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    return die(`brand config ${p} is not valid JSON: ${e.message}`, 2);
  }
}

const clone = (o) => JSON.parse(JSON.stringify(o));

export function withDefaults(cfg) {
  const c = clone(cfg || {});
  c.brand = c.brand || {};
  c.sources = Array.isArray(c.sources) ? c.sources : [];
  c.mining = { ...DEFAULTS.mining, ...(c.mining || {}) };
  const s = c.scoring || {};
  c.scoring = {
    ...DEFAULTS.scoring,
    ...s,
    weights: { ...DEFAULT_WEIGHTS, ...(s.weights || {}) },
    tiers: { ...DEFAULT_TIERS, ...(s.tiers || {}) },
  };
  for (const k of ['keywords', 'spam_patterns', 'exclude_handles', 'exclude_name_patterns']) {
    if (!Array.isArray(c.scoring[k])) c.scoring[k] = [];
  }
  c.follow = { ...DEFAULTS.follow, ...(c.follow || {}) };
  if (!Number.isFinite(c.max_spend_usd)) c.max_spend_usd = DEFAULTS.max_spend_usd;
  if (!Number.isFinite(c.retention_days)) c.retention_days = DEFAULTS.retention_days;
  return c;
}

/** The brand's own handle, or null while it is still a placeholder. */
export function ownHandle(cfg) {
  const v = cfg.brand && cfg.brand.instagram;
  if (!v || PLACEHOLDER.test(String(v))) return null;
  return normalizeHandle(v);
}

/** Source brand handles from config, skipping placeholders and invalid entries. */
export function sourceHandles(cfg) {
  return (cfg.sources || [])
    .map((s) => (typeof s === 'string' ? s : s && s.handle))
    .filter((h) => h && !PLACEHOLDER.test(String(h)))
    .map(normalizeHandle)
    .filter(Boolean);
}

/**
 * Load config or exit. Returns { config, path }.
 * opts.required (default true): exit 2 when no config file is found.
 */
export function loadConfig(explicit, opts = {}) {
  const required = opts.required !== false;
  const p = resolveConfigPath(explicit);
  if (!p) {
    if (!required) return { config: withDefaults({}), path: null };
    return die('no brand-config.json found. Run: cp brand-config.example.json brand-config.json (or pass --config FILE / set IGK_CONFIG).', 2);
  }
  return { config: withDefaults(readConfigFile(p)), path: p };
}

const isNum = (v, min = 0) => Number.isFinite(v) && v >= min;

/**
 * Validate a config. `forLive` makes the brand handle and sources hard errors (live runs need
 * them); otherwise they are warnings so a fresh copy of the example still validates.
 */
export function validateConfig(raw, { forLive = false } = {}) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { errors: ['config is not a JSON object'], warnings };
  const c = withDefaults(raw);
  const liveIssue = (msg) => (forLive ? errors : warnings).push(msg);

  const own = c.brand.instagram;
  if (!own) liveIssue('brand.instagram is required (your brand\'s Instagram handle, used for follow-back tracking)');
  else if (PLACEHOLDER.test(String(own))) liveIssue(`brand.instagram is still a placeholder ("${own}")`);
  else if (!normalizeHandle(own)) errors.push(`brand.instagram "${own}" is not a valid Instagram handle`);

  if (!Array.isArray(raw.sources)) liveIssue('sources is missing: list the complementary brands to pull engagers from');
  c.sources.forEach((s, i) => {
    const h = typeof s === 'string' ? s : s && s.handle;
    if (!h) errors.push(`sources[${i}] needs a "handle"`);
    else if (PLACEHOLDER.test(String(h))) liveIssue(`sources[${i}].handle is still a placeholder ("${h}")`);
    else if (!normalizeHandle(h)) errors.push(`sources[${i}].handle "${h}" is not a valid Instagram handle`);
  });
  if (!sourceHandles(c).length) liveIssue('no real source brands yet: add at least one to sources (or pass handles on the command line)');

  const m = c.mining;
  if (!Number.isInteger(m.posts_per_brand) || m.posts_per_brand < 1 || m.posts_per_brand > 12) errors.push('mining.posts_per_brand must be 1-12 (one treg call returns up to 12 posts)');
  if (!isNum(m.max_post_age_days, 1)) errors.push('mining.max_post_age_days must be a number >= 1');
  if (!Number.isInteger(m.comment_pages_per_post) || m.comment_pages_per_post < 0 || m.comment_pages_per_post > 50) errors.push('mining.comment_pages_per_post must be 0-50');
  if (!Number.isInteger(m.tagged_pages) || m.tagged_pages < 0 || m.tagged_pages > 20) errors.push('mining.tagged_pages must be 0-20');

  for (const [k, v] of Object.entries(c.scoring.weights)) if (!Number.isFinite(v)) errors.push(`scoring.weights.${k} must be a number`);
  const t = c.scoring.tiers;
  if (!(isNum(t.A) && isNum(t.B) && isNum(t.C) && t.A >= t.B && t.B >= t.C)) errors.push('scoring.tiers must be numbers with A >= B >= C');
  for (const p of c.scoring.spam_patterns) {
    try { new RegExp(p, 'i'); } catch { errors.push(`scoring.spam_patterns: "${p}" is not a valid regular expression`); }
  }

  const f = c.follow;
  if (!Number.isInteger(f.daily_cap) || f.daily_cap < 1 || f.daily_cap > 500) errors.push('follow.daily_cap must be 1-500');
  else if (f.daily_cap > 50) warnings.push(`follow.daily_cap is ${f.daily_cap}: Instagram limits follow actions, and new accounts get blocked fastest. Start low.`);
  if (!/^[ABCD]+$/.test(String(f.tiers))) errors.push('follow.tiers must be letters from ABCD, e.g. "AB"');
  if (!isNum(f.stale_after_days, 1)) errors.push('follow.stale_after_days must be a number >= 1');
  if (!Number.isInteger(f.max_list_pages) || f.max_list_pages < 1) errors.push('follow.max_list_pages must be a whole number >= 1');

  if (!isNum(c.max_spend_usd, 0)) errors.push('max_spend_usd must be a number >= 0');
  if (!isNum(c.retention_days, 1)) errors.push('retention_days must be a positive number');
  return { errors, warnings };
}
