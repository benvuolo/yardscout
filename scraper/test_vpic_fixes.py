#!/usr/bin/env python3
"""VPIC_TRANS_FIXES, VPIC_ENGINE_FIXES: known NHTSA decode errors are corrected,
nothing else moves.

Run:  python3 scraper/test_vpic_fixes.py
"""
import collections
import gzip
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

failures = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        failures.append(name)


lr3 = {"make": "LAND ROVER", "model": "LR3", "modelYear": "2005", "engine": "4.4L 8-cyl", "transmission": "5-spd Automatic"}
fixed = js._correct_vpic(lr3)
check("2005 LR3 becomes 6-spd", fixed["transmission"] == "6-spd Automatic" and fixed.get("transmissionFixed") is True)
check("input not mutated", lr3["transmission"] == "5-spd Automatic")
for dec, why in (
    ({**lr3, "modelYear": "2006", "transmission": "6-spd Automatic"}, "2006 LR3 already right"),
    ({**lr3, "model": "Range Rover"}, "2005 Range Rover really is a 5-speed"),
    ({**lr3, "make": "JAGUAR", "model": "XJ8", "modelYear": "1998", "transmission": "5-spd Automatic"}, "1998 XJ8 really is a 5-speed"),
    ({**lr3, "transmission": "5-spd Manual/Standard"}, "only the exact wrong text is replaced"),
    ({**lr3, "transmission": ""}, "empty transmission untouched"),
):
    check(f"unchanged: {why}", js._correct_vpic(dec) == dec, str(js._correct_vpic(dec)))
check("None passes through", js._correct_vpic(None) is None)

# Against the real cache: every 2005 LR3 decode is corrected, every decode in a
# vPIC default cell loses its transmission, and nothing else changes.
cache = json.load(gzip.open(Path(__file__).resolve().parent.parent / "docs" / "data" / "vin_decodes.json.gz"))
changed = {vin for vin, d in cache.items() if isinstance(d, dict) and js._correct_vpic(d) != d}
lr3_2005 = {vin for vin, d in cache.items() if isinstance(d, dict) and d.get("model") == "LR3" and d.get("modelYear") == "2005" and d.get("transmission")}


def _in_default_cell(d):
    try:
        yr = int(str(d.get("modelYear") or "0")[:4])
    except ValueError:
        return False
    mk, md = str(d.get("make") or "").upper(), str(d.get("model") or "").upper()
    return bool(d.get("transmission")) and any(mk == a and md == b and y0 <= yr <= y1 for a, b, y0, y1 in js.VPIC_TRANS_DEFAULT_CELLS)


defaults = {vin for vin, d in cache.items() if isinstance(d, dict) and _in_default_cell(d)}
check("real cache: exactly the 2005 LR3 decodes and the default cells change", changed == lr3_2005 | defaults and len(lr3_2005) > 0, f"{len(changed)} vs {len(lr3_2005)}+{len(defaults)}")
check("real cache: default cells only ever drop the transmission", all(js._correct_vpic(cache[v])["transmission"] == "" for v in defaults))
print(f"  default-cell decodes whose transmission is dropped: {len(defaults)}")
check("real cache: the reported car is among them", "SALAD25445A319797" in changed)

# VIN-pattern trims
rsx = {"make": "ACURA", "model": "RSX", "modelYear": "2002", "trim": "", "series": "", "trimQuality": "empty",
       "bodyClass": "Hatchback/Liftback/Notchback", "driveType": "", "transmission": "5-spd Automatic"}
