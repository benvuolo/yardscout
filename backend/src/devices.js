/* Anonymous native devices (iOS + Android apps): push alerts with zero signup.
 *
 * The app registers {deviceId, apnsToken|fcmToken, tier, watches[]} and
 * re-registers whenever watches or tier change. No email, no account:
 *   - Pro devices  → instant push on every inventory commit (arrivals) and
 *                    sale-day pushes, mirroring the account-based Pro path.
 *   - Free devices → ONE weekly summary push from the Monday cron ("Your
 *                    watches matched N arrivals this week"), replacing the
 *                    old weekly digest email.
 *   - Free instant (2026-11-16) → a free device may flag ONE watch as
 *                    instant ({..., instant: true} on that entry of
 *                    watches[]). Cars matching that watch within
 *                    FREE_INSTANT_RADIUS_MI (or its own smaller radius) get
 *                    the same arrivals push Pro gets, on each commit, from
 *                    whatever send budget Pro left. Everything else stays on
 *                    the Monday summary. There are no accounts: the limit is
 *                    one instant watch per install row, and one row per push
 *                    token (registration steals a token from any older row),
 *                    so a phone has one instant watch however often the app
 *                    is reinstalled. A build that never sends the flag
 *                    stores NULL and behaves exactly as before.
 *
 * Channels: APNs for iOS (apns.js), FCM HTTP v1 for Android (fcm.js). A
 * device has exactly one platform, so exactly one token column is set;
 * sendDevicePush picks the channel and prunes dead tokens uniformly.
 *
 * Tier is client-claimed for now — the whole app is client-gated, so this is
 * consistent; store receipt validation can harden it later.
 */

import { json, err, isoNow, unseenItems, unseenCost, runBatched } from './util.js';
import { sendApns, apnsConfigured } from './apns.js';
import { sendFcm, fcmConfigured, fcmSendCost } from './fcm.js';
import { hasRoom, ownCap } from './commit_budget.js';
import {
  watchMatches, digestText, digestUpsell, salesForWatches, fmtSaleRange, loadArrivals, sanitizeVpicFilters,
  alertCars, alertScan,
} from './alerts.js';
import { sanitizeSaved } from './saved_alerts.js';
import { countOk, FREE_INSTANT_METRIC } from './ops.js';

const MAX_WATCHES_PER_DEVICE = 20;
const MAX_WATCHES_FREE = 5;
const FREE_RADIUS_CAP_MI = 250;
const MAX_SENDS_PER_COMMIT = 25;    // outside a scan commit only (admin test route); a commit uses commit_budget.js
// Free instant alert: one watch per free device, cars within this many miles
// of its centre (or the watch's own radius when that is smaller).
export const FREE_INSTANT_RADIUS_MI = 50;
const MAX_WEEKLY_PUSHES = 40;
const MAX_SALE_YARDS_PER_PUSH = 3;

/** True when at least one native push channel can send. */
export function devicePushConfigured(env) {
  return apnsConfigured(env) || fcmConfigured(env);
}

/** Send one push to a device row via whichever channel it registered.
 * Returns {ok}. Dead tokens (uninstall / rotation) are cleared in-place so
 * every dispatch path prunes identically — the APNs feedback contract,
 * extended to FCM 404/UNREGISTERED. */
export async function sendDevicePush(env, d, payload) {
  if (d.apns_token && apnsConfigured(env)) {
    const res = await sendApns(env, d.apns_token, payload);
    if (res.gone) {
      await env.DB.prepare('UPDATE devices SET apns_token = NULL WHERE id = ?1').bind(d.id).run();
    }
    return { ok: res.ok, ...(res.deferred ? { deferred: true } : {}) };
  }
  if (d.fcm_token && fcmConfigured(env)) {
    const res = await sendFcm(env, d.fcm_token, payload);
    if (res.gone) {
      await env.DB.prepare('UPDATE devices SET fcm_token = NULL WHERE id = ?1').bind(d.id).run();
    }
    return { ok: res.ok, ...(res.deferred ? { deferred: true } : {}) };
  }
  return { ok: false };
}

