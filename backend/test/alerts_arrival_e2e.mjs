/* E2E: opening the app from an alert shows the car it announced, and the
 * Alerts tab puts the matching cars first (2026-12-01).
 *
 * The owner's case, 2026-12-01: a push for a 1997 Toyota 4Runner at Utah
 * Pic-A-Part - Orem (scan 14:35, API push 14:36:39, GitHub Pages deployed
 * 14:37:18); tapped about 14:42; the app still showed the 09:37 scan
 * ("SCANNED 5H AGO") without the car. Reproduced here with two made-up scans
 * of a few cars built by the scan's own shard writer
 * (scraper/inventory_shards.py), and a server that, like the site's edge
 * cache, keeps answering the plain manifest.json with the old scan while a
 * cache-busting URL (?t=) gets the new one.
 *
 *   1 race      the resume revalidation starts, then the alert tap (native
 *               iOS shell, the plugin's listener): the car from the push at
 *               once, then from the list; ONE fetch past the caches naming
 *               the scan; the scan on screen is the new one
 *   2 behind    tapped before the scan reached the site: the car from the
 *               push, "hasn't reached the app yet", "Check again"; no
 *               polling (one fetch, still one 6 s later); remembered on the
 *               phone; Check again after the deploy: one more fetch, the car
 *               from the list, the memory cleared
 *   3 resume    a remembered alert: the next return to the app fetches past
 *               the caches once (Android shell, push received while open,
 *               cars as JSON text); a second return within a minute: nothing
 *   4 boot      the app reopened with a remembered alert: the boot fetch goes
 *               past the caches for it
 *   5 region    a Pro "anywhere" watch, the alerted car 600 mi away: its
 *               region comes with the first screen (the rest still loading)
 *   6 web cold  a web push opening a new window (#alert=..&scan=..&ac=..):
 *               Alerts tab, car on top, hash cleared
 *   7 order     with watches: the cars first (newest first, 10 then "Show
 *               all"), compact watch rows, the form behind "+ Add a vehicle"
 *               (opens, focuses Make; Edit opens it, Cancel folds it; Remove;
 *               the free limit; Pro-only fields); without watches: the
 *               explainer and the open form first
 *   8 forecast  folded behind a tap, labelled with its own headline; counted
 *               shown once and open once; stays open across a re-render
 *   rule 6      the stored watch list is byte-for-byte unchanged by every
 *               render, alert and fold (only Add / Remove change it)
 *
 * BASELINE_REF=<git ref>: also runs scenario 1 against that ref's docs/
 * (e.g. 5208e9c6, before the fix) and prints what it shows; never a failure.
 * SHOTS=<dir>: phone screenshots (390 x 844).
 * Run: node backend/test/alerts_arrival_e2e.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DOCS = path.join(ROOT, 'docs');
const SHOTS = process.env.SHOTS || '';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + String(detail).slice(0, 600)}`); if (ok) passes++; else failures++; };

/* ---------- two scans of made-up cars, as the scan publishes them ---------- */
const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const iso = (minAgo) => new Date(Date.now() - minAgo * 60000).toISOString().replace(/\.\d+Z$/, 'Z');
const SCAN_A = iso(5 * 60 + 5);   // "09:37": five hours old
const SCAN_B = iso(7);            // "14:35": the scan the push came from
const YARDS = [
  ['Utah Pic-A-Part - Orem', 'Orem', 'UT', 40.2924, -111.7324, 60, 'yard'],
  ['Sample Yard - Ogden', 'Ogden', 'UT', 41.2, -111.97, 60, 'yard'],
  ['Sample Yard - Phoenix', 'Phoenix', 'AZ', 33.45, -112.07, 60, 'yard'],
  ['Sample Yard - Denver', 'Denver', 'CO', 39.74, -104.99, 60, 'yard'],
  ['Sample Yard - Atlanta', 'Atlanta', 'GA', 33.75, -84.39, 60, 'yard'],
];
const car = (id, year, make, model, row, setOut, yard) => [id, '', year, make, model, row, setOut, yard, 0, 0, 0];
const BASE_CARS = [
  car('ogd-4r-101', 1999, 'Toyota', '4Runner', '12', day(3), 1),
  car('orm-4r-102', 2001, 'Toyota', '4Runner', '7', day(2), 0),
  ...Array.from({ length: 13 }, (_, i) => car(`ogd-tac-${200 + i}`, 1996 + i, 'Toyota', 'Tacoma', String(20 + i), day(4 + i), i % 2)),
  car('phx-civ-301', 2004, 'Honda', 'Civic', '3', day(5), 2),
  car('den-civ-401', 2006, 'Honda', 'Civic', '9', day(6), 3),
  car('atl-civ-501', 2007, 'Honda', 'Civic', '2', day(6), 4),
];
const X = { id: 'utpap-orem-K032214', year: 1997, make: 'Toyota', model: '4Runner', yard: YARDS[0][0], row: '404', setOut: day(1) };
const Y = { id: 'phx-4r-Y1', year: 2000, make: 'Toyota', model: '4Runner', yard: YARDS[2][0], row: '55', setOut: day(1) };
const payload = (scrapedAt, extra) => ({
  schemaVersion: 2, scrapedAt, pricesLastReviewed: '2026-10-01',
  fields: ['id', 'vin', 'year', 'make', 'model', 'row', 'dateAdded', 'yard', 'partSet', 'maxValue', 'premium'],
  yardFields: ['location', 'city', 'state', 'lat', 'lng', 'avgLifespanDays', 'lifespanBasis'],
  yards: YARDS, partSets: [[]], vpic: {},
  vehicles: [...BASE_CARS, ...extra.map(c => car(c.id, c.year, c.make, c.model, c.row, c.setOut, YARDS.findIndex(y => y[0] === c.yard)))],
});
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ys-alert-arrival-'));
const BUILD = `
import json, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from inventory_shards import write_inventory_shards
p = json.load(sys.stdin)
write_inventory_shards(p, None, Path(sys.argv[2]), shard_count=5, key_buckets=4)
m = json.load(open(Path(sys.argv[2]) / 'inv' / 'manifest.json'))
print(json.dumps(m['yardShard']))
`;
function buildScan(name, p) {
  const dir = path.join(TMP, name);
  const out = execFileSync('python3', ['-I', '-c', BUILD, path.join(ROOT, 'scraper'), dir], { input: JSON.stringify(p) });
  return { dir: path.join(dir, 'inv'), scrapedAt: p.scrapedAt, yardShard: JSON.parse(String(out)) };
}
const A = buildScan('a', payload(SCAN_A, []));
const B = buildScan('b', payload(SCAN_B, [X, Y]));
console.log(`fixture: scan A ${SCAN_A}, scan B ${SCAN_B}, yard shards ${JSON.stringify(B.yardShard)}`);

