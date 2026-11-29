#!/usr/bin/env python3
"""Ewe Pullet (Garretson SD) on the iis-pro-upull reader (2026-11-29): the
deck's own pager (3 pages), the scanner's own name, 2.5 s pacing, stock ids,
no set date and no photo invented, registration, pin.
Fixtures: scraper/fixtures/ewepullet/page{1,2,3}.html (real pages read
2026-11-29, a few cards each; page 1 keeps the first FRESH card, the last
FRESH card and the first card without the ribbon).
Run:  python3 scraper/test_ewepullet.py   (offline)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "ewepullet"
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


URL = "https://ewepullet.com/inventory/ANY/ANY/?k=1&pagenum={n}"
PAGES = {URL.format(n=n): (FIX / f"page{n}.html").read_text(encoding="utf-8") for n in (1, 2, 3)}
calls, sleeps = [], []


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append((url, dict(headers or {})))
    if url not in PAGES:
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(PAGES[url])


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js._indep_cache_raw, js.time.sleep)
js.requests.get, js.requests.post = fake_get, refuse
js._indep_cache_raw = lambda *a, **k: None
js.time.sleep = lambda s=0, *a: sleeps.append(s)
try:
    site = js.IIS_UPULL_SITES["ewepullet"]
    rows = js.fetch_ewepullet_inventory()
    check("three pages, in order, as the deck's pager lists them",
          [c[0] for c in calls] == [URL.format(n=n) for n in (1, 2, 3)], [c[0] for c in calls])
    check("every request sends the scanner's own name",
          {c[1].get("User-Agent") for c in calls} == {js.YARDSCOUT_UA}, {c[1].get("User-Agent") for c in calls})
    check("2.5 s between pages, nothing faster",
          sleeps == [2.5, 2.5] and site["delay"] >= js.IIS_UPULL_DELAY_SEC, sleeps)
    check("no browser headers or curl_cffi on this tenant",
          "headers" not in site and not site.get("cffi_fallback") and not site.get("snapshot"), site)
    check("6 + 3 + 2 fixture cards -> 11 cars", len(rows) == 11, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("ewepullet-garretson-le5583")
    check("first card: id from the stock number", car is not None, sorted(by)[:3])
    check("first card: year / make / model / VIN / row",
          car is not None and (car["year"], car["make"], car["model"], car["vin"], car["row"])
          == (2015, "Chevrolet", "VOLT", "1G1RD6E42FU135257", "UP16C-45"), car)
    check("the cards carry no set date, so none is invented",
          all(r["dateAdded"] == "" for r in rows))
    check("photos live on the yard's own host, not URG's: no photo codes",
          all(not r.get("_photo") for r in rows))
    check("every card is the Ewe Pullet yard",
          all(r["_location"] == "Ewe Pullet - Garretson" and r["_state"] == "SD"
              and r["_source"] == "ewepullet" for r in rows))
    check("ids unique", len(by) == len(rows))
    check("pin is the Census match for 47989 255th St, Garretson SD",
          abs(site["yards"]["Ewe Pullet"]["lat"] - 43.6886) < 0.002
          and abs(site["yards"]["Ewe Pullet"]["lng"] + 96.6224) < 0.002)
    check("freshness evidence is in the fixture: FRESH ribbons on page 1",
          PAGES[URL.format(n=1)].count('ribbon green">FRESH') == 5)
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_ewepullet_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "ewepullet" in js.INDEPENDENT_EXPECTED_SOURCES)

    # The empty deck the site showed from 10-27 to 11-17: no cars, one request.
    calls.clear()
    empty = PAGES[URL.format(n=1)].split("<!--START CARD DECK-->")[0] + "No Results Found"
    PAGES[URL.format(n=1)] = empty
    check("an empty deck ('No Results Found') -> no cars and no further pages",
          js.fetch_ewepullet_inventory() == [] and len(calls) == 1, calls)
finally:
    js.requests.get, js.requests.post, js._indep_cache_raw, js.time.sleep = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
