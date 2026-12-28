/* Email-alerts e2e against `wrangler dev` (run by test/e2e-email.sh).
 *
 * Exercises the whole web-Pro email flow: entitlement-token-gated watch sync,
 * the post-commit dispatch hook, per-(email, vehicle) dedupe, signed one-click
 * unsubscribe (GET page + RFC 8058 POST), and the send-time Pro gate (lapsed
 * entitlement = no email). DEV_MODE has no Resend key, so "delivered" means
 * the DEV log-and-succeed path marked the dedupe bookkeeping — the real
 * Resend send is verified against production separately.
 */
import { createHmac, randomBytes, createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { vindexBucket } from '../src/util.js';
import { usWeekday } from '../src/alerts.js';
import { mergeBrowserList, watchKey } from '../src/email_alerts.js';

const BASE = process.env.YS_TEST_BASE || 'http://localhost:8793';
const ADMIN = { 'x-admin-secret': 'dev-admin-secret-change-me' };
const UPLOAD = { 'x-upload-token': 'dev-upload-token-change-me' };
const UNSUB_SECRET = 'dev-unsub-secret-change-me';

let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
  if (!cond) failures++;
}

async function api(path, opts = {}) {
  const r = await fetch(BASE + path, opts);
  const text = await r.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { __raw: text }; }
  return { status: r.status, data };
}
const J = (body, headers = {}) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
});
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

const EMAIL = 'emailwatcher@test.dev';
const TOKEN = randomBytes(32).toString('hex');

/* ---- 1. entitlement + sync gating ---- */
let r = await api('/v1/email-alerts/sync', J({ token: 'f'.repeat(64), watches: [] }));
check('unknown token rejected (401)', r.status === 401 && r.data.error === 'bad_token');

r = await api('/v1/admin/test/ent', J({ email: EMAIL, token: TOKEN }, ADMIN));
check('test entitlement seeded (DEV seam)', r.status === 200 && r.data.ok);

const WATCH = { make: 'Toyota', model: '4Runner', yearMin: 1996, yearMax: 2002,
  lat: 40.76, lng: -111.89, radiusMi: 100 };
r = await api('/v1/email-alerts/sync', J({ token: TOKEN, watches: [WATCH] }));
check('pro sync accepted', r.status === 200 && r.data.ok && r.data.email === EMAIL, JSON.stringify(r.data));
check('sync enabled by default', r.data.enabled === true);

r = await api('/v1/email-alerts/status?token=' + TOKEN);
check('status: enabled, 1 watch', r.data.enabled === true && r.data.watches === 1 && r.data.pro === true,
  JSON.stringify(r.data));

/* ---- 2. commit hook: one matching arrival → one email; dedupe holds ---- */
const arrivals = [
  { id: 9111, year: 1998, make: 'Toyota', model: '4Runner', row: '42', dateAdded: '2026-10-19',
    location: 'Utah Pick-A-Part - Ogden', city: 'Ogden', state: 'UT', lat: 41.19, lng: -111.94 },
  { id: 9222, year: 1998, make: 'Toyota', model: '4Runner', row: '9', dateAdded: '2026-10-19',
    location: 'Pick-n-Pull - Sacramento', city: 'Sacramento', state: 'CA', lat: 38.5, lng: -121.4 }, // outside radius
  { id: 9333, year: 2019, make: 'Honda', model: 'Civic', row: '1', dateAdded: '2026-10-19',
    location: 'Utah Pick-A-Part - Ogden', city: 'Ogden', state: 'UT', lat: 41.19, lng: -111.94 },    // wrong car
];
const commitBody = { directory: { yards: [], scrapedAt: new Date().toISOString() }, manifest: {}, newArrivals: arrivals };
r = await api('/v1/admin/inventory/commit', J(commitBody, UPLOAD));
check('commit accepted with arrivals', r.status === 200 && r.data.arrivals === 3);
await sleep(2500); // waitUntil dispatch

// If the commit hook dispatched (and marked dedupe), re-running the exact
// production dispatch path with the same arrivals must send nothing.
r = await api('/v1/admin/email-alerts/dispatch', J({ arrivals }, ADMIN));
check('commit hook emailed once — manual re-dispatch dedupes to zero',
  r.status === 200 && r.data.users === 0 && r.data.emails === 0, JSON.stringify(r.data));

