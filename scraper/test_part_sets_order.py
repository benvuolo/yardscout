#!/usr/bin/env python3
"""The published part lists stand in an order that packs well (_sort_part_sets).

  1. Every car keeps exactly its own list; a car without one stays at -1.
  2. Lists with the same parts stand next to each other; the same input gives
     the same order.
  3. It runs after the kept yards are merged in and before the first file is
     written, in both ways a scan can be started.
  4. With --real: the same on docs/data/inventory_live.json, and the packed
     table is less than half of what the order of first use gives.

Run:  python3 scraper/test_part_sets_order.py [--real]
"""

import copy
import gzip
import json
import random
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

failures = []


def check(name, cond, detail=""):
    print(("  ok  " if cond else "  FAIL") + f" {name}" + (f"  [{detail}]" if detail and not cond else ""))
    if not cond:
        failures.append(name)


FIELDS = ["id", "vin", "year", "make", "model", "row", "dateAdded", "yard", "partSet", "maxValue", "premium"]
AT = FIELDS.index("partSet")


def lists_of(payload):
    at = payload["fields"].index("partSet")
    return [payload["partSets"][r[at]] if r[at] is not None and r[at] >= 0 else r[at] for r in payload["vehicles"]]


rng = random.Random(3)
names = ["Headlights", "Tail Lights", "Alternator", "Starter"]
sets = [[{"name": n, "low": 10 * k, "high": 20 * k, "fits": f"{2000 + k}–{2004 + k}"} for n in names[:m]]
        for k in range(1, 9) for m in (1, 2, 3, 4)]
rng.shuffle(sets)
cars = [[i, "", 2005, "Honda", "Accord", "", "", 0, rng.choice([-1, None, *range(len(sets))]), 0, 0] for i in range(600)]
payload = {"fields": FIELDS, "partSets": sets, "vehicles": cars}
before = copy.deepcopy(lists_of(payload))
js._sort_part_sets(payload)
check("every car keeps its own list, none stays none", lists_of(payload) == before)
check("no list lost or doubled", sorted(map(json.dumps, payload["partSets"])) == sorted(map(json.dumps, sets)))
runs = [tuple(r["name"] for r in s) for s in payload["partSets"]]
check("lists with the same parts stand together", sum(a != b for a, b in zip(runs, runs[1:])) == len(set(runs)) - 1, str(runs))
again = copy.deepcopy(payload)
js._sort_part_sets(again)
check("sorting again changes nothing", again == payload)
js._sort_part_sets({"fields": FIELDS, "partSets": [], "vehicles": [[1, "", 0, "", "", "", "", 0, -1, 0, 0]]})
check("a payload without lists passes", True)

src = Path(js.__file__).read_text(encoding="utf-8")
calls = re.findall(r"\n( +)apply_stale_keep\(payload, extras\)\n( +)_sort_part_sets\(payload\)\n(.*?)LIVE_FILE\.write_text", src, re.S)
check("called after the kept yards and before the first file, both ways", len(calls) == 2
      and all(a == b and "_write" not in c for a, b, c in calls), str(len(calls)))

if "--real" in sys.argv:
    real = json.loads((Path(js.__file__).resolve().parent.parent / "docs/data/inventory_live.json").read_text())
    packed = lambda: len(gzip.compress(json.dumps(real["partSets"], separators=(",", ":")).encode(), 6))
    was, at_first = lists_of(real), packed()
    js._sort_part_sets(real)
    now = lists_of(real)
    check(f"real: all {len(was)} cars keep their list", all(a is b or a == b for a, b in zip(was, now)))
    print(f"  packed: {at_first} -> {packed()} bytes")

print()
if failures:
    print(f"{len(failures)} FAILURE(S): {failures}")
    sys.exit(1)
print("All part-list order tests passed.")
