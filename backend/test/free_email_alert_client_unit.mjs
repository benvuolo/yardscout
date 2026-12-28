/* Unit test: the client half of the free emailed alert (docs/app.js, block
 * FREE EMAILED ALERT ON THE WEB). Loads the REAL pure functions and consts
 * out of docs/app.js into a vm context (as funnel_counters_unit.mjs does) and
 * checks them against the server's own rules (backend/src).
 *
 *   who      offered to a free visitor on the website only (not Pro, not the
 *            app shells)
 *   limits   the distance is the free instant push's 50 mi on both sides; a
 *            wider watch is clamped, a narrower one kept
 *   copy     what is sent is a COPY of free criteria only (rule 6: the stored
 *            watch object is not touched), centre rounded to ~1 km
 *   wording  never "instant", never "every time"; says the limit plainly
 *   events   the app sends shown/asked; confirmed/first-email are the API's
 *   code     the 6-digit code from the email (2026-12-25): six digits out of
 *            what was typed or pasted, how long the page asks by itself, the
 *            request the API's route expects
 *   strip    which ask the Cars watch strip makes (stripAskKind, 2026-11-18):
 *            the alert for one model, the Monday email otherwise
 *
 * Run: node backend/test/free_email_alert_client_unit.mjs */
import fs from 'node:fs';
import vm from 'node:vm';
import { FREE_INSTANT_RADIUS_MI as SERVER_INSTANT_MI } from '../src/devices.js';
import { sanitizeFreeAlertWatch, FREE_ALERT_RADIUS_MI as SERVER_ALERT_MI, FREE_ALERT_CODE_EVENT, FREE_ALERT_CODE_WRONG_EVENT } from '../src/free_email_alert.js';
import { watchLabel, RECAP_MAX_WATCHES, CONFIRM_TTL_MS as SERVER_CONFIRM_MS } from '../src/recap_signup.js';

const APP = process.env.APP_JS || new URL('../../docs/app.js', import.meta.url);
const src = fs.readFileSync(APP, 'utf8');
const lines = src.split('\n');

