"""§42 (PARTS_GAPS): a car that only shares a word of its name with another
model has its own rows, not that model's. Offline:
    python3 scraper/test_own_rows.py
"""
import contextlib
import io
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


def dec(trim="", drive="", body=""):
    return {"trim": trim, "series": "", "trimQuality": "usable" if trim else "empty", "driveType": drive,
            "bodyClass": body, "transmission": "", "engine": ""}


def look(year, make, model, d=None):
    """Displays of the entries a car takes, and its rows: name start -> (fits, "?" when "if equipped")."""
    hits = js.match_vehicle(year, make, model, d)
    return [h["display"] for h in hits], {p["name"]: (p.get("fits"), "?" if p.get("trim_status") == "unconfirmed" else "")
                                          for h in hits for p in h["top_parts"]}


def row(rows, start):
    return next((v for n, v in rows.items() if n.startswith(start)), None)


LAMP, TAIL, MIRROR, WINDOW, AC = ("Headlights", "Tail Lights", "Side Mirrors", "Window Regulator", "A/C Compressor")
# ---- 1. each car: its entry and nobody else's, and what a source says of it --
# year, make, model, decode, display, {row: None = not shown, "?" = if equipped, years = shown for sure}
CARS = [
    (2015, "Nissan", "Versa Note", None, "Nissan Versa Note",
     {LAMP: "2014–2016", MIRROR: "2014–2019", WINDOW: "?", "Power Window": "?", AC: "2014–2019", "Navigation": "?"}),
    (2018, "Nissan", "Versa Note", None, "Nissan Versa Note", {LAMP: "2017–2019", TAIL: "2017–2019"}),
    (2018, "Nissan", "Rogue Sport", dec("S", "FWD/Front-Wheel Drive"), "Nissan Rogue Sport",
     {LAMP: "2017–2019", "AWD Rear": None, "3rd Row": None, "Power Liftgate": None, AC: "?"}),
    (2018, "Nissan", "Rogue Sport", dec("SL", "AWD/All-Wheel Drive"), "Nissan Rogue Sport", {"AWD Rear": "2017–2022"}),
    (2014, "Nissan", "NV200", None, "Nissan NV200", {MIRROR: "?", WINDOW: "2013–2021", AC: "2013–2021"}),
    (2015, "Chevrolet", "City Express", None, "Chevrolet City Express",
     {MIRROR: "?", WINDOW: "?", AC: "?", "Tow Mirrors": None, "Rear Barn": None}),
    (2017, "Mitsubishi", "Outlander Sport", None, "Mitsubishi Outlander Sport",
     {LAMP: "2016–2017", WINDOW: "2011–2024", "3rd Row": None}),
    (2011, "Mitsubishi", "RVR", None, "Mitsubishi Outlander Sport", {LAMP: "2011–2015"}),
    (1999, "Mitsubishi", "Montero Sport", None, "Mitsubishi Montero Sport",
     {LAMP: "1997–1999", AC: "?", "Inclinometer": None, "Super Select": None, "Rear Diff": None}),
    (2002, "Mitsubishi", "Montero Sport", None, "Mitsubishi Montero Sport", {LAMP: "2000–2004", AC: "2000–2004"}),
    (2011, "Land Rover", "Range Rover Sport", None, "Range Rover Sport",
     {LAMP: "2010–2013", "Air Suspension": "2006–2013", "OEM Wheels": "2006–2013"}),
    (2015, "Land Rover", "Range Rover Sport", None, "Range Rover Sport", {LAMP: "2014–2017", "Air Suspension": "?"}),
    (2013, "Land Rover", "Range Rover Evoque", None, "Range Rover Evoque",
     {LAMP: "2012–2015", "Air Suspension": None, "OEM Wheels": None, AC: "2012–2019", "Power Liftgate": "?"}),
    (2016, "Land Rover", "Discovery Sport", None, "Land Rover Discovery Sport", {LAMP: "2015–2019", "Air Suspension": None}),
    (2014, "Hyundai", "Elantra GT", None, "Hyundai Elantra GT", {LAMP: "2013–2015", "Leather": "?"}),
    (2019, "Hyundai", "Elantra GT", None, "Hyundai Elantra GT", {LAMP: "2018–2020", "OEM LED": None, "Smart Cruise": None}),
    (2010, "Hyundai", "Elantra Touring", None, "Hyundai Elantra Touring", {LAMP: "2009–2012", AC: "2009–2012", "Navigation": None}),
    (2013, "Hyundai", "Elantra Coupe", None, "Hyundai Elantra Coupe", {TAIL: "2013–2014"}),
    (2012, "Honda", "Crosstour", None, "Honda Crosstour", {LAMP: "2010–2012", AC: "2010–2015", "Leather": "?"}),
    (2014, "Honda", "Accord Crosstour", None, "Honda Crosstour", {LAMP: "2013–2015"}),
    (2013, "Toyota", "Prius C", None, "Toyota Prius C",
     {LAMP: "2012–2014", "Hybrid Battery Pack": "2012–2019", "Inverter Assembly": "2012–2019", "Alternator": None,
      "Starter": None, AC: None, "DC-DC": None}),
    (2016, "Toyota", "Prius V", None, "Toyota Prius V",
     {LAMP: "2015–2017", "Hybrid Battery Pack": "2012–2017", "Alternator": None, "Starter": None, AC: None}),
    (2016, "Volkswagen", "Golf Sportwagen", None, "Volkswagen Golf SportWagen / Alltrack",
     {LAMP: "2015–2017", "GTI": None, "OEM LED": None}),
    (2018, "Volkswagen", "Golf Alltrack", None, "Volkswagen Golf SportWagen / Alltrack", {LAMP: "2018–2019"}),
    (2012, "Volkswagen", "Jetta SportWagen", None, "Volkswagen Jetta SportWagen", {LAMP: "2010–2014", "GLI": None}),
    (1992, "Chevrolet", "Lumina APV", None, "Chevrolet Lumina APV", {LAMP: "1990–1993", WINDOW: None, AC: "?"}),
    (1995, "Chevrolet", "Lumina APV", None, "Chevrolet Lumina APV", {LAMP: "1994–1996", WINDOW: "?", MIRROR: "?", AC: "?"}),
    (2016, "Scion", "iA", None, "Scion iA", {LAMP: "2016–2016"}),
    (2018, "Toyota", "Yaris iA", None, "Toyota Yaris iA / Yaris Sedan", {LAMP: "2017–2018"}),
    (2017, "Toyota", "Corolla iM", None, "Toyota Corolla iM", {LAMP: "2017–2018", "Entune": None}),
    (2011, "BMW", "535i GT xDrive", None, "BMW 5 Series Gran Turismo", {LAMP: "2010–2013", "iDrive": None, "Harman": None}),
    (2015, "BMW", "328i GT xDrive", None, "BMW 3 Series Gran Turismo", {LAMP: "2014–2016", "Sport Seats": None}),
]
bad = []
for year, make, model, d, display, want in CARS:
    shown, rows = look(year, make, model, d)
    if shown != [display]:
        bad.append((year, make, model, shown, display))
        continue
    for start, exp in want.items():
        got = row(rows, start)
        seen = None if got is None else "?" if got[1] else got[0]
        if seen != exp:
            bad.append((year, model, start, seen, exp))
