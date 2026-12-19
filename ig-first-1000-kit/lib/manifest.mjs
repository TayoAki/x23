// run.sh helper: build run-manifest.json from a TSV of stages (stage, file, mode, provider, note).
// Adapted from first-1000-kit (MIT, Matt Berman).
import fs from 'node:fs';
import path from 'node:path';

const [outDir, tsv, ...rest] = process.argv.slice(2);
const opts = Object.fromEntries(rest.map((kv) => { const i = kv.indexOf('='); return [kv.slice(0, i), kv.slice(i + 1)]; }));
const read = (file) => fs.readFileSync(path.join(outDir, file), 'utf8');
const count = (file) => {
  try {
    if (file.endsWith('.txt')) return read(file).split('\n').filter(Boolean).length;
    const j = JSON.parse(read(file));
    if (Array.isArray(j.engagers)) return j.engagers.length;
    if (Array.isArray(j.batch)) return j.batch.length;
    return null;
  } catch { return null; }
};
const meta = (file) => {
  try { return JSON.parse(read(file)).meta || {}; } catch { return {}; }
};
const stages = fs.readFileSync(tsv, 'utf8').trim().split('\n').filter(Boolean).map((line) => {
  const [stage, file, mode, provider, note] = line.split('\t');
  const m = file.endsWith('.json') ? meta(file) : {};
  return {
    stage,
    file,
    count: count(file),
    mode,
    provider: provider || null,
    mocked: mode === 'fixture',
    ...(m.dry_run ? { estimate: { calls: m.estimated_calls, usd: m.estimated_usd } } : {}),
    ...(m.spend ? { spend: m.spend } : {}),
    ...(note ? { note } : {}),
  };
});
const manifest = {
  run_id: path.basename(outDir),
  mode: opts.mode,
  brands: (opts.brands || '').split(',').filter(Boolean),
  started_at: opts.started_at,
  finished_at: new Date().toISOString(),
  providers_mocked: opts.mode === 'fixture',
  stages,
};
fs.writeFileSync(path.join(outDir, 'run-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
