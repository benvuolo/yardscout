/* E2E: "Couldn't load inventory", counted, in the real app (2026-12-13, hub).
 *
 * The real docs/ bundle in Chromium. Nothing leaves this machine: docs/ is
 * served AS https://yardscout.io/ (the website) and AS https://localhost/
 * with a stubbed Capacitor (the Android shell, which reads its data from
 * https://yardscout.io/), anything else is aborted, and navigator.sendBeacon
 * is replaced by a recorder.
 *
 *   web, data loads           one inv-load/ok per page load, again after a reload
 *   web, data host 503        the empty state + one inv-load/failed-http-503
 *   web, data unreachable     the empty state + one inv-load/failed-network
 *   web, device offline       the empty state + one inv-load/failed-offline
 *   Android shell, data loads one inv-load/ok, platform android
 *   Android shell, 403        the empty state + inv-load/failed-http-403 (in
 *                             Playwright the status is readable even with no
 *                             CORS header)
 *   Android shell, refused    the request fails outright, as a real WebView
 *                             fails Cloudflare's challenge page (no CORS
 *                             header; the 2026-12-13 emulator runs): the empty
 *                             state + inv-load/failed-network
 *   tries again by itself     (2026-12-22) after about 4 s; at once when the
 *                             device is back online; not while hidden, but at
 *                             once on the return; never once cars are shown;
 *                             the visit still counts as the one failure
 *
 * Run: node backend/test/inv_load_e2e.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DOCS = path.join(ROOT, 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const UA_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';
const DATA = /\/data\/(inv\/manifest\.json|inventory_live\.json)$/;

let failures = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); if (!ok) failures++; };
const fileFor = (pathname) => {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  return f.startsWith(DOCS) && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? f : null;
};

/* data: 'ok' | 503 | 'abort' | 'challenge' (403, no CORS header) */
async function open(browser, { origin, native = null, data = 'ok', offline = false, zip = false }) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, userAgent: UA_ANDROID, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const leaked = [];
  const tabBeacons = [];
  await page.exposeFunction('__recBeacon', (t) => { tabBeacons.push(JSON.parse(t)); });
  const mode = { data, asked: 0 };
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'yardscout.io' || u.origin === origin) {
      if (DATA.test(u.pathname)) mode.asked++;
      if (DATA.test(u.pathname) && mode.data !== 'ok') {
        if (mode.data === 'abort') return route.abort('internetdisconnected');
        if (mode.data === 'challenge') return route.fulfill({ status: 403, contentType: 'text/html', body: '<!doctype html><title>Just a moment...</title>', headers: { 'cf-mitigated': 'challenge' } });
        return route.fulfill({ status: mode.data, contentType: 'text/plain', body: 'unavailable', headers: { 'access-control-allow-origin': '*' } });
      }
      const f = fileFor(u.pathname);
      if (f) return route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
      return route.fulfill({ status: 404, body: '' });
    }
    if (/yardscout-api/.test(u.hostname)) leaked.push(u.href);
    return route.abort();
  });
  await page.addInitScript(({ native, offline, zip }) => {
    if (zip) {   // a returning visitor in Phoenix, so a good load shows car tiles
      localStorage.setItem('jh_zip', '85003'); localStorage.setItem('jh_radius', '100');
      localStorage.setItem('jh_zip_coords', JSON.stringify({ 85003: { lat: 33.45, lng: -112.07 } }));
    }
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true });
    if (offline) Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false, configurable: true });
    window.__beacons = [];
    navigator.sendBeacon = (url, blob) => { blob.text().then((t) => { window.__beacons.push(JSON.parse(t)); if (window.__recBeacon) window.__recBeacon(t); }); return true; };
    if (native) {
      const L = () => ({ remove() {} });
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => native, Plugins: {
        Purchases: { isEntitled: async () => ({ entitled: false }), getProduct: async () => ({ available: true, price: '$8.99' }),
          purchase: async () => ({ cancelled: true }), restore: async () => ({ entitled: false }) },
        PushNotifications: { addListener: L, checkPermissions: async () => ({ receive: 'prompt' }), requestPermissions: async () => ({ receive: 'denied' }), register: async () => {} },
        App: { addListener: L, getInfo: async () => ({ version: '1.13.8', build: '52' }), getLaunchUrl: async () => null },
        Geolocation: { getCurrentPosition: async () => { throw new Error('x'); }, checkPermissions: async () => ({ location: 'prompt' }) },
        StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
        AppEnv: { testDevice: async () => ({ testDevice: false }) },
      } };
    }
  }, { native, offline, zip });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  // The first load ends one of two ways: car data in, or the empty state.
  await page.waitForFunction(() => (typeof liveLoaded !== 'undefined' && liveLoaded)
    || /Couldn.t load inventory/.test((document.getElementById('live-grid') || {}).textContent || ''), null, { timeout: 120000 });
  const inv = async () => { await page.waitForTimeout(600); return tabBeacons.filter((b) => /^inv-load\//.test(b.e)); };
  const shows = () => page.evaluate(() => /Couldn.t load inventory/.test(document.getElementById('live-grid').textContent));
  return { ctx, page, inv, shows, leaked, errors, tabBeacons, mode };
}

const browser = await chromium.launch();
try {
  {
    const w = await open(browser, { origin: 'https://yardscout.io' });
    let b = await w.inv();
    check('web, data loads: one inv-load/ok for the page load, platform web', b.length === 1 && b[0].e === 'inv-load/ok' && b[0].p === 'web'
      && Object.keys(b[0]).sort().join() === 'cmp,e,med,p,src,v', JSON.stringify(b));
    check('web, data loads: no empty state', !(await w.shows()));
    await w.page.reload({ waitUntil: 'domcontentloaded' });
    await w.page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded, null, { timeout: 120000 });
    b = await w.inv();
    check('web: a reload is a new page load and counts again (one more ok)', b.length === 2 && b.every((x) => x.e === 'inv-load/ok'), JSON.stringify(b));
    // A refresh inside the same page load is not counted again.
    await w.page.evaluate(() => loadLiveInventory({ quiet: true, fresh: true }));
    b = await w.inv();
    check('web: a refresh in the same page load counts nothing more', b.length === 2, JSON.stringify(b));
    check('web: nothing reached the network, no page errors', w.leaked.length === 0 && w.errors.length === 0, JSON.stringify([w.leaked, w.errors]));
    await w.ctx.close();
  }
  for (const [data, want, label] of [[503, 'inv-load/failed-http-503', 'data host 503'], ['abort', 'inv-load/failed-network', 'data unreachable']]) {
    const w = await open(browser, { origin: 'https://yardscout.io', data });
    const b = await w.inv();
    check(`web, ${label}: the empty state shows`, await w.shows());
    check(`web, ${label}: one ${want}, nothing else about inventory`, b.length === 1 && b[0].e === want && b[0].p === 'web', JSON.stringify(b));
    // The visitor pulls to refresh and it works: not counted (the visit opened to the error).
    w.mode.data = 'ok';
    await w.page.evaluate(() => loadLiveInventory({ quiet: false }));
    await w.page.waitForFunction(() => liveLoaded, null, { timeout: 120000 });
    const b2 = await w.inv();
    check(`web, ${label}: a later successful refresh is not counted`, b2.length === 1 && !(await w.shows()), JSON.stringify(b2));
    check(`web, ${label}: no page errors`, w.errors.length === 0, JSON.stringify(w.errors));
    await w.ctx.close();
  }
  {
    const w = await open(browser, { origin: 'https://yardscout.io', data: 'abort', offline: true });
    const b = await w.inv();
    check('web, device offline: the empty state + one inv-load/failed-offline', (await w.shows()) && b.length === 1 && b[0].e === 'inv-load/failed-offline', JSON.stringify(b));
    await w.ctx.close();
  }
  {
    const n = await open(browser, { origin: 'https://localhost', native: 'android' });
    const b = await n.inv();
    check('Android shell, data loads: one inv-load/ok, platform android', b.length === 1 && b[0].e === 'inv-load/ok' && b[0].p === 'android', JSON.stringify(b));
    check('Android shell: it really read its data from https://yardscout.io/', await n.page.evaluate(() => DATA_BASE === 'https://yardscout.io/'));
    await n.ctx.close();
  }
  {
    // Playwright hands a fulfilled cross-origin answer to the page even with
    // no CORS header, so here the app reads the 403. A real WebView refuses a
    // challenge page like that before its status is readable (net::ERR_FAILED,
    // MissingAllowOriginHeader in the 2026-12-13 emulator runs), which is the
    // next case: the request fails outright and counts as network.
    const n = await open(browser, { origin: 'https://localhost', native: 'android', data: 'challenge' });
    const b = await n.inv();
    check('Android shell, data host answers 403: the empty state shows', await n.shows());
    check('Android shell, data host answers 403 (status readable here): failed-http-403, platform android',
      b.length === 1 && b[0].e === 'inv-load/failed-http-403' && b[0].p === 'android', JSON.stringify(b));
    check('Android shell, data host answers 403: no page errors', n.errors.length === 0, JSON.stringify(n.errors));
    await n.ctx.close();
  }
  {
    const n = await open(browser, { origin: 'https://localhost', native: 'android', data: 'abort' });
    const b = await n.inv();
    check('Android shell, request refused outright (as a real WebView does a challenge page): the empty state + failed-network, platform android',
      (await n.shows()) && b.length === 1 && b[0].e === 'inv-load/failed-network' && b[0].p === 'android', JSON.stringify(b));
    await n.ctx.close();
  }
  const cars = (w, ms) => w.page.waitForFunction(() => liveLoaded && document.querySelector('#live-grid .car-card'), null, { timeout: ms }).then(() => true, () => false);
  const hide = (w, on) => w.page.evaluate((on) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, on);
  await Promise.all([
    (async () => {
      const w = await open(browser, { origin: 'https://localhost', native: 'android', data: 'abort', zip: true });
      w.mode.data = 'ok';
      check('tries again by itself: the cars show with nobody touching the screen', await cars(w, 20000));
      const b = await w.inv();
      check('tries again by itself: the visit is still one failed-network, no ok', b.length === 1 && b[0].e === 'inv-load/failed-network', JSON.stringify(b));
      const n = w.mode.asked;
      await w.page.evaluate(() => window.dispatchEvent(new Event('online')));
      await w.page.waitForTimeout(6000);
      check('once cars show it stops trying', w.mode.asked === n, `${n} -> ${w.mode.asked}`);
      check('tries again by itself: no page errors', w.errors.length === 0, JSON.stringify(w.errors));
      await w.ctx.close();
    })(),
    (async () => {
      const w = await open(browser, { origin: 'https://yardscout.io', data: 'abort', zip: true });
      await w.page.waitForTimeout(9000);   // the 4 s try has failed too; the next is 15 s away
      const n = w.mode.asked;
      check('still no signal: it tried again and says so', n > 2 && await w.shows(), String(n));
      w.mode.data = 'ok';
      await w.page.evaluate(() => window.dispatchEvent(new Event('online')));
      await w.page.waitForTimeout(500);
      check('back online: it asks at once', w.mode.asked > n, `${n} -> ${w.mode.asked}`);
      check('back online: the cars show', await cars(w, 12000));
      await w.ctx.close();
    })(),
    (async () => {
      const w = await open(browser, { origin: 'https://yardscout.io', data: 'abort', zip: true });
      await hide(w, true);
      await w.page.waitForTimeout(200);
      const n = w.mode.asked;
      w.mode.data = 'ok';
      await w.page.waitForTimeout(7000);
      check('app hidden: it does not try', w.mode.asked === n && await w.shows(), `${n} -> ${w.mode.asked}`);
      await hide(w, false);
      check('back in the app: the cars show', await cars(w, 12000));
      await w.ctx.close();
    })(),
  ]);
} finally {
  await browser.close();
}
console.log(`\n${failures ? failures + ' FAILURES' : 'ALL PASS'}`);
process.exit(failures ? 1 : 0);
