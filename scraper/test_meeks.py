#!/usr/bin/env python3
"""Meeks Pic-N-Pull (Martinsville VA) on the CRUSH static-table reader
(2026-11-29): one GET of /pic-and-pull-inventory/, the scanner's own name,
stock-number ids, VINs, arrival dates, photo columns ignored, registration, pin.
Fixture: scraper/fixtures/meeks/pic-and-pull-inventory.html (the real page
read 2026-11-29, five rows kept).
Run:  python3 scraper/test_meeks.py   (offline)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "meeks"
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


URL = "https://meeksrecycling.com/pic-and-pull-inventory/"
PAGE = (FIX / "pic-and-pull-inventory.html").read_text(encoding="utf-8")
calls = []
status = {"code": 200}


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append((url, dict(headers or {})))
    if url != URL:
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(PAGE, status["code"])


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js._indep_cache_raw)
js.requests.get, js.requests.post = fake_get, refuse
js._indep_cache_raw = lambda *a, **k: None
try:
    site = js.CRUSH_TABLE_SITES["meeks"]
    rows = js.fetch_meeks_inventory()
    check("one request, to the yard's Pic and Pull inventory page", [c[0] for c in calls] == [URL], calls)
    check("the scanner's own name", calls[0][1].get("User-Agent") == js.YARDSCOUT_UA)
    check("5 fixture rows -> 5 cars", len(rows) == 5, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("meeks-stk002608")
    check("newest row: stock id, VIN, year / make / model / row / colour / arrival",
          car is not None and (car["vin"], car["year"], car["make"], car["model"], car["row"],
                               car["_color"], car["dateAdded"])
          == ("W04GN5EC9B1101965", 2011, "Buick", "Regal", "904", "White", "2026-11-25"), car)
    check("older arrivals are kept as the yard gives them",
          by.get("meeks-stk000158", {}).get("dateAdded") == "2024-06-17")
    check("the Front / Rear / Inside photo cells are not read", all("_photo" not in r for r in rows))
    check("yard, source, pin (Census match for 1205 Virginia Ave)",
          all(r["_location"] == "Meeks Pic-N-Pull - Martinsville" and r["_state"] == "VA"
              and r["_source"] == "meeks" for r in rows)
          and abs(site["yard"]["lat"] - 36.6984) < 0.002 and abs(site["yard"]["lng"] + 79.9010) < 0.002)
    check("requires a make and a model, sends no browser headers",
          site.get("require_make_model") is True and "headers" not in site)
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_meeks_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "meeks" in js.INDEPENDENT_EXPECTED_SOURCES)
    calls.clear()
    status["code"] = 429
    check("HTTP 429 -> no cars, no retry", js.fetch_meeks_inventory() == [] and len(calls) == 1)
finally:
    js.requests.get, js.requests.post, js._indep_cache_raw = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
