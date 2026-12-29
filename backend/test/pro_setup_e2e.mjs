/* E2E: unlocking Pro with an emailed code in the apps, and the one step
 * offered right after Pro starts (docs/app.js WEB PRO, RIGHT AFTER PRO STARTS,
 * EMAIL ALERTS; 2026-12-24).
 *
 * Unlock   from 2026-11-05 to 2026-12-24 the apps showed "Already have Pro?"
 *          but its buttons did nothing. In both shells: the code is asked for,
 *          a wrong one is answered, the right one turns Pro on, the phone's
 *          watches register as Pro, no web billing is asked or shown, a store
 *          that says "not subscribed" at the next start does not take it away,
 *          the server's "lapsed" does, a server that is down does not
 * Apps     after a purchase: the car it was bought over becomes a watch and
 *          notifications turn on, in one tap; refused notifications keep the
 *          watch; no zip saved: every yard; watches with pushes off;
 *          everything set: a confirmation without a button; no car: the form
 * Web      from a car's locked price through the Stripe redirect back: no pitch
 *          and no second buy button while Pro turns on, then "Email me" makes
 *          the watch and turns the emails on; a second browser adds its watches
 *          to the list and says so; a removal names what was sent before;
 *          Pro at a start with the emails never set up is told once
 * Every request is answered here: docs/ from disk, the two APIs by this file.
 *
 * Run: node backend/test/pro_setup_e2e.mjs   (SHOTS=<dir> saves screenshots) */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DOCS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs');
