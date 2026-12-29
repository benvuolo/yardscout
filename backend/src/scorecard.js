/* Weekly scorecard (2026-11-12, growth): the five numbers the owner decides
 * marketing and pricing from, at the top of the daily ops email and as JSON
 * from GET /v1/admin/scorecard (x-admin-secret, routed in index.js).
 *
 * Always the last 7 FULL UTC days against the 7 days before them:
 *   1. new visitors a day (first-visit), by platform and by tagged link
 *   2. watches created
 *   3. Monday-email sign-ups (website): asked, gave an address, confirmed
 *   4. Pro sheet opens -> checkout starts (rate) -> Pro bought
 *   5. paying subscribers (App Store + Google Play + web) and the change
 *      from 7 days ago, from a daily snapshot this module stores
 * plus one line per tagged link: visits -> entered a zip -> watches -> emails ->
 * checkouts -> Pro.
 *
 * Honesty rules (the owner reads this on a phone and acts on it):
 *   - A platform whose fixed counting (attribution.js 'funnel-v2' marker)
 *     started after the first day of either window gets no change figure:
 *     "not comparable before <date>". A platform with no marker at all is
 *     not comparable either (the apps sent nothing 2026-11-02 until a fixed
 *     build ships).
 *   - 0 is a number; a platform with no counter row at all in a window is
 *     "no data", never 0.
 *   - A rate (or a % change) over a base under 20 is shown as raw counts.
 *   - Daily anonymous counters only: no ids, IPs or anything per person.
 *   - Subscriber change is only from stored snapshots: never back-filled,
 *     never estimated. Until a snapshot from 7 days ago exists it says
 *     "tracking starts <date>".
 *
 * How people narrowed the Cars list (2026-11-13): one short block directly
 * under the scorecard, last 7 full days only (no week-on-week): search box
 * picks, Filters Make -> Model (and make only), #cars= links, the Trim and
 * Engine filters. Counted by v3 clients only (docs/app.js EVENTS_V 3, at most once a
 * day per device per kind); a platform/day is "reporting" when its
 * 'funnel-v3' marker exists, so "no data" (no v3 client in use) is never
 * shown as 0, and "counting starts <date>" stands until 7 days are covered.
 *
 * How checkout taps ended (2026-11-13, counting rules v4): in item 4, one
 * line per reporting platform: "of 7 checkout taps: 0 bought · 5 cancelled
 * · 1 failed (store product not available) · 1 no result recorded", last 7
 * full days only. Taps are 'checkout-try' (counted only by clients that also
 * count the end), so "no result recorded" = taps minus recorded ends, never
 * hidden. A platform/day reports when its 'funnel-v4' marker exists; "no
 * data" and "counting starts <date>" follow the narrowing block's rules.
 *
 * Free trials that became paying (2026-12-22), in item 5, one line per
 * platform, counts only, since the trial began (Dec 1) or the last 60 days:
 *   website     our own entitlement records (webTrialOf)
 *   App Store   Apple's daily subscription events, read by
 *               tools/store_subscribers.py (KV ops:store-subs, "trials")
 *   Google Play its report has no trial column: trials started come from the
 *               app's own counter, and "how many started paying" is said to
 *               be unknown, never estimated.
 *
 * Why renewal was switched off (2026-12-29), in item 5, one line once somebody
 * was asked: the answers people tapped in the apps, all of them added up
 * (renewWhyText).
 *
 * computeScorecard is pure (fixture-tested in test/scorecard_unit.mjs);
 * loadScorecardInputs does the reads; the renderers take its output. */

import { FUNNEL_V2_MARK, FUNNEL_V3_MARK, FUNNEL_V4_MARK } from './attribution.js';

export const SUBS_HISTORY_KEY = 'ops:subs-daily';
const SUBS_HISTORY_KEEP_DAYS = 60;
export const SMALL_BASE = 20;
const TOP_SOURCES = 5;
const TOP_SOURCE_ROWS = 8;

export const SC_PLATFORMS = [['web', 'Web'], ['ios', 'iPhone app'], ['android', 'Android app']];
// 'zip-entered' feeds only the per-link line ("entered a zip", 2026-11-16).
const EVENTS = ['first-visit', 'zip-entered', 'watch-created', 'email-asked', 'email-submitted', 'email-confirmed',
  'paywall', 'checkout-start', 'pro-converted'];
/* Two one-line read-outs (2026-11-18), this week's counts only:
 *   the alert card in the Cars feed (2026-11-16; every platform): shown,
 *     its button used, dismissed;
 *   the free emailed alert (2026-11-17; website): offered, an address
 *     given, confirmed (counted by the API), first email sent (the API).
 * No counting-rules marker exists for either, so "counting started <day>"
 * is the first day either window holds one of its counters. */
export const ALERT_CARD_EVENTS = ['alert-card-shown', 'alert-card', 'alert-card-x'];
export const FREE_ALERT_EVENTS = ['free-alert-shown', 'free-alert-asked', 'free-alert-confirmed', 'free-alert-first-email'];
/* The alert at the moment of intent (docs/app.js, growth 2026-12-13; on the
 * website from Dec 14, in the apps from the release after 1.13.7). It
 * replaced the alert card: a visit that named a car with none near was
 * offered a watch for it ('-shown') and tapped it ('-used'), each once a
 * visit per place. One line under item 2: the places summed, then each. */
export const INTENT_PLACES = ['search-none', 'link-none', 'strip-empty', 'parts-none'];
export const INTENT_SHOWN = INTENT_PLACES.map((p) => `intent-ask/${p}-shown`);
export const INTENT_USED = INTENT_PLACES.map((p) => `intent-ask/${p}-used`);
const INTENT_PLACE_NAMES = { 'search-none': 'search box', 'link-none': 'link', 'strip-empty': 'empty list', 'parts-none': 'part search' };
/* People active (2026-12-17, docs/app.js PEOPLE ACTIVE TODAY): one 'active'
 * per device per local day it is opened. One line under item 1: this week's
 * average a day over the days counted, by platform. */
export const ACTIVE_EVENT = 'active';
EVENTS.push(...ALERT_CARD_EVENTS, ...FREE_ALERT_EVENTS, ...INTENT_SHOWN, ...INTENT_USED, ACTIVE_EVENT);
// The Monday email ask and the free emailed alert exist on the website only.
const WEB_ONLY = new Set(['email-asked', 'email-submitted', 'email-confirmed', ...FREE_ALERT_EVENTS]);
// How the Cars list was narrowed (docs/app.js NARROW_KINDS), one counter each.
// 'narrow/chip' (2026-11-16, counting rules v5): a make or model chip above
// the Cars grid. The chips did not exist before v5, so an older client's 0
// is a real 0 and the block needs no separate "counting starts" for them.
// 'narrow/search-engine' and 'narrow/engine' (2026-12-22): the engine picked in
// the search box ("tacoma 2.7") or in Filters; new too, so 0 before it is real.
export const NARROW_EVENTS = ['narrow/search', 'narrow/search-trim', 'narrow/search-engine', 'narrow/filters-model', 'narrow/filters-make', 'narrow/trim', 'narrow/engine',
  'narrow/link', 'narrow/chip'];
// How a checkout attempt ended (docs/app.js checkoutEnd), v4 clients only.
export const CHECKOUT_TRY = 'checkout-try';
export const CHECKOUT_END_PREFIX = 'checkout-end/';
export const PRODUCT_FAIL_PREFIX = 'iap-product-failed/';
// 'trial' (billing/free-trial-1130): the tap started a free trial; nothing
// was paid, so it is not 'bought'.
// 'owned' (Android checkout fix, 2026-12-06): Play said the Google account
// already has Pro and the purchase was found; Pro was turned on, nothing sold.
export const CHECKOUT_OUTCOMES = ['bought', 'trial', 'owned', 'cancelled', 'pending', 'incomplete', 'unconfirmed', 'failed'];
const OUTCOME_LABELS = { bought: 'bought', trial: 'started a free trial', owned: 'already had Pro (turned back on)', cancelled: 'cancelled',
  pending: 'waiting for approval', incomplete: 'did not complete', unconfirmed: 'back from payment, not confirmed', failed: 'failed' };
