/* Per-account alerts: server-side watches + dispatch on inventory commit.
 *
 * Flow: the scan's push_inventory.py includes recent arrivals in the commit
 * body → dispatchAlerts() matches them against every Pro user's watches →
 * one digest Web Push per device (and an email fallback for users with no
 * push subscription). alerts_sent dedupes so overlapping scans never
 * re-alert the same (user, vehicle) pair.
 *
 * Sends run in ctx.waitUntil after the commit response, one dispatcher after
 * another, against the ONE call budget every dispatcher of a commit shares
 * (commit_budget.js; Workers Free allows 50 outside calls an invocation and
 * the budget stops at 45). What does not fit is carried to the next scan and
 * counted. The paid plan ($5/mo) lifts the limit.
 */

import { json, err, isoNow, haversineMiles, unseenItems, unseenCost, runBatched } from './util.js';
import { hasRoom, ownCap } from './commit_budget.js';
import { getSessionUser, resolveTier } from './auth.js';
import { sendWebPush, pushConfigured } from './push.js';
import { resendFetch, countHeld, optionalEmailAllowed } from './ops.js';
import {
  recapUnsubUrl, postalLine, maskEmail, loadRecapAudience, loadRecapOptouts, noteRecapHeld,
} from './recap_signup.js';
import { makeResolver } from './inv_resolve.js';
import { getDirectory } from './inventory.js';

const MAX_WATCHES_PER_USER = 20;
const MAX_WATCHES_FREE = 5;
const MAX_VEHICLES_PER_DIGEST = 6;   // keep the notification readable
const MAX_SENDS_PER_COMMIT = 35;     // outside a scan commit only (admin test route); a commit uses commit_budget.js
const MAX_WEEKLY_EMAILS = 40;        // cron invocations get their own budget
export const ARRIVALS_RETENTION_DAYS = 10;

/* ===== watches CRUD (session + Pro) ===== */

export async function handleWatchesList(req, env) {
  const user = await getSessionUser(req, env);
  if (!user) return err(401, 'auth_required', 'Sign in first.');
  const rows = (await env.DB.prepare(
    'SELECT id, make, model, year_min, year_max, lat, lng, radius_mi, drive_filter, trim_filter, engine_filter, created_at FROM watches WHERE user_id = ?1 ORDER BY created_at DESC'
  ).bind(user.id).all()).results || [];
  return json({ watches: rows, tier: resolveTier(user) });
}

