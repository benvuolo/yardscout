/* Saved-car alerts (backend/src/saved_alerts.js, inv_resolve.js) and the car
 * look-up behind them, on a real SQLite with the real migrations.
 *
 * Why (2026-12-28): a scan's id was stored in capitals and cut at 32
 * characters like a VIN, so a car without a VIN was never found again and its
 * Pro member was told "pulled or crushed" at the next scan. 58,390 of 329,987
 * cars had no VIN. And one short read of a yard's list was enough for the same
 * wrong message. Covered:
 *  - what is stored: VINs in capitals, ids as they are, old forms replaced;
 *  - "gone" only after two scans without the car, once, with the yard asked;
 *  - what was wrongly told before is taken back without a message, what was
 *    right is not told again;
 *  - two cars that could be the saved one, or a yard that re-lists everything
 *    under new ids: no word;
 *  - "leaving soon", and none at a yard whose list stands still;
 *  - the look-up itself, index as text and as gzip block, and between the two.
 * Run: node backend/test/saved_alerts_unit.mjs */
import { gzipSync } from 'node:zlib';
import { sqliteD1 } from './sqlite_d1.mjs';
import { dispatchSavedCarAlerts, sanitizeSaved, savedKey } from '../src/saved_alerts.js';
import { handleEmailAlertsSync } from '../src/email_alerts.js';
import { handlePutShard, handleManifest } from '../src/admin.js';
import { handleVehicleDetail, rememberDirectory } from '../src/inventory.js';
import { vindexBucket } from '../src/util.js';

