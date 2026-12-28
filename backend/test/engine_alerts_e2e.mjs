/* Browser e2e: watches for one engine (Pro, 2026-12-23).
 *   - the watch form: Engine is off until one model is picked, then lists the
 *     engines that model comes with (models.json "engines"); two models, or
 *     another one, take the choice away; the watch it makes lists only cars
 *     that say that engine, and its row says so
 *   - Edit brings the engine back, also one no longer in the list, and finds
 *     them under the app's own name for a model (Miata); a watch
 *     made before engines existed stays as it is, byte for byte
 *   - the Cars strip: with an engine picked, Watch makes a watch for it, and
 *     the strip no longer says it covers every engine; a watch for one engine
 *     does not pass for one on the model, so the plain list still offers one
 *   - what goes to the account carries the engine
 *   - free: the field is off, the strip's Pro line names the engine and opens
 *     the sheet on it, and the free watch holds the model as before
 * The cars are the published scan in docs/data (Toyota Tacomas around Salt
 * Lake City); what must be listed is worked out here from the engine texts,
 * apart from the code under test. With fewer than two engines among them the
 * run SKIPS and exits 2 (not a pass). SHOTS=<dir> saves phone screenshots.
 * Run: node backend/test/engine_alerts_e2e.mjs   (Playwright pre-installed) */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DOCS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
// The engines as the scan lists them for the form.
const ENGINES = { Toyota: { Tacoma: '2.4:4 2.7:4 3.4:6 3.5:6 4.0:6' }, Mazda: { 'MX-5 Miata': '1.6:4 1.8:4 2.0:4' } };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  if (/\/data\/models\.json$/.test(p)) { res.end(JSON.stringify({ ...JSON.parse(fs.readFileSync(f, 'utf8')), engines: ENGINES })); return; }
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

let fails = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + (typeof d === 'string' ? d : JSON.stringify(d))}`); if (!ok) fails++; };

const WL = 'yardscout_watchlist';
const browser = await chromium.launch();
const errors = [];
async function open(hash = '', { pro = true, watches = null, scale = 1 } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.addInitScript(({ pro, watches, WL }) => {
    localStorage.setItem('jh_honesty_ack', '1');
    localStorage.setItem('ys_app_promo', '1');
    localStorage.setItem('jh_zip_coords', JSON.stringify({ '84101': { lat: 40.7557, lng: -111.8967 } }));   // Salt Lake City
    localStorage.setItem('jh_zip', '84101');
    if (pro) { localStorage.setItem('jh_pro', '1'); localStorage.setItem('jh_pro_source', 'account'); }
    if (watches && !localStorage.getItem(WL)) localStorage.setItem(WL, watches);
  }, { pro, watches, WL });
  await page.goto(BASE + hash, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded
    && !(typeof _inv !== 'undefined' && _inv && !liveComplete && invViewPending())
    && document.querySelector('#live-grid .car-card'), null, { timeout: 180000 });
  return page;
}
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), WL);
const alertsTab = async (page) => { await page.click('.tab[data-tab="alerts"]'); await page.waitForTimeout(300); };
const form = (page) => page.evaluate(() => {
  const s = document.getElementById('alert-engine');
  return { off: s.disabled, value: s.value, options: [...s.options].map(o => o.textContent), seen: s.getBoundingClientRect().height > 0, add: document.getElementById('alert-add-btn').textContent };
});
const rows = (page) => page.evaluate(() => [...document.querySelectorAll('#alert-watchlist .watchlist-item')].map(r => ({
  name: r.querySelector('.wl-name').textContent, detail: r.querySelector('.wl-detail').textContent.replace(/\s+/g, ' '), n: parseInt(r.querySelector('.wl-count').textContent, 10) })));
const strip = (page) => page.evaluate(() => { const s = document.querySelector('#live-grid .watch-strip'); return s ? { text: s.innerText.replace(/\s+/g, ' ').trim(), watching: s.classList.contains('watching'), pro: (s.querySelector('.strip-pro .pro-box-line') || {}).textContent || '' } : null; });
const setFormModels = async (page, models) => {
  await page.click('#alert-model-btn');
  for (let i = 0; i < 10; i++) {   // the list is drawn again after every tap
    const next = await page.evaluate((want) => { const cb = [...document.querySelectorAll('#alert-model-list input[data-model]')].find(x => x.checked !== want.includes(x.dataset.model)); return cb ? cb.dataset.model : null; }, models);
    if (next === null) break;
    await page.click(`#alert-model-list input[data-model="${next}"]`);
  }
  await page.click('#alert-model-done');
  await page.waitForTimeout(150);
};
const shot = async (page, name, el) => {
  if (!process.env.SHOTS) return;
  if (el) { await page.locator(el).first().evaluate((n) => n.scrollIntoView({ block: 'center' })); await page.waitForTimeout(600); }
  await page.screenshot({ path: path.join(process.env.SHOTS, name + '.png') });
};
const scale = process.env.SHOTS ? 2 : 1;

