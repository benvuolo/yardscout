/* YardScout Pro entitlements — account-less, email-anchored. Lives in the
 * yardscout.io site Worker (same origin as the web app, no CORS pain) and
 * stores everything in the ENTITLEMENTS KV namespace.
 *
 * Design (agreed with the owner):
 *   - No accounts, no passwords. An email address IS the entitlement anchor.
 *   - Web purchase: Stripe Checkout ($8.99/mo subscription — mirrors the iOS
 *     StoreKit product yardscout_pro_monthly). Stripe collects the email; the
 *     webhook marks it Pro; the purchasing browser unlocks immediately via the
 *     checkout-session confirm endpoint.
 *   - Cross-device unlock: "Already have Pro?" → 6-digit email code (10-min
 *     expiry, rate-limited). NEVER required to buy or to use Pro on the
 *     purchase platform — it exists only for cross-device access.
 *   - iOS purchase → web: the app sends its StoreKit 2 signed transaction
 *     (JWS) + an email; we verify the JWS offline (apple-jws.js) and the email
 *     becomes redeemable anywhere. No license keys (Apple prohibits them).
 *   - Android purchase → web: the app sends its Play purchase token + an
 *     email; we verify server-side via the Play Developer API
 *     (purchases.subscriptionsv2.get with a service-account JWT — see
 *     google-play.js) and the email becomes redeemable anywhere. Until the
 *     Google secrets exist the endpoint answers a clear 503 not_configured
 *     (Pro still works on-device via Play Billing; only the email link waits).
 *
 * KV layout:
 *   ent:<email>     entitlement record (source of truth)
 *   tok:<token>     device token → email (minted on redeem/confirm; lets a
 *                   device re-validate without an email round trip)
 *   code:<email>    pending 6-digit code {hash, attempts}, 10-min TTL
 *   cust:<id>       Stripe customer id → email (webhook lookups)
 *   appletx:<id>    Apple originalTransactionId → email (one email per sub)
 *   gptok:<sha256>  Google Play purchaseToken hash → email (one email per
 *                   sub — hashed because tokens are long-lived credentials)
 *   gauth:v1        cached Google service-account access token (~1h TTL)
 *   rl:<bucket>     rate-limit counters (TTL'd)
 *
 * Free trial (2026-11-30, owner: "yes set up the trial"): STRIPE_TRIAL_DAYS
 * (wrangler.toml, "0" = off) makes the web checkout a Stripe subscription
 * trial: card collected at checkout, $0 for N days, charged on day N+1
 * unless cancelled (Manage billing). A trialing subscription IS Pro until the
 * trial ends; a cancelled trial ends Pro when it ends (Stripe deletes the
 * subscription then, customer.subscription.deleted). Records carry
 * trial / trialEndsAt / trialUsedAt so the daily email never counts a trial
 * as a paying subscriber. Store trials (App Store intro offer, Play offer
 * with a free phase) are recognised in verify-ios / verify-android the same
 * way: Pro until the trial's own end, no billing-retry grace on top.
 *
 * Env vars (wrangler.toml):  ENT_APP_URL, STRIPE_PRICE_PRO, STRIPE_TRIAL_DAYS,
 *                            IOS_PRODUCT_ID, IOS_BUNDLE_ID, ANDROID_PACKAGE_NAME,
 *                            ANDROID_PRODUCT_ID, EMAIL_FROM, DEV_MODE
 * Secrets (wrangler secret put): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
 *                            RESEND_API_KEY, GOOGLE_SA_EMAIL, GOOGLE_SA_KEY
 */

import { verifyStoreKitJws } from './apple-jws.js';
import { googlePlayConfigured, getSubscriptionV2 } from './google-play.js';

const CODE_TTL_S = 600;          // 6-digit codes live 10 minutes
const CODE_MAX_ATTEMPTS = 6;     // then the code is burned
const TOKEN_TTL_S = 400 * 24 * 3600; // device tokens — re-minted on each redeem
const SUB_GRACE_MS = 3 * 24 * 3600 * 1000;       // billing-retry grace
const SUB_PROVISIONAL_MS = 35 * 24 * 3600 * 1000; // until the first webhook lands
const DAY_MS = 24 * 3600 * 1000;
// A trialing Stripe subscription: Pro to the trial's end plus one day, so a
// late conversion webhook never locks out someone who has just paid. A
// cancelled trial is ended exactly by customer.subscription.deleted.
const TRIAL_GRACE_MS = DAY_MS;

/** Web trial length from STRIPE_TRIAL_DAYS: 1..30 days, else 0 (off). */
export function trialDaysOf(env) {
  const n = parseInt(String((env && env.STRIPE_TRIAL_DAYS) || '0'), 10);
  return Number.isFinite(n) && n >= 1 && n <= 30 ? n : 0;
}

/* ---------- tiny helpers ---------- */

/* CORS: echo the caller's Origin rather than a bare wildcard. The native app
 * fetches from Origin `capacitor://localhost` (WKWebView); explicit echo +
 * Vary is the same battle-tested shape yardscout-api has used since 1.3 and
 * is the most compatible across WebKit versions. Requests carry no cookies,
 * so echoing any origin grants nothing. `access-control-max-age` caches the
 * preflight so the shipped 1.4 binary (which sends content-type JSON and
 * therefore preflights) does at most one OPTIONS round trip a day. */
let REQ_ORIGIN = null; // set per-request in handleEntitlements
let REQ_ACRH = null;

function corsHeaders() {
  return {
    'access-control-allow-origin': REQ_ORIGIN || '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': REQ_ACRH || 'content-type',
    'access-control-max-age': '86400',
    vary: 'Origin',
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...corsHeaders() },
  });
}
const err = (status, code, message) => json({ error: code, message }, status);

