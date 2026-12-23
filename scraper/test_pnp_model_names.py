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

# ---- merged names: the VIN decode names the car (resolve_pnp_merge) --------
# Decodes below are real entries of docs/data/vin_decodes.json.gz for Pick-n-
# Pull cars listed under a merged name on 12-09 (VINs left out).
print("merged names from the VIN:")


def dec(make, model, year, trim="", series="", body="Sedan/Saloon"):
    return {"make": make, "model": model, "trim": trim, "series": series, "bodyClass": body,
            "modelYear": str(year), "driveType": "", "trimQuality": "", "engine": "", "transmission": ""}


SUV, WAGON, PICKUP = ("Sport Utility Vehicle [SUV]/Multipurpose Vehicle [MPV]", "Wagon", "Pickup")
merge_cases = [
    # (make, row model, PnP label, year, decode, expected)
    ("Subaru", "Legacy", "LEGACY", 2007, dec("SUBARU", "Outback", 2007, "i", body=SUV), "Outback"),
    ("Subaru", "Legacy", "LEGACY", 2004, dec("SUBARU", "Legacy", 2004, "OUTBACK H6 L.L Bean", body=WAGON), "Outback"),
    ("Subaru", "Legacy", "LEGACY", 2003, dec("SUBARU", "Legacy", 2003, "OUTBACK -CW", body=WAGON), "Outback"),
    ("Subaru", "Legacy", "LEGACY", 2003, dec("SUBARU", "Legacy", 2003, "GT", body=WAGON), "Legacy"),
    ("Subaru", "Legacy", "LEGACY", 2008, dec("SUBARU", "Legacy", 2008, "2.5GT LTD"), "Legacy"),
    # 1995-99: other yards and the parts rows keep these as Legacy (PARTS_GAPS 18.6)
    ("Subaru", "Legacy", "LEGACY", 1998, dec("SUBARU", "Legacy", 1998, "Outback Limited", body=WAGON), "Legacy"),
    ("Subaru", "Legacy", "LEGACY", 1997, dec("SUBARU", "Legacy", 1997, "SUS (sedan)/OUTBACK (wagon)", body=WAGON), "Legacy"),
    ("Lexus", "ES", "ES", 1999, dec("LEXUS", "ES", 1999, "300", "MCV20L"), "ES 300"),
    ("Lexus", "ES", "ES", 2006, dec("LEXUS", "ES", 2006, "330", "UCF30L"), "ES 330"),
    ("Lexus", "ES", "ES", 2013, dec("LEXUS", "ES", 2013, "350", "GSV40L/AVV60L"), "ES 350"),
    ("Lexus", "RX", "RX", 2005, dec("LEXUS", "RX", 2005, "RX330", "MCU33L/MCU38L", SUV), "RX 330"),
    ("Lexus", "RX", "RX", 2006, dec("LEXUS", "RX", 2006, "400h", "MHU33L/MHU38L", SUV), "RX 400h"),
    ("Lexus", "LS", "LS", 2007, dec("LEXUS", "LS", 2007, "460", "USF40L/USF41L"), "LS 460"),
    ("Lexus", "LS", "LS", 2006, dec("LEXUS", "LS", 2006, "", "UCF30L"), "LS"),
    ("Lexus", "GS", "GS", 2004, dec("LEXUS", "GS", 2004, "300/430", "JZS160L"), "GS 300"),
    ("Lexus", "GS", "GS", 2000, dec("LEXUS", "GS", 2000, "400", "UZS160L"), "GS 400"),
    ("Lexus", "GS", "GS", 2007, dec("LEXUS", "GS", 2007, "450h", "GWS191L"), "GS 450h"),
    ("Honda", "Civic", "CIVIC", 2005, dec("HONDA", "Civic", 2005, "Hybrid"), "Civic Hybrid"),
    ("Honda", "Civic", "CIVIC", 2005, dec("HONDA", "Civic", 2005, "DX-VP"), "Civic"),
    ("Honda", "Accord", "ACCORD", 2006, dec("HONDA", "Accord", 2006, "HYBRID NAVI"), "Accord Hybrid"),
    ("Ford", "Fusion", "FUSION", 2010, dec("FORD", "Fusion", 2010, "Hybrid"), "Fusion Hybrid"),
    ("Ford", "Fusion", "FUSION", 2011, dec("FORD", "Fusion", 2011, "SEL FWD"), "Fusion"),
    # a decode listing several trims is a hybrid only when every one is
    ("Ford", "Fusion", "FUSION", 2017, dec("FORD", "Fusion", 2017, "Titanium/Platinum HEV"), "Fusion"),
    ("Toyota", "Highlander", "HIGHLANDER", 2011,
     dec("TOYOTA", "Highlander", 2011, "Base/Hybrid Base/SE", "GSU40L/GSU45L/ASU40L/GVU48L", SUV), "Highlander"),
    ("Toyota", "Highlander", "HIGHLANDER", 2007,
     dec("TOYOTA", "Highlander", 2007, "STD/Base", "MHU23L/MHU28L", SUV), "Highlander Hybrid"),
    ("Toyota", "Highlander", "HIGHLANDER", 2006,
     dec("TOYOTA", "Highlander", 2006, "STD", "MCU23L/MCU28L/ACU20L/ACU25L", SUV), "Highlander"),
    ("Toyota", "Camry", "CAMRY", 2008, dec("TOYOTA", "Camry", 2008, "", "ACV40L/GSV40L/AHV40L"), "Camry"),
    ("Toyota", "Camry", "CAMRY", 2009, dec("TOYOTA", "Camry", 2009, "", "AHV40L"), "Camry Hybrid"),
    ("Ford", "F-250", "F-250", 2007, dec("FORD", "F-250", 2007, "", "Super Duty - Single Rear Wheel", PICKUP), "F-250 Super Duty"),
    ("Ford", "F-250", "F-250", 2000, dec("FORD", "F-250", 2000, body=PICKUP), "F-250 Super Duty"),
    ("Ford", "F-250", "F-250", 1997, dec("FORD", "F-250", 1997, "Styleside", "F-Series", PICKUP), "F-250"),
    ("Ford", "F-350", "F-350", 2001, dec("FORD", "F-350", 2001, body="Incomplete - Chassis Cab (Number of Cab Unknown)"),
     "F-350 Super Duty"),
    ("GMC", "NEW SIERRA", "NEW SIERRA", 2007, dec("GMC", "Sierra", 2007, "", "1500 (1/2 Ton)", PICKUP), "Sierra 1500"),
    ("GMC", "NEW SIERRA", "NEW SIERRA", 2006, dec("GMC", "Sierra", 2006, "", "3500 (1 Ton)", PICKUP), "Sierra 3500"),
    ("GMC", "NEW SIERRA", "NEW SIERRA", 2004, None, "Sierra"),
    ("Mitsubishi", "Montero", "MONTERO", 2004, dec("MITSUBISHI", "Montero Sport", 2004, body=SUV), "Montero Sport"),
    ("Mitsubishi", "Montero", "MONTERO", 2001, dec("MITSUBISHI", "Montero", 2001, body=SUV), "Montero"),
    ("MINI", "Cooper", "COOPER", 2016, dec("MINI", "Clubman", 2016, "", "Cooper", "Hatchback/Liftback/Notchback"), "Clubman"),
    ("MINI", "Cooper", "COOPER", 2011, dec("MINI", "Countryman", 2011, "", "Cooper", "Crossover Utility Vehicle [CUV]"),
     "Countryman"),
    ("MINI", "Cooper", "COOPER", 2015, dec("MINI", "Hardtop", 2015, "", "Cooper S", "Hatchback/Liftback/Notchback"), "Cooper"),
    # Scions filed under Toyota (PnP since 12-08); by enrich time the make is Scion
    ("Scion", "Scion xB", "SCION", 2006, dec("TOYOTA", "Scion xB", 2006, "", "NCP31L", SUV), "xB"),
    ("Toyota", "Scion xB", "SCION", 2006, dec("TOYOTA", "Scion xB", 2006, "", "NCP31L", SUV), "xB"),
    ("Scion", "Scion", "SCION", 2006, None, "Scion"),
    # Ram C/V (cargo Grand Caravan, 2012-15): PnP's 2012 Dodge "Ram Van" and its
    # later Ram "TRADESMAN". The 2012 keeps the VIN's make (Dodge).
    ("Dodge", "Ram Van", "RAM VAN", 2012, dec("DODGE", "Ram", 2012, "Cargo Van", body="Cargo Van"), "Ram C/V"),
    ("Ram", "TRADESMAN", "TRADESMAN", 2013, dec("RAM", "Cargo Van", 2013, body="Cargo Van"), "C/V"),
    ("Ram", "TRADESMAN", "TRADESMAN", 2015, dec("RAM", "Cargo Van", 2015, "Tradesman", body="Cargo Van"), "C/V"),
    # a B-van keeps PnP's name (real 1999 decode); so would a Tradesman pickup
    # (hypothetical decode: none is listed today) and a row with no decode
    ("Dodge", "Ram Van", "RAM VAN", 1999, dec("DODGE", "Ram Van", 1999, "", "3500", "Cargo Van"), "Ram Van"),
    ("Ram", "TRADESMAN", "TRADESMAN", 2014, dec("RAM", "1500", 2014, "Tradesman", body=PICKUP), "TRADESMAN"),
    ("Ram", "TRADESMAN", "TRADESMAN", 2013, None, "TRADESMAN"),
    # the decode is another make's: PnP's name stays
    ("Honda", "Civic", "CIVIC", 2005, dec("ACURA", "EL", 2005, "Hybrid"), "Civic"),
    # no decode: PnP's name stays
    ("Subaru", "Legacy", "LEGACY", 2005, None, "Legacy"),
    ("Lexus", "ES", "ES", 2002, None, "ES"),
    # a name that is not a merged one is never touched
    ("Subaru", "Forester", "FORESTER", 2005, dec("SUBARU", "Outback", 2005, body=SUV), "Forester"),
]
for mk, md, label, y, d, want in merge_cases:
    got = js.resolve_pnp_merge(mk, md, label, y, d)
    check(f"{y} {mk} {label!r} ({(d or {}).get('model')!r} {(d or {}).get('trim')!r}) -> {want!r}", got == want, got)

