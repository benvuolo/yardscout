#!/usr/bin/env python3
"""LKQ Pick Your Part reader for the site as redesigned on 2026-12-22.

A made-up pyp.com answers: a yard list, and per yard a list of cars, newest
first, 10 a page, each card carrying its car as JSON. Checked here:
  - a card becomes the same car record as before the redesign (same id form,
    row label, photo code), and our yard names stay;
  - first scan: whole lists; later scans: only the newest pages, the kept list
    fills in the rest; a whole read again after PYP_FULL_HOURS drops the cars
    that left;
  - a page that fails gets one retry, a cut-off read loses no car, a refusal
    (403, bot check) stops the chain, a list that suddenly shrank is asked
    again before it counts;
  - the price page, three yards a run.
Run:  python3 scraper/test_pyp_reader.py   (offline)"""
import contextlib
import html
import io
import json
import re
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote

sys.path.insert(0, str(Path(__file__).resolve().parent))
import db as dbmod  # noqa: E402
import requests  # noqa: E402
import junkyard_scraper as js  # noqa: E402

fails = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {str(detail)[:600]}"))
    if not ok:
        fails.append(name)


class Resp:
    def __init__(self, status, text="", headers=None):
        self.status_code, self.text, self.headers = status, text, headers or {}

    def json(self):
        return json.loads(self.text)

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"{self.status_code} Client Error")


CHALLENGE = "<!DOCTYPE html><html><head><title>Just a moment...</title></head><body></body></html>"


def car(code, n, day="2026-12-20", **kw):
    y, m, d = day.split("-")
    return {"title": "2004 TOYOTA TACOMA", "images": [
                f"https://cdn.pypapps.com/carbuy/CAR-RIGHT_{n}_right_side.jpg?w=500&h=500",
                f"https://cdn.pypapps.com/carbuy/CAR-FRONT-LEFT_{n}_front_left_corner.jpg?w=500&h=500"],
            "color": "Silver", "stockNumber": f"{code}-{n}", "section": "Mix2", "row": "25", "space": "16",
            "vin": f"5TENL42N24Z{n:06d}", "availableDate": f"{m}/{d}/{y}", **kw}


def page_html(cars, more):
    cards = "".join(f'<article class="vehicle-card" data-vehicle="{html.escape(json.dumps(c))}" >'
                    f'<h2>{html.escape(str(c.get("title")))}</h2></article>' for c in cars)
    link = '<a href="?page=2" rel="next" data-next-page>More vehicles</a>' if more else ""
    return f'<html><div id="yard-vehicle-results"><div data-vehicle-grid>{cards}</div>{link}</div></html>'


class Site:
    """The made-up pyp.com: `lots` {slug: [cars, newest first]}; `odd`
    {(slug, page): [answers used up first]}."""
    def __init__(self):
        self.places, self.lots, self.odd, self.asked, self.list_answer = [], {}, {}, [], None

    def yard(self, code, name, slug, n, state="CA"):
        self.places.append({"gyant_iid": code, "public_name": name, "slug": slug, "state": state,
                            "latitude": 34.0, "longitude": -118.0})
        self.lots[slug] = [car(code, 1000 + i) for i in range(n, 0, -1)]

    def get(self, url, params=None, headers=None, timeout=None):
        if url == js.PYP_LOCATIONS_API:
            self.asked.append(("list", params))
            return self.list_answer or Resp(200, json.dumps(self.places))
        slug, page = unquote(url[len(js.PYP_YARD_PAGE):]), (params or {}).get("page", 1)
        self.asked.append((slug, page))
        if self.odd.get((slug, page)):
            ans = self.odd[(slug, page)].pop(0)
            if isinstance(ans, Exception):
                raise ans
            return ans
        lot = self.lots[slug]
        cars = lot[(page - 1) * 10:page * 10]
        if page > 1 and not cars:
            return Resp(404, "not found")
        return Resp(200, page_html(cars, len(cars) == 10))   # as theirs: a full last page still links on

    def pages(self, slug):
        return [p for s, p in self.asked if s == slug]