/* arrivals history for the compact forecast (made up), around Ogden */
const ARR_INDEX = {
  builtAt: SCAN_B, windowStart: day(56), windowEnd: day(1), weeks: 8,
  yardFields: ['location', 'lat', 'lng', 'coveredWeeks', 'stale'],
  yards: [[YARDS[0][0], YARDS[0][3], YARDS[0][4], 8, 0], [YARDS[1][0], YARDS[1][3], YARDS[1][4], 8, 0]],
  makes: { Toyota: ['toyota', 0] },
};
const ARR_TOYOTA = { builtAt: SCAN_B, windowEnd: day(1), make: 'Toyota', slug: 'toyota',
  models: { '4Runner': [[0, 1999, 1, 2, 1, 2, 1, 2, 1, 2], [1, 2001, 2, 1, 2, 1, 2, 1, 2, 1]] } };

const OGDEN = { lat: 41.223, lng: -111.9738 };
const W = (make, model, i, over = {}) => ({ make, model, yrMin: null, yrMax: null, matchOnly: false, radiusMi: 250, ...OGDEN,
  driveFilter: '', trimFilter: '', addedAt: `2026-11-0${i}T10:00:00.000Z~aa0${i}`, ...over });
const WATCHES = [W('Toyota', '4Runner', 1), W('Toyota', 'Tacoma', 2), W('Honda', 'Civic', 3, { radiusMi: 100 })];

/* git show of a ref's docs/ file (BASELINE_REF) */
const gitFile = (ref, rel) => { try { return execFileSync('git', ['-C', ROOT, 'show', `${ref}:docs/${rel}`]); } catch (e) { return null; } };