ts = js._correct_vpic(rsx, "JH4DC53022C000001")
check("DC53 -> Type-S, usable", ts["trim"] == "Type-S" and ts["trimQuality"] == "usable" and ts.get("trimFromVin") is True, str(ts))
base = js._correct_vpic(rsx, "JH4DC54632C801476")
check("DC54 -> Base", base["trim"] == "Base" and base["trimQuality"] == "usable")
check("RSX 5-spd automatic left alone (it's real)", base["transmission"] == "5-spd Automatic")
check("a vPIC-supplied trim is never overwritten", js._correct_vpic({**rsx, "trim": "Type-S", "trimQuality": "usable"}, "JH4DC54632C801476")["trim"] == "Type-S")
check("no VIN -> unchanged", js._correct_vpic(rsx, "") == rsx)
check("wrong year -> unchanged", js._correct_vpic({**rsx, "modelYear": "2008"}, "JH4DC53022C000001").get("trim") == "")
def parts(year, make, model, dec):
    return {p["name"]: p for m in js.match_vehicle(year, make, model, vin_decode=dec) for p in m["top_parts"]}
seats = "Type-S Recaro-style Seats (pair)"
check("RSX Type-S VIN: seats VIN-confirmed", parts(2002, "Acura", "RSX", ts).get(seats, {}).get("trim_status") == "vin", str(parts(2002, "Acura", "RSX", ts).get(seats)))
check("RSX base VIN: Type-S seats excluded", seats not in parts(2002, "Acura", "RSX", base))
check("RSX no decode: seats 'if equipped'", parts(2002, "Acura", "RSX", None).get(seats, {}).get("trim_status") == "unconfirmed")
# Camry hybrid vs gas from the powertrain code
cam = {"make": "TOYOTA", "model": "Camry", "modelYear": "2009", "trim": "", "series": "", "trimQuality": "empty", "bodyClass": "Sedan/Saloon", "driveType": "", "transmission": "CVT"}
check("4T1BB46K 2009 -> Hybrid", js._correct_vpic(cam, "4T1BB46K59U000001")["trim"] == "Hybrid")
check("JTNBB46K 2008 -> Hybrid (Japan-built)", js._correct_vpic({**cam, "modelYear": "2008"}, "JTNBB46K883000001")["trim"] == "Hybrid")
check("4T1BE46K 2009 -> Gas", js._correct_vpic(cam, "4T1BE46K79U000001")["trim"] == "Gas")
check("4T1BF3EK 2011 -> Gas", js._correct_vpic({**cam, "modelYear": "2011"}, "4T1BF3EK5BU000001")["trim"] == "Gas")
check("4T1BD1FK 2014 -> Hybrid", js._correct_vpic({**cam, "modelYear": "2014"}, "4T1BD1FK2EU000001")["trim"] == "Hybrid")
check("4T1BK1FK 2013 -> Gas", js._correct_vpic({**cam, "modelYear": "2013"}, "4T1BK1FK6DU000001")["trim"] == "Gas")
battery = "Hybrid Battery Pack (test modules first)"
hy = js._correct_vpic(cam, "4T1BB46K59U000001"); gas = js._correct_vpic(cam, "4T1BE46K79U000001")
check("Camry hybrid VIN: battery pack VIN-confirmed", parts(2009, "Toyota", "Camry", hy).get(battery, {}).get("trim_status") == "vin", str(parts(2009, "Toyota", "Camry", hy).get(battery)))
check("Camry gas VIN: battery pack excluded", battery not in parts(2009, "Toyota", "Camry", gas))
check("Camry no decode: battery pack 'if equipped'", parts(2009, "Toyota", "Camry", None).get(battery, {}).get("trim_status") == "unconfirmed")
# real cache: every BD1FK vPIC labelled "Hybrid" must also be Hybrid by pattern (agreement check)
agree = disagree = 0
for vin, dd in cache.items():
    if isinstance(dd, dict) and dd.get("model") == "Camry" and vin[3:8] == "BD1FK":
        pat = js._correct_vpic({**dd, "trim": ""}, vin).get("trim")
        if "ybrid" in str(dd.get("trim") or ""): agree += (pat == "Hybrid"); disagree += (pat != "Hybrid")
check("real cache: pattern agrees with every vPIC 'Hybrid' label on BD1FK", agree > 50 and disagree == 0, f"{agree} agree, {disagree} disagree")

