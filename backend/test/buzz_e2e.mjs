/* E2E: touch feedback (2026-12-22, owner ask; "TOUCH FEEDBACK" in app.js).
 *
 * The real docs/ page with the phone's vibration stubbed and recorded:
 *   - iOS and Android shells: one BuzzPlugin call per thing done — add to the
 *     pull sheet "add", take off "off", a watch "win", a watch removed "off",
 *     the free car "win", a finished purchase "win"
 *   - several watches from one tap buzz once
 *   - nothing for opening the Pro sheet, a cancelled purchase, a tab change,
 *     opening a car, a full free limit, or simply loading
 *   - a phone without the plugin, or one whose plugin fails, works the same
 *   - Android browsers get navigator.vibrate; a computer gets nothing
 * docs/ is answered from disk; nothing reaches production.
 *
 * Run: node backend/test/buzz_e2e.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const DOCS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const STORE = { jh_honesty_ack: '1', ys_seen: '1', ys_app_promo: '1', jh_zip: '85003', jh_radius: '100',
  jh_zip_coords: JSON.stringify({ 85003: { lat: 33.45, lng: -112.07 } }) };

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { if (ok) passes++; else failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); };

async function open(browser, { native = null, mobile = true, plugin = 'works' }) {
  const origin = native ? 'https://localhost' : 'https://yardscout.io';
  const ctx = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': '*' };
    if (u.pathname.startsWith('/api/ent/')) return route.fulfill({ json: {}, headers });
    if (u.hostname !== 'yardscout.io' && u.origin !== origin) return route.abort();
    const f = path.join(DOCS, path.normalize(decodeURIComponent(u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname)));
    if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '', headers });
    return route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers });
  });
  await page.addInitScript(({ native, plugin, store }) => {
    navigator.sendBeacon = () => true;
    for (const [k, v] of Object.entries(store)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);
    window.__buzz = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (p) => { window.__buzz.push(p); return true; } });
    if (!native) return;
    const L = () => ({ remove() {} });
    window.__purchase = { cancelled: true };
    const Plugins = {
      Purchases: { isEntitled: async () => ({ entitled: false }), restore: async () => ({ entitled: false }), purchase: async () => window.__purchase,
        getProduct: async () => ({ available: true, price: '$8.99', period: '1 month', periodUnit: 'month' }) },
      PushNotifications: { addListener: L, checkPermissions: async () => ({ receive: 'prompt' }), requestPermissions: async () => ({ receive: 'denied' }), register: async () => {} },
      App: { addListener: L, getInfo: async () => ({ version: '1.13.8', build: '51' }), getLaunchUrl: async () => null },
      StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
    };
    if (plugin === 'works') Plugins.Buzz = { feel: async (o) => { window.__buzz.push(o.kind); } };
    if (plugin === 'fails') Plugins.Buzz = { feel: async (o) => { window.__buzz.push(o.kind); throw new Error('no motor'); } };
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => native, Plugins };
  }, { native, plugin, store: STORE });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded && document.querySelector('#live-grid .heart-btn'), null, { timeout: 120000 });
  return { ctx, page, errors };
}

/* Do something, then what the phone felt because of it. */
const felt = async (page, act, arg) => {
  await page.waitForTimeout(200);   // let the page settle
  await page.evaluate(() => { window.__buzz.length = 0; });
  await page.evaluate(act, arg);
  await page.waitForTimeout(120);
  return page.evaluate(() => JSON.stringify(window.__buzz));
};

async function run(browser, name, opts, want) {
  const { ctx, page, errors } = await open(browser, opts);
  const is = async (what, expected, act, arg) => { const got = await felt(page, act, arg); check(`${name}: ${what} -> ${expected}`, got === expected, got); };
  const J = (k) => (want[k] === undefined ? '[]' : JSON.stringify([want[k]]));
  check(`${name}: loading the page buzzes nothing`, await page.evaluate(() => window.__buzz.length) === 0);
  await is('add to the pull sheet', J('add'), () => document.querySelector('#live-grid .heart-btn').click());
  check(`${name}: the car is on the pull sheet`, await page.evaluate(() => Object.keys(savedCars).length) === 1);
  await is('take it off', J('off'), () => document.querySelector('#live-grid .heart-btn.saved').click());
  await is('watch a model', J('win'), () => { addQuickWatch('Honda', 'Accord', null, null, 'card'); });
  await is('the same watch again', '[]', () => { addQuickWatch('Honda', 'Accord', null, null, 'card'); });
  await is('remove a watch', J('off'), () => removeWatchItem(0));
  await is('three watches from one tap', J('win'), () => { for (const m of ['Civic', 'Fit', 'Pilot']) addQuickWatch('Honda', m, null, null, 'search'); });
  check(`${name}: all three are saved`, await page.evaluate(() => loadWatchlist().length) === 3);
  await is('a tab change', '[]', () => { document.querySelector('.tab[data-tab="yards"]').click(); document.querySelector('.tab[data-tab="live"]').click(); });
  await is('opening the Pro sheet', '[]', () => openUpgradeSheet('header'));
  if (opts.native) {
    await is('a cancelled purchase', '[]', () => document.getElementById('iap-subscribe').click());
  }
  await is('the full free pull sheet', '[]', () => {
    const cars = liveInventory.slice(0, FREE_SAVE_CAP + 1).map(vehicleKey);
    for (const k of cars.slice(0, -1)) savedCars[k] = { vin: '', topParts: [] };
    toggleSaved(cars[cars.length - 1]);
    for (const k of cars) delete savedCars[k];
  });
  const key = await page.evaluate(() => { const v = liveInventory.find(x => (x.topParts || []).some(p => p.high > 0)); return vehicleKey(v); });
  await is('opening a car', '[]', (k) => openCarDetail(k), key);
  await is('the free car of the week', J('win'), () => document.querySelector('.free-car-btn').click());
  check(`${name}: the free car is set`, await page.evaluate(() => !!freeCar()));
  if (opts.native) {
    await is('a finished purchase', J('win'), () => { window.__purchase = { entitled: true }; document.getElementById('iap-subscribe').click(); });
  }
  check(`${name}: no page errors`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

const browser = await chromium.launch();
try {
  const KINDS = { add: 'add', off: 'off', win: 'win' };
  await Promise.all([
    run(browser, 'iPhone app', { native: 'ios' }, KINDS),
    run(browser, 'Android app', { native: 'android', plugin: 'fails' }, KINDS),
    run(browser, 'app without the plugin', { native: 'ios', plugin: 'none' }, {}),
  ]);
  await Promise.all([
    run(browser, 'phone browser', { mobile: true }, { add: 16, off: 8, win: [14, 60, 22] }),
    run(browser, 'computer', { mobile: false }, {}),
  ]);
} finally { await browser.close(); }
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
