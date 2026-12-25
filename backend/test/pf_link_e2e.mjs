/* E2E: a link that opens the Parts tab filled in (2026-12-24).
 *
 * #tab=parts&parts=<make>|<model>|<year>|<part> (docs/app.js, A LINK INTO THE
 * PARTS TAB). The /fits pages link with car and part and no year, so the form
 * asks for the year where it is picked; with a year the search runs at once.
 *
 * The real docs/ bundle, served AS https://yardscout.io/ by Playwright from
 * disk (as pf_late_zip_e2e.mjs does): no local server, no fixed port, nothing
 * leaves this machine. /geo and the zip lookup are answered from the table.
 *
 * Run: node backend/test/pf_link_e2e.mjs     (SHOTS=<dir> saves pictures) */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DOCS = path.resolve(process.env.PF_DOCS || path.join(ROOT, 'docs'));
const SHOTS = process.env.SHOTS || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const CHICAGO = { jh_zip: '60601', jh_zip_coords: JSON.stringify({ 60601: { lat: 41.8858, lng: -87.6181 } }) };
const GEO = { ok: true, lat: 41.88, lng: -87.63, city: 'Chicago', region: 'IL', country: 'US' };

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + String(detail).slice(0, 500)}`); if (ok) passes++; else failures++; };
const fileFor = (pathname) => {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  return f.startsWith(DOCS) && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? f : null;
};
/** The link as the pages write it. */
const link = (make, model, year, part) => `#tab=parts&parts=${[make, model, year, part].map((x) => encodeURIComponent(x || '')).join('|')}`;

const browser = await chromium.launch();
async function open(hash, { storage = {}, geo = { ok: false }, width = 390 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, serviceWorkers: 'block', hasTouch: width < 700, isMobile: width < 700 });
  const page = await ctx.newPage();
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'yardscout.io' && u.pathname === '/geo') return route.fulfill({ json: geo, headers: { 'cache-control': 'no-store' } });
    if (/api\.zippopotam\.us\/us\/60601/.test(u.href)) return route.fulfill({ json: { places: [{ latitude: '41.8858', longitude: '-87.6181' }] }, headers: { 'access-control-allow-origin': '*' } });
    if (u.hostname === 'yardscout.io') {
      const f = fileFor(u.pathname);
      return f ? route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : route.fulfill({ status: 404, body: '' });
    }
    return route.abort();
  });
  await page.addInitScript(({ storage }) => {
    navigator.sendBeacon = () => true;
    if (!sessionStorage.getItem('__seeded')) {
      localStorage.setItem('jh_honesty_ack', '1');
      for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
      sessionStorage.setItem('__seeded', '1');
    }
  }, { storage });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  page.on('dialog', (d) => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.goto('https://yardscout.io/?utm_source=page&utm_medium=fits&utm_campaign=test' + hash, { waitUntil: 'domcontentloaded' });
  return { ctx, page, errors };
}
const form = (page) => page.evaluate(() => {
  const v = (id) => document.getElementById(id).value, out = document.getElementById('pf-results');
  const box = document.querySelector('#tab-parts .pf-car');
  return { tab: (document.querySelector('.tab-content.active') || {}).id, year: v('pf-year'), make: v('pf-make'), model: v('pf-model'), part: v('pf-part'),
    note: box.querySelector('.pf-car-note').textContent, asks: box.classList.contains('pf-ask-year'), hash: location.hash, search: location.search,
    head: ((out.querySelector('.pf-results-head') || {}).textContent || '').replace(/\s+/g, ' ').trim(), rows: out.querySelectorAll('.pf-row-card').length,
    waiting: !!out.querySelector('[data-wait-place]'), saved: localStorage.getItem('jh_pf'),
    med: (JSON.parse(localStorage.getItem('ys_utm') || '{}') || {}).med, text: out.textContent.replace(/\s+/g, ' ').trim().slice(0, 140), status: document.getElementById('pf-status').textContent };
});
const filled = (page) => page.waitForFunction(() => { const f = document.getElementById('pf-make'); return f && f.value && !_pfLink; }, null, { timeout: 60000 }).then(() => true, () => false);
const results = (page) => page.waitForFunction(() => !!document.querySelector('#pf-results .pf-row-card'), null, { timeout: 60000 }).then(() => true, () => false);
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.waitForTimeout(600); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };

