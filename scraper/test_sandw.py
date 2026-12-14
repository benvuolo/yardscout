#!/usr/bin/env python3
"""S&W U-Pull, U-Save (Lithonia GA), reader built 2026-12-14 and SWITCHED
OFF (SANDW_READER_ENABLED = False) until S&W or the owner says yes (their
terms limit copying; ops/yard-outreach-drafts.md section G). Checks: while
off, nothing is sent and it is not registered; when switched on (only inside
this test), one GET of the site's own JSON endpoint under the scanner's own
name, stock ids, VIN, row from "Row N", ISO arrival dates, S&W's own "stale"
flag honoured, short-list guard, pin.
Fixture: scraper/fixtures/sandw/vehicles.json (the real response's shape,
read 2026-12-14, 7 of 644 cars; stock numbers and VINs replaced with made-up
ones by the hub at merge, since S&W's terms limit copying and no yes has come).
Run:  python3 scraper/test_sandw.py   (offline)"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "sandw"
fails = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)


class FakeResponse:
    def __init__(self, doc, status=200):
        self._doc, self.status_code = doc, status
        self.text = json.dumps(doc)
        self.content = self.text.encode()

    def raise_for_status(self):
        if self.status_code >= 400:
            raise js.requests.HTTPError(f"HTTP {self.status_code}")

    def json(self):
        return self._doc


DOC = json.loads((FIX / "vehicles.json").read_text(encoding="utf-8"))
served = {"doc": DOC, "code": 200}
calls = []


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append((url, dict(headers or {})))
    if url != "https://www.sandwauto.com/api/inventory/vehicles":
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(served["doc"], served["code"])


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js.SANDW_READER_ENABLED, js.SANDW_MIN_ROWS)
js.requests.get, js.requests.post = fake_get, refuse
try:
    # As shipped: off.
    check("as shipped the reader is switched off", js.SANDW_READER_ENABLED is False)
    check("switched off: no cars and no request", js.fetch_sandw_inventory() == [] and calls == [], calls)
    check("switched off: not in INDEPENDENT_FETCHERS or the zero-vehicle alarm",
          not any(fn is js.fetch_sandw_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "sandw" not in js.INDEPENDENT_EXPECTED_SOURCES)

    # Switched on inside this test only.
    js.SANDW_READER_ENABLED = True
    js.SANDW_MIN_ROWS = 5   # the fixture keeps 7 of 644 cars
    rows = js.fetch_sandw_inventory()
    check("one request, to S&W's own endpoint", [c[0] for c in calls]
          == ["https://www.sandwauto.com/api/inventory/vehicles"], calls)
    check("the reader sends the scanner's own name", calls[0][1].get("User-Agent") == js.YARDSCOUT_UA)
    check("7 fixture cars -> 7 cars", len(rows) == 7, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("sandw-stk900001")
    check("first car: stock id, year / make / model / VIN",
          car is not None and (car["year"], car["make"], car["model"], car["vin"])
          == (2010, "Acura", "RDX", "TESTSANDW00000001"), car)
    check("row from 'Row 26' and the ISO arrival date",
          car is not None and car["row"] == "26" and car["dateAdded"] == "2026-12-11", car)
    check("no colour or photo invented (both null in the feed)",
          all(r["_color"] == "" and "_photo" not in r for r in rows))
    check("yard, state, source and pin (Census exact match, 1826 Lithonia Industrial Blvd)",
          all(r["_location"] == "S&W U-Pull, U-Save - Lithonia" and r["_state"] == "GA"
              and r["_source"] == "sandw" for r in rows)
          and abs(js.SANDW_YARD["lat"] - 33.7345) < 0.001 and abs(js.SANDW_YARD["lng"] + 84.1157) < 0.001)

    # S&W's own freshness flag: "stale" (as on 2026-11-29) -> nothing published.
    served["doc"] = {**DOC, "status": "stale", "lastSyncedAt": "2026-11-02T12:00:00.000Z"}
    check("status 'stale' -> no cars", js.fetch_sandw_inventory() == [])
    served["doc"] = DOC
    served["code"] = 403
    check("HTTP 403 -> no cars", js.fetch_sandw_inventory() == [])
    served["code"] = 200
    js.SANDW_MIN_ROWS = 150
    check("a list shorter than SANDW_MIN_ROWS is skipped", js.fetch_sandw_inventory() == [])
finally:
    js.requests.get, js.requests.post, js.SANDW_READER_ENABLED, js.SANDW_MIN_ROWS = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
