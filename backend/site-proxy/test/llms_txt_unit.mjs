/* Unit test for /llms.txt (src/share.js renderLlmsTxt, seo/answer-pages-1213)
 * through the Worker's own router, fetch stubbed with fixture data. Nothing
 * leaves the machine.
 *   - llmstxt.org shape: "# YardScout", one "> " summary, "## " sections of
 *     "- [title](url): note" links
 *   - every count (yards, chains, states, provinces, cars, this week, model
 *     and state pages) follows the fixture: change the data, the text changes
 *   - LKQ named for Pick Your Part; #cars= deep link; what it does not do
 *   - no "best", ratings or fitment promise; text/plain; 503 when data is down
 *   - every yardscout.io link in it is a route that answers 200
 * Run: node test/llms_txt_unit.mjs   (from backend/site-proxy/) */
import worker from '../src/index.js';
import { chainsOf } from '../src/share.js';

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); if (ok) passes++; else failures++; };

const SCAN = '2026-12-13T20:21:21Z';
// junkyards.json rows: [location, pageCity, state, lat, lng, carsOnLot, setOutLast7Days]
let JUNKYARDS = { scrapedAt: SCAN, days: 7, stateMakes: {}, yards: [
  ['Pick Your Part - Wichita', 'Wichita', 'KS', 37.7, -97.3, 900, 60],
  ['Pick Your Part - Sun Valley', 'Sun Valley', 'CA', 34.2, -118.4, 1200, 80],
  ['Pick-n-Pull - Fresno', 'Fresno', 'CA', 36.7, -119.8, 1000, 70],
  ['Pick-n-Pull - Sacramento', 'Sacramento', 'CA', 38.5, -121.4, 1500, 90],
  ['Pull-A-Part - Phoenix', 'Phoenix', 'AZ', 33.4, -112, 800, 40],
  ['Joe Salvage', 'Tulsa', 'OK', 36.1, -95.9, 100, 5],
  ['Calgary Pick-a-Part', 'Calgary', 'AB', 51, -114, 300, 10],
] };
JUNKYARDS.newest = JUNKYARDS.yards.map(() => []);
const INDEX = { scrapedAt: SCAN, days: 7, minOnLots: 100, minWeek: 10, stateMinOnLots: 25, stateMinWeek: 5, makes: {
  Toyota: { slug: 'toyota', total: 440, recentCount: 4, models: [['Camry', 'camry', 300, 0, ['CA']], ['4Runner', '4runner', 140, 4, ['AZ', 'CA', 'AB']]] },
  Honda: { slug: 'honda', total: 120, recentCount: 2, models: [['Civic', 'civic', 120, 2]] },
} };
let down = false;
globalThis.fetch = async (u) => {
  u = String(u);
  const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
  if (down && u.includes('/data/')) return new Response('down', { status: 502 });
  if (u.endsWith('/data/junkyards.json')) return json(JUNKYARDS);
  if (u.endsWith('/data/landed/index.json')) return json(INDEX);
  return new Response('Not Found', { status: 404 });
};
const get = async (path) => {
  const r = await worker.fetch(new Request(`https://yardscout.io${path}`, { redirect: 'manual' }), {});
  return { status: r.status, headers: r.headers, body: await r.text() };
};

let r = await get('/llms.txt');
const t = r.body;
check('200 text/plain', r.status === 200 && /^text\/plain/.test(r.headers.get('content-type')), `${r.status} ${r.headers.get('content-type')}`);
check('cached an hour, Last-Modified is the scan', /max-age=3600/.test(r.headers.get('cache-control')) && r.headers.get('last-modified') === 'Sun, 13 Dec 2026 20:21:21 GMT');
const lines = t.split('\n');
check('llmstxt shape: starts "# YardScout", then a "> " summary', lines[0] === '# YardScout' && lines[1] === '' && lines[2].startsWith('> '), lines.slice(0, 3).join(' / '));
check('only one H1, sections are H2', lines.filter((l) => /^# /.test(l)).length === 1 && lines.filter((l) => /^## /.test(l)).join('|') === '## Pages|## Optional', lines.filter((l) => /^#/.test(l)).join('|'));
check('section lists are "- [title](url)" lines', lines.filter((l) => l.startsWith('- ')).every((l) => /^- \[[^\]]+\]\(https:\/\/[^)\s]+\)(: .+)?$/.test(l)), lines.filter((l) => l.startsWith('- ') && !/^- \[[^\]]+\]\(https:\/\/[^)\s]+\)(: .+)?$/.test(l)).join(' | '));
check('summary: what it is, refresh, parts to pull, prices, alerts', /self-service/.test(lines[2]) && /about every 4 hours/.test(lines[2]) && /which parts to pull/.test(lines[2]) && /published part prices/.test(lines[2]) && /alert/.test(lines[2]));
check('counts from the data: 7 yards, 4 US states, 1 Canadian province', lines[2].includes('7 self-service ("you pull it") junkyards in 4 US states and 1 Canadian province'), lines[2]);
check('counts from the data: cars and this week', t.includes('5,800 cars on the lots, 355 set out in the last 7 days'), t.slice(0, 800));
// Hub review 2026-12-14: "shared yard names", never "chains" (a shared name
// is not proof of one company: "U-Pull-It Auto Parts" is two businesses).
check('shared names: names used by 2+ yards, counted, LKQ named, not called chains', t.includes('2 yard names are each used by two or more tracked yards (4 yards in all; mostly chains, though a shared name is not always one company). The other 3 yards each have a name of their own.')
  && t.includes('Shared yard names, by tracked yards: LKQ Pick Your Part 2, Pick-n-Pull 2.') && !/chain names|Chains, by/.test(t), t);
