#!/usr/bin/env node
/* Android smoke test (2026-12-13): the release build, R8 on, on an emulator.
 *
 * R8 shrinks and renames the app's Java code since 1.13.7. The rules were
 * checked by reading the shrunk DEX, never by running it. This runs it, from
 * .github/workflows/android-smoke.yml inside the emulator runner:
 *
 *   node tools/android_smoke.mjs <app-release.apk> <out-dir>
 *
 * Checks:
 *  1. The app installs, opens and is still running at the end; logcat has no
 *     crash for it and no class, method or field missing in our code,
 *     Capacitor, Play Billing or Firebase.
 *  2. Its WebView loads the shell and shows cars for a ZIP.
 *  3. Every native plugin the app calls answers from JavaScript: App, AppEnv,
 *     Purchases (read-only calls only), Review, PushNotifications,
 *     Geolocation, StatusBar. An error from the store is an answer (the
 *     emulator has no Play Store account); "not implemented", an unknown
 *     method or no answer is a failure.
 *  4. The Firebase Test Lab setting is on, so AppEnv must answer
 *     testDevice: true, and nothing the app does here is counted.
 *
 * Nothing is purchased and push is not registered (that would add a device
 * row to the live database). Writes results.json, logcat.txt and screen.png
 * to <out-dir>. Exit 1 on any failure.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [apk, out = 'smoke-out'] = process.argv.slice(2);
if (!apk) { console.error('usage: node tools/android_smoke.mjs <app-release.apk> [out-dir]'); process.exit(2); }
const PKG = 'io.yardscout.app';
const ACTIVITY = 'com.benvuolo.yardscout.MainActivity';
const ZIP = '95112';
const PLUGINS = ['App', 'AppEnv', 'Purchases', 'Review', 'PushNotifications', 'Geolocation', 'StatusBar'];
// Answers that mean R8 removed or renamed something the bridge looks up.
const NOT_THERE = /not implemented|unimplemented|no such method|method not found|not found on plugin|does not have/i;

mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64 << 20 });
const fails = [];
const notes = [];
const results = {};
const fail = (m) => { fails.push(m); console.log('FAIL ' + m); };
const ok = (m) => console.log('ok   ' + m);

function finish() {
  let log = '';
  try { log = adb('logcat', '-d', '-v', 'time'); } catch (e) { notes.push('logcat: ' + e.message); }
  writeFileSync(join(out, 'logcat.txt'), log);
  // A crash, or something R8 removed that a library looks up by name.
  const ours = /io\.yardscout|com\.benvuolo|getcapacitor|billingclient|com\.android\.billingclient|firebase|com\.google\.android\.play/i;
  const lines = log.split('\n');
  lines.forEach((l, i) => {
    if (/FATAL EXCEPTION/.test(l)) {
      const ctx = lines.slice(i, i + 12).join('\n');
      if (ctx.includes(PKG)) fail('crash in logcat:\n' + ctx);
    }
    if (/ClassNotFoundException|NoClassDefFoundError|NoSuchMethodError|NoSuchMethodException|NoSuchFieldError|AbstractMethodError|ExceptionInInitializerError/.test(l)) {
      const ctx = lines.slice(i, i + 6).join('\n');
      if (ours.test(ctx)) fail('missing class or member in logcat:\n' + ctx);
      else notes.push('logcat (not ours): ' + l.trim());
    }
  });
  try {
    if (!adb('shell', 'pidof', PKG).trim()) fail('the app is no longer running at the end');
  } catch { fail('the app is no longer running at the end'); }
  try {
    writeFileSync(join(out, 'screen.png'), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
  } catch (e) { notes.push('screenshot: ' + e.message); }
  writeFileSync(join(out, 'results.json'), JSON.stringify({ fails, notes, results }, null, 2));
  notes.forEach((n) => console.log('note ' + n));
  console.log(fails.length ? `\n${fails.length} failure(s)` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
}

// 1. Install and open, as a Test Lab phone (the app then counts nothing).
adb('install', '-r', apk);
ok('installed ' + apk);
adb('shell', 'settings', 'put', 'system', 'firebase.test.lab', 'true');
adb('logcat', '-c');
adb('shell', 'am', 'start', '-W', '-n', `${PKG}/${ACTIVITY}`);
let pid = '';
for (let i = 0; i < 30 && !pid; i++) {
  try { pid = adb('shell', 'pidof', PKG).trim(); } catch { /* not up yet */ }
  if (!pid) await sleep(1000);
}
if (!pid) { fail('the app is not running after launch'); finish(); }
ok('running, pid ' + pid);

// 2. Attach to its WebView (debugging is on in this test build only).
adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
let target = null;
for (let i = 0; i < 60 && !target; i++) {
  try {
    const list = await (await fetch('http://127.0.0.1:9222/json')).json();
    target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) || null;
  } catch { /* socket not open yet */ }
  if (!target) await sleep(1000);
}
if (!target) { fail('no WebView to attach to (is WebView debugging on in this build?)'); finish(); }
ok('attached to ' + target.url);

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('devtools socket failed')); });
let seq = 0;
const pending = new Map();
const jsErrors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    jsErrors.push((d.exception && d.exception.description) || d.text);
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    jsErrors.push('console.error: ' + m.params.args.map((a) => (a.value !== undefined ? a.value : a.description)).join(' '));
  }
};
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.error) throw new Error(r.error.message);
  if (r.result.exceptionDetails) {
    const d = r.result.exceptionDetails;
    throw new Error((d.exception && d.exception.description) || d.text);
  }
  return r.result.result.value;
};
await send('Runtime.enable');

