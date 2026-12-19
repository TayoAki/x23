// Add handles to the do-not-follow list. Local only.
import { parseArgs, usage, log, die, isMain } from './core.mjs';
import { appendSuppression, loadSuppression, suppressionPath } from './suppression.mjs';

const HELP = `
Usage: suppress.sh <handle> [more...] [--reason "asked not to be followed"]
       suppress.sh --list

Appends to suppression.csv (or $IGK_SUPPRESSION_FILE). Suppressed handles are dropped when scoring
and never written to a follow list.
`;

export async function main(argv) {
  const args = parseArgs(argv, { flags: ['list'], options: ['reason'] });
  usage(HELP, args);
  if (args.list) {
    const s = loadSuppression();
    process.stdout.write(`${s.file}: ${s.size} handle(s)\n`);
    return;
  }
  if (!args._.length) die('give at least one handle. See --help.', 2);
  const added = appendSuppression(args._, args.reason || 'manual');
  const ignored = args._.length - added.length;
  log(`added ${added.length} to ${suppressionPath()}${ignored ? ` (${ignored} already present or not a valid handle)` : ''}`);
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).catch((e) => die(e.stack || e.message));
