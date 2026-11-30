/* Browser e2e: the Cars app card on a phone browser (2026-11-30, docs/app.js
 * GET THE APP AFTER THE FIRST CARS). Daily report Nov 23-29: website visitors
 * leave, app users set watches; one store-link tap from the website all week.
 *   A  iPhone, first visit: under the /geo guess no card; a zip entered, the
 *      cars come and the card follows the second row of tiles (after the
 *      "How to read this" note on row one); one button to yardscout.io/app
 *      with its tag, naming the App Store; 44 px targets; it covers no car;
 *      counted 'app-card-shown' once a visit when in view; the first-day
 *      banner stands down once the card has been seen; ✕ hides it, counts
 *      'app-card-x', stays hidden on re-render and on reload (and the banner
 *      with it); 15 days later it is back
 *   B  Android phone, a returning visitor with a saved zip: no banner while
 *      the cars load (it waits, as on a first day, for the card); the card
 *      in view, it stands down; the button names Google Play; a tap counts
 *      store-click + store-click/play-cars and starts the 14 days
 *   C  one model (#cars= link): the watch strip after row one, the card
 *      after row two
 *   D  the card not seen in 30 s: the banner shows; its ✕ starts the same
 *      14 days: the card leaves the list and stays away
 *   E  storage that refuses writes: ✕ still holds for the visit, no errors
 *   F  never: desktop (1280 and a narrow desktop window), the iOS and
 *      Android app shells, Pro, an installed web app, an iPad
 *   G  320 px wide: no sideways scroll, the card inside the screen
 * Offline: serves docs/ on 127.0.0.1 (and https://yardscout.io/ from disk
 * for the app shells), answers /geo with a guess, blocks every other host;
 * yard photos are a 1x1 PNG. The button's navigation is cancelled after the
 * app's own click handlers have run.
 *   node backend/test/app_card_e2e.mjs */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const fileFor = (pathname) => {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  return f.startsWith(DOCS) && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? f : null;
};
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/geo') {
    r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    r.end(JSON.stringify({ ok: true, lat: 37.3, lng: -121.9, city: 'San Jose', region: 'CA', country: 'US' }));
    return;
  }
  const f = fileFor(u.pathname);
  if (!f) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
  desktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
};
const HREF = 'https://yardscout.io/app?utm_source=web&utm_medium=cars&utm_campaign=app-card';
const ZIP = '95112';
const DAY = 86400000;

let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log('  ok   ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? '  -> ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 500) : '')); } };

const browser = await chromium.launch();
/* One visitor. zip: a saved zip (else the first view is the /geo guess).
 * storage: more keys, seeded once per browser (a reload keeps what the app wrote). */
