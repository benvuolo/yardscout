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
