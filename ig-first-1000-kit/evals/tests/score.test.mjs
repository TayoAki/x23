// audience-scorer: points, tiers, exclusions, and that comment text never leaves the miner output.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { startMock, baseEnv, run, SCRIPTS, tmpdir, readJson, writeJson, mineFixture, FIX } from './_helpers.mjs';
import { scoreEngagers, realWords, isSpam, nameMatch, keywordHit } from '../../lib/score.mjs';
import { withDefaults } from '../../lib/config.mjs';

let mock;
before(async () => { mock = await startMock(); });
after(async () => { await mock.close(); });

const cfg = withDefaults(readJson(path.join(FIX, 'brand-config.test.json')));
const ctx = { own: 'ourhatco', sources: new Set(['testbrand_tees']), suppressed: new Set(), excludeHandles: new Set(), tracked: new Set() };
const day = (n) => new Date(Date.now() - n * 86400000).toISOString();
const ev = (type, post, text, ago = 1, brand = 'testbrand_tees') => ({ type, brand, post, at: day(ago), text });

test('score: repeat engagement and tags outrank single actions; tiers follow the config', () => {
  const { scored } = scoreEngagers([
    { handle: 'one_like', events: [ev('like', 'P1')] },
    { handle: 'one_emoji', events: [ev('comment', 'P1', '🔥🔥')] },
    { handle: 'one_real', events: [ev('comment', 'P1', 'this is a great fit')] },
    { handle: 'tagger', events: [ev('tag', 'T1')] },
    { handle: 'repeat', events: [ev('comment', 'P1', 'love this one so much'), ev('comment', 'P2', 'need the cap version'), ev('comment', 'P3', 'when is the restock')] },
    { handle: 'two_brands', events: [ev('comment', 'P1', 'clean drop today guys'), ev('comment', 'K1', 'these are fire', 1, 'testbrand_kicks')] },
    { handle: 'old_comment', events: [ev('comment', 'P1', 'nice', 20)] },
  ], cfg, ctx);
  const by = Object.fromEntries(scored.map((s) => [s.handle, s]));
  assert.equal(by.one_like.score, 9); // like 4 + recent 5
  assert.equal(by.one_like.tier, 'D');
  assert.equal(by.one_emoji.score, 25); // comment 20 + recent 5, no quality points for emoji
  assert.equal(by.one_emoji.tier, 'C');
  assert.equal(by.one_real.score, 35); // + real words 10
  assert.equal(by.one_real.tier, 'B');
  assert.equal(by.tagger.score, 40);
  assert.equal(by.tagger.top_signal, 'tag');
  assert.equal(by.repeat.score, 64); // 3 posts: 20 + 2x12, quality 10, keyword 5, recent 5
  assert.equal(by.repeat.tier, 'A');
  assert.equal(by.two_brands.score, 57); // 20 + 12 + 10 + multi-brand 10 + recent 5
  assert.deepEqual(by.two_brands.sources, ['testbrand_kicks', 'testbrand_tees']);
  assert.equal(by.old_comment.score, 20, 'no recency bonus after recent_days');
  assert.equal(scored[0].handle, 'repeat', 'sorted best first');
  assert.ok(scored.every((s) => !('events' in s) && !JSON.stringify(s).includes('restock')), 'no comment text carried forward');
});

test('score: exclusions carry a reason (own, source, suppressed, tracked, verified, business, name, spam)', () => {
  const c2 = { ...ctx, suppressed: new Set(['said_no']), tracked: new Set(['already_queued']), excludeHandles: new Set(['friend_of_founder']) };
  const { scored, excluded } = scoreEngagers([
    { handle: 'ourhatco', events: [ev('comment', 'P1', 'hey')] },
    { handle: 'testbrand_tees', events: [ev('comment', 'P1', 'thanks')] },
    { handle: 'said_no', events: [ev('comment', 'P1', 'cool')] },
    { handle: 'already_queued', events: [ev('comment', 'P1', 'cool')] },
    { handle: 'friend_of_founder', events: [ev('comment', 'P1', 'cool')] },
    { handle: 'big_name', is_verified: true, events: [ev('comment', 'P1', 'cool')] },
    { handle: 'some.reseller', account_type: 2, events: [ev('tag', 'T1')] },
    { handle: 'hats.shop', events: [ev('comment', 'P1', 'cool')] },
    { handle: 'growth_guru', events: [ev('comment', 'P1', 'Great content! Check out my page for tips')] },
    { handle: 'bishop_dan', events: [ev('comment', 'P1', 'cool hat')] },
    { handle: 'quiet_one', is_private: true, events: [ev('comment', 'P1', 'cool')] },
  ], cfg, c2);
  const reasons = Object.fromEntries(excluded.map((x) => [x.handle, x.excluded_reason]));
  assert.deepEqual(reasons, {
    ourhatco: 'own account',
    testbrand_tees: 'source brand',
    said_no: 'suppressed',
    already_queued: 'already tracked',
    friend_of_founder: 'excluded handle',
    big_name: 'verified',
    'some.reseller': 'business account',
    'hats.shop': 'name: shop',
    growth_guru: 'spam or promo comment',
  });
  assert.deepEqual(scored.map((s) => s.handle).sort(), ['bishop_dan', 'quiet_one'], '"bishop" is not "shop"; private accounts stay by default');
  assert.equal(scored.find((s) => s.handle === 'quiet_one').is_private, true);
});

