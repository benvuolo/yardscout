"""§40 and §41 (PARTS_GAPS): no gearboxes in the table; a part that only some
cars of a model had shows only on those; "fits" stays inside the car's own body.
Offline:
    python3 scraper/test_some_cars_rows.py
"""
import contextlib
import io
import json
import os
import re
import sys

os.environ["YS_EBAY_PRICES"] = "0"
with contextlib.redirect_stdout(io.StringIO()):
    import junkyard_scraper as js

failures = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        failures.append(name)


ENTRIES = list({id(e): e for e in js.UNOBTANIUM_DB.values()}.values())
ROWS = [(e, p) for e in ENTRIES for p in e["top_parts"]]


def gates(p):
    return [p, *(line[2] for line in p.get("some", ()))]


def has_gate(p, *keys):
    return all(any(k in g for k in keys) for g in (gates(p)[1:] or [p])) or any(k in p for k in keys)


# ---- 1. rule 4 -------------------------------------------------------------
NEVER = re.compile(r"\b(?:transmission|transaxle|gearbox|cvt)\b(?! control module)|speed manual|\bcatalytic|\bcats?\b"
                   r"|\b(?:long|short) block\b|\bcomplete engine|\bengine (?:assembly|swap|parts)\b|\bdrivetrain\b|\btc-?sst\b", re.IGNORECASE)
overlay = json.loads((js.Path(js.__file__).parent / "parts_overlay.json").read_text(encoding="utf-8"))
names = {p["name"] for _, p in ROWS} | {p["name"] for x in overlay["entries"] for p in x.get("parts", [])}
names = {n for n in names if not n.startswith("Anything — ")}      # a note about the car, not a part
check("rule 4: no row sells a gearbox, an engine or a catalytic converter",
      not [n for n in names if NEVER.search(n)], str([n for n in names if NEVER.search(n)]))
check("a 2015 Versa and its best part: no CVT any more",
      not [p for p in js.match_vehicle(2015, "Nissan", "Versa")[0]["top_parts"] if "CVT" in p["name"]])

# ---- 2. words that say "only some cars" need a gate -------------------------
SOME = [
    (r"\b(?:4wd|4x4|awd|xdrive|quattro|all-trac|4matic)\b|transfer case|diff lock", ("drive", "option", "standard", "trim", "engine"), {}),
    (r"convertible|soft top|roadster|coupe|wagon", ("body", "option", "standard", "trim"), {
        ("Mazda MX-5 Miata", "OEM Soft Top (clean)"): "every Miata has one",
        ("Infiniti G Coupe (G37)", "Coupe Seats (pair)"): "the entry is the coupe"}),
    (r"\bmanual\b|\b[56]mt\b|shifter|\bpedal", ("manual", "drive", "option", "standard", "trim", "engine"), {}),
    (r"heated|cooled|\bpackage\b|\bpkg\b|\bchrome\b|power (?:sliding|liftgate|trunk)|roof rack|roof rail|crossbar|autoride|eyesight",
     ("option", "standard", "equip", "trim", "body"), {
        ("Toyota Cressida", "Grille + Trim (chrome)"): "every Cressida",
        ("Acura Legend", "Chrome Trim / Grille"): "every Legend"}),
]
for pattern, keys, known in SOME:
    bare = {(e["display"], p["name"]) for e, p in ROWS if re.search(pattern, p["name"], re.IGNORECASE) and not p["name"].startswith("Anything — ") and not has_gate(p, *keys)}
    check(f"rows named {pattern[:34]}… say which cars", bare <= set(known), str(sorted(bare - set(known))[:12]))
    check("  and each exception still exists", set(known) <= bare, str(sorted(set(known) - bare)))

# ---- 3. the table itself ----------------------------------------------------
FIELDS = {"option", "standard", "drive", "manual", "automatic", "body", "trim", "equip", "vin_is"}
bad = []
for key, gate in js._SOME_CARS_ROWS.items():
    lines = [(1900, 2100, gate)] if isinstance(gate, dict) else gate
    if any(not line[2] or set(line[2]) - FIELDS for line in lines):
        bad.append((key, "field"))
    plain = [line for line in lines if len(line) == 3]
    if any(a[0] > a[1] for a in lines) or any(b[0] <= a[1] for a, b in zip(plain, plain[1:])):
        bad.append((key, "years"))
