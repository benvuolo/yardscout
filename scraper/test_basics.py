"""§37 (PARTS_GAPS): the basics on every car, without year claims, and no
gas-engine parts on hybrids and electric cars. Offline:
    python3 scraper/test_basics.py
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


def dec(engine="", body="Sedan/Saloon", trim="", quality="empty", series="", drive=""):
    return {"trim": trim, "series": series, "trimQuality": quality, "bodyClass": body, "driveType": drive,
            "transmission": "", "engine": engine}


def rows(year, make, model, d=None, vin="", engine=""):
    ms = js.match_vehicle(year, make, model, vin_decode=d, vin=vin, engine=engine)
    return {p["name"]: p for m in ms for p in m["top_parts"]}


ALT, START, CLUSTER, CLIMATE, REG, SWITCH, ECM = (p["name"] for p, _ in js._EVERGREEN_PARTS)
BASICS = {ALT, START, CLUSTER, CLIMATE, REG, SWITCH, ECM}

# ---- 1. the basics are there, and claim no years --------------------------
SAMPLES = ((2010, "MINI", "Cooper"), (2015, "Chevrolet", "Sonic"), (2008, "Audi", "A4"), (2005, "Chrysler", "Pacifica"),
           (2007, "Dodge", "Magnum"), (2003, "Toyota", "Highlander"), (2010, "Kia", "Forte"), (2001, "Chevrolet", "S10"),
           (2007, "Toyota", "Avalon"), (2004, "BMW", "X3"), (2012, "MINI", "Hardtop"), (2009, "MINI", "Clubman"),
           (2003, "Nissan", "Xterra"), (2008, "Chevrolet", "Express 2500"))
bad = [(q, sorted(BASICS - set(rows(*q)))) for q in SAMPLES if BASICS - set(rows(*q))]
check("common models list all seven basics", not bad, str(bad))
bad = []
for key in js._BASICS_KEYS:
    e = js.UNOBTANIUM_DB[key]
    for p in e["top_parts"]:
        if p["name"].startswith("Tailgate ("):
            continue        # §49: every pickup had one, whatever the year
        if p.get("no_span") and p["name"] not in BASICS:
            bad.append((key, p["name"]))
        if p.get("no_span") and p["yr_min"] < js._BASICS_FIRST_YEAR:
            bad.append((key, p["name"], p["yr_min"]))
check("only the seven basics and a pickup's tailgate go without years, the basics never before 1988", not bad, str(bad[:5]))
r = rows(2015, "Chevrolet", "Sonic")
check("a basic of §37 ships no 'fits'; the model's own rows keep theirs",
      "fits" not in r[ALT] and "fits" not in r[CLUSTER] and r["Headlights (clear, non-hazed)"].get("fits"), str(r[ALT]))
check("the older basics keep their generation span", rows(2004, "Toyota", "Camry")[ALT]["fits"] == "2002–2006")

# ---- 2. a hand-made row wins, for the years it covers ---------------------
bad = []
for key in js._BASICS_KEYS:
    e = js.UNOBTANIUM_DB[key]
    lo, hi = e["year_range"]
    for part, tokens in js._EVERGREEN_PARTS:
        own = {y for p in e["top_parts"] if not p.get("no_span") and any(t in p["name"].lower() for t in tokens)
               for y in range(p.get("yr_min", lo), p.get("yr_max", hi) + 1)}
        new = [y for p in e["top_parts"] if p.get("no_span") and p["name"] == part["name"]
               for y in range(p["yr_min"], p["yr_max"] + 1)]
        if own & set(new) or len(new) != len(set(new)):
            bad.append((key, part["name"]))
check("no year has a basic twice, or next to the entry's own row", not bad, str(bad[:5]))

# ---- 3. power windows -----------------------------------------------------
for q, want in (((2015, "Chevrolet", "Sonic"), "unconfirmed"), ((2001, "Chevrolet", "S10"), "unconfirmed"),
                ((2004, "Dodge", "Neon"), "unconfirmed"), ((2005, "Nissan", "Xterra"), "unconfirmed"),
                ((2010, "MINI", "Cooper"), None), ((1999, "Subaru", "Legacy"), "unconfirmed"), ((2003, "Subaru", "Legacy"), None)):
    got = rows(*q)[SWITCH].get("trim_status")
    check(f"{q}: window switch {'if equipped' if want else 'plain'}", got == want, str(got))

# ---- 4. hybrids and electric cars -----------------------------------------
GAS = {ALT, START}
for label, q, gone, kept in (
        ("Volt", (2013, "Chevrolet", "Volt", dec("1.4L 4-cyl Electric", "Hatchback/Liftback/Notchback")), GAS, {CLIMATE}),
        ("C-Max", (2013, "Ford", "C-Max", dec("2.0L 4-cyl", "Hatchback/Liftback/Notchback")), GAS, {CLIMATE}),
        ("Prius", (2010, "Toyota", "Prius"), GAS, {CLIMATE, CLUSTER, ECM}),
        ("RX 400h", (2007, "Lexus", "RX 400h", dec("3.3L 6-cyl")), GAS, {CLIMATE}),
        ("Accord Hybrid 2015", (2015, "Honda", "Accord Hybrid"), GAS, {CLIMATE}),
        ("Civic Hybrid 2008 keeps its starter", (2008, "Honda", "Civic Hybrid"), {ALT}, {START}),
        ("Focus Electric", (2013, "Ford", "Focus", dec("Electric", "Hatchback/Liftback/Notchback")), GAS | {ECM, CLUSTER}, {CLIMATE}),
        ("Leaf, no entry of its own", (2012, "Nissan", "Leaf", dec("Electric", "Hatchback/Liftback/Notchback")), GAS | {ECM, CLUSTER}, {CLIMATE}),
        ("gas Fusion", (2013, "Ford", "Fusion", dec("2.5L 4-cyl")), set(), GAS),
        ("gas Escape", (2010, "Ford", "Escape", dec("2.5L 4-cyl", "Sport Utility Vehicle [SUV]/Multi-Purpose Vehicle [MPV]")), set(), GAS)):
    got = set(rows(*q))
    check(f"{label}", not (gone & got) and kept <= got, f"wrong {sorted(gone & got)}, missing {sorted(kept - got)}")
bad = []
for key, e in js.UNOBTANIUM_DB.items():
    for kw in e.get("match") or (key,):
        if not re.search(r"\b(hybrid|volt|c-max|leaf|bolt|electric)\b", f"{kw} {e['display']}", re.IGNORECASE):
            continue
        lo, hi = e["year_range"]
        for y in range(max(lo, 2000), min(hi, 2024) + 1):
            if ALT in rows(y, e["make"], kw):
                bad.append((y, e["make"], kw))
check("no hybrid or electric model name in the table gets an alternator", not bad, str(bad[:5]))

# ---- 5. a model with no entry: from the VIN decode only -------------------
r = rows(2006, "Kia", "Amanti", dec("3.8L 6-cyl"))
check("no entry, engine and body known: the seven basics, power windows 'if equipped'",
      set(r) == BASICS and {n for n, p in r.items() if p.get("trim_status") == "unconfirmed"} == {REG, SWITCH}
      and not any("fits" in p for p in r.values()), str({n: p.get("trim_status") for n, p in r.items()}))
check("before 1994 without the window rows", set(rows(1992, "Oldsmobile", "Eighty-Eight", dec("3.8L 6-cyl"))) == BASICS - {REG, SWITCH})
for label, q in (("no decode", (2006, "Kia", "Amanti")), ("no engine", (2006, "Kia", "Amanti", dec())),
                 ("no body", (2006, "Kia", "Amanti", dec("3.8L 6-cyl", ""))), ("1985", (1985, "Ford", "LTD", dec("5.0L 8-cyl"))),
                 ("motorcycle", (2005, "Harley-Davidson", "Sportster", dec("1.2L 2-cyl", "Motorcycle - Cruiser"))),
                 ("trailer", (2005, "Utility", "Trailer", dec("", "Trailer")))):
    check(f"nothing for: {label}", not rows(*q), str(sorted(rows(*q))))
check("a model with an entry never takes the fallback", "fits" in rows(2004, "Toyota", "Camry", dec("2.4L 4-cyl"))[ALT])

# ---- 5b. a car without a VIN: what its decoded siblings show (§54) --------
def car(year, make, model, d=None, **kw):
    return {"year": year, "make": make, "model": model, "vin": "", "_vpic": d, "_matches": [], "_top_parts": [], "_max_value": 0, **kw}


def sibling(year, make, model, d, **kw):
    return car(year, make, model, d, **{"_matches": [1], **kw})


def given(me, *others):
    n = js._basics_from_siblings([me, *others])
    return n, {p["name"]: p for p in me["_top_parts"]}


V6, EV = dec("3.4L 6-cyl", "Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)"), dec("Electric", "Hatchback/Liftback/Notchback")
AZ = (2003, "Pontiac", "Aztek")
n, r = given(car(*AZ), sibling(2002, "Pontiac", "Aztek", V6), sibling(2004, "Pontiac", "AZTEK", V6))
check("no VIN, two decoded siblings within a year: the basics, no years, windows 'if equipped'",
      n == 1 and set(r) == BASICS and not any("fits" in p for p in r.values())
      and {k for k, p in r.items() if p.get("trim_status") == "unconfirmed"} == {REG, SWITCH}, str((n, sorted(r))))
me = car(*AZ)
js._basics_from_siblings([me, sibling(2003, "Pontiac", "Aztek", V6), sibling(2003, "Pontiac", "Aztek", V6)])
check("nothing of a sibling goes on the car; value and name as for any match",
      me["_vpic"] is None and "_engine" not in me and me["_max_value"] == 110 and me["_display"] == "Pontiac Aztek" and me["_matches"], str(me["_max_value"]))
two = [sibling(2003, "Pontiac", "Aztek", V6)] * 2
for label, me, others in (
        ("one sibling", car(*AZ), two[:1]), ("no sibling", car(*AZ), []),
        ("siblings two years away", car(2005, "Pontiac", "Aztek"), two),
        ("before 1988", car(1987, "Buick", "Riviera"), [sibling(1987, "Buick", "Riviera", dec("5.0L 8-cyl", "Coupe"))] * 2),
        ("gas and hybrid siblings", car(2014, "Acura", "ILX"), [sibling(2014, "Acura", "ILX", dec("2.0L 4-cyl")), sibling(2014, "Acura", "ILX", dec("1.5L 4-cyl", trim="Hybrid", quality="usable"))]),
        ("a trailer among them", car(2005, "Utility", "Trailer"), [sibling(2005, "Utility", "Trailer", dec("x", "Trailer"))] * 2),
        ("siblings whose VIN disagrees with the yard", car(*AZ), [sibling(2003, "Pontiac", "Aztek", V6, _vpic_mismatch="VIN decodes as 1999 (listed 2003)")] * 2),
        ("siblings with another vehicle's VIN", car(*AZ), [sibling(2003, "Pontiac", "Aztek", V6, _vin_other_vehicle=True)] * 2)):
    n, r = given(me, *others)
    check(f"no list for: {label}", n == 0 and not r, str((n, sorted(r))))
n, r = given(car(2015, "Nissan", "Leaf"), *[sibling(2015, "Nissan", "Leaf", EV)] * 2)
check("electric siblings: no alternator, starter, cluster or engine computer", n == 1 and not set(r) & {ALT, START, CLUSTER, ECM} and CLIMATE in r, str(sorted(r)))
n, r = given(car(1998, "Isuzu", "Hombre"), *[sibling(1998, "Isuzu", "Hombre", dec("2.2L 4-cyl", "Pickup"))] * 2)
check("pickups: the tailgate too", n == 1 and any(k.startswith("Tailgate") for k in r), str(sorted(r)))
me = sibling(2003, "Pontiac", "Aztek", None, _top_parts=[{"name": "own"}])
check("a car with a list of its own keeps it", js._basics_from_siblings([me, *two]) == 0 and me["_top_parts"] == [{"name": "own"}])
me = car(2024, "GMC", "Terrain", dec("2.4L 4-cyl", "Pickup"), _vin_other_vehicle=True)
check("a car whose VIN is no use counts as one without", js._basics_from_siblings([me, *[sibling(2024, "GMC", "Terrain", V6)] * 2]) == 1)

# family names, one car under two names, Canadian cars (§54.3)
SEDAN = "Sedan/Saloon"
n, r = given(car(2002, "Saturn", "L-Series"), sibling(2002, "Saturn", "L200", dec("2.2L 4-cyl", SEDAN)), sibling(2003, "Saturn", "LW300", dec("3.0L 6-cyl", "Wagon")))
check("a yard's name for the whole line takes the line's cars as siblings", n == 1 and set(r) == BASICS, str((n, sorted(r))))
n, r = given(car(2002, "Saturn", "L-Series"), *[sibling(2002, "Saturn", "Ion", dec("2.2L 4-cyl", SEDAN))] * 2)
check("cars of another line are none", n == 0)
n, r = given(car(2018, "Volvo", "60 Series"), sibling(2018, "Volvo", "S60", dec("2.0L 4-cyl", SEDAN)), sibling(2018, "Volvo", "XC60", dec("2.0L 4-cyl Electric", SEDAN)))
check("a line with a plug-in among its cars: no list", n == 0, str(sorted(r)))
cab = dec("6.0L 8-cyl Diesel", "Incomplete - Chassis Cab (Single Cab)")
n, r = given(car(2006, "Ford", "F-450"), sibling(2006, "Ford", "F-450", cab), sibling(2006, "Ford", "F-450 Super Duty", cab))
check("F-450 and F-450 Super Duty are one truck; no tailgate on it", n == 1 and set(r) == BASICS, str((n, sorted(r))))
n, r = given(car(2006, "Ford", "F-450"), sibling(2006, "Ford", "F-450 Super Duty", cab))
check("one sibling is not counted twice", n == 0)
for year, make, model, want in ((2003, "Acura", "EL", 1), (2009, "Acura", "CSX", 1), (2008, "Mercedes-Benz", "B200", 1), (2017, "Nissan", "Micra", 1),
                                (2012, "Acura", "EL", 0), (1991, "Nissan", "Micra", 0), (2014, "Mercedes-Benz", "B200", 0)):
    n, r = given(car(year, make, model, {"make": "", "model": "", "engine": "", "bodyClass": ""}))
    check(f"{year} {make} {model}, a car the US decoder does not know: {'the basics' if want else 'outside its years, no list'}",
          n == want and set(r) == (BASICS if want else set()), str((n, sorted(r))))

# ---- 5c. a decode that names the body but no engine size (§54.2) ----------
for year, make, model, d, want in (
        (1990, "Mazda", "B2200", dec("", "Pickup"), True), (1996, "Volvo", "960", dec("", SEDAN), True),
        (1997, "Volvo", "960", dec("", SEDAN), False), (1987, "Mazda", "B2200", dec("", "Pickup"), False),
        (2012, "Mercedes-Benz", "Sprinter 2500", dec("Diesel", "Cargo Van"), True), (2005, "MINI", "1", dec("4-cyl", "Hatchback/Liftback/Notchback"), True),
        (1992, "Kawasaki", "Vulcan", dec("", "Motorcycle - Cruiser"), False), (1992, "Utility", "Trailer", dec("", "Trailer"), False)):
    r = rows(year, make, model, d)
    check(f"{year} {make} {model}, engine {d['engine']!r}: {'the basics' if want else 'no list'}",
          bool(r) == want and (not want or BASICS - {REG, SWITCH} <= set(r)), str(sorted(r)))
check("and the pickup its tailgate", any(k.startswith("Tailgate") for k in rows(1990, "Mazda", "B2200", dec("", "Pickup"))))

# ---- 6. dashboards and generations ----------------------------------------
# DASH_BREAKS cuts both rows; the carmakers' numbers cut some of them again (§51)
for q, clu, cli in (((2015, "Dodge", "Grand Caravan"), "2013–2020", "2011–2020"), ((2008, "Dodge", "Grand Caravan"), "2008–2008", "2008–2010"),
                    ((2007, "Ford", "Fusion"), "2006–2007", "2006–2009"), ((2000, "Chevrolet", "Silverado 1500"), "2000–2002", "1999–2002"),
                    ((2020, "Ram", "1500 Classic"), "2019–2024", "2019–2024")):
    r = rows(*q)
    check(f"{q}: cluster fits {clu}, climate panel {cli}", (r[CLUSTER]["fits"], r[CLIMATE]["fits"]) == (clu, cli), f"{r[CLUSTER]['fits']} / {r[CLIMATE]['fits']}")
check("dashboard years are real breaks inside an entry's generation",
      not [(k, y) for k, ys in js.DASH_BREAKS.items() for y in ys if y in js.GENERATION_BREAKS.get(k, [])])
spans = {p["fits"] for p in rows(2005, "Mercedes-Benz", "S-Class").values() if p.get("fits")}
check("S-Class 2005 rows stay in 2000-06", bool(spans) and all(a[:4] >= "2000" and a[-4:] <= "2006" for a in spans), str(spans))
check("both dashboard categories carry the note in the Parts tab",
      all("new dashboard mid-generation" in js.INTERCHANGE_PART_CATEGORIES[c]["notes"][0] for c in ("gauge-cluster", "climate-control")))

# ---- 7. names -------------------------------------------------------------
shown = [m["display"] for q in ((2005, "MINI", "Cooper"), (2012, "MINI", "Hardtop"), (2010, "MINI", "Clubman"), (2009, "MINI", "Convertible"))
         for m in js.match_vehicle(*q)]
check("every MINI finds its entry", shown[:2] == ["MINI Cooper"] * 2 and all("Clubman" in s for s in shown[2:]) and len(shown) == 4, str(shown))
check("trim badges kept: GXP, Stealth R/T, Tiburon GT",
      all(t in js.NOTABLE_TRIM_LABELS.get(k, ()) for k, t in ((("pontiac", "grand prix"), "GXP"), (("dodge", "stealth"), "R/T"), (("hyundai", "tiburon"), "GT"))))

print(f"\n{'ALL PASS' if not failures else str(len(failures)) + ' FAILURES: ' + str(failures)}")
sys.exit(1 if failures else 0)
