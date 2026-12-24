"""docs/data/fits/: which model years share a part, for the public pages
yardscout.io/fits/<make>/<model> (renderFits... in backend/site-proxy/src/share.js).

Nothing here decides a fitment (CLAUDE.md rule 3). The years are the ones the
cars' own parts lists already name ("fits 2008-2010"), the generations and the
bodies shared between models are the ones the app's Parts tab uses
(docs/data/interchange.json). This file only counts and sorts:

  index.json     {scrapedAt, panels: pages with body panels,
                  makes: {make: {slug, models: [[model, slug, onLots, part lines], ...]}}}
  <make>.json    {scrapedAt, make, slug, models: [{
                    model, slug, total, lines,
                    gens:   [[first, last, onLots], ...],
                    mixed:  [year, ...],
                    parts:  [[part, [[first, last, onLots], ...]], ...],
                    panels: [[part, [[first, last, onLots], ...], [[first, last], ...], [year, ...]], ...],
                    bodies: [[first, last, [body, ...]], ...],
                    shared: [[part, sure?, [first, last], [[make, [model, ...], first, last], ...], note], ...],
                    more:   ["Chrysler 300", ...]}]}

mixed   Model years in which both the old and the new body were sold.
parts   A window is named only when nearly all cars of its model years agree
        on it, and never when two windows of one part overlap. A window of one
        year is a year for which we know no neighbour with the same part; the
        page says so. Parts that go by the engine (alternator, starter, engine
        computer) are not here: the years alone would mislead.
panels  Bumpers, grille, hood, fenders, doors and lids. No car's list has a row
        for them: their years come from the carmakers' part numbers
        (panel_years.txt, PARTS_GAPS §52). A group is named only when one
        number covers all of its years; where another one starts or ends
        inside, only for a model with one body style. The third list names
        the years of the same body for which we know no such number, the
        fourth the facelift years from which the carmaker lists a new number
        next to the older one. Both are left out when there is nothing behind.
shared  The hand-checked groups of models with one body (platformGroups):
        sure = tier "verified". Never the one-year samples of the part-number
        catalogs; `more` only names the models they lead to, as a pointer to
        the app's Parts tab.

A model has a page when it has one on /landed (landed_index) and at least
MIN_LINES windows to show, panels included. No prices anywhere: these pages are free.
"""
from __future__ import annotations

import collections
import json
import re
from pathlib import Path

# The parts a page shows, and the rows of the parts lists they stand for. Rows
# of the optional kinds (HID, LED, tow and folding mirrors, digital clusters)
# are other parts and never give a window.
_OPTIONAL = re.compile(r"\b(HID|xenon|LED|laser|adaptive|tow|power[- ]fold|BSM|heated|grille|bezels?|motors?|trim|"
                       r"digital|LCD|virtual|live|cue|ZHP|SMG|pop-?up|GT|ST|dual-action|interior|seat motors?)\b", re.I)
_OPTIONAL_KIND = re.compile(r"\([^)]*\b(HID|xenon|LED|laser|adaptive|LCD|virtual)\b", re.I)     # "(pair, F15 LED adaptive)"
_PARTS = [
    ("Headlights", re.compile(r"^(?!coupe|sedan|hatch|koup|wagon).*\bheadlights?\b", re.I)),
    ("Coupe headlights", re.compile(r"^(coupe|koup) headlights?\b", re.I)),
    ("Tail lights", re.compile(r"^tail lights?\b", re.I)),
    ("Sedan tail lights", re.compile(r"^sedan tail lights?\b", re.I)),
    ("Coupe tail lights", re.compile(r"^(coupe|koup) tail lights?\b", re.I)),
    ("Hatchback tail lights", re.compile(r"^hatchback tail lights?\b", re.I)),
    ("Side mirrors", re.compile(r"^side mirrors?\b", re.I)),
    ("Tailgate", re.compile(r"^tailgate \((straight|clean)", re.I)),
    ("Window regulator and motor", re.compile(r"^window regulator \+ motor", re.I)),
    ("Power window switch", re.compile(r"^(power )?window (master )?switch\b", re.I)),
    ("Climate control panel", re.compile(r"^climate control (panel|unit)\b", re.I)),
    ("Gauge cluster", re.compile(r"^(gauge cluster|instrument cluster|cluster / gauges)\b", re.I)),
    ("Third-row seat", re.compile(r"^(stow-n-go )?3rd row seat\b", re.I)),
]
PART_NAMES = [label for label, _ in _PARTS]
# The body panels, and what the scraper calls them (PANEL_CATS).
_PANELS = [("Front bumper", "bumper-front"), ("Grille", "grille"), ("Hood", "hood"), ("Front fender", "fender"),
           ("Front door", "door-front"), ("Rear door", "door-rear"), ("Rear bumper", "bumper-rear"),
           ("Trunk lid", "trunk-lid"), ("Liftgate", "liftgate")]
