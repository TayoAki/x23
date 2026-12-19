// follow-list + follow-tracker: handles-only list, queueing, marking, list pulls, transitions, report.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { startMock, baseEnv, run, SCRIPTS, tmpdir, readJson, writeJson, lines, mineFixture } from './_helpers.mjs';
import { emptyTracker, queue, applyCheck, report } from '../../lib/tracker.mjs';

let mock;
before(async () => { mock = await startMock(); });
after(async () => { await mock.close(); });

async function scoredFixture(env) {
  const mined = await mineFixture(mock, env);
  const out = path.join(tmpdir(), '02.json');
  const r = await run(SCRIPTS.score, [mined, '--out', out], { env });
  assert.equal(r.code, 0, r.stderr);
  return out;
}

test('follow-list: plain handles, best first, tiers and limit respected, queued in the tracker', async () => {
  const env = baseEnv(mock);
  const scored = await scoredFixture(env);
  const out = path.join(tmpdir(), 'today.txt');
  const r = await run(SCRIPTS.list, [scored, '--limit', '3', '--out', out], { env });
  assert.equal(r.code, 0, r.stderr);
  assert.deepEqual(lines(out), ['streetfit.daily', 'hatfan_jules', 'newfan_ray']);
  assert.ok(fs.readFileSync(out, 'utf8').split('\n').every((l) => l === '' || /^[a-z0-9._]+$/.test(l)), 'handles only');
  assert.match(r.stderr, /1 more eligible/);
  const t = readJson(env.IGK_TRACKER_FILE);
  assert.deepEqual(Object.keys(t.handles).sort(), ['hatfan_jules', 'newfan_ray', 'streetfit.daily']);
  assert.equal(t.handles['streetfit.daily'].status, 'queued');
  assert.deepEqual(t.handles['streetfit.daily'].sources, ['testbrand_kicks', 'testbrand_tees']);
  assert.equal(t.handles['streetfit.daily'].tier, 'A');
  // next batch from the same file skips what is already queued
  const out2 = path.join(tmpdir(), 'tomorrow.txt');
  await run(SCRIPTS.list, [scored, '--out', out2], { env });
  assert.deepEqual(lines(out2), ['tagger_mia']);
  // C tier only when asked
  const out3 = path.join(tmpdir(), 'c.txt');
  await run(SCRIPTS.list, [scored, '--tiers', 'C', '--no-track', '--out', out3], { env });
  assert.deepEqual(lines(out3), ['cap.collector', 'quiet.lurker']);
  assert.equal(Object.keys(readJson(env.IGK_TRACKER_FILE).handles).length, 4, '--no-track leaves the tracker alone');
});

test('mark.sh: records follows by hand; only queued handles change', async () => {
  const env = baseEnv(null);
  const s = emptyTracker();
  queue(s, [{ handle: 'a_one' }, { handle: 'b_two' }]);
  writeJson(env.IGK_TRACKER_FILE, s);
  const f = path.join(tmpdir(), 'list.txt');
  fs.writeFileSync(f, 'a_one\nnot_tracked\n');
  const r = await run(SCRIPTS.mark, ['followed', '--file', f], { env });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stderr, /marked 1 of 2/);
  const t = readJson(env.IGK_TRACKER_FILE);
  assert.equal(t.handles.a_one.status, 'followed');
  assert.equal(t.handles.a_one.followed_source, 'marked');
  assert.equal(t.handles.b_two.status, 'queued');
  assert.equal((await run(SCRIPTS.mark, ['liked', 'a_one'], { env })).code, 2);
});

test('track dry run: estimate only, no calls, tracker untouched', async () => {
  const env = baseEnv(mock);
  const s = emptyTracker();
  queue(s, [{ handle: 'a_one' }]);
  writeJson(env.IGK_TRACKER_FILE, s);
  const before = mock.log.length;
  const beforeText = fs.readFileSync(env.IGK_TRACKER_FILE, 'utf8');
  const r = await run(SCRIPTS.track, [], { env });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stderr, /dry run: would spend up to 80 treg call/); // no history: 40-page cap x 2 lists
  assert.equal(mock.log.length, before);
  assert.equal(fs.readFileSync(env.IGK_TRACKER_FILE, 'utf8'), beforeText);
  assert.equal(readJson(env.IGK_TRACKER_FILE).checks.length, 0);
});

