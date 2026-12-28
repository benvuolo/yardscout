/* Browser e2e: MORE PHOTOS OF ONE CAR (docs/app.js, 2026-12-22). Owner: "I
 * don't want it to mess with the flow but if it doesn't then sure." So the
 * first half checks that nothing about opening a car changes:
 *  - the photo box and everything under it sit exactly where they did with
 *    one photo, and the first photo is the same address;
 *  - list cards are the same markup as before;
 *  - a finger moving up or down from the photo scrolls the screen, and a
 *    sideways swipe past the first or last photo goes nowhere (no "back").
 * Then the photos: swipe by touch, one at a time, each named beside the count
 * ("Engine bay 2/10"; the first one is not); only the next one is loaded ahead; the viewer opens on the photo in view, swipes too, says which photo
 * it is, and closing it leaves the car screen on the photo seen last; a
 * redraw keeps the photo; another car starts on its first; a photo the yard's
 * server does not have (its "404" picture, answered with a 200) is never
 * shown and leaves the count; one that failed to load keeps its place;
 * switching the source off in the data takes all of it away.
 * The photo sources are what scraper/junkyard_scraper.py publishes from
 * scraper/photo_sources.json; the cars are docs/data; every image is local.
 * Run: node backend/test/photo_swipe_e2e.mjs   (Playwright pre-installed)
 * ONLY=phone|small|desktop picks one screen; SHOTS=<dir> saves pictures. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '../..'), DOCS = path.join(ROOT, 'docs');
const PHOTO = fs.readFileSync(path.join(HERE, 'fixtures', 'photo_640x480.jpg'));
const SOURCES = JSON.parse(execFileSync('python3', ['-c',
  'import json, junkyard_scraper as js; print(json.dumps(js.published_photo_sources(js.load_photo_sources())))'],
{ cwd: path.join(ROOT, 'scraper'), maxBuffer: 1 << 26 }).toString().trim().split('\n').pop());

/* A plain grey PNG of any size (the yard's no-such-photo picture is one of 259x194). */
function png(w, h) {
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.alloc((w + 1) * h, 160))), chunk('IEND', Buffer.alloc(0))]);
}
const BLANK = png(...SOURCES.pyp.blank);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

let checks = 0; const fails = [];
const ok = (cond, msg, got) => { checks++; if (!cond) { fails.push(msg); console.log(`FAIL  ${msg}${got === undefined ? '' : ' — got ' + JSON.stringify(got)}`); } };
/* A photo's name without the number: "ENGINE_27069002_hood_open.jpg?quality=…" -> "ENGINE", large ones "ENGINE large". */
const short = (u) => { const m = /carbuy\/([A-Z-]+)_\d+_/.exec(u); return m ? m[1] + (u.includes('?') ? '' : ' large') : u; };

