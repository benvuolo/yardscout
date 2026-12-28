#!/usr/bin/env python3
"""Offline tests for which cars ride along to the alert server
(push_inventory.build_arrivals, 2026-12-28).

Until then a yard's own set-out date decided alone. 18 yards publish none, so
their cars never rang for anyone; cars a yard listed late, or that came with a
yard's return after an outage, never rang either; and with more than 4,000 cars
dated in the window the same older-dated ones were left out in every scan.

Real history code (db.py) on a scratch database, a made-up lot, no network.
Run: python3 scraper/test_new_to_us.py
"""
import contextlib
import io
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import db  # noqa: E402
import junkyard_scraper as js  # noqa: E402
import push_inventory as pi  # noqa: E402

fails = 0


def check(name, ok, got=""):
    global fails
    print(f"{'PASS' if ok else 'FAIL'}  {name}{'' if ok else ' -- got ' + str(got)}")
    fails += not ok


NOW = datetime.now(timezone.utc).replace(microsecond=0)
stamp = lambda days: (NOW - timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")
day = lambda days: (NOW - timedelta(days=days)).strftime("%Y-%m-%d")
FIELDS = ["location", "city", "state", "lat", "lng", "listChangedAt", "listState", "listReadAt", "listFlushAt"]
YARDS = ["Dated - A", "Undated - B", "Back - C", "Fresh - D", "Rekey - E", "Frozen - F", "Flush - G"]


def payload(cars):
    """cars: [(id, yard name, set-out date or '')]"""
    rows = [[y, "Town", "UT", 40.0, -111.0, stamp(0), "frozen" if y == "Frozen - F" else "", stamp(0),
             stamp(0) if y == "Flush - G" else None] for y in YARDS]
    return {"schemaVersion": 2, "scrapedAt": stamp(0), "yardFields": FIELDS, "yards": rows, "vpic": {},
            "vehicles": [[i, "", 2004, "Toyota", "Tacoma", "7", d, YARDS.index(y), -1, 0, 0] for i, y, d in cars]}


def scan(cars, at):
    """One scan as the scraper records it."""
    db.record_scan([{"id": i, "location": y, "dateAdded": d, "year": 2004, "make": "Toyota", "model": "Tacoma"} for i, y, d in cars], at)


def ringing(p, s):
    out = {}
    for a in pi.build_arrivals(p, None, None, s):
        out.setdefault(a["location"], set()).add(a["id"])
    return out


with tempfile.TemporaryDirectory() as td:
    db.DB_FILE = Path(td) / "history.db"
    check("no history file: nothing known, no error", pi.load_sightings() == {"ids": {}, "first_scan": {}, "scan_groups": {}})

    base = [(f"a{i}", "Dated - A", day(20)) for i in range(60)] + [(f"b{i}", "Undated - B", "") for i in range(60)] \
        + [(f"c{i}", "Back - C", day(20)) for i in range(60)] + [(f"e{i}", "Rekey - E", "") for i in range(100)] \
        + [(f"f{i}", "Frozen - F", "") for i in range(60)] + [(f"g{i}", "Flush - G", "") for i in range(60)]
    scan(base, stamp(12))
    mid = [("b-two-days-ago", "Undated - B", "")]
    scan(base + mid, stamp(2))
    kept = [c for c in base if c[1] != "Rekey - E"]
    new = [("a-today", "Dated - A", day(0)), ("b-now", "Undated - B", ""),
           ("c-5", "Back - C", day(5)), ("c-9", "Back - C", day(9)), ("c-relist", "Back - C", day(12)),
           ("d-today", "Fresh - D", day(0)), ("d-5", "Fresh - D", day(5)), ("d-none", "Fresh - D", ""),
           ("f-now", "Frozen - F", ""), ("g-now", "Flush - G", "")] + [(f"new-e{i}", "Rekey - E", "") for i in range(100)]
    lot = kept + mid + new
    scan(lot, stamp(0))
    P, S = payload(lot), pi.load_sightings()
    r = ringing(P, S)
    check("a car set out today rings, one that has stood there for weeks does not", r.get("Dated - A") == {"a-today"}, r.get("Dated - A"))
    check("a yard without dates: its new cars ring (this scan's and those of the last three days), the rest does not",
          r.get("Undated - B") == {"b-now", "b-two-days-ago"}, r.get("Undated - B"))
    check("a yard that was out for days: cars set out 5 and 9 days ago ring, one from 12 days ago is an old car listed again",
          r.get("Back - C") == {"c-5", "c-9"}, r.get("Back - C"))
    check("the scan that first reads a yard: only what its dates call new, as before", r.get("Fresh - D") == {"d-today"}, r.get("Fresh - D"))
    check("a yard that renames its whole list: none", "Rekey - E" not in r, r.get("Rekey - E"))
    check("a frozen list: none", "Frozen - F" not in r, r.get("Frozen - F"))
    check("a car that came with a list's sudden jump: none", "Flush - G" not in r, r.get("Flush - G"))
    none = [a for a in pi.build_arrivals(P, None, None, S) if a["id"] == "b-now"][0]
    check("a car without a date says so, it gets no made-up one", none["dateAdded"] == "", none)
    old = ringing(P, None)
    check("without the history: the yards' dates alone, as before", old == {"Dated - A": {"a-today"}, "Fresh - D": {"d-today"}}, old)

    # A yard's own date still counts by itself: a car we have known for long that is dated yesterday.
    redated = payload(kept + [("a-again", "Dated - A", day(1))])
    check("dated inside the window but known for longer: rings as before", ringing(redated, S) == {"Dated - A": {"a-again"}}, ringing(redated, S))

    # More than the server takes at once.
    cap, pi.MAX_ARRIVALS = pi.MAX_ARRIVALS, 50
    seen = [(f"known{i}", "Dated - A", day(0)) for i in range(70)]
    late = [(f"late{i}", "Dated - A", day(2)) for i in range(5)] + [("undated", "Undated - B", "")]
    db.DB_FILE = Path(td) / "cap.db"
    scan(base, stamp(12)); scan(base + seen, stamp(1)); scan(base + seen + late, stamp(0))
    P, S = payload(base + seen + late), pi.load_sightings()
    log = io.StringIO()
    with contextlib.redirect_stdout(log):
        a = pi.build_arrivals(P, None, None, S)
    names = {c[0] for c in late}
    check("over the limit: every car this scan saw first is in, whatever its date", len(a) == 50 and names <= {x["id"] for x in a}, len(a))
    check("...the log says how many were left out", "76 new cars in the window, the server takes 50: left out 26" in log.getvalue(), log.getvalue())
    dates = [x["dateAdded"] for x in a]
    check("...and the list keeps its order, newest date first", dates == sorted(dates, reverse=True))
    with contextlib.redirect_stdout(io.StringIO()):
        b = {x["id"] for x in pi.build_arrivals(P)}
    check("(by the dates alone those cars were left out)", not names & b, names & b)
    err = io.StringIO()
    pi.MAX_ARRIVALS = 3
    with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
        pi.build_arrivals(P, None, None, S)
    check("one scan with more new cars than the limit is said out loud", "WARN some of them are new in this very scan" in err.getvalue(), err.getvalue())
    pi.MAX_ARRIVALS = cap

    db.DB_FILE = Path(td) / "broken.db"
    db.DB_FILE.write_text("not a database, just some text that is long enough to look like a file" * 20)
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        s = pi.load_sightings()
    check("a history that cannot be read: a warning, and the dates alone", s == {} and "WARN no scan history" in err.getvalue(), (s, err.getvalue()))

# The rule is the forecast's (docs/data/arrivals): what it counts as landed can ring.
check("same limits as the forecast", (pi.LATE_DAYS, pi.LATE_FLUSH_MIN, pi.LATE_FLUSH_SHARE) == (js.ARRIVALS_RELIST_DAYS, js.ARRIVALS_FLUSH_MIN, js.ARRIVALS_FLUSH_SHARE))
fs, odd = stamp(0), []
for d in [day(k) for k in range(-3, 16)] + ["", None, "soon", "2026-13-40"]:
    if pi.new_to_us("Y", d, fs, {}) != (js._arrival_day(d, fs) is not None):
        odd.append(d)
check("same answer for every date from 3 days ahead to 15 days back, none, and nonsense", not odd, odd)
flush = [(n, listed) for n in (1, 40, 41, 100, 351) for listed in (50, 100, 200, 1000)
         if pi.new_to_us("Y", "", fs, {"scan_groups": {("Y", fs): (n, listed)}}) == (n > max(js.ARRIVALS_FLUSH_MIN, js.ARRIVALS_FLUSH_SHARE * listed))]
check("same line between new cars and a list that changed at once", not flush, flush)

print("\nALL PASS" if not fails else f"\n{fails} FAILURE(S)")
sys.exit(1 if fails else 0)
