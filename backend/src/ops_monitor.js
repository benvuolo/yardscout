/* Ops monitoring: hourly owner alerts + a daily health email.
 *
 * Why: 2026-10 the free weekly digest and every magic-link email silently
 * went nowhere for weeks (sandbox Resend sender) and nothing told anyone.
 * Every send now records its outcome (ops.js → ops_counters / ops_errors);
 * this module reads those numbers plus the scan state and emails OWNER_EMAIL.
 *
 * Hourly (cron "23 * * * *", right after the scan watchdog) — runOpsCheck:
 *   stale            inv_meta.updated_at older than 6 h (scans run every 4 h)
 *   fail:<channel>   >= 3 failures in the last hour, or > 20 % of >= 5
 *                    attempts in the last 24 h
 *   gone:<channel>   > 50 % of >= 10 push attempts in 24 h rejected as dead
 *                    tokens (mass uninstall — or e.g. a wrong APNS_ENV, which
 *                    makes every token look dead and prunes them all)
 *   resend-volume    >= 90 emails sent today (UTC); Resend free tier = 100/day
 *   resend-limit     any Resend 429 / 403 in the last hour
 *   watchdog         scan watchdog's last action was 'error'
 * All newly-firing conditions go out in ONE email. Each condition is deduped
 * in KV (ops:alert-state): at most one email per condition per 6 h while it
 * stays open, and one "all clear" when it recovers. A failed send leaves the
 * state untouched so the next hour retries.
 *
 * Daily (cron "7 13 * * *" ≈ 7am Mountain) — runDailyReport: one scannable
 * plain-text summary. Subject "[YardScout daily] All good | N issues · …".
 *
 * Resend budget: 1 daily + a handful of alert emails per day at most.
 * Nothing here logs or emails secrets, tokens or user email addresses.
 */

import { json, err } from './util.js';
import {
  CHANNELS, utcDay, resendFetch, pruneOpsErrors, resendDailyCap, FREE_INSTANT_METRIC, freeAlertLimits, RESEND_RESERVE,
  COMMIT_STEPS, COMMIT_EXT_MAX_METRIC, COMMIT_SVC_MAX_METRIC,
} from './ops.js';
import { COMMIT_EXT_CEILING, COMMIT_SVC_CEILING } from './commit_budget.js';
import { recapStats } from './recap_signup.js';
import { freeAlertStats } from './free_email_alert.js';
import { watchMatches, bodyWatchName } from './alerts.js';
import { MARKS_SQL } from './attribution.js';
import { buildScorecard, webTrialOf, subsFromLoaded, renewOffText, storeSubsSnapshot, scorecardTextLines, scorecardHtml, FUNNEL_V2_SINCE_SQL, FUNNEL_V4_SINCE_SQL,
  CHECKOUT_TRY, CHECKOUT_END_PREFIX, PRODUCT_FAIL_PREFIX } from './scorecard.js';

const H = 3600_000;
const DAY = 24 * H;
const STALE_AFTER_MS = 6 * H;
const REALERT_MS = 6 * H;
const RESEND_WARN_AT = 90;   // of the default 100; scaled to RESEND_DAILY_CAP when that is set
const DORMANT_MS = 120 * DAY;
// Yards set out Mon-Fri, so "unchanged" is measured in WEEKDAYS: a list
// last changed Friday is 1 weekday old on Monday morning, not 3 (2026-11-02:
// a Monday email listed 35 'frozen' yards, most of them just the weekend).
const FROZEN_WEEKDAYS = 3;
// A whole chain's feed freezing (Pick-n-Pull, 2026-11-01: 37 of 48 yards
// unchanged for 12 scans while the per-yard rule waited 3 weekdays) is
// flagged the same day: a chain of CHAIN_MIN_YARDS+ yards with
// CHAIN_FROZEN_SHARE of them unchanged for CHAIN_STUCK_SCANS+ scans.
const CHAIN_MIN_YARDS = 5;
const CHAIN_STUCK_SCANS = 6;      // one day of 4-hourly scans
const CHAIN_FROZEN_SHARE = 0.8;
/* Under this many yards, one business day without a change is a slow day, not
 * a frozen feed; the second one is an issue. Replayed on the scans behind the
 * 60 daily emails of 2026-11-01 to 12-30: an issue on 22 mornings, 16 of them
 * naming only chains of 5 to 7 yards, 15 after one such day; none of those
 * stood still for a third. With this: 7 mornings, and all five of the one real
 * freeze (Pick-n-Pull, 48 of 48 yards from 12-11), which stays same-day. */
const CHAIN_SMALL_YARDS = 10;
const CHAIN_QUIET_WHY = `normal overnight, over a weekend or a holiday, and for one business day at a chain under ${CHAIN_SMALL_YARDS} yards`;
// A chain whose yards mostly could not be read for two scans in a row (scans
// are 4 to 5 h apart): an open issue the same day, before the 12 h yard rule.
const CHAIN_UNREAD_MIN_YARDS = 3;
const CHAIN_UNREAD_SHARE = 0.5;
const CHAIN_UNREAD_HOURS = 6;
/* Business days that passed in full between two instants: a weekday whose
 * whole 14:00-22:00 UTC block (9 am-5 pm ET, 6 am-2 pm PT, when yards set
 * cars out) lies inside the window, holidays left out (isYardHoliday). A chain
 * unchanged only across a weekend or overnight has none: 2026-11-09's Monday
 * email (13:07 UTC, data scraped 05:00 ET) listed 9 chains "frozen" since
 * Saturday that were just quiet. Exported for the unit test. */
const BIZ_START_H = 14, BIZ_END_H = 22;
/* Days most self-service yards are closed: Thanksgiving and the Friday after,
 * Dec 24, Dec 25, Dec 31, Jan 1. The same days as is_yard_holiday() in
 * scraper/yard_freshness.py, which decides what the site marks
 * (ops_quiet_unit.mjs compares the two). Without them the email of 2026-12-26
 * had 10 "frozen" chains that were closed for Christmas: 120 of 302 yards
 * changed their list on the 24th and 19 on the 25th, against 65 to 89% of them
 * on most weekdays. d: a Date, read in UTC. */
export function isYardHoliday(d) {
  const m = d.getUTCMonth() + 1, day = d.getUTCDate(), w = d.getUTCDay();
  if (m === 11 && (w === 4 || w === 5)) {
    const thanksgiving = 22 + ((11 - new Date(Date.UTC(d.getUTCFullYear(), 10, 1)).getUTCDay()) % 7);
    return day === (w === 4 ? thanksgiving : thanksgiving + 1);
  }
  return (m === 12 && (day === 24 || day === 25 || day === 31)) || (m === 1 && day === 1);
}
/* The Parts tab's game plan, 7 d (2026-11-19): the "Best yards for this
 * part" card (pf-yards/shown, pf-yards/tap, pf-yards/chip-<order> summed,
 * pf-yards/all), the card's donor-model forecast (pf-forecast/donor-models)
 * and the forecast under Alerts watch rows (watch-forecast/shown). Aggregate
 * counts only. Pure (tested). rows: [{event, n}]. */
export function partsCardCounts(rows) {
  const out = { shown: 0, taps: 0, orders: 0, all: 0, donor: 0, alertForecasts: 0 };
  for (const r of rows || []) {
    const e = String(r.event || ''), n = Number(r.n) || 0;
    if (e === 'pf-yards/shown') out.shown += n;
    else if (e === 'pf-yards/tap') out.taps += n;
    else if (e.startsWith('pf-yards/chip-')) out.orders += n;
    else if (e === 'pf-yards/all') out.all += n;
    else if (e === 'pf-forecast/donor-models') out.donor += n;
    else if (e === 'watch-forecast/shown') out.alertForecasts += n;
  }
  return out;
}
/* Views of the public "what landed" pages, 7 d (2026-11-20; the pages' own
 * script, backend/site-proxy/src/landed_count.js): landed-view/<page> and
 * landed-src/<source>/<page>. Pure (tested). */
export function landedCounts(rows) {
  const pages = new Map(), sources = new Map();
  let views = 0;
  for (const r of rows || []) {
    const e = String(r.event || ''), n = Number(r.n) || 0;
    if (e.startsWith('landed-view/')) {
      const p = e.slice(12);
      if (!p) continue;
      views += n;
      pages.set(p, (pages.get(p) || 0) + n);
    } else if (e.startsWith('landed-src/')) {
      const src = e.slice(11).split('/')[0];
      if (src) sources.set(src, (sources.get(src) || 0) + n);
    }
  }
  const rank = (m) => [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || (a.name < b.name ? -1 : 1));
  return { views, top: rank(pages).slice(0, 5), sources: rank(sources) };
}
/** One line, printed at 0 too. */
export function landedLine(c) {
  const k = c || landedCounts([]);
  const list = (xs) => xs.map((x) => `${x.name} ${fmtInt(x.n)}`).join(', ');
  return `Landed pages (7 d): ${fmtInt(k.views)} view${k.views === 1 ? '' : 's'}`
    + (k.top.length ? ` · top: ${list(k.top)}` : '')
    + ` · by source: ${k.sources.length ? list(k.sources) : 'none named'}`;
}
/** The two lines, printed even when every count is 0. */
export function partsCardLines(c) {
  const k = c || partsCardCounts([]);
  return [
    `Parts card (7 d): shown ${fmtInt(k.shown)}, yard taps ${fmtInt(k.taps)}, order changes ${fmtInt(k.orders)}, show all ${fmtInt(k.all)}, donor-model forecasts ${fmtInt(k.donor)}`,
    `Alert forecasts shown (7 d): ${fmtInt(k.alertForecasts)}`,
  ];
}
export function fullBusinessDaysBetween(fromMs, toMs) {
  if (!(toMs > fromMs)) return 0;
  let n = 0;
  const d = new Date(fromMs); d.setUTCHours(0, 0, 0, 0);
  for (; d.getTime() <= toMs; d.setUTCDate(d.getUTCDate() + 1)) {
    const w = d.getUTCDay();
    if (w === 0 || w === 6 || isYardHoliday(d)) continue;
    if (d.getTime() + BIZ_START_H * H >= fromMs && d.getTime() + BIZ_END_H * H <= toMs) n++;
  }
  return n;
}
function weekdaysBetween(fromMs, toMs) {
  if (!(toMs > fromMs)) return 0;
  let n = 0;
  const d = new Date(fromMs); d.setUTCHours(0, 0, 0, 0);
  const end = new Date(toMs); end.setUTCHours(0, 0, 0, 0);
  for (d.setUTCDate(d.getUTCDate() + 1); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6 && !isYardHoliday(d)) n++;
  }
  return n;
}
const COUNTER_RETENTION_DAYS = 60;
const STATE_KEY = 'ops:alert-state';
const MAX_YARD_NAMES = 40;

const hours = (ms) => +(ms / H).toFixed(1);
const fmtTime = (iso) => (iso ? String(iso).replace(/:\d\d(\.\d+)?Z$/, 'Z') : 'never');
const fmtInt = (n) => (n == null ? '?' : Number(n).toLocaleString('en-US'));

const CHECK_HINT = {
  apns: 'APNS_P8 / APNS_KEY_ID / APNS_TEAM_ID secrets, APNS_ENV (production vs sandbox), key not revoked at developer.apple.com.',
  fcm: 'FCM_SA_KEY secret, yardscout-fcm-sender role, FCM API enabled in the yardscout-play GCP project.',
  webpush: 'VAPID_PUBLIC_KEY / VAPID_PRIVATE_JWK pair; push-service status.',
  email: 'Resend dashboard (resend.com → Emails / Domains): sender domain still verified, API key valid, daily quota.',
};
const hintFor = (c) => CHECK_HINT[c] || (c.startsWith('email:') ? CHECK_HINT.email : 'Worker logs (wrangler tail).');

function apiBase(env) {
  return String(env.API_PUBLIC_URL || 'https://yardscout-api.yardscout.workers.dev').replace(/\/+$/, '');
}

/** Public data files. GitHub Pages first (the yardscout.io site Worker only
 * proxies it), yardscout.io as the fallback. DEV TESTS ONLY:
 * OPS_DATA_BASE_TEST (honored only with DEV_MODE=1) points at a mock. */
function dataBases(env) {
  if (env.DEV_MODE === '1' && env.OPS_DATA_BASE_TEST) return [env.OPS_DATA_BASE_TEST];
  return ['https://benvuolo.github.io/yardscout/data', 'https://yardscout.io/data'];
}

async function fetchPublicJson(env, file) {
  let lastErr = 'unreachable';
  for (const base of dataBases(env)) {
    try {
      const r = await fetch(`${base}/${file}`, {
        headers: { 'user-agent': 'yardscout-ops-monitor' },
        signal: AbortSignal.timeout(8000),
      });
      if (r.ok) return { data: await r.json() };
      lastErr = `HTTP ${r.status}`;
    } catch (e) { lastErr = (e && e.message) || 'fetch error'; }
  }
  return { error: lastErr };
}

async function loadWatchdog(env) {
  try {
    return env.ENTITLEMENTS ? JSON.parse(await env.ENTITLEMENTS.get('ops:scan-watchdog') || 'null') : null;
  } catch { return null; }
}

function fmtWatchdog(w) {
  if (!w) return 'no decision recorded';
  const bits = [w.action];
  if (w.reason) bits.push(w.reason);
  if (w.status) bits.push(`HTTP ${w.status}`);
  if (w.ageHours != null) bits.push(`last good scan ${w.ageHours} h ago`);
  return `${bits.join(', ')} (at ${fmtTime(w.at)})`;
}

async function loadState(env) {
  try {
    const s = JSON.parse(await env.ENTITLEMENTS.get(STATE_KEY) || '{}');
    return s && typeof s === 'object' ? s : {};
  } catch { return {}; }
}

/* ===== numbers ===== */

/** Per-channel ok/fail/gone for the rolling 24 h (hour buckets) and today
 * (UTC day totals), failures in the last hour, and recent error rows. */
export async function sendStats(env, now = Date.now()) {
  const rows = (await env.DB.prepare('SELECT day, metric, n FROM ops_counters WHERE day >= ?1')
    .bind(utcDay(now - DAY)).all()).results || [];
  const today = utcDay(now);
  const windowStart = Math.floor(now / H) * H - 23 * H;   // 24 hour buckets ending with the current one
  const channels = {};
  const get = (c) => channels[c] || (channels[c] = {
    last24h: { ok: 0, fail: 0, gone: 0, held: 0 }, today: { ok: 0, fail: 0, gone: 0, held: 0 }, failLastHour: 0,
  });
  for (const c of CHANNELS) get(c);
  // The busiest scan commit since yesterday 00:00 UTC (ops.js countMax).
  const commitPeak = { ext: null, svc: null };
  for (const r of rows) {
    if (r.metric === COMMIT_EXT_MAX_METRIC) { commitPeak.ext = Math.max(commitPeak.ext || 0, r.n); continue; }
    if (r.metric === COMMIT_SVC_MAX_METRIC) { commitPeak.svc = Math.max(commitPeak.svc || 0, r.n); continue; }
    const m = String(r.metric).match(/^(.+):(ok|fail|gone|held)(?:@(\d\d))?$/);
    if (!m) continue;
    const s = get(m[1]);
    if (m[3] == null) {
      if (r.day === today) s.today[m[2]] += r.n;
    } else {
      const t = Date.parse(`${r.day}T${m[3]}:00:00Z`);
      if (t >= windowStart && t <= now) s.last24h[m[2]] += r.n;
    }
  }
  const nowIso = new Date(now).toISOString();
  const errorsLastHour = (await env.DB.prepare(
    `SELECT channel, status, COUNT(*) AS n FROM ops_errors
      WHERE at > ?1 AND at <= ?2 GROUP BY channel, status`
  ).bind(new Date(now - H).toISOString(), nowIso).all()).results || [];
  for (const e of errorsLastHour) get(e.channel).failLastHour += e.n;
  const recentErrors = (await env.DB.prepare(
    `SELECT at, channel, status, detail FROM ops_errors
      WHERE at > ?1 AND at <= ?2 ORDER BY at DESC LIMIT 20`
  ).bind(new Date(now - DAY).toISOString(), nowIso).all()).results || [];
  const emailsToday = Object.entries(channels)
    .filter(([c]) => c.startsWith('email:')).reduce((n, [, s]) => n + s.today.ok, 0);
  return { channels, errorsLastHour, recentErrors, emailsToday, commitPeak };
}

