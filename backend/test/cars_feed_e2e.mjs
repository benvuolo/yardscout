/* Browser e2e: the Cars tab as a feed (ops/design.md, 2026-11-16, owner:
 * "intuitive, shareable, easy to scroll, Facebook Marketplace level
 * addicting"). Items 1 to 11 of the build brief:
 *   1  tiles: at 390x844 and 360x800, zip set and the first-run note
 *      acknowledged: rows without photos, at least four tiles fully on the
 *      first screen above the tab bar (a fixed no-photo list every run, and
 *      today's data when its first rows have no photos); rows with photos,
 *      the first row whole and the second begun (2026-11-20); about five
 *      columns at 1280; car-card + data-vkey kept
 *   2  a tile opens the car screen with every block the big card had, plus
 *      "More <make model> near you"; closing returns to the same scroll
 *      offset; the car screen's photo opens the viewer, a tile's opens the car
 *   3  bookmark (pull sheet) and share on every tile, 44 px, top corners
 *   4  one summary line; "updated" visible at 320; national numbers, never 0,
 *      with no location
 *   5  chips: All / New / This week / makes / models, in sync with Filters
 *      and the search box both ways; narrow/chip counted once a day
 *   6  endless scroll: 40 tiles, more near the bottom, the cap line
 *   7  "N set out near you since your last visit (date)" with a faked
 *      earlier visit day, Show just those, the divider, held for the session
 *   8  share a one-model list: /landed/<make>/<model> when the site has the
 *      page, else the tagged #cars= link
 *   9  first visit: "How to read this" after the first row of tiles on a phone
 *   10 the app banner waits for the third row (or 30 s) on a first visit
 *   11 the watch strip's one-step email ask: for ONE model the free email
 *      alert (2026-11-18), for several models or the whole make the Monday
 *      email; one watch + one request with the right body; the alert's ask
 *      counts free-alert-shown once a visit and never email-asked; an alert
 *      already here, or declined ("or just watch it here"), brings the
 *      Monday email back; a full list sends nothing; confirmed Monday
 *      subscriber: the alert at once, or Add; Pro and the app shells keep
 *      today's strip; the toast does not ask again; stored watches untouched
 * Offline: serves docs/ on 127.0.0.1 (also answers https://yardscout.io/ from
 * disk for the app-shell page), blocks every other host, answers the API's
 * /v1/recap/* and /v1/free-alert/* POSTs itself. Images from the yards are answered with a 1x1
 * PNG so photo boxes behave as loaded.
 *   node backend/test/cars_feed_e2e.mjs */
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
  const f = fileFor(new URL(q.url, 'http://x').pathname);
  if (!f) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const BASE = `http://127.0.0.1:${srv.address().port}/`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const WL = 'yardscout_watchlist';
const SUB = Buffer.from('visitor@example.com').toString('base64url') + '.' + 'a'.repeat(64);

let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log('  ok   ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? '  -> ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 400) : '')); } };
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const browser = await chromium.launch();
async function open({ w = 390, h = 844, storage = {}, zip = true, ack = true, qs = '', native = null, origin = BASE, mobile = w < 700 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: origin.replace(/\/$/, '') }).catch(() => {});
  const page = await ctx.newPage();
  const posts = [];
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const q = route.request();
    const u = new URL(q.url());
    if (u.hostname === 'api.test' && (u.pathname.startsWith('/v1/recap/') || u.pathname.startsWith('/v1/free-alert/'))) {
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST' };
      if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      const body = JSON.parse(q.postData() || '{}');
      posts.push({ path: u.pathname, body });
      // The free alert: a token for the address this browser holds proves the
      // inbox, so the alert is on at once (free_email_alert.js); else a link.
      if (u.pathname === '/v1/free-alert/signup' && body.sub) return route.fulfill({ status: 200, json: { ok: true, state: 'on', sub: body.sub }, headers: cors });
      if (u.pathname === '/v1/free-alert/status') return route.fulfill({ status: 200, json: { ok: true, state: 'off' }, headers: cors });
      return route.fulfill({ status: 200, json: { ok: true, state: u.pathname.endsWith('/add') ? 'added' : 'confirm-sent' }, headers: cors });
    }
    if (q.method() === 'POST') { posts.push({ path: u.hostname + u.pathname, body: q.postData() }); return route.abort(); }
    if (u.hostname === 'yardscout.io') {
      const f = fileFor(u.pathname);
      if (f) return route.fulfill({ path: f, contentType: T[path.extname(f)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
      return route.fulfill({ status: 404, body: '' });
    }
    if (q.resourceType() === 'image') return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    return route.abort();
  });
  await page.addInitScript(({ storage, zip, ack, native }) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    if (ack) localStorage.setItem('jh_honesty_ack', '1');
    if (zip) {
      localStorage.setItem('jh_zip', '95112');
      localStorage.setItem('jh_zip_coords', JSON.stringify({ '95112': { lat: 37.3485, lng: -121.8863 } }));
      localStorage.setItem('jh_radius', '100');
    }
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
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
  }, { storage, zip, ack, native });
  await page.addInitScript(() => { window.__YS_RECAP_API = 'https://api.test'; window.__shared = []; });
  await page.goto(origin + qs, { waitUntil: 'domcontentloaded' });
  // The whole scan arrives on the web with a location; the app shells and a
  // visitor with no location stop at the first view.
  await page.waitForFunction((zip) => typeof liveLoaded !== 'undefined' && liveLoaded && !(typeof _inv !== 'undefined' && _inv && !liveComplete && invViewPending())
    && (liveComplete || !zip || (window.Capacitor && document.querySelector('#live-grid .car-card'))), zip, { timeout: 180000 });
  await page.waitForTimeout(600);
  // Record what the app counts (analytics are off on 127.0.0.1; track is the one door).
  await page.evaluate(() => { window.__tracked = []; window.track = (e) => { window.__tracked.push(String(e)); }; });
  return { ctx, page, posts, errors };
}
const tracked = (page) => page.evaluate(() => window.__tracked.slice());
const tileCount = (page) => page.evaluate(() => document.querySelectorAll('#live-grid > .car-tile').length);