// Google Play's response number behind an Android failure (docs/app.js
// billingCodeTag): 'iap-billing-code/<purchase|product>-<n>', 'm' = minus.
export const PLAY_CODE_PREFIX = 'iap-billing-code/';
const PLAY_CODE_LABELS = { m3: 'timed out', m2: 'feature not supported', m1: 'service disconnected', 2: 'service unavailable', 3: 'billing unavailable',
  4: 'item unavailable', 5: 'developer error', 6: 'error', 7: 'already owned', 8: 'not owned', 12: 'network' };
// docs/app.js CHECKOUT_FAIL_CLASSES, in plain words.
export const FAIL_CLASS_LABELS = {
  'product-unavailable': 'store product not available', network: 'network', 'store-unavailable': 'store billing not available on the device',
  unverified: 'purchase could not be verified', store: 'store error', 'not-configured': 'web checkout not set up',
  server: 'checkout server error', unknown: 'unknown error',
};
export const failLabel = (c) => FAIL_CLASS_LABELS[c] || c;

const DAY_MS = 86400000;
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10);
export const scDay = (day) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const fmt = (n) => Number(n).toLocaleString('en-US');

/** The two windows for a run on `today` (UTC day): inclusive day bounds. */
export function scorecardWindows(today) {
  return {
    today,
    current: { from: addDays(today, -7), to: addDays(today, -1) },
    prior: { from: addDays(today, -14), to: addDays(today, -8) },
  };
}

/** "8% (3 of 40)" or, under SMALL_BASE, "3 of 9". null if either is missing. */
export function rateText(num, den) {
  if (num == null || den == null) return null;
  if (den < SMALL_BASE) return `${fmt(num)} of ${fmt(den)}`;
  return `${Math.round((num / den) * 100)}% (${fmt(num)} of ${fmt(den)})`;
}

/** Change between two weekly counts, as plain words. */
export function changeText(cur, prior) {
  if (cur == null || prior == null) return { kind: 'no-data', text: 'no data for one of the weeks' };
  const delta = cur - prior;
  if (prior < SMALL_BASE) {
    return { kind: 'counts', delta, text: `${fmt(cur)} vs ${fmt(prior)} the week before` };
  }
  const pct = Math.round((delta / prior) * 100);
  return { kind: 'pct', delta, pct, text: `${pct > 0 ? '+' : ''}${pct}% on the week before (${fmt(prior)})` };
}

/** Is a platform's counting the same across both windows? */
function comparability(p, v2, w) {
  const since = v2[p];
  if (!since) return { ok: false, since: null };
  return since <= w.prior.from ? { ok: true, since } : { ok: false, since };
}
function notComparableText(name, c) {
  return c.since ? `not comparable before ${scDay(c.since)}`
    : `not comparable yet (${name} update pending)`;
}

/**
 * rows:     [{day, event, source, campaign, medium, platform, n}] for days in both windows
 * presence: [{day, platform}] every (day, platform) with ANY counter row (any event)
 * v2:       {platform: first day of the fixed counting}
 * subs:     null | {error} | {apple, google, web, complete, asOf}  (today's live counts)
 * history:  {days: {day: {apple, google, web, total, complete}}} stored snapshots (before today's)
 */
