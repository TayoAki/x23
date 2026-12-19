// Local mock of treg.to for the eval suite. node:http only; never touches the network.
// Route: /treg/call/<catalog tool id>. Every request is recorded (method, tool, query, body, token
// header) in memory and, if MOCK_LOG / opts.logFile is set, appended as JSONL.
//
// Deterministic behaviour:
//   auth       no X-Treg-Token -> 401 ; token "broke" -> 402
//   posts      fixtures/treg/posts-<username>.json, else an empty answer (not charged)
//   comments   fixtures/treg/comments-<shortcode>[-<cursor>].json, else no comments
//   likers     fixtures/treg/likers-<shortcode>.json, else no likers
//   tagged     fixtures/treg/tagged-<username>[-<token>].json, else no items
//   followers / following   in-memory lists set with mock.setList(kind, account, handles);
//              pages of 3 (followers) and 4 (following); unknown account -> 400, not charged
//   similar    username "hugebrand" -> 400, not charged ; else fixtures/treg/similar-<username>.json
//   profile    followers from PROFILE_FOLLOWERS below, else 5000
//   username "ratelimited" -> always 429 ; any unknown tool id -> 404 with X-Treg-Error: 1
// Fixture strings "__DAYS_AGO_<n>__" become YYYY-MM-DD n days ago and "__UNIX_DAYS_AGO_<n>__" unix
// seconds n days ago, so fixtures never go stale. Handles in fixtures are made up.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

export const COST = {
  'treg.instagram.user.posts': 900,
  'treg.instagram.post.comments': 2000,
  'anyapi.instagram.post_likers': 1050,
  'tikhub.x.instagram-v2-fetch-user-tagged-posts': 2000,
  'tikhub.x.instagram-v2-fetch-user-followers': 2000,
  'tikhub.x.instagram-v2-fetch-user-following': 2000,
  'tikhub.x.instagram-v2-fetch-similar-users': 2000,
  'treg.instagram.user.profile': 940,
};
const PAGE = { followers: 3, following: 4 };
const PROFILE_FOLLOWERS = { brand_mid_one: 42000, brand_mid_two: 180000, brand_tiny: 900, brand_huge: 2400000 };

export function daysAgo(n) {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}

export function expandTokens(text) {
  return text
    .replace(/__UNIX_DAYS_AGO_(\d+)__/g, (_, n) => String(Math.floor((Date.now() - Number(n) * 86400000) / 1000)))
    .replace(/__DAYS_AGO_(\d+)__/g, (_, n) => daysAgo(Number(n)));
}

function fixture(rel) {
  const p = path.join(FIX, rel);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(expandTokens(fs.readFileSync(p, 'utf8')));
}

const safe = (s) => String(s || '').replace(/[^A-Za-z0-9._-]/g, '_');

function tikhub(items, token, total) {
  return { code: 200, message: 'Request successful (mock)', data: { data: { count: items.length, items, total: total ?? items.length }, pagination_token: token || '' } };
}

function tikhubError() {
  return { detail: { code: 400, message: 'Request failed. Please retry. (mock) You will not be charged for this request.' } };
}

