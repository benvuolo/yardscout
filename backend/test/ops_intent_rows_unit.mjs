/* Unit + integration: three sets of rows in the daily ops email (hub, 2026-12-14).
 *
 *   None near   the watch offered where the visitor named a car with none
 *               near (docs/app.js THE ALERT AT THE MOMENT OF INTENT, growth
 *               2026-12-13): intent-ask/<place>-shown and -used, every place
 *               summed into "None near: offered" / "None near: tapped" per
 *               platform, and a note with the 7 days per place.
 *   New Pro     the one step offered right after Pro starts and the tap on
 *               it (pro-setup/<step>-shown and -used, 2026-12-24).
 *   Rating      the in-app rating prompt by reason (review-prompt/alert-car,
 *               review-prompt/third-day): one row each under "Rating
 *               prompts", a dash on the web (no rating sheet there).
 *
 * Pure functions on fixtures, then the whole daily report on SQLite with
 * every migration (text and HTML parts).
 *
 * Run: node backend/test/ops_intent_rows_unit.mjs */
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { funnelCell, funnelNotes, intentNote, INTENT_PLACES, buildDailyReport } from '../src/ops_monitor.js';
import { INTENT_PLACES as SC_PLACES } from '../src/scorecard.js';

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`);
  if (!ok) failures++;
};
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const NOTE_HEAD = 'None near: a visit named a car with none near (in the search box, a link, an empty list or a part search) and was offered a watch for it;'
  + ' "tapped" is a tap on that offer. Once a visit per place, on the website from Dec 14 and in the apps from the release after 1.13.7'
  + ' (until then the app columns read 0). 7 d by place, offered/tapped: ';

/* ---------- pure ---------- */
{
  const u = { intentBy: { 'search-none': { shown: 12, used: 2 }, 'parts-none': { shown: 4, used: 1 } }, funnel: {}, funnelV2: {}, funnelV4: {}, window: {} };
  const n = intentNote(u);
  check('note: what the rows count, then every place 7 d (a 0/0 place too)', n === NOTE_HEAD + 'search box 12/2 · link 0/0 · empty list 0/0 · part search 4/1.', n);
  check('note: it is one of the funnel notes (text and HTML email both print those)', funnelNotes(u).includes(n));
  check('note: nothing counted reads 0/0 for every place', intentNote({}) === NOTE_HEAD + 'search box 0/0 · link 0/0 · empty list 0/0 · part search 0/0.', intentNote({}));
  check('places: the same four, in the same order, as the weekly scorecard', eq(INTENT_PLACES.map(([k]) => k), SC_PLACES), JSON.stringify(INTENT_PLACES));
  const f = { funnel: { 'review-prompt/alert-car': { yesterday: 1, week: 3, by: { ios: { yesterday: 1, week: 2 }, android: { yesterday: 0, week: 1 } } } } };
  check('rating reasons: a dash on the web', funnelCell(f, 'review-prompt/alert-car', 'web') === null && funnelCell(f, 'review-prompt/third-day', 'web') === null);
  check('rating reasons: the apps as reported, 0 when none', eq(funnelCell(f, 'review-prompt/alert-car', 'ios'), { yesterday: 1, week: 2 })
    && eq(funnelCell(f, 'review-prompt/third-day', 'android'), { yesterday: 0, week: 0 }));
  check('None near: no dash on any platform (all three can count it)', ['web', 'ios', 'android'].every((p) => eq(funnelCell({ funnel: {} }, 'intent:shown', p), { yesterday: 0, week: 0 })));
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
    ['2026-12-13', 'intent-ask/search-none-shown', 'web', 5, ''], ['2026-12-13', 'intent-ask/search-none-shown', 'web', 2, 'reddit'],
    ['2026-12-10', 'intent-ask/search-none-shown', 'web', 3, ''], ['2026-12-13', 'intent-ask/search-none-used', 'web', 1, ''],
    ['2026-12-11', 'intent-ask/parts-none-shown', 'web', 4, ''], ['2026-12-12', 'intent-ask/parts-none-used', 'web', 1, ''],
    ['2026-12-13', 'intent-ask/strip-empty-shown', 'ios', 2, ''], ['2026-12-13', 'intent-ask/strip-empty-used', 'ios', 1, ''],
    ['2026-12-06', 'intent-ask/link-none-shown', 'web', 40, ''],   // before the 7 days: not counted
    ['2026-12-13', 'review-prompt/alert-car', 'ios', 1, ''], ['2026-12-12', 'review-prompt/third-day', 'ios', 2, ''],
    ['2026-12-11', 'review-prompt/third-day', 'android', 3, ''],
    ['2026-12-13', 'first-visit', 'web', 12, ''],
    // Right after Pro starts (2026-12-24): every step in one row each.
    ['2026-12-13', 'pro-setup/watch-shown', 'ios', 1, ''], ['2026-12-12', 'pro-setup/alerts-shown', 'ios', 2, ''], ['2026-12-12', 'pro-setup/pick-shown', 'web', 1, ''],
    ['2026-12-13', 'pro-setup/watch-used', 'ios', 1, ''], ['2026-12-13', 'pro-setup/on', 'ios', 1, ''], ['2026-12-12', 'pro-setup/refused', 'ios', 1, ''],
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
  const L = t.split('\n');
  const cells = (label) => { const row = L.find((l) => l.startsWith(`    ${label.padEnd(22)}`)) || ''; return row ? row.slice(4 + 22).trim().split(/\s+/) : null; };
  check('text: None near offered = web 7 / 14 (sources and places summed), iOS 2 / 2, Android 0 / 0',
    eq(cells('None near: offered'), ['7', '14', '2', '2', '0', '0']), JSON.stringify(cells('None near: offered')));
  check('text: None near tapped = web 1 / 2, iOS 1 / 1, Android 0 / 0', eq(cells('None near: tapped'), ['1', '2', '1', '1', '0', '0']), JSON.stringify(cells('None near: tapped')));
  const iPart = L.findIndex((l) => l.startsWith('    Part searches')), iOff = L.findIndex((l) => l.startsWith('    None near: offered')), iWatch = L.findIndex((l) => l.startsWith('    Watches created'));
  check('text: the two rows sit between Part searches and Watches created', iPart > 0 && iOff === iPart + 1 && iWatch === iOff + 2, JSON.stringify([iPart, iOff, iWatch]));
  check('text: New Pro step offered = web 0 / 1, iOS 1 / 3, Android 0 / 0', eq(cells('New Pro: step offered'), ['0', '1', '1', '3', '0', '0']), JSON.stringify(cells('New Pro: step offered')));
  check('text: New Pro step taken = iOS 1 / 1 only (what the alerts came to is not a tap)', eq(cells('New Pro: step taken'), ['0', '0', '1', '1', '0', '0']), JSON.stringify(cells('New Pro: step taken')));
  check('text: Rating prompts = web dash, iOS 1 / 3, Android 0 / 3', eq(cells('Rating prompts'), ['–', '–', '1', '3', '0', '3']), JSON.stringify(cells('Rating prompts')));
  check('text: Rating after an alert = web dash, iOS 1 / 1, Android 0 / 0', eq(cells('Rating: after an alert'), ['–', '–', '1', '1', '0', '0']), JSON.stringify(cells('Rating: after an alert')));
  check('text: Rating on a 3rd day = web dash, iOS 0 / 2, Android 0 / 3', eq(cells('Rating: 3rd day of use'), ['–', '–', '0', '2', '0', '3']), JSON.stringify(cells('Rating: 3rd day of use')));
  check('text: the note with each place 7 d (search box 5+2+3, the Dec 6 link rows left out)',
    t.includes(`Note: ${NOTE_HEAD}search box 10/1 · link 0/0 · empty list 2/1 · part search 4/1.`), (t.match(/Note: None near[^\n]*/) || [''])[0]);
  const trOf = (label) => { const i = h.indexOf(`${label}</span>`); return i < 0 ? '' : h.slice(i, h.indexOf('</tr>', i)); };
  check('html: None near offered row, 7 / 14 · 2 / 2 · 0 / 0', (() => { const tr = trOf('None near: offered'); return tr.includes('7 / 14') && tr.includes('2 / 2') && tr.includes('0 / 0') && !tr.includes('>–<'); })(), trOf('None near: offered'));
  check('html: the rating reason rows, a dash on the web only', (() => { const a = trOf('Rating: after an alert'), b = trOf('Rating: 3rd day of use');
    return (a.match(/>–</g) || []).length === 1 && a.includes('1 / 1') && (b.match(/>–</g) || []).length === 1 && b.includes('0 / 2') && b.includes('0 / 3'); })(),
  trOf('Rating: 3rd day of use'));
  check('html: the note is in the Funnel section', h.includes('None near: a visit named a car with none near') && h.indexOf('None near: a visit named') > h.indexOf('None near: offered</span>'));
  check('no raw counter name in the email', !/intent-ask\/|intent:shown|intent:used/.test(t) && !/intent-ask\/|intent:shown|intent:used/.test(h)
    && !/review-prompt\//.test(t) && !/review-prompt\//.test(h));
}

console.log(`\n${failures ? failures + ' FAILURES' : 'ALL PASS'}`);
process.exit(failures ? 1 : 0);
