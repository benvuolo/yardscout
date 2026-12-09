#!/usr/bin/env python3
"""Chain renames between two scans (hub, 2026-12-09): the scan counts, per
chain, the cars read fresh whose make/model differ from the previous publish
(same yard, same id) and writes chains over the bar into yard_health.json
"renames" for the daily ops email. Pick-n-Pull's catalog renamed 3,983 of
42,480 cars on 12-08 and nothing said so until watches stopped matching.
Run:  python3 scraper/test_chain_renames.py   (offline)"""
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
YARDS = [["Big Chain - A", "A", "CA", 37.0, -121.0, 60, "yard"],
         ["Big Chain - B", "B", "CA", 37.1, -121.1, 60, "yard"],
         ["Small Chain - C", "C", "TX", 30.0, -97.0, 60, "yard"],
         ["Solo Yard", "D", "TX", 30.1, -97.1, 60, "yard"]]


def row(i, yard, make, model):
    return [f"{yard}-{i}", "", 2005, make, model, "1", "2026-12-01", yard, -1, 0, 0]


def payload(rows, at, yards=YARDS):
    return {"schemaVersion": 2, "scrapedAt": at, "fields": FIELDS, "yardFields": list(YF),
            "yards": [list(y) for y in yards], "vehicles": rows, "partSets": [], "vpic": {}}


# ---- the pure count ----------------------------------------------------------
prev_rows = ([row(i, 0, "Subaru", "Outback") for i in range(300)]
             + [row(i, 1, "Chevrolet", "S-10") for i in range(300)]
             + [row(i, 2, "Honda", "Civic") for i in range(200)]
             + [row(i, 3, "Ford", "Ranger") for i in range(5000)])
new_rows = ([row(i, 0, "Subaru", "Legacy") for i in range(150)] + [row(i, 0, "Subaru", "Outback") for i in range(150, 300)]
            + [row(i, 1, "Chevrolet", "S TRUCK") for i in range(40)] + [row(i, 1, "Chevrolet", "S-10") for i in range(40, 300)]
            + [row(i, 1, "Dodge", "Ram 1500") for i in range(1000, 1300)]        # new ids: not renames
            # 50 of 200 (25%): under the 100-car bar
            + [row(i, 2, "Honda", "Civic Hybrid") for i in range(50)] + [row(i, 2, "Honda", "Civic") for i in range(50, 200)]
            # 120 of 5,000 (2.4%) but one yard; 99 would be under the bar
            + [row(i, 3, "Ford", "RANGER") for i in range(120)] + [row(i, 3, "Ford", "Ranger") for i in range(120, 5000)])
ev = {e["chain"]: e for e in js._chain_renames(payload(prev_rows, "2026-12-08T18:25:02Z"),
                                               payload(new_rows, "2026-12-08T22:26:04Z"))}
check("a chain is summed over its yards (Big Chain: 190 of 600)",
      ev.get("Big Chain", {}).get("renamed") == 190 and ev["Big Chain"]["inBoth"] == 600, ev.get("Big Chain"))
check("examples: biggest first, the make shown once when it did not change",
      ev["Big Chain"]["examples"][:2] == [["Subaru Outback", "Legacy", 150], ["Chevrolet S-10", "S TRUCK", 40]],
      ev["Big Chain"]["examples"])
check("new ids are arrivals, not renames", ev["Big Chain"]["inBoth"] == 600)
check("under 100 cars: not listed (Small Chain 50 of 200)", "Small Chain" not in ev)
check("a one-yard business is its own chain; casing counts as a rename (RANGER)",
      ev.get("Solo Yard", {}).get("renamed") == 120, ev.get("Solo Yard"))
big = [row(i, 3, "Ford", "Ranger") for i in range(20000)]
big2 = [row(i, 3, "Ford", "RANGER") for i in range(150)] + big[150:]
check("under 1% of the chain: not listed (150 of 20,000)",
      js._chain_renames(payload(big, "a"), payload(big2, "b")) == [])
mk = [row(i, 0, "Ram", "1500") for i in range(200)]
mk2 = [row(i, 0, "Dodge", "Ram 1500") for i in range(200)]
check("a make change is shown with both makes",
      js._chain_renames(payload(mk, "a"), payload(mk2, "b"))[0]["examples"][0] == ["Ram 1500", "Dodge Ram 1500", 200])
