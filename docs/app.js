/* YardScout — application logic (loading, filtering, rendering, saved list, alerts). */

/* ===== NATIVE SHELL (Capacitor iOS wrapper) =====
 * The App Store build bundles this app's shell (HTML/JS/CSS) but NOT the
 * ~36MB data/ directory — instead the native app fetches live data from the
 * web deployment, so inventory stays fresh without shipping app updates.
 * IS_NATIVE also disables web-only machinery (service worker, native-app
 * promo banner) and keeps Stripe checkout out of the native build entirely (Apple
 * guideline 3.1.1 — digital subscriptions in-app must use StoreKit). */
/* App shells: no pinch/double-tap zoom (the CSS touch-action rule covers
 * double-tap everywhere; this also pins the scale inside the native webview).
 * The web keeps pinch-zoom for accessibility. */
const IS_NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform
  && window.Capacitor.isNativePlatform());
// Android has its own Purchases plugin (Google Play Billing — see
// android/.../PurchasesPlugin.java) with the same JS surface as iOS StoreKit,
// so the IAP flow below is platform-agnostic. Push is too since 1.2: the
// same @capacitor/push-notifications surface yields an APNs token on iOS
// and an FCM token on Android (see the NATIVE section's push init).
const IS_ANDROID = IS_NATIVE && window.Capacitor.getPlatform
  && window.Capacitor.getPlatform() === 'android';
const DATA_BASE = IS_NATIVE ? 'https://yardscout.io/' : '';

/* ===== ANALYTICS — GoatCounter (privacy-friendly: no cookies, anonymous) =====
 * Set the site code after creating a (free) account at goatcounter.com.
 * While GOATCOUNTER_CODE is null every track() call is a no-op. */
const GOATCOUNTER_CODE = null; // e.g. 'yardscout' for https://yardscout.goatcounter.com
/* UTM attribution: a utm_source link (Reddit post, forum thread, creator)
 * is remembered for 90 days and stamped onto a short list of funnel events
 * sent to the API as daily counters — no ids, no IPs (backend/src/attribution.js).
 * Everything else about analytics stays off unless GOATCOUNTER_CODE is set. */
const EVENTS_API = 'https://yardscout-api.yardscout.workers.dev/v1/events';
const FUNNEL_EVENTS = {
  'first-visit': 'first-visit', 'zip-entered': 'zip-entered', 'part-first-search': 'part-first-search',
  'watch-created': 'watch-created', 'push-enabled': 'push-enabled', 'native-push-enable': 'push-enabled',
  'email-alerts-linked': 'push-enabled', 'checkout-start': 'checkout-start', 'iap-subscribe': 'checkout-start',
  'ent-checkout-start': 'checkout-start', 'iap-purchased': 'pro-converted', 'ent-purchased': 'pro-converted',
  // A free trial started (store intro offer or Stripe trial, 2026-11-30): Pro
  // for the trial, nothing paid, so never 'pro-converted'. The store's or
  // Stripe's own records say later whether it turned into a payment.
  'trial-started': 'trial-started',
  'pro-lock': 'paywall', 'store-click': 'store-click',
  // Free Monday email (web): asked = the Monday-email field shown (in the
  // toast after a new watch; in the Cars watch strip once per visit; never
  // for the free email alert's ask), submitted = an address sent. 'Confirmed' is counted by the API at
  // the confirmation click (backend/src/recap_signup.js), not here.
  'email-asked': 'email-asked', 'email-submitted': 'email-submitted',
  // A checkout attempt by a client that also counts how it ends (v4, below).
  'checkout-try': 'checkout-try',
  // First view (2026-11-16): the Cars list opened around the area the
  // connection appears to come from (/geo), once per visit; and a zip or
  // "Use my location" then replacing that guess (see A PLACE FOR THIS VISIT).
  'first-view-guess': 'first-view-guess', 'guess-replaced': 'guess-replaced',
  // The one alert card in the Cars feed (2026-11-16): came into view (once a
  // visit), its button used, dismissed. Removed 2026-12-13 (0 taps in 63
  // views); kept here so an old build's events still count.
  'alert-card-shown': 'alert-card-shown', 'alert-card': 'alert-card', 'alert-card-x': 'alert-card-x',
  // Free emailed alert on the web (2026-11-17, FREE EMAILED ALERT below):
  // the ask came into view (once a visit, wherever it was: the Alerts card,
  // the watch toast, or since 2026-11-18 the Cars watch strip), an address
  // was given for one car.
  // The confirmation click and the first email sent are counted by the API
  // (backend/src/free_email_alert.js), not here.
  'free-alert-shown': 'free-alert-shown', 'free-alert-asked': 'free-alert-asked',
  // (2026-12-10) An offer whose forecast line said "near zero within the
  // alert's distance" was on screen, once a visit (THE FORECAST IN THE FREE
  // ALERT'S OFFER). A subset of the visits counted as 'free-alert-shown'.
  'free-alert-low': 'free-alert-low',
  // The app card in the Cars list on a phone browser (2026-11-30, GET THE
  // APP AFTER THE FIRST CARS): came into view (once a visit), dismissed. Its
  // button is a store-link tap, store-click/<store>-cars, like every other.
  'app-card-shown': 'app-card-shown', 'app-card-x': 'app-card-x',
  // People active (2026-12-17, owner approved): one 'active' per device per
  // local calendar day (PEOPLE ACTIVE TODAY below). No id: a +1 on the day.
  'active': 'active',
  // The free car of the week was chosen (2026-12-22, ONE FREE CAR A WEEK).
  'free-car': 'free-car',
};
/* Our own search pages tag their buttons utm_source=page (2026-11-16,
 * backend/site-proxy/src/share.js). That is an internal hop, not a channel:
 * it never replaces a remembered outside source (a Reddit visitor who later
 * taps a yard page's button stays a Reddit visitor). Pure (tested). */
const ATTRIB_INTERNAL = 'page';
function attribKeepsStored(stored, incomingSrc, now) {
  return String(incomingSrc || '').toLowerCase() === ATTRIB_INTERNAL
    && !!stored && !!stored.src && String(stored.src).toLowerCase() !== ATTRIB_INTERNAL
    && now - stored.at < 90 * 86400000;
}
const ATTRIB = (() => {
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('utm_source')) {
      let stored = null;
      try { stored = JSON.parse(localStorage.getItem('ys_utm') || 'null'); } catch (e) { stored = null; }
      if (!attribKeepsStored(stored, q.get('utm_source'), Date.now())) {
        localStorage.setItem('ys_utm', JSON.stringify({
          src: q.get('utm_source'), cmp: q.get('utm_campaign') || '', med: q.get('utm_medium') || '', at: Date.now(),
        }));
      }
      for (const k of [...q.keys()]) if (k.startsWith('utm_')) q.delete(k);
      history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
    }
    const a = JSON.parse(localStorage.getItem('ys_utm') || 'null');
    return a && Date.now() - a.at < 90 * 86400000 ? a : null;
  } catch (e) { return null; }
})();
/* Which paywall sells (2026-10-29): the gate that opened the Pro sheet
 * (upgradeTrigger) rides along as a second counter — paywall/<gate>,
 * checkout/<gate>, purchase/<gate> — so the daily email can say "locked
 * part prices open the sheet most; the watch limit converts best". */
const REASON_EVENTS = {
  'pro-lock': 'paywall', 'iap-subscribe': 'checkout', 'iap-purchased': 'purchase',
  // The web checkout counts per gate too (2026-11-12: the gate table's
  // checkout and purchase columns were fed by the app events only).
  'ent-checkout-start': 'checkout', 'ent-purchased': 'purchase',
  // store-click/<store>-<place>: which store, from which button.
  'store-click': 'store-click',
  // narrow/<kind>: how the Cars list was narrowed (trackNarrow below).
  'narrow': 'narrow',
  // checkout-end/<outcome>: how a checkout attempt ended; iap-product-failed/
  // <class>: the store product did not load as the Pro sheet opened (apps).
  'checkout-end': 'checkout-end', 'iap-product-failed': 'iap-product-failed',
  // iap-billing-code/<purchase|product>-<n> (2026-12-06): Google Play's
  // response number behind an Android failure (billingCodeTag below), so the
  // daily numbers can tell a phone offline (12) from Play unavailable (2, 3).
  'iap-billing-code': 'iap-billing-code',
  // inv-load/<outcome> (2026-12-13): how the first inventory load of a visit
  // went, 'ok' or 'failed-<why>' (COULDN'T LOAD INVENTORY, COUNTED below).
  'inv-load': 'inv-load',
};
// Local copies and automated browsers never count: the e2e tests run this
// exact bundle from 127.0.0.1 and were posting real-looking first visits and
// 'browser-test' paywall opens into the production funnel (2026-11-02).
// The app shells are exempt from the hostname rule (2026-11-12): both load
// this bundle from the hostname "localhost" (capacitor://localhost on iOS,
// https://localhost on Android), so that rule silenced every app build made
// after it shipped. An automated browser stays silent everywhere.
function analyticsOff(hostname, webdriver, native) {
  if (webdriver === true) return true;
  return !native && /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/.test(String(hostname || ''));
}
const ANALYTICS_OFF = analyticsOff(location.hostname, navigator.webdriver, IS_NATIVE);
/* v: counting rules version. 2 (2026-11-12) = a zip counts when entered or
 * changed, a part search once per distinct search, a paywall open only for
 * someone who is not Pro, and the apps report again. 3 (2026-11-13) = also
 * counts how the Cars list is narrowed (trackNarrow). 4 (2026-11-13, later) = also
 * counts how each checkout attempt ends (checkoutBegin / checkoutEnd). 5
 * (2026-11-16, Cars feed) = the Cars chips count as narrow/chip, and
 * 'email-asked' also counts the Monday-email field in the watch strip (once
 * per visit), not only the one in the watch toast. The
 * API notes the first day each platform sends v2 / v3 / v4 / v5, so the daily
 * email can say which numbers predate them. Still no ids: one anonymous +1
 * per event.
 * No version step, but a change in what two rows mean in practice (built
 * 2026-11-18, branch growth/strip-falert-1118; it takes effect the day it is
 * deployed): where the watch strip's scope is one model and the visitor has
 * no free email alert here, the strip asks for that alert in place of the
 * Monday email (ONE-STEP MONDAY EMAIL IN THE WATCH STRIP). That ask counts
 * 'free-alert-shown' (once a visit, shared with the Alerts card and the
 * toast), never 'email-asked', which still means only the Monday-email
 * field. So "Monday email asked" falls and "Free alert offered" rises from
 * that day; weeks across it are not like for like on those two rows. */
const EVENTS_V = 5;
/* Store test devices never count (2026-12-10, app 1.13.7). Google Play's
 * pre-launch report installs every Android upload on Firebase Test Lab
 * phones and taps through the app: 1.13.6's run became 17 first visits, 15
 * Pro sheet opens and 14 Play failure codes on 12-06. TestFlight and App
 * Review run iPhone builds the same way. The app shells ask their AppEnv
 * plugin once at launch (askTestDevice); until it answers, at most
 * TEST_DEVICE_WAIT_MS, events wait in heldEvents, then go out or are
 * dropped. Only a positive answer silences a device: no answer, an error, or
 * a shell without the plugin counts as a customer, as before (a "yes" that
 * comes after the time limit still silences what follows). The web never
 * waits. */
const TEST_DEVICE_WAIT_MS = 4000;
let testDevice = IS_NATIVE ? null : false;   // null: the shell has not answered yet
let heldEvents = [];
function settleTestDevice(answer) {
  if (answer === true) { testDevice = true; heldEvents = []; return; }
  if (testDevice !== null) return;
  testDevice = false;
  const held = heldEvents;
  heldEvents = [];
  held.forEach(body => { try { postEvent(body); } catch (e) { /* analytics must never break the app */ } });
}
function askTestDevice(plugins, wait = TEST_DEVICE_WAIT_MS) {
  if (testDevice !== null) return;
  setTimeout(() => settleTestDevice(false), wait);
  try {
    const env = plugins && plugins.AppEnv;
    if (!env || typeof env.testDevice !== 'function') { settleTestDevice(false); return; }
    Promise.resolve(env.testDevice()).then(r => settleTestDevice(!!r && r.testDevice === true), () => settleTestDevice(false));
  } catch (e) { settleTestDevice(false); }
}
function sendEvent(e) {
  if (ANALYTICS_OFF || testDevice === true) return;
  const body = JSON.stringify({ e, src: ATTRIB ? ATTRIB.src : '', cmp: ATTRIB ? ATTRIB.cmp : '', med: ATTRIB ? ATTRIB.med : '',
    p: IS_NATIVE ? (IS_ANDROID ? 'android' : 'ios') : 'web', v: EVENTS_V });
  if (testDevice === null) { if (heldEvents.length < 50) heldEvents.push(body); return; }
  postEvent(body);
}
function postEvent(body) {
  // text/plain keeps it a "simple" request (no CORS preflight, works from sendBeacon).
  if (!(navigator.sendBeacon && navigator.sendBeacon(EVENTS_API, new Blob([body], { type: 'text/plain' })))) {
    fetch(EVENTS_API, { method: 'POST', body, headers: { 'content-type': 'text/plain' }, keepalive: true }).catch(() => {});
  }
}
if (IS_NATIVE && !ANALYTICS_OFF) askTestDevice(window.Capacitor && window.Capacitor.Plugins);
function track(event) {
  try {
    const [base, ...rest] = String(event).split('/');
    const f = FUNNEL_EVENTS[base];
    if (f) sendEvent(f);
    const reason = rest.join('/').toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 30);
    if (REASON_EVENTS[base] && reason) sendEvent(REASON_EVENTS[base] + '/' + reason);
  } catch (e) { /* analytics must never break the app */ }
  if (!GOATCOUNTER_CODE) return;
  try {
    if (window.goatcounter && window.goatcounter.count) {
      window.goatcounter.count({ path: event, title: event, event: true });
    }
  } catch (e) { /* analytics must never break the app */ }
}
/* Count people, not launches (2026-11-12). "Entered a zip" used to fire on
 * every launch that restored a saved zip, a part search on every re-render
 * (sort, lazy file, second tap), and "paywall opens" included Pro members
 * looking at their own sheet. These three decide what counts. */
// A zip counts when it is first entered or changed, not when it is restored.
function zipEntryIsNew(saved, code) {
  return String(saved || '') !== String(code || '');
}
// A part search counts once per distinct part + car while the app is open.
const _pfCounted = new Set();
function pfSearchIsNew(key) {
  if (_pfCounted.has(key)) return false;
  _pfCounted.add(key);
  return true;
}
// The Pro sheet counts as a paywall open only for someone who can still buy:
// not for a Pro member, and not when it re-opens after a checkout or an
// unlock code (those re-opens show a purchase finishing, not a prospect).
const PAYWALL_NOT_PROSPECT = ['checkout-return', 'checkout-done', 'code-redeemed'];
function paywallIsProspect(trigger, pro) {
  return !pro && !PAYWALL_NOT_PROSPECT.includes(String(trigger));
}
/* How people narrow the Cars list (2026-11-13): the owner decides from these
 * whether the search box earns its place. One counter per route, sent as
 * narrow/<kind>:
 *   search         a make or model picked from the search box
 *   search-trim    a trim row picked from the search box
 *   filters-model  a model selection applied in Filters (Make -> Model; on
 *                  closing the Model list with a changed, non-empty choice,
 *                  not per checkbox tick)
 *   filters-make   a make chosen in Filters that was NOT followed by a model
 *                  there or by another route (counted when the person moves
 *                  on: another make, leaving the tab, closing Filters, the
 *                  page going to the background)
 *   trim           the Filters Trim control set to a trim
 *   link           a #cars= link opened
 *   chip           a make or model chip above the Cars grid picked (feed,
 *                  2026-11-16; counting rules v5). All / New / This week
 *                  and clearing a chip count nothing.
 * Each kind counts at most once per device per UTC day, decided here: the
 * day each kind last counted is kept in this browser's own storage
 * (ys_narrow) and never sent. The search box showing what Filters or a link
 * set is not a pick; a week chip is none of these. */
const NARROW_KINDS = ['search', 'search-trim', 'filters-model', 'filters-make', 'trim', 'link', 'chip'];
const _narrowMem = {};
let _narrowMakePending = false;   // a Filters make waiting to see if a model follows
function narrowDayIsNew(seen, kind, day) {
  return !!seen && NARROW_KINDS.includes(kind) && seen[kind] !== day;
}
function trackNarrow(kind) {
  try {
    const day = new Date().toISOString().slice(0, 10);
    let seen = {};
    try { seen = JSON.parse(localStorage.getItem('ys_narrow') || '{}') || {}; } catch (e) { seen = {}; }
    if (typeof seen !== 'object') seen = {};
    if (!narrowDayIsNew(seen, kind, day) || !narrowDayIsNew(_narrowMem, kind, day)) return false;
    seen[kind] = day; _narrowMem[kind] = day;
    try { localStorage.setItem('ys_narrow', JSON.stringify(seen)); } catch (e) { /* private mode: memory only */ }
    track('narrow/' + kind);
    return true;
  } catch (e) { return false; }
}
/* A Filters make choice that nothing narrowed further counts as make only. */
function narrowFlushMake() {
  if (!_narrowMakePending) return;
  _narrowMakePending = false;
  trackNarrow('filters-make');
}
/* Another route took over (search box, link): the Filters choices in
 * progress are not counted for it. */
function narrowRouteTaken() {
  _narrowMakePending = false;
  _mfTicked = false;
  _mfOpenSel = null;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') narrowFlushMake();
});
/* How each checkout attempt ends (2026-11-13, counting rules v4). The tap
 * counts 'checkout-try'; the end counts exactly one 'checkout-end/<outcome>':
 *   bought        the store / Stripe confirmed Pro
 *   trial         the store / Stripe confirmed Pro as a free trial (nothing
 *                 charged today; 2026-11-30, no counting-rules version step)
 *   cancelled     the person closed the store sheet, or came back from
 *                 Stripe with "cancel"
 *   pending       the store says it awaits approval (Ask to Buy, slow payment)
 *   incomplete    the store answered, but with none of the above
 *   unconfirmed   web: back from Stripe, but Pro was not confirmed before the
 *                 polling gave up
 *   failed-<cls>  an error, as a coarse class only (CHECKOUT_FAIL_CLASSES);
 *                 the error's own text is never sent
 * An attempt with no end (app killed, tab closed at Stripe) sends nothing
 * more; the email shows taps minus ends as "no result recorded". The web
 * attempt spans the Stripe redirect, so its open state rides in this tab's
 * sessionStorage (ys_co_try, a "1"; nothing else). */
// owned (2026-12-06): Play said this Google account already has Pro (a
// reinstall, a second phone) and the purchase was found: Pro on, nothing sold.
const CHECKOUT_OUTCOMES = ['bought', 'trial', 'owned', 'cancelled', 'pending', 'incomplete', 'unconfirmed'];
const CHECKOUT_FAIL_CLASSES = ['product-unavailable', 'network', 'store-unavailable', 'unverified', 'store', 'not-configured', 'server', 'unknown'];
let _coOpen = false;
/* A rejected Purchases call -> its class, from the exact texts the native
 * plugins reject with (ios/App/App/PurchasesPlugin.swift,
 * android/.../PurchasesPlugin.java). They reject with a message, no code
 * (Android adds Play's number as data.billingCode: billingCodeTag). */
function checkoutFailClass(e) {
  const m = String((e && e.message) || (typeof e === 'string' ? e : '') || '').trim();
  if (e && e.code) return 'unknown';   // Capacitor's own errors (e.g. UNIMPLEMENTED), not the plugin's
  if (!m) return 'unknown';
  if (/^Product not available\.?$/i.test(m)) return 'product-unavailable';
  if (/could not be verified/i.test(m)) return 'unverified';
  if (/billing isn.t available on this device/i.test(m)) return 'store-unavailable';
  if (/^Can.t reach Google Play/i.test(m)) return 'network';
  if (/^Purchase failed\.?$/i.test(m)) return 'unknown';
  // iOS: StoreKit's own (localized) description; Android: Play's debug text
  // or "Google Play billing error.". Either way, the store said no.
  return 'store';
}
/* What Purchases.purchase() resolved with -> the outcome. */
function checkoutOutcomeOf(r) {
  if (r && r.entitled && r.alreadyOwned) return 'owned';
  if (r && r.entitled && r.trial) return 'trial';
  if (r && r.entitled) return 'bought';
  if (r && r.pending) return 'pending';
  if (r && r.cancelled) return 'cancelled';
  return 'incomplete';
}
/* Google Play's response number behind an Android failure (the plugin puts it
 * in the rejection's data.billingCode, or billingCode on a product that did
 * not load) -> 'm3', '-1' as 'm1', '12'; null when there is none. A small
 * integer only: never the store's text. */
function billingCodeTag(src) {
  const c = src && (src.data && src.data.billingCode !== undefined ? src.data.billingCode : src.billingCode);
  if (!Number.isInteger(c) || c < -9 || c > 99) return null;
  return c < 0 ? 'm' + (-c) : String(c);
}
/* The web checkout could not start: 503 = not configured, any other answer
 * without a checkout link = server, no answer at all = network. */
function webCheckoutFailClass(status, threw) {
  if (threw) return 'network';
  return status === 503 ? 'not-configured' : 'server';
}
/* getProduct as the Pro sheet opened -> null when the product loaded, else
 * the class of the failure. */
function productLoadFailClass(p, e) {
  if (e !== undefined) return checkoutFailClass(e);
  if (p && p.available) return null;
  return p && p.error ? checkoutFailClass({ message: p.error }) : 'product-unavailable';
}
function checkoutBegin(acrossRedirect) {
  _coOpen = true;
  if (acrossRedirect) { try { sessionStorage.setItem('ys_co_try', '1'); } catch (e) { /* private mode: the end goes unrecorded */ } }
  track('checkout-try');
}
/* Back from Stripe: was an attempt open in this tab? */
function checkoutResume() {
  try { if (sessionStorage.getItem('ys_co_try')) _coOpen = true; } catch (e) { /* private mode */ }
  return _coOpen;
}
/* Ends the open attempt with one outcome; a second end, or an end with no
 * attempt open, sends nothing. Only the fixed names above are ever sent. */
/* TOUCH FEEDBACK (2026-12-22, owner ask). Three feelings, each once, for
 * something the person just did, and only when it has worked:
 *   add  a car went on the pull sheet
 *   off  something came off a list
 *   win  a watch is set, alerts are on, the free car opened, Pro started
 * Never for opening the Pro sheet, a limit, an error, scrolling, moving
 * between screens, or anything in the background: a buzz means "done".
 * The apps use the phone's own touch feedback (BuzzPlugin), which follows
 * its vibration setting. Android browsers vibrate; iPhone browsers cannot. */
const BUZZ_WEB_MS = { off: 8, add: 16, win: [14, 60, 22] };
let _buzzed = false;   // several watches from one tap: one buzz, however long they take to save
function buzz(kind) {
  if (_buzzed) return;
  _buzzed = true;
  setTimeout(() => { _buzzed = false; }, 0);
  try {
    if (IS_NATIVE) {
      const B = window.Capacitor.Plugins && window.Capacitor.Plugins.Buzz;
      const p = B && B.feel({ kind });
      if (p && p.catch) p.catch(() => {});
    } else if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) {
      navigator.vibrate(BUZZ_WEB_MS[kind] || BUZZ_WEB_MS.off);
    }
  } catch (e) { /* feedback only: never in the way of the action */ }
}
function checkoutEnd(outcome) {
  if (!_coOpen) return false;
  _coOpen = false;
  if (outcome === 'bought' || outcome === 'trial') buzz('win');
  try { sessionStorage.removeItem('ys_co_try'); } catch (e) { /* private mode */ }
  const o = String(outcome || '');
  const known = CHECKOUT_OUTCOMES.includes(o) || (o.startsWith('failed-') && CHECKOUT_FAIL_CLASSES.includes(o.slice(7)));
  track('checkout-end/' + (known ? o : 'failed-unknown'));
  return true;
}
try { if (!localStorage.getItem('ys_seen')) { localStorage.setItem('ys_seen', '1'); track('first-visit'); } } catch (e) { /* private mode */ }
/* PEOPLE ACTIVE TODAY (2026-12-17, owner approved; ops/growth.md 12-15).
 * First visits alone cannot say how many people use YardScout on a day, so
 * each device sends one anonymous 'active' per local calendar day: when the
 * app or page opens, and again when it comes back to the foreground on a new
 * day (an app left open overnight still counts). The only thing kept is the
 * last day sent (localStorage ys_active_day, "YYYY-MM-DD"); no id, no hash,
 * no counter, and the day itself is never sent (the API stamps its own).
 * Storage that throws (private mode): this page load's memory decides, so
 * at most one per page load and day, never one per foreground. */
const ACTIVE_DAY_KEY = 'ys_active_day';
let _activeDayMem = '';
// localDayStr (the local YYYY-MM-DD) is the one under NEW SINCE YOUR LAST VISIT.
function trackActive(now) {
  try {
    const day = localDayStr(now || new Date());
    if (_activeDayMem === day) return false;
    let stored = null;
    try { stored = localStorage.getItem(ACTIVE_DAY_KEY); } catch (e) { stored = null; }
    _activeDayMem = day;
    if (stored === day) return false;
    try { localStorage.setItem(ACTIVE_DAY_KEY, day); } catch (e) { /* private mode: memory only */ }
    track('active');
    return true;
  } catch (e) { return false; }
}
trackActive();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') trackActive();
});
// Capacitor fires 'resume' on app foreground (see refreshIfStale below).
document.addEventListener('resume', () => trackActive());
if (GOATCOUNTER_CODE) {
  window.goatcounter = { endpoint: 'https://' + GOATCOUNTER_CODE + '.goatcounter.com/count' };
  const gcScript = document.createElement('script');
  gcScript.async = true;
  gcScript.src = 'https://gc.zgo.at/count.js';
  document.head.appendChild(gcScript);
}
/* ===== YARD PRICING MAPS =====
 * One map per chain, each built ONLY from that chain's published price list.
 * pypPricing / papPricing are keyed by yard display name (prices differ per yard).
 * There is deliberately NO estimated-cost fallback: if a part isn't on the
 * yard's own price list, we show "check yard price list" instead of a guess. */
let pnpPricing = {};
let tapPricing = {};
let utpapPricing = {};
let pypPricing = {};   // { "Pick Your Part - Orlando": { "HEADLIGHT": {price, core}, ... } }
let papPricing = {};   // { "Pull-A-Part - Charlotte": { "BRAKE CALIPER": {price, core}, ... } }
let wapPricing = {};   // { "Wrench-A-Part - Austin": { "ALTERNATOR": {price, core}, ... } } (per yard)
let upullrPricing = {}; // U-Pull-R Parts: one chain-wide flat-rate list, keyed by description
let fenixPricing = {};  // { "Fenix U-Pull - Elmira": { "ALTERNATOR": {price, core}, ... } } (per yard)
let harrysPricing = {}; // Harry's U-Pull-It: one chain-wide list, keyed by description
let indyPricing = {};   // Indy-U-Pull-It (Indianapolis): one yard-wide list, keyed by description
let upullitnePricing = {}; // U-Pull-It (Des Moines IA / Omaha / Lincoln NE): one chain-wide list
let rupertsPricing = {};   // Rupert's U-Pull-It (Fredericksburg VA): one yard-wide list
let pnsPricing = {};       // Pull-N-Save (UT/AZ/CA): one chain-wide list
let partsgalorePricing = {}; // Parts Galore (Detroit MI): one yard-wide list
let chesterfieldPricing = {}; // Chesterfield Auto Parts (Richmond metro VA): one chain-wide list
let acePricing = {};       // Ace Pick-A-Part (Jacksonville FL): one yard-wide list
let sturtevantPricing = {}; // Sturtevant Auto (Sturtevant WI): one yard-wide list
let nvpapPricing = {};     // Nevada Pic-A-Part (Las Vegas/Henderson NV): one chain-wide list
let barrysPricing = {};    // Barry's U Pull It (Mobile AL): one yard-wide list
let budgetPricing = {};    // Budget U-Pull-It (FL): per-yard lists keyed by location (WG and Bartow differ)
let p195Pricing = {};      // 195 Used Auto Parts (Killeen TX): one yard-wide list
let mmupullitPricing = {}; // M&M U-Pull-It (Buffalo NY): one yard-wide list
let polkpickpayPricing = {}; // Polk County Pick and Pay (Lakeland FL): one yard-wide list
let chuckeddiesPricing = {}; // Chuck & Eddie's Self Service (Southington CT): one yard-wide list
let byotPricing = {};      // BYOT Auto Parts (TX): one chain-wide list
let wilbertsPricing = {};  // Wilbert's U-Pull-It (NY): one chain-wide list
let pnpsaPricing = {};     // San Antonio Pick-N-Pull (Independent, TX): one yard-wide list
let ryansPricing = {};     // Ryan's Pick-a-Part (Detroit MI): one yard-wide list
let usautoPricing = {};    // US Auto Supply (Sterling Heights MI): one yard-wide list
let upasPricing = {};      // U-Pull and Save (Pontiac MI): one yard-wide list
let ifipullPricing = {};   // Intermountain Auto iPull (Idaho Falls ID): one yard-wide list (2026-11-18)
let ssupullitPricing = {}; // S&S U-Pull-It (Lebanon MO): one yard-wide list (2026-11-18)

/* utpap = exact "Part Description" from utpap.com/1064Carpricelist.php (Ogden pricelist iframe on ogden-prices page)
 * pyp = exact "Description" from pyp.com per-location PriceList API
 * pap = exact "partname" from Pull-A-Part's per-location pricing API
 * wap = exact "name" from Wrench-A-Part's per-location price-list API (api.wrenchapart.com/price-list)
 * upullr = exact title from upullrparts.com/part-pricing/ (chain-wide flat-rate list)
 * bwg / bba = exact descriptions from Budget U-Pull-It's two FL yard lists
 *   (bwg: budgetupullit.com/used-car-part-prices/ for Winter Garden; bba:
 *   budgetupullit.s3softwaresolutions.com/partspricelist.aspx for Bartow).
 *   TWO columns because the yards publish genuinely different lists — only
 *   421 of ~660 part names are spelled identically across them.
 *
 * Matching: lowercase substring, LONGEST matching keyword wins (see
 * _lookupYardCostUncached), so specific keywords beat generic ones regardless
 * of table order. A chain column is omitted when that chain's published list
 * has no unambiguous item for the part — those stay "check yard price list"
 * honestly. An entry with a kw and no chain columns deliberately pins an
 * ambiguous part name to "unmapped" so a shorter generic keyword can't
 * mis-price it. */
const PART_KEYWORD_MAP = [
  // --- lighting ---
  { kw: 'hid headlight',       pnp: 'HEADLIGHT COMP',               tap: 'HEADLIGHT COMPOSITE', utpap: 'HEADLAMP W/ TURN SIG', pyp: 'HEADLIGHT', pap: 'HEADLIGHT LED OR HID LAMP ASSEMBLY W/BALLAST', wap: 'HEADLAMP COMP HID', upullr: 'HEADLAMP HID', bwg: 'HEADLIGHT COMPOSITE', bba: 'HEADLAMP COMPOSITE' },
  { kw: 'led headlight',       pnp: 'HEADLIGHT COMP',               tap: 'HEADLIGHT COMPOSITE', utpap: 'HEADLAMP W/ TURN SIG', pyp: 'HEADLIGHT', pap: 'HEADLIGHT LED OR HID LAMP ASSEMBLY W/BALLAST', wap: 'HEADLAMP COMP HID', upullr: 'HEADLAMP HID', bwg: 'HEADLIGHT COMPOSITE', bba: 'HEADLAMP COMPOSITE' },
  { kw: 'headlight',           pnp: 'HEADLIGHT COMP',               tap: 'HEADLIGHT COMPOSITE', utpap: 'HEADLAMP W/ TURN SIG', pyp: 'HEADLIGHT', pap: 'HEADLIGHT ASSEMBLY (NON-HID/BALLAST)', wap: 'HEADLAMP COMPOSITE NO HID', upullr: 'HEADLAMP', bwg: 'HEADLIGHT COMPOSITE', bba: 'HEADLAMP COMPOSITE' },
  { kw: 'headlamp',            pnp: 'HEADLIGHT COMP',               tap: 'HEADLIGHT COMPOSITE', utpap: 'HEADLAMP W/ TURN SIG', pyp: 'HEADLIGHT', pap: 'HEADLIGHT ASSEMBLY (NON-HID/BALLAST)', wap: 'HEADLAMP COMPOSITE NO HID', upullr: 'HEADLAMP', bwg: 'HEADLIGHT COMPOSITE', bba: 'HEADLAMP COMPOSITE' },
  { kw: 'tail light',          pnp: 'TAILLIGHT ASSY',               tap: 'TAIL LIGHT ASSY ANY', utpap: 'TAIL LIGHT ASSY LRG', pyp: 'TAILLIGHT (QUARTER MOUNTED)', pap: 'TAILLIGHT ASSEMBLY - SINGLE SIDE', wap: 'TAIL LIGHT SMALL', upullr: 'TAILLIGHT', bwg: 'TAIL LIGHT ASSY', bba: 'TAIL LIGHT ASSY' },
  { kw: 'taillight',           pnp: 'TAILLIGHT ASSY',               tap: 'TAIL LIGHT ASSY ANY', utpap: 'TAIL LIGHT ASSY LRG', pyp: 'TAILLIGHT (QUARTER MOUNTED)', pap: 'TAILLIGHT ASSEMBLY - SINGLE SIDE', wap: 'TAIL LIGHT SMALL', upullr: 'TAILLIGHT', bwg: 'TAIL LIGHT ASSY', bba: 'TAIL LIGHT ASSY' },
  { kw: 'fog light',           pnp: 'FOG LAMPS EACH',               tap: 'HEADLIGHT COMP BULB', utpap: 'FOG LIGHT', pyp: 'FRONT LAMP (FOG/PARKING/TURN/MARKER)', pap: 'FOG LAMP (EACH)', wap: 'FOG LIGHT', upullr: 'FOG LIGHT', bwg: 'FOG LIGHT', bba: 'FOG LIGHT' },
  { kw: 'fog lamp',            pnp: 'FOG LAMPS EACH',               tap: 'HEADLIGHT COMP BULB', utpap: 'FOG LIGHT', pyp: 'FRONT LAMP (FOG/PARKING/TURN/MARKER)', pap: 'FOG LAMP (EACH)', wap: 'FOG LIGHT', upullr: 'FOG LIGHT', bwg: 'FOG LIGHT', bba: 'FOG LIGHT' },
  // --- seats ---
  { kw: 'recaro seat',         pnp: 'SEAT-BUCK(EA)W/TRK (PWR)',     tap: 'BUCKET SEAT POWER', utpap: 'BUCKET SEAT ELCTRIC', pyp: 'SEAT WITH AIR BAG FRONT', pap: 'SEAT, BUCKET W/ POWER TRACK (LEATHER)', upullr: 'SEATS BUCKET', bwg: 'SEAT BUCKET', bba: 'BUCKET SEAT' },
  { kw: 'stow-n-go 2nd',      pnp: 'SEAT-BUCK(EA)W/TRK (MAN)',     tap: 'BUCKET SEAT', utpap: 'BUCKET SEAT ELCTRIC', pyp: 'SEAT NO AIR BAG FRONT', pap: 'SEAT, BUCKET W/ MANUAL TRACK', upullr: 'SEATS BUCKET', bwg: 'SEAT BUCKET', bba: 'BUCKET SEAT' },
  { kw: 'stow-n-go 3rd',      pnp: 'SEAT-REAR (EA)',               tap: 'SEAT SECTION', utpap: 'BENCH SEAT ELECTRIC', pyp: 'SEAT REAR', pap: 'SEAT, BENCH/3RD ROW MANUAL TRACK', wap: 'BENCH SEAT', upullr: 'SEATS BENCH', bwg: 'SEATREAR (VAN)', bba: 'SEAT SECTION' },
  { kw: 'stow-n-go',          pnp: 'SEAT-BUCK(EA)W/TRK (MAN)',     tap: 'BUCKET SEAT', utpap: 'BUCKET SEAT ELCTRIC', pyp: 'SEAT NO AIR BAG FRONT', pap: 'SEAT, BUCKET W/ MANUAL TRACK', upullr: 'SEATS BUCKET', bwg: 'SEAT BUCKET', bba: 'BUCKET SEAT' },
  { kw: '3rd row seat',        pnp: 'SEAT-REAR (EA)',               tap: 'SEAT SECTION', utpap: 'BENCH SEAT ELECTRIC', pyp: 'SEAT THIRD ROW', pap: 'SEAT, BENCH/3RD ROW MANUAL TRACK', wap: 'BENCH SEAT', upullr: 'SEATS BENCH', bwg: 'SEATREAR (VAN)', bba: 'SEAT SECTION' },
  { kw: 'rear seat',           pnp: 'SEAT-REAR (EA)',               tap: 'SEAT SECTION', utpap: 'BENCH SEAT ELECTRIC', pyp: 'SEAT REAR', pap: 'SEAT, REAR - EACH SECTION (CLOTH)', wap: 'BENCH SEAT', upullr: 'SEAT RR SECTION-CAR', bwg: 'SEATREAR (CAR) EA', bba: 'SEAT REAR. (CAR) EA' },
  { kw: 'bench seat',          pnp: 'SEAT-BENCH W/TRK',             tap: 'SEAT BENCH', utpap: 'BENCH SEAT ELECTRIC', pyp: 'SEAT REAR', pap: 'SEAT, BENCH W/ POWER TRACK (LEATHER)', wap: 'BENCH SEAT', upullr: 'SEATS BENCH', bwg: 'BENCH SEAT', bba: 'BENCH SEAT' },
  { kw: 'bench',               pnp: 'SEAT-BENCH W/TRK',             tap: 'SEAT BENCH', utpap: 'BENCH SEAT MANUAL', pyp: 'SEAT REAR', pap: 'SEAT, BENCH/3RD ROW MANUAL TRACK', wap: 'BENCH SEAT', upullr: 'SEATS BENCH', bwg: 'BENCH SEAT', bba: 'BENCH SEAT' },
  { kw: 'bucket seat',         pnp: 'SEAT-BUCK(EA)W/TRK (PWR)',     tap: 'BUCKET SEAT POWER', utpap: 'BUCKET SEAT ELCTRIC', pyp: 'SEAT WITH AIR BAG FRONT', pap: 'SEAT, BUCKET W/ POWER TRACK (LEATHER)', upullr: 'SEATS BUCKET', bwg: 'SEAT BUCKET', bba: 'BUCKET SEAT' },
  { kw: 'seat',                pnp: 'SEAT-BUCK(EA)W/TRK (PWR)',     tap: 'BUCKET SEAT POWER', utpap: 'BUCKET SEAT ELCTRIC', pyp: 'SEAT WITH AIR BAG FRONT', pap: 'SEAT, BUCKET W/ POWER TRACK (LEATHER)', upullr: 'SEATS BUCKET', bwg: 'SEAT BUCKET', bba: 'BUCKET SEAT' },
  { kw: 'track',               pnp: 'SEAT TRACK ELEC W/MOTOR (EA)', tap: 'SEAT TRACKSET+MOTOR', utpap: 'SEAT TRACK ELECTRIC', pyp: 'SEAT TRACK, (ELECTRIC)', pap: 'SEAT TRACK, ELECTRIC W/MOTOR', wap: 'SEAT TRACK ELECTRIC', upullr: 'SEAT TRACK-ELECTRIC', bwg: 'SEAT TRK W/O MOTOR', bba: 'SEAT TRACK' },
  // --- gauges / clusters ---
  { kw: 'digital dash',        pnp: 'INSTRUMENT CLUSTER ASSY',      tap: 'INSTRUMENT CLUSTER', utpap: 'INSTRUMENT CLUSTER', pyp: 'INSTRUMENT CLUSTER', pap: 'INSTRUMENT CLUSTER ASSEMBLY', wap: 'INSTRUMENT CLUSTER DIGITAL', upullr: 'INSTRUMENT CLUSTER', bwg: 'INSTRUMENT CLUSTER', bba: 'INSTRUMENT CLUSTER' },
  { kw: 'digital cluster',     pnp: 'INSTRUMENT CLUSTER ASSY',      tap: 'INSTRUMENT CLUSTER', utpap: 'INSTRUMENT CLUSTER', pyp: 'INSTRUMENT CLUSTER', pap: 'INSTRUMENT CLUSTER ASSEMBLY', wap: 'INSTRUMENT CLUSTER DIGITAL', upullr: 'INSTRUMENT CLUSTER', bwg: 'INSTRUMENT CLUSTER', bba: 'INSTRUMENT CLUSTER' },
  { kw: 'cluster',             pnp: 'INSTRUMENT CLUSTER ASSY',      tap: 'INSTRUMENT CLUSTER', utpap: 'INSTRUMENT CLUSTER', pyp: 'INSTRUMENT CLUSTER', pap: 'INSTRUMENT CLUSTER ASSEMBLY', wap: 'INSTRUMENT CLUSTER ANALOG', upullr: 'INSTRUMENT CLUSTER', bwg: 'INSTRUMENT CLUSTER', bba: 'INSTRUMENT CLUSTER' },
  { kw: 'speedometer',         pnp: 'SPEEDOMETER OR TACHOMETER',    tap: 'GAUGE SINGLE', utpap: 'SPEEDOMETER', pyp: 'GAUGES', pap: 'SPEEDOMETER OR TACHOMETER', upullr: 'GAUGE SINGLE', bwg: 'SPEEDOMETER', bba: 'SPEEDOMETER' },
  { kw: 'gauge',               pnp: 'CLOCK/ SMALL GAUGES EACH',     tap: 'GAUGE SINGLE', utpap: 'GAUGE SINGLE', pyp: 'GAUGES', pap: 'CLOCK OR SMALL GAUGES (EACH)', wap: 'GAUGE (SINGLE/MISC)', upullr: 'GAUGE SINGLE', bwg: 'GAUGE SINGLE', bba: 'GAUGE SINGLE' },
  // --- charging / hybrid ---
  { kw: 'alternator',          pnp: 'ALTERNATOR',                   tap: 'ALTERNATOR', utpap: 'ALTERNATOR', pyp: 'ALTERNATOR', pap: 'ALTERNATOR (NON HYBRID)', wap: 'ALTERNATOR', upullr: 'ALTERNATOR', bwg: 'ALTERNATOR', bba: 'ALTERNATOR' },
  // Chains listed only where the exact row name is verified on the yard's
  // published list (spec §6.1) — unverified chains fall through honestly.
  { kw: 'starter',             pnp: 'STARTER',                      tap: 'STARTER', utpap: 'STARTER', upullr: 'STARTER' },
  { kw: 'climate control',     pnp: 'HEATER CONTROL PANEL(MAN)' },
  { kw: 'heater control',      pnp: 'HEATER CONTROL PANEL(MAN)' },
  { kw: 'tow mirror',          utpap: 'TOW MIRRORS' },
  { kw: 'hybrid battery',      pnp: 'BATTERY HYBRID/ELECTRICAL',    pyp: 'BATTERY (HYBRID BATTERY)', pap: 'HYBRID BATTERY ANY', wap: 'HYBRID BATTERY' },
  { kw: 'battery cells',       pnp: 'BATTERY HYBRID/ELECTRICAL',    pyp: 'BATTERY (HYBRID BATTERY)', pap: 'HYBRID BATTERY ANY', wap: 'HYBRID BATTERY' },
  { kw: 'inverter pump',       pnp: 'WATER PUMP',                   tap: 'WATER PUMP (ELECTRIC', utpap: 'WATER PUMP', pyp: 'WATER PUMP', pap: 'AUXILIARY WATER PUMP', wap: 'WATER PUMP', upullr: 'WATER PUMP', bwg: 'WATER PUMP', bba: 'WATER PUMP' },
  { kw: 'dc-dc',               pnp: 'POWER VOLTAGE INVERTER',       pyp: 'DC CONVERTER (HYBRID/ELECTRIC)', pap: 'HYBRID POWER CONTROL MODULE/INVERTER', wap: 'INVERTER HYBRID', upullr: 'HYBRID INVERTER/CONV', bwg: 'HYBRID INVERTER' },
  { kw: 'dc converter',        pnp: 'POWER VOLTAGE INVERTER',       pyp: 'DC CONVERTER (HYBRID/ELECTRIC)', pap: 'HYBRID POWER CONTROL MODULE/INVERTER', wap: 'INVERTER HYBRID', upullr: 'HYBRID INVERTER/CONV', bwg: 'HYBRID INVERTER' },
  { kw: 'inverter',            pnp: 'POWER VOLTAGE INVERTER',       pyp: 'DC CONVERTER (HYBRID/ELECTRIC)', pap: 'HYBRID POWER CONTROL MODULE/INVERTER', wap: 'INVERTER HYBRID', upullr: 'HYBRID INVERTER/CONV', bwg: 'HYBRID INVERTER' },
  // --- audio / infotainment ---
  { kw: 'amplifier',           pnp: 'AMPLIFIER / EQ - AUDIO',      tap: 'AMPLIFIER', utpap: 'AMPLIFIER', pyp: 'AMPLIFIER', pap: 'AMPLIFIER', wap: 'AMPLIFIER OEM', upullr: 'AMPLIFIER/EQUALIZER', bwg: 'AMPLIFIER' },
  { kw: 'amp',                 pnp: 'AMPLIFIER / EQ - AUDIO',      tap: 'AMPLIFIER', utpap: 'AMPLIFIER', pyp: 'AMPLIFIER', pap: 'AMPLIFIER', wap: 'AMPLIFIER OEM', upullr: 'AMPLIFIER/EQUALIZER', bwg: 'AMPLIFIER' },
  { kw: 'audio',               pnp: 'AMPLIFIER / EQ - AUDIO',      tap: 'AMPLIFIER', utpap: 'AMPLIFIER', pyp: 'AMPLIFIER', pap: 'AMPLIFIER', wap: 'AMPLIFIER OEM', upullr: 'AMPLIFIER/EQUALIZER', bwg: 'AMPLIFIER' },
  { kw: 'bose',                pnp: 'AMPLIFIER / EQ - AUDIO',      tap: 'AMPLIFIER', utpap: 'AMPLIFIER', pyp: 'AMPLIFIER', pap: 'AMPLIFIER', wap: 'AMPLIFIER OEM', upullr: 'AMPLIFIER/EQUALIZER', bwg: 'AMPLIFIER' },
  { kw: 'harman',              pnp: 'AMPLIFIER / EQ - AUDIO',      tap: 'AMPLIFIER', utpap: 'AMPLIFIER', pyp: 'AMPLIFIER', pap: 'AMPLIFIER', wap: 'AMPLIFIER OEM', upullr: 'AMPLIFIER/EQUALIZER', bwg: 'AMPLIFIER' },
  { kw: 'jbl',                 pnp: 'AMPLIFIER / EQ - AUDIO',      tap: 'AMPLIFIER', utpap: 'AMPLIFIER', pyp: 'AMPLIFIER', pap: 'AMPLIFIER', wap: 'AMPLIFIER OEM', upullr: 'AMPLIFIER/EQUALIZER', bwg: 'AMPLIFIER' },
  { kw: 'logic7',              pnp: 'AMPLIFIER / EQ - AUDIO',      tap: 'AMPLIFIER', utpap: 'AMPLIFIER', pyp: 'AMPLIFIER', pap: 'AMPLIFIER', wap: 'AMPLIFIER OEM', upullr: 'AMPLIFIER/EQUALIZER', bwg: 'AMPLIFIER' },
  { kw: 'b&o',                 pnp: 'AMPLIFIER / EQ - AUDIO',      tap: 'AMPLIFIER', utpap: 'AMPLIFIER', pyp: 'AMPLIFIER', pap: 'AMPLIFIER', wap: 'AMPLIFIER OEM', upullr: 'AMPLIFIER/EQUALIZER', bwg: 'AMPLIFIER' },
  { kw: 'bang & olufsen',      pnp: 'AMPLIFIER / EQ - AUDIO',      tap: 'AMPLIFIER', utpap: 'AMPLIFIER', pyp: 'AMPLIFIER', pap: 'AMPLIFIER', wap: 'AMPLIFIER OEM', upullr: 'AMPLIFIER/EQUALIZER', bwg: 'AMPLIFIER' },
  { kw: 'speaker',             pnp: 'SPEAKER EACH',                 tap: 'SPEAKER', utpap: 'RADIO SPEAKER', pyp: 'RADIO SPEAKER', pap: 'SPEAKER (ANY)', wap: 'SPEAKER 0-5.9"', upullr: 'SPEAKER', bwg: 'SPEAKER OEM EA.', bba: 'SPEAKER OEM EA' },
  { kw: 'heads-up display',    pnp: 'LRG MULTIFUNCT DISPLAY',       tap: 'DIGITAL DISPLAY SCRN', utpap: 'TOUCH SCREEN RDO DBL', pyp: 'GPS TV SCREEN', pap: 'RADIO W/NAV DISPLAY', wap: 'RADIO (SCREEN)', upullr: 'INFORMATION SCREEN', bwg: 'NAV SCREEN', bba: 'RADIO-DVD/SCREEN' },
  { kw: 'touchscreen',         pnp: 'LRG MULTIFUNCT DISPLAY',       tap: 'DIGITAL DISPLAY SCRN', utpap: 'TOUCH SCREEN RDO DBL', pyp: 'GPS TV SCREEN', pap: 'RADIO W/NAV DISPLAY', wap: 'RADIO (SCREEN)', upullr: 'INFORMATION SCREEN', bwg: 'NAV SCREEN', bba: 'RADIO-DVD/SCREEN' },
  { kw: 'infotainment',        pnp: 'LRG MULTIFUNCT DISPLAY',       tap: 'DIGITAL DISPLAY SCRN', utpap: 'TOUCH SCREEN RDO DBL', pyp: 'GPS TV SCREEN', pap: 'RADIO W/NAV DISPLAY', wap: 'RADIO (SCREEN)', upullr: 'INFORMATION SCREEN', bwg: 'NAV SCREEN', bba: 'RADIO-DVD/SCREEN' },
  { kw: 'navigation',          pnp: 'LRG MULTIFUNCT DISPLAY',       tap: 'NAVIGATION UNIT', utpap: 'TOUCH SCREEN RDO DBL', pyp: 'GPS TV SCREEN', pap: 'RADIO W/NAV DISPLAY', wap: 'RADIO (SCREEN)', upullr: 'NAVIGATION UNIT', bwg: 'NAV SCREEN', bba: 'RADIO-DVD/SCREEN' },
  { kw: 'display',             pnp: 'LRG MULTIFUNCT DISPLAY',       tap: 'DIGITAL DISPLAY SCRN', utpap: 'TOUCH SCREEN RDO DBL', pyp: 'GPS TV SCREEN', pap: 'RADIO W/NAV DISPLAY', wap: 'RADIO (SCREEN)', upullr: 'INFORMATION SCREEN', bwg: 'NAV SCREEN', bba: 'RADIO-DVD/SCREEN' },
  { kw: 'sync',                pnp: 'LRG MULTIFUNCT DISPLAY',       tap: 'DIGITAL DISPLAY SCRN', utpap: 'TOUCH SCREEN RDO DBL', pyp: 'GPS TV SCREEN', pap: 'RADIO W/NAV DISPLAY', wap: 'RADIO (SCREEN)', upullr: 'INFORMATION SCREEN', bwg: 'NAV SCREEN', bba: 'RADIO-DVD/SCREEN' },
  { kw: 'myford',              pnp: 'LRG MULTIFUNCT DISPLAY',       tap: 'DIGITAL DISPLAY SCRN', utpap: 'TOUCH SCREEN RDO DBL', pyp: 'GPS TV SCREEN', pap: 'RADIO W/NAV DISPLAY', wap: 'RADIO (SCREEN)', upullr: 'INFORMATION SCREEN', bwg: 'NAV SCREEN', bba: 'RADIO-DVD/SCREEN' },
  { kw: 'mmi',                 pnp: 'LRG MULTIFUNCT DISPLAY',       tap: 'DIGITAL DISPLAY SCRN', utpap: 'TOUCH SCREEN RDO DBL', pyp: 'GPS TV SCREEN', pap: 'RADIO W/NAV DISPLAY', wap: 'RADIO (SCREEN)', upullr: 'INFORMATION SCREEN', bwg: 'NAV SCREEN', bba: 'RADIO-DVD/SCREEN' },
  { kw: 'head unit',           pnp: 'RADIO',                        tap: 'RADIO', utpap: 'RADIO CD PLAYER', pyp: 'RADIO WITH DISPLAY', pap: 'RADIO  - W/CD OR MEDIA PLAYER', wap: 'RADIO (NO SCREEN)', upullr: 'RADIO', bwg: 'RADIO', bba: 'RADIO-CD/CASS' },
  { kw: 'radio',               pnp: 'RADIO',                        tap: 'RADIO', utpap: 'RADIO CD PLAYER', pyp: 'RADIO WITH DISPLAY', pap: 'RADIO  - W/CD OR MEDIA PLAYER', wap: 'RADIO (NO SCREEN)', upullr: 'RADIO', bwg: 'RADIO', bba: 'RADIO-CD/CASS' },
  { kw: 'entertainment',       pnp: 'LRG MULTIFUNCT DISPLAY',      tap: 'DVD PLAYER', utpap: 'RADIO CD PLAYER', pyp: 'GPS TV SCREEN', pap: 'VIDEO SCREEN', wap: 'HEADREST SCREEN', upullr: 'MEDIA PLAYER', bwg: 'DVD SCREEN', bba: 'RADIO-DVD/SCREEN' },
  { kw: 'dvd',                 pnp: 'LRG MULTIFUNCT DISPLAY',      tap: 'DVD PLAYER', utpap: 'RADIO CD PLAYER', pyp: 'GPS TV SCREEN', pap: 'VIDEO SCREEN', wap: 'HEADREST SCREEN', upullr: 'MEDIA PLAYER', bwg: 'DVD SCREEN', bba: 'RADIO-DVD/SCREEN' },
  // --- body / exterior ---
  { kw: 'front bumper',        pnp: 'BUMPER COMP',                  tap: 'BUMPR CVER W/RENFORC', utpap: 'BUMPER', pyp: 'FRONT BUMPER (STEEL)', pap: 'BUMPER COVER ASSEMBLY', wap: 'BUMPER ASSEMBLY FRONT CAR', upullr: 'BUMPER (BARE)', bwg: 'BUMPER', bba: 'BUMPER' },
  { kw: 'bumper cover',        pnp: 'BUMPER COVER (PLAST/RUBR)',    tap: 'BUMPER COVER', utpap: 'BUMPER', pyp: 'BUMPER COVER, FRONT', pap: 'BUMPER COVER', wap: 'BUMPER COVER FRONT (BARE)', upullr: 'BUMPER (BARE)', bwg: 'BUMPER COVER', bba: 'BUMPER COVER' },
  { kw: 'bumper',              pnp: 'BUMPER COMP',                  tap: 'BUMPR CVER W/RENFORC', utpap: 'BUMPER', pyp: 'FRONT BUMPER (STEEL)', pap: 'BUMPER STEEL OR ALUMINUM', wap: 'BUMPER ASSEMBLY FRONT CAR', upullr: 'BUMPER (BARE)', bwg: 'BUMPER', bba: 'BUMPER' },
  { kw: 'tailgate',            pnp: 'GATE-PU/VAN',                  tap: 'TAIL GATE', utpap: 'TAIL GATE/ ENDGATE', pyp: 'DECKLID/TAILGATE (BARE)', pap: 'TRUCK GATE FOR BED', wap: 'TAILGATE BARE', upullr: 'TAIL GATE-TRUCK', bwg: 'TAILGATE W/O GLASS', bba: 'TAIL GATE' },
  { kw: 'rear gate',           pnp: 'GATE-PU/VAN',                  tap: 'TAIL GATE W/ GLASS', utpap: 'TAILGATE W/ GLASS', pyp: 'DECKLID/TAILGATE (BARE)', pap: 'TRUCK GATE FOR BED', wap: 'TAILGATE BARE', upullr: 'TAIL GATE-SUV/VAN', bwg: 'TAIL GATE W/ GLASS', bba: 'TAIL GATE W/ GLASS' },
  { kw: 'spoiler',             pnp: 'SPOILERS - BOLT ON (EA)',      tap: 'SPOILER', utpap: 'SPOILER', pyp: 'SPOILER REAR', pap: 'SPOILER - BOLT ON (EACH)', wap: 'SPOILER NO LIGHT', upullr: 'SPOILER', bwg: 'SPOILER', bba: 'SPOILER' },
  { kw: 'grille',              pnp: 'GRILL PLASTIC',               tap: 'GRILLE', utpap: 'GRILLE LRG', pyp: 'GRILLE', pap: 'GRILLE PLASTIC (BARE) - ANY', wap: 'GRILLE 19-48"', upullr: 'GRILLE', bwg: 'GRILLE', bba: 'GRILLE' },
  { kw: 'running board',       pnp: 'RUNNING BOARD',               tap: 'RUNNING BOARD (EACH)', utpap: 'RUNNING BOARD', pyp: 'RUNNING BOARD', pap: 'RUNNING BOARD (EACH)', wap: 'RUNNING BOARD NON-ELECTRIC', upullr: 'RUNNING BOARD', bwg: 'RUNNING BOARD', bba: 'RUNNING BOARD' },
  { kw: 'fender flare',        pnp: 'FENDER EXT/FLARE (FRT/RR)',   tap: 'FENDER TRIM/FLARES', utpap: 'FENDER EXTENSION', pyp: 'FENDER EXTENSION', pap: 'FENDER FLARE OR SKIRT', wap: 'FENDER TRIM/ FLARES', upullr: 'FENDER FLARE/TRIM', bwg: 'FENDER FLARE', bba: 'FENDER TRIM/FLARES' },
  { kw: 'mudflap',             pnp: 'MUD FLAP (EA)',               tap: 'MUDFLAP', utpap: 'MUD FLAP', pyp: 'MUD FLAP/SPLASH GUARD', pap: 'MUD FLAP OR SPLASH GUARD', bwg: 'MUD FLAP', bba: 'MUD FLAP' },
  { kw: 'emblem',              pnp: 'EMBLEM',                      tap: 'EMBLEM (ANY)', utpap: 'EMBLEM', pyp: 'EMBLEMS', pap: 'EMBLEM', wap: 'EMBLEM (SMALL)', upullr: 'EMBLEM (ANY)', bwg: 'EMBLEM *AS IS*', bba: 'EMBLEM (ANY)' },
  { kw: 'skid plate',          utpap: 'SKID PLATE',                 pyp: 'SKID PLATE', pap: 'SKID PLATE', wap: 'SKID PLATE', upullr: 'SKID PLATE' },
  { kw: 'mirror',              pnp: 'MIRROR-DOOR OUTSIDE(ELEC)',    tap: 'POWER MIRROR - DOOR', utpap: 'DOOR POWER MIRROR', pyp: 'MIRROR (SIDE VIEW)', pap: 'DOOR MIRROR, OUTSIDE ELECTRIC REMOTE', wap: 'DOOR MIRROR POWER REGULAR', upullr: 'MIRROR-DOOR', bwg: 'POWER MIRROR - DOOR', bba: 'POWER MIRROR - DOOR' },
  // --- racks / rails / towing ---
  { kw: 'roof rack',           pnp: 'LUGGAGE RACK',                tap: 'LUGGAGE RACK', utpap: 'LUGGAGE RACK', pyp: 'ROOF RACK ASSEMBLY', pap: 'LUGGAGE RACK', wap: 'LUGGAGE RACK', upullr: 'LUGGAGE/LADDER RACK', bwg: 'ROOF RACK', bba: 'ROOF RACK' },
  { kw: 'roof rail',           pnp: 'LUGGAGE RACK',                tap: 'LUGGAGE RACK', utpap: 'LUGGAGE RACK', pyp: 'ROOF RACK RAIL/ CROSS BAR (EACH)', pap: 'LUGGAGE RACK', wap: 'LUGGAGE RACK', upullr: 'LUGGAGE/LADDER RACK', bwg: 'ROOF RACK', bba: 'ROOF RACK' },
  { kw: 'crossbar',            pnp: 'LUGGAGE RACK',                tap: 'CARGO RACK', utpap: 'LUGGAGE RACK', pyp: 'ROOF RACK RAIL/ CROSS BAR (EACH)', pap: 'LUGGAGE RACK CROSS BAR', upullr: 'LUGGAGE RACH CROSS BAR', bwg: 'LUGGAGE RACK', bba: 'LUGGAGE RACK' },
  { kw: 'cargo rail',          tap: 'CARGO RACK',                   pap: 'TRUCK BED RAIL (EACH)' },
  { kw: 'cargo cover',         pyp: 'CARGO COVER',                  pap: 'CARGO COVER, SHADE TYPE', wap: 'CARGO COVER RETRACTABLE', upullr: 'CARGO COVER', bwg: 'CARGO COVER', bba: 'CARGO COVER' },
  { kw: 'spare tire cover',    pnp: 'SPARE TIRE COVER',             tap: 'SPARE TIRE COVER', utpap: 'SPARE TIRE COVER MET', pap: 'SPARE TIRE COVER', wap: 'FLOOR MAT/ SPARE TIRE COVER', upullr: 'SPARE TIRE COVER', bwg: 'SPARE CAS  COVERTRUN', bba: 'SPARE TIRE COVER' },
  { kw: 'hitch',               pnp: 'TRAILER HITCH W/O BALL',       tap: 'TRAILER HITCH', utpap: 'TRAILERHITCH RECEIVE', pyp: 'TRAILER HITCH', pap: 'TRAILER HITCH RECEIVER', wap: 'TRAILERHITCH RECEIVER', upullr: 'TRAILER HITCH', bwg: 'TRAILER HITCH FRAME', bba: 'TRAILER HITCH FRAME' },
  // --- glass / roofs ---
  { kw: 'panoramic sunroof',   pnp: 'SUN ROOF ASSY',               tap: 'SUNROOF ASSY+MOTOR', utpap: 'SUNROOF/T-TOP', pyp: 'ROOF GLASS PANORAMIC (FULL GLASS ROOF ASSEMBLY)', pap: 'TOP - SUNROOF FRAME WITH GLASS', wap: 'SUNROOF ASSEMBLY ELECTRIC', upullr: 'SUNROOF ASSEMBLY', bwg: 'SUN ROOF ELECTRIC CO', bba: 'SUN ROOF ELECTRIC CO' },
  { kw: 'panoramic',           pnp: 'SUN ROOF ASSY',               tap: 'SUNROOF ASSY+MOTOR', utpap: 'SUNROOF ASSY', pyp: 'ROOF GLASS PANORAMIC (FULL GLASS ROOF ASSEMBLY)', pap: 'TOP - SUNROOF FRAME WITH GLASS', wap: 'SUNROOF ASSEMBLY ELECTRIC', upullr: 'SUNROOF ASSEMBLY', bwg: 'SUN ROOF ELECTRIC CO', bba: 'SUN ROOF ELECTRIC CO' },
  { kw: 'sunroof motor',       pnp: 'SUN ROOF MOTOR',               pap: 'TOP MOTOR, SUNROOF' },
  { kw: 'panoramic roof motor', pnp: 'SUN ROOF MOTOR',              pap: 'TOP MOTOR, SUNROOF' },
  { kw: 'sunroof glass',       pyp: 'ROOF GLASS (SUN ROOF)',        pap: 'TOP - SUNROOF GLASS ONLY', wap: 'SUNROOF GLASS ONLY', upullr: 'SUNROOF GLASS ONLY', bwg: 'SUN ROOF GLASS', bba: 'SUN ROOF GLASS' },
  { kw: 'sunroof',             pnp: 'SUN ROOF ASSY',               tap: 'SUN ROOF ASSEMBLY', utpap: 'SUNROOF/T-TOP', pyp: 'ROOF GLASS (SUN ROOF)', pap: 'SUNROOF/COVER/SHADE ASSEMBLY W/MOTOR', wap: 'SUNROOF ASSEMBLY ELECTRIC', upullr: 'SUNROOF ASSEMBLY', bwg: 'SUN ROOF ELECTRIC CO', bba: 'SUN ROOF ELECTRIC CO' },
  { kw: 'targa',               pnp: 'T-TOP (EACH)',                 tap: 'SUNROOF/T-TOP', utpap: 'SUNROOF/T-TOP', pyp: 'ROOF GLASS (T-TOP)', pap: 'TOP, T-TOP (EACH)', upullr: 'T-TOPS', bwg: 'T. TOPS (EACH)', bba: 'T. TOPS (EACH)' },
  { kw: 't-top',               pnp: 'T-TOP (EACH)',                 tap: 'SUNROOF/T-TOP', utpap: 'SUNROOF/T-TOP', pyp: 'ROOF GLASS (T-TOP)', pap: 'TOP, T-TOP (EACH)', upullr: 'T-TOPS', bwg: 'T. TOPS (EACH)', bba: 'T. TOPS (EACH)' },
  { kw: 'hardtop motor',       pnp: 'TOP-CONVERTIBLE MOTOR',        utpap: 'CONVERTIBLE TOP MOTO', pyp: 'CONVERTIBLE TOP MOTOR', pap: 'TOP - CONVERTIBLE TOP MOTOR', wap: 'CONVERTIBLE TOP MOTOR', upullr: 'CONVERTIBLE TOP OR SLIDING DOOR MOTOR', bwg: 'CONV TOP PUMP', bba: 'CONV TOP PUMP' },
  { kw: 'roof motor',          pnp: 'TOP-CONVERTIBLE MOTOR',        utpap: 'CONVERTIBLE TOP MOTO', pyp: 'CONVERTIBLE TOP MOTOR', pap: 'TOP - CONVERTIBLE TOP MOTOR', wap: 'CONVERTIBLE TOP MOTOR', upullr: 'CONVERTIBLE TOP OR SLIDING DOOR MOTOR', bwg: 'CONV TOP PUMP', bba: 'CONV TOP PUMP' },
  { kw: 'convertible top motor', pnp: 'TOP-CONVERTIBLE MOTOR',      utpap: 'CONVERTIBLE TOP MOTO', pyp: 'CONVERTIBLE TOP MOTOR', pap: 'TOP - CONVERTIBLE TOP MOTOR', wap: 'CONVERTIBLE TOP MOTOR', upullr: 'CONVERTIBLE TOP OR SLIDING DOOR MOTOR', bwg: 'CONV TOP PUMP', bba: 'CONV TOP PUMP' },
  { kw: 'convertible top',     pnp: 'TOP-CONVERTIBLE (NO RAMS)',    tap: 'CONVERTIBLE TOP', utpap: 'CONVERTIBLE TOP CANV', pap: 'TOP - CONVERTIBLE (NO RAMS)', wap: 'CONVERTIBLE TOP ASSEMBLY', upullr: 'CONVERTIBLE TOP', bwg: 'CONVERTIBLE TOP CANV', bba: 'CONVERTIBLE TOP' },
  { kw: 'soft top',            pnp: 'TOP-CONVERTIBLE (NO RAMS)',    tap: 'CONVERTIBLE TOP', utpap: 'CONVERTIBLE TOP CANV', pap: 'TOP - CONVERTIBLE (NO RAMS)', wap: 'CONVERTIBLE TOP CLOTH ONLY', upullr: 'CONVERTIBLE TOP', bwg: 'CONVERTIBLE TOP CANV', bba: 'CONVERTIBLE TOP' },
  { kw: 'hardtop',             pap: 'HARDTOP W/O DOORS' },
  { kw: 'barn door',           pnp: 'GLASS DOOR (BARE)',            tap: 'DOOR GLASS', utpap: 'DOOR GLASS', pyp: 'GLASS DOOR REAR', pap: 'DOOR GLASS (BARE)', wap: 'DOOR GLASS TRUCK', upullr: 'BACK GLASS', bwg: 'DOOR GLASS', bba: 'DOOR GLASS' },
  { kw: 'dutch door',          pnp: 'GLASS DOOR (BARE)',            tap: 'DOOR GLASS', utpap: 'DOOR GLASS', pyp: 'GLASS DOOR REAR', pap: 'DOOR GLASS (BARE)', wap: 'DOOR GLASS TRUCK', upullr: 'BACK GLASS', bwg: 'DOOR GLASS', bba: 'DOOR GLASS' },
  { kw: 'midgate',             pnp: 'GLASS BACK (ONLY)',            tap: 'BACK GLASS (SOLID)', utpap: 'BACK GLASS', pyp: 'GLASS BACK', wap: 'BACK GLASS TRUCK', upullr: 'BACK GLASS', bwg: 'BACK GLASS', bba: 'BACK GLASS' },
  { kw: 'liftgate glass',      pnp: 'GLASS BACK (ONLY)',            tap: 'GLASS HATCH', utpap: 'GLASS HATCH', pyp: 'GLASS BACK', wap: 'BACK GLASS HATCH', upullr: 'BACK GLASS', bwg: 'GLASS HATCH', bba: 'GLASS HATCH' },
  { kw: 'hatch glass',         pnp: 'GLASS BACK (ONLY)',            tap: 'GLASS HATCH', utpap: 'GLASS HATCH', pyp: 'GLASS BACK', wap: 'BACK GLASS HATCH', upullr: 'BACK GLASS', bwg: 'GLASS HATCH', bba: 'GLASS HATCH' },
  // --- doors / windows ---
  { kw: 'sliding door motor',  pnp: 'DOOR/GATE MOTOR',             tap: 'SIDE DOOR SLIDE MTR', utpap: 'ELECTRIC MODULE', pyp: 'SLIDING DOOR MOTOR', pap: 'DOOR/HATCH MOTOR, (SLIDING VAN/SUV)', upullr: 'SLIDING DOOR MOTOR', bwg: 'ELEC MOTOR MISC', bba: 'ELEC MOTOR MISC' },
  { kw: 'door motor',          pnp: 'DOOR/GATE MOTOR',             tap: 'SIDE DOOR SLIDE MTR', utpap: 'ELECTRIC MODULE', pyp: 'SLIDING DOOR MOTOR', pap: 'DOOR/HATCH MOTOR, (SLIDING VAN/SUV)', upullr: 'SLIDING DOOR MOTOR', bwg: 'ELEC MOTOR MISC', bba: 'ELEC MOTOR MISC' },
  { kw: 'liftgate',            pnp: 'DOOR/GATE MOTOR',             tap: 'SIDE DOOR SLIDE MTR', utpap: 'TAIL GATE/ ENDGATE', pyp: 'DECKLID/TAILGATE (BARE)', pap: 'DOOR/HATCH MOTOR, (SLIDING VAN/SUV)', bwg: 'HATCH ASSM.', bba: 'HATCH NO GLASS' },
  { kw: 'window regulator',    pnp: 'WINDOW REGULATOR W/MOTOR',   tap: 'WINDOW REG W/MOTOR', utpap: 'WINDOW REGULATOR', pyp: 'WINDOW REGULATOR FRONT (ELECTRIC)', pap: 'WINDOW REGULATOR W/MOTOR', wap: 'WINDOW REGULATOR W/ MOTOR', upullr: 'WINDOW REGULATOR POWER', bwg: 'WINDOW REG W/ MOTOR', bba: 'REG AND MOTOR' },
  { kw: 'master switch',       pnp: 'SWITCH POWER WINDOW(MULTI)',   tap: 'SWITCH COMBO', utpap: 'WINDOW SWITCH MASTER', pyp: 'DOOR ELECTRICAL SWITCH (MULTI)', pap: 'SWITCH, POWER WINDOW (MULTIPLE) ONLY', wap: 'SWITCH, MASTER WINDOW', upullr: 'SWITCH-MULTI', bwg: 'WINDOW MASTER SW.', bba: 'WINDOW MASTER SWITCH' },
  { kw: 'window switch',       pnp: 'SWITCH POWER WINDOW(MULTI)',   tap: 'SWITCH COMBO', utpap: 'WINDOW SWITCH MASTER', pyp: 'DOOR ELECTRICAL SWITCH (MULTI)', pap: 'SWITCH, POWER WINDOW (MULTIPLE) ONLY', wap: 'SWITCH, MASTER WINDOW', upullr: 'SWITCH-MULTI', bwg: 'WINDOW MASTER SW.', bba: 'WINDOW MASTER SWITCH' },
  { kw: 'door panel',          pnp: 'DOOR TRIM PANEL',              tap: 'INT DOOR PANEL', utpap: 'INTERIOR DOOR PANEL', pyp: 'DOOR PANEL FRONT (BARE)', pap: 'INTERIOR TRIM PANEL (OVER 8IN LONG)', wap: 'TRIM LARGE 18"+', upullr: 'DOOR TRIM PANEL', bwg: 'DOOR PANEL W/O SWITC', bba: 'DOOR PANEL W/O SWITC' },
  // --- interior ---
  { kw: 'wood trim',           utpap: 'TRIM PANNEL',                pap: 'INTERIOR TRIM PANEL (OVER 8IN LONG)', wap: 'TRIM MEDIUM 9-18"', bwg: 'TRIM PANEL MEDIUM', bba: 'TRIM PANEL MEDIUM' },
  { kw: 'interior trim',       utpap: 'TRIM PANNEL',                pap: 'INTERIOR TRIM PANEL (OVER 8IN LONG)', wap: 'TRIM MEDIUM 9-18"', bwg: 'TRIM PANEL MEDIUM', bba: 'TRIM PANEL MEDIUM' },
  // ambiguous grab-bag names — pinned unmapped so shorter generic keywords
  // ('shifter', 'targa', ...) can't mis-price them
  { kw: 'chrome accessories' },
  { kw: 'whole car' },
  { kw: 'dash pad',            pnp: 'DASH PAD',                    tap: 'DASH PAD', utpap: 'DASH PAD', pyp: 'DASH PAD', pap: 'DASH PAD (OVER 24in LENGTH)', wap: 'DASH PAD', upullr: 'DASH PANEL OR PAD', bwg: 'DASH PAD', bba: 'DASH PAD' },
  { kw: 'console lid',         pnp: 'CONSOLE COVER',               tap: 'CONSOLE LID', utpap: 'CONSOLE LID', pyp: 'CENTER CONSOLE', pap: 'CONSOLE LID', wap: 'CONSOLE LID', upullr: 'CONSOLE LID', bwg: 'CONSOLE LID', bba: 'CONSOLE LID' },
  { kw: 'console',             pnp: 'CONSOLE',                     tap: 'CONSOLE (ANY)', utpap: 'CONSOLE BARE', pyp: 'CENTER CONSOLE', pap: 'CONSOLE (OVER 16in LENGTH)', wap: 'CONSOLE LG 17"+', upullr: 'CONSOLE (ANY)', bwg: 'CONSOLE', bba: 'CONSOLE (ANY)' },
  // --- drivetrain / shifters ---
  { kw: 'shift assembly',      pnp: 'TRANS FLOOR SHIFTER',          tap: 'SHIFTER LEVER ASSY', utpap: 'SHIFTER ARM MANUAL', pyp: 'SHIFT ASSEMBLY', pap: 'TRANSMISSION FLOOR SHIFTER', wap: 'SHIFTER LEVER ASSY', upullr: 'SHIFTER', bwg: 'SHIFTER ASSY', bba: 'SHIFTER ASSY' },
  { kw: 'shifter',             pnp: 'TRANS FLOOR SHIFTER',          tap: 'SHIFTER LEVER ASSY', utpap: 'SHIFTER ARM MANUAL', pyp: 'SHIFT ASSEMBLY', pap: 'TRANSMISSION FLOOR SHIFTER', wap: 'SHIFTER LEVER ASSY', upullr: 'SHIFTER', bwg: 'SHIFTER ASSY', bba: 'SHIFTER ASSY' },
  { kw: 'pedal',               pnp: 'PEDAL BRAKE/CLUTCH ASSY',      tap: 'PEDAL ASSY', utpap: 'CLUTCH PEDAL ASSY', pyp: 'BRAKE/CLUTCH PEDAL BOX', pap: 'PEDAL, BRAKE & CLUTCH ASSEMBLY', wap: 'PEDAL ASSEMBLY', upullr: 'PEDAL(ANY)', bwg: 'PEDAL ASSEMBLY', bba: 'PEDAL (EACH)' },
  { kw: 'transfer case shift motor', pnp: 'TRANSFER CASE MOTOR',    tap: 'TRANSFER CASE MOTOR', utpap: 'TRANSFERCAS ACTUATOR', pyp: 'TRANSFER CASE MOTOR', pap: '4 WHEEL DRIVE ACTUATOR VACUUM OR ELECTRIC', wap: 'TRANSFER CASE MOTOR', upullr: 'TRANSFER CASE SHIFT MOTOR' },
  { kw: 'transfer case motor', pnp: 'TRANSFER CASE MOTOR',         tap: 'TRANSFER CASE MOTOR', utpap: 'TRANSFERCAS ACTUATOR', pyp: 'TRANSFER CASE MOTOR', pap: '4 WHEEL DRIVE ACTUATOR VACUUM OR ELECTRIC', wap: 'TRANSFER CASE MOTOR', upullr: 'TRANSFER CASE SHIFT MOTOR' },
  { kw: 'awd transfer case',   pnp: 'TRANSFER CASE 4X4',           tap: 'TRANSFER CASE (4X4)', utpap: 'TRANSFER CASE ( 4X4)', pyp: 'TRANSFER CASE', pap: 'TRANSFER CASE, 4X4', wap: 'TRANSFER CASE ASSEMBLY', upullr: 'TRANSFER CASE ( 4X4)', bwg: 'TRANSFER CASE', bba: 'TRANSFER CASE ( 4X4)' },
  { kw: '4wd selector',        pnp: 'SWITCH MISC',                  tap: 'SWITCH SINGLE', utpap: 'ELECTRIC SWITCH', pyp: 'TRANSFER CASE SWITCH (4X4)', pap: 'SWITCH, MISC.', wap: 'SWITCH, SINGLE', upullr: 'SWITCH SINGLE', bwg: 'SWITCH SINGLE', bba: 'SWITCH SINGLE' },
  { kw: 'differential controller', pnp: 'CONTROL MODULE',           tap: 'MODULE', utpap: 'COMPUTER', pyp: 'CHASSIS CONTROL MODULE', pap: 'MODULE - BODY / CHASSIS / GATEWAY/ FUEL', wap: 'MODULE, BODY CONTROL', upullr: 'ELECT MODULE OTHER THAN ECM', bwg: 'OTHER-COMPUTER SMALL', bba: 'ELEC MODULE MED' },
  { kw: 'diff',                pnp: 'REAR END CARRIER ASSEMBLY',    tap: 'DIFFERENTIAL', utpap: 'AXLE CARRIER', pyp: 'CARRIER ASSEMBLY', pap: 'DIFFERENTIAL (FRONT, REAR OR 3RD MEMBER DROP-OUT)', wap: 'DIFFERENTIAL CARRIER W/ GEARS', upullr: 'DIFFERENTIAL CARRIER', bwg: 'REAR END CHUNK', bba: 'AXLE CARRIER' },
  { kw: 'plenum',              pnp: 'MANIFOLD INTAKE',              tap: 'INTAKE PLENUM', utpap: 'INTAKE MANIFOLD', pyp: 'INTAKE MANIFOLD', pap: 'INTAKE PLENUM, UPPER', wap: 'INTAKE MANIFOLD OEM', upullr: 'INTAKE/EXH MANIFOLD', bwg: 'INTAKE MANIFOLD', bba: 'INTAKE MANIFOLD' },
  { kw: 'intake',              pnp: 'MANIFOLD INTAKE',              tap: 'INTAKE MANIFOLD', utpap: 'INTAKE MANIFOLD', pyp: 'INTAKE MANIFOLD', wap: 'INTAKE MANIFOLD OEM', upullr: 'INTAKE/EXH MANIFOLD', bwg: 'INTAKE MANIFOLD', bba: 'INTAKE MANIFOLD' },
  { kw: 'intercooler',         pnp: 'INTERCOOLER',                  tap: 'TURBO INTERCOOLER', utpap: 'TURBO INNER COOLER', pyp: 'INTERCOOLER', pap: 'TURBO INTERCOOLER', wap: 'INTERCOOLER', upullr: 'TURBO INTER COOLER', bwg: 'INTERCOOLER', bba: 'INTERCOOLER' },
  // --- suspension ---
  { kw: 'suspension compressor', pnp: "AIR COMPRESSOR(AIR SUSP'N)", utpap: 'AIR SHOCK PUMP', pyp: 'SUSPENSION COMPRESSOR/PUMP', pap: 'AIR COMPRESSOR (AIR SUSPENSION)', upullr: 'AIR RIDE PUMP', bwg: 'AIR RIDE PUMP', bba: 'AIR RIDE PUMP' },
  { kw: 'air suspension',      pnp: "AIR COMPRESSOR(AIR SUSP'N)", utpap: 'AIR SHOCK PUMP', pyp: 'SUSPENSION COMPRESSOR/PUMP', pap: 'AIR COMPRESSOR (AIR SUSPENSION)', upullr: 'AIR RIDE PUMP', bwg: 'AIR RIDE PUMP', bba: 'AIR RIDE PUMP' },
  { kw: 'air spring',          pyp: 'STRUT (AIR)',                  pap: 'SHOCK ABSORBER AIR OR AIRBAG TYPE', wap: 'SUSPENSION AIR BAG', upullr: 'STRUT-AIR BAG TYPE', bwg: 'AIR BAG SUSPENSION', bba: 'SHOCK (AIR)' },
  { kw: 'hood shock',          pnp: 'HATCH OR HOOD SHOCK',          tap: 'HOOD/TRUNK SHOCKS', utpap: 'SHOCK HOOD/LID', pap: 'HATCH OR HOOD SHOCK (MANUAL)', wap: 'HOOD SHOCK', upullr: 'GAS STRUTS', bwg: 'HOOD/HATCH STRUT', bba: 'HOOD/HATCH STRUT' },
  { kw: 'hatch shock',         pnp: 'HATCH OR HOOD SHOCK',          tap: 'HOOD/TRUNK SHOCKS', utpap: 'SHOCK HOOD/LID', pap: 'HATCH OR HOOD SHOCK (MANUAL)', wap: 'HATCH SHOCK', upullr: 'GAS STRUTS', bwg: 'HOOD/HATCH STRUT', bba: 'HOOD/HATCH STRUT' },
  { kw: 'air shock',           pnp: 'SHOCK ABSORBER',               tap: 'SHOCK', utpap: 'SHOCK', pyp: 'SHOCK ABSORBER', pap: 'SHOCK ABSORBER AIR OR AIRBAG TYPE', wap: 'AIR SHOCK ONLY', upullr: 'SHOCK', bwg: 'SHOCK (AIR)', bba: 'SHOCK (AIR)' },
  { kw: 'autoride',            pnp: 'SHOCK ABSORBER',               tap: 'SHOCK', utpap: 'SHOCK', pyp: 'SHOCK ABSORBER', pap: 'SHOCK ABSORBER AIR OR AIRBAG TYPE', wap: 'AIR SHOCK ONLY', upullr: 'SHOCK', bwg: 'SHOCK (AIR)', bba: 'SHOCK (AIR)' },
  { kw: 'shock',               pnp: 'SHOCK ABSORBER',               tap: 'SHOCK', utpap: 'SHOCK', pyp: 'SHOCK ABSORBER', pap: 'SHOCK ABSORBER (REGULAR)', wap: 'SHOCK ABSORBER NO SPRING', upullr: 'SHOCK', bwg: 'SHOCK', bba: 'SHOCK' },
  // --- wheels ---
  { kw: 'wheels (set',         pnp: 'WHEEL & TIRE CUSTOM SET 4',    utpap: 'PREMI WHEEL/TIRE SET', pyp: 'TIRE/WHEEL SET', bwg: 'CASING & RIM SET OF' },
  // --- brakes ---
  { kw: 'brembo',              pnp: 'BRAKE CALIPER',                tap: 'BRAKE CALIPER', utpap: 'BRAKE CALIPER 2-4 PI', pyp: 'BRAKE CALIPER', pap: 'BRAKE CALIPER', wap: 'CALIPER 4 PISTON', upullr: 'BRAKE CALIPER', bwg: 'BRAKE CALIPER', bba: 'BRAKE CALIPER' },
  { kw: 'brake caliper',       pnp: 'BRAKE CALIPER',                tap: 'BRAKE CALIPER', utpap: 'BRAKE CALIPER 2-4 PI', pyp: 'BRAKE CALIPER', pap: 'BRAKE CALIPER', wap: 'CALIPER 1 PISTON', upullr: 'BRAKE CALIPER', bwg: 'BRAKE CALIPER', bba: 'BRAKE CALIPER' },
  { kw: 'caliper',             pnp: 'BRAKE CALIPER',                tap: 'BRAKE CALIPER', utpap: 'BRAKE CALIPER 2-4 PI', pyp: 'BRAKE CALIPER', pap: 'BRAKE CALIPER', wap: 'CALIPER 1 PISTON', upullr: 'BRAKE CALIPER', bwg: 'BRAKE CALIPER', bba: 'BRAKE CALIPER' },
  // --- steering ---
  { kw: 'steering wheel',      pnp: 'STEERING WHEEL',               tap: 'STEERNG WHL W/SWITCH', utpap: 'STEERING WHEEL', pyp: 'STEERING WHEEL', pap: 'STEERING WHEEL', wap: 'STEERING WHEEL NO AIR BAG', upullr: 'STEERING WHEEL', bwg: 'STEERING WHEEL W/O', bba: 'STEERING WHEEL W/O' },
  // --- modules / electronics ---
  { kw: 'sliding door control', pnp: 'CONTROL MODULE',              tap: 'MODULE', utpap: 'COMPUTER', pyp: 'CHASSIS CONTROL MODULE', pap: 'MODULE - BODY / CHASSIS / GATEWAY/ FUEL', wap: 'MODULE, BODY CONTROL', upullr: 'ELECT MODULE OTHER THAN ECM', bwg: 'OTHER-COMPUTER SMALL', bba: 'ELEC MODULE MED' },
  { kw: 'control module',      pnp: 'CONTROL MODULE',              tap: 'MODULE', utpap: 'COMPUTER', pyp: 'CHASSIS CONTROL MODULE', pap: 'MODULE - BODY / CHASSIS / GATEWAY/ FUEL', wap: 'MODULE, BODY CONTROL', upullr: 'ELECT MODULE OTHER THAN ECM', bwg: 'OTHER-COMPUTER SMALL', bba: 'ELEC MODULE MED' },
  { kw: 'radar',               pnp: 'CONTROL MODULE',              tap: 'MODULE', utpap: 'COMPUTER', pyp: 'CHASSIS CONTROL MODULE', pap: 'MODULE - BODY / CHASSIS / GATEWAY/ FUEL', wap: 'MODULE, BODY CONTROL', upullr: 'ELECT MODULE OTHER THAN ECM', bwg: 'OTHER-COMPUTER SMALL', bba: 'ELEC MODULE MED' },
  { kw: 'camera',              pnp: 'CONTROL MODULE',              tap: 'REVERSE CAMERA', utpap: 'COMPUTER', pyp: 'SENSOR CAMERAS', pap: 'CAMERA, ON BOARD OR BACK UP', wap: 'CAMERA', upullr: 'BACKUP CAMERA' },
  { kw: 'module',              pnp: 'CONTROL MODULE',              tap: 'MODULE', utpap: 'COMPUTER', pyp: 'CHASSIS CONTROL MODULE', pap: 'MODULE - BODY / CHASSIS / GATEWAY/ FUEL', wap: 'MODULE, BODY CONTROL', upullr: 'ELECT MODULE OTHER THAN ECM', bwg: 'OTHER-COMPUTER SMALL', bba: 'ELEC MODULE MED' },
  { kw: 'wireless charging',   pnp: 'CONTROL MODULE',              tap: 'MODULE', utpap: 'ELECTRIC MODULE', pyp: 'CHASSIS CONTROL MODULE', pap: 'MODULE - BODY / CHASSIS / GATEWAY/ FUEL', wap: 'MODULE, BODY CONTROL', upullr: 'ELECT MODULE OTHER THAN ECM', bwg: 'OTHER-COMPUTER SMALL', bba: 'ELEC MODULE MED' },
  { kw: 'charging pad',        pnp: 'CONTROL MODULE',              tap: 'MODULE', utpap: 'ELECTRIC MODULE', pyp: 'CHASSIS CONTROL MODULE', pap: 'MODULE - BODY / CHASSIS / GATEWAY/ FUEL', wap: 'MODULE, BODY CONTROL', upullr: 'ELECT MODULE OTHER THAN ECM', bwg: 'OTHER-COMPUTER SMALL', bba: 'ELEC MODULE MED' },
  // --- misc ---
  { kw: 'cable',               tap: 'CABLE (ANY)',                  utpap: 'SHIFTER CABLE', pyp: 'CABLE', pap: 'CABLE - BRAKE/CLUTCH/SHIFTER/THROTTLE/RELEASE', wap: 'CABLE (MISCELLANEOUS)', upullr: 'MISC CABLES', bwg: 'CABLE', bba: 'CABLE (ANY)' },
  { kw: 'wiper motor',         pnp: 'WINDSHIELD WIPER MOTOR',      tap: 'WIPER MOTOR', utpap: 'WIPER MOTOR', pyp: 'ELECTRIC WIPER MOTOR, WINDSHIELD', pap: 'WINDSHIELD WIPER MOTOR', wap: 'WIPER MOTOR', upullr: 'ELECTRIC MOTORS', bwg: 'WIPER MOTOR', bba: 'WIPER MOTOR' },
  { kw: 'actuator',            pnp: 'ACUATOR (4X4)',               tap: 'ACTUATOR', utpap: 'TRANSFERCAS ACTUATOR', pyp: 'ACTUATOR', pap: 'ACTUATOR', wap: '4X4 ACTUATOR' },
  { kw: 'switch',              pnp: 'SWITCH MISC',                  tap: 'SWITCH SINGLE', utpap: 'ELECTRIC SWITCH', pap: 'SWITCH, MISC.', wap: 'SWITCH, SINGLE', upullr: 'SWITCH SINGLE', bwg: 'SWITCH SINGLE', bba: 'SWITCH SINGLE' },
];

/* Strict provenance: each chain's price list applies ONLY to that chain's own
 * yards, and there is no estimated fallback. Returns {cost:null, source:'none'}
 * whenever the yard's real price list doesn't cover the part — callers then
 * show "check yard price list" and compute value-only ranges. */
/* Memoized: called O(vehicles x parts) during sorting/rendering; the distinct
 * (part, location) pairs number only a few thousand. Cleared when price lists
 * finish loading so early misses don't stick. */
const _yardCostMemo = new Map();
function lookupYardCost(partName, location) {
  const memoKey = partName + '|' + (location || '');
  const hit = _yardCostMemo.get(memoKey);
  if (hit !== undefined) return hit;
  _pricingKick(location);   // lazy lists: a miss here loads the yard's file (see LAZY YARD PRICE LISTS)
  const result = _lookupYardCostUncached(partName, location);
  _yardCostMemo.set(memoKey, result);
  return result;
}

function _lookupYardCostUncached(partName, location) {
  const lower = partName.toLowerCase();
  const loc = (location || '').toLowerCase();
  let bestMatch = null;
  let bestLen = 0;
  for (const entry of PART_KEYWORD_MAP) {
    if (lower.includes(entry.kw) && entry.kw.length > bestLen) {
      bestMatch = entry;
      bestLen = entry.kw.length;
    }
  }
  const none = { cost: null, source: 'none', yardName: null };
  if (!bestMatch) return none;

  if (loc.startsWith('tear-a-part')) {
    const t = tapPricing[bestMatch.tap];
    return t ? { cost: parseFloat(t.price), source: 'tap', yardName: t.description } : none;
  }
  if (loc.startsWith('pick-n-pull')) {
    const p = pnpPricing[bestMatch.pnp];
    return p ? { cost: parseFloat(p.price), source: 'pnp', yardName: p.description } : none;
  }
  if (loc.startsWith('utah pic-a-part')) {
    const u = utpapPricing[bestMatch.utpap];
    return u ? { cost: parseFloat(u.price), source: 'utpap', yardName: u.description } : none;
  }
  if (loc.startsWith('pick your part')) {
    const yard = pypPricing[location];
    const e = yard && bestMatch.pyp ? yard[bestMatch.pyp] : null;
    return e ? { cost: parseFloat(e.price), source: 'pyp', yardName: bestMatch.pyp } : none;
  }
  if (loc.startsWith('pull-a-part')) {
    const yard = papPricing[location];
    const e = yard && bestMatch.pap ? yard[bestMatch.pap] : null;
    return e ? { cost: parseFloat(e.price), source: 'pap', yardName: bestMatch.pap } : none;
  }
  // Wrench-A-Part yard names aren't all prefix-consistent ("Primo Wrench-A-Part
  // - Del Valle", "Roosevelt Wrench-A-Part - San Antonio"), so match anywhere.
  if (loc.includes('wrench-a-part')) {
    const yard = wapPricing[location];
    const e = yard && bestMatch.wap ? yard[bestMatch.wap] : null;
    return e ? { cost: parseFloat(e.price), source: 'wap', yardName: bestMatch.wap } : none;
  }
  if (loc.startsWith('u-pull-r')) {
    const u = bestMatch.upullr ? upullrPricing[bestMatch.upullr] : null;
    return u ? { cost: parseFloat(u.price), source: 'upullr', yardName: u.description } : none;
  }
  if (loc.startsWith('budget u-pull-it')) {
    // Two different published lists behind one brand: column picked by yard.
    const yard = budgetPricing[location];
    const key = loc.includes('winter garden') ? bestMatch.bwg : bestMatch.bba;
    const e = yard && key ? yard[key] : null;
    return e ? { cost: parseFloat(e.price), source: 'budget', yardName: key } : none;
  }
  // Every other yard with a published list (Pull-N-Save, Harry's, Indy, the
  // CRUSH-family independents, …): match against that yard's own rows — the
  // same list the Yards-tab compare and the Parts tab already quote from.
  // 1) a row spelled like any chain's known name for this part, else
  // 2) the shortest row containing the keyword, skipping obvious sub-parts
  //    (a HEADLIGHT BULB is not a headlight). Still no estimated fallback.
  const rows = yardPriceList(location);
  if (rows && rows.length) {
    const names = ['pnp', 'tap', 'utpap', 'pyp', 'pap', 'wap', 'upullr', 'bwg', 'bba']
      .map(k => bestMatch[k]).filter(Boolean).map(x => x.toLowerCase().trim());
    let best = rows.find(r => names.includes(r.part.toLowerCase().trim()));
    if (!best) {
      const kw = bestMatch.kw;
      const sub = ['bulb', 'switch', 'relay', 'bracket', 'cover', 'bezel', 'trim', 'sensor', 'fuse', 'cable', 'hose', 'belt', 'gasket', 'seal', 'bolt', 'clip', 'wire', 'harness', 'motor', 'actuator', 'regulator', 'latch', 'lock', 'handle', 'hinge', 'lever', 'knob', 'pad', 'liner', 'strip', 'molding', 'emblem', 'bushing', 'mount', 'track', 'rail', 'frame', 'heater', 'control', 'module', 'air bag', 'airbag', 'back seat', 'rear seat', 'jump seat', 'child seat'].filter(w => !kw.includes(w));
      const cands = rows.filter(r => { const pl = r.part.toLowerCase(); return pl.includes(kw) && !sub.some(w => pl.includes(w)); });
      // Prefer rows that START with the part word (SEAT BUCKET over AIR BAG-
      // SEAT), then the shortest name.
      const rank = r => (r.part.toLowerCase().trim().startsWith(kw) ? 0 : 1000) + r.part.length;
      if (cands.length) best = cands.reduce((a, b) => (rank(b) < rank(a) ? b : a));
    }
    if (best && best.price > 0) return { cost: best.price, source: 'list', yardName: best.part };
  }
  return none;
}

/* ===== LIVE INVENTORY ===== */
let liveInventory = [];
let liveLoaded = false;
// Radius-first loading (see RADIUS-FIRST INVENTORY): liveComplete is false
// while liveInventory holds only the shards around the user.
let liveComplete = false;
let _inv = null;       // shard session behind what's on screen
let _invNext = null;   // a session still loading before it takes over the screen
if (IS_NATIVE) {
  const vp = document.querySelector('meta[name="viewport"]');
  if (vp) vp.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
}
let liveScrapedAt = null;

function escapeHtml(str) {
  if (str == null || str === '') return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeVinForDedupe(vin) {
  if (!vin || typeof vin !== 'string') return '';
  return vin.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function annotateVinDuplicates(vehicles) {
  const counts = {};
  for (const v of vehicles) {
    const nv = normalizeVinForDedupe(v.vin);
    if (nv.length === 17) counts[nv] = (counts[nv] || 0) + 1;
  }
  for (const v of vehicles) {
    const nv = normalizeVinForDedupe(v.vin);
    v.vinDuplicate = nv.length === 17 && (counts[nv] || 0) > 1;
  }
}

/** Full VIN in UI when present (yards often provide 17 chars). */
/* Single inline SVG icon set — one stroke weight, currentColor, sized by
 * font-size via the .ico class. No emoji in the interface. */
const ICON = {
  tag: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/></svg>',
  pin: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  heart: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.5-1.46 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.04 3 5.5l7 7Z"/></svg>',
  copy: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  bell: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  check: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  x: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  lock: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  chev: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  plus: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  chevR: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  back: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  share: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v13M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  phone: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg>',
};

// Masks rendered under the blur for locked rows. Deliberately NOT plausible
// fake data: if someone strips the blur in dev tools they see obvious bullet
// masks, not made-up part names/prices that could read as faked data.
const LOCKED_PART_PLACEHOLDERS = [
  '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022\u2022 (\u2022\u2022\u2022\u2022)',
  '\u2022\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022',
  '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022',
  '\u2022\u2022\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022\u2022\u2022\u2022 (\u2022\u2022\u2022)',
  '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022',
  '\u2022\u2022\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022\u2022\u2022\u2022',
];
const LOCKED_PRICE_MASK = '$\u2022\u2022\u2022&ndash;$\u2022\u2022\u2022';

/* The VIN decoder's trim label, as a shopper would say it: drop the
 * "Grade:" prefix vPIC prepends on some makes, and show Toyota/Lexus
 * "Luxury" as the Limited it is (same alias the trim watch uses). */
function displayTrim(trim, make, model, year) {
  let t = trim != null ? String(trim).trim().replace(/^grade:\s*/i, '') : '';
  if (!t) return '';
  const mk = String(make || '').toLowerCase();
  if ((mk === 'toyota' || mk === 'lexus') && /^luxury$/i.test(t)) t = 'Limited';
  // GM encodes a "Luxury" series in pre-2015 Escalade VINs; it wasn't a
  // trim you could buy (one trim + ESV/EXT bodies until 2015's Luxury/
  // Premium/Platinum ladder), so it reads as a false claim on the card.
  if (mk === 'cadillac' && /escalade/i.test(String(model || '')) && (+year || 0) < 2015 && /^luxury$/i.test(t)) return '';
  // Same GM VIN-series noise on pre-2015 trucks/SUVs: "1500 (1/2 Ton) Luxury"
  // on a Yukon Denali. Drop the tonnage series; a bare "Luxury" left over is
  // the series code, not a trim.
  if (mk === 'chevrolet' || mk === 'gmc' || mk === 'cadillac') {
    t = t.replace(/^\d{4}\s*\(\d\/\d\s*ton\)\s*/i, '').trim();
    if ((+year || 0) < 2015 && /^luxury$/i.test(t)) return '';
  }
  return t;
}

function vinMetaHtml(v, unlocked = false) {
  if (!v.vin || !String(v.vin).trim()) return { vin: '', spec: '', warn: '' };
  const show = String(v.vin).trim();
  // Quiet metadata, not badge soup: VIN + icon copy button, then plain dim
  // text notes. Only a genuine warning (VIN/listing mismatch) gets color.
  const dup = v.vinDuplicate
    ? ' <span class="meta-note" title="Same VIN appears at more than one yard in this file">also at another yard</span>'
    : '';
  const copyBtn = show.length >= 11
    ? `<button type="button" class="btn-copy-vin" data-vin="${escapeHtml(show)}" title="Copy VIN">${ICON.copy}</button>`
    : '';
  // Factory specs decoded from the VIN (trim, drivetrain, engine) are a Pro
  // feature; the mismatch warning stays free — it's a data-honesty flag, not
  // a value signal.
  let vpic = '';
  const specBits = [];
  const vt = displayTrim(v.vpicTrim, v.make, v.model, v.year);
  if (vt && (v.vpicTrimQuality === 'usable' || v.vpicDecodeWell === true)) {
    specBits.push(escapeHtml(vt));
  } else if (v.vpicSeries && !(v.vpicTrim && String(v.vpicTrim).trim())) {  // series only when vPIC had no trim at all
    specBits.push(escapeHtml(String(v.vpicSeries).trim()));
  }
  if (v.vpicDriveType) {
    const d = String(v.vpicDriveType);
    const short = /4wd|4x4|four/i.test(d) ? '4WD' : /awd|all/i.test(d) ? 'AWD'
      : /rwd|rear/i.test(d) ? 'RWD' : /fwd|front/i.test(d) ? 'FWD' : /4x2|2wd/i.test(d) ? '2WD' : '';
    if (short) specBits.push(short);
  }
  if (specBits.length) {
    // Pro sees it on every card; the free sample card shows it too, lit up,
    // so the value of the decode is visible before upgrading.
    const title = 'Factory build \u2014 trim/drivetrain decoded from the VIN via NHTSA VPIC \u2014 so you know what to look for before walking over';
    if (isPro()) vpic = `<span class="spec-vin" title="${title}">${specBits.join(' &middot; ')}</span>`;
    else if (unlocked) vpic = `<span class="spec-vin spec-sample" title="${title} (a Pro feature, shown free on this sample car)">${specBits.join(' &middot; ')} <span class="spec-pro-tag">Pro</span></span>`;
  }
  let mismatch = '';
  if (v.vpicMismatch) {
    mismatch = ` <span class="meta-warn" title="The VIN\u2019s factory decode disagrees with the yard listing — the lot sign may be mislabeled. Verify at the yard before you pull.">${escapeHtml(v.vpicMismatch)}</span>`;
  }
  return { vin: `<span class="vin-chunk">VIN <span class="mono-vin">${escapeHtml(show)}</span>${copyBtn}</span>`, spec: vpic, warn: `${dup}${mismatch}` };
}

/* Engine strings from the yards/vPIC are long ("5.3L 8-cyl Flexible Fuel
 * Vehicle (FFV)"); the card wants the short form ("5.3L 8-cyl FFV"). */
function shortEngine(s) {
  return String(s || '').replace(/Flexible Fuel Vehicle\s*\(FFV\)/i, 'FFV')
    .replace(/\s*\bGasoline\b/i, '').replace(/\b(\d+)cyl\b/i, '$1-cyl')
    .replace(/(^|\s)0-cyl\b/i, '').replace(/\s{2,}/g, ' ').trim();
}
/* Transmission strings, short ("Continuously Variable Transmission (CVT)"
 * -> "CVT", "5-spd Manual/Standard" -> "5-spd Manual"); "Not Applicable"
 * says nothing and is dropped. */
function shortTrans(s) {
  return String(s || '').replace(/^Not Applicable$/i, '')
    .replace(/^(?:\d+-spd\s+)?Continuously Variable Transmission\s*\(CVT\)$/i, 'CVT')
    .replace(/^Automatic\s*\(CVT\)$/i, 'CVT')
    .replace(/Electronic Continuously Variable\s*\(e-CVT\)/i, 'e-CVT')
    .replace(/Automated Manual Transmission\s*\(AMT\)/i, 'AMT')
    .replace(/Dual-Clutch Transmission\s*\(DCT\)/i, 'DCT')
    .replace(/Manual\/Standard/i, 'Manual').replace(/\s{2,}/g, ' ').trim();
}

/* No bulk export at any tier: inventory goes stale in days, but the part
 * values attached to every row don't — a one-click download of them is a
 * permanent copy of the product. Deliberate decision, not an oversight. */

/* ===== LAZY YARD PRICE LISTS (2026-10-30) =====
 * The ~30 chain price lists (~1.7 MB together) used to all load up front,
 * and the first screen of cards waited on every one of them — on a slow
 * phone connection that was a big share of the wait before the first car,
 * for the lists of chains hundreds of miles away. Now a list loads the
 * first time something asks about one of its yards, and nothing on the
 * first screen waits for it:
 *   - lookupYardCost / yardPriceList kick the yard's file on a miss (the
 *     catch-all: every card, sort and quote goes through them). When it
 *     lands the memos clear and whatever is on screen (Live grid, Yards
 *     grid, compare type-ahead) re-renders with the price lines filled in.
 *   - Actions whose answer would be wrong without the list (a yard's Price
 *     list sheet, the cross-yard compare, the Parts tab search) await
 *     ensurePricingFor() first.
 * Same plain fetch as before, so the service worker's network-first copy
 * and the HTTP cache still serve repeat launches. Each list is optional; a
 * failed one is retried on a later ask (never in a loop).
 * Order matters: first match wins, in yardPriceList's dispatch order. */
const PRICING_FILES = [
  [l => l.startsWith('pick-n-pull'), 'picknpull', d => d.forEach(p => { pnpPricing[p.description] = p; })],
  [l => l.startsWith('tear-a-part'), 'tearapart', d => d.forEach(p => { tapPricing[p.description] = p; })],
  [l => l.startsWith('utah pic-a-part'), 'utpap', d => d.forEach(p => { utpapPricing[p.description] = p; })],
  [l => l.startsWith('u-pull-r'), 'upullr', d => d.forEach(p => { upullrPricing[p.description] = p; })],
  [l => l.startsWith("harry's u-pull-it"), 'harrys', d => d.forEach(p => { harrysPricing[p.description] = p; })],
  [l => l.startsWith('indy-u-pull-it'), 'indy', d => d.forEach(p => { indyPricing[p.description] = p; })],
  [l => l.startsWith("rupert's u-pull-it"), 'ruperts', d => d.forEach(p => { rupertsPricing[p.description] = p; })],
  [l => l.startsWith('u-pull-it'), 'upullitne', d => d.forEach(p => { upullitnePricing[p.description] = p; })],
  [l => l.startsWith('pull-n-save'), 'pns', d => d.forEach(p => { pnsPricing[p.description] = p; })],
  [l => l.startsWith('parts galore'), 'partsgalore', d => d.forEach(p => { partsgalorePricing[p.description] = p; })],
  [l => l.startsWith('chesterfield auto parts'), 'chesterfield', d => d.forEach(p => { chesterfieldPricing[p.description] = p; })],
  [l => l.startsWith('ace pick-a-part'), 'ace', d => d.forEach(p => { acePricing[p.description] = p; })],
  [l => l.startsWith('sturtevant auto'), 'sturtevant', d => d.forEach(p => { sturtevantPricing[p.description] = p; })],
  [l => l.startsWith('nevada pic-a-part'), 'nvpap', d => d.forEach(p => { nvpapPricing[p.description] = p; })],
  [l => l.startsWith("barry's u pull it"), 'barrys', d => d.forEach(p => { barrysPricing[p.description] = p; })],
  [l => l.startsWith('195 used auto parts'), 'p195', d => d.forEach(p => { p195Pricing[p.description] = p; })],
  [l => l.startsWith('m&m u-pull-it'), 'mmupullit', d => d.forEach(p => { mmupullitPricing[p.description] = p; })],
  [l => l.startsWith('polk county pick and pay'), 'polkpickpay', d => d.forEach(p => { polkpickpayPricing[p.description] = p; })],
  [l => l.startsWith("chuck & eddie's"), 'chuckeddies', d => d.forEach(p => { chuckeddiesPricing[p.description] = p; })],
  [l => l.startsWith('byot auto parts'), 'byot', d => d.forEach(p => { byotPricing[p.description] = p; })],
  [l => l.startsWith("wilbert's u-pull-it"), 'wilberts', d => d.forEach(p => { wilbertsPricing[p.description] = p; })],
  [l => l.startsWith('intermountain auto ipull'), 'ifipull', d => d.forEach(p => { ifipullPricing[p.description] = p; })],
  [l => l.startsWith('s&s u-pull-it'), 'ssupullit', d => d.forEach(p => { ssupullitPricing[p.description] = p; })],
  [l => l.startsWith('san antonio pick-n-pull'), 'pnpsa', d => d.forEach(p => { pnpsaPricing[p.description] = p; })],
  [l => l.startsWith("ryan's pick-a-part"), 'ryans', d => d.forEach(p => { ryansPricing[p.description] = p; })],
  [l => l.startsWith('us auto supply'), 'usauto', d => d.forEach(p => { usautoPricing[p.description] = p; })],
  [l => l.startsWith('u-pull and save'), 'upas', d => d.forEach(p => { upasPricing[p.description] = p; })],
  [l => l.startsWith('budget u-pull-it'), 'budget', d => { budgetPricing = d; }],
  [l => l.startsWith('pick your part'), 'pyp', d => { pypPricing = d; }],
  [l => l.startsWith('pull-a-part'), 'pap', d => { papPricing = d; }],
  [l => l.includes('wrench-a-part'), 'wap', d => { wapPricing = d; }],
  [l => l.startsWith('fenix u-pull'), 'fenix', d => { fenixPricing = d; }],
];
const PRICING_RETRY_MS = 30000;
const _pricingFileMemo = new Map();   // location -> PRICING_FILES entry | null
const _pricing = new Map();           // file -> { ok, p (while in flight), failedAt }

function pricingFileFor(location) {
  let f = _pricingFileMemo.get(location);
  if (f === undefined) {
    const l = String(location || '').toLowerCase();
    f = PRICING_FILES.find(e => e[0](l)) || null;
    _pricingFileMemo.set(location, f);
  }
  return f;
}

/* Start (or join) one file's load; returns its state. */
function _pricingLoad(f) {
  let st = _pricing.get(f[1]);
  if (st && (st.ok || st.p || Date.now() - st.failedAt < PRICING_RETRY_MS)) return st;
  if (!st) { st = { ok: false, p: null, failedAt: 0 }; _pricing.set(f[1], st); }
  st.p = (async () => {
    try {
      const resp = await fetch(DATA_BASE + 'data/' + f[1] + '_pricing.json');
      if (!resp.ok) throw new Error('price list ' + resp.status);
      f[2](await resp.json());
      st.ok = true;
    } catch (e) { st.failedAt = Date.now(); /* price list not available */ }
    st.p = null;
    if (st.ok) _pricingArrived();
  })();
  return st;
}

/* This yard's list is in, or isn't coming (no published list, or its load
 * just failed) — i.e. asking again now wouldn't change the answer. */
function pricingSettled(location) {
  const f = pricingFileFor(location);
  if (!f) return true;
  const st = _pricing.get(f[1]);
  return !!st && !st.p && (st.ok || Date.now() - st.failedAt < PRICING_RETRY_MS);
}

/* Kick the lists these yards need. Returns a promise for the ones still on
 * the way, or null when every one is already settled. Callers that must
 * not answer without the list: `const w = ensurePricingFor(locs); if (w)
 * { w.then(retry); return; }` (a failed load resolves too — no loop). */
function ensurePricingFor(locations) {
  let waits = null;
  const seen = new Set();
  for (const loc of locations) {
    const f = pricingFileFor(loc);
    if (!f || seen.has(f)) continue;
    seen.add(f);
    const st = _pricingLoad(f);
    if (st.p) (waits || (waits = [])).push(st.p);
  }
  return waits ? Promise.all(waits) : null;
}
function _pricingKick(location) {
  const f = pricingFileFor(location);
  if (f) _pricingLoad(f);
}

/* A list landed: drop everything computed without it, then refresh what's
 * on screen (coalesced — a radius usually needs a few files at once). */
let _pricingRefreshT = 0;
function _pricingArrived() {
  _yardCostMemo.clear();
  // Compare/type-ahead caches may have been built against empty lists.
  _partQuoteMemo.clear();
  _partIndex = null;
  _partIndexSig = '';
  if (!_pricingRefreshT) _pricingRefreshT = setTimeout(_pricingRefreshViews, 120);
}
function _pricingRefreshViews() {
  _pricingRefreshT = 0;
  if (!liveLoaded) return;
  const active = id => document.getElementById(id).classList.contains('active');
  if (active('tab-live')) {
    // The profit sorts move cards once real pull costs are in: don't
    // reorder under someone mid-scroll — their next interaction re-sorts.
    // Otherwise re-render in place: same scroll, same cards left open.
    const sort = document.getElementById('live-sort').value;
    const y = window.scrollY;
    if (!stripBusy() && !(y >= 400 && isPro() && (sort === 'smart-profit' || sort === 'fastest-sell'))) {
      const open = [...document.querySelectorAll('#live-grid .car-card[data-eid] details[open]')]
        .map(d => d.closest('.car-card').dataset.eid);
      renderLive();
      for (const eid of open) {
        const d = document.querySelector(`#live-grid .car-card[data-eid="${CSS.escape(eid)}"] details`);
        if (d) d.open = true;
      }
      if (window.scrollY !== y) window.scrollTo(0, y);
    }
  }
  if (carDetailKey) renderCarDetail();
  if (active('tab-yards')) renderYards();
  if (compareSuggest.style.display !== 'none') renderCompareSuggest();
}
/* Data that comes in on its own (prices, yard dates, a newer scan) never
 * redraws the list over a watch strip in use: someone typing in it, waiting
 * for its answer, or just told to check their inbox (2026-12-22: the price
 * lists came in a second after a sign-up and took that sentence away). Their
 * next tap draws the list with everything in. */
function stripBusy() {
  const el = document.querySelector('#live-grid .strip-mail');
  return !!el && (el.dataset.recapDone === '1' || !!el._stripEntries || el.contains(document.activeElement)
    || [...el.querySelectorAll('input')].some(i => i.value !== i.defaultValue));
}
function renderLiveQuiet() {
  if (liveLoaded && !stripBusy()) renderLive();
}

/* Expand a fetched inventory payload into app state + render. `quiet` is the
 * background-refresh path after cached data was already shown: state is
 * swapped, but the grid only re-renders immediately if the user is still near
 * the top and hasn't opened anything — otherwise the fresh data shows on
 * their next interaction (every control calls renderLive). */
function applyInventory(raw, { quiet = false } = {}) {
  parseInventoryPayload(raw);
  // The full file (or the API) is always the whole scan; a radius-first
  // shard session it replaces must not keep loading over it.
  liveComplete = true;
  if (_inv) _inv.stopped = true;
  if (_invNext) _invStop(_invNext);
  _inv = _invNext = null;
  afterInventoryChange({ quiet });
}

/* Everything that follows new inventory data — shared by the full-file path
 * and the radius-first shard loader. While liveComplete is false (only the
 * shards around the user are in), watch notifications and the alerts badge
 * wait for the whole scan: a partial list would under-count them. */
function afterInventoryChange({ quiet = false } = {}) {
  annotateVinDuplicates(liveInventory);
  liveLoaded = true;
  updateCoverageCounts();
  // Part-first pickers draw from the inventory; refresh them if the Parts
  // tab was visited before the data arrived (function declarations hoist,
  // so this forward reference is safe).
  if (pfInited) pfPopulatePickers();
  _makeScopeKey = null;   // data changed — force the scoped rebuild
  _yardScopeKey = null;   // ...and the yard dropdown's counts
  refreshScopedInventory();
  // A Parts search that ran while the cars around its centre were still
  // loading (a zip that arrived late) runs again now they are in (same
  // forward-reference rule as pfInited above).
  if (_pfAwaitShards && pfCat) pfRunSearch();
  populateWatchOptions();
  updateStaleBanner();
  invUpdateProgress();
  if (liveComplete) flushPendingWatchSeeds();
  if (!quiet) {
    applyShareHash();
    renderLive();
    if (liveComplete) {
      checkAndNotify();
      updateAlertsBadge();
    }
    if (document.getElementById('tab-yards').classList.contains('active')) renderYards();
  } else if (window.scrollY < 400 && !document.querySelector('#live-grid details[open]')) {
    renderLiveQuiet();
  }
  // An alert's car waiting for the list (ALERT ARRIVAL): redraw the Alerts
  // tab as its region lands, until the car is there.
  if (alertArrival) {
    alertArrivalSync();
    if (alertsTabActive() && alertArrivalUnresolved()) renderAlerts();
  }
}

/* ===== FEED CATEGORY MAKES → MAKE + MODEL (client-side safety net) =====
 * Some feeds (first seen: L and L U-Pull via Ario) put a Hollander-style
 * category in the make field — "Honda Accord", "Ford Pickup F150 Series",
 * "Blazer S10/Jimmy S15" — and a six-letter interchange code in the model.
 * The scraper splits these (_ario_split_category); this mirrors it at load
 * time so the make dropdowns stay clean even on data from an older scan. A
 * plain make passes straight through. */
const _CAT_MAKES = ['Harley-Davidson','Mercedes-Benz','Aston Martin','Freightliner','International','Alfa Romeo','Land Rover','Oldsmobile','Volkswagen','Mitsubishi','Chevrolet','Chrysler','Daihatsu','Infiniti','Plymouth','Kawasaki','Workhorse','Maserati','Mercedes','Sterling','Cadillac','Pontiac','Porsche','Triumph','Renault','Polaris','Hyundai','Lincoln','Mercury','Genesis','Bentley','Ferrari','Peugeot','Hummer','Jaguar','Subaru','Suzuki','Toyota','Nissan','Daewoo','Datsun','Lancia','Fisker','Yamaha','Can-Am','Saturn','Merkur','Acura','Buick','Chevy','Dodge','Honda','Isuzu','Lexus','Mazda','Scion','Smart','Tesla','Eagle','Lotus','Rover','Volvo','Audi','Ford','Jeep','Saab','MINI','Mini','Opel','Fiat','Yugo','AMC','BMW','GMC','Geo','Kia','Ram','VW'];
const _CAT_MODELS = { 'explorer':['Ford','Explorer'],'mustang':['Ford','Mustang'],'bronco ii':['Ford','Bronco II'],'bronco':['Ford','Bronco'],'s10/s15/sonoma pickup':['Chevrolet','S10'],'blazer s10/jimmy s15':['Chevrolet','Blazer S10'],'avalanche 1500':['Chevrolet','Avalanche 1500'],'avalanche 2500':['Chevrolet','Avalanche 2500'],'aspen':['Dodge','Aspen'],'corvette':['Chevrolet','Corvette'],'camaro':['Chevrolet','Camaro'],'silverado 1500':['Chevrolet','Silverado 1500'],'silverado 2500':['Chevrolet','Silverado 2500'],'tahoe':['Chevrolet','Tahoe'],'suburban':['Chevrolet','Suburban'],'firebird':['Pontiac','Firebird'],'grand am':['Pontiac','Grand Am'],'wrangler':['Jeep','Wrangler'],'cherokee':['Jeep','Cherokee'],'prius':['Toyota','Prius'],'beetle':['Volkswagen','Beetle'],'jetta':['Volkswagen','Jetta'],'grand prix':['Pontiac','Grand Prix'],'linc & town':['Lincoln','Town Car'],'monte carlo':['Chevrolet','Monte Carlo'],'fiesta':['Ford','Fiesta'],'thunderbird':['Ford','Thunderbird'],'chevy/gmc suburban 1500':['Chevrolet','Suburban 1500'],'chevy/gmc suburban 2500':['Chevrolet','Suburban 2500'],'malibu':['Chevrolet','Malibu'],'cutlass':['Oldsmobile','Cutlass'],'cavalier':['Chevrolet','Cavalier'],'range rover sport':['Land Rover','Range Rover Sport'],'range rover':['Land Rover','Range Rover'],'pt cruiser':['Chrysler','PT Cruiser'],'diplomat':['Dodge','Diplomat'],'sable':['Mercury','Sable'],'challenger':['Dodge','Challenger'],'regal':['Buick','Regal'],'eldorado':['Cadillac','Eldorado'],'montego':['Mercury','Montego'],'impala':['Chevrolet','Impala'],'caprice':['Chevrolet','Caprice'],'taurus':['Ford','Taurus'],'sprinter':['Dodge','Sprinter'],'escort':['Ford','Escort'],'ranger':['Ford','Ranger'] };
const _CAT_NOISE = /\((?:see also|also see|except|small|small truck|mid-?size|full-?size|type \d|\d+ & up|domestic|for|mercury|dodge & chrysler)[^)]*\)|\b(?:see also|also see)\b.*$|\bexcept\b.*$|\bnot rs\b|\bseries\b|\(\s*\)/gi;
function splitCategoryMake(make, model) {
  const raw = String(make || '');
  if (!raw || (!/\s/.test(raw) && !/\d/.test(raw))) return [raw, model];
  const cat = raw.replace(_CAT_NOISE, ' ').replace(/\s+/g, ' ').replace(/^[\s\-,]+|[\s\-,]+$/g, '');
  const low = cat.toLowerCase();
  if (_CAT_MODELS[low]) return _CAT_MODELS[low];
  if (low === 'atv / motorcycle' || low === 'atv/motorcycle' || low === 'motorcycle') return [model ? String(model) : 'Motorcycle', 'Motorcycle'];
  for (const mk of _CAT_MAKES) {
    const ml = mk.toLowerCase();
    if (low === ml) return [raw, model];
    if (low.startsWith(ml + ' ')) {
      let rest = cat.slice(mk.length).replace(/\b(pickup|truck)\b/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s\-,]+|[\s\-,]+$/g, '');
      return [mk, rest || model];
    }
  }
  return [raw, model];
}

/* One schema-v2 row -> the app's vehicle object. Shared by the full-file
 * parse and the radius-first shard loader, so both build identical objects.
 * `vp` is the row's vPIC side-table entry (or undefined). */
function expandV2Row(r, yards, partSets, vp) {
  const y = yards[r[7]] || [];
  const parts = r[8] >= 0 ? (partSets[r[8]] || []) : [];
  const [mk, md] = splitCategoryMake(r[3], r[4]);
  const v = {
    id: r[0], vin: r[1], year: r[2], make: mk, model: md, row: r[5],
    dateAdded: r[6], location: y[0] || '', city: y[1] || '', state: y[2] || '',
    lat: y[3], lng: y[4], utpapPremium: !!r[10],
    hasMatch: parts.length > 0, maxValue: r[9] || 0,
    displayName: `${mk} ${md}`.trim(), topParts: parts,
  };
  if (y[5] != null) { v.yardAvgLifespan = y[5]; v.yardLifespanBasis = y[6] || 'all'; }
  if (vp) {
    v.vpicTrim = vp[0]; v.vpicTrimQuality = vp[1];
    v.vpicDecodeWell = vp[1] === 'usable';
    if (vp[2]) v.vpicSeries = vp[2];
    if (vp[3]) v.vpicDriveType = vp[3];
    if (vp[4]) v.vpicMismatch = vp[4];
  }
  return v;
}

function applyPricesReviewed(iso) {
  if (!iso) return;
  const d = new Date(iso + 'T12:00:00Z');
  if (!isNaN(d)) {
    document.getElementById('prices-reviewed').textContent =
      ` Online price ranges last reviewed ${d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}.`;
  }
}

/* Model names the data-quality pass flags as mislabelled (e.g. a BMW listed
 * as "Alfa-Romeo 4C"): {make: [model]}, raw row strings, published as
 * noPickModels in inventory_live.json and inv/manifest.json. Those cars stay
 * in inventory and search; the name is just never offered in a model picker
 * (Parts "Your car", Cars filter, Alerts watch). Missing key = none. */
let noPickModels = {};
function setNoPickModels(m) {
  noPickModels = (m && typeof m === 'object' && !Array.isArray(m)) ? m : {};
}
function isNoPickModel(make, model) {
  const l = noPickModels[make];
  return Array.isArray(l) && l.includes(model);
}
/* Per-model year spans the scan publishes ({make: {rawModel: [first, last]}})
 * so a model picker with a year chosen offers only models built within a year
 * of it (no 2003 Chevelle). Missing field = today's behaviour (no year
 * filter); a model with no published span is kept, never hidden. */
let modelYearSpans = null;
function setModelYears(m) {
  modelYearSpans = (m && typeof m === 'object' && !Array.isArray(m)) ? m : null;
}
/* lo/hi: the chosen year range (either may be null = open). Overlap with the
 * model's span widened by one year each side. */
function modelFitsYears(make, model, lo, hi) {
  if (!modelYearSpans || (!lo && !hi)) return true;
  const span = modelYearSpans[make] && modelYearSpans[make][model];
  if (!Array.isArray(span)) return true;
  const a = Number(span[0]), b = Number(span[1]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || !a || !b) return true;
  return a - 1 <= (hi || Infinity) && b + 1 >= (lo || -Infinity);
}
const yearVal = (id) => { const el = document.getElementById(id); return (el && parseInt(el.value, 10)) || null; };

function parseInventoryPayload(raw) {
  setNoPickModels(raw && !Array.isArray(raw) ? raw.noPickModels : null);
  setModelYears(raw && !Array.isArray(raw) ? raw.modelYears : null);
  setNotableTrims(raw && !Array.isArray(raw) ? raw.notableTrims : null);
  setYardLists(raw && !Array.isArray(raw) ? raw.yards : null, raw && !Array.isArray(raw) ? raw.yardFields : null);
  {
    if (raw && raw.schemaVersion === 2 && Array.isArray(raw.vehicles)) {
      // v2 compact format: expand lookup-table rows into full vehicle objects.
      const yards = raw.yards || [];
      const partSets = raw.partSets || [];
      const vpic = raw.vpic || {};
      liveInventory = raw.vehicles.map((r, i) => expandV2Row(r, yards, partSets, vpic[String(i)]));
      liveScrapedAt = raw.scrapedAt || null;
      applyPricesReviewed(raw.pricesLastReviewed);
    } else if (Array.isArray(raw)) {
      liveInventory = raw;
      liveScrapedAt = null;
    } else if (raw && Array.isArray(raw.vehicles)) {
      liveInventory = raw.vehicles;
      liveScrapedAt = raw.scrapedAt || null;
    } else {
      liveInventory = [];
      liveScrapedAt = null;
    }
  }
}

const DATA_CACHE = 'jh-data-v1';

/* ===== PHOTO / SPEC ENRICHMENT (lazy shard) =====
 * data/vehicle_extras.json maps vehicle id ->
 * [photoCode, color, engine, trans, transSrc] — transSrc names the evidence
 * for trans: 'vin' (the VIN decode), 'listing' (the yard's own listing),
 * 'vin_code' (the maker's VIN coding marks it manual), 'trim' (manual was the
 * only transmission offered for this trim), 'engine' (the only one offered
 * with this engine), 'model' (the only one offered for that model-year).
 * The last four only ever say "Manual" (scraper/trans_evidence.py).
 * It loads in parallel with the inventory and is never on the critical path:
 * cards render photo-less first if it hasn't arrived, then hydrate.
 * Photo policy: see "Chain photos" below (Sep 2026 policy superseded by the
 * 2026-11-06 owner decisions, incl. the narrow Pick-n-Pull exception). */
/* Chain photos (owner decisions 2026-11-06, ops/hub.md): photos load from the
 * yard's own URL, credited, never downloaded, rehosted or cached by us, and
 * never proxied except for the resized copies described below (the
 * service worker ignores cross-origin requests). WHICH chains render is data,
 * not code: the scan publishes the enabled sources from
 * scraper/photo_sources.json as `photoSources` in data/inv/manifest.json and
 * data/vehicle_extras.json — {key: {label, host, patterns: [{code, card,
 * large}]}}. A takedown is a data publish (ops/yards.md "Photo takedown").
 * Fail closed: nothing published -> no photos. A pattern's URLs must be
 * https on that source's own published host, or the photo is skipped.
 *
 * Resized photos (owner decision 2026-11-16, the one exception to "never
 * proxied"): a source whose only image is a big file may also publish
 * `thumbHost` and, per pattern, `thumb` (list size) and `thumbLarge` (car
 * screen and viewer, for a multi-megabyte original). These are addresses on
 * an image-resizing service that fetches the file from the yard's own URL
 * and shrinks it. They are used only when the service is in
 * PHOTO_RESIZE_HOSTS and the address asks it for a file on that source's own
 * host; anything else is ignored and the photo behaves as it did before. A
 * resized photo that fails to load gives way to the yard's own file where
 * that may show in lists (onCards), else to the drawing. `card` and `large`
 * are always the yard's own URLs (the removal request names `large`).
 *
 * A pattern may also publish `more` (further photos of the same car) and a
 * source `blank` (the picture its server sends for a photo it does not
 * have): see MORE PHOTOS OF ONE CAR, by the photo viewer. */
const PHOTO_RESIZE_HOSTS = ['wsrv.nl'];
function resizedPhotoUrl(u, thumbHost, srcHost) {
  if (!u || !thumbHost || !srcHost) return '';
  try {
    const x = new URL(u);
    if (x.protocol !== 'https:' || x.hostname.toLowerCase() !== thumbHost) return '';
    const inner = new URL(x.searchParams.get('url') || '');
    return inner.protocol === 'https:' && inner.hostname.toLowerCase() === srcHost ? u : '';
  } catch (e) { return ''; }
}
let publishedPhotoSources = null;
let _photoRules = [];   // compiled [{key, label, host, rx, card, large, thumbHost, thumb, thumbLarge, shot, more, blank}]
function setPublishedPhotoSources(ps) {
  // Each manifest / extras file replaces the last: data without photoSources
  // (older data, or a full takedown) clears every rule, so a switch-off never
  // outlives the data that carried the switch.
  photoEpochBump();   // listPhotoFlag answers are worked out again
  if (!ps || typeof ps !== 'object' || Array.isArray(ps)) { publishedPhotoSources = null; _photoRules = []; return; }
  const rules = [];
  for (const [key, src] of Object.entries(ps)) {
    if (!src || typeof src !== 'object' || typeof src.label !== 'string' || typeof src.host !== 'string' || !src.host) continue;
    for (const pat of Array.isArray(src.patterns) ? src.patterns : []) {
      if (!pat || typeof pat.code !== 'string' || typeof pat.card !== 'string' || typeof pat.large !== 'string') continue;
      let rx;
      try { rx = new RegExp('^(?:' + pat.code + ')$'); } catch (e) { continue; }
      // onCards false (published per source) = images too heavy for list
      // cards: car screen and viewer only. heavy true = the yard offers only
      // a large original: never on cards, and on the car screen it loads
      // only when tapped (approxKB says roughly how big).
      const heavy = src.heavy === true;
      const kb = Number(src.approxKB);
      const thumbHost = typeof src.thumbHost === 'string' && PHOTO_RESIZE_HOSTS.includes(src.thumbHost.toLowerCase()) ? src.thumbHost.toLowerCase() : '';
      rules.push({ key, label: src.label, host: src.host.toLowerCase(), rx, card: pat.card, large: pat.large,
        onCards: src.onCards !== false && !heavy, heavy, approxKB: heavy && Number.isFinite(kb) && kb > 0 ? Math.round(kb) : null,
        thumbHost, thumb: thumbHost && typeof pat.thumb === 'string' ? pat.thumb : '',
        thumbLarge: thumbHost && typeof pat.thumbLarge === 'string' ? pat.thumbLarge : '',
        shot: typeof pat.label === 'string' ? pat.label : '',
        more: Array.isArray(pat.more) ? pat.more.filter(p => p && ['label', 'card', 'large'].every(k => typeof p[k] === 'string')) : [],
        blank: Array.isArray(src.blank) && src.blank.length === 2 && src.blank.every(n => Number.isInteger(n) && n > 0) ? src.blank.join('x') : '' });
    }
  }
  publishedPhotoSources = ps;
  _photoRules = rules;
}
let vehicleExtras = null;

/* Photo for a car's extras code, or null: {url (card), large (viewer),
 * label (credit), key, w, h (aspect hint for the box)}. thumb / thumbLarge:
 * the resized copies, '' when the source publishes none. inList: the photo
 * may show in lists (its own file is light enough, or it has a thumb).
 * blank: "259x194", the size of the server's own no-such-photo picture. */
const PHOTO_ASPECT = { wapj: [240, 320], weller: [960, 1280] };
function photoInfo(code) {
  if (!code || typeof code !== 'string' || code.length > 600) return null;
  for (const r of _photoRules) {
    const m = r.rx.exec(code);
    if (!m) continue;
    const fill = (t) => t.replace(/\{([1-9])\}/g, (x, i) => m[+i] || '');
    const urls = [fill(r.card), fill(r.large)];
    const ok = urls.every(u => {
      try { const x = new URL(u); return x.protocol === 'https:' && x.hostname.toLowerCase() === r.host; } catch (e) { return false; }
    });
    if (!ok) return null;
    const [w, h] = r.key === 'wap' && /\.j$/.test(code) ? PHOTO_ASPECT.wapj : (PHOTO_ASPECT[r.key] || [4, 3]);
    const thumb = r.thumb ? resizedPhotoUrl(fill(r.thumb), r.thumbHost, r.host) : '';
    const thumbLarge = r.thumbLarge ? resizedPhotoUrl(fill(r.thumbLarge), r.thumbHost, r.host) : '';
    return { url: urls[0], large: urls[1], label: r.label, key: r.key, w, h, onCards: r.onCards, heavy: r.heavy, approxKB: r.approxKB,
      thumb, thumbLarge, inList: r.onCards || !!thumb, blank: r.blank };
  }
  return null;
}
/* Every photo of one car, for the car screen and the viewer: [{label, url
 * (card size), large}], the car's own photo first. Never asked for a list:
 * photoInfo alone decides there. An address off the source's own host is left
 * out, like a photo the yard's server turned out not to have (_blankShots). */
const _blankShots = new Set();   // card addresses, this session only (memory, never stored)
function photoShots(code, info) {
  const own = { label: '', url: info.url, large: info.large };
  if (info.heavy) return [own];
  for (const r of _photoRules) {
    const m = r.rx.exec(code);
    if (!m) continue;
    const fill = (t) => t.replace(/\{([1-9])\}/g, (x, i) => m[+i] || '');
    const onHost = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && x.hostname.toLowerCase() === r.host; } catch (e) { return false; } };
    own.label = r.shot;
    return [own, ...r.more.map(p => ({ label: p.label, url: fill(p.card), large: fill(p.large) })).filter(s => onHost(s.url) && onHost(s.large))]
      .filter(s => !_blankShots.has(s.url));
  }
  return [own];
}
/* The photo box: fixed 4:3, the whole image shown (contain: never cropped,
 * so a chain's watermark is never cut off), a plain placeholder under it, and
 * a failed image simply hides. Tap opens the viewer. */
/* Heavy photos the user tapped to load, this session only (memory, never stored). */
const heavyPhotosLoaded = new Set();
function photoSizeText(kb) {
  if (!kb) return 'large file';
  const mb = kb / 1000;
  return '~' + (mb < 10 ? mb.toFixed(1).replace(/\.0$/, '') : Math.round(mb)) + '\u00a0MB';
}
function photoBoxHtml(info, key, title, cls, under) {
  const rawKey = key;
  key = escapeHtml(key);
  if (!info) return `<div class="photo-box photo-none ${cls || ''}" aria-hidden="true"><span>No photo from this yard</span></div>`;
  // A multi-megabyte original that has a resized copy needs no tap-to-load.
  if (info.heavy && !info.thumbLarge && !heavyPhotosLoaded.has(rawKey)) {
    return `<button type="button" class="photo-box photo-heavy ${under ? 'has-illo ' : ''}${cls || ''}" data-photo-load="${key}" aria-label="Load the photo of the ${escapeHtml(title)} (${photoSizeText(info.approxKB)})">
      ${under || ''}<span class="photo-heavy-msg">Photo available &mdash; tap to load (${photoSizeText(info.approxKB)})</span>
      <span class="photo-credit">${escapeHtml(info.label)}</span>
    </button>`;
  }
  // List cards take the resized copy when the source has one. The car screen
  // takes the yard's own file; for a heavy source that is the resized large
  // copy, or the original once the person tapped to load it.
  const onCard = /(^|\s)card-photo(\s|$)/.test(cls || '');
  const tapped = info.heavy && heavyPhotosLoaded.has(rawKey);
  const src = onCard ? (info.thumb || info.url)
    : info.heavy ? (tapped ? info.large : (info.thumbLarge || info.large)) : info.url;
  // Where the source's own file may show in lists, a resized copy that fails falls back to it.
  const direct = onCard && info.thumb && info.onCards ? info.url : '';
  return `<button type="button" class="photo-box ${under ? 'has-illo ' : ''}${cls || ''}" data-photo-vkey="${key}" aria-label="View photo of the ${escapeHtml(title)}">
      ${under || ''}<span class="ph-fill" aria-hidden="true"></span><img src="${escapeHtml(src)}" alt="" ${tapped ? '' : 'loading="lazy" '}decoding="async" width="${info.w}" height="${info.h}"${direct ? ` data-direct="${escapeHtml(direct)}"` : ''}${info.blank ? ` data-blank="${info.blank}"` : ''} onload="photoFill(this)" onerror="photoImgFail(this)">
      <span class="photo-credit">${escapeHtml(info.label)}</span>
    </button>`;
}
/* A photo that did not load. A resized copy gives way once to the yard's own
 * file (data-direct, set only where that file may show in lists); otherwise
 * the box is marked failed and the name badge under it stays, or a row
 * thumb's image is removed so its badge shows. */
function photoImgFail(img) {
  const slide = img.closest('.ps-slide');
  if (slide) { stripSync(slide.closest('.photo-strip')); return; }   // one photo of several: the others stay
  const d = img.dataset ? img.dataset.direct : '';
  if (d) { delete img.dataset.direct; img.src = d; return; }
  const box = img.closest('.photo-box');
  if (box) box.classList.add('photo-failed');
  else if (img.closest('.yr-thumb')) img.remove();
}
/* Once a photo has loaded, the space around it (its shape differs from the
 * box) shows a soft blur of the same photo instead of grey bars. Same image,
 * already in the browser's memory: no second download. The photo itself is
 * never cropped. The server's own no-such-photo picture (data-blank, told by
 * its size) is never shown as a car: it counts as a photo that failed. */
function photoFill(img) {
  const slide = img.closest('.ps-slide');
  if (img.dataset.blank && img.dataset.blank === img.naturalWidth + 'x' + img.naturalHeight) {
    if (slide) { stripDrop(slide.dataset.shot); return; }
    delete img.dataset.direct;
    photoImgFail(img);
    return;
  }
  const box = slide || img.closest('.photo-box, .yr-thumb'), fill = box && box.querySelector('.ph-fill');
  if (fill && img.currentSrc) {
    fill.style.backgroundImage = 'url("' + img.currentSrc.replace(/["\\\n]/g, encodeURIComponent) + '")';
    box.classList.add('ph-filled');
  }
  if (slide) stripSync(slide.closest('.photo-strip'));
}
/* Positions in a car's extras row, by the published extraFields names
 * (photo, color, engine, trans, transSrc, body); defaults match today's order. */
let extraIdx = { photo: 0, color: 1, engine: 2, trans: 3, transSrc: 4, body: 5 };
function setExtraFields(f) {
  if (!Array.isArray(f)) return;
  const next = { ...extraIdx };
  f.forEach((name, i) => { if (typeof name === 'string') next[name] = i; });
  extraIdx = next;
}
/* ===== NO LIST PHOTO: THE PAINT BAND =====
 * A car with no list photo gets no picture in its place: its card's photo
 * slot shrinks to a slim band in the colour the yard lists (the card's own
 * surface when it lists none), and the facts a photo would have shown go in
 * words under the yard: colour, engine, transmission (tileSpecText). Paint
 * only: no lettering, no drawing, never passed off as a photo.
 * History (ops/design.md): flat body drawings (owner, 2026-12-14: "super
 * generic"), then the car's name in chrome lettering (look E), then this
 * (owner, 2026-12-15, on a page of Pull-N-Save cars: "Feel like this still
 * doesnt look good"; yes to the paint-chip card). A yard with no photos made
 * a wall of placeholders, and the lettering only repeated the title under
 * it. illoBody (the published body extra, never guessed from the name) is
 * kept for its tests and later use. */
const ILLO_BODIES = new Set(['sedan', 'coupe', 'hatchback', 'wagon', 'suv', 'pickup', 'van', 'convertible']);
const PAINTS = [
  [/champagne|beige|cream|sand/, '#D8C9A3'], [/gold/, '#C6A55A'], [/tan/, '#C4AC86'],
  [/maroon|burgundy|wine/, '#6E2330'], [/red/, '#B3261E'], [/orange|copper/, '#D2692A'],
  [/yellow/, '#E2BF3B'], [/green/, '#2F6A47'], [/teal|turquoise/, '#2C7A7B'],
  [/blue|navy/, '#2F5D9E'], [/purple|violet/, '#5B3F8C'], [/brown|bronze/, '#6A4A33'],
  [/charcoal|graphite|gunmetal/, '#4B4D50'], [/gr[ae]y/, '#7A7D80'], [/silver/, '#B9BCC0'],
  [/pearl|white/, '#F2F1EC'], [/black/, '#23231F'],
];
function paintHex(color) {
  const c = String(color || '').toLowerCase().replace(/[\[\]]/g, '').replace(/^field-/, '').trim();
  if (!c || /unknown|other|multi|n\/a/.test(c)) return '';
  for (const [rx, hex] of PAINTS) if (rx.test(c)) return hex;
  return '';
}
function illoBody(ex) {
  const b = ex && ex[extraIdx.body];
  return typeof b === 'string' && ILLO_BODIES.has(b) ? b : 'car';
}
/* The yard's colour as a word for screen readers ("black"), only when it
 * maps to a paint. */
function paintWord(color) {
  if (!paintHex(color)) return '';
  return String(color).replace(/[\[\]]/g, '').replace(/^field-/i, '').trim().toLowerCase();
}
/* The paint layer, under everything in its box: the car screen's slim strip,
 * a row thumb, a real photo still loading (or failed), a card waiting for
 * the extras. Brushed steel when the yard lists no colour (or before the
 * extras arrive). Hidden from screen readers: the box carries the label. */
function paintSwatchHtml(ex) {
  const paint = paintHex(ex && ex[extraIdx.color]);
  return `<span class="nb${paint ? '' : ' nb-steel'}" aria-hidden="true"${paint ? ` style="--paint:${paint}"` : ''}></span>`;
}
const ICON_CAMERA = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/></svg>';
/* The card's slot for a car with no list photo: the band (see above), in
 * the listed paint, or plain (band-plain) when the yard lists no colour.
 * opts.photo: a real photo exists but not on cards: 'inside' (a light
 * car-screen-only source) or 'heavy' (tap to load on the car screen); a
 * small "Photo" chip on the band says so. */
function bandBoxHtml(v, ex, cls, opts = {}) {
  const name = `${v.year} ${v.make} ${v.model}`, color = ex && ex[extraIdx.color];
  const paint = paintHex(color), word = paintWord(color);
  const chip = opts.photo === 'heavy' ? 'Photo at yard &middot; tap to load' : opts.photo ? 'Photo on car page' : '';
  return `<div class="photo-box photo-band ${cls || ''}${paint ? '' : ' band-plain'}" role="img" aria-label="${escapeHtml(name)}${word ? `, ${escapeHtml(word)}` : ''}. ${opts.photo ? 'A photo is on the car screen' : 'No photo listed'}"${paint ? ` style="--paint:${paint}"` : ''}>`
    + (chip ? `<span class="illo-badge" aria-hidden="true">${ICON_CAMERA} <span class="ib-long">${chip}</span><span class="ib-short">Photo</span></span>` : '')
    + '</div>';
}
/* Before the extras arrive (the whole-country file still loading) nobody
 * knows yet whether the car has a photo: a full-size steel slot, so the
 * card keeps its size if one comes in; hydratePhotos redraws it. */
function pendingBoxHtml(v) {
  return `<div class="photo-box photo-illo card-photo" role="img" aria-label="${escapeHtml(`${v.year} ${v.make} ${v.model}`)}" data-pending="1">${paintSwatchHtml(null)}</div>`;
}
/* The card's photo slot: the real photo when it may show on cards (the
 * paint sits under it, so a photo that fails to load leaves paint, not a
 * hole); otherwise the band, marked when a photo exists elsewhere. */
function cardPhotoHtml(v, key) {
  const ex = extrasFor(v);
  const info = ex && ex[extraIdx.photo] ? photoInfo(ex[extraIdx.photo]) : null;
  if (info && info.inList) return photoBoxHtml(info, key, `${v.year} ${v.make} ${v.model}`, 'card-photo', illoUnderHtml(v, ex));
  if (!extrasKnown(ex)) return pendingBoxHtml(v);
  return bandBoxHtml(v, ex, 'card-photo', { photo: info ? (info.heavy ? 'heavy' : 'inside') : '' });
}
function illoUnderHtml(v, ex) {
  return paintSwatchHtml(ex);
}
/* Whether the extras (photos, colours, engines) are in: a car with no
 * extras row then truly lists none. Before that a card keeps a full-size
 * slot and makes no claim about the listing. */
function extrasKnown(ex) {
  return !!ex || !!vehicleExtras;
}
/* The tile's words for what a photo would have shown, when it has none in
 * the list: colour · engine · transmission, as the yard or the VIN decode
 * lists them (the car screen's spec line, short forms). Only what is listed:
 * a colour that maps to no paint, an unknown engine or transmission is left
 * out, and with none of the three the line is empty (and hidden). */
function tileSpecText(ex) {
  if (!ex) return '';
  const raw = String(ex[extraIdx.color] || '');
  const color = paintHex(raw) ? raw.replace(/[\[\]]/g, '').replace(/^field-/i, '').trim().toLowerCase().replace(/(^|[\s/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()) : '';
  return [color, shortEngine(ex[extraIdx.engine]), shortTrans(ex[extraIdx.trans])].filter(Boolean).join(' · ');
}
/* Shows the tile's band (and so its spec line): the extras are in and no
 * photo of this car may show in lists. */
function tileShowsBand(v) {
  const ex = extrasFor(v);
  if (!extrasKnown(ex)) return false;
  const info = ex && ex[extraIdx.photo] ? photoInfo(ex[extraIdx.photo]) : null;
  return !(info && info.inList);
}
/* The car screen with no photo: the slim strip (Worth pulling stays near the
 * top, design 2026-11-06) in the car's paint, brushed steel when none is
 * listed, with the plain fact on it. The title under it names the car, so no
 * lettering here, and the strip stays hidden from screen readers as the grey
 * one was. Keeps photo-none (and data-pending before the extras):
 * hydratePhotos redraws the screen when they arrive. */
function cdBadgeHtml(v, ex) {
  const known = extrasKnown(ex), paint = paintHex(ex && ex[extraIdx.color]);
  const words = !known || paint ? 'No photo from this yard' : 'No photo or color from this yard';
  return `<div class="photo-box photo-none photo-illo cd-photo" aria-hidden="true"${known ? '' : ' data-pending="1"'}>${paintSwatchHtml(ex)}<span class="cd-nophoto">${words}</span></div>`;
}
/* A grid tile's photo slot: keyboard focus goes to the tile's own button, so
 * the picture (a button when it opens the viewer) is skipped by Tab. */
function tilePhotoHtml(v, key) {
  return cardPhotoHtml(v, key).replace('<button type="button" class="photo-box', '<button type="button" tabindex="-1" class="photo-box');
}
function extrasFor(v) {
  return (vehicleExtras && vehicleExtras[String(v.id)]) || null;
}
/* 1 when this car's photo shows in lists, else 0 (the newest-first order uses
 * it). Remembered on the car and worked out again whenever the photo rules
 * or the extras table change (photoEpochBump). */
let _photoEpoch = 0;
function photoEpochBump() { _photoEpoch++; }
function listPhotoFlag(v) {
  if (v._lpE === _photoEpoch) return v._lp;
  const ex = extrasFor(v);
  const info = ex && ex[extraIdx.photo] ? photoInfo(ex[extraIdx.photo]) : null;
  v._lpE = _photoEpoch;
  return (v._lp = info && info.inList ? 1 : 0);
}
/* Confirmed manual transmission — from the VIN decode, the yard's own
 * listing text, or car-specific evidence the scraper checked (the maker's VIN
 * code, a manual-only trim, the only transmission offered with the engine),
 * carried in the extras shard. Honest rule: only ever true when the data says
 * "Manual" for THIS car; never because manuals were common, and when two
 * sources disagree the scraper records nothing. Automatics get no badge.
 * Most cars have NEITHER signal (vPIC leaves TransmissionStyle blank for most
 * makes, and most yard listings don't say) — those stay unknown, so a real
 * manual that nothing confirms simply won't carry the badge or pass the
 * filter. The copy around this must never claim otherwise. */
function isConfirmedManual(v) {
  const ex = extrasFor(v);
  const t = ex && ex[3] ? String(ex[3]) : '';
  return /manual/i.test(t) && !/automated/i.test(t);
}
/* Which data source confirmed the transmission (see the extras shard note
 * above). Older extras shards predate the source column; everything in them
 * came from the VIN decode, so that's the fallback. */
const TRANS_SOURCES = {
  vin: { short: '', tip: 'Manual transmission, confirmed from this car\u2019s VIN decode' },
  listing: { short: '', tip: 'Manual transmission, from the yard\u2019s own listing' },
  vin_code: { short: 'VIN code', tip: 'Manual transmission, confirmed from this car\u2019s VIN: the maker\u2019s VIN coding (filed with NHTSA) marks a manual, or an engine sold only with a manual' },
  trim: { short: 'only one offered for this trim', tip: 'Manual transmission: it was the only transmission offered for this car\u2019s trim' },
  engine: { short: 'only one offered with this engine', tip: 'Manual transmission: it was the only transmission offered with this car\u2019s engine that year' },
  model: { short: 'only one offered that year', tip: 'Manual transmission: it was the only transmission offered for this model that year' },
};
function transSource(v) {
  const ex = extrasFor(v);
  if (!ex || !ex[3]) return null;
  return Object.prototype.hasOwnProperty.call(TRANS_SOURCES, ex[4]) ? ex[4] : 'vin';
}
/* Plain-words source for a confirmed manual: badge tooltip + the short note
 * shown next to "Manual" in the spec line for checked (not decoded/listed)
 * evidence, so phone users without hover see it too. */
function manualSourceInfo(v) {
  return TRANS_SOURCES[transSource(v) || 'vin'];
}

/* The whole-country extras file is only fetched on the full-file / API
 * paths: radius-first shards (data/inv/) carry their own cars' extras, so
 * the 14 MB file never competes with the first screen for bandwidth. */
let _extrasFileP = null;
function loadVehicleExtrasFile() {
  if (_extrasFileP) return _extrasFileP;
  _extrasFileP = fetch(DATA_BASE + 'data/vehicle_extras.json')
    .then(r => (r.ok ? r.json() : null))
    .then(d => {
      if (!d || !d.extras) return;
      // A shard session that took over meanwhile owns vehicleExtras.
      if (_inv && _inv.shown) return;
      setPublishedPhotoSources(d.photoSources);
      setExtraFields(d.extraFields);
      vehicleExtras = d.extras;
      photoEpochBump();
      hydratePhotos();
    })
    .catch(() => { /* enrichment is optional */ });
  return _extrasFileP;
}

/* ===== PER-YARD FRESHNESS (data/yard_health.json) =====
 * The scan time is global, but a yard's own list can lag it: the yard
 * stopped publishing, our source froze, or rows were carried forward.
 * yard_health records when each yard's list last CHANGED and its newest
 * set-out date. "List unchanged" now comes from the yard rows (YARD LIST
 * FRESHNESS below); yardFrozenSince (> 3 weekdays, owner 2026-10-30) is its
 * fallback for data files without those columns. A yard whose newest car is > 120 days old is
 * DORMANT: kept on the Yards tab with a warning, left out of the default
 * Cars list and the yard count (it isn't really being tracked). */
let yardHealth = {};
const DORMANT_DAYS = 120;
function yardFrozenSince(loc) {
  const h = yardHealth[loc];
  if (!h || !h.lastChangedAt || !liveScrapedAt) return null;
  const changed = Date.parse(h.lastChangedAt), scanned = Date.parse(liveScrapedAt);
  // Counted in weekdays: yards set out Mon-Fri, so a list last changed on
  // Friday is one weekday old on Monday, not three (2026-11-02).
  let weekdays = 0;
  const d = new Date(changed); d.setUTCHours(0, 0, 0, 0);
  const end = new Date(scanned); end.setUTCHours(0, 0, 0, 0);
  for (d.setUTCDate(d.getUTCDate() + 1); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) weekdays++;
  }
  return weekdays >= 3 ? new Date(changed) : null;
}
function formatYardDate(iso) {
  const d = parseYardDate(iso);
  return d ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : String(iso || '');
}
function yardDormant(loc) {
  const h = yardHealth[loc];
  if (!h || !h.newestDateAdded) return false;
  const d = parseYardDate(h.newestDateAdded);
  return !!d && (Date.now() - d.getTime()) > DORMANT_DAYS * 86400000;
}
fetch(DATA_BASE + 'data/yard_health.json')
  .then(r => (r.ok ? r.json() : null))
  .then(d => {
    if (!d || !d.yards) return;
    yardHealth = d.yards;
    updateCoverageCounts();
    renderLiveQuiet();
    if (document.getElementById('tab-yards').classList.contains('active')) renderYards();
  })
  .catch(() => { /* freshness labels are optional */ });

/* ===== YARD LIST FRESHNESS (the yard rows' listChangedAt / listState) =====
 * When each yard's own published list last CHANGED (a car added or
 * removed), from the yard rows of inv/manifest.json or inventory_live.json
 * (columns named in yardFields, written by scraper/yard_freshness.py). The
 * scan sets the state from full business days without a change, with the
 * thresholds measured on the scan history (ops/data.md, 2026-11-18):
 *   stale  (3+)   the car and the yard say so plainly, with a call-ahead
 *   frozen (10+)  its cars are also held back from Newest arrivals and every
 *                 "new" count; they stay listed and marked, and the yard's
 *                 own view (Yard filter, its card, its rows) shows them as usual
 * listFlushAt: a frozen list that then changed by 40%+ at once; its cars
 * listed on or before that day are not new arrivals. listReadAt: set when
 * the last scan could not read the yard (its last copy is shown).
 * Data without the columns (older files): yardFrozenSince's yard_health.json
 * rule, as "stale". */
let yardLists = null;   // { location: { state, changedAt, readAt, flushAt } }, or null
function setYardLists(yards, yardFields) {
  const f = Array.isArray(yardFields) ? yardFields : [];
  const iS = f.indexOf('listState');
  if (!Array.isArray(yards) || iS < 0) { yardLists = null; return; }
  const iL = f.indexOf('location') >= 0 ? f.indexOf('location') : 0;
  const iC = f.indexOf('listChangedAt'), iR = f.indexOf('listReadAt'), iF = f.indexOf('listFlushAt');
  const out = {};
  for (const y of yards) {
    if (!Array.isArray(y) || !y[iL]) continue;
    out[y[iL]] = { state: y[iS] || '', changedAt: iC >= 0 ? y[iC] : null, readAt: iR >= 0 ? y[iR] : null, flushAt: iF >= 0 ? y[iF] : null };
  }
  yardLists = out;
}
/** { state: 'stale'|'frozen', changed: Date, read: Date|null } for a yard
 * whose list has not changed for a while, else null. */
function yardListStale(loc) {
  if (yardLists) {
    const y = yardLists[loc];
    if (!y || (y.state !== 'stale' && y.state !== 'frozen')) return null;
    const changed = new Date(y.changedAt || NaN);
    if (isNaN(changed)) return null;
    const read = y.readAt ? new Date(y.readAt) : null;
    return { state: y.state, changed, read: read && !isNaN(read) ? read : null };
  }
  const f = yardFrozenSince(loc);
  return f ? { state: 'stale', changed: f, read: null } : null;
}
/** Not a new arrival: its yard's list is frozen, or the car came in with
 * that yard's flush (listed on or before the flush day). */
function arrivalHeld(v) {
  const y = yardLists && v && yardLists[v.location];
  if (!y) return false;
  if (y.state === 'frozen') return true;
  return !!(y.flushAt && v.dateAdded) && String(v.dateAdded).slice(0, 10) <= String(y.flushAt).slice(0, 10);
}
function isNewArrival(v) { return isNew(v.dateAdded) && !arrivalHeld(v); }
function listDateShort(d) {
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
/** The plain sentence, kind to the yard: what we saw, and what to do. */
function yardListSentence(s) {
  const read = s.read ? `, and we have not been able to read it since ${listDateShort(s.read)}` : '';
  return `This yard’s list has not changed since ${listDateShort(s.changed)}${read}. Call before you go.`;
}
function yardListNoteHtml(loc, cls) {
  const s = yardListStale(loc);
  if (!s) return '';
  const held = s.state === 'frozen' ? ' Until it changes, its cars are left out of Newest arrivals and alerts.' : '';
  return `<p class="long-listed list-note${cls ? ' ' + cls : ''}" role="note">${escapeHtml(yardListSentence(s) + held)}</p>`;
}
function yardListChipHtml(loc) {
  const s = yardListStale(loc);
  return s ? `<span class="badge badge-long" title="${escapeHtml(yardListSentence(s))}">List unchanged since ${escapeHtml(listDateShort(s.changed))}</span>` : '';
}

/* ===== MODEL LIFESPANS (data/model_lifespan.json) =====
 * Median days on the lot per model and per yard+model, from the scan's
 * departure history. A car's "Day N of ~X typical" uses the yard+model
 * median when that yard has retired enough of that model; the plain yard
 * figure otherwise. A model that leaves far faster than the yard's norm is
 * the closest signal the data gives to "what gets stripped first". */
let modelLifespan = null;
const LIFESPAN_FAST_RATIO = 0.7;
fetch(DATA_BASE + 'data/model_lifespan.json')
  .then(r => (r.ok ? r.json() : null))
  .then(d => { if (d && d.yards) { modelLifespan = d; renderLiveQuiet(); } })
  .catch(() => { /* optional */ });
function lifespanFor(v) {
  const ml = modelLifespan;
  if (ml && v.location && v.make && v.model) {
    const y = ml.yards[v.location];
    const m = y && y.models && y.models[v.make + '|' + v.model];
    if (m && m[0] > 0) {
      return { avg: m[0], basis: 'model-here', n: m[1], typical: y.typical || null,
        fast: !!(y.typical && m[0] <= LIFESPAN_FAST_RATIO * y.typical) };
    }
  }
  return yardLifespan(v.location, v.yardAvgLifespan, v.yardLifespanBasis);
}
/* Premium lots (UTPAP "(Premium)" rows) keep cars for months, so a chain or
 * all-yards average misleads there: they use only their own history (the
 * scan's yard figure, or this yard's own typical in model_lifespan.json),
 * else no lifespan at all. Other yards are unchanged. */
const isPremiumLot = (loc) => /\(premium\)\s*$/i.test(loc || '');
function yardLifespan(loc, avg, basis) {
  basis = basis || 'all';
  if (!isPremiumLot(loc)) return avg ? { avg, basis, fast: false } : null;
  if (avg && basis === 'yard') return { avg, basis, fast: false };
  const y = modelLifespan && modelLifespan.yards && modelLifespan.yards[loc];
  return y && y.typical > 0 ? { avg: y.typical, basis: 'yard', fast: false } : null;
}

/* ===== SALE DAYS (chain sale calendars -> data/sale_events.json) =====
 * Events come from each chain's own published calendar (Pick-n-Pull events
 * API, PYP deals pages) plus hand-verified manual entries. An event with
 * yard=null is chain-wide. Free feature for everyone — sale days are when
 * normal people plan yard trips, not a value leak. */
let saleEvents = [];
fetch(DATA_BASE + 'data/sale_events.json')
  .then(r => (r.ok ? r.json() : null))
  .then(d => {
    if (!d || !d.events || !d.events.length) return;
    saleEvents = d.events;
    if (liveLoaded) {
      renderLiveQuiet();
      if (document.getElementById('tab-yards').classList.contains('active')) renderYards();
    }
  })
  .catch(() => { /* sale calendar is optional enrichment */ });

const SALE_LOOKAHEAD_DAYS = 14;

/** Active or upcoming (≤14d) sale for a yard, else null. */
function saleForYard(location) {
  if (!saleEvents.length || !location) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const horizon = new Date(today.getTime() + SALE_LOOKAHEAD_DAYS * 86400000);
  let best = null;
  for (const ev of saleEvents) {
    const start = new Date(ev.start + 'T00:00:00');
    const end = new Date(ev.end + 'T23:59:59');
    if (end < today || start > horizon) continue;
    if (ev.yard ? ev.yard !== location : !location.startsWith(ev.chain)) continue;
    if (!best || start < new Date(best.start + 'T00:00:00')) best = ev;
  }
  return best;
}

function saleDateLabel(ev) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(ev.start + 'T00:00:00');
  const end = new Date(ev.end + 'T00:00:00');
  const fmt = d => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  // same-month ranges collapse: "Sep 25–27", not "Sep 25–Sep 27"
  const fmtEnd = d => d.getMonth() === start.getMonth()
    ? d.toLocaleDateString(undefined, { day: 'numeric' }) : fmt(d);
  if (start <= today && end >= today) {
    return +start === +end ? 'today' : `now &ndash; ${fmt(end)}`;
  }
  return +start === +end ? fmt(start) : `${fmt(start)}&ndash;${fmtEnd(end)}`;
}

function saleBadgeHtml(location) {
  const ev = saleForYard(location);
  if (!ev) return '';
  const label = (ev.pct ? ev.pct + '% off ' : 'Sale ') + saleDateLabel(ev);
  return ` <span class="sale-pill" title="${escapeHtml(ev.title || 'Sale')} &mdash; from the chain\u2019s published sale calendar">${ICON.tag}${label}</span>`;
}

/** Live-tab strip: sales at yards inside the current radius. */
function renderSaleStrip() {
  const strip = document.getElementById('sale-strip');
  if (!strip) return;
  if (!saleEvents.length || !liveLoaded || !activeZipCoords) { strip.style.display = 'none'; return; }
  const radius = effectiveRadiusMi();
  const rows = [];
  const seen = new Set();
  for (const y of buildYardDirectory()) {
    const ev = saleForYard(y.location);
    if (!ev) continue;
    const d = (y.lat != null && y.lng != null)
      ? haversineMiles(activeZipCoords.lat, activeZipCoords.lng, y.lat, y.lng) : null;
    if (radius && (d == null || d > radius)) continue;
    const key = y.location + ev.start;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({ y, ev, d });
  }
  if (!rows.length) { strip.style.display = 'none'; return; }
  rows.sort((a, b) => (a.ev.start < b.ev.start ? -1 : 1) || ((a.d ?? 1e9) - (b.d ?? 1e9)));
  const shown = rows.slice(0, 3);
  strip.innerHTML = shown.map(({ y, ev, d }) =>
    `<button type="button" class="sale-strip-row" data-loc="${escapeHtml(y.location)}">
       <span class="sale-pill">${ev.pct ? ev.pct + '% off' : 'Sale'}</span>
       <span class="sale-strip-yard">${escapeHtml(y.location)}</span>
       <span class="sale-strip-when">${saleDateLabel(ev)}${d != null ? ' &middot; ' + Math.round(d) + '\u00a0mi' : ''}</span>
     </button>`).join('')
    + (rows.length > shown.length ? `<div class="sale-strip-more">+${rows.length - shown.length} more sale${rows.length - shown.length > 1 ? 's' : ''} in range</div>` : '');
  strip.style.display = '';
}
document.getElementById('sale-strip').addEventListener('click', e => {
  const row = e.target.closest('.sale-strip-row');
  if (row) viewYardInLive(row.dataset.loc);
});

/* Insert photos into already-rendered cards (extras arrived after render). */
function hydratePhotos() {
  // Cards drew a plain steel badge before the extras arrived (data-pending):
  // redraw the slot in place (same box, so nothing below moves). Grid tiles
  // hold theirs in .tile-media (they were missed until 2026-12-14: no photo,
  // no colour until the next full render).
  const SLOT = ['.car-card[data-vkey] >', '.car-card[data-vkey] > .tile-media >', '.pf-row-card[data-vkey] >'].map(p => `${p} .photo-illo.card-photo[data-pending]`).join(', ');
  const boxes = [...document.querySelectorAll(SLOT)];
  const cardOf = (b) => b.closest('.car-card[data-vkey], .pf-row-card[data-vkey]');
  if (boxes.length && vehicleExtras) {
    const want = new Set(boxes.map(b => cardOf(b).dataset.vkey)), byKey = new Map();
    for (const v of liveInventory) { const k = vehicleKey(v); if (want.has(k)) byKey.set(k, v); }
    for (const box of boxes) {
      const card = cardOf(box), key = card.dataset.vkey, v = byKey.get(key);
      if (!v) continue;
      // A car with no extras row redraws too: it is now known to list none.
      const tile = box.parentElement.classList.contains('tile-media');
      box.outerHTML = tile ? tilePhotoHtml(v, key) : cardPhotoHtml(v, key);
      // A tile that now shows the band says in words what it lists.
      const spec = tile && card.querySelector(':scope > .tile-open > .tile-spec');
      if (spec) spec.textContent = tileShowsBand(v) ? tileSpecText(extrasFor(v)) : '';
    }
  }
  // The car screen drew its no-photo badge before the extras arrived (or
  // without a photo that has now come in): redraw once.
  const none = carDetailKey && document.querySelector('#car-detail .photo-box.photo-none');
  if (none && vehicleExtras) {
    const v = liveInventory.find(x => vehicleKey(x) === carDetailKey);
    const ex = v && extrasFor(v);
    if (v && (none.dataset.pending || (ex && ex[0] && photoInfo(ex[0])))) renderCarDetail();
  }
}
const INVENTORY_URL = DATA_BASE + 'data/inventory_live.json';
const INVENTORY_META_URL = DATA_BASE + 'data/inventory_meta.json';

/* In-flight guard: the boot load, the resume self-heal, an alert-tap entry,
 * and the manual refresh button can all ask at once — piggyback on the
 * running fetch instead of stacking multi-MB downloads.
 * Except when the load in flight does less than the new one asks
 * (invLoadCovers): then the new one runs right after it, once (asks that
 * pile up meanwhile are merged into it). The 2026-12-01 Orem 4Runner: the
 * alert tap reached the app a moment after a plain resume revalidation had
 * started, rode on it, and got its answer: the site's edge cache, still the
 * 09:37 scan, while the 14:35 scan the push came from was already live. */
let _invInFlight = null;
let _invInFlightOpts = null;
let _invQueued = null;   // { opts, p }: the one load waiting for the one in flight
/* Does load a (in flight) do all that load b asks? b.fresh needs a fetch
 * past the caches; b.quiet === false needs the new scan put on screen as
 * soon as the view's part is in (not a background swap). Pure (tested). */
function invLoadCovers(a, b) {
  a = a || {}; b = b || {};
  if (b.fresh && !a.fresh) return false;
  if (b.quiet === false && a.quiet !== false) return false;
  return true;
}
/* Two waiting asks as one: past the caches if either is, shown now if
 * either is, and the later of their scans. Pure (tested). */
function invMergeLoadOpts(a, b) {
  a = a || {}; b = b || {};
  const sa = Date.parse(a.scan || ''), sb = Date.parse(b.scan || '');
  return {
    fresh: !!(a.fresh || b.fresh),
    quiet: a.quiet === false || b.quiet === false ? false : (a.quiet === true || b.quiet === true ? true : null),
    scan: isFinite(sa) || isFinite(sb) ? (!isFinite(sb) || (isFinite(sa) && sa >= sb) ? a.scan : b.scan) : null,
  };
}
function loadLiveInventory(opts = {}) {
  if (_invInFlight) {
    if (invLoadCovers(_invInFlightOpts, opts)) return _invInFlight;
    if (_invQueued) { _invQueued.opts = invMergeLoadOpts(_invQueued.opts, opts); return _invQueued.p; }
    const q = { opts };
    q.p = _invInFlight.catch(() => {}).then(() => {
      if (_invQueued === q) _invQueued = null;
      return loadLiveInventory(q.opts);
    });
    _invQueued = q;
    return q.p;
  }
  _invInFlightOpts = opts;
  _invInFlight = _loadLiveInventory(opts).finally(() => { _invInFlight = null; _invInFlightOpts = null; invRetrySoon(); });
  return _invInFlight;
}
/* NO CARS ON SCREEN: TRY AGAIN BY ITSELF (2026-12-22). A phone that lost its
 * signal for a moment at launch stayed on "Couldn't load inventory" until
 * someone pulled to refresh (seen on the emulator; yards have bad signal).
 * While that screen shows: again after 4 s, 15 s, then once a minute, at once
 * when the device says it is back online, and on the return to the app.
 * Never while the app is hidden, and never once cars are on screen. */
const INV_RETRY_MS = [4000, 15000, 60000];
let _invRetries = 0, _invRetryTimer = null;
function invRetrySoon() {
  clearTimeout(_invRetryTimer);
  _invRetryTimer = null;
  if (liveLoaded) { _invRetries = 0; return; }
  _invRetryTimer = setTimeout(invRetryNow, INV_RETRY_MS[Math.min(_invRetries++, INV_RETRY_MS.length - 1)]);
}
function invRetryNow() {
  // _invRetryTimer is set only between a load that failed and the next one.
  if (!_invRetryTimer || liveLoaded || _invInFlight || document.visibilityState === 'hidden') return;
  loadLiveInventory({}).catch(() => { /* handled inside */ });
}
window.addEventListener('online', invRetryNow);
document.addEventListener('visibilitychange', invRetryNow);
/* The query that takes a fetch past every cache between the app and GitHub
 * Pages (the phone's HTTP cache, the site Worker's edge copy, Pages' own
 * CDN): unique per request, and naming the scan an alert came from, when
 * there is one, so the request says what it is for. One request per call;
 * nothing here repeats it. Pure (tested). */
function invBustQuery(scan, now) {
  const t = 't=' + (now || Date.now());
  return scan ? '?scan=' + encodeURIComponent(String(scan)) + '&' + t : '?' + t;
}

/* opts.fresh — bypass the HTTP cache outright (cache:'reload'); used when we
 *   KNOW a newer scan exists (the user arrived from a push alert that the
 *   scan commit itself triggered).
 * opts.quiet — override the apply mode: false forces a full re-render (alert
 *   entry must show the alerted car), true keeps a background refresh
 *   unobtrusive (resume self-heal). Default: quiet iff data was already on
 *   screen (the original behavior). */
/* ===== COULDN'T LOAD INVENTORY, COUNTED (2026-12-13, hub) =====
 * The first emulator runs of Android 1.13.7 opened to "Couldn't load
 * inventory": yardscout.io's bot check had answered the data requests with a
 * challenge page the app cannot read. Nothing said how often real visits see
 * that screen, or on which platform. Now each page load (an app launch or a
 * web visit) counts how its FIRST inventory load went, once:
 * inv-load/ok when car data went on screen (from the cache or the network),
 * inv-load/failed-<why> when the empty state in _loadLiveInventory was shown
 * instead. A later refresh in the same page load is not counted, so failed /
 * (ok + failed) is the share of visits that opened to the error. <why>:
 *   offline        the device said it had no connection
 *   http-<status>  the data host answered with an error status
 *   bad-data       the file arrived but did not parse
 *   network        anything else: no answer, or an answer the browser would
 *                  not hand over (a bot-check page without CORS headers)
 *   app-error      the data arrived and parsed, and putting it on screen
 *                  threw (our bug, not the connection)
 * The daily ops email shows it per platform (backend/src/ops_monitor.js,
 * "Inventory didn't load"). An anonymous daily +1 like every other counter;
 * store test devices and automated browsers send nothing (sendEvent). */
let _invOutcomeCounted = false;
function invLoadFailWhy(e, online) {
  if (online === false) return 'offline';
  const st = e ? Number(e.status) : NaN;
  if (Number.isInteger(st) && st >= 100 && st <= 599) return 'http-' + st;
  if (e && e.name === 'SyntaxError') return 'bad-data';
  return 'network';
}
function invCountOutcome(outcome) {
  if (_invOutcomeCounted) return;
  _invOutcomeCounted = true;
  track('inv-load/' + outcome);
}

async function _loadLiveInventory({ fresh = false, quiet = null, scan = null } = {}) {
  // Price lists no longer gate first paint: each loads when a yard in view
  // first needs it, and the cards fill their price lines in when it lands
  // (see LAZY YARD PRICE LISTS).

  // API mode (feature-flagged, see api.js): load tier-aware shards from the
  // backend instead of the public static file. Falls back to static on error.
  if (!IS_NATIVE && window.YSApi && YSApi.enabled()) {
    loadVehicleExtrasFile();
    try {
      const raw = await YSApi.fetchInventory();
      applyInventory(raw);
      invCountOutcome('ok');
      return;
    } catch (e) {
      console.log('API inventory failed, falling back to static:', e && e.message);
    }
  }

  // Radius-first: the shards around the user, then the rest in the
  // background (see RADIUS-FIRST INVENTORY below). Falls through to the
  // full file exactly as before when no shard manifest is published.
  try {
    // true: car data is on screen (or a quiet refresh of what is on screen).
    if (await loadShardedInventory({ fresh, quiet, scan })) { invCountOutcome('ok'); return; }
  } catch (e) { /* any shard-path surprise: the full file still works */ }
  loadVehicleExtrasFile();

  // Repeat visits: render instantly from the Cache API copy, then revalidate
  // in the background. (The service worker deliberately skips this file.)
  // Mid-session refetches (resume self-heal, alert entry, refresh button)
  // skip the cache re-apply — what's on screen IS the cached copy — and go
  // straight to the conditional network fetch.
  let shownScrapedAt = liveLoaded ? (liveScrapedAt || 'unknown') : null;
  let cache = null;
  try {
    if ('caches' in window) {
      cache = await caches.open(DATA_CACHE);
      if (!shownScrapedAt) {
        const hit = await cache.match(INVENTORY_URL);
        if (hit) {
          const raw = await hit.json();
          applyInventory(raw);
          shownScrapedAt = raw.scrapedAt || 'unknown';
          invCountOutcome('ok');
        }
      }
    }
  } catch (e) { /* cached copy unreadable — fall through to network */ }

  let applying = false;   // the data arrived; an error from here on is ours, not the network's
  try {
    // 'reload' bypasses the HTTP cache outright (alert entry — the push
    // proves a newer scan is published); 'no-cache' is a conditional
    // revalidation (GitHub Pages serves ETags, so it costs one 304 round
    // trip when nothing changed).
    // Cheap freshness probe first: the scan publishes a few-byte
    // inventory_meta.json beside the big file. When its scrapedAt matches
    // what's on screen there is nothing to download or parse — the old
    // path re-read and re-parsed the whole ~37 MB file just to learn that
    // (a 304 upstream still hands the browser the full cached body).
    if (shownScrapedAt && !fresh) {
      try {
        const mr = await fetch(INVENTORY_META_URL, { cache: 'no-cache' });
        if (mr.ok) {
          const meta = await mr.json();
          if (meta && meta.scrapedAt && meta.scrapedAt === shownScrapedAt) return; // nothing new
        }
      } catch (e) { /* meta missing/offline — fall through to the real check */ }
    }
    const resp = await fetch(INVENTORY_URL + (fresh ? invBustQuery(scan) : ''),
      fresh ? { cache: 'reload' } : (shownScrapedAt ? { cache: 'no-cache' } : {}));
    if (!resp.ok) { const err = new Error('not found'); err.status = resp.status; throw err; }
    // Write-through and parse concurrently; the cache write used to block
    // parsing for the full disk write.
    const putP = cache ? cache.put(INVENTORY_URL, resp.clone()).catch(() => { /* quota */ }) : null;
    const raw = await resp.json();
    if (putP) await putP;
    if (shownScrapedAt && (raw.scrapedAt || 'unknown') === shownScrapedAt) return; // nothing new
    applying = true;
    applyInventory(raw, { quiet: quiet != null ? quiet : !!shownScrapedAt });
    invCountOutcome('ok');
  } catch (e) {
    if (shownScrapedAt) return; // cached data already on screen — stay quiet
    invCountOutcome('failed-' + (applying ? 'app-error' : invLoadFailWhy(e, navigator.onLine)));
    liveLoaded = false;
    document.getElementById('live-stats-bar').innerHTML = '';
    document.getElementById('live-grid').innerHTML = `
      <div class="empty-state" style="grid-column: 1/-1;">
        <h3>Couldn\u2019t load inventory</h3>
        <p>The inventory data didn\u2019t load. Check your connection. We\u2019ll keep trying, or pull to refresh (or tap Refresh data in Filters).</p>
        <p style="margin-top:0.75rem;">If this keeps happening, the latest scan may still be publishing &mdash; try again in a few minutes.</p>
      </div>`;
  }
}

/* ===== RADIUS-FIRST INVENTORY (data/inv/) =====
 * The full inventory_live.json is ~44 MB (~9 MB gzipped): on a phone that
 * was a minute of skeleton cards before the first car. Every scan also
 * publishes the same data cut into ~40 geographic shards
 * (scraper/inventory_shards.py):
 *   inv/manifest.json  scan stamp, the yards table, which shard holds each
 *                      yard (a few KB)
 *   inv/partsets.json  the shared part-list table
 *   inv/shard-NN.json  one region's rows (identical to the full file's),
 *                      their global positions, and their vPIC + extras
 *   inv/keys-BB.json   hashed car keys -> shard, for #car= / #alert= links
 * The app fetches the manifest, then the shards whose yards fall inside the
 * current center + radius (plus the nearest yard's, for the "closest yard is
 * N mi away" message, and a deep-linked car's), renders, then loads the rest
 * one shard at a time in idle time until liveInventory is the whole scan in
 * its original order — from then on dropdowns, counts, watch matching and
 * Pro nationwide are exactly what the full file produced.
 *
 * Every file carries its scan's scrapedAt and is fetched as ?v=<scrapedAt>,
 * so HTTP / CDN caches can't mix scans; a file from another scan is rejected
 * and the load retried against a freshly fetched manifest. DATA_CACHE keeps
 * the manifest + shards for instant repeat launches (cache-first, then
 * revalidate against the network manifest — the old meta probe's job).
 * No manifest published (older data) -> the full-file path runs unchanged. */
const INV_BASE = DATA_BASE + 'data/inv/';
const INV_MANIFEST_URL = INV_BASE + 'manifest.json';

function _invPad(n) { return String(n).padStart(2, '0'); }
/* 32-bit FNV-1a over UTF-8 — must match fnv1a32() in scraper/inventory_shards.py. */
function _invHash(s) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(String(s))) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h >>> 0;
}
function _invValidManifest(m) {
  if (!m || m.schemaVersion !== 2 || m.shardLayout !== 1 || !m.scrapedAt) return false;
  if (!Array.isArray(m.yards) || !Array.isArray(m.yardShard) || m.yardShard.length !== m.yards.length) return false;
  if (!Array.isArray(m.shards) || !m.shards.length || !Array.isArray(m.yardCount)) return false;
  return m.shards.reduce((a, b) => a + b, 0) === m.vehicles;
}
function _invStaleError(name) {
  const e = new Error('inventory file from another scan: ' + name);
  e.stale = true;
  return e;
}

/* One file of the session's scan: the Cache API copy for a cache-sourced
 * session (when it is that scan's), else the network — ?v= makes the URL
 * unique per scan, so no HTTP or CDN cache layer can hand back another. */
async function _invGet(s, name, store = true) {
  const bare = INV_BASE + name;
  if (s.source === 'cache' && s.cache) {
    try {
      const hit = await s.cache.match(bare);
      const d = hit ? await hit.json() : null;
      if (d && d.scrapedAt === s.m.scrapedAt) return d;
    } catch (e) { /* unreadable copy — refetch */ }
  }
  const resp = await fetch(bare + '?v=' + encodeURIComponent(s.m.scrapedAt));
  if (!resp.ok) throw new Error('inventory file ' + resp.status + ': ' + name);
  const text = await resp.text();
  const d = JSON.parse(text);
  if (!d || d.scrapedAt !== s.m.scrapedAt) throw _invStaleError(name);
  if (store && s.cache) {
    s.cache.put(bare, new Response(text, { headers: { 'content-type': 'application/json' } }))
      .catch(() => { /* quota */ });
  }
  return d;
}

function _invPartSets(s) {
  if (!s.partSetsP) {
    s.partSetsP = _invGet(s, 'partsets.json')
      .then(d => { s.partSets = Array.isArray(d.partSets) ? d.partSets : []; })
      .catch(e => { s.partSetsP = null; throw e; });
  }
  return s.partSetsP;
}

/* Expand a shard's rows into vehicle objects (+ their global positions). */
function _invParseShard(s, i, sh) {
  const m = s.m, rows = sh.vehicles, deltas = sh.pos;
  if (sh.shard !== i || !Array.isArray(rows) || !Array.isArray(deltas)
      || deltas.length !== rows.length || rows.length !== m.shards[i]) {
    throw new Error('inventory shard ' + i + ' malformed');
  }
  const vp = sh.vpic || {}, ex = sh.extras || {};
  const vehicles = new Array(rows.length), pos = new Array(rows.length);
  let g = 0;
  for (let j = 0; j < rows.length; j++) {
    g += deltas[j];
    if (!(g >= 0 && g < m.vehicles)) throw new Error('inventory shard ' + i + ' malformed');
    pos[j] = g;
    const r = rows[j];
    vehicles[j] = expandV2Row(r, m.yards, s.partSets, vp[j]);
    if (ex[j]) s.extras[String(r[0])] = ex[j];
  }
  s.parsed.set(i, { vehicles, pos });
}

function _invLoadShard(s, i) {
  if (s.parsed.has(i)) return Promise.resolve();
  let p = s.inflight.get(i);
  if (!p) {
    p = Promise.all([_invGet(s, 'shard-' + _invPad(i) + '.json'), _invPartSets(s)])
      .then(([sh]) => {
        if (s.stopped || s.parsed.has(i)) return;
        _invParseShard(s, i, sh);
        if (s === _inv) invUpdateProgress();
      })
      .finally(() => s.inflight.delete(i));
    s.inflight.set(i, p);
  }
  return p;
}

/* Deep link (#car= share / #alert= push): which shard holds that car?
 * focus.shards: null = looking it up; [ids] = there (empty = not in this
 * scan); 'all' = no usable index, load everything; 'stale' = this scan was
 * superseded (the newer session looks again). */
function _invLookupFocus(s) {
  const key = focusedCarKey;
  if (!key) return null;
  if (s.focus && s.focus.key === key) return s.focus.p;
  const f = { key, shards: null, p: null };
  s.focus = f;
  f.p = (async () => {
    try {
      const h = _invHash(key);
      const kb = await _invGet(s, 'keys-' + _invPad(h % (s.m.keyBuckets || 64)) + '.json', false);
      const tok = ' ' + h.toString(36) + ' ', hits = [];
      for (const si of Object.keys(kb.s || {})) {
        if ((' ' + kb.s[si] + ' ').includes(tok)) hits.push(+si);
      }
      f.shards = hits;
    } catch (e) {
      f.shards = e && e.stale ? 'stale' : 'all';
      if (f.shards === 'stale' && s === _inv) loadLiveInventory({ fresh: true, quiet: true }).catch(() => {});
    }
    invKick();
  })();
  return f.p;
}

/* The shards the current view needs before it can render honestly.
 * radiusOnly: the Yards tab's view (a deep-linked car doesn't change it). */
function _invWanted(s, radiusOnly = false) {
  const m = s.m, want = new Set();
  if (!radiusOnly && focusedCarKey && !document.getElementById('tab-yards').classList.contains('active')) {
    // A deep link shows just that car: its shard is all the first screen
    // needs (nothing while the lookup runs; the radius around the user
    // follows right behind, nearest first).
    const f = s.focus && s.focus.key === focusedCarKey ? s.focus : null;
    if (f && f.shards === 'all') m.shards.forEach((_, i) => want.add(i));
    else if (f && Array.isArray(f.shards)) f.shards.forEach(i => want.add(i));
    return want;
  }
  const c = activeZipCoords;
  if (c) {
    // Nationwide (Pro "any distance") starts with the free radius around
    // the user; the rest streams in behind it.
    const r = effectiveRadiusMi() || FREE_MAX_RADIUS_MI;
    let best = -1, bestD = Infinity;
    for (let i = 0; i < m.yards.length; i++) {
      const y = m.yards[i];
      if (y[3] == null || y[4] == null) continue;
      const d = haversineMiles(c.lat, c.lng, y[3], y[4]);
      if (d <= r) want.add(m.yardShard[i]);
      if (d < bestD) { bestD = d; best = i; }
    }
    // An empty radius names the closest covered yard — load its shard too.
    if (best >= 0) want.add(m.yardShard[best]);
  } else if (isPro()) {
    // Pro without a location browses nationwide: any one region to start.
    want.add(s.parsed.size ? s.parsed.keys().next().value : 0);
  }
  // The car(s) an alert was opened for: their yards' regions come with the
  // first screen (ALERT ARRIVAL), wherever the watch reaches.
  if (!radiusOnly) for (const i of invAlertShards(m)) want.add(i);
  return want;
}
/* The regions holding the yards an alert's cars are at, by the yard names
 * the push carries (a name not in this scan's yards table adds nothing). */
function invAlertShards(m) {
  const a = alertArrival, out = [];
  if (!a || !Array.isArray(a.cars) || !a.cars.length || !m || !Array.isArray(m.yards) || !Array.isArray(m.yardShard)) return out;
  const li = Math.max(0, (Array.isArray(m.yardFields) ? m.yardFields : []).indexOf('location'));
  for (const c of a.cars) {
    if (!c || !c.yard) continue;
    const yi = m.yards.findIndex(y => Array.isArray(y) && y[li] === c.yard);
    if (yi >= 0 && Number.isInteger(m.yardShard[yi])) out.push(m.yardShard[yi]);
  }
  return out;
}

/* Next background shard: nearest to the user first (a widened radius then
 * finds its data already in), else in file order. */
function _invNextShard(s) {
  const m = s.m, c = activeZipCoords;
  let best = null, bestD = Infinity;
  for (let i = 0; i < m.shards.length; i++) {
    if (s.parsed.has(i) || s.inflight.has(i)) continue;
    let d = i;
    if (c) {
      d = Infinity;
      for (const yi of s.shardYards[i]) {
        const y = m.yards[yi];
        if (y[3] != null && y[4] != null) d = Math.min(d, haversineMiles(c.lat, c.lng, y[3], y[4]));
      }
    }
    if (best == null || d < bestD) { best = i; bestD = d; }
  }
  return best;
}

/* Is the Live (or, focus:false, the Yards) view still waiting on shards? */
function invViewPending({ focus = true } = {}) {
  const s = _inv;
  if (!s || s.done) return false;
  if (focus && focusedCarKey) {
    if (liveInventory.some(x => vehicleKey(x) === focusedCarKey || String(x.id) === focusedCarKey)) return false;
    const f = s.focus && s.focus.key === focusedCarKey ? s.focus : null;
    if (!f) { _invLookupFocus(s); return true; }
    if (Array.isArray(f.shards)) {
      if (f.shards.some(i => !s.applied.has(i))) return true;
      if (!f.shards.length) return false;   // not in this scan: the honest "gone" message
      f.shards = 'all';                     // indexed but absent (hash collision): load everything
      return true;
    }
    return true;                            // looking up, superseded, or loading everything
  }
  for (const i of _invWanted(s, !focus)) if (!s.applied.has(i)) return true;
  return false;
}

/* The view changed (zip, radius, deep link): fetch what it needs now rather
 * than after the background shard in flight. */
let _invKickT = 0;
function invKick() {
  if (_invKickT) return;
  _invKickT = setTimeout(() => {
    _invKickT = 0;
    for (const s of [_invNext, _inv]) {
      if (!s || s.done || s.stopped || s.failed) continue;
      if (focusedCarKey) _invLookupFocus(s);
      const want = [..._invWanted(s)].filter(i => !s.parsed.has(i));
      if (want.length) {
        Promise.all(want.map(i => _invLoadShard(s, i)))
          .then(() => _invMaybeApply(s), () => { /* the pump retries */ });
      } else {
        _invMaybeApply(s);
      }
      if (s.onView) s.onView();   // a pump holding for a view (see _invNoView)
      if (!s.pumping) _invPump(s);
    }
  }, 0);
}

function _invIdle() {
  return new Promise(res => {
    if (window.requestIdleCallback) requestIdleCallback(() => res(), { timeout: 1000 });
    else setTimeout(res, 30);
  });
}

/* Loader loop: the view's shards first (in parallel), then everything else
 * in idle time, nearest first, two in flight (one downloads while the other
 * parses, so the link never sits idle). Re-reads the view every turn, so a
 * zip entered mid-load is served next. */
const INV_BACKGROUND_PARALLEL = 2;
function _invNoView() {
  return !activeZipCoords && !isPro() && !focusedCarKey && !alertArrival && !loadWatchlist().length;
}
async function _invPump(s) {
  if (s.pumping) return;
  s.pumping = true;
  let tries = 0, bgErr = null;
  const settle = () => Promise.race([...s.inflight.values()]).catch(() => {});
  try {
    while (!s.stopped && !s.failed && !s.done) {
      try {
        if (bgErr) { const e = bgErr; bgErr = null; throw e; }
        const fp = focusedCarKey ? _invLookupFocus(s) : null;
        const want = [..._invWanted(s)].filter(i => !s.parsed.has(i));
        if (want.length || (fp && s.focus.shards === null)) {
          await Promise.all(want.map(i => _invLoadShard(s, i)).concat(fp ? [fp] : []));
          _invMaybeApply(s);
          tries = 0;
          continue;
        }
        _invMaybeApply(s);
        if (s.done || s.stopped || s.failed) break;
        if (s.inflight.size >= INV_BACKGROUND_PARALLEL) { await settle(); continue; }
        // No view yet (2026-10-30): a free visitor who hasn't entered a zip
        // sees nothing, so background regions bought nothing — and once the
        // price lists stopped loading up front, two of them were mid-download
        // when the zip arrived, holding up that zip's own shards (1.6 Mbps:
        // first card 27 s -> 31 s after a 5 s pause to type). Wait for a
        // view (invKick wakes this); watches still need the whole scan.
        if (_invNoView()) { await new Promise(r => { s.onView = r; }); s.onView = null; continue; }
        const next = _invNextShard(s);
        if (next == null) {
          if (!s.inflight.size) break;      // all parsed
          await settle();
          continue;
        }
        await _invIdle();
        if (s.stopped || s.parsed.has(next) || s.inflight.has(next)) continue;
        _invLoadShard(s, next).then(() => { tries = 0; }, e => { bgErr = bgErr || e; });
      } catch (e) {
        if ((e && e.stale) || ++tries > 3) throw e;
        await new Promise(r => setTimeout(r, 2000 * tries));
      }
    }
  } catch (e) {
    _invFail(s, e);
  } finally {
    s.pumping = false;
  }
}

function _invStart(m, { source, cache, quiet, fresh }) {
  // A background refresh (data already on screen) swaps in only once the
  // whole new scan is loaded — the full file's quiet-swap behavior. A first
  // load, an explicit refresh, an alert entry, or a screen the old session
  // can't serve (failed, or a deep link its superseded scan can't look up)
  // shows the new scan as soon as the view's shards are in.
  const stuck = !!(_inv && (_inv.failed
    || (focusedCarKey && _inv.focus && _inv.focus.key === focusedCarKey && _inv.focus.shards === 'stale')));
  const swap = (quiet && liveLoaded && !fresh && !stuck) ? 'complete' : 'partial';
  const s = {
    m, source, cache, quiet: !!quiet, swap,
    parsed: new Map(), inflight: new Map(), applied: new Set(), extras: {},
    shardYards: m.shards.map(() => []),
    partSetsP: null, partSets: null, focus: null,
    pumping: false, shown: false, done: false, stopped: false, failed: null,
  };
  m.yardShard.forEach((sh, yi) => { if (s.shardYards[sh]) s.shardYards[sh].push(yi); });
  s.shownP = new Promise((res, rej) => { s.onShown = res; s.onFail = rej; });
  s.shownP.catch(() => { /* awaited (and handled) by loadShardedInventory */ });
  if (_invNext) _invStop(_invNext);
  if (swap === 'partial' && _inv) _inv.stopped = true;   // about to be replaced
  _invNext = s;
  placeYardResolve(m);   // a #yard= link's place comes from this yards table
  _invPump(s);
  return s;
}

function _invStop(s) {
  s.stopped = true;
  if (!s.shown && s.onFail) s.onFail(new Error('superseded'));
}

function _invFail(s, e) {
  if (s.failed || s.stopped) return;
  s.failed = e || new Error('inventory shards failed');
  if (s === _invNext || !s.shown) {
    if (_invNext === s) _invNext = null;
    // The session it was replacing keeps the screen (and its loading).
    if (_inv && _inv.stopped && !_inv.done && !_inv.failed) { _inv.stopped = false; _invPump(_inv); }
    if (s.onFail) s.onFail(s.failed);
    return;
  }
  // On screen: keep what's there, say the rest didn't load.
  invUpdateProgress();
  if (invViewPending()) renderLive();
  if (document.getElementById('tab-yards').classList.contains('active')) renderYards();
  // A newer scan replaced these files mid-load: switch to it.
  if (s.failed.stale) loadLiveInventory({ fresh: true, quiet: true }).catch(() => {});
}

/* Put a session's parsed shards on screen, in the full file's row order. */
function _invApply(s) {
  const m = s.m, all = new Array(m.vehicles);
  for (const { vehicles, pos } of s.parsed.values()) {
    for (let j = 0; j < vehicles.length; j++) all[pos[j]] = vehicles[j];
  }
  const inv = [];
  for (let g = 0; g < all.length; g++) if (all[g]) inv.push(all[g]);
  const complete = s.parsed.size === m.shards.length;
  if (complete && inv.length !== m.vehicles) throw new Error('inventory shards overlap');
  liveInventory = inv;
  liveComplete = complete;
  liveScrapedAt = m.scrapedAt;
  applyPricesReviewed(m.pricesLastReviewed);
  setPublishedPhotoSources(m.photoSources);
  setNoPickModels(m.noPickModels);
  setModelYears(m.modelYears);
  setNotableTrims(m.notableTrims);
  setYardLists(m.yards, m.yardFields);
  vehicleExtras = s.extras;
  photoEpochBump();
  s.applied = new Set(s.parsed.keys());
  if (complete) s.done = true;
}

/* Called whenever shards land or the view changes: promote a loading
 * session to the screen once it can show the view, re-apply when the view
 * gained shards, finish when the whole scan is in. */
function _invMaybeApply(s) {
  if (s.stopped || s.failed || s.done) return;
  const all = s.parsed.size === s.m.shards.length;
  const promote = s === _invNext;
  if (!promote && s !== _inv) return;
  if (promote && !all && s.swap === 'complete') return;
  if (!all) {
    let fresh = !s.shown;
    for (const i of _invWanted(s)) {
      if (!s.parsed.has(i)) return;
      if (!s.applied.has(i)) fresh = true;
    }
    if (!fresh) return;
    // A deep link waits for its lookup, so the first screen is the car.
    if (promote && focusedCarKey
        && (!s.focus || s.focus.key !== focusedCarKey || s.focus.shards === null)) return;
  }
  const first = !s.shown;
  const livePending = !first && all && invViewPending();
  const yardsPending = !first && all && invViewPending({ focus: false });
  try { _invApply(s); } catch (e) { _invFail(s, e); return; }
  if (promote) {
    if (_inv && _inv !== s) _inv.stopped = true;
    _inv = s;
    _invNext = null;
  }
  s.shown = true;
  // First screen: like the full file's apply. The view gained shards: the
  // user changed it and is waiting on exactly this, so render. The last
  // regions arrived in the background: the same unobtrusive re-render as a
  // background refresh (the user may be mid-scroll).
  afterInventoryChange({ quiet: first ? s.quiet : (all ? true : false) });
  hydratePhotos();
  if (first) { _invShown(s); return; }
  if (!all) return;
  if (livePending) renderLive();
  if (!s.quiet) {
    // The first complete view of this scan: what a full-file load did up front.
    checkAndNotify();
    updateAlertsBadge();
    if (document.getElementById('tab-alerts').classList.contains('active')) renderAlerts();
  }
  if ((!s.quiet || yardsPending) && document.getElementById('tab-yards').classList.contains('active')) renderYards();
}

function _invShown(s) {
  if (s.onShown) s.onShown();
  if (!s.cache) return;
  // The next cold start draws from these (its shards were stored as they came).
  if (s.source === 'net') {
    s.cache.put(INV_MANIFEST_URL, new Response(JSON.stringify(s.m), { headers: { 'content-type': 'application/json' } }))
      .catch(() => { /* quota */ });
  }
  // The pre-shard full-file copy is dead weight from here on.
  s.cache.delete(INVENTORY_URL).catch(() => {});
}

/* Small status line while only part of the country is loaded. */
function invUpdateProgress() {
  const s = _inv;
  const show = !!(s && s.shown && !s.done);
  let el = document.getElementById('inv-progress');
  if (!el) {
    const anchor = document.getElementById('stale-banner');
    if (!show || !anchor || !anchor.parentNode) return;
    el = document.createElement('div');
    el.id = 'inv-progress';
    el.setAttribute('role', 'status');
    anchor.parentNode.insertBefore(el, anchor.nextSibling);
  }
  if (!show) { el.style.display = 'none'; return; }
  el.classList.toggle('failed', !!s.failed);
  el.textContent = s.failed
    ? 'Some far-away yards didn’t load — tap Refresh data to try again.'
    : `Loading the rest of the inventory… ${s.parsed.size} of ${s.m.shards.length} regions`;
  el.style.display = '';
}

/* Returns true when the shard path handled this load (rendered, or nothing
 * new), false when the caller should use the full file (no manifest
 * published, or the shards couldn't be loaded and nothing is on screen). */
async function loadShardedInventory({ fresh = false, quiet = null, scan = null } = {}) {
  let cache = null;
  try { if ('caches' in window) cache = await caches.open(DATA_CACHE); } catch (e) { cache = null; }
  let shownAt = liveLoaded ? (liveScrapedAt || 'unknown') : null;

  // Repeat launch: draw from the cached shards first, then revalidate.
  if (!shownAt && cache) {
    let cm = null;
    try { const hit = await cache.match(INV_MANIFEST_URL); cm = hit ? await hit.json() : null; } catch (e) { cm = null; }
    if (_invValidManifest(cm)) {
      const s = _invStart(cm, { source: 'cache', cache, quiet: false });
      try { await s.shownP; shownAt = cm.scrapedAt; } catch (e) { /* incomplete cache — use the network */ }
    }
  }

  let m = null;
  try {
    // 'no-cache' revalidates (a 304 when nothing changed), but the site
    // Worker answers it from its edge copy (up to 5 minutes old) and the
    // browser keeps /data/ files 4 hours. fresh: a push alert proves a newer
    // scan exists — skip every cache layer, the edge included (unique URL,
    // naming the alert's scan: invBustQuery).
    const r = await fetch(INV_MANIFEST_URL + (fresh ? invBustQuery(scan) : ''),
      { cache: fresh ? 'reload' : 'no-cache' });
    if (r.ok) m = await r.json();
  } catch (e) { m = null; }
  if (!_invValidManifest(m)) return !!(shownAt && _inv);   // offline with shards on screen: stay quiet

  if (shownAt && m.scrapedAt === shownAt) {
    // Nothing new. Resume a background load that stalled (offline, flaky).
    if (_inv && !_inv.done && _inv.failed && !_inv.failed.stale) {
      _inv.failed = null;
      _inv.stopped = false;
      _invPump(_inv);
      invUpdateProgress();
    } else if (_inv && !_inv.done) {
      invKick();
    }
    return true;
  }

  // This very scan is already loading as a background refresh (a resume
  // found it a moment earlier; it would go on screen only once the whole
  // country is in, minutes on a phone). An alert entry needs it now: let
  // that load show the view as soon as the view's part is in, rather than
  // start it over.
  const bg = _invNext;
  if (bg && bg.m.scrapedAt === m.scrapedAt && bg.swap === 'complete' && !bg.stopped && !bg.failed
      && (fresh || quiet === false)) {
    bg.swap = 'partial';
    if (quiet === false) bg.quiet = false;
    invKick();
    try { await bg.shownP; return true; } catch (e) { return !!shownAt; }
  }

  const s = _invStart(m, { source: 'net', cache, quiet: quiet != null ? quiet : !!shownAt, fresh });
  if (s.swap === 'complete') return true;   // background refresh: swaps in when complete
  try {
    await s.shownP;
    return true;
  } catch (e) {
    // The CDN handed out a stale manifest next to newer shards: once more,
    // straight from the origin.
    if (e && e.stale && !fresh) return loadShardedInventory({ fresh: true, quiet, scan });
    return !!shownAt;
  }
}

/* ===== RESUME SELF-HEAL =====
 * The inventory only revalidated at launch, so an app resumed after hours in
 * the background kept presenting a superseded scan as live. On resume, if
 * the loaded scan is over an hour old, revalidate in the background: a
 * conditional request (ETag) when nothing changed, a quiet in-place swap
 * when a newer scan published. Keeps the "SCANNED xH AGO" fact chips honest. There is deliberately NO
 * periodic timer — launch + resume + alert entry + the manual refresh button
 * cover every way stale data meets eyeballs, without idle-drain. */
const RESUME_STALE_MS = 60 * 60 * 1000;          // scans publish every ~4-6h
const RESUME_THROTTLE_MS = 5 * 60 * 1000;        // visibility flaps; don't hammer
let _lastResumeRefresh = 0;

const ALERT_RESUME_THROTTLE_MS = 60 * 1000;     // one fetch per return to the app, not per visibility flap
let _lastAlertResume = 0;
function refreshIfStale() {
  // "From your alert" is about that visit: after half a day it goes.
  if (alertArrival && Date.now() - alertArrival.at > ALERT_ARRIVAL_MAX_MS) {
    alertArrival = null;
    if (alertsTabActive()) renderAlerts();
  }
  if (!liveLoaded || !liveScrapedAt) return;     // boot path owns the first load
  // An alert this phone opened (or received while open) came from a scan
  // the data on screen does not have yet: fetch that scan past the caches,
  // once per return to the app (ALERT ARRIVAL). No timer repeats it.
  const pend = alertPendingLoad();
  if (pend && alertScanNewer(pend.scan, liveScrapedAt)) {
    if (Date.now() - _lastAlertResume < ALERT_RESUME_THROTTLE_MS) return;
    _lastAlertResume = Date.now();
    alertArrivalLoad(pend, { quiet: true });
    return;
  }
  const age = Date.now() - new Date(liveScrapedAt).getTime();
  if (!isFinite(age) || age < RESUME_STALE_MS) return;
  if (Date.now() - _lastResumeRefresh < RESUME_THROTTLE_MS) return;
  _lastResumeRefresh = Date.now();
  loadLiveInventory({ quiet: true }).catch(() => { /* retried on next resume */ });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshIfStale();
});
// Capacitor/Cordova fire a document 'resume' event on app foreground; where
// it never fires, the visibilitychange above covers the same transition.
document.addEventListener('resume', refreshIfStale);

/* Coverage transparency: the yard count shown in the zip banner / footer is
 * computed from the live data, never hardcoded. */
/* A yard counts toward the public yard number only if its list changed (a
 * car added or removed) within the last 30 days (owner, 2026-11-30, "Yes,
 * whatever you think", to counting only yards people can really use). A
 * quieter yard stays listed and marked as before; only the count leaves it
 * out. The date is the yard row's listChangedAt, else yard_health's. */
const COUNT_QUIET_DAYS = 30;
function yardQuietLong(loc) {
  const l = yardLists && yardLists[loc];
  const h = yardHealth[loc];
  const iso = (l && l.changedAt) || (h && (h.listChangedAt || h.lastChangedAt));
  if (!iso) return false;
  const t = Date.parse(iso);
  const ref = liveScrapedAt ? Date.parse(liveScrapedAt) : Date.now();
  return Number.isFinite(t) && Number.isFinite(ref) && (ref - t) > COUNT_QUIET_DAYS * 86400000;
}
function yardCountable(loc) { return !yardDormant(loc) && !yardQuietLong(loc); }
function coverageYardCount() {
  // Radius-first: until the whole scan is in, count from the shard
  // manifest's yards table (the same yards the full data will have).
  if (!liveComplete && _inv) {
    const m = _inv.m;
    return new Set(m.yards.filter((y, i) => m.yardCount[i] > 0).map(y => y[0])
      .filter(l => l && yardCountable(l))).size;
  }
  return new Set(liveInventory.map(v => v.location).filter(l => l && yardCountable(l))).size;
}
/* Marketing surfaces (zip banner, header ticker, about copy) show a rounded
 * tier that auto-scales with coverage — floored to the nearest 10 with a
 * plus ("210+" at 212 yards, "250+" when we get there) so nobody maintains
 * an exact number in copy. Analytical surfaces (Yards tab stat cards) keep
 * the exact count. */
function yardCountDisplay() {
  const n = coverageYardCount();
  if (!n) return '';
  return n >= 10 ? `${Math.floor(n / 10) * 10}+` : String(n);
}
function updateCoverageCounts() {
  const disp = yardCountDisplay();
  if (!disp) return;
  document.querySelectorAll('.coverage-count').forEach(el => { el.textContent = disp; });
  startHeadTicker();
}

/* Header data plate: instead of one static line, the spec line under the
 * wordmark stamps through a rotation of real numbers pulled from the live
 * data — like reading fields off an equipment plate one at a time. Every
 * fact is computed, never hardcoded. */
let _headTickerTimer = null;
let _headTickerIdx = 0;
function headTickerFacts() {
  const facts = [];
  // Radius-first: the national totals come from the shard manifest until
  // the whole scan is in; the this-week count waits for it.
  const cars = (!liveComplete && _inv) ? _inv.m.vehicles : liveInventory.length;
  const nDisp = yardCountDisplay();
  if (cars) facts.push(`${cars.toLocaleString()} CARS ON ROW`);
  if (nDisp) facts.push(`${nDisp} YARDS TRACKED`);
  const { fresh, near } = headTickerHeavy();
  if (fresh && liveComplete) facts.push(`${fresh.toLocaleString()} NEW THIS WEEK`);   // "SET OUT THIS WEEK" clipped on phones
  if (near) facts.push(`${near} YARD${near === 1 ? '' : 'S'} IN YOUR RANGE`);
  const ts = Date.parse(liveScrapedAt || '');
  if (ts) {
    const hrs = Math.max(0, Math.round((Date.now() - ts) / 3600000));
    facts.push(hrs < 1 ? 'SCANNED UNDER AN HOUR AGO'
      : hrs < 48 ? `SCANNED ${hrs}H AGO`
      : `SCANNED ${Math.round(hrs / 24)}D AGO`);
  }
  return facts;
}
/* The two full-inventory passes (fresh-this-week count, yards in range) are
 * memoised on what can change them; the 5 s tick only rotates the text. */
let _headHeavyKey = null, _headHeavyVal = { fresh: 0, near: 0 };
function headTickerHeavy() {
  const r = activeZipCoords ? effectiveRadiusMi() : null;
  const key = [liveScrapedAt, liveInventory.length, activeZipCoords && activeZipCoords.lat,
    activeZipCoords && activeZipCoords.lng, r, Math.floor(Date.now() / 3600000)].join('|');
  if (key === _headHeavyKey) return _headHeavyVal;
  const weekAgo = Date.now() - 7 * 86400000;
  const fresh = liveInventory.reduce((k, v) => k + (yardDateMs(v.dateAdded) >= weekAgo && !arrivalHeld(v) ? 1 : 0), 0);
  let near = 0;
  if (activeZipCoords) {
    near = new Set(liveInventory
      .filter(v => v.lat != null && haversineMiles(activeZipCoords.lat, activeZipCoords.lng, v.lat, v.lng) <= r)
      .map(v => v.location)).size;
  }
  _headHeavyKey = key;
  _headHeavyVal = { fresh, near };
  return _headHeavyVal;
}
function startHeadTicker() {
  const spec = document.getElementById('head-spec');
  if (!spec) return;
  const show = () => {
    const facts = headTickerFacts();
    if (!facts.length) return;
    _headTickerIdx = _headTickerIdx % facts.length;
    spec.classList.add('spec-swap');
    setTimeout(() => {
      spec.textContent = facts[_headTickerIdx];
      spec.classList.remove('spec-swap');
      _headTickerIdx += 1;
    }, 260);
  };
  if (_headTickerTimer) return;         // already running; facts refresh per tick
  const facts = headTickerFacts();
  if (facts.length) { spec.textContent = facts[0]; _headTickerIdx = 1; }
  _headTickerTimer = setInterval(show, 5000);
  // No point rotating a header nobody can see; resume on return.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { clearInterval(_headTickerTimer); _headTickerTimer = null; }
    else if (!_headTickerTimer) _headTickerTimer = setInterval(show, 5000);
  });
}

/* One-tap actions for the out-of-range empty state. */
function jhWidenRadius(mi) {
  const sel = document.getElementById('live-radius');
  // Free users can only widen to free tiers (≤ 250 mi); 500 mi and "any
  // distance" are Pro, so nothing wide enough gets the honest pitch instead.
  const opts = [...sel.options].map(o => parseFloat(o.value))
    .filter(v => !isNaN(v) && (isPro() || v <= FREE_MAX_RADIUS_MI));
  const fit = opts.find(v => v >= mi);
  if (fit == null && !isPro()) { openUpgradeSheet('widen-radius-nationwide'); return; }
  sel.value = fit != null ? String(fit) : '';
  renderLive();
}
function jhShowNationwide() {
  if (!isPro()) { openUpgradeSheet('nationwide-browse'); return; }
  document.getElementById('live-radius').value = '';
  renderLive();
}

/* Free tier is always radius-scoped: no location means no cars, and "Any
 * distance" (nationwide) is a Pro feature. Pro gets the raw select value,
 * where empty = unlimited. */
const FREE_MAX_RADIUS_MI = 250;
/* The radius select ships at 100 mi (the `selected` option in index.html).
 * Filter badges count only what the user CHANGED from its default — a fresh
 * install must not wear a "Filters 1" badge (owner request 2026-10-26). */
const DEFAULT_RADIUS = '100';
/* One line under Make and Model saying what the lists hold: only makes and
 * models with a car inside the search distance. Without it, a model missing
 * from the list reads as "the app doesn't have it" (r/XTerra, 2026-11-13).
 * Hidden with no location or with no distance limit (Pro, "Any distance"). */
function updateScopeHint() {
  const wrap = document.getElementById('live-scope-hint-wrap');
  if (!wrap) return;
  const r = effectiveRadiusMi();
  const show = !!(activeZipCoords && r);
  wrap.hidden = !show;
  if (show) document.getElementById('live-scope-hint').textContent =
    `Only makes and models within ${r}\u00a0mi are listed. Widen the distance to see more.`;
}
function effectiveRadiusMi() {
  const raw = parseFloat(document.getElementById('live-radius').value) || null;
  if (isPro()) return raw;
  return raw ? Math.min(raw, FREE_MAX_RADIUS_MI) : FREE_MAX_RADIUS_MI;
}

/* Feed placeholder pseudo-makes that would look broken in a picker
 * ("Misc" rows are Pull-A-Part's "1977 CAR" / "Commercial Truck" stubs).
 * The cars stay browsable under "All makes"; they just don't get a
 * dropdown entry. */
const JUNK_MAKES = new Set(['misc', 'miscellaneous', 'unknown', 'other', '', 'trailer', 'atv / motorcycle', 'motorcycle']);

/* Vehicles inside the current center+radius — the population for the Make
 * and Model dropdowns, so the picker never offers a brand with zero cars
 * near you. Cached per scope, same pattern as the yard filter. */
let _makeScopeKey = null;
let _scopedVehicles = [];
function refreshScopedInventory() {
  const radius = effectiveRadiusMi();
  const key = activeZipCoords
    ? activeZipCoords.lat + ',' + activeZipCoords.lng + ',' + (radius || 'any')
    : 'none';
  if (key === _makeScopeKey) return;
  _makeScopeKey = key;
  _scopedVehicles = !activeZipCoords ? [] : liveInventory.filter(v => {
    if (!radius) return true;   // "Any distance" (Pro) = nationwide
    const d = vehicleDistanceMi(v);
    return d != null && d <= radius;
  });
  populateLiveMakeFilter();
}

function populateLiveMakeFilter() {
  const sel = document.getElementById('live-filter-make');
  const prev = sel.value;
  const counts = new Map();
  for (const v of _scopedVehicles) {
    if (!v.make || JUNK_MAKES.has(v.make.toLowerCase())) continue;
    counts.set(v.make, (counts.get(v.make) || 0) + 1);
  }
  sel.innerHTML = '<option value="">All makes</option>';
  const pro = isPro();
  [...counts.keys()].sort().forEach(m => {
    const opt = document.createElement('option');
    opt.value = m;
    // Inventory counts are intel — Pro sees them, free gets a clean list.
    opt.textContent = pro ? m + ' (' + counts.get(m) + ')' : m;
    sel.appendChild(opt);
  });
  sel.value = counts.has(prev) ? prev : '';
  populateModelFilter();
  populateYearFilters();
}

/* Model cascade, multi-select: the panel only ever lists the chosen make's
 * models that exist within the current radius — picked from real inventory so
 * there's nothing to misspell. Check any number of models (e.g. Tacoma +
 * 4Runner + Land Cruiser); empty selection = all models. Disabled until a
 * make is chosen. */
let selectedModels = new Set();
// Car search (see CAR SEARCH): a #cars= link waiting for a location and the
// view's inventory, and the filter state the search box last showed.
let carsIntent = null;
let _csSyncKey = null;

/* Yard inventory systems disagree on model naming — most still file the WRX
 * as an Impreza trim (true until 2015), so the same car shows up as "WRX",
 * "Impreza WRX", or "Impreza" depending on the yard. This table merges the
 * *spellings* into one filter entry per real model. It can't catch cars
 * filed under the plain parent name (a 2016 WRX typed as "Impreza") — that
 * needs the VIN decode and is a separate project. Keys are lowercase. */
const MODEL_ALIASES = {
  subaru: {
    'impreza wrx': 'WRX',
    'wrx': 'WRX',
    'impreza wrx sti': 'WRX STI',
    'impreza sti': 'WRX STI',
    'wrx sti': 'WRX STI',
    'xv crosstrek': 'Crosstrek',
    'crosstrek': 'Crosstrek',
  },
  mazda: {
    'mx-5 miata': 'Miata (MX-5)',
    'mx-5': 'Miata (MX-5)',
    'mx5': 'Miata (MX-5)',
    'miata': 'Miata (MX-5)',
  },
};

/* 2026-10 model merge — mirror of the scraper's normalize_model output for
 * every pre-merge inventory spelling whose canonical form differs beyond
 * case ('Mazda 3'->'Mazda3', 'F250Sd Pickup'->'F-250 Super Duty', 'BMW
 * 328i'->'328i', 'Charger Lc'->'Charger'...). The inventory now ships
 * canonical models; this map exists so WATCHES saved BEFORE the merge keep
 * matching at comparison time — same approach as MAKE_ALIASES (fa3480c).
 * Outer keys: squashed canonical make; inner keys: squashed old model.
 * Generated from the full pre-merge inventory audit (2026-10-22); keep in
 * sync with scraper/test_model_normalization.py. */
const MODEL_RENAMES_2026_10 = {
  "acura": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "32tl": "TL", "25tl": "TL", "35rl": "RL", "32cl": "CL", "30cl": "CL", "22cl": "CL",
    "23cl": "CL", "17el": "EL", "16el": "EL",
  },
  "alfaromeo": {
    "alfaromeogtv6": "Gtv-6",
  },
  "audi": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "news4": "S4",
    "audi4000": "4000", "audia3": "A3", "audia4": "A4", "audia5": "A5", "audia6": "A6",
    "audia8": "A8", "audiallroad": "Allroad", "audicabriolet": "Cabriolet", "audiq3": "Q3",
    "audiq5": "Q5", "audiq7": "Q7", "audis3": "S3", "audis5": "S5", "auditt": "TT",
  },
  "bmw": {
    // 2026-11-04 collision audit (data-quality workstream)
    "325i": "325i",
    "525ia": "525i", "530ia": "530i", "bmw128i": "128i", "bmw318i": "318i", "bmw320i": "320i",
    "bmw323i": "323i", "bmw325i": "325i", "bmw328i": "328i", "bmw330i": "330i",
    "bmw335i": "335i", "bmw430i": "430i", "bmw525i": "525i", "bmw528e": "528e",
    "bmw528i": "528i", "bmw530i": "530i", "bmw535i": "535i", "bmw540i": "540i",
    "bmw550i": "550i", "bmw550igt": "550i GT", "bmw645i": "645i", "bmw650i": "650i",
    "bmw735i": "735i", "bmw740i": "740i", "bmw745i": "745i", "bmw750i": "750i",
    "bmwalpinab7": "Alpina B7", "bmwi3": "i3", "bmwx1": "X1", "bmwx3": "X3", "bmwx5": "X5",
    "bmwz3": "Z3", "bmwz4": "Z4",
  },
  "buick": {
    "rendezvoussrv": "Rendezvous",
  },
  "cadillac": {
    // 2026-11-04 collision audit (data-quality workstream)
    "allante": "Allante",
    "eldorado": "Eldorado",
  },
  "chevrolet": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "struck": "S-10", "expressg1500": "Express 1500", "expressg2500": "Express 2500",
    "expressg3500": "Express 3500", "captiva": "Captiva Sport", "geosprint": "Sprint",
    "geospectrum": "Spectrum",
    // 2026-11-04 collision audit (data-quality workstream)
    "trailblazer": "Trailblazer", "blazers10": "Blazer S10", "ck10": "C/K 10",
    "astrovan": "Astro", "belair": "Bel Air", "blazers10jimmys15": "Blazer S10/Jimmy S15",
    "c10": "C10", "c10pickup": "C10", "c20truck": "C20", "c30pickup": "C30",
    "chevrolet10pickup": "10 Pickup", "chevrolet10van": "10 Van",
    "chevrolet1500pickup": "1500 Pickup", "chevrolet20pickup": "20 Pickup",
    "chevrolet20van": "20 Van", "chevrolet2500pickup": "2500 Pickup", "chevrolet30van": "30 Van",
    "chevrolet3500pickup": "3500 Pickup", "chevyvanclassic": "Chevy Van",
    "cityexpressls": "City Express", "ck10series": "C/K 10", "ck1500series": "C/K 1500",
    "ck20series": "C/K 20", "ck2500series": "C/K 2500", "ck30series": "C/K 30",
    "ck3500series": "C/K 3500", "express1500van": "Express 1500",
    "express2500van": "Express 2500", "express3500van": "Express 3500", "geoprizm": "Prizm",
    "gseriesvan": "G-Series", "luminacar": "Lumina", "luminaminivan": "Lumina APV",
    "luminavan": "Lumina APV", "pu": "P.U", "rv20series": "R/V 20", "s10pickup": "S-10",
    "s10pu": "S-10", "s10s15sonoma": "S10/S15/Sonoma", "silverado1500hd": "Silverado 1500HD",
    "silverado1500pickup": "Silverado 1500", "silverado2500pickup": "Silverado 2500",
    "silverado3500pickup": "Silverado 3500", "silveradoclassic1500": "Silverado 1500 Classic",
    "silveradohd2500": "Silverado 2500HD", "ventureapv": "Venture",
  },
  "chrysler": {
    "200js": "200", "200lx": "200", "200uf": "200", "300clx": "300C", "300lx": "300",
    "300m": "300M", "aspenhg": "Aspen", "concordelh": "Concorde", "crossfirezh": "Crossfire",
    "lhslh": "LHS", "pacificacs": "Pacifica", "ptcruiserpt": "PT Cruiser",
    "sebringjr": "Sebring", "sebringjs": "Sebring", "tcmaserati": "TC By Maserati",
    "townampcountry": "Town & Country", "townandcountry": "Town & Country",
    "townandcountryrs": "Town & Country", "townandcountryrt": "Town & Country",
    "voyagerrs": "Voyager",
  },
  "dodge": {
    // 2026-11-04 collision audit (data-quality workstream)
    "ram1500": "Ram 1500", "ram2500": "Ram 2500", "ram3500": "Ram 3500", "d50": "D50", "d150": "D150", "d250": "D250", "d350": "D350", "caravangrandcaravan": "Caravan/Grand Caravan",
    "200pu": "200 P.U", "avengerjs": "Avenger", "caliberpm": "Caliber",
    "caravangrandcaravanrs": "Caravan/Grand Caravan", "caravanrs": "Caravan",
    "challengerla": "Challenger", "challengerlc": "Challenger", "chargerlc": "Charger",
    "chargerlx": "Charger", "d100pickup": "D100", "d10pu": "D-10 P.U", "d150pickup": "D150",
    "dakotaan": "Dakota", "dakotand": "Dakota", "dartpf": "Dart",
    "dodge1500pickup": "1500 Pickup", "dodge1500van": "1500 Van", "dodge150pickup": "150 Pickup",
    "dodge2500pickup": "2500 Pickup", "dodge2500van": "2500 Van",
    "dodge3500pickup": "3500 Pickup", "dodge3500van": "3500 Van", "dodge600": "600",
    "durangodn": "Durango", "durangohb": "Durango", "grandcaravan": "Grand Caravan",
    "grandcaravanrs": "Grand Caravan", "grandcaravanrt": "Grand Caravan",
    "intrepidlh": "Intrepid", "journeyjc": "Journey", "magnumlx": "Magnum", "neonpl": "Neon",
    "nitroka": "Nitro", "pud250": "D250", "ram1500van": "Ram Van 1500",
    "ram2500van": "Ram Van 2500", "ram3500van": "Ram Van 3500", "stratusja": "Stratus",
    "stratusjr": "Stratus", "w100pickup": "W100", "w150pickup": "W150", "w200pickup": "W200",
    "w250pickup": "W250", "w350pickup": "W350",
  },
  "fiat": {
    "fiat500": "500", "fiatfiat500": "500",
  },
  "ford": {
    "e100econoline": "E-100", "e150clubwagon": "E-150", "e150econoline": "E-150",
    "e150econolineclubwagon": "E-150", "e150van": "E-150", "e250econoline": "E-250",
    "e250van": "E-250", "e300econoline": "E-300", "e350clubwagon": "E-350",
    "e350econoline": "E-350", "e350econolineclubwagon": "E-350", "e350van": "E-350",
    "e350wagon": "E-350", "e450sdvan": "E-450 Super Duty", "ecosportse": "Ecosport",
    "ecosportses": "Ecosport", "escapelimited": "Escape", "escapexls": "Escape",
    "escapexlt": "Escape", "f100pickup": "F-100", "f100truck": "F-100", "f150pickup": "F-150",
    "f250pickup": "F-250", "f250sd": "F-250 Super Duty", "f250sdpickup": "F-250 Super Duty",
    "f350pickup": "F-350", "f350sd": "F-350 Super Duty", "f350sdpickup": "F-350 Super Duty",
    "f450sd": "F-450 Super Duty", "f450sdpickup": "F-450 Super Duty", "forde150van": "E-150",
    "forde250van": "E-250", "forde350van": "E-350", "forde450sdvan": "E-450 Super Duty",
    "fordf150pickup": "F-150", "fordf250pickup": "F-250", "fordf250sdpickup": "F-250 Super Duty",
    "fordf350pickup": "F-350", "fordf350sdpickup": "F-350 Super Duty",
    "fordf450sdpickup": "F-450 Super Duty", "fordf550sdpickup": "F-550 Super Duty",
    "fordpass": "Pass", "transit150": "Transit-150", "transit250": "Transit-250",
    "transit350": "Transit-350",
  },
  "gmc": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "struck": "Sonoma", "rallywagon": "Rally",
    // PnP's merged NEW SIERRA, named from the VIN since (scraper resolve_pnp_merge); 111 of 124 were 1500s
    "newsierra": "Sierra 1500",
    "c15c1500pickup": "C1500", "ck1500series": "C/K 1500", "ck2500series": "C/K 2500",
    "gmc1500pickup": "1500 Pickup", "gmc1500van": "1500 Van", "gmc2500pickup": "2500 Pickup",
    "gmc2500van": "2500 Van", "gmc3500pickup": "3500 Pickup", "gmcenvoy": "Envoy",
    "gmcenvoyxl": "Envoy Xl", "gmcs10s15sonoma": "S10/S15/Sonoma", "gmcsafarigmc": "Safari",
    "gmcsierra1500pickup": "Sierra 1500", "gmcsierradenaliev": "Sierra Denali Ev",
    "gmcterrain": "Terrain", "gmcyukon": "Yukon", "gmcyukonxl1500": "Yukon XL 1500",
    "jimmys15": "S-15 Jimmy", "jimmyutility": "Jimmy", "s15pickup": "S-15",
    "s15utility": "S-15 Jimmy", "safarigmc": "Safari", "savana1500van": "Savana 1500",
    "savana2500van": "Savana 2500", "savana3500van": "Savana 3500",
    "sierra1500pickup": "Sierra 1500", "sierra2500pickup": "Sierra 2500",
    "sierrack1500": "Sierra 1500", "sierrack2500": "Sierra 2500", "sierrack3500": "Sierra 3500",
  },
  "honda": {
    "civiccrx": "CRX",
  },
  "hummer": {
    "hummerh3": "H3",
  },
  "infiniti": {
    "infinitiex35": "EX35", "infinitiex37": "EX37", "infinitifxseries": "FX Series",
    "infinitig20": "G20", "infinitig25": "G25", "infinitig35": "G35", "infinitig37": "G37",
    "infinitii30": "I30", "infinitii35": "I35", "infinitij30": "J30", "infinitijx35": "JX35",
    "infinitim35": "M35", "infinitim37": "M37", "infinitiq45": "Q45", "infinitiq50": "Q50",
    "infinitiq60": "Q60", "infinitiq70": "Q70", "infinitiqx30": "QX30", "infinitiqx4": "QX4",
    "infinitiqx50": "QX50", "infinitiqx56": "QX56", "infinitiqx60": "QX60",
    "infinitiqx80": "QX80", "qx41999": "QX4",
  },
  "isuzu": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "conventional": "Pickup", "pup": "Pickup",
    // 2026-11-04 collision audit (data-quality workstream)
    "i290": "i-290",
    "isuzuascender": "Ascender", "isuzui280": "I-280", "isuzupuppickup": "Pup (Pickup)",
    "isuzurodeo": "Rodeo", "isuzutrooper": "Trooper",
  },
  "jaguar": {
    "xj6": "XJ6", "xjsedan": "XJ",
  },
  "jeep": {
    "cherokeekl": "Cherokee", "cherokeexj": "Cherokee", "cj7": "CJ7", "commanderxh": "Commander",
    "commanderxk": "Commander", "compassmk": "Compass", "grandcherokeewj": "Grand Cherokee",
    "grandcherokeewk": "Grand Cherokee", "j10pickup": "J10", "libertykj": "Liberty",
    "libertykk": "Liberty", "patriotmk": "Patriot", "pucomanche": "Comanche",
    "wranglerjk": "Wrangler",
  },
  "kia": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "newspectra": "Spectra", "newsportage": "Sportage",
    // 2026-11-04 collision audit (data-quality workstream)
    "spectra5": "Spectra5",
    "forte5door": "Forte5", "rio5door": "Rio5", "riocinco": "Rio5",
  },
  "landrover": {
    "discoveryii": "Discovery Series II", "evoque": "Range Rover Evoque",
    "landroverdiscovery": "Discovery", "landroverevoque": "Range Rover Evoque",
    "landroverlr2": "Lr2", "landroverrangerover": "Range Rover",
    "landroverrangesport": "Range Rover Sport",
  },
  "lexus": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "gsgeneration2006": "GS", "ct": "CT 200h",
    // 2026-11-04 collision audit (data-quality workstream)
    "es250": "ES 250", "es300": "ES 300", "es330": "ES 330", "es350": "ES 350", "gs300": "GS 300", "gs350": "GS 350", "gs400": "GS 400", "gs430": "GS 430", "gs450h": "GS 450h", "is250": "IS 250", "is300": "IS 300", "is350": "IS 350", "ls400": "LS 400", "ls430": "LS 430", "ls460": "LS 460", "rx300": "RX 300", "rx330": "RX 330", "rx350": "RX 350", "rx400h": "RX 400h", "rx450h": "RX 450h", "sc300": "SC 300", "sc400": "SC 400", "sc430": "SC 430", "gx460": "GX 460", "gx470": "GX 470", "lx450": "LX 450", "lx470": "LX 470", "lx570": "LX 570", "ct200h": "CT 200h", "hs250h": "HS 250h", "nx200t": "NX 200t", "nx300h": "NX 300h",
    "es300h": "ES 300h", "is200t": "IS 200t", "lexusct200h": "CT 200h", "lexuses300": "ES 300",
    "lexuses330": "ES 330", "lexuses350": "ES 350", "lexusgs300": "GS 300",
    "lexusgs350": "GS 350", "lexusgs400": "GS 400", "lexusgs430": "GS 430",
    "lexusgs450h": "GS 450h", "lexusgs460": "GS 460", "lexusis250": "IS 250",
    "lexusis300": "IS 300", "lexusis350": "IS 350", "lexusls400": "LS 400",
    "lexusls430": "LS 430", "lexusls460": "LS 460", "lexusls600hl": "LS 600h L",
    "lexusrx300": "RX 300", "lexusrx330": "RX 330", "lexusrx350": "RX 350",
    "lexusrx400h": "RX 400h", "lexusscseries": "SC Series", "rx450h": "RX 450h",
    "ux250h": "UX 250h",
  },
  "lincoln": {
    "lincolnls": "LS",
  },
  "mazda": {
    "2": "Mazda2", "3": "Mazda3", "5": "Mazda5", "6": "Mazda6", "b2000": "B2000",
    "b2200": "B2200", "b2300": "B2300", "mazda2": "Mazda2", "mazda3": "Mazda3",
    "mazda5": "Mazda5", "mazda6": "Mazda6", "mazda626": "626", "mazdab2200": "B2200",
    "mazdab2300": "B2300", "mazdab2600": "B2600", "mazdab3000": "B3000", "mazdab4000": "B4000",
    "mazdacx30": "Cx-30", "mazdacx5": "Cx-5", "mazdacx7": "CX-7", "mazdacx9": "CX-9",
    "mazdamillenia": "Millenia", "mazdampv": "MPV", "mazdamx5miata": "MX-5 Miata",
    "mazdamx6": "Mx-6", "mazdaprotege": "Protege", "mazdarx8": "RX-8", "mazdatribute": "Tribute",
    "miata": "MX-5 Miata", "mx5": "MX-5 Miata", "rx8": "RX-8", "tributedx": "Tribute",
    "tributees": "Tribute", "tributelx": "Tribute",
  },
  "mercedesbenz": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "c": "C-Class", "cgeneration2006": "C-Class", "e": "E-Class", "s": "S-Class", "ml": "M-Class",
    "gl": "GL-Class", "r": "R-Class", "cl": "CL-Class", "sl": "SL-Class",
    "mercedes190": "190", "mercedes2304": "230-4", "mercedes280": "280", "mercedes300d": "300D",
    "mercedes300e": "300E", "mercedes380": "380", "mercedes560": "560",
    "mercedescclass": "C-Class", "mercedesclaclass": "CLA-Class", "mercedesclclass": "CL-Class",
    "mercedesclk": "CLK", "mercedesclsclass": "CLS-Class", "mercedeseclass": "E-Class",
    "mercedesglaclass": "GLA-Class", "mercedesglclass": "GL-Class",
    "mercedesglkclass": "GLK-Class", "mercedesmlclass": "M-Class", "mercedesrclass": "R-Class",
    "mercedessclass": "S-Class", "mercedesslk": "SLK", "mercedessprinter2500": "Sprinter 2500",
    "mercedessprinter3500": "Sprinter 3500", "mlclass": "M-Class", "smartsmart": "Smart",
  },
  "mini": {
    "cooperclubman": "Clubman", "cooperconvertible": "Convertible",
    "coopercountryman": "Countryman", "cooperhardtop": "Hardtop", "cooperpaceman": "Paceman",
    "miniclubman": "Clubman", "minicooper": "Cooper", "minicountryman": "Countryman",
    "miniminicooper": "Cooper",
  },
  "mitsubishi": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "mightymaxs": "Mighty Max",
    "mitsubishipickup": "Pickup", "mitsubishiraider": "Raider", "raidernm": "Raider",
  },
  "nissan": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "truck": "Pickup", "720": "Pickup",
    // 2026-11-04 collision audit (data-quality workstream)
    "xterra": "Xterra",
    "nissanpickup": "Pickup", "nv1500": "NV1500", "nv2500hd": "NV2500 HD", "nv3500": "NV3500",
    "pathfinder19995": "Pathfinder", "pu": "P.U",
  },
  "oldsmobile": {
    "ciera": "Cutlass Ciera", "culassciera": "Cutlass Ciera",
    "deltaeightyeightroyale": "Delta 88", "eightyeight88": "Eighty-Eight",
    "eightyeightroyale": "Eighty-Eight", "intriguegls": "Intrigue", "intriguegx": "Intrigue",
    "ninetyeight98": "Ninety-Eight", "oldsmobilebravada": "Bravada",
    "silhouetteapv": "Silhouette",
  },
  "pontiac": {
    // 2026-11-04 collision audit (data-quality workstream)
    "lemans": "LeMans",
    "azteksrv": "Aztek", "bonnevillegxp": "Bonneville", "bonnevillese": "Bonneville",
    "g3wave": "G3", "grandamgt": "Grand Am", "grandamgt1": "Grand Am", "grandamse": "Grand Am",
    "grandamse1": "Grand Am", "grandprixgt": "Grand Prix", "grandprixgt2": "Grand Prix",
    "grandprixgtp": "Grand Prix", "grandprixse": "Grand Prix", "grandprixse1": "Grand Prix",
    "pontiacfirebird": "Firebird", "pontiacg6": "G6", "pontiacgrandam": "Grand Am",
    "pontiacgrandprix": "Grand Prix", "pontiacmontana": "Montana", "pontiactorrent": "Torrent",
    "sunfirese": "Sunfire",
  },
  "porsche": {
    "porsche944": "944", "porscheboxster": "Boxster", "porschecayenne": "Cayenne",
  },
  "ram": {
    "dodge1500pickup": "1500", "dodge2500pickup": "2500", "promaster1500van": "ProMaster 1500",
    "promaster2500van": "ProMaster 2500", "promaster3500van": "ProMaster 3500",
  },
  "renault": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "lecar": "Le Car",
  },
  "saab": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "92": "9-2X",
    "saab93": "9-3", "saab95": "9-5", "saab97x": "9-7X",
  },
  "saturn": {
    "astraxe": "Astra", "auragreenlinehybrid": "Aura Green Line", "auraxe": "Aura",
    "auraxr": "Aura", "l300sedan": "L300", "saturnaura": "Aura", "saturnion": "ION",
    "saturnlseries": "L-Series", "saturnsseries": "S-Series", "saturnvue": "VUE", "sl1": "SL1",
    "vuegreenlinehybrid": "VUE Green Line",
  },
  "scion": {
    // 2026-11-04 collision audit (data-quality workstream)
    "frs": "FR-S",
    "scionia": "iA", "sciontc": "tC", "scionxa": "xA", "scionxb": "xB", "scionxd": "xD",
    "toyotascionxa": "xA", "toyotatc": "tC", "toyotaxb": "xB", "toyotaxd": "xD",
  },
  "suzuki": {
    "grandvitaraxl7": "XL-7", "sx4sedan": "SX4 Sport",
  },
  "toyota": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "camrynewgeneration": "Camry",
    "corollamatrix": "Matrix", "pickup": "Pickup", "pickupdlx": "Pickup", "pickupstd": "Pickup",
    "solara": "Camry Solara", "toyotapickup": "Pickup", "vanwagon": "Van",
  },
  "volkswagen": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "newjetta": "Jetta", "cityjetta": "Jetta", "newgti": "GTI", "touareg2": "Touareg",
    "cabrioletconvertible": "Cabriolet", "gli": "Jetta GLI", "golfgti": "GTI",
  },
  "volvo": {
    "240series": "240", "240series240": "240", "740series": "740", "760series": "760",
    "850series": "850", "850series850": "850", "940series": "940", "940series940": "940",
    "960series": "960", "volvo120series": "120 Series", "volvo240series": "240",
    "volvo30series": "30 Series", "volvo40series": "40 Series", "volvo50series": "50 Series",
    "volvo60series": "60 Series", "volvo70series": "70 Series", "volvo740": "740",
    "volvo80series": "80 Series", "volvos60": "S60", "volvoxc60": "XC60", "volvoxc90": "XC90",
  },
  "subaru": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "gl10": "GL10",
    // 2026-11-04 collision audit (data-quality workstream)
    "legacyoutback": "Legacy Outback",
  },
  "triumph": {
    // 2026-11-04 collision audit (data-quality workstream)
    "tr7": "TR7",
  },
};

function canonicalModel(make, model) {
  // canonicalMake first so a pre-merge watch make ('Vw') finds the table.
  const mk = canonicalMake(make);
  const table = MODEL_ALIASES[String(mk || '').toLowerCase()];
  const hit = table && table[String(model || '').trim().toLowerCase()];
  if (hit) return hit;
  const ren = MODEL_RENAMES_2026_10[String(mk || '').toLowerCase().replace(/[^a-z0-9]/g, '')];
  if (ren) {
    const r = ren[String(model || '').toLowerCase().replace(/[^a-z0-9]/g, '')];
    if (r) return r;
  }
  return model;
}

/* Make aliases — mirror of the scraper's _MAKE_ALIASES (2026-10 dropdown
 * dedupe: MINI Cooper/MINI, Alfa-Romeo, Fiat-Lancia, Vw, Mercedes, Rover).
 * The inventory ships already-canonical makes; this map exists so WATCHES
 * users saved BEFORE the merge (localStorage + synced backend copies, e.g.
 * make "MINI Cooper" or "Vw") still match at comparison time — simpler and
 * safer than migrating every stored watch. Keys are squashed lowercase
 * alphanumerics. */
const MAKE_ALIASES = {
  minicooper: 'MINI',
  alfaromeo: 'Alfa Romeo',
  fiatlancia: 'Fiat',
  mercedes: 'Mercedes-Benz',
  mercedesbenz: 'Mercedes-Benz',
  vw: 'Volkswagen',
  volkswagon: 'Volkswagen',
  chevy: 'Chevrolet',
  chev: 'Chevrolet',
  rover: 'Land Rover',
  landrover: 'Land Rover',
  rangerover: 'Land Rover',
  infinity: 'Infiniti',
};

function canonicalMake(make) {
  const key = String(make || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return MAKE_ALIASES[key] || String(make || '');
}
/* Lowercase canonical make, under the server's name (backend/src/alerts.js
 * canonMakeLow), so carReadAs() reads the same in both copies. */
function canonMakeLow(make) { return canonicalMake(make).toLowerCase(); }

function populateModelFilter() {
  const make = document.getElementById('live-filter-make').value;
  const btn = document.getElementById('live-filter-model-btn');
  if (!make) {
    selectedModels.clear();
    btn.disabled = true;
    closeModelPanel();
    updateModelBtnLabel();
    return;
  }
  btn.disabled = false;   // location gate lives in updateFilterAvailability
  const counts = new Map(), yLo = yearVal('live-filter-year-min'), yHi = yearVal('live-filter-year-max');
  let yearHidden = new Map();
  for (const v of _scopedVehicles) {
    if (v.make === make && v.model && !isNoPickModel(v.make, v.model)) {
      const m = canonicalModel(make, v.model);
      const bucket = modelFitsYears(v.make, v.model, yLo, yHi) ? counts : yearHidden;
      bucket.set(m, (bucket.get(m) || 0) + 1);
    }
  }
  // A model already picked stays listed when only the year range hides it.
  for (const m of selectedModels) if (!counts.has(m) && yearHidden.has(m)) counts.set(m, yearHidden.get(m));
  // Drop selections that no longer exist in scope (make change, radius change).
  for (const m of [...selectedModels]) if (!counts.has(m)) selectedModels.delete(m);
  renderModelList(counts);
  updateModelBtnLabel();
}

/* Space/punctuation-insensitive model search: the 2026-10 normalization
 * canonicalized display names to hyphenated/spaced forms (F-150, S-10,
 * MR2 Spyder), so a plain substring test misses the spellings people
 * actually type — 'f150', 's10', 'mr 2'. Squash BOTH sides to lowercase
 * alphanumerics before the substring test; a squashed match is a strict
 * superset of the old plain match, so nothing that used to match stops. */
function modelSearchMatch(model, q) {
  if (!q) return true;
  const squash = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  return squash(model).includes(squash(q));
}

let _modelCounts = new Map();
function renderModelList(counts) {
  if (counts) _modelCounts = counts;
  const list = document.getElementById('live-filter-model-list');
  const q = (document.getElementById('live-filter-model-search').value || '').trim().toLowerCase();
  const pro = isPro();
  const models = [...(_modelCounts).keys()].sort()
    .filter(m => modelSearchMatch(m, q));
  list.innerHTML = models.length ? models.map(m => `
    <label class="multi-select-row">
      <input type="checkbox" data-model="${escapeHtml(m)}" ${selectedModels.has(m) ? 'checked' : ''}>
      <span>${escapeHtml(m)}${pro ? ` <small>(${_modelCounts.get(m)})</small>` : ''}</span>
    </label>`).join('')
    : '<div class="multi-select-empty">No models match</div>';
}

function updateModelBtnLabel() {
  const btn = document.getElementById('live-filter-model-btn');
  btn.textContent = !selectedModels.size ? 'All models'
    : selectedModels.size === 1 ? [...selectedModels][0]
    : `${selectedModels.size} models`;
  btn.classList.toggle('has-selection', selectedModels.size > 0);
}

/* trackNarrow: the Model list counts once it closes with a changed choice. */
let _mfOpenSel = null, _mfTicked = false;
function closeModelPanel() {
  const panel = document.getElementById('live-filter-model-panel');
  const wasOpen = panel.style.display !== 'none';
  panel.style.display = 'none';
  if (!wasOpen) return;
  const now = [...selectedModels].sort().join('\u0000');
  if (_mfTicked && selectedModels.size && now !== _mfOpenSel) {
    _narrowMakePending = false;   // the make went on to a model
    trackNarrow('filters-model');
  }
  _mfTicked = false;
  _mfOpenSel = null;
}

/* Optional year range, populated from the years actually in inventory
 * (newest first) — no typing, no typos. */
function populateYearFilters() {
  const years = [...new Set(liveInventory.map(v => v.year).filter(Boolean))].sort((a, b) => b - a);
  for (const [id, label] of [['live-filter-year-min', 'From'], ['live-filter-year-max', 'To']]) {
    const sel = document.getElementById(id);
    const prev = sel.value;
    sel.innerHTML = `<option value="">${label}</option>`;
    years.forEach(y => {
      const opt = document.createElement('option');
      opt.value = y;
      opt.textContent = y;
      sel.appendChild(opt);
    });
    sel.value = prev && years.includes(+prev) ? prev : '';
  }
}

/* The Yard dropdown only ever lists yards inside the chosen radius of the
 * current center, nearest first — a national wall of yard names is useless
 * and leaks coverage the free tier shouldn't browse. Rebuilds only when the
 * center or radius actually changes. */
let _yardScopeKey = null;
function populateYardFilter() {
  const locSel = document.getElementById('live-filter-location');
  const radius = effectiveRadiusMi();
  const key = activeZipCoords
    ? activeZipCoords.lat + ',' + activeZipCoords.lng + ',' + (radius || 'any')
    : 'none';
  if (key === _yardScopeKey) return;
  _yardScopeKey = key;
  const prev = locSel.value;

  const yards = new Map();
  for (const v of liveInventory) {
    if (!v.location) continue;
    let y = yards.get(v.location);
    if (!y) { y = { count: 0, lat: null, lng: null }; yards.set(v.location, y); }
    y.count++;
    if (y.lat == null && v.lat != null) { y.lat = v.lat; y.lng = v.lng; }
  }
  let rows = [...yards.entries()].map(([name, y]) => ({
    name,
    count: y.count,
    dist: (activeZipCoords && y.lat != null)
      ? haversineMiles(activeZipCoords.lat, activeZipCoords.lng, y.lat, y.lng)
      : null,
  }));
  if (activeZipCoords) {
    // Radius-scoped, nearest first. Empty radius = "Any distance" (Pro).
    if (radius) rows = rows.filter(r => r.dist != null && r.dist <= radius);
    rows.sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9));
  } else {
    rows = [];  // no center — the select is disabled anyway
  }
  locSel.innerHTML = '<option value="">All yards in range</option>';
  rows.forEach(r => {
    const opt = document.createElement('option');
    opt.value = r.name;
    opt.textContent = r.name
      + (r.dist != null ? ' \u2014 ' + Math.round(r.dist) + '\u00a0mi' : '')
      + ' (' + r.count + ' cars)';
    locSel.appendChild(opt);
  });
  // Keep the selection only if that yard is still in range.
  locSel.value = (prev && rows.some(r => r.name === prev)) ? prev : '';
  // A #yard= link: that yard, once its cars are in.
  if (_linkYardFilter && rows.some(r => r.name === _linkYardFilter)) {
    locSel.value = _linkYardFilter;
    _linkYardFilter = null;
  }
}

/* A location anchors every other filter: with no center there's nothing to
 * scope the yard list or radius to, so everything except zip/GPS stays
 * disabled until one is set. */
function updateFilterAvailability() {
  const hasLoc = !!activeZipCoords;
  ['live-radius', 'live-filter-make', 'live-filter-location', 'live-sort',
   'live-filter-year-min', 'live-filter-year-max']
    .forEach(id => { const el = document.getElementById(id); if (el) el.disabled = !hasLoc; });
  // Model stays a cascade: enabled only when a location AND a make are set.
  const modelBtn = document.getElementById('live-filter-model-btn');
  if (modelBtn) {
    modelBtn.disabled = !hasLoc || !document.getElementById('live-filter-make').value;
    if (modelBtn.disabled) closeModelPanel();
  }
  const hint = document.getElementById('filters-need-zip');
  if (hint) hint.style.display = hasLoc ? 'none' : '';
}

/* ===== ZIP + RADIUS FILTER ===== */
let activeZipCoords = null;   // {lat, lng} once a valid zip is entered
/* A half-written value (quota hit mid-setItem) or a storage-disabled browser
 * must not throw at top level — everything below this line would never run. */
const zipCoordsCache = (() => {
  try { const v = JSON.parse(localStorage.getItem('jh_zip_coords') || '{}'); return v && typeof v === 'object' ? v : {}; }
  catch (e) { return {}; }
})();

function haversineMiles(lat1, lng1, lat2, lng2) {
  const R = 3958.8, toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/* ===== ZIP / POSTAL CODES =====
 * US 5-digit zips, plus Canadian postal codes ("T2A 0A1" or just the
 * first three, "T2A" — the forward sortation area, which is what the
 * geocoder resolves). normalizePostal returns the canonical stored form
 * and the geocoder path, or null while the entry is incomplete. */
function normalizePostal(raw) {
  const v = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (/^\d{5}$/.test(v)) return { code: v, path: 'us/' + v };
  if (/^[A-Z]\d[A-Z](\d[A-Z]\d)?$/.test(v)) {
    const fsa = v.slice(0, 3);
    return { code: v.length === 6 ? fsa + ' ' + v.slice(3) : fsa, path: 'ca/' + fsa, key: 'CA:' + fsa };
  }
  return null;
}
/* Canadian visitors get a letter keyboard and "postal code" wording; the
 * rest keep the numeric pad (a letter keyboard for a 5-digit zip is worse). */
const POSTAL_CA = (() => {
  try {
    if (/-CA$/i.test(navigator.language || '')) return true;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return /^America\/(Toronto|Montreal|Vancouver|Edmonton|Winnipeg|Halifax|Regina|St_Johns|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Yellowknife|Iqaluit|Dawson_Creek|Fort_Nelson|Swift_Current|Rankin_Inlet|Atikokan|Thunder_Bay|Nipigon|Rainy_River|Cambridge_Bay|Inuvik|Creston|Blanc-Sablon)$/.test(tz);
  } catch (e) { return false; }
})();
function applyPostalInputs() {
  for (const id of ['zip-banner-input', 'live-zip', 'yards-zip', 'pf-zip', 'yards-zip-input', 'place-line-input']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.maxLength = 7;
    if (POSTAL_CA) {
      el.setAttribute('inputmode', 'text');
      el.setAttribute('autocapitalize', 'characters');
      el.placeholder = /^e\.g\./.test(el.placeholder) ? 'e.g. T2A 0A1' : 'Postal code';
    }
  }
}

/* restore: the launch putting the saved zip back. When a link's place is on
 * screen for this visit, the saved zip only becomes the "back to" place. */
async function setZipCenter(zip, restore = false) {
  const pc = normalizePostal(zip);
  // A half-typed zip clears today's location, but never a place on screen
  // for this visit (a guess or a link's place stays until a zip replaces it).
  if (!pc) { if (!_tempPlace) activeZipCoords = null; renderLive(); return; }
  const cacheKey = pc.key || pc.code;
  try {
    if (!zipCoordsCache[cacheKey]) {
      const r = await fetch('https://api.zippopotam.us/' + pc.path);
      if (!r.ok) throw new Error('zip not found');
      const p = (await r.json()).places[0];
      zipCoordsCache[cacheKey] = { lat: parseFloat(p.latitude), lng: parseFloat(p.longitude) };
      localStorage.setItem('jh_zip_coords', JSON.stringify(zipCoordsCache));
    }
    if (restore && _tempPlace) _tempPlace.own = zipCoordsCache[cacheKey];
    else {
      if (_tempPlace) placeReplaced();   // the visitor's own zip replaces the guess for good
      activeZipCoords = zipCoordsCache[cacheKey];
    }
    // Counted when entered or changed; a launch restoring the saved zip is not an entry.
    if (zipEntryIsNew(localStorage.getItem('jh_zip'), pc.code)) track(pc.key ? 'zip-entered/ca' : 'zip-entered');
    localStorage.setItem('jh_zip', pc.code);
    localStorage.removeItem('jh_gps');
    document.getElementById('live-zip').placeholder = 'e.g. 84101';
    if (!restore) updateZipBanner();
  } catch (e) {
    if (!_tempPlace) activeZipCoords = null;
    document.getElementById('live-zip').style.borderColor = 'var(--red)';
    setTimeout(() => { document.getElementById('live-zip').style.borderColor = ''; }, 1500);
  }
  pfSyncWhere();   // keep the Parts-tab mirror current (skips a focused input)
  renderLive();
}

function vehicleDistanceMi(v) {
  if (!activeZipCoords || v.lat == null || v.lng == null) return null;
  return haversineMiles(activeZipCoords.lat, activeZipCoords.lng, v.lat, v.lng);
}

/* ===== A PLACE FOR THIS VISIT ONLY (2026-11-16) =====
 * A first visit used to open on a "Where are you?" card that wanted a zip
 * before it showed a single car. Now, with no saved location (no zip, no GPS
 * choice, no Pro "browse nationwide"), the app asks GET /geo once
 * (backend/site-proxy/src/geo.js: the city Cloudflare places the connection
 * in, rounded to ~7 mi, US and Canada only, stored nowhere) and shows the
 * Cars list around that point at the default radius, with a line that says
 * it is a guess and offers the zip field and "Use my location". No answer in
 * GEO_TIMEOUT_MS, or not ok: the zip card, as before.
 * A link can carry a place too (our search pages' buttons):
 *   #yard=<yard name as in the data>  that yard's coordinates, the Cars list
 *                                     filtered to it
 *   #near=<lat>,<lng>,<label>         that point, "<label> (from the page you
 *                                     came from)"
 * Rules for both kinds:
 *   - kept for this visit only: never written to jh_zip, jh_zip_coords or
 *     jh_gps;
 *   - never a watch centre or a Monday-email centre: while one is on screen
 *     for someone with nothing saved, locationIsGuess() is true, ownCenter()
 *     is null and addQuickWatch answers 'no-zip', so the zip step runs;
 *   - a zip or "Use my location" replaces it for good;
 *   - someone with a saved place keeps it: a link's place shows for this
 *     visit with one tap back, and their watches keep their own centre.
 * The view itself (radius-first loader, yard filter, distances) reads
 * activeZipCoords exactly as it does for a zip. */
const GEO_TIMEOUT_MS = 2500;
let _tempPlace = null;        // { kind: 'guess'|'link', label, yard, saved, own }
let _placePending = 0;        // lookups in flight: /geo, a #yard= link's yard
let _pendingYardLink = null;  // a #yard= name waiting for the yards table
let _linkYardFilter = null;   // that yard, for the Yard filter once it is listed
/** True while the list is centred on a place the visitor did not give us
 * (a guess or a link's place) and they have none saved. */
function locationIsGuess() { return !!_tempPlace && !_tempPlace.saved; }
/** The visitor's own centre (their zip or GPS), never a guess or a link's place. */
function ownCenter() { return _tempPlace ? (_tempPlace.own || null) : activeZipCoords; }
/** A watch made now would need the visitor's zip first. */
function needOwnZip() { return locationIsGuess() || (!ownCenter() && !isPro()); }
function placePending() { return _placePending > 0; }
function hasSavedPlace() {
  try { return !!(localStorage.getItem('jh_zip') || localStorage.getItem('jh_gps')); } catch (e) { return false; }
}
const _onceMem = new Set();
/** First call per tab session and key: true (sessionStorage, memory fallback). */
function onceThisVisit(key) {
  if (_onceMem.has(key)) return false;
  _onceMem.add(key);
  try { if (sessionStorage.getItem(key) === '1') return false; sessionStorage.setItem(key, '1'); } catch (e) { /* memory only */ }
  return true;
}
/* US and Canada, generously (Hawaii to the Arctic, the Aleutians to Newfoundland). */
function placeInBounds(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= 18 && lat <= 84 && lng >= -180 && lng <= -50;
}
/** Plain text for a label: no markup, no control characters, one line, at most n characters. */
function placeCleanLabel(s, n = 40) {
  return String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/[\u0000-\u001f\u007f<>"'`&\\]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, n).trim();
}
/** A /geo answer -> { lat, lng, label } or null. Pure (tested). */
function geoAnswerOk(j) {
  if (!j || typeof j !== 'object' || j.ok !== true) return null;
  const lat = typeof j.lat === 'number' ? j.lat : NaN, lng = typeof j.lng === 'number' ? j.lng : NaN;
  if (!placeInBounds(lat, lng)) return null;
  const city = placeCleanLabel(j.city, 34);
  const region = /^[A-Za-z]{2,3}$/.test(String(j.region || '')) ? String(j.region).toUpperCase() : '';
  return { lat, lng, label: city ? (region ? `${city}, ${region}` : city) : '' };
}
/** #near=<lat>,<lng>,<label> -> { lat, lng, label } or null. Pure (tested). */
function parseNearHash(hash) {
  const m = /(?:^|[#&])near=([^&]*)/.exec(String(hash || ''));
  if (!m) return null;
  let raw = m[1];
  try { raw = decodeURIComponent(raw.replace(/\+/g, ' ')); } catch (e) { return null; }
  const parts = raw.split(',');
  const num = /^\s*-?\d{1,3}(\.\d{1,6})?\s*$/;
  if (parts.length < 2 || !num.test(parts[0]) || !num.test(parts[1])) return null;
  const lat = parseFloat(parts[0]), lng = parseFloat(parts[1]);
  if (!placeInBounds(lat, lng)) return null;
  return { lat, lng, label: placeCleanLabel(parts.slice(2).join(','), 40) };
}
/** #yard=<name> -> the name, or null. Pure (tested). */
function parseYardHash(hash) {
  const m = /(?:^|[#&])yard=([^&]*)/.exec(String(hash || ''));
  if (!m) return null;
  let raw = m[1];
  try { raw = decodeURIComponent(raw.replace(/\+/g, ' ')); } catch (e) { return null; }
  const name = String(raw).replace(/[\u0000-\u001f\u007f<>"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return name || null;
}
/** Centre the view on a place for this visit only (never stored). */
function applyTempPlace(p) {
  const saved = hasSavedPlace();
  const own = saved ? (_tempPlace ? _tempPlace.own : activeZipCoords) : null;
  _tempPlace = { kind: p.kind, label: p.label || '', yard: p.yard || '', saved, own };
  activeZipCoords = { lat: p.lat, lng: p.lng };
  _linkYardFilter = p.yard || null;
  _yardScopeKey = null;
  if (p.kind === 'guess' && onceThisVisit('ys_geo_seen')) track('first-view-guess');
  afterPlaceChange();
}
/** The visitor's own zip or position took over (setZipCenter, GPS). */
function placeReplaced() {
  const wasGuess = !!_tempPlace && _tempPlace.kind === 'guess' && !_tempPlace.saved;
  _tempPlace = null;
  _linkYardFilter = null;
  if (wasGuess && onceThisVisit('ys_geo_fixed')) track('guess-replaced');
}
/** One tap back to the saved place after a link's place. */
function placeBackToOwn() {
  if (!_tempPlace || !_tempPlace.saved) return;
  const own = _tempPlace.own;
  _tempPlace = null;
  _linkYardFilter = null;
  const loc = document.getElementById('live-filter-location');
  if (loc) loc.value = '';   // the link's yard goes with the link's place
  if (own) activeZipCoords = own;
  else {
    activeZipCoords = null;
    const zip = localStorage.getItem('jh_zip');
    if (zip) setZipCenter(zip, true).then(afterPlaceChange);
    else { try { activeZipCoords = JSON.parse(localStorage.getItem('jh_gps')); } catch (e) { activeZipCoords = null; } }
  }
  afterPlaceChange();
}
function afterPlaceChange() {
  updateZipBanner();
  updateZipChip();
  pfSyncWhere();
  renderLive();
  if (document.getElementById('tab-yards').classList.contains('active')) renderYards();
}
/** The /geo question, once, for a visitor with no saved place. */
async function askGeoOnce() {
  _placePending++;
  updateZipBanner();
  let g = null;
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  let timer = 0;
  try {
    const slow = new Promise((_, rej) => { timer = setTimeout(() => { if (ctl) ctl.abort(); rej(new Error('slow')); }, GEO_TIMEOUT_MS); });
    const ask = (async () => {
      const r = await fetch(DATA_BASE + 'geo', { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
      return r.ok ? geoAnswerOk(await r.json()) : null;
    })();
    ask.catch(() => {});
    g = await Promise.race([ask, slow]);
  } catch (e) { g = null; }
  clearTimeout(timer);
  _placePending = Math.max(0, _placePending - 1);
  // Only if nothing gave a place meanwhile (a zip typed, GPS, a link).
  if (g && !activeZipCoords && !_tempPlace && !hasSavedPlace()) applyTempPlace({ kind: 'guess', lat: g.lat, lng: g.lng, label: g.label });
  else { updateZipBanner(); renderLive(); }
}
/** A #yard= link: its place comes from the yards table (the inventory
 * manifest, else the loaded inventory). */
function startYardLink(name) {
  if (!_pendingYardLink) _placePending++;
  _pendingYardLink = name;
  const s = _invNext || _inv;
  if (s && s.m) placeYardResolve(s.m);
  else if (liveLoaded) placeYardResolve(null);
  updateZipBanner();
}
function placeYardResolve(m) {
  if (!_pendingYardLink) return;
  const name = _pendingYardLink, want = name.toLowerCase();
  let hit = null;
  if (m && Array.isArray(m.yards)) {
    const f = m.yardFields || [];
    const iL = f.indexOf('location') >= 0 ? f.indexOf('location') : 0;
    const iLat = f.indexOf('lat') >= 0 ? f.indexOf('lat') : 3, iLng = f.indexOf('lng') >= 0 ? f.indexOf('lng') : 4;
    const y = m.yards.find(r => String(r[iL]) === name) || m.yards.find(r => String(r[iL]).toLowerCase() === want);
    if (y) hit = { name: String(y[iL]), lat: +y[iLat], lng: +y[iLng] };
  } else if (liveLoaded) {
    const v = liveInventory.find(x => x.location === name && x.lat != null)
      || liveInventory.find(x => String(x.location || '').toLowerCase() === want && x.lat != null);
    if (v) hit = { name: v.location, lat: v.lat, lng: v.lng };
  } else return;   // nothing to look in yet
  _pendingYardLink = null;
  _placePending = Math.max(0, _placePending - 1);
  if (hit && placeInBounds(hit.lat, hit.lng)) applyTempPlace({ kind: 'link', lat: hit.lat, lng: hit.lng, label: hit.name, yard: hit.name });
  else { updateZipBanner(); renderLive(); }
}
/** A link's place: #yard= or #near= (with or without #cars=). */
function startPlaceLink(hash) {
  const yard = parseYardHash(hash);
  if (yard) { startYardLink(yard); return true; }
  const near = parseNearHash(hash);
  if (near) { applyTempPlace({ kind: 'link', ...near }); return true; }
  return false;
}
/** The place, in words, for lines like the Parts tab's "Searching within …". */
function tempPlaceWords() {
  const p = _tempPlace;
  if (!p) return '';
  if (p.kind === 'guess') return p.label ? `${p.label} (a guess)` : 'your connection’s area (a guess)';
  return p.label || 'the place from your link';
}
/* The line above the Cars list while a guess or a link's place is on screen. */
function renderPlaceLine() {
  const el = document.getElementById('place-line');
  if (!el) return;
  const p = _tempPlace;
  if (!p) { el.style.display = 'none'; el.dataset.open = ''; return; }
  if (focusedCarKey) { el.style.display = 'none'; return; }
  const own = p.saved ? (localStorage.getItem('jh_zip') || '') : '';
  // A yard link shows that one yard's cars while the Yard filter is still on
  // it; the line then says so rather than "yards near <a yard>".
  const locSel = document.getElementById('live-filter-location');
  const atYard = !!p.yard && !!locSel && locSel.value === p.yard;
  const key = [p.kind, p.label, p.saved, own, atYard].join('\u0001');
  if (el.dataset.key !== key) {
    el.dataset.key = key;
    el.dataset.open = '';   // a new place starts collapsed
    const where = p.label ? `<strong>${escapeHtml(p.label)}</strong>` : '';
    document.getElementById('place-line-text').innerHTML = p.kind === 'guess'
      ? (where ? `Showing yards near ${where}. That is a guess from your internet connection.`
        : 'Showing yards near your internet connection’s location. That is a guess.')
      : (where && atYard ? `Showing the cars at ${where} (from the page you came from).`
        : where ? `Showing yards near ${where} (from the page you came from).`
        : 'Showing yards near the place on the page you came from.');
    // A saved place: one tap back to it.
    const back = document.getElementById('place-line-back');
    back.hidden = !p.saved;
    back.textContent = p.saved ? `Back to ${own || 'my location'}` : '';
    document.getElementById('place-line-msg').textContent = '';
  }
  // Nothing saved: one "Change" button, which opens the zip field and "Use
  // my location". Collapsed at first so cars sit on the first screen (the
  // open form took a third of a phone screen above the first car).
  const open = el.dataset.open === '1';
  document.getElementById('place-line-form').hidden = p.saved || !open;
  const change = document.getElementById('place-line-change');
  change.hidden = p.saved || open;
  change.setAttribute('aria-expanded', open ? 'true' : 'false');
  el.style.display = '';
}
document.getElementById('place-line-change').addEventListener('click', () => {
  document.getElementById('place-line').dataset.open = '1';
  renderPlaceLine();
  const input = document.getElementById('place-line-input');
  if (input) input.focus({ preventScroll: true });
});
document.getElementById('place-line-go').addEventListener('click', async () => {
  const input = document.getElementById('place-line-input');
  const msg = document.getElementById('place-line-msg');
  const pc = normalizePostal(input.value);
  if (!pc) {
    msg.textContent = POSTAL_CA ? 'Enter your postal code.' : 'Enter a 5-digit zip code.';
    input.focus();
    return;
  }
  msg.textContent = '';
  document.getElementById('live-zip').value = pc.code;
  await setZipCenter(pc.code);
  if (_tempPlace) { msg.textContent = 'We could not find that one. Check it and try again.'; input.focus(); return; }
  input.value = '';
  afterPlaceChange();
});
document.getElementById('place-line-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); document.getElementById('place-line-go').click(); }
});
document.getElementById('place-line-gps').addEventListener('click', useMyLocation);
document.getElementById('place-line-back').addEventListener('click', placeBackToOwn);

/* GPS "near me". Native: Capacitor Geolocation plugin, so iOS shows the real
 * system prompt ("YardScout would like to use your location") instead of the
 * WKWebView one that says "localhost". Web: browser geolocation (needs HTTPS). */
async function useMyLocation() {
  const btns = [document.getElementById('live-gps'), document.getElementById('zip-banner-gps'), document.getElementById('place-line-gps')].filter(Boolean);
  const busy = on => btns.forEach(b => {
    if (on) { b.disabled = true; b.dataset.orig = b.innerHTML; b.innerHTML = '&hellip;'; }
    else { b.disabled = false; b.innerHTML = b.dataset.orig; }
  });
  const onPos = (lat, lng) => {
    if (_tempPlace) placeReplaced();   // the visitor's own position replaces the guess for good
    activeZipCoords = { lat, lng };
    track('gps-used');
    localStorage.setItem('jh_gps', JSON.stringify(activeZipCoords));
    localStorage.removeItem('jh_zip');
    const zipEl = document.getElementById('live-zip');
    zipEl.value = '';
    zipEl.placeholder = 'Near me';
    busy(false);
    updateZipBanner();
    pfSyncWhere();
    renderLive();
    if (document.getElementById('tab-yards').classList.contains('active')) renderYards();
  };
  /* Honest errors: if location permission is denied (e.g. "Don't allow" was
   * tapped once — Android 11+ then silently rejects every later request with
   * NO system prompt), telling the user to "check access" without saying
   * where is useless. Point them at Settings explicitly. */
  const DENIED_MSG = IS_NATIVE
    ? "Location is turned off for YardScout. To use this, open your phone\u2019s Settings > Apps > YardScout > Permissions and allow Location — or enter a zip code instead."
    : "Location is blocked for this site. Allow location access in your browser\u2019s site settings, or enter a zip code instead.";
  const GENERIC_MSG = "Couldn\u2019t get your location. Check that location access is allowed for YardScout, or enter a zip code instead.";
  const onErr = async (e) => {
    busy(false);
    // Native plugin rejects permission denials with OS-PLUG-GLOC-0003 (both
    // iOS and Android); web GeolocationPositionError uses code 1. As a
    // fallback, ask the plugin for the current permission state.
    let denied = e && (e.code === 'OS-PLUG-GLOC-0003' || e.code === 1);
    if (!denied && nativeGeo) {
      try {
        const st = await nativeGeo.checkPermissions();
        denied = st.location === 'denied' && st.coarseLocation === 'denied';
      } catch (_) { /* best effort — fall through to generic message */ }
    }
    alert(denied ? DENIED_MSG : GENERIC_MSG);
  };
  const opts = { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 };
  const nativeGeo = IS_NATIVE && window.Capacitor?.Plugins?.Geolocation;
  if (nativeGeo) {
    busy(true);
    try {
      const pos = await nativeGeo.getCurrentPosition(opts);
      onPos(pos.coords.latitude, pos.coords.longitude);
    } catch (e) { onErr(e); }
    return;
  }
  if (!navigator.geolocation) { alert('Your browser does not support location.'); return; }
  busy(true);
  navigator.geolocation.getCurrentPosition(
    pos => onPos(pos.coords.latitude, pos.coords.longitude), onErr, opts);
}
document.getElementById('live-gps').addEventListener('click', useMyLocation);
document.getElementById('zip-banner-gps').addEventListener('click', useMyLocation);

/* ===== PRO =====
 * Pro ships exclusively through the iOS app (StoreKit, $8.99/mo). Web
 * touchpoints open the same upgrade sheet; its CTA links to the App Store. */
const FREE_SAVE_CAP = 5;

// Pro is a PAID product (App Store subscription). The only legitimate Pro
// sources are a StoreKit entitlement ('iap') or an account tier ('account').
// Anything else — the old ?pro=1 URL hatch, the old 7-tap dev toggle, a
// hand-edited localStorage — is revoked at boot. Real subscribers are
// re-granted moments later when the native launch entitlement check runs.
(() => {
  const src = localStorage.getItem('jh_pro_source');
  if (localStorage.getItem('jh_pro') === '1' && src !== 'iap' && src !== 'account') {
    localStorage.removeItem('jh_pro');
  }
})();
function isPro() { return localStorage.getItem('jh_pro') === '1'; }

const selectedPlan = 'pro';   // one plan; the name the account checkout sends

let upgradeTrigger = 'unknown';
let lastPaywallAt = 0;
/* One line of local proof at the top of the Pro sheet: what actually
 * landed near this person this week (their watches first, else everything
 * in their radius). Silent when there's nothing true to say. */
function proSheetProof() {
  if (!liveLoaded) return '';
  const week = isNewArrival;
  const watches = loadWatchlist();
  if (watches.length) {
    const ids = new Set();
    for (const e of watches) for (const v of liveInventory) if (week(v) && watchlistMatches(e, v)) ids.add(v.id);
    if (ids.size) return `${ids.size} ${ids.size === 1 ? 'car' : 'cars'} matching your watches landed this week.`;
  }
  if (!activeZipCoords) return '';
  const r = effectiveRadiusMi();
  let n = 0;
  for (const v of liveInventory) { if (!week(v)) continue; const d = vehicleDistanceMi(v); if (d != null && (!r || d <= r)) n++; }
  if (!n) return '';
  const cars = `${n.toLocaleString()} ${n === 1 ? 'car was' : 'cars were'} set out`;
  return r ? `${cars} within ${r} miles of you this week.` : `${cars} this week.`;
}
/* Paywall at the moment of value: opened from a locked part or "What
 * you'd save" on a specific car, the sheet leads with THAT car — what it
 * is, where, how many parts, and a floored value bucket. Which parts, the
 * yard's prices and the savings stay Pro. */
function proSheetCarHtml(enc) {
  if (!enc || !liveLoaded) return '';
  const key = safeDecode(enc);
  const v = liveInventory.find(x => vehicleKey(x) === key);
  if (!v || !v.topParts || !v.topParts.length) return '';
  const confirmed = v.topParts.filter(p => p.trim_status !== 'unconfirmed');
  const high = confirmed.reduce((s, p) => s + (p.high || 0), 0);
  const bucket = [1500, 1000, 500, 250, 100].find(b => high >= b);
  const fast = v.topParts.some(p => p.sell_speed === 'Fast');
  const d = vehicleDistanceMi(v);
  const where = [v.location, d != null ? Math.round(d) + '\u00a0mi' : '', v.row ? 'Row ' + v.row : ''].filter(Boolean).map(escapeHtml).join(' &middot; ');
  return `<div class="pro-car-name">${escapeHtml(`${v.year} ${v.make} ${v.model}`)}</div>
    <div class="pro-car-where">${where}</div>
    <div class="pro-car-facts">${v.topParts.length} part${v.topParts.length === 1 ? '' : 's'} worth checking${bucket ? ` &middot; <strong>$${bucket.toLocaleString()}+</strong> to buy them used online` : ''}${fast ? ' &middot; some get picked over fast' : ''}</div>`;
}
/* What the Pro sheet says for what was tapped (2026-12-22; it had one fixed
 * headline for every gate): a headline, one line, and at most three benefits
 * that the line does not already make. o: { native, car, proof }: car = the
 * tapped car's name when its box is shown, proof = proSheetProof().
 * Honesty rules kept here: the apps push within hours, a web purchase emails
 * the same day (never a push on the web); the yard's own price only where the
 * yard publishes a list; the free side is stated as it is on this platform
 * (the apps' free tier has one instant watch within 50 mi, the web's none). */
function proSheetPitch(trigger, o) {
  const t = String(trigger || ''), native = !!(o && o.native), car = (o && o.car) || '', proof = (o && o.proof) || '';
  const P = {
    prices: 'Used prices online for each part, and the yard’s own price where it posts one',
    fast: 'Which parts get picked over fast, so you know what to pull first',
    alerts: native ? 'A push within hours on every watch (free: one watch, within 50 mi)'
      : 'An email the same day a car you’re watching is found (free: a Monday recap)',
    watches: 'Up to 20 watches at any distance (free: 5, within 250 mi)',
    far: 'Every yard in the country, not just within 250 mi',
    trims: 'Watches for one trim, or for 4WD/AWD only',
    sorts: 'Lists sorted by most to save or leaving soonest',
  };
  const pick = (title, lead, ...keys) => ({ title, lead, points: keys.map(k => P[k]) });
  const alertTitle = native ? 'Get a push within hours when the car you want lands' : 'Get an email the day the car you want lands';
  const sortLead = {
    'sort-leaving-soonest': ['Sort by leaving soonest', 'Cars closest to the end of their usual stay come first. It’s an estimate from how long cars last at each yard.'],
    'sort-smart-profit': ['Sort by worth the trip', 'Fresh cars with the most to save come first.'],
    'sort-gold-first': ['Sort by most to save', 'Cars where pulling it yourself saves the most come first.'],
    'sort-fastest-sell': ['Sort by picked over fast', 'Cars with the parts that go quickest come first.'],
  }[t];
  if (sortLead) return pick(sortLead[0], sortLead[1], 'prices', 'fast', 'alerts');
  if (car) return pick('See what this car’s parts are worth',   // the box under it names the car
    'Pro shows what each part sells for used online, and this yard’s own price if it posts one.', 'fast', 'alerts', 'far');
  const far = /^radius-(\d+)mi$/.exec(t);
  if (far) return pick(`Search yards within ${far[1]}\u00a0mi`, 'Free covers yards within 250 mi of you. Pro has no distance limit.', 'watches', 'prices', 'alerts');
  switch (t) {
    case 'part-value': case 'card-value': case 'yard-rows-value': case 'pf-value':
      return pick(t === 'yard-rows-value' ? 'See what each car’s parts are worth' : t === 'pf-value' ? 'See what the used part goes for online' : 'See what each part is worth',
        'Check the prices before you drive: used prices online, and the yard’s own price if it posts one.', 'fast', 'alerts', 'far');
    case 'sample-note':
      return pick('See prices like these on nearly every car', 'Your free car shows what Pro shows: what each part sells for, and which ones go fast.', 'alerts', 'watches', 'far');
    case 'radius-any-distance': case 'widen-radius-nationwide': case 'nationwide-browse': case 'zip-banner-nationwide':
    case 'no-zip-empty-state': case 'yards-show-all': case 'yard-beyond-radius':
      return pick('Search every yard, at any distance', 'Free covers yards within 250 mi of you. Pro has no distance limit.', 'watches', 'prices', 'alerts');
    case 'watch-anywhere':
      return pick('Watch for a car anywhere in the country', 'Free watches stay within 250 mi of you. Pro watches every yard.', 'alerts', 'trims', 'prices');
    case 'watch-limit':
      return pick('Watch for more than 5 cars', 'Free covers 5 watches within 250 mi. Pro covers 20, at any distance.', 'alerts', 'trims', 'prices');
    case 'watch-near-miss':
      return pick('Hear about the next one the day it lands',
        native ? 'Pro would have pushed that one the day it landed.' : 'Pro would have emailed you about that one the same day.', 'alerts', 'watches', 'prices');
    case 'saved-cap':
      return pick('Put more than 5 cars on your pull sheet', 'Free holds 5. Take one off to make room, or keep as many as you like with Pro.', 'prices', 'fast', 'alerts');
    case 'trim-filter':
      return pick('Filter cars by trim', 'Show only the trims you’re after, confirmed by the VIN.', 'trims', 'prices', 'alerts');
    case 'watch-trim':
      return pick('Watch for one trim, or 4WD only', 'Pro alerts skip the cars that aren’t the trim or drivetrain you want, confirmed by the VIN.', 'alerts', 'watches', 'prices');
    default: {
      // The header pill, the alert gates, and anything new: alerts first.
      const lead = native ? 'Pro pushes every watch, so you get there before the parts are gone.' : 'Pro emails you the day a scan finds one, so you get there before the parts are gone.';
      return pick(alertTitle, (proof ? proof + ' ' : '') + lead, 'prices', 'watches', 'fast');
    }
  }
}
/* The free trial leads the sheet when, and only when, the store or the Worker
 * says this person can have it (refreshNativeIapUi, applyWebTrialUi). */
function setSheetTrial(days) {
  const el = document.getElementById('pro-eyebrow');
  if (el) el.textContent = days > 0 && !isPro() ? `YardScout Pro, free for ${days} days` : 'YardScout Pro';
}
/* The pinned footer shows the one primary button that applies (web checkout,
 * the phone's store, or the app's subscribe) and nothing for a Pro member. */
function refreshUpgradeFoot() {
  const sheet = document.getElementById('upgrade-sheet'), foot = document.getElementById('upgrade-foot');
  if (!sheet || !foot) return;
  const apiMode = !IS_NATIVE && window.YSApi && YSApi.enabled();
  const any = ['ent-buy', 'store-buy', 'iap-buy'].some(id => { const el = document.getElementById(id); return el && el.style.display !== 'none'; });
  const on = any && !isPro() && !apiMode;
  foot.style.display = on ? '' : 'none';
  sheet.classList.toggle('no-foot', !on);
}
function openUpgradeSheet(trigger, carKey) {
  upgradeTrigger = trigger || 'unknown';
  lastPaywallAt = Date.now();   // the rating sheet never follows a paywall (maybeAskForReview)
  {
    const $ = (id) => document.getElementById(id);
    const pro = isPro();
    const car = pro ? '' : proSheetCarHtml(carKey);
    const box = $('pro-car'), title = $('pro-title'), lead = $('pro-proof'), list = $('pro-points'), all = $('pro-all');
    if (box) { box.innerHTML = car; box.style.display = car ? '' : 'none'; }
    const v = car && liveInventory.find(x => vehicleKey(x) === safeDecode(carKey));
    // A member sees what they have, not a pitch.
    const p = pro ? { title: 'What you have with Pro', lead: '', points: [] }
      : proSheetPitch(upgradeTrigger, { native: IS_NATIVE, car: v ? `${v.year} ${v.make} ${v.model}` : '', proof: proSheetProof() });
    if (title) title.textContent = p.title;
    if (lead) { lead.textContent = p.lead; lead.style.display = p.lead ? '' : 'none'; }
    if (list) { list.innerHTML = p.points.map(x => `<li>${escapeHtml(x)}</li>`).join(''); list.style.display = p.points.length ? '' : 'none'; }
    if (all) all.open = pro;
    // The apps ask the store again on every open (refreshNativeIapUi); no
    // trial wording until it answers.
    if (pro || IS_NATIVE) setSheetTrial(0);
    if (car) track('pro-lock-car');
  }
  // "Paywall opens" are prospects only. A Pro member's own sheet, and the
  // re-open after a checkout or an unlock code, go under another name that
  // is not a funnel counter.
  track((paywallIsProspect(upgradeTrigger, isPro()) ? 'pro-lock/' : 'pro-sheet-member/') + upgradeTrigger);
  // Native builds never enter Stripe billing mode — Pro purchase on iOS will
  // go through StoreKit IAP when it ships; until then natives see the waitlist.
  const apiMode = !IS_NATIVE && window.YSApi && YSApi.enabled();
  const proState = document.getElementById('upgrade-pro-state');
  // "Already have Pro?" lives outside #upgrade-form-wrap so native apps show
  // it too (a comp or web purchase has no App Store receipt to restore).
  const redeem = document.getElementById('ent-redeem');
  if (redeem) redeem.style.display = (isPro() || apiMode) ? 'none' : '';
  {
    // A free trial running on this device: when it ends and how to cancel.
    const tl = document.getElementById('pro-trial-line');
    const t = isPro() && typeof proTrialLine === 'function'
      ? proTrialLine(trialEndAt(), Date.now(), IS_NATIVE ? (IS_ANDROID ? 'android' : 'ios') : 'web') : '';
    if (tl) { tl.textContent = t; tl.style.display = t ? '' : 'none'; }
  }
  if (isPro()) {
    // Already Pro: no waitlist, no "launches soon" — just confirmation.
    document.getElementById('upgrade-form-wrap').style.display = 'none';
    document.getElementById('upgrade-thanks').style.display = 'none';
    if (proState) proState.style.display = '';
  } else if (apiMode) {
    // Real billing: the waitlist form gives way to sign-in + checkout.
    document.getElementById('upgrade-form-wrap').style.display = 'none';
    document.getElementById('upgrade-thanks').style.display = 'none';
    if (proState) proState.style.display = 'none';
  } else if (IS_NATIVE) {
    // Native: Pro is purchasable in-app — never show the web waitlist.
    // refreshNativeIapUi (below) reveals the StoreKit subscribe flow.
    document.getElementById('upgrade-form-wrap').style.display = 'none';
    document.getElementById('upgrade-thanks').style.display = 'none';
    if (proState) proState.style.display = 'none';
  } else {
    // Web: Pro is live in the iOS app — the sheet's CTA links to the App Store.
    document.getElementById('upgrade-form-wrap').style.display = '';
    document.getElementById('upgrade-thanks').style.display = 'none';
    if (proState) proState.style.display = 'none';
  }
  if (IS_NATIVE) {
    // The apps push; the web bullet is about email. The apps' free tier has
    // one instant watch, so "free: a Monday recap" would undersell it here.
    const li = document.getElementById('tier-alerts-li');
    if (li) li.innerHTML = '<strong>A push alert within hours on every watch, at any distance</strong> '
      + '&mdash; plus sale-day alerts (free: one watch within 50&nbsp;mi, the rest on Monday)';
  }
  // A Pro member has nothing to buy or restore here.
  if (IS_NATIVE && isPro()) { const iap = document.getElementById('native-iap'); if (iap) iap.style.display = 'none'; }
  refreshUpgradeFoot();
  { const sc = document.getElementById('upgrade-scroll'); if (sc) sc.scrollTop = 0; }   // every open starts at the lead
  document.getElementById('upgrade-sheet').classList.add('open');
  document.getElementById('upgrade-backdrop').classList.add('open');
  // Native app: swap the waitlist for the StoreKit subscribe flow when the
  // App Store product is loadable (defined later in the native module).
  if (IS_NATIVE && typeof refreshNativeIapUi === 'function') refreshNativeIapUi();
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = (id) => { const el = document.getElementById(id); return el && el.classList.contains('open'); };
  if (open('upgrade-sheet')) closeUpgradeSheet();
  else if (open('saved-sheet')) closeSavedSheet();
  else if (open('prices-sheet')) closePricesSheet();
});
function closeUpgradeSheet() {
  document.getElementById('upgrade-sheet').classList.remove('open');
  document.getElementById('upgrade-backdrop').classList.remove('open');
}

/* Re-apply every gate; called at startup and whenever pro state flips. */
function applyProGates() {
  const pro = isPro();
  // Dropdown inventory counts are Pro-only — rebuild the lists on tier change.
  if (liveLoaded) populateLiveMakeFilter();
  const pill = document.getElementById('pro-pill');
  if (pill) {
    pill.textContent = pro ? 'Pro \u2713' : 'Pro';
    pill.classList.toggle('active', pro);
  }
  // Nationwide browsing is Pro: the zip-banner skip and the "Any distance"
  // radius option say so honestly for free users, and work normally for Pro.
  const skipBtn = document.getElementById('zip-banner-skip');
  if (skipBtn) {
    skipBtn.className = pro ? 'zip-banner-skip' : 'pro-box zip-banner-skip-pro';
    skipBtn.innerHTML = pro ? 'Skip &mdash; show everything nationwide'
      : '<span class="pro-badge">Pro</span><span class="pro-box-line">Browse every yard nationwide</span><span class="pro-box-chev" aria-hidden="true">&rsaquo;</span>';
  }
  const anyOpt = document.querySelector('#live-radius option[value=""]');
  if (anyOpt) anyOpt.innerHTML = pro ? 'Any distance' : 'Any distance &mdash; Pro';
  // Value-intelligence sorts are Pro: a free user sorting by value would get
  // the ranking (the actual product) with the dollar signs merely hidden.
  const sortSel = document.getElementById('live-sort');
  [...sortSel.options].forEach(o => {
    if (!o.dataset.base) o.dataset.base = o.textContent;
    o.textContent = (!pro && PRO_SORTS.has(o.value)) ? o.dataset.base + ' \u2014 Pro' : o.dataset.base;
  });
  if (!pro && PRO_SORTS.has(sortSel.value)) sortSel.value = FREE_DEFAULT_SORT;
  // Tier-appropriate default: a Pro who never picked a sort gets Worth the
  // trip (that's what they paid for); free default stays Newest arrivals. An
  // explicit choice (jh_sort) always wins and is restored at boot.
  if (pro && !localStorage.getItem('jh_sort')) sortSel.value = 'smart-profit';
  // Trim / drivetrain watch filters are Pro: free sees the fields disabled
  // with an honest lock line; Pro gets them live.
  const driveEl = document.getElementById('alert-drive');
  const trimEl = document.getElementById('alert-trim');
  const lock = document.getElementById('alert-vpic-lock');
  if (driveEl) { driveEl.disabled = !pro; if (!pro) driveEl.value = ''; }
  if (trimEl) { trimEl.disabled = !pro; if (!pro) trimEl.value = ''; }
  if (lock) lock.style.display = pro ? 'none' : '';
  const pushPro = document.getElementById('alerts-push-pro');
  if (pushPro) pushPro.style.display = pro ? 'none' : '';
}

/* Sorting BY value hands out the value ranking even with prices blurred, so
 * those sorts ride with the Pro value data. Free sorts are the neutral ones. */
const PRO_SORTS = new Set(['smart-profit', 'gold-first', 'fastest-sell', 'leaving-soonest']);
const FREE_DEFAULT_SORT = 'date-desc';

// First-run honesty note: shown until dismissed, then never again.
(() => {
  const note = document.getElementById('first-run-note');
  if (!note) return;
  if (!localStorage.getItem('jh_honesty_ack')) note.style.display = '';
  document.getElementById('first-run-dismiss').addEventListener('click', () => {
    localStorage.setItem('jh_honesty_ack', '1');
    note.style.display = 'none';
  });
})();

document.getElementById('upgrade-backdrop').addEventListener('click', closeUpgradeSheet);
document.getElementById('upgrade-close').addEventListener('click', closeUpgradeSheet);
document.getElementById('pro-pill').addEventListener('click', () => openUpgradeSheet('header-pill'));
// Restore the remembered sort BEFORE the pro gates run: gates snap Pro-only
// values back for free users, so an invalid saved choice self-heals here.
(() => {
  const saved = localStorage.getItem('jh_sort');
  const sel = document.getElementById('live-sort');
  if (saved && [...sel.options].some(o => o.value === saved)) sel.value = saved;
})();
applyProGates();

/* ===== SAVED CARS (hearts + yard-visit sheet) ===== */
let savedCars = {};
try { savedCars = JSON.parse(localStorage.getItem('jh_saved') || '{}'); } catch (e) { savedCars = {}; }

function vehicleKey(v) { return v.vin || String(v.id); }
function isSaved(v) { return !!savedCars[vehicleKey(v)]; }
function persistSaved() {
  localStorage.setItem('jh_saved', JSON.stringify(savedCars));
  syncSavedCars();
}

/* Saved-car alerts (Pro): the visit list mirrors to the alert backend on
 * the same paths that carry watches — native device registration and the
 * web email-alerts sync — so a scan can say "it's gone" / "leaving soon".
 * Key = VIN or scraper id (what the server's vindex resolves); the rest is
 * only for the message. Capped at 50, newest saves first. */
const SAVED_SYNC_CAP = 50;
function savedSyncPayload() {
  return Object.entries(savedCars)
    .sort((a, b) => String(b[1].savedAt || '').localeCompare(String(a[1].savedAt || '')))
    .slice(0, SAVED_SYNC_CAP)
    .map(([key, s]) => ({
      key, id: s.id, year: s.year, make: s.make, model: s.model, location: s.location,
    }));
}
let _savedSyncTimer = null;
function syncSavedCars() {
  clearTimeout(_savedSyncTimer);
  _savedSyncTimer = setTimeout(() => {
    if (IS_NATIVE && typeof syncDeviceRegistration === 'function') syncDeviceRegistration();
    if (!IS_NATIVE && typeof syncEmailAlertWatches === 'function') syncEmailAlertWatches();
  }, 1500);
}

/* A saved car that is no longer in the loaded (nationwide) inventory has
 * been pulled or crushed since you saved it — the list keeps the snapshot
 * but says so quietly. Only judged once the inventory has loaded. */
let _liveKeySet = null, _liveKeySetFor = null;
function savedIsGone(key) {
  // Only the whole scan can say a car is gone (radius-first loads hold
  // just the shards near you until the rest arrives).
  if (!liveLoaded || !liveComplete || !liveInventory.length) return false;
  if (!_liveKeySet || _liveKeySetFor !== liveInventory) {
    _liveKeySet = new Set(liveInventory.map(vehicleKey));
    _liveKeySetFor = liveInventory;
  }
  return !_liveKeySet.has(key);
}

function toggleSaved(key) {
  if (savedCars[key]) {
    delete savedCars[key];
    buzz('off');
  } else {
    if (!isPro() && Object.keys(savedCars).length >= FREE_SAVE_CAP) {
      openUpgradeSheet('saved-cap');
      return;
    }
    const v = liveInventory.find(x => vehicleKey(x) === key);
    if (!v) return;
    // Snapshot the vehicle so the list survives the car leaving inventory.
    savedCars[key] = {
      vin: v.vin, id: v.id, year: v.year, make: v.make, model: v.model,
      row: v.row, location: v.location, city: v.city, state: v.state,
      dateAdded: v.dateAdded, topParts: v.topParts || [], hasMatch: v.hasMatch,
      savedAt: new Date().toISOString(),
    };
    buzz('add');
  }
  persistSaved();
  updateSavedPill();
  renderSavedSheet();
  if (typeof refreshPullBtns === 'function') refreshPullBtns(key);
}

function savedRange(s) {
  if (!s.topParts || !s.topParts.length) return null;
  // Only subtract pull costs that come from the yard's real price list; when a
  // part isn't covered we don't invent a cost — the range is flagged value-only.
  let lo = 0, hi = 0, unknownCost = false;
  s.topParts.forEach(p => {
    // "If equipped" (trim/option-unconfirmed) parts contribute $0 — the saved
    // list shows confirmed value only, same as the live cards and sorts.
    if (p.trim_status === 'unconfirmed') return;
    const lk = lookupYardCost(p.name, s.location);
    const cost = lk.cost != null ? lk.cost : 0;
    if (lk.cost == null) unknownCost = true;
    lo += p.low - cost;
    hi += p.high - cost;
  });
  // Same freshness discount the live cards apply, so the numbers agree.
  const fm = freshnessMultiplier(s.dateAdded);
  return { lo: Math.max(0, Math.round(lo * fm)), hi: Math.round(hi * fm), unknownCost };
}

function updateSavedPill() {
  const n = Object.keys(savedCars).length;
  const pill = document.getElementById('saved-pill');
  pill.style.display = n ? '' : 'none';
  document.getElementById('saved-count').textContent = n;
  // Map mode: the pull sheet button lives in the bottom sheet's header.
  const mp = document.getElementById('ms-pull');
  if (mp) { mp.hidden = !n; document.getElementById('ms-pull-n').textContent = n; }
  if (!n) closeSavedSheet();
}

/* Hours live with the yard: we do not collect them (owner question
 * 2026-11-13: "can I see the yard hours from a pull list?"). One tap opens
 * the yard by name in the phone's maps app, which shows today's hours, the
 * phone number and directions. Apple Maps in the iPhone app, Google Maps
 * everywhere else. */
function yardMapsUrl(yardName, city, state) {
  const name = String(yardName || '').replace(/\s*\(Premium\)\s*/i, ' ').replace(/\s+-\s+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!name || /^unknown yard$/i.test(name)) return '';
  const q = encodeURIComponent([name, [city, state].filter(Boolean).join(', ')].filter(Boolean).join(', '));
  return /iPhone|iPad|Macintosh/.test(navigator.userAgent) && IS_NATIVE
    ? `https://maps.apple.com/?q=${q}`
    : `https://www.google.com/maps/search/?api=1&query=${q}`;
}
function renderSavedSheet() {
  const list = document.getElementById('saved-list');
  const entries = Object.entries(savedCars);
  if (!entries.length) {
    list.innerHTML = '<div class="saved-empty">Tap \u201cAdd to pull sheet\u201d on any car to build your list for the yard.</div>';
    return;
  }
  // Group by yard; inside each yard sort by row number so the list matches a
  // physical walk through the lot.
  const byYard = {};
  entries.forEach(([key, s]) => {
    const yard = s.location || 'Unknown yard';
    (byYard[yard] = byYard[yard] || []).push([key, s]);
  });
  const rowNum = r => { const n = parseInt(String(r).replace(/\D/g, ''), 10); return isNaN(n) ? 9999 : n; };
  list.innerHTML = Object.keys(byYard).sort().map(yard => {
    const items = byYard[yard].sort((a, b) => rowNum(a[1].row) - rowNum(b[1].row));
    return `
      <div class="saved-yard-group">
        <div class="saved-yard-name">${escapeHtml(yard)} &middot; ${items.length} car${items.length > 1 ? 's' : ''}</div>
        ${(() => { const u = yardMapsUrl(yard, items[0][1].city, items[0][1].state); return u ? `<a class="saved-yard-link" href="${escapeHtml(u)}" target="_blank" rel="noopener" title="Opens this yard in Maps, which shows today’s hours">${ICON.pin} Hours and directions</a>` : ''; })()}
        ${items.map(([key, s]) => {
          const gone = savedIsGone(key);
          const parts = s.topParts || [];
          // Part names are free, top picks first; prices stay Pro.
          const names = partsByValue(parts, s.location).map(p => p.name);
          const partsTxt = !parts.length ? ''
            : `${parts.length} part${parts.length > 1 ? 's' : ''}: ${names.slice(0, 3).join(', ')}${parts.length > 3 ? ' and more' : ''}`;
          const setOut = s.dateAdded ? (setOutWords(s.dateAdded) || 'Set out ' + s.dateAdded) : '';
          return `
            <div class="saved-item${gone ? ' saved-gone' : ''}"${gone ? ' title="Not on the yard\u2019s current list \u2014 pulled or crushed since you saved it"' : ''}>
              ${rowPlateHtml(s.row)}
              <div class="saved-item-info">
                ${gone ? `<div class="saved-item-name">${escapeHtml(`${s.year} ${s.make} ${s.model}`)}</div>`
                  : `<button type="button" class="saved-item-name saved-open" data-vkey="${escapeHtml(key)}">${escapeHtml(`${s.year} ${s.make} ${s.model}`)}</button>`}
                <div class="saved-item-sub">${[gone ? 'No longer listed' : '', setOut].filter(Boolean).map(escapeHtml).join(' \u00b7 ')}</div>
                ${partsTxt ? `<div class="saved-item-parts">${escapeHtml(partsTxt)}</div>` : ''}
              </div>
              <button type="button" class="saved-remove" data-vkey="${escapeHtml(key)}" title="Take off the pull sheet" aria-label="Take ${escapeHtml(`${s.year} ${s.make} ${s.model}`)} off the pull sheet">${ICON.x}</button>
            </div>`;
        }).join('')}
      </div>`;
  }).join('');
}

function openSavedSheet() {
  renderSavedSheet();
  document.getElementById('saved-sheet').classList.add('open');
  document.getElementById('saved-backdrop').classList.add('open');
}
function closeSavedSheet() {
  document.getElementById('saved-sheet').classList.remove('open');
  document.getElementById('saved-backdrop').classList.remove('open');
}
document.getElementById('saved-pill').addEventListener('click', openSavedSheet);
document.getElementById('ms-pull').addEventListener('click', openSavedSheet);
document.getElementById('saved-backdrop').addEventListener('click', closeSavedSheet);
document.getElementById('saved-clear').addEventListener('click', () => {
  if (!confirm('Clear your pull sheet?')) return;
  buzz('off');
  savedCars = {};
  persistSaved();
  updateSavedPill();
  renderSavedSheet();
  renderLive();
});
document.getElementById('saved-list').addEventListener('click', e => {
  const open = e.target.closest('.saved-open');
  if (open) { closeSavedSheet(); openCarDetail(open.dataset.vkey, document.getElementById('saved-pill')); return; }
  const btn = e.target.closest('.saved-remove');
  if (!btn) return;
  toggleSaved(btn.dataset.vkey);
  renderLive();
});
document.getElementById('live-grid').addEventListener('click', e => {
  if (e.target.closest('.yard-site-link')) { track('yard-site-link'); return; } // anchor navigates normally
  const watch = e.target.closest('.watch-btn');
  if (watch) {
    e.preventDefault();
    watchFromCard(watch);   // free too (up to FREE_WATCH_LIMIT) — see QUICK WATCHES
    return;
  }
  const share = e.target.closest('.share-btn');
  if (share) {
    e.preventDefault();
    shareVehicle(share.dataset.vkey);
    return;
  }
  const btn = e.target.closest('.heart-btn');
  if (btn) {
    e.preventDefault();
    toggleSaved(btn.dataset.vkey);
    return;
  }
  // Car screen: the title, the parts line and "Details" open it, and so
  // does a tap anywhere else on the card that isn't a control or a link.
  const open = e.target.closest('.car-open');
  if (open) { e.preventDefault(); openCarDetail(open.dataset.vkey, open); return; }
  const card = e.target.closest('.car-card[data-vkey]');
  if (card && !e.target.closest('a, button, input, select, summary, details, label')) openCarDetail(card.dataset.vkey, card);
});
updateSavedPill();

document.getElementById('alert-matches-grid').addEventListener('click', e => {
  const btn = e.target.closest('.heart-btn');
  if (btn) { e.preventDefault(); toggleSaved(btn.dataset.vkey); return; }
  const open = e.target.closest('.car-open') || (!e.target.closest('a, button') && e.target.closest('.car-card[data-vkey]'));
  if (open) { e.preventDefault(); openCarDetail(open.dataset.vkey, open); }
});
/* Header zip chip: where the list is centred, one tap to change it. */
function updateZipChip() {
  const chip = document.getElementById('zip-chip');
  if (!chip) return;
  const zip = localStorage.getItem('jh_zip');
  const gps = localStorage.getItem('jh_gps');
  // A guess or a link's place has its own line above the list (renderPlaceLine).
  if (!activeZipCoords || (!zip && !gps) || _tempPlace) { chip.style.display = 'none'; return; }
  const r = typeof effectiveRadiusMi === 'function' ? effectiveRadiusMi() : null;
  chip.innerHTML = `${ICON.pin}<span class="zip-chip-zip">${escapeHtml(zip || 'Near me')}</span>${r ? `<span class="zip-chip-r">&middot; ${r}\u00a0mi</span>` : ''}`;
  chip.style.display = '';
}
document.getElementById('zip-chip').addEventListener('click', () => {
  try { document.querySelector('.tab[data-tab="live"]').click(); } catch (e) { /* boot race */ }
  const panel = document.getElementById('live-controls');
  if (!panel.classList.contains('open')) document.getElementById('live-filter-toggle').click();
  window.scrollTo({ top: 0 });
  const z = document.getElementById('live-zip');
  if (z) z.focus({ preventScroll: true });
});

/* ===== MORE PHOTOS OF ONE CAR (2026-12-22) =====
 * Owner: "I don't want it to mess with the flow but if it doesn't then sure."
 * Where the yard's own site shows several photos of a car under one number
 * (the published `more`; Pick Your Part: ten), the car screen's photo box
 * holds them side by side. Same box, same place, same first photo, plus a
 * small "1/10". A sideways swipe (arrows with a mouse, arrow keys) shows the
 * next one; a tap opens the viewer on the photo in view, and closing it comes
 * back to the photo seen last. List cards keep their one photo.
 * Loading: the photo in view, then one ahead, never the whole set. A photo
 * the yard's server turns out not to have (its no-such-photo picture,
 * photoFill) leaves the strip, and the count follows. One that failed to load
 * keeps its place and is asked for again when the person comes back to it. */
let _stripShot = '';   // the photo the car screen is on (its card address), kept when the screen is drawn again
/* More than the car's own photo to show? (Or its own turned out not to exist
 * and another does.) */
function photoIsStrip(info, shots) {
  return shots.length > 1 || (shots.length === 1 && shots[0].url !== info.url);
}
function stripNavHtml() {
  return `<button type="button" class="ps-nav ps-prev" aria-label="Previous photo">${ICON.back}</button><button type="button" class="ps-nav ps-next" aria-label="Next photo">${ICON.chevR}</button>`;
}
function photoStripHtml(info, shots, key, title) {
  const k = escapeHtml(key), t = escapeHtml(title);
  return `<div class="photo-box cd-photo photo-strip" role="group" aria-label="Photos of the ${t}" data-title="${t}" data-say="View photo">
      <div class="ps-track">${shots.map((s, i) => `<button type="button" class="ps-slide" data-photo-vkey="${k}" data-shot="${escapeHtml(s.url)}" data-label="${escapeHtml(s.label)}"${i ? ' tabindex="-1" aria-hidden="true"' : ''}><span class="ph-fill" aria-hidden="true"></span><img ${i ? 'data-src' : 'src'}="${escapeHtml(s.url)}" alt="" decoding="async" draggable="false" width="${info.w}" height="${info.h}"${info.blank ? ` data-blank="${info.blank}"` : ''} onload="photoFill(this)" onerror="photoImgFail(this)"></button>`).join('')}</div>
      <span class="photo-credit">${escapeHtml(info.label)}</span>
      <span class="ps-count" aria-hidden="true">1/${shots.length}</span>
      ${stripNavHtml()}
    </div>`;
}
/* The viewer's strip: each photo in its card size (already here when it was
 * looked at on the car screen), then the large one over it. */
function viewerStripHtml(info, shots, title) {
  const img = (u) => `<img data-src="${escapeHtml(u)}" alt="" decoding="async" draggable="false"${info.blank ? ` data-blank="${info.blank}"` : ''} onload="photoFill(this)" onerror="photoImgFail(this)">`;
  return `<div class="photo-strip pv-strip" role="group" aria-label="Photos of the ${escapeHtml(title)}" data-title="${escapeHtml(title)}" data-say="Photo">
      <div class="ps-track">${shots.map(s => `<div class="ps-slide" role="img" aria-hidden="true" data-shot="${escapeHtml(s.url)}" data-label="${escapeHtml(s.label)}" data-large="${escapeHtml(s.large)}">${img(s.url)}${img(s.large)}</div>`).join('')}</div>
      ${stripNavHtml()}
    </div>`;
}
const stripSlides = (strip) => [...strip.querySelectorAll('.ps-slide')];
const stripImgs = (slide) => [...slide.querySelectorAll('img')];
function stripLoad(slide) {
  for (const m of stripImgs(slide)) if (m.dataset.src) { const u = m.dataset.src; delete m.dataset.src; m.src = u; }
}
/* What the strip shows now: the count, the arrows, what a screen reader
 * hears, and what to load. Called after a scroll, a load and a photo taken out. */
function stripSync(strip) {
  if (!strip) return;
  const track = strip.querySelector('.ps-track'), slides = stripSlides(strip), n = slides.length;
  strip.classList.toggle('photo-failed', !n);
  strip.classList.toggle('ps-one', n < 2);
  if (!n) return;
  const i = Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / (track.clientWidth || 1)))), cur = slides[i];
  const arrived = strip._cur !== cur, said = `${i + 1}/${n}`;
  strip._cur = cur;
  if (arrived || strip._said !== said) {
    strip._said = said;
    const at = document.activeElement, focusLeft = at !== cur && slides.includes(at);
    for (const s of slides) {
      if (s === cur) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
      if (s.matches('button')) s.tabIndex = s === cur ? 0 : -1;
    }
    cur.setAttribute('aria-label', `${strip.dataset.say}${n > 1 ? ` ${i + 1} of ${n}` : ''} of the ${strip.dataset.title}${cur.dataset.label ? ': ' + cur.dataset.label.toLowerCase() : ''}`);
    if (focusLeft) cur.focus({ preventScroll: true });
    const count = strip.querySelector('.ps-count');
    if (count) count.textContent = said;
    strip.querySelector('.ps-prev').setAttribute('aria-disabled', String(i === 0));
    strip.querySelector('.ps-next').setAttribute('aria-disabled', String(i === n - 1));
    // Back on a photo that failed to load: ask once more.
    if (arrived) for (const m of stripImgs(cur)) if (!m.dataset.src && m.complete && !m.naturalWidth) { const u = m.src; m.src = u; }
  }
  stripLoad(cur);
  if (slides[i + 1] && stripImgs(cur).every(m => m.complete)) stripLoad(slides[i + 1]);
  if (strip._onShot) strip._onShot(cur, i, n);
}
/* Once the strip is on the page. shot: the photo to stand on, else the first. */
function stripStart(strip, shot, onShot) {
  let raf = 0;
  strip._onShot = onShot;
  strip.querySelector('.ps-track').addEventListener('scroll', () => {
    strip._moved = Date.now();
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; stripSync(strip); });
  }, { passive: true });
  stripShow(strip, shot);
}
/* Straight to one photo, no movement. */
function stripShow(strip, shot) {
  const to = shot && stripSlides(strip).find(s => s.dataset.shot === shot);
  if (to) strip.querySelector('.ps-track').scrollLeft = to.offsetLeft;
  stripSync(strip);
}
/* An arrow or arrow key: one photo along. A second press while the first is
 * still gliding counts from the photo that one is going to. */
function stripGo(strip, by) {
  const slides = stripSlides(strip);
  const from = Date.now() - (strip._goingAt || 0) < 500 && slides.includes(strip._going) ? strip._going : strip._cur;
  const to = slides[slides.indexOf(from) + by];
  if (!to) return;
  strip._going = to;
  strip._goingAt = Date.now();
  stripLoad(to);
  strip.querySelector('.ps-track').scrollTo({ left: to.offsetLeft, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
/* The yard's server has no such photo: out of every strip on the page. */
function stripDrop(shot) {
  _blankShots.add(shot);
  for (const s of document.querySelectorAll('.photo-strip .ps-slide')) {
    if (s.dataset.shot === shot) { s.classList.add('ps-blank'); stripTakeOut(s); }
  }
}
function stripTakeOut(slide) {
  const strip = slide.closest('.photo-strip');
  if (!strip) return;
  // Not while the strip moves under a finger: taking one out then would jerk it.
  if (Date.now() - (strip._moved || 0) < 250) { setTimeout(() => stripTakeOut(slide), 150); return; }
  const cur = strip._cur;
  slide.remove();
  if (cur && cur !== slide && cur.isConnected) strip.querySelector('.ps-track').scrollLeft = cur.offsetLeft;
  stripSync(strip);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.ps-nav');
  if (b) stripGo(b.closest('.photo-strip'), b.classList.contains('ps-next') ? 1 : -1);
});
document.addEventListener('keydown', (e) => {
  if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.altKey || e.ctrlKey || e.metaKey) return;
  const at = document.activeElement;
  const strip = document.querySelector('#photo-viewer.open') ? document.querySelector('#photo-viewer .photo-strip') : at && at.closest('.photo-strip');
  if (!strip) return;
  e.preventDefault();
  stripGo(strip, e.key === 'ArrowRight' ? 1 : -1);
});

/* ===== PHOTO VIEWER =====
 * The large form of a chain-hosted photo, shown whole (contain), with its
 * credit, a link to the car on the yard's own site, and a removal request
 * link for the photo's owner. Back / Escape close it. A car with several
 * photos opens on the one named by shot (MORE PHOTOS OF ONE CAR), else on
 * the first; the credit line and the removal request follow the photo. */
function openPhotoViewer(key, shot) {
  const v = liveInventory.find(x => vehicleKey(x) === key);
  const ex = v && extrasFor(v);
  const info = ex && ex[0] ? photoInfo(ex[0]) : null;
  if (!info || (info.heavy && !info.thumbLarge && !heavyPhotosLoaded.has(key))) return;
  const el = document.getElementById('photo-viewer');
  const img = document.getElementById('photo-viewer-img');
  const title = `${v.year} ${v.make} ${v.model}`;
  const shots = photoShots(ex[0], info), several = photoIsStrip(info, shots);
  img.removeAttribute('src');
  img.hidden = several;
  el.classList.remove('pv-failed', 'pv-shot-failed');
  if (!several) {
    img.onerror = () => el.classList.add('pv-failed');
    // A multi-megabyte original is never loaded on its own: the viewer shows
    // its resized large copy unless the person already tapped to load the file.
    img.src = info.heavy && info.thumbLarge && !heavyPhotosLoaded.has(key) ? info.thumbLarge : info.large;
    img.alt = title;
  }
  const link = yardPageUrl(v);
  const removal = (photo) => `mailto:yardscout.io@gmail.com?subject=${encodeURIComponent('Photo removal request')}&body=${encodeURIComponent(`Please remove this photo from YardScout.\n\nPhoto: ${photo}\nCar: ${title}, ${v.location}${v.vin ? ', VIN ' + v.vin : ''}\n`)}`;
  const foot = document.getElementById('photo-viewer-foot');
  foot.innerHTML = `
    <p class="pv-credit"${several ? ' aria-live="polite"' : ''}>${escapeHtml(info.label)}</p>
    <p class="pv-fail-note">This photo didn’t load from the yard’s site.</p>
    <div class="pv-links">
      ${link ? `<a class="locator-link" href="${escapeHtml(link.url)}" target="_blank" rel="noopener">View on ${escapeHtml(v.location)} ↗</a>` : ''}
      <a class="pv-remove" href="${removal(info.large)}">Photo owner? Request removal</a>
    </div>`;
  el.classList.add('open');
  el.setAttribute('aria-hidden', 'false');
  document.documentElement.classList.add('cd-lock');
  if (several) {
    img.insertAdjacentHTML('afterend', viewerStripHtml(info, shots, title));
    stripStart(el.querySelector('.pv-strip'), shot, (s, i, n) => {
      const credit = foot.querySelector('.pv-credit'), words = `${info.label}${n > 1 ? ` · ${s.dataset.label ? s.dataset.label + ', ' : ''}${i + 1} of ${n}` : ''}`;
      if (credit.textContent !== words) { credit.textContent = words; foot.querySelector('.pv-remove').href = removal(s.dataset.large); }
      el.classList.toggle('pv-shot-failed', stripImgs(s).every(m => !m.dataset.src && m.complete && !m.naturalWidth));
    });
  }
  try { history.pushState({ ysPhoto: key, ysCar: history.state && history.state.ysCar }, ''); } catch (e) { /* sandboxed */ }
  document.getElementById('photo-viewer-close').focus({ preventScroll: true });
  track('photo-viewer/' + info.key);
}
function hidePhotoViewer() {
  const el = document.getElementById('photo-viewer');
  if (!el.classList.contains('open')) return false;
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
  document.getElementById('photo-viewer-img').removeAttribute('src');
  const strip = el.querySelector('.pv-strip');
  if (strip) {
    // The car screen underneath stands on the photo seen last.
    const below = document.querySelector('#car-detail.open .photo-strip');
    strip.remove();
    if (below && strip._cur) stripShow(below, strip._cur.dataset.shot);
  }
  if (!document.querySelector('#car-detail.open, #yard-rows.open')) document.documentElement.classList.remove('cd-lock');
  return true;
}
function closePhotoViewer() {
  if (history.state && history.state.ysPhoto) history.back();   // popstate hides it
  else hidePhotoViewer();
}
window.addEventListener('popstate', () => {
  if (!(history.state && history.state.ysPhoto)) hidePhotoViewer();
});
document.getElementById('photo-viewer-close').addEventListener('click', closePhotoViewer);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.querySelector('#photo-viewer.open')) { e.stopImmediatePropagation(); closePhotoViewer(); }
}, true);
document.addEventListener('click', (e) => {
  const b = e.target.closest('.photo-box[data-photo-vkey], .ps-slide[data-photo-vkey]');
  // A tile's picture opens the car screen (CARS FEED); the viewer is one
  // more tap, on the car screen's own photo.
  const tile = b && b.closest('.car-tile[data-vkey]');
  if (tile) { e.preventDefault(); e.stopPropagation(); openCarDetail(tile.dataset.vkey, tile.querySelector('.tile-open') || tile); return; }
  if (!b || b.classList.contains('photo-failed')) return;
  e.preventDefault();
  e.stopPropagation();
  openPhotoViewer(b.dataset.photoVkey, b.dataset.shot);
}, true);
/* Heavy photo: tap loads the original into the same box (nothing auto-loads). */
document.addEventListener('click', (e) => {
  const b = e.target.closest('.photo-box[data-photo-load]');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  const key = b.dataset.photoLoad;
  const v = liveInventory.find(x => vehicleKey(x) === key);
  const ex = v && extrasFor(v);
  const info = ex && ex[0] ? photoInfo(ex[0]) : null;
  if (!info) return;
  heavyPhotosLoaded.add(key);
  const cls = [...b.classList].filter(c => c !== 'photo-box' && c !== 'photo-heavy' && c !== 'has-illo').join(' ');
  // The name badge stays under the original while it downloads.
  b.outerHTML = photoBoxHtml(info, key, `${v.year} ${v.make} ${v.model}`, cls, illoUnderHtml(v, ex));
  track('photo-load/' + info.key);
}, true);

/* ===== CAR SCREEN (pull-sheet detail) =====
 * A pushed screen over the list: row plate + yard locator, stay meter,
 * the parts checklist ("if equipped" parts grouped apart, $0 to ranking),
 * VIN, and one sticky action bar (pull sheet, watch, share). Android's
 * back button and the browser back gesture close it (history entry). */
let carDetailKey = null, carDetailOpener = null;
function carDirectionsUrl(v) {
  if (v.lat == null || v.lng == null) return '';
  const ll = `${v.lat},${v.lng}`;
  return /iPhone|iPad|Macintosh/.test(navigator.userAgent) && IS_NATIVE
    ? `https://maps.apple.com/?daddr=${ll}`
    : `https://www.google.com/maps/dir/?api=1&destination=${ll}`;
}
function renderCarDetail() {
  const box = document.getElementById('car-detail-body');
  const v = carDetailKey && liveInventory.find(x => vehicleKey(x) === carDetailKey);
  if (!box) return;
  if (!v) {
    box.innerHTML = '<div class="empty-state"><h3>This car isn\u2019t in the current list</h3><p>It may have left the yard since the last scan.</p></div>';
    document.getElementById('car-detail-actions').innerHTML = '';
    return;
  }
  const key = vehicleKey(v);
  refreshFreeCar();
  const isFreeCar = !isPro() && key === lastSampleKey;   // this week's free choice
  const unlocked = isPro() || isFreeCar;
  const val = (v.hasMatch && v.topParts && v.topParts.length) ? carValueParts(v, unlocked) : null;
  const lc = carLotClock(v);
  const setOut = parseYardDate(v.dateAdded);
  const dateStr = setOut ? setOut.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  const ex = extrasFor(v);
  const vm = vinMetaHtml(v, unlocked);
  const transShown = ex && ex[3] && isConfirmedManual(v) && manualSourceInfo(v).short
    ? `${ex[3]} (${manualSourceInfo(v).short})` : (ex ? ex[3] : '');
  const specs = [vm.spec, ...(ex ? [ex[1], shortEngine(ex[2]), transShown].filter(Boolean).map(escapeHtml) : [])].filter(Boolean);
  const d = vehicleDistanceMi(v);
  const place = [v.city, v.state].filter(Boolean).join(', ');
  // The distance is measured from where the list is centred: the visitor's
  // zip, or, while a guess or a link's place is on screen, that place (it
  // used to name the saved zip even then).
  const zip = _tempPlace ? tempPlaceWords() : localStorage.getItem('jh_zip');
  const where = [place ? escapeHtml(place) : '', d != null ? `${Math.round(d)}\u00a0mi${zip ? ' from ' + escapeHtml(zip) : ' away'}` : ''].filter(Boolean).join(' &middot; ');
  const dir = carDirectionsUrl(v);
  let stay = '';
  if (lc.listStale) stay = `<section class="cd-stay cd-stay-long">${yardListNoteHtml(v.location)}</section>`;
  else if (lc.longListed) stay = `<section class="cd-stay cd-stay-long">${longListedHtml(lc.daysOn)}</section>`;
  else if (lc.avg && lc.daysOn != null) {
    const f = (lc.daysOn + 1) / lc.avg;
    const word = lc.daysOn > 2 * lc.avg ? 'Past typical' : f >= 0.8 ? 'Leaving soon' : f >= 0.34 ? 'Mid-stay' : 'Fresh';
    const cls = f >= 0.8 ? 'late' : f >= 0.34 ? 'mid' : 'fresh';
    stay = `<section class="cd-stay ${cls}">
      <div class="cd-stay-lbl"><span>${lc.lotClock}</span><b>${word}</b></div>
      ${stayMeterHtml(lc.daysOn, lc.avg).replace('stay-meter', 'stay-meter stay-meter-lg')}
      <p class="cd-hint">An estimate from how long cars like this stayed at this yard before leaving &mdash; not a schedule.</p>
    </section>`;
  }
  // Lifespan line: only with this model's own history at this yard (the
  // scan publishes a model entry only past its minimum departure count;
  // the same data drives "leaves fast here").
  const lsm = lifespanFor(v);
  const lifeLine = lsm && lsm.basis === 'model-here'
    ? `<section class="cd-life">
        <p><strong>${escapeHtml(`${v.make} ${v.model}`)}s last about ${lsm.avg} days at this yard</strong> <span>(median of ${lsm.n} that already left${lsm.fast ? '; they go faster than most cars here' : ''})</span></p>
        ${nextOneHtml(v.make, v.model, 'cd-next')}
      </section>`
    : `<section class="cd-life">${nextOneHtml(v.make, v.model, 'cd-next')}</section>`;
  // The stale-yard warning the card carried ("yard list unchanged since"),
  // else the plain scan stamp.
  const scan = carScanLineHtml(v);
  const hours = yardMapsUrl(v.location, v.city, v.state);
  const pinfo = ex && ex[0] ? photoInfo(ex[0]) : null;
  const shots = pinfo ? photoShots(ex[0], pinfo) : [];
  box.innerHTML = `
    ${pinfo && photoIsStrip(pinfo, shots) ? photoStripHtml(pinfo, shots, key, `${v.year} ${v.make} ${v.model}`)
      : pinfo ? photoBoxHtml(pinfo, key, `${v.year} ${v.make} ${v.model}`, 'cd-photo', pinfo.heavy ? illoUnderHtml(v, ex) : '') : cdBadgeHtml(v, ex)}
    <p class="eyebrow">${dateStr ? setOutWords(v.dateAdded) + (setOutAhead(v.dateAdded) ? ' &middot; not on the lot yet' : '') : 'Set-out date unknown'}${isNewArrival(v) && !setOutAhead(v.dateAdded) ? ' &middot; <span class="eyebrow-new">New</span>' : ''}</p>
    <h2 class="cd-name" id="car-detail-title">${escapeHtml(`${v.year} ${v.make} ${v.model}`)}</h2>
    ${specs.length ? `<p class="cd-spec">${specs.join(' &middot; ')}</p>` : ''}
    ${notableTrimOf(v) ? `<p class="cd-spec cd-trim">${notableTrimBadgeHtml(v)} The VIN names this trim (NHTSA decode).</p>` : ''}
    ${isConfirmedManual(v) ? `<p class="cd-spec"><span class="badge badge-manual">Manual</span> ${escapeHtml(manualSourceInfo(v).tip)}</p>` : ''}
    <section class="locator">
      ${rowPlateHtml(v.row)}
      <div class="locator-text">
        <h3>${escapeHtml(v.location)}${saleBadgeHtml(v.location)}</h3>
        ${where ? `<p>${where}</p>` : ''}
        <div class="locator-links">
          ${hours ? `<a class="locator-link cd-hours" href="${escapeHtml(hours)}" target="_blank" rel="noopener" title="Opens this yard in Maps, which shows today’s hours, the phone number and directions">${ICON.pin} Hours and directions</a>`
            : dir ? `<a class="locator-link" href="${escapeHtml(dir)}" target="_blank" rel="noopener">${ICON.pin} Directions</a>` : ''}
          ${yardSiteLinkHtml(v)}
        </div>
      </div>
    </section>
    ${val && !unlocked && val.profitLine ? `<section class="cd-value">${val.profitLine}</section>` : ''}
    ${val && val.nParts ? `<section class="worth" aria-labelledby="worth-h">
      <h3 class="sec" id="worth-h">Worth pulling <span>${val.nParts} part${val.nParts > 1 ? 's' : ''} on this model</span></h3>
      <p class="cd-parts-summary">${val.partsSummary}</p>
      ${isFreeCar ? '<button type="button" class="sample-pitch" onclick="openUpgradeSheet(\'sample-note\')"><strong>Your free car this week.</strong> This is what Pro shows on nearly every car. <span class="sample-pitch-cta">See Pro &rarr;</span></button>' : ''}
      ${val.worthHtml}
      ${unlocked ? '' : freeCarOfferHtml(v)}
      ${val.alsoHtml}
      ${val.allValueHtml}
      ${val.optHtml}
    </section>`
      : '<p class="cd-hint cd-noparts">No parts from our list flagged on this model yet &mdash; the yard\u2019s own listing has the whole car.</p>'}
    ${stay}
    ${lifeLine}
    ${val && val.nParts ? val.partsList : ''}
    <section class="cd-ref">
      ${vm.vin ? `<div class="cd-vin">${vm.vin}${vm.warn}</div>` : ''}
      ${scan ? `<div class="cd-scan">${scan}</div>` : ''}
    </section>
    ${moreLikeThisHtml(v)}`;
  const strip = box.querySelector('.photo-strip');
  if (strip) stripStart(strip, _stripShot, (s) => { _stripShot = s.dataset.shot; });
  document.getElementById('car-detail-actions').innerHTML = `
    ${pullBtnHtml(key, true)}
    <button type="button" class="btn btn-quiet watch-btn cd-icon-btn ${hasWatchFor(v.make, v.model) ? 'watching' : ''}" data-make="${escapeHtml(v.make || '')}" data-model="${escapeHtml(v.model || '')}" title="${hasWatchFor(v.make, v.model) ? 'Watching \u2014 tap to stop' : 'Watch this model \u2014 get alerted when another shows up'}" aria-label="Watch this model">${ICON.bell}</button>
    <button type="button" class="btn btn-quiet share-btn cd-icon-btn" data-vkey="${escapeHtml(key)}" title="Share this find" aria-label="Share this car">${ICON.share}</button>`;
}
function openCarDetail(key, opener) {
  if (!key) return;
  const el = document.getElementById('car-detail');
  const wasOpen = el.classList.contains('open');
  carDetailKey = key;
  carDetailOpener = opener || document.activeElement;
  _stripShot = '';   // every car opens on its first photo
  renderCarDetail();
  el.scrollTop = 0;
  const sc = document.getElementById('car-detail-scroll'); if (sc) sc.scrollTop = 0;
  if (!wasOpen) {
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('cd-lock');
    try { history.pushState({ ysCar: key }, ''); } catch (e) { /* sandboxed */ }
  }
  track('car-detail');
  const back = document.getElementById('car-detail-back');
  if (back) back.focus({ preventScroll: true });
}
function hideCarDetail() {
  const el = document.getElementById('car-detail');
  if (!el || !el.classList.contains('open')) return;
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
  if (!document.querySelector('#yard-rows.open')) document.documentElement.classList.remove('cd-lock');
  carDetailKey = null;
  if (carDetailOpener && document.contains(carDetailOpener)) carDetailOpener.focus({ preventScroll: true });
  carDetailOpener = null;
}
function closeCarDetail() {
  if (history.state && history.state.ysCar) history.back();   // popstate hides it
  else hideCarDetail();
}
window.addEventListener('popstate', () => {
  if (!(history.state && history.state.ysCar)) hideCarDetail();
});
document.getElementById('car-detail-back').addEventListener('click', closeCarDetail);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && carDetailKey && !document.querySelector('#upgrade-sheet.open, #saved-sheet.open, #prices-sheet.open')) closeCarDetail();
});
// Share on a card (Cars list, Parts donors, Alerts hits): capture phase, so
// the grid's own click handlers never treat it as a tap on the card.
document.addEventListener('click', (e) => {
  const b = e.target.closest('.card-share');
  if (!b) return;
  e.preventDefault();
  e.stopPropagation();
  shareVehicle(b.dataset.vkey, b);
}, true);
document.getElementById('car-detail').addEventListener('click', e => {
  const watch = e.target.closest('.watch-btn');
  if (watch) { e.preventDefault(); watchFromCard(watch); return; }
  const share = e.target.closest('.share-btn');
  if (share) { e.preventDefault(); shareVehicle(share.dataset.vkey); return; }
  const heart = e.target.closest('.heart-btn');
  if (heart) { e.preventDefault(); toggleSaved(heart.dataset.vkey); return; }
  // "More <model> near you": a tile opens that car in place.
  const tile = e.target.closest('.car-tile[data-vkey]');
  if (tile && !e.target.closest('a')) { e.preventDefault(); openCarDetail(tile.dataset.vkey, carDetailOpener); }
});

/* ===== SHAREABLE FINDS (deep links) ===== */
let focusedCarKey = null;
/* "This week" from a yard card: Live tab scoped to that yard AND the last 7
 * days (the in-app twin of the public /yard/<slug> page). Cleared when the
 * yard filter changes or the banner's button is tapped. */
let liveWeekOnly = false;
function viewYardWeek(loc) {
  track('yard-week');
  liveWeekOnly = true;
  viewYardInLive(loc);
  if (liveLoaded) renderLive();
}
function jhClearWeek() { liveWeekOnly = false; renderLive(); }
/* "What landed this week near you" — all yards in the current radius. */
function viewWeekNearby() {
  track('week-nearby');
  liveWeekOnly = true;
  const loc = document.getElementById('live-filter-location');
  if (loc.value) { loc.value = ''; }
  try { document.querySelector('.tab[data-tab="live"]').click(); } catch (e) { /* boot race */ }
  if (liveLoaded) renderLive();
  window.scrollTo({ top: 0 });
}
document.addEventListener('click', (e) => {
  const c = e.target.closest('.week-make-chip');
  if (!c) return;
  const sel = document.getElementById('live-filter-make');
  sel.value = c.dataset.make;
  if (sel.value !== c.dataset.make) return;
  // Tagged: a week chip is not a Filters make choice (trackNarrow).
  sel.dispatchEvent(new CustomEvent('change', { detail: { route: 'week-chip' } }));
  window.scrollTo({ top: 0 });
});

/* decodeURIComponent throws URIError on a truncated escape ("%E0%A4%A" —
 * what SMS/Messenger do to long share links); fall back to the raw key so a
 * bad link degrades to "no match" instead of a dead app. */
function safeDecode(s) {
  try { return decodeURIComponent(s); } catch (e) { return s; }
}
function applyShareHash() {
  // #car= is the share-link form. (#alert=, the push form, opens the Alerts
  // tab with the car on top instead: see ALERT ARRIVAL.)
  const m = location.hash.match(/#car=([^&]+)/);
  focusedCarKey = m ? safeDecode(m[1]) : null;
}
window.addEventListener('hashchange', () => {
  if (handleRecapHash()) return;
  if (handleFalertHash()) return;
  const al = alertInfoFromHash(location.hash);
  if (al.id) {
    history.replaceState(null, '', location.pathname + location.search);
    openFromAlert(al.id, al);
    return;
  }
  const watch = parseWatchHash(location.hash);
  if (watch) {
    history.replaceState(null, '', location.pathname + location.search);
    jhOpenAlertsTab();
    startWatchIntent(watch);
    return;
  }
  const cars = parseCarsHash(location.hash);
  // #yard= / #near= (with or without #cars=): a place for this visit.
  const placeHash = location.hash;
  if (parseYardHash(placeHash) || parseNearHash(placeHash)) {
    history.replaceState(null, '', location.pathname + location.search);
    focusedCarKey = null;
    startPlaceLink(placeHash);
    if (cars) startCarsIntent(cars);
    else { try { document.querySelector('.tab[data-tab="live"]').click(); } catch (e) { /* boot race */ } }
    if (liveLoaded) { renderLive(); window.scrollTo({ top: 0 }); }
    return;
  }
  if (cars) {
    history.replaceState(null, '', location.pathname + location.search);
    startCarsIntent(cars);
    if (liveLoaded) { renderLive(); window.scrollTo({ top: 0 }); }
    return;
  }
  applyShareHash();
  if (liveLoaded) {
    renderLive();
    if (focusedCarKey) window.scrollTo({ top: 0 });
  }
});

/* ===== ALERT ENTRY (push-tap deep links) =====
 * A push alert PROVES a newer scan exists than whatever this session has
 * loaded — the alert fired from that scan's commit. The 19:44 incident:
 * push arrives, owner opens the app, and the watched 4Runner isn't there
 * because the app is still showing pre-scan cache. So entering from a
 * notification always bypasses the inventory caches. Reached from: the
 * native notification-tap listener (iOS + Android), the service worker's
 * web-push tap message, any #alert=<id> url, and a cold launch on one.
 *
 * ===== ALERT ARRIVAL (2026-12-01) =====
 * It happened again with the Orem 4Runner: push at 14:36:40 UTC, GitHub
 * Pages had the 14:35 scan from 14:37:18, the owner tapped at about 14:42
 * and saw "SCANNED 5H AGO" without the car. The tap's fresh fetch had
 * ridden on a plain resume revalidation (fixed in loadLiveInventory), and a
 * plain revalidation of manifest.json is answered by the site Worker's edge
 * copy (up to 5 minutes) — and the push itself goes out about a minute
 * before Pages has deployed the scan. So now:
 *   - the push names its scan and its cars (backend alertCars: id, year,
 *     make, model, yard, row, setOut; `scan`), beside the unchanged url;
 *   - opening from it goes to the Alerts tab, the alerted car(s) on top
 *     ("From your alert"), shown from the list when the list has them and
 *     from the push itself until then, with a line saying which;
 *   - when the push's scan is newer than the data on screen, the app fetches
 *     that scan once past every cache (manifest.json?scan=<scan>&t=<now>,
 *     cache 'reload'), the alerted cars' regions with the first screen;
 *   - if the scan has not reached the site yet (a tap within a minute or so
 *     of the push), it says so with a "Check again" button: one fetch per
 *     tap, and one per return to the app while the scan is remembered
 *     (ys_alert_pending, this phone only, until the data has it or a day
 *     passes). No timer polls yardscout.io.
 * Pushes from before this carry only the url: the same landing, the car from
 * the list (no copy from the push), the fetch past the caches as before. */
const ALERT_PENDING_KEY = 'ys_alert_pending';
const ALERT_PENDING_MAX_MS = 24 * 3600 * 1000;
const ALERT_ARRIVAL_MAX_MS = 12 * 3600 * 1000;
const ALERT_CARS_MAX = 3;          // backend/src/alerts.js ALERT_CARS_MAX
/* The alert this session was opened for (or that arrived while open):
 * { id, ids, cars, scan, at, loading, checks }, or null. */
let alertArrival = null;

/* A push's cars as the app shows them (array, or the JSON text FCM carries);
 * anything malformed is dropped. Pure (tested). */
function alertCleanCars(raw) {
  let list = raw;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch (e) { list = null; } }
  if (!Array.isArray(list)) return [];
  const str = (v, n) => (v == null || v === '' ? null : String(v).slice(0, n));
  return list.slice(0, ALERT_CARS_MAX).filter(c => c && typeof c === 'object' && c.id != null && String(c.id) !== '').map(c => ({
    id: String(c.id).slice(0, 80),
    year: Number.isFinite(+c.year) && +c.year > 1900 && +c.year < 2100 ? Math.floor(+c.year) : null,
    make: str(c.make, 40), model: str(c.model, 60), yard: str(c.yard, 80), row: str(c.row, 20),
    setOut: /^\d{4}-\d{2}-\d{2}$/.test(String(c.setOut || '')) ? String(c.setOut) : null,
  }));
}
/* A scan stamp, or null. One more than 6 h ahead of the phone's clock is
 * dropped: a scan can't be from the future, and a hand-made #alert= link
 * naming one would otherwise keep "hasn't reached the app yet" on screen
 * (and a fetch past the caches on every open) for the 24 h a pending alert
 * is kept. 6 h leaves room for a phone clock that is off. */
function alertCleanScan(s) {
  s = String(s || '');
  const t = Date.parse(s);
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) && isFinite(t) && t <= Date.now() + 6 * 3600 * 1000 ? s : null;
}
/* A push's data (native notification.data, the web push payload) as
 * {id, scan, cars}. Pure (tested). */
function alertInfoFrom(data) {
  const d = data && typeof data === 'object' ? data : {};
  const m = String(d.url || '').match(/#(?:alert|car)=([^&]+)/);
  const cars = alertCleanCars(d.cars);
  const id = m ? safeDecode(m[1]) : (cars[0] ? cars[0].id : null);
  return { id: id || null, scan: alertCleanScan(d.scan), cars };
}
/* #alert=<id>[&scan=<iso>][&ac=<cars as JSON>] (docs/sw.js opens a new
 * window on that when no app window is open). Pure (tested). */
function alertInfoFromHash(hash) {
  const h = String(hash || '');
  const m = h.match(/^#alert=([^&]+)/);
  if (!m) return { id: null, scan: null, cars: [] };
  const p = (k) => { const x = h.match(new RegExp('&' + k + '=([^&]*)')); return x ? safeDecode(x[1]) : null; };
  return { id: safeDecode(m[1]), scan: alertCleanScan(p('scan')), cars: alertCleanCars(p('ac')) };
}
/* Is the alert's scan newer than the data loaded? No scan named: false
 * (nothing to compare); no data loaded: true. Pure (tested). */
function alertScanNewer(scan, loaded) {
  const a = Date.parse(scan || '');
  if (!isFinite(a)) return false;
  const b = Date.parse(loaded || '');
  return !isFinite(b) || a > b;
}
/* What the "From your alert" block says. Pure (tested).
 *   'ok'       every alerted car is in the list
 *   'loading'  the fetch for it is running
 *   'behind'   the push's scan is newer than the data on screen
 *   'partial'  the data has that scan but not yet the region with the car
 *   'gone'     the whole scan is in and the car is not in it */
function alertArrivalNote({ loading = false, scan = null, loaded = null, complete = false, missing = 0 } = {}) {
  if (!missing) return 'ok';
  if (loading) return 'loading';
  if (alertScanNewer(scan, loaded)) return 'behind';
  if (!complete) return 'partial';
  return 'gone';
}
function alertPendingLoad() {
  try {
    const p = JSON.parse(localStorage.getItem(ALERT_PENDING_KEY) || 'null');
    if (!p || !alertCleanScan(p.scan) || !(Date.now() - (+p.at || 0) < ALERT_PENDING_MAX_MS)) return null;
    return { id: p.id ? String(p.id) : null, scan: alertCleanScan(p.scan), cars: alertCleanCars(p.cars), at: +p.at };
  } catch (e) { return null; }
}
function alertPendingSave(a) {
  try {
    if (a && a.scan) localStorage.setItem(ALERT_PENDING_KEY, JSON.stringify({ id: a.id, scan: a.scan, cars: a.cars, at: a.at || Date.now() }));
    else localStorage.removeItem(ALERT_PENDING_KEY);
  } catch (e) { /* private mode: remembered for this visit only */ }
}
/* The data has caught up with the remembered scan: forget it. */
function alertArrivalSync() {
  const p = alertPendingLoad();
  if (p && liveLoaded && liveScrapedAt && !alertScanNewer(p.scan, liveScrapedAt)) alertPendingSave(null);
}
function alertArrivalSet(info) {
  if (!info || !info.id) return null;
  const cars = Array.isArray(info.cars) ? info.cars : [];
  const ids = [String(info.id)];
  for (const c of cars) if (!ids.includes(c.id)) ids.push(c.id);
  alertArrival = { id: String(info.id), ids: ids.slice(0, ALERT_CARS_MAX), cars, scan: info.scan || null,
    at: info.at || Date.now(), loading: false, checks: 0 };
  if (alertArrival.scan && (!liveLoaded || alertScanNewer(alertArrival.scan, liveScrapedAt))) alertPendingSave(alertArrival);
  return alertArrival;
}
function alertFindVehicle(id) {
  if (!id || !liveLoaded) return null;
  return liveInventory.find(v => String(v.id) === id) || null;
}
function alertArrivalUnresolved() {
  const a = alertArrival;
  return !!a && (a.loading || a.ids.some(id => !alertFindVehicle(id)));
}
function alertsTabActive() {
  const t = document.getElementById('tab-alerts');
  return !!t && t.classList.contains('active');
}
/* Fetch the alert's scan past the caches, once, and redraw the block before
 * and after. a: the alert (null: a push without a car, e.g. a sale day). */
function alertArrivalLoad(a, { quiet = false, review = false } = {}) {
  if (a && a !== alertArrival && (!alertArrival || alertScanNewer(a.scan, alertArrival.scan))) alertArrivalSet(a);
  const cur = a ? alertArrival : null;
  if (cur) { cur.loading = true; if (alertsTabActive()) renderAlertArrival(); }
  return loadLiveInventory({ fresh: true, quiet, scan: cur ? cur.scan : null })
    .catch(() => { /* the load's own error path has said so */ })
    .then(() => {
      if (cur) { cur.loading = false; cur.checks = (cur.checks || 0) + 1; }
      alertArrivalSync();
      if (alertsTabActive()) renderAlerts();
      // A watched car that actually arrived is the app's best moment.
      if (review && cur && cur === alertArrival && alertFindVehicle(cur.id)) maybeAskForReview('alert-car');
    });
}
function openFromAlert(vehicleId, info) {
  track('alert-open' + (vehicleId ? '/car' : ''));
  if (carDetailKey) { try { closeCarDetail(); } catch (e) { /* not open after all */ } }
  const a = vehicleId ? alertArrivalSet(Object.assign({}, info || {}, { id: vehicleId })) : null;
  // The Alerts tab: the alerted car on top. A push without a car (sale
  // days, old payloads) lands there too, as before.
  jhOpenAlertsTab();
  window.scrollTo({ top: 0 });
  // The data on screen already has the alert's scan: nothing to fetch.
  if (a && a.scan && liveLoaded && !alertScanNewer(a.scan, liveScrapedAt)) {
    if (alertFindVehicle(a.id)) maybeAskForReview('alert-car');
    return;
  }
  alertArrivalLoad(a, { quiet: false, review: !!vehicleId });
}
/* A push that lands while the app is open (native pushNotificationReceived;
 * the phone shows no banner then). The person stays where they are: the car
 * waits on top of the Alerts tab, and the data catches up once. */
function alertReceivedInApp(info) {
  if (!info || !info.id) return;
  const a = alertArrivalSet(info);
  if (a.scan && liveLoaded && !alertScanNewer(a.scan, liveScrapedAt)) { if (alertsTabActive()) renderAlerts(); return; }
  alertArrivalLoad(a, { quiet: true });
}

/* ---- the block on the Alerts tab ---- */
function alertScanTimeText(scan) {
  const d = new Date(scan || '');
  if (!isFinite(d.getTime())) return '';
  const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? t
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + t;
}
/* The car as the push carried it, until the list has it: no part list, no
 * pull sheet button (those need the list's own record). */
function alertPushCardHtml(c) {
  const name = [c.year, c.make, c.model].filter(Boolean).join(' ') || 'The car from your alert';
  const d = c.setOut ? parseYardDate(c.setOut) : null;
  const dateStr = d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  return `
      <article class="car-card match-card is-alerted alert-push-card" data-alert-id="${escapeHtml(c.id)}">
        <div class="cc-head">
          ${rowPlateHtml(c.row)}
          <div class="cc-id">
            <h3 class="car-name">${escapeHtml(name)}</h3>
            ${c.yard ? `<div class="live-card-location">${ICON.pin} <span class="loc-name">${escapeHtml(c.yard)}</span></div>` : ''}
            <div class="car-meta"><span class="car-meta-text">${dateStr ? `<span title="Set-out date published by the yard">${escapeHtml(setOutWords(c.setOut))}</span>` : 'Set-out date unknown'}</span></div>
          </div>
          <div class="car-badges"><span class="badge badge-alert">From your alert</span></div>
        </div>
      </article>`;
}
function renderAlertArrival() {
  const el = document.getElementById('alert-arrival');
  if (!el) return;
  const a = alertArrival;
  if (!a) { el.hidden = true; el.innerHTML = ''; return; }
  const watchlist = loadWatchlist();
  const byId = new Map(a.cars.map(c => [c.id, c]));
  let missing = 0;
  const cards = a.ids.map(id => {
    const v = alertFindVehicle(id);
    if (v) return alertMatchCardHtml(v, watchlist, true);
    missing++;
    const c = byId.get(id);
    return c ? alertPushCardHtml(c) : '';
  }).join('');
  const state = alertArrivalNote({ loading: a.loading, scan: a.scan, loaded: liveLoaded ? liveScrapedAt : null, complete: liveComplete, missing });
  const at = alertScanTimeText(a.scan);
  const one = a.ids.length === 1;
  const note = {
    ok: '',
    loading: at ? `Loading the ${escapeHtml(at)} scan this alert came from&hellip;` : 'Loading the newest yard lists&hellip;',
    behind: `Your alert came from the ${escapeHtml(at)} scan, which hasn&rsquo;t reached the app yet. It usually does within a few minutes of the alert.`,
    partial: 'Loading the rest of the yards&hellip;',
    gone: one ? 'This car isn&rsquo;t in the yard&rsquo;s list any more. Yards sell and crush cars every day.'
      : 'Not in the yards&rsquo; lists any more. Yards sell and crush cars every day.',
  }[state];
  el.dataset.state = state;
  el.innerHTML = `<p class="aa-head">From your alert</p>`
    + (note ? `<div class="aa-note" role="status"><p>${note}</p>${state === 'behind' ? '<button type="button" class="btn aa-check" data-act="aa-check">Check again</button>' : ''}</div>` : '')
    + (cards ? `<div class="car-grid aa-grid">${cards}</div>` : '');
  el.hidden = false;
}
document.getElementById('alert-arrival').addEventListener('click', e => {
  if (e.target.closest('[data-act="aa-check"]')) {
    e.preventDefault();
    if (alertArrival && !alertArrival.loading) alertArrivalLoad(alertArrival, { quiet: false });
    return;
  }
  const btn = e.target.closest('.heart-btn');
  if (btn) { e.preventDefault(); toggleSaved(btn.dataset.vkey); return; }
  const open = e.target.closest('.car-open') || (!e.target.closest('a, button') && e.target.closest('.car-card[data-vkey]'));
  if (open) { e.preventDefault(); openCarDetail(open.dataset.vkey, open); }
});

/* ===== APP LINKS (universal links / Android app links) =====
 * A yardscout.io/car/<key> link tapped anywhere on a phone with the app
 * installed opens the app instead of the browser (the site Worker serves
 * apple-app-site-association + assetlinks.json). The native App plugin
 * hands us the URL: on a warm app via 'appUrlOpen', on a cold launch via
 * getLaunchUrl(). Either way it becomes the same #car= focus a web share
 * link uses, so the landing is identical. */
function openSharedCarUrl(rawUrl) {
  let u;
  try { u = new URL(rawUrl); } catch (e) { return; }
  const m = u.pathname.match(/^\/car\/([^/]+)\/?$/);
  if (!m) return;
  track('app-link-open');
  try { document.querySelector('.tab[data-tab="live"]').click(); } catch (e) { /* boot race */ }
  history.replaceState(null, '',
    location.pathname + location.search + '#car=' + encodeURIComponent(safeDecode(m[1])));
  applyShareHash();
  try { updateZipBanner(); } catch (e) { /* defined later during boot */ }
  if (liveLoaded) { renderLive(); window.scrollTo({ top: 0 }); }
}
(function wireAppLinks() {
  const AppP = IS_NATIVE && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (!AppP) return;
  try { AppP.addListener('appUrlOpen', (e) => { if (e && e.url) openSharedCarUrl(e.url); }); } catch (e) { /* older shell */ }
  try {
    AppP.getLaunchUrl().then((r) => { if (r && r.url) openSharedCarUrl(r.url); }).catch(() => {});
  } catch (e) { /* older shell */ }
})();

function jhClearFocus() {
  focusedCarKey = null;
  history.replaceState(null, '', location.pathname + location.search);
  renderLive();
}

// Share links go to the server-rendered page (backend/site-proxy/src/share.js)
// so they unfurl in forum threads / texts with the car, yard, row and crush
// window — and never carry capacitor://localhost from the native shells.
function shareUrlFor(v) {
  return 'https://yardscout.io/car/' + encodeURIComponent(vehicleKey(v));
}

async function shareVehicle(key, fromBtn) {
  const v = liveInventory.find(x => vehicleKey(x) === key);
  if (!v) return;
  const added = parseYardDate(v.dateAdded);
  const arrived = added
    ? added.toLocaleDateString('en-US', {
        month: 'short', day: 'numeric',
        ...(added.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}),
      }) : '';
  const bits = [`${v.year} ${v.make} ${v.model}`];
  if (v.row) bits.push(`Row ${v.row}`);
  const text = `${bits.join(' — ')} at ${v.location}${arrived ? ', set out ' + arrived : ''}`;
  const url = shareUrlFor(v);
  track('share-used');
  // Phones get the native share sheet; on a desktop that sheet is just a
  // clumsy way to copy, so copy the link straight to the clipboard there.
  const touchDevice = IS_NATIVE || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  if (navigator.share && touchDevice) {
    try { await navigator.share({ title: text, url }); return; } catch (e) { /* cancelled/unsupported -> fall through */ }
  }
  try {
    // Just the link — the page it opens carries the car, yard, row and dates.
    await navigator.clipboard.writeText(url);
    const btn = fromBtn || document.querySelector(`.share-btn[data-vkey="${CSS.escape(key)}"]`);
    if (btn) {
      const orig = btn.innerHTML;
      btn.innerHTML = '<small style="font-size: 0.6875rem;">Copied</small>';
      setTimeout(() => { btn.innerHTML = orig; }, 1400);
    }
  } catch (e) {
    prompt('Copy this link:', url);
  }
}

/* ===== THEME =====
 * Follows the OS by default; the header toggle pins light or dark
 * (ys_theme). The <head> applies the stored value before first paint. */
function effectiveTheme() {
  const pinned = document.documentElement.getAttribute('data-theme');
  if (pinned === 'dark' || pinned === 'light') return pinned;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function applyThemeColor() {
  const dark = effectiveTheme() === 'dark';
  const m = document.getElementById('theme-color');
  if (m) m.setAttribute('content', dark ? '#1C1C1A' : '#F4F2EC');
  // Native shells: status-bar icons must flip with the theme (Capacitor
  // StatusBar plugin; Style.Dark = light icons on a dark background).
  try {
    const SB = IS_NATIVE && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StatusBar;
    if (SB) {
      SB.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
      if (IS_ANDROID && SB.setBackgroundColor) SB.setBackgroundColor({ color: dark ? '#1C1C1A' : '#F4F2EC' }).catch(() => {});
    }
  } catch (e) { /* plugin absent in older shells */ }
  // The map's tiles follow the theme (light / dark style).
  try { if (typeof yardsView !== 'undefined' && yardsView === 'map' && window._yardsMap && _yardsMap.__style && _yardsMap.__style !== `https://tiles.openfreemap.org/styles/${mapDark() ? 'dark' : 'positron'}`) renderYardsMap(); } catch (e) { /* map not ready */ }
}
function toggleTheme() {
  const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('ys_theme', next); } catch (e) { /* private mode */ }
  applyThemeColor();
  track('theme/' + next);
}
document.getElementById('theme-toggle')?.addEventListener('click', toggleTheme);
try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyThemeColor); } catch (e) { /* old WebView */ }
applyThemeColor();

// Native shells: the yard card's "This week" shares the public page instead
// of bouncing the user out to the system browser.
document.addEventListener('click', (e) => {
  const b = e.target.closest('.yard-week-btn');
  if (!b || !b.dataset.yard) return;
  e.stopPropagation();
  viewYardWeek(b.dataset.yard);
}, true);
document.addEventListener('click', async (e) => {
  const b = e.target.closest('.yard-share-btn');
  if (!b) return;
  e.stopPropagation();
  const url = b.dataset.url;
  track('share-used');
  if (navigator.share) {
    try { await navigator.share({ title: 'This week at ' + b.dataset.yard, url }); return; } catch (err) { /* cancelled */ }
  }
  try { await navigator.clipboard.writeText(url); const o = b.textContent; b.textContent = 'Copied'; setTimeout(() => { b.textContent = o; }, 1400); } catch (err) { prompt('Copy this link:', url); }
});

/* First-run banner: ask for a zip once, in plain language. */
function updateZipBanner() {
  // A shared deep link should land on the car, not the onboarding banner.
  // The skip flag only counts for Pro — free users can't dismiss their way
  // into the national list, so the banner stays until they set a location.
  // A guess or a link's place on screen (or one being looked up) takes its
  // place: see A PLACE FOR THIS VISIT.
  const show = !focusedCarKey
    && !localStorage.getItem('jh_zip') && !localStorage.getItem('jh_gps')
    && !(isPro() && localStorage.getItem('jh_zip_skipped') === '1')
    && !_tempPlace && !placePending();
  document.getElementById('zip-banner').style.display = show ? '' : 'none';
  if (show) zipBannerCopy(carsIntent);
  renderPlaceLine();
}
/* Opened with a cars link, the card names the car (2026-11-16): "Find a
 * Nissan Xterra near you". Make and model only, as the link has them; no
 * years, trim or counts. Without a cars link, the card's own words. */
function zipBannerCarName(c) {
  if (!c || !c.make) return '';
  const tidy = (s) => { s = String(s || '').trim(); return s && s === s.toLowerCase() ? s.charAt(0).toUpperCase() + s.slice(1) : s; };
  return [tidy(c.make), tidy(c.model)].filter(Boolean).join(' ');
}
function zipBannerCopy(c) {
  const head = document.getElementById('zip-banner-head'), lead = document.getElementById('zip-banner-lead');
  if (!head || !lead) return;
  if (head.dataset.orig == null) { head.dataset.orig = head.innerHTML; lead.dataset.orig = lead.innerHTML; }
  const name = zipBannerCarName(c);
  if (!name) { head.innerHTML = head.dataset.orig; lead.innerHTML = lead.dataset.orig; return; }
  const a = /^[aeio]/i.test(name) ? 'an' : 'a';
  head.textContent = `Find ${a} ${name} near you`;
  lead.textContent = `Enter your zip or postal code and we’ll list every ${name} in the self-service yards near you.`;
}
document.getElementById('zip-banner-go').addEventListener('click', () => {
  const zip = document.getElementById('zip-banner-input').value.trim();
  if (!normalizePostal(zip)) {
    document.getElementById('zip-banner-input').style.borderColor = 'var(--red)';
    setTimeout(() => { document.getElementById('zip-banner-input').style.borderColor = ''; }, 1500);
    return;
  }
  document.getElementById('live-zip').value = zip;
  setZipCenter(zip);
});
document.getElementById('zip-banner-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('zip-banner-go').click();
});
document.getElementById('zip-banner-skip').addEventListener('click', () => {
  // Free users don't get a nationwide skip — honest Pro pitch instead.
  if (!isPro()) { openUpgradeSheet('zip-banner-nationwide'); return; }
  localStorage.setItem('jh_zip_skipped', '1');
  updateZipBanner();
  renderLive();
});

// Part-first search: lowercase query typed in the live-tab toolbar. Filters
// the grid to cars carrying a matching part (name or interchange provenance).
/* Spotted-part name matching — now serves the Parts tab's browse mode (the
 * Live-tab filter it powered was absorbed there, owner decision 2026-10). */
function partQueryHit(p, q) {
  return p.name.toLowerCase().includes(q)
    || (p.sharedWith || '').toLowerCase().includes(q);
}

function getFilteredLive() {
  // Focused shared-find view: show exactly that car, ignoring all filters, so
  // a deep link works for someone with no zip/radius state at all.
  // Matches the share key (vin || id) OR the bare id — alert emails link by
  // id (the scan's arrivals don't carry VINs).
  if (focusedCarKey) {
    const v = liveInventory.find(x => vehicleKey(x) === focusedCarKey || String(x.id) === focusedCarKey);
    if (v) return [v];
  }
  // Free tier requires a location: with no center there's no radius to scope
  // to, and the unscoped national list is Pro-only. (Shared deep links above
  // still work — they show exactly one car.)
  if (!isPro() && !activeZipCoords) return [];

  const makeFilter = document.getElementById('live-filter-make').value;
  const modelFilter = makeFilter ? selectedModels : null;   // empty set = all models
  const yearMin = parseInt(document.getElementById('live-filter-year-min').value, 10) || null;
  const yearMax = parseInt(document.getElementById('live-filter-year-max').value, 10) || null;
  const locationFilter = document.getElementById('live-filter-location').value;
  let sortBy = document.getElementById('live-sort').value;
  // Belt & suspenders: value sorts never apply for free even if the select
  // was tampered with.
  if (!isPro() && PRO_SORTS.has(sortBy)) sortBy = FREE_DEFAULT_SORT;
  const radiusMi = effectiveRadiusMi();
  // Trim (NOTABLE TRIMS): only with exactly one model picked. The stats
  // (cars per notable trim, cars that might be it) feed the Trim control.
  const trimKey = liveTrimKey(), trimWord = liveTrimWord();
  const trimStats = trimKey && notableTrims ? { key: trimKey, words: new Map(), unknown: new Map() } : null;

  let filtered = liveInventory.filter(v => {
    if (makeFilter && v.make !== makeFilter) return false;
    if (modelFilter && modelFilter.size && !modelFilter.has(canonicalModel(v.make, v.model))) return false;
    if (yearMin && (!v.year || v.year < yearMin)) return false;
    if (yearMax && (!v.year || v.year > yearMax)) return false;
    if (locationFilter && v.location !== locationFilter) return false;
    if (!locationFilter && yardDormant(v.location)) return false;  // dormant yards: only when picked
    if (liveWeekOnly && !isNewArrival(v)) return false;
    if (liveNewOnly && !setOutRecent(v, 2)) return false;
    if (liveSinceOnly && !setOutSince(v, FEED_SINCE_DAY)) return false;
    if (activeZipCoords && radiusMi) {
      const d = vehicleDistanceMi(v);
      if (d == null || d > radiusMi) return false;
    }
    if (trimStats) {
      const hits = notableTrimHitsOf(v);
      for (const w of hits) trimStats.words.set(w, (trimStats.words.get(w) || 0) + 1);
      if (trimWord && !hits.includes(trimWord)) {
        if (notableTrimMaybe(v, trimWord)) trimStats.unknown.set(trimWord, (trimStats.unknown.get(trimWord) || 0) + 1);
        return false;
      }
    }
    // 'manual' is the only Show option besides All cars. (The old 'valuable
    // parts' option was removed in the Oct 2026 needs-first copy rework —
    // a value-first filter was seller-framing baked into the UI; value info
    // stays on the cards and in the sorts, where it reads as context.)
    // Confirmed from the VIN decode or the yard's own listing — cars with
    // unknown transmission are excluded rather than guessed at (the inline
    // hint under the control says so).
    return true;
  });

  function totalProfit(v) {
    if (!v.topParts || !v.topParts.length) return 0;
    return v.topParts.reduce((sum, p) => {
      // "If equipped" (trim/option-unconfirmed) parts contribute $0 to all
      // sorting and totals — the car probably doesn't have them.
      if (p.trim_status === 'unconfirmed') return sum;
      const lookup = lookupYardCost(p.name, v.location);
      // No fabricated costs: subtract only real price-list costs (0 when unknown).
      const yc = lookup.cost != null ? lookup.cost : 0;
      return sum + ((p.low + p.high) / 2 - yc);
    }, 0);
  }
  function smartProfit(v) {
    return totalProfit(v) * freshnessMultiplier(v.dateAdded);
  }

  /* Decorate-sort-undecorate: sort keys are computed ONCE per vehicle (O(n)),
   * never inside the comparator. The old comparators recomputed profit (with
   * per-part yard-cost lookups) and re-parsed dates on every comparison --
   * ~3M comparator calls on 163k rows cost multiple SECONDS of main-thread
   * time and froze first paint. */
  const tsOf = v => {
    if (v._ts === undefined) v._ts = yardDateMs(v.dateAdded);
    return v._ts;
  };
  const speedRk = s => s === 'Fast' ? 3 : s === 'Medium' ? 2 : s === 'Slow' ? 1 : 0;
  // Fastest-sell ranks by CONFIRMED parts only — an unconfirmed hardtop that
  // "goes fast" (if it exists) must not put the car in the fast band.
  const bestSpeed = v => {
    const conf = (v.topParts || []).filter(p => p.trim_status !== 'unconfirmed');
    return conf.length ? Math.max(...conf.map(p => speedRk(p.sell_speed))) : 0;
  };
  // Days-on-lot as a share of the yard's historical average. Cars past 2x the
  // average have already defied it (the average predicts nothing for them),
  // so they rank below the genuine 0.8-2x leaving window; cars without
  // lifespan data sort last.
  const urgency = v => {
    const ls = lifespanFor(v);
    if (!ls || !v.dateAdded) return -1;
    const r = daysSinceAdded(v.dateAdded) / ls.avg;
    return r > 2 ? 0.75 : r;
  };

  let keyFn = null, asc = false, tieAsc = false;
  switch (sortBy) {
    case 'smart-profit': keyFn = smartProfit; break;
    // composite keys preserve the old multi-level tie-breaks: values stay well
    // below each 1e9/1e12 band, so bands never collide
    case 'gold-first': keyFn = v => (v.hasMatch ? 1e12 : 0) + (v.maxValue || 0); break;
    case 'fastest-sell': keyFn = v => bestSpeed(v) * 1e9 + totalProfit(v); break;
    case 'leaving-soonest': keyFn = urgency; tieAsc = true; break;
    case 'date-desc': keyFn = tsOf; break;   // unknown set-out dates (ts 0) land last, not faked
    // Ascending sorts: a missing date/year means "we don't know", never
    // "oldest" — unknowns get a beyond-the-range key so they land LAST.
    // (8.64e15 is the max JS date ms; 9999 clears any real model year.)
    case 'date-asc': keyFn = v => tsOf(v) || 8.64e15; asc = true; break;
    // Closest: cars without coords (or no zip center set — Pro nationwide)
    // key at 1e9 mi, so the date-desc tie-break takes over and the list
    // degrades gracefully to newest arrivals instead of a frozen order.
    case 'dist-asc': { const dOf = v => { const d = vehicleDistanceMi(v); return d == null ? 1e9 : d; }; keyFn = dOf; asc = true; break; }
    case 'year-desc': keyFn = v => v.year || 0; break;   // unknown years land last
    case 'year-asc': keyFn = v => v.year || 9999; asc = true; break;
  }
  const tieFn = tsOf, tieAscEff = tieAsc;
  if (sortBy === 'date-desc') {
    // Newest arrivals: strictly by set-out day. A newer car is never placed
    // below an older one for lacking a photo (owner, 2026-11-16: "I don't
    // think new arrivals should be buried by a day just because they don't
    // have a picture"; a one-day photo boost was tried that day and taken
    // out). Yards publish a DAY, so many cars tie; only inside a day does
    // anything else decide: cars whose photo shows in the list first, then
    // the nearest yard. (It used to be the order of the data files, which
    // put one yard's whole batch first.) Unknown dates stay last.
    const dOf = v => { const d = vehicleDistanceMi(v); return d == null ? 1e9 : d; };
    // The set-out day as a whole number (calendar days, no clock or DST in
    // it), remembered on the car; 0 when the date is unknown.
    const dayOf = v => {
      if (v._day === undefined) {
        const ts = tsOf(v);
        if (!ts) v._day = 0;
        else { const d = new Date(ts); v._day = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
      }
      return v._day;
    };
    // A frozen yard's cars, and cars that came in with a yard's flush, are
    // not arrivals: they go after every other car (still listed, marked),
    // except in the yard's own view (Yard filter on).
    const heldOf = locationFilter ? () => 0 : v => (arrivalHeld(v) ? 1 : 0);
    const dec = filtered.map(v => [dayOf(v), listPhotoFlag(v), dOf(v), v, heldOf(v)]);
    // The two newest days are ONE group, nearest yard first (owner,
    // 2026-11-19, after 48 cars set out that day 80 miles off led the list
    // over 52 set out the day before 1 mile away: "Yes" to "today's and
    // yesterday's cars treated as one group, closest yard first"). The
    // newest day is the newest one in THIS list (never a day after today),
    // so the group holds before a yard has published today's cars too.
    // Inside the group: the nearest yard, then the newer day, then the car
    // whose photo shows. A photo still never puts a car above a newer one
    // of the same yard (the 2026-11-16 rule above); only distance does,
    // across yards, and only between these two days. Every older day is as
    // before: strictly by day, then photo, then the nearest. With no place
    // set, or in one yard's own view, every distance ties and the order is
    // what it was.
    const now = new Date();
    const today = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
    let top = 0;
    for (const x of dec) if (!x[4] && x[0] > top && x[0] <= today) top = x[0];
    // A car dated after today is listed before it is out (setOutAhead): it
    // sorts with the newest group too, by its yard's distance, after that
    // yard's cars already out. It used to lead the whole list (2026-12-14).
    const ahead = x => (x[0] > today ? 1 : 0);
    // x[5]: the day a car sorts under (the day before the newest sorts with
    // it, and so does a car dated after today)
    for (const x of dec) x.push(!x[4] && top && (x[0] === top - 1 || ahead(x)) ? top : x[0]);
    const inTop = x => !x[4] && top > 0 && x[5] === top;
    dec.sort((x, y) => (x[4] - y[4]) || (y[5] - x[5])
      || (inTop(x) ? (x[2] - y[2]) || (ahead(x) - ahead(y)) || (y[0] - x[0]) || (y[1] - x[1])
                   : (y[1] - x[1]) || (x[2] - y[2])));
    filtered = dec.map(d => d[3]);
  } else if (keyFn) {
    const dec = filtered.map(v => [keyFn(v), tieFn(v), v]);
    dec.sort((x, y) => (asc ? x[0] - y[0] : y[0] - x[0])
      || (tieAscEff ? x[1] - y[1] : y[1] - x[1]));
    filtered = dec.map(d => d[2]);
  }
  if (!focusedCarKey) _trimStats = trimStats;
  return filtered;
}

function updateLiveFilterCount() {
  let n = 0;
  if (document.getElementById('live-filter-make').value) n++;
  if (selectedModels.size) n++;
  if (liveTrimWord()) n++;
  if (document.getElementById('live-filter-year-min').value
      || document.getElementById('live-filter-year-max').value) n++;
  if (document.getElementById('live-filter-location').value) n++;
  // Radius counts only when moved off the default — the untouched 100 mi
  // ships with the app, so it isn't "a filter the user applied".
  if (activeZipCoords && document.getElementById('live-radius').value !== DEFAULT_RADIUS) n++;
  const el = document.getElementById('live-filter-count');
  el.style.display = n ? 'inline-grid' : 'none';
  el.textContent = n;
}

/* Last-scan stamp for the always-visible "Updated" chip (Live + Yards bars):
 * short relative time in the chip, full timestamp in the hover title. */
function scrapeAgoLabel() {
  if (!liveScrapedAt) return '\u2014';
  const hrs = Math.floor((Date.now() - new Date(liveScrapedAt)) / 3.6e6);
  return hrs < 1 ? 'just now' : hrs < 48 ? `${hrs}h ago` : `${Math.round(hrs / 24)}d ago`;
}
/* Card footer form: "5:37 AM" when the scan was today, else "Oct 27". */
function scrapedShort() {
  if (!liveScrapedAt) return '\u2014';
  const d = new Date(liveScrapedAt);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function scrapedTitle() {
  return liveScrapedAt
    ? new Date(liveScrapedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '\u2014';
}

/* Radius-first loading: this view's shards (or a deep-linked car's) are
 * still on the way — say so instead of rendering a partial answer. */
function renderLivePending() {
  updateLiveFilterCount();
  updateZipBanner();
  const msg = _inv && _inv.failed
    ? 'Couldn’t load the cars for this area. Check your connection and tap Refresh data.'
    : focusedCarKey ? 'Finding that car&hellip;' : 'Loading cars near you&hellip;';
  const skel = '<div class="skel-card"><div class="skeleton skel-line w60"></div><div class="skeleton skel-line w40"></div><div class="skeleton skel-line w80"></div><div class="skeleton skel-line w30"></div></div>';
  feedSummaryRender(null, null, '');
  feedNoteHome();
  document.getElementById('sale-strip').style.display = 'none';
  document.getElementById('live-grid').innerHTML =
    `<div class="skel-note" style="grid-column:1/-1;">${msg}</div>` + skel.repeat(3);
}

/* Crush-risk clock for one car (estimate, never a prediction): day count on
 * the lot vs this yard's departure history. Shared by the card and detail. */
/* A car listed far past the typical stay (over 2x the figure in use, or
 * 120+ days when there is no figure) gets a calm notice instead of an
 * overfull bar: the yard still lists it, but lists can fall behind. The car
 * is never hidden. */
const LONG_LISTED_DAYS = 120;
function isLongListed(daysOn, avg) {
  if (daysOn == null || !Number.isFinite(daysOn)) return false;
  return avg ? daysOn > 2 * avg : daysOn >= LONG_LISTED_DAYS;
}
function longListedHtml(daysOn, cls) {
  return `<p class="long-listed${cls ? ' ' + cls : ''}" role="note">Listed ${daysOn.toLocaleString()} days, longer than usual here. Yards\u2019 lists can fall behind; call before going for this one.</p>`;
}
/* The same in a few words, for the car tiles and the Parts tab's cars: the
 * whole notice is its tooltip and on the car screen. */
function longListedChipHtml(daysOn) {
  const n = daysOn.toLocaleString();
  return `<span class="badge badge-long" title="Listed ${n} days, longer than usual here. Yards\u2019 lists can fall behind; call before going for this one.">Listed ${n} days</span>`;
}
function carLotClock(v) {
  // Crush-risk signal from yard departure history: factual day count vs the
  // yard's historical average — an estimate, never a prediction.
  const daysOn = v.dateAdded ? Math.floor(daysSinceAdded(v.dateAdded)) : null;
  let lotClock = '', leavingSoon = false;
  const ls = lifespanFor(v);
  if (ls && daysOn != null) {
    const basisTxt = ls.basis === 'model-here' ? `for ${escapeHtml(v.make)} ${escapeHtml(v.model)}s at this yard (${ls.n} that already left)`
      : ls.basis === 'yard' ? 'at this yard'
      : ls.basis === 'chain' ? 'for this chain' : 'across covered yards';
    const avg = ls.avg;
    const title = `Compared to how long departed vehicles stayed on the lot (${ls.basis === 'model-here' ? 'median' : 'historical average'} ${basisTxt} — an estimate, not a schedule)`;
    const fastTag = ls.fast
      ? ` <span class="lot-fast" title="${escapeHtml(v.make)} ${escapeHtml(v.model)}s leave this yard in ~${avg} days against ~${ls.typical} for the yard as a whole: they get picked over and pulled fast. Get there early.">leaves fast here</span>`
      : '';
    if (daysOn > 2 * avg) {
      // Long-timers have already outlived the average — claiming "leaving
      // soon" would be false urgency, so just state the facts.
      lotClock = `<span title="${title}">${daysOn} days on the lot (past the ~${avg}-day typical)</span>${fastTag}`;
    } else {
      leavingSoon = daysOn >= 0.8 * avg;
      lotClock = `<span class="${leavingSoon ? 'lot-clock-soon' : ''}" title="${title}">Day ${daysOn + 1} of ~${avg} typical</span>${fastTag}`;
    }
  }
  const longListed = isLongListed(daysOn, ls ? ls.avg : null);
  if (longListed) { lotClock = ''; leavingSoon = false; }
  // The yard's own list has not changed for a while: no countdown against
  // the typical stay (the list itself may be behind); the car says so.
  const listStale = yardListStale(v.location);
  if (listStale) { lotClock = ''; leavingSoon = false; }
  return { daysOn, avg: ls && daysOn != null && !longListed && !listStale ? ls.avg : null, lotClock, leavingSoon, longListed, listStale };
}

/* Value + parts for one car: the card's value line, and the parts list the
 * detail screen shows. Free tier: part names and fitment markers are shown;
 * every price and saving stays Pro (owner decision 2026-11-06). */
function carValueParts(v, unlocked) {
  let cardStyle = '', profitLine = '', partsList = '', partsSummary = '', nParts = 0, worthHtml = '', alsoHtml = '', optHtml = '', allValueHtml = '';
  const fm = freshnessMultiplier(v.dateAdded);
  {
    let totalCost = 0, lowSum = 0, highSum = 0, unconfirmedHigh = 0, bestPart = null, bestHigh = -Infinity;
    let anyUnknownCost = false;
    const speedRk = s => s === 'Fast' ? 3 : s === 'Medium' ? 2 : s === 'Slow' ? 1 : 0;
    let demandRk = 0;
    const chainLabel = { pnp: 'PnP list', tap: 'TAP list', utpap: 'UTPAP list', pyp: 'PYP list', pap: 'PAP list', wap: 'WAP list', upullr: 'UPR list', budget: 'yard list', list: 'yard list' };
    const chainTitle = {
      pnp: 'Pick-n-Pull published price',
      tap: 'Tear-A-Part published price',
      utpap: 'Utah Pic-A-Part published price',
      pyp: 'This Pick Your Part yard\u2019s published price',
      pap: 'This Pull-A-Part yard\u2019s published price',
      wap: 'This Wrench-A-Part yard\u2019s published price',
      upullr: 'U-Pull-R Parts published price',
      budget: 'This Budget U-Pull-It yard\u2019s published price', list: 'From this yard\u2019s own published price list' };
    // Transmission honesty: the parts DB is model-generation-level, so a
    // manual-only part (shifter, clutch, pedal box) can list on a car that
    // left the factory as an automatic. If this car's own data confirms
    // "Automatic", drop manual-only parts entirely; if the transmission is
    // simply unknown, force them into the "if equipped" bucket.
    const exTrans = (extrasFor(v) || [])[3] ? String(extrasFor(v)[3]) : '';
    const confirmedAuto = /automatic/i.test(exTrans) && !/manual/i.test(exTrans);
    const manualOnly = (p) => /\bmanual\b|clutch/i.test(p.name || '');
    const shownParts = v.topParts.filter((p) => !(confirmedAuto && manualOnly(p)));
    // Value order (what you'd net over buying it used online) for both tiers:
    // the top picks lead. Free sees the names in that order; every price,
    // saving and sell-speed stays Pro (owner/hub decision, 2026-11-06).
    const ordered = partsByValue(shownParts, v.location);
    const optFlags = [], compactRows = [];
    const partRowList = ordered.map((p, pi) => {
      const lookup = lookupYardCost(p.name, v.location);
      const hasCost = lookup.cost != null;
      const yardCost = hasCost ? lookup.cost : 0;
      if (!hasCost) anyUnknownCost = true;
      const pHigh = Math.round(p.high - yardCost);
      // Trim/option-unconfirmed parts ("if equipped") are excluded from the
      // headline range entirely — they're tallied separately and shown as a
      // muted "+ up to $X more if equipped" note, never as promised dollars.
      const ifEquipped = p.trim_status === 'unconfirmed'
        || (manualOnly(p) && !isConfirmedManual(v));
      optFlags[pi] = ifEquipped;
      if (ifEquipped) {
        unconfirmedHigh += p.high - yardCost;
      } else {
        totalCost += yardCost;
        lowSum += p.low - yardCost;
        highSum += p.high - yardCost;
      }
      if (pHigh > bestHigh) { bestHigh = pHigh; bestPart = p.name; }
      demandRk = Math.max(demandRk, speedRk(p.sell_speed));
      const sellSpd = p.sell_speed || '';
      const sellCls = sellSpd === 'Fast' ? 'sell-fast' : sellSpd === 'Slow' ? 'sell-slow' : 'sell-medium';
      const costHtml = hasCost
        ? `<span class="part-cost" title="${chainTitle[lookup.source]}: ${lookup.yardName || ''}">Yard: ${formatPrice(yardCost)} <small class="part-cost-src">${chainLabel[lookup.source]}</small></span>`
        : `<span class="part-cost" title="This part isn\u2019t on the yard\u2019s published price list — ask at the counter"><small>check yard price list</small></span>`;
      // Buyer's math: the eBay-sold band is what this used part costs to BUY
      // online; the yard's list price is the gate price. The difference is
      // the reader's savings — only shown when the yard cost is real.
      const saveLow = Math.max(0, Math.round(p.low - yardCost));
      const saveHigh = Math.round(p.high - yardCost);
      const saveHtml = hasCost && saveHigh > 0
        ? `<span class="part-save" title="What you\u2019d save over buying this part used online — if the part on this car is good">Save ~${formatPrice(saveLow)}&ndash;${formatPrice(saveHigh)}</span>`
        : '';
      // Trim-honesty marker: shown to everyone (it's about whether the part
      // exists on the car, not its value).
      const trimMark = p.trim_status === 'vin'
        ? ' <span class="trim-badge trim-vin" title="This car\u2019s VIN decode confirms the trim, drivetrain, or transmission that carries this part">VIN-confirmed</span>'
        : ifEquipped
        ? ' <span class="trim-badge trim-unknown" title="This part is specific to a trim, drivetrain, or transmission that couldn\u2019t be confirmed from the VIN or the yard listing — check the car at the yard">if equipped &mdash; unconfirmed</span>'
        : '';
      // Generation provenance: which model years this part actually fits
      // (from the generation-specific DB entry) — shown to everyone.
      const fitsMark = p.fits
        ? ` <span class="fits-badge" title="Model years this part fits — prices are specific to this generation">fits ${fitsText(p.fits)}</span>`
        : '';
      const hitCls = '';  // part-hit highlight retired with the Live filter
      // "Spot it" tell for unconfirmed option parts — the VIN can't confirm
      // an option box was ticked, but nearly every option has a physical
      // tell you can check from outside the car.
      const verifyNote = ifEquipped && p.verify
        ? `<div class="verify-note">Spot it: ${escapeHtml(p.verify)}</div>` : '';
      // Interchange provenance: the same unit (or a bolt-up swap) appears
      // on sibling models — widens the donor pool for buyers searching the
      // sibling's name. The caveat ships verbatim; never trimmed to fit.
      const sharedNote = p.sharedWith
        ? `<div class="shared-note"><span class="shared-badge" title="Platform interchange: hand-verified shared unit across sibling models. Read the caveat and verify part numbers before buying.">swaps with</span>${escapeHtml(p.sharedWith)}</div>` : '';
      // Compact Pro row for the "Worth pulling" top picks: the value at a
      // glance, everything else on one quiet line (same facts as the full row).
      if (unlocked) {
        const srcLbl = p.src === 'ebay-sold' ? 'sold on eBay, last 90 days' : p.src === 'ebay' ? 'on eBay now' : 'typical used online';
        const meta = [
          hasCost ? `<span class="part-cost">Yard ${formatPrice(yardCost)}</span>` : '<span class="part-cost">Yard price: check the list</span>',
          hasCost && saveHigh > 0 ? `<span class="part-save">Save ~${formatPrice(saveLow)}&ndash;${formatPrice(saveHigh)}</span>` : '',
          sellSpd ? `<span class="sell-word">${sellSpd === 'Fast' ? 'Picked over fast' : sellSpd === 'Slow' ? 'Usually still there' : 'Steady turnover'}</span>` : '',
        ].filter(Boolean).join(' &middot; ');
        compactRows[pi] = `
          <li class="part-item worth-item">
            <div class="worth-main"><span class="part-name">${escapeHtml(p.name)}</span>${trimMark}${fitsMark}</div>
            ${p.low != null ? `<div class="worth-val"><b class="part-price">~${formatPrice(p.low)}&ndash;${formatPrice(p.high)}</b><small>${srcLbl}</small><a class="ebay-sold-link" href="${ebaySoldSearchUrl(v, p)}" target="_blank" rel="noopener">sold prices \u2197</a></div>` : ''}
            <div class="worth-meta">${meta}</div>
            ${verifyNote}${sharedNote}
          </li>`;
      }
      if (!unlocked) {
        return `
        <li class="part-item part-free">
          <span class="part-name">${escapeHtml(p.name)}</span>
          ${trimMark}${fitsMark}
          ${verifyNote}${sharedNote}
        </li>`;
      }
      return `
        <li class="part-item${hitCls}">
          <span class="part-name">${escapeHtml(p.name)}</span>
          ${trimMark}${fitsMark}
          ${onlinePriceHtml(p, 'part-price', v)}
          ${costHtml}
          ${saveHtml}
          ${verifyNote}${sharedNote}
          ${sellSpd ? `<div class="part-sell">
            <span class="sell-badge ${sellCls}" title="How quickly parts like these typically get claimed at the yard">${sellSpd === 'Fast' ? 'Picked over fast' : sellSpd === 'Slow' ? 'Usually still there' : 'Steady turnover'}</span>
          </div>` : ''}
        </li>`;
    });
    const optRows = partRowList.filter((r, i) => optFlags[i]).join('');
    optHtml = optRows ? `<h4 class="opt-head">If equipped <span>unconfirmed for this car &mdash; not counted in its ranking</span></h4><ul class="parts-list parts-opt">${optRows}</ul>` : '';

    // Demand is the primary signal; dollars are a supporting range, never a promise.
    // Only real price-list pull costs are subtracted — when any part isn't on
    // the yard's list, the range is labeled value-only instead of guessing.
    const rangeLow = Math.max(0, Math.round(lowSum * fm));
    const rangeHigh = Math.round(highSum * fm);
    const extraHigh = Math.round(unconfirmedHigh * fm);
    // Demand reads as "how soon should I go", not "how fast it sells":
    // only the two informative states get a label; steady is the default
    // and says nothing.
    const demand = demandRk === 3
      ? { cls: 'demand-fast', label: 'Gets picked over fast' }
      : demandRk === 1
      ? { cls: 'demand-slow', label: 'Usually still there' }
      : { cls: 'demand-steady', label: '' };
    cardStyle = `--tier-color:var(--${demandRk === 3 ? 'demand-fast' : demandRk === 1 ? 'demand-slow' : 'demand-steady'});`;
    const rangeText = anyUnknownCost
      ? `These parts sell for ~${formatPrice(rangeLow)}&ndash;${formatPrice(rangeHigh)} used online, all together. This yard\u2019s pull prices: see its price list.`
      : `Pull them all here for ~${formatPrice(Math.round(totalCost))} and save ~${formatPrice(rangeLow)}&ndash;${formatPrice(rangeHigh)} vs buying used online (if the parts are good).`;
    // Upside stays visible without misleading: unconfirmed ("if equipped")
    // parts never inflate the headline range — they get a muted second line.
    const extraNote = extraHigh > 0 ? `
      <div class="range-extra" title="Parts specific to a trim or factory option that couldn\u2019t be confirmed for this car &mdash; they add nothing to its ranking or headline figure">+ up to ${formatPrice(extraHigh)}${rangeHigh > 0 ? ' more' : ''} in parts this car may have (unconfirmed &mdash; check at the yard)</div>` : '';
    profitLine = (rangeHigh > 0 || extraHigh > 0)
      ? (unlocked ? `
      <div class="profit-line">
        ${demand.label ? `<span class="demand-badge ${demand.cls}" title="How quickly parts like these typically get claimed at the yard">${demand.label}</span>` : ''}
        ${rangeHigh > 0 ? `<span class="range-text">${rangeText}</span>` : ''}
      </div>${extraNote}` : (demand.label ? `
      <div class="profit-line">
        <span class="demand-badge ${demand.cls}" title="How quickly parts like these typically get claimed at the yard">${demand.label}</span>
      </div>` : ''))
      : '';
    // Free: the turnover label only. A Pro box sat here too ("See what you'd
    // save on this car"), a few lines above the one under the parts list
    // ("See what each part is worth"): the same prices, asked for twice
    // (2026-11-16). The one under the parts stays.
    nParts = shownParts.length;
    const mainIdx = ordered.map((p, i) => i).filter(i => !optFlags[i]);
    const leadIdx = (mainIdx.length ? mainIdx : ordered.map((p, i) => i)).slice(0, 3);
    partsSummary = `${unlocked ? 'Up to ' : ''}${nParts} part${nParts > 1 ? 's' : ''} to check: ${leadIdx.map(i => escapeHtml(ordered[i].name)).join(', ')}${nParts > leadIdx.length ? ' and more' : ''}`;
    // Car screen: "Worth pulling" = the top picks by value, up front; the
    // rest one tap away; option parts in their own group, $0 to ranking.
    const topIdx = mainIdx.slice(0, WORTH_TOP_N), restIdx = mainIdx.slice(WORTH_TOP_N);
    const rowsOf = (idx, compact) => idx.map(i => (compact && compactRows[i]) || partRowList[i]).join('');
    let topLo = 0, topHi = 0;
    for (const i of topIdx) { topLo += ordered[i].low || 0; topHi += ordered[i].high || 0; }
    worthHtml = !topIdx.length ? '' : `
          <ol class="parts-list worth-list">${rowsOf(topIdx, true)}</ol>
          ${unlocked
            ? (topHi > 0 ? `<p class="worth-total">${topIdx.length > 1 ? `Top ${topIdx.length} together` : 'This part'}: <b>~${formatPrice(Math.round(topLo))}&ndash;${formatPrice(Math.round(topHi))}</b> used online</p>` : '')
            : proBoxHtml('See what each part is worth', 'part-value', encodeURIComponent(vehicleKey(v)), 'parts-lock')}`;
    // The whole-car figure (every confirmed part, after pull prices) sits
    // below the full list, labelled, so it never reads as the top-5 total.
    allValueHtml = unlocked && profitLine ? `<section class="cd-allvalue"><p class="eyebrow">All ${mainIdx.length} confirmed part${mainIdx.length === 1 ? '' : 's'} on this car</p>${profitLine}</section>` : '';
    alsoHtml = !restIdx.length ? '' : `
          <details class="also-parts">
            <summary>Also on this car <span>${restIdx.length} more part${restIdx.length > 1 ? 's' : ''}</span><span class="chev-r" aria-hidden="true"></span></summary>
            <ul class="parts-list">${rowsOf(restIdx, true)}</ul>
          </details>`;
    partsList = `
          <div class="ghost-note">These are parts this <strong>model</strong> typically shipped with &mdash; parts tied to a trim, option, or transmission that can\u2019t be confirmed from the VIN are marked &ldquo;if equipped.&rdquo; Yards track cars, not remaining parts, so some may already be pulled; newer arrivals are more likely intact.</div>
          <a class="feedback-link" href="mailto:yardscout.io@gmail.com?subject=YardScout%20feedback">Spot a wrong price or bug? Tell us</a>`;
  }
  return { cardStyle, profitLine, partsList, partsSummary, nParts, worthHtml, alsoHtml, optHtml, allValueHtml };
}

/** A part's "fits" span for display: "2009–2013", and "2013" (not
 * "2013–2013") when it is one model year. The data keeps the range form. */
function fitsText(fits) {
  const m = /^(\d{4})\s*[–-]\s*(\d{4})$/.exec(String(fits || ''));
  return m && m[1] === m[2] ? m[1] : String(fits || '');
}

/* ===== ALERTS FIRST (round 5, owner 2026-11-06: "alerts are the most
 * valuable part of pro") =====
 * Honest teasers only: every line below is built from data the app holds
 * (set-out date, when the watch was made, the recap schedule) and is hidden
 * when it can't be. Wording matches the backend digest ("Free gets a Monday
 * recap; Pro pushes each one the day it lands"). Gates are unchanged. */
const RECAP_WEEKDAY = 1;   // free weekly recap: Mondays (wrangler cron "0 15 * * 1")
/* Does this free user actually get the Monday recap? Native push on, or the
 * web email digest on. Without one, no line ever promises a recap. */
function hasRecapChannel() {
  try {
    if (IS_NATIVE && typeof storedPushToken === 'function' && storedPushToken()) return true;
    return localStorage.getItem('ys_email_alerts_on') === '1';
  } catch (e) { return false; }
}
/* The one Pro upsell for free users: a bordered, fully tappable box with a
 * PRO badge, one line and a chevron, opening the Pro sheet. Pro users get
 * nothing. trigger/arg are the openUpgradeSheet analytics trigger + arg. */
function proBoxHtml(line, trigger, arg, cls) {
  if (isPro()) return '';
  const a = arg ? `,'${String(arg).replace(/[^A-Za-z0-9%._~-]/g, '')}'` : '';
  return `<button type="button" class="pro-box${cls ? ' ' + cls : ''}" onclick="event.stopPropagation();openUpgradeSheet('${trigger}'${a})"><span class="pro-badge">Pro</span><span class="pro-box-line">${line}</span><span class="pro-box-chev" aria-hidden="true">&rsaquo;</span></button>`;
}
/* The free half of the delivery note, true for THIS user (the Pro half is
 * the Pro box beside it). */
function freeDeliveryNote() {
  return hasRecapChannel() ? 'Free: in Alerts and your Monday recap.' : 'Free: new ones show in Alerts.';
}
// True on the web and in the apps, whose free tier has one instant watch.
const PRO_PUSH_LINE = 'An alert within hours on every watch';
const fmtDay = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
/* "You'd have known sooner", free users, one watch hit: only for a car that
 * landed on or after the day the watch was made (cars already on the lot
 * are never in a recap), with a known set-out date. A car set out on a
 * Monday may or may not make that morning's recap, so it gets no recap date. */
function recapLineHtml(v, entries) {
  if (isPro()) return '';
  const landed = parseYardDate(v.dateAdded);
  if (!landed) return '';
  const since = Math.min(...entries.map(e => Date.parse(String(e.addedAt || '').split('~')[0])).filter(Number.isFinite));
  if (!Number.isFinite(since)) return '';
  const sinceDay = new Date(since); sinceDay.setHours(0, 0, 0, 0);
  if (landed < sinceDay) return '';
  // Apps, free: a car inside the instant watch's 50 mi is pushed, not held
  // for the recap, so neither the recap date nor "Pro would have" is true.
  const wl = loadWatchlist(), ii = instantWatchIndex(wl);
  if (ii >= 0 && inInstantScope(wl[ii], v)) {
    return `<div class="recap-line"><p>${ICON.bell}<span>Landed ${escapeHtml(fmtDay(landed))} &middot; inside your instant alert.</span></p></div>`;
  }
  let recap = '';
  if (hasRecapChannel() && landed.getDay() !== RECAP_WEEKDAY) {
    const r = new Date(landed);
    r.setDate(r.getDate() + (((RECAP_WEEKDAY - r.getDay()) + 7) % 7 || 7));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    recap = r < today ? `it was in your free recap ${escapeHtml(fmtDay(r))}` : `your free recap comes ${escapeHtml(fmtDay(r))}`;
  }
  return `<div class="recap-line"><p>${ICON.bell}<span>Landed ${escapeHtml(fmtDay(landed))}${recap ? ` &middot; ${recap}` : ''}.</span></p>
    ${proBoxHtml('Would have pushed it the day it landed', 'watch-near-miss')}</div>`;
}
/* "Alert me when the next one lands": the same quick-watch path as a card
 * bell (free limit, radius and Pro gates unchanged). Pro watches push
 * instantly; free ones go to the recap / Alerts tab. */
function nextOneWatch(make, model, source) {
  const r = addQuickWatch(make, model, null, null, source);
  const label = `${make} ${model}`.trim();
  if (r === 'added') { renderAlerts(); checkAndNotify(); setCardBells(make, model, true); showWatchToast(label); }
  else if (r === 'exists') showWatchToast(label, { manage: true });
  else if (r === 'limit') openUpgradeSheet('watch-limit');
  else if (r === 'no-zip') askZipForWatch(label, () => nextOneWatch(make, model, source));
  return r;
}
function nextOneHtml(make, model, cls) {
  if (!make || !model) return '';
  const on = hasWatchFor(make, model);
  return `<div class="next-one ${cls || ''}">
    ${on
      ? `<p class="next-one-on">${ICON.check} Watching ${escapeHtml(`${make} ${model}`)}${isPro() ? ' &mdash; you’ll get an alert within hours when the next one lands.' : ' &mdash; the next one shows up in Alerts.'}</p>`
      : `<button type="button" class="btn btn-line next-one-btn" data-make="${escapeHtml(make)}" data-model="${escapeHtml(model)}">${ICON.bell} Alert me when the next one lands</button>
         ${proBoxHtml(PRO_PUSH_LINE, 'watch-toast')}`}
  </div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.next-one-btn');
  if (!b) return;
  e.preventDefault();
  nextOneWatch(b.dataset.make, b.dataset.model, 'next-one');
  if (carDetailKey) renderCarDetail();
});

/* ===== PULL SHEET UI HELPERS (2026-11 redesign) ===== */
const WORTH_TOP_N = 5;   // car screen: top picks shown up front
/* Parts in value order: what the part nets over buying it used online (its
 * high band minus this yard's published pull price, when there is one) —
 * the same per-part figure the Pro ranking uses. */
function partsByValue(parts, location) {
  const net = (p) => { const lk = lookupYardCost(p.name, location); return (p.high || 0) - (lk.cost != null ? lk.cost : 0); };
  return [...(parts || [])].sort((x, y) => net(y) - net(x));
}
/* Row plate: the numbered sign at the end of the yard row — the one datum
 * you need standing in the lot, so it leads every card. */
/* ONE FREE CAR A WEEK (2026-12-22). A free visitor opens one car's full Pro
 * look, the car they choose, by tapping "See this car's prices free" on its
 * screen; it stays open for them for 7 days, then they can choose another.
 * It replaces the automatic sample (the best car of every view): that one
 * changed with each filter, so filtering went through many cars' prices,
 * and someone who tapped a price on any other car could not use it. The best
 * car in the first tiles still carries a badge while the choice is unused.
 * Kept in this browser only (jh_free_car: the car, its name, when). */
const FREE_CAR_DAYS = 7;
function freeCarFrom(raw, now) {
  let r = null;
  try { r = JSON.parse(raw || 'null'); } catch (e) { return null; }
  if (!r || !r.key || !Number.isFinite(r.at)) return null;
  return Math.abs(now - r.at) < FREE_CAR_DAYS * 86400000 ? r : null;
}
let _freeCarMem = null;   // storage blocked: the choice still holds for this visit
function freeCar() {
  if (isPro()) return null;
  let raw = null;
  try { raw = localStorage.getItem('jh_free_car'); } catch (e) { /* private mode */ }
  return freeCarFrom(raw || _freeCarMem, Date.now());
}
let lastSampleKey = null;   // the car whose prices are open for free now, or null
function refreshFreeCar() {
  const f = freeCar();
  lastSampleKey = f ? f.key : null;
  return f;
}
/* Under the locked parts list: the free choice, or which car has it. */
function freeCarOfferHtml(v) {
  if (isPro() || !(v.topParts || []).some(p => p.high > 0)) return '';
  const f = freeCar();
  if (f) {
    const next = new Date(f.at + FREE_CAR_DAYS * 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `<p class="cd-hint free-car-note">Your free car this week is the ${escapeHtml(f.name || 'one you picked')}. You can pick another on ${next}.</p>`;
  }
  return `<button type="button" class="btn btn-line free-car-btn" data-vkey="${escapeHtml(vehicleKey(v))}">See this car’s prices free</button>
    <p class="cd-hint free-car-note">One car a week, your pick. No sign-up.</p>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.free-car-btn');
  if (!b || isPro() || freeCar()) return;
  const v = liveInventory.find(x => vehicleKey(x) === b.dataset.vkey);
  if (!v) return;
  _freeCarMem = JSON.stringify({ key: vehicleKey(v), name: `${v.year} ${v.make} ${v.model}`, at: Date.now() });
  try { localStorage.setItem('jh_free_car', _freeCarMem); } catch (err) { /* private mode: this visit only */ }
  track('free-car');
  buzz('win');
  renderLive();   // the tiles' badges
  if (carDetailKey) {
    renderCarDetail();
    const pitch = document.querySelector('#car-detail .sample-pitch');
    if (pitch) pitch.focus({ preventScroll: true });
  }
});
function rowPlateHtml(row) {
  return row
    ? `<div class="row-plate-lg" title="The yard's row number for this car"><small>Row</small><b>${escapeHtml(String(row))}</b></div>`
    : '<div class="row-plate-lg row-plate-none" title="The yard hasn’t published a row for this car yet — ask at the counter"><small>Row</small><b>&mdash;</b></div>';
}
/* Stay meter: day on the lot against the yard's typical stay (estimate). */
function stayMeterHtml(daysOn, avg) {
  if (daysOn == null || !avg) return '';
  const f = Math.max(0.04, Math.min(1, (daysOn + 1) / avg));
  const cls = f >= 0.8 ? 'late' : f >= 0.34 ? 'mid' : '';
  return `<span class="stay-meter ${cls}" aria-hidden="true"><i style="width:${Math.round(f * 100)}%"></i></span>`;
}
/* The one primary action on a car: add it to (or take it off) the pull
 * sheet. Same storage as the old heart (jh_saved) — nothing is migrated. */
function pullBtnHtml(key, big) {
  const on = !!savedCars[key];
  return `<button type="button" class="btn ${on ? 'btn-on' : 'btn-accent'} heart-btn pull-btn${big ? ' btn-lg' : ''}${on ? ' saved' : ''}" data-vkey="${escapeHtml(key)}" aria-pressed="${on}">${on ? ICON.check + ' On pull sheet' : ICON.plus + ' Add to pull sheet'}</button>`;
}
/* Details + Share, the end of a card's action row (owner request
 * 2026-11-13: a share button on every card, not only on the car screen).
 * The two stay together: beside "Add to pull sheet" when there is room, on
 * their own line when there is not. */
function cardEndActionsHtml(key) {
  const k = escapeHtml(key);
  return `<span class="cc-actions-end"><button type="button" class="btn btn-quiet car-open" data-vkey="${k}">Details</button><button type="button" class="btn btn-quiet card-share" data-vkey="${k}" title="Share this car" aria-label="Share this car">${ICON.share}</button></span>`;
}
function refreshPullBtns(key) {
  document.querySelectorAll(`.pull-btn[data-vkey="${CSS.escape(key)}"]`).forEach(b => {
    const big = b.classList.contains('btn-lg');
    b.outerHTML = pullBtnHtml(key, big);
  });
  document.querySelectorAll(`.tile-save[data-vkey="${CSS.escape(key)}"]`).forEach(b => { b.outerHTML = tileSaveHtml(key); });
}

/* ===== CARS FEED (2026-11-16, ops/design.md "Cars tab becomes a feed") =====
 * Owner: "intuitive, shareable, easy to scroll, Facebook Marketplace level
 * addicting". The Cars list is a grid of small tiles (two columns on a
 * phone, about five at 1280 px): the picture, year make model, the yard and
 * distance, the set-out date and row, and the badges a card carried (New /
 * Leaving soon, notable trim, Manual). Everything else the big card showed
 * moved one tap down to the car screen (openCarDetail). Every tile keeps
 * class="car-card" and data-vkey, so the hooks that find cars still work.
 * No text is cut off: it wraps (ui_no_truncation). */
const ICON_BOOKMARK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z"/></svg>';
const ICON_BOOKMARK_ON = '<svg class="ico" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z"/></svg>';
/* The tile's bookmark: the same action as "Add to pull sheet" (toggleSaved,
 * jh_saved; the .heart-btn hook routes it). */
function tileSaveHtml(key) {
  const on = !!savedCars[key];
  return `<button type="button" class="tile-btn tile-save heart-btn${on ? ' saved' : ''}" data-vkey="${escapeHtml(key)}" aria-pressed="${on}" aria-label="${on ? 'On your pull sheet' : 'Add to pull sheet'}" title="${on ? 'On your pull sheet — tap to take it off' : 'Add to pull sheet'}">${on ? ICON_BOOKMARK_ON : ICON_BOOKMARK}</button>`;
}
/* The summary line over the Cars list: "17,906 cars near you · 1,837 new
 * this week · updated 2h ago". n = null while the list loads (only the
 * scan time shows). With no location the list is empty for a free visitor:
 * the line then carries the national numbers the header shows, and leaves
 * out any it does not have yet, so it never reads "0 cars". */
function feedSummaryRender(n, nNew, nearLabel) {
  const el = document.getElementById('live-stats-bar');
  if (!el) return;
  const parts = [];
  if (n != null && !(n === 0 && !activeZipCoords && !isPro())) {
    const near = /near/i.test(nearLabel || '') ? (n === 1 ? 'car near you' : 'cars near you') : (n === 1 ? 'car' : 'cars');
    parts.push(`<span class="fs-n" title="Cars on the lots in view, as of the last scan"><b>${n.toLocaleString()}</b> ${near}</span>`);
    parts.push(`<span class="fs-new" title="Cars set out in the last 7 days at the yards in view"><b>${(nNew || 0).toLocaleString()}</b> new this week</span>`);
  } else if (n != null) {
    const cars = (!liveComplete && _inv) ? _inv.m.vehicles : liveInventory.length;
    const fresh = liveComplete ? headTickerHeavy().fresh : 0;
    if (cars) parts.push(`<span class="fs-n" title="Every car on the self-service lots YardScout tracks"><b>${cars.toLocaleString()}</b> cars on the lots</span>`);
    if (fresh) parts.push(`<span class="fs-new" title="Cars set out in the last 7 days, all yards"><b>${fresh.toLocaleString()}</b> new this week</span>`);
  }
  if (liveScrapedAt || n != null) parts.push(`<span class="fs-upd" title="Last scan: ${escapeHtml(scrapedTitle())} — automatic, about every 4 hours">updated ${escapeHtml(scrapeAgoLabel())}</span>`);
  el.innerHTML = parts.length ? `<p class="feed-sum">${parts.join('<span class="fs-dot" aria-hidden="true"> &middot; </span>')}</p>` : '';
}
/* Chips above the grid: All, New (set out today or yesterday), This week
 * (liveWeekOnly, the in-app twin of /landed), then the makes with the most
 * cars in range; with a make chosen, that make's models. They set the very
 * state Filters and the search box set (the Make select and selectedModels,
 * through carSearchSetFilter), and they are redrawn from that state on every
 * render, so all three always agree. A make or model chip counts as
 * narrow/chip (trackNarrow); All, New and This week count nothing, like the
 * old week chips. Counts on chips are Pro, as in the Make and Model lists. */
let liveNewOnly = false;           // "New": set out in the last 2 days
let liveSinceOnly = false;         // only the cars set out since the last visit (item 7)
const FEED_TOP_MAKES = 10;
function setOutRecent(v, days) {
  const d = parseYardDate(v.dateAdded);
  if (!d || arrivalHeld(v)) return false;
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (days - 1));
  return d >= start;
}
function feedChipsRender(show) {
  const box = document.getElementById('feed-chips');
  if (!box) return;
  if (!show) { box.hidden = true; box.innerHTML = ''; return; }
  const make = document.getElementById('live-filter-make').value;
  const pro = isPro();
  const counts = new Map();
  for (const v of _scopedVehicles) {
    if (make ? v.make !== make : (!v.make || JUNK_MAKES.has(v.make.toLowerCase()))) continue;
    const k = make ? (v.model && !isNoPickModel(v.make, v.model) ? canonicalModel(v.make, v.model) : '') : v.make;
    if (k) counts.set(k, (counts.get(k) || 0) + 1);
  }
  const n = (k) => (pro && counts.has(k) ? ` <span class="chip-n">${counts.get(k).toLocaleString()}</span>` : '');
  const chip = (attrs, label, on, cls) => `<button type="button" class="fchip${cls ? ' ' + cls : ''}${on ? ' on' : ''}" aria-pressed="${on}" ${attrs}>${label}</button>`;
  const all = !make && !liveNewOnly && !liveWeekOnly && !liveSinceOnly;
  let html = chip('data-chip="all"', 'All', all) + chip('data-chip="new"', 'New', liveNewOnly) + chip('data-chip="week"', 'This week', liveWeekOnly);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (make) {
    html += chip(`data-chip="make" data-make="${escapeHtml(make)}" aria-label="${escapeHtml(make)}: show all makes again"`, `${escapeHtml(make)} <span class="fchip-x" aria-hidden="true">&times;</span>`, true, 'fchip-make');
    html += ranked.map(([m]) => chip(`data-chip="model" data-make="${escapeHtml(make)}" data-model="${escapeHtml(m)}"`, escapeHtml(m) + n(m), selectedModels.has(m))).join('');
  } else {
    html += ranked.slice(0, FEED_TOP_MAKES).map(([m]) => chip(`data-chip="make" data-make="${escapeHtml(m)}"`, escapeHtml(m) + n(m), false)).join('');
  }
  box.innerHTML = html;
  box.hidden = false;
}
/* Back to every make, the way the search box's clear does it (a tagged
 * change: not a Filters choice). */
function feedClearMake(route) {
  const sel = document.getElementById('live-filter-make');
  if (!sel.value && !selectedModels.size) return false;
  sel.value = '';
  sel.dispatchEvent(new CustomEvent('change', { detail: { route } }));
  return true;
}
document.getElementById('feed-chips').addEventListener('click', (e) => {
  const c = e.target.closest('.fchip[data-chip]');
  if (!c) return;
  const kind = c.dataset.chip;
  if (kind === 'all' || kind === 'make') carSearchDropYears();   // the years of a search go with its car
  if (kind === 'all') {
    liveNewOnly = false; liveWeekOnly = false; liveSinceOnly = false;
    if (!feedClearMake('chip')) renderLive();
  } else if (kind === 'new' || kind === 'week') {
    const on = c.getAttribute('aria-pressed') !== 'true';
    liveNewOnly = kind === 'new' && on;
    liveWeekOnly = kind === 'week' && on;
    if (on) liveSinceOnly = false;
    renderLive();
  } else if (kind === 'make') {
    if (c.getAttribute('aria-pressed') === 'true') { feedClearMake('chip'); return; }
    if (!carSearchSetFilter(c.dataset.make, '')) return;
    narrowRouteTaken();
    trackNarrow('chip');
    renderLive();
  } else if (kind === 'model') {
    const only = selectedModels.size === 1 && selectedModels.has(c.dataset.model);
    if (!carSearchSetFilter(c.dataset.make, only ? '' : c.dataset.model)) return;
    narrowRouteTaken();
    if (!only) trackNarrow('chip');
    renderLive();
  }
  // After the redraw: a chosen make leads the row, so its models are in view;
  // a chosen model stays in view.
  const box = document.getElementById('feed-chips');
  const lead = kind === 'model' ? box.querySelector(`.fchip[data-chip="model"][data-model="${CSS.escape(c.dataset.model)}"]`) : box.querySelector('.fchip-make');
  if (lead) {
    const dx = lead.getBoundingClientRect().left - box.getBoundingClientRect().left - 16;
    if (kind !== 'model' || dx < 0 || lead.getBoundingClientRect().right > box.getBoundingClientRect().right) box.scrollLeft += dx;
  } else box.scrollLeft = 0;
});
/* Car screen, under everything: up to six more of the same make and model
 * inside the search distance, newest set-out first (the same scope the
 * Make and Model lists use). None: no heading at all. */
const MORE_LIKE_N = 6;
function moreLikeThisCars(v) {
  if (!v || !v.make || !v.model || !activeZipCoords) return [];
  refreshScopedInventory();
  const key = vehicleKey(v), model = canonicalModel(v.make, v.model);
  return _scopedVehicles
    .filter(x => x.make === v.make && canonicalModel(x.make, x.model) === model && vehicleKey(x) !== key && !yardDormant(x.location))
    .map(x => [yardDateMs(x.dateAdded), vehicleDistanceMi(x), x])
    .sort((a, b) => (b[0] - a[0]) || ((a[1] == null ? 1e9 : a[1]) - (b[1] == null ? 1e9 : b[1])))
    .slice(0, MORE_LIKE_N).map(e => e[2]);
}
function moreLikeThisHtml(v) {
  const cars = moreLikeThisCars(v);
  if (!cars.length) return '';
  return `<section class="cd-more" aria-labelledby="cd-more-h">
      <h3 class="sec" id="cd-more-h">More ${escapeHtml(`${v.make} ${canonicalModel(v.make, v.model)}`)} near you</h3>
      <div class="car-grid more-grid">${cars.map(x => carTileHtml(x, lastSampleKey)).join('')}</div>
    </section>`;
}
/* "Set out Nov 15", the short date tiles and cards use ('' when unknown). */
function setOutShort(v) {
  const d = parseYardDate(v.dateAdded);
  return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
}
/* A car the yard dates after the viewer's today is not on the lot yet. LKQ
 * lists the next day's cars the evening before (its "Available" date), and
 * Lucky's does too at times: on 16 of 30 scans to 2026-12-14, by the yard's
 * own day, 20 to 494 such cars. It reads "Coming Dec 15", carries no New
 * badge, and Newest arrivals keeps it after the cars already out at its
 * yard (it used to say "New · Set out Dec 15" and lead the whole list).
 * `now` is for tests. Pure. */
function setOutAhead(dateStr, now) {
  const d = parseYardDate(dateStr);
  if (!d) return false;
  const n = now || new Date();
  return d.getTime() > new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
}
/* A set-out day in words: "Dec 14", and "Nov 6, 2018" when it is about a year
 * away or more (without the year it read as last month's). Pure. */
function setOutDay(d, now) {
  const far = Math.abs((now || new Date()) - d) > 330 * 86400000;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(far ? { year: 'numeric' } : {}) });
}
/* "Set out Dec 14", or "Coming Dec 15" for a car dated after today; '' when
 * the day is unknown. */
function setOutWords(dateStr, now) {
  const d = parseYardDate(dateStr);
  if (!d) return '';
  return (setOutAhead(dateStr, now) ? 'Coming ' : 'Set out ') + setOutDay(d, now);
}
/* One tile. sampleKey: the best car of this view, badged while the free car of
 * the week is not chosen yet; once chosen, that car's tile carries the badge. */
function carTileHtml(v, sampleKey) {
  const key = vehicleKey(v), k = escapeHtml(key);
  const dateStr = setOutShort(v);
  const { leavingSoon, longListed, daysOn, listStale } = carLotClock(v);
  // Listed far past the typical stay (the yard's list may have fallen
  // behind): the tile says so in a few words; the car screen carries the
  // whole notice ("... call before going for this one"). A yard whose own
  // list has not changed for a while says that first, the same quiet way.
  const statusBadge = listStale
    ? yardListChipHtml(v.location)
    : isNewArrival(v) && !setOutAhead(v.dateAdded)
    ? '<span class="badge badge-new">New</span>'
    : leavingSoon
    ? '<span class="badge badge-soon" title="This car has been on the lot longer than ~80% of the historical average — yards rotate stock, so it may not be there much longer. An estimate, not a schedule.">Leaving soon</span>'
    : longListed
    ? longListedChipHtml(daysOn)
    : '';
  const manualBadge = isConfirmedManual(v) ? `<span class="badge badge-manual" title="${escapeHtml(manualSourceInfo(v).tip)}">Manual</span>` : '';
  const sampleBadge = isPro() ? '' : lastSampleKey
    ? (key === lastSampleKey ? '<span class="badge badge-sample" title="Its prices are open for you this week: tap it">Your free car</span>' : '')
    : sampleKey && key === sampleKey ? '<span class="badge badge-sample" title="Open one car’s prices free each week: this one, or any other you pick">Free Pro look</span>' : '';
  const badges = [statusBadge, notableTrimBadgeHtml(v), manualBadge, sampleBadge].filter(Boolean).join(' ');
  const d = vehicleDistanceMi(v);
  // Where in the yard goes with the yard: "Pick-n-Pull - Fremont · 12 mi · Row 31".
  const when = dateStr ? setOutWords(v.dateAdded) : 'Set-out date unknown';
  const row = v.row ? `Row ${escapeHtml(String(v.row))}` : 'No row yet';
  // The photo opens the car screen from a tile (the capture handler below);
  // keyboard focus goes to the tile's own button, not to the picture.
  const photo = tilePhotoHtml(v, key);
  // No list photo: the slot is a slim paint band and the facts go in words
  // under the yard (always present, empty and hidden otherwise;
  // hydratePhotos fills it when the extras arrive late).
  const spec = tileShowsBand(v) ? tileSpecText(extrasFor(v)) : '';
  return `
      <article class="car-card car-tile ${v.hasMatch ? 'match-card' : 'dim-card'}" data-eid="${escapeHtml(String(v.id))}" data-vkey="${k}">
        <div class="tile-media">
          ${photo}
          <button type="button" class="tile-btn tile-share card-share" data-vkey="${k}" title="Share this car" aria-label="Share this car">${ICON.share}</button>
          ${tileSaveHtml(key)}
        </div>
        <button type="button" class="car-open tile-open" data-vkey="${k}">
          <span class="tile-name car-name">${escapeHtml(`${v.year} ${v.make} ${v.model}`)}</span>
          <span class="tile-where">${escapeHtml(v.location)}${d != null ? ` &middot; <span class="dist">${Math.round(d)} mi</span>` : ''} &middot; <span class="tile-row">${row}</span>${saleBadgeHtml(v.location)}</span>
          <span class="tile-spec">${escapeHtml(spec)}</span>
          <span class="tile-when">${badges ? `<span class="tile-badges">${badges}</span> ` : ''}<span class="tile-date">${when}</span></span>
        </button>
      </article>`;
}

function renderLive() {
  updateFilterAvailability();
  if (!liveLoaded) return;
  feedNoteHome();   // the first-run note may sit inside the grid (item 9)
  // A place on its way (the /geo guess, a #yard= link's yard): wait for it
  // rather than flash the "enter your zip" state first.
  if (_pendingYardLink && !_inv && !_invNext) placeYardResolve(null);
  if (placePending() && !focusedCarKey) { renderLivePending(); return; }
  if (_inv && !liveComplete) {
    invKick();
    if (invViewPending()) { renderLivePending(); return; }
  }
  populateYardFilter();
  refreshScopedInventory();   // make/model dropdowns follow the radius too
  updateScopeHint();
  // A #cars= link applies once there is a location and its inventory is in.
  if (carsIntent && activeZipCoords && !focusedCarKey) applyCarsIntent();
  carSearchSync();
  const vehicles = getFilteredLive();
  renderTrimControl();

  // KPIs describe what the user is LOOKING AT (their zip/filters), not the
  // whole national database — that's what a parts hunter actually cares about.
  // "near you" only for the visitor's own place: under a guess or a link's
  // place the line above the list says where, and the count stays plain.
  const nearLabel = activeZipCoords && effectiveRadiusMi() && !_tempPlace ? 'Cars Near You' : 'Cars';
  // "New this week" replaced "Worth a look" (owner request 2026-10-26): with
  // value coverage this broad, worth-a-look counted nearly every car in view
  // — a stat that never changes anyone's plan. Fresh arrivals do.
  const newThisWeek = vehicles.filter(isNewArrival).length;

  updateLiveFilterCount();
  updateZipBanner();
  renderSaleStrip();

  // One summary line (CARS FEED, replaced the three stat tiles): cars in
  // view, new this week, updated. It wraps, never scrolls sideways, so
  // "Updated" stays visible at every width (owner request 2026-10-24).
  feedSummaryRender(vehicles.length, newThisWeek, nearLabel);
  feedChipsRender(!focusedCarKey && !!(activeZipCoords || isPro()));

  // Shared-link landing: focused single-car view, or an honest message when
  // the shared car has left the inventory.
  if (focusedCarKey) {
    const found = liveInventory.find(x => vehicleKey(x) === focusedCarKey || String(x.id) === focusedCarKey);
    if (!found) {
      document.getElementById('live-grid').innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <h3>That car isn\u2019t in the current inventory</h3>
          <p>It may have been pulled or crushed since the link was shared &mdash; yards turn over daily.</p>
          <button type="button" class="btn btn-primary" style="margin-top:0.8rem;" onclick="jhClearFocus()">See all cars</button>
        </div>`;
      return;
    }
  }

  if (!vehicles.length) {
    // If the radius filter is what emptied the grid, say so helpfully: name the
    // closest yard and how far it is instead of showing a blank wall.
    const radiusMi = effectiveRadiusMi();
    let msg = '<h3>No matches</h3><p>Try adjusting your filters.</p>';
    if (!isPro() && !activeZipCoords) {
      // Free tier with no location set: point at the zip banner, and be honest
      // that skipping straight to the national list is a Pro feature.
      msg = `<h3>Enter your zip to see cars near you</h3>
        <p>YardScout shows the self-service inventory within ${FREE_MAX_RADIUS_MI} miles of you &mdash; free. Use the zip box or location button above.</p>
        <button type="button" class="btn" style="margin-top:0.8rem;" onclick="openUpgradeSheet('no-zip-empty-state')">Nationwide browsing is a Pro feature &rarr;</button>`;
    } else if (activeZipCoords && radiusMi) {
      let closest = null;
      const seenYards = new Set();
      for (const v of liveInventory) {
        if (v.lat == null || v.lng == null || !v.location || seenYards.has(v.location)) continue;
        seenYards.add(v.location);
        const d = haversineMiles(activeZipCoords.lat, activeZipCoords.lng, v.lat, v.lng);
        if (!closest || d < closest.d) closest = { d, name: v.location, city: v.city, state: v.state };
      }
      if (closest && closest.d > radiusMi) {
        const where = closest.city ? ' in ' + escapeHtml(closest.city) + (closest.state ? ', ' + escapeHtml(closest.state) : '') : '';
        msg = `<h3>No covered yards within ${radiusMi} miles of you</h3>
          <p>The closest is <strong>${escapeHtml(closest.name)}</strong>${where} — about <strong>${Math.round(closest.d)} miles</strong> away.</p>
          <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;margin-top:1rem;">
            <button type="button" class="btn btn-primary" onclick="jhWidenRadius(${Math.ceil(closest.d)})">Widen radius to include it</button>
            <button type="button" class="btn" onclick="jhShowNationwide()">${isPro() ? 'Show everything nationwide' : 'Nationwide search &mdash; Pro'}</button>
          </div>
          <p style="margin-top:1rem;font-size: 0.75rem;">We track every major self-service chain — LKQ Pick Your Part, Pick-n-Pull, and Pull-A-Part — plus a growing set of independents: <span class="coverage-count">${yardCountDisplay()}</span> yards nationwide. Missing your local yard? <a href="mailto:yardscout.io@gmail.com?subject=Add%20my%20yard">Tell us</a>.</p>`;
      }
    }
    document.getElementById('live-grid').innerHTML = (activeZipCoords ? watchStripHtml(0) : '')
      + `<div class="empty-state" style="grid-column:1/-1;">${msg}</div>`;
    // THE ALERT AT THE MOMENT OF INTENT: the strip over an empty list.
    const emptyStrip = document.querySelector('#live-grid > .watch-strip:not(.watching)');
    if (emptyStrip) { emptyStrip.classList.add('strip-empty'); intentCount('strip-empty', 'shown'); }
    stripAskCount();
    stripForecastMount();
    return;
  }

  // National scans can be 45k+ vehicles — rendering all as DOM cards freezes the
  // browser. Cap the grid; filters/search still run against the full dataset.
  // Tiles are light and arrive in batches (endless scroll), so the cap rose
  // from 400 cards to FEED_CAP tiles.
  const RENDER_CAP = FEED_CAP;
  const overflow = vehicles.length > RENDER_CAP ? vehicles.length - RENDER_CAP : 0;
  const vehiclesToRender = overflow ? vehicles.slice(0, RENDER_CAP) : vehicles;

  // The free car of the week, not used yet: the best find in the current view
  // carries the badge. Nothing opens until its button is tapped (ONE FREE CAR).
  let sampleKey = null;
  refreshFreeCar();
  if (!isPro() && !focusedCarKey && !lastSampleKey) {
    let bestScore = 0;
    // Pick from the first ~two screens so the sample is actually SEEN, not
    // buried at card 300 (2026-10-29 conversion pass).
    for (const sv of vehiclesToRender.slice(0, 24)) {
      if (!sv.hasMatch || !sv.topParts || !sv.topParts.length) continue;
      const score = sv.topParts.reduce((k, sp) =>
        k + (sp.trim_status === 'unconfirmed' ? 0 : (sp.high || 0)), 0) * freshnessMultiplier(sv.dateAdded);
      if (score > bestScore) { bestScore = score; sampleKey = vehicleKey(sv); }
    }
  }

  const focusBanner = focusedCarKey ? `
    <div class="focus-banner" style="grid-column:1/-1;">
      <span>Shared find &mdash; showing this car from the latest scan.</span>
      <button type="button" class="btn" onclick="jhClearFocus()">See all cars</button>
    </div>` : '';

  const weekYard = liveWeekOnly ? document.getElementById('live-filter-location').value : '';
  const nCars = `${vehicles.length.toLocaleString()} ${vehicles.length === 1 ? 'car' : 'cars'}`;
  let weekBanner = '';
  if (liveWeekOnly && weekYard) {
    weekBanner = `
    <div class="focus-banner" style="grid-column:1/-1;">
      <span>This week at <strong>${escapeHtml(weekYard)}</strong> &mdash; ${nCars} set out in the last 7 days.</span>
      <button type="button" class="btn" onclick="jhClearWeek()">All cars at this yard</button>
    </div>`;
  }
  // In-app twin of the public /landed page (everything set out in the last
  // 7 days inside your radius) is the "This week" chip now: the chip row
  // shows it pressed and the makes beside it, the summary line the count.
  updateZipChip();
  // Tiles (CARS FEED): everything else a card held is on the car screen. The
  // first FEED_BATCH tiles now, more as the bottom nears (feedMore). A
  // re-render of the same list keeps as many tiles as were already shown, so
  // the page never jumps back from where someone had scrolled to.
  const sig = feedSignature(vehicles);
  const keep = sig === _feed.sig ? _feed.shown : 0;
  const since = feedSinceInfo(vehicles);
  _feed = { sig, list: vehiclesToRender, total: vehicles.length, sampleKey, dividerAt: since.dividerAt,
    shown: Math.min(vehiclesToRender.length, Math.max(FEED_BATCH, keep)) };
  document.getElementById('live-grid').innerHTML = focusBanner + weekBanner + since.html + watchStripHtml(vehicles.length) + listShareHtml(vehicles.length)
    + feedTilesHtml(0, _feed.shown) + feedTailHtml();
  feedObserve();
  feedPlaceNote();
  feedPlaceStrip();   // after the note, so the strip ends up ahead of it
  feedPlaceAppCard(); // phone browsers: the app, after the second row
  feedPlaceSide();    // wide screens: the strip beside the list
  stripAskCount();
  stripForecastMount();
  if (_feed.shown) appPromoListRendered();
}
/* On a phone the watch strip follows the first row of tiles (hub,
 * 2026-11-16). Someone who opened a link for one model, on a first visit
 * under a location guess, saw the guess line, the search box, the chips and
 * this strip on the first screen and not one car. Cars first, then "Want
 * the next one?". Wider screens keep the strip above the grid, where the
 * first row is on screen anyway. A strip that already says "Watching ..."
 * stays on top, and with no cars there is nothing to follow. */
function feedPlaceStrip() {
  if (!(window.matchMedia && matchMedia('(max-width: 720px)').matches) || focusedCarKey) return;
  const grid = document.getElementById('live-grid');
  const strip = grid.querySelector(':scope > .watch-strip:not(.watching)');
  const tiles = grid.querySelectorAll(':scope > .car-tile');
  if (!strip || !tiles.length) return;
  const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  tiles[Math.min(cols, tiles.length) - 1].after(strip);
}
/* ---- Wide screens: the watch strip beside the list (owner, 2026-11-20) ----
 * On a computer a one-model link put the free alert's form, the Pro line and
 * the forecast between the chips and the first car, which sat far below the
 * fold. From WIDE_CARS_MQ up, the strip and the list's share line move into
 * one side column (.live-side), still inside #live-grid (its handlers and
 * queries are scoped there), as its LAST child, so the keyboard reaches the
 * cars first. CSS lays the column beside the tiles; the grid keeps at least
 * the column's height. Phones and tablets: unchanged. Re-run on every render
 * and when the width crosses the breakpoint. */
const WIDE_CARS_MQ = '(min-width: 1100px)';
let _sideRO = null;
function feedPlaceSide() {
  const grid = document.getElementById('live-grid');
  if (_sideRO) { _sideRO.disconnect(); _sideRO = null; }
  grid.classList.remove('has-side');
  grid.style.minHeight = '';
  if (!(window.matchMedia && matchMedia(WIDE_CARS_MQ).matches) || focusedCarKey) return;
  const items = [...grid.querySelectorAll(':scope > .watch-strip, :scope > .list-share')];
  if (!items.length || !grid.querySelector(':scope > .car-tile')) return;
  const side = document.createElement('div');
  side.className = 'live-side';
  for (const it of items) side.appendChild(it);
  grid.appendChild(side);
  grid.classList.add('has-side');
  const fit = () => { grid.style.minHeight = side.offsetHeight ? side.offsetHeight + 'px' : ''; };
  fit();
  if ('ResizeObserver' in window) { _sideRO = new ResizeObserver(fit); _sideRO.observe(side); }
}
try {
  const mq = window.matchMedia && matchMedia(WIDE_CARS_MQ);
  const onWide = () => { if (typeof liveLoaded !== 'undefined' && liveLoaded) renderLive(); };
  if (mq && mq.addEventListener) mq.addEventListener('change', onWide);
} catch (e) { /* older browsers: the layout follows the next render */ }

/* ---- The feed alert card is gone (2026-12-13, Growth) ----
 * "Hunting one car? Set an alert", after the first dozen cars for a visitor
 * with no watch and nothing picked (2026-11-16). Daily email, 7 days to
 * 12-13: shown 63 times, "Set an alert" tapped 0 times, dismissed 0 times.
 * It spoke to visitors who had not said what they wanted, and its button
 * led to a form a tab away. The offer now sits where a visitor HAS said
 * what they want and the list cannot show it (THE ALERT AT THE MOMENT OF
 * INTENT). Its counters (alert-card-shown, alert-card, alert-card-x) stop
 * with this build; ys_alert_card_x stays in browsers, unread. */

/* ---- GET THE APP AFTER THE FIRST CARS (2026-11-30) ----
 * Daily report, Nov 23-29: of 110 first visits on the website, 24 entered a
 * zip and 4 set a watch; the iPhone app 45 / 21 / 18, Android 20 / 12 / 9;
 * one store-link tap from the website all week. A watch is what brings
 * people back, and watches happen in the apps. So on a PHONE BROWSER, once
 * the visitor's own place is set (a zip or "Use my location"; the /geo guess
 * or a link's place alone does not count) and the list has cars, one card after the
 * second row of tiles: "Get a ping on your phone when a car you want
 * lands", one button to yardscout.io/app (the site proxy sends an iPhone to
 * the App Store and an Android phone to Google Play), tagged
 * utm_source=web&utm_medium=cars&utm_campaign=app-card.
 * Never: inside the app shells (IS_NATIVE), in an installed web app, on a
 * desktop or tablet, for Pro, in a shared car's view, with no cars. It never
 * covers a car: it is a row in the list.
 * One "not now" clock, kept in this browser (ys_app_card_x, the time in ms,
 * never sent): the card's ✕, its button, and the app banner's ✕ each start
 * it; for 14 days neither the card nor the banner asks again. Storage that
 * throws: the ✕ still holds for this visit (memory). One app ask on screen:
 * once the card has been in view, the banner stands down for the visit.
 * Counted: 'app-card-shown' (half of it in view, once a visit), 'app-card-x'
 * (✕), and the button as a store-link tap, store-click/<store>-cars, so the
 * daily email's "Store link taps ... from:" line names it ("Cars app card"). */
const APP_CARD_KEY = 'ys_app_card_x';
const APP_CARD_QUIET_MS = 14 * 86400000;
const APP_CARD_HREF = 'https://yardscout.io/app?utm_source=web&utm_medium=cars&utm_campaign=app-card';
/** 'ios' for an iPhone, 'android' for an Android phone, else null (a
 * desktop, an iPad or an Android tablet: /app would not reach a phone
 * store for every one of those). Pure (tested). */
function appCardPlatform(ua) {
  ua = String(ua || '');
  if (/iPhone|iPod/.test(ua)) return 'ios';
  if (/Android/i.test(ua) && /Mobile/.test(ua)) return 'android';
  return null;
}
/** True while a "not now" (stored as its time in ms) is under 14 days old.
 * Anything unreadable, or a time far in the future, is no "not now". Pure (tested). */
function appCardQuiet(stored, now) {
  const t = Number(stored);
  if (!stored || !Number.isFinite(t) || t <= 0) return false;
  return now - t < APP_CARD_QUIET_MS && t - now < 86400000;
}
// let, not const: ui_no_truncation sets it to draw the card at every width.
let _appCardPlatform = IS_NATIVE ? null : appCardPlatform(navigator.userAgent);
let _appCardGone = false, _appCardIO = null;
function appCardQuietNow() {
  if (_appCardGone) return true;
  try { return appCardQuiet(localStorage.getItem(APP_CARD_KEY), Date.now()); } catch (e) { return false; }
}
function appCardNotNow() {
  _appCardGone = true;
  try { localStorage.setItem(APP_CARD_KEY, String(Date.now())); } catch (e) { /* private mode: this visit only */ }
}
function appCardWanted() {
  if (!_appCardPlatform || IS_NATIVE || focusedCarKey || appCardQuietNow()) return false;
  try {
    if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) return false;
    if (isPro()) return false;
  } catch (e) { return false; }
  return !!ownCenter() && !locationIsGuess();
}
function appCardHtml() {
  const store = _appCardPlatform === 'android' ? 'Google Play' : 'the App Store';
  return `<div class="app-card" id="app-card" style="grid-column:1/-1;" role="region" aria-label="Get the app">
      ${ICON.phone}
      <p><strong>Get a ping on your phone when a car you want lands.</strong> Watch it in the free app and we’ll send a push when one is set out near you.</p>
      <a class="btn btn-primary app-card-go" href="${APP_CARD_HREF}" target="_blank" rel="noopener" aria-label="Get the app on ${store}">Get the app</a>
      <button type="button" class="app-card-x" aria-label="Dismiss">&times;</button>
    </div>`;
}
function feedPlaceAppCard() {
  if (!appCardWanted()) return;
  const grid = document.getElementById('live-grid');
  const tiles = grid.querySelectorAll(':scope > .car-tile');
  if (!tiles.length) return;
  const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  // After the second row; a shorter list: after its last car, and after the
  // note or the watch strip when they follow that car (first row only).
  let at = tiles[Math.min(2 * cols, tiles.length) - 1];
  while (at.nextElementSibling && at.nextElementSibling.matches('#first-run-note, .watch-strip')) at = at.nextElementSibling;
  at.insertAdjacentHTML('afterend', appCardHtml());
  if (!('IntersectionObserver' in window)) return;
  if (_appCardIO) _appCardIO.disconnect();
  _appCardIO = new IntersectionObserver((entries) => {
    if (!entries.some(e => e.isIntersecting)) return;
    _appCardIO.disconnect();
    appPromoHold();   // one app ask on screen: the banner stands down for the visit
    if (onceThisVisit('ys_app_card_seen')) track('app-card-shown');
  }, { threshold: 0.5 });
  _appCardIO.observe(document.getElementById('app-card'));
}
document.getElementById('live-grid').addEventListener('click', (e) => {
  const go = e.target.closest('.app-card-go'), x = e.target.closest('.app-card-x');
  if (!go && !x) return;
  // The button is a plain link (the store-link listener counts it): the
  // store opens in a new tab, the card stays where it is until the list is
  // next drawn, and the 14 days start, as with the ✕.
  appCardNotNow();
  appPromoHold();
  if (go) return;
  e.preventDefault();
  track('app-card-x');
  const card = document.getElementById('app-card');
  if (!card) return;
  if (_appCardIO) _appCardIO.disconnect();
  // A keyboard user carries on at the next car, not at the top of the page.
  const next = card.contains(document.activeElement) && card.nextElementSibling;
  card.remove();
  const to = next && next.querySelector('button, a[href]');
  if (to) { try { to.focus({ preventScroll: true }); } catch (err) { /* older engines */ } }
});

/* ---- First visit (CARS FEED item 9) ----
 * While "How to read this" is not acknowledged (jh_honesty_ack), a phone
 * shows it after the first row of tiles instead of above the first car, so
 * the first screen is cars. Same element, same words, same "Got it". With an
 * empty list, no location, or a wider screen it stays where index.html puts
 * it (after the zip card). */
function feedNoteHome() {
  const note = document.getElementById('first-run-note');
  const home = document.getElementById('first-run-note-home');
  if (!note || !home || !note.parentElement || note.parentElement.id !== 'live-grid') return;
  home.after(note);
  note.classList.remove('in-feed');
}
function feedPlaceNote() {
  const note = document.getElementById('first-run-note');
  if (!note || note.style.display === 'none' || !activeZipCoords || focusedCarKey) return;
  if (!(window.matchMedia && matchMedia('(max-width: 720px)').matches)) return;
  const grid = document.getElementById('live-grid');
  const tiles = grid.querySelectorAll(':scope > .car-tile');
  if (!tiles.length) return;
  // A marker where index.html put it, so it can go back exactly there.
  if (!document.getElementById('first-run-note-home') && note.parentElement.id !== 'live-grid') {
    const home = document.createElement('span');
    home.id = 'first-run-note-home';
    home.hidden = true;
    note.before(home);
  }
  const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  tiles[Math.min(cols, tiles.length) - 1].after(note);
  note.classList.add('in-feed');
}

/* ---- A reason to come back (CARS FEED item 7) ----
 * On a visit on a later day: "N set out near you since your last visit
 * (Nov 12)" above the grid, one tap to list just those, and a divider in
 * the newest-first list where they end. Yards publish a set-out DAY, not a
 * time, so only cars whose set-out day is after the last visit's day count
 * (a car set out on that same day may already have been seen); cars with no
 * date never count. The last visit day lives in this browser only
 * (localStorage ys_last_visit_day, a local YYYY-MM-DD, never sent); the day
 * compared against is fixed when the visit starts and held for the session
 * (sessionStorage ys_since_day), so a reload does not make the line vanish. */
function localDayStr(d) {
  const x = d || new Date();
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
// let, not const: ui_no_truncation sets it to draw the line on demand.
let FEED_SINCE_DAY = (() => {
  try {
    const held = sessionStorage.getItem('ys_since_day');
    if (held !== null) return /^\d{4}-\d{2}-\d{2}$/.test(held) ? held : null;
  } catch (e) { /* private mode: decide below, memory only */ }
  let prev = null;
  try { prev = localStorage.getItem('ys_last_visit_day'); } catch (e) { prev = null; }
  const today = localDayStr();
  const since = prev && /^\d{4}-\d{2}-\d{2}$/.test(prev) && prev < today ? prev : null;
  try { localStorage.setItem('ys_last_visit_day', today); } catch (e) { /* private mode */ }
  try { sessionStorage.setItem('ys_since_day', since || ''); } catch (e) { /* private mode */ }
  return since;
})();
function setOutSince(v, day) {
  const d = parseYardDate(v.dateAdded);
  return !!(d && day && localDayStr(d) > day) && !arrivalHeld(v);
}
function sinceDayLabel(day) {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}
/* The line over the grid, and where the divider goes in the list. */
function feedSinceInfo(vehicles) {
  if (!FEED_SINCE_DAY || focusedCarKey || (!activeZipCoords && !isPro())) return { html: '', dividerAt: -1, n: 0 };
  const n = liveSinceOnly ? vehicles.length : vehicles.reduce((k, v) => k + (setOutSince(v, FEED_SINCE_DAY) ? 1 : 0), 0);
  if (!n && !liveSinceOnly) return { html: '', dividerAt: -1, n: 0 };
  const near = activeZipCoords ? ' near you' : '';
  const when = escapeHtml(sinceDayLabel(FEED_SINCE_DAY));
  const html = liveSinceOnly
    ? `<div class="since-line on" style="grid-column:1/-1;"><p>Showing the <b>${n.toLocaleString()}</b> ${n === 1 ? 'car' : 'cars'} set out${near} since your last visit (${when}).</p><button type="button" class="btn btn-quiet since-all">Show all cars</button></div>`
    : `<div class="since-line" style="grid-column:1/-1;"><p><b>${n.toLocaleString()}</b> set out${near} since your last visit (${when}).</p><button type="button" class="btn btn-primary since-show">Show just ${n === 1 ? 'that one' : 'those'}</button></div>`;
  // The divider: only in the newest-first list, and only where the new ones
  // really lead. The two newest days sort as one group by distance
  // (2026-11-19), so when the last visit was inside that group the new cars
  // are mixed with the day before's: no divider then (the line above still
  // counts them and "Show just those" still lists them).
  const sort = document.getElementById('live-sort').value;
  const lead = !liveSinceOnly && sort === 'date-desc' && n < vehicles.length
    && vehicles.slice(0, n).every(v => setOutSince(v, FEED_SINCE_DAY));
  const dividerAt = lead ? n : -1;
  return { html, dividerAt, n };
}
document.getElementById('live-grid').addEventListener('click', (e) => {
  const show = e.target.closest('.since-show'), all = e.target.closest('.since-all');
  if (!show && !all) return;
  e.preventDefault();
  liveSinceOnly = !!show;
  if (show) { liveNewOnly = false; liveWeekOnly = false; }
  renderLive();
  const g = document.getElementById('feed-chips');
  if (g && g.getBoundingClientRect().top < 0) g.scrollIntoView({ block: 'start' });
});

/* ---- Share a list (CARS FEED item 8) ----
 * With the list narrowed to one model, one button shares it: the public
 * model page yardscout.io/landed/<make>/<model> when the site has one (it
 * does exactly when data/landed/index.json lists the model: the page
 * renderLandedModelPage in backend/site-proxy/src/share.js reads the same
 * index), else a tagged #cars= link that opens this list near the reader. */
let _landedIndexP = null, _landedIndex;
function landedIndexLoad() {
  if (!_landedIndexP) {
    _landedIndexP = fetch(DATA_BASE + 'data/landed/index.json')
      .then(r => (r.ok ? r.json() : null)).catch(() => null)
      .then(j => { _landedIndex = j && j.makes ? j : null; return _landedIndex; });
  }
  return _landedIndexP;
}
function listShareUrlFrom(idx, make, model) {
  const e = idx && idx.makes && idx.makes[make];
  const hit = e && e.slug && Array.isArray(e.models) && e.models.find(m => Array.isArray(m) && m[0] === model && m[1]);
  if (hit) return `https://yardscout.io/landed/${encodeURIComponent(e.slug)}/${encodeURIComponent(hit[1])}`;
  return `https://yardscout.io/?utm_source=share&utm_medium=list#cars=${encodeURIComponent(make)}|${encodeURIComponent(model)}`;
}
function listShareHtml(n) {
  const make = document.getElementById('live-filter-make').value;
  if (!make || selectedModels.size !== 1 || focusedCarKey || !n) return '';
  landedIndexLoad();   // ready before the tap, so the share sheet opens at once
  const model = [...selectedModels][0];
  const r = activeZipCoords ? effectiveRadiusMi() : null;
  return `<div class="list-share" style="grid-column:1/-1;"><p><b>${n.toLocaleString()}</b> ${escapeHtml(`${make} ${model}`)} ${r ? `within ${r} mi` : 'listed'}</p>
    <button type="button" class="btn btn-quiet list-share-btn" data-make="${escapeHtml(make)}" data-model="${escapeHtml(model)}" data-n="${n}">${ICON.share} Share this list</button></div>`;
}
async function shareList(btn) {
  const make = btn.dataset.make, model = btn.dataset.model, n = +btn.dataset.n || 0;
  // Normally loaded while the list rendered; never wait long for it.
  const idx = _landedIndex !== undefined ? _landedIndex
    : await Promise.race([landedIndexLoad(), new Promise(r => setTimeout(() => r(null), 400))]);
  const url = listShareUrlFrom(idx, make, model);
  const text = `${n.toLocaleString()} ${make} ${model} ${n === 1 ? 'is' : 'are'} on self-service yard lots near me right now (YardScout)`;
  track('share-list');
  const touchDevice = IS_NATIVE || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  if (navigator.share && touchDevice) {
    try { await navigator.share({ title: text, text, url }); return; } catch (e) { /* cancelled/unsupported -> copy */ }
  }
  try {
    await navigator.clipboard.writeText(url);
    const orig = btn.innerHTML;
    btn.textContent = 'Link copied';
    setTimeout(() => { btn.innerHTML = orig; }, 1400);
  } catch (e) {
    prompt('Copy this link:', url);
  }
}
document.getElementById('live-grid').addEventListener('click', (e) => {
  const b = e.target.closest('.list-share-btn');
  if (b) { e.preventDefault(); shareList(b); }
});

/* ---- Endless scroll (CARS FEED item 6) ---- */
const FEED_BATCH = 40;     // tiles per batch
const FEED_CAP = 1200;     // overall cap; then a plain line asks to narrow
let _feed = { sig: '', list: [], total: 0, sampleKey: null, shown: 0 };
let _feedIO = null;
function feedSignature(vehicles) {
  const val = (id) => document.getElementById(id).value;
  return [val('live-filter-make'), [...selectedModels].sort().join(','), val('live-filter-year-min'), val('live-filter-year-max'),
    val('live-filter-location'), val('live-sort'), effectiveRadiusMi(), activeZipCoords ? activeZipCoords.lat + ',' + activeZipCoords.lng : '',
    liveWeekOnly, liveNewOnly, liveSinceOnly, liveTrimWord(), isPro(), focusedCarKey || '', liveScrapedAt || '',
    vehicles.length, vehicles.length ? vehicleKey(vehicles[0]) : ''].join('|');
}
function feedTilesHtml(from, to) {
  let html = '';
  for (let i = from; i < to && i < _feed.list.length; i++) {
    if (i === _feed.dividerAt && FEED_SINCE_DAY) {
      html += `<div class="feed-divider" role="separator" style="grid-column:1/-1;"><span>Set out before your last visit (${escapeHtml(sinceDayLabel(FEED_SINCE_DAY))})</span></div>`;
    }
    html += carTileHtml(_feed.list[i], _feed.sampleKey);
  }
  return html;
}
function feedTailHtml() {
  if (_feed.shown < _feed.list.length) {
    return `<div class="feed-more" id="feed-more" style="grid-column:1/-1;"><button type="button" class="btn btn-quiet feed-more-btn">Show more cars</button></div>`;
  }
  if (_feed.total > _feed.list.length) {
    return `<p class="feed-end" style="grid-column:1/-1;">Showing the first ${_feed.list.length.toLocaleString()} of ${_feed.total.toLocaleString()} cars in this order. Narrow with the chips, the search box or Filters to see the rest.</p>`;
  }
  return '';
}
function feedMore() {
  const tail = document.getElementById('feed-more');
  if (!tail || _feed.shown >= _feed.list.length) return;
  const from = _feed.shown;
  _feed.shown = Math.min(_feed.list.length, from + FEED_BATCH);
  tail.insertAdjacentHTML('beforebegin', feedTilesHtml(from, _feed.shown));
  tail.outerHTML = feedTailHtml();
  feedObserve();
}
function feedObserve() {
  const tail = document.getElementById('feed-more');
  if (!tail) return;
  if (!('IntersectionObserver' in window)) return;   // the button still works
  if (!_feedIO) {
    _feedIO = new IntersectionObserver((entries) => {
      if (entries.some(e => e.isIntersecting)) feedMore();
    }, { rootMargin: '0px 0px 1200px 0px' });
  }
  _feedIO.disconnect();
  _feedIO.observe(tail);
}
document.getElementById('live-grid').addEventListener('click', (e) => {
  if (e.target.closest('.feed-more-btn')) { e.preventDefault(); feedMore(); }
});

/* Scan stamp so a screenshot carries when this list was true, or the stale
 * warning for a yard that has posted no new car in months (car screen). A
 * yard whose list has not changed for a while says so in the car screen's
 * stay section instead (yardListNoteHtml), so the stamp stays the scan time:
 * the global scrapedAt in the viewer's local time. */
function carScanLineHtml(v) {
    const scanLine = yardDormant(v.location)
      ? `<span class="scan-stamp stamp-stale" title="This yard hasn\u2019t posted a new car online in months \u2014 these listings are probably out of date. Call before going.">no new cars since ${escapeHtml(formatYardDate(yardHealth[v.location].newestDateAdded))}</span>`
      : liveScrapedAt
      ? `<span class="scan-stamp" title="When YardScout last scanned the yards (${escapeHtml(scrapedTitle())}) — cars can leave between scans">scanned ${escapeHtml(scrapedShort())}</span>`
      : '';
    return scanLine;
}

document.getElementById('live-filter-toggle').addEventListener('click', () => {
  const panel = document.getElementById('live-controls');
  const btn = document.getElementById('live-filter-toggle');
  const open = panel.classList.toggle('open');
  btn.classList.toggle('open', open);
  if (!open) { closeModelPanel(); narrowFlushMake(); }
  localStorage.setItem('jh_filters_open', open ? '1' : '0');
});
if (localStorage.getItem('jh_filters_open') === '1') {
  document.getElementById('live-controls').classList.add('open');
  document.getElementById('live-filter-toggle').classList.add('open');
}
document.getElementById('live-filter-make').addEventListener('change', (e) => {
  // trackNarrow: an earlier make-only choice ends here; a person choosing a
  // make in Filters (not a week chip or the search box's clear) starts one.
  narrowFlushMake();
  if (!(e && e.detail && e.detail.route) && e.target.value) _narrowMakePending = true;
  selectedModels.clear();  // a new make invalidates the old model picks
  populateModelFilter();   // cascade: model list follows the make
  renderLive();
});
/* Multi-select model panel: open/close, search, toggle, clear. */
document.getElementById('live-filter-model-btn').addEventListener('click', e => {
  e.stopPropagation();
  const panel = document.getElementById('live-filter-model-panel');
  const opening = panel.style.display === 'none';
  if (!opening) { closeModelPanel(); return; }
  panel.style.display = '';
  _mfOpenSel = [...selectedModels].sort().join('\u0000');
  _mfTicked = false;
  {
    const search = document.getElementById('live-filter-model-search');
    search.value = '';
    renderModelList();
    // Mobile keyboards jumping open on tap are worse than one extra tap to
    // search — only autofocus where there's a physical keyboard.
    if (matchMedia('(pointer: fine)').matches) search.focus();
  }
});
document.getElementById('live-filter-model-panel').addEventListener('click', e => e.stopPropagation());
document.addEventListener('click', () => closeModelPanel());
document.getElementById('live-filter-model-search').addEventListener('input', () => renderModelList());
document.getElementById('live-filter-model-list').addEventListener('change', e => {
  const cb = e.target.closest('input[type="checkbox"]');
  if (!cb) return;
  if (cb.checked) selectedModels.add(cb.dataset.model);
  else selectedModels.delete(cb.dataset.model);
  _mfTicked = true;
  updateModelBtnLabel();
  renderLive();
});
document.getElementById('live-filter-model-clear').addEventListener('click', () => {
  selectedModels.clear();
  _mfTicked = true;
  renderModelList();
  updateModelBtnLabel();
  renderLive();
});
document.getElementById('live-filter-model-done').addEventListener('click', () => closeModelPanel());

/* ===== NOTABLE TRIMS (2026-11-13) =====
 * Owner: "For Subaru Outback, can we know which ones are Outback XT? Same
 * with Forester or other similar cars that have that trim that makes the
 * difference." A notable trim is a word the parts table already gates rows
 * on for that model (Forester "XT", 4Runner "TRD Pro", F-150 "Raptor"); the
 * scan publishes them per make/model as notableTrims (scraper
 * notable_trims_from_spans: non-option gates only), so nothing new is
 * claimed here. Before a scan carries the field there are no badges and no
 * Trim control. A car shows one only when its VIN decode is 'usable' AND
 * names that trim alone: decodes that list several trims ("SE / Limited",
 * "Sport, R/T") or say what it is not ("non R design") never badge, even
 * though the decoder rates some of them usable. Matching is
 * trimFilterMatches (the Pro trim watch's), so "2.5XT", "OBK 2.5XT LTD" and
 * "XT Limited" are all XT while "2.5X" is not. Free: the badge, the Cars
 * Trim filter and the search rows; trim ALERTS stay Pro (watch logic is
 * unchanged). */
let notableTrims = null;   // { make: { rawModel: [word] } } or null
/* Free or Pro: the OWNER decides (hub, 2026-11-13). true = the badge, the
 * Trim filter and the search box's trim rows for everyone. false = Pro
 * only: a free user sees no trim word anywhere (no badge, no car-screen
 * line, no trim rows, no #cars= trim), and Filters shows the standard Pro
 * box where the Trim control would be. Counts in the Trim options are Pro
 * only either way. One line to change. */
// Owner decision 2026-11-13: free for everyone (trim ALERTS stay Pro).
// Keep the constant on a line of its own (tests rewrite it).
const NOTABLE_TRIMS_FREE = true;
function notableTrimsShown() {
  return NOTABLE_TRIMS_FREE || isPro();
}
function setNotableTrims(m) {
  notableTrims = (m && typeof m === 'object' && !Array.isArray(m)) ? m : null;
}
function notableTrimWords(make, model) {
  const l = notableTrims && notableTrims[make] && notableTrims[make][model];
  return Array.isArray(l) ? l.filter(w => typeof w === 'string' && w.trim()) : [];
}
// A decode that says what the car is NOT never names its trim.
const TRIM_NEGATION = /(^|[^a-z])(non|except|excl|without|w\/o)([^a-z]|$)/i;
/* The trims a decode string offers: "SE / SE NAVI / Limited" is three,
 * "Turbo R-Spec, Turbo and Turbo Ultimate" three, "Limited/Limited
 * w/Ultimate" two. A gate word with a slash in it ("R/T") stays whole.
 * Mirrors the scraper's _trim_alternatives (trim gates use the same rule). */
function trimAlternatives(text, words) {
  let s = String(text || '').replace(/(^|[^a-z])w\//gi, '$1with ');
  const kept = [];
  for (const w of words || []) {
    if (!/[/,&;]/.test(w)) continue;
    const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    s = s.replace(re, () => `\u0001${kept.push(w) - 1}\u0002`);
  }
  // A slash between two single letters ("R/T Scat Pack") or two digits
  // ("1/2 Ton") is part of a name (same rule as the scraper's
  // _TRIM_SPLIT_RE, so the badge and the parts gate agree).
  return s.split(/\s*(?:(?<![^a-z0-9][a-z])(?<!^[a-z])(?<!\d)\/|\/(?![a-z](?![a-z0-9]))(?!\d)|[,;&]|\band\b|\bor\b)\s*/i)
    .map(p => p.replace(/\u0001(\d+)\u0002/g, (_, i) => kept[+i]).trim())
    .filter(Boolean);
}
/* The model's notable words this car's decode names, in the parts table's
 * order; a word inside a longer hit ("N" in "N Line", "RS" in "2.5RS")
 * gives way to it. [] when the decode is not usable or names none alone. */
function notableTrimHits(v) {
  if (!v || v.vpicTrimQuality !== 'usable') return [];
  const words = notableTrimWords(v.make, v.model);
  if (!words.length) return [];
  const sides = [v.vpicTrim, v.vpicSeries].map(s => String(s || '').trim()).filter(Boolean);
  if (!sides.length || sides.some(s => TRIM_NEGATION.test(s))) return [];
  const alts = sides.map(s => trimAlternatives(s, words));
  // "ST-Line" / "R-Line" are appearance packages, not the ST or the R.
  const names = (w, t) => trimFilterMatches(w, t, '', v.make)
    && (/line$/i.test(w) || !tokensContain(trimTokens(t), [...trimTokens(w), 'line']));
  const hits = words.filter(w => alts.some(a => a.length && a.every(t => names(w, t))));
  return hits.filter(w => !hits.some(o => o !== w && trimTokens(o).length > trimTokens(w).length
    && tokensContain(trimTokens(o), trimTokens(w))));
}
/* Could this car be that trim? No usable decode, or a decode that names
 * the word inside a list or beside a "non": the Trim filter counts such
 * cars as unknown (and says so), never as "not that trim". */
function notableTrimMaybe(v, word) {
  if (!v || v.vpicTrimQuality !== 'usable') return true;
  return trimFilterMatches(word, v.vpicTrim, v.vpicSeries, v.make);
}
/* The car's hits, cached per table (internal: not gated by tier). */
function notableTrimHitsOf(v) {
  if (!v) return [];
  if (v._ntOf !== notableTrims) { v._ntOf = notableTrims; v._nt = notableTrimHits(v); }
  return v._nt;
}
/* The word to SHOW for this car: '' when this user may not see trims. */
function notableTrimOf(v) {
  if (!notableTrimsShown()) return '';
  const h = notableTrimHitsOf(v);
  return h.length ? h[0] : '';
}
function notableTrimBadgeHtml(v) {
  const w = notableTrimOf(v);
  return w ? `<span class="badge badge-trim" title="The VIN names the ${escapeHtml(w)} trim (NHTSA decode)">${escapeHtml(w)}</span>` : '';
}

/* Cars Filters -> Trim: shows once exactly one model is picked and that
 * model has a notable trim among the cars the other filters leave. The
 * choice belongs to that make + model (key) and is dropped as soon as
 * either changes, by whatever route (Filters, search box, a link). */
let liveTrim = { key: '', word: '' };
let _trimStats = null;     // from getFilteredLive: { key, words: Map, unknown: Map }
function liveTrimKey() {
  const make = document.getElementById('live-filter-make').value;
  return make && selectedModels.size === 1 ? make + '\u0000' + [...selectedModels][0] : '';
}
function liveTrimWord() {
  if (!notableTrimsShown()) return '';
  const key = liveTrimKey();
  if (liveTrim.word && liveTrim.key !== key) liveTrim = { key: '', word: '' };
  return key ? liveTrim.word : '';
}
function setLiveTrim(word) {
  liveTrim = { key: liveTrimKey(), word: word || '' };
}
function trimPlural(model, n) {
  return n === 1 || /s$/i.test(model) ? model : model + 's';
}
function renderTrimControl() {
  const wrap = document.getElementById('live-filter-trim-wrap');
  const sel = document.getElementById('live-filter-trim');
  const note = document.getElementById('live-filter-trim-note');
  const word = liveTrimWord();
  const st = _trimStats && _trimStats.key === liveTrimKey() ? _trimStats : null;
  const words = st ? [...st.words.keys()] : [];
  if (word && !words.includes(word)) words.push(word);
  if (!words.length) { wrap.hidden = true; return; }
  wrap.hidden = false;
  const pro = isPro();   // counts are Pro intel, as in the Make/Model lists
  const lock = document.getElementById('live-filter-trim-pro');
  const shown = notableTrimsShown();
  sel.hidden = !shown;
  lock.hidden = shown;
  // Pro-only mode, free user: the Pro box in the control's place, no word.
  lock.innerHTML = shown ? '' : proBoxHtml(`Filter this ${escapeHtml([...selectedModels][0] || 'model')} by trim`, 'trim-filter', '', 'trim-pro');
  if (!shown) { sel.innerHTML = ''; note.textContent = ''; note.hidden = true; return; }
  sel.disabled = !activeZipCoords;
  sel.innerHTML = '<option value="">Any trim</option>' + words.map(w =>
    `<option value="${escapeHtml(w)}">${escapeHtml(w)}${pro ? ` (${(st && st.words.get(w)) || 0})` : ''}</option>`).join('');
  sel.value = word;
  const unknown = word && st ? st.unknown.get(word) || 0 : 0;
  const model = [...selectedModels][0] || '';
  const one = unknown === 1;
  note.textContent = unknown
    ? `${unknown.toLocaleString()} ${trimPlural(model, unknown)} ${one ? 'has' : 'have'} no single trim in ${one ? 'its' : 'their'} VIN data and ${one ? 'is' : 'are'} not shown.`
    : '';
  note.hidden = !unknown;
}
document.getElementById('live-filter-trim').addEventListener('change', (e) => {
  setLiveTrim(e.target.value);
  if (e.target.value) trackNarrow('trim');
  renderLive();
});

/* ===== CAR SEARCH (2026-11-12) =====
 * From the r/XTerra post: "I'd like to see donor cars near me without
 * specifying a part." The Cars tab always listed every car near the zip,
 * but narrowing to one model was Filters -> Make -> Model, below the fold
 * on a phone. The box at the top of the tab suggests the make + model pairs
 * in the inventory around the user (the same scope the Make list draws
 * from), and a pick sets the SAME state Filters does — the Make select and
 * selectedModels — then renders through renderLive, so sort, counts, the
 * stats bar, the watch strip and everything else follow unchanged.
 * #cars=<make>|<model>|<years> (model and years optional; parsed like
 * #watch=) opens the tab with those filters once a location is set.
 * Notable trims (2026-11-13): "outback xt" / "forester xt" also suggest a
 * "Subaru Forester · XT" row that sets the Trim filter too, and the link
 * takes an optional 4th field, #cars=Subaru|Forester||XT. Both are small on
 * purpose: the badge and the Filters Trim control work without the box.
 * Years (2026-12-22): "2002 tacoma", "99-04 civic" set the Years filter too,
 * and words that name nothing are left out, said in a line (carSearchAnswer). */

/* Lowercase alphanumerics: "4 Runner" = "4Runner", "f150" = "F-150". */
function carSearchSquash(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/* #cars=<make>|<model>|<years>|<trim>: model, years and trim optional;
 * years are "2005-2015", "2005-", "-2015" or "2007" (or empty, as in
 * #cars=Subaru|Outback||XT). null when there is no make. */
function parseCarsHash(hash) {
  // Also after a place: #yard=<name>&cars=… / #near=…&cars=… (2026-11-16).
  const m = /(?:#|&)cars=([^&]*)/.exec(String(hash || ''));
  if (!m) return null;
  let raw = m[1];
  try { raw = decodeURIComponent(raw.replace(/\+/g, ' ')); } catch (e) { /* keep as typed */ }
  const clean = (v) => String(v || '').replace(/[\u0000-\u001f<>"]/g, '').trim().slice(0, 60);
  const [make, model, yrs, trim] = raw.split('|').map(clean);
  if (!make) return null;
  const y = /^(\d{4})?(?:-(\d{4})?)?$/.exec(yrs || '');
  const ok = (n) => (n >= 1900 && n <= 2100 ? n : null);
  const yrMin = y ? ok(+y[1]) : null;
  const yrMax = y ? ok(/-/.test(yrs) ? +y[2] : +y[1]) : null;
  return { make, model: model || '', yrMin, yrMax: yrMin && yrMax && yrMax < yrMin ? null : yrMax,
    ...(trim && model ? { trim: trim.slice(0, 30) } : {}) };
}

/* Suggestions for what was typed. entries: { make, model, n, alts } where
 * model '' is the whole make and alts are squashed nicknames of the make
 * ("chevy", "vw"). Tiers: 0 exact model (or make + model, or the make
 * itself), 1 model (or make) starts with it, 2 "make model" / "model make"
 * starts with it, 3 the model contains it; with none of those, every typed
 * word inside "make model" (4), each at its own place: the "15" of "15 f150"
 * is not the F-150's. Within a tier, the most cars first. */
function carSearchMatch(entries, q, limit = 8) {
  const sq = carSearchSquash, qs = sq(q);
  if (!qs) return [];
  const out = [];
  for (const e of entries || []) {
    const ks = sq(e.make), ms = sq(e.model), heads = [ks, ...(e.alts || [])];
    let t = -1;
    if (!ms) {
      if (heads.includes(qs)) t = 0;
      else if (heads.some(h => h.startsWith(qs))) t = 1;
    } else if (ms === qs || heads.some(h => h + ms === qs || ms + h === qs)) t = 0;
    else if (ms.startsWith(qs)) t = 1;
    else if (heads.some(h => (h + ms).startsWith(qs) || (ms + h).startsWith(qs))) t = 2;
    else if (qs.length >= 2 && ms.includes(qs)) t = 3;
    if (t >= 0) out.push({ ...e, tier: t });
  }
  if (!out.length) {
    const words = String(q).split(/\s+/).map(sq).filter(Boolean).sort((a, b) => b.length - a.length);
    const all = (hay) => words.every(w => {
      const i = hay.indexOf(w);
      if (i >= 0) hay = hay.slice(0, i) + ' ' + hay.slice(i + w.length);
      return i >= 0;
    });
    if (words.length > 1) {
      for (const e of entries || []) {
        if (e.model && [sq(e.make), ...(e.alts || [])].some(h => all(h + sq(e.model)))) out.push({ ...e, tier: 4 });
      }
    }
  }
  out.sort((a, b) => a.tier - b.tier || (b.n || 0) - (a.n || 0)
    || (a.make + ' ' + a.model).localeCompare(b.make + ' ' + b.model));
  return out.slice(0, limit);
}

/* Model + notable trim rows ("forester xt" -> Subaru Forester · XT) for
 * entries carrying trims: [[word, cars]]. Only once the text goes past the
 * model name (with or without the make in front); tier 0 when it is the
 * whole trim, 1 when it is the start of it. */
function carSearchTrimMatch(entries, q, limit = 4) {
  const sq = carSearchSquash, qs = sq(q), out = [];
  if (!qs) return out;
  for (const e of entries || []) {
    if (!e.model || !e.trims || !e.trims.length) continue;
    const ms = sq(e.model), heads = ['', sq(e.make), ...(e.alts || [])];
    for (const [w, n] of e.trims) {
      let t = -1;
      for (const h of heads) {
        const base = h + ms, full = base + sq(w);
        if (qs.length <= base.length || !qs.startsWith(base) || !full.startsWith(qs)) continue;
        t = qs === full ? 0 : (t === 0 ? 0 : 1);
      }
      if (t >= 0) out.push({ make: e.make, model: e.model, trim: w, n, tier: t });
    }
  }
  out.sort((a, b) => a.tier - b.tier || (b.n || 0) - (a.n || 0)
    || (a.make + a.model + a.trim).localeCompare(b.make + b.model + b.trim));
  return out.slice(0, limit);
}

/* Years as people type them (2026-12-22). The box took names only, so "2002
 * tacoma" answered "No BMW 2002 within 100 mi" and "99 civic" nothing at all.
 * The ways to read years in the text, each { rest, yrMin, yrMax, soft } with
 * the rest of the text: four digits, two after an apostrophe ('99), a range
 * (1999-2004, 99-04, 1999 to 2004), "2005+", "up to 2004". A bare "99" can
 * belong to a name (Audi 90, S 10), so each one is a soft reading of its own.
 * Pure. [] when nothing in the text can be a year. */
function carSearchReadings(q) {
  const top = new Date().getFullYear() + 1;
  const year = (s) => {
    const n = +s.replace("'", '');
    return s.replace("'", '').length === 4 ? (n >= 1930 && n <= top ? n : 0) : n + (n > top % 100 ? 1900 : 2000);
  };
  const text = ` ${String(q || '').replace(/[\u2018\u2019]/g, "'").replace(/[\u2013\u2014]/g, '-')} `;
  const rest = (m) => (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  const Y = "('?\\d\\d(?:\\d\\d)?)";
  const forms = [
    [`${Y}\\s*(?:-|to|thru|through)\\s*${Y}`, (m) => [year(m[1]), year(m[2])]],
    [`up\\s*to\\s*${Y}`, (m) => [null, year(m[1])]],
    [`${Y}(?:-|\\s*\\+|\\s*(?:and|&|or)\\s*(?:up|newer|later))`, (m) => [year(m[1]), null]],
  ];
  for (const [re, read] of forms) {
    const m = new RegExp(`\\s${re}(?=\\s)`, 'i').exec(text), y = m && read(m);
    if (y && y[0] !== 0 && y[1] !== 0 && !(y[0] && y[1] && y[0] > y[1])) return [{ rest: rest(m), yrMin: y[0], yrMax: y[1], soft: false }];
  }
  const soft = [];
  for (const m of text.matchAll(/\s'?\d\d(?:\d\d)?(?=\s)/g)) {
    const w = m[0].trim(), y = year(w);
    if (!y) continue;
    const r = { rest: rest(m), yrMin: y, yrMax: y, soft: w.length === 2 };
    if (!r.soft) return [r];
    soft.push(r);
  }
  return soft;
}

/* What the box answers to q, from the cars in range (entries). Pure.
 *   rows     what can be picked, best first. A row with yrMin/yrMax also sets
 *            the Years filter; one with every: true is that car in every year
 *   miss     the one car asked for, when it is in range but not those years
 *   asked    the reading of the years that was used, or null
 *   dropped  words that name nothing ("blue", "4x4"), left out of the rows
 *   yearOnly just a year so far
 * o.count(rows, y): the cars in range of each row from those years.
 * o.far(text): the names in the whole scan (intentMatch), so a car that is
 * only elsewhere ("civic del sol") is not cut back to one that is near. */
function carSearchAnswer(entries, q, o) {
  const named = (text) => [...carSearchTrimMatch(entries, text, 4), ...carSearchMatch(entries, text, 8)].slice(0, 8);
  const left = (m) => (m.rows.length ? m.dropped.split(' ').filter(Boolean).length : Infinity);
  const find = (text) => {
    const rows = named(text);
    if (rows.length) return { rows, dropped: '' };
    const here = intentMatch(entries, text, 4);
    return left(o.far(text)) < left(here) ? { rows: [], dropped: '' } : here;
  };
  const out = { rows: named(q), miss: null, asked: null, dropped: '', yearOnly: false };
  const whole = out.rows.length;
  if (!whole && /^\s*(?:(?:19|20)\d\d|['\u2018\u2019]\d\d|\d\d\s*[-\u2013\u2014])[\s\d'\u2018\u2019+\u2013\u2014-]*$/.test(q)) return { ...out, yearOnly: true };
  for (const y of carSearchReadings(q)) {
    if (!y.rest || (y.soft && (whole || left(o.far(q)) === 0))) continue;
    const hit = find(y.rest);
    if (!hit.rows.length) { out.asked = out.asked || y; continue; }
    const n = o.count(hit.rows, y);
    const dated = hit.rows.map((e, i) => ({ ...e, yrMin: y.yrMin, yrMax: y.yrMax, n: n[i], tier: e.tier + (whole ? 5 : 0) })).filter(e => e.n);
    const every = hit.rows.map(e => ({ ...e, every: true, tier: e.tier + 5 }));
    out.asked = y;
    out.dropped = hit.dropped;
    if (dated.length) out.rows = [...out.rows.slice(0, 3), ...dated.slice(0, 6), every[0]];
    else if (!whole) {
      const one = carSearchClearMatch(hit.rows);
      out.rows = every.slice(0, 4);
      if (one && !one.trim) out.miss = { make: one.make, model: one.model, yrMin: y.yrMin, yrMax: y.yrMax };
    }
    return out;
  }
  return whole || out.asked ? out : { ...out, ...find(q) };
}

/* "2002", "1999\u20132004", "2005+", "up to 2004"; '' with no years. */
function yearsLabel(lo, hi) {
  if (!lo && !hi) return '';
  return !lo ? `up to ${hi}` : !hi ? `${lo}+` : +lo === +hi ? `${lo}` : `${lo}\u2013${hi}`;
}

/* The one suggestion Enter may pick: the only one, or the only exact one. */
function carSearchClearMatch(results) {
  if (!results || !results.length) return null;
  if (results.length === 1) return results[0];
  const exact = results.filter(r => r.tier === 0);
  return exact.length === 1 ? exact[0] : null;
}

/* The entry a #cars= link names (spelling-insensitive), or null. */
function carSearchFind(entries, make, model) {
  const sq = carSearchSquash, mk = sq(make), md = sq(model);
  if (!mk) return null;
  const mkOk = (e) => sq(e.make) === mk || (e.alts || []).includes(mk);
  return (entries || []).find(e => mkOk(e) && (md ? e.model && sq(e.model) === md : !e.model)) || null;
}

/* Make + model pairs in the inventory around the user, with car counts;
 * the same cars, junk makes and no-pick models the Make/Model lists use.
 * Rebuilt when that scope is (refreshScopedInventory swaps the array). */
let _csIndex = null, _csIndexSrc = null, _csIndexTrims = null;
// A note a #cars= link leaves for the box once its filters show there.
let _csLinkNote = '';
function carSearchIndex() {
  if (_csIndex && _csIndexSrc === _scopedVehicles && _csIndexTrims === notableTrimsShown()) return _csIndex;
  const makes = new Map(), pairs = new Map();
  for (const v of _scopedVehicles) {
    if (!v.make || JUNK_MAKES.has(v.make.toLowerCase())) continue;
    makes.set(v.make, (makes.get(v.make) || 0) + 1);
    if (!v.model || isNoPickModel(v.make, v.model)) continue;
    const model = canonicalModel(v.make, v.model);
    const k = v.make + '\u0000' + model;
    let p = pairs.get(k);
    if (p) p.n++; else pairs.set(k, p = { make: v.make, model, n: 1, tm: null });
    if (notableTrimOf(v)) for (const w of notableTrimHitsOf(v)) (p.tm || (p.tm = new Map())).set(w, (p.tm.get(w) || 0) + 1);
  }
  const alts = (mk) => {
    const own = carSearchSquash(mk);
    return Object.keys(MAKE_ALIASES).filter(a => a !== own && MAKE_ALIASES[a] === mk);
  };
  const altsOf = new Map([...makes.keys()].map(mk => [mk, alts(mk)]));
  _csIndex = [
    ...[...makes.entries()].map(([make, n]) => ({ make, model: '', n, alts: altsOf.get(make) })),
    ...[...pairs.values()].map(({ tm, ...p }) => ({ ...p, alts: altsOf.get(p.make), ...(tm ? { trims: [...tm.entries()] } : {}) })),
  ];
  _csIndexSrc = _scopedVehicles;
  _csIndexTrims = notableTrimsShown();
  return _csIndex;
}

/* How many cars in range each row names from these years (one pass). */
function carSearchCount(rows, y) {
  const n = rows.map(() => 0);
  for (const v of _scopedVehicles) {
    if (!v.year || v.year < (y.yrMin || 0) || v.year > (y.yrMax || 9999)) continue;
    rows.forEach((e, i) => {
      if (v.make === e.make && (!e.model || canonicalModel(v.make, v.model) === e.model)
        && (!e.trim || notableTrimHitsOf(v).includes(e.trim))) n[i]++;
    });
  }
  return n;
}

/* Set the Cars filters to a make (and model) the way Filters does: the Make
 * select, then selectedModels, then the same cascade the select's change
 * listener runs. The model goes in before the cascade so a year range that
 * hides it from the list keeps it (populateModelFilter's own rule). False
 * when the make or model is not in the current scope (nothing changed). */
function carSearchSetFilter(make, model) {
  const sel = document.getElementById('live-filter-make');
  const prevMake = sel.value, prevModels = new Set(selectedModels);
  sel.value = make || '';
  if (sel.value !== (make || '')) { sel.value = prevMake; return false; }
  selectedModels.clear();
  if (model) selectedModels.add(model);
  populateModelFilter();
  if (model && !selectedModels.has(model)) {
    sel.value = prevMake;
    selectedModels = prevModels;
    populateModelFilter();
    return false;
  }
  return true;
}

/* The Years selects set to a range, as they can hold it: the closest years in
 * their list inside it (the same cars pass either way). null = no limit. */
function setYearRange(lo, hi) {
  for (const [id, want, pick] of [['live-filter-year-min', lo, Math.min], ['live-filter-year-max', hi, Math.max]]) {
    const sel = document.getElementById(id);
    const ys = want ? [...sel.options].map(o => +o.value).filter(y => y && (pick === Math.min ? y >= want : y <= want)) : [];
    sel.value = ys.length ? String(pick(...ys)) : '';
  }
}
/* The years the box itself set ("2002 tacoma"): its next pick, its clear or
 * another make's chip takes them away again. Years chosen in Filters stay. */
let _csYears = '';
function carSearchYearsNow() { return yearVal('live-filter-year-min') + '-' + yearVal('live-filter-year-max'); }
function carSearchDropYears() {
  const mine = !!_csYears && _csYears === carSearchYearsNow();
  _csYears = '';
  if (mine) setYearRange(null, null);
  return mine;
}

function carSearchLabel(make, models, trim, years) {
  if (!make) return '';
  const y = years ? years + ' ' : '';
  if (models.length === 1) return `${y}${make} ${models[0]}${trim ? ` \u00b7 ${trim}` : ''}`;
  return y + (models.length ? `${make} (${models.length} models)` : make);
}
/* The label of what the filters hold now. */
function carSearchNow() {
  return carSearchLabel(document.getElementById('live-filter-make').value, [...selectedModels], liveTrimWord(),
    yearsLabel(yearVal('live-filter-year-min'), yearVal('live-filter-year-max')));
}

/* Grow the box with its text (field-sizing where supported). */
function carSearchFit() {
  const i = document.getElementById('car-search-input');
  if (!i.offsetParent) return;
  i.style.height = 'auto';
  i.style.height = i.scrollHeight + 2 + 'px';
}

function carSearchNote(html) {
  const n = document.getElementById('car-search-note');
  n.innerHTML = html || '';
  n.hidden = !html;
}

/* Keep the box showing what the filters hold (Filters panel, week chips,
 * a pick, a link), without touching what someone is typing. */
function carSearchSync() {
  const input = document.getElementById('car-search-input');
  const make = document.getElementById('live-filter-make').value;
  const key = carSearchNow() + '\u0001' + [...selectedModels].join('\u0000');
  const typing = document.activeElement === input;
  if (key !== _csSyncKey && !typing) {
    _csSyncKey = key;
    input.value = carSearchNow();
    if (make) carSearchNote(_csLinkNote);
    _csLinkNote = '';
    carSearchFit();
  }
  document.getElementById('car-search-clear').hidden = !(input.value || make);
  if (typing && document.getElementById('car-search-suggest').style.display !== 'none') carSearchRender();
}

/* models.json on its way: ask again once it is in, if the box still shows q. */
function carSearchAgain(q) {
  const p = loadWatchNames();
  if (p && p.then) p.then(() => {
    const input = document.getElementById('car-search-input');
    if (watchNames && document.activeElement === input && input.value.trim() === q) carSearchRender();
  });
}
function carSearchRowHtml(e, i, pro) {
  const y = e.yrMin || e.yrMax ? escapeHtml(yearsLabel(e.yrMin, e.yrMax)) + ' ' : '';
  const name = e.model ? `${y}${escapeHtml(e.make)} <strong>${escapeHtml(e.model)}</strong>` : `${y}<strong>${escapeHtml(e.make)}</strong> &middot; all models`;
  return `
      <div class="compare-suggest-item" role="option" id="cs-opt-${i}" aria-selected="false" data-i="${i}">
        <span>${name}${e.trim ? ` &middot; <strong>${escapeHtml(e.trim)}</strong>` : ''}${e.every ? ' &middot; every year' : ''}</span>
        ${pro ? `<span class="csi-count">${e.n.toLocaleString()} ${e.n === 1 ? 'car' : 'cars'}</span>` : ''}
      </div>`;
}
// _csMiss: the rows on screen are not what was asked for (Enter picks none).
let _csResults = [], _csActive = -1, _csMiss = false;
function carSearchRender() {
  const input = document.getElementById('car-search-input');
  const box = document.getElementById('car-search-suggest');
  const q = input.value.trim();
  _csResults = []; _csActive = -1; _csMiss = false;
  input.removeAttribute('aria-activedescendant');
  if (!q) { carSearchHide(); return; }
  const empty = (t) => `<div class="compare-suggest-empty">${t}</div>`;
  let html;
  if (!activeZipCoords) {
    html = empty('Enter your zip above, then search the cars near you.');
  } else if (!liveLoaded || (_inv && !liveComplete && invViewPending())) {
    html = empty('Loading the cars near you&hellip;');
  } else {
    const a = carSearchAnswer(carSearchIndex(), q, { count: carSearchCount, far: (t) => intentMatch(intentNationalIndex() || [], t, 1) });
    _csResults = a.rows;
    _csMiss = !!a.asked && a.rows.length > 0 && a.rows.every(e => e.every);
    const r = effectiveRadiusMi();
    const pro = isPro();   // counts are Pro intel, as in the Make/Model lists
    if (a.yearOnly) html = empty('Now the make or model, e.g. &ldquo;2004 Xterra&rdquo;.');
    else if (!a.rows.length) html = carSearchNoneHtml(q, r, a.asked);   // THE ALERT AT THE MOMENT OF INTENT
    else {
      html = (a.miss ? intentMissHtml(a.miss, r)
        : _csMiss ? empty(`None of these from ${escapeHtml(yearsLabel(a.asked.yrMin, a.asked.yrMax))} ${r ? `within ${r}&nbsp;mi` : 'in the inventory'} right now.`) : '')
        + (a.dropped ? empty(`&ldquo;${escapeHtml(a.dropped)}&rdquo; is left out: this box finds cars by year, make and model. For a part, use the Parts tab.`) : '')
        + a.rows.map((e, i) => carSearchRowHtml(e, i, pro)).join('');
      if (a.dropped && !intentNationalIndex()) carSearchAgain(q);
    }
  }
  box.innerHTML = html;
  box.style.display = '';
  input.setAttribute('aria-expanded', 'true');
}
function carSearchHide() {
  document.getElementById('car-search-suggest').style.display = 'none';
  const input = document.getElementById('car-search-input');
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
  _csActive = -1;
}
function carSearchSetActive(i) {
  const input = document.getElementById('car-search-input');
  const items = document.querySelectorAll('#car-search-suggest .compare-suggest-item');
  if (!items.length) return;
  _csActive = (i + items.length) % items.length;
  items.forEach((el, k) => {
    el.classList.toggle('active', k === _csActive);
    el.setAttribute('aria-selected', k === _csActive ? 'true' : 'false');
  });
  input.setAttribute('aria-activedescendant', items[_csActive].id);
  items[_csActive].scrollIntoView({ block: 'nearest' });
}

function carSearchPick(e) {
  if (!e) return;
  const was = [yearVal('live-filter-year-min'), yearVal('live-filter-year-max')], had = _csYears;
  if (e.yrMin || e.yrMax || e.every) setYearRange(e.yrMin, e.yrMax); else carSearchDropYears();
  if (!carSearchSetFilter(e.make, e.model)) { setYearRange(...was); _csYears = had; return; }
  _csYears = e.yrMin || e.yrMax ? carSearchYearsNow() : '';
  const trimRow = !!(e.trim && notableTrimsShown());
  if (trimRow) setLiveTrim(e.trim);
  narrowRouteTaken();
  trackNarrow(trimRow ? 'search-trim' : 'search');
  carSearchNote('');
  carSearchHide();
  const input = document.getElementById('car-search-input');
  _csSyncKey = null;   // show the picked filter's label
  input.blur();
  renderLive();
}

function carSearchClearAll() {
  const input = document.getElementById('car-search-input');
  input.value = '';
  carSearchNote('');
  carSearchHide();
  const sel = document.getElementById('live-filter-make');
  const years = carSearchDropYears();
  if (sel.value || selectedModels.size) {
    // Filters -> Make -> "All makes", exactly (tagged: not a Filters choice).
    sel.value = '';
    sel.dispatchEvent(new CustomEvent('change', { detail: { route: 'search-clear' } }));
  } else if (years) {
    renderLive();
  } else {
    carSearchSync();
  }
  carSearchFit();
  if (matchMedia('(pointer: fine)').matches) input.focus();
}

/* A #cars= link: open the Cars tab, show what it asks for in the box, and
 * apply it once a location and the inventory around it are in (renderLive
 * calls applyCarsIntent). */
function startCarsIntent(c) {
  narrowRouteTaken();
  trackNarrow('link');
  focusedCarKey = null;
  carsIntent = c;
  const input = document.getElementById('car-search-input');
  input.value = carSearchLabel(c.make, c.model ? [c.model] : [], notableTrimsShown() ? c.trim : '', yearsLabel(c.yrMin, c.yrMax));
  // Keep the prefill until the filters actually change.
  _csSyncKey = carSearchNow() + '\u0001' + [...selectedModels].join('\u0000');
  document.getElementById('car-search-clear').hidden = false;
  carSearchNote(activeZipCoords ? '' : `Enter your zip above to see every ${escapeHtml(input.value)} near you.`);
  // Last: opening the tab can render, and so apply the link, right away.
  try { document.querySelector('.tab[data-tab="live"]').click(); } catch (e) { /* boot race */ }
  carSearchFit();
  updateZipBanner();   // the zip card names the car
}
function applyCarsIntent() {
  const c = carsIntent;
  carsIntent = null;
  const idx = carSearchIndex();
  const hit = carSearchFind(idx, c.make, c.model)
    || (c.model && carSearchFind(idx, c.make, canonicalModel(c.make, c.model)))
    || null;
  if (!hit) {
    // Nothing by that name in range: every car near the user, the box
    // prefilled so a corrected spelling is one edit away, and the watch for
    // that car when the scan has it elsewhere (THE ALERT AT THE MOMENT OF
    // INTENT, link-none).
    intentLinkNote(c);
    return;
  }
  setYearRange(c.yrMin, c.yrMax);
  _csYears = c.yrMin || c.yrMax ? carSearchYearsNow() : '';
  narrowRouteTaken();
  carSearchSetFilter(hit.make, hit.model);
  carSearchNote('');
  _csSyncKey = null;
  if (c.trim && hit.model && notableTrimsShown()) {
    // The trim as the model's notable trims spell it; any other word leaves
    // the model's cars listed, with a note.
    const want = carSearchSquash(c.trim);
    const words = new Set((hit.trims || []).map(t => t[0]));
    for (const raw of Object.keys((notableTrims && notableTrims[hit.make]) || {})) {
      if (canonicalModel(hit.make, raw) === hit.model) notableTrimWords(hit.make, raw).forEach(w => words.add(w));
    }
    const w = [...words].find(x => carSearchSquash(x) === want);
    if (w) setLiveTrim(w);
    else _csLinkNote = `No ${escapeHtml(c.trim)} trim to pick for the ${escapeHtml(hit.model)} &mdash; showing every ${escapeHtml(`${hit.make} ${hit.model}`)} near you.`;
  }
}

{
  const input = document.getElementById('car-search-input');
  const box = document.getElementById('car-search-suggest');
  input.addEventListener('input', () => {
    if (/[\r\n]/.test(input.value)) input.value = input.value.replace(/[\r\n]+/g, ' ');
    carSearchNote('');
    document.getElementById('car-search-clear').hidden = !(input.value || document.getElementById('live-filter-make').value);
    carSearchFit();
    carSearchRender();
  });
  input.addEventListener('focus', () => {
    // A box showing the current filter: select it so typing replaces it.
    if (input.value && _csSyncKey !== null
        && input.value === carSearchNow()) input.select();
    if (input.value.trim()) carSearchRender();
  });
  input.addEventListener('blur', () => setTimeout(() => { carSearchHide(); carSearchSync(); }, 150));
  input.addEventListener('keydown', (e) => {
    const open = box.style.display !== 'none';
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!open) carSearchRender();
      const pick = _csActive >= 0 ? _csResults[_csActive] : _csMiss ? null : carSearchClearMatch(_csResults);
      if (pick) carSearchPick(pick);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!open) carSearchRender();
      if (_csResults.length) { e.preventDefault(); carSearchSetActive(_csActive + (e.key === 'ArrowDown' ? 1 : (_csActive < 0 ? 0 : -1))); }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      carSearchHide();
    }
  });
  // mousedown (not click) so the blur-hide does not eat the tap (as the
  // Parts tab's part box does).
  box.addEventListener('mousedown', (e) => {
    const item = e.target.closest('.compare-suggest-item');
    if (!item) return;
    e.preventDefault();
    carSearchPick(_csResults[+item.dataset.i]);
  });
  document.getElementById('car-search-clear').addEventListener('click', carSearchClearAll);
  window.addEventListener('resize', carSearchFit);
}

/* ===== THE ALERT AT THE MOMENT OF INTENT (2026-12-13, Growth) =====
 * Owner, 12-13: "I want this to be the obvious choice for anyone looking for
 * parts or cars." The moment to offer the alert is when a visitor has said
 * what they want and the list cannot show it right now. Daily email, 7 days
 * to 12-13: 128 searches in the Cars box (127 a make or model) and the most
 * searched cars were rare ones (Civic Hybrid, Tribute). A search for a car
 * with none in range said "No car called <X> within N mi" and stopped; a
 * #cars= link to one did the same in its note. Each such moment now offers
 * the watch in one tap, for a car the scan actually has (data/models.json,
 * or the whole loaded scan): never a name we made up.
 *   search-none  the Cars search box: nothing in range matches, the scan
 *                has the car elsewhere. Rows in the suggestion box, each
 *                with a Watch button. Words no car name carries ("f150
 *                raptor", "blue f150") are left out. Also a car that is in
 *                range, but not from the years typed (intentMissHtml).
 *   link-none    a #cars= link (model pages, landed pages, AI-assistant
 *                links) to a car with none in range: the note keeps "showing
 *                every car near you" and gains the Watch button.
 *   strip-empty  the Cars watch strip over an empty list (Filters, a chip,
 *                the box, a link, a yard filter): it already offered the
 *                watch; it is now counted as this moment.
 *   parts-none   a part search with no donor car in range: the watch on the
 *                seeker's own generation (as before) and one Watch button for
 *                each other donor model that same search already accepts
 *                (pfPlan specs: the engine family's applications, catalog,
 *                platform and aftermarket groups). No new fitment (rule 3).
 * One tap makes the watch through addQuickWatch, as every other watch is
 * made (free limit, zip, radius unchanged; stored watches are never edited,
 * rule 6), then the watch toast says what this visitor gets: the apps the
 * push, the website the free email alert (falertToastPick) or the Monday
 * email, and its store link on a phone. The sentence beside the button says
 * the same before the tap (intentDeliveryHtml).
 * Counting (counts only; EVENTS_V stays 5): 'intent-ask/<path>-shown' the
 * first time a visit sees that offer, 'intent-ask/<path>-used' the first
 * time a visit taps it, each once a visit per path (onceThisVisit), with
 * the platform as every event carries it. */
var _intentRows = [];        // search-none rows on screen
var _intentLink = null;      // link-none: the car the note offers
var _intentNat = null, _intentNatOf = null;
function intentCount(path, what) {
  if (!onceThisVisit('ys_intent_' + path + '_' + what)) return;
  try { sendEvent('intent-ask/' + path + '-' + what); } catch (e) { /* analytics must never break the app */ }
}
/* Every make + model in the scan (models.json until the whole scan is in),
 * as carSearchMatch entries, the names canonical as the Cars lists hold
 * them. null while nothing is known yet (models.json is then asked for). */
function intentNationalIndex() {
  if (!watchNames && !liveComplete) loadWatchNames();
  const src = watchNameIndex();
  if (!src || !Object.keys(src).length || (!watchNames && !liveComplete)) return null;
  if (_intentNat && _intentNatOf === src) return _intentNat;
  const makes = new Map(), pairs = new Map();
  for (const [make, models] of Object.entries(src)) {
    if (!make || JUNK_MAKES.has(make.toLowerCase())) continue;
    for (const [raw, n] of Object.entries(models || {})) {
      makes.set(make, (makes.get(make) || 0) + (+n || 0));
      if (!raw || isNoPickModel(make, raw)) continue;
      const model = canonicalModel(make, raw);
      const k = make + '\u0000' + model;
      const p = pairs.get(k);
      if (p) p.n += +n || 0; else pairs.set(k, { make, model, n: +n || 0 });
    }
  }
  const alts = (mk) => { const own = carSearchSquash(mk); return Object.keys(MAKE_ALIASES).filter(a => a !== own && MAKE_ALIASES[a] === mk); };
  _intentNat = [
    ...[...makes.entries()].map(([make, n]) => ({ make, model: '', n, alts: alts(make) })),
    ...[...pairs.values()].map(p => ({ ...p, alts: alts(p.make) })),
  ];
  _intentNatOf = src;
  return _intentNat;
}
/** Pure: is `text` this row's name, or the first whole words of it? ("silverado"
 * of "Silverado 1500", with or without the make; never "front" of "Frontier".) */
function intentNames(e, text) {
  if (e.tier === 0) return true;
  const sq = carSearchSquash, qs = sq(text);
  let start = '';
  const starts = String(e.model || '').split(/[^a-z0-9]+/i).filter(Boolean).map(w => (start += sq(w)));
  return ['', sq(e.make), ...(e.alts || [])].some(h => starts.some(s => h + s === qs));
}
/** Pure: the cars a search names in `idx` (carSearchMatch entries): the whole
 * text first, then the longest part of it that names one, so "f150 raptor"
 * and "blue f150" find the F-150 (of two parts as long, the closer name).
 * -> { rows (at most `limit`), dropped (the words left out) }. */
function intentMatch(idx, q, limit = 3) {
  const words = String(q || '').trim().split(/\s+/).filter(Boolean).slice(0, 8);
  for (let k = words.length; k >= 1; k--) {
    let best = null;
    for (let i = 0; i + k <= words.length; i++) {
      const part = words.slice(i, i + k).join(' ');
      let rows = carSearchMatch(idx, part, limit);
      // Cut back, a part must be a name by itself, not the start of a word.
      if (k < words.length) rows = carSearchSquash(part).length < 2 ? [] : rows.filter(e => intentNames(e, part));
      if (rows.length && !(best && best.rows[0].tier <= rows[0].tier)) best = { rows, dropped: [...words.slice(0, i), ...words.slice(i + k)].join(' ') };
    }
    if (best) return best;
  }
  return { rows: [], dropped: '' };
}
/** What the visitor gets from the watch, said before the tap. oneModel:
 * the watch is one model (the free email alert covers one car). */
function intentDeliveryHtml(r, oneModel) {
  const where = r ? ` within ${r}&nbsp;mi` : (isPro() ? ' anywhere' : ' near you');
  if (isPro()) return `Get alerted when one lands${where}.`;
  if (IS_NATIVE) return `Get pinged when one lands${where}.`;
  if (oneModel && falertAskOpen() && loadWatchlist().length < FREE_WATCH_LIMIT) {
    return `Watch it free, and get a free email when one is set out within ${r ? Math.min(r, FREE_EMAIL_ALERT_RADIUS_MI) : FREE_EMAIL_ALERT_RADIUS_MI}&nbsp;mi.`;
  }
  return `Watch it free: new ones show in Alerts${hasRecapChannel() ? ' and your Monday email' : ''}.`;
}
function intentCarLabel(c) {
  return `${yearsLabel(c.yrMin, c.yrMax)} ${c.make} ${c.model || ''}`.trim();
}
function intentCarHtml(c) {
  const y = yearsLabel(c.yrMin, c.yrMax);
  return `<span class="intent-car">${y ? escapeHtml(y) + ' ' : ''}${escapeHtml(c.make)}${c.model ? ` <strong>${escapeHtml(c.model)}</strong>` : ' &middot; all models'}</span>`;
}
function intentWatchedHtml() { return `<span class="intent-watching">${ICON.check} Watching</span>`; }
function intentButtonHtml(c, i) {
  return hasWatchFor(c.make, c.model || '', c.yrMin, c.yrMax) ? intentWatchedHtml()
    : `<button type="button" class="btn btn-primary btn-sm intent-watch" data-i="${i}" aria-label="Watch for a ${escapeHtml(intentCarLabel(c))}">Watch</button>`;
}
/** The search box's answer when the one car asked for is in range, but not
 * from those years ("2002 tacoma"): said plainly, with the watch for them.
 * The car in every year follows as an ordinary row. */
function intentMissHtml(c, r) {
  _intentRows = [c];
  intentCount('search-none', 'shown');
  return `<div class="intent-ask cs-intent" role="group" aria-label="Watch for a car not near you">
      <p class="intent-line">No <strong>${escapeHtml(intentCarLabel(c))}</strong> ${r ? `within ${r}&nbsp;mi` : 'in the inventory'} right now. ${intentDeliveryHtml(r, !!c.model)}</p>
      <div class="intent-row">${intentCarHtml(c)}${intentButtonHtml(c, 0)}</div>
    </div>`;
}
/** The search box's answer when nothing in range matches q (asked: the years
 * read in it with the rest of the text, or null). */
function carSearchNoneHtml(q, r, asked) {
  _intentRows = [];
  const plain = `<div class="compare-suggest-empty">No car called &ldquo;${escapeHtml(q)}&rdquo; ${r ? `within ${r}&nbsp;mi` : 'in the inventory'} right now. This box finds cars by year, make and model, e.g. &ldquo;2004 Xterra&rdquo;. Looking for a part? Use the Parts tab.</div>`;
  const idx = intentNationalIndex();
  if (!idx) { carSearchAgain(q); return plain; }
  const m = intentMatch(idx, asked ? asked.rest : q);
  // A car that IS in range is never offered as "none here" (text cut back to
  // "forester" from "forester xt" when Foresters are near but no XT).
  const local = carSearchIndex();
  const away = m.rows.filter(e => !carSearchFind(local, e.make, e.model));
  // Text cut back to a name that IS in range ("civic zzqx" -> Civic): the
  // car they meant is near, so no near-namesake (Civic Del Sol) is offered.
  if (!away.length || (m.dropped && away.length < m.rows.length)) return plain;
  _intentRows = away.map(e => ({ make: e.make, model: e.model || '', yrMin: asked ? asked.yrMin : null, yrMax: asked ? asked.yrMax : null }));
  const one = _intentRows.length === 1 ? _intentRows[0] : null;
  const head = one
    ? `No <strong>${escapeHtml(intentCarLabel(one))}</strong> ${r ? `within ${r}&nbsp;mi` : 'near you'} right now.`
    : `None of these ${r ? `within ${r}&nbsp;mi` : 'near you'} right now.`;
  const dropped = m.dropped ? ` <span class="intent-dropped">(&ldquo;${escapeHtml(m.dropped)}&rdquo; is not a model name: the watch covers every one.)</span>` : '';
  const rows = _intentRows.map((c, i) => `<div class="intent-row">${intentCarHtml(c)}${intentButtonHtml(c, i)}</div>`).join('');
  intentCount('search-none', 'shown');
  return `<div class="intent-ask cs-intent" role="group" aria-label="Watch for a car not near you">
      <p class="intent-line">${head} ${intentDeliveryHtml(r, _intentRows.some(c => c.model))}${dropped}</p>
      ${rows}
    </div>`;
}
/** One tap: the watch, then the toast (what the visitor gets). */
function intentWatch(c, path, retry) {
  intentCount(path, 'used');
  const label = intentCarLabel(c);
  const res = addQuickWatch(c.make, c.model || '', c.yrMin || null, c.yrMax || null, 'intent-' + path);
  if (res === 'added') { renderAlerts(); checkAndNotify(); showWatchToast(label); }
  else if (res === 'exists') showWatchToast(label, { manage: true });
  else if (res === 'limit') openUpgradeSheet('watch-limit');
  else if (res === 'no-zip') askZipForWatch(label, retry);
  return res;
}
/** link-none: the note under the box for a #cars= car with none in range. */
function intentLinkNoteHtml(c, r) {
  const asked = `${c.make} ${c.model}`.trim();
  const base = `No ${escapeHtml(asked)} ${r ? `within ${r}&nbsp;mi` : 'in the inventory'} right now &mdash; showing every car near you.`;
  _intentLink = null;
  const idx = intentNationalIndex();
  if (!idx) return null;   // not known yet
  const hit = carSearchFind(idx, c.make, c.model) || (c.model && carSearchFind(idx, c.make, canonicalModel(c.make, c.model)));
  if (!hit) return base;
  _intentLink = { make: hit.make, model: hit.model || '', yrMin: c.yrMin || null, yrMax: c.yrMax || null };
  intentCount('link-none', 'shown');
  return `<span class="intent-ask intent-link">${base} ${intentDeliveryHtml(r, !!_intentLink.model)} ${intentButtonHtml(_intentLink, 0)}</span>`;
}
function intentLinkNote(c) {
  const r = effectiveRadiusMi();
  const html = intentLinkNoteHtml(c, r);
  if (html != null) { carSearchNote(html); return; }
  carSearchNote(`No ${escapeHtml(`${c.make} ${c.model}`.trim())} ${r ? `within ${r}&nbsp;mi` : 'in the inventory'} right now &mdash; showing every car near you.`);
  const note = document.getElementById('car-search-note');
  const shown = note.innerHTML;
  const p = loadWatchNames();
  if (p && p.then) p.then(() => {
    if (!watchNames || note.innerHTML !== shown) return;   // the note moved on
    const h = intentLinkNoteHtml(c, r);
    if (h != null) carSearchNote(h);
  });
}
{
  const box = document.getElementById('car-search-suggest');
  // mousedown would blur the box and hide it before the click lands.
  box.addEventListener('mousedown', (e) => { if (e.target.closest('.intent-watch')) e.preventDefault(); });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.intent-watch');
    if (!b) return;
    e.preventDefault();
    const c = _intentRows[+b.dataset.i];
    if (!c) return;
    const res = intentWatch(c, 'search-none', () => intentWatch(c, 'search-none'));
    if (res === 'added' || res === 'exists') b.outerHTML = intentWatchedHtml();
  });
  document.getElementById('car-search-note').addEventListener('click', (e) => {
    const b = e.target.closest('.intent-watch');
    if (!b || !_intentLink) return;
    e.preventDefault();
    const c = _intentLink;
    const res = intentWatch(c, 'link-none', () => intentWatch(c, 'link-none'));
    if (res === 'added' || res === 'exists') b.outerHTML = intentWatchedHtml();
  });
  // strip-empty: a tap on the strip's watch or email button over an empty list.
  document.getElementById('live-grid').addEventListener('click', (e) => {
    if (e.target.closest('.watch-strip.strip-empty .btn-primary, .watch-strip.strip-empty .strip-just-watch')) intentCount('strip-empty', 'used');
  }, true);
  // parts-none: a tap on a watch in the empty part search.
  document.getElementById('pf-results').addEventListener('click', (e) => {
    if (e.target.closest('.pf-none-ask .pf-watch-btn')) intentCount('parts-none', 'used');
    const b = e.target.closest('.pf-donor-watch');
    if (!b) return;
    e.preventDefault();
    const c = { make: b.dataset.make, model: b.dataset.model, yrMin: +b.dataset.ymin || null, yrMax: +b.dataset.ymax || null };
    const res = intentWatch(c, 'parts-none', () => intentWatch(c, 'parts-none'));
    if (res === 'added' || res === 'exists') b.outerHTML = intentWatchedHtml();
  }, true);
}
/** Pure: the donor models of an empty part search worth a Watch button:
 * specs (pfPlan's {make, model, yrMin, yrMax, tier}) less the seeker's own
 * model (its own button is above), one row per model with its year
 * windows joined where they touch, Verified first, then the most years.
 * -> [{make, model, yrMin, yrMax, tier}] (at most `limit`), and how many
 * more there were. */
function pfDonorWatchList(specs, s, limit = 4) {
  const own = (sp) => canonicalMake(sp.make) === canonicalMake(s.make) && carSearchSquash(sp.model) === carSearchSquash(s.model);
  const by = new Map();
  for (const sp of specs || []) {
    if (!sp || !sp.make || !sp.model || own(sp)) continue;
    const k = canonicalMake(sp.make) + '\u0000' + sp.model;
    const list = by.get(k) || [];
    list.push({ make: canonicalMake(sp.make), model: sp.model, yrMin: sp.yrMin, yrMax: sp.yrMax, tier: sp.tier });
    by.set(k, list);
  }
  const out = [];
  for (const list of by.values()) {
    list.sort((a, b) => a.yrMin - b.yrMin);
    let cur = null;
    for (const w of list) {
      if (cur && w.yrMin <= cur.yrMax + 1) {
        cur.yrMax = Math.max(cur.yrMax, w.yrMax);
        if (w.tier === 'verified') cur.tier = 'verified';
      } else { cur = { ...w }; out.push(cur); }
    }
  }
  out.sort((a, b) => ((a.tier === 'verified' ? 0 : 1) - (b.tier === 'verified' ? 0 : 1))
    || ((b.yrMax - b.yrMin) - (a.yrMax - a.yrMin)) || `${a.make} ${a.model}`.localeCompare(`${b.make} ${b.model}`) || a.yrMin - b.yrMin);
  return { rows: out.slice(0, limit), more: Math.max(0, out.length - limit) };
}
/** parts-none: the own-generation watch (pfWatchHtml) and the donor rows. */
function pfNoneAskHtml(s, specs, radius) {
  const own = pfWatchHtml(s);
  const d = pfDonorWatchList(specs, s);
  if (!own && !d.rows.length) return '';
  intentCount('parts-none', 'shown');
  // Hub review (2026-12-14): each donor row says how sure the fit is, as
  // the result rows do (pfTierChip): a Likely row is never an unqualified
  // donor (rule 3). specs carry 'verified' | 'likely' only.
  const tierNote = (c) => (c.tier === 'verified'
    ? '<span class="intent-tier is-verified">Verified fit</span>'
    : '<span class="intent-tier">Likely fit &mdash; check the part number</span>');
  const rows = d.rows.map(c => `<div class="intent-row"><span class="intent-car">${escapeHtml(yearsLabel(c.yrMin, c.yrMax))} ${escapeHtml(c.make)} <strong>${escapeHtml(c.model)}</strong>${tierNote(c)}</span>${hasWatchFor(c.make, c.model) ? intentWatchedHtml()
    : `<button type="button" class="btn btn-line btn-sm pf-donor-watch" data-make="${escapeHtml(c.make)}" data-model="${escapeHtml(c.model)}" data-ymin="${c.yrMin}" data-ymax="${c.yrMax}" aria-label="Watch for a ${escapeHtml(`${yearsLabel(c.yrMin, c.yrMax)} ${c.make} ${c.model}`)}">Watch</button>`}</div>`).join('');
  const donors = d.rows.length ? `<div class="intent-ask pf-donor-ask"><p class="intent-line">Other donor model${d.rows.length + d.more === 1 ? '' : 's'} for this part, none ${radius ? `within ${radius}&nbsp;mi` : 'in range'} right now. ${intentDeliveryHtml(radius, true)}</p>${rows}${d.more ? `<p class="intent-more">and ${d.more} more donor model${d.more === 1 ? '' : 's'}.</p>` : ''}</div>` : '';
  return `<div class="pf-none-ask">${own}${donors}</div>`;
}
document.getElementById('live-filter-year-min').addEventListener('change', () => {
  // Keep the range sane: from > to snaps "to" up to match.
  const lo = document.getElementById('live-filter-year-min');
  const hi = document.getElementById('live-filter-year-max');
  if (lo.value && hi.value && +lo.value > +hi.value) hi.value = lo.value;
  renderLive();
});
document.getElementById('live-filter-year-max').addEventListener('change', () => {
  const lo = document.getElementById('live-filter-year-min');
  const hi = document.getElementById('live-filter-year-max');
  if (lo.value && hi.value && +hi.value < +lo.value) lo.value = hi.value;
  renderLive();
});
document.getElementById('live-filter-location').addEventListener('change', () => { liveWeekOnly = false; renderLive(); });
let _lastFreeSort = (() => {
  const s = localStorage.getItem('jh_sort');
  return (s && !PRO_SORTS.has(s)) ? s : FREE_DEFAULT_SORT;
})();
document.getElementById('live-sort').addEventListener('change', e => {
  const val = e.target.value;
  if (PRO_SORTS.has(val) && !isPro()) {
    e.target.value = _lastFreeSort;   // snap back, pitch honestly
    openUpgradeSheet('sort-' + val);
    return;
  }
  if (!PRO_SORTS.has(val)) _lastFreeSort = val;
  localStorage.setItem('jh_sort', val);   // explicit choice, remembered
  renderLive();
});
// The old spotted-part filter is the Parts tab's browse mode now — the
// drawer keeps only this pointer for anyone who comes looking for it here.
document.getElementById('live-parts-pointer').addEventListener('click', () => {
  document.querySelector(".tab[data-tab='parts']").click();
});
document.getElementById('live-zip').addEventListener('input', e => {
  const val = e.target.value.trim();
  if (val === '') {
    // Cleared on purpose: forget the stored zip too, or it quietly comes
    // back on the next launch while the field shows nothing.
    localStorage.removeItem('jh_zip');
    activeZipCoords = null;
    _tempPlace = null;   // a link's place on screen goes too: nothing to go back to
    updateZipBanner();
    renderLive();
    return;
  }
  if (normalizePostal(val)) setZipCenter(val);   // partial zips: wait, don't re-render per keystroke
});
document.getElementById('live-radius').addEventListener('change', () => {
  const sel = document.getElementById('live-radius');
  // Widths beyond the free cap ("any distance" and 500 mi) are Pro only.
  // Snap free users back to their previous radius and pitch the upgrade.
  if (!isPro() && (sel.value === '' || parseFloat(sel.value) > FREE_MAX_RADIUS_MI)) {
    const trigger = sel.value === '' ? 'radius-any-distance' : 'radius-' + sel.value + 'mi';
    const prev = localStorage.getItem('jh_radius');
    sel.value = prev && prev !== '' && parseFloat(prev) <= FREE_MAX_RADIUS_MI
      ? prev : String(FREE_MAX_RADIUS_MI);
    openUpgradeSheet(trigger);
    return;
  }
  localStorage.setItem('jh_radius', sel.value);
  renderLive();
});
// Restore saved zip/radius/GPS center across visits
applyPostalInputs();
(() => {
  const savedZip = localStorage.getItem('jh_zip') || '';
  let savedRadius = localStorage.getItem('jh_radius');
  // The widest numeric tier is 500 mi now; migrate any older saved value down.
  if (savedRadius !== null && parseInt(savedRadius, 10) > 500) {
    savedRadius = '500';
    localStorage.setItem('jh_radius', savedRadius);
  }
  // Pro-only widths ('' = any distance, 500 mi) migrate down to the widest
  // free radius for free users.
  if (savedRadius !== null && !isPro()
      && (savedRadius === '' || parseInt(savedRadius, 10) > FREE_MAX_RADIUS_MI)) {
    savedRadius = String(FREE_MAX_RADIUS_MI);
    localStorage.setItem('jh_radius', savedRadius);
  }
  if (savedRadius !== null) document.getElementById('live-radius').value = savedRadius;
  if (savedZip) {
    document.getElementById('live-zip').value = savedZip;
    setZipCenter(savedZip, true);
  } else {
    const gps = localStorage.getItem('jh_gps');
    if (gps) {
      try {
        activeZipCoords = JSON.parse(gps);
        document.getElementById('live-zip').placeholder = 'Near me';
      } catch (e) { localStorage.removeItem('jh_gps'); }
    }
  }
})();
updateFilterAvailability();   // filters stay disabled until a location exists
/* Yards are re-scanned automatically every ~4 hours; this button re-checks
 * for a newer published scan (no-cache fetch + background revalidate). */
document.getElementById('live-refresh-btn').addEventListener('click', async () => {
  const btn = document.getElementById('live-refresh-btn');
  const prev = liveScrapedAt;
  btn.disabled = true;
  const orig = btn.innerHTML;
  btn.innerHTML = 'Checking&hellip;';
  // quiet:false — the user explicitly asked; render whatever arrives.
  try { await loadLiveInventory({ quiet: false }); } catch (e) { /* handled inside */ }
  btn.disabled = false;
  btn.innerHTML = orig;
  if (liveScrapedAt && liveScrapedAt !== prev) return; // new data rendered
  let age = '';
  const ts = Date.parse(liveScrapedAt || '');
  if (ts) {
    const hrs = Math.max(0, Math.round((Date.now() - ts) / 3600000));
    age = hrs < 1 ? ' Last scan: under an hour ago.'
      : hrs < 48 ? ` Last scan: ${hrs}h ago.`
      : ` Last scan: ${Math.round(hrs / 24)} days ago.`;
  }
  alert("You\u2019re already seeing the latest scan. Yards are re-scanned automatically about every 4 hours." + age);
});
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-copy-vin');
  if (!btn || !btn.dataset.vin) return;
  e.preventDefault();
  navigator.clipboard.writeText(btn.dataset.vin).then(() => {
    btn.innerHTML = ICON.check;
    btn.classList.add('copied');
    setTimeout(() => { btn.innerHTML = ICON.copy; btn.classList.remove('copied'); }, 1200);
  }).catch(() => {});
});

/* ===== YARDS DIRECTORY ===== */
/* Built entirely from the live inventory (yard rows + per-yard lifespan from
 * the history DB). Free-tier friendly by design: counts and freshness only,
 * no part values anywhere on this tab. */
/* Chain-published tool rules (researched from each chain's official yard-rules
 * page, Oct 2026). Chain policy, not location gospel — franchises vary, so the
 * UI always carries a "confirm at the gate" tooltip. Every chain bans torches
 * and jacks; the useful differences are cutting tools. */
const CHAIN_TOOL_POLICY = [
  [/^pick[\s-]*n[\s-]*pull/i, 'Hand & battery tools \u2014 NO sawzalls/body saws'],
  [/pick your part/i, 'Cordless tools incl. sawzall OK \u2014 no grinders or gas tools'],
  [/^pull[\s-]*a[\s-]*part/i, 'Battery tools & small generators OK \u2014 no grinders'],
  [/^tear[\s-]*a[\s-]*part/i, 'Hand & battery tools \u2014 NO sawzalls; compressors OK'],
  [/^fenix[\s-]*u[\s-]*pull/i, 'Battery tools incl. sawzall OK \u2014 no grinders/cutting wheels'],
  [/wrench[\s-]*a[\s-]*part/i, 'Hand & battery tools incl. sawzall OK \u2014 no grinders'],
  [/^harry'?s[\s-]*u[\s-]*pull/i, 'Hand tools only \u2014 NO sawzalls or grinders'],
];

/* Same slug rule as the public yard pages (backend/site-proxy/src/share.js). */
function yardSlug(name) {
  return String(name || '').toLowerCase().replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function chainToolPolicy(location) {
  const hit = CHAIN_TOOL_POLICY.find(c => c[0].test(location));
  return hit ? hit[1] : 'Tool rules unpublished \u2014 call before bringing power tools';
}

const CHAIN_PRICE_PAGES = [
  [/^pick[\s-]*n[\s-]*pull/i, 'https://www.picknpull.com/part-pricing', 'Pick-n-Pull'],
  [/^pull[\s-]*a[\s-]*part/i, 'https://www.pullapart.com/used-auto-parts/parts-pricing/', 'Pull-A-Part'],
  [/^tear[\s-]*a[\s-]*part/i, 'https://tearapart.com/price-list/', 'Tear-A-Part'],
  [/pic[\s-]*a[\s-]*part/i, 'https://utpap.com/ogden-prices/', 'Utah Pic-A-Part'],
  // Wrench-A-Part publishes per-location lists; every page carries the same
  // location picker, so the Austin URL works as the chain-wide entry point.
  [/wrench[\s-]*a[\s-]*part/i, 'https://wrenchapart.com/austin-price-list', 'Wrench-A-Part'],
  [/^u[\s-]*pull[\s-]*r/i, 'https://upullrparts.com/part-pricing/', 'U-Pull-R Parts'],
  [/^fenix[\s-]*u[\s-]*pull/i, 'https://fenixupull.com/parts-prices/', 'Fenix U-Pull'],
  [/^harry'?s[\s-]*u[\s-]*pull/i, 'https://wegotused.com/price-list/', "Harry's U-Pull-It"],
  // Joliet's Wix price page only embeds a handful of "popular" prices
  // server-side, so it's link-only (no structured list to parse).
  [/^joliet u[\s-]*pull[\s-]*it/i, 'https://www.jolietupullit.com/auto-part-prices', 'Joliet U-Pull-It'],
  // Go Pull-It's chain list renders client-side only — link-only too.
  [/^go pull[\s-]*it/i, 'https://gopullit.com/parts-price-list/', 'Go Pull-It'],
  [/^195 used auto parts/i, 'https://www.195usedautoparts.com/Home/PartPrices', '195 Used Auto Parts'],
  // The independent San Antonio yard (picknpullsa.com) — NOT picknpull.com.
  [/^san antonio pick[\s-]*n[\s-]*pull/i, 'https://www.picknpullsa.com/price-list', 'San Antonio Pick-N-Pull'],
  // LKQ Pick Your Part publishes prices per location inside its site/app with
  // no stable public price-list URL, so those yards get no link.
];

/* ===== PER-CAR YARD-SITE LINKS (free feature) =====
 * Every car card links to the yard's own site, best-available first:
 *   tier 1 — the exact car's page (photos!): Wrench-A-Part family, Fenix,
 *            Go Pull-It. Verified against live stock/VINs 2026-10.
 *   tier 2 — the yard site's search, pre-filtered to this make/model:
 *            Pick-A-Part VA (path-based), Rupert's (query params). Both
 *            server-rendered GETs, verified 2026-10.
 *   tier 3 — the yard's inventory page (generated map below) so every card
 *            links somewhere sensible.
 *
 * BUSINESS DECISION — Pick-n-Pull: Row52 hosts per-car pages for PnP yards,
 * but Row52 is a direct competitor to this app. PnP deliberately stays tier 3
 * on picknpull.com. Do not "helpfully" add Row52 links.
 * Harry's is tier 3 only: their stock ids get recycled and there are no
 * per-car photos, so a per-car link would routinely show the wrong car. */
/* GEN:YARD_INVENTORY_PAGES:BEGIN (gen_yard_site_links.py) */
const YARD_INVENTORY_PAGES = [
  [/^ez pull n pay - atlanta$/i, 'https://app.autorecycler.io/inventory/ez-pull-n-pay-atlanta'],
  [/^ez pull n pay - stockbridge$/i, 'https://app.autorecycler.io/inventory/ez-pull-n-pay-stockbridge'],
  [/^ez pull n pay - warner robins$/i, 'https://app.autorecycler.io/inventory/ez-pull-n-pay-warner-robins'],
  [/^ez pull n pay - columbus$/i, 'https://app.autorecycler.io/inventory/ez-pull-n-pay-columbus'],
  [/^ez pull n pay - montgomery$/i, 'https://app.autorecycler.io/inventory/ez-pull-n-pay-montgomery'],
  [/^ez pull n pay - decatur$/i, 'https://app.autorecycler.io/inventory/ez-pull-n-pay-decatur'],
  [/^ez pull n pay - birmingham$/i, 'https://app.autorecycler.io/inventory/ez-pull-n-pay-birmingham'],
  [/^foss u-pull-it - winston-salem$/i, 'https://app.autorecycler.io/inventory/foss-winston-salem'],
  [/^foss u-pull-it - jacksonville$/i, 'https://app.autorecycler.io/inventory/foss-jacksonville'],
  [/^foss u-pull-it - la grange$/i, 'https://app.autorecycler.io/inventory/foss-la-grange'],
  [/^foss u-pull-it - chesapeake$/i, 'https://app.autorecycler.io/inventory/foss-recycling'],
  [/^foss u-pull-it - wilson$/i, 'https://app.autorecycler.io/inventory/foss-wilson'],
  [/^foss u-pull-it - havelock$/i, 'https://app.autorecycler.io/inventory/foss-havelock'],
  [/^uapi - north shreveport$/i, 'https://app.autorecycler.io/inventory/uapi'],
  [/^uapi - south shreveport$/i, 'https://app.autorecycler.io/inventory/uapi-south-shreveport'],
  [/^uapi - bossier city$/i, 'https://app.autorecycler.io/inventory/uapi-bossier-city'],
  [/^uapi - monroe$/i, 'https://app.autorecycler.io/inventory/uapi-monroe'],
  [/^uapi - alexandria$/i, 'https://app.autorecycler.io/inventory/uapi-alexandria'],
  [/^uapi - texarkana$/i, 'https://app.autorecycler.io/inventory/uapi-texarkana'],
  [/^auto parts u pull - shelby$/i, 'https://app.autorecycler.io/inventory/auto-parts-u-pull-shelby-nc'],
  [/^auto parts u pull - lincolnton$/i, 'https://app.autorecycler.io/inventory/auto-parts-u-pull-nc'],
  [/^l and l u-pull auto parts$/i, 'https://app.autorecycler.io/inventory/l-and-l-u-pull'],
  [/^a & a auto recycling$/i, 'https://app.autorecycler.io/inventory/a-a-auto-recycling'],
  [/^samson auto salvage$/i, 'https://app.autorecycler.io/inventory/samson-auto-salvage'],
  [/^rg pick-a-part - anthony$/i, 'https://app.autorecycler.io/inventory/rg-pick-a-part-anthony-tx'],
  [/^youngstown u-pull-it$/i, 'https://app.autorecycler.io/inventory/youngstown-u-pull-it-youngstown-oh'],
  [/^roberts parts-u-pick - moffett$/i, 'https://app.autorecycler.io/inventory/roberts-parts-u-pick-moffett-ok'],
  [/^baughman's u-pull-it - york$/i, 'https://app.autorecycler.io/inventory/baughmans-u-pull-it-york-pa'],
  [/^a-1 crashed cars u-pull-it - south sioux city$/i, 'https://app.autorecycler.io/inventory/a-1-crashed-cars-south-sioux-city-ne'],
  [/^eichelberger's u-pull-it - spring grove$/i, 'https://app.autorecycler.io/inventory/eichelbergers-u-pull-it-spring-grove'],
  [/^u pull auto parts - pocatello$/i, 'https://app.autorecycler.io/inventory/u-pull-auto-parts-pocatello-id'],
  [/^h and h salvage - amarillo$/i, 'https://app.autorecycler.io/inventory/h-and-h-salvage-amarillo-tx'],
  [/^cash-n-carry pull-your-part - savannah$/i, 'https://app.autorecycler.io/inventory/cash-n-carry-pull-your-part-savannah-ga'],
  [/^milliron auto parts - mansfield$/i, 'https://app.autorecycler.io/inventory/milliron-auto-parts-mansfield-oh'],
  [/^smith auto self serve - pawnee city$/i, 'https://app.autorecycler.io/inventory/smith-auto-inc-self-serve-pawnee-city-ne'],
  [/^grandpa john's pick & pull - green bay$/i, 'https://app.autorecycler.io/inventory/grandpa-johns-pick-and-pull-green-bay-wi'],
  [/^parts you pull - amite$/i, 'https://app.autorecycler.io/inventory/parts-you-pull-amite-la'],
  [/^colorado auto & parts - englewood$/i, 'https://app.autorecycler.io/inventory/colorado-auto-and-parts-englewood-co'],
  [/^aero auto salvage - shreveport$/i, 'https://app.autorecycler.io/inventory/aero-auto-parts-llc-shreveport-la'],
  [/^paul's auto yard - westville$/i, 'https://app.autorecycler.io/inventory/pauls-auto-yard-westville-in'],
  [/^paul's auto yard - lake station$/i, 'https://app.autorecycler.io/inventory/pauls-auto-yard-lake-station-in'],
  [/^paul's auto yard - merrillville$/i, 'https://app.autorecycler.io/inventory/pauls-auto-yard-merrillville'],
  [/^paul's auto yard - demotte$/i, 'https://app.autorecycler.io/inventory/pauls-auto-yard-demotte'],
  [/^pick your part - huntsville$/i, 'https://www.pyp.com/yard-inventory/6942-stringfield-rd-nw'],
  [/^pick your part - anaheim$/i, 'https://www.pyp.com/yard-inventory/1235-s-beach-boulevard'],
  [/^pick your part - bakersfield$/i, 'https://www.pyp.com/yard-inventory/5311-s-union-avenue'],
  [/^pick your part - chula vista$/i, 'https://www.pyp.com/yard-inventory/880-energy-way'],
  [/^pick your part - fontana$/i, 'https://www.pyp.com/yard-inventory/15228-boyle-avenue'],
  [/^pick your part - hesperia$/i, 'https://www.pyp.com/yard-inventory/11399-santa-fe-ave-east'],
  [/^pick your part - monrovia$/i, 'https://www.pyp.com/yard-inventory/3333-peck-road'],
  [/^pick your part - oceanside$/i, 'https://www.pyp.com/yard-inventory/1286-pick-your-part-oceanside'],
  [/^pick your part - ontario$/i, 'https://www.pyp.com/yard-inventory/2025-s-milliken-ave'],
  [/^pick your part - rialto$/i, 'https://www.pyp.com/yard-inventory/221-e-santa-ana-avenue'],
  [/^pick your part - riverside$/i, 'https://www.pyp.com/yard-inventory/3760-pyrite-street'],
  [/^pick your part - san bernardino$/i, 'https://www.pyp.com/yard-inventory/434-e-sixth-street'],
  [/^pick your part - santa fe springs$/i, 'https://www.pyp.com/yard-inventory/13780-imperial-highway'],
  [/^pick your part - sun valley$/i, 'https://www.pyp.com/yard-inventory/11201-pendleton-street'],
  [/^pick your part - victorville$/i, 'https://www.pyp.com/yard-inventory/17229-gas-line-road'],
  [/^pick your part - help yourself$/i, 'https://www.pyp.com/yard-inventory/1232-blinn-avenue'],
  [/^pick your part - aurora$/i, 'https://www.pyp.com/yard-inventory/11602-e-33rd-avenue'],
  [/^pick your part - denver 52nd ave$/i, 'https://www.pyp.com/yard-inventory/1355-w-52nd-ave'],
  [/^pick your part - bradenton$/i, 'https://www.pyp.com/yard-inventory/1880-63rd-avenue-east'],
  [/^pick your part - clearwater$/i, 'https://www.pyp.com/yard-inventory/12501-40th-street-north'],
  [/^pick your part - daytona$/i, 'https://www.pyp.com/yard-inventory/3157-w-intl-speedway-blvd'],
  [/^pick your part - gainesville$/i, 'https://www.pyp.com/yard-inventory/8910-northwest-13th-street'],
  [/^pick your part - largo$/i, 'https://www.pyp.com/yard-inventory/11900-starkey-road'],
  [/^pick your part - orlando$/i, 'https://www.pyp.com/yard-inventory/9205-e-colonial-drive'],
  [/^pick your part - tampa$/i, 'https://www.pyp.com/yard-inventory/5109-causeway-boulevard'],
  [/^pick your part - west palm beach$/i, 'https://www.pyp.com/yard-inventory/451-benoist-farms-road'],
  [/^pick your part - fayetteville$/i, 'https://www.pyp.com/yard-inventory/155-roberts-road'],
  [/^pick your part - savannah$/i, 'https://www.pyp.com/yard-inventory/1321-us-hwy-80-west'],
  [/^pick your part - blue island$/i, 'https://www.pyp.com/yard-inventory/2247-141st-street'],
  [/^pick your part - chicago north$/i, 'https://www.pyp.com/yard-inventory/4555-w-north-avenue'],
  [/^pick your part - chicago south$/i, 'https://www.pyp.com/yard-inventory/3130-s-st-louis-ave'],
  [/^pick your part - rockford$/i, 'https://www.pyp.com/yard-inventory/601-harrison-avenue'],
  [/^pick your part - east st\. louis$/i, 'https://www.pyp.com/yard-inventory/6111-bunkum-rd'],
  [/^pick your part - fort wayne$/i, 'https://www.pyp.com/yard-inventory/4820-moeller-road'],
  [/^pick your part - south bend$/i, 'https://www.pyp.com/yard-inventory/1602-s-lafayette-boulevard'],
  [/^pick your part - wichita$/i, 'https://www.pyp.com/yard-inventory/700-e-21st-street-n'],
  [/^pick your part - erdman$/i, 'https://www.pyp.com/yard-inventory/6201-erdman-avenue'],
  [/^pick your part - hawkins point$/i, 'https://www.pyp.com/yard-inventory/2801-hawkins-point-road'],
  [/^pick your part - edgewood$/i, 'https://www.pyp.com/yard-inventory/1706-pulaski-highway'],
  [/^pick your part - mount airy$/i, 'https://www.pyp.com/yard-inventory/3923-twin-arch-road'],
  [/^pick your part - grand rapids$/i, 'https://www.pyp.com/yard-inventory/4676-division-ave-s'],
  [/^pick your part - charlotte$/i, 'https://www.pyp.com/yard-inventory/3900-chesapeake-drive'],
  [/^pick your part - durham$/i, 'https://www.pyp.com/yard-inventory/1301-s-miami-blvd'],
  [/^pick your part - east nc$/i, 'https://www.pyp.com/yard-inventory/4558-us-13'],
  [/^pick your part - greensboro$/i, 'https://www.pyp.com/yard-inventory/100-ward-road'],
  [/^pick your part - raleigh$/i, 'https://www.pyp.com/yard-inventory/2928-us-70'],
  [/^pick your part - cincinnati$/i, 'https://www.pyp.com/yard-inventory/2040-east-kemper-road'],
  [/^pick your part - dayton$/i, 'https://www.pyp.com/yard-inventory/4283-n-james-h-mcgee-blvd'],
  [/^pick your part - oklahoma city$/i, 'https://www.pyp.com/yard-inventory/900-s-macarthur-blvd'],
  [/^pick your part - tulsa$/i, 'https://www.pyp.com/yard-inventory/3112-n-peoria-avenue'],
  [/^pick your part - charleston$/i, 'https://www.pyp.com/yard-inventory/4646-rivers-avenue'],
  [/^pick your part - greenville$/i, 'https://www.pyp.com/yard-inventory/1300-white-horse-road'],
  [/^pick your part - greer$/i, 'https://www.pyp.com/yard-inventory/13054-e-wade-hampton-blvd'],
  [/^pick your part - chattanooga$/i, 'https://www.pyp.com/yard-inventory/400%20Workman%20Road'],
  [/^pick your part - memphis$/i, 'https://www.pyp.com/yard-inventory/966-w-mitchell-road'],
  [/^pick your part - nashville$/i, 'https://www.pyp.com/yard-inventory/2030-lucas-lane'],
  [/^pick your part - austin$/i, 'https://www.pyp.com/yard-inventory/7900-s-congress-avenue'],
  [/^pick your part - houston northville$/i, 'https://www.pyp.com/yard-inventory/1100-northville-street'],
  [/^pick your part - houston sw$/i, 'https://www.pyp.com/yard-inventory/12575-hiram-clarke'],
  [/^pick your part - houston wallisville$/i, 'https://www.pyp.com/yard-inventory/9314-wallisville-road'],
  [/^pick your part - milwaukee$/i, 'https://www.pyp.com/yard-inventory/6102-s-13th-street'],
  [/^utah pic-a-part - ogden \(premium\)/i, 'https://utpap.com/ogden-premium-inventory/'],
  [/^utah pic-a-part - ogden/i, 'https://utpap.com/ogden-inventory/'],
  [/^utah pic-a-part - orem \(premium\)/i, 'https://utpap.com/orem-premium-inventory/'],
  [/^utah pic-a-part - orem/i, 'https://utpap.com/orem-inventory/'],
  [/^budget u-pull-it - bartow/i, 'http://budgetupullit.s3softwaresolutions.com/inventory.aspx'],
  [/^pick[\s-]*n[\s-]*pull/i, 'https://www.picknpull.com/check-inventory'],
  [/^pick your part/i, 'https://www.pyp.com/yard-inventory/'],
  [/^pull[\s-]*a[\s-]*part/i, 'https://www.pullapart.com/used-auto-parts/search-car-inventory/'],
  [/^tear[\s-]*a[\s-]*part/i, 'https://tearapart.com/inventory/'],
  [/wrench[\s-]*a[\s-]*part/i, 'https://wrenchapart.com/vehicle-search.html'],
  [/^fenix/i, 'https://fenixupull.com/recent-inventory/'],
  [/^go pull[\s-]*it/i, 'https://gopullit.com/inventory/'],
  [/^pull[\s-]*n[\s-]*save/i, 'https://www.pullnsave.com/inventory-search/'],
  [/^parts galore/i, 'https://parts-galore.com/'],
  [/^sturtevant/i, 'https://inventory.sturtevantauto.com/'],
  [/^ace pick/i, 'https://acepickapart.com/search-inventory/'],
  [/^harry'?s/i, 'https://wegotused.com/our-inventory/'],
  [/^indy[\s-]*u[\s-]*pull/i, 'https://indyupullit.com/vehicle-inventory/'],
  [/^u-pull-it auto parts - (pasco|kennewick|yakima)/i, 'https://go2upullit.com/search-inventory/'],
  [/^u-pull-it auto parts - (memphis|millington)/i, 'https://www.upullitap.com/Home/Inventory'],
  [/^u[\s-]*pull[\s-]*it\b/i, 'https://upullitne.com/search-inventory/'],
  [/^rupert/i, 'https://rupertsupullit.com/search-our-inventory/'],
  [/^chesterfield/i, 'https://chesterfieldauto.com/search-our-inventory-by-location'],
  [/^intermountain auto ipull/i, 'https://ifipull.com/inventory/'],
  [/^ipull-upull - edmonton/i, 'https://ipullupullcanada.ca/inventory-pricing/'],
  [/^ipull/i, 'https://ipullupull.com/inventory-pricing/'],
  [/^st\.?\s*cloud/i, 'https://stccrush.com/Home/Inventory'],
  [/^pick-a-part va/i, 'https://pickapartva.com/inventory/ANY/ANY/?k=1'],
  [/^nevada pic/i, 'https://www.nvpap.com/'],
  [/^bessler/i, 'https://vinplus.texnrewards.com/road-tested-parts'],
  [/^bluegrass/i, 'https://vinplus.texnrewards.com/road-tested-parts'],
  [/^raceway/i, 'https://vinplus.texnrewards.com/road-tested-parts'],
  [/^rtp\b/i, 'https://vinplus.texnrewards.com/road-tested-parts'],
  [/^pickers\b/i, 'https://vinplus.texnrewards.com/pickers-longview'],
  [/^pipes\b/i, 'https://vinplus.texnrewards.com/pickers-longview'],
  [/^joliet u[\s-]*pull[\s-]*it/i, 'https://www.jolietupullit.com/inventory'],
  [/^san antonio pick[\s-]*n[\s-]*pull/i, 'https://www.picknpullsa.com/inventory'],
  [/^195 used auto parts/i, 'https://www.195usedautoparts.com/Home/Inventory'],
  [/^pick ur part/i, 'https://pickurpart.com/inventory/'],
  [/^u[\s-]*pick[\s-]*it az/i, 'https://upickitaz.com/'],
  [/^barry'?s/i, 'https://barrysupullit.net/vehicle-inventory-2/'],
  [/^prestige/i, 'https://prestigepullyourpart.com/vehicle-search/'],
  [/^budget/i, 'https://budgetupullit.com/current-inventory/'],
  [/^ryan'?s pick/i, 'https://ryanspickapart.com/Home/Inventory'],
  [/^us auto supply/i, 'https://usautosupplymi.com/inventory/'],
  [/^u[\s-]*pull and save/i, 'https://www.u-pullandsave.com/used-car-parts'],
  [/^pick-a-part jalopy jungle/i, 'https://inventory.pickapartjalopyjungle.com/Home/Inventory'],
  [/^trusty pick-a-part/i, 'https://inventory.trustypickapart.com/Home/Inventory'],
  [/^m&m u-pull-it/i, 'https://www.mmupullit.com/Home/Inventory'],
  [/^polk county pick and pay/i, 'https://www.polkcountypickandpay.com/Home/Inventory'],
  [/^buddy'?s upull/i, 'https://www.buddysupull.com/Home/Inventory'],
  [/^marion county auto parts/i, 'https://marioncountyautoparts.com/Home/Inventory'],
  [/^662 self serve/i, 'https://662selfserveautoparts.com/Home/Inventory'],
  [/^cp'?s u-pull-it/i, 'https://cpsupullit.com/Home/Inventory'],
  [/^s&s u-pull-it/i, 'https://www.ssupullit.com/Home/Inventory'],
  [/^genesis metal recycling/i, 'https://genesismetalrecycling.com/inventory-search/'],
  [/^chuck & eddie'?s/i, 'https://www.chuckandeddies.com/vehicle-inventory/'],
  [/^robertson'?s u[\s-]*pull[\s-]*it/i, 'https://robertsonautosalvage.com/inventory-search/'],
  [/^byot auto parts - waco/i, 'https://www.byotautoparts.com/locations/waco/inventory/'],
  [/^byot auto parts - bryan/i, 'https://www.byotautoparts.com/locations/bryan-college-station/inventory/'],
  [/^byot auto parts - beaumont/i, 'https://www.byotautoparts.com/locations/beaumont/inventory/'],
  [/^byot auto parts - baton rouge/i, 'https://www.byotautoparts.com/locations/baton-rouge/inventory/'],
  [/^byot auto parts - jackson/i, 'https://www.byotautoparts.com/locations/jackson-ms/inventory/'],
  [/^wilbert'?s u-pull-it/i, 'https://www.wilberts.com/u-pull-it/vehicle-inventory-search/'],
  [/^aesop u-pull/i, 'https://aesopselfserve.com/inventory/ANY/ANY/?k=1&id=OO95'],
  [/^midway u-pull/i, 'https://midwayupull.com/inventory/ANY/ANY/?k=1'],
  [/^hwy 82 pick/i, 'https://hwy82pp.com/search-inventory/'],
  [/^route 34 u-pull-m/i, 'https://route34upullm.com/inventory/'],
  [/^sunshine auto salvage/i, 'https://sunshineautosalvage.com/vehicle-inventory/'],
  [/^bevell/i, 'https://bevellspiy.com/vehicle-inventory/'],
  [/^okc pull-a-part/i, 'http://pullapartokc.com/'],
  [/^kiker'?s u-pull-it/i, 'https://www.kikersupullit.com/inventory'],
  [/^weller self serve/i, 'https://www.wellerselfserve.com/inventory/'],
  [/^cagle'?s u-pull-it/i, 'https://www.caglesupullit.com/inventory.aspx'],
  [/^c&c pick a part/i, 'https://candcpickapart.com/inventory/'],
  [/^army'?s auto wrecking/i, 'https://armysauto.com/self-service-inventory/'],
  [/^pasco ez pull it/i, 'https://ezpullit.com/search'],
  [/^standard auto wreckers upic/i, 'https://standardautowreckers.com/upic-inventory/'],
  [/^diy auto parts/i, 'http://diyautopartstn.com/inventory.php'],
  [/^tri-state u-wrench/i, 'https://uwrenchandsave.com/inventory/'],
  [/^ewe pullet/i, 'https://ewepullet.com/inventory/ANY/ANY/?k=1'],
  [/^u jerk it/i, 'https://www.ujerkit.com/Home/Inventory'],
  [/^pull & save auto parts - spokane valley/i, 'https://newautopart.net/includes/pullandsave/spokane/yard_locationslist.php'],
  [/^pull & save auto parts - mead/i, 'https://newautopart.net/includes/pullandsave/mead/yard_locationslist.php'],
  [/^lucky'?s self serve/i, 'https://luckyselfserve.com/inventory/'],
  [/^recyc-auto/i, 'https://www.recyc-auto.com/inventaire-des-vehicules/'],
  [/^jack'?s used auto parts/i, 'https://jacksusedautoparts.com/vehicle-inventory/'],
  [/^your part - /i, 'https://yourpart.com/find-parts/'],
  [/^meeks pic-n-pull/i, 'https://meeksrecycling.com/pic-and-pull-inventory/'],
  [/^midwest pull n save/i, 'https://midwestpullnsave.com/inventory/'],
  [/^wangelin'?s auto/i, 'https://wangelinsparts.com/inventory-search/'],
  [/^indian river u-pull-it/i, 'https://indianriverautosalvage.com/inventory-3/'],
  [/^all-n-1 auto parts/i, 'https://alln1kc.com/inventory/ANY/ANY/?k=1'],
  [/^pic n save - stoney creek/i, 'https://picnsave.ca/vehicle-inventory/'],
  [/^s&w u-pull, u-save/i, 'https://www.sandwauto.com/inventory-search'],
];
/* GEN:YARD_INVENTORY_PAGES:END */

/** Best link into the yard's own site for this car: {url, tier} (never null
 *  for a yard the scraper covers — tier 3 is validated against every yard). */
function yardPageUrl(v) {
  const loc = v.location || '';
  const id = String(v.id || '');
  // Tier 1 — per-car pages. Fenix/Go Pull-It ids are "chain-{stock}" where
  // {stock} is the yard site's own URL key; Wrench-A-Part keys photos by VIN.
  if (/wrench[\s-]*a[\s-]*part/i.test(loc) && v.vin) {
    return { url: `https://wrenchapart.com/vehicle-search?photo=${encodeURIComponent(v.vin)}`, tier: 1 };
  }
  if (id.startsWith('fenix-')) {
    // ?setLocation={city-state} is what the site's own location-gate buttons
    // use — without it, first-time visitors get a "select your location"
    // interstitial that drops the deep link (verified 2026-10).
    const slug = (v.city && v.state)
      ? `?setLocation=${encodeURIComponent(v.city.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + v.state.toLowerCase())}`
      : '';
    return { url: `https://fenixupull.com/inventory/${encodeURIComponent(id.slice(6))}/${slug}`, tier: 1 };
  }
  if (id.startsWith('gopullit-')) {
    return { url: `https://gopullit.com/inventory/${encodeURIComponent(id.slice(9))}/`, tier: 1 };
  }
  // U-Pull and Save (Pontiac MI): ids are "upas-{vehicleID}" and the site
  // serves a public per-car page at /vehicles/{vehicleID}.
  if (id.startsWith('upas-')) {
    return { url: `https://www.u-pullandsave.com/vehicles/${encodeURIComponent(id.slice(5))}`, tier: 1 };
  }
  // Tier 2 — make-filtered search on the yard's site. Deliberately make-ONLY:
  // our model strings are canonicalized (normalize_model in the scraper, e.g.
  // F150 -> F-150, SSERIES -> S-Series) and no longer match these sites'
  // native model names exactly, so a model-filtered link can land on a
  // misleading "no results" page. A make-filtered list always shows the car.
  if (/^pick-a-part va/i.test(loc) && v.make) {
    return {
      url: `https://pickapartva.com/inventory/${encodeURIComponent(v.make.toUpperCase())}/ANY/?k=1`,
      tier: 2,
    };
  }
  if (/^rupert/i.test(loc) && v.make) {
    return {
      url: `https://rupertsupullit.com/search-our-inventory/?make=${encodeURIComponent(v.make.toUpperCase())}&model=all&year_start=1963&year_end=2026`,
      tier: 2,
    };
  }
  // Tier 3 — the yard's inventory page (Pick Your Part: the car's own page).
  const hit = YARD_INVENTORY_PAGES.find(c => c[0].test(loc));
  return hit ? pypCarUrl(hit[1], v) || { url: hit[1], tier: 3 } : null;
}

/* Pick Your Part (LKQ): the map above has a page per yard, and a car's own
 * page is that address + "/<year>-<make>-<model>/<VIN>". Their site finds the
 * car by its VIN: any name that starts with a year opens the same page
 * (checked 2026-12-22), so our own spelling of a model does no harm. A car
 * without a VIN gets the yard's list, searched for make + model; make only
 * when our canonical model has punctuation (F-150, S-Series) that their own
 * names may not share. The same function is in
 * backend/site-proxy/src/share.js; backend/test/pyp_links_unit.mjs runs both. */
function pypCarUrl(yardUrl, v) {
  if (!/^https:\/\/www\.pyp\.com\/yard-inventory\/[^/?#]+$/.test(yardUrl || '')) return null;
  const name = [v.year, v.make, v.model].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (/^[A-Za-z0-9]{5,17}$/.test(v.vin || '') && /^\d{4}-./.test(name)) return { url: `${yardUrl}/${name}/${v.vin}`, tier: 1 };
  const q = [v.make, v.model && !/[-/]/.test(v.model) ? v.model : ''].filter(Boolean).join(' ').trim();
  return q ? { url: `${yardUrl}?search=${encodeURIComponent(q).replace(/%20/g, '+')}`, tier: 2 } : null;
}

/** The quiet link line at the bottom of a car card ('' when yard unknown). */
function yardSiteLinkHtml(v) {
  const link = yardPageUrl(v);
  if (!link) return '';
  const label = link.tier === 1 ? "View on yard\u2019s site" : "Find it on the yard\u2019s site";
  const title = link.tier === 1
    ? 'Opens this exact car on the yard\u2019s own website'
    : link.tier === 2
    ? 'Opens the yard\u2019s website, searched for this make and model'
    : 'Opens the yard\u2019s own inventory page';
  return `<div class="yard-site-line"><a class="yard-site-link" href="${escapeHtml(link.url)}" target="_blank" rel="noopener" title="${title}">${label} &#8599;</a></div>`;
}

function buildYardDirectory() {
  const byLoc = new Map();
  for (const v of liveInventory) {
    if (!v.location) continue;
    let y = byLoc.get(v.location);
    if (!y) {
      y = {
        location: v.location, city: v.city || '', state: v.state || '',
        lat: v.lat, lng: v.lng, count: 0, newCount: 0,
        avgLifespan: v.yardAvgLifespan || null,
        lifespanBasis: v.yardLifespanBasis || null,
      };
      byLoc.set(v.location, y);
    }
    y.count++;
    if (isNewArrival(v)) y.newCount++;
  }
  return [...byLoc.values()];
}

/* ===== STALE-DATA GUARD =====
 * The scan runs every 4 hours; if the newest data is older than a day,
 * say so instead of quietly presenting stale inventory as live.
 * Test hook: ?stale=<hours> forces an age for screenshots/QA. */
function updateStaleBanner() {
  const el = document.getElementById('stale-banner');
  if (!el) return;
  const forced = parseFloat(new URLSearchParams(location.search).get('stale'));
  let hours = null;
  if (!isNaN(forced)) hours = forced;
  else if (liveScrapedAt) hours = (Date.now() - new Date(liveScrapedAt).getTime()) / 3600000;
  if (hours == null || hours < 24) { el.style.display = 'none'; return; }
  const days = Math.floor(hours / 24);
  const ago = days >= 2 ? `${days} days` : `${Math.round(hours)} hours`;
  el.textContent = `Inventory last updated ${ago} ago — new arrivals may be missing.`;
  el.classList.toggle('severe', hours >= 72);
  el.style.display = '';
}

/** Chain display name for a yard ("Pick-n-Pull - Salt Lake City" -> "Pick-n-Pull").
 *  The Wrench-A-Part family trades under per-yard prefixes (Primo, Roosevelt,
 *  ...) but shares one brand, site, and price-list source — group them. */
function yardChainName(location) {
  if (/wrench[\s-]*a[\s-]*part/i.test(location)) return 'Wrench-A-Part family';
  const i = location.indexOf(' - ');
  return i > 0 ? location.slice(0, i) : location;
}

/* ---------- "LKQ <city>" finds Pick Your Part (seo/answer-pages-1213) ----------
 * LKQ's stores are named "Pick Your Part - <town>" here, but people type
 * "LKQ <town>": a coverage request on 2026-12-13 asked for "Lkq Wichita
 * kansas", a yard we already list. So the yard-name searches (the Yards tab
 * search box and the request-a-yard "already tracked?" check) also match
 * "lkq" for those yards, and a yard's full state name ("kansas" for KS).
 * The Yards tab search matches every typed word, in any order, and when no
 * yard inside the distance matches, it names the tracked yards farther out
 * that do (as the request form already does) instead of only "No yards
 * match". Only matching changes: yard names, watches and alerts keep the
 * data name (CLAUDE.md rule 6). Used by getYardsView, renderYards and
 * coveredYardMatches. */
const YARD_STATE_FULL = (() => {
  const o = {};
  ('AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|DC District of Columbia|AB Alberta|BC British Columbia|MB Manitoba|ON Ontario|QC Quebec|SK Saskatchewan')
    .split('|').forEach(s => { o[s.slice(0, 2)] = s.slice(3); });
  return o;
})();
/** Extra words a yard answers to in a name search ('' when none). */
function yardSearchAliases(location, state) {
  return [/^pick your part\s*-/i.test(String(location || '').trim()) ? 'lkq' : '', YARD_STATE_FULL[state] || '']
    .filter(Boolean).join(' ').toLowerCase();
}
/** Yards tab search: the whole text, or every word of it, in the yard's name,
 *  city, state or aliases. q is already trimmed and lower-cased. */
function yardTextMatches(y, q) {
  const hay = [y.location, y.city, y.state, yardSearchAliases(y.location, y.state)].join(' ').toLowerCase();
  if (hay.includes(q)) return true;
  const w = q.split(/[^a-z0-9]+/).filter(Boolean);
  return w.length > 1 && w.every(t => hay.includes(t));
}
/** "No yards match" for the Yards tab, naming matching yards outside the
 *  distance (nearest first, at most 5) with a button to see their cars. */
function yardsNoMatchHtml(view) {
  const q = (document.getElementById('yards-search').value || '').trim().toLowerCase();
  const chain = document.getElementById('yards-filter-chain').value;
  const state = document.getElementById('yards-filter-state').value;
  const inRange = new Set(view.inRange);
  const far = q ? view.yards.filter(y => !inRange.has(y) && yardTextMatches(y, q)
    && (!chain || yardChainName(y.location) === chain) && (!state || y.state === state)).slice(0, 5) : [];
  const r = effectiveRadiusMi();
  return '<div class="empty-state" style="grid-column:1/-1;"><h3>No yards match</h3>' + (far.length
    ? `<p>Not within your ${r ? r + ' mi ' : ''}distance, but we track ${far.length === 1 ? 'it' : 'these'}:</p><ul class="yr-covered-list">${far.map(y =>
      `<li><strong>${escapeHtml(y.location)}</strong>${y.city || y.state ? ', ' + escapeHtml([y.city, y.state].filter(Boolean).join(', ')) : ''}${y.dist != null ? ` &mdash; ${Math.round(y.dist).toLocaleString()} mi` : ''}. <button type="button" class="pfc-ask yr-view" data-loc="${escapeHtml(y.location)}">See its cars</button></li>`).join('')}</ul>`
    : '<p>Try a different name, or clear the chain/state filters above.</p>') + '</div>';
}
/* ---------- end "LKQ <city>" ---------- */

/** One source of truth for "the yards you're looking at": distance-sorted
 *  directory, radius cap, then this tab's chain/state/text filters. The yard
 *  grid, the part type-ahead, and the cross-yard price compare all read the
 *  same view — compare answers "across the yards I care about", not the world.
 *  Requires activeZipCoords (callers check). */
function getYardsView() {
  const yards = buildYardDirectory();
  const allCount = yards.length;
  yards.forEach(y => {
    y.dist = (y.lat != null && y.lng != null)
      ? haversineMiles(activeZipCoords.lat, activeZipCoords.lng, y.lat, y.lng) : null;
  });
  yards.sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9));
  // Same radius as the Live tab (capped at 250 mi). "Any distance" shows all,
  // still nearest-first — but the full national yard list is Pro-only, so
  // free users are always clamped to the widest free radius.
  const radius = effectiveRadiusMi();
  const inRange = radius ? yards.filter(y => y.dist != null && y.dist <= radius) : yards;
  const chain = document.getElementById('yards-filter-chain').value;
  const state = document.getElementById('yards-filter-state').value;
  const q = (document.getElementById('yards-search').value || '').trim().toLowerCase();
  let shown = inRange;
  if (chain) shown = shown.filter(y => yardChainName(y.location) === chain);
  if (state) shown = shown.filter(y => y.state === state);
  if (q) shown = shown.filter(y => yardTextMatches(y, q));   // "LKQ <city>" block above
  return { yards, allCount, radius, inRange, shown, filtered: !!(chain || state || q) };
}

/* Chain/state options reflect the yards in range; the current selection is
 * kept when still present so re-renders don't wipe an active filter. */
function populateYardFilters(inRange) {
  const chains = new Map();
  const states = new Map();
  for (const y of inRange) {
    const c = yardChainName(y.location);
    chains.set(c, (chains.get(c) || 0) + 1);
    if (y.state) states.set(y.state, (states.get(y.state) || 0) + 1);
  }
  const rebuild = (id, map, allLabel) => {
    const sel = document.getElementById(id);
    const prev = sel.value;
    sel.innerHTML = `<option value="">${allLabel}</option>` + [...map.keys()].sort()
      .map(k => `<option value="${escapeHtml(k)}">${escapeHtml(k)} (${map.get(k)})</option>`).join('');
    if (prev && map.has(prev)) sel.value = prev;
  };
  rebuild('yards-filter-chain', chains, 'All chains');
  rebuild('yards-filter-state', states, 'All states');
}

function renderYards() {
  if (yardsView === 'map') setTimeout(() => { layoutMapMode(); renderYardsMap(); }, 0);
  const grid = document.getElementById('yards-grid');
  const statsBar = document.getElementById('yards-stats-bar');
  // This tab's Within select and zip mirror the Live tab's (one stored
  // radius/center, one free cap, one Pro gate) — resync so they never
  // disagree. The zip is left alone while the user is typing in it.
  document.getElementById('yards-radius').value = document.getElementById('live-radius').value;
  const yz = document.getElementById('yards-zip');
  const lz = document.getElementById('live-zip');
  if (document.activeElement !== yz) {
    yz.value = lz.value;
    yz.placeholder = lz.placeholder;   // carries 'Near me' when GPS is the center
  }
  updateYardsFilterCount();
  if (!liveLoaded) {
    grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1;"><p>Loading live inventory&hellip;</p></div>';
    statsBar.innerHTML = '';
    return;
  }

  // Compare needs a center too — hide the bar until a ZIP is set so the
  // fresh-visitor view is just the locate prompt.
  document.getElementById('price-compare-bar').style.display = activeZipCoords ? '' : 'none';

  // The Yards tab reflects the same vicinity as Live: it needs a center.
  if (!activeZipCoords) {
    statsBar.innerHTML = '';
    grid.innerHTML = `
      <div class="empty-state yards-locate" style="grid-column:1/-1;">
        <h3>Where are you?</h3>
        <p>Yards are listed by distance from you. Set a zip code or use your location to see the yards nearby.</p>
        <div class="zip-banner-form" style="justify-content:center;">
          <input type="text" id="yards-zip-input" inputmode="${POSTAL_CA ? 'text' : 'numeric'}" maxlength="7" placeholder="${POSTAL_CA ? 'Postal code' : 'Zip code'}">
          <button type="button" class="btn btn-primary" id="yards-zip-go">Show yards</button>
        </div>
        <button type="button" class="btn gps-btn" id="yards-gps" style="margin-top:0.6rem;">${ICON.pin} Or use my location</button>
      </div>`;
    const go = () => {
      const zip = document.getElementById('yards-zip-input').value.trim();
      if (normalizePostal(zip)) {
        document.getElementById('live-zip').value = zip;
        setZipCenter(zip).then(() => { updateZipBanner(); renderYards(); });
      }
    };
    document.getElementById('yards-zip-go').addEventListener('click', go);
    document.getElementById('yards-zip-input').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    document.getElementById('yards-gps').addEventListener('click', useMyLocation);
    return;
  }
  // Radius-first loading: the yards in this radius may still be on the way.
  if (_inv && !liveComplete) {
    invKick();
    if (invViewPending({ focus: false })) {
      statsBar.innerHTML = '';
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><p>${_inv.failed
        ? 'Couldn’t load the yards for this area. Check your connection and tap Refresh data.'
        : 'Loading yards near you&hellip;'}</p></div>`;
      return;
    }
  }

  let view = getYardsView();
  // Rebuilding the filter options can drop a selection whose chain/state left
  // the radius — recompute the view so the grid matches the (reset) selects.
  const fChain = document.getElementById('yards-filter-chain');
  const fState = document.getElementById('yards-filter-state');
  const prevChain = fChain.value, prevState = fState.value;
  populateYardFilters(view.inRange);
  if (fChain.value !== prevChain || fState.value !== prevState) view = getYardsView();
  const { radius, inRange, shown } = view;

  // Three chips, no horizontal scroll (owner request 2026-10-24): the old
  // bar truncated "Tracked nationwide" and swiped sideways on phones. The
  // radius lives in the Within select and the nationwide count in the
  // footer coverage note — the chips now carry yards, cars, and freshness.
  const chipYards = view.filtered ? shown : inRange;
  const carsInView = chipYards.reduce((s, y) => s + (y.count || 0), 0);
  statsBar.innerHTML = `
    <div class="stat-card" title="Yards ${view.filtered ? 'matching your filters' : 'inside your radius'}${radius ? ` — within ${radius}\u00a0mi` : ''}"><div class="label">${view.filtered ? 'Yards in view' : 'Yards near you'}</div><div class="value">${chipYards.length.toLocaleString()}</div></div>
    <div class="stat-card" title="Cars on those lots as of the last scan"><div class="label">${view.filtered ? 'Cars in view' : 'Cars in range'}</div><div class="value">${carsInView.toLocaleString()}</div></div>
    <div class="stat-card" title="Last scan: ${scrapedTitle()} — every yard re-scanned about every 4 hours"><div class="label">Updated</div><div class="value value-sm">${scrapeAgoLabel()}</div></div>
  `;

  if (!shown.length) {
    if (!inRange.length) {
      const nearest = view.yards.find(y => y.dist != null);
      const nearestTxt = nearest
        ? `The nearest yard we track is <strong>${escapeHtml(nearest.location)}</strong> in ${escapeHtml([nearest.city, nearest.state].filter(Boolean).join(', '))} &mdash; ${Math.round(nearest.dist)}\u00a0mi away.`
        : '';
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <h3>No yards within ${radius}\u00a0mi</h3>
          <p>${nearestTxt}</p>
          <div style="display:flex;gap:0.6rem;justify-content:center;flex-wrap:wrap;margin-top:0.75rem;">
            ${radius < 250 ? '<button type="button" class="btn" id="yards-widen">Widen to 250 mi</button>' : ''}
            <button type="button" class="btn" id="yards-any">${isPro() ? 'Show all yards nearest-first' : 'See every yard nationwide &mdash; Pro'}</button>
          </div>
        </div>`;
      const setRadius = v => {
        document.getElementById('live-radius').value = v;
        localStorage.setItem('jh_radius', v);
        renderYards();
      };
      const widen = document.getElementById('yards-widen');
      if (widen) widen.addEventListener('click', () => setRadius('250'));
      document.getElementById('yards-any').addEventListener('click', () => {
        // The unscoped national yard list is Pro-only.
        if (!isPro()) { openUpgradeSheet('yards-show-all'); return; }
        setRadius('');
      });
    } else {
      grid.innerHTML = yardsNoMatchHtml(view);   // "LKQ <city>" block: names matching yards farther out
      grid.querySelectorAll('.yr-view').forEach(b => b.addEventListener('click', () => viewYardInLive(b.dataset.loc)));
    }
    return;
  }

  // A yard's "(Premium)" lot shares its address: show it on the main yard's
  // card (its own count and buttons) instead of as a separate card.
  const premOf = new Map();
  const baseLocs = new Set(shown.map(y => y.location));
  for (const y of shown) { const k = siteKey(y.location); if (k !== y.location && baseLocs.has(k)) premOf.set(k, y); }
  grid.innerHTML = shown.filter(y => !(siteKey(y.location) !== y.location && baseLocs.has(siteKey(y.location)))).map(y => {
    const prem = premOf.get(y.location);
    const chain = CHAIN_PRICE_PAGES.find(c => c[0].test(y.location));
    const place = [y.city, y.state].filter(Boolean).join(', ');
    const distTxt = y.dist != null ? ` <span class="dist">&middot; ${Math.round(y.dist)}\u00a0mi</span>` : '';
    const yl = yardLifespan(y.location, y.avgLifespan, y.lifespanBasis);
    const life = yl
      ? `Cars typically last ~${yl.avg} days here` +
        (yl.basis === 'chain' ? ' (chain average)' : yl.basis === 'all' ? ' (all-yards average)' : '')
      : 'Not enough departure history yet for a typical-lifespan estimate';
    return `
      <div class="car-card yard-card" data-loc="${escapeHtml(y.location)}" role="button" tabindex="0"
           aria-label="Walk the rows at ${escapeHtml(y.location)}">
        <div class="car-header">
          <div style="min-width:0;">
            <div class="car-name">${escapeHtml(y.location)}</div>
            <div class="live-card-location">${ICON.pin} <span class="loc-name">${escapeHtml(place) || 'Location unknown'}</span>${distTxt}${saleBadgeHtml(y.location)}</div>
            ${(() => { const u = yardMapsUrl(y.location, y.city, y.state); return u ? `<a class="saved-yard-link yard-maps-link" href="${escapeHtml(u)}" target="_blank" rel="noopener" title="Opens this yard in Maps, which shows today’s hours">Hours and directions &#8599;</a>` : ''; })()}
            <div class="car-meta">${y.count.toLocaleString()} cars on the lot &middot; ${y.newCount.toLocaleString()} new this week</div>
            ${prem ? `<div class="yard-premium"><p><b>Premium lot</b> &middot; ${prem.count.toLocaleString()} cars &middot; ${prem.newCount.toLocaleString()} new this week</p>
              <div class="yard-premium-acts"><button type="button" class="btn yard-walk-btn" data-loc="${escapeHtml(prem.location)}">Walk premium rows</button><button type="button" class="btn btn-quiet yard-view-btn" data-loc="${escapeHtml(prem.location)}">View premium cars</button></div></div>` : ''}
            <div class="lot-clock" title="Based on historical arrival-to-departure data — an estimate, not a schedule">${life}</div>
            <div class="lot-clock" title="Chain-published rule — individual locations can differ; torches and jacks are banned everywhere. Confirm at the gate before a long drive.">${ICON.tag} Tools: ${chainToolPolicy(y.location)}</div>
            ${yardDormant(y.location)
              ? `<div class="yard-stale-note">No new cars posted online since ${escapeHtml(formatYardDate(yardHealth[y.location].newestDateAdded))} &mdash; the yard may have stopped updating its list. Call before going.</div>`
              : yardListNoteHtml(y.location, 'yard-list-note')}
          </div>
        </div>
        <div class="yard-actions">
          <button type="button" class="btn btn-accent yard-walk-btn">Walk the rows</button>
          <button type="button" class="btn yard-view-btn">View cars</button>
          ${IS_NATIVE
            ? `<button type="button" class="btn yard-week-btn" data-yard="${escapeHtml(y.location)}" title="This yard's set-outs from the last 7 days">This week</button><button type="button" class="btn yard-share-btn" data-url="https://yardscout.io/yard/${yardSlug(y.location)}" data-yard="${escapeHtml(y.location)}" title="Share this yard's week" aria-label="Share this yard's week">${ICON.share}</button>`
            : `<a class="btn yard-week-link" href="https://yardscout.io/yard/${yardSlug(y.location)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="Public page: this yard's set-outs from the last 7 days, shareable">This week &#8599;</a>`}
          ${(yardPriceList(y.location) || !pricingSettled(y.location))   // list still loading: the button waits for it
            ? '<button type="button" class="btn yard-prices-btn">' + ICON.tag + ' Price list</button>'
            : (chain ? `<a class="yard-price-link" href="${chain[1]}" target="_blank" rel="noopener">${chain[2]} price list</a>` : '<span class="yard-price-none">Prices posted at the yard</span>')}
        </div>
      </div>`;
  }).join('');
}

/* Tap a yard -> Live tab filtered to it. Distance is cleared for the session
 * so a far-away yard isn't immediately hidden by the radius filter. */
function viewYardInLive(loc) {
  track('yard-opened');
  const sel = document.getElementById('live-filter-location');
  sel.value = loc;
  if (sel.value !== loc) {
    // The Yard dropdown only lists yards inside the Live radius, but the
    // Yards tab can show farther ones (2026-10-28: "View cars" did nothing
    // for a yard 148 mi out on a 100 mi radius). Widen the radius to the
    // smallest step that covers this yard — within the free cap for free
    // users, who get the upgrade sheet for anything beyond it.
    const v = liveInventory.find(x => x.location === loc && x.lat != null);
    const d = (v && activeZipCoords) ? haversineMiles(activeZipCoords.lat, activeZipCoords.lng, v.lat, v.lng) : null;
    const rSel = document.getElementById('live-radius');
    const steps = [...rSel.options].map(o => o.value).filter(x => x !== '').map(Number).sort((a, b) => a - b);
    let step = d == null ? null : steps.find(r => r >= d);
    if (step != null && !isPro() && step > FREE_MAX_RADIUS_MI) step = null;
    if (step == null) {
      if (!isPro()) { openUpgradeSheet('yard-beyond-radius'); return; }
      rSel.value = '';            // Pro: any distance
    } else {
      rSel.value = String(step);
    }
    localStorage.setItem('jh_radius', rSel.value);
    populateYardFilter();
    sel.value = loc;
    if (sel.value !== loc) return; // genuinely unknown yard
  }
  document.querySelector('.tab[data-tab="live"]').click();
  renderLive();
  window.scrollTo({ top: 0 });
}

document.getElementById('yards-grid').addEventListener('click', e => {
  if (e.target.closest('a')) return; // price-list link navigates normally
  const card = e.target.closest('.yard-card');
  if (!card) return;
  if (e.target.closest('.yard-prices-btn')) { openYardPrices(card.dataset.loc); return; }
  const vb = e.target.closest('.yard-view-btn');
  if (vb) { viewYardInLive(vb.dataset.loc || card.dataset.loc); return; }
  if (e.target.closest('.yard-week-btn, .yard-share-btn')) return;   // their own handlers
  const wb = e.target.closest('.yard-walk-btn');
  openYardRows((wb && wb.dataset.loc) || card.dataset.loc, card);
});
document.getElementById('yards-grid').addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const card = e.target.closest('.yard-card');
  if (card && e.target === card) openYardRows(card.dataset.loc, card);
});
document.getElementById('yards-search').addEventListener('input', () => renderYards());

/* ===== WALK THE YARD (Lot Map, row view) =====
 * One yard's cars grouped by row, in row-number order (the order the yard
 * numbers its rows; not a surveyed walking path). Pull-sheet cars, watch
 * matches and new arrivals are marked and can be filtered; each car has the
 * quick add-to-pull-sheet button and opens the car screen. Runs entirely
 * from the inventory already on the phone, so it works with poor signal. */
let yardRowsLoc = null, yardRowsFilter = 'all', yardRowsOpener = null;
/* "Checked" while walking: on this device only, per yard, in localStorage
 * ({yard: {vehicleKey: checkedAtMs}}). A check lapses after 24 h or once the
 * car has left the inventory, so they never pile up across trips. Never
 * touches the pull sheet or watches. Works (for the session) without storage. */
const CHECK_TTL_MS = 24 * 3600 * 1000;
let _yardChecksMem = {};
function checksPrune(all, now, liveKeysByYard) {
  const out = {};
  for (const [loc, m] of Object.entries(all && typeof all === 'object' ? all : {})) {
    if (!m || typeof m !== 'object') continue;
    const live = liveKeysByYard ? liveKeysByYard(loc) : null;
    const keep = {};
    for (const [k, t] of Object.entries(m)) {
      if (typeof t !== 'number' || !(now - t < CHECK_TTL_MS) || t > now + 60000) continue;
      if (live && !live.has(k)) continue;
      keep[k] = t;
    }
    if (Object.keys(keep).length) out[loc] = keep;
  }
  return out;
}
function checksToggle(all, loc, key, now) {
  const next = { ...(all || {}) };
  const m = { ...(next[loc] || {}) };
  if (m[key]) delete m[key]; else m[key] = now;
  if (Object.keys(m).length) next[loc] = m; else delete next[loc];
  return next;
}
/* Per-row summary for the current filter: checked count, total, all done. */
function rowCheckSummary(keys, checked) {
  const n = keys.filter(k => checked[k]).length;
  return { checked: n, total: keys.length, done: keys.length > 0 && n === keys.length };
}
function loadYardChecks() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem('ys_yard_checks') || 'null'); } catch (e) { raw = null; }
  const src = raw && typeof raw === 'object' ? raw : _yardChecksMem;
  const byYard = new Map();
  for (const v of liveInventory) { if (!byYard.has(v.location)) byYard.set(v.location, new Set()); byYard.get(v.location).add(vehicleKey(v)); }
  const pruned = checksPrune(src, Date.now(), (loc) => byYard.get(loc) || new Set());
  saveYardChecks(pruned);
  return pruned;
}
function saveYardChecks(all) {
  _yardChecksMem = all;
  try { localStorage.setItem('ys_yard_checks', JSON.stringify(all)); } catch (e) { /* storage off: this session only */ }
}
/* Row-view button wording (owner 2026-11-09: "Check" and "+ Add" were unclear). */
function rowSeenLabel(done, name) {
  return done ? { text: 'Seen', aria: `Seen: ${name}. Tap to unmark` } : { text: 'Seen', aria: `Mark seen: ${name}` };
}
function rowPullLabel(on, name) {
  return on ? { text: 'On pull sheet', aria: `On your pull sheet: ${name}. Tap to remove` } : { text: 'Pull sheet', aria: `Add to pull sheet: ${name}` };
}
const _rowsOpen = new Set();   // all-checked rows the user re-opened
const rowSortKey = (r) => {
  const s = String(r || '').trim();
  const m = /^(\D*?)\s*(\d+)(.*)$/.exec(s);
  return m ? [m[1].toUpperCase(), +m[2], m[3].toUpperCase()] : [s.toUpperCase(), Infinity, ''];
};
function compareRows(a, b) {
  const x = rowSortKey(a), y = rowSortKey(b);
  return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : (x[1] - y[1]) || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0);
}
function watchMatchesFor(v, list) {
  for (const e of list) { try { if (watchlistMatches(e, v)) return true; } catch (err) { /* malformed watch: skip */ } }
  return false;
}
/* Per-yard counts for the map and the yard sheet. */
function yardMarks(loc) {
  const watches = loadWatchlist();
  let cars = 0, fresh = 0, pull = 0, watch = 0;
  for (const v of liveInventory) {
    if (v.location !== loc) continue;
    cars++;
    if (isNewArrival(v)) fresh++;
    if (savedCars[vehicleKey(v)]) pull++;
    if (watches.length && watchMatchesFor(v, watches)) watch++;
  }
  return { cars, fresh, pull, watch };
}
function yardRowThumb(v) {
  const ex = extrasFor(v);
  const info = ex && ex[extraIdx.photo] ? photoInfo(ex[extraIdx.photo]) : null;
  if (info && info.inList) {
    const direct = info.thumb && info.onCards ? info.url : '';
    return `<span class="yr-thumb has-illo">${illoUnderHtml(v, ex)}<span class="ph-fill" aria-hidden="true"></span><img src="${escapeHtml(info.thumb || info.url)}" alt="" loading="lazy" decoding="async" width="${info.w}" height="${info.h}"${direct ? ` data-direct="${escapeHtml(direct)}"` : ''}${info.blank ? ` data-blank="${info.blank}"` : ''} onload="photoFill(this)" onerror="photoImgFail(this)"></span>`;
  }
  // No photo: the car's paint alone (its name is printed beside the thumb).
  return `<span class="yr-thumb">${paintSwatchHtml(ex)}</span>`;
}
function yardRowItemHtml(v, flags) {
  const key = vehicleKey(v);
  const done = !!flags.checked;
  const unlocked = isPro();
  const val = (v.hasMatch && v.topParts && v.topParts.length) ? carValueParts(v, unlocked) : null;
  const ex = extrasFor(v);
  const color = ex && ex[extraIdx.color] ? String(ex[extraIdx.color]).replace(/^\[|\]$/g, '').replace(/^Field-/, '') : '';
  const pinfo = ex && ex[extraIdx.photo] ? photoInfo(ex[extraIdx.photo]) : null;
  const photoTag = pinfo && !pinfo.inList
    ? `<span class="yr-tag yr-tag-photo">${ICON_CAMERA} ${pinfo.heavy ? 'Photo at yard &middot; tap to load' : 'Photo on car page'}</span>` : '';
  const tags = [
    photoTag,
    flags.pull ? '<span class="yr-tag yr-tag-pull">On pull sheet</span>' : '',
    flags.watch ? '<span class="yr-tag yr-tag-watch">Watch match</span>' : '',
    flags.fresh ? '<span class="yr-tag yr-tag-new">New</span>' : '',
  ].join('');
  return `<li class="yr-item${flags.pull ? ' is-pull' : ''}${flags.watch ? ' is-watch' : ''}${done ? ' is-checked' : ''}" data-vkey="${escapeHtml(key)}">
      <button type="button" class="yr-open car-open" data-vkey="${escapeHtml(key)}" aria-label="Open the ${escapeHtml(`${v.year} ${v.make} ${v.model}`)}">
        ${yardRowThumb(v)}
        <span class="yr-main">
          <span class="yr-name">${escapeHtml(`${v.year} ${v.make} ${v.model}`)}</span>
          ${color ? `<span class="yr-sub">${escapeHtml(color)}</span>` : ''}
          ${tags ? `<span class="yr-tags">${tags}</span>` : ''}
          ${val && val.partsSummary ? `<span class="yr-parts">${val.partsSummary}</span>` : ''}
          ${(() => { const lc = carLotClock(v); return lc.longListed ? `<span class="long-listed yr-long" role="note">Listed ${lc.daysOn.toLocaleString()} days, longer than usual here. Yards\u2019 lists can fall behind; call before going for this one.</span>` : ''; })()}
        </span>
      </button>
      ${unlocked && val && val.profitLine ? `<div class="yr-value">${val.profitLine}</div>` : ''}
      <div class="yr-act">
        ${(() => { const L = rowSeenLabel(done, `${v.year} ${v.make} ${v.model}`); return `<button type="button" class="yr-check" data-vkey="${escapeHtml(key)}" aria-pressed="${done}" aria-label="${escapeHtml(L.aria)}">${ICON.check}<span>${L.text}</span></button>`; })()}
        ${(() => { const on = !!savedCars[key]; const L = rowPullLabel(on, `${v.year} ${v.make} ${v.model}`); return `<button type="button" class="btn ${on ? 'btn-on' : 'btn-accent'} heart-btn yr-add" data-vkey="${escapeHtml(key)}" aria-pressed="${on}" aria-label="${escapeHtml(L.aria)}">${on ? ICON.check : ICON.plus}<span>${L.text}</span></button>`; })()}
      </div>
    </li>`;
}
function renderYardRows() {
  const box = document.getElementById('yard-rows-body');
  const loc = yardRowsLoc;
  const cars = liveInventory.filter(v => v.location === loc);
  if (!cars.length) {
    box.innerHTML = `<h2 class="yr-title" id="yard-rows-title">${escapeHtml(loc || 'Yard')}</h2><div class="empty-state"><p>No cars from this yard in the current list.</p></div>`;
    return;
  }
  const watches = loadWatchlist();
  const checks = loadYardChecks()[loc] || {};
  const items = cars.map(v => ({ v, pull: !!savedCars[vehicleKey(v)], watch: watches.length ? watchMatchesFor(v, watches) : false, fresh: isNewArrival(v), checked: !!checks[vehicleKey(v)] }));
  const n = { all: items.length, pull: items.filter(i => i.pull).length, watch: items.filter(i => i.watch).length, fresh: items.filter(i => i.fresh).length };
  if (yardRowsFilter !== 'all' && !n[yardRowsFilter]) yardRowsFilter = 'all';
  const shown = items.filter(i => yardRowsFilter === 'all' || i[yardRowsFilter]);
  const byRow = new Map();
  for (const it of shown) {
    const r = String(it.v.row || '').trim();
    if (!byRow.has(r)) byRow.set(r, []);
    byRow.get(r).push(it);
  }
  const rows = [...byRow.keys()].sort((a, b) => (a === '') - (b === '') || compareRows(a, b));
  const v0 = cars[0];
  const place = [v0.city, v0.state].filter(Boolean).join(', ');
  const d = vehicleDistanceMi(v0);
  const chip = (k, label) => `<button type="button" class="yr-chip" data-filter="${k}" aria-pressed="${yardRowsFilter === k}"${n[k] ? '' : ' disabled'}>${label} <b>${n[k].toLocaleString()}</b></button>`;
  box.innerHTML = `
    <p class="eyebrow">Walk the yard</p>
    <h2 class="yr-title" id="yard-rows-title">${escapeHtml(loc)}</h2>
    <p class="yr-place">${escapeHtml(place)}${d != null ? ` &middot; ${Math.round(d)} mi` : ''}${liveScrapedAt ? ` &middot; rows as listed, scanned ${escapeHtml(scrapedShort())}` : ''}</p>
    ${yardListNoteHtml(loc, 'yr-list-note')}
    <div class="yr-chips" role="group" aria-label="Show">
      ${chip('all', 'All cars')}${chip('pull', 'Pull sheet')}${chip('watch', 'Watch matches')}${chip('fresh', 'New this week')}
    </div>
    ${(() => { const c = shown.filter(i => i.checked).length; return `<div class="yr-progress" role="status"><span><b>${c.toLocaleString()}</b> of <b>${shown.length.toLocaleString()}</b> seen</span>${c ? '<button type="button" class="yr-reset">Reset seen</button>' : ''}<span class="yr-bar" aria-hidden="true"><i style="width:${shown.length ? Math.round(100 * c / shown.length) : 0}%"></i></span></div>`; })()}
    ${isPro() ? '' : proBoxHtml('See what each car’s parts are worth', 'yard-rows-value', '', 'yr-pro')}
    ${(() => { let off = false; try { off = localStorage.getItem('ys_rows_tip_off') === '1'; } catch (e) { off = !!window.__rowsTipOff; } return off || window.__rowsTipOff ? '' : `<div class="yr-tip" role="note"><p><b>Seen</b> &mdash; tap as you walk past a car. <b>+&nbsp;Pull sheet</b> &mdash; saves it to come back to.</p><button type="button" class="yr-tip-x" aria-label="Dismiss tip">Got it</button></div>`; })()}
    <p class="yr-hint">Rows in number order. Yards move cars and the row is what the yard listed, so check the plate at the row end.</p>
    ${rows.map(r => {
      const list = byRow.get(r).sort((a, b) => (a.checked - b.checked) || (b.pull - a.pull) || (b.watch - a.watch) || (parseYardDate(b.v.dateAdded) - parseYardDate(a.v.dateAdded)));
      const sum = rowCheckSummary(list.map(i => vehicleKey(i.v)), Object.fromEntries(list.map(i => [vehicleKey(i.v), i.checked])));
      const rowId = loc + '|' + r;
      if (sum.done && !_rowsOpen.has(rowId)) {
        return `<section class="yr-row yr-row-done"><button type="button" class="yr-row-toggle" data-row="${escapeHtml(rowId)}" aria-expanded="false">
          <span class="yr-row-plate">${r ? `<small>Row</small>${escapeHtml(r)}` : '<small>Row</small>?'}</span>
          <span class="yr-row-count">${ICON.check} ${r ? 'Row ' + escapeHtml(r) + ' &middot; ' : 'Row not listed &middot; '}all seen (${sum.total})</span><span class="yr-row-chev" aria-hidden="true">&rsaquo;</span></button></section>`;
      }
      return `<section class="yr-row${sum.done ? ' yr-row-open' : ''}" aria-label="${r ? 'Row ' + escapeHtml(r) : 'Row not listed'}">
        <h3 class="yr-row-head"><span class="yr-row-plate">${r ? `<small>Row</small>${escapeHtml(r)}` : '<small>Row</small>?'}</span><span class="yr-row-count">${r ? '' : 'Row not listed &middot; '}${list.length} car${list.length === 1 ? '' : 's'}${sum.checked ? ` &middot; ${sum.checked} seen` : ''}${list.some(i => i.pull) ? ' &middot; <em>pull sheet</em>' : ''}${list.some(i => i.watch) ? ' &middot; <em>watch match</em>' : ''}</span>${sum.done ? `<button type="button" class="yr-row-toggle yr-row-fold" data-row="${escapeHtml(rowId)}" aria-expanded="true">Fold</button>` : ''}</h3>
        <ul class="yr-list">${list.map(i => yardRowItemHtml(i.v, i)).join('')}</ul>
      </section>`;
    }).join('')}`;
}
function openYardRows(loc, opener) {
  if (!loc) return;
  const el = document.getElementById('yard-rows');
  const wasOpen = el.classList.contains('open');
  yardRowsLoc = loc; yardRowsFilter = 'all';
  yardRowsOpener = opener || document.activeElement;
  renderYardRows();
  const sc = document.getElementById('yard-rows-scroll'); if (sc) sc.scrollTop = 0;
  if (!wasOpen) {
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    document.documentElement.classList.add('cd-lock');
    try { history.pushState({ ysYard: loc }, ''); } catch (e) { /* sandboxed */ }
  }
  track('yard-rows');
  document.getElementById('yard-rows-back').focus({ preventScroll: true });
}
function hideYardRows() {
  const el = document.getElementById('yard-rows');
  if (!el || !el.classList.contains('open')) return;
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
  if (!document.querySelector('#car-detail.open, #photo-viewer.open')) document.documentElement.classList.remove('cd-lock');
  yardRowsLoc = null;
  if (yardRowsOpener && document.contains(yardRowsOpener)) yardRowsOpener.focus({ preventScroll: true });
  yardRowsOpener = null;
}
function closeYardRows() {
  if (history.state && history.state.ysYard) history.back();
  else hideYardRows();
}
window.addEventListener('popstate', () => {
  if (!(history.state && (history.state.ysYard || history.state.ysCar || history.state.ysPhoto))) hideYardRows();
});
document.getElementById('yard-rows-back').addEventListener('click', closeYardRows);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && yardRowsLoc && !carDetailKey && !document.querySelector('#photo-viewer.open, #upgrade-sheet.open, #saved-sheet.open')) closeYardRows();
});
document.getElementById('yard-rows').addEventListener('click', e => {
  const chip = e.target.closest('.yr-chip');
  if (chip) { yardRowsFilter = chip.dataset.filter; renderYardRows(); return; }
  const chk = e.target.closest('.yr-check');
  if (chk) {
    e.preventDefault();
    saveYardChecks(checksToggle(loadYardChecks(), yardRowsLoc, chk.dataset.vkey, Date.now()));
    renderYardRows();
    const again = document.querySelector(`#yard-rows .yr-check[data-vkey="${CSS.escape(chk.dataset.vkey)}"]`);
    if (again) again.focus({ preventScroll: true });
    return;
  }
  const tog = e.target.closest('.yr-row-toggle');
  if (tog) { const id = tog.dataset.row; if (_rowsOpen.has(id)) _rowsOpen.delete(id); else _rowsOpen.add(id); renderYardRows(); return; }
  if (e.target.closest('.yr-tip-x')) { window.__rowsTipOff = true; try { localStorage.setItem('ys_rows_tip_off', '1'); } catch (err) { /* session only */ } renderYardRows(); return; }
  const reset = e.target.closest('.yr-reset');
  if (reset) {
    if (!confirm('Clear the checks for this yard? Your pull sheet and watches stay as they are.')) return;
    const all = loadYardChecks(); delete all[yardRowsLoc]; saveYardChecks(all);
    for (const id of [..._rowsOpen]) if (id.startsWith(yardRowsLoc + '|')) _rowsOpen.delete(id);
    renderYardRows(); return;
  }
  const heart = e.target.closest('.heart-btn');
  if (heart) { e.preventDefault(); toggleSaved(heart.dataset.vkey); renderYardRows(); return; }
  const open = e.target.closest('.car-open');
  if (open) { e.preventDefault(); openCarDetail(open.dataset.vkey, open); }
});

/* ===== LOT MAP (yards as pins) =====
 * Free and keyless: MapLibre GL (pinned, from unpkg, loaded only when the map
 * is opened) with OpenFreeMap's public vector tiles (free for apps, no key, no
 * cookies; attribution shown). If the library or tiles can't load (offline,
 * no WebGL), the yards are drawn on a plain schematic map instead. */
const MAPLIBRE_VER = '4.7.1';
// var, not let: renderYards() can run before this line during boot.
var _mapLibP = null, _yardsMap = null, yardsView = 'list', _mapSheetLoc = null;
function loadMapLib() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (_mapLibP) return _mapLibP;
  // The stylesheet must be in before the map is built (it positions the
  // canvas and markers); wait for both.
  const cssP = new Promise((res) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VER}/dist/maplibre-gl.css`;
    css.onload = res; css.onerror = res; setTimeout(res, 8000);
    document.head.appendChild(css);
  });
  _mapLibP = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `https://unpkg.com/maplibre-gl@${MAPLIBRE_VER}/dist/maplibre-gl.js`;
    s.async = true;
    const t = setTimeout(() => reject(new Error('map library timed out')), 12000);
    s.onload = () => { clearTimeout(t); window.maplibregl ? resolve(window.maplibregl) : reject(new Error('no maplibregl')); };
    s.onerror = () => { clearTimeout(t); reject(new Error('map library failed to load')); };
    document.head.appendChild(s);
  }).then(lib => cssP.then(() => lib)).catch(e => { _mapLibP = null; throw e; });
  return _mapLibP;
}
const mapDark = () => document.documentElement.dataset.theme === 'dark'
  || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
/* "Pull-A-Part · Ogden": the chain and the place, from the yard's own name. */
function yardShortLabel(loc) {
  const parts = String(loc || '').split(' - ');
  if (parts.length < 2) return loc;
  const chain = parts[0].trim(), place = parts.slice(1).join(' - ').trim();
  return `${chain} \u00b7 ${place}`;
}
function yardPinHtml(y, m) {
  const label = `${y.location}: ${m.cars.toLocaleString()} cars on the lot, ${m.fresh.toLocaleString()} new this week${m.watch ? `, ${m.watch} car${m.watch === 1 ? '' : 's'} match${m.watch === 1 ? 'es' : ''} your watches` : ''}`;
  return `<button type="button" class="map-pin${m.watch ? ' has-watch' : ''}${_mapSheetLoc === y.location ? ' on' : ''}" data-loc="${escapeHtml(y.location)}" aria-label="${escapeHtml(label)}">
      <span class="pin-name">${escapeHtml(yardShortLabel(y.location))}</span><span class="pin-cars">${m.cars.toLocaleString()} cars</span>
      ${m.watch ? `<i class="pin-watch">${ICON.bell}${m.watch}</i>` : ''}</button>`;
}
function clusterPinHtml(items, sameSpot) {
  const cars = items.reduce((n, i) => n + i.m.cars, 0), watch = items.reduce((n, i) => n + i.m.watch, 0);
  return `<button type="button" class="map-pin map-cluster${watch ? ' has-watch' : ''}" data-locs="${escapeHtml(JSON.stringify(items.map(i => i.y.location)))}" aria-label="${items.length} yards here, ${cars.toLocaleString()} cars${watch ? `, ${watch} matching your watches` : ''}. ${sameSpot ? 'List them' : 'Zoom in'}">
      <span class="pin-name">${items.length} yards</span><span class="pin-cars">${cars.toLocaleString()} cars</span>
      ${watch ? `<i class="pin-watch">${ICON.bell}${watch}</i>` : ''}</button>`;
}
/* ---- Map bottom sheet: nearby yards (peek / expanded) or one yard's card ---- */
var _sheetState = 'peek';
function setSheetState(st, opts = {}) {
  const sh = document.getElementById('yards-map-sheet');
  if (!sh) return;
  _sheetState = st;
  // instant: no slide (opening the map), so the first view is laid out
  // against the sheet's final height, not one caught mid-slide
  if (opts.instant) { sh.style.transition = 'none'; sh.dataset.state = st; void sh.offsetHeight; requestAnimationFrame(() => { sh.style.transition = ''; }); }
  sh.dataset.state = st;
  document.getElementById('ms-handle').setAttribute('aria-expanded', String(st === 'full'));
  if (yardsView === 'map') { liftMapControls(); layoutPins(); }
  // The open part of the map changed: re-solve the pins after the slide.
  clearTimeout(setSheetState._t);
  setSheetState._t = setTimeout(() => { if (yardsView === 'map') { liftMapControls(); layoutPins(); } }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240);
  // and once more when the slide has really finished (timers can beat it)
  if (!sh.__te) { sh.__te = true; sh.addEventListener('transitionend', (e) => { if (e.target === sh && yardsView === 'map') { liftMapControls(); layoutPins(); } }); }
}
/* Keep the map's credit line and its bottom controls above the sheet when the
 * sheet spans the map (phones); a side-docked sheet (wide screens) leaves them. */
function liftMapControls() {
  const box = document.getElementById('yards-map'), sh = document.getElementById('yards-map-sheet');
  if (!box || !sh) return;
  const b = box.getBoundingClientRect(), r = sh.getBoundingClientRect();
  const spans = r.width && r.left <= b.left + 24 && r.right >= b.right - 24;
  const lift = spans ? Math.max(0, b.bottom - r.top) : 0;
  box.style.setProperty('--sheet-lift', lift + 'px');
  // No room above the sheet for the map's credit line (sheet expanded, or
  // large text on a small phone): show the same credit at the foot of the sheet.
  const at = box.querySelector('.maplibregl-ctrl-attrib');
  box.classList.remove('credit-in-sheet'); sh.classList.remove('with-credit');
  if (at && _yardsMap) {
    const h = at.getBoundingClientRect().height || 24;
    // Also when it wraps past ~2 lines (large text): it would eat the open map.
    if (lift + h > b.height - 8 || (lift && h > 48)) { box.classList.add('credit-in-sheet'); sh.classList.add('with-credit'); }
  }
}
function mapSheetRowHtml(y, m) {
  return `<li><button type="button" class="ms-row${_mapSheetLoc === y.location ? ' on' : ''}" data-loc="${escapeHtml(y.location)}">
      <span class="ms-row-name">${escapeHtml(yardShortLabel(y.location))}</span>
      <span class="ms-row-meta">${y.dist != null ? `${Math.round(y.dist)}\u00a0mi &middot; ` : ''}${m.cars.toLocaleString()} cars &middot; ${m.fresh.toLocaleString()} new this week</span>
      ${m.watch ? `<span class="ms-row-watch">${ICON.bell} ${m.watch.toLocaleString()} match${m.watch === 1 ? 'es' : ''} your watches</span>` : ''}
    </button></li>`;
}
function renderMapSheet() {
  const body = document.getElementById('ms-body'), title = document.getElementById('ms-title');
  if (!body) return;
  const sites = _mapSites.length ? _mapSites : buildSites(getYardsView().shown || []);
  if (!_mapSheetLoc) {
    title.textContent = `${sites.length.toLocaleString()} yard${sites.length === 1 ? '' : 's'} near you`;
    body.innerHTML = sites.length
      ? `<ul class="ms-list">${sites.map(st => mapSheetRowHtml(st, st.m)).join('')}</ul>`
      : '<p class="yards-map-tip">No yards in range. Widen the distance in Filters.</p>';
    return;
  }
  const st = sites.find(x => x.key === _mapSheetLoc);
  if (!st) { _mapSheetLoc = null; renderMapSheet(); return; }
  const place = [st.city, st.state].filter(Boolean).join(', ');
  const acts = (loc) => `<div class="map-sheet-actions">
        <button type="button" class="btn btn-accent btn-lg map-walk" data-loc="${escapeHtml(loc)}">Walk the rows</button>
        <button type="button" class="btn btn-quiet map-cars" data-loc="${escapeHtml(loc)}">View cars</button>
      </div>`;
  title.textContent = yardShortLabel(st.key);
  body.innerHTML = `<div class="map-sheet-card">
      <button type="button" class="ms-back">&lsaquo; All yards</button>
      <h3>${escapeHtml(st.key)}</h3>
      <p class="map-sheet-place">${escapeHtml(place)}${st.dist != null ? ` &middot; ${Math.round(st.dist)}\u00a0mi` : ''}</p>
      <ul class="map-sheet-stats">
        <li><b>${st.m.cars.toLocaleString()}</b> cars</li>
        <li><b>${st.m.fresh.toLocaleString()}</b> new this week</li>
        <li><b>${st.m.watch.toLocaleString()}</b> watch match${st.m.watch === 1 ? '' : 'es'}</li>
        ${st.m.pull ? `<li><b>${st.m.pull}</b> on your pull sheet</li>` : ''}
      </ul>
      ${st.lots.length > 1
        ? st.lots.map(l => `<section class="ms-lot"><h4>${l.premium ? 'Premium lot' : 'Main lot'} &middot; ${l.m.cars.toLocaleString()} cars</h4>${acts(l.y.location)}</section>`).join('')
        : acts(st.lots[0].y.location)}
    </div>`;
}
function selectMapYard(loc, opts = {}) {
  _mapSheetLoc = loc || null;
  document.querySelectorAll('#yards-map .map-pin').forEach(p => p.classList.toggle('on', !!loc && p.dataset.loc === loc));
  renderMapSheet();
  setSheetState(loc ? 'card' : 'peek');
  document.getElementById('ms-body').scrollTop = 0;
  if (loc && opts.center && _yardsMap) {
    const y = _mapSites.find(i => i.key === loc);
    const sh = document.getElementById('yards-map-sheet');
    if (y) _yardsMap.easeTo({ center: [y.lng, y.lat], zoom: Math.max(_yardsMap.getZoom(), 10), offset: [0, -(sh ? sh.offsetHeight : 0) / 2], duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350 });
  }
}
/* Map mode fills the space between the Filters bar and the tab bar; the page
 * itself stops scrolling (the sheet is the one scrolling surface). */
function layoutMapMode() {
  const wrap = document.getElementById('yards-map-wrap');
  const on = yardsView === 'map' && document.getElementById('tab-yards').classList.contains('active');
  document.documentElement.classList.toggle('map-lock', on);
  if (!on || wrap.hidden) return;
  window.scrollTo(0, 0);
  const tabs = document.querySelector('.tabs');
  const tr = tabs ? tabs.getBoundingClientRect() : null;
  const bottomLimit = tr && getComputedStyle(tabs).position === 'fixed' ? tr.top : window.innerHeight;
  const top = wrap.getBoundingClientRect().top;
  wrap.style.height = Math.max(220, Math.floor(bottomLimit - top - 8)) + 'px';   // short phones: never under the tab bar
  liftMapControls();
  if (_yardsMap) mapResize();
}
window.addEventListener('resize', () => { if (yardsView === 'map') layoutMapMode(); });
if (window.ResizeObserver) {
  const ro = new ResizeObserver(() => { if (yardsView === 'map') requestAnimationFrame(layoutMapMode); });
  ['yards-controls', 'yards-filter-toggle', 'yards-stats-bar'].forEach(id => { const el = document.getElementById(id); if (el) ro.observe(el); });
  const sw = document.querySelector('.yards-view-switch'); if (sw) ro.observe(sw);
  const hd = document.querySelector('header'); if (hd) ro.observe(hd);
}
/* The handle: tap toggles peek <-> full; drag up/down to expand/collapse. */
(() => {
  const h = document.getElementById('ms-handle');
  if (!h) return;
  let y0 = null, moved = false;
  h.addEventListener('pointerdown', (e) => { y0 = e.clientY; moved = false; try { h.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ } });
  h.addEventListener('pointermove', (e) => { if (y0 != null && Math.abs(e.clientY - y0) > 8) moved = true; });
  h.addEventListener('pointerup', (e) => {
    if (y0 == null) return;
    const dy = e.clientY - y0; y0 = null;
    if (!moved) return;
    if (dy < -24) setSheetState('full');
    else if (dy > 24) { if (_sheetState === 'full') setSheetState(_mapSheetLoc ? 'card' : 'peek'); else setSheetState('min'); }
  });
  h.addEventListener('click', () => {
    if (moved) { moved = false; return; }
    setSheetState(_sheetState === 'full' ? (_mapSheetLoc ? 'card' : 'peek') : 'full');
  });
})();
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || yardsView !== 'map' || !document.getElementById('tab-yards').classList.contains('active')) return;
  if (document.querySelector('#car-detail.open, #yard-rows.open, #photo-viewer.open, #upgrade-sheet.open')) return;
  if (_sheetState === 'full') setSheetState(_mapSheetLoc ? 'card' : 'peek');
  else if (_mapSheetLoc) selectMapYard(null);
});
/* ---- Sites: a yard and its "(Premium)" lot share an address, so they are
 * one place on the map (one pin, combined count, both lots in its card). */
function siteKey(loc) { return String(loc || '').replace(/\s*\(premium\)\s*$/i, ''); }
function buildSites(yards) {
  const by = new Map();
  for (const y of yards) {
    if (y.lat == null || y.lng == null) continue;
    const k = siteKey(y.location), prem = k !== y.location;
    let s = by.get(k);
    if (!s) { s = { key: k, location: k, lat: y.lat, lng: y.lng, dist: y.dist, city: y.city, state: y.state, lots: [], m: { cars: 0, fresh: 0, watch: 0, pull: 0 } }; by.set(k, s); }
    const m = yardMarks(y.location);
    s.lots.push({ y, m, premium: prem });
    for (const f of ['cars', 'fresh', 'watch', 'pull']) s.m[f] += m[f];
    if (!prem) { s.lat = y.lat; s.lng = y.lng; s.dist = y.dist; s.city = y.city; s.state = y.state; }
  }
  for (const s of by.values()) s.lots.sort((a, b) => a.premium - b.premium);
  return [...by.values()].sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9));
}
var _mapSites = [];
/* ---- The pin layer (shared by the live map and the schematic): pins are
 * placed from each site's projected point, measured, and merged until no two
 * overlap; only sites whose point lies in the open part of the map (clear of
 * the legend, zoom buttons, credit line and sheet) are drawn. */
var _pinGroups = [], _projectFn = null;
function pinLayer() {
  const box = document.getElementById('yards-map');
  let layer = box.querySelector(':scope > .pin-layer');
  if (!layer) { layer = document.createElement('div'); layer.className = 'pin-layer'; box.appendChild(layer); }
  return layer;
}
function pinArea() {
  const box = document.getElementById('yards-map'), c = box.getBoundingClientRect();
  let top = 4, bottom = c.height - 4;
  const over = (sel) => { const el = document.querySelector(sel); if (!el || !el.getClientRects().length) return null; const r = el.getBoundingClientRect(); return r.height ? r : null; };
  for (const r of [over('#yards-map-wrap .yards-map-legend'), over('#yards-map-wrap .yards-map-note:not(:empty)')]) if (r) top = Math.max(top, r.bottom - c.top + 6);
  // The zoom buttons only fill the top-right corner: pins keep off them
  // (layoutPins), rather than the whole top band being closed.
  const zc = over('#yards-map .maplibregl-ctrl-top-right .maplibregl-ctrl-group');
  const ctl = zc ? { l: zc.left - c.left, r: zc.right - c.left, t: zc.top - c.top, b: zc.bottom - c.top } : null;
  let left = 4;
  const at = over('#yards-map .maplibregl-ctrl-attrib'), sh = over('#yards-map-sheet');
  if (at) bottom = Math.min(bottom, at.top - c.top - 6);
  if (sh) {
    // A sheet across the map (phones) closes the bottom; a sheet docked at
    // the side (wide screens) closes the left instead.
    if (sh.left <= c.left + 24 && sh.right >= c.right - 24) bottom = Math.min(bottom, sh.top - c.top - 6);
    else if (sh.left <= c.left + 24) left = Math.max(left, sh.right - c.left + 6);
  }
  // No floor: with the sheet pulled up there may be no open map at all, and
  // then no pin is drawn (the sheet lists every yard).
  return { l: left, r: c.width - 4, t: top, b: Math.max(top, bottom), W: c.width, H: c.height, ctl };
}
function measurePin(html) {
  const layer = pinLayer();
  let m = layer.querySelector('.pin-measure');
  if (!m) { m = document.createElement('div'); m.className = 'pin-measure'; m.setAttribute('aria-hidden', 'true'); layer.appendChild(m); }
  m.innerHTML = html;
  const el = m.firstElementChild;
  return { w: el.offsetWidth, h: el.offsetHeight };
}
const siteNear = (a, b) => Math.abs(a.lat - b.lat) < 0.002 && Math.abs(a.lng - b.lng) < 0.002;
function groupHtml(g) {
  if (g.items.length === 1) return yardPinHtml({ location: g.items[0].key }, g.items[0].m);
  // Yards at one spot, or packed so tight the map is fully zoomed in: the
  // bubble lists them (it can't zoom any closer).
  const same = g.items.every(s => siteNear(s, g.items[0])) || !!(_yardsMap && _yardsMap.getZoom() >= 13.5);
  return clusterPinHtml(g.items.map(s => ({ y: { location: s.key }, m: s.m })), same);
}
function layoutPins() {
  const layer = pinLayer();
  if (!_projectFn) return;
  // The key is only needed when a pin carries the watch bell; pins say "N cars" themselves.
  const legend = document.querySelector('#yards-map-wrap .yards-map-legend');
  if (legend) legend.style.display = _mapSites.some(s => s.m.watch) ? '' : 'none';
  const A = pinArea();
  const groups = [];
  for (const s of [..._mapSites].sort((a, b) => b.m.cars - a.m.cars)) {
    const p = _projectFn(s);
    if (!p || p.x < A.l || p.x > A.W || p.y < A.t || p.y > A.b) continue;   // point not in the open map: not drawn
    groups.push({ items: [s], x: p.x, y: p.y });
  }
  const rectOf = (g) => {
    const html = g.html && g.htmlFor === g.items.length ? g.html : groupHtml(g), sz = g.htmlFor === g.items.length ? g.sz : measurePin(html);
    const want = g.below ? g.y + 6 : g.y - 6 - sz.h;   // pin above its point, or flipped below it
    let left = Math.min(Math.max(g.x - sz.w / 2, A.l), A.r - sz.w), top = Math.min(Math.max(want, A.t), A.b - sz.h);
    g.html = html; g.sz = sz; g.htmlFor = g.items.length;
    g.rect = { l: left, t: top, r: left + sz.w, b: top + sz.h }; g.nudged = Math.abs(left - (g.x - sz.w / 2)) > 1 || Math.abs(top - want) > 1;
  };
  groups.forEach(rectOf);
  const hit = (a, b) => a.l < b.r + 4 && b.l < a.r + 4 && a.t < b.b + 4 && b.t < a.b + 4;
  // Two single pins that collide: first try the lower one below its point
  // (tail on top). Only if that also collides do they merge into a bubble.
  const tryFlip = (gi, gj) => {
    if (gi.items.length > 1 || gj.items.length > 1) return false;
    const low = gi.y >= gj.y ? gi : gj;
    if (low.below) return false;
    low.below = true; rectOf(low);
    if (!low.nudged && !groups.some(o => o !== low && hit(o.rect, low.rect))) return true;
    low.below = false; rectOf(low);
    return false;
  };
  // Merge until no two pins overlap. The bubble stays at its biggest yard
  // (groups are built biggest first), so merging doesn't drift.
  let merges = 0, merged = true;
  while (merged && merges < 5000) {
    merged = false;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        if (!hit(groups[i].rect, groups[j].rect)) continue;
        if (tryFlip(groups[i], groups[j])) { merged = true; merges++; continue; }
        groups[i].items.push(...groups.splice(j, 1)[0].items);
        groups[i].below = false;
        rectOf(groups[i]); merged = true; merges++; j = i;   // re-check i against the rest
      }
    }
  }
  // A pin taller than the open strip of map has no room: don't draw it (the
  // sheet still lists the yard), rather than push it over the controls.
  // Pins over the zoom buttons slide left of them, or flip below their
  // point; if neither fits, the pin isn't drawn (the sheet still lists it).
  if (A.ctl) {
    const fits = (g) => g.rect.l >= A.l - 0.5 && g.rect.t >= A.t - 0.5 && g.rect.b <= A.b + 0.5 && !hit(g.rect, A.ctl) && !groups.some(o => o !== g && hit(o.rect, g.rect));
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (!hit(g.rect, A.ctl)) continue;
      const keep = { below: g.below, rect: g.rect, nudged: g.nudged };
      const w = g.rect.r - g.rect.l;
      g.rect = { l: A.ctl.l - 6 - w, r: A.ctl.l - 6, t: keep.rect.t, b: keep.rect.b }; g.nudged = true;
      if (fits(g)) continue;
      g.below = !keep.below; rectOf(g);
      if (fits(g)) continue;
      groups.splice(i, 1);
    }
  }
  for (let i = groups.length - 1; i >= 0; i--) if (groups[i].rect.t < A.t - 0.5 || groups[i].rect.b > A.b + 0.5) groups.splice(i, 1);
  const you = activeZipCoords && _projectFn({ lat: activeZipCoords.lat, lng: activeZipCoords.lng });
  const youOn = you && you.x > A.l && you.x < A.W && you.y > A.t && you.y < A.b;
  const youLbl = youOn ? youLabelSize() : null;
  // Label under the dot unless there's more room above; never past the map's
  // edge (the pin layer clips): if neither side has room, the dot shows alone.
  let youUp = false, youNoLabel = false;
  if (youOn) {
    const below = A.b - (you.y + 12), above = (you.y - 12) - A.t;
    youUp = below < youLbl.h && above > below;
    const room = youUp ? (you.y - 12) : (A.H - (you.y + 12));
    youNoLabel = room < youLbl.h + 2;
  }
  // The You dot is the reader's bearing: pins keep off it (flip to the other
  // side of their point, or slide beside the dot); only if neither fits is
  // the dot drawn over the pin.
  let youOver = false;
  if (youOn) {
    const yr = youRect(you, youUp, youLbl);
    const ok = (g) => g.rect.l >= A.l - 0.5 && g.rect.r <= A.r + 0.5 && g.rect.t >= A.t - 0.5 && g.rect.b <= A.b + 0.5
      && !hit(g.rect, yr) && !(A.ctl && hit(g.rect, A.ctl)) && !groups.some(o => o !== g && hit(o.rect, g.rect));
    for (const g of groups) {
      if (!hit(g.rect, yr)) continue;
      const keep = { below: g.below, rect: g.rect, nudged: g.nudged };
      g.below = !g.below; rectOf(g);
      if (ok(g)) continue;
      g.below = keep.below; rectOf(g);
      const w = g.rect.r - g.rect.l, base = g.rect;
      let placed = false;
      for (const l of [yr.l - 6 - w, yr.r + 6]) {
        g.rect = { l, r: l + w, t: base.t, b: base.b };
        if (ok(g)) { g.nudged = true; placed = true; break; }
      }
      if (!placed) { g.below = keep.below; g.rect = keep.rect; g.nudged = keep.nudged; youOver = true; }
    }
  }
  _pinGroups = groups;
  if (!firstViewStillHolds() && _firstViewRedo < 4) { _firstViewRedo++; const fv = _firstView; _firstView = null; firstMapView(fv.lib, fv.el); return; }
  watchPinSizes(layer);
  layer.innerHTML = `${youOn ? `<span class="map-you${youUp ? ' up' : ''}${youOver ? ' over' : ''}${youNoLabel ? ' no-label' : ''}" style="left:${you.x}px;top:${you.y}px"><span data-you="${youLbl.h}">You</span></span>` : ''}
    ${groups.map((g, i) => `<span class="map-pin-at${g.nudged ? ' nudged' : ''}${g.below ? ' below' : ''}" data-g="${i}" style="left:${g.rect.l}px;top:${g.rect.t}px">${g.html}</span>`).join('')}`;
}
/* The You dot and its label, as a box on the map (for pins to keep off). */
function youLabelSize() {
  const layer = pinLayer();
  let m = layer.querySelector('.pin-measure');
  if (!m) { m = document.createElement('div'); m.className = 'pin-measure'; m.setAttribute('aria-hidden', 'true'); layer.appendChild(m); }
  m.innerHTML = '<span class="map-you"><span>You</span></span>';
  const lb = m.querySelector('span span').getBoundingClientRect();
  return { w: lb.width, h: lb.height || 18 };
}
function youRect(p, up, lb) {
  const half = Math.max(11, lb.w / 2), lh = lb.h;
  return up ? { l: p.x - half, r: p.x + half, t: p.y - 10 - lh, b: p.y + 11 } : { l: p.x - half, r: p.x + half, t: p.y - 11, b: p.y + 10 + lh };
}
/* A pin that changes size after it was placed (text size changed, fonts
 * arrived) gets the layout solved again; same size = no-op, so no loop. */
var _pinRO = null;
function watchPinSizes(layer) {
  if (!window.ResizeObserver) return;
  if (!_pinRO) _pinRO = new ResizeObserver((entries) => {
    const off = entries.some(e => {
      const r = e.target.getBoundingClientRect();
      if (e.target.dataset.you) return Math.abs(r.height - +e.target.dataset.you) > 1;   // You label grew or shrank
      const g = _pinGroups[+e.target.dataset.g]; return g && g.sz && (Math.abs(r.width - g.sz.w) > 1 || Math.abs(r.height - g.sz.h) > 1);
    });
    if (off) requestAnimationFrame(layoutPins);
  });
  _pinRO.disconnect();
  requestAnimationFrame(() => {
    layer.querySelectorAll('.map-pin-at').forEach(el => _pinRO.observe(el));
    const yl = layer.querySelector('.map-you > span');
    if (yl) _pinRO.observe(yl);
  });
}
/* During a pan the pins follow the map; overlaps are re-solved when it stops. */
function followPins() {
  if (!_projectFn || !_pinGroups.length) return;
  const layer = pinLayer();
  _pinGroups.forEach((g, i) => {
    const el = layer.querySelector(`.map-pin-at[data-g="${i}"]`);
    if (!el) return;
    const s = g.items[0], p = _projectFn(s);
    const dx = p.x - g.x, dy = p.y - g.y;
    el.style.transform = `translate(${dx}px, ${dy}px)`;
  });
}
/* First view: the user's spot and the nearest yards, as named pins. Fit to
 * the yards within 25 mi (at most the nearest 3; at least the nearest 2),
 * then, if the nearest yard still shares a bubble, fit to fewer yards and
 * zoom in until it stands alone. Zooming out clusters as usual. */
const FIRST_VIEW_MI = 25;
function firstMapSet() {
  const near = [..._mapSites].filter(s => s.dist != null).sort((a, b) => a.dist - b.dist);
  if (!near.length) return _mapSites.slice();
  const inR = near.filter(s => s.dist <= FIRST_VIEW_MI);
  return near.slice(0, Math.min(3, Math.max(2, inR.length)));
}
function nearestStandsAlone(key) {
  return _pinGroups.some(g => g.items.length === 1 && g.items[0].key === key);
}
function firstMapView(lib, el) {
  _inFirstView = true;
  try { firstMapViewInner(lib, el); } finally { _inFirstView = false; }
  _firstView = _mapTouched ? null : { lib, el };
  layoutPins();
}
/* While the first view stands (nobody has moved the map), a later re-layout
 * that puts the nearest yard back in a bubble (a resize, fonts, the sheet
 * settling) decides the first view again. */
var _firstView = null, _inFirstView = false, _inResize = false, _firstViewRedo = 0;   // redo capped per map render
function mapResize() { _inResize = true; try { _yardsMap.resize(); } finally { _inResize = false; } }
function firstViewStillHolds() {
  if (!_firstView || _inFirstView || _mapTouched || !_yardsMap || yardsView !== 'map') return true;
  const near = firstMapSet()[0];
  if (!near || near.dist == null || nearestStandsAlone(near.key) || _yardsMap.getZoom() >= _yardsMap.getMaxZoom() - 0.1) return true;
  return false;
}
function firstMapViewInner(lib, el) {
  const w = el.clientWidth || 360, you = activeZipCoords;
  const fit = (set, maxZoom, withYou = true) => {
    const pts = set.map(s => [s.lng, s.lat]);
    if (you && withYou) pts.push([you.lng, you.lat]);
    if (!pts.length) return;
    const b = new lib.LngLatBounds(pts[0], pts[0]);
    pts.forEach(p => b.extend(p));
    const A = pinArea(), open = A.b - A.t;
    // Room above each point for its pin; a short open strip (big text, small
    // phone) keeps the points in its lower part instead of failing the fit.
    const top = A.t + Math.min(56, Math.max(8, open - 48)), bottom = Math.max(8, A.H - A.b + Math.min(44, open / 4));   // room for the "You" label under its dot
    _yardsMap.fitBounds(b, { padding: { top, bottom, left: A.l + Math.min(90, w / 4), right: Math.min(90, w / 4) }, maxZoom, duration: 0 });
    layoutPins();
  };
  let set = firstMapSet();
  fit(set, 13);
  const first = set.length && set[0].dist != null ? set[0] : null;
  if (!first) return;
  while (!nearestStandsAlone(first.key) && set.length > 1) { set = set.slice(0, -1); fit(set, 13); }
  for (let z = Math.max(13, Math.ceil(_yardsMap.getZoom())); !nearestStandsAlone(first.key) && z <= 14; z++) fit([first], z + 1);
  // Last resort (yards packed tight, or the nearest one far away): the named
  // pin wins over keeping the user's spot in view.
  _firstViewNoYou = false;
  for (let z = 12; !nearestStandsAlone(first.key) && z <= 15; z++) { fit([first], z, false); _firstViewNoYou = true; }
}
var _firstViewNoYou = false;
function renderSchematicMap(yards, note) {
  const el = document.getElementById('yards-map');
  if (_yardsMap) { try { _yardsMap.remove(); } catch (e) { /* gone */ } _yardsMap = null; }
  _mapSites = buildSites(yards);
  const c = activeZipCoords;
  const all = c ? [..._mapSites, { lat: c.lat, lng: c.lng }] : _mapSites;
  const la = all.map(p => p.lat), ln = all.map(p => p.lng);
  const minLa = Math.min(...la), maxLa = Math.max(...la), minLn = Math.min(...ln), maxLn = Math.max(...ln);
  const k = Math.cos(((minLa + maxLa) / 2) * Math.PI / 180);
  const w = Math.max((maxLn - minLn) * k, 0.05), h = Math.max(maxLa - minLa, 0.05);
  el.className = 'yards-map-schematic';
  el.innerHTML = '';
  document.getElementById('yards-map-note').textContent = note;
  _projectFn = (p) => {
    const A = pinArea(), padX = 70, top = A.t + 50, bot = A.b - 40, L = A.l + padX, R = A.r - padX;   // room for the You label
    const sx = (R - L) / w, sy = (bot - top) / h, s = Math.min(sx, sy);
    const ox = L + ((R - L) - w * s) / 2, oy = top + ((bot - top) - h * s) / 2;
    return { x: ox + (p.lng - minLn) * k * s, y: oy + (maxLa - p.lat) * s };
  };
  layoutPins();
}
async function renderYardsMap() {
  const el = document.getElementById('yards-map');
  if (!activeZipCoords) { el.className = ''; el.innerHTML = ''; document.getElementById('yards-map-note').textContent = 'Set your zip code to see yards near you on the map.'; return; }
  const yards = (getYardsView().shown || []).filter(y => y.lat != null && y.lng != null);
  _mapSites = buildSites(yards);
  renderMapSheet();
  let lib;
  try {
    lib = await loadMapLib();
    const cv = document.createElement('canvas');
    if (!(cv.getContext('webgl2') || cv.getContext('webgl'))) throw new Error('no WebGL');
  } catch (e) {
    renderSchematicMap(yards, 'Map tiles couldn’t load, so yards are shown by position only. The row view works offline.');
    return;
  }
  const style = `https://tiles.openfreemap.org/styles/${mapDark() ? 'dark' : 'positron'}`;
  if (!_yardsMap) {
    el.className = 'yards-map-gl'; el.innerHTML = '';
    try {
      _yardsMap = new lib.Map({
        container: el, style, attributionControl: false, cooperativeGestures: false,
        center: [activeZipCoords.lng, activeZipCoords.lat], zoom: 8, maxZoom: 15,
      });
    } catch (e) {
      _yardsMap = null;
      renderSchematicMap(yards, 'This device can’t draw the map, so yards are shown by position only.');
      return;
    }
    // The tile source supplies its own credit line (OpenFreeMap, OpenMapTiles,
    // OpenStreetMap); keep it always expanded.
    _yardsMap.addControl(new lib.AttributionControl({ compact: false }));
    _yardsMap.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right');
    _yardsMap.on('error', () => {
      if (!_yardsMap || _yardsMap.__failed) return;
      if (!_yardsMap.isStyleLoaded()) { _yardsMap.__failed = true; renderSchematicMap(yards, 'Map tiles couldn’t load, so yards are shown by position only. The row view works offline.'); }
    });
    _yardsMap.__style = style;
    // The first fit can run before the map has its size and controls: redo the
    // first view once it loads, unless the person has already moved the map.
    _mapTouched = false;
    _yardsMap.on('movestart', (e) => {
      if (e && e.originalEvent) _mapTouched = true;
      // anything but the first view itself or a resize moving the map ends it
      if (!_inFirstView && !_inResize) _firstView = null;
    });
    _yardsMap.once('load', () => { if (_yardsMap) { mapResize(); liftMapControls(); if (!_mapTouched && yardsView === 'map') firstMapView(lib, el); else layoutPins(); } });
    if (window.ResizeObserver) new ResizeObserver(() => { if (_yardsMap && el.clientWidth) { mapResize(); layoutPins(); } }).observe(el);
    requestAnimationFrame(() => _yardsMap && mapResize());
    let queued = false;
    _yardsMap.on('move', () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; followPins(); }); });
    _yardsMap.on('moveend', layoutPins);
  } else if (_yardsMap.__style !== style) {
    _yardsMap.setStyle(style); _yardsMap.__style = style;
  }
  document.getElementById('yards-map-note').textContent = '';
  _projectFn = (p) => _yardsMap && _yardsMap.project([p.lng, p.lat]);
  liftMapControls();
  firstMapView(lib, el);
  layoutMapMode();
  settleFirstView(lib, el);
}
/* Once the map is idle and fonts are in, check the first view again: if a
 * later re-layout (fonts, the sheet settling, a resize) put the nearest yard
 * back in a bubble, decide again. Skipped once the person moves the map.
 * window._firstViewSettled marks the end (tests wait for it). */
var _mapTouched = false;
function settleFirstView(lib, el) {
  window._firstViewSettled = false;
  _firstViewRedo = 0;
  const run = () => {
    if (!_yardsMap || _mapTouched || yardsView !== 'map') { window._firstViewSettled = true; return; }
    liftMapControls(); layoutPins();   // re-decides the first view if it no longer holds
    window._firstViewSettled = true;
  };
  const idle = new Promise(r => { if (_yardsMap.loaded() && !_yardsMap.isMoving()) r(); else _yardsMap.once('idle', r); });
  const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.all([idle, fonts]).then(() => requestAnimationFrame(run));
}
/* A tapped cluster: yards at one spot (or fully zoomed in) list in the sheet;
 * otherwise zoom to them. */
function zoomToYards(keys) {
  // nearest first, so a bubble that can't be split leads with the closest yard
  const sites = _mapSites.filter(s => keys.includes(s.key)).sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9));
  if (!sites.length) return;
  const same = sites.every(s => siteNear(s, sites[0]));
  if (same || !_yardsMap || !window.maplibregl || _yardsMap.getZoom() >= 13.5) {
    _mapSheetLoc = null;
    document.getElementById('ms-title').textContent = `${sites.length} yards here`;
    document.getElementById('ms-body').innerHTML = `<button type="button" class="ms-back">&lsaquo; All yards</button><ul class="ms-list">${sites.map(s => mapSheetRowHtml(s, s.m)).join('')}</ul>`;
    setSheetState('card');
    return;
  }
  const lib = window.maplibregl, b = new lib.LngLatBounds([sites[0].lng, sites[0].lat], [sites[0].lng, sites[0].lat]);
  sites.forEach(s => b.extend([s.lng, s.lat]));
  const A = pinArea();
  _yardsMap.fitBounds(b, { padding: { top: A.t + 70, bottom: Math.max(40, A.H - A.b + 30), left: A.l + 90, right: 90 }, maxZoom: 15, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300 });
}
function setYardsView(view) {
  yardsView = view === 'map' ? 'map' : 'list';
  document.querySelectorAll('.yv-btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === yardsView)));
  document.getElementById('tab-yards').classList.toggle('yards-map-mode', yardsView === 'map');
  document.getElementById('yards-map-wrap').hidden = yardsView !== 'map';
  if (yardsView === 'map') { _mapSheetLoc = null; setSheetState('peek', { instant: true }); }
  layoutMapMode();
  if (yardsView === 'map') { renderYardsMap(); if (_yardsMap) setTimeout(() => _yardsMap && mapResize(), 50); }
  try { sessionStorage.setItem('ys_yards_view', yardsView); } catch (e) { /* private mode */ }
}
document.querySelector('.yards-view-switch').addEventListener('click', e => {
  const b = e.target.closest('.yv-btn');
  if (b) setYardsView(b.dataset.view);
});
document.getElementById('yards-map-wrap').addEventListener('click', e => {
  const cl = e.target.closest('.map-cluster');
  if (cl) { e.preventDefault(); e.stopPropagation(); zoomToYards(JSON.parse(cl.dataset.locs)); return; }
  const pin = e.target.closest('.map-pin');
  if (pin) { e.preventDefault(); e.stopPropagation(); selectMapYard(pin.dataset.loc); return; }
  const back = e.target.closest('.ms-back');
  if (back) { selectMapYard(null); return; }
  const row = e.target.closest('.ms-row');
  if (row) { selectMapYard(row.dataset.loc, { center: true }); return; }
  const walk = e.target.closest('.map-walk');
  if (walk) { openYardRows(walk.dataset.loc, walk); return; }
  const cars = e.target.closest('.map-cars');
  if (cars) viewYardInLive(cars.dataset.loc);
});
/* Request a yard (Yards tab footer). kind=yard: the name rides in `part`,
 * city/website in `note` — identical to the public /yards form. */
/* Is the yard being asked for one we already track? The Yards tab lists only
 * yards inside the chosen distance, so a covered yard farther out reads as
 * missing (2026-11-12: a request for "U-Pull-It", "Kennewick, WA", which had
 * been on the lots since October). Every word typed must be in the yard's
 * name, city or state. This never blocks a request: the first tap shows what
 * we have, the second sends anyway. */
const YR_FILLER = new Set(['the', 'and', 'of', 'inc', 'llc', 'co', 'auto', 'parts', 'salvage', 'yard', 'junkyard']);
function yrWords(s) {
  return String(s || '').toLowerCase().replace(/&/g, ' and ').split(/[^a-z0-9]+/).filter(Boolean);
}
function coveredYardMatches(name, where) {
  const m = _inv && _inv.m;
  if (!m || !Array.isArray(m.yards) || !Array.isArray(m.yardCount)) return [];
  const nameW = yrWords(name).filter(t => !YR_FILLER.has(t));
  if (nameW.join('').length < 3) return [];
  // "City or site": a web address says nothing about the city, and only the
  // part before a comma is the city ("Kennewick, WA").
  const isSite = /:\/\/|\.[a-z]{2,}(\/|$)/i.test(where || '');
  const cityW = isSite ? [] : yrWords(String(where || '').split(',')[0]).filter(t => !YR_FILLER.has(t));
  const c = activeZipCoords;
  const out = [];
  m.yards.forEach((y, i) => {
    if (!y[0] || !(m.yardCount[i] > 0) || yardDormant(y[0])) return;
    const have = new Set([...yrWords(y[0]), ...yrWords(y[1]), ...yrWords(y[2]), ...yrWords(yardSearchAliases(y[0], y[2]))]);   // "LKQ <city>" block
    const nameHit = nameW.every(t => have.has(t))
      || (nameW.join('').length >= 5 && yrWords(y[0]).join('').includes(nameW.join('')));
    if (!nameHit || !cityW.every(t => have.has(t))) return;
    const dist = (c && y[3] != null && y[4] != null) ? haversineMiles(c.lat, c.lng, y[3], y[4]) : null;
    out.push({ name: y[0], cars: m.yardCount[i], dist });
  });
  return out.sort((a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9) || a.name.localeCompare(b.name));
}
function yrCoveredHtml(hits) {
  const r = effectiveRadiusMi();
  const line = (h) => {
    const far = h.dist != null && r && h.dist > r;
    return `<strong>${escapeHtml(h.name)}</strong>: ${h.cars.toLocaleString()} cars on the lot`
      + (h.dist != null ? `, ${Math.round(h.dist).toLocaleString()} mi from you` : '')
      + (far ? ` (outside your ${r} mi distance, so it is not in the list above)` : '')
      + `. <button type="button" class="pfc-ask yr-view" data-loc="${escapeHtml(h.name)}">See its cars</button>`;
  };
  if (hits.length > 4) {
    return `We already track ${hits.length} yards that match that name. Add the city to check for yours, or tap Send anyway.`;
  }
  return (hits.length === 1
    ? `We already track ${line(hits[0])}`
    : `We already track these: <ul class="yr-covered-list">${hits.map(h => `<li>${line(h)}</li>`).join('')}</ul>`)
    + `<div>Not the yard you mean? Tap Send anyway.</div>`;
}
let _yrCoveredFor = null;   // the name|where the "already tracked" note is showing for
function yrClearCovered() {
  if (_yrCoveredFor == null) return;
  _yrCoveredFor = null;
  const box = document.getElementById('yr-covered');
  if (box) { box.hidden = true; box.innerHTML = ''; }
  const btn = document.getElementById('yr-send');
  if (btn) btn.textContent = 'Request this yard';
}
['yr-name', 'yr-where'].forEach(id => document.getElementById(id).addEventListener('input', yrClearCovered));
document.getElementById('yard-request').addEventListener('click', e => {
  const v = e.target.closest('.yr-view');
  if (v) viewYardInLive(v.dataset.loc);
});
document.getElementById('yr-send').addEventListener('click', async () => {
  const btn = document.getElementById('yr-send');
  const status = document.getElementById('yr-status');
  const name = document.getElementById('yr-name').value.trim();
  const where = document.getElementById('yr-where').value.trim();
  const email = document.getElementById('yr-email').value.trim();
  if (!name) { status.textContent = 'Add the yard\u2019s name.'; document.getElementById('yr-name').focus(); return; }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { status.textContent = 'That email doesn\u2019t look right \u2014 fix it or leave it blank.'; return; }
  const sig = name.toLowerCase() + '|' + where.toLowerCase();
  const box = document.getElementById('yr-covered');
  if (box && _yrCoveredFor !== sig) {
    let hits = [];
    try { hits = coveredYardMatches(name, where); } catch (err) { hits = []; }
    if (hits.length) {
      _yrCoveredFor = sig;
      box.innerHTML = yrCoveredHtml(hits);
      box.hidden = false;
      btn.textContent = 'Send anyway';
      status.textContent = '';
      track('yard-request-covered');
      return;
    }
  }
  btn.disabled = true;
  status.textContent = 'Sending\u2026';
  try {
    const r = await fetch(COVERAGE_API + '/v1/coverage/request', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // `city` too: the server refuses a yard it cannot place, and until
      // 2026-11-15 it never saw the box below as a city unless it held
      // ", ST" — those requests were lost behind a "check your connection".
      body: JSON.stringify({ kind: 'yard', part: name.slice(0, 80), note: where.slice(0, 500) || null,
        city: /:\/\/|\.[a-z]{2,}(\/|$)/i.test(where) ? null : (where.slice(0, 80) || null),
        email: email || null, zip: localStorage.getItem('jh_zip') || null }),
    });
    if (r.status === 400) {
      // The server's own words ("Tell us the city and state...") beat a
      // generic failure: the request is fixable, not a connection problem.
      const j = await r.json().catch(() => ({}));
      btn.disabled = false;
      status.textContent = (j && (j.message || (j.error && j.error.message))) || 'Add the city and state, so we know which yard you mean.';
      document.getElementById('yr-where').focus();
      return;
    }
    if (!r.ok) throw new Error(r.status === 429 ? 'rate' : 'http');
    track('yard-request-sent');
    document.getElementById('yard-request').innerHTML =
      '<div class="pfc-thanks">Got it \u2014 thanks. We check yard requests every day.</div>';
  } catch (e) {
    btn.disabled = false;
    status.textContent = e.message === 'rate' ? 'Too many requests just now \u2014 try again in a minute.' : 'Couldn\u2019t send \u2014 check your connection and try again.';
  }
});
// In the app, the Yards tab's web-links note sent people to the browser;
// the request form above replaces its only job there.
document.getElementById('week-nearby-btn').addEventListener('click', viewWeekNearby);
/* Filters drawer — same handle/panel mechanics as the Live tab, with its own
 * remembered open state. Default is CLOSED on first paint (no half-open
 * illusion in the iOS webview — see the Live tab's 'Show' filter saga). */
document.getElementById('yards-filter-toggle').addEventListener('click', () => {
  const panel = document.getElementById('yards-controls');
  const btn = document.getElementById('yards-filter-toggle');
  const open = panel.classList.toggle('open');
  btn.classList.toggle('open', open);
  localStorage.setItem('jh_yards_filters_open', open ? '1' : '0');
});
if (localStorage.getItem('jh_yards_filters_open') === '1') {
  document.getElementById('yards-controls').classList.add('open');
  document.getElementById('yards-filter-toggle').classList.add('open');
}
/* Active-filter badge on the drawer handle — mirrors updateLiveFilterCount. */
function updateYardsFilterCount() {
  let n = 0;
  if (document.getElementById('yards-search').value.trim()) n++;
  if (document.getElementById('yards-filter-chain').value) n++;
  if (document.getElementById('yards-filter-state').value) n++;
  // Same default-aware radius rule as updateLiveFilterCount: the shipped
  // 100 mi doesn't count, a user-changed radius does.
  if (activeZipCoords && document.getElementById('yards-radius').value !== DEFAULT_RADIUS) n++;
  const el = document.getElementById('yards-filter-count');
  el.style.display = n ? 'inline-grid' : 'none';
  el.textContent = n;
}
/* Yards-tab distance control: same stored value, same free 250 mi cap, and
 * the same Pro gate as the Live tab's radius select — "any distance" snaps
 * free users back and pitches honestly, identical trigger and prompt. */
document.getElementById('yards-radius').addEventListener('change', e => {
  const sel = e.target;
  if (!isPro() && (sel.value === '' || parseFloat(sel.value) > FREE_MAX_RADIUS_MI)) {
    const trigger = sel.value === '' ? 'radius-any-distance' : 'radius-' + sel.value + 'mi';
    // Snap back to the radius actually in effect (the Live select is the
    // source of truth), so the two selects and the stats bar keep agreeing.
    sel.value = document.getElementById('live-radius').value || String(FREE_MAX_RADIUS_MI);
    openUpgradeSheet(trigger);
    return;
  }
  document.getElementById('live-radius').value = sel.value;
  localStorage.setItem('jh_radius', sel.value);
  renderYards();
});
/* Yards-tab zip: the same geocoder and stored center as the Live tab's zip
 * input (setZipCenter) — one implementation, two entry points. */
document.getElementById('yards-zip').addEventListener('input', async e => {
  const v = e.target.value.trim();
  document.getElementById('live-zip').value = v;
  await setZipCenter(v);
  updateZipBanner();
  renderYards();
});

/* ===== YARD PRICE LISTS & CROSS-YARD COMPARE =====
 * Every chain's published price list, browsable in-app so nobody has to dig
 * through nine junkyard websites. Both the per-yard list AND the cross-yard
 * compare are free: it's the yards' own published data, and the compare only
 * reads the same lists the free Price list buttons already show. */

/** Normalized [{part, price, core}] for a yard, or null when the chain
 *  doesn't publish a scrapeable list (e.g. LKQ posts prices in-store only). */
function yardPriceList(location) {
  _pricingKick(location);   // loads lazily; null until the yard's file lands
  const loc = (location || '').toLowerCase();
  const fromList = obj => Object.values(obj).map(p => ({
    part: p.description, price: parseFloat(p.price), core: parseFloat(p.corePrice || 0),
  }));
  const fromDict = d => d ? Object.entries(d).map(([k, v]) => ({
    part: k, price: v.price, core: v.core || 0,
  })) : null;
  let rows = null;
  if (loc.startsWith('pick-n-pull')) rows = fromList(pnpPricing);
  else if (loc.startsWith('tear-a-part')) rows = fromList(tapPricing);
  else if (loc.startsWith('utah pic-a-part')) rows = fromList(utpapPricing);
  else if (loc.startsWith('u-pull-r')) rows = fromList(upullrPricing);
  else if (loc.startsWith("harry's u-pull-it")) rows = fromList(harrysPricing);
  else if (loc.startsWith('indy-u-pull-it')) rows = fromList(indyPricing);
  else if (loc.startsWith("rupert's u-pull-it")) rows = fromList(rupertsPricing);
  else if (loc.startsWith('u-pull-it')) rows = fromList(upullitnePricing);
  else if (loc.startsWith('pull-n-save')) rows = fromList(pnsPricing);
  else if (loc.startsWith('parts galore')) rows = fromList(partsgalorePricing);
  else if (loc.startsWith('chesterfield auto parts')) rows = fromList(chesterfieldPricing);
  else if (loc.startsWith('ace pick-a-part')) rows = fromList(acePricing);
  else if (loc.startsWith('sturtevant auto')) rows = fromList(sturtevantPricing);
  else if (loc.startsWith('nevada pic-a-part')) rows = fromList(nvpapPricing);
  else if (loc.startsWith("barry's u pull it")) rows = fromList(barrysPricing);
  else if (loc.startsWith('195 used auto parts')) rows = fromList(p195Pricing);
  else if (loc.startsWith('m&m u-pull-it')) rows = fromList(mmupullitPricing);
  else if (loc.startsWith('polk county pick and pay')) rows = fromList(polkpickpayPricing);
  else if (loc.startsWith("chuck & eddie's")) rows = fromList(chuckeddiesPricing);
  else if (loc.startsWith('byot auto parts')) rows = fromList(byotPricing);
  else if (loc.startsWith("wilbert's u-pull-it")) rows = fromList(wilbertsPricing);
  else if (loc.startsWith('intermountain auto ipull')) rows = fromList(ifipullPricing);
  else if (loc.startsWith('s&s u-pull-it')) rows = fromList(ssupullitPricing);
  // The independent San Antonio yard — NOT the Pick-n-Pull chain (whose
  // startsWith('pick-n-pull') branch above can never match this name).
  else if (loc.startsWith('san antonio pick-n-pull')) rows = fromList(pnpsaPricing);
  else if (loc.startsWith("ryan's pick-a-part")) rows = fromList(ryansPricing);
  else if (loc.startsWith('us auto supply')) rows = fromList(usautoPricing);
  // Must not collide with the startsWith('u-pull-it') NE branch above —
  // "u-pull and save" shares only the "u-pull" prefix, not "u-pull-it".
  else if (loc.startsWith('u-pull and save')) rows = fromList(upasPricing);
  else if (loc.startsWith('budget u-pull-it')) rows = fromDict(budgetPricing[location]);
  else if (loc.startsWith('pick your part')) rows = fromDict(pypPricing[location]);
  else if (loc.startsWith('pull-a-part')) rows = fromDict(papPricing[location]);
  else if (loc.includes('wrench-a-part')) rows = fromDict(wapPricing[location]);
  else if (loc.startsWith('fenix u-pull')) rows = fromDict(fenixPricing[location]);
  if (!rows || !rows.length) return null;
  rows = rows.filter(r => r.part && isFinite(r.price));
  rows.sort((a, b) => a.part.localeCompare(b.part));
  return rows.length ? rows : null;
}

let pricesSheetRows = null;   // rows currently in the sheet (yard mode)
let pricesSheetMode = 'yard'; // 'yard' | 'compare'

function priceRowHtml(r) {
  const core = r.core > 0
    ? ` <span class="price-core" title="Refundable core deposit — bring the old part back to get it refunded">+ $${r.core.toFixed(2)} core</span>` : '';
  return `<div class="price-row"><span class="price-part">${escapeHtml(r.part)}</span><span class="price-amt">$${r.price.toFixed(2)}${core}</span></div>`;
}

function renderPricesSheetRows() {
  const body = document.getElementById('prices-body');
  const q = (document.getElementById('prices-search').value || '').trim().toLowerCase();
  const rows = q ? pricesSheetRows.filter(r => r.part.toLowerCase().includes(q)) : pricesSheetRows;
  body.innerHTML = rows.length
    ? rows.map(priceRowHtml).join('')
    : '<div class="empty-state"><p>No parts match. The chain may list it under a different name &mdash; try a shorter word.</p></div>';
}

/* Lazy price lists (see LAZY YARD PRICE LISTS): when a sheet's lists are
 * still on the way, open it with a loading line and fill it when they land
 * — unless the user closed it or asked for something else meanwhile. */
let _pricesWait = null;
function pricesSheetWait(title, wait, then) {
  const token = {};
  _pricesWait = token;
  pricesSheetMode = 'loading';
  document.getElementById('prices-title').textContent = title;
  document.getElementById('prices-sub').textContent = '';
  document.getElementById('prices-search-wrap').style.display = 'none';
  document.getElementById('prices-sort-wrap').style.display = 'none';
  document.getElementById('prices-body').innerHTML = '<div class="empty-state"><p>Loading published prices&hellip;</p></div>';
  document.getElementById('prices-sheet').classList.add('open');
  document.getElementById('prices-backdrop').classList.add('open');
  wait.then(() => { if (_pricesWait === token) { _pricesWait = null; then(); } });
}

function openYardPrices(location) {
  const w = ensurePricingFor([location]);
  if (w) { pricesSheetWait(location, w, () => openYardPrices(location)); return; }
  _pricesWait = null;
  const rows = yardPriceList(location);
  if (!rows) {
    // Only reachable when the list failed to load (the button shows for a
    // list still on the way) — say so rather than leave a dead sheet.
    if (pricesSheetMode === 'loading' && document.getElementById('prices-sheet').classList.contains('open')) {
      document.getElementById('prices-body').innerHTML = '<div class="empty-state"><p>Couldn’t load this yard’s price list. Check your connection and try again.</p></div>';
    }
    return;
  }
  track('price-list-opened');
  pricesSheetMode = 'yard';
  pricesSheetRows = rows;
  document.getElementById('prices-title').textContent = location;
  const chain = CHAIN_PRICE_PAGES.find(c => c[0].test(location));
  document.getElementById('prices-sub').innerHTML =
    `${rows.length} parts on the published list.` +
    (chain ? ` <a href="${chain[1]}" target="_blank" rel="noopener">View on ${escapeHtml(chain[2])}'s site</a>` : '');
  document.getElementById('prices-search-wrap').style.display = '';
  document.getElementById('prices-sort-wrap').style.display = 'none';
  document.getElementById('prices-search').value = '';
  renderPricesSheetRows();
  document.getElementById('prices-sheet').classList.add('open');
  document.getElementById('prices-backdrop').classList.add('open');
}

/** One yard's take on a part: the cheapest list row whose name contains any
 *  of the query's name variants (merged spellings like "tail light" /
 *  "taillight" travel together) — a part can hit several rows; the cheapest
 *  is what you'd pay at the counter — else the PART_KEYWORD_MAP mapping, so a
 *  common word ("headlight") still lands on chains that spell it differently
 *  ("HEADLAMP COMPOSITE"). Memoized: the combobox counts call this a lot. */
const _partQuoteMemo = new Map();
function yardPartQuote(location, variants) {
  const key = variants.map(v => Array.isArray(v) ? v.join('\u0002') : v).join('\u0001') + '|' + location;
  let hit = _partQuoteMemo.get(key);
  if (hit === undefined) {
    hit = _yardPartQuoteUncached(location, variants);
    _partQuoteMemo.set(key, hit);
  }
  return hit;
}
function _yardPartQuoteUncached(location, variants) {
  const rows = yardPriceList(location);
  if (!rows) return { status: 'no-list' };
  // Variants are ORDERED by specificity (PART_CATALOG_SPEC §6.3): the first
  // variant with any hit wins, cheapest row within THAT variant only. A "="
  // prefix demands an exact row-name match — "=door" prices a row named
  // DOOR without also sweeping up DOOR HANDLE, the old cheapest-substring
  // hazard that quoted a $9 handle as the price of a door. An ARRAY variant
  // is one tier of synonymous names (a curated alias group's raw spellings):
  // cheapest hit across the whole tier wins together.
  let best = null;
  for (const v of variants) {
    for (const tv of (Array.isArray(v) ? v : [v])) {
      const exact = tv.charAt(0) === '=';
      const needle = exact ? tv.slice(1) : tv;
      for (const r of rows) {
        const pl = r.part.toLowerCase();
        const hit = exact ? pl.trim() === needle : pl.includes(needle);
        if (hit && (!best || r.price < best.price)) best = r;
      }
    }
    if (best) break;
  }
  if (!best) {
    for (let v of variants) {
      if (Array.isArray(v)) v = v[0];
      const kw = lookupYardCost(v.charAt(0) === '=' ? v.slice(1) : v, location);
      if (kw.cost != null) {
        // Recover the full row (core charge) behind the keyword-map name.
        best = rows.find(r => r.part === kw.yardName) || { part: kw.yardName, price: kw.cost, core: 0 };
        break;
      }
    }
  }
  return best
    ? { status: 'priced', part: best.part, price: best.price, core: best.core || 0 }
    : { status: 'not-listed' };
}

/* Compare state: results re-sort client-side (cheapest/nearest toggle). */
let compareResults = [];
let compareMissing = [];  // yards with a published list but no row for the query
let compareNoList = 0;    // yards in view with no published list at all
let compareSort = 'price';

function renderCompareResults() {
  const sorted = [...compareResults].sort(compareSort === 'dist'
    ? (a, b) => (a.dist ?? 1e9) - (b.dist ?? 1e9)
    : (a, b) => a.price - b.price);
  const rows = sorted.map(r => {
    const core = r.core > 0 ? ` <span class="price-core" title="Refundable core deposit — bring the old part back to get it refunded">+ $${r.core.toFixed(2)} core</span>` : '';
    const dist = r.dist != null ? ` &middot; ${Math.round(r.dist)}\u00a0mi` : '';
    return `<div class="price-row compare-row" data-loc="${escapeHtml(r.yard)}" role="button" tabindex="0">
      <span class="price-part"><strong>${escapeHtml(r.yard)}</strong><br>
        <span class="compare-detail">${escapeHtml(r.part)}${dist}</span></span>
      <span class="price-amt">$${r.price.toFixed(2)}${core}</span>
    </div>`;
  }).join('');
  let extra = '';
  if (compareMissing.length) {
    const names = compareMissing.slice(0, 8).map(y =>
      y.dist != null ? `${escapeHtml(y.location)} (${Math.round(y.dist)}\u00a0mi)` : escapeHtml(y.location));
    const more = compareMissing.length > 8 ? ` +${compareMissing.length - 8} more` : '';
    extra += `<div class="compare-missing">Not on the published list at ${names.join(', ')}${more} &mdash; ask at the counter.</div>`;
  }
  if (compareNoList) {
    extra += `<div class="compare-missing">${compareNoList} yard${compareNoList === 1 ? '' : 's'} in view post${compareNoList === 1 ? 's' : ''} prices at the yard only &mdash; no published list to read.</div>`;
  }
  document.getElementById('prices-body').innerHTML =
    (rows || '<div class="empty-state"><p>No published price for that part at the yards in view. Chains list parts under category names &mdash; try a broader word like "seat" or "door", or clear a chain/state filter.</p></div>') + extra;
}

/** Free: one search, every visible yard's published price for that part.
 *  Respects the tab's chain/state/text filters and the distance control —
 *  "compare across the yards YOU care about", reading only the same published
 *  price lists the free Price list buttons already show. */
function openPriceCompare(query) {
  if (!activeZipCoords) { alert('Set a zip code first so we know which yards are near you.'); return; }
  const q = query.trim().toLowerCase();
  if (q.length < 3) return;
  const { shown } = getYardsView();
  // Every yard in view needs its list before the compare can say who
  // publishes the part (lazy lists — see LAZY YARD PRICE LISTS).
  const w = ensurePricingFor(shown.map(y => y.location));
  if (w) { pricesSheetWait(`"${query.trim()}" across yards in view`, w, () => openPriceCompare(query)); return; }
  _pricesWait = null;
  track('price-compare');

  // Merged spelling variants compare as one part: a pick of "Tail Light"
  // must still price yards whose list spells it "TAILLIGHT". Curated alias
  // groups carry a dedicated exact-name quote tier (never substrings).
  const entry = getPartIndex().byName.get(q);
  const variants = entry ? (entry.quote || entry.names) : [q];
  // UTPAP's premium-row sections appear as separate "(Premium)" yards in the
  // directory but share the base yard's price list — keep one per real yard.
  const seen = new Set();
  compareResults = []; compareMissing = []; compareNoList = 0;
  for (const y of shown) {
    const key = y.location.replace(/\s*\(premium\)\s*$/i, '');
    if (seen.has(key)) continue;
    seen.add(key);
    const quote = yardPartQuote(y.location, variants);
    if (quote.status === 'priced') {
      compareResults.push({ yard: y.location, dist: y.dist, part: quote.part, price: quote.price, core: quote.core });
    } else if (quote.status === 'not-listed') {
      compareMissing.push(y);
    } else {
      compareNoList++;
    }
  }

  pricesSheetMode = 'compare';
  document.getElementById('prices-title').textContent = `"${query.trim()}" across yards in view`;
  document.getElementById('prices-sub').textContent = compareResults.length
    ? `Prices from each yard\u2019s own published price list \u2014 ${compareResults.length} of ${seen.size} yard${seen.size === 1 ? '' : 's'} in view publish${compareResults.length === 1 ? 'es' : ''} this part.`
    : '';
  document.getElementById('prices-search-wrap').style.display = 'none';
  document.getElementById('prices-sort-wrap').style.display = compareResults.length > 1 ? '' : 'none';
  renderCompareResults();
  document.getElementById('prices-sheet').classList.add('open');
  document.getElementById('prices-backdrop').classList.add('open');
}

function setCompareSort(s) {
  compareSort = s;
  document.getElementById('prices-sort-price').classList.toggle('active', s === 'price');
  document.getElementById('prices-sort-dist').classList.toggle('active', s === 'dist');
  renderCompareResults();
}
document.getElementById('prices-sort-price').addEventListener('click', () => setCompareSort('price'));
document.getElementById('prices-sort-dist').addEventListener('click', () => setCompareSort('dist'));

function closePricesSheet() {
  _pricesWait = null;   // a list still loading must not reopen it
  document.getElementById('prices-sheet').classList.remove('open');
  document.getElementById('prices-backdrop').classList.remove('open');
}
document.getElementById('prices-close').addEventListener('click', closePricesSheet);
document.getElementById('prices-backdrop').addEventListener('click', closePricesSheet);
document.getElementById('prices-search').addEventListener('input', () => {
  if (pricesSheetMode === 'yard') renderPricesSheetRows();
});
document.getElementById('prices-body').addEventListener('click', e => {
  const row = e.target.closest('.compare-row');
  if (row) { closePricesSheet(); viewYardInLive(row.dataset.loc); }
});
/* ===== PART TYPE-AHEAD =====
 * Suggestions come from two pools: every part name on the visible yards'
 * published lists, plus the canonical PART_KEYWORD_MAP keywords (so 'headlight'
 * suggests even when every chain spells it 'HEADLAMP ...'). Each suggestion
 * shows how many visible yards publish it. Rebuilt lazily when the yard view
 * (filters / radius / zip) changes. */
let _partIndex = null;
let _partIndexSig = '';

function titleCasePart(s) {
  // Some chains' raw lists carry stray leading punctuation ('.VALVE COVER-');
  // clean it for display so junk doesn't sort to the top of the browse list.
  return s.replace(/^[^a-zA-Z0-9]+/, '').replace(/\s+/g, ' ').trim()
    .toLowerCase().replace(/(^|[^a-z0-9])([a-z])/g, (m, pre, c) => pre + c.toUpperCase());
}

/* Scraper parse artifacts: a handful of price-list rows ship the PRICE as the
 * part name ("5.00" — Barry's U Pull It list), and Chesterfield's list carries
 * "...we do not sell" disclaimer rows. Neither belongs in the picker. */
const JUNK_PART_NAME = /^[\s\d.,$-]+$/;
const JUNK_PART_PHRASE = /we do not sell/i;

/* ===== CANONICAL PART-NAME MERGING (the make/model-normalization pattern,
 * applied to the chains' raw price-sheet spellings) =====
 *
 * partMergeKey folds TRUE spelling variants of one physical part into one
 * compare entry: punctuation, word order ("spring, coil" = "coil spring"),
 * singular/plural, filler words ("(each)", "any", "misc"), and the chains'
 * stock abbreviations (HOUS→housing, ASSY→assembly, ELEC→electric, W/→with).
 * Genuinely different parts keep different keys because their CONTENT tokens
 * differ — "air cleaner lid" never folds into "air cleaner housing".
 * Every rule below was audited against the full ~7,200-name corpus across
 * all wired price lists (see tools/check_part_aliases.py); where a fold was
 * ambiguous it was NOT added — honest fragmentation beats wrong unification. */
const PART_FILLER_TOKENS = new Set([
  'each', 'any', 'only', 'misc', 'oem', 'per', 'type', 'style',
  'the', 'of', 'or', 'and', 'ea', 's', 'n',
]);
const PART_TOKEN_ABBR = {
  // chain abbreviations (verified against the lists that use them)
  assy: 'assembly', hous: 'housing', housng: 'housing', alum: 'aluminum',
  elec: 'electric', elect: 'electric', elctric: 'electric', electrc: 'electric',
  cyl: 'cylinder', trans: 'transmission', mtr: 'motor', moto: 'motor',
  pwr: 'power', cvr: 'cover', cntrl: 'control', ctrl: 'control',
  sml: 'small', sm: 'small', lrg: 'large', lg: 'large', frt: 'front',
  rr: 'rear', w: 'with', reg: 'regulator', pla: 'plastic', plas: 'plastic',
  plast: 'plastic', met: 'metal', sw: 'switch', eng: 'engine', man: 'manual',
  pres: 'pressure', press: 'pressure', susp: 'suspension',
  // compound words some chains close up that others split (or vice versa)
  airbag: 'air bag', airflow: 'air flow', sparkplug: 'spark plug',
  clockspring: 'clock spring', domelight: 'dome light', foglamp: 'fog light',
  pushrod: 'push rod', hubcap: 'hub cap', oilpan: 'oil pan',
  signalswitch: 'signal switch', sunroof: 'sun roof', subwoofer: 'sub woofer',
  ujoint: 'u joint',
  // lamp/light vocabularies name the same hardware on every list surveyed
  lamp: 'light', taillight: 'tail light', taillamp: 'tail light',
  headlight: 'head light', headlamp: 'head light',
};
/* Token-set collisions where the SAME sorted tokens describe DIFFERENT parts
 * (found in the corpus audit). These raw names always keep their own entry. */
const PART_NEVER_MERGE = new Set([
  'back seat back',                  // a seat-back section, not a back seat
  'motor - seat without tracks',     // the motor, not the track
  'motor - window without regulator',// the motor, not the regulator
]);

function partMergeKey(name) {
  const n = name.toLowerCase().replace(/w\/o/g, ' without ').replace(/w\//g, ' with ');
  const toks = [];
  for (let t of n.split(/[^a-z0-9]+/)) {
    if (!t) continue;
    let exp = PART_TOKEN_ABBR[t];
    if (exp === undefined && t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) {
      t = t.slice(0, -1);
      exp = PART_TOKEN_ABBR[t];
    }
    for (const p of (exp !== undefined ? exp.split(' ') : [t])) {
      if (!PART_FILLER_TOKENS.has(p)) toks.push(p);
    }
  }
  const key = [...new Set(toks)].sort().join(' ');
  return key || name.toLowerCase();
}

/* ===== CURATED ALIAS GROUPS =====
 * Hand-curated merges partMergeKey can't prove mechanically: the same
 * physical part published under different VOCABULARY per chain (airbox vs
 * air cleaner housing vs air cleaner box), plus Lg/Sm-style size variants of
 * one part. Raw names were taken verbatim from the live price lists
 * (tools/check_part_aliases.py validates them and flags drift). Where a
 * chain's catalog makes a merge ambiguous (air cleaner BASE / HALF / LID vs
 * housing) the name is deliberately NOT listed. `syn` adds searchable
 * mechanic's words. Quoting uses the group's EXACT raw names as one tier —
 * cheapest matching row per yard, the yard's own spelling shown in the row —
 * never substrings, so "air cleaner" can't sweep up a $6 lid.
 * Where a finder category covers the same part, `canon` must EQUAL that
 * category's label (one taxonomy — spec §6); the category's own suggest
 * entry stands down in favor of the alias group (same name, honest counts). */
const PART_ALIAS_GROUPS = [
  {
    canon: 'Air intake / airbox',   // = finder `airbox` category label
    syn: ['airbox', 'air box', 'intake box', 'air cleaner'],
    raw: [
      'air cleaner', 'air cleaner (round)', 'air cleaner sm',
      'air cleaner assembly', 'air cleaner assembly aftermarket',
      'air cleaner assembly plastic', 'air cleaner assembly steel',
      'air cleaner assy', 'air cleaner box', 'air cleaner box plas',
      'air cleaner box plastic', 'air cleaner hous(lg)', 'air cleaner hous(sm)',
      'air cleaner housing', 'air cleaner housing carb', 'air box - complete',
    ],
  },
  {
    canon: 'Air cleaner lid',
    syn: ['airbox lid', 'air box lid', 'air cleaner top'],
    raw: ['air cleaner lid', 'air cleaner top', 'air box lid'],
  },
  {
    canon: 'Alternator',            // = finder `alternator` category label
    syn: [],
    raw: ['alternator', 'alternator (non hybrid)'],
  },
  {
    canon: 'Mass air flow sensor',
    syn: ['maf', 'maf sensor', 'mass airflow sensor'],
    raw: [
      'mass air flow sensor', 'sensor (mass air flow)', 'sensor - mass air flow',
      'sensor-mass airflow', 'air flow sensor', 'sensor- air flow',
    ],
  },
  {
    canon: 'Hood prop rod',
    syn: [],
    raw: [
      'hood prop', 'hood prop - any', 'hood prop any',
      'hood prop rod', 'prop rod - hood', 'prop rod-hood',
    ],
  },
];
// merge-key → group, so punctuation/abbreviation variants of a listed raw
// name (and future list drift that normalizes the same) land in the group.
const PART_ALIAS_BY_KEY = new Map();
const PART_ALIAS_CANON = new Set();
for (const g of PART_ALIAS_GROUPS) {
  PART_ALIAS_CANON.add(g.canon.toLowerCase());
  for (const r of g.raw) PART_ALIAS_BY_KEY.set(partMergeKey(r), g);
}

function getPartIndex() {
  const { shown } = getYardsView();
  // The finder taxonomy merges in once interchange.json arrives — fetch it
  // lazily and let the signature change rebuild the index on the next open.
  if (!interchangeData) loadInterchange();
  const sig = shown.map(y => y.location).join('|') + (interchangeData ? '#ic' : '');
  if (_partIndex && sig === _partIndexSig) return _partIndex;
  const baseName = loc => loc.replace(/\s*\(premium\)\s*$/i, '');

  // Pass 1 — every (cleaned) part name on the visible yards' published lists.
  const raw = new Map(); // lower raw name -> { display, yards: Set<base yard> }
  for (const y of shown) {
    const rows = yardPriceList(y.location);
    if (!rows) continue;
    const base = baseName(y.location);
    for (const r of rows) {
      if (JUNK_PART_NAME.test(r.part) || JUNK_PART_PHRASE.test(r.part)) continue;
      const k = r.part.toLowerCase();
      let e = raw.get(k);
      if (!e) { e = { display: titleCasePart(r.part), yards: new Set() }; raw.set(k, e); }
      e.yards.add(base);
    }
  }
  // Canonical keywords ('headlight', ...) that reach chain lists through the
  // keyword map, so the common word exists even when no chain spells it so.
  for (const entry of PART_KEYWORD_MAP) {
    if (raw.has(entry.kw)) continue;
    const yards = new Set();
    for (const y of shown) {
      const base = baseName(y.location);
      if (yards.has(base)) continue;
      if (yardPartQuote(y.location, [entry.kw]).status === 'priced') yards.add(base);
    }
    if (yards.size) raw.set(entry.kw, { display: titleCasePart(entry.kw), yards });
  }

  // Finder categories (spec §6 taxonomy convergence): the Parts-tab part
  // names resolve here too, carrying the finder's ORDERED price tokens as
  // the quote variants — so "Automatic transmission" or "Engine assembly"
  // compares across yards with the same careful row matching the finder
  // uses, and the finder's canonical label names the merged group.
  for (const cat of (interchangeData && interchangeData.categories) || []) {
    if (!cat.priceTokens || !cat.priceTokens.length) continue;
    const key = cat.label.toLowerCase();
    // A curated alias group with the same canonical name owns this part:
    // its exact-raw-name tier quotes and counts honestly (substring tokens
    // can land on the wrong row — the LID-for-airbox hazard), and the group
    // already wears the category's label. The category stands down here;
    // the Parts tab itself is untouched.
    if (PART_ALIAS_CANON.has(key)) continue;
    const toks = cat.priceTokens.map(t => t.toLowerCase());
    const existing = raw.get(key);
    if (existing) {
      existing.display = cat.label;
      existing.variants = toks;
      existing.canonical = true;
      continue;
    }
    const yards = new Set();
    for (const y of shown) {
      const base = baseName(y.location);
      if (yards.has(base)) continue;
      if (yardPartQuote(y.location, toks).status === 'priced') yards.add(base);
    }
    if (yards.size) {
      raw.set(key, { display: cat.label, yards, variants: toks, canonical: true });
    }
  }

  // Pass 2 — fold spelling variants into one entry; the best-covered variant
  // names the group, and all variant spellings stay searchable/matchable.
  // Curated alias groups fold across VOCABULARIES: their raw names share one
  // group keyed by the group object, display the canonical name, and collect
  // the exact raw spellings for quoting.
  const groups = new Map(); // merge key -> { display, repCoverage, yards, names }
  for (const [k, e] of raw) {
    const mkRaw = partMergeKey(k);
    const ag = PART_NEVER_MERGE.has(k) ? undefined : PART_ALIAS_BY_KEY.get(mkRaw);
    const mk = PART_NEVER_MERGE.has(k) ? 'solo:' + k : (ag ? 'alias:' + ag.canon : mkRaw);
    let g = groups.get(mk);
    if (!g) {
      g = { display: e.display, repCoverage: e.yards.size, yards: new Set(), names: [] };
      if (ag) {
        g.display = ag.canon;
        g.canonical = true;      // canonical name wins; suggestions rank by yards
        g.exact = [];            // exact raw spellings — the quote tier
        g.names.push(ag.canon.toLowerCase(), ...ag.syn);
      }
      groups.set(mk, g);
    }
    if (g.exact) g.exact.push(k);
    // Canonical finder labels win the group's display name outright
    // (spec §6.5); otherwise the best-covered spelling names the group.
    if (e.canonical && !g.exact && !g.canonical) {
      g.display = e.display;
      g.canonical = true;
    } else if (!g.canonical
        && (e.yards.size > g.repCoverage
            || (e.yards.size === g.repCoverage && e.display.length < g.display.length))) {
      g.display = e.display;
      g.repCoverage = e.yards.size;
    }
    g.names.push(k);
    // Finder categories quote through their ordered tokens, not the label.
    if (e.variants) g.names.push(...e.variants.filter(t => t !== k));
    e.yards.forEach(b => g.yards.add(b));
  }

  const entries = [...groups.values()];
  const byName = new Map();
  for (const g of entries) {
    // Alias groups quote through ONE exact-match tier: every raw spelling at
    // once, cheapest row per yard, never substrings (openPriceCompare).
    if (g.exact) g.quote = [g.exact.map(n => '=' + n)];
    byName.set(g.display.toLowerCase(), g);
    for (const n of g.names) byName.set(n, g);
  }
  _partIndex = { entries, byName };
  _partIndexSig = sig;
  return _partIndex;
}

const compareInput = document.getElementById('compare-input');
const compareSuggest = document.getElementById('compare-suggest');
let suggestItems = [];
let suggestActive = -1;

function hideCompareSuggest() {
  compareSuggest.style.display = 'none';
  suggestItems = [];
  suggestActive = -1;
}

/* Combobox, not plain type-ahead: tapping the empty field browses the FULL
 * parts list for the visible yards (alphabetical); typing filters it live
 * (best matches first). Comparisons only ever run against a real entry, so
 * free text can't dead-end on an empty sheet. */
function renderCompareSuggest() {
  if (!activeZipCoords || !liveLoaded) { hideCompareSuggest(); return; }
  const q = compareInput.value.trim().toLowerCase();
  const { entries } = getPartIndex();
  const byCount = (a, b) => b.yards.size - a.yards.size || a.display.localeCompare(b.display);
  if (q) {
    // Any spelling variant matches; prefix hits rank above substring hits.
    const starts = [], contains = [];
    for (const e of entries) {
      if (e.names.some(n => n.startsWith(q)) || e.display.toLowerCase().startsWith(q)) starts.push(e);
      else if (e.names.some(n => n.includes(q)) || e.display.toLowerCase().includes(q)) contains.push(e);
    }
    starts.sort(byCount);
    contains.sort(byCount);
    suggestItems = [...starts, ...contains];
  } else {
    // Browse mode: best-covered parts first, single-yard oddities sink.
    suggestItems = [...entries].sort(byCount);
  }
  suggestActive = -1;
  compareSuggest.innerHTML = suggestItems.length
    ? suggestItems.map((e, i) =>
        `<div class="compare-suggest-item" role="option" data-i="${i}">
           <span class="csi-name">${escapeHtml(e.display)}</span>
           <span class="csi-count">${e.yards.size} yard${e.yards.size === 1 ? '' : 's'}</span>
         </div>`).join('')
    : '<div class="compare-suggest-empty">No matching part on the visible yards\u2019 published lists \u2014 try a shorter word, or widen the filters above.</div>';
  compareSuggest.style.display = '';
}

function pickSuggestion(i) {
  const item = suggestItems[i];
  if (!item) return;
  compareInput.value = item.display;
  hideCompareSuggest();
  openPriceCompare(item.display);
}

/** Enter / the Compare button resolve to a real entry: the highlighted one,
 *  an exact name match, else the best current suggestion. Nothing matching
 *  keeps the "no matching part" row up instead of opening an empty sheet. */
function resolveAndCompare() {
  const q = compareInput.value.trim().toLowerCase();
  if (!q) { renderCompareSuggest(); return; }
  if (suggestActive >= 0) { pickSuggestion(suggestActive); return; }
  // The exact-name match reads the yards' lists — wait for any still loading.
  const w = activeZipCoords ? ensurePricingFor(getYardsView().shown.map(y => y.location)) : null;
  if (w) { w.then(resolveAndCompare); return; }
  const exact = getPartIndex().byName.get(q);
  if (exact) {
    compareInput.value = exact.display;
    hideCompareSuggest();
    openPriceCompare(exact.display);
    return;
  }
  renderCompareSuggest();
  if (suggestItems.length) pickSuggestion(0);
}

compareInput.addEventListener('input', renderCompareSuggest);
compareInput.addEventListener('focus', renderCompareSuggest);
// mousedown (not click) so the pick wins the race against the input's blur.
compareSuggest.addEventListener('mousedown', e => {
  const item = e.target.closest('.compare-suggest-item');
  if (item) { e.preventDefault(); pickSuggestion(+item.dataset.i); }
});
compareInput.addEventListener('keydown', e => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!suggestItems.length) { renderCompareSuggest(); if (!suggestItems.length) return; }
    e.preventDefault();
    const d = e.key === 'ArrowDown' ? 1 : -1;
    suggestActive = (suggestActive + d + suggestItems.length) % suggestItems.length;
    [...compareSuggest.children].forEach((el, i) => el.classList.toggle('active', i === suggestActive));
    const active = compareSuggest.children[suggestActive];
    if (active) active.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    resolveAndCompare();
  } else if (e.key === 'Escape') {
    hideCompareSuggest();
  }
});
compareInput.addEventListener('blur', () => setTimeout(hideCompareSuggest, 150));
document.getElementById('compare-go').addEventListener('click', resolveAndCompare);

/* ===== PART-FIRST SEARCH ("I need an alternator") =====
 * Inverts the Live grid: the user names a PART and THEIR car; we list every
 * donor vehicle in range carrying a part that fits, each row wearing an
 * honest confidence tier:
 *   "Verified fit"  — the family's part application was cross-checked against
 *                     public part-number fitment data (research notes in the
 *                     repo), AND this donor's engine is confirmed (VIN decode
 *                     or the model only ever came with the family engine).
 *   "Likely fit"    — same engine family / same generation, so it very likely
 *                     carries over — but either the application or this
 *                     donor's engine wasn't individually verified. The row
 *                     says what's missing. NEVER an unqualified "fits".
 * Data: docs/data/interchange.json (engine families + platform groups built
 * by the scraper), plus each donor's own part rows for generation windows.
 * Free vs Pro: search is free inside the free radius; the existing gates
 * (distance cap, blurred eBay values) apply unchanged. */
let interchangeData = null;
let _interchangeFetch = null;
function loadInterchange() {
  if (interchangeData) return Promise.resolve(interchangeData);
  if (!_interchangeFetch) {
    _interchangeFetch = fetch(DATA_BASE + 'data/interchange.json')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { interchangeData = d; return d; })
      .catch(() => null);
  }
  return _interchangeFetch;
}

/* Mirrors the scraper's _squash_model: lowercase alphanumerics, leading make
 * token dropped, trailing "pickup" dropped when something remains. */
function pfSquash(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function pfSquashModel(model, make) {
  let sm = pfSquash(model);
  const mk = pfSquash(make);
  if (mk && sm.startsWith(mk) && sm.length > mk.length) sm = sm.slice(mk.length);
  if (sm.endsWith('pickup') && sm.length > 'pickup'.length) sm = sm.slice(0, -'pickup'.length);
  return sm;
}
/* app = [make, model, yrLo, yrHi, sole, ambigNote] (engine families) or
 * [make, model, yrLo, yrHi] (platform groups). Model may end in "*". */
function pfAppMatches(app, year, make, model) {
  if (!(app[2] <= year && year <= app[3])) return false;
  const mk = String(make || '').toLowerCase();
  if (!app[0].toLowerCase().split('|').includes(mk)) return false;
  // Try both the make-stripped and raw squashes: a 'Ram 2500' under make
  // 'Ram' must keep its leading 'ram' or the 'Ram*' pattern never matches.
  const cands = [pfSquashModel(model, make), pfSquashModel(model, '')];
  const prefix = app[1].endsWith('*');
  const am = pfSquash(prefix ? app[1].slice(0, -1) : app[1]);
  return prefix ? cands.some(sm => sm.startsWith(am)) : cands.includes(am);
}
/* Factory generation windows (PART_CATALOG_SPEC §5.1). A same-model donor
 * fits a class-B/C/D category when seeker and donor years share ONE window.
 * Alias spellings ("Ram Pickup", "Suburban 1500") ship as their own rows,
 * so a plain squash-keyed map resolves every feed spelling. */
let _pfGenMap = null;
function pfGenWindows(make, model) {
  if (!interchangeData || !interchangeData.modelGenerations) return null;
  if (!_pfGenMap) {
    _pfGenMap = new Map();
    for (const [gmk, gmd, wins] of interchangeData.modelGenerations) {
      _pfGenMap.set(pfSquash(gmk) + '|' + pfSquashModel(gmd, gmk), wins);
    }
  }
  const mk = pfSquash(make);
  return _pfGenMap.get(mk + '|' + pfSquashModel(model, make))
    || _pfGenMap.get(mk + '|' + pfSquashModel(model, ''))
    || null;
}
function pfGenWindow(make, model, year) {
  const wins = pfGenWindows(make, model);
  if (wins) for (const w of wins) { if (year >= w[0] && year <= w[1]) return w; }
  return null;
}

/* Engine-assembly yard quotes are cylinder-tiered on most price lists
 * ("ENGINE 4 CYL", "ENGINE (NO ACC) 8-10", "ENGINE - 8CYL & UP") — prefer
 * the row matching the chosen family's cylinder count before the generic
 * complete-engine rows. */
function pfEngineQuoteVariants(cyl) {
  if (!cyl) return [];
  if (cyl >= 8) {
    return ['engine 8 cyl', 'engine 8 cly', 'engine (no acc) 8-10',
            '8cyl & up', 'engine 6.0 & above'];
  }
  return [`engine ${cyl} cyl`, `engine ${cyl} cly`, 'engine (no acc) 3-6',
          'engine - 4cyl - 6cyl', 'engine 5.9 and below',
          'engine 3&4 cylinder'];
}

function pfParseEngine(s) {
  if (!s) return { l: null, cyl: null };
  const sl = String(s).toLowerCase();
  const lm = sl.match(/(\d+\.\d+)\s*l/);
  const cm = sl.match(/(\d+)[\s-]*cyl/);
  return { l: lm ? parseFloat(lm[1]) : null, cyl: cm ? parseInt(cm[1], 10) : null };
}
/* true = decode confirms the family engine; false = denies; null = no data. */
function pfEngineVerdict(engineStr, fam) {
  if (engineStr && /diesel/i.test(engineStr)) return false;
  const { l, cyl } = pfParseEngine(engineStr);
  if (l == null) return null;
  if (!fam.liters.some(want => Math.abs(l - want) < 0.05)) return false;
  if (cyl != null && fam.cyl != null && cyl !== fam.cyl) return false;
  return true;
}
/* "2004–2008" (part-row fits provenance) -> [2004, 2008] or null. */
function pfParseFits(fits) {
  const m = String(fits || '').match(/(\d{4})\s*[–-]\s*(\d{4})/);
  return m ? [parseInt(m[1], 10), parseInt(m[2], 10)] : null;
}
/* VIN model-year character (position 10, 49 CFR 565): a 30-year cycle from
 * 1980 (A=1980/2010 ... Y=2000/2030, 1-9 = 2001-09/2031-39); I, O, Q, U, Z
 * and 0 are never year codes. The cycle resolves toward the listed year
 * (ties go to the later year). null = not a 17-character VIN, or no year
 * code there. Python mirror: scraper/_audit_verified_fits.py vin_model_year. */
const PF_VIN_YEAR_CHARS = 'ABCDEFGHJKLMNPRSTVWXY123456789';
function pfVinModelYear(vin, year) {
  const s = normalizeVinForDedupe(String(vin || ''));
  if (s.length !== 17) return null;
  const i = PF_VIN_YEAR_CHARS.indexOf(s[9]);
  if (i < 0) return null;
  const y = +year || 0;
  let best = null;
  for (let k = -1; k <= 3; k++) {
    const c = 1980 + i + 30 * k;
    const dc = Math.abs(c - y), db = best == null ? Infinity : Math.abs(best - y);
    if (dc < db || (dc === db && c > best)) best = c;
  }
  return best;
}
/* A VIN that can confirm a model year: 17 characters of the VIN alphabet, a
 * year code in position 10, and a correct check digit in position 9. */
const PF_VIN_TRANSLIT = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };
const PF_VIN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
function pfVinValid(vin) {
  const s = normalizeVinForDedupe(String(vin || ''));
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(s) || pfVinModelYear(s, 0) == null) return false;
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const ch = s[i];
    sum += (/\d/.test(ch) ? +ch : PF_VIN_TRANSLIT[ch]) * PF_VIN_WEIGHTS[i];
  }
  const r = sum % 11;
  return s[8] === (r === 10 ? 'X' : String(r));
}
/* CURATION_SPEC §7.2 P0.4 — is the donor the car its listing says? Applies
 * to every row that would be Verified; {ok:false} demotes it to Likely and
 * `warn` (plain text; callers escape) says why. A wrong year can put a donor
 * across a facelift; a vPIC mismatch can mean the lot sign names another
 * car. opts.oem (OEM catalog rows): no VIN that can confirm the year is
 * itself a reason, since those groups are per model year. */
function pfDonorIdentity(v, opts) {
  if (v.vpicMismatch) {
    return { ok: false, warn: 'the yard’s listing doesn’t match the VIN — verify' };
  }
  const y = +v.year || 0;
  const vy = y ? pfVinModelYear(v.vin, y) : null;
  if (vy != null && vy !== y) {
    return { ok: false, warn: `the VIN’s model-year code reads ${vy}, the yard lists ${y} — verify` };
  }
  if (opts && opts.oem && !pfVinValid(v.vin)) {
    return { ok: false, warn: 'no VIN to confirm the model year' };
  }
  return { ok: true, warn: '' };
}
function pfPartRow(v, cat) {
  for (const p of v.topParts || []) {
    const nl = p.name.toLowerCase();
    if (cat.tokens.some(t => nl.includes(t))) return p;
  }
  return null;
}
function pfDateLabel(dateAdded) {
  const d = new Date(String(dateAdded || '').slice(0, 10) + 'T12:00:00');
  return isNaN(d) ? '' : setOutDay(d);
}

let pfCat = null;        // chosen category object
let _pfAwaitShards = false;   // the last search ran before its area's cars were in (afterInventoryChange re-runs it)
let pfChosenFam = null;  // chosen engine family id when the model had several

function pfSaveState() {
  try {
    localStorage.setItem('jh_pf', JSON.stringify({
      cat: pfCat ? pfCat.id : '', year: document.getElementById('pf-year').value,
      make: document.getElementById('pf-make').value,
      model: document.getElementById('pf-model').value,
    }));
  } catch (e) { /* storage full/blocked — state restore is a nicety */ }
}

/* Pickers: makes/models come from the live inventory UNSCOPED (your car is
 * wherever you are), merged with the interchange table's own applications so
 * a car no yard currently has (e.g. MR2 Spyder) is still pickable. */
function pfPopulatePickers() {
  const ySel = document.getElementById('pf-year');
  if (!ySel.options.length) {
    const now = new Date().getFullYear() + 1;
    ySel.innerHTML = '<option value="">Year</option>' + Array.from(
      { length: now - 1979 }, (_, i) => `<option>${now - i}</option>`).join('');
  }
  const mSel = document.getElementById('pf-make');
  const prev = mSel.value;
  const makes = new Set();
  for (const v of liveInventory) {
    if (v.make && !JUNK_MAKES.has(v.make.toLowerCase())) makes.add(canonicalMake(v.make));
  }
  if (interchangeData) {
    for (const f of interchangeData.engineFamilies) {
      for (const a of f.apps) a[0].split('|').forEach(mk => makes.add(mk));
    }
  }
  mSel.innerHTML = '<option value="">Make</option>' +
    [...makes].sort().map(m => `<option>${escapeHtml(m)}</option>`).join('');
  if (prev && makes.has(prev)) mSel.value = prev;
  pfPopulateModels();
}
function pfPopulateModels() {
  const make = document.getElementById('pf-make').value;
  const mSel = document.getElementById('pf-model');
  const prev = mSel.value;
  if (!make) {
    mSel.innerHTML = '<option value="">Model</option>';
    mSel.disabled = true;
    return;
  }
  const models = new Map(); // squashed -> display
  const yr = yearVal('pf-year');
  for (const v of liveInventory) {
    if (canonicalMake(v.make) !== make || !v.model || isNoPickModel(v.make, v.model)) continue;
    if (!modelFitsYears(v.make, v.model, yr, yr)) continue;
    const disp = canonicalModel(v.make, v.model);
    const key = pfSquashModel(disp, make);
    if (key && !models.has(key)) models.set(key, disp);
  }
  if (interchangeData) {
    const pools = [...interchangeData.engineFamilies,
                   ...interchangeData.platformGroups.map(g => ({ apps: g.apps }))];
    // Curated nameplates: with a year chosen (and spans published), only
    // names whose own interchange years reach within a year of it.
    const yrOk = (a) => !(modelYearSpans && yr) || !(Number(a[2]) && Number(a[3])) || (a[2] - 1 <= yr && a[3] + 1 >= yr);
    for (const f of pools) {
      for (const a of f.apps) {
        if (!a[0].split('|').includes(make) || a[1].endsWith('*') || !yrOk(a)) continue;
        const key = pfSquash(a[1]);
        if (key && !models.has(key)) models.set(key, a[1]);
      }
    }
  }
  // The car already chosen is never dropped by the year filter.
  if (prev && ![...models.values()].includes(prev)) models.set(pfSquash(prev), prev);
  mSel.innerHTML = '<option value="">Model</option>' +
    [...models.values()].sort((a, b) => a.localeCompare(b))
      .map(m => `<option>${escapeHtml(m)}</option>`).join('');
  mSel.disabled = false;
  if (prev && [...models.values()].includes(prev)) mSel.value = prev;
}

/* Part combobox: tap-to-browse the full category list, type to narrow —
 * same pattern as the price-compare input. */
/* How a category finds donors, in the suggestion list (spec §3 classes):
 * engine = engine family; combo = same generation + engine; exact = same
 * generation only; body = body / interior (platform groups + generation). */
function pfKindText(kind) {
  return kind === 'engine' ? 'engine-driven' : kind === 'combo' ? 'by generation + engine'
    : kind === 'exact' ? 'same generation only' : 'body / interior';
}
const pfPartInput = document.getElementById('pf-part');
/* The part field is a one-line textarea that grows, so a long part name
 * ("ECM / PCM (engine computer)") wraps instead of being cut off at large
 * text sizes. Enter never adds a line. */
function pfFitPart() {
  if (!pfPartInput.offsetParent) return;   // hidden tab: fit when shown
  pfPartInput.style.height = 'auto';
  pfPartInput.style.height = pfPartInput.scrollHeight + 2 + 'px';
}
function pfSetPartText(t) { pfPartInput.value = t; pfFitPart(); }
pfPartInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
pfPartInput.addEventListener('input', pfFitPart);
window.addEventListener('resize', pfFitPart);
const pfPartSuggest = document.getElementById('pf-part-suggest');
function pfRenderPartSuggest() {
  if (!interchangeData) return;
  const q = pfPartInput.value.trim().toLowerCase();
  const cats = interchangeData.categories.filter(c =>
    !q || c.label.toLowerCase().includes(q) || c.tokens.some(t => t.includes(q)));
  pfPartSuggest.innerHTML = cats.length
    ? cats.map(c => `<div class="compare-suggest-item" role="option" data-cat="${c.id}">
        <span>${escapeHtml(c.label)}</span>
        <span class="csi-count">${pfKindText(c.kind)}</span>
      </div>`).join('')
    : '<div class="compare-suggest-empty">No matching part — interchange currently covers the parts in this list. More families land as they\u2019re verified.' + pfAskHtml('part') + '</div>';
  pfPartSuggest.style.display = '';
  pfPartInput.setAttribute('aria-expanded', 'true');
}
function pfHidePartSuggest() {
  pfPartSuggest.style.display = 'none';
  pfPartInput.setAttribute('aria-expanded', 'false');
}
pfPartInput.addEventListener('focus', () => { loadInterchange().then(pfRenderPartSuggest); });
pfPartInput.addEventListener('input', () => {
  pfCat = null;  // typed text invalidates the picked category until re-chosen
  pfRenderPartSuggest();
});
pfPartInput.addEventListener('blur', () => setTimeout(pfHidePartSuggest, 150));
pfPartSuggest.addEventListener('mousedown', e => {
  // Coverage ask inside the "no matching part" row: mousedown (not click)
  // so the input's blur-hide doesn't eat the tap. Form lands in #pf-results.
  const ask = e.target.closest('.pfc-ask');
  if (ask) {
    e.preventDefault();
    pfHidePartSuggest();
    pfCoverageOpen('part', null);
    return;
  }
  const item = e.target.closest('.compare-suggest-item');
  if (!item) return;
  e.preventDefault();
  pfCat = interchangeData.categories.find(c => c.id === item.dataset.cat) || null;
  pfSetPartText(pfCat ? pfCat.label : '');
  pfChosenFam = null;
  pfHidePartSuggest();
  pfMaybeSearch();
});

/* Engine-family chooser chips: a model that offered several family engines
 * in that year can't be guessed at — the seeker tells us which engine. */
function pfRenderEngineChips(fams) {
  const wrap = document.getElementById('pf-engine');
  if (!fams || fams.length <= 1) {
    wrap.style.display = 'none';
    wrap.innerHTML = '';
    return;
  }
  wrap.style.display = '';
  // The escape hatch matters as much as the chips: these are only the
  // engines we have interchange data FOR — a model could carry an engine we
  // don't cover yet (e.g. a 2005 Camry 3.0 V6). Picking the wrong family
  // sends someone on a wasted drive, so "not listed" is always offered.
  wrap.innerHTML =
    '<span class="pf-engine-label">This model came with more than one engine — which one is in YOUR car? (Check the emissions sticker or engine cover; guessing wrong wastes the drive.)</span>'
    + fams.map(f => `<button type="button" class="pf-chip ${pfChosenFam === f.id ? 'active' : ''}" data-fam="${f.id}">${escapeHtml(f.label)}</button>`).join('')
    + `<button type="button" class="pf-chip ${pfChosenFam === '__none__' ? 'active' : ''}" data-fam="__none__">My engine isn\u2019t listed</button>`;
}
document.getElementById('pf-engine').addEventListener('click', e => {
  const chip = e.target.closest('.pf-chip');
  if (!chip) return;
  pfChosenFam = chip.dataset.fam;
  pfRunSearch();
});

function pfSeeker() {
  return {
    year: parseInt(document.getElementById('pf-year').value, 10) || 0,
    make: document.getElementById('pf-make').value,
    model: document.getElementById('pf-model').value,
  };
}
function pfMaybeSearch() {
  // The car is OPTIONAL now: part + car runs the fitment search, part alone
  // runs browse mode (every nearby car carrying the part). Any change with a
  // part picked re-renders whichever mode the inputs imply.
  if (pfCat) pfRunSearch();
}

function pfTierChip(tier, src) {
  // src: undefined = hand-curated data (unchanged wording); 'oem' = the
  // carmaker's parts catalog; 'aftermarket' = a rebuilder's unit list.
  if (tier === 'verified') {
    return src === 'oem'
      ? '<span class="pf-tier pf-tier-verified" title="Verified = the carmaker\u2019s parts catalog lists the same part number for both cars, for every trim and engine of these years. It is not a physical inspection; match the number at the yard.">Verified fit</span>'
      : '<span class="pf-tier pf-tier-verified" title="This part application was cross-checked against public part-number fitment data, and this donor\u2019s engine is confirmed. Still match the part number at the yard.">Verified fit</span>';
  }
  if (src === 'oem') {
    return '<span class="pf-tier pf-tier-likely" title="The carmaker\u2019s parts catalog lists one part number for both cars on some configurations, not all of them. Check the part number on the car before you pull it.">Likely fits &mdash; check the part number</span>';
  }
  if (src === 'aftermarket') {
    return '<span class="pf-tier pf-tier-likely" title="An aftermarket rebuilder (not the carmaker) sells one unit listed for both cars. Match the engine and the part number (on an alternator, also the amperage on the tag) before you pull it.">Likely fits &mdash; check the part number</span>';
  }
  if (src === 'same-engine') {
    // Hand engine family only, donor a different model (owner, 2026-11-09):
    // the engine matches, the accessory on it often doesn't.
    return '<span class="pf-tier pf-tier-same" title="Same engine, different model. No part-number list we have covers both cars, and accessories often differ between models (bracket, pulley, amperage, plug). Match the part number on both cars before you pull it.">Same engine &mdash; part may differ</span>';
  }
  return '<span class="pf-tier pf-tier-likely" title="Same model and generation, or the same engine in the same model, but this exact pairing is not in a published part-number list. Trim and options vary. Check the part number before you pull it.">Likely fit &mdash; verify part #</span>';
}

/* 'Verified fits only' (owner request, 2026-10-23): a pure VIEW filter over
 * the already-rendered list — CSS hides the Likely rows, nothing refetches,
 * and it's free for everyone (it filters a view, it doesn't unlock data).
 * The tier counts always render beside it so filtering never hides that more
 * donors exist. Fitment mode filters by fit tier; engine-browse mode filters
 * by its own tier vocabulary (VIN-confirmed). Spotted-part browse makes no
 * fit claims at all, so it gets no toggle. Default OFF on load; it holds for
 * the session (a view preference), and when a later search has zero verified
 * rows the explicit "flip the toggle off" note keeps that state honest. */
let pfVerifiedOnly = false;
function pfVonlyRowHtml(nVer, nOther, vocab, nSame = 0) {
  // vocab: 'vin' = engine browse; 'engine' = engine-assembly fit search,
  // whose Verified is a confirming VIN decode (no catalog lists engine
  // assemblies); 'fit' = everything else (published part-number lists).
  const verWord = vocab === 'vin' ? 'VIN-confirmed' : 'verified';
  const otherWord = vocab === 'vin' ? 'unconfirmed' : 'likely';
  return `<div class="pf-vonly-row">
      <span class="pf-tier-counts"><strong>${nVer.toLocaleString()}</strong> ${verWord} &middot; <strong>${(nOther - nSame).toLocaleString()}</strong> ${otherWord}${nSame ? ` &middot; <strong>${nSame.toLocaleString()}</strong> same engine` : ''}</span>
      <label class="pf-vonly"><input type="checkbox" id="pf-vonly-cb"${pfVerifiedOnly ? ' checked' : ''}> ${vocab === 'vin' ? 'VIN-confirmed only' : 'Verified fits only'}</label>
    </div>`
    // What 'verified' means, said out loud (honesty audit, 2026-10-23): the
    // definition used to live only in a hover tooltip phone users never see.
    + `<div class="pf-hint">${vocab === 'vin'
        ? 'VIN-confirmed = the donor\u2019s VIN decode shows this engine, not a physical inspection &mdash; still check under the hood at the yard.'
        : vocab === 'engine'
          ? 'Verified = the donor\u2019s VIN decode shows an engine in this family (no catalog lists engine assemblies), not a physical inspection &mdash; match the displacement and check under the hood at the yard.'
          : 'Verified = published catalog fitment data, not a physical inspection &mdash; match the part number at the yard.'}</div>`
    + (nVer === 0
      ? `<div class="pf-vonly-none pf-empty">No ${verWord} donors in range right now &mdash; flip the toggle off to see the ${nOther.toLocaleString()} ${nSame ? 'other' : otherWord} one${nOther === 1 ? '' : 's'}.</div>`
      : '');
}
document.getElementById('pf-results').addEventListener('change', e => {
  if (e.target.id !== 'pf-vonly-cb') return;
  pfVerifiedOnly = e.target.checked;
  // State class is pf-vonly-on, NOT pf-vonly: the label already owns
  // .pf-vonly (display:flex + white-space:nowrap), and putting that class on
  // the results container inherited nowrap into every line — the header grew
  // past the viewport and iOS zoomed the whole page out to fit it.
  document.getElementById('pf-results').classList.toggle('pf-vonly-on', pfVerifiedOnly);
  // The yards card counts only the rows the list shows: count again; the
  // forecast redraws with the specs that view shows.
  pfPlanRefresh();
  pfPlanForecastMount();
  track(pfVerifiedOnly ? 'pf-verified-only-on' : 'pf-verified-only-off');
});

/* ===== BROWSE MODE (owner request, 2026-10): part chosen, no car =========
 * Lists every nearby car CARRYING the part — the old Live-tab spotted-part
 * filter's job, now living where parts people look. No fit claims are made
 * (there's no seeker car to claim against). Per rule class:
 *   - engine-class categories (engine assembly, alternator, starter, coils):
 *     browse keys off the ENGINE-FAMILY data — pick a family ("Vortec 5.3"),
 *     donors are cars whose applications match it, with VIN-decode
 *     confirmation badges. This is the "any LS/5.3 near me" flow.
 *   - body/platform categories: spotted-part semantics — cars whose
 *     valuable-parts list names the part (same matching the Live filter had).
 *   - combo/exact (transmissions, ECM, radio): spotted semantics too, but
 *     the valuable-parts data rarely tracks them — the honest empty state
 *     points at adding a car to run the fit search instead.
 * Partial car fields (just a make, say) act as plain filters on the browse
 * list, never as fit claims. */
function pfRenderBrowseFamPicker() {
  const wrap = document.getElementById('pf-engine');
  wrap.style.display = '';
  const fams = [...interchangeData.engineFamilies]
    .sort((a, b) => a.label.localeCompare(b.label));
  wrap.innerHTML =
    '<span class="pf-engine-label">Browsing by engine — which engine are you hunting? Donors are matched by engine family, not by keyword.</span>'
    // A native select can't wrap a long engine name, so a wrapping label
    // shows the choice and the (transparent) select on top takes the tap.
    + '<span class="pf-select-wrap"><span class="pf-select-label" aria-hidden="true">'
    + escapeHtml((fams.find(f => f.id === pfChosenFam) || {}).label || 'Pick an engine\u2026') + '</span>'
    + '<select id="pf-browse-fam" class="pf-browse-fam" aria-label="Engine to hunt">'
    + '<option value="">Pick an engine&hellip;</option>'
    + fams.map(f => `<option value="${f.id}" ${pfChosenFam === f.id ? 'selected' : ''}>${escapeHtml(f.label)}</option>`).join('')
    + '</select></span>';
}
document.getElementById('pf-engine').addEventListener('change', e => {
  if (e.target.id === 'pf-browse-fam') {
    pfChosenFam = e.target.value || null;
    pfRunSearch();
  }
});

/* What people search for, as aggregate counters only (events_daily rows
 * like pf/alternator and pf-car/honda-civic — a part category id and a
 * make-model slug, never a user id). The daily email ranks them so the
 * parts table gets curated where the demand is. */
function pfSearchSignal(s) {
  try {
    if (pfCat && pfCat.id) sendEvent('pf/' + String(pfCat.id).toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 40));
    if (s && s.make && s.model) {
      const slug = (s.make + '-' + s.model).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
      if (slug) sendEvent('pf-car/' + slug);
    }
  } catch (e) { /* analytics must never break the app */ }
}
/* One search = one count. pfRunSearch re-renders on every sort, lazy file,
 * radius change and second tap; only the first render of a given part + car
 * is a search (2026-11-12: one search was counted four times). */
function pfCountSearch(mode, s) {
  const key = [mode, pfCat && pfCat.id, s && s.year, s && s.make, s && s.model].map(x => String(x || '').toLowerCase()).join('|');
  if (!pfSearchIsNew(key)) return false;
  track(mode === 'browse' ? 'part-browse' : 'part-first-search');
  pfSearchSignal(s);
  return true;
}
function pfRunBrowse(s) {
  const out = document.getElementById('pf-results');
  pfCountSearch('browse', s);
  pfSaveState();
  const radius = effectiveRadiusMi();
  const unlocked = isPro();
  const sMakeOk = v => !s.make || canonicalMake(v.make) === s.make;
  const sModelOk = v => !s.model
    || pfSquashModel(canonicalModel(v.make, v.model), v.make)
       === pfSquashModel(s.model, s.make);
  const sYearOk = v => !s.year || v.year === s.year;
  const inScope = v => {
    if (!sMakeOk(v) || !sModelOk(v) || !sYearOk(v)) return false;
    const d = vehicleDistanceMi(v);
    return !(radius && (d == null || d > radius));
  };
  const rows = [];
  let fam = null;
  let headTop = '';

  if (pfCat.kind === 'engine') {
    // Family browse: donors by engine-family application lists + VIN decode,
    // never by a "spotted" keyword (the parts DB doesn't track engines).
    pfRenderBrowseFamPicker();
    fam = interchangeData.engineFamilies.find(f => f.id === pfChosenFam);
    if (!fam) {
      out.innerHTML = '<div class="pf-empty">Browsing without a car: pick the engine you\u2019re hunting above and we\u2019ll list every nearby car that came with it. Or add your car (year, make, model) to run the fit search instead.</div>';
      return;
    }
    for (const v of liveInventory) {
      if (!inScope(v)) continue;
      const app = fam.apps.find(a => pfAppMatches(a, v.year, canonicalMake(v.make), v.model));
      if (!app) continue;
      const ex = extrasFor(v);
      const verdict = pfEngineVerdict(ex ? ex[2] : '', fam);
      if (verdict === false) continue;  // decode says a different engine
      const engineOk = verdict === true || (verdict === null && !!app[4] && !app[5]);
      const warns = [];
      if (!engineOk) warns.push(`engine not confirmed — this ${escapeHtml(v.model)} also came with other engines; check under the hood before pulling`);
      if (app[5]) warns.push(escapeHtml(app[5]));
      // The VIN-confirmed chip is this view's verified tier, so it fails
      // closed like the fit search: no chip on an ambig app (P0.5: hybrids
      // decode to the family's displacement) or for a donor the VIN says is
      // not the car its listing names (P0.4). The warning still shows.
      let vinOk = verdict === true && !app[5];
      if (vinOk) {
        const id = pfDonorIdentity(v);
        if (!id.ok) { vinOk = false; warns.push(escapeHtml(id.warn)); }
      }
      rows.push({ v, d: vehicleDistanceMi(v), warns,
                  badge: vinOk
                    ? `<span class="pf-tier pf-tier-verified" title="The donor\u2019s VIN decode confirms a ${escapeHtml(fam.label)}.">VIN-confirmed</span>`
                    : '' });
    }
    // Headline is its own line (strong is display:block); the next line starts plainly.
    headTop = `<strong>${rows.length.toLocaleString()} car${rows.length === 1 ? '' : 's'} near you with a ${escapeHtml(fam.label)}</strong> Add your car (year, make, model) above to check what fits.`;
  } else {
    pfRenderEngineChips(null);
    // Spotted-part semantics: the car's valuable-parts list names the part —
    // exactly what the old Live-tab part filter matched on.
    const kws = (pfCat.tokens.length ? pfCat.tokens : [pfCat.label]).map(t => t.toLowerCase());
    for (const v of liveInventory) {
      if (!inScope(v)) continue;
      const hit = (v.topParts || []).find(p => kws.some(t => partQueryHit(p, t)));
      if (!hit) continue;
      rows.push({ v, d: vehicleDistanceMi(v), warns: [], hit, badge: '' });
    }
    headTop = `<strong>Showing all cars with this part near you</strong> Add your car to check what fits. ${rows.length.toLocaleString()} car${rows.length === 1 ? '' : 's'} list${rows.length === 1 ? 's' : ''} ${/s$/.test(pfCat.label) ? '' : 'a '}spotted ${escapeHtml(pfCat.label.toLowerCase())}.`;
  }

  if (!rows.length) {
    const kindNote = (pfCat.kind === 'combo' || pfCat.kind === 'exact')
      ? ` The spotted-parts data tracks smaller carry-out parts, and ${escapeHtml(pfCat.label.toLowerCase().replace(/s?$/, 's'))} mostly aren\u2019t in it — add your car above and the fit search will find donors by ${pfCat.kind === 'combo' ? 'generation and engine' : 'generation'} instead.`
      : ' Yards rotate stock weekly — widen the radius or check back.';
    out.innerHTML = `<div class="pf-empty">No cars within ${radius ? radius + ' mi' : 'range'} ${pfCat.kind === 'engine' ? `carrying a ${escapeHtml(fam.label)}` : `listing a spotted ${escapeHtml(pfCat.label.toLowerCase())}`} right now.${kindNote}</div>`;
    return;
  }

  pfSortRows(rows);
  const CAP = 120;
  let quoteVariants = pfCat.priceTokens.map(t => t.toLowerCase());
  if (pfCat.id === 'engine-assembly' && fam) {
    quoteVariants = pfEngineQuoteVariants(fam.cyl).concat(quoteVariants);
  }
  const filterNote = (s.make || s.model || s.year)
    ? `<div class="pf-caveat">Filtered to ${escapeHtml([s.year || '', s.make || '', s.model || ''].join(' ').trim())} — clear those fields to browse everything.</div>` : '';
  // Engine browse carries its own tier vocabulary (VIN-confirmed vs not), so
  // the view toggle applies there; spotted-part browse makes no claims.
  const nVin = rows.filter(r => r.badge).length;
  out.classList.toggle('pf-vonly-on', pfCat.kind === 'engine' && pfVerifiedOnly);
  out.innerHTML =
    `<div class="pf-results-head">${headTop} ${pfSort === 'new' ? 'Newest arrivals first.' : 'Nearest first.'} Yards track cars, not parts left on them &mdash; a long-sitting donor may be picked over.</div>${(!unlocked && !pfCat.noValue) ? proBoxHtml('See what the same used part goes for online', 'pf-value', '', 'pf-pro-box') : ''}`
    + pfSortRowHtml()
    + (pfCat.kind === 'engine' ? pfVonlyRowHtml(nVin, rows.length - nVin, 'vin') : '')
    + filterNote
    + (pfCat.notes || []).map(n => `<div class="pf-caveat">${escapeHtml(n)}</div>`).join('')
    + rows.slice(0, CAP).map(r => {
      const v = r.v;
      const quote = yardPartQuote(v.location, quoteVariants);
      const priceHtml = quote.status === 'priced'
        ? pfYardPriceHtml(quote, v.location, quoteVariants)
        : `<span class="pf-ebay">${quote.status === 'not-listed' ? 'not on the yard\u2019s published list — ask at the counter' : 'yard posts prices in-store only'}</span>`;
      const worthHtml = (!pfCat.noValue && r.hit)
        ? (unlocked
          ? onlinePriceHtml(r.hit, 'pf-ebay', v, pfCat.perEach ? ' for a set of 4' : '')
          : '')
        : '';
      // Buyer's savings line — only when BOTH sides are real: a published
      // yard price and a value band (Pro; free users would back the band out).
      const saveHtml = (unlocked && !pfCat.noValue && !pfCat.perEach && r.hit && quote.status === 'priced' && r.hit.high - quote.price > 0)
        ? `<span class="pf-save" title="What you\u2019d save over buying this part used online — if the part on this car is good">Save ~${formatPrice(Math.max(0, Math.round(r.hit.low - quote.price)))}&ndash;${formatPrice(Math.round(r.hit.high - quote.price))}</span>`
        : '';
      return pfDonorCardHtml(r, 'pf-browse' + (r.badge ? ' pf-vin' : ''), r.badge, `${worthHtml}${priceHtml}${saveHtml}`);
    }).join('')
    + (rows.length > CAP
      ? `<div class="pf-more">Showing the first ${CAP} of ${rows.length.toLocaleString()} cars — tighten the radius to narrow.</div>`
      : '');
  pfRenderTiles(); pfRevealResults();
}

/* ===== OEM CATALOG + AFTERMARKET LAYERS (CURATION_SPEC §7.4, §12) ========
 * interchange.json carries Verified OEM groups (oemGroups, oemVg) and an
 * index (oemLazy) of per-category files, docs/data/oem/<cat>.json, holding
 * the Likely OEM catalog groups and the DB Electrical aftermarket unit groups
 * (amGroups). A file is fetched the first time its category is searched.
 * Honesty rules (fail closed):
 *  - only a main-file oemGroups entry the validator shipped as "verified"
 *    can render Verified; everything from a lazy file is Likely;
 *  - aftermarket groups are never Verified, never merged into OEM or hand
 *    groups, and always name their unit (and amperage);
 *  - the old keys (platformGroups, engineFamilies) render exactly as before. */
const PF_OEM_LIKELY_HEAD = 'Catalog part numbers shared on some configurations — verify the number';
const PF_AM_HEAD = 'Aftermarket match: one replacement unit is listed for your car and these donors. That list is the rebuilder\u2019s, not the carmaker\u2019s — match the engine and the part number (on an alternator, also the amperage on the tag).';
const PF_AM_HEAD_PART = 'Aftermarket match: one replacement unit is listed for your car and these donors. That list is the rebuilder\u2019s, not the carmaker\u2019s — match the part number and the fittings before you pull.';
let pfOemLazyData = {};   // cat id -> {oemGroups, amGroups} (loaded or failed-empty)
let pfOemLazyWait = {};   // cat id -> in-flight Promise
/* The OEM groups a payload file carries for this shell: oemGroups, which
 * every shell reads, then oemGroups2 (round 9, 2026-11-19): a namespace or
 * gate key an older store shell cannot read correctly ships there, and older
 * shells never look at it. */
function pfOemGroupsOf(d) {
  return [...(d && Array.isArray(d.oemGroups) ? d.oemGroups : []),
    ...(d && Array.isArray(d.oemGroups2) ? d.oemGroups2 : [])];
}
function pfOemLazyLoad(catId) {
  const idx = interchangeData && interchangeData.oemLazy;
  if (!idx || !idx.cats || !idx.cats[catId] || pfOemLazyData[catId]) return null;
  if (!pfOemLazyWait[catId]) {
    const path = /^data\/[a-z0-9/]+\/$/.test(idx.path || '') ? idx.path : 'data/oem/';
    pfOemLazyWait[catId] = fetch(DATA_BASE + path + encodeURIComponent(catId) + '.json')
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
      .then(d => {
        const ok = d && d.cat === catId;
        // A missing or mismatched file is an empty layer: the hand data
        // still renders, and we never retry in a loop.
        pfOemLazyData[catId] = {
          oemGroups: ok ? pfOemGroupsOf(d) : [],
          amGroups: ok && Array.isArray(d.amGroups) ? d.amGroups : [],
        };
        delete pfOemLazyWait[catId];
      });
  }
  return pfOemLazyWait[catId];
}
/* "Toyota catalog" -> "Toyota factory parts catalog #A, #B +N more" */
function pfOemSourceText(label, pns) {
  const brand = String(label || '').replace(/\s*catalog$/i, '') || 'Carmaker';
  const list = [...new Set(pns || [])];
  const shown = list.slice(0, 2).map(p => '#' + p).join(', ');
  return `${brand} factory parts catalog${shown ? ' ' + shown : ''}${list.length > 2 ? ` +${list.length - 2} more` : ''}`;
}
/* "DB Electrical 400-24098 (110 A unit)" */
function pfAmSourceText(g) {
  const amps = g.amps ? ` (${g.amps} A unit)` : '';
  const tr = g.trans === 'AT' ? ', automatic only' : g.trans === 'MT' ? ', manual only' : '';
  return `aftermarket unit: ${g.label || 'aftermarket'} ${g.unit || ''}${amps}${tr}`.replace(/\s+/g, ' ').trim();
}
/* Mirrors aftermarket/groups_am.py parse_engine: liters, cylinders, diesel. */
function pfAmParseEngine(s) {
  const sl = String(s || '').toLowerCase();
  const lm = sl.match(/(\d+\.\d+)\s*l\b/) || sl.match(/(\d+\.\d+)l/);
  const cm = sl.match(/(\d+)[\s-]*cyl/) || sl.match(/\b[vlih](\d{1,2})\b/) || sl.match(/\bw(\d{1,2})\b/);
  return { l: lm ? parseFloat(lm[1]) : null, cyl: cm ? parseInt(cm[1], 10) : null, diesel: sl.includes('diesel') };
}
/* Mirrors groups_am.engine_agrees: true / false when both engines are known,
 * null when either side has no displacement. */
function pfAmEngineAgrees(rowEng, carEng) {
  const r = pfAmParseEngine(rowEng), c = pfAmParseEngine(carEng);
  if (r.l == null || c.l == null) return null;
  if (Math.abs(r.l - c.l) >= 0.05) return false;
  if (r.cyl != null && c.cyl != null && r.cyl !== c.cyl) return false;
  if (r.diesel !== c.diesel) return false;
  return true;
}
/* Mirrors groups_am.car_trans. */
function pfAmCarTrans(s) {
  const sl = String(s || '').toLowerCase();
  if (sl.includes('manual')) return 'MT';
  if (sl.includes('automatic') || sl.includes('cvt') || sl.includes('auto')) return 'AT';
  return null;
}
/* Aftermarket donors for the seeker (engine categories only). A group
 * offers donors when one of its application rows covers the seeker's year,
 * make and model; when the seeker picked an engine family, only rows whose
 * engine agrees with it (or prints none) count. A donor joins on a row whose
 * engine its decode does not contradict. Every row is Likely and names the
 * unit. Cars already in `results` (hand data) keep their row; they gain the
 * unit line. Returns the number of groups that matched the seeker. */
/* AM-GATE BEGIN — gated aftermarket app rows (ops/interchange.md §9).
 * An app row's 6th element limits it to a body style and/or drivetrain the
 * unit list states: {body: "Sedan"} / {drive: "awd"} (a bare string is the
 * older body-only form). Same honesty as the car-card parts table
 * (match_vehicle's body and drive gates): the VIN decode or the yard's
 * listing naming the gate confirms it; a decode naming another body, or
 * exactly one other drive class, rules the donor out; anything else is
 * "if equipped". Nothing is inferred. The decode's body here is the
 * published silhouette class, so a finer gate ("Crew Cab Pickup") can be
 * ruled out by it but only confirmed by the listing.
 * pfAmGate(gates, model, bodyClass, driveType) -> 'confirm' | 'unconfirmed' | 'exclude' */
const PF_AM_SIL = { sedan: 'sedan', saloon: 'sedan', coupe: 'coupe', hatchback: 'hatchback', liftback: 'hatchback',
  wagon: 'wagon', suv: 'suv', 'sport utility': 'suv', crossover: 'suv', pickup: 'pickup', truck: 'pickup',
  van: 'van', minivan: 'van', convertible: 'convertible', cabriolet: 'convertible', roadster: 'convertible' };
const PF_AM_DRIVE = { '4wd': ['4wd', '4x4', 'four-wheel'], awd: ['awd', 'all-wheel'],
  rwd: ['rwd', 'rear-wheel'], fwd: ['fwd', 'front-wheel'] };
function pfAmWord(tok, text) {
  const t = String(tok).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^a-z0-9])' + t + '($|[^a-z0-9])').test(String(text || '').toLowerCase());
}
function pfAmGateParse(g) {
  if (g == null || g === '') return null;
  if (typeof g === 'string') return { body: g };
  return (typeof g === 'object' && (g.body || g.drive)) ? g : null;
}
function pfAmBodyVerdict(body, model, sil) {
  const b = String(body).trim().toLowerCase();
  const sils = [...new Set(Object.keys(PF_AM_SIL).filter(w => pfAmWord(w, b)).map(w => PF_AM_SIL[w]))];
  const gateSil = sils.length === 1 ? sils[0] : null;
  const exact = gateSil && Object.keys(PF_AM_SIL).some(w => PF_AM_SIL[w] === gateSil && w === b);
  const decoded = sil && Object.values(PF_AM_SIL).includes(sil) ? sil : '';
  if (decoded && exact && decoded === gateSil) return 'confirm';            // decode names it
  if (pfAmWord(b, model)) return 'confirm';                                 // listing names it
  if (decoded && gateSil && decoded !== gateSil) return 'exclude';          // decode names another body
  return 'unconfirmed';
}
function pfAmDriveVerdict(drive, model, driveType) {
  const toks = PF_AM_DRIVE[String(drive).toLowerCase()] || [String(drive).toLowerCase()];
  const dt = String(driveType || '').toLowerCase();
  if (dt && toks.some(t => pfAmWord(t, dt))) return 'confirm';
  if (toks.some(t => pfAmWord(t, model))) return 'confirm';
  if (dt) {
    const classes = new Set(Object.keys(PF_AM_DRIVE).filter(c => PF_AM_DRIVE[c].some(t => pfAmWord(t, dt))));
    if (['2wd', '4x2'].some(t => pfAmWord(t, dt))) classes.add('2wd');
    if (classes.size === 1) return 'exclude';  // one class named, not the gate's
  }
  return 'unconfirmed';
}
function pfAmGate(gates, model, bodyClass, driveType) {
  const g = pfAmGateParse(gates);
  if (!g) return 'confirm';
  const vs = [];
  if (g.body) vs.push(pfAmBodyVerdict(g.body, model, bodyClass));
  if (g.drive) vs.push(pfAmDriveVerdict(g.drive, model, driveType));
  if (vs.includes('exclude')) return 'exclude';
  return vs.every(x => x === 'confirm') ? 'confirm' : 'unconfirmed';
}
/* Driven-axle donor gate (hub gate (d), 2026-11-10; Python reference
 * aftermarket/groups_rows.axle_donor_verdict): a front-axle unit needs a
 * donor whose own decode drives the front wheels, a rear-axle unit the rear.
 * AWD/4WD pass; front: only FWD passes, only RWD / only 4x2-2WD / RWD+4x2
 * exclude; rear: RWD (or RWD+4x2) passes, only FWD excludes; anything else
 * (blank, mixed, unrecognised, rear + 4x2 only) stays 'check'. */
function pfAmDriveClasses(driveType) {
  const dt = String(driveType || '').toLowerCase();
  const toks = { ...PF_AM_DRIVE, '2wd': ['2wd', '4x2'] };
  return new Set(Object.keys(toks).filter(c => toks[c].some(t => pfAmWord(t, dt))));
}
function pfAmAxleVerdict(axle, driveType) {
  const c = pfAmDriveClasses(driveType);
  const only = (...xs) => c.size === xs.length && xs.every(x => c.has(x));
  if (c.has('awd') || c.has('4wd')) return 'pass';
  if (axle === 'front') {
    if (only('fwd')) return 'pass';
    if (only('rwd') || only('2wd') || only('rwd', '2wd')) return 'exclude';
  }
  if (axle === 'rear') {
    if (only('rwd') || only('rwd', '2wd')) return 'pass';
    if (only('fwd')) return 'exclude';
  }
  return 'check';
}
function pfAmGateText(gates) {
  const g = pfAmGateParse(gates);
  if (!g) return '';
  const bits = [];
  if (g.body) bits.push(String(g.body));
  if (g.drive) bits.push(String(g.drive).toUpperCase());
  return bits.join(', ');
}
/* An aftermarket unit's curated note mixes what to check at the car with
 * where the listing comes from. The checks stay on the card; the provenance
 * moves behind "Why it fits". Nothing is dropped: inline + more = the note.
 * Anything not recognised as provenance stays inline (fail safe). */
const PF_AM_PROVENANCE = [
  /^[^;]*?\b(?:is listed for each of these vehicles|lists these vehicles)\b[^;]*;\s*/i,
  /\baftermarket (?:application )?data, not the carmaker's catalog\.?\s*/i,
  /\bOnly the years shown were checked\.?\s*/i,
  /\bNo other unit of the same brand is listed for the same [^.]*? position on these cars\.?\s*/i,
  /\bEngines shown are [^.]*\.\s*/i,
];
function pfAmSplitNote(note) {
  let rest = String(note || '');
  const more = [];
  for (const rx of PF_AM_PROVENANCE) {
    const m = rest.match(rx);
    if (!m) continue;
    const t = m[0].trim().replace(/;$/, '.');
    more.push(t.charAt(0).toUpperCase() + t.slice(1));
    rest = rest.slice(0, m.index) + rest.slice(m.index + m[0].length);
  }
  // the rebuilder's own fit notes (vehicle lists, pulley sizes) are reference:
  // behind the fold, unless they name a transmission the note doesn't already
  const fi = rest.search(/\b[A-Z][\w ]*? fit notes:/);
  if (fi >= 0) {
    const fit = rest.slice(fi).trim();
    const head = rest.slice(0, fi);
    if (/transmission only/i.test(fit) && !/transmission only/i.test(head)) {
      // keep it on the card
    } else { more.push(fit); rest = head; }
  }
  rest = rest.replace(/\s+/g, ' ').replace(/^[\s;,.]+/, '').trim();
  if (rest) rest = rest.charAt(0).toUpperCase() + rest.slice(1);
  return { inline: rest, more: more.join(' ') };
}
/* AM-GATE END */
/* OEM-GATE BEGIN — gated OEM catalog app rows (ops/interchange.md, 2026-11-18
 * gates). A Likely OEM group's app may carry the aftermarket row's 6th element,
 * [make, model, lo, hi, null, gate] (position 4 unused): the limits the group's
 * note names for that vehicle-year (curate._gate_runs, validate.gate_problem):
 *   drive "2wd" | "fwd" | "rwd" | "4wd" | "awd" | "a4wd" (classes of ONE drive
 *         family, several joined by "/"); body a silhouette word or a list;
 *   cab "crew cab" ... or a list ["king cab", "crew cab"] (round3-1119);
 *   eng ["3.7L", ...]; fuel "gas" | "hybrid" | "diesel"; trans "MT" | "AT";
 *   drive_not "a4wd" beside drive "4wd" (round3-1119: the page lists the
 *   All-Mode AUTO system under another number; a 4WD decode stays "if
 *   equipped"); eng_not ["2.5L", ...] beside fuel "gas" (round3-1119: the
 *   displacements the part's engine column leaves out, the hybrid's own
 *   among them; a decode naming one rules the donor out, nothing else
 *   changes).
 * Round 4 (2026-11-19, hub decisions): drive_not may stand alone, classes of
 *   one family a same-option sibling number takes ("4wd" beside an AUTO
 *   system): a decode in that family stays "if equipped", one in the other
 *   family confirms, nothing is ruled out; built "2009-08..2010-01" (an open
 *   end left empty, runs joined by ","): the number is listed for those
 *   builds only, which no VIN decode gives, so a built limit is never
 *   confirmed: every donor of that app-year is "if equipped" with "check the
 *   build date on the door sticker". A donor whose VIN decode names another
 *   make or model year than its listing (v.vpicMismatch) is never a plain
 *   row either: "this car's listing and VIN disagree, check the car".
 * Round 5 (2026-11-19): drive_basis "sibling" with drive_sib (the drive the
 *   page lists a separate number for, same option): the drive is inferred,
 *   so the line says "the catalog lists a separate AWD number for this
 *   option, so this part is read as 2WD only"; same gate verdicts as before.
 * Same honesty as the aftermarket gate above and the car-card parts table
 * (match_vehicle's drive, body and manual gates): the donor's own VIN decode
 * or listing naming the limit confirms it; one naming something else rules
 * the donor out (it is not offered); nothing on the car to say either way is
 * "if equipped": the donor is offered with a line that names the limit and
 * says to check the car. Nothing is inferred. One exception, the parts
 * table's (§22.10 gas-only rows): a "gas" limit rules out a donor whose
 * listing or VIN trim/series says hybrid, or whose decode names another fuel,
 * and otherwise counts as met. A decode naming both drive families ("2WD/4WD")
 * stays "if equipped".
 * pfOemGate(gate, v, ex) -> { verdict: 'confirm' | 'unconfirmed' | 'exclude', keys } */
const PF_OEM_TWO = ['2wd', 'fwd', 'rwd'];
const PF_OEM_CABS = { 'crew cab': ['crew cab', 'crewcab'], 'king cab': ['king cab', 'kingcab'], 'extended cab': ['extended cab', 'ext cab', 'extcab'], 'regular cab': ['regular cab', 'reg cab'], supercab: ['supercab', 'super cab'], supercrew: ['supercrew', 'super crew'], 'double cab': ['double cab'], 'quad cab': ['quad cab'], crewmax: ['crewmax', 'crew max'], 'access cab': ['access cab'], 'club cab': ['club cab'] };
const PF_OEM_GATE_NOUN = { drive: 'drivetrain', body: 'body style', cab: 'cab', eng: 'engine', fuel: 'fuel type', trans: 'transmission' };
function pfOemGateParse(g) {
  return g && typeof g === 'object' && !Array.isArray(g) && Object.keys(g).length ? g : null;
}
function pfOemDriveSet(drive) {
  const allow = new Set(String(drive || '').toLowerCase().split('/').filter(Boolean));
  if (allow.has('fwd') && allow.has('rwd')) allow.add('2wd');
  return allow;
}
/* drive_not (round3-1119): the catalog lists the other 4WD system of the same
 * family under another number ("4wd" beside an All-Mode "AUTO" number, gate
 * drive_not "a4wd"). No decode or listing says which system a car has, so
 * what would confirm the drive stays "if equipped". */
function pfOemDriveVerdict(drive, model, driveType, driveNot) {
  const v = pfOemDriveVerdict1(drive, model, driveType);
  return v === 'confirm' && driveNot ? 'unconfirmed' : v;
}
function pfOemDriveVerdict1(drive, model, driveType) {
  const allow = pfOemDriveSet(drive);
  const two = [...allow].every(c => PF_OEM_TWO.includes(c));
  const ok = c => allow.has(c) || (allow.has('2wd') && (c === 'fwd' || c === 'rwd'));
  const cls = pfAmDriveClasses(driveType);
  const one = cls.size === 1 ? [...cls][0] : '';
  if (one && ok(one)) return 'confirm';                                      // decode names it
  const toks = c => (c === '2wd' ? ['2wd', '4x2'] : PF_AM_DRIVE[c] || []);   // 'a4wd' has no word
  if ([...allow].some(c => toks(c).some(t => pfAmWord(t, model)))) return 'confirm';   // listing names it
  if (!one) return 'unconfirmed';                       // no decode, or one naming several classes
  if (two === (one === '4wd' || one === 'awd')) return 'exclude';   // the other drive family
  if (two && one === '2wd') return 'unconfirmed';       // "4x2" does not say front or rear
  if (allow.has('a4wd')) return 'unconfirmed';          // All-Mode 4WD is not in a decode
  return 'exclude';                                     // one class named, not the limit's
}
/* drive_not alone (round 4): the drive classes of one family the page lists
 * under another number for the same option, beside another system of that
 * family the number may still fit (part-time 4WD vs All-Mode AUTO). A decode
 * never says which system, so that family stays "if equipped"; the other
 * family confirms; nothing is ruled out. */
function pfOemDriveNotVerdict(driveNot, model, driveType) {
  const not = pfOemDriveSet(driveNot);
  const four = [...not].every(c => !PF_OEM_TWO.includes(c));
  const cls = pfAmDriveClasses(driveType);
  const one = cls.size === 1 ? [...cls][0] : '';
  if (!one) return 'unconfirmed';
  const oneFour = one === '4wd' || one === 'awd';
  return oneFour === four ? 'unconfirmed' : 'confirm';
}
/* built (round 4): "2009-08..2010-01,2010-06.." -> "08/2009-01/2010, from 06/2010" */
function pfOemBuiltText(built) {
  const mm = s => { const m = /^(\d{4})-(\d{2})$/.exec(s || ''); return m ? `${m[2]}/${m[1]}` : ''; };
  return String(built || '').split(',').map(run => {
    const [a, b] = run.split('..');
    if (mm(a) && mm(b)) return `${mm(a)}-${mm(b)}`;
    if (mm(a)) return `from ${mm(a)}`;
    if (mm(b)) return `to ${mm(b)}`;
    return '';
  }).filter(Boolean).join(', ');
}
function pfOemBodyVerdict(body, model, sil) {
  const vs = (Array.isArray(body) ? body : [body]).map(b => pfAmBodyVerdict(b, model, sil));
  if (vs.includes('confirm')) return 'confirm';
  return vs.length && vs.every(x => x === 'exclude') ? 'exclude' : 'unconfirmed';
}
function pfOemCabsIn(text) {
  return new Set(Object.keys(PF_OEM_CABS).filter(k => PF_OEM_CABS[k].some(t => pfAmWord(t, text))));
}
function pfOemCabVerdict(cab, v) {
  // the listing, the VIN series, and the VIN trim when it is one trim; cab is
  // one cab or (round3-1119) a list of the cabs the number is listed for
  const allow = new Set(Array.isArray(cab) ? cab : [cab]);
  const named = pfOemCabsIn([v.model, v.vpicSeries, v.vpicTrimQuality === 'usable' ? v.vpicTrim : ''].filter(Boolean).join(' '));
  if (named.size === 1 && allow.has([...named][0])) return 'confirm';
  return named.size && ![...named].some(c => allow.has(c)) ? 'exclude' : 'unconfirmed';
}
function pfOemEngVerdict(eng, carEng) {
  const l = pfAmParseEngine(carEng).l;
  if (l == null) return 'unconfirmed';
  return (Array.isArray(eng) ? eng : [eng]).some(x => Math.abs(parseFloat(x) - l) < 0.05) ? 'confirm' : 'exclude';
}
/* eng_not (round3-1119): a decode naming a listed displacement rules the
 * donor out; anything else (another displacement, no decode) says nothing. */
function pfOemEngNotVerdict(engNot, carEng) {
  const l = pfAmParseEngine(carEng).l;
  if (l == null) return 'confirm';
  return (Array.isArray(engNot) ? engNot : [engNot]).some(x => Math.abs(parseFloat(x) - l) < 0.05) ? 'exclude' : 'confirm';
}
/* pfAmCarTrans, except that an automated manual (AMT) is an automatic, as in
 * the parts table's manual gate. */
function pfOemCarTrans(s) {
  return /automated/i.test(String(s || '')) ? 'AT' : pfAmCarTrans(s);
}
function pfOemTransVerdict(trans, carTrans) {
  const tr = pfOemCarTrans(carTrans);
  if (!tr) return 'unconfirmed';
  return tr === trans ? 'confirm' : 'exclude';
}
/* 'hybrid' | 'diesel' | 'other' (an electric, gas-cylinder or fuel-cell
 * decode) | '' (nothing on the car says another fuel than gasoline). The
 * hybrid words are read where the parts table reads them: the listing, the
 * VIN series, and the VIN trim when it is one trim. */
function pfOemCarFuel(v, ex) {
  const name = [v.model, v.vpicSeries, v.vpicTrimQuality === 'usable' ? v.vpicTrim : ''].filter(Boolean).join(' ').toLowerCase();
  const eng = String((ex && ex[extraIdx.engine]) || '').toLowerCase();
  if (/\bhybrid\b/.test(name) || /\bhybrid\b/.test(eng)) return 'hybrid';
  if (/\bdiesel\b/.test(name) || /\bdiesel\b/.test(eng)) return 'diesel';
  if (/\belectric\b|natural gas|\bcng\b|propane|\blpg\b|fuel cell/.test(eng)) return 'other';
  return '';
}
function pfOemFuelVerdict(fuel, v, ex) {
  const f = pfOemCarFuel(v, ex);
  if (fuel === 'gas') return f ? 'exclude' : 'confirm';
  if (f === fuel) return 'confirm';
  return f === 'hybrid' || f === 'diesel' ? 'exclude' : 'unconfirmed';
}
function pfOemGate(gate, v, ex) {
  const g = pfOemGateParse(gate);
  if (!g) return { verdict: 'confirm', keys: [] };
  const vs = {};
  if (g.drive) vs.drive = pfOemDriveVerdict(g.drive, v.model, v.vpicDriveType, g.drive_not);
  else if (g.drive_not) vs.drive = pfOemDriveNotVerdict(g.drive_not, v.model, v.vpicDriveType);
  if (g.built) vs.built = 'unconfirmed';   // no decode gives the build month
  if (g.body) vs.body = pfOemBodyVerdict(g.body, v.model, ex ? ex[extraIdx.body] : '');
  if (g.cab) vs.cab = pfOemCabVerdict(g.cab, v);
  if (g.eng) vs.eng = pfOemEngVerdict(g.eng, ex ? ex[extraIdx.engine] : '');
  if (g.fuel) vs.fuel = pfOemFuelVerdict(g.fuel, v, ex);
  if (g.eng_not && pfOemEngNotVerdict(g.eng_not, ex ? ex[extraIdx.engine] : '') === 'exclude') vs.fuel = 'exclude';
  if (g.trans) vs.trans = pfOemTransVerdict(g.trans, ex ? ex[extraIdx.trans] : '');
  const keys = Object.keys(vs);
  if (keys.some(k => vs[k] === 'exclude')) return { verdict: 'exclude', keys: keys.filter(k => vs[k] === 'exclude') };
  const unc = keys.filter(k => vs[k] === 'unconfirmed');
  return { verdict: unc.length ? 'unconfirmed' : 'confirm', keys: unc };
}
/* The limit as the note words it: "2WD", "crew cab, 4WD", "3.7L, gas". */
function pfOemGateText(gate) {
  const g = pfOemGateParse(gate);
  if (!g) return '';
  const bits = [];
  if (g.cab) bits.push(Array.isArray(g.cab) ? g.cab.join('/') : String(g.cab));
  if (g.drive) {
    const a = pfOemDriveSet(g.drive);
    bits.push([...a].every(c => PF_OEM_TWO.includes(c))
      ? (a.size === 1 && a.has('fwd') ? 'FWD' : a.size === 1 && a.has('rwd') ? 'RWD' : '2WD')
      : (g.drive_not === 'a4wd' && a.size === 1 && a.has('4wd')) ? 'part-time 4WD'
      : ['4wd', 'awd', 'a4wd'].filter(c => a.has(c)).map(c => (c === 'a4wd' ? '4WD AUTO' : c.toUpperCase())).join('/'));
  } else if (g.drive_not) {
    const a = pfOemDriveSet(g.drive_not);
    bits.push('not ' + ([...a].every(c => PF_OEM_TWO.includes(c)) ? '2WD'
      : ['4wd', 'awd', 'a4wd'].filter(c => a.has(c)).map(c => (c === 'a4wd' ? '4WD AUTO' : c === '4wd' ? 'part-time 4WD' : 'AWD')).join('/')));
  }
  if (g.body) bits.push((Array.isArray(g.body) ? g.body : [g.body]).join(' or '));
  if (g.eng) bits.push((Array.isArray(g.eng) ? g.eng : [g.eng]).join('/'));
  if (g.trans) bits.push(g.trans === 'MT' ? 'manual' : 'automatic');
  if (g.fuel) bits.push(String(g.fuel));
  if (g.built && pfOemBuiltText(g.built)) bits.push(`built ${pfOemBuiltText(g.built)}`);
  return bits.join(', ');
}
/* The gate without its build window: the limits a car's own data can confirm. */
function pfOemGateNoBuilt(gate) {
  return pfOemGateWithout(gate, ['built']);
}
function pfOemGateWithout(gate, drop) {
  const g = pfOemGateParse(gate);
  if (!g) return g;
  const rest = {};
  for (const k of Object.keys(g)) if (!drop.includes(k)) rest[k] = g[k];
  if (drop.includes('drive')) { delete rest.drive_basis; delete rest.drive_sib; delete rest.drive_not; }
  return pfOemGateParse(rest);
}
/* drive_sib (round 5): the drive a same-option sibling number is listed for */
function pfOemDriveWords(d) {
  const a = pfOemDriveSet(d);
  if (!a.size) return '';
  if ([...a].every(c => PF_OEM_TWO.includes(c))) return a.size === 1 && a.has('fwd') ? 'FWD' : a.size === 1 && a.has('rwd') ? 'RWD' : '2WD';
  return ['4wd', 'awd', 'a4wd'].filter(c => a.has(c)).map(c => (c === 'a4wd' ? '4WD AUTO' : c.toUpperCase())).join('/');
}
/* A donor against the apps of one group that match it: an ungated or
 * confirmed app keeps it as a plain row; else an "if equipped" app keeps it
 * with a line naming the limit; when every matching app is ruled out by the
 * car's own decode or listing, the donor is not offered for this group.
 * Round 5: a drive limit read from a same-option sibling number (drive_basis
 * "sibling") says so in plain words; an app older than round 5 reads that
 * basis as "listed" (only "unchecked" changes its verb). */
const PF_OEM_VIN_MISMATCH = "if equipped: this car's listing and VIN disagree, check the car";
function pfOemDonorGate(apps, v, ex) {
  // round 4: a car whose VIN decode names another make or model year than
  // its listing may not be the car the listing says: never a plain row
  const mism = !!(v && v.vpicMismatch);
  let unc = null;
  for (const a of apps) {
    const r = pfOemGate(a[5], v, ex);
    if (r.verdict === 'confirm') return mism ? { verdict: 'unconfirmed', warn: PF_OEM_VIN_MISMATCH } : { verdict: 'confirm', warn: '' };
    if (r.verdict === 'unconfirmed' && !unc) unc = { r, a };
  }
  if (!unc) return { verdict: 'exclude', warn: '' };
  const g = unc.a[5];
  const sib = g.drive_basis === 'sibling';
  const lines = [];
  const keys = unc.r.keys.filter(k => k !== 'built' && !(sib && k === 'drive'));
  if (keys.length) {
    const nouns = keys.map(k => PF_OEM_GATE_NOUN[k]);
    // a drive limit from the one drive page read ("only 2WD checked") is not
    // the catalog's own statement: say "checked", as the note does
    const verb = g.drive_basis === 'unchecked' ? 'checked' : 'listed';
    lines.push(`this part is ${verb} for ${pfOemGateText(pfOemGateWithout(g, sib ? ['built', 'drive'] : ['built']))} only — this donor's ${nouns.join(' and ')} ${nouns.length > 1 ? "aren't" : "isn't"} confirmed, check the car`);
  }
  if (sib && unc.r.keys.includes('drive')) {
    const other = pfOemDriveWords(g.drive_sib) || 'other-drivetrain';
    lines.push(`the catalog lists a separate ${other} number for this option, so this part is read as ${pfOemDriveWords(g.drive)} only — this donor's drivetrain isn't confirmed, check the car`);
  }
  if (unc.r.keys.includes('built')) {
    lines.push(`this part is listed for cars built ${pfOemBuiltText(g.built)} only — check the build date on the door sticker`);
  }
  if (mism) lines.push("this car's listing and VIN disagree, check the car");
  return { verdict: 'unconfirmed', warn: `if equipped: ${lines.join('; ')}` };
}
/* OEM-GATE END */
function pfAmRows(s, groups, results, radius, fam, specs) {
  let hit = 0;
  for (const g of groups || []) {
    if (g.cat !== pfCat.id || g.src !== 'aftermarket' || !Array.isArray(g.apps)) continue;
    let sRows = g.apps.filter(a => pfAppMatches(a, s.year, s.make, s.model));
    if (fam) {
      sRows = sRows.filter(a => !pfAmParseEngine(a[4]).l
        || fam.liters.some(l => pfAmEngineAgrees(a[4], `${l}L ${fam.cyl || ''}-cyl`) !== false));
    }
    if (!sRows.length) continue;
    hit++;
    // Forecast specs (DONOR MODELS): every application of this unit, Likely
    // (aftermarket rows are never Verified).
    if (specs) for (const a of g.apps) pfSpecPush(specs, a, null, 'likely');
    const srcLine = escapeHtml(pfAmSourceText(g));
    const sEngines = [...new Set(sRows.map(a => a[4]).filter(Boolean))];
    let yours = sEngines.length
      ? `lists your ${s.year} ${s.model} with the ${sEngines.join(' or ')} — match your engine`
      : `lists your ${s.year} ${s.model} without an engine — match your engine`;
    // the seeker's own body/drive is not known here: a unit listed only for
    // some versions of the car says so (gated rows only; never inferred)
    if (sRows.every(a => pfAmGateParse(a[5]))) {
      yours += ` — listed only for ${[...new Set(sRows.map(a => pfAmGateText(a[5])))].join(' or ')}: match yours`;
    }
    for (const v of liveInventory) {
      const vm = canonicalMake(v.make);
      const ex = extrasFor(v);
      // body/drive gates per app row (AM-GATE): a decode naming another body
      // or drive drops that row; a donor with no row left is not offered
      const gated = g.apps.filter(a => pfAppMatches(a, v.year, vm, v.model))
        .map(a => [a, pfAmGate(a[5], v.model, ex ? ex[extraIdx.body] : '', v.vpicDriveType)])
        .filter(([, gv]) => gv !== 'exclude');
      const rows = gated.map(([a]) => a);
      if (!rows.length) continue;
      const axleV = g.drivenAxle ? pfAmAxleVerdict(g.drivenAxle, v.vpicDriveType) : 'pass';
      if (axleV === 'exclude') continue;  // the decode says this donor doesn't drive that axle
      const gateUnconfirmed = !gated.some(([, gv]) => gv === 'confirm');
      const eng = ex ? ex[2] : '';
      const verdicts = rows.map(a => (a[4] ? pfAmEngineAgrees(a[4], eng) : null));
      if (!verdicts.some(x => x !== false)) continue;  // decode says another engine
      const tr = pfAmCarTrans(ex ? ex[3] : '');
      if (g.trans && tr && tr !== g.trans) continue;
      const d = vehicleDistanceMi(v);
      if (radius && (d == null || d > radius)) continue;
      const prev = results.get(v.id);
      if (prev) {
        // hand data wins; a Likely hand row also names the unit
        if (prev.tier !== 'verified' && !prev.warns.includes(srcLine)) prev.warns.push(srcLine);
        // a rebuilder's unit list names both cars: part-number-backed Likely
        if (prev.src === 'same-engine') prev.src = 'aftermarket';
        continue;
      }
      const split = pfAmSplitNote(g.note);
      // the line naming the seeker's car already says "match your engine":
      // a bare "Match the engine" sentence in the note would say it twice
      let inl = split.inline.replace(/^Match the engine[.;]\s*/i, '');
      if (inl) inl = inl.charAt(0).toUpperCase() + inl.slice(1);
      const warns = [inl ? escapeHtml(inl) : '', escapeHtml(yours)].filter(Boolean);
      if (!verdicts.includes(true)) warns.push('engine not confirmed — check under the hood before pulling');
      if (gateUnconfirmed) {
        warns.push(escapeHtml(`if equipped: this unit is listed for ${[...new Set(rows.map(a => pfAmGateText(a[5])))].join(' or ')} only — this donor's body style/drivetrain isn't confirmed, check the car`));
      }
      // 1A rows: options the unit needs and a cosmetic part's paint — said on
      // the row, the row stays Likely and nothing is added to ranking
      // (skipped when the unit's own note already says it: no repeated line)
      const gNote = String(g.note || '');
      if (Array.isArray(g.ifEquipped) && g.ifEquipped.length && !/if equipped/i.test(gNote)) {
        warns.push(escapeHtml(`If equipped: ${g.ifEquipped.join(', ')} — check the donor has it`));
      }
      if (g.cosmetic && !/paint/i.test(gNote)) warns.push('may need paint — match the colour or plan to paint it');
      if (axleV === 'check' && !/drive/i.test(gNote)) {
        warns.push(escapeHtml(`drivetrain not confirmed — check this donor drives its ${g.drivenAxle} wheels`));
      }
      if (pfCat && pfCat.rowWarn) warns.push(escapeHtml(pfCat.rowWarn));
      if (g.trans && !tr) warns.push(`this unit is for ${g.trans === 'AT' ? 'automatic' : 'manual'}-transmission cars — check the transmission`);
      results.set(v.id, { v, d, tier: 'likely', src: 'aftermarket', srcLine, srcMore: split.more ? escapeHtml(split.more) : '', srcUnit: escapeHtml(`${g.label || ''} ${g.unit || ''}`.trim()), warns });
    }
  }
  return hit;
}
/* ===== PARTS TAB, PULL SHEET ROUND 4 (2026-11-06) =====
 * Donor rows are the app's car card: photo when the yard hosts one, row
 * plate, name, the confidence chip up front, yard · distance · set-out, the
 * fit source one tap away, value (Pro), warnings, and Add to pull sheet /
 * Details. The parts the tests parse keep their exact markup: pf-row-card
 * <tier class>, pf-car-name, pf-tier (pfTierChip), pf-note pf-src, pf-warn,
 * .dist. */
let pfSort = 'near';   // 'near' | 'new' (view order; no refetch of data)
function pfSortRows(rows) {
  const byDist = (a, b) => (a.d ?? 1e9) - (b.d ?? 1e9);
  const tierRk = r => (r.tier === 'verified' ? 0 : 1);
  // "Same engine — part may differ" rows list below Verified and below
  // part-number-backed Likely rows, in either sort order.
  const grpRk = r => (r.src === 'same-engine' ? 1 : 0);
  return rows.sort(pfSort === 'new'
    ? (a, b) => (grpRk(a) - grpRk(b)) || (yardDateMs(b.v.dateAdded) - yardDateMs(a.v.dateAdded)) || byDist(a, b)
    : (a, b) => (grpRk(a) - grpRk(b)) || byDist(a, b) || (tierRk(a) - tierRk(b)));
}
function pfSortRowHtml() {
  const b = (k, label) => `<button type="button" class="pf-sort-btn" data-sort="${k}" aria-pressed="${pfSort === k}">${label}</button>`;
  return `<div class="pf-sort" role="group" aria-label="Sort donors">${b('near', 'Nearest')}${b('new', 'Newest arrivals')}</div>`;
}
function pfDonorName(v) {
  return `${v.year} ${escapeHtml(v.make)} ${escapeHtml(v.model.toLowerCase().startsWith(v.make.toLowerCase() + ' ') ? v.model.slice(v.make.length + 1) : v.model)}`;
}
function pfDonorCardHtml(r, cls, chip, valueHtml) {
  const v = r.v, key = vehicleKey(v);
  const ex = extrasFor(v);
  const photo = ex && ex[0] ? photoInfo(ex[0]) : null;
  const dateLbl = pfDateLabel(v.dateAdded);
  const lot = carLotClock(v);   // listed far past the usual stay: say so here too, this is the car someone drives out for
  const trimBadge = notableTrimBadgeHtml(v);
  return `<div class="pf-row-card ${cls}" data-vkey="${escapeHtml(key)}">
      ${cardPhotoHtml(v, key)}
      <div class="cc-head">
        ${rowPlateHtml(v.row)}
        <div class="cc-id">
          <div class="pf-car-line"><span class="pf-car-name">${pfDonorName(v)}</span></div>
          ${chip ? `<div class="pf-chip-line">${chip}</div>` : ''}
          <div class="pf-meta">${escapeHtml(v.location)}${r.d != null ? ` &middot; <span class="dist">${Math.round(r.d)}\u00a0mi</span>` : ''}${dateLbl ? ` &middot; set out ${dateLbl}` : ' &middot; set-out date unknown'}${lot.longListed ? ' ' + longListedChipHtml(lot.daysOn) : ''}${saleBadgeHtml(v.location)}</div>
        </div>
        ${trimBadge ? `<div class="car-badges">${trimBadge}</div>` : ''}
      </div>
      ${r.srcLine ? `<details class="pf-src-more"><summary>Why it fits${r.srcUnit ? ` <span class="pf-src-unit">&middot; ${r.srcUnit}</span>` : ''} <span class="chev-r" aria-hidden="true"></span></summary><div class="pf-note pf-src">Source: ${r.srcLine}</div>${r.srcMore ? `<div class="pf-note pf-src-more-text">${r.srcMore}</div>` : ''}</details>` : ''}
      ${valueHtml ? `<div class="pf-value">${valueHtml}</div>` : ''}
      ${r.warns && r.warns.length ? `<div class="pf-warn">${r.warns.join(' &middot; ')}</div>` : ''}
      <div class="cc-actions">${pullBtnHtml(key)}${cardEndActionsHtml(key)}</div>
    </div>`;
}
/* "Watch for this": a watch on the seeker's own model, limited to the
 * generation we can vouch for, through the same quick-watch path as the
 * rest of the app (free limit, radius and Pro gates unchanged). */
function pfWatchHtml(s, compact) {
  if (!s || !s.make || !s.model) return '';
  const w = pfGenWindow(s.make, s.model, s.year);
  const yrs = w ? `${w[0]}–${w[1]} ` : '';
  return `<div class="pf-watch${compact ? ' pf-watch-compact' : ''}"><p>${compact ? 'Want the next one? Get pinged when' : 'Yards set out new cars every day. Get told when'} another ${escapeHtml(yrs + s.make + ' ' + s.model)} lands near you.${isPro() ? '' : ` <span class="watch-strip-note">${freeDeliveryNote()}</span>`}</p>
    <button type="button" class="btn btn-line pf-watch-btn" data-make="${escapeHtml(s.make)}" data-model="${escapeHtml(s.model)}" data-ymin="${w ? w[0] : ''}" data-ymax="${w ? w[1] : ''}">${ICON.bell} Watch for another ${escapeHtml(s.model)}</button>${proBoxHtml(PRO_PUSH_LINE, 'watch-toast', '', 'strip-pro')}</div>`;
}
function pfWatchClick(btn) {
  const { make, model, ymin, ymax } = btn.dataset;
  const r = addQuickWatch(make, model, ymin ? +ymin : null, ymax ? +ymax : null, 'parts');
  if (r === 'added') { renderAlerts(); checkAndNotify(); showWatchToast(`${make} ${model}`); }
  else if (r === 'exists') showWatchToast(`${make} ${model}`, { manage: true });
  else if (r === 'limit') openUpgradeSheet('watch-limit');
  else if (r === 'no-zip') askZipForWatch(`${make} ${model}`, () => pfWatchClick(btn));
}
/* Start screen tiles: the common carry-out parts, one tap each. */
const PF_TILES = ['alternator', 'starter', 'headlights', 'tail-lights', 'side-mirrors', 'front-seats', 'window-regulator', 'gauge-cluster', 'wheels'];
function pfRenderTiles() {
  const box = document.getElementById('pf-tiles');
  if (!box || !interchangeData) return;
  const cats = PF_TILES.map(id => interchangeData.categories.find(c => c.id === id)).filter(Boolean);
  box.innerHTML = cats.map(c => `<button type="button" class="pf-tile${pfCat && pfCat.id === c.id ? ' on' : ''}" role="listitem" data-cat="${escapeHtml(c.id)}" aria-pressed="${!!(pfCat && pfCat.id === c.id)}"><span class="pf-tile-name">${escapeHtml(c.label)}</span><span class="pf-tile-kind">${c.kind === 'engine' ? 'matched by engine' : c.kind === 'body' ? 'matched by body' : 'matched by generation'}</span></button>`).join('');
}
function pfUpdateWhereSum() {
  const el = document.getElementById('pf-where-sum');
  if (!el) return;
  // A guess or a link's place says so (A PLACE FOR THIS VISIT).
  const zip = _tempPlace ? tempPlaceWords() : localStorage.getItem('jh_zip');
  const r = effectiveRadiusMi();
  el.textContent = activeZipCoords ? `Searching ${r ? 'within ' + r + ' mi of ' : 'everywhere from '}${zip || 'your location'}` : 'Set where to search';
}
/* After a search, bring the results up (the form stays above, unchanged). */
function pfRevealResults() {
  const out = document.getElementById('pf-results');
  if (!out || !document.getElementById('tab-parts').classList.contains('active')) return;
  const top = out.getBoundingClientRect().top;
  if (top > innerHeight * 0.6) window.scrollTo({ top: window.scrollY + top - 80, behavior: 'smooth' });
}
document.getElementById('pf-results').addEventListener('click', e => {
  if (pfPlanClick(e)) return;
  const sort = e.target.closest('.pf-sort-btn');
  if (sort) { pfSort = sort.dataset.sort; track('pf-sort/' + pfSort); pfRunSearch(); return; }
  const watch = e.target.closest('.pf-watch-btn');
  if (watch) { pfWatchClick(watch); return; }
  const heart = e.target.closest('.heart-btn');
  if (heart) { e.preventDefault(); toggleSaved(heart.dataset.vkey); return; }
  const open = e.target.closest('.car-open');
  if (open) { e.preventDefault(); openCarDetail(open.dataset.vkey, open); }
});
document.getElementById('pf-tiles').addEventListener('click', e => {
  const t = e.target.closest('.pf-tile');
  if (!t || !interchangeData) return;
  pfCat = interchangeData.categories.find(c => c.id === t.dataset.cat) || null;
  pfSetPartText(pfCat ? pfCat.label : '');
  pfChosenFam = null;
  pfRenderTiles();
  track('pf-tile/' + t.dataset.cat);
  pfMaybeSearch();
  pfRevealResults();
});
['pf-year', 'pf-make', 'pf-model'].forEach(id => document.getElementById(id).addEventListener('change', () => pfSaveState()));

/* ===== BEST YARDS FOR THIS PART (game plan, 2026-11-19) ==================
 * A card above the fit search's donor list that says which yard to drive
 * to. It counts ONLY the donor rows the list below shows (the same rows, the
 * same radius and gates: the first CAP (120) rows, and only Verified rows while
 * "Verified fits only" is on), grouped by yard. Facts only, per yard:
 *   - "N donor cars", and "M to check first" for rows that carry the list's
 *     own "if equipped" line;
 *   - the newest set-out among the yard's donors (nothing when unknown);
 *   - the yard's own published price for this part (yardPartQuote, the same
 *     lookup the rows use; nothing when the list has none, never estimated);
 *   - "leaves fast here" when lifespanFor says so for one of its donors.
 * Order: Most donor cars (ties: closer yard), or a chip: Closest, Newest
 * arrival, Lowest price (no published price last). A yard whose list has
 * stopped changing (yardListStale: stale or frozen, the app's "List unchanged
 * since" badge) goes after every other yard in every order; its donors stay
 * in the list. Tapping a yard filters the list below to it ("Showing <yard>
 * only · All yards", with the car screen's maps link). No paywall, no Pro
 * gate. Counters (aggregate, no ids): pf-yards/shown once per search,
 * pf-yards/tap, pf-yards/chip-<order>, pf-yards/all.
 * The forecast (docs/forecast.js, another builder) mounts into .pf-forecast
 * inside the card when window.YSForecast exists; otherwise it stays empty
 * and takes no space. */
const PF_PLAN_ORDERS = ['most', 'near', 'new', 'price'];
const PF_PLAN_TOP = 3;
/** Pure: group donor items by yard and order the yards.
 * items: [{yard, d, dateMs (0 = unknown), check, price (number|null), fast,
 * fastNote, held}] -> [{yard, n, nCheck, d, newestMs, price, fast, fastNote,
 * held}] sorted by `order` (PF_PLAN_ORDERS), held yards last. */
function pfPlanYards(items, order) {
  const by = new Map();
  for (const it of items || []) {
    if (!it || !it.yard) continue;
    let y = by.get(it.yard);
    if (!y) { y = { yard: it.yard, n: 0, nCheck: 0, d: null, newestMs: 0, price: null, fast: false, fastNote: '', held: false }; by.set(it.yard, y); }
    y.n++;
    if (it.check) y.nCheck++;
    if (it.d != null && Number.isFinite(it.d) && (y.d == null || it.d < y.d)) y.d = it.d;
    if (it.dateMs > y.newestMs) y.newestMs = it.dateMs;
    if (it.price != null && Number.isFinite(it.price) && (y.price == null || it.price < y.price)) y.price = it.price;
    if (it.fast && !y.fast) { y.fast = true; y.fastNote = it.fastNote || ''; }
    if (it.held) y.held = true;
  }
  const near = (a, b) => (a.d ?? 1e9) - (b.d ?? 1e9);
  const most = (a, b) => (b.n - a.n) || near(a, b);
  const cmp = {
    most,
    near: (a, b) => near(a, b) || (b.n - a.n),
    new: (a, b) => (b.newestMs - a.newestMs) || near(a, b),
    price: (a, b) => ((a.price == null) - (b.price == null)) || ((a.price ?? 0) - (b.price ?? 0)) || near(a, b),
  }[order] || most;
  return [...by.values()].sort((a, b) => ((a.held ? 1 : 0) - (b.held ? 1 : 0)) || cmp(a, b) || (a.yard < b.yard ? -1 : a.yard > b.yard ? 1 : 0));
}
/** Pure: the line under the title, saying how the yards are ordered. */
function pfPlanRuleText(order, anyHeld) {
  const rule = {
    near: 'Closest yard first.',
    new: 'Yard with the newest donor set out first; yards with no set-out dates last.',
    price: 'Lowest published yard price for this part first; yards that publish no price last.',
  }[order] || 'Yard with the most donor cars first; ties go to the closer yard.';
  return rule + (anyHeld ? ' Yards whose list has stopped changing go last.' : '');
}
/** Pure: "newest set out today / yesterday / 3 days ago / Nov 2"; '' when unknown. */
function pfPlanSetOutText(ms, nowMs) {
  if (!ms) return '';
  const t = new Date(nowMs); t.setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((t.getTime() - ms) / 86400000));
  if (days === 0) return 'newest set out today';
  if (days === 1) return 'newest set out yesterday';
  if (days < 14) return `newest set out ${days} days ago`;
  const d = new Date(ms);
  return 'newest set out ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() !== t.getFullYear() ? { year: 'numeric' } : {}) });
}
// The live card: the rows it was built from and the view state. view resets
// when the search changes (part, car, engine, radius).
let pfPlan = null;
let pfPlanView = { key: '', order: 'most', yard: '', all: false };
const _pfPlanShown = new Set();
function pfPlanCount(name) {
  try { sendEvent('pf-yards/' + name); } catch (e) { /* analytics must never break the app */ }
}
/** The donor rows the list below shows right now (the card counts these only). */
function pfPlanShownRows() {
  if (!pfPlan) return [];
  return pfVerifiedOnly ? pfPlan.rows.filter(r => r.tier === 'verified') : pfPlan.rows;
}
function pfPlanItems(rows) {
  return rows.map(r => {
    const v = r.v;
    const q = yardPartQuote(v.location, pfPlan.variants);
    const ls = lifespanFor(v);
    return {
      yard: v.location, d: r.d, dateMs: yardDateMs(v.dateAdded),
      check: (r.warns || []).some(w => /if equipped/i.test(String(w))),
      price: q && q.status === 'priced' ? q.price : null,
      fast: !!(ls && ls.fast),
      fastNote: ls && ls.fast ? `${v.make} ${v.model}s leave this yard in ~${ls.avg} days against ~${ls.typical} for the yard as a whole: they get picked over and pulled fast. Get there early.` : '',
      held: !!yardListStale(v.location),
    };
  });
}
/** Start a card for this render: rows = exactly the rows the list renders. */
function pfPlanStart(rows, s, radius, variants, famId, total, specs, allRows) {
  const key = [pfCat && pfCat.id, s.year, s.make, s.model, famId || '', radius || ''].join('|');
  if (pfPlanView.key !== key) pfPlanView = { key, order: 'most', yard: '', all: false };
  const w = pfGenWindow(s.make, s.model, s.year);
  pfPlan = {
    rows, variants, radius, total: Math.max(total || 0, rows.length), perEach: !!(pfCat && pfCat.perEach),
    specs: Array.isArray(specs) ? specs : [],
    allRows: Array.isArray(allRows) ? allRows : rows,   // every row before the 120 cap (the lot line)
    ctx: { make: s.make, model: s.model, year: s.year, yrMin: w ? w[0] : null, yrMax: w ? w[1] : null,
      lat: activeZipCoords ? activeZipCoords.lat : null, lng: activeZipCoords ? activeZipCoords.lng : null,
      radiusMi: radius || null, where: 'parts' },
  };
  return `<section class="pf-plan" aria-label="Best yards for this part"><div class="pf-plan-body">${pfPlanBodyHtml()}</div><div class="pf-forecast"></div></section>`;
}
function pfPlanBodyHtml() {
  const shown = pfPlanShownRows();
  const yards = pfPlanYards(pfPlanItems(shown), pfPlanView.order);
  if (pfPlanView.yard && !yards.some(y => y.yard === pfPlanView.yard)) pfPlanView.yard = '';
  const title = '<h3 class="pf-plan-title">Best yards for this part</h3>';
  if (!yards.length) {
    return title + `<p class="pf-plan-rule">No donor cars within ${pfPlan.radius ? pfPlan.radius + ' mi' : 'range'} right now.</p>`;
  }
  const anyHeld = yards.some(y => y.held);
  const chips = yards.length > 1
    ? `<div class="pf-plan-chips" role="group" aria-label="Order yards by">${[['most', 'Most donor cars'], ['near', 'Closest'], ['new', 'Newest arrival'], ['price', 'Lowest price']]
      .map(([k, l]) => `<button type="button" class="pf-plan-chip" data-order="${k}" aria-pressed="${pfPlanView.order === k}">${l}</button>`).join('')}</div>`
    : '';
  const now = Date.now();
  const row = (y, i) => {
    const facts = [y.d != null ? `${Math.round(y.d)} mi` : '', `${y.n.toLocaleString()} donor car${y.n === 1 ? '' : 's'}`,
      y.nCheck ? `<span title="These donors carry an “if equipped” line: check the car has it before you pull">${y.nCheck.toLocaleString()} to check first</span>` : ''].filter(Boolean);
    const set = pfPlanSetOutText(y.newestMs, now);
    const price = y.price != null ? `yard price${pfPlan.perEach ? ' from' : ''} $${y.price.toFixed(2)}${pfPlan.perEach ? ' each' : ''}` : '';
    const more = [set, price ? `<span title="From the yard’s own published price list">${price}</span>` : '',
      y.fast ? `<span class="lot-fast" title="${escapeHtml(y.fastNote)}">leaves fast here</span>` : ''].filter(Boolean);
    const held = y.held ? yardListChipHtml(y.yard) : '';
    return `<li><button type="button" class="pf-plan-yard${y.held ? ' pf-plan-held' : ''}" data-yard="${escapeHtml(y.yard)}" aria-pressed="${pfPlanView.yard === y.yard}">`
      + `<span class="pf-plan-rank" aria-hidden="true">${i + 1}</span><span class="pf-plan-main">`
      + `<span class="pf-plan-name">${escapeHtml(y.yard)}</span>`
      + `<span class="pf-plan-facts">${facts.join(' &middot; ')}</span>`
      + (more.length ? `<span class="pf-plan-facts pf-plan-more">${more.join(' &middot; ')}</span>` : '')
      + (held ? `<span class="pf-plan-badge">${held}</span>` : '')
      + '</span></button></li>';
  };
  // The at-a-glance line: the same shown rows. At the list's row cap it says
  // so in the list's own words (N is then not every donor in range).
  const nRows = shown.length;
  const capNote = pfPlan.total > pfPlan.rows.length
    ? ` <span class="pf-plan-cap">Showing the first ${pfPlan.rows.length} of ${pfPlan.total.toLocaleString()} donors — tighten the radius to narrow.</span>` : '';
  const headline = `<p class="pf-plan-headline">${nRows.toLocaleString()} donor car${nRows === 1 ? '' : 's'} at ${yards.length.toLocaleString()} yard${yards.length === 1 ? '' : 's'} ${pfPlan.radius ? `within ${pfPlan.radius} mi` : 'in range'}.${capNote}</p>`;
  const list = pfPlanView.all ? yards : yards.slice(0, PF_PLAN_TOP);
  const toggle = yards.length > PF_PLAN_TOP
    ? `<button type="button" class="linklike pf-plan-all">${pfPlanView.all ? `Show the top ${PF_PLAN_TOP}` : `Show all ${yards.length.toLocaleString()} yards`}</button>`
    : '';
  return title + headline + `<p class="pf-plan-rule">${escapeHtml(pfPlanRuleText(pfPlanView.order, anyHeld))}</p>` + chips
    + `<ol class="pf-plan-yards">${list.map(row).join('')}</ol>` + toggle;
}
/** The "Showing <yard> only" bar above the rows, and which rows show. */
function pfPlanApplyFilter() {
  const out = document.getElementById('pf-results');
  if (!out || !pfPlan) return;
  const yard = pfPlanView.yard;
  const locOf = new Map(pfPlan.rows.map(r => [vehicleKey(r.v), r.v.location]));
  out.querySelectorAll('.pf-row-card[data-vkey]').forEach(c => {
    c.classList.toggle('pf-yard-out', !!yard && locOf.get(c.dataset.vkey) !== yard);
  });
  const bar = out.querySelector('.pf-yard-only');
  if (!bar) return;
  if (!yard) { bar.hidden = true; bar.innerHTML = ''; return; }
  const v = (pfPlan.rows.find(r => r.v.location === yard) || {}).v || {};
  // The car screen's maps link: the yard by name (hours, phone, directions),
  // else directions to its pin.
  const hours = yardMapsUrl(yard, v.city, v.state);
  const dir = hours ? '' : carDirectionsUrl(v);
  bar.hidden = false;
  bar.innerHTML = `<span class="pf-yard-only-text">Showing <strong>${escapeHtml(yard)}</strong> only</span>`
    + '<button type="button" class="linklike pf-plan-reset">All yards</button>'
    + (hours ? `<a class="locator-link pf-plan-dir" href="${escapeHtml(hours)}" target="_blank" rel="noopener" title="Opens this yard in Maps, which shows today’s hours, the phone number and directions">${ICON.pin} Hours and directions</a>`
      : dir ? `<a class="locator-link pf-plan-dir" href="${escapeHtml(dir)}" target="_blank" rel="noopener">${ICON.pin} Directions</a>` : '');
}
function pfPlanRefresh() {
  const body = document.querySelector('#pf-results .pf-plan-body');
  if (!body || !pfPlan) return;
  body.innerHTML = pfPlanBodyHtml();
  pfPlanApplyFilter();
}
/** After the results render: filter, count the card once per search, mount the forecast. */
function pfPlanAfterRender() {
  const out = document.getElementById('pf-results');
  const card = out && out.querySelector('.pf-plan');
  if (!card || !pfPlan) return;
  pfPlanApplyFilter();
  if (!_pfPlanShown.has(pfPlanView.key)) { _pfPlanShown.add(pfPlanView.key); pfPlanCount('shown'); }
  pfPlanForecastMount();
}
/* ===== DONOR MODELS (the card's forecast, 2026-11-19) =====
 * pfRunSearch collects, beside the rows, the vehicle specs its own matching
 * accepts for the search ({make, model, yrMin, yrMax, tier}): the engine
 * family's applications (inside the part's years) and the number lists that
 * name the seeker, the platform and catalog groups that name the seeker, the
 * aftermarket units that list the seeker, and the seeker's own generation.
 * They come from the definitions, not from the cars on the lot today. The
 * forecast counts every arrival of those specs ("Donor models"); with
 * "Verified fits only" on, only the Verified-tier specs (the rows the list
 * then shows). A set that is exactly the own generation reads as before. */
function pfSpecPush(specs, app, years, tier) {
  if (!specs || !app || !app[0] || !app[1]) return;
  let lo = app[2], hi = app[3];
  if (years) { lo = Math.max(lo, years[0]); hi = Math.min(hi, years[1]); }
  if (!(Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi)) return;
  specs.push({ make: app[0], model: app[1], yrMin: lo, yrMax: hi, tier });
}
/** The forecast ctx for the card now: the specs the list's view shows. */
function pfPlanForecastCtx() {
  const specs = (pfPlan.specs || []).filter(sp => !pfVerifiedOnly || sp.tier === 'verified')
    .map(sp => ({ make: sp.make, model: sp.model, yrMin: sp.yrMin, yrMax: sp.yrMax }));
  return specs.length ? { ...pfPlan.ctx, specs, lotNow: pfPlanLotNow(specs) } : { ...pfPlan.ctx };
}
/** Today's lot for the calibration line: cars = lot cars in range matching
 * any spec in use (the rows' own application matching), each once; donors =
 * the rows the list shows (all of them, before the 120 cap; Verified-only
 * applied) among THOSE cars, so donors can never exceed cars. */
function pfPlanLotNow(specs) {
  const radius = pfPlan.radius;
  const ids = new Set();
  for (const v of liveInventory) {
    const d = vehicleDistanceMi(v);
    if (radius && (d == null || d > radius)) continue;
    const mk = canonicalMake(v.make);
    if (specs.some(sp => pfAppMatches([sp.make, sp.model, sp.yrMin, sp.yrMax], v.year, mk, v.model))) ids.add(v.id);
  }
  const shown = (pfPlan.allRows || []).filter(r => !pfVerifiedOnly || r.tier === 'verified');
  const donors = new Set(shown.filter(r => ids.has(r.v.id)).map(r => r.v.id)).size;
  return { donors, cars: ids.size };
}
const _pfDonorCounted = new Set();
function pfPlanForecastMount() {
  const el = document.querySelector('#pf-results .pf-plan .pf-forecast');
  if (!el || !pfPlan) return;
  const key = pfPlanView.key;
  try {
    if (!(window.YSForecast && typeof window.YSForecast.mount === 'function')) return;
    Promise.resolve(window.YSForecast.mount(el, pfPlanForecastCtx())).then(() => {
      if (el.querySelector('[data-ysf-kind="donor-models"]') && !_pfDonorCounted.has(key)) {
        _pfDonorCounted.add(key);
        try { sendEvent('pf-forecast/donor-models'); } catch (e) { /* never break */ }
      }
    }, () => {});
  } catch (e) { /* the forecast must never break the list */ }
}
/** The forecast hook: docs/forecast.js defines window.YSForecast. Absent, the
 * mount point stays empty (CSS :empty hides it). */
function ysForecastMount(el, ctx) {
  if (!el) return;
  try {
    if (window.YSForecast && typeof window.YSForecast.mount === 'function') window.YSForecast.mount(el, ctx);
  } catch (e) { /* the forecast must never break the list */ }
}
/** Clicks inside the card and the yard bar; true when handled. */
function pfPlanClick(e) {
  const chip = e.target.closest('.pf-plan-chip');
  if (chip) {
    if (PF_PLAN_ORDERS.includes(chip.dataset.order) && chip.dataset.order !== pfPlanView.order) {
      pfPlanView.order = chip.dataset.order;
      pfPlanCount('chip-' + chip.dataset.order);
      pfPlanRefresh();
    }
    return true;
  }
  const yb = e.target.closest('.pf-plan-yard');
  if (yb) {
    const y = yb.dataset.yard;
    pfPlanView.yard = pfPlanView.yard === y ? '' : y;
    if (pfPlanView.yard) pfPlanCount('tap');
    pfPlanRefresh();
    const bar = document.querySelector('#pf-results .pf-yard-only');
    if (pfPlanView.yard && bar) {
      const top = bar.getBoundingClientRect().top;
      window.scrollTo({ top: Math.max(0, window.scrollY + top - 80), behavior: 'smooth' });
    }
    return true;
  }
  if (e.target.closest('.pf-plan-all')) {
    pfPlanView.all = !pfPlanView.all;
    if (pfPlanView.all) pfPlanCount('all');
    pfPlanRefresh();
    return true;
  }
  if (e.target.closest('.pf-plan-reset')) {
    pfPlanView.yard = '';
    pfPlanRefresh();
    const card = document.querySelector('#pf-results .pf-plan');
    if (card) { const top = card.getBoundingClientRect().top; if (top < 0) window.scrollTo({ top: Math.max(0, window.scrollY + top - 80), behavior: 'smooth' }); }
    return true;
  }
  return false;
}

function pfRunSearch() {
  const out = document.getElementById('pf-results');
  const status = document.getElementById('pf-status');
  const s = pfSeeker();
  if (!pfCat) { status.textContent = 'Pick a part first.'; return; }
  if (!activeZipCoords) {
    // data-wait-place: pfRerunIfPlaceArrived() runs this search again when a
    // centre lands later (a zip lookup still out, the /geo guess, GPS).
    out.innerHTML = '<div class="pf-empty" data-wait-place>Set a zip code (or use your location) up top so we know which yards are near you — distances drive this whole list.</div>';
    return;
  }
  // The radius-first loader may still be fetching the cars around this
  // centre (it just arrived): if so, this search runs again when they land.
  _pfAwaitShards = invViewPending({ focus: false });
  if (!interchangeData) { loadInterchange().then(() => pfRunSearch()); return; }
  // Same for the price lists of the yards in range: every result row quotes
  // its yard's list (lazy lists — see LAZY YARD PRICE LISTS).
  const pw = ensurePricingFor(getYardsView().inRange.map(y => y.location));
  if (pw) { status.textContent = 'Loading yard prices…'; pw.then(() => pfRunSearch()); return; }
  status.textContent = '';
  // Part chosen but no (full) car: BROWSE mode — every nearby car carrying
  // the part, no fit claims. Fitment needs all three car fields.
  if (!s.year || !s.make || !s.model) { pfRunBrowse(s); return; }
  // Catalog / aftermarket groups for this category live in their own file
  // (§12 lazy files), fetched the first time the category is searched.
  const lw = pfOemLazyLoad(pfCat.id);
  if (lw) { status.textContent = 'Loading catalog matches…'; lw.then(() => pfRunSearch()); return; }
  const lazy = pfOemLazyData[pfCat.id] || { oemGroups: [], amGroups: [] };
  pfCountSearch('fit', s);
  pfSaveState();

  const radius = effectiveRadiusMi();
  const results = new Map();  // vehicle id -> result row (verified wins)
  const specs = [];           // the vehicle specs the matching below accepts (DONOR MODELS)
  let famNote = '';
  let groupNotes = [];

  if (pfCat.kind === 'engine') {
    // A family offers the part to this seeker only when the part's own
    // (possibly narrower) researched year window also covers the seeker —
    // e.g. the 1MZ alternator claim is 97–03 even though the engine ran
    // 94–06. Outside the window we'd be guessing; we don't.
    const partOk = f => {
      const p = f.parts[pfCat.id];
      return p && (!p.years || (s.year >= p.years[0] && s.year <= p.years[1]));
    };
    const fams = interchangeData.engineFamilies.filter(f =>
      partOk(f) && f.apps.some(a => pfAppMatches(a, s.year, s.make, s.model)));
    pfRenderEngineChips(fams);
    // Aftermarket unit lists (alternator, starter) can answer a car no
    // engine family covers (MINI, Land Rover...): Likely rows only.
    const amOnly = fam0 => {
      const n = pfAmRows(s, lazy.amGroups, results, radius, fam0, specs);
      if (n) groupNotes.push(PF_AM_HEAD);
      return n;
    };
    if (!fams.length && amOnly(null)) {
      famNote = '';
    } else if (!fams.length) {
      // Performance trims with unique, unpublished engines get a real
      // explanation (and a pointer at the body-part search that DOES work)
      // instead of a bare "no data".
      const trimNote = (interchangeData.trimEngineNotes || []).find(t =>
        t.apps.some(a => pfAppMatches(a, s.year, s.make, s.model)));
      if (trimNote) {
        const nTrim = liveInventory.filter(v =>
          trimNote.apps.some(a => pfAppMatches(a, v.year, canonicalMake(v.make), v.model))).length;
        out.innerHTML = `<div class="pf-empty">${escapeHtml(trimNote.note)}`
          + ` (${nTrim} in tracked yards right now.)`
          + ` Body parts are a different story — window regulators, switches and`
          + ` climate controls share the platform, so search one of those to see`
          + ` every platform donor near you.${pfAskHtml('car')}</div>`;
        return;
      }
      // The model list offers a nameplate one year either side of what we
      // know (lot spans can miss a first or last year), so a year the model
      // was never built can be picked: "2003 Chevrolet Colorado" sent us a
      // coverage request nobody can fill (2026-11-11). When the next year
      // over has this part, point there instead of "ask us to add it".
      const famAt = (y) => interchangeData.engineFamilies.some(f => {
        const p = f.parts[pfCat.id];
        return p && (!p.years || (y >= p.years[0] && y <= p.years[1]))
          && f.apps.some(a => pfAppMatches(a, y, s.make, s.model));
      });
      const nearYear = [s.year + 1, s.year - 1].find(famAt);
      if (nearYear) {
        const span = modelYearSpans && modelYearSpans[s.make] && modelYearSpans[s.make][s.model];
        const a = Array.isArray(span) ? Number(span[0]) : 0, b = Array.isArray(span) ? Number(span[1]) : 0;
        const unseen = a && b && (s.year < a || s.year > b);
        const car = `${escapeHtml(s.make)} ${escapeHtml(s.model)}`;
        out.innerHTML = `<div class="pf-empty">Nothing for a ${s.year} ${car} ${escapeHtml(pfCat.label.toLowerCase())}.`
          + (unseen ? ` We have never seen a ${s.year} ${escapeHtml(s.model)} on a lot: the ones we track run ${a}–${b}.` : '')
          + ` We do have this part for the ${nearYear} ${escapeHtml(s.model)}. If yours is a ${nearYear}, <button type="button" class="pfc-ask pf-year-fix" data-year="${nearYear}">search ${nearYear} instead</button>.`
          + (unseen ? '' : pfAskHtml('car')) + `</div>`;
        return;
      }
      out.innerHTML = `<div class="pf-empty">No interchange data yet for a ${s.year} ${escapeHtml(s.make)} ${escapeHtml(s.model)} ${escapeHtml(pfCat.label.toLowerCase())}. We only list fits we can stand behind — this car\u2019s engine family isn\u2019t in the verified table yet, so we\u2019d rather show nothing than guess.${pfAskHtml('car')}</div>`;
      return;
    } else if (pfChosenFam === '__none__' && amOnly(null)) {
      famNote = '';
    } else if (pfChosenFam === '__none__') {
      out.innerHTML = `<div class="pf-empty">We don\u2019t have interchange data for your engine yet — only the engines listed above are in the verified table. We\u2019d rather show nothing than guess a fit that wastes your drive.${pfAskHtml('engine')}</div>`;
      return;
    } else {
    let fam = fams.length === 1 ? fams[0] : fams.find(f => f.id === pfChosenFam);
    if (!fam) {
      out.innerHTML = '<div class="pf-empty">Pick your engine above and we\u2019ll list the donors.</div>';
      return;
    }
    pfChosenFam = fam.id;
    pfRenderEngineChips(fams);  // repaint active state
    const part = fam.parts[pfCat.id];
    famNote = `${fam.label} — ${part.note}`;
    // §7.4 engine branch: hand vg groups plus the OEM catalog's (oemVg, main
    // file only). An OEM vg pair also needs a VIN that confirms the year.
    const oemVg = ((((interchangeData.oemVg || {})[fam.id]) || {})[pfCat.id]) || [];
    const vgs = [...(part.vg || []).map(g => [g, false]), ...oemVg.map(g => [g, true])];
    const seekerApp = fam.apps.find(a => pfAppMatches(a, s.year, s.make, s.model));
    const seekerAmbig = seekerApp && seekerApp[5];
    // Forecast specs (DONOR MODELS): the family's applications inside the
    // part's years, Likely; Verified-tier where the rows below can be
    // Verified for them (a published number list naming the seeker, as the
    // tier rule below; engine assemblies: an unambiguous application).
    for (const a of fam.apps) {
      pfSpecPush(specs, a, part.years, pfCat.id === 'engine-assembly' && !a[5] && !seekerAmbig ? 'verified' : 'likely');
    }
    if (pfCat.id !== 'engine-assembly' && !seekerAmbig) {
      for (const [g] of vgs) {
        if (!g.some(sp => pfAppMatches(sp, s.year, s.make, s.model))) continue;
        for (const sp of g) {
          for (const a of fam.apps) {
            if (a[5] || pfSquash(a[1]) !== pfSquash(sp[1]) || !a[0].toLowerCase().split('|').some(m => sp[0].toLowerCase().split('|').includes(m))) continue;
            pfSpecPush(specs, [sp[0], sp[1], Math.max(sp[2], a[2]), Math.min(sp[3], a[3])], part.years, 'verified');
          }
        }
      }
    }
    if (seekerAmbig) groupNotes.push('Your car: ' + seekerAmbig);
    for (const v of liveInventory) {
      if (part.years && (v.year < part.years[0] || v.year > part.years[1])) continue;
      const app = fam.apps.find(a => pfAppMatches(a, v.year, canonicalMake(v.make), v.model));
      if (!app) continue;
      const d = vehicleDistanceMi(v);
      if (radius && (d == null || d > radius)) continue;
      const ex = extrasFor(v);
      const verdict = pfEngineVerdict(ex ? ex[2] : '', fam);
      if (verdict === false) continue;  // decode says a different engine — out
      const engineOk = verdict === true || (verdict === null && !!app[4] && !app[5]);
      const warns = [];
      if (!engineOk) {
        warns.push(`engine not confirmed — this ${escapeHtml(v.model)} also came with other engines; check under the hood before pulling`);
      }
      if (app[5]) warns.push(escapeHtml(app[5]));
      // Verified only when seeker AND donor sit inside ONE published
      // part-number application list (a verified group) — a family can span
      // several distinct units, so family membership alone is never enough.
      let tier = 'likely';
      let viaOem = false;
      // Does any part-number list (hand or OEM vg) name both cars? Even when
      // the row can't be Verified (engine unconfirmed, ambiguity), it is then
      // a part-number-backed Likely, not a bare engine-family one.
      const inVg = vgs.some(([g]) => g.some(sp => pfAppMatches(sp, s.year, s.make, s.model))
        && g.some(sp => pfAppMatches(sp, v.year, canonicalMake(v.make), v.model)));
      if (engineOk && !app[5] && !seekerAmbig && vgs.length) {
        for (const [g, oem] of vgs) {
          if (g.some(sp => pfAppMatches(sp, s.year, s.make, s.model))
              && g.some(sp => pfAppMatches(sp, v.year, canonicalMake(v.make), v.model))) {
            tier = 'verified';
            viaOem = oem;
            if (!oem) break;   // a hand group needs no VIN; prefer it
          }
        }
      }
      // Engine assemblies (spec §4): "Verified" is reserved for donors whose
      // VIN decode CONFIRMS the engine — family application lists alone
      // can't rule out an option engine sitting in the donor. Decode-silent
      // donors stay Likely and keep the check-under-the-hood warning.
      if (pfCat.id === 'engine-assembly') {
        tier = (verdict === true && !app[5] && !seekerAmbig) ? 'verified' : 'likely';
        viaOem = false;
      }
      // P0.4: a Verified row also needs a donor that is the car its listing
      // says (VIN agrees with the listed year and the vPIC decode).
      if (tier === 'verified') {
        const id = pfDonorIdentity(v, viaOem ? { oem: true } : undefined);
        if (!id.ok) { tier = 'likely'; warns.push(escapeHtml(id.warn)); }
      }
      // Engine family is the ONLY link and the donor is another model:
      // accessories (alternator, starter, coils, intake) often differ there.
      // Engine assemblies keep their label — the long block is the fit.
      const sameEngine = tier === 'likely' && !inVg && pfCat.id !== 'engine-assembly'
        && (canonicalMake(v.make) !== s.make
          || pfSquashModel(canonicalModel(v.make, v.model), v.make) !== pfSquashModel(s.model, s.make));
      results.set(v.id, { v, d, tier, warns, ...(tier === 'verified' && viaOem ? { src: 'oem' } : {}), ...(sameEngine ? { src: 'same-engine' } : {}) });
    }
    // Aftermarket donors this family's data didn't list (Likely, unit named).
    if (pfAmRows(s, lazy.amGroups, results, radius, fam, specs)) groupNotes.push(PF_AM_HEAD);
    }
  } else {
    // Chassis-side kinds (spec §3): body = platform groups + same-model
    // generation; combo = same-model generation × engine-family chip,
    // always Likely; exact = same-model generation ONLY, always Likely.
    let famFilter = null;
    if (pfCat.kind === 'combo') {
      // Which engine drives which transmission/ECM — offer the same chips
      // the engine path uses. Unlike engines, an unpicked chip doesn't
      // block results: generation match alone is an honest Likely, the
      // chip just narrows donors to matching drivetrains.
      const fams = interchangeData.engineFamilies.filter(f =>
        f.apps.some(a => pfAppMatches(a, s.year, s.make, s.model)));
      pfRenderEngineChips(fams);
      const fam = fams.length === 1 ? fams[0]
        : (pfChosenFam !== '__none__' ? fams.find(f => f.id === pfChosenFam) : null);
      if (fam) {
        pfChosenFam = fam.id;
        pfRenderEngineChips(fams);  // repaint active state
        famFilter = fam;
        groupNotes.push(`Donors narrowed to cars that came with the ${fam.label} — a different engine usually means a different ${pfCat.label.toLowerCase()}.`);
      } else if (fams.length > 1) {
        groupNotes.push('Showing every same-generation donor — pick your engine above to narrow to donors with a matching drivetrain.');
      }
    } else {
      pfRenderEngineChips(null);
    }
    // Category row caveat (paint code, sensor cutouts…): every donor row of
    // the category carries it, platform-group rows included (P0.3).
    const rowWarn = pfCat.rowWarn ? escapeHtml(pfCat.rowWarn) : '';
    if (pfCat.kind === 'body') {
      // Cross-model groups: hand-verified platform families ship tier
      // "verified"; performance-trim platform mappings (M3 -> E46 etc.) are
      // reasoned claims, not published part-number lists, and ship "likely".
      // combo/exact categories NEVER use platform groups (spec §3): a
      // chassis-mate's transmission or radio is not a fit claim we can make.
      for (const g of interchangeData.platformGroups) {
        if (g.cat !== pfCat.id) continue;
        if (!g.apps.some(a => pfAppMatches(a, s.year, s.make, s.model))) continue;
        // Fails closed (P0.1): only an explicit "verified" ships Verified; a
        // missing, misspelled or unknown tier renders Likely.
        const gTier = g.tier === 'verified' ? 'verified' : 'likely';
        groupNotes.push(`${g.label}: ${g.note}`);
        for (const a of g.apps) pfSpecPush(specs, a, null, gTier);   // DONOR MODELS
        for (const v of liveInventory) {
          if (!g.apps.some(a => pfAppMatches(a, v.year, canonicalMake(v.make), v.model))) continue;
          const d = vehicleDistanceMi(v);
          if (radius && (d == null || d > radius)) continue;
          const prev = results.get(v.id);
          if (prev && prev.tier === 'verified') continue; // verified wins
          const warns = [escapeHtml(g.note), rowWarn].filter(Boolean);
          let tier = gTier;
          if (tier === 'verified') {
            const id = pfDonorIdentity(v);  // P0.4
            if (!id.ok) { tier = 'likely'; warns.push(escapeHtml(id.warn)); }
          }
          results.set(v.id, { v, d, tier, warns });
        }
      }
      // OEM catalog groups (§7.4): Verified only from the main file's
      // oemGroups with tier "verified" (and a VIN that confirms the donor's
      // year); every lazy-file group is Likely. Likely groups share ONE
      // header line per search; each row keeps its group's note and names
      // the catalog and part numbers.
      const oemList = [...pfOemGroupsOf(interchangeData).map(g => [g, false]),
                       ...(lazy.oemGroups || []).map(g => [g, true])];
      let oemLikelyHit = false;
      const oemHits = new Map();   // vehicle id -> {label, pns, note, gw: gate lines}
      const oemSeekerGates = new Set();
      for (const [g, fromLazy] of oemList) {
        if (g.cat !== pfCat.id || g.src !== 'oem' || !Array.isArray(g.apps)) continue;
        const sApps = g.apps.filter(a => pfAppMatches(a, s.year, s.make, s.model));
        if (!sApps.length) continue;
        // OEM-GATE: the seeker's own drive/cab/engine is not known here; a
        // number listed only for some versions of the car says so up top
        if (sApps.every(a => pfOemGateParse(a[5]))) sApps.forEach(a => oemSeekerGates.add(pfOemGateText(a[5])));
        const gTier = (!fromLazy && g.tier === 'verified') ? 'verified' : 'likely';
        // DONOR MODELS: a gated application is never Verified (as the rows)
        for (const a of g.apps) pfSpecPush(specs, a, null, gTier === 'verified' && !pfOemGateParse(a[5]) ? 'verified' : 'likely');
        if (gTier === 'likely') oemLikelyHit = true;
        else groupNotes.push(`${g.label}: ${g.note}`);
        for (const v of liveInventory) {
          const dApps = g.apps.filter(a => pfAppMatches(a, v.year, canonicalMake(v.make), v.model));
          if (!dApps.length) continue;
          // OEM-GATE: a donor whose own decode or listing contradicts the
          // app's limit (a 4WD Tahoe for a part checked on 2WD only) is not
          // offered; one the car can't confirm is "if equipped"
          const gate = pfOemDonorGate(dApps, v, extrasFor(v));
          if (gate.verdict === 'exclude') continue;
          const d = vehicleDistanceMi(v);
          if (radius && (d == null || d > radius)) continue;
          const prev = results.get(v.id);
          if (prev && prev.tier === 'verified') continue; // verified wins
          let tier = gTier;
          const warns = [];
          if (gate.warn) tier = 'likely';   // never Verified on an unconfirmed limit
          if (tier === 'verified') {
            const id = pfDonorIdentity(v, { oem: true });  // P0.4, OEM rows need a VIN
            if (!id.ok) { tier = 'likely'; warns.push(escapeHtml(id.warn)); }
          }
          const h = oemHits.get(v.id);
          if (tier === 'likely' && prev && !h) {
            // a hand Likely row stays; it gains the catalog line
            oemHits.set(v.id, { label: g.label, pns: [...(g.pn || [])], note: '', keep: true, gw: gate.warn ? [gate.warn] : [] });
            continue;
          }
          if (tier === 'likely' && h) {
            h.pns.push(...(g.pn || []));
            if (gate.warn && !h.gw.includes(gate.warn)) h.gw.push(gate.warn);
            continue;
          }
          oemHits.set(v.id, { label: g.label, pns: [...(g.pn || [])], note: g.note, keep: false, gw: [] });
          results.set(v.id, { v, d, tier, src: 'oem', warns: [...warns, escapeHtml(g.note), escapeHtml(gate.warn), rowWarn].filter(Boolean) });
        }
      }
      for (const [vid, h] of oemHits) {
        const r = results.get(vid);
        if (!r) continue;
        const line = escapeHtml(pfOemSourceText(h.label, h.pns));
        if (h.keep) r.warns.push(line); else r.srcLine = line;
        for (const w of h.gw) if (!r.warns.includes(escapeHtml(w))) r.warns.push(escapeHtml(w));
      }
      if (oemLikelyHit) groupNotes.push(PF_OEM_LIKELY_HEAD);
      if (oemSeekerGates.size) {
        // a build window alone reads "built 08/2009-01/2010" (round 4), the rest "with 2WD"
        const sg = [...oemSeekerGates].map(t => (t.startsWith('built ') ? t : `with ${t}`)).join(' or ');
        groupNotes.push(`Some catalog numbers here were found for a ${s.year} ${s.model} ${sg} only — check yours matches before you pull.`);
      }
    }
    // Aftermarket unit lists (Spectra, GSP/1A…) for chassis-side categories:
    // Likely rows that name their unit, before same-generation donors (a donor
    // both lists gains the unit line). Never Verified, never engine-family.
    if (pfAmRows(s, lazy.amGroups, results, radius, famFilter, specs)) groupNotes.push(PF_AM_HEAD_PART);
    // Same model, same generation. Two honest sources, donor-row first:
    // (1) the donor's own researched part row carries a fits window;
    // (2) the factory generation table — seeker and donor years inside ONE
    //     window of the same model. Both are Likely, never Verified.
    const sKey = pfSquashModel(s.model, s.make);
    const sWin = pfGenWindow(s.make, s.model, s.year);
    // DONOR MODELS: the seeker's own generation (Likely, as its rows)
    if (sWin) specs.push({ make: s.make, model: s.model, yrMin: sWin[0], yrMax: sWin[1], tier: 'likely' });
    for (const v of liveInventory) {
      if (results.has(v.id)) continue;  // verified group row already won
      if (canonicalMake(v.make) !== s.make) continue;
      if (pfSquashModel(canonicalModel(v.make, v.model), v.make) !== sKey) continue;
      const d = vehicleDistanceMi(v);
      if (radius && (d == null || d > radius)) continue;
      if (famFilter) {
        // The chosen engine must be plausible in the donor: it must be a
        // listed application AND the donor's decode must not contradict it.
        const dApp = famFilter.apps.find(a => pfAppMatches(a, v.year, canonicalMake(v.make), v.model));
        if (!dApp) continue;
        const ex = extrasFor(v);
        if (pfEngineVerdict(ex ? ex[2] : '', famFilter) === false) continue;
      }
      const warns = [];
      const row = pfPartRow(v, pfCat);
      const win = row ? pfParseFits(row.fits) : null;
      if (win && s.year >= win[0] && s.year <= win[1]) {
        warns.push(`same ${escapeHtml(s.make)} ${escapeHtml(s.model)} generation (${row.fits}) — trim and options still vary, verify part number`);
      } else if (sWin && v.year >= sWin[0] && v.year <= sWin[1]) {
        warns.push(`same ${escapeHtml(s.make)} ${escapeHtml(s.model)} generation (${sWin[0]}\u2013${sWin[1]}) — trim and options still vary`);
      } else {
        continue;  // outside every window we can vouch for
      }
      if (rowWarn) warns.push(rowWarn);
      results.set(v.id, { v, d, tier: 'likely', warns });
    }
    if (!groupNotes.length) famNote = 'Same-generation donors of your own model' + (pfCat ? ` — ${pfCat.label.toLowerCase().replace(/s?$/, 's')} rarely cross model lines without a verified platform group` : '');
  }

  const rows = pfSortRows([...results.values()]);
  const nVer = rows.filter(r => r.tier === 'verified').length;
  const nSame = rows.filter(r => r.src === 'same-engine').length;
  if (!rows.length) {
    out.innerHTML = `<div class="pf-empty">No donor cars for a ${s.year} ${escapeHtml(s.make)} ${escapeHtml(s.model)} ${escapeHtml(pfCat.label.toLowerCase())} within ${radius ? radius + ' mi' : 'range'} right now. Yards rotate stock weekly &mdash; widen the search area, or watch for one below.</div>${pfPlanStart([], s, radius, [], pfChosenFam, 0, specs)}${pfNoneAskHtml(s, specs, radius)}`;
    pfPlanAfterRender();
    pfRenderTiles(); pfRevealResults();
    return;
  }
  const CAP = 120;
  const unlocked = isPro();
  out.classList.toggle('pf-vonly-on', pfVerifiedOnly);
  // Engine-assembly rows on most yard lists are cylinder-tiered — quote the
  // row matching the chosen family's cylinder count ahead of the generics.
  let quoteVariants = pfCat.priceTokens.map(t => t.toLowerCase());
  if (pfCat.id === 'engine-assembly' && pfChosenFam) {
    const qFam = interchangeData.engineFamilies.find(f => f.id === pfChosenFam);
    if (qFam) quoteVariants = pfEngineQuoteVariants(qFam.cyl).concat(quoteVariants);
  }
  const head = `<div class="pf-results-head"><strong>${rows.length.toLocaleString()} donor car${rows.length === 1 ? '' : 's'} in range</strong> ${rows.length === 1 ? 'It carries' : 'They carry'} ${/s$/.test(pfCat.label) ? '' : 'a '}fitting ${escapeHtml(pfCat.label.toLowerCase())} for a ${s.year} ${escapeHtml(s.make)} ${escapeHtml(s.model)}. ${pfSort === 'new' ? 'Newest arrivals first' : 'Nearest first, then confidence'}. Yards track cars, not parts left on them — a long-sitting donor may be picked over.</div>${(!unlocked && !pfCat.noValue) ? proBoxHtml('See what the same used part goes for online', 'pf-value', '', 'pf-pro-box') : ''}`
    // Best yards for this part: the rows rendered below, by yard.
    + pfPlanStart(rows.slice(0, CAP), s, radius, quoteVariants, pfChosenFam, rows.length, specs, rows)
    + pfWatchHtml(s, true)
    + pfSortRowHtml()
    + pfVonlyRowHtml(nVer, rows.length - nVer, pfCat.id === 'engine-assembly' ? 'engine' : 'fit', nSame)
    + (famNote ? `<div class="pf-caveat">${escapeHtml(famNote)}</div>` : '')
    // Header notes carry data strings (ambig notes, group labels/notes):
    // escaped like every row warning (P0.2).
    + groupNotes.map(n => `<div class="pf-caveat">${escapeHtml(n)}</div>`).join('')
    // Category-level honesty notes always show (spec: engine long-block
    // caveat, unknown mileage, pull logistics, VIN-lock, airbag handling…).
    + (pfCat.notes || []).map(n => `<div class="pf-caveat">${escapeHtml(n)}</div>`).join('')
    + '<div class="pf-yard-only" role="status" hidden></div>';
  out.innerHTML = head + rows.slice(0, CAP).map(r => {
    const v = r.v;
    const quote = yardPartQuote(v.location, quoteVariants);
    const priceHtml = quote.status === 'priced'
      ? pfYardPriceHtml(quote, v.location, quoteVariants)
      : `<span class="pf-ebay">${quote.status === 'not-listed' ? 'not on the yard\u2019s published list — ask at the counter' : 'yard posts prices in-store only'}</span>`;
    // noValue categories (engine assemblies, transmissions) ship no value
    // band by charter — you can't carry one out, so "worth" is misleading.
    const partRow = pfCat.noValue ? null : pfPartRow(v, pfCat);
    const ebayHtml = partRow
      ? (unlocked
        ? onlinePriceHtml(partRow, 'pf-ebay', v, pfCat.perEach ? ' for a set of 4' : '')
        : '')
      : '';
    // Buyer's savings line — both sides real, Pro only (free users would
    // back the blurred band out of price + savings).
    // perEach (wheels): the yard row prices ONE wheel, the value row a set
    // of 4, so a savings line would compare a set against a single wheel.
    const saveHtml = (unlocked && partRow && !pfCat.perEach && quote.status === 'priced' && partRow.high - quote.price > 0)
      ? `<span class="pf-save" title="What you\u2019d save over buying this part used online — if the part on this car is good">Save ~${formatPrice(Math.max(0, Math.round(partRow.low - quote.price)))}&ndash;${formatPrice(Math.round(partRow.high - quote.price))}</span>`
      : '';
    return pfDonorCardHtml(r, r.tier === 'verified' ? 'pf-verified' : (r.src === 'same-engine' ? 'pf-likely pf-same-engine' : 'pf-likely'), pfTierChip(r.tier, r.src), `${ebayHtml}${priceHtml}${saveHtml}`);
  }).join('') + (rows.length > CAP
    ? `<div class="pf-more">Showing the first ${CAP} of ${rows.length.toLocaleString()} donors — tighten the radius to narrow.</div>`
    : '');
  pfPlanAfterRender();
  pfRenderTiles(); pfRevealResults();
}

/* ===== COVERAGE REQUESTS (owner ask, 2026-10) ============================
 * The honest empty states above say "we don't cover this yet" — this is the
 * reply channel. A quiet one-liner + link opens a tiny inline form PREFILLED
 * with what the seeker already entered (car, part, zip); one tap files it.
 * No login. Email is optional and the copy promises nothing automated — when
 * coverage lands we may ping them by hand. Requests aggregate server-side by
 * a normalized key and surface to the owner (admin GET + a max-once-a-day
 * digest email). Server: POST /v1/coverage/request (backend/src/coverage.js). */
const COVERAGE_API = 'https://yardscout-api.yardscout.workers.dev';
let _covPending = null;   // context captured when the form opens

function pfAskHtml(kind) {
  return `<div class="pfc-line">We don\u2019t cover this yet \u2014 <button type="button" class="pfc-ask" data-kind="${kind}">ask us to add it</button>.</div>`;
}

function pfCoverageContext(kind) {
  const s = pfSeeker();
  return {
    kind,
    year: s.year || null,
    make: s.make || null,
    model: s.model || null,
    part: (pfCat ? pfCat.label : pfPartInput.value.trim()) || null,
    zip: localStorage.getItem('jh_zip') || null,
  };
}

function pfCoverageFormHtml(ctx) {
  const what = [[ctx.year, ctx.make, ctx.model].filter(Boolean).join(' '), ctx.part]
    .filter(Boolean).join(' \u2014 ');
  // Placeholder says what the box IS; the how/why lives in the hint below
  // (placeholder-pattern sweep 2026-10-26, same fix as the compare box).
  const notePh = ctx.kind === 'engine'
    ? 'Engine, e.g. 3.0 V6'
    : 'Notes';
  return `<div class="pf-coverage-form" id="pf-coverage-form">
    <div class="pfc-what">Asking us to add: <strong>${escapeHtml(what)}</strong>${ctx.zip ? ` <span class="pfc-zip">(near ${escapeHtml(ctx.zip)})</span>` : ''}</div>
    <input type="email" id="pfc-email" placeholder="Email" autocomplete="email">
    <input type="text" id="pfc-note" placeholder="${notePh}" maxlength="500">
    <div class="pf-hint">Both boxes are optional. A note helps us verify it. Leave an email and we may ping you if it lands &mdash; nothing automated.</div>
    <div class="pfc-actions">
      <button type="button" class="btn btn-primary" id="pfc-send" onclick="pfCoverageSubmit()">Add it to the list</button>
      <span class="pfc-status" id="pfc-status"></span>
    </div>
  </div>`;
}

function pfCoverageOpen(kind, linkEl) {
  _covPending = pfCoverageContext(kind);
  track('coverage-ask-open');
  const html = pfCoverageFormHtml(_covPending);
  const line = linkEl && linkEl.closest('.pfc-line');
  if (line) line.outerHTML = html;                                 // in place, inside the empty state
  else document.getElementById('pf-results').innerHTML = html;     // part-combobox path (dropdown closes)
}

async function pfCoverageSubmit() {
  if (!_covPending) return;
  const btn = document.getElementById('pfc-send');
  const status = document.getElementById('pfc-status');
  const email = (document.getElementById('pfc-email').value || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    status.textContent = 'That email doesn\u2019t look right — fix it or leave it blank.';
    return;
  }
  btn.disabled = true;
  status.textContent = 'Sending\u2026';
  const body = Object.assign({}, _covPending, {
    email: email || null,
    note: (document.getElementById('pfc-note').value || '').trim() || null,
  });
  try {
    const r = await fetch(COVERAGE_API + '/v1/coverage/request', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(r.status === 429 ? 'rate' : 'http');
    track('coverage-ask-sent');
    document.getElementById('pf-coverage-form').outerHTML =
      '<div class="pfc-thanks">Added to the list \u2014 requests like this decide what we verify next.</div>';
    _covPending = null;
  } catch (e) {
    btn.disabled = false;
    status.textContent = e.message === 'rate'
      ? 'We got your earlier requests \u2014 that\u2019s plenty for today.'
      : 'Couldn\u2019t send right now \u2014 try again in a minute.';
  }
}

/* Ask-links live inside innerHTML-built empty states — delegate the clicks. */
document.getElementById('pf-results').addEventListener('click', e => {
  const fix = e.target.closest('.pf-year-fix');
  if (fix) {
    // "search 2004 instead": change the year and run the same search.
    const ySel = document.getElementById('pf-year');
    ySel.value = fix.dataset.year;
    if (ySel.value === fix.dataset.year) ySel.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const ask = e.target.closest('.pfc-ask');
  if (ask) pfCoverageOpen(ask.dataset.kind, ask);
});

document.getElementById('pf-go').addEventListener('click', pfRunSearch);
['pf-year', 'pf-make', 'pf-model'].forEach(id => {
  document.getElementById(id).addEventListener('change', () => {
    if (id === 'pf-make' || id === 'pf-year') pfPopulateModels();
    // Keep a chosen engine family across car-field changes: a browse-mode
    // "Vortec 5.3" pick survives adding a make filter, and carries into the
    // fitment flow when it's valid for the car (the chips validate it).
    // Only the sticky escape hatch resets — "my engine isn't listed" for an
    // old car must never silence a new one.
    if (pfChosenFam === '__none__') pfChosenFam = null;
    pfMaybeSearch();
  });
});
/* ===== PARTS-TAB WHERE CONTROLS (owner request, 2026-10-23) ==============
 * The Parts search always ran inside the app's zip/radius — these controls
 * make that visible on the tab itself. Same stored center (setZipCenter,
 * jh_zip) and radius (jh_radius) as the Live and Yards tabs — one
 * implementation, three entry points — with the identical free 250 mi cap
 * and Pro gate. Changing either re-runs whatever search/browse is on
 * screen; with no part picked yet, the try-example chips recompute for the
 * new area instead. */
document.getElementById('pf-zip').addEventListener('input', async e => {
  const v = e.target.value.trim();
  document.getElementById('live-zip').value = v;
  await setZipCenter(v);
  updateZipBanner();
  if (pfCat) pfRunSearch(); else pfRenderTry();
});
document.getElementById('pf-radius').addEventListener('change', e => {
  const sel = e.target;
  if (!isPro() && (sel.value === '' || parseFloat(sel.value) > FREE_MAX_RADIUS_MI)) {
    const trigger = sel.value === '' ? 'radius-any-distance' : 'radius-' + sel.value + 'mi';
    // Snap back to the radius actually in effect (the Live select is the
    // source of truth), then pitch — identical to the Yards-tab gate.
    sel.value = document.getElementById('live-radius').value || String(FREE_MAX_RADIUS_MI);
    openUpgradeSheet(trigger);
    return;
  }
  document.getElementById('live-radius').value = sel.value;
  localStorage.setItem('jh_radius', sel.value);
  if (pfCat) pfRunSearch();
});
/* Resync so the three tabs' where controls never disagree: on every Parts
 * visit, and whenever the center changes elsewhere (zip banner, GPS). The
 * zip is left alone while the user is typing in it. */
function pfSyncWhere() {
  const pr = document.getElementById('pf-radius');
  if (!pr) return;
  pr.value = document.getElementById('live-radius').value;
  const pz = document.getElementById('pf-zip');
  const lz = document.getElementById('live-zip');
  if (document.activeElement !== pz) {
    pz.value = lz.value;
    pz.placeholder = lz.placeholder;   // carries 'Near me' when GPS is the center
  }
  pfUpdateWhereSum();
  pfRerunIfPlaceArrived();
}
/* A part picked while no centre was known leaves "Set a zip code (or use your
 * location) up top" in the results (pfRunSearch). Every centre change passes
 * through pfSyncWhere (setZipCenter when a zip lookup comes back, the /geo
 * guess and links via afterPlaceChange, GPS), so the search runs again here
 * once a centre exists. Order matters: the results box is read FIRST. At
 * launch a saved zip is restored before the Parts state is declared (`let
 * pfCat` further down is not initialised yet, and reading it would throw);
 * the box is still empty then, so pfCat is never read before it exists.
 * Only the waiting line triggers it, so a search already on screen is not
 * re-run (and pfCountSearch dedupes a repeat anyway). */
function pfRerunIfPlaceArrived() {
  const out = document.getElementById('pf-results');
  if (!out || !out.querySelector('.pf-empty[data-wait-place]')) return;
  if (!activeZipCoords || !pfCat) return;
  pfRunSearch();
}

/* ===== TRY-EXAMPLE CHIPS (owner request, 2026-10-23) =====================
 * The empty Parts tab used to greet people with a paragraph of instructions;
 * now it greets them with 2-3 one-tap examples that prefill AND run. Picks
 * are computed from the live inventory near the user's zip — the commonest
 * covered car for a fitment query, the engine family with the most donors on
 * rows for a hunt, the spotted part nearby yards list most for a browse — so
 * the first tap always lands on results. Nationwide-common picks fill in
 * when no zip is set (or the area is sparse). One hint line survives: the
 * engine-hunt move isn't guessable from the controls (the owner stumbled
 * there); everything else the examples teach by doing. */
let _pfTry = null, _pfTryKey = null;

function pfTryExamples() {
  const radius = effectiveRadiusMi() || 100;  // examples should be NEAR
  const key = (activeZipCoords ? activeZipCoords.lat + ',' + activeZipCoords.lng : 'nozip') + '|' + radius;
  if (_pfTry && _pfTryKey === key) return _pfTry;
  const cats = interchangeData.categories;
  const catById = id => cats.find(c => c.id === id);
  const ex = { fit: null, hunt: null, browse: null };

  if (activeZipCoords && liveInventory.length) {
    // Index family applications by make|model so the tally pass is a map
    // lookup per car, not a scan of 180+ families per car.
    const famIdx = new Map();
    for (const f of interchangeData.engineFamilies) {
      for (const a of f.apps) {
        if (a[1].endsWith('*')) continue;
        for (const mk of a[0].split('|')) {
          const k = pfSquash(mk) + '|' + pfSquashModel(a[1], mk);
          if (!famIdx.has(k)) famIdx.set(k, new Set());
          famIdx.get(k).add(f);
        }
      }
    }
    const browseCands = ['tailgate', 'headlights', 'front-seats', 'side-mirrors']
      .map(catById).filter(Boolean);
    const models = new Map();   // covered models in range, by popularity
    const famN = new Map();     // engine family -> in-range donor count
    const browseN = new Map();  // spotted-part category -> in-range hits
    for (const v of liveInventory) {
      const d = vehicleDistanceMi(v);
      if (d == null || d > radius) continue;
      const make = canonicalMake(v.make);
      const model = canonicalModel(v.make, v.model);
      const k = pfSquash(make) + '|' + pfSquashModel(model, make);
      const fams = famIdx.get(k);
      let covered = false;
      if (fams) for (const f of fams) {
        if (!f.apps.some(a => pfAppMatches(a, v.year, make, v.model))) continue;
        covered = true;
        famN.set(f, (famN.get(f) || 0) + 1);
      }
      if (covered) {
        let m = models.get(k);
        if (!m) models.set(k, m = { make, model, byYear: new Map(), n: 0 });
        m.n++;
        m.byYear.set(v.year, (m.byYear.get(v.year) || 0) + 1);
      }
      for (const p of (v.topParts || [])) {
        for (const c of browseCands) {
          const toks = c.tokens.length ? c.tokens : [c.label];
          if (toks.some(t => partQueryHit(p, t.toLowerCase()))) {
            browseN.set(c, (browseN.get(c) || 0) + 1);
          }
        }
      }
    }
    // Fitment pick: commonest in-range model with a year that maps to exactly
    // ONE alternator-covered family — one tap, straight to donor rows, no
    // which-engine chooser stop in between. Prefer a year sitting inside a
    // verified group so the showcase search carries Verified-fit rows (a
    // first impression of all-Likely undersells the tier system).
    const alt = catById('alternator');
    const byCount = [...models.values()].sort((a, b) => b.n - a.n);
    let fitFallback = null;
    outer: for (const m of byCount.slice(0, 25)) {
      if (m.n < 3) break;
      const years = [...m.byYear.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
      for (const y of years) {
        const fams = interchangeData.engineFamilies.filter(f => {
          const p = f.parts[alt.id];
          return p && (!p.years || (y >= p.years[0] && y <= p.years[1]))
            && f.apps.some(a => pfAppMatches(a, y, m.make, m.model));
        });
        if (fams.length !== 1) continue;
        const pick = { label: `Alternator — ${y} ${m.make} ${m.model}`,
                       run: () => pfTryRun(alt, { year: y, make: m.make, model: m.model }) };
        const vg = fams[0].parts[alt.id].vg;
        if (vg && vg.some(g => g.some(sp => pfAppMatches(sp, y, m.make, m.model)))) {
          ex.fit = pick;
          break outer;
        }
        if (!fitFallback) fitFallback = pick;
      }
    }
    if (!ex.fit) ex.fit = fitFallback;
    // Hunt pick: the engine family with the most donors on rows near you.
    const topFam = [...famN.entries()].sort((a, b) => b[1] - a[1])[0];
    if (topFam && topFam[1] >= 3) {
      const f = topFam[0];
      ex.hunt = { label: `Hunt a ${f.label.replace(/\s*\(.*\)$/, '')} engine`,
                  run: () => pfTryRun(catById('engine-assembly'), null, f.id) };
    }
    // Browse pick: the spotted body part nearby yards list most.
    const topB = [...browseN.entries()].sort((a, b) => b[1] - a[1])[0];
    if (topB && topB[1] >= 2) {
      const c = topB[0];
      const noun = c.label.toLowerCase();
      ex.browse = { label: `Browse ${noun}${noun.endsWith('s') ? '' : 's'} near you`,
                    run: () => pfTryRun(c, null) };
    }
  }
  // Nationwide-common fallbacks fill any empty slot.
  if (!ex.fit) {
    const alt = catById('alternator');
    ex.fit = { label: 'Alternator — 2005 Toyota Camry',
               run: () => pfTryRun(alt, { year: 2005, make: 'Toyota', model: 'Camry' }) };
  }
  if (!ex.hunt) {
    const f = interchangeData.engineFamilies.find(x => x.label.startsWith('GM Gen III Vortec'));
    if (f) ex.hunt = { label: `Hunt a ${f.label.replace(/\s*\(.*\)$/, '')} engine`,
                       run: () => pfTryRun(catById('engine-assembly'), null, f.id) };
  }
  if (!ex.browse) {
    const c = catById('tailgate');
    if (c) ex.browse = { label: 'Browse tailgates near you', run: () => pfTryRun(c, null) };
  }
  _pfTry = [ex.fit, ex.hunt, ex.browse].filter(Boolean);
  _pfTryKey = key;
  return _pfTry;
}

function pfTryRun(cat, car, famId) {
  track('pf-try-chip');
  pfCat = cat;
  pfSetPartText(cat.label);
  pfChosenFam = famId || null;
  document.getElementById('pf-year').value = car ? String(car.year) : '';
  document.getElementById('pf-make').value = car ? car.make : '';
  pfPopulateModels();
  document.getElementById('pf-model').value = car ? car.model : '';
  if (!activeZipCoords) {
    // Keep the chips on screen — the generic empty state would eat them.
    document.getElementById('pf-status').textContent =
      'Set a zip (or use your location) up top, then tap an example.';
    return;
  }
  pfRunSearch();
}

function pfRenderTry() {
  const out = document.getElementById('pf-results');
  // Only greet an idle results area — never stomp on real search output.
  if (out.querySelector('.pf-row-card, .pf-results-head, .pf-empty:not(.pf-vonly-none), .pf-coverage-form')) return;
  if (!interchangeData) return;
  const ex = pfTryExamples();
  out.innerHTML =
    `<div class="pf-try"><span class="pf-try-label">Try:</span>`
    + ex.map((e, i) => `<button type="button" class="pf-chip pf-try-chip" data-try="${i}">${escapeHtml(e.label)}</button>`).join('')
    + `</div>`
    + `<div class="pf-hint">Hunting an engine? Pick &ldquo;Engine assembly&rdquo; as the part, then choose your engine.</div>`;
}
document.getElementById('pf-results').addEventListener('click', e => {
  const chip = e.target.closest('.pf-try-chip');
  if (chip && _pfTry && _pfTry[chip.dataset.try]) _pfTry[chip.dataset.try].run();
});

/* The Parts tab owns the finder now: data loads lazily on first visit, the
 * last search is restored so a returning user is one tap from results, and
 * an idle results area greets every visit with the try-example chips
 * (recomputed if the zip changed since last look). */
let pfInited = false;
function initPartsTab() {
  pfSyncWhere();   // pick up any zip/radius change made on the other tabs
  pfUpdateWhereSum();
  setTimeout(pfFitPart, 0);
  if (pfInited) { loadInterchange().then(pfRenderTry); return; }
  pfInited = true;
  track('part-finder-open');
  loadInterchange().then(() => {
    pfPopulatePickers();
    try {
      const saved = JSON.parse(localStorage.getItem('jh_pf') || 'null');
      if (saved && !pfCat) {
        const cat = (interchangeData ? interchangeData.categories : []).find(c => c.id === saved.cat);
        if (cat) { pfCat = cat; pfSetPartText(cat.label); }
        if (saved.year) document.getElementById('pf-year').value = saved.year;
        if (saved.make) { document.getElementById('pf-make').value = saved.make; pfPopulateModels(); }
        if (saved.model) document.getElementById('pf-model').value = saved.model;
      }
    } catch (e) { /* corrupt saved state — start clean */ }
    pfRenderTiles();
    pfRenderTry();
  });
}
// Quiet hand-off to the Yards price comparison — the compare feature lives
// there; we just carry the chosen part across and let its combobox resolve.
document.getElementById('pf-compare-link').addEventListener('click', () => {
  const label = pfCat ? pfCat.label : '';
  document.querySelector('.tab[data-tab="yards"]').click();
  if (label) {
    compareInput.value = label;
    document.getElementById('compare-go').click();
  } else {
    compareInput.focus();
  }
});
document.getElementById('yards-filter-chain').addEventListener('change', renderYards);
document.getElementById('yards-filter-state').addEventListener('change', renderYards);

/* ===== PROFIT BREAKDOWN ===== */
/* ===== TABS ===== */
/* Re-tap the tab you're on: first close a screen pushed over it (photo,
 * car screen, Walk the rows, the map's yard sheet), then scroll its list to
 * the top. Instant when the user prefers reduced motion. Returns what it did. */
function tabRetap() {
  if (document.querySelector('#photo-viewer.open')) { closePhotoViewer(); return 'closed-photo'; }
  if (document.querySelector('#car-detail.open')) { closeCarDetail(); return 'closed-car'; }
  if (document.querySelector('#yard-rows.open')) { closeYardRows(); return 'closed-rows'; }
  if (typeof yardsView !== 'undefined' && yardsView === 'map' && document.getElementById('tab-yards').classList.contains('active')) {
    if (_mapSheetLoc) { selectMapYard(null); return 'closed-sheet'; }
    if (_sheetState === 'full' || _sheetState === 'min') { setSheetState('peek'); document.getElementById('ms-body').scrollTop = 0; return 'sheet-peek'; }
    document.getElementById('ms-body').scrollTop = 0; return 'top';
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  return 'top';
}
const _tabScrollY = {};   // tab name -> scrollY when it was last left
/* Cars is redrawn when its tab is opened again, and tiles not drawn yet
 * stand in at an estimated height, so the scroll number alone can land a
 * row off (found 2026-11-16: with the alert card above the screen, coming
 * back was ~100 px short). So the tile at the top of the screen is
 * remembered on leaving and put back where it was, over a few frames while
 * the rows above settle. A touch, wheel or key press ends it at once. */
let _liveAnchor = null;
function feedAnchor() {
  for (const t of document.querySelectorAll('#live-grid > .car-tile')) {
    const r = t.getBoundingClientRect();
    if (r.bottom > 0) return { key: t.dataset.vkey, top: r.top };
  }
  return null;
}
function feedAnchorRestore(a) {
  if (!a || !a.key) return;
  // Up to about half a second: rows above are drawn a few at a time, each
  // one moving the rest by the difference from its estimate.
  let tries = 30, steady = 0, stop = false;
  const cancel = () => { stop = true; };
  const evs = ['touchstart', 'wheel', 'keydown'];
  evs.forEach(n => window.addEventListener(n, cancel, { once: true, passive: true }));
  const done = () => evs.forEach(n => window.removeEventListener(n, cancel));
  const step = () => {
    if (stop || !document.getElementById('tab-live').classList.contains('active')) { done(); return; }
    const t = document.querySelector(`#live-grid > .car-tile[data-vkey="${CSS.escape(a.key)}"]`);
    if (!t) { done(); return; }
    const d = t.getBoundingClientRect().top - a.top;
    if (Math.abs(d) > 0.5) { window.scrollBy(0, d); steady = 0; } else steady++;
    if (--tries > 0 && steady < 6) requestAnimationFrame(step); else done();
  };
  step();
}
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', (e) => {
    // A real tap on the tab already showing (not a programmatic switch).
    if (e.isTrusted !== false && tab.classList.contains('active') && document.getElementById('tab-' + tab.dataset.tab).classList.contains('active')) {
      tabRetap();
      return;
    }
    // Remember where the tab being left was scrolled to (see below).
    const leaving = document.querySelector('.tab.active');
    if (leaving && leaving !== tab) _tabScrollY[leaving.dataset.tab] = window.scrollY;
    if (leaving && leaving.dataset.tab === 'live' && tab.dataset.tab !== 'live') _liveAnchor = feedAnchor();
    if (leaving && leaving.dataset.tab === 'live' && tab.dataset.tab !== 'live') narrowFlushMake();
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
    if (tab.dataset.tab === 'yards') renderYards();
    layoutMapMode();
    if (tab.dataset.tab === 'live') renderLive();
    if (tab.dataset.tab === 'parts') initPartsTab();
    if (tab.dataset.tab === 'alerts') renderAlerts();
    // Each tab keeps its own place (tester feedback 2026-11-13: after
    // scrolling to the bottom of one tab, the next tab opened at the bottom
    // too, because all tabs share the page's scroll). A tab not opened yet
    // starts at the top; coming back to one returns to where it was left;
    // re-tapping it goes to the top (tabRetap). Real taps only: app code that
    // switches tabs places the page itself (a shared car, a watch link).
    if (e.isTrusted !== false) {
      const locked = document.documentElement.classList.contains('map-lock');
      window.scrollTo(0, locked ? 0 : (_tabScrollY[tab.dataset.tab] || 0));
      if (!locked && tab.dataset.tab === 'live' && _tabScrollY.live) feedAnchorRestore(_liveAnchor);
    }
  });
});


/* ===== ALERTS / WATCHLIST ===== */
const WATCHLIST_KEY = 'yardscout_watchlist';
const ALERTED_KEY = 'yardscout_alerted';
// One-time migration from the pre-rebrand keys.
for (const [oldK, newK] of [['junkyard_hunter_watchlist', WATCHLIST_KEY], ['junkyard_hunter_alerted', ALERTED_KEY]]) {
  const v = localStorage.getItem(oldK);
  if (v !== null && localStorage.getItem(newK) === null) localStorage.setItem(newK, v);
  if (v !== null) localStorage.removeItem(oldK);
}

function loadWatchlist() {
  try { return JSON.parse(localStorage.getItem(WATCHLIST_KEY)) || []; }
  catch { return []; }
}
function saveWatchlist(list) {
  localStorage.setItem(WATCHLIST_KEY, JSON.stringify(list));
  // Native app: mirror watches to the alert backend (no-op until push enabled).
  if (IS_NATIVE && typeof syncDeviceRegistration === 'function') syncDeviceRegistration();
  // Web Pro members with email alerts on: mirror watches for email dispatch
  // (no-op for free users / alerts off — see the EMAIL ALERTS section).
  if (!IS_NATIVE && typeof syncEmailAlertWatches === 'function') syncEmailAlertWatches();
}
function loadAlerted() {
  try { return JSON.parse(localStorage.getItem(ALERTED_KEY)) || {}; }
  catch { return {}; }
}
function saveAlerted(obj) { localStorage.setItem(ALERTED_KEY, JSON.stringify(obj)); }

/* Another way to read a car for one watch, as [make, model], or null
 * (owner, 2026-12-10). Ram is a make of its own here from the 2011 model
 * year (yards file no 2010 truck under Ram), but 2011–12 Ram VINs still say
 * Dodge:
 *  - a Dodge "Ram …" from 2011 on reads as Ram "…" for a Ram watch. vPIC and
 *    many yards list 2011–12 Ram trucks as Dodge "Ram 1500", and a few yards
 *    list later ones that way too;
 *  - the 2011 Dakota, moved to Ram with its Dodge badges kept (yards list it
 *    9 and 9), reads as either make: a Dodge one as Ram for a Ram watch, a
 *    Ram one as Dodge for a Dodge watch.
 * Dodge Rams before 2011 stay Dodge. The other direction for Ram pickups (a
 * Dodge "Ram 1500" watch, a car filed under Ram) already matches through
 * MAKE_IN_MODEL. The same code is in backend/src/alerts.js; keep the two identical. */
const RAM_BRAND_FIRST_YEAR = 2011;
const RAM_DAKOTA_YEAR = 2011;
function carReadAs(w, v) {
  const y = Number(v.year);
  if (!(y >= RAM_BRAND_FIRST_YEAR)) return null;
  const wmk = canonMakeLow(w.make), cmk = canonMakeLow(v.make), model = String(v.model || '').trim();
  if (wmk === 'ram' && cmk === 'dodge') {
    const m = /^ram(?![a-z])[\s-]*(.*)$/i.exec(model);
    if (m) return ['Ram', m[1] || model];
  }
  if (y === RAM_DAKOTA_YEAR && /^dakota\b/i.test(model)) {
    if (wmk === 'ram' && cmk === 'dodge') return ['Ram', model];
    if (wmk === 'dodge' && cmk === 'ram') return ['Dodge', model];
  }
  return null;
}

/* Ram pickups under every name a yard gives them (owner, 2026-12-10): Dodge
 * "Ram 1500", "Ram Pickup", "Ram", "Ram Truck 1500", "Ram Pickup 1500 Series",
 * "D1500", "1500 Pickup", "W150", and Ram "1500", "1500 Classic". The yards
 * that list "Ram", "Ram Pickup" or "1500 Pickup" list their vans apart ("Ram
 * Van", "1500 Van"), so those names are pickups.
 *  - a watch on "Ram Pickup" (or "Ram Truck", or just "Ram") takes any Ram
 *    pickup under Dodge or Ram;
 *  - a watch that names a series and nothing more ("Ram 1500", "D1500",
 *    "1500 Pickup", Ram "1500") takes that series under any of those names.
 *    A watch with more in its name ("1500 Classic", "Ram 1500 Quad Cab")
 *    stays as narrow as before;
 *  - vans, wagons, ProMaster, C/V, Sprinter, the Ram 50, the Ramcharger and
 *    the Dakota are not Ram pickups. A Dodge listed without the word Ram
 *    counts from 1981, when the D-series pickups became the Ram;
 *  - a watch that names a series never takes another series or another
 *    line. Before, "Ram 1500" took the ProMaster 1500 van and "Ram 150" (the
 *    1981–93 half-ton) took every "Ram 1500", by the letters alone;
 *  - a Ram watch still takes a Dodge-listed truck only from 2011 on.
 * ramPickupSeries gives null (another make, a name it cannot place, or a
 * Dodge before 1981 listed without Ram), false (another Dodge or Ram line),
 * '' (a Ram pickup, series not given), 'any' (a watch on any Ram pickup) or
 * the series ('1500', '150' ...). ramPickupVerdict gives true (the same
 * pickup), false (not this watch's series) or null (the usual rule decides).
 * The same code is in backend/src/alerts.js; keep the two identical. */
const RAM_PICKUP_FIRST_YEAR = 1981;
function ramPickupSeries(make, model, year, isWatch) {
  const mk = canonMakeLow(make);
  if (mk !== 'dodge' && mk !== 'ram') return null;
  let m = String(model || '').toLowerCase().replace(/\bpower wagon\b/g, 'power').trim().replace(/^dodge[\s-]+/, '');
  if (/\b(vans?|wagons?|promaster|pro master|c\/v|cv|cargo|caravan|dakota|charger|ramcharger|sprinter|b[\s-]?\d{3,4})\b/.test(m)) return false;
  const named = /^ram(?![a-z])[\s-]*/.exec(m);
  if (named) m = m.slice(named[0].length).trim();
  if (named && /^50(?![0-9])/.test(m)) return false;
  const bare = /^(pickups?|trucks?|pu|p\/u|series|pickup series)?$/;
  if (named) {
    if (bare.test(m)) return isWatch ? 'any' : '';
    const s = /^(?:(?:pickup|truck)\s+)?[dw]?-?(100|150|250|350|1500|2500|3500)(?![0-9])\s*(.*)$/.exec(m);
    if (s && (!isWatch || bare.test(s[2]))) return s[1];
    if (isWatch) return null;
    const t = /(?:^|\s)[dw]?-?(100|150|250|350|1500|2500|3500)(?![0-9])/.exec(m);
    return t ? t[1] : '';
  }
  const s = /^([dw][\s-]?)?(100|150|250|350|1500|2500|3500)(?![0-9])\s*(.*)$/.exec(m);
  if (!s || (isWatch && !bare.test(s[3]))) return null;
  if (mk === 'dodge') {
    if (!s[1] && !/\b(pickups?|pu|p\/u|trucks?)\b/.test(s[3])) return null;
    if (!isWatch && !(Number(year) >= RAM_PICKUP_FIRST_YEAR)) return null;
  }
  return s[2];
}
// The watch's side, worked out once per watch (the rule runs for every car).
const RAM_WATCH_MEMO = new WeakMap();
function ramPickupVerdict(w, v) {
  let k = RAM_WATCH_MEMO.get(w);
  if (!k || k.make !== w.make || k.model !== w.model) {
    k = { make: w.make, model: w.model, ws: ramPickupSeries(w.make, w.model, null, true), wmk: canonMakeLow(w.make) };
    RAM_WATCH_MEMO.set(w, k);
  }
  const ws = k.ws;
  if (!ws) return null;
  const cs = ramPickupSeries(v.make, v.model, v.year, false);
  if (ws !== 'any' && (cs === false || (cs && cs !== ws))) return false;
  if (cs === null || cs === false || (ws !== 'any' && ws !== cs)) return null;
  if (k.wmk === 'ram' && canonMakeLow(v.make) !== 'ram' && !(Number(v.year) >= RAM_BRAND_FIRST_YEAR)) return null;
  return true;
}

/* A watch named "<model> <body>" ("Versa Sedan", "Civic Wagon"), split into
 * the plain model and the VIN decode's word for the body, or null. One yard
 * calls a car "Versa Sedan" and the rest list it as "Versa", so that watch
 * saw one car while 2,148 were listed (2026-12-22). A plain-named car matches
 * when its VIN decode says that body; with no decode it does not. The base
 * must be the car's whole model, never a part of it. Infiniti's G line is
 * sold by engine (G25, G35, G37), so "G Coupe" reads those. The same code is
 * in backend/src/alerts.js; keep the two identical. */
const BODY_WORDS = { sedan: 'sedan', coupe: 'coupe', hatchback: 'hatchback', hatch: 'hatchback', wagon: 'wagon', convertible: 'convertible' };
const BODY_WATCH_MEMO = new Map();
function bodyWatchName(model) {
  const s = String(model || '').toLowerCase().trim();
  let k = BODY_WATCH_MEMO.get(s);
  if (k === undefined) {
    const m = /^(.*\S)\s+(sedan|coupe|hatchback|hatch|wagon|convertible)$/.exec(s);
    k = m ? { base: m[1], body: BODY_WORDS[m[2]] } : null;
    if (BODY_WATCH_MEMO.size > 2000) BODY_WATCH_MEMO.clear();
    BODY_WATCH_MEMO.set(s, k);
  }
  return k;
}
/** True when the car is the watch's plain model with the watch's body style. */
function bodyWatchReads(entry, v) {
  const k = bodyWatchName(entry.model);
  if (!k) return false;
  const ex = extrasFor(v);
  if (!ex || ex[extraIdx.body] !== k.body) return false;
  const mk = canonMakeLow(entry.make), car = String(v.model || '').toLowerCase().trim();
  if (!mk || canonMakeLow(v.make) !== mk) return false;
  let base = k.base;
  for (const own of [mk, String(entry.make || '').toLowerCase().trim()]) {
    if (own && base.startsWith(own + ' ')) { base = base.slice(own.length + 1).trim(); break; }
  }
  if (mk === 'infiniti' && base === 'g') return /^g ?(25|35|37)x?$/.test(car);
  return String(canonicalModel(v.make, car) || '').toLowerCase() === String(canonicalModel(entry.make, base) || '').toLowerCase();
}

function watchlistMatches(entry, v) {
  const ram = ramPickupVerdict(entry, v);
  if (ram === false) return false;
  if (watchlistMatchesAs(entry, v, v.make, v.model)) return true;
  const alt = carReadAs(entry, v);
  if (alt !== null && watchlistMatchesAs(entry, v, alt[0], alt[1])) return true;
  // A Ram pickup under another name reads as the watch's own make/model; the
  // years, distance and trim/drive filters still apply to the real car.
  if (ram === true && watchlistMatchesAs(entry, v, entry.make, entry.model)) return true;
  // The same for "<model> Sedan" and a plain-named car whose VIN says sedan.
  return bodyWatchReads(entry, v) && watchlistMatchesAs(entry, v, entry.make, entry.model);
}

/* Whether a yard's model (lower case) holds a watch's model name as a name
 * of its own (support, 2026-12-14: a Cherokee alert listed Grand
 * Cherokees). Not after "Grand" or "New" (Grand Cherokee, Grand Caravan,
 * Grand Marquis, New Beetle) unless the watch says so, and not starting
 * inside another word (Trailblazer for Blazer, XC70 for C70, C-Class for
 * CLA; a hyphen after a letter joins). A name starting with a digit may
 * follow letters ("1500" in C1500), and any name may run on into more
 * letters, for yards that cut names short ("Lega" for Legacy). Same code
 * as modelHoldsName in backend/src/alerts.js; keep the two identical. */
function modelHoldsName(carLow, wm) {
  if (!wm) return false;
  const lead = /^[a-z]/.test(wm), own = /^(grand|new)\b/.test(wm);
  for (let i = carLow.indexOf(wm); i >= 0; i = carLow.indexOf(wm, i + 1)) {
    const before = carLow.slice(0, i);
    if (lead && /[a-z]-?$/.test(before)) continue;
    if (!own && /(?:^|[^a-z])(?:grand|new)[\s-]*$/.test(before)) continue;
    return true;
  }
  return false;
}

/* One pass of the rule, with the car read as carMake / carModel. */
function watchlistMatchesAs(entry, v, carMake, carModel) {
  // Canonicalize BOTH makes: a watch saved as "MINI Cooper" or "Vw" before
  // the 2026-10 make merge must keep matching the merged inventory.
  const makeLow = canonicalMake(entry.make).toLowerCase();
  let modelLow = (entry.model || '').toLowerCase().trim();
  // Older watches carry their own make in the model ("Infiniti G35"); drop it.
  // Same rule as watchModelLow in backend/src/alerts.js.
  for (const mk of [makeLow, String(entry.make || '').toLowerCase().trim()]) {
    if (mk && modelLow.startsWith(mk + ' ')) { modelLow = modelLow.slice(mk.length + 1).trim(); break; }
  }
  // A watch built from a car a yard filed under the wrong make ("Scion tC"
  // under Toyota) keeps matching after the scan moved it (Scion / tC).
  const firstWord = modelLow.split(/\s+/)[0] || '';
  const carMakeLow = canonicalMake(carMake).toLowerCase();
  // A car with no make passes no make's watch, as on the server. (With no
  // model, firstWord is "" too, and "" === "" let the 5 make-less cars of the
  // 2026-12-10 scan light up every any-model watch.)
  if (makeLow && !carMakeLow.includes(makeLow) && (!firstWord || carMakeLow !== firstWord)) return false;
  if (modelLow && carMakeLow === firstWord && firstWord !== makeLow) modelLow = modelLow.slice(firstWord.length).trim() || modelLow;
  // A watch on just "Ram" (made from a truck a yard listed as Dodge "Ram")
  // takes any car filed under make Ram (owner, 2026-12-10), as on the server.
  // Ram only: a Hyundai "Genesis" watch must not take every Genesis-make car.
  if (modelLow === 'ram' && carMakeLow === 'ram') modelLow = '';
  if (modelLow) {
    // Match raw yard spelling OR the canonical alias (so a watch for "WRX"
    // catches a car a yard filed as "Impreza WRX", and vice versa). The
    // server's watchMatches uses the same rule, so what lights up here is
    // what gets pushed.
    const rawMatch = modelHoldsName((carModel || '').toLowerCase(), modelLow);
    const canonMatch = String(canonicalModel(carMake, carModel) || '').toLowerCase()
      === String(canonicalModel(entry.make, modelLow) || '').toLowerCase();
    if (!rawMatch && !canonMatch) return false;
  }
  if (entry.yrMin && v.year < entry.yrMin) return false;
  if (entry.yrMax && v.year > entry.yrMax) return false;
  if (entry.matchOnly && !v.hasMatch) return false;
  // Radius-scoped watches (center snapshotted when the watch was created).
  if (entry.radiusMi && entry.lat != null && entry.lng != null) {
    if (v.lat == null || v.lng == null) return false;
    if (haversineMiles(entry.lat, entry.lng, v.lat, v.lng) > entry.radiusMi) return false;
  }
  if (!vpicFilterMatches(entry, v)) return false;
  return true;
}

/* Trim / drivetrain filters (Pro) — the SAME rule as vpicMatches() in
 * backend/src/alerts.js, so the in-app hit count and the server's push agree:
 *   driveFilter '4x4' → VIN-decoded drive type names 4WD or AWD;
 *   '2wd' → FWD, RWD or 4x2. No decoded drive type → no match ("only cars
 *   whose VIN decode confirms it").
 *   trimFilter → case-insensitive substring of the decoded trim OR series,
 *   only when the decode is 'usable'. No usable decode → no match.
 * TODO(manual-transmission): "manual confirmed" lives in vehicle_extras.json,
 * not in the shards the server matches — not a watch filter yet. */
/* Trim watch matching, shared by the Worker (alerts.js) and the web shell
 * (app.js) — keep the two copies identical.
 *
 * The decoder (NHTSA vPIC) names trims in its own words, not the badge's:
 * "Grade: SR5 V6", "Luxury" for a Toyota Limited, "Base/LS", "1LT". A
 * plain substring test also over-matches ("LT" hits "LTZ", "SE" hits
 * "SEL"). So: both sides are split into lowercase tokens, a leading
 * digit is split off a token ("1LT" -> "1","lt"), and the query's tokens
 * must appear contiguously in trim+series. Then a small, make-scoped
 * alias table lets the words a shopper would type ("Limited", "base")
 * find the decoder's label. */
const TRIM_ALIASES = [
  // make (lowercase, or '*' for any) + a set of interchangeable words
  { make: 'toyota', words: ['limited', 'luxury'] },
  { make: 'lexus', words: ['limited', 'luxury'] },
  { make: '*', words: ['base', 'std', 'standard'] },
  { make: '*', words: ['grand touring', 'gt'] },
];
function trimTokens(s) {
  const out = [];
  for (const raw of String(s || '').toLowerCase().replace(/grade:/g, ' ').split(/[^a-z0-9]+/)) {
    if (!raw) continue;
    const m = raw.match(/^(\d)([a-z]{2,})$/); // "1lt" -> "1","lt"
    if (m) { out.push(m[1]); out.push(m[2]); } else out.push(raw);
  }
  return out;
}
function tokensContain(hay, needle) {
  if (!needle.length) return false;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}
function trimQueryVariants(query, make) {
  const q = String(query || '').trim().toLowerCase();
  const mk = String(make || '').trim().toLowerCase();
  const variants = new Set([q]);
  for (const a of TRIM_ALIASES) {
    if (a.make !== '*' && a.make !== mk) continue;
    for (const w of a.words) {
      if (!tokensContain(trimTokens(q), trimTokens(w))) continue;
      for (const alt of a.words) if (alt !== w) variants.add(q.replace(w, alt));
    }
  }
  return [...variants];
}
function trimFilterMatches(query, trim, series, make) {
  const hay = trimTokens(`${trim || ''} ${series || ''}`);
  return trimQueryVariants(query, make).some((v) => tokensContain(hay, trimTokens(v)));
}

function vpicFilterMatches(entry, v) {
  const drive = entry.driveFilter || '';
  const trim = String(entry.trimFilter || '').trim().toLowerCase();
  if (!drive && !trim) return true;
  if (drive) {
    const dt = String(v.vpicDriveType || '');
    if (!dt) return false;
    if (drive === '4x4' && !/4WD|AWD|4x4/i.test(dt)) return false;
    if (drive === '2wd' && !/FWD|RWD|4x2/i.test(dt)) return false;
  }
  if (trim) {
    if (v.vpicTrimQuality !== 'usable') return false;
    if (!trimFilterMatches(trim, v.vpicTrim, v.vpicSeries, v.make)) return false;
  }
  return true;
}

function getWatchlistHits() {
  const watchlist = loadWatchlist();
  if (!watchlist.length || !liveLoaded) return [];
  const results = [];
  for (const entry of watchlist) {
    const hits = liveInventory.filter(v => watchlistMatches(entry, v));
    results.push({ entry, hits });
  }
  return results;
}

/* ===== FORECAST UNDER A WATCH (Alerts tab, 2026-11-19) =====
 * A watch row gets the compact arrival forecast (docs/forecast.js) when the
 * history can answer for exactly what it watches: one make and one model, a
 * saved centre and a finite radius, and no trim, drive or "Parts only"
 * filter (the history counts the whole model, so a narrower watch would be
 * overstated: nothing shows there). Read only: the watch list is never
 * written here (rule 6). Pure (tested): the ctx, or null. */
function watchForecastCtx(e) {
  if (!e || typeof e !== 'object') return null;
  const make = String(e.make || '').trim();
  let model = String(e.model || '').trim();
  if (!make || !model) return null;
  if (e.trimFilter || e.driveFilter || e.matchOnly) return null;
  const lat = typeof e.lat === 'number' && isFinite(e.lat) ? e.lat : null;
  const lng = typeof e.lng === 'number' && isFinite(e.lng) ? e.lng : null;
  const r = typeof e.radiusMi === 'number' && isFinite(e.radiusMi) && e.radiusMi > 0 ? e.radiusMi : null;
  if (lat === null || lng === null || r === null) return null;
  // Older watches carry their own make in the model ("Infiniti G35").
  if (model.toLowerCase().startsWith(make.toLowerCase() + ' ')) model = model.slice(make.length + 1).trim();
  const yr = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : null; };
  return { make, model, year: null, yrMin: yr(e.yrMin), yrMax: yr(e.yrMax), lat, lng, radiusMi: r, where: 'alerts', compact: true };
}
/* Folded (2026-12-01, owner: "I had to scroll so far down to see cars
 * within alerts"): the forecast sits behind one tap, a <details> whose label
 * is the forecast's own headline ("About 2 a week land within 100 mi"). It
 * still loads with the row, so the fold appears only when there is a
 * forecast to show. Counters: watch-forecast/shown as before (once a visit,
 * when one renders under a row, now inside its fold), and
 * watch-forecast/open the first time one is unfolded in a visit. */
let _watchForecastCounted = false, _watchForecastOpenCounted = false;
const _wfOpen = new Set();   // unfolded forecasts this visit, by the watch's addedAt
const WF_CHEV = '<svg class="chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
function watchForecastMountAll(entries) {
  document.querySelectorAll('#alert-watchlist .watch-forecast[data-wf]').forEach(el => {
    const ctx = watchForecastCtx(entries[+el.dataset.wf]);
    if (!ctx) return;
    const fold = el.closest('.wf-fold');
    try {
      if (!(window.YSForecast && typeof window.YSForecast.mount === 'function')) return;
      Promise.resolve(window.YSForecast.mount(el, ctx)).then(st => {
        if (!st || !el.isConnected) return;
        if (fold) {
          const h = el.querySelector('.ysf-headline'), lab = fold.querySelector('.wf-h');
          if (lab) lab.textContent = h ? h.textContent : '';
          fold.hidden = false;
        }
        if (!_watchForecastCounted) { _watchForecastCounted = true; try { sendEvent('watch-forecast/shown'); } catch (e) { /* never break */ } }
      }, () => {});
    } catch (e) { /* the forecast must never break the watch list */ }
  });
}
document.getElementById('alert-watchlist').addEventListener('toggle', (e) => {
  const d = e.target;
  if (!d || !d.classList || !d.classList.contains('wf-fold')) return;
  if (d.open) {
    _wfOpen.add(d.dataset.wfk);
    if (!_watchForecastOpenCounted) { _watchForecastOpenCounted = true; try { sendEvent('watch-forecast/open'); } catch (err) { /* never break */ } }
  } else _wfOpen.delete(d.dataset.wfk);
}, true);   // 'toggle' does not bubble: listen in the capture phase

/* ===== ALERTS TAB ORDER (2026-12-01) =====
 * Someone with watches came for the cars: the matching cars first (newest
 * first, an alert's car on top), then "Your watches" with a "+ Add a
 * vehicle" button that unfolds the form, then the free email alert card
 * (web) and the explainer. Someone with no watches still meets the
 * explainer and the open form first, as before. The same elements move;
 * nothing is rebuilt, so every id, handler and Pro gate stays as it was. */
let _alertAddOpen = false;      // the form unfolded by "+ Add a vehicle" (or Edit, or a link's prefill)
let _alertMatchesAll = false;   // "Show all N cars" tapped this visit
const ALERT_MATCHES_FIRST = 10;
function alertsArrange(has) {
  const $ = (id) => document.getElementById(id);
  const tab = $('tab-alerts'), how = $('alerts-how-head'), arrival = $('alert-arrival'), intro = $('alerts-intro'),
    panel = $('alert-add-panel'), wsec = $('alert-watches-sec'), whead = $('alert-watches-head'), wl = $('alert-watchlist'),
    msec = $('alert-matches-sec'), grid = $('alert-matches-grid'), addBtn = $('alert-add-open');
  if (!tab || !how || !arrival || !intro || !panel || !wsec || !whead || !wl || !msec || !grid || !addBtn) return;
  tab.classList.toggle('alerts-has-watches', has);
  const open = !has || _alertAddOpen || !!editingWatchAddedAt;
  panel.hidden = !open;
  whead.hidden = !has;
  addBtn.setAttribute('aria-expanded', String(has && open));
  addBtn.textContent = has && open ? 'Close' : '+ Add a vehicle';
  addBtn.classList.toggle('btn-primary', !(has && open));   // "Close" is the quiet button
  const mh = $('alert-matches-h');
  if (mh) mh.textContent = has ? 'Cars matching your watches' : 'Current matches in yard';
  // Nodes move only when out of place: moving one blurs a field being typed
  // in inside it, and the tab re-renders when a background load lands.
  const inOrder = (parent, nodes) => nodes.every((n, i) => n.parentNode === parent
    && (!i || !!(nodes[i - 1].compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING)));
  if (has) {
    if (arrival.parentNode !== msec || arrival.nextElementSibling !== grid) msec.insertBefore(arrival, grid);
    if (panel.parentNode !== wsec || panel.nextElementSibling !== wl) wsec.insertBefore(panel, wl);
    // matches, watches (head, form, list, free alert), explainer, then "How alerts reach you"
    if (!inOrder(tab, [msec, wsec, intro, how])) for (const n of [msec, wsec, intro]) tab.insertBefore(n, how);
  } else {
    if (!inOrder(tab, [arrival, intro])) {
      const first = document.getElementById('watch-intent');
      tab.insertBefore(arrival, first && first.parentNode === tab ? first.nextSibling : tab.firstChild);
    }
    // explainer, open form, (empty) list, matches, then "How alerts reach you"
    if (!inOrder(tab, [intro, panel, wsec, msec, how])) for (const n of [intro, panel, wsec, msec]) tab.insertBefore(n, how);
  }
}
function alertsAddOpen(open, { focus = false } = {}) {
  _alertAddOpen = !!open;
  alertsArrange(loadWatchlist().length > 0);
  if (open && focus) {
    const mk = document.getElementById('alert-make');
    if (mk) {
      mk.scrollIntoView({ block: 'center' });
      try { mk.focus({ preventScroll: true }); } catch (e) { /* older engines */ }
    }
  }
}
document.getElementById('alert-add-open').addEventListener('click', () => {
  const open = !(_alertAddOpen || editingWatchAddedAt);
  if (!open && editingWatchAddedAt) { cancelWatchEdit(); return; }
  alertsAddOpen(open, { focus: open });
});
document.getElementById('alert-matches-more').addEventListener('click', (e) => {
  _alertMatchesAll = true;
  document.querySelectorAll('#alert-matches-grid > .car-card[hidden]').forEach(c => { c.hidden = false; });
  e.currentTarget.hidden = true;
});
/* One car in the Alerts lists: the pull-sheet row the Cars list uses (row
 * plate, one primary action, the car screen a tap away). Part names are
 * free; prices stay Pro. alerted: the car an alert was opened for. */
function alertMatchCardHtml(v, watchlist, alerted) {
  const isMatch = v.hasMatch;
  const setOutDate = parseYardDate(v.dateAdded);
  const dateStr = setOutDate ? setOutDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  const matchedEntries = watchlist.filter(e => watchlistMatches(e, v));
  const matchedRules = matchedEntries.map(e =>
    [e.make, e.model].filter(Boolean).join(' ') || 'Any'
  );
  const key = vehicleKey(v);
  const d = vehicleDistanceMi(v);
  return `
      <article class="car-card match-card${alerted ? ' is-alerted' : ''}" data-vkey="${escapeHtml(key)}">
        <div class="cc-head">
          ${rowPlateHtml(v.row)}
          <div class="cc-id">
            <h3 class="car-name"><button type="button" class="car-open" data-vkey="${escapeHtml(key)}">${escapeHtml(`${v.year} ${v.make} ${v.model}`)}</button></h3>
            <div class="live-card-location">${ICON.pin} <span class="loc-name">${escapeHtml(v.location)}</span>${d != null ? ' <span class="dist">&middot; ' + Math.round(d) + ' mi</span>' : ''}${saleBadgeHtml(v.location)}</div>
            <div class="car-meta"><span class="car-meta-text">${dateStr ? `<span title="Set-out date published by the yard">${setOutWords(v.dateAdded)}</span>` : 'Set-out date unknown'}${vinMetaHtml(v).warn}${matchedRules.length ? ` &middot; matched: ${escapeHtml(matchedRules.join(', '))}` : ''}</span></div>
          </div>
          <div class="car-badges">${notableTrimBadgeHtml(v)}${alerted ? '<span class="badge badge-alert">From your alert</span>' : '<span class="badge badge-new">Watch hit</span>'}</div>
        </div>
        ${recapLineHtml(v, matchedEntries)}
        ${isMatch && v.topParts && v.topParts.length ? `<button type="button" class="parts-summary car-open" data-vkey="${escapeHtml(key)}"><span>${v.topParts.length} part${v.topParts.length > 1 ? 's' : ''} to check: ${escapeHtml(partsByValue(v.topParts, v.location).slice(0, 3).map(p => p.name).join(', '))}${v.topParts.length > 3 ? ' and more' : ''}</span>${ICON.chev}</button>` : ''}
        <div class="cc-actions">
          ${pullBtnHtml(key)}
          ${cardEndActionsHtml(key)}
        </div>
      </article>`;
}
function renderAlerts() {
  // The form's names (when the whole scan is not in yet) and the zip / car card.
  if (document.getElementById('tab-alerts').classList.contains('active')) loadWatchNames();
  renderWatchIntent();
  const watchlist = loadWatchlist();
  const has = watchlist.length > 0;
  alertsArrange(has);
  const results = getWatchlistHits();
  // Email-alerts panel state (web only; defined in the EMAIL ALERTS section).
  if (typeof refreshEmailAlertsUi === 'function') refreshEmailAlertsUi();
  const wh = document.getElementById('alert-watches-h');
  if (wh) wh.textContent = has ? `Your watches (${watchlist.length})` : 'Your watches';

  const wlContainer = document.getElementById('alert-watchlist');
  if (!watchlist.length) {
    wlContainer.innerHTML = '<div class="empty-state"><h3>No vehicles on your watchlist</h3><p>Add a make/model above to start tracking.</p></div>';
  } else {
    // Free app installs: which watch is the instant one (-1 on web / Pro).
    const instIdx = instantWatchIndex(watchlist);
    // Free web visitors: which watch the free email alert stands for, if it is on.
    const fa = falertOffered(IS_NATIVE, isPro()) ? falertState() : null;
    const faKey = fa && fa.state === 'on' && fa.key ? fa.key : null;
    // Which forecasts are unfolded, read from the rows about to be replaced
    // (a 'toggle' event is dispatched later, too late when a render follows a tap).
    wlContainer.querySelectorAll('.wf-fold').forEach(d => { if (d.open) _wfOpen.add(d.dataset.wfk); else if (!d.hidden) _wfOpen.delete(d.dataset.wfk); });
    wlContainer.innerHTML = results.map((r, i) => {
      const e = r.entry;
      const label = [e.make, e.model].filter(Boolean).join(' ') || 'Any Vehicle';
      const yrLabel = escapeHtml(yearsLabel(e.yrMin, e.yrMax)) || 'All years';
      // Legacy watches (no radiusMi key) predate radius scoping — say nothing.
      const radLabel = !('radiusMi' in e) ? ''
        : e.radiusMi ? ` &middot; within ${e.radiusMi}\u00a0mi` : ' &middot; anywhere';
      const hitCount = r.hits.length;
      // Near-miss (free only): cars that landed AFTER this watch was set and
      // at least a day ago — Pro would already have pushed them. One line,
      // only when it's true; nothing on watches with no such car.
      let missLine = '';
      if (!isPro() && e.addedAt) {
        const setAt = Date.parse(String(e.addedAt).split('~')[0]);
        const dayAgo = Date.now() - 86400000;
        // The instant watch's own nearby cars are pushed to free users too,
        // and the free email alert's watch has its nearby cars emailed (web):
        // they are no near-miss.
        const faHere = !!faKey && e.addedAt === faKey;
        const center = faHere ? ownCenter() : null;
        const missed = r.hits.filter(v => { const d = parseYardDate(v.dateAdded); return d && d.getTime() >= setAt - 86400000 && d.getTime() <= dayAgo
          && !(i === instIdx && inInstantScope(e, v))
          && !(faHere && falertCovers(e, v, fa, center, d.getTime())); });
        if (missed.length) {
          const first = missed.map(v => parseYardDate(v.dateAdded)).sort((a, b) => a - b)[0];
          const when = first.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
          const lead = missed.length === 1
            ? `One landed on ${escapeHtml(when)}, after you set this watch.`
            : `${missed.length} landed since you set this watch, the first on ${escapeHtml(when)}.`;
          missLine = `<span class="wl-miss">${lead}</span>${proBoxHtml('Would have sent a push within hours', 'watch-near-miss', '', 'wl-pro')}`;
        }
      }
      // Free watches past the limit are ignored by the alert backend; say so.
      if (!isPro() && i >= FREE_WATCH_LIMIT) {
        missLine = `<span class="wl-miss wl-off">Not sending alerts &mdash; free covers ${FREE_WATCH_LIMIT} watches. Remove one above, or go Pro.</span>${proBoxHtml('Watch up to 20 cars', 'watch-limit', '', 'wl-pro')}`;
      }
      const vpicLabel = (e.driveFilter === '4x4' ? ' &middot; 4WD/AWD only' : e.driveFilter === '2wd' ? ' &middot; 2WD only' : '')
        + (e.trimFilter ? ' &middot; trim &ldquo;' + escapeHtml(e.trimFilter) + '&rdquo;' : '');
      // Free instant alert (apps): mark the one, offer the move on the others
      // that alert at all. A very old watch with no addedAt can't be keyed.
      const instLine = instIdx < 0 ? ''
        : i === instIdx ? `<span class="badge badge-new wl-instant">Instant alert, within ${instantRadiusMi(e)} mi</span>`
        : (i < FREE_WATCH_LIMIT && (e.addedAt || i === 0))
          ? `<button type="button" class="linklike wl-instant-move" onclick="setInstantWatch(${i})">Make this my instant alert</button>` : '';
      // Free email alert (web): the one watch it stands for wears the mark;
      // the card under the list changes it.
      const faLine = faKey && e.addedAt === faKey
        ? `<span class="badge badge-new wl-falert">Email alert, within ${escapeHtml(String(fa.r || FREE_EMAIL_ALERT_RADIUS_MI))} mi</span>` : '';
      return `<div class="watchlist-item${i === instIdx ? ' wl-is-instant' : ''}">
        <div class="wl-info">
          <span class="wl-name">${escapeHtml(label)}</span>
          <span class="wl-detail">${yrLabel}${radLabel}${vpicLabel}${e.matchOnly ? ' &middot; Parts only' : ''}</span>
          <span class="wl-count ${hitCount > 0 ? 'has-hits' : 'no-hits'}">${hitCount} in yard now</span>
          ${instLine}${faLine}
          ${missLine}
        </div>
        <div class="wl-actions">
          <button class="wl-remove wl-edit" onclick="editWatchItem(${i})">Edit</button>
          <button class="wl-remove" onclick="removeWatchItem(${i})">Remove</button>
        </div>
        ${watchForecastCtx(e) ? (() => {
          const k = String(e.addedAt || 'i' + i);
          return `<details class="wf-fold" data-wfk="${escapeHtml(k)}" hidden${_wfOpen.has(k) ? ' open' : ''}>`
            + `<summary><span class="wf-k">Forecast</span><span class="wf-h"></span>${WF_CHEV}</summary>`
            + `<div class="watch-forecast" data-wf="${i}"></div></details>`;
        })() : ''}
      </div>`;
    }).join('');
    watchForecastMountAll(results.map(r => r.entry));
  }
  // The free email alert card under the list (web, free; FREE EMAILED ALERT).
  renderFreeAlert();

  // The car(s) an alert was opened for, on top (ALERT ARRIVAL).
  renderAlertArrival();

  const totalHits = results.reduce((s, r) => s + r.hits.length, 0);
  const uniqueHits = new Set();
  results.forEach(r => r.hits.forEach(v => uniqueHits.add(v.id || v.vin || `${v.year}${v.make}${v.model}`)));

  const bar = document.getElementById('alert-matches-bar');
  if (has) {
    // One line where the three tiles were: the cars come first now.
    const n = uniqueHits.size;
    bar.className = 'am-summary';
    bar.innerHTML = n ? `${n} car${n === 1 ? '' : 's'} in yards now, newest first` : '';
  } else {
    bar.className = 'stats-bar';
    bar.innerHTML = `
    <div class="stat-card"><div class="label">Watchlist items</div><div class="value">${watchlist.length}</div></div>
    <div class="stat-card"><div class="label">Vehicles found</div><div class="value accent">${uniqueHits.size}</div></div>
    <div class="stat-card"><div class="label">Total hits</div><div class="value">${totalHits}</div></div>
  `;
  }

  const allHitVehicles = [];
  const seenIds = new Set();
  results.forEach(r => r.hits.forEach(v => {
    const vid = v.id || v.vin || `${v.year}${v.make}${v.model}`;
    if (!seenIds.has(vid)) {
      seenIds.add(vid);
      allHitVehicles.push(v);
    }
  }));
  allHitVehicles.sort((a, b) => yardDateMs(b.dateAdded) - yardDateMs(a.dateAdded));

  const grid = document.getElementById('alert-matches-grid');
  const more = document.getElementById('alert-matches-more');
  // An alert's cars already lead in the block above the grid: not twice.
  const onTop = new Set(alertArrival ? alertArrival.ids : []);
  const listed = allHitVehicles.filter(v => !onTop.has(String(v.id))).slice(0, 100);
  if (!listed.length) {
    grid.innerHTML = allHitVehicles.length ? '' : '<div class="empty-state" style="grid-column:1/-1;"><h3>No matches yet</h3><p>None of your watchlist vehicles are in the yard right now. Every yard is re-scanned about every 4 hours &mdash; matches show up here.</p></div>';
    if (more) more.hidden = true;
    return;
  }

  // Same pull-sheet row as the Cars list (alertMatchCardHtml). With
  // watches, the first ALERT_MATCHES_FIRST show and "Show all" opens the
  // rest, so the watches stay a short scroll away.
  const fold = has && !_alertMatchesAll && listed.length > ALERT_MATCHES_FIRST;
  grid.innerHTML = listed.map((v, i) => {
    const html = alertMatchCardHtml(v, watchlist, false);
    return fold && i >= ALERT_MATCHES_FIRST ? html.replace('<article ', '<article hidden ') : html;
  }).join('');
  if (more) {
    more.hidden = !fold;
    more.textContent = fold ? `Show all ${listed.length} cars` : '';
  }
}

/* True when an existing watch already covers this make+model (an "any model"
 * watch on the make counts). Drives the bell state on car cards. Given
 * years, the watch must cover those too. */
function hasWatchFor(make, model, yrMin, yrMax) {
  if (!make) return false;
  // canonicalMake on both sides: a pre-merge watch saved as "MINI Cooper"
  // still lights the bell on a (now-canonical) MINI card.
  // canonicalModel on both sides: a pre-merge watch saved as 'Mazda 3' or
  // 'F250Sd Pickup' still lights the bell on the renamed card.
  return loadWatchlist().some(e =>
    canonicalMake(e.make).toLowerCase() === canonicalMake(make).toLowerCase() &&
    (!e.model || String(canonicalModel(e.make, e.model) || '').toLowerCase()
      === String(canonicalModel(make, model) || '').toLowerCase()) &&
    (!(yrMin || yrMax) || ((!e.yrMin || (yrMin && e.yrMin <= yrMin)) && (!e.yrMax || (yrMax && e.yrMax >= yrMax)))));
}

/* ===== QUICK WATCHES (2026-10-29): watch straight from a search =====
 * Usage data, Oct 15-28: ~390 zip entries but only 19 watches — and a
 * watch is what brings someone back ("your 4Runner just landed") and what
 * Pro sells (free: weekly recap; Pro: a push within hours). So watching is
 * one tap wherever someone is already looking: the bell on any car card
 * (free too, up to the free limit — it used to open the paywall) and a
 * strip above the grid whenever a make is filtered. Quick watches follow
 * the current search: make + model(s) + year range, centred on the zip at
 * the Cars-tab radius (null = Pro's "Any distance" = nationwide). */
const FREE_WATCH_LIMIT = 5;              // mirrors MAX_WATCHES_FREE in backend/src/devices.js
const APP_STORE_URL = 'https://apps.apple.com/app/yardscout-junkyard-parts/id6817126581';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=io.yardscout.app';
/* Which store a web visitor's phone uses, decided in ONE place (2026-11-12:
 * the Pro sheet's link was static HTML and sent Android visitors to the App
 * Store). null = not a phone or tablet we recognise: both stores are offered. */
function webStorePlatform(ua, platform, touchPoints) {
  ua = String(ua || '');
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipod|ipad/i.test(ua) || (platform === 'MacIntel' && touchPoints > 1)) return 'ios';   // iPadOS reports as a Mac
  return null;
}
function storeLink(platform) {
  return platform === 'android'
    ? { store: 'play', url: PLAY_URL, name: 'Google Play', device: 'Android' }
    : { store: 'appstore', url: APP_STORE_URL, name: 'the App Store', device: 'iPhone' };
}
const WEB_STORE = IS_NATIVE ? null : webStorePlatform(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
/* The Pro sheet's store links for a web visitor. A phone sees its own store
 * only; anything else sees both. With web billing not live, the phone's
 * store button is the sheet's pinned primary button (#store-buy) and the
 * same link is not repeated in the body. */
function applyStoreLinks(platform, billing) {
  const $ = (id) => document.getElementById(id);
  const st = platform ? storeLink(platform) : null;
  const show = (el, on) => { if (el) el.style.display = on ? '' : 'none'; };
  show($('ent-appstore-link'), platform !== 'android');
  show($('ent-play-link'), platform !== 'ios');
  const acct = $('ent-store-acct'), cancel = $('ent-store-cancel');
  if (acct) acct.textContent = platform === 'android' ? 'your Google Play account' : platform === 'ios' ? 'your App Store account' : 'your App Store or Google Play account';
  if (cancel) cancel.textContent = platform === 'android' ? 'Play Store subscriptions' : platform === 'ios' ? 'iOS Settings' : 'iOS Settings or Play Store subscriptions';
  const primary = $('ent-store-primary'), pAcct = $('ent-store-primary-acct');
  if (primary && st) { primary.href = st.url; primary.textContent = 'Get YardScout on ' + st.name; }
  if (pAcct && st) pAcct.textContent = platform === 'android' ? 'your Google Play account' : 'your App Store account';
  show($('store-buy'), !!st && !billing);
  show($('ent-store-row'), billing || !st);
  // With web checkout live the store is the second choice: a text link, and
  // the store's own renewal terms say they are the app's, not this checkout's.
  if ($('ent-store-row')) $('ent-store-row').classList.toggle('compact', !!billing);
  if ($('ent-store-lead')) $('ent-store-lead').textContent = billing ? 'Bought in the app: ' : '';
  const head = $('ent-appstore-head');
  if (head) head.textContent = billing ? 'Prefer the app?' : 'Pro is also in the iPhone and Android apps';
}
/* Store-link taps are a funnel step (2026-11-12): "Get the app" is the next
 * step a web watcher is offered, and nothing counted it. One listener covers
 * every store link on the page: store-click/<store>-<place>. Web only (the
 * apps' own store links are update prompts, not installs).
 * yardscout.io/app (2026-11-30, the Cars app card) is a store link too: the
 * site proxy sends an iPhone to the App Store and Android to Google Play, so
 * the store is the visitor's platform (WEB_STORE); with none, not counted. */
function storeClickEvent(href, place, platform) {
  const h = String(href || '');
  const viaApp = /^https:\/\/yardscout\.io\/app\/?(\?|#|$)/.test(h);
  const store = /^https:\/\/apps\.apple\.com\//.test(h) ? 'appstore' : /^https:\/\/play\.google\.com\//.test(h) ? 'play'
    : viaApp && platform === 'ios' ? 'appstore' : viaApp && platform === 'android' ? 'play' : null;
  return store ? 'store-click/' + store + '-' + place : null;
}
function storeClickPlace(a) {
  for (const [sel, place] of [['#upgrade-sheet', 'sheet'], ['#watch-toast', 'toast'], ['#app-promo', 'banner'],
    ['#header-badges', 'header'], ['#footer-get-app', 'footer'], ['#tab-alerts', 'alerts'], ['#app-card', 'cars']]) {
    if (a.closest(sel)) return place;
  }
  return 'other';
}
if (!IS_NATIVE) document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest && e.target.closest('a[href]');
  const ev = a && storeClickEvent(a.href, storeClickPlace(a), WEB_STORE);
  if (ev) track(ev);
}, true);

/** Adds one make/model watch scoped to the current search. Returns
 * 'added' | 'exists' | 'limit' | 'no-zip'. */
function addQuickWatch(make, model, yrMin, yrMax, source) {
  if (!make) return 'exists';
  model = model || '';
  const watchlist = loadWatchlist();
  const same = (e) => canonicalMake(e.make).toLowerCase() === canonicalMake(make).toLowerCase()
    && String(e.model || '').toLowerCase() === model.toLowerCase()
    && (e.yrMin || null) === (yrMin || null) && (e.yrMax || null) === (yrMax || null);
  if (watchlist.some(same) || (!yrMin && !yrMax && hasWatchFor(make, model))) return 'exists';
  if (!isPro() && watchlist.length >= FREE_WATCH_LIMIT) return 'limit';
  // Free watches need a centre: the backend requires a radius for free tiers.
  // A guess or a link's place is never one (A PLACE FOR THIS VISIT): ask for
  // the zip, Pro included.
  if (needOwnZip()) return 'no-zip';
  const c = ownCenter();
  const radiusMi = c ? (effectiveRadiusMi() || null) : null;
  const entry = { make, model, yrMin: yrMin || null, yrMax: yrMax || null, matchOnly: false, radiusMi,
    addedAt: new Date().toISOString() + '~' + Math.random().toString(36).slice(2, 8) };
  if (radiusMi) { entry.lat = c.lat; entry.lng = c.lng; }
  watchlist.push(entry);
  saveWatchlist(watchlist);
  // The cars already on the lots are known to you — alert only on arrivals
  // from here on.
  seedAlertedForEntry(entry);
  syncWatchToServer(entry);
  track('watch-created/' + source);
  recapNoteNewWatch(entry);
  buzz('win');
  return 'added';
}

/* Bell on a Live card: make+model, all years. Tapping an already-watched
 * card just confirms. */
/* A "quick" watch is exactly what a bell tap creates: make+model, all
 * years, no trim/drivetrain. Only those come off again with a bell tap —
 * a watch someone configured in Alerts is never deleted from a card. */
function quickWatchEntries(make, model) {
  return loadWatchlist().filter(e =>
    canonicalMake(e.make).toLowerCase() === canonicalMake(make).toLowerCase()
    && String(e.model || '').toLowerCase() === String(model || '').toLowerCase()
    && !e.yrMin && !e.yrMax && !e.driveFilter && !e.trimFilter);
}
function setCardBells(make, model, on) {
  document.querySelectorAll('.watch-btn').forEach(b => {
    if (b.dataset.make === make && b.dataset.model === model) {
      b.classList.toggle('watching', on);
      b.title = on ? 'Watching — tap to stop' : 'Watch this model — get alerted when another shows up';
    }
  });
}
function watchFromCard(btn) {
  const make = btn.dataset.make, model = btn.dataset.model;
  if (!make) return;
  const label = `${make} ${model}`.trim();
  if (hasWatchFor(make, model)) {
    const quick = quickWatchEntries(make, model);
    if (!quick.length) {
      // Configured in Alerts (years, trim, or an any-model watch on the make).
      showWatchToast(label, { manage: true });
      return;
    }
    const keep = loadWatchlist().filter(e => !quick.includes(e) && !quick.some(q => q.addedAt === e.addedAt));
    saveWatchlist(keep);
    for (const q of quick) if (q.serverId && window.YSApi && YSApi.enabled()) YSApi.deleteWatch(q.serverId).catch(() => {});
    if (quick.some(q => q.addedAt === editingWatchAddedAt)) cancelWatchEdit();
    renderAlerts();
    setCardBells(make, model, false);
    buzz('off');
    track('watch-removed/card');
    showWatchToast(label, { undo: () => {
      const list = loadWatchlist();
      for (const q of quick) { delete q.serverId; list.push(q); syncWatchToServer(q); }
      saveWatchlist(list);
      renderAlerts();
      setCardBells(make, model, true);
      buzz('add');
    } });
    return;
  }
  const r = addQuickWatch(make, model, null, null, 'card');
  if (r === 'limit') { openUpgradeSheet('watch-limit'); return; }
  if (r === 'no-zip') { askZipForWatch(label, () => watchFromCard(btn)); return; }
  if (r === 'added') {
    renderAlerts();
    checkAndNotify();
    showWatchToast(label);
  }
  setCardBells(make, model, true);
  const orig = btn.innerHTML;
  btn.innerHTML = ICON.check;
  setTimeout(() => { btn.innerHTML = orig; }, 1200);
}

/** What the Live filters are looking for, as watch terms (null = no make). */
function liveWatchScope() {
  const make = document.getElementById('live-filter-make').value;
  if (!make) return null;
  const models = [...selectedModels];
  const yrMin = parseInt(document.getElementById('live-filter-year-min').value, 10) || null;
  const yrMax = parseInt(document.getElementById('live-filter-year-max').value, 10) || null;
  const label = (models.length === 1 ? `${make} ${models[0]}` : models.length ? `${make} (${models.length} models)` : make)
    + (yrMin || yrMax ? ` ${yearsLabel(yrMin, yrMax)}` : '');
  const watched = (models.length ? models : ['']).every(m => loadWatchlist().some(e =>
    canonicalMake(e.make).toLowerCase() === canonicalMake(make).toLowerCase()
    && (!e.model || String(e.model).toLowerCase() === m.toLowerCase())
    && (!e.yrMin || (yrMin && yrMin >= e.yrMin)) && (!e.yrMax || (yrMax && yrMax <= e.yrMax))));
  return { make, models, yrMin, yrMax, label, watched };
}

/** Strip above the Live grid while a make is filtered: one tap watches it.
 * Narrowed to exactly one model, it carries the forecast's mount point
 * (.strip-forecast, filled by stripForecastMount when docs/forecast.js has
 * defined window.YSForecast; empty and hidden otherwise). */
function watchStripHtml(nCars) {
  const html = watchStripBodyHtml(nCars);
  const sc = html ? liveWatchScope() : null;
  if (!sc || sc.models.length !== 1) return html;
  return html.replace(/<\/div>\s*$/, '<div class="strip-forecast"></div></div>');
}
/** The forecast for the Cars tab's one-model scope (where: 'cars'). */
function stripForecastMount() {
  const el = document.querySelector('#live-grid .strip-forecast');
  if (!el) return;
  const sc = liveWatchScope();
  if (!sc || sc.models.length !== 1) return;
  const r = activeZipCoords ? effectiveRadiusMi() : null;
  ysForecastMount(el, { make: sc.make, model: sc.models[0], year: null, yrMin: sc.yrMin || null, yrMax: sc.yrMax || null,
    lat: activeZipCoords ? activeZipCoords.lat : null, lng: activeZipCoords ? activeZipCoords.lng : null,
    radiusMi: r || null, where: 'cars' });
}
function watchStripBodyHtml(nCars) {
  if (focusedCarKey) return '';
  const sc = liveWatchScope();
  if (!sc) return '';
  if (sc.watched) {
    // The strip's (or the card's, or the toast's) free email alert for this
    // very car: a later render (a scan coming in) must not lose "check your
    // inbox", so the watched strip says where the alert stands.
    const fa = !IS_NATIVE && !isPro() && sc.models.length === 1 ? falertState() : null;
    const faNote = fa && fa.label === falertLabel({ make: sc.make, model: sc.models[0], yrMin: sc.yrMin, yrMax: sc.yrMax })
      ? (fa.state === 'on' ? ' Its free email alert is on.' : ' Check your inbox to turn on its email alert.') : '';
    return `<div class="watch-strip watching" style="grid-column:1/-1;">${ICON.check}
      <span>Watching <strong>${escapeHtml(sc.label)}</strong> &mdash; ${IS_NATIVE ? 'we&rsquo;ll tell you when another lands' : 'new ones light up in Alerts'}.${faNote}</span>
      <button type="button" class="linklike" onclick="jhOpenAlertsTab()">Manage</button></div>`;
  }
  const r = activeZipCoords ? effectiveRadiusMi() : null;
  const mail = stripMailHtml(sc, nCars, r);
  if (mail) return mail;
  const where = r ? ` within ${r}\u00a0mi` : (isPro() ? ' anywhere' : ' near you');
  return `<div class="watch-strip" style="grid-column:1/-1;">${ICON.bell}
    <span>${nCars ? 'Want the next one?' : 'None here right now.'} Get pinged when ${nCars ? 'another' : 'one'} <strong>${escapeHtml(sc.label)}</strong> lands${where}.${isPro() ? '' : ` <span class="watch-strip-note">${freeDeliveryNote()}</span>`}</span>
    <button type="button" class="btn btn-primary btn-sm" onclick="jhWatchSearch()">Watch</button>${proBoxHtml(PRO_PUSH_LINE, 'watch-toast', '', 'strip-pro')}</div>`;
}

function jhWatchSearch() {
  const sc = liveWatchScope();
  if (!sc) return;
  let added = 0, blocked = null;
  for (const m of (sc.models.length ? sc.models : [''])) {
    const r = addQuickWatch(sc.make, m, sc.yrMin, sc.yrMax, 'search');
    if (r === 'added') added++;
    else if (r === 'limit' || r === 'no-zip') { blocked = r; break; }
  }
  if (added) { renderAlerts(); checkAndNotify(); showWatchToast(sc.label); }
  if (blocked === 'limit') openUpgradeSheet('watch-limit');
  else if (blocked === 'no-zip') askZipForWatch(sc.label, () => jhWatchSearch());
  renderLive();
}

function jhOpenAlertsTab() {
  try { document.querySelector('.tab[data-tab="alerts"]').click(); } catch (e) { /* boot race */ }
}

/* ===== ONE-STEP MONDAY EMAIL IN THE WATCH STRIP (Cars feed item 11, 2026-11-16) =====
 * On the web, for someone who is not Pro and has a location, i.e. exactly
 * when the watch the strip would create gets the Monday-email offer
 * (recapEligible), the strip asks for the email itself: "Want the next one?
 * Get a free Monday email with every <X> set out within 100 mi." [email]
 * [Email me], and "or just watch it here" (today's Watch button). Submitting
 * creates the watch(es) exactly as jhWatchSearch does (addQuickWatch; the
 * free limit opens the upgrade sheet and nothing is sent), then the one
 * sign-up path the toast uses (recapSubmit: /v1/recap/signup, attribution
 * fields included). A confirmed subscriber gets "Add <X> to your free Monday
 * email?" (recapAddAll: /v1/recap/add). More than RECAP_MAX models, Pro, the
 * apps, or the offer dismissed this visit: today's strip. The toast never
 * asks again for a watch the strip handled. 'email-asked' counts the strip's
 * field once per visit (counting rules v5). Stored watches are never
 * changed (rule 6): new ones only, through addQuickWatch.
 *
 * ----- the free email alert comes first (2026-11-18, growth/strip-falert-1118) -----
 * In the 7 days to 2026-11-18 the Monday-email ask (this strip and the
 * toast, 'email-asked') was shown 17 times and no one gave an address. The
 * free emailed alert (FREE EMAILED ALERT ON THE
 * WEB, below) is the stronger free promise: "email me when this car shows
 * up", usually the same day, rather than a weekly list. So where it applies
 * the strip asks for THAT, in the Monday email's place (one ask, one field):
 *   "Want the next one? Free email alert for <car>: we email you when another
 *   is set out within 50 mi, usually the same day. One car, one address, no
 *   account." [email] [Email me]  "or just watch it here"
 * It applies (stripAskKind) exactly when the toast would offer it for the
 * same new watch (falertToastPick; both ask falertAskOpen, and the request
 * and reply are the toast's own, falertToastSubmit): the website, not Pro, a
 * location, and
 *   - the scope is ONE model (make + model, the filter's years if any). The
 *     alert covers one car per address; a whole make, or several models,
 *     is not "this car", and spending the one alert on it would make a
 *     noisy email, so those keep the Monday email (up to RECAP_MAX models);
 *   - no alert on or waiting for its click in this browser (ys_falert). Then
 *     the Monday email is offered as before ("Add <car> to your free Monday
 *     email?" for a confirmed subscriber). "Change your alert to this car"
 *     is NOT offered here: it would silently replace the car the visitor
 *     chose for their one alert; the Alerts card keeps "Change car" for that;
 *   - the alert's offer not declined this visit (the toast's x or 30 s, or
 *     this strip's "or just watch it here": ys_falert_no, sessionStorage).
 *     Declined, the strip and the toast fall back to the Monday email;
 *   - a free watchlist with room (fewer than FREE_WATCH_LIMIT): the alert is
 *     for the watch the strip makes, and a full list cannot make one (the
 *     Monday strip then hits the limit as before: the upgrade sheet).
 * The distance said is the alert's own (falertRadiusMi: the list's radius,
 * at most FREE_EMAIL_ALERT_RADIUS_MI); the watch itself keeps the list's
 * radius, as today. Submitting validates the address, asks for the zip
 * first under a guess or a link's place (stripZipFirst: a guessed place is
 * never a watch centre), makes the watch through addQuickWatch exactly as
 * before (stripMakeWatches), then sends the one request the card and the
 * toast send (falertSignup: /v1/free-alert/signup, a copy of the new watch's
 * free criteria). The reply is the toast's ("Check your inbox ..." or, when
 * this browser holds a token for the address, "on"). No Pro prompt inside
 * the ask; the strip's Pro box under it is unchanged. The free alert keeps
 * its own key ys_falert; stored watches are never edited (rule 6).
 * Counting (the daily email's "Free alert offered / asked"): the strip's
 * alert ask counts 'free-alert-shown' when at least half of it is on screen,
 * once a visit, under the key the card and the toast use (ys_falert_seen),
 * so a visit that sees the ask in two places counts once; an address given
 * counts 'free-alert-asked' (in falertSignup). 'email-asked' keeps meaning
 * the Monday-email field only and is NOT counted for the alert's ask, so
 * from the day this is deployed "Monday email asked" falls and "Free alert
 * offered" rises by the visits whose strip covered one model; the weeks
 * before and after it are not like for like on those two rows. */
let _stripAskCounted = false, _stripFalertIO = null;
/** Which ask the watch strip makes. Pure (unit-tested). o = {native, pro,
 * located, models (how many the scope names; 0 = the whole make), full (a
 * free watchlist at FREE_WATCH_LIMIT), falertOpen (the toast's own rule,
 * falertAskOpen: no alert on or pending here, not declined this visit),
 * recapNo (the Monday offer dismissed this visit), recapOn (a confirmed
 * Monday subscriber here)} -> 'falert' | 'recap' | 'recap-add' | '' (the
 * plain strip with its Watch button). The toast asks the same of its one
 * new watch (falertToastPick: one entry, falertAskOpen, among the first
 * FREE_WATCH_LIMIT); here the watch does not exist yet, so "one entry" is
 * one model and "among the first" is a list with room. */
function stripAskKind(o) {
  if (o.native || o.pro || !o.located) return '';
  if (o.models === 1 && !o.full && o.falertOpen) return 'falert';
  if (Math.max(o.models, 1) > RECAP_MAX || o.recapNo) return '';
  return o.recapOn ? 'recap-add' : 'recap';
}
function stripMailHtml(sc, nCars, r) {
  if (IS_NATIVE || isPro() || !activeZipCoords || !r) return '';
  const st = recapState();
  const kind = stripAskKind({ native: IS_NATIVE, pro: isPro(), located: true, models: sc.models.length,
    full: loadWatchlist().length >= FREE_WATCH_LIMIT, falertOpen: falertAskOpen(),
    recapNo: recapDismissed(), recapOn: !!(st && st.state === 'confirmed' && st.sub) });
  if (!kind) return '';
  const what = `<strong>${escapeHtml(sc.label)}</strong>`;
  // While the list is centred on a guess or a link's place (A PLACE FOR THIS
  // VISIT), the watch and the email need the visitor's own zip, so the strip
  // asks for it in the same step: a guessed place is never a watch centre.
  const askZip = needOwnZip();
  // A link's place on screen for someone with a saved zip: the watch is
  // centred on their own place, so the sentence says which.
  const ofWhere = askZip ? ' of your zip' : (_tempPlace ? ' of your own location' : '');
  const zipField = askZip ? watchZipInputHtml('strip-zip') : '';
  if (kind === 'falert') {
    // The car as the watch will store it, so the name and the distance are
    // the ones the alert's copy will carry (falertLabel, falertRadiusMi).
    const car = { make: sc.make, model: sc.models[0], yrMin: sc.yrMin, yrMax: sc.yrMax, radiusMi: r };
    // "or just watch it here" is a "no" to the alert for this visit: the
    // toast that follows offers the Monday email, not the same ask again.
    const justFa = '<button type="button" class="linklike strip-just-watch" onclick="falertToastDismiss(); jhWatchSearch()">or just watch it here</button>';
    return `<div class="watch-strip strip-mail strip-falert" style="grid-column:1/-1;">${ICON.bell}
    <div class="mail-ask strip-ask">
      <span class="mail-line">${nCars ? 'Want the next one?' : 'None here right now.'} Free email alert for <strong>${escapeHtml(falertLabel(car))}</strong>: we email you when ${nCars ? 'another' : 'one'} is set out within ${falertRadiusMi(car)}&nbsp;mi${ofWhere}, usually the same day. One car, one address, no account.</span>
      ${falertForecastSlotHtml(askZip ? null : falertForecastCtx(car, ownCenter()))}
      <form class="watch-zip-row mail-form strip-form" novalidate>
        ${zipField}<input type="email" class="watch-zip-input mail-email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"
          placeholder="Email" aria-label="Email address for the free email alert" maxlength="254" value="${escapeHtml(st ? st.email : '')}">
        <button type="submit" class="btn btn-primary btn-sm">Email me</button>
      </form>
      <span class="watch-zip-msg mail-msg" role="status"></span>
      ${justFa}
    </div>${proBoxHtml(PRO_PUSH_LINE, 'watch-toast', '', 'strip-pro')}</div>`;
  }
  const just = '<button type="button" class="linklike strip-just-watch" onclick="jhWatchSearch()">or just watch it here</button>';
  if (kind === 'recap-add') {
    return `<div class="watch-strip strip-mail" style="grid-column:1/-1;">${ICON.bell}
      <div class="mail-ask strip-ask">
        <span class="mail-line">Add ${what} to your free Monday email?</span>
        <div class="strip-row">${zipField}<button type="button" class="btn btn-primary btn-sm" data-act="recap-add">Add</button>${just}</div>
        <span class="watch-zip-msg mail-msg" role="status"></span>
      </div>${proBoxHtml(PRO_PUSH_LINE, 'watch-toast', '', 'strip-pro')}</div>`;
  }
  return `<div class="watch-strip strip-mail" style="grid-column:1/-1;">${ICON.bell}
    <div class="mail-ask strip-ask">
      <span class="mail-line">${nCars ? 'Want the next one?' : 'None here right now.'} Get a free Monday email with every ${what} set out within ${escapeHtml(String(r))}&nbsp;mi${ofWhere}.</span>
      <form class="watch-zip-row mail-form strip-form" novalidate>
        ${zipField}<input type="email" class="watch-zip-input mail-email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"
          placeholder="Email" aria-label="Email address for the Monday email" maxlength="254" value="${escapeHtml(st ? st.email : '')}">
        <button type="submit" class="btn btn-primary btn-sm">Email me</button>
      </form>
      <span class="watch-zip-msg mail-msg" role="status"></span>
      ${just}
    </div>${proBoxHtml(PRO_PUSH_LINE, 'watch-toast', '', 'strip-pro')}</div>`;
}
/* After a render: the strip's Monday-email field shown counts 'email-asked',
 * once a visit; the strip's free email alert ask counts 'free-alert-shown'
 * instead, once a visit, when at least half of it is on screen (as the
 * Alerts card is counted; the key is shared with the card and the toast). */
function stripAskCount() {
  if (_stripFalertIO) { _stripFalertIO.disconnect(); _stripFalertIO = null; }
  const fa = document.querySelector('#live-grid .strip-falert');
  if (fa) falertForecastFill(fa);
  if (fa && fa.querySelector('.mail-email') && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (!entries.some(x => x.isIntersecting)) return;
      io.disconnect();
      if (_stripFalertIO === io) _stripFalertIO = null;
      if (onceThisVisit('ys_falert_seen')) track('free-alert-shown');
    }, { threshold: 0.5 });
    _stripFalertIO = io;
    io.observe(fa);
  }
  if (_stripAskCounted || !document.querySelector('#live-grid .strip-mail:not(.strip-falert) .mail-email')) return;
  _stripAskCounted = true;
  track('email-asked');
}
/* The watches the strip stands for, made the way jhWatchSearch makes them.
 * Returns the new entries for the sign-up, or null when nothing may be sent:
 * for the Monday email the ones it can carry (as the toast would have
 * offered them), for the free email alert ('falert') every watch made here
 * (one: its scope is one model), whether or not the Monday offer was
 * dismissed this visit. */
function stripMakeWatches(el, kind) {
  if (el._stripEntries) return kind === 'falert' ? el._stripMade : el._stripEntries;   // a retry after a failed send
  const sc = liveWatchScope();
  if (!sc) return null;
  const from = _recapNew.length;
  const before = new Set(loadWatchlist().map(e => e.addedAt));
  let added = 0, blocked = null;
  for (const m of (sc.models.length ? sc.models : [''])) {
    const r = addQuickWatch(sc.make, m, sc.yrMin, sc.yrMax, 'strip');
    if (r === 'added') added++;
    else if (r === 'limit' || r === 'no-zip') { blocked = r; break; }
  }
  // These watches are handled here: the toast must not offer them again.
  const mine = _recapNew.slice(from);
  _recapNew = _recapNew.slice(0, from);
  const made = loadWatchlist().filter(e => e.addedAt && !before.has(e.addedAt));
  if (added) { renderAlerts(); checkAndNotify(); }
  if (blocked === 'limit') { openUpgradeSheet('watch-limit'); renderLive(); return null; }
  if (blocked === 'no-zip') { askZipForWatch(sc.label, () => jhWatchSearch()); return null; }
  el._stripEntries = mine;
  el._stripMade = made;
  el._stripLabel = sc.label;
  return kind === 'falert' ? made : mine;
}
function stripDone(el) {
  const ask = el.querySelector('.mail-ask');
  if (ask && el._stripLabel) ask.insertAdjacentHTML('afterbegin', `<span class="mail-line strip-watching">${ICON.check} Watching <strong>${escapeHtml(el._stripLabel)}</strong>; new ones light up in Alerts.</span>`);
}
/* Under a guess or a link's place the strip carries a zip field: the
 * visitor's own place is set first (never the guessed one). The list then
 * re-renders around it, so the strip is a new element: returns that element
 * with the typed email carried over, the same element when no zip was asked,
 * or null when the zip could not be used. */
async function stripZipFirst(el) {
  const zipIn = el.querySelector('#strip-zip');
  if (!zipIn) return el;
  const msg = el.querySelector('.mail-msg');
  const emailIn = el.querySelector('.mail-email');
  const email = emailIn ? emailIn.value : '';
  const pc = normalizePostal(zipIn.value);
  if (!pc) { if (msg) msg.textContent = POSTAL_CA ? 'Enter your postal code.' : 'Enter a 5-digit zip code.'; zipIn.focus(); return null; }
  if (msg) msg.textContent = '';
  document.getElementById('live-zip').value = pc.code;
  await setZipCenter(pc.code);
  if (!ownCenter()) {
    // The lookup failed. The list may have re-rendered meanwhile, so say so
    // on the strip that is on screen now, with what was typed put back.
    const cur = document.querySelector('#live-grid .strip-mail') || el;
    const m = cur.querySelector('.mail-msg');
    if (m) m.textContent = 'We could not find that one. Check it and try again.';
    const em = cur.querySelector('.mail-email');
    if (em && email) em.value = email;
    const z = cur.querySelector('#strip-zip');
    if (z) { z.value = pc.code; z.focus(); }
    return null;
  }
  afterPlaceChange();
  const now = document.querySelector('#live-grid .strip-mail');
  if (!now) return null;   // nothing left to ask (already watching it from this place)
  const again = now.querySelector('.mail-email');
  if (again && email) again.value = email;
  return now;
}
document.getElementById('live-grid').addEventListener('submit', async (e) => {
  const form = e.target.closest('.strip-form');
  if (!form) return;
  e.preventDefault();
  let el = form.closest('.watch-strip');
  const input = el.querySelector('.mail-email'), msg = el.querySelector('.mail-msg');
  const email = String((input && input.value) || '').trim().toLowerCase();
  // Checked before any watch is made: a typo makes nothing.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Enter your email address.'; input.focus(); return; }
  el = await stripZipFirst(el);
  if (!el) return;
  // Which ask this is, read off the strip on screen now (a zip just set
  // re-renders it).
  const fa = el.classList.contains('strip-falert');
  const entries = stripMakeWatches(el, fa ? 'falert' : '');
  if (!entries) return;
  if (!entries.length) { const m2 = el.querySelector('.mail-msg'); if (m2) m2.textContent = 'You already watch this.'; return; }
  // The free email alert: the same request and reply as the toast's offer.
  if (fa) falertToastSubmit(el, entries[0], () => stripDone(el));
  else recapSubmit(el, entries, () => stripDone(el));
});
document.getElementById('live-grid').addEventListener('click', async (e) => {
  const add = e.target.closest('.strip-mail [data-act="recap-add"]');
  if (!add) return;
  e.preventDefault();
  const el = await stripZipFirst(add.closest('.watch-strip'));
  if (!el) return;
  const entries = stripMakeWatches(el);
  if (!entries || !entries.length) return;
  recapAddAll(el, entries, () => stripDone(el));
});

/* ===== FREE MONDAY EMAIL ON THE WEB (2026-11-12, owner approved) =====
 * A web watch lives only in this browser. Right after one is created, the
 * watch toast offers one line: a free Monday email listing cars that match
 * it and were set out near the visitor, with an email field and one button.
 * No account, no password. The API (backend/src/recap_signup.js) keeps a
 * COPY of the watch's criteria and sends a confirmation email first; nothing
 * else is sent until the visitor clicks it. The watch saved here is never
 * changed, and it is saved before the offer appears, so the email can never
 * block or delay it.
 *   - web only: the app shells have push and never see this
 *   - not for Pro (same-day alerts) and not for a watch with no zip centre
 *   - dismissed (x, or ignored for 30 s) = not asked again during this visit
 *   - once confirmed (the email's button lands here with #recap=confirmed&sub=),
 *     later watches join the same Monday email with one tap
 * localStorage ys_recap = {email, state: 'pending'|'confirmed', sub?}. */
const RECAP_API = (!IS_NATIVE && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.__YS_RECAP_API)
  || 'https://yardscout-api.yardscout.workers.dev';
const RECAP_MAX = 5;   // mirrors RECAP_MAX_WATCHES in backend/src/recap_signup.js
let _recapNew = [];    // watches created since the last toast
function recapState() {
  try { const v = JSON.parse(localStorage.getItem('ys_recap') || 'null'); return v && v.email ? v : null; } catch (e) { return null; }
}
function recapSave(v) {
  try { if (v) localStorage.setItem('ys_recap', JSON.stringify(v)); else localStorage.removeItem('ys_recap'); } catch (e) { /* private mode */ }
}
function recapDismissed() {
  try { return sessionStorage.getItem('ys_recap_no') === '1'; } catch (e) { return false; }
}
function recapDismiss() {
  try { sessionStorage.setItem('ys_recap_no', '1'); } catch (e) { /* private mode */ }
}
function recapMask(email) {
  const s = String(email || ''), at = s.lastIndexOf('@');
  return at < 1 ? s : `${s[0]}•••${s.slice(at)}`;
}
/** Whether a toast for this new watch offers the Monday email. Pure (unit-tested). */
function recapEligible(entry, native, pro, dismissed) {
  return !native && !pro && !dismissed && !!entry && !!entry.make && entry.lat != null && entry.lng != null && !!entry.radiusMi;
}
function recapNoteNewWatch(entry) {
  if (locationIsGuess()) return;   // never a guessed or linked centre (watches cannot carry one anyway)
  if (recapEligible(entry, IS_NATIVE, isPro(), recapDismissed())) _recapNew.push(entry);
}
function recapAskEntries() { return _recapNew.slice(0, RECAP_MAX); }
function recapTakeEntries() {
  const e = recapDismissed() || IS_NATIVE || isPro() ? [] : recapAskEntries();
  _recapNew = [];
  return e;
}
/** The criteria the API copies (free fields only; the centre rounded to ~1 km). */
function recapWatchBody(e) {
  return { make: e.make, model: e.model || '', yearMin: e.yrMin || null, yearMax: e.yrMax || null,
    lat: Math.round(e.lat * 100) / 100, lng: Math.round(e.lng * 100) / 100, radiusMi: e.radiusMi };
}
function recapAskHtml(label, entries) {
  const st = recapState();
  const r = entries[0].radiusMi;
  const what = entries.length > 1 ? `these ${entries.length} watches` : `<strong>${escapeHtml(label)}</strong>`;
  if (st && st.state === 'confirmed' && st.sub) {
    return `<span class="mail-line">Add ${what} to your free Monday email?</span>
      <div class="watch-zip-row"><button type="button" class="btn btn-primary btn-sm" data-act="recap-add">Add</button></div>
      <span class="watch-zip-msg mail-msg" role="status"></span>`;
  }
  return `<span class="mail-line">Get a free Monday email listing every ${what} set out within ${escapeHtml(String(r))}&nbsp;mi.</span>
    <form class="watch-zip-row mail-form" novalidate>
      <input type="email" class="watch-zip-input mail-email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"
        placeholder="Email" aria-label="Email address" maxlength="254" value="${escapeHtml(st ? st.email : '')}">
      <button type="submit" class="btn btn-primary btn-sm">Email me</button>
    </form>
    <span class="watch-zip-msg mail-msg" role="status"></span>`;
}
async function recapPost(path, body) {
  const r = await fetch(RECAP_API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let data = {};
  try { data = await r.json(); } catch (e) { data = {}; }
  return { status: r.status, data };
}
function recapFail(res) {
  if (res && res.data && res.data.message && res.status !== 500) return res.data.message;
  return 'We could not reach our server. Your watch is saved here; try again in a minute.';
}
async function recapSubmit(el, entries, done) {
  const input = el.querySelector('.mail-email'), msg = el.querySelector('.mail-msg'), btn = el.querySelector('.mail-form .btn');
  const email = String((input && input.value) || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Enter your email address.'; input.focus(); return; }
  btn.disabled = true;
  msg.textContent = 'Sending…';
  let res = null;
  try {
    for (const e of entries) {
      // The remembered link (as on the funnel counters) rides along so the
      // server can count the confirmation under it (recap_signup.js).
      res = await recapPost('/v1/recap/signup', { email, watch: recapWatchBody(e),
        src: ATTRIB ? ATTRIB.src : '', cmp: ATTRIB ? ATTRIB.cmp : '', med: ATTRIB ? ATTRIB.med : '' });
      if (res.status !== 200) break;
    }
  } catch (e) { res = { status: 0, data: {} }; }
  btn.disabled = false;
  if (!res || res.status !== 200) { msg.textContent = recapFail(res); return; }
  track('email-submitted');
  const prev = recapState();
  recapSave(prev && prev.email === email && prev.state === 'confirmed' ? prev : { email, state: 'pending' });
  el.dataset.recapDone = '1';
  const ask = el.querySelector('.mail-ask');
  if (ask) ask.innerHTML = `<span class="mail-line"><strong>Check your inbox.</strong> Tap the link we sent to ${escapeHtml(recapMask(email))} to start your Monday email. Nothing is sent until you do.</span>`;
  done();
}
async function recapAddAll(el, entries, done) {
  const st = recapState(), msg = el.querySelector('.mail-msg'), btn = el.querySelector('[data-act="recap-add"]');
  if (!st || !st.sub) return;
  btn.disabled = true;
  msg.textContent = 'Adding…';
  let res = null;
  try {
    for (const e of entries) {
      res = await recapPost('/v1/recap/add', { sub: st.sub, watch: recapWatchBody(e) });
      if (res.status !== 200) break;
    }
  } catch (e) { res = { status: 0, data: {} }; }
  btn.disabled = false;
  if (res && (res.status === 401 || res.status === 404)) {
    // Unsubscribed (or the token is stale): forget it; the next watch asks afresh.
    recapSave(null);
    msg.textContent = 'That address is no longer subscribed. Your next watch will offer the email again.';
    return;
  }
  if (!res || res.status !== 200) { msg.textContent = recapFail(res); return; }
  el.dataset.recapDone = '1';
  const ask = el.querySelector('.mail-ask');
  if (ask) ask.innerHTML = `<span class="mail-line">Added. It will be in your next Monday email to ${escapeHtml(recapMask(st.email))}.</span>`;
  done();
}
/* The confirmation email's button lands here: #recap=confirmed&sub=<token>. */
function handleRecapHash() {
  const m = /#recap=confirmed&sub=([^&]+)/.exec(location.hash);
  if (!m || IS_NATIVE) return false;
  let sub = '';
  try { sub = decodeURIComponent(m[1]); } catch (e) { sub = ''; }
  history.replaceState(null, '', location.pathname + location.search);
  let email = '';
  try { email = new TextDecoder().decode(Uint8Array.from(atob(sub.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))); } catch (e) { email = ''; }
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || !/\.[0-9a-f]{64}$/.test(sub)) return true;
  recapSave({ email, state: 'confirmed', sub });
  showWatchToast('', { message: `<strong>You&rsquo;re in.</strong> Your free Monday email to ${escapeHtml(recapMask(email))} is confirmed.` });
  return true;
}

/* ===== FREE EMAILED ALERT ON THE WEB (2026-11-17, owner: "do the free emailed alert") =====
 * The apps give a free install one instant push watch within 50 mi. The
 * website's counterpart: a free visitor (not Pro, never in the app shells)
 * picks ONE of their watches and leaves an email address. The API
 * (backend/src/free_email_alert.js) keeps a COPY of that watch's free
 * criteria, sends one confirmation email, and after the click emails them
 * when a matching car is set out within FREE_EMAIL_ALERT_RADIUS_MI of the
 * watch's centre (or its own radius when that is smaller). One watch per
 * address; choosing another replaces it. Pro has its own email alerts (every
 * watch, any distance) and never sees this.
 *   - the card sits under the watchlist in Alerts: ask / check your inbox /
 *     on (change car, turn off). No Pro prompt in it.
 *   - rule 6: stored watches are never edited, moved or reordered. What this
 *     browser remembers lives in its own key:
 *       localStorage ys_falert = {email, state: 'pending'|'on', sub?, key, label, r, at?, onAt?}
 *     (key = the chosen watch's addedAt, only to mark it in the list; onAt =
 *     when this browser saw it go on, so the near-miss line can leave out
 *     the cars the alert covers)
 *   - the server is the truth for an alert that is on: the card re-checks it
 *     (falertCheck), so an unsubscribe done from an email shows up here
 *   - the copy never says "instant" or "every": scans run about every 4
 *     hours and free emails share a small daily sending limit
 *   - counted: 'free-alert-shown' (the ask in view, once a visit) and
 *     'free-alert-asked' (an address given). The API counts the confirmation
 *     click and the first email sent. */
const FREE_EMAIL_ALERT_RADIUS_MI = 50;   // the free instant push's distance (FREE_INSTANT_RADIUS_MI; backend/src/devices.js)
const FALERT_KEY = 'ys_falert';
const FALERT_PENDING_MS = 7 * 86400000;  // the confirmation link's lifetime
let _falertMsg = '';         // one status line in the card; survives a re-render
let _falertChanging = false; // "Change car" is open
let _falertChecked = 0;      // when the server was last asked what it holds
let _falertIO = null;
/** Who is offered it: the website's free visitors. Pure (unit-tested). */
function falertOffered(native, pro) { return !native && !pro; }
function falertState() {
  try {
    const v = JSON.parse(localStorage.getItem(FALERT_KEY) || 'null');
    if (!v || !v.email || (v.state !== 'pending' && v.state !== 'on')) return null;
    // A link that was never clicked has expired: the ask comes back.
    if (v.state === 'pending' && !(Date.now() - (v.at || 0) < FALERT_PENDING_MS)) return null;
    if (v.state === 'on' && !v.sub) return null;
    // Before 2026-12-22 a one-year watch was labelled "2002–2002 …".
    if (v.label) v.label = String(v.label).replace(/^(\d{4})–\1 /, '$1 ');
    return v;
  } catch (e) { return null; }
}
function falertSave(v) {
  try { if (v) localStorage.setItem(FALERT_KEY, JSON.stringify(v)); else localStorage.removeItem(FALERT_KEY); } catch (e) { /* private mode */ }
}
/** Miles the alert covers for a watch: its own radius, at most the free 50. Pure. */
function falertRadiusMi(e) {
  return Math.min((e && e.radiusMi) || FREE_EMAIL_ALERT_RADIUS_MI, FREE_EMAIL_ALERT_RADIUS_MI);
}
/** True when the email alert `st` (this browser's ys_falert), on for watch
 * e, covers car v: v sits within the copy's radius of the copy's centre (as
 * falertWatchBody sends them; `center` = the visitor's own place) and was
 * listed (`listedMs`, the yard's date) no earlier than the day before the
 * alert went on (`st.onAt`; the API records the cars already listed as
 * known). With no onAt (an alert turned on before the browser kept that
 * time, or changed from another browser) every car in range counts as
 * covered: the near-miss line must never tell someone they missed a car
 * their email may have brought. Pure (unit-tested). */
function falertCovers(e, v, st, center, listedMs) {
  if (!st || st.state !== 'on' || !v || v.lat == null || v.lng == null) return false;
  const w = falertWatchBody(e, center);
  if (!w || haversineMiles(w.lat, w.lng, v.lat, v.lng) > w.radiusMi) return false;
  if (!st.onAt) return true;
  return !(listedMs > 0) || listedMs >= st.onAt - 86400000;
}
/** "2003–2009 Toyota 4Runner", "2002 Toyota Tacoma": the same text the API's
 * emails use (watchLabel in backend/src/recap_signup.js). Pure. */
function falertLabel(e) {
  const yrs = !e.yrMin && !e.yrMax ? '' : +e.yrMin === +e.yrMax ? `${e.yrMin} ` : `${e.yrMin || ''}–${e.yrMax || ''} `;
  return `${yrs}${[e.make, e.model].filter(Boolean).join(' ')}`.trim();
}
/** The copy of watch e the API keeps: free criteria only (no trim, drive,
 * "parts only" or addedAt), the centre rounded to ~1 km, the radius at most
 * 50 mi. A watch with no centre of its own (made before the radius picker,
 * or "Anywhere") follows `center`, the visitor's own place. null when it has
 * no make or cannot be centred. Pure (unit-tested). */
function falertWatchBody(e, center) {
  if (!e || !e.make) return null;
  const c = (e.lat != null && e.lng != null) ? e : center;
  if (!c || c.lat == null || c.lng == null) return null;
  return { make: e.make, model: e.model || '', yearMin: e.yrMin || null, yearMax: e.yrMax || null,
    lat: Math.round(c.lat * 100) / 100, lng: Math.round(c.lng * 100) / 100, radiusMi: falertRadiusMi(e) };
}
/** The watches that can carry the alert, in list order: the first
 * FREE_WATCH_LIMIT (the ones free alerts at all) that can be centred. */
function falertChoices() {
  const c = ownCenter();
  return loadWatchlist().slice(0, FREE_WATCH_LIMIT).map((e, i) => ({ i, e })).filter(x => falertWatchBody(x.e, c));
}
/** The addedAt of the watch in this browser that the alert stands for, or null. */
function falertKeyFor(label, r) {
  const hit = falertChoices().find(x => falertLabel(x.e) === label && falertRadiusMi(x.e) === r);
  return (hit && hit.e.addedAt) || null;
}
const FALERT_LIMIT_NOTE = 'Free emails share a small daily sending limit, so one can arrive late or be skipped.';
function falertHeadHtml(title, icon) {
  return `<div class="fa-head">${icon || ICON.bell}<h4>${title}</h4></div>`;
}
/* The cars to pick from, one row each (at most FREE_WATCH_LIMIT). Rows, not
 * a drop-down: a long name wraps here at any text size, where a drop-down
 * would cut it off on a narrow phone. */
function falertPickHtml(choices, picked, legend) {
  return `<fieldset class="fa-pick"><legend class="fa-label">${legend}</legend>${choices.map(x =>
    `<label class="fa-opt"><input type="radio" name="fa-watch" value="${x.i}"${String(x.i) === String(picked) ? ' checked' : ''}><span>${escapeHtml(falertLabel(x.e))}</span></label>`).join('')}</fieldset>`;
}
function falertAskHtml(choices, email, picked) {
  const cur = choices.find(x => String(x.i) === String(picked)) || choices[0];
  const st = recapState();
  const car = choices.length > 1
    ? falertPickHtml(choices, cur.i, 'Which car')
    : `<p class="fa-car">For <strong>${escapeHtml(falertLabel(cur.e))}</strong></p>`;
  // With one watch there is nothing to pick: the car is named under the line.
  const lead = choices.length > 1 ? 'Pick one car and we email you' : 'Get an email';
  return `${falertHeadHtml('Free email alert')}
    <p class="fa-line">${lead} when one is set out within <span class="fa-r">${falertRadiusMi(cur.e)}</span>&nbsp;mi, usually the same day. One car, one address, no account.</p>
    <form class="fa-form" novalidate>
      ${car}
      ${falertForecastSlotHtml(falertForecastCtx(cur.e, ownCenter()))}
      <div class="watch-zip-row">
        <input type="email" id="fa-email" class="watch-zip-input mail-email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"
          placeholder="Email" aria-label="Email address for the free email alert" maxlength="254" value="${escapeHtml(email != null ? email : (st ? st.email : ''))}">
        <button type="submit" class="btn btn-primary">Email me</button>
      </div>
    </form>
    <span class="watch-zip-msg fa-msg" role="status">${escapeHtml(_falertMsg)}</span>
    <p class="fa-fine">${FALERT_LIMIT_NOTE}</p>`;
}
function falertPendingHtml(st) {
  return `${falertHeadHtml('Free email alert')}
    <p class="fa-line"><strong>Check your inbox.</strong> Tap the link we sent to ${escapeHtml(recapMask(st.email))} to turn on your email alert${st.label ? ` for <strong>${escapeHtml(st.label)}</strong>` : ''}. Nothing is sent until you do.</p>
    <div class="fa-actions"><button type="button" class="btn" data-act="fa-restart">Use a different address or car</button></div>
    <span class="watch-zip-msg fa-msg" role="status">${escapeHtml(_falertMsg)}</span>`;
}
function falertOnHtml(st, choices) {
  const what = st.label ? `<strong>${escapeHtml(st.label)}</strong>, within ${escapeHtml(String(st.r || FREE_EMAIL_ALERT_RADIUS_MI))}&nbsp;mi, to` : 'Emails go to';
  // The server keeps its own copy: it runs on even if the watch is removed here.
  const gone = st.label && !choices.some(x => falertLabel(x.e) === st.label)
    ? ' This car is no longer in your list here; the email alert keeps running until you change it or turn it off.' : '';
  const others = choices.filter(x => !(falertLabel(x.e) === st.label && falertRadiusMi(x.e) === st.r));
  const controls = _falertChanging && others.length
    ? `<form class="fa-form fa-change" novalidate>
        ${falertPickHtml(others, others[0].i, 'Email me about this car instead')}
        <div class="fa-actions"><button type="submit" class="btn btn-primary">Save</button><button type="button" class="btn" data-act="fa-cancel">Cancel</button></div>
      </form>`
    : `<div class="fa-actions">${others.length ? '<button type="button" class="btn" data-act="fa-change">Change car</button>' : ''}<button type="button" class="btn" data-act="fa-off">Turn off</button></div>`;
  return `${falertHeadHtml('Free email alert is on', ICON.check)}
    <p class="fa-line">${what} ${escapeHtml(recapMask(st.email))}. At most one email per scan, usually the same day a car is listed.${gone}</p>
    ${controls}
    <span class="watch-zip-msg fa-msg" role="status">${escapeHtml(_falertMsg)}</span>
    <p class="fa-fine">${FALERT_LIMIT_NOTE}</p>`;
}
/* The one sentence about it in the Alerts intro, right after the paragraph
 * that says what the apps do (#alerts-intro-copy, whose own text this never
 * touches). Added here, not in index.html, and only for a free visitor on
 * the website; hidden again if they become Pro. */
const FALERT_INTRO_HTML = 'On this website, free gets <strong>one watch emailed</strong>: pick it under your watchlist '
  + `and we email you when one is set out within ${FREE_EMAIL_ALERT_RADIUS_MI}&nbsp;mi.`;
function falertIntroNote(offered) {
  let note = document.getElementById('alerts-free-email-copy');
  if (!note && offered) {
    const intro = document.getElementById('alerts-intro-copy');
    if (!intro) return;
    note = document.createElement('p');
    note.id = 'alerts-free-email-copy';
    note.style.margin = '0.4rem 0 0';
    note.innerHTML = FALERT_INTRO_HTML;
    intro.insertAdjacentElement('afterend', note);
  }
  if (note) note.style.display = offered ? '' : 'none';
}
/** The card under the watchlist, and the one sentence in the Alerts intro. */
function renderFreeAlert() {
  const el = document.getElementById('free-alert');
  if (!el) return;
  const offered = falertOffered(IS_NATIVE, isPro());
  falertIntroNote(offered);
  const st = offered ? falertState() : null;
  const choices = offered ? falertChoices() : [];
  // What is typed or picked survives a re-render (a scan coming in, a watch added).
  const typed = el.querySelector('#fa-email'), sel = el.querySelector('.fa-form:not(.fa-change) input[name="fa-watch"]:checked');
  const email = typed ? typed.value : null, picked = sel ? sel.value : null;
  const focused = !!typed && document.activeElement === typed;
  let html = '';
  if (st && st.state === 'on') html = falertOnHtml(st, choices);
  else if (st && st.state === 'pending') html = falertPendingHtml(st);
  else if (choices.length) html = falertAskHtml(choices, email, picked);
  else if (offered && _falertMsg) html = `${falertHeadHtml('Free email alert')}<span class="watch-zip-msg fa-msg" role="status">${escapeHtml(_falertMsg)}</span>`;
  el.innerHTML = html;
  el.style.display = html ? '' : 'none';
  falertForecastFill(el);
  if (focused) { const again = el.querySelector('#fa-email'); if (again) { try { again.focus({ preventScroll: true }); } catch (e) { /* older engines */ } } }
  if (_falertIO) { _falertIO.disconnect(); _falertIO = null; }
  // The ask, seen: counted once a visit, when it is actually on screen.
  if (html && !st && choices.length && 'IntersectionObserver' in window) {
    _falertIO = new IntersectionObserver((entries) => {
      if (!entries.some(e => e.isIntersecting)) return;
      _falertIO.disconnect(); _falertIO = null;
      if (onceThisVisit('ys_falert_seen')) track('free-alert-shown');
    }, { threshold: 0.5 });
    _falertIO.observe(el);
  }
  if (st && st.state === 'on') falertCheck();
}
/* Ask the server what it holds for this address (at most once a minute,
 * only with the Alerts tab open): turned off from an email's unsubscribe
 * link, or changed from another browser. */
function falertCheck() {
  const st = falertState();
  if (!st || st.state !== 'on' || Date.now() - _falertChecked < 60000) return;
  const tabEl = document.getElementById('tab-alerts');
  if (!tabEl || !tabEl.classList.contains('active')) return;
  _falertChecked = Date.now();
  recapPost('/v1/free-alert/status', { sub: st.sub }).then((res) => {
    const cur = falertState();
    if (!cur || cur.sub !== st.sub) return;
    if (res.status === 200 && res.data.state === 'on' && res.data.watch) {
      const w = res.data.watch;
      const label = falertLabel({ make: w.make, model: w.model, yrMin: w.yearMin, yrMax: w.yearMax });
      // The mark stays on the watch that was picked while it still says the same.
      const keep = !!cur.key && falertChoices().some(x => x.e.addedAt === cur.key && falertLabel(x.e) === label && falertRadiusMi(x.e) === w.radiusMi);
      const key = keep ? cur.key : falertKeyFor(label, w.radiusMi);
      if (label === cur.label && w.radiusMi === cur.r && key === (cur.key || null)) return;
      // Another car, set from another browser at a time this one cannot know:
      // no onAt (falertCovers then counts every car in range as covered).
      const same = label === cur.label && w.radiusMi === cur.r;
      falertSave({ ...cur, label, r: w.radiusMi, key, onAt: same ? (cur.onAt || null) : null });
      renderAlerts();
    } else if (res.status === 200 && res.data.state === 'off') {
      falertSave(null);
      _falertMsg = 'Your email alert is off: that address was unsubscribed. You can ask for it again here.';
      renderAlerts();
    } else if (res.status === 401) {
      falertSave(null);
      _falertMsg = 'This browser can no longer manage that email alert. To stop it, use the unsubscribe link in any alert email.';
      renderAlerts();
    }
  }).catch(() => { /* offline: what this browser remembers stands */ });
}
/* What to say when the API refused: its own sentence for the refusals a
 * person can act on (a bad address, too many tries, the sender's daily
 * limit); anything else (not deployed yet, an error, offline) is "could not
 * reach". Pure. */
function falertFail(res) {
  const ok = res && [400, 409, 429, 502, 503].includes(res.status) && res.data && res.data.message;
  return ok ? String(res.data.message) : 'We could not reach our server. Your watch is saved here; try again in a minute.';
}
/* The ask form (an address for one car) and "Change car" (the same request,
 * carried by this browser's signed token, so no second confirmation email). */
async function falertSubmit(el, change) {
  const msg = el.querySelector('.fa-msg'), btn = el.querySelector('.fa-form .btn-primary'), input = el.querySelector('#fa-email');
  const st = falertState();
  if (change && !st) return;
  const email = change ? st.email : String((input && input.value) || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Enter your email address.'; if (input) input.focus(); return; }
  // The picked row; with one watch there are no rows and it is that watch.
  const choices = falertChoices(), rows = el.querySelector('input[name="fa-watch"]'), sel = el.querySelector('input[name="fa-watch"]:checked');
  const pick = rows ? (sel && choices.find(x => String(x.i) === sel.value)) : choices[0];
  if (!pick || !falertWatchBody(pick.e, ownCenter())) { msg.textContent = 'Pick a car first.'; return; }
  btn.disabled = true;
  msg.textContent = change ? 'Saving…' : 'Sending…';
  const res = await falertSignup(email, pick.e, change);
  btn.disabled = false;
  if (!res || res.status !== 200) { msg.textContent = falertFail(res); return; }
  _falertChanging = false;
  _falertMsg = '';
  renderAlerts();
}
/* The request behind the card's form, its "Change car" and the watch toast's
 * offer: the alert for watch e at `email`. On a 200 this browser's ys_falert
 * says pending (or on, when a token it holds proved the inbox). Returns the
 * API's answer ({status, data}). */
async function falertSignup(email, e, change) {
  const watch = falertWatchBody(e, ownCenter());
  if (!watch) return { status: 0, data: {} };
  // A token this browser already holds for the same address (this alert's,
  // or the Monday email's) proves the inbox: the API then needs no new click.
  const tok = [falertState(), recapState()].find(s => s && s.sub && s.email === email);
  let res = null;
  try {
    res = await recapPost('/v1/free-alert/signup', { email, watch, ...(tok ? { sub: tok.sub } : {}),
      src: ATTRIB ? ATTRIB.src : '', cmp: ATTRIB ? ATTRIB.cmp : '', med: ATTRIB ? ATTRIB.med : '' });
  } catch (err) { res = { status: 0, data: {} }; }
  if (!res || res.status !== 200) return res;
  if (!change) track('free-alert-asked');
  const base = { email, key: e.addedAt || null, label: falertLabel(e), r: watch.radiusMi };
  // onAt: when this copy went on (falertCovers; the near-miss line).
  if (res.data.state === 'on' && res.data.sub) falertSave({ ...base, state: 'on', sub: res.data.sub, onAt: Date.now() });
  else falertSave({ ...base, state: 'pending', at: Date.now() });
  _falertChecked = Date.now();
  return res;
}
/* ----- the watch toast's one offer (2026-11-18) -----
 * Right after a new watch on the website, the toast used to offer only the
 * Monday email. The free email alert is the stronger free promise, so a free
 * visitor who has not asked for it in this browser is offered THAT for the
 * new watch, in its place (one offer; no Pro prompt in it). The Monday email
 * offer comes back once the alert is asked for, for a batch of several new
 * watches, for a watch past the first FREE_WATCH_LIMIT, and after the alert
 * offer was dismissed this visit. The Cars watch strip makes the same offer,
 * on the same terms, for the one-model watch it creates (stripAskKind); its
 * "or just watch it here" counts as dismissing it (ys_falert_no). */
function falertToastDismissed() {
  try { return sessionStorage.getItem('ys_falert_no') === '1'; } catch (e) { return false; }
}
function falertToastDismiss() {
  try { sessionStorage.setItem('ys_falert_no', '1'); } catch (e) { /* private mode */ }
}
/** Whether the alert may be offered for a new watch right now: a free web
 * visitor, no alert on or waiting for its click in this browser, the offer
 * not declined this visit. The toast (falertToastPick) and the Cars watch
 * strip (stripMailHtml) both ask this one rule. */
function falertAskOpen() {
  return falertOffered(IS_NATIVE, isPro()) && !falertState() && !falertToastDismissed();
}
/** The new watch the toast offers the alert for, as a falertChoices() entry,
 * or null (then the Monday email is offered, as before). */
function falertToastPick(entries) {
  if (!entries || entries.length !== 1 || !falertAskOpen()) return null;
  const e = entries[0];
  return (e && e.addedAt && falertChoices().find(x => x.e.addedAt === e.addedAt)) || null;
}
function falertToastHtml(e) {
  const st = recapState();
  return `<span class="mail-line">Free email alert for <strong>${escapeHtml(falertLabel(e))}</strong>: we email you when one is set out within ${falertRadiusMi(e)}&nbsp;mi, usually the same day. One car, one address, no account.</span>
    ${falertForecastSlotHtml(falertForecastCtx(e, ownCenter()))}
    <form class="watch-zip-row mail-form fa-toast-form" novalidate>
      <input type="email" class="watch-zip-input mail-email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"
        placeholder="Email" aria-label="Email address for the free email alert" maxlength="254" value="${escapeHtml(st ? st.email : '')}">
      <button type="submit" class="btn btn-primary btn-sm">Email me</button>
    </form>
    <span class="watch-zip-msg mail-msg" role="status"></span>`;
}
/* ===== THE FORECAST IN THE FREE ALERT'S OFFER (2026-12-10, Growth) =====
 * Owner's yes (12-10): none of the first 5 confirmed free alerts had a car
 * within 50 mi in the days on record, while the same cars landed farther
 * away. So wherever the alert is offered (the Alerts card, the watch toast,
 * the Cars watch strip), one line before the email field says how often
 * that car lands within the alert's distance (falertRadiusMi): the Alerts
 * fold's own headline (YSForecast.summary + words, via YSForecast.offer), so
 * a watch whose radius is 50 or less reads exactly as its fold. Near zero
 * there (no counted yard, none or one in 8 weeks) it adds how far away the
 * closest ones land (YSForecast.closest). The ask is unchanged below it.
 * No forecast (no history for the make, offline, an error, no centre, a
 * guessed place in the strip): no line, the offer exactly as before; a
 * number is never guessed. Only real answers are kept, per query, for the
 * visit (_falertFc), so a re-render shows the line at once.
 * Counted: 'free-alert-low' (new, 2026-12-10), once a visit, when an offer
 * showing the near-zero line is at least half on screen. The other
 * free-alert events keep their meaning. */
const _falertFc = new Map();
let _falertLowIO = null;
/** The forecast query for the alert on watch e: the fold's (watchForecastCtx)
 * at the alert's distance, centred where the alert's copy is (e's own centre,
 * else `center`, the visitor's own place). Filters the alert does not carry
 * (trim, drive, "parts only") are left out, as the alert leaves them out.
 * null when it cannot be asked. Pure (unit-tested). */
function falertForecastCtx(e, center) {
  if (!e || !e.make || !e.model) return null;
  const c = (e.lat != null && e.lng != null) ? e : center;
  if (!c || c.lat == null || c.lng == null) return null;
  return watchForecastCtx({ make: e.make, model: e.model, yrMin: e.yrMin, yrMax: e.yrMax,
    lat: Number(c.lat), lng: Number(c.lng), radiusMi: falertRadiusMi(e) });
}
/** The line's slot: filled at once from this visit's answer, else empty and
 * hidden until falertForecastFill has one. Always one element, so the card
 * can swap it when another car is picked. */
function falertForecastSlotHtml(ctx) {
  if (!ctx) return '<p class="fa-fc" hidden></p>';
  const key = JSON.stringify(ctx), got = _falertFc.get(key);
  return `<p class="fa-fc${got && got.low ? ' fa-fc-low' : ''}" data-fc="${escapeHtml(key)}"${got ? '' : ' hidden'}>${got ? escapeHtml(got.line) : ''}</p>`;
}
function falertForecastFill(root) {
  if (!root) return;
  root.querySelectorAll('.fa-fc[data-fc]').forEach(el => {
    const key = el.dataset.fc;
    const show = (got) => {
      if (!got || !el.isConnected || el.dataset.fc !== key) return;
      el.textContent = got.line;
      el.classList.toggle('fa-fc-low', !!got.low);
      el.hidden = false;
      if (got.low) falertLowSeen(el);
    };
    if (_falertFc.has(key)) { show(_falertFc.get(key)); return; }
    try {
      if (!(window.YSForecast && typeof window.YSForecast.offer === 'function')) return;
      Promise.resolve(window.YSForecast.offer(JSON.parse(key))).then(r => {
        if (!r || typeof r.line !== 'string' || !r.line) return;
        const got = { line: r.line, low: !!r.low };
        _falertFc.set(key, got);
        show(got);
      }, () => {});
    } catch (e) { /* the forecast must never break the offer */ }
  });
}
let _falertLowDone = false;
function falertLowSeen(el) {
  if (_falertLowDone || !('IntersectionObserver' in window)) return;
  try { if (sessionStorage.getItem('ys_falert_low') === '1') { _falertLowDone = true; return; } } catch (e) { /* memory only */ }
  // The newest offer on screen is the one watched (a re-render replaces it).
  if (_falertLowIO) { _falertLowIO.disconnect(); _falertLowIO = null; }
  const box = el.closest('.mail-ask, #free-alert') || el;
  const io = new IntersectionObserver((entries) => {
    if (!entries.some(x => x.isIntersecting) || !el.isConnected || el.hidden) return;
    io.disconnect();
    if (_falertLowIO === io) _falertLowIO = null;
    _falertLowDone = true;
    if (onceThisVisit('ys_falert_low')) track('free-alert-low');
  }, { threshold: 0.5 });
  _falertLowIO = io;
  io.observe(box);
}
/* The toast's offer and the Cars watch strip's (ONE-STEP MONDAY EMAIL IN THE
 * WATCH STRIP, "the free email alert comes first") both send through here:
 * `el` holds the .mail-email field, the .mail-form button, the .mail-msg
 * line and the .mail-ask box the reply replaces; `e` is the new watch. */
async function falertToastSubmit(el, e, done) {
  const input = el.querySelector('.mail-email'), msg = el.querySelector('.mail-msg'), btn = el.querySelector('.mail-form .btn');
  const email = String((input && input.value) || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Enter your email address.'; input.focus(); return; }
  btn.disabled = true;
  msg.textContent = 'Sending…';
  const res = await falertSignup(email, e, false);
  btn.disabled = false;
  if (!res || res.status !== 200) { msg.textContent = falertFail(res); return; }
  el.dataset.recapDone = '1';
  const st = falertState();
  const ask = el.querySelector('.mail-ask');
  if (ask) ask.innerHTML = st && st.state === 'on'
    ? `<span class="mail-line"><strong>Your free email alert is on</strong> for ${escapeHtml(falertLabel(e))}, to ${escapeHtml(recapMask(email))}.</span>`
    : `<span class="mail-line"><strong>Check your inbox.</strong> Tap the link we sent to ${escapeHtml(recapMask(email))} to turn on your email alert for ${escapeHtml(falertLabel(e))}. Nothing is sent until you do.</span>`;
  renderAlerts();
  done();
}
async function falertTurnOff(el) {
  const st = falertState(), msg = el.querySelector('.fa-msg'), btn = el.querySelector('[data-act="fa-off"]');
  if (!st || st.state !== 'on') return;
  if (btn) btn.disabled = true;
  let res = null;
  try { res = await recapPost('/v1/free-alert/off', { sub: st.sub }); } catch (e) { res = { status: 0, data: {} }; }
  if (res.status === 200) {
    falertSave(null);
    _falertMsg = 'Email alert off. We deleted your address and the watch copied for it.';
  } else if (res.status === 401) {
    falertSave(null);
    _falertMsg = 'This browser can no longer manage that email alert. To stop it, use the unsubscribe link in any alert email.';
  } else {
    if (btn) btn.disabled = false;
    if (msg) msg.textContent = 'We could not reach our server. The email alert is still on; try again in a minute.';
    return;
  }
  _falertChanging = false;
  renderAlerts();
}
{
  const card = document.getElementById('free-alert');
  if (card) {
    card.addEventListener('submit', (e) => {
      const form = e.target.closest('.fa-form');
      if (!form) return;
      e.preventDefault();
      falertSubmit(card, form.classList.contains('fa-change'));
    });
    card.addEventListener('change', (e) => {
      // The sentence names the distance of the car that is picked.
      const sel = e.target.closest('input[name="fa-watch"]'), r = card.querySelector('.fa-r');
      if (!sel || !r) return;
      const pick = falertChoices().find(x => String(x.i) === sel.value);
      if (pick) r.textContent = String(falertRadiusMi(pick.e));
      // ...and the forecast line, of the car that is picked (none: no line).
      const slot = card.querySelector('.fa-form .fa-fc');
      if (slot) {
        slot.outerHTML = falertForecastSlotHtml(pick ? falertForecastCtx(pick.e, ownCenter()) : null);
        falertForecastFill(card);
      }
    });
    card.addEventListener('click', (e) => {
      const act = e.target.closest('[data-act]');
      if (!act) return;
      const a = act.dataset.act;
      if (a === 'fa-restart') { falertSave(null); _falertMsg = ''; renderAlerts(); }
      if (a === 'fa-change') { _falertChanging = true; _falertMsg = ''; renderFreeAlert(); }
      if (a === 'fa-cancel') { _falertChanging = false; renderFreeAlert(); }
      if (a === 'fa-off') falertTurnOff(card);
    });
  }
}
/* The confirmation email's button lands here: #falert=confirmed&sub=<token>. */
function handleFalertHash() {
  const m = /#falert=confirmed&sub=([^&]+)/.exec(location.hash);
  if (!m || IS_NATIVE) return false;
  let sub = '';
  try { sub = decodeURIComponent(m[1]); } catch (e) { sub = ''; }
  history.replaceState(null, '', location.pathname + location.search);
  let email = '';
  try { email = new TextDecoder().decode(Uint8Array.from(atob(sub.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))); } catch (e) { email = ''; }
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || !/\.[0-9a-f]{64}$/.test(sub)) return true;
  // What was asked for in this browser (if it was this one) names the car
  // until the server's answer arrives (falertCheck).
  let prev = null;
  try { prev = JSON.parse(localStorage.getItem(FALERT_KEY) || 'null'); } catch (e) { prev = null; }
  const mine = prev && prev.email === email ? prev : null;
  falertSave({ email, state: 'on', sub, key: mine ? (mine.key || null) : null, label: mine ? (mine.label || '') : '',
    r: mine ? (mine.r || FREE_EMAIL_ALERT_RADIUS_MI) : FREE_EMAIL_ALERT_RADIUS_MI, onAt: Date.now() });
  _falertMsg = '';
  _falertChecked = 0;
  jhOpenAlertsTab();
  showWatchToast('', { message: `<strong>Your free email alert is on.</strong> We&rsquo;ll email ${escapeHtml(recapMask(email))} when one is set out near you.` });
  return true;
}

/* Confirmation after a quick watch, with the ONE next step that makes the
 * watch actually reach the person: notifications on (app), the app itself
 * (web), or — already set — what free vs Pro delivery looks like. Never
 * more than one toast at a time; auto-hides. */
let _watchToastTimer = null, _promoStepAside = false;
function showWatchToast(label, opts = {}) {
  let el = document.getElementById('watch-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'watch-toast';
    el.className = 'watch-toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
    // Typing an address stops the Monday-email offer from timing out.
    el.addEventListener('focusin', () => { if (el.dataset.recapAsk === '1') clearTimeout(_watchToastTimer); });
  }
  const pushOn = localStorage.getItem('ys_push_on') === '1';
  let next = '';
  let head = `Watching <strong>${escapeHtml(label)}</strong>`;
  // Web, right after a new watch: the free Monday email (one line, one
  // field, one button). The watch is already saved; this only offers more.
  const recapEntries = !opts.zip && !opts.undo && !opts.manage && !opts.message ? recapTakeEntries() : [];
  let recapAsk = false;
  // ...or, in its place, the free email alert for that watch (FREE EMAILED
  // ALERT ON THE WEB, "the watch toast's one offer").
  const falertPick = recapEntries.length ? falertToastPick(recapEntries) : null;
  if (opts.message) {
    head = opts.message;
  } else if (falertPick) {
    recapAsk = true;
    next = falertToastHtml(falertPick.e);
  } else if (recapEntries.length) {
    recapAsk = true;
    next = recapAskHtml(label, recapEntries);
  } else if (opts.zip) {
    // No location saved (a shared car, a part search before the zip): ask
    // for it here instead of pointing at a zip field this screen lacks.
    head = `Watch <strong>${escapeHtml(label)}</strong>`;
    next = `<span>Enter your zip so we know where &ldquo;near you&rdquo; is.</span>
      <div class="watch-zip-row">${watchZipInputHtml('watch-toast-zip')}<button type="button" class="btn btn-primary btn-sm" data-act="zip">Watch</button></div>
      <span class="watch-zip-msg" role="status"></span>`;
  } else if (opts.undo) {
    head = `Stopped watching <strong>${escapeHtml(label)}</strong>`;
    next = `<span>Removed from your watchlist.</span><button type="button" class="btn btn-sm" data-act="undo">Undo</button>`;
  } else if (opts.manage) {
    next = `<span>Set up in Alerts with its own years or trim.</span><button type="button" class="linklike" data-act="manage">Manage</button>`;
  } else if (IS_NATIVE && !pushOn && document.getElementById('native-push-enable')) {
    next = `<span>Turn on notifications so we can tell you.</span>
      <button type="button" class="btn btn-primary btn-sm" data-act="push">Turn on</button>`;
  } else if (!IS_NATIVE && WEB_STORE) {
    next = `<span>New ones light up in Alerts. For a push when one lands, get the free app.</span>
      <a class="btn btn-primary btn-sm" data-act="app" href="${storeLink(WEB_STORE).url}" target="_blank" rel="noopener">Get the app</a>`;
  } else if (!IS_NATIVE) {
    // Desktop: no store to send them to — say where matches show up, and
    // that a phone can be told the day one lands.
    next = `<span>New ones light up in Alerts. The free iPhone and Android apps can push you the day one lands.</span>`;
  } else if (!isPro()) {
    // Apps, free: a new watch is the last in the list; it is the instant one
    // only when it is also the one instantWatchIndex picks (e.g. the first).
    const wl = loadWatchlist(), ii = instantWatchIndex(wl);
    next = ii >= 0 && ii === wl.length - 1
      ? `<span>Your instant alert: a push within hours for ones within ${instantRadiusMi(wl[ii])}&nbsp;mi. Farther ones come in a Monday recap.</span>${proBoxHtml('Every watch, any distance', 'watch-toast', '', 'toast-pro')}`
      : `<span>Free: a recap every Monday. You can make it your instant alert in Alerts.</span>${proBoxHtml('A push within hours on every watch', 'watch-toast', '', 'toast-pro')}`;
  }
  el.innerHTML = `<div class="watch-toast-head">${opts.undo || opts.zip ? ICON.bell : ICON.check}<span>${head}</span>
      <button type="button" class="watch-toast-x" data-act="close" aria-label="Dismiss">&times;</button></div>
    ${next ? `<div class="watch-toast-next${opts.zip || recapAsk ? ' watch-toast-ask' : ''}${recapAsk ? ' mail-ask' : ''}">${next}</div>` : ''}`;
  const submitZip = async () => {
    if (await watchZipSubmit(el.querySelector('.watch-zip-input'), el.querySelector('.watch-zip-msg'))) { hide(); opts.zip(); }
  };
  el.onkeydown = (e) => { if (opts.zip && e.key === 'Enter' && e.target.closest('.watch-zip-input')) { e.preventDefault(); submitZip(); } };
  el.onsubmit = (e) => {
    if (!e.target.closest('.mail-form')) return;
    e.preventDefault();
    const after = () => { clearTimeout(_watchToastTimer); _watchToastTimer = setTimeout(hide, 9000); };
    if (falertPick) falertToastSubmit(el, falertPick.e, after);
    else recapSubmit(el, recapEntries, after);
  };
  el.dataset.recapAsk = recapAsk ? '1' : '';
  el.onclick = (e) => {
    const act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.dataset.act === 'zip') { submitZip(); return; }
    if (act.dataset.act === 'recap-add') {
      recapAddAll(el, recapEntries, () => { clearTimeout(_watchToastTimer); _watchToastTimer = setTimeout(hide, 6000); });
      return;
    }
    if (act.dataset.act === 'close' && recapAsk && !el.dataset.recapDone) { if (falertPick) falertToastDismiss(); else recapDismiss(); }
    if (act.dataset.act === 'push') { track('watch-toast-push'); document.getElementById('native-push-enable').click(); }
    if (act.dataset.act === 'pro') openUpgradeSheet('watch-toast');
    if (act.dataset.act === 'app') track('watch-toast-app');
    if (act.dataset.act === 'undo' && opts.undo) opts.undo();
    if (act.dataset.act === 'manage') jhOpenAlertsTab();
    hide();
  };
  // The mobile-web store banner sits in the same spot and says the same
  // thing as the toast's "Get the app": step it aside while the toast is up.
  const promo = document.getElementById('app-promo');
  if (promo && getComputedStyle(promo).display !== 'none') { promo.style.display = 'none'; _promoStepAside = true; }
  const hide = () => {
    el.classList.remove('show');
    if (_promoStepAside && promo && localStorage.getItem('ys_app_promo') !== '1') promo.style.display = '';
    _promoStepAside = false;
  };
  if (falertPick) falertForecastFill(el);
  el.classList.add('show');
  delete el.dataset.recapDone;
  clearTimeout(_watchToastTimer);
  if (recapAsk) {
    // The alert's offer is counted as the card's is: "shown", once a visit.
    if (falertPick) { if (onceThisVisit('ys_falert_seen')) track('free-alert-shown'); }
    else track('email-asked');
    // Left alone, the offer goes after 30 s and counts as a "no" for this visit.
    _watchToastTimer = setTimeout(() => { if (!el.dataset.recapDone) { if (falertPick) falertToastDismiss(); else recapDismiss(); } hide(); }, 30000);
    return;
  }
  // A toast that is waiting for a zip stays until it is answered or dismissed.
  if (!opts.zip) _watchToastTimer = setTimeout(hide, next ? 12000 : (opts.message ? 6000 : 4000));
}

/* ===== A WATCH FROM A SHARE PAGE, IN THE FEWEST TAPS (2026-11-12) =====
 * The server-rendered pages (/car/<vin>, /yard/<slug>, /landed/<make>) send
 * "Alert me when the next one lands" to /#tab=alerts. A first-time visitor
 * landed on a watch form whose Make list was empty (it was built from
 * inventory that waits for a location) with no zip field in sight; the
 * shared car's bell answered "set your zip up top" on a screen without one.
 *   - the form's makes and models come from data/models.json until the whole
 *     scan is in (same names and counts the full scan gives)
 *   - the car the visitor came for is offered as one tap, with a zip field
 *     in the same card when no location is saved; the form is prefilled too
 *   - anywhere a watch needs a location, the zip is asked for right there
 * Only the creation path changes: every watch is made by addQuickWatch /
 * addWatchItem as before, and stored watches are never touched (rule 6). */
/* #watch=<make>|<model>|<years>: model and years optional; years are
 * "2005-2009", "2005-", "-2009" or "2007". null when there is no make. */
function parseWatchHash(hash) {
  const m = /#watch=([^&]*)/.exec(String(hash || ''));
  if (!m) return null;
  let raw = m[1];
  try { raw = decodeURIComponent(raw); } catch (e) { /* keep as typed */ }
  const clean = (v) => String(v || '').replace(/[\u0000-\u001f<>"]/g, '').trim().slice(0, 60);
  const [make, model, yrs] = raw.split('|').map(clean);
  if (!make) return null;
  const y = /^(\d{4})?(?:-(\d{4})?)?$/.exec(yrs || '');
  const ok = (n) => (n >= 1900 && n <= 2100 ? n : null);
  const yrMin = y ? ok(+y[1]) : null;
  const yrMax = y ? ok(/-/.test(yrs) ? +y[2] : +y[1]) : null;
  return { make, model: model || '', yrMin, yrMax: yrMin && yrMax && yrMax < yrMin ? null : yrMax };
}
/* Which server-rendered page sent the visitor to #tab=alerts (the referrer
 * is our own page, so its path is readable): a car, a make, or neither. */
function shareReferrerIntent(referrer, origin) {
  let u;
  try { u = new URL(String(referrer || '')); } catch (e) { return null; }
  if (u.origin !== origin && u.hostname !== 'yardscout.io') return null;
  let m = /^\/car\/([A-Za-z0-9-]{1,32})\/?$/.exec(u.pathname);
  if (m) return { kind: 'car', key: m[1] };
  m = /^\/landed\/([a-z0-9-]{1,40})\/?$/.exec(u.pathname);
  if (m) return { kind: 'make', slug: m[1] };
  return { kind: 'page' };
}
// Must match slugify() in backend/site-proxy/src/share.js (the /landed/<make> path).
function shareSlug(v) {
  return String(v || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
/* One car by its share key, from the published scan, without changing what
 * is on screen: the key index names its shard, the shard has the row. */
async function invFindCar(key) {
  const here = () => liveInventory.find(x => vehicleKey(x) === key || String(x.id) === key);
  let v = here();
  if (v) return v;
  let s = null;
  for (let i = 0; i < 100 && !(s = _invNext || _inv); i++) {
    if (liveLoaded) return here() || null;   // full-file path: what is loaded is all there is
    await new Promise(r => setTimeout(r, 150));
  }
  if (!s) return null;
  const h = _invHash(key);
  const kb = await _invGet(s, 'keys-' + _invPad(h % (s.m.keyBuckets || 64)) + '.json', false);
  const tok = ' ' + h.toString(36) + ' ';
  for (const si of Object.keys(kb.s || {})) {
    if (!(' ' + kb.s[si] + ' ').includes(tok)) continue;
    await _invLoadShard(s, +si);
    const p = s.parsed.get(+si);
    v = p && p.vehicles.find(x => vehicleKey(x) === key || String(x.id) === key);
    if (v) return v;
  }
  return null;
}

/* Zip field markup + submit, shared by the Alerts-tab card and the toast. */
function watchZipInputHtml(id) {
  return `<input type="text" id="${id}" class="watch-zip-input" maxlength="7" autocomplete="postal-code" aria-label="${POSTAL_CA ? 'Postal code' : 'Zip code'}"`
    + ` ${POSTAL_CA ? 'inputmode="text" autocapitalize="characters" placeholder="Postal code"' : 'inputmode="numeric" placeholder="Zip code"'}>`;
}
async function watchZipSubmit(input, msg) {
  const say = (t) => { if (msg) msg.textContent = t; };
  const pc = input && normalizePostal(input.value);
  if (!pc) { say(POSTAL_CA ? 'Enter your postal code.' : 'Enter a 5-digit zip code.'); if (input) input.focus(); return false; }
  say('');
  document.getElementById('live-zip').value = pc.code;
  await setZipCenter(pc.code);
  updateZipBanner();
  if (!ownCenter()) { say('We could not find that one. Check it and try again.'); input.focus(); return false; }
  return true;
}
function askZipForWatch(label, retry) {
  showWatchToast(label, { zip: retry });
  const i = document.getElementById('watch-toast-zip');
  if (i && matchMedia('(pointer: fine)').matches) i.focus();
}

/* What the visitor came to watch: { make, model, yrMin, yrMax } from a share
 * page or a #watch= link; pendingAdd when the form's Add needed a zip. */
let watchIntent = null;
function watchIntentLabel(w) {
  return `${yearsLabel(w.yrMin, w.yrMax)} ${w.make} ${w.model}`.trim();
}
/* The card at the top of the Alerts tab. Shown for a car the visitor asked
 * for (one tap: zip if needed + Watch), and for anyone on the free tier with
 * no location saved (a watch needs a centre). Gone once neither applies. */
function renderWatchIntent() {
  const tab = document.getElementById('tab-alerts');
  if (!tab) return;
  let el = document.getElementById('watch-intent');
  const w = watchIntent && watchIntent.make && watchIntent.model && !watchIntent.done ? watchIntent : null;
  const needZip = needOwnZip();
  const pending = !!(watchIntent && watchIntent.pendingAdd);
  // An Add waiting for a zip is the form's own watch, not the one-tap car.
  const car = !pending && w && !hasWatchFor(w.make, w.model) ? w : null;
  if (!car && !needZip) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div');
    el.id = 'watch-intent';
    el.className = 'watch-intent';
    tab.insertBefore(el, tab.firstChild);
    el.addEventListener('click', (e) => { if (e.target.closest('#watch-intent-go')) watchIntentGo(); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest('.watch-zip-input')) { e.preventDefault(); watchIntentGo(); } });
  }
  const state = [car ? watchIntentLabel(car) : '', needZip, pending].join('|');
  if (el.dataset.state === state) return;   // keep what the visitor has typed
  el.dataset.state = state;
  const head = car ? `Get told when another <strong>${escapeHtml(watchIntentLabel(car))}</strong> lands near you`
    : 'Where should we watch?';
  const note = car ? (isPro() ? '' : freeDeliveryNote())
    : (pending ? 'Enter your zip so the watch has a centre.' : 'Enter your zip, then add the cars you want below.');
  el.innerHTML = `<p class="watch-intent-head">${head}</p>
    <div class="watch-intent-row">${needZip ? watchZipInputHtml('watch-intent-zip') : ''}<button type="button" class="btn btn-primary" id="watch-intent-go">${car ? 'Watch' : (pending ? 'Add watch' : 'Set zip')}</button></div>
    <p class="watch-zip-msg" role="status"></p>${note ? `<p class="watch-intent-note">${note}</p>` : ''}`;
}
async function watchIntentGo() {
  const el = document.getElementById('watch-intent');
  if (!el) return;
  if (needOwnZip()) {
    if (!(await watchZipSubmit(el.querySelector('.watch-zip-input'), el.querySelector('.watch-zip-msg')))) return;
  }
  if (watchIntent && watchIntent.pendingAdd) {
    // The form's Add was waiting for this zip: finish it as the visitor set it up.
    watchIntent.pendingAdd = false;
    if (watchIntent.make) watchIntent.done = true;
    renderWatchIntent();
    addWatchItem();
    return;
  }
  const w = watchIntent && watchIntent.make && watchIntent.model && !watchIntent.done ? watchIntent : null;
  if (w && !hasWatchFor(w.make, w.model)) {
    const label = watchIntentLabel(w);
    const r = addQuickWatch(w.make, w.model, w.yrMin, w.yrMax, 'share');
    if (r === 'limit') { openUpgradeSheet('watch-limit'); return; }
    if (r === 'no-zip') { renderWatchIntent(); return; }
    w.done = true;
    cancelWatchEdit();   // the form's prefill has done its job
    renderAlerts();
    if (r === 'added') { checkAndNotify(); showWatchToast(label); }
    else showWatchToast(label, { manage: true });
    return;
  }
  renderWatchIntent();
}
/* The form shows what the visitor came for, so they can change it (years,
 * more models) before adding. Never touches a stored watch. */
function prefillWatchForm(w) {
  if (!w || !w.make || editingWatchAddedAt) return;
  const makeSel = document.getElementById('alert-make');
  if (!makeSel) return;
  // Someone with watches has the form folded: a link that fills it opens it.
  alertsAddOpen(true);
  if (![...makeSel.options].some(o => o.value === w.make)) {
    const opt = document.createElement('option'); opt.value = w.make; opt.textContent = w.make; makeSel.appendChild(opt);
  }
  makeSel.value = w.make;
  for (const [id, y] of [['alert-yr-min', w.yrMin], ['alert-yr-max', w.yrMax]]) {
    const sel = document.getElementById(id);
    if (y && ![...sel.options].some(o => +o.value === y)) { const opt = document.createElement('option'); opt.value = y; opt.textContent = y; sel.appendChild(opt); }
    sel.value = y || '';
  }
  populateWatchModelOptions();
  if (w.model) {
    watchSelectedModels.add(w.model);
    if (!_watchModelCounts.has(w.model)) _watchModelCounts.set(w.model, 0);
    renderWatchModelList(); updateWatchModelBtnLabel();
  }
}
/* Arrival with a watch in mind: #watch=..., or #tab=alerts from one of our
 * server-rendered pages. */
async function startWatchIntent(fromHash) {
  loadWatchNames();
  watchIntent = fromHash || null;
  renderWatchIntent();
  if (!watchIntent) {
    const ref = shareReferrerIntent(document.referrer, location.origin);
    try {
      if (ref && ref.kind === 'car') {
        const v = await invFindCar(ref.key);
        if (v && v.make && v.model) watchIntent = { make: v.make, model: v.model, yrMin: null, yrMax: null };
      } else if (ref && ref.kind === 'make') {
        const names = await loadWatchNames();
        const make = Object.keys(names || watchNameIndex()).find(mk => shareSlug(mk) === ref.slug);
        if (make) watchIntent = { make, model: '', yrMin: null, yrMax: null };
      }
    } catch (e) { /* the form and the zip card still work */ }
  }
  if (!watchIntent) return;
  renderWatchIntent();
  await loadWatchNames();
  prefillWatchForm(watchIntent);
}


/* Watchlist pickers mirror the Live filters, with one intentional difference:
 * they draw from the FULL national inventory, not the current radius — you
 * watch for cars that aren't near you *yet*. Values are exact scraper strings,
 * so both local and server-side alert matching hit reliably (no typos). */
/* Until the whole scan is loaded the names come from data/models.json: every
 * make/model in the scan with its car count, the file the daily watch check
 * reads (scraper _write_models_json). A new visitor has no location, so no
 * inventory loads and the Make list used to stay empty; a visitor with only
 * the nearby regions in saw only nearby names. Same strings as the rows. */
let watchNames = null;        // { make: { model: cars } } from models.json
let _watchNamesP = null;
function loadWatchNames() {
  if (watchNames || liveComplete) return Promise.resolve(watchNames);
  if (!_watchNamesP) {
    _watchNamesP = fetch(DATA_BASE + 'data/models.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d || !d.makes || typeof d.makes !== 'object' || Array.isArray(d.makes)) { _watchNamesP = null; return null; }
        watchNames = d.makes;
        if (!modelYearSpans) setModelYears(d.modelYears);
        if (!liveComplete) populateWatchOptions();
        return watchNames;
      })
      .catch(() => { _watchNamesP = null; return null; });
  }
  return _watchNamesP;
}
/* { make: { model: cars } } for the pickers: the loaded scan once it is
 * complete, models.json before that, else whatever part is loaded. */
let _watchIdx = null, _watchIdxOf = null;
function watchNameIndex() {
  const src = liveComplete || !watchNames ? liveInventory : watchNames;
  if (_watchIdx && _watchIdxOf === src) return _watchIdx;
  let idx = src;
  if (src === liveInventory) {
    idx = {};
    for (const v of liveInventory) {
      if (!v.make) continue;
      const ms = idx[v.make] || (idx[v.make] = {});
      if (v.model) ms[v.model] = (ms[v.model] || 0) + 1;
    }
  }
  _watchIdx = idx; _watchIdxOf = src;
  return idx;
}
function populateWatchOptions() {
  const makeSel = document.getElementById('alert-make');
  if (!makeSel || (!liveLoaded && !watchNames)) return;
  const prevMake = makeSel.value;
  const makes = new Set(Object.keys(watchNameIndex()).filter(m => m && !JUNK_MAKES.has(m.toLowerCase())));
  // A make being added or edited stays selectable while the lists refresh.
  if (prevMake && (editingWatchAddedAt || (watchIntent && watchIntent.make === prevMake))) makes.add(prevMake);
  makeSel.innerHTML = '<option value="">Make</option>';
  [...makes].sort().forEach(m => {
    const opt = document.createElement('option');
    opt.value = m; opt.textContent = m;
    makeSel.appendChild(opt);
  });
  makeSel.value = makes.has(prevMake) ? prevMake : '';
  // Regions landing in the background rebuild these lists; the models the
  // visitor has already ticked stay ticked.
  const keep = makeSel.value ? new Map([...watchSelectedModels].map(m => [m, _watchModelCounts.get(m) || 0])) : new Map();
  populateWatchModelOptions();
  if (keep.size) {
    for (const [m, n] of keep) { watchSelectedModels.add(m); if (!_watchModelCounts.has(m)) _watchModelCounts.set(m, n); }
    renderWatchModelList(); updateWatchModelBtnLabel();
  }

  const yearSet = new Set(liveInventory.map(v => v.year).filter(Boolean));
  if (!liveComplete && modelYearSpans) {
    // Not the whole scan yet: the published model-year spans give the range.
    let lo = Infinity, hi = -Infinity;
    for (const ms of Object.values(modelYearSpans)) for (const sp of Object.values(ms || {})) {
      const a = +sp[0], b = +sp[1];
      if (a >= 1940 && a < lo) lo = a;
      if (b <= new Date().getFullYear() + 1 && b > hi) hi = b;
    }
    for (let y = lo; y <= hi; y++) yearSet.add(y);
  }
  const years = [...yearSet].sort((a, b) => b - a);
  for (const id of ['alert-yr-min', 'alert-yr-max']) {
    const sel = document.getElementById(id);
    const prev = sel.value;
    sel.innerHTML = '<option value="">Any</option>';
    years.forEach(y => {
      const opt = document.createElement('option');
      opt.value = y; opt.textContent = y;
      sel.appendChild(opt);
    });
    sel.value = prev && years.includes(+prev) ? prev : '';
  }
}

/* Watch models: same multi-select panel as the Live filter — check several
 * models under one make and one Add creates a watch per model. Empty
 * selection = any model of the make. */
let watchSelectedModels = new Set();
let _watchModelCounts = new Map();

function populateWatchModelOptions() {
  const make = document.getElementById('alert-make').value;
  const btn = document.getElementById('alert-model-btn');
  watchSelectedModels.clear();
  if (!make) {
    btn.disabled = true;
    document.getElementById('alert-model-panel').style.display = 'none';
    updateWatchModelBtnLabel();
    return;
  }
  btn.disabled = false;
  _watchModelCounts = new Map();
  const yLo = yearVal('alert-yr-min'), yHi = yearVal('alert-yr-max');
  for (const [model, n] of Object.entries(watchNameIndex()[make] || {})) {
    if (model && !isNoPickModel(make, model) && modelFitsYears(make, model, yLo, yHi)) _watchModelCounts.set(model, n);
  }
  // A model on ONE car nationwide is a yard's typo far more often than a real
  // nameplate (2026-10-29 audit: 'Ttoytcoma', 'Unknown'). Keep it out of the
  // picker once the counts are national (the whole scan, or models.json);
  // "Watch anyway" still takes it by name.
  if (liveComplete || watchNames) for (const [m, n] of [..._watchModelCounts]) if (n < 2) _watchModelCounts.delete(m);
  renderWatchModelList();
  updateWatchModelBtnLabel();
}

/* Year range changed: re-list models for it, keeping every model already
 * picked (an edited watch's stored model is never dropped, rule 6). */
function refreshWatchModelsForYears() {
  if (!document.getElementById('alert-make').value) return;
  const keep = new Map([...watchSelectedModels].map(m => [m, _watchModelCounts.get(m) || 0]));
  populateWatchModelOptions();
  for (const [m, n] of keep) { watchSelectedModels.add(m); if (!_watchModelCounts.has(m)) _watchModelCounts.set(m, n); }
  renderWatchModelList(); updateWatchModelBtnLabel();
}
['alert-yr-min', 'alert-yr-max'].forEach(id => document.getElementById(id).addEventListener('change', refreshWatchModelsForYears));

function renderWatchModelList() {
  const list = document.getElementById('alert-model-list');
  const q = (document.getElementById('alert-model-search').value || '').trim().toLowerCase();
  const raw = (document.getElementById('alert-model-search').value || '').trim();
  const models = [..._watchModelCounts.keys()].sort()
    .filter(m => modelSearchMatch(m, q));  // same squashed match as the live filter
  const rows = models.map(m => `
    <label class="multi-select-row">
      <input type="checkbox" data-model="${escapeHtml(m)}" ${watchSelectedModels.has(m) ? 'checked' : ''}>
      <span>${escapeHtml(m)}</span>
    </label>`);
  // "Watch anyway": the picker only lists models sitting in a tracked yard
  // right now, so an '86 Celica can't be watched until one lands. When the
  // typed text matches no listed model, offer it as a free-text watch. The
  // stored string goes through the same canonicalModel/substring matching
  // as picked models (watchlistMatches), so it fires when one shows up.
  if (raw && !models.some(m => modelSearchMatch(m, q) && modelSearchMatch(q, m))) {
    rows.push(`
    <label class="multi-select-row multi-select-row-free">
      <input type="checkbox" data-model="${escapeHtml(raw)}" ${watchSelectedModels.has(raw) ? 'checked' : ''}>
      <span>Watch &ldquo;${escapeHtml(raw)}&rdquo; anyway</span>
    </label>
    <div class="multi-select-empty multi-select-note">None in the rows right now &mdash; we&rsquo;ll alert you when one lands.</div>`);
  }
  list.innerHTML = rows.length ? rows.join('')
    : '<div class="multi-select-empty">No models match</div>';
}

function updateWatchModelBtnLabel() {
  const btn = document.getElementById('alert-model-btn');
  btn.textContent = !watchSelectedModels.size ? 'Any model'
    : watchSelectedModels.size === 1 ? [...watchSelectedModels][0]
    : `${watchSelectedModels.size} models`;
  btn.classList.toggle('has-selection', watchSelectedModels.size > 0);
}

/* Watches alert on FUTURE arrivals, never the cars already sitting on the
 * lot when the watch was created — mark every current match as
 * already-alerted so only genuinely new arrivals notify. The backend does
 * the same for push/email (see handleWatchCreate). */
const SEED_PENDING_KEY = 'jh_seed_pending';
function seedAlertedForEntry(entry) {
  if (!liveLoaded) return;
  if (!liveComplete) {
    // Radius-first: only the shards near you are in. Seed again against the
    // whole scan when it lands, so cars already sitting in far-away yards
    // don't fire as "new" (persisted in case the app closes first).
    try {
      const p = JSON.parse(localStorage.getItem(SEED_PENDING_KEY) || '[]');
      if (Array.isArray(p)) { p.push(entry); localStorage.setItem(SEED_PENDING_KEY, JSON.stringify(p)); }
    } catch (e) { /* storage full/blocked */ }
  }
  const alerted = loadAlerted();
  let n = 0;
  for (const v of liveInventory) {
    if (!watchlistMatches(entry, v)) continue;
    const key = `${v.id || v.vin || ''}:${v.year}:${v.make}:${v.model}`;
    if (!alerted[key]) { alerted[key] = new Date().toISOString(); n++; }
  }
  if (n) saveAlerted(alerted);
}
/* Watches added while only part of the scan was loaded: seed them against
 * the whole scan (called once liveComplete, before any notification). */
function flushPendingWatchSeeds() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(SEED_PENDING_KEY) || 'null'); } catch (e) { p = null; }
  if (!p) return;
  try { localStorage.removeItem(SEED_PENDING_KEY); } catch (e) { /* blocked */ }
  if (Array.isArray(p)) p.forEach(e => { if (e && typeof e === 'object') seedAlertedForEntry(e); });
}

/* Editing (2026-10-29): the form above the list looked like a global filter
 * and the only way to change a watch was Remove + re-add. Edit loads the
 * watch into the form; Add becomes "Save changes" and replaces it. */
let editingWatchAddedAt = null;
function editWatchItem(idx) {
  const e = loadWatchlist()[idx];
  if (!e) return;
  _alertAddOpen = true;   // the form unfolds under "Your watches" (ALERTS TAB ORDER)
  const makeSel = document.getElementById('alert-make');
  if (![...makeSel.options].some(o => o.value === e.make)) {
    // A make with no car in the scan right now still needs to be editable.
    const opt = document.createElement('option'); opt.value = e.make; opt.textContent = e.make; makeSel.appendChild(opt);
  }
  makeSel.value = e.make;
  populateWatchModelOptions();
  if (e.model) { watchSelectedModels.add(e.model); _watchModelCounts.has(e.model) || _watchModelCounts.set(e.model, 0); renderWatchModelList(); updateWatchModelBtnLabel(); }
  document.getElementById('alert-yr-min').value = e.yrMin || '';
  document.getElementById('alert-yr-max').value = e.yrMax || '';
  refreshWatchModelsForYears();
  // Legacy watches (no radiusMi key) predate the picker: offer the free cap.
  document.getElementById('alert-radius').value = !('radiusMi' in e) ? '250' : (e.radiusMi ? String(e.radiusMi) : (isPro() ? '' : '250'));
  document.getElementById('alert-match-only').checked = !!e.matchOnly;
  const driveEl = document.getElementById('alert-drive'), trimEl = document.getElementById('alert-trim');
  if (driveEl && isPro()) driveEl.value = e.driveFilter || '';
  if (trimEl && isPro()) trimEl.value = e.trimFilter || '';
  editingWatchAddedAt = e.addedAt;
  setWatchFormMode();
  document.getElementById('alert-add-btn').scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function cancelWatchEdit() {
  editingWatchAddedAt = null;
  _alertAddOpen = false;   // folds the form again for someone with watches (setWatchFormMode)
  document.getElementById('alert-make').value = '';
  populateWatchModelOptions();
  document.getElementById('alert-yr-min').value = '';
  document.getElementById('alert-yr-max').value = '';
  document.getElementById('alert-match-only').checked = false;   // default: hear every match
  const driveEl = document.getElementById('alert-drive'), trimEl = document.getElementById('alert-trim');
  if (driveEl) driveEl.value = '';
  if (trimEl) trimEl.value = '';
  setWatchFormMode();
}
function setWatchFormMode() {
  const btn = document.getElementById('alert-add-btn');
  const note = document.getElementById('alert-edit-note');
  const editing = !!editingWatchAddedAt;
  btn.textContent = editing ? 'Save changes' : 'Add';
  if (note) note.style.display = editing ? '' : 'none';
  alertsArrange(loadWatchlist().length > 0);
  document.querySelectorAll('.watchlist-item.editing').forEach(el => el.classList.remove('editing'));
  if (editing) {
    const i = loadWatchlist().findIndex(e => e.addedAt === editingWatchAddedAt);
    const row = document.querySelectorAll('#alert-watchlist .watchlist-item')[i];
    if (row) row.classList.add('editing');
  }
}

function addWatchItem() {
  const make = document.getElementById('alert-make').value;
  if (!make) return alert('Pick a make first.');
  const yrMin = parseInt(document.getElementById('alert-yr-min').value) || null;
  const yrMax = parseInt(document.getElementById('alert-yr-max').value) || null;
  if (yrMin && yrMax && yrMin > yrMax) return alert('Year min is after year max.');
  const radiusMi = parseInt(document.getElementById('alert-radius').value) || null;
  if (radiusMi && !ownCenter()) {   // a guess or a link's place is never a watch centre
    // Ask for the zip in the card above the form, then finish this Add.
    watchIntent = Object.assign(watchIntent || {}, { pendingAdd: true });
    renderWatchIntent();
    const card = document.getElementById('watch-intent'), zip = document.getElementById('watch-intent-zip');
    if (card) card.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (zip) zip.focus({ preventScroll: true });
    return;
  }
  const matchOnly = document.getElementById('alert-match-only').checked;
  // Trim / drivetrain filters are Pro — free watches stay make/model/years
  // (the fields are disabled for free users; this is the belt to that brace).
  const driveEl = document.getElementById('alert-drive');
  const trimEl = document.getElementById('alert-trim');
  const driveFilter = isPro() && driveEl ? (driveEl.value || '') : '';
  const trimFilter = isPro() && trimEl ? (trimEl.value || '').trim().slice(0, 40) : '';
  // Editing: the old watch leaves the list only once its replacement is in.
  const editing = loadWatchlist().find(e => e.addedAt === editingWatchAddedAt) || null;
  const watchlist = loadWatchlist().filter(e => e !== editing && e.addedAt !== editingWatchAddedAt);
  // One watch per checked model; no models checked = one any-model watch.
  const models = watchSelectedModels.size ? [...watchSelectedModels] : [''];
  // Free covers FREE_WATCH_LIMIT watches; the backend silently ignores the
  // rest, so say so here instead of saving a watch that never alerts.
  if (!isPro() && watchlist.length + models.length > FREE_WATCH_LIMIT) {
    if (watchlist.length >= FREE_WATCH_LIMIT) { openUpgradeSheet('watch-limit'); return; }
    return alert(`Free covers ${FREE_WATCH_LIMIT} watches — you have room for ${FREE_WATCH_LIMIT - watchlist.length} more. Pick fewer models, or go Pro for up to 20.`);
  }
  let added = 0;
  for (const model of models) {
    const dupe = watchlist.some(e =>
      (e.make || '') === make && (e.model || '') === model &&
      (e.yrMin || null) === yrMin && (e.yrMax || null) === yrMax &&
      (e.radiusMi || null) === radiusMi &&
      (e.driveFilter || '') === driveFilter &&
      (e.trimFilter || '').toLowerCase() === trimFilter.toLowerCase() &&
      !!e.matchOnly === matchOnly);
    if (dupe) continue;
    // addedAt doubles as the local↔server sync key — the random suffix keeps
    // it unique when several models are added in the same millisecond.
    const entry = { make, model, yrMin, yrMax, matchOnly, radiusMi, driveFilter, trimFilter,
      addedAt: new Date().toISOString() + '~' + Math.random().toString(36).slice(2, 8) };
    if (radiusMi) { const c = ownCenter(); entry.lat = c.lat; entry.lng = c.lng; }
    watchlist.push(entry);
    seedAlertedForEntry(entry);
    syncWatchToServer(entry);
    // Saving an edit replaces a watch; only a net new one is "created".
    if (!(editing && !added)) { track('watch-created'); recapNoteNewWatch(entry); }
    added++;
  }
  if (!added) return alert(editing ? 'That\u2019s the same as a watch you already have.' : 'Already on your watchlist.');
  if (editing && editing.serverId && window.YSApi && YSApi.enabled()) {
    YSApi.deleteWatch(editing.serverId).catch(() => { /* gone next sync */ });
  }
  saveWatchlist(watchlist);
  buzz('win');
  cancelWatchEdit();   // clears the form (and the editing state)
  renderAlerts();
  saveWatchlistFile();
  checkAndNotify();
  // The form's Add has no toast of its own; on the web the Monday-email
  // offer still follows a new watch (never an edit).
  if (!editing && recapAskEntries().length) {
    showWatchToast(models.length === 1 && models[0] ? `${make} ${models[0]}` : (models.length > 1 ? `${make} (${added} models)` : make));
  } else if (editing) _recapNew = [];
}

function removeWatchItem(idx) {
  const watchlist = loadWatchlist();
  const [removed] = watchlist.splice(idx, 1);
  saveWatchlist(watchlist);
  if (removed) buzz('off');
  if (removed && removed.serverId && window.YSApi && YSApi.enabled()) {
    YSApi.deleteWatch(removed.serverId).catch(() => { /* gone next sync */ });
  }
  if (removed && removed.addedAt === editingWatchAddedAt) cancelWatchEdit();
  renderAlerts();
  saveWatchlistFile();
}

/* ===== Cloud alerts (API mode): server-side watches + real web push =====
 * The local watchlist stays the editor; entries mirror to the account so the
 * backend can push even when the app is closed. serverId on each local entry
 * links the two. */
/* Any signed-in account syncs watches now: free watches feed the weekly
 * digest email, Pro adds instant push. The server enforces free limits
 * (radius required, 250 mi cap, 5 watches). */
function canCloudSync() {
  const me = window.YSApi && YSApi.enabled() && YSApi.getMe();
  return !!me;
}

async function syncWatchToServer(entry) {
  if (!canCloudSync() || entry.serverId) return;
  try {
    const w = {
      make: entry.make || null, model: entry.model || null,
      yearMin: entry.yrMin || null, yearMax: entry.yrMax || null,
      driveFilter: entry.driveFilter || '', trimFilter: entry.trimFilter || '',
    };
    if (entry.radiusMi && entry.lat != null && entry.lng != null) {
      // Explicit per-watch radius, chosen when the watch was created.
      w.lat = entry.lat; w.lng = entry.lng; w.radiusMi = entry.radiusMi;
    } else if (!('radiusMi' in entry) && ownCenter()) {
      // Legacy watches (pre radius picker): scope to the current search area,
      // matching the old behavior. New "Anywhere" watches send no center.
      // The visitor's own place only, never a guess or a link's place.
      const c = ownCenter();
      w.lat = c.lat; w.lng = c.lng;
      w.radiusMi = effectiveRadiusMi() || 100;
    }
    const res = await YSApi.createWatch(w);
    entry.serverId = res.id;
    const list = loadWatchlist();
    const match = list.find(e => e.addedAt === entry.addedAt);
    if (match) { match.serverId = res.id; saveWatchlist(list); }
  } catch (e) { /* offline or lapsed Pro — retried on next auth change */ }
}

async function syncAllWatchesToServer() {
  if (!canCloudSync()) return;
  for (const entry of loadWatchlist()) await syncWatchToServer(entry);
}

async function updateCloudAlertsUi() {
  const panel = document.getElementById('cloud-alerts-panel');
  if (!panel) return;
  const apiMode = !IS_NATIVE && window.YSApi && YSApi.enabled();
  panel.style.display = apiMode ? '' : 'none';
  // Web visitors get pointed at the iOS app for real push; the native app
  // has its own APNs panel instead.
  const webPush = document.getElementById('appstore-alerts-panel');
  if (webPush) webPush.style.display = (apiMode || IS_NATIVE) ? 'none' : '';
  const nativeNote = document.getElementById('native-alerts-note');
  if (nativeNote) nativeNote.style.display = IS_NATIVE ? '' : 'none';
  if (!apiMode) return;
  const me = YSApi.getMe();
  const status = document.getElementById('cloud-alerts-status');
  const enableBtn = document.getElementById('cloud-push-enable');
  const testBtn = document.getElementById('cloud-push-test');
  if (!me) {
    status.textContent = 'Sign in (in the Pro sheet) to get alerts even when the app is closed.';
    enableBtn.style.display = 'none'; testBtn.style.display = 'none';
    return;
  }
  if (me.tier !== 'pro') {
    status.textContent = 'Your watches sync to your account — matches arrive in a weekly email digest. Instant push alerts are part of Pro.';
    enableBtn.style.display = 'none'; testBtn.style.display = 'none';
    return;
  }
  const on = await YSApi.pushEnabled();
  enableBtn.style.display = on ? 'none' : '';
  testBtn.style.display = on ? '' : 'none';
  status.textContent = on
    ? 'This device gets a push when a watched car hits a yard \u2014 even with the app closed.'
    : 'Watches sync to your account. Enable push on this device to get alerts with the app closed.';
}

function saveWatchlistFile() { /* watchlist lives in localStorage; nothing to write */ }

function requestNotifPermission() {
  if (!('Notification' in window)) {
    alert('Your browser does not support desktop notifications.');
    return;
  }
  Notification.requestPermission().then(perm => {
    const btn = document.getElementById('alert-notif-btn');
    if (perm === 'granted') {
      btn.textContent = 'Notifications Enabled';
      btn.style.background = 'var(--accent2)';
      btn.style.color = 'var(--bg)';
    } else {
      btn.textContent = 'Notifications Blocked';
      btn.style.background = 'var(--red)';
      btn.style.color = 'var(--bg)';
    }
  });
}

/* Once per widening of the matching rule. When watches start to match more
 * (2026-12-10: Ram trucks listed under Dodge, the 2011 Dakota under either
 * make, a "Ram" watch taking any Ram), cars already on the lots match
 * watches that never saw them, and they are not news. The first check after
 * the change marks matches that did not land this week as seen instead of
 * notifying one by one (a Ram "1500" watch near Caldwell, ID would have
 * fired 22 at once). Bump WATCH_RULE_VERSION with any change that makes
 * watches match more. Repeats until a pass over the whole scan has run.
 * Returns how many it marked. 2026-12-22: "<model> Sedan" watches read the
 * VIN's body style. */
const WATCH_RULE_VERSION = '2026-12-22';
const WATCH_RULE_SEED_KEY = 'jh_watch_rule_seeded';
function watchRuleSeed(results, alerted) {
  try { if (localStorage.getItem(WATCH_RULE_SEED_KEY) === WATCH_RULE_VERSION) return 0; } catch (e) { return 0; }
  let n = 0;
  for (const r of results) for (const v of r.hits) {
    if (isNewArrival(v)) continue;
    const key = `${v.id || v.vin || ''}:${v.year}:${v.make}:${v.model}`;
    if (!alerted[key]) { alerted[key] = new Date().toISOString(); n++; }
  }
  if (liveComplete) {
    try {
      localStorage.setItem(WATCH_RULE_SEED_KEY, WATCH_RULE_VERSION);
      localStorage.removeItem('jh_ram_brand_seeded');   // the first (Ram-only) pass of 2026-12-10
    } catch (e) { /* storage blocked */ }
  }
  return n;
}

function checkAndNotify() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (!liveLoaded) return;
  const results = getWatchlistHits();
  const alerted = loadAlerted();
  const seeded = watchRuleSeed(results, alerted);
  let newHits = 0;
  results.forEach(r => {
    r.hits.forEach(v => {
      const key = `${v.id || v.vin || ''}:${v.year}:${v.make}:${v.model}`;
      if (!alerted[key]) {
        alerted[key] = new Date().toISOString();
        newHits++;
        const label = [r.entry.make, r.entry.model].filter(Boolean).join(' ');
        new Notification('YardScout alert', {
          body: `${v.year} ${v.make} ${v.model} at ${v.location}${v.vin && String(v.vin).replace(/[^A-Z0-9]/gi, '').length === 17 ? ' · VIN ' + String(v.vin).trim() : ''}${v.hasMatch ? ' — has flagged parts' : ''}`,
          icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y="80" font-size="80">🔔</text></svg>',
          tag: key,
        });
      }
    });
  });
  if (newHits || seeded) saveAlerted(alerted);
  updateAlertsBadge();
}

function updateAlertsBadge() {
  const badge = document.getElementById('alerts-badge');
  const results = getWatchlistHits();
  const total = results.reduce((s, r) => s + r.hits.length, 0);
  badge.style.display = total > 0 ? '' : 'none';
  badge.textContent = total > 99 ? '99+' : total;
}

document.getElementById('alert-add-btn').addEventListener('click', addWatchItem);
document.getElementById('alert-notif-btn').addEventListener('click', requestNotifPermission);
// Native app: the web Notification API doesn't exist in the WKWebView — hide
// the dead button and swap the intro copy (no "browser notification" talk).
// Mobile Safari (outside an installed PWA) has no Notification API either:
// the button would only raise an alert() saying so. Hide it where it can't work.
if (IS_NATIVE || !('Notification' in window)) {
  document.getElementById('alert-notif-btn').style.display = 'none';
}
if (IS_NATIVE) {
  const intro = document.getElementById('alerts-intro-copy');
  if (intro) intro.innerHTML = 'Add vehicles you want to track &mdash; watching is free, '
    + 'no signup, no email. Free: <strong>one watch pushes within hours</strong> for cars '
    + 'within 50&nbsp;mi, the rest come in a <strong>weekly recap push</strong>. '
    + 'Pro pushes every watch within hours, at any distance.';
}

document.getElementById('alert-make').addEventListener('change', populateWatchModelOptions);
// "Anywhere" watches are the Pro tier of alerts — free radius tops out at 250 mi
// (mirrors the Live tab's distance cap). Snap back and pitch honestly.
document.getElementById('alert-radius').addEventListener('change', e => {
  if (!e.target.value && !isPro()) {
    e.target.value = '250';
    openUpgradeSheet('watch-anywhere');
  }
});
['alert-make', 'alert-yr-min', 'alert-yr-max'].forEach(id => {
  document.getElementById(id).addEventListener('keydown', e => {
    if (e.key === 'Enter') addWatchItem();
  });
});
/* Watch-model multi-select panel: open/close, search, toggle, clear. */
document.getElementById('alert-model-btn').addEventListener('click', e => {
  e.stopPropagation();
  const panel = document.getElementById('alert-model-panel');
  const opening = panel.style.display === 'none';
  panel.style.display = opening ? '' : 'none';
  if (opening) {
    const search = document.getElementById('alert-model-search');
    search.value = '';
    renderWatchModelList();
    if (matchMedia('(pointer: fine)').matches) search.focus();
  }
});
document.getElementById('alert-model-panel').addEventListener('click', e => e.stopPropagation());
document.addEventListener('click', () => {
  document.getElementById('alert-model-panel').style.display = 'none';
});
document.getElementById('alert-model-search').addEventListener('input', renderWatchModelList);
document.getElementById('alert-model-list').addEventListener('change', e => {
  const cb = e.target.closest('input[type="checkbox"]');
  if (!cb) return;
  if (cb.checked) watchSelectedModels.add(cb.dataset.model);
  else watchSelectedModels.delete(cb.dataset.model);
  updateWatchModelBtnLabel();
});
document.getElementById('alert-model-clear').addEventListener('click', () => {
  watchSelectedModels.clear();
  renderWatchModelList();
  updateWatchModelBtnLabel();
});
document.getElementById('alert-model-done').addEventListener('click', () => {
  document.getElementById('alert-model-panel').style.display = 'none';
});

(function initNotifBtn() {
  if ('Notification' in window && Notification.permission === 'granted') {
    const btn = document.getElementById('alert-notif-btn');
    btn.textContent = 'Notifications Enabled';
    btn.style.background = 'var(--accent2)';
    btn.style.color = 'var(--bg)';
  }
})();

/* ===== INIT ===== */
// The onboarding zip banner doesn't depend on inventory data — show it (or a
// shared-find suppression) immediately instead of after the ~37MB fetch.
applyShareHash();
updateZipBanner();
// Launched via an alert deep link (#alert=<id>[&scan=..&ac=..], what a web
// push opens): the Alerts tab with the car on top, and the first fetch past
// the caches (ALERT ARRIVAL). The hash goes once read.
const _bootAlert = alertInfoFromHash(location.hash);
if (_bootAlert.id) history.replaceState(null, '', location.pathname + location.search);
// An alert's scan this phone has not loaded yet (the app was closed before
// the list caught up): the first fetch goes past the caches for it, and the
// car waits on top of the Alerts tab.
const _bootPending = _bootAlert.id ? null : alertPendingLoad();
if (_bootPending && _bootPending.id) alertArrivalSet(_bootPending);
// A place for this visit (see A PLACE FOR THIS VISIT): #yard= or #near= from
// one of our pages; else, with no saved place, one /geo guess. Before the
// manifest loads, so a #yard= link finds its yard in the first yards table.
{
  const h = location.hash;
  if (parseYardHash(h) || parseNearHash(h)) {
    if (!parseCarsHash(h)) history.replaceState(null, '', location.pathname + location.search);
    startPlaceLink(h);
  } else if (!hasSavedPlace() && !(isPro() && localStorage.getItem('jh_zip_skipped') === '1')) {
    askGeoOnce();
  }
}
if (_bootAlert.id) openFromAlert(_bootAlert.id, _bootAlert);
else if (_bootPending) loadLiveInventory({ fresh: true, scan: _bootPending.scan });
else loadLiveInventory({});
// #cars=<make>|<model>|<years> opens the Cars tab with those filters (see
// CAR SEARCH); they apply once a location and its inventory are in.
{
  const c = parseCarsHash(location.hash);
  if (c) { history.replaceState(null, '', location.pathname + location.search); startCarsIntent(c); }
}
updateZipBanner();
// #tab=<name> opens a tab directly (share pages link to #tab=alerts).
// #watch=<make>|<model>|<years> opens Alerts with that watch one tap away;
// #tab=alerts from one of our own car / make pages does the same from the
// referrer (see A WATCH FROM A SHARE PAGE).
{
  const w = parseWatchHash(location.hash);
  const t = w ? 'alerts' : (location.hash.match(/#tab=([a-z]+)/) || [])[1];
  const el = t && document.querySelector(`.tab[data-tab="${t}"]`);
  if (el) { el.click(); history.replaceState(null, '', location.pathname + location.search); }
  if (el && t === 'alerts') startWatchIntent(w);
  handleRecapHash();
  handleFalertHash();
}

// Offline + instant-launch cache. Needs a secure context (HTTPS or localhost) —
// silently skipped when served over plain LAN IP, active once on GitHub Pages.
if (!IS_NATIVE && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // Web-push tap while the app is already open: sw.js focuses this window
  // and posts the alert url (navigating would reload the whole app).
  navigator.serviceWorker.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.type !== 'open-alert' || !d.url) return;
    // The worker passes the push's scan and cars on too (since jh-v227).
    const info = alertInfoFrom({ url: d.url, scan: d.scan, cars: d.cars });
    openFromAlert(info.id, info);
  });
}

/* ===== NATIVE APP PROMO =====
 * Replaces the old add-to-home-screen hint now that the native apps are live.
 * Mobile-browser visitors get a one-time, dismissible pointer at the store
 * for their platform (App Store / Google Play). Never shown in the native
 * shells (IS_NATIVE — the same bundle ships into them via native/stage.sh),
 * in an installed PWA (standalone display-mode), or on desktop. iOS Safari
 * additionally gets the system Smart App Banner via the apple-itunes-app
 * meta tag in index.html; Android Chrome gets the native Play-install offer
 * via related_applications in manifest.webmanifest.
 * Test hook: ?appbanner=ios|android forces the platform for QA. */
/* The banner waits (CARS FEED item 10, 2026-11-16). On a visitor's first
 * day it does not show on the zip card or over the first screen of cars: it
 * appears once they have scrolled past the third row of tiles, or 30 s after
 * the list first rendered, whichever is first. Later days: at once, as
 * before, except where the Cars app card will be in the list (2026-11-30: a
 * phone with a saved place, not Pro): then it waits as on the first day, so
 * it does not show while the cars load and vanish when the card is seen
 * (appPromoHold). Dismissed stays dismissed; it still steps aside for the
 * watch toast. The first day is kept in this browser (ys_first_day). */
let _promoWait = null;   // { platform, timer, onScroll } while waiting
let _promoForced = false;   // ?appbanner= (QA): the banner as is, the app card does not hold it
const PROMO_WAIT_MS = 30000;
function promoFirstDay() {
  try {
    const today = new Date().toDateString();
    const first = localStorage.getItem('ys_first_day');
    if (!first) { localStorage.setItem('ys_first_day', today); return true; }
    return first === today;
  } catch (e) { return true; }
}
(function appPromo() {
  if (IS_NATIVE) return; // already inside the native app — never promote
  const qs = new URLSearchParams(location.search).get('appbanner');
  const forced = (qs === 'ios' || qs === 'android') ? qs : null;
  _promoForced = !!forced;
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const platform = forced || WEB_STORE;
  if (!platform) return; // desktop: unchanged
  if (!forced && (standalone || localStorage.getItem('ys_app_promo') === '1')) return;
  // A "not now" to the Cars app card in the last 14 days holds the banner too
  // (GET THE APP AFTER THE FIRST CARS): one clock for both asks.
  if (!forced && appCardQuietNow()) return;
  // Shown from the FIRST visit (2026-10-28): Apple's Smart App Banner is
  // hidden for good once swiped away and never appears outside Safari, so
  // this is the one pointer a phone visitor reliably sees. Dismiss sticks.
  try { localStorage.setItem('jh_visits', String(parseInt(localStorage.getItem('jh_visits') || '0', 10) + 1)); } catch (e) { /* private mode */ }
  if (promoFirstDay() || (!forced && appCardExpected())) { _promoWait = { platform, timer: null, onScroll: null }; return; }
  showAppPromo(platform);
})();
/* The Cars app card will be in this visit's list (appCardWanted, as far as
 * it can be known before the place and the cars are in). */
function appCardExpected() {
  try { return !!_appCardPlatform && hasSavedPlace() && !isPro(); } catch (e) { return false; }
}
/* renderLive calls this once tiles are on screen: the 30 s clock and the
 * scroll watch start with the list, not with the zip card. */
function appPromoListRendered() {
  if (!_promoWait || _promoWait.timer) return;
  _promoWait.timer = setTimeout(appPromoRelease, PROMO_WAIT_MS);
  _promoWait.onScroll = () => { if (promoThirdRowPassed()) appPromoRelease(); };
  window.addEventListener('scroll', _promoWait.onScroll, { passive: true });
}
function promoThirdRowPassed() {
  const grid = document.getElementById('live-grid');
  if (!grid || !grid.getClientRects().length) return false;   // Cars tab not shown
  const tiles = grid.querySelectorAll(':scope > .car-tile');
  if (!tiles.length) return false;
  const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  return tiles[Math.min(tiles.length, 3 * cols) - 1].getBoundingClientRect().bottom < 0;
}
function appPromoRelease() {
  const w = _promoWait;
  if (!w) return;
  _promoWait = null;
  clearTimeout(w.timer);
  if (w.onScroll) window.removeEventListener('scroll', w.onScroll);
  showAppPromo(w.platform);
  // A watch toast is up in the same spot: wait behind it (its hide brings this back).
  const t = document.getElementById('watch-toast'), promo = document.getElementById('app-promo');
  if (t && t.classList.contains('show') && promo) { promo.style.display = 'none'; _promoStepAside = true; }
}
function showAppPromo(platform) {
  const el = document.getElementById('app-promo');
  if (!el) return;
  const link = document.getElementById('app-promo-link');
  const st = storeLink(platform);
  link.href = st.url;
  link.textContent = 'Get the app';
  link.setAttribute('aria-label', 'Get the app on ' + st.name);
  document.querySelector('#app-promo .app-promo-text strong').textContent = 'YardScout for ' + st.device;
  el.style.display = '';
  const x = document.getElementById('app-promo-close');
  if (!x.__wired) {
    x.__wired = true;
    x.addEventListener('click', () => {
      localStorage.setItem('ys_app_promo', '1');
      el.style.display = 'none';
      appCardNotNow();   // and no Cars app card for 14 days
      const card = document.getElementById('app-card');
      if (card) { if (_appCardIO) _appCardIO.disconnect(); card.remove(); }
    });
  }
}
/* The Cars app card took this visit's ask (in view, used or dismissed): a
 * banner waiting for the third row stands down, and a banner on screen goes,
 * for this visit only (its own ✕ is what keeps it away for good). */
function appPromoHold() {
  if (_promoForced) return;
  const w = _promoWait;
  if (w) {
    _promoWait = null;
    clearTimeout(w.timer);
    if (w.onScroll) window.removeEventListener('scroll', w.onScroll);
  }
  _promoStepAside = false;   // a watch toast closing must not bring it back
  const promo = document.getElementById('app-promo');
  if (promo) promo.style.display = 'none';
}

/* ===== STORE BADGES (header + footer) =====
 * Persistent, quiet store presence to complement the mobile-only promo above:
 * official Apple / Google Play badges right-aligned in the header on
 * desktop/tablet widths (>=768px — CSS keeps phones on the banner alone) and
 * a standard-size pair in the footer by Privacy/Terms at every width.
 * Gating mirrors appPromo: never inside the native shells (IS_NATIVE);
 * installed PWAs get footer badges but no header push; and while the mobile
 * promo banner is showing, the banner stays the only above-the-fold promo —
 * header badges wait until it's been dismissed. */
(function storeBadges() {
  if (IS_NATIVE) return; // never promote the store from inside the store build
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  document.body.classList.add('has-store-badges'); // footer pair: all web contexts
  const promo = document.getElementById('app-promo');
  // A banner waiting for the visitor to scroll (CARS FEED item 10) counts as showing.
  const promoShowing = (!!promo && promo.style.display !== 'none') || !!_promoWait;
  if (!standalone && !promoShowing) document.body.classList.add('has-header-badges');
})();

/* ===== ACCOUNT / API SESSION (active only in API mode — see api.js) =====
 * When the backend session reports a paid tier, the jh_pro gate is driven by
 * the ACCOUNT — and once inventory loads through the API, the server refuses
 * value data to free sessions anyway, so the client gate stops being the
 * enforcement and becomes presentation. */
if (window.YSApi) {
  YSApi.init({
    onAuthChange(me) {
      const paid = !!(me && me.tier && me.tier !== 'free');
      if (paid) {
        localStorage.setItem('jh_pro', '1');
        localStorage.setItem('jh_pro_source', 'account');
      } else if (localStorage.getItem('jh_pro_source') === 'account') {
        // Only claw back Pro that an account granted — never the dev toggle.
        localStorage.removeItem('jh_pro');
        localStorage.removeItem('jh_pro_source');
      }
      applyProGates();
      if (liveLoaded) renderLive();
      // Cloud alerts: mirror local watches to the account + refresh panel state.
      syncAllWatchesToServer();
      updateCloudAlertsUi();
    },
  });
  updateCloudAlertsUi();
  const pushEnableBtn = document.getElementById('cloud-push-enable');
  if (pushEnableBtn) pushEnableBtn.addEventListener('click', async () => {
    pushEnableBtn.disabled = true;
    const status = document.getElementById('cloud-alerts-status');
    try {
      await YSApi.enablePush();
      track('push-enabled');
      await updateCloudAlertsUi();
    } catch (e) {
      status.textContent = e.message || 'Could not enable push.';
    } finally {
      pushEnableBtn.disabled = false;
    }
  });
  const pushTestBtn = document.getElementById('cloud-push-test');
  if (pushTestBtn) pushTestBtn.addEventListener('click', async () => {
    pushTestBtn.disabled = true;
    const status = document.getElementById('cloud-alerts-status');
    try {
      const r = await YSApi.testPush();
      status.textContent = `Test sent to ${r.sent} device${r.sent === 1 ? '' : 's'} — you should feel a buzz.`;
    } catch (e) {
      status.textContent = e.message || 'Test failed.';
    } finally {
      pushTestBtn.disabled = false;
    }
  });
  // "Continue to payment" starts Stripe Checkout for whichever plan card is
  // selected. Not signed in yet → the sheet's sign-in form is right above.
  const co = document.getElementById('account-checkout');
  if (co) co.addEventListener('click', async () => {
    track('checkout-start/' + selectedPlan);
    co.disabled = true;
    try {
      await YSApi.checkout(selectedPlan);
    } catch (e) {
      YSApi.setStatus(e.code === 401
        ? 'Sign in first (link above) — your purchase needs an account to stick to.'
        : (e.message || 'Could not start checkout.'), true);
    } finally {
      co.disabled = false;
    }
  });
}

/* ===== NATIVE (iOS + Android): store IAP + push alerts (iOS only) =====
 * Everything below is inert on the web (IS_NATIVE false).
 *
 * IAP: both platforms expose the SAME Capacitor plugin surface as
 * window.Capacitor.Plugins.Purchases — StoreKit 2 on iOS
 * (ios/App/App/PurchasesPlugin.swift), Google Play Billing on Android
 * (android/app/src/main/java/com/benvuolo/yardscout/PurchasesPlugin.java).
 * The store is the account — subscribe with Face ID / Play auth, restore on
 * any device, no signup. The upgrade sheet shows a real Subscribe button
 * whenever the store product loads (so a build without store-console config
 * degrades to a "can't reach the store" status automatically).
 *
 * Push: official @capacitor/push-notifications plugin + the Worker's
 * anonymous device model (/v1/device/register). Free = weekly recap push
 * plus one instant watch within 50 mi (FREE INSTANT ALERT below), Pro =
 * instant on every watch. Watches mirror to the server on every change. The plugin's
 * 'registration' event hands back an APNs token on iOS and an FCM token on
 * Android — the only platform difference below is which field carries it. */

const NATIVE_API_BASE = 'https://yardscout-api.yardscout.workers.dev';
// Same product id on both stores: App Store subscription + Play subscription.
const IAP_PRODUCT_ID = 'yardscout_pro_monthly';
const STORE_NAME = IS_ANDROID ? 'Google Play' : 'the App Store';
const STORE_ACCOUNT = IS_ANDROID ? 'Google account' : 'Apple account';

/* Online price line for a part. Live eBay band (src 'ebay', from
 * scraper/ebay_prices.py: middle half of fitment-matched USED asking prices)
 * or the curated typical range — labelled honestly either way. */
/* eBay "sold" search for this exact part on this car: the user opens eBay
 * and sees real sold prices in one tap. A plain link (no API, nothing
 * fetched by us); it's also the honest companion to a curated range. */
function ebaySoldSearchUrl(v, p) {
  const part = String(p.name || '')
    .replace(/\([^)]*\)/g, ' ')                 // "(clear, non-hazed)"
    .split(/\s+[\u2014\u2013-]{1,2}\s+|:\s+/)[0] // "— note" / "Label: detail"
    .replace(/[/+&]/g, ' ')
    .replace(/\b(oem|complete|set|pair|factory|assembly|match part #|verify part number|test before listing|clutch spins free|works, knobs intact|spin-test at yard)\b/gi, ' ')
    .replace(/\s{2,}/g, ' ').trim();
  const q = [v && v.year, v && v.make, v && v.model, part].filter(Boolean).join(' ');
  return 'https://www.ebay.com/sch/i.html?_nkw=' + encodeURIComponent(q) + '&LH_Sold=1&LH_Complete=1&LH_ItemCondition=3000';
}
/* Part finder yard price. perEach (wheels): yards price wheels by size
 * ("WHEEL ALUM UNDER 16\"" / "OVER 16\""), and the donor's size is unknown,
 * so when the list has several matching rows at different prices the line
 * shows the whole per-wheel range with the cheapest and dearest row names,
 * never only the cheapest tier. */
function pfYardPriceHtml(quote, location, variants) {
  const dim = 'font-weight:400;color:var(--text-dim);';
  const core = q => q.core > 0 ? ` <span style="${dim}">+ $${q.core.toFixed(2)} core</span>` : '';
  if (!pfCat.perEach) {
    return `<span class="pf-yard-price" title="${escapeHtml(quote.part)} — from the yard’s own published price list">Yard: $${quote.price.toFixed(2)}${core(quote)}</span>`;
  }
  let hi = quote;
  for (const r of (yardPriceList(location) || [])) {
    const pl = r.part.toLowerCase();
    const hit = variants.flat().some(tv => tv.charAt(0) === '=' ? pl.trim() === tv.slice(1) : pl.includes(tv));
    if (hit && r.price > hi.price) hi = r;
  }
  const names = hi === quote ? escapeHtml(quote.part) : `${escapeHtml(quote.part)} … ${escapeHtml(hi.part)}`;
  const amount = hi === quote ? `$${quote.price.toFixed(2)} each` : `$${quote.price.toFixed(2)}–$${hi.price.toFixed(2)} each by size`;
  return `<span class="pf-yard-price" title="${names} — from the yard’s own published price list">Yard: ${amount} <span class="pf-price-row" style="${dim}">(${names})</span>${core(quote)}</span>`;
}
/* unit: ' for a set of 4' where the yard price is per piece (wheels) */
function onlinePriceHtml(p, cls, v, unit = '') {
  if (!p || p.low == null) return '';
  const range = `~${formatPrice(p.low)}&ndash;${formatPrice(p.high)}${unit}`;
  const link = v ? ` <a class="ebay-sold-link" href="${ebaySoldSearchUrl(v, p)}" target="_blank" rel="noopener" title="Open eBay\u2019s sold listings for this part on this car">sold prices \u2197</a>` : '';
  if (p.src === 'ebay-sold') {
    const n = p.n ? `${p.n} used ones` : 'used ones';
    return `<span class="${cls}" title="What ${n} that fit this car actually sold for on eBay in the last 90 days (middle half of the range). Refreshed weekly.">Sold on eBay: ${range}</span>${link}`;
  }
  if (p.src === 'ebay') {
    const n = p.n ? `${p.n} used listings` : 'used listings';
    return `<span class="${cls}" title="Asking prices of ${n} on eBay right now that fit this car (middle half of the range). Refreshed weekly; not a sale price.">On eBay now: ${range}</span>${link}`;
  }
  return `<span class="${cls}" title="Typical range this used part lists for online. A curated estimate, not a live quote.">Typical online: ${range}</span>${link}`;
}
function nativePlugin(name) {
  return (IS_NATIVE && window.Capacitor && window.Capacitor.Plugins
    && window.Capacitor.Plugins[name]) || null;
}

function deviceId() {
  let id = localStorage.getItem('ys_device_id');
  if (!id) { id = crypto.randomUUID(); localStorage.setItem('ys_device_id', id); }
  return id;
}

/* Mirror local watches to the Worker keyed by device id + push token
 * (APNs on iOS, FCM on Android). 'ys_apns_token' is the legacy iOS
 * storage key — kept as a read fallback so existing installs don't
 * re-prompt; new writes land in 'ys_push_token'. */
function storedPushToken() {
  return localStorage.getItem('ys_push_token') || localStorage.getItem('ys_apns_token');
}

async function syncDeviceRegistration(freshToken) {
  if (!IS_NATIVE || !NATIVE_API_BASE) return;
  const token = freshToken || storedPushToken();
  if (!token) return;   // nothing to sync until push is enabled
  try {
    const instIdx = instantWatchIndex(loadWatchlist());
    const body = {
      deviceId: deviceId(),
      platform: IS_ANDROID ? 'android' : 'ios',
      tier: isPro() ? 'pro' : 'free',
      watches: deviceSyncWatches().map((w, i) => ({
        // Free instant alert: exactly one entry carries instant:true (none
        // for Pro). Same order as loadWatchlist, so the index lines up.
        ...(i === instIdx ? { instant: true } : {}),
        make: w.make, model: w.model, yearMin: w.yrMin, yearMax: w.yrMax,
        // Rounded to ~1 km: the Worker only needs a radius centre, never
        // the exact GPS fix — and the privacy policy promises as much.
        lat: w.lat == null ? w.lat : Math.round(w.lat * 100) / 100,
        lng: w.lng == null ? w.lng : Math.round(w.lng * 100) / 100,
        radiusMi: w.radiusMi,
        driveFilter: w.driveFilter || '', trimFilter: w.trimFilter || '',
      })),
      // Saved cars (yard-visit list) for Pro "gone" / "leaving soon" pushes.
      saved: savedSyncPayload(),
    };
    body[IS_ANDROID ? 'fcmToken' : 'apnsToken'] = token;
    await fetch(NATIVE_API_BASE + '/v1/device/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (e) { /* re-synced on next change/launch */ }
}

/* Watches as the alert backend should get them. Free watches must have a
 * centre and radius (nationwide is Pro) or the backend drops them without a
 * word — legacy watches (pre radius picker) and "Anywhere" watches kept
 * after Pro lapses have none. Those follow the current zip at the free
 * radius cap, the same rule web sync uses for legacy watches. */
function deviceSyncWatches() {
  const list = loadWatchlist();
  if (isPro()) return list;
  return list.map(w => {
    if (w.lat != null && w.lng != null && w.radiusMi) return w;
    const c = ownCenter();   // never a guess or a link's place
    if (!c) return w;
    return { ...w, lat: c.lat, lng: c.lng,
      radiusMi: Math.min(w.radiusMi || FREE_MAX_RADIUS_MI, FREE_MAX_RADIUS_MI) };
  }).slice(0, FREE_WATCH_LIMIT);
}

/* ===== FREE INSTANT ALERT (apps only, owner 2026-11-16) =====
 * A free app install gets ONE watch that pushes within hours, for cars set
 * out within FREE_INSTANT_RADIUS_MI of its centre (or its own radius when
 * that is smaller); every other watch, and cars farther out, stay on the
 * Monday recap. Default: the first watch, so a new user has it with no
 * setup; one tap in Alerts moves it. The choice is the chosen watch's
 * addedAt in its own key: stored watches are never edited for it. The
 * server keeps one flagged watch per install and one install per push
 * token (backend/src/devices.js), so it is one per phone. Web and Pro: none. */
const FREE_INSTANT_RADIUS_MI = 50;        // mirrors backend/src/devices.js
const INSTANT_WATCH_KEY = 'ys_instant_watch';
function freeInstantOn() { return IS_NATIVE && !isPro(); }
/** Index of the instant watch in `list`, or -1 (web, Pro, no watches). Only
 * the first FREE_WATCH_LIMIT watches alert at all, so only they qualify. */
function instantWatchIndex(list) {
  if (!freeInstantOn() || !list || !list.length) return -1;
  let key = null;
  try { key = localStorage.getItem(INSTANT_WATCH_KEY); } catch (e) { key = null; }
  const n = Math.min(list.length, FREE_WATCH_LIMIT);
  if (key) for (let i = 0; i < n; i++) if (list[i].addedAt === key) return i;
  return 0;
}
/** Miles the instant push covers for this watch (legacy watches with no
 * radius follow the zip at the free cap, so they get the full 50). */
function instantRadiusMi(e) {
  return Math.min((e && e.radiusMi) || FREE_INSTANT_RADIUS_MI, FREE_INSTANT_RADIUS_MI);
}
/** True when the instant watch would push this car: it matches the watch and
 * sits within instantRadiusMi of the centre the server gets (the watch's own,
 * else the zip, as deviceSyncWatches sends it). */
function inInstantScope(e, v) {
  if (!e || !v || !watchlistMatches(e, v)) return false;
  const c = (e.lat != null && e.lng != null) ? e : ownCenter();
  if (!c || v.lat == null || v.lng == null) return false;
  return haversineMiles(c.lat, c.lng, v.lat, v.lng) <= instantRadiusMi(e);
}
/** One tap in Alerts: make watch i the instant one. A watch without addedAt
 * (very old) can only be chosen when it is first (= the default). */
function setInstantWatch(i) {
  const list = loadWatchlist();
  const e = list[i];
  if (!freeInstantOn() || !e || i >= FREE_WATCH_LIMIT) return;
  try {
    if (e.addedAt) localStorage.setItem(INSTANT_WATCH_KEY, e.addedAt);
    else if (i === 0) localStorage.removeItem(INSTANT_WATCH_KEY);
    else return;
  } catch (err) { return; }
  renderAlerts();
  syncDeviceRegistration();
}
window.setInstantWatch = setInstantWatch;

/* ===== UPDATE CHECK (native, 2026-10-29) =====
 * Owner: friends had to find YardScout in the store again to update. The
 * app compares its own version (Capacitor App.getInfo) with
 * /v1/app-version (backend/src/app_version.js):
 *   below `min`     → a blocking "Update required" screen (the owner sets
 *                     min in docs/app-version.json; empty = none)
 *   below `latest`  → a dismissible "Update available" card, once per version
 * Both buttons open YardScout's own store page. Checked shortly after launch
 * and whenever the app comes back to the foreground (throttled). */
function versionCmp(a, b) {
  const pa = String(a || '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}
function storeName() { return IS_ANDROID ? 'Google Play' : 'the App Store'; }
function showUpdateRequired(info) {
  let el = document.getElementById('update-required');
  if (!el) {
    el = document.createElement('div');
    el.id = 'update-required';
    el.className = 'update-required';
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);
  }
  el.innerHTML = `<div class="update-required-card">
      <div class="update-required-mark">${ICON.bell}</div>
      <h2>Update YardScout</h2>
      <p>${info.message ? escapeHtml(info.message) : 'This version is out of date. Update to keep getting accurate yard inventory and alerts.'}</p>
      <a class="btn btn-primary" href="${escapeHtml(info.storeUrl)}" target="_blank" rel="noopener" onclick="track('update-required-tap')">Update in ${storeName()}</a>
    </div>`;
  el.style.display = '';
  track('update-required-shown');
}
function hideUpdateRequired() {
  const el = document.getElementById('update-required');
  if (el) el.style.display = 'none';
}
function showUpdateAvailable(info) {
  if (document.getElementById('update-toast')) return;
  const el = document.createElement('div');
  el.id = 'update-toast';
  el.className = 'watch-toast update-toast show';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="watch-toast-head">${ICON.bell}<span><strong>YardScout ${escapeHtml(info.latest)}</strong> is out</span>
      <button type="button" class="watch-toast-x" data-act="close" aria-label="Not now">&times;</button></div>
    <div class="watch-toast-next"><span>Update for the latest fixes and features.</span>
      <a class="btn btn-primary btn-sm" data-act="update" href="${escapeHtml(info.storeUrl)}" target="_blank" rel="noopener">Update</a></div>`;
  el.onclick = (e) => {
    const act = e.target.closest('[data-act]');
    if (!act) return;
    if (act.dataset.act === 'update') track('update-tap');
    // Either way, don't ask again for this version.
    try { localStorage.setItem('ys_update_dismissed', info.latest); } catch (err) { /* private mode */ }
    el.remove();
  };
  document.body.appendChild(el);
  track('update-shown');
}
(function nativeUpdateCheck() {
  if (!IS_NATIVE || !NATIVE_API_BASE) return;
  const AppP = nativePlugin('App');
  if (!AppP || typeof AppP.getInfo !== 'function') return;
  const platform = IS_ANDROID ? 'android' : 'ios';
  let lastCheck = 0, blocked = false;
  async function check() {
    // While blocked, re-check on every return (the owner may lower min);
    // otherwise at most every 30 minutes.
    if (!blocked && Date.now() - lastCheck < 30 * 60_000) return;
    lastCheck = Date.now();
    let mine, info;
    try { mine = (await AppP.getInfo()).version; } catch (e) { return; }
    try {
      const r = await fetch(`${NATIVE_API_BASE}/v1/app-version?platform=${platform}`);
      if (!r.ok) return;
      info = await r.json();
    } catch (e) { return; }   // offline: never block on a failed check
    if (!mine || !info) return;
    if (info.min && versionCmp(mine, info.min) < 0) { blocked = true; showUpdateRequired(info); return; }
    if (blocked) { blocked = false; hideUpdateRequired(); }
    let dismissed = null;
    try { dismissed = localStorage.getItem('ys_update_dismissed'); } catch (e) { /* private mode */ }
    if (info.latest && versionCmp(mine, info.latest) < 0 && dismissed !== info.latest) showUpdateAvailable(info);
  }
  setTimeout(check, 4000);
  try { AppP.addListener('appStateChange', (st) => { if (st && st.isActive) check(); }); } catch (e) { /* older shell */ }
})();

/* ===== IN-APP RATING PROMPT (1.12.11) =====
 * Apple's and Google's one-tap rating sheet, shown inside the app. We ask
 * only after a real win and only on native; the stores apply their own
 * quota on top (Apple: 3 per year), so a request is not a guaranteed sheet.
 *   - 'alert-car'  the person opened a car from a watch alert and it's there
 *   - 'third-day'  the app was opened on a third distinct day
 * Never on launch itself, never within 10 minutes of the paywall, never
 * while a required-update screen is up, and at most once every 120 days.
 * All state is local to the phone; the only thing sent is the funnel
 * event 'review-prompt/<reason>' so the daily email can show how often
 * it fires. */
const REVIEW_MIN_GAP_MS = 120 * 86400_000;
const REVIEW_PAYWALL_GAP_MS = 10 * 60_000;
function reviewPromptDue(askedAt, lastPaywall, now) {
  if (askedAt && now - askedAt < REVIEW_MIN_GAP_MS) return false;
  if (lastPaywall && now - lastPaywall < REVIEW_PAYWALL_GAP_MS) return false;
  return true;
}
function maybeAskForReview(reason) {
  const R = nativePlugin('Review');
  if (!R || typeof R.requestReview !== 'function') return;
  let askedAt = 0;
  try { askedAt = Number(localStorage.getItem('ys_review_asked_at')) || 0; } catch (e) { /* private mode */ }
  if (!reviewPromptDue(askedAt, lastPaywallAt, Date.now())) return;
  if (document.querySelector('.update-required')) return;
  // Let the screen settle on the thing they came for before the sheet.
  setTimeout(() => {
    if (document.querySelector('.update-required') || document.querySelector('#upgrade-sheet.open, #saved-sheet.open')) return;
    try { localStorage.setItem('ys_review_asked_at', String(Date.now())); } catch (e) { /* private mode */ }
    sendEvent('review-prompt/' + reason);
    Promise.resolve(R.requestReview()).catch(() => {});
  }, 1500);
}
(function reviewOnThirdDay() {
  if (!IS_NATIVE) return;
  const AppP = nativePlugin('App');
  function noteOpen() {
    let days = [];
    try { days = JSON.parse(localStorage.getItem('ys_open_days') || '[]'); } catch (e) { days = []; }
    const today = new Date().toISOString().slice(0, 10);
    if (!Array.isArray(days)) days = [];
    if (days.includes(today)) return;
    days = days.concat(today).slice(-10);
    try { localStorage.setItem('ys_open_days', JSON.stringify(days)); } catch (e) { /* private mode */ }
    // Third distinct day, and only after they've used it a little this time.
    if (days.length === 3) setTimeout(() => maybeAskForReview('third-day'), 45_000);
  }
  noteOpen();
  if (AppP) { try { AppP.addListener('appStateChange', (st) => { if (st && st.isActive) noteOpen(); }); } catch (e) { /* older shell */ } }
})();

/* ---- push enable flow (native Alerts tab) ---- */
(function nativePushInit() {
  if (!IS_NATIVE) return;
  const btn = document.getElementById('native-push-enable');
  const status = document.getElementById('native-push-status');
  const PN = nativePlugin('PushNotifications');
  if (!btn) return;
  if (!PN || !NATIVE_API_BASE) {
    // Plugin missing or backend not deployed yet — honest "coming soon".
    btn.style.display = 'none';
    if (status) status.textContent = 'Push alerts are coming in the next update — watches still light up in-app.';
    return;
  }

  PN.addListener('registration', async (t) => {
    // iOS fires this only after register(); Android ALSO fires it at app
    // start (FCM mints tokens eagerly via onNewToken) — before the user
    // asked for anything. Only treat it as "push is on" when the user
    // explicitly enabled alerts AND the OS display permission is granted
    // (Android 13+ POST_NOTIFICATIONS; silently-dropped pushes are worse
    // than no pushes).
    const wanted = localStorage.getItem('ys_push_on') === '1'
      || localStorage.getItem('ys_push_intent') === '1';
    if (!wanted) return;
    let perm = { receive: 'granted' };
    try { perm = await PN.checkPermissions(); } catch (e) { /* assume ok */ }
    if (perm.receive !== 'granted') return;
    localStorage.setItem('ys_push_token', t.value);
    localStorage.setItem('ys_push_on', '1');
    localStorage.removeItem('ys_push_intent');
    await syncDeviceRegistration(t.value);
    btn.style.display = 'none';
    if (status) status.textContent = isPro()
      ? 'Push is on — you\u2019ll hear within hours of a watched car landing.'
      : 'Push is on — your instant alert pushes within hours; the rest come in your Monday recap.';
  });
  PN.addListener('registrationError', (e) => {
    if (status) status.textContent = 'Could not register for push — try again later.';
    console.log('push registration error', e);
  });
  PN.addListener('pushNotificationActionPerformed', (action) => {
    // Notification tap. New payloads carry url:'/#alert=<vehicleId>' — a
    // top-level key in the APNs JSON, data.url in FCM; the plugin surfaces
    // both as notification.data.url (iOS: full userInfo; Android: intent
    // extras, warm AND cold start — BridgeActivity replays the launch
    // intent). Since 2026-12-01 they also carry scan + cars (APNs: top-level
    // keys; FCM: data strings, cars as JSON text): openFromAlert lands on the
    // Alerts tab with the car on top, fetches that scan past the caches, and
    // shows the car from the push until the list has it (ALERT ARRIVAL).
    // Old payloads without a url land on the Alerts tab as before.
    const data = (action && action.notification && action.notification.data) || {};
    const info = alertInfoFrom(data);
    openFromAlert(info.id, info);
  });
  // A push that arrives while the app is open: from 1.13.5 the phone shows
  // it as a banner too (capacitor.config.json presentationOptions; before,
  // none showed). Either way the car waits on top of the Alerts tab and the
  // list catches up once (alertReceivedInApp). The person is not moved; a tap
  // on the banner opens it like any alert (pushNotificationActionPerformed).
  PN.addListener('pushNotificationReceived', (n) => {
    try { alertReceivedInApp(alertInfoFrom((n && n.data) || {})); } catch (e) { /* never break the app */ }
  });

  // Permission is requested HERE, on the user's explicit "enable alerts" tap —
  // never at app open. On Android 13+ requestPermissions() surfaces the
  // POST_NOTIFICATIONS runtime prompt; on iOS it's the APNs dialog.
  btn.addEventListener('click', async () => {
    localStorage.setItem('ys_push_intent', '1');   // registration listener checks this
    try {
      let perm = await PN.checkPermissions();
      if (perm.receive !== 'granted') perm = await PN.requestPermissions();
      if (perm.receive !== 'granted') {
        localStorage.removeItem('ys_push_intent');
        track('native-push-refused');   // not a funnel counter
        if (status) status.textContent = 'Notifications are off for YardScout in '
          + (IS_ANDROID ? 'Android' : 'iOS') + ' Settings.';
        return;
      }
      // "Alerts turned on" counts a granted permission, not the tap: a
      // refusal at the system prompt used to count too (2026-11-12).
      track('native-push-enable');
      buzz('win');
      await PN.register();
    } catch (e) {
      if (status) status.textContent = 'Push setup failed — try again later.';
    }
  });

  // Already enabled previously: refresh the token + mirror watches silently —
  // but re-verify the display permission first (revocable in OS settings,
  // and pre-fix Android builds could set ys_push_on without it).
  if (localStorage.getItem('ys_push_on') === '1') {
    (async () => {
      try {
        const perm = await PN.checkPermissions();
        if (perm.receive !== 'granted') {
          localStorage.removeItem('ys_push_on');   // button stays visible
          return;
        }
        btn.style.display = 'none';
        if (status) status.textContent = 'Push alerts are on for this device.';
        await PN.register();
      } catch (e) { /* retried next launch */ }
    })();
  }
})();

/* ---- IAP: entitlement on launch + upgrade sheet flow ---- */
// The store product as the Pro sheet last loaded it (trial length for the
// "free trial until" line after an Android purchase, which carries no date).
let lastIapProduct = null;
/* When this device's free trial ends (ms), from the store (iOS isEntitled /
 * purchase: expires), Stripe (checkout-session / status: trialEndsAt) or, on
 * Android, the purchase time + the offer's days. Display and re-check timing
 * only: Pro itself is always the store's or the server's answer. */
const TRIAL_END_KEY = 'ys_trial_end';
function trialEndAt() {
  try { const n = Number(localStorage.getItem(TRIAL_END_KEY) || 0); return n > 0 ? n : 0; } catch (e) { return 0; }
}
function setTrialEnd(ms) {
  try { if (ms > 0) localStorage.setItem(TRIAL_END_KEY, String(Math.round(ms))); else localStorage.removeItem(TRIAL_END_KEY); } catch (e) { /* private mode */ }
}
/* The Pro state's one line about a running free trial ('' when none):
 * the end date and how to cancel on this platform. Pure (tested). */
function proTrialLine(endMs, nowMs, where) {
  if (!endMs || endMs <= nowMs) return '';
  const d = new Date(endMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (where === 'ios') return `Free trial until ${d}. To avoid being charged, cancel in iOS Settings → Subscriptions at least 24 hours before then.`;
  if (where === 'android') return `Free trial until ${d}. Cancel in Play Store → Subscriptions before then and you won’t be charged.`;
  return `Free trial until ${d}. Cancel before then with Manage billing and you won’t be charged.`;
}
function grantNativePro() {
  localStorage.setItem('jh_pro', '1');
  localStorage.setItem('jh_pro_source', 'iap');
  applyProGates();
  if (typeof liveLoaded !== 'undefined' && liveLoaded) renderLive();
  syncDeviceRegistration();
}

function revokeNativePro() {
  if (localStorage.getItem('jh_pro_source') !== 'iap') return; // never touch dev toggle
  localStorage.removeItem('jh_pro');
  localStorage.removeItem('jh_pro_source');
  applyProGates();
  if (typeof liveLoaded !== 'undefined' && liveLoaded) renderLive();
  syncDeviceRegistration();
}

(async function nativeIapInit() {
  if (!IS_NATIVE) return;
  const P = nativePlugin('Purchases');
  if (!P) return;
  // Subscription state is re-derived from StoreKit on every launch: renewals
  // extend it, cancellations lapse at period end, refunds revoke. A free
  // trial is Pro too (the store lists it among current entitlements until
  // it ends); a cancelled trial drops out when it ends.
  let lastEntCheck = 0;
  async function checkEntitlement() {
    lastEntCheck = Date.now();
    try {
      const r = await P.isEntitled({ productId: IAP_PRODUCT_ID });
      if (r && r.entitled) {
        if (r.trial && r.expires) setTrialEnd(Number(r.expires));
        else if (!IS_ANDROID || (trialEndAt() && trialEndAt() < Date.now())) setTrialEnd(0);   // paid now (Android never says "trial" here)
        grantNativePro();
      } else {
        setTrialEnd(0);
        revokeNativePro();
      }
    } catch (e) { /* offline: keep last known state */ }
  }
  await checkEntitlement();
  // Back in the foreground: check again when a free trial on this device has
  // ended since (it may have been cancelled), else at most every 6 hours, so
  // a lapsed subscription does not stay Pro until the next cold start.
  try {
    const AppP = nativePlugin('App');
    if (AppP) AppP.addListener('appStateChange', (st) => {
      if (!st || !st.isActive) return;
      const te = trialEndAt();
      if ((te && Date.now() > te) || Date.now() - lastEntCheck > 6 * 3600 * 1000) checkEntitlement();
    });
  } catch (e) { /* older shell */ }

  const subBtn = document.getElementById('iap-subscribe');
  const restoreBtn = document.getElementById('iap-restore');
  const status = document.getElementById('iap-status');
  // The static fine print is written for iOS; reword for Play on Android.
  if (IS_ANDROID) {
    const note = document.getElementById('iap-note');
    if (note) note.innerHTML = iapNoteHtml('android', null);
    // Push is live on Android as of 1.2 (FCM) — the static "Push alerts
    // within hours" copy is now honest on both platforms, no override needed.
  }
  if (subBtn) subBtn.addEventListener('click', async () => {
    track('iap-subscribe/' + upgradeTrigger);
    checkoutBegin(false);
    subBtn.disabled = true;
    if (status) status.textContent = '';
    try {
      const r = await P.purchase({ productId: IAP_PRODUCT_ID });
      checkoutEnd(checkoutOutcomeOf(r));
      if (r && r.entitled && r.alreadyOwned) {
        // Play: this Google account already has Pro (a reinstall, a second
        // phone), and the plugin found the purchase. Pro now; not a sale, so
        // no purchase counter.
        grantNativePro();
        if (status) status.textContent = 'You already have Pro on this ' + STORE_ACCOUNT + '. It’s on now.';
        closeUpgradeSheet();
      } else if (r && r.entitled && r.trial) {
        // A free trial started: Pro now, nothing charged today. Counted as a
        // trial, never as a purchase (the store's report says later whether
        // it turned into a payment).
        const days = introPeriodDays(lastIapProduct) || 7;
        setTrialEnd(r.expires ? Number(r.expires) : Date.now() + days * 86400000);
        grantNativePro();
        track('trial-started/' + upgradeTrigger);
        closeUpgradeSheet();
      } else if (r && r.entitled) {
        setTrialEnd(0);
        grantNativePro();
        track('iap-purchased/' + upgradeTrigger);
        closeUpgradeSheet();
      } else if (r && r.pending) {
        if (status) status.textContent = 'Purchase pending approval — Pro unlocks automatically once approved.';
      } else if (status && !(r && r.cancelled)) {
        status.textContent = 'Purchase did not complete.';
      }
    } catch (e) {
      checkoutEnd('failed-' + checkoutFailClass(e));
      const bc = billingCodeTag(e);
      if (bc) track('iap-billing-code/purchase-' + bc);
      if (status) status.textContent = e.message || 'Purchase failed.';
    } finally {
      subBtn.disabled = false;
    }
  });
  if (restoreBtn) restoreBtn.addEventListener('click', async () => {
    track('iap-restore');
    restoreBtn.disabled = true;
    try {
      const r = await P.restore();
      if (r && r.entitled) {
        grantNativePro();
        if (status) status.textContent = 'Pro restored on this device.';
        closeUpgradeSheet();
      } else if (status) {
        status.textContent = 'No active subscription found on this ' + STORE_ACCOUNT + '.';
      }
    } catch (e) {
      if (status) status.textContent = e.message || 'Restore failed.';
    } finally {
      restoreBtn.disabled = false;
    }
  });
})();

/* Native upgrade sheet: the StoreKit subscribe flow IS the offer — no
 * waitlist, ever. If the App Store product can't load right now, the button
 * stays (with its baked-in price) and a status line says to retry; the
 * purchase call does its own product lookup, so a tap can still succeed the
 * moment connectivity returns. */
/* FREE TRIAL (owner, 2026-11-30: "yes set up the trial"). Pro has a 7-day
 * free trial in both stores (App Store introductory offer, Play offer with a
 * free phase) and on the web (Stripe Checkout trial). The sheet says so ONLY
 * when the store says this person is eligible (the native plugins send the
 * intro keys only then) or, on the web, when the server has the trial on and
 * this browser never had one. Otherwise today's wording stands.
 * The price after the trial is always on screen: in the line under the
 * button (in bold), in the tier card ($8.99/mo, the largest price on the
 * sheet) and in the store fine print (App Store guideline 3.1.2, Play's
 * subscription policy). No countdown, no "limited time". */

/* Whole days in the store's intro period ("1 week", "7 days", "7 day",
 * "2 weeks"; or introDays from the 1.13.4 plugins), else null. */
function introPeriodDays(p) {
  if (!p) return null;
  const n = parseInt(p.introDays, 10);
  if (n > 0) return n;
  const m = /^\s*(\d+)\s*(day|week)s?\s*$/i.exec(String(p.introPeriod || ''));
  if (!m) return null;
  const cycles = Math.max(1, parseInt(p.introCycles, 10) || 1);
  return parseInt(m[1], 10) * (/week/i.test(m[2]) ? 7 : 1) * cycles;
}
/* Is the store's intro offer a free trial? */
function introIsFreeTrial(p) {
  return !!p && (p.introMode === 'freeTrial' || /^free$/i.test(String(p.introPrice || '')));
}
/* "month" from periodUnit or "1 month"; month when unknown (Pro is monthly). */
function billingUnitOf(p) {
  const u = String((p && (p.periodUnit || p.period)) || '').replace(/^\s*1\s+/, '').replace(/s$/, '').trim().toLowerCase();
  return /^(day|week|month|year)$/.test(u) ? u : 'month';
}
/* The free-trial button and the line under it, one builder for the apps and
 * the website. where: 'ios' | 'android' | 'web'. On iOS a renewal is billed
 * up to 24 hours before the period ends, so the line says so. */
function trialOfferText(days, price, where, unit) {
  const per = unit || 'month';
  const cancel = where === 'ios'
    ? 'Cancel at least 24 hours before it ends and you won’t be charged.'
    : 'Cancel before it ends and you won’t be charged.';
  return {
    trial: true,
    days,
    button: `Start ${days}-day free trial`,
    line: `Free for ${days} days, then ${price}/${per}. ${cancel}`,
    lineHtml: `Free for ${days} days, then <strong>${escapeHtml(price)}/${per}</strong>. ${cancel}`,
  };
}
/* Web: offer the Stripe trial? The Worker has it on (1..30 days), this
 * browser never had a web trial or web Pro, and the visitor is not Pro. */
function webTrialOffered(trialDays, usedHere, pro) {
  const n = Number(trialDays);
  return Number.isInteger(n) && n >= 1 && n <= 30 && !usedHere && !pro;
}
/* The store fine print under Restore: the trial's terms when this person is
 * offered the trial, else the plain auto-renew note (as before). */
function iapNoteHtml(where, trial, price) {
  const legal = ' <a href="privacy.html">Privacy</a> &middot; <a href="terms.html">Terms</a>.';
  const pr = escapeHtml(price || '$8.99');
  if (where === 'android') {
    return (trial
      ? `${trial.days}-day free trial for new subscribers, then ${pr}/month through your Google Play account until you cancel. Cancel anytime in Play Store subscriptions; cancel during the trial and you pay nothing.`
      : 'Auto-renews monthly through your Google Play account &mdash; cancel anytime in Play Store subscriptions.') + legal;
  }
  return (trial
    ? `${trial.days}-day free trial for new subscribers, then ${pr}/month through your App Store account. Renews automatically unless cancelled at least 24 hours before the trial or the current month ends; cancel anytime in iOS Settings.`
    : 'Auto-renews monthly through your App Store account &mdash; cancel anytime in iOS Settings.') + legal;
}
/* "$1.99 for your first month, then $8.99/mo" from the store's product info
 * (introPrice / introPeriod / introCycles — see the native Purchases
 * plugins). null when there's no offer for this person. A free trial in
 * whole days gets the trial wording (trialOfferText); where: 'ios' |
 * 'android' (the line's cancel rule). */
function introOfferText(p, where) {
  if (!p || !p.introPrice || !p.price) return null;
  if (introIsFreeTrial(p)) {
    const days = introPeriodDays(p);
    if (days) return trialOfferText(days, p.price, where || 'ios', billingUnitOf(p));
  }
  const unit = String(p.introPeriod || '1 month').replace(/^1 /, '').replace(/s$/, '');
  const n = Math.max(1, parseInt(p.introCycles, 10) || 1);
  const free = /^free$/i.test(p.introPrice);
  const span = n > 1 ? `${n} ${unit}s` : `${unit}`;
  return {
    button: free ? `Try free for ${n > 1 ? span : 'a ' + unit}` : `Start for ${p.introPrice}${n > 1 ? `/${unit} for ${span}` : ` — first ${unit}`}`,
    line: free ? `Free for your first ${span}, then ${p.price}/mo. Cancel anytime.`
      : `${p.introPrice}${n > 1 ? `/${unit}` : ''} for your first ${span}, then ${p.price}/mo. Cancel anytime.`,
    // Under the pinned button, which already states the offer: what follows it.
    then: `Then ${p.price}/mo. Cancel anytime.`,
  };
}

async function refreshNativeIapUi() {
  if (!IS_NATIVE) return;
  if (isPro()) return;   // already Pro — the sheet shows the Pro state instead
  const P = nativePlugin('Purchases');
  const wrap = document.getElementById('native-iap');
  if (!P || !wrap) return;
  wrap.style.display = '';
  // The subscribe button and the first price are pinned (#upgrade-foot).
  { const buy = document.getElementById('iap-buy'); if (buy) buy.style.display = ''; }
  refreshUpgradeFoot();
  const status = document.getElementById('iap-status');
  // The store product did not load: the button keeps its baked-in price.
  // Counted once per sheet open (openUpgradeSheet is the only caller), as a
  // coarse class (productLoadFailClass), never the store's own text.
  try {
    let p;
    try {
      p = await P.getProduct({ productId: IAP_PRODUCT_ID });
    } catch (e) {
      track('iap-product-failed/' + productLoadFailClass(null, e));
      const bc = billingCodeTag(e);
      if (bc) track('iap-billing-code/product-' + bc);
      throw e;
    }
    const loadFail = productLoadFailClass(p);
    if (loadFail) track('iap-product-failed/' + loadFail);
    const pbc = loadFail ? billingCodeTag(p) : null;
    if (pbc) track('iap-billing-code/product-' + pbc);
    if (p && p.available) {
      const sub = document.getElementById('iap-subscribe');
      // Intro offer (2026-10-30): the store only reports it to people who are
      // eligible (new subscribers), and applies it at checkout by itself —
      // say it plainly on the button and in one line under it. Both are in
      // the pinned footer, so the first price is on screen with the button.
      // Free trial (2026-11-30): "Start 7-day free trial" and the price after
      // it, only when the store lists the trial for this person.
      const where = IS_ANDROID ? 'android' : 'ios';
      const intro = introOfferText(p, where);
      lastIapProduct = p;
      setSheetTrial(intro && intro.trial ? intro.days : 0);
      { const pr = document.getElementById('pro-price'); if (pr && p.price) pr.textContent = p.price; }
      if (sub && intro) sub.textContent = intro.button;
      else if (sub && p.price) sub.textContent = 'Subscribe — ' + p.price + '/mo';
      let line = document.getElementById('iap-intro');
      if (intro) {
        if (!line && sub) {
          line = document.createElement('div');
          line.id = 'iap-intro';
          line.className = 'iap-intro';
          sub.insertAdjacentElement('afterend', line);
        }
        if (line) {
          if (intro.trial) { line.innerHTML = intro.lineHtml; line.classList.add('iap-trial'); }
          else { line.textContent = intro.then; line.classList.remove('iap-trial'); }
        }
      } else if (line) line.remove();
      { const note = document.getElementById('iap-note'); if (note) note.innerHTML = iapNoteHtml(where, intro && intro.trial ? intro : null, p.price); }
      if (status) status.textContent = '';
    } else if (status) {
      status.textContent = 'Can\u2019t reach ' + STORE_NAME + ' right now — try again in a minute.';
    }
  } catch (e) {
    if (status) status.textContent = 'Can\u2019t reach ' + STORE_NAME + ' right now — try again in a minute.';
  }
}

/* ===== NATIVE → EVERYWHERE: optional email link (iOS 1.4, Android 1.1) =====
 * After a verified store purchase, "Use Pro on other devices" lets the user
 * link an email. Both platforms hand their proof-of-purchase to the
 * entitlement API, which verifies it server-side and makes the email
 * redeemable anywhere via a 6-digit code:
 *   iOS:     StoreKit 2 signed transaction (Purchases.getTransactionJws) →
 *            /verify-ios (offline JWS check against Apple's root cert)
 *   Android: Play Billing purchase token (Purchases.getPurchaseToken) →
 *            /verify-android (server-to-server Play Developer API check)
 *
 * Always optional — never required to buy or to use Pro in this app. The UI
 * mentions no prices and links nowhere (App Review guideline 3.1.1/3.1.3 and
 * the Play equivalent — anti-steering copy stays intact on both platforms). */
(() => {
  if (!IS_NATIVE) return;
  const ENT_API = 'https://yardscout.io/api/ent';
  // Separate keys per store: a device only ever has one store, but the name
  // records WHICH subscription the email is pinned to.
  const LINK_KEY = IS_ANDROID ? 'ys_play_linked_email' : 'ys_ios_linked_email';
  const wrap = () => document.getElementById('ios-link');
  const status = () => document.getElementById('ios-link-status');

  function refreshLinkUi() {
    const el = wrap();
    if (!el) return;
    // Only for a real store entitlement on THIS device (never the
    // email-code path — that email is already linked by definition).
    const show = isPro() && localStorage.getItem('jh_pro_source') === 'iap';
    el.style.display = show ? '' : 'none';
    if (!show) return;
    const P = nativePlugin('Purchases');
    if (!P) {
      el.style.display = 'none';
      return;
    }
    // NOTE: Capacitor's plugin proxy returns a function for ANY method name,
    // so `typeof P.getTransactionJws` can't detect an older shell. The click
    // handler catches the "not implemented" rejection honestly instead.
    const linked = localStorage.getItem(LINK_KEY);
    if (linked) {
      document.getElementById('ios-link-email').value = linked;
      status().textContent = 'Linked to ' + linked + ' — use "Already have Pro?" with that email on any other device.';
    }
  }
  // The sheet re-renders on every open; keep this block in sync then too.
  document.getElementById('pro-pill').addEventListener('click', refreshLinkUi);
  setTimeout(refreshLinkUi, 1500); // after the launch entitlement check

  /* Keep a linked email in step with the store (2026-11-30). The server
   * records the end of the transaction it was shown, so after a renewal, or
   * a free trial turning into a paid month, Pro on the person's other
   * devices would lapse until they linked again. Once a day, while Pro here
   * and linked, the app sends the same proof again for the same email,
   * quietly: nothing is shown, and a failure changes nothing. */
  async function refreshLinkQuietly() {
    const linked = localStorage.getItem(LINK_KEY);
    if (!linked || !isPro() || localStorage.getItem('jh_pro_source') !== 'iap') return;
    const last = Number(localStorage.getItem('ys_link_refreshed') || 0);
    if (Date.now() - last < 20 * 3600 * 1000) return;
    const P = nativePlugin('Purchases');
    if (!P) return;
    try {
      const spec = await buildVerifyRequest(P, linked);
      if (!spec) return;
      const r = await fetch(ENT_API + spec.path, { method: 'POST', body: JSON.stringify(spec.body) });
      if (r.ok) localStorage.setItem('ys_link_refreshed', String(Date.now()));
    } catch (e) { /* offline or an older shell: try again next launch */ }
  }
  setTimeout(refreshLinkQuietly, 8000);

  /* Platform proof-of-purchase → the request body for its verify endpoint.
   * Returns null (with a status message set) when there's nothing to send. */
  async function buildVerifyRequest(P, email) {
    if (IS_ANDROID) {
      const t = await P.getPurchaseToken({ productId: IAP_PRODUCT_ID });
      if (!t || !t.entitled || !t.purchaseToken) return null;
      return {
        path: '/verify-android',
        body: { email, purchaseToken: t.purchaseToken, productId: IAP_PRODUCT_ID },
      };
    }
    const t = await P.getTransactionJws({ productId: IAP_PRODUCT_ID });
    if (!t || !t.entitled || !t.jws) return null;
    return { path: '/verify-ios', body: { email, jws: t.jws } };
  }

  const btn = document.getElementById('ios-link-btn');
  if (btn) btn.addEventListener('click', async () => {
    const email = (document.getElementById('ios-link-email').value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      status().textContent = 'Enter a valid email address.';
      return;
    }
    const P = nativePlugin('Purchases');
    if (!P) return;
    track(IS_ANDROID ? 'android-link-email' : 'ios-link-email');
    btn.disabled = true;
    status().textContent = 'Linking\u2026';
    // Two separate try/catches so a store/plugin problem is never
    // misreported as a network problem (and vice versa).
    let reqSpec = null;
    try {
      reqSpec = await buildVerifyRequest(P, email);
    } catch (e) {
      // Plugin call rejected — e.g. an older native shell without the
      // method ("not implemented") or a store hiccup.
      status().textContent = /implemented/i.test((e && e.message) || '')
        ? 'This needs the latest YardScout update — update the app and try again.'
        : 'Could not read your subscription from ' + STORE_NAME + ' — try again in a minute.';
      btn.disabled = false;
      return;
    }
    try {
      if (!reqSpec) {
        status().textContent = 'No active subscription found on this device.';
        return;
      }
      // NOTE: no content-type header on purpose — that keeps this a CORS
      // "simple request" (no OPTIONS preflight from capacitor://localhost),
      // which is one less round trip that can fail in the yard. The Worker
      // parses the JSON body regardless of content-type.
      const r = await fetch(ENT_API + reqSpec.path, {
        method: 'POST',
        body: JSON.stringify(reqSpec.body),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.linked) {
        localStorage.setItem(LINK_KEY, email);
        status().textContent = 'Linked to ' + email + ' — on any other device, choose "Already have Pro?" and enter this email.';
        track(IS_ANDROID ? 'android-link-done' : 'ios-link-done');
      } else {
        status().textContent = data.message || ('Could not link right now (error ' + r.status + ') — try again later.');
      }
    } catch (e) {
      status().textContent = 'Could not reach the server — check your connection and try again.';
    } finally {
      btn.disabled = false;
    }
  });
})();

/* ===== WEB PRO (account-less entitlements) =====
 * Backend: the yardscout.io site Worker (backend/site-proxy/src/entitlements.js).
 * No accounts or passwords — the email given at Stripe Checkout IS the
 * entitlement, and a 6-digit email code unlocks it on any other device.
 * Everything here is WEB ONLY (inert on native — Apple guideline 3.1.1 keeps
 * Stripe out of the app; the native build buys through StoreKit/Play instead).
 *
 * localStorage:
 *   ys_ent_token  device token minted by the Worker (re-validation + billing portal)
 *   ys_ent_email  the entitlement email (display only)
 *   ys_ent_src    'stripe' | 'apple_iap' (portal button is stripe-only)
 *   ys_ent_checked  last successful re-validation (ms epoch)
 * Pro gate: jh_pro='1' + jh_pro_source='account' (accepted by the boot
 * honesty-check alongside the native 'iap' source). */
(() => {
  if (IS_NATIVE) return;

  // Same-origin on yardscout.io; absolute from github.io / localhost.
  // Dev override: ?entbase=http://127.0.0.1:8799 (persisted; ?entbase= clears).
  const ENT_BASE = (() => {
    try {
      const qp = new URLSearchParams(location.search);
      const b = qp.get('entbase');
      if (b) localStorage.setItem('ys_ent_base', b.replace(/\/+$/, ''));
      if (b === '') localStorage.removeItem('ys_ent_base');
    } catch (e) { /* ignore */ }
    return localStorage.getItem('ys_ent_base')
      || (location.hostname === 'yardscout.io' ? '' : 'https://yardscout.io');
  })();

  async function entApi(path, opts) {
    const r = await fetch(ENT_BASE + '/api/ent/' + path, opts);
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  }
  // Deliberately NO content-type header: the request stays CORS-"simple"
  // (no OPTIONS preflight — matters from github.io and the native WebView);
  // the Worker parses the JSON body regardless of content-type.
  const postJson = (path, body) => entApi(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });

  const $id = (x) => document.getElementById(x);
  function setMsg(el, msg, isError) {
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = isError ? 'var(--red)' : '';
  }

  /* Show/hide the Pro-state extras (manage billing) for web entitlements. */
  function refreshProActions() {
    const wrap = $id('ent-pro-actions');
    if (!wrap) return;
    const token = localStorage.getItem('ys_ent_token');
    const hasWebEnt = !!token && localStorage.getItem('jh_pro_source') === 'account';
    wrap.style.display = hasWebEnt ? '' : 'none';
    const portal = $id('ent-portal');
    if (portal) portal.style.display = (hasWebEnt && localStorage.getItem('ys_ent_src') === 'stripe') ? '' : 'none';
    const email = localStorage.getItem('ys_ent_email');
    if (hasWebEnt && email) setMsg($id('ent-pro-status'), 'Pro is linked to ' + email + '.');
  }

  // Exposed for the email-alerts panel's inline link flow (same grant path
  // as checkout-return and code-redeem; see the EMAIL ALERTS section).
  window.ysGrantWebPro = (args) => grantWebPro(args);

  function grantWebPro({ email, token, source, note }) {
    localStorage.setItem('jh_pro', '1');
    localStorage.setItem('jh_pro_source', 'account');
    if (token) localStorage.setItem('ys_ent_token', token);
    if (email) localStorage.setItem('ys_ent_email', email);
    if (source) localStorage.setItem('ys_ent_src', source);
    localStorage.setItem('ys_ent_checked', String(Date.now()));
    applyProGates();
    if (typeof liveLoaded !== 'undefined' && liveLoaded) renderLive();
    refreshProActions();
    if (typeof refreshEmailAlertsUi === 'function') refreshEmailAlertsUi();
    if (note) setMsg($id('ent-pro-status'), note);
  }

  function revokeWebPro() {
    if (localStorage.getItem('jh_pro_source') !== 'account') return;
    localStorage.removeItem('jh_pro');
    localStorage.removeItem('jh_pro_source');
    localStorage.removeItem('ys_ent_token');
    localStorage.removeItem('ys_ent_src');
    localStorage.removeItem('ys_ent_checked');
    applyProGates();
    if (typeof liveLoaded !== 'undefined' && liveLoaded) renderLive();
    refreshProActions();
    if (typeof refreshEmailAlertsUi === 'function') refreshEmailAlertsUi();
  }

  applyStoreLinks(WEB_STORE, false);
  refreshUpgradeFoot();
  /* ---- free trial on the web (2026-11-30) ----
   * Offered when the Worker has it on (config.trialDays > 0) and this
   * browser never had a web trial or web Pro (once per person, as far as a
   * browser can tell; the Worker also refuses a trial to a known email).
   * The checkout then asks for the trial, so Stripe shows exactly what the
   * button said: 7 days free, the card taken now, $8.99 on day 8. */
  let webTrialDays = 0;
  function applyWebTrialUi() {
    const btn = $id('ent-checkout'), line = document.querySelector('#ent-buy .sheet-foot-line');
    const t = webTrialDays ? trialOfferText(webTrialDays, '$8.99', 'web', 'month') : null;
    setSheetTrial(webTrialDays);
    if (btn) btn.textContent = t ? t.button : 'Get Pro — $8.99/mo';
    if (line) {
      if (t) line.innerHTML = t.lineHtml; else line.textContent = '$8.99/month, cancel anytime.';
      line.classList.toggle('iap-trial', !!t);
    }
  }
  /* ---- purchase button: shown only once the Worker reports billing live ---- */
  (async () => {
    try {
      const { ok, data } = await entApi('config');
      if (ok && data.billing) {
        let used = false;
        try { used = !!(localStorage.getItem('ys_trial_used') || localStorage.getItem('ys_ent_email')); } catch (e) { used = true; }
        webTrialDays = webTrialOffered(data.trialDays, used, isPro()) ? Number(data.trialDays) : 0;
        applyWebTrialUi();
        const buy = $id('ent-buy');
        if (buy) buy.style.display = '';
        const note = $id('ent-buy-note');
        if (note) note.style.display = '';
        applyStoreLinks(WEB_STORE, true);   // "Prefer the app?" + this phone's store
        refreshUpgradeFoot();
      }
    } catch (e) { /* worker unreachable → App-Store-only copy stands */ }
  })();

  const checkoutBtn = $id('ent-checkout');
  if (checkoutBtn) checkoutBtn.addEventListener('click', async () => {
    track('ent-checkout-start/' + upgradeTrigger);
    // The attempt stays open across the Stripe redirect (ys_co_try).
    checkoutBegin(true);
    // The gate rides through the Stripe redirect so the purchase is credited
    // to the paywall that sold it (this tab only; cleared on return).
    try { sessionStorage.setItem('ys_co_gate', upgradeTrigger); } catch (e) { /* private mode */ }
    checkoutBtn.disabled = true;
    setMsg($id('ent-checkout-status'), 'Opening secure checkout\u2026');
    try {
      // trial: true only when the button said "free trial" (webTrialDays).
      const { ok, status, data } = await postJson('checkout', webTrialDays ? { trial: true } : {});
      if (ok && data.url) { location.href = data.url; return; }
      checkoutEnd('failed-' + webCheckoutFailClass(status, false));
      setMsg($id('ent-checkout-status'), status === 503
        ? 'Web checkout isn\u2019t live quite yet — Pro is available in the iPhone and Android apps.'
        : (data.message || 'Could not start checkout — try again.'), true);
    } catch (e) {
      checkoutEnd('failed-' + webCheckoutFailClass(0, true));
      setMsg($id('ent-checkout-status'), 'Could not reach checkout — check your connection.', true);
    } finally {
      checkoutBtn.disabled = false;
    }
  });

  /* ---- returning from Stripe: ?entco=<session id> (or =cancel) ----
   * The Worker re-confirms payment with Stripe server-side; the URL param
   * alone grants nothing. */
  (async () => {
    let id = null;
    try {
      const qp = new URLSearchParams(location.search);
      id = qp.get('entco');
      if (id !== null) {
        qp.delete('entco');
        const qs = qp.toString();
        history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
      }
    } catch (e) { /* ignore */ }
    if (!id || id === 'cancel') {
      if (id === 'cancel') {
        track('ent-checkout-cancel');
        if (checkoutResume()) checkoutEnd('cancelled');
      }
      return;
    }
    track('ent-checkout-return');
    checkoutResume();
    let gate = '';
    try { gate = sessionStorage.getItem('ys_co_gate') || ''; sessionStorage.removeItem('ys_co_gate'); } catch (e) { /* private mode */ }
    openUpgradeSheet('checkout-return');
    setMsg($id('ent-status'), 'Payment received — activating Pro\u2026');
    // The webhook usually lands within seconds; poll the confirm endpoint a few times.
    for (let i = 0; i < 8; i++) {
      try {
        const { ok, data } = await entApi('checkout-session?id=' + encodeURIComponent(id));
        if (ok && data.pro && data.trial) {
          // A free trial started: Pro now, the card is charged when it ends
          // unless cancelled. Counted as a trial, never as a purchase.
          try { localStorage.setItem('ys_trial_used', '1'); } catch (e) { /* private mode */ }
          setTrialEnd(Date.parse(data.trialEndsAt || '') || 0);
          const end = trialEndAt() ? new Date(trialEndAt()).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'the end of the trial';
          grantWebPro({ email: data.email, token: data.token, source: 'stripe',
            note: 'Your free trial has started — Pro is unlocked on this device and linked to ' + data.email
              + '. You’ll be charged $8.99/month from ' + end + ' unless you cancel before then (Manage billing).' });
          track('trial-started' + (gate ? '/' + gate : ''));
          checkoutEnd('trial');
          openUpgradeSheet('checkout-done'); // re-render: now shows the Pro state
          return;
        }
        if (ok && data.pro) {
          setTrialEnd(0);
          grantWebPro({ email: data.email, token: data.token, source: 'stripe',
            note: 'Payment received — Pro is unlocked on this device and linked to ' + data.email + '.' });
          track('ent-purchased' + (gate ? '/' + gate : ''));
          checkoutEnd('bought');
          openUpgradeSheet('checkout-done'); // re-render: now shows the Pro state
          return;
        }
      } catch (e) { /* retry */ }
      await new Promise((res) => setTimeout(res, 2500));
    }
    checkoutEnd('unconfirmed');   // back from Stripe, Pro not confirmed before the polling gave up
    { const rd = $id('ent-redeem'); if (rd) rd.open = true; }   // the message lives inside the one-tap row
    setMsg($id('ent-status'),
      'Payment received. Activation can take a minute — use "Already have Pro?" with your checkout email if it doesn\u2019t unlock shortly.', true);
  })();

  /* ---- "Already have Pro?" — email a 6-digit code, redeem it here ---- */
  const sendBtn = $id('ent-send-code');
  if (sendBtn) sendBtn.addEventListener('click', async () => {
    const email = ($id('ent-email').value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMsg($id('ent-status'), 'Enter a valid email address.', true);
      return;
    }
    track('ent-code-request');
    sendBtn.disabled = true;
    setMsg($id('ent-status'), 'Sending\u2026');
    try {
      const { ok, data } = await postJson('request-code', { email });
      if (ok) {
        $id('ent-code-row').style.display = '';
        $id('ent-code').focus();
        setMsg($id('ent-status'), data.message || 'Check your email for the 6-digit code (expires in 10 minutes).');
      } else {
        setMsg($id('ent-status'), data.message || 'Could not send the code — try again.', true);
      }
    } catch (e) {
      setMsg($id('ent-status'), 'Could not reach the server — check your connection.', true);
    } finally {
      sendBtn.disabled = false;
    }
  });

  const redeemBtn = $id('ent-redeem-btn');
  if (redeemBtn) redeemBtn.addEventListener('click', async () => {
    const email = ($id('ent-email').value || '').trim();
    const code = ($id('ent-code').value || '').trim();
    if (!/^\d{6}$/.test(code)) { setMsg($id('ent-status'), 'Enter the 6-digit code from the email.', true); return; }
    redeemBtn.disabled = true;
    setMsg($id('ent-status'), 'Checking\u2026');
    try {
      const { ok, data } = await postJson('redeem-code', { email, code });
      if (ok && data.pro) {
        // A web trial's end date for the Pro state's line (a store trial is
        // cancelled in the phone's store, which this browser cannot say).
        setTrialEnd(data.trial && data.source === 'stripe' ? (Date.parse(data.trialEndsAt || '') || 0) : 0);
        grantWebPro({ email, token: data.token, source: data.source,
          note: 'Pro is unlocked on this device — linked to ' + email + '.' });
        track('ent-code-redeemed');
        openUpgradeSheet('code-redeemed'); // re-render into the Pro state
      } else {
        setMsg($id('ent-status'), data.message || 'That code didn\u2019t work — request a new one.', true);
      }
    } catch (e) {
      setMsg($id('ent-status'), 'Could not reach the server — check your connection.', true);
    } finally {
      redeemBtn.disabled = false;
    }
  });
  const codeInput = $id('ent-code');
  if (codeInput) codeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') redeemBtn.click(); });
  const emailInput = $id('ent-email');
  if (emailInput) emailInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') sendBtn.click(); });

  /* ---- manage billing (Stripe customer portal; token-gated) ---- */
  const portalBtn = $id('ent-portal');
  if (portalBtn) portalBtn.addEventListener('click', async () => {
    portalBtn.disabled = true;
    try {
      const { ok, data } = await postJson('portal', { token: localStorage.getItem('ys_ent_token') || '' });
      if (ok && data.url) { location.href = data.url; return; }
      setMsg($id('ent-pro-status'), data.message || 'Could not open billing.', true);
    } catch (e) {
      setMsg($id('ent-pro-status'), 'Could not reach the server.', true);
    } finally {
      portalBtn.disabled = false;
    }
  });

  /* ---- daily re-validation: subscriptions lapse honestly ----
   * Only a definitive server "not pro" revokes; network failures keep the
   * last known state (the yard has bad cell signal — don't punish that). */
  (async () => {
    if (localStorage.getItem('jh_pro_source') !== 'account') { refreshProActions(); return; }
    const token = localStorage.getItem('ys_ent_token');
    refreshProActions();
    if (!token) return;
    const last = Number(localStorage.getItem('ys_ent_checked') || 0);
    // A free trial that has ended since the last check is checked now (a
    // cancelled trial ends Pro when it ends), not up to a day later.
    const te = trialEndAt();
    if (Date.now() - last < 24 * 3600 * 1000 && !(te && Date.now() > te)) return;
    try {
      const { ok, data } = await entApi('status?token=' + encodeURIComponent(token));
      if (!ok) return;
      if (data.pro) {
        localStorage.setItem('ys_ent_checked', String(Date.now()));
        setTrialEnd(data.trial && data.source === 'stripe' ? (Date.parse(data.trialEndsAt || '') || 0) : 0);
      } else {
        setTrialEnd(0);
        revokeWebPro();
      }
    } catch (e) { /* offline — keep last known state */ }
  })();
})();

/* ===== EMAIL ALERTS (web Pro members) =====
 * The web counterpart of native push: a Pro member's watchlist mirrors to the
 * backend (yardscout-api) keyed by their entitlement email; every inventory
 * scan that finds new matches sends ONE digest email (see
 * backend/src/email_alerts.js). WEB ONLY — IS_NATIVE exits immediately so the
 * panel never appears in the App Store build (same anti-steering pattern as
 * #upgrade-form-wrap); native keeps its push-based story.
 *
 * Exposed on window (called from saveWatchlist / renderAlerts / grantWebPro):
 *   refreshEmailAlertsUi()   — render the Alerts-tab panel for the current state
 *   syncEmailAlertWatches()  — debounced mirror of the local watchlist */
(() => {
  if (IS_NATIVE) return;
  const API_BASE = 'https://yardscout-api.yardscout.workers.dev';
  const ENABLED_KEY = 'ys_email_alerts_on';   // last known server state (UI cache)
  const $id = (x) => document.getElementById(x);

  const entToken = () =>
    localStorage.getItem('jh_pro_source') === 'account'
      ? localStorage.getItem('ys_ent_token') : null;

  function serverWatches() {
    // Local entries use yrMin/yrMax; the API takes yearMin/yearMax (same
    // sanitizer as native device registration). matchOnly is a local-display
    // filter with no server meaning — dropped deliberately.
    return loadWatchlist().map((e) => ({
      make: e.make || null, model: e.model || null,
      yearMin: e.yrMin || null, yearMax: e.yrMax || null,
      lat: e.lat != null ? e.lat : null, lng: e.lng != null ? e.lng : null,
      radiusMi: e.radiusMi || null,
      driveFilter: e.driveFilter || '', trimFilter: e.trimFilter || '',
    }));
  }

  async function postSync(enabled) {
    const token = entToken();
    if (!token) return null;
    const r = await fetch(API_BASE + '/v1/email-alerts/sync', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // saved = the yard-visit list, for Pro "gone" / "leaving soon" emails.
      body: JSON.stringify({ token, watches: serverWatches(), saved: savedSyncPayload(), enabled }),
    });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  }

  /* Watchlist changed: if alerts are on, mirror silently (debounced — adding
   * several models in one tap burst is one request). */
  let syncTimer = null;
  window.syncEmailAlertWatches = () => {
    if (!entToken() || localStorage.getItem(ENABLED_KEY) !== '1') return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      postSync(true).catch(() => { /* offline — next change or toggle retries */ });
    }, 1500);
  };

  function setStatus(msg, isError) {
    const el = $id('email-alerts-status');
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = isError ? 'var(--red)' : '';
  }

  window.refreshEmailAlertsUi = function refreshEmailAlertsUi() {
    const panel = $id('email-alerts-panel');
    if (!panel) return;
    panel.style.display = '';   // web always sees the panel (perk visibility)
    const toggleWrap = $id('email-alerts-toggle-wrap');
    const upgradeBtn = $id('email-alerts-upgrade');
    const linkWrap = $id('email-alerts-link');
    const token = entToken();

    if (!token) {
      toggleWrap.style.display = 'none';
      if (isPro()) {
        // Pro on this browser but no entitlement token (account-session Pro,
        // or Pro granted before email linking existed): the upgrade sheet
        // would only say "You're Pro ✓", so link the email right here.
        upgradeBtn.style.display = 'none';
        linkWrap.style.display = '';
      } else {
        // Free: honest Pro-perk pitch.
        upgradeBtn.style.display = '';
        linkWrap.style.display = 'none';
      }
      setStatus('');
      return;
    }
    upgradeBtn.style.display = 'none';
    linkWrap.style.display = 'none';
    toggleWrap.style.display = 'flex';
    const toggle = $id('email-alerts-toggle');
    toggle.checked = localStorage.getItem(ENABLED_KEY) === '1';
    const email = localStorage.getItem('ys_ent_email');
    setStatus(toggle.checked && email ? 'Alert emails go to ' + email + '.' : '');

    // Confirm against the server once per render of the Alerts tab (cheap,
    // and catches "unsubscribed from the email link" done elsewhere).
    fetch(API_BASE + '/v1/email-alerts/status?token=' + encodeURIComponent(token))
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (!data) return;
        localStorage.setItem(ENABLED_KEY, data.enabled ? '1' : '0');
        toggle.checked = !!data.enabled;
        if (data.enabled) {
          setStatus('Alert emails go to ' + (data.email || email) + '. One email per scan with new matches — scans run about every 4 hours.');
        }
      })
      .catch(() => { /* offline — cached state stands */ });
  };

  const toggleEl = $id('email-alerts-toggle');
  if (toggleEl) toggleEl.addEventListener('change', async () => {
    const on = toggleEl.checked;
    toggleEl.disabled = true;
    setStatus(on ? 'Turning on…' : 'Turning off…');
    try {
      const res = await postSync(on);
      if (res && res.ok) {
        localStorage.setItem(ENABLED_KEY, on ? '1' : '0');
        track(on ? 'email-alerts-on' : 'email-alerts-off');
        setStatus(on
          ? 'On — alert emails go to ' + (res.data.email || localStorage.getItem('ys_ent_email') || 'your Pro email')
            + '. You get one email per scan that finds new matches (scans run about every 4 hours).'
          : 'Email alerts are off. Your watchlist still works right here.');
      } else {
        toggleEl.checked = !on;
        setStatus(res && res.status === 403
          ? 'Your Pro has lapsed — renew to use email alerts.'
          : 'Could not update email alerts — try again.', true);
      }
    } catch (e) {
      toggleEl.checked = !on;
      setStatus('Could not reach the server — check your connection.', true);
    } finally {
      toggleEl.disabled = false;
    }
  });

  /* ---- inline email-link flow (Pro without an entitlement token) ----
   * Same account-less request-code / redeem-code endpoints as the Pro
   * sheet's "Already have Pro?" — but that section is unreachable for a
   * user the sheet already considers Pro, so it lives here too. */
  const ENT_LINK_BASE = localStorage.getItem('ys_ent_base')
    || (location.hostname === 'yardscout.io' ? '' : 'https://yardscout.io');
  // No content-type header on purpose: keeps the request CORS-"simple"
  // (no preflight), matching every other entitlement call in this file.
  const entPost = async (path, body) => {
    const r = await fetch(ENT_LINK_BASE + '/api/ent/' + path, { method: 'POST', body: JSON.stringify(body) });
    return { ok: r.ok, data: await r.json().catch(() => ({})) };
  };
  const setLinkStatus = (msg, isError) => {
    const el = $id('email-alerts-link-status');
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = isError ? 'var(--red)' : '';
  };

  const linkSendBtn = $id('email-alerts-link-send');
  if (linkSendBtn) linkSendBtn.addEventListener('click', async () => {
    const email = ($id('email-alerts-link-email').value || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setLinkStatus('Enter a valid email address.', true);
      return;
    }
    track('email-alerts-link-request');
    linkSendBtn.disabled = true;
    setLinkStatus('Sending\u2026');
    try {
      const { ok, data } = await entPost('request-code', { email });
      if (ok) {
        $id('email-alerts-link-code-row').style.display = '';
        $id('email-alerts-link-code').focus();
        setLinkStatus(data.message || 'Check your email for the 6-digit code (expires in 10 minutes).');
      } else {
        setLinkStatus(data.message || 'Could not send the code — try again.', true);
      }
    } catch (e) {
      setLinkStatus('Could not reach the server — check your connection.', true);
    } finally {
      linkSendBtn.disabled = false;
    }
  });

  const linkBtn = $id('email-alerts-link-btn');
  if (linkBtn) linkBtn.addEventListener('click', async () => {
    const email = ($id('email-alerts-link-email').value || '').trim();
    const code = ($id('email-alerts-link-code').value || '').trim();
    if (!/^\d{6}$/.test(code)) { setLinkStatus('Enter the 6-digit code from the email.', true); return; }
    linkBtn.disabled = true;
    setLinkStatus('Checking\u2026');
    try {
      const { ok, data } = await entPost('redeem-code', { email, code });
      if (ok && data.pro) {
        // Same grant path as the Pro sheet — sets ys_ent_token/email/src.
        if (window.ysGrantWebPro) window.ysGrantWebPro({ email, token: data.token, source: data.source });
        track('email-alerts-linked');
        // The user linked from the EMAIL ALERTS panel — their intent is to
        // turn alerts on, so do that now rather than making them find a toggle.
        const res = await postSync(true);
        if (res && res.ok) localStorage.setItem(ENABLED_KEY, '1');
        window.refreshEmailAlertsUi();
        setStatus('Linked — alert emails go to ' + email + '. One email per scan with new matches (scans run about every 4 hours).');
      } else {
        setLinkStatus(data.message || 'That code didn\u2019t work — request a new one.', true);
      }
    } catch (e) {
      setLinkStatus('Could not reach the server — check your connection.', true);
    } finally {
      linkBtn.disabled = false;
    }
  });
  const linkCodeInput = $id('email-alerts-link-code');
  if (linkCodeInput) linkCodeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') linkBtn.click(); });
  const linkEmailInput = $id('email-alerts-link-email');
  if (linkEmailInput) linkEmailInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') linkSendBtn.click(); });

  // Initial paint (the Alerts tab may be the landing tab via deep link).
  window.refreshEmailAlertsUi();
})();
