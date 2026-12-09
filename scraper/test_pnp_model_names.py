#!/usr/bin/env python3
"""Pick-n-Pull model names (2026-12-09). Between the 2026-12-08 18:25 and
22:26 UTC scans Pick-n-Pull's own catalog switched to salvage-industry
descriptions ("S TRUCK", "3.2TL", "C", "CAMRY NEW GENERATION"); same car ids
before and after. PNP_MODEL_RENAMES maps back only the pure relabels, at
ingest, for Pick-n-Pull rows only; merges (NEW SIERRA, Outback -> Legacy,
hybrids, wagons) are left as listed for a VIN-based fix.
Run:  python3 scraper/test_pnp_model_names.py   (offline)"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

fails = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)


def car(i, make, model, year):
    return {"id": i, "vin": "", "year": year, "make": make, "model": model, "row": "1",
            "dateAdded": "2026-12-08T10:00:00+00:00"}


LOC = {"name": "PICK-n-PULL Stockton", "city": "Stockton", "state": "California",
       "mapLatitude": 37.9, "mapLongitude": -121.3, "postalCode": "95205"}
cases = [
    # (make, PnP model, year, expected)
    ("Mercedes-Benz", "C", 2005, "C-Class"),
    ("Mercedes-Benz", "C GENERATION 2006", 2006, "C-Class"),
    ("Mercedes-Benz", "E", 2003, "E-Class"),
    ("Mercedes-Benz", "ML", 2004, "M-Class"),
    ("Mercedes-Benz", "CL", 2001, "CL-Class"),
    ("Chevrolet", "S TRUCK", 1998, "S-10"),
    ("Chevrolet", "EXPRESS G2500", 2008, "Express 2500"),
    ("GMC", "S TRUCK", 1988, "S-15"),
    ("GMC", "S TRUCK", 1996, "Sonoma"),
    ("Toyota", "CAMRY NEW GENERATION", 2007, "Camry"),
    ("Acura", "3.2TL", 2004, "TL"),
    ("Acura", "3.0CL", 1998, "CL"),
    ("Acura", "CL", 2002, "CL"),                    # already ours: untouched
    ("Scion", "Scion xB", 2006, "xB"),              # PnP's own casing
    ("Scion", "SCION XB", 2006, "xB"),              # any casing
    ("Nissan", "TRUCK", 1995, "Pickup"),
    # left as listed on purpose (merges; a VIN-based fix later)
    ("GMC", "NEW SIERRA", 2004, "NEW SIERRA"),
    ("Subaru", "Legacy", 2005, "Legacy"),
    ("Honda", "Civic", 2006, "Civic"),
    ("Mitsubishi", "Montero", 2002, "Montero"),
    # untouched everyday names
    ("Toyota", "4Runner", 1995, "4Runner"),
    ("Toyota", "Tacoma", 2004, "Tacoma"),
    ("Acura", "RLX", 2014, "RLX"),
]
out = []
js._pnp_ingest_group({"location": LOC,
                      "vehicles": [car(n, mk, md, y) for n, (mk, md, y, _e) in enumerate(cases)]}, out)
got = {v["id"]: v["model"] for v in out}
for n, (mk, md, y, want) in enumerate(cases):
    check(f"{y} {mk} {md!r} -> {want!r}", got.get(n) == want, got.get(n))
check("every car kept its yard", all(v["_location"] == "PICK-n-PULL Stockton" for v in out) and len(out) == len(cases))

# The helper on its own
check("an unknown year sends GMC's S TRUCK to Sonoma (the 1991+ name), never a crash",
      js._pnp_model_name("GMC", "S TRUCK", None) == "Sonoma" and js._pnp_model_name("GMC", "S TRUCK", "x") == "Sonoma")
check("a non-string model is left alone", js._pnp_model_name("Ford", "", 2000) == "")

# The table's own shape
keys = list(js.PNP_MODEL_RENAMES)
check("keys are (make lowercased, model uppercased)",
      all(mk == mk.lower() and md == md.upper() for mk, md in keys), [k for k in keys if k[0] != k[0].lower() or k[1] != k[1].upper()])
targets = {(mk, (v if isinstance(v, str) else None)) for (mk, _md), v in js.PNP_MODEL_RENAMES.items()}
# Each target is a name the scan already uses for that make (normalize_model
# keeps it as is), so the cars rejoin the other chains' cars and the watches.
bad = []
for (mk, _md), v in js.PNP_MODEL_RENAMES.items():
    names = [v] if isinstance(v, str) else [v(1985), v(1995)]
    make_label = {"mercedes-benz": "Mercedes-Benz", "gmc": "GMC"}.get(mk, mk.title())
    for t in names:
        if js.normalize_model(t, make_label) != t:
            bad.append((mk, t, js.normalize_model(t, make_label)))
check("every target is already a canonical name (normalize_model keeps it)", not bad, bad)
check("no merge was mapped (NEW SIERRA, SPEED, SC, XG stay out)",
      not any(k in js.PNP_MODEL_RENAMES for k in (("gmc", "NEW SIERRA"), ("mazda", "SPEED"),
                                                   ("lexus", "SC"), ("hyundai", "XG"))))

# ---- saved watches keep matching on either name (CLAUDE.md rule 6) ----------
# A watch saved on PnP's label during the 12-08/12-09 window must still match
# the car once the scan calls it by our name; a watch on our name must match
# the arrivals the Worker already stored with PnP's label (arrivals keep the
# first sighting). Both JS matchers compare raw-substring OR canonical-equal
# through their mirror tables (same reading as test_model_normalization.py).
print("saved watches on either name:")
import json as _json  # noqa: E402
import re as _re  # noqa: E402


def _js_table(path, name):
    src = Path(path).read_text()
    start = src.index(f"const {name} = {{")
    end = src.index("\n};", start)
    body = src[start + len(f"const {name} = "):end + 2]
    body = _re.sub(r"//[^\n]*", "", body)
    body = _re.sub(r",(\s*[}\]])", r"\1", body)
    return _json.loads(body)


ROOT = Path(__file__).resolve().parent.parent
APP = _js_table(ROOT / "docs" / "app.js", "MODEL_RENAMES_2026_10")
SRV = _js_table(ROOT / "backend" / "src" / "alerts.js", "MODEL_RENAMES")
_sq = lambda s: _re.sub(r"[^a-z0-9]", "", s.lower())  # noqa: E731


def _js_matches(table, watch_model, car_make, car_model):
    t = table.get(_sq(car_make)) or {}
    canon = lambda m: (t.get(_sq(m)) or m).lower()  # noqa: E731
    return watch_model.lower() in car_model.lower() or canon(car_model) == canon(watch_model)


# CLK is also the name other chains publish, so "clk" is not remapped (a
# "Mercedes CLK" watch matches CLK cars through the existing entry); a
# CLK-Class watch misses only the CLK arrivals stored during the window.
REVERSE_EXEMPT = {("mercedes-benz", "CLK")}
for (mk, label), v in js.PNP_MODEL_RENAMES.items():
    ours = v if isinstance(v, str) else v(1995)
    make = {"mercedes-benz": "Mercedes-Benz", "gmc": "GMC"}.get(mk, mk.title())
    for side, table in (("app", APP), ("worker", SRV)):
        check(f"{side}: a watch on PnP's {make} {label!r} matches the car now called {ours!r}",
              _js_matches(table, label, make, ours))
        if (mk, label) not in REVERSE_EXEMPT:
            check(f"{side}: a watch on {make} {ours!r} matches a stored arrival named {label!r}",
                  _js_matches(table, ours, make, label))
# the two mirrors carry the same PnP rows (app keeps display case, worker lowercase)
pnp_keys = {(_sq(mk), _sq(lab)) for (mk, lab) in js.PNP_MODEL_RENAMES}
diff = sorted((m, k) for (m, k) in pnp_keys
              if (APP.get(m, {}).get(k) or "").lower() != (SRV.get(m, {}).get(k) or "").lower())
check("app and worker mirrors agree on every PnP row", not diff, diff)

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