test('score helpers: real words, spam, keywords, name patterns', () => {
  assert.equal(realWords('@friend @friend2 🔥'), 0);
  assert.equal(realWords('need this asap #fit https://x.co/abc'), 3);
  assert.ok(isSpam('DM us to collab!'));
  assert.ok(isSpam('send pic to be featured'));
  assert.ok(!isSpam('where can I buy this'));
  assert.ok(isSpam('buy now at cheapcaps', ['cheapcaps']));
  assert.equal(keywordHit('Need a CAP like this', ['cap']), 'cap');
  assert.equal(keywordHit('escape room', ['cap']), null, 'whole words only');
  assert.equal(nameMatch({ handle: 'the_cap_store', full_name: '' }, ['store']), 'store');
  assert.equal(nameMatch({ handle: 'jane', full_name: 'Jane | Official' }, ['official']), 'official');
  assert.equal(nameMatch({ handle: 'shopkins_fan', full_name: '' }, ['shop']), null);
});

test('score.sh on the mock run: expected tiers, and tracked/suppressed handles are skipped', async () => {
  const env = baseEnv(mock);
  const mined = await mineFixture(mock, env);
  const out = path.join(tmpdir(), '02.json');
  const r = await run(SCRIPTS.score, [mined, '--out', out], { env });
  assert.equal(r.code, 0, r.stderr);
  const j = readJson(out);
  assert.deepEqual(j.engagers.map((s) => [s.handle, s.score, s.tier]), [
    ['streetfit.daily', 62, 'A'],
    ['hatfan_jules', 52, 'A'],
    ['newfan_ray', 40, 'B'],
    ['tagger_mia', 40, 'B'],
    ['cap.collector', 25, 'C'],
    ['quiet.lurker', 20, 'C'],
  ]);
  assert.deepEqual(Object.fromEntries(j.excluded.map((x) => [x.handle, x.excluded_reason])), {
    'featured.fits.page': 'spam or promo comment',
    verified_star: 'verified',
    capshop_wholesale: 'name: shop',
    ourhatco: 'own account',
    'biz.reseller': 'business account',
  });
  assert.equal(j.meta.score.tier_a, 2);
  assert.ok(!fs.readFileSync(out, 'utf8').includes('olive'), 'comment text is not in the scored file');

  // suppress one and track another: both drop out on the next score
  await run(SCRIPTS.suppress, ['@streetfit.daily', '--reason', 'asked'], { env });
  writeJson(env.IGK_TRACKER_FILE, { version: 1, account: null, checks: [], handles: { newfan_ray: { status: 'queued', sources: ['testbrand_kicks'] } } });
  const out2 = path.join(tmpdir(), '02b.json');
  assert.equal((await run(SCRIPTS.score, [mined, '--out', out2], { env })).code, 0);
  const j2 = readJson(out2);
  const why = Object.fromEntries(j2.excluded.map((x) => [x.handle, x.excluded_reason]));
  assert.equal(why['streetfit.daily'], 'suppressed');
  assert.equal(why.newfan_ray, 'already tracked');
  const out3 = path.join(tmpdir(), '02c.json');
  await run(SCRIPTS.score, [mined, '--out', out3, '--include-tracked'], { env });
  assert.ok(readJson(out3).engagers.some((s) => s.handle === 'newfan_ray'), '--include-tracked keeps them');
});

test('score.sh: input without engagers is refused', async () => {
  const p = writeJson(path.join(tmpdir(), 'x.json'), { leads: [] });
  const r = await run(SCRIPTS.score, [p], { env: baseEnv(null) });
  assert.equal(r.code, 2);
});
