"""
YardScout — inventory history database (SQLite).

Keeps every vehicle ever seen, when it arrived (first_seen), when we last saw
it (last_seen), and when it disappeared from the yard feed (departed_at —
usually means crushed). inventory_live.json stays the "current snapshot" for
the web UI; this DB is the permanent history that a future API/app reads.

SQLite = a single file (inventory_history.db) next to this script. No server.
Migrating to Postgres later just means swapping the connection layer.
"""

import json
import sqlite3
from pathlib import Path

SCRIPT_DIR = Path(__file__).parent
DB_FILE = SCRIPT_DIR / "inventory_history.db"

_SCHEMA = """
CREATE TABLE IF NOT EXISTS vehicles (
    key             TEXT PRIMARY KEY,   -- source:vehicle_id
    source          TEXT NOT NULL,      -- pnp | tap | utpap | unknown
    vehicle_id      TEXT NOT NULL,
    vin             TEXT,
    year            INTEGER,
    make            TEXT,
    model           TEXT,
    row             TEXT,
    location        TEXT,
    city            TEXT,
    state           TEXT,
    premium         INTEGER DEFAULT 0,
    date_added      TEXT,               -- yard-reported arrival date
    has_match       INTEGER DEFAULT 0,
    max_value       INTEGER DEFAULT 0,
    display_name    TEXT,
    top_parts_json  TEXT,
    vpic_trim       TEXT,
    vpic_quality    TEXT,
    first_seen      TEXT NOT NULL,      -- first scan that saw this vehicle
    last_seen       TEXT NOT NULL,      -- most recent scan that saw it
    departed_at     TEXT                -- scan time when it vanished (crushed/pulled)
);

CREATE INDEX IF NOT EXISTS idx_vehicles_make_model ON vehicles (make, model);
CREATE INDEX IF NOT EXISTS idx_vehicles_vin ON vehicles (vin);
CREATE INDEX IF NOT EXISTS idx_vehicles_departed ON vehicles (departed_at);

CREATE TABLE IF NOT EXISTS scans (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    scraped_at  TEXT NOT NULL,
    total       INTEGER,
    matches     INTEGER,
    new_arrivals INTEGER,
    departures  INTEGER
);

-- NHTSA vPIC decode cache. VINs are immutable, so entries never expire; only
-- successful decodes are stored (transient network failures are retried on a
-- later run). This is what makes decoding incremental: each scan only calls
-- the API for VINs it has never seen.
CREATE TABLE IF NOT EXISTS vin_decodes (
    vin          TEXT PRIMARY KEY,
    payload      TEXT NOT NULL,      -- JSON decode dict (trim, series, modelYear, ...)
    trim_quality TEXT,
    decoded_at   TEXT NOT NULL
);

-- Ario (autorecycler.io) live feed: the list search carries no VIN, only the
-- per-car detail call does. VINs are fetched once per stock number (capped
-- per run) and kept here; seeded in bulk from the legacy Bubble feed.
CREATE TABLE IF NOT EXISTS ario_vins (
    vehicle_id   TEXT PRIMARY KEY,   -- the scan's vehicle id ({chain}-{code}-{stock})
    vin          TEXT NOT NULL,
    fetched_at   TEXT NOT NULL
);

-- Per-car photo lookups (2026-11-09): sources whose photo URL needs one
-- request per car (Pull-A-Part's image service). Looked up once per car and
-- kept: status 'photo' (url set) or 'none' (re-asked after a few days).
CREATE TABLE IF NOT EXISTS photo_lookups (
    source       TEXT NOT NULL,
    car_key      TEXT NOT NULL,
    status       TEXT NOT NULL,      -- 'photo' | 'none'
    url          TEXT NOT NULL DEFAULT '',
    checked_at   TEXT NOT NULL,
    PRIMARY KEY (source, car_key)
);

-- Pull-N-Save photo checks: their image URL exists for every car and serves a
-- "no image" placeholder when there is no photo, so each car's URL is checked
-- once (headers only) and the result kept here: 'photo' or 'none'.
CREATE TABLE IF NOT EXISTS pns_photo_checks (
    photo_key    TEXT PRIMARY KEY,   -- "STK134723-1" (the URL's StockId)
    status       TEXT NOT NULL,      -- 'photo' | 'none'
    checked_at   TEXT NOT NULL
);
-- The rows of a reader's last full read of one yard, kept so a source that
-- asked us to slow down can be asked less often than the scan runs
-- (2026-11-24, VinPlus). body = zlib-compressed JSON list.
CREATE TABLE IF NOT EXISTS reader_rows (
    name      TEXT PRIMARY KEY,
    saved_at  TEXT NOT NULL,
    body      BLOB NOT NULL
);
"""


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_FILE)
    conn.executescript(_SCHEMA)
    return conn


