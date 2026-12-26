/* Unit: the daily email's Cloudflare line and its two issues (ops_monitor.js
 * cfUsageReport): requests cut off for too much computing time, and a day
 * close to the free plan's request limit.
 * Run: node backend/test/cf_usage_unit.mjs */
import { cfUsageReport as f } from '../src/ops_monitor.js';

let failures = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && extra ? ' — ' + extra : ''}`); if (!cond) failures++; };
const NOW = Date.parse('2026-12-26T17:15:00Z');
const at = '2026-12-26T17:10:06Z';

let r = f({ at, hours: 24, requests: 30089, cutOff: { 'yardscout-site': 51 } }, NOW);
check('12-26 as measured: an issue that says who and what it means', r.issues.length === 1 && r.issues[0].id === 'cf-cut-off'
  && r.issues[0].title === 'Cloudflare cut off 51 requests in 24 h for too much computing time (website 51): the visitor gets an error page', JSON.stringify(r));
check('…and the line', r.line === 'Cloudflare (24 h to 12-26 17:10 UTC): 30,089 requests, 100,000 a day are free · cut off for too much computing time: 51 (website 51)', r.line);
r = f({ at, hours: 24, requests: 14634, cutOff: {} }, NOW);
check('none cut off: no issue, the line says 0', !r.issues.length && /computing time: 0$/.test(r.line), JSON.stringify(r));
r = f({ at, hours: 24, requests: 14634, cutOff: { 'yardscout-site': 6, 'yardscout-api': 3 } }, NOW);
check('9 in all: listed, not an issue', !r.issues.length && /: 9 \(website 6, API 3\)$/.test(r.line), JSON.stringify(r));
r = f({ at, hours: 24, requests: 14634, cutOff: { 'yardscout-site': 6, 'yardscout-api': 4 } }, NOW);
check('10 in all: an issue', r.issues.length === 1, JSON.stringify(r));
r = f({ at, hours: 24, requests: 82000, cutOff: {} }, NOW);
check('80% of the free requests: an issue', r.issues.length === 1 && r.issues[0].id === 'cf-requests' && /82,000 requests in 24 h, close to the free 100,000/.test(r.issues[0].title), JSON.stringify(r));
r = f({ at: '2026-12-24T12:50:00Z', hours: 24, requests: 90000, cutOff: { 'yardscout-site': 400 } }, NOW);
check('an old count: said, never an issue', !r.issues.length && /52 h old, the cf-usage workflow may be failing/.test(r.line), JSON.stringify(r));
for (const [name, u] of [['no record', null], ['no date', { requests: 5 }], ['no count', { at, cutOff: {} }]]) {
  r = f(u, NOW);
  check(`${name}: "not counted yet"`, !r.issues.length && r.line === 'Cloudflare: not counted yet (cf-usage workflow)', JSON.stringify(r));
}
console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASS');
process.exit(failures ? 1 : 0);
