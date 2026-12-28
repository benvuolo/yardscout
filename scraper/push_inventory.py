#!/usr/bin/env python3
"""Push an inventory build to the YardScout API backend (Cloudflare Worker).

Runs in the scan workflow right after the scraper (and works identically
against a local `wrangler dev` server for testing). Splits the big
inventory_live.json into small per-yard shards in TWO tier variants, so the
Worker can serve radius queries by streaming pre-built blobs without ever
parsing the 22MB file (the Workers free plan allows ~10ms CPU per request):

  free — vehicles + arrival dates + part NAMES; dollar values (maxValue,
         part low/high/cost, sell-channel/demand data) stripped
  pro  — everything the scraper produced

Also builds:
  partsets/all/{free,pro} — the shared partSets lookup table
  vindex/{0..63}/text     — id/VIN → yard index, for /v1/vehicles/:id deep links:
                            plain JSON the Worker's database searches (text_index);
                            /all, gzipped, for a Worker that does not ask for text

Only shards whose content hash changed since the last push are uploaded
(the API keeps the manifest), then a commit finalizes the new directory.

Usage:
  python scraper/push_inventory.py [--file docs/data/inventory_live.json]
      [--api https://yardscout-api.<acct>.workers.dev] [--token <UPLOAD_TOKEN>]
      [--max-yards N] [--dry-run]

--api / --token default to the YS_API_URL / YS_UPLOAD_TOKEN env vars.
Standard library only — no pip installs in CI.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

VINDEX_MOD = 64  # must match vindexBucket() in backend/src/util.js

# Vehicle row layout (schema v2 "fields"):
#   0=id 1=vin 2=year 3=make 4=model 5=row 6=dateAdded 7=yard 8=partSet
#   9=maxValue 10=premium
IDX_ID, IDX_VIN, IDX_YARD, IDX_PARTSET, IDX_MAXVALUE, IDX_PREMIUM = 0, 1, 7, 8, 9, 10
IDX_YEAR, IDX_MAKE, IDX_MODEL, IDX_ROW, IDX_DATE = 2, 3, 4, 5, 6

# Vehicles listed within this many days ride along in the commit as
# "newArrivals" for the Worker's per-user alert dispatch. Generous on purpose:
# the Worker dedupes per (user, vehicle), so overlap never double-alerts, but
# a missed scan never silently drops an arrival either.
ARRIVAL_WINDOW_DAYS = 3
MAX_ARRIVALS = 4000
# A yard's date alone misses cars that are new to us (2026-12-28: 1,376 in four
# days): 18 yards publish no dates, some list a car days after setting it out,
# and a yard that could not be read for a while comes back with older cars.
# Those ride along too when OUR history first saw them inside the window. What
# counts is the rule of the "how often does my car land" forecast
# (junkyard_scraper._arrival_day and its flush rule; test_new_to_us.py
# compares them): not the scan that first read the yard, not a scan that
# changed a big part of its list at once, not a date more than LATE_DAYS
# before we saw the car (an old car listed again).
LATE_DAYS = 10
LATE_FLUSH_MIN, LATE_FLUSH_SHARE = 40, 0.35

# Free tier matches the app's existing free contract (see the card renderer in
# docs/app.js): part names, rarity, trim caveat, and sell channel stay visible;
# dollar values (low/high resale, pull cost) and demand speed are Pro-only.
FREE_PART_KEYS = ("name", "rarity", "trim_status", "sell_at")


def vindex_bucket(token: str, mod: int = VINDEX_MOD) -> int:
    """Sum of UTF-8 bytes mod N — mirrored in backend/src/util.js."""
    return sum(token.encode("utf-8")) % mod


def canonical(obj) -> bytes:
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def pack(obj) -> tuple[bytes, str]:
    """(gzipped bytes, sha256-of-uncompressed). mtime=0 keeps gzip deterministic
    so unchanged shards hash identically across runs."""
    raw = canonical(obj)
    return gzip.compress(raw, 9, mtime=0), hashlib.sha256(raw).hexdigest()


def build_shards(data: dict, max_yards: int | None = None) -> tuple[dict, dict]:
    """Returns (directory, shards) where shards maps "kind/key/variant" →
    (gzipped_body, sha256)."""
    yards = data["yards"]
    vehicles = data["vehicles"]
    vpic = data.get("vpic", {})
    partsets = data["partSets"]

    yard_cap = len(yards) if max_yards is None else min(max_yards, len(yards))
    kept_yards = set(range(yard_cap))

    per_yard: dict[int, dict] = {i: {"vehicles": [], "vpic": {}} for i in kept_yards}
    vindex: dict[int, dict] = {b: {} for b in range(VINDEX_MOD)}
    short_vins: dict[str, list] = {}
    n_vehicles = 0

    for i, row in enumerate(vehicles):
        y = row[IDX_YARD]
        if y not in kept_yards:
            continue
        n_vehicles += 1
        per_yard[y]["vehicles"].append(row)
        vp = vpic.get(str(i))
        if vp:
            # Re-key vpic by vehicle id: global positions don't survive sharding.
            per_yard[y]["vpic"][str(row[IDX_ID])] = vp
        vid = str(row[IDX_ID])
        vindex[vindex_bucket(vid)][vid] = [y, row[IDX_ID]]
        vin = str(row[IDX_VIN] or "").strip().upper()
        if len(vin) >= 11:
            vindex[vindex_bucket(vin)][vin] = [y, row[IDX_ID]]
        elif vin:
            short_vins.setdefault(vin, []).append([y, row[IDX_ID]])

    # A pre-1981 or cut VIN is the car's key in the app too (72 cars on
    # 2026-12-28). It names a car only when no other car has it.
    for vin, cars in short_vins.items():
        if len(cars) == 1:
            vindex[vindex_bucket(vin)].setdefault(vin, cars[0])

    shards: dict[str, tuple[bytes, str]] = {}

    for y, shard in per_yard.items():
        shards[f"yard/{y}/pro"] = pack(shard)
        free_rows = []
        for r in shard["vehicles"]:
            fr = list(r)
            fr[IDX_MAXVALUE] = 0   # dollar value — Pro only
            fr[IDX_PREMIUM] = 0    # premium price-row flag — pricing data
            free_rows.append(fr)
        shards[f"yard/{y}/free"] = pack({"vehicles": free_rows, "vpic": shard["vpic"]})

    shards["partsets/all/pro"] = pack(partsets)
    shards["partsets/all/free"] = pack([
        [{k: p[k] for k in FREE_PART_KEYS if k in p} for p in ps]
        for ps in partsets
    ])

    for b, entries in vindex.items():
        if entries:
            shards[f"vindex/{b}/all"] = pack(entries)

    directory = {
        "schemaVersion": data.get("schemaVersion", 2),
        "scrapedAt": data.get("scrapedAt"),
        "pricesLastReviewed": data.get("pricesLastReviewed"),
        "fields": data["fields"],
        "yardFields": data.get("yardFields", []),
        "yards": [yards[i] for i in sorted(kept_yards)],
        "vindexMod": VINDEX_MOD,
        "counts": {"yards": yard_cap, "vehicles": n_vehicles},
    }
    return directory, shards


def text_index(directory: dict, shards: dict) -> bool:
    """The id/VIN index as plain JSON text, in place: the Worker's database cuts
    the one entry out itself (backend/src/inventory.js indexEntry) instead of
    the Worker reading and unzipping a ~110 KB block for every car page. Only
    for a Worker that says it takes it; left gzipped when a block would not fit
    one database value (2 MB)."""
    keys = [k for k in shards if k.startswith("vindex/")]
    raw = {k: gzip.decompress(shards[k][0]) for k in keys}
    if not keys or max(map(len, raw.values())) > 1_900_000:
        return False
    for k in keys:
        shards[k.replace("/all", "/text")] = (raw[k], shards.pop(k)[1])
    directory["vindexText"] = 1
    return True


def arrival_held_fn(data: dict):
    """(yard index, dateAdded) -> True when the car must not alert as new:
    its yard's list is frozen or it came in with a flush. Reads the yard
    rows' list columns; always False for a payload without them."""
    try:
        try:
            import yard_freshness as yfr
        except ImportError:
            from scraper import yard_freshness as yfr  # pragma: no cover
        cols = yfr.yard_list_columns(data)
    except Exception as e:  # noqa: BLE001 -- never block the push
        print(f"WARN list freshness unreadable ({e}); no arrivals held back", file=sys.stderr)
        cols = {}
    if not cols:
        return lambda y, d: False
    return lambda y, d: bool(cols.get(y)) and yfr.arrival_held(cols[y][1], cols[y][3], d)


