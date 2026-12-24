"""Which years of one body share a bumper, grille, hood, fender, door, trunk lid or liftgate, from the carmakers' part
numbers (PARTS_GAPS §52).

    python3 scraper/oem_fitment/panel_years.py <raw dir>      writes scraper/panel_years.txt, prints a self-check

<raw dir> as in number_breaks.py, whose catalog, car names and leave-one-out check this uses. No car's parts list has a
row for these parts, so the Parts tab used to offer every donor of the generation: a 2013 Traverse bumper for a 2010.
A facelift is no answer by itself. In 323 of them (facelift_study.py, 2026-12-24) no grille number fits both sides in
61%, no front bumper in 54%, rear bumper 31%, trunk lid 23%, hood 17%, fender 15%, liftgate 13%, a door in 4%. So the
numbers decide:

A panel changes before model year S when
  both      numbers are known for S-1 and S and none lists both;
  list      numbers for one of the two years only, and the catalog's list for this panel was read for one of them;
  table     numbers for one of the two only, no list read: their own fitment tables end there; or one of them has a
  second    successor we never read. These three need a second source: the lamps change in S, or another panel changes
            there by one of the other kinds (list or both). A lone list only says that a number went out of the book:
            the F-150's fender did not change in 1998;
  facelift  the lamps change in S, one number ends there and another starts there. A third may run on: another body
            style or trim. Toyota's, Nissan's and other catalogs that count from the first car built may be a year
            early or late, unless that year has a change of its own;
  joins     the lamps change in S, a number starts there and the old one runs on: Ford lists a new hood for the 2015
            Focus and the old one to 2018. Which of the two a later car has is not known, so no page offers it the
            older years. It can be one part with a second number, so the Parts tab hides nothing for it.
"*" after list, table or second: the lamps change in S too. With one list hidden, those are refuted in 8 of 180 cases,
the ones without new lamps in 28 of 235. The Parts tab hides a donor for both, facelift and the starred ones only.

Each group of years between two changes carries the number that proves it, or "?": no single number covers all of its
years. Such a group still ends where it ends, but no page claims it. "~" = proven, but another number starts or ends
inside the group: one body style or trim changed. A model sold as coupe and sedan gets no claim from it.

GM's catalogs list all Silverado and Sierra series under one name; their trim lists tell the 1500 from the heavy duty.

"Bumper" is the part one sees. Left out: the bar behind a cover, lower and side pieces, rubber stops. A lower strip ran
2005-2019 on the Frontier, whose front changed in 2009. Trucks and vans with a metal bumper: only that one counts, a
cover in their catalog is another trim's (Silverado SS, Sierra Denali).
"""
from __future__ import annotations

import collections
import json
import re
import sys
from pathlib import Path

import number_breaks as nb

js, sq = nb.js, nb.sq
PANELS = ("bumper-front", "bumper-rear", "grille", "hood", "fender", "door-front", "door-rear", "trunk-lid", "liftgate")
# Records the catalogs file under a panel that are not the panel (or not the one people pull).
NOT_IT = {
    "bumper-front": re.compile(r"cross ?member|floor cross|valance|fog|opening|hood|grille|blanking|guard|"
                               r"\blo?we?r\b|\bside\b|\bcenter\b|\b[lr]h\b", re.I),
    "bumper-rear": re.compile(r"floor cross|bar side|extension|beam|impact|access|opening|multifunction|fog|blanking|"
                              r"aero|valance|gate|compartment|\blo?we?r\b|\bside\b|\bcenter\b|\b[lr]h\b", re.I),
    "grille": re.compile(r"bumper|lower|outer|shutter|inside|inner|surround", re.I),
    "fender": re.compile(r"rear", re.I),
    "door-front": re.compile(r"repair|front/rear", re.I),
    "door-rear": re.compile(r"cargo", re.I),
    "trunk-lid": re.compile(r"grip|cover|button|gate", re.I),
    "liftgate": re.compile(r"outer", re.I),
}
# ... by the site's own word for it, before the first ";" of the description (Ford calls bar and bumper "Bumper Assy").
_PIECE = re.compile(r"\blo?we?r\b|reinforce|impact|crossmember|isolator|absorber|deflector|valance|hood bumper|spacer|"
                    r"\bmou?lding\b", re.I)