/* ---- 3. a genuinely new arrival emails exactly once ---- */
const arrival2 = [{ id: 9444, year: 1999, make: 'Toyota', model: '4Runner', row: '7', dateAdded: '2026-10-20',
  location: 'Utah Pick-A-Part - Ogden', city: 'Ogden', state: 'UT', lat: 41.19, lng: -111.94 }];
r = await api('/v1/admin/email-alerts/dispatch', J({ arrivals: arrival2 }, ADMIN));
check('new arrival → one user, one email', r.data.users === 1 && r.data.emails === 1, JSON.stringify(r.data));
r = await api('/v1/admin/email-alerts/dispatch', J({ arrivals: arrival2 }, ADMIN));
check('same arrival again → dedupe sends nothing', r.data.users === 0 && r.data.emails === 0, JSON.stringify(r.data));

/* ---- 3b. a watch for one engine (Pro, 2026-12-23): only cars whose listing
 * or VIN says that engine; the scan sends it with each new car ---- */
const EMAIL3 = 'engine-watcher@test.dev', TOKEN3 = randomBytes(32).toString('hex');
const RANGER = { make: 'Ford', model: 'Ranger', lat: 40.76, lng: -111.89, radiusMi: 100 };
const ranger = (id, engine) => ({ id, year: 1999, make: 'Ford', model: 'Ranger', row: '7', dateAdded: '2026-10-20',
  location: 'Utah Pick-A-Part - Ogden', city: 'Ogden', state: 'UT', lat: 41.19, lng: -111.94, ...(engine ? { engine } : {}) });
await api('/v1/admin/test/ent', J({ email: EMAIL3, token: TOKEN3 }, ADMIN));
r = await api('/v1/email-alerts/sync', J({ token: TOKEN3, watches: [{ ...RANGER, engineFilter: '2.3' }] }));
check('watch for a 2.3L Ranger accepted', r.status === 200 && r.data.ok, JSON.stringify(r.data));
r = await api('/v1/admin/email-alerts/dispatch', J({ arrivals: [ranger(9701, '4.0:6'), ranger(9702, '')] }, ADMIN));
check('a 4.0 and one that names no engine → no email', r.data.users === 0 && r.data.emails === 0, JSON.stringify(r.data));
r = await api('/v1/admin/email-alerts/dispatch', J({ arrivals: [ranger(9703, '2.3:4')] }, ADMIN));
check('a 2.3 → one email', r.data.users === 1 && r.data.emails === 1, JSON.stringify(r.data));
// Through a commit: the engine is stored with the arrival, so a watch made
// afterwards seeds (never alerts on) the 2.3 already there, and only that.
r = await api('/v1/admin/inventory/commit', J({ ...commitBody, newArrivals: [ranger(9711, '2.3:4'), ranger(9712, '4.0:6'), ranger(9713, '')] }, UPLOAD));
check('commit with engines accepted', r.status === 200 && r.data.arrivals === 3, JSON.stringify(r.data));
await sleep(2500); // waitUntil dispatch
r = await api('/v1/admin/email-alerts/dispatch', J({ arrivals: [ranger(9711, '2.3:4')] }, ADMIN));
check('the commit told the 2.3 watcher already', r.data.emails === 0, JSON.stringify(r.data));
const EMAIL4 = 'engine-late@test.dev', TOKEN4 = randomBytes(32).toString('hex');
await api('/v1/admin/test/ent', J({ email: EMAIL4, token: TOKEN4 }, ADMIN));
r = await api('/v1/email-alerts/sync', J({ token: TOKEN4, watches: [{ ...RANGER, engineFilter: 'c4' }] }));
check('a later watch for any 4-cylinder seeds the stored 2.3 only', r.status === 200 && r.data.seeded === 1, JSON.stringify(r.data));
for (const token of [TOKEN3, TOKEN4]) await api('/v1/email-alerts/sync', J({ token, watches: [RANGER], enabled: false }));   // later steps test one subscriber

/* ---- 4. watch creation never alerts on cars already on the lot ---- */
const EMAIL2 = 'late-subscriber@test.dev';
const TOKEN2 = randomBytes(32).toString('hex');
await api('/v1/admin/test/ent', J({ email: EMAIL2, token: TOKEN2 }, ADMIN));
r = await api('/v1/email-alerts/sync', J({ token: TOKEN2, watches: [WATCH] }));
check('late subscriber sync seeds current matches', r.status === 200 && r.data.seeded >= 1,
  `seeded=${r.data.seeded}`);