sleeps = []
js.time.sleep = sleeps.append
js.PYP_STORES_MIN = 1
NOW = datetime(2026, 12, 22, 20, 0, tzinfo=timezone.utc)


def fresh_site():
    tmp = Path(tempfile.mkdtemp())
    dbmod.DB_FILE = tmp / "h.db"
    js.DATA_DIR, js.PYP_STORES_FILE = tmp, tmp / "pyp_stores.json"
    s = Site()
    requests.get = s.get
    js.requests.Session = lambda: s
    return s


def scan(site, hours=0.0, **kw):
    """One scan `hours` after NOW: (cars by id, log)."""
    site.asked.clear()
    sleeps.clear()
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        cars = js.fetch_pyp_inventory(now=NOW + timedelta(hours=hours), **kw)
    return {c["id"]: c for c in cars}, err.getvalue()


# --- a card becomes the car record we always published --------------------------
got, more = js._pyp_page_cars(page_html([car("1263", 274664)], True), "1263")
v = js._pyp_vehicle({"name": "Pick Your Part - Sun Valley", "city": "Sun Valley", "state": "CA",
                     "lat": 34.2, "lng": -118.3}, got[0])
check("card: id is <store code>-<stock>, as before", v["id"] == "1263-274664", v)
check("card: year, make, model, VIN", (v["year"], v["make"], v["model"], v["vin"])
      == (2004, "Toyota", "Tacoma", "5TENL42N24Z274664"), v)
check("card: row label, space, date", (v["row"], v["space"], v["dateAdded"]) == ("Mix2-25", "16", "2026-12-20"), v)
published = js.output_json([dict(v, _vpic=None)], only_matches=False)[0]
ex = js.compact_inventory_v2([published])["_extras"]["1263-274664"]
check("card: the space is published as the car's seventh extra; the row label stays", ex[6:] == ["16"]
      and published["row"] == "Mix2-25", ex)
check("row_space: a number, with a letter or not; 0 and words are no space",
      [js.row_space(x) for x in ("16", " 7 ", "12B", "A4", "0", "00", "", None, "N/A", "TBD", "12-14", "99999")]
      == ["16", "7", "12B", "A4", "", "", "", "", "", "", "", ""])
check("card: photo code from the front-left shot, color", (v["_photo"], v["_color"]) == ("p274664", "Silver"), v)
check("card: a next page is seen", more is True)
got, more = js._pyp_page_cars(page_html([
    car("1263", 7, title='1998 FORD F-150 "XLT"', images=[], section="",
        availableDate="", stockNumber="7"),
    {"title": "no stock number"}], False), "1263")
v = js._pyp_vehicle({"name": "x", "city": "x", "state": "CA", "lat": 0, "lng": 0}, got[0])
check("card without a photo, section, date or code prefix: empty fields, right id",
      len(got) == 1 and (v["_photo"], v["row"], v["dateAdded"], v["id"]) == ("", "25", "", "1263-7") and not more, v)

# --- the ways their photo files are named (real names, looked at 2026-12-22) ------
CDN = "https://cdn.pypapps.com/"
W = "?w=500&h=500"
RULES = [(re.compile(p["code"]), p) for p in json.loads((Path(__file__).resolve().parent / "photo_sources.json").read_text())["sources"]["pyp"]["patterns"]]


def address(code):
    """The photo address the app makes from a code: exactly one rule may fit."""
    fits = [p["large"].replace("{1}", rx.fullmatch(code).group(1)) for rx, p in RULES if rx.fullmatch(code)]
    return fits[0] if len(fits) == 1 else fits