const SCREENS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  small: { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, colorScheme: 'dark' },
  desktop: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 },
};
const browser = await chromium.launch();
try {
  for (const [name, cfg] of Object.entries(SCREENS)) {
    if (process.env.ONLY && process.env.ONLY !== name) continue;
    const touch = !!cfg.hasTouch;
    const ctx = await browser.newContext({ ...cfg, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const asked = [], errors = [];
    let blank = () => false, broken = () => false;   // which photo addresses the yard's server lacks / drops
    page.on('pageerror', e => errors.push(String(e)));
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
      const u = route.request().url();
      if (route.request().resourceType() !== 'image') return route.abort();
      if (u.includes('/carbuy/')) asked.push(u);
      if (broken(u)) return route.abort();
      return blank(u) ? route.fulfill({ status: 200, contentType: 'image/png', body: BLANK })
        : route.fulfill({ status: 200, contentType: 'image/jpeg', body: PHOTO });
    });
    // The manifest as the next scan will publish it.
    await page.route(/data\/inv\/manifest\.json/, async (route) => {
      const m = JSON.parse(fs.readFileSync(path.join(DOCS, 'data/inv/manifest.json'), 'utf8'));
      m.photoSources = SOURCES;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m) });
    });
    await page.addInitScript(() => {
      localStorage.setItem('jh_honesty_ack', '1'); localStorage.setItem('jh_zip', '91352');
      localStorage.setItem('jh_zip_coords', JSON.stringify({ '91352': { lat: 34.232, lng: -118.37 } }));
    });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof liveInventory !== 'undefined' && liveInventory.length > 100 && typeof vehicleExtras !== 'undefined' && vehicleExtras && document.querySelector('#live-grid .car-tile'), null, { timeout: 90000 });
    // Six cars with a Pick Your Part photo, and one of another yard's if there is one.
    // None from the list behind them: its tiles have loaded their first photo already.
    const cars = await page.evaluate(() => {
      const pyp = [], nums = {}, list = document.getElementById('live-grid').innerHTML;
      for (const v of liveInventory) {
        const ex = extrasFor(v);
        if (!ex || !/^p\d+$/.test(ex[0] || '') || list.includes(`_${ex[0].slice(1)}_`)) continue;
        pyp.push(vehicleKey(v)); nums[vehicleKey(v)] = ex[0].slice(1);
        if (pyp.length >= 8) break;
      }
      const o = liveInventory.find(v => { const ex = extrasFor(v), i = ex && ex[0] ? photoInfo(ex[0]) : null; return i && i.key !== 'pyp' && !i.heavy; });
      return { pyp, nums, other: o ? vehicleKey(o) : null };
    });
    ok(cars.pyp.length >= 8, `${name}: eight cars with a Pick Your Part photo in docs/data near 91352`, cars.pyp.length);
    const [A, B, C, D, E, F, G, H] = cars.pyp;
    // The photos asked for of one car (the list behind it loads its tiles' own).
    const askedOf = (key) => asked.filter(u => u.includes(`_${cars.nums[key]}_`)).map(short);

    const state = () => page.evaluate(() => {
      const s = document.querySelector('#car-detail .photo-strip'); if (!s) return null;
      const t = s.querySelector('.ps-track'), slides = [...s.querySelectorAll('.ps-slide')], cur = slides[Math.round(t.scrollLeft / t.clientWidth)];
      const img = cur && cur.querySelector('img'), said = s.querySelector('.ps-count').textContent;   // "1/10", "Engine bay 2/10"
      return { count: said.replace(/^.* /, ''), named: said.replace(/ ?\d+\/\d+$/, ''), n: slides.length, left: t.scrollLeft, w: t.clientWidth, shot: cur && cur.dataset.shot,
        shown: !!(img && img.complete && img.naturalWidth), size: img && img.naturalWidth + 'x' + img.naturalHeight, label: cur && cur.getAttribute('aria-label'),
        exposed: slides.filter(x => x.getAttribute('aria-hidden') !== 'true').length, tabbable: slides.filter(x => x.tabIndex === 0).length,
        one: s.classList.contains('ps-one'), failed: s.classList.contains('photo-failed'), blanks: s.querySelectorAll('.ps-blank').length };
    });
    const viewer = () => page.evaluate(() => {
      const el = document.getElementById('photo-viewer'), s = el.querySelector('.pv-strip');
      if (!el.classList.contains('open')) return null;
      const t = s && s.querySelector('.ps-track'), cur = s && [...s.querySelectorAll('.ps-slide')][Math.round(t.scrollLeft / t.clientWidth)];
      return { strip: !!s, single: !document.getElementById('photo-viewer-img').hidden, words: el.querySelector('.pv-credit').textContent, shot: cur && cur.dataset.shot,
        large: !!(cur && cur.querySelectorAll('img')[1].naturalWidth), removal: decodeURIComponent(el.querySelector('.pv-remove').href), note: getComputedStyle(el.querySelector('.pv-fail-note')).display };
    });
    const settle = (ms = 450) => page.waitForTimeout(ms);
    const open = async (key) => { asked.length = 0; await page.evaluate(k => openCarDetail(k), key); await settle(); };
    const closeCar = async () => { await page.evaluate(() => closeCarDetail()); await settle(300); };
    /* The photos have stopped moving: no strip changed for 15 frames. A fixed
     * wait was too short on a busy machine (2026-12-23: a swipe read half way). */
    const rest = () => page.evaluate(() => new Promise(done => {
      const at = () => [...document.querySelectorAll('.ps-track')].map(t => t.scrollLeft).join(), t0 = performance.now();
      let last = at(), n = 0;
      const look = () => { const now = at(); n = now === last ? n + 1 : 0; last = now; if (n >= 15 || performance.now() - t0 > 5000) done(); else requestAnimationFrame(look); };
      requestAnimationFrame(look);
    }));
    /* A finger: touch start, moves, touch end, through the browser's own
     * gesture code (synthesizeScrollGesture scrolls nothing in headless). A
     * hard flick is a long move in few steps. */
    const cdp = touch ? await ctx.newCDPSession(page) : null;
    const swipe = async (sel, dx, dy, hard) => {
      const b = await page.locator(sel).boundingBox(), n = hard ? 4 : 10;
      const x0 = b.x + b.width * (dx < 0 ? 0.9 : dx > 0 ? 0.1 : 0.5), y0 = b.y + b.height * (dy < 0 ? 0.9 : 0.5);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
      for (let i = 1; i <= n; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + dx * i / n, y: y0 + dy * i / n }] }); await page.waitForTimeout(hard ? 6 : 16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settle(500); await rest();
    };
    const STRIP = '#car-detail .photo-strip', W = cfg.viewport.width;
    /* One photo along: past the middle of the photo, so a swipe that a busy machine makes slow does not snap back; and well
     * short of its far edge. (The hard flick used to pull it 80% across: the browser's first bit of momentum then ends a
     * pixel before or behind the next photo, and from behind it the flick goes one further.) */
    const NEXT = -Math.round(W * 0.6);

    // --- nothing about opening a car changes ----------------------------------
    const rects = () => page.evaluate(() => {
      const r = (q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(x => Math.round(x * 10) / 10); };
      const im = document.querySelector('#car-detail .cd-photo img');
      return { photo: r('#car-detail .cd-photo'), eyebrow: r('#car-detail .eyebrow'), name: r('#car-detail-title'), locator: r('#car-detail .locator'), worth: r('#car-detail .worth'), actions: r('#car-detail-actions'),
        credit: r('#car-detail .photo-credit'), height: document.getElementById('car-detail-body').scrollHeight, src: im.currentSrc, wide: document.getElementById('car-detail-scroll').scrollWidth <= document.getElementById('car-detail-scroll').clientWidth };
    });
    const grid = () => page.evaluate(() => { renderLive(); return [...document.querySelectorAll('#live-grid .car-tile')].slice(0, 12).map(t => t.outerHTML.replace(/ data-blank="\d+x\d+"/g, '')).join('\n'); });
    await page.evaluate((s) => { window.__with = s; window.__one = JSON.parse(JSON.stringify(s)); delete window.__one.pyp.blank; for (const p of window.__one.pyp.patterns) { delete p.more; delete p.label; } setPublishedPhotoSources(window.__one); }, SOURCES);
    const gridOne = await grid();
    await open(A);
    ok(await page.evaluate(() => !!document.querySelector('#car-detail button.cd-photo') && !document.querySelector('#car-detail .photo-strip')), `${name}: today's data (one photo) draws today's box`);
    const before = await rects();
    await closeCar();
    await page.evaluate(() => setPublishedPhotoSources(window.__with));
    const gridMany = await grid();
    ok(gridOne === gridMany && gridOne.length > 1000, `${name}: list cards are the same with ten photos`);
    await open(A);
    const after = await rects();
    ok(JSON.stringify(before) === JSON.stringify(after), `${name}: the photo box, the name, the yard, the parts and the buttons sit where they did, on the same first photo`, { before, after });
    let s = await state();
    ok(s && s.count === '1/10' && !s.named && s.n === 10 && s.left === 0 && s.shown, `${name}: ten photos, on the first`, s);
    ok(JSON.stringify(askedOf(A)) === JSON.stringify(['ENGINE']), `${name}: beyond the first photo (already here) only the next one is loaded`, askedOf(A));
    ok(s.exposed === 1 && s.tabbable === 1 && /^View photo 1 of 10 of the \d{4} .+: front left$/.test(s.label), `${name}: one photo for a screen reader, named`, s);
    // The count and the credit are on top of the photo and clear of the watermark corner (bottom right).
    const marks = await page.evaluate(() => {
      const strip = document.querySelector('#car-detail .photo-strip'), b = strip.getBoundingClientRect(), out = {};
      for (const q of ['.ps-count', '.photo-credit']) {
        const e = strip.querySelector(q); e.style.pointerEvents = 'auto';
        const r = e.getBoundingClientRect();
        out[q] = { top: [[r.left + 4, r.top + r.height / 2], [r.right - 4, r.top + r.height / 2]].every(([x, y]) => document.elementFromPoint(x, y) === e), inside: r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom, corner: r.right > b.right - 20 && r.bottom > b.bottom - 20 };
        e.style.pointerEvents = '';
      }
      return out;
    });
    ok(Object.values(marks).every(m => m.top && m.inside && !m.corner), `${name}: the count and the credit show whole, away from the watermark`, marks);

    if (touch) {
      await swipe(STRIP, 0, -180);
      let y = await page.evaluate(() => document.getElementById('car-detail-scroll').scrollTop);
      s = await state();
      ok(y > 100 && s.left === 0 && s.count === '1/10', `${name}: a finger going up from the photo scrolls the screen, not the photos`, { y, s });
      await page.evaluate(() => { document.getElementById('car-detail-scroll').scrollTop = 0; });
      const hist = await page.evaluate(() => history.length);
      await swipe(STRIP, Math.round(W * 0.5), 0);
      s = await state();
      ok(s && s.count === '1/10' && s.left === 0 && await page.evaluate((k) => carDetailKey === k && document.querySelector('#car-detail.open') !== null, A), `${name}: swiping back on the first photo stays there (the car stays open)`, s);

      // --- the photos -----------------------------------------------------------
      asked.length = 0;
      await swipe(STRIP, NEXT, 0);
      s = await state();
      ok(s.count === '2/10' && s.named === 'Engine bay' && s.left === s.w && s.shown && /ENGINE_/.test(s.shot) && /2 of 10 .*: engine bay$/.test(s.label) && s.exposed === 1, `${name}: a swipe shows the engine bay`, s);
      ok(JSON.stringify(askedOf(A)) === JSON.stringify(['INTERIOR']), `${name}: and loads one more photo`, askedOf(A));
      await swipe(STRIP, NEXT, 0, true);
      s = await state();
      ok(s.count === '3/10' && s.left === 2 * s.w, `${name}: a hard flick still moves one photo`, s);
      ok(await page.evaluate(() => [...document.querySelectorAll('#car-detail .ps-slide')].every(x => getComputedStyle(x).scrollSnapStop === 'always')), `${name}: every photo is a stop, however hard the flick`);
      ok(await page.evaluate(() => document.getElementById('car-detail-scroll').scrollTop) === 0 && await page.evaluate(() => history.length) === hist, `${name}: swiping moved nothing else`);
    } else {
      // --- a mouse: arrows and keys ----------------------------------------------
      const nav = () => page.evaluate(() => ['.ps-prev', '.ps-next'].map(q => { const e = document.querySelector('#car-detail ' + q), c = getComputedStyle(e), r = e.getBoundingClientRect(); return { seen: c.opacity !== '0' && r.width >= 44 && r.height >= 44, off: e.getAttribute('aria-disabled') }; }));
      let nv = await nav();
      ok(!nv[0].seen && nv[0].off === 'true' && nv[1].seen && nv[1].off === 'false', `${name}: on the first photo only the "next" arrow shows`, nv);
      await page.click(`${STRIP} .ps-next`);
      await settle(700);
      s = await state();
      ok(s.count === '2/10' && s.named === 'Engine bay' && s.shown && !(await viewer()), `${name}: the arrow shows the engine bay, not the viewer`, s);
      nv = await nav();
      ok(nv[0].seen && nv[1].seen, `${name}: then both arrows show`, nv);
      await page.click(`${STRIP} .ps-prev`); await settle(700);
      await page.click(`${STRIP} .ps-next`); await page.click(`${STRIP} .ps-next`); await settle(900);
      s = await state();
      ok(s.count === '3/10', `${name}: two quick presses move two photos`, s);
      await page.evaluate(() => document.querySelector('#car-detail .ps-slide:not([aria-hidden])').focus());
      await page.keyboard.press('ArrowLeft'); await settle(700);
      s = await state();
      ok(s.count === '2/10' && await page.evaluate(() => document.activeElement === document.querySelector('#car-detail .ps-slide:not([aria-hidden])')), `${name}: an arrow key moves one photo and the focus goes with it`, s);
      await page.keyboard.press('ArrowRight'); await settle(700);
    }

    // --- the viewer -------------------------------------------------------------
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/swipe-car-${name}.png` });
    asked.length = 0;
    const box = await page.locator(STRIP).boundingBox();
    if (touch) await page.touchscreen.tap(box.x + 60, box.y + box.height - 8); else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);   // on the credit, on a phone
    await settle(700);
    let v = await viewer();
    ok(v && v.strip && !v.single && v.words === 'Photo: LKQ Pick Your Part · Interior, 3 of 10' && v.large && /INTERIOR_/.test(v.shot), `${name}: a tap opens the viewer on the photo in view, large, named`, v);
    ok(v && /Photo: https:\/\/cdn\.pypapps\.com\/carbuy\/INTERIOR_\d+_interior\.jpg\n/.test(v.removal), `${name}: "Request removal" names that photo`, v && v.removal);
    ok(JSON.stringify(askedOf(A)) === JSON.stringify(['INTERIOR large', 'CAR-FRONT-RIGHT large']) || JSON.stringify(askedOf(A)) === JSON.stringify(['INTERIOR large', 'CAR-FRONT-RIGHT', 'CAR-FRONT-RIGHT large']), `${name}: the viewer loads this photo and the next`, askedOf(A));
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/swipe-viewer-${name}.png` });
    if (touch) await swipe('#photo-viewer .pv-img', NEXT, 0); else { await page.keyboard.press('ArrowRight'); await settle(700); }
    v = await viewer();
    ok(v && v.words === 'Photo: LKQ Pick Your Part · Front right, 4 of 10' && v.large && v.note === 'none' && /CAR-FRONT-RIGHT_\d+_front_right_corner\.jpg\n/.test(v.removal), `${name}: the viewer goes on to the next photo`, v);
    await page.goBack(); await settle();
    s = await state();
    ok(!(await viewer()) && s && s.count === '4/10' && s.named === 'Front right' && s.left === 3 * s.w && await page.evaluate((k) => carDetailKey === k, A), `${name}: back closes the viewer only; the car screen is on the photo seen last`, s);

    // --- a redraw keeps the photo, another car starts over ------------------------
    await page.evaluate(() => renderCarDetail()); await settle();
    s = await state();
    ok(s.count === '4/10' && s.named === 'Front right' && s.left === 3 * s.w && s.shown, `${name}: the screen drawn again stays on the same photo`, s);
    asked.length = 0;
    await page.evaluate(k => openCarDetail(k), B); await settle();
    ok(JSON.stringify(askedOf(B)) === JSON.stringify(['CAR-FRONT-LEFT', 'ENGINE']), `${name}: a car not seen before loads two photos, not ten`, askedOf(B));
    s = await state();
    ok(s.count === '1/10' && s.left === 0 && /FRONT-LEFT/.test(s.shot), `${name}: another car opens on its first photo`, s);
    // To the last photo; past it nothing happens.
    const go = touch ? () => page.evaluate(() => stripGo(document.querySelector('#car-detail .photo-strip'), 1)) : () => page.click(`${STRIP} .ps-next`);
    for (let i = 0; i < 9; i++) { await go(); await settle(560); }
    s = await state();
    ok(s.count === '10/10' && s.named === 'Front' && s.left === 9 * s.w && s.shown, `${name}: all ten photos`, s);
    if (touch) await swipe(STRIP, NEXT, 0);
    s = await state();
    ok(s.count === '10/10' && await page.evaluate((k) => carDetailKey === k, B), `${name}: swiping past the last photo stays there`, s);
    await closeCar();

    // --- photos the yard's server does not have -------------------------------------
    blank = (u) => /\/ENGINE_/.test(u);
    await open(C); await settle(500);
    s = await state();
    ok(s.count === '1/9' && s.n === 9 && s.blanks === 0, `${name}: no engine photo: nine photos, before the person swipes`, s);
    if (touch) await swipe(STRIP, NEXT, 0); else { await go(); await settle(700); }
    s = await state();
    ok(s.count === '2/9' && /INTERIOR_/.test(s.shot) && s.size === '640x480', `${name}: and the next photo is the interior`, s);
    await closeCar();
    blank = (u) => !/CAR-FRONT-LEFT_/.test(u);
    await open(D); await settle(900);
    s = await state();
    ok(s.n === 1 && s.one && s.shown && await page.evaluate(() => [...document.querySelectorAll('#car-detail .ps-count, #car-detail .ps-nav')].every(e => getComputedStyle(e).display === 'none')), `${name}: only the first photo exists: it looks like a car with one photo`, s);
    await page.click(`${STRIP} .ps-slide`); await settle();
    v = await viewer();
    ok(v && v.words === 'Photo: LKQ Pick Your Part', `${name}: and the viewer opens it`, v);
    await page.goBack(); await settle();
    await closeCar();
    blank = (u) => /CAR-FRONT-LEFT_/.test(u);
    await open(E); await settle(500);
    s = await state();
    ok(s.count === '1/9' && /ENGINE_/.test(s.shot) && s.shown && s.size === '640x480', `${name}: no first photo: the next one takes its place`, s);
    await closeCar();
    blank = () => true;
    await open(F); await settle(1600);
    s = await state();
    const hf = await page.evaluate(() => document.querySelector('#car-detail .cd-photo').getBoundingClientRect().height);
    ok(s.failed && s.n === 0 && Math.abs(hf - before.photo[3]) < 0.6, `${name}: none of them exist: the empty box, same size`, { s, hf });
    await closeCar();
    // On a list card the "404" picture counts as a photo that failed.
    const card = await page.evaluate(async (k) => {
      const v = liveInventory.find(x => vehicleKey(x) === k), d = document.createElement('div');
      d.innerHTML = tilePhotoHtml(v, k); document.body.prepend(d); d.scrollIntoView();
      await new Promise(r => setTimeout(r, 700));
      const b = d.querySelector('.photo-box'), out = { failed: b.classList.contains('photo-failed'), shown: getComputedStyle(b.querySelector('img')).display !== 'none' };
      d.remove(); return out;
    }, G);
    ok(card.failed && !card.shown, `${name}: a list card never shows the "404" picture`, card);
    blank = () => false;

    // --- a photo that did not load -----------------------------------------------------
    broken = (u) => /\/ENGINE_/.test(u);
    await open(H); await settle(300);
    s = await state();
    ok(s.count === '1/10' && s.n === 10, `${name}: a photo that failed to load keeps its place`, s);
    broken = () => false; asked.length = 0;
    if (touch) await swipe(STRIP, NEXT, 0); else { await go(); await settle(700); }
    s = await state();
    ok(s.count === '2/10' && s.shown && askedOf(H).includes('ENGINE'), `${name}: and is asked for again when the person gets there`, { s, asked: askedOf(H) });

    // --- the switch, and other yards --------------------------------------------------
    await page.evaluate(() => { setPublishedPhotoSources({}); renderCarDetail(); });
    ok(await page.evaluate(() => !document.querySelector('#car-detail .photo-strip, #car-detail .cd-photo img')), `${name}: the source switched off in the data: no photo left`);
    await page.evaluate(() => setPublishedPhotoSources(window.__with));
    if (cars.other) {
      await open(cars.other);
      ok(await page.evaluate(() => !!document.querySelector('#car-detail button.cd-photo') && !document.querySelector('#car-detail .photo-strip')), `${name}: another yard's car has its one photo as before`);
      await page.click('#car-detail .cd-photo'); await settle();
      v = await viewer();
      ok(v && v.single && !v.strip, `${name}: and its viewer is the same as before`, v);
      await page.goBack(); await settle();
    } else console.log(`${name}: no other yard's photo near 91352 in docs/data (that check skipped)`);
    ok(errors.length === 0, `${name}: no script errors`, errors);
    console.log(`${name}: done`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${checks} checks; ${fails.length} failed`);
console.log(fails.length ? 'FAILED' : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
