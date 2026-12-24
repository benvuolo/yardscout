/* E2E: body panels across a facelift in the Parts tab (2026-12-24, PARTS_GAPS §52).
 *
 * The real docs/ bundle with the checked-in data, served AS
 * https://yardscout.io/ from disk (as pf_body_e2e.mjs): nothing leaves this
 * machine. Only the years in which a panel became another one (`cuts` in
 * data/oem/<part>.json) are this test's own: the Edge's front bumper and the
 * Accord's trunk lid in 2011.
 *
 *   the years          pfCutWindow() between two such years, the names yards use
 *   the list           a 2009 Edge's bumper: the 2007-2010 cars and no other,
 *                      a line says how many were left out and why; the watch
 *                      and the forecast name the same years; a 2012: the rest
 *   with body style    an Accord coupe's trunk lid: other bodies are not
 *                      counted among the cars left out
 *   edges              no car on the seeker's side; a car whose own row claims
 *                      the whole body; a part without such years; files from
 *                      before them
 *
 * Run: node backend/test/pf_cuts_e2e.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const DOCS = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const ZIP = '90012', COORDS = ['34.06', '-118.24'];
const CUTS = { 'bumper-front': [['ford', 'edge', [2011]], ['honda', 'accord', [2006]]], 'trunk-lid': [['honda', 'accord', [2011]]] };

let passes = 0; const fails = [];
const check = (name, ok, got) => { if (ok) { passes++; return; } fails.push(name); console.log(`FAIL  ${name}${got === undefined ? '' : ' — got ' + JSON.stringify(got).slice(0, 600)}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'yardscout.io' && u.pathname === '/geo') return route.fulfill({ json: { ok: false } });
    if (u.href.includes('api.zippopotam.us/us/' + ZIP)) return route.fulfill({ json: { places: [{ latitude: COORDS[0], longitude: COORDS[1] }] }, headers: { 'access-control-allow-origin': '*' } });
    if (u.hostname !== 'yardscout.io') return route.abort();
    let p = decodeURIComponent(u.pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(DOCS, path.normalize(p)), cat = (p.match(/\/data\/oem\/([a-z-]+)\.json$/) || [])[1];
    if (/\/data\/arrivals\//.test(p) || !f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    if (cat) { const d = JSON.parse(fs.readFileSync(f, 'utf8')); delete d.cuts; return route.fulfill({ json: CUTS[cat] ? { ...d, cuts: CUTS[cat] } : d }); }
    return route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
  });
  await page.addInitScript((zip) => {
    navigator.sendBeacon = () => true;
    localStorage.setItem('jh_honesty_ack', '1');
    localStorage.setItem('jh_zip', zip);
    window.__fc = [];
    const stub = { mount(el, c) { window.__fc.push(JSON.parse(JSON.stringify(c))); el.innerHTML = '<p>Forecast</p>'; } };
    Object.defineProperty(window, 'YSForecast', { get: () => stub, set: () => {}, configurable: true });
  }, ZIP);
  await page.goto('https://yardscout.io/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded && activeZipCoords, null, { timeout: 120000 });
  await page.waitForFunction(() => typeof extrasFor === 'function' && liveInventory.some(v => (extrasFor(v) || [])[extraIdx.body]), null, { timeout: 60000 });
  await page.click(".tab[data-tab='parts']");
  await page.evaluate(() => interchangeData || loadInterchange());
  await page.waitForFunction(() => interchangeData, null, { timeout: 60000 });

  const car = async (year, make, model) => {
    if (year) await page.selectOption('#pf-year', String(year));
    if (make) await page.selectOption('#pf-make', make);
    if (model) {
      await page.waitForFunction((md) => [...document.getElementById('pf-model').options].some(o => o.value === md), model, { timeout: 10000 });
      await page.selectOption('#pf-model', model);
    }
  };
  /** Search for a part; what the list shows, next to the cars that are there. */
  const part = async (cat) => {
    await page.evaluate((cat) => { document.getElementById('pf-results').innerHTML = ''; pfCat = interchangeData.categories.find(c => c.id === cat); pfPartInput.value = pfCat.label; pfRunSearch(); }, cat);
    await page.waitForFunction((cat) => { const z = interchangeData.oemLazy; return (!(z && z.cats && z.cats[cat]) || pfOemLazyData[cat]) && document.querySelector('#pf-results').childElementCount; }, cat, { timeout: 30000 });
    await page.waitForTimeout(150);
    return page.evaluate(() => {
      const out = document.getElementById('pf-results'), by = new Map(liveInventory.map(v => [vehicleKey(v), v])), s = pfSeeker(), r = effectiveRadiusMi();
      const txt = (e) => e ? e.textContent.replace(/\s+/g, ' ').trim() : '', body = (v) => (extrasFor(v) || [])[extraIdx.body] || '';
      const own = liveInventory.filter(v => canonicalMake(v.make) === s.make && canonicalModel(v.make, v.model) === s.model && (!r || (vehicleDistanceMi(v) ?? Infinity) <= r)).map(v => [v.year, body(v)]);
      const w = out.querySelector('.pf-watch-btn'), fc = window.__fc[window.__fc.length - 1] || {};
      return { own, cards: [...out.querySelectorAll('.pf-row-card[data-vkey]')].map(c => { const v = by.get(c.dataset.vkey); return { own: canonicalModel(v.make, v.model) === s.model, y: v.year, body: body(v), warn: txt(c.querySelector('.pf-warn')) }; }),
        left: [...out.querySelectorAll('.pf-caveat')].map(txt).find(t => t.startsWith('Left out')) || '', text: txt(out), watch: w ? [w.dataset.model, +w.dataset.ymin, +w.dataset.ymax] : null, forecast: [fc.yrMin, fc.yrMax], wide: document.documentElement.scrollWidth - innerWidth };
    });
  };
  const count = (r, lo, hi, ok = () => true) => r.own.filter(([y, b]) => y >= lo && y <= hi && ok(b)).length;
  const between = (r, lo, hi) => r.cards.filter(c => c.own).every(c => c.y >= lo && c.y <= hi);

  // --- the years -------------------------------------------------------------------
  const win = await page.evaluate(() => {
    const G = [2007, 2014], one = [['ford', 'edge', [2011]], ['dodge', 'ram1500', [2011]], ['ford', 'f150', [2009, 2012, 2019]]], w = (mk, md, y, gen = G, cuts = one) => pfCutWindow(cuts, mk, md, y, gen);
    return [[w('Ford', 'Edge', 2007), [2007, 2010]], [w('Ford', 'Edge', 2010), [2007, 2010]], [w('Ford', 'Edge', 2011), [2011, 2014]], [w('Ford', 'Edge', 2014), [2011, 2014]],
      [w('Ford', 'F-150', 2008), [2007, 2008]], [w('Ford', 'F-150', 2010), [2009, 2011]], [w('Ford', 'F-150', 2013), [2012, 2014]], [w('Ford', 'F-150', 2020, [2015, 2020]), [2019, 2020]], [w('Dodge', 'Ram 1500', 2009), [2007, 2010]],
      [w('Ford', 'Fusion', 2009), G], [w('Dodge', 'Edge', 2009), G], [w('Ford', 'Edge', 2009, null), null], [pfCutWindow(undefined, 'Ford', 'Edge', 2009, G), G], [w('Ford', 'Edge', 2009, G, null), G]];
  });
  win.forEach(([got, want], i) => check(`years: case ${i + 1}`, same(got, want), { got, want }));

  // --- a 2009 Edge's front bumper ----------------------------------------------------
  await car(2009, 'Ford', 'Edge');
  let r = await part('bumper-front');
  const n = [count(r, 2007, 2010), count(r, 2011, 2014)];
  check('setup: Edges of both kinds near the zip', n[0] >= 3 && n[1] >= 3 && n[0] < 120, n);
  check('2009: every 2007-2010 car, none of 2011-2014', r.cards.filter(c => c.own).length === n[0] && between(r, 2007, 2010), { n, cards: r.cards.length });
  check('2009: says how many were left out, from which years and why', new RegExp(`^Left out: ${n[1]} cars of the same generation from 201[1-4].*\\. In those years this part differs, or we can’t confirm that it fits yours\\.$`).test(r.left), r.left);
  check('2009: a card says which years share the part', r.cards.filter(c => c.own).every(c => c.warn.includes('same Ford Edge generation, and the same years for this part (2007–2010) — trim and options still vary')), r.cards[0]);
  check('2009: the watch and the forecast are for those years', same(r.watch, ['Edge', 2007, 2010]) && same(r.forecast, [2007, 2010]), { w: r.watch, f: r.forecast });
  check('nothing wider than the screen', r.wide <= 0, r.wide);
  await page.locator('#pf-results .pf-caveat', { hasText: 'Left out' }).first().scrollIntoViewIfNeeded();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await car(2012);
  r = await part('bumper-front');
  check('2012: the other half', r.cards.filter(c => c.own).length === n[1] && between(r, 2011, 2014) && r.left.startsWith(`Left out: ${n[0]} car`) && same(r.watch, ['Edge', 2011, 2014]), { left: r.left, w: r.watch });

  // --- a car whose own row claims the whole body ----------------------------------------
  await page.evaluate(() => { window.__row = pfPartRow; pfPartRow = (v) => (v.year >= 2007 && v.year <= 2014 ? { name: 'Front Bumper Cover', fits: '2007–2014' } : null); });
  r = await part('bumper-front');
  check('own row for the whole body: the change still decides', r.cards.filter(c => c.own).length === n[1] && between(r, 2011, 2014) && same(r.watch, ['Edge', 2011, 2014]), { n: r.cards.length, w: r.watch });
  await page.evaluate(() => { pfPartRow = window.__row; });

  // --- a part without such years ----------------------------------------------------------
  r = await part('hood');
  check('hood, no such year in the file: the whole generation, nothing left out', r.cards.filter(c => c.own).length === n[0] + n[1] && !r.left && r.cards.filter(c => c.own).every(c => c.warn.includes('same Ford Edge generation (2007–2014) — trim and options still vary')) && same(r.watch, ['Edge', 2007, 2014]), { left: r.left, w: r.watch, c: r.cards[0] });

  // --- with a body style ------------------------------------------------------------------
  await car(2009, 'Honda', 'Accord');
  r = await part('trunk-lid');
  check('Accord trunk lid: 2008-2010, before an answer every body', r.cards.filter(c => c.own).length === count(r, 2008, 2010) && between(r, 2008, 2010) && r.left.startsWith(`Left out: ${count(r, 2011, 2012)} car`), r.left);
  await page.locator('#pf-results .pf-body-ask .pf-chip', { hasText: /^Coupe$/ }).click();
  await page.waitForTimeout(150);
  r = await part('trunk-lid');
  const mine = (b) => b === 'coupe' || !b, out2 = count(r, 2011, 2012, mine);
  check('Accord coupe: the cars left out are coupes or list no body', out2 ? r.left.startsWith(`Left out: ${out2} car`) : !r.left, { left: r.left, out2 });
  check('Accord coupe: watch and forecast for coupes of those years', same(r.watch, ['Accord Coupe', 2008, 2010]) && same(r.forecast, [2008, 2010]), { w: r.watch, f: r.forecast });

  // --- no car on the seeker's side -----------------------------------------------------------
  await car(2009, 'Ford', 'Edge');
  await page.evaluate(() => { window.__all = liveInventory; liveInventory = liveInventory.filter(v => !(v.make === 'Ford' && v.model === 'Edge' && v.year <= 2010)); });
  r = await part('bumper-front');
  check('none of the right years in range: said, with the ones left out', !r.cards.some(c => c.own) && (r.cards.length || r.text.startsWith('No donor cars for a 2009 Ford Edge front bumper')) && r.left.startsWith(`Left out: ${n[1]} car`), { t: r.text.slice(0, 160), left: r.left });
  await page.evaluate(() => { liveInventory = window.__all; });

  // --- files from before ------------------------------------------------------------------------
  await page.evaluate(() => { delete pfOemLazyData['bumper-front'].cuts; });
  r = await part('bumper-front');
  check('a file without them: the list as it was', r.cards.filter(c => c.own).length === n[0] + n[1] && !r.left && same(r.watch, ['Edge', 2007, 2014]), { left: r.left, w: r.watch });
  check('no script errors', !errors.length, errors);
} finally { await browser.close(); }
console.log(fails.length ? `\n${fails.length} FAILED, ${passes} passed` : `\nALL PASS (${passes})`);
process.exit(fails.length ? 1 : 0);