NOT_IT_EITHER = {
    "bumper-front": _PIECE, "bumper-rear": _PIECE, "liftgate": re.compile(r"hood bumper", re.I),
    "grille": re.compile(r"\blower\b|\bmou?lding\b|surround|bezel|strip|shield", re.I),
}
# (car, last year with a metal bumper in front, ... behind). 9999: to this day.
_METAL = [(re.compile(rx), front, rear) for rx, front, rear in (
    (r"ford (f\d|fsuper|e\d|econoline|ranger|bronco|excursion)|lincoln (blackwood|marklt)|"
     r"(chevrolet|gmc) (silverado|sierra|[ck]\d{4}|ck|s10(?!blazer)|sonoma|express|savana)|"
     r"(dodge|ram) (ram[123]500|rampickup|ramvan|b[123]500)|toyota (tundra|t100)|nissan (titan|hardbody)|jeep wrangler", 9999, 9999),
    (r"\w+ (tahoe|suburban|yukon(?!.*denali))", 2006, 2006), (r"\w+ (astro|safari)", 2005, 2005),
    (r"ford explorersport", 2005, 2005), (r"\w+ (expedition|navigator)", 2002, 2002),
    (r"\w+ (explorer|mountaineer|cherokee|comanche)", 2001, 2001), (r"(nissan|toyota) (pickup|truck)", 1997, 1997),
    (r"(chevrolet|gmc) (s10blazer|blazer|jimmy)", 1997, 1997), (r"\w+ (dakota|tacoma)", 2004, 9999),
    (r"\w+ (colorado|canyon|frontier)", 0, 9999), (r"\w+ (pathfinder|4runner)", 1995, 1995))]
_FORD_BAR = re.compile(r"-17(757|906)-")
_VAN = re.compile(r"ford (e\d|econoline|transit)|\w+ (express|savana|sprinter|promaster|rampromaster|nv\d)")
# Their catalogs go by the model year.
MODEL_YEARS = {"acura", "buick", "cadillac", "chevrolet", "chrysler", "dodge", "ford", "gmc", "honda", "hummer", "jeep",
               "lincoln", "mercury", "oldsmobile", "plymouth", "pontiac", "ram", "saturn"}
_SERIES = {"1500": re.compile(r"\b1500\b|1/2 TON"), "2500": re.compile(r"\b2500\b|3/4 TON"), "3500": re.compile(r"\b3500\b|\b1 TON")}


def skipped(cat: str, name: str) -> bool:
    """By the noun, not by GM's instructions behind it ("HOOD,(INCLUDES ... LATCH ...)")."""
    noun = re.sub(r"(?i)[(,]?\s*\b(includes?|w/o|use|replc|may|see|when|less|for)\b.*|\(.*", "", name)
    return cat not in PANELS or cat in NOT_IT and bool(NOT_IT[cat].search(noun))


def metal_until(make: str, model: str, end: str) -> int:
    """The last model year with a metal bumper at this end, 0 for a car that always had a cover."""
    car = f"{sq(make)} {sq(model)}"
    return next((front if end == "bumper-front" else rear for rx, front, rear in _METAL if rx.match(car)), 0)


def the_part(records: list) -> list:
    """The records, without the applications for which a number is a piece of the panel or not the bumper one sees. The
    record stays: other numbers may hang on it."""
    out = []
    for site, d in records:
        cat, name = d["category"], str(d.get("name") or "")
        word = str(d.get("description") or "").split(";")[0]
        if cat in NOT_IT_EITHER and (NOT_IT_EITHER[cat].search(word) or site != "gmpartsgiant" and re.search(r"(?i)side cover", word)):
            d = {**d, "fitment": []}
        elif cat == "liftgate":
            d = {**d, "fitment": [f for f in d.get("fitment") or [] if not _VAN.match(f"{sq(f['make'])} {sq(f['model'])}")]}
        elif cat in ("bumper-front", "bumper-rear"):
            ford = site == "fordpartsgiant"
            # GM puts its group's name in front: "BUMPER KIT, Front and Rear Bumper/Fascia Face, BUMPER KIT,REAR(CHROME)"
            metal = _FORD_BAR.search(str(d["pn"])) if ford else re.match(r"(?i)\W*bumper\b(?!.*(cover|fascia))", re.split(r"(?i)fascia face, ", name)[-1])
            cover = not (ford and metal) or re.search(r"(?i)cover", f"{name} {word}")
            fits = []
            for f in d.get("fitment") or []:
                (a, b), end = f["years"], metal_until(f["make"], f["model"], cat)
                if metal and a <= end:
                    fits.append({**f, "years": [a, min(b, end)]})
                if cover and b > end:
                    fits.append({**f, "years": [max(a, end + 1), b]})
                if not metal and a <= end and sq(f["model"]) == "yukon":    # the cover of those years is the Denali's
                    fits.append({**f, "model": "Yukon Denali", "years": [a, min(b, end)]})
            d = {**d, "fitment": fits}
        out.append((site, d))
    return out


