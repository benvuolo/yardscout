/* Unit test: the Pro sheet's free-trial wording (billing/free-trial-1130).
 * Loads the REAL functions out of docs/app.js into a vm context.
 *
 *   eligible    the store reports the free intro offer (iOS: Apple says this
 *               Apple ID is eligible; Android: Play lists the trial offer):
 *               "Start 7-day free trial" + "Free for 7 days, then $8.99/month.
 *               Cancel ... and you won't be charged." with the store's own
 *               (localized) price, whether the period comes as 1 week, 7 days
 *               or "7 day", from the 1.13.4 plugins or the older ones
 *   not         no intro keys: no trial wording (the caller keeps
 *   eligible    "Subscribe — $8.99/mo"); a paid intro price keeps its old
 *               wording; a free month is not called a "7-day" trial
 *   web         offered only with the server's trialDays on, this browser
 *               never had a web trial or web Pro, and not Pro now
 *   fine print  the store terms under Restore name the trial, the price after
 *               it and how to cancel; without a trial they are today's text
 *   counting    a trial start is the outcome 'trial' and the event
 *               'trial-started', never 'bought' / 'pro-converted'
 *
 * Run: node backend/test/trial_sheet_unit.mjs   (APP_JS=<path> tests another
 * copy, e.g. origin/main's, to see it fail). */
import fs from 'node:fs';
import vm from 'node:vm';

const APP = process.env.APP_JS || new URL('../../docs/app.js', import.meta.url);
const HTML = new URL('../../docs/index.html', import.meta.url);
const src = fs.readFileSync(APP, 'utf8');
const lines = src.split('\n');

let failures = 0, passes = 0;
const check = (name, ok, detail = '') => {
  if (ok) passes++; else failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`);
};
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
  const end = lines.findIndex((l, i) => i > start && /^[}\]]\)?;/.test(l));
  return end < 0 ? null : lines.slice(start, end + 1).join('\n');
}

const FNS = ['escapeHtml', 'introPeriodDays', 'introIsFreeTrial', 'billingUnitOf', 'trialOfferText', 'webTrialOffered',
  'iapNoteHtml', 'introOfferText', 'proTrialLine', 'checkoutOutcomeOf'];
const CONSTS = ['FUNNEL_EVENTS', 'CHECKOUT_OUTCOMES'];
let code = '';
for (const n of FNS) { const f = fn(n); check(`app.js has function ${n}`, !!f); code += (f || '') + '\n'; }
for (const n of CONSTS) { const c = konst(n); check(`app.js has const ${n}`, !!c); code += (c || '') + '\n'; }
code += `globalThis.__t = { ${FNS.join(', ')}, ${CONSTS.join(', ')} };`;
const ctx = {};
vm.createContext(ctx);
try { vm.runInContext(code, ctx); } catch (e) { check('functions load', false, String(e)); }
const T = ctx.__t || {};
if (!T.introOfferText) { console.log(`\n${passes} passed, ${failures} failed`); process.exit(1); }

const RSQ = '’';
const IOS_LINE = `Free for 7 days, then $8.99/month. Cancel at least 24 hours before it ends and you won${RSQ}t be charged.`;
const AND_LINE = `Free for 7 days, then $8.99/month. Cancel before it ends and you won${RSQ}t be charged.`;

/* ---- eligible: the store reports the free intro offer ---- */
const iosNew = { available: true, price: '$8.99', period: '1 month', periodUnit: 'month', introPrice: 'Free',
  introPeriod: '1 week', introCycles: 1, introMode: 'freeTrial', introUnit: 'week', introValue: 1, introDays: 7 };
let o = T.introOfferText(iosNew, 'ios');
check('iOS eligible (1.13.4 plugin): button "Start 7-day free trial"', o && o.button === 'Start 7-day free trial', JSON.stringify(o));
check('iOS eligible: line names the price after the trial and the 24-hour cancel rule', o && o.line === IOS_LINE, o && o.line);
check('iOS eligible: the price is bold in the HTML line', o && o.lineHtml.includes('<strong>$8.99/month</strong>'), o && o.lineHtml);
check('iOS eligible: marked as a trial of 7 days', o && o.trial === true && o.days === 7);

for (const [what, p] of [
  ['older iOS plugin, "1 week"', { price: '$8.99', period: '1 month', introPrice: 'Free', introPeriod: '1 week', introCycles: 1 }],
  ['older iOS plugin, StoreKit says 7 days ("7 day")', { price: '$8.99', period: '1 month', introPrice: 'Free', introPeriod: '7 day', introCycles: 1 }],
  ['StoreKit 7 days, new plugin', { price: '$8.99', periodUnit: 'month', introPrice: 'Free', introPeriod: '7 day', introCycles: 1, introMode: 'freeTrial', introDays: 7 }],
]) {
  o = T.introOfferText(p, 'ios');
  check(`iOS ${what}: "Start 7-day free trial" + the full line`, o && o.button === 'Start 7-day free trial' && o.line === IOS_LINE, JSON.stringify(o));
}
for (const [what, p] of [
  ['Play P1W (older plugin: "1 week")', { price: '$8.99', period: '1 month', introPrice: 'Free', introPeriod: '1 week', introCycles: 1 }],
  ['Play P7D (1.13.4 plugin: "7 days")', { price: '$8.99', period: '1 month', periodUnit: 'month', introPrice: 'Free', introPeriod: '7 days', introCycles: 1, introMode: 'freeTrial', introDays: 7, offerId: 'free-trial-7d' }],
]) {
  o = T.introOfferText(p, 'android');
  check(`Android ${what}: "Start 7-day free trial" + Play's cancel line`, o && o.button === 'Start 7-day free trial' && o.line === AND_LINE, JSON.stringify(o));
}
o = T.introOfferText({ price: '9,99 €', periodUnit: 'month', introPrice: 'Free', introPeriod: '1 week', introCycles: 1 }, 'android');
check("the store's localized price is used as given", o && o.line.startsWith('Free for 7 days, then 9,99 €/month.'), o && o.line);
o = T.introOfferText({ price: '<b>$1</b>', introPrice: 'Free', introPeriod: '1 week' }, 'ios');
check('a price is escaped in the HTML line', o && o.lineHtml.includes('&lt;b&gt;$1&lt;/b&gt;') && !o.lineHtml.includes('<b>'), o && o.lineHtml);
o = T.introOfferText({ price: '$8.99', introPrice: 'Free', introPeriod: '3 days', introCycles: 1 }, 'android');
check('another trial length is said as it is (3-day)', o && o.button === 'Start 3-day free trial' && o.line.startsWith('Free for 3 days,'), JSON.stringify(o));