export async function handleWatchCreate(req, env) {
  const user = await getSessionUser(req, env);
  if (!user) return err(401, 'auth_required', 'Sign in first.');
  const tier = resolveTier(user);
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }

  const make = String(body.make || '').trim().slice(0, 40) || null;
  const model = String(body.model || '').trim().slice(0, 60) || null;
  if (!make && !model) return err(400, 'bad_watch', 'A watch needs at least a make or a model.');
  const yearMin = Number.isFinite(+body.yearMin) && +body.yearMin > 1900 ? Math.floor(+body.yearMin) : null;
  const yearMax = Number.isFinite(+body.yearMax) && +body.yearMax > 1900 ? Math.floor(+body.yearMax) : null;
  const lat = Number.isFinite(+body.lat) ? +body.lat : null;
  const lng = Number.isFinite(+body.lng) ? +body.lng : null;
  let radiusMi = Number.isFinite(+body.radiusMi) && +body.radiusMi > 0
    ? Math.min(Math.floor(+body.radiusMi), 3000) : null;

  // Free watches feed the weekly digest email; instant push stays Pro (the
  // subscribe + dispatch paths check tier). Free watches must be
  // radius-scoped — "anywhere" is the Pro tier of alerts — and free radius
  // caps at 250 mi, mirroring the app's search radius.
  if (tier !== 'pro') {
    if (!radiusMi || lat == null || lng == null) {
      return err(403, 'pro_required', 'Nationwide watches are a Pro feature — free watches need a home ZIP and radius.');
    }
    radiusMi = Math.min(radiusMi, 250);
  }

  // Trim / drivetrain / engine filters are Pro (free watches stay
  // make/model/years). Old clients never send them; an empty string means "any".
  const { driveFilter, trimFilter, engineFilter } = sanitizeVpicFilters(body);
  if (tier !== 'pro' && (driveFilter || trimFilter || engineFilter)) {
    return err(403, 'pro_required', 'Engine, trim and drivetrain filters are a Pro feature.');
  }

  const maxWatches = tier === 'pro' ? MAX_WATCHES_PER_USER : MAX_WATCHES_FREE;
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM watches WHERE user_id = ?1')
    .bind(user.id).first();
  if ((n?.n || 0) >= maxWatches) {
    return err(400, 'too_many', tier === 'pro'
      ? `Max ${MAX_WATCHES_PER_USER} watches — remove one first.`
      : `Free accounts get ${MAX_WATCHES_FREE} watches — remove one first, or Pro raises the cap to ${MAX_WATCHES_PER_USER}.`);
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO watches (id, user_id, make, model, year_min, year_max, lat, lng, radius_mi, drive_filter, trim_filter, engine_filter, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)`
  ).bind(id, user.id, make, model, yearMin, yearMax,
         (lat != null && lng != null) ? lat : null,
         (lat != null && lng != null) ? lng : null,
         radiusMi, driveFilter || null, trimFilter || null, engineFilter || null, isoNow()).run();

  // Watches alert on FUTURE arrivals only: seed the sent-log with every
  // current match in the arrivals window (a 10-day superset of the 3-day
  // dispatch window) so the next commit/digest doesn't "alert" the user
  // about cars that were already on the lot when they created the watch.
  const w = {
    make, model, year_min: yearMin, year_max: yearMax,
    lat: (lat != null && lng != null) ? lat : null,
    lng: (lat != null && lng != null) ? lng : null,
    radius_mi: radiusMi,
    drive_filter: driveFilter || null, trim_filter: trimFilter || null,
    engine_filter: engineFilter || null,
  };
  const existing = await loadArrivals(env);
  const seedStmt = env.DB.prepare(
    'INSERT OR IGNORE INTO alerts_sent (user_id, vehicle_id, sent_at) VALUES (?1, ?2, ?3)'
  );
  const now = isoNow();
  const seeds = existing.filter((v) => watchMatches(w, v))
    .map((v) => seedStmt.bind(user.id, String(v.id), now));
  for (let i = 0; i < seeds.length; i += 80) {
    await env.DB.batch(seeds.slice(i, i + 80));
  }

  return json({ ok: true, id, seeded: seeds.length });
}

export async function handleWatchDelete(req, env, watchId) {
  const user = await getSessionUser(req, env);
  if (!user) return err(401, 'auth_required', 'Sign in first.');
  await env.DB.prepare('DELETE FROM watches WHERE id = ?1 AND user_id = ?2')
    .bind(watchId, user.id).run();
  return json({ ok: true });
}

/* ===== push subscriptions ===== */

export function handleVapidKey(env) {
  if (!pushConfigured(env)) return err(503, 'push_off', 'Push is not configured yet.');
  return json({ publicKey: env.VAPID_PUBLIC_KEY });
}

export async function handlePushSubscribe(req, env) {
  const user = await getSessionUser(req, env);
  if (!user) return err(401, 'auth_required', 'Sign in first.');
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  const sub = body.subscription || body;
  const endpoint = String(sub.endpoint || '');
  const p256dh = sub.keys && String(sub.keys.p256dh || '');
  const auth = sub.keys && String(sub.keys.auth || '');
  // Real push services are always https; localhost is allowed only in dev so
  // the e2e test can stand in as the push service.
  const okEndpoint = endpoint.startsWith('https://')
    || (env.DEV_MODE === '1' && /^http:\/\/(127\.0\.0\.1|localhost):/.test(endpoint));
  if (!okEndpoint || !p256dh || !auth) {
    return err(400, 'bad_subscription', 'Missing endpoint or keys.');
  }
  await env.DB.prepare(
    `INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT (endpoint) DO UPDATE SET user_id = ?2, p256dh = ?3, auth = ?4`
  ).bind(endpoint, user.id, p256dh, auth, isoNow()).run();
  return json({ ok: true });
}

export async function handlePushUnsubscribe(req, env) {
  const user = await getSessionUser(req, env);
  if (!user) return err(401, 'auth_required', 'Sign in first.');
  let body;
  try { body = await req.json(); } catch { return err(400, 'bad_json', 'Body must be JSON.'); }
  await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?1 AND user_id = ?2')
    .bind(String(body.endpoint || ''), user.id).run();
  return json({ ok: true });
}

/** Self-test: sends a push to every device the signed-in user registered. */
export async function handlePushTest(req, env) {
  const user = await getSessionUser(req, env);
  if (!user) return err(401, 'auth_required', 'Sign in first.');
  if (!pushConfigured(env)) return err(503, 'push_off', 'Push is not configured yet.');
  const subs = (await env.DB.prepare(
    'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?1 LIMIT 5'
  ).bind(user.id).all()).results || [];
  if (!subs.length) return err(404, 'no_subscriptions', 'No devices registered for push on this account.');
  let sent = 0;
  for (const sub of subs) {
    const res = await sendWebPush(env, sub, {
      title: 'YardScout test',
      body: 'Push alerts are working on this device.',
      url: '/',
    });
    if (res.gone) {
      await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?1').bind(sub.endpoint).run();
    } else if (res.ok) sent++;
  }
  return json({ ok: true, sent, devices: subs.length });
}

/* ===== dispatch on inventory commit ===== */

/* Make aliases — mirror of the scraper's _MAKE_ALIASES (2026-10 make-name
 * merge: MINI Cooper->MINI, Vw->Volkswagen, ...). Arrivals now carry
 * canonical makes, but watches saved BEFORE the merge still hold the old
 * spellings in D1 — canonicalize both sides at comparison time instead of
 * migrating stored rows. Keys are squashed lowercase alphanumerics. */
const MAKE_ALIASES = {
  minicooper: 'mini',
  alfaromeo: 'alfa romeo',
  fiatlancia: 'fiat',
  mercedes: 'mercedes-benz',
  mercedesbenz: 'mercedes-benz',
  vw: 'volkswagen',
  volkswagon: 'volkswagen',
  chevy: 'chevrolet',
  chev: 'chevrolet',
  rover: 'land rover',
  landrover: 'land rover',
  rangerover: 'land rover',
  infinity: 'infiniti',
};

function canonMakeLow(s) {
  const low = String(s || '').toLowerCase();
  return MAKE_ALIASES[low.replace(/[^a-z0-9]/g, '')] || low;
}

/* 2026-10 model merge — lowercase mirror of the scraper's normalize_model
 * output for every pre-merge spelling whose canonical form differs beyond
 * case. Watches saved before the merge (D1 rows are untouched by design)
 * canonicalize at comparison time, like MAKE_ALIASES above. Keep in sync
 * with scraper/test_model_normalization.py. */
const MODEL_RENAMES = {
  "acura": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "32tl": "tl", "25tl": "tl", "35rl": "rl", "32cl": "cl", "30cl": "cl", "22cl": "cl",
    "23cl": "cl", "17el": "el", "16el": "el",
  },
  "alfaromeo": {
    "alfaromeogtv6": "gtv-6",
  },
  "audi": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "news4": "s4",
    "audi4000": "4000", "audia3": "a3", "audia4": "a4", "audia5": "a5", "audia6": "a6",
    "audia8": "a8", "audiallroad": "allroad", "audicabriolet": "cabriolet", "audiq3": "q3",
    "audiq5": "q5", "audiq7": "q7", "audis3": "s3", "audis5": "s5", "auditt": "tt",
  },
  "bmw": {
    // 2026-11-04 collision audit (data-quality workstream)
    "325i": "325i",
    "525ia": "525i", "530ia": "530i", "bmw128i": "128i", "bmw318i": "318i", "bmw320i": "320i",
    "bmw323i": "323i", "bmw325i": "325i", "bmw328i": "328i", "bmw330i": "330i",
    "bmw335i": "335i", "bmw430i": "430i", "bmw525i": "525i", "bmw528e": "528e",
    "bmw528i": "528i", "bmw530i": "530i", "bmw535i": "535i", "bmw540i": "540i",
    "bmw550i": "550i", "bmw550igt": "550i gt", "bmw645i": "645i", "bmw650i": "650i",
    "bmw735i": "735i", "bmw740i": "740i", "bmw745i": "745i", "bmw750i": "750i",
    "bmwalpinab7": "alpina b7", "bmwi3": "i3", "bmwx1": "x1", "bmwx3": "x3", "bmwx5": "x5",
    "bmwz3": "z3", "bmwz4": "z4",
  },
  "buick": {
    "rendezvoussrv": "rendezvous",
  },
  "cadillac": {
    // 2026-11-04 collision audit (data-quality workstream)
    "allante": "allante",
    "eldorado": "eldorado",
  },
  "chevrolet": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "struck": "s-10", "expressg1500": "express 1500", "expressg2500": "express 2500",
    "expressg3500": "express 3500", "captiva": "captiva sport", "geosprint": "sprint",
    "geospectrum": "spectrum",
    // 2026-11-04 collision audit (data-quality workstream)
    "trailblazer": "trailblazer", "blazers10": "blazer s10", "ck10": "c/k 10",
    "astrovan": "astro", "belair": "bel air", "blazers10jimmys15": "blazer s10/jimmy s15",
    "c10": "c10", "c10pickup": "c10", "c20truck": "c20", "c30pickup": "c30",
    "chevrolet10pickup": "10 pickup", "chevrolet10van": "10 van",
    "chevrolet1500pickup": "1500 pickup", "chevrolet20pickup": "20 pickup",
    "chevrolet20van": "20 van", "chevrolet2500pickup": "2500 pickup", "chevrolet30van": "30 van",
    "chevrolet3500pickup": "3500 pickup", "chevyvanclassic": "chevy van",
    "cityexpressls": "city express", "ck10series": "c/k 10", "ck1500series": "c/k 1500",
    "ck20series": "c/k 20", "ck2500series": "c/k 2500", "ck30series": "c/k 30",
    "ck3500series": "c/k 3500", "express1500van": "express 1500",
    "express2500van": "express 2500", "express3500van": "express 3500", "geoprizm": "prizm",
    "gseriesvan": "g-series", "luminacar": "lumina", "luminaminivan": "lumina apv",
    "luminavan": "lumina apv", "pu": "p.u", "rv20series": "r/v 20", "s10pickup": "s-10",
    "s10pu": "s-10", "s10s15sonoma": "s10/s15/sonoma", "silverado1500hd": "silverado 1500hd",
    "silverado1500pickup": "silverado 1500", "silverado2500pickup": "silverado 2500",
    "silverado3500pickup": "silverado 3500", "silveradoclassic1500": "silverado 1500 classic",
    "silveradohd2500": "silverado 2500hd", "ventureapv": "venture",
  },
  "chrysler": {
    "200js": "200", "200lx": "200", "200uf": "200", "300clx": "300c", "300lx": "300",
    "300m": "300m", "aspenhg": "aspen", "concordelh": "concorde", "crossfirezh": "crossfire",
    "lhslh": "lhs", "pacificacs": "pacifica", "ptcruiserpt": "pt cruiser",
    "sebringjr": "sebring", "sebringjs": "sebring", "tcmaserati": "tc by maserati",
    "townampcountry": "town & country", "townandcountry": "town & country",
    "townandcountryrs": "town & country", "townandcountryrt": "town & country",
    "voyagerrs": "voyager",
  },
  "dodge": {
    // 2026-11-04 collision audit (data-quality workstream)
    "ram1500": "ram 1500", "ram2500": "ram 2500", "ram3500": "ram 3500", "d50": "d50", "d150": "d150", "d250": "d250", "d350": "d350", "caravangrandcaravan": "caravan/grand caravan",
    "200pu": "200 p.u", "avengerjs": "avenger", "caliberpm": "caliber",
    "caravangrandcaravanrs": "caravan/grand caravan", "caravanrs": "caravan",
    "challengerla": "challenger", "challengerlc": "challenger", "chargerlc": "charger",
    "chargerlx": "charger", "d100pickup": "d100", "d10pu": "d-10 p.u", "d150pickup": "d150",
    "dakotaan": "dakota", "dakotand": "dakota", "dartpf": "dart",
    "dodge1500pickup": "1500 pickup", "dodge1500van": "1500 van", "dodge150pickup": "150 pickup",
    "dodge2500pickup": "2500 pickup", "dodge2500van": "2500 van",
    "dodge3500pickup": "3500 pickup", "dodge3500van": "3500 van", "dodge600": "600",
    "durangodn": "durango", "durangohb": "durango", "grandcaravan": "grand caravan",
    "grandcaravanrs": "grand caravan", "grandcaravanrt": "grand caravan",
    "intrepidlh": "intrepid", "journeyjc": "journey", "magnumlx": "magnum", "neonpl": "neon",
    "nitroka": "nitro", "pud250": "d250", "ram1500van": "ram van 1500",
    "ram2500van": "ram van 2500", "ram3500van": "ram van 3500", "stratusja": "stratus",
    "stratusjr": "stratus", "w100pickup": "w100", "w150pickup": "w150", "w200pickup": "w200",
    "w250pickup": "w250", "w350pickup": "w350",
  },
  "fiat": {
    "fiat500": "500", "fiatfiat500": "500",
  },
  "ford": {
    "e100econoline": "e-100", "e150clubwagon": "e-150", "e150econoline": "e-150",
    "e150econolineclubwagon": "e-150", "e150van": "e-150", "e250econoline": "e-250",
    "e250van": "e-250", "e300econoline": "e-300", "e350clubwagon": "e-350",
    "e350econoline": "e-350", "e350econolineclubwagon": "e-350", "e350van": "e-350",
    "e350wagon": "e-350", "e450sdvan": "e-450 super duty", "ecosportse": "ecosport",
    "ecosportses": "ecosport", "escapelimited": "escape", "escapexls": "escape",
    "escapexlt": "escape", "f100pickup": "f-100", "f100truck": "f-100", "f150pickup": "f-150",
    "f250pickup": "f-250", "f250sd": "f-250 super duty", "f250sdpickup": "f-250 super duty",
    "f350pickup": "f-350", "f350sd": "f-350 super duty", "f350sdpickup": "f-350 super duty",
    "f450sd": "f-450 super duty", "f450sdpickup": "f-450 super duty", "forde150van": "e-150",
    "forde250van": "e-250", "forde350van": "e-350", "forde450sdvan": "e-450 super duty",
    "fordf150pickup": "f-150", "fordf250pickup": "f-250", "fordf250sdpickup": "f-250 super duty",
    "fordf350pickup": "f-350", "fordf350sdpickup": "f-350 super duty",
    "fordf450sdpickup": "f-450 super duty", "fordf550sdpickup": "f-550 super duty",
    "fordpass": "pass", "transit150": "transit-150", "transit250": "transit-250",
    "transit350": "transit-350",
  },
  "gmc": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "struck": "sonoma", "rallywagon": "rally",
    // PnP's merged NEW SIERRA, named from the VIN since (scraper resolve_pnp_merge); 111 of 124 were 1500s
    "newsierra": "sierra 1500",
    "c15c1500pickup": "c1500", "ck1500series": "c/k 1500", "ck2500series": "c/k 2500",
    "gmc1500pickup": "1500 pickup", "gmc1500van": "1500 van", "gmc2500pickup": "2500 pickup",
    "gmc2500van": "2500 van", "gmc3500pickup": "3500 pickup", "gmcenvoy": "envoy",
    "gmcenvoyxl": "envoy xl", "gmcs10s15sonoma": "s10/s15/sonoma", "gmcsafarigmc": "safari",
    "gmcsierra1500pickup": "sierra 1500", "gmcsierradenaliev": "sierra denali ev",
    "gmcterrain": "terrain", "gmcyukon": "yukon", "gmcyukonxl1500": "yukon xl 1500",
    "jimmys15": "s-15 jimmy", "jimmyutility": "jimmy", "s15pickup": "s-15",
    "s15utility": "s-15 jimmy", "safarigmc": "safari", "savana1500van": "savana 1500",
    "savana2500van": "savana 2500", "savana3500van": "savana 3500",
    "sierra1500pickup": "sierra 1500", "sierra2500pickup": "sierra 2500",
    "sierrack1500": "sierra 1500", "sierrack2500": "sierra 2500", "sierrack3500": "sierra 3500",
  },
  "honda": {
    "civiccrx": "crx",
  },
  "hummer": {
    "hummerh3": "h3",
  },
  "infiniti": {
    "infinitiex35": "ex35", "infinitiex37": "ex37", "infinitifxseries": "fx series",
    "infinitig20": "g20", "infinitig25": "g25", "infinitig35": "g35", "infinitig37": "g37",
    "infinitii30": "i30", "infinitii35": "i35", "infinitij30": "j30", "infinitijx35": "jx35",
    "infinitim35": "m35", "infinitim37": "m37", "infinitiq45": "q45", "infinitiq50": "q50",
    "infinitiq60": "q60", "infinitiq70": "q70", "infinitiqx30": "qx30", "infinitiqx4": "qx4",
    "infinitiqx50": "qx50", "infinitiqx56": "qx56", "infinitiqx60": "qx60",
    "infinitiqx80": "qx80", "qx41999": "qx4",
  },
  "isuzu": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "conventional": "pickup", "pup": "pickup",
    // 2026-11-04 collision audit (data-quality workstream)
    "i290": "i-290",
    "isuzuascender": "ascender", "isuzui280": "i-280", "isuzupuppickup": "pup (pickup)",
    "isuzurodeo": "rodeo", "isuzutrooper": "trooper",
  },
  "jaguar": {
    "xj6": "xj6", "xjsedan": "xj",
  },
  "jeep": {
    "cherokeekl": "cherokee", "cherokeexj": "cherokee", "cj7": "cj7", "commanderxh": "commander",
    "commanderxk": "commander", "compassmk": "compass", "grandcherokeewj": "grand cherokee",
    "grandcherokeewk": "grand cherokee", "j10pickup": "j10", "libertykj": "liberty",
    "libertykk": "liberty", "patriotmk": "patriot", "pucomanche": "comanche",
    "wranglerjk": "wrangler",
  },
  "kia": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "newspectra": "spectra", "newsportage": "sportage",
    // 2026-11-04 collision audit (data-quality workstream)
    "spectra5": "spectra5",
    "forte5door": "forte5", "rio5door": "rio5", "riocinco": "rio5",
  },
  "landrover": {
    "discoveryii": "discovery series ii", "evoque": "range rover evoque",
    "landroverdiscovery": "discovery", "landroverevoque": "range rover evoque",
    "landroverlr2": "lr2", "landroverrangerover": "range rover",
    "landroverrangesport": "range rover sport",
  },
  "lexus": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "gsgeneration2006": "gs", "ct": "ct 200h",
    // 2026-11-04 collision audit (data-quality workstream)
    "es250": "es 250", "es300": "es 300", "es330": "es 330", "es350": "es 350", "gs300": "gs 300", "gs350": "gs 350", "gs400": "gs 400", "gs430": "gs 430", "gs450h": "gs 450h", "is250": "is 250", "is300": "is 300", "is350": "is 350", "ls400": "ls 400", "ls430": "ls 430", "ls460": "ls 460", "rx300": "rx 300", "rx330": "rx 330", "rx350": "rx 350", "rx400h": "rx 400h", "rx450h": "rx 450h", "sc300": "sc 300", "sc400": "sc 400", "sc430": "sc 430", "gx460": "gx 460", "gx470": "gx 470", "lx450": "lx 450", "lx470": "lx 470", "lx570": "lx 570", "ct200h": "ct 200h", "hs250h": "hs 250h", "nx200t": "nx 200t", "nx300h": "nx 300h",
    "es300h": "es 300h", "is200t": "is 200t", "lexusct200h": "ct 200h", "lexuses300": "es 300",
    "lexuses330": "es 330", "lexuses350": "es 350", "lexusgs300": "gs 300",
    "lexusgs350": "gs 350", "lexusgs400": "gs 400", "lexusgs430": "gs 430",
    "lexusgs450h": "gs 450h", "lexusgs460": "gs 460", "lexusis250": "is 250",
    "lexusis300": "is 300", "lexusis350": "is 350", "lexusls400": "ls 400",
    "lexusls430": "ls 430", "lexusls460": "ls 460", "lexusls600hl": "ls 600h l",
    "lexusrx300": "rx 300", "lexusrx330": "rx 330", "lexusrx350": "rx 350",
    "lexusrx400h": "rx 400h", "lexusscseries": "sc series", "rx450h": "rx 450h",
    "ux250h": "ux 250h",
  },
  "lincoln": {
    "lincolnls": "ls",
  },
  "mazda": {
    "2": "mazda2", "3": "mazda3", "5": "mazda5", "6": "mazda6", "b2000": "b2000",
    "b2200": "b2200", "b2300": "b2300", "mazda2": "mazda2", "mazda3": "mazda3",
    "mazda5": "mazda5", "mazda6": "mazda6", "mazda626": "626", "mazdab2200": "b2200",
    "mazdab2300": "b2300", "mazdab2600": "b2600", "mazdab3000": "b3000", "mazdab4000": "b4000",
    "mazdacx30": "cx-30", "mazdacx5": "cx-5", "mazdacx7": "cx-7", "mazdacx9": "cx-9",
    "mazdamillenia": "millenia", "mazdampv": "mpv", "mazdamx5miata": "mx-5 miata",
    "mazdamx6": "mx-6", "mazdaprotege": "protege", "mazdarx8": "rx-8", "mazdatribute": "tribute",
    "miata": "mx-5 miata", "mx5": "mx-5 miata", "rx8": "rx-8", "tributedx": "tribute",
    "tributees": "tribute", "tributelx": "tribute",
  },
  "mercedesbenz": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "c": "c-class", "cgeneration2006": "c-class", "e": "e-class", "s": "s-class", "ml": "m-class",
    "gl": "gl-class", "r": "r-class", "cl": "cl-class", "sl": "sl-class",
    "mercedes190": "190", "mercedes2304": "230-4", "mercedes280": "280", "mercedes300d": "300d",
    "mercedes300e": "300e", "mercedes380": "380", "mercedes560": "560",
    "mercedescclass": "c-class", "mercedesclaclass": "cla-class", "mercedesclclass": "cl-class",
    "mercedesclk": "clk", "mercedesclsclass": "cls-class", "mercedeseclass": "e-class",
    "mercedesglaclass": "gla-class", "mercedesglclass": "gl-class",
    "mercedesglkclass": "glk-class", "mercedesmlclass": "m-class", "mercedesrclass": "r-class",
    "mercedessclass": "s-class", "mercedesslk": "slk", "mercedessprinter2500": "sprinter 2500",
    "mercedessprinter3500": "sprinter 3500", "mlclass": "m-class", "smartsmart": "smart",
  },
  "mini": {
    "cooperclubman": "clubman", "cooperconvertible": "convertible",
    "coopercountryman": "countryman", "cooperhardtop": "hardtop", "cooperpaceman": "paceman",
    "miniclubman": "clubman", "minicooper": "cooper", "minicountryman": "countryman",
    "miniminicooper": "cooper",
  },
  "mitsubishi": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "mightymaxs": "mighty max",
    "mitsubishipickup": "pickup", "mitsubishiraider": "raider", "raidernm": "raider",
  },
  "nissan": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "truck": "pickup", "720": "pickup",
    // 2026-11-04 collision audit (data-quality workstream)
    "xterra": "xterra",
    "nissanpickup": "pickup", "nv1500": "nv1500", "nv2500hd": "nv2500 hd", "nv3500": "nv3500",
    "pathfinder19995": "pathfinder", "pu": "p.u",
  },
  "oldsmobile": {
    "ciera": "cutlass ciera", "culassciera": "cutlass ciera",
    "deltaeightyeightroyale": "delta 88", "eightyeight88": "eighty-eight",
    "eightyeightroyale": "eighty-eight", "intriguegls": "intrigue", "intriguegx": "intrigue",
    "ninetyeight98": "ninety-eight", "oldsmobilebravada": "bravada",
    "silhouetteapv": "silhouette",
  },
  "pontiac": {
    // 2026-11-04 collision audit (data-quality workstream)
    "lemans": "lemans",
    "azteksrv": "aztek", "bonnevillegxp": "bonneville", "bonnevillese": "bonneville",
    "g3wave": "g3", "grandamgt": "grand am", "grandamgt1": "grand am", "grandamse": "grand am",
    "grandamse1": "grand am", "grandprixgt": "grand prix", "grandprixgt2": "grand prix",
    "grandprixgtp": "grand prix", "grandprixse": "grand prix", "grandprixse1": "grand prix",
    "pontiacfirebird": "firebird", "pontiacg6": "g6", "pontiacgrandam": "grand am",
    "pontiacgrandprix": "grand prix", "pontiacmontana": "montana", "pontiactorrent": "torrent",
    "sunfirese": "sunfire",
  },
  "porsche": {
    "porsche944": "944", "porscheboxster": "boxster", "porschecayenne": "cayenne",
  },
  "ram": {
    "dodge1500pickup": "1500", "dodge2500pickup": "2500", "promaster1500van": "promaster 1500",
    "promaster2500van": "promaster 2500", "promaster3500van": "promaster 3500",
  },
  "renault": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "lecar": "le car",
  },
  "saab": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "92": "9-2x",
    "saab93": "9-3", "saab95": "9-5", "saab97x": "9-7x",
  },
  "saturn": {
    "astraxe": "astra", "auragreenlinehybrid": "aura green line", "auraxe": "aura",
    "auraxr": "aura", "l300sedan": "l300", "saturnaura": "aura", "saturnion": "ion",
    "saturnlseries": "l-series", "saturnsseries": "s-series", "saturnvue": "vue", "sl1": "sl1",
    "vuegreenlinehybrid": "vue green line",
  },
  "scion": {
    // 2026-11-04 collision audit (data-quality workstream)
    "frs": "fr-s",
    "scionia": "ia", "sciontc": "tc", "scionxa": "xa", "scionxb": "xb", "scionxd": "xd",
    "toyotascionxa": "xa", "toyotatc": "tc", "toyotaxb": "xb", "toyotaxd": "xd",
  },
  "suzuki": {
    "grandvitaraxl7": "xl-7", "sx4sedan": "sx4 sport",
  },
  "toyota": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "camrynewgeneration": "camry",
    "corollamatrix": "matrix", "pickup": "pickup", "pickupdlx": "pickup", "pickupstd": "pickup",
    "solara": "camry solara", "toyotapickup": "pickup", "vanwagon": "van",
  },
  "volkswagen": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "newjetta": "jetta", "cityjetta": "jetta", "newgti": "gti", "touareg2": "touareg",
    "cabrioletconvertible": "cabriolet", "gli": "jetta gli", "golfgti": "gti",
  },
  "volvo": {
    "240series": "240", "240series240": "240", "740series": "740", "760series": "760",
    "850series": "850", "850series850": "850", "940series": "940", "940series940": "940",
    "960series": "960", "volvo120series": "120 series", "volvo240series": "240",
    "volvo30series": "30 series", "volvo40series": "40 series", "volvo50series": "50 series",
    "volvo60series": "60 series", "volvo70series": "70 series", "volvo740": "740",
    "volvo80series": "80 series", "volvos60": "s60", "volvoxc60": "xc60", "volvoxc90": "xc90",
  },
  "subaru": {
    // 2026-12-09 Pick-n-Pull relabels (hub; scraper PNP_MODEL_RENAMES), both ways
    "gl10": "gl10",
    // 2026-11-04 collision audit (data-quality workstream)
    "legacyoutback": "legacy outback",
  },
  "triumph": {
    // 2026-11-04 collision audit (data-quality workstream)
    "tr7": "tr7",
  },
};

/* The app shows a few models under a name of its own (MODEL_ALIASES in the
 * app), and a watch made from its lists carries that name. Until 2026-12-24
 * the server did not know "Miata (MX-5)", so such a watch rang for no car
 * while the app counted a hundred. Only the names the rule below would miss:
 * "WRX" is already found in "Impreza WRX", "Crosstrek" in "XV Crosstrek".
 * Not in MODEL_RENAMES: that table has a twin in the app, where this entry
 * would point the wrong way. */
const APP_MODEL_NAMES = {
  mazda: { miatamx5: 'mx-5 miata' },
  subaru: { imprezasti: 'wrx sti' },
};

function canonModelLow(make, model) {
  const mk = canonMakeLow(make).replace(/[^a-z0-9]/g, '');
  const low = String(model || '').toLowerCase();
  const own = APP_MODEL_NAMES[mk], ren = MODEL_RENAMES[mk];
  if (!own && !ren) return low;
  const key = low.replace(/[^a-z0-9]/g, '');
  return (own && own[key]) || (ren && ren[key]) || low;
}

/* ===== trim / drivetrain / engine filters (Pro) =====
 * Shared by every sync path (account watches, native devices, email
 * watchers). Returns {driveFilter: '4x4'|'2wd'|'', trimFilter: string,
 * engineFilter: an option id of the app's Engine choice (engineFits), or ''}.
 * All optional; old clients never send them. */
export function sanitizeVpicFilters(w) {
  const d = String(w?.driveFilter || '').toLowerCase();
  const driveFilter = d === '4x4' || d === '2wd' ? d : '';
  const trimFilter = String(w?.trimFilter || '').trim().slice(0, 40);
  const e = String(w?.engineFilter || '').toLowerCase();
  const engineFilter = /^(?:\d{1,2}\.\dd?|c\d{1,2}|d|ev)$/.test(e) ? e : '';
  return { driveFilter, trimFilter, engineFilter };
}

/* Does a car's engine fit the engine a watch asks for? (2026-12-23)
 *   want: the app's option id: "2.7" that size, "5.9d" that size in diesel,
 *     "c6" every 6-cylinder, "d" every diesel, "ev" electric;
 *   key: the car's engine as the scan reads it (scraper/engine_text.py):
 *     "2.7:4", "5.9d:6", ":6" (size not known), "4.0:0" (cylinders not
 *     known), "5.9?:6" (gas or diesel not known), "d:0", "ev:0".
 * A car whose listing does not say never matches a watch for one engine.
 * The same code is in docs/app.js; keep the two identical. */
export function engineFits(want, key) {
  if (!want) return true;
  const m = /^(?:(ev)|(\d{1,2}\.\d)?([d?]?)):(\d{1,2})$/.exec(String(key || ''));
  if (!m) return false;
  if (want === 'ev') return !!m[1];
  if (want === 'd') return m[3] === 'd';
  if (want[0] === 'c') return +m[4] > 0 && +want.slice(1) === +m[4];
  return !!m[2] && want === m[2] + m[3];
}

/** The one matching rule for VIN-decode filters — mirrored verbatim by
 * watchlistMatches() in docs/app.js. vpic = [trim, trimQuality, series,
 * driveType] (the per-vehicle decode the shards carry).
 *   drive '4x4' → driveType names 4WD or AWD; '2wd' → FWD, RWD or 4x2.
 *     No decoded drive type → no match ("only cars whose VIN decode
 *     confirms it").
 *   trim → case-insensitive substring of trim OR series, only when the
 *     decode's trimQuality is 'usable'. No usable decode → no match.
 * TODO(manual-transmission): "manual confirmed" lives in
 * docs/data/vehicle_extras.json, not in the shards — not filterable here yet. */
/* Trim watch matching, shared by the Worker (alerts.js) and the web shell
 * (app.js) — keep the two copies identical.
 *
 * The decoder (NHTSA vPIC) names trims in its own words, not the badge's:
 * "Grade: SR5 V6", "Luxury" for a Toyota Limited, "Base/LS", "1LT". A
 * plain substring test also over-matches ("LT" hits "LTZ", "SE" hits
 * "SEL"). So: both sides are split into lowercase tokens, a leading
 * digit is split off a token ("1LT" -> "1","lt"), and the query's tokens
 * must appear contiguously in trim+series. Then a small, make-scoped
 * alias table lets the words a shopper would type ("Limited", "base")
 * find the decoder's label. */
const TRIM_ALIASES = [
  // make (lowercase, or '*' for any) + a set of interchangeable words
  { make: 'toyota', words: ['limited', 'luxury'] },
  { make: 'lexus', words: ['limited', 'luxury'] },
  { make: '*', words: ['base', 'std', 'standard'] },
  { make: '*', words: ['grand touring', 'gt'] },
];
function trimTokens(s) {
  const out = [];
  for (const raw of String(s || '').toLowerCase().replace(/grade:/g, ' ').split(/[^a-z0-9]+/)) {
    if (!raw) continue;
    const m = raw.match(/^(\d)([a-z]{2,})$/); // "1lt" -> "1","lt"
    if (m) { out.push(m[1]); out.push(m[2]); } else out.push(raw);
  }
  return out;
}
function tokensContain(hay, needle) {
  if (!needle.length) return false;
  outer: for (let i = 0; i + needle.length <= hay.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}
function trimQueryVariants(query, make) {
  const q = String(query || '').trim().toLowerCase();
  const mk = String(make || '').trim().toLowerCase();
  const variants = new Set([q]);
  for (const a of TRIM_ALIASES) {
    if (a.make !== '*' && a.make !== mk) continue;
    for (const w of a.words) {
      if (!tokensContain(trimTokens(q), trimTokens(w))) continue;
      for (const alt of a.words) if (alt !== w) variants.add(q.replace(w, alt));
    }
  }
  return [...variants];
}
function trimFilterMatches(query, trim, series, make) {
  const hay = trimTokens(`${trim || ''} ${series || ''}`);
  return trimQueryVariants(query, make).some((v) => tokensContain(hay, trimTokens(v)));
}

export function vpicMatches(w, vpic, make) {
  const drive = w.drive_filter || '';
  const trim = String(w.trim_filter || '').trim().toLowerCase();
  if (!drive && !trim) return true;
  if (!Array.isArray(vpic)) return false;
  if (drive) {
    const dt = String(vpic[3] || '');
    if (!dt) return false;
    if (drive === '4x4' && !/4WD|AWD|4x4/i.test(dt)) return false;
    if (drive === '2wd' && !/FWD|RWD|4x2/i.test(dt)) return false;
  }
  if (trim) {
    if (vpic[1] !== 'usable') return false;
    if (!trimFilterMatches(trim, vpic[0], vpic[2], make)) return false;
  }
  return true;
}

/* A watch's model with a leading copy of its own make dropped: watches saved
 * from older data read "Infiniti G35" under Infiniti and matched nothing. */
function watchModelLow(make, model) {
  const low = String(model || '').toLowerCase().trim();
  for (const mk of [canonMakeLow(make), String(make || '').toLowerCase().trim()]) {
    if (mk && low.startsWith(mk + ' ')) return low.slice(mk.length + 1).trim();
  }
  return low;
}

/* Whether a yard's model (lower case) holds a watch's model name as a name
 * of its own (support, 2026-12-14: "I set up an alert for Jeep Cherokee and
 * I'm getting results that include Grand Cherokee. They are different
 * models."). A plain "contains" took:
 *  - a name after "Grand" or "New": Cherokee / Grand Cherokee, Caravan /
 *    Grand Caravan, Marquis / Grand Marquis, Vitara / Grand Vitara, Beetle /
 *    New Beetle;
 *  - a name starting inside another word: Blazer / Trailblazer, C70 /
 *    XC70, Van / Caravan, CLA / C-Class (a hyphen after a letter joins).
 * Now the name must start a word and must not follow "Grand" or "New"
 * (unless the watch says so itself). A name that starts with a digit may
 * still follow letters ("1500" in C1500). The name may still run on into
 * more letters: yards cut names short ("Lega", "Proteg", "Countryma") and
 * watches made from those cars must keep finding Legacy, Protege and
 * Countryman. The same code is in docs/app.js; keep the two identical. */
function modelHoldsName(carLow, wm) {
  if (!wm) return false;
  const lead = /^[a-z]/.test(wm), own = /^(grand|new)\b/.test(wm);
  for (let i = carLow.indexOf(wm); i >= 0; i = carLow.indexOf(wm, i + 1)) {
    const before = carLow.slice(0, i);
    if (lead && /[a-z]-?$/.test(before)) continue;
    if (!own && /(?:^|[^a-z])(?:grand|new)[\s-]*$/.test(before)) continue;
    return true;
  }
  return false;
}

/* Makes that have shown up at the FRONT of a model string in yard feeds
 * ("Scion tC" filed under Toyota). A watch built from such a car keeps
 * matching after the scan moved the car to its real make. */
const MAKE_IN_MODEL = new Set(['scion', 'lexus', 'acura', 'infiniti', 'mini', 'genesis', 'ram', 'geo', 'hummer', 'datsun']);
function watchMakeLow(w) {
  const first = String(w.model || '').toLowerCase().trim().split(/\s+/)[0] || '';
  return MAKE_IN_MODEL.has(first) ? first : canonMakeLow(w.make);
}

/* Another way to read a car for one watch, as [make, model], or null
 * (owner, 2026-12-10). Ram is a make of its own here from the 2011 model
 * year (yards file no 2010 truck under Ram), but 2011–12 Ram VINs still say
 * Dodge:
 *  - a Dodge "Ram …" from 2011 on reads as Ram "…" for a Ram watch. vPIC and
 *    many yards list 2011–12 Ram trucks as Dodge "Ram 1500", and a few yards
 *    list later ones that way too;
 *  - the 2011 Dakota, moved to Ram with its Dodge badges kept (yards list it
 *    9 and 9), reads as either make: a Dodge one as Ram for a Ram watch, a
 *    Ram one as Dodge for a Dodge watch.
 * Dodge Rams before 2011 stay Dodge. The other direction for Ram pickups (a
 * Dodge "Ram 1500" watch, a car filed under Ram) already matches through
 * MAKE_IN_MODEL. The same code is in docs/app.js; keep the two identical. */
const RAM_BRAND_FIRST_YEAR = 2011;
const RAM_DAKOTA_YEAR = 2011;
function carReadAs(w, v) {
  const y = Number(v.year);
  if (!(y >= RAM_BRAND_FIRST_YEAR)) return null;
  const wmk = canonMakeLow(w.make), cmk = canonMakeLow(v.make), model = String(v.model || '').trim();
  if (wmk === 'ram' && cmk === 'dodge') {
    const m = /^ram(?![a-z])[\s-]*(.*)$/i.exec(model);
    if (m) return ['Ram', m[1] || model];
  }
  if (y === RAM_DAKOTA_YEAR && /^dakota\b/i.test(model)) {
    if (wmk === 'ram' && cmk === 'dodge') return ['Ram', model];
    if (wmk === 'dodge' && cmk === 'ram') return ['Dodge', model];
  }
  return null;
}

/* Ram pickups under every name a yard gives them (owner, 2026-12-10): Dodge
 * "Ram 1500", "Ram Pickup", "Ram", "Ram Truck 1500", "Ram Pickup 1500 Series",
 * "D1500", "1500 Pickup", "W150", and Ram "1500", "1500 Classic". The yards
 * that list "Ram", "Ram Pickup" or "1500 Pickup" list their vans apart ("Ram
 * Van", "1500 Van"), so those names are pickups.
 *  - a watch on "Ram Pickup" (or "Ram Truck", or just "Ram") takes any Ram
 *    pickup under Dodge or Ram;
 *  - a watch that names a series and nothing more ("Ram 1500", "D1500",
 *    "1500 Pickup", Ram "1500") takes that series under any of those names.
 *    A watch with more in its name ("1500 Classic", "Ram 1500 Quad Cab")
 *    stays as narrow as before;
 *  - vans, wagons, ProMaster, C/V, Sprinter, the Ram 50, the Ramcharger and
 *    the Dakota are not Ram pickups. A Dodge listed without the word Ram
 *    counts from 1981, when the D-series pickups became the Ram;
 *  - a watch that names a series never takes another series or another
 *    line. Before, "Ram 1500" took the ProMaster 1500 van and "Ram 150" (the
 *    1981–93 half-ton) took every "Ram 1500", by the letters alone;
 *  - a Ram watch still takes a Dodge-listed truck only from 2011 on.
 * ramPickupSeries gives null (another make, a name it cannot place, or a
 * Dodge before 1981 listed without Ram), false (another Dodge or Ram line),
 * '' (a Ram pickup, series not given), 'any' (a watch on any Ram pickup) or
 * the series ('1500', '150' ...). ramPickupVerdict gives true (the same
 * pickup), false (not this watch's series) or null (the usual rule decides).
 * The same code is in docs/app.js; keep the two identical. */
const RAM_PICKUP_FIRST_YEAR = 1981;
function ramPickupSeries(make, model, year, isWatch) {
  const mk = canonMakeLow(make);
  if (mk !== 'dodge' && mk !== 'ram') return null;
  let m = String(model || '').toLowerCase().replace(/\bpower wagon\b/g, 'power').trim().replace(/^dodge[\s-]+/, '');
  if (/\b(vans?|wagons?|promaster|pro master|c\/v|cv|cargo|caravan|dakota|charger|ramcharger|sprinter|b[\s-]?\d{3,4})\b/.test(m)) return false;
  const named = /^ram(?![a-z])[\s-]*/.exec(m);
  if (named) m = m.slice(named[0].length).trim();
  if (named && /^50(?![0-9])/.test(m)) return false;
  const bare = /^(pickups?|trucks?|pu|p\/u|series|pickup series)?$/;
  if (named) {
    if (bare.test(m)) return isWatch ? 'any' : '';
    const s = /^(?:(?:pickup|truck)\s+)?[dw]?-?(100|150|250|350|1500|2500|3500)(?![0-9])\s*(.*)$/.exec(m);
    if (s && (!isWatch || bare.test(s[2]))) return s[1];
    if (isWatch) return null;
    const t = /(?:^|\s)[dw]?-?(100|150|250|350|1500|2500|3500)(?![0-9])/.exec(m);
    return t ? t[1] : '';
  }
  const s = /^([dw][\s-]?)?(100|150|250|350|1500|2500|3500)(?![0-9])\s*(.*)$/.exec(m);
  if (!s || (isWatch && !bare.test(s[3]))) return null;
  if (mk === 'dodge') {
    if (!s[1] && !/\b(pickups?|pu|p\/u|trucks?)\b/.test(s[3])) return null;
    if (!isWatch && !(Number(year) >= RAM_PICKUP_FIRST_YEAR)) return null;
  }
  return s[2];
}
// The watch's side, worked out once per watch (the rule runs for every car).
const RAM_WATCH_MEMO = new WeakMap();
function ramPickupVerdict(w, v) {
  let k = RAM_WATCH_MEMO.get(w);
  if (!k || k.make !== w.make || k.model !== w.model) {
    k = { make: w.make, model: w.model, ws: ramPickupSeries(w.make, w.model, null, true), wmk: canonMakeLow(w.make) };
    RAM_WATCH_MEMO.set(w, k);
  }
  const ws = k.ws;
  if (!ws) return null;
  const cs = ramPickupSeries(v.make, v.model, v.year, false);
  if (ws !== 'any' && (cs === false || (cs && cs !== ws))) return false;
  if (cs === null || cs === false || (ws !== 'any' && ws !== cs)) return null;
  if (k.wmk === 'ram' && canonMakeLow(v.make) !== 'ram' && !(Number(v.year) >= RAM_BRAND_FIRST_YEAR)) return null;
  return true;
}

/* A watch named "<model> <body>" ("Versa Sedan", "Civic Wagon"), split into
 * the plain model and the VIN decode's word for the body, or null. One yard
 * calls a car "Versa Sedan" and the rest list it as "Versa", so that watch
 * saw one car while 2,148 were listed (2026-12-22). A plain-named car matches
 * when its VIN decode says that body; with no decode it does not. The base
 * must be the car's whole model, never a part of it. Infiniti's G line is
 * sold by engine (G25, G35, G37), so "G Coupe" reads those. The same code is
 * in docs/app.js; keep the two identical. */
const BODY_WORDS = { sedan: 'sedan', coupe: 'coupe', hatchback: 'hatchback', hatch: 'hatchback', wagon: 'wagon', convertible: 'convertible' };
const BODY_WATCH_MEMO = new Map();
export function bodyWatchName(model) {
  const s = String(model || '').toLowerCase().trim();
  let k = BODY_WATCH_MEMO.get(s);
  if (k === undefined) {
    const m = /^(.*\S)\s+(sedan|coupe|hatchback|hatch|wagon|convertible)$/.exec(s);
    k = m ? { base: m[1], body: BODY_WORDS[m[2]] } : null;
    if (BODY_WATCH_MEMO.size > 2000) BODY_WATCH_MEMO.clear();
    BODY_WATCH_MEMO.set(s, k);
  }
  return k;
}
/** True when the car is the watch's plain model with the watch's body style. */
function bodyWatchReads(w, v) {
  const k = bodyWatchName(w.model);
  if (!k || !v.body || v.body !== k.body) return false;
  const mk = canonMakeLow(w.make), base = watchModelLow(w.make, k.base), car = String(v.model || '').toLowerCase().trim();
  if (!mk || canonMakeLow(v.make) !== mk) return false;
  if (mk === 'infiniti' && base === 'g') return /^g ?(25|35|37)x?$/.test(car);
  return canonModelLow(v.make, car) === canonModelLow(w.make, base);
}

export function watchMatches(w, v) {
  const ram = ramPickupVerdict(w, v);
  if (ram === false) return false;
  if (watchMatchesAs(w, v, v.make, v.model)) return true;
  const alt = carReadAs(w, v);
  if (alt !== null && watchMatchesAs(w, v, alt[0], alt[1])) return true;
  // A Ram pickup under another name reads as the watch's own make/model; the
  // years, distance and trim/drive filters still apply to the real car.
  if (ram === true && watchMatchesAs(w, v, w.make, w.model)) return true;
  // The same for "<model> Sedan" and a plain-named car whose VIN says sedan.
  return bodyWatchReads(w, v) && watchMatchesAs(w, v, w.make, w.model);
}

/* One pass of the rule, with the car read as make/model. */
function watchMatchesAs(w, v, make, model) {
  if (w.make && canonMakeLow(make) !== canonMakeLow(w.make) && canonMakeLow(make) !== watchMakeLow(w)) return false;
  // Same rule as the app's watchlistMatches (docs/app.js): the yard's model
  // CONTAINS the watched name, or the canonical names are equal. The server
  // used to require equality only, so a "Silverado" watch lit up 3,654 trucks
  // in the app but pushed for the 367 filed as plain "Silverado" (2026-11-02).
  // A watch on just "Ram" (made from a truck a yard listed as Dodge "Ram")
  // takes any car filed under make Ram (owner, 2026-12-10). Ram only: a
  // Hyundai "Genesis" watch must not take every car of the make Genesis.
  const anyRam = !!w.model && watchModelLow(w.make, w.model) === 'ram' && canonMakeLow(make) === 'ram';
  if (w.model && !anyRam) {
    let wm = watchModelLow(w.make, w.model);
    // "Scion tC" under a Toyota watch vs a car now filed as Scion / tC.
    const first = wm.split(/\s+/)[0];
    if (MAKE_IN_MODEL.has(first) && canonMakeLow(make) === first) wm = wm.slice(first.length).trim() || wm;
    const raw = modelHoldsName(String(model || '').toLowerCase(), wm);
    if (!raw && canonModelLow(make, model) !== canonModelLow(w.make, wm)) return false;
  }
  if (w.year_min && (!v.year || v.year < w.year_min)) return false;
  if (w.year_max && (!v.year || v.year > w.year_max)) return false;
  if (w.lat != null && w.lng != null && w.radius_mi) {
    if (v.lat == null || v.lng == null) return false;
    if (haversineMiles(w.lat, w.lng, v.lat, v.lng) > w.radius_mi) return false;
  }
  if (!vpicMatches(w, v.vpic, v.make)) return false;
  return engineFits(w.engine_filter, v.engine);
}

/** Rolling-window arrivals as the dispatch-shaped objects watchMatches
 * expects (vpic parsed from vpic_json). Used by the seed-on-create paths
 * and the weekly digests. */
export async function loadArrivals(env, since = null) {
  const sql = 'SELECT vehicle_id, year, make, model, row, location, lat, lng, vpic_json, date_added, seen_at FROM arrivals'
    + (since ? ' WHERE seen_at >= ?1' : '');
  const stmt = env.DB.prepare(sql);
  const rows = (await (since ? stmt.bind(since) : stmt).all()).results || [];
  return rows.map((r) => {
    let vpic = null;
    if (r.vpic_json) { try { vpic = JSON.parse(r.vpic_json); } catch { vpic = null; } }
    return {
      id: r.vehicle_id, year: r.year, make: r.make, model: r.model,
      row: r.row, location: r.location, lat: r.lat, lng: r.lng, vpic,
      body: (Array.isArray(vpic) && vpic[4]) || '',   // storedVpic's fifth item
      engine: (Array.isArray(vpic) && vpic[5]) || '',   // and its sixth
      seenAt: r.seen_at,   // first sighting — lets the weekly digest say how long ago it landed
      dateAdded: r.date_added || null,   // the yard's own listing date (YYYY-MM-DD)
    };
  });
}

/* What an arrivals push carries besides its words (2026-12-01, the Orem
 * 4Runner): the scan the cars are from and the first few cars themselves.
 * The push can reach a phone before that scan's files reach it through the
 * site's caches (the scan workflow pushes to the API about a minute before
 * GitHub Pages has deployed the same data, and the site's edge keeps a file
 * up to 5 minutes). With these the app fetches past the caches for exactly
 * that scan, and shows the alerted car from the push until the list has it.
 * Plain keys beside `url`; builds that do not know them ignore them, and
 * `url` is unchanged. */
export const ALERT_CARS_MAX = 3;
const clip = (v, n) => (v == null || v === '' ? null : String(v).slice(0, n));
/** Up to ALERT_CARS_MAX cars as the app shows them: {id, year, make, model,
 * yard, row, setOut} (null where the arrival has nothing). Pure. */
export function alertCars(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, ALERT_CARS_MAX).filter((v) => v && v.id != null).map((v) => ({
    id: String(v.id).slice(0, 80),
    year: Number.isFinite(+v.year) && +v.year > 1900 ? Math.floor(+v.year) : null,
    make: clip(v.make, 40),
    model: clip(v.model, 60),
    yard: clip(v.location, 80),
    row: clip(v.row, 20),
    setOut: /^\d{4}-\d{2}-\d{2}$/.test(String(v.dateAdded || '')) ? String(v.dateAdded) : null,
  }));
}
/** The commit's scan stamp when it is one (ISO time), else null. Pure. */
export function alertScan(scan) {
  const s = String(scan || '');
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(s) && Number.isFinite(Date.parse(s)) ? s : null;
}

/* A car can reach us days after its yard set it out: the yard lists late, or
 * could not be read for a while. Since 2026-12-28 those cars ring too
 * (scraper/push_inventory.py new_to_us), and the words say so: the day behind
 * the car, and no "just hit the yard" when every car of an alert is an older
 * one. A car without a date is new on its yard's list as of this scan. */
const LATE_DAYS = 3;   // push_inventory.py ARRIVAL_WINDOW_DAYS
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Dec 17" for a car its yard dates more than LATE_DAYS back, else ''. Pure. */
export function setOutLate(v, now = Date.now()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String((v && v.dateAdded) || ''));
  if (!m || !MONTHS[+m[2] - 1] || m[0] >= new Date(now - LATE_DAYS * 86400_000).toISOString().slice(0, 10)) return '';
  return `${MONTHS[+m[2] - 1]} ${+m[3]}`;
}
/** The title of an instant alert (push, web push, email). Pure. */
export function alertTitle(matches, now = Date.now()) {
  const n = matches.length;
  return `${n} watched car${n === 1 ? '' : 's'} ${n && matches.every((v) => setOutLate(v, now)) ? 'found at the yard' : 'just hit the yard'}`;
}

/** One line per car. With `now` (instant alerts) a car set out days before it
 * says so; the weekly summary leaves that out, there most cars are older. */
export function digestText(matches, now = null) {
  const lines = matches.slice(0, MAX_VEHICLES_PER_DIGEST).map((v) => {
    const late = now ? setOutLate(v, now) : '';
    return `${v.year || ''} ${v.make} ${v.model} — ${v.location}${v.row ? ` (row ${v.row})` : ''}${late ? `, set out ${late}` : ''}`.trim();
  });
  const more = matches.length - MAX_VEHICLES_PER_DIGEST;
  if (more > 0) lines.push(`…and ${more} more`);
  return lines.join('\n');
}

/** Where the "part of Pro" line in the weekly digest points: the Alerts tab
 * (same #tab= deep link the share pages use), which is where free users meet
 * the upgrade sheet. */
function upgradeUrl(env) {
  return (env.APP_URL || 'https://yardscout.io/').replace(/\/+$/, '') + '/#tab=alerts';
}

/** Whole days between an arrival's first sighting and `now` (null when the
 * row carries no usable timestamp). */
function daysAgo(v, now) {
  const t = Date.parse(v.seenAt || v.seen_at || v.dateAdded || '');
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.floor((now - t) / 86400_000));
}

function fmtDaysAgo(d) {
  if (d === 0) return 'today';
  if (d === 1) return 'yesterday';
  return `${d} days ago`;
}

/** The ONE Pro mention in a free weekly digest: a calm "what you missed" line
 * that sits right after the match list. Every car in `matches` is one Pro
 * would have alerted on the day it landed, so the count is the list itself;
 * the age is the oldest first sighting in the window. Empty when there are
 * no matches — a sale-only digest says nothing about Pro.
 *   short=true  → push-sized variant (no price, no link; the push deep-links). */
export function digestUpsell(matches, { short = false, now = Date.now(), url = '' } = {}) {
  if (!Array.isArray(matches) || !matches.length) return '';
  const ages = matches.map((v) => daysAgo(v, now)).filter((d) => d != null);
  const oldest = ages.length ? Math.max(...ages) : null;
  const one = matches.length === 1;
  if (short) {
    const lead = one ? 'Pro would have pushed this one the day it landed' : 'Pro would have pushed these the day they landed';
    return oldest == null ? `${lead}.` : `${lead} — ${one ? '' : 'the first one '}${fmtDaysAgo(oldest)}.`;
  }
  const lead = one
    ? 'Pro would have told you about this one the day it landed'
    : 'Pro would have told you about these the day they landed';
  const when = oldest == null ? '' : ` — ${one ? 'it' : 'the first one'} hit the yard ${fmtDaysAgo(oldest)}`;
  return `${lead}${when}. Alerts within hours are part of Pro ($8.99/mo):\n${url}`;
}

/* ===== free weekly recap: honest "Pro would have pinged you" lines =====
 * Only data the Worker already holds: seenAt (the commit that first carried
 * the car = exactly when Pro's dispatchAlerts would have sent), the yard's
 * own dateAdded, and whether the car is in the current inventory shards
 * (presence, resolved in sendWeeklyDigests). Every line is omitted unless
 * its facts are certain:
 *   - a weekday is printed only when it is the same day in every
 *     continental US zone (ET..PT); otherwise "N days before this email";
 *   - "Landed <day>" needs a well-formed dateAdded on/before the seen date;
 *   - "Pro would have pinged you" needs the first sighting ≥ 1 day before
 *     the email (less than that is no real head start);
 *   - "gone" needs presence === 'gone', which sendWeeklyDigests only sets
 *     when the car's yard is still in the scan and the lookup completed.
 * How long a gone car stayed is NOT known (no last-seen is stored), so the
 * copy never states a number of days on the lot for it. */

const DAY_MS = 86400_000;
const US_ZONES = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles'];
const RECAP_MAX_AGE_MS = 8 * DAY_MS;   // the weekly window plus slack

function zoned(ms, opts) {
  const out = new Set(US_ZONES.map((tz) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }).format(ms)));
  return out.size === 1 ? [...out][0] : null;
}
/** 'Tue' when the instant is that weekday in every continental US zone, else null. */
export function usWeekday(ms) { return zoned(ms, { weekday: 'short' }); }
function usYmd(ms) {
  const d = zoned(ms, { year: 'numeric', month: '2-digit', day: '2-digit' });   // MM/DD/YYYY
  return d ? `${d.slice(6, 10)}-${d.slice(0, 2)}-${d.slice(3, 5)}` : null;
}
function ymdWeekday(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').slice(0, 10));
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3], 12);
  return Number.isFinite(t) ? new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' }).format(t) : null;
}

/** Certain facts for one recap car, or null when the first sighting is unusable. */
export function recapFacts(v, { now = Date.now(), presence = null } = {}) {
  const seen = Date.parse(v.seenAt || '');
  if (!Number.isFinite(seen) || seen > now || now - seen > RECAP_MAX_AGE_MS) return null;
  const ageMs = now - seen;
  const pingDay = usWeekday(seen);
  const seenYmd = usYmd(seen);
  const added = String(v.dateAdded || '').slice(0, 10);
  const landedDay = (seenYmd && /^\d{4}-\d{2}-\d{2}$/.test(added) && added <= seenYmd) ? ymdWeekday(added) : null;
  return {
    ageDays: Math.floor(ageMs / DAY_MS),
    early: ageMs >= DAY_MS,
    pingDay, landedDay,
    gone: presence === 'gone',
  };
}

/** One short line under a car in the free recap, or '' when nothing certain. */
export function recapLine(v, opts = {}) {
  const f = recapFacts(v, opts);
  if (!f) return '';
  const ping = f.early
    ? (f.pingDay ? `Pro would have pinged you ${f.pingDay}` : `Pro would have pinged you ${f.ageDays} day${f.ageDays === 1 ? '' : 's'} before this email`)
    : '';
  if (f.gone) {
    const yard = v.location || 'the yard';
    const from = f.landedDay || f.pingDay;
    const lead = from ? `Was at ${yard} from ${from} and left before this email` : `Was at ${yard} and left before this email`;
    return ping ? `${lead} — ${ping}.` : `${lead}.`;
  }
  if (!ping) return '';
  return f.landedDay ? `Landed ${f.landedDay} — ${ping}.` : `${ping}.`;
}

/** The one summary line at the top of a free recap, or '' when nothing in it
 * would be true. The gone count is stated only when presence is known for
 * EVERY match (otherwise it could undercount). */
export function recapSummary(matches, { now = Date.now(), presence = null } = {}) {
  const n = matches.length;
  if (!n) return '';
  const facts = matches.map((v) => recapFacts(v, { now, presence: presence ? presence.get(String(v.id)) : null }));
  const earlyAges = facts.filter((f) => f && f.early).map((f) => f.ageDays);
  const allKnown = !!presence && matches.every((v) => ['present', 'gone'].includes(presence.get(String(v.id))));
  const gone = allKnown ? facts.filter((f) => f && f.gone).length : 0;
  if (!earlyAges.length && !gone) return '';
  const k = earlyAges.length;
  const subject = (cnt) => (cnt === n
    ? (n === 1 ? "This week's match" : `All ${n} of this week's matches`)
    : `${cnt} of this week's ${n} matches`);
  const parts = [];
  if (k) {
    const lo = Math.min(...earlyAges), hi = Math.max(...earlyAges);
    const span = lo === hi ? `${lo} day${lo === 1 ? '' : 's'}` : `${lo}–${hi} days`;
    parts.push(`${subject(k)} ${k === 1 ? 'was' : 'were'} found ${span} before this email`);
    if (gone) parts.push(`${gone} ${gone === 1 ? 'is' : 'are'} already gone`);
  } else {
    parts.push(`${subject(gone)} ${gone === 1 ? 'is' : 'are'} already gone`);
  }
  return `${parts.join('; ')}. Pro sends an alert within hours of the scan that finds a car.`;
}

