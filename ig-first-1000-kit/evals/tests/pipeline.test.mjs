// run.sh end to end against the mock, plus the no-token dry run.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { startMock, baseEnv, run, tmpdir, readJson, lines } from './_helpers.mjs';

let mock;
before(async () => { mock = await startMock(); });
after(async () => { await mock.close(); });

const FILES = ['01-engagers.json', '02-scored.json', '03-follow-list.txt', '03-follow-list.json', 'run-manifest.json'];

test('pipeline-e2e: run.sh --fixture mines the config sources, scores, writes a handles-only list and queues it', async () => {
  const env = baseEnv(mock);
  const out = path.join(tmpdir(), 'run');
  const r = await run('run.sh', ['--fixture', '--ig-opt-in', '--out', out], { env });
  assert.equal(r.code, 0, r.out);
  for (const f of FILES) assert.ok(fs.existsSync(path.join(out, f)), `missing ${f}`);
  assert.deepEqual(lines(path.join(out, '03-follow-list.txt')), ['streetfit.daily', 'hatfan_jules', 'newfan_ray', 'tagger_mia']);
  const t = readJson(env.IGK_TRACKER_FILE);
  assert.equal(Object.keys(t.handles).length, 4);
  const m = readJson(path.join(out, 'run-manifest.json'));
  assert.equal(m.mode, 'fixture');
  assert.equal(m.providers_mocked, true);
  assert.deepEqual(m.brands, ['testbrand_tees', 'testbrand_kicks']);
  assert.deepEqual(m.stages.map((s) => s.stage), ['mine', 'score', 'follow-list']);
  assert.equal(m.stages[2].count, 4);
  assert.equal(m.stages[0].spend.usd, 0.0138);
  assert.match(r.stderr, /Nobody was followed/);
  assert.match(r.stderr, /treg spend:\s+\$0\.0138 in 8 call/);
  assert.ok(!mock.log.some((e) => /followers|following/.test(e.tool || '')), 'run.sh never pulls your lists');
});

test('pipeline: --fixture --limit 2 --tiers A, and --no-track leaves the tracker alone', async () => {
  const env = baseEnv(mock);
  const out = path.join(tmpdir(), 'run');
  const r = await run('run.sh', ['--fixture', '--ig-opt-in', '--limit', '2', '--tiers', 'A', '--no-track', '--out', out], { env });
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(lines(path.join(out, '03-follow-list.txt')), ['streetfit.daily', 'hatfan_jules']);
  assert.ok(!fs.existsSync(env.IGK_TRACKER_FILE));
});

test('pipeline: live/fixture runs refuse without --ig-opt-in (exit 3, no calls)', async () => {
  const before = mock.log.length;
  const r = await run('run.sh', ['--fixture', '--out', path.join(tmpdir(), 'r')], { env: baseEnv(mock) });
  assert.equal(r.code, 3, r.out);
  assert.match(r.stderr, /--ig-opt-in/);
  assert.equal(mock.log.length, before);
});

test('pipeline: --fixture refuses unless treg points at localhost', async () => {
  const r = await run('run.sh', ['--fixture', '--ig-opt-in', '--out', path.join(tmpdir(), 'r')], { env: baseEnv(null, { IGK_TREG_BASE: 'https://treg.to' }) });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /IGK_TREG_BASE/);
});

test('pipeline: dry run with no token and no config (the quick-start command) spends nothing and exits 0', async () => {
  const env = baseEnv(null, { TREG_TOKEN: undefined, IGK_CONFIG: undefined });
  const cwd = tmpdir();
  const r = await run('run.sh', ['--dry-run', 'brand_one', 'brand_two'], { env, cwd });
  assert.equal(r.code, 0, r.out);
  assert.match(r.stderr, /dry run: would spend up to 70 treg call/);
  assert.match(r.stderr, /Terms of Use/);
  assert.match(r.stderr, /Nothing was called or spent/);
  assert.ok(fs.existsSync(path.join(cwd, 'output')), 'run output goes to ./output in the working directory');
  assert.ok(!fs.existsSync(env.IGK_TRACKER_FILE), 'dry runs never touch the tracker');
});

test('pipeline: dry run with no brands anywhere explains what to pass', async () => {
  const env = baseEnv(null, { IGK_CONFIG: undefined });
  const r = await run('run.sh', ['--dry-run'], { env, cwd: tmpdir() });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /no source brands/);
});

test('pipeline: live mode without a brand-config refuses instead of using the example', async () => {
  const env = baseEnv(mock, { IGK_CONFIG: undefined });
  const r = await run('run.sh', ['--live', '--ig-opt-in', 'testbrand_tees'], { env, cwd: tmpdir() });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /brand-config/);
});

test('fixtures: the test config is ready for live runs', async () => {
  const r = await run('doctor.sh', ['--ci', '--config', baseEnv(null).IGK_CONFIG], { env: baseEnv(null) });
  assert.equal(r.code, 0, r.out);
});