_YEARS = re.compile(r"^(\d{4})(?:\s*[-\u2013]\s*(\d{4}))?$")
# Cars of a model year have to agree: when fewer than this share name one
# window, the year is left out (a yard's own model name can hide another car).
_AGREE = 0.8
MIN_CARS = 3          # a window with fewer cars on the lots is not shown
MIN_LINES = 4         # a page with fewer windows is not worth a visit

# The Parts tab's categories as a page names them. Only parts that go by the
# body or the dashboard; never the engine's.
_CATEGORY = {"headlights": "Headlights", "tail-lights": "Tail lights", "side-mirrors": "Side mirrors",
             "tow-mirrors": "Tow mirrors", "tailgate": "Tailgate", "liftgate": "Liftgate", "grille": "Grille",
             "window-regulator": "Window regulator and motor", "window-switch": "Power window switch",
             "climate-control": "Climate control panel", "gauge-cluster": "Gauge cluster",
             "third-row-seat": "Third-row seat"}


def squash(model: str, make: str = "") -> str:
    """The app's matching key of a model name (pfSquashModel)."""
    s, mk = (re.sub(r"[^a-z0-9]", "", str(x or "").lower()) for x in (model, make))
    if mk and s.startswith(mk) and len(s) > len(mk):
        s = s[len(mk):]
    return s[:-6] if s.endswith("pickup") and len(s) > 6 else s


def app_names(app, make: str, model: str) -> bool:
    """Does a member of a shared group ("Chevrolet|GMC", "C/K*") name this
    model? Years aside, the rule of the app (pfAppMatches) and of the scraper
    (_app_matches)."""
    if str(make).lower() not in str(app[0]).lower().split("|"):
        return False
    want = re.sub(r"[^a-z0-9]", "", str(app[1]).rstrip("*").lower())
    mine = {squash(model, make), squash(model)}
    return any(m.startswith(want) for m in mine) if str(app[1]).endswith("*") else want in mine


def part_of(name: str) -> str:
    """The page's name for a row of a parts list, "" for one it does not show."""
    if _OPTIONAL_KIND.search(name) or _OPTIONAL.search(name.split("(")[0].replace("Regulator + Motor", "Regulator")):
        return ""
    return next((label for label, rx in _PARTS if rx.search(name)), "")


def years_of(fits) -> tuple[int, int] | None:
    m = _YEARS.match(str(fits or "").strip())
    return (int(m[1]), int(m[2] or m[1])) if m else None


