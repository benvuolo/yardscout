"""Where a dash or window part changes inside one body, from the carmakers' part numbers (PARTS_GAPS §51).

    python3 scraper/oem_fitment/number_breaks.py <raw dir>      writes scraper/number_breaks.txt, prints a self-check

<raw dir> is the raw/ folder of the `oem-raw` branch, list manifests included (README "Raw files"). The scraper reads
the text file at import and shortens the "fits" years of a car's gauge cluster, climate panel, window switch and
window regulator rows; it never lengthens one. Nothing here talks to a catalog site.

One "part" below is a number together with the numbers that replaced it or that it replaced: the carmaker sells the
new one for the old one's cars. A break before model year S inside a body needs that no part lists both S-1 and S,
and one of:
  both     parts are known for S-1 and for S;
  list     parts are known for one of the two years; the catalog's list for this part was read for one of them, and
           this catalog's lists hold at least 95% of the numbers they should (measured on every run);
  table    parts are known for one of the two years, no such list was read: their own fitment tables end there;
  second   one of the numbers has a successor we never read, or a one-sided window switch: only with a second source
           for the year: the lamps change (lamp_years.txt and the facelift tables, as the listed cars' own rows say),
           or another of the four parts changes there with numbers on both sides;
  dash     gauge cluster only: no number for either year, but the climate panel and the window switch both change in S.
           Where cluster numbers are known, 1 of 42 runs across such a year. (Not the other way round: the climate
           panel runs across 19 of 61 years in which the cluster and the switch change.)
Numbers on one side only (every kind but both) also need a catalog that carries the car in both years: at least six
numbers of any part list S-1 and S. Without them the name just starts or ends there (Dodge Ram 1500 becomes Ram 1500).
A part whose first year is the body's last and that runs on belongs to the next body and is left out.
Hyundai and Kia label many parts with production years (55% and 23% of a new body's numbers start a year early; at
most 12% elsewhere): their change-over year stands alone unless a second source names the year.

How often is a break wrong? leave_one_out() takes one list away, looks at the breaks next to its year and asks
whether that list would have refuted them. 2026-12-24: both 1 of 157, list 0 of 7, table 13 of 201 (6%), second 10
of 96 (10%, counted before the second source is asked for).
A wrong one only hides a donor that would have fit; a missing one sends someone to a part that does not fit."""
from __future__ import annotations

import collections
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
import junkyard_scraper as js  # noqa: E402
import model_map  # noqa: E402

PARTS = {"gauge-cluster": "gauge cluster", "climate-control": "climate panel",
         "window-switch": "window switch", "window-regulator": "window regulator"}
SKIP = {"climate-control": re.compile(r"\baux|\brear\b|roof|overhead|remote|cable|knob|bezel|switch", re.I),
        "gauge-cluster": re.compile(r"lens|bezel|cover|bulb|trim|kph", re.I)}
