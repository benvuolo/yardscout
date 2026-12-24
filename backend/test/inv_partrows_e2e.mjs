/* E2E: the short part lists (inv/partrows.json, 2026-12-24).
 *
 * Every launch reads the scan's part lists before the first car shows.
 * partrows.json names each row once (1.3 MB, partsets.json 13 MB); the
 * manifest's partRows: 1 says it is there. Two made-up scans, built by the
 * scan's own writer (scraper/inventory_shards.py), in the real app:
 *
 *   short     partsets.json is never asked for; every car has the parts it had,
 *             in order, cars with the same row share it, and the car screen
 *             shows name, price, years and "Spot it"
 *   older     a scan without partRows (or an app's old copy): partsets.json
 *   trouble   partrows.json missing, cut off or naming a row it lacks:
 *             partsets.json, and the list as usual
 *   mixed     partrows.json from another scan: the newer scan is fetched, never
 *             one scan's cars with another's parts
 *   return    a phone holding the last scan in the long form: draws from it,
 *             moves to the new scan, drops the 13 MB copy, and the next launch
 *             needs no file from the network but the manifest
 *
 * Run: node backend/test/inv_partrows_e2e.mjs */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const DOCS = path.join(ROOT, 'docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
let passes = 0; const fails = [];
const check = (name, ok, got) => { if (ok) { passes++; return; } fails.push(name); console.log(`FAIL  ${name} — got ${JSON.stringify(got === undefined ? null : got).slice(0, 500)}`); };

/* ---------- two scans ---------- */
const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const iso = (h) => new Date(Date.now() - h * 3600000).toISOString().replace(/\.\d+Z$/, 'Z');
const YARDS = [['Test Yard - Ogden', 'Ogden', 'UT', 41.2, -111.97, 60, 'yard'], ['Test Yard - Orem', 'Orem', 'UT', 40.29, -111.73, 60, 'yard'], ['Test Yard - Atlanta', 'Atlanta', 'GA', 33.75, -84.39, 60, 'yard']];
const row = (name, low, high, more = {}) => ({ name, rarity: 'common', low, high, cost: 20, sell_at: 'eBay', sell_speed: 'Fast', sell_notes: 'A note nobody reads.', ...more });
const ALT = row('Alternator', 40, 95), LAMP = row('Headlight Assembly', 50, 120, { fits: '2005\u20132011' }), SEAT = row('Leather Seats', 90, 210, { trim_status: 'unconfirmed', verify: 'Leather on the seat faces.', sharedWith: 'Lexus GX 470' });
const LISTS = [[ALT, LAMP, SEAT], [LAMP, ALT], [row('Tailgate', 150, 380)]];
const car = (id, year, model, set, yard, back) => [id, '', year, 'Toyota', model, String(10 + yard), day(back), yard, set, set < 0 ? 0 : 120, 0];
const scan = (scrapedAt, more = []) => ({ schemaVersion: 2, scrapedAt, pricesLastReviewed: '2026-10-01', fields: ['id', 'vin', 'year', 'make', 'model', 'row', 'dateAdded', 'yard', 'partSet', 'maxValue', 'premium'],
  yardFields: ['location', 'city', 'state', 'lat', 'lng', 'avgLifespanDays', 'lifespanBasis'], yards: YARDS, partSets: LISTS, vpic: {},
  vehicles: [car('t1', 2008, 'Tacoma', 0, 0, 2), car('t2', 2009, 'Tacoma', 1, 1, 3), car('t3', 2010, 'Tundra', 2, 0, 4), car('t4', 1971, 'Corona', -1, 0, 5), car('t5', 2007, 'Tacoma', 0, 2, 5), ...more] });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ys-partrows-'));
const BUILD = `
import json, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from inventory_shards import write_inventory_shards
write_inventory_shards(json.load(sys.stdin), None, Path(sys.argv[2]), shard_count=3, key_buckets=4)
`;
const build = (name, p, edit) => { const dir = path.join(TMP, name); execFileSync('python3', ['-I', '-c', BUILD, path.join(ROOT, 'scraper'), dir], { input: JSON.stringify(p) }); const inv = path.join(dir, 'inv'); if (edit) edit(inv); return { inv, at: p.scrapedAt }; };
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8')), write = (f, d) => fs.writeFileSync(f, typeof d === 'string' ? d : JSON.stringify(d));
const NOW = iso(1), BEFORE = iso(6);
const long = (inv) => { const m = json(path.join(inv, 'manifest.json')); delete m.partRows; write(path.join(inv, 'manifest.json'), m); fs.unlinkSync(path.join(inv, 'partrows.json')); };
const S = {
  now: build('now', scan(NOW, [car('t9', 2011, 'Tacoma', 1, 0, 1)])),
  before: build('before', scan(BEFORE), long),
  missing: build('missing', scan(NOW), (inv) => fs.unlinkSync(path.join(inv, 'partrows.json'))),
  cut: build('cut', scan(NOW), (inv) => { const f = path.join(inv, 'partrows.json'); write(f, fs.readFileSync(f, 'utf8').slice(0, 200)); }),
  lacks: build('lacks', scan(NOW), (inv) => { const f = path.join(inv, 'partrows.json'), d = json(f); d.sets[0].push(99); write(f, d); }),
};

const browser = await chromium.launch();
/** The app over one scan (srv.scan can change); asked = the inv files fetched. */
async function open(first) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const srv = { scan: first, asked: [], wrong: null }, errors = [];
  await ctx.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== 'yardscout.io') return route.abort();
    const inv = u.pathname.match(/\/data\/inv\/([^/]+\.json)$/);
    let f;
    if (inv) {
      const fresh = u.searchParams.has('t'), other = srv.wrong && srv.wrong[inv[1]];
      srv.asked.push(inv[1] + (fresh ? '?fresh' : ''));
      f = path.join((other || (srv.wrong && fresh ? srv.wrong.next : null) || srv.scan).inv, inv[1]);
      if (srv.wrong && fresh) { srv.scan = srv.wrong.next; srv.wrong = null; }
    } else {
      let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
      f = /inventory_live|inventory_meta|\/arrivals\//.test(p) ? '' : path.join(DOCS, path.normalize(p));
    }
    return f && fs.existsSync(f) && !fs.statSync(f).isDirectory() ? route.fulfill({ path: f, contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : route.fulfill({ status: 404, body: '' });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e.message)));
  await page.addInitScript(() => { navigator.sendBeacon = () => true; localStorage.setItem('jh_honesty_ack', '1'); localStorage.setItem('jh_zip', '84401'); localStorage.setItem('jh_zip_coords', JSON.stringify({ 84401: { lat: 41.22, lng: -111.97 } })); });
  const load = async () => { srv.asked = []; await (page.url() === 'about:blank' ? page.goto('https://yardscout.io/') : page.reload()); await ready(page); };
  return { ctx, page, srv, errors, load };
}
const ready = (page) => page.waitForFunction(() => typeof liveComplete !== 'undefined' && liveComplete && document.querySelector('#live-grid .car-card'), null, { timeout: 30000 });
const cars = (page) => page.evaluate(() => Object.fromEntries(liveInventory.map(v => [v.id, v.topParts.map(p => [p.name, p.low, p.high, p.sell_speed, p.fits || '', p.trim_status || '', p.verify || '', p.sharedWith || ''])])));
const WANT = Object.fromEntries(scan(NOW, [car('t9', 2011, 'Tacoma', 1, 0, 1)]).vehicles.map(v => [v[0], (LISTS[v[8]] || []).map(p => [p.name, p.low, p.high, p.sell_speed, p.fits || '', p.trim_status || '', p.verify || '', p.sharedWith || ''])]));
const five = (o) => { const x = { ...o }; delete x.t9; return x; };
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
const parts = (srv) => srv.asked.filter(n => /^part/.test(n));

