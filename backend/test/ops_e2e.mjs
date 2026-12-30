/* Ops-monitoring e2e against `wrangler dev` — run by test/e2e-ops.sh with
 * mock-resend.mjs standing in for Resend and the public data files.
 *
 * Covers: send counters (ok + fail, scrubbed error detail) → a forced Resend
 * failure makes /v1/auth/request-link return an error → the hourly check
 * fires a stale-data alert ONCE (dedupe), reminds after 6 h, sends one
 * all-clear on recovery → Resend 403 + channel-failure alerts combine into
 * one email → the daily report has every section (dryRun sends nothing) →
 * admin auth.
 */

import { fullBusinessDaysBetween } from '../src/ops_monitor.js';

const BASE = process.env.YS_TEST_BASE || 'http://127.0.0.1:8795';
const MOCK = process.env.YS_MOCK_BASE || 'http://127.0.0.1:8798';
const ADMIN = { 'x-admin-secret': 'dev-admin-secret-change-me' };
const UPLOAD = { 'x-upload-token': 'dev-upload-token-change-me' };
const OWNER = 'owner@example.com';

let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra && !cond ? ' — ' + extra : ''}`);
  if (!cond) failures++;
}
async function api(path, opts = {}) {
  const r = await fetch(BASE + path, opts);
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
const J = (headers, body) => ({
  method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
  body: JSON.stringify(body),
});
const mockGet = async (p) => (await fetch(MOCK + p)).json();
const mockMode = (status, message = '') => fetch(MOCK + '/mode', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status, message }),
});
const opsSent = async () => (await mockGet('/sent')).filter((m) => (m.to || []).includes(OWNER));
const checkRun = (body = {}) => api('/v1/admin/ops/check/run', J(ADMIN, body));
const dailyRun = (body = {}) => api('/v1/admin/ops/daily/run', J(ADMIN, body));
const requestLink = (email) => api('/v1/auth/request-link', J({}, { email }));

/* ---- 0. admin auth ---- */
let r = await api('/v1/admin/ops/check/run', J({}, { dryRun: true }));
check('check run requires x-admin-secret', r.status === 401, `got ${r.status}`);
r = await api('/v1/admin/ops/daily/run', J({ 'x-admin-secret': 'nope' }, { dryRun: true }));
check('daily run rejects a bad secret', r.status === 401, `got ${r.status}`);

/* ---- 1. no inventory yet → stale (dry run computes, sends nothing) ---- */
r = await checkRun({ dryRun: true });
check('dry check run: no commit yet → stale active', r.status === 200 && r.data.active.some((c) => c.id === 'stale'), JSON.stringify(r.data));
check('dry check run sends nothing', r.data.sent === false && r.data.reason === 'dry run' && (await opsSent()).length === 0);

/* ---- 2. fresh commit ---- */
r = await api('/v1/admin/inventory/commit', J(UPLOAD, {
  directory: { yards: [['Y1'], ['Y2'], ['Y3']], scrapedAt: new Date().toISOString(), counts: { yards: 3, vehicles: 1541 } },
  manifest: {},
}));
check('commit accepted', r.status === 200, JSON.stringify(r.data));

r = await checkRun();
check('fresh data: no open conditions, no email', r.data.active.length === 0 && r.data.sent === false && (await opsSent()).length === 0, JSON.stringify(r.data));

/* ---- 3. stale alert: once, deduped, reminder after 6 h, one all-clear ---- */
r = await checkRun({ nowOffsetHours: 7 });
let ops = await opsSent();
check('+7 h: stale alert fires', r.data.alerted.includes('stale') && r.data.sent === true, JSON.stringify(r.data));
check('+7 h: exactly one ops email', ops.length === 1, `got ${ops.length}`);
check('alert subject starts with [YardScout alert] and names staleness',
  /^\[YardScout alert\] Inventory data is stale: last scan commit 7(\.\d)? h ago/.test(ops[0]?.subject || ''), ops[0]?.subject);
check('alert body says what to check', /Check: GitHub Actions/.test(ops[0]?.text || '') && /PROBLEM:/.test(ops[0]?.text || ''), ops[0]?.text);
check('alert is plain text from EMAIL_FROM', !!ops[0]?.text && /yardscout\.io/.test(ops[0]?.from || ''), ops[0]?.from);

r = await checkRun({ nowOffsetHours: 8 });
check('+8 h: deduped (no second email)', r.data.alerted.length === 0 && r.data.deduped.includes('stale') && (await opsSent()).length === 1, JSON.stringify(r.data));
r = await checkRun({ nowOffsetHours: 11 });
check('+11 h: still deduped', (await opsSent()).length === 1 && r.data.sent === false);

r = await checkRun({ nowOffsetHours: 13.5 });
ops = await opsSent();
check('+13.5 h: one reminder after 6 h', r.data.alerted.includes('stale') && ops.length === 2, JSON.stringify(r.data));
check('reminder says still open', /still open/.test(ops[1]?.text || ''), ops[1]?.text);

r = await checkRun();   // real now: the commit is fresh again
ops = await opsSent();
check('recovery: all-clear sent once', r.data.cleared.includes('stale') && r.data.sent === true && ops.length === 3, JSON.stringify(r.data));
check('all-clear subject', /^\[YardScout alert\] All clear: data stale/.test(ops[2]?.subject || ''), ops[2]?.subject);
r = await checkRun();
check('after recovery: silent', r.data.sent === false && r.data.cleared.length === 0 && (await opsSent()).length === 3, JSON.stringify(r.data));

/* ---- 4. counters: ok ---- */
r = await requestLink('tester1@users.test');
check('request-link with Resend OK → {sent:true}', r.status === 200 && r.data.sent === true && !r.data.dev_link, JSON.stringify(r.data));
const linkMail = (await mockGet('/sent')).find((m) => (m.to || []).includes('tester1@users.test'));
check('magic link actually went through (mock) Resend', !!linkMail && /\/v1\/auth\/callback\?token=/.test(linkMail.text || ''));

r = await dailyRun({ dryRun: true });
check('counter: email:auth ok = 1', r.data.channels?.['email:auth']?.ok === 1, JSON.stringify(r.data.channels));
check('counter: email:ops ok = 3 (alerts above)', r.data.channels?.['email:ops']?.ok === 3, JSON.stringify(r.data.channels));
check('Resend today counts all ok emails (4)', r.data.resend?.sentToday === 4 && r.data.resend?.dailyCap === 100, JSON.stringify(r.data.resend));

/* ---- 5. forced Resend failure → request-link errors; counted + scrubbed ---- */
await mockMode(403, `You can only send testing emails to your own email address (${OWNER}). key re_live_abcdefghijklmnop`);
r = await requestLink('tester2@users.test');
check('request-link with Resend 403 → 502 email_failed', r.status === 502 && r.data.error === 'email_failed', `${r.status} ${JSON.stringify(r.data)}`);
check('…and NOT {sent:true}', r.data.sent !== true);
r = await dailyRun({ dryRun: true });
check('counter: email:auth fail = 1', r.data.channels?.['email:auth']?.fail === 1, JSON.stringify(r.data.channels));
const e0 = (r.data.recentErrors || [])[0] || {};
check('error row: channel + status', e0.channel === 'email:auth' && e0.status === 403, JSON.stringify(e0));
check('error detail scrubbed: no full emails, no keys', !/owner@example\.com|tester2@|re_live_/.test(e0.detail || '') && /\*@example\.com/.test(e0.detail || ''), e0.detail);
check("error detail keeps recipient domain only", /^to \*@users\.test: /.test(e0.detail || ""), e0.detail);

r = await checkRun({ dryRun: true });
check('dry check: Resend 403 → resend-limit active', r.data.active.some((c) => c.id === 'resend-limit'), JSON.stringify(r.data.active));
check('dry check: 1 failure is not yet a channel alert', !r.data.active.some((c) => c.id === 'fail:email:auth'));

await requestLink('tester3@users.test');
await requestLink('tester4@users.test');
r = await checkRun({ dryRun: true });
check('3 failures in the last hour → fail:email:auth active', r.data.active.some((c) => c.id === 'fail:email:auth'), JSON.stringify(r.data.active));

await mockMode(200);
r = await checkRun();
ops = await opsSent();
check('both problems go out in ONE email', r.data.sent === true && ops.length === 4
  && r.data.alerted.includes('resend-limit') && r.data.alerted.includes('fail:email:auth'), JSON.stringify(r.data));
check('combined subject', /^\[YardScout alert\] 2 problems: /.test(ops[3]?.subject || ''), ops[3]?.subject);
check('alert email leaks no user email / key', !/tester\d@users|re_live_|re_test_mock/.test(ops[3]?.text || ''), ops[3]?.text);
console.log('\n----- sample alert emails -----\n' + [ops[0], ops[2], ops[3]].map((m) => `${m.subject}\n\n${m.text}`).join('\n=====\n') + '-------------------------------\n');
r = await checkRun();
check('re-run within 6 h: deduped', r.data.sent === false && (await opsSent()).length === 4, JSON.stringify(r.data));

/* ---- 6. daily report (dry run): every section present ---- */
const before = (await opsSent()).length;
r = await dailyRun({ dryRun: true });
const d = r.data;
const text = d.email?.text || '';
// "Big Chain" froze ~1.2 days before the run. Depending on the weekday the
// test runs, that window may hold no full business day (e.g. a Monday
// morning): then it is listed as quiet, not as an issue. Expect whichever is true.
const bigChain = (d.yardHealth?.chainFrozen || []).find((c) => c.chain === 'Big Chain');
const bigQuiet = !!bigChain && fullBusinessDaysBetween(Date.parse(bigChain.since), Date.parse(d.yardHealth.scrapedAt)) === 0;
// +1 since 2026-11-24: a yard shown from its last copy for 12+ hours (the fixture's
// 'Carried Yard - Bartow') is an open issue, not only a line under YARD HEALTH.
// +1: the fixture's outside chain rename 5 h ago (mock-resend.mjs renames).
const NISSUES = bigQuiet ? 6 : 7;
check('daily dry run: 200 + not sent', r.status === 200 && d.dryRun === true && d.sent === false && (await opsSent()).length === before, JSON.stringify(d).slice(0, 300));
check('daily subject + verdict', d.email?.subject === `[YardScout daily] ${NISSUES} issues · 3 yards · 1,541 cars`, d.email?.subject);
check('daily: scan commit time + age', !!d.scan?.lastCommitAt && d.scan.ageHours >= 0 && d.scan.ageHours < 1, JSON.stringify(d.scan));
check('daily: live yard + vehicle counts', d.inventory?.yards === 3 && d.inventory?.vehicles === 1541 && d.inventory?.publicVehicles === 1541, JSON.stringify(d.inventory));
check('daily: dormant yards listed', JSON.stringify(d.yardHealth?.dormant?.map((y) => y.name).sort()) === JSON.stringify(['Dormant Yard - Orem', 'Ghost Yard - Lehi']), JSON.stringify(d.yardHealth));
check('daily: frozen yards listed (3+ d; a 2.5 d lull is not frozen; missing/carried excluded)', JSON.stringify(d.yardHealth?.frozen?.map((y) => y.name)) === JSON.stringify(['Ghost Yard - Lehi', 'Frozen Yard - Provo']), JSON.stringify(d.yardHealth));
check('daily: carried yards listed separately', JSON.stringify(d.yardHealth?.carried?.map((y) => y.name)) === JSON.stringify(['Carried Yard - Bartow']), JSON.stringify(d.yardHealth?.carried));
check('daily: renamed/retired yards not listed anywhere', !JSON.stringify(d.yardHealth).includes('Renamed Yard') && !JSON.stringify(d.yardHealth).includes('Retired Yard'), JSON.stringify(d.yardHealth));
check('daily: blocked yard listed as missing with its reason', d.yardHealth?.missing?.length === 1 && d.yardHealth.missing[0].name === 'Blocked Yard - Toledo' && /blocked/.test(d.yardHealth.missing[0].reason), JSON.stringify(d.yardHealth?.missing));
check('daily: chain-wide freeze flagged same day (9 of 10 Big Chain yards stuck; Tiny Chain below the minimum)',
  JSON.stringify(d.yardHealth?.chainFrozen?.map((c) => [c.chain, c.stuck, c.total])) === JSON.stringify([['Big Chain', 9, 10], ['Small Chain', 5, 6]]), JSON.stringify(d.yardHealth?.chainFrozen));
if (bigQuiet) {
  check('daily: quiet chain (no full business day since) is NOT an open issue', !d.openConditions?.some((c) => c.id === 'chain-frozen:Big Chain'), JSON.stringify(d.openConditions));
  check('daily: quiet chain listed as quiet in the email text', /Quiet chains, not an issue \([^)]*\): Big Chain — 9 of 10 yards/.test(text) && !/CHAIN FEED FROZEN/.test(text));
} else {
  check('daily: chain freeze is an open issue with the chain name', d.openConditions?.some((c) => c.id === 'chain-frozen:Big Chain' && /9 of 10 yards/.test(c.title)), JSON.stringify(d.openConditions));
  check('daily: chain freeze in the email text', /CHAIN FEED FROZEN \(same-day\): Big Chain — 9 of 10 yards/.test(text));
}
check('daily: a small chain unchanged for one business day at most is listed as quiet, never an issue',
  !d.openConditions?.some((c) => c.id === 'chain-frozen:Small Chain')
  && /Quiet chains, not an issue \(normal overnight, over a weekend or a holiday, and for one business day at a chain under 10 yards\): .*Small Chain — 5 of 6 yards/.test(text)
  && /chains? quiet, not an issue/.test(d.email?.html || ''), text.split('\n').find((l) => l.includes('Quiet chains')) || '(no line)');
check('daily: missing yard counted as an open issue', d.openConditions?.some((c) => c.id === 'yards-missing' && /Blocked Yard - Toledo/.test(c.title)), JSON.stringify(d.openConditions));
check('daily: a sale named on a yard\u2019s site is an open issue, in its own words, safe in the html',
  d.openConditions?.some((c) => c.id === 'sale-notes' && c.title === "Pick Your Part's site mentions a sale that is not in the app yet: \"SAVE! New Year's Half-Price Days <Dec 31> - January 2\" (reads like 50% off, 2026-12-31 to 2027-01-02)")
  && !(d.email?.html || '').includes('<Dec 31>') && (d.email?.html || '').includes('&lt;Dec 31&gt;'), JSON.stringify(d.openConditions));
check('daily: per-channel 24 h sends', d.channels?.['email:auth']?.ok === 1 && d.channels?.['email:auth']?.fail === 3 && d.channels?.['email:ops']?.ok === 4, JSON.stringify(d.channels));
check('daily: audience counts', d.audience && ['proDevices', 'freeDevices', 'emailWatchers'].every((k) => Number.isInteger(d.audience[k])), JSON.stringify(d.audience));
check('daily: Cloudflare line in the text and the html; 3 cut-off requests are not an issue',
  /Cloudflare \(24 h to \d\d-\d\d \d\d:\d\d UTC\): 30,089 requests, 100,000 a day are free · cut off for too much computing time: 3 \(website 3\)/.test(text)
  && /cut off for too much computing time: 3/.test(d.email?.html || '') && !d.openConditions?.some((c) => c.id.startsWith('cf-')), JSON.stringify(d.cfUsage));
check('daily: usage loads', d.usage && !d.usage.error && Number.isInteger(d.usage.devices?.total) && typeof d.usage.funnel === 'object', JSON.stringify(d.usage));
check('daily: open conditions', d.openConditions?.length === NISSUES, JSON.stringify(d.openConditions));
check('daily: a yard not read for 12+ hours is an open issue', (d.openConditions || []).some((c) => c.id === 'yards-not-read' && /^1 yard not read for 12\+ hours \(showing the last copy\): Carried Yard - Bartow$/.test(c.title)), JSON.stringify(d.openConditions));
check('daily: an outside chain rename in the last 24 h is an open issue (ours and the 30 h old one are not)',
  (d.openConditions || []).filter((c) => c.id.startsWith('chain-renamed:')).map((c) => c.id).join() === 'chain-renamed:Big Chain'
  && (d.openConditions || []).some((c) => /^Big Chain renamed cars between two scans: 390 of 2,900 cars \(13\.4%\) at .*Subaru Outback → Legacy 169/.test(c.title)), JSON.stringify(d.openConditions));
check('daily text: both 24 h renames listed under YARD HEALTH, ours marked expected',
  /Cars renamed between two scans \(24 h\): Big Chain: 120 of 2,900 cars \(4\.1%\).*expected after a naming fix\); Big Chain: 390 of 2,900/.test(text) && !/Tiny Chain: 100 of 100/.test(text), text.split('\n').find((l) => l.includes('renamed')) || '(no line)');
check('daily html: the renames block renders', /2<\/strong> chain renames between two scans/.test(d.email?.html || '') && (d.email?.html || '').includes('Subaru Outback → Legacy 169'));
for (const sec of [`Verdict: ${NISSUES} issues`, `OPEN ISSUES (${NISSUES})`, 'MISSING from the scan', 'Blocked Yard - Toledo', 'SCAN', 'Last commit:', 'Live: 3 yards · 1,541 vehicles', 'Watchdog:',
  'YARD HEALTH', 'Dormant Yard - Orem', 'Frozen Yard - Provo', 'Re-serving last copy', 'Carried Yard - Bartow', 'SENDS, last 24 h', 'email:auth', 'Resend today (UTC): 5 / 100', 'USAGE', 'App installs with notifications turned on:', 'never turns notifications on is not counted',
  'Funnel by platform', 'Store link taps', 'Purchases']) {
  check(`daily text has "${sec}"`, text.includes(sec));
}
check('daily text no longer calls the push-token count "App devices"', !/App devices/.test(text) && !/App devices/.test(d.email?.html || ''));
check('daily text: no fixed counters seen yet -> every platform is labelled, none is back-filled',
  /Note: iOS and Android: no app build with the fixed counters has reported yet\./.test(text) && /Note: Web: still the old counting/.test(text), text.split('USAGE')[1]);
check('daily text leaks no user email', !/tester\d@users/.test(text));
const html = d.email?.html || '';
check('daily html part present', html.startsWith('<!doctype html>') && html.length > 2000, String(html.length));
for (const sec of ['YardScout daily', 'Open issues', 'Scan', 'Yard health', 'Alerts sent', 'Users', 'Funnel', `${NISSUES} issues`, 'missing from the scan', 're-serving last copy', 'Carried Yard - Bartow']) {
  check(`daily html has "${sec}"`, html.includes(sec));
}
check('daily html leaks no user email', !/tester\d@users/.test(html));
check('daily html escapes yard names', !/<script/i.test(html));
console.log('\n----- sample daily email (dry run) -----\n' + d.email?.subject + '\n\n' + text + '----------------------------------------\n');

/* ---- 6b. usage: funnel counters land in "yesterday" when the clock moves a day ---- */
const ev = (e, extra = {}) => fetch(BASE + '/v1/events', { method: 'POST', headers: { 'content-type': 'text/plain' },
  body: JSON.stringify({ e, p: 'ios', ...extra }) });
await ev('first-visit', { src: 'reddit', cmp: 'r-4runner' }); await ev('first-visit'); await ev('checkout-start');
await ev('paywall/part-value'); await ev('paywall/part-value'); await ev('paywall/watch-limit'); await ev('checkout/watch-limit'); await ev('purchase/watch-limit');
for (const e of ['landed-view/toyota-4runner', 'landed-view/toyota-4runner', 'landed-view/toyota', 'landed-src/reddit/toyota-4runner']) await ev(e);
for (const e of ['pf-yards/shown', 'pf-yards/shown', 'pf-yards/shown', 'pf-yards/tap', 'pf-yards/chip-near', 'pf-yards/chip-price', 'pf-yards/chip-most', 'pf-yards/all', 'pf-forecast/donor-models', 'watch-forecast/shown', 'watch-forecast/shown']) await ev(e);
await ev('pf/alternator'); await ev('pf/alternator'); await ev('pf/headlights'); await ev('pf-car/honda-civic'); await ev('pf-car/honda-civic'); await ev('pf-car/toyota-4runner');
// Counting rules v2 (docs/app.js EVENTS_V): a web client on the fixed counters
// says {v: 2}; the legacy iOS events above carry no v. Store-link taps are web only.
const ev2 = (e, extra = {}) => ev(e, { p: 'web', v: 2, ...extra });
await ev2('first-visit'); await ev2('first-visit'); await ev2('first-visit'); await ev2('zip-entered'); await ev2('paywall'); await ev2('paywall/header-pill');
await ev2('store-click'); await ev2('store-click/appstore-sheet'); await ev2('store-click'); await ev2('store-click/play-toast'); await ev2('store-click'); await ev2('store-click/play-banner');
await ev2('checkout-start'); await ev2('checkout/header-pill'); await ev('review-prompt/third-day');
// First view from the /geo guess (2026-11-16): two web visitors saw cars from a guess, one then gave a zip.
await ev2('first-view-guess'); await ev2('first-view-guess'); await ev2('guess-replaced');
const marker = await ev('funnel-v2', { p: 'android', v: 2 });
check('events: a client cannot post the v2 marker itself', marker.status === 400, String(marker.status));
{
  const at = await api('/v1/admin/attribution?days=30', { headers: ADMIN });
  const f = at.data.funnel || [];
  check('attribution: the guess counters are funnel columns, beside "zip-entered"',
    at.status === 200 && f.indexOf('first-view-guess') === f.indexOf('zip-entered') - 1 && f.indexOf('guess-replaced') === f.indexOf('zip-entered') + 1, JSON.stringify(f));
  const web = (at.data.channels || []).find((c) => c.source === '' && c.platform === 'web') || { events: {} };
  check('attribution: the guess counters are counted like any event', web.events['first-view-guess'] === 2 && web.events['guess-replaced'] === 1, JSON.stringify(web));
}
const TODAY = new Date().toISOString().slice(0, 10);
r = await dailyRun({ dryRun: true, nowOffsetHours: 24 });
const u = r.data.usage || {};
check('usage: yesterday funnel counts (totals)', u.funnel?.['first-visit']?.yesterday === 5 && u.funnel?.['first-visit']?.week === 5
  && u.funnel?.['checkout-start']?.yesterday === 2, JSON.stringify(u.funnel));
check('usage: funnel split by platform, as reported', u.funnel?.['first-visit']?.by?.ios?.yesterday === 2 && u.funnel?.['first-visit']?.by?.web?.week === 3
  && !u.funnel?.['first-visit']?.by?.android && u.funnel?.['checkout-start']?.by?.web?.yesterday === 1 && u.funnel?.['checkout-start']?.by?.ios?.yesterday === 1,
  JSON.stringify(u.funnel?.['first-visit']));
check('usage: v2 marker is per platform and never a funnel row', u.funnelV2?.web === TODAY && !u.funnelV2?.ios && !u.funnelV2?.android && !u.funnel?.['funnel-v2'], JSON.stringify(u.funnelV2));
check('usage: store taps by store and place', u.storeTaps?.total === 3 && JSON.stringify(u.storeTaps.byStore) === JSON.stringify([{ store: 'play', n: 2 }, { store: 'appstore', n: 1 }])
  && JSON.stringify(u.storeTaps.byPlace.map((x) => x.place)) === JSON.stringify(['banner', 'sheet', 'toast']), JSON.stringify(u.storeTaps));
{
  const t = r.data.email?.text || '', h = r.data.email?.html || '';
  const row = (label) => (t.split('\n').find((l) => l.trim().startsWith(label)) || '').trim().split(/\s{2,}|\s(?=[\d–])/).slice(1).join(' ');
  check('email: funnel header names the three platforms', /Funnel by platform \(yesterday \/ 7 d\)\n\s+Web\s+iOS\s+Android\n\s+yest\s+7 d\s+yest\s+7 d\s+yest\s+7 d/.test(t), t.split('USAGE')[1]);
  check('email: first visits web 3/3, iOS 2/2, Android 0/0', /First visits\s+3\s+3\s+2\s+2\s+0\s+0\n/.test(t), row('First visits'));
  check('email: store link taps are web only (dash, not zero, for the apps)', /Store link taps\s+3\s+3\s+–\s+–\s+–\s+–\n/.test(t), row('Store link taps'));
  check('email: rating prompts are app only (dash for web)', /Rating prompts\s+–\s+–\s+1\s+1\s+0\s+0\n/.test(t), row('Rating prompts'));
  check('email: paywall opens row', /Paywall opens\s+1\s+1\s+0\s+0\s+0\s+0\n/.test(t), row('Paywall opens'));
  check('email: the guess rows sit beside "Entered a zip" (guess, zip, corrected)',
    /Saw cars from a guess\s+2\s+2\s+0\s+0\s+0\s+0\n\s+Entered a zip\s+1\s+1\s+0\s+0\s+0\s+0\n\s+Guess then corrected\s+1\s+1\s+0\s+0\s+0\s+0\n/.test(t), t.split('USAGE')[1]);
  check('email html: the guess rows too', /Saw cars from a guess<\/span><\/td><td[^>]*>2 \/ 2<\/td>/.test(h) && /Guess then corrected<\/span><\/td><td[^>]*>1 \/ 1<\/td>/.test(h));
  check('email: store taps line names store and place', /Store link taps \(7 d, web\): Google Play 2, App Store 1 · from: app banner 1, Pro sheet 1, watch toast 1/.test(t), t.split('USAGE')[1]);
  check('email: web is labelled as mixed (fixed counters started inside the 7 d shown)', /Note: Web: fixed counters since [A-Z][a-z]{2} \d{1,2}\. The 7 d column still includes 6 earlier days of the old counting/.test(t), t.split('USAGE')[1]);
  check('email: apps with no fixed build are labelled, not back-filled', /Note: iOS and Android: no app build with the fixed counters has reported yet\./.test(t) && !/Note: Web: still the old counting/.test(t));
  check('email html: platform columns, yesterday / 7 d per cell, dash + notes', /<th[^>]*>Web<\/th><th[^>]*>iOS<\/th><th[^>]*>Android<\/th>/.test(h)
    && /First visits<\/span><\/td><td[^>]*>3 \/ 3<\/td><td[^>]*>2 \/ 2<\/td><td[^>]*>0 \/ 0<\/td>/.test(h)
    && /Store link taps<\/span><\/td><td[^>]*>3 \/ 3<\/td><td[^>]*>–<\/td><td[^>]*>–<\/td>/.test(h)
    && /fixed counters since/.test(h) && /Apps with alerts on/.test(h) && /counts app installs that turned notifications on/.test(h) && /by platform, as reported · yesterday \/ 7 days/.test(h), h.slice(h.indexOf('by platform') - 200, h.indexOf('by platform') + 900));
}
// Eight days on, all seven days shown are on the fixed counters: the web note is gone.
{
  const later = await dailyRun({ dryRun: true, nowOffsetHours: 24 * 9 });
  check('email: the mixed-window note drops out once every day shown is on the fixed counters', !/Note: Web:/.test(later.data.email?.text || '')
    && /Note: iOS and Android:/.test(later.data.email?.text || ''), (later.data.email?.text || '').split('USAGE')[1]);
}
// An app build with the fix reports: that platform's label changes, the other stays.
await ev('first-visit', { p: 'android', v: 2 });
{
  const a = await dailyRun({ dryRun: true, nowOffsetHours: 24 });
  const t = a.data.email?.text || '';
  check('email: Android reports on the fixed counters -> only iOS is still labelled silent', a.data.usage?.funnelV2?.android === TODAY
    && /Note: iOS: no app build with the fixed counters has reported yet\..*this column is older installs only, not what the app did\./.test(t)
    && /Note: Android: fixed counters since/.test(t) && /First visits\s+3\s+3\s+2\s+2\s+1\s+1\n/.test(t), t.split('USAGE')[1]);
}
check('usage: gates ranked by purchases (web checkout taps count per gate too)', JSON.stringify(u.gates) === JSON.stringify([
  { gate: 'watch-limit', paywall: 1, checkout: 1, purchase: 1 }, { gate: 'header-pill', paywall: 1, checkout: 1, purchase: 0 },
  { gate: 'part-value', paywall: 2, checkout: 0, purchase: 0 }]), JSON.stringify(u.gates));
check('usage: email lists gates', /Pro sheet by gate[\s\S]*watch-limit\s+1 \/ 1 \/ 1[\s\S]*part-value\s+2 \/ 0 \/ 0/.test(r.data.email?.text || ''), (r.data.email?.text || '').split('USAGE')[1]);
check('usage: most searched parts and cars ranked', JSON.stringify(u.topParts) === JSON.stringify([{ name: 'alternator', n: 2 }, { name: 'headlights', n: 1 }])
  && JSON.stringify(u.topCars) === JSON.stringify([{ name: 'honda-civic', n: 2 }, { name: 'toyota-4runner', n: 1 }]), JSON.stringify([u.topParts, u.topCars]));
check('usage: email lists searched parts and cars', /Most searched parts \(7 d\): alternator 2, headlights 1/.test(r.data.email?.text || '') && /Most searched cars \(7 d\): honda-civic 2, toyota-4runner 1/.test(r.data.email?.text || ''), (r.data.email?.text || '').split('USAGE')[1]);
check('usage: the Parts card counts (7 d)', JSON.stringify(u.partsCard) === JSON.stringify({ shown: 3, taps: 1, orders: 3, all: 1, donor: 1, alertForecasts: 2 }), JSON.stringify(u.partsCard));
check('usage: email has the Parts card and alert forecast lines', /Parts card \(7 d\): shown 3, yard taps 1, order changes 3, show all 1, donor-model forecasts 1/.test(r.data.email?.text || '')
  && /Alert forecasts shown \(7 d\): 2/.test(r.data.email?.text || ''), (r.data.email?.text || '').split('USAGE')[1]);
check('usage: email has the landed pages line', /Landed pages \(7 d\): 3 views · top: toyota-4runner 2, toyota 1 · by source: reddit 1/.test(r.data.email?.text || ''), (r.data.email?.text || '').split('USAGE')[1]);
check('usage: html has the landed pages line', /Landed pages \(7 d\):<\/span> 3 views · top: toyota-4runner 2, toyota 1 · by source: reddit 1/.test(r.data.email?.html || ''));
check('usage: html has them too', /Parts card \(7 d\):<\/span> shown 3, yard taps 1, order changes 3, show all 1, donor-model forecasts 1/.test(r.data.email?.html || '') && /Alert forecasts shown \(7 d\):<\/span> 2/.test(r.data.email?.html || ''));
check('usage: tagged source listed', JSON.stringify(u.sources) === JSON.stringify([{ source: 'reddit', n: 1 }]), JSON.stringify(u.sources));
check('usage: email shows source + checkout taps', /Tagged sources \(first visits, 7 d\): reddit 1/.test(r.data.email?.text || '')
  && /Checkout taps\s+1\s+1\s+1\s+1\s+0\s+0\n/.test(r.data.email?.text || ''), (r.data.email?.text || '').split('USAGE')[1]);

/* ---- 7. daily run (send) ---- */
r = await dailyRun();
ops = await opsSent();
check('daily run sends one [YardScout daily] email', r.data.sent === true && ops.length === before + 1 && /^\[YardScout daily\]/.test(ops.at(-1)?.subject || ''), JSON.stringify(r.data.sent));

/* ---- 8. the real cron branches (wrangler dev --test-scheduled) ---- */
const allBefore = (await mockGet('/sent')).length;
const opsBefore = (await opsSent()).length;
await fetch(BASE + '/__scheduled?cron=' + encodeURIComponent('7 13 * * *'));
await new Promise((res) => setTimeout(res, 2500));
ops = await opsSent();
check('cron "7 13 * * *" sends the daily email', ops.length === opsBefore + 1 && /^\[YardScout daily\]/.test(ops.at(-1)?.subject || ''), ops.at(-1)?.subject);
await fetch(BASE + '/__scheduled?cron=' + encodeURIComponent('23 * * * *'));
await new Promise((res) => setTimeout(res, 2500));
r = await api('/v1/health');
check('cron "23 * * * *" runs the watchdog first (decision stored)', r.data.scanWatchdog?.last?.action === 'skipped', JSON.stringify(r.data.scanWatchdog));
check('hourly cron: open problems stay deduped (no new email)', (await opsSent()).length === opsBefore + 1);
check('neither cron sent any user email (no Monday digest)', (await mockGet('/sent')).length === allBefore + 1);

/* ---- 8b. owner canary: configured but the phone isn't registered yet ---- */
r = await dailyRun({ dryRun: true });
check('canary: off by default (no issue, text says not set up)', !r.data.openConditions?.some((c) => c.id === 'canary') && /Owner canary: not set up/.test(r.data.email?.text || ''));
r = await api('/v1/admin/ops/canary', J({ 'x-admin-secret': 'nope' }, { prefix: 'c0ffee00' }));
check('canary set: admin secret required', r.status === 401 || r.status === 403, String(r.status));
r = await api('/v1/admin/ops/canary', J(ADMIN, { prefix: 'not hex!' }));
check('canary set: junk prefix rejected', r.status === 400);
r = await api('/v1/admin/ops/canary', J(ADMIN, { prefix: 'c0ffee00' }));
check('canary set: stored', r.status === 200 && r.data.prefix === 'c0ffee00', JSON.stringify(r.data));
r = await dailyRun({ dryRun: true });
check('canary: unregistered phone is an open issue', r.data.openConditions?.some((c) => c.id === 'canary') && r.data.canary?.found === false, JSON.stringify(r.data.canary));
check('canary: daily text says so', /Owner canary: your phone is not registered for push/.test(r.data.email?.text || ''));
// The phone registers (Pro, push on) but nothing has been pushed to it yet.
r = await api('/v1/device/register', J({}, { deviceId: 'c0ffee00-0000-4000-8000-000000000001', tier: 'pro',
  fcmToken: 'canary:APA91b' + 'x'.repeat(100), watches: [{ make: 'Ford', model: 'F-150' }] }));
check('canary: device registers', r.status === 200, JSON.stringify(r.data));
r = await dailyRun({ dryRun: true });
check('canary: registered, never pushed, just set up -> grace, not an issue', r.data.canary?.found === true && r.data.canary?.ok === true && r.data.canary?.inGrace === true && !r.data.openConditions?.some((c) => c.id === 'canary'), JSON.stringify(r.data.canary));
check('canary: daily html shows the grace line', /waiting for the first alert/.test(r.data.email?.html || ''));
r = await dailyRun({ dryRun: true, nowOffsetHours: 40 });
check('canary: still never pushed 40 h after setup -> issue', r.data.canary?.ok === false && r.data.openConditions?.some((c) => c.id === 'canary'), JSON.stringify(r.data.canary));
check('canary: daily html shows the canary line', /Owner canary: last alert reached your phone never/.test(r.data.email?.html || ''));
r = await api('/v1/admin/ops/canary', J(ADMIN, { prefix: '' }));
check('canary: can be turned off again', r.status === 200 && r.data.prefix === null, JSON.stringify(r.data));

/* ---- 8c. saved watches still name real cars (models.json check) ---- */
r = await api('/v1/device/register', J({}, { deviceId: 'dead0000-0000-4000-8000-000000000002', tier: 'free',
  fcmToken: 'wchk:APA91b' + 'y'.repeat(100), watches: [
    { make: 'Chevrolet', model: 'Silverado', lat: 40.76, lng: -111.89, radiusMi: 100 },   // contains-match -> resolves
    { make: 'Toyota', model: 'Scion tC', lat: 40.76, lng: -111.89, radiusMi: 100 },       // wrong-make legacy watch -> resolves (Scion / tC)
    { make: 'Toyota', model: 'Celica', lat: 40.76, lng: -111.89, radiusMi: 100 },         // nothing in the scan -> orphan (legit)
  ] }));
check('watch-check: device registers', r.status === 200);
r = await dailyRun({ dryRun: true });
let wc = r.data.watchCheck;
check('watch-check: resolves contains + wrong-make watches, lists the orphan', wc && !wc.error && wc.resolved >= 2 && wc.orphans.some((o) => o.model === 'Celica') && !wc.orphans.some((o) => o.model === 'Silverado' || o.model === 'Scion tC'), JSON.stringify(wc));
check('watch-check: a brand-new watch that names nothing is NOT "new" (it never resolved)', wc && wc.newlyOrphaned.length === 0 && !r.data.openConditions?.some((c) => c.id === 'watch-orphans'), JSON.stringify(wc?.newlyOrphaned));
check('watch-check: daily text + html carry the line', /WATCHES: .* name cars in the scan/.test(r.data.email?.text || '') && /Saved watches/.test(r.data.email?.html || ''));
// A "rename" on our side: Silverado 1500 becomes "Silverado 1500 Pickup" (still contains) — fine; Scion tC disappears entirely — the Scion tC watch is NEWLY orphaned.
await fetch(MOCK + '/models', { method: 'POST', body: JSON.stringify({ makes: { Toyota: { '4Runner': 12, Tacoma: 5 }, Chevrolet: { 'Silverado 1500 Pickup': 30 } } }) });
r = await dailyRun({ dryRun: true });
wc = r.data.watchCheck;
check('watch-check: a name that matched yesterday and not today is NEW', wc && wc.newlyOrphaned.length === 1 && wc.newlyOrphaned[0].model === 'Scion tC', JSON.stringify(wc?.newlyOrphaned));
check('watch-check: newly orphaned is an open issue', r.data.openConditions?.some((c) => c.id === 'watch-orphans' && /Scion tC/.test(c.title)), JSON.stringify(r.data.openConditions));
check('watch-check: the still-orphaned Celica is not reported as new', !wc.newlyOrphaned.some((o) => o.model === 'Celica'));
check('watch-check: no user email in the line', !/tester\d@users|@example/.test((r.data.email?.text || '').split('WATCHES')[1] || ''));

/* ---- 8d. paying subscribers (seeded by e2e-ops.sh) ---- */
r = await dailyRun({ dryRun: true });
const subTxt = r.data.email?.text || '';
const subLine = subTxt.split('\n').find((l) => l.startsWith('SUBSCRIBERS')) || '';
check('subscribers: Apple 4 + live Stripe 1, Google unknown → "at least 5"',
  /^SUBSCRIBERS: at least 5 paying — App Store 4 \(as of 11-02\) · Google Play \? · Web \(Stripe\) 1$/.test(subLine), subLine);
check('subscribers: lapsed Stripe sub and comps are not counted as paying', !/Web \(Stripe\) 2/.test(subLine));
check('subscribers: comps shown separately', /Free Pro you gave out \(comps\): 1/.test(subTxt));
check('subscribers: why Google is missing is spelled out', /Google Play: not set up: add the PLAY_REPORTS_BUCKET/.test(subTxt));
check('subscribers: HTML section present', /Paying subscribers/.test(r.data.email?.html || ''));
check('subscribers: no subscriber email in the email', !/web1@|web2@|friend@|ios1@/.test(subTxt + (r.data.email?.html || '')));

/* ---- 8b. weekly scorecard: admin JSON (same auth as attribution) + top of the email ---- */
r = await api('/v1/admin/scorecard');
check('scorecard requires x-admin-secret', r.status === 401, `got ${r.status}`);
r = await api('/v1/admin/scorecard', { headers: ADMIN });
check('scorecard JSON: 200 with windows and five numbers', r.status === 200 && !!r.data.window?.current && ['visitors', 'watches', 'emails', 'proSheet', 'subscribers'].every((k) => k in r.data), JSON.stringify(r.data).slice(0, 300));
check('scorecard JSON: no subscriber email', !/@/.test(JSON.stringify(r.data)));
r = await dailyRun({ dryRun: true });
check('daily text starts with the weekly scorecard', (r.data.email?.text || '').indexOf('WEEKLY SCORECARD') > 0 && r.data.email.text.indexOf('WEEKLY SCORECARD') < r.data.email.text.indexOf('OPEN ISSUES'));

/* ---- 9. production guard: the clock offset is DEV-only (sanity: present here) ---- */
r = await checkRun({ dryRun: true, nowOffsetHours: 30 });
check('offset honored in DEV_MODE', r.data.active.some((c) => c.id === 'stale'));

console.log(failures ? `\n${failures} FAILURES` : '\nALL PASS');
process.exit(failures ? 1 : 0);