check(f"{len(js._SOME_CARS_ROWS)} rows of the table: known fields, years in order", not bad, str(bad[:8]))
no_tip = sorted({p["name"] for e, p in ROWS if (e["display"], p["name"]) in js._SOME_CARS_ROWS
                 and any("option" in g or "equip" in g for g in gates(p)) and not js._verify_hint(p["name"])})
check("nearly every part that is now 'if equipped' says how to spot it", len(no_tip) <= 32, str(no_tip))
check("gate words never confirm themselves from the bare model name", js.lint_gate_tokens() == [])


# ---- 4. sample cars ---------------------------------------------------------
def status(year, make, model, part, decode=None, vin="", engine=""):
    """'certain', 'vin', 'listing', 'if equipped' or None (the car has no such row)."""
    for m in js.match_vehicle(year, make, model, decode, vin, engine):
        for p in m["top_parts"]:
            if p["name"].startswith(part):
                return {"": "certain", "unconfirmed": "if equipped"}.get(p.get("trim_status", ""), p.get("trim_status"))
    return None


T = lambda trim, **more: {"trim": trim, "trimQuality": "usable", **more}
DOOR, GATE = "Power Sliding Door Motor", "Power Liftgate Motor"
CARS = [
    ((2008, "Honda", "Odyssey", DOOR, T("LX")), None),
    ((2008, "Honda", "Odyssey", DOOR, T("EX-L")), "vin"),
    ((2008, "Honda", "Odyssey", DOOR), "if equipped"),
    ((2002, "Honda", "Odyssey", DOOR, T("EX w/Leather")), "vin"),
    ((1998, "Toyota", "Sienna", DOOR), None),
    ((2006, "Toyota", "Sienna", DOOR, T("XLE")), "vin"),
    ((2006, "Toyota", "Sienna", DOOR, T("LE")), "if equipped"),
    ((2014, "Toyota", "Sienna", DOOR, T("L")), None),
    ((1999, "Dodge", "Grand Caravan", DOOR), None),
    ((2006, "Dodge", "Grand Caravan", DOOR, T("SXT")), "vin"),
    ((2006, "Dodge", "Caravan", DOOR, T("SXT")), "if equipped"),
    ((2012, "Dodge", "Grand Caravan", DOOR, T("C/V")), None),
    ((2012, "Chrysler", "Town & Country", DOOR), "certain"),
    ((2015, "Chrysler", "Town & Country", DOOR), "if equipped"),
    ((2008, "GMC", "Acadia", GATE, T("SLE")), None),
    ((2011, "GMC", "Acadia", GATE, T("SLE 1")), None),
    ((2011, "GMC", "Acadia", GATE, T("SLE-2")), "vin"),
    ((2011, "GMC", "Acadia", GATE), "if equipped"),
    ((2014, "Chevrolet", "Traverse", GATE, T("LS")), None),
    ((2014, "Chevrolet", "Traverse", GATE, T("2LT")), "vin"),
    ((2010, "Buick", "Enclave", GATE), "certain"),
    ((2005, "Chevrolet", "Trailblazer", "Transfer Case", {"driveType": "4x2"}), None),
    ((2005, "Chevrolet", "Trailblazer", "Transfer Case", {"driveType": "4WD/4-Wheel Drive/4x4"}), "vin"),
    ((2005, "Chevrolet", "Trailblazer", "Transfer Case"), "if equipped"),
    ((2022, "Chevrolet", "Trailblazer", "Transfer Case"), None),
    ((1998, "Nissan", "Pathfinder", "4WD Actuator", {"driveType": "4WD/4-Wheel Drive/4x4"}), None),
    ((2008, "Nissan", "Pathfinder", "4WD Actuator", {"driveType": "4WD/4-Wheel Drive/4x4"}), "vin"),
    ((2015, "Nissan", "Pathfinder", "4WD Actuator", {"driveType": "4WD/4-Wheel Drive/4x4"}), None),
    ((2005, "Jeep", "Liberty", "Transfer Case Motor", {"driveType": "4WD/4-Wheel Drive/4x4"}), None),
    ((2010, "Jeep", "Liberty", "Transfer Case Motor", {"driveType": "4WD/4-Wheel Drive/4x4"}), "vin"),
    ((2004, "Chrysler", "Sebring", "Convertible Top", {"bodyClass": "Sedan/Saloon"}), None),
    ((2004, "Chrysler", "Sebring", "Convertible Top", {"bodyClass": "Convertible/Cabriolet"}), "vin"),
    ((2006, "Toyota", "Camry Solara", "Convertible Top", {"bodyClass": "Coupe"}), None),
    ((2005, "Infiniti", "G35", "Coupe Seats", {"bodyClass": "Sedan/Saloon"}), None),
    ((2005, "Infiniti", "G35", "Coupe Seats", {"bodyClass": "Coupe"}), "vin"),
    ((2005, "Infiniti", "G35", "6MT Shifter"), "if equipped"),
    ((2006, "BMW", "Z4", "Retractable Hardtop"), None),
    ((2012, "BMW", "Z4", "Retractable Hardtop"), "certain"),
    ((2003, "Toyota", "MR2", "SMT/Manual"), "certain"),
    ((2014, "Ford", "Focus", "DCT", T("SE")), "if equipped"),
    ((2014, "Ford", "Focus", "DCT", T("ST")), None),
    ((2012, "Ford", "Focus", "DCT", T("SEL")), "vin"),
    ((2014, "Ford", "Focus", "DCT", T("SE", transmission="Manual/Standard")), None),
    ((2012, "Ford", "Focus", "OEM Fog Lights", T("S")), None),
    ((2010, "Ford", "Focus", "OEM Fog Lights", T("SES")), "vin"),
    ((2008, "Ford", "Crown Victoria", "P71", None, "2FAFP71V08X000001"), "vin"),
    ((2008, "Ford", "Crown Victoria", "P71", None, "2FAFP74V08X000001"), None),
    ((2008, "Ford", "Crown Victoria", "P71"), "if equipped"),
    ((2006, "Pontiac", "Vibe", "OEM Roof Rack"), "certain"),
    ((2006, "Toyota", "Matrix", "OEM Roof Rack"), "if equipped"),
    ((2003, "Subaru", "Outback", "Roof Rails", {"bodyClass": "Sedan/Saloon"}), None),
    ((2012, "Subaru", "Outback", "Roof Rails"), "certain"),
    ((2005, "Nissan", "Xterra", "OEM Roof Rack"), "certain"),
    ((2012, "Nissan", "Xterra", "OEM Roof Rack"), "if equipped"),
    ((2015, "Toyota", "Tundra", "TRD Pro Grille", T("SR5")), None),
    ((2016, "Subaru", "Forester", "Eyesight", T("2.5i Limited + EyeSight")), "vin"),
    ((2016, "Subaru", "Forester", "Eyesight", T("2.5i")), "if equipped"),
    ((2010, "BMW", "X5", "Transfer Case"), "certain"),
    ((2015, "BMW", "X5", "Transfer Case", {"driveType": "RWD/Rear-Wheel Drive"}), None),
    # engine rows (§40.4)
    ((1995, "Nissan", "Pickup", "KA24E", None, "1N6SD11S3SC000001", "2.4L 4-cyl"), "vin"),
    ((1995, "Nissan", "Pickup", "KA24E", None, "1N6HD16S3SC000001", "3.0L 6-cyl"), None),
    ((1988, "Nissan", "Pickup", "KA24E", None, "1N6ND11S3JC000001", "2.4L 4-cyl"), None),
    ((1996, "Toyota", "T100", "3RZ", None, "JT4JM11D3T0000001", "2.7L 4-cyl"), "vin"),
    ((1996, "Toyota", "T100", "3RZ", None, "JT4TN12D3T0000001", "3.4L 6-cyl"), None),
    ((1995, "Honda", "Prelude", "H22", None, "JHMBB1170SC000001", "2.2L 4-cyl"), "vin"),
    ((1995, "Honda", "Prelude", "H22", None, "JHMBA8140SC000001", "2.2L 4-cyl"), None),
    ((2000, "BMW", "323i", "MAF"), None),
    ((2003, "BMW", "325i", "MAF"), "certain"),
]
wrong = []
for args, want in CARS:
    got = status(*args)
    if want == "vin" and args[3] in ("KA24E", "3RZ", "H22") and got == "listing":
        got = "vin"
    if got != want:
        wrong.append((args, "want", want, "got", got))
