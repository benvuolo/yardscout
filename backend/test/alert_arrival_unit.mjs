/* Unit test: alert arrival (2026-12-01, the Orem 4Runner).
 *  docs/app.js
 *   - invLoadCovers / invMergeLoadOpts: an alert's load (past the caches,
 *     shown now) never rides on a plain revalidation already in flight; asks
 *     that wait are merged (the later scan wins)
 *   - invBustQuery: unique per request, names the alert's scan
 *   - alertInfoFrom: native data (APNs: cars as an array; FCM: JSON text),
 *     the web push payload, old payloads with only a url, junk
 *   - alertInfoFromHash: #alert=<id>&scan=..&ac=.. (docs/sw.js new window)
 *   - alertScanNewer, alertArrivalNote: what the Alerts block says
 *  backend/src/alerts.js
 *   - alertCars / alertScan: what a push carries; the app reads it back the
 *     same (round trip through FCM's JSON text)
 * Run: node backend/test/alert_arrival_unit.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import { alertCars, alertScan, ALERT_CARS_MAX } from '../src/alerts.js';

const src = fs.readFileSync(new URL('../../docs/app.js', import.meta.url), 'utf8');
const lines = src.split('\n');
const fn = (name) => {
  const i = lines.findIndex(l => l.startsWith(`function ${name}(`));
  const j = lines.findIndex((l, k) => k > i && l === '}');
  if (i < 0 || j < 0) throw new Error('missing function ' + name);
  return lines.slice(i, j + 1).join('\n');
};
const one = (re) => { const l = lines.find(x => re.test(x)); if (!l) throw new Error('missing ' + re); return l; };
const ctx = vm.createContext({ Date, Math, Number, String, Array, JSON, isFinite, RegExp, decodeURIComponent, encodeURIComponent });
vm.runInContext(`
${fn('safeDecode')}
${one(/^const ALERT_CARS_MAX = /)}
${fn('invLoadCovers')}
${fn('invMergeLoadOpts')}
${fn('invBustQuery')}
${fn('alertCleanCars')}
${fn('alertCleanScan')}
${fn('alertInfoFrom')}
${fn('alertInfoFromHash')}
${fn('alertScanNewer')}
${fn('alertArrivalNote')}
globalThis.__t = { invLoadCovers, invMergeLoadOpts, invBustQuery, alertCleanCars, alertInfoFrom, alertInfoFromHash, alertScanNewer, alertArrivalNote, ALERT_CARS_MAX };
`, ctx);
const T = ctx.__t;
let failures = 0, passes = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ` — got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
  if (ok) passes++; else failures++;
};

/* ---- the load guard ---- */
const RESUME = { quiet: true }, BOOT = {}, ALERT = { fresh: true, quiet: false, scan: '2026-12-01T14:35:00Z' };
eq('a resume revalidation does not cover an alert tap (the Orem 4Runner)', T.invLoadCovers(RESUME, ALERT), false);
eq('the boot load does not cover an alert tap', T.invLoadCovers(BOOT, ALERT), false);
eq('an alert load covers a resume', T.invLoadCovers(ALERT, RESUME), true);
eq('an alert load covers another alert', T.invLoadCovers(ALERT, { fresh: true, quiet: false, scan: '2026-12-01T18:35:00Z' }), true);
eq('a quiet fresh load does not cover a shown-now ask', T.invLoadCovers({ fresh: true, quiet: true }, ALERT), false);
eq('a quiet fresh load covers a quiet fresh ask', T.invLoadCovers({ fresh: true, quiet: true }, { fresh: true, quiet: true }), true);
eq('nothing in flight info: a plain ask is covered', T.invLoadCovers(null, {}), true);
eq('merged: past the caches, shown now, the later scan',
  T.invMergeLoadOpts({ fresh: true, quiet: true, scan: '2026-12-01T18:35:00Z' }, { quiet: false, scan: '2026-12-01T14:35:00Z' }),
  { fresh: true, quiet: false, scan: '2026-12-01T18:35:00Z' });
eq('merged: one scan only', T.invMergeLoadOpts({ quiet: true }, { fresh: true, scan: '2026-12-01T14:35:00Z' }), { fresh: true, quiet: true, scan: '2026-12-01T14:35:00Z' });
eq('merged: no scan, no quiet', T.invMergeLoadOpts({}, {}), { fresh: false, quiet: null, scan: null });
eq('bust query names the scan and is unique', T.invBustQuery('2026-12-01T14:35:00Z', 1764600000000), '?scan=2026-12-01T14%3A35%3A00Z&t=1764600000000');
eq('bust query without a scan', T.invBustQuery(null, 5), '?t=5');
eq('bust query: two calls differ', T.invBustQuery('x') !== T.invBustQuery('x', 1), true);

/* ---- what the push carries, read back ---- */
const ARR = { id: 'utpap-orem-K032214', year: 1997, make: 'Toyota', model: '4Runner', row: '404', dateAdded: '2026-11-30',
  location: 'Utah Pic-A-Part - Orem', city: 'Orem', state: 'UT', lat: 40.29, lng: -111.73, vpic: ['SR5', 'usable', '', '4WD'] };
