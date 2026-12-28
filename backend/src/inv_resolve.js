/* Current-inventory lookup by scraper id or VIN, the way handleVehicleDetail
 * resolves a deep link: vindex bucket shard → ONE yard shard, both memoized
 * per run and the yard-shard parses budgeted. Shared by saved-car alerts
 * (saved_alerts.js) and the free weekly recap's "already gone" line
 * (alerts.js sendWeeklyDigests). */

import { gunzipToText, vindexBucket, BLOCK, blockBytes } from './util.js';

const MAX_YARD_PARSES = 40;        // largest shard ≈ 300KB / 2-3ms each

/* ----- shard resolver (memoized per run, budgeted) ----- */

export function makeResolver(env, dir, { maxYardParses = MAX_YARD_PARSES } = {}) {
  const mod = dir.vindexMod || 64;
  const buckets = new Map();   // bucket → index object | null
  const shards = new Map();    // yardIdx → parsed shard | null
  let yardParses = 0;
  const f = dir.fields || [];
  const iId = f.indexOf('id'), iVin = f.indexOf('vin'), iDate = f.indexOf('dateAdded');
  const iCar = ['year', 'make', 'model'].map((n) => f.indexOf(n));
  const yardOf = new Map((dir.yards || []).map((y, i) => [y && y[0], i]));

  async function loadBucket(b) {
    if (buckets.has(b)) return buckets.get(b);
    const text = !!dir.vindexText;   // plain JSON since 2026-12-28, a gzip block before
    const row = await env.DB.prepare(
      `SELECT ${text ? 'body' : BLOCK} FROM inv_shards WHERE kind = ?1 AND key = ?2 AND variant = ?3`
    ).bind('vindex', String(b), text ? 'text' : 'all').first();
    const idx = row ? JSON.parse(text ? row.body : await gunzipToText(blockBytes(row))) : null;
    buckets.set(b, idx);
    return idx;
  }
  async function loadShard(yardIdx) {
    if (shards.has(yardIdx)) return shards.get(yardIdx);
    if (yardParses >= maxYardParses) return undefined;   // budget — defer
    yardParses++;
    const row = await env.DB.prepare(
      `SELECT ${BLOCK} FROM inv_shards WHERE kind = ?1 AND key = ?2 AND variant = ?3`
    ).bind('yard', String(yardIdx), 'free').first();   // vpic/dates identical across variants
    const shard = row ? JSON.parse(await gunzipToText(blockBytes(row))) : null;
    shards.set(yardIdx, shard);
    return shard;
  }

  /** → {state:'gone'} | {state:'present', id, yardIdx, dateAdded} | {state:'deferred'}
   * | {state:'unknown'}. With `car` (a saved one: its yard's `location`, year,
   * make, model) a car the index does not have is looked for on that yard's
   * own list before it is called gone, also under the form its id was stored
   * in until 2026-12-28 (savedOldKey). Two cars that could be it: unknown. */
  return async function resolve(key, car = null) {
    const idx = await loadBucket(vindexBucket(key, mod));
    const hit = idx && idx[key];
    const yardIdx = hit ? hit[0] : car ? yardOf.get(car.location) : undefined;
    if (yardIdx === undefined) return { state: 'gone' };
    const shard = await loadShard(yardIdx);
    if (shard === undefined) return { state: 'deferred' };
    const cars = (shard && shard.vehicles) || [];
    let row = cars.find((r) => (hit && String(r[iId]) === String(hit[1])) || String(r[iId]) === key || String(r[iVin]) === key);
    if (!row && !hit && savedOldKey(key) === key) {
      const same = cars.filter((r) => savedOldKey(String(r[iId])) === key || savedOldKey(String(r[iVin] || '')) === key);
      const exact = same.length > 1 ? same.filter((r) => iCar.every((i, n) => String(r[i]) === String([car.year, car.make, car.model][n]))) : same;
      if (same.length && exact.length !== 1) return { state: 'unknown' };
      row = exact[0];
    }
    if (!row) return { state: 'gone' };
    return { state: 'present', id: row[iId], yardIdx, dateAdded: row[iDate] };
  };
}

/** How a saved car's key was stored until 2026-12-28: capitals, cut at 32. */
export const savedOldKey = (key) => key.toUpperCase().slice(0, 32);
