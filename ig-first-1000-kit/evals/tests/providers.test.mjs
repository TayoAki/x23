// Provider-facing scripts against the local treg mock: offline guard, gates, mining, brand finder.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { startMock, baseEnv, run, SCRIPTS, tmpdir, readJson, mineFixture } from './_helpers.mjs';

let mock;
before(async () => { mock = await startMock(); });
after(async () => { await mock.close(); });

test('offline-guard: every paid script exits 97 on a real base URL before any request', async () => {
  const env = baseEnv(null); // no mock base -> https://treg.to
  const before = mock.log.length;
  const cases = [
    [SCRIPTS.mine, ['testbrand_tees', '--live', '--ig-opt-in']],
    [SCRIPTS.track, ['--live', '--ig-opt-in']],
    [SCRIPTS.find, ['seed_brand', '--live', '--ig-opt-in']],
  ];
  for (const [s, a] of cases) {
    const r = await run(s, a, { env });
    assert.equal(r.code, 97, `${s} should exit 97, got ${r.code}: ${r.stderr}`);
    assert.match(r.stderr, /OFFLINE GUARD/);
  }
  assert.equal(mock.log.length, before, 'no request may reach any server');
});

test('opt-in gate: --live without --ig-opt-in exits 3 with the notice and makes no calls', async () => {
  const before = mock.log.length;
  for (const [s, a] of [[SCRIPTS.mine, ['--live']], [SCRIPTS.track, ['--live']], [SCRIPTS.find, ['seed_brand', '--live']]]) {
    const r = await run(s, a, { env: baseEnv(mock) });
    assert.equal(r.code, 3, `${s}: ${r.stderr}`);
    assert.match(r.stderr, /Terms of Use/);
  }
  assert.equal(mock.log.length, before);
});

test('mine dry run: prints the estimate in calls and dollars, spends nothing, writes an empty result', async () => {
  const before = mock.log.length;
  const out = path.join(tmpdir(), 'o.json');
  const r = await run(SCRIPTS.mine, ['--out', out], { env: baseEnv(mock) });
  assert.equal(r.code, 0, r.stderr);
  // 2 brands x (1 posts + 8 posts x 4 comment pages + 2 tagged pages) = 70 calls
  assert.match(r.stderr, /dry run: would spend up to 70 treg call\(s\), about \$0\.14/);
  assert.match(r.stderr, /Terms of Use/, 'dry run shows the notice');
  const j = readJson(out);
  assert.equal(j.meta.dry_run, true);
  assert.equal(j.meta.estimated_calls, 70);
  assert.deepEqual(j.engagers, []);
  assert.equal(mock.log.length, before);
});

test('mine live: commenters + taggers, pages followed, giveaway/old posts and brand replies skipped', async () => {
  const before = mock.log.length;
  const out = await mineFixture(mock, baseEnv(mock));
  const j = readJson(out);
  const calls = mock.log.slice(before);
  assert.ok(calls.every((c) => c.token === 'test-token'), 'token sent as a header');
  assert.ok(calls.every((c) => !('token' in c.query) && !JSON.stringify(c.query).includes('test-token')), 'token never in a query string');
  assert.deepEqual(calls.filter((c) => c.tool === 'treg.instagram.post.comments').map((c) => c.body.shortcode + (c.body.cursor ? `:${c.body.cursor}` : '')),
    ['TEES1', 'TEES1:c2', 'TEES3', 'KICKS1'], 'giveaway TEES2 and 60-day-old TEES4 are never pulled; TEES1 page 2 is');
  assert.equal(calls.filter((c) => c.tool === 'anyapi.instagram.post_likers').length, 0, 'likers are off by default');
  assert.equal(j.meta.posts_skipped_giveaway, 1);
  assert.equal(j.meta.posts_skipped_old, 1);
  assert.equal(j.meta.posts_processed, 3);
  const handles = j.engagers.map((e) => e.handle).sort();
  assert.ok(!handles.includes('testbrand_tees'), 'the brand replying on its own post is not an engager');
  assert.ok(!handles.includes('old_tagger'), 'tags older than the window are dropped');
  assert.ok(handles.includes('tagger_mia'));
  assert.ok(handles.includes('streetfit.daily'));
  const jules = j.engagers.find((e) => e.handle === 'hatfan_jules');
  assert.equal(jules.events.filter((e) => e.type === 'comment').length, 3);
  assert.ok(j.engagers.every((e) => e.events.every((ev) => !ev.text || ev.text.length <= 140)));
  // spend comes from the mock's X-Treg-Cost-Micro headers: 2 posts + 4 comment pages + 2 tagged pages
  assert.equal(j.meta.spend.calls, 8);
  assert.equal(j.meta.spend.usd, 0.0138);
});

