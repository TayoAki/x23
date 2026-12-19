// SQLite through Node's built-in node:sqlite (no native dependencies). One file per deployment:
// DATA_DIR/salesprint.db (default ./data). Migrations run on first use.
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  workspace_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  stripe_customer_id TEXT,
  goal_12m TEXT,
  weekly_time_goal INTEGER NOT NULL DEFAULT 10,
  meetings_goal INTEGER NOT NULL DEFAULT 150,
  beliefs TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  name TEXT NOT NULL,
  promise TEXT,
  audience TEXT,
  guarantee_start TEXT,
  guarantee_outcome TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS packages (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  offer_id TEXT NOT NULL,
  tier TEXT NOT NULL,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  includes TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS forms (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  intro TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS form_questions (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL,
  key TEXT NOT NULL,
  label TEXT NOT NULL,
  options TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  form_id TEXT,
  name TEXT NOT NULL,
  email TEXT,
  source TEXT,
  stage TEXT NOT NULL DEFAULT 'lead',
  fit_score INTEGER NOT NULL DEFAULT 0,
  answers TEXT NOT NULL DEFAULT '{}',
  minutes_committed INTEGER NOT NULL DEFAULT 0,
  next_step TEXT,
  next_step_at TEXT,
  value_cents INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  stage_changed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS leads_ws ON leads(workspace_id, stage);
CREATE TABLE IF NOT EXISTS lead_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  lead_id TEXT NOT NULL,
  type TEXT NOT NULL,
  detail TEXT,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS lead_events_ws ON lead_events(workspace_id, at);
CREATE TABLE IF NOT EXISTS meetings (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  lead_id TEXT NOT NULL,
  held_at TEXT NOT NULL,
  rapport TEXT,
  current_reality TEXT,
  desired_reality TEXT,
  obstacles TEXT,
  tried_before TEXT,
  formed_opinion TEXT,
  insight TEXT,
  method TEXT,
  package_id TEXT,
  outcome TEXT NOT NULL,
  outcome_note TEXT,
  follow_up_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS objections (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  response TEXT,
  count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS content (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  planned_for TEXT,
  status TEXT NOT NULL DEFAULT 'idea',
  audience TEXT,
  outcome TEXT,
  value_add TEXT,
  proof TEXT,
  principles TEXT,
  process TEXT,
  form_id TEXT,
  url TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS trust_assets (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT,
  minutes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

declare global {
  var __salesprintDb: DatabaseSync | undefined;
}

function open(): DatabaseSync {
  const dir = process.env.DATA_DIR || path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, "salesprint.db"));
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  return db;
}

export function db(): DatabaseSync {
  if (!globalThis.__salesprintDb) globalThis.__salesprintDb = open();
  return globalThis.__salesprintDb;
}

export type Row = Record<string, unknown>;

export function all<T = Row>(sql: string, ...params: (string | number | null)[]): T[] {
  return db().prepare(sql).all(...params) as T[];
}

export function get<T = Row>(sql: string, ...params: (string | number | null)[]): T | undefined {
  return db().prepare(sql).get(...params) as T | undefined;
}

export function run(sql: string, ...params: (string | number | null)[]) {
  return db().prepare(sql).run(...params);
}

export function tx<T>(fn: () => T): T {
  db().exec("BEGIN");
  try {
    const out = fn();
    db().exec("COMMIT");
    return out;
  } catch (e) {
    db().exec("ROLLBACK");
    throw e;
  }
}

export const id = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

/** A stable secret for signing sessions: SESSION_SECRET, else one generated once and stored. */
export function sessionSecret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const row = get<{ value: string }>("SELECT value FROM settings WHERE key = 'session_secret'");
  if (row) return row.value;
  const v = crypto.randomBytes(32).toString("hex");
  run("INSERT OR IGNORE INTO settings (key, value) VALUES ('session_secret', ?)", v);
  return get<{ value: string }>("SELECT value FROM settings WHERE key = 'session_secret'")!.value;
}