/** Outside calls one push to this device row makes (commit_budget.js). */
export function devicePushCost(env, d) {
  if (d.apns_token && apnsConfigured(env)) return 1;
  if (d.fcm_token && fcmConfigured(env)) return fcmSendCost();
  return 0;
}
/** Room in the scan commit's budget for one push to `d` and the writes after
 * it (`writes` D1 calls, plus one in case the token turns out dead)? */
export function roomForPush(env, d, writes = 1) {
  return hasRoom(env, { ext: devicePushCost(env, d), svc: writes + 1 });
}

// Devices that can currently receive a push (either channel).
const PUSHABLE = '(apns_token IS NOT NULL OR fcm_token IS NOT NULL)';

/** Kept watches plus the free instant watch: {watches, instant}. `instant` is
 * the first KEPT watch the client flagged `instant: true` (free tier only;
 * later flags are ignored), a copy with radius_mi clamped to
 * FREE_INSTANT_RADIUS_MI, or null. Pro never has one (Pro is instant on
 * every watch already). */
function sanitizeWatches(raw, tier) {
  const out = [];
  let instant = null;
  if (!Array.isArray(raw)) return { watches: out, instant };
  const cap = tier === 'pro' ? MAX_WATCHES_PER_DEVICE : MAX_WATCHES_FREE;
  // Cap what's KEPT, not what's read: a free watch dropped below (no centre)
  // must not push a valid one past the cap.
  for (const w of raw.slice(0, MAX_WATCHES_PER_DEVICE * 2)) {
    if (out.length >= cap) break;
    const make = String(w.make || '').trim().slice(0, 40) || null;
    const model = String(w.model || '').trim().slice(0, 60) || null;
    if (!make && !model) continue;
    const lat = Number.isFinite(+w.lat) ? +w.lat : null;
    const lng = Number.isFinite(+w.lng) ? +w.lng : null;
    let radiusMi = Number.isFinite(+w.radiusMi) && +w.radiusMi > 0
      ? Math.min(Math.floor(+w.radiusMi), 3000) : null;
    if (tier !== 'pro') {
      // Free watches must be radius-scoped; nationwide is Pro.
      if (lat == null || lng == null || !radiusMi) continue;
      radiusMi = Math.min(radiusMi, FREE_RADIUS_CAP_MI);
    }
    // Trim / drivetrain / engine filters are Pro — silently dropped for free
    // devices (the client never shows them to free users; old clients never
    // send them).
    const { driveFilter, trimFilter, engineFilter } = sanitizeVpicFilters(tier === 'pro' ? w : null);
    const kept = {
      make, model,
      year_min: Number.isFinite(+w.yearMin) && +w.yearMin > 1900 ? Math.floor(+w.yearMin) : null,
      year_max: Number.isFinite(+w.yearMax) && +w.yearMax > 1900 ? Math.floor(+w.yearMax) : null,
      lat: (lat != null && lng != null) ? lat : null,
      lng: (lat != null && lng != null) ? lng : null,
      radius_mi: radiusMi,
      drive_filter: driveFilter || null,
      trim_filter: trimFilter || null,
      ...(engineFilter ? { engine_filter: engineFilter } : {}),
    };
    out.push(kept);
    // Free watches always have a centre and radius here (checked above).
    if (tier !== 'pro' && !instant && w.instant === true) {
      instant = { ...kept, radius_mi: Math.min(radiusMi, FREE_INSTANT_RADIUS_MI) };
    }
  }
  return { watches: out, instant };
}

/** POST /v1/device/register — {deviceId, apnsToken?|fcmToken?, platform?,
 * tier?, watches?, saved?}. Idempotent upsert; called on push-enable and on
 * every watch/tier/saved-car change. iOS sends apnsToken, Android sends
 * fcmToken. `saved` mirrors the yard-visit list for saved-car alerts (Pro);
 * old clients omit it and the column stays empty. */
