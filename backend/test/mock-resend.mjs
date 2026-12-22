#!/usr/bin/env node
/* Local stand-in for Resend (POST /emails) and for the public site data
 * files the daily ops email reads (GET /data/yard_health.json,
 * /data/inventory_meta.json). The Worker only talks to it when DEV_MODE=1 and
 * RESEND_API_URL_TEST / OPS_DATA_BASE_TEST are set (see src/ops.js and
 * src/ops_monitor.js) — same guard style as mock-fcm.mjs.
 *
 *   POST /emails   → records the email; answers with the current mode
 *                    (default 200 {id}); requires "Bearer re_…" auth
 *   POST /mode     {status, message}  — force the next answers (e.g. 403)
 *   GET  /sent     → accepted emails [{from, to, subject, text, html, headers}]
 *   GET  /rejected → emails answered with a non-2xx status
 *   GET  /ping
 *
 * Usage: node mock-resend.mjs <port>
 */
import { createServer } from 'node:http';

const port = Number(process.argv[2] || 8798);
const sent = [];
const rejected = [];
let mode = { status: 200, message: '' };

const now = Date.now();
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const D = 86400_000;
// Fixture: one healthy yard, one dormant (newest car 200 d old), one frozen
// (unchanged for 5 d), one both.
const YARD_HEALTH = {
  schemaVersion: 1, scrapedAt: iso(now), staleAfterScans: 6,
  yards: {
    'Healthy Yard - Ogden': { count: 900, lastChangedAt: iso(now - 3600_000), newestDateAdded: day(now - D), unchangedScans: 0 },
    'Dormant Yard - Orem': { count: 80, lastChangedAt: iso(now - 3600_000), newestDateAdded: day(now - 200 * D), unchangedScans: 0 },
    'Frozen Yard - Provo': { count: 500, lastChangedAt: iso(now - 7 * D), newestDateAdded: day(now - 8 * D), unchangedScans: 42 },   // 7 d = 5 weekdays whatever today is
    'Ghost Yard - Lehi': { count: 60, lastChangedAt: iso(now - 9 * D), newestDateAdded: day(now - 300 * D), unchangedScans: 54 },
    'Lull Yard - Sandy': { count: 700, lastChangedAt: iso(now - 1.5 * D), newestDateAdded: day(now - 2 * D), unchangedScans: 9 },   // 1.5 d = at most 2 weekdays: an ordinary lull, NOT frozen
    'Carried Yard - Bartow': { count: 900, lastChangedAt: iso(now - 6 * D), newestDateAdded: day(now - 7 * D), unchangedScans: 36, carried: true },
    // Chain feed freeze: 5 of 6 "Big Chain" yards unchanged 8 scans (~1.3 d:
    // not yet 3 weekdays, so NOT frozen per-yard) -> chain-frozen. "Tiny
    // Chain" has only 2 yards, both stuck: below the chain minimum.
    'Big Chain - A': { count: 500, lastChangedAt: iso(now - 1.3 * D), newestDateAdded: day(now - 2 * D), unchangedScans: 8 },
    'Big Chain - B': { count: 500, lastChangedAt: iso(now - 1.3 * D), newestDateAdded: day(now - 2 * D), unchangedScans: 8 },
    'Big Chain - C': { count: 500, lastChangedAt: iso(now - 1.3 * D), newestDateAdded: day(now - 2 * D), unchangedScans: 8 },
    'Big Chain - D': { count: 500, lastChangedAt: iso(now - 1.2 * D), newestDateAdded: day(now - 2 * D), unchangedScans: 7 },
    'Big Chain - E': { count: 500, lastChangedAt: iso(now - 1.2 * D), newestDateAdded: day(now - 2 * D), unchangedScans: 7 },
    'Big Chain - F': { count: 500, lastChangedAt: iso(now - 3600_000), newestDateAdded: day(now - D), unchangedScans: 0 },
    'Tiny Chain - X': { count: 50, lastChangedAt: iso(now - 1.3 * D), newestDateAdded: day(now - 2 * D), unchangedScans: 9 },
    'Tiny Chain - Y': { count: 50, lastChangedAt: iso(now - 1.3 * D), newestDateAdded: day(now - 2 * D), unchangedScans: 9 },
    'Renamed Yard - Old Name': { count: 400, lastChangedAt: iso(now - 6 * D), unchangedScans: 10, missingScans: 8, missingReason: 'renamed to Renamed Yard - New Name' },
    'Retired Yard - Belleville': { count: 895, lastChangedAt: iso(now - 9 * D), unchangedScans: 31, missingScans: 12, missingReason: 'retired' },
    'Blocked Yard - Toledo': { count: 610, lastChangedAt: iso(now - 9 * D), unchangedScans: 0, missingScans: 54, missingReason: 'fetch blocked, no usable snapshot' },
  },
  // Chain renames between two scans (scraper _chain_renames, 2026-12-09):
  // an outside one 5 h ago (an open issue), ours 1 h ago (listed only), one
  // 30 h ago (out of the daily email's 24 h).
  renames: [
    { chain: 'Big Chain', at: iso(now - 5 * 3600_000), renamed: 390, inBoth: 2900, ours: false,
      examples: [['Subaru Outback', 'Legacy', 169], ['Chevrolet S-10', 'S TRUCK', 161]] },
    { chain: 'Big Chain', at: iso(now - 3600_000), renamed: 120, inBoth: 2900, ours: true, examples: [['Subaru Legacy', 'Outback', 120]] },
    { chain: 'Tiny Chain', at: iso(now - 30 * 3600_000), renamed: 100, inBoth: 100, ours: false, examples: [] },
  ],
};
const INVENTORY_META = { scrapedAt: iso(now), vehicles: 1541 };
// A sale the scan saw the words of (scraper/sale_events.py `unparsed`).
const SALE_EVENTS = { updatedAt: iso(now), events: [], unparsed: [{ chain: 'Pick Your Part', yard: null, raw: "SAVE! New Year's Half-Price Days <Dec 31> - January 2",
  readsLike: { pct: 50, start: '2026-12-31', end: '2027-01-02' } }] };
