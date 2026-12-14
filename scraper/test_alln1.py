#!/usr/bin/env python3
"""All-N-1 Auto Parts (Kansas City MO) on the iis-pro-upull reader
(2026-12-14): the deck's own pager (3 pages), the scanner's own name, 3 s
pacing, stock ids, set dates, the yard's own photos on URG's CloudFront
(photo source "alln1"), the per-tenant skip_rows option (YARD VAN and
REBUILDER cards left out; no other tenant affected), registration, pin.
Fixtures: scraper/fixtures/alln1/page{1,2,3}.html (real pages read
2026-12-14, scripts and styles removed, 6 + 4 + 5 cards kept).
Run:  python3 scraper/test_alln1.py   (offline)"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "alln1"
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


URL = "https://alln1kc.com/inventory/ANY/ANY/?k=1&pagenum={n}"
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
    site = js.IIS_UPULL_SITES["alln1"]
    rows = js.fetch_alln1_inventory()
    check("three pages, in order, as the deck's pager lists them",
          [c[0] for c in calls] == [URL.format(n=n) for n in (1, 2, 3)], [c[0] for c in calls])
    check("every request sends the scanner's own name",
          {c[1].get("User-Agent") for c in calls} == {js.YARDSCOUT_UA})
    check("3 s between pages, nothing faster", sleeps == [3.0, 3.0], sleeps)
    check("no browser headers, curl_cffi or snapshot on this tenant",
          "headers" not in site and not site.get("cffi_fallback") and not site.get("snapshot"), site)
    check("6 + 4 + 5 cards, 1 REBUILDER and 2 YARD VAN left out -> 12 cars", len(rows) == 12, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("alln1-kansascity-262556")
    check("first card: id from the stock number; year / make / model / VIN / row / set date",
          car is not None and (car["year"], car["make"], car["model"], car["vin"], car["row"], car["dateAdded"])
          == (2016, "Buick", "Verano", "1G4PW5SKXG4132710", "HOLD", "2026-12-11"), car)
    q50 = by.get("alln1-kansascity-262571")
    check("'INFINITI INFINITI Q50' -> make Infiniti, model Q50",
          q50 is not None and (q50["make"], q50["model"]) == ("Infiniti", "Q50"), q50)
    check("a card with the placeholder image gets no photo", car is not None and car["_photo"] == "")
    alt = by.get("alln1-kansascity-262617")
    check("a card with the yard's own photo gets its code (URG id mo42)",
          alt is not None and alt["_photo"] == "umo42/262617/262617_153777", alt)
    check("REBUILDER and YARD VAN cards are left out",
          not any(r["row"] in ("REBUILDER", "YARD VAN") for r in rows)
          and "alln1-kansascity-262596" not in by and "alln1-kansascity-211480" not in by)
    check("every card is the All-N-1 yard",
          all(r["_location"] == "All-N-1 Auto Parts - Kansas City" and r["_state"] == "MO"
              and r["_source"] == "alln1" for r in rows))
    check("ids unique", len(by) == len(rows))
    check("pin is the Census match for 2408 Blue Ridge Blvd, Kansas City MO",
          abs(site["yards"]["All-N-1 Auto"]["lat"] - 39.0793) < 0.001
          and abs(site["yards"]["All-N-1 Auto"]["lng"] + 94.4710) < 0.001)
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_alln1_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "alln1" in js.INDEPENDENT_EXPECTED_SOURCES)
    check("skip_rows is set on All-N-1 only",
          [k for k, v in js.IIS_UPULL_SITES.items() if v.get("skip_rows")] == ["alln1"])

    # Photo source: the code resolves to the yard's own CloudFront URL.
    src = json.loads((Path(__file__).resolve().parent / "photo_sources.json").read_text())["sources"]["alln1"]
    pat = src["patterns"][0]
    m = re.fullmatch(pat["code"], alt["_photo"]) if alt else None
    url = pat["card"]
    for i, g in enumerate(m.groups() if m else (), 1):
        url = url.replace("{%d}" % i, g)
    check("photo source 'alln1' is enabled, on cards, and maps the code to the yard's own URL",
          src["enabled"] is True and src["onCards"] is True and m is not None
          and url == "https://da8h1v3w8q6n5.cloudfront.net/mo42/images/262617/262617_153777.jpg"
          and "thumbHost" not in src, url)
    check("the code's URL is the one on the yard's card",
          'href="https://da8h1v3w8q6n5.cloudfront.net/mo42/images/262617/262617_153777.jpg"'
          in PAGES[URL.format(n=1)])

    # An empty deck: no cars, one request.
    calls.clear()
    PAGES[URL.format(n=1)] = PAGES[URL.format(n=1)].split("<!--START CARD DECK-->")[0] + "No Results Found"
    check("an empty deck -> no cars and no further pages",
          js.fetch_alln1_inventory() == [] and len(calls) == 1, calls)
finally:
    js.requests.get, js.requests.post, js._indep_cache_raw, js.time.sleep = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
