// Do-not-follow list. suppression.csv (gitignored) holds one handle per line: people who asked you to
// leave them alone, blocked you, or should never be on a follow list. Applied when scoring and again
// when the follow list is written.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, normalizeHandle } from './core.mjs';

export function suppressionPath() {
  if (process.env.IGK_SUPPRESSION_FILE) return path.resolve(process.env.IGK_SUPPRESSION_FILE);
  const local = path.resolve('suppression.csv');
  if (fs.existsSync(local)) return local;
  const kit = path.join(ROOT, 'suppression.csv');
  if (fs.existsSync(kit)) return kit;
  return local;
}

export function loadSuppression(file = suppressionPath()) {
  const handles = new Set();
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const raw = line.split(',')[0].trim().replace(/^"|"$/g, '');
      if (!raw || raw.startsWith('#') || raw.toLowerCase() === 'handle') continue;
      const h = normalizeHandle(raw);
      if (h) handles.add(h);
    }
  }
  return { file, handles, size: handles.size, has: (h) => handles.has(normalizeHandle(h)) };
}

export function appendSuppression(entries, reason, file = suppressionPath()) {
  const existing = loadSuppression(file);
  const added = [];
  const date = new Date().toISOString().slice(0, 10);
  let text = '';
  if (!fs.existsSync(file)) text += 'handle,reason,added_at\n';
  for (const raw of entries) {
    const h = normalizeHandle(raw);
    if (!h || existing.handles.has(h)) continue;
    existing.handles.add(h);
    added.push(h);
    text += `${h},${String(reason || '').replace(/[,\n]/g, ' ')},${date}\n`;
  }
  if (text) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, text);
  }
  return added;
}
