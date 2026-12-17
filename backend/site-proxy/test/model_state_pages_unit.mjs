/* Unit test for the /landed/<make>/<model>/<state> answer pages (src/share.js
 * renderLandedModelStatePage, seo/answer-pages-1213) through the Worker's own
 * router, fetch stubbed with fixture data in the shape the scraper writes
 * (docs/data/landed/, see scraper/test_landed_models.py). Nothing leaves the
 * machine.
 *   - a page only for the states index.json lists (fifth field of a model row)
 *   - one h1, query-shaped title, counts only from the fixture, scan time
 *   - cars set out this week in the state, by yard; on the lots, by yard
 *   - BreadcrumbList + ItemList only; CTAs #cars= / #watch=
 *   - 404 noindex for an unlisted state / model / make; 503 when data is down
 *   - links: model page by-state table -> state pages; state page -> model
 *     page and the state's /junkyards page; sitemap entries with lastmod;
 *     every internal link answers 200
 * Run: node test/model_state_pages_unit.mjs   (from backend/site-proxy/) */
import worker from '../src/index.js';

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); if (ok) passes++; else failures++; };

// Yard-local days (seo/assistant-pages): a date after the yard's own today
// reads "Coming", so fixtures date cars by the westernmost fixture yard's day
// (Pacific), never by UTC, which runs ahead of every US yard in the evening.
const pacificDay = (n) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(Date.now() - n * 86400000));
const today = pacificDay(0);
const daysAgo = (n) => pacificDay(n);
const SCAN = '2026-12-13T20:21:21Z';
const LAST_MODIFIED = 'Sun, 13 Dec 2026 20:21:21 GMT';
const TOYOTA = {
  scrapedAt: SCAN, days: 7, make: 'Toyota', slug: 'toyota',
  yards: [['Pick-n-Pull - Sacramento', 'Sacramento', 'CA'], ['LKQ Pick Your Part - Sun Valley', 'Sun Valley', 'CA'],
    ['Pull-A-Part - Phoenix', 'Phoenix', 'AZ'], ['Pick-n-Pull - Fresno', 'Fresno', 'CA'], ['Calgary Pick-a-Part', 'Calgary', 'AB']],
  models: [
    { model: '4Runner', slug: '4runner', total: 140, recentCount: 4, states: { CA: 60, AZ: 70, AB: 10 },
      lots: [[2, 70], [0, 40], [1, 15], [4, 10], [3, 5]],
      recent: [
        [2003, 0, '12', today, '4x4', 'Limited', 'JT3HN86R030000001'],
        [1999, 1, '', daysAgo(2), '2WD', '', 'JT3GN86R0X0000002'],
        [2006, 0, 'B4', daysAgo(1), '', '', 'JTEBU14R060000003'],
        [2001, 2, '7', today, '4x4', '', 'JT3HN86R010000004'],
      ] },
    { model: 'Camry', slug: 'camry', total: 300, recentCount: 0, states: { CA: 300 }, lots: [[0, 200], [3, 100]], recent: [] },
  ],
};
const INDEX = { scrapedAt: SCAN, days: 7, minOnLots: 100, minWeek: 10, stateMinOnLots: 25, stateMinWeek: 5, makes: {
  Toyota: { slug: 'toyota', total: 440, recentCount: 4, models: [['Camry', 'camry', 300, 0, ['CA']], ['4Runner', '4runner', 140, 4, ['AZ', 'CA', 'AB']]] },
} };
const LANDED = { scrapedAt: SCAN, days: 7, yards: [], makes: { Toyota: { total: 440, recentCount: 4, recent: [] } } };
const YARD_FIELDS = ['location', 'city', 'state', 'lat', 'lng', 'avgLifespanDays', 'lifespanBasis'];
const DIRECTORY = { scrapedAt: SCAN, yardFields: YARD_FIELDS, yards: [['Pick-n-Pull - Sacramento', 'Sacramento', 'CA', 38.5, -121.4, 40, 'yard'],
  ['LKQ Pick Your Part - Sun Valley', 'Sun Valley', 'CA', 34.2, -118.4, null, null], ['Pull-A-Part - Phoenix', 'Phoenix', 'AZ', 33.4, -112, null, null],
  ['Pick-n-Pull - Fresno', 'Fresno', 'CA', 36.7, -119.8, null, null], ['Calgary Pick-a-Part', 'Calgary', 'AB', 51, -114, null, null]] };