# Against the real cache: how many RSX / Camry decodes gain a trim, and none lose one.
gained = collections.Counter(); lost = 0
for vin, d in cache.items():
    if not isinstance(d, dict): continue
    o = js._correct_vpic(d, vin)
    if d.get("trim") and o.get("trim") != d.get("trim"): lost += 1
    if not d.get("trim") and o.get("trim"): gained[(d.get("model"), o["trim"])] += 1
check("real cache: no decode loses its vPIC trim", lost == 0)
check("real cache: RSX and Camry decodes gain trims, nothing else", gained[("RSX", "Base")] > 0 and gained[("RSX", "Type-S")] > 0 and gained[("Camry", "Hybrid")] > 300 and gained[("Camry", "Gas")] > 2000 and all(m in ("RSX", "Camry") for m, _ in gained), str(dict(gained)))
print("gained trims from VIN patterns:", dict(gained))


# vPIC model-level transmission defaults (BASELINE.md 2026-11-05): dropped
d = js._correct_vpic({"make": "HYUNDAI", "model": "Elantra", "modelYear": "2008", "transmission": "5-spd Manual/Standard", "trim": "GLS"}, "KMHDU46D08U000000")
check("2008 Elantra vPIC 'manual' default is dropped", d["transmission"] == "" and d.get("transmissionDistrusted") is True, str(d))
d = js._correct_vpic({"make": "HYUNDAI", "model": "Elantra", "modelYear": "2009", "transmission": "5-spd Manual/Standard"}, "")
check("2009 Elantra outside the cell keeps its decode", d["transmission"] == "5-spd Manual/Standard", str(d))
d = js._correct_vpic({"make": "HONDA", "model": "Fit", "modelYear": "2007", "transmission": "5-spd Manual/Standard"}, "")
check("2007 Fit default dropped", d["transmission"] == "", str(d))
d = js._correct_vpic({"make": "MERCEDES-BENZ", "model": "SLK-Class", "modelYear": "2000", "transmission": "5-spd Manual/Standard"}, "")
check("2000 SLK default dropped", d["transmission"] == "", str(d))
d = js._correct_vpic({"make": "HONDA", "model": "Civic", "modelYear": "2004", "transmission": "5-spd Manual/Standard"}, "")
check("other Civic years untouched", d["transmission"] == "5-spd Manual/Standard", str(d))
d = js._correct_vpic({"make": "LAND ROVER", "model": "LR3", "modelYear": "2005", "transmission": "5-spd Automatic"}, "")
check("LR3 fix still applies", d["transmission"] == "6-spd Automatic", str(d))

# Engines vPIC has wrong for a whole model year (VPIC_ENGINE_FIXES, 2026-12-22)
def eng(mk, md, yr, vin, e):
    return js._correct_vpic({"make": mk, "model": md, "modelYear": str(yr), "engine": e}, vin)["engine"]