/* Parse a JSON body regardless of content-type. Clients deliberately POST
 * without a content-type header: that keeps the request CORS-"simple" so the
 * native WebView (capacitor://localhost) never needs an OPTIONS preflight. */
async function readJson(req) {
  try { return JSON.parse(await req.text()); } catch { return null; }
}

function normEmail(v) {
  const email = String(v || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : null;
}

async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function randomToken() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function randomCode() {
  // 6 digits, crypto-random, rejection-sampled for uniformity.
  while (true) {
    const n = crypto.getRandomValues(new Uint32Array(1))[0];
    if (n < 4294000000) return String(n % 1000000).padStart(6, '0');
  }
}

const isoNow = () => new Date().toISOString();

/* KV-counter rate limiting. Not atomic (KV is eventually consistent), but
 * plenty to stop code-guessing and email-bombing; the per-code attempt cap
 * is the hard backstop. */
async function rateLimited(env, bucket, max, ttlS) {
  const key = 'rl:' + bucket;
  const cur = parseInt((await env.ENTITLEMENTS.get(key)) || '0', 10);
  if (cur >= max) return true;
  await env.ENTITLEMENTS.put(key, String(cur + 1), { expirationTtl: ttlS });
  return false;
}

const clientIp = (req) => req.headers.get('cf-connecting-ip') || '0.0.0.0';

/* ---------- entitlement records ---------- */

async function getEnt(env, email) {
  return env.ENTITLEMENTS.get('ent:' + email, 'json');
}

function entActive(ent) {
  return !!(ent && ent.pro && (!ent.expiresAt || Date.parse(ent.expiresAt) > Date.now()));
}

/** The single write path for ALL sources (Stripe today, Apple today, Google
 * Play later): upsert the email's record + append to its audit history. */
async function grantEntitlement(env, email, patch, note) {
  const prev = (await getEnt(env, email)) || { createdAt: isoNow(), history: [] };
  const ent = {
    ...prev,
    ...patch,
    pro: patch.pro !== undefined ? patch.pro : true,
    updatedAt: isoNow(),
    history: [...(prev.history || []), { at: isoNow(), note }].slice(-20),
  };
  await env.ENTITLEMENTS.put('ent:' + email, JSON.stringify(ent));
  return ent;
}

async function mintToken(env, email) {
  const token = randomToken();
  await env.ENTITLEMENTS.put('tok:' + token, JSON.stringify({ email, createdAt: isoNow() }),
    { expirationTtl: TOKEN_TTL_S });
  return token;
}

/* ---------- Stripe REST (no SDK — two endpoints don't warrant one) ---------- */

async function stripe(env, method, path, params) {
  const opts = { method, headers: { authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } };
  if (params) {
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) body.set(k, String(v));
    }
    opts.body = body;
    opts.headers['content-type'] = 'application/x-www-form-urlencoded';
  }
  const r = await fetch('https://api.stripe.com' + path, opts);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.log('stripe error', path, r.status, data && data.error && data.error.message);
    throw new Error((data && data.error && data.error.message) || 'Stripe API error');
  }
  return data;
}

/* HMAC check of the Stripe-Signature header (t.v1 scheme, 5-min tolerance). */
async function verifyStripeSignature(rawBody, sigHeader, secret) {
  if (!sigHeader || !secret) return false;
  const parts = Object.fromEntries(sigHeader.split(',').map((p) => p.split('=', 2)));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${parts.t}.${rawBody}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return timingSafeEqual(expected, parts.v1);
}

/* ---------- email sending (Resend) ---------- */

async function sendCodeEmail(env, email, code) {
  if (!env.RESEND_API_KEY) {
    if (env.DEV_MODE === '1') return { dev: true };
    throw new Error('email_unconfigured');
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + env.RESEND_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM || 'YardScout <onboarding@resend.dev>',
      to: [email],
      subject: code + ' is your YardScout Pro code',
      text:
        `Your YardScout Pro unlock code is:\n\n    ${code}\n\n` +
        'Enter it on the device where you requested it. The code expires in 10 minutes.\n\n' +
        "Didn't request this? Someone typed your email by mistake — you can ignore it.\n",
    }),
  });
  if (!r.ok) {
    console.log('resend error', r.status, await r.text().catch(() => ''));
    throw new Error('email_send_failed');
  }
  return {};
}

/* ======================================================================== */
/*  Route handlers                                                          */
/* ======================================================================== */

/* The Checkout Session for Pro (pure; exported for the unit test).
 * trialDays > 0 adds a subscription trial: Stripe Checkout still collects a
 * card (payment_method_collection=always), shows "N days free" and the price
 * after it, charges nothing today and charges on day N+1 unless the
 * subscription is cancelled first. Pro only: this Worker sells nothing else. */
export function checkoutParams(env, { email = null, trialDays = 0, appUrl } = {}) {
  const base = (appUrl || env.ENT_APP_URL || 'https://yardscout.io').replace(/\/+$/, '') + '/';
  const params = {
    mode: 'subscription',
    'line_items[0][price]': env.STRIPE_PRICE_PRO,
    'line_items[0][quantity]': 1,
    // {CHECKOUT_SESSION_ID} is substituted by Stripe; the app confirms the
    // session server-side on return (UI feedback can't self-grant Pro —
    // the confirm endpoint re-checks payment status with Stripe).
    success_url: base + '?entco={CHECKOUT_SESSION_ID}',
    cancel_url: base + '?entco=cancel',
    allow_promotion_codes: 'true',
    'metadata[source]': 'yardscout_web',
  };
  if (email) params.customer_email = email;
  if (trialDays > 0) {
    params['subscription_data[trial_period_days]'] = trialDays;
    // The card is taken now and charged when the trial ends (Stripe's
    // default for subscriptions; said explicitly so a dashboard default can
    // never turn this into a no-card trial). Without a card on file at the
    // end, the subscription is cancelled rather than left unpaid.
    params.payment_method_collection = 'always';
    params['subscription_data[trial_settings][end_behavior][missing_payment_method]'] = 'cancel';
    params['subscription_data[metadata][trial_days]'] = trialDays;
    params['metadata[trial_days]'] = trialDays;
  }
  return params;
}