test('mine --likers: likers become weak "like" events', async () => {
  const out = await mineFixture(mock, baseEnv(mock), ['--likers', '--no-tagged']);
  const j = readJson(out);
  const lurker = j.engagers.find((e) => e.handle === 'lurker_two');
  assert.ok(lurker, 'liker-only handle present');
  assert.deepEqual(lurker.events.map((e) => e.type), ['like']);
  assert.equal(j.meta.tags, 0);
});

test('mine: brands on the command line override the config; own handle as a source is refused', async () => {
  const out = path.join(tmpdir(), 'o.json');
  const r = await run(SCRIPTS.mine, ['testbrand_kicks', '--live', '--ig-opt-in', '--out', out], { env: baseEnv(mock) });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(readJson(out).meta.source_brands, ['testbrand_kicks']);
  const own = await run(SCRIPTS.mine, ['ourhatco', '--live', '--ig-opt-in'], { env: baseEnv(mock) });
  assert.equal(own.code, 2);
  assert.match(own.stderr, /your own brand/);
  const bad = await run(SCRIPTS.mine, ['not a handle!'], { env: baseEnv(mock) });
  assert.equal(bad.code, 2);
});

test('mine: missing token -> exit 3 naming TREG_TOKEN; empty balance -> exit 3 naming the balance', async () => {
  const a = await run(SCRIPTS.mine, ['--live', '--ig-opt-in'], { env: baseEnv(mock, { TREG_TOKEN: undefined }) });
  assert.equal(a.code, 3);
  assert.match(a.stderr, /TREG_TOKEN/);
  const b = await run(SCRIPTS.mine, ['--live', '--ig-opt-in'], { env: baseEnv(mock, { TREG_TOKEN: 'broke' }) });
  assert.equal(b.code, 3);
  assert.match(b.stderr, /balance/);
});

test('mine: the spend cap stops the run early and keeps what it has', async () => {
  const out = path.join(tmpdir(), 'o.json');
  const r = await run(SCRIPTS.mine, ['--live', '--ig-opt-in', '--max-spend', '0.004', '--out', out], { env: baseEnv(mock) });
  assert.equal(r.code, 0, r.stderr);
  const j = readJson(out);
  assert.equal(j.meta.stopped_reason, 'spend_cap');
  assert.ok(j.meta.spend.usd <= 0.004, `spent ${j.meta.spend.usd}`);
  assert.ok(j.engagers.length > 0, 'partial results kept');
});

test('mine: a brand with no posts is reported, not fatal', async () => {
  const out = path.join(tmpdir(), 'o.json');
  const r = await run(SCRIPTS.mine, ['ghost_brand', '--live', '--ig-opt-in', '--no-tagged', '--out', out], { env: baseEnv(mock) });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stderr, /no posts returned/);
  assert.deepEqual(readJson(out).engagers, []);
});

test('mine: a provider that stays rate-limited stops the run with exit 4', async () => {
  const r = await run(SCRIPTS.mine, ['ratelimited', '--live', '--ig-opt-in'], { env: baseEnv(mock) });
  assert.equal(r.code, 4, r.stderr);
});

test('find-brands: similar accounts minus private ones; --with-profiles adds follower counts and good_size', async () => {
  const out = path.join(tmpdir(), 'o.json');
  const r = await run(SCRIPTS.find, ['seed_brand', '--with-profiles', '--limit', '5', '--live', '--ig-opt-in', '--out', out], { env: baseEnv(mock) });
  assert.equal(r.code, 0, r.stderr);
  const c = readJson(out).candidates;
  assert.deepEqual(c.map((x) => x.handle), ['brand_mid_one', 'brand_mid_two', 'brand_tiny', 'brand_huge']);
  assert.deepEqual(c.map((x) => x.good_size), [true, true, false, false]);
  assert.equal(c[0].followers, 42000);
});

test('find-brands: a huge seed the provider refuses gives an empty list and a hint, not a crash', async () => {
  const out = path.join(tmpdir(), 'o.json');
  const r = await run(SCRIPTS.find, ['hugebrand', '--live', '--ig-opt-in', '--out', out], { env: baseEnv(mock) });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stderr, /not charged/);
  assert.match(r.stderr, /smaller brand/);
  assert.deepEqual(readJson(out).candidates, []);
});