try {
  { // short
    const w = await open(S.now); await w.load();
    check('short: partrows.json once, partsets.json never', JSON.stringify(parts(w.srv)) === '["partrows.json"]', w.srv.asked);
    check('short: every car has its parts, in order', same(await cars(w.page), WANT), await cars(w.page));
    const shared = await w.page.evaluate(() => { const by = Object.fromEntries(liveInventory.map(v => [v.id, v.topParts])); return [by.t1[0] === by.t2[1], by.t1 === by.t5, by.t4.length, Object.keys(by.t1[0]).join()]; });
    check('short: the same row is one object, a car without a list has none, only fields in use', shared[0] && shared[1] && shared[2] === 0 && shared[3] === 'name,low,high,sell_speed', shared);
    await w.page.evaluate(() => { localStorage.setItem('jh_pro', '1'); applyProGates(); const v = liveInventory.find(x => x.id === 't1'); openCarDetail(vehicleKey(v)); });
    const seen = await w.page.evaluate(() => document.getElementById('car-detail').textContent.replace(/\s+/g, ' '));
    check('short: the car screen shows name, price, years and what to look for', /Alternator/.test(seen) && /\$40/.test(seen) && /\$95/.test(seen) && /fits 2005.2011/.test(seen) && /Spot it: Leather on the seat faces\./.test(seen) && /Lexus GX 470/.test(seen), seen.slice(0, 900));
    check('short: no script errors', !w.errors.length, w.errors);
    await w.ctx.close();
  }
  { // older
    const w = await open(S.before); await w.load();
    check('older scan: partsets.json, partrows.json never', JSON.stringify(parts(w.srv)) === '["partsets.json"]', w.srv.asked);
    check('older scan: every car has its parts', same(await cars(w.page), five(WANT)), await cars(w.page));
    await w.ctx.close();
  }
  for (const kind of ['missing', 'cut', 'lacks']) {
    const w = await open(S[kind]); await w.load();
    check(`${kind}: partsets.json takes over`, JSON.stringify(parts(w.srv)) === '["partrows.json","partsets.json"]', w.srv.asked);
    check(`${kind}: every car has its parts, no error on screen`, same(await cars(w.page), five(WANT)) && !w.errors.length && !/Couldn.t load/.test(await w.page.textContent('#live-grid')), { cars: await cars(w.page), e: w.errors });
    await w.ctx.close();
  }
  { // mixed: the manifest of one scan, partrows.json already from the next
    const last = build('last', scan(BEFORE));
    const w = await open(last); w.srv.wrong = { 'partrows.json': S.now, next: S.now }; await w.load();
    await w.page.waitForFunction((at) => liveScrapedAt === at && liveComplete, NOW, { timeout: 20000 }).catch(() => {});
    check('mixed: the newer scan is fetched, partsets.json of the older one is not', !w.srv.asked.includes('partsets.json') && w.srv.asked.includes('manifest.json?fresh') && await w.page.evaluate(() => liveScrapedAt) === NOW, w.srv.asked);
    check('mixed: cars and parts of one scan', same(await cars(w.page), WANT), await cars(w.page));
    await w.ctx.close();
  }
  { // return
    const w = await open(S.before); await w.load();
    const kept = () => w.page.evaluate(async () => (await (await caches.open(DATA_CACHE)).keys()).map(r => new URL(r.url).pathname.split('/').pop()).filter(n => /^part|^manifest/.test(n)).sort().join());
    check('return: the phone holds the long form', await kept() === 'manifest.json,partsets.json', await kept());
    w.srv.scan = S.now; await w.load();
    await w.page.waitForFunction((at) => liveScrapedAt === at && liveComplete, NOW, { timeout: 20000 }).catch(() => {});
    check('return: draws from its copy, then moves to the new scan', JSON.stringify(parts(w.srv)) === '["partrows.json"]' && same(await cars(w.page), WANT), w.srv.asked);
    await w.page.waitForTimeout(500);
    check('return: the long copy is gone', await kept() === 'manifest.json,partrows.json', await kept());
    await w.load(); await w.page.waitForTimeout(500);
    check('return: the next launch asks for the manifest only', w.srv.asked.join() === 'manifest.json' && same(await cars(w.page), WANT) && !w.errors.length, { asked: w.srv.asked, e: w.errors });
    await w.ctx.close();
  }
} finally { await browser.close(); fs.rmSync(TMP, { recursive: true, force: true }); }
console.log(fails.length ? `\n${fails.length} FAILED, ${passes} passed` : `\nALL PASS (${passes})`);
process.exit(fails.length ? 1 : 0);