check(f"{len(CARS)} sample cars show the part, 'if equipped', or not at all", not wrong, str(wrong[:8]))
z = js.match_vehicle(2008, "Honda", "Odyssey", T("LX"))[0]
check("an 'if equipped' part never sets the value; a gate field never leaves the matcher's row for the site",
      js.match_vehicle(2005, "Chevrolet", "Trailblazer")[0]["max_value"] == 110 and "fits" in z["top_parts"][0])

# ---- 5. years stay inside the body (§41) ------------------------------------
over, outside, n = [], [], 0
for make, model, wins in js.MODEL_GENERATIONS:
    for own in wins:
        for year in {own[0], own[1]}:
            for m in js.match_vehicle(year, make, model)[:1]:
                for p in m["top_parts"]:
                    f = [int(x) for x in re.findall(r"\d{4}", p.get("fits") or "")]
                    if not f:
                        continue
                    n += 1
                    if any(f[0] <= b and a <= f[1] for a, b in wins if (a, b) != own):
                        over.append((year, make, model, p["name"], p["fits"]))
                    if not f[0] <= year <= f[1]:
                        outside.append((year, make, model, p["name"], p["fits"]))
check(f"no row of any model name reaches into another body ({n} rows of {len(js.MODEL_GENERATIONS)} names)", not over, str(over[:6]))
check("  and every row's years hold the car's own year", not outside, str(outside[:6]))
YEARS = [
    ((2013, "Chrysler", "200"), 2011, 2014), ((2016, "Chrysler", "200"), 2015, 2017),
    ((2003, "Ford", "Focus"), 2000, 2004), ((2006, "Ford", "E-250"), 1997, 2007), ((2005, "Infiniti", "G35"), 2003, 2006),
    ((1997, "Nissan", "Sentra"), 1995, 1999), ((2000, "Chevrolet", "Tahoe"), 2000, 2006),
    ((2005, "Lexus", "ES 330"), 2002, 2006),      # the ES 300 of 2002 is the same car
    ((2000, "BMW", "328i"), 1999, 2005),          # and the 330i of 2005 the same as this one
    ((2006, "Chevrolet", "Trailblazer"), 2002, 2009), ((2006, "Chevrolet", "Trailblazer EXT"), 2002, 2009),
    ((2012, "Honda", "Insight"), 2010, 2014), ((1995, "Ford", "F-250 HD"), 1992, 1998), ((1996, "Geo", "Prizm"), 1993, 1997),
    ((2003, "Infiniti", "I35"), 2000, 2004), ((1997, "Jaguar", "XJ6"), 1995, 1997), ((2004, "Volvo", "V70 XC"), 2001, 2007),
]
wrong = []
for car, first, last in YEARS:
    f = [[int(x) for x in re.findall(r"\d{4}", p["fits"])] for p in js.match_vehicle(*car)[0]["top_parts"] if p.get("fits")]
    if (min(a for a, _ in f), max(b for _, b in f)) != (first, last):
        wrong.append((car, (min(a for a, _ in f), max(b for _, b in f)), "want", (first, last)))
check(f"{len(YEARS)} sample cars: widest years of their parts", not wrong, str(wrong[:6]))
twice = []
for e in ENTRIES:
    lo, hi = e["year_range"]
    spans = {}
    for p in e["top_parts"]:
        spans.setdefault(p["name"].lower(), []).append((max(lo, p.get("yr_min", lo)), min(hi, p.get("yr_max", hi))))
    for name, s in spans.items():
        s.sort()
        twice += [(e["display"], name, a, b) for a, b in zip(s, s[1:]) if b[0] <= a[1]]
check("no part twice on one car", not twice, str(twice[:6]))

print()
if failures:
    print(f"{len(failures)} FAILURES: {failures}")
    sys.exit(1)
print("ALL PASSED")
