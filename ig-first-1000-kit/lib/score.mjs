// audience-scorer: deterministic, config-driven score (0-100) and tier for each engaged handle.
// Repeat engagement beats a single action; tagging the brand beats commenting; commenting beats liking.
// Exclusions move to `excluded` with a reason, never silently dropped. Comment text is not carried forward.
import { parseArgs, usage, readJson, writeJson, log, die, isMain, daysSince, normalizeHandle } from './core.mjs';
import { loadConfig, ownHandle, sourceHandles } from './config.mjs';
import { loadSuppression } from './suppression.mjs';
import { loadTracker, trackerPath } from './tracker.mjs';

const HELP = `
Usage: score.sh <01-engagers.json|-> [--out FILE] [--config brand-config.json] [--include-tracked]

Scores every engaged handle with scoring.* in brand-config.json. No network, no spend.
Default tiers: A >= 50, B >= 30, C >= 15, D < 15 (scoring.tiers).
Handles already on a follow list (in the tracker) are excluded unless --include-tracked.
`;

export const DEFAULT_SPAM = [
  /\b(check|visit) (out )?(my|our) (page|profile|bio|account|feed|store|shop)\b/i,
  /\b(dm|message|inbox) (me|us)\b/i,
  /\bdm (for|to)\b/i,
  /\bpromot(e|ion|ing)\b/i,
  /\bcollab(oration)?s?\b/i,
  /\bambassador/i,
  /\blink in (my |our )?bio\b/i,
  /\bfollow (me|back|for follow|4 follow)\b/i,
  /\b(f4f|l4l|s4s)\b/i,
  /\b(crypto|bitcoin|forex|nft|trading signals?)\b/i,
  /\bearn \$?\d/i,
  /\bsend (a |your |the )?pic/i,
  /\bonlyfans\b/i,
  /\bwhats ?app\b/i,
  /\bget (more )?followers\b/i,
];

const lc = (s) => String(s || '').toLowerCase();