/* ---- not eligible ---- */
check('no intro keys (not eligible): no offer wording', T.introOfferText({ available: true, price: '$8.99', period: '1 month' }, 'ios') === null);
check('no price loaded: no offer wording', T.introOfferText({ introPrice: 'Free', introPeriod: '1 week' }, 'ios') === null);
o = T.introOfferText({ price: '$8.99', introPrice: '$1.99', introPeriod: '1 month', introCycles: 1 }, 'ios');
check('a paid intro price keeps its wording (not called a trial)', o && !o.trial && o.button === 'Start for $1.99 — first month' && o.then === 'Then $8.99/mo. Cancel anytime.', JSON.stringify(o));
o = T.introOfferText({ price: '$8.99', introPrice: 'Free', introPeriod: '1 month', introCycles: 1 }, 'ios');
check('a free month is not called a "7-day" trial', o && !o.trial && o.button === 'Try free for a month', JSON.stringify(o));
check('free-trial detection: introMode or "Free"', T.introIsFreeTrial({ introMode: 'freeTrial' }) && T.introIsFreeTrial({ introPrice: 'Free' }) && !T.introIsFreeTrial({ introPrice: '$1.99' }) && !T.introIsFreeTrial(null));
check('introPeriodDays: introDays wins; weeks x7; cycles; months are not days',
  T.introPeriodDays({ introDays: 7, introPeriod: '1 month' }) === 7 && T.introPeriodDays({ introPeriod: '2 weeks' }) === 14
  && T.introPeriodDays({ introPeriod: '1 week', introCycles: 2 }) === 14 && T.introPeriodDays({ introPeriod: '1 month' }) === null
  && T.introPeriodDays(null) === null);
check('billing unit: month by default, from periodUnit or period',
  T.billingUnitOf({}) === 'month' && T.billingUnitOf({ period: '1 year' }) === 'year' && T.billingUnitOf({ periodUnit: 'month' }) === 'month');