/** What the scan commits of the last 24 h could not fit into their call
 * budget (commit_budget.js) and carried to the next scan, per step in
 * priority order, plus the busiest commit. `pro` counts the steps above the
 * free tier: a Pro alert carried once arrives one scan later. */
const FREE_STEPS = new Set(['free-instant', 'checkin', 'free-email']);
const QUIET_STEPS = new Set(['arrivals-store', 'coverage']);   // not an alert to anyone
export function commitBudgetReport(stats) {
  const held = (c) => ((stats.channels[c] || { last24h: {} }).last24h.held) || 0;
  const carried = [], unchecked = [];
  let pro = 0;
  for (const [step, label] of COMMIT_STEPS) {
    const n = held('commit:' + step), u = held('commit-unchecked:' + step);
    if (n) carried.push({ step, label, n });
    if (u) unchecked.push({ step, label, n: u });
    if (!FREE_STEPS.has(step) && !QUIET_STEPS.has(step)) pro += n + u;
  }
  const peak = stats.commitPeak || { ext: null, svc: null };
  return { carried, unchecked, pro, peakExt: peak.ext, peakSvc: peak.svc, extCeiling: COMMIT_EXT_CEILING, svcCeiling: COMMIT_SVC_CEILING };
}
const commitList = (xs) => xs.map((x) => `${x.label} ${x.n}`).join(', ');
/** The lines the daily email prints for it (text; the HTML reuses them). */
export function commitBudgetLines(cb) {
  const L = [];
  if (!cb) return L;
  if (cb.peakExt != null) {
    L.push(`Busiest scan since yesterday (UTC): ${cb.peakExt} of ${cb.extCeiling} outside calls, ${cb.peakSvc == null ? '?' : cb.peakSvc} of ${cb.svcCeiling} database calls`);
  }
  if (cb.carried.length || cb.unchecked.length) {
    L.push(`CARRIED TO THE NEXT SCAN by the per-scan call budget (24 h): ${commitList(cb.carried) || 'none counted'}`
      + (cb.unchecked.length ? `; not looked at: ${commitList(cb.unchecked)}` : '')
      + (cb.pro ? ' (Pro goes first; a carried Pro alert arrives one scan later)' : ' (free tier only; Pro went out in full)'));
  }
  return L;
}

/** Every alert condition that is true right now. Read-only. */
/** The hourly "Resend near daily cap" detail: what is already being held
 * back before the cap, lowest class first, in the numbers ops.js enforces
 * (freeAlertLimits, RESEND_RESERVE; both follow RESEND_DAILY_CAP). The free
 * emailed alert (2026-11-17) stops first, well before this warning fires.
 * Pure. */
export function resendVolumeDetail(env) {
  const cap = resendDailyCap(env);
  const fa = freeAlertLimits(env);
  return `The Resend free tier stops at ${cap}/day; later sends (magic links included) fail until the quota resets. `
    + `Held back before that, lowest class first: free alert emails (web) once ${cap - fa.reserve} emails of any kind went out today `
    + `(and after ${fa.dayMax} free alert emails; held alerts are retried on later scans), then sign-up confirmations `
    + `(Monday email and free alert) and Monday recaps once ${RESEND_RESERVE} or fewer sends are left.`;
}

export async function evaluateConditions(env, now = Date.now()) {
  const stats = await sendStats(env, now);
  const meta = await env.DB.prepare('SELECT updated_at FROM inv_meta WHERE id = 1').first();
  const watchdog = await loadWatchdog(env);
  const conditions = [];

  const lastCommitAt = (meta && meta.updated_at) || null;
  const ageMs = lastCommitAt ? now - Date.parse(lastCommitAt) : null;
  if (ageMs == null || ageMs > STALE_AFTER_MS) {
    conditions.push({
      id: 'stale', short: 'data stale',
      title: lastCommitAt
        ? `Inventory data is stale: last scan commit ${hours(ageMs)} h ago`
        : 'Inventory data is stale: no scan commit recorded',
      detail: `Last commit ${fmtTime(lastCommitAt)}; alert threshold 6 h (scans run every 4 h). `
        + `Scan watchdog: ${fmtWatchdog(watchdog)}.`,
      check: 'GitHub Actions → scan.yml on benvuolo/yardscout (failed, cancelled or never started?); '
        + `${apiBase(env)}/v1/health → scanWatchdog.`,
    });
  }

  for (const [c, s] of Object.entries(stats.channels)) {
    const a = s.last24h.ok + s.last24h.fail + s.last24h.gone;
    const rate = a ? s.last24h.fail / a : 0;
    const last = stats.recentErrors.find((e) => e.channel === c);
    const lastTxt = last ? `Latest: HTTP ${last.status || 'network error'} at ${fmtTime(last.at)} — ${last.detail || '(no detail)'}` : '';
    if (s.failLastHour >= 3 || (a >= 5 && rate > 0.2)) {
      conditions.push({
        id: `fail:${c}`, short: `${c} failing`,
        title: `${c} sends failing: ${s.failLastHour} in the last hour, ${s.last24h.fail} of ${a} (${Math.round(rate * 100)}%) in 24 h`,
        detail: lastTxt || 'No error detail recorded.',
        check: hintFor(c),
      });
    }
    if (!c.startsWith('email:') && a >= 10 && s.last24h.gone / a > 0.5) {
      conditions.push({
        id: `gone:${c}`, short: `${c} tokens rejected`,
        title: `${c}: ${s.last24h.gone} of ${a} push attempts in 24 h rejected as dead tokens`,
        detail: 'Dead tokens are pruned automatically. A mass uninstall is unlikely; a config mismatch '
          + '(e.g. APNS_ENV sandbox vs production, wrong bundle/project id) makes every token look dead.',
        check: hintFor(c),
      });
    }
  }

  const cap = resendDailyCap(env);
  if (stats.emailsToday >= Math.round(cap * RESEND_WARN_AT / 100)) {
    conditions.push({
      id: 'resend-volume', short: 'Resend near daily cap',
      title: `Resend volume: ${stats.emailsToday} of ${cap} emails sent today (UTC)`,
      detail: resendVolumeDetail(env),
      check: 'Which channel is sending (daily email / admin ops daily run); Resend plan & usage page.',
    });
  }

  const limited = stats.errorsLastHour.filter((e) => String(e.channel).startsWith('email:') && (e.status === 429 || e.status === 403));
  if (limited.length) {
    const n = limited.reduce((k, e) => k + e.n, 0);
    const codes = [...new Set(limited.map((e) => e.status))].join('/');
    const where = [...new Set(limited.map((e) => e.channel))].join(', ');
    const last = stats.recentErrors.find((e) => String(e.channel).startsWith('email:') && (e.status === 429 || e.status === 403));
    conditions.push({
      id: 'resend-limit', short: `Resend ${codes}`,
      title: `Resend rejected ${n} email${n === 1 ? '' : 's'} with HTTP ${codes} in the last hour (${where})`,
      detail: '403 = sender/domain not allowed (sandbox sender, unverified domain) or bad API key; 429 = rate limit or daily quota.'
        + (last ? ` Latest: ${last.detail || '(no detail)'}` : ''),
      check: CHECK_HINT.email,
    });
  }

  if (watchdog && watchdog.action === 'error') {
    conditions.push({
      id: 'watchdog', short: 'scan watchdog error',
      title: `Scan watchdog errored${watchdog.status ? ` (GitHub API HTTP ${watchdog.status})` : ''}`,
      detail: `Last decision: ${fmtWatchdog(watchdog)}. While it errors it cannot re-dispatch missed scans.`,
      check: 'SCAN_DISPATCH_TOKEN (expired? needs Actions: Read and write on benvuolo/yardscout); githubstatus.com.',
    });
  }

  // Owner canary (2026-10-30): send counters prove Apple/Google ACCEPTED
  // pushes; this proves one reached a known phone recently. The owner's
  // device is named by an id prefix in CANARY_DEVICE_PREFIX (wrangler.toml
  // var — a prefix can't be used to re-register the device). last_push_at is
  // only written after APNs/FCM said ok (devices.js markSent).
  const canary = await loadCanary(env, now);
  if (canary && !canary.ok) {
    conditions.push({
      id: 'canary', short: 'canary silent',
      title: canary.found
        ? `Owner canary: no alert has reached your phone in ${canary.ageHours == null ? 'ever' : `${canary.ageHours} h`}`
        : 'Owner canary: your phone is no longer registered for push',
      detail: canary.found
        ? `Last accepted push ${fmtTime(canary.lastPushAt)} (threshold ${CANARY_MAX_H} h). Your Pro watches should produce a push at least daily. `
          + `${canary.pushReady ? '' : 'The device has NO push token (notifications off or app reinstalled). '}`
        : 'The canary device id is no longer in the devices table (app reinstalled or reset?). Re-run the canary setup.',
      check: 'Your phone: notifications on for YardScout, still Pro, a broad watch set. Then the fail:apns / fail:fcm lines above.',
    });
  }

  return { conditions, stats, facts: { lastCommitAt, ageHours: ageMs == null ? null : hours(ageMs), watchdog, canary } };
}

const CANARY_MAX_H = 36;
const CANARY_KEY = 'ops:canary-device';
async function canaryPrefix(env) {
  if (env.CANARY_DEVICE_PREFIX) return String(env.CANARY_DEVICE_PREFIX);
  try { return (env.ENTITLEMENTS && await env.ENTITLEMENTS.get(CANARY_KEY)) || ''; } catch { return ''; }
}
async function loadCanary(env, now) {
  const prefix = String(await canaryPrefix(env)).trim().toLowerCase();
  if (!/^[0-9a-f-]{6,36}$/.test(prefix)) return null;   // not configured
  const d = await env.DB.prepare(
    `SELECT last_push_at, tier, (apns_token IS NOT NULL OR fcm_token IS NOT NULL) AS push_ready
       FROM devices WHERE id LIKE ?1 LIMIT 1`
  ).bind(prefix + '%').first();
  if (!d) return { found: false, ok: false };
  const at = d.last_push_at ? Date.parse(d.last_push_at) : NaN;
  const ageHours = Number.isFinite(at) ? hours(now - at) : null;
  // Grace period: a freshly named canary may never have had a push yet —
  // give it CANARY_MAX_H from setup before calling that a failure.
  let setAt = NaN;
  try { setAt = Date.parse((env.ENTITLEMENTS && await env.ENTITLEMENTS.get(CANARY_KEY + ':set-at')) || ''); } catch { setAt = NaN; }
  const inGrace = ageHours == null && Number.isFinite(setAt) && now - setAt <= CANARY_MAX_H * H;
  return { found: true, ok: inGrace || (ageHours != null && ageHours <= CANARY_MAX_H), ageHours, inGrace,
    lastPushAt: d.last_push_at || null, tier: d.tier, pushReady: !!d.push_ready };
}

/* ===== sending ===== */

/** One plain-text email to OWNER_EMAIL (channel email:ops). Returns true
 * when Resend accepted it. Never throws. */
export async function sendOpsEmail(env, { subject, text, html }) {
  try {
    const to = env.OWNER_EMAIL;
    if (!to) { console.log('ops email: OWNER_EMAIL not configured — skipped'); return false; }
    if (!env.RESEND_API_KEY) {
      if (env.DEV_MODE === '1') { console.log(`DEV ops email: ${subject}`); return true; }
      console.log('ops email: RESEND_API_KEY missing — not sent:', subject);
      return false;
    }
    const r = await resendFetch(env, 'email:ops', to, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.EMAIL_FROM || 'YardScout <hello@yardscout.io>',
        to: [to], subject, text, ...(html ? { html } : {}),
      }),
    });
    if (!r.ok) console.log('ops email failed:', r.status);
    return r.ok;
  } catch (e) {
    console.log('ops email error:', e && e.message);
    return false;
  }
}

/* ===== hourly check ===== */

function composeAlertEmail(env, { fire, clear, ongoing, state, now }) {
  let subject;
  if (fire.length === 1) subject = `[YardScout alert] ${fire[0].title}`;
  else if (fire.length > 1) subject = `[YardScout alert] ${fire.length} problems: ${fire.map((c) => c.short).join(', ')}`;
  else subject = `[YardScout alert] All clear: ${clear.map((c) => c.short || c.id).join(', ')}`;
  if (subject.length > 150) subject = subject.slice(0, 149) + '…';

  const out = [];
  for (const c of fire) {
    const prev = state[c.id];
    out.push(`PROBLEM: ${c.title}${prev ? `  (still open — since ${fmtTime(prev.since)}, ${hours(now - Date.parse(prev.since))} h)` : ''}`);
    out.push(`  ${c.detail}`);
    out.push(`  Check: ${c.check}`);
    out.push('');
  }
  for (const c of clear) {
    out.push(`RECOVERED: ${c.short || c.id} — OK again after ${Math.max(0, hours(now - Date.parse(c.since)))} h (was: ${c.title || c.id}).`);
  }
  if (clear.length) out.push('');
  if (ongoing.length) {
    out.push(`Still open (already alerted, reminder every 6 h): ${ongoing.map((c) => c.short).join(', ')}`);
    out.push('');
  }
  out.push('— YardScout hourly ops check (yardscout-api). Max one email per problem per 6 h; one "all clear" on recovery.');
  out.push(`Health: ${apiBase(env)}/v1/health`);
  return { subject, text: out.join('\n') + '\n' };
}

/** The hourly check. Returns a JSON-able report; sends unless dryRun. */
export async function runOpsCheck(env, { now = Date.now(), dryRun = false } = {}) {
  const nowIso = new Date(now).toISOString();
  if (!dryRun) {
    try {
      await pruneOpsErrors(env);
      await env.DB.prepare('DELETE FROM ops_counters WHERE day < ?1')
        .bind(utcDay(now - COUNTER_RETENTION_DAYS * DAY)).run();
    } catch (e) { console.log('ops prune failed:', e && e.message); }
  }
  const ev = await evaluateConditions(env, now);
  const state = env.ENTITLEMENTS ? await loadState(env) : {};
  const activeIds = new Set(ev.conditions.map((c) => c.id));
  const fire = ev.conditions.filter((c) => {
    const s = state[c.id];
    return !s || !(now - Date.parse(s.lastSentAt) < REALERT_MS);
  });
  const clear = Object.keys(state).filter((id) => !activeIds.has(id)).map((id) => ({ id, ...state[id] }));
  const ongoing = ev.conditions.filter((c) => !fire.includes(c));

  let email = null, sent = false, reason = 'nothing new';
  if (fire.length || clear.length) {
    email = composeAlertEmail(env, { fire, clear, ongoing, state, now });
    if (dryRun) reason = 'dry run';
    else if (!env.ENTITLEMENTS) reason = 'no KV binding — cannot dedupe, not sending';
    else {
      sent = await sendOpsEmail(env, email);
      reason = sent ? 'sent' : 'send failed (state unchanged; retries next hour)';
      if (sent) {
        for (const c of fire) {
          state[c.id] = { since: (state[c.id] && state[c.id].since) || nowIso, lastSentAt: nowIso, title: c.title, short: c.short };
        }
        for (const c of clear) delete state[c.id];
        try { await env.ENTITLEMENTS.put(STATE_KEY, JSON.stringify(state)); } catch (e) { console.log('ops state save failed:', e && e.message); }
      }
    }
  }
  return {
    at: nowIso, dryRun,
    active: ev.conditions.map((c) => ({ id: c.id, title: c.title })),
    alerted: fire.map((c) => c.id),
    cleared: clear.map((c) => c.id),
    deduped: ongoing.map((c) => c.id),
    email, sent, reason,
    emailsToday: ev.stats.emailsToday,
  };
}

/* ===== daily health email ===== */

/* Yards shown from their last copy for `hours` or longer (pure). One scan's
 * miss comes and goes and is only listed; half a day without a read is an
 * open issue. 2026-11-23: the email said "All good" with 33 yards on their
 * last copy, 22 of them refused by their inventory service since the evening
 * before. `yh` is yardFlags' result; a carried yard's `readAt` is the scan's
 * listReadAt (when its list was last really read). */