def by_series(records: list) -> None:
    """A Silverado or Sierra application goes under the series its trims name."""
    for site, d in records:
        if site != "gmpartsgiant" or d["category"] not in PANELS:
            continue
        for f in list(d.get("fitment") or []):
            if sq(f["model"]) in ("silverado", "sierra"):
                trims = " ".join(map(str, f.get("trims") or []))
                d["fitment"] += [{**f, "model": f"{f['model']} {n}"} for n, rx in _SERIES.items() if rx.search(trims)]


def names_of(make: str, model: str, names: list) -> list:
    """The catalogs' names, with GM's trucks by series; the 1500HD had the 1500's name and the 2500HD's front."""
    m = re.fullmatch(r"(silverado|sierra)(1500|2500|3500)?(hd)?(?:classic)?", sq(model))
    if not m or sq(make) not in ("chevrolet", "gmc"):
        return names
    return [] if m[2] == "1500" and m[3] else [m[1] + (m[2] or "1500")]


def changes(cat: nb.Catalog, names: list, make: str, body: tuple, lamps: set) -> tuple[dict, dict]:
    """({panel: {S: kind}}, {panel: {part id: years}}) for one car and body."""
    lo, hi = body
    slack = 0 if sq(make) in MODEL_YEARS else 1
    sure, weak, joins, fams = {}, {}, {}, {}
    for c in PANELS:
        fam, read = collections.defaultdict(set), set()
        for n in names:
            for k, ys in cat.part.get((sq(make), n, c), {}).items():
                fam[k] |= ys
            read |= cat.read_years((sq(make), n, c))
        # A number of the body before that ends inside this one is not this body's (the Malibu Classic of 2004-05, the
        # F-150 Heritage of 2004), nor is one of the next body that starts in this one's last year.
        old = {k for k, ys in fam.items() if min(ys) < lo and (max(ys) <= lo or min(ys) < lo - 1 and max(ys) < hi)}
        new = {k for k, ys in fam.items() if min(ys) >= hi and max(ys) > hi}
        here = {k: ys for k, ys in fam.items() if k not in old | new and any(lo <= y <= hi for y in ys)}
        fams[c], sure[c], weak[c], joins[c] = here, {}, set(), set()
        for s in range(lo + 1, hi + 1):
            a, b = {k for k, ys in here.items() if s - 1 in ys}, {k for k, ys in here.items() if s in ys}
            if not a & b and (a or b) and not (s == hi and new and not b) and (
                    a and b or sum(cat.runs[(sq(make), n)][s] for n in names) >= nb.RUNS):
                how = nb.kind_of(cat, c, a, b, {s - 1, s} & read)
                if how in ("both", "list"):
                    sure[c][s] = how
                else:
                    weak[c].add((s, how))
        named = lamps | set(sure[c])
        for s in sorted(lamps - set(sure[c])):
            if not lo < s <= hi:
                continue
            # numbers of the next body count when the facelift is the last year of this one (Cruze 2015)
            pool = {**here, **{k: fam[k] for k in new if s == hi}}
            # A year off counts for a number that goes on, not for one that only knows S-1 and S (Camry hood 1999-2000),
            # unless the body has no year beyond.
            late, early = slack and s + 1 not in named, slack and s - 1 not in named
            if any(max(ys) == s - 1 or late and max(ys) == s and (min(ys) < s - 1 or s - 1 == lo) for ys in pool.values()) and any(
                    min(ys) == s or early and min(ys) == s - 1 and (max(ys) > s or s == hi) for ys in pool.values()):
                sure[c][s] = "facelift"
                fams[c] = pool
            elif any(min(ys) == s or early and min(ys) == s - 1 and max(ys) > s for ys in here.values()):
                joins[c].add(s)
    out = {}
    for c in PANELS:
        backed = lamps.union(*(sure[o] for o in PANELS if o != c))
        out[c] = {s: how for s, how in sure[c].items() if how != "list" or s in backed}
        for s, how in weak[c]:
            if s not in out[c] and s in backed:
                out[c][s] = how
        if sq(make) in nb.PRODUCTION_YEARS:     # "2014" can be the first year built: it stands alone
            for s, how in sorted(out[c].items()):
                if s not in lamps and how != "facelift":
                    if s + 1 in lamps:
                        del out[c][s]
                    if s + 1 <= hi and s + 1 not in out[c]:
                        out[c][s + 1] = how
        out[c] = {s: how + "*" * (how in ("list", "table", "second") and s in lamps) for s, how in out[c].items()}
        out[c].update({s: "joins" for s in joins[c] if s not in out[c]})
    return out, fams


