/* Unit test: the one step offered right after Pro starts (docs/app.js, RIGHT
 * AFTER PRO STARTS, 2026-12-24). Loads the REAL functions into a vm context.
 *
 *   step     no watch and a car known: watch it; no watch, no car: pick one;
 *            watches but pushes / emails off: turn them on; else a confirmation
 *            without a button. The apps speak of pushes "within hours", the web
 *            of emails the same day, never the other way round. Emails that are
 *            on for watches made in another browser are said, not offered again
 *   result   what one tap came to, in one line, per platform
 *   car      the car whose Pro sheet it was, in its own body's years; else the
 *            Cars list's one model; else the car in the Parts tab
 *   counted  every name the step sends is one the server takes
 *
 * Run: node backend/test/pro_setup_unit.mjs */
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(process.env.APP_JS || new URL('../../docs/app.js', import.meta.url), 'utf8');
const lines = src.split('\n');
let failures = 0, passes = 0;
const check = (name, ok, detail = '') => { if (ok) passes++; else failures++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + detail}`); };
function fn(name) {
  const start = lines.findIndex(l => l.startsWith(`function ${name}(`) || l.startsWith(`async function ${name}(`));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return end < 0 ? null : lines.slice(start, end + 1).join('\n');
}
const FNS = ['escapeHtml', 'yearsLabel', 'proSetupStep', 'proSetupResultText', 'proSetupCar'];
let code = 'let _proCar = null, scope = null, fields = {}, windows = {};\n'
  + 'function liveWatchScope() { return scope; }\n'
  + 'function pfGenWindow(make, model, year) { const w = windows[make + " " + model]; return w && year >= w[0] && year <= w[1] ? w : null; }\n'
  + 'const document = { getElementById: (id) => (id in fields ? { value: fields[id] } : null) };\n';
for (const n of FNS) { const f = fn(n); check(`app.js has function ${n}`, !!f); code += (f || '') + '\n'; }
code += 'globalThis.__t = { proSetupStep, proSetupResultText, car: (o) => { _proCar = o.proCar || null; scope = o.scope || null; fields = o.fields || {}; windows = o.windows || {}; return proSetupCar(); } };';
const ctx = {};
vm.createContext(ctx);
try { vm.runInContext(code, ctx); } catch (e) { check('functions load', false, String(e)); }
const T = ctx.__t;
if (!T) { console.log(`\n${passes} passed, ${failures} failed`); process.exit(1); }
const plain = (s) => s.replace(/<[^>]+>/g, '');
const step = (o) => { const s = T.proSetupStep(o); return { ...s, text: plain(s.text) }; };
const same = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `${JSON.stringify(got)}\n      wanted ${JSON.stringify(want)}`);

/* ---- the step ---- */
const APP = { native: true }, WEB = { native: false, email: 'me@example.com' };
const TACO = '2005–2015 Toyota Tacoma';
same('app, no watch, car known', step({ ...APP, watches: 0, car: TACO }), { kind: 'watch', button: 'Alert me', text: `Want a push when the next ${TACO} lands?` });
same('web, no watch, car known', step({ ...WEB, watches: 0, car: TACO }), { kind: 'watch', button: 'Email me', text: `Want an email when the next ${TACO} lands?` });
same('app, nothing known', step({ ...APP, watches: 0, car: '' }), { kind: 'pick', button: 'Pick a car', text: 'Pick the car you’re after. We’ll push you within hours of one landing.' });
same('web, nothing known', step({ ...WEB, watches: 0, car: '' }), { kind: 'pick', button: 'Pick a car', text: 'Pick the car you’re after. We’ll email you the day a scan finds one.' });
same('app, watches, notifications off', step({ ...APP, watches: 3, car: TACO }), { kind: 'alerts', button: 'Turn on', text: 'Your 3 watches can push you within hours now, but notifications are off.' });
same('web, one watch, emails off', step({ ...WEB, watches: 1, car: '' }), { kind: 'alerts', button: 'Turn on', text: 'Your watch can email you the day one lands, but those emails are off.' });
same('app, all set', step({ ...APP, watches: 2, alertsOn: true }), { kind: 'done', button: '', text: 'Your 2 watches push within hours now.' });
same('web, all set, names the address', step({ ...WEB, watches: 1, alertsOn: true, elsewhere: 0 }), { kind: 'done', button: '', text: 'Your watch emails me@example.com the day one lands.' });
same('web, with another browser’s watches: all of them count', step({ ...WEB, watches: 1, alertsOn: true, elsewhere: 2 }), { kind: 'done', button: '', text: 'Your 3 watches email me@example.com the day one lands.' });
same('web, no watch here, emails on from another browser: nothing to offer', step({ ...WEB, watches: 0, alertsOn: true, elsewhere: 2, car: TACO }), { kind: 'done', button: '', text: 'Your 2 watches from another browser keep emailing me@example.com.' });
same('...one of them', step({ ...WEB, watches: 0, alertsOn: true, elsewhere: 1 }).text, 'Your watch from another browser keeps emailing me@example.com.');
same('web, emails off with a list on the server: turning on is offered for what is here', step({ ...WEB, watches: 2, alertsOn: false, elsewhere: 4 }).kind, 'alerts');
same('the apps have no other browser', step({ ...APP, watches: 0, alertsOn: true, elsewhere: 5, car: TACO }).kind, 'watch');
const bad = [];
for (const native of [true, false]) for (const watches of [0, 1, 4]) for (const alertsOn of [true, false]) for (const car of ['', TACO]) for (const elsewhere of [0, 1, 3]) {
  const s = step({ native, watches, alertsOn, car, elsewhere, email: 'me@example.com' });
  if (native ? /e-?mail/i.test(s.text + s.button) : /push|within hours|notif/i.test(s.text + s.button)) bad.push(s.text);
  if ((s.kind === 'done') !== !s.button || !s.text || /!|undefined|null|NaN/.test(s.text)) bad.push(JSON.stringify(s));
  if (/\b1 watches/.test(s.text)) bad.push(s.text);
}
check('every case: the right channel, a button exactly when something is left, clean text', !bad.length, bad.slice(0, 4).join('\n      '));
check('a car’s name is escaped', T.proSetupStep({ native: true, watches: 0, car: 'A <b>x</b>' }).text.includes('A &lt;b&gt;x'));

/* ---- what the tap came to ---- */
const res = (how, o) => plain(T.proSetupResultText(how, o));
same('app: watch and notifications on', res('on', { native: true, car: TACO }), `Watching ${TACO}. You’ll get a push within hours of one landing.`);
same('app: notifications on', res('on', { native: true, car: '' }), 'Notifications are on. You’ll get a push within hours of a watched car landing.');
same('web: watch and emails on', res('on', { native: false, car: TACO, email: 'me@example.com' }), `Watching ${TACO}. We’ll email me@example.com the day a scan finds one.`);
same('web: emails on', res('on', { native: false, car: '', email: 'me@example.com' }), 'We’ll email me@example.com the day a scan finds a watched car.');
check('refused: which phone’s settings, and the watch is kept', /^Watching .*Notifications are off for YardScout in Android Settings/.test(res('refused', { native: true, android: true, car: TACO }))
  && /in iOS Settings/.test(res('refused', { native: true, android: false, car: '' })));
check('failed: says where to try again', /Enable push notifications/.test(res('failed', { native: true, car: '' })) && /switch in Alerts/.test(res('failed', { native: false, car: '' })));

/* ---- the car ---- */
const windows = { 'Toyota Tacoma': [2005, 2015], 'Honda Civic': [2001, 2005] };
same('the car of the Pro sheet, in its own body’s years', T.car({ proCar: { make: 'Toyota', model: 'Tacoma', year: 2008 }, windows, scope: { make: 'Ford', models: ['F-150'], yrMin: null, yrMax: null, label: 'Ford F-150' } }),
  { make: 'Toyota', model: 'Tacoma', yrMin: 2005, yrMax: 2015, label: '2005–2015 Toyota Tacoma' });
same('years unknown: all years', T.car({ proCar: { make: 'Toyota', model: 'Tacoma', year: 2008 } }), { make: 'Toyota', model: 'Tacoma', yrMin: null, yrMax: null, label: 'Toyota Tacoma' });
same('the Cars list’s one model', T.car({ scope: { make: 'Ford', models: ['F-150'], yrMin: 2004, yrMax: 2008, label: '2004–2008 Ford F-150' } }),
  { make: 'Ford', model: 'F-150', yrMin: 2004, yrMax: 2008, label: '2004–2008 Ford F-150' });
same('several models: not one car', T.car({ scope: { make: 'Ford', models: ['F-150', 'F-250'], label: 'x' } }), null);
same('the car in the Parts tab', T.car({ fields: { 'pf-make': 'Honda', 'pf-model': 'Civic', 'pf-year': '2003' }, windows }), { make: 'Honda', model: 'Civic', yrMin: 2001, yrMax: 2005, label: '2001–2005 Honda Civic' });
same('...not half of one', T.car({ fields: { 'pf-make': 'Honda', 'pf-model': 'Civic', 'pf-year': '' }, windows }), null);

/* ---- counted ---- */
check('the counter is registered', /'pro-setup': 'pro-setup'/.test(src));
const names = [...src.matchAll(/track\('pro-setup\/([a-z-]+)'/g)].map(m => m[1]);
for (const k of ['watch', 'pick', 'alerts']) names.push(k + '-shown', k + '-used');
for (const h of ['on', 'refused', 'failed']) names.push(h);
check('every name is one the server takes', names.length >= 8 && names.every(n => /^[a-z0-9][a-z0-9/_-]{0,47}$/.test('pro-setup/' + n)), names.join(' '));
check('buying or restoring in the apps, and every start, lead here', /showProSetup\('back'\)/.test(src) && /showProSetup\([^)]*'trial'/.test(src) && /setTimeout\(proSetupAtStart, PRO_SETUP_START_MS\)/.test(src));

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