# Every name the rule can produce is one the scan already uses (normalize_model
# keeps it as is), so the cars rejoin the other chains' cars and the watches.
bad = [(mk, want) for mk, _md, _l, _y, _d, want in merge_cases
       if js.normalize_model(want, "Scion" if _l == "SCION" else mk) != want]
check("every merge target is already a canonical name", not bad, bad)
check("merge keys are (make lowercased, model uppercased) and no relabel row is also a merge",
      all(mk == mk.lower() and md == md.upper() for mk, md in js.PNP_MERGE_LABELS)
      and not set(js.PNP_MERGE_LABELS) & set(js.PNP_MODEL_RENAMES))

# End to end: PnP's row through ingest and the real enrich path (decodes
# stubbed, offline). The label is stamped at ingest and never published.
import contextlib  # noqa: E402
import io  # noqa: E402

E2E = [  # (vin, PnP make, PnP model as PnP sends it, year, decode, expected make, expected model)
    ("JF1BP61656G000001", "Subaru", "Legacy", 2006, dec("SUBARU", "Outback", 2006, "", body=SUV), "Subaru", "Outback"),
    ("JF1BG6853WK000002", "Subaru", "Legacy", 1998, dec("SUBARU", "Legacy", 1998, "Outback Limited", body=WAGON),
     "Subaru", "Legacy"),
    ("JTHBA30G455000003", "Lexus", "ES", 2005, dec("LEXUS", "ES", 2005, "330", "MCV31L"), "Lexus", "ES 330"),
    ("JHMES96645S000004", "Honda", "Civic", 2005, dec("HONDA", "Civic", 2005, "Hybrid"), "Honda", "Civic Hybrid"),
    ("1GTEK19J07Z500005", "GMC", "NEW SIERRA", 2007, dec("GMC", "Sierra", 2007, "", "1500 (1/2 Ton)", PICKUP),
     "GMC", "Sierra 1500"),
    # PARTS_GAPS §39: the VIN's engine says the 1999-2006 body, sold on as the Classic
    ("1GTEK19T07Z100005", "GMC", "NEW SIERRA", 2007, dec("GMC", "Sierra", 2007, "", "1500 (1/2 Ton)", PICKUP),
     "GMC", "Sierra 1500 Classic"),
    ("JTLKT324064000006", "Toyota", "SCION", 2006, dec("TOYOTA", "Scion xB", 2006, "", "NCP31L", SUV), "Scion", "xB"),
    ("WMWZC3C58BW000007", "MINI", "Cooper", 2011,
     dec("MINI", "Countryman", 2011, "", "Cooper", "Crossover Utility Vehicle [CUV]"), "MINI", "Countryman"),
    ("2T2HA31U26C000008", "Lexus", "RX", 2006, None, "Lexus", "RX"),
    # PnP's own spelling of a merged name (its F-250s were missed on the 12-10
    # 01:23 scan): the label is the name as normalize_model writes it.
    ("1FTNW20S04E000011", "Ford", "F250", 2004, dec("FORD", "F-250", 2004, "F-Series", body=PICKUP),
     "Ford", "F-250 Super Duty"),
    ("1FDSF34L41E000012", "Ford", "F 350", 2001, dec("FORD", "F-350", 2001, body=PICKUP), "Ford", "F-350 Super Duty"),
    ("2C4RDGAG5CR000009", "Dodge", "RAM VAN", 2012, dec("DODGE", "Ram", 2012, "Cargo Van", body="Cargo Van"),
     "Dodge", "Ram C/V"),
    ("2C7WRAAG1DR000010", "Ram", "TRADESMAN", 2013, dec("RAM", "Cargo Van", 2013, body="Cargo Van"), "Ram", "C/V"),
]
DEC = {v: d for v, _mk, _md, _y, d, _wm, _w in E2E if d}
rows = []
js._pnp_ingest_group({"location": LOC, "vehicles": [dict(car(f"e{n}", mk, md, y), vin=v)
                                                     for n, (v, mk, md, y, _d, _wm, _w) in enumerate(E2E)]}, rows)