/* Once per person on the web: an email that already had a web trial or a
 * web subscription gets none. Only knowable when the email is given before
 * checkout; otherwise the webhook records a repeat (see noteTrialStart). */
function hadWebTrialOrSub(ent) {
  return !!(ent && (ent.trialUsedAt || ent.stripeSubscriptionId || ent.source === 'stripe'));
}

/* POST /api/ent/checkout {email?, trial?} → {url, trial, trialDays}
 * Starts Stripe Checkout for Pro ($8.99/mo subscription — mirrors iOS).
 * trial: true is sent only by a client that showed the free-trial wording
 * (STRIPE_TRIAL_DAYS on, this browser never had a web trial), so the
 * checkout always matches what the button said. */
async function handleCheckout(req, env) {
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_PRICE_PRO) {
    return err(503, 'billing_off', 'Web purchase is not live yet — Pro is available in the iOS app.');
  }
  if (await rateLimited(env, 'co:' + clientIp(req), 20, 3600)) {
    return err(429, 'slow_down', 'Too many attempts — try again in an hour.');
  }
  const body = (await readJson(req)) || {};
  const email = body.email ? normEmail(body.email) : null;
  let trialDays = body.trial === true ? trialDaysOf(env) : 0;
  if (trialDays && email && hadWebTrialOrSub(await getEnt(env, email))) trialDays = 0;

  const params = checkoutParams(env, { email, trialDays });
  const session = await stripe(env, 'POST', '/v1/checkout/sessions', params).catch((e) => ({ __err: e.message }));
  if (session.__err) return err(502, 'stripe_error', session.__err);
  return json({ url: session.url, trial: trialDays > 0, trialDays });
}

/* ---------- Stripe subscription → entitlement (one place for every path) ----------
 * statuses (https://docs.stripe.com/billing/subscriptions/overview):
 *   trialing            Pro until the trial ends (+1 day for a late webhook);
 *                       nothing has been paid: trial:true, never counted paying
 *   active              paid: Pro to the period end + the 3-day retry grace
 *   past_due            a renewal (or the first charge after a trial) failed
 *                       and Stripe is retrying: Pro for the 3-day grace from
 *                       the start of the unpaid period, not a whole free month
 *   unpaid, canceled, incomplete_expired, paused
 *                       not Pro from now
 *   incomplete          first payment still being confirmed: no change */
function subPeriod(sub) {
  const item = sub && sub.items && sub.items.data && sub.items.data[0];
  return {
    start: Number(sub.current_period_start || (item && item.current_period_start) || 0),
    end: Number(sub.current_period_end || (item && item.current_period_end) || 0),
  };
}

/** {patch, note} for grantEntitlement, or null to leave the record alone. Pure. */
export function stripeSubPatch(sub, prev, nowMs = Date.now()) {
  if (!sub || typeof sub !== 'object') return null;
  const { start, end } = subPeriod(sub);
  const st = String(sub.status || '');
  const base = { source: 'stripe', stripeSubscriptionId: sub.id || (prev && prev.stripeSubscriptionId) || null,
    cancelAtPeriodEnd: !!sub.cancel_at_period_end };
  const iso = (ms) => new Date(ms).toISOString();
  const cancels = sub.cancel_at_period_end ? ' (cancels at period end)' : '';
  if (st === 'trialing') {
    const endS = Number(sub.trial_end || end || 0);
    if (!endS) return null;
    return {
      patch: { ...base, pro: true, trial: true, trialEndsAt: iso(endS * 1000), expiresAt: iso(endS * 1000 + TRIAL_GRACE_MS),
        trialUsedAt: (prev && prev.trialUsedAt) || iso((Number(sub.trial_start) || nowMs / 1000) * 1000) },
      note: `subscription trialing until ${iso(endS * 1000).slice(0, 10)}${sub.cancel_at_period_end ? ' (cancelled: ends with the trial)' : ''}`,
    };
  }
  if (st === 'active') {
    if (!end) return null;
    // trialPaidAt (2026-12-22): this web trial went on to a paid month; the
    // weekly scorecard counts it (backend/src/scorecard.js webTrialOf). Stripe
    // turns the subscription active at the trial's end, up to about an hour
    // before the first charge, so a past_due right after takes it back.
    const converts = !!(prev && (prev.trial || prev.trialUnpaid));
    const converted = converts ? ' (trial converted: first payment)' : '';
    return { patch: { ...base, pro: true, trial: false, expiresAt: iso(end * 1000 + SUB_GRACE_MS),
      ...(converts ? { trialPaidAt: iso(nowMs), trialUnpaid: false } : {}) }, note: `subscription active${converted}${cancels}` };
  }
  if (st === 'past_due') {
    const from = start ? start * 1000 : nowMs;
    const until = Math.min(end ? end * 1000 + SUB_GRACE_MS : Infinity, from + SUB_GRACE_MS);
    const firstFailed = !!(prev && (prev.trial || (prev.trialPaidAt && nowMs - Date.parse(prev.trialPaidAt) < 3 * DAY_MS)));
    return { patch: { ...base, pro: true, trial: false, expiresAt: iso(until), ...(firstFailed ? { trialPaidAt: null, trialUnpaid: true } : {}) },
      note: `subscription past_due${firstFailed ? ' (first charge after the trial failed)' : ''}: Pro for the retry grace only` };
  }
  if (['unpaid', 'canceled', 'incomplete_expired', 'paused'].includes(st)) {
    return { patch: { ...base, trial: false, trialUnpaid: false, expiresAt: iso(nowMs) }, note: `subscription ${st}` };
  }
  return null;
}