for what, names, code, large in [
    ("usual", ["carbuy/CAR-RIGHT_274664_right_side.jpg", "carbuy/CAR-FRONT-LEFT_274664_front_left_corner.jpg"],
     "p274664", "carbuy/CAR-FRONT-LEFT_274664_front_left_corner.jpg"),
    ("one folder up", ["CAR-FRONT-LEFT_25452885_front_left_corner.jpg", "ENGINE_25452885_hood_open.jpg"],
     "pr25452885", "CAR-FRONT-LEFT_25452885_front_left_corner.jpg"),
    ("all called image", ["CAR-FRONT-LEFT_21575610_image.jpg", "INTERIOR_21575610_image.jpg"],
     "pi21575610", "CAR-FRONT-LEFT_21575610_image.jpg"),
    ("uploaded", ["upload_1707202_639245641955881387.jpeg", "upload_1707202_639245642029352853.jpeg"],
     "pfupload_1707202_639245641955881387.jpeg", "upload_1707202_639245641955881387.jpeg"),
    ("a doubled slash", ["/10001000020356_1710330_639247312003663133.jpeg"],
     "pf10001000020356_1710330_639247312003663133.jpeg", "10001000020356_1710330_639247312003663133.jpeg"),
    ("body part", ["BodyPart_993218_246556_638229428270194308.jpeg"],
     "pfBodyPart_993218_246556_638229428270194308.jpeg", "BodyPart_993218_246556_638229428270194308.jpeg"),
    ("the usual one missing", ["carbuy/CAR-BACK_274664_rear.jpg"], "pfcarbuy/CAR-BACK_274664_rear.jpg", "carbuy/CAR-BACK_274664_rear.jpg"),
]:
    for tail in ("", W):
        got = js._pyp_photo_code([CDN + n + tail for n in names])
        check(f"photo files, {what}: code {code[:12]}..., and back to the same file{' (sized)' if tail else ''}",
              (got, address(got)) == (code, CDN + large), (got, address(got)))
check("photo files: the usual front-left one wins wherever it is in the list",
      js._pyp_photo_code([CDN + "upload_1_639245641955881387.jpeg", CDN + "carbuy/CAR-FRONT-LEFT_5_front_left_corner.jpg"]) == "p5")
check("photo files: another host, another file type, a name that needs escaping, or nothing at all: no photo",
      [js._pyp_photo_code(x) for x in ([ "https://evil.example/upload_1707202_6392.jpeg"], [CDN + "upload_1707202_6392.svg"],
       [CDN + "my car photo.jpg"], [CDN + "a/../../b/upload_1707202.jpg"], [None], [], None, "x")] == [""] * 8)

# --- the yard list: our names stay, bad entries are left out ---------------------
stores = js._parse_pyp_locations([
    {"gyant_iid": "1262", "public_name": "Wilmington", "slug": "1232-blinn-avenue", "state": "CA", "latitude": 33.8, "longitude": -118.2},
    {"gyant_iid": "1263", "public_name": "Sun Valley", "slug": "11201-pendleton-street", "state": "CA", "latitude": "34.2", "longitude": "-118.3"},
    {"gyant_iid": "1263", "public_name": "Twice", "slug": "x", "state": "CA", "latitude": 1, "longitude": 1},
    {"gyant_iid": "", "public_name": "No code", "slug": "y", "state": "CA", "latitude": 1, "longitude": 1},
    {"gyant_iid": "1299", "public_name": "No pin", "slug": "z", "state": "CA", "latitude": None, "longitude": None}])
check("yard list: Wilmington keeps our name Help Yourself, Sun Valley its own",
      [(x["code"], x["name"], x["city"]) for x in stores]
      == [("1262", "Pick Your Part - Help Yourself", "Help Yourself"), ("1263", "Pick Your Part - Sun Valley", "Sun Valley")], stores)
check("...eleven names are kept", len(js.PYP_STORE_NAMES) == 11)
st = js._parse_pyp_locations([{"gyant_iid": "1348", "public_name": "Grand Rapids", "slug": "4676-division-ave-s",
                               "state": "MI", "latitude": 42.673921, "longitude": -85.644744}])[0]
check("...Grand Rapids keeps the pin at its street address, not theirs in the middle of Wayland",
      (st["lat"], st["lng"]) == (42.759964, -85.663324), st)