FFV = " Flexible Fuel Vehicle (FFV)"
for what, args, want in (
    ("2007 Sentra is no V6", ("NISSAN", "Sentra", 2007, "3N1AB61E77L000001", "3.5L 6-cyl"), "2.0L 4-cyl"),
    ("2000 Odyssey is a V6", ("HONDA", "Odyssey", 2000, "2HKRL1864YH000001", "3.5L 4-cyl"), "3.5L 6-cyl"),
    ("2014 Sonata 2.4", ("HYUNDAI", "Sonata", 2014, "5NPEB4AC5EH000001", "1.6L"), "2.4L 4-cyl"),
    ("2002 Camry 2.4", ("TOYOTA", "Camry", 2002, "4T1BE32K92U000001", "2.2L 4-cyl"), "2.4L 4-cyl"),
    ("2012 Colorado code E is the 3.7 five-cylinder", ("CHEVROLET", "Colorado", 2012, "1GCHTDFE2C8000001", "1.8L 4-cyl"), "3.7L 5-cyl"),
    ("1995 Accord CE6 is the 2.7 V6", ("HONDA", "Accord", 1995, "1HGCE6669SA000001", "2.2L 6-cyl"), "2.7L 6-cyl"),
    ("1997 Accord CE6 too, whatever vPIC says", ("HONDA", "Accord", 1997, "1HGCE6670VA000001", "2.2L 4-cyl"), "2.7L 6-cyl"),
    ("1995 Accord CD5 is the four-cylinder", ("HONDA", "Accord", 1995, "1HGCD5640SA000001", "2.2L 6-cyl"), "2.2L 4-cyl"),
    ("M-Class AB72E is the ML430", ("MERCEDES-BENZ", "M-Class", 1999, "4JGAB72E6XA000001", "3.2L 8-cyl"), "4.3L 8-cyl"),
    ("2012 TL SH-AWD is the 3.7", ("ACURA", "TL", 2012, "19UUA9F57CA000001", "3.5L 6-cyl"), "3.7L 6-cyl"),
    ("2012 TL front-drive stays a 3.5", ("ACURA", "TL", 2012, "19UUA8F57CA000001", "3.5L 6-cyl"), "3.5L 6-cyl"),
    ("flex-fuel wording kept", ("PONTIAC", "G6", 2009, "1G2ZJ57K294000001", "3.5L 4-cyl" + FFV), "3.5L 6-cyl" + FFV),
    ("a right engine stays", ("HONDA", "Odyssey", 2001, "2HKRL18621H000001", "3.5L 6-cyl"), "3.5L 6-cyl"),
    ("the 2.5 Sentra SE-R stays", ("NISSAN", "Sentra", 2007, "3N1CB61E57L000001", "2.5L"), "2.5L"),
    ("1996 Accord four-cylinder stays", ("HONDA", "Accord", 1996, "1HGCD5630TA000001", "2.2L 4-cyl"), "2.2L 4-cyl"),
    ("another year is not touched", ("TOYOTA", "Camry", 2001, "4T1BG22K41U000001", "2.2L 4-cyl"), "2.2L 4-cyl"),
    ("another VIN pattern is not touched", ("NISSAN", "Sentra", 2007, "3N1CB61E57L000001", "3.5L 6-cyl"), "3.5L 6-cyl"),
    ("no VIN, no change", ("NISSAN", "Sentra", 2007, "", "3.5L 6-cyl"), "3.5L 6-cyl"),
):
    check(f"engine: {what}", eng(*args) == want, eng(*args))

ENG = re.compile(r"^(\d{1,2}\.\d)L(?: (\d{1,2})-cyl)?")
sq = lambda s: re.sub(r"[^a-z0-9]", "", str(s).lower())
size_cyl = lambda e: (float(ENG.match(e)[1]), int(ENG.match(e)[2] or 0)) if ENG.match(e) else None

# Every row against the EPA's own list: the right engine is on it for that car
# in every year of the row, the wrong one never is.
table = json.load(gzip.open(Path(__file__).resolve().parent / "manual_detect" / "epa_sole_table.json.gz"))
C = {c: i for i, c in enumerate(table["columns"])}
epa = collections.defaultdict(set)
for r in table["rows"]:
    try:
        epa[(int(r[C["year"]]), sq(r[C["make"]]))].add((sq(r[C["model"]]), float(r[C["displ"]]), int(float(r[C["cylinders"]]))))
    except (TypeError, ValueError):
        pass
# How the EPA names a model vPIC calls something else; None = not in the EPA's
# list (heavy trucks), so the row rests on the VIN code alone.
EPA_NAME = {("ACURA", "CL"): "23cl", ("BMW", "323iC"): "323i", ("BMW", "ActiveHybrid 5"): "activehybrid5", ("MERCEDES-BENZ", "190"): "190",
            ("MERCEDES-BENZ", "500"): "500", ("MERCEDES-BENZ", "M-Class"): "ml", ("MINI", "Hardtop"): "cooper3doors", ("HONDA", "Accord"): "accord",
            ("SATURN", "SC1"): "sc", ("SATURN", "SL1"): "sl", ("SATURN", "SW1"): "sw",
            ("TOYOTA", "Corolla Matrix"): "matrix"}