export async function handleDeviceRegister(req, env) {
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  const deviceId = String(body.deviceId || '');
  if (!/^[0-9a-f-]{36}$/i.test(deviceId)) return err(400, 'bad_device', 'deviceId must be a uuid.');
  const apnsToken = /^[0-9a-f]{32,200}$/i.test(String(body.apnsToken || ''))
    ? String(body.apnsToken).toLowerCase() : null;
  // FCM registration tokens: opaque, longer, and case-sensitive — typically
  // "<instance-id>:APA91b…" (~140-180 chars). Accept the documented charset,
  // never lowercase.
  const fcmToken = /^[A-Za-z0-9_:-]{80,512}$/.test(String(body.fcmToken || ''))
    ? String(body.fcmToken) : null;
  const tier = body.tier === 'pro' ? 'pro' : 'free';
  // `instant` is set only when a free build flags a watch (see sanitizeWatches);
  // every re-registration rewrites it, so moving the flag or going Pro clears
  // the old one.
  const { watches, instant } = sanitizeWatches(body.watches, tier);
  // Saved cars are stored for every tier (the list is free) but only Pro
  // devices are dispatched — see saved_alerts.js.
  const saved = sanitizeSaved(body.saved);
  const now = isoNow();

  // Push tokens must be unique — steal them from any stale row (reinstall
  // generates a fresh deviceId but the store may hand back the same token).
  // This is also what makes the free instant alert "one per phone": the old
  // row loses the token (so PUSHABLE no longer selects it) and its instant
  // watch with it.
  if (apnsToken) {
    await env.DB.prepare('UPDATE devices SET apns_token = NULL, instant_watch_json = NULL WHERE apns_token = ?1 AND id != ?2')
      .bind(apnsToken, deviceId).run();
  }
  if (fcmToken) {
    await env.DB.prepare('UPDATE devices SET fcm_token = NULL, instant_watch_json = NULL WHERE fcm_token = ?1 AND id != ?2')
      .bind(fcmToken, deviceId).run();
  }
  const defaultPlatform = fcmToken ? 'android' : 'ios';
  await env.DB.prepare(
    `INSERT INTO devices (id, apns_token, fcm_token, platform, tier, watches_json, saved_json, instant_watch_json, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?8, ?9, ?7, ?7)
     ON CONFLICT (id) DO UPDATE SET
       apns_token = COALESCE(?2, apns_token), fcm_token = COALESCE(?3, fcm_token),
       tier = ?5, watches_json = ?6, saved_json = ?8, instant_watch_json = ?9, updated_at = ?7`
  ).bind(deviceId, apnsToken, fcmToken, String(body.platform || defaultPlatform).slice(0, 12), tier,
         JSON.stringify(watches), now, saved.length ? JSON.stringify(saved) : null,
         instant ? JSON.stringify(instant) : null).run();

  // First-watch check-in clock: starts the first time this device syncs any
  // watch, never resets (see dispatchFirstWatchCheckins).
  if (watches.length) {
    await env.DB.prepare('UPDATE devices SET first_watch_at = COALESCE(first_watch_at, ?1) WHERE id = ?2')
      .bind(now, deviceId).run();
  }

  // New watches alert on FUTURE arrivals: seed dedupe with current matches.
  const existing = await loadArrivals(env);
  const stmt = env.DB.prepare(
    'INSERT OR IGNORE INTO device_alerts_sent (device_id, vehicle_id, sent_at) VALUES (?1, ?2, ?3)'
  );
  const seeds = existing.filter((v) => watches.some((w) => watchMatches(w, v)))
    .map((v) => stmt.bind(deviceId, String(v.id), now));
  for (let i = 0; i < seeds.length; i += 80) await env.DB.batch(seeds.slice(i, i + 80));

  const push = (!!apnsToken && apnsConfigured(env)) || (!!fcmToken && fcmConfigured(env));
  return json({
    ok: true, watches: watches.length, saved: saved.length, push,
    // Only when a watch was flagged: what the server will push instantly.
    ...(instant ? { instant: { make: instant.make, model: instant.model, radiusMi: instant.radius_mi } } : {}),
  });
}