async function applyStripeSub(env, email, sub, label) {
  const prev = await getEnt(env, email);
  const r = stripeSubPatch(sub, prev);
  if (!r) return prev;
  return grantEntitlement(env, email, r.patch, label ? `${label}: ${r.note}` : r.note);
}

/* A web trial began for this email: remember it (once per person), and say
 * so in the record's history when the email had one before (the checkout
 * could not know the email in advance). Never charges or cancels anything. */
function trialStartPatch(prev, sessionId, nowMs = Date.now()) {
  const repeat = !!(prev && prev.trialUsedAt && prev.trialSessionId !== sessionId);
  return {
    patch: { trialUsedAt: (prev && prev.trialUsedAt) || new Date(nowMs).toISOString(), trialSessionId: sessionId,
      trialCount: (prev && prev.trialSessionId === sessionId ? prev.trialCount : ((prev && prev.trialCount) || 0) + 1) || 1 },
    note: repeat ? `repeat web trial (earlier trial ${String(prev.trialUsedAt).slice(0, 10)})` : 'web trial started',
  };
}

/** Did this Checkout Session start a trial? (subscription mode, $0 today). */
function sessionIsTrial(s, sub) {
  if (sub && typeof sub === 'object') return sub.status === 'trialing';
  return s && s.mode === 'subscription' && s.payment_status === 'no_payment_required';
}

/* GET /api/ent/checkout-session?id=cs_… → {pro, email, token}
 * Called by the browser returning from Stripe: confirms payment with Stripe
 * directly (never trusts the redirect), grants provisionally if the webhook
 * hasn't landed yet, and mints this device's token. */
async function handleCheckoutSession(req, env, url) {
  if (!env.STRIPE_SECRET_KEY) return err(503, 'billing_off', 'Billing is not configured.');
  const id = url.searchParams.get('id') || '';
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return err(400, 'bad_session', 'Invalid session id.');
  if (await rateLimited(env, 'cs:' + clientIp(req), 30, 3600)) {
    return err(429, 'slow_down', 'Too many attempts — try again in an hour.');
  }

  // The subscription comes back expanded so a trial is known at once (its
  // status and trial_end), not only when the webhook lands.
  const s = await stripe(env, 'GET', '/v1/checkout/sessions/' + id + '?expand[]=subscription').catch((e) => ({ __err: e.message }));
  if (s.__err) return err(502, 'stripe_error', s.__err);
  // A trial checkout completes with payment_status "no_payment_required":
  // nothing is due today, and that IS Pro (not "unpaid, locked").
  const paid = s.status === 'complete' && (s.payment_status === 'paid' || s.payment_status === 'no_payment_required');
  const email = normEmail(s.customer_details && s.customer_details.email);
  if (!paid || !email) return json({ pro: false });

  const sub = s.subscription && typeof s.subscription === 'object' ? s.subscription : null;
  const trial = sessionIsTrial(s, sub);
  let ent = await getEnt(env, email);
  if (trial && !(ent && ent.trialSessionId === id)) {
    const t = trialStartPatch(ent, id);
    ent = await grantEntitlement(env, email, t.patch, t.note);
  }
  if (sub && stripeSubPatch(sub, ent)) {
    ent = await grantEntitlement(env, email, { productId: 'yardscout_pro_monthly',
      stripeCustomerId: s.customer || (ent && ent.stripeCustomerId) || null }, 'checkout-session confirm ' + id);
    ent = await applyStripeSub(env, email, sub, 'checkout-session confirm');
  } else if (!entActive(ent)) {
    // No subscription object (older API shape): provisional until the
    // webhook lands; a trial only to its end, never 35 days.
    const days = trialDaysOf(env) || 7;
    ent = await grantEntitlement(env, email, {
      source: 'stripe',
      productId: 'yardscout_pro_monthly',
      expiresAt: new Date(Date.now() + (trial ? days * DAY_MS + TRIAL_GRACE_MS : SUB_PROVISIONAL_MS)).toISOString(),
      stripeCustomerId: s.customer || (ent && ent.stripeCustomerId) || null,
      ...(trial ? { trial: true, trialEndsAt: new Date(Date.now() + days * DAY_MS).toISOString() } : { trial: false }),
    }, 'checkout-session confirm ' + id);
  }
  if (s.customer) await env.ENTITLEMENTS.put('cust:' + s.customer, email);
  const token = await mintToken(env, email);
  return json({ pro: entActive(ent), email, token, expiresAt: ent.expiresAt,
    trial: !!ent.trial, trialEndsAt: ent.trial ? ent.trialEndsAt || null : null });
}