check("ingest stamps the merged label on every merged row",
      [r.get("_pnpLabel") for r in rows] == ["LEGACY", "LEGACY", "ES", "CIVIC", "NEW SIERRA", "NEW SIERRA", "SCION", "COOPER", "RX",
                                             "F-250", "F-350", "RAM VAN", "TRADESMAN"],
      [r.get("_pnpLabel") for r in rows])
saved = (js._decode_vpic_unique_parallel, js.fetch_vpic_decode)
js._decode_vpic_unique_parallel = lambda vins: [DEC.get(x) for x in vins]
js.fetch_vpic_decode = lambda vin: DEC.get(vin)
try:
    with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
        js.enrich_vehicles(rows, decode_vins=True)
finally:
    js._decode_vpic_unique_parallel, js.fetch_vpic_decode = saved
for r, (_v, mk, md, y, _d, want_mk, want) in zip(rows, E2E):
    check(f"enrich: PnP {y} {mk} {md!r} is published as {want_mk} {want!r}",
          (r["make"], r["model"]) == (want_mk, want), (r["make"], r["model"]))
check("enrich: the label never reaches the published row", not any("_pnpLabel" in r for r in rows))
outback = rows[0]
check("enrich: the Outback is matched as an Outback (its own parts rows)",
      any("Outback" in m.get("display", "") for m in (outback.get("_matches") or [])),
      [m.get("display") for m in (outback.get("_matches") or [])])