moved = [[r[0], r[1], r[2], r[3], "Legacy", r[5], r[6], 1, r[8], r[9], r[10]] for r in prev_rows[:300]]
check("the same id under another yard is not compared (yard renames are their own check)",
      js._chain_renames(payload(prev_rows, "a"), payload(moved, "b")) == [])
check("a payload without the fields: nothing, no crash", js._chain_renames({"fields": ["id"]}, payload(new_rows, "b")) == [])

# ---- through the scan's save step (apply_stale_keep -> _update_yard_health) --
now = datetime.now(timezone.utc).replace(microsecond=0)
iso = lambda d: d.strftime("%Y-%m-%dT%H:%M:%SZ")  # noqa: E731
with tempfile.TemporaryDirectory() as td:
    td = Path(td)
    js.DATA_DIR, js.LIVE_FILE, js.YARD_HEALTH_FILE = td, td / "inventory_live.json", td / "yard_health.json"
    js.EXTRAS_FILE = td / "vehicle_extras.json"
    js._CARRIED_YARDS.clear()
    t0, t1, t2 = iso(now - timedelta(hours=8)), iso(now - timedelta(hours=4)), iso(now)
    js.LIVE_FILE.write_text(json.dumps(payload(prev_rows, t0)))
    # previous yard_health.json from before this check: no namingSha
    js.YARD_HEALTH_FILE.write_text(json.dumps({"schemaVersion": 1, "scrapedAt": t0, "yards": {}}))
    p1 = payload([list(r) for r in new_rows], t1)
    js.apply_stale_keep(p1, {})
    js._update_yard_health(p1)
    h1 = json.loads(js.YARD_HEALTH_FILE.read_text())
    r1 = {e["chain"]: e for e in h1.get("renames", [])}
    check("scan: the renames land in yard_health.json with the scan time",
          set(r1) == {"Big Chain", "Solo Yard"} and r1["Big Chain"]["at"] == t1, h1.get("renames"))
    check("scan: no namingSha in the previous file -> marked ours (the scan that ships this check)",
          r1["Big Chain"]["ours"] is True)
    check("scan: namingSha written", h1.get("namingSha") == js._naming_sha() and len(h1["namingSha"]) == 12)
    check("scan: per-yard entries untouched", set(h1["yards"]) >= {"Big Chain - A", "Solo Yard"})

    # next scan: same naming code, an outside rename at the small chain, the
    # previous event kept (4 h old), a 40 h old event dropped
    old_event = {"chain": "Old Chain", "at": iso(now - timedelta(hours=40)), "renamed": 500, "inBoth": 9000,
                 "ours": False, "examples": []}
    h1["renames"] = h1["renames"] + [old_event]
    js.YARD_HEALTH_FILE.write_text(json.dumps(h1))
    js.LIVE_FILE.write_text(json.dumps(p1))
    rows2 = [list(r) for r in new_rows]
    for r in rows2:
        if r[7] == 2:
            r[4] = "CIVIC"           # all 200 of Small Chain
    p2 = payload(rows2, t2)
    js.apply_stale_keep(p2, {})
    js._update_yard_health(p2)
    h2 = json.loads(js.YARD_HEALTH_FILE.read_text())
    got = [(e["chain"], e["at"], e["ours"]) for e in h2.get("renames", [])]
    check("next scan: outside rename -> not ours; the 4 h old events kept; the 40 h old one dropped",
          ("Small Chain", t2, False) in got and ("Big Chain", t1, True) in got
          and not any(c == "Old Chain" for c, _a, _o in got) and len(got) == 3, got)

    # a scan with nothing renamed and nothing younger than 36 h: no "renames" key
    h2["renames"] = [old_event]
    js.YARD_HEALTH_FILE.write_text(json.dumps(h2))
    js.LIVE_FILE.write_text(json.dumps(p2))
    p3 = payload([list(r) for r in rows2], iso(now + timedelta(hours=4)))
    js.apply_stale_keep(p3, {})
    js._update_yard_health(p3)
    h3 = json.loads(js.YARD_HEALTH_FILE.read_text())
    check("quiet scan: no renames key at all", "renames" not in h3, h3.get("renames"))

    # a carried yard (fetch returned nothing) is a copy: never a rename
    js.LIVE_FILE.write_text(json.dumps(p3))
    p4 = payload([list(r) for r in rows2 if r[7] != 0], iso(now + timedelta(hours=8)))
    js.apply_stale_keep(p4, {})
    check("a yard missing this scan adds no rename event", js._RENAME_EVENTS == [], js._RENAME_EVENTS)

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
