/* Unit test: Pick Your Part pages say "LKQ Pick Your Part" (seo/answer-pages-1213).
 * A visitor asked us to add "Lkq Wichita kansas", a yard we already list as
 * "Pick Your Part - Wichita". Yard and price pages now name the chain's brand
 * in the title, h1 and description, so "LKQ Wichita" searches match. The data
 * name stays everywhere else (links, #yard= hashes, watches: rule 6).
 * Run: node test/lkq_pages_unit.mjs   (from backend/site-proxy/) */
import worker from '../src/index.js';
import { yardPageName } from '../src/share.js';

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); if (ok) passes++; else failures++; };

const SCAN = '2026-12-13T20:21:21Z';
const today = new Date().toISOString().slice(0, 10);
const YF = ['location', 'city', 'state', 'lat', 'lng', 'avgLifespanDays', 'lifespanBasis'];
const DIRECTORY = { scrapedAt: SCAN, yardFields: YF, yards: [
  ['Pick Your Part - Wichita', 'Wichita', 'KS', 37.7, -97.3, 40, 'yard'],
  ['Pick Your Part - Tulsa', 'Tulsa', 'OK', 36.1, -95.9, 40, 'yard'],
  ['Pick-n-Pull - Fresno', 'Fresno', 'CA', 36.7, -119.8, 40, 'yard'],
] };
const JUNKYARDS = { scrapedAt: SCAN, days: 7, stateMakes: {}, yards: DIRECTORY.yards.map((y) => [y[0], y[1], y[2], y[3], y[4], 2, 1]), newest: DIRECTORY.yards.map(() => []) };
const SHARD = { vpic: {}, vehicles: [['1270-1', 'VIN1', 2008, 'Toyota', 'Camry', '12', today, 0, 0, 0, 0], ['1270-2', 'VIN2', 2004, 'Honda', 'Civic', '3', today, 0, 0, 0, 0]] };
const PYP = {
  'Pick Your Part - Wichita': { ALTERNATOR: { price: 31.99, core: 5 }, HEADLIGHT: { price: 40.99, core: 0 } },
  'Pick Your Part - Tulsa': { ALTERNATOR: { price: 29.99, core: 5 }, HEADLIGHT: { price: 39.99, core: 0 } },
};
globalThis.fetch = async (u) => {
  u = String(u);
  const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
  if (u.endsWith('/v1/yards')) return json(DIRECTORY);
  if (/\/v1\/inventory\/shard\/\d+$/.test(u)) return json(SHARD);
  if (u.endsWith('/data/junkyards.json')) return json(JUNKYARDS);
  if (u.endsWith('/data/pyp_pricing.json')) return json(PYP);
  return new Response('Not Found', { status: 404 });
};
const get = async (path) => {
  const r = await worker.fetch(new Request(`https://yardscout.io${path}`, { redirect: 'manual' }), {});
  return { status: r.status, html: await r.text() };
};
const titleOf = (html) => (html.match(/<title>([^<]*)<\/title>/) || [])[1];
const meta = (html, name) => (html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`)) || [])[1];
const h1s = (html) => [...html.matchAll(/<h1[\s>][\s\S]*?<\/h1>/g)].map((m) => m[0].replace(/<[^>]+>/g, ''));
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));

check('yardPageName: Pick Your Part store → LKQ Pick Your Part <town>', yardPageName('Pick Your Part - Wichita') === 'LKQ Pick Your Part Wichita');
check('yardPageName: multi-word town kept whole', yardPageName('Pick Your Part - Houston Wallisville') === 'LKQ Pick Your Part Houston Wallisville');
check('yardPageName: other yards unchanged', yardPageName('Pick-n-Pull - Fresno') === 'Pick-n-Pull - Fresno' && yardPageName('Pick-A-Part VA - Fredericksburg') === 'Pick-A-Part VA - Fredericksburg' && yardPageName('') === '');

let r = await get('/yard/pick-your-part-wichita');
check('yard page → 200 at the same URL (slug from the data name)', r.status === 200, r.status);
check('yard page title: "LKQ Pick Your Part Wichita inventory…"', /^LKQ Pick Your Part Wichita inventory: 2 cars on the lot/.test(titleOf(r.html)), titleOf(r.html));
check('yard page h1: "LKQ Pick Your Part Wichita inventory" (one h1)', JSON.stringify(h1s(r.html)) === '["LKQ Pick Your Part Wichita inventory"]', JSON.stringify(h1s(r.html)));
check('yard page description names LKQ', /cars on the lot at LKQ Pick Your Part Wichita/.test(meta(r.html, 'description')), meta(r.html, 'description'));
check('yard page breadcrumb ends with the LKQ name', ld(r.html)[0].itemListElement.slice(-1)[0].name === 'LKQ Pick Your Part Wichita');
check('app button keeps the data name in #yard= (watches/alerts key on it)', r.html.includes('#yard=Pick%20Your%20Part%20-%20Wichita'), (r.html.match(/#yard=[^"]*/) || [''])[0]);
r = await get('/yard/pick-n-pull-fresno');
check('other chains\' yard pages unchanged', h1s(r.html)[0] === 'Pick-n-Pull - Fresno inventory', h1s(r.html)[0]);

r = await get('/prices/pick-your-part');
check('chain price page names LKQ Pick Your Part', r.status === 200 && h1s(r.html)[0] === 'LKQ Pick Your Part price list' && /^LKQ Pick Your Part price list/.test(titleOf(r.html)), `${r.status} ${h1s(r.html)[0]}`);
r = await get('/prices/pick-your-part/pick-your-part-wichita');
check('yard price page → 200', r.status === 200, r.status);
check('yard price page h1/title/description: LKQ Pick Your Part Wichita', h1s(r.html)[0] === 'LKQ Pick Your Part Wichita price list' && /^LKQ Pick Your Part Wichita price list/.test(titleOf(r.html)) && /^LKQ Pick Your Part Wichita self-service price list/.test(meta(r.html, 'description')), `${h1s(r.html)[0]} | ${titleOf(r.html)} | ${meta(r.html, 'description')}`);
check('yard price page links the yard page by its data slug', r.html.includes('href="https://yardscout.io/yard/pick-your-part-wichita">LKQ Pick Your Part Wichita inventory</a>'));

console.log(`\n${passes} passed, ${failures} failed`);
if (failures) { console.log(`${failures} FAILED`); process.exit(1); }
console.log('all passed');
