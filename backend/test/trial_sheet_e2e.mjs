/* E2E: the Pro sheet's free trial in the real page (billing/free-trial-1130).
 *
 * Web (yardscout.io, the entitlement API stubbed):
 *   - trialDays 7, a browser that never had a trial: "Start 7-day free trial"
 *     and the line with $8.99/month after it; the checkout asks {trial:true}
 *   - the same browser after a trial (ys_trial_used), and the server's trial
 *     off (trialDays 0): today's "Get Pro — $8.99/mo", checkout body {}
 *   - back from Stripe with a trial: Pro, the "Free trial until" line, the
 *     note naming the charge date
 * App shells (Capacitor stub, the store's product as each plugin sends it):
 *   - iOS eligible (intro FREE_TRIAL 1 week) and Android eligible (Play
 *     offer P7D): the trial button, the line, the store fine print
 *   - not eligible (no intro keys): "Subscribe — $8.99/mo", no line, the
 *     plain fine print
 *   - a purchase the store reports as a trial: Pro, and the Pro state says
 *     until when and how to cancel
 * Each case at 390x844 and 320x568: the button and the line are on screen.
 * docs/ is answered from disk; nothing reaches production.
 *
 * Run: node backend/test/trial_sheet_e2e.mjs   (SHOTS=<dir> saves screenshots) */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DOCS = path.join(ROOT, 'docs');
const SHOTS = process.env.SHOTS || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const UA = { ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36' };
const RSQ = '’';
const LINE_IOS = `Free for 7 days, then $8.99/month. Cancel at least 24 hours before it ends and you won${RSQ}t be charged.`;
const LINE_OTHER = `Free for 7 days, then $8.99/month. Cancel before it ends and you won${RSQ}t be charged.`;

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { if (ok) passes++; else failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); };
const fileFor = (pathname) => {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  return f.startsWith(DOCS) && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? f : null;
};

const PRODUCTS = {
  'ios-eligible': { available: true, price: '$8.99', displayName: 'YardScout Pro', period: '1 month', periodUnit: 'month',
    introPrice: 'Free', introPeriod: '1 week', introCycles: 1, introMode: 'freeTrial', introUnit: 'week', introValue: 1, introDays: 7 },
  'android-eligible': { available: true, price: '$8.99', displayName: 'YardScout Pro', period: '1 month', periodUnit: 'month',
    introPrice: 'Free', introPeriod: '7 days', introCycles: 1, introMode: 'freeTrial', introDays: 7, offerId: 'free-trial-7d' },
  'not-eligible': { available: true, price: '$8.99', displayName: 'YardScout Pro', period: '1 month', periodUnit: 'month' },
};

/* opts: { native: 'ios'|'android'|null, product, trialDays, storage, query, session } */
async function open(browser, w, h, opts) {
  const native = opts.native || null;
  const origin = native ? 'https://localhost' : 'https://yardscout.io';
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true,
    userAgent: UA[native === 'android' ? 'android' : 'ios'], serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const seen = { checkout: [] };
  await page.route('**/*', async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const cors = { 'access-control-allow-origin': '*' };
    if (u.pathname === '/api/ent/config') return route.fulfill({ json: { billing: true, trialDays: opts.trialDays || 0 }, headers: cors });
    if (u.pathname === '/api/ent/checkout') {
      seen.checkout.push(req.postData() || '');
      return route.fulfill({ json: { error: 'test', message: 'stopped by the test' }, status: 502, headers: cors });
    }
    if (u.pathname === '/api/ent/checkout-session' && opts.session) return route.fulfill({ json: opts.session, headers: cors });
    if (u.pathname.startsWith('/api/ent/')) return route.fulfill({ json: {}, headers: cors });
    if (u.hostname === 'yardscout.io' || u.origin === origin) {
      const f = fileFor(u.pathname);
      if (f) return route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream', headers: cors });
      return route.fulfill({ status: 404, body: '' });
    }
    if (/fonts\.(googleapis|gstatic)\.com/.test(u.hostname)) return route.continue();
    return route.abort();
  });
  await page.addInitScript(({ native, product, storage }) => {
    navigator.sendBeacon = () => true;
    try { for (const [k, v] of Object.entries(storage || {})) localStorage.setItem(k, v); } catch (e) { /* */ }
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '*,*::before,*::after{transition-duration:0s!important;transition-delay:0s!important;animation-duration:0s!important;animation-delay:0s!important}';
      document.head.appendChild(st);
    });
    if (native) {
      const L = () => ({ remove() {} });
      window.__purchase = { entitled: false, cancelled: true };
      window.__ent = { entitled: false };
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => native, Plugins: {
        Purchases: { isEntitled: async () => window.__ent, getProduct: async () => product,
          purchase: async () => { const r = window.__purchase; if (r.entitled) window.__ent = { entitled: true, trial: r.trial, expires: r.expires }; return r; },
          restore: async () => window.__ent },
        PushNotifications: { addListener: L, checkPermissions: async () => ({ receive: 'prompt' }), requestPermissions: async () => ({ receive: 'denied' }), register: async () => {} },
        App: { addListener: L, getInfo: async () => ({ version: '1.13.4', build: '45' }), getLaunchUrl: async () => null },
        Geolocation: { getCurrentPosition: async () => { throw new Error('x'); }, checkPermissions: async () => ({ location: 'prompt' }) },
        StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
      } };
    }
  }, { native, product: opts.product || null, storage: opts.storage || {} });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
  await page.goto(origin + '/' + (opts.query || ''), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded, null, { timeout: 180000 });
  await page.waitForTimeout(400);
  return { ctx, page, errors, seen };
}