try {
  /* ---------- 1. tiles: four on the first phone screen ---------- */
  console.log('1. Tiles');
  for (const [w, h] of [[390, 844], [360, 800]]) {
    const { page, ctx, errors } = await open({ w, h });
    const m = await page.evaluate(() => {
      const tb = document.querySelector('.tabs').getBoundingClientRect();
      const bottom = tb.top > innerHeight / 2 ? tb.top : innerHeight;
      const tiles = [...document.querySelectorAll('#live-grid > .car-tile')];
      const full = tiles.filter(t => { const r = t.getBoundingClientRect(); return r.top >= 0 && r.bottom <= bottom + 0.5; });
      const cols = getComputedStyle(document.getElementById('live-grid')).gridTemplateColumns.split(' ').filter(Boolean).length;
      const t = tiles[0];
      // Rows of tiles whose photo loaded are taller (the photo's box) than
      // rows drawn without one (2026-11-20: today's nearest cars carry photos).
      const photo = tiles.slice(0, 2 * cols).some(x => x.querySelector('.card-photo.ph-filled img'));
      const row1 = tiles.slice(0, cols), row2 = tiles.slice(cols, 2 * cols);
      const row1Full = row1.length === cols && row1.every(x => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= bottom + 0.5; });
      const row2Begun = row2.length > 0 && row2[0].getBoundingClientRect().top < bottom;
      return { full: full.length, cols, bottom, photo, row1Full, row2Begun, hooks: tiles.every(x => x.classList.contains('car-card') && x.dataset.vkey),
        text: t.innerText.replace(/\s+/g, ' '), ell: tiles.slice(0, 8).some(x => [...x.querySelectorAll('*')].some(e => getComputedStyle(e).textOverflow === 'ellipsis' || (getComputedStyle(e).webkitLineClamp || 'none') !== 'none')),
        hscroll: document.documentElement.scrollWidth > innerWidth };
    });
    // The first-screen rule, stated per case (2026-11-20, hub): rows of tiles
    // without photos: at least four whole tiles; rows with photos: the first
    // row whole and the second begun above the tab bar. Which case today's
    // nearest cars are depends on the day's data; the fixed list below runs
    // the no-photo case every time.
    if (m.photo) ok(m.row1Full && m.row2Begun, `${w}x${h}, photo rows (today's data): first row whole, second begun above the tab bar (${m.full} whole)`, m);
    else ok(m.full >= 4, `${w}x${h}, no-photo rows (today's data): at least four tiles fully on the first screen above the tab bar (${m.full})`, m);
    // A fixed list (twelve 2005 Honda Civics set out today at the nearest yard,
    // no photo, no part matches, so every tile has the same lines): the real
    // header, notes, search, chips above it. Always at least four whole tiles.
    const fx = await page.evaluate(() => {
      const base = liveInventory.filter(v => (vehicleDistanceMi(v) ?? 1e9) < 10)[0];
      const d = new Date(), ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      window.__realInv = liveInventory;
      liveInventory = Array.from({ length: 12 }, (_, i) => ({ ...base, id: 900000 + i, vin: 'FIXTURE' + String(i).padStart(10, '0'), year: 2005, make: 'Honda', model: 'Civic', row: '12', dateAdded: ds, topParts: [], hasMatch: false, vpicTrim: '', vpicSeries: '' }));
      renderLive();
      window.scrollTo(0, 0);
      return new Promise((res) => setTimeout(() => {
        const tb = document.querySelector('.tabs').getBoundingClientRect();
        const bottom = tb.top > innerHeight / 2 ? tb.top : innerHeight;
        const tiles = [...document.querySelectorAll('#live-grid > .car-tile')];
        const full = tiles.filter(t => { const r = t.getBoundingClientRect(); return r.top >= 0 && r.bottom <= bottom + 0.5; }).length;
        const photos = tiles.filter(x => x.querySelector('.card-photo.ph-filled img')).length;
        liveInventory = window.__realInv; renderLive();
        res({ full, photos, n: tiles.length, bottom });
      }, 400));
    });
    ok(fx.n === 12 && fx.photos === 0 && fx.full >= 4, `${w}x${h}, fixed no-photo list: at least four tiles fully on the first screen above the tab bar (${fx.full})`, fx);
    ok(m.cols === 2, `${w}x${h}: two columns`, m.cols);
    ok(m.hooks, `${w}x${h}: every tile keeps class car-card and data-vkey`);
    ok(/\d{4} \S+/.test(m.text) && / mi\b/.test(m.text) && /Row|No row yet/.test(m.text) && /Set out|Set-out date unknown/.test(m.text), `${w}x${h}: a tile has the name, yard + distance, row and set-out date`, m.text);
    ok(!m.ell && !m.hscroll, `${w}x${h}: no ellipsis or line clamp on tiles, no sideways page scroll`);
    ok(!errors.length, `${w}x${h}: no page errors`, errors);
    await ctx.close();
  }
  {
    const { page, ctx } = await open({ w: 1280, h: 900 });
    const cols = await page.evaluate(() => getComputedStyle(document.getElementById('live-grid')).gridTemplateColumns.split(' ').filter(Boolean).length);
    ok(cols === 5, `1280: five columns (${cols})`);
    await ctx.close();
  }

  /* ---------- 1b. the order of the list ---------- */
  console.log('1b. Newest arrivals: the two newest days are one group, nearest yard first; older days strictly by day');
  {
    const { page, ctx } = await open({ w: 390, h: 844 });
    const o = await page.evaluate(() => {
      const list = getFilteredLive();
      const held = (v) => (arrivalHeld(v) ? 1 : 0);
      const now = new Date(), today = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
      const ph = (v) => listPhotoFlag(v);
      const day = (v) => { const ts = yardDateMs(v.dateAdded); if (!ts) return 0; const d = new Date(ts); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
      const dist = (v) => { const d = vehicleDistanceMi(v); return d == null ? 1e9 : d; };
      // The newest day in this list (owner, 2026-11-19): it and the day before
      // are one group, nearest yard first; held cars are not arrivals.
      let top = 0;
      for (const v of list) { if (!held(v)) { const d = day(v); if (d > top && d <= today) top = d; } }
      // A car dated after today (listed before it is out, 2026-12-14) sorts
      // with the group, after its yard's cars already out.
      const ahead = (v) => day(v) > today;
      const grp = (v) => !held(v) && top > 0 && (day(v) === top || day(v) === top - 1 || ahead(v));
      const key = (v) => (grp(v) ? top : day(v));
      let heldLast = true, dateOk = true, nearOk = true, yardDayOk = true, yardPhotoOk = true, photoOk = true, distOk = true, aheadOk = true, buried = 0, groupN = 0, mixed = 0, aheadN = 0;
      const groupDays = new Set();
      for (const v of list) if (grp(v)) { groupN++; groupDays.add(day(v)); }
      for (const v of list) if (!held(v) && ahead(v)) aheadN++;
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1], b = list[i];
        if (held(a) > held(b)) heldLast = false;
        if (held(a) !== held(b)) continue;
        if (key(a) < key(b)) dateOk = false;
        if (key(a) !== key(b)) continue;
        if (grp(a) && grp(b)) {
          if (dist(a) > dist(b) + 1e-9) nearOk = false;
          else if (Math.abs(dist(a) - dist(b)) <= 1e-9) {
            // the same yard: the cars already out before the ones dated after today
            if (ahead(a) !== ahead(b)) { if (ahead(a)) aheadOk = false; }
            // the same yard: a newer car is never below an older one, photo or not
            else if (day(a) < day(b)) { yardDayOk = false; if (ph(a) && !ph(b)) buried++; }
            else if (day(a) === day(b) && ph(a) < ph(b)) yardPhotoOk = false;
          } else if (day(a) < day(b)) mixed++;   // a nearer car of the day before leads a farther car of the newest day
          continue;
        }
        if (ph(a) < ph(b)) photoOk = false;
        if (ph(a) === ph(b) && dist(a) > dist(b) + 1e-9) distOk = false;
      }
      // Older days that hold both kinds, so the photo rule is really exercised there.
      const byDay = new Map();
      for (const v of list) { if (grp(v) || held(v) || !day(v)) continue; const s = byDay.get(day(v)) || [0, 0]; s[ph(v)]++; byDay.set(day(v), s); }
      const mixedDays = [...byDay.values()].filter((s) => s[0] && s[1]).length;
      const keys = [...document.querySelectorAll('#live-grid > .car-tile')].slice(0, 20).map((t) => t.dataset.vkey);
      // The flag agrees with what a tile draws.
      const flagTrue = list.slice(0, 60).every((v) => { const ex = extrasFor(v); const info = ex && ex[0] ? photoInfo(ex[0]) : null; return ph(v) === (info && info.inList ? 1 : 0); });
      const fh = list.findIndex((v) => held(v)), arrivals = fh < 0 ? list : list.slice(0, fh);
      const unknownLast = (() => { const k = arrivals.findIndex((v) => !day(v)); return k < 0 || arrivals.slice(k).every((v) => !day(v)); })();
      // A car dated after today never leads the list while a car already out
      // is at the same or a nearer yard.
      const firstOut = list.findIndex((v) => !held(v) && !ahead(v) && day(v));
      const aheadLead = list.length > 0 && ahead(list[0]) && firstOut > 0 && dist(list[firstOut]) <= dist(list[0]) + 1e-9;
      return { n: list.length, top, today, groupN, groupDays: groupDays.size, mixed, heldLast, nearOk, yardDayOk, yardPhotoOk, aheadOk, aheadN, aheadLead,
        dateOk, buried, photoOk, distOk, mixedDays, flagTrue, unknownLast, boost: typeof PHOTO_DAY_BOOST,
        same: keys.length > 0 && keys.every((k, i) => vehicleKey(list[i]) === k), sort: document.getElementById('live-sort').value };
    });
    ok(o.sort === 'date-desc' && o.top > 0 && o.groupN > 0 && o.dateOk && o.heldLast && o.boost === 'undefined', 'the two newest days lead as one group, every older day follows strictly newest first, held cars last', o);
    ok(o.nearOk, 'inside the two-day group: the nearest yard first', o);
    ok(o.yardDayOk && o.buried === 0 && o.yardPhotoOk, 'inside the group, at one yard: the newer day first (never below an older car for lacking a photo), then the car whose photo shows', o);
    ok(o.aheadOk && !o.aheadLead, `cars dated after today (${o.aheadN} in this list) sort in the group by their yard's distance, after that yard's cars already out, and never lead the list over a nearer car already out`, o);
    console.log(`   (group: ${o.groupN} cars over ${o.groupDays} day(s); ${o.mixed} places where a nearer car of the day before leads a farther car of the newest day)`);
    ok(o.mixedDays > 0 && o.photoOk && o.flagTrue, 'older days, within a day: cars whose photo shows in the list come before the ones without', o);
    ok(o.distOk, 'older days, within a day and the same photo state: the nearest first', o);
    ok(o.unknownLast, 'cars with no set-out date stay last', o);
    ok(o.same, 'the tiles on screen are the top of that list', o);
    // The words for a car dated after today (LKQ lists the next day's cars
    // the evening before): "Coming <day>", no New badge; today's car as before.
    const w = await page.evaluate(() => {
      const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const t = new Date(), tm = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 12);
      const short = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const base = getFilteredLive().find((v) => !arrivalHeld(v) && !yardListStale(v.location));
      const tile = (dateAdded) => carTileHtml({ ...base, dateAdded, _day: undefined, _ts: undefined }, null);
      const tomorrowTile = tile(ymd(tm)), todayTile = tile(ymd(t));
      return {
        aheadTomorrow: setOutAhead(ymd(tm)), aheadToday: setOutAhead(ymd(t)), aheadUnknown: setOutAhead(''),
        wordsTomorrow: setOutWords(ymd(tm)), wordsToday: setOutWords(ymd(t)), wantTomorrow: 'Coming ' + short(tm), wantToday: 'Set out ' + short(t),
        tomorrowComing: tomorrowTile.includes('Coming ' + short(tm)), tomorrowNoNew: !tomorrowTile.includes('badge-new'),
        todaySetOut: todayTile.includes('Set out ' + short(t)), todayNew: todayTile.includes('badge-new'),
        // a fixed evening: 9 pm on Dec 14, a car dated Dec 15
        fixed: setOutAhead('2026-12-15', new Date(2026, 11, 14, 21)) && !setOutAhead('2026-12-14', new Date(2026, 11, 14, 21))
          && setOutWords('2026-12-15', new Date(2026, 11, 14, 21)) === 'Coming Dec 15',
        // a day about a year back or more carries its year (2026-12-22)
        years: ['2018-11-06', '2025-12-14', '2026-02-10'].map((d) => setOutWords(d, new Date(2026, 11, 22, 12))),
        newYear: setOutWords('2025-12-28', new Date(2026, 0, 3, 12)),
        partsDay: pfDateLabel('2018-11-06'),
        // the Parts tab's car says it when it is listed far past the usual stay
        partsOld: pfDonorCardHtml({ v: { ...base, dateAdded: '2018-11-06' }, d: 5 }, 'pf-likely', '', ''),
        partsNew: pfDonorCardHtml({ v: { ...base, dateAdded: ymd(t) }, d: 5 }, 'pf-likely', '', ''),
      };
    });
    ok(JSON.stringify(w.years) === '["Set out Nov 6, 2018","Set out Dec 14, 2025","Set out Feb 10"]' && w.newYear === 'Set out Dec 28' && w.partsDay === 'Nov 6, 2018',
      'a set-out day about a year back or more carries its year; a recent one does not, in January either', { years: w.years, newYear: w.newYear, partsDay: w.partsDay });
    ok(/set out <span class="pf-day">Nov 6, 2018<\/span> <span class="badge badge-long" title="Listed [\d,]+ days, longer than usual here\. [^"]*call before going for this one\.">Listed [\d,]+ days<\/span>/.test(w.partsOld) && !/badge-long/.test(w.partsNew),
      'Parts tab: a car listed far past the usual stay says so; a new one does not', { old: w.partsOld.slice(0, 900) });
    ok(w.aheadTomorrow && !w.aheadToday && !w.aheadUnknown && w.fixed, 'setOutAhead: a car dated after the viewer\'s today, never today\'s or an unknown day', w);
    ok(w.wordsTomorrow === w.wantTomorrow && w.wordsToday === w.wantToday, 'setOutWords: "Coming <day>" after today, "Set out <day>" otherwise', w);
    ok(w.tomorrowComing && w.tomorrowNoNew && w.todaySetOut && w.todayNew, 'a tile dated tomorrow says "Coming <day>" with no New badge; today\'s says "Set out <day>" with it', w);
    // The order with cars dated after today, whatever today's data holds:
    // three copies of the nearest yard's cars, dated tomorrow, planted in the
    // list. They sort after that yard's cars of the two newest days, before
    // any farther yard's, and never first.
    const p = await page.evaluate(() => {
      const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const t = new Date(), tm = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 12);
      const now = new Date(), today = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
      const day = (v) => { const ts = yardDateMs(v.dateAdded); if (!ts) return 0; const d = new Date(ts); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };
      const dist = (v) => { const d = vehicleDistanceMi(v); return d == null ? 1e9 : d; };
      const before = getFilteredLive();
      const first = before.find((v) => !arrivalHeld(v));
      if (!first) return { skipped: true };
      let top = 0;
      for (const v of before) { if (!arrivalHeld(v)) { const d = day(v); if (d > top && d <= today) top = d; } }
      const plant = before.filter((v) => !arrivalHeld(v) && v.location === first.location).slice(0, 3)
        .map((v, i) => ({ ...v, id: `test-ahead-${i}`, vin: '', dateAdded: ymd(tm), _day: undefined, _ts: undefined }));   // _ts/_day: the sort's cached day
      liveInventory.push(...plant);
      try {
        const list = getFilteredLive();
        const planted = (v) => String(v.id).startsWith('test-ahead-');
        const at = list.map((v, i) => (planted(v) ? i : -1)).filter((i) => i >= 0);
        const inGroup = (v) => !arrivalHeld(v) && !planted(v) && (day(v) === top || day(v) === top - 1);
        const sameYardGroup = list.map((v, i) => (inGroup(v) && v.location === first.location ? i : -1)).filter((i) => i >= 0);
        const fartherGroup = list.map((v, i) => (inGroup(v) && dist(v) > dist(first) + 1e-9 ? i : -1)).filter((i) => i >= 0);
        return {
          planted: at.length, first: at[0], notFirst: at.length === 3 && at[0] > 0,
          afterYard: sameYardGroup.every((i) => i < at[0]),
          beforeFarther: fartherGroup.every((i) => i > at[at.length - 1]),
          tileComing: carTileHtml(list[at[0]], null).includes('Coming '),
          late: sameYardGroup.filter((i) => i > at[0]).slice(0, 4).map((i) => ({ i, d: list[i].dateAdded, day: day(list[i]), dist: dist(list[i]), ph: listPhotoFlag(list[i]) })),
          plantedAt: at.map((i) => ({ i, d: list[i].dateAdded, day: day(list[i]), dist: dist(list[i]) })), top, today,
        };
      } finally {
        liveInventory.splice(liveInventory.length - plant.length, plant.length);
      }
    });
    ok(!p.skipped && p.planted === 3 && p.notFirst && p.afterYard && p.beforeFarther && p.tileComing,
      'planted cars dated tomorrow at the nearest yard: after that yard\'s cars of the two newest days, before any farther yard\'s, never first, tile says "Coming"', p);
    await ctx.close();
    // A returning visitor. Where the cars set out since the last visit all
    // lead, the divider marks where they end. Where they are mixed with the
    // day before's (the last visit fell inside the two-day group), there is
    // no divider; the count line above the list shows either way.
    for (const back of [3, 1]) {
      const R = await open({ w: 390, h: 844, storage: { ys_last_visit_day: daysAgo(back) } });
      const r = await R.page.evaluate(() => {
        const list = getFilteredLive();
        const n = list.filter((v) => setOutSince(v, FEED_SINCE_DAY)).length;
        const lead = list.slice(0, n).every((v) => setOutSince(v, FEED_SINCE_DAY));
        const info = feedSinceInfo(list);
        return { since: FEED_SINCE_DAY, n, total: list.length, lead, dividerAt: info.dividerAt, line: !!info.html };
      });
      const want = r.n > 0 && r.n < r.total && r.lead ? r.n : -1;
      ok(r.since && r.dividerAt === want && (r.n === 0 || r.line),
        `returning visitor, last visit ${back} day(s) ago: ${want < 0 ? 'the new cars do not all lead, so no divider' : 'the new cars lead and the divider marks where they end'}; the count line shows`, r);
      await R.ctx.close();
    }
  }

  /* ---------- 2-6, 8, 11 on one phone page ---------- */
  const P = await open({ w: 390, h: 844, storage: { [WL]: JSON.stringify([{ make: 'Honda', model: 'Civic', yrMin: null, yrMax: null, matchOnly: true, radiusMi: 100, lat: 37.35, lng: -121.89, driveFilter: '', trimFilter: 'Si', addedAt: '2026-10-02T10:00:00.000Z~abc123' }]) } });
  const page = P.page;
  const OLD_WL = await page.evaluate((k) => localStorage.getItem(k), WL);

  console.log('2. The car screen from a tile');
  {
    // A car with parts, a published lifespan and a sibling of the same model in range.
    const key = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('#live-grid > .car-tile')].map(t => liveInventory.find(v => vehicleKey(v) === t.dataset.vkey));
      const good = tiles.find(v => v && v.hasMatch && v.topParts && v.topParts.length && vehicleKey(v) !== lastSampleKey && carLotClock(v).avg && moreLikeThisCars(v).length);
      return good ? vehicleKey(good) : null;
    });
    ok(!!key, 'found a tile with parts, a typical stay and more of its model');
    await page.evaluate((k) => { const t = document.querySelector(`#live-grid > .car-tile[data-vkey="${CSS.escape(k)}"]`); window.scrollTo(0, window.scrollY + t.getBoundingClientRect().top - 200); }, key);
    const y0 = await page.evaluate(() => Math.round(window.scrollY));
    await page.click(`#live-grid > .car-tile[data-vkey="${key}"] .tile-open`);
    await page.waitForSelector('#car-detail.open', { timeout: 5000 });
    const d = await page.evaluate(() => {
      const b = document.getElementById('car-detail-body'), a = document.getElementById('car-detail-actions');
      const more = b.querySelector('.cd-more');
      const v = liveInventory.find(x => vehicleKey(x) === carDetailKey);
      return {
        row: !!b.querySelector('.locator .row-plate-lg'), yard: b.querySelector('.locator h3').textContent.includes(v.location),
        dist: /\d\smi from 95112/.test(b.querySelector('.locator').textContent),
        hours: (b.querySelector('.cd-hours') || {}).href || '', hoursText: (b.querySelector('.cd-hours') || {}).textContent || '',
        setOut: /Set out|Set-out date unknown/.test(b.querySelector('.eyebrow').textContent),
        stay: !!b.querySelector('.cd-stay .stay-meter') && /typical/.test(b.querySelector('.cd-stay').textContent),
        spec: !!extrasFor(v) ? !!b.querySelector('.cd-spec') : true,
        // One Pro box for the prices, under the parts; the second one that sat above the list is gone (2026-11-16).
        priceBoxes: [...b.querySelectorAll('.pro-box')].filter(x => /part-value|card-value/.test(x.getAttribute('onclick') || '')).map(x => (/part-value/.test(x.getAttribute('onclick')) ? 'part-value' : 'card-value') + (x.closest('.worth') ? '@parts' : '@top')),
        fitsDup: [...b.querySelectorAll('.fits-badge')].some(x => /fits (\d{4})\D+\1$/.test(x.textContent.trim())),
        partsLine: /parts? to check/.test((b.querySelector('.cd-parts-summary') || {}).textContent || ''),
        pull: /Add to pull sheet|On pull sheet/.test(a.querySelector('.pull-btn').textContent), share: !!a.querySelector('.share-btn'), watch: !!a.querySelector('.watch-btn'),
        moreHead: more ? more.querySelector('h3').textContent : '', moreTiles: more ? [...more.querySelectorAll('.car-tile')].map(t => { const x = liveInventory.find(y => vehicleKey(y) === t.dataset.vkey); return x && x.make === v.make && canonicalModel(x.make, x.model) === canonicalModel(v.make, v.model) && vehicleKey(x) !== vehicleKey(v); }) : [],
        name: `${v.make} ${canonicalModel(v.make, v.model)}`,
      };
    });
    ok(d.row && d.yard && d.dist, 'car screen: row, yard and distance', d);
    ok(/\/maps\/search\/\?api=1&query=/.test(d.hours) && /Hours and directions/.test(d.hoursText), 'car screen: the hours-and-directions link', d.hours);
    ok(d.setOut && d.stay && d.spec, 'car screen: set-out date, typical stay with its bar, colour/engine line', d);
    ok(d.priceBoxes.length === 1 && d.priceBoxes[0] === 'part-value@parts', 'car screen (free): one Pro box for the prices, under the parts (gate part-value)', d.priceBoxes);
    ok(!d.fitsDup, 'car screen: a one-year "fits" reads as that year, not "2013\u20132013"');
    ok(d.partsLine, 'car screen: the "parts to check" line');
    ok(d.pull && d.share && d.watch, 'car screen: add to pull sheet, share, watch this model');
    ok(d.moreHead === `More ${d.name} near you` && d.moreTiles.length >= 1 && d.moreTiles.length <= 6 && d.moreTiles.every(Boolean), `car screen: "More ${d.name} near you" with up to six of the same model`, d);
    // A "more" tile opens that car in place.
    const k2 = await page.evaluate(() => document.querySelector('#car-detail .cd-more .car-tile').dataset.vkey);
    await page.click('#car-detail .cd-more .car-tile .tile-open');
    await page.waitForTimeout(300);
    ok(await page.evaluate((k) => carDetailKey === k && document.querySelector('#car-detail.open') !== null, k2), 'a "More" tile opens that car on the car screen');
    // The car screen's photo opens the viewer (when the car has one).
    const ph = await page.evaluate(() => {
      const v = liveInventory.find(x => { const ex = extrasFor(x); const i = ex && ex[extraIdx.photo] ? photoInfo(ex[extraIdx.photo]) : null; return i && !i.heavy && i.inList && moreLikeThisCars(x).length !== undefined; });
      return v ? vehicleKey(v) : null;
    });
    if (ph) {
      await page.evaluate((k) => openCarDetail(k), ph);
      await page.waitForTimeout(400);
      await page.click('#car-detail .cd-photo');
      await page.waitForTimeout(300);
      ok(await page.evaluate(() => !!document.querySelector('#photo-viewer.open')), 'the car screen\'s photo still opens the photo viewer');
      await page.evaluate(() => closePhotoViewer());
      await page.waitForTimeout(300);
    } else ok(true, '(no car with a list photo in the data: viewer check skipped)');
    await page.evaluate(() => closeCarDetail());
    await page.waitForTimeout(400);
    const y1 = await page.evaluate(() => Math.round(window.scrollY));
    ok(Math.abs(y1 - y0) <= 2, `closing the car screen returns to the same place in the list (${y0} -> ${y1})`);
    // A tile's photo opens the car screen, not the viewer.
    const tp = await page.evaluate(() => { const t = [...document.querySelectorAll('#live-grid > .car-tile')].find(x => x.querySelector('.photo-box[data-photo-vkey]')); if (!t) return null; t.scrollIntoView({ block: 'center' }); return t.dataset.vkey; });
    if (tp) {
      await page.click(`#live-grid > .car-tile[data-vkey="${tp}"] .photo-box`);
      await page.waitForTimeout(300);
      ok(await page.evaluate((k) => carDetailKey === k && !document.querySelector('#photo-viewer.open'), tp), 'a tile\'s photo opens the car screen (the viewer is on the car screen)');
      await page.evaluate(() => closeCarDetail());
      await page.waitForTimeout(300);
    } else ok(true, '(no tile with a photo on screen: tile-photo check skipped)');
    // One free car a week (2026-12-22): the visitor's own choice, one at a time.
    const PRICES = '#car-detail .part-price, #car-detail .cd-allvalue, #car-detail .worth-total, #car-detail .part-cost, #car-detail .part-save, #car-detail .range-text';
    const free = await page.evaluate(() => {
      const priced = [...document.querySelectorAll('#live-grid > .car-tile')].map(t => liveInventory.find(v => vehicleKey(v) === t.dataset.vkey))
        .filter(v => v && v.hasMatch && (v.topParts || []).some(p => p.high > 0)).map(vehicleKey);
      const badged = [...document.querySelectorAll('#live-grid > .car-tile .badge-sample')];
      return { priced, badge: _feed.sampleKey, n: badged.length, text: badged.map(b => b.textContent).join('|'), open: lastSampleKey };
    });
    ok(free.open === null && free.n === 1 && free.text === 'Free Pro look' && free.priced.length > 2, 'nothing is open for free until chosen; the best car in view carries the badge', JSON.stringify(free));
    const pickKey = free.priced.find(k => k !== free.badge), other = free.priced.find(k => k !== free.badge && k !== pickKey);
    const screen = async (k) => {
      await page.evaluate((k) => openCarDetail(k), k);
      await page.waitForTimeout(300);
      return page.evaluate((sel) => ({ prices: document.querySelectorAll(sel).length, btn: !!document.querySelector('#car-detail .free-car-btn'),
        lock: !!document.querySelector('#car-detail .parts-lock'), label: (document.querySelector('#car-detail .sample-pitch') || {}).textContent || '',
        note: (document.querySelector('#car-detail .free-car-note') || {}).textContent || '' }), PRICES);
    };
    let sc = await screen(pickKey);
    ok(sc.prices === 0 && sc.btn && sc.lock && /One car a week/.test(sc.note), 'any car: locked, with the Pro box and the free choice under it', JSON.stringify(sc));
    await page.click('#car-detail .free-car-btn');
    await page.waitForTimeout(400);
    sc = await screen(pickKey);
    ok(sc.prices > 0 && !sc.btn && !sc.lock && /Your free car this week/.test(sc.label), 'the chosen car opens in full and says it is the free one', JSON.stringify(sc));
    ok(await page.evaluate(() => { const l = document.querySelector('#car-detail .sample-pitch'), w = document.querySelector('#car-detail .worth-list'); return !!(l && w && (l.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING)); }), 'the label is above the prices');
    sc = await screen(other);
    ok(sc.prices === 0 && !sc.btn && sc.lock && /Your free car this week is the .*You can pick another on [A-Z][a-z]{2} \d/.test(sc.note), 'every other car stays locked, and says which car is the free one and when the next is', JSON.stringify(sc));
    ok(await page.evaluate((k) => { const b = [...document.querySelectorAll('#live-grid > .car-tile .badge-sample')]; return b.length === 1 && b[0].textContent === 'Your free car' && b[0].closest('.car-tile').dataset.vkey === k; }, pickKey), 'the list badges the chosen car only');
    // Sorting and filtering cannot move the free look to another car.
    const views = await page.evaluate(() => { const s = document.getElementById('live-sort'), was = s.value, keys = [];
      for (const o of [...s.options].filter(o => !PRO_SORTS.has(o.value))) { s.value = o.value; renderLive(); keys.push(lastSampleKey); }
      s.value = was; renderLive(); return [...new Set(keys)]; });
    ok(views.length === 1 && views[0] === pickKey, 'other sorts and views open no further car', JSON.stringify(views));
    // Six days later still that car; after seven, a new choice.
    const later = await page.evaluate(() => { const raw = localStorage.getItem('jh_free_car'), at = JSON.parse(raw).at, D = 86400000;
      return [6.9, 7.1].map(d => !!freeCarFrom(raw, at + d * D)).concat(!!freeCarFrom('junk', at), !!freeCarFrom(null, at)); });
    ok(JSON.stringify(later) === '[true,false,false,false]', 'the choice holds 7 days, then resets; junk in storage is no choice', JSON.stringify(later));
    ok(await page.evaluate(() => { localStorage.setItem('jh_pro', '1'); renderCarDetail(); const n = document.querySelectorAll('#car-detail .sample-pitch, #car-detail .free-car-btn, #car-detail .free-car-note').length;
      localStorage.removeItem('jh_pro'); renderCarDetail(); return n; }) === 0, 'a Pro member sees none of it');
    await page.evaluate(() => { closeCarDetail(); localStorage.removeItem('jh_free_car'); _freeCarMem = null; renderLive(); });
    await page.waitForTimeout(300);
  }

  console.log('3. Bookmark and share on every tile');
  {
    const c = await page.evaluate(() => [...document.querySelectorAll('#live-grid > .car-tile')].map(t => {
      const m = t.querySelector('.tile-media').getBoundingClientRect(), s = t.querySelector('.tile-share').getBoundingClientRect(), b = t.querySelector('.tile-save').getBoundingClientRect();
      // A photo-less tile's paint band is itself one tap tall: the buttons fill
      // its height. A photo keeps them in its top half.
      const band = !!t.querySelector('.tile-media > .photo-band');
      return s.width >= 43.5 && s.height >= 43.5 && b.width >= 43.5 && b.height >= 43.5 && s.left - m.left <= 1 && m.right - b.right <= 1 && s.top - m.top <= 1 && b.top - m.top <= 1 && s.right <= b.left
        && (band ? s.bottom <= m.bottom + 1 && b.bottom <= m.bottom + 1 : s.bottom <= m.top + m.height / 2 + 1);
    }));
    ok(c.length && c.every(Boolean), 'every tile: share and bookmark, 44 px, each in a top corner of the picture (filling a paint band)');
    await page.evaluate(() => window.scrollTo(0, 0));
    const k = await page.evaluate(() => document.querySelector('#live-grid > .car-tile .tile-save').dataset.vkey);
    await page.tap('#live-grid > .car-tile .tile-save');
    await page.waitForTimeout(200);
    ok(await page.evaluate((k) => !!JSON.parse(localStorage.getItem('jh_saved') || '{}')[k] && !document.querySelector('#car-detail.open'), k), 'the bookmark adds to the pull sheet and opens nothing');
    await page.tap('#live-grid > .car-tile .tile-save');
    await page.waitForTimeout(200);
    ok(await page.evaluate((k) => !JSON.parse(localStorage.getItem('jh_saved') || '{}')[k], k), '…and a second tap takes it off');
    await page.evaluate(() => { navigator.share = async (d) => { window.__shared.push(d); }; });
    await page.tap('#live-grid > .car-tile .tile-share');
    await page.waitForTimeout(300);
    const sh = await page.evaluate(() => window.__shared.slice());
    ok(sh.length === 1 && sh[0].url === 'https://yardscout.io/car/' + encodeURIComponent(k), 'the tile\'s share sends the car\'s link (shareVehicle)', sh);
  }

  console.log('4. Summary line');
  {
    const s = await page.evaluate(() => ({ html: document.getElementById('live-stats-bar').innerHTML, text: document.getElementById('live-stats-bar').innerText.replace(/\s+/g, ' '), tiles: document.querySelectorAll('#live-stats-bar .stat-card').length, n: getFilteredLive().length }));
    ok(s.tiles === 0 && new RegExp(`${s.n.toLocaleString('en-US')} cars near you · [\\d,]+ new this week · updated `).test(s.text), 'one line: cars near you · new this week · updated', s.text);
    // A narrow phone shows "17,906 near you", so the line keeps to one line;
    // a screen reader still hears "cars".
    const w = await page.evaluate(() => { const e = document.querySelector('#live-stats-bar .fs-w'), b = document.querySelector('.feed-sum'); return { word: e.getBoundingClientRect().width, high: b.offsetHeight, line: parseFloat(getComputedStyle(b).lineHeight), view: innerWidth }; });
    ok(w.view <= 400 ? w.word <= 1 && w.high < 1.5 * w.line : w.word > 5, 'on a narrow phone the word "cars" gives way and the line stays one line', w);
  }

  console.log('5. Chips');
  {
    await page.evaluate(() => { window.__tracked.length = 0; window.scrollTo(0, 0); });
    const before = await page.evaluate(() => ({ chips: [...document.querySelectorAll('#feed-chips .fchip')].map(c => c.textContent.trim()), all: document.querySelector('#feed-chips [data-chip="all"]').getAttribute('aria-pressed'),
      sw: document.getElementById('feed-chips').scrollWidth, cw: document.getElementById('feed-chips').clientWidth, page: document.documentElement.scrollWidth <= innerWidth }));
    ok(before.chips[0] === 'All' && before.chips[1] === 'New' && before.chips[2] === 'This week' && before.all === 'true', 'chips: All (on), New, This week first', before.chips);
    ok(before.sw > before.cw && before.page, 'the chip row scrolls sideways; the page does not');
    const topMakes = await page.evaluate(() => {
      const c = new Map(); for (const v of _scopedVehicles) if (v.make && !JUNK_MAKES.has(v.make.toLowerCase())) c.set(v.make, (c.get(v.make) || 0) + 1);
      return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10).map(e => e[0]);
    });
    ok(JSON.stringify(before.chips.slice(3)) === JSON.stringify(topMakes), 'then the makes with the most cars in range, most first', before.chips.slice(3));
    // A make chip = Filters Make + search box; its models appear.
    await page.click('#feed-chips .fchip[data-chip="make"][data-make="Nissan"]');
    await page.waitForTimeout(300);
    const mk = await page.evaluate(() => ({ make: document.getElementById('live-filter-make').value, box: document.getElementById('car-search-input').value, badge: document.getElementById('live-filter-count').textContent,
      chips: [...document.querySelectorAll('#feed-chips .fchip[data-chip="model"]')].map(c => c.dataset.model), on: document.querySelector('#feed-chips .fchip-make').getAttribute('aria-pressed'),
      notNissan: getFilteredLive().filter(v => v.make !== 'Nissan').length }));
    ok(mk.make === 'Nissan' && mk.box === 'Nissan' && mk.badge === '1' && mk.notNissan === 0, 'a make chip sets Filters -> Make and the search box', mk);
    ok(mk.on === 'true' && mk.chips.includes('Xterra') && mk.chips.length > 3, 'the chosen make shows its models as chips', mk.chips.slice(0, 8));
    await page.click('#feed-chips .fchip[data-chip="model"][data-model="Xterra"]');
    await page.waitForTimeout(300);
    const md = await page.evaluate(() => ({ models: [...selectedModels], box: document.getElementById('car-search-input').value, btn: document.getElementById('live-filter-model-btn').textContent,
      on: document.querySelector('#feed-chips .fchip[data-model="Xterra"]').getAttribute('aria-pressed'), other: getFilteredLive().filter(v => canonicalModel(v.make, v.model) !== 'Xterra').length }));
    ok(md.models.join() === 'Xterra' && md.box === 'Nissan Xterra' && md.btn === 'Xterra' && md.on === 'true' && md.other === 0, 'a model chip = Filters -> Model and the box shows "Nissan Xterra"', md);
    ok(JSON.stringify((await tracked(page)).filter(e => e.startsWith('narrow/'))) === JSON.stringify(['narrow/chip']), 'chips count narrow/chip once a day (make then model = one count)', await tracked(page));
    // Filters -> chips: a make chosen in Filters shows pressed in the chip row.
    await page.click('#live-filter-toggle');
    await page.selectOption('#live-filter-make', 'Toyota');
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => { const m = document.querySelector('#feed-chips .fchip-make'); return m && m.dataset.make === 'Toyota' && !document.querySelector('#feed-chips .fchip[data-model="Xterra"]'); }), 'Filters -> Make shows in the chips (both ways)');
    await page.click('#live-filter-toggle');
    // Search box -> chips.
    await page.click('#car-search-input');
    await page.fill('#car-search-input', '');
    await page.type('#car-search-input', 'civic', { delay: 15 });
    await page.waitForTimeout(200);
    await page.click('#car-search-suggest .compare-suggest-item >> nth=0');
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.querySelector('#feed-chips .fchip-make').dataset.make === 'Honda' && document.querySelector('#feed-chips .fchip[data-model="Civic"]').getAttribute('aria-pressed') === 'true'), 'a search-box pick shows in the chips');
    // The make chip again: back to every make.
    await page.click('#feed-chips .fchip-make');
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => !document.getElementById('live-filter-make').value && !selectedModels.size && document.querySelector('#feed-chips [data-chip="all"]').getAttribute('aria-pressed') === 'true'), 'tapping the chosen make clears it (All is on again)');
    // New = set out today or yesterday; This week = liveWeekOnly; All resets.
    // How many cars in range the data says were set out since yesterday,
    // before the chip: 0 when the nearby yards' lists are stale (hub
    // 2026-12-14: Pick-n-Pull's feed froze 12-10, so nothing near 95112 was
    // newer than 12-09 and "New" was rightly empty). Then New must be empty.
    const fresh = await page.evaluate(() => { const y = new Date(); y.setHours(0, 0, 0, 0); y.setDate(y.getDate() - 1); return getFilteredLive().filter(v => parseYardDate(v.dateAdded) >= y).length; });
    await page.click('#feed-chips [data-chip="new"]');
    await page.waitForTimeout(300);
    const nw = await page.evaluate(() => { const l = getFilteredLive(); const y = new Date(); y.setHours(0, 0, 0, 0); y.setDate(y.getDate() - 1); return { n: l.length, bad: l.filter(v => !(parseYardDate(v.dateAdded) >= y)).length, on: liveNewOnly }; });
    if (!fresh) console.log('  note: no car in range set out today or yesterday in this data; New is checked to be empty');
    ok(nw.on && (fresh ? nw.n > 0 : nw.n === 0) && nw.bad === 0, 'New: only cars set out today or yesterday', { ...nw, fresh });
    await page.click('#feed-chips [data-chip="week"]');
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => liveWeekOnly && !liveNewOnly && getFilteredLive().every(v => isNew(v.dateAdded))), 'This week: the existing liveWeekOnly mode (and New off)');
    await page.click('#feed-chips [data-chip="all"]');
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => !liveWeekOnly && !liveNewOnly && !document.getElementById('live-filter-make').value), 'All clears New / This week / make');
    ok((await tracked(page)).filter(e => e === 'narrow/chip').length === 1, 'All, New, This week and clearing a chip count nothing more', await tracked(page));
  }

  console.log('6. Endless scroll');
  {
    await page.evaluate(() => window.scrollTo(0, 0));
    const n0 = await tileCount(page);
    const total = await page.evaluate(() => getFilteredLive().length);
    ok(n0 === Math.min(40, total), `first batch: ${n0} tiles of ${total}`);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(500);
    const n1 = await tileCount(page);
    ok(n1 > n0, `more tiles load as the bottom nears (${n0} -> ${n1})`);
    await page.evaluate(() => renderLive());
    ok(await tileCount(page) === n1, 're-rendering the same list keeps what was shown');
    for (let i = 0; i < 60 && (await page.evaluate(() => !!document.getElementById('feed-more'))); i++) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(80);
    }
    const end = await page.evaluate(() => ({ n: document.querySelectorAll('#live-grid > .car-tile').length, line: (document.querySelector('#live-grid .feed-end') || {}).textContent || '', total: getFilteredLive().length }));
    ok(end.total > 1200 ? (end.n === 1200 && /Showing the first 1,200 of [\d,]+ cars/.test(end.line)) : end.n === end.total, 'the cap: 1,200 tiles and a plain line', end);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
  }

  console.log('8. Share a list');
  {
    await page.evaluate(() => { carSearchSetFilter('Nissan', 'Xterra'); renderLive(); window.__shared.length = 0; });
    await page.waitForTimeout(400);
    const row = await page.evaluate(() => { const b = document.querySelector('#live-grid .list-share-btn'); return b ? { n: +b.dataset.n, text: b.parentElement.textContent.replace(/\s+/g, ' '), f: getFilteredLive().length } : null; });
    ok(row && row.n === row.f && /Nissan Xterra within 100/.test(row.text), 'one model: a Share this list row with the count', row);
    await page.tap('#live-grid .list-share-btn');
    await page.waitForTimeout(400);
    const sh = await page.evaluate(() => window.__shared.slice());
    ok(sh.length === 1 && sh[0].url === 'https://yardscout.io/landed/nissan/xterra' && sh[0].text.includes('Nissan Xterra') && sh[0].text.includes(String(row.n)), 'a model with a public page shares /landed/nissan/xterra, naming the model and the count', sh);
    const other = await page.evaluate(async () => {
      const idx = await landedIndexLoad();
      const pages = new Set(Object.entries(idx.makes).flatMap(([mk, e]) => e.models.map(m => mk + '|' + m[0])));
      const c = new Map(); for (const v of _scopedVehicles) { const m = canonicalModel(v.make, v.model); if (v.make && m && !isNoPickModel(v.make, v.model) && !pages.has(v.make + '|' + m)) c.set(v.make + '|' + m, (c.get(v.make + '|' + m) || 0) + 1); }
      const k = [...c.keys()][0]; if (!k) return null;
      const [mk, md] = k.split('|');
      if (!carSearchSetFilter(mk, md)) return null;
      renderLive(); window.__shared.length = 0; return { mk, md };
    });
    if (other) {
      await page.waitForTimeout(300);
      await page.tap('#live-grid .list-share-btn');
      await page.waitForTimeout(400);
      const s2 = await page.evaluate(() => window.__shared.slice());
      ok(s2.length === 1 && s2[0].url === `https://yardscout.io/?utm_source=share&utm_medium=list#cars=${encodeURIComponent(other.mk)}|${encodeURIComponent(other.md)}`, `a model without a page (${other.mk} ${other.md}) shares the tagged #cars= link`, s2);
    } else ok(false, 'found a model in range without a public page');
    await page.evaluate(() => { carSearchSetFilter('', ''); renderLive(); });
  }

  console.log('11. The watch strip: the free email alert for one model');
  {
    const n = (list, e) => list.filter(x => x === e).length;
    await page.evaluate(() => { window.__tracked.length = 0; carSearchSetFilter('Nissan', 'Xterra'); renderLive(); });
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => { const s = document.querySelector('#live-grid .watch-strip'); return s ? { fa: s.classList.contains('strip-falert'), text: s.innerText.replace(/\s+/g, ' '), field: !!s.querySelector('input.mail-email'), btn: (s.querySelector('.mail-form .btn') || {}).textContent, just: !!s.querySelector('.strip-just-watch'),
      ask: (s.querySelector('.mail-ask') || {}).innerText || '', askPro: !!s.querySelector('.mail-ask .pro-box, .mail-ask [onclick*="openUpgradeSheet"]'), stripPro: !!s.querySelector(':scope > .pro-box') } : null; });
    ok(st && st.fa && st.text.includes('Want the next one? Free email alert for Nissan Xterra: we email you when another is set out within 50 mi, usually the same day. One car, one address, no account.') && st.field && st.btn === 'Email me' && st.just,
      'free web + location, one model: the strip asks for the free email alert (the alert\'s 50 mi), with "or just watch it here"', st);
    ok(st && !/Monday|instant|every time|always|\bPro\b/i.test(st.ask), 'the ask never says Monday, Pro, instant, every time or always', st && st.ask);
    ok(st && !st.askPro && st.stripPro, 'no Pro prompt inside the ask; the strip\'s own Pro box under it is as it was', st);
    await page.evaluate(() => { renderLive(); renderLive(); });
    ok(n(await tracked(page), 'email-asked') === 0, 'the alert\'s ask never counts email-asked (that row stays the Monday email only)', await tracked(page));
    // A bad address: nothing made, nothing sent.
    await page.fill('#live-grid .strip-falert .mail-email', 'not-an-address');
    await page.click('#live-grid .strip-falert .mail-form .btn');
    await page.waitForTimeout(300);
    ok(await page.evaluate((k) => localStorage.getItem(k), WL) === OLD_WL && P.posts.length === 0 && /Enter your email/.test(await page.evaluate(() => document.querySelector('#live-grid .strip-falert .mail-msg').textContent)), 'a bad address: no watch, no request, a message');
    await page.fill('#live-grid .strip-falert .mail-email', ' Visitor@Example.com ');
    await page.click('#live-grid .strip-falert .mail-form .btn');
    await page.waitForFunction(() => /Check your inbox/.test((document.querySelector('#live-grid .strip-falert') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
    const wl = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), WL));
    const neu = wl.slice(1);
    ok(neu.length === 1 && neu[0].make === 'Nissan' && neu[0].model === 'Xterra' && neu[0].radiusMi === 100 && !neu[0].yrMin, 'Email me made exactly one watch, Nissan Xterra within the list\'s 100 mi (through addQuickWatch, as before)', neu);
    ok(JSON.stringify(wl[0]) === JSON.stringify(JSON.parse(OLD_WL)[0]), 'the watch saved earlier is untouched (rule 6)');
    const sign = P.posts.filter(p => p.path === '/v1/free-alert/signup');
    const want = await page.evaluate((e) => falertWatchBody(e, ownCenter()), neu[0]);
    ok(P.posts.length === 1 && sign.length === 1 && sign[0].body.email === 'visitor@example.com' && JSON.stringify(sign[0].body.watch) === JSON.stringify(want) && want.radiusMi === 50
      && ['src', 'cmp', 'med'].every(k => k in sign[0].body) && !('sub' in sign[0].body), 'one free-alert sign-up: a copy of the new watch (at most 50 mi), the attribution fields, no token; no Monday-email request', P.posts);
    const done = await page.evaluate(() => ({ strip: document.querySelector('#live-grid .strip-falert').innerText.replace(/\s+/g, ' '), toast: !!document.querySelector('#watch-toast.show .mail-ask'),
      fa: JSON.parse(localStorage.getItem('ys_falert') || 'null'), rs: localStorage.getItem('ys_recap') }));
    ok(/Check your inbox\. Tap the link we sent to v•••@example\.com to turn on your email alert for Nissan Xterra\. Nothing is sent until you do\./.test(done.strip) && /Watching Nissan Xterra/.test(done.strip), 'the strip says "Check your inbox" for the alert and that the car is watched', done);
    ok(done.fa && done.fa.state === 'pending' && done.fa.key === neu[0].addedAt && done.fa.label === 'Nissan Xterra' && done.fa.r === 50 && done.rs === null, 'this browser remembers the alert as pending, in its own key, for the new watch; no Monday-email state', done);
    ok(!done.toast, 'no toast asks for an email again');
    const t11 = await tracked(page);
    ok(n(t11, 'free-alert-asked') === 1 && t11.includes('watch-created/strip') && !t11.includes('email-submitted'), 'counted: watch-created/strip and free-alert-asked (not email-submitted)', t11);
    ok(JSON.stringify(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), WL))) === JSON.stringify(wl), 'the request changed no stored watch (rule 6)');
    await page.evaluate(() => renderLive());
    ok(await page.evaluate(() => /Watching Nissan Xterra/.test(document.querySelector('#live-grid .watch-strip').textContent) && !document.querySelector('#live-grid .strip-mail')), 'after a re-render the strip shows the watch as watched');
    ok(await page.evaluate(() => !recapAskEntries().some(e => e.make === 'Nissan' && e.model === 'Xterra')), 'the toast\'s queue does not hold the strip\'s watch');
    // With the alert now waiting for its click, the next model gets the Monday email.
    await page.evaluate(() => { carSearchSetFilter('Nissan', 'Frontier'); renderLive(); });
    await page.waitForTimeout(300);
    const mon = await page.evaluate(() => { const s = document.querySelector('#live-grid .watch-strip'); return s ? { fa: s.classList.contains('strip-falert'), mail: s.classList.contains('strip-mail'), text: s.innerText.replace(/\s+/g, ' ') } : null; });
    ok(mon && mon.mail && !mon.fa && /Get a free Monday email with every Nissan Frontier set out within 100 mi\./.test(mon.text), 'alert pending here: the next one-model strip offers the Monday email', mon);
    ok(await page.evaluate(() => JSON.parse(localStorage.getItem('ys_falert')).key) === neu[0].addedAt, 'the alert in this browser is left as it was');
    await page.evaluate(() => { carSearchSetFilter('', ''); renderLive(); });
  }
  ok(!P.errors.length, 'phone page: no page errors', P.errors);
  await P.ctx.close();

  console.log('11a. Several models or the whole make: the Monday email, as before');
  {
    const M = await open();
    const strip = () => M.page.evaluate(() => { const s = document.querySelector('#live-grid .watch-strip'); return s ? { fa: s.classList.contains('strip-falert'), mail: s.classList.contains('strip-mail'), text: s.innerText.replace(/\s+/g, ' '), field: !!s.querySelector('input.mail-email') } : null; });
    await M.page.evaluate(() => { carSearchSetFilter('Nissan', 'Xterra'); selectedModels.add('Frontier'); renderLive(); });
    await M.page.waitForTimeout(300);
    let s = await strip();
    ok(s && s.mail && !s.fa && s.field && /Get a free Monday email with every Nissan \(2 models\) set out within 100 mi\./.test(s.text), 'two models: the Monday email (the alert covers one car)', s);
    ok(JSON.stringify((await tracked(M.page)).filter(e => e === 'email-asked' || e === 'free-alert-shown')) === JSON.stringify(['email-asked']), 'counted: email-asked, no free-alert-shown', await tracked(M.page));
    await M.page.fill('#live-grid .strip-mail .mail-email', 'visitor@example.com');
    await M.page.click('#live-grid .strip-mail .mail-form .btn');
    await M.page.waitForFunction(() => /Check your inbox/.test((document.querySelector('#live-grid .strip-mail') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
    const mw = JSON.parse(await M.page.evaluate((k) => localStorage.getItem(k) || '[]', WL));
    const sign = M.posts.filter(p => p.path === '/v1/recap/signup');
    ok(mw.length === 2 && sign.length === 2 && !M.posts.some(p => p.path.startsWith('/v1/free-alert/'))
      && sign.every((p, i) => JSON.stringify(p.body.watch) === JSON.stringify({ make: 'Nissan', model: mw[i].model, yearMin: null, yearMax: null, lat: Math.round(mw[i].lat * 100) / 100, lng: Math.round(mw[i].lng * 100) / 100, radiusMi: 100 })),
      'two watches and two Monday-email sign-ups, nothing to the alert API', M.posts);
    ok(await M.page.evaluate(() => JSON.parse(localStorage.getItem('ys_recap') || 'null').state === 'pending' && !localStorage.getItem('ys_falert')) && (await tracked(M.page)).includes('email-submitted'), 'Monday email pending, no alert state; email-submitted counted');
    await M.page.evaluate(() => { carSearchSetFilter('Toyota', ''); renderLive(); });
    await M.page.waitForTimeout(300);
    s = await strip();
    ok(s && s.mail && !s.fa && /Get a free Monday email with every Toyota set out within 100 mi\./.test(s.text), 'the whole make (no model): the Monday email, not the one alert', s);
    ok(!M.errors.length, 'several models: no page errors', M.errors);
    await M.ctx.close();
  }

  console.log('11b. Limit, confirmed subscriber, alert already here, "or just watch", Pro, app shell');
  {
    // The free limit: the Monday strip (a full list cannot make the alert's
    // watch), the upgrade sheet, and nothing is sent.
    const five = JSON.stringify(['Ford|F-150', 'Toyota|Camry', 'Honda|Accord', 'Dodge|Ram 1500', 'Chevrolet|Impala'].map((p, i) => ({ make: p.split('|')[0], model: p.split('|')[1], yrMin: null, yrMax: null, matchOnly: false, radiusMi: 100, lat: 37.35, lng: -121.89, addedAt: `2026-10-0${i + 1}T10:00:00.000Z~x${i}` })));
    const L = await open({ storage: { [WL]: five } });
    await L.page.evaluate(() => { carSearchSetFilter('Nissan', 'Xterra'); renderLive(); });
    await L.page.waitForTimeout(300);
    ok(await L.page.evaluate(() => !!document.querySelector('#live-grid .strip-mail') && !document.querySelector('#live-grid .strip-falert')), 'a full free list: no alert ask (no new watch could carry it)');
    await L.page.fill('#live-grid .strip-mail .mail-email', 'visitor@example.com');
    await L.page.click('#live-grid .strip-mail .mail-form .btn');
    await L.page.waitForTimeout(600);
    ok(await L.page.evaluate(() => !!document.querySelector('#upgrade-sheet.open')) && L.posts.length === 0 && (await L.page.evaluate((k) => localStorage.getItem(k), WL)) === five, 'over the free limit: the upgrade sheet, no watch, nothing sent', L.posts);
    await L.ctx.close();
    // A confirmed Monday subscriber, no alert yet: the alert's ask with the
    // address filled in; the Monday token proves the inbox, so it is on at once.
    const C = await open({ storage: { ys_recap: JSON.stringify({ email: 'visitor@example.com', state: 'confirmed', sub: SUB }) } });
    await C.page.evaluate(() => { carSearchSetFilter('Nissan', 'Xterra'); renderLive(); window.__tracked.length = 0; });
    await C.page.waitForTimeout(300);
    ok(await C.page.evaluate(() => { const s = document.querySelector('#live-grid .strip-falert'); return !!s && s.querySelector('.mail-email').value === 'visitor@example.com'; }), 'confirmed Monday subscriber: the alert\'s ask, the address filled in');
    await C.page.click('#live-grid .strip-falert .mail-form .btn');
    await C.page.waitForFunction(() => /alert is on/.test((document.querySelector('#live-grid .strip-falert') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
    const cs = C.posts.filter(p => p.path === '/v1/free-alert/signup');
    const ct = await C.page.evaluate(() => ({ text: ((document.querySelector('#live-grid .strip-falert') || {}).innerText || '').replace(/\s+/g, ' '), fa: JSON.parse(localStorage.getItem('ys_falert') || 'null'), rs: JSON.parse(localStorage.getItem('ys_recap') || 'null') }));
    ok(C.posts.length === 1 && cs.length === 1 && cs[0].body.sub === SUB && /Your free email alert is on for Nissan Xterra, to v•••@example\.com\./.test(ct.text) && ct.fa && ct.fa.state === 'on' && ct.rs.state === 'confirmed',
      'the token rides along: on at once, no confirmation email; the Monday email state untouched', { posts: C.posts, ct });
    await C.ctx.close();
    // Confirmed Monday subscriber whose alert is already waiting: "Add X to your free Monday email?" + Add.
    const C2 = await open({ storage: { ys_recap: JSON.stringify({ email: 'visitor@example.com', state: 'confirmed', sub: SUB }),
      ys_falert: JSON.stringify({ email: 'visitor@example.com', state: 'pending', at: Date.now(), key: null, label: 'Toyota Camry', r: 50 }) } });
    await C2.page.evaluate(() => { carSearchSetFilter('Nissan', 'Xterra'); renderLive(); window.__tracked.length = 0; });
    await C2.page.waitForTimeout(300);
    const c2t = await C2.page.evaluate(() => (document.querySelector('#live-grid .strip-mail') || {}).innerText || '');
    ok(/Add Nissan Xterra to your free Monday email\?/.test(c2t.replace(/\s+/g, ' ')) && await C2.page.evaluate(() => !document.querySelector('#live-grid .strip-falert') && !document.querySelector('#live-grid .strip-mail input')), 'alert already waiting here + confirmed subscriber: "Add Nissan Xterra to your free Monday email?" with Add, no field', c2t);
    const fa0 = await C2.page.evaluate(() => localStorage.getItem('ys_falert'));
    await C2.page.click('#live-grid .strip-mail [data-act="recap-add"]');
    await C2.page.waitForTimeout(600);
    const add = C2.posts.filter(p => p.path === '/v1/recap/add');
    const cw = JSON.parse(await C2.page.evaluate((k) => localStorage.getItem(k) || '[]', WL));
    ok(C2.posts.length === 1 && add.length === 1 && add[0].body.sub === SUB && cw.length === 1 && cw[0].model === 'Xterra', 'Add: one watch and one /v1/recap/add with the subscription', C2.posts);
    ok(!(await tracked(C2.page)).includes('email-asked') && !(await tracked(C2.page)).includes('free-alert-shown'), 'no field shown: neither email-asked nor free-alert-shown', await tracked(C2.page));
    ok(await C2.page.evaluate(() => localStorage.getItem('ys_falert')) === fa0, 'the alert waiting here is left as it was');
    await C2.ctx.close();
    // An alert that is ON here (no Monday email yet): the Monday email field.
    const O = await open({ storage: { ys_falert: JSON.stringify({ email: 'visitor@example.com', state: 'on', sub: SUB, key: null, label: 'Toyota Camry', r: 50, onAt: Date.now() }) } });
    await O.page.evaluate(() => { carSearchSetFilter('Nissan', 'Xterra'); renderLive(); });
    await O.page.waitForTimeout(300);
    ok(await O.page.evaluate(() => { const s = document.querySelector('#live-grid .strip-mail'); return !!s && !s.classList.contains('strip-falert') && /Get a free Monday email with every Nissan Xterra/.test(s.innerText.replace(/\s+/g, ' ')) && !/Change/.test(s.innerText); }), 'alert on here: the Monday email; no "change your alert" offer in the strip');
    await O.ctx.close();
    // Counting, on a fresh visit: the alert's ask counts free-alert-shown once,
    // when it is on screen, over several renders; never email-asked.
    const J = await open();
    await J.page.evaluate(() => { carSearchSetFilter('Nissan', 'Xterra'); renderLive(); renderLive(); carSearchSetFilter('Nissan', 'Frontier'); renderLive(); carSearchSetFilter('Nissan', 'Xterra'); renderLive(); });
    await J.page.evaluate(() => document.querySelector('#live-grid .strip-falert').scrollIntoView({ block: 'center' }));
    await J.page.waitForTimeout(400);
    await J.page.evaluate(() => { renderLive(); });
    await J.page.evaluate(() => document.querySelector('#live-grid .strip-falert').scrollIntoView({ block: 'center' }));
    await J.page.waitForTimeout(400);
    const jt = await tracked(J.page);
    ok(jt.filter(e => e === 'free-alert-shown').length === 1 && !jt.includes('email-asked') && await J.page.evaluate(() => sessionStorage.getItem('ys_falert_seen') === '1'),
      'a fresh visit: the strip\'s alert ask counts free-alert-shown exactly once over several renders (the card\'s and toast\'s key), and no email-asked', jt);
    // "or just watch it here" = the watch, a "no" to the alert for this visit; the toast then offers the Monday email.
    await J.page.click('#live-grid .strip-falert .strip-just-watch');
    await J.page.waitForTimeout(500);
    const jw = JSON.parse(await J.page.evaluate((k) => localStorage.getItem(k) || '[]', WL));
    const jtoast = await J.page.evaluate(() => { const t = document.querySelector('#watch-toast.show'); return t ? { ask: !!t.querySelector('.mail-ask'), text: t.innerText.replace(/\s+/g, ' ') } : null; });
    ok(jw.length === 1 && jw[0].model === 'Xterra' && J.posts.length === 0 && jtoast && jtoast.ask && /Monday email/.test(jtoast.text) && !/Free email alert/.test(jtoast.text),
      '"or just watch it here": the watch, then the toast\'s Monday-email offer (not the same alert ask again); nothing sent', { jw, posts: J.posts, jtoast });
    ok(await J.page.evaluate(() => sessionStorage.getItem('ys_falert_no') === '1' && !localStorage.getItem('ys_falert')), '...the alert counts as declined for this visit; nothing stored for it');
    await J.page.evaluate(() => { document.getElementById('watch-toast').classList.remove('show'); clearTimeout(_watchToastTimer); carSearchSetFilter('Nissan', 'Frontier'); renderLive(); });
    await J.page.waitForTimeout(300);
    ok(await J.page.evaluate(() => { const s = document.querySelector('#live-grid .strip-mail'); return !!s && !s.classList.contains('strip-falert') && /Get a free Monday email with every Nissan Frontier/.test(s.innerText.replace(/\s+/g, ' ')); }), 'declined this visit: the next one-model strip offers the Monday email');
    ok(JSON.stringify((await tracked(J.page)).filter(e => e === 'free-alert-shown')) === JSON.stringify(['free-alert-shown']), 'free-alert-shown still counted once this visit', await tracked(J.page));
    ok(!J.errors.length, '"or just watch": no page errors', J.errors);
    await J.ctx.close();
    // Pro: today's strip.
    const Pr = await open({ storage: { jh_pro: '1', jh_pro_source: 'account' } });
    await Pr.page.evaluate(() => { carSearchSetFilter('Nissan', 'Xterra'); renderLive(); });
    await Pr.page.waitForTimeout(300);
    ok(await Pr.page.evaluate(() => { const s = document.querySelector('#live-grid .watch-strip'); return !!s && !s.classList.contains('strip-mail') && /Get pinged when another/.test(s.textContent) && /Watch/.test(s.querySelector('.btn').textContent); }), 'Pro: today\'s strip (Watch button, no email field, no alert ask)');
    ok(!(await tracked(Pr.page)).some(e => e === 'free-alert-shown' || e === 'email-asked'), 'Pro: nothing counted for an email ask', await tracked(Pr.page));
    await Pr.ctx.close();
    // App shell (stubbed Capacitor, data answered from disk as yardscout.io).
    const N = await open({ native: 'ios' });
    await N.page.evaluate(() => { carSearchSetFilter('Nissan', 'Xterra'); renderLive(); });
    await N.page.waitForTimeout(300);
    ok(await N.page.evaluate(() => IS_NATIVE && (() => { const s = document.querySelector('#live-grid .watch-strip'); return !!s && !s.classList.contains('strip-mail') && !s.querySelector('input'); })()), 'app shell: today\'s strip, no email field, no alert ask');
    ok(N.posts.length === 0 && !(await tracked(N.page)).some(e => e === 'free-alert-shown' || e === 'email-asked'), 'app shell: nothing sent, nothing counted for an email ask', N.posts);
    await N.ctx.close();
  }

  console.log('4b. No location: national numbers, never 0');
  {
    const Z = await open({ zip: false });
    const s = await Z.page.evaluate(() => document.getElementById('live-stats-bar').innerText.replace(/\s+/g, ' '));
    ok(/[\d,]{5,} cars on the lots/.test(s) && /updated/.test(s) && !/(^|\D)0 /.test(s), 'no location: the header\'s national numbers, no "0"', s);
    ok(await Z.page.evaluate(() => document.getElementById('feed-chips').hidden), 'no location (free): no chips over the zip card');
    await Z.ctx.close();
    const W = await open({ w: 320, h: 640 });
    const u = await W.page.evaluate(() => { const e = document.querySelector('#live-stats-bar .fs-upd'); const r = e.getBoundingClientRect(); return { r: r.right, l: r.left, w: innerWidth, h: r.height, page: document.documentElement.scrollWidth }; });
    ok(u.l >= 0 && u.r <= u.w && u.h > 0 && u.page <= u.w, '320 px: "updated" fully visible, no sideways scroll', u);
    await W.ctx.close();
  }

  console.log('7. Since your last visit');
  {
    const S = await open({ storage: { ys_last_visit_day: daysAgo(3) } });
    const ln = await S.page.evaluate(() => {
      const el = document.querySelector('#live-grid .since-line');
      const day = FEED_SINCE_DAY, all = getFilteredLive();
      const n = all.filter(v => setOutSince(v, day)).length;
      return { text: el ? el.textContent.replace(/\s+/g, ' ').trim() : '', n, day, stored: localStorage.getItem('ys_last_visit_day'), today: localDayStr(),
        undatedCounted: all.filter(v => !parseYardDate(v.dateAdded) && setOutSince(v, day)).length };
    });
    ok(ln.day === daysAgo(3) && ln.stored === ln.today, 'the last visit day is read, then today is remembered', ln);
    ok(ln.n > 0 && ln.text.startsWith(`${ln.n.toLocaleString('en-US')} set out near you since your last visit (`) && ln.undatedCounted === 0, `"${ln.text}"`, ln);
    // The divider in the default (newest-first) list where the new ones end.
    // The day is looked for, not fixed at three days ago: the two newest
    // set-out days sort as one group and have no divider inside (2026-12-23).
    const nDv = await S.page.evaluate(() => {
      for (let back = 3; back <= 14; back++) {
        const d = new Date(); d.setDate(d.getDate() - back); FEED_SINCE_DAY = localDayStr(d); renderLive();
        if (_feed.dividerAt > 0) break;
      }
      return getFilteredLive().filter(v => setOutSince(v, FEED_SINCE_DAY)).length;
    });
    for (let i = 0; i < 40 && !(await S.page.evaluate(() => !!document.querySelector('#live-grid .feed-divider'))); i++) await S.page.evaluate(() => feedMore());
    const dv = await S.page.evaluate(() => {
      const kids = [...document.getElementById('live-grid').children];
      const i = kids.findIndex(k => k.classList.contains('feed-divider'));
      // A yard can list one car twice under the same VIN, with two dates: the
      // tile may be either listing, so look at all cars with the tile's key.
      const byKey = new Map();
      for (const v of liveInventory) { const k = vehicleKey(v); byKey.set(k, [...(byKey.get(k) || []), v]); }
      const cars = (k) => byKey.get(k.dataset.vkey) || [];
      const before = kids.slice(0, i).filter(k => k.classList.contains('car-tile')).map(cars);
      const after = kids[i + 1] ? cars(kids[i + 1]) : [];
      return { i, nBefore: before.length, allNew: before.every(c => c.some(v => setOutSince(v, FEED_SINCE_DAY))), afterOld: after.length ? after.some(v => !setOutSince(v, FEED_SINCE_DAY)) : null };
    });
    ok(dv.i > 0 && dv.nBefore === nDv && dv.allNew && dv.afterOld === true, 'a divider where the new ones end', { ...dv, nDv });
    await S.page.evaluate((day) => { FEED_SINCE_DAY = day; renderLive(); window.scrollTo(0, 0); }, ln.day);
    await S.page.click('#live-grid .since-show');
    await S.page.waitForTimeout(300);
    const only = await S.page.evaluate(() => ({ n: getFilteredLive().length, bad: getFilteredLive().filter(v => !setOutSince(v, FEED_SINCE_DAY)).length, text: document.querySelector('#live-grid .since-line').textContent.replace(/\s+/g, ' '), divider: !!document.querySelector('#live-grid .feed-divider') }));
    ok(only.n === ln.n && only.bad === 0 && /Showing the/.test(only.text) && !only.divider, 'one tap shows just those', only);
    await S.page.click('#live-grid .since-all');
    await S.page.waitForTimeout(300);
    ok(await S.page.evaluate(() => !liveSinceOnly && !!document.querySelector('#live-grid .since-show')), 'Show all cars goes back');
    await S.page.reload({ waitUntil: 'domcontentloaded' });
    await S.page.waitForFunction(() => typeof liveComplete !== 'undefined' && liveComplete, null, { timeout: 180000 });
    await S.page.waitForTimeout(500);
    ok(await S.page.evaluate(() => !!document.querySelector('#live-grid .since-line')), 'held for the session: a reload keeps the line');
    await S.ctx.close();
    const T2 = await open({ storage: { ys_last_visit_day: daysAgo(0) } });
    ok(await T2.page.evaluate(() => !document.querySelector('#live-grid .since-line') && FEED_SINCE_DAY === null), 'a visit earlier the same day: no line');
    await T2.ctx.close();
  }

  console.log('9. First visit: the note after the first row');
  {
    const want = fs.readFileSync(path.join(DOCS, 'index.html'), 'utf8').match(/<div class="first-run-note"[\s\S]*?<\/div>/)[0].replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').replace(/&mdash;/g, '—').replace(/\s+/g, ' ').trim();
    const F = await open({ ack: false });
    const n = await F.page.evaluate(() => { const e = document.getElementById('first-run-note'); const prev = e.previousElementSibling; const tiles = [...document.querySelectorAll('#live-grid > .car-tile')]; return { parent: e.parentElement.id, after: tiles.indexOf(prev), text: e.textContent.replace(/\s+/g, ' ').trim(), shown: getComputedStyle(e).display !== 'none' }; });
    ok(n.shown && n.parent === 'live-grid' && n.after === 1, 'phone: the note sits after the first row (two tiles)', n);
    ok(n.text === want, 'same words and the Got it button', [n.text, want]);
    await F.page.evaluate(() => renderLive());
    ok(await F.page.evaluate(() => document.querySelectorAll('#first-run-note').length === 1 && document.getElementById('first-run-note').previousElementSibling.classList.contains('car-tile')), 'a re-render keeps one note in its place');
    await F.page.click('#first-run-dismiss');
    ok(await F.page.evaluate(() => getComputedStyle(document.getElementById('first-run-note')).display === 'none' && localStorage.getItem('jh_honesty_ack') === '1'), 'Got it hides it for good');
    await F.ctx.close();
    const F2 = await open({ ack: false, zip: false });
    ok(await F2.page.evaluate(() => document.getElementById('first-run-note').parentElement.id === 'tab-live'), 'no location: the note stays where it is');
    await F2.ctx.close();
    const F3 = await open({ ack: false, w: 1280, h: 900 });
    ok(await F3.page.evaluate(() => { const g = document.getElementById('live-grid'), cols = getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length;
      return cols > 3 && [...g.querySelectorAll(':scope > .car-tile')].indexOf(document.getElementById('first-run-note').previousElementSibling) === cols - 1; }), 'desktop: after the first row too, not over the cars');
    await F3.ctx.close();
  }

  console.log('10. The app banner waits');
  {
    const A = await open({ qs: '?appbanner=ios' });
    const shown = () => A.page.evaluate(() => getComputedStyle(document.getElementById('app-promo')).display !== 'none');
    ok(!(await shown()), 'first visit: no banner over the first screen of cars');
    await A.page.evaluate(() => { const g = document.getElementById('live-grid'); const t = g.querySelectorAll(':scope > .car-tile')[3]; window.scrollTo(0, window.scrollY + t.getBoundingClientRect().bottom + 10); });
    await A.page.waitForTimeout(300);
    ok(!(await shown()), '…nor after the second row');
    await A.page.evaluate(() => { const g = document.getElementById('live-grid'); const t = g.querySelectorAll(':scope > .car-tile')[5]; window.scrollTo(0, window.scrollY + t.getBoundingClientRect().bottom + 10); });
    await A.page.waitForTimeout(300);
    ok(await shown(), 'past the third row of tiles: the banner');
    await A.ctx.close();
    const B = await open({ qs: '?appbanner=android' });
    ok(!(await B.page.evaluate(() => getComputedStyle(document.getElementById('app-promo')).display !== 'none')), 'a visitor who does not scroll: none at first');
    await B.page.waitForTimeout(31000);
    ok(await B.page.evaluate(() => getComputedStyle(document.getElementById('app-promo')).display !== 'none'), '…and the banner 30 s after the list rendered');
    await B.ctx.close();
    const Z = await open({ qs: '?appbanner=ios', zip: false });
    await Z.page.waitForTimeout(500);
    ok(await Z.page.evaluate(() => getComputedStyle(document.getElementById('app-promo')).display === 'none' && getComputedStyle(document.getElementById('zip-banner')).display !== 'none'), 'not on the zip card');
    await Z.ctx.close();
  }

  console.log('12. The feed alert card is gone (2026-12-13: 0 taps in 63 views; the offer moved to the moments of intent, intent_alert_e2e.mjs)');
  {
    for (const [w, h, native] of [[390, 844, null], [1280, 900, null], [390, 844, 'ios']]) {
      const C = await open({ w, h, native });
      await C.page.evaluate(() => window.scrollTo(0, 4000));
      await C.page.waitForTimeout(400);
      const g = await C.page.evaluate(() => ({ card: document.querySelectorAll('#live-grid .alert-card, #alert-card').length, tiles: document.querySelectorAll('#live-grid > .car-tile').length }));
      ok(g.card === 0 && g.tiles > 12, `${w}x${h}${native ? ' ' + native : ''}: no alert card among the tiles, nothing picked, no watch`, g);
      ok(!(await tracked(C.page)).some((e) => e.startsWith('alert-card')), '…and no alert-card counter');
      await C.ctx.close();
    }
  }
} finally {
  await browser.close();
  srv.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
console.log(fail ? 'FAILED' : 'ALL PASS');
process.exit(fail ? 1 : 0);
