// engager-miner: collect the people who recently engaged with complementary brands on Instagram.
// Commenters on recent posts (default), plus optional likers and people who tagged the brand.
// Spend-gated: estimate first, --live (+ --ig-opt-in) to call treg.
import {
  parseArgs, usage, loadDotenv, spendGate, writeJson, log, die, sleep, rateDelay, isMain, isLive,
  requireHandle, intArg, truncate, daysSince, usd,
} from './core.mjs';
import { loadConfig, sourceHandles, ownHandle } from './config.mjs';
import * as treg from './providers/treg.mjs';

const HELP = `
Usage: mine.sh [brand ...] [--out FILE] [--live --ig-opt-in]

Collects the Instagram handles that engaged with each source brand's recent posts.
Brands come from the command line, else from "sources" in brand-config.json.

What counts as engagement (strongest first):
  tag       posted and tagged the brand (with --tagged; on by default in the config)
  comment   commented on a recent post (always on)
  like      liked a recent post (with --likers; weak signal, up to 100 likers per post)

Options:
  --posts N           recent posts per brand, 1-12 (default mining.posts_per_brand)
  --days N            only posts from the last N days (default mining.max_post_age_days)
  --comment-pages N   comment pages per post, ~15 comments each (default mining.comment_pages_per_post)
  --likers            also collect likers (or mining.include_likers)
  --no-likers         never collect likers
  --tagged            also collect posts that tag the brand (or mining.include_tagged)
  --no-tagged         skip tagged posts
  --tagged-pages N    pages of tagged posts, ~21 each (default mining.tagged_pages)
  --include-giveaways keep giveaway posts (skipped by default: their commenters are entering, not fans)
  --max-spend USD     stop the run before it spends more than this (default max_spend_usd, $2)
  --config FILE       brand config (default ./brand-config.json)
  --out FILE          write JSON here (default stdout)
  --live              call treg (spends). Without it: estimate only.
  --ig-opt-in         required for --live: the user accepted the Instagram data notice
`;

const GIVEAWAY = /\b(giveaway|give away|to enter|contest|sweepstakes?|win (a|an|one|this|these|the)\b|tag (\d+|one|two|three|a few) (friends?|people|mates))/i;

export function isGiveaway(caption) {
  return GIVEAWAY.test(String(caption || ''));
}

export function estimate({ brands, posts, commentPages, likers, tagged, taggedPages }) {
  const T = treg.TOOLS;
  const perBrand = { calls: 1 + posts * commentPages + (likers ? posts : 0) + (tagged ? taggedPages : 0) };
  perBrand.micro = T.posts.micro + posts * commentPages * T.comments.micro + (likers ? posts * T.likers.micro : 0) + (tagged ? taggedPages * T.tagged.micro : 0);
  return { calls: perBrand.calls * brands, micro: perBrand.micro * brands };
}

function addEvent(map, user, event) {
  let e = map.get(user.handle);
  if (!e) {
    e = { handle: user.handle, full_name: user.full_name || null, is_private: user.is_private, is_verified: user.is_verified, events: [] };
    map.set(user.handle, e);
  }
  if (user.account_type !== undefined && e.account_type === undefined) e.account_type = user.account_type;
  if (user.is_verified) e.is_verified = true;
  e.events.push(event);
}