export function carriedLong(yh, hours = 12) {
  if (!yh || !Array.isArray(yh.carried)) return [];
  const at = Date.parse(yh.scrapedAt) || Date.now();
  return yh.carried.filter((y) => {
    const t = Date.parse(y.readAt || y.lastChangedAt);
    return Number.isFinite(t) && at - t >= hours * 3600e3;
  });
}

const chainOf = (name) => (String(name).includes(' - ') ? String(name).split(' - ')[0].trim() : '');
const fmtShort = (iso) => String(iso || '').slice(5, 16).replace('T', ' ');
/* When we last really read a re-served yard. Not the day its list last
 * changed: that date read as "stale since 12-18" for yards that had been read
 * 4 h before (2026-12-21). */
const lastRead = (y) => (y.readAt ? `last read ${fmtShort(y.readAt)} UTC` : `list unchanged since ${String(y.lastChangedAt).slice(5, 10)}`);

/* Chains we are failing to read (pure): at least half of a chain's yards (3+
 * yards) are on their last copy and were last read `hours` or longer before
 * this scan. One missed scan is up to about 5 h, so 6 h means two in a row.
 * 2026-12-22: all 60 Pick Your Part yards (22% of the cars) had failed three
 * scans in a row and the email named six other issues, because the yard rule
 * waits 12 h. `yh` is yardFlags' result. */
export function chainsUnread(yh, hours = CHAIN_UNREAD_HOURS) {
  if (!yh || !yh.chainYards) return [];
  const by = new Map();
  for (const y of carriedLong(yh, hours)) {
    const chain = chainOf(y.name);
    if (!chain) continue;
    const c = by.get(chain) || { chain, total: yh.chainYards[chain] || 0, unread: 0, cars: 0, readAt: null, names: [] };
    c.unread++;
    c.cars += y.count || 0;
    c.names.push(y.name);
    // The LATEST read among them, so "last read" is true of every yard counted.
    const at = y.readAt || y.lastChangedAt;
    if (at && (!c.readAt || at > c.readAt)) c.readAt = at;
    by.set(chain, c);
  }
  return [...by.values()]
    .filter((c) => c.total >= CHAIN_UNREAD_MIN_YARDS && c.unread / c.total >= CHAIN_UNREAD_SHARE)
    .sort((a, b) => b.cars - a.cars);
}

/* `frozen` = the yards the SITE marks: yard_health.json's listState (the
 * scan's scraper/yard_freshness.py, the same value the yard rows publish):
 * "stale" = no car added or removed for 3+ full business days, "frozen" =
 * 10+ (its cars held from new arrivals and alerts); a carried yard counts
 * too (the site shows it, marked "could not read"). `frozenSoon` = early
 * warning for us, not shown on the site: unchanged 3+ weekdays (today
 * counted), about a business day before the site marks it. A file without
 * list fields (before the scan wrote them) keeps the 3-weekday rule. */
export function yardFlags(h) {
  if (!h || typeof h.yards !== 'object' || !h.yards) return null;
  const scraped = Date.parse(h.scrapedAt) || Date.now();
  const dormant = [], frozen = [], frozenSoon = [], carried = [], missing = [];
  const listMode = Object.values(h.yards).some((y) => y && y.listChangedAt);
  const chains = new Map();   // "Pick-n-Pull" -> { total, stuck, since }
  const chainYards = {};      // chain -> its yards on the site, read or not
  for (const [name, y] of Object.entries(h.yards)) {
    if (!y || typeof y !== 'object') continue;
    if (!y.missingScans && chainOf(name)) chainYards[chainOf(name)] = (chainYards[chainOf(name)] || 0) + 1;
    if (!y.missingScans && !y.carried && name.includes(' - ')) {
      const chain = name.split(' - ')[0].trim();
      const c = chains.get(chain) || { chain, total: 0, stuck: 0, since: null };
      c.total++;
      if ((y.unchangedScans || 0) >= CHAIN_STUCK_SCANS) {
        c.stuck++;
        // "Unchanged since" must be true of every stuck yard, so it is the
        // LATEST change among them (the oldest date overstated chain freezes).
        if (y.lastChangedAt && (!c.since || y.lastChangedAt > c.since)) c.since = y.lastChangedAt;
      }
      chains.set(chain, c);
    }
    // Absent from the scan. Retired / renamed-upstream yards are expected;
    // anything else is a yard users can no longer see (U-Pull-R, 2026-10).
    if (y.missingScans) {
      const why = String(y.missingReason || '');
      if (why !== 'retired' && !why.startsWith('renamed')) {
        missing.push({ name, missingScans: y.missingScans, reason: why || 'unknown — adapter failing?', count: y.count, lastChangedAt: y.lastChangedAt });
      }
      continue;
    }
    // Our fetch returned nothing and the scan re-served the last good copy
    // (scraper stale-keep): actionable on OUR side, listed separately.
    if (listMode && (y.listState === 'stale' || y.listState === 'frozen')) {
      frozen.push({ name, lastChangedAt: y.listChangedAt, state: y.listState, ...(y.carried ? { notRead: true } : {}) });
    }
    if (y.carried) { carried.push({ name, lastChangedAt: y.lastChangedAt, count: y.count, readAt: y.listReadAt || null }); continue; }
    const newest = y.newestDateAdded ? Date.parse(String(y.newestDateAdded).slice(0, 10) + 'T00:00:00Z') : NaN;
    if (Number.isFinite(newest) && scraped - newest > DORMANT_MS) dormant.push({ name, newestDateAdded: y.newestDateAdded });
    const lc = listMode ? (y.listChangedAt || y.lastChangedAt) : y.lastChangedAt;
    const changed = lc ? Date.parse(lc) : NaN;
    if (Number.isFinite(changed) && weekdaysBetween(changed, scraped) >= FROZEN_WEEKDAYS) {
      if (!listMode) frozen.push({ name, lastChangedAt: lc });
      else if (!y.listState) frozenSoon.push({ name, lastChangedAt: lc });
    }
  }
  dormant.sort((a, b) => String(a.newestDateAdded).localeCompare(String(b.newestDateAdded)));
  frozen.sort((a, b) => String(a.lastChangedAt).localeCompare(String(b.lastChangedAt)));
  frozenSoon.sort((a, b) => String(a.lastChangedAt).localeCompare(String(b.lastChangedAt)));
  carried.sort((a, b) => String(a.lastChangedAt).localeCompare(String(b.lastChangedAt)));
  missing.sort((a, b) => b.missingScans - a.missingScans);
  const chainFrozen = [...chains.values()]
    .filter((c) => c.total >= CHAIN_MIN_YARDS && c.stuck / c.total >= CHAIN_FROZEN_SHARE)
    // Same-day detection stays, but a chain unchanged only across a weekend,
    // a holiday or overnight (no full business day since) is "quiet": listed
    // for information, not an issue. It becomes one once a business day passes,
    // a small chain once two have (CHAIN_SMALL_YARDS).
    .map((c) => ({ ...c, quiet: !!c.since && fullBusinessDaysBetween(Date.parse(c.since), scraped) < (c.total < CHAIN_SMALL_YARDS ? 2 : 1) }))
    .sort((a, b) => b.total - a.total);
  return { scrapedAt: h.scrapedAt || null, yards: Object.keys(h.yards).length, dormant, frozen, frozenSoon, listMode, carried, missing, chainFrozen, chainYards,
    renames: renameEvents(h.renames) };
}

/* Chain renames between two scans (scraper _chain_renames, 2026-12-09): a
 * chain whose cars changed make/model under the same ids, 100+ cars and 1%+
 * of the chain. Pick-n-Pull's catalog renamed 3,983 cars on 12-08 and the
 * only signal was watches that stopped matching, 15 h later. `ours` = the
 * scan's naming code changed too (a naming fix we shipped): listed, not an
 * issue. Newest first. Pure. */