async function open({ ua = UA.iphone, w = 390, h = 844, mobile = true, zip = false, ack = true, storage = {}, native = null, standalone = false, hash = '' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, userAgent: ua, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const q = route.request();
    const u = new URL(q.url());
    if (u.hostname === 'yardscout.io' && q.method() === 'GET') {
      const f = fileFor(u.pathname);
      if (f) return route.fulfill({ path: f, contentType: T[path.extname(f)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
      return route.fulfill({ status: 404, body: '' });
    }
    if (q.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    return route.abort();
  });
  await page.addInitScript(({ zip, ack, storage, native, standalone, ZIP }) => {
    if (standalone) Object.defineProperty(navigator, 'standalone', { get: () => true });
    if (native) {
      const L = () => ({ remove() {} });
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => native, Plugins: {
        Purchases: { isEntitled: async () => ({ entitled: false }), getProduct: async () => ({ available: false }), purchase: async () => ({ cancelled: true }), restore: async () => ({ entitled: false }) },
        PushNotifications: { addListener: L, checkPermissions: async () => ({ receive: 'prompt' }), requestPermissions: async () => ({ receive: 'denied' }), register: async () => {} },
        App: { addListener: L, getInfo: async () => ({ version: '1.12.15', build: '37' }), getLaunchUrl: async () => null },
        Geolocation: { getCurrentPosition: async () => { throw new Error('x'); }, checkPermissions: async () => ({ location: 'prompt' }) },
        StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
      } };
    }
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    if (ack) localStorage.setItem('jh_honesty_ack', '1');
    localStorage.setItem('jh_zip_coords', JSON.stringify({ [ZIP]: { lat: 37.3485, lng: -121.8863 } }));
    localStorage.setItem('jh_radius', '100');
    if (zip) localStorage.setItem('jh_zip', ZIP);
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  }, { zip, ack, storage, native, standalone, ZIP });
  await page.goto(BASE + hash, { waitUntil: 'domcontentloaded' });
  await ready(page);
  return { ctx, page, errors };
}
async function ready(page) {
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded && !placePending()
    && !(typeof _inv !== 'undefined' && _inv && !liveComplete && invViewPending())
    && document.querySelectorAll('#live-grid > .car-tile').length >= 6, null, { timeout: 180000 });
  await page.waitForTimeout(500);
  // What the app counts (analytics are off on 127.0.0.1; track is the one door).
  await page.evaluate(() => { if (!window.__tracked) { window.__tracked = []; window.track = (e) => { window.__tracked.push(String(e)); }; } });
}
const tracked = (page) => page.evaluate(() => window.__tracked.slice());
const card = (page) => page.evaluate(() => {
  const c = document.getElementById('app-card');
  if (!c) return null;
  const grid = document.getElementById('live-grid');
  const kids = [...grid.children], i = kids.indexOf(c);
  const a = c.querySelector('a.app-card-go'), x = c.querySelector('.app-card-x');
  const cr = c.getBoundingClientRect(), ar = a.getBoundingClientRect(), xr = x.getBoundingClientRect();
  const tiles = [...grid.querySelectorAll(':scope > .car-tile')];
  const overlaps = tiles.filter(t => { const r = t.getBoundingClientRect(); return r.bottom > cr.top + 0.5 && r.top < cr.bottom - 0.5 && r.right > cr.left + 0.5 && r.left < cr.right - 0.5; }).length;
  const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
  return {
    tilesBefore: kids.slice(0, i).filter(e => e.classList.contains('car-tile')).length, cols,
    before: kids.slice(0, i).map(e => e.id || e.className.split(' ')[0]),
    text: c.innerText.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), target: a.target, rel: a.rel, label: a.getAttribute('aria-label'),
    btn: { w: ar.width, h: ar.height }, x: { w: xr.width, h: xr.height, label: x.getAttribute('aria-label') },
    fullRow: Math.abs(cr.width - grid.getBoundingClientRect().width) < 2 || cr.width >= tiles[0].getBoundingClientRect().width * cols,
    inScreen: cr.left >= 0 && cr.right <= innerWidth, hscroll: document.documentElement.scrollWidth > innerWidth, overlaps,
  };
});
const promo = (page) => page.evaluate(() => ({ display: getComputedStyle(document.getElementById('app-promo')).display, waiting: !!_promoWait }));
const intoView = async (page) => { await page.evaluate(() => document.getElementById('app-card').scrollIntoView({ block: 'center' })); await page.waitForTimeout(400); };
const stored = (page) => page.evaluate(() => localStorage.getItem('ys_app_card_x'));
// Cancel the link's navigation after the app's own handlers (capture and bubble) ran.
const noNav = (page) => page.evaluate(() => window.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('a[href]')) e.preventDefault(); }));

