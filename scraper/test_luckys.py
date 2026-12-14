#!/usr/bin/env python3
"""Lucky's Self Serve (Grand Rapids MI) on the new Automotive Listings config
reader (AUTOLISTING_SITES, 2026-11-29): the plugin's own paging, the scanner's
own name, 10 s between pages (robots Crawl-delay), VIN ids, Date Added, cards
without a year skipped, the 90% completeness guard, Weller's reader untouched.
Fixtures: scraper/fixtures/luckys/page{1,2}.html — the real pages 1 and 2
read 2026-11-29 with most cards removed (10 and 3 kept); the two counters on
page 1 ("Page 1 of 63", "1876 Vehicles Matching") were edited to 2 and 13 to
match the trimmed fixture, the only edit.
Run:  python3 scraper/test_luckys.py   (offline)"""
import inspect
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "luckys"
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


URL = "https://luckyselfserve.com/inventory/"
PAGES = {1: (FIX / "page1.html").read_text(encoding="utf-8"),
         2: (FIX / "page2.html").read_text(encoding="utf-8")}
calls, sleeps = [], []
status = {}


class FakeSession:
    def get(self, url, params=None, headers=None, timeout=None, **kw):
        n = (params or {}).get("paged", 1)
        calls.append((url, n, dict(headers or {})))
        if url != URL or n not in PAGES:
            raise AssertionError(f"unexpected request to {url} page {n}")
        return FakeResponse(PAGES[n], status.get(n, 200))


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js.requests.Session, js._indep_cache_raw, js.time.sleep)
js.requests.get, js.requests.post, js.requests.Session = refuse, refuse, FakeSession
js._indep_cache_raw = lambda *a, **k: None
js.time.sleep = lambda s=0, *a: sleeps.append(s)
try:
    site = js.AUTOLISTING_SITES["luckys"]
    rows = js.fetch_luckys_inventory()
    check("two pages, as the plugin's own 'Page 1 of N' says",
          [(c[0], c[1]) for c in calls] == [(URL, 1), (URL, 2)], [(c[0], c[1]) for c in calls])
    check("every request sends the scanner's own name",
          {c[2].get("User-Agent") for c in calls} == {js.YARDSCOUT_UA})
    check("10 s between pages (robots.txt Crawl-delay)", sleeps == [10.0] and site["delay"] == 10.0, sleeps)
    check("13 cards -> 12 cars (the motorcycle card has no year)", len(rows) == 12, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("luckys-2g2ah19z1d1242458")
    check("VIN id, year / make / model / Date Added",
          car is not None and (car["vin"], car["year"], car["make"], car["model"], car["dateAdded"])
          == ("2G2AH19Z1D1242458", 1983, "Pontiac", "6000", "2026-11-11"), car)
    check("no row on these cards, none invented", all(r["row"] == "" for r in rows))
    check("every car has a VIN and a date; ids unique",
          all(len(r["vin"]) == 17 and r["dateAdded"] for r in rows) and len(by) == len(rows))
    # Photos (2026-12-14 photo audit): the card's own preview image, as a "k"
    # code that resolves through the "luckys" source, never through Weller's.
    photos = [r["_photo"] for r in rows if r.get("_photo")]
    check("cards with a preview image get a 'k' photo code (7 + 3 in the fixtures)",
          len(photos) == 10 and all(p.startswith("k") and "/" in p for p in photos), photos[:3])
    import json as _json
    import re as _re
    _src = _json.loads((Path(__file__).resolve().parent / "photo_sources.json").read_text())["sources"]
    _first = next((k for k, s in _src.items() if s.get("enabled")
                   for p in s["patterns"] if _re.fullmatch(p["code"], photos[0])), None) if photos else None
    check("a Lucky's code is credited to the 'luckys' source (first match in the file)",
          _first == "luckys", _first)
    check("cards without a preview image get no code (2 of 12)", len(rows) - len(photos) == 2, len(rows) - len(photos))
    check("the photo code prefix is per site, and only Lucky's has 'k'",
          js.AUTOLISTING_SITES["luckys"].get("photo_code_prefix") == "k"
          and [k for k, v in js.AUTOLISTING_SITES.items() if v.get("photo_code_prefix") == "k"] == ["luckys"])
    check("yard, source, pin (Census match for 1981 Alpine Ave NW)",
          all(r["_location"] == "Lucky's Self Serve - Grand Rapids" and r["_state"] == "MI"
              and r["_source"] == "luckys" for r in rows)
          and abs(site["yard"]["lat"] - 42.9998) < 0.002 and abs(site["yard"]["lng"] + 85.6885) < 0.002)
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_luckys_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "luckys" in js.INDEPENDENT_EXPECTED_SOURCES)
    check("Weller keeps its own reader (not routed through the new table)",
          "WELLER_INVENTORY_URL" in inspect.getsource(js.fetch_weller_inventory)
          and "weller" not in js.AUTOLISTING_SITES)

    # A page that fails mid-crawl: nothing is published (a partial lot would
    # read as mass departures).
    calls.clear()
    status[2] = 503
    check("page 2 fails -> no cars this scan", js.fetch_luckys_inventory() == [])
    status.clear()
    # The site says it lists far more than was read: not published.
    calls.clear()
    PAGES[1] = PAGES[1].replace('class="number_of_listings">13<', 'class="number_of_listings">1876<')
    check("fewer than 90% of the listed cars read -> no cars this scan", js.fetch_luckys_inventory() == [])
finally:
    (js.requests.get, js.requests.post, js.requests.Session, js._indep_cache_raw, js.time.sleep) = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
