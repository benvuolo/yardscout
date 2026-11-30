/* Unit: the daily ops email's store-link line (backend/src/ops_monitor.js
 * storeTapsLine): taps by store, then by place, each place by its name. The
 * Cars app card (2026-11-30, docs/app.js GET THE APP AFTER THE FIRST CARS)
 * sends store-click/<store>-cars and is named "Cars app card"; a place the
 * email does not know is printed as sent; no taps, no line.
 * Run: node backend/test/ops_store_taps_unit.mjs */
import { storeTapsLine } from '../src/ops_monitor.js';

let pass = 0, fail = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + d}`); ok ? pass++ : fail++; };

const u = { storeTaps: { total: 6,
  byStore: [{ store: 'appstore', n: 4 }, { store: 'play', n: 2 }],
  byPlace: [{ place: 'cars', n: 3 }, { place: 'banner', n: 1 }, { place: 'footer', n: 1 }, { place: 'header', n: 1 }] } };
const line = storeTapsLine(u);
check('the Cars app card is named in the "from:" list',
  line === 'Store link taps (7 d, web): App Store 4, Google Play 2 · from: Cars app card 3, app banner 1, footer badges 1, header badges 1', line);
check('the places named before it keep their names', /app banner 1/.test(line) && /footer badges 1/.test(line) && /header badges 1/.test(line), line);
const other = storeTapsLine({ storeTaps: { total: 1, byStore: [{ store: 'play', n: 1 }], byPlace: [{ place: 'somewhere-new', n: 1 }] } });
check('a place the email does not know is printed as sent', other === 'Store link taps (7 d, web): Google Play 1 · from: somewhere-new 1', other);
check('no taps: no line', storeTapsLine({ storeTaps: { total: 0, byStore: [], byPlace: [] } }) === '' && storeTapsLine({}) === '');
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
