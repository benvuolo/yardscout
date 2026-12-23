#!/usr/bin/env python3
"""Offline test: power windows, power mirrors and A/C are only certain on cars
that all had them (standard_equipment.txt, PARTS_GAPS §43).
Run: python3 scraper/test_standard_equipment.py"""
import contextlib
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
with contextlib.redirect_stdout(io.StringIO()):
    import junkyard_scraper as js

FAILED = []


def check(name, ok, why=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f" — {why}" if why and not ok else ""))
    if not ok:
        FAILED.append(name)


def raises(text):
    try:
        js._read_standard_equipment(text)
    except ValueError:
        return True
    return False


# 1. The file and its reader
READ = js._read_standard_equipment
check("reader: words, '-' cells, several items on one line, comments",
      READ("# note\n\nFord Focus | windows, mirrors | 2005-2007 | se, ses | s | cg x\nFord Focus | a/c | 2008 | - | - | cg x\n")
      == {("Ford Focus", "windows"): [(2005, 2007, js._came_on("se", "ses", not_on=("s",)))],
          ("Ford Focus", "mirrors"): [(2005, 2007, js._came_on("se", "ses", not_on=("s",)))],
          ("Ford Focus", "a/c"): [(2008, 2008, js._OPT)]})
check("reader: 'all' is certain, 'none' is no row",
      READ("A | windows | 2001 | all | - | b\nA | windows | 2002 | none | - | b")[("A", "windows")]
      == [(2001, 2001, js._STD), (2002, 2002, js._NOBODY)])
for name, line in {
    "a missing basis": "A | windows | 2001 | all | -",
    "an empty cell": "A | windows | 2001 | all |  | b",
    "an unknown item": "A | seats | 2001 | all | - | b",
    "years the wrong way round": "A | windows | 2005-2001 | all | - | b",
    "years named twice": "A | windows | 2001-2003 | all | - | b\nA | windows, a/c | 2003 | all | - | b",
    "a trim both on and not on": "A | windows | 2001 | se | se | b",
    "'all' with an exception": "A | windows | 2001 | all | s | b",
}.items():
    check(f"reader refuses {name}", raises(line))
TABLE = READ(js.STANDARD_EQUIPMENT_FILE.read_text(encoding="utf-8"))
check("the file names more than 300 parts lists, no year before 1987 or after 2024",
      len({d for d, _ in TABLE}) > 300 and all(1987 <= a <= b <= 2024 for ls in TABLE.values() for a, b, _ in ls))
check("A/C is never ruled out by trim (dealers installed it)",
      not [k for k, ls in TABLE.items() if k[1] == "a/c" for _, _, g in ls if g is js._NOBODY or g.get("equip", ((), ()))[1]])


# 2. Cars, by what the pages say about their trims
WIN, SWITCH, MIR, AC = ("Window Regulator + Motor (front)", "Power Window Master Switch",
                        "Side Mirrors (power, pair)", "A/C Compressor (clutch spins free)")


def says(year, make, model, trim=None, series=""):
    """{part: "sure" | "vin" | "listing" | "ask"} for one car; trim = what the VIN decode calls it."""
    decode = None if trim is None else {"trim": trim, "series": series, "trimQuality": "usable" if trim or series else "empty",
                                        "modelYear": str(year), "make": make, "model": model}
    found = js.match_vehicle(year, make, model, vin_decode=decode)
    return {p["name"]: {"": "sure", "unconfirmed": "ask"}.get(p.get("trim_status", ""), p.get("trim_status"))
            for p in (found[0]["top_parts"] if found else ())}