const PRO_LINK_TEXT = 'See Pro alerts ($8.99/mo)';

/** Builds the digest email (subject + plain text, plus HTML for the weekly
 * recap). Pure — no I/O — so a preview script can render it. `weekly` = the
 * free-tier Monday digest; otherwise the instant email fallback for Pro users
 * without push (that one is text-only and unchanged). `presence` (weekly
 * only) = Map vehicleId → 'present' | 'gone'; anything else means unknown. */
export function buildDigestEmail(env, email, matches, { weekly = false, sales = [], now = Date.now(), presence = null, unsubUrl = '', signup = false } = {}) {
  const n = matches.length;
  const subject = n
    ? (weekly
      ? `Your week at the yards — ${n} watched car${n === 1 ? '' : 's'} arrived`
      : alertTitle(matches, now))
    : `Sale days coming up at ${sales.length} yard${sales.length === 1 ? '' : 's'} near you`;
  const intro = weekly
    ? 'Arrivals from the past week matching your YardScout watches:'
    : 'New arrivals matching your YardScout watches:';
  const salesTxt = sales.length
    ? `\n\nSale days at yards near your watches:\n` + sales.slice(0, 6).map((s) =>
        `${s.yard} — ${fmtSaleRange(s.start_date, s.end_date)}${s.pct ? ` (${s.pct}% off)` : ''}`).join('\n')
    : '';
  const outro = `\n\n` +
    `Open the app for rows, VINs, and part details:\n${(env.APP_URL || '').trim()}\n\n` +
    `Yards crush cars within weeks — fresh arrivals are the best odds.`;

  if (!weekly) {
    // Pro instant fallback: plain text, none of the weekly extras.
    const text = (n ? `${intro}\n\n${digestText(matches, now)}` : 'Nothing new matched your watches this week, but:') +
      salesTxt + outro;
    return { subject, text, to: email };
  }

  // Free weekly recap. Exactly one Pro mention + link, and only when there is
  // something it would have alerted on: the top summary when its facts are
  // certain, else the original calm line after the list.
  const url = upgradeUrl(env);
  const presOf = (v) => (presence ? presence.get(String(v.id)) : null);
  const summary = n ? recapSummary(matches, { now, presence }) : '';
  const shown = matches.slice(0, MAX_VEHICLES_PER_DIGEST);
  const more = n - shown.length;
  const lines = shown.map((v) => recapLine(v, { now, presence: presOf(v) }));
  const carTxt = (v) => `${v.year || ''} ${v.make} ${v.model} — ${v.location}${v.row ? ` (row ${v.row})` : ''}`.trim();
  const listTxt = shown.map((v, i) => carTxt(v) + (lines[i] ? `\n  ${lines[i]}` : '')).join('\n')
    + (more > 0 ? `\n…and ${more} more` : '');
  const top = summary ? `${summary}\n${PRO_LINK_TEXT}: ${url}\n\n` : '';
  const bottomUpsell = (!summary && n) ? `\n\n${digestUpsell(matches, { now, url })}` : '';
  // Every recap says why it came and carries a one-click unsubscribe that
  // deletes the address (recap_signup.js); the postal line is printed only
  // when the owner has set EMAIL_POSTAL_ADDRESS (never invented).
  const postal = postalLine(env);
  const why = signup
    ? `You get this free Monday email because you asked for it at yardscout.io and confirmed ${email}.`
    : `You get this free Monday email because your YardScout account (${email}) has watches.`;
  const footTxt = `\n\n--\n${why}\n` +
    (unsubUrl ? `Unsubscribe in one click (deletes your address and the watches copied for it): ${unsubUrl}\n` : '') +
    (postal ? `${postal}\n` : '');
  const text = top +
    (n ? `${intro}\n\n${listTxt}` : 'Nothing new matched your watches this week, but:') +
    bottomUpsell + salesTxt + outro + footTxt;

  const appUrl = (env.APP_URL || 'https://yardscout.io/').trim();
  const carHref = (v) => `${appUrl.replace(/\/+$/, '')}/#car=${encodeURIComponent(String(v.id))}`;
  const rowsHtml = shown.map((v, i) => `
    <tr><td style="padding:12px 0;border-bottom:1px solid #2a2a2a;">
      <a href="${escH(carHref(v))}" style="color:#2BB3CC;font-weight:600;text-decoration:none;font-size:15px;">${escH(`${v.year || ''} ${v.make || ''} ${v.model || ''}`.replace(/\s+/g, ' ').trim())}</a><br>
      <span style="color:#999;font-size:13px;">${escH(v.location || 'unknown yard')}${v.row ? ` &middot; Row ${escH(v.row)}` : ''}</span>
      ${lines[i] ? `<div style="margin-top:6px;font-size:13px;line-height:1.45;color:${presOf(v) === 'gone' ? '#c9a27a' : '#bdbdbd'};">${escH(lines[i])}</div>` : ''}
    </td></tr>`).join('');
  const proBlock = summary
    ? `<div style="background:#1f1f1f;border:1px solid #333;border-radius:10px;padding:14px 14px 12px;margin:0 0 18px;">
    <p style="margin:0 0 10px;font-size:14px;line-height:1.5;color:#e8e8e8;">${escH(summary)}</p>
    <a href="${escH(url)}" style="display:inline-block;background:#2BB3CC;color:#141414;font-weight:700;font-size:14px;text-decoration:none;padding:9px 14px;border-radius:8px;">${escH(PRO_LINK_TEXT)}</a>
  </div>` : '';
  const bottomHtml = bottomUpsell
    ? `<p style="color:#bbb;font-size:13px;line-height:1.6;margin:16px 0 0;">${escH(digestUpsell(matches, { now, url: '' }).replace(/:\n$/, '.'))} <a href="${escH(url)}" style="color:#2BB3CC;">${escH(PRO_LINK_TEXT)}</a></p>` : '';
  const salesHtml = sales.length
    ? `<p style="color:#bbb;font-size:14px;margin:20px 0 6px;font-weight:600;">Sale days at yards near your watches</p>`
      + sales.slice(0, 6).map((s) => `<p style="color:#999;font-size:13px;margin:0 0 4px;">${escH(s.yard)} — ${escH(fmtSaleRange(s.start_date, s.end_date))}${s.pct ? ` (${escH(s.pct)}% off)` : ''}</p>`).join('')
    : '';
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#141414;color:#eee;font-family:system-ui,-apple-system,sans-serif;">
<div style="max-width:540px;margin:0 auto;padding:24px 16px;">
  <p style="color:#bbb;font-size:14px;margin:0 0 4px;">YardScout weekly recap</p>
  <h2 style="margin:0 0 14px;font-size:19px;color:#fff;">${escH(n ? `${n} watched car${n === 1 ? '' : 's'} arrived this week` : 'Sale days coming up near you')}</h2>
  ${proBlock}
  ${n ? `<p style="color:#999;font-size:13px;margin:0;">${escH(intro)}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rowsHtml}</table>
  ${more > 0 ? `<p style="color:#999;font-size:13px;">…and ${more} more in the app.</p>` : ''}` : `<p style="color:#bbb;font-size:14px;">Nothing new matched your watches this week.</p>`}
  ${bottomHtml}
  ${salesHtml}
  <p style="color:#999;font-size:13px;line-height:1.6;margin:18px 0 0;">Yards crush cars within weeks — fresh arrivals are the best odds.
    <a href="${escH(appUrl)}" style="color:#2BB3CC;">Open the app</a> for rows, VINs, and part details.</p>
  <p style="color:#777;font-size:11px;line-height:1.5;margin:22px 0 0;border-top:1px solid #2a2a2a;padding-top:12px;">${escH(why)}
    ${unsubUrl ? `<a href="${escH(unsubUrl)}" style="color:#999;">Unsubscribe in one click</a> (deletes your address and the watches copied for it).` : ''}${postal ? `<br>${escH(postal)}` : ''}</p>
</div></body></html>`;
  return { subject, text, html, to: email };
}

const escH = (x) => String(x == null ? '' : x)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

async function emailDigest(env, email, matches, { weekly = false, sales = [], now = Date.now(), presence = null, previews = null, signup = false } = {}) {
  const unsubUrl = weekly ? await recapUnsubUrl(env, email) : '';
  const built = buildDigestEmail(env, email, matches, { weekly, sales, now, presence, unsubUrl, signup });
  const { subject, text, html } = built;
  if (previews) previews.push(built);   // DEV-only seam (handleDigestRun)
  if (!env.RESEND_API_KEY) {
    // Local dev has no Resend key — log-and-succeed so e2e tests can assert
    // the dedupe bookkeeping. Production without a key correctly reports
    // undelivered (false) so nothing is marked as sent.
    if (env.DEV_MODE === '1') {
      console.log(`DEV email → ${maskEmail(email)} (${weekly ? 'weekly' : 'instant'}): ${matches.length} matches, ${sales.length} sales`);
      return true;
    }
    return false;
  }
  // Weekly = the free Monday digest; otherwise the instant Pro fallback email.
  const r = await resendFetch(env, weekly ? 'email:digest' : 'email:pro-alert', email, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_FROM || 'YardScout <onboarding@resend.dev>',
      to: [email],
      subject,
      text,
      ...(html ? { html } : {}),
      ...(unsubUrl ? { headers: { 'List-Unsubscribe': `<${unsubUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}),
    }),
  });
  if (!r.ok) console.log('alert email failed:', r.status, (await r.text()).slice(0, 200));
  return r.ok;
}

