#!/usr/bin/env python3
"""Pick Your Part check, run by hand from .github/workflows/pyp-probe.yml: the
live reader (junkyard_scraper.fetch_pyp_inventory) for the yards named, beside
what we publish now for the same yards.

Per yard: cars read, cars published, ids in both, share with a VIN, row, date
and photo, and how often a date is newer than the one before it (the reader
counts on newest first). Over all: how many of the cars in both differ in VIN,
make, model, row, date, photo or color, with the commonest differences.
Publishes and commits nothing. The lists it reads are kept in the history DB,
so the next scan starts from them.

    python3 scraper/_probe_pyp.py 1263,1265     (store codes)
    python3 scraper/_probe_pyp.py all
"""
from __future__ import annotations

import collections
import html
import json
import math
import re
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIELDS = ("vin", "make", "model", "row", "date", "photo", "color")


def published() -> tuple[dict, dict]:
    """({id: {yard, vin, make, ...}}, {yard: (lat, lng)}) from docs/data."""
    inv = json.loads((js.DATA_DIR / "inventory_live.json").read_text())
    extras = json.loads((js.DATA_DIR / "vehicle_extras.json").read_text())["extras"]
    f = {n: i for i, n in enumerate(inv["fields"])}
    yards = inv["yards"]
    cars = {}
    for r in inv["vehicles"]:
        y = yards[r[f["yard"]]][0]
        if not y.startswith("Pick Your Part - "):
            continue
        x = extras.get(str(r[f["id"]])) or ["", ""]
        cars[str(r[f["id"]])] = {"yard": y, "vin": r[f["vin"]], "make": r[f["make"]], "model": r[f["model"]],
                                 "row": r[f["row"]], "date": r[f["dateAdded"]], "photo": x[0], "color": x[1]}
    at = {n: i for i, n in enumerate(inv["yardFields"])}
    pins = {y[0]: (y[at["lat"]], y[at["lng"]]) for y in yards if y[0].startswith("Pick Your Part - ")}
    return cars, pins


def km(a, b) -> float:
    dlat, dlng = math.radians(b[0] - a[0]), math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dlng / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def as_published(v: dict) -> dict:
    """A read car in the published spelling (the first steps of enrich_vehicles)."""
    make = js.normalize_make(v["make"], model=v["model"], vin=v["vin"], year=v["year"])
    return {"vin": v["vin"], "make": make, "model": js.normalize_model(v["model"], make), "row": v["row"],
            "date": js._sanitize_date_added(v["dateAdded"]), "photo": v["_photo"], "color": v["_color"]}


def main() -> int:
    which = (sys.argv[1] if len(sys.argv) > 1 else "").strip().lower()
    only = None if which == "all" else set(re.findall(r"\d{4}", which))
    if only is not None and not only:
        print("name store codes, or all")
        return 2
    # What each card offers beyond what the reader keeps.
    more = {"cards": 0, "sub": collections.Counter(), "shots": collections.Counter(), "kinds": collections.Counter()}
    parse, lock = js._pyp_page_cars, threading.Lock()

    def counted(text, code):
        for m in js._PYP_CARD_RE.finditer(text or ""):
            try:
                d = json.loads(html.unescape(m.group(1)))
            except ValueError:
                continue
            shots = [str(u) for u in d.get("images") or []]
            with lock:
                more["cards"] += 1
                if d.get("subModel"):
                    more["sub"][str(d["subModel"])] += 1
                more["shots"][len(shots)] += 1
                more["kinds"].update({re.sub(r"_?\d+", "", u.split("?")[0].rsplit("/", 1)[-1]) for u in shots})
        return parse(text, code)
    js._pyp_page_cars = counted

    t0 = time.time()
    cars = js.fetch_pyp_inventory(only=only)
    old, pins = published()
    print(f"\n{len(cars)} cars in {time.time() - t0:.0f} s; {js._PYP_STOP['asked']} pages with {more['cards']} cards")
    by: dict[str, list[dict]] = collections.defaultdict(list)
    for v in cars:
        by[v["_location"]].append(v)
    pub: dict[str, list[str]] = collections.defaultdict(list)
    for i, v in old.items():
        pub[v["yard"]].append(i)
    print(f"{'yard':38s} {'read':>5} {'publ.':>5} {'both':>5} {'VIN%':>5} {'row%':>5} {'date%':>5} {'pic%':>5} "
          f"{'newest':>10} {'oldest':>10} {'newer':>5}  pin moved")
    for loc in sorted(set(by) | (set(pub) if only is None else set())):
        rows = by.get(loc, [])
        ids = {v["id"] for v in rows}
        dates = [v["dateAdded"] for v in rows if v["dateAdded"]]
        share = [sum(1 for v in rows if v.get(k)) / max(1, len(rows)) for k in ("vin", "row", "dateAdded", "_photo")]
        ups = sum(1 for a, b in zip(dates, dates[1:]) if b > a)
        moved = f"{km(pins[loc], (rows[0]['_lat'], rows[0]['_lng'])):.1f} km" if rows and loc in pins else "-"
        print(f"{loc[17:]:38s} {len(rows):>5} {len(pub[loc]):>5} {sum(1 for i in pub[loc] if i in ids):>5} "
              + " ".join(f"{x:>5.0%}" for x in share)
              + f" {max(dates, default='-'):>10} {min(dates, default='-'):>10} {ups:>5}  {moved}")
    both = [(old[v["id"]], as_published(v)) for v in cars if v["id"] in old]
    print(f"\n{len(both)} cars are in both; differences:")
    for k in FIELDS:
        diff = [(str(a[k]), str(b[k])) for a, b in both if str(a[k]) != str(b[k])]
        kinds = collections.Counter("now empty" if a and not b else "new" if b and not a else "changed"
                                    for a, b in diff)
        print(f"  {k}: {len(diff)} {dict(kinds)}")
        for (a, b), n in collections.Counter(diff).most_common(12 if k in ("make", "model", "row", "color") else 4):
            print(f"      {n:>5}  {a!r} -> {b!r}")
    n = max(1, more["cards"])
    print(f"\non the {more['cards']} cards: subModel on {sum(more['sub'].values()) / n:.0%}, "
          f"e.g. {more['sub'].most_common(12)}")
    print(f"  photos per car: {sorted(more['shots'].items())}")
    print(f"  photo kinds: {more['kinds'].most_common(20)}")
    return 0 if cars else 1


if __name__ == "__main__":
    sys.exit(main())
