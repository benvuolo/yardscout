/* Email alerts for web Pro members — the web counterpart of the native APNs
 * flow in devices.js.
 *
 * The web app has no accounts. A Pro member's identity is their entitlement
 * email (ENTITLEMENTS KV, written by the site Worker's entitlements.js; the
 * same namespace is bound to this Worker read/write so sync can validate
 * device tokens and dispatch can re-check Pro at send time). The web app
 * mirrors its localStorage watchlist here exactly like the native app mirrors
 * watches into `devices`:
 *
 *   POST /v1/email-alerts/sync {token, watches[], saved?, had?, enabled?}
 *     token = the 64-hex entitlement device token (tok:<token> → email).
 *     Pro-gated: a lapsed entitlement cannot sync.
 *     One list per email, filled by every browser the member uses: `had` is
 *     what this browser sent before (mergeBrowserList).
 *
 * Dispatch rides the same post-scan commit hook as push (admin.js
 * handleCommit → ctx.waitUntil): ONE email per subscriber per scan cycle
 * listing every new match, deduped per (email, vehicle) in email_alerts_sent
 * so overlapping scan windows never re-email the same car.
 *
 * Deliverability (non-negotiable):
 *   - every email carries a signed one-click unsubscribe link (no login), plus
 *     List-Unsubscribe / List-Unsubscribe-Post headers for mailbox providers;
 *   - unsubscribing kills the email channel only (enabled=0) — Pro is untouched;
 *   - the entitlement is re-checked in KV at send time, so a lapsed
 *     subscription stops emailing without any extra machinery.
 *
 * Copy stays honest about cadence: scans run ~every 4 hours, so alerts say
 * "same day", never "instant".
 */

import { json, err, isoNow, unseenItems, unseenCost, runBatched } from './util.js';
import { hasRoom, ownCap } from './commit_budget.js';
import { resendFetch } from './ops.js';
import { watchMatches, loadArrivals, sanitizeVpicFilters, alertTitle, setOutLate } from './alerts.js';
import { sanitizeSaved, savedKey, savedKeyForms } from './saved_alerts.js';

const MAX_WATCHES = 20;                 // per browser; mirrors MAX_WATCHES_PER_USER / device cap
const MAX_LIST = 60;                    // all of one member's browsers together
const MAX_HAD = 200;                   // a browser's own earlier entries, per sync (it may name more than it has now)
const MAX_EMAILS_PER_COMMIT = 20;       // outside a scan commit only (admin test route); a commit uses commit_budget.js
const MAX_VEHICLES_PER_EMAIL = 30;      // one digest email, never one-per-car

/* ===== entitlement lookups (ENTITLEMENTS KV — shared with the site Worker) ===== */

export function entActive(ent) {
  return !!(ent && ent.pro && (!ent.expiresAt || Date.parse(ent.expiresAt) > Date.now()));
}

/** 64-hex device token → {email, ent} or null. Same tok:/ent: layout the
 * site Worker writes (backend/site-proxy/src/entitlements.js). */
async function resolveEntToken(env, token) {
  if (!env.ENTITLEMENTS || !/^[0-9a-f]{64}$/.test(String(token || ''))) return null;
  const rec = await env.ENTITLEMENTS.get('tok:' + token, 'json');
  if (!rec || !rec.email) return null;
  const ent = await env.ENTITLEMENTS.get('ent:' + rec.email, 'json');
  return { email: rec.email, ent };
}

/* ===== watch sanitizing (same shape devices.js stores) ===== */

function sanitizeWatches(raw, max = MAX_WATCHES) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const w of raw.slice(0, max)) {
    if (!w || typeof w !== 'object') continue;
    const make = String(w.make || '').trim().slice(0, 40) || null;
    const model = String(w.model || '').trim().slice(0, 60) || null;
    if (!make && !model) continue;
    const lat = Number.isFinite(+w.lat) ? +w.lat : null;
    const lng = Number.isFinite(+w.lng) ? +w.lng : null;
    const radiusMi = Number.isFinite(+w.radiusMi) && +w.radiusMi > 0
      ? Math.min(Math.floor(+w.radiusMi), 3000) : null;
    // Sync is already Pro-gated (entitlement checked above), so the trim /
    // drivetrain / engine filters are accepted as-is; old clients never send
    // them.
    const { driveFilter, trimFilter, engineFilter } = sanitizeVpicFilters(w);
    out.push({
      make, model,
      year_min: Number.isFinite(+w.yearMin) && +w.yearMin > 1900 ? Math.floor(+w.yearMin) : null,
      year_max: Number.isFinite(+w.yearMax) && +w.yearMax > 1900 ? Math.floor(+w.yearMax) : null,
      lat: (lat != null && lng != null) ? lat : null,
      lng: (lat != null && lng != null) ? lng : null,
      radius_mi: radiusMi,
      drive_filter: driveFilter || null,
      trim_filter: trimFilter || null,
      ...(engineFilter ? { engine_filter: engineFilter } : {}),
    });
  }
  return out;
}

