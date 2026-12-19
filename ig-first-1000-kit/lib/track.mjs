// follow-tracker: pull your account's following and followers lists through treg, update the
// tracker (queued -> followed -> followed back), and report follow-back rates. Spend-gated.
import { parseArgs, usage, loadDotenv, spendGate, writeJson, writeText, log, die, sleep, rateDelay, isMain, isLive, requireHandle, intArg, usd } from './core.mjs';
import { loadConfig, ownHandle } from './config.mjs';
import * as treg from './providers/treg.mjs';
import { loadTracker, saveTracker, applyCheck, report, trackerPath } from './tracker.mjs';
import { printReport } from './report.mjs';

const HELP = `
Usage: track.sh [--account handle] [--out report.json] [--live --ig-opt-in]

Pulls your account's following and followers lists, then marks each tracked handle as followed,
followed back, dropped (followed back, then unfollowed you) or unfollowed. Prints the follow-back
report. Your account must be public for the lists to be readable.

Options:
  --account HANDLE   your Instagram handle (default brand.instagram)
  --followers-only   skip the following list (use mark.sh to record who you followed)
  --max-pages N      page cap per list (default follow.max_list_pages); a capped list is treated as
                     incomplete, so nobody is marked unfollowed or dropped from it
  --stale-days N     "no follow-back yet" threshold for the unfollow-candidates list
  --stale-out FILE   write those candidates, one handle per line
  --out FILE         write the report JSON here (default stdout)
  --max-spend USD    stop before spending more than this (default max_spend_usd)
  --live             call treg (spends). Without it: estimate only.
  --ig-opt-in        required for --live
`;

async function pullList(kind, account, maxPages, l) {
  const users = new Set();
  let token = null;
  let pages = 0;
  let complete = false;
  let total = null;
  while (pages < maxPages) {
    if (pages) await sleep(rateDelay());
    const json = await treg.call(kind, { query: token ? { username: account, pagination_token: token } : { username: account } }, l);
    pages++;
    if (!json) return { users, pages, complete: false, total, failed: true };
    const r = treg.usersOf(json);
    total = r.total ?? total;
    for (const u of r.users) users.add(u.handle);
    if (!r.next) { complete = true; break; }
    token = r.next;
  }
  if (!complete) log(`${kind}: stopped at the ${maxPages}-page cap with ${users.size} handle(s); treated as incomplete`);
  // Instagram can end the list early for big accounts; a short list next to a much larger total is incomplete.
  if (complete && Number.isFinite(total) && users.size < total * 0.9) {
    complete = false;
    log(`${kind}: got ${users.size} of ${total}; treated as incomplete`);
  }
  return { users, pages, complete, total };
}

export async function main(argv) {
  const args = parseArgs(argv, { flags: ['live', 'ig-opt-in', 'followers-only'], options: ['account', 'out', 'max-pages', 'stale-days', 'stale-out', 'config', 'max-spend'] });
  usage(HELP, args);
  loadDotenv();
  const live = isLive(args);
  const { config } = loadConfig(args.config, { required: false });
  const account = args.account ? requireHandle(args.account, '--account') : ownHandle(config);
  if (!account) die('no account: pass --account your_handle or set brand.instagram in brand-config.json.', 2);
  const maxPages = intArg(args.max_pages, config.follow.max_list_pages, { min: 1, max: 1000, name: '--max-pages' });
  const staleDays = intArg(args.stale_days, config.follow.stale_after_days, { min: 1, max: 365, name: '--stale-days' });
  const maxSpend = args.max_spend !== undefined ? Number(args.max_spend) : config.max_spend_usd;
  if (!Number.isFinite(maxSpend) || maxSpend < 0) die('--max-spend must be a dollar amount >= 0', 2);

  const state = loadTracker();
  if (state.account && state.account !== account) die(`the tracker belongs to @${state.account}, not @${account}. Use IGK_TRACKER_FILE for another account.`, 2);

  // Estimate from the last check's totals when there is one; otherwise the page cap.
  const last = state.checks[state.checks.length - 1];
  const pagesFor = (total, size) => (Number.isFinite(total) ? Math.min(maxPages, Math.ceil((total * 1.2 + 1) / size)) : maxPages);
  const fPages = pagesFor(last && last.followers_total, treg.PAGE_SIZE.followers);
  const gPages = args.followers_only ? 0 : pagesFor(last && last.following_total, treg.PAGE_SIZE.following);
  const est = { calls: fPages + gPages, micro: fPages * treg.TOOLS.followers.micro + gPages * treg.TOOLS.following.micro };

  treg.requireOptIn(args, live);
  const what = `@${account}: followers${args.followers_only ? '' : ' + following'} lists (${last ? 'sized from the last check' : `up to ${maxPages} page(s) each`})`;
  if (!spendGate(args, { calls: est.calls, micro: est.micro, what })) {
    const r = report(state, { staleDays });
    writeJson({ dry_run: true, estimated_calls: est.calls, estimated_usd: Number((est.micro / 1e6).toFixed(4)), report: r }, args.out);
    return;
  }

  const l = treg.ledger(Math.round(maxSpend * 1e6));
  let following = null;
  let followers = null;
  try {
    if (!args.followers_only) {
      log(`pulling @${account} following`);
      following = await pullList('following', account, maxPages, l);
    }
    log(`pulling @${account} followers`);
    followers = await pullList('followers', account, maxPages, l);
  } catch (e) {
    if (!(e instanceof treg.SpendCapReached)) throw e;
    log(`stopped: the next call would pass the ${usd(maxSpend * 1e6)} spend cap. Only lists pulled in full are used.`);
  }
  if (followers && followers.users.size === 0 && followers.failed) die(`could not read @${account}'s followers. Is the account public and spelled right?`, 1);

  const now = new Date().toISOString();
  const changes = applyCheck(state, {
    following: following ? following.users : null,
    followingComplete: Boolean(following && following.complete),
    followers: followers ? followers.users : null,
    followersComplete: Boolean(followers && followers.complete),
  }, now);
  const tracked = new Set(Object.keys(state.handles));
  const organic = followers ? [...followers.users].filter((h) => !tracked.has(h)).length : null;
  state.account = account;
  const spend = treg.spendSummary(l);
  state.checks.push({
    at: now,
    followers_seen: followers ? followers.users.size : null,
    followers_total: followers ? followers.total : null,
    followers_complete: Boolean(followers && followers.complete),
    following_seen: following ? following.users.size : null,
    following_total: following ? following.total : null,
    following_complete: Boolean(following && following.complete),
    organic_followers: organic,
    changes: Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.length])),
    spend_usd: spend.usd,
  });
  saveTracker(state);
  log(`tracker updated (${trackerPath()}): +${changes.followed.length} followed, +${changes.followed_back.length} followed back, ${changes.dropped.length} dropped, ${changes.unfollowed.length} unfollowed; spent $${spend.usd}`);

  const r = report(state, { staleDays });
  printReport(r);
  if (args.stale_out) writeText(r.stale.join('\n') + (r.stale.length ? '\n' : ''), args.stale_out);
  writeJson({ report: r, changes, spend }, args.out);
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).catch((e) => die(e.stack || e.message));