check('a single-yard name is not listed as shared', !/Shared yard names, by tracked yards:[^\n]*Pull-A-Part/.test(t));
check('#cars= deep link with an example from the data', t.includes('https://yardscout.io/#cars=Make|Model (for example https://yardscout.io/#cars=Toyota|Camry)') && t.includes('#watch=Make|Model'));
check('says what it does not do', /does not guarantee that a part fits/.test(t) && /does not sell or ship parts/.test(t));
check('page types: yards, states, city, yard, makes, models, answer pages, prices', ['/junkyards)', '/junkyards/california)', '/junkyards/california/', '/yard/', '/yards)', '/landed)', '/landed/toyota)', '/landed/toyota/camry)', '/landed/toyota/camry/ca)', '/prices)', '/prices/pick-n-pull)'].every((p) => t.includes(p)), t);
check('page counts: model pages and state pages from the index (AB not counted)', t.includes('(3 model pages)') && t.includes('(3 such pages)'), t);
check('no "best", ratings or fitment promise', !/\bbest\b|rating|\bstars?\b|guaranteed fit|will fit|fits your/i.test(t));
check('sitemap and stores in Optional', /## Optional\n\n- \[Sitemap\]\(https:\/\/yardscout\.io\/sitemap\.xml\)/.test(t) && t.includes('apps.apple.com') && t.includes('play.google.com'));
check('www redirects to the apex like the pages', (await worker.fetch(new Request('https://www.yardscout.io/llms.txt', { redirect: 'manual' }), {})).status === 301);

// Change the data: the text follows (nothing hard-coded).
JUNKYARDS = { ...JUNKYARDS, scrapedAt: '2026-12-14T00:21:21Z', yards: [...JUNKYARDS.yards, ['Pull-A-Part - Tucson', 'Tucson', 'AZ', 32.2, -110.9, 200, 3], ['Yard NV', 'Reno', 'NV', 39.5, -119.8, 50, 1]] };
JUNKYARDS.newest = JUNKYARDS.yards.map(() => []);
// The junkyard index is cached per isolate for 15 minutes; a fresh import of
// share.js is a fresh isolate here.
const s2 = await import('../src/share.js?fresh=' + Date.now());
const t2 = await (await s2.renderLlmsTxt()).text();
check('new data → new counts (9 yards, 5 states, 3 shared names)', t2.includes('9 self-service ("you pull it") junkyards in 5 US states and 1 Canadian province') && t2.includes('3 yard names are each used by two or more tracked yards'), t2.slice(0, 700));

// chainsOf
check('chainsOf: prefix before " - ", 2+ yards, most first then A-Z', JSON.stringify(chainsOf([{ loc: 'B - 1' }, { loc: 'A - 1' }, { loc: 'A - 2' }, { loc: 'B - 2' }, { loc: 'C - 1' }, { loc: 'No dash' }])) === '[["A",2],["B",2]]');

// Every yardscout.io link answers 200 (with the page fixtures it needs).
const links = [...new Set([...t.matchAll(/\]\((https:\/\/yardscout\.io(\/[^)#]*))\)/g)].map((m) => m[2]))];
const broken = [];
const TOYOTA = { scrapedAt: SCAN, days: 7, make: 'Toyota', slug: 'toyota', yards: [['Pick-n-Pull - Sacramento', 'Sacramento', 'CA']],
  models: [{ model: 'Camry', slug: 'camry', total: 300, recentCount: 0, states: { CA: 300 }, lots: [[0, 300]], recent: [] },
    { model: '4Runner', slug: '4runner', total: 140, recentCount: 0, states: { CA: 140 }, lots: [[0, 140]], recent: [] }] };
const LANDED = { scrapedAt: SCAN, days: 7, yards: [], makes: { Toyota: { total: 440, recentCount: 4, recent: [] } } };
const DIRECTORY = { scrapedAt: SCAN, yardFields: ['location', 'city', 'state', 'lat', 'lng', 'avgLifespanDays', 'lifespanBasis'], yards: JUNKYARDS.yards.map((y) => [y[0], y[1], y[2], y[3], y[4], null, null]) };
const prev = globalThis.fetch;
globalThis.fetch = async (u) => {
  u = String(u);
  const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
  if (u.endsWith('/data/landed/toyota.json')) return json(TOYOTA);
  if (u.endsWith('/data/landed.json')) return json(LANDED);
  if (u.endsWith('/v1/yards')) return json(DIRECTORY);
  if (u.endsWith('/data/picknpull_pricing.json')) return json([{ description: 'ALTERNATOR', price: 30, corePrice: 0 }]);
  if (/\/v1\/inventory\/shard\/\d+$/.test(u)) return json({ vehicles: [], vpic: {} });
  return prev(u);
};
for (const p of links) { const x = await get(p); if (x.status !== 200) broken.push(`${p} ${x.status}`); }
check(`every yardscout.io link answers 200 (${links.length} checked)`, links.length >= 10 && !broken.length, broken.join(', '));

down = true;
const s3 = await import('../src/share.js?down=' + Date.now());
r = await s3.renderLlmsTxt();
check('data down (cold isolate) → 503, short cache', r.status === 503 && /max-age=60/.test(r.headers.get('cache-control')), r.status);

console.log(`\n${passes} passed, ${failures} failed`);
if (failures) { console.log(`${failures} FAILED`); process.exit(1); }
console.log('all passed');