const CAR = { id: 'utpap-orem-K032214', year: 1997, make: 'Toyota', model: '4Runner', yard: 'Utah Pic-A-Part - Orem', row: '404', setOut: '2026-11-30' };
eq('backend alertCars: the car as the app shows it, nothing else (no coordinates, no decode)', alertCars([ARR]), [CAR]);
eq('backend alertCars: at most ' + ALERT_CARS_MAX + ', the url car first', alertCars([ARR, { ...ARR, id: 2 }, { ...ARR, id: 3 }, { ...ARR, id: 4 }]).map(c => c.id), ['utpap-orem-K032214', '2', '3']);
eq('backend alertCars: missing fields are null, a bad date is dropped', alertCars([{ id: 7, make: 'Ford', dateAdded: '11/30/2026' }]),
  [{ id: '7', year: null, make: 'Ford', model: null, yard: null, row: null, setOut: null }]);
eq('backend alertCars: junk', alertCars('x'), []);
eq('backend alertScan: the commit stamp', alertScan('2026-12-01T14:35:00Z'), '2026-12-01T14:35:00Z');
eq('backend alertScan: junk is left out', [alertScan(''), alertScan('yesterday'), alertScan(null)], [null, null, null]);
eq('app and backend agree on the size cap', T.ALERT_CARS_MAX, ALERT_CARS_MAX);

const url = '/#alert=' + encodeURIComponent(CAR.id);
eq('iOS (APNs): cars as an array', T.alertInfoFrom({ url, scan: '2026-12-01T14:35:00Z', cars: alertCars([ARR]), aps: {} }),
  { id: CAR.id, scan: '2026-12-01T14:35:00Z', cars: [CAR] });
eq('Android (FCM): cars as JSON text', T.alertInfoFrom({ url, scan: '2026-12-01T14:35:00Z', cars: JSON.stringify(alertCars([ARR])) }),
  { id: CAR.id, scan: '2026-12-01T14:35:00Z', cars: [CAR] });
eq('an old payload (url only)', T.alertInfoFrom({ url }), { id: CAR.id, scan: null, cars: [] });
eq('a sale-day push (no car)', T.alertInfoFrom({ url: '/' }), { id: null, scan: null, cars: [] });
eq('junk: bad JSON, bad scan, no data', [T.alertInfoFrom({ url, cars: '[{', scan: 'soon' }), T.alertInfoFrom(null)],
  [{ id: CAR.id, scan: null, cars: [] }, { id: null, scan: null, cars: [] }]);
eq('cars are cleaned: no id dropped, long text cut, odd year dropped',
  T.alertCleanCars([{ make: 'x' }, { id: 5, year: 3000, model: 'M'.repeat(90), setOut: '2026-1-1' }]),
  [{ id: '5', year: null, make: null, model: 'M'.repeat(60), yard: null, row: null, setOut: null }]);
eq('at most three cars read', T.alertCleanCars([1, 2, 3, 4].map(i => ({ id: i }))).length, 3);

const hash = '#alert=' + encodeURIComponent(CAR.id) + '&scan=' + encodeURIComponent('2026-12-01T14:35:00Z') + '&ac=' + encodeURIComponent(JSON.stringify([CAR]));
eq('web new window: #alert= with scan and cars', T.alertInfoFromHash(hash), { id: CAR.id, scan: '2026-12-01T14:35:00Z', cars: [CAR] });
eq('web: an old #alert= link', T.alertInfoFromHash('#alert=777'), { id: '777', scan: null, cars: [] });
eq('web: not an alert', [T.alertInfoFromHash('#car=777'), T.alertInfoFromHash('#tab=alerts'), T.alertInfoFromHash('')].map(x => x.id), [null, null, null]);

/* ---- newer, and what the block says ---- */
eq('the push scan is newer than the 09:37 data', T.alertScanNewer('2026-12-01T14:35:00Z', '2026-12-01T09:37:08Z'), true);
eq('the same scan is not newer', T.alertScanNewer('2026-12-01T14:35:00Z', '2026-12-01T14:35:00Z'), false);
eq('an older scan is not newer', T.alertScanNewer('2026-12-01T09:37:08Z', '2026-12-01T14:35:00Z'), false);
eq('no data yet: newer', T.alertScanNewer('2026-12-01T14:35:00Z', null), true);
eq('no scan named: never newer', T.alertScanNewer(null, '2026-12-01T09:37:08Z'), false);
const S = '2026-12-01T14:35:00Z', OLD = '2026-12-01T09:37:08Z';
eq('note: the car is in the list', T.alertArrivalNote({ missing: 0, loading: true, scan: S, loaded: OLD }), 'ok');
eq('note: loading', T.alertArrivalNote({ missing: 1, loading: true, scan: S, loaded: OLD }), 'loading');
eq('note: the scan has not reached the app', T.alertArrivalNote({ missing: 1, scan: S, loaded: OLD, complete: true }), 'behind');
eq('note: the scan is in, its region not yet', T.alertArrivalNote({ missing: 1, scan: S, loaded: S, complete: false }), 'partial');
eq('note: the whole scan is in, the car is not', T.alertArrivalNote({ missing: 1, scan: S, loaded: S, complete: true }), 'gone');
eq('note: an old push (no scan), everything loaded, car gone', T.alertArrivalNote({ missing: 1, scan: null, loaded: S, complete: true }), 'gone');

eq('a scan from the future (hand-made link) is dropped', T.alertInfoFromHash('#alert=x&scan=' + encodeURIComponent('2099-01-01T00:00:00Z')).scan, null);
eq('a scan a few minutes ahead (phone clock) is kept', !!T.alertInfoFromHash('#alert=x&scan=' + encodeURIComponent(new Date(Date.now() + 600000).toISOString())).scan, true);

console.log(failures ? `${failures} FAILURE(S), ${passes} passed` : `ALL PASS (${passes})`);
process.exit(failures ? 1 : 0);