/** POST /v1/device/test — {deviceId}: one test push to that device. */
export async function handleDeviceTest(req, env) {
  if (!devicePushConfigured(env)) return err(503, 'push_off', 'Native push is not configured yet.');
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  const d = await env.DB.prepare('SELECT id, apns_token, fcm_token FROM devices WHERE id = ?1')
    .bind(String(body.deviceId || '')).first();
  if (!d || (!d.apns_token && !d.fcm_token)) {
    return err(404, 'no_token', 'Device has no push token registered.');
  }
  const res = await sendDevicePush(env, d, {
    title: 'YardScout test', body: 'Push alerts are working on this device.',
  });
  return json({ ok: res.ok });
}

function parseWatches(row) {
  try { return JSON.parse(row.watches_json || '[]'); } catch { return []; }
}

/* Dedupe read and "sent" write, each as D1 batches (one round trip per 100
 * cars): the commit's dispatchers share one budget of calls. */
function freshOnly(env, deviceId, matched) {
  return unseenItems(env,
    'SELECT 1 AS x FROM device_alerts_sent WHERE device_id = ?1 AND vehicle_id = ?2', deviceId, matched);
}

async function markSent(env, deviceId, fresh) {
  const at = isoNow();
  const ins = env.DB.prepare(
    'INSERT OR IGNORE INTO device_alerts_sent (device_id, vehicle_id, sent_at) VALUES (?1, ?2, ?3)');
  await runBatched(env, [
    ...fresh.map((v) => ins.bind(deviceId, String(v.id), at)),
    env.DB.prepare('UPDATE devices SET last_push_at = ?1 WHERE id = ?2').bind(at, deviceId),
  ]);
}
/** D1 calls markSent() makes for n cars. */
const markSentCost = (n) => unseenCost(n + 1);

function parseInstant(row) {
  if (!row.instant_watch_json) return null;
  try {
    const w = JSON.parse(row.instant_watch_json);
    // Re-clamp on read: the stored row is trusted, but the rule is the rule.
    if (!w || w.lat == null || w.lng == null || !w.radius_mi) return null;
    return { ...w, radius_mi: Math.min(w.radius_mi, FREE_INSTANT_RADIUS_MI) };
  } catch { return null; }
}

/** One arrivals push to one device for the cars `watches` match. Returns
 * 'skip' (nothing new), 'ok', 'fail', 'carry' (something new, but `dry` or no
 * room in the commit budget: nothing sent, nothing marked, the next scan
 * finds the same cars) or 'unchecked' (no room even to look). Shared by Pro
 * and free instant so both use the same payload, dedupe table and token
 * pruning. */
async function pushArrivals(env, d, watches, arrivals, { dry = false, scan = null } = {}) {
  const matched = arrivals.filter((v) => watches.some((w) => watchMatches(w, v)));
  if (!matched.length) return 'skip';
  if (!hasRoom(env, { svc: unseenCost(matched.length) })) return 'unchecked';
  const fresh = await freshOnly(env, d.id, matched);
  if (!fresh.length) return 'skip';
  if (dry || !roomForPush(env, d, markSentCost(fresh.length))) return 'carry';
  const res = await sendDevicePush(env, d, {
    title: `${fresh.length} watched car${fresh.length === 1 ? '' : 's'} just hit the yard`,
    body: digestText(fresh),
    // Deep link to the (first) alerted car: the app bypasses its inventory
    // cache on alert entry and opens the car's card (#alert= routes there).
    // Backward-compatible — shipped app versions ignore the url key.
    url: '/#alert=' + encodeURIComponent(String(fresh[0].id)),
    // The scan these cars are from, and the cars (see alertCars).
    ...(alertScan(scan) ? { scan: alertScan(scan) } : {}),
    cars: alertCars(fresh),
  });
  if (res.deferred) return 'carry';
  if (!res.ok) return 'fail';
  await markSent(env, d.id, fresh);
  return 'ok';
}

