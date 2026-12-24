#!/usr/bin/env python3
"""No single yard holds up a scan (2026-12-24). Offline: python3 scraper/test_scan_pace.py

- Wilbert's pair sweep stops after WILBERTS_SWEEP_MAX_SEC, keeps the cars of
  the pairs it did not reach, and goes on there next time;
- BYOT's price list is read once a day;
- an independent chain that is still running after INDEP_WAIT_MAX_SEC is left
  out, the others are kept, and an adapter's error still stops the scan."""
import contextlib
import io
import json
import subprocess
import sys
import tempfile
import threading
import time as real_time
import types
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FAILS = []


def check(label, ok, extra=""):
    print(f"{'PASS' if ok else 'FAIL'} {label}{'' if ok else '  ' + str(extra)[:300]}")
    if not ok:
        FAILS.append(label)


def quiet(fn, *a):
    """(result, what it wrote to stderr)"""
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        return fn(*a), err.getvalue()


# ------------------------------------------------------------- Wilbert's
tmp = Path(tempfile.mkdtemp(prefix="pace_"))
today = datetime.now(timezone.utc).date().isoformat()
MODELS = ["ACCORD", "CAMRY", "CIVIC", "COROLLA", "FOCUS", "FUSION", "MALIBU", "TAURUS"]
LOT = {m: [f"{m}{i}" for i in range(3)] for m in MODELS}  # stock numbers on the lots


def row(model, stock):
    return {"StockID": stock, "Make": "X", "Model": model, "Year": 2005, "VIN": "", "YardRow": "7",
            "Location": "bath", "DaysInYard": 3}


js.WILBERTS_CACHE_PATH = tmp / "wilberts_cache.json"
js.WILBERTS_CACHE_PATH.write_text(json.dumps({
    "cursor": 0, "pairs": [["X", m] for m in MODELS],
    "vehicles": {s: {"vin": "", "year": 2005, "make": "X", "model": m, "row": "7", "loc": "bath",
                     "date": today, "seen": today} for m in MODELS for s in LOT[m]}}))
clock = {"t": 1000.0, "per": 240.0}  # every search takes four minutes
asked = []


def fake_post(_session, data):
    if data["search_type"] == "recent":
        return {"vehicleDetails": [row("ACCORD", "NEW1")]}
    clock["t"] += clock["per"]
    asked.append(data["model"])
    if data["model"] in BROKEN:
        return None
    return {"vehicleDetails": [row(data["model"], s) for s in LOT[data["model"]]]}


BROKEN = set()
real_post, js._wilberts_post = js._wilberts_post, fake_post
js.time = types.SimpleNamespace(monotonic=lambda: clock["t"], sleep=lambda s: None, time=real_time.time)
LOT["ACCORD"] = ["ACCORD0", "NEW1"]          # two gone, one new
LOT["TAURUS"] = []                           # gone, but its turn comes later
cars, _ = quiet(js.fetch_wilberts_inventory)
cache = json.loads(js.WILBERTS_CACHE_PATH.read_text())
ids = {c["id"] for c in cars}
check("the sweep stops after 20 minutes (five searches of four minutes)", asked == MODELS[:5], asked)
check("the next scan goes on where it stopped", cache["cursor"] == 5, cache["cursor"])
check("a pair it reached: what left the lot is gone, the new car is in",
      {"wilberts-accord0", "wilberts-new1"} <= ids and not {"wilberts-accord1", "wilberts-accord2"} & ids, sorted(ids))
check("pairs it did not reach keep their cars", {f"wilberts-taurus{i}" for i in range(3)} <= ids, sorted(ids))
asked.clear()
BROKEN = {"MALIBU"}
cars, _ = quiet(js.fetch_wilberts_inventory)
ids = {c["id"] for c in cars}
check("second scan: the rest first, then from the top", asked == MODELS[5:] + MODELS[:2], asked)
check("second scan: the Taurus is gone now, a search that failed changes nothing",
      not any("taurus" in i for i in ids) and {f"wilberts-malibu{i}" for i in range(3)} <= ids, sorted(ids))
clock["per"] = 1.0
asked.clear()
quiet(js.fetch_wilberts_inventory)
check("with quick answers every pair is asked once", sorted(asked) == sorted(set(asked)) and len(asked) == 7, asked)
js._wilberts_post, js.time = real_post, real_time
check("the limit leaves room for the crawl-delay of 10 s", js.WILBERTS_DELAY_SEC == 10.0
      and js.WILBERTS_SWEEP_MAX_SEC >= 60 * js.WILBERTS_DELAY_SEC and js.WILBERTS_SWEEP_MAX_SEC < js.INDEP_WAIT_MAX_SEC)

