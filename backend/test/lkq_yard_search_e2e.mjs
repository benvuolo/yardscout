// "LKQ <city>" finds Pick Your Part (seo/answer-pages-1213). A coverage
// request on 2026-12-13 asked for "Lkq Wichita kansas"; we list it as
// "Pick Your Part - Wichita". docs/app.js ("LKQ <city>" block):
//   - Yards tab search: "lkq" matches the Pick Your Part yards; "LKQ Wichita"
//     (every word, any order) finds the Wichita yard; other chains unchanged
//   - no match inside the distance: the tracked yards farther out that match
//     are named, with "See its cars", instead of only "No yards match"
//   - the request form's "already tracked?" check knows "lkq" and full state
//     names ("Wichita kansas"), and still sends on the second tap
//   - yard names are never rewritten: cards and buttons carry the data name
// Offline: serves docs/ locally (real docs/data) and blocks every other host.
//   node backend/test/lkq_yard_search_e2e.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, path.normalize(p));
  if (!f.startsWith(DOCS) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((res) => srv.listen(0, '127.0.0.1', res));
const BASE = `http://127.0.0.1:${srv.address().port}/`;

let pass = 0, fail = 0;
const ok = (c, msg, extra) => { if (c) { pass++; console.log('  ok   ' + msg); } else { fail++; console.log('  FAIL ' + msg + (extra ? '  -> ' + String(extra).slice(0, 300) : '')); } };

const b = await chromium.launch();
const posts = [];
async function openAt(zip, lat, lng) {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => {
    const q = r.request();
    if (q.method() === 'POST' && /\/v1\/coverage\/request$/.test(q.url())) {
      posts.push(JSON.parse(q.postData() || '{}'));
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' });
    }
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    return r.abort();
  });
  await p.addInitScript(([z, la, ln]) => {
    localStorage.setItem('jh_honesty_ack', '1');
    localStorage.setItem('jh_zip', z);
    localStorage.setItem('jh_zip_coords', JSON.stringify({ [z]: { lat: la, lng: ln } }));
    localStorage.setItem('jh_radius', '100');
  }, [zip, lat, lng]);
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => typeof liveComplete !== 'undefined' && liveComplete, null, { timeout: 180000 });
  await p.click('.tab[data-tab="yards"]');
  await p.waitForSelector('#yards-search', { state: 'attached' });
  const lb = await p.$('.yv-btn[data-view="list"]'); if (lb) await lb.click();
  return p;
}
const search = async (p, text) => {
  await p.evaluate((t) => { const i = document.getElementById('yards-search'); i.value = t; i.dispatchEvent(new Event('input', { bubbles: true })); }, text);
  await p.waitForTimeout(250);
  return p.evaluate(() => ({
    cards: [...document.querySelectorAll('#yards-grid .yard-card')].map((c) => c.innerText.replace(/\s+/g, ' ')),
    empty: (document.querySelector('#yards-grid .empty-state') || {}).innerText || '',
    far: [...document.querySelectorAll('#yards-grid .empty-state .yr-view')].map((x) => x.dataset.loc),
  }));
};

console.log('Yards tab search, from Wichita (100 mi)');
let p = await openAt('67202', 37.6872, -97.3301);
let st = await search(p, '');
const before = st.cards.length;
st = await search(p, 'lkq');
ok(st.cards.length >= 1 && st.cards.every((c) => /Pick Your Part/.test(c)), '"lkq" lists only Pick Your Part yards', JSON.stringify(st.cards.map((c) => c.slice(0, 60))));
ok(st.cards.some((c) => /Pick Your Part - Wichita/.test(c)), '"lkq" finds Pick Your Part - Wichita', JSON.stringify(st.cards.map((c) => c.slice(0, 60))));
st = await search(p, 'LKQ Wichita');
ok(st.cards.length === 1 && /Pick Your Part - Wichita/.test(st.cards[0]), '"LKQ Wichita" finds exactly that yard', JSON.stringify(st.cards.map((c) => c.slice(0, 60))));
st = await search(p, 'wichita lkq');
ok(st.cards.length === 1 && /Pick Your Part - Wichita/.test(st.cards[0]), 'word order does not matter', st.cards.length);
st = await search(p, 'Lkq Wichita kansas');
ok(st.cards.length === 1 && /Pick Your Part - Wichita/.test(st.cards[0]), 'the visitor\'s own words ("Lkq Wichita kansas") find it', st.cards.length);
st = await search(p, 'Pick Your Part');
ok(st.cards.some((c) => /Pick Your Part - Wichita/.test(c)), '"Pick Your Part" still works');
st = await search(p, 'lkq zzyzx');
ok(st.cards.length === 0 && /No yards match/.test(st.empty) && !st.far.length, 'a word no yard has still finds nothing', st.empty);
st = await search(p, '');
ok(st.cards.length === before && before >= 1, 'clearing the box brings the list back', `${st.cards.length} vs ${before}`);
st = await search(p, 'LKQ Tulsa');
ok(st.cards.length === 0 && JSON.stringify(st.far) === '["Pick Your Part - Tulsa"]', 'Tulsa (outside 100 mi of Wichita) is named farther out', JSON.stringify(st.far));
await p.click('#yards-grid .empty-state .yr-view');
await p.waitForTimeout(800);
st = await p.evaluate(() => ({ tab: (document.querySelector('.tab.active') || {}).dataset?.tab || '', yard: document.getElementById('live-filter-location').value }));
ok(st.tab !== 'yards' && st.yard === 'Pick Your Part - Tulsa', '"See its cars" opens that yard\'s cars (within the free 250 mi)', JSON.stringify(st));
await p.close();