/** Instant arrivals push, called from handleCommit. Same shape of arrivals
 * array. PRO devices first (every watch, any distance); then FREE devices
 * with an instant watch, only that watch, only within its clamped radius, and
 * only from the sends Pro left of MAX_SENDS_PER_COMMIT. A device that is cut
 * (this cap, or the commit's call budget, commit_budget.js) loses nothing:
 * its cars are not marked sent, so the next scan finds them again and a free
 * device's Monday summary still lists them. Both tiers are taken
 * longest-unpushed first, so repeated cuts rotate.
 *
 * handleCommit runs the two tiers as separate steps (`phase: 'pro'` early,
 * `phase: 'free'` after every Pro step, passing the Pro sends as
 * `sendsBefore`); the admin test route runs both at once ('all').
 * Returns {devices, sends, freeInstant, carried, unchecked}: `carried`
 * devices had a new car and were not served, `unchecked` were not looked at. */
export async function dispatchDeviceAlerts(env, arrivals, { phase = 'all', sendsBefore = 0, scan = null } = {}) {
  const out = { devices: 0, sends: 0, freeInstant: 0, carried: 0, unchecked: 0 };
  if (!devicePushConfigured(env) || !Array.isArray(arrivals) || !arrivals.length) return out;
  const maxSends = ownCap(env, MAX_SENDS_PER_COMMIT);
  let sends = sendsBefore, cut = false;
  /** Walk one tier. watchesOf(row) → the watches to match, or null to skip. */
  const walk = async (list, watchesOf, label, onOk) => {
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      const watches = watchesOf(d);
      if (!watches) continue;
      const capHit = sends >= maxSends;
      const r = await pushArrivals(env, d, watches, arrivals, { dry: cut || capHit, scan });
      if (r === 'skip') continue;
      if (r === 'unchecked') { out.unchecked += list.length - i; break; }
      if (r === 'carry') {
        if (!cut) console.log(`device alert budget hit (${label}${capHit ? ', per-commit cap' : ', commit budget'}): the rest are carried to the next scan`);
        cut = true;
        out.carried++;
        continue;
      }
      sends++;
      if (r === 'ok') { out.devices++; if (onOk) await onOk(); }
    }
  };
  if (phase !== 'free') {
    const rows = (await env.DB.prepare(
      `SELECT id, apns_token, fcm_token, watches_json FROM devices WHERE tier = 'pro' AND ${PUSHABLE}
        ORDER BY last_push_at IS NOT NULL, last_push_at`
    ).all()).results || [];
    await walk(rows, (d) => parseWatches(d), 'Pro');
  }
  if (phase !== 'pro') {
    const free = (await env.DB.prepare(
      `SELECT id, apns_token, fcm_token, instant_watch_json FROM devices
        WHERE tier != 'pro' AND instant_watch_json IS NOT NULL AND ${PUSHABLE}
        ORDER BY last_push_at IS NOT NULL, last_push_at`
    ).all()).results || [];
    await walk(free, (d) => { const w = parseInstant(d); return w ? [w] : null; }, 'free instant; they also go in the Monday summary',
      async () => { out.freeInstant++; await countOk(env, FREE_INSTANT_METRIC); });
  }
  out.sends = sends - sendsBefore;
  return out;
}

/** Instant sale-day push for PRO devices — called from handleCommit after
 * storeSaleEvents (dispatchSaleAlerts stores them first). */
