#!/usr/bin/env python3
"""VIN decode schema-upgrade test suite — standalone, no network.

Covers _vpic_incremental_queue (new-VIN priority, old-schema upgrade queue,
cap budgeting) and the db.py persistence semantics the upgrade relies on
(replace=True overwrites, default never does; forced gz export). Run:

    python3 scraper/test_vin_schema_upgrade.py
"""
import json
import gzip
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402
import db  # noqa: E402

FAILS: list[str] = []


def check(name: str, cond: bool, detail: str = ""):
    tag = "ok  " if cond else "FAIL"
    print(f"{tag} {name}" + (f"  [{detail}]" if detail and not cond else ""))
    if not cond:
        FAILS.append(name)


OLD = {"trim": "LT", "trimQuality": "usable"}                    # pre-engine schema
NEW = {"trim": "LT", "trimQuality": "usable", "engine": "5.3L 8-cyl"}
NEW_EMPTY = {"trim": "", "trimQuality": "", "engine": ""}        # decoded, vPIC had no engine

# --- queue: never-seen VINs always win the cap ----------------------------
vin_newest = {"NEW1": "2026-10-25", "NEW2": "2026-10-26",
              "OLD1": "2026-10-24", "OLD2": "2026-10-23", "DONE": "2026-10-22"}
cached = {"OLD1": dict(OLD), "OLD2": dict(OLD), "DONE": dict(NEW)}

todo, up, n_new, n_stale = js._vpic_incremental_queue(vin_newest, cached, cap=3)
check("new VINs decoded newest-first", todo == ["NEW2", "NEW1"], str(todo))
check("leftover budget goes to old-schema upgrades, newest-first",
      up == ["OLD1"], str(up))
check("totals reported", (n_new, n_stale) == (2, 2), f"{n_new},{n_stale}")

todo, up, _, _ = js._vpic_incremental_queue(vin_newest, cached, cap=10)
check("big cap takes every new VIN and every old-schema VIN",
      todo == ["NEW2", "NEW1"] and up == ["OLD1", "OLD2"], f"{todo} {up}")
check("new-schema entries are never re-queued", "DONE" not in todo + up)

todo, up, _, _ = js._vpic_incremental_queue(vin_newest, cached, cap=2)
check("cap exhausted by new VINs leaves no upgrade budget",
      todo == ["NEW2", "NEW1"] and up == [], f"{todo} {up}")

todo, up, _, _ = js._vpic_incremental_queue(vin_newest, cached, cap=0)
check("cap 0 decodes nothing", todo == [] and up == [])

# empty-string engine (vPIC had no displacement) is NEW schema — never requeue,
# or every scan would re-decode the same hopeless VINs forever
todo, up, _, n_stale = js._vpic_incremental_queue(
    {"E1": "2026-10-26"}, {"E1": dict(NEW_EMPTY)}, cap=10)
check("empty-engine (new schema) decode is not re-queued",
      up == [] and n_stale == 0, f"{up} {n_stale}")

# --- which VINs count: every one, with or without a set-out date ----------
V = ["4TAWN72N0XZ420001", "4TAWN72N0XZ420002", "4TAWN72N0XZ420003"]
got = js._vins_newest([
    {"vin": V[0], "dateAdded": ""}, {"vin": V[1].lower(), "dateAdded": None}, {"vin": V[2], "dateAdded": "2026-12-20"},
    {"vin": V[2], "dateAdded": "2026-12-22"}, {"vin": V[2], "dateAdded": ""}, {"vin": "TOO-SHORT"}, {"vin": None}, {}])
check("a car with no set-out date still counts (yards that publish none)", got == {V[0]: "", V[1]: "", V[2]: "2026-12-22"}, str(got))
check("...and is decoded after the dated ones", js._vpic_incremental_queue(got, {}, cap=10)[0] == [V[2], V[0], V[1]])

# --- a batch NHTSA refuses for a moment is tried again --------------------
class _Reply:
    def __init__(self, vins): self.vins = vins
    def raise_for_status(self): pass
    def json(self): return {"Results": [{"VIN": v, "DisplacementL": "2.7", "EngineCylinders": "4"} for v in self.vins]}


def nhtsa(answers):
    """requests.post stand-in: one True (answers) or False (503) per call."""
    calls = []
    def post(url, data=None, headers=None, timeout=0):
        calls.append(data["data"].split(";"))
        if not answers.pop(0):
            raise OSError("503")
        return _Reply(calls[-1])
    return calls, post


real = (js.requests.post, js.time.sleep, js.VPIC_BATCH_SIZE)
waits: list[float] = []
js.time.sleep, js.VPIC_BATCH_SIZE = waits.append, 2
js._VPIC_CACHE.clear()
calls, js.requests.post = nhtsa([True, False, True])
js._decode_vpic_batch(V)
check("only the failed batch is asked again, after a pause", calls == [V[:2], V[2:], V[2:]] and js.VPIC_RETRY_PAUSES[0] in waits, f"{calls} {waits}")
check("...and every VIN is decoded", [js._VPIC_CACHE[v]["engine"] for v in V] == ["2.7L 4-cyl"] * 3)
js._VPIC_CACHE.clear()
calls, js.requests.post = nhtsa([False] * 6)
js._decode_vpic_batch(V)
check("down on every try: it gives up, and the next scan asks again", len(calls) == 6 and not js._VPIC_CACHE, str(calls))
js.VPIC_BATCH_SIZE = 1
many = [f"4TAWN72N0XZ42{i:04d}" for i in range(30)]
calls, js.requests.post = nhtsa([True, True] + [False] * 4 + [True] * 28)
js._decode_vpic_batch(many)
check("four failures in a row end the pass; the rest come after the pause",
      len(calls) == 6 + 28 and len(js._VPIC_CACHE) == 30, f"{len(calls)} {len(js._VPIC_CACHE)}")
js.requests.post, js.time.sleep, js.VPIC_BATCH_SIZE = real
js._VPIC_CACHE.clear()

# --- db.py: replace semantics ---------------------------------------------
with tempfile.TemporaryDirectory() as tmp:
    db.DB_FILE = Path(tmp) / "test.db"
    db.store_vin_decodes({"V1": dict(OLD)}, "2026-09-01")
    db.store_vin_decodes({"V1": dict(NEW)}, "2026-10-26")  # default: ignored
    check("default store never overwrites (first decode wins)",
          "engine" not in db.load_vin_decodes()["V1"])
    n = db.store_vin_decodes({"V1": dict(NEW)}, "2026-10-26", replace=True)
    got = db.load_vin_decodes()["V1"]
    check("replace=True upgrades the payload",
          n == 1 and got.get("engine") == "5.3L 8-cyl", json.dumps(got))

    # --- forced gz export when the upgrade drain completes ----------------
    gz = Path(tmp) / "vin_decodes.json.gz"
    check("first export always writes", db.export_vin_decodes_gz(gz) is True)
    check("no-growth export is skipped", db.export_vin_decodes_gz(gz) is False)
    check("forced export writes despite no growth",
          db.export_vin_decodes_gz(gz, force=True) is True)
    data = json.loads(gzip.decompress(gz.read_bytes()))
    check("forced export carries the upgraded payload",
          data["V1"].get("engine") == "5.3L 8-cyl")

print()
if FAILS:
    print(f"{len(FAILS)} FAILURE(S): {FAILS}")
    sys.exit(1)
print("all vin schema-upgrade tests passed")
