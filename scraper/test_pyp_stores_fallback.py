#!/usr/bin/env python3
"""LKQ Pick Your Part: when the store-list page fails (2026-12-22).

The 12-22 scans stopped at "store list failed: 404 Client Error: Not Found for
url: https://www.pyp.com/inventory" (we ask /inventory/), so all 60 yards were
carried by stale-keep. Now:
  a. the failure names the redirect chain, status, size, first bytes and title,
     from the response we already have (no extra request);
  b. the last known store list is used (docs/data/pyp_stores.json, written by
     every good read; else codes from the history DB plus our own published
     yard list), and the SAME inventory call is made once to the first yard.
     If that yard is refused (an error status or a page without inventory
     markup, e.g. a challenge page) the whole chain stops. No retry with other
     headers, no other route (CLAUDE.md rule 2).
All pages below are made up; no real store codes or cars.
Run:  python3 scraper/test_pyp_stores_fallback.py   (offline)"""
import contextlib
import io
import json
import sqlite3
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import db as dbmod  # noqa: E402
import junkyard_scraper as js  # noqa: E402

fails = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)


class Resp:
    def __init__(self, status, text="", url="", history=None):
        self.status_code, self.text, self.url = status, text, url
        self.history = history or []
        self.headers = {}
        self.content = text.encode()

    def raise_for_status(self):
        if self.status_code >= 400:
            raise js.requests.HTTPError(f"{self.status_code} Client Error")


def store_page(codes):
    opts = "".join(
        f'<option value="{c}" data-state="California" data-lat="34.{c}" '
        f'data-lng="-118.{c}" data-name="Pick Your Part - Town{c}">x</option>' for c in codes)
    return f"<html><title>Inventory</title><select>{opts}</select></html>"


def inv_page(code, n):
    rows = "".join(
        f'<div class="pypvi_resultRow" id="{code}-{i}"><div class="pypvi_ymm">2004 Toyota Tacoma</div>'
        f'<div class="pypvi_available"><time datetime="2026-12-20T00:00:00">x</time></div></div>'
        for i in range(n))
    return f"<div>{rows}</div>"


NOT_FOUND = Resp(404, '<!DOCTYPE html><html><head><title>Page Not Found | Example</title></head>'
                      '<body>gone</body></html>', "https://www.pyp.com/inventory",
                 history=[Resp(301, "", "https://www.pyp.com/inventory/")])
CHALLENGE = '<!DOCTYPE html><html><head><title>Just a moment...</title></head><body></body></html>'

state = {"store_resp": None, "inv": {}}
store_calls, inv_calls = [], []


def fake_get(url, *a, **kw):
    store_calls.append(url)
    return state["store_resp"]


class FakeSession:
    def get(self, url, params=None, headers=None, timeout=None):
        inv_calls.append((params["store"], params["page"]))
        ans = state["inv"].get(params["store"])
        if ans is None:
            return Resp(200, "<div></div>")
        return ans if params["page"] == 0 else Resp(200, "<div></div>")


tmp = Path(tempfile.mkdtemp())
real = (js.requests.get, js.requests.Session, js.PYP_STORES_FILE, js.DATA_DIR,
        dbmod.DB_FILE, js.time.sleep)
js.requests.get = fake_get
js.requests.Session = FakeSession
js.PYP_STORES_FILE = tmp / "pyp_stores.json"
js.DATA_DIR = tmp
dbmod.DB_FILE = tmp / "none.db"
js.time.sleep = lambda *a, **k: None


def run(fn):
    store_calls.clear()
    inv_calls.clear()
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        try:
            out = fn()
        except Exception as e:  # noqa: BLE001
            out = e
    return out, err.getvalue()