/** Called from handleCommit with the commit's newArrivals:
 * [{id, year, make, model, row, location, city, state, lat, lng, dateAdded}].
 * Returns {users, sends, carried, unchecked}: `carried` users had a new car
 * and were not served (this function's own cap, or the commit's call budget,
 * commit_budget.js); nothing is marked sent for them, so the next scan, which
 * carries the same 3 days of arrivals, finds the same cars. Users are taken
 * longest-unalerted first so a carried user leads the next scan. */
export async function dispatchAlerts(env, arrivals, { scan = null } = {}) {
  const none = { users: 0, sends: 0, carried: 0, unchecked: 0 };
  if (!Array.isArray(arrivals) || !arrivals.length) return none;

  // Active watches for users whose tier is currently pro (expiry honored).
  const rows = (await env.DB.prepare(
    `SELECT w.id AS wid, w.make, w.model, w.year_min, w.year_max, w.lat, w.lng, w.radius_mi,
            w.drive_filter, w.trim_filter, w.engine_filter,
            u.id AS user_id, u.email, u.tier, u.tier_expires_at
       FROM watches w JOIN users u ON u.id = w.user_id`
  ).all()).results || [];

  const byUser = new Map();
  for (const r of rows) {
    if (resolveTier(r) !== 'pro') continue;
    if (!byUser.has(r.user_id)) byUser.set(r.user_id, { email: r.email, watches: [] });
    byUser.get(r.user_id).watches.push(r);
  }
  if (!byUser.size) return none;

  // Only users with a matching car in this commit go further.
  let cands = [];
  for (const [userId, u] of byUser) {
    const matched = arrivals.filter((v) => u.watches.some((w) => watchMatches(w, v)));
    if (matched.length) cands.push({ userId, email: u.email, matched });
  }
  if (cands.length > 1) {
    // Longest-unalerted first (never alerted leads). One read.
    const last = new Map(((await env.DB.prepare(
      'SELECT user_id, MAX(sent_at) AS last FROM alerts_sent GROUP BY user_id'
    ).all()).results || []).map((r) => [r.user_id, r.last || '']));
    cands = cands.map((c, i) => ({ c, i, last: last.get(c.userId) || '' }))
      .sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : a.i - b.i)).map((x) => x.c);
  }

  const maxSends = ownCap(env, MAX_SENDS_PER_COMMIT);
  let sends = 0, usersAlerted = 0, carried = 0, unchecked = 0, cut = false;
  const stop = (why) => { if (!cut) console.log(`alert send budget hit (${why}): remaining users carried to the next scan`); cut = true; };

  for (let k = 0; k < cands.length; k++) {
    const { userId, email, matched } = cands[k];
    if (!hasRoom(env, { svc: unseenCost(matched.length) })) { unchecked += cands.length - k; break; }
    // Dedupe: drop vehicles this user was already alerted about.
    const fresh = await unseenItems(env,
      'SELECT 1 AS x FROM alerts_sent WHERE user_id = ?1 AND vehicle_id = ?2', userId, matched);
    if (!fresh.length) continue;
    if (cut) { carried++; continue; }
    if (sends >= maxSends) { stop('per-commit cap'); carried++; continue; }
    // Room for the subscription read, one send and its bookkeeping?
    if (!hasRoom(env, { ext: 1, svc: 3 + unseenCost(fresh.length) })) { stop('commit budget'); carried++; continue; }

    const payload = {
      title: alertTitle(fresh),
      body: digestText(fresh, Date.now()),
      // Deep link to the (first) alerted car — the app/PWA bypasses its
      // inventory cache on #alert= entry and focuses the card.
      url: '/#alert=' + encodeURIComponent(String(fresh[0].id)),
      // The scan and the cars, as the app pushes carry them (devices.js
      // alertCars); docs/sw.js hands them to the page.
      ...(alertScan(scan) ? { scan: alertScan(scan) } : {}),
      cars: alertCars(fresh),
    };

    const subs = (await env.DB.prepare(
      'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?1 LIMIT 3'
    ).bind(userId).all()).results || [];

    let delivered = false, attempted = false;
    if (pushConfigured(env)) {
      for (const sub of subs) {
        if (sends >= maxSends) break;
        // One outside call per device, and the row delete if it is dead.
        if (!hasRoom(env, { ext: 1, svc: 2 + unseenCost(fresh.length) })) { stop('commit budget'); break; }
        const res = await sendWebPush(env, sub, payload);
        if (res.deferred) { stop('commit budget'); break; }
        sends++; attempted = true;
        if (res.gone) {
          await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?1').bind(sub.endpoint).run();
        } else if (res.ok) delivered = true;
      }
    }
    if (!delivered && !cut && sends < maxSends) {
      if (hasRoom(env, { ext: 1, svc: 1 + unseenCost(fresh.length) })) {
        sends++; attempted = true;
        delivered = await emailDigest(env, email, fresh);
      } else stop('commit budget');
    }

    if (delivered) {
      usersAlerted++;
      const ins = env.DB.prepare('INSERT OR IGNORE INTO alerts_sent (user_id, vehicle_id, sent_at) VALUES (?1, ?2, ?3)');
      const at = isoNow();
      await runBatched(env, fresh.map((v) => ins.bind(userId, String(v.id), at)));
    } else if (cut && !attempted) {
      carried++;   // nothing was tried for this user: carried, not failed
    }
  }

  // Prune dedupe rows older than 90 days (yard cycles are ~6 weeks).
  if (hasRoom(env, { svc: 1 })) {
    await env.DB.prepare("DELETE FROM alerts_sent WHERE sent_at < ?1")
      .bind(new Date(Date.now() - 90 * 86400_000).toISOString()).run();
  }

  return { users: usersAlerted, sends, carried, unchecked };
}