export function computeScorecard({ today, rows = [], presence = [], v2 = {}, v3 = {}, v3Presence = [], v4 = {}, v4Presence = [], androidTrial = null, renewWhy = [], subs = null, history = null, eventsError = null, storingToday = true }) {
  const w = scorecardWindows(today);
  const inWin = (day, win) => day >= win.from && day <= win.to;
  const winOf = (day) => (inWin(day, w.current) ? 'current' : inWin(day, w.prior) ? 'prior' : null);
  const has = { current: new Set(), prior: new Set() };
  for (const r of presence) { const k = winOf(r.day); if (k) has[k].add(r.platform); }

  // totals[event][platform][window]
  const totals = {};
  const srcCur = new Map();   // "source\0campaign" -> {source, campaign, events:{}, mediums: Map}
  for (const r of rows) {
    const k = winOf(r.day);
    if (!k || !EVENTS.includes(r.event)) continue;
    const n = Number(r.n) || 0;
    const e = totals[r.event] || (totals[r.event] = {});
    const p = e[r.platform] || (e[r.platform] = { current: 0, prior: 0 });
    p[k] += n;
    if (k === 'current') {
      const key = `${r.source || ''}\u0000${r.campaign || ''}`;
      const s = srcCur.get(key) || { source: r.source || '', campaign: r.campaign || '', events: {}, mediums: new Map() };
      s.events[r.event] = (s.events[r.event] || 0) + n;
      if (r.event === 'first-visit') s.mediums.set(r.medium || '', (s.mediums.get(r.medium || '') || 0) + n);
      srcCur.set(key, s);
    }
  }

  const comp = {};
  for (const [p] of SC_PLATFORMS) comp[p] = comparability(p, v2, w);

  /** One counter for one platform: null = no data in that window. */
  const platMetric = (event, p, name) => {
    if (WEB_ONLY.has(event) && p !== 'web') return null;
    const t = (totals[event] && totals[event][p]) || { current: 0, prior: 0 };
    const current = eventsError ? null : has.current.has(p) ? t.current : null;
    const prior = eventsError ? null : has.prior.has(p) ? t.prior : null;
    let change;
    if (current == null && prior == null) change = { kind: 'no-data', text: 'no data' };
    else if (!comp[p].ok) change = { kind: 'not-comparable', since: comp[p].since, text: notComparableText(name, comp[p]) };
    else change = changeText(current, prior);
    return { current, prior, change };
  };
  /** A counter over every platform it exists on. */
  const metric = (event) => {
    const byPlatform = {};
    for (const [p, name] of SC_PLATFORMS) { const m = platMetric(event, p, name); if (m) byPlatform[p] = m; }
    const ps = Object.entries(byPlatform);
    const withCur = ps.filter(([, m]) => m.current != null);
    const withPrior = ps.filter(([, m]) => m.prior != null);
    const current = withCur.length ? withCur.reduce((a, [, m]) => a + m.current, 0) : null;
    const prior = withPrior.length ? withPrior.reduce((a, [, m]) => a + m.prior, 0) : null;
    // A total is comparable only if every platform with data in either week is.
    const involved = ps.filter(([, m]) => m.current != null || m.prior != null);
    const blocking = involved.filter(([, m]) => m.change.kind === 'not-comparable');
    let change;
    if (current == null && prior == null) change = { kind: 'no-data', text: 'no data' };
    else if (blocking.length) {
      const dated = blocking.filter(([, m]) => m.change.since).map(([, m]) => m.change.since).sort();
      const undated = blocking.filter(([, m]) => !m.change.since).map(([p]) => SC_PLATFORMS.find(([q]) => q === p)[1]);
      change = { kind: 'not-comparable', since: dated.length ? dated[dated.length - 1] : null,
        text: dated.length ? `not comparable before ${scDay(dated[dated.length - 1])}`
          : `not comparable yet (${undated.join(' and ')} update pending)` };
    } else if (involved.some(([, m]) => m.current == null || m.prior == null)) {
      change = { kind: 'no-data', text: 'no data for one of the weeks' };
    } else change = changeText(current, prior);
    return { current, prior, change, byPlatform };
  };

  const visitors = metric('first-visit');
  const perDay = (n) => (n == null ? null : Math.round((n / 7) * 10) / 10);
  visitors.perDay = perDay(visitors.current);
  visitors.priorPerDay = perDay(visitors.prior);
  for (const m of Object.values(visitors.byPlatform)) { m.perDay = perDay(m.current); m.priorPerDay = perDay(m.prior); }

  // By link (this week's first visits): tagged source / campaign, then "no tag".
  const label = (s) => (s.source ? (s.campaign ? `${s.source} / ${s.campaign}` : s.source) : 'no tag');
  const allSrc = [...srcCur.values()];
  const visitSrc = allSrc.filter((s) => (s.events['first-visit'] || 0) > 0)
    .sort((a, b) => b.events['first-visit'] - a.events['first-visit'] || label(a).localeCompare(label(b)));
  const tagged = visitSrc.filter((s) => s.source);
  const noTag = visitors.current == null ? null : ((visitSrc.find((s) => !s.source) || { events: {} }).events['first-visit'] || 0);
  const bySource = tagged.slice(0, TOP_SOURCES).map((s) => ({ source: s.source, campaign: s.campaign, label: label(s), visits: s.events['first-visit'] }));
  const otherTagged = tagged.slice(TOP_SOURCES).reduce((a, s) => a + s.events['first-visit'], 0);

  // One row per tagged link with anything this week.
  const sourceRows = allSrc.filter((s) => s.source)
    .map((s) => ({
      source: s.source, campaign: s.campaign, label: label(s),
      visits: s.events['first-visit'] || 0, zips: s.events['zip-entered'] || 0, watches: s.events['watch-created'] || 0,
      emails: s.events['email-submitted'] || 0, confirmed: s.events['email-confirmed'] || 0, checkouts: s.events['checkout-start'] || 0, pro: s.events['pro-converted'] || 0,
      visitsByMedium: [...s.mediums].filter(([, n]) => n > 0).map(([medium, n]) => ({ medium, n }))
        .sort((a, b) => b.n - a.n || a.medium.localeCompare(b.medium)),
    }))
    .sort((a, b) => b.visits - a.visits || b.watches - a.watches || a.label.localeCompare(b.label))
    .slice(0, TOP_SOURCE_ROWS);

  const watches = metric('watch-created');
  const emails = { asked: metric('email-asked'), submitted: metric('email-submitted'), confirmed: metric('email-confirmed') };
  const opens = metric('paywall'), checkouts = metric('checkout-start'), pro = metric('pro-converted');
  const proSheet = { opens, checkouts, pro, rate: { num: checkouts.current, den: opens.current, text: rateText(checkouts.current, opens.current) },
    outcomes: computeCheckoutOutcomes({ today, rows, v4, v4Presence, eventsError }) };

  const subscribers = { ...subscriberChange(today, subs, history, { storingToday }),
    renewOff: subs && !subs.error ? renewOffText(subs.renewOff, subs.google, subs.renewOffEnds) : '',
    renewWhy: eventsError ? '' : renewWhyText(renewWhy),
    trials: { ...((subs && subs.trials) || { web: null, apple: null }), android: eventsError ? null : androidTrial } };

  // Which platforms' weeks include days before the fixed counting (for one plain note).
  const counting = SC_PLATFORMS.map(([p, name]) => ({ platform: p, name, since: comp[p].since, comparable: comp[p].ok }));

  const narrowing = computeNarrowing({ today, rows, v3, v3Presence, eventsError });

  // First day in either window holding one of these counters (null = none yet).
  const firstDay = (events) => rows.filter((r) => winOf(r.day) && events.includes(r.event) && Number(r.n) > 0)
    .map((r) => r.day).sort()[0] || null;
  const alertCard = { shown: metric('alert-card-shown'), used: metric('alert-card'), dismissed: metric('alert-card-x'), since: firstDay(ALERT_CARD_EVENTS) };
  const freeAlert = { shown: metric('free-alert-shown'), asked: metric('free-alert-asked'), confirmed: metric('free-alert-confirmed'),
    firstEmail: metric('free-alert-first-email'), since: firstDay(FREE_ALERT_EVENTS) };
  // The places summed (null = no platform reported this week), and each place.
  const iShown = INTENT_SHOWN.map(metric), iUsed = INTENT_USED.map(metric);
  const sumCur = (ms) => (ms.every((m) => m.current == null) ? null : ms.reduce((a, m) => a + (m.current || 0), 0));
  const intentAsk = { shown: sumCur(iShown), used: sumCur(iUsed), since: firstDay([...INTENT_SHOWN, ...INTENT_USED]),
    byPlace: INTENT_PLACES.map((place, i) => ({ place, shown: iShown[i].current, used: iUsed[i].current })) };
  // People active: averaged over the days of this week it was counted on.
  const act = metric(ACTIVE_EVENT), actSince = firstDay([ACTIVE_EVENT]);
  const actDays = !actSince || actSince > w.current.to ? 0
    : actSince <= w.current.from ? 7 : Math.round((Date.parse(w.current.to) - Date.parse(actSince)) / DAY_MS) + 1;
  const actAvg = (n) => (n == null || !actDays ? null : Math.round((n / actDays) * 10) / 10);
  const active = { current: act.current, since: actSince, days: actDays, perDay: actAvg(act.current),
    byPlatform: Object.fromEntries(SC_PLATFORMS.map(([p]) => [p, actAvg(act.byPlatform[p] && act.byPlatform[p].current)])) };

  return {
    window: w, eventsError, counting,
    visitors: { ...visitors, bySource, otherTagged, noTag },
    watches, emails, proSheet, subscribers, sourceRows, narrowing, alertCard, freeAlert, intentAsk, active,
  };
}

/* How people narrowed the Cars list, last 7 full days.
 *   rows:       events_daily rows (any events; narrow/* are used)
 *   v3:         {platform: first day of a v3 client (all time)}
 *   v3Presence: [{day, platform}] days with a 'funnel-v3' marker
 * A route is null (no data) when no platform reported on v3 in the window;
 * otherwise the sum over the reporting platforms (0 is a real 0). */
export function computeNarrowing({ today, rows = [], v3 = {}, v3Presence = [], eventsError = null }) {
  const win = scorecardWindows(today).current;
  const inWin = (d) => d >= win.from && d <= win.to;
  const reporting = new Set(v3Presence.filter((r) => inWin(r.day)).map((r) => r.platform));
  const starts = Object.values(v3).filter(Boolean).sort();
  const since = starts[0] || null;
  const daysCounted = since && since <= win.to
    ? Math.round((Date.parse(win.to) - Date.parse(since > win.from ? since : win.from)) / DAY_MS) + 1 : 0;
  const by = {};
  for (const [p] of SC_PLATFORMS) by[p] = Object.fromEntries(NARROW_EVENTS.map((e) => [e, 0]));
  for (const r of rows) {
    if (!inWin(r.day) || !NARROW_EVENTS.includes(r.event) || !by[r.platform] || !reporting.has(r.platform)) continue;
    by[r.platform][r.event] += Number(r.n) || 0;
  }
  const routes = (c) => ({
    search: c['narrow/search'] + c['narrow/search-trim'] + c['narrow/search-engine'], searchTrim: c['narrow/search-trim'], searchEngine: c['narrow/search-engine'],
    filters: c['narrow/filters-model'] + c['narrow/filters-make'], filtersModel: c['narrow/filters-model'], filtersMake: c['narrow/filters-make'],
    link: c['narrow/link'], trim: c['narrow/trim'], engine: c['narrow/engine'], chip: c['narrow/chip'],
  });
  const platforms = {};
  for (const [p] of SC_PLATFORMS) platforms[p] = reporting.has(p) ? routes(by[p]) : null;
  let total = null;
  if (!eventsError && reporting.size) {
    total = routes(Object.fromEntries(NARROW_EVENTS.map((e) => [e, SC_PLATFORMS.reduce((a, [p]) => a + (reporting.has(p) ? by[p][e] : 0), 0)])));
  }
  return {
    window: win, since, daysCounted: eventsError ? 0 : daysCounted, full: !eventsError && !!since && since <= win.from,
    total, platforms: eventsError ? {} : platforms, eventsError,
    // The apps count this only from the first store release after 2026-11-13.
    appsReporting: SC_PLATFORMS.filter(([p]) => p !== 'web' && v3[p]).map(([p]) => p),
  };
}