export async function dispatchDeviceSaleAlerts(env) {
  if (!devicePushConfigured(env)) return { devices: 0, sends: 0 };
  const rows = (await env.DB.prepare(
    `SELECT id, apns_token, fcm_token, watches_json FROM devices WHERE tier = 'pro' AND ${PUSHABLE}`
  ).all()).results || [];
  let sends = 0, devices = 0, carried = 0, unchecked = 0;
  for (let i = 0; i < rows.length; i++) {
    const d = rows[i];
    if (sends >= ownCap(env, MAX_SENDS_PER_COMMIT)) { unchecked += rows.length - i; break; }
    const watches = parseWatches(d).filter((w) => w.lat != null && w.radius_mi);
    if (!watches.length) continue;
    // Room for this device's sale look-ups (commit_budget.js)?
    if (!hasRoom(env, { svc: 14 })) { unchecked += rows.length - i; break; }
    const sales = await salesForWatches(env, watches);
    const fresh = [];
    for (const s of sales) {
      const seen = await env.DB.prepare(
        'SELECT 1 AS x FROM device_sale_alerts_sent WHERE device_id = ?1 AND event_key = ?2'
      ).bind(d.id, s.event_key).first();
      if (!seen) fresh.push(s);
    }
    if (!fresh.length) continue;
    const shown = fresh.slice(0, MAX_SALE_YARDS_PER_PUSH);
    // No room: not marked sent; the sale rides every commit until it ends.
    if (!roomForPush(env, d, fresh.length)) { carried++; unchecked += rows.length - i - 1; break; }
    const res = await sendDevicePush(env, d, {
      title: shown[0].pct ? `${shown[0].pct}% off sale near you` : 'Yard sale day near you',
      body: shown.map((s) =>
        `${s.yard} — ${fmtSaleRange(s.start_date, s.end_date)}${s.pct ? ` (${s.pct}% off)` : ''}`
      ).join('\n') + (fresh.length > shown.length ? `\n…and ${fresh.length - shown.length} more` : ''),
    });
    if (res.deferred) { carried++; unchecked += rows.length - i - 1; break; }
    sends++;
    if (res.ok) {
      devices++;
      for (const s of fresh) {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO device_sale_alerts_sent (device_id, event_key, sent_at) VALUES (?1, ?2, ?3)'
        ).bind(d.id, s.event_key, isoNow()).run();
      }
    }
  }
  return { devices, sends, carried, unchecked };
}

/** The one Pro clause in a Monday summary for a free device WITH an instant
 * watch, or '' (caller falls back to digestUpsell). It counts only cars the
 * current instant watch certainly does not cover (another watch, or past its
 * clamped radius). A car the instant watch does cover but that is still
 * unsent here (cut by the commit budget, or matched before the flag was set)
 * is not counted, and nothing about when a car landed is stated. */
export function instantScopeLine(fresh, instant) {
  if (!instant || !Array.isArray(fresh) || !fresh.length) return '';
  const n = fresh.length;
  const k = fresh.filter((v) => !watchMatches(instant, v)).length;
  if (!k) return '';
  const subj = k === n ? (n === 1 ? 'This one is' : n === 2 ? 'Both are' : `All ${n} are`) : `${k} of these are`;
  return `${subj} outside your instant alert (${watchLabel(instant)}, ${instant.radius_mi} mi); Pro pushes every watch at any distance.`;
}

/** Weekly summary push for FREE devices — cron entry point (replaces the
 * digest email; no email exists in the device model at all). One push per
 * device: arrivals matched this week + upcoming sale days in watch radii. */