const SHOTS = process.env.SHOTS || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const UA = { ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36' };
let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { if (ok) passes++; else failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + String(detail).slice(0, 500)}`); };
const fileFor = (pathname) => {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  return f.startsWith(DOCS) && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? f : null;
};

const PHX = { lat: 33.45, lng: -112.07 };
const ZIP = { jh_zip: '85003', jh_zip_coords: JSON.stringify({ 85003: PHX }), jh_radius: '100' };
const QUIET = { jh_honesty_ack: '1', ys_seen: '1', ys_app_promo: '1' };
const WL = 'yardscout_watchlist';
const W = (make, model, i, extra = {}) => ({ make, model, yrMin: null, yrMax: null, matchOnly: false, radiusMi: 100, ...PHX, driveFilter: '', trimFilter: '', addedAt: `2026-11-0${i}T10:00:00.000Z~w${i}xyz`, ...extra });
const TWO = JSON.stringify([W('Toyota', 'Camry', 1), W('Honda', 'Accord', 2)]);
const EMAIL = 'member@example.com', TOKEN = 'ab'.repeat(32);
const MEMBER = { jh_pro: '1', jh_pro_source: 'account', ys_ent_token: TOKEN, ys_ent_email: EMAIL, ys_ent_src: 'stripe', ys_ent_checked: String(Date.now()) };

/* The two servers, per visitor. api.list = what is stored for this email's
 * alert emails; the merge itself is the server's (email_alerts_e2e.mjs). */
const later = (ms) => (ms ? new Promise(r => setTimeout(r, ms)) : null);
const server = (o = {}) => ({ pro: true, statusCode: 200, sessionAfter: 0, session: null, ent: [], codes: [], syncs: [], regs: [], statusAsked: 0,
  list: { synced: false, enabled: false, elsewhere: 0, own: 0, ...(o.list || {}) }, ...o, ...(o.list ? { list: { synced: false, enabled: false, elsewhere: 0, own: 0, ...o.list } } : {}) });

async function open(browser, { native = null, storage = {}, api = server(), w = 390, h = 844, perm = 'granted', permNow = 'prompt', purchase = null, entitled = false, dark = false, at = '/', geo = false, ctx = null } = {}) {
  const origin = native ? 'https://localhost' : 'https://yardscout.io';
  const own = !ctx;
  if (own) {
    ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, colorScheme: dark ? 'dark' : 'light',
      userAgent: UA[native === 'android' ? 'android' : 'ios'], serviceWorkers: 'block' });
    await ctx.route('**/*', async (route) => {
      const req = route.request(), u = new URL(req.url());
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const say = (json, status = 200) => route.fulfill({ status, json, headers: cors });
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const body = () => { try { return JSON.parse(req.postData() || '{}'); } catch (e) { return {}; } };
      if (u.pathname.startsWith('/api/ent/')) {
        const what = u.pathname.slice('/api/ent/'.length);
        api.ent.push(what);
        if (what === 'config') return say({ billing: true, trialDays: 7 });
        if (what === 'request-code') { api.codes.push(body().email); return say({ ok: true, message: 'Check your email for the 6-digit code.' }); }
        if (what === 'redeem-code') return body().code === '123456' ? say({ pro: true, token: TOKEN, expiresAt: null, source: 'stripe', trial: false, trialEndsAt: null }) : say({ error: 'bad_code', message: 'That code didn’t match. Request a new one.' }, 400);
        if (what === 'status') return api.statusCode === 200 ? say({ pro: api.pro, source: 'stripe' }) : say({}, api.statusCode);
        if (what === 'checkout') return say({ url: 'https://yardscout.io/?entco=cs_test_1' });
        if (what === 'checkout-session') return api.sessionAfter-- > 0 || !api.session ? say({ pro: false }) : say(api.session);
        return say({}, 404);
      }
      if (u.hostname === 'yardscout-api.yardscout.workers.dev') {
        if (u.pathname === '/v1/email-alerts/status') { api.statusAsked++; const now = { pro: true, email: EMAIL, enabled: api.list.enabled, synced: api.list.synced, watches: api.list.own + api.list.elsewhere }; await later(api.statusWait); return say(now); }
        if (u.pathname === '/v1/email-alerts/sync') {
          const b = body();
          api.syncs.push(b);
          await later(api.syncWait);
          if (api.failSync) return say({ error: 'x' }, 500);
          api.list = { synced: true, enabled: b.enabled !== false, own: b.watches.length, elsewhere: b.enabled === false ? 0 : api.list.elsewhere };
          return say({ ok: true, email: EMAIL, enabled: api.list.enabled, watches: api.list.own + api.list.elsewhere, own: api.list.own, saved: (b.saved || []).length });
        }
        if (u.pathname === '/v1/device/register') { api.regs.push(body()); return say({ ok: true, push: true }); }
        return say({}, 404);
      }
      if (/api\.zippopotam\.us/.test(u.hostname)) return say({ places: [{ latitude: String(PHX.lat), longitude: String(PHX.lng) }] });
      if (geo && u.pathname === '/geo') return say({ ok: true, lat: PHX.lat, lng: PHX.lng, city: 'Phoenix', region: 'AZ', country: 'US' });
      if (u.hostname === 'yardscout.io' || u.origin === origin) {
        const f = fileFor(u.pathname);
        return f ? route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: cors }) : route.fulfill({ status: 404, headers: cors, body: '' });
      }
      return route.abort();
    });
    await ctx.addInitScript(({ native, storage, perm, permNow, purchase, entitled }) => {
      navigator.sendBeacon = () => true;
      if (!localStorage.getItem('__seeded')) { for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); localStorage.setItem('__seeded', '1'); }
      document.addEventListener('DOMContentLoaded', () => {
        const st = document.createElement('style');
        st.textContent = '*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important;animation-duration:0s!important;animation-delay:0s!important}';
        document.head.appendChild(st);
      });
      if (!native) return;
      const pn = {}, calls = window.__calls = [];
      let now = permNow;
      window.__app = {};
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => native, Plugins: {
        Purchases: { isEntitled: async () => ({ entitled: !!entitled }), getProduct: async () => ({ available: true, price: '$8.99', displayName: 'YardScout Pro', period: '1 month', periodUnit: 'month' }),
          purchase: async () => { calls.push('purchase'); return purchase || { entitled: false, cancelled: true }; }, restore: async () => ({ entitled: !!entitled }) },
        PushNotifications: { addListener: (n, f) => { pn[n] = f; return { remove() {} }; }, checkPermissions: async () => ({ receive: now }),
          requestPermissions: async () => { calls.push('ask'); now = perm; return { receive: perm }; },
          register: async () => { calls.push('register'); setTimeout(() => pn.registration && pn.registration({ value: 'cd'.repeat(32) }), 60); } },
        App: { addListener: (n, f) => { (window.__app[n] = window.__app[n] || []).push(f); return { remove() {} }; }, getInfo: async () => ({ version: '1.13.9', build: '55' }), getLaunchUrl: async () => null },
        Geolocation: { getCurrentPosition: async () => { throw new Error('x'); }, checkPermissions: async () => ({ location: 'prompt' }) },
        StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
      } };
    }, { native, storage, perm, permNow, purchase, entitled });
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  await page.goto(origin + at, { waitUntil: 'domcontentloaded' });
  if (dark) await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded, null, { timeout: 180000 });
  await page.waitForTimeout(300);
  return { ctx, page, errors, api, origin };
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const text = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); return el && el.getClientRects().length ? el.innerText.replace(/\s+/g, ' ').trim() : null; }, sel);
const watches = (page) => page.evaluate(() => loadWatchlist());
const waitFor = async (fn, ms = 8000) => { for (let i = 0; i * 100 < ms; i++) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 100)); } return null; };
// The app's own Pro sheet for a car with a part list whose body years are known.
const openForCar = (page) => page.evaluate(async () => {
  await loadInterchange();
  const v = liveInventory.find(x => x.make === 'Toyota' && x.model === 'Tacoma' && x.year >= 2006 && x.year <= 2014 && x.topParts && x.topParts.length > 3);
  openUpgradeSheet('part-value', encodeURIComponent(vehicleKey(v)));
  const w = pfGenWindow(v.make, v.model, v.year);
  return { make: v.make, model: v.model, lo: w[0], hi: w[1], label: `${yearsLabel(w[0], w[1])} ${v.make} ${v.model}` };
});
const toast = (page) => page.evaluate(() => {
  const el = document.getElementById('watch-toast');
  if (!el || !el.classList.contains('show')) return null;
  const b = el.querySelector('[data-act="setup"]'), r = el.getBoundingClientRect(), br = b && b.getBoundingClientRect();
  return { text: el.querySelector('.watch-toast-head > span').innerText.replace(/\s+/g, ' ').trim() + ' | ' + (el.querySelector('.watch-toast-next > span') ? el.querySelector('.watch-toast-next > span').innerText.replace(/\s+/g, ' ').trim() : ''),
    button: b ? b.innerText.trim() : '', tall: br ? Math.round(br.height) : 0, inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && (!br || (br.right <= r.right && br.bottom <= r.bottom)),
    over: el.scrollWidth > el.clientWidth + 1 };
});
const sheetSetup = (page) => page.evaluate(() => {
  const el = document.getElementById('pro-setup'), b = document.getElementById('pro-setup-go'), shown = el && el.getClientRects().length > 0;
  const r = shown && el.getBoundingClientRect(), br = b && b.getBoundingClientRect();
  return { title: document.getElementById('pro-title').textContent, text: shown ? el.querySelector('span').innerText.replace(/\s+/g, ' ').trim() : '', button: b ? b.innerText.trim() : '',
    inside: !shown || (r.left >= 0 && r.right <= innerWidth && (!br || (br.right <= r.right && br.height >= 44 && br.bottom <= innerHeight))), open: document.getElementById('upgrade-sheet').classList.contains('open') };
});
const noErrors = (v, name) => check(`${name}: no page errors`, v.errors.length === 0, JSON.stringify(v.errors));

/* ---- 1. "Already have Pro?" in the app shells ---- */
async function unlock(browser, native) {
  const api = server();
  const push = { ys_push_on: '1', ys_push_token: 'cd'.repeat(32) };
  const v = await open(browser, { native, api, permNow: 'granted', storage: { ...QUIET, ...ZIP, ...push, [WL]: JSON.stringify([W('Toyota', 'Camry', 1)]) } });
  const { page } = v, at = `unlock, ${native}`;
  await waitFor(() => api.regs.length);
  check(`${at}: registered as free before`, api.regs.length && api.regs.every(r => r.tier !== 'pro'), JSON.stringify(api.regs.map(r => r.tier)));
  await page.evaluate(() => openUpgradeSheet('header-pill'));
  await page.click('#ent-redeem summary');
  await page.fill('#ent-email', EMAIL);
  await page.click('#ent-send-code');
  check(`${at}: "Email code" asks the server`, !!await waitFor(() => api.codes.length === 1) && api.codes[0] === EMAIL, JSON.stringify(api.codes));
  check(`${at}: the code field appears`, !!await waitFor(() => text(page, '#ent-code-row')));
  await page.fill('#ent-code', '000000');
  await page.click('#ent-redeem-btn');
  check(`${at}: a wrong code is answered, still free`, /didn’t match/.test(await waitFor(async () => { const t = await text(page, '#ent-status'); return /match/.test(t || '') && t; }) || '') && !await page.evaluate(() => isPro()));
  const before = api.regs.length;
  await page.fill('#ent-code', '123456');
  await page.click('#ent-redeem-btn');
  await waitFor(() => page.evaluate(() => isPro()));
  check(`${at}: the right code turns Pro on`, await page.evaluate(() => isPro() && localStorage.getItem('jh_pro_source') === 'account'));
  await waitFor(() => api.regs.length > before);
  check(`${at}: the phone's watches push as Pro from now on`, api.regs.length > before && api.regs[api.regs.length - 1].tier === 'pro', JSON.stringify(api.regs.map(r => r.tier)));
  const s = await sheetSetup(page);
  check(`${at}: the sheet confirms it, nothing left to set up`, s.open && s.title === 'You’re Pro, all set' && s.text === 'Your watch pushes within hours now.' && !s.button, JSON.stringify(s));
  await shot(page, `unlock_${native}`);
  await page.evaluate(() => { document.getElementById('upgrade-pro-state').scrollIntoView({ block: 'center' }); });
  check(`${at}: says which email, offers no web billing`, /Pro is unlocked on this device/.test(await text(page, '#ent-pro-status') || '') && !await text(page, '#ent-portal'));
  check(`${at}: the web's billing was never asked`, !api.ent.some(x => /config|checkout|portal/.test(x)), JSON.stringify(api.ent));

  // Next start: the store knows no subscription. The emailed unlock stays.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded, null, { timeout: 180000 });
  await page.waitForTimeout(1200);
  check(`${at}: still Pro after a restart`, await page.evaluate(() => isPro()));
  // A day later the app comes to the front: server down keeps it, "lapsed" ends it.
  const wake = async (code, pro) => {
    api.statusCode = code; api.pro = pro;
    const n = api.ent.length;
    await page.evaluate(() => { localStorage.setItem('ys_ent_checked', String(Date.now() - 25 * 3600e3)); for (const f of window.__app.appStateChange) f({ isActive: true }); });
    const asked = await waitFor(() => api.ent.length > n, 4000);
    await page.waitForTimeout(300);
    // The answer that ends Pro may take longer to arrive on a busy computer.
    if (code === 200 && !pro) await page.waitForFunction(() => !isPro(), null, { timeout: 6000 }).catch(() => {});
    return asked ? page.evaluate(() => isPro()) : 'the server was not asked';
  };
  check(`${at}: the server down keeps Pro`, await wake(503, true) === true);
  check(`${at}: the server says active: Pro`, await wake(200, true) === true);
  const regs = api.regs.length;
  check(`${at}: the server says lapsed: Pro ends`, await wake(200, false) === false);
  await waitFor(() => api.regs.length > regs);
  check(`${at}: ...and the phone registers as free`, api.regs[api.regs.length - 1].tier !== 'pro', JSON.stringify(api.regs.map(r => r.tier)));
  noErrors(v, at);
  await v.ctx.close();
}

