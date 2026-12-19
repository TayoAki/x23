// brand-finder: accounts Instagram treats as similar to a seed brand, as candidate sources.
// Optional follower counts (one profile call each) help pick mid-sized brands. Spend-gated.
import { parseArgs, usage, loadDotenv, spendGate, writeJson, log, die, sleep, rateDelay, isMain, isLive, requireHandle, intArg } from './core.mjs';
import { loadConfig, ownHandle, sourceHandles } from './config.mjs';
import * as treg from './providers/treg.mjs';

const HELP = `
Usage: find-brands.sh <seed_handle> [--out FILE] [--with-profiles] [--limit N] [--live --ig-opt-in]

Lists accounts similar to a brand you like (Instagram's "similar accounts"). Show the list to the
user and let them pick sources; this does not change brand-config.json.

Options:
  --with-profiles   also look up each candidate's follower count and bio (one call each)
  --limit N         candidates to look up with --with-profiles (default 20)
  --min-followers N / --max-followers N   with --with-profiles, flag candidates in this range as
                    "good size" (default 10000-250000: big enough for engagement, small enough
                    that comments are real people)
  --live            call treg (spends). Without it: estimate only.
  --ig-opt-in       required for --live

Very large accounts sometimes return nothing (the provider refuses them, and does not charge).
`;

export async function main(argv) {
  const args = parseArgs(argv, { flags: ['live', 'ig-opt-in', 'with-profiles'], options: ['out', 'limit', 'config', 'min-followers', 'max-followers'] });
  usage(HELP, args);
  loadDotenv();
  const live = isLive(args);
  if (!args._[0]) die('give a seed brand handle. See --help.', 2);
  const seed = requireHandle(args._[0], 'seed');
  const { config } = loadConfig(args.config, { required: false });
  const limit = intArg(args.limit, 20, { min: 1, max: 80, name: '--limit' });
  const minF = intArg(args.min_followers, 10000, { min: 0, name: '--min-followers' });
  const maxF = intArg(args.max_followers, 250000, { min: 0, name: '--max-followers' });
  const est = {
    calls: 1 + (args.with_profiles ? limit : 0),
    micro: treg.TOOLS.similar.micro + (args.with_profiles ? limit * treg.TOOLS.profile.micro : 0),
  };
  const meta = { stage: 'find-brands', seed, with_profiles: Boolean(args.with_profiles), found_at: new Date().toISOString() };

  treg.requireOptIn(args, live);
  if (!spendGate(args, { calls: est.calls, micro: est.micro, what: `similar accounts to @${seed}${args.with_profiles ? ` + up to ${limit} profile lookups` : ''}` })) {
    writeJson({ meta: { ...meta, dry_run: true, estimated_calls: est.calls }, candidates: [] }, args.out);
    return;
  }

  const l = treg.ledger(Math.round(config.max_spend_usd * 1e6));
  const json = await treg.call('similar', { query: { username: seed } }, l);
  const own = ownHandle(config);
  const already = new Set(sourceHandles(config));
  let candidates = json ? treg.usersOf(json).users : [];
  if (!json) log(`no similar accounts returned for @${seed}. Try a smaller brand as the seed.`);
  candidates = candidates
    .filter((c) => c.handle !== seed && c.handle !== own)
    .map((c) => ({ handle: c.handle, full_name: c.full_name, is_private: c.is_private, is_verified: c.is_verified, already_a_source: already.has(c.handle) }));
  const usable = candidates.filter((c) => !c.is_private);
  log(`${candidates.length} similar account(s); ${candidates.length - usable.length} private (their posts can't be read)`);

  if (args.with_profiles) {
    for (const c of usable.slice(0, limit)) {
      await sleep(rateDelay());
      const pj = await treg.call('profile', { body: { username: c.handle } }, l);
      if (!pj) continue;
      const p = treg.profileOf(pj);
      Object.assign(c, { followers: p.followers, posts_count: p.posts_count, biography: p.biography, good_size: Number.isFinite(p.followers) ? p.followers >= minF && p.followers <= maxF : null });
    }
  }
  const spend = treg.spendSummary(l);
  log(`spent $${spend.usd} in ${spend.calls} call(s)`);
  writeJson({ meta: { ...meta, candidates: usable.length, spend }, candidates: usable }, args.out);
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).catch((e) => die(e.stack || e.message));