/* ===== weekly digest (free tier) =====
 * Pro hears instantly via dispatchAlerts above; free users get one email a
 * week. Arrivals are snapshotted into D1 on every commit so the cron has a
 * week of history to match against. */

/** An arrival's VIN decode as stored: [trim, trimQuality, series, driveType],
 * plus the body style as a fifth item when the decode has one, and the
 * engine (engineFits' key) as a sixth when the listing or the VIN names it. */
export function storedVpic(v) {
  const vp = Array.isArray(v.vpic) ? v.vpic.slice(0, 4) : null;
  const body = typeof v.body === 'string' ? v.body.slice(0, 12) : '';
  const engine = typeof v.engine === 'string' ? v.engine.slice(0, 12) : '';
  if (!body && !engine) return vp ? JSON.stringify(vp) : null;
  const four = vp || [];
  while (four.length < 4) four.push('');
  return JSON.stringify([...four, body, ...(engine ? [engine] : [])]);
}

/** Called from handleCommit (via ctx.waitUntil). Upserts the commit's
 * arrivals into the rolling window and prunes old rows. The first sighting
 * wins (seen_at stays honest), but a later scan often knows more about the
 * same car (its VIN decoded, its engine), so what it says about the car is
 * taken over when it says at least as much as what is stored. Without that a
 * new watch for "4WD" or "2.7" did not see that a car was already on the lot
 * and rang for it with the next scan, and the Monday email missed it
 * (2026-12-28). A car that says the same again writes no row. */