console.log('Yards tab search, from Seattle (100 mi: no Pick Your Part in range)');
p = await openAt('98101', 47.61, -122.33);
st = await search(p, 'LKQ Wichita');
ok(st.cards.length === 0 && /No yards match/.test(st.empty), 'nothing inside the distance', st.cards.length);
ok(JSON.stringify(st.far) === '["Pick Your Part - Wichita"]', 'the Wichita yard is named, farther out, with "See its cars" (data name kept)', JSON.stringify(st.far));
ok(/Not within your 100\s*mi distance/.test(st.empty) && /[\d,]+\s*mi/.test(st.empty), 'it says why it is not in the list, with the distance', st.empty);
st = await search(p, 'lkq');
ok(st.far.length === 5 && st.far.every((n) => /^Pick Your Part - /.test(n)), '"lkq" alone: the 5 nearest Pick Your Part yards farther out', JSON.stringify(st.far));

console.log('Request form: "already tracked?"');
st = await p.evaluate(() => ({
  lkqCity: coveredYardMatches('Lkq', 'Wichita kansas').map((h) => h.name),
  lkqAll: coveredYardMatches('Lkq Wichita kansas', '').map((h) => h.name),
  lkqOnly: coveredYardMatches('LKQ', '').length,
  lkqHtml: yrCoveredHtml(coveredYardMatches('LKQ', '')),
  pnp: coveredYardMatches('Pick-n-Pull', 'Wichita, KS').length,
  stateName: coveredYardMatches('U-Pull-It', 'Kennewick, Washington').map((h) => h.name),
  old: coveredYardMatches('U-Pull-It', 'Kennewick, WA').map((h) => h.name),
}));
ok(JSON.stringify(st.lkqCity) === '["Pick Your Part - Wichita"]', '"Lkq" + "Wichita kansas" finds the Wichita yard', JSON.stringify(st.lkqCity));
ok(JSON.stringify(st.lkqAll) === '["Pick Your Part - Wichita"]', '"Lkq Wichita kansas" in the name box alone finds it', JSON.stringify(st.lkqAll));
ok(st.lkqOnly > 4 && /Add the city/.test(st.lkqHtml), '"LKQ" with no city asks for the city', st.lkqOnly);
ok(st.pnp === 0, 'another chain in Wichita: no false match', st.pnp);
ok(st.stateName.length === 1 && /Kennewick/.test(st.stateName[0]), 'a full state name works in the city box ("Kennewick, Washington")', JSON.stringify(st.stateName));
ok(st.old.length === 1 && /Kennewick/.test(st.old[0]), 'the earlier case still matches ("Kennewick, WA")', JSON.stringify(st.old));
await p.click('.tab[data-tab="yards"]');
await p.locator('#yr-name').scrollIntoViewIfNeeded();
await p.fill('#yr-name', 'Lkq');
await p.fill('#yr-where', 'Wichita kansas');
await p.click('#yr-send');
await p.waitForTimeout(400);
st = await p.evaluate(() => ({ hidden: document.getElementById('yr-covered').hidden, text: document.getElementById('yr-covered').innerText.replace(/\s+/g, ' '), btn: document.getElementById('yr-send').textContent }));
ok(!st.hidden && /We already track Pick Your Part - Wichita: [\d,]+ cars on the lot/.test(st.text) && st.btn === 'Send anyway' && posts.length === 0, 'the form shows the tracked yard instead of sending', st.text);
await p.click('#yr-send');
await p.waitForSelector('#yard-request .pfc-thanks', { timeout: 10000 });
ok(posts.length === 1 && posts[0].part === 'Lkq' && posts[0].note === 'Wichita kansas', 'the second tap still sends it unchanged', JSON.stringify(posts));
await p.reload({ waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => typeof liveComplete !== 'undefined' && liveComplete, null, { timeout: 180000 });
await p.click('.tab[data-tab="yards"]');
{ const lb = await p.$('.yv-btn[data-view="list"]'); if (lb) await lb.click(); }
st = await search(p, 'LKQ Wichita');
await p.click('#yards-grid .empty-state .yr-view');
await p.waitForTimeout(800);
st = await p.evaluate(() => ({ sheet: !!document.querySelector('#upgrade-sheet.open') }));
ok(st.sheet, 'free user, yard beyond the free 250 mi: "See its cars" opens the Pro sheet (same as the request form)', JSON.stringify(st));

await b.close(); srv.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
