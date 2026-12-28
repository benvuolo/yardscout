/* Saved-car alerts (Pro): "it's gone" / "leaving soon" for the yard-visit list.
 *
 * Clients mirror their saved cars (docs/app.js savedCars — VIN-or-id keys
 * plus year/make/model/location for the message) on the SAME sync paths
 * that carry watches: native devices via /v1/device/register (saved_json on
 * `devices`), web Pro members via /v1/email-alerts/sync (saved_json on
 * `email_watchers`). Capped at 50 keys per owner.
 *
 * Dispatch rides the post-scan commit hook (admin.js handleCommit →
 * ctx.waitUntil) next to the watch dispatches. For each owner's keys it
 * resolves the car exactly like handleVehicleDetail: vindex bucket shard →
 * ONE yard shard (never a scan of all vehicles), both memoized for the run.
 *   - in neither the index nor its own yard's list, two scans in a row →
 *     "gone" alert, once, ever (saved_alerts_sent kind='gone' ends the key's
 *     story; kind='missing' holds the first scan without it: one short read
 *     of a list is no proof, ops/data.md 2026-11-18). Guarded by the saved
 *     yard still being in the directory, so a yard that dropped out of a scan
 *     doesn't read as "everything there got crushed". A yard that has just
 *     put its whole list up anew (listFlushAt) may have given its cars new
 *     ids: for one without a VIN that is kind='unsure', and no word.
 *   - present and daysOn >= 0.8 × the yard's avgLifespanDays (and not past
 *     2× — the card stops claiming "leaving soon" there too) → "leaving soon"
 *     alert, once per key. Not at a yard whose list has stopped moving
 *     (listState): the app shows no countdown there either.
 * Pro is enforced per owner: devices by tier, email watchers by the KV
 * entitlement at send time. Free users get nothing here.
 *
 * CPU budget: shard parses are capped per run (MAX_YARD_PARSES) and so are
 * keys (MAX_KEYS_PER_RUN); anything deferred is picked up on the next commit
 * (~every 4 hours), which is well inside the "leaving soon" window.
 */

import { json, err, isoNow, MAX_CAR_ID } from './util.js';
import { makeResolver, savedOldKey } from './inv_resolve.js';
import { getDirectory } from './inventory.js';
import { sendDevicePush, devicePushConfigured, roomForPush } from './devices.js';
import { hasRoom, ownCap } from './commit_budget.js';
import { entActive, esc, unsubUrl } from './email_alerts.js';
import { resendFetch } from './ops.js';

const MAX_SAVED_PER_OWNER = 50;
const MAX_KEYS_PER_RUN = 300;      // ~2 resolves/ms worst case; well under the budget
const MAX_SENDS_PER_RUN = 20;      // outside a scan commit only (admin test route); a commit uses commit_budget.js
const LEAVING_RATIO = 0.8;         // mirrors the card's "leavingSoon" rule
const PAST_TYPICAL_RATIO = 2;      // past this the card stops claiming "soon"
const SENT_RETENTION_DAYS = 730;   // a car still on the saved list when its row goes would be told again

/* Until 2026-12-28 a scraper id was put in capitals and cut at 32 characters
 * like a VIN, and then never found: every car without a VIN (58,390 of 329,987
 * that day, at 132 yards) was reported "pulled or crushed" at the scan after
 * it was saved. What was told before this moment about a car without a VIN is
 * looked at once more (eventsFor). */
const IDS_KEPT_SINCE = '2026-12-28T08:00:00.000Z';
const isVin = (key) => /^[A-Za-z0-9]{11,17}$/.test(key);

/** A saved car's stored key, from an entry or from the bare key: a VIN in
 * capitals, as the index has it, or the scraper id as it is. '' when there is none. */
export function savedKey(s) {
  const key = String((s && typeof s === 'object' ? s.key : s) || '').trim().slice(0, MAX_CAR_ID);
  return isVin(key) ? key.toUpperCase() : key;
}
/** Both forms a key may be stored in: as savedKey has it, and as it was until then. */
export const savedKeyForms = (k) => [savedKey(k), savedOldKey(String(k || '').trim())];

/** Client payload → stored shape. Keys are VIN (uppercase) or scraper id. An
 * entry still in the old form goes when the same car is there in the new one. */