export async function storeArrivals(env, arrivals) {
  if (!Array.isArray(arrivals) || !arrivals.length) return { stored: 0 };
  const now = isoNow();
  const stmt = env.DB.prepare(
    `INSERT INTO arrivals (vehicle_id, year, make, model, row, location, city, state, lat, lng, date_added, seen_at, vpic_json)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
     ON CONFLICT (vehicle_id) DO UPDATE SET vpic_json = excluded.vpic_json
       WHERE length(excluded.vpic_json) >= length(COALESCE(arrivals.vpic_json, ''))
         AND excluded.vpic_json IS NOT arrivals.vpic_json`
  );
  // D1 batches keep this to one round trip per chunk (a commit can carry
  // a few thousand arrivals).
  const CHUNK = 80;
  let stored = 0;
  for (let i = 0; i < arrivals.length; i += CHUNK) {
    const batch = arrivals.slice(i, i + CHUNK).map((v) => stmt.bind(
      String(v.id), v.year ?? null, v.make ?? null, v.model ?? null,
      v.row ?? null, v.location ?? null, v.city ?? null, v.state ?? null,
      v.lat ?? null, v.lng ?? null, v.dateAdded ?? null, now,
      storedVpic(v),
    ));
    await env.DB.batch(batch);
    stored += batch.length;
  }
  await env.DB.prepare('DELETE FROM arrivals WHERE seen_at < ?1')
    .bind(new Date(Date.now() - ARRIVALS_RETENTION_DAYS * 86400_000).toISOString()).run();
  return { stored };
}