LAMPS = ("headlights", "tail-lights", "grille")
COMPLETE = 0.95
RUNS = 6
PRODUCTION_YEARS = {"hyundai", "kia"}
# Names the yards use that the catalogs do not and the model map leaves out: the same car, or (EXT, XL, HD, Classic) the
# same dash and front doors under another name, or a class name for all its models (a break then needs that no number of
# any of them runs across). Left of ":": the inventory's name; right: a pattern for the catalog's, both without spaces.
SAME_CAR = {
    ("bmw", "3series"): r"3\d\d(?!.*granturismo)\w*", ("bmw", "5series"): r"5\d\d(?!.*granturismo)\w*",
    ("cadillac", "escaladeesv"): "escalade", ("cadillac", "escaladeext"): "escalade",
    ("chevrolet", "avalanche1500"): "avalanche", ("chevrolet", "aveo5"): "aveo",
    ("chevrolet", "ck1500"): "[ck]1500", ("chevrolet", "ck2500"): "[ck]2500", ("chevrolet", "ck3500"): "[ck]3500",
    ("chevrolet", "express1500"): "express", ("chevrolet", "express2500"): "express", ("chevrolet", "express3500"): "express",
    ("chevrolet", "malibuclassic"): "malibu", ("chevrolet", "malibumaxx"): "malibu",
    ("chevrolet", "silverado1500classic"): "silverado", ("chevrolet", "silveradoclassic"): "silverado",
    ("chevrolet", "silverado1500hd"): "silverado", ("chevrolet", "silverado2500"): "silverado",
    ("chevrolet", "silverado2500hd"): "silverado", ("chevrolet", "silverado3500"): "silverado",
    ("chevrolet", "silverado2500hdclassic"): "silverado", ("chevrolet", "silverado3500classic"): "silverado",
    ("chevrolet", "suburban1500"): "suburban", ("chevrolet", "suburban2500"): "suburban",
    ("chevrolet", "trailblazerext"): "trailblazer",
    ("chrysler", "300c"): "300", ("dodge", "1500pickup"): "ram1500", ("dodge", "rampickup"): "ram1500",
    ("ford", "e350"): "e350e350superduty", ("ford", "e350superduty"): "e350e350superduty",
    ("ford", "expeditionel"): "expedition",
    ("gmc", "ck1500"): "[ck]1500", ("gmc", "ck2500"): "[ck]2500", ("gmc", "ck3500"): "[ck]3500",
    ("gmc", "envoyxl"): "envoy", ("gmc", "envoyxuv"): "envoy",
    ("gmc", "savana1500"): "savana", ("gmc", "savana2500"): "savana", ("gmc", "savana3500"): "savana",
    ("gmc", "sierra1500classic"): "sierra", ("gmc", "sierraclassic"): "sierra", ("gmc", "sierra1500hd"): "sierra",
    ("gmc", "sierra2500"): "sierra", ("gmc", "sierra2500hd"): "sierra", ("gmc", "sierra3500"): "sierra",
    ("gmc", "sierra2500hdclassic"): "sierra", ("gmc", "sierra3500classic"): "sierra",
    ("gmc", "suburban1500"): "suburban", ("gmc", "yukondenali"): "yukon", ("gmc", "yukonxl"): "yukon",
    ("gmc", "yukonxl1500"): "yukon", ("gmc", "yukonxl2500"): "yukon",
    ("kia", "forte5"): "forte", ("kia", "rio5"): "rio",
    ("lexus", "es"): r"es\d{3}", ("lexus", "gs"): r"gs\d{3}", ("lexus", "is"): r"is\d{3}", ("lexus", "ls"): r"ls\d{3}",
    ("mazda", "bseries"): r"b\d{4}", ("mazda", "mazda2"): "2", ("mazda", "mazda3"): "3", ("mazda", "mazda5"): "5",
    ("mazda", "mazda6"): "6",
    ("mercedesbenz", "cclass"): r"c\d\d\d?(amgs?)?", ("mercedesbenz", "eclass"): r"e\d\d\d?(amgs?)?",
    ("mercedesbenz", "clkclass"): r"clk\d+(amg)?", ("mercedesbenz", "clk"): r"clk\d+(amg)?",
    ("mercedesbenz", "glclass"): r"gl\d+(amg)?", ("mercedesbenz", "mclass"): r"ml\d+(amg)?",
    ("mercedesbenz", "rclass"): r"r\d+(amg)?", ("mercedesbenz", "sclass"): r"s\d+(amg)?",
    ("oldsmobile", "eightyeight"): "88", ("oldsmobile", "ninetyeight"): "98",
    ("subaru", "b9tribeca"): "tribeca", ("subaru", "legacyoutback"): "outback",
    ("volkswagen", "newbeetle"): "beetle",
}


def sq(s) -> str:
    return re.sub(r"[^a-z0-9]", "", str(s).lower())


def _pn(s) -> str:
    return re.sub(r"[^A-Z0-9]", "", str(s).upper())


def _aslist(x) -> list:
    return x if isinstance(x, list) else [x] if x else []


def _numbers(x) -> list:
    """The part numbers in a replaces/replaced_by field. Nissan's "(MultiSupersession)" is a word, not a number: read as
    one it made one part of everything that carries it."""
    return [p for p in map(_pn, _aslist(x)) if any(c.isdigit() for c in p)]