/* How checkout taps ended, last 7 full days.
 *   rows:       events_daily rows ('checkout-try', 'checkout-end/*', 'iap-product-failed/*',
 *               'iap-billing-code/*' are used)
 *   v4:         {platform: first day of a v4 client (all time)}
 *   v4Presence: [{day, platform}] days with a 'funnel-v4' marker
 * A platform is null (no data) unless it reported on v4 in the window; a
 * reporting platform's counts are real (0 is 0). noResult = taps minus
 * recorded ends, floored at 0; `extraEnds` says when ends exceed taps (an
 * attempt whose end landed in the window but whose tap did not). */
export function computeCheckoutOutcomes({ today, rows = [], v4 = {}, v4Presence = [], eventsError = null }) {
  const win = scorecardWindows(today).current;
  const inWin = (d) => d >= win.from && d <= win.to;
  const reporting = new Set(v4Presence.filter((r) => inWin(r.day)).map((r) => r.platform));
  const starts = Object.values(v4).filter(Boolean).sort();
  const since = starts[0] || null;
  const daysCounted = since && since <= win.to
    ? Math.round((Date.parse(win.to) - Date.parse(since > win.from ? since : win.from)) / DAY_MS) + 1 : 0;
  const empty = () => ({ taps: 0, ...Object.fromEntries(CHECKOUT_OUTCOMES.map((o) => [o, 0])), failedBy: {}, productFailed: 0, productFailedBy: {}, playCodes: {} });
  const by = {};
  for (const [p] of SC_PLATFORMS) by[p] = empty();
  for (const r of rows) {
    if (!inWin(r.day) || !by[r.platform] || !reporting.has(r.platform)) continue;
    const c = by[r.platform], n = Number(r.n) || 0, e = String(r.event);
    if (e === CHECKOUT_TRY) c.taps += n;
    else if (e.startsWith(CHECKOUT_END_PREFIX)) {
      const o = e.slice(CHECKOUT_END_PREFIX.length);
      if (o.startsWith('failed-')) { c.failed += n; const k = o.slice(7) || 'unknown'; c.failedBy[k] = (c.failedBy[k] || 0) + n; }
      else if (CHECKOUT_OUTCOMES.includes(o)) c[o] += n;
    } else if (e.startsWith(PRODUCT_FAIL_PREFIX)) {
      c.productFailed += n; const k = e.slice(PRODUCT_FAIL_PREFIX.length) || 'unknown'; c.productFailedBy[k] = (c.productFailedBy[k] || 0) + n;
    } else if (e.startsWith(PLAY_CODE_PREFIX)) {
      const k = e.slice(PLAY_CODE_PREFIX.length);
      if (/^(purchase|product)-m?\d{1,2}$/.test(k)) c.playCodes[k] = (c.playCodes[k] || 0) + n;
    }
  }
  const finish = (c) => {
    const ended = CHECKOUT_OUTCOMES.reduce((a, o) => a + c[o], 0);
    return { ...c, ended, noResult: Math.max(0, c.taps - ended), extraEnds: Math.max(0, ended - c.taps) };
  };
  const platforms = {};
  for (const [p] of SC_PLATFORMS) platforms[p] = reporting.has(p) ? finish(by[p]) : null;
  let total = null;
  if (!eventsError && reporting.size) {
    const t = empty();
    for (const [p] of SC_PLATFORMS) {
      if (!reporting.has(p)) continue;
      const c = by[p];
      t.taps += c.taps; t.productFailed += c.productFailed;
      for (const o of CHECKOUT_OUTCOMES) t[o] += c[o];
      for (const [k, n] of Object.entries(c.failedBy)) t.failedBy[k] = (t.failedBy[k] || 0) + n;
      for (const [k, n] of Object.entries(c.productFailedBy)) t.productFailedBy[k] = (t.productFailedBy[k] || 0) + n;
      for (const [k, n] of Object.entries(c.playCodes)) t.playCodes[k] = (t.playCodes[k] || 0) + n;
    }
    total = finish(t);
  }
  return {
    window: win, since, daysCounted: eventsError ? 0 : daysCounted, full: !eventsError && !!since && since <= win.from,
    total, platforms: eventsError ? {} : platforms, eventsError,
    // The apps count this only from the first store release after 2026-11-13.
    appsReporting: SC_PLATFORMS.filter(([p]) => p !== 'web' && v4[p]).map(([p]) => p),
  };
}

/** "of 7 checkout taps: 0 bought · 5 cancelled · 1 failed (store product
 * not available) · 1 no result recorded". Bought and "no result recorded"
 * are always shown; other outcomes when not 0. */
export function outcomeText(c) {
  if (!c) return 'no data';
  if (!c.taps && !c.ended) return 'no checkout taps';
  const bits = [`${fmt(c.bought)} bought`];
  for (const o of CHECKOUT_OUTCOMES) {
    if (o === 'bought' || !c[o]) continue;
    if (o === 'failed') {
      const cls = Object.entries(c.failedBy).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const why = cls.length === 1 ? failLabel(cls[0][0]) : cls.map(([k, n]) => `${failLabel(k)} ${fmt(n)}`).join(', ');
      bits.push(`${fmt(c.failed)} failed (${why})`);
    } else bits.push(`${fmt(c[o])} ${OUTCOME_LABELS[o]}`);
  }
  bits.push(`${fmt(c.noResult)} no result recorded`);
  let s = `of ${fmt(c.taps)} checkout tap${c.taps === 1 ? '' : 's'}: ${bits.join(' · ')}`;
  if (c.extraEnds) s += ` (${fmt(c.extraEnds)} more ended than were tapped this week: taps from before the week)`;
  return s;
}

/** "the store product did not load on 2 Pro sheet opens (network 1, store error 1)". */
export function productFailText(c) {
  if (!c) return 'no data';
  if (!c.productFailed) return 'the store product loaded every time the Pro sheet opened';
  const cls = Object.entries(c.productFailedBy).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return `the store product did not load on ${fmt(c.productFailed)} Pro sheet open${c.productFailed === 1 ? '' : 's'}`
    + ` (${cls.map(([k, n]) => `${failLabel(k)} ${fmt(n)}`).join(', ')})`;
}

/** "Google Play's codes behind the failures: checkout network (12) 2 ·
 * price network (12) 3, service unavailable (2) 1", or null when none. */
export function playCodeText(c) {
  if (!c || !c.playCodes) return null;
  const part = (where) => Object.entries(c.playCodes).filter(([k]) => k.startsWith(where + '-'))
    .map(([k, n]) => [k.slice(where.length + 1), n]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([code, n]) => `${PLAY_CODE_LABELS[code] || 'code'} (${code.replace(/^m/, '-')}) ${fmt(n)}`).join(', ');
  const bits = [];
  const buy = part('purchase'), price = part('product');
  if (buy) bits.push(`checkout ${buy}`);
  if (price) bits.push(`price ${price}`);
  return bits.length ? `Google Play's codes behind the failures: ${bits.join(' · ')}` : null;
}

