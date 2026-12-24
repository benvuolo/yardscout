#!/usr/bin/env python3
"""Offline test: which model years share a bumper, grille, hood, fender, door
or lid comes from the carmakers' part numbers alone (panel_years.txt, made by
oem_fitment/panel_years.py, PARTS_GAPS §52). A group is claimed only when one
number covers all of its years, and a facelift alone is no reason for a cut.
Run: python3 scraper/test_panel_years.py"""
import contextlib
import io
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE / "oem_fitment")]
with contextlib.redirect_stdout(io.StringIO()):
    import junkyard_scraper as js
    import number_breaks as nb
    import panel_years as py

FAILED = []


def check(name, ok, why=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f" — {why}" if why and not ok else ""))
    if not ok:
        FAILED.append(name)


# 1. The reader
READ = js._read_panel_years
check("reader: groups with their reason and number, comments, two panels of one car",
      READ("# note\n\nFord | Edge | hood | 2007-2010 ?, 2011-2014 second BT4Z-16612-A\nFord | Edge | grille | 2007-2014 ~A.1/B\n")
      == {("ford", "edge"): {"hood": [(2007, 2010, "", ""), (2011, 2014, "second", "BT4Z-16612-A")], "grille": [(2007, 2014, "", "~A.1/B")]}})
for name, text in {
    "a panel it does not know": "Ford | Edge | roof | 2007-2014 A",
    "a group without a number or ?": "Ford | Edge | hood | 2007-2014",
    "a reason it does not know": "Ford | Edge | hood | 2007-2010 A, 2011-2014 guess B",
    "a star on a reason that needs none": "Ford | Edge | hood | 2007-2010 A, 2011-2014 both* B",
    "a missing cell": "Ford | Edge | 2007-2014 A",
    "years out of order": "Ford | Edge | hood | 2007-2011 A, 2011-2014 both B",
    "a group that ends before it starts": "Ford | Edge | hood | 2014-2007 A",
    "a car and panel named twice": "Ford | Edge | hood | 2007-2014 A\nford | EDGE | hood | 2007-2010 A",
}.items():
    try:
        READ(text)
        check(f"reader refuses {name}", False)
    except ValueError:
        check(f"reader refuses {name}", True)


# 2. The rules, on small catalogs
def rec(pn, a, b, cat="hood", make="Ford", model="Edge", site="fordpartsgiant", name="", **kw):
    f = {"years": [a, b], "make": make, "model": model, "trims": kw.pop("trims", [])}
    return site, {"pn": pn, "name": name, "category": cat, "fitment": [f], **kw}


def groups(records, body=(2007, 2014), lamps=(), lists=(), make="Ford", model="Edge", cat="hood", gone=()):
    """[(years, kind, proven?, mixed?), ...] of one panel, with a dozen other parts that run through the years."""
    fill = [rec(f"FILL{i}", body[0] - 9, body[1] + 9, "headlights", make, model) for i in range(12)]
    records = py.the_part([*records, *fill])
    py.by_series(records)
    c = nb.Catalog(records, list(lists), py.skipped)
    names = py.names_of(make, model, [nb.sq(model)])
    cuts, fams = py.changes(c, names, make, body, set(lamps))
    return [(f"{a % 100:02d}-{b % 100:02d}", kind, bool(proof), mixed) for a, b, kind, proof, mixed in py.groups(cuts[cat], fams[cat], body, set(gone))]


def page(year, *pns, cat="hood", make="Ford", model="Edge", site="fordpartsgiant"):
    return site, {"seed": {"year": year, "make": make, "model": model}, "cat": cat, "read": True, "rows": [{"pn": p} for p in pns]}


