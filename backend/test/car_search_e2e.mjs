/* Browser e2e: the Cars-tab car search and the #cars= deep link
 * (docs/app.js CAR SEARCH, 2026-11-12, from the r/XTerra feedback).
 *   - type "xterra", pick the suggestion: the list shows only Nissan
 *     Xterras, and the Cars filters hold exactly what Filters -> Make ->
 *     Model would (same cars, same order, same stats bar, same sort)
 *   - Enter with one clear match picks it; spelling variants suggest the
 *     right model ("4 runner", "f150", "cr v")
 *   - the clear control resets make + model
 *   - years in the box ("2002 tacoma", "tacoma 99-04"): that year's cars, every
 *     year in one more tap, a plain "none" with the watch, words left out
 *   - the box sits above the fold at 390x844 once a zip is set
 *   - a part in the text ("2002 tacoma tail light"): one tap or Enter opens the
 *     Parts tab with the car, the year and the part filled in and its results;
 *     the Cars list stays as it was; words nobody knows offer no part
 *   - #cars=Nissan|Xterra|2005-2015 (with utm params) opens with the
 *     filters applied; with no zip yet, they apply once one is entered;
 *     an unknown model leaves every car listed and the box prefilled
 * Serves docs/ locally; the inventory is the published scan in docs/data.
 * Run: node backend/test/car_search_e2e.mjs   (Playwright pre-installed) */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DOCS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

let fails = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + d}`); if (!ok) fails++; };
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)} want ${JSON.stringify(want)}`);

const browser = await chromium.launch();
const errors = [];
async function open(hash = '', { zip = true, pro = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.addInitScript(({ zip, pro }) => {
    localStorage.setItem('jh_honesty_ack', '1');
    localStorage.setItem('ys_app_promo', '1');
    // The zip's coordinates are cached either way (no geocoder offline);
    // without jh_zip the visitor has no location yet and sees the banner.
    localStorage.setItem('jh_zip_coords', JSON.stringify({ '95112': { lat: 37.3485, lng: -121.8863 } }));
    if (zip) localStorage.setItem('jh_zip', '95112');
    if (pro) { localStorage.setItem('jh_pro', '1'); localStorage.setItem('jh_pro_source', 'account'); }
  }, { zip, pro });
  await page.goto(BASE + hash, { waitUntil: 'domcontentloaded' });
  return page;
}
const ready = (page) => page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded
  && !(typeof _inv !== 'undefined' && _inv && !liveComplete && invViewPending())
  && document.querySelector('#live-grid .car-card'), null, { timeout: 180000 });
// What is on screen: the filter state, the cars listed, the stats bar.
const state = (page) => page.evaluate(() => {
  const cards = [...document.querySelectorAll('#live-grid .car-card[data-vkey]')].map(c => c.dataset.vkey);
  const cars = cards.map(k => liveInventory.find(v => vehicleKey(v) === k)).filter(Boolean);
  return {
    make: document.getElementById('live-filter-make').value,
    models: [...selectedModels],
    yrMin: document.getElementById('live-filter-year-min').value,
    yrMax: document.getElementById('live-filter-year-max').value,
    sort: document.getElementById('live-sort').value,
    box: document.getElementById('car-search-input').value,
    note: document.getElementById('car-search-note').hidden ? '' : document.getElementById('car-search-note').textContent,
    stats: document.getElementById('live-stats-bar').innerText.replace(/\s+/g, ' '),
    modelBtn: document.getElementById('live-filter-model-btn').textContent,
    filterCount: document.getElementById('live-filter-count').textContent,
    n: getFilteredLive().length,
    order: getFilteredLive().slice(0, 60).map(v => vehicleKey(v)),
    cards: cards.length,
    notXterra: cars.filter(v => !(v.make === 'Nissan' && canonicalModel(v.make, v.model) === 'Xterra')).length,
    years: cars.map(v => v.year),
    href: location.href,
  };
});
const suggestions = (page) => page.evaluate(() => [...document.querySelectorAll('#car-search-suggest .compare-suggest-item')]
  .map(e => e.querySelector('span').textContent.replace(/\s+/g, ' ').trim()));