/* ---- 2. after a purchase in the apps ---- */
const BOUGHT = { entitled: true };
async function buy(v) {
  await v.page.waitForFunction(() => /\$8\.99/.test(document.getElementById('iap-subscribe').textContent), null, { timeout: 10000 });
  await v.page.click('#iap-subscribe');
  await v.page.waitForFunction(() => isPro(), null, { timeout: 10000 });
  await waitFor(() => toast(v.page));
}
async function appCar(browser, native, w, dark) {
  const api = server();
  const v = await open(browser, { native, api, w, h: w === 320 ? 568 : 844, dark, purchase: BOUGHT, storage: { ...QUIET, ...ZIP } });
  const { page } = v, at = `bought over a car, ${native} ${w}${dark ? ' dark' : ''}`;
  const car = await openForCar(page);
  await buy(v);
  let t = await toast(page);
  check(`${at}: the sheet closes and one step is offered`, !(await sheetSetup(page)).open && t && t.text === `You’re Pro. Everything is unlocked. | Want a push when the next ${car.label} lands?` && t.button === 'Alert me', JSON.stringify(t));
  check(`${at}: the card fits the screen, a full-size button`, t && t.inside && !t.over && t.tall >= 40, JSON.stringify(t));
  await shot(page, `app_car_${native}_${w}${dark ? '_dark' : ''}`);
  await page.click('#watch-toast [data-act="setup"]');
  t = await waitFor(async () => { const x = await toast(page); return x && /^Watching/.test(x.text) && x; });
  const list = await watches(page);
  check(`${at}: one tap makes the watch, in that body's years`, list.length === 1 && list[0].make === car.make && list[0].model === car.model && list[0].yrMin === car.lo && list[0].yrMax === car.hi && list[0].radiusMi === 100, JSON.stringify(list));
  check(`${at}: ...asks for notifications and registers the phone`, (await page.evaluate(() => window.__calls.join())) === 'purchase,ask,register', await page.evaluate(() => window.__calls.join()));
  check(`${at}: ...and says so`, t && t.text.startsWith(`Watching ${car.label} within 100 mi. You’ll get a push within hours of one landing.`), JSON.stringify(t));
  await waitFor(() => api.regs.some(r => (r.watches || []).length));
  const reg = api.regs[api.regs.length - 1];
  check(`${at}: the server has the phone as Pro with that watch`, reg && reg.tier === 'pro' && reg.watches.length === 1 && reg.watches[0].model === car.model, JSON.stringify(reg));
  await shot(page, `app_car_done_${native}_${w}${dark ? '_dark' : ''}`);
  await page.evaluate(() => openUpgradeSheet('header-pill'));
  const s = await sheetSetup(page);
  check(`${at}: the member's sheet has nothing more to offer`, s.title === 'What you have with Pro' && !s.text, JSON.stringify(s));
  noErrors(v, at);
  await v.ctx.close();
}
async function appRefused(browser) {
  const end = Date.now() + 7 * 86400000;
  const v = await open(browser, { native: 'android', perm: 'denied', purchase: { entitled: true, trial: true, expires: end }, storage: { ...QUIET, ...ZIP } });
  const { page } = v, at = 'trial, notifications refused, android';
  const car = await openForCar(page);
  await buy(v);
  let t = await toast(page);
  const day = new Date(end).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  check(`${at}: says until when it is free`, t && t.text.startsWith(`You’re Pro, free until ${day}.`), JSON.stringify(t));
  await page.click('#watch-toast [data-act="setup"]');
  t = await waitFor(async () => { const x = await toast(page); return x && /^Watching/.test(x.text) && x; });
  check(`${at}: the watch is kept, and where to turn them on is said`, (await watches(page)).length === 1 && t && /Notifications are off for YardScout in Android Settings/.test(t.text), JSON.stringify(t));
  await page.evaluate(() => openUpgradeSheet('header-pill'));
  const s = await sheetSetup(page);
  check(`${at}: the Pro sheet keeps the step`, s.text === 'Your watch can push you within hours now, but notifications are off.' && s.button === 'Turn on', JSON.stringify(s));
  await shot(page, 'app_sheet_step');
  noErrors(v, at);
  await v.ctx.close();
  return car;
}
async function noZip(browser) {
  // The app with no place at all: Pro watches every yard, and the card says so.
  let v = await open(browser, { native: 'ios', purchase: BOUGHT, storage: { ...QUIET, jh_radius: '100' } });
  const car = { make: 'Toyota', model: 'Tacoma' };   // from a shared car's sheet: without a zip none is listed
  const over = (page) => page.evaluate((c) => { openUpgradeSheet('header-pill'); _proCar = { ...c, year: 2008 }; }, car);
  await over(v.page);
  await buy(v);
  await v.page.click('#watch-toast [data-act="setup"]');
  let t = await waitFor(async () => { const x = await toast(v.page); return x && /^Watching/.test(x.text) && x; });
  let list = await watches(v.page);
  check('no place saved, app: the watch covers every yard, and says so', list.length === 1 && list[0].radiusMi === null && t && /^Watching .*Toyota Tacoma at any distance\. You’ll get a push/.test(t.text), JSON.stringify([list, t]));
  noErrors(v, 'no place, app');
  await v.ctx.close();
  // The website with a guessed place: never a watch's centre, so it is asked for.
  const api = server();
  v = await open(browser, { api, geo: true, storage: { ...QUIET, ...MEMBER, ys_pro_setup: '1' } });
  await over(v.page);
  await v.page.evaluate(() => { _proCar = { make: 'Toyota', model: 'Tacoma', year: 2008 }; closeUpgradeSheet(); showProSetup('start'); });
  check('a guessed place: the test has one', await v.page.evaluate(() => locationIsGuess()));
  await v.page.click('#watch-toast [data-act="setup"]');
  await v.page.waitForSelector('#watch-toast.show #watch-toast-zip', { timeout: 5000 }).catch(() => {});
  check('a guessed place: the card asks for the zip', await v.page.evaluate(() => !!document.getElementById('watch-toast-zip')) && (await watches(v.page)).length === 0);
  await v.page.fill('#watch-toast-zip', '85003');
  await v.page.click('#watch-toast [data-act="zip"]');
  t = await waitFor(async () => { const x = await toast(v.page); return x && /^Watching/.test(x.text) && x; });
  list = await watches(v.page);
  check('a guessed place: then the same tap finishes', list.length === 1 && list[0].model === car.model && Math.abs(list[0].lat - PHX.lat) < 0.01 && t && /We’ll email/.test(t.text) && api.list.enabled, JSON.stringify([list, t, api.list]));
  noErrors(v, 'a guessed place');
  await v.ctx.close();
}
async function appOther(browser) {
  // Watches, pushes off.
  let v = await open(browser, { native: 'ios', purchase: BOUGHT, storage: { ...QUIET, ...ZIP, [WL]: TWO } });
  await v.page.evaluate(() => openUpgradeSheet('header-pill'));
  await buy(v);
  let t = await toast(v.page);
  check('two watches, pushes off: offered to turn on', t && /Your 2 watches can push you within hours now, but notifications are off\.$/.test(t.text) && t.button === 'Turn on', JSON.stringify(t));
  await v.page.click('#watch-toast [data-act="setup"]');
  t = await waitFor(async () => { const x = await toast(v.page); return x && /^Notifications are on/.test(x.text) && x; });
  check('...one tap turns them on, the watches are as they were', !!t && await v.page.evaluate((k) => localStorage.getItem(k), WL) === TWO, JSON.stringify(t));
  noErrors(v, 'pushes off');
  await v.ctx.close();
  // Everything set.
  v = await open(browser, { native: 'android', purchase: BOUGHT, permNow: 'granted', storage: { ...QUIET, ...ZIP, [WL]: TWO, ys_push_on: '1', ys_push_token: 'cd'.repeat(32) } });
  await v.page.evaluate(() => openUpgradeSheet('header-pill'));
  await buy(v);
  t = await toast(v.page);
  check('watches and pushes on: a confirmation, no button', t && t.text === 'You’re Pro. Everything is unlocked. | Your 2 watches push within hours now.' && !t.button, JSON.stringify(t));
  noErrors(v, 'everything set');
  await v.ctx.close();
  // No watch, no car.
  v = await open(browser, { native: 'ios', purchase: BOUGHT, storage: { ...QUIET, ...ZIP } });
  await v.page.evaluate(() => openUpgradeSheet('header-pill'));
  await buy(v);
  t = await toast(v.page);
  check('no watch and no car known: pick one', t && /Pick the car you’re after\. We’ll push you within hours of one landing\.$/.test(t.text) && t.button === 'Pick a car', JSON.stringify(t));
  await v.page.click('#watch-toast [data-act="setup"]');
  await v.page.waitForTimeout(500);
  const f = await v.page.evaluate(() => ({ tab: (document.querySelector('.tab.active') || {}).dataset && document.querySelector('.tab.active').dataset.tab, form: !!(document.getElementById('alert-make') || { getClientRects: () => [] }).getClientRects().length }));
  check('...opens the watch form in Alerts', f.tab === 'alerts' && f.form, JSON.stringify(f));
  noErrors(v, 'pick a car');
  await v.ctx.close();
}