def _extras_column(inventory_path: str, field: str, what: str) -> dict[str, str]:
    """{car id: value} of one vehicle_extras.json column beside the inventory;
    {} when the file is missing or has no such column."""
    path = os.path.join(os.path.dirname(os.path.abspath(inventory_path)), "vehicle_extras.json")
    try:
        with open(path, encoding="utf-8") as f:
            raw = json.load(f)
        i = raw["extraFields"].index(field)
        return {k: ex[i] for k, ex in raw["extras"].items() if len(ex) > i and ex[i]}
    except (OSError, ValueError, KeyError, AttributeError, TypeError) as e:
        print(f"WARN no {what} for alerts ({e})", file=sys.stderr)
        return {}


def load_body_styles(inventory_path: str) -> dict[str, str]:
    """{car id: body style}: the VIN decode's body
    (junkyard_scraper.body_style_from_vpic), never guessed from a name."""
    return _extras_column(inventory_path, "body", "body styles")


def load_engines(inventory_path: str, data: dict) -> dict[str, str]:
    """{car id: engine key} (engine_text.py: "2.7:4", "5.9d:6"), for watches
    that ask for one engine. Read per model over the whole scan, so a listing
    that says only "4.0L" gets the cylinders its model's other 4.0s give."""
    texts = _extras_column(inventory_path, "engine", "engines")
    if not texts:
        return {}
    try:
        import engine_text
    except ImportError:
        from scraper import engine_text  # pragma: no cover
    models: dict[tuple, list[str]] = {}
    for r in data["vehicles"]:
        models.setdefault((r[IDX_MAKE], r[IDX_MODEL]), []).append(str(r[IDX_ID]))
    out: dict[str, str] = {}
    for ids in models.values():
        keys, _ = engine_text.model_engines([texts.get(i) for i in ids])
        out.update((i, k) for i, k in zip(ids, keys) if k)
    return out