function renameEvents(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((e) => e && typeof e.chain === 'string' && typeof e.at === 'string' && Number.isFinite(+e.renamed) && Number.isFinite(+e.inBoth))
    .map((e) => ({ chain: e.chain, at: e.at, renamed: +e.renamed, inBoth: +e.inBoth, ours: !!e.ours,
      examples: (Array.isArray(e.examples) ? e.examples : [])
        .filter((x) => Array.isArray(x) && x.length >= 3).slice(0, 5).map((x) => [String(x[0]), String(x[1]), +x[2] || 0]) }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** yardFlags' rename events at or after sinceMs. */
export function renamesSince(yh, sinceMs) {
  return ((yh && yh.renames) || []).filter((e) => Date.parse(e.at) >= sinceMs);
}

/** "Pick-n-Pull: 3,983 of 42,480 cars (9.4%) at 12-08 22:26, e.g. Subaru Outback → Legacy 169, …" */
export function renameText(e, { examples = 3 } = {}) {
  const pct = e.inBoth ? (100 * e.renamed / e.inBoth).toFixed(1) : '?';
  const ex = e.examples.slice(0, examples).map(([a, b, n]) => `${a} → ${b} ${fmtInt(n)}`).join(', ');
  return `${e.chain}: ${fmtInt(e.renamed)} of ${fmtInt(e.inBoth)} cars (${pct}%) at ${String(e.at).slice(5, 16).replace('T', ' ')}`
    + (ex ? `, e.g. ${ex}` : '') + (e.ours ? ' (our naming code changed in that scan: expected after a naming fix)' : '');
}

/** Open issues for the daily email: a chain renamed cars in the last 24 h
 * and our naming code did not change in that scan. Watches and parts follow
 * names, so the mapping needs a look the same day. */
export function renameConditions(yh, nowMs) {
  return renamesSince(yh, nowMs - DAY).filter((e) => !e.ours).map((e) => ({
    id: 'chain-renamed:' + e.chain,
    title: `${e.chain} renamed cars between two scans: ${renameText(e).slice(e.chain.length + 2)}.`
      + ' Watches and parts follow names: map them back (ops/data.md 2026-12-09)',
  }));
}

/** The YARD HEALTH line (text email), '' when nothing in the last 24 h. */
export function renameLine(yh, atMs) {
  const rn = renamesSince(yh, atMs - DAY);
  return rn.length ? `  Cars renamed between two scans (24 h): ${rn.map((e) => renameText(e)).join('; ')}` : '';
}

function nameList(items, fmt) {
  const shown = items.slice(0, MAX_YARD_NAMES).map(fmt);
  return shown.join('; ') + (items.length > shown.length ? `; +${items.length - shown.length} more` : '');
}

const FUNNEL_ROWS = [
  ['first-visit', 'First visits'],
  // Visits that opened to "Couldn't load inventory" (2026-12-13, docs/app.js
  // COULDN'T LOAD INVENTORY, COUNTED). A dash: no build on that platform
  // counted it in the 7 days (invLoadNote says which builds do).
  ['inv:failed', "Inventory didn't load"],
  // First view from the /geo guess (2026-11-16): cars shown with nothing
  // typed, then how many replaced the guess with their own zip or location.
  ['first-view-guess', 'Saw cars from a guess'], ['zip-entered', 'Entered a zip'], ['guess-replaced', 'Guess then corrected'],
  ['part-first-search', 'Part searches'],
  // A watch offered where the visitor named a car with none near, and the
  // tap on it (intent-ask/<place>-shown|-used, 2026-12-14; intentNote).
  ['intent:shown', 'None near: offered'], ['intent:used', 'None near: tapped'],
  ['watch-created', 'Watches created'], ['email-asked', 'Monday email asked'], ['email-submitted', 'Monday email given'],
  ['email-confirmed', 'Monday email confirmed'],
  // Free emailed alert (web, 2026-11-17, free_email_alert.js): the ask seen,
  // an address given for one car, the confirmation click, the first alert
  // email an address was sent. The last two are counted by the server.
  ['free-alert-shown', 'Free alert offered'], ['free-alert-asked', 'Free alert asked'],
  ['free-alert-confirmed', 'Free alert confirmed'], ['free-alert-first-email', 'Free alert 1st email'],
  ['push-enabled', 'Alerts turned on'], ['store-click', 'Store link taps'],
  ['paywall', 'Paywall opens'], ['checkout-start', 'Checkout taps'],
  // How the taps ended (v4 builds only, scorecard.js computeCheckoutOutcomes).
  ['co:cancelled', 'Checkout cancelled'], ['co:pending', 'Checkout pending'], ['co:incomplete', 'Checkout incomplete'],
  ['co:failed', 'Checkout failed'], ['co:unconfirmed', 'Paid, not confirmed'], ['co:noresult', 'Checkout: no result'],
  ['co:product-failed', 'Store price not loaded'],
  ['pro-converted', 'Purchases'],
  // A store or Stripe free trial started (billing/free-trial-1130): Pro for
  // the trial, nothing paid yet, so never a purchase.
  ['trial-started', 'Free trials started'],
  // The one thing a new member still lacks, a first watch or its alerts, and
  // the tap on it (2026-12-24, docs/app.js RIGHT AFTER PRO STARTS).
  ['setup:shown', 'New Pro: step offered'], ['setup:used', 'New Pro: step taken'],
  ['review-prompt', 'Rating prompts'],
  // Why the app asked (docs/app.js maybeAskForReview): opened from an alert
  // to the watched car, or the third day of use.
  ['review-prompt/alert-car', 'Rating: after an alert'], ['review-prompt/third-day', 'Rating: 3rd day of use'],
];
/* People active (2026-12-17, owner approved; ops/growth.md 12-15). Each
 * device (a browser or an app install) sends one anonymous 'active' per
 * local calendar day it is opened (docs/app.js PEOPLE ACTIVE TODAY), so a
 * day's count is the devices that used YardScout that day. No ids: a +1 per
 * device and day. u.funnel.active holds yesterday and the 7-day sum per
 * platform; u.activeSince the first day any 'active' arrived (all time), so
 * the average covers only the days counted. */
export const ACTIVE_EVENT = 'active';
const ACTIVE_NAMES = [['web', 'web'], ['ios', 'iPhone'], ['android', 'Android']];
/** {yesterday, by: {web, ios, android}, week, days, avg, since} or null before any was counted. */
export function peopleActive(u) {
  const w = (u && u.window) || {}, since = (u && u.activeSince) || null;
  if (!since || !w.yesterday || since > w.yesterday) return null;
  const f = ((u && u.funnel) || {})[ACTIVE_EVENT] || { yesterday: 0, week: 0, by: {} };
  const by = {};
  for (const [p] of ACTIVE_NAMES) by[p] = ((f.by || {})[p] || {}).yesterday || 0;
  const from = w.weekAgo && since < w.weekAgo ? w.weekAgo : since;
  const days = Math.min(7, dayDiff(from, w.yesterday) + 1);
  return { yesterday: f.yesterday || 0, by, week: f.week || 0, days, avg: Math.round((f.week || 0) / days), since };
}
/** "People active: yesterday 31 (web 25 / iPhone 4 / Android 2), last 7 days avg 28 a day" */
export function peopleActiveLine(u) {
  const a = peopleActive(u);
  if (!a) return 'People active: not counted yet (the website counts from the day this is deployed; the apps from the release after 1.13.7)';
  const split = ACTIVE_NAMES.map(([p, name]) => `${name} ${fmtInt(a.by[p])}`).join(' / ');
  const avg = a.days >= 7 ? `last 7 days avg ${fmtInt(a.avg)} a day`
    : `avg ${fmtInt(a.avg)} a day over the ${a.days} day${a.days === 1 ? '' : 's'} counted so far (since ${shortDay(a.since)}, that day only partly)`;
  return `People active: yesterday ${fmtInt(a.yesterday)} (${split}), ${avg}`;
}
/** The note under the funnel: what the line counts. */
export function peopleActiveNote() {
  return 'People active: devices that opened YardScout on a day, each counted once a day (a browser or an app install; no ids).'
    + ' One person on a phone and a laptop counts twice; private browsing and cleared site data count again.'
    + ' The website counts from the day this was deployed; the apps from the release after 1.13.7 (until then their figures read 0).';
}
const OUTCOME_ROWS = new Set(['co:cancelled', 'co:pending', 'co:incomplete', 'co:failed', 'co:unconfirmed', 'co:noresult', 'co:product-failed']);
/* The funnel by platform (2026-11-12). One column pair per platform, exactly
 * as each client reported: nothing is apportioned or estimated. A cell that
 * cannot happen on a platform (a store link inside the app, the app's rating
 * sheet on the web) prints a dash, not a zero. */
export const FUNNEL_PLATFORMS = [['web', 'Web'], ['ios', 'iOS'], ['android', 'Android']];
// The Monday email ask is web only (the apps have push).
const FUNNEL_NA = { 'store-click': ['ios', 'android'], 'review-prompt': ['web'],
  'review-prompt/alert-car': ['web'], 'review-prompt/third-day': ['web'],
  'email-asked': ['ios', 'android'], 'email-submitted': ['ios', 'android'], 'email-confirmed': ['ios', 'android'],
  // The free emailed alert is web only too (the apps have the free instant push).
  'free-alert-shown': ['ios', 'android'], 'free-alert-asked': ['ios', 'android'],
  'free-alert-confirmed': ['ios', 'android'], 'free-alert-first-email': ['ios', 'android'],
  // The web has no store sheet (no pending / incomplete / product load); the
  // apps have no Stripe return to confirm.
  'co:pending': ['web'], 'co:incomplete': ['web'], 'co:product-failed': ['web'], 'co:unconfirmed': ['ios', 'android'] };
export const funnelCell = (u, k, p) => {
  if ((FUNNEL_NA[k] || []).includes(p)) return null;
  // Outcome rows exist only for a platform with a build that reports them.
  if (OUTCOME_ROWS.has(k) && !(u.funnelV4 || {})[p]) return null;
  // The inventory row: only where a build counted any visit's first load.
  if (k === 'inv:failed' && !(((u.funnel || {})['inv:all'] || {}).by || {})[p]) return null;
  const f = u.funnel[k];
  return (f && f.by && f.by[p]) || { yesterday: 0, week: 0 };
};

/* "Couldn't load inventory" (2026-12-13). Builds from that day on send one
 * inv-load/<outcome> per visit (an app launch or a web page load) for its
 * first inventory load: 'ok', or 'failed-<why>' when the Cars list showed
 * "Couldn't load inventory" (why: offline, http-<status>, bad-data, network,
 * app-error). loadUsage rolls them up as funnel['inv:all'] (every counted
 * visit), funnel['inv:failed'] and invWhy[platform][why] = {yesterday, week}. */
export const INV_LOAD_PREFIX = 'inv-load/';
// An open issue: yesterday, on one platform, at least this many visits and
// this share of them opened to the error for a reason other than the device
// being offline.
export const INV_ISSUE_MIN = 3;
export const INV_ISSUE_SHARE = 0.1;
export function invWhyLabel(why) {
  const m = /^http-(\d{3})$/.exec(why);
  if (m) return `HTTP ${m[1]}`;
  return { offline: 'device offline', network: 'network or blocked', 'bad-data': 'unreadable file', 'app-error': 'app error' }[why] || why;
}
/** {platform: {visits, failed, why: {why: n}}} for one column ('yesterday' | 'week'),
 * only for platforms where a build counted at least one visit in the 7 days. */
export function invLoadCounts(u, col = 'week') {
  const out = {};
  const all = ((u && u.funnel) || {})['inv:all'], failed = ((u && u.funnel) || {})['inv:failed'];
  for (const [p] of FUNNEL_PLATFORMS) {
    const a = all && all.by && all.by[p];
    if (!a) continue;
    const f = (failed && failed.by && failed.by[p]) || {};
    const why = {};
    for (const [k, c] of Object.entries(((u.invWhy || {})[p]) || {})) if (c && c[col]) why[k] = c[col];
    out[p] = { visits: a[col] || 0, failed: f[col] || 0, why };
  }
  return out;
}
const whyList = (why) => Object.entries(why).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  .map(([k, n]) => `${invWhyLabel(k)} ${fmtInt(n)}`).join(', ');
/** The note under the funnel: what the row counts, 7 d per platform with the reasons. */
export function invLoadNote(u) {
  const c = invLoadCounts(u, 'week');
  const bits = FUNNEL_PLATFORMS.filter(([p]) => c[p]).map(([p, name]) => {
    const x = c[p], why = whyList(x.why);
    return `${name} ${fmtInt(x.failed)} of ${fmtInt(x.visits)} visit${x.visits === 1 ? '' : 's'}${why ? ` (${why})` : ''}`;
  });
  let s = 'Inventory didn\'t load: visits whose first load of the car list failed and showed "Couldn\'t load inventory"'
    + ' (an app launch or a web page load, counted once)';
  s += bits.length ? `. 7 d: ${bits.join(' · ')}.` : '.';
  const off = FUNNEL_PLATFORMS.filter(([p]) => !c[p]).map(([, name]) => name);
  if (off.length) {
    s += ` A dash for ${off.join(' and ')}: no build that counts it reported in the 7 days`
      + `${off.some((n) => n !== 'Web') ? ' (the apps count it from the release after 1.13.7)' : ''}.`;
  }
  return s;
}
/* The alert at the moment of intent (docs/app.js, growth 2026-12-13; the
 * website from Dec 14, the apps from the release after 1.13.7): a visit that
 * named a car with none near was offered a watch for it, counted once a visit
 * per place (intent-ask/<place>-shown), and the tap on it (-used). */
export const INTENT_PLACES = [['search-none', 'search box'], ['link-none', 'link'], ['strip-empty', 'empty list'], ['parts-none', 'part search']];
/** The note under the funnel: what the two rows count, 7 d per place (all platforms). */
export function intentNote(u) {
  const by = (u && u.intentBy) || {};
  const bits = INTENT_PLACES.map(([k, name]) => { const c = by[k] || { shown: 0, used: 0 }; return `${name} ${fmtInt(c.shown)}/${fmtInt(c.used)}`; });
  return 'None near: a visit named a car with none near (in the search box, a link, an empty list or a part search) and was offered a watch for it;'
    + ' "tapped" is a tap on that offer. Once a visit per place, on the website from Dec 14 and in the apps from the release after 1.13.7'
    + ` (until then the app columns read 0). 7 d by place, offered/tapped: ${bits.join(' · ')}.`;
}
/** Open issues: a platform where yesterday at least INV_ISSUE_MIN visits, and
 * INV_ISSUE_SHARE of its counted visits, opened to the error with the device
 * online (an offline phone is not ours to fix). */
export function invLoadConditions(u) {
  if (!u || u.error) return [];
  const c = invLoadCounts(u, 'yesterday');
  const out = [];
  for (const [p, name] of FUNNEL_PLATFORMS) {
    const x = c[p];
    if (!x || !x.visits) continue;
    const online = { ...x.why };
    delete online.offline;
    const n = x.failed - (x.why.offline || 0);
    if (n < INV_ISSUE_MIN || n / x.visits < INV_ISSUE_SHARE) continue;
    out.push({ id: 'inv-load-failed:' + p,
      title: `${name}: ${fmtInt(n)} of ${fmtInt(x.visits)} visits yesterday opened to "Couldn't load inventory" with the device online`
        + `${whyList(online) ? ` (${whyList(online)})` : ''}. Check that the data loads on ${name} (ops/release.md 2026-12-13)` });
  }
  return out;
}
const shortDay = (day) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);

/** Plain sentences under the funnel: which platform columns are on the fixed
 * counting (docs/app.js EVENTS_V 2), since when, and which are not yet. The
 * API notes the first day each platform sent a v2 event (attribution.js); a
 * platform with no such day is labelled, never back-filled. A note drops out
 * by itself once all seven days shown are on the fixed counting. */
export function funnelNotes(u) {
  const v2 = u.funnelV2 || {}, w = u.window || {};
  const notes = [];
  const quiet = FUNNEL_PLATFORMS.filter(([p]) => p !== 'web' && !v2[p]).map(([, name]) => name);
  if (quiet.length) {
    notes.push(`${quiet.join(' and ')}: no app build with the fixed counters has reported yet. App builds made after 2 Nov 2026 send no events at all,`
      + ` so ${quiet.length > 1 ? 'these columns are' : 'this column is'} older installs only, not what the app${quiet.length > 1 ? 's' : ''} did.`
      + ' Counting resumes with the next store release.');
  }
  if (!v2.web) {
    notes.push('Web: still the old counting (a zip counted on every launch, a part search on every re-render, Pro members counted as paywall opens).'
      + ' No event from the fixed counters has arrived yet.');
  }
  for (const [p, name] of FUNNEL_PLATFORMS) {
    const since = v2[p];
    if (!since || !w.weekAgo || since <= w.weekAgo) continue;
    const before = p === 'web' ? 'the old counting (a zip on every launch, a part search on every re-render, Pro members as paywall opens)'
      : 'older installs only (app builds made after 2 Nov 2026 sent nothing until this one)';
    if (since > w.yesterday) notes.push(`${name}: the fixed counters started ${shortDay(since)}, after the days shown here. Both columns are still ${before}.`);
    else {
      const old = dayDiff(w.weekAgo, since);
      notes.push(`${name}: fixed counters since ${shortDay(since)}. The 7 d column still includes ${old} earlier day${old === 1 ? '' : 's'} of ${before}; do not compare it with last week.`);
    }
  }
  // Checkout outcome rows (2026-11-13, counting rules v4).
  const v4 = u.funnelV4 || {};
  const on = FUNNEL_PLATFORMS.filter(([p]) => v4[p]);
  const off = FUNNEL_PLATFORMS.filter(([p]) => !v4[p]).map(([, name]) => name);
  let oc = 'Checkout cancelled … Store price not loaded: how checkout taps ended, counted only by builds that report it';
  oc += on.length ? ` (${on.map(([, name]) => name).join(', ')} since ${on.map(([p]) => shortDay(v4[p])).join(', ')})` : ' (none has reported yet)';
  oc += '. "No result" is those builds\' taps minus the ends they reported (app closed, tab left at the payment page).';
  if (off.length) oc += ` A dash for ${off.join(' and ')}: no build that reports it yet${off.some((n) => n !== 'Web') ? ' (the apps: after the next store release)' : ''}.`;
  notes.push(oc);
  notes.push(invLoadNote(u));
  notes.push(intentNote(u));
  notes.push(peopleActiveNote());
  return notes;
}
const STORE_NAMES = { appstore: 'App Store', play: 'Google Play' };
// cars (2026-11-30): the app card in the Cars list on a phone browser; its
// button goes through yardscout.io/app, counted by the visitor's platform.
const PLACE_NAMES = { sheet: 'Pro sheet', toast: 'watch toast', banner: 'app banner', header: 'header badges', footer: 'footer badges', alerts: 'Alerts tab',
  cars: 'Cars app card' };
export function storeTapsLine(u) {
  const t = u.storeTaps;
  if (!t || !t.total) return '';
  return `Store link taps (7 d, web): ${t.byStore.map((x) => `${STORE_NAMES[x.store] || x.store} ${fmtInt(x.n)}`).join(', ')}`
    + ` · from: ${t.byPlace.map((x) => `${PLACE_NAMES[x.place] || x.place} ${fmtInt(x.n)}`).join(', ')}`;
}

/** One line on the free Monday email for web visitors (recap_signup.js). */
export function recapLineText(rc) {
  if (!rc) return 'Monday email (web sign-ups): not loaded';
  if (rc.error) return `Monday email (web sign-ups): could not load (${rc.error})`;
  return `Monday email (web sign-ups): ${fmtInt(rc.confirmed)} confirmed subscriber${rc.confirmed === 1 ? '' : 's'}`
    + ` (${fmtInt(rc.watches)} watch${rc.watches === 1 ? '' : 'es'}) · ${fmtInt(rc.pending)} waiting for the confirmation click`;
}

/** One line on the free emailed alert for web visitors (free_email_alert.js). */
export function freeAlertLineText(fa) {
  if (!fa) return 'Free email alert (web): not loaded';
  if (fa.error) return `Free email alert (web): could not load (${fa.error})`;
  return `Free email alert (web): ${fmtInt(fa.on)} address${fa.on === 1 ? '' : 'es'} with an alert on`
    + ` · ${fmtInt(fa.pending)} waiting for the confirmation click · ${fmtInt(fa.mailed)} emailed at least once`;
}

function usageLines(u, audience) {
  if (!u || u.error) return [`USAGE: could not load (${(u && u.error) || 'unknown'})`];
  const L = ['USAGE'];
  const d = u.devices;
  // A device row exists only once an install has a push token (the app
  // registers nothing before that), so this is NOT a count of installs.
  L.push(`  App installs with notifications turned on: ${fmtInt(d.total)} (${fmtInt(d.pro)} pro) · reachable by push now ${fmtInt(d.push)}`
    + ` · with a watch ${fmtInt(d.withWatches)} (${fmtInt(d.watches)} watches)`);
  if (d.byPlatform.length) L.push(`    ${d.byPlatform.map((r) => `${r.platform} ${r.tier} ${fmtInt(r.n)}`).join(' · ')}`);
  L.push(`    New: ${fmtInt(d.newYesterday)} yesterday · ${fmtInt(d.new7d)} in 7 d · used in last 7 d: ${fmtInt(d.active7d)}`);
  L.push('    An install that never turns notifications on is not counted here or anywhere else on the server.');
  L.push(`  Web accounts: ${fmtInt(u.web.accounts)} (${fmtInt(u.web.pro)} pro, ${fmtInt(u.web.active30d)} signed in 30 d)`
    + ` · web watches ${fmtInt(u.web.watches)} · email-alert watchers ${fmtInt(audience && audience.emailWatchers)}`);
  L.push(`  ${recapLineText(audience && audience.recap)}`);
  L.push(`  ${freeAlertLineText(audience && audience.freeAlert)}`);
  const num = (v) => String(v == null ? '–' : fmtInt(v)).padStart(7);
  L.push(`  ${peopleActiveLine(u)}`);
  L.push(`  Funnel by platform (yesterday / 7 d)`);
  L.push(`    ${''.padEnd(22)}${FUNNEL_PLATFORMS.map(([, name]) => name.padStart(11).padEnd(14)).join('')}`.trimEnd());
  L.push(`    ${''.padEnd(22)}${FUNNEL_PLATFORMS.map(() => `${'yest'.padStart(7)}${'7 d'.padStart(7)}`).join('')}`);
  for (const [k, label] of FUNNEL_ROWS) {
    L.push(`    ${label.padEnd(22)}${FUNNEL_PLATFORMS.map(([p]) => { const c = funnelCell(u, k, p); return num(c && c.yesterday) + num(c && c.week); }).join('')}`);
  }
  for (const n of funnelNotes(u)) L.push(`    Note: ${n}`);
  const taps = storeTapsLine(u);
  if (taps) L.push(`  ${taps}`);
  L.push(`  Tagged sources (first visits, 7 d): ${u.sources.length
    ? u.sources.map((s) => `${s.source} ${fmtInt(s.n)}`).join(', ') : 'none (add ?utm_source=… to links you post)'}`);
  if (u.topWatches.length) L.push(`  Most watched: ${u.topWatches.map((w) => `${w.name} ${fmtInt(w.n)}`).join(', ')}`);
  if (u.topParts && u.topParts.length) L.push(`  Most searched parts (7 d): ${u.topParts.map((x) => `${x.name} ${fmtInt(x.n)}`).join(', ')}`);
  if (u.topCars && u.topCars.length) L.push(`  Most searched cars (7 d): ${u.topCars.map((x) => `${x.name} ${fmtInt(x.n)}`).join(', ')}`);
  for (const line of partsCardLines(u.partsCard)) L.push(`  ${line}`);
  L.push(`  ${landedLine(u.landed)}`);
  // Which gate opened the sheet, and which gate people bought from (7 d).
  if (u.gates && u.gates.length) {
    L.push('  Pro sheet by gate (7 d): opens / checkout taps / purchases');
    for (const g of u.gates) L.push(`    ${g.gate.padEnd(24)} ${String(fmtInt(g.paywall)).padStart(5)} / ${g.checkout} / ${g.purchase}`);
  }
  return L;
}

function canaryLine(c) {
  if (!c) return 'Owner canary: not set up';
  if (!c.found) return 'Owner canary: your phone is not registered for push ✗';
  if (c.inGrace) return 'Owner canary: set up, waiting for the first alert to reach your phone (36 h grace)';
  return `Owner canary: last alert reached your phone ${c.ageHours == null ? 'never' : `${c.ageHours} h ago`} ${c.ok ? '✓' : '✗'}`;
}

function composeDaily(r) {
  const L = [];
  const d = new Date(r.at);
  L.push(`YardScout daily — ${d.toUTCString().slice(0, 16)} (${d.toISOString().slice(11, 16)} UTC)`);
  L.push(`Verdict: ${r.verdict}`);
  L.push('');
  // The weekly scorecard comes first (2026-11-12): the five numbers the
  // owner decides from; everything below is operational detail.
  if (r.scorecard) { L.push(...scorecardTextLines(r.scorecard)); L.push(''); }
  L.push(`OPEN ISSUES${r.openConditions.length ? ` (${r.openConditions.length})` : ''}`);
  if (r.openConditions.length) for (const c of r.openConditions) L.push(`  - ${c.title}`);
  else L.push('  none');
  L.push('');
  L.push('SCAN');
  L.push(`  Last commit: ${fmtTime(r.scan.lastCommitAt)}${r.scan.ageHours != null ? ` (${r.scan.ageHours} h ago)` : ''}`
    + `${r.scan.scrapedAt ? ` · scraped ${fmtTime(r.scan.scrapedAt)}` : ''}`);
  L.push(`  Live: ${fmtInt(r.inventory.yards)} yards · ${fmtInt(r.inventory.vehicles)} vehicles`
    + (r.inventory.publicVehicles != null && r.inventory.publicVehicles !== r.inventory.vehicles
      ? ` (public inventory_meta.json: ${fmtInt(r.inventory.publicVehicles)})` : ''));
  L.push(`  Watchdog: ${fmtWatchdog(r.watchdog)}`);
  L.push(`  ${canaryLine(r.canary)}`);
  L.push('');
  const yh = r.yardHealth;
  if (yh && !yh.error) {
    L.push(`YARD HEALTH (yard_health.json: ${yh.yards} yards, scraped ${fmtTime(yh.scrapedAt)})`);
    L.push(`  Dormant, no new car in 120+ d: ${yh.dormant.length}${yh.dormant.length ? ' — ' + nameList(yh.dormant, (y) => `${y.name} (newest ${y.newestDateAdded})`) : ''}`);
    L.push(`  MISSING from the scan (users can't see them): ${yh.missing.length}${yh.missing.length ? ' — ' + nameList(yh.missing, (y) => `${y.name} (${y.reason}; ${y.missingScans} scans)`) : ''}`);
    L.push(`  Re-serving last copy (fetch returned nothing): ${yh.carried.length}${yh.carried.length ? ' — ' + nameList(yh.carried, (y) => `${y.name} (${lastRead(y)})`) : ''}`);
    const renamed = renameLine(yh, Date.parse(r.at));
    if (renamed) L.push(renamed);
    const chainLine = (c) => `${c.chain} — ${c.stuck} of ${c.total} yards unchanged since ${String(c.since || '').slice(5, 16)}`;
    const frozenChains = (yh.chainFrozen || []).filter((c) => !c.quiet);
    const quietChains = (yh.chainFrozen || []).filter((c) => c.quiet);
    if (frozenChains.length) L.push(`  CHAIN FEED FROZEN (same-day): ${frozenChains.map(chainLine).join('; ')}`);
    if (quietChains.length) L.push(`  Quiet chains, not an issue (${CHAIN_QUIET_WHY}): ${quietChains.map(chainLine).join('; ')}`);
    if (yh.listMode) {
      L.push(`  Marked on the site, list unchanged 3+ business days (frozen = 10+, cars held from new and alerts): ${yh.frozen.length}${yh.frozen.length ? ' — ' + nameList(yh.frozen, (y) => `${y.name} (${String(y.lastChangedAt).slice(5, 10)}${y.state === 'frozen' ? ', frozen' : ''}${y.notRead ? ', not read' : ''})`) : ''}`);
      L.push(`  Early warning, not on the site yet (unchanged 3+ weekdays): ${yh.frozenSoon.length}${yh.frozenSoon.length ? ' — ' + nameList(yh.frozenSoon, (y) => `${y.name} (${String(y.lastChangedAt).slice(5, 10)})`) : ''}`);
    } else {
      L.push(`  Frozen, unchanged 3+ weekdays at the source: ${yh.frozen.length}${yh.frozen.length ? ' — ' + nameList(yh.frozen, (y) => `${y.name} (${String(y.lastChangedAt).slice(5, 10)})`) : ''}`);
    }
  } else {
    L.push(`YARD HEALTH: could not load yard_health.json (${(yh && yh.error) || 'unknown'})`);
  }
  L.push('');
  L.push('SENDS, last 24 h (ok / fail / dead tokens)');
  const active = Object.entries(r.channels).filter(([c, s]) => c !== FREE_INSTANT_METRIC && s.ok + s.fail + s.gone > 0);
  if (active.length) {
    for (const [c, s] of active) {
      L.push(`  ${c.padEnd(15)} ${String(s.ok).padStart(5)} / ${s.fail}${c.startsWith('email:') ? '' : ` / ${s.gone}`}${s.fail ? '  <-' : ''}`);
    }
  } else L.push('  no sends recorded');
  L.push(`  of the app pushes, free instant alerts: ${r.freeInstant24h || 0}`);
  L.push(`  Resend today (UTC): ${r.resend.sentToday} / ${r.resend.dailyCap}`);
  if (r.resend.heldConfirm || r.resend.heldRecap) {
    L.push(`  HELD BACK at the Resend daily cap (24 h): ${r.resend.heldConfirm} sign-up confirmation${r.resend.heldConfirm === 1 ? '' : 's'} (visitor told to try tomorrow),`
      + ` ${r.resend.heldRecap} Monday recap${r.resend.heldRecap === 1 ? '' : 's'} (retried by the hourly job on a later day)  <-`);
  }
  if (r.resend.heldFreeAlert) {
    L.push(`  HELD BACK for the free-alert email budget (24 h): ${r.resend.heldFreeAlert} free alert email${r.resend.heldFreeAlert === 1 ? '' : 's'}`
      + ' (lowest class of mail; retried on later scans for 48 h, then not sent)  <-');
  }
  for (const line of commitBudgetLines(r.commitBudget)) L.push(`  ${line}${/^CARRIED/.test(line) ? '  <-' : ''}`);
  if (r.cfUsage) L.push(`  ${r.cfUsage.line}${r.cfUsage.issues.length ? '  <-' : ''}`);
  if (r.recentErrors.length) {
    // Identical errors collapse to one line with a count.
    const groups = [];
    for (const e of r.recentErrors) {
      const g = groups.find((x) => x.channel === e.channel && x.status === e.status && x.detail === e.detail);
      if (g) g.n++; else groups.push({ ...e, n: 1 });
    }
    L.push('  Latest errors:');
    for (const e of groups.slice(0, 3)) {
      L.push(`    ${fmtTime(e.at).slice(11)} ${e.channel} HTTP ${e.status || 'net'}${e.n > 1 ? ` ×${e.n}` : ''} — ${String(e.detail || '').slice(0, 140)}`);
    }
  }
  L.push('');
  L.push(...subscriberLines(r.subscribers));
  L.push('');
  L.push(...usageLines(r.usage, r.audience));
  L.push('');
  L.push(...watchCheckLines(r.watchCheck));
  L.push('');
  L.push('— YardScout daily health (yardscout-api, 13:07 UTC). Problems also alert hourly with subject "[YardScout alert]".');
  return L.join('\n') + '\n';
}

/** Who is using the app: devices, accounts, watches and the funnel counters
 * (events_daily). Aggregate counts only — no ids, emails or tokens. One D1
 * batch; a failure here never blocks the rest of the daily email. */
async function loadUsage(env, now) {
  const today = utcDay(now), yesterday = utcDay(now - DAY), weekAgo = utcDay(now - 7 * DAY);
  const iso = (ms) => new Date(ms).toISOString();
  const watchesOk = `watches_json IS NOT NULL AND json_valid(watches_json)`;
  const [dev, users, webWatches, events, sources, top, gateRows, pfRows, v2Rows, storeRows, v4Rows, activeRows] = (await env.DB.batch([
    env.DB.prepare(
      `SELECT platform, tier, COUNT(*) AS n,
              SUM(CASE WHEN apns_token IS NOT NULL OR fcm_token IS NOT NULL THEN 1 ELSE 0 END) AS push,
              SUM(CASE WHEN ${watchesOk} AND json_array_length(watches_json) > 0 THEN 1 ELSE 0 END) AS withWatches,
              SUM(CASE WHEN ${watchesOk} THEN json_array_length(watches_json) ELSE 0 END) AS watches,
              SUM(CASE WHEN updated_at >= ?1 THEN 1 ELSE 0 END) AS active7d,
              SUM(CASE WHEN created_at >= ?2 AND created_at < ?3 THEN 1 ELSE 0 END) AS newYesterday,
              SUM(CASE WHEN created_at >= ?1 THEN 1 ELSE 0 END) AS new7d
         FROM devices GROUP BY platform, tier ORDER BY platform, tier`
    ).bind(iso(now - 7 * DAY), `${yesterday}T00:00:00`, `${today}T00:00:00`),
    env.DB.prepare(
      `SELECT tier, COUNT(*) AS n, SUM(CASE WHEN last_login_at >= ?1 THEN 1 ELSE 0 END) AS active30d
         FROM users GROUP BY tier`
    ).bind(iso(now - 30 * DAY)),
    env.DB.prepare('SELECT COUNT(*) AS n FROM watches'),
    env.DB.prepare(
      `SELECT event, platform, SUM(CASE WHEN day = ?1 THEN n ELSE 0 END) AS yesterday, SUM(n) AS week
         FROM events_daily WHERE day >= ?2 AND day < ?3 AND event NOT IN (${MARKS_SQL}) GROUP BY event, platform`
    ).bind(yesterday, weekAgo, today),
    env.DB.prepare(
      `SELECT source, SUM(n) AS n FROM events_daily
        WHERE event = 'first-visit' AND source != '' AND day >= ?1 AND day < ?2
        GROUP BY source ORDER BY n DESC LIMIT 5`
    ).bind(weekAgo, today),
    env.DB.prepare(
      `SELECT json_extract(w.value, '$.make') AS make, json_extract(w.value, '$.model') AS model, COUNT(*) AS n
         FROM devices d, json_each(d.watches_json) w
        WHERE d.watches_json IS NOT NULL AND json_valid(d.watches_json)
        GROUP BY make, model ORDER BY n DESC LIMIT 5`
    ),
    env.DB.prepare(
      `SELECT event, SUM(n) AS n FROM events_daily
        WHERE day >= ?1 AND day < ?2 AND (event LIKE 'paywall/%' OR event LIKE 'checkout/%' OR event LIKE 'purchase/%')
        GROUP BY event`
    ).bind(weekAgo, today),
    // What the Parts tab is asked for (pf/<category>, pf-car/<make-model>), 7 d,
    // and the game plan's counters (pf-yards/*, pf-forecast/*, watch-forecast/*).
    env.DB.prepare(
      `SELECT event, SUM(n) AS n FROM events_daily
        WHERE day >= ?1 AND day < ?2 AND (event LIKE 'pf/%' OR event LIKE 'pf-car/%'
          OR event LIKE 'pf-yards/%' OR event LIKE 'pf-forecast/%' OR event LIKE 'watch-forecast/%'
          OR event LIKE 'landed-view/%' OR event LIKE 'landed-src/%')
        GROUP BY event ORDER BY n DESC`
    ).bind(weekAgo, today),
    // First day each platform sent an event on counting rules v2 (all time).
    env.DB.prepare(FUNNEL_V2_SINCE_SQL),
    // store-click/<store>-<place>, 7 d: which store, from which button.
    env.DB.prepare(
      `SELECT event, SUM(n) AS n FROM events_daily
        WHERE day >= ?1 AND day < ?2 AND event LIKE 'store-click/%' GROUP BY event`
    ).bind(weekAgo, today),
    // First day each platform sent an event on counting rules v4 (checkout outcomes).
    env.DB.prepare(FUNNEL_V4_SINCE_SQL),
    // First day any device counted itself active (all time; peopleActive).
    env.DB.prepare(`SELECT MIN(day) AS since FROM events_daily WHERE event = '${ACTIVE_EVENT}'`),
  ])).map((r) => r.results || []);
  const gates = new Map();
  for (const r of gateRows) {
    const [kind, gate] = String(r.event).split('/');
    if (!gates.has(gate)) gates.set(gate, { gate, paywall: 0, checkout: 0, purchase: 0 });
    gates.get(gate)[kind] += r.n;
  }
  const topParts = pfRows.filter((r) => String(r.event).startsWith('pf/')).slice(0, 8).map((r) => ({ name: String(r.event).slice(3), n: r.n }));
  const topCars = pfRows.filter((r) => String(r.event).startsWith('pf-car/')).slice(0, 8).map((r) => ({ name: String(r.event).slice(7), n: r.n }));
  const sum = (rows, k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
  // funnel[event] = totals + .by[platform], exactly as reported per platform.
  const funnel = {};
  const invWhy = {};   // platform -> why -> {yesterday, week} (inv-load/failed-<why>)
  const intentBy = {};   // place -> {shown, used}, 7 d, all platforms (intent-ask/*)
  const addFunnel = (key, e) => {
    const f = funnel[key] || (funnel[key] = { yesterday: 0, week: 0, by: {} });
    const b = f.by[e.platform] || (f.by[e.platform] = { yesterday: 0, week: 0 });
    f.yesterday += e.yesterday || 0; f.week += e.week || 0;
    b.yesterday += e.yesterday || 0; b.week += e.week || 0;
  };
  for (const e of events) {
    addFunnel(e.event, e);
    // 'review-prompt/<reason>' (in-app rating sheet, 1.12.11+) rolls up into one row.
    if (String(e.event).startsWith('review-prompt/')) addFunnel('review-prompt', e);
    // Checkout outcomes roll up into one row each; failures and product load
    // failures over all their classes (the scorecard names the classes).
    const ev = String(e.event);
    // intent-ask/<place>-shown|-used: every place in one row each, and the
    // 7 days per place over all platforms for the note (intentNote).
    const im = /^intent-ask\/([a-z0-9-]+)-(shown|used)$/.exec(ev);
    if (im) {
      addFunnel(`intent:${im[2]}`, e);
      const c = intentBy[im[1]] || (intentBy[im[1]] = { shown: 0, used: 0 });
      c[im[2]] += e.week || 0;
    }
    // pro-setup/<step>-shown|-used: every step in one row each.
    const sm = /^pro-setup\/(?:watch|pick|alerts)-(shown|used)$/.exec(ev);
    if (sm) addFunnel(`setup:${sm[1]}`, e);
    if (ev.startsWith(CHECKOUT_END_PREFIX)) {
      const o = ev.slice(CHECKOUT_END_PREFIX.length);
      addFunnel(o.startsWith('failed-') ? 'co:failed' : `co:${o}`, e);
      addFunnel('co:ended', e);
    } else if (ev.startsWith(PRODUCT_FAIL_PREFIX)) addFunnel('co:product-failed', e);
    else if (ev.startsWith(INV_LOAD_PREFIX)) {
      // How each counted visit's first inventory load went (invLoadCounts).
      addFunnel('inv:all', e);
      const o = ev.slice(INV_LOAD_PREFIX.length);
      if (o.startsWith('failed-')) {
        addFunnel('inv:failed', e);
        const why = o.slice(7) || 'unknown';
        const byP = invWhy[e.platform] || (invWhy[e.platform] = {});
        const c = byP[why] || (byP[why] = { yesterday: 0, week: 0 });
        c.yesterday += e.yesterday || 0; c.week += e.week || 0;
      }
    }
  }
  // "No result": v4 taps minus recorded ends, per platform and column (never below 0).
  {
    const tries = funnel[CHECKOUT_TRY] || { by: {} }, ended = funnel['co:ended'] || { by: {} };
    const nr = funnel['co:noresult'] = { yesterday: 0, week: 0, by: {} };
    for (const p of new Set([...Object.keys(tries.by), ...Object.keys(ended.by)])) {
      const t = tries.by[p] || { yesterday: 0, week: 0 }, d = ended.by[p] || { yesterday: 0, week: 0 };
      const c = { yesterday: Math.max(0, t.yesterday - d.yesterday), week: Math.max(0, t.week - d.week) };
      nr.by[p] = c; nr.yesterday += c.yesterday; nr.week += c.week;
    }
  }
  const funnelV2 = {}, funnelV4 = {};
  for (const r of v2Rows) funnelV2[r.platform] = r.since;
  for (const r of v4Rows) funnelV4[r.platform] = r.since;
  const storeBy = { store: new Map(), place: new Map() };
  let storeTotal = 0;
  for (const r of storeRows) {
    const rest = String(r.event).slice('store-click/'.length);
    const i = rest.indexOf('-');
    const store = i < 0 ? rest : rest.slice(0, i), place = i < 0 ? 'other' : rest.slice(i + 1);
    storeBy.store.set(store, (storeBy.store.get(store) || 0) + r.n);
    storeBy.place.set(place, (storeBy.place.get(place) || 0) + r.n);
    storeTotal += r.n;
  }
  const ranked = (m, key) => [...m].map(([k, n]) => ({ [key]: k, n })).sort((a, b) => b.n - a.n || String(a[key]).localeCompare(String(b[key])));
  return {
    devices: {
      total: sum(dev, 'n'), pro: sum(dev.filter((r) => r.tier === 'pro'), 'n'),
      push: sum(dev, 'push'), withWatches: sum(dev, 'withWatches'), watches: sum(dev, 'watches'),
      active7d: sum(dev, 'active7d'), newYesterday: sum(dev, 'newYesterday'), new7d: sum(dev, 'new7d'),
      byPlatform: dev.map((r) => ({ platform: r.platform, tier: r.tier, n: r.n })),
    },
    web: {
      accounts: sum(users, 'n'), pro: sum(users.filter((r) => r.tier !== 'free'), 'n'),
      active30d: sum(users, 'active30d'), watches: (webWatches[0] && webWatches[0].n) || 0,
    },
    funnel,
    funnelV2,
    funnelV4,
    invWhy,
    intentBy,
    activeSince: (activeRows[0] && activeRows[0].since) || null,
    window: { yesterday, weekAgo, today },
    storeTaps: { total: storeTotal, byStore: ranked(storeBy.store, 'store'), byPlace: ranked(storeBy.place, 'place') },
    sources: sources.map((r) => ({ source: r.source, n: r.n })),
    topWatches: top.map((r) => ({ name: [r.make, r.model].filter(Boolean).join(' ') || 'any', n: r.n })),
    topParts, topCars,
    partsCard: partsCardCounts(pfRows),
    landed: landedCounts(pfRows),
    gates: [...gates.values()].sort((a, b) => b.purchase - a.purchase || b.checkout - a.checkout || b.paywall - a.paywall).slice(0, 10),
  };
}

/* ===== daily email, HTML (2026-10-29: owner asked for "easier to read") =====
 * Same numbers as composeDaily (which stays as the text/plain part). Inline
 * styles only and table layout: what every mail client renders. */
const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const C = { ink: '#1c1c1a', dim: '#6b675f', line: '#e4e0d6', soft: '#f6f4ee', accent: '#0b6477', ok: '#3f6c33', bad: '#b03429' };
const TD = `padding:6px 10px;border-bottom:1px solid ${C.line};font-size:14px;color:${C.ink};`;
const TDN = TD + 'text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;';
const TH = `padding:6px 10px;border-bottom:2px solid ${C.line};font-size:12px;color:${C.dim};text-align:left;font-weight:600;text-transform:uppercase;letter-spacing:.04em;`;
const THN = TH + 'text-align:right;';

function hSection(title, inner, note = '') {
  return `<tr><td style="padding:18px 22px 4px;">
    <div style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.accent};margin:0 0 8px;">${esc(title)}${note ? ` <span style="color:${C.dim};font-weight:400;text-transform:none;letter-spacing:0;">${note}</span>` : ''}</div>
    ${inner}</td></tr>`;
}
function hTable(head, rows, numericFrom = 1) {
  const th = head.map((h, i) => `<th style="${i >= numericFrom ? THN : TH}">${esc(h)}</th>`).join('');
  const tr = rows.map((r) => `<tr>${r.map((c, i) => `<td style="${i >= numericFrom ? TDN : TD}">${c}</td>`).join('')}</tr>`).join('');
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">${th ? `<tr>${th}</tr>` : ''}${tr}</table>`;
}
function hStats(items) {
  const cells = items.map(([label, value]) => `<td style="padding:10px 12px;background:${C.soft};border-radius:8px;vertical-align:top;">
      <div style="font-size:11px;color:${C.dim};text-transform:uppercase;letter-spacing:.05em;">${esc(label)}</div>
      <div style="font-size:20px;font-weight:700;color:${C.ink};margin-top:2px;">${value}</div></td>`);
  return `<table role="presentation" cellpadding="0" cellspacing="6" style="width:100%;border-collapse:separate;"><tr>${cells.join('')}</tr></table>`;
}
const hMuted = (t) => `<div style="font-size:14px;color:${C.dim};">${t}</div>`;
const hList = (items) => `<ul style="margin:4px 0 0;padding-left:18px;font-size:13px;line-height:1.6;color:${C.ink};">${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
const ago = (h) => (h == null ? '' : h < 1 ? `${Math.round(h * 60)} min ago` : `${h} h ago`);

export function composeDailyHtml(r) {
  const d = new Date(r.at);
  const good = !r.openConditions.length;
  const badge = `<span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:13px;font-weight:700;color:#fff;background:${good ? C.ok : C.bad};">${esc(r.verdict)}</span>`;
  const S = [];

  if (r.scorecard) S.push(scorecardHtml(r.scorecard, { esc, C }));
  S.push(hSection('Open issues', r.openConditions.length
    ? hList(r.openConditions.map((c) => `<span style="color:${C.bad};font-weight:600;">${esc(c.title)}</span>`))
    : hMuted('None.')));

  S.push(hSection('Scan', hStats([
    ['Yards live', fmtInt(r.inventory.yards)],
    ['Cars', fmtInt(r.inventory.vehicles)],
    ['Last scan', esc(ago(r.scan.ageHours) || fmtTime(r.scan.lastCommitAt))],
  ]) + `<div style="font-size:13px;color:${C.dim};margin-top:6px;">Watchdog: ${esc(fmtWatchdog(r.watchdog))}</div>`
    + `<div style="font-size:13px;margin-top:4px;color:${!r.canary ? C.dim : r.canary.ok ? C.ok : C.bad};">${esc(canaryLine(r.canary))}</div>`));

  const yh = r.yardHealth;
  if (yh && !yh.error) {
    const parts = [];
    parts.push(`<div style="font-size:14px;margin:2px 0;"><strong>${yh.dormant.length}</strong> dormant <span style="color:${C.dim};">(no new car in 120+ days)</span></div>`);
    if (yh.dormant.length) parts.push(hList(yh.dormant.slice(0, MAX_YARD_NAMES).map((y) => `${esc(y.name)} <span style="color:${C.dim};">· newest ${esc(y.newestDateAdded)}</span>`)));
    if (yh.missing.length) {
      parts.push(`<div style="font-size:14px;margin:10px 0 2px;color:${C.bad};"><strong>${yh.missing.length}</strong> missing from the scan <span style="color:${C.dim};">(users can't see these yards at all)</span></div>`);
      parts.push(hList(yh.missing.map((y) => `${esc(y.name)} <span style="color:${C.dim};">· ${esc(y.reason)} · gone ${y.missingScans} scans${y.count ? ` · had ${fmtInt(y.count)} cars` : ''}</span>`)));
    }
    const chainItem = (c) => `${esc(c.chain)} <span style="color:${C.dim};">· ${c.stuck} of ${c.total} yards · since ${esc(String(c.since || '').slice(5, 16))}</span>`;
    const frozenChains = (yh.chainFrozen || []).filter((c) => !c.quiet);
    const quietChains = (yh.chainFrozen || []).filter((c) => c.quiet);
    if (frozenChains.length) {
      parts.push(`<div style="font-size:14px;margin:10px 0 2px;color:${C.bad};"><strong>Chain feed frozen</strong> <span style="color:${C.dim};">(most of a chain's yards unchanged for a day: their system, not ours)</span></div>`);
      parts.push(hList(frozenChains.map(chainItem)));
    }
    if (quietChains.length) {
      parts.push(`<div style="font-size:14px;margin:10px 0 2px;"><strong>${quietChains.length}</strong> chain${quietChains.length === 1 ? '' : 's'} quiet, not an issue <span style="color:${C.dim};">(${CHAIN_QUIET_WHY})</span></div>`);
      parts.push(hList(quietChains.map(chainItem)));
    }
    if (yh.carried.length) {
      parts.push(`<div style="font-size:14px;margin:10px 0 2px;color:${C.bad};"><strong>${yh.carried.length}</strong> re-serving last copy <span style="color:${C.dim};">(our fetch returned nothing — check the adapter or the source)</span></div>`);
      parts.push(hList(yh.carried.map((y) => `${esc(y.name)} <span style="color:${C.dim};">· ${fmtInt(y.count)} cars · ${esc(lastRead(y))}</span>`)));
    }
    const renamed = renamesSince(yh, Date.parse(r.at) - DAY);
    if (renamed.length) {
      const theirs = renamed.some((e) => !e.ours);
      parts.push(`<div style="font-size:14px;margin:10px 0 2px;${theirs ? `color:${C.bad};` : ''}"><strong>${renamed.length}</strong> chain rename${renamed.length === 1 ? '' : 's'} between two scans <span style="color:${C.dim};">(same cars, new make/model names: watches and parts follow names)</span></div>`);
      parts.push(hList(renamed.map((e) => esc(renameText(e)))));
    }
    parts.push(yh.listMode
      ? `<div style="font-size:14px;margin:10px 0 2px;"><strong>${yh.frozen.length}</strong> marked on the site <span style="color:${C.dim};">(the yard's own list unchanged 3+ business days; frozen = 10+, cars held from new and alerts)</span></div>`
      : `<div style="font-size:14px;margin:10px 0 2px;"><strong>${yh.frozen.length}</strong> frozen <span style="color:${C.dim};">(the yard's own list unchanged 3+ weekdays)</span></div>`);
    if (yh.frozen.length) parts.push(hList(yh.frozen.slice(0, MAX_YARD_NAMES).map((y) => `${esc(y.name)} <span style="color:${C.dim};">· since ${esc(String(y.lastChangedAt).slice(5, 10))}${y.state === 'frozen' ? ' · frozen' : ''}${y.notRead ? ' · not read' : ''}</span>`))
      + (yh.frozen.length > MAX_YARD_NAMES ? hMuted(`+${yh.frozen.length - MAX_YARD_NAMES} more`) : ''));
    if (yh.listMode && yh.frozenSoon.length) {
      parts.push(`<div style="font-size:14px;margin:10px 0 2px;"><strong>${yh.frozenSoon.length}</strong> early warning <span style="color:${C.dim};">(unchanged 3+ weekdays, not on the site yet)</span></div>`);
      parts.push(hList(yh.frozenSoon.slice(0, MAX_YARD_NAMES).map((y) => `${esc(y.name)} <span style="color:${C.dim};">· since ${esc(String(y.lastChangedAt).slice(5, 10))}</span>`))
        + (yh.frozenSoon.length > MAX_YARD_NAMES ? hMuted(`+${yh.frozenSoon.length - MAX_YARD_NAMES} more`) : ''));
    }
    S.push(hSection('Yard health', parts.join(''), `${yh.yards} yards checked`));
  } else {
    S.push(hSection('Yard health', hMuted(`Could not load yard_health.json (${esc((yh && yh.error) || 'unknown')})`)));
  }

  const active = Object.entries(r.channels).filter(([c, s]) => c !== FREE_INSTANT_METRIC && s.ok + s.fail + s.gone > 0);
  const sendRows = active.map(([c, s]) => [esc(c), fmtInt(s.ok),
    s.fail ? `<span style="color:${C.bad};font-weight:700;">${s.fail}</span>` : '0',
    c.startsWith('email:') ? '—' : String(s.gone)]);
  let sends = active.length ? hTable(['Channel', 'Sent', 'Failed', 'Dead tokens'], sendRows) : hMuted('No sends in the last 24 h.');
  sends += `<div style="font-size:13px;color:${C.dim};margin-top:6px;">Of the app pushes, free instant alerts: ${fmtInt(r.freeInstant24h || 0)}</div>`;
  sends += `<div style="font-size:13px;color:${C.dim};margin-top:6px;">Resend today: ${r.resend.sentToday} of ${r.resend.dailyCap}</div>`;
  if (r.resend.heldConfirm || r.resend.heldRecap) {
    sends += `<div style="font-size:13px;color:${C.bad};font-weight:600;margin-top:4px;">Held back at the daily cap (24 h): ${fmtInt(r.resend.heldConfirm)} sign-up confirmations (visitor told to try tomorrow), ${fmtInt(r.resend.heldRecap)} Monday recaps (retried on a later day)</div>`;
  }
  if (r.resend.heldFreeAlert) {
    sends += `<div style="font-size:13px;color:${C.bad};font-weight:600;margin-top:4px;">Held back for the free-alert email budget (24 h): ${fmtInt(r.resend.heldFreeAlert)} free alert emails (lowest class of mail; retried on later scans for 48 h, then not sent)</div>`;
  }
  for (const line of commitBudgetLines(r.commitBudget)) {
    const carried = /^CARRIED/.test(line);
    sends += `<div style="font-size:13px;color:${carried ? C.bad : C.dim};${carried ? 'font-weight:600;' : ''}margin-top:${carried ? 4 : 6}px;">${esc(carried ? line.replace(/^CARRIED TO THE NEXT SCAN/, 'Carried to the next scan') : line)}</div>`;
  }
  if (r.cfUsage) {
    const bad = r.cfUsage.issues.length > 0;
    sends += `<div style="font-size:13px;color:${bad ? C.bad : C.dim};${bad ? 'font-weight:600;' : ''}margin-top:6px;">${esc(r.cfUsage.line)}</div>`;
  }
  if (r.recentErrors.length) {
    sends += hList(r.recentErrors.slice(0, 3).map((e) => `<span style="color:${C.bad};">${esc(fmtTime(e.at).slice(11))} ${esc(e.channel)} HTTP ${esc(e.status || 'net')}</span> — ${esc(String(e.detail || '').slice(0, 140))}`));
  }
  S.push(hSection('Alerts sent', sends, 'last 24 h'));

  const sb = r.subscribers;
  if (sb && !sb.error) {
    const s = subscriberSummary(sb);
    let body = hStats([[`Paying${s.complete ? '' : ' (at least)'}`, fmtInt(s.paying)], ...s.parts]);
    body += `<div style="font-size:13px;color:${C.dim};margin:6px 0 2px;">Free Pro you gave out (comps): ${fmtInt(s.comps)}${s.notes.length ? '<br>' + s.notes.map(esc).join('<br>') : ''}</div>`;
    S.push(hSection('Paying subscribers', body, 'store reports run a day behind'));
  } else {
    S.push(hSection('Paying subscribers', hMuted(`Could not load (${esc((sb && sb.error) || 'unknown')})`)));
  }

  const u = r.usage;
  if (u && !u.error) {
    const dv = u.devices;
    let usage = hStats([
      ['Apps with alerts on', `${fmtInt(dv.total)}<span style="font-size:13px;color:${C.dim};font-weight:400;"> · ${fmtInt(dv.pro)} Pro</span>`],
      ['Push token live', fmtInt(dv.push)],
      ['Watching', `${fmtInt(dv.withWatches)}<span style="font-size:13px;color:${C.dim};font-weight:400;"> · ${fmtInt(dv.watches)} watches</span>`],
    ]);
    usage += `<div style="font-size:13px;color:${C.dim};margin:6px 0 2px;">${dv.byPlatform.map((p) => `${esc(p.platform)} ${esc(p.tier)} ${fmtInt(p.n)}`).join(' · ')}
      &nbsp;|&nbsp; new: ${fmtInt(dv.newYesterday)} yesterday, ${fmtInt(dv.new7d)} in 7 d &nbsp;|&nbsp; used in last 7 d: ${fmtInt(dv.active7d)}<br>
      &ldquo;Apps with alerts on&rdquo; counts app installs that turned notifications on. An install that never does is not counted here or anywhere else on the server.<br>
      Web: ${fmtInt(u.web.accounts)} account${u.web.accounts === 1 ? '' : 's'} (${fmtInt(u.web.pro)} Pro) · ${fmtInt(u.web.watches)} web watches · ${fmtInt(r.audience && r.audience.emailWatchers)} email-alert watchers<br>
      ${esc(recapLineText(r.audience && r.audience.recap))}<br>
      ${esc(freeAlertLineText(r.audience && r.audience.freeAlert))}</div>`;
    S.push(hSection('Users', usage));

    // Funnel by platform: one "yesterday / 7 d" cell per platform (six number
    // columns do not fit a phone's mail app), a dash where a step cannot
    // happen on that platform, and plain notes on what predates the fix.
    // A long pair (1,234 / 10,456) may wrap between its two numbers on a
    // narrow screen, so the table never makes the email scroll sideways.
    const fTD = TDN.replace('white-space:nowrap;', '').replace('padding:6px 10px', 'padding:6px 6px');
    const fTH = THN.replace('padding:6px 10px', 'padding:6px 6px');
    const fRows = FUNNEL_ROWS.map(([k, label]) => {
      const f = u.funnel[k] || { yesterday: 0, week: 0 };
      const strong = k === 'pro-converted' && f.week ? `font-weight:700;color:${C.ok};` : '';
      return `<tr><td style="${TD}"><span style="${strong}">${esc(label)}</span></td>${FUNNEL_PLATFORMS.map(([p]) => {
        const c = funnelCell(u, k, p);
        if (!c) return `<td style="${fTD}color:${C.dim};">–</td>`;
        const pair = `${fmtInt(c.yesterday)} / ${fmtInt(c.week)}`;
        return `<td style="${fTD}${pair.length <= 9 ? 'white-space:nowrap;' : ''}">${pair}</td>`;
      }).join('')}</tr>`;
    }).join('');
    let funnelHtml = `<div style="font-size:14px;color:${C.ink};margin:2px 0 8px;"><strong>${esc(peopleActiveLine(u))}</strong></div>`;
    funnelHtml += `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">`
      + `<tr><th style="${TH}"></th>${FUNNEL_PLATFORMS.map(([, name]) => `<th style="${fTH}">${esc(name)}</th>`).join('')}</tr>${fRows}</table>`;
    const fNotes = funnelNotes(u);
    if (fNotes.length) funnelHtml += `<div style="font-size:13px;line-height:1.5;color:${C.dim};margin-top:8px;">${fNotes.map(esc).join('<br>')}</div>`;
    const taps = storeTapsLine(u);
    if (taps) funnelHtml += `<div style="font-size:13px;color:${C.ink};margin-top:8px;">${esc(taps)}</div>`;
    S.push(hSection('Funnel', funnelHtml, 'by platform, as reported · yesterday / 7 days'));

    if (u.gates && u.gates.length) {
      S.push(hSection('What opens the Pro sheet', hTable(['Gate', 'Opens', 'Checkout', 'Bought'],
        u.gates.map((g) => [esc(g.gate), fmtInt(g.paywall), fmtInt(g.checkout), g.purchase ? `<strong style="color:${C.ok};">${g.purchase}</strong>` : '0'])), '7 days'));
    }
    const extras = [];
    extras.push(`<div style="font-size:14px;margin:2px 0;"><span style="color:${C.dim};">Tagged sources (first visits, 7 d):</span> ${u.sources.length
      ? u.sources.map((x) => `${esc(x.source)} <strong>${fmtInt(x.n)}</strong>`).join(', ')
      : '<span style="color:' + C.dim + ';">none yet — add ?utm_source=… to links you post</span>'}</div>`);
    if (u.topWatches.length) extras.push(`<div style="font-size:14px;margin:6px 0 2px;"><span style="color:${C.dim};">Most watched:</span> ${u.topWatches.map((w) => `${esc(w.name)} <strong>${fmtInt(w.n)}</strong>`).join(', ')}</div>`);
    if (u.topParts && u.topParts.length) extras.push(`<div style="font-size:14px;margin:6px 0 2px;"><span style="color:${C.dim};">Most searched parts (7 d):</span> ${u.topParts.map((x) => `${esc(x.name)} <strong>${fmtInt(x.n)}</strong>`).join(', ')}</div>`);
    if (u.topCars && u.topCars.length) extras.push(`<div style="font-size:14px;margin:6px 0 2px;"><span style="color:${C.dim};">Most searched cars (7 d):</span> ${u.topCars.map((x) => `${esc(x.name)} <strong>${fmtInt(x.n)}</strong>`).join(', ')}</div>`);
    for (const line of [...partsCardLines(u.partsCard), landedLine(u.landed)]) {
      const i = line.indexOf(': ');
      extras.push(`<div style="font-size:14px;margin:6px 0 2px;"><span style="color:${C.dim};">${esc(line.slice(0, i + 1))}</span> ${esc(line.slice(i + 2))}</div>`);
    }
    S.push(hSection('Where people come from', extras.join('')));
  } else {
    S.push(hSection('Usage', hMuted(`Could not load (${esc((u && u.error) || 'unknown')})`)));
  }

  const wc = r.watchCheck;
  if (wc && !wc.error) {
    let body = `<div style="font-size:14px;"><strong>${fmtInt(wc.watches)}</strong> watches on <strong>${fmtInt(wc.names)}</strong> make/model names · <span style="color:${C.ok};font-weight:600;">${fmtInt(wc.resolved)} name cars in the scan ✓</span></div>`;
    if (wc.orphans.length) body += `<div style="font-size:13px;color:${C.dim};margin-top:4px;">Naming no car right now (${wc.orphans.length}): ${wc.orphans.slice(0, 12).map((o) => `${esc(`${o.make} ${o.model}`.trim())} (${o.watches})`).join(', ')}${wc.orphans.length > 12 ? ', …' : ''}</div>`;
    if (wc.newlyOrphaned.length) body += `<div style="font-size:13px;color:${C.bad};font-weight:600;margin-top:4px;">New since yesterday — a rename may have broken these: ${wc.newlyOrphaned.map((o) => esc(`${o.make} ${o.model}`.trim())).join(', ')}</div>`;
    S.push(hSection('Saved watches', body, 'every watched name checked against the scan'));
  } else {
    S.push(hSection('Saved watches', hMuted(`Could not check (${esc((wc && wc.error) || 'unknown')})`)));
  }

  return `<!doctype html><html><body style="margin:0;padding:0;background:${C.soft};">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:${C.soft};"><tr><td align="center" style="padding:20px 10px;">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:640px;background:#fff;border:1px solid ${C.line};border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<tr><td style="padding:20px 22px 6px;border-bottom:3px solid ${C.accent};">
  <div style="font-size:20px;font-weight:800;color:${C.ink};">YardScout daily</div>
  <div style="font-size:13px;color:${C.dim};margin:2px 0 10px;">${esc(d.toUTCString().slice(0, 16))} · ${esc(d.toISOString().slice(11, 16))} UTC</div>
  ${badge}
</td></tr>
${S.join('\n')}
<tr><td style="padding:18px 22px 20px;font-size:12px;color:${C.dim};border-top:1px solid ${C.line};">
  Sent daily at 13:07 UTC by yardscout-api. Problems also alert hourly with the subject “[YardScout alert]”.
</td></tr>
</table></td></tr></table></body></html>`;
}

/* ===== saved watches still name real cars? (2026-11-02) =====
 * Watches are never rewritten when names change on our side; the matcher
 * adapts (alerts.js watchMatches). This proves it every morning: every
 * distinct make/model people watch (device + account watches) is checked
 * against models.json (every name in the scan). A name that resolves to no
 * car can be legitimate (an '86 Celica nobody has today); a name that
 * resolved YESTERDAY and not today is a rename that just broke a watch — an
 * open issue. Names only; no ids, no emails. */
const ORPHANS_KEY = 'ops:watch-orphans';
async function loadWatchCheck(env, now) {
  const [dev, acct, models] = await Promise.all([
    env.DB.prepare(
      `SELECT json_extract(w.value,'$.make') AS make, json_extract(w.value,'$.model') AS model, COUNT(*) AS n
         FROM devices d, json_each(d.watches_json) w WHERE json_valid(d.watches_json) GROUP BY 1, 2`
    ).all().then((r) => r.results || []),
    env.DB.prepare('SELECT make, model, COUNT(*) AS n FROM watches GROUP BY 1, 2').all().then((r) => r.results || []),
    fetchPublicJson(env, 'models.json'),
  ]);
  if (!models.data || typeof models.data.makes !== 'object') return { error: models.error || 'models.json unexpected shape' };
  const names = new Map();
  for (const r of [...dev, ...acct]) {
    const make = String(r.make || '').trim(), model = String(r.model || '').trim();
    if (!make && !model) continue;
    const key = `${make}\u0000${model}`;
    names.set(key, { make, model, watches: (names.get(key)?.watches || 0) + (r.n || 0) });
  }
  const cars = [];
  for (const [make, ms] of Object.entries(models.data.makes)) for (const model of Object.keys(ms)) cars.push({ make, model, year: 0, lat: null, lng: null, vpic: null });
  const orphans = [];
  for (const w of names.values()) {
    const probe = { make: w.make, model: w.model };
    // models.json has names only. A "<model> Sedan" watch names a car when its
    // plain model is in the scan; which of those are sedans the VIN settles.
    const kb = bodyWatchName(w.model);
    if (!cars.some((c) => watchMatches(probe, kb ? { ...c, body: kb.body } : c))) orphans.push(w);
  }
  orphans.sort((a, b) => b.watches - a.watches || a.make.localeCompare(b.make));
  // "Newly orphaned" = resolved on the previous run, orphaned now. A brand-new
  // watch for a car nobody has today is NOT new (it never resolved); only a
  // name we were matching yesterday and aren't today points at a rename.
  const key = (o) => `${o.make}\u0000${o.model}`;
  const orphanKeys = new Set(orphans.map(key));
  const resolvedKeys = [...names.values()].map(key).filter((k) => !orphanKeys.has(k));
  let prev = null;
  try { prev = JSON.parse(await env.ENTITLEMENTS.get(ORPHANS_KEY) || 'null'); } catch { prev = null; }
  const prevResolved = new Set((prev && Array.isArray(prev.resolved)) ? prev.resolved : []);
  const newlyOrphaned = orphans.filter((o) => prevResolved.has(key(o)));
  try { await env.ENTITLEMENTS.put(ORPHANS_KEY, JSON.stringify({ resolved: resolvedKeys, orphans: [...orphanKeys] })); } catch { /* next run compares against the old set */ }
  const totalWatches = [...names.values()].reduce((k, w) => k + w.watches, 0);
  return { scrapedAt: models.data.scrapedAt || null, names: names.size, watches: totalWatches,
    resolved: names.size - orphans.length, orphans, newlyOrphaned };
}

function watchCheckLines(c) {
  if (!c) return ['WATCHES: not checked'];
  if (c.error) return [`WATCHES: could not check (${c.error})`];
  const L = [`WATCHES: ${fmtInt(c.watches)} watches on ${fmtInt(c.names)} make/model names · ${fmtInt(c.resolved)} name cars in the scan ✓`];
  if (c.orphans.length) L.push(`  Naming no car right now (${c.orphans.length}): ${c.orphans.slice(0, 12).map((o) => `${o.make} ${o.model}`.trim() + ` (${o.watches})`).join(', ')}${c.orphans.length > 12 ? ', …' : ''}`);
  if (c.newlyOrphaned.length) L.push(`  NEW since yesterday — a rename may have broken these: ${c.newlyOrphaned.map((o) => `${o.make} ${o.model}`.trim()).join(', ')}`);
  return L;
}

/* ===== Paying subscribers =====
 * Web (Stripe) subscribers and free comps: the entitlement records the site
 * Worker writes (ent:<email> in ENTITLEMENTS; source stripe / comp /
 * apple_iap / google_play). App Store and Google Play counts: each store's
 * own subscription report (Google Play since 2026-12-28 order by order, with
 * who switched off the renewal), pulled daily before this email by
 * .github/workflows/store-subscribers.yml into KV ops:store-subs. Store
 * reports count paid subscriptions only, so comps and test purchases never
 * inflate them. Counts only, never emails. */
const STORE_SUBS_KEY = 'ops:store-subs';
const STORE_SUBS_STALE_H = 36;

async function loadSubscribers(env, now) {
  // stripeTrial: web subscriptions still in their free trial (nothing paid
  // yet; billing/free-trial-1130). Never added to "paying".
  // webTrials: every web trial ever started and how it ended (webTrialOf).
  const out = { stripe: 0, stripeTrial: 0, comps: 0, stores: null, storesAgeH: null, webTrials: { started: 0, running: 0, paid: 0 } };
  let cursor = null;
  let seen = 0;
  do {
    const page = await env.ENTITLEMENTS.list({ prefix: 'ent:', cursor: cursor || undefined, limit: 1000 });
    for (const k of page.keys) {
      seen++;
      const ent = await env.ENTITLEMENTS.get(k.name, 'json');
      const wt = webTrialOf(ent, now);
      if (wt) { out.webTrials.started++; if (wt !== 'ended') out.webTrials[wt]++; }
      if (!ent || !ent.pro || (ent.expiresAt && Date.parse(ent.expiresAt) <= now)) continue;
      if (ent.source === 'stripe') { if (ent.trial) out.stripeTrial++; else out.stripe++; }
      else if (ent.source === 'comp') out.comps++;
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor && seen < 5000);
  out.stores = await env.ENTITLEMENTS.get(STORE_SUBS_KEY, 'json');
  if (out.stores && out.stores.at) out.storesAgeH = Math.round((now - Date.parse(out.stores.at)) / 36e5);
  return out;
}

/** {paying, parts: [[label, value-text]], complete, notes} for both renderers. */
function subscriberSummary(sb) {
  const parts = [];
  const notes = [];
  let paying = 0;
  let complete = true;
  const stale = sb.storesAgeH != null && sb.storesAgeH > STORE_SUBS_STALE_H;
  for (const [key, label] of [['apple', 'App Store'], ['google', 'Google Play']]) {
    const st = sb.stores && sb.stores[key];
    if (st && Number.isFinite(st.active)) {
      paying += st.active;
      parts.push([label, `${fmtInt(st.active)}${st.asOf ? ` (as of ${String(st.asOf).slice(5)})` : ''}`]);
      // Apple's report splits trials out; Play's counts them as active, so
      // store_subscribers.py gives Google's paid count with an upper bound.
      if (st.trial) notes.push(`${label}: ${st.trialUpTo ? 'up to ' : ''}${fmtInt(st.trial)} more in a free trial`);
      if (st.trialNote) notes.push(`${label}: ${st.trialNote}`);
      // Counted with the paying ones: their paid time still runs.
      if (key === 'google' && st.renewOff) notes.push(renewOffText(st.renewOff, st.active, st.renewOffEnds));
    } else {
      complete = false;
      parts.push([label, '?']);
      notes.push(`${label}: ${(st && st.error) || 'store counts not pulled yet (store-subscribers workflow)'}`);
    }
  }
  paying += sb.stripe;
  parts.push(['Web (Stripe)', fmtInt(sb.stripe)]);
  if (sb.stripeTrial) notes.push(`Web (Stripe): ${fmtInt(sb.stripeTrial)} more in a free trial`);
  if (stale) notes.push(`store counts are ${sb.storesAgeH} h old; the store-subscribers workflow may be failing`);
  return { paying, parts, complete, notes, comps: sb.comps };
}

/* Requests Cloudflare cut off because they needed too much computing time
 * (the visitor gets an error page instead of the page), and the day's requests
 * against the free plan. Counted by .github/workflows/cf-usage.yml, four
 * times a day, into KV ops:cf-usage. From 2026-12-17 to 12-26 the yard pages
 * needed far too much and nothing said so: 918 requests cut off in ten days,
 * 309 of them on 12-23. The five days before had none, so CF_CUT_OFF_MIN in a
 * day is an open issue. */
const CF_USAGE_KEY = 'ops:cf-usage';
const CF_USAGE_STALE_H = 36;
const CF_CUT_OFF_MIN = 10;
const CF_REQUESTS_CAP = 100000;
const CF_REQUESTS_WARN = 0.8;
const CF_SCRIPT_NAMES = { 'yardscout-site': 'website', 'yardscout-api': 'API' };
/** {line, issues: [{id, title}]} of the stored count ({at, hours, requests,
 * cutOff: {script: n}}). Pure (tested). */
export function cfUsageReport(u, now) {
  const at = u ? Date.parse(u.at) : NaN;
  if (!u || !Number.isFinite(at) || !Number.isFinite(u.requests)) return { line: 'Cloudflare: not counted yet (cf-usage workflow)', issues: [] };
  const per = Object.entries(u.cutOff || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const cut = per.reduce((k, [, n]) => k + n, 0);
  const where = per.map(([s, n]) => `${CF_SCRIPT_NAMES[s] || s} ${fmtInt(n)}`).join(', ');
  const ageH = Math.round((now - at) / H);
  const stale = ageH > CF_USAGE_STALE_H;
  const line = `Cloudflare (${u.hours || 24} h to ${new Date(at).toISOString().slice(5, 16).replace('T', ' ')} UTC): ${fmtInt(u.requests)} requests, ${fmtInt(CF_REQUESTS_CAP)} a day are free · cut off for too much computing time: ${fmtInt(cut)}${where ? ` (${where})` : ''}`
    + (stale ? ` · ${ageH} h old, the cf-usage workflow may be failing` : '');
  const issues = [];
  if (!stale && cut >= CF_CUT_OFF_MIN) issues.push({ id: 'cf-cut-off', title: `Cloudflare cut off ${fmtInt(cut)} requests in ${u.hours || 24} h for too much computing time (${where}): the visitor gets an error page` });
  if (!stale && u.requests >= CF_REQUESTS_CAP * CF_REQUESTS_WARN) issues.push({ id: 'cf-requests', title: `Cloudflare: ${fmtInt(u.requests)} requests in ${u.hours || 24} h, close to the free ${fmtInt(CF_REQUESTS_CAP)} a day` });
  return { line, issues };
}

function subscriberLines(sb) {
  if (!sb || sb.error) return [`SUBSCRIBERS: could not load (${(sb && sb.error) || 'unknown'})`];
  const s = subscriberSummary(sb);
  const L = [`SUBSCRIBERS: ${s.complete ? '' : 'at least '}${fmtInt(s.paying)} paying — ${s.parts.map(([l, v]) => `${l} ${v}`).join(' · ')}`];
  L.push(`  Free Pro you gave out (comps): ${fmtInt(s.comps)}`);
  for (const n of s.notes) L.push(`  ${n}`);
  return L;
}

/** Builds the daily report (JSON + the email it would send). Read-only. */
export async function buildDailyReport(env, { now = Date.now(), storeSnapshot = false } = {}) {
  const ev = await evaluateConditions(env, now);
  const row = await env.DB.prepare('SELECT directory FROM inv_meta WHERE id = 1').first();
  let dir = null;
  try { dir = row ? JSON.parse(row.directory) : null; } catch { dir = null; }
  const [health, pubMeta, sales] = await Promise.all([
    fetchPublicJson(env, 'yard_health.json'),
    fetchPublicJson(env, 'inventory_meta.json'),
    fetchPublicJson(env, 'sale_events.json'),
  ]);
  const yardHealth = health.data ? (yardFlags(health.data) || { error: 'unexpected shape' }) : { error: health.error };

  const tiers = (await env.DB.prepare(
    `SELECT tier, COUNT(*) AS n FROM devices
      WHERE apns_token IS NOT NULL OR fcm_token IS NOT NULL GROUP BY tier`
  ).all()).results || [];
  const watchers = await env.DB.prepare('SELECT COUNT(*) AS n FROM email_watchers WHERE enabled = 1').first();
  let recap;
  try { recap = await recapStats(env); } catch (e) { recap = { error: String((e && e.message) || e).slice(0, 200) }; }
  let freeAlert;
  try { freeAlert = await freeAlertStats(env); } catch (e) { freeAlert = { error: String((e && e.message) || e).slice(0, 200) }; }
  let usage;
  try { usage = await loadUsage(env, now); } catch (e) { usage = { error: String((e && e.message) || e).slice(0, 200) }; }
  let watchCheck;
  try { watchCheck = await loadWatchCheck(env, now); } catch (e) { watchCheck = { error: String((e && e.message) || e).slice(0, 200) }; }
  let subscribers;
  try { subscribers = await loadSubscribers(env, now); } catch (e) { subscribers = { error: String((e && e.message) || e).slice(0, 200) }; }
  let cfUsage;
  try { cfUsage = cfUsageReport(await env.ENTITLEMENTS.get(CF_USAGE_KEY, 'json'), now); }
  catch (e) { cfUsage = { line: `Cloudflare: could not load (${String((e && e.message) || e).slice(0, 120)})`, issues: [] }; }
  // Weekly scorecard. The paying-subscriber snapshot is stored only by the
  // real daily run (storeSnapshot), never by a dry run.
  let scorecard;
  try {
    const subs = subsFromLoaded(subscribers);
    const sc = await buildScorecard(env, { today: utcDay(now), subs, storingToday: storeSnapshot });
    scorecard = sc.card;
    if (storeSnapshot) await storeSubsSnapshot(env, utcDay(now), subs, sc.history);
  } catch (e) { scorecard = null; console.log('scorecard failed:', e && e.message); }

  const channels = {};
  for (const [c, s] of Object.entries(ev.stats.channels)) channels[c] = { ...s.last24h };
  // Yards missing from the scan count as an open issue: "All good" while
  // three yards had silently vanished (U-Pull-R, 2026-10) was the failure.
  const conds = ev.conditions.map((c) => ({ id: c.id, title: c.title }));
  // A yard that is gone for a known reason outside our control ("waiting on
  // the yard: ...") stays listed below but is not an open issue every day.
  const unexplained = yardHealth && yardHealth.missing
    ? yardHealth.missing.filter((y) => !String(y.reason || '').startsWith('waiting on the yard'))
    : [];
  if (unexplained.length) {
    const m = unexplained;
    conds.push({ id: 'yards-missing', title: `${m.length} yard${m.length === 1 ? '' : 's'} missing from the scan: ${m.slice(0, 4).map((y) => y.name).join(', ')}${m.length > 4 ? ` +${m.length - 4} more` : ''}` });
  }
  const unreadChains = chainsUnread(yardHealth);
  for (const c of unreadChains) {
    conds.push({ id: 'chain-unread:' + c.chain, title: `We could not read ${c.chain} for two or more scans: ${c.unread} of ${c.total} yards (${fmtInt(c.cars)} cars) are on their last copy, last read ${fmtShort(c.readAt)} UTC` });
  }
  // A yard already counted under its chain is not counted twice.
  const inChain = new Set(unreadChains.flatMap((c) => c.names));
  const notRead = carriedLong(yardHealth, 12).filter((y) => !inChain.has(y.name));
  if (notRead.length) {
    conds.push({ id: 'yards-not-read', title: `${notRead.length} yard${notRead.length === 1 ? '' : 's'} not read for 12+ hours (showing the last copy): ${notRead.slice(0, 4).map((y) => y.name).join(', ')}${notRead.length > 4 ? ` +${notRead.length - 4} more` : ''}` });
  }
  if (yardHealth && yardHealth.chainFrozen && yardHealth.chainFrozen.length) {
    for (const c of yardHealth.chainFrozen) {
      if (c.quiet) continue;   // weekend / overnight lull: listed in YARD HEALTH, not an issue
      conds.push({ id: 'chain-frozen:' + c.chain, title: `${c.chain}'s feed looks frozen: ${c.stuck} of ${c.total} yards unchanged since ${String(c.since || '').slice(0, 16)}` });
    }
  }
  conds.push(...renameConditions(yardHealth, now));
  // Sale words on a yard's site that the scan does not turn into sale days by
  // itself (scraper/sale_events.py `unparsed`): a person enters the dates.
  const saleNotes = sales.data && Array.isArray(sales.data.unparsed) ? sales.data.unparsed : [];
  if (saleNotes.length) {
    const s = saleNotes[0], g = s.readsLike;
    conds.push({ id: 'sale-notes', title: `${s.yard || s.chain}'s site mentions a sale that is not in the app yet: "${String(s.raw || '').replace(/\s+/g, ' ').slice(0, 160)}"${g ? ` (reads like ${g.pct}% off, ${g.start} to ${g.end})` : ''}${saleNotes.length > 1 ? ` +${saleNotes.length - 1} more` : ''}` });
  }
  conds.push(...cfUsage.issues);
  // Visits that opened to "Couldn't load inventory" yesterday (invLoadConditions).
  conds.push(...invLoadConditions(usage));
  if (watchCheck && !watchCheck.error && watchCheck.newlyOrphaned.length) {
    const o = watchCheck.newlyOrphaned;
    conds.push({ id: 'watch-orphans', title: `${o.length} watched name${o.length === 1 ? '' : 's'} stopped matching any car since yesterday: ${o.slice(0, 4).map((w) => `${w.make} ${w.model}`.trim()).join(', ')}${o.length > 4 ? ` +${o.length - 4} more` : ''}` });
  }
  // A Pro alert the per-scan call budget carried arrives a scan late: that is
  // an open issue, not a footnote (free-tier carry-over is listed under SENDS).
  const commitBudget = commitBudgetReport(ev.stats);
  if (commitBudget.pro) {
    conds.push({ id: 'commit-budget-pro', title: `${commitBudget.pro} Pro alert${commitBudget.pro === 1 ? ' was' : 's were'} carried to a later scan in the last 24 h (the per-scan call budget was full)` });
  }
  const n = conds.length;
  const report = {
    at: new Date(now).toISOString(),
    verdict: n ? `${n} issue${n === 1 ? '' : 's'}` : 'All good',
    openConditions: conds,
    scan: { lastCommitAt: ev.facts.lastCommitAt, ageHours: ev.facts.ageHours, scrapedAt: (dir && dir.scrapedAt) || null },
    inventory: {
      yards: dir ? (Array.isArray(dir.yards) ? dir.yards.length : (dir.counts && dir.counts.yards)) : null,
      vehicles: dir && dir.counts ? dir.counts.vehicles : null,
      publicVehicles: pubMeta.data && Number.isFinite(+pubMeta.data.vehicles) ? +pubMeta.data.vehicles : null,
      publicScrapedAt: (pubMeta.data && pubMeta.data.scrapedAt) || null,
    },
    yardHealth,
    channels,
    // Accepted free instant pushes, last 24 h (devices.js; also inside apns/fcm ok).
    freeInstant24h: (ev.stats.channels[FREE_INSTANT_METRIC] || { last24h: {} }).last24h.ok || 0,
    resend: {
      sentToday: ev.stats.emailsToday, dailyCap: resendDailyCap(env),
      // Optional mail held back at the cap in the last 24 h (ops.js countHeld).
      heldConfirm: (ev.stats.channels['email:confirm'] || { last24h: {} }).last24h.held || 0,
      heldRecap: (ev.stats.channels['email:digest'] || { last24h: {} }).last24h.held || 0,
      // Free alert emails the budget could not carry (free_email_alert.js).
      heldFreeAlert: (ev.stats.channels['email:free-alert'] || { last24h: {} }).last24h.held || 0,
    },
    commitBudget,
    cfUsage,
    recentErrors: ev.stats.recentErrors.slice(0, 5),
    watchdog: ev.facts.watchdog,
    canary: ev.facts.canary,
    audience: {
      proDevices: tiers.filter((t) => t.tier === 'pro').reduce((k, t) => k + t.n, 0),
      freeDevices: tiers.filter((t) => t.tier !== 'pro').reduce((k, t) => k + t.n, 0),
      emailWatchers: (watchers && watchers.n) || 0,
      recap,
      freeAlert,
    },
    usage,
    watchCheck,
    subscribers,
    scorecard,
  };
  const tail = report.inventory.yards != null
    ? ` · ${fmtInt(report.inventory.yards)} yards · ${fmtInt(report.inventory.vehicles)} cars` : '';
  report.email = { subject: `[YardScout daily] ${report.verdict}${tail}`, text: composeDaily(report), html: composeDailyHtml(report) };
  return report;
}

export async function runDailyReport(env, { now = Date.now(), dryRun = false } = {}) {
  const report = await buildDailyReport(env, { now, storeSnapshot: !dryRun });
  report.dryRun = dryRun;
  report.sent = dryRun ? false : await sendOpsEmail(env, report.email);
  return report;
}

/* ===== admin triggers (x-admin-secret; routed in index.js) ===== */

async function opsBody(req, env) {
  let body = {};
  try { body = await req.json(); } catch { body = {}; }
  // Simulated clock for tests only — in production the check always runs "now".
  const off = env.DEV_MODE === '1' && Number.isFinite(+body.nowOffsetHours) ? +body.nowOffsetHours : 0;
  return { dryRun: body.dryRun === true, now: Date.now() + off * H };
}

/** POST /v1/admin/ops/check/run {dryRun?} — the hourly alert check, now. */
export async function handleOpsCheckRun(req, env) {
  try {
    return json(await runOpsCheck(env, await opsBody(req, env)));
  } catch (e) {
    console.log('ops check failed:', e && (e.stack || e.message));
    return err(500, 'ops_check_failed', 'Ops check failed — see Worker logs.');
  }
}

/** POST /v1/admin/ops/canary {prefix} — name the owner's phone as the alert
 * canary (first 8+ chars of its device id; '' turns it off). Stored in KV;
 * a CANARY_DEVICE_PREFIX var, if set, wins. */
export async function handleOpsCanarySet(req, env) {
  let body = {};
  try { body = await req.json(); } catch { body = {}; }
  const prefix = String(body.prefix || '').trim().toLowerCase();
  if (prefix && !/^[0-9a-f-]{8,36}$/.test(prefix)) return err(400, 'bad_prefix', 'prefix must be 8+ hex characters of the device id.');
  if (prefix) {
    await env.ENTITLEMENTS.put(CANARY_KEY, prefix);
    await env.ENTITLEMENTS.put(CANARY_KEY + ':set-at', new Date().toISOString());
  } else {
    await env.ENTITLEMENTS.delete(CANARY_KEY);
  }
  return json({ ok: true, prefix: prefix || null, canary: await loadCanary(env, Date.now()) });
}

/** POST /v1/admin/ops/daily/run {dryRun?} — build (and send) the daily email. */
export async function handleOpsDailyRun(req, env) {
  try {
    return json(await runDailyReport(env, await opsBody(req, env)));
  } catch (e) {
    console.log('ops daily failed:', e && (e.stack || e.message));
    return err(500, 'ops_daily_failed', 'Daily report failed — see Worker logs.');
  }
}

/** GET /v1/admin/scorecard — the weekly scorecard as JSON (same numbers as
 * the top of the daily email). Read-only: stores no snapshot. */
export async function handleScorecard(req, env) {
  try {
    const now = Date.now();
    let subscribers;
    try { subscribers = await loadSubscribers(env, now); } catch (e) { subscribers = { error: String((e && e.message) || e).slice(0, 200) }; }
    const { card } = await buildScorecard(env, { today: utcDay(now), subs: subsFromLoaded(subscribers), storingToday: false });
    return json(card);
  } catch (e) {
    console.log('scorecard failed:', e && (e.stack || e.message));
    return err(500, 'scorecard_failed', 'Scorecard failed — see Worker logs.');
  }
}
