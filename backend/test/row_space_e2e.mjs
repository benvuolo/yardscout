/* Browser e2e: where a car stands (Pick Your Part lists section, row and
 * space). The sign on the car screen and the pull sheet names all three; in
 * Walk the yard the cars of a row come in the order they stand; the pull sheet
 * follows the walk, takes the row the yard lists now, and a long label never
 * squeezes the car's name. A yard with plain rows looks as before.
 * The spaces used here are put on a few cars of the page, so the test does not
 * depend on what the last scan read.
 * Run: node backend/test/row_space_e2e.mjs [screenshot folder]   (Playwright pre-installed) */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const DOCS = path.resolve(HERE, '../../docs');
const SHOTS = process.argv[2] || '';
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

let fails = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + d}`); if (!ok) fails++; };

// The app reads the split files, whose manifest names no extraFields: its own
// default order must be the one the scraper writes.
const scraper = fs.readFileSync(path.resolve(HERE, '../../scraper/junkyard_scraper.py'), 'utf8');
const written = (/^EXTRA_FIELDS = \[([^\]]+)\]/m.exec(scraper) || [])[1] || '';
const order = written.split(',').map(s => s.trim().replace(/["']/g, '')).filter(Boolean);
check('the scraper writes the space last in a car’s extras', order[order.length - 1] === 'space' && order.length === 7 && scraper.includes('"extraFields": EXTRA_FIELDS'), order.join(','));

const browser = await chromium.launch();
const errors = [];
async function open(width) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.addInitScript(() => {
    localStorage.setItem('jh_honesty_ack', '1');
    localStorage.setItem('jh_zip', '60827');
    localStorage.setItem('jh_zip_coords', JSON.stringify({ '60827': { lat: 41.6495, lng: -87.6306 } }));
    window.__shared = [];
    navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); };
  });
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof liveComplete !== 'undefined' && liveComplete && liveInventory.length > 1000, null, { timeout: 180000 });
  // One yard gets made-up spaces: the row with the most cars gets 12, 2, none,
  // 105, 7A and none for the rest. Every other car loses its space, if any.
  const plan = await page.evaluate(() => {
    for (const id of Object.keys(vehicleExtras)) { const ex = vehicleExtras[id]; if (Array.isArray(ex)) ex[extraIdx.space] = ''; }
    const rows = new Map();
    for (const v of liveInventory) {
      if (!/^Pick Your Part/.test(v.location) || !v.row) continue;
      const k = v.location + '|' + v.row;
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push(v);
    }
    const [k, cars] = [...rows.entries()].filter(e => e[1].length >= 8).sort((a, b) => b[1].length - a[1].length)[0];
    const put = (v, s) => { const id = String(v.id); (vehicleExtras[id] = vehicleExtras[id] || [])[extraIdx.space] = s; };
    ['12', '2', '', '105', '7A'].forEach((s, i) => put(cars[i], s));
    const [loc, row] = k.split('|');
    const cut = row.lastIndexOf('-');
    return { loc, row, section: row.slice(0, cut), no: row.slice(cut + 1), keys: cars.map(vehicleKey), idx: extraIdx.space };
  });
  return { ctx, page, plan };
}

const wide = (page, sel) => page.evaluate((q) => [...document.querySelectorAll(q)].filter(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1).map(e => e.textContent.trim()), sel);
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

try {
  for (const width of [390, 320]) {
    const { ctx, page, plan } = await open(width);
    const at = `${width} px: `;
    check(at + 'the space is the seventh value of the extras', plan.idx === 6, String(plan.idx));
    const [k12, k2, kNone, k105, k7a] = plan.keys;

    // Walk the yard: that row in the order the cars stand.
    const walk = () => page.evaluate(({ row }) => {
      const sec = [...document.querySelectorAll('#yard-rows-body .yr-row')].find(s => s.dataset.label === row);
      return {
        hint: document.querySelector('#yard-rows-body .yr-hint').textContent, plate: sec.querySelector('.yr-row-plate').textContent, count: sec.querySelector('.yr-row-count').textContent,
        cars: [...sec.querySelectorAll('.yr-item')].map(li => ({ key: li.dataset.vkey, space: (li.querySelector('.yr-sub b') || {}).textContent || '', sub: (li.querySelector('.yr-sub') || {}).textContent || '' })),
      };
    }, plan);
    await page.evaluate((p) => openYardRows(p.loc), plan);
    // the screen slides in: measured on the way, every line is wider than the screen
    await page.waitForFunction(() => { const r = document.getElementById('yard-rows').getBoundingClientRect(), same = window.__x === r.left + '|' + r.top; window.__x = r.left + '|' + r.top; return same && r.left <= 0.5; }, null, { polling: 60, timeout: 8000 });
    let w = await walk();
    check(at + 'Walk the yard: cars with a space first, in number order', JSON.stringify(w.cars.slice(0, 4).map(c => c.key)) === JSON.stringify([k2, k7a, k12, k105]), JSON.stringify(w.cars.slice(0, 5)));
    check(at + 'Walk the yard: the space stands under the name', JSON.stringify(w.cars.slice(0, 5).map(c => c.space)) === JSON.stringify(['Space 2', 'Space 7A', 'Space 12', 'Space 105', '']), JSON.stringify(w.cars.slice(0, 5)));
    check(at + 'Walk the yard: no car is lost', w.cars.length === plan.keys.length, `${w.cars.length} of ${plan.keys.length}`);
    check(at + 'Walk the yard: the hint says how the cars are ordered', /cars of a row by their space/.test(w.hint), w.hint);
    check(at + 'Walk the yard: the head names the row on its plate and the section beside it', w.plate === 'Row' + plan.no && w.count.startsWith(`${plan.section} \u00b7 ${plan.keys.length} cars`), `${w.plate} / ${w.count}`);
    const over = await page.evaluate(() => { const s = document.getElementById('yard-rows-scroll'); return s.scrollWidth - s.clientWidth; });
    check(at + 'Walk the yard: nothing cut or wider than the screen', over <= 1 && !(await wide(page, '#yard-rows-body .yr-sub, #yard-rows-body .yr-hint, #yard-rows-body .yr-row-plate, #yard-rows-body .yr-row-count')).length, over + ' ' + JSON.stringify(await wide(page, '#yard-rows-body .yr-sub, #yard-rows-body .yr-hint, #yard-rows-body .yr-row-plate, #yard-rows-body .yr-row-count')));
    if (SHOTS) {
      await page.evaluate(({ row }) => { const sec = [...document.querySelectorAll('#yard-rows-body .yr-row')].find(s => s.dataset.label === row); document.getElementById('yard-rows-scroll').scrollTop = sec.offsetTop - 20; }, plan);
      await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, `walk_${width}.png`) });
    }
    // Seen: that car goes to the end of its row, the others keep their order.
    await page.click(`#yard-rows .yr-check[data-vkey="${k2}"]`);
    await page.waitForTimeout(400);
    w = await walk();
    check(at + 'a car marked seen goes to the end, the rest stays in order', w.cars[w.cars.length - 1].key === k2 && JSON.stringify(w.cars.slice(0, 3).map(c => c.key)) === JSON.stringify([k7a, k12, k105]), JSON.stringify(w.cars.map(c => c.space)));
    // On the pull sheet: the order of the walk does not change.
    await page.click(`#yard-rows .yr-add[data-vkey="${k105}"]`);
    await page.waitForTimeout(300);
    w = await walk();
    check(at + 'a car put on the pull sheet stays in its place', JSON.stringify(w.cars.slice(0, 3).map(c => c.key)) === JSON.stringify([k7a, k12, k105]), JSON.stringify(w.cars.slice(0, 4)));
    await page.evaluate(() => closeYardRows && closeYardRows());
    await page.waitForTimeout(300);

    // The car screen: the plate names row and space.
    await page.evaluate((k) => openCarDetail(k), k12);
    await page.waitForTimeout(300);
    const plate = () => page.evaluate(() => { const p = document.querySelector('#car-detail .locator .row-plate-lg'); return { section: (p.querySelector('.row-plate-sec') || {}).textContent || '', row: p.querySelector('b').textContent, space: (p.querySelector('.row-plate-space') || {}).textContent || '', h: Math.round(p.getBoundingClientRect().height) }; });
    let p = await plate();
    check(at + 'car screen: section, row and space on the plate', p.section === plan.section && p.row === plan.no && p.space === 'Space 12', JSON.stringify(p));
    check(at + 'car screen: the plate fits', !(await wide(page, '#car-detail .locator .row-plate-lg, #car-detail .locator .row-plate-space')).length && !(await sideways(page)));
    if (SHOTS) { await page.evaluate(() => document.querySelector('#car-detail .locator').scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, `car_${width}.png`) }); }
    // Sharing names the space too.
    await page.evaluate((k) => shareVehicle(k), k12);
    const shared = await page.evaluate(() => (window.__shared[0] || {}).title || '');
    check(at + 'the shared line names row and space', shared.includes(`${plan.section}, row ${plan.no}, space 12 at ${plan.loc}`), shared);
    await page.evaluate((k) => openCarDetail(k), kNone);
    await page.waitForTimeout(300);
    p = await plate();
    check(at + 'car screen: a car with no space shows section and row', p.section === plan.section && p.row === plan.no && p.space === '', JSON.stringify(p));
    await page.evaluate(() => closeCarDetail());
    await page.waitForTimeout(400);

    // The pull sheet: the order of the walk, with the row the yard lists now.
    const other = await page.evaluate((pl) => {
      const cars = liveInventory.filter(v => v.location === pl.loc && v.row && v.row !== pl.row).sort((a, b) => compareRows(a.row, b.row));
      const first = cars[0], last = cars[cars.length - 1];
      savedCars = {};
      localStorage.setItem('jh_pro', '1');
      return { first: vehicleKey(first), last: vehicleKey(last), rows: [first.row, last.row] };
    }, plan);
    const sheet = () => page.evaluate(() => [...document.querySelectorAll('#saved-list .saved-item')].map(it => ({
      key: it.querySelector('.saved-remove').dataset.vkey, row: [(it.querySelector('.row-plate-sec') || {}).textContent, it.querySelector('.row-plate-lg b').textContent].filter(Boolean).join('-'), space: (it.querySelector('.row-plate-space') || {}).textContent || '', gone: it.classList.contains('saved-gone'),
    })));
    await page.evaluate(({ ks }) => { for (const k of ks) toggleSaved(k); }, { ks: [other.last, k105, kNone, k2, other.first, k12] });
    await page.evaluate(() => openSavedSheet());
    let s = await sheet();
    const want = await page.evaluate(({ pl, o, mid }) => {
      const a = [[o.first, o.rows[0]], ...mid.map(k => [k, pl.row]), [o.last, o.rows[1]]];
      return a.sort((x, y) => compareRows(x[1], y[1])).map(x => x[0]);
    }, { pl: plan, o: other, mid: [k2, k12, k105, kNone] });
    check(at + 'pull sheet: the order of a walk through the lot', JSON.stringify(s.map(x => x.key)) === JSON.stringify(want), JSON.stringify(s));
    check(at + 'pull sheet: the space on the plate', s.find(x => x.key === k12).space === 'Space 12' && s.find(x => x.key === kNone).space === '', JSON.stringify(s));
    check(at + 'pull sheet: the plates fit', !(await wide(page, '#saved-list .row-plate-lg, #saved-list .row-plate-space')).length && !(await sideways(page)));
    if (SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, `sheet_${width}.png`) }); }
    // Open, it follows a removal at once.
    await page.click(`#saved-list .saved-remove[data-vkey="${k105}"]`);
    await page.waitForTimeout(200);
    s = await sheet();
    check(at + 'pull sheet open: a car taken off is gone at once', s.length === 5 && !s.some(x => x.key === k105), JSON.stringify(s.map(x => x.key)));
    // The yard moved a car after it was saved: the sheet shows where it is now.
    // One left the list: its saved row stays, marked as no longer listed.
    await page.evaluate(({ moved, gone, long }) => {
      const v = liveInventory.find(x => vehicleKey(x) === moved); v.row = 'ZZ-900';
      liveInventory.find(x => vehicleKey(x) === long).row = 'By Request-ASK PRICE';
      liveInventory = liveInventory.filter(x => vehicleKey(x) !== gone);
      renderSavedSheet();
    }, { moved: k12, gone: k2, long: kNone });
    s = await sheet();
    check(at + 'pull sheet: a car the yard moved shows its new row, at its new place', s.find(x => x.key === k12).row === 'ZZ-900' && s[s.length - 1].key === k12, JSON.stringify(s));
    check(at + 'pull sheet: a car no longer listed keeps the row it was saved with', s.find(x => x.key === k2).gone && s.find(x => x.key === k2).row === plan.row, JSON.stringify(s));
    const room = await page.evaluate(() => [...document.querySelectorAll('#saved-list .saved-item')].map(it => ({ plate: Math.round(it.querySelector('.row-plate-lg').getBoundingClientRect().width), text: Math.round(it.querySelector('.saved-item-info').getBoundingClientRect().width) })));
    check(at + 'pull sheet: a long label leaves the car its width', s.some(x => x.row === 'By Request-ASK PRICE') && room.every(r => r.plate <= 106 && r.text >= 110) && !(await sideways(page)), JSON.stringify(room));
    if (SHOTS) { await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOTS, `long_${width}.png`) }); }
    await page.evaluate(() => closeSavedSheet());

    // The words, where the label is one line of text (tiles, sharing).
    const words = await page.evaluate(() => {
      const P = 'Pick Your Part - Sun Valley';
      return [rowText('CARS FRONT-68', P), rowText('Rows-28', P), rowText('1-70-1', P), rowText('Cars-D1-5', P), rowText('12', P), rowText('NROW-314', 'L and L U-Pull Auto Parts'), rowText('31', 'Pick-n-Pull - Fremont')];
    });
    check(at + 'words: section and row at Pick Your Part, the plain label elsewhere', JSON.stringify(words) === JSON.stringify(['CARS FRONT, row 68', 'Row 28', '1-70, row 1', 'Cars-D1, row 5', 'Row 12', 'Row NROW-314', 'Row 31']), JSON.stringify(words));
    const tile = await page.evaluate(() => {
      const v = liveInventory.find(x => /^Pick Your Part/.test(x.location) && /^[A-Za-z]+-\d+$/.test(x.row) && !/^rows?-/i.test(x.row));
      const d = document.createElement('div'); d.innerHTML = carTileHtml(v, '');
      return { row: v.row, text: d.querySelector('.tile-row').textContent };
    });
    check(at + 'a tile says the same', tile.text === tile.row.replace('-', ', row\u00a0'), JSON.stringify(tile));

    // A yard that lists no spaces: as before.
    const plain = await page.evaluate(() => {
      const n = new Map(); for (const v of liveInventory) if (!/^Pick Your Part/.test(v.location) && v.row) n.set(v.location, (n.get(v.location) || 0) + 1);
      const loc = [...n.entries()].sort((a, b) => b[1] - a[1])[0][0];
      openYardRows(loc);
      return { loc, hint: document.querySelector('#yard-rows-body .yr-hint').textContent, b: document.querySelectorAll('#yard-rows-body .yr-sub b').length };
    });
    check(at + 'a yard without spaces: the old hint, no space line', plain.b === 0 && /^Rows in number order\. Yards move cars and the row is/.test(plain.hint), JSON.stringify(plain));
    await ctx.close();
  }
  check('no error on the page', !errors.length, errors.slice(0, 3).join(' | '));
} catch (e) {
  check('the test ran to its end', false, e && e.stack || String(e));
} finally {
  await browser.close(); server.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
