#!/usr/bin/env python3
"""Pic N Save (Stoney Creek ON), new reader 2026-12-14: the yard's own search
form, one POST per make in its make list, the scanner's own name, 3 s apart,
stock ids, row, no date and no VIN invented (the site shows neither), the
City check, the header check, a make answering for another make, no partial
lot, the short-list guard, registration, pin.
Fixtures: scraper/fixtures/picnsave/ form.html (the search page, 76 makes),
ford.html and honda.html (two real result pages, 3 and 2 rows kept),
empty.html (the real answer for a make with no cars: AMC). Read 2026-12-14,
scripts and styles removed.
Run:  python3 scraper/test_picnsave.py   (offline)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "picnsave"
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


FORM = (FIX / "form.html").read_text(encoding="utf-8")
RESULTS = {"Ford": (FIX / "ford.html").read_text(encoding="utf-8"),
           "Honda": (FIX / "honda.html").read_text(encoding="utf-8")}
EMPTY = (FIX / "empty.html").read_text(encoding="utf-8")
state = {"form": FORM, "fail_make": None, "override": {}}
gets, posts, sleeps = [], [], []


class FakeSession:
    def get(self, url, headers=None, timeout=None, **kw):
        gets.append((url, dict(headers or {})))
        if url != "https://picnsave.ca/vehicle-inventory/":
            raise AssertionError(f"unexpected GET {url}")
        return FakeResponse(state["form"])

    def post(self, url, data=None, headers=None, timeout=None, **kw):
        posts.append((url, dict(data or {}), dict(headers or {})))
        if url != "https://picnsave.ca/inventory-search-results//":
            raise AssertionError(f"unexpected POST {url}")
        mk = data["make"]
        if mk == state["fail_make"]:
            return FakeResponse("busy", 503)
        return FakeResponse(state["override"].get(mk, RESULTS.get(mk, EMPTY)))


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.Session, js.requests.get, js.requests.post, js.time.sleep, js.PICNSAVE_MIN_ROWS)
js.requests.Session = FakeSession
js.requests.get, js.requests.post = refuse, refuse
js.time.sleep = lambda s=0, *a: sleeps.append(s)
js.PICNSAVE_MIN_ROWS = 3   # the fixtures keep 5 of 851 cars
try:
    makes = js._picnsave_makes(FORM)
    rows = js.fetch_picnsave_inventory()
    check("the form's make list is read (76 makes)", len(makes) == 76 and "Ford" in makes, len(makes))
    check("one GET of the form, then one POST per make, nothing else",
          len(gets) == 1 and len(posts) == 76 and [p[1]["make"] for p in posts] == makes)
    check("each POST asks for one make with blank year and model",
          all(p[1]["caryear"] == "" and p[1]["model"] == "" for p in posts))
    check("every request sends the scanner's own name",
          {g[1].get("User-Agent") for g in gets} | {p[2].get("User-Agent") for p in posts} == {js.YARDSCOUT_UA})
    check("3 s between POSTs", sleeps == [3.0] * 76 and js.PICNSAVE_DELAY_SEC >= 3.0, sleeps[:3])
    check("3 Fords + 2 Hondas -> 5 cars (the other makes answer with no table)", len(rows) == 5, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("picnsave-stk031027")
    check("first Ford: stock id, year / make / model / row",
          car is not None and (car["year"], car["make"], car["model"], car["row"])
          == (2017, "FORD", "C-Max Energi", "20"), car)
    check("no date and no VIN invented (the site shows neither); no photo",
          all(r["dateAdded"] == "" and r["vin"] == "" and "_photo" not in r for r in rows))
    check("yard, province, source and pin (the yard's own map embed)",
          all(r["_location"] == "Pic N Save - Stoney Creek" and r["_state"] == "ON"
              and r["_source"] == "picnsave" for r in rows)
          and abs(js.PICNSAVE_YARD["lat"] - 43.2286) < 0.002 and abs(js.PICNSAVE_YARD["lng"] + 79.6991) < 0.002)
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_picnsave_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "picnsave" in js.INDEPENDENT_EXPECTED_SOURCES)

    # A row from another city is skipped, never guessed.
    state["override"] = {"Honda": RESULTS["Honda"].replace("STONEY CREEK", "HAMILTON EAST", 1)}
    rows2 = js.fetch_picnsave_inventory()
    check("a row from another city is skipped", len(rows2) == 4, len(rows2))
    # The site matches makes as substrings: "Rover" also returns LAND ROVER
    # (first scan 2026-12-14 published 0 cars over this). Accepted, and the
    # same cars under "Land Rover" are counted once (stock-number dedupe).
    lr = (RESULTS["Honda"].replace("HONDA", "LAND ROVER")
          .replace("STK032410", "STK033284").replace("STK033137", "STK033248"))
    state["override"] = {"Rover": lr, "Land Rover": lr}
    rows3 = js.fetch_picnsave_inventory()
    lr_ids = [r["id"] for r in rows3 if r["make"].upper() == "LAND ROVER"]
    check("'Rover' answering with LAND ROVER rows is accepted, each car once",
          len(rows3) == 7 and len(lr_ids) == 2 and len(set(lr_ids)) == 2, (len(rows3), lr_ids))
    check("whole-word make match only",
          js._picnsave_make_matches("Rover", "LAND ROVER") and js._picnsave_make_matches("Ford", "FORD")
          and js._picnsave_make_matches("Land Rover", "LAND  ROVER")
          and not js._picnsave_make_matches("Kia", "NIKIA") and not js._picnsave_make_matches("Ford", "LINCOLN")
          and not js._picnsave_make_matches("", "FORD"))
    # A make answering with another make's cars -> nothing published.
    state["override"] = {"Acura": RESULTS["Ford"]}
    check("a make answering for another make -> no cars", js.fetch_picnsave_inventory() == [])
    # A changed result header -> nothing published.
    state["override"] = {"Ford": RESULTS["Ford"].replace("Stock Number", "Stock")}
    check("a changed result header -> no cars", js.fetch_picnsave_inventory() == [])
    state["override"] = {}
    # One POST failing -> no partial lot.
    state["fail_make"] = "Honda"
    check("a POST failing -> no cars (no partial lot)", js.fetch_picnsave_inventory() == [])
    state["fail_make"] = None
    # The form losing its make list -> nothing published.
    state["form"] = FORM.replace('name="make"', 'name="brand"')
    check("no make list on the form -> no cars", js.fetch_picnsave_inventory() == [])
    state["form"] = FORM
    js.PICNSAVE_MIN_ROWS = 300
    check("a list shorter than PICNSAVE_MIN_ROWS is skipped", js.fetch_picnsave_inventory() == [])
finally:
    (js.requests.Session, js.requests.get, js.requests.post, js.time.sleep, js.PICNSAVE_MIN_ROWS) = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
