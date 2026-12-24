#!/usr/bin/env python3
"""Tests for the data of the public "which years fit" pages (fits_pages.py ->
docs/data/fits/, read by yardscout.io/fits/<make>/<model>).

Covers:
  1. Which rows of a parts list a page shows: the plain part, never an option.
  2. The names of a shared group match a model as they do in the scraper
     (_app_matches), which mirrors the app.
  3. Windows: cars of a year have to agree, a window stays inside its body, two
     that overlap are both left out, a changeover year belongs to both bodies.
  4. The whole build on a small payload: pages, counts, shared groups, no price.
     Bumpers, hood, fenders, doors and lids: only what one part number covers.
  5. The files: makes before the index, files without a page go.
  6. With --real: the same rules on docs/data as published.

Run:  python3 scraper/test_fits_pages.py [--real]
"""
import collections
import json
import re
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fits_pages as fp  # noqa: E402
import junkyard_scraper as js  # noqa: E402

failures = []


def check(name, cond, detail=""):
    print(("  ok  " if cond else "  FAIL") + f" {name}" + (f"  [{detail}]" if detail and not cond else ""))
    if not cond:
        failures.append(name)


# --------------------------------------------------------------- 1. the rows
for name, want in {
    "Headlights (clear, non-hazed)": "Headlights",
    "Headlights (E39 halo, pair)": "Headlights",
    "Coupe Headlights (pair, clear)": "Coupe headlights",
    "Koup Tail Lights (pair, uncracked)": "Coupe tail lights",
    "Tail Lights (pair, uncracked, match part #)": "Tail lights",
    "Side Mirrors (power, pair)": "Side mirrors",
    "Tailgate (straight, w/ TOYOTA stamp)": "Tailgate",
    "Window Regulator + Motor (front)": "Window regulator and motor",
    "Window Master Switch": "Power window switch",
    "Climate Control Unit (works)": "Climate control panel",
    "Gauge Cluster w/ Tach": "Gauge cluster",
    "Stow-N-Go 3rd Row Seat": "Third-row seat",
    # an option, or another part that only names this one
    "HID Headlights (pair)": "", "OEM LED Headlights (pair)": "", "Headlight assemblies (pair, F15 LED adaptive)": "",
    "Front Grille + Headlight Bezels": "", "Pop-Up Headlights (pair)": "", "GT Tail Lights (pair, uncracked)": "",
    "Tow Mirrors (manual, pair)": "", "Power Heated Mirrors (BSM, pair)": "", "Heated Side Mirrors (pair)": "",
    "Tailgate (w/ camera)": "", "Tailgate (w/ step)": "", "MultiPro Tailgate Steps": "", "Dual-Action Tailgate (clean)": "",
    "Rear Liftgate Glass + Regulator (works)": "", "Power Rear Window Regulator (liftgate glass)": "",
    "Digital Cluster / HUD Module": "", "Instrument Cluster (full LCD)": "", "Manual / SMG Cluster + Gauges": "",
    "Alternator (spin-test at yard)": "", "Engine Computer (ECM)": "",
}.items():
    check(f"row {name!r} -> {want or 'not shown'}", fp.part_of(name) == want, fp.part_of(name))
names = {p["name"] for e in js.UNOBTANIUM_DB.values() for p in e["top_parts"]}
shown = collections.defaultdict(set)
for n in names:
    if fp.part_of(n):
        shown[fp.part_of(n)].add(n)
check("every part of the page stands for a row that exists", set(shown) == set(fp.PART_NAMES), str(set(fp.PART_NAMES) - set(shown)))
bad = sorted(n for ns in shown.values() for n in ns if re.search(r"\b(HID|LED|laser|adaptive|tow|steps?|camera|LCD|virtual)\b", n, re.I))
check("no option row of today's parts lists gives a window", not bad, str(bad))

# -------------------------------------------------------------- 2. the names
pairs = [("Chevrolet", "Silverado 1500"), ("Chevrolet", "Silverado"), ("GMC", "Sierra 1500"), ("Ford", "F-150"),
         ("Ram", "Ram 2500"), ("Dodge", "Ram 1500"), ("Honda", "Accord"), ("BMW", "325i"), ("BMW", "328i xDrive"),
         ("Mercedes-Benz", "Mercedes E-Class"), ("Toyota", "Pickup"), ("Chevrolet", "C1500"), ("Subaru", "Legacy Outback")]