test('track live: followed, followed back, followed-you-first, then unfollowed and dropped on the next check', async () => {
  const env = baseEnv(mock);
  const s = emptyTracker();
  queue(s, [
    { handle: 'hatfan_jules', sources: ['testbrand_tees'], tier: 'A', top_signal: 'comment' },
    { handle: 'newfan_ray', sources: ['testbrand_kicks'], tier: 'B', top_signal: 'comment' },
    { handle: 'tagger_mia', sources: ['testbrand_tees'], tier: 'B', top_signal: 'tag' },
    { handle: 'streetfit.daily', sources: ['testbrand_tees', 'testbrand_kicks'], tier: 'A', top_signal: 'comment' },
    { handle: 'never_followed', sources: ['testbrand_tees'], tier: 'B' },
  ]);
  writeJson(env.IGK_TRACKER_FILE, s);
  await run(SCRIPTS.mark, ['followed', 'streetfit.daily'], { env });

  mock.setList('following', 'ourhatco', ['hatfan_jules', 'newfan_ray', 'streetfit.daily', 'someone_else', 'another_one']);
  mock.setList('followers', 'ourhatco', ['hatfan_jules', 'tagger_mia', 'organic_one', 'organic_two']);
  const out = path.join(tmpdir(), 'r1.json');
  const r = await run(SCRIPTS.track, ['--live', '--ig-opt-in', '--out', out], { env });
  assert.equal(r.code, 0, r.stderr);
  const calls = mock.log.filter((e) => /followers|following/.test(e.tool || ''));
  assert.ok(calls.some((c) => c.query.pagination_token), 'pages followed with pagination_token');
  let t = readJson(env.IGK_TRACKER_FILE);
  assert.equal(t.account, 'ourhatco');
  assert.equal(t.handles.hatfan_jules.status, 'followed_back');
  assert.equal(t.handles.newfan_ray.status, 'followed');
  assert.equal(t.handles['streetfit.daily'].status, 'followed');
  assert.equal(t.handles.tagger_mia.status, 'followed_us_first');
  assert.equal(t.handles.never_followed.status, 'queued');
  assert.equal(t.checks[0].organic_followers, 2);
  assert.equal(t.checks[0].followers_complete, true);
  const rep = readJson(out).report;
  assert.equal(rep.followed, 3);
  assert.equal(rep.followed_back, 1);
  assert.equal(rep.follow_back_rate, 0.333);
  assert.deepEqual(rep.by_source.testbrand_tees, { followed: 2, followed_back: 1, rate: 0.5 });
  assert.match(r.stderr, /follow-back rate: 33%/);

  // next check: you unfollowed newfan_ray; hatfan_jules unfollowed you; streetfit.daily followed back
  mock.setList('following', 'ourhatco', ['hatfan_jules', 'streetfit.daily', 'someone_else']);
  mock.setList('followers', 'ourhatco', ['tagger_mia', 'streetfit.daily', 'organic_one']);
  assert.equal((await run(SCRIPTS.track, ['--live', '--ig-opt-in'], { env })).code, 0);
  t = readJson(env.IGK_TRACKER_FILE);
  assert.equal(t.handles.newfan_ray.status, 'unfollowed');
  assert.equal(t.handles.hatfan_jules.status, 'dropped');
  assert.equal(t.handles['streetfit.daily'].status, 'followed_back');
  assert.equal(t.checks.length, 2);
});

