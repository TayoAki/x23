// follow-tracker report: follow-back rates from the tracker. Local and free (no list pull).
import { parseArgs, usage, writeJson, writeText, die, isMain, intArg } from './core.mjs';
import { loadConfig } from './config.mjs';
import { loadTracker, report, trackerPath } from './tracker.mjs';

const HELP = `
Usage: report.sh [--out report.json] [--stale-days N] [--stale-out FILE]

Reads the follow tracker and prints follow-back rates overall, by source brand, by tier and by
signal, plus handles you followed that have not followed back after --stale-days. Spends nothing;
run track.sh first for fresh numbers.
`;

const pct = (r) => (r === null || r === undefined ? '—' : `${Math.round(r * 100)}%`);

export function printReport(r, out = process.stderr) {
  const w = (s) => out.write(s + '\n');
  w('');
  w(`━━ Follow-back report${r.account ? ` for @${r.account}` : ''}`);
  w(`  tracked: ${r.tracked} | queued ${r.counts.queued} | followed ${r.counts.followed} | followed back ${r.counts.followed_back} | dropped ${r.counts.dropped} | unfollowed ${r.counts.unfollowed} | followed you first ${r.counts.followed_us_first}`);
  w(`  follow-back rate: ${pct(r.follow_back_rate)} (${r.followed_back} of ${r.followed} you followed)${r.median_days_to_follow_back !== null ? `, median ${r.median_days_to_follow_back} day(s)` : ''}`);
  const table = (title, m) => {
    const rows = Object.entries(m);
    if (!rows.length) return;
    w(`  ${title}:`);
    for (const [k, v] of rows) w(`    ${k.padEnd(28)} ${String(v.followed_back).padStart(4)} / ${String(v.followed).padEnd(5)} ${pct(v.rate)}`);
  };
  table('by source brand', r.by_source);
  table('by tier', r.by_tier);
  table('by signal', r.by_signal);
  w(`  no follow-back after ${r.stale_after_days}+ day(s): ${r.stale.length}${r.stale.length ? ' (unfollow candidates; your call)' : ''}`);
  if (r.last_check) w(`  last check: ${r.last_check.at}${r.last_check.organic_followers !== null ? `, ${r.last_check.organic_followers} follower(s) not from your lists` : ''}`);
  w('');
}

export async function main(argv) {
  const args = parseArgs(argv, { options: ['out', 'stale-days', 'stale-out', 'config'] });
  usage(HELP, args);
  const { config } = loadConfig(args.config, { required: false });
  const staleDays = intArg(args.stale_days, config.follow.stale_after_days, { min: 1, max: 365, name: '--stale-days' });
  const state = loadTracker();
  if (!Object.keys(state.handles).length) process.stderr.write(`tracker ${trackerPath()} has no handles yet: run follow-list.sh first.\n`);
  const r = report(state, { staleDays });
  printReport(r);
  if (args.stale_out) writeText(r.stale.join('\n') + (r.stale.length ? '\n' : ''), args.stale_out);
  writeJson(r, args.out);
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).catch((e) => die(e.stack || e.message));