/** The lines item 4 gains: how the taps ended, per platform when more than one reports. */
export function outcomeLines(oc) {
  if (!oc || oc.eventsError) return [];
  const start = oc.since ? scDay(oc.since) : null;
  if (!oc.total) {
    return [`how checkout taps ended: no data (${start ? `counting starts ${start}` : 'counting starts with the first visit to the updated website'})`];
  }
  const L = [];
  const reporting = SC_PLATFORMS.filter(([p]) => oc.platforms[p]);
  if (reporting.length === 1) {
    const [p, name] = reporting[0];
    L.push(`how checkout taps ended (${p === 'web' ? 'website' : name}): ${outcomeText(oc.platforms[p])}`);
  } else {
    L.push('how checkout taps ended:');
    for (const [p, name] of SC_PLATFORMS) L.push(`${name}: ${oc.platforms[p] ? outcomeText(oc.platforms[p]) : 'no data'}`);
  }
  for (const [p, name] of SC_PLATFORMS) if (p !== 'web' && oc.platforms[p]) L.push(`${name}: ${productFailText(oc.platforms[p])}`);
  for (const [p, name] of SC_PLATFORMS) {
    const pc = p !== 'web' && oc.platforms[p] ? playCodeText(oc.platforms[p]) : null;
    if (pc) L.push(`${name}: ${pc}`);
  }
  if (!oc.full) L.push(`checkout outcomes: counting starts ${start}: ${oc.daysCounted} of 7 days so far`);
  if (!oc.appsReporting.length) L.push('checkout outcomes: website only until the next app update');
  else {
    const missing = SC_PLATFORMS.filter(([p]) => p !== 'web' && !oc.appsReporting.includes(p)).map(([, name]) => name);
    if (missing.length) L.push(`checkout outcomes: ${missing.join(' and ')} not counted until ${missing.length > 1 ? 'their' : 'its'} next update`);
  }
  return L;
}

/** Today's paying total from the live counts + the change from the snapshot
 * stored 7 days ago (exactly that day; no nearest-day guessing). */
export function subscriberChange(today, subs, history, { storingToday = true } = {}) {
  if (!subs || subs.error) return { now: null, error: (subs && subs.error) || 'not loaded', change: { kind: 'no-data', text: 'no data' } };
  const now = snapshotOf(subs);
  const days = (history && history.days) || {};
  const stored = Object.keys(days).filter((d) => d < today).sort();
  const weekAgo = addDays(today, -7);
  const first = stored[0] || today;
  let change;
  if (!stored.length && !storingToday) change = { kind: 'tracking', since: null, text: 'change: tracking starts with the next daily email' };
  else if (!stored.length || first > weekAgo) change = { kind: 'tracking', since: first, text: `change: tracking starts ${scDay(first)}` };
  else if (!days[weekAgo]) change = { kind: 'no-data', text: `change: no count stored for ${scDay(weekAgo)}` };
  else if (!days[weekAgo].complete || !now.complete) change = { kind: 'no-data', text: 'change: a store count is missing on one of the days' };
  else if (!!days[weekAgo].gx !== !!now.gx) {
    const since = [...stored.filter((d) => !!days[d].gx === !!now.gx && d > weekAgo), today][0];
    change = { kind: 'no-data', text: now.gx
      ? `change: from ${scDay(addDays(since, 7))} (Google Play is counted exactly since ${scDay(since)}; before, everyone who had switched off renewal was left out)`
      : 'change: Google Play\'s exact count is missing today' };
  } else {
    const d = now.total - days[weekAgo].total;
    change = { kind: 'delta', delta: d, was: days[weekAgo].total,
      text: `${d > 0 ? '+' : ''}${fmt(d)} since ${scDay(weekAgo)} (was ${fmt(days[weekAgo].total)})` };
  }
  return { now, weekAgoDay: weekAgo, change };
}

/** The numbers worth keeping from loadSubscribers' output (counts only). */
export function snapshotOf(subs) {
  const num = (v) => (Number.isFinite(v) ? v : null);
  const apple = num(subs.apple), google = num(subs.google), web = num(subs.web);
  const complete = apple != null && google != null && web != null;
  // gx: Google Play counted order by order (tools/play_sub_endings.py, since
  // 2026-12-28). Before, its report left out everyone who had switched off the
  // renewal, so a day with it and a day without it cannot be compared.
  return { apple, google, web, total: (apple || 0) + (google || 0) + (web || 0), complete, ...(subs.googleExact ? { gx: 1 } : {}) };
}

/** loadSubscribers (ops_monitor.js) record -> {apple, google, web}. */
export function subsFromLoaded(sb) {
  if (!sb || sb.error) return { error: (sb && sb.error) || 'not loaded' };
  const st = (k) => (sb.stores && sb.stores[k] && Number.isFinite(sb.stores[k].active) ? sb.stores[k].active : null);
  const trials = { web: sb.webTrials || null, apple: (sb.stores && sb.stores.trials && sb.stores.trials.apple) || null };
  const g = (sb.stores && sb.stores.google) || {};
  return { apple: st('apple'), google: st('google'), web: Number.isFinite(sb.stripe) ? sb.stripe : null,
    ...(g.exact ? { googleExact: true, renewOff: Number(g.renewOff) || 0, renewOffEnds: g.renewOffEnds || [] } : {}),
    ...(trials.web || trials.apple ? { trials } : {}) };
}

/** "3 of the 7 on Google Play have switched off renewal (last day: Jan 9, Jan 14,
 * Jan 23)", or '' when nobody has. ends: ["2027-01-09", ...]. */
export function renewOffText(n, of, ends = []) {
  if (!n) return '';
  const days = ends.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).map((d) => scDay(d));
  return `${fmt(n)} of the ${fmt(of)} on Google Play ${n === 1 ? 'has' : 'have'} switched off renewal${days.length ? ` (last day: ${days.join(', ')})` : ''}`;
}

/* Why people switched Pro's renewal off (2026-12-29, the apps from the version
 * after 1.13.9): the app asks once, one tap (docs/app.js WHY PRO WON'T RENEW),
 * counted without a name as renew-off/<shown|answer|closed>, '-trial' while
 * the free trial runs. Few answers ever come, so the line adds up everything
 * since the question exists instead of one week. */
export const RENEW_ASK_FROM = '2026-12-29';
export const RENEW_ANSWERS = [['found-part', 'found their part'], ['nothing-near', 'nothing near them'],
  ['too-expensive', 'too expensive'], ['other', 'something else']];

/** "why renewal was switched off (asked 4 times in the apps since Jan 3): found
 * their part 2 (1 in the free trial) · too expensive 1 · no answer 1", or ''
 * when nobody was asked yet. rows: [{event, n, since}], one per counter. */
export function renewWhyText(rows) {
  const all = {}, inTrial = {};
  let since = '';
  for (const r of rows || []) {
    const m = /^renew-off\/([a-z-]+?)(-trial)?$/.exec(String(r.event)), n = Number(r.n) || 0;
    if (!m || !n || (m[1] !== 'shown' && !RENEW_ANSWERS.some(([k]) => k === m[1]))) continue;
    all[m[1]] = (all[m[1]] || 0) + n;
    if (m[2]) inTrial[m[1]] = (inTrial[m[1]] || 0) + n;
    if (r.since && (!since || r.since < since)) since = r.since;
  }
  const said = RENEW_ANSWERS.filter(([k]) => all[k]).sort((a, b) => all[b[0]] - all[a[0]]);
  const answered = said.reduce((n, [k]) => n + all[k], 0), asked = Math.max(all.shown || 0, answered);
  if (!asked) return '';
  const bits = said.map(([k, words]) => `${words} ${fmt(all[k])}`
    + (!inTrial[k] ? '' : inTrial[k] === all[k] ? ' (in the free trial)' : ` (${fmt(inTrial[k])} in the free trial)`));
  if (asked > answered) bits.push(`no answer ${fmt(asked - answered)}`);
  return `why renewal was switched off (asked ${asked === 1 ? 'once' : asked === 2 ? 'twice' : `${fmt(asked)} times`} in the apps${since ? ` since ${scDay(since)}` : ''}): ${bits.join(' · ')}`;
}

