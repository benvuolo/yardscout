/* E2E: BODY STYLE in the Parts tab (2026-12-24).
 *
 * The real docs/ bundle with the checked-in data, served AS
 * https://yardscout.io/ from disk (as pf_plan_e2e.mjs): nothing leaves this
 * machine. A 2009 Accord near Los Angeles, tail lights: sold as a sedan and a
 * coupe. Every fourth of those cars has its body style blanked in the page, as
 * the cars at yards that list no VIN have none.
 *
 *   before an answer   the question right under the results head; every card
 *                      names its car's body; nearest first, as ever; the
 *                      headline promises no fit
 *   "Coupe"            coupes, then the cars with none listed ("check first"),
 *                      then sedans ("may differ"), each nearest first; the
 *                      headline, the counts line and the yards card add up to
 *                      the rows; no other car is called a fit; the watch is
 *                      for an "Accord Coupe"; the forecast is told; the focus
 *                      stays on the chip
 *   views              one yard only, "Verified fits only", newest first
 *   the answer         survives a reload and another year, not another model;
 *                      "Any" takes it back
 *   not asked          for wheels and alternators, for a Focus door (sedan and
 *                      five-door), for a Camry, and with data from before the
 *                      table
 *   edges              none of the chosen body in range; a hatchback sold with
 *                      two or four side doors
 *
 * Run: node backend/test/pf_body_e2e.mjs [ONLY=phone|desktop] */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DOCS = path.join(ROOT, 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const ZIP = '90012', COORDS = ['34.06', '-118.24'];
const SCREENS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  desktop: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 },
};
const HEAD_NONE = 'No body style listed: check first', HEAD_OTHER = 'Another body style: this part may differ';
const CHIP_NONE = 'No body style listed \u2014 check first', CHIP_OTHER = 'Other body style \u2014 part may differ';

