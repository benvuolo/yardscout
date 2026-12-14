#!/usr/bin/env python3
"""Stale-keep gives up STALE_KEEP_MAX_HOURS after a yard's last good read,
not after N scans with an unchanged list (2026-12-14, Data's item 9, assigned
by the hub to the yards session). Route 34's list was unchanged for 43 scans
while it was read fine 4 h earlier; the old scan-count cap dropped it from 7
of 22 publishes.
Runs the scan's own save order over fake scans 4 h apart:
apply_stale_keep -> _apply_yard_list_freshness -> LIVE_FILE -> _update_yard_health.
Run:  python3 scraper/test_stale_keep_age.py   (offline)"""
import contextlib
import io
import json
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

fails = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)


FIELDS = ["id", "vin", "year", "make", "model", "row", "dateAdded", "yard", "partSet", "maxValue", "premium"]
YF = ["location", "city", "state", "lat", "lng", "avgLifespanDays", "lifespanBasis"]
NAMES = ["Steady", "Route34", "Dead", "Collapse", "Retired"]
YARDS = [[n, n, "NY", 42.0 + i, -76.0, 60, "yard"] for i, n in enumerate(NAMES)]
SIZE = {"Steady": 100, "Route34": 342, "Dead": 200, "Collapse": 1128, "Retired": 80}
T0 = datetime(2026, 12, 1, 0, 0, tzinfo=timezone.utc)


def iso(d):
    return d.strftime("%Y-%m-%dT%H:%M:%SZ")


def rows_for(name, n=None, scan=0):
    yi = NAMES.index(name)
    k = SIZE[name] if n is None else n
    # Steady's list moves every scan (one car in, one out); the others never change.
    base = scan if name == "Steady" else 0
    return [[f"{name}-{base + i}", "", 2005, "Ford", "Focus", "1", "2026-11-20", yi, -1, 0, 0]
            for i in range(k)]


def payload(at, fetched):
    vs = []
    for name, rows in fetched.items():
        vs += rows
    return {"schemaVersion": 2, "scrapedAt": at, "fields": FIELDS, "yardFields": list(YF),
            "yards": [list(y) for y in YARDS], "vehicles": vs, "partSets": [], "vpic": {}}


def scan(i, fetched):
    """One scan's save step, as the scan runs it; returns (payload, health, log)."""
    at = iso(T0 + timedelta(hours=4 * i))
    p = payload(at, fetched)
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        js.apply_stale_keep(p, {})
        js._apply_yard_list_freshness(p)
        js.LIVE_FILE.write_text(json.dumps(p, separators=(",", ":")))
        js._update_yard_health(p)
    h = json.loads(js.YARD_HEALTH_FILE.read_text())["yards"]
    return p, h, err.getvalue()


def counts(p):
    names = [y[0] for y in p["yards"]]
    c = {}
    for r in p["vehicles"]:
        c[names[r[7]]] = c.get(names[r[7]], 0) + 1
    return c