export function realWords(text) {
  const t = String(text || '').replace(/https?:\/\/\S+/g, ' ').replace(/[@#][\p{L}\p{N}._]+/gu, ' ');
  return (t.match(/\p{L}{2,}/gu) || []).length;
}

export function isSpam(text, extra = []) {
  const t = String(text || '');
  return DEFAULT_SPAM.some((r) => r.test(t)) || extra.some((p) => new RegExp(p, 'i').test(t));
}

export function keywordHit(text, keywords) {
  const t = lc(text);
  return (keywords || []).find((k) => k && new RegExp(`(^|[^\\p{L}])${lc(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`, 'u').test(t)) || null;
}

export function nameMatch(e, patterns) {
  const tokens = [
    ...String(e.handle || '').split(/[._\d]+/),
    ...lc(e.full_name).split(/[^\p{L}]+/u),
  ].filter(Boolean);
  for (const p of (patterns || []).map(lc).filter(Boolean)) {
    if (tokens.some((t) => t === p || (p.length >= 5 && t.endsWith(p)))) return p;
  }
  return null;
}

export function tierFor(score, tiers) {
  if (score >= tiers.A) return 'A';
  if (score >= tiers.B) return 'B';
  if (score >= tiers.C) return 'C';
  return 'D';
}

export function signalsOf(e, cfg, now = Date.now()) {
  const ev = e.events || [];
  const distinct = (type) => new Set(ev.filter((x) => x.type === type).map((x) => `${x.brand}/${x.post}`)).size;
  const comments = ev.filter((x) => x.type === 'comment');
  const last = ev.map((x) => x.at).filter(Boolean).sort().pop() || null;
  return {
    tags: distinct('tag'),
    comment_posts: distinct('comment'),
    comments: comments.length,
    likes: distinct('like'),
    brands: [...new Set(ev.map((x) => x.brand))].sort(),
    quality: comments.some((c) => realWords(c.text) >= 3),
    keyword: comments.map((c) => keywordHit(c.text, cfg.scoring.keywords)).find(Boolean) || null,
    spam: comments.some((c) => isSpam(c.text, cfg.scoring.spam_patterns)),
    last_engaged_at: last,
    recent: last ? daysSince(last, now) <= cfg.scoring.recent_days : false,
  };
}

export function points(sig, w) {
  const parts = [];
  if (sig.tags) parts.push([w.tag + Math.min(sig.tags - 1, 2) * w.extra_tag, `tagged the brand${sig.tags > 1 ? ` ${sig.tags}x` : ''}`]);
  if (sig.comment_posts) parts.push([w.comment_first + Math.min(sig.comment_posts - 1, 3) * w.comment_extra_post, `commented on ${sig.comment_posts} post(s)`]);
  if (sig.quality) parts.push([w.quality, 'wrote a real comment']);
  if (sig.keyword) parts.push([w.keyword, `mentioned "${sig.keyword}"`]);
  if (sig.likes) parts.push([Math.min(sig.likes, 4) * w.like, `liked ${sig.likes} post(s)`]);
  if (sig.brands.length >= 2) parts.push([w.multi_brand, `engaged with ${sig.brands.length} source brands`]);
  if (sig.recent) parts.push([w.recent, 'engaged recently']);
  const total = Math.max(0, Math.min(100, Math.round(parts.reduce((a, [p]) => a + p, 0))));
  return { total, reasons: parts.map(([p, r]) => `${r} (+${p})`) };
}

export function exclusionReason(e, sig, cfg, ctx) {
  const s = cfg.scoring;
  if (ctx.own && e.handle === ctx.own) return 'own account';
  if (ctx.sources.has(e.handle)) return 'source brand';
  if (ctx.suppressed.has(e.handle)) return 'suppressed';
  if (ctx.excludeHandles.has(e.handle)) return 'excluded handle';
  if (ctx.tracked && ctx.tracked.has(e.handle)) return 'already tracked';
  if (s.exclude_verified && e.is_verified) return 'verified';
  if (s.exclude_private && e.is_private) return 'private';
  if (s.exclude_business && Number(e.account_type) === 2) return 'business account';
  const n = nameMatch(e, s.exclude_name_patterns);
  if (n) return `name: ${n}`;
  if (sig.spam) return 'spam or promo comment';
  return null;
}

export function scoreEngagers(engagers, cfg, ctx, now = Date.now()) {
  const scored = [];
  const excluded = [];
  for (const e of engagers) {
    const handle = normalizeHandle(e.handle);
    if (!handle) continue;
    const rec = { ...e, handle };
    const sig = signalsOf(rec, cfg, now);
    const why = exclusionReason(rec, sig, cfg, ctx);
    if (why) {
      excluded.push({ handle, excluded_reason: why, sources: sig.brands });
      continue;
    }
    const { total, reasons } = points(sig, cfg.scoring.weights);
    scored.push({
      handle,
      score: total,
      tier: tierFor(total, cfg.scoring.tiers),
      top_signal: sig.tags ? 'tag' : sig.comment_posts ? 'comment' : 'like',
      sources: sig.brands,
      is_private: Boolean(rec.is_private),
      signals: { tags: sig.tags, comment_posts: sig.comment_posts, likes: sig.likes, brands: sig.brands.length },
      last_engaged_at: sig.last_engaged_at,
      reasons,
    });
  }
  scored.sort((a, b) => b.score - a.score || String(b.last_engaged_at).localeCompare(String(a.last_engaged_at)) || a.handle.localeCompare(b.handle));
  return { scored, excluded };
}

export function contextFor(cfg, meta = {}, { includeTracked = false } = {}) {
  const tracker = loadTracker();
  return {
    own: ownHandle(cfg) || normalizeHandle(meta.own_handle),
    sources: new Set([...(meta.source_brands || []), ...sourceHandles(cfg)].map(normalizeHandle).filter(Boolean)),
    suppressed: loadSuppression().handles,
    excludeHandles: new Set(cfg.scoring.exclude_handles.map(normalizeHandle).filter(Boolean)),
    tracked: includeTracked ? null : new Set(Object.keys(tracker.handles)),
  };
}

export async function main(argv) {
  const args = parseArgs(argv, { flags: ['include-tracked'], options: ['out', 'config'] });
  usage(HELP, args);
  const { config, path: cfgPath } = loadConfig(args.config, { required: false });
  const data = await readJson(args._[0]);
  if (!data || !Array.isArray(data.engagers)) die('input has no "engagers" array (expected engager-miner output)', 2);
  const ctx = contextFor(config, data.meta, { includeTracked: args.include_tracked });
  const { scored, excluded } = scoreEngagers(data.engagers, config, ctx);
  const tiers = { A: 0, B: 0, C: 0, D: 0 };
  for (const s of scored) tiers[s.tier]++;
  const reasons = {};
  for (const x of excluded) { const k = x.excluded_reason.split(':')[0]; reasons[k] = (reasons[k] || 0) + 1; }
  const meta = { ...(data.meta || {}), stage: 'score', score: { total: scored.length, tier_a: tiers.A, tier_b: tiers.B, tier_c: tiers.C, tier_d: tiers.D, excluded: excluded.length, excluded_by_reason: reasons, config_path: cfgPath, tracker: trackerPath(), scored_at: new Date().toISOString() } };
  delete meta.posts;
  log(`scored ${scored.length}: A ${tiers.A} | B ${tiers.B} | C ${tiers.C} | D ${tiers.D} | excluded ${excluded.length}`);
  writeJson({ meta, engagers: scored, excluded }, args.out);
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).catch((e) => die(e.stack || e.message));
