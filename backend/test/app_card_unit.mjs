/* Unit: the Cars app card's rules in docs/app.js (2026-11-30, GET THE APP
 * AFTER THE FIRST CARS), loaded out of the real file:
 *   phone     appCardPlatform: an iPhone or an Android phone only; never a
 *             desktop, an iPad (it reports as a Mac) or an Android tablet
 *   14 days   appCardQuiet: a "not now" holds for 14 days, then the card may
 *             come back; nothing stored, junk, or a time far in the future
 *             is no "not now"
 *   storage   appCardQuietNow / appCardNotNow with storage that throws: no
 *             error, and the "not now" still holds for the visit (memory)
 *   wiring    the card's link is yardscout.io/app with its tag; the card is
 *             never wanted in the app shells; the banner shares the clock
 * Run: node backend/test/app_card_unit.mjs   (APP_JS=<path> for another copy) */
import fs from 'node:fs';
import vm from 'node:vm';

const APP = process.env.APP_JS || new URL('../../docs/app.js', import.meta.url);
const src = fs.readFileSync(APP, 'utf8');
const lines = src.split('\n');
let pass = 0, fail = 0;
const check = (name, ok, d = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + d}`); ok ? pass++ : fail++; };
function fn(name) {
  const start = lines.findIndex(l => l.startsWith(`function ${name}(`));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return end < 0 ? null : lines.slice(start, end + 1).join('\n');
}
const konst = (name) => lines.find(l => l.startsWith(`const ${name} = `)) || null;

const parts = ['APP_CARD_KEY', 'APP_CARD_QUIET_MS', 'APP_CARD_HREF'].map(konst)
  .concat(['appCardPlatform', 'appCardQuiet', 'appCardQuietNow', 'appCardNotNow'].map(fn));
check('app.js has the app card constants and functions', parts.every(Boolean), JSON.stringify(parts.map(Boolean)));
if (!parts.every(Boolean)) { console.log(`\n${pass} passed, ${fail + 1} failed`); process.exit(1); }

function boot(storage) {
  const ctx = { localStorage: storage, Date };
  vm.createContext(ctx);
  new vm.Script('let _appCardGone = false;\n' + parts.join('\n')
    + '\nglobalThis.__api = { appCardPlatform, appCardQuiet, appCardQuietNow, appCardNotNow, APP_CARD_KEY, APP_CARD_QUIET_MS, APP_CARD_HREF };').runInContext(ctx);
  return ctx.__api;
}
const mem = () => { const s = {}; return { s, getItem: (k) => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: (k) => { delete s[k]; } }; };

/* ---------- phone ---------- */
{
  const { appCardPlatform: p } = boot(mem());
  const UA = {
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1',
    android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
    androidTablet: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    ipadOld: 'Mozilla/5.0 (iPad; CPU OS 12_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.0 Mobile/15E148 Safari/604.1',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
    headless: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/124.0 Safari/537.36',
  };
  check('phone: iPhone Safari and iPhone Chrome are iOS', p(UA.iphone) === 'ios' && p(UA.iphoneChrome) === 'ios');
  check('phone: an Android phone is Android', p(UA.android) === 'android');
  check('phone: an Android tablet (no "Mobile") is not a phone', p(UA.androidTablet) === null);
  check('phone: an iPad, new or old, is not a phone', p(UA.ipad) === null && p(UA.ipadOld) === null);
  check('phone: Mac, Windows, Linux desktops are not phones', p(UA.mac) === null && p(UA.win) === null && p(UA.headless) === null);
  check('phone: no user agent is not a phone', p('') === null && p(undefined) === null);
}

/* ---------- 14 days ---------- */
{
  const { appCardQuiet: q, APP_CARD_QUIET_MS: D } = boot(mem());
  const now = Date.UTC(2026, 10, 30, 12);
  check('14 days: is 14 days', D === 14 * 86400000);
  check('14 days: nothing stored is no "not now"', q(null, now) === false && q('', now) === false && q(undefined, now) === false);
  check('14 days: junk is no "not now"', q('1', now) === false && q('yes', now) === false && q('-5', now) === false && q('NaN', now) === false);
  check('14 days: just now holds', q(String(now), now) === true);
  check('14 days: 13 days ago holds', q(String(now - 13 * 86400000), now) === true);
  check('14 days: 14 days ago it may come back', q(String(now - 14 * 86400000), now) === false && q(String(now - 30 * 86400000), now) === false);
  check('14 days: a few hours ahead (clock moved back) holds', q(String(now + 3 * 3600000), now) === true);
  check('14 days: a time far in the future is ignored', q(String(now + 400 * 86400000), now) === false);
}

/* ---------- storage ---------- */
{
  const m = mem();
  const a = boot(m);
  check('storage: fresh browser, no "not now"', a.appCardQuietNow() === false);
  a.appCardNotNow();
  check('storage: a "not now" is stored as the time in ms', /^\d{13}$/.test(m.s[a.APP_CARD_KEY] || ''), JSON.stringify(m.s));
  check('storage: and holds', a.appCardQuietNow() === true);
  check('storage: a later visit (new page, same storage) still holds', boot(m).appCardQuietNow() === true);
  const broken = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} };
  const b = boot(broken);
  let threw = false, quiet0, quiet1;
  try { quiet0 = b.appCardQuietNow(); b.appCardNotNow(); quiet1 = b.appCardQuietNow(); } catch (e) { threw = true; }
  check('storage that throws: no error', !threw);
  check('storage that throws: shown, and a "not now" holds for the visit', quiet0 === false && quiet1 === true);
}

/* ---------- wiring ---------- */
{
  const { APP_CARD_HREF: href } = boot(mem());
  const u = new URL(href);
  check('wiring: the button goes to yardscout.io/app', u.origin === 'https://yardscout.io' && u.pathname === '/app', href);
  check('wiring: tagged utm_source=web, utm_medium=cars, utm_campaign=app-card',
    u.searchParams.get('utm_source') === 'web' && u.searchParams.get('utm_medium') === 'cars' && u.searchParams.get('utm_campaign') === 'app-card', href);
  const wanted = fn('appCardWanted') || '';
  check('wiring: never wanted in the app shells, a shared car, for Pro, an installed web app, or under a guess',
    /IS_NATIVE/.test(wanted) && /focusedCarKey/.test(wanted) && /isPro\(\)/.test(wanted) && /display-mode: standalone/.test(wanted) && /locationIsGuess\(\)/.test(wanted) && /ownCenter\(\)/.test(wanted));
  check('wiring: the platform is the phone test, off in the shells', /^let _appCardPlatform = IS_NATIVE \? null : appCardPlatform\(navigator\.userAgent\);$/m.test(src));
  check('wiring: the banner shares the clock (held while quiet; its ✕ starts it)',
    /if \(!forced && appCardQuietNow\(\)\) return;/.test(src) && /localStorage\.setItem\('ys_app_promo', '1'\);\n\s+el\.style\.display = 'none';\n\s+appCardNotNow\(\);/.test(src));
  check('wiring: placed by renderLive after the watch strip (the feed alert card went 2026-12-13)', /feedPlaceStrip\(\);[^\n]*\n\s+feedPlaceAppCard\(\);/.test(src));
  check('wiring: copy says no "first", "only" or "largest"', !/\b(first|only|largest)\b/i.test((fn('appCardHtml') || '').replace(/<[^>]+>/g, ' ')));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
