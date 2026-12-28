"""Tests for scraper/engine_text.py: which engine a car has, for alerts that
ask for one. Run: python3 scraper/test_engine_text.py

The scan reads each new car's engine here and sends it to the alert server as
a short key; the app reads the same texts itself (docs/app.js, ENGINE). If the
two ever read a car differently, a phone rings for a car the app does not list
under that engine, or stays quiet for one it does. So:
  1. engine_parts and model_engines, with every answer written out;
  2. the app's own functions, run in Node, read the same from every text, from
     thousands of made-up models and from every model of the last scan;
  3. the app and the alert server take every key the same way, a watch for an
     engine finds exactly the cars the Cars list shows for it, and the watch
     form offers the engines the scan wrote down;
  4. what the scan hands on: the engines per model (models.json) and the
     engine of each new car (push_inventory.py).
Parts 2 and 3 compare two readings of the same cars, so a new scan can fail
them only when the two really differ.
"""

from __future__ import annotations

import json
import random
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import engine_text as et  # noqa: E402
import junkyard_scraper as js  # noqa: E402
import push_inventory  # noqa: E402

failures: list[str] = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f"  {str(detail)[:600]}"))
    if not ok:
        failures.append(name)


def same(name, got, want):
    check(name, got == want, f"got {got} want {want}")


# ------------------------------------------------------------ 1. one text
def parts(*texts):
    return [et.engine_parts(t) for t in texts]


same("from the VIN: size and cylinders, size alone, cylinders alone, diesel",
     parts("2.7L 4-cyl", "3.7L", "6-cyl", "10.0L 6-cyl Diesel"),
     [("2.7", 4, "g"), ("3.7", 0, "g"), ("", 6, "g"), ("10.0", 6, "d")])
same("flex fuel, natural gas and hybrids are the plain size",
     parts("5.3L 8-cyl Flexible Fuel Vehicle (FFV)", "2.4L 4-cyl Compressed Natural Gas (CNG)", "2.0L 4-cyl Electric"),
     [("5.3", 8, "g"), ("2.4", 4, "g"), ("2.0", 4, "g")])
same("diesel with or without the rest", parts("4-cyl Diesel", "Diesel"), [("", 4, "d"), ("", 0, "d")])
same("electric", parts("Electric", "0-cyl Electric"), [("", 0, "e"), ("", 0, "e")])
same("a yard's own words never say diesel: the fuel is open",
     parts("5.9L 6cyl", "4cyl", "0.0L 8cyl"), [("5.9", 6, "?"), ("", 4, "?"), ("", 8, "?")])
same("no engine in it", parts("", None, "Not Applicable", "Fuel Cell", "0.0L 0cyl", "392cyl", "Automatic"), [None] * 7)


# ------------------------------------------------------------ 1. one model's cars
def keys(*texts):
    return et.model_engines(list(texts))[0]


def sizes(*texts):
    return et.model_engines(list(texts))[1]


TACOMA = ["2.7L 4-cyl", "2.7L 4-cyl", "2.7L 4cyl", "3.4L 6-cyl", "2.4L", "2.4L 4-cyl", "6-cyl", "", None]
same("Tacoma: a size without cylinders gets its model's count, a car that names no engine gets no key",
     keys(*TACOMA), ["2.7:4", "2.7:4", "2.7:4", "3.4:6", "2.4:4", "2.4:4", ":6", "", ""])
same("Tacoma: its sizes in order, with cylinders and cars", sizes(*TACOMA), [("2.4", 4, 2), ("2.7", 4, 3), ("3.4", 6, 1)])
same("Ram 2500: a yard's 5.9L 6cyl is the diesel, its 5.9L 8cyl the gas engine, as the VINs say",
     keys("5.9L 8-cyl", "5.9L 6-cyl Diesel", "5.9L 6cyl", "5.9L 8cyl"), ["5.9:8", "5.9d:6", "5.9d:6", "5.9:8"])
same("both kinds with six cylinders: a yard's 5.9L 6cyl stays open",
     keys("5.9L 6-cyl", "5.9L 6-cyl Diesel", "5.9L 6cyl")[2], "5.9?:6")
same("a count no VIN of that size gives: open too", keys("5.9L 8-cyl", "5.9L 6cyl")[1], "5.9?:6")
same("a size only yards name: the plain engine", keys("5.9L 6cyl", "5.9L 6cyl"), ["5.9:6", "5.9:6"])
same("4 of 5 agree: the missing count is filled in", keys(*["3.0L 6-cyl"] * 4, "3.0L 4-cyl", "3.0L")[-1], "3.0:6")
same("3 of 4 agree: it stays open", keys(*["3.0L 6-cyl"] * 3, "3.0L 4-cyl", "3.0L")[-1], "3.0:0")
same("diesel and electric without a size", keys("Diesel", "4-cyl Diesel", "Electric", "0-cyl Electric"), ["d:0", "d:4", "ev:0", "ev:0"])
same("order: by size as a number, diesel after gas, electric last",
     [s[0] for s in sizes("Electric", "10.0L", "5.9L 6-cyl Diesel", "5.9L 8-cyl", "2.7L")], ["2.7", "5.9", "5.9d", "10.0", "ev"])