export function sanitizeSaved(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const s of raw.slice(0, MAX_SAVED_PER_OWNER)) {
    if (!s || typeof s !== 'object') continue;
    const key = savedKey(s);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      year: Number.isFinite(+s.year) ? Math.floor(+s.year) : null,
      make: String(s.make || '').trim().slice(0, 40),
      model: String(s.model || '').trim().slice(0, 60),
      location: String(s.location || '').trim().slice(0, 80),
    });
  }
  const old = new Set(out.filter((s) => savedOldKey(s.key) !== s.key).map((s) => savedOldKey(s.key)));
  return out.filter((s) => !old.has(s.key));
}

function parseSaved(rowJson) {
  try { const v = JSON.parse(rowJson || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

function daysOnLot(dateAdded) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateAdded || ''));
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  if (!Number.isFinite(t) || t > Date.now() + 2 * 86400_000) return null;
  return Math.max(0, Math.floor((Date.now() - t) / 86400_000));
}

function carName(s) {
  return `${s.year || ''} ${s.make || ''} ${s.model || ''}`.replace(/\s+/g, ' ').trim() || 'car';
}

/** Alert copy — the only place the wording lives. */
export function savedAlertPayload(ev) {
  const name = carName(ev.saved);
  const where = ev.saved.location ? ` at ${ev.saved.location}` : '';
  if (ev.kind === 'gone') {
    return {
      title: 'Saved car is off the yard’s list',
      body: `Your saved ${name}${where} is off the yard’s list — pulled or crushed.`,
      url: '/',
    };
  }
  const basis = ev.basis === 'yard' ? 'cars at this yard'
    : ev.basis === 'chain' ? 'cars at this chain' : 'cars at covered yards';
  return {
    title: `${name} — leaving soon?`,
    body: `Day ${ev.daysOn + 1} on the lot${where} — ${basis} typically last ~${ev.avg} days. Go soon if you want it.`,
    url: '/#alert=' + encodeURIComponent(String(ev.id)),
  };
}

/* ----- per-owner evaluation ----- */

async function sentFor(env, ownerKind, ownerId) {
  const rows = (await env.DB.prepare(
    'SELECT vehicle_key, kind, sent_at FROM saved_alerts_sent WHERE owner_kind = ?1 AND owner_id = ?2'
  ).bind(ownerKind, ownerId).all()).results || [];
  const m = new Map();
  for (const r of rows) m.set(r.vehicle_key + '|' + r.kind, r.sent_at);
  return m;
}

async function markSent(env, ownerKind, ownerId, events) {
  const stmt = env.DB.prepare(
    'INSERT OR IGNORE INTO saved_alerts_sent (owner_kind, owner_id, vehicle_key, kind, sent_at) VALUES (?1, ?2, ?3, ?4, ?5)'
  );
  const now = isoNow();
  await env.DB.batch(events.map((ev) => stmt.bind(ownerKind, ownerId, ev.saved.key, ev.kind, now)));
}

