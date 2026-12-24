#!/usr/bin/env python3
"""Offline test: dash parts, window switches and window regulators claim only
the years the carmakers' part numbers support (number_breaks.txt, made by
oem_fitment/number_breaks.py, PARTS_GAPS §51), and no part names a model year
in which the car was not sold.
Run: python3 scraper/test_number_breaks.py"""
import contextlib
import io
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE / "oem_fitment")]
with contextlib.redirect_stdout(io.StringIO()):
    import junkyard_scraper as js
    import number_breaks as nb

FAILED = []


def check(name, ok, why=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f" — {why}" if why and not ok else ""))
    if not ok:
        FAILED.append(name)


def raises(text):
    try:
        js._read_number_breaks(text)
    except ValueError:
        return True
    return False


# 1. The reader
READ = js._read_number_breaks
check("reader: years per part, comments, two parts of one car",
      READ("# note\n\nFord | Edge | climate panel | 2011 second - > B, 2008 both A+C > B\nFord | Edge | window switch | 2008 list A > -\n")
      == {("ford", "edge"): {"climate panel": [2008, 2011], "window switch": [2008]}})
for name, line in {
    "a part it does not know": "Ford | Edge | radio | 2011 both A > B",
    "a year without a reason": "Ford | Edge | climate panel | 2011",
    "a reason it does not know": "Ford | Edge | climate panel | 2011 guess A > B",
    "a missing cell": "Ford | Edge | 2011 both A > B",
}.items():
    check(f"reader refuses {name}", raises(line))
check("reader refuses a car and part named twice",
      raises("Ford | Edge | climate panel | 2008 both A > B\nford | EDGE | climate panel | 2011 both A > B"))

# 2. The file: every break lies inside one body of that car
LINES = [x.split(" | ") for x in js.NUMBER_BREAKS_FILE.read_text(encoding="utf-8").splitlines() if x and not x.startswith("#")]
check("the file holds the common cars", len(LINES) > 800 and all(js._body_key(*c) in js.NUMBER_BREAKS for c in (
    ("Ford", "Edge"), ("Hyundai", "Elantra"), ("Chevrolet", "Silverado 1500"), ("Mazda", "Mazda3"), ("Toyota", "Camry"))), str(len(LINES)))
bad = [(mk, md, part, y) for mk, md, part, cells in LINES for y in map(int, re.findall(r"(\d{4}) (?:both|list|table|second|dash) ", cells))
       if not any(lo < y <= hi for lo, hi in js._BODY_WINDOWS.get(js._body_key(mk, md), ()))]
check("every break lies inside one body", not bad, str(bad[:5]))
check("numbers known on a side say so", not [c for *_, c in LINES if re.search(r"(?:both - >|both \S+ > -|dash (?!- > -))", c)])


# 3. What a car's rows say
def rows(year, make, model, **kw):
    ms = js.match_vehicle(year, make, model, **kw)
    return {p["name"]: p for p in ms[0]["top_parts"]} if ms else {}


def fits(year, make, model, word):
    return next((p.get("fits") for n, p in rows(year, make, model).items() if word in n), None)


for year, make, model, word, want in (
    (2009, "Ford", "Edge", "Climate Control Panel", "2008–2010"), (2009, "Ford", "Edge", "Gauge Cluster", "2008–2010"),
    (2014, "Ford", "Focus", "Climate Control Panel", "2012–2014"), (2015, "Ford", "Focus", "Climate Control Panel", "2015–2018"),
    (2013, "Hyundai", "Elantra", "Gauge Cluster", "2011–2013"), (2014, "Hyundai", "Elantra", "Gauge Cluster", "2014–2016"),
    (2012, "GMC", "Acadia", "Climate Control Panel", "2007–2012"), (2005, "Honda", "Pilot", "Climate Control Panel", "2003–2005"),
    (2004, "Toyota", "Corolla", "Gauge Cluster", "2003–2004"), (2009, "Ford", "Edge", "Alternator", "2007–2014"),
):
    got = fits(year, make, model, word)
    check(f"{year} {model}: {word} fits {want}", got == want, str(got))