same("no cars, or none that names an engine", (et.model_engines([]), et.model_engines(["", None])), (([], []), (["", ""], [])))
check("is_key: every form of a key, nothing else",
      all(map(et.is_key, ("2.7:4", "5.9d:6", "4.0:0", ":6", "5.9?:6", "d:0", "ev:0", "10.0:12")))
      and not any(map(et.is_key, ("", None, "2.7", "2.7x:4", "ev", "2.7:", "2.7:4 ", "evd:0"))))


# ------------------------------------------------------------ 2 + 3. the app and the alert server (Node)
def made_up_models(n: int) -> list[list[str | None]]:
    """Small models that mix what is hard to read together: few sizes, few
    cylinder counts, VIN and yard wording, gas and diesel, gaps."""
    rnd = random.Random(20261228)
    out = []
    for _ in range(n):
        ls = rnd.sample(["2.7", "5.9", "6.0", "0.0", "10.0"], rnd.choice((1, 1, 2, 3)))
        cs = rnd.sample([0, 4, 6, 8], rnd.choice((1, 2, 2, 3)))
        cars = []
        for _ in range(rnd.randint(1, 12)):
            size, c = rnd.choice(ls), rnd.choice(cs)
            cars.append(rnd.choice((
                f"{size}L {c}-cyl", f"{size}L {c}-cyl", f"{size}L {c}cyl", f"{size}L {c}cyl", f"{size}L", f"{size}L {c}-cyl Diesel",
                f"{size}L Diesel", f"{c}-cyl", f"{c}cyl", f"{c}-cyl Diesel", f"{size}L {c}-cyl Electric", "Diesel", "Electric",
                "0-cyl Electric", "", None)))
        out.append(cars)
    return out


def last_scan() -> list[list[str | None]]:
    """Every model's engine texts as the scan in this checkout has them; []
    without the data files."""
    try:
        inv = json.loads((ROOT / "docs/data/inventory_live.json").read_text(encoding="utf-8"))
        ex = json.loads((ROOT / "docs/data/vehicle_extras.json").read_text(encoding="utf-8"))
    except OSError:
        return []
    fi, ei = {n: i for i, n in enumerate(inv["fields"])}, ex["extraFields"].index("engine")
    models: dict[tuple, list] = {}
    for r in inv["vehicles"]:
        row = ex["extras"].get(str(r[fi["id"]])) or ()
        models.setdefault((r[fi["make"]], r[fi["model"]]), []).append(row[ei] if len(row) > ei else None)
    return list(models.values())


ODD = ["2.7l 4-cyl", "2.7 L 4-cyl", " 2.7L 4-cyl", "2.7L4-cyl", "2.7L-4-cyl", "123.4L", "12.3L 12-cyl", "2.75L 4-cyl", "2L 4-cyl",
       "2.7L 4-CYL", "2.7L 4 cyl", "2.7L 104-cyl", "V6 6-cyl", "2.7Liter", "DIESEL", "Biodiesel (B20)", "5.9L 6cyl Diesel", "electric",
       "Battery Electric", "0-cyl  Electric", "0.0L Electric", "0.0L Diesel", "0-cyl", "0cyl", "00-cyl", "Hybrid", "4-cyl 6-cyl", "6cylinder"]