def windows(by_year: dict[int, collections.Counter], gens: list[list[int]], mixed=()) -> list[list[int]]:
    """[[first, last, cars on the lots], ...] of one part. by_year: model year
    -> window (None = the row names no years) -> cars. Per model year the
    window nearly all its cars name counts, cut to the generation the year is
    in: a parts list can cover sister models with more years (a 325i has the
    E46 list, "1999-2005", and was sold from 2001). A changeover year (mixed)
    belongs to both neighbours; its cars count for the window they name."""
    seen: dict[tuple[int, int], int] = collections.defaultdict(int)
    reach = {lo: (lo - (lo - 1 in mixed), hi + (hi + 1 in mixed)) for lo, hi in gens}
    for y, c in by_year.items():
        gen = next((reach[lo] for lo, hi in gens if lo <= y <= hi), None)
        (w, n), total = c.most_common(1)[0], sum(c.values())
        if gen and w and n >= _AGREE * total and w[0] <= y <= w[1]:
            seen[(max(w[0], gen[0]), min(w[1], gen[1]))] += total
    for y in mixed:
        for w, n in (by_year.get(y) or {}).items():
            if w and w in seen and w[0] <= y <= w[1]:
                seen[w] += n
    out = [[a, b, n] for (a, b), n in sorted(seen.items()) if n >= MIN_CARS]
    # Two windows that overlap would tell two stories about one year: neither,
    # unless that year had both bodies.
    clash = {i for i, v in enumerate(out) for j, w in enumerate(out)
             if i != j and any(y not in mixed for y in range(max(v[0], w[0]), min(v[1], w[1]) + 1))}
    return [w for i, w in enumerate(out) if i not in clash]


def panel_windows(groups, cars, gens, styles=()) -> tuple[list[list[int]], list[list[int]], list[int]]:
    """([[first, last, cars on the lots], ...], [[first, last], ...], [year, ...])
    of one panel: the groups one part number covers, in the same body the years
    for which none does, and the years from which a new number is listed next to
    the older one. A single year is of the second kind: that a part fits its own
    year is no news. groups: [(first, last, kind, number)] as in
    panel_years.txt. styles: [[first, last, [body style, ...]], ...]."""
    out, other, joins = [], [], []
    for lo, hi in gens:
        if sum(cars[y] for y in range(lo, hi + 1)) < MIN_CARS:
            continue
        sure, open_, new = [], [], []
        for a, b, kind, number in groups:
            if lo <= a and b <= hi and (n := sum(cars[y] for y in range(a, b + 1))):
                if kind == "joins":
                    new.append(a)
                both = number.startswith("~") and any(len(s) > 1 and x <= b and a <= y for x, y, s in styles)
                if number and a < b and not both:
                    sure.append([a, b, n])
                else:
                    open_.append([a, b])
        out += sure
        other += open_ if sure else []
        joins += [y for y in new if any(y in (a, b + 1) for a, b, _ in sure)]
    return out, other, joins


def mixed_years(by_part: dict[str, dict[int, collections.Counter]], gens: list[list[int]]) -> list[int]:
    """Model years in which both the old and the new body were sold (2012
    Versa, 2000 Tahoe): the generation table leaves such a year out, and the
    cars of that year on the lots name windows of both neighbours."""
    out = []
    for a, b in zip(gens, gens[1:]):
        if b[0] - a[1] != 2:
            continue
        y = a[1] + 1
        for by_year in by_part.values():
            c = by_year.get(y) or {}
            old = sum(n for w, n in c.items() if w and w[0] <= a[1] and w[1] <= y)
            new = sum(n for w, n in c.items() if w and w[0] >= y and (w[1] >= b[0] or w[0] == y == w[1]))
            if old >= 2 and new >= 2:
                out.append(y)
                break
    return out


def _alias(name: str, others) -> bool:
    """Is this only another spelling of a car named beside it? Yards list the
    1500 trucks under the plain name too, and BMWs by series."""
    return any(squash(o) == squash(name) + "1500" for o in others) or bool(re.fullmatch(r"\d Series", name))


