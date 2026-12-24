#!/usr/bin/env python3
"""Which body panels does a facelift change? The numbers of yardscout.io/fits/facelift.

    python3 scraper/oem_fitment/facelift_study.py <raw crawl dir> [out.js]

Reads the carmakers' part numbers of our own crawl (branch oem-raw, never the
sites) and docs/data/inventory_live.json, and writes
backend/site-proxy/src/facelift_study.js. Run it again after a new crawl.

A facelift is a model year inside a body in which both the headlights and the
tail lights change (the "fits" years the listed cars show; never the body's
second or last year, where the catalogs' own year slack looks like a change).
For each panel the numbers of that body are read on both sides:

    same   a number runs across and none starts there
    some   a number runs across and another one starts there (2015 Focus hood,
           2010 Camry hood). Some versions may have got a new part, or the
           same part a second number: the catalogs do not say which
    new    a number ends there, another starts there, and none runs across
    None   the catalogs do not cover both sides: not counted, which is why every
           panel has its own total

A car sold under several names or listed by trim (Silverado 1500 and 2500, 325i
and 330i) counts once: names of one make with the same body years and facelift
year whose answers do not contradict each other. Names that cover more than one
body are left out.
"""
from __future__ import annotations

import collections
import json
import re
import sys
from datetime import date
from pathlib import Path

import number_breaks as nb
import panel_years as py

js, sq = nb.js, nb.sq
OUT = nb.HERE.parents[1] / "backend" / "site-proxy" / "src" / "facelift_study.js"
NAMES = {"grille": "Grille", "bumper-front": "Front bumper", "bumper-rear": "Rear bumper", "trunk-lid": "Trunk lid",
         "hood": "Hood", "liftgate": "Liftgate", "fender": "Front fender", "door-rear": "Rear door", "door-front": "Front door"}
# One listed name, several bodies at a time.
MIXED = {("BMW", "3 Series"), ("BMW", "5 Series"), ("BMW", "7 Series"), ("BMW", "X Series"),
         ("Mercedes-Benz", "C-Class"), ("Mercedes-Benz", "E-Class")}
# The example cars: the models with the most cars on the lots, one facelift each, with this many panels known, a new
# front, and doors that carry over (a new number for a door is often only that: 2017 Fusion, 2011 Rogue).
EXAMPLES, EXAMPLE_PARTS = 14, 6


def answer(numbers: list[set], body: tuple, s: int, slack: int):
    """What the numbers of one panel (each its set of years) do in year s of a body: new, some, same or None.
    slack: 1 where the catalog counts from the first car built, so that a number may end or start a year off."""
    here = [ys for ys in numbers if any(body[0] <= y <= body[1] for y in ys)]
    old = any(max(ys) == s - 1 or slack and max(ys) == s and min(ys) < s - 1 for ys in here)
    new = any(min(ys) == s or slack and min(ys) == s - 1 and max(ys) > s for ys in here)
    across = any(min(ys) < s - slack and max(ys) >= s + slack for ys in here)
    return ("some" if new else "same") if across else "new" if old and new else None


def one_car(events: list[dict]) -> list[dict]:
    """Events of names that are one car, joined: {make, body, year, names: {name: cars on the lots}, panels}."""
    out: dict = {}
    for e in events:
        for c in out.setdefault((e["make"], e["body"], e["year"]), []):
            if all(a is None or b is None or a == b for a, b in zip(c["panels"], e["panels"])):
                c["panels"] = [a or b for a, b in zip(c["panels"], e["panels"])]
                c["names"].update(e["names"])
                break
        else:
            out[(e["make"], e["body"], e["year"])].append({**e, "panels": list(e["panels"]), "names": dict(e["names"])})
    return [c for cs in out.values() for c in cs if any(c["panels"])]


