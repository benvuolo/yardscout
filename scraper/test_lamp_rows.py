#!/usr/bin/env python3
"""Offline test: headlight, tail light and mirror rows for the parts lists that
had none (lamp_years.txt, PARTS_GAPS §44) or only an HID, LED or tow mirror one
(§45): every window has a basis, no window adds to a row that is there, none
crosses a body or facelift we know.
Run: python3 scraper/test_lamp_rows.py"""
import contextlib
import io
import re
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
        js._read_lamp_years(text)
    except ValueError:
        return True
    return False


# 1. The file and its reader
READ = js._read_lamp_years
check("reader: windows, one year, some trims, comments",
      READ("# note\n\nA | headlights, some trims | 1996-2002 15034930, 2003 one year\nA | mirrors | 1994-1999 body\n")
      == {("A", "headlights"): [(1996, 2002, True), (2003, 2003, True)], ("A", "mirrors"): [(1994, 1999, False)]})
for name, line in {
    "a window without a basis": "A | headlights | 1996-2002",
    "an unknown part": "A | grille | 1996-2002 guide",
    "a missing cell": "A | 1996-2002 guide",
    "years the wrong way round": "A | headlights | 2002-1996 guide",
    "years named twice": "A | headlights | 1996-2002 guide, 2002-2004 guide",
    "several years called one year": "A | headlights | 1996-2002 one year",
}.items():
    check(f"reader refuses {name}", raises(line))
TEXT = js.LAMP_YEARS_FILE.read_text(encoding="utf-8")
TABLE = READ(TEXT)
BASIS = re.compile(r"(?:[0-9A-Z]{5,}|guide|facelifts §17|shop listings|body|one year)"
                   r"(?: \+ (?:guide|facelifts §17|shop listings|body))*")
cells = [(ln.split(" | ")[0], ln.split(" | ")[1], c) for ln in TEXT.splitlines() if ln and ln[0] != "#"
         for c in ln.split(" | ")[2].split(", ")]
bad = [c for c in cells if not BASIS.fullmatch(c[2].partition(" ")[2])]
check("every window says what it rests on", not bad, str(bad[:5]))
bad = [c for c in cells if "body" in c[2].split() and c[1] != "mirrors"]
check("body years alone carry no headlight or tail light", not bad, str(bad[:5]))
check("the file names more than 300 parts lists, no year before 1980 or after 2024",
      len({d for d, _ in TABLE}) > 300 and all(1980 <= a <= b <= 2024 for w in TABLE.values() for a, b, _ in w))

# 2. The parts table: one plain row of a kind per year at most, and no window over a known break
NAMES = {row["name"]: part for part, (row, _) in js._LAMP_PARTS.items()}
twice, over = [], []
for key, info in js.UNOBTANIUM_DB.items():
    lo, hi = info["year_range"]
    base = key.split(" (")[0]
    for part, (row, kind) in js._LAMP_PARTS.items():
        windows = TABLE.get((info["display"], part), ())
        new = [p for p in info["top_parts"] if p["name"] == row["name"]
               and any(a <= p.get("yr_min", lo) and p.get("yr_max", hi) <= b for a, b, _ in windows)]
        old = [p for p in info["top_parts"] if kind.search(p["name"]) and not any(p is q for q in new)
               and not js._only_some_had_it(p)]
        for p in new:
            ys = set(range(p["yr_min"], p["yr_max"] + 1))
            for q in [q for q in new if q is not p] + old:
                if ys & set(range(max(lo, q.get("yr_min", lo)), min(hi, q.get("yr_max", hi)) + 1)):
                    twice.append((info["display"], part, min(ys), q["name"]))
check("a window never adds to a year that has such a row (HID, LED, tow and folding ones apart)", not twice, str(twice[:5]))


# 3. Cars
HEAD, MIR, TAIL = (r["name"] for r in js._GENERIC_LAMP_ROWS)


def rows(year, make, model, **dec):
    out = js.match_vehicle(year, make, model, vin_decode={"trimQuality": "usable", **dec} if dec else None)
    return {p["name"]: p for e in out for p in e["top_parts"]}


def fits(year, make, model, part, **dec):
    return (rows(year, make, model, **dec).get(part) or {}).get("fits")


def status(year, make, model, part, **dec):
    r = rows(year, make, model, **dec).get(part)
    return "gone" if r is None else r.get("trim_status") or "sure"


for (y, mk, md, part), want in {
    # a facelift or another part number ends the window
    (2011, "Dodge", "Avenger", TAIL): "2011–2014",
    (2010, "Dodge", "Avenger", TAIL): "2008–2010",
    (2008, "Ford", "Fusion", HEAD): "2006–2009",
    (2005, "Toyota", "Prius", TAIL): "2004–2005",
    (2007, "Toyota", "Prius", TAIL): "2006–2009",
    (2002, "Ford", "Ranger", MIR): "1998–2005",
    (2008, "Ford", "Ranger", MIR): "2006–2011",
    (2009, "BMW", "328i", TAIL): "2009–2010",
    (2004, "Honda", "Odyssey", HEAD): "2002–2004",
    # nothing says how long the lamp ran: the car's own year
    (1996, "Ford", "Taurus", TAIL): "1996–1996",
}.items():
    got = fits(y, mk, md, part)
    check(f"{y} {mk} {md}: {part.split(' (')[0]} fit {want}", got == want, str(got))