/* POST /api/ent/stripe-webhook — the durable source of truth for Stripe subs. */
async function handleStripeWebhook(req, env) {
  const rawBody = await req.text();
  const ok = await verifyStripeSignature(rawBody, req.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET);
  if (!ok) return err(400, 'bad_signature', 'Invalid Stripe signature.');

  let event;
  try { event = JSON.parse(rawBody); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  const obj = event.data && event.data.object;
  if (!obj) return json({ received: true });

  switch (event.type) {
    case 'checkout.session.completed': {
      const email = normEmail((obj.customer_details && obj.customer_details.email) || obj.customer_email);
      if (!email) { console.log('webhook: session without email', obj.id); break; }
      if (obj.customer) await env.ENTITLEMENTS.put('cust:' + obj.customer, email);
      // The subscription itself says whether this is a trial and until when
      // (customer.subscription.created can arrive before this event, while
      // no cust: mapping exists yet, so it is read here too).
      let sub = null;
      if (obj.subscription && typeof obj.subscription === 'object') sub = obj.subscription;
      else if (obj.subscription && env.STRIPE_SECRET_KEY) {
        sub = await stripe(env, 'GET', '/v1/subscriptions/' + encodeURIComponent(obj.subscription)).catch(() => null);
      }
      const trial = sessionIsTrial(obj, sub);
      let prev = await getEnt(env, email);
      if (trial && !(prev && prev.trialSessionId === obj.id)) {
        const t = trialStartPatch(prev, obj.id);
        prev = await grantEntitlement(env, email, t.patch, t.note);
      }
      const days = trialDaysOf(env) || 7;
      await grantEntitlement(env, email, {
        source: 'stripe',
        productId: 'yardscout_pro_monthly',
        // Provisional until the subscription events land; a trial only to
        // its own end, never the 35 days a paid first month gets.
        expiresAt: new Date(Date.now() + (trial ? days * DAY_MS + TRIAL_GRACE_MS : SUB_PROVISIONAL_MS)).toISOString(),
        stripeCustomerId: obj.customer || null,
        ...(trial ? { trial: true, trialEndsAt: new Date(Date.now() + days * DAY_MS).toISOString() } : { trial: false }),
      }, 'checkout.session.completed' + (trial ? ' (free trial)' : ''));
      if (sub) await applyStripeSub(env, email, sub, 'checkout.session.completed');
      break;
    }

    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const email = await env.ENTITLEMENTS.get('cust:' + obj.customer);
      if (!email) break;
      // trialing / active / past_due / unpaid / canceled ...: stripeSubPatch.
      await applyStripeSub(env, email, obj, '');
      break;
    }

    case 'customer.subscription.deleted': {
      const email = await env.ENTITLEMENTS.get('cust:' + obj.customer);
      if (!email) break;
      // A trial cancelled in the portal ends here, when the trial ends.
      const prev = await getEnt(env, email);
      await grantEntitlement(env, email, { expiresAt: isoNow(), trial: false, trialUnpaid: false },
        prev && prev.trial ? 'subscription deleted (trial ended without a payment)' : 'subscription deleted');
      break;
    }

    default:
      break; // Stripe sends many event types; unhandled ones are fine
  }
  return json({ received: true });
}

/* POST /api/ent/request-code {email}
 * Sends a 6-digit unlock code IF the email has an active entitlement. The
 * response is identical either way (no Pro-ownership oracle). */
async function handleRequestCode(req, env) {
  const body = (await readJson(req)) || {};
  const email = normEmail(body.email);
  if (!email) return err(400, 'bad_email', 'Enter a valid email address.');
  if (await rateLimited(env, 'rcip:' + clientIp(req), 10, 3600)) {
    return err(429, 'slow_down', 'Too many code requests — try again in an hour.');
  }
  if (await rateLimited(env, 'rcem:' + email, 3, 900)) {
    return err(429, 'slow_down', 'Too many codes requested for this email — wait 15 minutes.');
  }

  const generic = { ok: true, message: 'If that email has Pro, a 6-digit code is on its way. It expires in 10 minutes.' };
  const ent = await getEnt(env, email);
  if (!entActive(ent)) {
    // Same response, no email sent — an attacker can't probe who's Pro.
    return json(env.DEV_MODE === '1' ? { ...generic, dev_found: false } : generic);
  }

  const code = randomCode();
  await env.ENTITLEMENTS.put('code:' + email,
    JSON.stringify({ hash: await sha256hex(code + ':' + email), attempts: 0 }),
    { expirationTtl: CODE_TTL_S });

  try {
    await sendCodeEmail(env, email, code);
  } catch (e) {
    if (e.message === 'email_unconfigured') return err(503, 'email_off', 'Email delivery is not configured yet.');
    return err(502, 'email_failed', 'Could not send the email — try again in a minute.');
  }
  return json(env.DEV_MODE === '1' ? { ...generic, dev_found: true, dev_code: code } : generic);
}

/* POST /api/ent/redeem-code {email, code} → {pro, token, expiresAt} */
async function handleRedeemCode(req, env) {
  const body = (await readJson(req)) || {};
  const email = normEmail(body.email);
  const code = String(body.code || '').trim();
  if (!email || !/^\d{6}$/.test(code)) return err(400, 'bad_input', 'Enter the email and the 6-digit code.');
  if (await rateLimited(env, 'rdip:' + clientIp(req), 30, 3600)) {
    return err(429, 'slow_down', 'Too many attempts — try again in an hour.');
  }

  const key = 'code:' + email;
  const rec = await env.ENTITLEMENTS.get(key, 'json');
  if (!rec) return err(400, 'bad_code', 'That code is wrong or expired — request a new one.');
  if (rec.attempts >= CODE_MAX_ATTEMPTS) {
    await env.ENTITLEMENTS.delete(key);
    return err(400, 'bad_code', 'Too many wrong tries — request a new code.');
  }

  const match = timingSafeEqual(await sha256hex(code + ':' + email), rec.hash);
  if (!match) {
    await env.ENTITLEMENTS.put(key, JSON.stringify({ ...rec, attempts: rec.attempts + 1 }),
      { expirationTtl: CODE_TTL_S });
    return err(400, 'bad_code', 'That code is wrong or expired — request a new one.');
  }
  await env.ENTITLEMENTS.delete(key); // single use

  const ent = await getEnt(env, email);
  if (!entActive(ent)) return err(410, 'lapsed', 'Pro on that email has lapsed.');
  const token = await mintToken(env, email);
  return json({ pro: true, token, expiresAt: ent.expiresAt || null, source: ent.source,
    trial: !!ent.trial, trialEndsAt: (ent.trial && ent.trialEndsAt) || null });
}