def _source_of(entry: dict) -> str:
    vid = str(entry.get("id") or "")
    loc = entry.get("location") or ""
    if vid.startswith("utpap-"):
        return "utpap"
    if "tear-a-part" in loc.lower():
        return "tap"
    if "pick-n-pull" in loc.lower():
        return "pnp"
    return "unknown"


def record_scan(entries: list[dict], scraped_at: str) -> dict:
    """Upsert one full scan (output_json-format entries, ALL vehicles not just
    matches). Marks vehicles missing from this scan as departed.
    Returns counts for logging."""
    conn = _connect()
    cur = conn.cursor()

    new_arrivals = 0
    seen_keys = set()

    for e in entries:
        source = _source_of(e)
        key = f"{source}:{e.get('id')}"
        seen_keys.add(key)

        row = cur.execute("SELECT first_seen, departed_at FROM vehicles WHERE key = ?", (key,)).fetchone()
        top_parts = json.dumps(e.get("topParts") or [])

        if row is None:
            new_arrivals += 1
            cur.execute(
                """INSERT INTO vehicles
                   (key, source, vehicle_id, vin, year, make, model, row, location,
                    city, state, premium, date_added, has_match, max_value,
                    display_name, top_parts_json, vpic_trim, vpic_quality,
                    first_seen, last_seen, departed_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)""",
                (key, source, str(e.get("id")), e.get("vin", ""), e.get("year"),
                 e.get("make", ""), e.get("model", ""), str(e.get("row", "")),
                 e.get("location", ""), e.get("city", ""), e.get("state", ""),
                 1 if e.get("utpapPremium") else 0, e.get("dateAdded", ""),
                 1 if e.get("hasMatch") else 0, e.get("maxValue", 0),
                 e.get("displayName", ""), top_parts,
                 e.get("vpicTrim", ""), e.get("vpicTrimQuality", ""),
                 scraped_at, scraped_at),
            )
        else:
            # Vehicle re-seen: refresh mutable fields; clear departed_at if it
            # reappeared (feed glitches happen).
            cur.execute(
                """UPDATE vehicles SET
                     row = ?, location = ?, has_match = ?, max_value = ?,
                     display_name = ?, top_parts_json = ?,
                     vpic_trim = CASE WHEN ? != '' THEN ? ELSE vpic_trim END,
                     vpic_quality = CASE WHEN ? != '' THEN ? ELSE vpic_quality END,
                     last_seen = ?, departed_at = NULL
                   WHERE key = ?""",
                (str(e.get("row", "")), e.get("location", ""),
                 1 if e.get("hasMatch") else 0, e.get("maxValue", 0),
                 e.get("displayName", ""), top_parts,
                 e.get("vpicTrim", ""), e.get("vpicTrim", ""),
                 e.get("vpicTrimQuality", ""), e.get("vpicTrimQuality", ""),
                 scraped_at, key),
            )

    # Anything we've seen before, not in this scan, and not already departed → departed now.
    # Scoped to yards present in THIS scan, so a Utah-only scan never marks
    # national inventory as departed (and vice versa).
    seen_locations = {e.get("location") for e in entries}
    cur.execute("SELECT key, location FROM vehicles WHERE departed_at IS NULL")
    missing = [k for (k, loc) in cur.fetchall() if k not in seen_keys and loc in seen_locations]
    for k in missing:
        cur.execute("UPDATE vehicles SET departed_at = ? WHERE key = ?", (scraped_at, k))

    matches = sum(1 for e in entries if e.get("hasMatch"))
    cur.execute(
        "INSERT INTO scans (scraped_at, total, matches, new_arrivals, departures) VALUES (?,?,?,?,?)",
        (scraped_at, len(entries), matches, new_arrivals, len(missing)),
    )

    conn.commit()
    conn.close()
    return {"total": len(entries), "new_arrivals": new_arrivals, "departures": len(missing)}


