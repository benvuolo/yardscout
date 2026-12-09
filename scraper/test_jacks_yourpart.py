#!/usr/bin/env python3
"""Jack's Used Auto Parts (Cincinnati OH) and Your Part (Hinesville GA), both
added 2026-11-29 as CRUSH static-table tenants with the three per-tenant
options added that day (require_make_model, extra_fields, open_last_cell).
Jack's moved to its own site on 2026-12-08 (the table page answers 404); from
2026-12-09 it has its own reader for the site's public JSON list (paged, stock
numbers, VINs, zone rows). The scanner's own name, ids, dates, rows; a failed
or short read keeps the last list; the older tenants' reads unchanged.
Fixtures: scraper/fixtures/jacks/ (two JSON pages read 2026-12-09, a few real
rows, photo links removed), scraper/fixtures/yourpart/ (real page 2026-11-29).
Run:  python3 scraper/test_jacks_yourpart.py   (offline)"""
import json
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

    def json(self):
        return json.loads(self.text)


JACKS_API = "https://jacksusedautoparts.com/api/v1/vehicles/public-vehicles/"
JACKS_PAGES = {n: (FIX / "jacks" / f"public-vehicles-p{n}.json").read_text(encoding="utf-8")
               for n in (1, 2)}
PAGES = {
    "https://yourpart.com/find-parts/":
        (FIX / "yourpart" / "find-parts.html").read_text(encoding="utf-8"),
}
calls = []
jacks_override = {}   # page -> (text, status): a page a check breaks on purpose


