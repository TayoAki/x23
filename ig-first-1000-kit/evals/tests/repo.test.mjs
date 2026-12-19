// Static repo checks: exec bits, token hygiene, docs drift, installer, skill contracts, doctor, purge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, run, baseEnv, tmpdir, gitFiles, treeFiles, SCRIPTS } from './_helpers.mjs';

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('exec-bits: every *.sh is executable (and 100755 in git once committed)', () => {
  const files = gitFiles();
  const sh = treeFiles().filter((f) => f.endsWith('.sh'));
  assert.ok(sh.length >= 14, `expected the kit scripts, found ${sh.length}`);
  for (const f of sh) {
    const g = files && files.find((x) => x.file === f);
    if (g) assert.equal(g.mode, '100755', `${f} is ${g.mode} in git`);
    assert.ok(fs.statSync(path.join(ROOT, f)).mode & 0o111, `${f} is not executable on disk`);
  }
});

test('token hygiene: the token is never on a command line, in a query string or printed', () => {
  for (const f of treeFiles().filter((x) => x.endsWith('.sh'))) {
    read(f).split('\n').forEach((line, i) => {
      if (/^\s*#/.test(line)) return;
      if (/\b(node|curl)\b/.test(line)) assert.ok(!/\$\{?TREG_TOKEN/.test(line), `${f}:${i + 1} passes the token on a command line`);
    });
  }
  const treg = read('lib/providers/treg.mjs');
  assert.match(treg, /'x-treg-token'/, 'sent as a header');
  for (const f of treeFiles().filter((x) => /^lib\/.*\.mjs$/.test(x))) {
    const t = read(f);
    assert.ok(!/[?&](token|x-treg-token)=/i.test(t), `${f} puts the token in a URL`);
    assert.ok(!/log\([^)]*TREG_TOKEN/.test(t), `${f} logs the token`);
  }
});

test('nothing follows anyone: no code calls a follow/unfollow action', () => {
  for (const f of treeFiles().filter((x) => /^(lib|skills)\/.*\.(mjs|sh)$/.test(x))) {
    assert.ok(!/friendships\/(create|destroy)|web\/friendships|\bfollow_?user\b|\bunfollow_?user\b|instagrapi|instagram-private-api/i.test(read(f)), `${f} looks like it performs a follow`);
  }
});

test('docs-commands: every ./script in README/SETUP/CLAUDE/SKILL bash blocks exists and is executable', () => {
  for (const doc of ['README.md', 'SETUP.md', 'CLAUDE.md', 'SKILL.md', ...treeFiles().filter((f) => /^skills\/.*\/SKILL\.md$/.test(f))]) {
    const md = read(doc);
    const blocks = [...md.matchAll(/```(?:bash|sh)\n([\s\S]*?)```/g)].map((m) => m[1]);
    if (['README.md', 'SETUP.md', 'CLAUDE.md'].includes(doc)) assert.ok(blocks.length, `${doc} should have bash examples`);
    for (const b of blocks) {
      for (const m of b.matchAll(/(?:^|[\s"'(=])(\.\/[A-Za-z0-9_./-]+\.(?:sh|mjs))/g)) {
        const p = path.join(ROOT, m[1]);
        assert.ok(fs.existsSync(p), `${doc}: ${m[1]} does not exist`);
        if (p.endsWith('.sh')) assert.ok(fs.statSync(p).mode & 0o111, `${doc}: ${m[1]} not executable`);
      }
    }
  }
});

test('install-dry-run: prints targets and writes nothing', async () => {
  const target = tmpdir('igk-target-');
  const home = tmpdir('igk-home-');
  const env = { ...baseEnv(null), HOME: home };
  const a = await run('install.sh', ['--dry-run', '--target', target], { env });
  assert.equal(a.code, 0, a.out);
  assert.match(a.out, /ig-first-1000-kit/);
  assert.deepEqual(fs.readdirSync(target), []);
  const b = await run('install.sh', ['--dry-run', '--codex'], { env });
  assert.equal(b.code, 0, b.out);
  assert.match(b.out, /\.claude\/skills\/ig-first-1000-kit/);
  assert.match(b.out, /\.codex\/skills\/ig-first-1000-kit/);
  assert.deepEqual(fs.readdirSync(home), []);
});

test('install: real copy excludes .env, brand-config.json, state, output, suppression.csv; uninstall removes it', async () => {
  const target = tmpdir('igk-target-');
  const env = { ...baseEnv(null), HOME: tmpdir('igk-home-') };
  const r = await run('install.sh', ['--target', target], { env });
  assert.equal(r.code, 0, r.out);
  const dest = path.join(target, 'ig-first-1000-kit');
  for (const f of ['SKILL.md', 'run.sh', 'lib/core.mjs', 'lib/providers/treg.mjs', 'skills/follow-tracker/scripts/track.sh']) assert.ok(fs.existsSync(path.join(dest, f)), f);
  for (const f of ['.git', 'output', 'state', '.env', 'brand-config.json', 'suppression.csv']) assert.ok(!fs.existsSync(path.join(dest, f)), `${f} must not be installed`);
  assert.ok(fs.statSync(path.join(dest, 'run.sh')).mode & 0o111);
  const u = await run('uninstall.sh', ['--target', target, '--force'], { env });
  assert.equal(u.code, 0, u.out);
  assert.ok(!fs.existsSync(dest));
});

test('.env.example lists exactly the token variables the code reads', () => {
  const used = new Set();
  for (const f of treeFiles().filter((x) => /^lib\/.*\.mjs$/.test(x))) {
    for (const m of read(f).matchAll(/process\.env\.(TREG_[A-Z_]+)/g)) used.add(m[1]);
  }
  const listed = new Set([...read('.env.example').matchAll(/^#?\s*(TREG_[A-Z_]+)=/gm)].map((m) => m[1]));
  assert.deepEqual([...listed].sort(), [...used].sort());
});

test('skills: valid frontmatter, name matches folder, gates stated, no LLM key needed', () => {
  const dirs = fs.readdirSync(path.join(ROOT, 'skills')).filter((d) => fs.existsSync(path.join(ROOT, 'skills', d, 'SKILL.md')));
  assert.deepEqual(dirs.sort(), ['audience-scorer', 'brand-finder', 'engager-miner', 'follow-list', 'follow-tracker']);
  for (const f of ['SKILL.md', ...dirs.map((d) => `skills/${d}/SKILL.md`)]) {
    const md = read(f);
    const fm = md.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(fm, `${f}: missing frontmatter`);
    const name = (fm[1].match(/^name:\s*(.+)$/m) || [])[1];
    const desc = (fm[1].match(/^description:\s*(.+)$/m) || [])[1];
    assert.ok(name && desc && desc.length > 40, `${f}: needs name and a real description`);
    assert.equal(name.trim(), f === 'SKILL.md' ? 'ig-first-1000-kit' : f.split('/')[1]);
    assert.match(md, /^## (Gates|Approval gates)/m, `${f}: state the gates`);
    assert.ok(!/ANTHROPIC_API_KEY|OPENAI_API_KEY/.test(md), `${f}: the kit needs no LLM key`);
  }
});

test('fixtures use made-up handles only (no real brands)', () => {
  const real = /\b(nike|patagonia|adidas|supreme|newera|carhartt)\b/i;
  for (const f of treeFiles().filter((x) => x.startsWith('evals/fixtures/'))) assert.ok(!real.test(read(f)), `${f} mentions a real brand`);
});

test('doctor: exits 0 with no .env and no brand-config (warnings only), never prints the token', async () => {
  const r = await run('doctor.sh', [], { env: baseEnv(null, { TREG_TOKEN: undefined, IGK_CONFIG: undefined }), cwd: tmpdir() });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /WARN: TREG_TOKEN not set/);
  const s = await run('doctor.sh', [], { env: baseEnv(null, { TREG_TOKEN: 'secret-value-123', IGK_CONFIG: undefined }), cwd: tmpdir() });
  assert.match(s.out, /PASS: TREG_TOKEN is set/);
  assert.ok(!/secret-value-123/.test(s.out));
});

test('purge: deletes old run directories only, keeps the tracker', async () => {
  const cwd = tmpdir();
  const old = path.join(cwd, 'output', 'old-run');
  const fresh = path.join(cwd, 'output', 'new-run');
  fs.mkdirSync(old, { recursive: true });
  fs.mkdirSync(fresh, { recursive: true });
  fs.mkdirSync(path.join(cwd, 'state'));
  fs.writeFileSync(path.join(cwd, 'state', 'tracker.json'), '{}');
  const t = new Date(Date.now() - 40 * 86400000);
  fs.utimesSync(old, t, t);
  const r = await run(SCRIPTS.purge, ['--days', '30'], { env: baseEnv(null), cwd });
  assert.equal(r.code, 0, r.out);
  assert.ok(!fs.existsSync(old));
  assert.ok(fs.existsSync(fresh));
  assert.ok(fs.existsSync(path.join(cwd, 'state', 'tracker.json')));
});
