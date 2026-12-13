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
 *  5. Permissions (granted with adb first, so no dialog): PushNotifications
 *     and Geolocation check and request must answer "granted", and a
 *     location must come back. In 1.13.7 build 50 R8 had removed Capacitor's
 *     permission code and checkPermissions answered nothing.
 *
 * Nothing is purchased and push is not registered (that would add a device
 * row to the live database). Writes results.json, logcat.txt and screen.png
 * to <out-dir>. Exit 1 on any failure.
 */
import { execFileSync, spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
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
// stderr is kept in the thrown error, not printed: a stopped emulator would
// otherwise fill the log with "device offline".
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
const fails = [];
const notes = [];
const results = { variant: process.env.SMOKE_VARIANT || '' };
const fail = (m) => { fails.push(m); console.log('FAIL ' + m); };
const ok = (m) => console.log('ok   ' + m);

// The log is streamed to logcat.txt as it happens, so it survives the
// emulator itself stopping (run 49135403129: the emulator went away 40 s
// after the app opened, and the log went with it).
const LOGCAT = join(out, 'logcat.txt');
let logcatProc = null;
let logcatFd = null;
function startLogcat() {
  logcatFd = openSync(LOGCAT, 'w');
  logcatProc = spawn('adb', ['logcat', '-v', 'time'], { stdio: ['ignore', logcatFd, logcatFd] });
  logcatProc.on('error', (e) => notes.push('logcat stream: ' + e.message));
}

function finish() {
  let emulatorUp = true;
  try { emulatorUp = adb('get-state').trim() === 'device'; } catch { emulatorUp = false; }
  if (!emulatorUp) fail('the emulator itself stopped during the test (the emulator, not the app; see the host diagnostics step)');
  if (logcatProc) { try { logcatProc.kill(); } catch { /* gone */ } }
  if (logcatFd !== null) { try { closeSync(logcatFd); } catch { /* closed */ } }
  let log = '';
  try { log = readFileSync(LOGCAT, 'utf8'); } catch (e) { notes.push('logcat: ' + e.message); }
  if (!log && emulatorUp) {
    try { log = adb('logcat', '-d', '-v', 'time'); writeFileSync(LOGCAT, log); } catch (e) { notes.push('logcat dump: ' + e.message); }
  }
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
  if (emulatorUp) {
    try {
      if (!adb('shell', 'pidof', PKG).trim()) fail('the app is no longer running at the end');
    } catch { fail('the app is no longer running at the end'); }
    try {
      writeFileSync(join(out, 'screen.png'), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
    } catch (e) { notes.push('screenshot: ' + e.message); }
  }
  writeFileSync(join(out, 'results.json'), JSON.stringify({ fails, notes, results }, null, 2));
  notes.forEach((n) => console.log('note ' + n));
  console.log(fails.length ? `\n${fails.length} failure(s)` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
}

// 1. Install and open, as a Test Lab phone (the app then counts nothing).
adb('install', '-r', apk);
ok('installed ' + apk);
adb('shell', 'settings', 'put', 'system', 'firebase.test.lab', 'true');
// Grant what a person would allow, so the permission calls answer without a
// dialog, and give the emulator a GPS fix (San Jose, by the test ZIP).
for (const perm of ['android.permission.POST_NOTIFICATIONS', 'android.permission.ACCESS_COARSE_LOCATION', 'android.permission.ACCESS_FINE_LOCATION']) {
  try { adb('shell', 'pm', 'grant', PKG, perm); } catch (e) { notes.push(`pm grant ${perm}: ${e.message.split('\n')[0]}`); }
}
try { adb('emu', 'geo', 'fix', '-121.886', '37.338'); } catch (e) { notes.push('geo fix: ' + e.message.split('\n')[0]); }
adb('logcat', '-c');
startLogcat();
adb('shell', 'am', 'start', '-W', '-n', `${PKG}/${ACTIVITY}`);
let pid = '';
for (let i = 0; i < 30 && !pid; i++) {
  try { pid = adb('shell', 'pidof', PKG).trim(); } catch { /* not up yet */ }
  if (!pid) await sleep(1000);
}
if (!pid) { fail('the app is not running after launch'); finish(); }
ok('running, pid ' + pid);

// 2. Attach to its WebView (debugging is on in this test build only). The
// connection can close under us (a reload, or the page moving to a new
// renderer); then it is opened again, the app's process looked up afresh,
// and the call retried. Every call has a time limit, so nothing waits
// forever (run 49135403129 hung on a closed connection and showed nothing).
let ws = null;
let wsClosed = 'not connected';
let seq = 0;
let reconnects = 0;
let forwardedPid = '';
const pending = new Map();
const jsErrors = [];
function onMessage(ev) {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const f = pending.get(m.id); pending.delete(m.id); f(m); return; }
  if (m.method === 'Runtime.exceptionThrown') {
    const d = m.params.exceptionDetails;
    jsErrors.push((d.exception && d.exception.description) || d.text);
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    jsErrors.push('console.error: ' + m.params.args.map((a) => (a.value !== undefined ? a.value : a.description)).join(' '));
  }
}
function dropPending(why) {
  for (const f of pending.values()) f({ error: { message: why } });
  pending.clear();
}
async function connect() {
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    let now = '';
    try { now = adb('shell', 'pidof', PKG).trim(); } catch { /* not running */ }
    if (now && now !== forwardedPid) {
      if (forwardedPid) notes.push(`the app's process changed: ${forwardedPid} -> ${now}`);
      try { adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${now}`); forwardedPid = now; } catch { /* retry */ }
    }
    let target = null;
    if (forwardedPid) {
      try {
        const list = await (await fetch('http://127.0.0.1:9222/json', { signal: AbortSignal.timeout(5000) })).json();
        target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) || null;
      } catch { /* socket not open yet */ }
    }
    if (target) {
      const s = new WebSocket(target.webSocketDebuggerUrl);
      const opened = await new Promise((res) => {
        s.onopen = () => res(true);
        s.onerror = () => res(false);
        setTimeout(() => res(false), 10000);
      });
      if (opened) {
        ws = s;
        wsClosed = null;
        s.onmessage = onMessage;
        s.onclose = (ev) => {
          if (ws !== s) return;
          wsClosed = `devtools connection closed (code ${ev.code})`;
          dropPending(wsClosed);
        };
        const en = await send('Runtime.enable', {}, 15000);
        if (!en.error) return target.url;
      }
      try { s.close(); } catch { /* already closed */ }
    }
    await sleep(1000);
  }
  return null;
}
function send(method, params = {}, ms = 90000) {
  return new Promise((r) => {
    if (wsClosed || !ws) { r({ error: { message: wsClosed || 'not connected' } }); return; }
    const id = ++seq;
    const timer = setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); r({ error: { message: `${method}: no answer in ${ms} ms` } }); }
    }, ms);
    pending.set(id, (m) => { clearTimeout(timer); r(m); });
    try { ws.send(JSON.stringify({ id, method, params })); } catch (e) { pending.delete(id); clearTimeout(timer); r({ error: { message: e.message } }); }
  });
}
// One evaluation. A closed connection or a page that reloaded mid-call comes
// back as { again } so the caller can wait for the shell and retry.
const RELOADED = /context was destroyed|navigated or closed|Cannot find context/i;
async function evalOnce(expression, ms) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, ms);
  if (r.error) return (wsClosed || RELOADED.test(r.error.message)) ? { again: r.error.message } : { error: r.error.message };
  if (r.result.exceptionDetails) {
    const d = r.result.exceptionDetails;
    return { error: (d.exception && d.exception.description) || d.text };
  }
  return { value: r.result.result.value };
}
async function reattach() {
  reconnects++;
  notes.push(`reconnect ${reconnects}: ${wsClosed}`);
  if (reconnects > 5) throw new Error('the WebView kept closing the devtools connection (' + wsClosed + ')');
  if (!(await connect())) throw new Error('could not reconnect to the WebView (' + wsClosed + ')');
}
const READY = `!!(window.Capacitor && document.readyState === 'complete' && typeof renderLive === 'function')`;
async function waitReady(ms = 300000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (wsClosed) await reattach();
    const r = await evalOnce(READY, 15000);
    if (r.value) return true;
    if (r.error || r.again) results.lastReadyError = r.error || r.again;
    await sleep(1000);
  }
  return false;
}
async function js(expression, ms = 90000) {
  for (let attempt = 0; attempt < 4; attempt++) {
    if (wsClosed) await reattach();
    const r = await evalOnce(expression, ms);
    if (r.error) throw new Error(r.error);
    if (!r.again) return r.value;
    // The page went away mid-call: attach again if needed, wait for the
    // shell to load, and ask again. Noted, so a reload is never silent.
    notes.push('the page reloaded or closed during a check: ' + r.again);
    if (wsClosed) await reattach();
    if (!(await waitReady())) throw new Error('the web shell did not load again (' + (results.lastReadyError || 'no answer') + ')');
  }
  throw new Error('the WebView kept closing the devtools connection');
}

try {
  const url = await connect();
  if (!url) { fail('no WebView to attach to (is WebView debugging on in this build?)'); finish(); }
  ok('attached to ' + url);

  if (!(await waitReady())) { fail('the web shell did not finish loading (' + (results.lastReadyError || 'no answer') + ')'); finish(); }
  ok('web shell loaded');
  await checks();
} catch (e) {
  fail('the check stopped: ' + e.message);
}
results.reconnects = reconnects;
results.jsErrors = jsErrors;
if (jsErrors.length) notes.push(`${jsErrors.length} JavaScript error(s) while attached: ` + jsErrors.slice(0, 5).join(' | '));
try { if (ws) ws.close(); } catch { /* closed */ }
finish();

async function checks() {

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
    // Permissions were granted with adb before launch, so these answer
    // without a dialog, through the same code that asks a real person.
    calls['PushNotifications.checkPermissions'] = await t(() => P.PushNotifications.checkPermissions());
    calls['PushNotifications.requestPermissions'] = await t(() => P.PushNotifications.requestPermissions());
    calls['Geolocation.checkPermissions'] = await t(() => P.Geolocation.checkPermissions());
    calls['Geolocation.requestPermissions'] = await t(() => P.Geolocation.requestPermissions());
    calls['Geolocation.getCurrentPosition'] = await t(() => P.Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 20000, maximumAge: 0 }));
    calls['StatusBar.getInfo'] = await t(() => P.StatusBar.getInfo());
    return { platform: C.getPlatform(), productId: id,
      available: Object.fromEntries(${JSON.stringify(PLUGINS)}.map((n) => [n, C.isPluginAvailable(n)])), calls };
  })()`, 300000);   // nine calls of up to 25 s each, with room to spare
} catch (e) {
  fail('plugin calls threw: ' + e.message);
  return;
}
const p = results.plugins;
if (p.platform !== 'android') fail('platform is ' + p.platform);
if (!p.productId) fail('IAP_PRODUCT_ID not found in the shell');
for (const n of PLUGINS) { if (p.available[n]) ok(`plugin ${n} registered`); else fail(`plugin ${n} not registered`); }
for (const [name, r] of Object.entries(p.calls)) {
  // A call that resolves with no value comes back without "v".
  const said = r.ok ? (r.v === undefined ? '(nothing)' : JSON.stringify(r.v)) : `${r.code} ${r.e}${r.data ? ' ' + JSON.stringify(r.data) : ''}`;
  if (!r.ok && (r.code === 'TIMEOUT' || r.code === 'UNIMPLEMENTED' || NOT_THERE.test(r.e))) fail(`${name}: ${said}`);
  else ok(`${name} answered: ${String(said).slice(0, 200)}`);
}
const env = p.calls['AppEnv.testDevice'];
if (!(env.ok && env.v && env.v.testDevice === true)) fail('AppEnv.testDevice did not say true on a Test Lab phone');
// Permissions, granted before launch. An empty answer means Capacitor could
// not read the plugin's @CapacitorPlugin permission list: R8 removed it in
// 1.13.7 build 50 (alerts and "Near me" could not ask for permission).
const perm = (name, key) => {
  const r = p.calls[name];
  if (!(r.ok && r.v && r.v[key] === 'granted')) fail(`${name} should answer ${key}: granted, answered ${r.ok ? (r.v === undefined ? 'nothing' : JSON.stringify(r.v)) : r.e}`);
};
perm('PushNotifications.checkPermissions', 'receive');
perm('PushNotifications.requestPermissions', 'receive');
perm('Geolocation.checkPermissions', 'location');
perm('Geolocation.requestPermissions', 'location');
const pos = p.calls['Geolocation.getCurrentPosition'];
if (pos.ok && pos.v && pos.v.coords && typeof pos.v.coords.latitude === 'number') {
  ok(`a location came back: ${pos.v.coords.latitude.toFixed(3)}, ${pos.v.coords.longitude.toFixed(3)}`);
} else fail('Geolocation.getCurrentPosition gave no location: ' + (pos.ok ? JSON.stringify(pos.v) : pos.e));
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
}
