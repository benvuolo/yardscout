/* Browser e2e: the alert at the moment of intent (docs/app.js THE ALERT AT
 * THE MOMENT OF INTENT, growth 2026-12-13).
 *   1  search-none: the Cars box, a car the scan has but none in range: a
 *      row with a Watch button, the website's free-alert wording, counted
 *      shown once a visit; one tap makes the watch (addQuickWatch), the
 *      toast offers the free email alert, counted used; the row says
 *      Watching; an older stored watch is byte for byte the same (rule 6)
 *   2  text that names no car anywhere: the old message, no offer, no count
 *   3  intentMatch (pure): trailing words no car name carries are dropped
 *   4  link-none: a #cars= link to that car: the note keeps "showing every
 *      car near you" and gains the Watch button; one tap watches, counted
 *   5  strip-empty: a make with none at a picked yard: the strip over the
 *      empty list is marked and counted shown; a tap on it counted used
 *   6  parts-none: pfDonorWatchList (pure: own model out, windows joined,
 *      Verified first, a limit), and the rendered rows: one tap watches the
 *      donor model with its years, counted
 *   7  the wording per visitor: the apps "Get pinged", Pro "Get alerted",
 *      a whole make on the website "new ones show in Alerts"
 *   8  the feed alert card is gone
 * Offline: serves docs/ on 127.0.0.1, answers yardscout.io from disk,
 * blocks every other host.
 *   node backend/test/intent_alert_e2e.mjs */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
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
const WL = 'yardscout_watchlist';
const OLD = JSON.stringify([{ make: 'Honda', model: 'Civic', yrMin: null, yrMax: null, matchOnly: true, radiusMi: 100, lat: 37.35, lng: -121.89, addedAt: '2026-10-02T10:00:00.000Z~abc123' }]);

let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log('  ok   ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra !== undefined ? '  -> ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 500) : '')); } };

const browser = await chromium.launch();
async function open({ w = 390, h = 844, storage = {}, hash = '', native = null, pro = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 700, hasTouch: w < 700, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e).slice(0, 200)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'yardscout.io') {
      const f = fileFor(u.pathname);
      if (f) return route.fulfill({ path: f, contentType: T[path.extname(f)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
      return route.fulfill({ status: 404, body: '' });
    }
    return route.abort();
  });
  await page.addInitScript(({ storage, native, pro }) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('jh_honesty_ack', '1');
    localStorage.setItem('ys_app_promo', '1');
    localStorage.setItem('jh_zip', '95112');
    localStorage.setItem('jh_zip_coords', JSON.stringify({ '95112': { lat: 37.3485, lng: -121.8863 } }));
    localStorage.setItem('jh_radius', '50');
    if (pro) { localStorage.setItem('jh_pro', '1'); localStorage.setItem('jh_pro_source', 'account'); }
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
    if (native) {
      const L = () => ({ remove() {} });
      window.Capacitor = { isNativePlatform: () => true, getPlatform: () => native, Plugins: {
        Purchases: { isEntitled: async () => ({ entitled: false }), getProduct: async () => ({ available: false }), purchase: async () => ({ cancelled: true }), restore: async () => ({ entitled: false }) },
        PushNotifications: { addListener: L, checkPermissions: async () => ({ receive: 'prompt' }), requestPermissions: async () => ({ receive: 'denied' }), register: async () => {} },
        App: { addListener: L, getInfo: async () => ({ version: '1.13.8', build: '50' }), getLaunchUrl: async () => null },
        Geolocation: { getCurrentPosition: async () => { throw new Error('x'); }, checkPermissions: async () => ({ location: 'prompt' }) },
        StatusBar: { setStyle: async () => {}, setBackgroundColor: async () => {} },
      } };
    }
    // Counted events (analytics are off on 127.0.0.1): sendEvent and track are the doors.
    window.__sent = [];
  }, { storage, native, pro });
  await page.goto(BASE + hash, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveLoaded !== 'undefined' && liveLoaded && !(typeof _inv !== 'undefined' && _inv && !liveComplete && invViewPending())
    && document.querySelector('#live-grid .car-card'), null, { timeout: 180000 });
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    window.sendEvent = (e) => { window.__sent.push(String(e)); };
    window.track = (e) => { window.__sent.push(String(e)); };
  });
  // The national names (models.json, or the whole scan) for the offer.
  await page.waitForFunction(() => !!intentNationalIndex(), null, { timeout: 60000 });
  return { ctx, page, errors };
}
const sent = (page) => page.evaluate(() => window.__sent.slice());
const count = (list, e) => list.filter((x) => x === e).length;
// A car the scan has (20+ cars), none in range, whose own name finds exactly it.
const pickCar = (page) => page.evaluate(() => {
  const local = carSearchIndex();
  const nat = intentNationalIndex();
  for (const e of nat.filter((x) => x.model && x.n >= 20 && /^[A-Za-z]{5,}$/.test(x.model)).sort((a, b) => b.n - a.n)) {
    if (carSearchMatch(local, e.model, 8).length || carSearchTrimMatch(local, e.model, 4).length) continue;
    const m = intentMatch(nat, e.model);
    if (m.rows.length === 1 && m.rows[0].make === e.make && m.rows[0].model === e.model && !m.dropped) return { make: e.make, model: e.model };
  }
  return null;
});
async function typeSearch(page, text) {
  await page.click('#car-search-input');
  await page.fill('#car-search-input', text);
  await page.waitForTimeout(250);
}