/** One web entitlement record: null (never a web trial), 'running' (in the
 * trial, or charged less than a day ago: the first charge can still fail),
 * 'paid' (a paid month followed the trial) or 'ended' (it did not). Records
 * from before trialPaidAt existed say it in their history note. */
export function webTrialOf(ent, now) {
  if (!ent || !(ent.trialUsedAt || (ent.trial && ent.source === 'stripe'))) return null;
  if (ent.trial) return Date.parse(ent.expiresAt || '') > now ? 'running' : 'ended';
  if (ent.trialUnpaid) return 'ended';
  let paidAt = ent.trialPaidAt || null;
  if (!paidAt) {
    for (const h of ent.history || []) {
      if (/trial converted: first payment/.test(h.note || '')) paidAt = h.at;
      else if (/past_due/.test(h.note || '') && paidAt && Date.parse(h.at) - Date.parse(paidAt) < 3 * DAY_MS) paidAt = null;
    }
  }
  if (!paidAt) return 'ended';
  return now - Date.parse(paidAt) < DAY_MS ? 'running' : 'paid';
}

/** The trial lines under item 5: [text]. trials: {web, apple} from
 * subsFromLoaded; android: {n, since} from the app's own counter. */
export function trialPaidLines(trials, android) {
  const t = trials || {};
  const started = (n) => `${fmt(n)} started`;
  const L = ['free trials that became paying:'];
  const w = t.web;
  L.push(`Website: ${!w ? 'no data' : !w.started ? 'no trials yet' : `${started(w.started)} · ${fmt(w.paid)} now paying or paid · ${fmt(w.running)} still in the trial · ${fmt(w.started - w.paid - w.running)} ended without paying`}`);
  const a = t.apple;
  if (!a) L.push('App Store: no data yet (starts with the next store count)');
  else if (a.error) L.push(`App Store: could not read it (${a.error})`);
  else {
    L.push(`App Store: ${started(a.started)} · ${fmt(a.paid)} started paying · ${fmt(a.recent)} started in the last 7 days, too early to tell (${scDay(a.from)} to ${scDay(a.to)}, Apple's report)`
      + (a.unclear ? ` · ${fmt(a.unclear)} more started paying after an intro offer Apple does not name` : ''));
  }
  L.push(`Google Play: ${android && android.n ? `${started(android.n)} since ${scDay(android.since)} (counted by the app)` : 'no trials counted by the app'} · how many started paying: Google's report does not say`);
  return L;
}

/* ===== reads and the one write ===== */

export const FUNNEL_V2_SINCE_SQL = `SELECT platform, MIN(day) AS since FROM events_daily WHERE event = '${FUNNEL_V2_MARK}' GROUP BY platform`;
export const FUNNEL_V4_SINCE_SQL = `SELECT platform, MIN(day) AS since FROM events_daily WHERE event = '${FUNNEL_V4_MARK}' GROUP BY platform`;

export async function loadScorecardEvents(env, today) {
  const w = scorecardWindows(today);
  const [rows, presence, v2Rows, v3Rows, v3Presence, v4Rows, v4Presence, androidTrials, renewWhy] = (await env.DB.batch([
    env.DB.prepare(
      `SELECT day, event, source, campaign, medium, platform, SUM(n) AS n FROM events_daily
        WHERE day >= ?1 AND day <= ?2 AND (event IN (${[...EVENTS, ...NARROW_EVENTS, CHECKOUT_TRY].map((e) => `'${e}'`).join(', ')})
          OR event LIKE '${CHECKOUT_END_PREFIX}%' OR event LIKE '${PRODUCT_FAIL_PREFIX}%' OR event LIKE '${PLAY_CODE_PREFIX}%')
        GROUP BY day, event, source, campaign, medium, platform`
    ).bind(w.prior.from, w.current.to),
    env.DB.prepare(
      `SELECT day, platform FROM events_daily WHERE day >= ?1 AND day <= ?2 GROUP BY day, platform`
    ).bind(w.prior.from, w.current.to),
    env.DB.prepare(FUNNEL_V2_SINCE_SQL),
    env.DB.prepare(`SELECT platform, MIN(day) AS since FROM events_daily WHERE event = '${FUNNEL_V3_MARK}' GROUP BY platform`),
    env.DB.prepare(
      `SELECT day, platform FROM events_daily WHERE event = '${FUNNEL_V3_MARK}' AND day >= ?1 AND day <= ?2 GROUP BY day, platform`
    ).bind(w.current.from, w.current.to),
    env.DB.prepare(`SELECT platform, MIN(day) AS since FROM events_daily WHERE event = '${FUNNEL_V4_MARK}' GROUP BY platform`),
    env.DB.prepare(
      `SELECT day, platform FROM events_daily WHERE event = '${FUNNEL_V4_MARK}' AND day >= ?1 AND day <= ?2 GROUP BY day, platform`
    ).bind(w.current.from, w.current.to),
    env.DB.prepare(`SELECT SUM(n) AS n, MIN(day) AS since FROM events_daily WHERE event = 'checkout-end/trial' AND platform = 'android' AND day <= ?1`).bind(w.current.to),
    env.DB.prepare(`SELECT event, SUM(n) AS n, MIN(day) AS since FROM events_daily WHERE event LIKE 'renew-off/%' AND day >= '${RENEW_ASK_FROM}' AND day <= ?1 GROUP BY event`).bind(w.current.to),
  ])).map((r) => r.results || []);
  const v2 = {}, v3 = {}, v4 = {};
  const at = androidTrials[0], androidTrial = at && Number(at.n) ? { n: Number(at.n), since: at.since } : null;
  for (const r of v2Rows) v2[r.platform] = r.since;
  for (const r of v3Rows) v3[r.platform] = r.since;
  for (const r of v4Rows) v4[r.platform] = r.since;
  return { rows, presence, v2, v3, v3Presence, v4, v4Presence, androidTrial, renewWhy };
}

export async function loadSubsHistory(env) {
  try {
    const h = env.ENTITLEMENTS ? JSON.parse(await env.ENTITLEMENTS.get(SUBS_HISTORY_KEY) || 'null') : null;
    return h && typeof h.days === 'object' && h.days ? h : { days: {} };
  } catch { return { days: {} }; }
}

/** Store today's paying counts (one small KV record, last 60 days). Called
 * by the daily cron run only, never by a dry run or the admin endpoint. */
export async function storeSubsSnapshot(env, today, subs, history) {
  if (!env.ENTITLEMENTS || !subs || subs.error) return false;
  const days = { ...((history && history.days) || {}) };
  days[today] = snapshotOf(subs);
  const keepFrom = addDays(today, -SUBS_HISTORY_KEEP_DAYS);
  for (const d of Object.keys(days)) if (d < keepFrom) delete days[d];
  try { await env.ENTITLEMENTS.put(SUBS_HISTORY_KEY, JSON.stringify({ days })); return true; } catch (e) {
    console.log('subs snapshot save failed:', e && e.message);
    return false;
  }
}

/** Everything the scorecard needs, read-only. `subs` comes from the caller's
 * loadSubscribers so the daily email lists entitlements once. */
export async function buildScorecard(env, { today, subs, storingToday = false }) {
  let ev = { rows: [], presence: [], v2: {}, v3: {}, v3Presence: [], v4: {}, v4Presence: [] }, eventsError = null;
  try { ev = await loadScorecardEvents(env, today); } catch (e) { eventsError = String((e && e.message) || e).slice(0, 200); }
  const history = await loadSubsHistory(env);
  return { card: computeScorecard({ today, ...ev, subs, history, eventsError, storingToday }), history };
}

/* ===== rendering (plain words; no counter names) ===== */

const nd = (v, f = fmt) => (v == null ? 'no data' : f(v));
const perDayText = (v) => (v == null ? 'no data' : v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));

