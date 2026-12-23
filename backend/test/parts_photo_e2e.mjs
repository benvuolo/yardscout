/* Browser e2e: THE PHOTO THAT SHOWS THE PART (docs/app.js, 2026-12-23), the
 * donor cards of the Parts tab. The cars and the parts data are docs/data, the
 * photo sources what the scraper publishes from scraper/photo_sources.json;
 * every image is local. A real fit search (2006 Honda Civic near Los Angeles):
 *  - a part a photo shows: every donor card with several photos shows that
 *    one, named in the corner and for a screen reader, one photo per card and
 *    the car's own not loaded; every other card is the card it was
 *  - a part no photo shows: every card is the card it was, no note
 *  - the note about the photos' age stands above the list only when it applies
 *  - the box is the size it was, the name is whole, on top of the photo, and
 *    clear of the credit and of the yard's watermark (bottom right)
 *  - on a wide screen the photo stands beside the words (it filled the page
 *    until 2026-12-23); a car with no photo keeps its slim band on top
 *  - a tap opens the viewer on that photo and Back leaves the list; Details
 *    opens the car screen on it (this photo and the next loaded, no third),
 *    and a car opened from anywhere else starts on its first photo
 *  - a photo the yard's server does not have, or that does not load: the
 *    car's own, with no name; both missing: the paint, as before
 *  - the photo data arriving after the search; the source switched off
 * Run: node backend/test/parts_photo_e2e.mjs   (Playwright pre-installed)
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
const ok = (cond, msg, got) => { checks++; if (!cond) { fails.push(msg); console.log(`FAIL  ${msg}${got === undefined ? '' : ' — got ' + JSON.stringify(got).slice(0, 700)}`); } };
/* A photo's name without the number: "…/carbuy/ENGINE_27069002_hood_open.jpg?quality=…" -> "ENGINE", large ones "ENGINE large". */
const short = (u) => { const m = /\/([A-Z-]+)_\d+_/.exec(u); return m ? m[1] + (u.includes('?') ? '' : ' large') : u; };

const SCREENS = {
  phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
  small: { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, colorScheme: 'dark' },
  desktop: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 },
};
const PARTS = { 'front-seats': ['Interior', 'INTERIOR'], 'tail-lights': ['Rear', 'CAR-BACK'], headlights: ['Front', 'CAR-FRONT'], wheels: ['Left side', 'CAR-LEFT'] };
const NOTE = 'Photos show the car as it was listed, not as it is today.';