check(f"{len(CARS)} cars take their own rows, and only those", not bad, str(bad))
# "the rows of the base model stay as they were"
BASE = [(2015, "Nissan", "Versa", "Nissan Versa"), (2018, "Nissan", "Rogue", "Nissan Rogue"),
        (2015, "Mitsubishi", "Outlander", "Mitsubishi Outlander"), (2002, "Mitsubishi", "Montero", "Mitsubishi Montero"),
        (2011, "Land Rover", "Range Rover", "Range Rover"), (2014, "Hyundai", "Elantra", "Hyundai Elantra"),
        (2013, "Toyota", "Prius", "Toyota Prius"), (2016, "Volkswagen", "Golf", "Volkswagen Golf / GTI / R"),
        (2012, "Volkswagen", "Jetta", "Volkswagen Jetta / GLI"), (1992, "Chevrolet", "Lumina", "Chevrolet Lumina"),
        (2015, "Chevrolet", "Express 1500", "Chevrolet Express"), (2018, "Toyota", "Corolla", "Toyota Corolla"),
        (2011, "BMW", "535i xDrive", "BMW 5 Series"), (2015, "BMW", "328i xDrive", "BMW 3 Series")]
bad = [(c, look(*c[:3])[0]) for c in BASE if len(look(*c[:3])[0]) != 1 or not look(*c[:3])[0][0].startswith(c[3])]
check(f"{len(BASE)} base models keep their entry", not bad, str(bad))