def groups(cuts: dict, fam: dict, body: tuple, gone: set) -> list[tuple]:
    """[(first, last, kind of the change before it, proof numbers, mixed?)] of one panel in one body. gone: years the
    car was not sold."""
    lo, hi = body
    starts = [lo, *sorted(cuts)]
    out = []
    for i, a in enumerate(starts):
        b = starts[i + 1] - 1 if i + 1 < len(starts) else hi
        need = set(range(a, b + 1)) - gone
        # a number that runs on across the change contradicts it, unless another one only joins there
        first, last = a == lo or cuts[a] == "joins", b == hi or cuts.get(b + 1) == "joins"
        proof = [k for k, ys in fam.items() if need and need <= ys and (first or min(ys) >= a - 1) and (last or max(ys) <= b + 1)]
        proof = [k for k in proof if min(fam[k]) >= a - 1] or proof
        mixed = any(any(max(ys) == s - 1 for ys in fam.values()) and any(min(ys) == s for ys in fam.values()) for s in range(a + 1, b + 1))
        out.append((a, b, cuts.get(a, ""), sorted(proof), mixed))
    return out


def build(cat: nb.Catalog, inv: dict) -> dict:
    """{(make, model): {panel: [group, ...]}} over all bodies of a car."""
    lamps, out = nb.lamp_years(inv), {}
    for mk, md, names, bodies in nb.cars(cat, inv):
        names = names_of(mk, md, names)
        if not names:
            continue
        gone = js._YEARS_NOT_SOLD.get(js._body_key(mk, md), set())
        rows = collections.defaultdict(list)
        for body in bodies:
            cuts, fams = changes(cat, names, mk, body, lamps.get((mk, md), set()))
            for c in PANELS:
                if fams[c]:
                    rows[c] += groups(cuts[c], fams[c], body, set(gone))
        if rows:
            out[(mk, md)] = {c: rows[c] for c in PANELS if c in rows}
    return out


HEAD = """# Which model years share a body panel, per car name. Made by
# oem_fitment/panel_years.py from the carmakers' part numbers (its docstring
# has the rules, PARTS_GAPS_2026-11.md §52 the review); don't edit by hand.
#
#     make | model | panel | first-last kind number, first-last kind number, ...
#
# kind (only where the panel changes inside a body) = why it changes there:
# both, list, table, second, facelift or joins (another number starts there, the
# old one runs on); * = the lamps change in that year too.
# number = one that covers the whole group; ? = none does, nothing is claimed;
# ~ = one body style or trim changed inside the group.
"""


def lines_of(cat: nb.Catalog, found: dict) -> list[str]:
    out = []
    for (mk, md), rows in found.items():
        for c, gs in rows.items():
            if any(kind or proof for _, _, kind, proof, _ in gs):
                cells = []
                for a, b, kind, proof, mixed in gs:
                    pn = min((min(cat.names[k]) for k in proof), default="")
                    cells.append(" ".join(x for x in (f"{a}-{b}", kind, ("~" if mixed else "") + pn if pn else "?") if x))
                out.append(f"{mk} | {md} | {c} | {', '.join(cells)}")
    return out


def main(argv: list[str]) -> int:
    inv = json.loads((nb.HERE.parents[1] / "docs" / "data" / "inventory_live.json").read_text())
    records, lists = nb.read_raw(Path(argv[0]), PANELS)
    records = the_part(records)
    by_series(records)
    cat = nb.Catalog(records, lists, skipped)
    lines = lines_of(cat, build(cat, inv))
    out = Path(argv[1]) if len(argv) > 1 else nb.HERE.parent / "panel_years.txt"
    out.write_text(HEAD + "\n".join(lines) + "\n", encoding="utf-8")
    kinds = collections.Counter((line.split(" | ")[2], w) for line in lines for w in re.findall(r"\d{4} (both|list|table|second|facelift|joins)\*? ", line))
    print(len(lines), "lines,", out.stat().st_size, "bytes")
    for c in PANELS:
        print(f"  {c}: " + ", ".join(f"{k} {n}" for (p, k), n in sorted(kinds.items()) if p == c))
    print("lists under 95%:", ", ".join(f"{s} {c} {v:.0%}" for v, s, c in sorted((v, *k) for k, v in cat.complete.items() if v < nb.COMPLETE)))
    bodies = {(sq(mk), sq(md)): list(wins) for mk, md, wins in js.MODEL_GENERATIONS}
    print("leave one list out (changes, refuted):", nb.leave_one_out(cat, bodies))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