let skipped = '';
try {
  // 1. The form
  let page = await open('', { scale });
  await page.waitForFunction(() => liveComplete, null, { timeout: 180000 });
  const texts = await page.evaluate(() => liveInventory.filter(v => v.make === 'Toyota' && /tacoma/i.test(v.model))
    .map(v => { const ex = extrasFor(v); return [vehicleKey(v), (ex && ex[extraIdx.engine]) || '', haversineMiles(40.7557, -111.8967, v.lat, v.lng)]; }));
  const near = texts.filter(x => x[2] <= 250), size = (t) => (/^(\d+\.\d)L/.exec(t) || [])[1] || '';
  const by = (l) => near.filter(x => size(x[1]) === l).length, six = near.filter(x => /\b6-?cyl/i.test(x[1]) || ['3.4', '4.0', '3.5'].includes(size(x[1]))).length;
  if (!by('2.7') || !by('3.4') + !by('4.0') > 1) { skipped = `Tacomas within 250 mi: 2.7L ${by('2.7')}, 3.4L ${by('3.4')}, 4.0L ${by('4.0')}`; throw new Error('SKIP'); }
  console.log(`Tacomas within 250 mi of Salt Lake City: ${near.length}, of them 2.7L ${by('2.7')}, 6-cylinder ${six}, no engine listed ${near.filter(x => !x[1]).length}`);
  await alertsTab(page);
  let f = await form(page);
  check('Pro: Engine is in the form, off until a model is picked', f.seen && f.off && f.options.join() === 'Pick one model', f);
  await page.selectOption('#alert-make', 'Toyota');
  check('...also with only a make', (await form(page)).off);
  await setFormModels(page, ['Tacoma']);
  await page.waitForFunction(() => !document.getElementById('alert-engine').disabled, null, { timeout: 30000 }).catch(() => {});
  f = await form(page);
  check('one model: the engines it comes with in the whole country, groups first', !f.off && f.value === ''
    && f.options.join() === 'Any,All 4-cyl,All 6-cyl,2.4L 4-cyl,2.7L 4-cyl,3.4L 6-cyl,3.5L 6-cyl,4.0L 6-cyl', f);
  await page.selectOption('#alert-engine', { label: '2.7L 4-cyl' });
  await setFormModels(page, ['Tacoma', 'Tundra']);
  f = await form(page);
  check('two models: no engine to choose', f.off && f.value === '' && f.options.join() === 'Pick one model', f);
  await setFormModels(page, ['Tundra']);
  f = await form(page);
  check('another model: the choice does not carry over', f.value === '', f);
  await setFormModels(page, ['Tacoma']);
  await page.selectOption('#alert-engine', { label: '2.7L 4-cyl' });
  await page.selectOption('#alert-yr-min', '1995');
  f = await form(page);
  check('a year picked after it leaves the engine as it is', f.value === '2.7' && !f.off, f);
  await page.selectOption('#alert-yr-min', '');
  await shot(page, '1-form', '#alert-engine');
  await page.click('#alert-add-btn');
  await page.waitForTimeout(400);
  let w = await stored(page), r = await rows(page);
  check('Add makes the watch with its engine', w.length === 1 && w[0].make === 'Toyota' && w[0].model === 'Tacoma' && w[0].engineFilter === '2.7' && w[0].radiusMi === 250, w);
  check('its row says so, and counts only Tacomas that list a 2.7', r.length === 1 && r[0].detail.includes('2.7L only') && r[0].n === by('2.7'), { r, want: by('2.7') });
  const listed = await page.evaluate(() => getWatchlistHits()[0].hits.map(v => { const ex = extrasFor(v); return (ex && ex[extraIdx.engine]) || ''; }));
  check('...every one of them', listed.length === by('2.7') && listed.every(t => size(t) === '2.7'), listed.filter(t => size(t) !== '2.7').slice(0, 5));
  const cards = await page.evaluate(() => [...document.querySelectorAll('#alert-matches-grid .car-card .car-meta-text')].map(x => x.textContent));
  check('the cards name the engine the watch asked for', cards.length > 0 && cards.every(t => /matched: Toyota Tacoma 2\.7L$/.test(t.trim())), cards.slice(0, 3));
  const seeded = await page.evaluate(() => { const a = loadAlerted(); return liveInventory.filter(v => v.make === 'Toyota' && v.model === 'Tacoma' && haversineMiles(40.7557, -111.8967, v.lat, v.lng) <= 250 && !a[`${v.id || v.vin || ''}:${v.year}:${v.make}:${v.model}`]).length; });
  check('no Tacoma already on a lot counts as an arrival later, whatever its listing says then', seeded === 0, seeded);
  check('no forecast under it (the history counts every engine)', await page.evaluate(() => watchForecastCtx(loadWatchlist()[0]) === null));
  await shot(page, '2-watch', '#alert-watchlist');

  // 2. Edit
  await page.click('#alert-watchlist .wl-edit');
  await page.waitForTimeout(300);
  f = await form(page);
  check('Edit brings the engine back', f.value === '2.7' && f.add === 'Save changes', f);
  await page.selectOption('#alert-engine', { label: 'All 6-cyl' });
  await page.click('#alert-add-btn');
  await page.waitForTimeout(400);
  w = await stored(page); r = await rows(page);
  check('changed to every 6-cylinder: one watch still, its cars the sixes', w.length === 1 && w[0].engineFilter === 'c6' && r[0].detail.includes('6-cyl only') && r[0].n === six, { w, r, want: six });
  await page.evaluate((k) => { const l = JSON.parse(localStorage.getItem(k)); l[0].engineFilter = '9.9'; localStorage.setItem(k, JSON.stringify(l)); renderAlerts(); }, WL);
  await page.click('#alert-watchlist .wl-edit');
  await page.waitForTimeout(300);
  f = await form(page);
  check('an engine the list no longer has stays picked while editing', f.value === '9.9' && f.options.at(-1) === '9.9L', f);
  await page.evaluate(() => cancelWatchEdit());
  check('...and Cancel leaves the watch alone', (await stored(page))[0].engineFilter === '9.9');
  // Cars calls the scan's "MX-5 Miata" "Miata (MX-5)", and so does a watch made there.
  await page.evaluate((k) => { const l = JSON.parse(localStorage.getItem(k)); Object.assign(l[0], { make: 'Mazda', model: 'Miata (MX-5)', engineFilter: '1.8' }); localStorage.setItem(k, JSON.stringify(l)); renderAlerts(); }, WL);
  await page.click('#alert-watchlist .wl-edit');
  await page.waitForTimeout(300);
  f = await form(page);
  check('a model the app shows under another name than the scan: its engines are there to choose', f.value === '1.8' && f.options.join('|') === 'Any|1.6L 4-cyl|1.8L 4-cyl|2.0L 4-cyl', f);
  await page.evaluate(() => cancelWatchEdit());
  await page.close();

  // 3. A watch from before engines
  const OLD = JSON.stringify([{ make: 'Toyota', model: 'Tacoma', yrMin: null, yrMax: null, matchOnly: false, radiusMi: 250, driveFilter: '', trimFilter: '', addedAt: '2026-11-01T10:00:00.000Z~old001', lat: 40.7557, lng: -111.8967 }]);
  page = await open('', { watches: OLD });
  await page.waitForFunction(() => liveComplete, null, { timeout: 180000 });
  await alertsTab(page);
  r = await rows(page);
  check('a watch saved before engines: every Tacoma as before, nothing about an engine, not rewritten', r[0].n === near.length && !/only/.test(r[0].detail)
    && await page.evaluate((k) => localStorage.getItem(k), WL) === OLD, { r, want: near.length });
  await page.close();

  // 4. The Cars strip
  page = await open('#cars=Toyota|Tacoma|||2.7', { scale });
  await page.waitForFunction(() => selectedModels.has('Tacoma') && liveEngineId() === '2.7', null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  const sent = await page.evaluate(() => {   // an account, as YSApi has it
    window.__sent = [];
    Object.assign(window.YSApi = window.YSApi || {}, { enabled: () => true, getMe: () => ({ tier: 'pro' }), createWatch: (x) => { window.__sent.push(x); return Promise.resolve({ id: 's' + window.__sent.length }); }, deleteWatch: () => Promise.resolve() });
    return window.__sent.length;
  });
  let s = await strip(page);
  check('the strip offers the watch for that engine', s && !s.watching && /another Toyota Tacoma 2\.7L 4-cyl lands/.test(s.text) && !/It covers every/.test(s.text), s);
  await page.waitForFunction(() => document.querySelector('#live-grid .strip-forecast .ysf-subject, #live-grid .strip-forecast [class*="subject"]'), null, { timeout: 15000 }).catch(() => {});
  s = await strip(page);
  check('the forecast under it says it counts every engine', /Tacoma, any year, any engine/i.test(s.text), s);
  await shot(page, '3-strip');
  await page.click('#live-grid .watch-strip .btn-primary');
  await page.waitForTimeout(400);
  w = await stored(page); s = await strip(page);
  check('Watch makes it', w.length === 1 && w[0].model === 'Tacoma' && w[0].engineFilter === '2.7' && !w[0].trimFilter, w);
  check('...and the strip says what is watched, nothing more', s && s.watching && s.text.includes('Watching Toyota Tacoma 2.7L 4-cyl') && !/It covers every/.test(s.text), s);
  const sync = await page.evaluate(() => window.__sent);
  check('the account gets the engine with it', sent === 0 && sync.length === 1 && sync[0].engineFilter === '2.7' && sync[0].model === 'Tacoma', sync);
  await page.evaluate(() => { setLiveEngine(''); renderLive(); });
  s = await strip(page);
  check('every engine on the list again: that watch does not cover it, one on the model is offered', s && !s.watching && /another Toyota Tacoma lands/.test(s.text), s);
  await page.evaluate(() => { const t = document.getElementById('watch-toast'); if (t) t.classList.remove('show'); });
  await page.click('#live-grid .watch-strip .btn-primary');
  await page.waitForTimeout(400);
  w = await stored(page); s = await strip(page);
  check('...and Watch adds it beside the first', w.length === 2 && !('engineFilter' in w[1]) && w[0].engineFilter === '2.7' && s.watching, { w, s });
  await page.evaluate(() => { setLiveEngine('4.0'); renderLive(); });
  s = await strip(page);
  check('an engine picked under a watch on the whole model: watched, and it covers more', s && s.watching && /^Watching Toyota Tacoma \u2014 /.test(s.text) && /It covers every engine, not just the 4\.0L( 6-cyl)?\./.test(s.text), s);
  await page.close();

  // 5. Free
  page = await open('#cars=Toyota|Tacoma|||2.7', { pro: false, scale });
  await page.waitForFunction(() => selectedModels.has('Tacoma') && liveEngineId() === '2.7', null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
  s = await strip(page);
  check('free: the strip covers every engine and says so; its Pro line names this one', s && /It covers every engine, not just the 2\.7L 4-cyl\./.test(s.text) && s.pro === 'Alerts for just the 2.7L 4-cyl', s);
  await shot(page, '4-free');
  await page.click('#live-grid .watch-strip .strip-pro');
  await page.waitForTimeout(500);
  const sheet = await page.evaluate(() => ({ title: document.getElementById('pro-title').textContent, lead: document.getElementById('pro-proof').textContent, points: [...document.querySelectorAll('#pro-points li')].map(x => x.textContent), trigger: upgradeTrigger }));
  check('...which opens the Pro sheet on engines', sheet.trigger === 'watch-engine' && sheet.title === 'Watch for the engine you want' && sheet.points.length === 3, sheet);
  await shot(page, '5-sheet');
  await page.click('#upgrade-close');
  await page.waitForTimeout(300);
  await page.evaluate(() => jhWatchSearch());
  w = await stored(page);
  check('the free watch holds the model, no engine', w.length === 1 && w[0].model === 'Tacoma' && !('engineFilter' in w[0]), w);
  await page.evaluate(() => { const t = document.getElementById('watch-toast'); if (t) t.classList.remove('show'); _alertAddOpen = true; });
  await alertsTab(page);
  await page.evaluate(() => { document.getElementById('alert-make').value = 'Toyota'; populateWatchModelOptions(); watchSelectedModels.add('Tacoma'); updateWatchModelBtnLabel(); });
  f = await form(page);
  const lock = await page.evaluate(() => document.querySelector('#alert-vpic-lock .pro-box-line').textContent);
  check('the form: Engine is off with a model picked too, and the Pro line names it', f.off && f.value === '' && f.options.join() === 'Any' && lock === 'Filter watches by engine, trim and drivetrain', { f, lock });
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
