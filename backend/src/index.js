/* YardScout API — Cloudflare Worker entry point / router.
 *
 * Public (tier-aware where noted):
 *   GET  /v1/health
 *   GET  /v1/app-version?platform=ios|android (native update banner / required update)
 *   GET  /v1/yards
 *   GET  /v1/inventory?lat&lng&radius        (tier-aware plan)
 *   GET  /v1/inventory/partsets              (tier-aware)
 *   GET  /v1/inventory/shard/:yardId         (tier-aware)
 *   GET  /v1/vehicles/:idOrVin               (tier-aware)
 *   POST /v1/coverage/request                 (Parts tab "ask us to add it")
 *   POST /v1/recap/signup | /v1/recap/add     (free Monday email, web; recap_signup.js)
 *   GET|POST /v1/recap/confirm, /v1/recap/unsubscribe
 *   POST /v1/free-alert/signup | code | status | off (free emailed alert, web; free_email_alert.js)
 *   GET|POST /v1/free-alert/confirm, /v1/free-alert/unsubscribe
 *   POST /v1/auth/request-link
 *   GET  /v1/auth/callback?token=
 *   GET  /v1/me                              (session required)
 *   POST /v1/auth/logout
 * Secret-protected:
 *   GET  /v1/admin/inventory/manifest             x-upload-token
 *   PUT  /v1/admin/inventory/shard/:kind/:key/:variant  x-upload-token
 *   POST /v1/admin/inventory/commit               x-upload-token
 *   POST /v1/admin/grant                          x-admin-secret
 *   GET  /v1/admin/users                          x-admin-secret
 *   POST /v1/admin/digest/run                     x-admin-secret (manual weekly-digest trigger)
 *   GET  /v1/admin/coverage                       x-admin-secret (request counts by key)
 *   POST /v1/events                               public (UTM funnel counters)
 *   GET  /v1/admin/attribution                    x-admin-secret (per-source funnel)
 *   GET  /v1/admin/scorecard                      x-admin-secret (weekly scorecard JSON, as in the daily email)
 *   POST /v1/admin/ent/grant                      x-ent-admin (owner comps → ENTITLEMENTS KV)
 *   POST /v1/admin/coverage/digest/run            x-admin-secret (manual owner-digest trigger)
 *   POST /v1/admin/saved-alerts/dispatch          x-admin-secret (manual saved-car alert dispatch)
 *   POST /v1/admin/free-alerts/dispatch           x-admin-secret (manual free emailed alert dispatch)
 *   POST /v1/admin/ops/check/run                  x-admin-secret (hourly owner-alert check now; {dryRun})
 *   POST /v1/admin/ops/daily/run                  x-admin-secret (daily health email now; {dryRun})
 *   POST /v1/admin/ops/canary                     x-admin-secret (owner phone as alert canary; {prefix})
 *   POST /v1/iap/revenuecat                       RevenueCat webhook auth
 */

