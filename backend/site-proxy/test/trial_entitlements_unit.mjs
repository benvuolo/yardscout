/* Unit test: free trials in the entitlement API (billing/free-trial-1130).
 * Runs the real handleEntitlements (src/entitlements.js) in node with an
 * in-memory KV and stubbed outside calls (Stripe, Google; an Apple-shaped
 * JWS signed by a throwaway test chain from make-test-jws.mjs, accepted only
 * under DEV_MODE). Nothing leaves this process.
 *
 *   Stripe checkout   the trial (trial_period_days, card collected, cancel
 *                     without a card) only when the client asked for it and
 *                     STRIPE_TRIAL_DAYS is on; never for a known email that
 *                     had a web trial; config reports trialDays
 *   confirm           a $0 trial checkout IS Pro (no_payment_required), to
 *                     the trial end, marked trial, trial use remembered
 *   webhooks          trialing -> Pro; cancelled trial -> Pro to its end, then
 *                     deleted -> not Pro; converted -> paid; failed first
 *                     charge (past_due) -> only the 3-day grace; unpaid -> off;
 *                     a second trial for the same email is noted
 *   Apple / Google    a store free trial links Pro to the trial's own end (no
 *                     grace); a paid period keeps its 3-day grace
 *
 * Run: node backend/site-proxy/test/trial_entitlements_unit.mjs */
import { execFileSync } from 'node:child_process';
import { createHmac, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleEntitlements, checkoutParams, stripeSubPatch, trialDaysOf, appleTxIsTrial, playLineIsTrial,
} from '../src/entitlements.js';

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { if (ok) passes++; else failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); };
const DAY = 86400000;
const near = (a, b, tol = 120000) => Math.abs(a - b) <= tol;

/* ---------- in-memory KV ---------- */
const store = new Map();
const kv = {
  get: async (k, type) => { const v = store.has(k) ? store.get(k) : null; return v == null ? null : (type === 'json' ? JSON.parse(v) : v); },
  put: async (k, v) => { store.set(k, String(v)); },
  delete: async (k) => { store.delete(k); },
  list: async ({ prefix }) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
};
const ent = (email) => (store.has('ent:' + email) ? JSON.parse(store.get('ent:' + email)) : null);
const proNow = (email) => { const e = ent(email); return !!(e && e.pro && (!e.expiresAt || Date.parse(e.expiresAt) > Date.now())); };

/* ---------- test Apple chain + Google key ---------- */
const HERE = fileURLToPath(new URL('.', import.meta.url));
const OUT = mkdtempSync(join(tmpdir(), 'ys-trial-'));
const jws = (over, name) => {
  execFileSync(process.execPath, [join(HERE, 'make-test-jws.mjs'), OUT, JSON.stringify(over), name], { stdio: 'ignore' });
  return readFileSync(join(OUT, name), 'utf8').trim();
};
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

const WHSEC = 'whsec_unit_test_only';
const env = {
  ENTITLEMENTS: kv, DEV_MODE: '1', ENT_APP_URL: 'https://yardscout.io/',
  STRIPE_SECRET_KEY: 'sk_test_unit_dummy', STRIPE_PRICE_PRO: 'price_unit_test', STRIPE_TRIAL_DAYS: '7', STRIPE_WEBHOOK_SECRET: WHSEC,
  GOOGLE_SA_EMAIL: 'unit-test@example.iam.gserviceaccount.com', GOOGLE_SA_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  GOOGLE_TOKEN_URL_TEST: 'https://mock-google.test/token', GOOGLE_PLAY_API_URL_TEST: 'https://mock-google.test',
};