wrong, seen = [], 0
for (mk, md), parts in {(c[0], c[1]): js.NUMBER_BREAKS[js._body_key(c[0], c[1])] for c in LINES}.items():
    for part, years in parts.items():
        for s in years:
            for y in (s - 1, s):
                for n, p in rows(y, mk, md).items():
                    if js._NUMBER_PARTS[part].search(n) and p.get("fits"):
                        lo, hi = map(int, re.findall(r"\d{4}", p["fits"]))
                        seen += 1
                        if not lo <= y <= hi or lo < s <= hi:
                            wrong.append((y, mk, md, n, p["fits"], s))
check("beside every break: the row holds the car's own year and stops at the break", seen > 1500 and not wrong, f"{seen} {wrong[:4]}")
check("a row for two parts stops at the breaks of both",
      js._number_years({"climate panel": [2010], "gauge cluster": [2012]}, "Climate Panel + Gauge Cluster", 2011, 2008, 2014) == (2010, 2011)
      and js._number_years({"climate panel": [2010]}, "OEM Radio / Climate Panel", 2009, 2008, 2014) == (2008, 2009))
check("other window parts keep their years",
      js._number_years({"window regulator": [2010], "window switch": [2010]}, "Power Rear Window Regulator (liftgate glass)", 2009, 2008, 2014) == (2008, 2014))

# 4. Years in which the car was not sold
lone = [(k, y) for k, ys in js._YEARS_NOT_SOLD.items() for y in ys
        if not any(a[1] < y < b[0] for a, b in zip(js._BODY_WINDOWS[k], js._BODY_WINDOWS[k][1:]))]
check("a skipped year lies between two bodies of that car", not lone, str(lone))
check("no part names a skipped year: Maxima 2015, Murano 2008, Durango 2010, Quest 2003, old Titan 2016", all(
    p.get("fits", "0–0").split("–")[1] <= last and p.get("fits", "9–9").split("–")[0] >= first
    for y, mk, md, first, last in ((2012, "Nissan", "Maxima", "2009", "2014"), (2018, "Nissan", "Maxima", "2016", "9"),
                                   (2005, "Nissan", "Murano", "2003", "2007"), (2006, "Dodge", "Durango", "2004", "2009"),
                                   (2001, "Nissan", "Quest", "1999", "2002"), (2010, "Nissan", "Titan", "2004", "2015"))
    for p in rows(y, mk, md).values()))
check("a year sold with either body stays: 2000 Tahoe, 2012 Versa, 2005 Jetta",
      js._own_body_years(2003, "Chevrolet", "Tahoe")[0] == 2000 and js._own_body_years(2010, "Nissan", "Versa")[1] == 2012
      and js._own_body_years(2003, "Volkswagen", "Jetta")[1] == 2005)
check("a BMW keeps the years its body went by another name", js._own_body_years(2000, "BMW", "328i")[1] == 2006)


# 5. The tool: from numbers to breaks
def number(pn, first, last, cat="gauge-cluster", make="Ford", model="Edge", **kw):
    return "s", {"pn": pn, "category": cat, "name": "Part", "fitment": [{"years": [first, last], "make": make, "model": model}], **kw}


def page(year, *pns, cat="gauge-cluster", make="Ford", model="Edge"):
    return "s", {"read": True, "cat": cat, "seed": {"make": make, "model": model, "year": year}, "rows": [{"pn": p} for p in pns]}


def mirrors(n=6, make="Ford", last=2018):
    """Other parts of the same car that run on across the years: the catalog carries it in all of them."""
    return [number(f"M{i}", 2007, last, cat="mirrors", make=make) for i in range(n)]


def tool(records, lists=(), lamps=(), bodies=((2007, 2012), (2013, 2018)), make="Ford", part="gauge-cluster", others=None):
    got = nb.breaks_of(nb.Catalog(records + (mirrors(make=make) if others is None else others), list(lists)),
                       ["edge"], make, list(bodies), set(lamps))
    return {y: how for y, (how, *_) in got[part].items() if y <= 2012}


A, B = number("A", 2007, 2009), number("B", 2010, 2012)
check("numbers on both sides", tool([A, B]) == {2010: "both"})
check("one number across: no break", tool([A, B, number("C", 2008, 2011)]) == {})
B1 = number("B1", 2010, 2012)
check("a number and its successor are one part", tool([number("A1", 2007, 2010, replaced_by="B1"), B1]) == {}
      and tool([number("A1", 2007, 2009, replaced_by="B1"), B1]) == {})
