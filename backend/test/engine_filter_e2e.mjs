/* Browser e2e: narrowing the Cars list by engine (docs/app.js ENGINE,
 * 2026-12-22).
 *   - Filters -> Engine appears only with exactly one model picked that comes
 *     with two engines or more; picking one leaves only cars that list it,
 *     counts in the Filters badge, says how many list none, names the engine
 *     on every tile, holds through a sort and with the Years, and resets with
 *     the model or the make
 *   - the search box: "tacoma 2.7" and Enter, "toyota 2.7", an engine the
 *     model does not have, the plain model takes the engine away again
 *   - #cars=Make|Model|||2.7, also when the extras (which hold the engines)
 *     come in after the cars; an engine nobody has leaves a note
 *   - the watch strip says its watch covers every engine; sharing the list
 *     shares the engine
 *   - Pro: counts in the options, as for Make, Model and Trim
 *   - without the extras file: no Engine control, no engine rows, no errors
 *   - the time a search takes over the whole country (Pro, "Any distance")
 *   - the reader's own search, "tacoma 2.7", while one is near Salt Lake City
 * The model is picked from the published scan in docs/data (the most cars in
 * range, some of them without an engine), and what must be listed is worked
 * out here from the engine texts, apart from the code under test. With no such
 * model the run SKIPS and exits 2 (not a pass). SHOTS=<dir> also saves phone
 * screenshots of the reader's search.
 * Run: node backend/test/engine_filter_e2e.mjs   (Playwright pre-installed) */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DOCS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