def _shared(groups, pages: list[tuple[str, str]], gens: dict) -> dict[tuple[str, str], list]:
    """Per page the hand-checked groups it is a member of. Members are named by
    their own pages only, so a yard's odd spelling never reaches a page."""
    out: dict[tuple[str, str], list] = collections.defaultdict(list)
    for g in groups:
        label = _CATEGORY.get(g.get("cat"))
        if not label:
            continue
        spans: dict[tuple[str, str], list[tuple[int, int]]] = {}
        for page in pages:
            for a in g.get("apps") or []:
                if app_names(a, *page):
                    for lo, hi in gens.get(page) or [(a[2], a[3])]:
                        w = (max(lo, a[2]), min(hi, a[3]))
                        if w[0] <= w[1]:
                            spans.setdefault(page, []).append(w)
        # Neighbouring generations of one member are one run of years.
        for page, ws in spans.items():
            ws = sorted(set(ws))
            runs = [list(ws[0])]
            for lo, hi in ws[1:]:
                if lo <= runs[-1][1] + 2:
                    runs[-1][1] = max(runs[-1][1], hi)
                else:
                    runs.append([lo, hi])
            spans[page] = [tuple(r) for r in runs]
        if len(spans) < 2:
            continue
        for page, own in spans.items():
            others: dict[tuple, list[str]] = {}
            for (mk, md), ws in spans.items():
                line = [o for m, o in spans if m == mk]
                if (mk, md) == page or _alias(md, line) or (mk == page[0] and squash(md) == squash(page[1]) + "1500"):
                    continue
                for w in ws:
                    others.setdefault((mk, *w), []).append(md)
            if not others:
                continue
            for w in own:
                out[page].append([label, 1 if g.get("tier") == "verified" else 0, list(w),
                                  [[mk, sorted(mds), lo, hi] for (mk, lo, hi), mds in sorted(others.items())],
                                  str(g.get("note") or "")])
    order = {c: i for i, c in enumerate(_CATEGORY.values())}
    for page, rows in out.items():
        rows.sort(key=lambda r: (order[r[0]], r[2], -r[1]))
        # A "likely" row does not repeat the cars a sure row already names.
        kept = []
        for r in rows:
            sure = {(mk, md, lo, hi) for k in kept if k[1] and k[0] == r[0] and k[2] == r[2] for mk, mds, lo, hi in k[3] for md in mds}
            if not r[1] and sure:
                left = [[mk, [md for md in mds if not any(s[:2] == (mk, md) and s[2] <= lo and hi <= s[3] for s in sure)], lo, hi] for mk, mds, lo, hi in r[3]]
                r = [*r[:3], [o for o in left if o[1]], r[4]]
            if r[3]:
                kept.append(r)
        out[page] = kept
    return out


def _more(groups, pages: list[tuple[str, str]], shown: dict) -> dict[tuple[str, str], list[str]]:
    """Per page up to four other models the carmakers' part numbers lead to
    (docs/data/oem), those with the most kinds of parts first."""
    by_squash = {(mk.lower(), squash(md, mk)): (mk, md) for mk, md in pages}
    kinds: dict[tuple[str, str], dict] = collections.defaultdict(lambda: collections.defaultdict(set))
    for g in groups:
        members = {by_squash.get((str(a[0]).lower(), squash(a[1], a[0]))) for a in g.get("apps") or []} - {None}
        for m in members:
            for o in members - {m}:
                kinds[m][o].add(g.get("cat"))
    out = {}
    for m, others in kinds.items():
        known = {(mk, md) for r in shown.get(m) or [] for mk, mds, *_ in r[3] for md in mds}
        rows = sorted((-len(c), o) for o, c in others.items() if o not in known)
        out[m] = [f"{mk} {md}" for _, (mk, md) in rows[:4]]
    return out