def load_vin_decodes() -> dict:
    """All cached VIN decodes as {vin: decode_dict}."""
    conn = _connect()
    rows = conn.execute("SELECT vin, payload FROM vin_decodes").fetchall()
    conn.close()
    out = {}
    for vin, payload in rows:
        try:
            out[vin] = json.loads(payload)
        except (json.JSONDecodeError, TypeError):
            continue
    return out


def store_vin_decodes(decodes: dict, decoded_at: str, replace: bool = False) -> int:
    """Insert new {vin: decode_dict} entries. By default existing VINs are left
    untouched (VINs are immutable — first successful decode wins). With
    replace=True existing rows are overwritten — used ONLY by the payload
    schema upgrade, where an old cached decode predates fields (engine,
    transmission) that a fresh decode of the SAME immutable VIN now carries.
    Returns rows written."""
    if not decodes:
        return 0
    conn = _connect()
    cur = conn.cursor()
    verb = "REPLACE" if replace else "IGNORE"
    added = 0
    for vin, dec in decodes.items():
        if not isinstance(dec, dict):
            continue
        cur.execute(
            f"INSERT OR {verb} INTO vin_decodes (vin, payload, trim_quality, decoded_at) VALUES (?,?,?,?)",
            (vin, json.dumps(dec, separators=(",", ":")), dec.get("trimQuality", ""), decoded_at),
        )
        added += cur.rowcount
    conn.commit()
    conn.close()
    return added


def vin_decode(vin: str) -> dict | None:
    """One cached decode (or None). Cheap PK lookup for callers that need a
    handful of decodes without loading the whole cache."""
    if not vin:
        return None
    conn = _connect()
    row = conn.execute("SELECT payload FROM vin_decodes WHERE vin = ?", (vin,)).fetchone()
    conn.close()
    if not row:
        return None
    try:
        return json.loads(row[0])
    except (json.JSONDecodeError, TypeError):
        return None


def vin_decode_count() -> int:
    conn = _connect()
    n = conn.execute("SELECT COUNT(*) FROM vin_decodes").fetchone()[0]
    conn.close()
    return n


def load_ario_vins() -> dict:
    """{vehicle_id: vin} for every Ario car whose VIN has been fetched."""
    conn = _connect()
    rows = conn.execute("SELECT vehicle_id, vin FROM ario_vins WHERE vin != ''").fetchall()
    conn.close()
    return dict(rows)


def load_ario_vin_misses(since: str) -> set:
    """Ids looked up since `since` whose item had NO VIN at the yard (stored
    as vin ''). The backfill skips them until they age out, so each scan's
    lookups go to cars nobody has asked about yet (2026-10-30: the same ~530
    VIN-less newest cars were retried every scan and the 26k backlog never
    moved)."""
    conn = _connect()
    rows = conn.execute("SELECT vehicle_id FROM ario_vins WHERE vin = '' AND fetched_at >= ?",
                        (since,)).fetchall()
    conn.close()
    return {r[0] for r in rows}


def store_ario_vins(vins: dict, fetched_at: str) -> int:
    """Upsert {vehicle_id: vin}. A real VIN is never overwritten (a stock
    number's VIN never changes); a '' (checked, none) row is refreshed, and is
    replaced when the VIN later turns up. Returns rows written."""
    if not vins:
        return 0
    conn = _connect()
    cur = conn.cursor()
    added = 0
    for vid, vin in vins.items():
        if not vid:
            continue
        cur.execute(
            "INSERT INTO ario_vins (vehicle_id, vin, fetched_at) VALUES (?,?,?) "
            "ON CONFLICT(vehicle_id) DO UPDATE SET vin = excluded.vin, fetched_at = excluded.fetched_at "
            "WHERE ario_vins.vin = ''",
            (vid, vin or "", fetched_at))
        added += cur.rowcount
    conn.commit()
    conn.close()
    return added


def import_vin_decodes_gz(path: Path) -> int:
    """Merge a committed vin_decodes.json.gz backup into the SQLite cache.
    Safety net for GitHub Actions cache eviction: the DB normally persists via
    the Actions cache, but if that's ever lost, this restores the bulk of the
    decode history from git instead of re-hitting the vPIC API 100k+ times."""
    import gzip
    if not path.exists():
        return 0
    try:
        data = json.loads(gzip.decompress(path.read_bytes()))
    except Exception:
        return 0
    if not isinstance(data, dict):
        return 0
    decoded_at = data.get("_exportedAt", "import")
    entries = {k: v for k, v in data.items() if isinstance(v, dict)}
    return store_vin_decodes(entries, decoded_at)