def fake_get(url, headers=None, timeout=None, params=None, **kw):
    calls.append((url, dict(headers or {}), dict(params or {})))
    if url == JACKS_API:
        page = int((params or {}).get("page", 1))
        if page in jacks_override:
            return FakeResponse(*jacks_override[page])
        if page not in JACKS_PAGES:
            raise AssertionError(f"unexpected Jack's page {page}")
        return FakeResponse(JACKS_PAGES[page])
    if url not in PAGES:
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(PAGES[url])


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js._indep_cache_raw, js.time.sleep)
js.requests.get, js.requests.post = fake_get, refuse
js._indep_cache_raw = lambda *a, **k: None
js.time.sleep = lambda s: None
try:
    # ---------------- Jack's (own site from 2026-12-08) ----------------
    site = js.JACKS_SITE
    rows = js.fetch_jacks_inventory()
    check("Jack's: two JSON pages, 100 a page, the list's slim cards; never the old 404 pages",
          [(c[0], c[2]) for c in calls] == [(JACKS_API, {"page": 1, "page_size": 100, "card": 1}),
                                             (JACKS_API, {"page": 2, "page_size": 100, "card": 1})], calls)
    check("Jack's: the scanner's own name, asking for JSON",
          all(c[1].get("User-Agent") == js.YARDSCOUT_UA and c[1].get("Accept") == "application/json"
              for c in calls), [c[1] for c in calls])
    check("Jack's: no longer a table tenant", "jacks" not in js.CRUSH_TABLE_SITES)
    by = {r["id"]: r for r in rows}
    check("Jack's: 8 rows read -> 6 cars (one has no model; one repeats across pages)",
          sorted(by) == ["jacks-stk008696", "jacks-stk010311", "jacks-stk010710", "jacks-stk010868",
                         "jacks-stk010931", "jacks-stk010939"] and len(rows) == 6, sorted(by))
    check("Jack's: every car has year, make and model", all(r["year"] and r["make"] and r["model"] for r in rows))
    bmw = by.get("jacks-stk010939", {})
    check("Jack's: year / make / model / VIN / colour / arrival from the list",
          (bmw.get("year"), bmw.get("make"), bmw.get("model"), bmw.get("vin"), bmw.get("_color"), bmw.get("dateAdded"))
          == (2005, "BMW", "X5", "5UXFA13585LY17967", "White", "2026-12-04"), bmw)
    check("Jack's: rows are the yard's zones (the old list's row numbers), lots named",
          [by[k]["row"] for k in ("jacks-stk010939", "jacks-stk010868", "jacks-stk010931",
                                  "jacks-stk010710", "jacks-stk010311")]
          == ["12", "9", "20 (full service)", "15 (premium)", ""],
          [(k, r["row"]) for k, r in by.items()])
    check("Jack's: a 16-character VIN is not kept; the car still is",
          by.get("jacks-stk008696", {}).get("vin") == "" and by.get("jacks-stk008696", {}).get("model") == "Rx 330",
          by.get("jacks-stk008696"))
    check("Jack's: F150 is left for the scan's model names to canonicalise",
          by.get("jacks-stk010868", {}).get("model") == "F150"
          and js.normalize_model("F150", "Ford") == "F-150")
    check("Jack's: yard, source, pin (Census match for 4500 Kellogg Ave)",
          all(r["_location"] == "Jack's Used Auto Parts - Cincinnati" and r["_state"] == "OH"
              and r["_source"] == "jacks" for r in rows)
          and abs(site["yard"]["lat"] - 39.0974) < 0.002 and abs(site["yard"]["lng"] + 84.4302) < 0.002)
    check("Jack's: no photo taken (the list's links expire within a day)", all("_photo" not in r for r in rows))
    check("Jack's row text", [js._jacks_row(x) for x in
                              ("Z1-R-03", "Z12-L-01", "Z20 — Row 20 - Full Service Lot",
                               "Z15 — Row 15 - Premium", "Not Assigned", "", "Zone A")]
          == ["1", "12", "20 (full service)", "15 (premium)", "", "", ""])
    # A failed or short read keeps the last list: [] (the scan carries the
    # last published rows) instead of a partial list read as departures.
    for why, override in (("page 2 answers 500", {2: ("oops", 500)}),
                          ("page 2 is not JSON", {2: ("<html>", 200)}),
                          ("page 2 has no results list", {2: ('{"detail": "x"}', 200)})):
        calls.clear()
        jacks_override.clear()
        jacks_override.update(override)
        check(f"Jack's: {why} -> nothing, not half a list", js.fetch_jacks_inventory() == [])
    jacks_override.clear()
    calls.clear()
    short = json.loads(JACKS_PAGES[1])
    short["count"], short["next"] = 50, None
    jacks_override[1] = (json.dumps(short), 200)
    check("Jack's: the site counts 50 and 5 come back -> nothing", js.fetch_jacks_inventory() == [])
    jacks_override.clear()

    # ---------------- Your Part ----------------
    calls.clear()
    site = js.CRUSH_TABLE_SITES["yourpart"]
    rows = js.fetch_yourpart_inventory()
    check("Your Part: one request, the scanner's own name",
          [c[0] for c in calls] == ["https://yourpart.com/find-parts/"]
          and calls[0][1].get("User-Agent") == js.YARDSCOUT_UA, calls)
    check("Your Part: the fixture's rows never close their last cell (the reason for open_last_cell)",
          "</td></tr>" not in PAGES["https://yourpart.com/find-parts/"].split('id="vehicles"')[1].split("</tbody>")[0])
    check("Your Part: 7 fixture rows -> 6 cars (the 1985 'GM' row has no model)",
          len(rows) == 6 and not any(r["make"].upper() == "GM" for r in rows), [(r["make"], r["model"]) for r in rows])
    by = {r["id"]: r for r in rows}
    car = by.get("yourpart-stk004055")
    check("Your Part: the Image column's text is the stock number -> id",
          car is not None and set(by) >= {"yourpart-stk004620", "yourpart-stk009706"}, sorted(by))
    check("Your Part: year / make / model / row / colour / arrival",
          car is not None and (car["year"], car["make"], car["model"], car["row"], car["_color"], car["dateAdded"])
          == (2015, "Chevrolet", "Camaro", "23", "Red", "2026-11-04"), car)
    check("Your Part: no photo taken", all("_photo" not in r for r in rows))
    check("Your Part: yard, source, pin (Census match for 6880 US-84)",
          all(r["_location"] == "Your Part - Hinesville" and r["_state"] == "GA"
              and r["_source"] == "yourpart" for r in rows)
          and abs(site["yard"]["lat"] - 31.7678) < 0.002 and abs(site["yard"]["lng"] + 81.6437) < 0.002)

    # ---------------- shared ----------------
    check("both registered and in the zero-vehicle alarm",
          any(fn is js.fetch_jacks_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and any(fn is js.fetch_yourpart_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and {"jacks", "yourpart"} <= set(js.INDEPENDENT_EXPECTED_SOURCES))
    older = [s for s in ("barrys", "hwy82", "ifipull", "route34", "sunshine")]
    check("no tenant older than 2026-11-29 sets any of the new options",
          all(not (set(js.CRUSH_TABLE_SITES[s]) & {"require_make_model", "extra_fields", "open_last_cell"})
              for s in older))
    check("the 2026-11-29 tenants still on the table all require a make and a model",
          all(js.CRUSH_TABLE_SITES[s].get("require_make_model")
              for s in ("diyautoparts", "uwrenchandsave", "yourpart")))
    # Without open_last_cell the same page reads nothing: the option is what
    # makes this tenant work, and it is off for everyone else.
    calls.clear()
    js.CRUSH_TABLE_SITES["yourpart"] = {k: v for k, v in site.items() if k != "open_last_cell"}
    check("without open_last_cell Your Part's rows are not read", js.fetch_yourpart_inventory() == [])
    js.CRUSH_TABLE_SITES["yourpart"] = site
finally:
    js.requests.get, js.requests.post, js._indep_cache_raw, js.time.sleep = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