const browser = await chromium.launch();
try {
  await Promise.all(Object.entries(SCREENS).filter(([n]) => !process.env.ONLY || process.env.ONLY === n).map(async ([name, cfg]) => {
    const ctx = await browser.newContext({ ...cfg, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const asked = [], errors = [];
    let blank = () => false, broken = () => false;   // which photo addresses the yard's server lacks / drops
    page.on('pageerror', e => errors.push(String(e)));
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => {
      const u = route.request().url();
      if (route.request().resourceType() !== 'image') return route.abort();
      if (u.includes('cdn.pypapps.com')) asked.push(u);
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
      navigator.sendBeacon = () => true;
      localStorage.setItem('jh_honesty_ack', '1'); localStorage.setItem('jh_zip', '90012');
      localStorage.setItem('jh_zip_coords', JSON.stringify({ '90012': { lat: 34.06, lng: -118.24 } }));
    });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof liveInventory !== 'undefined' && liveInventory.length > 100 && typeof vehicleExtras !== 'undefined' && vehicleExtras, null, { timeout: 90000 });
    await page.click(".tab[data-tab='parts']");
    await page.evaluate(() => (typeof interchangeData !== 'undefined' && interchangeData) || loadInterchange());
    await page.waitForFunction(() => typeof interchangeData !== 'undefined' && interchangeData, null, { timeout: 60000 });
    const settle = (ms = 400) => page.waitForTimeout(ms);
    /* Search for a part; back once its own data file (docs/data/oem) is in and the list is drawn. */
    const pick = async (cat) => {
      await page.evaluate((cat) => { document.getElementById('pf-results').innerHTML = ''; pfCat = interchangeData.categories.find(c => c.id === cat); pfPartInput.value = pfCat.label; pfRunSearch(); }, cat);
      await page.waitForFunction((cat) => { const z = interchangeData.oemLazy; return (!(z && z.cats && z.cats[cat]) || pfOemLazyData[cat]) && document.querySelector('#pf-results .pf-row-card'); }, cat, { timeout: 30000 });
      await page.waitForTimeout(150);
    };
    await page.selectOption('#pf-year', '2006');
    await page.selectOption('#pf-make', 'Honda');
    await page.waitForFunction(() => [...document.getElementById('pf-model').options].some(o => o.value === 'Civic'), null, { timeout: 10000 });
    await page.selectOption('#pf-model', 'Civic');

    /* Every donor card: what it shows, and whether it is the card it was
     * without this feature (cardPhotoHtml with no photo picked). */
    const cards = () => page.evaluate(() => {
      const by = new Map(liveInventory.map(v => [vehicleKey(v), v]));
      const plain = (h) => h.replace(/ class="photo-box[^"]*"/, '').replace(/ style="background-image[^"]*"/g, '').replace(/ data-(own|direct)="[^"]*"/g, '');
      const norm = (h) => { const d = document.createElement('div'); d.innerHTML = h; return plain(d.innerHTML); };
      return [...document.querySelectorAll('#pf-results .pf-row-card')].map(c => {
        const v = by.get(c.dataset.vkey), ex = extrasFor(v), code = ex && ex[0] || '', info = code ? photoInfo(code) : null, b = c.querySelector('.photo-box'), i = b.querySelector('img'), n = b.querySelector('.ph-name');
        return { key: c.dataset.vkey, many: !!info && photoShots(code, info).length > 1, src: i ? i.getAttribute('src') : '', name: n ? n.textContent : '', shot: b.dataset.shot || '', aria: b.getAttribute('aria-label') || '',
          as: norm(b.outerHTML) === norm(cardPhotoHtml(v, c.dataset.vkey)), title: `${v.year} ${v.make} ${v.model}` };
      });
    });
    const note = () => page.evaluate(() => document.querySelector('#pf-results .pf-results-head').textContent);
    const NAMED = '#pf-results .pf-row-card:has(.ph-name)';

    // --- a part no photo shows -----------------------------------------------------
    await pick('heater-core');
    let L = await cards();
    const nMany = L.filter(c => c.many).length;
    ok(L.length >= 20 && nMany >= 10 && L.some(c => !c.many), `${name}: donors with several photos and with one`, { n: L.length, nMany });
    ok(L.every(c => c.as && !c.name && !c.shot), `${name}: heater core: every card as it was`, L.find(c => !c.as || c.name));
    ok(!(await note()).includes('Photos show'), `${name}: heater core: no note`);
    const heights = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#pf-results .pf-row-card')].map(c => { const b = c.querySelector('.photo-box').getBoundingClientRect(); return [c.dataset.vkey, [Math.round(b.width), Math.round(b.height)].join('x')]; })));
    const h0 = await heights();

    // --- a part a photo shows --------------------------------------------------------
    for (const [cat, [label, file]] of Object.entries(PARTS)) {
      await pick(cat);
      L = await cards();
      const M = L.filter(c => c.many), bad = M.filter(c => c.name !== label || short(c.src) !== file || c.shot !== c.src || c.aria !== `View photo of the ${c.title}: ${label.toLowerCase()}`);
      ok(M.length >= 10 && !bad.length, `${name}: ${cat}: every donor with several photos shows "${label}"`, { n: M.length, bad: bad[0] });
      ok(L.filter(c => !c.many).every(c => c.as && !c.name), `${name}: ${cat}: the other cards as they were`, L.find(c => !c.many && !c.as));
      ok((await note()).endsWith(`may be picked over. ${NOTE}`), `${name}: ${cat}: the note about the photos' age`, (await note()).slice(-120));
    }
    await pick('front-seats');
    const h1 = await heights(), same = Object.keys(h1).filter(k => h0[k]);
    ok(same.length >= 20 && same.every(k => h0[k] === h1[k]), `${name}: the photo box is the size it was`, same.filter(k => h0[k] !== h1[k]).slice(0, 3).map(k => [k, h0[k], h1[k]]));
    // One photo per card, and never the car's own beside it.
    asked.length = 0;
    await page.evaluate(async () => { for (const c of [...document.querySelectorAll('#pf-results .pf-row-card:has(.ph-name)')].slice(0, 6)) { c.scrollIntoView(); await new Promise(r => setTimeout(r, 120)); } });
    await settle(500);
    ok(asked.every(u => short(u) === 'INTERIOR') && new Set(asked).size === asked.length, `${name}: only the interiors are loaded, each once`, asked.map(short));
    // The name: whole, on top of the photo, clear of the credit and the watermark corner.
    const first = page.locator(NAMED).first();
    await first.scrollIntoViewIfNeeded(); await settle();
    const marks = await first.evaluate((c) => {
      const b = c.querySelector('.photo-box'), B = b.getBoundingClientRect(), n = b.querySelector('.ph-name'), cr = b.querySelector('.photo-credit');
      b.scrollIntoView({ block: 'center' });
      const box = b.getBoundingClientRect(), r = n.getBoundingClientRect(), q = cr.getBoundingClientRect(), img = b.querySelector('img');
      n.style.pointerEvents = 'auto';
      const top = [[r.left + 5, r.top + r.height / 2], [r.right - 5, r.top + r.height / 2]].every(([x, y]) => document.elementFromPoint(x, y) === n);
      n.style.pointerEvents = '';
      return { top, inside: r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom, whole: n.scrollWidth <= n.clientWidth, credit: r.bottom < q.top || r.left > q.right,
        corner: r.bottom > box.bottom - 40, loaded: img.naturalWidth === 640, filled: b.classList.contains('ph-filled'), taps: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('.photo-box') === b, h: B.height };
    });
    ok(marks.top && marks.inside && marks.whole && marks.credit && !marks.corner && marks.loaded && marks.taps, `${name}: the name shows whole on the photo, clear of the credit and the watermark; a tap on it is a tap on the photo`, marks);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${name}: nothing sticks out sideways`);
    // A wide screen has the photo beside the words, never as wide as the page; a card with no photo keeps its band on top.
    const lay = await page.evaluate(() => {
      const one = (sel) => { const c = document.querySelector(sel); if (!c) return null; const R = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) }; };
        return { card: R(c), photo: R(c.querySelector('.photo-box')), words: [...c.children].slice(1).map(R) }; };
      const holder = document.querySelector('#pf-results .pf-row-card:has(.ph-name)'), v = liveInventory.find(x => vehicleKey(x) === holder.dataset.vkey), was = holder.outerHTML, out = { photo: one('#pf-results .pf-row-card:has(.ph-name)') };
      holder.querySelector('.photo-box').outerHTML = bandBoxHtml(v, extrasFor(v), 'card-photo');
      out.band = one(`#pf-results .pf-row-card[data-vkey="${holder.dataset.vkey}"]`);
      document.querySelector(`#pf-results .pf-row-card[data-vkey="${holder.dataset.vkey}"]`).outerHTML = was;
      return out;
    });
    const wide = cfg.viewport.width >= 700, { photo: P, band: Q } = lay;
    ok(wide ? P.photo.r - P.photo.l <= 384 && P.words.every(w => w.l > P.photo.r && w.r < P.card.r && w.b < P.card.b) && P.photo.b < P.card.b
      : P.photo.b - P.photo.t <= 192 && P.photo.r - P.photo.l >= P.card.r - P.card.l - 3 && P.words.every(w => w.t >= P.photo.b), `${name}: the photo ${wide ? 'beside' : 'above'} the words`, P);
    ok(Q.photo.r - Q.photo.l >= Q.card.r - Q.card.l - 3 && Q.photo.b - Q.photo.t <= 44 && Q.words.every(w => w.t >= Q.photo.b && w.l > Q.card.l && w.r < Q.card.r), `${name}: no photo: a slim band over the words`, Q);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/parts-photo-${name}.png` });

    // --- tap: the viewer; Details: the car screen ---------------------------------------
    const key = await first.getAttribute('data-vkey'), y0 = await page.evaluate(() => scrollY);
    await first.locator('.photo-box').click(); await settle(600);
    const words = () => page.evaluate(() => { const el = document.getElementById('photo-viewer'); return el.classList.contains('open') ? el.querySelector('.pv-credit').textContent : null; });
    ok(await words() === 'Photo: LKQ Pick Your Part · Interior, 3 of 10', `${name}: a tap opens the viewer on the interior`, await words());
    await page.goBack();
    // A busy computer closes the viewer later than an idle one: wait for the end state, then say what was found.
    let back = null;
    for (let i = 0; i < 30; i++) {
      await settle(100);
      back = await page.evaluate(() => ({ viewer: document.getElementById('photo-viewer').classList.contains('open'), car: !!document.querySelector('#car-detail.open'), tab: document.getElementById('tab-parts').classList.contains('active'), y: scrollY }));
      if (!back.viewer && !back.car && back.tab && Math.abs(back.y - y0) < 3) break;
    }
    ok(!back.viewer && !back.car && back.tab && Math.abs(back.y - y0) < 3, `${name}: Back leaves the list where it was`, { ...back, before: y0 });
    const strip = () => page.evaluate(() => { const s = document.querySelector('#car-detail .photo-strip'); if (!s) return null; const c = s._cur, i = c.querySelector('img'); return { said: s.querySelector('.ps-count').textContent, shot: c.dataset.shot, aria: c.getAttribute('aria-label'), shown: i.complete && i.naturalWidth > 0, exposed: s.querySelectorAll('.ps-slide:not([aria-hidden])').length, tab: s.querySelectorAll('.ps-slide[tabindex="0"], .ps-slide:not([tabindex])').length }; });
    asked.length = 0;
    await first.locator('.car-open').click(); await settle(800);
    let s = await strip();
    ok(s && s.said === 'Interior 3/10' && short(s.shot) === 'INTERIOR' && s.shown && / 3 of 10 .*: interior$/.test(s.aria) && s.exposed === 1 && s.tab === 1, `${name}: Details opens the car screen on the interior`, s);
    const num = /_(\d+)_/.exec(s.shot)[1], own = [...new Set(asked.filter(u => u.includes(`_${num}_`)).map(short))];
    ok(own.every(x => ['INTERIOR', 'CAR-FRONT-RIGHT'].includes(x)), `${name}: this photo and the next are loaded, no other`, own);
    await page.evaluate(() => stripGo(document.querySelector('#car-detail .photo-strip'), -1)); await settle(700);
    s = await strip();
    ok(s.said === 'Engine bay 2/10' && s.shown, `${name}: back one: the engine bay`, s);
    await page.evaluate(() => stripGo(document.querySelector('#car-detail .photo-strip'), -1)); await settle(700);
    s = await strip();
    ok(s.said === '1/10' && short(s.shot) === 'CAR-FRONT-LEFT' && s.shown, `${name}: and the first photo, unnamed`, s);
    await page.goBack(); await settle();
    ok(await page.evaluate((k) => !document.querySelector('#car-detail.open') && document.activeElement && document.activeElement.closest('.pf-row-card').dataset.vkey === k, key), `${name}: closing it goes back to the card`);
    await page.evaluate((k) => openCarDetail(k), key); await settle(500);
    s = await strip();
    ok(s.said === '1/10' && short(s.shot) === 'CAR-FRONT-LEFT', `${name}: the same car opened from elsewhere starts on its first photo`, s);
    await page.goBack(); await settle();

    // --- the yard's server does not have the photo, or it does not load ----------------------
    const at = async (sel, i) => { const c = page.locator(sel).nth(i); await c.evaluate(e => e.scrollIntoView({ block: 'center' })); await settle(600); return c.evaluate(e => { const b = e.querySelector('.photo-box'), m = b.querySelector('img'); return { key: e.dataset.vkey, src: m.getAttribute('src'), size: m.naturalWidth, name: !!b.querySelector('.ph-name'), shot: b.dataset.shot, aria: b.getAttribute('aria-label'), failed: b.classList.contains('photo-failed'), paint: !!b.querySelector('.nb') }; }); };
    // Cards far down the list and far from each other: nothing of them is loaded yet.
    await page.evaluate(() => scrollTo(0, 0));
    await pick('tail-lights');
    blank = (u) => /CAR-BACK_/.test(u);
    const manyKeys = (await cards()).filter(c => c.many).map(c => c.key), [none, lost, dark] = [0.4, 0.65, 0.9].map(x => manyKeys[Math.floor(manyKeys.length * x)]);
    const card = (k) => `#pf-results .pf-row-card[data-vkey="${k}"]`;
    let c = await at(card(none), 0);
    ok(short(c.src) === 'CAR-FRONT-LEFT' && c.size === 640 && !c.name && !c.shot && !c.failed && !/: /.test(c.aria), `${name}: no rear photo on the yard's server: the car's own, unnamed`, c);
    asked.length = 0;
    await pick('tail-lights'); c = await at(card(none), 0);
    ok(short(c.src) === 'CAR-FRONT-LEFT' && !c.name && !asked.some(u => short(u) === 'CAR-BACK' && u.includes(`_${/_(\d+)_/.exec(c.src)[1]}_`)), `${name}: and it is not asked for again`, { c, asked: asked.map(short) });
    await page.locator(card(none)).locator('.car-open').click(); await settle(600);
    s = await strip();
    ok(s.said === '1/9' && short(s.shot) === 'CAR-FRONT-LEFT', `${name}: Details then opens on the first of nine`, s);
    await page.goBack(); await settle();
    blank = () => false;
    await pick('headlights');
    broken = (u) => /CAR-FRONT_/.test(u);
    c = await at(card(lost), 0);
    ok(short(c.src) === 'CAR-FRONT-LEFT' && c.size === 640 && !c.name && !c.failed, `${name}: a photo that does not load: the car's own`, c);
    broken = () => true;
    c = await at(card(dark), 0);
    ok(c.failed && !c.name && c.paint, `${name}: neither loads: the paint, as before`, c);
    broken = () => false;

    // --- the photo data after the search; the source switched off -------------------------------
    await page.evaluate(() => { window.__ex = vehicleExtras; vehicleExtras = null; });
    await pick('front-seats');
    ok(await page.evaluate(() => document.querySelectorAll('#pf-results .photo-box[data-pending]').length > 10 && !document.querySelector('#pf-results .ph-name')) && !(await note()).includes('Photos show'), `${name}: before the photo data: plain slots, no note`);
    await page.evaluate(() => { vehicleExtras = window.__ex; hydratePhotos(); });
    L = await cards();
    ok(L.filter(x => x.many).length >= 10 && L.filter(x => x.many).every(x => x.name === 'Interior' && short(x.src) === 'INTERIOR') && (await note()).endsWith(NOTE), `${name}: when it arrives: the interiors and the note`, L.find(x => x.many && !x.name));
    await page.evaluate((src) => { const one = JSON.parse(JSON.stringify(src)); for (const p of one.pyp.patterns) { delete p.more; delete p.label; } setPublishedPhotoSources(one); pfRunSearch(); }, SOURCES);
    L = await cards();
    ok(L.every(x => x.as && !x.name) && !(await note()).includes('Photos show'), `${name}: a source with one photo per car: the cards as they were`, L.find(x => !x.as));
    await page.evaluate(() => { setPublishedPhotoSources({}); pfRunSearch(); });
    ok(await page.evaluate(() => !document.querySelector('#pf-results .photo-box img, #pf-results .ph-name')), `${name}: photos switched off in the data: none`);
    ok(errors.length === 0, `${name}: no script errors`, errors);
    console.log(`${name}: done, ${nMany} of ${Object.keys(h0).length} donors with several photos`);
    await ctx.close();
  }));
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${checks} checks; ${fails.length} failed`);
console.log(fails.length ? 'FAILED' : 'ALL PASS');
process.exit(fails.length ? 1 : 0);