const boxTextOf = (page) => page.evaluate(() => document.getElementById('car-search-suggest').innerText.replace(/\s+/g, ' ').trim());
const typeIn = async (page, text) => {
  await page.click('#car-search-input');
  await page.fill('#car-search-input', '');
  await page.type('#car-search-input', text, { delay: 20 });
  await page.waitForTimeout(150);
};

try {
  // 1. type "xterra" -> pick -> only Nissan Xterras
  let page = await open();
  await ready(page);
  const before = await state(page);
  const fold = await page.evaluate(() => {
    const r = document.getElementById('car-search-input').getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, vh: innerHeight };
  });
  check('search box is above the fold at 390x844 with a zip set', fold.top >= 0 && fold.bottom <= fold.vh, JSON.stringify(fold));
  await typeIn(page, 'xterra');
  const sx = await suggestions(page);
  check('"xterra" suggests Nissan Xterra first', sx[0] === 'Nissan Xterra', JSON.stringify(sx));
  check('free: no car counts in suggestions (counts are Pro, as in the Make/Model lists)', await page.evaluate(() => !document.querySelector('#car-search-suggest .csi-count')));
  check('free: default sort is FREE_DEFAULT_SORT', before.sort === await page.evaluate(() => FREE_DEFAULT_SORT), before.sort);
  await page.click('#car-search-suggest .compare-suggest-item >> nth=0');
  await page.waitForTimeout(300);
  const picked = await state(page);
  check('pick sets Make = Nissan and Model = Xterra', picked.make === 'Nissan' && picked.models.join() === 'Xterra', JSON.stringify(picked.models));
  check('the list shows only Nissan Xterras', picked.cards > 0 && picked.notXterra === 0, `${picked.cards} cards, ${picked.notXterra} not Xterra`);
  check('the stats bar counts the Xterras', new RegExp(`\\b${picked.n.toLocaleString('en-US')}\\b`).test(picked.stats) && picked.n < before.n, picked.stats);
  check('the box shows the pick', picked.box === 'Nissan Xterra', picked.box);
  check('Filters shows the same pick (model button, filter count)', picked.modelBtn === 'Xterra' && picked.filterCount === '2', `${picked.modelBtn} / ${picked.filterCount}`);
  check('sort unchanged by the pick', picked.sort === before.sort, `${before.sort} -> ${picked.sort}`);
  check('suggestion list closed after the pick', await page.evaluate(() => document.getElementById('car-search-suggest').style.display === 'none'));

  // Same result as Filters -> Make -> Model, in a fresh page.
  const viaFilters = await open();
  await ready(viaFilters);
  await viaFilters.click('#live-filter-toggle');
  await viaFilters.selectOption('#live-filter-make', 'Nissan');
  await viaFilters.click('#live-filter-model-btn');
  await viaFilters.check('#live-filter-model-list input[data-model="Xterra"]');
  await viaFilters.click('#live-filter-model-done');
  await viaFilters.waitForTimeout(300);
  const f = await state(viaFilters);
  check('identical to Filters -> Make -> Model: same cars, same order, same stats', f.n === picked.n && JSON.stringify(f.order) === JSON.stringify(picked.order) && f.stats === picked.stats,
    `filters ${f.n} / search ${picked.n}`);
  check('Filters -> Make -> Model updates the search box too', f.box === 'Nissan Xterra', f.box);
  await viaFilters.close();

  // 2. clear resets make + model
  await page.click('#car-search-clear');
  await page.waitForTimeout(300);
  const cleared = await state(page);
  check('clear resets make + model and lists every car again', cleared.make === '' && cleared.models.length === 0 && cleared.n === before.n && cleared.box === '', JSON.stringify({ make: cleared.make, n: cleared.n, was: before.n }));
  check('clear control hidden once empty', await page.evaluate(() => document.getElementById('car-search-clear').hidden));

  // 3. Enter with one clear match picks it; spelling variants
  await typeIn(page, 'xterra');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const entered = await state(page);
  check('Enter on "xterra" picks Nissan Xterra', entered.make === 'Nissan' && entered.models.join() === 'Xterra' && entered.notXterra === 0, JSON.stringify(entered.models));
  for (const [q, want] of [['4 runner', 'Toyota 4Runner'], ['4runner', 'Toyota 4Runner'], ['f150', 'Ford F-150'], ['f-150', 'Ford F-150'], ['cr v', 'Honda CR-V'], ['XTERRA', 'Nissan Xterra']]) {
    await typeIn(page, q);
    const s = await suggestions(page);
    check(`"${q}" suggests ${want} first`, s[0] === want, JSON.stringify(s.slice(0, 4)));
  }
  await typeIn(page, 'qqqzzz');
  check('no match: an honest empty row, no suggestions', (await suggestions(page)).length === 0
    && await page.evaluate(() => /No car called .qqqzzz. within 100.*Parts tab/.test(document.getElementById('car-search-suggest').textContent)));
  await page.keyboard.press('Escape');
  // Arrow keys + Enter pick the highlighted one.
  await typeIn(page, 'nissan');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const second = (await suggestions(page))[1];
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const arrowed = await state(page);
  check('ArrowDown + Enter picks the highlighted suggestion', second && arrowed.box === second, `${second} / ${arrowed.box}`);
  await page.close();

  // 3b. years in the box (2026-12-22): "2002 tacoma" used to answer "No BMW
  // 2002". The car and its years come from the data, so this never goes stale.
  page = await open();
  await ready(page);
  const Y = await page.evaluate(() => {
    const by = new Map();
    for (const v of _scopedVehicles) {
      if (!v.year || v.year < 1990 || !/^[A-Za-z]{4,}$/.test(v.model || '') || isNoPickModel(v.make, v.model)) continue;
      const k = v.make + '|' + canonicalModel(v.make, v.model);
      const m = by.get(k) || new Map(); m.set(v.year, (m.get(v.year) || 0) + 1); by.set(k, m);
    }
    for (const [k, m] of [...by].sort((a, b) => b[1].size - a[1].size)) {
      const [make, model] = k.split('|');
      const r = carSearchMatch(carSearchIndex(), model, 8);
      if (r.length !== 1 || r[0].model !== model || carSearchTrimMatch(carSearchIndex(), model, 4).length) continue;
      const ys = [...m.keys()].sort((a, b) => a - b), gap = ys.find((y, i) => i && y - ys[i - 1] > 1);
      if (ys.length < 4) continue;
      return { make, model, year: ys[1], n: m.get(ys[1]), from: ys[1], to: ys[2], nRange: [...m].filter(([y]) => y >= ys[1] && y <= ys[2]).reduce((n, [, c]) => n + c, 0),
        all: [...m.values()].reduce((a, b) => a + b, 0), none: gap ? gap - 1 : ys[0] - 1 };
    }
    return null;
  });
  check('a model near with several years', !!Y, JSON.stringify(Y));
  const boxText = () => page.evaluate(() => document.getElementById('car-search-suggest').innerText.replace(/\s+/g, ' ').trim());
  await typeIn(page, `${Y.year} ${Y.model.toLowerCase()}`);
  same(`"${Y.year} ${Y.model.toLowerCase()}": that year, then every year`, await suggestions(page), [`${Y.year} ${Y.make} ${Y.model}`, `${Y.make} ${Y.model} · every year`]);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const y1 = await state(page);
  check('Enter lists only that year\'s cars', y1.make === Y.make && y1.models.join() === Y.model && y1.yrMin === String(Y.year) && y1.yrMax === String(Y.year) && y1.years.every(y => y === Y.year) && y1.n === Y.n, JSON.stringify({ ...y1, order: 0, want: Y }));
  check('the box and the Filters badge say so', y1.box === `${Y.year} ${Y.make} ${Y.model}` && y1.filterCount === '3', `${y1.box} / ${y1.filterCount}`);
  await page.click('#car-search-input');
  await page.waitForTimeout(150);
  same('tapping the box again offers every year in one tap', await suggestions(page), [`${Y.year} ${Y.make} ${Y.model}`, `${Y.make} ${Y.model} · every year`]);
  await page.click('#car-search-suggest .compare-suggest-item >> nth=1');
  await page.waitForTimeout(300);
  const y2 = await state(page);
  check('every year: the years are off, the car stays', y2.yrMin === '' && y2.yrMax === '' && y2.models.join() === Y.model && y2.n === Y.all && y2.box === `${Y.make} ${Y.model}`, JSON.stringify({ n: y2.n, want: Y.all, box: y2.box }));
  await typeIn(page, `${Y.model.toLowerCase()} ${Y.from}-${String(Y.to).slice(2)}`);
  same('a range, two digits at the end', (await suggestions(page))[0], `${Y.from}–${Y.to} ${Y.make} ${Y.model}`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const y3 = await state(page);
  check('the range is set in Filters', y3.yrMin === String(Y.from) && y3.yrMax === String(Y.to) && y3.n === Y.nRange, JSON.stringify({ lo: y3.yrMin, hi: y3.yrMax, n: y3.n, want: Y.nRange }));
  await typeIn(page, 'xterra');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const y4 = await state(page);
  check('the next search without years drops the years of the last one', y4.yrMin === '' && y4.yrMax === '' && y4.box === 'Nissan Xterra', JSON.stringify([y4.yrMin, y4.yrMax, y4.box]));
  await typeIn(page, `${Y.year} ${Y.model.toLowerCase()}`);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  await page.click('#car-search-clear');
  await page.waitForTimeout(300);
  const y5 = await state(page);
  check('clear takes the years away too: every car again', y5.make === '' && y5.yrMin === '' && y5.yrMax === '' && y5.n === before.n, JSON.stringify([y5.make, y5.yrMin, y5.n, before.n]));
  // Years chosen in Filters are the user's own: a search does not touch them.
  await page.evaluate((y) => { const e = document.getElementById('live-filter-year-min'); e.value = String(y); e.dispatchEvent(new Event('change', { bubbles: true })); }, Y.year);
  await typeIn(page, Y.model.toLowerCase());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const y6 = await state(page);
  check('a From year set in Filters stays, and the box shows it', y6.yrMin === String(Y.year) && y6.yrMax === '' && y6.box === `${Y.year}+ ${Y.make} ${Y.model}`, JSON.stringify([y6.yrMin, y6.yrMax, y6.box]));
  await page.evaluate(() => { const e = document.getElementById('live-filter-year-min'); e.value = ''; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await typeIn(page, `${Y.none} ${Y.model.toLowerCase()}`);
  const miss = await boxText();
  check('none from that year near: said plainly, a Watch button, every year below', miss.startsWith(`No ${Y.none} ${Y.make} ${Y.model} within 100 mi right now.`)
    && await page.evaluate(() => !!document.querySelector('#car-search-suggest .intent-watch')) && (await suggestions(page)).join() === `${Y.make} ${Y.model} · every year`, miss);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  check('Enter picks nothing then: every year is not what was asked', (await state(page)).box === `${Y.none} ${Y.model.toLowerCase()}`);
  await page.click('#car-search-suggest .intent-watch');
  await page.waitForTimeout(300);
  const w = await page.evaluate(() => JSON.parse(localStorage.getItem('yardscout_watchlist') || '[]'));
  check('the watch carries the year', w.length === 1 && w[0].model === Y.model && w[0].yrMin === Y.none && w[0].yrMax === Y.none, JSON.stringify(w));
  await typeIn(page, `${Y.year} ${Y.model.toLowerCase()}`);
  await typeIn(page, `blue ${Y.model.toLowerCase()} dashboard`);
  const drop = await boxText();
  check('words that name nothing are left out, and it says so', /^.blue dashboard. is left out: this box finds cars by year, make, model and engine\. For a part, use the Parts tab\./.test(drop) && (await suggestions(page))[0] === `${Y.make} ${Y.model}`, drop);
  await typeIn(page, '2004');
  check('a year alone: asks for the car', /^Now the make or model/.test(await boxText()), await boxText());
  await page.close();

  // 3c. a part in the box (2026-12-24): it opens the Parts tab filled in. A
  // car with many near, so its headlights are sure to be found on the lots.
  page = await open();
  await ready(page);
  const P = await page.evaluate(() => {
    const by = new Map();
    for (const v of _scopedVehicles) {
      if (!v.year || v.year < 2000 || v.year > 2014 || !/^[A-Za-z]{4,}$/.test(v.model || '') || isNoPickModel(v.make, v.model)) continue;
      const k = [v.make, canonicalModel(v.make, v.model), v.year].join('|');
      by.set(k, (by.get(k) || 0) + 1);
    }
    for (const [k] of [...by].sort((a, b) => b[1] - a[1])) {
      const [make, model, year] = k.split('|');
      const r = carSearchMatch(carSearchIndex(), model, 8);
      if (r.filter(e => e.tier === 0).length === 1 && r[0].model === model) return { make, model, year: +year };
    }
    return null;
  });
  const own = `${P.year} ${P.make} ${P.model}`;
  const listed = await state(page);
  await page.evaluate(() => { window.__sent = []; const real = sendEvent; sendEvent = (e) => { window.__sent.push(e); return real(e); }; });
  await typeIn(page, `${P.year} ${P.model.toLowerCase()} headlight`);
  const ps = await suggestions(page);
  check(`"${P.year} ${P.model.toLowerCase()} headlight": the part for that car first, the car itself after`, ps[0] === `Headlights for your ${own}` && ps[1] === own, JSON.stringify(ps));
  check('...marked as the Parts tab, nothing "left out"', await page.evaluate(() => document.querySelector('#car-search-suggest .compare-suggest-item .csi-count').textContent === 'Parts tab') && !/left out/.test(await boxTextOf(page)), await boxTextOf(page));
  await page.keyboard.press('Enter');
  const inParts = (pg) => pg.evaluate(() => {
    const v = (id) => document.getElementById(id).value;
    return { tab: (document.querySelector('.tab-content.active') || {}).id, year: v('pf-year'), make: v('pf-make'), model: v('pf-model'), part: v('pf-part'), cards: document.querySelectorAll('#pf-results .pf-row-card').length };
  });
  await page.waitForFunction(() => !!document.querySelector('#pf-results .pf-row-card'), null, { timeout: 60000 }).catch(() => {});
  const pt = await inParts(page);
  check('Enter opens the Parts tab with the car, the year and the part, and searches', pt.tab === 'tab-parts' && pt.make === P.make && pt.model === P.model && pt.year === String(P.year) && /headlight/i.test(pt.part) && pt.cards > 0, JSON.stringify(pt));
  check('counted once as opened from the box', (await page.evaluate(() => window.__sent.filter(e => e === 'pf-link/box').length)) === 1, JSON.stringify(await page.evaluate(() => window.__sent)));
  await page.click('.tab[data-tab="live"]');
  await page.waitForTimeout(300);
  const back = await state(page);
  check('the Cars list is as it was: no filter, the box empty', back.make === '' && back.models.length === 0 && back.n === listed.n && back.box === '', JSON.stringify({ make: back.make, n: back.n, want: listed.n, box: back.box }));
  // Still typing: the car stays first and Enter picks the car.
  await typeIn(page, `${P.model.toLowerCase()} tailg`);
  const ty = await suggestions(page);
  check('a part still being typed comes after the car', ty[0] === `${P.make} ${P.model}` && ty[ty.length - 1] === `Tailgate for your ${P.make} ${P.model}`, JSON.stringify(ty));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check('...and Enter lists the cars', (await state(page)).models.join() === P.model);
  // With the list on that car, a part alone is for it; a tap opens the tab.
  await typeIn(page, 'door');
  const dr = await suggestions(page);
  check('"door" with the list on one car: both doors for it', JSON.stringify(dr) === JSON.stringify([`Front door for your ${P.make} ${P.model}`, `Rear door for your ${P.make} ${P.model}`]), JSON.stringify(dr));
  await page.keyboard.press('Enter');
  check('...Enter picks neither of the two', (await page.evaluate(() => document.querySelector('.tab-content.active').id)) === 'tab-live');
  await page.click('#car-search-suggest .compare-suggest-item >> nth=1');
  await page.waitForFunction(() => document.getElementById('pf-part').value, null, { timeout: 60000 }).catch(() => {});
  const p2 = await inParts(page);
  check('a tap opens the Parts tab for it, with the year it was searched with before', p2.tab === 'tab-parts' && p2.model === P.model && /rear door/i.test(p2.part) && p2.year === String(P.year), JSON.stringify(p2));
  await page.click('.tab[data-tab="live"]');
  await typeIn(page, 'xterra hood');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('pf-model').value === 'Xterra', null, { timeout: 60000 }).catch(() => {});
  const p3 = await inParts(page);
  check('another car, no year typed: the tab asks for it', p3.model === 'Xterra' && /hood/i.test(p3.part) && p3.year === '' && await page.evaluate(() => /Which year is your Xterra/.test(document.querySelector('#tab-parts .pf-car-note').textContent)), JSON.stringify(p3));
  await page.click('.tab[data-tab="live"]');
  await typeIn(page, `${P.model.toLowerCase()} door handle`);
  check('"door handle": no door is offered', !(await suggestions(page)).some(s => /door/i.test(s)) && /.door handle. is left out/.test(await boxTextOf(page)), await boxTextOf(page));
  await page.click('#car-search-clear');
  // A car that is nowhere near keeps its Watch offer under the part.
  const F = await page.evaluate(() => { const near = carSearchIndex();
    const e = (intentNationalIndex() || []).filter(x => x.model && /^[A-Za-z]{5,}$/.test(x.model) && !carSearchNamed(near, x.model).length && !carSearchPart(x.model) && carSearchNamed(intentNationalIndex(), x.model).length === 1).sort((a, b) => b.n - a.n)[0]; return e && { make: e.make, model: e.model }; });
  if (F) {
    await typeIn(page, `${F.model.toLowerCase()} hood`);
    const fs = await suggestions(page), ft = await boxTextOf(page);
    check('a car with none near: the part for it, and the Watch for the car below', fs[0] === `Hood for your ${F.make} ${F.model}` && ft.includes(`No ${F.make} ${F.model} within`) && await page.evaluate(() => !!document.querySelector('#car-search-suggest .intent-watch')), `${JSON.stringify(F)} ${JSON.stringify(fs)} ${ft}`);
  } else console.log('SKIP  a car with none near: every car of the scan has one within range');
  await page.close();

  // 4. deep link with utm params, zip set
  page = await open('?utm_source=reddit&utm_campaign=xterra#cars=Nissan|Xterra|2005-2015');
  await ready(page);
  await page.waitForFunction(() => selectedModels.has('Xterra'), null, { timeout: 30000 });
  await page.waitForTimeout(300);
  const link = await state(page);
  check('#cars=Nissan|Xterra|2005-2015: Make + Model applied', link.make === 'Nissan' && link.models.join() === 'Xterra', JSON.stringify(link.models));
  check('#cars= years applied (2005-2015)', link.yrMin === '2005' && link.yrMax === '2015', `${link.yrMin}-${link.yrMax}`);
  check('the box shows the link\'s years', link.box === '2005–2015 Nissan Xterra', link.box);
  check('#cars= list: only 2005-2015 Nissan Xterras', link.cards > 0 && link.notXterra === 0 && link.years.every(y => y >= 2005 && y <= 2015), JSON.stringify(link.years));
  check('#cars= opens the Cars tab', await page.evaluate(() => document.getElementById('tab-live').classList.contains('active')));
  check('utm params stripped and the hash consumed', !/utm_|#cars=/.test(link.href), link.href);
  check('utm attribution kept', await page.evaluate(() => JSON.parse(localStorage.getItem('ys_utm') || '{}').src === 'reddit'));
  check('#cars= leaves the sort alone', link.sort === before.sort, link.sort);
  // in-app: a #cars= link followed while the app is open
  await page.evaluate(() => { location.hash = '#cars=toyota|4%20runner'; });
  await page.waitForFunction(() => selectedModels.has('4Runner'), null, { timeout: 30000 }).catch(() => {});
  const hc = await state(page);
  check('#cars= while open (hashchange), spelling-insensitive: Toyota 4Runner', hc.make === 'Toyota' && hc.models.join() === '4Runner', JSON.stringify([hc.make, hc.models]));
  await page.close();

  // 5. deep link, no zip yet: banner shows, filters apply once a zip is in
  page = await open('#cars=Nissan|Xterra', { zip: false });
  await page.waitForSelector('#zip-banner-input', { state: 'visible', timeout: 60000 });
  const pre = await state(page);
  check('no zip: the zip banner shows', await page.isVisible('#zip-banner'));
  check('no zip: box prefilled with the link\'s car', pre.box === 'Nissan Xterra', pre.box);
  check('no zip: a note says to enter a zip', /zip/i.test(pre.note), pre.note);
  await page.fill('#zip-banner-input', '95112');
  await page.click('#zip-banner-go');
  await ready(page);
  await page.waitForFunction(() => selectedModels.has('Xterra'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(300);
  const post = await state(page);
  check('zip entered: the link\'s filters apply', post.make === 'Nissan' && post.models.join() === 'Xterra' && post.cards > 0 && post.notXterra === 0, JSON.stringify({ make: post.make, models: post.models, cards: post.cards }));
  check('zip entered: the note is gone', post.note === '', post.note);
  await page.close();

  // 6. unknown model / make: every car, box prefilled, honest note
  for (const h of ['#cars=Nissan|Xtera', '#cars=Zzyzx|Roadster|2001-2003']) {
    page = await open(h);
    await ready(page);
    await page.waitForTimeout(400);
    const u = await state(page);
    check(`${h}: no filter, every car listed`, u.make === '' && u.models.length === 0 && u.n === before.n && u.cards > 0, JSON.stringify({ make: u.make, n: u.n }));
    check(`${h}: box prefilled, note shown`, u.box.length > 0 && /right now/.test(u.note), `${u.box} / ${u.note}`);
    check(`${h}: no year filter left behind`, u.yrMin === '' && u.yrMax === '', `${u.yrMin}-${u.yrMax}`);
    await page.close();
  }

  // 7. Pro: the default sort stays smart-profit; counts in suggestions
  page = await open('', { pro: true });
  await ready(page);
  const proBefore = await state(page);
  await typeIn(page, 'xterra');
  const proSugg = await page.evaluate(() => document.querySelector('#car-search-suggest .csi-count') && document.querySelector('#car-search-suggest .csi-count').textContent);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const proAfter = await state(page);
  check('Pro: suggestion shows a car count', /\d+ cars?/.test(proSugg || ''), proSugg);
  check('Pro: still Pro, default sort smart-profit, unchanged by the pick', await page.evaluate(() => isPro()) && proBefore.sort === 'smart-profit' && proAfter.sort === proBefore.sort, `${proBefore.sort} -> ${proAfter.sort}`);
  check('Pro: only Nissan Xterras', proAfter.notXterra === 0 && proAfter.cards > 0);
  // The Filters panel says what its Make and Model lists hold (2026-11-13).
  {
    const hint = await page.evaluate(() => {
      const w = document.getElementById('live-scope-hint-wrap');
      const before = { hidden: w.hidden, text: w.textContent.trim() };
      const r = document.getElementById('live-radius'); const was = r.value;
      r.value = '50'; r.dispatchEvent(new Event('change', { bubbles: true }));
      const after = w.textContent.trim();
      r.value = was; r.dispatchEvent(new Event('change', { bubbles: true }));
      return { before, after };
    });
    check('Filters: a line says only makes and models within the distance are listed', !hint.before.hidden && /Only makes and models within \d+\smi are listed/.test(hint.before.text), JSON.stringify(hint.before));
    check('…and it follows the distance setting', /within 50\smi/.test(hint.after), hint.after);
  }
  await page.close();

  check('no page errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