# --- first scan: every page; an address with spaces works ------------------------
s = fresh_site()
s.yard("1263", "Sun Valley", "11201-pendleton-street", 25)
s.yard("1217", "Chattanooga", "400 Workman Road", 10, "TN")
cars, log = scan(s)
check("first scan: all 35 cars, whole lists", len(cars) == 35 and s.pages("11201-pendleton-street") == [1, 2, 3], s.asked)
check("...exactly 10 cars: page 2 answers 404, which is the end of the list, not a failure",
      s.pages("400 Workman Road") == [1, 2] and "failed" not in log, (s.asked, log))
check("...the full yard list is asked for", s.asked[0] == ("list", {"only_in_use": "0"}), s.asked[0])
check("...a pause after each page but the last", sleeps == [js.PYP_PAGE_PAUSE] * 3, sleeps)
check("...the yard list is saved for a bad day", len(json.loads(js.PYP_STORES_FILE.read_text())["stores"]) == 2)

# --- next scan: one new car, one gone: newest page only --------------------------
s.lots["11201-pendleton-street"].insert(0, car("1263", 2001, "2026-12-22"))
gone = s.lots["11201-pendleton-street"].pop()["stockNumber"]
cars, log = scan(s, 4)
check("4 h later: the new car is there after two pages, the rest from the kept list",
      "1263-2001" in cars and len(cars) == 36 and s.pages("11201-pendleton-street") == [1, 2], (len(cars), s.asked))
check("...the car that left still stands", gone in cars)
check("...the log counts the new car", "1 new since the kept lists" in log, log)
cars, log = scan(s, 8)
check("nothing new: one page a yard", s.pages("11201-pendleton-street") == [1] and len(cars) == 36, s.asked)

# --- a day later: a whole read again, the car that left goes ----------------------
cars, log = scan(s, 24)
check("a day later: read whole, the car that left is gone", gone not in cars and len(cars) == 35
      and s.pages("11201-pendleton-street") == [1, 2, 3], (len(cars), s.asked))

# --- room for whole reads runs out: longest-unread first --------------------------
s = fresh_site()
for i, n in enumerate((30, 30, 30)):
    s.yard(str(1301 + i), f"Yard{i}", f"slug-{i}", n)
js.PYP_PAGES_PER_SCAN = 2 * js.PYP_PAGES_UNKNOWN
cars, log = scan(s)
check("first scan, room for two: the third yard is left to its last copy",
      len(cars) == 60 and not s.pages("slug-2") and "1 left to their last copy" in log, (len(cars), log))
cars, log = scan(s, 4)
check("...and read whole in the next", len(cars) == 90 and s.pages("slug-2") == [1, 2, 3, 4] and s.pages("slug-0") == [1], s.asked)
js.PYP_PAGES_PER_SCAN = 1800

# --- failures: one retry; a cut-off read loses nothing and is asked again ---------
s = fresh_site()
s.yard("1263", "Sun Valley", "sv", 25)
s.odd[("sv", 2)] = [Resp(503)]
cars, log = scan(s)
check("503 then 200: every car, one retry pause", len(cars) == 25 and s.pages("sv") == [1, 2, 2, 3]
      and js.PYP_RETRY_WAIT in sleeps, (len(cars), s.asked))
s.lots["sv"].insert(0, car("1263", 3000, "2026-12-23"))
s.odd[("sv", 3)] = [requests.Timeout("a"), requests.Timeout("b")]
cars, log = scan(s, 24)
check("a whole read cut off at page 3: no car lost, the new one is in", len(cars) == 26 and "1263-3000" in cars, len(cars))
check("...the log says why", "page 3 failed (Timeout (after one retry)); 20 cars read" in log, log)
cars, log = scan(s, 28)
check("...and it is read whole again next scan", s.pages("sv") == [1, 2, 3] and len(cars) == 26, s.asked)
s.lots["sv"].insert(0, car("1263", 3001, "2026-12-23"))
s.odd[("sv", 2)] = [Resp(200, page_html([], True))]
cars, log = scan(s, 52)
check("an empty page where the next cars should be: not the end of the list, no car lost",
      len(cars) == 27 and "page 2 came without cars" in log, (len(cars), log))