// Every make/model name in the scan (docs/data/models.json). POST /models
// replaces it, so a test can "rename" a model between two daily runs.
let MODELS = { scrapedAt: iso(now), makes: { Toyota: { '4Runner': 12, Tacoma: 5 }, Chevrolet: { 'Silverado 1500': 30 }, Scion: { tC: 3 } } };

const json = (res, status, obj) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(obj));
};
const readBody = (req) => new Promise((resolve) => {
  let b = '';
  req.on('data', (c) => { b += c; });
  req.on('end', () => resolve(b));
});

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && url.pathname === '/ping') return json(res, 200, { ok: true });
  if (req.method === 'GET' && url.pathname === '/sent') return json(res, 200, sent);
  if (req.method === 'GET' && url.pathname === '/rejected') return json(res, 200, rejected);
  if (req.method === 'GET' && url.pathname === '/data/yard_health.json') return json(res, 200, YARD_HEALTH);
  if (req.method === 'GET' && url.pathname === '/data/inventory_meta.json') return json(res, 200, INVENTORY_META);
  if (req.method === 'GET' && url.pathname === '/data/sale_events.json') return json(res, 200, SALE_EVENTS);
  if (req.method === 'GET' && url.pathname === '/data/models.json') return json(res, 200, MODELS);
  if (req.method === 'POST' && url.pathname === '/models') {
    try { MODELS = { ...MODELS, ...JSON.parse(await readBody(req)) }; } catch { /* keep */ }
    return json(res, 200, MODELS);
  }
  if (req.method === 'POST' && url.pathname === '/mode') {
    try { mode = { status: 200, message: '', ...JSON.parse(await readBody(req)) }; } catch { /* keep */ }
    return json(res, 200, mode);
  }
  if (req.method === 'POST' && url.pathname === '/emails') {
    let msg = {};
    try { msg = JSON.parse(await readBody(req)); } catch { msg = {}; }
    if (!/^Bearer re_/.test(req.headers.authorization || '')) {
      return json(res, 401, { statusCode: 401, name: 'missing_api_key', message: 'Missing API key' });
    }
    const rec = { from: msg.from, to: msg.to, subject: msg.subject, text: msg.text, html: msg.html, headers: msg.headers };
    if (mode.status >= 300) {
      rejected.push({ ...rec, status: mode.status });
      return json(res, mode.status, { statusCode: mode.status, name: 'validation_error', message: mode.message || 'rejected' });
    }
    sent.push(rec);
    return json(res, 200, { id: `mock-${sent.length}` });
  }
  json(res, 404, { error: 'not found' });
}).listen(port, '127.0.0.1', () => console.log('mock-resend listening on', port));
