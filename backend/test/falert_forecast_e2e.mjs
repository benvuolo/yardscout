/* E2E: the forecast line in the free email alert's offer (2026-12-10).
 *
 * The real docs/ bundle answered from disk as https://yardscout.io/; the
 * arrivals history (docs/data/arrivals/) and the API's /v1/free-alert/* are
 * answered by this script with made-up fixtures. Nothing leaves the machine.
 *
 *   card      one watch, cars nearby: "About one a week lands within 50 mi."
 *             before the email field, equal to the watch's own fold headline;
 *             the sign-up still posts; no 'free-alert-low'
 *   card      two watches: picking the other car swaps the line to its own
 *             near-zero line ("None landed within 50 mi ... The closest
 *             usually land about N mi away."); 'free-alert-low' once
 *   card      no forecast (the make has no history file; then the arrivals
 *             index failing): no line, no number, the offer as before and
 *             the sign-up still posts
 *   strip     the Cars watch strip's ask for one model: the line between the
 *             sentence and the email field; near zero counted once
 *   toast     the watch toast's offer: the line before the email field
 *   rule 6    stored watches byte for byte
 *
 * Run: node backend/test/falert_forecast_e2e.mjs */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DOCS = path.join(ROOT, 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const UA_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const WL = 'yardscout_watchlist';
let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + String(detail).slice(0, 500)}`); if (ok) passes++; else failures++; };
const fileFor = (pathname) => {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  return f.startsWith(DOCS) && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? f : null;
};
// The real forecast.js, for distances only (the expected texts are literal).
const fctx = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(DOCS, 'forecast.js'), 'utf8'), fctx);
const F = fctx.YSForecast;

const C = { lat: 37.3485, lng: -121.8863 };   // 95112, San Jose
const BUILT = '2026-12-09T07:00:00Z';
const YARDS = [
  ['Sample Yard - San Jose', 37.35, -121.88, 8, 0],
  ['Sample Yard - Oakland', 37.80, -122.27, 8, 0],
  ['Sample Yard - Reno', 39.53, -119.81, 8, 0],
];
const RENO = Math.ceil(F._milesBetween(C.lat, C.lng, YARDS[2][1], YARDS[2][2]) / 10) * 10;
const NEAR = [[0, 2004, 1, 0, 1, 0, 2, 0, 1, 1], [1, 2007, 0, 1, 0, 1, 0, 1, 0, 1]];   // 10 in 8 weeks within 50 mi
const FAR = [[2, 2010, 1, 0, 0, 1, 0, 0, 1, 0]];                                       // 3, at Reno only
/* fixture(make, models): the index and that make's file. */
function fixture(make, models) {
  const slug = make.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return { index: { builtAt: BUILT, windowEnd: '2026-12-08', weeks: 8, yardFields: ['location', 'lat', 'lng', 'coveredWeeks', 'stale'], yards: YARDS,
    makes: { [make]: [slug, 0], Honda: ['honda', 0] } },   // honda.json is missing on purpose
  slug, file: { builtAt: BUILT, windowEnd: '2026-12-08', make, slug, models } };
}
const NORMAL = 'About one a week lands within 50 mi.';
const LOW = `None landed within 50 mi in the last 8 weeks. The closest usually land about ${RENO} mi away.`;
const BASE_STORE = { jh_honesty_ack: '1', ys_seen: '1', ys_app_promo: '1', jh_zip: '95112', jh_zip_coords: JSON.stringify({ 95112: C }), jh_radius: '50' };
const W = (make, model, i, extra = {}) => ({ make, model, yrMin: null, yrMax: null, matchOnly: false, radiusMi: 50, ...C,
  driveFilter: '', trimFilter: '', addedAt: `2026-12-0${i}T10:00:00.000Z~w${i}xyz`, ...extra });

async function open(browser, { storage = {}, fx = { current: null }, indexFails = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, userAgent: UA_IOS, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const sent = [];
  await page.route('**/*', async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (/api\.zippopotam\.us/.test(u.hostname)) return route.fulfill({ json: { places: [{ latitude: String(C.lat), longitude: String(C.lng) }] }, headers: { 'access-control-allow-origin': '*' } });
    if (u.hostname === 'yardscout-api.yardscout.workers.dev' && (u.pathname.startsWith('/v1/free-alert/') || u.pathname.startsWith('/v1/recap/'))) {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      sent.push({ path: u.pathname, body: JSON.parse(req.postData() || '{}') });
      return route.fulfill({ status: 200, json: u.pathname.endsWith('/status') ? { ok: true, state: 'off' } : { ok: true, state: 'confirm-sent' }, headers: cors });
    }
    if (u.pathname === '/api/ent/config') return route.fulfill({ json: { billing: true }, headers: { 'access-control-allow-origin': '*' } });
    const a = u.pathname.match(/\/data\/arrivals\/([^/?]+)\.json$/);
    if (u.hostname === 'yardscout.io' && a) {
      const f = fx.current;
      if (a[1] === 'index') return indexFails || !f ? route.fulfill({ status: 500, body: '' }) : route.fulfill({ json: f.index });
      return f && a[1] === f.slug ? route.fulfill({ json: f.file }) : route.fulfill({ status: 404, body: '' });
    }
    if (u.hostname === 'yardscout.io' && u.pathname === '/geo') return route.fulfill({ json: { ok: false } });
    if (u.hostname === 'yardscout.io') {
      const f = fileFor(u.pathname);
      return f ? route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : route.fulfill({ status: 404, body: '' });
    }
    return route.abort();
  });
  await page.addInitScript(({ storage }) => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true });
    window.__beacons = [];
    navigator.sendBeacon = (url, blob) => { blob.text().then(t => window.__beacons.push(JSON.parse(t).e)); return true; };
    if (!sessionStorage.getItem('__seeded')) { for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); sessionStorage.setItem('__seeded', '1'); }
  }, { storage });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
  await page.goto('https://yardscout.io/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded, null, { timeout: 180000 });
  const events = async () => { await page.waitForTimeout(300); return page.evaluate(() => window.__beacons.slice()); };
  const alerts = async () => { await page.click('.tab[data-tab="alerts"]'); await page.waitForTimeout(300); };
  /* The offer's line inside `sel`: text, shown, and whether it sits before the email field. */
  const line = (sel) => page.evaluate((sel) => {
    const box = document.querySelector(sel);
    if (!box) return null;
    const p = box.querySelector('.fa-fc'), mail = box.querySelector('input[type="email"]');
    const shown = !!p && !p.hidden && p.getClientRects().length > 0;
    return { shown, text: shown ? p.textContent : '', before: !!(p && mail && (p.compareDocumentPosition(mail) & Node.DOCUMENT_POSITION_FOLLOWING)),
      all: box.innerText.replace(/\s+/g, ' ').trim(), hasMail: !!mail };
  }, sel);
  const waitLine = (sel) => page.waitForFunction((sel) => { const p = document.querySelector(sel + ' .fa-fc'); return p && !p.hidden && p.textContent; }, sel, { timeout: 10000 }).catch(() => {});
  return { ctx, page, sent, errors, events, alerts, line, waitLine, watches: () => page.evaluate((k) => localStorage.getItem(k), WL) };
}
const count = (ev, n) => ev.filter(e => e === n).length;

const browser = await chromium.launch();
try {
  /* ---- 1. the card, one watch, cars nearby: the normal line, equal to the fold ---- */
  {
    const stored = JSON.stringify([W('Toyota', '4Runner', 1, { yrMin: 2003, yrMax: 2009 })]);
    const fx = { current: fixture('Toyota', { '4Runner': NEAR }) };
    const v = await open(browser, { storage: { ...BASE_STORE, [WL]: stored }, fx });
    await v.alerts();
    await v.waitLine('#free-alert');
    await v.page.waitForFunction(() => { const h = document.querySelector('#alert-watchlist .wf-h'); return h && h.textContent; }, null, { timeout: 10000 }).catch(() => {});
    const l = await v.line('#free-alert');
    check('card: the forecast line is shown', l && l.shown && l.text === NORMAL, JSON.stringify(l));
    check('card: it sits before the email field', l && l.before, JSON.stringify(l));
    check('card: the rest of the ask is as before', l && /Get an email when one is set out within 50\smi, usually the same day\. One car, one address, no account\./.test(l.all)
      && /For 2003–2009 Toyota 4Runner/.test(l.all) && /Free emails share a small daily sending limit/.test(l.all), l && l.all);
    const fold = await v.page.evaluate(() => (document.querySelector('#alert-watchlist .wf-h') || {}).textContent || '');
    check('card: the offer says exactly what the watch\'s fold says (same watch, 50 mi)', fold && l && l.text === fold + '.', `${fold} | ${l && l.text}`);
    check('card: no near-zero count for a normal line', count(await v.events(), 'free-alert-low') === 0);
    await v.page.fill('#fa-email', 'visitor@example.com');
    await v.page.click('#free-alert .fa-form .btn-primary');
    await v.page.waitForFunction(() => /Check your inbox/.test(document.getElementById('free-alert').innerText), null, { timeout: 5000 }).catch(() => {});
    check('card: the sign-up still posts, once', v.sent.filter(x => x.path === '/v1/free-alert/signup').length === 1, JSON.stringify(v.sent));
    check('card: stored watches byte for byte (rule 6)', (await v.watches()) === stored);
    check('card: no page error', !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }

  /* ---- 2. the card, two watches: the picked car's own line; near zero ---- */
  {
    const stored = JSON.stringify([W('Toyota', '4Runner', 1, { yrMin: 2003, yrMax: 2009 }), W('Toyota', 'Tacoma', 2, { radiusMi: 100 })]);
    const fx = { current: fixture('Toyota', { '4Runner': NEAR, Tacoma: FAR }) };
    const v = await open(browser, { storage: { ...BASE_STORE, [WL]: stored }, fx });
    await v.alerts();
    await v.waitLine('#free-alert');
    let l = await v.line('#free-alert');
    check('two cars: the first car\'s line', l && l.text === NORMAL, JSON.stringify(l));
    await v.page.click('#free-alert .fa-opt:nth-of-type(2)');
    await v.page.waitForFunction((t) => (document.querySelector('#free-alert .fa-fc') || {}).textContent === t, LOW, { timeout: 10000 }).catch(() => {});
    l = await v.line('#free-alert');
    check('two cars: picking Tacoma (a 100 mi watch) gives its near-zero line at the alert\'s 50 mi', l && l.shown && l.text === LOW, JSON.stringify(l));
    check('two cars: still before the email field, the ask still there', l && l.before && l.hasMail, JSON.stringify(l));
    check('near zero: "free-alert-low" counted once', count(await v.events(), 'free-alert-low') === 1, JSON.stringify(await v.events()));
    await v.page.click('#free-alert .fa-opt:nth-of-type(1)');
    await v.page.waitForTimeout(300);
    await v.page.click('#free-alert .fa-opt:nth-of-type(2)');
    await v.page.waitForTimeout(300);
    check('near zero: ...and not again this visit', count(await v.events(), 'free-alert-low') === 1);
    await v.page.fill('#fa-email', 'visitor@example.com');
    await v.page.click('#free-alert .fa-form .btn-primary');
    await v.page.waitForFunction(() => /Check your inbox/.test(document.getElementById('free-alert').innerText), null, { timeout: 5000 }).catch(() => {});
    const req = v.sent.find(x => x.path === '/v1/free-alert/signup');
    check('near zero: the visitor can still sign up (for Tacoma)', req && req.body.watch.model === 'Tacoma', JSON.stringify(v.sent));
    check('two cars: stored watches byte for byte (rule 6)', (await v.watches()) === stored);
    check('two cars: no page error', !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }

  /* ---- 3. no forecast: no line, no number; the offer as before ---- */
  for (const [tag, opts, model] of [['no history file', {}, 'Civic'], ['arrivals index failing', { indexFails: true }, 'Civic']]) {
    const stored = JSON.stringify([W('Honda', model, 1)]);
    const fx = { current: fixture('Toyota', { '4Runner': NEAR }) };
    const v = await open(browser, { storage: { ...BASE_STORE, [WL]: stored }, fx, ...opts });
    await v.alerts();
    await v.page.waitForTimeout(1500);
    const l = await v.line('#free-alert');
    check(`${tag}: no forecast line`, l && !l.shown && l.text === '', JSON.stringify(l));
    check(`${tag}: no number other than the alert's 50 mi`, l && (l.all.match(/\d+/g) || []).every(n => n === '50'), l && l.all);
    check(`${tag}: the offer reads as before`, l && /Get an email when one is set out within 50\smi, usually the same day\. One car, one address, no account\./.test(l.all) && l.hasMail, l && l.all);
    await v.page.fill('#fa-email', 'visitor@example.com');
    await v.page.click('#free-alert .fa-form .btn-primary');
    await v.page.waitForFunction(() => /Check your inbox/.test(document.getElementById('free-alert').innerText), null, { timeout: 5000 }).catch(() => {});
    check(`${tag}: the sign-up still works`, v.sent.filter(x => x.path === '/v1/free-alert/signup').length === 1, JSON.stringify(v.sent));
    check(`${tag}: no near-zero count`, count(await v.events(), 'free-alert-low') === 0);
    check(`${tag}: no page error`, !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }

  /* ---- 4. the Cars watch strip (one model) and 5. the watch toast ---- */
  for (const mode of ['low', 'normal']) {
    const fx = { current: null };
    const v = await open(browser, { storage: { ...BASE_STORE }, fx });
    await v.page.waitForFunction(() => liveComplete && document.querySelector('#live-grid .car-card'), null, { timeout: 180000 });
    // A model in range, from the list itself; its history is made up to suit the case.
    const pick = await v.page.evaluate(() => {
      const c = getFilteredLive().find(x => x.make && x.model && !isNoPickModel(x.make, x.model) && carSearchSetFilter(x.make, canonicalModel(x.make, x.model)));
      return c ? { make: c.make, model: [...selectedModels][0] } : null;
    });
    check(`strip (${mode}): a model in range`, !!pick, JSON.stringify(pick));
    if (!pick) { await v.ctx.close(); continue; }
    fx.current = fixture(pick.make, { [pick.model]: mode === 'low' ? FAR : NEAR });
    await v.page.evaluate(() => renderLive());
    await v.page.evaluate(() => { const s = document.querySelector('#live-grid .watch-strip'); if (s) s.scrollIntoView({ block: 'center' }); });
    await v.waitLine('#live-grid .strip-falert');
    const l = await v.line('#live-grid .strip-falert');
    const want = mode === 'low' ? LOW : NORMAL;
    check(`strip (${mode}): the line is shown`, l && l.shown && l.text === want, JSON.stringify(l));
    check(`strip (${mode}): after the sentence, before the email field`, l && l.before && /Free email alert for .*One car, one address, no account\./.test(l.all)
      && l.all.indexOf('One car, one address, no account.') < l.all.indexOf(want), l && l.all);
    const ev = await v.events();
    check(`strip (${mode}): "free-alert-low" ${mode === 'low' ? 'once' : 'not counted'}; "free-alert-shown" once`, count(ev, 'free-alert-low') === (mode === 'low' ? 1 : 0) && count(ev, 'free-alert-shown') === 1, JSON.stringify(ev));
    await v.page.evaluate(() => { renderLive(); renderLive(); });
    const l2 = await v.line('#live-grid .strip-falert');
    check(`strip (${mode}): a re-render shows the line at once (kept for the visit)`, l2 && l2.shown && l2.text === want, JSON.stringify(l2));
    check(`strip (${mode}): no page error`, !v.errors.length, v.errors.join(' | '));
    if (mode === 'normal') {
      // The toast: the same model watched through the strip's own Watch path.
      await v.page.evaluate(() => jhWatchSearch());
      await v.page.waitForSelector('#watch-toast.show', { timeout: 5000 }).catch(() => {});
      await v.waitLine('#watch-toast');
      const t = await v.line('#watch-toast');
      check('toast: the new watch\'s line is shown, before the email field', t && t.shown && t.text === NORMAL && t.before, JSON.stringify(t));
      check('toast: the rest of the ask is as before', t && /Free email alert for .*: we email you when one is set out within 50\smi, usually the same day\. One car, one address, no account\./.test(t.all), t && t.all);
      const before = await v.watches();
      await v.page.fill('#watch-toast .mail-email', 'visitor@example.com');
      await v.page.click('#watch-toast .mail-form .btn');
      await v.page.waitForFunction(() => /Check your inbox/.test(document.getElementById('watch-toast').innerText), null, { timeout: 5000 }).catch(() => {});
      check('toast: the sign-up still posts', v.sent.filter(x => x.path === '/v1/free-alert/signup').length === 1, JSON.stringify(v.sent));
      check('toast: stored watches unchanged by the sign-up (rule 6)', (await v.watches()) === before);
      check('toast: no page error', !v.errors.length, v.errors.join(' | '));
    }
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