apps = [tuple(a) for g in js.build_interchange_payload()["platformGroups"] for a in g["apps"]]
diff = [(a, p) for a in apps for p in pairs if fp.app_names(a, *p) != js._app_matches((a[0], a[1], 1900, 2100), 2000, *p)]
check(f"{len(apps)} group members name the same models as in the scraper", not diff, str(diff[:4]))
check("a make is part of the name", not fp.app_names(("GMC", "Sierra 1500", 1999, 2006), "Chevrolet", "Sierra 1500"))
check("a trailing * is a prefix", fp.app_names(("Chevrolet|GMC", "K1500*", 1988, 1998), "GMC", "K1500 Suburban"))

# ------------------------------------------------------------ 3. the windows
C = collections.Counter
GENS = [[2003, 2007], [2008, 2012]]
check("cars that agree give the window", fp.windows({2008: C({(2008, 2010): 5}), 2009: C({(2008, 2010): 4}), 2011: C({(2011, 2012): 6})}, GENS)
      == [[2008, 2010, 9], [2011, 2012, 6]])
check("a year whose cars do not agree says nothing", fp.windows({2008: C({(2008, 2010): 5, (2003, 2007): 3})}, GENS) == [])
check("one odd car in ten does not change a year", fp.windows({2008: C({(2008, 2010): 9, (2003, 2007): 1})}, GENS) == [[2008, 2010, 10]])
check("a row without years counts as a vote for none", fp.windows({2008: C({(2008, 2010): 5, None: 30})}, GENS) == [])
check("a window never leaves the body", fp.windows({2005: C({(1999, 2010): 7})}, GENS) == [[2003, 2007, 7]])
check("a window that does not hold the car's own year is no window", fp.windows({2009: C({(2003, 2007): 7})}, GENS) == [])
check("fewer than three cars are not shown", fp.windows({2005: C({(2003, 2007): 2})}, GENS) == [])
check("two windows that overlap: neither", fp.windows({2003: C({(2003, 2006): 5}), 2007: C({(2005, 2007): 5}), 2009: C({(2008, 2012): 5})}, GENS)
      == [[2008, 2012, 5]])
G2 = [[2007, 2011], [2013, 2019]]       # 2012: both bodies sold
two = {"Headlights": {2010: C({(2007, 2012): 9}), 2012: C({(2007, 2012): 4, (2012, 2014): 3}), 2013: C({(2012, 2014): 8})}}
check("a year with cars of both bodies is found", fp.mixed_years(two, G2) == [2012])
check("a year with cars of one body is not", fp.mixed_years({"Headlights": {2012: C({(2012, 2014): 9})}}, G2) == [])
got = fp.windows(two["Headlights"], G2, [2012])
check("both windows reach into it, each with its own cars, and that overlap hides neither",
      got == [[2007, 2012, 13], [2012, 2014, 11]], str(got))
check("without a changeover year the same overlap hides both", fp.windows(two["Headlights"], [[2007, 2012], [2012, 2019]]) == [])

# --------------------------------------------------------------- 4. the build
HEAD, TAIL, MIRR, CLIM, HID = ("Headlights (clear, non-hazed)", "Tail Lights (pair, uncracked)", "Side Mirrors (power, pair)",
                               "Climate Control Panel (works, knobs intact)", "HID Headlights (pair)")


def rows(*rs):
    return [{"name": n, "low": 40, "high": 95, "cost": 30, "rarity": "good", "sell_at": "eBay", **({"fits": f} if f else {})} for n, f in rs]


SETS = [rows((HEAD, "2001–2004"), (TAIL, "2001–2004"), (MIRR, "2001–2007"), (CLIM, "2001–2007"), (HID, "2001–2007")),
        rows((HEAD, "2005–2007"), (TAIL, "2005–2007"), (MIRR, "2001–2007"), (CLIM, "2001–2007")),
        rows((HEAD, "2008–2012"), (TAIL, "2008–2012"), (MIRR, "2008–2012"), (CLIM, ""))]
