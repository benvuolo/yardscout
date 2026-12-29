/* E2E: the one question to someone who switched Pro's renewal off, in both app
 * shells (docs/app.js WHY PRO WON'T RENEW, 2026-12-29).
 *
 * Asked   at a start, and on the way back from the store's own page; four
 *         answers in two even rows, one tap, thanks with the day Pro ends
 *         (iPhone, a free trial) or without one (Google Play tells the app no
 *         date); × closes it. Shown once, again only half a year later
 * Counted renew-off/<shown|answer|closed>, with -trial during a free trial:
 *         read at the beacon itself, since track() drops a name it does not know
 * Quiet   Pro renews, the store does not say, no subscription, an older shell,
 *         offline, Pro from an emailed code, no Pro, the website
 * Later   a sheet, an update notice, another card, an alert just tapped or a
 *         field in use: not asked, not remembered as asked, asked the next time
 * Rating  no rating prompt for a week after the question, whatever was answered
 * Every request is answered here: docs/ from disk, the store by this file.
 *
 * Run: node backend/test/renew_ask_e2e.mjs   (SHOTS=<dir> saves screenshots) */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const DOCS = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../docs');
const SHOTS = process.env.SHOTS || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const DAY = 86400000;
let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { if (ok) passes++; else failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + String(detail).slice(0, 500)}`); };
const fileFor = (pathname) => {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  return f.startsWith(DOCS) && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? f : null;
};
const PHX = { lat: 33.45, lng: -112.07 };
const BASE = { jh_zip: '85003', jh_zip_coords: JSON.stringify({ 85003: PHX }), jh_radius: '100', jh_honesty_ack: '1', ys_seen: '1', ys_app_promo: '1', ys_pro_setup: '1' };
const PRO = { jh_pro: '1', jh_pro_source: 'iap' };
const day = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/* store: what the phone's store says. renewal: an object is the answer,
 * 'offline' a refusal, 'older' a shell whose plugin has no such method (as
 * Capacitor answers it). hold: the app's own look at the start is left out. */
async function open(browser, { native = 'ios', storage = {}, entitled = { entitled: true }, renewal = null, w = 390, h = 844, dark = false, hold = true } = {}) {
  const origin = native ? 'https://localhost' : 'https://yardscout.io';
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, colorScheme: dark ? 'dark' : 'light', serviceWorkers: 'block' });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (u.hostname === 'yardscout.io' || u.origin === origin) {
      const f = fileFor(u.pathname);
      return f ? route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers }) : route.fulfill({ status: 404, headers, body: '' });
    }
    return route.abort();
  });
  await ctx.addInitScript(({ native, storage, entitled, renewal, hold }) => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true });   // counted as for a person
    window.__sent = [];
    navigator.sendBeacon = (url, blob) => { blob.text().then((t) => window.__sent.push(JSON.parse(t))); return true; };
    if (!localStorage.getItem('__seeded')) { for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); localStorage.setItem('__seeded', '1'); }
    const later = window.setTimeout;
    if (hold) window.setTimeout = (f, ms, ...a) => (f && f.name === 'renewAsk' && ms > 2000 ? 0 : later(f, ms, ...a));
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important;animation-duration:0s!important;animation-delay:0s!important}';
      document.head.appendChild(st);
    });
    if (!native) return;
    window.__store = { entitled, renewal, looks: 0, rated: 0 };
    window.__app = {};
    const shell = (known) => new Proxy(known, { get: (t, k) => (k in t ? t[k] : async () => { throw Object.assign(new Error(`"Purchases.${String(k)}()" is not implemented on ${native}`), { code: 'UNIMPLEMENTED' }); }) });
    const L = () => ({ remove() {} });
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => native, Plugins: {
      get Purchases() {
        const s = window.__store, known = { isEntitled: async () => s.entitled, getProduct: async () => ({ available: true, price: '$8.99', period: '1 month', periodUnit: 'month' }) };
        if (s.renewal !== 'older') known.renewal = async (o) => { s.looks++; s.asked = o; if (s.renewal === 'offline') throw new Error('Can’t reach the store'); return s.renewal; };
        return shell(known);
      },
      Review: { requestReview: async () => { window.__store.rated++; } },
      PushNotifications: { addListener: L, checkPermissions: async () => ({ receive: 'denied' }), requestPermissions: async () => ({ receive: 'denied' }), register: async () => {} },
      App: { addListener: (n, f) => { (window.__app[n] = window.__app[n] || []).push(f); return { remove() {} }; }, getInfo: async () => ({ version: '9.9.9', build: '99' }), getLaunchUrl: async () => null },
      Geolocation: { getCurrentPosition: async () => { throw new Error('x'); }, checkPermissions: async () => ({ location: 'prompt' }) },
      StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
    } };
  }, { native, storage: { ...BASE, ...storage }, entitled, renewal, hold });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  if (dark) await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded, null, { timeout: 180000 });
  await page.waitForTimeout(300);
  return { ctx, page, errors };
}
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };
const until = async (fn, ms = 6000) => { for (let i = 0; i * 100 < ms; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } return null; };
const card = (page) => page.evaluate(() => {
  const el = document.getElementById('watch-toast');
  if (!el || !el.classList.contains('show')) return null;
  const r = el.getBoundingClientRect(), bs = [...el.querySelectorAll('[data-act="answer"]')].map((b) => ({ t: b.innerText.trim(), r: b.getBoundingClientRect(), cut: b.scrollWidth > b.clientWidth + 1 }));
  return { text: el.querySelector('.watch-toast-head > span').innerText.replace(/\s+/g, ' ').trim(), answers: bs.map((b) => b.t),
    rows: [...new Set(bs.map((b) => Math.round(b.r.top)))].length, even: new Set(bs.map((b) => Math.round(b.r.width))).size === 1,
    tall: bs.length ? Math.round(Math.min(...bs.map((b) => b.r.height))) : 0,
    fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1
      && bs.every((b) => !b.cut && b.r.left >= r.left && b.r.right <= r.right && b.r.bottom <= r.bottom) };
});
const counted = async (page) => { await page.waitForTimeout(200); return page.evaluate(() => window.__sent.filter((x) => /renew/.test(x.e)).map((x) => `${x.p} ${x.e}`)); };
const remembered = (page) => page.evaluate(() => Number(localStorage.getItem('ys_renew_asked_at')) || 0);
const noErrors = (v, name) => check(`${name}: no page errors`, v.errors.length === 0, JSON.stringify(v.errors));
const QUESTION = 'You turned off Pro renewal. What was the main reason?';
const ANSWERS = ['Found my part', 'Nothing near me', 'Too expensive', 'Something else'];
const OFF = { entitled: true, renews: false };

/* ---- asked at a start, answered, never again ---- */
async function atStart(browser) {
  const end = Date.now() + 16 * DAY, at = 'iPhone, renewal off, at a start';
  const v = await open(browser, { native: 'ios', storage: PRO, renewal: { ...OFF, expires: end }, hold: false });
  const { page } = v;
  const c = await until(() => card(page), 15000);
  check(`${at}: the card asks`, c && c.text === QUESTION && c.answers.join() === ANSWERS.join(), JSON.stringify(c));
  check(`${at}: two even rows, full-size buttons, all of it on screen`, c && c.rows === 2 && c.even && c.tall >= 44 && c.fits, JSON.stringify(c));
  check(`${at}: the store was asked about Pro`, await page.evaluate(() => window.__store.asked && window.__store.asked.productId === IAP_PRODUCT_ID));
  await shot(page, 'ios_390');
  await page.waitForTimeout(13000);   // longer than any card that goes by itself
  check(`${at}: it stays until answered`, (await card(page) || {}).text === QUESTION);
  await page.click('#watch-toast [data-answer="too-expensive"]');
  const t = await card(page);
  check(`${at}: one tap, thanks with the day Pro ends`, t && t.text === `Thanks, that helps. Pro stays on until ${day(end)}.` && !t.answers.length, JSON.stringify(t));
  await shot(page, 'ios_390_thanks');
  check(`${at}: counted once shown, once answered`, (await counted(page)).join() === 'ios renew-off/shown,ios renew-off/too-expensive', JSON.stringify(await counted(page)));
  check(`${at}: the card goes`, await until(async () => !await card(page), 10000));
  await page.evaluate(() => renewAsk());
  check(`${at}: not asked again`, !await card(page));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded, null, { timeout: 180000 });
  await page.evaluate(() => renewAsk());
  await page.waitForTimeout(300);
  check(`${at}: nor at the next start`, !await card(page) && !(await counted(page)).length);
  noErrors(v, at);
  await v.ctx.close();
}

/* ---- back from Google Play's page with the renewal switched off ---- */
async function onReturn(browser) {
  const at = 'Android, back from the store';
  const v = await open(browser, { native: 'android', storage: PRO, renewal: { entitled: true, renews: true }, hold: false });
  const { page } = v;
  const back = () => page.evaluate(() => { for (const on of [false, true]) for (const f of window.__app.appStateChange) f({ isActive: on }); });
  await page.waitForFunction(() => performance.now() > 10000, null, { timeout: 20000 });
  await back();
  await page.waitForTimeout(2200);
  check(`${at}: while Pro renews, nothing`, !await card(page) && await page.evaluate(() => window.__store.looks) >= 2 && !await remembered(page), JSON.stringify(await card(page)));
  await page.evaluate(() => { window.__store.renewal = { entitled: true, renews: false }; });
  await back();
  const c = await until(() => card(page), 5000);
  check(`${at}: switched off there, asked on the way back`, c && c.text === QUESTION && c.fits, JSON.stringify(c));
  await shot(page, 'android_390');
  await page.click('#watch-toast [data-answer="found-part"]');
  const t = await card(page);
  check(`${at}: thanks without a date, which Google Play does not give`, t && t.text === 'Thanks, that helps. Pro stays on until your current period ends.', JSON.stringify(t));
  check(`${at}: counted as Android`, (await counted(page)).join() === 'android renew-off/shown,android renew-off/found-part', JSON.stringify(await counted(page)));
  noErrors(v, at);
  await v.ctx.close();
}

/* ---- a free trial, and closing it ---- */
async function inTrial(browser, native) {
  const end = Date.now() + 5 * DAY, at = `${native}, in the free trial`;
  const ios = native === 'ios';
  const v = await open(browser, { native, storage: { ...PRO, ...(ios ? {} : { ys_trial_end: String(end) }) },
    entitled: ios ? { entitled: true, trial: true, expires: end } : { entitled: true }, renewal: ios ? { ...OFF, expires: end } : OFF });
  const { page } = v;
  await page.evaluate(() => renewAsk());
  await until(() => card(page));
  await page.click('#watch-toast [data-answer="nothing-near"]');
  const t = await card(page);
  check(`${at}: thanks with the day the trial ends`, t && t.text === `Thanks, that helps. Your free trial stays on until ${day(end)}.`, JSON.stringify(t));
  check(`${at}: counted apart from the paying`, (await counted(page)).join() === `${native} renew-off/shown-trial,${native} renew-off/nothing-near-trial`, JSON.stringify(await counted(page)));
  noErrors(v, at);
  await v.ctx.close();
}
async function closed(browser) {
  const at = 'closed without an answer';
  const v = await open(browser, { native: 'ios', storage: PRO, renewal: OFF, w: 320, h: 568, dark: true });
  const { page } = v;
  await page.evaluate(() => renewAsk());
  const c = await until(() => card(page));
  check(`${at}: fits a 320 px phone`, c && c.fits && c.tall >= 44 && c.answers.length === 4, JSON.stringify(c));
  await shot(page, 'ios_320_dark');
  await page.click('#watch-toast [data-act="close"]');
  check(`${at}: gone, and counted as closed`, !await card(page) && (await counted(page)).join() === 'ios renew-off/shown,ios renew-off/closed', JSON.stringify(await counted(page)));
  await page.evaluate(() => renewAsk());
  check(`${at}: not asked again`, !await card(page));
  // Half a year later, for another switch-off.
  await page.evaluate((ms) => localStorage.setItem('ys_renew_asked_at', String(ms)), Date.now() - 181 * DAY);
  await page.evaluate(() => renewAsk());
  check(`${at}: asked again after half a year`, (await until(() => card(page)) || {}).text === QUESTION);
  noErrors(v, at);
  await v.ctx.close();
}

/* ---- nothing to ask ---- */
async function quiet(browser) {
  const v = await open(browser, { native: 'android', storage: PRO, renewal: OFF });
  const { page } = v;
  const look = (name, o) => page.evaluate(async ({ renewal, store }) => {
    for (const k of ['jh_pro', 'jh_pro_source', 'ys_renew_asked_at']) localStorage.removeItem(k);
    for (const [k, x] of Object.entries(store)) localStorage.setItem(k, x);
    window.__store.renewal = renewal; window.__store.looks = 0;
    await renewAsk();
    return { card: !!document.querySelector('#watch-toast.show'), looks: window.__store.looks, asked: localStorage.getItem('ys_renew_asked_at') };
  }, { renewal: OFF, store: PRO, ...o });
  for (const [name, o, looks] of [
    ['Pro renews', { renewal: { entitled: true, renews: true } }, 1],
    ['the store does not say', { renewal: { entitled: true } }, 1],
    ['no subscription on this account', { renewal: { entitled: false } }, 1],
    ['an empty answer', { renewal: null }, 1],
    ['the store cannot be reached', { renewal: 'offline' }, 1],
    ['an older shell without the look', { renewal: 'older' }, 0],
    ['Pro from an emailed code: the store is not even asked', { store: { jh_pro: '1', jh_pro_source: 'account' } }, 0],
    ['no Pro', { store: {} }, 0],
    ['asked ten days ago', { store: { ...PRO, ys_renew_asked_at: String(Date.now() - 10 * DAY) } }, 0],
  ]) {
    const s = await look(name, o);
    check(`quiet: ${name}`, !s.card && s.looks === looks && s.asked === ((o.store || {}).ys_renew_asked_at || null), JSON.stringify(s));
  }
  check('quiet: nothing counted', !(await counted(page)).length, JSON.stringify(await counted(page)));
  const s = await look('the test itself', {});
  check('quiet: (the same page asks when the renewal is off)', s.card && s.looks === 1, JSON.stringify(s));
  noErrors(v, 'quiet');
  await v.ctx.close();

  // The subscription ended: the start's own check takes Pro away, nobody is asked.
  const l = await open(browser, { native: 'ios', storage: PRO, entitled: { entitled: false }, renewal: { entitled: false } });
  await until(() => l.page.evaluate(() => !isPro()));
  await l.page.evaluate(() => renewAsk());
  check('quiet: Pro already ended', !await l.page.evaluate(() => isPro()) && !await card(l.page) && !await remembered(l.page));
  await l.ctx.close();
  const web = await open(browser, { native: null, storage: PRO });
  await web.page.evaluate(() => renewAsk());
  check('quiet: the website', !await card(web.page) && !await remembered(web.page));
  noErrors(web, 'the website');
  await web.ctx.close();
}

/* ---- something else on screen: the next time ---- */
async function notNow(browser) {
  const v = await open(browser, { native: 'ios', storage: PRO, renewal: OFF });
  const { page } = v;
  const cases = [
    ['the Pro sheet', () => openUpgradeSheet('header-pill'), () => closeUpgradeSheet()],
    ['the pull sheet', () => document.getElementById('saved-sheet').classList.add('open'), () => document.getElementById('saved-sheet').classList.remove('open')],
    ['the price list', () => document.getElementById('prices-sheet').classList.add('open'), () => document.getElementById('prices-sheet').classList.remove('open')],
    ['an update notice', () => showUpdateAvailable({ latest: '10.0', storeUrl: 'https://example.com/' }), () => document.getElementById('update-toast').remove()],
    ['another card', () => showWatchToast('Ford Ranger'), () => document.getElementById('watch-toast').classList.remove('show')],
    ['a field in use', () => document.getElementById('car-search-input').focus(), () => document.activeElement.blur()],
    ['an alert just tapped', () => { alertArrival = { id: 'x', ids: [], cars: [], at: Date.now() }; }, () => { alertArrival = null; }],
  ];
  for (const [name, on, off] of cases) {
    await page.evaluate(on);
    await page.evaluate(() => renewAsk());
    const over = (await card(page) || {}).text === QUESTION, kept = await remembered(page);
    await page.evaluate(off);
    check(`not now: ${name}`, !over && !kept, JSON.stringify({ over, kept }));
  }
  await page.evaluate(() => renewAsk());
  check('not now: asked once the screen is free', (await until(() => card(page)) || {}).text === QUESTION);

  // The rating prompt keeps its distance, with the card up and in the week after.
  const rated = async (ago) => {
    await page.evaluate((ms) => { localStorage.removeItem('ys_review_asked_at'); if (ms) localStorage.setItem('ys_renew_asked_at', String(ms)); window.__store.rated = 0; lastPaywallAt = 0; maybeAskForReview('third-day'); }, ago && Date.now() - ago);
    await page.waitForTimeout(1900);
    return page.evaluate(() => window.__store.rated);
  };
  check('rating prompt: not while the question is up', await rated(0) === 0);
  await page.click('#watch-toast [data-answer="other"]');
  check('rating prompt: not in the week after it', await rated(6 * DAY) === 0);
  check('rating prompt: after that as before', await rated(8 * DAY) === 1);
  noErrors(v, 'not now');
  await v.ctx.close();
}

const browser = await chromium.launch();
const queue = [() => atStart(browser), () => onReturn(browser), () => inTrial(browser, 'ios'), () => inTrial(browser, 'android'), () => closed(browser), () => quiet(browser), () => notNow(browser)];
const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const todo = queue.filter((f) => !only || only.test(String(f)));
const worker = async () => { for (let f; (f = todo.shift());) { try { await f(); } catch (e) { check('ran to the end: ' + String(f).slice(6), false, String((e && e.stack) || e).split('\n').slice(0, 4).join(' | ')); } } };
await Promise.all([worker(), worker(), worker()]);
await browser.close();
console.log(`\n${passes} passed, ${failures} failed`);
console.log(failures ? 'RENEW ASK CHECK FAILED' : 'ALL PASS');
process.exit(failures ? 1 : 0);