function rangeText(w) {
  const r = (x) => `${scDay(x.from)}–${scDay(x.to)}`;
  return `${r(w.current)}, compared with ${r(w.prior)}`;
}
function sourcesText(v) {
  if (v.current == null) return 'no data';
  const bits = v.bySource.map((s) => `${s.label} ${fmt(s.visits)}`);
  if (v.otherTagged) bits.push(`other links ${fmt(v.otherTagged)}`);
  bits.push(`no tag ${fmt(v.noTag)}`);
  return bits.join(' · ');
}
/** "Web 7, 7 vs 5 the week before": one platform's count and its change
 * (or why there is none). A platform with nothing reported is "no data". */
function platformText(m, name, fmtCur = (x) => nd(x.current)) {
  if (m.current == null && m.prior == null) return `${name}: no data`;
  return `${name}: ${fmtCur(m)}, ${m.change.text}`;
}
function platformLines(m, fmtCur) {
  return SC_PLATFORMS.filter(([p]) => m.byPlatform[p]).map(([p, name]) => platformText(m.byPlatform[p], name, fmtCur));
}
/** All platforms on one line: "Web 7 (7 vs 5 the week before) · iPhone app no data". */
function platformsCompact(m) {
  return SC_PLATFORMS.filter(([p]) => m.byPlatform[p]).map(([p, name]) => {
    const x = m.byPlatform[p];
    if (x.current == null && x.prior == null) return `${name} no data`;
    const ch = x.change.kind === 'not-comparable' ? x.change.text.replace(/ \(.*\)$/, '') : x.change.text;
    return `${name} ${nd(x.current)} (${ch})`;
  }).join(' · ');
}
function sourceRowText(s) {
  const pl = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
  const med = s.visitsByMedium.filter((x) => x.medium);
  const medTxt = med.length > 1 || (med.length === 1 && s.visitsByMedium.length > 1)
    ? ` (${s.visitsByMedium.map((x) => `${x.medium || 'untagged'} ${fmt(x.n)}`).join(', ')})` : '';
  return `${s.label}: ${pl(s.visits, 'visit', 'visits')}${medTxt} → ${fmt(s.zips || 0)} entered a zip → ${pl(s.watches, 'watch', 'watches')}`
    + ` → ${pl(s.emails, 'email given', 'emails given')}, ${fmt(s.confirmed || 0)} confirmed`
    + ` → ${pl(s.checkouts, 'checkout', 'checkouts')} → ${fmt(s.pro)} Pro`;
}
function countingNote(card) {
  const late = card.counting.filter((c) => !c.comparable);
  if (!late.length) return '';
  const dated = late.filter((c) => c.since).map((c) => `${c.name} ${scDay(c.since)}`);
  const undated = late.filter((c) => !c.since).map((c) => c.name);
  const bits = [];
  if (dated.length) bits.push(`counting was fixed on: ${dated.join(', ')}`);
  if (undated.length) bits.push(`not yet for the ${undated.join(' and ')} (they report again after the next store release)`);
  return `Week-on-week changes start once both weeks are on the fixed counting; ${bits.join('; ')}.`;
}

/* One line each, this week only, in the style of item 3's first line. "no
 * data": no platform it exists on reported anything this week; "nothing
 * counted yet": platforms reported, but never one of these counters (not
 * live yet, or nobody reached it); a first counter inside this week adds
 * "(counting started <day>)". */
function sinceNote(since, w) { return since && since > w.current.from ? ` (counting started ${scDay(since)})` : ''; }
/* The alert card was removed (website Dec 14, the apps with the release after
 * 1.13.7). Its line prints only while an older build still counted it this
 * week; otherwise nothing (no "no data" line for a card that is gone), and
 * never a "counting started" note (its counting began 2026-11-16). */
export function alertCardLine(ac) {
  if (!ac) return '';
  if (![ac.shown, ac.used, ac.dismissed].some((m) => m.current)) return '';
  const head = 'alert card in the Cars feed (removed Dec 14; older builds still count it)';
  return `${head}: shown ${nd(ac.shown.current)} → "Set an alert" ${nd(ac.used.current)} · dismissed ${nd(ac.dismissed.current)}`;
}
export function intentAskLine(ia, w) {
  if (!ia) return '';
  const head = 'watch offered where none was near';
  if (ia.shown == null && ia.used == null) return `${head}: no data`;
  if (!ia.since || ia.since > w.current.to) return `${head}: nothing counted yet`;
  const places = ia.byPlace.filter((x) => x.shown || x.used).map((x) => `${INTENT_PLACE_NAMES[x.place]} ${nd(x.shown)}/${nd(x.used)}`);
  return `${head}: shown ${nd(ia.shown)} → tapped ${nd(ia.used)}${places.length ? ` (shown/tapped: ${places.join(' · ')})` : ''}${sinceNote(ia.since, w)}`;
}
/** "people active: 28.3 a day (Web 22.1 · iPhone app 4 · Android app 2.1)" */
export function activeLine(a, w) {
  if (!a) return '';
  const head = 'people active (devices that opened YardScout, once a day each)';
  // No platform reported this week: item 1 already says so in one line.
  if (a.current == null) return '';
  if (!a.days) return `${head}: nothing counted yet`;
  const plats = SC_PLATFORMS.filter(([p]) => a.byPlatform[p] != null).map(([p, name]) => `${name} ${perDayText(a.byPlatform[p])}`);
  return `${head}: ${perDayText(a.perDay)} a day${plats.length ? ` (${plats.join(' · ')})` : ''}`
    + `${a.days < 7 ? ` over ${a.days} of 7 days` : ''}${sinceNote(a.since, w)}`;
}
export function freeAlertLine(fa, w) {
  if (!fa) return '';
  const head = 'free email alert (website)';
  if ([fa.shown, fa.asked, fa.confirmed, fa.firstEmail].every((m) => m.current == null)) return `${head}: no data`;
  if (!fa.since || fa.since > w.current.to) return `${head}: nothing counted yet`;
  return `${head}: offered ${nd(fa.shown.current)} → gave an address ${nd(fa.asked.current)} → confirmed ${nd(fa.confirmed.current)} → first email ${nd(fa.firstEmail.current)}${sinceNote(fa.since, w)}`;
}

/** Five numbered items + the per-link lines, as {title, value, lines[]} for both renderers. */
export function scorecardItems(card) {
  if (card.eventsError) {
    return { range: rangeText(card.window), items: [{ title: 'Weekly numbers', value: 'no data', lines: [`could not read the counters (${card.eventsError})`] }], links: [], note: '' };
  }
  const v = card.visitors;
  const items = [];
  items.push({
    title: 'New visitors a day', value: perDayText(v.perDay),
    lines: [
      `${nd(v.current)} this week, all platforms · ${v.change.text}`,
      ...platformLines(v, (m) => `${perDayText(m.perDay)} a day`),
      `From: ${sourcesText(v)}`,
    ],
  });
  const w = card.watches;
  items.push({ title: 'Watches created', value: nd(w.current),
    lines: [`all platforms: ${w.change.text}`, platformsCompact(w)] });
  const e = card.emails;
  items.push({ title: 'Monday email sign-ups (website)', value: nd(e.submitted.current),
    lines: [`offered ${nd(e.asked.current)} → gave an address ${nd(e.submitted.current)} → confirmed ${nd(e.confirmed.current)}`,
      `addresses given: ${e.submitted.change.text}`] });
  const ps = card.proSheet;
  items.push({ title: 'Pro sheet to checkout', value: ps.rate.text == null ? 'no data' : ps.rate.text,
    lines: [`opened ${nd(ps.opens.current)} → checkout ${nd(ps.checkouts.current)} → bought Pro ${nd(ps.pro.current)}`,
      `checkouts, all platforms: ${ps.checkouts.change.text}`, `checkouts: ${platformsCompact(ps.checkouts)}`] });
  const s = card.subscribers;
  if (!s.now) items.push({ title: 'Paying subscribers', value: 'no data', lines: [`could not load (${s.error})`] });
  else {
    items.push({ title: 'Paying subscribers', value: `${s.now.complete ? '' : 'at least '}${fmt(s.now.total)}`,
      lines: [`App Store ${nd(s.now.apple)} · Google Play ${nd(s.now.google)} · Web ${nd(s.now.web)}`, ...(s.renewOff ? [s.renewOff] : []), ...(s.renewWhy ? [s.renewWhy] : []), s.change.text,
      ...(s.trials && (s.trials.web || s.trials.apple || s.trials.android) ? trialPaidLines(s.trials, s.trials.android) : [])] });
  }
  // A number nobody reported in either week gets one short line, not a column of "no data".
  const empty = [v, w, e.submitted, ps.opens];
  empty.forEach((m, i) => {
    if (m.current == null && m.prior == null && (i !== 2 || (e.asked.current == null && e.confirmed.current == null))) items[i].lines = ['nothing reported in either week'];
  });
  // How the checkout taps ended (v4 clients), under item 4 whatever it shows.
  items[3].lines.push(...outcomeLines(ps.outcomes));
  // The watch offered where none was near (a way to a watch) under item 2,
  // then the removed alert card while older builds count it; the free
  // emailed alert (the website's other email offer) under item 3.
  // People active (once a day per device) under item 1, whatever it shows.
  const al = activeLine(card.active, card.window);
  if (al) items[0].lines.push(al);
  items[1].lines.push(intentAskLine(card.intentAsk, card.window));
  const acl = alertCardLine(card.alertCard);
  if (acl) items[1].lines.push(acl);
  items[2].lines.push(freeAlertLine(card.freeAlert, card.window));
  return { range: rangeText(card.window), items, links: card.sourceRows.map(sourceRowText), note: countingNote(card) };
}