try {
  /* ---------- A. iPhone, first visit ---------- */
  console.log('A. iPhone, first visit: the guess, then a zip');
  {
    const { page, ctx, errors } = await open({ ack: false });
    const g = await page.evaluate(() => ({ guess: locationIsGuess(), card: !!document.getElementById('app-card'), tiles: document.querySelectorAll('#live-grid > .car-tile').length }));
    ok(g.guess && g.tiles > 0 && !g.card, 'under the /geo guess: cars, and no app card', g);
    ok((await promo(page)).waiting, 'first day: the banner is waiting (third row or 30 s), as before');
    // Enter the zip where the guess line offers it.
    await page.evaluate(() => { const b = document.getElementById('place-line-change'); if (b && !b.hidden && document.getElementById('place-line-form').hidden) b.click(); });
    await page.fill('#place-line-input', ZIP);
    await page.click('#place-line-go');
    await page.waitForFunction(() => !locationIsGuess() && !placePending() && document.querySelectorAll('#live-grid > .car-tile').length >= 6, null, { timeout: 180000 });
    await page.waitForTimeout(600);
    let c = await card(page);
    ok(!!c, 'a zip entered and cars on screen: the app card is in the list', c);
    if (c) {
      ok(c.tilesBefore === 2 * c.cols && c.cols === 2, `after the second row of tiles (${c.tilesBefore} cars before it, ${c.cols} columns)`, c);
      ok(c.before.includes('first-run-note'), 'the "How to read this" note stays after the first row, ahead of the card', c.before);
      ok(/^Get a ping on your phone when a car you want lands\./.test(c.text) && /free app/.test(c.text) && /Get the app/.test(c.text), 'the copy: a ping when a car you want lands, the free app, one button', c.text);
      ok(!/\b(first|only|largest)\b/i.test(c.text), 'no "first", "only" or "largest" in the copy', c.text);
      ok(c.href === HREF && c.target === '_blank' && /noopener/.test(c.rel), 'the button goes to yardscout.io/app with utm_source=web, utm_medium=cars, utm_campaign=app-card', c);
      ok(c.label === 'Get the app on the App Store', 'the button names the App Store for an iPhone', c.label);
      ok(c.btn.h >= 44 && c.x.w >= 44 && c.x.h >= 44 && c.x.label === 'Dismiss', 'button and ✕ are at least 44 px; the ✕ says Dismiss', c);
      ok(c.fullRow && c.overlaps === 0 && c.inScreen && !c.hscroll, 'a full row in the list: covers no car, inside the screen, no sideways scroll', c);
    }
    ok(!(await tracked(page)).includes('app-card-shown'), 'not counted before it is in view');
    await intoView(page);
    let t = await tracked(page);
    ok(t.filter(e => e === 'app-card-shown').length === 1, 'in view: app-card-shown, once', t);
    let p = await promo(page);
    ok(!p.waiting && p.display === 'none', 'the card has been seen: the first-day banner stands down', p);
    // Past the third row (what would have released the banner): still down.
    await page.evaluate(() => { const g = document.getElementById('live-grid'), tl = g.querySelectorAll(':scope > .car-tile'); window.scrollTo(0, scrollY + tl[7].getBoundingClientRect().bottom + 40); });
    await page.waitForTimeout(500);
    p = await promo(page);
    ok(p.display === 'none', 'scrolled past the third row: no banner on top of the ask already made', p);
    await page.evaluate(() => renderLive());
    await page.waitForTimeout(300);
    await intoView(page);
    t = await tracked(page);
    ok(!!(await card(page)) && t.filter(e => e === 'app-card-shown').length === 1, 'the list drawn again: the card is still there, still counted once', t);
    // ✕
    await page.click('#app-card .app-card-x');
    await page.waitForTimeout(200);
    const s = await stored(page);
    t = await tracked(page);
    ok(!(await card(page)) && t.includes('app-card-x') && /^\d{13}$/.test(s || '') && Math.abs(Number(s) - Date.now()) < 60000, '✕: the card goes, app-card-x is counted, the time is kept in this browser', { t, s });
    ok(!t.some(e => e.startsWith('store-click')), '✕ is not a store tap', t);
    await page.evaluate(() => renderLive());
    await page.waitForTimeout(300);
    ok(!(await card(page)), 'dismissed: not back when the list is drawn again');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ready(page);
    await page.waitForTimeout(800);
    p = await promo(page);
    ok(!(await card(page)), 'dismissed: not back after a reload');
    ok(p.display === 'none' && !p.waiting, 'dismissed: no banner either (same 14 days)', p);
    // 15 days on: the card may ask again.
    await page.evaluate((d) => localStorage.setItem('ys_app_card_x', String(Date.now() - 15 * d)), DAY);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ready(page);
    ok(!!(await card(page)), 'fifteen days after the ✕: the card is back');
    ok(!errors.length, 'no page errors', errors);
    await ctx.close();
  }

  /* ---------- B. Android, returning visitor ---------- */
  console.log('B. Android phone, a returning visitor');
  {
    const { page, ctx, errors } = await open({ ua: UA.android, w: 412, h: 915, zip: true, storage: { ys_first_day: 'Sun Nov 01 2026' } });
    let p = await promo(page);
    ok(p.display === 'none', 'a later day with a saved zip: no banner while the cars load (the card is this visit’s ask)', p);
    const c = await card(page);
    ok(!!c && c.tilesBefore === 2 * c.cols, 'the card after the second row', c);
    ok(c && c.href === HREF && c.label === 'Get the app on Google Play', 'the button: the same tagged link, naming Google Play', c);
    await intoView(page);
    p = await promo(page);
    ok(p.display === 'none' && !p.waiting, 'the card in view: the banner stands down for the visit', p);
    await noNav(page);
    await page.click('#app-card .app-card-go');
    await page.waitForTimeout(200);
    const t = await tracked(page);
    ok(t.includes('store-click/play-cars'), 'a tap counts store-click/play-cars (the email: "Cars app card")', t);
    ok(!t.includes('app-card-x'), 'a tap is not a dismiss', t);
    ok(/^\d{13}$/.test((await stored(page)) || ''), 'a tap starts the 14 days too');
    ok((await promo(page)).display === 'none', 'after the tap: no banner');
    ok(!errors.length, 'no page errors', errors);
    await ctx.close();
  }

  /* ---------- C. one model ---------- */
  console.log('C. A one-model list (#cars= link)');
  {
    const { page, ctx } = await open({ zip: true, hash: '#cars=Toyota|Camry' });
    await page.waitForTimeout(500);
    const c = await card(page);
    const stripAt = await page.evaluate(() => { const g = document.getElementById('live-grid'), kids = [...g.children], s = g.querySelector(':scope > .watch-strip');
      return s ? kids.slice(0, kids.indexOf(s)).filter(e => e.classList.contains('car-tile')).length : -1; });
    ok(stripAt === 2 && !!c && c.tilesBefore === 4, 'the watch strip after row one, the app card after row two', { stripAt, c: c && c.tilesBefore });
    await ctx.close();
  }

  /* ---------- D. the banner's ✕ ---------- */
  console.log('D. The banner’s ✕ starts the same 14 days');
  {
    const { page, ctx } = await open({ zip: true, h: 640, storage: { ys_first_day: 'Sun Nov 01 2026' } });
    // The card not yet seen when the banner's 30 s run out: the banner shows.
    const w = await promo(page);
    await page.evaluate(() => appPromoRelease());
    await page.waitForTimeout(200);
    ok(w.waiting && (await promo(page)).display !== 'none' && !!(await card(page)), 'the card not seen in 30 s: the banner shows, the card is in the list below', w);
    await page.click('#app-promo-close');
    await page.waitForTimeout(200);
    ok(!(await card(page)) && /^\d{13}$/.test((await stored(page)) || ''), 'the banner closed: the card leaves the list and the 14 days start');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ready(page);
    ok(!(await card(page)), 'and stays away after a reload');
    await ctx.close();
  }

  /* ---------- E. storage that refuses writes ---------- */
  console.log('E. Storage that refuses writes');
  {
    const { page, ctx, errors } = await open({ zip: true });
    ok(!!(await card(page)), 'the card is there');
    await page.evaluate(() => { Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); }; });
    await intoView(page);
    await page.click('#app-card .app-card-x');
    await page.waitForTimeout(200);
    await page.evaluate(() => renderLive());
    await page.waitForTimeout(300);
    ok(!(await card(page)) && (await tracked(page)).includes('app-card-x'), 'the ✕ still works and holds for the visit');
    ok(!errors.length, 'no page errors', errors);
    await ctx.close();
  }

  /* ---------- F. never ---------- */
  console.log('F. Never there');
  for (const [name, o] of [
    ['desktop 1280', { ua: UA.desktop, w: 1280, h: 900, mobile: false, zip: true }],
    ['a narrow desktop window (390 px, desktop browser)', { ua: UA.desktop, w: 390, h: 844, mobile: false, zip: true }],
    ['an iPad (reports as a Mac)', { ua: UA.ipad, w: 820, h: 1180, zip: true }],
    ['the iOS app shell', { ua: UA.iphone, zip: true, native: 'ios' }],
    ['the Android app shell', { ua: UA.android, w: 412, h: 915, zip: true, native: 'android' }],
    ['Pro', { zip: true, storage: { jh_pro: '1', jh_pro_source: 'account' } }],
    ['an installed web app', { zip: true, standalone: true }],
  ]) {
    const { page, ctx, errors } = await open(o);
    await page.evaluate(() => { window.scrollTo(0, 600); renderLive(); });
    await page.waitForTimeout(400);
    const n = await page.evaluate(() => ({ card: !!document.getElementById('app-card'), tiles: document.querySelectorAll('#live-grid > .car-tile').length }));
    ok(n.tiles >= 6 && !n.card, `${name}: cars, and no app card`, n);
    if (name === 'desktop 1280') ok(!errors.length, 'desktop: no page errors', errors);
    await ctx.close();
  }

  /* ---------- G. 320 px ---------- */
  console.log('G. 320 px');
  {
    const { page, ctx } = await open({ w: 320, h: 640, zip: true });
    await intoView(page);
    const c = await card(page);
    ok(!!c && c.inScreen && !c.hscroll && c.btn.h >= 44, '320 px: the card fits, no sideways scroll', c);
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
console.log(fail ? 'FAILED' : 'ALL PASS');
process.exit(fail ? 1 : 0);