check("Nissan's (MultiSupersession) is a word, not a number both share",
      tool([number("A1", 2007, 2009, replaced_by="(MultiSupersession)"), number("B1", 2010, 2012, replaced_by="(MultiSupersession)")], lamps=[2010]) == {2010: "second"})
check("one side only, next to a list we read",
      tool([A], [page(2009, "A")]) == {2010: "list"} and tool([A], [page(2008, "A"), page(2010)]) == {2010: "list"})
check("one side only: no evidence where the catalog stops carrying the car",
      tool([A], others=[]) == {} and tool([A], others=mirrors(5)) == {} and tool([A], others=mirrors(last=2009)) == {}
      and tool([A], [page(2009, "A")], others=[]) == {} and tool([A, B], others=[]) == {2010: "both"})
single = ("s", {"pn": "M", "category": "mirrors", "name": "Part", "fitment": [{"years": [y, y], "make": "Ford", "model": "Edge"} for y in range(2007, 2013)]})
check("a catalog that lists each year by itself (Honda) carries the car across them",
      tool([A], others=[(s, {**d, "pn": f"M{i}"}) for i, (s, d) in enumerate([single] * 6)]) == {2010: "table"})
check("one side only, no list read there", tool([A], [page(2007, "A")]) == {2010: "table"})
check("a catalog whose lists have holes proves nothing by silence",
      tool([A, number("D", 2007, 2009)], [page(2009, "A")]) == {2010: "table"})
check("a successor we never read: only with a second source",
      tool([number("A", 2007, 2009, replaced_by="Z")]) == {} and tool([number("A", 2007, 2009, replaced_by="Z")], lamps=[2010]) == {2010: "second"})
SW = dict(cat="window-switch")
check("a one-sided window switch: only with a second source",
      tool([number("A", 2007, 2009, **SW)], part="window-switch") == {}
      and tool([number("A", 2007, 2009, **SW), A, B], part="window-switch") == {2010: "second"})
CL = dict(cat="climate-control")
panel, switch = [number("P", 2007, 2009, **CL), number("Q", 2010, 2012, **CL)], [number("S", 2007, 2009, **SW), number("T", 2010, 2012, **SW)]
check("a new dash: no cluster numbers, but the climate panel and the window switch both change",
      tool(panel + switch) == {2010: "dash"} and tool(panel, lamps=[2010]) == {} and tool(switch, lamps=[2010]) == {})
check("the climate panel is never guessed from the other two",
      tool([A, B] + switch, lamps=[2010], part="climate-control") == {})
check("the next body's number may start a year early", tool([number("A", 2007, 2011), number("N", 2012, 2018)]) == {})
check("rear, aux and bezel parts are other parts",
      tool([A, ("s", {**B[1], "name": "Cluster Lens"})]) == {2010: "table"}
      and tool([number("P", 2007, 2009, **CL), ("s", {**number("Q", 2008, 2012, **CL)[1], "name": "Rear A/C Control"})], part="climate-control") == {2010: "table"})
HY = dict(make="Hyundai")
hy = [number("A", 2007, 2009, **HY), number("B", 2010, 2012, **HY)]
check("Hyundai labels production years: the change-over year stands alone, or the lamps name it",
      tool(hy, make="Hyundai") == {2010: "both", 2011: "both"} and tool(hy, make="Hyundai", lamps=[2010]) == {2010: "both"}
      and tool(hy, make="Hyundai", lamps=[2011]) == {2011: "both"})
loo = nb.leave_one_out(nb.Catalog([A, number("C", 2009, 2010), B], [page(2008, "A"), page(2010, "C", "B"), page(2009, "A", "C"), page(2012, "B")]),
                       {("ford", "edge"): [(2007, 2012)]})
check("leave one list out: a list that is missed refutes nothing here", all(bad == 0 for _, bad in loo.values()), str(loo))
loo = nb.leave_one_out(nb.Catalog([A, number("C", 2009, 2010), B], [page(2008, "A"), page(2010, "C", "B"), page(2012, "B")]), {("ford", "edge"): [(2007, 2012)]})
check("leave one list out: the one list with the number that runs on refutes the break", loo.get("both") == [1, 1], str(loo))

print(f"\n{'ALL PASS' if not FAILED else f'{len(FAILED)} FAILED: ' + ', '.join(FAILED)}")
sys.exit(bool(FAILED))