def build(payload: dict, interchange: dict, landed_index: dict, oem_groups=(), panels=None) -> tuple[dict, dict[str, dict]]:
    """(index, {file name: content}). oem_groups: the part-number groups of
    docs/data/oem, read for `more` only. panels(make, model): the car's groups
    of panel_years.txt, {panel: [(first, last, kind, number), ...]}."""
    fi = {n: i for i, n in enumerate(payload["fields"])}
    # Per parts list: {page part: its window, or None when it names no years}.
    of_list = []
    for rows in payload.get("partSets") or []:
        d: dict[str, set] = {}
        for p in rows:
            label = part_of(p.get("name") or "")
            if label:
                d.setdefault(label, set()).add(years_of(p.get("fits")))
        of_list.append({k: next(iter(v)) if len(v) == 1 else None for k, v in d.items()})
    pages = [(mk, m[0]) for mk, e in (landed_index.get("makes") or {}).items() for m in e.get("models") or []]
    wanted = set(pages)
    cars: dict[tuple, collections.Counter] = collections.defaultdict(collections.Counter)
    found: dict[tuple, dict] = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(collections.Counter)))
    for r in payload.get("vehicles") or []:
        key, y, i = (r[fi["make"]], r[fi["model"]]), r[fi["year"]], r[fi["partSet"]]
        if key not in wanted or not isinstance(y, int):
            continue
        cars[key][y] += 1
        if isinstance(i, int) and 0 <= i < len(of_list):      # -1 = no parts list
            for label, w in of_list[i].items():
                found[key][label][y][w] += 1

    by_name = {}
    for mk, md, spans in interchange.get("modelGenerations") or []:
        by_name.setdefault((mk.lower(), squash(md, mk)), spans)
    gens = {p: by_name.get((p[0].lower(), squash(p[1], p[0]))) or [] for p in pages}
    bodies = collections.defaultdict(list)
    for mk, md, lo, hi, styles in interchange.get("bodyStyles") or []:
        bodies[(mk.lower(), squash(md, mk))].append([lo, hi, [s["b"] for s in styles]])
    shared = _shared(interchange.get("platformGroups") or [], pages, gens)
    more = _more(oem_groups, pages, shared)

    files, index = {}, {}
    for make, e in (landed_index.get("makes") or {}).items():
        out = []
        for row in e.get("models") or []:
            key = (make, row[0])
            spans = gens[key]
            mixed = mixed_years(found[key], spans)
            parts = [[label, ws] for label in PART_NAMES if (ws := windows(found[key].get(label) or {}, spans, mixed))]
            styles = sorted(bodies.get((make.lower(), squash(row[0], make))) or [])
            own = panels(*key) if panels else {}
            sheet = [[label, ws, *([other] if other or joins else []), *([joins] if joins else [])] for label, cat in _PANELS if cat in own
                     for ws, other, joins in [panel_windows(own[cat], cars[key], spans, styles)] if ws]
            lines = sum(len(ws) for _, ws, *_ in parts + sheet)
            if lines < MIN_LINES:
                continue
            on_lots = [[lo, hi, sum(cars[key][y] for y in range(lo, hi + 1))] for lo, hi in spans]
            out.append({"model": row[0], "slug": row[1], "total": sum(cars[key].values()),
                        "gens": [g for g in on_lots if g[2] >= MIN_CARS],
                        **({"mixed": mixed} if mixed else {}),
                        "parts": parts,
                        **({"panels": sheet} if sheet else {}),
                        **({"bodies": styles} if styles else {}),
                        **({"shared": s} if (s := shared.get(key)) else {}),
                        **({"more": o} if (o := more.get(key)) else {}),
                        "lines": lines})
        if out:
            files[f"{e['slug']}.json"] = {"scrapedAt": payload.get("scrapedAt"), "make": make, "slug": e["slug"], "models": out}
            index[make] = {"slug": e["slug"], "models": [[m["model"], m["slug"], m["total"], m["lines"]] for m in out]}
    with_panels = sum(1 for f in files.values() for m in f["models"] if m.get("panels"))
    return {"scrapedAt": payload.get("scrapedAt"), **({"panels": with_panels} if with_panels else {}), "makes": index}, files


def write(out_dir: Path, index: dict, files: dict[str, dict]) -> None:
    """The makes first, so a reader of the new index finds them; files of
    makes without a page go."""
    out_dir.mkdir(parents=True, exist_ok=True)
    for name, d in {**files, "index.json": index}.items():
        (out_dir / name).write_text(json.dumps(d, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    for old in out_dir.glob("*.json"):
        if old.name != "index.json" and old.name not in files:
            old.unlink()