cars, log = scan(s, 53)
check("...and it is read whole again next scan", len(cars) == 27 and s.pages("sv") == [1, 2, 3], (len(cars), s.asked))
s.odd[("sv", 1)] = [Resp(200, page_html([], False).replace(
    "</div></div>", '<article class="vehicle-card" data-vehicle="[1]"></article></div></div>'))]
cars, log = scan(s, 54)
check("a card that is not a car record: that yard is left to its last copy, the scan goes on",
      not cars and "AttributeError" in log, log)
s.odd[("sv", 1)] = [Resp(429, headers={"Retry-After": "7"})]
scan(s, 55)
check("429 with Retry-After 7: waits 7 s, then reads", 7.0 in sleeps and s.pages("sv") == [1, 1], (sleeps, s.asked))
s.odd[("sv", 1)] = [Resp(429, headers={"Retry-After": "600"})]
cars, log = scan(s, 56)
check("429 with Retry-After 600: not asked again; the yard is left to its last copy",
      s.pages("sv") == [1] and not cars and "Retry-After 600" in log, (s.asked, log))

s = fresh_site()
s.yard("1263", "Sun Valley", "sv", 25)
s.odd[("sv", 2)] = [Resp(500), Resp(500)]
cars, log = scan(s)
check("a first read cut off with nothing kept: the yard is left to its last copy, not shown in part",
      not cars and "page 2 failed (HTTP 500 (after one retry)); 10 cars read" in log, (len(cars), log))
cars, log = scan(s, 4)
check("...and read whole next scan", len(cars) == 25, len(cars))

# --- refusals end the chain (rule 2) ----------------------------------------------
for name, ans in (("403", lambda: Resp(403)), ("a bot check page", lambda: Resp(200, CHALLENGE))):
    s = fresh_site()
    for i in range(9):
        s.yard(str(1401 + i), f"Y{i}", f"r-{i}", 5)
        s.odd[(f"r-{i}", 1)] = [ans(), ans()]
    js.os.environ["PYP_WORKERS"] = "1"
    cars, log = scan(s)
    del js.os.environ["PYP_WORKERS"]
    asked = [a for a in s.asked if a[0] != "list"]
    check(f"{name}: three refusals in a row and nothing more is asked", len(asked) == js.PYP_STOP_AFTER and not cars
          and "nothing more is asked in this scan" in log, (asked, log))
s = fresh_site()
s.yard("1263", "Sun Valley", "sv", 25)
s.odd[("sv", 1)] = [Resp(404)]
cars, log = scan(s)
check("404: that yard only, no retry", s.pages("sv") == [1] and not cars and "HTTP 404" in log
      and "nothing more" not in log, (s.asked, log))

# --- a list that suddenly shrank is asked again before it counts ------------------
s = fresh_site()
s.yard("1263", "Sun Valley", "sv", 60)
scan(s)
full = s.lots["sv"]
s.lots["sv"] = full[:20]
cars, log = scan(s, 24)
check("60 cars, then 20: the kept cars stay for now", len(cars) == 60 and "asked again next scan" in log, (len(cars), log))
s.lots["sv"] = full
cars, log = scan(s, 28)
check("...back to 60: it was a half-loaded list", len(cars) == 60 and s.pages("sv") == [1, 2, 3, 4, 5, 6, 7], (len(cars), s.asked))
s.lots["sv"] = full[:20]
scan(s, 52)
cars, log = scan(s, 56)
check("20 cars twice in a row: believed", len(cars) == 20 and "asked again" not in log, (len(cars), log))

# --- the yard list call fails: the saved list is used; none saved: nothing asked ---
s.list_answer = Resp(404, "gone")
cars, log = scan(s, 60)
check("yard list 404: last known list, cars read as usual", len(cars) == 20 and "store list failed" in log
      and s.pages("sv") == [1], (len(cars), log))