/** The narrowing block as {title, head, lines[]} for both renderers. */
export function narrowingItems(n) {
  const title = 'How people narrowed the Cars list (7 days)';
  if (!n) return null;
  if (n.eventsError) return { title, head: 'no data', lines: [`could not read the counters (${n.eventsError})`] };
  const start = n.since ? scDay(n.since) : null;
  if (!n.total) {
    return { title, head: 'no data',
      lines: [start ? `counting starts ${start}` : 'counting starts with the first visit to the updated website'] };
  }
  const t = n.total;
  const route = (x) => `search box ${fmt(x.search)} · chips ${fmt(x.chip)} · Filters ${fmt(x.filters)} · link ${fmt(x.link)} · trim filter ${fmt(x.trim)} · engine filter ${fmt(x.engine)}`;
  const lines = [];
  const rowsOf = (n2, what) => `${fmt(n2)} ${what} row${n2 === 1 ? '' : 's'}`;
  lines.push(`search box: ${fmt(t.search - t.searchTrim - t.searchEngine)} make or model, ${rowsOf(t.searchTrim, 'trim')}, ${rowsOf(t.searchEngine, 'engine')}`
    + ` · Filters: ${fmt(t.filtersModel)} model, ${fmt(t.filtersMake)} make only`);
  if (SC_PLATFORMS.some(([p]) => p !== 'web' && n.platforms[p])) {
    for (const [p, name] of SC_PLATFORMS) lines.push(n.platforms[p] ? `${name}: ${route(n.platforms[p])}` : `${name}: no data`);
  }
  if (!n.full) lines.push(`counting starts ${start}: ${n.daysCounted} of 7 days so far`);
  if (!n.appsReporting.length) lines.push('website only until the next app update');
  else {
    const missing = SC_PLATFORMS.filter(([p]) => p !== 'web' && !n.appsReporting.includes(p)).map(([, name]) => name);
    if (missing.length) lines.push(`${missing.join(' and ')}: not counted until ${missing.length > 1 ? 'their' : 'its'} next update`);
  }
  lines.push('A person counts at most once a day for each way.');
  return { title, head: route(t), lines };
}

export function scorecardTextLines(card) {
  const sc = scorecardItems(card);
  const L = [`WEEKLY SCORECARD (${sc.range})`];
  sc.items.forEach((it, i) => {
    L.push(`  ${i + 1}. ${it.title}: ${it.value}`);
    for (const l of it.lines) if (l) L.push(`     ${l}`);
  });
  L.push('  What each tagged link did this week:');
  if (sc.links.length) for (const l of sc.links) L.push(`     ${l}`);
  else L.push('     no tagged visits this week (add ?utm_source=… to links you post)');
  if (sc.note) L.push(`  ${sc.note}`);
  L.push('  Small numbers (under 20) are shown as counts, not percentages. "no data" means nothing was reported, not zero.');
  const nw = narrowingItems(card.narrowing);
  if (nw) {
    L.push(`  ${nw.title}: ${nw.head}`);
    for (const l of nw.lines) L.push(`     ${l}`);
  }
  return L;
}

export function scorecardHtml(card, { esc, C }) {
  const sc = scorecardItems(card);
  const rows = sc.items.map((it, i) => `<tr><td style="padding:10px 0;border-bottom:1px solid ${C.line};vertical-align:top;">
      <div style="font-size:13px;color:${C.dim};"><span style="display:inline-block;min-width:16px;font-weight:700;color:${C.accent};">${i + 1}</span>${esc(it.title)}</div>
      <div style="font-size:22px;font-weight:800;color:${C.ink};margin:2px 0 2px 16px;">${esc(it.value)}</div>
      ${it.lines.filter(Boolean).map((l) => `<div style="font-size:13px;line-height:1.45;color:${C.ink};margin-left:16px;">${esc(l)}</div>`).join('')}
    </td></tr>`).join('');
  const links = sc.links.length
    ? sc.links.map((l) => { const i = l.indexOf(': '); return `<div style="font-size:13px;line-height:1.5;margin:3px 0;"><strong>${esc(l.slice(0, i + 1))}</strong>${esc(l.slice(i + 1))}</div>`; }).join('')
    : `<div style="font-size:13px;color:${C.dim};">No tagged visits this week (add ?utm_source=… to links you post).</div>`;
  return `<tr><td style="padding:18px 22px 4px;">
    <div style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${C.accent};margin:0 0 2px;">Weekly scorecard</div>
    <div style="font-size:13px;color:${C.dim};margin:0 0 4px;">${esc(sc.range)}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">${rows}</table>
    <div style="font-size:13px;font-weight:700;color:${C.ink};margin:12px 0 4px;">What each tagged link did this week</div>
    ${links}
    <div style="font-size:12px;line-height:1.5;color:${C.dim};margin-top:10px;">${sc.note ? esc(sc.note) + '<br>' : ''}Small numbers (under 20) are shown as counts, not percentages. &ldquo;No data&rdquo; means nothing was reported, not zero.</div>
    ${narrowingHtml(card.narrowing, { esc, C })}
  </td></tr>`;
}

function narrowingHtml(n, { esc, C }) {
  const nw = narrowingItems(n);
  if (!nw) return '';
  const last = nw.lines.length - 1;
  // "search box 14" never breaks inside on a phone; the line breaks at the dots.
  const keep = (t) => String(t).split(' · ').map((x) => `<span style="white-space:nowrap;">${esc(x)}</span>`).join(' · ');
  return `<div style="margin-top:14px;padding-top:10px;border-top:1px solid ${C.line};">
      <div style="font-size:13px;font-weight:700;color:${C.ink};margin:0 0 2px;">${esc(nw.title)}</div>
      <div style="font-size:15px;font-weight:700;line-height:1.45;color:${C.ink};margin:0 0 2px;">${keep(nw.head)}</div>
      ${nw.lines.map((l, i) => `<div style="font-size:${i === last ? 12 : 13}px;line-height:1.45;color:${i === last ? C.dim : C.ink};">${i === last ? esc(l) : keep(l)}</div>`).join('')}
    </div>`;
}