/* ---------- one browser context: the server, the shell, the clock ---------- */
async function open(browser, { native = null, storage = {}, live = A, edge = null, width = 390, height = 844, hash = '', ref = null, delay = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: SHOTS ? 3 : 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  // srv.live: what GitHub Pages serves now; srv.edge: what the site's edge
  // cache answers a plain (not cache-busted) manifest request with.
  const srv = { live, edge: edge || live, manifest: [], shards: [] };
  const scanDir = (v) => [A, B].find(s => s.scrapedAt === v);
  await page.route('**/*', async (route) => {
    const q = route.request();
    const u = new URL(q.url());
    const cors = { 'access-control-allow-origin': '*' };
    if (u.hostname === 'yardscout.io') {
      const inv = u.pathname.match(/\/data\/inv\/([^/]+\.json)$/);
      if (inv) {
        const name = inv[1];
        if (name === 'manifest.json') {
          const busted = u.searchParams.has('t');
          srv.manifest.push({ busted, scan: u.searchParams.get('scan'), at: Date.now() });
          const s = busted ? srv.live : srv.edge;
          return route.fulfill({ path: path.join(s.dir, name), contentType: 'application/json', headers: cors });
        }
        // Every other file is asked for by its scan (?v=<scrapedAt>).
        const s = scanDir(u.searchParams.get('v')) || srv.live;
        srv.shards.push(name + '@' + (s === A ? 'A' : 'B'));
        const wait = delay[name];
        if (wait) await new Promise(r => setTimeout(r, wait));
        const f = path.join(s.dir, name);
        return fs.existsSync(f) ? route.fulfill({ path: f, contentType: 'application/json', headers: cors }) : route.fulfill({ status: 404, headers: cors, body: '' });
      }
      const arr = u.pathname.match(/\/data\/arrivals\/([^/?]+\.json)$/);
      if (arr) return route.fulfill({ json: arr[1] === 'index.json' ? ARR_INDEX : arr[1] === 'toyota.json' ? ARR_TOYOTA : {}, status: arr[1] === 'index.json' || arr[1] === 'toyota.json' ? 200 : 404, headers: cors });
      if (u.pathname.startsWith('/data/')) {
        // Only the shell's small side files; the real inventory never.
        if (/inventory_live\.json|inventory_meta\.json/.test(u.pathname)) return route.fulfill({ status: 404, headers: cors, body: '' });
        const f = path.join(DOCS, path.normalize(decodeURIComponent(u.pathname)));
        return f.startsWith(DOCS) && fs.existsSync(f) ? route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/json', headers: cors }) : route.fulfill({ status: 404, headers: cors, body: '' });
      }
      if (u.pathname === '/geo') return route.fulfill({ json: { ok: false }, headers: cors });
      let rel = decodeURIComponent(u.pathname).replace(/^\//, '') || 'index.html';
      if (ref) { const b = gitFile(ref, rel); if (b) return route.fulfill({ body: b, contentType: TYPES[path.extname(rel)] || 'application/octet-stream' }); }
      const f = path.join(DOCS, path.normalize(rel));
      return f.startsWith(DOCS) && fs.existsSync(f) && !fs.statSync(f).isDirectory()
        ? route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : route.fulfill({ status: 404, body: '' });
    }
    if (/api\.zippopotam\.us/.test(u.href)) return route.fulfill({ json: { places: [{ latitude: String(OGDEN.lat), longitude: String(OGDEN.lng) }] }, headers: cors });
    if (u.hostname === 'yardscout-api.yardscout.workers.dev') {
      if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
      return route.fulfill({ status: u.pathname === '/v1/device/register' ? 200 : 404, json: { ok: true, push: true }, headers: cors });
    }
    return route.abort();
  });
  await page.addInitScript(({ native, storage }) => {
    navigator.sendBeacon = () => true;
    if (!sessionStorage.getItem('__seeded')) {
      localStorage.setItem('jh_honesty_ack', '1');
      localStorage.setItem('ys_install_hint', '1');
      localStorage.setItem('jh_zip', '84401');
      for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
      sessionStorage.setItem('__seeded', '1');
    }
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = '*,*::before,*::after{transition-duration:0s!important;animation-duration:0s!important}';
      document.head.appendChild(st);
    });
    if (native) {
      const pn = {};
      window.__pn = pn;
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => native, Plugins: {
        Purchases: { isEntitled: async () => ({ entitled: localStorage.getItem('jh_pro') === '1' }), getProduct: async () => ({ available: false }), purchase: async () => ({ cancelled: true }), restore: async () => ({ entitled: false }) },
        PushNotifications: { addListener: (n, fn) => { pn[n] = fn; return { remove() {} }; }, checkPermissions: async () => ({ receive: 'granted' }), requestPermissions: async () => ({ receive: 'granted' }),
          register: async () => {} },
        App: { addListener: () => ({ remove() {} }), getInfo: async () => ({ version: '1.13.4', build: '45' }), getLaunchUrl: async () => null },
        Geolocation: { getCurrentPosition: async () => { throw new Error('x'); }, checkPermissions: async () => ({ location: 'prompt' }) },
        Review: { requestReview: async () => {} },
      } };
    }
  }, { native, storage });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  await page.goto('https://yardscout.io/' + hash, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded, null, { timeout: 60000 });
  await page.evaluate(() => { window.__ev = []; window.sendEvent = (e) => window.__ev.push(e); });
  const shot = async (name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, name + '.png') });
  };
  const until = (fn, arg, ms = 15000) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
  return { ctx, page, srv, errors, shot, until };
}
const busted = (srv) => srv.manifest.filter(m => m.busted);
const tapData = (cars, { asText = false, scan = SCAN_B } = {}) => ({
  url: '/#alert=' + encodeURIComponent(cars[0].id), scan, cars: asText ? JSON.stringify(cars) : cars,
});
/* What the Alerts tab's alert block shows. */
const arrival = (page) => page.evaluate(() => {
  const el = document.getElementById('alert-arrival');
  const cards = el ? [...el.querySelectorAll('.car-card')] : [];
  return {
    shown: !!el && !el.hidden && !!el.getClientRects().length,
    state: el ? el.dataset.state || '' : '',
    note: el && el.querySelector('.aa-note') ? el.querySelector('.aa-note').innerText.replace(/\s+/g, ' ').trim() : '',
    check: !!(el && el.querySelector('[data-act="aa-check"]')),
    cards: cards.map(c => ({ push: c.classList.contains('alert-push-card'), vkey: c.dataset.vkey || '', id: c.dataset.alertId || '',
      text: c.innerText.replace(/\s+/g, ' ').trim(), badge: !!c.querySelector('.badge-alert') })),
    tab: document.getElementById('tab-alerts').classList.contains('active'),
    scan: liveScrapedAt, complete: liveComplete,
  };
});
const STORE_WL = { yardscout_watchlist: JSON.stringify(WATCHES) };