def export_vin_decodes_gz(path: Path, min_new: int = 20000,
                          force: bool = False) -> bool:
    """Write the full decode cache to a gzipped JSON committed to the repo.

    Skipped unless the cache has grown by >= min_new entries since the last
    export — committing a multi-MB gz blob every 6-hour run would bloat git
    history, and the Actions cache already persists the DB between runs. The
    export is disaster insurance, refreshed at coarse intervals; if the Actions
    cache is evicted, at most the last < min_new decodes re-fetch from vPIC.

    force=True exports regardless of growth (still requires a non-empty
    cache) — used once when the payload schema-upgrade queue drains, so the
    committed backup doesn't keep pre-engine-field payloads for the month+ it
    takes steady-state arrivals to accumulate min_new rows."""
    import gzip
    from datetime import datetime, timezone
    total = vin_decode_count()
    if total == 0:
        return False
    if not force and path.exists():
        try:
            existing = json.loads(gzip.decompress(path.read_bytes()))
            prev = len([k for k in existing if not k.startswith("_")])
        except Exception:
            prev = 0
        if total - prev < min_new:
            return False
    payload = load_vin_decodes()
    payload["_exportedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    path.write_bytes(gzip.compress(
        json.dumps(payload, separators=(",", ":")).encode(), mtime=0))
    return True


def ids_listed_before(location: str, ids) -> set:
    """The subset of `ids` (car ids as the scan publishes them) that this
    location listed in any earlier scan, departed or not: cars coming back
    (a feed flipping between two lists, a partial read recovering), as
    opposed to ids the yard has never listed (a re-key, a source swap).
    Called only for a list-jump candidate (yard_freshness.py), so the
    unindexed vehicle_id lookup runs a handful of times a month at most."""
    ids = [str(i) for i in ids if str(i)]
    if not ids or not location:
        return set()
    conn = _connect()
    out: set = set()
    try:
        for k in range(0, len(ids), 500):
            chunk = ids[k:k + 500]
            q = (f"SELECT vehicle_id FROM vehicles WHERE location = ? "
                 f"AND vehicle_id IN ({','.join('?' * len(chunk))})")
            out.update(r[0] for r in conn.execute(q, (location, *chunk)))
    finally:
        conn.close()
    return out


def yard_departure_reliability(min_days: float = 0.5, max_days: float = 400.0,
                               flush_share: float = 0.4, stale_scans: int = 36) -> dict:
    """Per-yard verdict on whether departures can be read as cars leaving.

    Two feed signatures make a yard's lifespans meaningless (data-quality
    audit of the 64-day history, 2026-11-04):
      * flush — a feed that keeps gone cars listed and drops them in one go
        (Prestige Houston's frozen legacy list: 866 of 916 departures in one
        scan; Pick-n-Pull's index re-listing 360 stale cars at Dallas South on
        10-21 and purging 699 on 10-28). Every span in the flush is "time until
        the feed caught up", not time on the lot. Rule: the largest single-scan
        group of a yard's departures holds >= flush_share of them.
      * stale — a yard still listed whose feed has detected no departure in
        the last stale_scans scans (~6 days at 4 h; Pull-A-Part's weekly
        removal batches top out at 31). The feed has stopped removing cars.
    Returns {location: {"n": departures counted, "flush_share": float,
    "scans_since_departure": int, "reliable": bool, "reason": str}}."""
    conn = _connect()
    rows = conn.execute(
        """SELECT location, departed_at,
                  julianday(departed_at) - julianday(COALESCE(NULLIF(date_added, ''), first_seen))
           FROM vehicles WHERE departed_at IS NOT NULL AND location != ''"""
    ).fetchall()
    last_scan = (conn.execute("SELECT MAX(scraped_at) FROM scans").fetchone() or [None])[0]
    listed = {loc for (loc,) in conn.execute(
        "SELECT DISTINCT location FROM vehicles WHERE departed_at IS NULL AND last_seen = ?",
        (last_scan or "",))} if last_scan else set()
    scan_times = [r[0] for r in conn.execute("SELECT scraped_at FROM scans ORDER BY scraped_at")]
    conn.close()
    by_yard: dict[str, dict[str, int]] = {}
    for loc, dep, span in rows:
        if span is None or not (min_days <= span <= max_days):
            continue
        d = by_yard.setdefault(loc, {})
        d[dep] = d.get(dep, 0) + 1
    import bisect
    out: dict[str, dict] = {}
    for loc, deps in by_yard.items():
        n = sum(deps.values())
        top = max(deps.values())
        share = top / n if n else 0.0
        last_dep = max(deps)
        since = len(scan_times) - bisect.bisect_right(scan_times, last_dep)
        reason = ""
        if share >= flush_share:
            reason = f"{top} of {n} departures ({round(100 * share)}%) landed in one scan — feed flush, not cars leaving"
        elif loc in listed and since >= stale_scans:
            reason = f"no departure detected in the last {since} scans while still listed — feed has stopped removing cars"
        out[loc] = {"n": n, "flush_share": round(share, 3), "scans_since_departure": since,
                    "reliable": not reason, "reason": reason}
    return out


