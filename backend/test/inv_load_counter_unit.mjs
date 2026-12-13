/* Unit + integration: "Couldn't load inventory", counted (2026-12-13, hub).
 *
 *   app      docs/app.js counts each page load's FIRST inventory load once:
 *            inv-load/ok, or inv-load/failed-<why> when the Cars list showed
 *            "Couldn't load inventory" (why: offline, http-<status>,
 *            bad-data, network, app-error). The real functions are loaded out
 *            of app.js into a vm with a recording sendEvent; the wiring in
 *            _loadLiveInventory is checked on the source text.
 *   email    backend/src/ops_monitor.js: the funnel row "Inventory didn't
 *            load" per platform (a dash where no build counted a visit), a
 *            note with the 7-day figures and reasons, and an open issue when
 *            yesterday at least 3 visits (and 10%) on one platform opened to
 *            the error with the device online. Pure functions on fixtures,
 *            then the whole daily report on SQLite with every migration.
 *
 * Run: node backend/test/inv_load_counter_unit.mjs */
import fs, { readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { funnelCell, invLoadCounts, invLoadNote, invLoadConditions, invWhyLabel, funnelNotes, INV_LOAD_PREFIX,
  INV_ISSUE_MIN, INV_ISSUE_SHARE, buildDailyReport } from '../src/ops_monitor.js';

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`);
  if (!ok) failures++;
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const EVENT_RE = /^[a-z0-9][a-z0-9/_-]{0,47}$/;   // backend/src/attribution.js

/* ---------- the app: real code out of docs/app.js ---------- */
const APP = process.env.APP_JS || new URL('../../docs/app.js', import.meta.url);
const src = fs.readFileSync(APP, 'utf8');
const lines = src.split('\n');
function fn(name) {
  const start = lines.findIndex((l) => l.startsWith(`function ${name}(`) || l.startsWith(`async function ${name}(`));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return end < 0 ? null : lines.slice(start, end + 1).join('\n');
}
function konst(name) {
  const start = lines.findIndex((l) => l.startsWith(`const ${name} = `) || l.startsWith(`let ${name} = `));
  if (start < 0) return null;
  if (/;\s*(\/\/.*)?$/.test(lines[start])) return lines[start];
  const end = lines.findIndex((l, i) => i > start && /^[}\]]\)?;/.test(l));
  return end < 0 ? null : lines.slice(start, end + 1).join('\n');
}
const parts = {};
for (const n of ['FUNNEL_EVENTS', 'REASON_EVENTS', '_invOutcomeCounted']) { parts[n] = konst(n); check(`app.js has ${n}`, !!parts[n]); }
for (const n of ['track', 'invLoadFailWhy', 'invCountOutcome', '_loadLiveInventory']) { parts[n] = fn(n); check(`app.js has function ${n}`, !!parts[n]); }
if (failures) { console.log(`\n${failures} FAILURES (cannot load the code)`); process.exit(1); }

function boot() {
  const sent = [];
  const ctx = { console, sent };
  vm.createContext(ctx);
  new vm.Script('const GOATCOUNTER_CODE = null; function sendEvent(e) { sent.push(e); }\n'
    + ['FUNNEL_EVENTS', 'REASON_EVENTS', '_invOutcomeCounted', 'track', 'invLoadFailWhy', 'invCountOutcome'].map((n) => parts[n]).join('\n')
    + '\nglobalThis.__api = { track, invLoadFailWhy, invCountOutcome };', { filename: 'app.js (extract)' }).runInContext(ctx);
  return { api: ctx.__api, sent };
}

{
  const { api } = boot();
  const why = api.invLoadFailWhy;
  const st = (s) => Object.assign(new Error('not found'), { status: s });
  check('why: the device says offline -> offline, whatever the error', why(st(503), false) === 'offline' && why(new TypeError('Failed to fetch'), false) === 'offline');
  check('why: the host answered an error status -> http-<status>', why(st(403), true) === 'http-403' && why(st(503), undefined) === 'http-503' && why(st(404), true) === 'http-404');
  check('why: a status that is not an HTTP status is not trusted -> network', why(st(0), true) === 'network' && why(st(999), true) === 'network' && why(st('x'), true) === 'network');
  check('why: a file that does not parse -> bad-data', why(new SyntaxError('Unexpected token <'), true) === 'bad-data');
  check('why: no answer, or one the browser would not hand over (bot-check page, no CORS) -> network',
    why(new TypeError('Failed to fetch'), true) === 'network' && why(null, true) === 'network' && why(undefined, true) === 'network');
}
{
  const b = boot();
  b.api.track('inv-load/failed-http-503');
  check('track: inv-load/<outcome> goes out as itself, and no bare "inv-load" counter', eq(b.sent, ['inv-load/failed-http-503']), JSON.stringify(b.sent));
}
{
  const b = boot();
  b.api.invCountOutcome('ok');
  b.api.invCountOutcome('failed-network');
  b.api.invCountOutcome('ok');
  check('once per page load: the first outcome only (ok, then a later failure is not counted)', eq(b.sent, ['inv-load/ok']), JSON.stringify(b.sent));
  const c = boot();
  c.api.invCountOutcome('failed-offline');
  c.api.invCountOutcome('ok');
  check('once per page load: a first failure stands, a later recovery is not counted', eq(c.sent, ['inv-load/failed-offline']), JSON.stringify(c.sent));
}
{
  const names = ['ok', 'failed-offline', 'failed-network', 'failed-bad-data', 'failed-app-error', 'failed-http-403', 'failed-http-599'].map((o) => {
    const b = boot(); b.api.invCountOutcome(o); return b.sent[0];
  });
  check('every outcome is a name the events API accepts', names.every((e) => EVENT_RE.test(e)) && names.every((e) => e.startsWith(INV_LOAD_PREFIX)), JSON.stringify(names));
}
{
  const L = parts._loadLiveInventory;
  const oks = (L.match(/invCountOutcome\('ok'\)/g) || []).length;
  check('wiring: ok is counted where car data goes on screen (API, shards, cached file, network file)', oks === 4, String(oks));
  const fails = (L.match(/invCountOutcome\('failed-'/g) || []).length;
  const iFail = L.indexOf("invCountOutcome('failed-'"), iQuiet = L.indexOf('if (shownScrapedAt) return; // cached data already on screen');
  const iEmpty = L.indexOf('Couldn\\u2019t load inventory');
  check('wiring: one failure count, only when the empty state is shown (not when cached cars stay on screen)',
    fails === 1 && iQuiet > 0 && iFail > iQuiet && iEmpty > iFail, JSON.stringify({ fails, iQuiet, iFail, iEmpty }));
  check('wiring: the failure reason comes from invLoadFailWhy with navigator.onLine, app-error once the data is in',
    /invCountOutcome\('failed-' \+ \(applying \? 'app-error' : invLoadFailWhy\(e, navigator\.onLine\)\)\)/.test(L), L.slice(iFail - 10, iFail + 120));
  check('wiring: an error status keeps its number', /if \(!resp\.ok\) \{ const err = new Error\('not found'\); err\.status = resp\.status; throw err; \}/.test(L));
  check('wiring: "applying" is set only after the file arrived and parsed', /const raw = await resp\.json\(\);[\s\S]*applying = true;\s*\n\s*applyInventory\(raw, \{/.test(L));
  check('wiring: REASON_EVENTS maps inv-load to itself, FUNNEL_EVENTS has no bare inv-load', /'inv-load': 'inv-load'/.test(parts.REASON_EVENTS) && !/'inv-load'/.test(parts.FUNNEL_EVENTS));
}

/* ---------- the daily email: pure functions on fixtures ---------- */
const cell = (y, w) => ({ yesterday: y, week: w });
function usage({ all = {}, failed = {}, why = {} } = {}) {
  const roll = (m) => {
    const by = {}; let y = 0, w = 0;
    for (const [p, c] of Object.entries(m)) { by[p] = c; y += c.yesterday; w += c.week; }
    return { yesterday: y, week: w, by };
  };
  return { funnel: { 'inv:all': roll(all), 'inv:failed': roll(failed) }, invWhy: why, funnelV2: {}, funnelV4: {}, window: {} };
}
{
  const u = usage({
    all: { web: cell(42, 143), android: cell(14, 14) },
    failed: { web: cell(2, 3), android: cell(4, 4) },
    why: { web: { offline: cell(2, 2), network: cell(0, 1) }, android: { network: cell(3, 3), 'http-403': cell(1, 1) } },
  });
  check('cells: a platform with counted visits shows its failures', eq(funnelCell(u, 'inv:failed', 'web'), cell(2, 3)) && eq(funnelCell(u, 'inv:failed', 'android'), cell(4, 4)));
  check('cells: a platform with no counting build is a dash, not 0', funnelCell(u, 'inv:failed', 'ios') === null);
  const zero = usage({ all: { web: cell(10, 50) } });
  check('cells: counted visits and no failure is a real 0', eq(funnelCell(zero, 'inv:failed', 'web'), cell(0, 0)));
  check('counts: per platform and column, reasons only where not 0',
    eq(invLoadCounts(u, 'week'), { web: { visits: 143, failed: 3, why: { offline: 2, network: 1 } }, android: { visits: 14, failed: 4, why: { network: 3, 'http-403': 1 } } })
    && eq(invLoadCounts(u, 'yesterday').web, { visits: 42, failed: 2, why: { offline: 2 } }), JSON.stringify(invLoadCounts(u, 'week')));
  const note = invLoadNote(u);
  check('note: what it counts, 7 d per platform with reasons in words, and the dash explained',
    note === 'Inventory didn\'t load: visits whose first load of the car list failed and showed "Couldn\'t load inventory" (an app launch or a web page load, counted once).'
      + ' 7 d: Web 3 of 143 visits (device offline 2, network or blocked 1) · Android 4 of 14 visits (network or blocked 3, HTTP 403 1).'
      + ' A dash for iOS: no build that counts it reported in the 7 days (the apps count it from the release after 1.13.7).', note);
  check('note: it is one of the funnel notes (text and HTML email both print those)', funnelNotes(u).includes(note));
  const none = invLoadNote(usage());
  check('note: nothing counted anywhere yet says so for all three',
    / \(an app launch or a web page load, counted once\)\. A dash for Web and iOS and Android: no build that counts it reported in the 7 days \(the apps count it from the release after 1\.13\.7\)\.$/.test(none), none);
  check('labels: HTTP status and plain words', invWhyLabel('http-403') === 'HTTP 403' && invWhyLabel('network') === 'network or blocked'
    && invWhyLabel('bad-data') === 'unreadable file' && invWhyLabel('app-error') === 'app error' && invWhyLabel('offline') === 'device offline' && invWhyLabel('odd') === 'odd');
  const cond = invLoadConditions(u);
  check('issue: Android 4 of 14 online failures yesterday is an open issue; Web (2 offline only) is not',
    cond.length === 1 && cond[0].id === 'inv-load-failed:android'
    && cond[0].title === 'Android: 4 of 14 visits yesterday opened to "Couldn\'t load inventory" with the device online (network or blocked 3, HTTP 403 1).'
      + ' Check that the data loads on Android (ops/release.md 2026-12-13)', JSON.stringify(cond));
}
{
  const one = (visits, failed, why) => invLoadConditions(usage({ all: { ios: cell(visits, visits) }, failed: { ios: cell(failed, failed) }, why: { ios: why } }));
  check(`issue threshold: ${INV_ISSUE_MIN} visits and ${INV_ISSUE_SHARE * 100}%`, INV_ISSUE_MIN === 3 && INV_ISSUE_SHARE === 0.1);
  check('issue: 2 failures is not an issue (one bad phone)', one(5, 2, { network: cell(2, 2) }).length === 0);
  check('issue: 3 of 40 (7.5%) is not an issue', one(40, 3, { network: cell(3, 3) }).length === 0);
  check('issue: 3 of 30 (10%) is an issue', one(30, 3, { network: cell(3, 3) }).length === 1);
  check('issue: offline phones never make an issue', one(10, 9, { offline: cell(9, 9) }).length === 0);
  check('issue: offline ones are taken off before the threshold', one(10, 4, { offline: cell(2, 2), 'http-503': cell(2, 2) }).length === 0
    && one(10, 5, { offline: cell(2, 2), 'http-503': cell(3, 3) }).length === 1);
  check('issue: none without usage, or when usage failed to load', invLoadConditions(null).length === 0 && invLoadConditions({ error: 'x' }).length === 0);
}

/* ---------- the whole daily report on SQLite (D1 shim) ---------- */
function d1(db) {
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return { prepare: (sql) => wrap(sql), batch: async (stmts) => Promise.all(stmts.map((st) => st.all())) };
}
{
  const db = new DatabaseSync(':memory:');
  const mdir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(mdir).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, mdir), 'utf8'));
  const ins = db.prepare('INSERT INTO events_daily (day, event, source, campaign, medium, platform, n) VALUES (?, ?, ?, ?, ?, ?, ?)');
  // now = Dec 14 13:07 UTC: yesterday = Dec 13, the 7 days = Dec 7–13.
  for (const [d, e, p, n, src] of [
    ['2026-12-13', 'inv-load/ok', 'web', 30, ''], ['2026-12-13', 'inv-load/ok', 'web', 10, 'reddit'], ['2026-12-10', 'inv-load/ok', 'web', 100, ''],
    ['2026-12-13', 'inv-load/failed-offline', 'web', 2, ''], ['2026-12-11', 'inv-load/failed-network', 'web', 1, ''],
    ['2026-12-13', 'inv-load/ok', 'android', 10, ''], ['2026-12-13', 'inv-load/failed-network', 'android', 3, ''], ['2026-12-13', 'inv-load/failed-http-403', 'android', 1, ''],
    ['2026-12-06', 'inv-load/failed-network', 'ios', 50, ''],   // before the 7 days: iOS stays a dash
    ['2026-12-13', 'first-visit', 'web', 12, ''],
  ]) ins.run(d, e, src, '', '', p, n);
  db.prepare("INSERT OR REPLACE INTO inv_meta (id, updated_at, manifest, directory) VALUES (1, ?, '{}', ?)").run('2026-12-14T11:00:00Z',
    JSON.stringify({ yards: [['Y1']], counts: { yards: 1, vehicles: 100 }, scrapedAt: '2026-12-14T10:40:00Z' }));
  const kv = new Map();
  const env = { DB: d1(db), ENTITLEMENTS: {
    get: async (k, type) => { const x = kv.get(k) ?? null; return type === 'json' && x != null ? JSON.parse(x) : x; },
    put: async (k, v) => { kv.set(k, v); }, delete: async (k) => { kv.delete(k); },
    list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith('/yard_health.json')) return new Response(JSON.stringify({ scrapedAt: '2026-12-14T10:40:00Z', yards: {} }));
    if (u.endsWith('/inventory_meta.json')) return new Response(JSON.stringify({ vehicles: 100 }));
    return new Response('not found', { status: 404 });
  };
  const quiet = console.log; console.log = () => {};
  let rep;
  try { rep = await buildDailyReport(env, { now: Date.parse('2026-12-14T13:07:00Z') }); } finally { console.log = quiet; globalThis.fetch = realFetch; }
  const t = rep.email.text, h = rep.email.html;
  const row = t.split('\n').find((l) => l.startsWith("    Inventory didn't load")) || '';
  const cells = row.slice(4 + 22).trim().split(/\s+/);
  check('daily text: the row, web 2 / 3 (sources summed), iOS dash (only older rows), Android 4 / 4', eq(cells, ['2', '3', '–', '–', '4', '4']), row);
  check('daily text: the row sits right under First visits', (() => { const L = t.split('\n'); const i = L.findIndex((l) => l.startsWith('    First visits')); return i > 0 && L[i + 1] === row; })());
  check('daily text: the note with the 7 d figures and reasons',
    t.includes("Note: Inventory didn't load: visits whose first load of the car list failed") && t.includes('7 d: Web 3 of 143 visits (device offline 2, network or blocked 1) · Android 4 of 14 visits (network or blocked 3, HTTP 403 1).'),
    (t.match(/Note: Inventory[^\n]*/) || [''])[0]);
  check('daily: Android is an open issue, Web is not', rep.openConditions.some((c) => c.id === 'inv-load-failed:android') && !rep.openConditions.some((c) => c.id === 'inv-load-failed:web'),
    JSON.stringify(rep.openConditions.map((c) => c.id)));
  check('daily text: the issue is listed under OPEN ISSUES', t.indexOf('Android: 4 of 14 visits yesterday opened to "Couldn\'t load inventory"') > t.indexOf('OPEN ISSUES'));
  check('daily html: the row and the note are in the Funnel section', h.includes('Inventory didn&#39;t load') || h.includes("Inventory didn't load"));
  check('daily html: iOS cell is a dash in that row', (() => {
    const i = h.search(/Inventory didn(&#39;|')t load<\/span>/); if (i < 0) return false;
    const tr = h.slice(i, h.indexOf('</tr>', i));
    return (tr.match(/>–</g) || []).length === 1 && tr.includes('2 / 3') && tr.includes('4 / 4');
  })());
  check('daily: no raw counter name in the email', !/inv-load\//.test(t) && !/inv-load\//.test(h) && !/inv:failed|inv:all/.test(t) && !/inv:failed|inv:all/.test(h));
}

console.log(`\n${failures ? failures + ' FAILURES' : 'ALL PASS'}`);
process.exit(failures ? 1 : 0);