/* ---- web (Stripe) ---- */
const w = T.trialOfferText(7, '$8.99', 'web', 'month');
check('web: same button and Stripe cancel line', w.button === 'Start 7-day free trial' && w.line === AND_LINE, JSON.stringify(w));
check('web: offered with trialDays 7, never used here, not Pro', T.webTrialOffered(7, false, false) === true);
check('web: trial off on the server (0 / missing / junk) -> not offered',
  !T.webTrialOffered(0, false, false) && !T.webTrialOffered(undefined, false, false) && !T.webTrialOffered('x', false, false) && !T.webTrialOffered(31, false, false));
check('web: this browser had a web trial or web Pro -> not offered', T.webTrialOffered(7, true, false) === false);
check('web: already Pro -> not offered', T.webTrialOffered(7, false, true) === false);

/* ---- store fine print ---- */
const trial = T.trialOfferText(7, '$8.99', 'ios', 'month');
const iosNote = T.iapNoteHtml('ios', trial, '$8.99');
check('iOS fine print with the trial: 7-day, price after, 24-hour rule, where to cancel, links',
  /7-day free trial for new subscribers/.test(iosNote) && /\$8\.99\/month through your App Store account/.test(iosNote)
  && /24 hours/.test(iosNote) && /iOS Settings/.test(iosNote) && /Privacy/.test(iosNote) && /Terms/.test(iosNote), iosNote);
const andNote = T.iapNoteHtml('android', trial, '$8.99');
check('Android fine print with the trial: Google Play account, Play Store subscriptions, pay nothing if cancelled',
  /7-day free trial for new subscribers/.test(andNote) && /Google Play account/.test(andNote) && /Play Store subscriptions/.test(andNote)
  && /pay nothing/.test(andNote), andNote);
const html = fs.readFileSync(HTML, 'utf8');
const staticNote = (/<span class="waitlist-note" id="iap-note"[^>]*>([\s\S]*?)<\/span>/.exec(html) || [])[1];
check("iOS fine print without a trial is today's static text", staticNote && T.iapNoteHtml('ios', null) === staticNote.trim(), `${T.iapNoteHtml('ios', null)} vs ${staticNote}`);
check("Android fine print without a trial is today's Play text",
  T.iapNoteHtml('android', null) === 'Auto-renews monthly through your Google Play account &mdash; cancel anytime in Play Store subscriptions. <a href="privacy.html">Privacy</a> &middot; <a href="terms.html">Terms</a>.');

/* ---- the Pro state's trial line ---- */
const now = Date.UTC(2026, 10, 30, 18, 0, 0);
const end = now + 7 * 86400000;
check('Pro state, iOS: the end date and the 24-hour rule', /^Free trial until Dec 7\. .*iOS Settings.*24 hours/.test(T.proTrialLine(end, now, 'ios')), T.proTrialLine(end, now, 'ios'));
check('Pro state, Android: Play Store subscriptions', /Play Store/.test(T.proTrialLine(end, now, 'android')));
check('Pro state, web: Manage billing', /Manage billing/.test(T.proTrialLine(end, now, 'web')));
check('Pro state: nothing once the trial has ended, or without one', T.proTrialLine(now - 1, now, 'ios') === '' && T.proTrialLine(0, now, 'web') === '');

/* ---- counting: a trial is never a purchase ---- */
check("purchase result with trial -> outcome 'trial'", T.checkoutOutcomeOf({ entitled: true, trial: true }) === 'trial');
check("purchase result without trial -> outcome 'bought'", T.checkoutOutcomeOf({ entitled: true }) === 'bought');
check("'trial' is a known checkout outcome", T.CHECKOUT_OUTCOMES.includes('trial'));
check("'trial-started' counts as itself, purchases stay 'pro-converted'",
  T.FUNNEL_EVENTS['trial-started'] === 'trial-started' && T.FUNNEL_EVENTS['iap-purchased'] === 'pro-converted'
  && !Object.entries(T.FUNNEL_EVENTS).some(([k, v]) => /trial/.test(k) && v === 'pro-converted'));

