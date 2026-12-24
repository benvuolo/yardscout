/* Unit test for the public "which years fit" pages: /fits, /fits/<make>,
 * /fits/<make>/<model> (src/share.js renderFitsPage), through the Worker's own
 * router with fetch stubbed by fixture data. Nothing leaves the machine.
 *   - 200/404/503, one <h1>, title length, canonical, Last-Modified = the scan
 *   - every year group, count and sentence follows the data file
 *   - a year without a known neighbour is "we can only confirm the same year",
 *     never "only the same year fits"
 *   - bumpers, hood, fenders, doors and lids: a group for the years one part
 *     number covers, the rest "we can only confirm the same year"; data
 *     without them gives the page without that section
 *   - "Same part" only for groups the data calls sure, else "Likely ..."
 *   - /fits/facelift: every share from facelift_study.js, with or without the
 *     fits files, its own preview picture, examples linked when they have a page
 *   - no prices; JSON-LD is BreadcrumbList and ItemList only
 *   - every internal link answers 200; app buttons are tagged and nofollow
 *   - links from /landed, a car, a yard, the junkyard and price pages, the sitemap
 *     and /llms.txt only while the data is there
 * Run: node test/fits_pages_unit.mjs   (from backend/site-proxy/) */
import worker from '../src/index.js';
import { fitSummary, faceliftRows, FIT_PART_ID, LINK_PARTS } from '../src/share.js';
import { FACELIFTS } from '../src/facelift_study.js';
import fs from 'fs';

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + String(detail).slice(0, 400)}`); if (ok) passes++; else failures++; };

const SCAN = '2026-12-24T05:17:41Z';
const FITS_INDEX = { scrapedAt: SCAN, makes: {
  Ford: { slug: 'ford', models: [['Escape', 'escape', 5118, 34], ['F-150', 'f-150', 9251, 40]] },
  Mazda: { slug: 'mazda', models: [['Tribute', 'tribute', 520, 12]] },
} };
const FORD = { scrapedAt: SCAN, make: 'Ford', slug: 'ford', models: [
  { model: 'Escape', slug: 'escape', total: 5118, lines: 7,
    gens: [[2001, 2007, 1236], [2008, 2012, 1758], [2013, 2019, 2090]],
    parts: [
      ['Headlights', [[2001, 2004, 503], [2005, 2007, 733], [2008, 2012, 1758], [2013, 2016, 1686], [2017, 2019, 404]]],
      ['Side mirrors', [[2001, 2007, 1236], [2008, 2012, 1758], [2013, 2016, 1686], [2017, 2019, 404]]],
      ['Tail lights', [[2013, 2016, 1686], [2017, 2017, 200], [2018, 2018, 150], [2019, 2019, 54]]],
      ['Gauge cluster', [[2001, 2007, 1236], [2008, 2012, 1758], [2013, 2019, 2090]]],
    ],
    shared: [
      ['Side mirrors', 1, [2001, 2007], [['Mazda', ['Tribute'], 2001, 2006], ['Mercury', ['Mariner'], 2005, 2007]], 'Escape, Tribute & Mariner share <doors>; match heated and signal type'],
      ['Tailgate', 0, [2008, 2012], [['Mazda', ['Tribute'], 2008, 2011]], ''],
    ],
    more: ['Mercury Mariner'] },
  { model: 'F-150', slug: 'f-150', total: 9251, lines: 8, gens: [[1997, 2003, 1500], [2004, 2008, 1200]], mixed: [2004],
    parts: [['Headlights', [[1997, 2003, 1500], [2004, 2008, 1200]]], ['Tailgate', [[1997, 2003, 1500], [2004, 2008, 1200]]]] },
] };
const MAZDA = { scrapedAt: SCAN, make: 'Mazda', slug: 'mazda', models: [
  { model: 'Tribute', slug: 'tribute', total: 520, lines: 4, gens: [[2001, 2006, 420]],
    bodies: [[2001, 2006, ['sedan', 'coupe', 'wagon']]],
    panels: [['Front bumper', [[2001, 2001, 40], [2002, 2004, 260]], [[2005, 2006]]], ['Hood', [[2001, 2006, 420]]], ['Front fender', [[2001, 2006, 420]]], ['Rear door', [[2001, 2006, 420]]]],
    parts: [['Headlights', [[2001, 2004, 300], [2005, 2006, 120]]], ['Tail lights', [[2001, 2004, 300], [2005, 2006, 120]]], ['Power window switch', [[2003, 2003, 90]]]] },
] };
const LANDED = { scrapedAt: SCAN, days: 7, yards: [['Pick-n-Pull - Phoenix', 'Phoenix', 'AZ', 700, 20]], makes: {
  Ford: { total: 30000, recentCount: 1, recent: [[2008, null, 'Escape', '12', '2026-12-22', '1FMCU03178KA00001', 0]] } } };
const LANDED_INDEX = { scrapedAt: SCAN, days: 7, minOnLots: 100, minWeek: 10, stateMinOnLots: 25, stateMinWeek: 5, makes: {
  Ford: { slug: 'ford', total: 30000, recentCount: 1, models: [['Escape', 'escape', 5118, 1, ['AZ']], ['Fiesta', 'fiesta', 1274, 0, ['AZ']]] } } };
const LANDED_FORD = { scrapedAt: SCAN, days: 7, make: 'Ford', slug: 'ford', total: 30000, recentCount: 1, yards: [['Pick-n-Pull - Phoenix', 'Phoenix', 'AZ']], models: [
  { model: 'Escape', slug: 'escape', total: 5118, recentCount: 1, states: { AZ: 40 }, lots: [[0, 40]], recent: [[2008, 0, '12', '2026-12-22', '', 'Limited', '1FMCU03178KA00001']] },
  { model: 'Fiesta', slug: 'fiesta', total: 1274, recentCount: 0, states: { AZ: 10 }, lots: [[0, 10]], recent: [] },
] };
const JUNKYARDS = { scrapedAt: SCAN, days: 7, stateMakes: { AZ: [['Ford', 1]] }, yards: [['Pick-n-Pull - Phoenix', 'Phoenix', 'AZ', 33.4, -112, 700, 20]], newest: [[]] };
const DIRECTORY = { scrapedAt: SCAN, yardFields: ['location', 'city', 'state', 'lat', 'lng'], yards: [['Pick-n-Pull - Phoenix', 'Phoenix', 'AZ', 33.4, -112]] };
const carOf = (model) => ({ scrapedAt: SCAN, vehicle: { id: 1, vin: '1FMCU03178KA00001', year: 2008, make: 'Ford', model, row: '12', dateAdded: '2026-12-22' }, yard: { id: 0, location: 'Pick-n-Pull - Phoenix', city: 'Phoenix', state: 'AZ' } });
const SHARD = { vehicles: [[1, '1FMCU03178KA00001', 2008, 'Ford', 'Escape', '12', '2026-12-22', 0, 0, 0, 0]], vpic: {} };
const PRICES = [{ description: 'ALTERNATOR', price: '30.00', core: '5.00' }, { description: 'DOOR', price: '60.00', core: '0.00' }];

let mode = 'ok';   // the fits files: ok | down | none | half (index there, make file not) | panels (the index counts pages with body panels) | joins
const JOINS = { ...MAZDA, models: MAZDA.models.map((m) => ({ ...m, panels: [['Hood', [[2001, 2003, 200], [2004, 2006, 220]], [], [2004]], ['Rear door', [[2001, 2002, 9], [2003, 2004, 9]], [[2005, 2006]], [2003, 2005]]] })) };
globalThis.fetch = async (u) => {
  u = String(u);
  const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
  const no = () => new Response('Not Found', { status: 404 });
  if (u.includes('/data/fits/')) {
    if (mode === 'down') return new Response('down', { status: 502 });
    if (mode === 'none') return no();
    if (u.endsWith('/index.json')) return json(mode === 'panels' ? { ...FITS_INDEX, panels: 1 } : FITS_INDEX);
    if (mode === 'half') return new Response('down', { status: 502 });
    return u.endsWith('/ford.json') ? json(FORD) : u.endsWith('/mazda.json') ? json(mode === 'joins' ? JOINS : MAZDA) : no();
  }
  if (u.endsWith('/data/landed/index.json')) return json(LANDED_INDEX);
  if (u.endsWith('/data/landed/ford.json')) return json(LANDED_FORD);
  if (u.endsWith('/data/landed.json')) return json(LANDED);
  if (u.endsWith('/data/junkyards.json')) return json(JUNKYARDS);
  if (u.endsWith('/v1/yards')) return json(DIRECTORY);
  if (u.endsWith('/v1/vehicles/1FMCU03178KA00001')) return json(carOf('Escape'));
  if (u.endsWith('/v1/vehicles/1FMCU03178KA00002')) return json(carOf('Escape Hybrid'));
  if (u.endsWith('/v1/inventory/shard/0')) return json(SHARD);
  if (u.endsWith('/data/picknpull_pricing.json')) return json(PRICES);
  return no();
};
const get = async (path) => {
  const r = await worker.fetch(new Request(`https://yardscout.io${path}`, { redirect: 'manual' }), {});
  return { status: r.status, headers: r.headers, html: await r.text() };
};
const unesc = (s) => String(s).replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const titleOf = (h) => unesc((h.match(/<title>([^<]*)<\/title>/) || [])[1]);
const meta = (h, name) => unesc((h.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`)) || [])[1]);
const canonical = (h) => (h.match(/<link rel="canonical" href="([^"]+)">/) || [])[1];
const h1s = (h) => [...h.matchAll(/<h1[\s>][\s\S]*?<\/h1>/g)].map((m) => m[0].replace(/<[^>]+>/g, ''));
const ld = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** One part's block, up to the </div> that closes it. */
const block = (h, id) => {
  const i = h.indexOf(`<div class="fit" id="${id}">`);
  if (i < 0) return '';
  let depth = 0;
  for (const m of h.slice(i).matchAll(/<(\/?)div\b/g)) { depth += m[1] ? -1 : 1; if (!depth) return h.slice(i, i + m.index); }
  return '';
};

/* ---------- the model page ---------- */
let r = await get('/fits/ford/escape');
const page = r.html;
check('model page → 200', r.status === 200, r.status);
check('one <h1> that says what the page is', JSON.stringify(h1s(page)) === '["Ford Escape parts interchange: which years fit"]', JSON.stringify(h1s(page)));
check('title: with the brand, at most 65 characters', titleOf(page) === 'Ford Escape parts interchange: which years fit — YardScout' && titleOf(page).length <= 65, titleOf(page));
check('canonical and og:url', canonical(page) === 'https://yardscout.io/fits/ford/escape' && meta(page, 'og:url') === canonical(page), canonical(page));
check('indexable, cached 15 minutes, Last-Modified is the scan', meta(page, 'robots') === 'index,follow' && /max-age=900/.test(r.headers.get('cache-control')) && r.headers.get('last-modified') === 'Thu, 24 Dec 2026 05:17:41 GMT', r.headers.get('last-modified'));
check('description: the year groups, at most 160 characters', meta(page, 'description') === 'Which Ford Escape years share a part. Headlights: 2001–2004, 2005–2007, 2008–2012, 2013–2016, 2017–2019. Tail lights: 2013–2016, 2017, 2018, 2019.' && meta(page, 'description').length <= 160, meta(page, 'description'));
check('first sentence: the bodies on the lots', text(page).includes('Which Ford Escape years share a part, and which don’t. The ones on the lots come in three bodies: 2001–2007, 2008–2012 and 2013–2019.'));
check('summary: what fits across all years, and what goes by year groups', text(page).includes('On the 2013–2019 body the gauge cluster fits across all years. Headlights and side mirrors go by 2013–2016 and 2017–2019.'), (page.match(/id="summary">([^<]*)/) || [])[1]);
const TAG = 'https://yardscout.io/?utm_source=page&amp;utm_medium=fits&amp;utm_campaign=ford-escape';
check('a year group links to those cars in the app, with its count', block(page, 'headlights').includes(`<a href="${TAG}#cars=Ford|Escape|2001-2004" rel="nofollow" title="2001–2004 Ford Escape on the lots near you">2001–2004 <small>503 cars</small></a>`), block(page, 'headlights'));
check('every group of a part, in order', [...block(page, 'headlights').matchAll(/title="([^"]+?) Ford/g)].map((m) => m[1]).join() === '2001–2004,2005–2007,2008–2012,2013–2016,2017–2019');
const tail = block(page, 'tail-lights');
check('single years: "we can only confirm the same year", each with its link', text(tail).includes('For 2017 , 2018 and 2019 we can only confirm the same year.') && tail.includes(`${TAG}#cars=Ford|Escape|2018"`), text(tail));
check('single years are not drawn as groups', [...tail.matchAll(/<li>/g)].length === 1);
check('never says that only the same year fits', !/only the same year for|only the same year fits/i.test(text(page)));
check('each part carries its caution', text(block(page, 'headlights')).includes('Halogen, HID and LED lamps are different parts') && text(tail).includes('Bulb, LED and tinted lamps are different parts') && !text(tail).includes('match the body style'));
check('same part on other cars: sure', text(page).includes('Same part: Mazda Tribute 2001–2006; Mercury Mariner 2005–2007.'));
check('same part on other cars: likely says so and asks for the number', text(page).includes('Tailgate, 2008–2012 Likely the same part, check the number: Mazda Tribute 2008–2011.'), text(page).slice(text(page).indexOf('Tailgate, '), text(page).indexOf('Tailgate, ') + 120));
check('a car with its own page is a link, one without is not', page.includes('Mazda <a href="https://yardscout.io/fits/mazda/tribute">Tribute</a> 2001–2006') && page.includes('Mercury Mariner 2005–2007'));
check('the note is escaped and starts with a capital', page.includes('Escape, Tribute &amp; Mariner share &lt;doors&gt;; match heated and signal type.') && !page.includes('<doors>'));
check('engine parts: pointed to the Parts tab, with the names matched by part number', text(page).includes('These go by the engine, not by the year alone.') && text(page).includes('It also has matches by part number with the Mercury Mariner.'));
check('... with a button that opens it with the car filled in', page.includes(`<a class="btn" href="${TAG}#tab=parts&amp;parts=Ford|Escape" rel="nofollow">Find Escape parts near you</a>`), (page.match(/<a class="btn"[^>]*#tab=parts[^>]*>[^<]*/g) || []).join());
/* ---------- "Find one near you": the Parts tab with car and part filled in ---------- */
const finds = (h) => [...h.matchAll(/<h3>([^<]+)<\/h3><a href="([^"]+)" rel="nofollow" aria-label="([^"]+)">Find one near you<\/a>/g)].map((x) => [x[1], x[2], x[3]]);
check('every part has its link, with the part and without a year', JSON.stringify(finds(page).map(([p, h]) => [p, h.replace(TAG, '')])) === JSON.stringify([['Headlights', 'headlights'], ['Side mirrors', 'side-mirrors'], ['Tail lights', 'tail-lights'], ['Gauge cluster', 'gauge-cluster']].map(([p, id]) => [p, `#tab=parts&amp;parts=Ford|Escape||${id}`])), JSON.stringify(finds(page)));
check('... named for a screen reader, starting with the words on it', finds(page)[0][2] === 'Find one near you: Ford Escape headlights', finds(page)[0][2]);
{
  const cats = JSON.parse(fs.readFileSync(new URL('../../../docs/data/interchange.json', import.meta.url), 'utf8')).categories;
  const ids = cats.map((c) => c.id), bad = [...Object.values(FIT_PART_ID), ...LINK_PARTS].filter((id) => !ids.includes(id));
  check('every id we link to is a part of the Parts tab', bad.length === 0, bad.join());
  check('no engine or transmission among them', !LINK_PARTS.some((id) => /engine|transmission/.test(id)));
}
check('one body style: no sentence about it', !/comes as/.test(text(page)));
check('says what it rests on and that the number decides', text(page).includes('Match the number on the part before you pay') && text(page).includes('The years come from carmakers’ part numbers, published model-change guides and the body each year shares.'));
check('no prices', !/\$\s?\d/.test(text(page)));
check('JSON-LD: BreadcrumbList only', ld(page).map((b) => b['@type']).join() === 'BreadcrumbList' && ld(page)[0].itemListElement.map((e) => e.item).join() === 'https://yardscout.io/fits,https://yardscout.io/fits/ford,https://yardscout.io/fits/ford/escape');
check('app buttons: every car near you, alert', page.includes(`href="${TAG}#cars=Ford|Escape" rel="nofollow">See every Escape near you</a>`) && page.includes(`href="${TAG}#watch=Ford|Escape" rel="nofollow"`));
check('every link into the app is tagged and nofollow', [...page.matchAll(/<a [^>]*href="https:\/\/yardscout\.io\/(?:[?#][^"]*)"[^>]*>/g)].every((m) => /utm_source=page/.test(m[0]) && /rel="nofollow"/.test(m[0])));
check('counts views as fits-ford-escape', /"fits-ford-escape",S\.src\)/.test(page));
r = await get('/fits/ford/f-150');
check('a year with both bodies is named', text(r.html).includes('The old and the new body were both sold as 2004 models: go by the car, not only by the year.'));
check('no "other cars" block without shared parts', !r.html.includes('The same part on other cars'));
r = await get('/fits/mazda/tribute');
check('one body: says so', text(r.html).includes('Nearly all on the lots are one body, 2001–2006.'));
check('several body styles: named, and to be matched', text(r.html).includes('The 2001–2006 Tribute comes as sedan, coupe and wagon: match the body style too, not only the year.'), (r.html.match(/id="summary">([^<]*)/) || [])[1]);
check('several body styles: the tail lights say so too', text(block(r.html, 'tail-lights')).includes('Sedan, coupe, hatchback and wagon ones usually differ too: match the body style.'), text(block(r.html, 'tail-lights')));
check('a part known for single years only', text(block(r.html, 'power-window-switch')).includes('For 2003 we can only confirm the same year.') && !block(r.html, 'power-window-switch').includes('<ul>'));

/* ---------- bumpers, hood, fenders, doors and lids ---------- */
const sheet = r.html, fb = block(sheet, 'front-bumper'), TT = 'https://yardscout.io/?utm_source=page&amp;utm_medium=fits&amp;utm_campaign=mazda-tribute';
check('body panels: a section of their own, named after what is in it', /<h2 class="section">Bumpers, hood, fenders and doors<\/h2>/.test(sheet), (sheet.match(/<h2 class="section">[^<]*/g) || []).join());
check('body panels: every group one part number covers, one year too, with its cars', [...fb.matchAll(/title="([^"]+?) Mazda/g)].map((x) => x[1]).join() === '2001,2002–2004' && fb.includes(`<a href="${TT}#cars=Mazda|Tribute|2001" rel="nofollow" title="2001 Mazda Tribute on the lots near you">2001 <small>40 cars</small></a>`), fb);
check('body panels: years without such a number are not a group', text(fb).includes('For 2005–2006 we can only confirm the same year.') && fb.includes(`${TT}#cars=Mazda|Tribute|2005-2006"`), text(fb));
check('body panels: all years known → no such sentence', !text(block(sheet, 'hood')).includes('confirm') && [...block(sheet, 'hood').matchAll(/<li>/g)].length === 1);
check('body panels: no link into the Parts tab yet (it still offers every year of the body)', finds(sheet).map((x) => x[0]).join() === 'Headlights,Tail lights,Power window switch', finds(sheet).map((x) => x[0]).join());
check('body panels: each with its caution', text(fb).includes('Fog lamps, parking sensors and sport trims') && text(block(sheet, 'rear-door')).includes('Left and right differ.'));
check('body panels: what fits across all years, and the body style', text(sheet).includes('On the 2001–2006 body the hood, front fender and rear door fit across all years. Match the body style too: a coupe’s panels are not a sedan’s.'), (sheet.match(/id="panel-summary">([^<]*)/) || [])[1]);
check('body panels: the description names the bumper and the hood after the headlights', meta(sheet, 'description') === 'Which Mazda Tribute years share a part. Headlights: 2001–2004, 2005–2006. Front bumper: 2001, 2002–2004. Hood: 2001–2006. Tail lights: 2001–2004, 2005–2006.', meta(sheet, 'description'));
const jump = (sheet.match(/<p class="statenav" id="jump">([\s\S]*?)<\/p>/) || [])[1] || '';
check('jump list: every part of the page, each to its block', [...jump.matchAll(/href="#([^"]+)"/g)].map((x) => x[1]).join() === 'headlights,tail-lights,power-window-switch,front-bumper,hood,front-fender,rear-door' && [...jump.matchAll(/href="#([^"]+)"/g)].every((x) => block(sheet, x[1])), jump);
check('no body panels in the data: no section, no jump list for four parts', !/bumper|fender/i.test(text(page)) && !page.includes('id="jump"') && !page.includes('panel-summary'));
check('what the pages cover is said by the data: without body panels', !/bumper/i.test(text((await get('/fits')).html)) && !/bumper/i.test(text((await get('/fits/ford')).html)) && !/bumper/i.test((await get('/llms.txt')).html));
mode = 'panels';
const WITH = 'headlights, tail lights, mirrors, bumpers, hood, fenders, doors, window and dash parts';
r = await get('/fits');
check('... and with them: hub, make page and llms.txt', text(r.html).includes(`which years share its ${WITH}, which other cars`) && meta(r.html, 'description').includes(`share ${WITH}, for 3 models`) && meta(r.html, 'description').length <= 160
  && text((await get('/fits/mazda')).html).includes(`Pick a model for its ${WITH}, year by year.`) && (await get('/llms.txt')).html.includes(`which model years share ${WITH}, by model (3 model pages)`), meta(r.html, 'description'));
mode = 'ok';

mode = 'joins';
r = await get('/fits/mazda/tribute');
check('body panels: a second number from a facelift on is said, with the year', text(block(r.html, 'hood')).includes('From 2004 Mazda lists a new number next to the older one. Match the number when you cross that year.') && !text(block(r.html, 'hood')).includes('confirm'), text(block(r.html, 'hood')));
check('... two of them, next to years without a number', text(block(r.html, 'rear-door')).includes('For 2005–2006 we can only confirm the same year.') && text(block(r.html, 'rear-door')).includes('From 2003 and 2005 Mazda lists a new number next to the older one. Match the number when you cross those years.'), text(block(r.html, 'rear-door')));
check('... and nothing of the kind without them', !/lists a new number/.test(text(sheet)));
mode = 'ok';

/* ---------- /fits/facelift ---------- */
const FL = 'https://yardscout.io/fits/facelift', rows = faceliftRows();
r = await get('/fits/facelift');
const fl = r.html, chart = (fl.match(/<ul class="fl" id="facelift-chart">([\s\S]*?)<\/ul>/) || [])[1] || '';
check('facelift page → 200, one <h1>', r.status === 200 && JSON.stringify(h1s(fl)) === '["Which body parts change at a facelift?"]', `${r.status} ${JSON.stringify(h1s(fl))}`);
check('facelift page: title and description fit a search result', titleOf(fl).length <= 65 && titleOf(fl).includes(String(FACELIFTS.facelifts)) && meta(fl, 'description').length <= 160 && meta(fl, 'description').includes(`hood ${rows.find((x) => x.name === 'Hood').same}%`), `${titleOf(fl)} | ${meta(fl, 'description')}`);
check('facelift page: canonical, indexable, dated by the count, counted', canonical(fl) === FL && meta(fl, 'robots') === 'index,follow' && r.headers.get('last-modified') === new Date(FACELIFTS.asOf).toUTCString() && /"fits-facelift",S\.src\)/.test(fl), canonical(fl));
check('facelift page: a bar for each of the nine panels, each share as counted', rows.length === 9 && rows.every((x) => text(chart).includes(`${x.name} ${x.same}% ${x.both}% both, ${x.changed}% new only. ${x.total} compared.`)), text(chart));
check('facelift page: the bars are the counts themselves', rows.every((x) => ['same', 'both', 'new'].every((k, i) => !x.n[i] || chart.includes(`<i class="${k}" style="flex:${x.n[i]}" title="${x.n[i]} of ${x.total}"></i>`))));
check('facelift page: every panel is in exactly one piece of advice', (() => { const a = text(fl.slice(fl.indexOf('At the yard'), fl.indexOf('Examples'))).toLowerCase(); return ['doors', 'liftgate', 'front fenders', 'hood', 'trunk lid', 'rear bumper', 'front bumper', 'grille'].every((w) => a.split(w).length === 2); })());
check('facelift page: an example with a page is a link, one without is not', text(fl).includes('2010 Nissan Altima') && !fl.includes('/fits/nissan') && fl.includes('<a href="https://yardscout.io/fits/ford/escape">2017 Ford Escape</a>'), (fl.match(/<h3>[^\n]*Escape[^\n]*/) || [])[0]);
check('facelift page: a new number is not sold as proof', text(fl).includes('A new number is a new part on paper, and sometimes only there') && text(fl).includes('the number on the part tells you it fits'));
check('facelift page: no prices, breadcrumb only', !/\$\s?\d/.test(text(fl)) && ld(fl).map((b) => b['@type']).join() === 'BreadcrumbList' && ld(fl)[0].itemListElement.map((e) => e.item).join() === `https://yardscout.io/fits,${FL}`);
const pic = meta(fl, 'og:image'), png = fs.readFileSync(new URL('../../../docs/og-facelift.png', import.meta.url));
check('facelift page: its own preview picture, 1200 x 630, in docs/', pic.startsWith('https://yardscout.io/og-facelift.png?v=') && meta(fl, 'twitter:image') === pic && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630, pic);
check('... every other page keeps the common one', meta((await get('/fits')).html, 'og:image').startsWith('https://yardscout.io/og-card.png'));
check('the hub and a model page with panels link to it, one without panels does not', (await get('/fits')).html.includes(`href="${FL}"`) && sheet.includes(`href="${FL}"`) && !page.includes(FL));
check('the count: shares add up, no panel has more facelifts than there are, the steadiest first', FACELIFTS.parts.every(([, a, b, n]) => a >= 0 && b >= 0 && a + b <= n && n <= FACELIFTS.facelifts) && rows.every((x, i) => !i || (rows[i - 1].n[0] / rows[i - 1].total) >= (x.n[0] / x.total)) && FACELIFTS.cars.length > 8);
for (const m of ['none', 'down', 'half']) { mode = m; r = await get('/fits/facelift'); check(`facelift page stands without the fits files (${m})`, r.status === 200 && h1s(r.html).length === 1 && text(r.html).includes('2010 Nissan Altima') && !/undefined|NaN/.test(text(r.html)), r.status); }
mode = 'ok';
check('a make page of that name still means the make', (await get('/fits/facelift/escape')).status === 404);

/* ---------- the sentence about the most common body ---------- */
const S = (gens, parts) => fitSummary({ gens, parts });
check('summary: a hole between the groups → nothing is claimed for that part', S([[2010, 2015, 50]], [['Headlights', [[2010, 2012, 20], [2014, 2015, 20]]]]) === '', S([[2010, 2015, 50]], [['Headlights', [[2010, 2012, 20], [2014, 2015, 20]]]]));
check('summary: a single year among the groups → nothing is claimed for that part', S([[2010, 2015, 50]], [['Headlights', [[2010, 2014, 20], [2015, 2015, 20]]]]) === '');
check('summary: groups that do not reach the ends → nothing is claimed', S([[2010, 2015, 50]], [['Headlights', [[2011, 2012, 20], [2013, 2015, 20]]]]) === '');
check('summary: splits alone name the body', S([[2010, 2015, 50]], [['Headlights', [[2010, 2012, 20], [2013, 2015, 20]]]]) === 'On the 2010–2015 body: Headlights go by 2010–2012 and 2013–2015.', S([[2010, 2015, 50]], [['Headlights', [[2010, 2012, 20], [2013, 2015, 20]]]]));
check('summary: a group reaching into the next body counts for the whole of this one', S([[2010, 2015, 50], [2016, 2020, 9]], [['Window regulator and motor', [[2010, 2018, 20]]]]) === 'On the 2010–2015 body the window regulator fits across all years.');
check('summary: several parts take the plural', S([[2010, 2015, 50]], [['Headlights', [[2010, 2015, 9]]], ['Tailgate', [[2010, 2015, 9]]]]) === 'On the 2010–2015 body the headlights and tailgate fit across all years.');
check('summary: the body with the most cars, not the newest', S([[2001, 2005, 90], [2006, 2010, 10]], [['Tailgate', [[2001, 2005, 90]]]]).startsWith('On the 2001–2005 body'));
check('summary: a body of one year says nothing', S([[2006, 2006, 90]], [['Tailgate', [[2006, 2006, 90]]]]) === '' && S([], []) === '');

/* ---------- make page and hub ---------- */
r = await get('/fits/ford');
check('make page → 200, one <h1>', r.status === 200 && JSON.stringify(h1s(r.html)) === '["Ford parts by year: which model years share a part"]', JSON.stringify(h1s(r.html)));
check('make page: title and canonical', titleOf(r.html) === 'Ford parts by year: which model years fit — YardScout' && canonical(r.html) === 'https://yardscout.io/fits/ford', titleOf(r.html));
check('make page: each model with its bodies and cars', r.html.includes('<a href="https://yardscout.io/fits/ford/escape">Escape<span class="where">2001–2007 · 2008–2012 · 2013–2019</span></a><span class="meta">5,118<br>on lots</span>'));
check('make page: counts from the file', meta(r.html, 'description').includes('for 2 Ford models') && meta(r.html, 'description').includes('14,369 on self-service lots now'), meta(r.html, 'description'));
check('make page: BreadcrumbList and ItemList', ld(r.html).map((b) => b['@type']).join() === 'BreadcrumbList,ItemList' && ld(r.html)[1].numberOfItems === 2);
r = await get('/fits');
check('hub → 200, one <h1> with the number of models', r.status === 200 && JSON.stringify(h1s(r.html)) === '["Which model years share a part? 3 models, year by year"]', JSON.stringify(h1s(r.html)));
check('hub: every make and model linked', ['/fits/ford', '/fits/mazda', '/fits/ford/escape', '/fits/ford/f-150', '/fits/mazda/tribute'].every((p) => r.html.includes(`href="https://yardscout.io${p}"`)));
check('hub: title, canonical, counted', titleOf(r.html).length <= 65 && canonical(r.html) === 'https://yardscout.io/fits' && /"fits",S\.src\)/.test(r.html), titleOf(r.html));
check('trailing slash and upper case are accepted', (await get('/fits/')).status === 200 && (await get('/fits/Ford/Escape/')).status === 200);
const pages = ['/fits', '/fits/ford', '/fits/mazda', '/fits/ford/escape', '/fits/ford/f-150', '/fits/mazda/tribute', '/fits/facelift'];
const broken = []; let links = 0;
for (const p of pages) {
  const h = (await get(p)).html;
  if ((h.match(/<h1[\s>]/g) || []).length !== 1 || /\bundefined\b|\bNaN\b|\[object/.test(text(h))) broken.push(`${p}: h1 or text`);
  const ids = new Set([...h.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  for (const m of h.matchAll(/href="#([^"]+)"/g)) if (!ids.has(m[1])) broken.push(`${p}: #${m[1]}`);
  for (const q of new Set([...h.matchAll(/href="https:\/\/yardscout\.io(\/[^"#?]*)"/g)].map((m) => m[1]))) {
    if (q === '/' || /\.(css|png|ico|svg)$/.test(q) || q.startsWith('/open') || q === '/landed/mazda' || q.startsWith('/landed/mazda/') || q === '/landed/ford/f-150') continue;   // not in the /landed fixture
    links++; const x = await get(q); if (x.status !== 200) broken.push(`${p} → ${q} ${x.status}`);
  }
}
check(`every internal link of the ${pages.length} pages answers 200 (${links} checked)`, !broken.length && links > 30, broken.join(', '));

/* ---------- links from the other pages ---------- */
r = await get('/landed/ford/escape');
check('/landed model page links to its /fits page', r.status === 200 && r.html.includes('<a href="https://yardscout.io/fits/ford/escape">Which Escape years share headlights, mirrors and more</a>'), r.status);
check('/landed model page without a /fits page has no link', !(await get('/landed/ford/fiesta')).html.includes('/fits/'));
check('/landed make page and /landed link too', (await get('/landed/ford')).html.includes('href="https://yardscout.io/fits/ford"') && (await get('/landed')).html.includes('href="https://yardscout.io/fits"'));
const HUB = 'href="https://yardscout.io/fits">Which model years share a part</a>', ESCAPE = 'href="https://yardscout.io/fits/ford/escape">Which ';
r = await get('/car/1FMCU03178KA00001');
check('a car page links to its model\'s /fits page', r.status === 200 && r.html.includes(`Will a part from it fit yours? <a ${ESCAPE}Ford Escape years share headlights, mirrors and more</a>`), r.status);
r = await get('/car/1FMCU03178KA00002');
check('a car whose model has no /fits page has no link (an Escape Hybrid is not an Escape)', r.status === 200 && r.html.includes('2008 Ford Escape Hybrid') && !r.html.includes('/fits'), r.status);
r = await get('/landed/ford/escape/az');
check('/landed model page of a state links too', r.status === 200 && r.html.includes(`Need a part? <a ${ESCAPE}Escape years share headlights, mirrors and more</a>`) && !(await get('/landed/ford/fiesta/az')).html.includes('/fits/'), r.status);
// Every other page that names the hub, with a word that proves it is that page.
const HUB_PAGES = [['/yard/pick-n-pull-phoenix', 'Most common models on this lot'], ['/junkyards', 'United States'], ['/junkyards/arizona', 'Self-service junkyards in Arizona'], ['/junkyards/arizona/phoenix', 'Newest arrivals'], ['/prices', 'Price lists'], ['/prices/pick-n-pull', 'ALTERNATOR']];
for (const [path, word] of HUB_PAGES) { r = await get(path); check(`${path} links to the hub, once`, r.status === 200 && r.html.includes(word) && r.html.split(HUB).length === 2, `${r.status} ${r.html.split(HUB).length - 1}`); }
const locs = async () => [...(await get('/sitemap.xml')).html.matchAll(/<url><loc>https:\/\/yardscout\.io([^<]*)<\/loc><lastmod>([^<]*)<\/lastmod>/g)].map((m) => m[1] + ' ' + m[2]);
let sm = await locs();
check('sitemap: every page, dated by the scan or the count', pages.every((p) => sm.includes(`${p} ${p === '/fits/facelift' ? FACELIFTS.asOf : SCAN}`)), sm.filter((x) => x.startsWith('/fits')).join(', '));
r = await get('/llms.txt');
check('llms.txt: the hub with the page count, and one model page', r.html.includes('- [Which years fit](https://yardscout.io/fits): which model years share headlights, tail lights, mirrors, window and dash parts, by model (3 model pages)') && r.html.includes('- [Ford F-150: which years fit](https://yardscout.io/fits/ford/f-150)'));

/* ---------- not found, down, before the first scan ---------- */
r = await get('/fits/ford/nope');
check('unknown model → 404 noindex, lists the make\'s models', r.status === 404 && meta(r.html, 'robots') === 'noindex' && r.html.includes('https://yardscout.io/fits/ford/escape'), r.status);
r = await get('/fits/yugo');
check('unknown make → 404 noindex', r.status === 404 && meta(r.html, 'robots') === 'noindex', r.status);
check('bad percent-encoding → 404, no crash', (await get('/fits/ford/%E0%A4%A')).status === 404 && (await get('/fits/%E0%A4%A')).status === 404);
check('a deeper path is not one of these pages', (await get('/fits/ford/escape/2008')).status !== 200);
mode = 'half';
r = await get('/fits/ford/escape');
check('make file unreadable → 503 noindex', r.status === 503 && meta(r.html, 'robots') === 'noindex' && r.html.includes('Briefly unavailable'), r.status);
for (const how of ['down', 'none']) {
  mode = how;
  r = await get('/fits/ford/escape');
  check(`${how}: 503 noindex, short cache`, r.status === 503 && meta(r.html, 'robots') === 'noindex' && /max-age=60/.test(r.headers.get('cache-control')) && r.html.includes(how === 'none' ? 'not built yet' : 'Briefly unavailable'), `${r.status} ${r.headers.get('cache-control')}`);
  sm = await locs();
  check(`${how}: sitemap, llms.txt and the /landed pages work without the links`, sm.length > 3 && !sm.some((x) => x.startsWith('/fits')) && !(await get('/llms.txt')).html.includes('/fits') && !(await get('/landed/ford/escape')).html.includes('/fits') && !(await get('/landed/ford')).html.includes('/fits') && !(await get('/landed')).html.includes('/fits') && (await get('/landed/ford/escape')).status === 200);
  const bad = [];
  for (const [path, word] of [...HUB_PAGES, ['/car/1FMCU03178KA00001', '2008 Ford Escape'], ['/landed/ford/escape/az', 'On the lots in Arizona now']]) { r = await get(path); if (r.status !== 200 || !r.html.includes(word) || r.html.includes('/fits') || /undefined|null</.test(text(r.html))) bad.push(`${path} ${r.status}`); }
  check(`${how}: the car, yard, junkyard, price and state pages work without the link`, !bad.length, bad.join(', '));
}

console.log(failures ? `\n${failures} FAILED` : `\nALL PASS (${passes})`);
process.exit(failures ? 1 : 0);