/** Events for one owner's saved list. budget.keys is decremented. */
async function eventsFor(env, dir, resolve, ownerKind, ownerId, saved, budget) {
  const sent = await sentFor(env, ownerKind, ownerId);
  const yardByLoc = dir._yardByLoc;
  const [iState, iFlush] = ['listState', 'listFlushAt'].map((n) => (dir.yardFields || []).indexOf(n));
  const relisted = (loc) => { const at = (dir.yards[yardByLoc.get(loc)] || [])[iFlush]; return !!at && Date.parse(dir.scrapedAt) - Date.parse(at) < 86400_000; };
  const out = [], notes = [];
  // Rows about a key that go with no message: set (kind, when) or taken back.
  const note = (key, kind, at) => notes.push(at
    ? env.DB.prepare(`INSERT INTO saved_alerts_sent (owner_kind, owner_id, vehicle_key, kind, sent_at) VALUES (?1, ?2, ?3, ?4, ?5)
        ON CONFLICT (owner_kind, owner_id, vehicle_key, kind) DO UPDATE SET sent_at = ?5`).bind(ownerKind, ownerId, key, kind, at)
    : env.DB.prepare('DELETE FROM saved_alerts_sent WHERE owner_kind = ?1 AND owner_id = ?2 AND vehicle_key = ?3 AND kind = ?4')
      .bind(ownerKind, ownerId, key, kind));
  for (const s of saved) {
    if (!s || !s.key) continue;
    // "Gone" is told once. Told about a car without a VIN before ids were kept
    // as they are, it was told unseen: looked at once more, without a message.
    const row = (kind) => savedKeyForms(s.key).find((k) => sent.has(k + '|' + kind));
    const told = row('gone');
    if (told && (isVin(s.key) || sent.get(told + '|gone') >= IDS_KEPT_SINCE)) continue;
    if (budget.keys <= 0) { budget.deferred++; continue; }
    budget.keys--;
    const r = await resolve(s.key, s);
    if (r.state === 'deferred') { budget.deferred++; continue; }
    if (r.state === 'unknown') continue;
    if (r.state === 'gone') {
      // Only when the saved yard is still being tracked — otherwise the
      // whole yard vanished from the scan, which says nothing about the car.
      if (!s.location || !yardByLoc.has(s.location)) continue;
      if (row('unsure')) continue;
      if (told) note(told, 'gone', isoNow() > IDS_KEPT_SINCE ? isoNow() : IDS_KEPT_SINCE);   // right: that stands
      else if (!isVin(s.key) && relisted(s.location)) note(s.key, 'unsure', dir.scrapedAt);
      else if (!row('missing')) note(s.key, 'missing', dir.scrapedAt);
      else if (sent.get(row('missing') + '|missing') !== dir.scrapedAt) out.push({ kind: 'gone', saved: s });
      continue;
    }
    if (told) note(told, 'gone');                              // it is there after all
    for (const kind of ['missing', 'unsure']) if (row(kind)) note(row(kind), kind);   // back on the list
    if (row('leaving')) continue;
    const y = dir.yards[r.yardIdx] || [];
    if (iState >= 0 && (y[iState] === 'stale' || y[iState] === 'frozen')) continue;
    const avg = y[5];
    const daysOn = daysOnLot(r.dateAdded);
    if (!avg || daysOn == null) continue;
    if (daysOn >= LEAVING_RATIO * avg && daysOn <= PAST_TYPICAL_RATIO * avg) {
      out.push({ kind: 'leaving', saved: s, id: r.id, daysOn, avg, basis: y[6] || 'all' });
    }
  }
  if (notes.length) await env.DB.batch(notes);
  return out;
}

/* ----- email channel (web Pro members) ----- */

async function sendSavedEmail(env, email, events) {
  const unsub = await unsubUrl(env, email);
  const lines = events.map((ev) => savedAlertPayload(ev));
  const subject = events.length === 1
    ? lines[0].title
    : `${events.length} updates on your saved cars`;
  const text = lines.map((l) => `${l.title}\n${l.body}`).join('\n\n')
    + `\n\nOpen your saved list: ${(env.APP_URL || 'https://yardscout.io/')}\n`
    + `Unsubscribe from email alerts (Pro is unaffected): ${unsub}\n`;
  const html = `<!doctype html><body style="margin:0;background:#141414;color:#eee;font-family:system-ui,-apple-system,sans-serif;">
<div style="max-width:540px;margin:0 auto;padding:24px 16px;">
  <p style="color:#bbb;font-size:14px;margin:0 0 4px;">YardScout saved-car alert</p>
  ${lines.map((l) => `<h2 style="margin:14px 0 4px;font-size:17px;color:#fff;">${esc(l.title)}</h2>
  <p style="color:#ccc;font-size:14px;line-height:1.6;margin:0;">${esc(l.body)}</p>`).join('')}
  <p style="margin:18px 0 0;"><a href="${esc(env.APP_URL || 'https://yardscout.io/')}" style="color:#2BB3CC;font-size:13px;">Open your saved list</a></p>
  <p style="color:#666;font-size:11px;margin:22px 0 0;border-top:1px solid #2a2a2a;padding-top:12px;">
    You get these because email alerts are on for ${esc(email)} (a YardScout Pro perk).
    <a href="${unsub}" style="color:#888;">Unsubscribe from email alerts</a> — your Pro membership is unaffected.</p>
</div></body>`;
  if (!env.RESEND_API_KEY) {
    if (env.DEV_MODE === '1') { console.log(`DEV saved-car email → ${email}: ${events.length} events`); return true; }
    return false;
  }
  const r = await resendFetch(env, 'email:saved', email, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_ALERTS_FROM || 'YardScout Alerts <alerts@yardscout.io>',
      to: [email], subject, text, html,
      headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    }),
  });
  if (!r.ok) console.log('saved-car email failed:', r.status, (await r.text()).slice(0, 200));
  return r.ok;
}