let ready = false;
for (let i = 0; i < 60 && !ready; i++) {
  try { ready = await js(`!!(window.Capacitor && document.readyState === 'complete' && typeof renderLive === 'function')`); } catch { /* reloading */ }
  if (!ready) await sleep(1000);
}
if (!ready) { fail('the web shell did not finish loading'); finish(); }
ok('web shell loaded');

// 3. Every plugin the app uses, called the way the app calls it.
try {
  results.plugins = await js(`(async () => {
    const C = window.Capacitor, P = C.Plugins;
    const t = (f, ms = 25000) => Promise.race([
      Promise.resolve().then(f).then((v) => ({ ok: true, v }), (e) => ({ ok: false, code: (e && e.code) || '', e: String((e && e.message) || e), data: e && e.data })),
      new Promise((r) => setTimeout(() => r({ ok: false, code: 'TIMEOUT', e: 'no answer in ' + ms + ' ms' }), ms))]);
    const id = typeof IAP_PRODUCT_ID !== 'undefined' ? IAP_PRODUCT_ID : '';
    const calls = {};
    calls['App.getInfo'] = await t(() => P.App.getInfo());
    calls['AppEnv.testDevice'] = await t(() => P.AppEnv.testDevice());
    calls['Purchases.getProduct'] = await t(() => P.Purchases.getProduct({ productId: id }));
    calls['Purchases.isEntitled'] = await t(() => P.Purchases.isEntitled({ productId: id }));
    calls['Purchases.getPurchaseToken'] = await t(() => P.Purchases.getPurchaseToken({ productId: id }));
    calls['Review.requestReview'] = await t(() => P.Review.requestReview());
    calls['PushNotifications.checkPermissions'] = await t(() => P.PushNotifications.checkPermissions());
    calls['Geolocation.checkPermissions'] = await t(() => P.Geolocation.checkPermissions());
    calls['StatusBar.getInfo'] = await t(() => P.StatusBar.getInfo());
    return { platform: C.getPlatform(), productId: id,
      available: Object.fromEntries(${JSON.stringify(PLUGINS)}.map((n) => [n, C.isPluginAvailable(n)])), calls };
  })()`);
} catch (e) {
  fail('plugin calls threw: ' + e.message);
  finish();
}
const p = results.plugins;
if (p.platform !== 'android') fail('platform is ' + p.platform);
if (!p.productId) fail('IAP_PRODUCT_ID not found in the shell');
for (const n of PLUGINS) { if (p.available[n]) ok(`plugin ${n} registered`); else fail(`plugin ${n} not registered`); }
for (const [name, r] of Object.entries(p.calls)) {
  const said = r.ok ? JSON.stringify(r.v) : `${r.code} ${r.e}${r.data ? ' ' + JSON.stringify(r.data) : ''}`;
  if (!r.ok && (r.code === 'TIMEOUT' || r.code === 'UNIMPLEMENTED' || NOT_THERE.test(r.e))) fail(`${name}: ${said}`);
  else ok(`${name} answered: ${said.slice(0, 200)}`);
}
const env = p.calls['AppEnv.testDevice'];
if (!(env.ok && env.v && env.v.testDevice === true)) fail('AppEnv.testDevice did not say true on a Test Lab phone');
const info = p.calls['App.getInfo'];
if (info.ok) results.version = `${info.v.version} (${info.v.build})`;

// 4. Cars for a ZIP, entered the way a person does.
try {
  results.zip = await js(`(() => {
    const b = document.getElementById('zip-banner-input');
    if (b && b.offsetParent) { b.value = '${ZIP}'; document.getElementById('zip-banner-go').click(); return 'banner'; }
    const i = document.getElementById('live-zip');
    i.value = '${ZIP}'; i.dispatchEvent(new Event('change', { bubbles: true })); return 'field';
  })()`);
} catch (e) { fail('could not enter a ZIP: ' + e.message); }
let cards = 0;
for (let i = 0; i < 90 && !cards; i++) {
  try { cards = await js(`document.querySelectorAll('#live-grid .car-card').length`); } catch { /* re-rendering */ }
  if (!cards) await sleep(1000);
}
if (cards) ok(`${cards} car cards for ${ZIP}`); else fail(`no car cards for ${ZIP} after 90 s`);
results.cards = cards;
try { await js(`(() => { const g = document.getElementById('live-grid'); if (g) g.scrollIntoView(); return true; })()`); } catch { /* cosmetic */ }
await sleep(2000);

results.jsErrors = jsErrors;
if (jsErrors.length) notes.push(`${jsErrors.length} JavaScript error(s) while attached: ` + jsErrors.slice(0, 5).join(' | '));
ws.close();
finish();
