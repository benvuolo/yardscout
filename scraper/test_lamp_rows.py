#!/usr/bin/env python3
"""Offline test: headlight, tail light and mirror rows for the parts lists that
had none (lamp_years.txt, PARTS_GAPS §44) or only an HID, LED or tow mirror one
(§45): every window has a basis, no window adds to a row that is there, none
crosses a body or facelift we know, and a row ends where the lamp changed (§46).
Tailgates (§49): every pickup has one, a truck sold as a bare chassis has none.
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
      READ("# note\n\nA | headlights, some trims | 1996-2002 15034930, 2003 one year\nA | mirrors | 1994-1999 body\n"
           "A | tailgate | 1999-2007 15231877, 2008-2010 no years claimed\n")
      == {("A", "headlights"): [(1996, 2002, True, False), (2003, 2003, True, False)],
          ("A", "mirrors"): [(1994, 1999, False, False)],
          ("A", "tailgate"): [(1999, 2007, False, False), (2008, 2010, False, True)]})
for name, line in {
    "a window without a basis": "A | headlights | 1996-2002",
    "an unknown part": "A | grille | 1996-2002 guide",
    "a missing cell": "A | 1996-2002 guide",
    "years the wrong way round": "A | headlights | 2002-1996 guide",
    "years named twice": "A | headlights | 1996-2002 guide, 2002-2004 guide",
    "several years called one year": "A | headlights | 1996-2002 one year",
    "headlights without years": "A | headlights | 1996-2002 no years claimed",
}.items():
    check(f"reader refuses {name}", raises(line))
TEXT = js.LAMP_YEARS_FILE.read_text(encoding="utf-8")
TABLE = READ(TEXT)
BASIS = re.compile(r"(?:[0-9A-Z]{5,}|guide|facelifts §17|shop listings|body|one year)"
                   r"(?: \+ (?:guide|facelifts §17|shop listings|body))*")
cells = [(ln.split(" | ")[0], ln.split(" | ")[1], c) for ln in TEXT.splitlines() if ln and ln[0] != "#"
         for c in ln.split(" | ")[2].split(", ")]
bad = [c for c in cells if not BASIS.fullmatch(c[2].partition(" ")[2])
       and not (c[1] == "tailgate" and c[2].endswith(" no years claimed"))]
check("every window says what it rests on", not bad, str(bad[:5]))
bad = [c for c in cells if "body" in c[2].split() and c[1] != "mirrors"]
check("body years alone carry no headlight or tail light", not bad, str(bad[:5]))
check("the file names more than 300 parts lists, no year before 1980 or after 2024",
      len({d for d, _ in TABLE}) > 300 and all(1980 <= w[0] <= w[1] <= 2024 for ws in TABLE.values() for w in ws))

# 2. The parts table: one plain row of a kind per year at most, and no window over a known break
NAMES = {row["name"]: part for part, (row, _) in js._LAMP_PARTS.items()}
twice, over = [], []
for key, info in js.UNOBTANIUM_DB.items():
    lo, hi = info["year_range"]
    base = key.split(" (")[0]
    for part, (row, kind) in js._LAMP_PARTS.items():
        windows = TABLE.get((info["display"], part), ())
        new = [p for p in info["top_parts"] if p["name"] == row["name"]
               and any(w[0] <= p.get("yr_min", lo) and p.get("yr_max", hi) <= w[1] for w in windows)]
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

# §46: a row ends where the lamp changed, and the car on either side keeps one
_kinds = ("headlight", "tail light", "side mirrors")
_gaps = []
for (base, kind), years in js.PART_NUMBER_BREAKS.items():
    if kind not in _kinds:
        continue
    spans = [(max(e["year_range"][0], p.get("yr_min", 0)), min(e["year_range"][1], p.get("yr_max", 9999)))
             for k, e in js.UNOBTANIUM_DB.items() if re.sub(r" \d{4}-\d{4}$", "", k) == base
             for p in e["top_parts"] if kind in p["name"].lower()]
    for y in years:
        if any(a < y <= b for a, b in spans):
            _gaps.append((base, kind, y, "crosses"))
        _gaps += [(base, kind, yy, "no row") for yy in (y - 1, y) if not any(a <= yy <= b for a, b in spans)]
check("lamp cuts: no row crosses one, the year before and the year itself both have a row", not _gaps, str(_gaps[:6]))
for (y, mk, md, part), want in {
    (2000, "Honda", "Accord", HEAD): "1998–2000", (2002, "Honda", "Accord", HEAD): "2001–2002",
    (1995, "Honda", "Accord", TAIL): "1994–1995", (1997, "Honda", "Accord", TAIL): "1996–1997",
    (2002, "Honda", "Civic", TAIL): "2001–2002", (2012, "Honda", "Civic", TAIL): "2012–2012", (2014, "Honda", "Civic", TAIL): "2013–2015",
    (2008, "Ford", "Focus", TAIL): "2008–2008", (2010, "Ford", "Focus", TAIL): "2009–2011",
    (2013, "Ford", "Focus", MIR): "2012–2014", (2016, "Ford", "Focus", MIR): "2015–2018",
    (2014, "Ford", "Escape", MIR): "2013–2016", (2018, "Ford", "Escape", MIR): "2017–2019",
    (2012, "Chevrolet", "Equinox", MIR): "2010–2014", (2016, "GMC", "Terrain", "Side Mirrors (pair)"): "2015–2017",
    (1996, "Ford", "Explorer", TAIL): "1995–1997", (2000, "Ford", "Explorer", TAIL): "1998–2001",
    (1995, "Jeep", "Cherokee", TAIL): "1984–1996", (1999, "Jeep", "Cherokee", TAIL): "1997–2001",
    (2003, "Toyota", "4Runner", HEAD): "2003–2005", (2008, "Toyota", "4Runner", HEAD): "2006–2009",
    (2007, "Toyota", "RAV4", TAIL): "2006–2008", (2011, "Toyota", "RAV4", TAIL): "2009–2012",
    (2004, "Chrysler", "PT Cruiser", "Headlights (clear pair)"): "2001–2005",
    (2004, "Volkswagen", "Passat", "Headlights (clear, OEM)"): "2002–2005", (2014, "Volkswagen", "Passat", "Headlights (clear, OEM)"): "2012–2015",
    (1999, "BMW", "528i", HEAD): "1997–2000", (2002, "BMW", "530i", "Headlights (E39 halo, pair)"): "2001–2003",
    (2015, "Ford", "Taurus", HEAD): "2013–2019", (2004, "Ford", "F-150", HEAD): "2004–2008",   # one lamp all along: not cut
}.items():
    got = fits(y, mk, md, part)
    check(f"{y} {md}: {part.split(' (')[0]} {want}", got == want, str(got))
check("a 1999 BMW 528i has no halo headlights", "Headlights (E39 halo, pair)" not in rows(1999, "BMW", "528i"))

# §49: a tailgate on every pickup, none on a truck sold as a bare chassis
GATE = js._LAMP_PARTS["tailgate"][0]["name"]
PICKUP, CHASSIS = {"bodyClass": "Pickup"}, {"bodyClass": "Incomplete - Chassis Cab (Single Cab)"}
for (y, mk, md), window in {
    (2003, "Ford", "F-250 Super Duty"): "1999–2007", (2009, "Ford", "F-350 Super Duty"): "2008–2010",
    (2014, "Ford", "F-250"): "2011–2016", (1995, "Ford", "F-350"): "1992–1997", (1997, "Ford", "F-250"): "1992–1997",
    (2005, "Chevrolet", "Silverado 2500HD"): "2001–2006", (2007, "Chevrolet", "Silverado 2500HD Classic"): "2001–2007",
    (2012, "GMC", "Sierra 3500HD"): "2007–2014", (2006, "Nissan", "Frontier"): "2005–2007",
    (1999, "Mazda", "B2500"): "1998–2009", (1996, "Mazda", "B4000"): "1994–1997", (2003, "Ford", "Explorer Sport Trac"): "2001–2005",
    (2016, "Ford", "F-150"): "2015–2017", (1995, "GMC", "Sierra 1500"): "1988–1998",
    # it has one, but nothing says which years share it
    (2010, "Nissan", "Frontier"): None, (2010, "Toyota", "Tundra"): None, (2016, "Chevrolet", "Silverado 1500"): None,
    (2016, "GMC", "Sierra 2500HD"): None, (2020, "Ford", "F-150"): None, (1985, "Ford", "F-250"): None,
    (2009, "Chevrolet", "Avalanche"): None, (2008, "GMC", "Canyon"): None, (2005, "Subaru", "Baja"): None,
    (1985, "Chevrolet", "El Camino"): None,
}.items():
    got = (status(y, mk, md, GATE, **PICKUP), fits(y, mk, md, GATE, **PICKUP))
    check(f"{y} {md}: a tailgate, {window or 'no years claimed'}", got == ("sure", window), str(got))
_ld98 = js._carryover_body("Ford", "F-250", 1998, "")[1]        # every F-250 of 1998 had the F-150's body
check("1998 F-250: the light-duty truck's tailgate, 1997–1999",
      (_ld98, status(1998, "Ford", _ld98, GATE, **PICKUP), fits(1998, "Ford", _ld98, GATE, **PICKUP)) == ("F-250 Light Duty", "sure", "1997–1999"), _ld98)
for y, mk, md, part in ((2003, "Ford", "F-350 Super Duty", GATE), (2005, "Chevrolet", "Silverado 3500", GATE),
                        (1995, "GMC", "Sierra 3500", GATE), (2005, "Dodge", "Ram 3500", "Tailgate (clean)"),
                        (1995, "Chevrolet", "C/K 3500", GATE)):
    got = [status(y, mk, md, part, **d) for d in (PICKUP, CHASSIS, {})]
    check(f"{y} {md}: a pickup has a tailgate, a bare chassis none, unknown is if equipped", got == ["sure", "gone", "unconfirmed"], str(got))
    check(f"{y} {md}: the tip says why", "bare chassis" in rows(y, mk, md)[part].get("verify", ""))
check("a 3/4-ton truck without a VIN decode keeps its tailgate", status(2003, "Ford", "F-250 Super Duty", GATE) == "sure"
      and status(2005, "Dodge", "Ram 2500", "Tailgate (clean)") == "sure")
_two = [(y, mk, md, g) for y, mk, md in ((2005, "Dodge", "Ram 2500"), (2015, "Ram", "2500"), (2005, "Dodge", "Ram 1500"), (2005, "Dodge", "Ram 3500"),
                                         (2015, "Toyota", "Tundra"), (2010, "Ford", "F-250"), (2016, "GMC", "Sierra 1500"))
        for g in [[n for n, p in rows(y, mk, md, **PICKUP).items() if "ailgate" in n and p.get("trim_status") != "unconfirmed"]] if len(g) != 1]
check("one plain tailgate per truck, next to the one with a step or a camera", not _two, str(_two))
E57 = {"engine": "5.7L 8-cyl"}
check("a pickup without a parts list of its own: the basics and a tailgate",
      status(1996, "Isuzu", "Hombre", GATE, engine="2.2L 4-cyl", **PICKUP) == "sure"
      and status(1992, "Chevrolet", "C3500", GATE, **E57, **PICKUP) == "sure" and status(1992, "Chevrolet", "C3500", GATE, **E57, **CHASSIS) == "gone")
check("a Lincoln Blackwood has two side-opening doors, no tailgate",
      status(2002, "Lincoln", "Blackwood", GATE, engine="5.4L 8-cyl", **PICKUP) == "gone")
SUV = {"bodyClass": "Sport Utility Vehicle [SUV]/Multipurpose Vehicle [MPV]"}
EXT = "Tailgate (EXT pickup)"
check("Escalade: a tailgate on the EXT only, by its VIN or its name",
      [status(2005, "Cadillac", "Escalade", EXT, **PICKUP), status(2005, "Cadillac", "Escalade EXT", EXT, **SUV),
       status(2005, "Cadillac", "Escalade", EXT, **SUV), status(2015, "Cadillac", "Escalade", EXT)] == ["vin", "listing", "gone", "gone"])
check("a Dodge B2500 is a van, not the Mazda pickup", all("Ram" in m["display"] and GATE not in [p["name"] for p in m["top_parts"]]
      for m in js.match_vehicle(1997, "Dodge", "B2500", vin_decode={"bodyClass": "Cargo Van"})))
check("no car gets a tailgate", all(GATE not in rows(*c) for c in ((2005, "Honda", "Accord"), (2005, "Chevrolet", "Tahoe"), (2005, "Ford", "E-350"))))
_old, _twin = rows(1995, "GMC", "Sierra 1500", **PICKUP), rows(1995, "GMC", "C1500", **PICKUP)
check("a 1988-98 GMC Sierra lists what a GMC C1500 lists: the same truck", sorted(_old) == sorted(_twin), str(set(_old) ^ set(_twin)))

check("a model nobody sold that year gets no lamps through the entry that keeps it empty",
      not js.match_vehicle(2012, "Ram", "ProMaster 1500"))
check("lamps and mirrors count for the best part only when sure",
      js.match_vehicle(1998, "Chevrolet", "Express 1500")[0]["max_value"]
      == max(p["high"] for p in rows(1998, "Chevrolet", "Express 1500").values() if p.get("trim_status") != "unconfirmed"))

print(f"\n{'ALL PASS' if not FAILED else f'{len(FAILED)} FAILED: ' + ', '.join(FAILED)}")
sys.exit(bool(FAILED))