VEH, FIELDS = [], ["id", "vin", "year", "make", "model", "row", "dateAdded", "yard", "partSet", "maxValue", "premium"]


def add(n, year, make, model, ps):
    for _ in range(n):
        VEH.append([len(VEH), "", year, make, model, "", "", 0, ps, 95, 0])


add(4, 2002, "Ford", "Escape", 0); add(5, 2006, "Ford", "Escape", 1); add(6, 2010, "Ford", "Escape", 2)
add(3, 2006, "Mercury", "Mariner", 1); add(3, 2010, "Mercury", "Mariner", 2)
add(9, 2006, "Mercury", "Milan", -1)                      # no parts list
add(5, 2006, "Mazda", "Tribute Hybrid Limited", 1)        # not a page of /landed
PAYLOAD = {"scrapedAt": "2026-12-24T08:00:00Z", "fields": FIELDS, "vehicles": VEH, "partSets": SETS}
IC = {"modelGenerations": [["Ford", "Escape", [[2001, 2007], [2008, 2012]]], ["Mercury", "Mariner", [[2005, 2007], [2008, 2011]]],
                           ["Mercury", "Milan", [[2006, 2011]]]],
      "bodyStyles": [["Ford", "Escape", 2001, 2012, [{"b": "SUV", "doors": 4}]]],
      "platformGroups": [
          {"id": "a", "cat": "side-mirrors", "tier": "verified", "note": "match heated type",
           "apps": [["Ford", "Escape", 2001, 2007], ["Mercury", "Mariner", 2005, 2007], ["Mazda", "Tribute", 2001, 2007]]},
          {"id": "b", "cat": "headlights", "tier": "likely", "note": "check the part number",
           "apps": [["Ford", "Escape", 2008, 2012], ["Mercury", "Mariner", 2008, 2011]]},
          {"id": "c", "cat": "alternator", "tier": "verified", "note": "", "apps": [["Ford", "Escape", 2001, 2007], ["Mercury", "Mariner", 2005, 2007]]}]}
LANDED = {"makes": {"Ford": {"slug": "ford", "models": [["Escape", "escape", 15]]},
                    "Mercury": {"slug": "mercury", "models": [["Mariner", "mariner", 6], ["Milan", "milan", 9]]}}}
OEM = [{"cat": "radiator", "apps": [["Ford", "Escape", 2010, 2010], ["Mercury", "Milan", 2010, 2010]]}]
index, files = fp.build(PAYLOAD, IC, LANDED, OEM)
esc = files["ford.json"]["models"][0]
parts = dict((k, v) for k, v in esc["parts"])
check("the index lists the pages with their cars and windows",
      index["makes"]["Ford"] == {"slug": "ford", "models": [["Escape", "escape", 15, esc["lines"]]]}, str(index["makes"]))
check("windows per part, with the cars on the lots", parts["Headlights"] == [[2001, 2004, 4], [2005, 2007, 5], [2008, 2012, 6]]
      and parts["Side mirrors"] == [[2001, 2007, 9], [2008, 2012, 6]], str(parts))
check("a row without years gives no window", parts["Climate control panel"] == [[2001, 2007, 9]], str(parts["Climate control panel"]))
check("generations with their cars", esc["gens"] == [[2001, 2007, 9], [2008, 2012, 6]], str(esc["gens"]))
check("body styles", esc["bodies"] == [[2001, 2012, ["SUV"]]])
check("shared parts: the sure one says so, the note travels, a car without a page is not named",
      esc["shared"] == [["Headlights", 0, [2008, 2012], [["Mercury", ["Mariner"], 2008, 2011]], "check the part number"],
                        ["Side mirrors", 1, [2001, 2007], [["Mercury", ["Mariner"], 2005, 2007]], "match heated type"]], str(esc["shared"]))
check("an engine part is never on a page", "alternator" not in json.dumps(files).lower())
check("the part-number groups only name models", esc["more"] == ["Mercury Milan"], str(esc.get("more")))
check("too little to say: no page (cars without a parts list)",
      [m["model"] for m in files["mercury.json"]["models"]] == ["Mariner"], str([m["model"] for m in files["mercury.json"]["models"]]))