const browser = await chromium.launch();
try {
  /* ---- 1. the race: resume revalidation, then the alert tap (iOS) ---- */
  {
    const v = await open(browser, { native: 'ios', storage: { ...STORE_WL, ys_push_on: '1' } });
    await v.until(() => liveComplete);
    check('1 race: boot shows the old scan, without the car', await v.page.evaluate(({ a, x }) => liveScrapedAt === a && !liveInventory.some(c => String(c.id) === x), { a: SCAN_A, x: X.id }));
    const before = await v.page.evaluate(() => localStorage.getItem('yardscout_watchlist'));
    // 14:37: Pages has the new scan; the edge still answers a plain request with the old one.
    v.srv.live = B; v.srv.edge = A; v.srv.manifest.length = 0;
    await v.page.evaluate((data) => {
      // The phone comes back to the foreground (Capacitor's 'resume'), and
      // the notification tap arrives a moment later through the plugin.
      document.dispatchEvent(new Event('resume'));
      window.__pn.pushNotificationActionPerformed({ actionId: 'tap', notification: { data } });
    }, tapData([X]));
    const early = await arrival(v.page);
    check('1 race: the Alerts tab opens with the car from the push on top at once',
      early.tab && early.shown && early.cards.length === 1 && early.cards[0].badge
      && /1997 Toyota 4Runner/.test(early.cards[0].text) && /Utah Pic-A-Part - Orem/.test(early.cards[0].text) && /404/.test(early.cards[0].text) && /Set out/.test(early.cards[0].text),
      JSON.stringify(early));
    await v.shot('alerts-fix-1201-opened-from-alert-loading');
    const got = await v.until((x) => { const el = document.querySelector('#alert-arrival .car-card[data-vkey]'); return liveInventory.some(c => String(c.id) === x) && !!el; }, X.id);
    const late = await arrival(v.page);
    check('1 race: then the car from the list (pull sheet, details), the new scan on screen',
      got && late.scan === SCAN_B && late.cards.length === 1 && !late.cards[0].push && late.cards[0].badge && late.state === 'ok', JSON.stringify(late));
    const bm = busted(v.srv);
    check('1 race: one fetch past the caches, naming the scan the push came from',
      bm.length === 1 && bm[0].scan === SCAN_B, JSON.stringify(v.srv.manifest));
    check('1 race: and no more than that one plus the resume\'s plain revalidation', v.srv.manifest.length === 2, JSON.stringify(v.srv.manifest));
    check('1 race: the car is first in the matches section, not repeated in the list', await v.page.evaluate((x) => {
      const sec = document.getElementById('alert-matches-sec'), arr = document.getElementById('alert-arrival'), grid = document.getElementById('alert-matches-grid');
      return arr.parentNode === sec && !!(arr.compareDocumentPosition(grid) & Node.DOCUMENT_POSITION_FOLLOWING)
        && !grid.querySelector(`.car-card[data-vkey="${x}"]`) && grid.querySelectorAll('.car-card').length > 0;
    }, X.id));
    const top = await v.page.evaluate(() => { window.scrollTo(0, 0); const c = document.querySelector('#tab-alerts .car-card'); return c ? c.getBoundingClientRect().top : 9999; });
    check('1 race: the alerted car is on the first phone screen', top < 844 - 120, String(top));
    await v.shot('alerts-fix-1201-opened-from-alert');
    check('1 race: the remembered scan is cleared once the list has it', await v.page.evaluate(() => localStorage.getItem('ys_alert_pending') === null));
    check('1 rule 6: the stored watch list is unchanged', before === await v.page.evaluate(() => localStorage.getItem('yardscout_watchlist')));
    check('1 race: no page error', !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }

  /* ---- baseline (BASELINE_REF): the same race on an older shell ---- */
  if (process.env.BASELINE_REF) {
    const v = await open(browser, { native: 'ios', storage: { ...STORE_WL, ys_push_on: '1' }, ref: process.env.BASELINE_REF });
    await v.until(() => liveComplete);
    v.srv.live = B; v.srv.edge = A; v.srv.manifest.length = 0;
    await v.page.evaluate((data) => {
      document.dispatchEvent(new Event('resume'));
      window.__pn.pushNotificationActionPerformed({ actionId: 'tap', notification: { data } });
    }, tapData([X]));
    await v.page.waitForTimeout(8000);
    const r = await v.page.evaluate((x) => ({ scan: liveScrapedAt, car: liveInventory.some(c => String(c.id) === x) }), X.id);
    console.log(`INFO  baseline ${process.env.BASELINE_REF}: 8 s after the tap the app shows scan ${r.scan === SCAN_A ? 'A (the old one)' : r.scan === SCAN_B ? 'B (the new one)' : r.scan}, alerted car in the list: ${r.car}; manifest requests ${JSON.stringify(v.srv.manifest.map(m => (m.busted ? 'busted' : 'plain')))}`);
    await v.shot('alerts-fix-1201-baseline');
    await v.ctx.close();
  }

  /* ---- 2. behind: tapped before the scan reached the site ---- */
  {
    const v = await open(browser, { native: 'ios', storage: { ...STORE_WL, ys_push_on: '1' } });
    await v.until(() => liveComplete);
    v.srv.manifest.length = 0;   // Pages still serves scan A everywhere
    await v.page.evaluate((data) => window.__pn.pushNotificationActionPerformed({ actionId: 'tap', notification: { data } }), tapData([X]));
    await v.until(() => document.getElementById('alert-arrival').dataset.state === 'behind');
    const a = await arrival(v.page);
    check('2 behind: the car from the push, a line that the scan has not reached the app, "Check again"',
      a.state === 'behind' && a.cards.length === 1 && a.cards[0].push && /hasn.t reached the app yet/.test(a.note) && a.check, JSON.stringify(a));
    await v.shot('alerts-fix-1201-opened-from-alert-behind');
    await v.page.waitForTimeout(6000);
    check('2 behind: one fetch past the caches, and no polling after it', busted(v.srv).length === 1 && v.srv.manifest.length === 1, JSON.stringify(v.srv.manifest));
    check('2 behind: the scan is remembered on the phone', await v.page.evaluate((b) => JSON.parse(localStorage.getItem('ys_alert_pending') || '{}').scan === b, SCAN_B));
    v.srv.live = B; v.srv.edge = A;   // deployed now
    await v.page.click('#alert-arrival [data-act="aa-check"]');
    const ok = await v.until((x) => !!document.querySelector(`#alert-arrival .car-card[data-vkey="${x}"]`), X.id);
    check('2 behind: Check again, after the deploy: the car from the list', ok && (await arrival(v.page)).state === 'ok', JSON.stringify(await arrival(v.page)));
    check('2 behind: Check again made exactly one more fetch past the caches', busted(v.srv).length === 2, JSON.stringify(v.srv.manifest));
    check('2 behind: the remembered scan is cleared', await v.page.evaluate(() => localStorage.getItem('ys_alert_pending') === null));
    check('2 behind: no page error', !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }

  /* ---- 3. resume: a push received while open (Android, cars as JSON text) ---- */
  {
    const v = await open(browser, { native: 'android', storage: { ...STORE_WL, ys_push_on: '1' } });
    await v.until(() => liveComplete);
    await v.page.click('.tab[data-tab="live"]');
    v.srv.manifest.length = 0;
    await v.page.evaluate((data) => window.__pn.pushNotificationReceived({ id: '1', data }), tapData([X], { asText: true }));
    await v.page.waitForTimeout(1500);
    const s = await v.page.evaluate(() => ({ tab: document.querySelector('.tab.active').dataset.tab, pend: localStorage.getItem('ys_alert_pending') }));
    check('3 resume: a push while open does not move the person; one fetch; the scan remembered (not there yet)',
      s.tab === 'live' && busted(v.srv).length === 1 && !!s.pend, JSON.stringify([s, v.srv.manifest]));
    v.srv.live = B; v.srv.edge = A;
    await v.page.evaluate(() => { _lastAlertResume = 0; document.dispatchEvent(new Event('visibilitychange')); });
    const ok = await v.until((x) => liveInventory.some(c => String(c.id) === x), X.id);
    check('3 resume: the next return to the app fetches past the caches once, and gets it', ok && busted(v.srv).length === 2, JSON.stringify(v.srv.manifest));
    await v.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await v.page.waitForTimeout(1000);
    check('3 resume: another return right after fetches nothing more', busted(v.srv).length === 2, JSON.stringify(v.srv.manifest));
    await v.page.click('.tab[data-tab="alerts"]');
    const a = await arrival(v.page);
    check('3 resume: the Alerts tab has the car on top', a.shown && a.cards.length === 1 && !a.cards[0].push && a.cards[0].vkey === X.id, JSON.stringify(a));
    check('3 resume: no page error', !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }

  /* ---- 4. boot with a remembered alert ---- */
  {
    const pend = JSON.stringify({ id: X.id, scan: SCAN_B, cars: [X], at: Date.now() - 60000 });
    const v = await open(browser, { storage: { ...STORE_WL, ys_alert_pending: pend }, live: B, edge: A });
    await v.until(() => liveComplete);
    check('4 boot: the first fetch goes past the caches for the remembered scan, and only it',
      v.srv.manifest.length === 1 && busted(v.srv).length === 1 && busted(v.srv)[0].scan === SCAN_B, JSON.stringify(v.srv.manifest));
    check('4 boot: the new scan with the car', await v.page.evaluate((x) => liveScrapedAt && liveInventory.some(c => String(c.id) === x), X.id));
    await v.page.click('.tab[data-tab="alerts"]');
    const a = await arrival(v.page);
    check('4 boot: the Alerts tab has it on top; the memory is cleared', a.shown && a.cards[0] && a.cards[0].vkey === X.id
      && await v.page.evaluate(() => localStorage.getItem('ys_alert_pending') === null), JSON.stringify(a));
    check('4 boot: no page error', !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }

  /* ---- 5. the alerted car's region comes with the first screen ---- */
  {
    // Atlanta's region is slow, so the new scan cannot be complete when it
    // first goes on screen; Phoenix (the alerted car) must be in by then.
    const den = 'shard-' + String(B.yardShard[4]).padStart(2, '0') + '.json';
    const phx = B.yardShard[2], near = [B.yardShard[0], B.yardShard[1]];
    if (near.includes(phx) || near.includes(B.yardShard[4]) || B.yardShard[4] === phx) {
      check('5 region: fixture puts Orem/Ogden, Phoenix and Atlanta in their own regions', false, JSON.stringify(B.yardShard));
    } else {
      const pro = { yardscout_watchlist: JSON.stringify([W('Toyota', '4Runner', 1, { radiusMi: null, lat: undefined, lng: undefined })]), jh_pro: '1', ys_push_on: '1' };
      const v = await open(browser, { native: 'ios', storage: pro, delay: { [den]: 3000 } });
      await v.until(() => liveComplete, null, 30000);
      await v.page.evaluate((b) => {
        const orig = _invApply;
        window._invApply = function (s) { orig(s); if (s.m.scrapedAt === b && !window.__firstB) window.__firstB = { complete: liveComplete, y: liveInventory.some(c => String(c.id) === 'phx-4r-Y1') }; };
      }, SCAN_B);
      v.srv.live = B; v.srv.edge = A;
      await v.page.evaluate((data) => window.__pn.pushNotificationActionPerformed({ actionId: 'tap', notification: { data } }), tapData([Y]));
      await v.until(() => !!window.__firstB);
      const f = await v.page.evaluate(() => window.__firstB);
      check('5 region: the first screen of the new scan already has the alerted car 600 mi away (the rest still loading)', f && f.y && !f.complete, JSON.stringify(f));
      check('5 region: no page error', !v.errors.length, v.errors.join(' | '));
      await v.ctx.close();
    }
  }

  /* ---- 6. web: a push opening a new window ---- */
  {
    const hash = '#alert=' + encodeURIComponent(X.id) + '&scan=' + encodeURIComponent(SCAN_B) + '&ac=' + encodeURIComponent(JSON.stringify([X]));
    const v = await open(browser, { storage: STORE_WL, live: B, edge: A, hash });
    await v.until((x) => !!document.querySelector(`#alert-arrival .car-card[data-vkey="${x}"]`), X.id);
    const a = await arrival(v.page);
    check('6 web cold: Alerts tab, the car on top from the list, the hash cleared, one fetch past the caches',
      a.tab && a.cards[0] && a.cards[0].vkey === X.id && await v.page.evaluate(() => location.hash === '') && busted(v.srv).length === 1 && v.srv.manifest.length === 1,
      JSON.stringify([a, v.srv.manifest]));
    check('6 web cold: no page error', !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }

  /* ---- 7. the Alerts tab order ---- */
  {
    const v = await open(browser, { storage: STORE_WL, live: B, edge: B });
    await v.until(() => liveComplete);
    const before = await v.page.evaluate(() => localStorage.getItem('yardscout_watchlist'));
    await v.page.click('.tab[data-tab="alerts"]');
    await v.page.waitForSelector('#alert-matches-grid .car-card');
    const o = await v.page.evaluate(() => {
      const id = (x) => document.getElementById(x);
      const after = (a, b) => !!(id(a).compareDocumentPosition(id(b)) & Node.DOCUMENT_POSITION_FOLLOWING);
      const cards = [...document.querySelectorAll('#alert-matches-grid > .car-card')];
      const vis = cards.filter(c => !c.hidden);
      const dates = vis.map(c => liveInventory.find(x => vehicleKey(x) === c.dataset.vkey)).map(x => yardDateMs(x.dateAdded));
      const first = vis[0].getBoundingClientRect().top + window.scrollY;
      return {
        order: after('alert-matches-sec', 'alert-watches-sec') && after('alert-watches-sec', 'alerts-intro') && after('alerts-intro', 'alerts-how-head'),
        heading: id('alert-matches-h').textContent, summary: id('alert-matches-bar').textContent.trim(),
        firstTop: first, newestFirst: dates.every((d, i) => !i || dates[i - 1] >= d),
        total: cards.length, visible: vis.length, more: id('alert-matches-more').hidden ? '' : id('alert-matches-more').textContent,
        panelHidden: id('alert-add-panel').hidden && !id('alert-add-panel').getClientRects().length,
        addBtn: id('alert-add-open').textContent, addVisible: !!id('alert-add-open').getClientRects().length,
        watchesH: id('alert-watches-h').textContent, rows: document.querySelectorAll('#alert-watchlist .watchlist-item').length,
        chartsShown: [...document.querySelectorAll('#alert-watchlist .ysf')].filter(e => e.checkVisibility()).length,
      };
    });
    check('7 with watches: cars, then watches, then the explainer, then "How alerts reach you"', o.order, JSON.stringify(o));
    check('7 with watches: "Cars matching your watches", one summary line', o.heading === 'Cars matching your watches' && /^\d+ cars? in yards now, newest first$/.test(o.summary), JSON.stringify(o));
    check('7 with watches: the first car is on the first phone screen', o.firstTop < 844 - 150, String(o.firstTop));
    check('7 with watches: newest first', o.newestFirst, JSON.stringify(o));
    check('7 with watches: 10 cars, then "Show all"', o.total > 10 && o.visible === 10 && o.more === `Show all ${o.total} cars`, JSON.stringify(o));
    await v.shot('alerts-fix-1201-alerts-with-watches');
    await v.page.click('#alert-matches-more');
    check('7 Show all: every car shown, the button gone', await v.page.evaluate(() => !document.querySelector('#alert-matches-grid > .car-card[hidden]') && document.getElementById('alert-matches-more').hidden));
    check('7 with watches: the form is folded behind "+ Add a vehicle"', o.panelHidden && o.addVisible && o.addBtn === '+ Add a vehicle' && o.watchesH === 'Your watches (3)', JSON.stringify(o));
    check('7 with watches: compact rows (no forecast chart open)', o.rows === 3 && o.chartsShown === 0, JSON.stringify(o));
    await v.page.click('#alert-add-open');
    const op = await v.page.evaluate(() => ({ panel: !!document.getElementById('alert-add-panel').getClientRects().length,
      focus: document.activeElement === document.getElementById('alert-make'), exp: document.getElementById('alert-add-open').getAttribute('aria-expanded'),
      label: document.getElementById('alert-add-open').textContent,
      under: document.getElementById('alert-add-panel').parentNode.id === 'alert-watches-sec',
      drive: document.getElementById('alert-drive').disabled, trim: document.getElementById('alert-trim').disabled }));
    check('7 + Add a vehicle: the form opens under "Your watches", Make focused', op.panel && op.focus && op.exp === 'true' && op.label === 'Close' && op.under, JSON.stringify(op));
    check('7 free: drivetrain and trim stay Pro (disabled)', op.drive && op.trim, JSON.stringify(op));
    check('7 a re-render (a background load landing) keeps the open form and its focus',
      await v.page.evaluate(() => { renderAlerts(); return document.activeElement === document.getElementById('alert-make') && !document.getElementById('alert-add-panel').hidden; }));
    await v.shot('alerts-fix-1201-add-open');
    await v.page.click('#alert-add-open');
    check('7 Close folds it again', await v.page.evaluate(() => document.getElementById('alert-add-panel').hidden));
    await v.page.locator('#alert-watchlist .watchlist-item').nth(1).locator('.wl-edit').click();
    const ed = await v.page.evaluate(() => ({ panel: !document.getElementById('alert-add-panel').hidden, btn: document.getElementById('alert-add-btn').textContent,
      make: document.getElementById('alert-make').value, editing: !!document.querySelector('#alert-watchlist .watchlist-item.editing') }));
    check('7 Edit: the form opens with the watch in it ("Save changes")', ed.panel && ed.btn === 'Save changes' && ed.make === 'Toyota' && ed.editing, JSON.stringify(ed));
    await v.page.click('#alert-edit-note .linklike');
    check('7 Cancel: folded again, nothing changed', await v.page.evaluate(() => document.getElementById('alert-add-panel').hidden && document.getElementById('alert-add-btn').textContent === 'Add'));
    check('7 rule 6: rendering, folding, Edit and Cancel leave the stored list byte-for-byte unchanged', before === await v.page.evaluate(() => localStorage.getItem('yardscout_watchlist')));
    // The free limit still holds: two more watches fill it, a sixth opens the Pro sheet.
    await v.page.evaluate(() => {
      const l = loadWatchlist();
      for (const [mk, md, i] of [['Ford', 'Ranger', 4], ['Nissan', 'Frontier', 5]]) l.push({ make: mk, model: md, yrMin: null, yrMax: null, matchOnly: false, radiusMi: 250, lat: 41.223, lng: -111.9738, driveFilter: '', trimFilter: '', addedAt: `2026-11-0${i}T10:00:00.000Z~aa0${i}` });
      saveWatchlist(l); renderAlerts();
    });
    await v.page.click('#alert-add-open');
    await v.page.selectOption('#alert-make', 'Honda');
    await v.page.click('#alert-add-btn');
    check('7 free limit: a sixth watch opens the Pro sheet and saves nothing', await v.until(() => document.getElementById('upgrade-sheet').classList.contains('open') && loadWatchlist().length === 5));
    await v.page.evaluate(() => { if (typeof closeUpgradeSheet === 'function') closeUpgradeSheet(); });
    await v.page.locator('#alert-watchlist .watchlist-item').nth(4).locator('.wl-remove:not(.wl-edit)').click();
    check('7 Remove still removes that watch', await v.page.evaluate(() => loadWatchlist().length === 4 && document.getElementById('alert-watches-h').textContent === 'Your watches (4)'));
    // Pro: the Pro-only fields open.
    await v.page.evaluate(() => { localStorage.setItem('jh_pro', '1'); applyProGates(); renderAlerts(); });
    check('7 Pro: drivetrain and trim usable', await v.page.evaluate(() => !document.getElementById('alert-drive').disabled && !document.getElementById('alert-trim').disabled));
    // No watches: the explainer and the open form first.
    await v.page.evaluate(() => { localStorage.removeItem('jh_pro'); applyProGates(); saveWatchlist([]); renderAlerts(); window.scrollTo(0, 0); });
    const n = await v.page.evaluate(() => {
      const id = (x) => document.getElementById(x);
      const after = (a, b) => !!(id(a).compareDocumentPosition(id(b)) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { order: after('alerts-intro', 'alert-add-panel') && after('alert-add-panel', 'alert-watches-sec') && after('alert-watches-sec', 'alert-matches-sec'),
        panel: !!id('alert-add-panel').getClientRects().length, head: id('alert-watches-head').hidden,
        formTop: id('alert-make').getBoundingClientRect().top, heading: id('alert-matches-h').textContent };
    });
    check('7 without watches: the explainer and the open form first, then the (empty) list, then matches', n.order && n.panel && n.head && n.formTop < 844 && n.heading === 'Current matches in yard', JSON.stringify(n));
    await v.shot('alerts-fix-1201-alerts-no-watches');
    const wide = await v.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check('7 no horizontal overflow', wide <= 0, String(wide));
    check('7 no page error', !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }

  /* ---- 8. the folded forecast ---- */
  for (const width of [390, 320]) {
    const v = await open(browser, { storage: STORE_WL, live: B, edge: B, width });
    await v.until(() => liveComplete);
    const before = await v.page.evaluate(() => localStorage.getItem('yardscout_watchlist'));
    await v.page.click('.tab[data-tab="alerts"]');
    const shown = await v.until(() => { const f = document.querySelector('#alert-watchlist .wf-fold'); return f && !f.hidden; });
    const f0 = await v.page.evaluate(() => {
      const f = [...document.querySelectorAll('#alert-watchlist .wf-fold')];
      const x = f[0];
      return { folds: f.length, hiddenOthers: f.slice(1).every(e => e.hidden), open: x.open, label: x.querySelector('.wf-h').textContent,
        headline: x.querySelector('.ysf-headline') ? x.querySelector('.ysf-headline').textContent : '',
        barsVisible: x.querySelector('.ysf-bars') ? x.querySelector('.ysf-bars').checkVisibility() : null,
        sumH: x.querySelector('summary').getBoundingClientRect().height };
    });
    check(`8 ${width}px: the forecast is folded, its label is its own headline`, shown && !f0.open && f0.label && f0.label === f0.headline && f0.barsVisible === false && f0.sumH >= 44, JSON.stringify(f0));
    check(`8 ${width}px: a make with no history file (Honda) shows no fold`, await v.page.evaluate(() => {
      const row = [...document.querySelectorAll('#alert-watchlist .watchlist-item')].find(r => /Civic/.test(r.querySelector('.wl-name').textContent));
      const f = row && row.querySelector('.wf-fold');
      return !!f && f.hidden && !f.getClientRects().length;
    }), JSON.stringify(f0));
    await v.page.click('#alert-watchlist .wf-fold summary');
    const f1 = await v.page.evaluate(() => { const x = document.querySelector('#alert-watchlist .wf-fold'); const b = x.querySelector('.ysf-bars'); return { open: x.open, vis: b.checkVisibility(), barsH: b.getBoundingClientRect().height }; });
    check(`8 ${width}px: one tap shows the bars`, f1.open && f1.vis && f1.barsH > 0, JSON.stringify(f1));
    if (width === 390) await v.shot('alerts-fix-1201-forecast-open');
    await v.page.evaluate(() => renderAlerts());
    await v.page.waitForTimeout(400);
    const ro = await v.page.evaluate(() => { const x = document.querySelector('#alert-watchlist .wf-fold'); return { open: x.open, hidden: x.hidden, vis: x.querySelector('.ysf-bars') ? x.querySelector('.ysf-bars').checkVisibility() : null, keys: [..._wfOpen], k: x.dataset.wfk }; });
    check(`8 ${width}px: still open after a re-render`, ro.open && ro.vis, JSON.stringify(ro));
    await v.page.click('#alert-watchlist .wf-fold summary');
    await v.page.click('#alert-watchlist .wf-fold summary');
    await v.page.waitForTimeout(200);
    const ev = await v.page.evaluate(() => window.__ev.filter(e => e.startsWith('watch-forecast/')));
    check(`8 ${width}px: counted shown once and open once`, JSON.stringify(ev.sort()) === '["watch-forecast/open","watch-forecast/shown"]', JSON.stringify(ev));
    check(`8 ${width}px: rule 6, the stored watch list unchanged`, before === await v.page.evaluate(() => localStorage.getItem('yardscout_watchlist')));
    const wide = await v.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`8 ${width}px: no horizontal overflow`, wide <= 0, String(wide));
    check(`8 ${width}px: no page error`, !v.errors.length, v.errors.join(' | '));
    await v.ctx.close();
  }
} finally {
  await browser.close();
  fs.rmSync(TMP, { recursive: true, force: true });
}
console.log(failures ? `${failures} FAILURE(S), ${passes} passed` : `ALL PASS (${passes})`);
process.exit(failures ? 1 : 0);