YES, NO = True, False
check("one number over all years: one group", groups([rec("A", 2007, 2014)]) == [("07-14", "", YES, NO)])
check("a facelift alone changes nothing", groups([rec("A", 2007, 2014)], lamps=[2011]) == [("07-14", "", YES, NO)])
check("two numbers that meet: two groups", groups([rec("A", 2007, 2010), rec("B", 2011, 2014)]) == [("07-10", "", YES, NO), ("11-14", "both", YES, NO)])
check("a third number runs on: one group, marked as mixed", groups([rec("A", 2007, 2010), rec("B", 2011, 2014), rec("C", 2007, 2014)])
      == [("07-14", "", YES, YES)])
check("... and with new lamps that year the panel changed", groups([rec("A", 2007, 2010), rec("B", 2011, 2014), rec("C", 2007, 2014)], lamps=[2011])
      == [("07-10", "", YES, NO), ("11-14", "facelift", YES, NO)])
one = [rec("A", 2007, 2010)]
check("a number that only ends: no change without a second source, and nothing is claimed", groups(one) == [("07-14", "", NO, NO)])
check("... new lamps that year are one, and the star says so", groups(one, lamps=[2011]) == [("07-10", "", YES, NO), ("11-14", "table*", NO, NO)])
check("... another panel that changes there is one, without the star", groups(one + [rec("G", 2007, 2010, "grille"), rec("H", 2011, 2014, "grille")])
      == [("07-10", "", YES, NO), ("11-14", "table", NO, NO)])
lists = [page(y, "A") for y in range(2007, 2011)] + [page(y) for y in range(2011, 2015)]
check("a lone list is not enough", groups(one, lists=lists) == [("07-14", "", NO, NO)])
check("... with new lamps it is", groups(one, lists=lists, lamps=[2011]) == [("07-10", "", YES, NO), ("11-14", "list*", NO, NO)])
late = [rec("A1", 2007, 2010, replaced_by=["Z9"]), rec("B1", 2011, 2014)]
check("a successor we never read: needs the second source too",
      groups(late) == [("07-14", "", NO, YES)] and groups(late, lamps=[2011])[1][1] in ("second", "facelift"), str((groups(late), groups(late, lamps=[2011]))))
check("a number that replaced another is one part", groups([rec("A1", 2007, 2010, replaced_by=["B1"]), rec("B1", 2011, 2014)]) == [("07-14", "", YES, NO)])
multi = [rec("A", 2007, 2010, make="Nissan", model="Rogue", replaced_by=["(MultiSupersession)"]), rec("B", 2011, 2014, make="Nissan", model="Rogue"),
         rec("C", 2007, 2014, "door-front", "Nissan", "Rogue", replaced_by=["(MultiSupersession)"])]
check("Nissan's (MultiSupersession) is a word, not a part they share",
      groups(multi, make="Nissan", model="Rogue", lamps=[2011])[0][:3] == ("07-10", "", YES), str(groups(multi, make="Nissan", model="Rogue", lamps=[2011])))
gap = [rec("A", 2007, 2011, make="Toyota", model="Camry"), rec("B", 2011, 2014, make="Toyota", model="Camry")]
check("a Toyota number may end a year late", groups(gap, make="Toyota", model="Camry", lamps=[2011])[1][:2] == ("11-14", "facelift"))
check("a Ford number may not: the new one only joins", groups([rec("A", 2007, 2011), rec("B", 2011, 2014)], lamps=[2011]) == [("07-10", "", YES, NO), ("11-14", "joins", YES, NO)])
focus = [rec("A", 2007, 2014), rec("B", 2011, 2014)]
check("a number that starts in a facelift year beside one that runs on: two groups, each with its number (Focus hood 2015)",
      groups(focus, lamps=[2011]) == [("07-10", "", YES, NO), ("11-14", "joins", YES, NO)])
check("... in another year it is one group", groups(focus) == [("07-14", "", YES, NO)])
check("... and a surer change of the same year keeps its name", groups([*focus, rec("C", 2007, 2010)], lamps=[2011])[1][1] == "facelift")
check("the Parts tab hides nothing for it", js._panel_cuts({("ford", "focus"): {"hood": [(2012, 2014, "", "A"), (2015, 2018, "joins", "B")], "grille": [(2012, 2014, "", "C"), (2015, 2018, "both", "D")]}})
      == {"grille": [["ford", "focus", [2015]]]})