/** Cron entry point (see wrangler.toml [triggers]): one digest email per
 * free user whose watches matched anything this week. Shares the
 * alerts_sent dedupe with instant alerts, so a user upgraded mid-week never
 * hears about the same car twice. */
/** Presence of recap cars in the CURRENT inventory: Map id → 'present' |
 * 'gone'. A car is 'gone' only when its yard is still in the scan directory
 * (a yard that dropped out of a scan says nothing about its cars) and the
 * lookup completed; deferred/unknown cars are simply absent from the map.
 * Read-only: it never changes which cars a recap includes. */
const RECAP_MAX_KEYS = 300;
const RECAP_MAX_YARD_PARSES = 20;
async function makePresenceLookup(env) {
  const now = Date.now();   // presence is about the inventory as it is right now
  let dir = null;
  try { dir = await getDirectory(env); } catch { dir = null; }
  const fresh = dir && Array.isArray(dir.yards) && dir.yards.length && Array.isArray(dir.fields)
    && Number.isFinite(Date.parse(dir.scrapedAt || '')) && now - Date.parse(dir.scrapedAt) < 2 * DAY_MS;
  if (!fresh) return async () => new Map();
  const yardLocs = new Set(dir.yards.map((y) => y && y[0]));
  const resolve = makeResolver(env, dir, { maxYardParses: RECAP_MAX_YARD_PARSES });
  let keys = RECAP_MAX_KEYS;
  return async (cars) => {
    const m = new Map();
    for (const v of cars) {
      if (keys <= 0) break;
      keys--;
      let r;
      try { r = await resolve(String(v.id)); } catch { continue; }
      if (r.state === 'present') m.set(String(v.id), 'present');
      else if (r.state === 'gone' && v.location && yardLocs.has(v.location)) m.set(String(v.id), 'gone');
    }
    return m;
  };
}

