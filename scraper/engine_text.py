"""What engine a car has, from the text its listing or VIN decode gives.

Watches can ask for one engine (2026-12-23). The app reads the texts itself
(docs/app.js, ENGINE: engineParts, engineTable); the alert Worker gets each
new car's engine from the scan already read, as a short key, so it never has
to know the model's other cars. The rule is the app's, step by step; keep the
two the same (scraper/test_engine_text.py runs both on the same cars).

A key is "<size><fuel>:<cylinders>":
  "2.7:4"   a 2.7L 4-cylinder            "5.9d:6"  a 5.9L 6-cylinder diesel
  "4.0:0"   a 4.0L, cylinders not known  ":6"      a 6-cylinder, size not known
  "5.9?:6"  a 5.9L 6-cylinder, gas or diesel not known
  "d:0"     a diesel, nothing else known "ev:0"    electric
Only what is listed: a car that names no engine has no key.
"""

from __future__ import annotations

import re
from collections import Counter

_SIZE = re.compile(r"^(\d{1,2}\.\d)L\b")
_CYL = re.compile(r"\b(\d{1,2})-?cyl\b", re.I)
_YARD_WORDS = re.compile(r"\dcyl\b", re.I)
_ELECTRIC = re.compile(r"^(?:0-cyl )?electric", re.I)
_KEY = re.compile(r"^(?:ev|(\d{1,2}\.\d)?([d?]?)):(\d{1,2})$")


def engine_parts(text: str | None) -> tuple[str, int, str] | None:
    """(size, cylinders, fuel) of an engine text, None when it names none.
    fuel: 'd' diesel, 'e' electric, '?' a yard's own words ("5.9L 6cyl"),
    which never say diesel, 'g' all others."""
    t = str(text or "")
    m = _SIZE.match(t)
    size = m.group(1) if m and m.group(1) != "0.0" else ""
    m2 = _CYL.search(t)
    cyl = int(m2.group(1)) if m2 else 0
    fuel = ("d" if re.search("diesel", t, re.I) else "e" if not m and _ELECTRIC.match(t)
            else "?" if _YARD_WORDS.search(t) else "g")
    if not size and not cyl and fuel in "g?":
        return None
    return size, cyl, fuel


def model_engines(texts: list[str | None]) -> tuple[list[str], list[tuple[str, int, int]]]:
    """The keys of one model's cars, in order ('' for a car that names no
    engine), and the sizes they come in: [(size id, cylinders, cars)], by
    size. A size's missing cylinder count is filled in when at least 4 in 5 of
    the cars that give one agree; a yard's "5.9L 6cyl" takes its fuel from the
    model's other 5.9s with six cylinders."""
    read = [engine_parts(t) for t in texts]
    fuels: set[str] = set()
    for p in read:
        if p and p[0] and p[2] != "?":
            fuels |= {f"{p[0]}{p[2]}{p[1]}", f"{p[0]}{p[2]}"}
    cars: list[list | None] = []
    sizes: dict[str, Counter] = {}
    for p in read:
        if not p:
            cars.append(None)
            continue
        size, cyl, fuel = p
        diesel: bool | None = True if fuel == "d" else False if fuel == "e" or (size and fuel == "g") else None
        if size and fuel == "?":
            def has(x: str) -> bool:
                return (f"{size}{x}{cyl}" in fuels or f"{size}{x}0" in fuels) if cyl else f"{size}{x}" in fuels
            dsl = has("d")
            diesel = dsl if dsl != has("g") else None if f"{size}d" in fuels or f"{size}g" in fuels else False
        sid = "ev" if fuel == "e" else size + ("d" if diesel else "") if size and diesel is not None else ""
        cars.append([sid, size, cyl, diesel])
        if sid:
            sizes.setdefault(sid, Counter())[cyl] += 1
    opts = []
    for sid, n in sizes.items():
        said = sorted(((c, k) for c, k in n.items() if c), key=lambda x: -x[1])
        total = sum(k for _, k in said)
        opts.append((sid, said[0][0] if said and said[0][1] >= total * 0.8 else 0, sum(n.values())))
    opts.sort(key=lambda o: (float(o[0].rstrip("d")) if o[0] != "ev" else 99, o[0].endswith("d")))
    count = {o[0]: o[1] for o in opts}
    keys = []
    for c in cars:
        if c is None:
            keys.append("")
            continue
        sid, size, cyl, diesel = c
        cyl = cyl or count.get(sid, 0)
        keys.append("ev:0" if sid == "ev" else f"{size}{'d' if diesel else '?' if diesel is None and size else ''}:{cyl}")
    return keys, opts


def is_key(key: str | None) -> bool:
    return bool(_KEY.match(str(key or "")))