test('track: a capped (incomplete) list never marks anyone unfollowed or dropped', async () => {
  const env = baseEnv(mock);
  const s = emptyTracker();
  queue(s, [{ handle: 'zed_last' }]);
  s.handles.zed_last.status = 'followed_back';
  s.handles.zed_last.followed_at = s.handles.zed_last.followed_back_at = new Date().toISOString();
  s.account = 'ourhatco';
  writeJson(env.IGK_TRACKER_FILE, s);
  mock.setList('following', 'ourhatco', ['p1', 'p2', 'p3', 'p4', 'zed_last']);
  mock.setList('followers', 'ourhatco', ['p1', 'p2', 'p3', 'zed_last']);
  const r = await run(SCRIPTS.track, ['--live', '--ig-opt-in', '--max-pages', '1'], { env });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stderr, /treated as incomplete/);
  const t = readJson(env.IGK_TRACKER_FILE);
  assert.equal(t.handles.zed_last.status, 'followed_back');
  assert.equal(t.checks[0].followers_complete, false);
});

test('track: refuses a tracker that belongs to another account; needs an account', async () => {
  const env = baseEnv(mock);
  writeJson(env.IGK_TRACKER_FILE, { ...emptyTracker(), account: 'someone_else' });
  const r = await run(SCRIPTS.track, ['--live', '--ig-opt-in'], { env });
  assert.equal(r.code, 2);
  assert.match(r.stderr, /belongs to @someone_else/);
  const noCfg = await run(SCRIPTS.track, [], { env: baseEnv(mock, { IGK_CONFIG: path.join(tmpdir(), 'missing.json') }), cwd: tmpdir() });
  assert.equal(noCfg.code, 2);
  assert.match(noCfg.stderr, /--account/);
});

test('report.sh: stale list after N days, rates by tier and signal, stale-out file', async () => {
  const env = baseEnv(null);
  const s = emptyTracker();
  const ago = (d) => new Date(Date.now() - d * 86400000).toISOString();
  s.handles = {
    old_follow: { status: 'followed', sources: ['b1'], tier: 'A', top_signal: 'comment', followed_at: ago(10), followed_back_at: null },
    new_follow: { status: 'followed', sources: ['b1'], tier: 'B', top_signal: 'tag', followed_at: ago(2), followed_back_at: null },
    back_fast: { status: 'followed_back', sources: ['b2'], tier: 'A', top_signal: 'comment', followed_at: ago(6), followed_back_at: ago(5) },
    back_slow: { status: 'followed_back', sources: ['b2'], tier: 'B', top_signal: 'tag', followed_at: ago(9), followed_back_at: ago(6) },
    waiting: { status: 'queued', sources: ['b1'], tier: 'A', followed_at: null },
  };
  writeJson(env.IGK_TRACKER_FILE, s);
  const staleOut = path.join(tmpdir(), 'stale.txt');
  const r = await run(SCRIPTS.report, ['--stale-out', staleOut], { env });
  assert.equal(r.code, 0, r.stderr);
  const rep = JSON.parse(r.stdout);
  assert.deepEqual(rep.stale, ['old_follow']);
  assert.deepEqual(lines(staleOut), ['old_follow']);
  assert.equal(rep.follow_back_rate, 0.5);
  assert.equal(rep.median_days_to_follow_back, 2);
  assert.deepEqual(rep.by_source.b2, { followed: 2, followed_back: 2, rate: 1 });
  assert.deepEqual(rep.by_tier.A, { followed: 2, followed_back: 1, rate: 0.5 });
  assert.deepEqual(rep.by_signal.tag, { followed: 2, followed_back: 1, rate: 0.5 });
  assert.equal(rep.counts.queued, 1);
});

test('tracker unit: applyCheck needs a complete list before marking anyone gone', () => {
  const s = emptyTracker();
  queue(s, [{ handle: 'x_one' }]);
  applyCheck(s, { following: new Set(['x_one']), followingComplete: true, followers: new Set(), followersComplete: true });
  assert.equal(s.handles.x_one.status, 'followed');
  applyCheck(s, { following: new Set(), followingComplete: false });
  assert.equal(s.handles.x_one.status, 'followed', 'incomplete list: no change');
  applyCheck(s, { following: new Set(), followingComplete: true });
  assert.equal(s.handles.x_one.status, 'unfollowed');
  assert.equal(report(s).followed, 1);
});
