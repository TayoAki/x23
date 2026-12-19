// follow-list: today's batch of handles to follow, one per line, and the tracker entry for each.
// Local and free. The user follows these by hand in the Instagram app; nothing here follows anyone.
import { parseArgs, usage, readJson, writeText, writeJson, log, die, isMain, intArg, normalizeHandle } from './core.mjs';
import { loadConfig } from './config.mjs';
import { loadSuppression } from './suppression.mjs';
import { loadTracker, saveTracker, queue, trackerPath } from './tracker.mjs';

const HELP = `
Usage: follow-list.sh <02-scored.json|-> [--out FILE.txt] [--limit N] [--tiers AB] [--no-track]

Writes the top handles (best score first) as plain text, one handle per line, and adds them to the
follow tracker as "queued" so later runs skip them and track.sh can measure follow-backs.

Options:
  --limit N      handles in this batch (default follow.daily_cap, 25)
  --tiers AB     tiers to take from (default follow.tiers, "AB")
  --json FILE    also write the batch with scores, tiers and sources (for review)
  --no-track     write the list but leave the tracker alone (previews)
  --config FILE  brand config
`;

export function pickBatch(scored, { tiers, limit, skip }) {
  const out = [];
  for (const s of scored) {
    if (out.length >= limit) break;
    const h = normalizeHandle(s.handle);
    if (!h || !tiers.includes(s.tier) || skip.has(h)) continue;
    out.push({ ...s, handle: h });
    skip.add(h);
  }
  return out;
}

export async function main(argv) {
  const args = parseArgs(argv, { flags: ['no-track'], options: ['out', 'limit', 'tiers', 'config', 'json'] });
  usage(HELP, args);
  const { config } = loadConfig(args.config, { required: false });
  const data = await readJson(args._[0]);
  if (!data || !Array.isArray(data.engagers)) die('input has no "engagers" array (expected audience-scorer output)', 2);
  const tiers = String(args.tiers || config.follow.tiers).toUpperCase();
  if (!/^[ABCD]+$/.test(tiers)) die('--tiers must be letters from ABCD, e.g. AB', 2);
  const limit = intArg(args.limit, config.follow.daily_cap, { min: 1, max: 1000, name: '--limit' });

  const state = loadTracker();
  const suppressed = loadSuppression().handles;
  const skip = new Set([...Object.keys(state.handles), ...suppressed]);
  const eligible = data.engagers.filter((s) => tiers.includes(s.tier) && !skip.has(normalizeHandle(s.handle))).length;
  const batch = pickBatch(data.engagers, { tiers, limit, skip });

  writeText(batch.map((b) => b.handle).join('\n') + (batch.length ? '\n' : ''), args.out);
  if (args.json) writeJson({ meta: { stage: 'follow-list', tiers, limit, created_at: new Date().toISOString() }, batch }, args.json);

  if (!args.no_track && batch.length) {
    const runId = (data.meta && data.meta.run_id) || null;
    const added = queue(state, batch.map((b) => ({ ...b, run_id: runId })));
    saveTracker(state);
    log(`tracker: queued ${added.length} handle(s) in ${trackerPath()}`);
  } else if (args.no_track) {
    log('tracker: not updated (--no-track)');
  }
  const left = Math.max(0, eligible - batch.length);
  log(`follow list: ${batch.length} handle(s) from tiers ${tiers}; ${left} more eligible in this file for later batches`);
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).catch((e) => die(e.stack || e.message));
