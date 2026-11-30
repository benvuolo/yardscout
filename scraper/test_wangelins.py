#!/usr/bin/env python3
"""Wangelin's Auto (Davenport IA) on the yardconnect-pro reader (2026-11-30):
the nonce from the yard's own page, one table-view POST, the scanner's own
name on both requests (new per-tenant "headers" option; older tenants keep
theirs), stock ids, set dates, no photos, registration, pin.
Fixtures: scraper/fixtures/wangelins/ — inventory_search.html (the real page
read 2026-11-30 with its inline scripts removed except the yardconnectPublic
one that carries the nonce) and table_view.html (the real table-view answer,
five rows kept).
Run:  python3 scraper/test_wangelins.py   (offline)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "wangelins"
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
        raise ValueError("not json")


PAGE = (FIX / "inventory_search.html").read_text(encoding="utf-8")
TABLE = (FIX / "table_view.html").read_text(encoding="utf-8")
calls = []


class FakeSession:
    def get(self, url, headers=None, timeout=None, **kw):
        calls.append(("GET", url, dict(headers or {}), None))
        if url != "https://wangelinsparts.com/inventory-search/":
            raise AssertionError(f"unexpected GET {url}")
        return FakeResponse(PAGE)

    def post(self, url, data=None, headers=None, timeout=None, **kw):
        calls.append(("POST", url, dict(headers or {}), dict(data or {})))
        if url != "https://wangelinsparts.com/wp-admin/admin-ajax.php":
            raise AssertionError(f"unexpected POST {url}")
        return FakeResponse(TABLE)


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js.requests.Session, js._indep_cache_raw, js.time.sleep)
js.requests.get, js.requests.post, js.requests.Session = refuse, refuse, FakeSession
js._indep_cache_raw = lambda *a, **k: None
js.time.sleep = lambda *a: None
try:
    site = js.YARDCONNECT_SITES["wangelins"]
    rows = js.fetch_wangelins_inventory()
    check("one GET for the nonce, one table-view POST",
          [(c[0], c[1]) for c in calls] == [("GET", "https://wangelinsparts.com/inventory-search/"),
                                            ("POST", "https://wangelinsparts.com/wp-admin/admin-ajax.php")],
          [(c[0], c[1]) for c in calls])
    check("both requests send the scanner's own name",
          all(c[2].get("User-Agent") == js.YARDSCOUT_UA for c in calls), [c[2].get("User-Agent") for c in calls])
    post = calls[1][3]
    check("the POST is the plugin's own search: nonce from the page, whole lot, table view, no lot",
          post.get("action") == "yardconnect_search_vehicles" and post.get("nonce") == "22cb1b5718"
          and post.get("make") == "all" and post.get("view") == "table" and "lot" not in post, post)
    check("5 fixture rows -> 5 cars", len(rows) == 5, len(rows))
    first = rows[0]
    check("first row: year / make / model / colour / row / set date",
          (first["year"], first["make"], first["model"], first.get("_color"), first["row"], first["dateAdded"])
          == (2014, "Chevrolet", "Impala Limited", "Black", "3", "2026-11-25"), first)
    check("ids come from the thumbnails' stock numbers",
          all(r["id"].startswith("wangelins-") and r["id"][len("wangelins-"):].isdigit() for r in rows),
          [r["id"] for r in rows])
    check("an older set date is kept as the yard gives it",
          any(r["dateAdded"] == "2026-05-13" for r in rows), [r["dateAdded"] for r in rows])
    check("no photo: the tenant has no YardSmart photo site id",
          all(not r.get("_photo") for r in rows) and "wangelins" not in js.YARDSMART_SITE_IDS)
    check("yard, source, pin (Census match for 2272 W River Dr)",
          all(r["_location"] == "Wangelin's Auto - Davenport" and r["_state"] == "IA"
              and r["_source"] == "wangelins" for r in rows)
          and abs(site["yards"][0]["lat"] - 41.5087) < 0.002 and abs(site["yards"][0]["lng"] + 90.6081) < 0.002)
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_wangelins_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "wangelins" in js.INDEPENDENT_EXPECTED_SOURCES)
    check("only this tenant sets the new headers option; the older ones keep the browser headers",
          [s for s, c in js.YARDCONNECT_SITES.items() if c.get("headers") == "yardscout"] == ["wangelins"]
          and all(js._yardconnect_headers(c) is js.HEADERS for s, c in js.YARDCONNECT_SITES.items() if s != "wangelins"))
finally:
    (js.requests.get, js.requests.post, js.requests.Session, js._indep_cache_raw, js.time.sleep) = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
