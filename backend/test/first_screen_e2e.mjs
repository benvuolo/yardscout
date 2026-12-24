/* E2E: nothing on the first screen moves while it loads (2026-12-24).
 *
 * Found by watching a new visitor's first 25 seconds on a phone: the first
 * car sat 402 px down, under a box about the place, a note and a "12 of 40
 * regions" line, and the page moved five times (the note, the place, the
 * cars, the line leaving, and the headline going from one line to two, which
 * on a 360 px screen went on every few seconds for everybody).
 *
 * The real docs/ bundle from disk; /geo and the inventory answer when the
 * test lets them. Checked at 390, 375, 360 and 320 px:
 *   - the search box, the row with the place and Filters, the chips and the
 *     list start where they stay: before the place is known, after it, and
 *     with the cars in;
 *   - the first car starts within the first 300 px (320 px screen: 335);
 *   - "How to read this" waits for the cars;
 *   - the header is as tall with every headline as with the first one;
 *   - "Loading the rest of the inventory" only where the rest matters: a Pro
 *     list with any distance, the Alerts tab with a watch;
 *   - a tablet and a desktop (768 to 1600 px): the same, with a new visitor's
 *     note after the first row, and the chips on the one line kept for them
 *     (found on the live site an hour after the phones were done);
 *   - no inventory at all: no chips over the message.
 *   - the same button in both app shells, with real taps (a control can be
 *     dead in the apps only: "Already have Pro?" was, 2026-11-05 to 12-23):
 *     it opens the zip field, a zip works, and the phone's own location is
 *     asked through the shell's plugin, refused and allowed.
 *
 * Run: node backend/test/first_screen_e2e.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DOCS = path.join(path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let bad = 0, good = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500)}`); if (ok) good++; else bad++; };
const gate = () => { let open; const p = new Promise((r) => { open = r; }); return { p, open }; };

const SPOTS = {
  95814: { latitude: '38.5816', longitude: '-121.4944', 'place name': 'Sacramento', 'state abbreviation': 'CA' },
  94103: { latitude: '37.7725', longitude: '-122.4147', 'place name': 'San Francisco', 'state abbreviation': 'CA' },
};

async function visit(browser, { w, h = 700, storage = {}, near = null, far = null, geo = null, broken = false, native = '', gps = null, zips = {} }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 700, hasTouch: w < 700, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  let shards = 0;
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    const z = u.href.match(/zippopotam\.us\/us\/(\d{5})/);
    if (z && SPOTS[z[1]]) {
      const q = zips[z[1]] || {};
      if (q.gate) await q.gate.p;
      if (q.status) return route.fulfill({ status: q.status, body: '{}' }).catch(() => {});
      return route.fulfill({ json: { 'post code': z[1], places: [SPOTS[z[1]]] } }).catch(() => {});
    }
    if (u.hostname !== 'yardscout.io') return route.abort();
    if (u.pathname === '/geo') {
      if (geo) await geo.p;
      return route.fulfill({ json: { ok: true, lat: 38.6, lng: -121.5, city: 'Sacramento', region: 'CA', country: 'US' } }).catch(() => {});
    }
    if (broken && /\/data\/(inv\/|inventory)/.test(u.pathname)) return route.fulfill({ status: 503, body: '' });
    if (/\/data\/inv\/shard-/.test(u.pathname)) {
      // The first six are the ones around the visitor; the rest of the country waits.
      const n = shards++;
      if (near) await near.p;
      if (far && n >= 6) await far.p;
    }
    let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(DOCS, path.normalize(p));
    if (!f.startsWith(DOCS) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' }).catch(() => {});
    return route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream' }).catch(() => {});
  });
  await page.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) == null) localStorage.setItem(k, v); }, storage);
  // Every message that ever stood in the list instead of cars, also for a blink.
  await page.addInitScript(() => { window.__said = []; document.addEventListener('DOMContentLoaded', () => { const g = document.getElementById('live-grid'); new MutationObserver(() => { const h = g.querySelector('.empty-state h3'); if (h && window.__said.at(-1) !== h.textContent) window.__said.push(h.textContent); }).observe(g, { childList: true, subtree: true }); }); });
  if (native) await page.addInitScript(({ native, gps }) => {
    window.__asked = 0;
    const none = { addListener: () => ({ remove() {} }) };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => native, Plugins: {
      Purchases: { isEntitled: async () => ({ entitled: false }), getProduct: async () => ({ available: true, price: '$8.99', displayName: 'YardScout Pro', period: '1 month', periodUnit: 'month' }) },
      PushNotifications: { ...none, checkPermissions: async () => ({ receive: 'prompt' }) },
      App: { ...none, getInfo: async () => ({ version: '1.13.9', build: '57' }), getLaunchUrl: async () => null },
      Geolocation: { getCurrentPosition: async () => { window.__asked++; if (window.__gps || gps) return { coords: window.__gps || gps }; throw Object.assign(new Error('denied'), { code: 'OS-PLUG-GLOC-0003' }); }, checkPermissions: async () => ({ location: 'denied', coarseLocation: 'denied' }) },
      StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
    } };
  }, { native, gps });
  await page.goto('https://yardscout.io/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof placePending === 'function');
  const where = () => page.evaluate(() => {
    const top = (q) => { const e = document.querySelector(q); return e && e.offsetParent ? Math.round(e.getBoundingClientRect().top + window.scrollY) : null; };
    const pill = document.getElementById('zip-chip'), note = document.getElementById('first-run-note'), line = document.getElementById('inv-progress');
    return {
      at: { header: document.querySelector('header').offsetHeight, search: top('#car-search'), row: top('.toolbar'), pill: pill.offsetHeight, filters: Math.round(document.getElementById('live-filter-toggle').getBoundingClientRect().left), chips: top('#feed-chips'), list: top('#live-grid') },
      pill: pill.innerText.replace(/\s+/g, ' ').trim(), waiting: pill.disabled, note: !!note && getComputedStyle(note).display !== 'none', loading: line && getComputedStyle(line).display !== 'none' ? line.textContent : '',
      tile: top('#live-grid .car-tile'), sum: (document.querySelector('.feed-sum') || { innerText: '' }).innerText,
    };
  });
  const cars = () => page.waitForFunction(() => document.querySelectorAll('#live-grid .car-tile').length > 3, null, { timeout: 60000 });
  return { ctx, page, errors, where, cars };
}
const same = (a, b) => Object.keys(a).every((k) => Math.abs((a[k] ?? -99) - (b[k] ?? -99)) <= 1);
const OWN = { jh_zip: '95814', jh_zip_coords: JSON.stringify({ 95814: { lat: 38.5816, lng: -121.4944 } }) };

const browser = await chromium.launch();
try {
  await Promise.all([390, 375, 360, 320].map(async (w) => {
    /* ---------- a new visitor ---------- */
    const geo = gate(), near = gate(), far = gate();
    const v = await visit(browser, { w, geo, near, far });
    await v.page.waitForTimeout(500);
    const a = await v.where();
    check(`${w}: while the place is looked up: one waiting button in its place, no note, no loading line`, a.pill === 'Finding your area…' && a.waiting && !a.note && !a.loading && a.at.chips > 0, a);
    geo.open();
    await v.page.waitForFunction(() => !!_tempPlace);
    await v.page.waitForTimeout(150);
    const b = await v.where();
    check(`${w}: the place arrives: the same button names it, nothing else moves`, b.pill === 'Sacramento, CA Our guess · Change' && !b.waiting && same(a.at, b.at) && !b.note, [a.at, b.at, b.pill]);
    near.open();
    await v.cars();
    await v.page.waitForTimeout(250);
    const c = await v.where();
    check(`${w}: the cars arrive: every row above them stays where it was`, same(b.at, c.at), [b.at, c.at, c.sum]);
    check(`${w}: the first car starts high on the screen (${c.tile} px)`, c.tile != null && c.tile <= (w < 350 ? 335 : 300), c);
    check(`${w}: "How to read this" stands in the list, after the first cars`, c.note && await v.page.evaluate(() => document.getElementById('first-run-note').parentElement.id === 'live-grid'), c);
    check(`${w}: the rest of the country still loading is not said over a list with a distance`, !c.loading && await v.page.evaluate(() => !liveComplete), c.loading);
    /* ---------- the headline under the name ---------- */
    const heads = await v.page.evaluate(() => {
      const spec = document.getElementById('head-spec'), header = document.querySelector('header'), out = [];
      const lines = headTickerLines(spec);
      clearInterval(_headTickerTimer);
      for (const t of lines) { spec.textContent = t; out.push([t, header.offsetHeight]); }
      return out;
    });
    check(`${w}: the header is as tall with every headline (${heads.map((x) => x[0]).join(' | ')})`, heads.length >= 2 && heads.every((x) => x[1] === a.at.header), [a.at.header, heads]);
    far.open();
    check(`${w}: no page errors`, !v.errors.length, v.errors);
    await v.ctx.close();

    /* ---------- someone with a saved zip ---------- */
    const near2 = gate();
    const o = await visit(browser, { w, near: near2, storage: { ...OWN, jh_honesty_ack: '1' } });
    await o.page.waitForTimeout(500);
    const d = await o.where();
    check(`${w}: a saved zip is on the button from the start`, d.pill === '95814 · 100 mi' && !d.waiting, d);
    near2.open();
    await o.cars();
    await o.page.waitForTimeout(250);
    const e = await o.where();
    check(`${w}: saved zip: the cars arrive, nothing above them moves`, same(d.at, e.at), [d.at, e.at, e.sum]);
    check(`${w}: the summary still says when the list was updated`, /near you/.test(e.sum) && /new this week/.test(e.sum) && /updated/.test(e.sum), e.sum);
    await o.ctx.close();
  }));

  /* ---------- a saved zip whose spot on the map has to be looked up again ---------- */
  await Promise.all([
    (async () => {
      const spot = gate();
      const v = await visit(browser, { w: 390, storage: { jh_zip: '95814', jh_honesty_ack: '1' }, zips: { 95814: { gate: spot } } });
      await v.page.waitForFunction(() => liveLoaded, null, { timeout: 60000 });
      await v.page.waitForTimeout(700);
      const a = await v.where();
      check('saved zip, spot unknown: its button stands and the list waits', a.pill === '95814 · 100 mi' && !a.waiting && a.at.chips > 0 && await v.page.evaluate(() => !!document.querySelector('#live-grid .skel-card')), a);
      spot.open();
      await v.cars();
      await v.page.waitForTimeout(250);
      const b = await v.where();
      check('saved zip, spot unknown: the cars arrive, nothing above them moves', same(a.at, b.at) && /near you/.test(b.sum), [a.at, b.at, b.sum]);
      check('saved zip, spot unknown: it never asks for a zip, not even for a blink', await v.page.evaluate(() => !window.__said.length), await v.page.evaluate(() => window.__said));
      check('saved zip, spot unknown: no page errors', !v.errors.length, v.errors);
      await v.ctx.close();
    })(),
    (async () => {
      const v = await visit(browser, { w: 390, storage: { jh_zip: '95814', jh_honesty_ack: '1' }, zips: { 95814: { status: 503 } } });
      await v.page.waitForFunction(() => window.__said.length > 0, null, { timeout: 60000 });
      const a = await v.where();
      check('the look-up fails: the list says so, the saved zip stays on its button', a.pill === '95814 · 100 mi' && await v.page.evaluate(() => /Enter your zip/.test(window.__said.at(-1))), a);
      await v.page.tap('#zip-chip');
      check('the look-up fails: the button opens the zip field', await v.page.evaluate(() => document.activeElement && document.activeElement.id === 'live-zip' && document.getElementById('live-zip').value === '95814'), await v.page.evaluate(() => document.activeElement && document.activeElement.id));
      await v.ctx.close();
    })(),
    (async () => {
      // Two places asked for: the last one wins, whichever look-up answers first.
      const slow = gate();
      const v = await visit(browser, { w: 390, storage: { jh_zip: '95814', jh_honesty_ack: '1' }, zips: { 95814: { gate: slow } } });
      await v.page.waitForFunction(() => liveLoaded, null, { timeout: 60000 });
      await v.page.tap('#zip-chip');
      await v.page.fill('#live-zip', '94103');
      await v.page.waitForFunction(() => !!activeZipCoords, null, { timeout: 20000 });
      slow.open();
      await v.cars();
      await v.page.waitForTimeout(500);
      const got = await v.page.evaluate(() => [localStorage.getItem('jh_zip'), Math.round(activeZipCoords.lat * 10) / 10, document.getElementById('zip-chip').innerText.replace(/\s+/g, ' ').trim()]);
      check('a newer zip typed while the older one is looked up: the newer one stays', got[0] === '94103' && got[1] === 37.8 && got[2] === '94103 · 100 mi', got);
      await v.ctx.close();
    })(),
    (async () => {
      const slow = gate();
      const v = await visit(browser, { w: 390, storage: { jh_zip: '95814', jh_honesty_ack: '1' }, native: 'ios', gps: { latitude: 37.77, longitude: -122.41 }, zips: { 95814: { gate: slow } } });
      await v.page.waitForFunction(() => liveLoaded, null, { timeout: 60000 });
      await v.page.tap('#zip-chip');
      await v.page.tap('#live-gps');
      await v.page.waitForFunction(() => !!activeZipCoords, null, { timeout: 20000 });
      slow.open();
      await v.page.waitForTimeout(500);
      const got = await v.page.evaluate(() => [localStorage.getItem('jh_zip'), !!localStorage.getItem('jh_gps'), Math.round(activeZipCoords.lat * 10) / 10]);
      check('"Use my location" while a zip is looked up: the position stays', got[0] === null && got[1] && got[2] === 37.8, got);
      await v.ctx.close();
    })(),
  ]);

  /* ---------- a new visitor on a tablet and on a desktop ---------- */
  await Promise.all([768, 1024, 1280, 1600].map(async (w) => {
    const geo = gate(), near = gate();
    const v = await visit(browser, { w, h: w === 768 ? 1024 : 1100, geo, near });
    await v.page.waitForTimeout(500);
    const a = await v.where();
    geo.open();
    await v.page.waitForFunction(() => !!_tempPlace);
    await v.page.waitForTimeout(150);
    const b = await v.where();
    check(`${w}: the place arrives: nothing moves, the note waits for the cars`, same(a.at, b.at) && !a.note && !b.note, [a, b]);
    const foot = await v.page.evaluate(() => [document.querySelector('.app-footer').getBoundingClientRect().top, window.innerHeight, document.querySelector('#live-grid .skel-card').offsetHeight].map(Math.round));
    check(`${w}: the footer waits below the screen, the loading tiles keep their height`, foot[0] >= foot[1] && foot[2] < 330, foot);
    near.open();
    await v.cars();
    await v.page.waitForTimeout(250);
    const c = await v.where();
    const g = await v.page.evaluate(() => {
      const chips = [...document.querySelectorAll('#feed-chips .fchip')], box = document.getElementById('feed-chips').getBoundingClientRect(), grid = document.getElementById('live-grid');
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
      return { cols, list: Math.round(grid.getBoundingClientRect().top + window.scrollY), chips: chips.length, tall: Math.round(box.height), out: chips.filter((x) => x.getBoundingClientRect().right > box.right + 1).length,
        after: [...grid.querySelectorAll(':scope > .car-tile')].indexOf(document.getElementById('first-run-note').previousElementSibling) };
    });
    check(`${w}: the cars arrive: every row above them stays where it was, first car at ${c.tile} px`, same(b.at, c.at) && c.tile <= (w < 1100 ? 365 : 310) && Math.abs(c.tile - g.list) <= 1, [b.at, c.at, g]);
    check(`${w}: the chips stand on one line (${g.chips}), none cut`, g.tall <= 46 && g.chips >= 7 && !g.out, g);
    check(`${w}: the note after the first row of ${g.cols}`, c.note && g.after === g.cols - 1, g);
    check(`${w}: no page errors`, !v.errors.length, v.errors);
    await v.ctx.close();
  }));

  /* ---------- the same row in both app shells ---------- */
  await Promise.all(['ios', 'android'].map(async (native) => {
    const v = await visit(browser, { w: 390, native });
    const said = []; v.page.on('dialog', (d) => { said.push(d.message()); d.accept(); });
    await v.cars();
    await v.page.waitForTimeout(250);
    const a = await v.where();
    check(`${native}: the app starts like the website, the first car just as high`, a.pill === 'Sacramento, CA Our guess · Change' && a.tile <= 300 && await v.page.evaluate(() => IS_NATIVE), a);
    const form = () => v.page.evaluate(() => ({ open: document.getElementById('place-line').getClientRects().length > 0, msg: document.getElementById('place-line-msg').textContent, gps: document.getElementById('place-line-gps').disabled, saved: [localStorage.getItem('jh_zip'), localStorage.getItem('jh_gps')], asked: window.__asked }));
    await v.page.tap('#zip-chip');
    await v.page.waitForTimeout(150);
    let f = await form();
    check(`${native}: a tap on the place opens the zip field`, f.open && await v.page.evaluate(() => document.activeElement.id === 'place-line-input'), f);
    await v.page.tap('#place-line-go');
    f = await form();
    check(`${native}: "Show me" without a zip is answered`, /5-digit zip/.test(f.msg), f);
    await v.page.tap('#place-line-gps');
    await v.page.waitForTimeout(300);
    f = await form();
    check(`${native}: the location is asked through the shell; refused: the phone's settings are named, the place stays, the button works again`,
      f.asked === 1 && said.length === 1 && (native === 'ios' ? /Settings > Privacy & Security > Location Services > YardScout/ : /Settings > Apps > YardScout > Permissions/).test(said[0]) && f.open && !f.gps && !f.saved[0] && !f.saved[1] && (await v.where()).pill === a.pill, [f, said]);
    await v.page.evaluate(() => { window.__gps = { latitude: 38.58, longitude: -121.49 }; });
    await v.page.tap('#place-line-gps');
    await v.page.waitForFunction(() => !_tempPlace, null, { timeout: 5000 }).catch(() => {});
    await v.page.waitForTimeout(200);
    f = await form();
    check(`${native}: allowed: the list is around the phone, the field closes, the place is kept`, f.asked === 2 && said.length === 1 && !f.open && !!f.saved[1] && /^Near me · 100 mi$/.test((await v.where()).pill), [f, (await v.where()).pill, said]);
    check(`${native}: no page errors`, !v.errors.length, v.errors);
    await v.ctx.close();

    const z = await visit(browser, { w: 390, native });
    await z.cars();
    await z.page.tap('#zip-chip');
    await z.page.fill('#place-line-input', '95814');
    await z.page.tap('#place-line-go');
    await z.page.waitForFunction(() => !_tempPlace, null, { timeout: 5000 }).catch(() => {});
    await z.page.waitForTimeout(200);
    const s = await z.where();
    check(`${native}: a zip typed there is saved and on the button`, s.pill === '95814 · 100 mi' && await z.page.evaluate(() => localStorage.getItem('jh_zip') === '95814' && !document.getElementById('place-line').getClientRects().length), s);
    await z.page.tap('#live-filter-toggle');
    await z.page.waitForTimeout(200);
    check(`${native}: Filters beside it opens`, await z.page.evaluate(() => document.getElementById('live-controls').classList.contains('open')));
    await z.ctx.close();
  }));

  /* ---------- the loading line, where the rest of the country matters ---------- */
  await Promise.all([
    (async () => {
      const far = gate();
      const p = await visit(browser, { w: 390, far, storage: { ...OWN, jh_honesty_ack: '1', jh_pro: '1', jh_pro_source: 'account', jh_radius: '' } });
      await p.cars();
      await p.page.waitForTimeout(300);
      let s = await p.where();
      check('Pro, any distance: the list says the rest is still coming', /Loading the rest of the inventory… \d+ of \d+ regions/.test(s.loading), s);
      await p.page.evaluate(() => { const r = document.getElementById('live-radius'); r.value = '100'; r.dispatchEvent(new Event('change', { bubbles: true })); });
      await p.page.waitForTimeout(400);
      s = await p.where();
      check('Pro, 100 miles chosen: the line goes', !s.loading, s);
      far.open();
      await p.ctx.close();
    })(),
    (async () => {
      const far = gate();
      const p = await visit(browser, { w: 390, far, storage: { ...OWN, jh_honesty_ack: '1' } });
      await p.cars();
      await p.page.evaluate(() => document.querySelector('.tab[data-tab="alerts"]').click());
      await p.page.waitForTimeout(200);
      let s = await p.where();
      check('Alerts tab, no watch: nothing to wait for, no line', !s.loading, s);
      await p.page.evaluate(() => { document.querySelector('.tab[data-tab="live"]').click(); addQuickWatch('Toyota', 'Camry', null, null, 'test'); document.querySelector('.tab[data-tab="alerts"]').click(); });
      await p.page.waitForTimeout(200);
      s = await p.where();
      check('Alerts tab with a watch: its count is not the whole yet, and the line says so', /Loading the rest of the inventory…/.test(s.loading), s);
      await p.page.evaluate(() => document.querySelector('.tab[data-tab="live"]').click());
      await p.page.waitForTimeout(200);
      s = await p.where();
      check('back on Cars: no line', !s.loading, s);
      far.open();
      await p.ctx.close();
    })(),
    (async () => {
      const p = await visit(browser, { w: 390, broken: true, storage: { ...OWN } });
      await p.page.waitForFunction(() => /Couldn.t load inventory/.test(document.getElementById('live-grid').innerText), null, { timeout: 30000 });
      const s = await p.where();
      check('no inventory: the message, no waiting chips over it, no note', s.at.chips === null && !s.note, s);
      await p.ctx.close();
    })(),
    (async () => {
      // Wide screens: the place button and Filters stand side by side, beside the search box.
      for (const w of [1100, 1280, 1600]) {
        const p = await visit(browser, { w, h: 800, storage: { jh_honesty_ack: '1' } });
        await p.cars();
        const r = await p.page.evaluate(() => ['car-search', 'zip-chip', 'live-filter-toggle'].map((id) => { const b = document.getElementById(id).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }));
        check(`${w}: search box, place and Filters in one row`, r[0][2] <= r[1][0] && r[1][2] <= r[2][0] && Math.abs(r[1][1] - r[2][1]) <= 1 && r[1][1] < r[0][3], r);
        await p.ctx.close();
      }
    })(),
  ]);
} finally { await browser.close(); }
console.log(`\n${good} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
