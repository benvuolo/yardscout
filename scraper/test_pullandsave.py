#!/usr/bin/env python3
"""Pull & Save Auto Parts (Spokane Valley + Mead WA), new reader 2026-11-29:
one list page per yard with the page's own "All" page size, the scanner's own
name, 2 s between the two requests, stock-ticket ids, set dates, the
"DATSUN - NISSAN" / "OLDMOBILE" readings, rows without a make skipped, the
short-page guard, registration, pins.
Fixtures: scraper/fixtures/pullandsave/{spokane,mead}.html (real pages read
2026-11-29, a few rows kept).
Run:  python3 scraper/test_pullandsave.py   (offline)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "pullandsave"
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


URL = "https://newautopart.net/includes/pullandsave/{lot}/yard_locationslist.php?recperpage=ALL"
PAGES = {URL.format(lot=lot): (FIX / f"{lot}.html").read_text(encoding="utf-8") for lot in ("spokane", "mead")}
calls, sleeps = [], []
status = {}


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append((url, dict(headers or {})))
    if url not in PAGES:
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(PAGES[url], status.get(url, 200))


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js._indep_cache_raw, js.time.sleep, js.PULLANDSAVE_MIN_ROWS)
js.requests.get, js.requests.post = fake_get, refuse
js._indep_cache_raw = lambda *a, **k: None
js.time.sleep = lambda s=0, *a: sleeps.append(s)
js.PULLANDSAVE_MIN_ROWS = 5   # the fixtures are a few rows of yards of ~1,000
try:
    rows = js.fetch_pullandsave_inventory()
    check("two requests: Spokane Valley's list page, then Mead's, each with recperpage=ALL",
          [c[0] for c in calls] == [URL.format(lot="spokane"), URL.format(lot="mead")], [c[0] for c in calls])
    check("every request sends the scanner's own name",
          {c[1].get("User-Agent") for c in calls} == {js.YARDSCOUT_UA})
    check("2 s between the two requests", sleeps == [2.0], sleeps)
    by = {r["id"]: r for r in rows}
    sv = [r for r in rows if r["_location"] == "Pull & Save Auto Parts - Spokane Valley"]
    md = [r for r in rows if r["_location"] == "Pull & Save Auto Parts - Mead"]
    check("Spokane Valley: 11 fixture rows -> 10 cars (one row has no make)", len(sv) == 10, len(sv))
    check("Mead: 9 fixture rows -> 8 cars (one row has no make)", len(md) == 8, len(md))
    car = by.get("pullandsave-spokanevalley-km105")
    check("first row: stock-ticket id, year / make / model / VIN / row / set date",
          car is not None and (car["year"], car["make"], car["model"], car["vin"], car["row"], car["dateAdded"])
          == (2008, "KIA", "Spectra", "KNAFE161185011148", "A02", "2026-11-25"), car)
    check("'DATSUN - NISSAN' on a 1984+ car reads Nissan",
          by.get("pullandsave-mead-391et", {}).get("make") == "Nissan", by.get("pullandsave-mead-391et"))
    check("'DATSUN - NISSAN' on a pre-1984 car reads Datsun",
          by.get("pullandsave-spokanevalley-kl945", {}).get("make") == "Datsun"
          and by["pullandsave-spokanevalley-kl945"]["year"] == 1981, by.get("pullandsave-spokanevalley-kl945"))
    check("'OLDMOBILE' reads Oldsmobile",
          by.get("pullandsave-spokanevalley-kl964", {}).get("make") == "Oldsmobile", by.get("pullandsave-spokanevalley-kl964"))
    check("a Jeep VIN filed under PLYMOUTH is passed through for the scan's VIN rule",
          by.get("pullandsave-spokanevalley-kj365", {}).get("make") == "Plymouth"
          and by["pullandsave-spokanevalley-kj365"]["vin"].startswith("1C4"), by.get("pullandsave-spokanevalley-kj365"))
    check("an older set date is kept as the yard gives it (02/05/2026)",
          by.get("pullandsave-spokanevalley-kd466", {}).get("dateAdded") == "2026-02-05")
    check("ids unique and prefixed by yard",
          len(by) == len(rows) and all(r["id"].startswith(("pullandsave-spokanevalley-", "pullandsave-mead-"))
                                       for r in rows))
    check("no photo taken (the yard's thumbnails are not copied or linked)",
          all("_photo" not in r for r in rows))
    check("source and pins (Census matches)",
          all(r["_source"] == "pullandsave" and r["_state"] == "WA" for r in rows)
          and abs(js.PULLANDSAVE_YARDS[0]["lat"] - 47.6769) < 0.002
          and abs(js.PULLANDSAVE_YARDS[1]["lat"] - 47.7587) < 0.002)
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_pullandsave_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "pullandsave" in js.INDEPENDENT_EXPECTED_SOURCES)

    # One yard refusing does not stop the other; nothing is retried.
    calls.clear()
    status[URL.format(lot="spokane")] = 403
    rows = js.fetch_pullandsave_inventory()
    check("Spokane Valley 403 -> only Mead's cars, two requests in all",
          {r["_location"] for r in rows} == {"Pull & Save Auto Parts - Mead"} and len(calls) == 2,
          (len(calls), {r["_location"] for r in rows}))
    status.clear()
    # A short page (block page, layout change) is not published as the yard.
    calls.clear()
    js.PULLANDSAVE_MIN_ROWS = 200
    check("a page with fewer than PULLANDSAVE_MIN_ROWS rows is skipped",
          js.fetch_pullandsave_inventory() == [])
finally:
    (js.requests.get, js.requests.post, js._indep_cache_raw, js.time.sleep, js.PULLANDSAVE_MIN_ROWS) = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