def lifespan_stats(min_days: float = 0.5, max_days: float = 400.0,
                   exclude: set | None = None) -> dict:
    """Average lot lifespan (days) of departed vehicles, grouped three ways:
    per yard, per chain (leading "Chain - City" location prefix), and global.

    Lifespan = departed_at - date_added (yard-reported arrival; falls back to
    first_seen when the feed gave no date). Absurd values are filtered — a
    negative or >400-day lifespan is a data glitch, not a signal. Returns
    {"yards": {loc: (avg, n)}, "chains": {chain: (avg, n)}, "global": (avg, n)}
    with counts so callers can enforce their own minimum-sample guard.
    `exclude` (locations from yard_departure_reliability) are left out of
    every aggregate — yard, chain and global — so a feed flush at one yard
    never leaks into its chain's or the national figure."""
    conn = _connect()
    rows = conn.execute(
        """SELECT location,
                  julianday(departed_at) - julianday(COALESCE(NULLIF(date_added, ''), first_seen))
           FROM vehicles
           WHERE departed_at IS NOT NULL AND location != ''"""
    ).fetchall()
    conn.close()
    yards: dict[str, list[float]] = {}
    chains: dict[str, list[float]] = {}
    all_spans: list[float] = []
    exclude = exclude or set()
    for loc, span in rows:
        if span is None or not (min_days <= span <= max_days) or loc in exclude:
            continue
        yards.setdefault(loc, []).append(span)
        chain = loc.split(" - ")[0].strip()
        if chain:
            chains.setdefault(chain, []).append(span)
        all_spans.append(span)
    agg = lambda spans: (sum(spans) / len(spans), len(spans))
    return {
        "yards": {k: agg(v) for k, v in yards.items()},
        "chains": {k: agg(v) for k, v in chains.items()},
        "global": agg(all_spans) if all_spans else (0.0, 0),
    }


def model_lifespan_stats(min_days: float = 0.5, max_days: float = 400.0,
                         normalize=None, exclude: set | None = None) -> dict:
    """Median lot lifespan (days) of departed vehicles by model, by yard+model,
    and by yard, plus global — the basis for "this model leaves fast here".

    Medians, not means: a few 300-day ghosts would drag a mean. Same lifespan
    definition and sanity window as lifespan_stats(). Returns
    {"models": {(make, model): (median, n)},
     "yard_models": {(location, make, model): (median, n)},
     "yards": {location: (median, n)}, "global": (median, n)}.

    `normalize(make, model, vin, year) -> (make, model)` is applied to every
    row before grouping. A vehicle's make/model are frozen at first insert,
    so rows written before a spelling merge (2026-10: 'FORD'/'Ford', 'Es300'/
    'ES 300', 'General Motors'/'Saturn') keep the old spelling forever; the
    caller passes the scraper's current canonicalizer so the stats collapse
    them (2026-11-04 audit: 55 split model keys in model_lifespan.json, all
    historical spellings). Rows the callback empties are skipped.
    `exclude`: locations (yard_departure_reliability verdicts) left out of
    every aggregate, national model medians included."""
    conn = _connect()
    rows = conn.execute(
        """SELECT location, make, model, vin, year,
                  julianday(departed_at) - julianday(COALESCE(NULLIF(date_added, ''), first_seen))
           FROM vehicles
           WHERE departed_at IS NOT NULL AND location != ''
             AND COALESCE(make, '') != '' AND COALESCE(model, '') != ''"""
    ).fetchall()
    conn.close()
    models: dict[tuple, list[float]] = {}
    yard_models: dict[tuple, list[float]] = {}
    yards: dict[str, list[float]] = {}
    all_spans: list[float] = []
    exclude = exclude or set()
    for loc, mk, md, vin, year, span in rows:
        if span is None or not (min_days <= span <= max_days) or loc in exclude:
            continue
        if normalize is not None:
            mk, md = normalize(mk, md, vin or "", year or 0)
            if not mk or not md:
                continue
        models.setdefault((mk, md), []).append(span)
        yard_models.setdefault((loc, mk, md), []).append(span)
        yards.setdefault(loc, []).append(span)
        all_spans.append(span)

    def med(v: list[float]) -> tuple[float, int]:
        v = sorted(v)
        n = len(v)
        return ((v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2), n)

    return {
        "models": {k: med(v) for k, v in models.items()},
        "yard_models": {k: med(v) for k, v in yard_models.items()},
        "yards": {k: med(v) for k, v in yards.items()},
        "global": med(all_spans) if all_spans else (0.0, 0),
    }