// Re-dispatch the COMMITTED arrivals (the ones storeArrivals snapshotted and
// sync therefore seeded): the late subscriber must not hear about them, and
// the original user already did (dedupe).
r = await api('/v1/admin/email-alerts/dispatch', J({ arrivals }, ADMIN));
check('late subscriber NOT emailed about pre-existing cars', r.data.users === 0 && r.data.emails === 0,
  JSON.stringify(r.data));
// Retire the second user so later steps test exactly one subscriber.
r = await api('/v1/email-alerts/sync', J({ token: TOKEN2, watches: [WATCH], enabled: false }));
check('late subscriber turned off', r.status === 200 && r.data.enabled === false);

/* ---- 5. unsubscribe: signed link (GET page), RFC 8058 POST, channel-only ---- */
const sig = createHmac('sha256', 'ys-unsub:' + UNSUB_SECRET).update(EMAIL).digest('hex');
const e64 = Buffer.from(EMAIL).toString('base64url');

r = await api(`/v1/email-alerts/unsubscribe?e=${e64}&sig=${'0'.repeat(64)}`);
check('tampered unsubscribe signature rejected', r.status === 400);

const page = await fetch(`${BASE}/v1/email-alerts/unsubscribe?e=${e64}&sig=${sig}`);
const pageHtml = await page.text();
check('unsubscribe GET renders confirmation page', page.status === 200 && /unsubscribed/i.test(pageHtml));

r = await api(`/v1/email-alerts/unsubscribe?e=${e64}&sig=${sig}`, { method: 'POST' });
check('one-click POST unsubscribe ok (idempotent)', r.status === 200 && r.data.unsubscribed === true);

r = await api('/v1/email-alerts/status?token=' + TOKEN);
check('status reflects unsubscribe; Pro untouched', r.data.enabled === false && r.data.pro === true,
  JSON.stringify(r.data));

const arrival3 = [{ id: 9555, year: 2000, make: 'Toyota', model: '4Runner', row: '3', dateAdded: '2026-10-20',
  location: 'Utah Pick-A-Part - Ogden', city: 'Ogden', state: 'UT', lat: 41.19, lng: -111.94 }];
r = await api('/v1/admin/email-alerts/dispatch', J({ arrivals: arrival3 }, ADMIN));
check('unsubscribed user gets nothing', r.data.users === 0 && r.data.emails === 0, JSON.stringify(r.data));

/* ---- 6. re-enable from the app, then entitlement lapses → no email ---- */
r = await api('/v1/email-alerts/sync', J({ token: TOKEN, watches: [WATCH], enabled: true }));
check('toggle back on re-enables', r.status === 200 && r.data.enabled === true);

// Lapse the entitlement (expired yesterday) — sync must 403, dispatch must skip.
await api('/v1/admin/test/ent', J({ email: EMAIL, token: TOKEN,
  expiresAt: new Date(Date.now() - 86400_000).toISOString() }, ADMIN));
r = await api('/v1/email-alerts/sync', J({ token: TOKEN, watches: [WATCH] }));
check('lapsed Pro cannot sync (403)', r.status === 403 && r.data.error === 'pro_required');

const arrival4 = [{ id: 9666, year: 2001, make: 'Toyota', model: '4Runner', row: '5', dateAdded: '2026-10-20',
  location: 'Utah Pick-A-Part - Ogden', city: 'Ogden', state: 'UT', lat: 41.19, lng: -111.94 }];
r = await api('/v1/admin/email-alerts/dispatch', J({ arrivals: arrival4 }, ADMIN));
check('lapsed Pro skipped at send time', r.data.users === 0 && r.data.emails === 0, JSON.stringify(r.data));