try {
  console.log('1. search-none: a car none in range, website, free');
  let car = null;
  {
    const { page, ctx, errors } = await open({ storage: { [WL]: OLD } });
    car = await pickCar(page);
    ok(!!car, 'a car the scan has with none within 50 mi of 95112', car);
    await typeSearch(page, car.model);
    const s = await page.evaluate(() => {
      const box = document.getElementById('car-search-suggest'), ask = box.querySelector('.cs-intent');
      return { shown: box.style.display !== 'none', ask: !!ask, text: ask ? ask.innerText.replace(/\s+/g, ' ').trim() : box.innerText,
        btns: ask ? [...ask.querySelectorAll('.intent-watch')].map((b) => b.textContent.trim()) : [], hscroll: box.scrollWidth > box.clientWidth + 1 };
    });
    ok(s.shown && s.ask, 'the box offers the watch', s);
    ok(s.text.startsWith(`No ${car.make} ${car.model} within 50 mi right now.`) && s.text.includes('Watch it free, and get a free email when one is set out within 50 mi.'), 'says none in range, and what the website gives for free', s.text);
    ok(s.btns.length === 1 && s.btns[0] === 'Watch', 'one Watch button', s.btns);
    ok(!s.hscroll, 'no sideways scroll in the box', s);
    await typeSearch(page, car.model.slice(0, -1));
    await typeSearch(page, car.model);
    ok(count(await sent(page), 'intent-ask/search-none-shown') === 1, 'counted shown once a visit, not per keystroke', await sent(page));
    await page.click('#car-search-suggest .intent-watch');
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({
      list: JSON.parse(localStorage.getItem('yardscout_watchlist') || '[]'),
      toast: (document.getElementById('watch-toast') || {}).innerText || '',
      row: (document.querySelector('#car-search-suggest .cs-intent') || {}).innerText || '',
    }));
    const made = after.list.filter((e) => e.make === car.make && e.model === car.model);
    ok(made.length === 1 && made[0].radiusMi === 50 && made[0].lat && !made[0].yrMin, 'one tap: one watch for that car, centred on the zip, the list radius', after.list);
    ok(JSON.stringify(after.list[0]) === JSON.stringify(JSON.parse(OLD)[0]), 'the older stored watch is byte for byte the same (rule 6)', after.list[0]);
    ok(/Watching/.test(after.toast) && /Free email alert for/.test(after.toast), 'the toast confirms and offers the free email alert', after.toast);
    ok(/Watching/.test(after.row) && !(await page.$('#car-search-suggest .intent-watch')), 'the row now says Watching', after.row);
    const ev = await sent(page);
    ok(count(ev, 'intent-ask/search-none-used') === 1 && ev.some((e) => e.startsWith('watch-created')), 'counted used once, and as a new watch', ev);
    ok(!errors.length, 'no page errors', errors);

    console.log('2. text that names no car anywhere');
    await page.evaluate(() => { window.__sent.length = 0; });
    await typeSearch(page, 'zzqxvw');
    const g = await page.evaluate(() => ({ ask: !!document.querySelector('#car-search-suggest .cs-intent'), text: document.getElementById('car-search-suggest').innerText.replace(/\s+/g, ' ') }));
    ok(!g.ask && /No car called .zzqxvw. within 50 mi right now/.test(g.text), 'the old message, no offer', g);
    ok(!(await sent(page)).some((e) => e.startsWith('intent-ask/')), 'nothing counted', await sent(page));
    // A car that is in range is never offered as "none here": "civic zzqx"
    // cut back to "civic" finds Civics near 95112. Since 2026-12-22 the Civic
    // is offered to pick, and the box says which word it left out.
    const near = await page.evaluate(() => carSearchIndex().some((e) => e.make === 'Honda' && e.model === 'Civic'));
    await typeSearch(page, 'civic zzqx');
    const cz = await page.evaluate(() => ({ ask: !!document.querySelector('#car-search-suggest .cs-intent'), text: document.getElementById('car-search-suggest').innerText.replace(/\s+/g, ' ') }));
    ok(near && !cz.ask && /^.zzqx. is left out/.test(cz.text) && /Honda Civic/.test(cz.text), 'a car in range, cut back to from the text: that car to pick, no "none here" offer', cz);

    console.log('3. intentMatch (pure)');
    const m = await page.evaluate(() => {
      const idx = [{ make: 'Ford', model: 'F-150', n: 9, alts: [] }, { make: 'Honda', model: 'Civic Hybrid', n: 3, alts: [] }, { make: 'Honda', model: '', n: 12, alts: [] }];
      const r = (q) => { const x = intentMatch(idx, q); return x.rows.map((e) => `${e.make}|${e.model}`).join(',') + '/' + x.dropped; };
      return [r('f150 raptor'), r('civic hybrid'), r('honda'), r('zzqxvw'), r(''), r('blue f150'), r('front bumper')];
    });
    ok(m[0] === 'Ford|F-150/raptor', '"f150 raptor": the F-150, "raptor" left out', m[0]);
    ok(m[1] === 'Honda|Civic Hybrid/', '"civic hybrid": the Civic Hybrid, nothing left out', m[1]);
    ok(m[2].startsWith('Honda|,'), '"honda": the whole make first', m[2]);
    ok(m[3] === '/' && m[4] === '/' && m[6] === '/', 'no car: no rows', m.slice(3));
    ok(m[5] === 'Ford|F-150/blue', '"blue f150": the F-150 too, "blue" left out', m[5]);
    await ctx.close();
  }

  console.log('4. link-none: #cars= to that car');
  {
    const { page, ctx, errors } = await open({ hash: `#cars=${encodeURIComponent(car.make)}|${encodeURIComponent(car.model)}|2000-2012` });
    await page.waitForFunction(() => !!document.querySelector('#car-search-note .intent-watch'), null, { timeout: 30000 }).catch(() => {});
    const n = await page.evaluate(() => { const el = document.getElementById('car-search-note'); return { hidden: el.hidden, text: el.innerText.replace(/\s+/g, ' ').trim(), btn: !!el.querySelector('.intent-watch'), make: document.getElementById('live-filter-make').value }; });
    ok(!n.hidden && n.btn && n.text.startsWith(`No ${car.make} ${car.model} within 50 mi right now`) && /showing every car near you/.test(n.text), 'the note keeps "showing every car near you" and offers the watch', n);
    ok(n.make === '', 'no filter applied: every car listed', n);
    ok(await page.evaluate(() => sessionStorage.getItem('ys_intent_link-none_shown') === '1') && count(await sent(page), 'intent-ask/link-none-shown') === 0, 'shown counted once, as the note appeared (before the recorder was in: its once-a-visit key is set)');
    await page.click('#car-search-note .intent-watch');
    await page.waitForTimeout(400);
    const list = await page.evaluate(() => JSON.parse(localStorage.getItem('yardscout_watchlist') || '[]'));
    ok(list.length === 1 && list[0].make === car.make && list[0].model === car.model && list[0].yrMin === 2000 && list[0].yrMax === 2012, 'one tap: the link\'s car with the link\'s years', list);
    ok(count(await sent(page), 'intent-ask/link-none-used') === 1, 'counted used', await sent(page));
    ok(await page.evaluate(() => /Watching/.test(document.getElementById('car-search-note').innerText)), 'the note now says Watching');
    ok(!errors.length, 'no page errors', errors);
    await ctx.close();
  }

  console.log('5. strip-empty: a make with none at the picked yard');
  {
    const { page, ctx, errors } = await open();
    const set = await page.evaluate(() => {
      const yardSel = document.getElementById('live-filter-location');
      const yards = [...yardSel.options].map((o) => o.value).filter(Boolean);
      const makes = [...document.getElementById('live-filter-make').options].map((o) => o.value).filter(Boolean);
      for (const y of yards) for (const mk of makes) {
        if (_scopedVehicles.some((v) => v.location === y && v.make === mk)) continue;
        carSearchSetFilter(mk, '');
        yardSel.value = y;
        renderLive();
        return { y, mk };
      }
      return null;
    });
    ok(!!set, 'a yard and a make with none there', set);
    const st = await page.evaluate(() => { const s = document.querySelector('#live-grid > .watch-strip'); return { empty: !!s && s.classList.contains('strip-empty'), tiles: document.querySelectorAll('#live-grid > .car-tile').length, text: s ? s.innerText.replace(/\s+/g, ' ') : '' }; });
    ok(st.empty && st.tiles === 0 && /None here right now/.test(st.text), 'the strip over the empty list is marked', st);
    ok(count(await sent(page), 'intent-ask/strip-empty-shown') === 1, 'counted shown', await sent(page));
    await page.evaluate(() => renderLive());
    ok(count(await sent(page), 'intent-ask/strip-empty-shown') === 1, 'a re-render does not count it again');
    await page.click((await page.$('#live-grid .watch-strip.strip-empty .strip-just-watch')) ? '#live-grid .watch-strip.strip-empty .strip-just-watch' : '#live-grid .watch-strip.strip-empty .btn-primary');
    await page.waitForTimeout(300);
    const list = await page.evaluate(() => JSON.parse(localStorage.getItem('yardscout_watchlist') || '[]'));
    ok(count(await sent(page), 'intent-ask/strip-empty-used') === 1, 'a tap on it counted used', await sent(page));
    ok(list.length === 1 && list[0].make === set.mk, 'the watch is the strip\'s own (the make)', list);
    ok(!errors.length, 'no page errors', errors);
    await ctx.close();
  }

  console.log('6. parts-none: the donor models the search already names');
  {
    const { page, ctx, errors } = await open();
    const d = await page.evaluate(() => {
      const s = { year: 2004, make: 'Ford', model: 'Explorer' };
      const specs = [
        { make: 'Ford', model: 'Explorer', yrMin: 2002, yrMax: 2005, tier: 'likely' },
        { make: 'Mercury', model: 'Mountaineer', yrMin: 2002, yrMax: 2003, tier: 'likely' },
        { make: 'Mercury', model: 'Mountaineer', yrMin: 2004, yrMax: 2005, tier: 'likely' },
        { make: 'Ford', model: 'Ranger', yrMin: 1998, yrMax: 2000, tier: 'likely' },
        { make: 'Ford', model: 'Ranger', yrMin: 2004, yrMax: 2006, tier: 'likely' },
        { make: 'Mazda', model: 'B4000', yrMin: 2001, yrMax: 2004, tier: 'verified' },
        { make: 'Lincoln', model: 'Aviator', yrMin: 2003, yrMax: 2005, tier: 'likely' },
        { make: 'Ford', model: 'Explorer Sport Trac', yrMin: 2001, yrMax: 2005, tier: 'likely' },
      ];
      const all = pfDonorWatchList(specs, s, 10), two = pfDonorWatchList(specs, s, 2);
      return { all: all.rows.map((r) => `${r.make} ${r.model} ${r.yrMin}-${r.yrMax}`), more: all.more, two: two.rows.length, twoMore: two.more };
    });
    ok(!d.all.some((x) => /^Ford Explorer \d/.test(x)) && d.all.includes('Ford Explorer Sport Trac 2001-2005'), 'the seeker\'s own model is not a row (its own button is above)', d);
    ok(d.all[0] === 'Mazda B4000 2001-2004', 'Verified first', d.all);
    ok(d.all.includes('Mercury Mountaineer 2002-2005'), 'windows that touch are joined', d.all);
    ok(d.all.includes('Ford Ranger 1998-2000') && d.all.includes('Ford Ranger 2004-2006'), 'windows apart stay apart (no years in between are added)', d.all);
    ok(d.two === 2 && d.twoMore === d.all.length - 2, 'a limit, and how many more', d);
    // The rendered rows in the Parts results, as the empty search draws them.
    await page.evaluate(() => {
      document.querySelector('.tab[data-tab="parts"]').click();
      const s = { year: 2004, make: 'Ford', model: 'Explorer' };
      document.getElementById('pf-results').innerHTML = '<div class="pf-empty">No donor cars …</div>' + pfNoneAskHtml(s, [
        { make: 'Ford', model: 'Explorer', yrMin: 2002, yrMax: 2005, tier: 'likely' },
        { make: 'Mazda', model: 'B4000', yrMin: 2001, yrMax: 2004, tier: 'verified' },
        { make: 'Mercury', model: 'Mountaineer', yrMin: 2002, yrMax: 2005, tier: 'likely' },
      ], 50);
    });
    const r = await page.evaluate(() => { const a = document.querySelector('#pf-results .pf-none-ask'); return { own: !!a.querySelector('.pf-watch-btn'), rows: [...a.querySelectorAll('.pf-donor-ask .intent-row')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), tiers: [...a.querySelectorAll('.pf-donor-ask .intent-row .intent-tier')].map((x) => x.textContent.trim()), line: (a.querySelector('.pf-donor-ask .intent-line') || {}).innerText || '' }; });
    ok(r.own && r.rows.length === 2 && /2001.2004 Mazda B4000/.test(r.rows[0]) && /2002.2005 Mercury Mountaineer/.test(r.rows[1]), 'own-generation watch kept, two donor rows, Verified first', r);
    // Rule 3 (hub review 2026-12-14): every donor row says how sure the fit
    // is; a Likely row never reads as an unqualified donor.
    ok(r.tiers.length === 2 && r.tiers[0] === 'Verified fit' && /^Likely fit — check the part number$/.test(r.tiers[1]), 'each donor row names its fit (Verified / Likely: check the part number)', r.tiers);
    ok(/Other donor models for this part, none within 50/.test(r.line), 'says none in range', r.line);
    ok(count(await sent(page), 'intent-ask/parts-none-shown') === 1, 'counted shown', await sent(page));
    await page.click('#pf-results .pf-donor-watch');
    await page.waitForTimeout(300);
    const list = await page.evaluate(() => JSON.parse(localStorage.getItem('yardscout_watchlist') || '[]'));
    ok(list.length === 1 && list[0].make === 'Mazda' && list[0].model === 'B4000' && list[0].yrMin === 2001 && list[0].yrMax === 2004, 'one tap: the donor model with its years', list);
    ok(count(await sent(page), 'intent-ask/parts-none-used') === 1, 'counted used', await sent(page));
    await page.click('#pf-results .pf-none-ask .pf-watch-btn');
    await page.waitForTimeout(300);
    ok(count(await sent(page), 'intent-ask/parts-none-used') === 1, 'the own-model button counts used too, once a visit');
    ok(!errors.length, 'no page errors', errors);
    await ctx.close();
  }

  console.log('7. wording per visitor');
  {
    const N = await open({ native: 'ios' });
    const nc = await pickCar(N.page);
    await typeSearch(N.page, nc.model);
    const nt = await N.page.evaluate(() => (document.querySelector('#car-search-suggest .cs-intent .intent-line') || {}).innerText || '');
    ok(/Get pinged when one lands within 50\s?mi\./.test(nt) && !/email/i.test(nt), 'the apps: a push, no email', nt);
    await N.page.click('#car-search-suggest .intent-watch');
    await N.page.waitForTimeout(300);
    ok(count(await sent(N.page), 'intent-ask/search-none-used') === 1, 'the apps count the same way (the platform rides on every event)');
    await N.ctx.close();
    const P = await open({ pro: true });
    const pc = await pickCar(P.page);
    await typeSearch(P.page, pc.model);
    const pt = await P.page.evaluate(() => (document.querySelector('#car-search-suggest .cs-intent .intent-line') || {}).innerText || '');
    ok(/Get alerted when one lands within 50\s?mi\./.test(pt), 'Pro: alerted', pt);
    await P.ctx.close();
    const W = await open();
    const make = await W.page.evaluate(() => {
      const local = new Set(carSearchIndex().map((e) => e.make));
      const e = intentNationalIndex().find((x) => !x.model && x.n >= 20 && !local.has(x.make) && /^[A-Za-z]{4,}$/.test(x.make) && intentMatch(intentNationalIndex(), x.make).rows[0].make === x.make && !carSearchMatch(carSearchIndex(), x.make, 8).length);
      return e ? e.make : null;
    });
    if (make) {
      await typeSearch(W.page, make);
      const wt = await W.page.evaluate(() => (document.querySelector('#car-search-suggest .cs-intent') || {}).innerText || '');
      ok(/all models/.test(wt), 'a whole make: the make row', wt);
    } else ok(true, 'no make without cars in range today: skipped the make row check');
    const ww = await W.page.evaluate(() => intentDeliveryHtml(50, false));
    ok(ww === 'Watch it free: new ones show in Alerts.', 'website, not one model: the watch in Alerts, no email promise', ww);
    await W.ctx.close();
  }

  console.log('8. the feed alert card is gone');
  {
    const { page, ctx } = await open();
    await page.evaluate(() => window.scrollTo(0, 4000));
    await page.waitForTimeout(400);
    const g = await page.evaluate(() => ({ card: !!document.getElementById('alert-card'), tiles: document.querySelectorAll('#live-grid > .car-tile').length }));
    ok(!g.card && g.tiles > 12, 'no alert card in a long list with nothing picked and no watch', g);
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