check("... nor a Toyota one that knows only the two years around it",
      groups([rec("A", 2010, 2011, make="Toyota", model="Camry"), rec("B", 2011, 2014, make="Toyota", model="Camry"),
              rec("C", 2007, 2014, make="Toyota", model="Camry")], make="Toyota", model="Camry", lamps=[2011])[1][1] == "joins")
old = [rec("A", 1997, 2005, model="Malibu", make="Chevrolet", site="gmpartsgiant"), rec("B", 2006, 2007, model="Malibu", make="Chevrolet", site="gmpartsgiant")]
check("the number of the body before, sold on for two years, proves nothing",
      not groups(old, body=(2004, 2007), make="Chevrolet", model="Malibu")[0][2], str(groups(old, body=(2004, 2007), make="Chevrolet", model="Malibu")))
check("a year the car was not sold is not asked for", groups([rec("A1", 2007, 2010), rec("A2", 2012, 2014, replaces=["A1"])], gone=[2011]) == [("07-14", "", YES, NO)])
kia = [rec("A", 2007, 2010, make="Kia", model="Soul", site="kiapartsnow"), rec("B", 2011, 2014, make="Kia", model="Soul", site="kiapartsnow")]
check("Kia counts from the first car built: the change-over year stands alone",
      [g[0] for g in groups(kia, make="Kia", model="Soul")] == ["07-10", "11-11", "12-14"])
check("... unless new lamps name it", [g[0] for g in groups(kia, make="Kia", model="Soul", lamps=[2011])] == ["07-10", "11-14"])
gm = [rec("A", 1999, 2002, make="Chevrolet", model="Silverado", site="gmpartsgiant", trims=["1500 CREW CAB SHORT BOX"]),
      rec("B", 2003, 2006, make="Chevrolet", model="Silverado", site="gmpartsgiant", trims=["1500 REGULAR CAB"]),
      rec("C", 1999, 2006, make="Chevrolet", model="Silverado", site="gmpartsgiant", trims=["CREW CAB 1 TON", "2500 HD"])]
check("GM's trucks go by the series their trims name",
      groups(gm, body=(1999, 2006), make="Chevrolet", model="Silverado 1500") == [("99-02", "", YES, NO), ("03-06", "both", YES, NO)]
      and groups(gm, body=(1999, 2006), make="Chevrolet", model="Silverado 2500HD") == [("99-06", "", YES, NO)])
check("a 1500HD gets nothing: the name of one truck, the front of another", py.names_of("Chevrolet", "Silverado 1500HD", ["silverado"]) == [])


# The bumper one sees: a cover on a car, the metal one on a truck
def front(*parts, cat="bumper-front", body=(2007, 2014), lamps=(), site="fordpartsgiant", make="Ford", model="Edge"):
    """parts: (number, first, last[, name[, description]]); [] = nothing is claimed"""
    out = groups([rec(p[0], p[1], p[2], cat, make, model, site, name=p[3] if len(p) > 3 else "", description=p[4] if len(p) > 4 else "",
                      trims=["1500 CREW CAB SHORT BOX"]) for p in parts], body, lamps, make=make, model=model, cat=cat)
    return out if any(kind or proven for _, kind, proven, _ in out) else []