/* ---- 6b. one Pro email, two browsers (2026-12-24) ----
 * The last browser to sync used to replace the other one's watches, which
 * ended their emails without a word. Now each names what it sent before. */
{
  const DUO = 'two-browsers@test.dev';
  const LAPTOP = randomBytes(32).toString('hex'), PHONE = randomBytes(32).toString('hex');
  for (const t of [LAPTOP, PHONE]) await api('/v1/admin/test/ent', J({ email: DUO, token: t }, ADMIN));
  const RUNNER = WATCH;
  const CIVIC = { make: 'Honda', model: 'Civic', yearMin: 2016, yearMax: 2021, lat: 40.76, lng: -111.89, radiusMi: 100, driveFilter: '', trimFilter: '' };
  const TACO = { make: 'Toyota', model: 'Tacoma', yearMin: null, yearMax: null, lat: null, lng: null, radiusMi: null };
  const sync = (token, watches, had, more = {}) => api('/v1/email-alerts/sync', J({ token, watches, ...(had ? { had: { watches: had, saved: [] } } : {}), ...more }));
  let nextId = 9700;
  const land = async (year, make, model) => {
    const v = [{ id: nextId++, year, make, model, row: '1', dateAdded: '2026-10-21', location: 'Utah Pick-A-Part - Ogden', city: 'Ogden', state: 'UT', lat: 41.19, lng: -111.94 }];
    const a = await api('/v1/admin/email-alerts/dispatch', J({ arrivals: v }, ADMIN));
    return a.data.emails;
  };

  r = await sync(LAPTOP, [RUNNER], []);
  check('two browsers: the laptop starts the list, its watch is seeded once', r.data.watches === 1 && r.data.own === 1 && r.data.seeded >= 1, JSON.stringify(r.data));
  r = await sync(LAPTOP, [RUNNER], [RUNNER]);
  check('the same list again seeds nothing (a car still waiting to be mailed stays unsent)', r.data.watches === 1 && r.data.seeded === 0, JSON.stringify(r.data));
  r = await sync(PHONE, [CIVIC], []);
  check("the phone adds its watch, the laptop's stays", r.data.watches === 2 && r.data.own === 1 && r.data.seeded >= 1, JSON.stringify(r.data));
  r = await api('/v1/email-alerts/status?token=' + LAPTOP);
  check('status counts the whole list', r.data.enabled === true && r.data.watches === 2, JSON.stringify(r.data));
  check('both watches email', await land(1999, 'Toyota', '4Runner') === 1 && await land(2018, 'Honda', 'Civic') === 1);

  r = await sync(LAPTOP, [RUNNER, TACO], [RUNNER]);
  check('a third watch, made on the laptop', r.data.watches === 3 && r.data.own === 2, JSON.stringify(r.data));
  r = await sync(LAPTOP, [TACO], [RUNNER, TACO]);
  check('removed on the laptop: gone from the list, the phone keeps its own', r.data.watches === 2 && r.data.own === 1, JSON.stringify(r.data));
  check('the removed watch no longer emails, the phone\'s still does', await land(2000, 'Toyota', '4Runner') === 0 && await land(2019, 'Honda', 'Civic') === 1);

  // Saved cars (the "gone" and "leaving soon" emails) follow the same rule.
  const car = (key) => ({ key, id: 1, year: 2001, make: 'Toyota', model: 'Tacoma', location: 'Utah Pick-A-Part - Ogden' });
  r = await sync(LAPTOP, [TACO], [TACO], { saved: [car('1LAPTOP0000000001')], had: { watches: [TACO], saved: [] } });
  check('saved cars: the laptop sends one', r.data.saved === 1, JSON.stringify(r.data));
  r = await sync(PHONE, [CIVIC], null, { saved: [car('1phone00000000002')], had: { watches: [CIVIC], saved: [] } });
  check("saved cars: the phone's joins it", r.data.saved === 2 && r.data.watches === 2, JSON.stringify(r.data));
  r = await sync(LAPTOP, [TACO], null, { saved: [], had: { watches: [TACO], saved: ['1LAPTOP0000000001'] } });
  check("saved cars: removed on the laptop, the phone's stays", r.data.saved === 1 && r.data.watches === 2, JSON.stringify(r.data));

  // A page from before this sends no `had`; and off means the whole list.
  r = await sync(PHONE, [CIVIC], null);
  check('without `had` the list is replaced, as before', r.data.watches === 1 && r.data.own === 1, JSON.stringify(r.data));
  await sync(LAPTOP, [TACO], []);
  r = await sync(PHONE, [CIVIC], [CIVIC], { enabled: false });
  check("turned off: only this browser's own list is kept", r.data.enabled === false && r.data.watches === 1, JSON.stringify(r.data));
  check('off means no email for either', await land(2017, 'Honda', 'Civic') === 0 && await land(2004, 'Toyota', 'Tacoma') === 0);
  r = await sync(PHONE, [CIVIC], [CIVIC]);
  check('back on: the watch is new again, what is on the lot now is seeded', r.data.enabled === true && r.data.watches === 1 && r.data.seeded >= 1, JSON.stringify(r.data));
  r = await sync(PHONE, [CIVIC], [CIVIC], { enabled: false });

  // The pure rule: own entries first when a cap cuts; keys ignore unset fields.
  const m = mergeBrowserList([{ a: 1 }, { a: 2 }, { a: 3 }], [{ a: 9 }], [watchKey({ a: 2 })], watchKey, 2);
  check('the cap keeps this browser\'s own first', JSON.stringify(m) === '[{"a":9},{"a":1}]', JSON.stringify(m));
  check('a watch key ignores order and unset fields, not a filter', watchKey({ make: 'Ford', model: 'Focus', trim_filter: null }) === watchKey({ model: 'Focus', make: 'Ford' })
    && watchKey({ make: 'Ford', model: 'Focus', trim_filter: 'ST' }) !== watchKey({ make: 'Ford', model: 'Focus' }));
}


