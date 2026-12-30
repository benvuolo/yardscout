/* Unit: a chain unchanged only across a weekend, a holiday or overnight is
 * "quiet" (no full 14:00-22:00 UTC block of a day the yards work inside the
 * window), not an issue. The holidays are the scan's (yard_freshness.py).
 * Run: node backend/test/ops_quiet_unit.mjs */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fullBusinessDaysBetween as f, isYardHoliday, yardFlags } from '../src/ops_monitor.js';

let failures = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && extra ? ' — ' + extra : ''}`); if (!cond) failures++; };
const t = (s) => Date.parse(s);
// 2026-11-06 is a Friday, 11-07 Sat, 11-08 Sun, 11-09 Mon, 11-10 Tue.
const cases = [
  ['Sat evening -> Mon 10:06 (the 2026-11-09 email): quiet', '2026-11-07T18:48Z', '2026-11-09T10:06Z', 0],
  ['Fri evening -> Mon morning: quiet', '2026-11-06T18:48Z', '2026-11-09T10:06Z', 0],
  ['Sun -> Mon 13:00 (business day under way, not finished): quiet', '2026-11-08T10:32Z', '2026-11-09T13:00Z', 0],
  ['Sat -> Mon 22:30 (Monday passed with no change): 1', '2026-11-07T18:48Z', '2026-11-09T22:30Z', 1],
  ['Sat -> Tue 10:00: 1 (Monday)', '2026-11-07T18:48Z', '2026-11-10T10:00Z', 1],
  ['Fri 06:00 -> Mon 10:00: 1 (all of Friday)', '2026-11-06T06:00Z', '2026-11-09T10:00Z', 1],
  ['Thu 17:00 -> Fri 12:00 overnight: quiet', '2026-11-05T17:00Z', '2026-11-06T12:00Z', 0],
  ['Thu 17:00 -> Fri 23:00: 1 (Friday)', '2026-11-05T17:00Z', '2026-11-06T23:00Z', 1],
  ['Mon 09:00 -> Wed 23:00: 3', '2026-11-09T09:00Z', '2026-11-11T23:00Z', 3],
  ['reversed window: 0', '2026-11-10T00:00Z', '2026-11-09T00:00Z', 0],
];
// The email of 2026-12-26 (scan of 11:22 UTC): ten chains "frozen", all of them
// closed for Christmas. 12-24 is a Thursday, 12-25 a Friday.
for (const [chain, since] of [['Pick Your Part', '2026-12-25T02:01Z'], ['Pick-n-Pull', '2026-12-25T09:10Z'], ['Pull-A-Part', '2026-12-24T05:17Z'],
  ['Foss', '2026-12-24T21:27Z'], ['UAPI', '2026-12-25T12:03Z'], ['BYOT', '2026-12-23T20:52Z'], ['Jalopy Jungle', '2026-12-25T12:03Z'],
  ['U-Pull-It Auto Parts', '2026-12-25T09:10Z'], ['Wrench-A-Part', '2026-12-24T19:56Z'], ['iPull-uPull', '2026-12-25T02:01Z']]) {
  cases.push([`Christmas 2026, ${chain}: quiet`, since, '2026-12-26T11:22Z', 0]);
}
cases.push(
  ['Christmas over, all of Monday 12-28 without a change: 1', '2026-12-25T02:01Z', '2026-12-28T22:30Z', 1],
  ['Thanksgiving, Wed night -> Mon morning: quiet', '2026-11-25T23:00Z', '2026-11-30T13:00Z', 0],
  ['Thanksgiving week, Wed night -> Mon night: 1', '2026-11-25T23:00Z', '2026-11-30T23:00Z', 1],
  ['New Year, Wed night -> Sat: quiet', '2026-12-30T23:00Z', '2027-01-02T13:00Z', 0],
  ['the week before Christmas counts as ever: Mon 09:00 -> Wed 23:00: 3', '2026-12-21T09:00Z', '2026-12-23T23:00Z', 3],
);
for (const [name, a, b, want] of cases) { const got = f(t(a), t(b)); check(name, got === want, `got ${got}, want ${want}`); }
// Through the function the email uses: a chain closed for Christmas is quiet;
// the same standstill after a working Monday is an issue, for a chain under
// ten yards only after the Tuesday as well.
const chain = (scrapedAt, yards = 10) => yardFlags({ scrapedAt, yards: Object.fromEntries([...'ABCDEFGHIJ'].slice(0, yards).map((c) => [`Closed Yards - ${c}`,
  { count: 100, lastChangedAt: '2026-12-24T05:17:00Z', listChangedAt: '2026-12-24T05:17:00Z', unchangedScans: 12 }])) });
const xmas = chain('2026-12-26T11:22:31Z'), after = chain('2026-12-28T22:30:00Z');
check('the email, 12-26: the chain is listed as quiet, no early warning either',
  xmas.chainFrozen.length === 1 && xmas.chainFrozen[0].quiet === true && xmas.frozenSoon.length === 0, JSON.stringify(xmas));
check('the email, after Monday 12-28 without a change: an issue', after.chainFrozen.length === 1 && after.chainFrozen[0].quiet === false, JSON.stringify(after.chainFrozen));
for (const [yards, scrapedAt, quiet, what] of [
  [5, '2026-12-28T22:30:00Z', true, 'five yards after that Monday: a slow day'],
  [5, '2026-12-29T21:59:00Z', true, 'five yards, the Tuesday not over yet'],
  [5, '2026-12-29T22:30:00Z', false, 'five yards after the Tuesday as well: an issue'],
  [9, '2026-12-28T22:30:00Z', true, 'nine yards count as a small chain'],
]) {
  const c = chain(scrapedAt, yards).chainFrozen;
  check(`the email, ${what}`, c.length === 1 && c[0].total === yards && c[0].quiet === quiet, JSON.stringify(c));
}
// Both sides hold the same days, 2026 to 2040.
const scraper = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'scraper');
const theirs = execFileSync('python3', ['-c', `import sys; sys.path.insert(0, sys.argv[1])
from datetime import date, timedelta
import yard_freshness as y
d = date(2026, 1, 1)
while d.year < 2041:
    if y.is_yard_holiday(d): print(d.isoformat())
    d += timedelta(days=1)`, scraper], { encoding: 'utf8' }).trim().split('\n');
const ours = [];
for (const d = new Date('2026-01-01T00:00:00Z'); d.getUTCFullYear() < 2041; d.setUTCDate(d.getUTCDate() + 1)) if (isYardHoliday(d)) ours.push(d.toISOString().slice(0, 10));
check('the scan and the email know the same holidays (2026 to 2040)', ours.join() === theirs.join() && ours.length === 90, `${ours.length} here, ${theirs.length} there`);
console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASS');
process.exit(failures ? 1 : 0);