check("no part numbers for the body panels: a page says nothing about them", "panels" not in esc and "panels" not in index)
NUM = {("Ford", "Escape"): {"bumper-front": [(2001, 2004, "", "A1"), (2005, 2007, "both", ""), (2008, 2012, "", "~B1")],
                            "hood": [(2001, 2007, "", "C1"), (2008, 2012, "", "")], "door-rear": [(2001, 2007, "", ""), (2008, 2012, "", "")]},
       ("Mercury", "Milan"): {"hood": [(2006, 2011, "", "D1")]}}
index2, files2 = fp.build(PAYLOAD, IC, LANDED, OEM, lambda mk, md: NUM.get((mk, md)) or {})
got = files2["ford.json"]["models"][0]
check("body panels: a group per part number with the cars on the lots; the years of that body without one apart; a body without any is left out",
      got["panels"] == [["Front bumper", [[2001, 2004, 4], [2008, 2012, 6]], [[2005, 2007]]], ["Hood", [[2001, 2007, 9]]]], str(got["panels"]))
check("they count for the page", got["lines"] == esc["lines"] + 3 and index2["panels"] == 1)
check("everything else stays as it is", {k: v for k, v in got.items() if k not in ("panels", "lines")} == {k: v for k, v in esc.items() if k != "lines"})
pw = lambda gs, cars, **kw: fp.panel_windows(gs, C(cars), [[2001, 2007]], **kw)  # noqa: E731
check("another number starts inside a group: fine for one body style, not for a sedan and a coupe",
      pw([(2001, 2007, "", "~A1")], {2002: 5}, styles=[[2001, 2007, ["sedan"]]]) == ([[2001, 2007, 5]], [], [])
      and pw([(2001, 2007, "", "~A1")], {2002: 5}, styles=[[2001, 2007, ["coupe", "sedan"]]]) == ([], [], []))
check("a group of a body nobody has on a lot is not shown, one car of a common body is",
      pw([(2001, 2004, "", "A1"), (2005, 2007, "both", "B1")], {2002: 5, 2006: 1}) == ([[2001, 2004, 5], [2005, 2007, 1]], [], [])
      and pw([(2001, 2004, "", "A1"), (2005, 2007, "both", "B1")], {2002: 5}) == ([[2001, 2004, 5]], [], [])
      and pw([(2001, 2004, "", "A1")], {2002: 2}) == ([], [], []))
check("a single year is no group: the same year always fits, and a panel with nothing else is left out",
      pw([(2001, 2004, "", "A1"), (2005, 2005, "both", "B1"), (2006, 2007, "both", "C1")], {2002: 5, 2005: 2, 2006: 1}) == ([[2001, 2004, 5], [2006, 2007, 1]], [[2005, 2005]], [])
      and pw([(2001, 2001, "", "A1"), (2002, 2007, "second", "")], {2001: 3, 2002: 5}) == ([], [], []))
check("a new number next to the older one: the year is named when a group on either side is",
      pw([(2001, 2004, "", "A1"), (2005, 2007, "joins", "B1")], {2002: 5, 2006: 1}) == ([[2001, 2004, 5], [2005, 2007, 1]], [], [2005])
      and pw([(2001, 2004, "", "A1"), (2005, 2007, "joins", "")], {2002: 5, 2006: 1}) == ([[2001, 2004, 5]], [[2005, 2007]], [2005])
      and pw([(2001, 2002, "", "A1"), (2003, 2004, "both", ""), (2005, 2007, "joins", "")], {2002: 5, 2003: 1, 2006: 1})[2] == []
      and pw([(2001, 2004, "", "A1"), (2005, 2007, "joins", "B1")], {2002: 5}) == ([[2001, 2004, 5]], [], []))
JOIN = {("Ford", "Escape"): {"hood": [(2001, 2004, "", "C1"), (2005, 2007, "joins", "C2")], "grille": [(2001, 2004, "", "G1"), (2005, 2007, "both", "G2")]}}
check("... and the page file names it in a fourth list",
      [p for p in fp.build(PAYLOAD, IC, LANDED, OEM, lambda mk, md: JOIN.get((mk, md)) or {})[1]["ford.json"]["models"][0]["panels"]]
      == [["Grille", [[2001, 2004, 4], [2005, 2007, 5]]], ["Hood", [[2001, 2004, 4], [2005, 2007, 5]], [], [2005]]],
      str(fp.build(PAYLOAD, IC, LANDED, OEM, lambda mk, md: JOIN.get((mk, md)) or {})[1]["ford.json"]["models"][0]["panels"]))