import { json, err, corsHeaders, rateLimit, clientIp } from './util.js';
import {
  handleRequestLink, handleCallback, handleMe, handleLogout, getSessionUser,
} from './auth.js';
import {
  handleYards, handleInventoryPlan, handlePartSets, handleYardShard, handleVehicleDetail,
} from './inventory.js';
import {
  requireUpload, requireAdmin, handleManifest, handlePutShard, handleCommit,
  handleGrant, handleListUsers, handleRevenueCatWebhook,
  handleWaitlistJoin, handleWaitlistList,
} from './admin.js';
import { handleEvent, handleAttribution } from './attribution.js';
import { handleCompGrant } from './comps.js';
import { handleCheckout, handlePortal, handleStripeWebhook } from './billing.js';
import {
  handleWatchesList, handleWatchCreate, handleWatchDelete,
  handleVapidKey, handlePushSubscribe, handlePushUnsubscribe, handlePushTest,
  sendWeeklyDigests,
} from './alerts.js';
import {
  handleDeviceRegister, handleDeviceTest, sendWeeklyDevicePushes,
  handleDeviceAlertsDispatchRun, handleDeviceDigestRun, handleCheckinsRun,
} from './devices.js';
import {
  handleEmailAlertsSync, handleEmailAlertsStatus, handleEmailAlertsUnsubscribe,
  handleEmailAlertsDispatchRun, handleTestEntitlement,
} from './email_alerts.js';
import {
  handleCoverageRequest, handleCoverageList, maybeSendCoverageDigest,
} from './coverage.js';
import { handleSavedAlertsDispatchRun } from './saved_alerts.js';
import {
  handleRecapSignup, handleRecapAdd, handleRecapConfirmPage, handleRecapConfirm,
  handleRecapUnsubscribe, pruneRecap, recapRetryDue,
} from './recap_signup.js';
import {
  handleFreeAlertSignup, handleFreeAlertConfirmPage, handleFreeAlertConfirm, handleFreeAlertCode, handleFreeAlertStatus,
  handleFreeAlertOff, handleFreeAlertUnsubscribe, handleFreeAlertDispatchRun, pruneFreeAlerts,
  sendFreeAlertQuietNotes,
} from './free_email_alert.js';
import { runScanWatchdog } from './scan_watchdog.js';
import { runOpsCheck, runDailyReport, handleOpsCheckRun, handleOpsDailyRun, handleOpsCanarySet, handleScorecard } from './ops_monitor.js';
import { flushOps, opsFlusher } from './ops.js';
import { handleAppVersion } from './app_version.js';

export default {
  /* Cron (wrangler.toml [triggers]): weekly digest email for free users
   * whose watches matched arrivals this week. Pro users hear instantly via
   * dispatchAlerts on each inventory commit and are skipped here. */
  async scheduled(event, env, ctx) {
    // Hourly: scan watchdog, then the owner-alert check (ops_monitor.js),
    // which reads the watchdog decision just stored. The digests below must
    // ONLY run on the Monday cron — every cron in wrangler.toml lands here.
    if (event.cron === '23 * * * *') {
      ctx.waitUntil(
        runScanWatchdog(env)
          .then(async (r) => {
            console.log('scan watchdog:', JSON.stringify(r));
            // Last decision, readable at /v1/health (no secrets in it).
            if (env.ENTITLEMENTS) await env.ENTITLEMENTS.put('ops:scan-watchdog', JSON.stringify({ at: new Date().toISOString(), ...r }));
          })
          .catch((e) => console.log('scan watchdog failed:', e && (e.stack || e.message)))
          .then(() => runOpsCheck(env))
          .then((r) => console.log(`ops check: ${r.active.length} open, alerted [${r.alerted}], cleared [${r.cleared}], ${r.reason}`))
          .catch((e) => console.log('ops check failed:', e && (e.stack || e.message)))
          // Monday email sign-ups: unconfirmed addresses go after 7 days; a
          // recap held back at the Resend cap is retried on a later day.
          .then(() => pruneRecap(env))
          .catch((e) => console.log('recap prune failed:', e && (e.stack || e.message)))
          // Free emailed alert: the same 7-day rule for unconfirmed addresses.
          .then(() => pruneFreeAlerts(env))
          .catch((e) => console.log('free alert prune failed:', e && (e.stack || e.message)))
          // Free emailed alert: one "nothing within 50 mi yet" note per watch
          // quiet for 14 days (acts only in the 17:00 UTC hour).
          .then(() => sendFreeAlertQuietNotes(env))
          .then((r) => { if (!r.skipped && r.due) console.log('free alert quiet notes:', JSON.stringify(r)); })
          .catch((e) => console.log('free alert quiet notes failed:', e && (e.stack || e.message)))
          .then(async () => {
            if (!(await recapRetryDue(env))) return;
            const r = await sendWeeklyDigests(env);
            console.log(`weekly digest retry: ${r.users} users, ${r.emails} emails, ${r.held || 0} still held`);
          })
          .catch((e) => console.log('weekly digest retry failed:', e && (e.stack || e.message)))
          .finally(opsFlusher(env))   // the alert email's own counter
      );
      return;
    }
    // Daily 13:07 UTC: owner health email only.
    if (event.cron === '7 13 * * *') {
      ctx.waitUntil(
        runDailyReport(env)
          .then((r) => console.log(`ops daily: ${r.verdict}, sent=${r.sent}`))
          .catch((e) => console.log('ops daily failed:', e && (e.stack || e.message)))
          .finally(opsFlusher(env))
      );
      return;
    }
    if (event.cron && event.cron !== '0 15 * * 1') {
      console.log('unknown cron, ignoring:', event.cron);
      return;
    }
    ctx.waitUntil(
      sendWeeklyDigests(env)
        .then((r) => console.log(`weekly digest: ${r.users} users, ${r.emails} emails, ${r.arrivals} arrivals in window`))
        .catch((e) => console.log('weekly digest failed:', e && (e.stack || e.message)))
        .finally(opsFlusher(env))
    );
    // Native devices: weekly summary PUSH for the free tier (no email exists
    // in the device model — this replaced the digest email entirely there).
    ctx.waitUntil(
      sendWeeklyDevicePushes(env)
        .then((r) => console.log(`weekly device push: ${r.devices} devices, ${r.sends} sends, ${r.arrivals} arrivals in window`))
        .catch((e) => console.log('weekly device push failed:', e && (e.stack || e.message)))
        .finally(opsFlusher(env))
    );
  },

  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const cors = corsHeaders(env, req.headers.get('origin'));
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    let resp;
    try {
      resp = await route(req, env, url, ctx);
    } catch (e) {
      console.log('unhandled error:', e && (e.stack || e.message || e));
      resp = err(500, 'internal', 'Internal error.');
    }
    // Send counters buffered by this request's own sends (magic link, test
    // pushes, admin dispatch runs): ONE D1 batch, only if anything is
    // pending; never throws. waitUntil dispatch chains flush themselves.
    await flushOps(env);
    // All handlers build their own Response objects, so headers are mutable.
    for (const [k, v] of Object.entries(cors)) resp.headers.set(k, v);
    return resp;
  },
};