/* ---- 7. free weekly recap teaser (accounts + weekly cron path) ----
 * Real inventory shards so the "already gone" lookup runs the production
 * resolver: 9801 is in the current shards, 9802 is not (its yard is still
 * scanned → gone), 9803's yard is not in the directory (→ unknown, so no
 * gone line and no gone count). A Pro account with the same watch must be
 * skipped by the weekly recap and keep its instant email. */
async function login(email) {
  const { data } = await api('/v1/auth/request-link', J({ email }));
  const tok = new URL(data.dev_link).searchParams.get('token');
  const cb = await fetch(`${BASE}/v1/auth/callback?token=${tok}`, { redirect: 'manual' });
  return { authorization: 'Bearer ' + decodeURIComponent(cb.headers.get('location').split('#session=')[1]) };
}
const FREE_AUTH = await login('recap-free@test.dev');
const PRO_AUTH = await login('recap-pro@test.dev');
await api('/v1/admin/grant', J({ email: 'recap-pro@test.dev', tier: 'pro', note: 'e2e' }, ADMIN));
const TACOMA = { make: 'Toyota', model: 'Tacoma', lat: 40.76, lng: -111.89, radiusMi: 100 };
r = await api('/v1/watches', J(TACOMA, FREE_AUTH));
check('free radius watch created', r.status === 200 && r.data.id, JSON.stringify(r.data));
r = await api('/v1/watches', J(TACOMA, PRO_AUTH));
check('pro watch created', r.status === 200 && r.data.id, JSON.stringify(r.data));
// One engine is Pro, as trim and drivetrain are; the account keeps it.
r = await api('/v1/watches', J({ ...RANGER, engineFilter: '2.3' }, FREE_AUTH));
check('free account: a watch for one engine is refused (403)', r.status === 403 && r.data.error === 'pro_required', JSON.stringify(r.data));
r = await api('/v1/watches', J({ ...RANGER, engineFilter: '2.3' }, PRO_AUTH));
check('pro account: made', r.status === 200 && r.data.id, JSON.stringify(r.data));
r = await api('/v1/watches', { headers: PRO_AUTH });
check('...and listed with its engine; the Tacoma watch has none',
  JSON.stringify((r.data.watches || []).map((w) => [w.model, w.engine_filter]).sort()) === JSON.stringify([['Ranger', '2.3'], ['Tacoma', null]]), JSON.stringify(r.data.watches));

const FIELDS = ['id', 'vin', 'year', 'make', 'model', 'row', 'dateAdded', 'yard', 'partSet', 'maxValue', 'premium'];
const OGDEN = 'Utah Pick-A-Part - Ogden';
const todayYmd = new Date().toISOString().slice(0, 10);
async function putShard(kind, key, variant, obj) {
  const raw = JSON.stringify(obj);
  const res = await fetch(`${BASE}/v1/admin/inventory/shard/${kind}/${key}/${variant}`, {
    method: 'PUT', headers: { ...UPLOAD, 'x-content-sha256': createHash('sha256').update(raw).digest('hex') },
    body: gzipSync(Buffer.from(raw)) });
  return res.status;
}
const manifest = {};
let st = await putShard('yard', '0', 'free', { vehicles: [[9801, '1TACOMA0000009801', 2003, 'Toyota', 'Tacoma', '14', todayYmd, 0, null, null, null]], vpic: {} });
manifest['yard/0/free'] = 'x';
const buckets = {};
for (const id of ['9801', '9802', '9803']) buckets[vindexBucket(id, 64)] ||= {};
buckets[vindexBucket('9801', 64)]['9801'] = [0, 9801];
for (const [b, idx] of Object.entries(buckets)) { st = Math.max(st, await putShard('vindex', b, 'all', idx)); manifest[`vindex/${b}/all`] = 'x'; }
check('synthetic shards uploaded', st === 200, `status ${st}`);