let fails = 0;
const check = (name, ok, got) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : ' — ' + JSON.stringify(got)?.slice(0, 400)}`); if (!ok) fails++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const FIELDS = ['id', 'vin', 'year', 'make', 'model', 'row', 'dateAdded', 'yard', 'partSet', 'maxValue', 'premium'];
const YF = ['location', 'city', 'state', 'lat', 'lng', 'avgLifespanDays', 'lifespanBasis', 'listChangedAt', 'listState', 'listReadAt', 'listFlushAt'];
const OPEN = 'Harrys - Hazle', FROZEN = 'Slow Yard - Butte', CLOSED = 'Closed Yard - Layton';
const ago = (days) => new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
const car = (yard, id, vin, year, make, model, days = 3) => [id, vin, year, make, model, '14', ago(days), yard, 5, 0, 0];

const MAIL = 'pro@test.dev', TOKEN = 'a'.repeat(64);
const mails = [];
globalThis.fetch = async (url, init) => { mails.push(JSON.parse(init.body)); return new Response('{"id":"x"}', { status: 200 }); };
const env = { DB: sqliteD1(), RESEND_API_KEY: 'x', EMAIL_UNSUB_SECRET: 's',
  ENTITLEMENTS: { get: async (k) => (k === 'tok:' + TOKEN ? { email: MAIL } : k === 'ent:' + MAIL ? { pro: true } : null) } };

/* One scan, as push_inventory.py commits it (free blocks and the index). */
let scanNo = 0, relistedAt = null;
async function scan(cars, { form = 'text', yards = [OPEN, FROZEN], relisted = '' } = {}) {
  scanNo++;
  const scrapedAt = new Date(Date.UTC(2026, 11, 28, 8) + scanNo * 4 * 3600_000).toISOString();
  if (relisted === 'now') relistedAt = scrapedAt;
  const dir = { schemaVersion: 2, scrapedAt, fields: FIELDS, yardFields: YF, vindexMod: 64,
    ...(form === 'text' ? { vindexText: 1 } : {}), yards: yards.map((n) => [n, 'Town', 'ST', 41, -111, 40, 'yard', '', n === FROZEN ? 'frozen' : '', '', relisted ? relistedAt : null]) };
  const put = async (kind, key, variant, obj) => {
    const raw = JSON.stringify(obj), body = variant === 'text' ? raw : gzipSync(raw);
    const r = await handlePutShard(new Request('https://x/', { method: 'PUT', body, headers: { 'x-content-sha256': 'a'.repeat(64) } }), env, kind, String(key), variant);
    if (r.status !== 200) throw new Error('put ' + r.status + ' ' + await r.text());
  };
  await env.DB.prepare('DELETE FROM inv_shards').run();
  const index = {};
  for (const c of cars) for (const t of [String(c[0]), String(c[1])].filter(Boolean)) (index[vindexBucket(t, 64)] ||= {})[t] = [c[7], c[0]];
  for (const [b, e] of Object.entries(index)) await put('vindex', b, form === 'text' ? 'text' : 'all', e);
  for (let y = 0; y < yards.length; y++) await put('yard', y, 'free', { vehicles: cars.filter((c) => c[7] === y), vpic: {} });
  await env.DB.prepare(`INSERT INTO inv_meta (id, directory, manifest, updated_at) VALUES (1, ?1, '{}', 'x') ON CONFLICT (id) DO UPDATE SET directory = ?1`).bind(JSON.stringify(dir)).run();
  rememberDirectory(dir);
  return dir;
}
const run = async () => { mails.length = 0; const s = await dispatchSavedCarAlerts(env); return { ...s, texts: mails.map((m) => m.text), subjects: mails.map((m) => m.subject) }; };
const store = (list) => env.DB.prepare(`INSERT INTO email_watchers (email, watches_json, saved_json, enabled, created_at, updated_at) VALUES (?1, '[]', ?2, 1, 'x', 'x')
  ON CONFLICT (email) DO UPDATE SET saved_json = ?2`).bind(MAIL, JSON.stringify(list)).run();
const told = async (key, kind, at) => env.DB.prepare(`INSERT OR REPLACE INTO saved_alerts_sent VALUES ('email', ?1, ?2, ?3, ?4)`).bind(MAIL, key, kind, at).run();
const marks = async () => (await env.DB.prepare('SELECT vehicle_key || ? || kind AS m FROM saved_alerts_sent ORDER BY 1').bind('|').all()).results.map((r) => r.m);
const reset = async () => { await env.DB.prepare('DELETE FROM saved_alerts_sent').run(); };
const saved = (key, year, make, model, location = OPEN) => ({ key, year, make, model, location });

/* ---- 1. what is stored ---- */
const LONG = 'marioncounty-belleview-25902d927be3', LONG2 = 'marioncounty-belleview-25902d92ffff';
check('a VIN is stored in capitals', savedKey('1ftsw21p05ea12345') === '1FTSW21P05EA12345' && savedKey({ key: ' 1FTSW21P05EA12345 ' }) === '1FTSW21P05EA12345');
check("a scan's id is stored as it is", savedKey('harrys-Ab12') === 'harrys-Ab12' && savedKey(LONG) === LONG && savedKey('7878997') === '7878997' && savedKey(null) === '');
check('two cars whose ids start alike are both kept', same(sanitizeSaved([{ key: LONG }, { key: LONG2 }]).map((s) => s.key), [LONG, LONG2]));
check('the old form of a car that is there in the new one goes', same(sanitizeSaved([{ key: 'harrys-1a' }, { key: 'HARRYS-1A' }, { key: 'HARRYS-2B' }]).map((s) => s.key), ['harrys-1a', 'HARRYS-2B']));

/* ---- 2. a car without a VIN ---- */
const RANGER = car(0, 'harrys-1a', '', 2004, 'Ford', 'Ranger'), CAMRY = car(0, 7878997, '4T1BE32K05U512345', 2005, 'Toyota', 'Camry');
await store(sanitizeSaved([saved('harrys-1a', 2004, 'Ford', 'Ranger'), saved('4t1be32k05u512345', 2005, 'Toyota', 'Camry')]));
await scan([RANGER, CAMRY]);
let r = await run();
check('on the lot, without a VIN: no message (it was told "gone" before)', r.gone === 0 && r.texts.length === 0 && same(await marks(), []), r);
await scan([CAMRY]);
r = await run();
check('one scan without it: no message yet', r.gone === 0 && r.texts.length === 0 && same(await marks(), ['harrys-1a|missing']), [r, await marks()]);
r = await run();
check('the same scan again: still none', r.gone === 0 && r.texts.length === 0, r);
await scan([RANGER, CAMRY]);
r = await run();
check('back on the list: no message, and the count starts over', r.gone === 0 && same(await marks(), []), [r, await marks()]);
await scan([CAMRY]); await run(); await scan([CAMRY]);
r = await run();
check('two scans in a row without it: told', r.gone === 1 && r.texts.length === 1 && r.texts[0].includes("Your saved 2004 Ford Ranger at Harrys - Hazle is off the yard’s list"), r);
await scan([CAMRY]);
r = await run();
check('...once', r.gone === 0 && r.texts.length === 0, r);
await scan([]); await run(); await scan([]);
r = await run();
check('a car with a VIN the same way', r.gone === 1 && r.texts[0].includes('2005 Toyota Camry') && !r.texts[0].includes('Ranger'), r);
await reset(); await scan([RANGER, CAMRY], { yards: [CLOSED] }); await scan([], { yards: [CLOSED] }); await run(); await scan([], { yards: [CLOSED] });
r = await run();
check('its yard is not in the scan: no word about it', r.gone === 0 && same(await marks(), []), [r, await marks()]);

/* ---- 3. told before ids were kept as they are ---- */
for (const [label, key] of [['still stored in the old form', 'HARRYS-1A'], ['synced since', 'harrys-1a']]) {
  await reset();
  await store([saved(key, 2004, 'Ford', 'Ranger')]);
  await told('HARRYS-1A', 'gone', '2026-12-01T00:00:00.000Z');
  await scan([RANGER, CAMRY]);
  r = await run();
  check(`${label}, told "gone", still on the lot: taken back without a message`, r.texts.length === 0 && same(await marks(), []), [r, await marks()]);
  await scan([CAMRY]); await run(); await scan([CAMRY]);
  r = await run();
  check('...and told when it does go', r.gone === 1 && r.texts[0].includes('Ranger'), r);
  await reset();
  await told('HARRYS-1A', 'gone', '2026-12-01T00:00:00.000Z');
  await scan([CAMRY]); const a = await run(); await scan([CAMRY]); const b = await run(); await scan([RANGER, CAMRY]); const c = await run();
  check(`${label}, told "gone" and really gone: not told again`, [a, b, c].every((x) => x.texts.length === 0) && same(await marks(), ['HARRYS-1A|gone']), [a, b, c, await marks()]);
}

/* ---- 4. two cars that could be it ---- */
const M1 = car(0, LONG, '', 2003, 'Ford', 'Ranger'), M2 = car(0, LONG2, '', 2003, 'Ford', 'Ranger'), M3 = car(0, LONG2, '', 2011, 'Kia', 'Soul');
const CUT = LONG.toUpperCase().slice(0, 32);
await reset(); await store([saved(CUT, 2003, 'Ford', 'Ranger')]);
await scan([M1, M2]); const u1 = await run(); await scan([M1, M2]); const u2 = await run();
check('an id stored cut, two like cars it could be: no word, no mark', u1.texts.length === 0 && u2.texts.length === 0 && same(await marks(), []), [u1, u2, await marks()]);
await scan([M1, M3]); r = await run();
check('...one of them another model: it is the other one, on the lot', r.texts.length === 0 && same(await marks(), []), [r, await marks()]);
await store([saved(LONG, 2003, 'Ford', 'Ranger')]);
await scan([M2]); await run(); await scan([M2]); r = await run();
check('the whole id stored: a car that starts alike is not it', r.gone === 1, r);

/* ---- 4b. the yard puts its whole list up under new ids ---- */
await reset();
await store([saved('harrys-1a', 2004, 'Ford', 'Ranger'), saved('4T1BE32K05U512345', 2005, 'Toyota', 'Camry')]);
const NEW_ID = car(0, 'harrys-9z', '', 2004, 'Ford', 'Ranger');
const re = [];
for (const relisted of ['now', 'before', 'before']) { await scan([NEW_ID], { relisted }); re.push(await run()); }
for (let i = 0; i < 3; i++) { await scan([NEW_ID]); re.push(await run()); }
check('a list put up anew: no word about the car without a VIN, also later', re.every((x) => !x.texts.join().includes('Ranger')), re.map((x) => x.texts));
check('...the car with a VIN that is not on it: told after two scans', re[0].gone === 0 && re[1].gone === 1 && re[1].texts[0].includes('Camry') && re.slice(2).every((x) => x.gone === 0), re.map((x) => x.gone));
await scan([RANGER]); await run(); await scan([]); await run(); await scan([]); r = await run();
check('...the old id comes back and then goes: told', r.gone === 1 && r.texts[0].includes('Ranger'), r);

/* ---- 5. leaving soon ---- */
await reset();
await store([saved('harrys-old', 2001, 'Honda', 'Civic'), saved('slow-old', 2001, 'Honda', 'Accord', FROZEN)]);
await scan([car(0, 'harrys-old', '', 2001, 'Honda', 'Civic', 38), car(1, 'slow-old', '', 2001, 'Honda', 'Accord', 38)]);
r = await run();
check('leaving soon for a car without a VIN; none where the list stands still', r.leaving === 1 && r.texts.length === 1 && r.texts[0].includes('Civic') && !r.texts[0].includes('Accord'), r);
r = await run();
check('...once', r.texts.length === 0, r);

/* ---- 6. a browser's list replaces the old form ---- */
const sync = async (body) => { const x = await handleEmailAlertsSync(new Request('https://x/', { method: 'POST', body: JSON.stringify({ token: TOKEN, watches: [], ...body }) }), env); return x.json(); };
const now = async () => JSON.parse((await env.DB.prepare('SELECT saved_json AS j FROM email_watchers').first()).j || '[]').map((s) => s.key);
await store([saved('HARRYS-1A', 2004, 'Ford', 'Ranger'), saved('OTHER-BROWSERS-9', 2000, 'Kia', 'Rio')]);
await sync({ saved: [saved('harrys-1a', 2004, 'Ford', 'Ranger')], had: { watches: [], saved: ['harrys-1a'] } });
check('the same car is stored once, in the new form; another browser’s stays', same(await now(), ['harrys-1a', 'OTHER-BROWSERS-9']), await now());
await store([saved('HARRYS-1A', 2004, 'Ford', 'Ranger'), saved('OTHER-BROWSERS-9', 2000, 'Kia', 'Rio')]);
await sync({ saved: [], had: { watches: [], saved: ['harrys-1a'] } });
check('taken off the list in this browser: its old form goes too', same(await now(), ['OTHER-BROWSERS-9']), await now());

/* ---- 7. the look-up itself ---- */
const ODD = 'eichelbergers-springgrove-70092 3.0-good 6spd-good 4dr 260k black no damage 10/15/25';
const LOT = [RANGER, CAMRY, M1, M2, car(1, ODD, '', 2001, 'BMW', '330i'), car(1, '1208-6579', '', 1999, 'Audi', 'A4')];
const ask = async (t) => { const x = await handleVehicleDetail(new Request('https://x/'), env, null, t); return x.status === 200 ? (await x.json()).vehicle.id : x.status; };
const WANT = [['harrys-1a', 'harrys-1a'], ['4T1BE32K05U512345', 7878997], ['4t1be32k05u512345', 7878997], ['7878997', 7878997], [LONG, LONG], [LONG2, LONG2], [ODD, ODD],
  ['1208-6579', '1208-6579'], ['1208-657', 404], ['208-6579', 404], ['nothere', 404], ['x'.repeat(101), 400]];
const all = async () => { const got = []; for (const [t] of WANT) got.push(await ask(t)); return got; };
const want = WANT.map((w) => w[1]);
for (const form of ['text', 'all']) {
  await scan(LOT, { form });
  let got = await all();
  check(`every key finds its car, index as ${form === 'text' ? 'text' : 'gzip blocks'}`, same(got, want), got);
  // The kept directory is from the scan before, the blocks are new already.
  const d = JSON.parse((await env.DB.prepare('SELECT directory FROM inv_meta').first()).directory);
  if (form === 'text') delete d.vindexText; else d.vindexText = 1;
  rememberDirectory(d);
  got = await all();
  check('...and with a directory that still names the other form', same(got, want), got);
}
const put = async (kind, variant, body) => (await handlePutShard(new Request('https://x/', { method: 'PUT', body, headers: { 'x-content-sha256': 'a'.repeat(64) } }), env, kind, '1', variant)).status;
check('only the index goes in as text, and only JSON', await put('yard', 'text', '{}') === 400 && await put('vindex', 'text', 'nope') === 400 && await put('vindex', 'all', '{}') === 400 && await put('vindex', 'text', '{"a":[1,2]}') === 200);
check('the Worker says that it takes text', (await (await handleManifest(null, env)).json()).accepts.includes('vindex/text'));

console.log(fails ? `\n${fails} FAILED` : '\nALL PASS');
process.exit(fails ? 1 : 0);