for r in rows[-2:]:
    check(f"enrich: the {r['year']} C/V ({r['make']} {r['model']}) gets the C/V rows, not the pickup's or none",
          [m.get("display") for m in (r.get("_matches") or [])] == ["Ram C/V (cargo Grand Caravan)"],
          [m.get("display") for m in (r.get("_matches") or [])])

# Saved watches on PnP's merged label keep matching the renamed car, and a
# watch on our name keeps matching arrivals stored under the label (rule 6).
# Only NEW SIERRA is no name of ours; the others are family names, which the
# raw-substring test already covers ("Legacy" is not in "Outback": a Legacy
# watch never meant Outbacks).
for side, table in (("app", APP), ("worker", SRV)):
    check(f"{side}: a watch on GMC 'NEW SIERRA' matches the car now called 'Sierra 1500'",
          _js_matches(table, "NEW SIERRA", "GMC", "Sierra 1500"))
    check(f"{side}: a watch on GMC 'Sierra 1500' matches a stored arrival named 'NEW SIERRA'",
          _js_matches(table, "Sierra 1500", "GMC", "NEW SIERRA"))
    check(f"{side}: a watch on Lexus 'ES' still matches 'ES 300' (substring)", _js_matches(table, "ES", "Lexus", "ES 300"))
    check(f"{side}: a watch on Honda 'Civic' still matches 'Civic Hybrid' (substring)",
          _js_matches(table, "Civic", "Honda", "Civic Hybrid"))

