/* Unit test: a stored new car learns what later scans know about it
 * (src/alerts.js storeArrivals, 2026-12-28). A car can reach the alert server
 * before its VIN is decoded or before its engine is known; the next scans send
 * it again with more. The stored car is what a new watch is compared with
 * ("already on the lot, don't alert") and what the Monday email reads, so it
 * has to know as much as the car in the scan. Its first sighting stays.
 * Real SQL on Node's SQLite with every migration.
 * Run: node backend/test/arrivals_details_unit.mjs */
import { sqliteD1 } from './sqlite_d1.mjs';
import { storeArrivals, loadArrivals, watchMatches } from '../src/alerts.js';

let fails = 0;
const check = (name, ok, got) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' -- got ' + JSON.stringify(got)}`); if (!ok) fails++; };
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), got);

const DB = sqliteD1(), env = { DB };
const lot = { location: 'Tear-A-Part - Ogden', city: 'Ogden', state: 'UT', lat: 41.2, lng: -112 };
const car = (more = {}) => ({ id: 'a1', year: 1999, make: 'Toyota', model: 'Tacoma', row: '17', dateAdded: '2026-12-28', ...lot, ...more });
const stored = async (id = 'a1') => (await loadArrivals(env)).find((v) => v.id === id);
const watch = (more) => ({ make: 'Toyota', model: 'Tacoma', year_min: null, year_max: null, lat: null, lng: null, radius_mi: null, drive_filter: null, trim_filter: null, engine_filter: null, ...more });
const four = ['SR5', 'usable', '', '4WD'];

await storeArrivals(env, [car()]);
await DB.prepare("UPDATE arrivals SET seen_at = '2026-12-27T10:00:00.000Z'").run();
same('first scan: nothing known about it yet', [(await stored()).vpic, (await stored()).engine], [null, '']);
check('...a watch for a 2.7 cannot tell that it is already on the lot', !watchMatches(watch({ engine_filter: '2.7' }), await stored()));

await storeArrivals(env, [car({ vpic: four, body: 'pickup' })]);
same('the VIN is decoded later: trim, drive and body are stored', [(await stored()).vpic.slice(0, 4), (await stored()).body], [four, 'pickup']);
check('...a watch for 4WD finds it', watchMatches(watch({ drive_filter: '4WD' }), await stored()));

await storeArrivals(env, [car({ vpic: four, body: 'pickup', engine: '2.7:4' })]);
const v = await stored();
same('the engine is known later: stored too', [v.vpic.slice(0, 4), v.body, v.engine], [four, 'pickup', '2.7:4']);
check('...a watch for a 2.7 finds it, so making that watch does not ring for a car that was already there', watchMatches(watch({ engine_filter: '2.7' }), v));
check('...and one for a 3.4 does not', !watchMatches(watch({ engine_filter: '3.4' }), v));
same('its first sighting and its row stay as they were', [v.seenAt, v.row, v.dateAdded], ['2026-12-27T10:00:00.000Z', '17', '2026-12-28']);

for (const [what, less] of [['nothing', {}], ['no engine', { vpic: four, body: 'pickup' }], ['only the engine', { engine: '2.7:4' }]]) {
  await storeArrivals(env, [car(less)]);
  const w = await stored();
  same(`a later scan that knows ${what} takes nothing away`, [w.vpic.slice(0, 4), w.body, w.engine], [four, 'pickup', '2.7:4']);
}
await storeArrivals(env, [car({ vpic: four, body: 'pickup', engine: '3.4:6' })]);
same('a corrected engine replaces the old one', (await stored()).engine, '3.4:6');

{ // D1 bills written rows: a scan that says the same again writes none.
  let written = 0;
  const counting = { DB: { ...DB, batch: async (list) => { const r = await DB.batch(list); written += r.reduce((n, x) => n + x.meta.changes, 0); return r; } } };
  const many = Array.from({ length: 200 }, (_, i) => car({ id: 'm' + i, vpic: four, body: 'pickup', ...(i % 2 ? { engine: '2.7:4' } : {}) }));
  await storeArrivals(counting, many);
  same('200 new cars: 200 rows written', written, 200);
  written = 0; await storeArrivals(counting, many);
  same('the same 200 again: none', written, 0);
  written = 0; await storeArrivals(counting, many.map((c) => ({ ...c, engine: '2.7:4' })));
  same('the engine of the other 100 known: 100', written, 100);
}
console.log(fails ? `\n${fails} FAILURES` : '\nALL PASS');
process.exit(fails ? 1 : 0);