let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`);
  if (!ok) failures++;
};

// The whole file still parses (compiled, not run).
let parsed = true, parseErr = '';
try { new vm.Script(src, { filename: 'app.js' }); } catch (e) { parsed = false; parseErr = String(e && e.message); }
check('docs/app.js parses', parsed, parseErr);

function fn(name) {
  const start = lines.findIndex(l => l.startsWith(`function ${name}(`) || l.startsWith(`async function ${name}(`));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return end < 0 ? null : lines.slice(start, end + 1).join('\n');
}
function konst(name) {
  const start = lines.findIndex(l => l.startsWith(`const ${name} = `));
  if (start < 0) return null;
  if (/;\s*(\/\/.*)?$/.test(lines[start])) return lines[start];
  const end = lines.findIndex((l, i) => i > start && /^([}\]]\)?;|\s+\+ .*;$)/.test(l));
  return end < 0 ? null : lines.slice(start, end + 1).join('\n');
}

const FNS = ['falertOffered', 'falertRadiusMi', 'falertLabel', 'falertWatchBody', 'falertFail', 'haversineMiles', 'falertCovers', 'stripAskKind', 'falertDigits', 'falertCodeAsking'];
const CONSTS = ['FREE_EMAIL_ALERT_RADIUS_MI', 'FREE_INSTANT_RADIUS_MI', 'FREE_WATCH_LIMIT', 'FUNNEL_EVENTS', 'FALERT_LIMIT_NOTE', 'FALERT_INTRO_HTML', 'RECAP_MAX', 'FALERT_CODE_ASK_MS', 'FALERT_PENDING_MS'];
const parts = {};
for (const n of CONSTS) { parts[n] = konst(n); check(`app.js has const ${n}`, !!parts[n]); }
for (const n of FNS) { parts[n] = fn(n); check(`app.js has function ${n}`, !!parts[n]); }
if (failures) { console.log(`\n${failures} FAILURES`); process.exit(1); }

const ctx = vm.createContext({ Math, JSON, String, Number });
vm.runInContext([...CONSTS, ...FNS].map(n => parts[n]).join('\n')
  + '\n;globalThis.__x = { falertOffered, falertRadiusMi, falertLabel, falertWatchBody, falertFail, falertCovers, stripAskKind, FREE_EMAIL_ALERT_RADIUS_MI, FREE_INSTANT_RADIUS_MI, FREE_WATCH_LIMIT, FUNNEL_EVENTS, FALERT_LIMIT_NOTE, FALERT_INTRO_HTML, RECAP_MAX, falertDigits, falertCodeAsking, FALERT_CODE_ASK_MS, FALERT_PENDING_MS };', ctx);
const A = ctx.__x;

/* ---- who ---- */
check('offered: a free visitor on the website', A.falertOffered(false, false) === true);
check('not offered to Pro', A.falertOffered(false, true) === false);
check('not offered in the app shells (free or Pro)', A.falertOffered(true, false) === false && A.falertOffered(true, true) === false);

/* ---- the distance: one number everywhere ---- */
check('client distance = the client free instant push constant', A.FREE_EMAIL_ALERT_RADIUS_MI === A.FREE_INSTANT_RADIUS_MI);
check('client distance = the server constants (devices.js, free_email_alert.js): 50 mi',
  A.FREE_EMAIL_ALERT_RADIUS_MI === SERVER_INSTANT_MI && SERVER_ALERT_MI === SERVER_INSTANT_MI && SERVER_INSTANT_MI === 50);
check('a 250 mi watch is covered for 50 mi', A.falertRadiusMi({ radiusMi: 250 }) === 50);
check('a 25 mi watch keeps its 25 mi', A.falertRadiusMi({ radiusMi: 25 }) === 25);
check('a watch with no radius (made before the picker, or "Anywhere") gets the 50', A.falertRadiusMi({}) === 50 && A.falertRadiusMi({ radiusMi: null }) === 50);
check('only the first 5 watches can carry it (the free watch limit)', A.FREE_WATCH_LIMIT === 5);

/* ---- what is sent: a copy of free criteria ---- */
const stored = { make: 'Toyota', model: '4Runner', yrMin: 2003, yrMax: 2009, matchOnly: true, radiusMi: 250,
  lat: 40.76012, lng: -111.89123, addedAt: '2026-11-12T10:00:00.000Z~abc123', driveFilter: '4x4', trimFilter: 'SR5', serverId: 'x1' };
const before = JSON.stringify(stored);
const body = A.falertWatchBody(stored, null);
check('the copy: make, model, years, rounded centre, radius 50', JSON.stringify(body) === JSON.stringify({ make: 'Toyota', model: '4Runner',
  yearMin: 2003, yearMax: 2009, lat: 40.76, lng: -111.89, radiusMi: 50 }), JSON.stringify(body));
check('no trim, drive, "parts only", addedAt or server id in it', !/SR5|4x4|matchOnly|addedAt|abc123|serverId/.test(JSON.stringify(body)));
check('the stored watch object is untouched (rule 6)', JSON.stringify(stored) === before);
const legacy = { make: 'Honda', model: 'Civic', yrMin: null, yrMax: null };
check('a watch with no centre follows the visitor\'s own place', JSON.stringify(A.falertWatchBody(legacy, { lat: 33.4484, lng: -112.074 }))
  === JSON.stringify({ make: 'Honda', model: 'Civic', yearMin: null, yearMax: null, lat: 33.45, lng: -112.07, radiusMi: 50 }));
check('...and cannot carry the alert when there is no place at all', A.falertWatchBody(legacy, null) === null);
check('a watch with no make cannot carry it', A.falertWatchBody({ model: 'Civic', lat: 1, lng: 1, radiusMi: 50 }, null) === null);
check('the server accepts the copy and keeps the same thing', (() => {
  const s = sanitizeFreeAlertWatch(JSON.parse(JSON.stringify(body)));
  return s && s.make === 'Toyota' && s.model === '4Runner' && s.year_min === 2003 && s.year_max === 2009 && s.lat === 40.76 && s.lng === -111.89 && s.radius_mi === 50;
})());

/* ---- the label is the same text on both sides (the card compares them) ---- */
for (const e of [stored, legacy, { make: 'Ford', model: '', yrMin: 1999, yrMax: null, lat: 1, lng: 1, radiusMi: 10 },
  { make: 'Mercedes-Benz', model: 'Sprinter 2500', yrMin: null, yrMax: 2012, lat: 1, lng: 1, radiusMi: 50 },
  { make: 'Toyota', model: 'Tacoma', yrMin: 2002, yrMax: 2002, lat: 1, lng: 1, radiusMi: 50 }]) {
  const s = sanitizeFreeAlertWatch(A.falertWatchBody(e, { lat: 1, lng: 1 }));
  check(`label "${A.falertLabel(e)}" = the server's`, A.falertLabel(e) === watchLabel(s), watchLabel(s));
}
check('one year reads as that year, not "2002–2002"', A.falertLabel({ make: 'Toyota', model: 'Tacoma', yrMin: 2002, yrMax: 2002 }) === '2002 Toyota Tacoma');
check('an alert put on before that keeps matching its watch (falertState rewrites the old text)', (() => {
  const c = vm.createContext({ Date, JSON, String, localStorage: { getItem: () => JSON.stringify({ email: 'v@example.com', state: 'on', sub: 'x', label: '2002–2002 Toyota Tacoma' }) } });
  vm.runInContext(`${konst('FALERT_KEY')}\n${konst('FALERT_PENDING_MS')}\n${fn('falertState')}\n;globalThis.__s = falertState();`, c);
  return c.__s && c.__s.label === '2002 Toyota Tacoma';
})());

/* ---- the near-miss line leaves out what the email alert covers ---- */
{
  // Phoenix watch, 50 mi copy; on since 2026-11-10 noon UTC.
  const DAY = 86400000;
  const onAt = Date.parse('2026-11-10T12:00:00Z');
  const st = { email: 'v@example.com', state: 'on', sub: 'x', onAt };
  const w = { make: 'Toyota', model: '4Runner', radiusMi: 100, lat: 33.45, lng: -112.07, addedAt: 'k' };
  const near = { lat: 33.6, lng: -112.2 };      // ~13 mi away
  const far = { lat: 34.54, lng: -112.47 };     // Prescott, ~78 mi: inside the watch's 100, outside the alert's 50
  const after = Date.parse('2026-11-12T00:00:00Z'), sameDay = Date.parse('2026-11-10T00:00:00Z'), before = onAt - 3 * DAY;
  check('covers: a car in range listed after the alert went on', A.falertCovers(w, near, st, null, after) === true);
  check('covers: the day it went on counts as covered (the yard date has no time)', A.falertCovers(w, near, st, null, sameDay) === true);
  check('not covered: listed days before the alert went on (a real near-miss)', A.falertCovers(w, near, st, null, before) === false);
  check('not covered: outside the alert\'s 50 mi, even inside the watch\'s own radius', A.falertCovers(w, far, st, null, after) === false);
  check('not covered: the alert is only pending (no click yet)', A.falertCovers(w, near, { ...st, state: 'pending' }, null, after) === false);
  check('not covered: no alert at all', A.falertCovers(w, near, null, null, after) === false);
  check('unknown start (no onAt): every car in range counts as covered', A.falertCovers(w, near, { ...st, onAt: undefined }, null, before) === true
    && A.falertCovers(w, far, { ...st, onAt: undefined }, null, before) === false);
  check('a watch with no centre of its own follows the visitor\'s place', A.falertCovers({ make: 'Toyota', model: '4Runner' }, near, st, { lat: 33.45, lng: -112.07 }, after) === true
    && A.falertCovers({ make: 'Toyota', model: '4Runner' }, near, st, null, after) === false);
  check('a 10 mi watch: its own 10 mi, not 50', A.falertCovers({ ...w, radiusMi: 10 }, near, st, null, after) === false);
  check('a car with no coordinates is not covered', A.falertCovers(w, { lat: null, lng: null }, st, null, after) === false);
  check('covers() leaves the stored watch untouched', JSON.stringify(w) === JSON.stringify({ make: 'Toyota', model: '4Runner', radiusMi: 100, lat: 33.45, lng: -112.07, addedAt: 'k' }));
}

/* ---- the code from the email (2026-12-25) ---- */
{
  const D = A.falertDigits;
  check('code: six digits out of what was typed, pasted or filled in', D('482913') === '482913' && D('482 913') === '482913' && D(' 482-913.') === '482913' && D('Your code: 482913') === '482913');
  check('code: fewer stay fewer, more are cut, a leading 0 stays, nothing is nothing', D('4829') === '4829' && D('48291344') === '482913' && D('004821') === '004821' && D('abc') === '' && D(null) === '' && D(undefined) === '');
  check('code: digits typed on after a refused code start a new one', D('4829124', '482912') === '4' && D('482912482913', '482912') === '482913' && D('482912', '482912') === '482912' && D('48291', '482912') === '48291' && D('4829134', '') === '482913' && D('5829124', '482912') === '582912');
  const now = Date.parse('2026-12-25T18:00:00Z'), st = { email: 'v@example.com', state: 'pending', code: 1, at: now - 60000 };
  check('code: the page asks by itself for a day after the email went out', A.falertCodeAsking(st, now) === true && A.FALERT_CODE_ASK_MS === 86400000
    && A.falertCodeAsking({ ...st, at: now - 86400000 + 1000 }, now) === true && A.falertCodeAsking({ ...st, at: now - 86400000 }, now) === false);
  check('code: ...not once the toast was closed, not without a code, not when it is on or was never asked for', !A.falertCodeAsking({ ...st, hush: 1 }, now)
    && !A.falertCodeAsking({ ...st, code: undefined }, now) && !A.falertCodeAsking({ ...st, state: 'on' }, now) && !A.falertCodeAsking(null, now) && !A.falertCodeAsking({ ...st, at: undefined }, now));
  check('code: the card asks as long as the server takes it (both 7 days)', A.FALERT_PENDING_MS === SERVER_CONFIRM_MS, String(SERVER_CONFIRM_MS));
  const send = fn('falertCodeSubmit') || '', index = fs.readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  check('code: the request is the one the API routes: POST /v1/free-alert/code {email, code}', /recapPost\('\/v1\/free-alert\/code', \{ email: st\.email, code \}\)/.test(send) && index.includes("'/v1/free-alert/code'"));
  check('code: the app counts nothing for it (the API does)', !/track\(|sendEvent\(/.test(send));
}

/* ---- the Cars watch strip: which ask it makes (stripAskKind, 2026-11-18) ---- */
{
  const K = (o) => A.stripAskKind({ native: false, pro: false, located: true, models: 1, full: false, falertOpen: true, recapNo: false, recapOn: false, ...o });
  check('strip: one model, free, on the website, a location, no alert here: the free email alert', K({}) === 'falert');
  check('strip: the Monday email dismissed this visit does not hide the alert\'s ask', K({ recapNo: true }) === 'falert');
  check('strip: a confirmed Monday subscriber is offered the alert too (their address is filled in)', K({ recapOn: true }) === 'falert');
  check('strip: two models: the Monday email', K({ models: 2 }) === 'recap');
  check('strip: the whole make (no model picked): the Monday email, not the one alert', K({ models: 0 }) === 'recap');
  check(`strip: more than ${A.RECAP_MAX} models: the plain strip`, K({ models: A.RECAP_MAX + 1 }) === '' && K({ models: A.RECAP_MAX }) === 'recap');
  check('strip: the toast\'s rule says no (an alert on or pending here, or declined this visit): the Monday email', K({ falertOpen: false }) === 'recap');
  check('strip: ...and "Add" for a confirmed Monday subscriber', K({ falertOpen: false, recapOn: true }) === 'recap-add');
  check('strip: both declined this visit: the plain strip', K({ falertOpen: false, recapNo: true }) === '');
  check('strip: a full free list (no new watch can carry it): not the alert', K({ full: true }) === 'recap');
  check('strip: Pro, the app shells, or no location: the plain strip', K({ pro: true }) === '' && K({ native: true }) === '' && K({ located: false }) === ''
    && K({ native: true, models: 2 }) === '' && K({ pro: true, falertOpen: false }) === '');
  check('strip: the Monday email\'s model cap is the server\'s (RECAP_MAX_WATCHES)', A.RECAP_MAX === RECAP_MAX_WATCHES);
  // One rule for the toast and the strip (falertAskOpen), not two copies.
  const open = fn('falertAskOpen') || '', pickFn = fn('falertToastPick') || '', strip = fn('stripMailHtml') || '';
  check('strip: the toast and the strip ask the same rule (falertAskOpen: free web visitor, no alert here, not declined)',
    /falertOffered\(IS_NATIVE, isPro\(\)\) && !falertState\(\) && !falertToastDismissed\(\)/.test(open)
    && /falertAskOpen\(\)/.test(pickFn) && /falertOpen: falertAskOpen\(\)/.test(strip) && !/falertState\(\)|falertToastDismissed\(\)/.test(strip), open);
  check('strip: its request and reply are the toast\'s own (falertToastSubmit), no second copy', /falertToastSubmit\(el, entries\[0\]/.test(src));
}

/* ---- wording ---- */
const htmlFns = ['falertAskHtml', 'falertPendingHtml', 'falertOnHtml', 'handleFalertHash', 'falertCheck', 'falertTurnOff', 'falertToastHtml', 'falertToastSubmit', 'stripMailHtml', 'falertWaitHtml', 'falertOnLineHtml', 'falertSayOn', 'falertCodeSubmit', 'falertCodeToast'].map(fn);
check('the card builders (and the watch toast\'s and the strip\'s offer) are there', htmlFns.every(Boolean));
check('the watch toast\'s offer has no Pro prompt either', !/openUpgradeSheet|proBoxHtml|pro-box|See Pro/.test(htmlFns.slice(6, 8).join('\n')));
{
  // The strip's alert ask: no Pro prompt inside the .mail-ask box (the
  // strip's own Pro box, stripProHtml, comes after it, outside the ask).
  const fa = (fn('stripMailHtml') || '').match(/if \(kind === 'falert'\) \{[\s\S]*?\n  \}/);
  const ask = fa ? (fa[0].match(/<div class="mail-ask strip-ask">[\s\S]*?<\/div>\$\{stripProHtml\(/) || [''])[0].replace(/\$\{stripProHtml\($/, '') : '';
  check('the strip\'s alert ask: found, "usually the same day", one car, no account', !!ask && /usually the same day\. One car, one address, no account\./.test(ask), ask.slice(0, 200));
  check('the strip\'s alert ask has no Pro prompt inside it', !!ask && !/openUpgradeSheet|proBoxHtml|stripProHtml|pro-box|See Pro|\bPro\b/.test(ask));
  check('the strip\'s alert ask never says "Monday"', !!ask && !/Monday/.test(ask));
}
const copy = htmlFns.join('\n') + A.FALERT_LIMIT_NOTE + A.FALERT_INTRO_HTML;
check('never "instant", "every time", "always" or "guarantee"', !/instant|every time|always|guarantee/i.test(copy), (copy.match(/.{30}(instant|every time|always|guarantee).{30}/i) || [''])[0]);
check('says "usually the same day"', /usually the same day/.test(copy));
check('says plainly that an email can be late or skipped', /can arrive late or be skipped/.test(A.FALERT_LIMIT_NOTE));
check('the intro sentence: one watch emailed, within 50 mi, on this website', /On this website, free gets <strong>one watch emailed<\/strong>/.test(A.FALERT_INTRO_HTML)
  && /within 50&nbsp;mi/.test(A.FALERT_INTRO_HTML));
check('no Pro prompt in the card (no upgrade sheet, no Pro box)', !/openUpgradeSheet|proBoxHtml|pro-box|See Pro/.test(htmlFns.slice(0, 3).join('\n')));

/* ---- what a refusal says ---- */
const GENERIC = 'We could not reach our server. Your watch is saved here; try again in a minute.';
check('the daily limit and "too many" are said in the API\'s own words', A.falertFail({ status: 503, data: { message: 'limit reached' } }) === 'limit reached'
  && A.falertFail({ status: 429, data: { message: 'too many' } }) === 'too many' && A.falertFail({ status: 400, data: { message: 'Enter a valid email address.' } }) === 'Enter a valid email address.');
check('the API not deployed yet (404), an error (500) or offline: "could not reach", never "No such endpoint"',
  A.falertFail({ status: 404, data: { message: 'No such endpoint.' } }) === GENERIC && A.falertFail({ status: 500, data: { message: 'Internal error.' } }) === GENERIC
  && A.falertFail({ status: 0, data: {} }) === GENERIC && A.falertFail(null) === GENERIC);

/* ---- events ---- */
check('the app counts "shown" and "asked"', A.FUNNEL_EVENTS['free-alert-shown'] === 'free-alert-shown' && A.FUNNEL_EVENTS['free-alert-asked'] === 'free-alert-asked');
check('...and never sends the ones the API counts', !Object.values(A.FUNNEL_EVENTS).some(v => ['free-alert-confirmed', 'free-alert-first-email', FREE_ALERT_CODE_EVENT, FREE_ALERT_CODE_WRONG_EVENT].includes(v)));

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS');
process.exit(failures ? 1 : 0);