const tacoma = (id, location, lat, lng) => ({ id, year: 2003, make: 'Toyota', model: 'Tacoma', row: '14',
  dateAdded: todayYmd, location, city: 'Ogden', state: 'UT', lat, lng });
const recapArrivals = [tacoma(9801, OGDEN, 41.19, -111.94), tacoma(9802, OGDEN, 41.19, -111.94),
  tacoma(9803, 'Closed Yard - Layton', 41.06, -111.97)];
// The recap names a weekday only when the first sighting is that weekday in
// every continental US zone (00:00 ET to 00:00 PT it is two different days,
// so the line correctly says no day). Note it around the commit that stamps
// the sighting, so the gone-car check expects whichever form is true.
const seenDay0 = usWeekday(Date.now());
r = await api('/v1/admin/inventory/commit', J({
  directory: { yards: [[OGDEN, 'Ogden', 'UT', 41.19, -111.94]], fields: FIELDS, vindexMod: 64,
    scrapedAt: new Date().toISOString() },
  manifest, newArrivals: recapArrivals }, UPLOAD));
check('recap commit accepted', r.status === 200 && r.data.arrivals === 3, JSON.stringify(r.data));
const seenDay = seenDay0 && seenDay0 === usWeekday(Date.now()) ? seenDay0 : null;
// getDirectory() caches the directory per isolate for 30s, and earlier
// sections committed an empty one moments ago — wait it out.
await sleep(31_000);

// Run the weekly recap as of 3 days later (DEV seam) and read the built email.
const LATER = new Date(Date.now() + 3 * 86400_000).toISOString();
r = await api('/v1/admin/digest/run', J({ now: LATER, preview: true }, ADMIN));
const pv = (r.data.previews || []);
check('weekly recap: one free email, Pro account skipped', r.data.users === 1 && r.data.emails === 1
  && pv.length === 1 && pv[0].to === 'recap-free@test.dev', JSON.stringify({ ...r.data, previews: pv.map((p) => p.to) }));
const em = pv[0] || { text: '', html: '' };
check('match set unchanged: all 3 watched arrivals listed, gone one included',
  ['9801', '9802', '9803'].every((id) => em.html.includes(`#car=${id}`)) && /3 watched cars arrived/.test(em.subject));
const lineFor = (id) => {
  const seg = em.html.split(`#car=${id}`)[1] || '';
  return (seg.split('</td>')[0].match(/<div[^>]*>([^<]*)<\/div>/) || [])[1] || '';
};
check('present car: "Pro would have pinged you", not gone', /Pro would have pinged you/.test(lineFor('9801')) && !/left/.test(lineFor('9801')), lineFor('9801'));
check('gone car: "Was at <yard> … left before this email"',
  (seenDay ? lineFor('9802').startsWith(`Was at ${OGDEN} from `)
    : lineFor('9802').startsWith(`Was at ${OGDEN} and left before this email`))
  && /left before this email/.test(lineFor('9802')), lineFor('9802'));
check('unknown-yard car: never called gone', !/left/.test(lineFor('9803')), lineFor('9803'));
check('summary at top, gone count omitted (one car unknown)',
  em.text.startsWith("All 3 of this week's matches were found 3 days before this email.") && !/already gone/.test(em.text),
  em.text.split('\n')[0]);
check('exactly one upgrade link, to the existing Pro page',
  (em.text.match(/#tab=alerts/g) || []).length === 1 && (em.html.match(/#tab=alerts/g) || []).length === 1);
r = await api('/v1/admin/digest/run', J({ now: LATER, preview: true }, ADMIN));
check('recap rerun sends nothing (dedupe unchanged)', r.data.users === 0 && r.data.emails === 0, JSON.stringify(r.data));

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS');
process.exit(failures ? 1 : 0);