const footState = (page, native) => page.evaluate((native) => {
  const b = document.getElementById(native ? 'iap-subscribe' : 'ent-checkout');
  const l = native ? document.getElementById('iap-intro') : document.querySelector('#ent-buy .sheet-foot-line');
  const r = b.getBoundingClientRect(), lr = l && l.getClientRects().length ? l.getBoundingClientRect() : null;
  const note = document.getElementById('iap-note');
  return { vh: innerHeight, btn: b.innerText.trim(), btnOn: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight,
    line: lr ? l.innerText.trim() : null, lineOn: !!lr && lr.top >= r.bottom - 1 && lr.bottom <= innerHeight,
    bold: !!(l && l.querySelector('strong') && /\$8\.99\/month/.test(l.querySelector('strong').textContent)),
    note: note ? note.innerText.trim() : '' };
}, native);
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };

const browser = await chromium.launch();
try {
  for (const [w, h] of [[390, 844], [320, 568]]) {
    const at = `${w}x${h}`;

    /* ---- web: eligible ---- */
    {
      const { ctx, page, errors, seen } = await open(browser, w, h, { trialDays: 7 });
      await page.evaluate(() => openUpgradeSheet('header-pill'));
      await page.waitForFunction(() => document.getElementById('ent-buy').style.display !== 'none', null, { timeout: 10000 });
      await page.waitForTimeout(250);
      const s = await footState(page, false);
      await shot(page, `trial_web_eligible_${at}`);
      check(`web eligible ${at}: button "Start 7-day free trial"`, s.btn === 'Start 7-day free trial', JSON.stringify(s));
      check(`web eligible ${at}: the line gives $8.99/month after 7 days and the cancel rule`, s.line === LINE_OTHER, JSON.stringify(s));
      check(`web eligible ${at}: the price after the trial is bold`, s.bold, JSON.stringify(s));
      check(`web eligible ${at}: button and line on screen`, s.btnOn && s.lineOn, JSON.stringify(s));
      await page.click('#ent-checkout');
      await page.waitForTimeout(400);
      check(`web eligible ${at}: the checkout asks for the trial`, seen.checkout.length === 1 && JSON.parse(seen.checkout[0]).trial === true, JSON.stringify(seen.checkout));
      if (w === 390) {
        await page.emulateMedia({ colorScheme: 'dark' });
        await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
        await page.waitForTimeout(200);
        await shot(page, `trial_web_eligible_${at}_dark`);
      }
      check(`web eligible ${at}: no page errors`, errors.length === 0, JSON.stringify(errors));
      await ctx.close();
    }

    /* ---- web: not eligible (had a trial here) / trial off ---- */
    for (const [what, opts] of [['had a trial in this browser', { trialDays: 7, storage: { ys_trial_used: '1' } }], ['trial off on the server', { trialDays: 0 }]]) {
      const { ctx, page, errors, seen } = await open(browser, w, h, opts);
      await page.evaluate(() => openUpgradeSheet('header-pill'));
      await page.waitForFunction(() => document.getElementById('ent-buy').style.display !== 'none', null, { timeout: 10000 });
      await page.waitForTimeout(250);
      const s = await footState(page, false);
      if (w === 390 && what.startsWith('had')) await shot(page, `trial_web_not_eligible_${at}`);
      check(`web ${what} ${at}: today's "Get Pro — $8.99/mo"`, s.btn === 'Get Pro — $8.99/mo' && s.line === '$8.99/month, cancel anytime.', JSON.stringify(s));
      await page.click('#ent-checkout');
      await page.waitForTimeout(400);
      check(`web ${what} ${at}: the checkout does not ask for a trial`, seen.checkout.length === 1 && JSON.parse(seen.checkout[0] || '{}').trial === undefined, JSON.stringify(seen.checkout));
      check(`web ${what} ${at}: no page errors`, errors.length === 0, JSON.stringify(errors));
      await ctx.close();
    }

    /* ---- web: back from Stripe with a trial ---- */
    if (w === 390) {
      const endIso = new Date(Date.now() + 7 * 86400000).toISOString();
      const { ctx, page, errors } = await open(browser, w, h, { trialDays: 7, query: '?entco=cs_test_trial1',
        session: { pro: true, trial: true, trialEndsAt: endIso, email: 'trial@example.com', token: 'a'.repeat(64), expiresAt: endIso } });
      await page.waitForFunction(() => document.getElementById('upgrade-pro-state').style.display !== 'none', null, { timeout: 15000 });
      await page.waitForTimeout(300);
      const st = await page.evaluate(() => ({ pro: isPro(), used: localStorage.getItem('ys_trial_used'),
        line: document.getElementById('pro-trial-line').innerText.trim(), note: document.getElementById('ent-pro-status').innerText.trim() }));
      await page.evaluate(() => document.getElementById('upgrade-pro-state').scrollIntoView({ block: 'center' }));
      await shot(page, `trial_web_started_${at}`);
      check('web return with a trial: Pro on this device', st.pro === true, JSON.stringify(st));
      check('web return with a trial: the browser remembers it had a trial', st.used === '1', JSON.stringify(st));
      check('web return with a trial: Pro state says until when and Manage billing', /^Free trial until [A-Z][a-z]{2} \d{1,2}\. Cancel before then with Manage billing/.test(st.line), JSON.stringify(st));
      check('web return with a trial: the note names the charge and its date', /free trial has started/.test(st.note) && /\$8\.99\/month from [A-Z][a-z]{2} \d{1,2} unless you cancel/.test(st.note), JSON.stringify(st));
      check('web return: no page errors', errors.length === 0, JSON.stringify(errors));
      await ctx.close();
    }

    /* ---- app shells ---- */
    for (const [native, key, line, storeRe] of [['ios', 'ios-eligible', LINE_IOS, /App Store account.*24 hours.*iOS Settings/s], ['android', 'android-eligible', LINE_OTHER, /Google Play account.*Play Store subscriptions/s]]) {
      const { ctx, page, errors } = await open(browser, w, h, { native, product: PRODUCTS[key] });
      await page.evaluate(() => openUpgradeSheet('header-pill'));
      await page.waitForFunction(() => /free trial/.test(document.getElementById('iap-subscribe').textContent), null, { timeout: 10000 });
      await page.waitForTimeout(250);
      const s = await footState(page, true);
      await shot(page, `trial_${native}_eligible_${at}`);
      check(`${native} eligible ${at}: button "Start 7-day free trial"`, s.btn === 'Start 7-day free trial', JSON.stringify(s));
      check(`${native} eligible ${at}: the line under it`, s.line === line && s.bold, JSON.stringify(s));
      check(`${native} eligible ${at}: button and line on screen`, s.btnOn && s.lineOn, JSON.stringify(s));
      check(`${native} eligible ${at}: the store fine print names the trial and how to cancel`, /7-day free trial for new subscribers/.test(s.note) && storeRe.test(s.note), s.note);
      if (w === 390) {
        // The store reports the purchase as a trial: Pro, and the Pro state says so.
        const exp = Date.now() + 7 * 86400000;
        await page.evaluate((exp) => { window.__purchase = { entitled: true, trial: true, expires: exp }; }, exp);
        await page.click('#iap-subscribe');
        await page.waitForFunction(() => isPro(), null, { timeout: 10000 });
        await page.evaluate(() => openUpgradeSheet('header-pill'));
        await page.waitForTimeout(300);
        const p = await page.evaluate(() => ({ line: document.getElementById('pro-trial-line').innerText.trim(), end: localStorage.getItem('ys_trial_end') }));
        await page.evaluate(() => document.getElementById('upgrade-pro-state').scrollIntoView({ block: 'center' }));
        await shot(page, `trial_${native}_started_${at}`);
        check(`${native}: a trial purchase is Pro, with its end date stored`, Math.abs(Number(p.end) - exp) < 5, JSON.stringify(p));
        check(`${native}: the Pro state says until when and how to cancel`,
          native === 'ios' ? /^Free trial until .*iOS Settings.*24 hours/.test(p.line) : /^Free trial until .*Play Store/.test(p.line), JSON.stringify(p));
      }
      check(`${native} eligible ${at}: no page errors`, errors.length === 0, JSON.stringify(errors));
      await ctx.close();
    }
    for (const native of ['ios', 'android']) {
      const { ctx, page, errors } = await open(browser, w, h, { native, product: PRODUCTS['not-eligible'] });
      await page.evaluate(() => openUpgradeSheet('header-pill'));
      await page.waitForFunction(() => /\$8\.99/.test(document.getElementById('iap-subscribe').textContent), null, { timeout: 10000 });
      await page.waitForTimeout(250);
      const s = await footState(page, true);
      if (w === 390) await shot(page, `trial_${native}_not_eligible_${at}`);
      check(`${native} not eligible ${at}: "Subscribe — $8.99/mo", no trial line`, s.btn === 'Subscribe — $8.99/mo' && s.line === null, JSON.stringify(s));
      check(`${native} not eligible ${at}: the plain fine print`, !/free trial/i.test(s.note) && /Auto-renews monthly/.test(s.note), s.note);
      check(`${native} not eligible ${at}: no page errors`, errors.length === 0, JSON.stringify(errors));
      await ctx.close();
    }
  }
} catch (e) {
  check('harness ran to the end', false, String(e && e.stack || e).split('\n').slice(0, 4).join(' | '));
} finally {
  await browser.close();
}
console.log(`\n${passes} passed, ${failures} failed`);
console.log(failures ? 'TRIAL SHEET CHECK FAILED' : 'ALL PASS');
process.exit(failures ? 1 : 0);