def arrival_history(first_seen_from: str, scan_group_floor: int = 40) -> dict:
    """Raw material for the arrivals history (junkyard_scraper
    _write_arrivals_json, docs/data/arrivals/). Three reads of `vehicles`:

      rows         [(location, make, model, vin, year, date_added, first_seen)]
                   for every car first seen at or after `first_seen_from`
                   (an ISO string; the caller passes the window start minus
                   one day, the earliest first_seen whose car can still land
                   in the window), location non-empty.
      first_scan   {location: earliest first_seen of any car there}: the
                   first scan that ever saw the yard (coverage starts the day
                   after it).
      scan_groups  {(location, first_seen): (n, listed)} for every scan that
                   first saw MORE than `scan_group_floor` cars at one yard
                   (a flush candidate): n = those cars, listed = the yard's
                   list right after that scan (cars first seen at or before
                   it and not departed by then). Smaller groups cannot be a
                   flush under max(floor, share x list), so they are not
                   sized.

    `departed_at` is cleared when a car reappears, so `listed` is the list as
    the DB knows it today; for a yard that flips between lists it can count a
    car that was briefly gone. Read-only."""
    conn = _connect()
    try:
        rows = conn.execute(
            """SELECT location, make, model, vin, year, date_added, first_seen
               FROM vehicles
               WHERE first_seen >= ? AND COALESCE(location, '') != ''""",
            (first_seen_from,)).fetchall()
        first_scan = {loc: fs for loc, fs in conn.execute(
            """SELECT location, MIN(first_seen) FROM vehicles
               WHERE COALESCE(location, '') != '' GROUP BY location""")}
        counts: dict[tuple, int] = {}
        for r in rows:
            k = (r[0], r[6])
            counts[k] = counts.get(k, 0) + 1
        big = {k: n for k, n in counts.items() if n > scan_group_floor}
        scan_groups: dict[tuple, tuple[int, int]] = {}
        locs = sorted({k[0] for k in big})
        if locs:
            by_loc: dict[str, list[tuple[str, str | None]]] = {}
            for k in range(0, len(locs), 500):
                chunk = locs[k:k + 500]
                q = (f"SELECT location, first_seen, departed_at FROM vehicles "
                     f"WHERE location IN ({','.join('?' * len(chunk))})")
                for loc, fs, dep in conn.execute(q, chunk):
                    by_loc.setdefault(loc, []).append((fs, dep))
            for (loc, t), n in big.items():
                listed = sum(1 for fs, dep in by_loc.get(loc, ())
                             if fs <= t and (dep is None or dep > t))
                scan_groups[(loc, t)] = (n, listed)
    finally:
        conn.close()
    return {"rows": rows, "first_scan": first_scan, "scan_groups": scan_groups}


def first_sightings(since: str) -> dict:
    """What the alerts need to know a car that is new to us, whatever date its
    yard gives it (push_inventory.py):
      ids          {vehicle id: first_seen} for every car first seen at or
                   after `since` (ISO)
      first_scan, scan_groups   as in arrival_history()
    Read-only; all empty while there is no history file (a laptop, a test)."""
    if not DB_FILE.exists():
        return {"ids": {}, "first_scan": {}, "scan_groups": {}}
    hist = arrival_history(since)
    conn = _connect()
    try:
        ids = dict(conn.execute("SELECT vehicle_id, first_seen FROM vehicles WHERE first_seen >= ?", (since,)))
    finally:
        conn.close()
    return {"ids": ids, "first_scan": hist["first_scan"], "scan_groups": hist["scan_groups"]}