export async function sendWeeklyDevicePushes(env) {
  if (!devicePushConfigured(env)) return { devices: 0, sends: 0, arrivals: 0 };
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  const arrivals = await loadArrivals(env, since);

  const rows = (await env.DB.prepare(
    `SELECT id, apns_token, fcm_token, watches_json, instant_watch_json FROM devices WHERE tier != 'pro' AND ${PUSHABLE}`
  ).all()).results || [];
  let sends = 0, devices = 0;
  for (const d of rows) {
    if (sends >= MAX_WEEKLY_PUSHES) { console.log('weekly push budget hit — deferred to next week'); break; }
    const instant = parseInstant(d);
    const watches = parseWatches(d);
    if (!watches.length) continue;
    const matched = arrivals.filter((v) => watches.some((w) => watchMatches(w, v)));
    const fresh = await freshOnly(env, d.id, matched);

    const sales = await salesForWatches(env, watches.filter((w) => w.lat != null && w.radius_mi));
    const freshSales = [];
    for (const s of sales) {
      const seen = await env.DB.prepare(
        'SELECT 1 AS x FROM device_sale_alerts_sent WHERE device_id = ?1 AND event_key = ?2'
      ).bind(d.id, s.event_key).first();
      if (!seen) freshSales.push(s);
    }
    if (!fresh.length && !freshSales.length) continue;

    const salesLine = freshSales.length
      ? `\nSale day${freshSales.length === 1 ? '' : 's'}: ` + freshSales.slice(0, 2).map((s) =>
          `${s.yard} ${fmtSaleRange(s.start_date, s.end_date)}`).join(', ')
      : '';
    sends++;
    const res = await sendDevicePush(env, d, {
      title: fresh.length
        ? `Your week at the yards — ${fresh.length} watched car${fresh.length === 1 ? '' : 's'} arrived`
        : 'Sale days coming up near you',
      body: (fresh.length
        ? digestText(fresh) + '\n' + (instantScopeLine(fresh, instant) || digestUpsell(fresh, { short: true }))
        : '') + salesLine,
      // Same deep-link contract as the instant path when there are arrivals.
      ...(fresh.length ? { url: '/#alert=' + encodeURIComponent(String(fresh[0].id)), cars: alertCars(fresh) } : {}),
    });
    if (res.ok) {
      devices++;
      await markSent(env, d.id, fresh);
      for (const s of freshSales) {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO device_sale_alerts_sent (device_id, event_key, sent_at) VALUES (?1, ?2, ?3)'
        ).bind(d.id, s.event_key, isoNow()).run();
      }
    }
  }
  // Prune dedupe logs (mirrors alerts_sent pruning).
  const cutoff = new Date(Date.now() - 90 * 86400_000).toISOString();
  await env.DB.prepare('DELETE FROM device_alerts_sent WHERE sent_at < ?1').bind(cutoff).run();
  await env.DB.prepare('DELETE FROM device_sale_alerts_sent WHERE sent_at < ?1').bind(cutoff).run();
  return { devices, sends, arrivals: arrivals.length };
}

/* ===== first-watch check-in (free native devices, once per install) =====
 * ~48 h after a free device sets its first watch, ONE push: what has landed
 * for its watches since. Value first — the moment a new user learns the
 * watch works — with one short Pro clause. Nothing landed yet: keep looking
 * on each commit for up to 7 days, then give up silently. Never repeats. */
const CHECKIN_AFTER_MS = 48 * 3600_000;
const CHECKIN_GIVE_UP_MS = 7 * 86400_000;
const MAX_CHECKINS_PER_COMMIT = 20;

function watchLabel(w) {
  return [w.make, w.model].filter(Boolean).join(' ') || 'your watch';
}

