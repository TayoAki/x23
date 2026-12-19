// Shared helpers for every kit script: args, env, I/O, logging, spend gate, handles.
// Node >= 20, stdlib only. Inputs come from a file path or stdin, tokens from env — never argv.
// Adapted from first-1000-kit (MIT, Matt Berman).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function log(...parts) {
  const t = new Date().toTimeString().slice(0, 8);
  process.stderr.write(`[${t}] ${parts.join(' ')}\n`);
}

export function die(message, code = 1) {
  process.stderr.write(`ERROR: ${message}\n`);
  process.exit(code);
}

// True when this module is the entry point (lets scripts double as importable modules).
export function isMain(metaUrl) {
  if (!process.argv[1]) return false;
  try {
    return metaUrl === pathToFileURL(fs.realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}

/**
 * Minimal flag parser.
 * spec: { flags: ['live', ...], options: ['out', ...] }
 * Returns { _: positionals, <name>: value } with dashes in names turned into underscores.
 */
export function parseArgs(argv, spec = {}) {
  const flags = new Set(['help', ...(spec.flags || [])]);
  const options = new Set(spec.options || []);
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') { out.help = true; continue; }
    if (a === '-' || !a.startsWith('--')) { out._.push(a); continue; }
    let name = a.slice(2);
    let inline;
    const eq = name.indexOf('=');
    if (eq !== -1) { inline = name.slice(eq + 1); name = name.slice(0, eq); }
    const key = name.replace(/-/g, '_');
    if (flags.has(name)) { out[key] = true; continue; }
    if (options.has(name)) {
      const v = inline !== undefined ? inline : argv[++i];
      if (v === undefined) die(`--${name} needs a value`, 2);
      out[key] = v;
      continue;
    }
    die(`unknown option: ${a}`, 2);
  }
  return out;
}

// Load .env from the workspace (cwd), then the kit root. Never overrides variables already set.
export function loadDotenv() {
  if (process.env.IGK_NO_DOTENV === '1') return;
  for (const file of [path.resolve('.env'), path.join(ROOT, '.env')]) {
    if (!fs.existsSync(file)) continue;
    for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const line = raw.trim().replace(/^export\s+/, '');
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 1) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
      if (process.env[key] === undefined || process.env[key] === '') process.env[key] = val;
    }
    return;
  }
}

export function isLive(args) {
  return Boolean(args.live) || process.env.IGK_LIVE === '1';
}

export async function readInput(p) {
  if (!p || p === '-') {
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    return Buffer.concat(chunks).toString('utf8');
  }
  if (!fs.existsSync(p)) die(`input not found: ${p}`, 2);
  return fs.readFileSync(p, 'utf8');
}

export async function readJson(p) {
  const text = await readInput(p);
  try {
    return JSON.parse(text);
  } catch (e) {
    return die(`input is not valid JSON (${p || 'stdin'}): ${e.message}`, 2);
  }
}

function atomicWrite(outPath, text) {
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  const tmp = `${outPath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, outPath);
}

export function writeJson(obj, outPath) {
  const text = JSON.stringify(obj, null, 2) + '\n';
  if (!outPath) {
    process.stdout.write(text);
    return;
  }
  atomicWrite(outPath, text);
  log(`wrote ${outPath}`);
}

export function writeText(text, outPath) {
  if (!outPath) {
    process.stdout.write(text);
    return;
  }
  atomicWrite(outPath, text);
  log(`wrote ${outPath}`);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function rateDelay() {
  const v = Number(process.env.IGK_RATE_DELAY_MS);
  return Number.isFinite(v) && v >= 0 ? v : 300;
}

export function usd(micro) {
  return `$${(Number(micro || 0) / 1e6).toFixed(micro && micro < 10000 ? 4 : 2)}`;
}

/**
 * Spend gate. Prints the estimate; without --live (or IGK_LIVE=1) prints the dry-run line and returns false.
 */
export function spendGate(args, { calls, micro, what }) {
  const amount = `${calls} treg call(s), about ${usd(micro)}`;
  log(`estimate: up to ${amount}, for ${what}`);
  if (isLive(args)) return true;
  log(`dry run: would spend up to ${amount}. Nothing was called. Re-run with --live (or IGK_LIVE=1) once the user approves the spend.`);
  return false;
}

export function usage(text, args) {
  if (args.help) {
    process.stdout.write(text.trim() + '\n');
    process.exit(0);
  }
}

export function intArg(v, fallback, { min = 0, max = Infinity, name = 'value' } = {}) {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) die(`${name} must be a whole number from ${min} to ${max === Infinity ? '∞' : max}`, 2);
  return n;
}

// Instagram handles -------------------------------------------------------

export const HANDLE_RE = /^[a-z0-9._]{1,30}$/;

/** Lowercase, strip @ and profile URLs. Returns null when it is not a valid handle. */
export function normalizeHandle(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).trim().toLowerCase();
  const m = s.match(/instagram\.com\/([^/?#]+)/);
  if (m) s = m[1];
  s = s.replace(/^@/, '').replace(/\/+$/, '');
  return HANDLE_RE.test(s) ? s : null;
}

export function requireHandle(v, what = 'handle') {
  const h = normalizeHandle(v);
  if (!h) die(`${what} "${v}" is not a valid Instagram handle (letters, numbers, . and _; up to 30)`, 2);
  return h;
}

export function truncate(s, n) {
  if (s === null || s === undefined) return s;
  const str = String(s);
  return str.length > n ? str.slice(0, n - 1) + '…' : str;
}

/** Accepts unix seconds, unix ms or an ISO string. Returns an ISO string or null. */
export function toIso(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' || /^\d+$/.test(String(v))) {
    const n = Number(v);
    const ms = n < 1e12 ? n * 1000 : n;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function daysSince(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return Infinity;
  return (now - t) / 86400000;
}

export function baseUrl(envName, fallback) {
  return (process.env[envName] || fallback).replace(/\/+$/, '');
}

export function isLocalBase(url) {
  try {
    const h = new URL(url).hostname;
    return h === '127.0.0.1' || h === 'localhost' || h === '[::1]' || h === '::1';
  } catch {
    return false;
  }
}