try {
  await Promise.all([
    /* ---------- car and part, no year ---------- */
    (async () => {
      const w = await open(link('Ford', 'Focus', '', 'headlights'), { storage: CHICAGO });
      await filled(w.page);
      let f = await form(w.page);
      check('car and part: the Parts tab opens with both filled in', f.tab === 'tab-parts' && f.make === 'Ford' && f.model === 'Focus' && f.part === 'Headlights', JSON.stringify(f));
      check('...the year is asked for next to the car', f.year === '' && f.asks && f.note === 'Which year is your Focus?', JSON.stringify(f));
      check('...nothing is searched or remembered yet', f.rows === 0 && !f.waiting && !f.saved, JSON.stringify(f));
      check('...the link is gone from the address, the page it came from is remembered', f.hash === '' && f.med === 'fits', JSON.stringify(f));
      check('...the question and the year box are on the first screen', await w.page.evaluate(() => document.getElementById('pf-year').getBoundingClientRect().bottom < innerHeight));
      await shot(w.page, 'ask');
      await w.page.selectOption('#pf-year', '2013');
      const came = await results(w.page);
      f = await form(w.page);
      check('picking the year runs the fit search', came && f.rows > 0 && /2013 Ford Focus/.test(f.head), JSON.stringify(f));
      check('...and takes the question away', !f.asks && f.note === 'remembered for next time', JSON.stringify(f));
      check('...and remembers the car', JSON.parse(f.saved || '{}').model === 'Focus' && JSON.parse(f.saved || '{}').year === '2013', f.saved);
      check('...no page error', !w.errors.length, w.errors.join(' | '));
      await shot(w.page, 'answered');
      await w.ctx.close();
    })(),

    /* ---------- with the year ---------- */
    (async () => {
      const w = await open(link('Toyota', 'Camry', '2007', 'alternator'), { storage: CHICAGO });
      const came = await w.page.waitForFunction(() => /\S/.test(document.getElementById('pf-results').textContent) && !document.querySelector('#pf-results .pf-try') && document.getElementById('pf-part').value, null, { timeout: 60000 }).then(() => true, () => false);
      const f = await form(w.page);
      check('with a year: the search runs at once, nothing is asked', came && f.year === '2007' && f.model === 'Camry' && f.part === 'Alternator' && !f.asks, JSON.stringify(f));
      check('with a year: no page error', !w.errors.length, w.errors.join(' | '));
      await w.ctx.close();
    })(),
    (async () => {
      const w = await open(link('chevy', 'silverado 1500', '2005', 'Tail light'), { storage: CHICAGO });
      const came = await results(w.page), f = await form(w.page);
      check('another spelling and a part by its name: found all the same', came && f.make === 'Chevrolet' && f.model === 'Silverado 1500' && f.part === 'Tail lights' && f.rows > 0, JSON.stringify(f));
      await w.ctx.close();
    })(),

    /* ---------- no place known ---------- */
    (async () => {
      const w = await open(link('Mazda', 'Miata (MX-5)', '', 'headlights'));
      await filled(w.page);
      let f = await form(w.page);
      check('no location: the form is filled from the list of names', f.make === 'Mazda' && f.model === 'Miata (MX-5)' && f.part === 'Headlights' && f.asks, JSON.stringify(f));
      await shot(w.page, 'noplace');
      await w.page.selectOption('#pf-year', '1999');
      await w.page.waitForSelector('#pf-results [data-wait-place]', { timeout: 20000 }).catch(() => {});
      f = await form(w.page);
      check('...after the year it asks where to search', f.waiting && f.year === '1999', JSON.stringify(f));
      await w.page.waitForTimeout(700);
      check('...with the zip box open and on screen', await w.page.evaluate(() => { const r = document.getElementById('pf-zip').getBoundingClientRect(); return document.getElementById('pf-where-box').open && r.height > 0 && r.top > 60 && r.bottom < innerHeight - 60; }));
      await shot(w.page, 'noplace-asked');
      await w.page.fill('#pf-zip', '60601');
      await w.page.waitForFunction(() => !document.querySelector('#pf-results [data-wait-place]') && /\S/.test(document.getElementById('pf-results').textContent), null, { timeout: 60000 }).catch(() => {});
      f = await form(w.page);
      check('...and with a zip the search runs, the car stays', !f.waiting && !/none|loading/i.test(f.status) && f.text && f.model === 'Miata (MX-5)' && f.year === '1999', JSON.stringify(f));
      check('no location: no page error', !w.errors.length, w.errors.join(' | '));
      await w.ctx.close();
    })(),
    (async () => {
      const w = await open(link('Honda', 'Civic', '2008', 'side-mirrors'), { geo: GEO });
      const came = await results(w.page), f = await form(w.page);
      check('a first visit with a guessed place: results without typing anything', came && f.rows > 0 && f.model === 'Civic' && f.year === '2008', JSON.stringify(f));
      await shot(w.page, 'guess');
      await w.ctx.close();
    })(),

    (async () => {
      const w = await open(link('Smart', 'Fortwo', '', 'headlights'), { storage: CHICAGO });
      await filled(w.page);
      await w.page.waitForFunction(() => liveLoaded, null, { timeout: 60000 });
      await w.page.waitForTimeout(1500);
      const f = await form(w.page);
      check('a rare make stays chosen while the cars load', f.make === 'Smart' && f.model === 'Fortwo' && f.asks, JSON.stringify(f));
      await w.ctx.close();
    })(),

    /* ---------- a remembered car ---------- */
    (async () => {
      const w = await open(link('Ford', 'Focus', '', 'tail-lights'), { storage: { ...CHICAGO, jh_pf: JSON.stringify({ cat: 'starter', year: '2010', make: 'Ford', model: 'Focus' }) } });
      const came = await results(w.page), f = await form(w.page);
      check('the same car remembered: its year answers the question', came && f.year === '2010' && f.part === 'Tail lights' && !f.asks && f.rows > 0, JSON.stringify(f));
      await w.ctx.close();
    })(),
    (async () => {
      const w = await open(link('Ford', 'Focus', '', ''), { storage: { ...CHICAGO, jh_pf: JSON.stringify({ cat: 'starter', year: '2005', make: 'Honda', model: 'Civic' }) } });
      await w.page.waitForFunction(() => document.getElementById('pf-model').value === 'Focus', null, { timeout: 60000 }).catch(() => {});
      const f = await form(w.page);
      check('another car remembered: the link\'s car shows, without a part or a year', f.make === 'Ford' && f.model === 'Focus' && f.year === '' && f.part === '' && f.asks, JSON.stringify(f));
      check('...and the remembered one is kept until a new search', JSON.parse(f.saved).model === 'Civic', f.saved);
      await w.ctx.close();
    })(),

    /* ---------- the body style chosen for the remembered car ---------- */
    (async () => {
      const mine = { cat: 'tail-lights', year: '2009', make: 'Honda', model: 'Civic', body: 'coupe' };
      const asked = (page) => page.evaluate(() => { const b = document.querySelector('#pf-results .pf-body-ask'); return b && { styles: [...b.querySelectorAll('.pf-chip')].map((x) => x.dataset.body).join(' '), on: (b.querySelector('.active') || { dataset: {} }).dataset.body || '' }; });
      const w = await open(link('Honda', 'Civic', '', 'tail-lights'), { storage: { ...CHICAGO, jh_pf: JSON.stringify(mine) } });
      let came = await results(w.page), b = await asked(w.page);
      check('body style: kept when the link names the same car', came && !!b && b.on === 'coupe', JSON.stringify(b));
      await w.page.evaluate((h) => { location.hash = h; }, link('Ford', 'Focus', '2010', 'tail-lights'));
      await w.page.waitForFunction(() => document.getElementById('pf-model').value === 'Focus' && /Focus/.test((document.querySelector('#pf-results .pf-results-head') || {}).textContent || ''), null, { timeout: 60000 }).catch(() => {});
      b = await asked(w.page);
      check('body style: asked again when it names another one', !!b && b.on === '' && b.styles === 'sedan coupe', JSON.stringify(b));
      check('body style: no page error', !w.errors.length, w.errors.join(' | '));
      await w.ctx.close();
    })(),

    /* ---------- names we do not know, the plain tab link ---------- */
    (async () => {
      const w = await open(link('Ford', 'Fokus Deluxe', '2013', 'headlights'), { storage: CHICAGO });
      const came = await results(w.page), f = await form(w.page);
      check('an unknown model is left out, not guessed: the make\'s cars with the part', came && f.make === 'Ford' && f.model === '' && f.year === '' && !f.asks && !/fit/i.test(f.head.slice(0, 60)), JSON.stringify(f));
      await w.ctx.close();
    })(),
    (async () => {
      const w = await open('#tab=parts&parts=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E|%3Cb%3E|20x3|%22%3E%3Cscript%3E', { storage: CHICAGO });
      await w.page.waitForSelector('#pf-results .pf-try', { timeout: 60000 }).catch(() => {});
      const f = await form(w.page);
      check('nonsense in the link: the plain tab, nothing filled, no error', f.tab === 'tab-parts' && !f.make && !f.model && !f.part && !f.asks && !w.errors.length, JSON.stringify(f) + w.errors.join(' | '));
      await w.ctx.close();
    })(),
    (async () => {
      const w = await open('#tab=parts', { storage: { ...CHICAGO, jh_pf: JSON.stringify({ cat: 'starter', year: '2005', make: 'Honda', model: 'Civic' }) } });
      await w.page.waitForFunction(() => document.getElementById('pf-model').value === 'Civic', null, { timeout: 60000 }).catch(() => {});
      let f = await form(w.page);
      check('#tab=parts alone: the tab with the remembered car, as before', f.tab === 'tab-parts' && f.year === '2005' && f.model === 'Civic' && f.part === 'Starter' && !f.asks, JSON.stringify(f));
      /* ---------- a link while the app is open ---------- */
      await w.page.click('.tab[data-tab="live"]');
      await w.page.evaluate((h) => { location.hash = h; }, link('Jeep', 'Wrangler', '2004', 'headlights'));
      await w.page.waitForFunction(() => document.getElementById('pf-model').value === 'Wrangler', null, { timeout: 60000 }).catch(() => {});
      const came = await results(w.page);
      f = await form(w.page);
      check('a link while the app is open works the same', came && f.tab === 'tab-parts' && f.make === 'Jeep' && f.year === '2004' && f.part === 'Headlights' && f.hash === '', JSON.stringify(f));
      check('while open: no page error', !w.errors.length, w.errors.join(' | '));
      await w.ctx.close();
    })(),
  ]);
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} FAILED, ${passes} passed` : `\nALL PASS (${passes})`);
process.exit(failures ? 1 : 0);