try:
    # --- a. the store-list failure is named, from the one response ----------
    state["store_resp"] = NOT_FOUND
    out, log = run(js.fetch_pyp_stores)
    msg = str(out)
    check("store list 404: raises PypStoreListError", isinstance(out, js.PypStoreListError), repr(out))
    check("...message carries the redirect chain",
          "301 https://www.pyp.com/inventory/ -> 404 https://www.pyp.com/inventory" in msg, msg)
    check("...and status, size and title", "HTTP 404" in msg and "title 'Page Not Found | Example'" in msg, msg)
    check("...from one request", len(store_calls) == 1, store_calls)
    check("...to the page the site moved to on 2026-12-22",
          store_calls == ["https://www.pyp.com/yard-inventory/"], store_calls)
    check("...and no last-known file written", not js.PYP_STORES_FILE.exists())

    state["store_resp"] = Resp(200, "<html><title>Shop</title></html>", "https://www.pyp.com/inventory/")
    out, _ = run(js.fetch_pyp_stores)
    check("200 page without store options: also an error, not an empty list",
          isinstance(out, js.PypStoreListError) and "no stores on the page" in str(out), repr(out))
    check("...and it names the markers the page still has",
          "markers <option 0, data-lat 0" in str(out), str(out))

    # --- the redesigned page: its addresses are logged, from the page itself -
    page = ('<html><title>Vehicle Inventory | Pick Your Part</title><script src="/assets/vendor.js"></script>'
            '<script src="/assets/inventory-app.js"></script><script src="https://cdn.example.com/inventory.js"></script>'
            '<script>fetch("/api/yards/list?state=CA"); var t = "secret words / here";</script><img src="/inventory/a.png"></html>')
    state["store_resp"] = Resp(200, page, "https://www.pyp.com/yard-inventory/")
    err = io.StringIO()
    store_calls.clear()
    with contextlib.redirect_stderr(err):
        js._pyp_log_redesign(page)
    log = err.getvalue()
    check("redesign: the page's data address is logged", "/api/yards/list?state=CA" in log, log)
    check("...no images and no other text", "a.png" not in log and "secret words" not in log, log)
    check("...only pyp.com's own scripts are read, the inventory one first",
          store_calls == ["https://www.pyp.com/assets/inventory-app.js", "https://www.pyp.com/assets/vendor.js"], store_calls)
    state["store_resp"] = Resp(403, CHALLENGE, "https://www.pyp.com/assets/inventory-app.js")
    store_calls.clear()
    with contextlib.redirect_stderr(io.StringIO()):
        js._pyp_log_redesign(page)
    check("...a refused script ends it (one request)", len(store_calls) == 1, store_calls)
    state["store_resp"] = Resp(200, CHALLENGE, "https://www.pyp.com/yard-inventory/")
    out, log = run(js.fetch_pyp_inventory)
    check("a bot-check page is not looked into", "page scripts" not in log and len(store_calls) == 1, (log, store_calls))

    # --- prices: a refresh that lost most yards keeps the saved file --------
    price_file = tmp / "pyp_pricing.json"
    price_file.write_text('{"Pick Your Part - Town1001":{"x":{"price":1,"core":0}}}')
    before = price_file.read_text()
    state["store_resp"] = Resp(404, "gone", "https://www.pyp.com/x")
    out, log = run(lambda: js.refresh_pyp_pricing_file(
        [{"code": "1001", "name": "Pick Your Part - Town1001"}, {"code": "1002", "name": "Pick Your Part - Town1002"}]))
    check("price API failing everywhere: the saved price file is kept",
          price_file.read_text() == before and "keeping existing file" in log, log)

    # --- a good read saves the last-known list --------------------------------
    codes = [str(1000 + i) for i in range(45)]
    state["store_resp"] = Resp(200, store_page(codes), "https://www.pyp.com/inventory/")
    out, _ = run(js.fetch_pyp_stores)
    saved = json.loads(js.PYP_STORES_FILE.read_text()) if js.PYP_STORES_FILE.exists() else {}
    check("good read: 45 stores parsed", isinstance(out, list) and len(out) == 45, out)
    check("...and saved to pyp_stores.json with a basis and time",
          len(saved.get("stores", [])) == 45 and saved.get("savedAt") and saved.get("basis"), saved.keys())
    small = tmp / "small.json"
    js.PYP_STORES_FILE, keep = small, js.PYP_STORES_FILE
    state["store_resp"] = Resp(200, store_page(["2001", "2002"]), "https://www.pyp.com/inventory/")
    run(js.fetch_pyp_stores)
    check("a list under PYP_STORES_MIN is not saved as last known", not small.exists())
    js.PYP_STORES_FILE = keep

    # --- b. store list fails, last-known file, first yard refused -----------
    state["store_resp"] = NOT_FOUND
    state["inv"] = {"1000": Resp(403, CHALLENGE)}
    out, log = run(js.fetch_pyp_inventory)
    check("fallback + first yard 403: 0 vehicles", out == [], out)
    check("...one store-list GET and ONE inventory call, nothing else",
          len(store_calls) == 1 and inv_calls == [("1000", 0)], (store_calls, inv_calls))
    check("...log names the last-known list and the refusal",
          "last-known list of 45 yards" in log and "refused" in log and "HTTP 403" in log, log)

    state["inv"] = {"1000": Resp(200, CHALLENGE)}
    out, log = run(js.fetch_pyp_inventory)
    check("fallback + first yard answers 200 with a challenge page: stops after one call",
          out == [] and inv_calls == [("1000", 0)] and "Just a moment" in log, (inv_calls, log))

    # --- b. first yard answers: every yard read with the usual call ----------
    state["inv"] = {c: Resp(200, inv_page(c, 3)) for c in codes}
    out, log = run(js.fetch_pyp_inventory)
    check("fallback + first yard OK: all 45 yards read (3 cars each)",
          isinstance(out, list) and len(out) == 135, len(out) if isinstance(out, list) else out)
    check("...same inventory call per yard (page 0 each, first yard asked twice: gate + read)",
          sorted(set(inv_calls)) == sorted((c, 0) for c in codes) and len(inv_calls) == 46, len(inv_calls))
    check("...cars carry the saved place", out and out[0]["_city"] == "Town1000" and out[0]["_state"] == "CA",
          out[:1])

    # --- the normal path is unchanged: no gate call ----------------------------
    state["store_resp"] = Resp(200, store_page(codes), "https://www.pyp.com/inventory/")
    out, log = run(js.fetch_pyp_inventory)
    check("store list OK: no gate request, 45 page-0 calls", len(inv_calls) == 45 and len(out) == 135,
          len(inv_calls))
    check("...and no 'last-known' line", "last-known" not in log, log)

    # --- b. no file yet: codes from the history DB + published yard list ------
    js.PYP_STORES_FILE.unlink()
    dbp = tmp / "hist.db"
    dbmod.DB_FILE = dbp
    con = sqlite3.connect(dbp)
    con.executescript(dbmod._SCHEMA)
    now = datetime.now(timezone.utc)
    recent = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    old = (now - timedelta(days=90)).strftime("%Y-%m-%dT%H:%M:%SZ")
    rows = []
    for i in range(5):
        rows.append(("Pick Your Part - Alpha", f"7001-{i}", recent))
    rows.append(("Pick Your Part - Alpha", "7999-1", recent))        # stray: minority code
    for i in range(3):
        rows.append(("Pick Your Part - Beta", f"7002-{i}", recent))
    for i in range(9):
        rows.append(("Pick Your Part - Beta", f"7888-{i}", old))      # code from months ago
    rows.append(("Pick Your Part - Closed", "7003-1", recent))        # not in the published list
    for loc, vid, seen in rows:
        con.execute("INSERT INTO vehicles (key, source, vehicle_id, location, first_seen, last_seen) "
                    "VALUES (?,?,?,?,?,?)", (f"unknown:{vid}", "unknown", vid, loc, seen, seen))
    con.commit()
    con.close()
    (tmp / "inventory_live.json").write_text(json.dumps({"yards": [
        ["Pick Your Part - Alpha", "Alpha", "TX", 30.1, -97.1, 0, "", "", "", None, None],
        ["Pick Your Part - Beta", "Beta", "FL", 27.1, -82.1, 0, "", "", "", None, None],
        ["Pick-n-Pull - Gamma", "Gamma", "CA", 37.0, -121.0, 0, "", "", "", None, None]]}))
    got, basis = js._pyp_last_known_stores()
    check("history fallback: codes by majority of recent cars, places from the published list",
          got == [{"code": "7001", "name": "Pick Your Part - Alpha", "city": "Alpha", "state": "TX",
                   "lat": 30.1, "lng": -97.1},
                  {"code": "7002", "name": "Pick Your Part - Beta", "city": "Beta", "state": "FL",
                   "lat": 27.1, "lng": -82.1}] and "history" in basis, (got, basis))

    # --- nothing to fall back on: no inventory request at all ----------------
    state["store_resp"] = NOT_FOUND
    dbmod.DB_FILE = tmp / "missing.db"
    (tmp / "inventory_live.json").unlink()
    out, log = run(js.fetch_pyp_inventory)
    check("no last-known list anywhere: 0 vehicles and no inventory call",
          out == [] and inv_calls == [] and "no last-known store list" in log, (inv_calls, log))
finally:
    (js.requests.get, js.requests.Session, js.PYP_STORES_FILE, js.DATA_DIR,
     dbmod.DB_FILE, js.time.sleep) = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
