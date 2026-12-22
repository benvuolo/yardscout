/* Unit: the daily ops email's per-yard frozen list names the yards the SITE
 * marks (yard_health.json listState, written by scraper/yard_freshness.py),
 * with the same "since" date; a separate early-warning list keeps the old
 * 3-weekday rule for yards the site does not mark yet; a file without list
 * fields keeps the old behaviour.
 * Run: node backend/test/ops_yard_list_unit.mjs */
import { yardFlags, carriedLong, chainsUnread, renamesSince, renameText, renameConditions, renameLine } from '../src/ops_monitor.js';

let failures = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && extra ? ' — ' + extra : ''}`); if (!cond) failures++; };

// Wed 2026-11-18 13:47 UTC, the data the freshness work measured on.
const NOW = '2026-11-18T13:47:46Z';
const H = { scrapedAt: NOW, yards: {
  // marked on the site (listState), dates from listChangedAt
  'Wrench-A-Part - Holland': { count: 1113, lastChangedAt: '2026-10-22T02:14:15Z', listChangedAt: '2026-10-22T02:14:15Z', listState: 'frozen', unchangedScans: 144 },
  'Youngstown U-Pull-It': { count: 1557, lastChangedAt: '2026-11-06T00:39:55Z', listChangedAt: '2026-11-06T00:39:55Z', listState: 'stale', unchangedScans: 71 },
  // id-only date earlier than the id|date one: the email follows the site
  "Army's Auto Wrecking - Lima": { count: 234, lastChangedAt: '2026-11-17T23:47:19Z', listChangedAt: '2026-11-10T06:39:38Z', listState: 'stale', unchangedScans: 2 },
  // 2 business days, 3 weekdays (today counted): early warning only
  'Pull-A-Part - Canton': { count: 1129, lastChangedAt: '2026-11-13T18:43:19Z', listChangedAt: '2026-11-13T18:43:19Z', unchangedScans: 23 },
  // fresh
  'Pick-n-Pull - Fremont': { count: 900, lastChangedAt: '2026-11-18T08:41:39Z', listChangedAt: '2026-11-18T08:41:39Z', unchangedScans: 1 },
  // carried and marked: on the site with "could not read", so listed, tagged
  'Carried Yard - Bartow': { count: 879, lastChangedAt: '2026-11-06T11:46:31Z', listChangedAt: '2026-11-06T11:46:31Z', listReadAt: '2026-11-17T23:47:19Z', listState: 'stale', carried: true, unchangedScans: 66 },
  // missing: not on the site, not listed as marked
  'Gone Yard - Toledo': { count: 300, lastChangedAt: '2026-10-21T00:00:00Z', listChangedAt: '2026-10-21T00:00:00Z', listState: 'frozen', missingScans: 40, missingReason: 'blocked' },
} };
const f = yardFlags(H);
const names = (l) => l.map((y) => y.name);
check('list mode on when the file has list fields', f.listMode === true);
check('marked list = the yards with listState (missing excluded), oldest first',
  JSON.stringify(names(f.frozen)) === JSON.stringify(['Wrench-A-Part - Holland', 'Youngstown U-Pull-It', 'Carried Yard - Bartow', "Army's Auto Wrecking - Lima"]), JSON.stringify(names(f.frozen)));
check('since = listChangedAt (the date the site prints)', f.frozen.find((y) => y.name.startsWith('Army')).lastChangedAt === '2026-11-10T06:39:38Z');
check('state and not-read tags carried', f.frozen[0].state === 'frozen' && f.frozen.find((y) => y.name.startsWith('Carried')).notRead === true);
check('carried yard still listed in its own line', JSON.stringify(names(f.carried)) === JSON.stringify(['Carried Yard - Bartow']));
check('early warning: 3 weekdays, not marked yet', JSON.stringify(names(f.frozenSoon)) === JSON.stringify(['Pull-A-Part - Canton']), JSON.stringify(f.frozenSoon));
check('a marked yard is never also in the early warning', !f.frozenSoon.some((y) => names(f.frozen).includes(y.name)));

// A file from before the scan wrote list fields: the old 3-weekday rule.
const old = { scrapedAt: NOW, yards: Object.fromEntries(Object.entries(H.yards).map(([n, y]) => {
  const o = { ...y }; delete o.listChangedAt; delete o.listState; delete o.listReadAt; return [n, o];
})) };
const g = yardFlags(old);
check('old file: list mode off, no early-warning list', g.listMode === false && g.frozenSoon.length === 0);
check('old file: the 3-weekday rule as before (carried and missing excluded)',
  JSON.stringify(names(g.frozen)) === JSON.stringify(['Wrench-A-Part - Holland', 'Youngstown U-Pull-It', 'Pull-A-Part - Canton']), JSON.stringify(names(g.frozen)));

// Yards on their last copy (2026-11-23): half a day without a read is an issue, one scan's miss is not.
{
  const C = yardFlags({ scrapedAt: '2026-11-23T20:58:41Z', yards: {
    "Bessler's U Pull & Save - Hebron": { carried: true, count: 1190, lastChangedAt: '2026-11-21T22:38:54Z', listChangedAt: '2026-11-21T22:38:54Z', listReadAt: '2026-11-22T17:58:02Z', unchangedScans: 10 },
    'Pull-N-Save - Tucson': { carried: true, count: 1036, lastChangedAt: '2026-11-22T10:40:01Z', listChangedAt: '2026-11-22T10:40:01Z', listReadAt: '2026-11-23T17:40:14Z', unchangedScans: 7 },
    'Old File Yard - A': { carried: true, count: 300, lastChangedAt: '2026-11-20T10:00:00Z', unchangedScans: 12 },
    'Fresh Yard - B': { count: 500, lastChangedAt: '2026-11-23T20:58:41Z', listChangedAt: '2026-11-23T20:58:41Z', unchangedScans: 0 },
  } });
  const long = carriedLong(C, 12).map((y) => y.name);
  check('carried: all three are listed as re-serving', C.carried.length === 3, JSON.stringify(C.carried));
  check('carried 27 h: an open issue', long.includes("Bessler's U Pull & Save - Hebron"), JSON.stringify(long));
  check('carried, read 3 h ago: listed only, not an issue', !long.includes('Pull-N-Save - Tucson'), JSON.stringify(long));
  check('carried, no read time in the file: falls back to the last change', long.includes('Old File Yard - A'), JSON.stringify(long));
  check('no health file / nothing carried: no issue', carriedLong(null).length === 0 && carriedLong({ scrapedAt: NOW, carried: [] }).length === 0);
}

// A whole chain we cannot read (2026-12-22, Pick Your Part): an issue after two missed scans.
{
  const yard = (carried, readAt, count = 100) => ({ count, lastChangedAt: '2026-12-21T04:45:00Z', listChangedAt: '2026-12-21T04:45:00Z', unchangedScans: 2, ...(carried ? { carried: true, listReadAt: readAt } : {}) });
  const at = '2026-12-22T10:11:06Z', two = '2026-12-22T01:40:00Z', one = '2026-12-22T06:11:00Z';
  const U = yardFlags({ scrapedAt: at, yards: {
    'Pick Your Part - A': yard(true, two), 'Pick Your Part - B': yard(true, two), 'Pick Your Part - C': yard(true, '2026-12-21T21:56:00Z'),
    'Pull-A-Part - A': yard(true, one), 'Pull-A-Part - B': yard(true, one), 'Pull-A-Part - C': yard(true, one),
    'Big - A': yard(true, two), 'Big - B': yard(false), 'Big - C': yard(false),
    'Pair - A': yard(true, two), 'Pair - B': yard(true, two), 'Solo Yard': yard(true, two),
    'Pick Your Part - Gone': { ...yard(false), missingScans: 9, missingReason: 'retired' },
  } });
  const un = chainsUnread(U);
  check('chain unread: only the chain that missed two scans', un.length === 1 && un[0].chain === 'Pick Your Part', JSON.stringify(un));
  check('chain unread: yards, cars and the latest read among them', un[0] && un[0].unread === 3 && un[0].total === 3 && un[0].cars === 300 && un[0].readAt === two, JSON.stringify(un[0]));
  check('chain unread: no health file, or an error in it: none', chainsUnread(null).length === 0 && chainsUnread({ error: 'x' }).length === 0);
}

// Chain renames between two scans (scraper _chain_renames -> yard_health.json "renames", 2026-12-09).
{
  const at = Date.parse('2026-12-09T13:07:00Z');
  const R = yardFlags({ scrapedAt: '2026-12-09T09:45:00Z', yards: { 'Pick-n-Pull - Fremont': { count: 900, lastChangedAt: '2026-12-09T09:45:00Z', unchangedScans: 0 } },
    renames: [
      // the real 12-08 event (numbers from the published files)
      { chain: 'Pick-n-Pull', at: '2026-12-08T22:26:04Z', renamed: 3983, inBoth: 42480, ours: false,
        examples: [['Subaru Outback', 'Legacy', 169], ['Mercedes-Benz C-Class', 'C', 166], ['Chevrolet S-10', 'S TRUCK', 161], ['x', 'y', 1], ['p', 'q', 1], ['r', 's', 1]] },
      // our relabel fix the next day: listed, not an issue
      { chain: 'Pick-n-Pull', at: '2026-12-09T09:45:00Z', renamed: 1546, inBoth: 48427, ours: true, examples: [['Mercedes-Benz C', 'C-Class', 201]] },
      // older than 24 h: neither listed nor an issue
      { chain: 'Pull-N-Save', at: '2026-12-07T23:00:00Z', renamed: 400, inBoth: 10000, ours: false, examples: [] },
      // junk entries are dropped
      { chain: 'Bad', at: 12, renamed: 5, inBoth: 9 }, null, 'x', { at: '2026-12-09T00:00:00Z', renamed: 1, inBoth: 2 },
    ] });
  check('renames: valid events kept, junk dropped, newest first',
    R.renames.length === 3 && R.renames[0].ours === true && R.renames[1].renamed === 3983, JSON.stringify(R.renames.map((e) => [e.chain, e.at])));
  check('renames: examples clipped to 5, counts numeric', R.renames[1].examples.length === 5 && R.renames[1].examples[0][2] === 169);
  check('renames: none in the file -> empty list', yardFlags({ scrapedAt: NOW, yards: {} }).renames.length === 0);
  const last24 = renamesSince(R, at - 24 * 3600e3);
  check('renamesSince: the 24 h window', last24.length === 2 && !last24.some((e) => e.chain === 'Pull-N-Save'));
  const conds = renameConditions(R, at);
  check('an outside rename in the last 24 h is an open issue; ours is not', conds.length === 1 && conds[0].id === 'chain-renamed:Pick-n-Pull', JSON.stringify(conds));
  check('the issue names the size, the time and the biggest renames',
    /^Pick-n-Pull renamed cars between two scans: 3,983 of 42,480 cars \(9\.4%\) at 12-08 22:26, e\.g\. Subaru Outback → Legacy 169, Mercedes-Benz C-Class → C 166, Chevrolet S-10 → S TRUCK 161\./.test(conds[0].title), conds[0].title);
  check('our own rename is marked expected', /expected after a naming fix\)$/.test(renameText(R.renames[0])), renameText(R.renames[0]));
  const line = renameLine(R, at);
  check('YARD HEALTH line lists both 24 h events', line.startsWith('  Cars renamed between two scans (24 h): Pick-n-Pull: 1,546 of 48,427') && line.includes('3,983 of 42,480'), line);
  check('no events -> no line, no issue', renameLine({ renames: [] }, at) === '' && renameConditions(null, at).length === 0);
}

console.log(failures ? `\n${failures} FAILED` : '\nALL PASS');
process.exit(failures ? 1 : 0);