for y, mk, md in ((1999, "Jeep", "Wrangler"), (1992, "Jeep", "Wrangler"), (1996, "Mazda", "MX-5 Miata"),
                  (1992, "Chevrolet", "Camaro"), (1990, "Toyota", "Pickup"), (1990, "Pontiac", "Firebird")):
    check(f"{y} {md}: sealed beams or pop-ups, no headlight row of ours", HEAD not in rows(y, mk, md))
for y, mk, md in ((1999, "Jeep", "Cherokee"), (1988, "Ford", "Ranger"), (1985, "Chevrolet", "Caprice"),
                  (1984, "Ford", "Mustang"), (1985, "Cadillac", "Eldorado"), (1988, "Jeep", "Comanche")):
    check(f"{y} {md}: sealed beams, no plain headlight row", not [n for n in rows(y, mk, md) if n.startswith("Headlights (")],
          str(sorted(rows(y, mk, md))))
for (y, mk, md), want in {(1990, "Ford", "Ranger"): "1989–1992", (1988, "Chevrolet", "Caprice"): "1987–1990",
                          (1989, "Ford", "Mustang"): "1987–1993"}.items():
    check(f"{y} {md}: the first replaceable-bulb headlights fit {want}", fits(y, mk, md, HEAD) == want, str(fits(y, mk, md, HEAD)))
for y, mk, md in ((2001, "Ford", "F-250 Super Duty"), (1996, "Chevrolet", "Blazer"), (1993, "Dodge", "Dakota")):
    check(f"{y} {md}: headlights only if equipped (base trucks had sealed beams)", status(y, mk, md, HEAD) == "unconfirmed",
          status(y, mk, md, HEAD))
r = rows(1998, "Chevrolet", "Express 1500")[HEAD]
check("Express: composite lamps only on better trims, if equipped, with a tip",
      r.get("trim_status") == "unconfirmed" and "sealed beam" in r.get("verify", ""), str(r))

for (y, mk, md, dec), want in {
    (2011, "Dodge", "Avenger", ""): "sure",               # every trim had power mirrors
    (2013, "Jeep", "Wrangler", "Sahara"): "vin",
    (2013, "Jeep", "Wrangler", ""): "unconfirmed",
    (2009, "Jeep", "Wrangler", ""): "gone",               # power mirrors came in 2011
    (2003, "Jeep", "Wrangler", ""): "gone",
    (2003, "Toyota", "Echo", ""): "gone",
    (2003, "Honda", "Civic", "DX"): "gone",
    (2003, "Honda", "Civic", "EX"): "vin",
    (1996, "Ford", "Taurus", ""): "unconfirmed",          # before 2000 no list says so
}.items():
    got = status(y, mk, md, MIR, **({"trim": dec} if dec else {}))
    check(f"{y} {md} {dec}: power mirrors {want}", got == want, got)

# §45: a row only some cars had (HID, LED, tow or folding mirrors) leaves room for the plain one
for (y, mk, md, trim, special, part), (want, window) in {
    (2008, "Acura", "TL", "", "OEM HID Headlights", HEAD): ("sure", "2008–2008"),
    (2005, "Acura", "TL", "", "OEM HID Headlights", HEAD): ("sure", "2004–2005"),       # another number from 2006
    (2006, "Infiniti", "G35", "", "OEM HID Headlights", HEAD): ("sure", "2005–2006"),
    (2017, "Kia", "Optima", "", "OEM LED Headlights", HEAD): ("sure", "2016–2018"),
    (2009, "Volvo", "XC90", "", "Xenon Headlights (pair)", HEAD): ("sure", "2007–2012"),
    (2008, "Ford", "F-150", "Lariat", "Power-Fold Tow Mirrors (pair)", MIR): ("vin", "2008–2008"),
    (2012, "Ford", "F-150", "XL", "Power-Fold Tow Mirrors (pair)", MIR): ("unconfirmed", "2011–2014"),   # an option there
    (2005, "Chevrolet", "Silverado 1500", "", "Tow Mirrors (manual, pair)", MIR): ("unconfirmed", "2003–2006"),
    (2010, "Chevrolet", "Tahoe", "", "Tow Mirrors (pair)", MIR): ("sure", "2009–2014"),
    (2004, "Dodge", "Ram 1500", "SLT", "Tow Mirrors (manual, pair)", MIR): ("vin", "2002–2008"),
}.items():
    dec = {"trim": trim} if trim else {}
    got = (status(y, mk, md, part, **dec), fits(y, mk, md, part, **dec), status(y, mk, md, special, **dec))
    check(f"{y} {md} {trim}: {part.split(' (')[0]} {want} {window} next to the {special}", got == (want, window, "unconfirmed"), str(got))

check("a model nobody sold that year gets no lamps through the entry that keeps it empty",
      not js.match_vehicle(2012, "Ram", "ProMaster 1500"))
check("lamps and mirrors count for the best part only when sure",
      js.match_vehicle(1998, "Chevrolet", "Express 1500")[0]["max_value"]
      == max(p["high"] for p in rows(1998, "Chevrolet", "Express 1500").values() if p.get("trim_status") != "unconfirmed"))

print(f"\n{'ALL PASS' if not FAILED else f'{len(FAILED)} FAILED: ' + ', '.join(FAILED)}")
sys.exit(bool(FAILED))