/* ----- entry point (handleCommit → ctx.waitUntil) ----- */

export async function dispatchSavedCarAlerts(env) {
  // `carried` owners had an alert the commit's call budget (commit_budget.js)
  // could not carry, `unchecked` were not looked at. Neither is marked sent:
  // every commit re-reads every saved list, so the next one finds them.
  const stats = { devices: 0, emails: 0, sends: 0, gone: 0, leaving: 0, deferred: 0, carried: 0, unchecked: 0 };
  const dir = await getDirectory(env);
  if (!dir || !Array.isArray(dir.yards)) return stats;
  dir._yardByLoc = new Map(dir.yards.map((y, i) => [y[0], i]));
  const resolve = makeResolver(env, dir);
  const budget = { keys: MAX_KEYS_PER_RUN, deferred: 0 };
  const maxSends = ownCap(env, MAX_SENDS_PER_RUN);

  // Native Pro devices → one push per event.
  if (devicePushConfigured(env)) {
    const rows = (await env.DB.prepare(
      `SELECT id, apns_token, fcm_token, saved_json FROM devices
        WHERE tier = 'pro' AND saved_json IS NOT NULL AND (apns_token IS NOT NULL OR fcm_token IS NOT NULL)`
    ).all()).results || [];
    for (let i = 0; i < rows.length; i++) {
      const d = rows[i];
      if (stats.sends >= maxSends || budget.keys <= 0) break;
      // Room for this owner's look-ups (one read, two per saved car) and notes?
      if (!hasRoom(env, { svc: 3 + 2 * MAX_SAVED_PER_OWNER })) { stats.unchecked += rows.length - i; break; }
      const events = await eventsFor(env, dir, resolve, 'device', d.id, parseSaved(d.saved_json), budget);
      const delivered = [];
      let cut = false;
      for (const ev of events) {
        if (stats.sends >= maxSends) break;
        if (!roomForPush(env, d, 1)) { cut = true; break; }
        const res = await sendDevicePush(env, d, savedAlertPayload(ev));
        if (res.deferred) { cut = true; break; }
        stats.sends++;
        if (res.ok) delivered.push(ev);
      }
      if (delivered.length) {
        stats.devices++;
        await markSent(env, 'device', d.id, delivered);
        for (const ev of delivered) stats[ev.kind]++;
      }
      if (cut) { stats.carried++; stats.unchecked += rows.length - i - 1; break; }
    }
  }

  // Web Pro members with email alerts on → one email per member per run.
  if (env.ENTITLEMENTS) {
    const rows = (await env.DB.prepare(
      'SELECT email, saved_json FROM email_watchers WHERE enabled = 1 AND saved_json IS NOT NULL'
    ).all()).results || [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (stats.sends >= maxSends || budget.keys <= 0) break;
      if (!hasRoom(env, { svc: 4 + 2 * MAX_SAVED_PER_OWNER })) { stats.unchecked += rows.length - i; break; }
      const events = await eventsFor(env, dir, resolve, 'email', row.email, parseSaved(row.saved_json), budget);
      if (!events.length) continue;
      const ent = await env.ENTITLEMENTS.get('ent:' + row.email, 'json');
      if (!entActive(ent)) continue;   // lapsed Pro: nothing, row kept
      if (!hasRoom(env, { ext: 1, svc: 1 })) { stats.carried++; stats.unchecked += rows.length - i - 1; break; }
      stats.sends++;
      if (await sendSavedEmail(env, row.email, events)) {
        stats.emails++;
        await markSent(env, 'email', row.email, events);
        for (const ev of events) stats[ev.kind]++;
      }
    }
  }

  stats.deferred = budget.deferred;
  if (hasRoom(env, { svc: 1 })) {
    await env.DB.prepare('DELETE FROM saved_alerts_sent WHERE sent_at < ?1')
      .bind(new Date(Date.now() - SENT_RETENTION_DAYS * 86400_000).toISOString()).run();
  }
  return stats;
}

/** POST /v1/admin/saved-alerts/dispatch (x-admin-secret) — manual trigger of
 * the exact production path against the live inventory shards. */
export async function handleSavedAlertsDispatchRun(req, env) {
  try {
    return json(await dispatchSavedCarAlerts(env));
  } catch (e) {
    return err(500, 'dispatch_failed', String(e && e.message || e));
  }
}
