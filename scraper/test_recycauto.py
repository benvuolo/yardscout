#!/usr/bin/env python3
"""Recyc-Auto (Napierville QC), new reader 2026-11-29: one GET of the yard's
own vehicle list, the scanner's own name, stock ids, the year from the
"Véhicule" text, the ISO arrival date from the cell's data-sort-value, the
row from "Rangée:", the header check, the short-list guard, registration, pin.
Fixture: scraper/fixtures/recycauto/inventory.html (the real page read
2026-11-29, seven rows kept).
Run:  python3 scraper/test_recycauto.py   (offline)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIX = Path(__file__).resolve().parent / "fixtures" / "recycauto"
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


PAGE = (FIX / "inventory.html").read_text(encoding="utf-8")
served = {"text": PAGE, "code": 200}
calls = []


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append((url, dict(headers or {})))
    if url != "https://www.recyc-auto.com/inventaire-des-vehicules/":
        raise AssertionError(f"unexpected request to {url}")
    return FakeResponse(served["text"], served["code"])


def refuse(*a, **k):
    raise AssertionError(f"unexpected request {a[:1]}")


real = (js.requests.get, js.requests.post, js._indep_cache_raw, js.RECYCAUTO_MIN_ROWS)
js.requests.get, js.requests.post = fake_get, refuse
js._indep_cache_raw = lambda *a, **k: None
js.RECYCAUTO_MIN_ROWS = 5   # the fixture keeps 7 of 323 rows
try:
    rows = js.fetch_recycauto_inventory()
    check("one request, to the yard's own vehicle list",
          [c[0] for c in calls] == ["https://www.recyc-auto.com/inventaire-des-vehicules/"], calls)
    check("the reader sends the scanner's own name", calls[0][1].get("User-Agent") == js.YARDSCOUT_UA)
    check("7 fixture rows -> 7 cars", len(rows) == 7, len(rows))
    by = {r["id"]: r for r in rows}
    car = by.get("recycauto-a-4545")
    check("first row: stock id, make / model from the hidden cells, year from 'ACURA CSX 2007'",
          car is not None and (car["make"], car["model"], car["year"]) == ("Acura", "CSX", 2007), car)
    check("arrival date from data-sort-value (Mardi le 17 novembre 2026 -> 2026-11-17)",
          car is not None and car["dateAdded"] == "2026-11-17", car)
    check("row from 'Rangée: 23-07'", car is not None and car["row"] == "23-07", car)
    check("newest arrival in the fixture is 2026-11-28",
          max(r["dateAdded"] for r in rows) == "2026-11-28")
    ram = by.get("recycauto-a-4352")
    check("RAM 1500 2013 (make RAM, model 1500)",
          ram is not None and (ram["make"], ram["model"], ram["year"]) == ("RAM", "1500", 2013), ram)
    check("no VIN on the list, none invented; no photo",
          all(r["vin"] == "" and "_photo" not in r for r in rows))
    check("yard, province, source and pin (the yard's own map link)",
          all(r["_location"] == "Recyc-Auto - Napierville" and r["_state"] == "QC"
              and r["_source"] == "recycauto" for r in rows)
          and abs(js.RECYCAUTO_YARD["lat"] - 45.1962) < 0.002 and abs(js.RECYCAUTO_YARD["lng"] + 73.4265) < 0.002)
    check("registered and in the zero-vehicle alarm",
          any(fn is js.fetch_recycauto_inventory for _l, fn in js.INDEPENDENT_FETCHERS)
          and "recycauto" in js.INDEPENDENT_EXPECTED_SOURCES)

    # Layout change: a renamed column header -> nothing published.
    served["text"] = PAGE.replace("Date d'arrivée", "Arrivée")
    check("a changed header -> no cars", js.fetch_recycauto_inventory() == [])
    served["text"] = PAGE
    # Refusal -> no cars.
    served["code"] = 403
    check("HTTP 403 -> no cars", js.fetch_recycauto_inventory() == [])
    served["code"] = 200
    js.RECYCAUTO_MIN_ROWS = 50
    check("a list shorter than RECYCAUTO_MIN_ROWS is skipped", js.fetch_recycauto_inventory() == [])
finally:
    js.requests.get, js.requests.post, js._indep_cache_raw, js.RECYCAUTO_MIN_ROWS = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