/* ===== one list per email, several browsers (2026-12-24) =====
 * Until then the last browser to send its list replaced the whole list: a
 * watch added on a laptop silently ended the emails for the watches made in
 * the phone's browser. Now a browser also names what it sent before (`had`).
 * Whatever is stored beyond that was made in another browser and stays; what
 * was in `had` and is not sent any more was removed there and goes. This
 * browser's own entries come first when a cap cuts. Without `had` (a page
 * from before this) and when the emails are turned off, the list is replaced
 * as before; so off and on again leaves exactly that browser's own list, and
 * a browser still in use adds its own again the next time it is opened. */
export function mergeBrowserList(stored, own, hadKeys, keyOf, max) {
  const skip = new Set([...own.map(keyOf), ...hadKeys]);
  const others = (Array.isArray(stored) ? stored : []).filter((x) => x && !skip.has(keyOf(x)));
  return [...own, ...others].slice(0, max);
}
/** Two stored watches are the same watch when every field set is the same
 * (fields added later count by themselves; an unset one is no difference). */
export function watchKey(w) {
  return JSON.stringify(Object.keys(w).filter((k) => w[k] != null).sort().map((k) => [k, w[k]]));
}
function parseList(text) {
  try { const v = JSON.parse(text || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

/* ===== signed unsubscribe tokens (no login, no expiry) ===== */

const b64u = {
  enc: (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (s) => {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  },
};

async function unsubSig(env, email) {
  const secret = env.EMAIL_UNSUB_SECRET || '';
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode('ys-unsub:' + secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(email));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function unsubUrl(env, email) {
  const base = (env.API_PUBLIC_URL || 'https://yardscout-api.yardscout.workers.dev').replace(/\/+$/, '');
  return `${base}/v1/email-alerts/unsubscribe?e=${encodeURIComponent(b64u.enc(email))}&sig=${await unsubSig(env, email)}`;
}

/* ===== sync + status (called by the web app) ===== */

/** POST /v1/email-alerts/sync {token, watches?, saved?, had?, enabled?} —
 * upsert the subscriber row for the token's entitlement email. Pro-gated.
 * `saved` mirrors the yard-visit list for saved-car alerts (optional; old
 * clients omit it). `had` = {watches: [...], saved: [keys]} this browser sent
 * before (mergeBrowserList). The answer's `watches` counts the whole list,
 * `own` this browser's part of it. */
export async function handleEmailAlertsSync(req, env) {
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  const resolved = await resolveEntToken(env, body.token);
  if (!resolved) return err(401, 'bad_token', 'Unlock Pro on this device first.');
  if (!entActive(resolved.ent)) {
    return err(403, 'pro_required', 'Email alerts are a Pro feature — your Pro has lapsed.');
  }
  const email = resolved.email;
  const own = sanitizeWatches(body.watches);
  let watches = own;
  let saved = sanitizeSaved(body.saved);
  const enabled = body.enabled === false ? 0 : 1;
  const now = isoNow();
  const row = await env.DB.prepare('SELECT watches_json, saved_json, enabled FROM email_watchers WHERE email = ?1').bind(email).first();
  if (row && enabled && body.had && typeof body.had === 'object') {
    const hadSaved = Array.isArray(body.had.saved) ? body.had.saved.slice(0, MAX_HAD) : [];
    watches = mergeBrowserList(parseList(row.watches_json), own, sanitizeWatches(body.had.watches, MAX_HAD).map(watchKey), watchKey, MAX_LIST);
    saved = sanitizeSaved(mergeBrowserList(parseList(row.saved_json), saved, hadSaved.flatMap(savedKeyForms), savedKey, MAX_HAD));
  }

  await env.DB.prepare(
    `INSERT INTO email_watchers (email, watches_json, saved_json, enabled, created_at, updated_at)
     VALUES (?1, ?2, ?5, ?3, ?4, ?4)
     ON CONFLICT (email) DO UPDATE SET watches_json = ?2, saved_json = ?5, enabled = ?3, updated_at = ?4`
  ).bind(email, JSON.stringify(watches), enabled, now, saved.length ? JSON.stringify(saved) : null).run();

  // Watches alert on FUTURE arrivals only (same contract as accounts and
  // devices): seed the dedupe log with everything a watch matches right now,
  // when that watch goes live. A watch that was live before is not seeded
  // again: a car found for it but carried to the next scan (commit_budget.js)
  // would be marked as sent without ever being mailed.
  const live = new Set(row && row.enabled ? parseList(row.watches_json).map(watchKey) : []);
  const started = own.filter((w) => !live.has(watchKey(w)));
  const existing = started.length ? await loadArrivals(env) : [];
  const stmt = env.DB.prepare(
    'INSERT OR IGNORE INTO email_alerts_sent (email, vehicle_id, sent_at) VALUES (?1, ?2, ?3)'
  );
  const seeds = existing.filter((v) => started.some((w) => watchMatches(w, v)))
    .map((v) => stmt.bind(email, String(v.id), now));
  for (let i = 0; i < seeds.length; i += 80) await env.DB.batch(seeds.slice(i, i + 80));

  return json({ ok: true, email, enabled: !!enabled, watches: watches.length, own: own.length, saved: saved.length, seeded: seeds.length });
}

/** GET /v1/email-alerts/status?token= → {pro, email, enabled, watches} */
export async function handleEmailAlertsStatus(req, env, url) {
  const resolved = await resolveEntToken(env, url.searchParams.get('token'));
  if (!resolved) return err(401, 'bad_token', 'Unlock Pro on this device first.');
  const pro = entActive(resolved.ent);
  const row = await env.DB.prepare(
    'SELECT watches_json, enabled FROM email_watchers WHERE email = ?1'
  ).bind(resolved.email).first();
  let n = 0;
  try { n = JSON.parse(row?.watches_json || '[]').length; } catch { /* count stays 0 */ }
  return json({
    pro, email: resolved.email,
    enabled: !!(row && row.enabled), synced: !!row, watches: n,
  });
}

/* ===== unsubscribe (signed link — GET from the email, POST for RFC 8058
 * one-click from mailbox providers). Kills the email channel only. ===== */

export async function handleEmailAlertsUnsubscribe(req, env, url) {
  let email;
  try { email = b64u.dec(url.searchParams.get('e') || ''); } catch { email = ''; }
  const sig = String(url.searchParams.get('sig') || '');
  if (!email || !/^[0-9a-f]{64}$/.test(sig) || sig !== await unsubSig(env, email)) {
    return err(400, 'bad_link', 'This unsubscribe link is invalid.');
  }
  await env.DB.prepare(
    `INSERT INTO email_watchers (email, watches_json, enabled, created_at, updated_at)
     VALUES (?1, '[]', 0, ?2, ?2)
     ON CONFLICT (email) DO UPDATE SET enabled = 0, updated_at = ?2`
  ).bind(email, isoNow()).run();

  if (req.method === 'POST') return json({ ok: true, unsubscribed: true });
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Unsubscribed — YardScout</title>
<body style="font-family:system-ui,sans-serif;background:#111;color:#eee;display:grid;place-items:center;min-height:90vh;margin:0;">
<div style="max-width:28rem;padding:2rem;text-align:center;">
<h2 style="margin:0 0 .5rem;">You're unsubscribed</h2>
<p style="color:#aaa;line-height:1.6;">No more email alerts to <strong>${email.replace(/</g, '&lt;')}</strong>.
Your Pro membership and your watchlist are unchanged — you can turn email alerts
back on any time from the Alerts tab at
<a href="https://yardscout.io/" style="color:#2BB3CC;">yardscout.io</a>.</p>
</div>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } });
}

/* ===== dispatch (called from handleCommit via ctx.waitUntil) ===== */

function fmtCar(v) {
  return `${v.year || ''} ${v.make || ''} ${v.model || ''}`.replace(/\s+/g, ' ').trim();
}

function carUrl(env, v) {
  const base = (env.APP_URL || 'https://yardscout.io/').replace(/\/+$/, '');
  return `${base}/#car=${encodeURIComponent(String(v.id))}`;
}

export const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function sendAlertEmail(env, email, matches) {
  const unsub = await unsubUrl(env, email);
  const n = matches.length;
  const shown = matches.slice(0, MAX_VEHICLES_PER_EMAIL);
  const more = n - shown.length;
  const title = alertTitle(matches);   // no "just hit the yard" when all were set out days ago

  const textLines = shown.map((v) => {
    const late = setOutLate(v);
    return `• ${fmtCar(v)} — ${v.location || 'unknown yard'}${v.row ? ` (Row ${v.row})` : ''}${late ? `, set out ${late}` : ''}\n  ${carUrl(env, v)}`;
  });
  if (more > 0) textLines.push(`…and ${more} more on the site.`);
  const text =
    `${matches.every((v) => setOutLate(v)) ? title : `${n} watched car${n === 1 ? '' : 's'} just showed up at the yard`} — found by the latest inventory scan:\n\n` +
    textLines.join('\n\n') +
    `\n\nYards crush cars within weeks — fresh arrivals are your best odds.\n` +
    `Scans run about every 4 hours, so you hear the same day a car is listed.\n\n` +
    `Manage watches: ${(env.APP_URL || 'https://yardscout.io/')}\n` +
    `Unsubscribe from email alerts (Pro is unaffected): ${unsub}\n`;

  const htmlRows = shown.map((v) => `
    <tr><td style="padding:10px 0;border-bottom:1px solid #2a2a2a;">
      <a href="${carUrl(env, v)}" style="color:#2BB3CC;font-weight:600;text-decoration:none;font-size:15px;">${esc(fmtCar(v))}</a><br>
      <span style="color:#999;font-size:13px;">${esc(v.location || 'unknown yard')}${v.row ? ` &middot; Row ${esc(v.row)}` : ''}${v.dateAdded ? ` &middot; listed ${esc(v.dateAdded)}` : ''}</span>
    </td></tr>`).join('');
  const html =
    `<!doctype html><body style="margin:0;background:#141414;color:#eee;font-family:system-ui,-apple-system,sans-serif;">
<div style="max-width:540px;margin:0 auto;padding:24px 16px;">
  <p style="color:#bbb;font-size:14px;margin:0 0 4px;">YardScout alert</p>
  <h2 style="margin:0 0 14px;font-size:19px;color:#fff;">${title}</h2>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${htmlRows}</table>
  ${more > 0 ? `<p style="color:#999;font-size:13px;">…and ${more} more on the site.</p>` : ''}
  <p style="color:#999;font-size:13px;line-height:1.6;margin:16px 0 0;">
    Yards crush cars within weeks — fresh arrivals are your best odds.
    Scans run about every 4 hours, so you hear the same day a car is listed.</p>
  <p style="margin:18px 0 0;"><a href="${esc((env.APP_URL || 'https://yardscout.io/'))}" style="color:#2BB3CC;font-size:13px;">Manage your watchlist</a></p>
  <p style="color:#666;font-size:11px;margin:22px 0 0;border-top:1px solid #2a2a2a;padding-top:12px;">
    You get these because email alerts are on for ${esc(email)} (a YardScout Pro perk).
    <a href="${unsub}" style="color:#888;">Unsubscribe from email alerts</a> — your Pro membership is unaffected.</p>
</div></body>`;

  if (!env.RESEND_API_KEY) {
    // Local dev: log-and-succeed so e2e can assert dedupe bookkeeping (same
    // convention as emailDigest in alerts.js). Prod without a key = undelivered.
    if (env.DEV_MODE === '1') {
      console.log(`DEV alert email → ${email}: ${n} matches; unsub ${unsub}`);
      return true;
    }
    return false;
  }
  const r = await resendFetch(env, 'email:pro-alert', email, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_ALERTS_FROM || 'YardScout Alerts <alerts@yardscout.io>',
      to: [email],
      subject: title,
      text, html,
      headers: {
        'List-Unsubscribe': `<${unsub}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }),
  });
  if (!r.ok) {
    console.log('alert email failed:', r.status, (await r.text()).slice(0, 200));
    return false;
  }
  // Log the Resend id — lets ops cross-check a send in the Resend dashboard.
  const sent = await r.json().catch(() => ({}));
  console.log(`alert email sent to ${email}: ${n} cars, resend id ${sent.id || '?'}`);
  return true;
}

/** One digest email per subscriber whose watches matched this commit's new
 * arrivals. Pro is re-checked in KV per subscriber at send time.
 * Returns {users, emails, carried, unchecked}: `carried` subscribers had a
 * new car and were not served (this function's cap, or the commit's call
 * budget, commit_budget.js). Nothing is marked sent for them, so the next
 * scan finds the same cars; subscribers are taken longest-unmailed first. */
export async function dispatchEmailAlerts(env, arrivals) {
  if (!Array.isArray(arrivals) || !arrivals.length || !env.ENTITLEMENTS) {
    return { users: 0, emails: 0, carried: 0, unchecked: 0 };
  }
  const rows = (await env.DB.prepare(
    `SELECT email, watches_json FROM email_watchers WHERE enabled = 1
      ORDER BY last_email_at IS NOT NULL, last_email_at`
  ).all()).results || [];

  let emails = 0, users = 0, carried = 0, unchecked = 0, cut = false;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    let watches;
    try { watches = JSON.parse(row.watches_json || '[]'); } catch { watches = []; }
    if (!watches.length) continue;
    const matched = arrivals.filter((v) => watches.some((w) => watchMatches(w, v)));
    if (!matched.length) continue;
    // Room for the dedupe read and the entitlement read?
    if (!hasRoom(env, { svc: unseenCost(matched.length) + 1 })) { unchecked += rows.length - i; break; }

    // Dedupe BEFORE the (costly) entitlement read.
    const fresh = await unseenItems(env,
      'SELECT 1 AS x FROM email_alerts_sent WHERE email = ?1 AND vehicle_id = ?2', row.email, matched);
    if (!fresh.length) continue;

    // Pro gate at send time: entitlement lapsed/refunded → no email, row kept
    // (re-subscribing after a renewal needs no re-sync).
    const ent = await env.ENTITLEMENTS.get('ent:' + row.email, 'json');
    if (!entActive(ent)) continue;

    if (!cut && emails >= ownCap(env, MAX_EMAILS_PER_COMMIT)) { console.log('email alert budget hit (per-commit cap): the rest are carried to the next scan'); cut = true; }
    if (!cut && !hasRoom(env, { ext: 1, svc: unseenCost(fresh.length + 1) })) { console.log('email alert budget hit (commit budget): the rest are carried to the next scan'); cut = true; }
    if (cut) { carried++; continue; }

    emails++;
    const delivered = await sendAlertEmail(env, row.email, fresh);
    if (delivered) {
      users++;
      const at = isoNow();
      const ins = env.DB.prepare('INSERT OR IGNORE INTO email_alerts_sent (email, vehicle_id, sent_at) VALUES (?1, ?2, ?3)');
      await runBatched(env, [
        ...fresh.map((v) => ins.bind(row.email, String(v.id), at)),
        env.DB.prepare('UPDATE email_watchers SET last_email_at = ?1 WHERE email = ?2').bind(at, row.email),
      ]);
    }
  }
  // Prune dedupe rows alongside the other sent-logs (90 days).
  if (hasRoom(env, { svc: 1 })) {
    await env.DB.prepare('DELETE FROM email_alerts_sent WHERE sent_at < ?1')
      .bind(new Date(Date.now() - 90 * 86400_000).toISOString()).run();
  }
  return { users, emails, carried, unchecked };
}

/* ===== test/ops helpers ===== */

/** POST /v1/admin/email-alerts/dispatch {arrivals:[...]} (x-admin-secret) —
 * manual dispatch trigger. Runs the EXACT production path (matching, dedupe,
 * send-time Pro gate, Resend send) against caller-supplied arrivals, without
 * touching the inventory tables. Used by the e2e test and for ops smoke
 * tests against production. */
export async function handleEmailAlertsDispatchRun(req, env) {
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  const r = await dispatchEmailAlerts(env, Array.isArray(body.arrivals) ? body.arrivals : []);
  return json(r);
}

/** POST /v1/admin/test/ent {email, token, pro?, expiresAt?} — DEV ONLY seam:
 * writes tok:/ent: records into the (local, empty) ENTITLEMENTS KV so the e2e
 * test can mint entitlements without the site Worker. 404s outside DEV_MODE. */
export async function handleTestEntitlement(req, env) {
  if (env.DEV_MODE !== '1') return err(404, 'not_found', 'No such endpoint.');
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  const email = String(body.email || '').toLowerCase();
  const token = String(body.token || '');
  if (!email || !/^[0-9a-f]{64}$/.test(token)) return err(400, 'bad_input', 'email + 64-hex token required.');
  await env.ENTITLEMENTS.put('ent:' + email, JSON.stringify({
    pro: body.pro !== false,
    source: 'test',
    expiresAt: body.expiresAt || null,
    createdAt: isoNow(),
  }));
  await env.ENTITLEMENTS.put('tok:' + token, JSON.stringify({ email, createdAt: isoNow() }));
  return json({ ok: true, email });
}