/* ---------- stubbed outside calls ---------- */
const stripeCalls = [];
const sessions = {};      // id -> checkout session (subscription expanded)
const subs = {};          // id -> subscription
const playSubs = {};      // purchase token -> subscriptionsv2 body
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  const ok = (obj) => new Response(JSON.stringify(obj), { status: 200, headers: { 'content-type': 'application/json' } });
  if (u.startsWith('https://api.stripe.com/')) {
    const path = u.slice('https://api.stripe.com'.length);
    const body = opts.body ? Object.fromEntries(new URLSearchParams(String(opts.body))) : null;
    stripeCalls.push({ method: opts.method || 'GET', path, body });
    if (path === '/v1/checkout/sessions' && opts.method === 'POST') return ok({ id: 'cs_new', url: 'https://checkout.stripe.test/cs_new' });
    let m = /^\/v1\/checkout\/sessions\/([^?]+)/.exec(path);
    if (m && sessions[m[1]]) return ok(sessions[m[1]]);
    m = /^\/v1\/subscriptions\/([^?]+)/.exec(path);
    if (m && subs[m[1]]) return ok(subs[m[1]]);
    return new Response(JSON.stringify({ error: { message: 'no such object' } }), { status: 404 });
  }
  if (u === env.GOOGLE_TOKEN_URL_TEST) return ok({ access_token: 'mock-access', expires_in: 3600 });
  if (u.startsWith(env.GOOGLE_PLAY_API_URL_TEST)) {
    const tok = decodeURIComponent(u.split('/tokens/')[1] || '');
    return playSubs[tok] ? ok(playSubs[tok]) : new Response(JSON.stringify({ error: { message: 'bad token' } }), { status: 400 });
  }
  return new Response('unexpected ' + u, { status: 599 });
};