check("the panels are the scraper's", [c for _, c in fp._PANELS] and {c for _, c in fp._PANELS} == set(js.PANEL_CATS))
text = json.dumps([index, files, index2, files2])
check("no price, no place to sell, nothing of a car", not re.search(r"\$|\blow\b|\bhigh\b|cost|eBay|sell|vin|maxValue", text), text[:200])

# --------------------------------------------------------------- 5. the files
with tempfile.TemporaryDirectory() as tmp:
    out = Path(tmp) / "fits"
    fp.write(out, index, files)
    (out / "saab.json").write_text("{}")
    fp.write(out, index, files)
    check("one file per make and the index, others go", sorted(p.name for p in out.glob("*")) == ["ford.json", "index.json", "mercury.json"])
    check("they read back", json.loads((out / "ford.json").read_text(encoding="utf-8")) == files["ford.json"]
          and json.loads((out / "index.json").read_text(encoding="utf-8")) == index)

# ------------------------------------------------------- 6. the published data
if "--real" in sys.argv:
    base = Path(__file__).resolve().parent.parent / "docs" / "data"
    read = lambda n: json.loads((base / n).read_text(encoding="utf-8"))  # noqa: E731
    ic = js.build_interchange_payload()
    ic = {**read("interchange.json"), "platformGroups": ic["platformGroups"], "modelGenerations": ic["modelGenerations"]}
    panels = js._panel_years_safe()
    index, files = fp.build(read("inventory_live.json"), ic, read("landed/index.json"), (),
                            lambda mk, md: panels.get(js._body_key(mk, md)) or {})
    pages = [(f["make"], m) for f in files.values() for m in f["models"]]
    check(f"real data: {len(pages)} pages", len(pages) > 300, str(len(pages)))
    spans = {(mk.lower(), fp.squash(md, mk)): g for mk, md, g in ic["modelGenerations"]}
    out_of_body, over, strange = [], [], []
    for mk, m in pages:
        g = spans[(mk.lower(), fp.squash(m["model"], mk))]
        mixed = m.get("mixed", [])
        for label, ws in m["parts"]:
            for a, b, _ in ws:
                if not any(lo - (lo - 1 in mixed) <= a and b <= hi + (hi + 1 in mixed) for lo, hi in g):
                    out_of_body.append((mk, m["model"], label, a, b))
            over += [(mk, m["model"], label, x, y) for x, y in zip(ws, ws[1:]) if x[1] >= y[0] and not (x[1] == y[0] and x[1] in mixed)]
        for label, ws, *rest in m.get("panels", []):
            every = sorted([w[:2] for w in ws] + (rest[0] if rest else []))
            strange += [(mk, m["model"], label, y) for y in (rest[1] if len(rest) > 1 else []) if not any(y in (a, b + 1) for a, b, _ in ws)]
            out_of_body += [(mk, m["model"], label, a, b) for a, b in every if not any(lo <= a and b <= hi for lo, hi in g)]
            over += [(mk, m["model"], label, x, y) for x, y in zip(every, every[1:]) if x[1] >= y[0]]
    check("real data: every window inside one body", not out_of_body, str(out_of_body[:3]))
    check("real data: no two windows of a part name the same year", not over, str(over[:3]))
    check("real data: a second number starts where a group does, or right behind one", not strange, str(strange[:3]))
    check("real data: a shared row never names the page itself",
          not [1 for mk, m in pages for r in m.get("shared", []) for o in r[3] if o[0] == mk and m["model"] in o[1]])
    big = max(len(json.dumps(f, separators=(",", ":"))) for f in files.values())
    check(f"real data: the largest make file is small ({big:,} bytes)", big < 80_000)
    check(f"real data: {index.get('panels')} pages say which years share a bumper, hood, fender or door", index.get("panels", 0) > 280)

print()
if failures:
    print(f"{len(failures)} FAILURE(S): " + "; ".join(failures))
    sys.exit(1)
print("all fits page tests passed")