def skipped(cat: str, name: str) -> bool:
    """A record that is not one of the four parts (a rear climate panel, a cluster's lens)."""
    return cat not in PARTS or cat in SKIP and bool(SKIP[cat].search(name))


class Catalog:
    """part[(make, model, category)] = {part id: years}; listed[(make, model, category)] = {year: {site: numbers}};
    runs[(make, model)] = {year: how many numbers of any part list this year and the one before}.
    Part ids are union-find roots over "replaces"."""

    def __init__(self, records, lists, skip=skipped):
        """records: [(site, record as crawl.py writes it)]; lists: [(site, list manifest line)]; skip(category, name):
        records to leave out (panel_years.py reads other parts)"""
        self.up, self.part = {}, collections.defaultdict(lambda: collections.defaultdict(set))
        self.names, self.open, self.runs = collections.defaultdict(set), set(), collections.defaultdict(collections.Counter)
        self.listed = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(set)))
        have = {(site, _pn(d["pn"])) for site, d in records}
        for site, d in records:
            for other in _numbers(d.get("replaced_by")) + _numbers(d.get("replaces")):
                self.up[self.find((site, _pn(d["pn"])))] = self.find((site, other))
        for site, d in lists:
            s = d.get("seed") or {}
            if d.get("read") is True and s.get("year"):
                self.listed[(sq(s["make"]), sq(s["model"]), d["cat"])][int(s["year"])][site] |= {
                    self.find((site, _pn(r["pn"]))) for r in d["rows"]}
        on = collections.defaultdict(lambda: [0, 0])
        for site, d in records:
            cat, span = d["category"], collections.defaultdict(set)
            for f in d.get("fitment") or []:
                span[(sq(f["make"]), sq(f["model"]))] |= set(range(int(f["years"][0]), int(f["years"][-1]) + 1))
            for car, years in span.items():
                self.runs[car].update(y for y in years if y - 1 in years)
            if skip(cat, str(d.get("name") or "")):
                continue
            key = self.find((site, _pn(d["pn"])))
            self.names[key].add(str(d["pn"]))
            if any((site, _pn(r)) not in have for r in _aslist(d.get("replaced_by"))):
                self.open.add(key)
            for (mk, md), years in span.items():
                self.part[(mk, md, cat)][key] |= years
                for y, sites in self.listed.get((mk, md, cat), {}).items():
                    if y in years and site in sites:
                        on[(site, cat)][0] += key in sites[site]
                        on[(site, cat)][1] += 1
        self.complete = {k: a / n for k, (a, n) in on.items()}

    def find(self, a):
        while self.up.setdefault(a, a) != a:
            self.up[a] = self.up[self.up[a]]
            a = self.up[a]
        return a

    def read_years(self, car) -> set:
        """Years whose list for this part was read in a catalog whose lists are nearly complete."""
        return {y for y, sites in self.listed.get(car, {}).items()
                if any(self.complete.get((s, car[2]), 0) >= COMPLETE for s in sites)}


def read_raw(raw: Path, parts=PARTS) -> tuple[list, list]:
    """(records of every part, list pages of `parts`); the lists run to a gigabyte, so those are picked by their text."""
    records, lists = [], []
    for p in sorted(raw.glob("*.jsonl")):
        site = p.name.split(".")[1]
        if ".years" in p.name:
            continue
        with open(p, encoding="utf-8") as fh:
            if ".lists" not in p.name:
                records += [(site, json.loads(line)) for line in fh]
                continue
            for line in fh:
                if any(f'"cat": "{c}"' in line[:700] for c in parts):
                    d = json.loads(line)
                    if d.get("cat") in parts:
                        lists.append((site, d))
    return records, lists


def lamp_years(inv: dict, lamps=LAMPS) -> dict:
    """{(make, model): years in which a lamp or the grille changes inside a body, as the listed cars' rows say}.
    Two windows meet there and at least one of them is longer than a year (a run of single years is a run of years
    nobody has a source for)."""
    f = {n: i for i, n in enumerate(inv["fields"])}
    sets, wins = [], collections.defaultdict(set)
    for rows in inv["partSets"]:
        s = set()
        for r in rows:
            cat = js._category_for_part_name(r["name"])
            m = re.fullmatch(r"(\d{4})\D(\d{4})", str(r.get("fits") or ""))
            if cat in lamps and m and r.get("trim_status") != "unconfirmed":
                s.add((cat, int(m[1]), int(m[2])))
        sets.append(s)
    for v in inv["vehicles"]:
        if v[f["partSet"]] >= 0:
            wins[(v[f["make"]], v[f["model"]])] |= sets[v[f["partSet"]]]
    return {k: {a for c, a, b in w for c2, a2, b2 in w if c == c2 and b2 == a - 1 and (b > a or b2 > a2)}
            for k, w in wins.items()}