NODE_JS = r"""
const fs = require('fs'), vm = require('vm');
const [appPath, serverPath, dataPath] = process.argv.slice(2);
const lines = (p) => fs.readFileSync(p, 'utf8').split('\n');
const fn = (src, name) => {
  const i = src.findIndex(l => l.replace(/^export /, '').startsWith(`function ${name}(`)), j = src.findIndex((l, k) => k > i && l === '}');
  if (i < 0 || j < 0) throw new Error('missing function ' + name);
  return src.slice(i, j + 1).join('\n').replace(/^export /, '');
};
const app = lines(appPath), server = lines(serverPath);
const ctx = vm.createContext({});
vm.runInContext(`const _engTexts = new Map(), extraIdx = { engine: 0 };
  let watchEngines = null;
  function extrasFor(v) { return v.ex; }
  function canonicalModel(make, model) { return model; }
  ${['engineParts', 'engineOption', 'engineTable', 'engineGroups', 'engineKey', 'engineIs', 'engineFits', 'watchEngineOpts'].map(n => fn(app, n)).join('\n')}
  globalThis.T = { engineParts, engineTable, engineGroups, engineKey, engineIs, engineFits, watchEngineOpts, lists(x) { watchEngines = x; } };`, ctx);
const T = ctx.T, serverFits = vm.runInNewContext(`(${fn(server, 'engineFits')})`);
const { texts, lots, lists } = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const out = { parts: texts.map(t => { const p = T.engineParts(t); return p && [p.l, p.c, p.f]; }), keys: [], sizes: [], asked: 0, wrong: [], form: [] };
const isGroup = (o) => /^(?:c\d+|d)$/.test(o.id), ids = (opts) => JSON.stringify(opts.map(o => [o.id, o.c]));
const allKeys = new Set(['', '2.7', 'x', '2.7x:4']), allWants = new Set(['', '2.7', 'c4', 'd', 'ev']);
lots.forEach((lot, i) => {
  const cars = lot.map(t => ({ ex: t < 0 ? null : [texts[t]] })), t = T.engineTable(cars), own = t.opts.filter(o => !isGroup(o)), n = new Map();
  for (const e of t.car.values()) n.set(e.id, (n.get(e.id) || 0) + 1);
  const keys = cars.map(v => T.engineKey(t.car.get(v)));
  out.keys.push(keys); out.sizes.push(own.map(o => [o.id, o.c, n.get(o.id)]));
  keys.forEach(k => allKeys.add(k)); t.opts.forEach(o => allWants.add(o.id));
  // A watch for one of the model's engines against the Cars list's filter, car by car.
  cars.forEach((v, j) => t.opts.forEach(o => {
    out.asked++;
    const shown = T.engineIs(t.car.get(v), o), rings = serverFits(o.id, keys[j]);
    if (shown !== rings && out.wrong.length < 5) out.wrong.push([texts[lot[j]], keys[j], o.id, { shown, rings }]);
  }));
  // The watch form's engines, from the scan's list: the Cars list's, without those seen on one car only.
  T.lists({ M: { X: lists[i] } });
  const kept = own.filter(o => n.get(o.id) > 1), want = kept.length > 1 ? [...T.engineGroups(kept), ...kept] : [], got = T.watchEngineOpts('M', 'X');
  if (ids(got) !== ids(want) && out.form.length < 5) out.form.push([lists[i], ids(got), ids(want)]);
});
out.pairs = allKeys.size * allWants.size;
out.differ = [...allKeys].flatMap(k => [...allWants].filter(w => T.engineFits(w, k) !== serverFits(w, k)).map(w => [w, k]));
console.log(JSON.stringify(out));
"""


def scan_lists(lots) -> list[str]:
    """Each model's engines as the scan writes them into models.json."""
    rows, extras = [], {}
    for i, lot in enumerate(lots):
        for t in lot:
            cid = str(len(rows))
            rows.append([cid, "M", f"x{i}"])
            if t is not None:
                extras[cid] = ["", "", t]
    got = js._model_engine_lists({"fields": ["id", "make", "model"], "vehicles": rows}, extras).get("M", {})
    return [got.get(f"x{i}", "") for i in range(len(lots))]


node = shutil.which("node")
if not node:
    print("SKIP  the app's and the alert server's reading: node is not installed")
else:
    made, scan = made_up_models(4000), last_scan()
    hand = [TACOMA, ODD, ["5.9L 8-cyl", "5.9L 6-cyl Diesel", "5.9L 6cyl", "5.9L 8cyl"], []]
    lots = hand + made + scan
    texts = sorted({t for lot in lots for t in lot if t is not None})
    at = {t: i for i, t in enumerate(texts)}
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "d.json").write_text(json.dumps(
            {"texts": texts, "lots": [[-1 if t is None else at[t] for t in lot] for lot in lots], "lists": scan_lists(lots)}))
        (Path(tmp) / "run.js").write_text(NODE_JS)
        res = subprocess.run([node, str(Path(tmp) / "run.js"), str(ROOT / "docs" / "app.js"), str(ROOT / "backend" / "src" / "alerts.js"),
                              str(Path(tmp) / "d.json")], capture_output=True, text=True, timeout=120)
    if res.returncode != 0:
        check("the app's and the alert server's functions ran", False, res.stderr.strip()[-500:])
    else:
        app = json.loads(res.stdout)
        mine = [list(p) if (p := et.engine_parts(t)) else None for t in texts]
        diff = [(t, m, a) for t, m, a in zip(texts, mine, app["parts"]) if m != a]
        check(f"the app reads the same from all {len(texts)} texts", not diff, diff[:5])
        read = [et.model_engines(lot) for lot in lots]
        for name, a, b in (("the hand-written models", 0, len(hand)), (f"{len(made):,} made-up models", len(hand), len(hand) + len(made)),
                           (f"all {len(scan):,} models of the last scan ({sum(map(len, scan)):,} cars)", len(hand) + len(made), len(lots))):
            if a == b:
                print(f"SKIP  {name}: no data files here")
                continue
            diff = [(lots[i], read[i][0], app["keys"][i]) for i in range(a, b) if read[i][0] != app["keys"][i]]
            check(f"the app gives every car the same key: {name}", not diff, diff[:2])
            diff = [(lots[i], read[i][1], app["sizes"][i]) for i in range(a, b) if [list(s) for s in read[i][1]] != app["sizes"][i]]
            check(f"...and finds the same engines: {name}", not diff, diff[:2])
        every = {k for ks, _ in read for k in ks}
        check(f"every key is one the server takes, and short enough for it ({len(every)} keys)",
              all(k == "" or (et.is_key(k) and len(k) <= 12) for k in every), [k for k in every if k and not et.is_key(k)][:5])
        check(f"the app and the alert server judge {app['pairs']:,} pairs of engine and key alike", not app["differ"], app["differ"][:5])
        check(f"a watch finds the cars the Cars list shows for that engine ({app['asked']:,} times asked)", not app["wrong"], app["wrong"])
        check("the watch form offers the engines the scan wrote down", not app["form"], app["form"])


