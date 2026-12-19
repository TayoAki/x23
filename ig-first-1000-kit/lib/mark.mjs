// follow-tracker mark: record follows or unfollows by hand, so track.sh can skip pulling your
// following list. Local and free.
import fs from 'node:fs';
import { parseArgs, usage, log, die, isMain } from './core.mjs';
import { loadTracker, saveTracker, markFollowed, markUnfollowed, trackerPath } from './tracker.mjs';

const HELP = `
Usage: mark.sh followed <handle ...> | --file FILE
       mark.sh unfollowed <handle ...> | --file FILE

"followed": you followed these handles (queued -> followed, dated today).
"unfollowed": you unfollowed them.
Only handles already in the tracker (from a follow list) are changed.
`;

export async function main(argv) {
  const args = parseArgs(argv, { options: ['file'] });
  usage(HELP, args);
  const [action, ...rest] = args._;
  if (!['followed', 'unfollowed'].includes(action)) die('first argument must be "followed" or "unfollowed". See --help.', 2);
  let handles = rest;
  if (args.file) {
    if (!fs.existsSync(args.file)) die(`not found: ${args.file}`, 2);
    handles = handles.concat(fs.readFileSync(args.file, 'utf8').split(/[\s,]+/));
  }
  handles = handles.filter(Boolean);
  if (!handles.length) die('give handles or --file. See --help.', 2);
  const state = loadTracker();
  const changed = action === 'followed' ? markFollowed(state, handles) : markUnfollowed(state, handles);
  if (changed.length) saveTracker(state);
  log(`marked ${changed.length} of ${handles.length} as ${action} in ${trackerPath()}${changed.length < handles.length ? ' (others were not queued/followed, or not on a follow list)' : ''}`);
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).catch((e) => die(e.stack || e.message));