js.PYP_STORES_FILE.unlink()
cars, log = scan(s, 61)
check("...no saved list: no car page is asked", not cars and [a[0] for a in s.asked] == ["list"], s.asked)
s.list_answer = Resp(200, CHALLENGE)
cars, log = scan(s, 62)
check("...a page that is not JSON is a failed list, not a crash", not cars and "Just a moment" in log, log)

# --- a yard with no cars (their list has one yard we never saw) --------------------
s = fresh_site()
s.yard("1286", "Oceanside", "oc", 0)
scan(s)
cars, log = scan(s, 4)
check("an empty yard: one page a scan, no cars, no complaint", not cars and s.pages("oc") == [1]
      and "1 newest pages" in log, (s.asked, log))
s.lots["oc"] = [car("1286", 5)]
cars, log = scan(s, 8)
check("...and its first car shows", list(cars) == ["1286-5"], cars)

# --- prices -----------------------------------------------------------------------


def price_page(rows):
    tr = "".join(f'<tr class="yard-prices__row" data-part-name="{html.escape(n)}" data-part-code="1">'
                 f'<td class="yard-prices__td" data-part-label>{html.escape(n)}</td>'
                 + "".join(f'<td class="yard-prices__td yard-prices__td--number">{c}</td>' for c in cells) + "</tr>"
                 for n, cells in rows)
    return f"<main><table><tbody>{tr}</tbody></table></main>"


keep = sorted(js.PYP_PRICE_DESCRIPTIONS)
got = js._pyp_page_prices(price_page([
    ("ACTUATOR", ("$23.40", "$18.00", "–", "$5.40")), ("BATTERY (HYBRID BATTERY)", ("$1,642.41", "$1,542.41", "$50.00", "$50.00")),
    ("ENGINE GAS 4 CYL", ("$300.00", "$250.00", "$50.00", "–")), ("HEADLIGHT", ("–", "–", "–", "–"))]))
check("prices: price and core deposit, thousands too; parts we do not carry are left out",
      got == {"ACTUATOR": {"price": 18.0, "core": 0}, "BATTERY (HYBRID BATTERY)": {"price": 1542.41, "core": 50.0}}, got)

s = fresh_site()
for i in range(5):
    s.yard(str(1501 + i), f"P{i}", f"p-{i}", 1)
price_file = js.DATA_DIR / "pyp_pricing.json"
price_file.write_text(json.dumps({"Pick Your Part - P4": {"ACTUATOR": {"price": 1.0, "core": 0}},
                                  "Pick Your Part - P0": {"ACTUATOR": {"price": 2.0, "core": 0}}}))
price_asked = []


def price_get(url, params=None, headers=None, timeout=None):
    if url.startswith(js.PYP_PRICES_PAGE):
        slug = url[len(js.PYP_PRICES_PAGE):]
        price_asked.append(slug)
        if slug == "p-1":
            return Resp(200, CHALLENGE)
        return Resp(200, price_page([(n, ("$9.00", "$7.50", "$1.00", "–")) for n in keep]))
    return s.get(url, params, headers, timeout)


requests.get = price_get
with contextlib.redirect_stderr(io.StringIO()) as err:
    js.refresh_pyp_pricing_file(now=NOW)
    first = list(price_asked)
    js.refresh_pyp_pricing_file(now=NOW + timedelta(hours=4))
out = json.loads(price_file.read_text())
check("prices: three yards a run, the longest-unread first", first == ["p-0", "p-1", "p-2"]
      and price_asked[3:] == ["p-3", "p-4", "p-0"], price_asked)
check("...new prices in, a page that is no price list changes nothing",
      out["Pick Your Part - P4"][keep[0]] == {"price": 7.5, "core": 1.0} and "Pick Your Part - P1" not in out, list(out))

print(f"\n{len(fails)} FAILURE(S)" if fails else "\nall passed")
sys.exit(1 if fails else 0)