export async function sendWeeklyDigests(env, { now = Date.now(), previews = null } = {}) {
  const since = new Date(now - 7 * 86400_000).toISOString();
  const arrivals = await loadArrivals(env, since);
  if (!arrivals.length) return { users: 0, emails: 0, arrivals: 0 };

  const rows = (await env.DB.prepare(
    `SELECT w.make, w.model, w.year_min, w.year_max, w.lat, w.lng, w.radius_mi,
            w.drive_filter, w.trim_filter, w.engine_filter,
            u.id AS user_id, u.email, u.tier, u.tier_expires_at
       FROM watches w JOIN users u ON u.id = w.user_id`
  ).all()).results || [];

  const optouts = await loadRecapOptouts(env);   // account holders who unsubscribed
  const byUser = new Map();
  for (const r of rows) {
    if (resolveTier(r) === 'pro') continue;   // Pro already heard instantly
    if (optouts.has(r.email)) continue;
    if (!byUser.has(r.user_id)) byUser.set(r.user_id, { email: r.email, watches: [] });
    byUser.get(r.user_id).watches.push(r);
  }
  // Web visitors who confirmed the Monday email (recap_signup.js): their
  // copied watches. An address that is also a free account gets ONE email
  // with both sets of watches (account dedupe); otherwise its own entry,
  // deduped per address in recap_sent.
  const recapAudience = await loadRecapAudience(env);
  for (const u of byUser.values()) {
    const extra = recapAudience.get(u.email);
    if (extra) { u.watches.push(...extra); u.signup = true; recapAudience.delete(u.email); }
  }
  for (const [email, watches] of recapAudience) byUser.set('recap:' + email, { email, watches, recap: true, signup: true });

  let emails = 0, usersMatched = 0, held = 0;
  let presenceOf = null;   // built lazily: only when some recap is actually sent
  for (const [userId, { email, watches, recap, signup }] of byUser) {
    if (emails >= MAX_WEEKLY_EMAILS) { console.log('digest email budget hit — remaining users deferred to next week'); break; }
    const matched = arrivals.filter((v) => watches.some((w) => watchMatches(w, v)));
    if (!matched.length) continue;
    const seenSql = recap
      ? 'SELECT 1 AS x FROM recap_sent WHERE email = ?1 AND vehicle_id = ?2'
      : 'SELECT 1 AS x FROM alerts_sent WHERE user_id = ?1 AND vehicle_id = ?2';
    const fresh = [];
    for (const v of matched) {
      const seen = await env.DB.prepare(seenSql).bind(recap ? email : userId, String(v.id)).first();
      if (!seen) fresh.push(v);
    }
    // Upcoming sale days at yards inside this user's watch radii ride along
    // in the same email (dedupe shared with the instant sale pushes).
    const sales = await salesForWatches(env, watches);
    const freshSales = [];
    for (const s of sales) {
      const seen = await env.DB.prepare(
        'SELECT 1 AS x FROM sale_alerts_sent WHERE user_id = ?1 AND event_key = ?2'
      ).bind(userId, s.event_key).first();
      if (!seen) freshSales.push(s);
    }
    if (!fresh.length && !freshSales.length) continue;
    // Resend daily cap: the recap is optional mail. Held back (not marked
    // sent) while the reserve for sign-in links and alerts is reached; the
    // hourly cron retries on a later day (recap_signup.js noteRecapHeld).
    if (!(await optionalEmailAllowed(env))) {
      held++;
      await countHeld(env, 'email:digest');
      continue;
    }
    usersMatched++;
    emails++;
    if (!presenceOf) presenceOf = await makePresenceLookup(env);
    const presence = fresh.length ? await presenceOf(fresh) : null;
    const delivered = await emailDigest(env, email, fresh, { weekly: true, sales: freshSales, now, presence, previews, signup: !!signup });
    if (delivered) {
      for (const v of fresh) {
        await env.DB.prepare(recap
          ? 'INSERT OR IGNORE INTO recap_sent (email, vehicle_id, sent_at) VALUES (?1, ?2, ?3)'
          : 'INSERT OR IGNORE INTO alerts_sent (user_id, vehicle_id, sent_at) VALUES (?1, ?2, ?3)'
        ).bind(recap ? email : userId, String(v.id), isoNow()).run();
      }
      if (recap) {
        await env.DB.prepare('UPDATE recap_subscribers SET last_email_at = ?1 WHERE email = ?2').bind(isoNow(), email).run();
      }
      for (const s of freshSales) {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO sale_alerts_sent (user_id, event_key, sent_at) VALUES (?1, ?2, ?3)'
        ).bind(userId, s.event_key, isoNow()).run();
      }
    }
  }
  if (held) console.log(`weekly recap: ${held} held back at the Resend daily cap`);
  await noteRecapHeld(env, held);
  return { users: usersMatched, emails, arrivals: arrivals.length, held };
}

/* ===== sale-day alerts (chain sale calendars) =====
 * Events arrive on every commit already expanded per-yard with coords
 * (see scraper/sale_events.py + push_inventory.py). Pro users with a push
 * subscription hear about sales at yards inside any of their watch radii;
 * free users get them folded into the weekly digest email above. */

const SALE_PUSH_LOOKAHEAD_DAYS = 10;
const SALE_DEDUPE_READS = 12;   // room asked for before one owner's sale look-ups
const MAX_SALE_YARDS_PER_PUSH = 3;

export function fmtSaleRange(startIso, endIso) {
  const opts = { month: 'short', day: 'numeric' };
  const s = new Date(startIso + 'T00:00:00');
  const e = new Date(endIso + 'T00:00:00');
  if (startIso === endIso) return s.toLocaleDateString('en-US', opts);
  const eTxt = e.getMonth() === s.getMonth()
    ? e.toLocaleDateString('en-US', { day: 'numeric' })
    : e.toLocaleDateString('en-US', opts);
  return `${s.toLocaleDateString('en-US', opts)}\u2013${eTxt}`;
}

/** Replace the sale_events table with this commit's snapshot. */
export async function storeSaleEvents(env, events) {
  if (!Array.isArray(events)) return { stored: 0 };
  await env.DB.prepare('DELETE FROM sale_events').run();
  if (!events.length) return { stored: 0 };
  const now = isoNow();
  const stmt = env.DB.prepare(
    `INSERT OR REPLACE INTO sale_events
       (event_key, chain, yard, title, start_date, end_date, pct, lat, lng, stored_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
  );
  const batch = events.slice(0, 500).map((s) => stmt.bind(
    `${s.yard}|${s.start}`, s.chain ?? null, String(s.yard), s.title ?? null,
    String(s.start), String(s.end || s.start), s.pct ?? null,
    s.lat ?? null, s.lng ?? null, now,
  ));
  await env.DB.batch(batch);
  // Dedupe log outlives events by design; prune at 60 days.
  await env.DB.prepare('DELETE FROM sale_alerts_sent WHERE sent_at < ?1')
    .bind(new Date(Date.now() - 60 * 86400_000).toISOString()).run();
  return { stored: batch.length };
}

/** Active/upcoming stored sales inside any of the user's radius watches.
 * Nationwide watches (no center) are deliberately excluded — a chain-wide
 * sale would blast every yard in the country at them. */
export async function salesForWatches(env, watches) {
  const centers = watches.filter((w) => w.lat != null && w.lng != null && w.radius_mi);
  if (!centers.length) return [];
  const today = new Date().toISOString().slice(0, 10);
  const horizon = new Date(Date.now() + SALE_PUSH_LOOKAHEAD_DAYS * 86400_000)
    .toISOString().slice(0, 10);
  const rows = (await env.DB.prepare(
    `SELECT event_key, yard, title, start_date, end_date, pct, lat, lng
       FROM sale_events WHERE end_date >= ?1 AND start_date <= ?2`
  ).bind(today, horizon).all()).results || [];
  const out = [];
  for (const s of rows) {
    if (s.lat == null || s.lng == null) continue;
    const d = Math.min(...centers.map((w) => haversineMiles(w.lat, w.lng, s.lat, s.lng)));
    const within = centers.some((w) => haversineMiles(w.lat, w.lng, s.lat, s.lng) <= w.radius_mi);
    if (within) out.push({ ...s, dist: Math.round(d) });
  }
  out.sort((a, b) => (a.start_date < b.start_date ? -1 : 1) || a.dist - b.dist);
  return out;
}

/** Called from handleCommit (via ctx.waitUntil) with the commit's saleEvents. */
export async function dispatchSaleAlerts(env, events) {
  const stored = await storeSaleEvents(env, events);
  if (!stored.stored || !pushConfigured(env)) return { ...stored, users: 0, sends: 0 };

  const rows = (await env.DB.prepare(
    `SELECT w.lat, w.lng, w.radius_mi,
            u.id AS user_id, u.email, u.tier, u.tier_expires_at
       FROM watches w JOIN users u ON u.id = w.user_id
      WHERE w.lat IS NOT NULL AND w.radius_mi IS NOT NULL`
  ).all()).results || [];
  const byUser = new Map();
  for (const r of rows) {
    if (resolveTier(r) !== 'pro') continue;   // free tier hears via the digest
    if (!byUser.has(r.user_id)) byUser.set(r.user_id, []);
    byUser.get(r.user_id).push(r);
  }

  const maxSends = ownCap(env, MAX_SENDS_PER_COMMIT);
  let sends = 0, users = 0, carried = 0, unchecked = 0;
  let left = byUser.size + 1;
  for (const [userId, watches] of byUser) {
    left--;
    if (sends >= maxSends) { console.log('sale-alert send budget hit'); unchecked += left; break; }
    if (!hasRoom(env, { svc: 2 + SALE_DEDUPE_READS })) { unchecked += left; break; }
    const sales = await salesForWatches(env, watches);
    const fresh = [];
    for (const s of sales) {
      const seen = await env.DB.prepare(
        'SELECT 1 AS x FROM sale_alerts_sent WHERE user_id = ?1 AND event_key = ?2'
      ).bind(userId, s.event_key).first();
      if (!seen) fresh.push(s);
    }
    if (!fresh.length) continue;

    const shown = fresh.slice(0, MAX_SALE_YARDS_PER_PUSH);
    const top = shown[0];
    const payload = {
      title: top.pct ? `${top.pct}% off sale near you` : 'Yard sale day near you',
      body: shown.map((s) =>
        `${s.yard} — ${fmtSaleRange(s.start_date, s.end_date)}${s.pct ? ` (${s.pct}% off)` : ''}`
      ).join('\n') + (fresh.length > shown.length ? `\n…and ${fresh.length - shown.length} more` : ''),
      url: '/',
    };
    // The commit's call budget (commit_budget.js): a user it cannot carry is
    // not marked sent, and the sale rides every commit until it ends.
    if (!hasRoom(env, { ext: 1, svc: 3 + fresh.length })) { carried++; unchecked += left - 1; break; }
    const subs = (await env.DB.prepare(
      'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?1 LIMIT 3'
    ).bind(userId).all()).results || [];
    let delivered = false;
    for (const sub of subs) {
      if (sends >= maxSends) break;
      if (!hasRoom(env, { ext: 1, svc: 2 + fresh.length })) break;
      const res = await sendWebPush(env, sub, payload);
      if (res.deferred) break;
      sends++;
      if (res.gone) {
        await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?1').bind(sub.endpoint).run();
      } else if (res.ok) delivered = true;
    }
    if (delivered) {
      users++;
      for (const s of fresh) {
        await env.DB.prepare(
          'INSERT OR IGNORE INTO sale_alerts_sent (user_id, event_key, sent_at) VALUES (?1, ?2, ?3)'
        ).bind(userId, s.event_key, isoNow()).run();
      }
    }
  }
  return { ...stored, users, sends, carried, unchecked };
}