# ---- one spelling per name (PnP's capitals) ----------------------------------
print("one spelling per name:")
rows = [{"make": "Nissan", "model": "ROGUE SELECT"}, {"make": "Nissan", "model": "Rogue Select"},
        {"make": "Nissan", "model": "Rogue Select"}, {"make": "Nissan", "model": "ROGUE SELECT"},
        {"make": "Hyundai", "model": "SANTA FE SPORT"}, {"make": "Hyundai", "model": "Santa Fe Sport"},
        {"make": "Acura", "model": "MDX"},                                   # an acronym: no 4-letter word
        {"make": "Chevrolet", "model": "GMT-400"}, {"make": "Chevrolet", "model": "Gmt-400"},
        {"make": "GMC", "model": "NEW SIERRA"},                             # no other spelling: stays
        {"make": "Ford", "model": "SPORT TRAC"}, {"make": "Nissan", "model": "Sport Trac"},  # another make's
        {"make": "Toyota", "model": "RAV4"}, {"make": "Toyota", "model": "Rav4"}]
js._harmonize_model_case(rows)
got = [r["model"] for r in rows]
check("capitals take the scan's spelling of the same name", got[:6] == ["Rogue Select"] * 4 + ["Santa Fe Sport"] * 2, got[:6])
check("acronyms stay: MDX, GMT-400 (not Gmt-400), RAV4", got[6] == "MDX" and got[7] == "GMT-400" and got[12] == "RAV4", got)
check("a name with no other spelling stays (NEW SIERRA)", got[9] == "NEW SIERRA")
check("only the same make's spelling counts", got[10] == "SPORT TRAC", got[10])
with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
    out = js.enrich_vehicles([{"id": "a", "vin": "", "year": 2015, "make": "NISSAN", "model": "ROGUE SELECT", "row": "1", "dateAdded": ""},
                              {"id": "b", "vin": "", "year": 2015, "make": "Nissan", "model": "Rogue Select", "row": "1", "dateAdded": ""}])
check("enrich: both cars published under one spelling", [v["model"] for v in out] == ["Rogue Select", "Rogue Select"],
      [v["model"] for v in out])
for side, table in (("app", APP), ("worker", SRV)):
    check(f"{side}: a watch saved on 'ROGUE SELECT' still matches 'Rogue Select' (case-insensitive)",
          _js_matches(table, "ROGUE SELECT", "Nissan", "Rogue Select"))

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