# ------------------------------------------------------------------ BYOT
js.DATA_DIR, keep_dir = tmp, js.DATA_DIR
calls = []


def fake_byot(path, location=None):
    calls.append(path)
    if path.startswith("/search/parts"):
        return [{"PartType": f"T{i}"} for i in range(200)]
    return [{"variant": f"Part {path}", "part_price": 10, "core_price": 1, "price_type": "standard"}]


class At(datetime):
    hour_now = 0

    @classmethod
    def now(cls, tz=None):
        return datetime(2026, 12, 24, cls.hour_now, 30, tzinfo=tz)


keep_get, keep_dt, js._byot_get, js.datetime = js._byot_get, js.datetime, fake_byot, At
quiet(js.refresh_byot_pricing_file)
check("no price list on file: read at any hour", len(calls) == 201 and len(json.loads((tmp / "byot_pricing.json").read_text())) == 200)
read_at = []
for h in range(24):
    At.hour_now = h
    calls.clear()
    quiet(js.refresh_byot_pricing_file)
    if calls:
        read_at.append(h)
check("with a list on file: only in the four hours of the night", read_at == [6, 7, 8, 9], read_at)
js._byot_get, js.datetime, js.DATA_DIR = keep_get, keep_dt, keep_dir

# ----------------------------------------------------------- one slow chain
gate = threading.Event()
FAST = [{"id": "a", "_source": "a"}]
keep = js.INDEPENDENT_FETCHERS, js.INDEP_WAIT_MAX_SEC, js.INDEPENDENT_EXPECTED_SOURCES
js.INDEPENDENT_EXPECTED_SOURCES, js.INDEP_WAIT_MAX_SEC = {}, 0.4
js.INDEPENDENT_FETCHERS = [("Fast", lambda: FAST), ("Stuck", lambda: gate.wait(30) and [{"id": "s", "_source": "s"}]),
                           ("Quick", lambda: [{"id": "q", "_source": "q"}])]
t0 = real_time.monotonic()
cars, log = quiet(js.fetch_independent_inventory)
check("a chain that hangs is left out, the others are in", [c["id"] for c in cars] == ["a", "q"], cars)
check("it does not hold up the scan, and the log names it",
      real_time.monotonic() - t0 < 5 and js.INDEP_LATE == ["Stuck"] and "not waiting any longer for Stuck" in log, log)
gate.set()
js.INDEP_WAIT_MAX_SEC = 20
cars, log = quiet(js.fetch_independent_inventory)
check("all in time: everything is in, in the fixed order, nobody late",
      [c["id"] for c in cars] == ["a", "s", "q"] and js.INDEP_LATE == [] and not log, (cars, log))
for exc in (ValueError("bug"), TimeoutError("socket")):
    def broken(e=exc):
        raise e
    js.INDEPENDENT_FETCHERS = [("Fast", lambda: FAST), ("Broken", broken)]
    try:
        quiet(js.fetch_independent_inventory)
        got = None
    except Exception as e:  # noqa: BLE001
        got = e
    check(f"an adapter's {type(exc).__name__} still stops the scan", got is exc and js.INDEP_LATE == [], got)
js.INDEPENDENT_FETCHERS, js.INDEP_WAIT_MAX_SEC, js.INDEPENDENT_EXPECTED_SOURCES = keep

# The end of the file: a scan that left a chain behind ends all the same.
src = Path(js.__file__).read_text(encoding="utf-8")
tail = src[src.rindex('if __name__ == "__main__":'):]
prog = ("import os, sys, threading, time, concurrent.futures\nINDEP_LATE = []\n"
        "def main():\n    pool = concurrent.futures.ThreadPoolExecutor(1)\n    pool.submit(time.sleep, 25)\n"
        "    INDEP_LATE.append('Stuck')\n    print('written')\n") + tail
t0 = real_time.monotonic()
r = subprocess.run([sys.executable, "-c", prog], capture_output=True, text=True, timeout=24)
check("a scan that left a chain behind ends at once, with what it printed", r.returncode == 0 and r.stdout == "written\n"
      and real_time.monotonic() - t0 < 10, (r.returncode, r.stdout, r.stderr[-200:]))

print(f"\n{len(FAILS)} FAILURE(S)" if FAILS else "\nall pass")
sys.exit(1 if FAILS else 0)
