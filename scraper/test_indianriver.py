#!/usr/bin/env python3
"""Indian River U-Pull-It (Vero Beach FL), new reader 2026-12-14: the yard's
WP Inventory Manager list, page by page (the pager on page 0 says how many),
the scanner's own name, VIN ids (the plugin's item number when the VIN is not
a valid 17-character VIN), MM/DD/YYYY arrival dates, no row (the column headed
"Row:" holds the VIN), colour only when the description ends with one, the
header check, no partial lot, the short-list guard, registration, pin.
Fixtures: scraper/fixtures/indianriver/page0..2.html (the real pages read
2026-12-14, scripts and styles removed, 6 + 3 + 2 rows kept).
Run:  python3 scraper/test_indianriver.py   (offline)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "indianriver"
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


BASE = "https://indianriverautosalvage.com/inventory-3/"
PAGES = {BASE: (FIX / "page0.html").read_text(encoding="utf-8"),
         BASE + "?inventory_page=1": (FIX / "page1.html").read_text(encoding="utf-8"),
         BASE + "?inventory_page=2": (FIX / "page2.html").read_text(encoding="utf-8")}
served = dict(PAGES)
codes: dict[str, int] = {}
calls = []


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append((url, dict(headers or {})))
    if url not in served:
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(served[url], codes.get(url, 200))


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js._indep_cache_raw, js.INDIANRIVER_MIN_ROWS,
        js.INDIANRIVER_DELAY_SEC)
js.requests.get, js.requests.post = fake_get, refuse
js._indep_cache_raw = lambda *a, **k: None
js.INDIANRIVER_MIN_ROWS = 5   # the fixtures keep 11 of 1,025 rows
js.INDIANRIVER_DELAY_SEC = 0
try:
    rows = js.fetch_indianriver_inventory()
    check("three requests: the list and the two pages its pager names",
          [c[0] for c in calls] == [BASE, BASE + "?inventory_page=1", BASE + "?inventory_page=2"],
          calls)
    check("the reader sends the scanner's own name",
          all(c[1].get("User-Agent") == js.YARDSCOUT_UA for c in calls))
    check("11 fixture rows, one without year/make/model -> 10 cars", len(rows) == 10, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("indianriver-19uua66216a027142")
    check("first row: VIN id, year / make / model, VIN kept",
          car is not None and (car["year"], car["make"], car["model"], car["vin"])
          == (2006, "Acura", "TL", "19UUA66216A027142"), car)
    check("arrival date 03/11/2025 -> 2025-03-11", car is not None and car["dateAdded"] == "2025-03-11", car)
    check("colour from the end of the description (GRAY -> Gray)",
          car is not None and car["_color"] == "Gray", car)
    check("no row published (the 'Row:' column holds the VIN)", all(r["row"] == "" for r in rows))
    ranger = by.get("indianriver-item6550")
    check("a 20-character VIN is not published; the plugin's item number is the id",
          ranger is not None and ranger["vin"] == "" and ranger["year"] == 1994, ranger)
    check("the row with no year, make or model is skipped",
          not any(r["vin"] == "1G1BU54E7LA129652" for r in rows))
    benz = by.get("indianriver-wdbuf87j26x208179")
    check("last page read (Mercedes E350, 2024-02-13)",
          benz is not None and benz["model"] == "E350" and benz["dateAdded"] == "2024-02-13", benz)
    check("newest arrival in the fixtures is 2026-11-24",
          max(r["dateAdded"] for r in rows) == "2026-11-24")
    check("no photo, none invented", all("_photo" not in r for r in rows))
    check("yard, state, source and pin (Census exact match, 4600 45th St)",
          all(r["_location"] == "Indian River U-Pull-It - Vero Beach" and r["_state"] == "FL"
              and r["_source"] == "indianriver" for r in rows)
          and abs(js.INDIANRIVER_YARD["lat"] - 27.6752) < 0.001
          and abs(js.INDIANRIVER_YARD["lng"] + 80.4323) < 0.001)
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_indianriver_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "indianriver" in js.INDEPENDENT_EXPECTED_SOURCES)

    # Layout change: a renamed column header -> nothing published.
    served[BASE] = PAGES[BASE].replace(">Arrival Date:<", ">Date:<")
    check("a changed header -> no cars", js.fetch_indianriver_inventory() == [])
    served[BASE] = PAGES[BASE]
    # A page that fails -> no partial lot.
    codes[BASE + "?inventory_page=2"] = 503
    check("a later page failing -> no cars (no partial lot)", js.fetch_indianriver_inventory() == [])
    codes.clear()
    # Refusal -> no cars, and no more requests after it.
    codes[BASE] = 403
    calls.clear()
    check("HTTP 403 -> no cars, one request", js.fetch_indianriver_inventory() == [] and len(calls) == 1)
    codes.clear()
    js.INDIANRIVER_MIN_ROWS = 200
    check("a list shorter than INDIANRIVER_MIN_ROWS is skipped", js.fetch_indianriver_inventory() == [])
finally:
    (js.requests.get, js.requests.post, js._indep_cache_raw, js.INDIANRIVER_MIN_ROWS,
     js.INDIANRIVER_DELAY_SEC) = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
