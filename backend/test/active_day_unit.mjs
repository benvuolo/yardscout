/* Unit + integration: "People active" (growth, 2026-12-17, owner approved;
 * ops/growth.md 12-15).
 *
 *   client    docs/app.js PEOPLE ACTIVE TODAY: one anonymous 'active' per
 *             device per LOCAL calendar day. Same day = 1 event whatever the
 *             opens, foregrounds and reloads; the next day = 1 more; storage
 *             that throws (private mode) = no crash and no flood (memory
 *             decides: at most one per page load and day). Only the last day
 *             sent is kept (ys_active_day); the beacon carries nothing new.
 *             Wired to page open, visibilitychange (visible) and 'resume'.
 *   email     backend/src/ops_monitor.js: "People active: yesterday N (web a
 *             / iPhone b / Android c), last 7 days avg M a day", the average
 *             over the days counted only while counting is newer than 7 days;
 *             the whole daily report on SQLite (text and HTML).
 *   scorecard backend/src/scorecard.js: one line under "New visitors a day".
 *
 * Run: node backend/test/active_day_unit.mjs   (APP_JS=<path> tests another
 * copy of app.js). */
process.env.TZ = 'America/New_York';   // a local day that is not the UTC day
import fs, { readdirSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { peopleActive, peopleActiveLine, funnelNotes, buildDailyReport } from '../src/ops_monitor.js';
import { computeScorecard, scorecardItems, activeLine } from '../src/scorecard.js';

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`);
  if (!ok) failures++;
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* ---------- client: the real code out of docs/app.js ---------- */
const APP = process.env.APP_JS || new URL('../../docs/app.js', import.meta.url);
const src = fs.readFileSync(APP, 'utf8');
const lines = src.split('\n');
function fn(name) {
  const start = lines.findIndex((l) => l.startsWith(`function ${name}(`));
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
const CONSTS = ['FUNNEL_EVENTS', 'REASON_EVENTS', 'EVENTS_V', 'TEST_DEVICE_WAIT_MS', 'testDevice', 'heldEvents', 'appTag', 'ACTIVE_DAY_KEY', '_activeDayMem'];
const FNS = ['analyticsOff', 'settleTestDevice', 'appTagEvent', 'sendEvent', 'postEvent', 'track', 'localDayStr', 'trackActive'];
const parts = {};
for (const n of CONSTS) { parts[n] = konst(n); check(`app.js has const ${n}`, !!parts[n]); }
for (const n of FNS) { parts[n] = fn(n); check(`app.js has function ${n}`, !!parts[n]); }
if (failures) { console.log(`\n${failures} FAILURES (cannot load the code)`); process.exit(1); }

function boot({ hostname = 'yardscout.io', native = false, android = false, store = {}, brokenStorage = false } = {}) {
  const beacons = [];
  const ctx = {
    console, Date, String,
    location: { hostname },
    navigator: { webdriver: false, sendBeacon: (url, blob) => { beacons.push(JSON.parse(blob.text)); return true; } },
    Blob: class { constructor(p) { this.text = p.join(''); } },
    localStorage: brokenStorage
      ? { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} }
      : { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    fetch: async () => ({ ok: true }),
    setTimeout: () => 0,
    Promise,
  };
  vm.createContext(ctx);
  const prelude = `const IS_NATIVE = ${native}; const IS_ANDROID = ${native && android};
    const GOATCOUNTER_CODE = null; const ATTRIB = null; const EVENTS_API = 'https://api.test/v1/events';\n`;
  new vm.Script(prelude + parts.analyticsOff + '\nconst ANALYTICS_OFF = analyticsOff(location.hostname, navigator.webdriver, IS_NATIVE);\n'
    + CONSTS.map((n) => parts[n]).join('\n') + '\n' + FNS.filter((n) => n !== 'analyticsOff').map((n) => parts[n]).join('\n')
    + '\nif (IS_NATIVE) settleTestDevice(false);\nglobalThis.__api = { trackActive, localDayStr };', { filename: 'app.js (extract)' }).runInContext(ctx);
  return { api: ctx.__api, beacons, store, events: () => beacons.map((b) => b.e) };
}
// New York times. Dec 17 08:00 … Dec 17 23:30 local is one local day although
// 23:30 local is already Dec 18 in UTC.
const at = (iso) => new Date(iso);
const D17_MORNING = at('2026-12-17T13:00:00Z'), D17_NOON = at('2026-12-17T17:00:00Z'), D17_LATE = at('2026-12-18T04:30:00Z');
const D18_EARLY = at('2026-12-18T05:30:00Z'), D18_EVENING = at('2026-12-18T23:00:00Z'), D19 = at('2026-12-19T15:00:00Z');
{
  const b = boot();
  check('local day: 23:30 in New York is still Dec 17 (UTC says Dec 18)', b.api.localDayStr(D17_LATE) === '2026-12-17', b.api.localDayStr(D17_LATE));
  const r = [b.api.trackActive(D17_MORNING), b.api.trackActive(D17_NOON), b.api.trackActive(D17_NOON), b.api.trackActive(D17_LATE)];
  check('same day: four opens / foregrounds = 1 event', eq(b.events(), ['active']) && eq(r, [true, false, false, false]), JSON.stringify([b.events(), r]));
  check('same day: storage keeps only the last day sent', eq(b.store, { ys_active_day: '2026-12-17' }), JSON.stringify(b.store));
  check('beacon: event, utm fields, platform and version only (no id, no day, no count)',
    b.beacons.length === 1 && Object.keys(b.beacons[0]).sort().join() === 'cmp,e,med,p,src,v' && b.beacons[0].p === 'web', JSON.stringify(b.beacons));
  b.api.trackActive(D18_EARLY); b.api.trackActive(D18_EVENING);
  check('next day: 1 more (2 in all), whatever the number of opens', eq(b.events(), ['active', 'active']), JSON.stringify(b.events()));
  b.api.trackActive(D19);
  check('the day after: 1 more again (3 in all)', b.events().length === 3 && b.store.ys_active_day === '2026-12-19');

  // A reload (new page, same browser storage) on a day already counted.
  const reload = boot({ store: b.store });
  reload.api.trackActive(D19);
  check('reload on a day already counted: 0 events', reload.beacons.length === 0);
  // A first-ever open: no stored day.
  const fresh = boot(); fresh.api.trackActive(D17_NOON);
  check('first open on a device: 1 event', eq(fresh.events(), ['active']));
  // A stored day in the future (clock moved back) still counts today once.
  const odd = boot({ store: { ys_active_day: '2027-01-01' } }); odd.api.trackActive(D17_NOON); odd.api.trackActive(D17_LATE);
  check('a stored day that is not today counts today once', odd.events().length === 1 && odd.store.ys_active_day === '2026-12-17');
}
{
  // Private mode: storage throws on read and write.
  const p = boot({ brokenStorage: true });
  let threw = false, r = [];
  try { for (let i = 0; i < 25; i++) r.push(p.api.trackActive(D17_NOON)); } catch (e) { threw = true; }
  check('private mode: no crash', !threw);
  check('private mode: 25 foregrounds on one day = 1 event (no flood)', p.beacons.length === 1 && r.filter(Boolean).length === 1, String(p.beacons.length));
  p.api.trackActive(D18_EARLY); p.api.trackActive(D18_EVENING);
  check('private mode: the next day = 1 more', p.beacons.length === 2, String(p.beacons.length));
}
{
  // The app shells: their platform; an app left open overnight counts again on foreground.
  const ios = boot({ hostname: 'localhost', native: true });
  ios.api.trackActive(D17_MORNING); ios.api.trackActive(D17_LATE); ios.api.trackActive(D18_EARLY);
  check('iPhone shell: 1 a day, sent as ios', eq(ios.events(), ['active', 'active']) && ios.beacons.every((x) => x.p === 'ios'), JSON.stringify(ios.beacons));
  const and = boot({ hostname: 'localhost', native: true, android: true });
  and.api.trackActive(D17_MORNING);
  check('Android shell: sent as android', and.beacons.length === 1 && and.beacons[0].p === 'android');
  const local = boot({ hostname: 'localhost' }); local.api.trackActive(D17_MORNING);
  check('web on localhost (tests, dev copies): nothing sent', local.beacons.length === 0);
}
{
  // Wiring in app.js: page open, foreground, Capacitor resume.
  check('wired: called once when the page or app opens', /\ntrackActive\(\);\n/.test(src));
  check('wired: visibilitychange to visible', /document\.addEventListener\('visibilitychange', \(\) => \{\n  if \(document\.visibilityState === 'visible'\) trackActive\(\);\n\}\);/.test(src));
  check("wired: Capacitor 'resume'", /document\.addEventListener\('resume', \(\) => trackActive\(\)\);/.test(src));
  check("FUNNEL_EVENTS maps 'active' to 'active'", /'active': 'active'/.test(parts.FUNNEL_EVENTS));
  check('only one localDayStr in app.js (no duplicate declaration)', (src.match(/\nfunction localDayStr\(/g) || []).length === 1);
}

/* ---------- email: pure ---------- */
const W = { yesterday: '2026-12-16', weekAgo: '2026-12-10', today: '2026-12-17' };
const fun = (y, wk, by) => ({ active: { yesterday: y, week: wk, by } });
{
  const u = { window: W, activeSince: '2026-11-30', funnel: fun(31, 196, { web: { yesterday: 25, week: 150 }, ios: { yesterday: 4, week: 30 }, android: { yesterday: 2, week: 16 } }) };
  check('line: a full week', peopleActiveLine(u) === 'People active: yesterday 31 (web 25 / iPhone 4 / Android 2), last 7 days avg 28 a day', peopleActiveLine(u));
  const u2 = { window: W, activeSince: '2026-12-14', funnel: fun(20, 50, { web: { yesterday: 20, week: 50 } }) };
  check('line: counting began 3 days ago, average over those 3 days, a platform with nothing reads 0',
    peopleActiveLine(u2) === 'People active: yesterday 20 (web 20 / iPhone 0 / Android 0), avg 17 a day over the 3 days counted so far (since Dec 14, that day only partly)', peopleActiveLine(u2));
  check('line: began yesterday = 1 day', peopleActive({ window: W, activeSince: '2026-12-16', funnel: fun(9, 9, { web: { yesterday: 9, week: 9 } }) }).days === 1);
  check('line: began exactly 7 days back = a full week', peopleActive({ window: W, activeSince: '2026-12-10', funnel: fun(1, 7, {}) }).days === 7);
  check('line: nothing counted yet says so (no zeros invented)', peopleActiveLine({ window: W, activeSince: null, funnel: {} }).startsWith('People active: not counted yet'));
  check('line: counting began today (after the day shown) = not counted yet', peopleActiveLine({ window: W, activeSince: '2026-12-17', funnel: {} }).startsWith('People active: not counted yet'));
  check('note: what it counts is one of the funnel notes', funnelNotes({ funnel: {}, funnelV2: {}, funnelV4: {}, window: W }).some((n) => n.startsWith('People active: devices that opened YardScout')));
}

/* ---------- email: the whole daily report on SQLite (D1 shim) ---------- */
function d1(db) {
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return { prepare: (sql) => wrap(sql), batch: async (stmts) => Promise.all(stmts.map((st) => st.all())) };
}
const rowsFixture = [
  // now = Dec 17 13:07 UTC: yesterday = Dec 16, the 7 days = Dec 10–16. Counting began Dec 9.
  ['2026-12-09', 'web', 70, ''],                                     // before the 7 days: not in the average
  ['2026-12-16', 'web', 20, ''], ['2026-12-16', 'web', 5, 'reddit'], // sources summed
  ['2026-12-16', 'ios', 4, ''], ['2026-12-16', 'android', 2, ''],
  ['2026-12-15', 'web', 30, ''], ['2026-12-14', 'web', 30, ''], ['2026-12-13', 'web', 30, ''],
  ['2026-12-12', 'web', 30, ''], ['2026-12-11', 'web', 30, ''], ['2026-12-10', 'ios', 15, ''],
];
{
  const db = new DatabaseSync(':memory:');
  const mdir = new URL('../migrations/', import.meta.url);
  for (const f of readdirSync(mdir).filter((x) => x.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, mdir), 'utf8'));
  const ins = db.prepare('INSERT INTO events_daily (day, event, source, campaign, medium, platform, n) VALUES (?, ?, ?, ?, ?, ?, ?)');
  for (const [d, p, n, s] of rowsFixture) ins.run(d, 'active', s, '', '', p, n);
  ins.run('2026-12-16', 'first-visit', '', '', '', 'web', 12);
  db.prepare("INSERT OR REPLACE INTO inv_meta (id, updated_at, manifest, directory) VALUES (1, ?, '{}', ?)").run('2026-12-17T11:00:00Z',
    JSON.stringify({ yards: [['Y1']], counts: { yards: 1, vehicles: 100 }, scrapedAt: '2026-12-17T10:40:00Z' }));
  const kv = new Map();
  const env = { DB: d1(db), ENTITLEMENTS: {
    get: async (k, type) => { const x = kv.get(k) ?? null; return type === 'json' && x != null ? JSON.parse(x) : x; },
    put: async (k, v) => { kv.set(k, v); }, delete: async (k) => { kv.delete(k); },
    list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.endsWith('/yard_health.json')) return new Response(JSON.stringify({ scrapedAt: '2026-12-17T10:40:00Z', yards: {} }));
    if (u.endsWith('/inventory_meta.json')) return new Response(JSON.stringify({ vehicles: 100 }));
    return new Response('not found', { status: 404 });
  };
  const quiet = console.log; console.log = () => {};
  let rep;
  try { rep = await buildDailyReport(env, { now: Date.parse('2026-12-17T13:07:00Z') }); } finally { console.log = quiet; globalThis.fetch = realFetch; }
  const t = rep.email.text, h = rep.email.html;
  // 7 d = 25+4+2 + 30*5 + 15 = 196 → 28 a day.
  const LINE = 'People active: yesterday 31 (web 25 / iPhone 4 / Android 2), last 7 days avg 28 a day';
  check('report text: the line, sources summed, Dec 9 left out of the 7 days', t.includes(`  ${LINE}\n`), (t.match(/People active:[^\n]*/) || [''])[0]);
  const L = t.split('\n');
  const iLine = L.findIndex((l) => l.startsWith('  People active:')), iFunnel = L.findIndex((l) => l.startsWith('  Funnel by platform'));
  const iFirst = L.findIndex((l) => l.startsWith('    First visits'));
  check('report text: directly above the funnel table and its First visits row', iLine > 0 && iFunnel === iLine + 1 && iFirst > iFunnel, JSON.stringify([iLine, iFunnel, iFirst]));
  check('report html: the line in the Funnel section, before the First visits row',
    h.includes(LINE) && h.indexOf(LINE) < h.indexOf('First visits</span>') && h.indexOf(LINE) > h.indexOf('Funnel'));
  check('report: the raw counter name is never a funnel row', !/\n    active\s/.test(t) && !h.includes('>active<'));
}

/* ---------- scorecard ---------- */
{
  const today = '2026-12-17';   // this week = Dec 10–16
  const rows = rowsFixture.map(([day, platform, n, source]) => ({ day, event: 'active', source, campaign: '', medium: '', platform, n }));
  const presence = [...new Set(rows.map((r) => `${r.day}|${r.platform}`))].map((k) => { const [day, platform] = k.split('|'); return { day, platform }; });
  const card = computeScorecard({ today, rows, presence, v2: { web: '2026-11-12', ios: '2026-11-20', android: '2026-11-20' } });
  check('scorecard: 196 this week over 7 days = 28.0 a day', card.active.current === 196 && card.active.days === 7 && card.active.perDay === 28, JSON.stringify(card.active));
  const items = scorecardItems(card);
  const line = items.items[0].lines.find((l) => l.startsWith('people active'));
  check('scorecard: one line under "New visitors a day", by platform',
    line === 'people active (devices that opened YardScout, once a day each): 28.0 a day (Web 25.0 · iPhone app 2.7 · Android app 0.3)', line);
  // Counting began inside the week.
  const late = rows.filter((r) => r.day >= '2026-12-14');
  const lp = presence.filter((r) => r.day >= '2026-12-14');
  const c2 = computeScorecard({ today, rows: late, presence: lp, v2: { web: '2026-11-12' } });
  check('scorecard: counting began Dec 14 = averaged over 3 of 7 days, with the start day',
    activeLine(c2.active, c2.window) === 'people active (devices that opened YardScout, once a day each): 30.3 a day (Web 28.3 · iPhone app 1.3 · Android app 0.7) over 3 of 7 days (counting started Dec 14)',
    activeLine(c2.active, c2.window));
  const c3 = computeScorecard({ today, rows: [], presence: [{ day: '2026-12-15', platform: 'web' }], v2: { web: '2026-11-12' } });
  check('scorecard: nothing counted yet says so', activeLine(c3.active, c3.window).endsWith(': nothing counted yet'), activeLine(c3.active, c3.window));
}

console.log(`\n${failures ? failures + ' FAILURES' : 'ALL PASS'}`);
process.exit(failures ? 1 : 0);