def kind_of(cat: Catalog, c: str, before: set, after: set, read: set) -> str:
    """How sure is a break with these parts on its two sides (docstring)? read: which of the two years' lists we have."""
    if (before | after) & cat.open:
        return "second"
    if before and after:
        return "both"
    return "list" if read else "second" if c == "window-switch" else "table"


def breaks_of(cat: Catalog, names: list, make: str, bodies: list, lamps: set) -> dict:
    """{category: {S: (how, numbers before, numbers from S on)}} for one car; names: what the catalogs call it."""
    out, weak, blank = {c: {} for c in PARTS}, {c: {} for c in PARTS}, {c: set() for c in PARTS}
    for c in PARTS:
        fam, full = collections.defaultdict(set), set()
        for n in names:
            car = (sq(make), n, c)
            for k, ys in cat.part.get(car, {}).items():
                fam[k] |= ys
            full |= cat.read_years(car)
        for lo, hi in bodies:
            here = {k: ys for k, ys in fam.items() if not (min(ys) >= hi and max(ys) > hi)}
            early = any(min(ys) == hi and max(ys) > hi for ys in fam.values())
            for s in range(lo + 1, hi + 1):
                a, b = {k for k, ys in here.items() if s - 1 in ys}, {k for k, ys in here.items() if s in ys}
                if a & b:
                    continue
                if not a and not b:
                    blank[c].add(s)
                    continue
                if s == hi and early and not b:
                    continue    # the next body's numbers start a year early here: the old one's stop early too
                if not (a and b) and sum(cat.runs[(sq(make), n)][s] for n in names) < RUNS:
                    continue    # the catalog does not carry this car in both years
                num = [sorted(x for k in side for x in cat.names[k]) for side in (a, b)]
                how = kind_of(cat, c, a, b, {s - 1, s} & full)
                (weak[c] if how == "second" else out[c])[s] = num if how == "second" else (how, *num)
    both = {c: {s for s, r in out[c].items() if r[0] == "both"} for c in PARTS}
    for c in PARTS:
        for s, num in weak[c].items():
            if s in lamps or any(s in both[o] for o in PARTS if o != c):
                out[c][s] = ("second", *num)
    for s in blank["gauge-cluster"] & set(out["climate-control"]) & set(out["window-switch"]):
        out["gauge-cluster"][s] = ("dash", [], [])
    if sq(make) in PRODUCTION_YEARS:
        for c in PARTS:
            for s, r in sorted(out[c].items()):
                if s in lamps or r[0] == "dash":
                    continue
                if s + 1 in lamps:
                    del out[c][s]
                if any(lo < s + 1 <= hi for lo, hi in bodies) and s + 1 not in out[c]:
                    out[c][s + 1] = r
    return out


def leave_one_out(cat: Catalog, bodies: dict) -> dict:
    """{kind: [breaks next to the year of a list taken away, how many of them that list refutes]}."""
    on = collections.defaultdict(set)
    for car, years in cat.listed.items():
        for y, sites in years.items():
            for k in set().union(*sites.values()):
                on[k].add((car, y))
    out = collections.defaultdict(lambda: [0, 0])
    for car, years in cat.listed.items():
        fam = cat.part.get(car, {})
        for gone in years:
            left = {k: ys for k, ys in fam.items() if on[k] - {(car, gone)}}
            for s in (gone, gone + 1):
                body = next((w for w in bodies.get(car[:2], ()) if w[0] < s <= w[1]), None)
                if not body:
                    continue
                here = {k: ys for k, ys in left.items() if not (min(ys) >= body[1] and max(ys) > body[1])}
                a, b = {k for k, ys in here.items() if s - 1 in ys}, {k for k, ys in here.items() if s in ys}
                if not (a or b) or a & b or not (a and b) and cat.runs[car[:2]][s] < RUNS:
                    continue
                n = out[kind_of(cat, car[2], a, b, {s - 1, s} & (cat.read_years(car) - {gone}))]
                n[0] += 1
                n[1] += any(s - 1 in ys and s in ys for ys in fam.values())
    return dict(out)


