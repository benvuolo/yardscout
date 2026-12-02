/* Scan watchdog (hourly Cloudflare cron). GitHub's own schedule drops runs
 * under load — on 2026-10-28 it skipped the 20:00 scan AND every hourly run
 * of the GitHub-side watchdog — so the backup lives here, on Cloudflare's
 * cron, which has been reliable for the Monday digest.
 *
 * If no scan is queued/running and the last SUCCESSFUL scan started >= 3 h
 * 45 min ago, dispatch scan.yml. Was 5 h until 2026-12-02 (owner: "do what
 * you think"): GitHub's 4-hour cron had started 2 of 12 slots since 12-01,
 * so this trigger set the pace and lists refreshed every ~6 h. 3 h 45, not
 * 4 h: this runs at :23 and a scan it started begins at about :23:47, so at
 * the next check 4 h later that scan is 3 h 59 old; a 4 h limit would wait
 * a fifth hour. Now scans start every 4 h, the designed rate. Needs SCAN_DISPATCH_TOKEN: a fine-grained GitHub
 * token for benvuolo/yardscout with "Actions: Read and write". Without it
 * this is a silent no-op. */
const REPO = 'benvuolo/yardscout';
const MAX_AGE_MS = 3.75 * 3600_000;

export async function runScanWatchdog(env, { now = Date.now() } = {}) {
  const token = env.SCAN_DISPATCH_TOKEN;
  if (!token) return { action: 'skipped', reason: 'no token' };
  const gh = (path, init = {}) => fetch(`https://api.github.com/repos/${REPO}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'yardscout-scan-watchdog',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
  });
  const runs = await gh('/actions/workflows/scan.yml/runs?per_page=20');
  if (!runs.ok) return { action: 'error', status: runs.status };
  const recent = (await runs.json()).workflow_runs || [];
  const active = recent.filter((r) => ['queued', 'in_progress', 'waiting', 'pending', 'requested'].includes(r.status));
  if (active.length) return { action: 'none', reason: 'scan active' };
  const ok = await gh('/actions/workflows/scan.yml/runs?status=success&per_page=1');
  if (!ok.ok) return { action: 'error', status: ok.status };
  const last = ((await ok.json()).workflow_runs || [])[0];
  // The newest successful start in EITHER answer counts. 2026-11-24: a scan
  // was dispatched at 18:23 UTC, two hours after one that had started 16:23
  // and succeeded 17:44. The filtered list above is the likely cause (it can
  // lag behind the plain one); an extra scan is extra load on every yard.
  const started = (r) => (r ? Date.parse(r.run_started_at || r.created_at) || 0 : 0);
  const startedAt = Math.max(started(last), ...recent.filter((r) => r.conclusion === 'success').map(started));
  const ageMs = now - startedAt;
  if (ageMs < MAX_AGE_MS) return { action: 'none', reason: 'fresh', ageHours: +(ageMs / 3600_000).toFixed(1) };
  const d = await gh('/actions/workflows/scan.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main' }) });
  return { action: d.status === 204 ? 'dispatched' : 'error', status: d.status, ageHours: +(ageMs / 3600_000).toFixed(1) };
}
