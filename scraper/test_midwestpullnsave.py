#!/usr/bin/env python3
"""Midwest Pull N Save (Tulsa OK) on the CRUSH static-table reader
(2026-11-29), with Your Part's two per-tenant options (open_last_cell,
extra_fields image->stock): one GET, the scanner's own name, stock ids,
arrival dates, no photos, registration, pin, name kept clear of the
Pull-N-Save chain's prefix.
Fixture: scraper/fixtures/midwestpullnsave/inventory.html (the real page read
2026-11-29, seven rows kept).
Run:  python3 scraper/test_midwestpullnsave.py   (offline)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "midwestpullnsave"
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


URL = "https://midwestpullnsave.com/inventory/"
PAGE = (FIX / "inventory.html").read_text(encoding="utf-8")
calls = []


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append((url, dict(headers or {})))
    if url != URL:
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(PAGE)


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js._indep_cache_raw)
js.requests.get, js.requests.post = fake_get, refuse
js._indep_cache_raw = lambda *a, **k: None
try:
    site = js.CRUSH_TABLE_SITES["midwestpullnsave"]
    rows = js.fetch_midwestpullnsave_inventory()
    check("one request, the scanner's own name",
          [c[0] for c in calls] == [URL] and calls[0][1].get("User-Agent") == js.YARDSCOUT_UA, calls)
    check("7 fixture rows -> 7 cars", len(rows) == 7, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("midwestpullnsave-stk010972")
    check("newest row: stock id from the Image cell, year / make / model / row / arrival",
          car is not None and (car["year"], car["make"], car["model"], car["row"], car["dateAdded"])
          == (2009, "FORD", "Escape", "502", "2026-11-17"), car)
    check("the 'Details' number is not read as anything",
          all(set(r) <= {"id", "vin", "year", "make", "model", "row", "dateAdded", "_color", "_location",
                         "_city", "_state", "_lat", "_lng", "_source"} for r in rows))
    check("no VIN on the page, none invented; no photo",
          all(r["vin"] == "" and "_photo" not in r for r in rows))
    check("same options as Your Part",
          site.get("open_last_cell") is True and site.get("extra_fields") == {"image": "stock"}
          and site.get("require_make_model") is True and "headers" not in site)
    check("yard, source, pin (Census match for 3637 N Lewis Ave)",
          all(r["_location"] == "Midwest Pull N Save - Tulsa" and r["_state"] == "OK"
              and r["_source"] == "midwestpullnsave" for r in rows)
          and abs(site["yard"]["lat"] - 36.2067) < 0.002 and abs(site["yard"]["lng"] + 95.9582) < 0.002)
    check("the name does not start with 'pull-n-save' (the AZ/UT/CA chain's prefix in the app)",
          not site["yard"]["name"].lower().startswith(("pull-n-save", "pull n save")))
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_midwestpullnsave_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "midwestpullnsave" in js.INDEPENDENT_EXPECTED_SOURCES)
finally:
    js.requests.get, js.requests.post, js._indep_cache_raw = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