real = (js.DATA_DIR, js.LIVE_FILE, js.YARD_HEALTH_FILE, js.EXTRAS_FILE, dict(js.RETIRED_YARDS))
with tempfile.TemporaryDirectory() as td:
    td = Path(td)
    js.DATA_DIR, js.LIVE_FILE, js.YARD_HEALTH_FILE = td, td / "inventory_live.json", td / "yard_health.json"
    js.EXTRAS_FILE = td / "vehicle_extras.json"
    js._CARRIED_YARDS.clear()
    try:
        check("the cap is 120 h", js.STALE_KEEP_MAX_HOURS == 120)
        # Scans 0..35: everything read fine (Route 34's list never changes).
        for i in range(36):
            p, h, log = scan(i, {n: rows_for(n, scan=i) for n in NAMES})
        check("after 36 good scans Route34's list has been unchanged > 30 scans",
              h["Route34"]["unchangedScans"] >= 30, h["Route34"])
        check("a yard read this scan has no listReadAt in health (read = this scan)",
              "listReadAt" not in h["Route34"], h["Route34"])
        last_good = iso(T0 + timedelta(hours=4 * 35))

        # Scan 36: Route34 fails once (0 cars), Dead stops answering for good,
        # Collapse returns 114 of 1,128 from now on (Ewe Pullet, 11-30).
        js.RETIRED_YARDS["Retired"] = "test: closed"
        fetched = {"Steady": rows_for("Steady", scan=36), "Route34": [], "Dead": [],
                   "Collapse": rows_for("Collapse", 114), "Retired": []}
        p, h, log = scan(36, fetched)
        c = counts(p)
        check("Route 34's case: unchanged list, one failed read 4 h after a good one -> carried",
              c.get("Route34") == 342 and "Route34" in js._CARRIED_YARDS, (c.get("Route34"), log))
        check("...where the old scan-count cap would have dropped it (unchangedScans >= 30)",
              h["Route34"]["unchangedScans"] >= js.STALE_KEEP_MAX_SCANS)
        check("a failing and a collapsed yard are carried on their first bad scan",
              c.get("Dead") == 200 and c.get("Collapse") == 1128, c)
        check("retired yards are still never carried", c.get("Retired", 0) == 0, c)
        check("carried yards keep the last full read as listReadAt",
              h["Dead"].get("listReadAt") == last_good and h["Collapse"].get("listReadAt") == last_good,
              (h["Dead"].get("listReadAt"), h["Collapse"].get("listReadAt")))

        # Route34 reads again at scan 37; Dead and Collapse keep failing.
        gave_up = {}
        for i in range(37, 70):
            fetched = {"Steady": rows_for("Steady", scan=i), "Route34": rows_for("Route34"),
                       "Dead": [], "Collapse": rows_for("Collapse", 114), "Retired": []}
            p, h, log = scan(i, fetched)
            c = counts(p)
            for n in ("Dead", "Collapse"):
                if n not in gave_up and c.get(n) != SIZE[n]:
                    gave_up[n] = (i, log)
                if n not in gave_up:
                    assert h[n].get("listReadAt") == last_good, (i, n, h[n])
        check("listReadAt stays at the last full read through every carried scan", True)
        # last good read at scan 35; 120 h = 30 scans -> scan 65 is the first at >= 120 h.
        check("a yard that stopped answering drops on the first scan at 120 h (scan 65)",
              gave_up.get("Dead", (None,))[0] == 65, gave_up.get("Dead", (None,))[0])
        check("a collapsed-but-nonzero fetch also drops at 120 h, never carried forever",
              gave_up.get("Collapse", (None,))[0] == 65, gave_up.get("Collapse", (None,))[0])
        glog = gave_up.get("Dead", (0, ""))[1]
        check("the GIVING UP line says the hours and when it was last read",
              "GIVING UP: Dead — not read for 120 h" in glog and f"last good read {last_good}" in glog, glog)
        check("Route34 read fine again: not carried, list published as fetched",
              c.get("Route34") == 342 and "Route34" not in js._CARRIED_YARDS)
    finally:
        js.DATA_DIR, js.LIVE_FILE, js.YARD_HEALTH_FILE, js.EXTRAS_FILE = real[:4]
        js.RETIRED_YARDS.clear()
        js.RETIRED_YARDS.update(real[4])

# Last-read rule on its own.
lr = js._stale_keep_last_read
check("listReadAt present -> it", lr({"listReadAt": "2026-12-14T03:56:58Z"}, "2026-12-14T07:23:00Z") == "2026-12-14T03:56:58Z")
check("absent, read last scan -> the previous publish's scrapedAt",
      lr({"unchangedScans": 43}, "2026-12-14T07:23:00Z") == "2026-12-14T07:23:00Z")
check("absent and carried or missing -> unknown (old scan cap applies)",
      lr({"carried": True}, "x") is None and lr({"missingScans": 2}, "x") is None)
check("hours measured between two scan times, not the wall clock",
      js._hours_between("2026-12-14T03:56:58Z", "2026-12-19T03:56:58Z") == 120.0)
check("a time without a zone against one with a zone -> unknown, never an error (hub, 12-14)",
      js._hours_between("2026-12-14T03:56:58", "2026-12-19T03:56:58Z") is None
      and js._hours_between("garbage", "2026-12-19T03:56:58Z") is None)

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
