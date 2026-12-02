#!/usr/bin/env python3
"""Ario live reader when the feed rate-limits (2026-12-02). From about 11-26
the feed answered 429 after the first eight or so yards of a scan; the reader
spent three 30 s retries on every yard left, and the same ~30 yards (last in
the list) went unread for days. Now it asks the oldest read first, stops
after ARIO_STOP_AFTER refused yards, reuses a full read under
ARIO_KEEP_MAX_HOURS old for a yard not asked, and skips the VIN look-ups in a
refused scan. Offline.
Run:  python3 scraper/test_ario_stop.py"""
import sys
import tempfile
from datetime import timedelta, datetime, timezone
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import db  # noqa: E402
import junkyard_scraper as js  # noqa: E402

TMP = Path(tempfile.mkdtemp())
db.DB_FILE = TMP / "h.db"
T0 = datetime(2026, 12, 2, 12, 0, tzinfo=timezone.utc)

fails = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)


YARDS = [{"name": f"Yard {c}", "slug": f"slug-{c}", "code": c} for c in "abcdef"]
CHAINS = {"t": {"yards": YARDS}}


def run(now, allow, vin_calls):
    """One scan: the feed answers `allow` yard reads, then refuses (429)."""
    asked = []

    def yard_items(session, slug, truncated=None):
        asked.append(slug)
        if len(asked) <= allow:
            js._ARIO_RATE["last_429"] = False
            return [{"id": slug, "at": now.isoformat()}]
        js._ARIO_RATE["last_429"] = js._ARIO_RATE["seen_429"] = True
        truncated.append("search-inventory failed at offset 0")
        return []

    def to_vehicles(items, *, yard, source, id_prefix, vin_map):
        return [{"id": id_prefix + str(it["id"]), "vin": "", "_location": yard["name"],
                 "_read": it["at"]} for it in items]

    def backfill(session, vehicles, cap, missed):
        vin_calls.append(cap)
        return {}, []

    with mock.patch.object(js, "ARIO_CHAINS", CHAINS), \
         mock.patch.object(js, "_ario_live_yard_items", yard_items), \
         mock.patch.object(js, "_ario_live_items_to_vehicles", to_vehicles), \
         mock.patch.object(js, "_ario_vin_backfill", backfill), \
         mock.patch.object(js, "_indep_cache_raw", lambda *a, **k: None), \
         mock.patch.object(db, "load_ario_vins", lambda: {"seed": "x"}), \
         mock.patch.object(db, "load_ario_vin_misses", lambda since: set()):
        out = js.fetch_ario_inventory(now=now)
    return asked, out


# Pure planner.
kept = {"ario:t/a": ((T0 - timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ"), []),
        "ario:t/b": ((T0 - timedelta(hours=20)).strftime("%Y-%m-%dT%H:%M:%SZ"), [])}
plan = js._ario_plan(["ario:t/a", "ario:t/b", "ario:t/c"], kept, T0)
check("never-read first, then oldest read", plan == ["ario:t/c", "ario:t/b", "ario:t/a"], plan)
check("kept read under the limit is usable", js._ario_kept_usable(kept, "ario:t/b", T0) == [])
check("kept read over the limit is not",
      js._ario_kept_usable(kept, "ario:t/b", T0 + timedelta(hours=js.ARIO_KEEP_MAX_HOURS)) is None)

# Scan 1: nothing kept; the feed answers 3 yards, then refuses.
vin_calls = []
asked, out = run(T0, 3, vin_calls)
check("scan 1: stops after ARIO_STOP_AFTER refused yards",
      len(asked) == 3 + js.ARIO_STOP_AFTER, asked)
check("scan 1: only the yards read are published (nothing kept yet)",
      sorted({v["_location"] for v in out}) == ["Yard a", "Yard b", "Yard c"], out)
check("scan 1: VIN look-ups skipped after a refusal", vin_calls == [], vin_calls)

# Scan 2, 4 h later: the yards never read are asked first.
vin_calls = []
asked2, out2 = run(T0 + timedelta(hours=4), 3, vin_calls)
check("scan 2: the unread yards come first", asked2[:3] == ["slug-d", "slug-e", "slug-f"], asked2)
check("scan 2: every yard published (3 read, 3 reused)",
      sorted({v["_location"] for v in out2}) == [f"Yard {c}" for c in "abcdef"], out2)
reused = {v["_location"]: v["_read"] for v in out2}
check("scan 2: reused yards carry their earlier read",
      reused["Yard a"] == T0.isoformat() and reused["Yard d"] == (T0 + timedelta(hours=4)).isoformat(), reused)

# Scan 3, much later: kept reads are too old to reuse; a full answer.
vin_calls = []
later = T0 + timedelta(hours=4 + js.ARIO_KEEP_MAX_HOURS + 1)
asked3, out3 = run(later, 99, vin_calls)
check("scan 3: no refusal, every yard asked once", sorted(asked3) == [f"slug-{c}" for c in "abcdef"], asked3)
check("scan 3: VIN look-ups run, capped at 300", vin_calls == [300], vin_calls)

# Scan 4: refused from the first yard, kept reads too old: nothing invented.
vin_calls = []
asked4, out4 = run(later + timedelta(hours=js.ARIO_KEEP_MAX_HOURS + 1), 0, vin_calls)
check("scan 4: two refusals then no more asking", len(asked4) == js.ARIO_STOP_AFTER, asked4)
check("scan 4: nothing published (last published copies stand)", out4 == [], out4)

print(f"{len(fails)} FAILED" if fails else "all ok")
sys.exit(1 if fails else 0)