/* ---- the headline, the line and the benefits per gate (2026-12-22) ---- */
const html2 = fs.readFileSync(HTML, 'utf8');
const eyebrow = { textContent: '' };
const pctx = { pro: false, document: { getElementById: (id) => (id === 'pro-eyebrow' ? eyebrow : null) } };
vm.createContext(pctx);
vm.runInContext(`function isPro() { return pro; }\n${fn('proSheetPitch')}\n${fn('setSheetTrial')}\nglobalThis.__p = { proSheetPitch, setSheetTrial };`, pctx);
const { proSheetPitch, setSheetTrial } = pctx.__p;
// Every gate named in the source, so a new one cannot appear unseen here.
const gates = new Set(['radius-500mi', 'radius-1000mi', 'radius-any-distance', 'sort-smart-profit', 'sort-gold-first', 'sort-fastest-sell', 'sort-leaving-soonest']);
for (const m of (src + html2).matchAll(/openUpgradeSheet\(\\?'([a-z0-9-]+)\\?'[,)]/g)) gates.add(m[1]);
for (const m of src.matchAll(/proBoxHtml\([^\n]*?, '([a-z]+(?:-[a-z]+)+)'/g)) gates.add(m[1]);
for (const m of fn('stripProHtml').matchAll(/'(watch-[a-z]+)'/g)) gates.add(m[1]);   // the strip picks its gate by what the list is narrowed to
for (const t of ['checkout-return', 'checkout-done', 'code-redeemed']) gates.delete(t);   // members, not prospects
const known = ['header-pill', 'part-value', 'sample-note', 'yard-rows-value', 'pf-value', 'watch-limit', 'watch-anywhere', 'watch-toast', 'watch-near-miss', 'saved-cap', 'trim-filter', 'watch-trim', 'watch-engine', 'alerts-push', 'email-alerts'];
check('pitch: the known gates are found in the source', known.every(t => gates.has(t)), known.filter(t => !gates.has(t)).join(' '));
const GENERAL = ['header-pill', 'alerts-push', 'email-alerts', 'watch-toast'];
const bad = [];
for (const native of [true, false]) for (const t of gates) for (const car of t === 'part-value' ? ['', '2006 Toyota Camry'] : ['']) {
  const p = proSheetPitch(t, { native, car, proof: '12 cars were set out within 100 miles of you this week.' });
  const all = [p.title, p.lead, ...p.points].join(' | '), at = `${native ? 'app' : 'web'} ${t}: `;
  if (!p.title || !p.lead || p.points.length < 2 || p.points.length > 3 || !p.points.every(Boolean)) bad.push(at + 'incomplete: ' + all);
  if (p.title.length > 54) bad.push(at + 'long headline: ' + p.title);
  if ((p.title === proSheetPitch('unknown', { native }).title) !== GENERAL.includes(t)) bad.push(at + 'general headline or not: ' + p.title);
  if (native ? /e-?mail/i.test(all) : /push|within hours|\bping/i.test(all)) bad.push(at + 'promises the other platform’s alert: ' + all);
  if (/hurry|limited|today only|last chance|don.t miss|!|\$|trial/i.test(all)) bad.push(at + 'hype, price or trial claim: ' + all);
  if (/own price(?! (if|where) it posts one)/.test(all)) bad.push(at + 'yard price unqualified: ' + all);
}
check(`pitch: ${gates.size} gates, app and web: own headline, 2-3 benefits, right alert channel, no hype`, bad.length === 0, bad.slice(0, 6).join('\n      '));
const wp = (t, o) => proSheetPitch(t, { native: false, ...o });
check('pitch: names what was tapped', /500\s*mi/.test(wp('radius-500mi').title) && /more than 5 cars/.test(wp('watch-limit').title)
  && /pull sheet/.test(wp('saved-cap').title) && /trim/.test(wp('trim-filter').title) && /engine/.test(wp('watch-engine').title) && /leaving soonest/.test(wp('sort-leaving-soonest').title)
  && /this car/.test(wp('part-value', { car: 'x' }).title));
check('pitch: the saved cap also says the free way out', /Take one off/.test(wp('saved-cap').lead));
check('pitch: free limits in the copy match the code', /const FREE_WATCH_LIMIT = 5;/.test(src) && /const FREE_SAVE_CAP = 5;/.test(src) && /const FREE_MAX_RADIUS_MI = 250;/.test(src));
setSheetTrial(7); check('trial offered: it leads the sheet', eyebrow.textContent === 'YardScout Pro, free for 7 days', eyebrow.textContent);
setSheetTrial(0); check('trial not offered: no trial wording in the lead', eyebrow.textContent === 'YardScout Pro', eyebrow.textContent);
pctx.pro = true; setSheetTrial(7); check('a member never sees the trial lead', eyebrow.textContent === 'YardScout Pro', eyebrow.textContent);
check('the page itself claims no trial before the store or the Worker answers',
  !/free trial|free for \d+ days/i.test(html2.slice(html2.indexOf('id="upgrade-sheet"'), html2.indexOf('id="upgrade-foot"')).replace(/<!--[\s\S]*?-->/g, '')));

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