def load_sightings() -> dict:
    """The history's first sightings inside the alert window (db.py); {} when
    it cannot be read: then a yard's own date decides alone, as before."""
    from datetime import datetime, timedelta, timezone
    since = (datetime.now(timezone.utc) - timedelta(days=ARRIVAL_WINDOW_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        try:
            import db
        except ImportError:
            from scraper import db  # pragma: no cover
        return db.first_sightings(since)
    except Exception as e:  # noqa: BLE001 -- never block the push
        print(f"WARN no scan history for alerts ({e}); a yard's own date decides alone", file=sys.stderr)
        return {}


def new_to_us(location: str, date_added, first_seen: str | None, sightings: dict,
              flush_at: str | None = None) -> bool:
    """A car whose own date does not make it new (older than the window, or
    none), but which we first saw inside the window. Pure."""
    from datetime import date, timedelta
    if not first_seen or not location:
        return False
    if first_seen == (sightings.get("first_scan") or {}).get(location) or first_seen == flush_at:
        return False
    n, listed = (sightings.get("scan_groups") or {}).get((location, first_seen), (0, 0))
    if n > max(LATE_FLUSH_MIN, LATE_FLUSH_SHARE * listed):
        return False
    d = str(date_added or "").strip()[:10]
    try:
        return date.fromisoformat(d) >= date.fromisoformat(first_seen[:10]) - timedelta(days=LATE_DAYS)
    except ValueError:
        return True   # no date, or none that can be read: new on the list as of that scan


def build_arrivals(data: dict, bodies: dict[str, str] | None = None,
                   engines: dict[str, str] | None = None, sightings: dict | None = None) -> list[dict]:
    """Recent arrivals expanded into self-contained dicts (with yard coords)
    for the Worker's watch matching — it never has to parse shards. `bodies`
    (load_body_styles) lets a "Versa Sedan" watch find a car listed "Versa";
    `engines` (load_engines) is what a watch for one engine is matched on.
    `sightings` (load_sightings) adds the cars that are new to us though their
    yard dates them earlier or not at all, and decides who goes first when
    there are more than MAX_ARRIVALS."""
    from datetime import datetime, timedelta, timezone

    yards = data["yards"]
    yf = data.get("yardFields", [])
    yi = {name: i for i, name in enumerate(yf)}
    vpic = data.get("vpic", {})
    cutoff = (datetime.now(timezone.utc) - timedelta(days=ARRIVAL_WINDOW_DAYS)).strftime("%Y-%m-%d")

    # A yard whose own list is frozen, or a car that came in with a frozen
    # list's flush (yard_freshness.py), is not a new arrival: no alert. The
    # car stays listed on its yard's page.
    held = arrival_held_fn(data)
    sightings = sightings or {}
    ids = sightings.get("ids") or {}
    flush_i = yi.get("listFlushAt")

    def rings(r) -> bool:
        if held(r[IDX_YARD], str(r[IDX_DATE] or "")):
            return False
        if str(r[IDX_DATE] or "") >= cutoff:
            return True
        yard = yards[r[IDX_YARD]]
        return new_to_us(yard[yi["location"]] if "location" in yi else "", r[IDX_DATE], ids.get(str(r[IDX_ID])), sightings,
                         yard[flush_i] if flush_i is not None and flush_i < len(yard) else None)

    # vpic is keyed by global vehicle position, so carry the index along.
    recent = [(i, r) for i, r in enumerate(data["vehicles"]) if rings(r)]
    recent.sort(key=lambda ir: str(ir[1][IDX_DATE] or ""), reverse=True)
    # More than the server takes at once: the cars this scan saw first, then
    # those of the scan before, and so on. By the yards' dates alone a car
    # listed two days late lost its place in every scan and never rang (1,075
    # cars from 12-24 to 12-28, when up to 14,891 had a date in the window).
    if len(recent) > MAX_ARRIVALS:
        first = sorted(recent, key=lambda ir: ids.get(str(ir[1][IDX_ID]), ""), reverse=True)
        cut = {ids.get(str(r[IDX_ID]), "") for _, r in first[MAX_ARRIVALS:]}
        print(f"{len(recent)} new cars in the window, the server takes {MAX_ARRIVALS}: left out {len(recent) - MAX_ARRIVALS}, "
              f"first seen {('up to ' + max(cut)) if max(cut) else 'before the window'}")
        if ids and max(cut) == max(ids.values()):
            print("WARN some of them are new in this very scan: they never reach the alerts", file=sys.stderr)
        keep = {i for i, _ in first[:MAX_ARRIVALS]}
        recent = [ir for ir in recent if ir[0] in keep]

    out: list[dict] = []
    for i, row in recent:
        yard = yards[row[IDX_YARD]]
        # VIN decode [trim, trimQuality, series, driveType] — the Worker's
        # trim/drivetrain watch filters (Pro) match against it. Omitted when
        # the VIN never decoded: such cars never match a filtered watch.
        vp = vpic.get(str(i))
        out.append({
            "id": row[IDX_ID],
            "year": row[IDX_YEAR],
            "make": row[IDX_MAKE],
            "model": row[IDX_MODEL],
            "row": row[IDX_ROW],
            "dateAdded": str(row[IDX_DATE] or ""),
            "location": yard[yi["location"]] if "location" in yi else None,
            "city": yard[yi["city"]] if "city" in yi else None,
            "state": yard[yi["state"]] if "state" in yi else None,
            "lat": yard[yi["lat"]] if "lat" in yi else None,
            "lng": yard[yi["lng"]] if "lng" in yi else None,
            **({"vpic": list(vp[:4])} if vp else {}),
            **({"body": bodies[str(row[IDX_ID])]} if bodies and bodies.get(str(row[IDX_ID])) else {}),
            **({"engine": engines[str(row[IDX_ID])]} if engines and engines.get(str(row[IDX_ID])) else {}),
        })
    return out


def build_sale_events(data: dict, inventory_path: str) -> list[dict]:
    """Sale-day events expanded per yard with coords, for the Worker's
    distance-based sale alerts. Chain-wide events (yard=null in
    sale_events.json) become one entry per yard of that chain."""
    sale_path = os.path.join(os.path.dirname(os.path.abspath(inventory_path)), "sale_events.json")
    if not os.path.exists(sale_path):
        return []
    try:
        with open(sale_path) as f:
            raw = json.load(f).get("events", [])
    except (OSError, json.JSONDecodeError) as e:
        print(f"WARN sale_events.json unreadable ({e}) — skipping sales", file=sys.stderr)
        return []
    if not raw:
        return []

    yf = data.get("yardFields", [])
    yi = {name: i for i, name in enumerate(yf)}
    yards = []
    for y in data["yards"]:
        yards.append({
            "location": y[yi["location"]] if "location" in yi else None,
            "lat": y[yi["lat"]] if "lat" in yi else None,
            "lng": y[yi["lng"]] if "lng" in yi else None,
        })
    by_name = {y["location"]: y for y in yards if y["location"]}

    out, seen = [], set()
    for ev in raw:
        targets = ([by_name[ev["yard"]]] if ev.get("yard") in by_name
                   else [] if ev.get("yard")
                   else [y for y in yards if y["location"] and y["location"].startswith(ev["chain"])])
        for y in targets:
            key = (y["location"], ev["start"])
            if key in seen:
                continue
            seen.add(key)
            out.append({
                "chain": ev.get("chain"), "yard": y["location"],
                "title": ev.get("title"), "start": ev["start"],
                "end": ev.get("end", ev["start"]), "pct": ev.get("pct"),
                "lat": y["lat"], "lng": y["lng"],
            })
    return out[:500]


def _request(url: str, method: str, headers: dict, body: bytes | None, attempts: int = 4):
    last = None
    for attempt in range(attempts):
        try:
            # Cloudflare's Browser Integrity Check 403s (error 1010) the default
            # Python-urllib user agent at the edge, before the Worker ever runs.
            req = urllib.request.Request(
                url, data=body, method=method,
                headers={"User-Agent": "yardscout-push/1.0", **headers},
            )
            with urllib.request.urlopen(req, timeout=60) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:300]
            if e.code in (429, 500, 502, 503, 504) and attempt < attempts - 1:
                last = f"HTTP {e.code}: {detail}"
                time.sleep(2 ** attempt)
                continue
            raise SystemExit(f"FATAL {method} {url} → HTTP {e.code}: {detail}")
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            # OSError catches raw ConnectionResetError surfacing from
            # resp.read() AFTER urlopen returned (urlopen wraps only its own
            # failures in URLError) — killed the 2026-10-23 16:10 scan run
            # mid-upload. Harmless thanks to the atomic manifest commit, but
            # a retry should absorb it.
            last = str(e)
            if attempt < attempts - 1:
                time.sleep(2 ** attempt)
                continue
    raise SystemExit(f"FATAL {method} {url} → {last}")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--file", default="docs/data/inventory_live.json")
    ap.add_argument("--api", default=os.environ.get("YS_API_URL", ""))
    ap.add_argument("--token", default=os.environ.get("YS_UPLOAD_TOKEN", ""))
    ap.add_argument("--max-yards", type=int, default=None,
                    help="only push the first N yards (local testing)")
    ap.add_argument("--dry-run", action="store_true",
                    help="build shards and report sizes; no network")
    args = ap.parse_args()

    with open(args.file, encoding="utf-8") as f:
        data = json.load(f)
    if data.get("schemaVersion") != 2:
        raise SystemExit(f"FATAL: expected schemaVersion 2, got {data.get('schemaVersion')!r}")

    directory, shards = build_shards(data, args.max_yards)
    total_gz = sum(len(b) for b, _ in shards.values())
    print(f"Built {len(shards)} shards ({directory['counts']['vehicles']} vehicles, "
          f"{directory['counts']['yards']} yards, {total_gz / 1e6:.1f}MB gzipped)")

    if args.dry_run:
        biggest = sorted(shards.items(), key=lambda kv: -len(kv[1][0]))[:5]
        for k, (b, sha) in biggest:
            print(f"  {k:22s} {len(b):>8,} bytes gz  sha {sha[:12]}")
        return 0

    api = args.api.rstrip("/")
    if not api or not args.token:
        raise SystemExit("FATAL: --api/--token (or YS_API_URL / YS_UPLOAD_TOKEN) required")
    auth = {"x-upload-token": args.token}

    remote = _request(f"{api}/v1/admin/inventory/manifest", "GET", auth, None)
    remote_manifest = remote.get("manifest", {})
    if "vindex/text" in (remote.get("accepts") or []):
        text_index(directory, shards)

    manifest = {key: sha for key, (_, sha) in shards.items()}
    changed = [key for key, sha in manifest.items() if remote_manifest.get(key) != sha]
    print(f"{len(changed)} of {len(shards)} shards changed since last push")

    def put(key: str):
        body, sha = shards[key]
        _request(
            f"{api}/v1/admin/inventory/shard/{key}", "PUT",
            {**auth, "content-type": "application/octet-stream", "x-content-sha256": sha},
            body,
        )
        return key

    failed = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {pool.submit(put, key): key for key in changed}
        done = 0
        for fut in as_completed(futures):
            try:
                fut.result()
                done += 1
                if done % 50 == 0:
                    print(f"  uploaded {done}/{len(changed)}")
            except SystemExit as e:
                failed.append((futures[fut], str(e)))
    if failed:
        for key, msg in failed[:5]:
            print(f"  FAILED {key}: {msg}", file=sys.stderr)
        raise SystemExit(f"FATAL: {len(failed)} shard uploads failed — not committing")

    arrivals = build_arrivals(data, load_body_styles(args.file), load_engines(args.file, data), load_sightings())
    print(f"{len(arrivals)} arrivals in the last {ARRIVAL_WINDOW_DAYS} days ride along for alert dispatch, "
          f"{sum('engine' in a for a in arrivals)} with their engine, "
          f"{sum(not a['dateAdded'] for a in arrivals)} without a date from their yard")
    sale_events = build_sale_events(data, args.file)
    print(f"{len(sale_events)} per-yard sale events ride along for sale alerts")

    result = _request(
        f"{api}/v1/admin/inventory/commit", "POST",
        {**auth, "content-type": "application/json"},
        canonical({"directory": directory, "manifest": manifest, "newArrivals": arrivals,
                   "saleEvents": sale_events}),
    )
    print(f"Committed: {result.get('shards')} shards live, {result.get('pruned', 0)} pruned, "
          f"scrapedAt {result.get('scrapedAt')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