bar = ("6E5Z-17757-AA", 2007, 2014, "Bumper Assy - Front")
check("Ford cars: the bar behind the cover proves nothing", front(bar) == [])
check("... the cover does, and it changed", front(bar, ("7T4Z-17D957-A", 2007, 2010), ("BT4Z-17D957-A", 2011, 2014)) == [("07-10", "", YES, NO), ("11-14", "both", YES, NO)])
check("... also when Ford gave it the bar's number", front(("XS4Z-17757-AA", 2007, 2014, "Cover")) == [("07-14", "", YES, NO)])
check("Ford trucks: the metal bumper, not some trim's cover", front(bar, ("7L3Z-17D957-A", 2007, 2010), ("BL3Z-17D957-A", 2011, 2014), model="F-150") == [("07-14", "", YES, NO)])
check("a cover on a Silverado is the SS's", front(("12335659", 2003, 2006, "FASCIA, Front and Rear Bumper/Fascia Face, FASCIA,FRONT BUMPER(PAINT TO MATCH)"),
                                                  body=(1999, 2006), site="gmpartsgiant", make="Chevrolet", model="Silverado") == [])
check("... its chrome bumper counts", front(("12496085", 1999, 2006, "BUMPER KIT, Front and Rear Bumper/Fascia Face, BUMPER KIT,REAR(INCLUDES 1-16)(CHROME)"), cat="bumper-rear",
                                            body=(1999, 2006), site="gmpartsgiant", make="Chevrolet", model="Silverado") == [("99-06", "", YES, NO)])
den = ("12479754", 2001, 2006, "FASCIA, Front and Rear Bumper/Fascia Face, FASCIA,FRONT BUMPER(PAINT TO MATCH)")
yuk = dict(body=(2001, 2006), site="gmpartsgiant", make="GMC", model="Yukon")
check("a cover on a Yukon of 2001-06 is the Denali's", front(den, **yuk) == [] and groups(
    [rec(den[0], 2001, 2006, "bumper-front", "GMC", "Yukon", "gmpartsgiant", name=den[3])], (2001, 2006), make="GMC", model="Yukon Denali", cat="bumper-front") == [("01-06", "", YES, NO)])
for name, desc in (("Fascia Kit-Front Bumper", "Lower Cover; Fascia Front Bumper Lower"), ("FASCIA, FRONT BUMPER LOWER(PAINT TO MATCH)", "Bumper Cover; Fascia"),
                   ("Cover-FR Bumper LWR", "Cover-Front Bumper Lower"), ("Bumper-Rear", "Impact Bar, Rear"), ("Fascia-Front Bumper Side, RH", "Bumper Side"),
                   ("BUMPER, FRONT BUMPER FASCIA", "Hood Bumper; Bumper, Front And Rear Bumper/Fascia Face"), ("Cover - Bumper", "Lower Deflector; Bumper Assembly - Front")):
    check(f"a piece is not the bumper: {name} / {desc}", front(("62026EA800", 2007, 2014, name, desc), site="nissanpartsdeal", make="Nissan", model="Rogue") == [])
check("... but Toyota's 'Driver Side' is only the site's word", front(("5211933943", 2007, 2014, "Bumper Cover", "Bumper Cover, Front Driver Side"), site="toyotapartsnow", make="Toyota", model="Camry")
      == [("07-14", "", YES, NO)])
check("... and GM's upper cover is the bumper, whatever the site calls it", front(("25948033", 2007, 2014, "FASCIA,REAR BUMPER UPPER(PAINT TO MATCH)", "Side Cover; Fascia, Front And Rear"),
      cat="bumper-rear", site="gmpartsgiant", make="Buick", model="Enclave") == [("07-14", "", YES, NO)])
check("a van's cargo door is no liftgate", front(("8C2Z1540010A", 2007, 2014, "Door Assy - Rear"), cat="liftgate", model="E-150") == []
      and front(("CJ5Z7840010A", 2007, 2014, "Door Assy - Rear"), cat="liftgate", model="Escape") == [("07-14", "", YES, NO)])
