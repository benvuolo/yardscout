#!/usr/bin/env python3
"""U Jerk It - Hwy 60 Pick & Pay (Mulberry FL) on the CRUSH MVC reader
(2026-11-29): make list from the yard's own form, one POST per make, the
scanner's own name, 1 s pacing, hash ids, arrival dates, registration, pin.
Fixtures: scraper/fixtures/ujerkit/ (the real form page and two real make
results, FIAT and SCION, read 2026-11-29).
Run:  python3 scraper/test_ujerkit.py   (offline)"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "ujerkit"
fails = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)


def fx(name):
    return (FIX / name).read_text(encoding="utf-8")


class FakeResponse:
    def __init__(self, text, status=200):
        self.text, self.status_code = text, status

    def raise_for_status(self):
        if self.status_code >= 400:
            raise js.requests.HTTPError(f"HTTP {self.status_code}")


BASE = "https://www.ujerkit.com"
FORM = fx("inventory_form.html")
MAKE_PAGES = {"FIAT": fx("make_FIAT.html"), "SCION": fx("make_SCION.html")}
# A make with no fixture answers the form page itself (no result rows), which
# is what the app returns before a search: the only stand-in in this test.
calls, sleeps = [], []


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append(("GET", url, dict(headers or {}), None))
    if url != BASE + "/Home/Inventory":
        raise AssertionError(f"unexpected GET {url}")
    return FakeResponse(FORM)


def fake_post(url, files=None, data=None, headers=None, timeout=None, **kw):
    make = (files or {}).get("VehicleMake", (None, None))[1]
    calls.append(("POST", url, dict(headers or {}), {k: v[1] for k, v in (files or {}).items()}))
    if url != BASE + "/Home/Inventory" or data is not None:
        raise AssertionError(f"unexpected POST {url} {data}")
    return FakeResponse(MAKE_PAGES.get(make, FORM))


real = (js.requests.get, js.requests.post, js.time.sleep)
js.requests.get, js.requests.post = fake_get, fake_post
js.time.sleep = lambda s=0, *a: sleeps.append(s)
try:
    site = js.CRUSH_MVC_SITES["ujerkit"]
    rows = js.fetch_ujerkit_inventory()
    posts = [c for c in calls if c[0] == "POST"]
    makes = re.findall(r'<option value="([^"]+)"', re.search(
        r'(?s)<select[^>]*id="car-make"[^>]*>(.*?)</select>', FORM).group(1))
    check("make list comes from the yard's own form (37 makes, one GET)",
          len([c for c in calls if c[0] == "GET"]) == 1 and len(posts) == 37 == len(makes),
          (len(calls), len(posts), len(makes)))
    check("one POST per make, model left empty, no yard id (single yard)",
          all(c[3] == {"VehicleMake": c[3]["VehicleMake"], "VehicleModel": ""} for c in posts)
          and [c[3]["VehicleMake"] for c in posts] == makes, posts[:1])
    uas = {c[2].get("User-Agent") for c in calls}
    check("every request sends the scanner's own name",
          uas == {js.YARDSCOUT_UA} and site.get("headers") == "yardscout", uas)
    check("at least 1 s between requests on this host",
          len(sleeps) == 37 and min(sleeps) >= 1.0, (len(sleeps), min(sleeps or [0])))
    check("FIAT (1 row) + SCION (7 rows) -> 8 cars", len(rows) == 8, len(rows))
    fiat = [r for r in rows if r["make"].upper() == "FIAT"]
    check("FIAT row: year / model / colour / row / arrival date",
          len(fiat) == 1 and (fiat[0]["year"], fiat[0]["model"], fiat[0]["_color"], fiat[0]["row"],
                              fiat[0]["dateAdded"]) == (2012, "500", "Silver", "4", "2026-05-10"), fiat)
    check("hash ids with the yard code, unique",
          all(re.fullmatch(r"ujerkit-mulberry-[0-9a-f]{12}(-\d+)?", r["id"]) for r in rows)
          and len({r["id"] for r in rows}) == len(rows), [r["id"] for r in rows])
    check("every row dated, no VIN on the page",
          all(r["dateAdded"] for r in rows) and all(r["vin"] == "" for r in rows))
    check("yard, source, pin (Census match for 4375 State Rd 60, Mulberry FL)",
          all(r["_location"] == "U Jerk It Hwy 60 Pick & Pay - Mulberry" and r["_state"] == "FL"
              and r["_source"] == "ujerkit" for r in rows)
          and abs(site["yards"][0]["lat"] - 27.9230) < 0.002 and abs(site["yards"][0]["lng"] + 82.0296) < 0.002)
    check("no photo invented", all("_photo" not in r for r in rows))
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_ujerkit_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "ujerkit" in js.INDEPENDENT_EXPECTED_SOURCES)
    check("the older tenants keep the headers they had (only S&S and U Jerk It name the scanner)",
          [s for s, c in js.CRUSH_MVC_SITES.items() if c.get("headers") == "yardscout"]
          == ["ssupullit", "ujerkit"])
finally:
    js.requests.get, js.requests.post, js.time.sleep = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