/* App Store free trial: an introductory offer (offerType 1) whose discount
 * type is FREE_TRIAL (App Store Server API JWSTransaction). Older payloads
 * without offerDiscountType: an introductory transaction at price 0. Pure. */
export function appleTxIsTrial(tx) {
  if (!tx || Number(tx.offerType) !== 1) return false;
  if (tx.offerDiscountType) return tx.offerDiscountType === 'FREE_TRIAL';
  return tx.price !== undefined && Number(tx.price) === 0;
}

/* Google Play free trial: the line item's current offer phase is freeTrial
 * (subscriptionsv2 SubscriptionPurchaseLineItem.offerPhase). Pure. */
export function playLineIsTrial(line) {
  return !!(line && line.offerPhase && typeof line.offerPhase === 'object' && 'freeTrial' in line.offerPhase);
}

/* POST /api/ent/verify-ios {jws, email} → {linked}
 * The iOS app sends its StoreKit 2 signed transaction + the email the user
 * wants Pro linked to. Fully offline verification — no App Store Server API
 * keys needed. One email per Apple subscription (re-linking moves it). */
async function handleVerifyIos(req, env) {
  const body = (await readJson(req)) || {};
  const email = normEmail(body.email);
  if (!email) return err(400, 'bad_email', 'Enter a valid email address.');
  if (typeof body.jws !== 'string' || body.jws.length < 100 || body.jws.length > 60000) {
    return err(400, 'bad_jws', 'Missing or malformed transaction.');
  }
  if (await rateLimited(env, 'ios:' + clientIp(req), 20, 3600)) {
    return err(429, 'slow_down', 'Too many attempts — try again in an hour.');
  }

  let tx;
  try {
    // DEV TESTS ONLY: a test root CA can be injected via .dev.vars; it is
    // ignored unless DEV_MODE=1 (never set in production).
    const rootCaB64 = env.DEV_MODE === '1' ? env.APPLE_ROOT_CA_B64_TEST : undefined;
    tx = await verifyStoreKitJws(body.jws, { rootCaB64 });
  } catch (e) {
    console.log('verify-ios failed:', e.message);
    return err(400, 'verify_failed', 'The App Store transaction could not be verified.');
  }

  if (tx.bundleId !== (env.IOS_BUNDLE_ID || 'com.benvuolo.yardscout')) {
    return err(400, 'wrong_app', 'Transaction is for a different app.');
  }
  if (tx.productId !== (env.IOS_PRODUCT_ID || 'yardscout_pro_monthly')) {
    return err(400, 'wrong_product', 'Transaction is for a different product.');
  }
  if (tx.revocationDate) return err(400, 'revoked', 'That purchase was refunded or revoked.');
  if (tx.environment === 'Sandbox' && env.DEV_MODE !== '1' && env.ALLOW_SANDBOX_IAP !== '1') {
    return err(400, 'sandbox', 'Sandbox transactions are not accepted.');
  }
  const expiresMs = Number(tx.expiresDate || 0);
  // A free-trial transaction (the App Store introductory offer) is Pro until
  // the trial's own end and no longer: nothing was paid, so no billing-retry
  // grace on top. After the first payment the renewal transaction (sent by
  // the app's next re-link) carries the paid period.
  const trial = appleTxIsTrial(tx);
  const graceMs = trial ? 0 : SUB_GRACE_MS;
  if (!expiresMs || expiresMs + graceMs < Date.now()) {
    return err(410, 'lapsed', 'That subscription has expired.');
  }

  // One email per Apple subscription: re-linking moves Pro to the new email.
  const txId = String(tx.originalTransactionId || tx.transactionId || '');
  if (txId) {
    const prevEmail = await env.ENTITLEMENTS.get('appletx:' + txId);
    if (prevEmail && prevEmail !== email) {
      const prevEnt = await getEnt(env, prevEmail);
      if (prevEnt && prevEnt.source === 'apple_iap' && prevEnt.appleOriginalTransactionId === txId) {
        await grantEntitlement(env, prevEmail, { pro: false, expiresAt: isoNow() },
          'moved to another email (re-link)');
      }
    }
    await env.ENTITLEMENTS.put('appletx:' + txId, email);
  }

  const ent = await grantEntitlement(env, email, {
    source: 'apple_iap',
    productId: tx.productId,
    expiresAt: new Date(expiresMs + graceMs).toISOString(),
    appleOriginalTransactionId: txId || null,
    appleEnvironment: tx.environment || null,
    trial,
    trialEndsAt: trial ? new Date(expiresMs).toISOString() : null,
  }, 'verify-ios (StoreKit 2 JWS)' + (trial ? ' free trial' : ''));

  return json({ linked: true, email, expiresAt: ent.expiresAt, trial });
}

/* POST /api/ent/verify-android {purchaseToken, email, productId?} → {linked}
 * The Android app sends the Play Billing purchase token + the email the user
 * wants Pro linked to. We verify server-side with the Play Developer API
 * (purchases.subscriptionsv2.get — google-play.js); Google is the source of
 * truth, the client is never trusted. One email per Play subscription
 * (re-linking moves it) — the exact mirror of verify-ios above. */