def summary() -> str:
    """Quick human-readable DB status."""
    conn = _connect()
    cur = conn.cursor()
    n_all = cur.execute("SELECT COUNT(*) FROM vehicles").fetchone()[0]
    n_active = cur.execute("SELECT COUNT(*) FROM vehicles WHERE departed_at IS NULL").fetchone()[0]
    n_scans = cur.execute("SELECT COUNT(*) FROM scans").fetchone()[0]
    last = cur.execute("SELECT scraped_at FROM scans ORDER BY id DESC LIMIT 1").fetchone()
    conn.close()
    return (f"{n_all} vehicles tracked ({n_active} currently in yard, "
            f"{n_all - n_active} departed) across {n_scans} scan(s); "
            f"last scan {last[0] if last else 'never'}")


def load_pns_photo_checks() -> dict:
    """{photo_key: (status, checked_at)} for every Pull-N-Save photo check."""
    conn = _connect()
    rows = conn.execute("SELECT photo_key, status, checked_at FROM pns_photo_checks").fetchall()
    conn.close()
    return {k: (st, at) for k, st, at in rows}


def store_pns_photo_checks(results: dict, checked_at: str) -> int:
    """Upsert {photo_key: 'photo'|'none'}. A 'photo' is never downgraded."""
    if not results:
        return 0
    conn = _connect()
    cur = conn.cursor()
    n = 0
    for key, status in results.items():
        if not key or status not in ("photo", "none"):
            continue
        cur.execute(
            "INSERT INTO pns_photo_checks (photo_key, status, checked_at) VALUES (?,?,?) "
            "ON CONFLICT(photo_key) DO UPDATE SET status = excluded.status, "
            "checked_at = excluded.checked_at WHERE pns_photo_checks.status != 'photo'",
            (key, status, checked_at))
        n += cur.rowcount
    conn.commit()
    conn.close()
    return n


def store_reader_rows(name: str, rows: list, saved_at: str) -> None:
    """Keep one yard's rows from a full read (replaces the earlier ones)."""
    import zlib
    conn = _connect()
    conn.execute("INSERT INTO reader_rows (name, saved_at, body) VALUES (?,?,?) "
                 "ON CONFLICT(name) DO UPDATE SET saved_at = excluded.saved_at, body = excluded.body",
                 (name, saved_at, zlib.compress(json.dumps(rows, separators=(",", ":")).encode())))
    conn.commit()
    conn.close()


def load_reader_rows(prefix: str) -> dict:
    """{name: (saved_at, rows)} for every kept read whose name starts with prefix."""
    import zlib
    conn = _connect()
    got = conn.execute("SELECT name, saved_at, body FROM reader_rows WHERE name LIKE ? ESCAPE '\\'",
                       (prefix.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%",)).fetchall()
    conn.close()
    out = {}
    for name, at, body in got:
        try:
            out[name] = (at, json.loads(zlib.decompress(body)))
        except (ValueError, zlib.error):
            continue   # an unreadable row is the same as none kept
    return out


def load_photo_lookups(source: str) -> dict:
    """{car_key: (status, url, checked_at)} for one source."""
    conn = _connect()
    rows = conn.execute("SELECT car_key, status, url, checked_at FROM photo_lookups WHERE source = ?",
                        (source,)).fetchall()
    conn.close()
    return {k: (st, u, at) for k, st, u, at in rows}


def store_photo_lookups(source: str, results: dict, checked_at: str) -> int:
    """Upsert {car_key: (status, url)}; a 'photo' row is never downgraded."""
    if not results:
        return 0
    conn = _connect()
    cur = conn.cursor()
    n = 0
    for key, (status, url) in results.items():
        if not key or status not in ("photo", "none"):
            continue
        cur.execute(
            "INSERT INTO photo_lookups (source, car_key, status, url, checked_at) VALUES (?,?,?,?,?) "
            "ON CONFLICT(source, car_key) DO UPDATE SET status = excluded.status, url = excluded.url, "
            "checked_at = excluded.checked_at WHERE photo_lookups.status != 'photo'",
            (source, key, status, url or "", checked_at))
        n += cur.rowcount
    conn.commit()
    conn.close()
    return n