HEAVY = {("DODGE", "Sprinter", "3.0L 6-cyl Diesel"), ("DODGE", "Ram", "8.0L 10-cyl"), ("DODGE", "Ram", "5.9L 6-cyl Diesel"), ("DODGE", "Ram", "6.7L 6-cyl Diesel"), ("RAM", "3500", "6.7L 6-cyl Diesel"),
         ("CHEVROLET", "Silverado", "6.6L 8-cyl Diesel"), ("GMC", "Sierra", "6.6L 8-cyl Diesel")}
# The wrong text is an engine the EPA lists for the model, only not for this VIN.
OTHER_CAR = {("HONDA", "Accord", "2.2L 4-cyl"), ("ACURA", "TL", "3.5L 6-cyl")}
bad, checked = [], 0
for mk, md, y0, y1, rx, to in js.VPIC_ENGINE_FIXES:
    for wrong, right in to.items():
        if (mk, md, right) in HEAVY:
            continue
        for y in range(y0, y1 + 1):
            rows = {(d, c) for m, d, c in epa.get((y, sq(mk)), ()) if m.startswith(EPA_NAME.get((mk, md), sq(md)))}
            checked += 1
            near = lambda e: any(abs(d - size_cyl(e)[0]) < 0.051 and c == size_cyl(e)[1] for d, c in rows)
            if not near(right):
                bad.append(f"{y} {mk} {md}: the EPA does not list {right}: {sorted(rows)}")
            if size_cyl(wrong) and size_cyl(wrong)[1] and near(wrong) and (mk, md, wrong) not in OTHER_CAR:
                bad.append(f"{y} {mk} {md}: the EPA does list {wrong}")
check(f"engine: the EPA lists the right engine and not the wrong one ({checked} model years)", checked > 90 and not bad, "; ".join(bad[:6]))

# ...and against the same VIN characters 4-8 in the years around it.
by_vds = collections.defaultdict(collections.Counter)
fixed_n = 0
only_engine = True
for vin, d in cache.items():
    if not isinstance(d, dict):
        continue
    o = js._correct_vpic(d, vin)
    if o.get("engineFixed"):
        fixed_n += 1
        only_engine &= all(o.get(k) == js._correct_vpic({**d, "engine": ""}, vin).get(k) for k in set(o) - {"engine", "engineFixed"})
    elif size_cyl(str(d.get("engine") or "")) and str(d.get("modelYear") or "").isdigit():
        by_vds[(d.get("make"), vin[3:8])][(int(d["modelYear"]), size_cyl(d["engine"]))] += 1
check("engine: over 2,500 cached decodes corrected, nothing but the engine touched", fixed_n > 2500 and only_engine, str(fixed_n))
# The base Cayenne kept its VIN code when its V6 grew from 3.2 to 3.6 for 2008.
GREW = {("PORSCHE", "Cayenne")}
off, seen = [], 0
for vin, d in cache.items():
    o = js._correct_vpic(d, vin) if isinstance(d, dict) else {}
    if not o.get("engineFixed") or (d["make"], d["model"]) in GREW:
        continue
    y, near = int(d["modelYear"]), collections.Counter()
    for (yy, sc), n in by_vds.get((d["make"], vin[3:8]), {}).items():
        if abs(yy - y) <= 3:
            near[sc[0]] += n
    if sum(near.values()) >= 3:
        seen += 1
        if near.most_common(1)[0][0] != size_cyl(o["engine"])[0]:
            off.append(f"{y} {d['make']} {d['model']} {vin[3:8]}: {o['engine']} vs {dict(near)}")
check(f"engine: the same VIN pattern decodes to that size in the years around ({seen} cars)", seen > 1800 and not off, "; ".join(sorted(set(off))[:6]))
print(f"  engines corrected in the cache: {fixed_n}")

print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
sys.exit(1 if failures else 0)