check("two numbers that hang together through a piece stay one part", groups(
    [rec("A1", 2007, 2010, "bumper-front", make="Nissan", model="Rogue", site="nissanpartsdeal", name="Fascia Kit-Front Bumper", replaced_by=["P1"]),
     rec("P1", 2011, 2011, "bumper-front", make="Nissan", model="Rogue", site="nissanpartsdeal", name="Fascia-Front Bumper, Lower", replaced_by=["B1"]),
     rec("B1", 2011, 2014, "bumper-front", make="Nissan", model="Rogue", site="nissanpartsdeal", name="Fascia Kit-Front Bumper")],
    make="Nissan", model="Rogue", cat="bumper-front") == [("07-14", "", YES, NO)])
for cat, name, skip in (("hood", "HOOD,(INCLUDES 26)(W/O HINGES)(INCLUDES LATCH)", False), ("grille", "GRILLE, RADIATOR(INCLUDES BUMPER TRIM)", False),
                        ("grille", "GRILLE, Lower Bumper", True), ("bumper-front", "Cross Member, Front Floor", True), ("door-rear", "Cargo Door", True),
                        ("fender", "Fender, Rear Quarter", True), ("headlights", "Headlamp Assembly", True)):
    check(f"{cat}: {name!r} is {'not ' if skip else ''}the panel", py.skipped(cat, name) == skip)

# 3. The file
ROWS = READ(js.PANEL_YEARS_FILE.read_text(encoding="utf-8"))
check("the scraper reads it", js._panel_years_safe() == ROWS)
check("the file holds the common cars", len(ROWS) > 500 and all(js._body_key(*c) in ROWS for c in (
    ("Ford", "Edge"), ("Hyundai", "Elantra"), ("Chevrolet", "Silverado 1500"), ("Mazda", "Mazda3"), ("Toyota", "Camry"))), str(len(ROWS)))
bad = [(k, c, g[:2]) for k, cs in ROWS.items() for c, gs in cs.items() for g in gs
       if not any(lo <= g[0] and g[1] <= hi for lo, hi in js._BODY_WINDOWS.get(k, ()))]
check("every group lies inside one body", not bad, str(bad[:5]))
bad = [(k, c, g) for k, cs in ROWS.items() for c, gs in cs.items() for g in gs if (g[0] in {lo for lo, _ in js._BODY_WINDOWS[k]}) == bool(g[2])]
check("a reason stands exactly where the panel changes inside a body", not bad, str(bad[:5]))
check("no 1500HD", not [k for k in ROWS if k[1].startswith(("silverado1500hd", "sierra1500hd"))])
check("no front bumper for the Silverado and the Sierra: our crawl holds only their covers",
      not [k for k, cs in ROWS.items() if k[1].startswith(("silverado", "sierra")) and "denali" not in k[1] and "bumper-front" in cs])


def of(make, model, cat, first=0, last=9999):
    return [f"{a % 100:02d}-{b % 100:02d}" + ("" if n else "?") for a, b, _, n in ROWS[js._body_key(make, model)][cat] if first <= a and b <= last]