# ---- 2. two models' words in one name (§42.3) -------------------------------
NAMES = [(1995, "Chevrolet", "C1500 Suburban", "Chevy Suburban"), (1996, "GMC", "K1500 Suburban", None),
         (1984, "Chevrolet", "K20 Suburban", None), (1985, "Chevrolet", "C10 Suburban", None),
         (1994, "Honda", "Civic Del Sol", "Honda Del Sol"), (2003, "Subaru", "Legacy Outback", "Subaru Outback"),
         (1998, "Subaru", "Impreza Outback", "Subaru Impreza"), (2008, "Subaru", "Impreza Outback Sport", "Subaru Impreza"),
         (1995, "Chevrolet", "C1500", "Chevy C1500 OBS")]
got = [(c[:3], look(*c[:3])[0]) for c in NAMES]
check("a name with two models' words takes one entry", all(len(g) == 1 for _, g in got), str([g for g in got if len(g[1]) != 1]))
bad = [(c, g) for c, (_, g) in zip(NAMES, got) if c[3] and g and c[3] not in g[0]]
check("... and it is the car's own", not bad, str(bad))
check("the pickup's bed and tailgate rows are not on a Suburban",
      not [n for c in NAMES[:2] for n in look(*c[:3])[1] if re.search(r"\bbed\b|tailgate \(|tow mirrors \(manual", n, re.I)],
      str([look(*c[:3])[1].keys() for c in NAMES[:2]]))

# ---- 3. the Prius converter sits in the inverter (§42.2) ---------------------
entries = {id(e): e for e in js.UNOBTANIUM_DB.values()}.values()
check("no separate DC-DC converter row on a hybrid", not [(e["display"], p["name"]) for e in entries for p in e["top_parts"]
                                                          if "dc-dc" in p["name"].lower() and e["make"] == "Toyota"])
check("the 2016-22 Prius has an inverter row of its own years", row(look(2017, "Toyota", "Prius")[1], "Inverter Assembly") is not None
      and row(look(2017, "Toyota", "Prius")[1], "Inverter Assembly")[0] == "2016–2022", str(look(2017, "Toyota", "Prius")[1]))

# ---- 4. guards ---------------------------------------------------------------
OWN = ("versa note", "rogue sport", "nv200", "city express", "outlander sport", "montero sport", "range rover sport",
       "range rover evoque", "discovery sport", "elantra gt", "elantra touring", "elantra coupe", "accord crosstour",
       "prius c", "prius v", "golf sportwagen", "jetta sportwagen", "lumina apv", "scion ia", "yaris ia", "corolla im",
       "bmw 5 gt", "bmw 3 gt", "explorer sport", "explorer sport trac")
bad, seen = [], 0
for k, e in js.UNOBTANIUM_DB.items():
    base = re.sub(r" \d{4}-\d{4}$", "", k)
    if base not in OWN or k == base:
        continue
    seen += 1
    lo, hi = e["year_range"]
    for p in e["top_parts"]:
        a, b = p.get("yr_min", lo), p.get("yr_max", hi)
        if not lo <= a <= b <= hi:
            bad.append((k, p["name"], a, b))
        if p["name"].startswith(("Headlights", "Tail Lights")) and [y for y in js.FACELIFT_BREAKS.get(k, ()) if a < y <= b]:
            bad.append((k, p["name"], "crosses a facelift"))
    spans = {}
    for p in e["top_parts"]:
        for y in range(p.get("yr_min", lo), p.get("yr_max", hi) + 1):
            spans.setdefault((p["name"], y), []).append(1)
    bad += [(k, n, y, "twice") for (n, y), c in spans.items() if len(c) > 1]
check(f"{seen} own entries: every row inside its body's years, none twice", not bad and seen >= len(OWN), str(bad[:6]) + str(seen))
sure = [(e["display"], p["name"]) for e in entries for p in e["top_parts"]
        if e["display"] in {c[4] for c in CARS} and re.match(r"Sunroof|Leather|Navigation|Roof Rails|16\"/17\"|Power Liftgate", p["name"])
        and not p.get("option")]
check("sunroof, leather, navigation, rails, alloys and liftgate rows of these cars are options", not sure, str(sure[:5]))

print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
sys.exit(1 if failures else 0)
