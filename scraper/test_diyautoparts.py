#!/usr/bin/env python3
"""DIY Auto Parts (Denmark TN) and Tri-State U-Wrench and Save (Jackson MO):
two CRUSH static-table tenants added 2026-11-29. One GET each, the scanner's
own name, header-driven columns (U-Wrench's "Date Set in Yard" header is new
to the table map), ids, dates, the 365-day floor on DIY, registration, pins.
Fixtures: scraper/fixtures/diyautoparts/, scraper/fixtures/uwrenchandsave/
(real markup read 2026-11-29, a few rows kept).
Run:  python3 scraper/test_diyautoparts.py   (offline: every request is served
from the fixtures and any other address fails the test)"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures"
fails = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)


class FakeResponse:
    def __init__(self, text, status=200):
        self.text, self.status_code, self.content = text, status, text.encode()

    def raise_for_status(self):
        if self.status_code >= 400:
            raise js.requests.HTTPError(f"HTTP {self.status_code}")


PAGES = {
    "http://diyautopartstn.com/inventory.php":
        (FIX / "diyautoparts" / "inventory.html").read_text(encoding="utf-8"),
    "https://uwrenchandsave.com/inventory/":
        (FIX / "uwrenchandsave" / "inventory.html").read_text(encoding="utf-8"),
}
calls = []
status = {"code": 200}


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append((url, dict(headers or {})))
    if url not in PAGES:
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(PAGES[url], status["code"])


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


# The 365-day floor is relative to today; pin "today" so the fixture's dates
# keep their meaning (read 2026-11-29).
class FixedDT(js.datetime):
    @classmethod
    def now(cls, tz=None):
        return js.datetime(2026, 11, 29, 17, 0, tzinfo=tz)


real = (js.requests.get, js.requests.post, js._indep_cache_raw, js.datetime)
js.requests.get, js.requests.post = fake_get, refuse
js._indep_cache_raw = lambda *a, **k: None
js.datetime = FixedDT
try:
    # ---------------- DIY Auto Parts ----------------
    site = js.CRUSH_TABLE_SITES["diyautoparts"]
    rows = js.fetch_diyautoparts_inventory()
    check("DIY: one request, to the yard's inventory page (http: its https certificate fails)",
          [c[0] for c in calls] == ["http://diyautopartstn.com/inventory.php"], [c[0] for c in calls])
    ua = calls[0][1].get("User-Agent", "")
    check("DIY: the reader sends the scanner's own name",
          ua == js.YARDSCOUT_UA and ua.startswith("YardScout/") and "Mozilla" not in ua, ua)
    check("DIY: no browser headers, curl_cffi or snapshot configured",
          "headers" not in site and not site.get("cffi_fallback") and not site.get("snapshot"), site)
    # Fixture: 9 real rows, two of them dated 07/22/15 and 08/07/25.
    check("DIY: 9 fixture rows -> 7 cars (the two rows over a year old are dropped)",
          len(rows) == 7, len(rows))
    check("DIY: nothing older than 365 days is published",
          all(r["dateAdded"] >= "2025-11-29" for r in rows), sorted(r["dateAdded"] for r in rows)[:2])
    newest = max(r["dateAdded"] for r in rows)
    check("DIY: newest arrival in the fixture is 2026-11-25", newest == "2026-11-25", newest)
    first = rows[0]
    check("DIY: year / make / model / colour / row from the yard's columns",
          (first["year"], first["make"], first["model"], first["_color"], first["row"])
          == (1996, "FORD", "Explorer", "Green", "303"),
          (first["year"], first["make"], first["model"], first["_color"], first["row"]))
    check("DIY: no VIN or stock on the page -> no VIN, row-hash ids",
          all(r["vin"] == "" and re.fullmatch(r"diyautoparts-[0-9a-f]{12}(-\d+)?", r["id"])
              for r in rows), [r["id"] for r in rows])
    check("DIY: ids unique", len({r["id"] for r in rows}) == len(rows))
    check("DIY: yard, source and pin",
          all(r["_location"] == "DIY Auto Parts - Denmark" and r["_city"] == "Denmark"
              and r["_state"] == "TN" and r["_source"] == "diyautoparts" for r in rows)
          and abs(site["yard"]["lat"] - 35.5573) < 0.002 and abs(site["yard"]["lng"] + 88.9059) < 0.002)
    check("DIY: no photo invented", all("_photo" not in r for r in rows))
    check("DIY: registered and in the zero-vehicle alarm",
          any(fn is js.fetch_diyautoparts_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "diyautoparts" in js.INDEPENDENT_EXPECTED_SOURCES)

    # ---------------- Tri-State U-Wrench and Save ----------------
    calls.clear()
    site = js.CRUSH_TABLE_SITES["uwrenchandsave"]
    rows = js.fetch_uwrenchandsave_inventory()
    check("U-Wrench: one request, to the yard's inventory page",
          [c[0] for c in calls] == ["https://uwrenchandsave.com/inventory/"], [c[0] for c in calls])
    check("U-Wrench: the reader sends the scanner's own name",
          calls[0][1].get("User-Agent") == js.YARDSCOUT_UA, calls[0][1])
    check("U-Wrench: 7 fixture rows -> 7 cars (no age floor: the export is current)",
          len(rows) == 7 and "max_age_days" not in site, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("uwrenchandsave-stk005292")
    check("U-Wrench: id from the Stock# column",
          car is not None and set(by) >= {"uwrenchandsave-stk000802", "uwrenchandsave-stk005295"}, sorted(by))
    check("U-Wrench: the 'Date Set in Yard' column is read as the set date",
          car is not None and car["dateAdded"] == "2026-11-24", car)
    check("U-Wrench: year / make / model / row / colour",
          car is not None and (car["year"], car["make"], car["model"], car["row"], car["_color"])
          == (1998, "GMC", "Sierra", "42", "Blue"), car)
    check("U-Wrench: old set dates are published as the yard gives them",
          by["uwrenchandsave-stk000802"]["dateAdded"] == "2018-06-26", by["uwrenchandsave-stk000802"])
    check("U-Wrench: every row dated, no VIN on the page",
          all(r["dateAdded"] for r in rows) and all(r["vin"] == "" for r in rows))
    check("U-Wrench: yard, source and pin",
          all(r["_location"] == "Tri-State U-Wrench and Save - Jackson" and r["_state"] == "MO"
              and r["_source"] == "uwrenchandsave" for r in rows)
          and abs(site["yard"]["lat"] - 37.3634) < 0.002 and abs(site["yard"]["lng"] + 89.6299) < 0.002)
    check("U-Wrench: registered and in the zero-vehicle alarm",
          any(fn is js.fetch_uwrenchandsave_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "uwrenchandsave" in js.INDEPENDENT_EXPECTED_SOURCES)

    # The new header key changes no older tenant: none of them has that header.
    check("'Date Set in Yard' maps to the date field",
          js._CRUSH_TABLE_FIELDS.get("datesetinyard") == "date")

    # A refusal is a refusal: no cars, one request, nothing else tried.
    calls.clear()
    status["code"] = 403
    check("HTTP 403 -> no cars", js.fetch_diyautoparts_inventory() == [] and len(calls) == 1, calls)
    status["code"] = 200
    calls.clear()
    PAGES["https://uwrenchandsave.com/inventory/"] = "<html><body>Just a moment...</body></html>"
    check("a page without the table -> no cars", js.fetch_uwrenchandsave_inventory() == [])
finally:
    js.requests.get, js.requests.post, js._indep_cache_raw, js.datetime = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