export function startMock(opts = {}) {
  const log = [];
  const lists = { followers: {}, following: {} };
  const logFile = opts.logFile || process.env.MOCK_LOG;

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const u = new URL(req.url, 'http://mock');
      const raw = Buffer.concat(chunks).toString('utf8');
      let body = null;
      try { body = raw ? JSON.parse(raw) : null; } catch { body = { __invalid_json: raw }; }
      const m = u.pathname.match(/^\/treg\/call\/(.+)$/);
      const entry = {
        method: req.method,
        path: u.pathname,
        tool: m ? decodeURIComponent(m[1]) : null,
        query: Object.fromEntries(u.searchParams),
        token: req.headers['x-treg-token'] || null,
        body,
        raw_body_valid_json: !(body && body.__invalid_json),
      };
      log.push(entry);
      if (logFile) fs.appendFileSync(logFile, JSON.stringify(entry) + '\n');
      const send = (status, obj, { cost = 0, headers = {} } = {}) => {
        res.writeHead(status, { 'content-type': 'application/json', 'x-treg-cost-micro': String(cost), ...headers });
        res.end(obj === undefined ? '' : JSON.stringify(obj));
      };
      try {
        route(entry, send, lists);
      } catch (e) {
        send(500, { detail: e.message });
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(opts.port || 0, '127.0.0.1', () => {
      const { port } = server.address();
      const url = `http://127.0.0.1:${port}`;
      resolve({
        url,
        port,
        log,
        bases: { IGK_TREG_BASE: `${url}/treg` },
        setList: (kind, account, handles) => { lists[kind][account] = handles.slice(); },
        calls: (tool) => log.filter((e) => !tool || e.tool === tool),
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

function route(e, send, lists) {
  if (!e.tool) return send(404, { detail: 'not a treg call path' }, { headers: { 'x-treg-error': '1' } });
  if (!e.token) return send(401, { detail: 'missing X-Treg-Token (mock)' });
  if (e.token === 'broke') return send(402, { detail: 'payment required: balance is empty (mock)' });
  const cost = COST[e.tool];
  if (cost === undefined) return send(404, { detail: `no catalog tool ${e.tool}` }, { headers: { 'x-treg-error': '1' } });
  const user = (e.body && e.body.username) || e.query.username;
  if (user === 'ratelimited') return send(429, { detail: 'rate limited (mock)' });
  const empty = { headers: { 'x-treg-result-state': 'empty' } };

  switch (e.tool) {
    case 'treg.instagram.user.posts': {
      if (e.method !== 'POST') return send(405, { detail: 'POST only' });
      const f = fixture(`treg/posts-${safe(user)}.json`);
      return f ? send(200, f, { cost }) : send(200, { output: { posts: [] }, _treg: { outcome: 'miss' } }, empty);
    }
    case 'treg.instagram.post.comments': {
      if (e.method !== 'POST') return send(405, { detail: 'POST only' });
      const { shortcode, cursor } = e.body || {};
      const f = fixture(`treg/comments-${safe(shortcode)}${cursor ? `-${safe(cursor)}` : ''}.json`);
      return send(200, f || { output: { comments: [], count: 0, next_cursor: null } }, { cost });
    }
    case 'anyapi.instagram.post_likers': {
      if (e.method !== 'POST') return send(405, { detail: 'POST only' });
      const code = (String((e.body && e.body.url) || '').match(/\/(?:p|reel)\/([^/?#]+)/) || [])[1];
      const f = code && fixture(`treg/likers-${safe(code)}.json`);
      return send(200, f || { output: { found: true, data: { likers: [], totalLikes: 0 } }, provider: 'AnyAPI' }, { cost });
    }
    case 'tikhub.x.instagram-v2-fetch-user-tagged-posts': {
      const token = e.query.pagination_token;
      const f = fixture(`treg/tagged-${safe(user)}${token ? `-${safe(token)}` : ''}.json`);
      return send(200, f || tikhub([], '', 0), { cost });
    }
    case 'tikhub.x.instagram-v2-fetch-user-followers':
    case 'tikhub.x.instagram-v2-fetch-user-following': {
      const kind = e.tool.endsWith('followers') ? 'followers' : 'following';
      const all = lists[kind][user];
      if (!all) return send(400, tikhubError());
      const start = Number(e.query.pagination_token || 0);
      const page = all.slice(start, start + PAGE[kind]);
      const next = start + PAGE[kind] < all.length ? String(start + PAGE[kind]) : '';
      return send(200, tikhub(page.map((h, i) => ({ username: h, full_name: `Person ${start + i}`, id: String(1000 + start + i), is_private: false, is_verified: false })), next, all.length), { cost });
    }
    case 'tikhub.x.instagram-v2-fetch-similar-users': {
      if (user === 'hugebrand') return send(400, tikhubError());
      const f = fixture(`treg/similar-${safe(user)}.json`);
      return send(200, f || { code: 200, data: { data: { count: 0, items: [] } } }, { cost });
    }
    case 'treg.instagram.user.profile': {
      if (e.method !== 'POST') return send(405, { detail: 'POST only' });
      return send(200, { output: { username: user, user_id: '1', full_name: user, followers: PROFILE_FOLLOWERS[user] ?? 5000, following: 300, posts_count: 120, is_verified: false, is_private: false, biography: `bio of ${user}` } }, { cost });
    }
    default:
      return send(404, { detail: `no mock for ${e.tool}` }, { headers: { 'x-treg-error': '1' } });
  }
}

// Standalone: node evals/mock-server.mjs [--port N]  -> prints the env exports to use.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--port');
  const m = await startMock({ port: i > -1 ? Number(process.argv[i + 1]) : 0 });
  for (const [k, v] of Object.entries(m.bases)) process.stdout.write(`export ${k}=${v}\n`);
  process.stdout.write('export IGK_OFFLINE=1\nexport TREG_TOKEN=test-token\n');
}