for make, model, cat, first, last, want in (
        ("Toyota", "Camry", "bumper-front", 1997, 2017, ["97-99", "00-01", "02-04", "05-06", "07-09", "10-11", "12-14", "15-17"]),
        ("Toyota", "Camry", "hood", 1997, 2011, ["97-01", "02-06", "07-09", "10-11"]),        # 53301-33120 from 2010 beside 53301-06090
        ("Nissan", "Altima", "bumper-front", 2002, 2018, ["02-04", "05-06", "07-09", "10-12", "13-15", "16-18"]),
        ("Nissan", "Altima", "door-front", 2007, 2018, ["07-12", "13-18"]),
        ("Ford", "Focus", "bumper-front", 2005, 2018, ["05-07", "08-08", "09-11", "12-14", "15-18"]),     # 9S4Z-17D957-BA from 2009
        ("Ford", "Focus", "hood", 2012, 2018, ["12-14", "15-18"]),                          # F1EZ-16612-A from 2015
        ("Ford", "Fusion", "hood", 2006, 2020, ["06-09", "10-12", "13-20"]),
        ("Ford", "Edge", "hood", 2007, 2014, ["07-10?", "11-14"]),
        ("Honda", "Civic", "hood", 2001, 2011, ["01-03", "04-05", "06-11"]),
        ("Chevrolet", "Malibu", "bumper-front", 2004, 2015, ["04-05", "06-07", "08-12", "13-13", "14-15"]),
        ("Chevrolet", "Silverado 1500", "fender", 1999, 2013, ["99-02", "03-06", "07-13"]),
        ("Chevrolet", "Impala", "hood", 2000, 2013, ["00-05", "06-13"]),
        ("Ford", "F-150", "hood", 1997, 2008, ["97-03", "04-08"]),
        ("Ford", "F-150", "bumper-front", 1997, 2003, ["97-98", "99-03"]),
        ("Ford", "Flex", "bumper-front", 2009, 2019, ["09-12", "13-19?"]),
        ("Ford", "Fusion", "bumper-front", 2006, 2020, ["06-09", "10-12", "13-16", "17-18", "19-20"]),
        ("Nissan", "Frontier", "bumper-front", 1998, 2021, ["98-00", "01-04", "05-21?"]),
        ("Dodge", "Ram 1500", "bumper-front", 1994, 2008, ["94-01", "02-08"]),       # 55077946AB runs across the facelift of 2006
        ("GMC", "Yukon Denali", "bumper-front", 1999, 2014, ["99-00", "01-06", "07-14"])):
    check(f"{make} {model} {cat} {first}-{last}", of(make, model, cat, first, last) == want, str(of(make, model, cat, first, last)))

# 4. What the Parts tab gets
cuts = js._panel_cuts(READ("""Ford | Edge | hood | 2007-2010 ?, 2011-2014 table* B, 2015-2018 C, 2019-2024 second D
Audi | A4 | hood | 2002-2005 A, 2006-2006 both ?, 2007-2008 facelift B
Audi | A4 | grille | 2002-2005 A, 2006-2008 list ?
Audi | A6 | grille | 2002-2005 A, 2006-2008 list* ?"""))
check("only changes that are sure enough to hide a donor", cuts == {"hood": [["audi", "a4", [2006, 2007]], ["ford", "edge", [2011]]], "grille": [["audi", "a6", [2006]]]}, str(cuts))
payload, files = js.build_interchange_files()
index = payload["oemLazy"]["cats"]
check("each panel's file has them, no other file does",
      all(files[c].get("cuts") and index[c]["cuts"] == len(files[c]["cuts"]) for c in js.PANEL_CATS)
      and not any("cuts" in d for c, d in files.items() if c not in js.PANEL_CATS))
alone = {"oem": []}
js._attach_lazy_layers(bare := {"builtAt": "2026-12-24T00:00:00Z"}, alone)
check("a panel without a catalog group gets a file for them alone", bare["oemLazy"]["cats"]["trunk-lid"] == {"oem": 0, "am": 0, "cuts": index["trunk-lid"]["cuts"]}
      and alone["files"]["trunk-lid"]["cuts"] == files["trunk-lid"]["cuts"])
gens = {(js._squash_model(mk), js._squash_model(md, mk)): w for mk, md, w in payload["modelGenerations"]}
lost = [(c, x) for c in js.PANEL_CATS for x in files[c]["cuts"] if not all(
    any(lo < y <= hi for lo, hi in gens.get((js._squash_model(x[0]), js._squash_model(x[1], x[0])), ())) for y in x[2])]
check("every one falls inside a body the app knows, under the name it looks up", not lost, str(lost[:5]))
check("a 2009 Edge's front bumper: not from 2011 on", ["ford", "edge", [2011]] in files["bumper-front"]["cuts"])
check("small", max(len(json.dumps(files[c]["cuts"], separators=(",", ":"))) for c in js.PANEL_CATS) < 12_000)

print()
if FAILED:
    print(f"{len(FAILED)} FAILURE(S): " + "; ".join(FAILED))
    sys.exit(1)
print("all panel year tests passed")