export async function dispatchFirstWatchCheckins(env, { now = Date.now() } = {}) {
  if (!devicePushConfigured(env)) return { due: 0, sent: 0, gaveUp: 0 };
  const dueBefore = new Date(now - CHECKIN_AFTER_MS).toISOString();
  const rows = (await env.DB.prepare(
    `SELECT id, apns_token, fcm_token, watches_json, instant_watch_json, first_watch_at FROM devices
     WHERE tier != 'pro' AND checkin_at IS NULL AND first_watch_at IS NOT NULL
       AND first_watch_at <= ?1 AND ${PUSHABLE}
     ORDER BY first_watch_at LIMIT ?2`
  ).bind(dueBefore, MAX_CHECKINS_PER_COMMIT).all()).results || [];
  let sent = 0, gaveUp = 0, carried = 0, unchecked = 0;
  for (let i = 0; i < rows.length; i++) {
    const d = rows[i];
    // Room for this device's reads (commit_budget.js)? A device that is not
    // reached keeps checkin_at NULL and is looked at again on the next scan.
    if (!hasRoom(env, { svc: 4 })) { unchecked += rows.length - i; break; }
    const watches = parseWatches(d);
    const arrivals = watches.length ? await loadArrivals(env, d.first_watch_at) : [];
    const matched = arrivals.filter((v) => watches.some((w) => watchMatches(w, v)));
    if (!hasRoom(env, { svc: unseenCost(matched.length) + 1 })) { unchecked += rows.length - i; break; }
    const fresh = await freshOnly(env, d.id, matched);
    if (!fresh.length) {
      if (now - Date.parse(d.first_watch_at) >= CHECKIN_GIVE_UP_MS) {
        await env.DB.prepare('UPDATE devices SET checkin_at = ?1 WHERE id = ?2').bind(isoNow(), d.id).run();
        gaveUp++;
      }
      continue;
    }
    const w = watches.find((x) => fresh.some((v) => watchMatches(x, v))) || watches[0];
    const within = w && w.radius_mi ? ` within ${w.radius_mi} mi` : '';
    const n = fresh.length;
    // A device with an instant watch (2026-11-16) already heard about that
    // watch's nearby cars, so "Free gets a Monday recap" would undersell it.
    const inst = parseInstant(d);
    const tierLine = inst
      ? `Your instant alert is ${watchLabel(inst)} within ${inst.radius_mi} mi; the rest come in the Monday recap. Pro pushes every watch.`
      : 'Free gets a Monday recap; Pro pushes each one the day it lands.';
    if (!roomForPush(env, d, markSentCost(fresh.length) + 1)) { carried++; unchecked += rows.length - i - 1; break; }
    const res = await sendDevicePush(env, d, {
      title: `Since you started watching ${watchLabel(w)}`,
      body: `${n} landed${within}: ${digestText(fresh.slice(0, 2)).replace(/\n/g, '; ')}${n > 2 ? ` and ${n - 2} more` : ''}. `
        + tierLine,
      url: '/#alert=' + encodeURIComponent(String(fresh[0].id)),
      cars: alertCars(fresh),
    });
    if (res.deferred) { carried++; unchecked += rows.length - i - 1; break; }
    if (res.ok) {
      await markSent(env, d.id, fresh);
      await env.DB.prepare('UPDATE devices SET checkin_at = ?1 WHERE id = ?2').bind(isoNow(), d.id).run();
      sent++;
    }
  }
  return { due: rows.length, sent, gaveUp, carried, unchecked };
}

/* ===== test/ops helpers (x-admin-secret; same pattern as email_alerts) ===== */

/** POST /v1/admin/device-alerts/dispatch {arrivals:[...]} — manual dispatch
 * trigger. Runs the EXACT production path (matching, dedupe, channel pick,
 * token pruning) against caller-supplied arrivals without touching the
 * inventory tables. Used by the e2e test and for ops smoke tests (e.g.
 * verifying a real push lands on a device). */
export async function handleDeviceAlertsDispatchRun(req, env) {
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  const r = await dispatchDeviceAlerts(env, Array.isArray(body.arrivals) ? body.arrivals : [], { scan: body.scan || null });
  return json(r);
}

/** POST /v1/admin/device-digest/run — manual weekly device push trigger;
 * same code path as the Monday cron (mirrors /v1/admin/digest/run). */
/** POST /v1/admin/checkins/run {nowOffsetHours?} — run the first-watch
 * check-in pass now (or as if N hours from now, for tests/ops). */
export async function handleCheckinsRun(req, env) {
  let body = {};
  try { body = await req.json(); } catch { /* empty body ok */ }
  const off = Number.isFinite(+body.nowOffsetHours) ? +body.nowOffsetHours : 0;
  return json(await dispatchFirstWatchCheckins(env, { now: Date.now() + off * 3600_000 }));
}

export async function handleDeviceDigestRun(req, env) {
  return json(await sendWeeklyDevicePushes(env));
}