for want, car, part in (
    ("vin", (2004, "Honda", "Civic", "LX"), WIN), (None, (2004, "Honda", "Civic", "DX"), WIN),
    ("ask", (2004, "Honda", "Civic", "HX"), WIN), ("ask", (2004, "Honda", "Civic"), WIN),
    ("ask", (2004, "Honda", "Civic", "DX"), AC),                       # dealer A/C
    ("sure", (2009, "Honda", "Civic"), WIN), ("ask", (2009, "Honda", "Civic", "DX"), AC),
    ("vin", (2009, "Ford", "Focus", "SE"), WIN), (None, (2009, "Ford", "Focus", "S"), WIN),
    ("listing", (2002, "Ford", "F-150 XLT"), WIN), (None, (2002, "Ford", "F-150 XL"), SWITCH), ("ask", (2002, "Ford", "F-150"), WIN),
    (None, (2012, "Nissan", "Frontier", "S"), WIN), ("vin", (2012, "Nissan", "Frontier", "SV"), WIN),
    (None, (2002, "Jeep", "Wrangler", "Sport", "TJ"), WIN), (None, (1994, "Jeep", "Wrangler"), WIN), ("ask", (2010, "Jeep", "Wrangler"), WIN),
    # the decoder calls every 2007-09 half-ton "LS" and every three-quarter-ton "LT", work trucks too
    ("ask", (2008, "Chevrolet", "Silverado 1500", "LS", "1/2 Ton"), WIN), ("ask", (2008, "Chevrolet", "Silverado 2500HD", "LT", "3/4 Ton"), WIN),
    ("vin", (2012, "Chevrolet", "Silverado 1500", "LT", "1500"), WIN),
    # two-door work trucks kept cranks through 2021; the lists carry on past the last page
    ("ask", (2016, "Chevrolet", "Silverado 1500", "Work Truck/Fleet/Base", "1500"), WIN), ("vin", (2020, "Chevrolet", "Silverado 1500", "Trail Boss Custom", "1500"), WIN),
    ("ask", (2018, "GMC", "Sierra 1500", "Fleet/Base", "1500"), WIN), ("vin", (2018, "GMC", "Sierra 1500", "SLT", "1500"), WIN),
    ("vin", (2001, "Volkswagen", "Jetta", "GLS, GLI 1.8T"), WIN), (None, (2001, "Volkswagen", "Jetta", "GL"), WIN), ("vin", (2002, "Volkswagen", "Golf", "GLS"), WIN),
    ("sure", (2005, "Toyota", "Camry"), WIN), ("vin", (2001, "Toyota", "Camry", "LE"), WIN), ("ask", (2001, "Toyota", "Camry", "CE"), WIN),
    ("vin", (2016, "Nissan", "Versa", "SV"), WIN), ("ask", (2016, "Nissan", "Versa", "S"), WIN),      # as 2014, same body
    ("ask", (2006, "Ford", "F-250 Super Duty"), WIN),
    ("vin", (2016, "Jeep", "Renegade", "Latitude"), MIR), ("ask", (2016, "Jeep", "Renegade", "Sport"), MIR),
    ("ask", (2007, "Kia", "Sorento"), AC), ("sure", (2008, "Kia", "Sorento"), AC),
    ("ask", (1996, "Toyota", "Corolla"), WIN), ("ask", (1997, "Ford", "Explorer"), MIR), ("sure", (1996, "Lincoln", "Town Car"), WIN),  # before 2000
):
    got = says(*car).get(part)
    check(f"{' '.join(str(c) for c in car)}: {part} {want or 'no row'}", got == want, str(got))

# 3. Before 2000 only the named lists are certain; nothing else is
seen, loose = set(), set()
for info in js.UNOBTANIUM_DB.values():
    if id(info) in seen:
        continue
    seen.add(id(info))
    for p in info["top_parts"]:
        item = js._EQUIPMENT_ITEM.get(p["name"])
        if not item or info["display"] in js._EQUIPPED_BEFORE_2000[item]:
            continue
        for y in range(max(info["year_range"][0], p.get("yr_min", 0)), min(1999, info["year_range"][1], p.get("yr_max", 9999)) + 1):
            row = js._row_for(p, y, "") if "some" in p else p
            if row and not (row.get("option") or "equip" in row or "trim" in row):
                loose.add((info["display"], p["name"], y))
check("no other list calls them certain before 2000", not loose, str(sorted(loose)[:8]))
check("every 'if equipped' window, mirror and A/C row says how to spot it", all(js._verify_hint(n) for n in js._EQUIPMENT_ITEM))

print(f"\n{len(FAILED)} FAILURES: {FAILED}" if FAILED else "\nALL PASS")
sys.exit(1 if FAILED else 0)
