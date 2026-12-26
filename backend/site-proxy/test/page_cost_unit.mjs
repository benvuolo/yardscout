/* Unit test: a rendered page makes its date formatters once, not once per car
 * (src/share.js dateFormatter, yardToday).
 * WHY: making an Intl formatter costs far more than using it. From 12-17 to
 * 2026-12-26 the page of a yard with 2,900 cars made several per car and needed
 * 250 ms of computing time; the free plan allows 10 ms per request, and
 * Cloudflare cut off 51 page requests in 24 hours (error 1102 for the
 * visitor). Counted, not timed, so the result does not depend on the machine.
 * Fetch stubbed; nothing leaves the machine.
 * Run: node test/page_cost_unit.mjs   (from backend/site-proxy/) */
let made = 0, perCall = 0;
const RealFormat = Intl.DateTimeFormat;
Intl.DateTimeFormat = function DateTimeFormat(...a) { made++; return new RealFormat(...a); };
for (const k of ['toLocaleDateString', 'toLocaleString', 'toLocaleTimeString']) {
  const real = Date.prototype[k];
  Date.prototype[k] = function counted(...a) { perCall++; return real.apply(this, a); };
}

let failures = 0;
const check = (name, ok, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); if (!ok) failures++; };

const CARS = 3000;
const day = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
const SCAN = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const MODELS = ['F-150', 'Escape', 'Explorer', 'Fusion', 'Focus', 'Taurus'];
const cars = Array.from({ length: CARS }, (_, i) => [i + 1, `1FTRW08L83K${String(i).padStart(6, '0')}`, 1995 + (i % 25), 'Ford', MODELS[i % 6], String(i % 40), day(i % 60 - 1), 0, 1, 0, 0]);
globalThis.fetch = async (u) => {
  const url = typeof u === 'string' ? u : u.url;
  const json = (d) => new Response(JSON.stringify(d), { status: 200, headers: { 'content-type': 'application/json' } });
  if (/\/v1\/yards$/.test(url)) return json({ schemaVersion: 3, scrapedAt: SCAN, yardFields: ['location', 'city', 'state', 'lat', 'lng', 'avgLifespanDays', 'lifespanBasis'], yards: [['Big Yard - Austin', 'Austin', 'TX', 30.2, -97.7, 60, 'yard']] });
  if (/\/v1\/inventory\/shard\/0$/.test(url)) return json({ vehicles: cars, vpic: {} });
  return new Response('not found', { status: 404 });
};
const { default: worker } = await import('../src/index.js');
const { yardToday, yardDays, setOutWords } = await import('../src/share.js');

const get = async (p) => { const r = await worker.fetch(new Request('https://yardscout.io' + p), {}); return { status: r.status, html: await r.text() }; };
let r = await get('/yard/big-yard-austin');
check('the yard page renders with all its cars', r.status === 200 && /3,000 cars/.test(r.html), `${r.status} ${r.html.slice(0, 200)}`);
check(`a yard page of ${CARS.toLocaleString()} cars makes a handful of formatters`, made <= 5, `${made} made`);
check('and formats no date through toLocale…String', perCall === 0, `${perCall} calls`);
const before = made;
r = await get('/yard/big-yard-austin');
check('the next page makes none', r.status === 200 && made === before, `${made - before} more`);

// The day kept per zone follows the clock, forwards and backwards.
const at = (s) => new Date(s);
check('Pacific: the day changes at midnight there, not in UTC',
  yardToday('CA', at('2026-12-26T07:59:59Z')) === '2026-12-25' && yardToday('CA', at('2026-12-26T08:00:00Z')) === '2026-12-26' && yardToday('CA', at('2026-12-26T07:59:59Z')) === '2026-12-25');
check('each zone keeps its own day',
  yardToday('NY', at('2026-12-26T05:00:00Z')) === '2026-12-26' && yardToday('CA', at('2026-12-26T05:00:00Z')) === '2026-12-25' && yardToday('NY', at('2026-12-26T05:00:00Z')) === '2026-12-26');
check('an unknown state reads UTC', yardToday('', at('2026-12-26T00:00:00Z')) === '2026-12-26' && yardToday('ZZ', at('2026-12-25T23:59:59Z')) === '2026-12-25');
check('days and words are as before',
  yardDays('2026-12-24', 'CA', at('2026-12-26T07:00:00Z')) === 1 && yardDays('2026-12-26', 'CA', at('2026-12-26T07:00:00Z')) === -1 && yardDays('', 'CA') === null
  && setOutWords('2026-12-26', 'CA', at('2026-12-26T07:00:00Z')) === 'Coming Dec 26, 2026' && setOutWords('2026-12-26', 'CA', at('2026-12-26T09:00:00Z')) === 'Set out Dec 26, 2026');

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL PASS');
process.exit(failures ? 1 : 0);