let passes = 0; const fails = [];
const check = (name, ok, got) => { if (ok) { passes++; return; } fails.push(name); console.log(`FAIL  ${name}${got === undefined ? '' : ' — got ' + JSON.stringify(got).slice(0, 600)}`); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function run(browser, name) {
  const ctx = await browser.newContext({ ...SCREENS[name], serviceWorkers: 'block' });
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
    const f = path.join(DOCS, path.normalize(p));
    if (/\/data\/arrivals\//.test(p) || !f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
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

  /** The app, open on the Parts tab, with every fourth Accord's body blanked. */
  const open = async (again) => {
    if (again) await page.reload({ waitUntil: 'domcontentloaded' });
    else await page.goto('https://yardscout.io/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded && activeZipCoords, null, { timeout: 120000 });
    await page.waitForFunction(() => typeof extrasFor === 'function' && liveInventory.some(v => (extrasFor(v) || [])[extraIdx.body]), null, { timeout: 60000 });
    await page.evaluate(() => {
      window.__ev = []; window.sendEvent = (e) => { window.__ev.push(e); };
      window.__blank = () => liveInventory.filter(v => v.make === 'Honda' && v.model === 'Accord' && v.year >= 2008 && v.year <= 2012).forEach((v, i) => { const x = extrasFor(v); if (x && i % 4 === 0) x[extraIdx.body] = ''; });
      window.__blank();
    });
    await page.click(".tab[data-tab='parts']");
    await page.evaluate(() => interchangeData || loadInterchange());
    await page.waitForFunction(() => interchangeData, null, { timeout: 60000 });
  };
  const car = async (year, make, model) => {
    if (year) await page.selectOption('#pf-year', String(year));
    if (make) await page.selectOption('#pf-make', make);
    if (model) {
      await page.waitForFunction((md) => [...document.getElementById('pf-model').options].some(o => o.value === md), model, { timeout: 10000 });
      await page.selectOption('#pf-model', model);
    }
  };
  /** Search for a part; back once its own data file is in and the list is drawn. */
  const part = async (cat) => {
    await page.evaluate((cat) => { document.getElementById('pf-results').innerHTML = ''; pfCat = interchangeData.categories.find(c => c.id === cat); pfPartInput.value = pfCat.label; pfRunSearch(); }, cat);
    await page.waitForFunction((cat) => { const z = interchangeData.oemLazy; return (!(z && z.cats && z.cats[cat]) || pfOemLazyData[cat]) && document.querySelector('#pf-results').childElementCount; }, cat, { timeout: 30000 });
    await page.waitForTimeout(150);
  };
  const chip = async (label) => { await page.locator('#pf-results .pf-body-ask .pf-chip', { hasText: new RegExp(`^${label}$`) }).click(); await page.waitForTimeout(120); };
  /** What the list shows, next to what each car's VIN decode says. */
  const read = () => page.evaluate(() => {
    const out = document.getElementById('pf-results'), by = new Map(liveInventory.map(v => [vehicleKey(v), v])), vis = (e) => !!e && getComputedStyle(e).display !== 'none';
    const txt = (e) => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const cards = [...out.querySelectorAll('.pf-row-card[data-vkey]')].map(c => {
      const v = by.get(c.dataset.vkey), prev = c.previousElementSibling;
      return { key: c.dataset.vkey, yard: v.location, model: v.model, d: Math.round(vehicleDistanceMi(v)), at: yardDateMs(v.dateAdded), body: (extrasFor(v) || [])[extraIdx.body] || '', says: txt(c.querySelector('.pf-body-style')), chip: txt(c.querySelector('.pf-chip-line')),
        verified: c.classList.contains('pf-verified'), warn: txt(c.querySelector('.pf-warn')), src: !!c.querySelector('.pf-src-more'), over: prev && prev.matches('.pf-body-split') ? txt(prev) : '', shown: vis(c) };
    });
    const ask = out.querySelector('.pf-body-ask'), kids = [...out.children], card = out.querySelector('.pf-plan'), w = out.querySelector('.pf-watch-btn');
    return { cards, total: cards.length,
      ask: ask && { at: kids.indexOf(ask) - kids.findIndex(k => k.classList.contains('pf-results-head')), text: txt(ask.querySelector('.pf-engine-label')), chips: [...ask.querySelectorAll('.pf-chip')].map(b => [b.textContent, b.getAttribute('aria-pressed')]) },
      head: txt(out.querySelector('.pf-results-head')), counts: txt(out.querySelector('.pf-tier-counts')), splits: [...out.querySelectorAll('.pf-body-split')].filter(vis).map(txt),
      watch: w ? [w.dataset.make, w.dataset.model, w.dataset.ymin, w.dataset.ymax, txt(w)] : null, rule: card ? txt(card.querySelector('.pf-plan-rule')) : '', planHead: card ? txt(card.querySelector('.pf-plan-headline')) : '',
      yards: card ? pfPlanYards(pfPlanItems(pfPlanShownRows()), pfPlanView.order).map(y => ({ yard: y.yard, n: y.n, none: y.nNoBody, chk: y.nCheck })) : [],
      forecast: (window.__fc[window.__fc.length - 1] || {}).body || '', focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.body || '' : '', wide: document.documentElement.scrollWidth - innerWidth };
  });
  const near = (cs) => cs.every((c, i) => !i || cs[i - 1].d <= c.d);
  const T = (s) => `${name}: ${s}`;

  // --- before an answer ----------------------------------------------------------
  await open();
  await car(2009, 'Honda', 'Accord');
  await part('tail-lights');
  const a = await read();
  const n = { coupe: a.cards.filter(c => c.body === 'coupe').length, sedan: a.cards.filter(c => c.body === 'sedan').length, none: a.cards.filter(c => !c.body).length };
  check(T('setup: coupes, sedans and cars with none listed near the zip'), n.coupe >= 3 && n.sedan >= 20 && n.none >= 5 && n.coupe + n.sedan + n.none === a.total && a.total < 120, { n, total: a.total });
  check(T('the question stands right under the results head'), a.ask && a.ask.at === 1 && a.ask.text === 'Sold as a sedan or coupe, and this part can differ between them. Which one is yours?', a.ask);
  check(T('one chip per body, none pressed, no "Any" yet'), a.ask && same(a.ask.chips, [['Sedan', 'false'], ['Coupe', 'false']]), a.ask);
  check(T('every card names its car\'s body, or nothing'), a.cards.every(c => c.says.toLowerCase() === c.body), a.cards.find(c => c.says.toLowerCase() !== c.body));
  check(T('nearest first, no groups, no body chips'), near(a.cards) && !a.splits.length && !a.cards.some(c => c.chip === CHIP_NONE || c.chip === CHIP_OTHER), a.cards.slice(0, 5));
  check(T('the headline says which car, not that they fit'), a.head.includes('They match a 2009 Honda Accord, whatever its body style.') && !/fitting/.test(a.head), a.head);
  check(T('watch and forecast: the model as before'), same(a.watch.slice(0, 2), ['Honda', 'Accord']) && a.forecast === '', { w: a.watch, f: a.forecast });

  // --- "Coupe" ---------------------------------------------------------------------
  await chip('Coupe');
  const b = await read(), own = b.cards.filter(c => c.body === 'coupe'), none = b.cards.filter(c => !c.body), other = b.cards.filter(c => c.body === 'sedan'), g = (c) => (c.body === 'coupe' ? 0 : c.body ? 2 : 1);
  check(T('same cars, now coupes, then none listed, then sedans, each nearest first'), same(b.cards.map(c => c.key).sort(), a.cards.map(c => c.key).sort()) && b.cards.every((c, i) => !i || g(b.cards[i - 1]) <= g(c)) && [own, none, other].every(near), b.cards.map(g).join(''));
  check(T('Coupe pressed, "Any" offered, focus on the chip'), same(b.ask.chips, [['Sedan', 'false'], ['Coupe', 'true'], ['Any', 'false']]) && b.focus === 'coupe', { ask: b.ask, focus: b.focus });
  check(T('two headings, each over the first of its group'), same(b.splits, [HEAD_NONE, HEAD_OTHER]) && none[0].over === HEAD_NONE && other[0].over === HEAD_OTHER && b.cards.filter(c => c.over).length === 2, b.splits);
  check(T('the other two groups say so on every card and are never a fit'), none.every(c => c.chip === CHIP_NONE && !c.verified && !c.src && c.warn.startsWith('no body style listed for this car: check that it is a coupe')) && other.every(c => c.chip === CHIP_OTHER && !c.verified && !c.src && c.warn.startsWith('this one is a sedan, yours is a coupe: compare the part numbers')), [none[0], other[0]]);
  check(T('coupes keep their chips'), own.every(c => c.chip !== CHIP_NONE && c.chip !== CHIP_OTHER && c.chip === a.cards.find(x => x.key === c.key).chip), own[0]);
  const words = `${own.length + none.length} donor cars in range ${own.length} are coupes like yours. The other ${none.length} list no body style: check them first. ${other.length} of another body style follow.`;
  check(T('the headline counts them'), b.head.startsWith(words), b.head);
  check(T('the counts line adds up'), b.counts.endsWith(`${none.length} no body style listed · ${other.length} other body style`) && (b.counts.match(/\d+/g) || []).reduce((k, x) => k + +x, 0) === b.total, b.counts);
  const cnt = (cs) => cs.reduce((m, c) => ({ ...m, [c.yard]: (m[c.yard] || 0) + 1 }), {}), donors = cnt([...own, ...none]), unk = cnt(none);
  check(T('yards card: only coupes and cars to check, no sedan'), b.yards.length === Object.keys(donors).length && b.yards.every(y => donors[y.yard] === y.n && (unk[y.yard] || 0) === y.none && y.chk >= y.none) && b.planHead.startsWith(`${own.length + none.length} donor cars at`), { yards: b.yards.slice(0, 4), head: b.planHead });
  check(T('yards card: most coupes first'), b.yards.every((y, i) => !i || b.yards[i - 1].n - b.yards[i - 1].none >= y.n - y.none) && b.rule.startsWith('Yard with the most coupes first, then the most cars to check; ties go to the closer yard.'), b.rule);
  check(T('the watch is for an Accord Coupe, the forecast knows'), same(b.watch, ['Honda', 'Accord Coupe', ...a.watch.slice(2, 4), 'Watch for another Accord Coupe']) && b.watch[2] === '2008' && b.forecast === 'coupe', { w: b.watch, f: b.forecast });
  check(T('counted once, by its name'), (await page.evaluate(() => window.__ev.filter(e => /^pf-body/.test(e)))).join() === 'pf-body/coupe');
  check(T('nothing wider than the screen'), b.wide <= 0, b.wide);

  // --- the views ---------------------------------------------------------------------
  const yard = b.yards[0].yard;
  await page.locator('#pf-results .pf-plan-yard').first().click();
  const y1 = (await read()), vis1 = y1.cards.filter(c => c.shown);
  check(T('one yard: its donors only, no headings'), !y1.splits.length && vis1.length && vis1.every(c => c.yard === yard) && vis1.filter(c => c.body !== 'sedan').length === b.yards[0].n, { vis: vis1.length, splits: y1.splits });
  await page.locator('#pf-results .pf-yard-only button').first().click();
  check(T('all yards again: the headings are back'), same((await read()).splits, [HEAD_NONE, HEAD_OTHER]));
  await page.locator('#pf-vonly-cb').click();
  const vo = await read();
  check(T('"Verified fits only": no other body, no headings'), vo.cards.filter(c => c.shown).every(c => c.verified) && !vo.splits.length, vo.splits);
  await page.locator('#pf-vonly-cb').click();
  await page.locator('#pf-results .pf-sort-btn[data-sort="new"]').click();
  const nw = await read();
  check(T('newest first keeps the groups'), nw.cards.every((c, i) => !i || g(nw.cards[i - 1]) < g(c) || (g(nw.cards[i - 1]) === g(c) && nw.cards[i - 1].at >= c.at)), nw.cards.map(g).join(''));
  await page.locator('#pf-results .pf-sort-btn[data-sort="near"]').click();
  await page.locator('#pf-results .pf-watch-btn').first().click();
  await page.waitForTimeout(200);
  const kept = await page.evaluate(() => { for (const k of Object.keys(localStorage)) { const s = localStorage.getItem(k); if (/Accord Coupe/.test(s) && /watch/i.test(k)) return JSON.parse(s).find(w => w.model === 'Accord Coupe'); } return null; });
  check(T('the watch button saves "Accord Coupe" with those years'), kept && kept.make === 'Honda' && kept.yrMin === +b.watch[2] && kept.yrMax === +b.watch[3], kept);

  if (name === 'phone') {
    // --- the answer stays with the car ---------------------------------------------------
    await open(true);   // the last search is back in the form, one tap from its list
    await page.waitForFunction(() => pfCat && document.getElementById('pf-model').value === 'Accord', null, { timeout: 30000 });
    await part('tail-lights');
    let r = await read();
    check(T('after a reload the answer is still there'), same(r.ask.chips, [['Sedan', 'false'], ['Coupe', 'true'], ['Any', 'false']]) && r.head.includes('are coupes like yours'), r.ask);
    await car(2005);
    await part('tail-lights');
    r = await read();
    check(T('another year of the car: kept'), r.ask && r.ask.chips[1].join() === 'Coupe,true' && r.watch[1] === 'Accord Coupe' && r.watch[2] === '2003', { ask: r.ask, w: r.watch });
    await car(null, null, 'Civic');
    await part('tail-lights');
    r = await read();
    check(T('another model: asked again'), r.ask && r.ask.chips.every(c => c[1] === 'false') && r.watch[1] === 'Civic', r.ask);
    await car(2009, null, 'Accord');
    await page.evaluate(() => window.__blank());
    await part('tail-lights');
    await chip('Coupe');
    await chip('Any');
    r = await read();
    check(T('"Any" takes it back: the first list again'), same(r.cards.map(c => [c.key, c.chip, c.warn]), a.cards.map(c => [c.key, c.chip, c.warn])) && r.head === a.head && same(r.ask.chips, a.ask.chips), r.ask);

    // --- not asked -------------------------------------------------------------------------
    await chip('Coupe');
    for (const id of ['wheels', 'alternator', 'radio']) {
      await part(id);
      r = await read();
      check(T(`${id}: not asked, no body named, the whole model`), !r.ask && !r.splits.length && !r.cards.some(c => c.says) && r.forecast === '' && !/Coupe/.test((r.watch || [])[1] || ''), { ask: r.ask, w: r.watch, f: r.forecast });
    }
    await part('headlights');
    r = await read();
    check(T('back to a part that goes by the body: the answer is still there'), r.ask && r.ask.chips[1].join() === 'Coupe,true', r.ask);
    await car(2015, 'Ford', 'Focus');
    await part('door-front');
    r = await read();
    check(T('a Focus door: the same on the sedan and the five-door, not asked'), !r.ask && r.total > 5, { ask: r.ask, n: r.total });
    await part('tail-lights');
    r = await read();
    check(T('a Focus\'s tail lights: asked'), r.ask && same(r.ask.chips.map(c => c[0]), ['Sedan', 'Hatchback']), r.ask);
    await car(2009, 'Toyota', 'Camry');
    await part('tail-lights');
    r = await read();
    check(T('a Camry: not asked'), !r.ask && !r.cards.some(c => c.says) && /They carry fitting tail lights for a 2009 Toyota Camry\./.test(r.head), r.head);

    // --- a hatchback sold with two or four side doors ------------------------------------------
    await car(2006, 'Ford', 'Focus');
    await part('door-front');
    r = await read();
    if (r.ask && r.cards.some(c => c.body === 'hatchback')) {
      await chip('Hatchback');
      r = await read();
      check(T('2006 Focus hatchback door: every hatchback says to match the doors'), r.cards.filter(c => c.body === 'hatchback').every(c => c.warn.startsWith('this hatchback came with two or four side doors: match yours')), r.cards[0]);
    } else check(T('setup: a 2006 Focus hatchback near the zip'), false, r.ask);

    // --- none of the chosen body in range ----------------------------------------------------------
    await car(2009, 'Honda', 'Accord');
    await page.evaluate(() => { window.__was = liveInventory.filter(v => v.make === 'Honda' && v.model === 'Accord').map(v => extrasFor(v)).filter(Boolean).map(x => [x, x[extraIdx.body]]); window.__was.forEach(([x]) => { x[extraIdx.body] = 'sedan'; }); });
    await part('tail-lights');
    await chip('Coupe');
    r = await read();
    check(T('no coupe in range: said, and the sedans still listed as another body'), r.head.startsWith(`No Accord coupe in range right now The ${r.total} cars below are another body style, and this part may differ on them.`) && r.total > 20 && r.cards.every(c => c.chip === CHIP_OTHER) && !r.yards.length && !r.splits.length, { head: r.head, yards: r.yards.length, splits: r.splits });
    await page.evaluate(() => window.__was.forEach(([x, was]) => { x[extraIdx.body] = was; }));

    // --- data from before the table --------------------------------------------------------------------
    await page.evaluate(() => { delete interchangeData.bodyStyles; _pfBodyMap = null; });
    await part('tail-lights');
    r = await read();
    check(T('without the table: nothing asked, nothing named, the list as it was'), !r.ask && !r.cards.some(c => c.says) && same(r.cards.map(c => [c.key, c.chip, c.warn]), a.cards.map(c => [c.key, c.chip, c.warn])) && r.head.includes('They carry fitting tail lights for a 2009 Honda Accord.'), r.head);
  }
  check(T('no script errors'), !errors.length, errors);
  await ctx.close();
}

const browser = await chromium.launch();
try {
  await Promise.all(Object.keys(SCREENS).filter(n => !process.env.ONLY || process.env.ONLY === n).map(n => run(browser, n)));
} finally { await browser.close(); }
console.log(fails.length ? `\n${fails.length} FAILED, ${passes} passed` : `\nALL PASS (${passes})`);
process.exit(fails.length ? 1 : 0);