def cars(cat: Catalog, inv: dict):
    """(make, model, what the catalogs call it, its bodies) for every car name listed today and every other one with
    body years (a name may be gone today and back tomorrow; without cars it only lacks the lamps as a second source)."""
    mm, f = model_map.ModelMap(model_map.load()), {n: i for i, n in enumerate(inv["fields"])}
    listed = sorted({(v[f["make"]], v[f["model"]]) for v in inv["vehicles"]})
    mapped = collections.defaultdict(set)
    for (_ns, mk, md), ts in mm.by_feed.items():
        mapped[(sq(mk), sq(md))] |= {sq(t.cat_model) for t in ts}
    bodies = {(sq(mk), sq(md)): list(wins) for mk, md, wins in js.MODEL_GENERATIONS}
    known = collections.defaultdict(set)
    for mk, md, _ in cat.part:
        known[mk].add(md)
    seen = set()
    for mk, md in listed + sorted((mk, md) for mk, md, _ in js.MODEL_GENERATIONS):
        key = (sq(mk), sq(md))
        names = {n for n in known[key[0]] if n == key[1] or n in mapped.get(key, ()) or re.fullmatch(SAME_CAR.get(key, "-"), n)}
        if names and bodies.get(key) and key not in seen:
            seen.add(key)
            yield mk, md, sorted(names), bodies[key]


def build(cat: Catalog, inv: dict) -> list[str]:
    """The file's lines."""
    lamps, lines = lamp_years(inv), {}
    for mk, md, names, bodies in cars(cat, inv):
        key = (sq(mk), sq(md))
        got = breaks_of(cat, names, mk, bodies, lamps.get((mk, md), set()))
        for c, word in PARTS.items():
            cells = [f"{s} {how} {'+'.join(a[:2]) or '-'} > {'+'.join(b[:2]) or '-'}"
                     for s, (how, a, b) in sorted(got[c].items())]
            if cells:
                lines.setdefault(key, []).append(f"{mk} | {md} | {word} | {', '.join(cells)}")
    return [line for k in sorted(lines) for line in lines[k]]


HEAD = """# First model year of a changed part inside one body, per car name. Made by
# oem_fitment/number_breaks.py from the carmakers' part numbers (its docstring
# has the rules, PARTS_GAPS_2026-11.md §51 the review); don't edit by hand.
#
#     make | model | part | year how numbers before > numbers from then on, ...
#
# how: both = numbers known on both sides; list = on one side, next to a year
# whose list for this part was read; table = on one side, their own fitment
# tables end there; second = weaker, and the lamps or another of these parts
# change in the same year; dash = the climate panel and the window switch both
# change.
"""


def main(argv: list[str]) -> int:
    inv = json.loads((HERE.parents[1] / "docs" / "data" / "inventory_live.json").read_text())
    cat = Catalog(*read_raw(Path(argv[0])))
    lines = build(cat, inv)
    out = Path(argv[1]) if len(argv) > 1 else HERE.parent / "number_breaks.txt"
    out.write_text(HEAD + "\n".join(lines) + "\n", encoding="utf-8")
    how = collections.Counter(w for line in lines for w in re.findall(r"\d{4} (both|list|table|second|dash) ", line))
    print(len(lines), "lines,", dict(how), out.stat().st_size, "bytes")
    low = sorted((round(v, 3), *k) for k, v in cat.complete.items() if v < COMPLETE)
    print("lists under 95%:", ", ".join(f"{s} {c} {v:.0%}" for v, s, c in low))
    bodies = {(sq(mk), sq(md)): list(wins) for mk, md, wins in js.MODEL_GENERATIONS}
    print("leave one list out (breaks, refuted):", leave_one_out(cat, bodies))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
