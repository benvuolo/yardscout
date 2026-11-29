#!/usr/bin/env python3
"""Jack's Used Auto Parts (Cincinnati OH) and Your Part (Hinesville GA): two
CRUSH static-table tenants added 2026-11-29, with the three per-tenant options
added the same day (require_make_model, extra_fields, open_last_cell). One GET
each, the scanner's own name, ids, dates; the older tenants' reads unchanged.
Fixtures: scraper/fixtures/jacks/, scraper/fixtures/yourpart/ (real pages read
2026-11-29, a few rows kept).
Run:  python3 scraper/test_jacks_yourpart.py   (offline)"""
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
    "https://jacksusedautoparts.com/vehicleInventory.php":
        (FIX / "jacks" / "vehicleInventory.html").read_text(encoding="utf-8"),
    "https://yourpart.com/find-parts/":
        (FIX / "yourpart" / "find-parts.html").read_text(encoding="utf-8"),
}
calls = []


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append((url, dict(headers or {})))
    if url not in PAGES:
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(PAGES[url])


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js._indep_cache_raw)
js.requests.get, js.requests.post = fake_get, refuse
js._indep_cache_raw = lambda *a, **k: None
try:
    # ---------------- Jack's ----------------
    site = js.CRUSH_TABLE_SITES["jacks"]
    rows = js.fetch_jacks_inventory()
    check("Jack's: one request, to the page its /vehicle-inventory/ frames",
          [c[0] for c in calls] == ["https://jacksusedautoparts.com/vehicleInventory.php"], calls)
    check("Jack's: the scanner's own name", calls[0][1].get("User-Agent") == js.YARDSCOUT_UA)
    check("Jack's: 8 fixture rows -> 7 cars (the BMW row with no model is skipped)",
          len(rows) == 7 and not any(r["make"] == "BMW" for r in rows), [(r["make"], r["model"]) for r in rows])
    check("Jack's: every car has year, make and model", all(r["year"] and r["make"] and r["model"] for r in rows))
    newest = max(rows, key=lambda r: r["dateAdded"])
    check("Jack's: newest arrival 2026-11-27, row and colour read",
          (newest["dateAdded"], newest["make"], newest["model"], newest["row"], newest["_color"])
          == ("2026-11-27", "GMC", "Envoy", "6", "Black"), newest)
    check("Jack's: old arrival dates are kept as the yard gives them (no age floor)",
          "max_age_days" not in site and min(r["dateAdded"] for r in rows) == "2024-08-30")
    check("Jack's: no VIN or stock -> row-hash ids, unique",
          all(re.fullmatch(r"jacks-[0-9a-f]{12}(-\d+)?", r["id"]) and r["vin"] == "" for r in rows)
          and len({r["id"] for r in rows}) == len(rows))
    check("Jack's: yard, source, pin (Census match for 4500 Kellogg Ave)",
          all(r["_location"] == "Jack's Used Auto Parts - Cincinnati" and r["_state"] == "OH"
              and r["_source"] == "jacks" for r in rows)
          and abs(site["yard"]["lat"] - 39.0974) < 0.002 and abs(site["yard"]["lng"] + 84.4302) < 0.002)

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
    check("the four 2026-11-29 tenants all require a make and a model",
          all(js.CRUSH_TABLE_SITES[s].get("require_make_model")
              for s in ("diyautoparts", "uwrenchandsave", "jacks", "yourpart")))
    # Without open_last_cell the same page reads nothing: the option is what
    # makes this tenant work, and it is off for everyone else.
    calls.clear()
    js.CRUSH_TABLE_SITES["yourpart"] = {k: v for k, v in site.items() if k != "open_last_cell"}
    check("without open_last_cell Your Part's rows are not read", js.fetch_yourpart_inventory() == [])
    js.CRUSH_TABLE_SITES["yourpart"] = site
finally:
    js.requests.get, js.requests.post, js._indep_cache_raw = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