/* ---- 3. the website ---- */
async function webBuy(browser, w, dark) {
  const api = server({ sessionAfter: 1, session: { pro: true, trial: false, email: EMAIL, token: TOKEN, expiresAt: null } });
  const v = await open(browser, { api, w, h: w === 320 ? 568 : 844, dark, storage: { ...QUIET, ...ZIP } });
  const { page } = v, at = `web purchase ${w}${dark ? ' dark' : ''}`;
  const car = await openForCar(page);
  await page.waitForFunction(() => document.getElementById('ent-buy').style.display !== 'none', null, { timeout: 10000 });
  await page.click('#ent-checkout');
  // Back from Stripe (the stub sends the browser straight there).
  await page.waitForFunction(() => /Checkout complete/.test((document.getElementById('pro-title') || {}).textContent || ''), null, { timeout: 15000 });
  await page.waitForTimeout(400);
  const wait = await page.evaluate(() => ({ lead: document.getElementById('pro-proof').textContent, foot: getComputedStyle(document.getElementById('upgrade-foot')).display, redeem: document.getElementById('ent-redeem').getClientRects().length, points: document.getElementById('pro-points').children.length, eyebrow: document.getElementById('pro-eyebrow').textContent }));
  check(`${at}: while Pro turns on: no pitch, no second buy button`, /^Turning Pro on/.test(wait.lead) && wait.foot === 'none' && !wait.redeem && !wait.points && wait.eyebrow === 'YardScout Pro', JSON.stringify(wait));
  await page.waitForFunction(() => isPro() && /You’re Pro/.test(document.getElementById('pro-title').textContent), null, { timeout: 15000 });
  let s = await sheetSetup(page);
  check(`${at}: then the one thing left, for the car it was bought over`, s.title === 'You’re Pro. One thing left' && s.text === `Want an email when the next ${car.label} lands?` && s.button === 'Email me' && s.inside, JSON.stringify(s));
  await shot(page, `web_bought_${w}${dark ? '_dark' : ''}`);
  await page.click('#pro-setup-go');
  await waitFor(async () => /^Watching/.test((await sheetSetup(page)).text));
  s = await sheetSetup(page);
  const list = await watches(page);
  check(`${at}: one tap makes the watch and turns the emails on`, list.length === 1 && list[0].yrMin === car.lo && list[0].yrMax === car.hi && api.syncs.some(b => b.enabled === true && b.watches.length === 1), JSON.stringify([list, api.syncs]));
  check(`${at}: ...and says where they go`, s.title === 'You’re Pro, all set' && s.text === `Watching ${car.label} within 100 mi. We’ll email ${EMAIL} the day a scan finds one.` && !s.button, JSON.stringify(s));
  await shot(page, `web_done_${w}${dark ? '_dark' : ''}`);
  check(`${at}: the first sync names nothing sent before`, api.syncs[0] && api.syncs[0].had && api.syncs[0].had.watches.length === 0, JSON.stringify(api.syncs[0]));
  if (w === 390 && !dark) {
    await page.click('#upgrade-close');
    await page.click('.tab[data-tab="alerts"]');
    await page.waitForTimeout(500);
    check(`${at}: the switch in Alerts is on`, await page.evaluate(() => document.getElementById('email-alerts-toggle').checked));
    // Removing it again: the server learns it was this browser's.
    const n = api.syncs.length;
    await page.evaluate(() => { const l = loadWatchlist(); saveWatchlist(l.slice(1)); });
    await waitFor(() => api.syncs.length > n, 6000);
    const b = api.syncs[api.syncs.length - 1];
    check(`${at}: a removal names what was sent before`, api.syncs.length > n && b.watches.length === 0 && b.had.watches.length === 1 && b.had.watches[0].model === car.model, JSON.stringify(b));
  }
  noErrors(v, at);
  await v.ctx.close();
}
async function webUnconfirmed(browser) {
  const v = await open(browser, { api: server({ session: null }), storage: { ...QUIET, ...ZIP }, at: '/?entco=cs_test_2' });
  const { page } = v, at = 'web purchase not confirmed in 20 s';
  const ok = await waitFor(async () => /Activation can take a minute/.test(await text(page, '#ent-status') || ''), 30000);
  const st = await page.evaluate(() => ({ pro: isPro(), lead: document.getElementById('pro-proof').textContent, foot: getComputedStyle(document.getElementById('upgrade-foot')).display, eyebrow: document.getElementById('pro-eyebrow').textContent }));
  check(`${at}: says so and opens "Already have Pro?", no second buy button, no trial offer`, !!ok && !st.pro && /isn’t on yet/.test(st.lead) && st.foot === 'none' && st.eyebrow === 'YardScout Pro', JSON.stringify([ok, st]));
  await shot(page, 'web_unconfirmed');
  noErrors(v, at);
  await v.ctx.close();
}
async function webSecondBrowser(browser) {
  const redeem = async (v) => {
    await v.page.evaluate(() => openUpgradeSheet('header-pill'));
    await v.page.click('#ent-redeem summary');
    await v.page.fill('#ent-email', EMAIL);
    await v.page.click('#ent-send-code');
    await waitFor(() => text(v.page, '#ent-code-row'));
    await v.page.fill('#ent-code', '123456');
    await v.page.click('#ent-redeem-btn');
    await v.page.waitForFunction(() => isPro() && /You’re Pro/.test(document.getElementById('pro-title').textContent), null, { timeout: 15000 });
  };
  // Emails are on, with one watch from another browser; two watches here.
  let api = server({ list: { synced: true, enabled: true, elsewhere: 1 } });
  let v = await open(browser, { api, storage: { ...QUIET, ...ZIP, [WL]: TWO } });
  await redeem(v);
  let s = await sheetSetup(v.page);
  check('second browser: its watches join the list', api.syncs.length === 1 && api.syncs[0].enabled === true && api.syncs[0].watches.length === 2 && api.syncs[0].had.watches.length === 0, JSON.stringify(api.syncs));
  check('second browser: all of them are said to email', s.title === 'You’re Pro, all set' && s.text === `Your 3 watches email ${EMAIL} the day one lands.` && !s.button, JSON.stringify(s));
  await v.page.click('#upgrade-close');
  await v.page.click('.tab[data-tab="alerts"]');
  await v.page.waitForTimeout(600);
  const line = await text(v.page, '#email-alerts-status');
  check('second browser: Alerts says one comes from elsewhere, and how to drop it', /That includes a watch from another browser of yours; switch this off and on to drop it\./.test(line || ''), line);
  await v.page.evaluate(() => document.getElementById('email-alerts-panel').scrollIntoView({ block: 'center' }));
  await shot(v.page, 'web_alerts_elsewhere');
  // Off and on: only this browser's list is left.
  await v.page.click('#email-alerts-toggle', { force: true });
  await waitFor(() => api.list.enabled === false);
  await v.page.waitForTimeout(200);
  await v.page.click('#email-alerts-toggle', { force: true });
  await waitFor(() => api.list.enabled === true);
  await v.page.waitForTimeout(300);
  check('second browser: off and on leaves its own watches only', api.list.elsewhere === 0 && api.list.own === 2 && !/another browser/.test(await text(v.page, '#email-alerts-status') || ''), JSON.stringify(api.list));
  noErrors(v, 'second browser');
  await v.ctx.close();
  // No watch here, two elsewhere.
  api = server({ list: { synced: true, enabled: true, elsewhere: 2 } });
  v = await open(browser, { api, storage: { ...QUIET, ...ZIP } });
  await redeem(v);
  s = await sheetSetup(v.page);
  check('no watch here, two elsewhere: said, nothing offered, nothing sent', s.text === `Your 2 watches from another browser keep emailing ${EMAIL}.` && !s.button && api.syncs.length === 0, JSON.stringify([s, api.syncs]));
  noErrors(v, 'no watch here');
  await v.ctx.close();
}
async function webStart(browser) {
  // Pro since a while, two watches, the emails never set up: told once.
  let api = server();
  let v = await open(browser, { api, storage: { ...QUIET, ...ZIP, ...MEMBER, [WL]: TWO } });
  let t = await waitFor(() => toast(v.page), 10000);
  check('member, emails never set up: told shortly after the start', t && t.text === 'You’re Pro. | Your 2 watches can email you the day one lands, but those emails are off.' && t.button === 'Turn on' && t.inside && !t.over, JSON.stringify(t));
  await shot(v.page, 'web_start');
  await v.page.reload({ waitUntil: 'domcontentloaded' });
  await v.page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded, null, { timeout: 180000 });
  await v.page.waitForTimeout(8500);
  check('...and not again at the next start', !await toast(v.page), JSON.stringify(await toast(v.page)));
  // A new watch with the emails off: its card offers them.
  await v.page.evaluate(() => { addQuickWatch('Ford', 'Ranger', null, null, 'test'); showWatchToast('Ford Ranger'); });
  check('a new watch with the emails off: its card says so', /Those emails are still off/.test(await text(v.page, '#watch-toast') || ''), await text(v.page, '#watch-toast'));
  await v.page.click('#watch-toast [data-act="mail-on"]');
  t = await waitFor(async () => { const x = await toast(v.page); return x && /^We’ll email/.test(x.text) && x; });
  check('...and one tap turns them on for all three', !!t && api.syncs.length >= 1 && api.syncs[api.syncs.length - 1].watches.length === 3 && api.list.enabled, JSON.stringify([t, api.list]));
  noErrors(v, 'member at a start');
  await v.ctx.close();
}
async function quietStart(browser) {
  // Someone who turned the emails off, and a phone with everything set: no card.
  let v = await open(browser, { api: server({ list: { synced: true, enabled: false, own: 2 } }), storage: { ...QUIET, ...ZIP, ...MEMBER, [WL]: TWO } });
  await v.page.waitForTimeout(8500);
  check('member who turned the emails off: not asked again', !await toast(v.page), JSON.stringify(await toast(v.page)));
  await v.page.evaluate(() => openUpgradeSheet('header-pill'));
  const s = await sheetSetup(v.page);
  check('...the Pro sheet still has the step', s.title === 'What you have with Pro' && s.button === 'Turn on', JSON.stringify(s));
  noErrors(v, 'emails turned off');
  await v.ctx.close();
  v = await open(browser, { native: 'ios', entitled: true, permNow: 'granted', storage: { ...QUIET, ...ZIP, jh_pro: '1', jh_pro_source: 'iap', [WL]: TWO, ys_push_on: '1', ys_push_token: 'cd'.repeat(32) } });
  await v.page.waitForTimeout(8500);
  check('app member with everything set: no card at a start', !await toast(v.page), JSON.stringify(await toast(v.page)));
  noErrors(v, 'app member');
  await v.ctx.close();
  // Emails already on in this browser from before (no record of what it sent).
  const api = server({ list: { synced: true, enabled: true, own: 2 } });
  v = await open(browser, { api, storage: { ...QUIET, ...ZIP, ...MEMBER, [WL]: TWO, ys_email_alerts_on: '1' } });
  await waitFor(() => api.syncs.length, 6000);
  check('emails on from before: the first sync knows these are its own', api.syncs.length === 1 && api.syncs[0].had.watches.length === 2 && api.syncs[0].watches.length === 2, JSON.stringify(api.syncs));
  await v.page.waitForTimeout(500);
  await v.page.click('.tab[data-tab="alerts"]');
  await v.page.waitForTimeout(500);
  check('...no word of another browser, and one sync a visit', api.syncs.length === 1 && !/another browser/.test(await text(v.page, '#email-alerts-status') || 'x'), JSON.stringify([api.syncs.length, await text(v.page, '#email-alerts-status')]));
  noErrors(v, 'emails on from before');
  await v.ctx.close();
}