export async function main(argv) {
  const args = parseArgs(argv, {
    flags: ['live', 'ig-opt-in', 'likers', 'no-likers', 'tagged', 'no-tagged', 'include-giveaways'],
    options: ['out', 'config', 'posts', 'days', 'comment-pages', 'tagged-pages', 'max-spend'],
  });
  usage(HELP, args);
  loadDotenv();
  const live = isLive(args);
  const { config, path: cfgPath } = loadConfig(args.config, { required: live });
  const m = config.mining;
  const brands = [...new Set((args._.length ? args._.map((b) => requireHandle(b, 'brand')) : sourceHandles(config)))];
  if (!brands.length) die('no source brands: pass handles (mine.sh brand_one brand_two) or fill "sources" in brand-config.json.', 2);
  const own = ownHandle(config);
  if (own && brands.includes(own)) die(`"${own}" is your own brand (brand.instagram); pick complementary brands as sources.`, 2);

  const opts = {
    brands: brands.length,
    posts: intArg(args.posts, m.posts_per_brand, { min: 1, max: 12, name: '--posts' }),
    days: intArg(args.days, m.max_post_age_days, { min: 1, max: 3650, name: '--days' }),
    commentPages: intArg(args.comment_pages, m.comment_pages_per_post, { min: 0, max: 50, name: '--comment-pages' }),
    likers: args.no_likers ? false : Boolean(args.likers || m.include_likers),
    tagged: args.no_tagged ? false : Boolean(args.tagged || m.include_tagged),
    taggedPages: intArg(args.tagged_pages, m.tagged_pages, { min: 0, max: 20, name: '--tagged-pages' }),
    skipGiveaways: args.include_giveaways ? false : m.skip_giveaway_posts !== false,
  };
  const maxSpend = args.max_spend !== undefined ? Number(args.max_spend) : config.max_spend_usd;
  if (!Number.isFinite(maxSpend) || maxSpend < 0) die('--max-spend must be a dollar amount >= 0', 2);

  const est = estimate(opts);
  const meta = {
    source: 'instagram',
    stage: 'mine',
    source_brands: brands,
    own_handle: own,
    window_days: opts.days,
    posts_per_brand: opts.posts,
    comment_pages_per_post: opts.commentPages,
    likers: opts.likers,
    tagged: opts.tagged,
    max_spend_usd: maxSpend,
    config_path: cfgPath,
    mined_at: new Date().toISOString(),
  };

  treg.requireOptIn(args, live);
  const what = `${brands.length} brand(s): posts, up to ${opts.commentPages} comment page(s) per post${opts.likers ? ', likers' : ''}${opts.tagged ? `, ${opts.taggedPages} tagged page(s)` : ''}; capped at ${usd(maxSpend * 1e6)}`;
  if (!spendGate(args, { calls: est.calls, micro: Math.min(est.micro, maxSpend * 1e6), what })) {
    writeJson({ meta: { ...meta, dry_run: true, estimated_calls: est.calls, estimated_usd: Number((est.micro / 1e6).toFixed(4)) }, engagers: [] }, args.out);
    return;
  }

  const l = treg.ledger(Math.round(maxSpend * 1e6));
  const map = new Map();
  const postsMeta = [];
  const counts = { posts_found: 0, posts_processed: 0, posts_skipped_old: 0, posts_skipped_giveaway: 0, comments: 0, likes: 0, tags: 0 };
  let stopped = null;
  const pause = () => sleep(rateDelay());

  try {
    for (const brand of brands) {
      log(`━ ${brand}: recent posts`);
      const json = await treg.call('posts', { body: { username: brand } }, l);
      const posts = json ? treg.postsOf(json) : [];
      counts.posts_found += posts.length;
      if (!posts.length) log(`${brand}: no posts returned (private, renamed, or no posts)`);
      const picked = [];
      for (const p of posts) {
        if (picked.length >= opts.posts) break;
        if (p.taken_at && daysSince(p.taken_at) > opts.days) { counts.posts_skipped_old++; continue; }
        if (opts.skipGiveaways && isGiveaway(p.caption)) { counts.posts_skipped_giveaway++; log(`${brand}: skipped giveaway post ${p.code}`); continue; }
        picked.push(p);
      }
      log(`${brand}: ${picked.length} post(s) in the last ${opts.days} day(s)`);

      for (const p of picked) {
        counts.posts_processed++;
        const pm = { brand, code: p.code, taken_at: p.taken_at, comment_count: p.comment_count, comments_pulled: 0, likers_pulled: 0 };
        postsMeta.push(pm);
        let cursor = null;
        for (let page = 0; page < opts.commentPages; page++) {
          await pause();
          const cj = await treg.call('comments', { body: cursor ? { shortcode: p.code, cursor } : { shortcode: p.code } }, l);
          if (!cj) break;
          const { comments, next } = treg.commentsOf(cj);
          for (const c of comments) {
            if (c.handle === brand) continue; // the brand replying to its own post
            addEvent(map, c, { type: 'comment', brand, post: p.code, at: c.created_at || p.taken_at, text: truncate(c.text, 140) });
            counts.comments++;
            pm.comments_pulled++;
          }
          if (!next || !comments.length) break;
          cursor = next;
        }
        if (opts.likers) {
          await pause();
          const lj = await treg.call('likers', { body: { url: p.url } }, l);
          for (const u of lj ? treg.likersOf(lj).likers : []) {
            if (u.handle === brand) continue;
            addEvent(map, u, { type: 'like', brand, post: p.code, at: p.taken_at });
            counts.likes++;
            pm.likers_pulled++;
          }
        }
      }

      if (opts.tagged) {
        let token = null;
        for (let page = 0; page < opts.taggedPages; page++) {
          await pause();
          const tj = await treg.call('tagged', { query: token ? { username: brand, pagination_token: token } : { username: brand } }, l);
          if (!tj) break;
          const { tags, next } = treg.taggedOf(tj);
          for (const t of tags) {
            if (t.handle === brand) continue;
            if (t.taken_at && daysSince(t.taken_at) > opts.days) continue;
            addEvent(map, t, { type: 'tag', brand, post: t.code, at: t.taken_at });
            counts.tags++;
          }
          if (!next) break;
          token = next;
        }
      }
    }
  } catch (e) {
    if (!(e instanceof treg.SpendCapReached)) throw e;
    stopped = 'spend_cap';
    log(`stopped early: the next call would pass the ${usd(maxSpend * 1e6)} spend cap. Results so far are kept.`);
  }

  const engagers = [...map.values()].sort((a, b) => b.events.length - a.events.length);
  const spend = treg.spendSummary(l);
  log(`posts ${counts.posts_processed} | comments ${counts.comments} | likes ${counts.likes} | tags ${counts.tags} | unique handles ${engagers.length} | spent $${spend.usd} in ${spend.calls} call(s)`);
  writeJson({ meta: { ...meta, ...counts, unique_engagers: engagers.length, posts: postsMeta, spend, ...(stopped ? { stopped_reason: stopped } : {}) }, engagers }, args.out);
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).catch((e) => die(e.stack || e.message));