// The extras as served: 'on', 'off' (404 and no extras in the shards), or a
// promise the whole-country file waits for.
let extras = 'on', shards = true;
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  if (!shards && /\/data\/inv\//.test(p)) { res.writeHead(404); res.end(); return; }   // the full-file path
  if (/\/data\/vehicle_extras\.json$/.test(p)) {
    if (extras === 'off') { res.writeHead(404); res.end(); return; }
    if (extras !== 'on') await extras;
  }
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

let fails = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + (typeof d === 'string' ? d : JSON.stringify(d))}`); if (!ok) fails++; };
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const browser = await chromium.launch();
const errors = [];
async function open(hash = '', { pro = false, scale = 1 } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.addInitScript(({ pro }) => {
    localStorage.setItem('jh_honesty_ack', '1');
    localStorage.setItem('ys_app_promo', '1');
    localStorage.setItem('jh_zip_coords', JSON.stringify({ '84101': { lat: 40.7557, lng: -111.8967 } }));   // Salt Lake City
    localStorage.setItem('jh_zip', '84101');
    if (pro) { localStorage.setItem('jh_pro', '1'); localStorage.setItem('jh_pro_source', 'account'); }
    window.__shared = [];
    navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); };
    const mm = window.matchMedia.bind(window);   // a phone: the share sheet, not the clipboard
    window.matchMedia = (q) => (q === '(pointer: coarse)' ? { matches: true, addEventListener() {}, addListener() {} } : mm(q));
  }, { pro });
  await page.goto(BASE + hash, { waitUntil: 'domcontentloaded' });
  return page;
}
const ready = (page) => page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded
  && !(typeof _inv !== 'undefined' && _inv && !liveComplete && invViewPending())
  && document.querySelector('#live-grid .car-card'), null, { timeout: 180000 });
const state = (page) => page.evaluate(() => {
  const sel = document.getElementById('live-filter-engine'), wrap = document.getElementById('live-filter-engine-wrap');
  const note = document.getElementById('live-filter-engine-note'), sn = document.getElementById('car-search-note');
  const cars = getFilteredLive();
  return {
    make: document.getElementById('live-filter-make').value, models: [...selectedModels],
    shown: !wrap.hidden && getComputedStyle(wrap).display !== 'none',
    value: sel.value, picked: sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '',
    options: [...sel.options].map(o => o.textContent), values: [...sel.options].map(o => o.value),
    note: note.hidden ? '' : note.textContent,
    filters: document.getElementById('live-filter-count').textContent,
    n: cars.length, texts: cars.map(v => { const ex = extrasFor(v); return (ex && ex[extraIdx.engine]) || ''; }),
    tiles: [...document.querySelectorAll('#live-grid > .car-tile[data-vkey]')].map(c => ({ spec: (c.querySelector('.tile-spec') || {}).textContent || '', key: c.dataset.vkey })),
    box: document.getElementById('car-search-input').value, searchNote: sn.hidden ? '' : sn.textContent.replace(/\s+/g, ' ').trim(),
    years: document.getElementById('live-filter-year-min').value + '-' + document.getElementById('live-filter-year-max').value,
    strip: ((document.querySelector('#live-grid .watch-strip') || {}).innerText || '').replace(/\s+/g, ' '),
  };
});
const suggest = (page) => page.evaluate(() => ({
  rows: [...document.querySelectorAll('#car-search-suggest .compare-suggest-item')].map(e => e.querySelector('span').textContent.replace(/\s+/g, ' ').trim()),
  said: [...document.querySelectorAll('#car-search-suggest .compare-suggest-empty')].map(e => e.textContent.replace(/\s+/g, ' ').trim()).join(' | '),
}));
const typeIn = async (page, text) => {
  await page.click('#car-search-input');
  await page.fill('#car-search-input', '');
  await page.type('#car-search-input', text, { delay: 15 });
  await page.waitForTimeout(150);
};
const setModels = async (page, make, models) => {
  await page.selectOption('#live-filter-make', make);
  await page.click('#live-filter-model-btn');
  // The list is drawn again after every tap: one at a time, by name.
  for (let i = 0; i < 20; i++) {
    const next = await page.evaluate((want) => { const cb = [...document.querySelectorAll('#live-filter-model-list input[data-model]')].find(x => x.checked !== want.includes(x.dataset.model)); return cb ? cb.dataset.model : null; }, models);
    if (next === null) break;
    await page.click(`#live-filter-model-list input[data-model="${next.replace(/"/g, '\\"')}"]`);
  }
  await page.click('#live-filter-model-done');
  await page.waitForTimeout(300);
};
const shot = async (page, name) => { if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') }); };

let skipped = '';
try {
  let page = await open();
  await ready(page);
  // Each model in range with the engine texts of its cars.
  const lot = await page.evaluate(() => {
    const m = new Map();
    for (const v of _scopedVehicles) {
      if (!v.make || isNoPickModel(v.make, v.model) || yardDormant(v.location)) continue;
      const k = v.make + '|' + canonicalModel(v.make, v.model), ex = extrasFor(v);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push([v.year, (ex && ex[extraIdx.engine]) || '']);
    }
    return [...m];
  });
  // Read here on its own: size and cylinders as the texts begin.
  const read = (t) => ({ l: ((/^(\d+\.\d)L/.exec(t) || [])[1] || '').replace(/^0\.0$/, ''), c: +(/(\d+)-?cyl/i.exec(t) || [])[1] || 0 });
  const models = lot.map(([k, cars]) => {
    const [make, model] = k.split('|'), by = new Map();
    for (const [, t] of cars) { const { l } = read(t); if (l) by.set(l, (by.get(l) || 0) + 1); }
    return { make, model, cars, by, plain: !cars.some(([, t]) => /diesel|electric/i.test(t)) };
  });
  const fit = models.filter(m => m.plain && m.by.size >= 2 && /^[\w -]+$/.test(m.model));
  const sizeOf = (m) => [...m.by].sort((a, b) => a[1] - b[1]).map(x => x[0]).find(l => m.by.get(l) >= 2) || '';
  const silent = (m) => m.cars.some(([, t]) => !read(t).l);
  fit.sort((a, b) => silent(b) - silent(a) || b.cars.length - a.cars.length);
  const M = fit.find(m => sizeOf(m));
  if (!M) { skipped = `no model with two engines in range (${models.length} models)`; throw new Error('SKIP'); }
  const S = sizeOf(M);
  // The size's cylinder count, and the cars that could be one for all they say.
  const cyls = M.cars.map(([, t]) => read(t)).filter(p => p.l === S && p.c).map(p => p.c), C = cyls.sort((a, b) => cyls.filter(x => x === b).length - cyls.filter(x => x === a).length)[0] || 0;
  const LABEL = `${S}L${C ? ` ${C}-cyl` : ''}`;
  const yes = M.cars.filter(([, t]) => read(t).l === S).length;
  const open_ = M.cars.filter(([, t]) => { const p = read(t); return !p.l && (!p.c || !C || p.c === C); }).length;
  const one = models.find(m => m.make === M.make && m.by.size === 1 && m.cars.length >= 3 && m.plain && /^[\w -]+$/.test(m.model));
  console.log(`model under test: ${M.make} ${M.model}, ${M.cars.length} in range: ${[...M.by].map(([l, n]) => `${l}L ${n}`).join(', ')}; ${open_} could be a ${LABEL} but do not say`);

  // 1. The control
  check('no Engine choice with no model picked', !(await state(page)).shown);
  await page.click('#live-filter-toggle');
  await page.selectOption('#live-filter-make', M.make);
  await page.waitForTimeout(200);
  check('...nor with only a make', !(await state(page)).shown);
  if (one) {
    await setModels(page, one.make, [one.model]);
    const s = await state(page);
    check(`...nor for a model with one engine (${one.model}); its tiles with a photo carry no line`, !s.shown, s.options);
  } else console.log(`SKIP  no ${M.make} with a single engine in range`);
  await setModels(page, M.make, [M.model]);
  const a = await state(page);
  check(`one model with several engines (${M.model}): the Engine choice is there`, a.shown, a.options);
  check(`"Any engine" first, then ${LABEL} among the sizes, small to large`, a.options[0] === 'Any engine' && a.options.includes(LABEL)
    && [...M.by.keys()].every(l => a.options.some(o => o.startsWith(l + 'L')))
    && (() => { const z = a.options.filter(o => /^\d/.test(o)).map(parseFloat); return z.every((x, i) => !i || x >= z[i - 1]); })(), a.options);
  check('free: no car counts in the options', a.options.every(o => !/\(\d+\)/.test(o)), a.options);
  check(`the list is every ${M.model} in range`, a.n === M.cars.length && a.note === '' && a.filters === '2', { n: a.n, want: M.cars.length, note: a.note, filters: a.filters });
  // Every tile names its engine, with a photo or without.
  const named = await page.evaluate(() => [...document.querySelectorAll('#live-grid > .car-tile[data-vkey]')].map(c => {
    const v = liveInventory.find(x => vehicleKey(x) === c.dataset.vkey), ex = extrasFor(v), spec = c.querySelector('.tile-spec');
    return { size: (/^(\d+\.\d)L/.exec((ex && ex[extraIdx.engine]) || '') || [])[1] || '', spec: spec.textContent, seen: spec.getBoundingClientRect().height > 0, photo: !!c.querySelector('img') };
  }));
  check('every tile names its car\u2019s engine, beside a photo too', named.length > 0 && named.every(t => !t.size || t.size === '0.0' || (t.spec.includes(t.size + 'L') && t.seen)) , named.filter(t => t.size && !t.spec.includes(t.size + 'L')).slice(0, 4));

  // 2. Pick one
  await page.selectOption('#live-filter-engine', { label: LABEL });
  await page.waitForTimeout(300);
  const b = await state(page);
  check(`${LABEL}: only cars that list a ${S}`, b.n > 0 && b.texts.every(t => read(t).l === S), b.texts.filter(t => read(t).l !== S).slice(0, 5));
  check(`${LABEL}: every one of them in range`, b.n === yes, `${b.n} listed, ${yes} expected`);
  check('it counts in the Filters badge (make, model, engine = 3)', b.filters === '3', b.filters);
  check(open_ ? 'the note says how many do not list their engine and are not shown' : 'every car lists an engine: no note',
    open_ ? new RegExp(`^${open_.toLocaleString('en-US')} ${esc(M.model)}s? (does not list its|do not list their) engine and (is|are) not shown\\.$`).test(b.note) : b.note === '', b.note);
  check('the search box shows it', b.box === `${M.make} ${M.model} \u00b7 ${LABEL}`, b.box);
  check('the watch strip says its watch covers every engine', b.strip.includes(`It covers every engine, not just the ${LABEL}.`), b.strip);
  await page.selectOption('#live-sort', 'year-desc');
  await page.waitForTimeout(300);
  const c = await state(page);
  check('it holds through a sort', c.value === b.value && c.n === b.n, { v: c.value, n: c.n });
  const years = M.cars.filter(([, t]) => read(t).l === S).map(x => x[0]).filter(Boolean).sort(), Y = years[Math.floor(years.length / 2)];
  await page.evaluate((y) => { setYearRange(y, y); renderLive(); }, Y);
  const d = await state(page), wantY = M.cars.filter(([y, t]) => y === Y && read(t).l === S).length;
  check(`with the Years filter (${Y}): both hold`, d.n === wantY && d.value === b.value && d.box === `${Y} ${M.make} ${M.model} \u00b7 ${LABEL}`, { n: d.n, want: wantY, box: d.box });
  await page.evaluate(() => { setYearRange(null, null); renderLive(); });

  // 3. Resets
  const other = models.filter(m => m.make === M.make && m !== M).sort((x, y) => y.cars.length - x.cars.length)[0];
  if (other) {
    await setModels(page, M.make, [M.model, other.model]);
    check('two models: no Engine choice, and it does not narrow', !(await state(page)).shown && (await state(page)).filters === '2', await state(page).then(s => [s.shown, s.filters]));
    await setModels(page, M.make, [M.model]);
    const r = await state(page);
    check('back to one model: any engine again', r.value === '' && r.n === M.cars.length, [r.value, r.n]);
  } else console.log(`SKIP  one ${M.make} model in range`);
  await page.selectOption('#live-filter-engine', { label: LABEL });
  await page.selectOption('#live-filter-make', '');
  await setModels(page, M.make, [M.model]);
  const r2 = await state(page);
  check('a make change drops it', r2.value === '' && r2.n === M.cars.length, [r2.value, r2.n]);
  await page.close();

  // 4. The search box
  page = await open();
  await ready(page);
  const q = `${M.model} ${S}`.toLowerCase(), ROW = `${M.make} ${M.model} \u00b7 ${LABEL}`;
  await typeIn(page, q);
  let sg = await suggest(page);
  check(`"${q}" offers ${ROW}`, sg.rows[0] === ROW && !sg.said, sg);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const e1 = await state(page);
  check('Enter shows those cars', e1.make === M.make && e1.models.join() === M.model && e1.n === yes && e1.texts.every(t => read(t).l === S) && e1.box === ROW, { n: e1.n, want: yes, box: e1.box });
  // Sharing it
  const btn = await page.$('#live-grid .list-share-btn');
  check('the list can be shared', !!btn);
  if (btn) {
    await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.waitForTimeout(500);
    const sh = await page.evaluate(() => window.__shared.slice());
    const url = sh.length ? new URL(sh[0].url) : null;
    check('the shared link and words name the engine', !!url && decodeURIComponent(url.hash) === `#cars=${M.make}|${M.model}|||${S}L` && sh[0].text.includes(`${yes} ${ROW} `), sh);
    if (url) {
      const p2 = await open(url.search + url.hash);
      await ready(p2);
      await p2.waitForFunction((m) => selectedModels.has(m), M.model, { timeout: 30000 }).catch(() => {});
      await p2.waitForTimeout(400);
      const s2 = await state(p2);
      check('...and opening it shows the same cars', s2.n === yes && s2.box === ROW && s2.value === e1.value, { n: s2.n, box: s2.box, value: s2.value });
      await p2.close();
    }
  }
  await typeIn(page, `${M.model} 9.9`.toLowerCase());
  sg = await suggest(page);
  check('an engine it never had: said, and the model with any engine offered', sg.said.startsWith(`No ${M.make} ${M.model} 9.9L within`) && sg.rows[0] === `${M.make} ${M.model} \u00b7 any engine`, sg);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  check('...Enter does not pick that for them', (await state(page)).n === yes, (await state(page)).n);
  await typeIn(page, M.model.toLowerCase());
  sg = await suggest(page);
  check('the model alone offers no engine row', sg.rows.length > 0 && !sg.rows.some(r => /\dL|-cyl/.test(r)), sg.rows);
  await page.click(`#car-search-suggest .compare-suggest-item >> nth=${sg.rows.indexOf(`${M.make} ${M.model}`)}`);
  await page.waitForTimeout(300);
  const e2 = await state(page);
  check('...and picking it takes the engine away', e2.value === '' && e2.n === M.cars.length, { value: e2.value, n: e2.n });
  await typeIn(page, `${M.make} ${S}`.toLowerCase());
  sg = await suggest(page);
  const withS = models.filter(m => m.make === M.make && m.by.has(S));
  check(`"${M.make} ${S}" lists the models that come with one`, sg.rows.length === Math.min(6, withS.length) && sg.rows.every(r => withS.some(m => r.startsWith(`${m.make} ${m.model}`))), { rows: sg.rows, want: withS.map(m => m.model) });
  await typeIn(page, S);
  sg = await suggest(page);
  check('an engine alone: asks for the car', sg.rows.length > 0 || /Now the make or model/.test(sg.said), sg);
  await page.close();

  // 5. Links
  page = await open(`#cars=${encodeURIComponent(M.make)}|${encodeURIComponent(M.model)}|||${S}`);
  await ready(page);
  await page.waitForFunction((m) => selectedModels.has(m), M.model, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  const l1 = await state(page);
  check(`#cars=${M.make}|${M.model}|||${S}`, l1.n === yes && l1.box === ROW, { n: l1.n, box: l1.box });
  await page.close();
  page = await open(`#cars=${encodeURIComponent(M.make)}|${encodeURIComponent(M.model)}|||9.9`);
  await ready(page);
  await page.waitForFunction((m) => selectedModels.has(m), M.model, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  const l2 = await state(page);
  check('a link with an engine nobody has: the model, and a note', l2.n === M.cars.length && l2.value === '' && l2.searchNote.startsWith(`No ${M.make} ${M.model} 9.9L within`) && l2.searchNote.includes(`Showing every ${M.make} ${M.model} near you.`), { n: l2.n, note: l2.searchNote });
  await page.close();
  // The engines come in after the cars (the full-file path).
  let release; extras = new Promise(r => { release = r; }); shards = false;
  page = await open(`#cars=${encodeURIComponent(M.make)}|${encodeURIComponent(M.model)}|||${S}`);
  await ready(page);
  await page.waitForFunction((m) => selectedModels.has(m), M.model, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  const w1 = await page.evaluate(() => ({ extras: !!vehicleExtras, n: getFilteredLive().length, chosen: liveEngineId() }));
  check('before the engines are in: the cars, the choice kept', !w1.extras && w1.n === M.cars.length && w1.chosen === S, w1);
  await typeIn(page, q);
  sg = await suggest(page);
  check('...and the search box still answers with the model', sg.rows.includes(`${M.make} ${M.model}`), sg);
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.activeElement.blur());
  release();
  await page.waitForFunction(() => !!vehicleExtras, null, { timeout: 90000 });
  await page.waitForTimeout(400);
  const w2 = await state(page);
  check('...once they are, the list narrows by itself', w2.n === yes && w2.texts.every(t => read(t).l === S) && w2.shown, { n: w2.n, want: yes });
  await page.close();

  // 6. No extras at all
  extras = 'off';
  page = await open(`#cars=${encodeURIComponent(M.make)}|${encodeURIComponent(M.model)}`);
  await ready(page);
  await page.waitForFunction((m) => selectedModels.has(m), M.model, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  const x1 = await state(page);
  check('no extras: the model\u2019s cars, no Engine choice, no engine on the tiles', x1.n === M.cars.length && !x1.shown && x1.tiles.every(t => t.spec === ''), { n: x1.n, shown: x1.shown });
  await typeIn(page, q);
  sg = await suggest(page);
  check('...the box finds the model and says the size is left out', sg.rows.includes(`${M.make} ${M.model}`) && sg.said.includes(S), sg);
  await page.close();
  extras = 'on'; shards = true;

  // 7. The search that asked for this: "tacoma 2.7"
  const T = models.find(m => m.model === 'Tacoma' && m.by.has('2.7') && m.by.size > 1);
  if (T) {
    page = await open('', { scale: 2 });
    await ready(page);
    await typeIn(page, 'tacoma 2.7');
    sg = await suggest(page);
    check('"tacoma 2.7" near Salt Lake City', /^Toyota Tacoma \u00b7 2\.7L( 4-cyl)?$/.test(sg.rows[0]), sg);
    await shot(page, '1-search');
    await page.click('#car-search-suggest .compare-suggest-item >> nth=0');
    await page.waitForTimeout(600);
    const t1 = await state(page);
    check('...lists the 2.7s and nothing else', t1.n === T.by.get('2.7') && t1.texts.every(t => read(t).l === '2.7') && t1.tiles.every(t => t.spec.includes('2.7L')), { n: t1.n, want: T.by.get('2.7'), tiles: t1.tiles });
    await shot(page, '2-list');
    await page.click('#live-filter-toggle');
    await page.evaluate(() => document.getElementById('live-filter-engine-wrap').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    await shot(page, '3-filters');
    await page.click('#live-filter-toggle');
    await typeIn(page, 'tacoma 5.7');
    await shot(page, '4-none');
    await page.close();
  } else console.log('SKIP  no 2.7 Tacoma beside another in range');

  // 8. Pro
  page = await open('', { pro: true });
  await ready(page);
  await page.click('#live-filter-toggle');
  await setModels(page, M.make, [M.model]);
  const p1 = await state(page);
  check(`Pro: the options carry car counts (${LABEL} (${yes}))`, p1.options.includes(`${LABEL} (${yes})`), p1.options);
  // The whole country: the slowest it gets.
  await page.evaluate(() => { const s = document.getElementById('live-radius'); s.value = [...s.options].find(o => /any/i.test(o.textContent)).value; s.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForFunction(() => liveComplete && _scopedVehicles.length === liveInventory.length, null, { timeout: 180000 });
  await page.waitForTimeout(500);
  const ms = await page.evaluate(() => {
    const input = document.getElementById('car-search-input'), out = {};
    const time = (name, f) => { const t = performance.now(); f(); out[name] = Math.round(performance.now() - t); };
    // The names in the box's index, as before engines; then the engines.
    _csIndex = null; time('names', carSearchIndex);
    input.value = 'ford'; time('ford', carSearchRender);
    for (const t of ['ford 5.0', 'ford 5.4', 'tacoma 2.7', 'chevy diesel']) { input.value = t; time(t, carSearchRender); }
    carSearchHide(); input.value = '';
    time('list', () => { carSearchSetFilter('Ford', 'F-150'); renderLive(); });
    return { ...out, cars: _scopedVehicles.length };
  });
  console.log('time in ms: ' + JSON.stringify(ms));
  check('a search over every car in the country answers within a second here', Object.entries(ms).every(([k, v]) => ['cars', 'list', 'names'].includes(k) || v < 1000), ms);
  await page.close();
} catch (e) {
  if (e.message !== 'SKIP') { fails++; console.log('FAIL  ' + (e.stack || e)); }
} finally {
  await browser.close();
  server.close();
}
check('no page errors', !errors.length, errors.join(' | '));
if (skipped) { console.log('SKIPPED: ' + skipped); process.exit(2); }
console.log(fails ? `\n${fails} FAILURES` : '\nALL PASS');
process.exit(fails ? 1 : 0);