/* The line under the switch in Alerts, while the server takes its time. */
async function webAlertLine(browser) {
  const api = server({ list: { synced: true, enabled: true, own: 2 } });
  const v = await open(browser, { api, storage: { ...QUIET, ...ZIP, ...MEMBER, [WL]: TWO, ys_email_alerts_on: '1' } });
  const { page } = v, full = /^Alert emails go to member@example\.com\. One email per scan with new matches/;
  const now = () => page.evaluate(() => ({ on: document.getElementById('email-alerts-toggle').checked, line: document.getElementById('email-alerts-status').textContent }));
  await waitFor(() => api.syncs.length, 6000);
  await page.click('.tab[data-tab="alerts"]');
  await waitFor(async () => full.test((await now()).line));
  await page.evaluate(() => {
    const el = document.getElementById('email-alerts-status');
    window.__lines = [el.textContent];
    new MutationObserver(() => window.__lines.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
    document.getElementById('email-alerts-panel').scrollIntoView({ block: 'center' });
  });
  api.statusWait = 400;
  const asked = api.statusAsked;
  await page.evaluate(() => renderAlerts());
  await page.waitForTimeout(150);
  await page.evaluate(() => renderAlerts());
  await waitFor(() => api.statusAsked >= asked + 2);
  await page.waitForTimeout(650);
  const lines = await page.evaluate(() => [...new Set(window.__lines)]);
  check('the line in Alerts stays whole while the tab is drawn again', lines.length === 1 && full.test(lines[0]), JSON.stringify(lines));
  // Unsubscribed from an email in the meantime.
  api.statusWait = 0;
  api.list.enabled = false;
  await page.evaluate(() => renderAlerts());
  await waitFor(async () => !(await now()).on);
  await page.waitForTimeout(100);
  let s = await now();
  check('turned off from an email: the switch is off, and no line says otherwise', !s.on && s.line === '', JSON.stringify(s));
  // The switch is moved while an older answer ("off") is still on its way, and the tab is drawn again (cars coming in).
  api.statusWait = 400;
  api.syncWait = 3000;   // well after the look at 650 ms, also on a busy computer
  await page.evaluate(() => renderAlerts());
  await page.click('#email-alerts-toggle', { force: true });
  await page.waitForTimeout(100);
  await page.evaluate(() => renderAlerts());
  await page.waitForTimeout(550);
  const during = await now();
  await waitFor(async () => /^On — alert emails go to member@example\.com/.test((await now()).line));
  s = await now();
  check('the switch stays where it was put while an older answer comes in and the tab is drawn again', during.on && /^Turning on/.test(during.line) && s.on && /^On — /.test(s.line) && api.list.enabled, JSON.stringify([during, s, api.list]));
  noErrors(v, 'the line in Alerts');
  await v.ctx.close();
}

const browser = await chromium.launch();
// Two at a time: several cases mostly wait.
const queue = [
  () => unlock(browser, 'ios'), () => unlock(browser, 'android'),
  () => appCar(browser, 'ios', 390, false), () => appCar(browser, 'android', 320, true), () => appRefused(browser), () => noZip(browser), () => appOther(browser),
  () => webBuy(browser, 390, false), () => webBuy(browser, 320, true), () => webUnconfirmed(browser), () => webSecondBrowser(browser), () => webAlertLine(browser), () => webStart(browser), () => quietStart(browser),
];
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const todo = queue.filter(f => !only || only.test(String(f)));
const worker = async () => { for (let f; (f = todo.shift());) { try { await f(); } catch (e) { check('ran to the end: ' + String(f).slice(6), false, String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')); } } };
await Promise.all([worker(), worker()]);
await browser.close();
console.log(`\n${passes} passed, ${failures} failed`);
console.log(failures ? 'PRO SETUP CHECK FAILED' : 'ALL PASS');
process.exit(failures ? 1 : 0);
