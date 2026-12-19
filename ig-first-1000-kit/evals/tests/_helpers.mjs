// Shared eval helpers. Child processes get a clean env: PATH/HOME only, offline guard on, a fake
// token, no .env loading, treg pointed at the local mock, and a fresh tracker + suppression file.
// Adapted from first-1000-kit (MIT, Matt Berman).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startMock, expandTokens } from '../mock-server.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FIX = path.join(ROOT, 'evals', 'fixtures');
export const S = (rel) => path.join(ROOT, rel);
export { startMock };

export const SCRIPTS = {
  find: 'skills/brand-finder/scripts/find-brands.sh',
  mine: 'skills/engager-miner/scripts/mine.sh',
  score: 'skills/audience-scorer/scripts/score.sh',
  list: 'skills/follow-list/scripts/follow-list.sh',
  track: 'skills/follow-tracker/scripts/track.sh',
  report: 'skills/follow-tracker/scripts/report.sh',
  mark: 'skills/follow-tracker/scripts/mark.sh',
  suppress: 'scripts/suppress.sh',
  purge: 'scripts/purge.sh',
};

export function tmpdir(prefix = 'igk-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function baseEnv(mock, extra = {}) {
  const dir = tmpdir('igk-state-');
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    IGK_OFFLINE: '1',
    IGK_NO_DOTENV: '1',
    IGK_RATE_DELAY_MS: '0',
    IGK_BACKOFF_MS: '5',
    TREG_TOKEN: 'test-token',
    IGK_CONFIG: path.join(FIX, 'brand-config.test.json'),
    IGK_SUPPRESSION_FILE: path.join(dir, 'suppression.csv'),
    IGK_TRACKER_FILE: path.join(dir, 'tracker.json'),
    ...(mock ? mock.bases : {}),
    ...extra,
  };
  for (const [k, v] of Object.entries(env)) if (v === undefined || v === null) delete env[k];
  return env;
}

// Async on purpose: the mock server lives in this process, so a blocking spawnSync would deadlock.
export function run(script, args = [], { env, input, cwd } = {}) {
  return new Promise((resolve) => {
    const child = spawn(path.join(ROOT, script), args, { env: env || baseEnv(null), cwd: cwd || ROOT });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => resolve({ code, stdout, stderr, out: stdout + stderr }));
    child.stdin.on('error', () => {});
    if (input !== undefined) child.stdin.end(input);
    else child.stdin.end();
  });
}

export function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function fixture(rel) {
  return JSON.parse(expandTokens(fs.readFileSync(path.join(FIX, rel), 'utf8')));
}

export function writeJson(p, obj) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(obj, null, 2));
  return p;
}

export function lines(p) {
  return fs.readFileSync(p, 'utf8').split('\n').filter(Boolean);
}

/** Mine the two test brands against the mock; returns the output path. */
export async function mineFixture(mock, env, extraArgs = []) {
  const out = path.join(tmpdir(), '01-engagers.json');
  const r = await run(SCRIPTS.mine, ['--live', '--ig-opt-in', '--out', out, ...extraArgs], { env });
  if (r.code !== 0) throw new Error(`mine failed (${r.code}): ${r.stderr}`);
  return out;
}

export function gitFiles() {
  const r = spawnSync('git', ['ls-files', '-s', '.'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) return null;
  return r.stdout.trim().split('\n').filter(Boolean).map((l) => {
    const [mode, , , ...rest] = l.split(/\s+/);
    return { mode, file: rest.join(' ') };
  });
}

/** Every file in the kit (tracked or not), minus .git, output, state and node_modules. */
export function treeFiles() {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })) {
      if (['.git', 'output', 'state', 'node_modules'].includes(e.name)) continue;
      const rel = d ? `${d}/${e.name}` : e.name;
      e.isDirectory() ? walk(rel) : out.push(rel);
    }
  };
  walk('');
  return out;
}