/* subscriptionsv2 states that mean "entitled until expiryTime": ACTIVE,
 * grace period (payment retrying — matches our 3-day house grace), and
 * CANCELED (auto-renew off but the paid period hasn't ended). ON_HOLD,
 * PAUSED, EXPIRED, PENDING etc. are NOT entitled regardless of expiry. */
const PLAY_ENTITLED_STATES = [
  'SUBSCRIPTION_STATE_ACTIVE',
  'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
  'SUBSCRIPTION_STATE_CANCELED',
];

async function handleVerifyAndroid(req, env) {
  const body = (await readJson(req)) || {};
  const email = normEmail(body.email);
  if (!email) return err(400, 'bad_email', 'Enter a valid email address.');
  const purchaseToken = String(body.purchaseToken || '');
  // Play tokens are opaque url-safe strings (observed 24–200 chars); bound
  // generously but reject anything that can't possibly be one.
  if (!/^[A-Za-z0-9._-]{16,600}$/.test(purchaseToken)) {
    return err(400, 'bad_token', 'Missing or malformed purchase token.');
  }
  if (!googlePlayConfigured(env)) {
    return err(503, 'not_configured',
      'Google Play verification is not set up yet — Pro still works on this device; linking an email will be available soon.');
  }
  if (await rateLimited(env, 'and:' + clientIp(req), 20, 3600)) {
    return err(429, 'slow_down', 'Too many attempts — try again in an hour.');
  }

  let sub;
  try {
    sub = await getSubscriptionV2(env, purchaseToken);
  } catch (e) {
    console.log('verify-android failed:', e.code, e.message);
    if (e.code === 'bad_token') {
      return err(400, 'verify_failed', 'That Google Play purchase could not be verified.');
    }
    return err(502, 'google_error', 'Could not reach Google Play — try again in a minute.');
  }

  const wantProduct = env.ANDROID_PRODUCT_ID || 'yardscout_pro_monthly';
  const line = (Array.isArray(sub.lineItems) ? sub.lineItems : [])
    .find((li) => li && li.productId === wantProduct);
  if (!line) return err(400, 'wrong_product', 'Purchase is for a different product.');

  // License-tester purchases carry testPurchase — same gate as iOS Sandbox.
  if (sub.testPurchase && env.DEV_MODE !== '1' && env.ALLOW_SANDBOX_IAP !== '1') {
    return err(400, 'sandbox', 'Test purchases are not accepted.');
  }

  const state = String(sub.subscriptionState || '');
  const expiresMs = Date.parse(line.expiryTime || '') || 0;
  // In the free phase of the trial offer: ACTIVE (or CANCELED when the person
  // has cancelled; Pro runs to the trial's end either way), Pro until
  // expiryTime = the trial's end, with no grace on top (nothing was paid).
  const trial = playLineIsTrial(line);
  const graceMs = trial ? 0 : SUB_GRACE_MS;
  if (!PLAY_ENTITLED_STATES.includes(state) || !expiresMs || expiresMs + graceMs < Date.now()) {
    return err(410, 'lapsed', 'That subscription has expired or is paused.');
  }

  // One email per Play subscription: re-linking moves Pro to the new email
  // (mirror of the appletx: pinning). Keyed on a hash — purchase tokens are
  // long-lived credentials and never belong in KV keys in the clear.
  const tokHash = await sha256hex('gp:' + purchaseToken);
  const prevEmail = await env.ENTITLEMENTS.get('gptok:' + tokHash);
  if (prevEmail && prevEmail !== email) {
    const prevEnt = await getEnt(env, prevEmail);
    if (prevEnt && prevEnt.source === 'google_play' && prevEnt.googleTokenHash === tokHash) {
      await grantEntitlement(env, prevEmail, { pro: false, expiresAt: isoNow() },
        'moved to another email (re-link)');
    }
  }
  await env.ENTITLEMENTS.put('gptok:' + tokHash, email);
  // Resubscribe/plan-change mints a NEW token pointing at the old one —
  // retire the old pin so a dead token can't be re-linked later.
  if (sub.linkedPurchaseToken) {
    await env.ENTITLEMENTS.delete('gptok:' + await sha256hex('gp:' + sub.linkedPurchaseToken));
  }

  const ent = await grantEntitlement(env, email, {
    source: 'google_play',
    productId: wantProduct,
    expiresAt: new Date(expiresMs + graceMs).toISOString(),
    googleTokenHash: tokHash,
    googleOrderId: sub.latestOrderId || null,
    trial,
    trialEndsAt: trial ? new Date(expiresMs).toISOString() : null,
  }, 'verify-android (subscriptionsv2 ' + state.replace('SUBSCRIPTION_STATE_', '') + (trial ? ', free trial' : '') + ')');

  return json({ linked: true, email, expiresAt: ent.expiresAt, trial });
}

/* GET /api/ent/status?token=… → {pro, expiresAt, source}
 * Device re-validation. Token-gated (no raw-email oracle). */
async function handleStatus(req, env, url) {
  const token = url.searchParams.get('token') || '';
  if (!/^[0-9a-f]{64}$/.test(token)) return err(400, 'bad_token', 'Invalid token.');
  if (await rateLimited(env, 'st:' + clientIp(req), 60, 3600)) {
    return err(429, 'slow_down', 'Too many checks — try again later.');
  }
  const rec = await env.ENTITLEMENTS.get('tok:' + token, 'json');
  if (!rec) return json({ pro: false, token_valid: false });
  const ent = await getEnt(env, rec.email);
  return json({ pro: entActive(ent), expiresAt: (ent && ent.expiresAt) || null, source: (ent && ent.source) || null,
    trial: !!(ent && ent.trial && entActive(ent)), trialEndsAt: (ent && ent.trial && ent.trialEndsAt) || null });
}