const JUNKYARDS = { scrapedAt: SCAN, days: 7, yards: DIRECTORY.yards.map((y) => [...y.slice(0, 5), 10, 1]), newest: DIRECTORY.yards.map(() => []), stateMakes: {} };

let mode = 'ok';
globalThis.fetch = async (u) => {
  u = String(u);
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
  if (u.includes('/data/landed/')) {
    if (mode === 'down') return new Response('down', { status: 502 });
    if (mode === 'none') return new Response('Not Found', { status: 404 });
    if (mode === 'old' && u.endsWith('/data/landed/toyota.json')) return json({ ...TOYOTA, models: TOYOTA.models.map(({ lots, ...m }) => m) });
    if (u.endsWith('/data/landed/index.json')) return json(INDEX);
    if (u.endsWith('/data/landed/toyota.json')) return json(TOYOTA);
    return new Response('Not Found', { status: 404 });
  }
  if (u.endsWith('/data/landed.json')) return json(LANDED);
  if (u.endsWith('/v1/yards')) return json(DIRECTORY);
  if (u.endsWith('/data/junkyards.json')) return json(JUNKYARDS);
  if (/\/v1\/inventory\/shard\/\d+$/.test(u)) return json({ vehicles: [], vpic: {} });
  if (u.startsWith('https://benvuolo.github.io/yardscout/') || u.startsWith('https://yardscout-api')) return new Response('Not Found', { status: 404 });
  return new Response('offline', { status: 502 });
};
const get = async (path) => {
  const r = await worker.fetch(new Request(`https://yardscout.io${path}`, { redirect: 'manual' }), {});
  return { status: r.status, headers: r.headers, html: await r.text() };
};
const titleOf = (html) => (html.match(/<title>([^<]*)<\/title>/) || [])[1];
const meta = (html, name) => (html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`)) || [])[1];
const canonical = (html) => (html.match(/<link rel="canonical" href="([^"]+)">/) || [])[1];
const h1s = (html) => [...html.matchAll(/<h1[\s>][\s\S]*?<\/h1>/g)].map((m) => m[0].replace(/<[^>]+>/g, ''));
const ldBlocks = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const FORBIDDEN_LD = /"@type":\s*"(Vehicle|Car|Product|Offer|AggregateOffer|AggregateRating|Review)"|aggregateRating|"offers"/;
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/* ---------- Toyota 4Runner in California ---------- */
let r = await get('/landed/toyota/4runner/ca');
check('state page → 200', r.status === 200, r.status);
check('one <h1>, query-shaped', JSON.stringify(h1s(r.html)) === JSON.stringify(['Toyota 4Runner at junkyards in California']), JSON.stringify(h1s(r.html)));
check('title is the query, with the brand when it fits', titleOf(r.html) === 'Toyota 4Runner at junkyards in California — YardScout', titleOf(r.html));
check('canonical is lowercase code', canonical(r.html) === 'https://yardscout.io/landed/toyota/4runner/ca', canonical(r.html));
check('indexable, cached 900s', meta(r.html, 'robots') === 'index,follow' && /max-age=900/.test(r.headers.get('cache-control')));
check('Last-Modified is the scan time', r.headers.get('last-modified') === LAST_MODIFIED, r.headers.get('last-modified'));
check('lead: on lots, yards, set out this week, scan time (counts from the file)',
  text(r.html).includes('60 Toyota 4Runner are on the lots at 3 self-service junkyards in California right now, and 3 set out there in the last 7 days. Inventory as of Dec 13, 2026, 8:21 PM UTC'), text(r.html).slice(0, 900));
check('meta description carries the counts', meta(r.html, 'description') === '60 Toyota 4Runner on the lots at 3 self-service junkyards in California now, 3 set out in the last 7 days, by yard with row and date. As of Dec 13, 2026, 8:21 PM UTC.', meta(r.html, 'description'));
const wk = r.html.slice(r.html.indexOf('id="this-week"'), r.html.indexOf('id="on-lots"'));
check('this week: only California cars (not the Phoenix one)', wk.includes('JT3HN86R030000001') && wk.includes('JT3GN86R0X0000002') && wk.includes('JTEBU14R060000003') && !r.html.includes('JT3HN86R010000004'));
const wkYards = [...wk.matchAll(/<div class="yardh"><a href="[^"]+">([^<]*)<\/a>/g)].map((m) => m[1]);
check('this week: by yard, newest set-out first', wkYards.join('|') === 'Pick-n-Pull - Sacramento|LKQ Pick Your Part - Sun Valley', wkYards.join('|'));
check('this week: heading counts', wk.includes('Set out in California this week <span>· 3 · 2 yards</span>'), wk.slice(0, 200));
check('car line: 4x4 bold, trim, row, date; car links nofollow', /2003 Toyota 4Runner <strong>4x4<\/strong> <span class="trimw">Limited<\/span><\/a><span class="meta">Row 12<br>/.test(wk) && !/<li><a href="https:\/\/yardscout\.io\/car\/[^"]+">/.test(r.html));
const lots = r.html.slice(r.html.indexOf('id="on-lots"'));
check('on the lots: state total and yard count', lots.startsWith('id="on-lots">On the lots in California now <span>· 60 · 3 yards</span>'), lots.slice(0, 120));
const lotRows = [...lots.matchAll(/<tr><td><a href="([^"]+)">([^<]*)<\/a><\/td><td>([^<]*)<\/td><td class="num">([\d,]+)<\/td><td class="num">(\d+)<\/td><\/tr>/g)].map((m) => `${m[2]}:${m[4]}:${m[5]}`);
check('on the lots: California yards only, most first, this week beside', lotRows.join('|') === 'Pick-n-Pull - Sacramento:40:2|LKQ Pick Your Part - Sun Valley:15:1|Pick-n-Pull - Fresno:5:0', lotRows.join('|'));
check('yard cells link /yard/<slug>', lots.includes('href="https://yardscout.io/yard/lkq-pick-your-part-sun-valley"'));
const ld = ldBlocks(r.html);
check('JSON-LD: BreadcrumbList + ItemList only', ld.map((b) => b['@type']).join() === 'BreadcrumbList,ItemList' && !FORBIDDEN_LD.test(r.html), ld.map((b) => b['@type']).join());
check('breadcrumb: landed > make > model > state', ld[0].itemListElement.map((e) => e.item).join() === 'https://yardscout.io/landed,https://yardscout.io/landed/toyota,https://yardscout.io/landed/toyota/4runner,https://yardscout.io/landed/toyota/4runner/ca', ld[0].itemListElement.map((e) => e.item).join());
check('ItemList: the 3 California cars', ld[1].numberOfItems === 3 && ld[1].itemListElement.every((e) => e.url.startsWith('https://yardscout.io/car/')));
const TAG = 'https://yardscout.io/?utm_source=page&amp;utm_medium=model&amp;utm_campaign=toyota-4runner-ca';
check('CTA: #cars=Make|Model, tagged, nofollow', r.html.includes(`href="${TAG}#cars=Toyota|4Runner" rel="nofollow"`));
check('CTA: #watch=Make|Model, tagged, nofollow', r.html.includes(`href="${TAG}#watch=Toyota|4Runner" rel="nofollow"`));
check('links back to the model page and the state yard list', r.html.includes('href="https://yardscout.io/landed/toyota/4runner">Toyota 4Runner in every state') && r.html.includes('href="https://yardscout.io/junkyards/california">Junkyards in California'));
check('other states with a page: Arizona only (AB is not a US state)', r.html.includes('href="https://yardscout.io/landed/toyota/4runner/az"') && !r.html.includes('/landed/toyota/4runner/ab'));
check('no parts, prices or fitment, no "best"', !/\$\d|price list|fits |fitment|alternator|\bbest\b|rating/i.test(text(r.html)));
check('view count script tagged toyota-4runner-ca', /"toyota-4runner-ca"/.test(r.html));
const internal = [...new Set([...r.html.matchAll(/href="https:\/\/yardscout\.io(\/[^"#]*)"/g)].map((m) => m[1]))]
  .filter((p) => p !== '/' && !p.startsWith('/?') && !p.startsWith('/styles') && !/\.(png|ico)/.test(p) && !p.startsWith('/open') && !p.startsWith('/car/'));
const broken = [];
for (const p of internal) { const x = await get(p); if (x.status !== 200) broken.push(`${p} ${x.status}`); }
check(`internal links resolve (${internal.length} checked)`, !broken.length, broken.join(', '));

/* ---------- a state with none set out this week ---------- */
r = await get('/landed/toyota/camry/ca');
check('zero-week state page → 200', r.status === 200, r.status);
check('zero-week: lead says none set out', text(r.html).includes('300 Toyota Camry are on the lots at 2 self-service junkyards in California right now; none set out there in the last 7 days.'), text(r.html).slice(0, 700));
check('zero-week: ItemList of the yards instead of cars', (() => { const b = ldBlocks(r.html); return b.map((x) => x['@type']).join() === 'BreadcrumbList,ItemList' && b[1].itemListElement.every((e) => e.url.startsWith('https://yardscout.io/yard/')) && b[1].numberOfItems === 2; })());
check('zero-week: no "other states" block when it is the only one', !r.html.includes('in other states'));

/* ---------- case, slash ---------- */
check('upper-case state and trailing slash accepted', (await get('/landed/Toyota/4Runner/CA/')).status === 200);

/* ---------- not listed → 404; data down → 503 ---------- */
r = await get('/landed/toyota/4runner/tx');
check('state not in the index → 404 noindex, links the model page', r.status === 404 && meta(r.html, 'robots') === 'noindex' && r.html.includes('href="https://yardscout.io/landed/toyota/4runner"'), r.status);
r = await get('/landed/toyota/4runner/ab');
check('Canadian province in the list → 404 (US states only)', r.status === 404, r.status);
r = await get('/landed/toyota/camry/az');
check('state with lots of another model only → 404', r.status === 404, r.status);
r = await get('/landed/toyota/supra/ca');
check('unknown model → 404 noindex', r.status === 404 && meta(r.html, 'robots') === 'noindex', r.status);
r = await get('/landed/yugo/gv/ca');
check('unknown make → 404 noindex', r.status === 404 && meta(r.html, 'robots') === 'noindex', r.status);
r = await get('/landed/toyota/4runner/%E0%A4%A');
check('bad percent-encoding → 404, no crash', r.status === 404, r.status);
mode = 'down';
r = await get('/landed/toyota/4runner/ca');
check('data down → 503 noindex', r.status === 503 && meta(r.html, 'robots') === 'noindex' && /max-age=60/.test(r.headers.get('cache-control')), r.status);
mode = 'old';
r = await get('/landed/toyota/4runner/ca');
check('make file from before the scraper change (no lots) → 503, no made-up counts', r.status === 503, r.status);
mode = 'none';
r = await get('/landed/toyota/4runner/ca');
check('before landed/ exists → 404 noindex', r.status === 404 && meta(r.html, 'robots') === 'noindex', r.status);
mode = 'ok';

/* ---------- links in ---------- */
r = await get('/landed/toyota/4runner');
const tbl = r.html.slice(r.html.indexOf('id="on-lots"'));
check('model page by-state table links its state pages', tbl.includes('<td><a href="https://yardscout.io/landed/toyota/4runner/ca" title="Toyota 4Runner at junkyards in California">California</a></td>') && tbl.includes('href="https://yardscout.io/landed/toyota/4runner/az"'), tbl.slice(0, 700));
check('model page: a province without a page keeps no state-page link', !tbl.includes('/landed/toyota/4runner/ab'));
r = await get('/sitemap.xml');
check('sitemap: state pages with lastmod', r.html.includes('<url><loc>https://yardscout.io/landed/toyota/4runner/ca</loc><lastmod>2026-12-13T20:21:21Z</lastmod></url>') && r.html.includes('/landed/toyota/4runner/az</loc>') && r.html.includes('/landed/toyota/camry/ca</loc>'));
check('sitemap: no unlisted or province state page', !r.html.includes('/landed/toyota/4runner/ab') && !r.html.includes('/landed/toyota/camry/az'));
const nState = (r.html.match(/\/landed\/toyota\/[^/<]+\/[a-z]{2}<\/loc>/g) || []).length;
check('sitemap: exactly the 3 listed state pages', nState === 3, nState);

console.log(`\n${passes} passed, ${failures} failed`);
if (failures) { console.log(`${failures} FAILED`); process.exit(1); }
console.log('all passed');
