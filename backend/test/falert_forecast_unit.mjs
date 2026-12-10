/* Unit: the forecast line in the free email alert's offer (2026-12-10).
 *
 *   forecast.js  YSForecast.offerWords / closest / offer: the line is the
 *                Alerts fold's own headline (words) plus a full stop; near
 *                zero within the alert's distance it adds how far away the
 *                closest ones land, rounded UP to 10 mi; no data -> null
 *   app.js       falertForecastCtx: the fold's query (watchForecastCtx) at
 *                the alert's distance (falertRadiusMi), centred where the
 *                alert's copy is; equal to the fold's query for a watch of
 *                50 mi or less; the new counter 'free-alert-low' and the old
 *                ones unchanged, EVENTS_V still 5
 *
 * Run: node backend/test/falert_forecast_unit.mjs */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const FSRC = fs.readFileSync(path.join(ROOT, 'docs/forecast.js'), 'utf8');
const ASRC = fs.readFileSync(process.env.APP_JS || path.join(ROOT, 'docs/app.js'), 'utf8');
let fail = 0, pass = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + d}`); ok ? pass++ : fail++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function loadForecast(extra = {}) {
  const ctx = vm.createContext({ ...extra });
  vm.runInContext(FSRC, ctx, { filename: 'forecast.js' });
  return ctx.YSForecast;
}
const F = loadForecast();
check('YSForecast exposes offer, offerWords, closest', typeof F.offer === 'function' && typeof F.offerWords === 'function' && typeof F.closest === 'function');

// Origin 37.35, -121.88 (San Jose). Oakland ~37 mi, Reno ~187 mi, Fresno ~126 mi.
const index = {
  builtAt: 'B1', weeks: 8, yardFields: ['location', 'lat', 'lng', 'coveredWeeks', 'stale'],
  yards: [
    ['San Jose', 37.35, -121.88, 8, 0],   // 0
    ['Oakland', 37.80, -122.27, 8, 0],    // 1
    ['Reno', 39.53, -119.81, 8, 0],       // 2
    ['Fresno', 36.74, -119.79, 8, 0],     // 3
    ['Stale near', 37.36, -121.90, 8, 1], // 4: never counted
    ['New near', 37.37, -121.90, 1, 0],   // 5: never counted
  ],
  makes: { Toyota: ['toyota', 0] },
};
const file = {
  builtAt: 'B1', make: 'Toyota', models: {
    '4Runner': [[0, 2004, 1, 0, 1, 0, 2, 0, 1, 1], [1, 2007, 0, 1, 0, 1, 0, 1, 0, 1]],   // 6 + 4 = 10 near
    Tacoma: [[2, 2010, 1, 0, 0, 1, 0, 0, 1, 0], [3, 2011, 0, 0, 0, 1, 0, 0, 0, 0], [4, 2010, 9, 9, 9, 9, 9, 9, 9, 9], [5, 2010, 3, 3, 3, 3, 3, 3, 3, 3]],
    Corolla: [[2, 2009, 0, 0, 0, 0, 0, 0, 0, 1]],                                          // one, at Reno
    Camry: [[0, 2012, 0, 0, 0, 0, 0, 0, 1, 0], [3, 2012, 1, 1, 0, 0, 0, 0, 0, 0]],        // one near, two at Fresno
    Sienna: [],
  },
};
const data = { index, file };
const C = { lat: 37.35, lng: -121.88 };
const q = (model, over = {}) => ({ make: 'Toyota', model, yrMin: null, yrMax: null, ...C, radiusMi: 50, ...over });
const miles = (y) => F._milesBetween(C.lat, C.lng, y[1], y[2]);
const up10 = (d) => Math.ceil(d / 10) * 10;
const RENO = up10(miles(index.yards[2])), FRESNO = up10(miles(index.yards[3]));
check('fixture distances: Reno and Fresno are past 50 mi', RENO > 50 && FRESNO > 50, `${RENO} ${FRESNO}`);

// ---- 1. the normal case: the fold's headline, a full stop, no extra sentence ----
{
  const Q = q('4Runner', { yrMin: 2003, yrMax: 2009 });
  const s = F.summary(data, Q), w = F.words(s, Q);
  const o = F.offerWords(s, Q, F.closest(data, Q));
  check('normal: the line is the fold headline + "."', o && o.line === w.headline + '.' && o.line === 'About one a week lands within 50 mi.', o && o.line);
  check('normal: not low', o && o.low === false);
  const Q2 = q('4Runner', { radiusMi: 50 });
  const big = { index, file: { ...file, models: { '4Runner': [[0, 2004, 3, 3, 3, 3, 3, 3, 3, 3], [1, 2007, 2, 2, 2, 2, 2, 2, 2, 2]] } } };
  const o2 = F.offerWords(F.summary(big, Q2), Q2, F.closest(big, Q2));
  check('normal: a weekly rate is rounded as the fold rounds it', o2 && o2.line === 'About 5 a week land within 50 mi.', o2 && o2.line);
  const one = { index, file: { ...file, models: { '4Runner': [[0, 2004, 1, 0, 0, 0, 1, 0, 0, 1]] } } };
  const o3 = F.offerWords(F.summary(one, Q2), Q2, F.closest(one, Q2));
  check('normal: a slow rate reads "one every N weeks", as the fold', o3 && o3.line === 'About one every 3 weeks lands within 50 mi.', o3 && o3.line);
}

// ---- 2. near zero: none within the distance, the closest usually land N mi away ----
{
  const Q = q('Tacoma');
  const s = F.summary(data, Q);
  const c = F.closest(data, Q);
  check('near zero: the stale and the new yard nearby are not counted, so 0 within 50', s.total === 0 && s.status === 'ok', JSON.stringify(s));
  check('near zero: "usual" is the nearest counted yard with 2 or more (Reno, 3), not Fresno with 1', c.usual === RENO && c.one === FRESNO, JSON.stringify(c));
  const o = F.offerWords(s, Q, c);
  check('near zero: fold headline, then "The closest usually land about N mi away."',
    o && o.low === true && o.line === `None landed within 50 mi in the last 8 weeks. The closest usually land about ${RENO} mi away.`, o && o.line);
  check('near zero: N is rounded up to 10 (never nearer than it is)', RENO % 10 === 0 && RENO >= miles(index.yards[2]));
  // Only one anywhere: says that one, not "usually".
  const Qc = q('Corolla');
  const oc = F.offerWords(F.summary(data, Qc), Qc, F.closest(data, Qc));
  check('near zero, only one anywhere: "The closest one in the last 8 weeks landed about N mi away."',
    oc && oc.line === `None landed within 50 mi in the last 8 weeks. The closest one in the last 8 weeks landed about ${RENO} mi away.`, oc && oc.line);
  // One within the distance: the fold's "Rare here", then where more land.
  const Qm = q('Camry');
  const om = F.offerWords(F.summary(data, Qm), Qm, F.closest(data, Qm));
  check('one within the distance: "Rare here: 1 landed ..." then "More often they land about N mi away."',
    om && om.low && om.line === `Rare here: 1 landed within 50 mi in the last 8 weeks. More often they land about ${FRESNO} mi away.`, om && om.line);
  // None anywhere: the headline alone, no made-up distance.
  const Qs = q('Sienna');
  const os = F.offerWords(F.summary(data, Qs), Qs, F.closest(data, Qs));
  check('none anywhere: the headline alone, no distance', os && os.line === 'None landed within 50 mi in the last 8 weeks.', os && os.line);
  // No counted yard within the distance (only the stale / new ones).
  const far = { index: { ...index, yards: index.yards.map((y, i) => (i < 2 ? [y[0], 45, -100, 8, 0] : y)) }, file };
  const Qn = q('Tacoma');
  const on = F.offerWords(F.summary(far, Qn), Qn, F.closest(far, Qn));
  check('no counted yard near: "Not enough history near you yet." then the closest',
    on && on.low && on.line === `Not enough history near you yet. The closest usually land about ${RENO} mi away.`, on && on.line);
  // The year range is honoured by "closest" too.
  const Qy = q('Tacoma', { yrMin: 2011, yrMax: 2011 });
  check('closest honours the years (2011: Fresno only, one car)', eq(F.closest(data, Qy), { usual: null, one: FRESNO }), JSON.stringify(F.closest(data, Qy)));
}

// ---- 3. no forecast: null, never a number ----
{
  check('offerWords: no data -> null', F.offerWords(F.summary({}, q('Tacoma')), q('Tacoma'), null) === null);
  check('offerWords: no place -> null', F.offerWords(F.summary(data, q('Tacoma', { lat: null })), q('Tacoma', { lat: null }), null) === null);
  const json = (b) => ({ ok: true, status: 200, json: async () => b });
  const routes = (map) => async (u) => { const k = Object.keys(map).find(x => u.endsWith(x)); if (!k) return { ok: false, status: 404, json: async () => ({}) }; if (map[k] === 'throw') throw new Error('offline'); return json(map[k]); };
  const F2 = loadForecast({ fetch: routes({ 'arrivals/index.json': index, 'arrivals/toyota.json': file }), DATA_BASE: '' });
  const ok = await F2.offer({ make: 'Toyota', model: 'Tacoma', yrMin: null, yrMax: null, ...C, radiusMi: 50 });
  check('offer(): loads as the fold does and answers', ok && ok.line.startsWith('None landed within 50 mi') && ok.low, JSON.stringify(ok));
  const F3 = loadForecast({ fetch: routes({ 'arrivals/index.json': index }), DATA_BASE: '' });
  check('offer(): the make file missing -> null', (await F3.offer({ make: 'Toyota', model: 'Tacoma', ...C, radiusMi: 50 })) === null);
  const F4 = loadForecast({ fetch: routes({ 'arrivals/index.json': 'throw' }), DATA_BASE: '' });
  check('offer(): offline -> null (never rejects)', (await F4.offer({ make: 'Toyota', model: 'Tacoma', ...C, radiusMi: 50 })) === null);
  const F5 = loadForecast({ fetch: routes({ 'arrivals/index.json': index, 'arrivals/toyota.json': file }), DATA_BASE: '' });
  check('offer(): a make with no history -> null', (await F5.offer({ make: 'Honda', model: 'Civic', ...C, radiusMi: 50 })) === null);
  check('offer(): no centre -> null', (await F5.offer({ make: 'Toyota', model: 'Tacoma', radiusMi: 50 })) === null);
  const F6 = loadForecast({ fetch: routes({ 'arrivals/index.json': index, 'arrivals/toyota.json': { ...file, builtAt: 'OTHER' } }), DATA_BASE: '' });
  check('offer(): a make file from another build -> null', (await F6.offer({ make: 'Toyota', model: 'Tacoma', ...C, radiusMi: 50 })) === null);
}

// ---- 4. app.js: the offer asks exactly what the fold asks (radius <= 50) ----
const lines = ASRC.split('\n');
function fn(name) {
  const start = lines.findIndex(l => l.startsWith(`function ${name}(`));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return end < 0 ? null : lines.slice(start, end + 1).join('\n');
}
function konst(name) {
  const start = lines.findIndex(l => l.startsWith(`const ${name} = `));
  if (start < 0) return null;
  if (/;\s*(\/\/.*)?$/.test(lines[start])) return lines[start];
  const end = lines.findIndex((l, i) => i > start && /^[}\]]\)?;/.test(l));
  return end < 0 ? null : lines.slice(start, end + 1).join('\n');
}
const parts = ['FREE_INSTANT_RADIUS_MI', 'FREE_EMAIL_ALERT_RADIUS_MI', 'FUNNEL_EVENTS', 'EVENTS_V'].map(konst)
  .concat(['watchForecastCtx', 'falertRadiusMi', 'falertForecastCtx'].map(fn));
check('app.js has the pieces (watchForecastCtx, falertRadiusMi, falertForecastCtx, FUNNEL_EVENTS, EVENTS_V)', parts.every(Boolean), String(parts.map(Boolean)));
const A = vm.createContext({ Math, JSON, String, Number, parseInt, isFinite });
vm.runInContext(parts.join('\n') + '\nthis.out = { watchForecastCtx, falertRadiusMi, falertForecastCtx, FUNNEL_EVENTS, EVENTS_V, FREE_EMAIL_ALERT_RADIUS_MI };', A);
const X = A.out;
{
  const W = (over) => ({ make: 'Toyota', model: '4Runner', yrMin: 2003, yrMax: 2009, matchOnly: false, radiusMi: 50, driveFilter: '', trimFilter: '', ...C, addedAt: 'a', ...over });
  check('the alert distance is 50 mi', X.FREE_EMAIL_ALERT_RADIUS_MI === 50);
  for (const r of [50, 25]) {
    const e = W({ radiusMi: r });
    check(`a ${r} mi watch: the offer's query equals the fold's, field for field`, eq(X.falertForecastCtx(e, null), X.watchForecastCtx(e)), JSON.stringify([X.falertForecastCtx(e, null), X.watchForecastCtx(e)]));
  }
  const e100 = W({ radiusMi: 100 });
  check('a 100 mi watch: the fold\'s query at the alert\'s 50 mi', eq(X.falertForecastCtx(e100, null), { ...X.watchForecastCtx(e100), radiusMi: 50 }));
  const old = W({ model: 'Toyota 4Runner' });
  check('an older watch with the make in its model: the same model as the fold', X.falertForecastCtx(old, null).model === '4Runner' && eq(X.falertForecastCtx(old, null), X.watchForecastCtx(old)));
  check('no centre of its own: centred on the visitor\'s place, as the alert\'s copy is', eq(X.falertForecastCtx(W({ lat: undefined, lng: undefined, radiusMi: 0 }), { lat: 40, lng: -100 }), { ...X.watchForecastCtx(W({ radiusMi: 50 })), lat: 40, lng: -100 }));
  check('no centre anywhere: null', X.falertForecastCtx(W({ lat: undefined, lng: undefined }), null) === null);
  check('a whole make (no model): null (the alert names one model)', X.falertForecastCtx(W({ model: '' }), C) === null);
  check('trim / drive / parts only: the alert leaves them out, so does its forecast', !!X.falertForecastCtx(W({ trimFilter: 'SR5', matchOnly: true }), null) && X.watchForecastCtx(W({ trimFilter: 'SR5' })) === null);
  // The fold and the offer, end to end on the same data: same numbers, same words.
  const e = W({});
  const fq = X.watchForecastCtx(e), oq = X.falertForecastCtx(e, null);
  const fold = F.words(F.summary(data, fq), fq).headline;
  const line = F.offerWords(F.summary(data, oq), oq, F.closest(data, oq)).line;
  check('same watch, same data: the offer line is the fold headline + "."', line === fold + '.', `${fold} | ${line}`);
}
{
  const E = X.FUNNEL_EVENTS;
  check('new counter: free-alert-low', E['free-alert-low'] === 'free-alert-low');
  check('old counters keep their names', E['free-alert-shown'] === 'free-alert-shown' && E['free-alert-asked'] === 'free-alert-asked' && !('free-alert-confirmed' in E));
  check('EVENTS_V stays 5', X.EVENTS_V === 5);
  check('the server accepts the name (EVENT_RE) and does not reserve it', /^[a-z0-9][a-z0-9/_-]{0,47}$/.test('free-alert-low')
    && !/'free-alert-low'/.test(fs.readFileSync(path.join(ROOT, 'backend/src/attribution.js'), 'utf8').match(/SERVER_EVENTS = new Set\(\[[^\]]*\]/)[0]));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