def events_of(cat: nb.Catalog, inv: dict) -> list[dict]:
    f = {n: i for i, n in enumerate(inv["fields"])}
    lots = collections.Counter((v[f["make"]], v[f["model"]], v[f["year"]]) for v in inv["vehicles"])
    lamps = [nb.lamp_years(inv, (c,)) for c in ("headlights", "tail-lights")]
    bodies = {(sq(mk), sq(md)): list(wins) for mk, md, wins in js.MODEL_GENERATIONS}
    known, mapped = collections.defaultdict(set), collections.defaultdict(set)
    for mk, md, _ in cat.part:
        known[mk].add(md)
    for (_ns, mk, md), targets in nb.model_map.ModelMap(nb.model_map.load()).by_feed.items():
        mapped[(sq(mk), sq(md))] |= {sq(t.cat_model) for t in targets}
    out, seen = [], set()
    for mk, md in sorted({(a, b) for a, b, _ in lots}):
        k = (sq(mk), sq(md))
        if k in seen or k not in bodies or (mk, md) in MIXED:
            continue
        seen.add(k)
        names = [x for x in known[k[0]] if x == k[1] or x in mapped[k] or re.fullmatch(nb.SAME_CAR.get(k, "-"), x)]
        slack = 0 if k[0] in py.MODEL_YEARS else 1
        for lo, hi in bodies[k]:
            for s in range(lo + 2, hi):
                if all(s in years.get((mk, md), ()) for years in lamps):
                    out.append({"make": mk, "body": (lo, hi), "year": s, "names": {md: sum(lots[(mk, md, y)] for y in range(lo, hi + 1))},
                                "panels": [answer([set(ys) for x in names for ys in cat.part.get((k[0], x, c), {}).values()], (lo, hi), s, slack) for c in NAMES]})
    return out


def study(cars: list[dict]) -> dict:
    parts = []
    for i, name in enumerate(NAMES.values()):
        n = collections.Counter(c["panels"][i] for c in cars if c["panels"][i])
        parts.append([name, n["new"], n["some"], sum(n.values())])
    parts.sort(key=lambda p: (p[1] + p[2]) / max(1, p[3]))      # the panel that stays the same most often first
    order = [p[0] for p in parts]
    shown = []
    for c in sorted(cars, key=lambda c: -max(c["names"].values())):
        say = {w: sorted((n for n, a in zip(NAMES.values(), c["panels"]) if a == w), key=order.index) for w in ("new", "some", "same")}
        name = max(c["names"], key=c["names"].get)
        if (sum(map(len, say.values())) >= EXAMPLE_PARTS and len(shown) < EXAMPLES and {"Grille", "Front bumper"} & set(say["new"])
                and {"Front door", "Rear door"} <= set(say["same"]) and not any(x[:2] == [c["make"], name] for x in shown)):
            shown.append([c["make"], name, c["year"], list(c["body"]), say["new"], say["some"], say["same"]])
    return {"asOf": date.today().isoformat(), "facelifts": len(cars), "makes": len({c["make"] for c in cars}),
            "years": [min(c["year"] for c in cars), max(c["year"] for c in cars)], "parts": parts, "cars": shown}


def main(argv: list[str]) -> int:
    inv = json.loads((nb.HERE.parents[1] / "docs" / "data" / "inventory_live.json").read_text())
    records, lists = nb.read_raw(Path(argv[0]), py.PANELS)
    records = py.the_part(records)
    py.by_series(records)
    found = study(one_car(events_of(nb.Catalog(records, lists, py.skipped), inv)))
    out = Path(argv[1]) if len(argv) > 1 else OUT
    rows = ",\n".join("    " + json.dumps(c, ensure_ascii=False) for c in found.pop("cars"))
    head = json.dumps(found, ensure_ascii=False)[:-1]
    out.write_text("/* Which body panels change at a facelift: the numbers of /fits/facelift. Made by\n"
                   " * scraper/oem_fitment/facelift_study.py (its docstring says how they are counted);\n"
                   " * don't edit by hand. parts: [name, facelifts with a new number only, with the old\n"
                   " * and a new one, facelifts compared]; cars: [make, model, first year of the\n"
                   " * facelift, body years, panels with a new number, with both, with the same]. */\n"
                   f"export const FACELIFTS = {head}, \"cars\": [\n{rows},\n]}};\n", encoding="utf-8")
    print(found["facelifts"], "facelifts,", found["makes"], "makes,", found["years"])
    for name, new, some, total in found["parts"]:
        print(f"  {name:13s} {total:3d} compared: same {1 - (new + some) / total:.0%}, both {some / total:.0%}, new {new / total:.0%}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