async function route(req, env, url, ctx) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method;
  const ip = clientIp(req);

  // Blanket per-IP limit on everything public; admin/upload paths have their
  // own secrets and the scan workflow bursts ~300 PUTs per run.
  const isAdminPath = path.startsWith('/v1/admin/') || path === '/v1/iap/revenuecat'
    || path === '/v1/stripe/webhook'; // signature-verified; Stripe retries in bursts
  if (!isAdminPath && !rateLimit('ip:' + ip, 300, 60_000)) {
    return err(429, 'rate_limited', 'Slow down.');
  }

  if (method === 'GET' && path === '/v1/app-version') return handleAppVersion(req, env);

  if (method === 'GET' && path === '/v1/health') {
    let watchdog = null;
    try { watchdog = env.ENTITLEMENTS ? JSON.parse(await env.ENTITLEMENTS.get('ops:scan-watchdog') || 'null') : null; } catch { watchdog = null; }
    return json({ ok: true, service: 'yardscout-api', at: new Date().toISOString(),
      scanWatchdog: { tokenConfigured: !!env.SCAN_DISPATCH_TOKEN, last: watchdog } });
  }

  /* ----- auth ----- */
  if (method === 'POST' && path === '/v1/auth/request-link') {
    if (!rateLimit('link2:ip:' + ip, 20, 60_000)) return err(429, 'rate_limited', 'Slow down.');
    return handleRequestLink(req, env);
  }
  if (method === 'GET' && path === '/v1/auth/callback') return handleCallback(req, env);
  if (method === 'GET' && path === '/v1/me') return handleMe(req, env);
  if (method === 'POST' && path === '/v1/auth/logout') return handleLogout(req, env);

  /* ----- inventory (tier-aware: anonymous OK, session upgrades the variant) ----- */
  if (method === 'GET' && path.startsWith('/v1/')) {
    const user = ['/v1/yards', '/v1/inventory', '/v1/vehicles'].some(
      (p) => path === p || path.startsWith(p + '/')
    ) ? await getSessionUser(req, env) : null;

    if (path === '/v1/yards') return handleYards(req, env);
    if (path === '/v1/inventory') return handleInventoryPlan(req, env, user);
    if (path === '/v1/inventory/partsets') return handlePartSets(req, env, user);
    let m = path.match(/^\/v1\/inventory\/shard\/([^/]+)$/);
    if (m) return handleYardShard(req, env, user, decodeURIComponent(m[1]));
    m = path.match(/^\/v1\/vehicles\/([^/]+)$/);
    if (m) return handleVehicleDetail(req, env, user, decodeURIComponent(m[1]));
  }

  /* ----- waitlist (public join, tight rate limit) ----- */
  if (method === 'POST' && path === '/v1/waitlist') {
    if (!rateLimit('wl:ip:' + ip, 10, 3600_000)) return err(429, 'rate_limited', 'Slow down.');
    return handleWaitlistJoin(req, env);
  }

  /* ----- attribution counters (public, coarse; see attribution.js) ----- */
  if (method === 'POST' && path === '/v1/events') {
    if (!rateLimit('ev:ip:' + ip, 60, 60_000)) return err(429, 'rate_limited', 'Slow down.');
    return handleEvent(req, env);
  }
  if (method === 'POST' && path === '/v1/admin/ent/grant') return handleCompGrant(req, env);
  if (method === 'GET' && path === '/v1/admin/attribution') {
    const bad = await requireAdmin(req, env); if (bad) return bad;
    return handleAttribution(req, env);
  }
  if (method === 'GET' && path === '/v1/admin/scorecard') {
    const bad = await requireAdmin(req, env); if (bad) return bad;
    return handleScorecard(req, env);
  }

  /* ----- coverage requests (public, Parts tab "ask us to add it") ----- */
  if (method === 'POST' && path === '/v1/coverage/request') {
    if (!rateLimit('cov:ip:' + ip, 10, 3600_000)) return err(429, 'rate_limited', 'Slow down.');
    return handleCoverageRequest(req, env);
  }

  /* ----- free Monday email for web visitors (recap_signup.js) ----- */
  if (path === '/v1/recap/signup' && method === 'POST') return handleRecapSignup(req, env, ip);
  if (path === '/v1/recap/add' && method === 'POST') return handleRecapAdd(req, env, ip);
  if (path === '/v1/recap/confirm' && method === 'GET') return handleRecapConfirmPage(req, env, url);
  if (path === '/v1/recap/confirm' && method === 'POST') return handleRecapConfirm(req, env);
  if (path === '/v1/recap/unsubscribe' && (method === 'GET' || method === 'POST')) {
    return handleRecapUnsubscribe(req, env, url);
  }

  /* ----- free emailed alert for web visitors (free_email_alert.js) ----- */
  if (path === '/v1/free-alert/signup' && method === 'POST') return handleFreeAlertSignup(req, env, ip);
  if (path === '/v1/free-alert/confirm' && method === 'GET') return handleFreeAlertConfirmPage(req, env, url);
  if (path === '/v1/free-alert/confirm' && method === 'POST') return handleFreeAlertConfirm(req, env);
  if (path === '/v1/free-alert/code' && method === 'POST') return handleFreeAlertCode(req, env, ip);
  if (path === '/v1/free-alert/status' && method === 'POST') return handleFreeAlertStatus(req, env);
  if (path === '/v1/free-alert/off' && method === 'POST') return handleFreeAlertOff(req, env);
  if (path === '/v1/free-alert/unsubscribe' && (method === 'GET' || method === 'POST')) {
    return handleFreeAlertUnsubscribe(req, env, url);
  }

  /* ----- alerts: watches + web push (session-scoped) ----- */
  if (path === '/v1/watches' && method === 'GET') return handleWatchesList(req, env);
  if (path === '/v1/watches' && method === 'POST') return handleWatchCreate(req, env);
  let wm = path.match(/^\/v1\/watches\/([0-9a-f-]{36})$/);
  if (wm && method === 'DELETE') return handleWatchDelete(req, env, wm[1]);
  /* ----- native devices (anonymous, APNs) ----- */
  if (path === '/v1/device/register' && method === 'POST') {
    if (!rateLimit('dev:ip:' + ip, 30, 60_000)) return err(429, 'rate_limited', 'Slow down.');
    return handleDeviceRegister(req, env);
  }
  if (path === '/v1/device/test' && method === 'POST') {
    if (!rateLimit('devtest:ip:' + ip, 5, 3600_000)) return err(429, 'rate_limited', 'Slow down.');
    return handleDeviceTest(req, env);
  }

  /* ----- email alerts for web Pro members (entitlement-token gated) ----- */
  if (path === '/v1/email-alerts/sync' && method === 'POST') {
    if (!rateLimit('eas:ip:' + ip, 30, 60_000)) return err(429, 'rate_limited', 'Slow down.');
    return handleEmailAlertsSync(req, env);
  }
  if (path === '/v1/email-alerts/status' && method === 'GET') {
    return handleEmailAlertsStatus(req, env, url);
  }
  // Signed one-click unsubscribe: GET renders a confirmation page (link in the
  // email body), POST is the RFC 8058 List-Unsubscribe-Post hook.
  if (path === '/v1/email-alerts/unsubscribe' && (method === 'GET' || method === 'POST')) {
    return handleEmailAlertsUnsubscribe(req, env, url);
  }

  if (path === '/v1/push/vapid' && method === 'GET') return handleVapidKey(env);
  if (path === '/v1/push/subscribe' && method === 'POST') return handlePushSubscribe(req, env);
  if (path === '/v1/push/unsubscribe' && method === 'POST') return handlePushUnsubscribe(req, env);
  if (path === '/v1/push/test' && method === 'POST') return handlePushTest(req, env);

  /* ----- billing (Stripe) ----- */
  if (method === 'POST' && path === '/v1/billing/checkout') return handleCheckout(req, env);
  if (method === 'POST' && path === '/v1/billing/portal') return handlePortal(req, env);
  if (method === 'POST' && path === '/v1/stripe/webhook') return handleStripeWebhook(req, env);

  /* ----- ingestion (x-upload-token) ----- */
  if (path.startsWith('/v1/admin/inventory/')) {
    const denied = await requireUpload(req, env);
    if (denied) return denied;
    if (method === 'GET' && path === '/v1/admin/inventory/manifest') return handleManifest(req, env);
    const m = path.match(/^\/v1\/admin\/inventory\/shard\/([^/]+)\/([^/]+)\/([^/]+)$/);
    if (method === 'PUT' && m) {
      return handlePutShard(req, env, decodeURIComponent(m[1]), decodeURIComponent(m[2]), decodeURIComponent(m[3]));
    }
    if (method === 'POST' && path === '/v1/admin/inventory/commit') return handleCommit(req, env, ctx);
  }

  /* ----- admin (x-admin-secret) ----- */
  if (path === '/v1/admin/grant' || path === '/v1/admin/users' || path === '/v1/admin/waitlist'
      || path === '/v1/admin/digest/run' || path === '/v1/admin/email-alerts/dispatch'
      || path === '/v1/admin/device-alerts/dispatch' || path === '/v1/admin/device-digest/run'
      || path === '/v1/admin/checkins/run'
      || path === '/v1/admin/coverage' || path === '/v1/admin/coverage/digest/run'
      || path === '/v1/admin/saved-alerts/dispatch' || path === '/v1/admin/free-alerts/dispatch'
      || path === '/v1/admin/ops/check/run' || path === '/v1/admin/ops/daily/run' || path === '/v1/admin/ops/canary'
      || path === '/v1/admin/test/ent') {
    const denied = await requireAdmin(req, env);
    if (denied) return denied;
    if (method === 'POST' && path === '/v1/admin/grant') return handleGrant(req, env);
    if (method === 'GET' && path === '/v1/admin/users') return handleListUsers(req, env);
    if (method === 'GET' && path === '/v1/admin/waitlist') return handleWaitlistList(req, env);
    // Manual digest trigger — same code path as the Monday cron. Handy for
    // ops ("did anyone match this week?") and exercised by the e2e test.
    if (method === 'POST' && path === '/v1/admin/digest/run') {
      // DEV_MODE only: {now} runs the recap as of another instant and
      // {preview:true} returns the built emails, so e2e can assert copy.
      // Production ignores the body entirely.
      if (env.DEV_MODE === '1') {
        let body = {};
        try { body = await req.json(); } catch { body = {}; }
        const now = Number.isFinite(Date.parse(body.now || '')) ? Date.parse(body.now) : Date.now();
        const previews = body.preview ? [] : null;
        const r = await sendWeeklyDigests(env, { now, previews });
        return json(previews ? { ...r, previews } : r);
      }
      return json(await sendWeeklyDigests(env));
    }
    // Manual email-alert dispatch (exact production path, caller-supplied
    // arrivals) — used by e2e and for ops smoke tests.
    if (method === 'POST' && path === '/v1/admin/email-alerts/dispatch') {
      return handleEmailAlertsDispatchRun(req, env);
    }
    // Manual free emailed alert dispatch (exact production path) — same contract.
    if (method === 'POST' && path === '/v1/admin/free-alerts/dispatch') {
      return handleFreeAlertDispatchRun(req, env);
    }
    // Manual native-device dispatch + weekly push (APNs/FCM) — same contract.
    if (method === 'POST' && path === '/v1/admin/device-alerts/dispatch') {
      return handleDeviceAlertsDispatchRun(req, env);
    }
    if (method === 'POST' && path === '/v1/admin/checkins/run') {
      return handleCheckinsRun(req, env);
    }
    if (method === 'POST' && path === '/v1/admin/device-digest/run') {
      return handleDeviceDigestRun(req, env);
    }
    // Manual saved-car alert dispatch ("gone" / "leaving soon") — same code
    // path as the commit hook, against the live shards.
    if (method === 'POST' && path === '/v1/admin/saved-alerts/dispatch') {
      return handleSavedAlertsDispatchRun(req, env);
    }
    // Coverage-request demand: counts by normalized key (what the coverage
    // workers mine) + a manual trigger for the owner digest email (same
    // throttle as the commit-hook path — max one per day).
    if (method === 'GET' && path === '/v1/admin/coverage') return handleCoverageList(req, env);
    if (method === 'POST' && path === '/v1/admin/coverage/digest/run') {
      return json(await maybeSendCoverageDigest(env));
    }
    // Ops monitoring: run the hourly alert check / daily health email now.
    // Both return the computed report; {dryRun:true} computes without sending.
    if (method === 'POST' && path === '/v1/admin/ops/check/run') return handleOpsCheckRun(req, env);
    if (method === 'POST' && path === '/v1/admin/ops/daily/run') return handleOpsDailyRun(req, env);
    if (method === 'POST' && path === '/v1/admin/ops/canary') return handleOpsCanarySet(req, env);
    // DEV ONLY (404s in prod): seed a test entitlement into local KV.
    if (method === 'POST' && path === '/v1/admin/test/ent') {
      return handleTestEntitlement(req, env);
    }
  }

  /* ----- IAP webhook (own auth) ----- */
  if (method === 'POST' && path === '/v1/iap/revenuecat') return handleRevenueCatWebhook(req, env);

  return err(404, 'not_found', 'No such endpoint.');
}