let ip = 0;
async function call(method, route, body, envOver = {}, headers = {}) {
  const url = new URL('https://yardscout.io/api/ent/' + route);
  // A new client address per call keeps the per-IP limits out of the way.
  const req = new Request(url, { method, body: body == null ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
    headers: { 'cf-connecting-ip': '10.0.0.' + (++ip % 250), ...headers } });
  const r = await handleEntitlements(req, { ...env, ...envOver }, url);
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
function webhook(event) {
  const raw = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac('sha256', WHSEC).update(`${t}.${raw}`).digest('hex');
  return call('POST', 'stripe-webhook', raw, {}, { 'stripe-signature': `t=${t},v1=${sig}` });
}
const S = (ms) => Math.floor(ms / 1000);

try {
  /* ---------- config + checkout ---------- */
  check('trialDaysOf: "7" on; "0", "31", junk, missing off',
    trialDaysOf({ STRIPE_TRIAL_DAYS: '7' }) === 7 && trialDaysOf({ STRIPE_TRIAL_DAYS: '0' }) === 0 && trialDaysOf({ STRIPE_TRIAL_DAYS: '31' }) === 0
    && trialDaysOf({ STRIPE_TRIAL_DAYS: 'x' }) === 0 && trialDaysOf({}) === 0);
  let r = await call('GET', 'config');
  check('config: billing on, trialDays 7', r.data.billing === true && r.data.trialDays === 7, JSON.stringify(r.data));
  r = await call('GET', 'config', null, { STRIPE_TRIAL_DAYS: '0' });
  check('config: trial off -> trialDays 0', r.data.trialDays === 0, JSON.stringify(r.data));
  r = await call('GET', 'config', null, { STRIPE_SECRET_KEY: '' });
  check('config: billing off -> no trial either', r.data.billing === false && r.data.trialDays === 0, JSON.stringify(r.data));

  const p = checkoutParams(env, { trialDays: 7 });
  check('checkoutParams with a trial: subscription, Pro price, 7 days, card always, cancel without a card',
    p.mode === 'subscription' && p['line_items[0][price]'] === 'price_unit_test' && p['subscription_data[trial_period_days]'] === 7
    && p.payment_method_collection === 'always' && p['subscription_data[trial_settings][end_behavior][missing_payment_method]'] === 'cancel', JSON.stringify(p));
  const p0 = checkoutParams(env, { trialDays: 0 });
  check('checkoutParams without a trial: no trial keys at all', !Object.keys(p0).some((k) => /trial|payment_method_collection/.test(k)), JSON.stringify(p0));

  stripeCalls.length = 0;
  r = await call('POST', 'checkout', { trial: true });
  let sent = stripeCalls.find((c) => c.path === '/v1/checkout/sessions');
  check('checkout {trial:true}: Stripe gets trial_period_days=7 and payment_method_collection=always',
    r.status === 200 && r.data.trial === true && sent && sent.body['subscription_data[trial_period_days]'] === '7' && sent.body.payment_method_collection === 'always',
    JSON.stringify([r, sent && sent.body]));
  stripeCalls.length = 0;
  r = await call('POST', 'checkout', {});
  sent = stripeCalls.find((c) => c.path === '/v1/checkout/sessions');
  check('checkout {} (the button said "Get Pro"): no trial', r.data.trial === false && sent && !('subscription_data[trial_period_days]' in sent.body), JSON.stringify(sent && sent.body));
  stripeCalls.length = 0;
  r = await call('POST', 'checkout', { trial: true }, { STRIPE_TRIAL_DAYS: '0' });
  sent = stripeCalls.find((c) => c.path === '/v1/checkout/sessions');
  check('checkout {trial:true} with the trial off: no trial', r.data.trial === false && !('subscription_data[trial_period_days]' in sent.body));
  store.set('ent:had@trial.test', JSON.stringify({ pro: false, source: 'stripe', trialUsedAt: '2026-10-01T00:00:00Z', expiresAt: '2026-10-09T00:00:00Z' }));
  stripeCalls.length = 0;
  r = await call('POST', 'checkout', { trial: true, email: 'had@trial.test' });
  sent = stripeCalls.find((c) => c.path === '/v1/checkout/sessions');
  check('checkout for an email that had a web trial: no second trial', r.data.trial === false && !('subscription_data[trial_period_days]' in sent.body), JSON.stringify(r.data));

  /* ---------- confirm on return from Stripe ---------- */
  const now = Date.now();
  const trialEnd = now + 7 * DAY;
  subs.sub_t1 = { id: 'sub_t1', customer: 'cus_t1', status: 'trialing', trial_start: S(now), trial_end: S(trialEnd),
    cancel_at_period_end: false, items: { data: [{ current_period_start: S(now), current_period_end: S(trialEnd) }] } };
  sessions.cs_trial1 = { id: 'cs_trial1', status: 'complete', payment_status: 'no_payment_required', mode: 'subscription', customer: 'cus_t1',
    customer_details: { email: 'trial1@users.test' }, subscription: subs.sub_t1 };
  r = await call('GET', 'checkout-session?id=cs_trial1');
  const e1 = ent('trial1@users.test');
  check('confirm: a $0 trial checkout is Pro (not unpaid-and-locked)', r.data.pro === true && proNow('trial1@users.test'), JSON.stringify(r.data));
  check('confirm: says trial with its end date', r.data.trial === true && near(Date.parse(r.data.trialEndsAt), trialEnd, 1500), JSON.stringify(r.data));
  check('confirm: Pro to the trial end + 1 day (not 35 days)', e1 && near(Date.parse(e1.expiresAt), trialEnd + DAY, 1500), e1 && e1.expiresAt);
  check('confirm: trial use remembered (once per person)', e1 && !!e1.trialUsedAt && e1.trialSessionId === 'cs_trial1' && e1.trial === true);
  const token1 = r.data.token;
  r = await call('GET', 'status?token=' + token1);
  check('status during the trial: pro, trial, trialEndsAt', r.data.pro === true && r.data.trial === true && !!r.data.trialEndsAt, JSON.stringify(r.data));
  sessions.cs_paid = { id: 'cs_paid', status: 'complete', payment_status: 'paid', mode: 'subscription', customer: 'cus_p',
    customer_details: { email: 'paid@users.test' }, subscription: { id: 'sub_p', customer: 'cus_p', status: 'active',
      items: { data: [{ current_period_start: S(now), current_period_end: S(now + 30 * DAY) }] } } };
  r = await call('GET', 'checkout-session?id=cs_paid');
  check('confirm without a trial: paid, not a trial, period end + 3 days', r.data.pro === true && r.data.trial === false
    && near(Date.parse(ent('paid@users.test').expiresAt), now + 33 * DAY, 1500), JSON.stringify(r.data));

  /* ---------- webhooks: trial lifecycles ---------- */
  // A: trial started by webhook (subscription fetched), cancelled in the portal, ended.
  subs.sub_a = { id: 'sub_a', customer: 'cus_a', status: 'trialing', trial_start: S(now), trial_end: S(trialEnd), cancel_at_period_end: false,
    items: { data: [{ current_period_start: S(now), current_period_end: S(trialEnd) }] } };
  await webhook({ type: 'checkout.session.completed', data: { object: { id: 'cs_a', mode: 'subscription', payment_status: 'no_payment_required',
    customer: 'cus_a', subscription: 'sub_a', customer_details: { email: 'a@users.test' } } } });
  let ea = ent('a@users.test');
  check('webhook checkout (trial): Pro, trial, to the trial end + 1 day', proNow('a@users.test') && ea.trial === true && near(Date.parse(ea.expiresAt), trialEnd + DAY, 1500), JSON.stringify(ea));
  await webhook({ type: 'customer.subscription.updated', data: { object: { ...subs.sub_a, cancel_at_period_end: true } } });
  ea = ent('a@users.test');
  check('trial cancelled in the portal: still Pro until the trial ends', proNow('a@users.test') && ea.trial === true && ea.cancelAtPeriodEnd === true, JSON.stringify(ea));
  await webhook({ type: 'customer.subscription.deleted', data: { object: { ...subs.sub_a, status: 'canceled' } } });
  ea = ent('a@users.test');
  check('cancelled trial ends: not Pro, no longer a trial, nothing paid', !proNow('a@users.test') && ea.trial === false
    && ea.history.some((h) => /trial ended without a payment/.test(h.note)), JSON.stringify(ea.history.slice(-2)));

  // B: trial converts (first payment).
  subs.sub_b = { id: 'sub_b', customer: 'cus_b', status: 'trialing', trial_start: S(now), trial_end: S(trialEnd), items: { data: [{ current_period_end: S(trialEnd) }] } };
  await webhook({ type: 'checkout.session.completed', data: { object: { id: 'cs_b', mode: 'subscription', payment_status: 'no_payment_required',
    customer: 'cus_b', subscription: 'sub_b', customer_details: { email: 'b@users.test' } } } });
  await webhook({ type: 'customer.subscription.updated', data: { object: { id: 'sub_b', customer: 'cus_b', status: 'active',
    items: { data: [{ current_period_start: S(trialEnd), current_period_end: S(trialEnd + 30 * DAY) }] } } } });
  const eb = ent('b@users.test');
  check('trial converts: paid now (trial false), Pro to the paid period end + 3 days',
    proNow('b@users.test') && eb.trial === false && near(Date.parse(eb.expiresAt), trialEnd + 33 * DAY, 1500)
    && eb.history.some((h) => /trial converted/.test(h.note)), JSON.stringify(eb));

  // C: the first charge after the trial fails (past_due), then unpaid.
  const pastStart = now - 2 * DAY;   // the trial ended two days ago
  subs.sub_c = { id: 'sub_c', customer: 'cus_c', status: 'trialing', trial_end: S(pastStart), items: { data: [{ current_period_end: S(pastStart) }] } };
  store.set('cust:cus_c', 'c@users.test');
  store.set('ent:c@users.test', JSON.stringify({ pro: true, source: 'stripe', trial: true, expiresAt: new Date(now + DAY).toISOString(), history: [] }));
  await webhook({ type: 'customer.subscription.updated', data: { object: { id: 'sub_c', customer: 'cus_c', status: 'past_due',
    items: { data: [{ current_period_start: S(pastStart), current_period_end: S(pastStart + 30 * DAY) }] } } } });
  const ec = ent('c@users.test');
  check('failed first charge (past_due): Pro only for the 3-day retry grace from the charge, not a free month',
    proNow('c@users.test') && ec.trial === false && near(Date.parse(ec.expiresAt), pastStart + 3 * DAY, 1500), JSON.stringify(ec));
  await webhook({ type: 'customer.subscription.updated', data: { object: { id: 'sub_c', customer: 'cus_c', status: 'unpaid',
    items: { data: [{ current_period_start: S(pastStart), current_period_end: S(pastStart + 30 * DAY) }] } } } });
  check('unpaid after the retries: not Pro', !proNow('c@users.test'));

  // D: the same email starts a second web trial (Checkout could not know the email).
  subs.sub_d2 = { id: 'sub_d2', customer: 'cus_d2', status: 'trialing', trial_end: S(trialEnd), items: { data: [{ current_period_end: S(trialEnd) }] } };
  store.set('ent:d@users.test', JSON.stringify({ pro: false, source: 'stripe', trialUsedAt: '2026-11-01T00:00:00.000Z', trialSessionId: 'cs_d1', trialCount: 1, history: [] }));
  await webhook({ type: 'checkout.session.completed', data: { object: { id: 'cs_d2', mode: 'subscription', payment_status: 'no_payment_required',
    customer: 'cus_d2', subscription: 'sub_d2', customer_details: { email: 'd@users.test' } } } });
  const ed = ent('d@users.test');
  check('a repeat web trial is recorded (count 2, history note), first-use date kept',
    ed.trialCount === 2 && ed.trialUsedAt === '2026-11-01T00:00:00.000Z' && ed.history.some((h) => /repeat web trial/.test(h.note)), JSON.stringify(ed));
  const before = ed.history.length;
  await webhook({ type: 'checkout.session.completed', data: { object: { id: 'cs_d2', mode: 'subscription', payment_status: 'no_payment_required',
    customer: 'cus_d2', subscription: 'sub_d2', customer_details: { email: 'd@users.test' } } } });
  check('the same session delivered twice counts once', ent('d@users.test').trialCount === 2 && !ent('d@users.test').history.slice(before).some((h) => /repeat/.test(h.note)));

  // E: a paid checkout with no subscription object (older event shape) keeps the old provisional 35 days.
  await webhook({ type: 'checkout.session.completed', data: { object: { id: 'cs_e', mode: 'subscription', payment_status: 'paid',
    customer: 'cus_e', customer_details: { email: 'e@users.test' } } } });
  check('paid checkout, no subscription in the event: provisional 35 days, not a trial',
    near(Date.parse(ent('e@users.test').expiresAt), Date.now() + 35 * DAY, 3000) && ent('e@users.test').trial === false);

  /* ---------- stripeSubPatch edge cases ---------- */
  check('stripeSubPatch: incomplete -> no change', stripeSubPatch({ id: 's', status: 'incomplete' }, null) === null);
  check('stripeSubPatch: trialing with no end -> no change', stripeSubPatch({ id: 's', status: 'trialing' }, null) === null);
  // Trials to paid (2026-12-22): trialPaidAt is set by the first paid month only.
  const P = [{ current_period_start: S(now), current_period_end: S(now + 30 * DAY) }];
  const paid = stripeSubPatch({ id: 's', status: 'active', items: { data: P } }, { trial: true, trialUsedAt: 'x' }, now).patch;
  check('stripeSubPatch: active after a trial sets trialPaidAt', near(Date.parse(paid.trialPaidAt), now, 1500), JSON.stringify(paid));
  check('stripeSubPatch: a renewal, or a purchase long after an unpaid trial, does not', [{ trial: false, trialUsedAt: 'x' }, null, { trialUsedAt: 'x', trialPaidAt: '2026-01-01' }]
    .every((prev) => !('trialPaidAt' in stripeSubPatch({ id: 's', status: 'active', items: { data: P } }, prev, now).patch)));
  const back = stripeSubPatch({ id: 's', status: 'past_due', items: { data: P } }, { trial: false, trialPaidAt: new Date(now - 3600e3).toISOString() }, now);
  check('stripeSubPatch: the first charge failing within the hour takes it back', back.patch.trialPaidAt === null && back.patch.trialUnpaid === true && /first charge/.test(back.note), JSON.stringify(back));
  check('stripeSubPatch: ... and the retry succeeding sets it', !!stripeSubPatch({ id: 's', status: 'active', items: { data: P } }, back.patch, now).patch.trialPaidAt);
  check('stripeSubPatch: a later renewal failing leaves it', !('trialPaidAt' in stripeSubPatch({ id: 's', status: 'past_due', items: { data: P } }, { trialPaidAt: new Date(now - 30 * DAY).toISOString() }, now).patch));
  const pd = stripeSubPatch({ id: 's', status: 'past_due', items: { data: [{ current_period_start: S(now), current_period_end: S(now + 30 * DAY) }] } }, null, now);
  check('stripeSubPatch: past_due grace = 3 days from the unpaid period start', near(Date.parse(pd.patch.expiresAt), now + 3 * DAY, 1500));

  /* ---------- Apple: a StoreKit free-trial transaction ---------- */
  const tExp = Date.now() + 7 * DAY;
  const jTrial = jws({ offerType: 1, offerDiscountType: 'FREE_TRIAL', price: 0, expiresDate: tExp, transactionId: '2000000000000101', originalTransactionId: '2000000000000101' }, 'trial.txt');
  env.APPLE_ROOT_CA_B64_TEST = readFileSync(join(OUT, 'root_b64.txt'), 'utf8').trim();
  r = await call('POST', 'verify-ios', { email: 'ios-trial@users.test', jws: jTrial });
  let ei = ent('ios-trial@users.test');
  check('verify-ios free trial: linked, trial, Pro to the trial end exactly (no grace)',
    r.data.linked === true && r.data.trial === true && ei.trial === true && Date.parse(ei.expiresAt) === tExp, JSON.stringify([r.data, ei && ei.expiresAt]));
  const jTrialOld = jws({ offerType: 1, price: 0, expiresDate: Date.now() - 3600000, transactionId: '2000000000000102', originalTransactionId: '2000000000000102' }, 'trial-old.txt');
  r = await call('POST', 'verify-ios', { email: 'ios-trial2@users.test', jws: jTrialOld });
  check('verify-ios trial that ended an hour ago (cancelled): lapsed, no 3-day grace', r.status === 410 && r.data.error === 'lapsed', JSON.stringify(r));
  const jPaidOld = jws({ expiresDate: Date.now() - 3600000, transactionId: '2000000000000103', originalTransactionId: '2000000000000103' }, 'paid-old.txt');
  r = await call('POST', 'verify-ios', { email: 'ios-paid@users.test', jws: jPaidOld });
  check('verify-ios paid period that ended an hour ago: still linked (billing-retry grace)', r.data.linked === true && r.data.trial === false, JSON.stringify(r.data));
  check('appleTxIsTrial: FREE_TRIAL yes; pay-as-you-go no; promo no; old payload price 0 yes',
    appleTxIsTrial({ offerType: 1, offerDiscountType: 'FREE_TRIAL' }) && !appleTxIsTrial({ offerType: 1, offerDiscountType: 'PAY_AS_YOU_GO', price: 0 })
    && !appleTxIsTrial({ offerType: 2, offerDiscountType: 'FREE_TRIAL' }) && appleTxIsTrial({ offerType: 1, price: 0 }) && !appleTxIsTrial({}));

  /* ---------- Google Play: subscriptionsv2 in the free phase ---------- */
  const line = (exp, phase) => ({ productId: 'yardscout_pro_monthly', expiryTime: new Date(exp).toISOString(), offerPhase: phase,
    offerDetails: { basePlanId: 'monthly', offerId: phase && phase.freeTrial ? 'free-trial-7d' : undefined } });
  const gsub = (state, l) => ({ subscriptionState: state, latestOrderId: 'GPA.0000-unit-test', lineItems: [l] });
  playSubs['tok-trial-active-00000'] = gsub('SUBSCRIPTION_STATE_ACTIVE', line(tExp, { freeTrial: {} }));
  playSubs['tok-trial-canceled-000'] = gsub('SUBSCRIPTION_STATE_CANCELED', line(tExp, { freeTrial: {} }));
  playSubs['tok-trial-ended-000000'] = gsub('SUBSCRIPTION_STATE_CANCELED', line(Date.now() - 3600000, { freeTrial: {} }));
  playSubs['tok-paid-ended-0000000'] = gsub('SUBSCRIPTION_STATE_IN_GRACE_PERIOD', line(Date.now() - 3600000, { basePrice: {} }));
  r = await call('POST', 'verify-android', { email: 'and-trial@users.test', purchaseToken: 'tok-trial-active-00000' });
  const eg = ent('and-trial@users.test');
  check('verify-android free phase (ACTIVE): linked, trial, Pro to the trial end exactly',
    r.data.linked === true && r.data.trial === true && Date.parse(eg.expiresAt) === tExp, JSON.stringify([r.data, eg && eg.expiresAt]));
  r = await call('POST', 'verify-android', { email: 'and-trial2@users.test', purchaseToken: 'tok-trial-canceled-000' });
  check('verify-android trial cancelled, not over (CANCELED): Pro until the trial ends', r.data.linked === true && r.data.trial === true, JSON.stringify(r.data));
  r = await call('POST', 'verify-android', { email: 'and-trial3@users.test', purchaseToken: 'tok-trial-ended-000000' });
  check('verify-android trial ended an hour ago: lapsed, no grace', r.status === 410, JSON.stringify(r));
  r = await call('POST', 'verify-android', { email: 'and-paid@users.test', purchaseToken: 'tok-paid-ended-0000000' });
  check('verify-android paid, in grace, an hour past expiry: still linked', r.data.linked === true && r.data.trial === false, JSON.stringify(r.data));
  check('playLineIsTrial: freeTrial phase only', playLineIsTrial({ offerPhase: { freeTrial: {} } }) && !playLineIsTrial({ offerPhase: { basePrice: {} } }) && !playLineIsTrial({}));
} catch (e) {
  check('harness ran to the end', false, String(e && e.stack || e).split('\n').slice(0, 5).join(' | '));
} finally {
  rmSync(OUT, { recursive: true, force: true });
}
console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