/* POST /api/ent/portal {token} → {url}
 * Stripe customer portal (cancel / card / invoices) — token-gated so only a
 * device that proved email ownership can manage the subscription. */
async function handlePortal(req, env) {
  if (!env.STRIPE_SECRET_KEY) return err(503, 'billing_off', 'Billing is not configured.');
  const body = (await readJson(req)) || {};
  const token = String(body.token || '');
  if (!/^[0-9a-f]{64}$/.test(token)) return err(400, 'bad_token', 'Invalid token.');
  const rec = await env.ENTITLEMENTS.get('tok:' + token, 'json');
  if (!rec) return err(401, 'bad_token', 'Unlock Pro on this device first.');
  const ent = await getEnt(env, rec.email);
  if (!ent || !ent.stripeCustomerId) return err(404, 'no_customer', 'No web billing on that email (App Store subscriptions are managed in iOS Settings).');
  const appUrl = (env.ENT_APP_URL || 'https://yardscout.io').replace(/\/+$/, '') + '/';
  const session = await stripe(env, 'POST', '/v1/billing_portal/sessions', {
    customer: ent.stripeCustomerId,
    return_url: appUrl,
  }).catch((e) => ({ __err: e.message }));
  if (session.__err) return err(502, 'stripe_error', session.__err);
  return json({ url: session.url });
}

/* GET /api/ent/config → {billing} — lets the web UI show the purchase button
 * only once Stripe is actually configured (no broken button pre-launch). */
function handleConfig(env) {
  const billing = !!(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_PRO);
  // trialDays > 0: the web sheet may offer "Start N-day free trial" (to a
  // browser that never had one); 0 = today's "Get Pro" wording.
  const trialDays = billing ? trialDaysOf(env) : 0;
  return new Response(JSON.stringify({ billing, trialDays }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300', ...corsHeaders() },
  });
}

/* ---------- router ---------- */

/* ---------- Owner comps: POST /api/ent/admin/grant ----------
 * Hardcode a friend into Pro (or take it back). Guarded by the
 * ENT_ADMIN_SECRET Worker secret (header x-ent-admin); 503 until it is set so
 * the route is inert on a fresh deploy. The grant lands in the same KV record
 * every store purchase uses, so the friend unlocks like any Pro member:
 * Pro sheet → "Already have Pro?" → their email → 6-digit code — on web,
 * iPhone and Android alike.
 *   { email, months?: 12, expires_at?: ISO, revoke?: false, note?: "friend" } */
async function handleAdminGrant(req, env) {
  if (!env.ENT_ADMIN_SECRET) return err(503, 'not_configured', 'ENT_ADMIN_SECRET is not set.');
  const given = req.headers.get('x-ent-admin') || '';
  if (!given || !timingSafeEqual(given, env.ENT_ADMIN_SECRET)) return err(401, 'unauthorized', 'Bad admin secret.');
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  const email = normEmail(body.email);
  if (!email) return err(400, 'bad_email', 'Valid email required.');
  const note = String(body.note || 'owner comp').slice(0, 120);
  if (body.revoke) {
    const ent = await grantEntitlement(env, email, { pro: false, expiresAt: isoNow() }, 'comp revoked: ' + note);
    return json({ ok: true, email, pro: entActive(ent), expiresAt: ent.expiresAt });
  }
  let expiresAt = null;
  if (body.expires_at) {
    if (Number.isNaN(Date.parse(body.expires_at))) return err(400, 'bad_date', 'expires_at must be an ISO date.');
    expiresAt = new Date(body.expires_at).toISOString();
  } else if (body.months !== undefined && body.months !== null && body.months !== '') {
    const m = Number(body.months);
    if (!Number.isFinite(m) || m <= 0 || m > 120) return err(400, 'bad_months', 'months must be 1-120.');
    const d = new Date(); d.setMonth(d.getMonth() + Math.round(m)); expiresAt = d.toISOString();
  }
  const ent = await grantEntitlement(env, email, { pro: true, expiresAt, source: 'comp' }, 'comp: ' + note);
  return json({ ok: true, email, pro: entActive(ent), expiresAt: ent.expiresAt || null, source: ent.source });
}

export async function handleEntitlements(req, env, url) {
  REQ_ORIGIN = req.headers.get('origin');
  REQ_ACRH = req.headers.get('access-control-request-headers');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() });
  const route = url.pathname.replace(/^\/api\/ent\//, '');
  try {
    if (req.method === 'GET' && route === 'config') return handleConfig(env);
    if (req.method === 'POST' && route === 'checkout') return await handleCheckout(req, env);
    if (req.method === 'GET' && route === 'checkout-session') return await handleCheckoutSession(req, env, url);
    if (req.method === 'POST' && route === 'stripe-webhook') return await handleStripeWebhook(req, env);
    if (req.method === 'POST' && route === 'request-code') return await handleRequestCode(req, env);
    if (req.method === 'POST' && route === 'redeem-code') return await handleRedeemCode(req, env);
    if (req.method === 'POST' && route === 'verify-ios') return await handleVerifyIos(req, env);
    if (req.method === 'POST' && route === 'verify-android') return await handleVerifyAndroid(req, env);
    if (req.method === 'GET' && route === 'status') return await handleStatus(req, env, url);
    if (req.method === 'POST' && route === 'portal') return await handlePortal(req, env);
    if (req.method === 'POST' && route === 'admin/grant') return await handleAdminGrant(req, env);
  } catch (e) {
    console.log('entitlements error', route, e.message);
    return err(500, 'internal', 'Something went wrong — try again.');
  }
  return err(404, 'not_found', 'No such endpoint.');
}