# ------------------------------------------------------------ 4. what the scan hands on
def row(cid, make, model, day="2026-01-01"):
    r = [None] * 11
    for i, v in ((push_inventory.IDX_ID, cid), (push_inventory.IDX_VIN, ""), (push_inventory.IDX_YEAR, 2002), (push_inventory.IDX_MAKE, make),
                 (push_inventory.IDX_MODEL, model), (push_inventory.IDX_ROW, "12"), (push_inventory.IDX_DATE, day), (push_inventory.IDX_YARD, 0),
                 (push_inventory.IDX_PARTSET, -1), (push_inventory.IDX_MAXVALUE, 0), (push_inventory.IDX_PREMIUM, 0)):
        r[i] = v
    return r


today = (datetime.now(timezone.utc) - timedelta(hours=1)).strftime("%Y-%m-%d")
CARS = [("a1", "Toyota", "Tacoma", "2.7L 4-cyl", None), ("a2", "Toyota", "Tacoma", "2.7L 4-cyl", None), ("a3", "Toyota", "Tacoma", "3.4L 6-cyl", None),
        ("a4", "Toyota", "Tacoma", "3.4L 6-cyl", None), ("a5", "Toyota", "Tacoma", "4.0L 6-cyl", None), ("a6", "Toyota", "Tacoma", "", None),
        ("b1", "Toyota", "Camry", "2.4L 4-cyl", None), ("b2", "Toyota", "Camry", "2.4L 4-cyl", None),
        ("n1", "Toyota", "Tacoma", "3.4L", today), ("n2", "Toyota", "Tacoma", "2.7L 4cyl", today), ("n3", "Toyota", "Tacoma", "", today),
        ("n4", "Toyota", "Camry", None, today)]
data = {"fields": ["id", "vin", "year", "make", "model", "row", "dateAdded", "yard", "partSet", "maxValue", "premium"],
        "yardFields": ["location", "city", "state", "lat", "lng"], "yards": [["Lot", "Town", "CO", 39.7, -105.0]],
        "vehicles": [row(c, mk, md, day or "2026-01-01") for c, mk, md, _, day in CARS], "vpic": {}, "scrapedAt": "2026-12-28T00:00:00Z"}
extras = {c: ["", "", t] for c, _, _, t, _ in CARS if t is not None}
same("models.json: the engines of a model that comes with two or more; one seen on a single car is left out",
     js._model_engine_lists(data, extras), {"Toyota": {"Tacoma": "2.7:4 3.4:6"}})
same("models.json without engines: an empty list, no error", js._model_engine_lists(data, None), {})
with tempfile.TemporaryDirectory() as tmp:
    inv = str(Path(tmp) / "inventory_live.json")
    same("no extras file: no engines, and the alerts go out as before", push_inventory.load_engines(inv, data), {})
    (Path(tmp) / "vehicle_extras.json").write_text(json.dumps({"extraFields": js.EXTRA_FIELDS, "extras": extras}))
    engines = push_inventory.load_engines(inv, data)
    got = {a["id"]: a.get("engine") for a in push_inventory.build_arrivals(data, None, engines)}
    same("new cars go to the alert server with their engine, read beside the whole model; without one when none is named",
         got, {"n1": "3.4:6", "n2": "2.7:4", "n3": None, "n4": None})
    plain = push_inventory.build_arrivals(data)
    check("an arrival without engines looks as it did before", len(plain) == 4 and all("engine" not in a for a in plain), plain[:1])

print(f"\n{len(failures)} FAILED: {failures}" if failures else "\nALL PASS")
sys.exit(1 if failures else 0)
