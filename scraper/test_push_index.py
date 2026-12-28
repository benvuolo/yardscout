#!/usr/bin/env python3
"""The id/VIN index a scan sends to the API (push_inventory.py): every car is
found under its id and its VIN, as gzip blocks and as text, and the text is
searchable the way the Worker's database does it (backend/src/inventory.js
indexEntry). Run: python3 scraper/test_push_index.py"""
import gzip
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import push_inventory as pi  # noqa: E402

fails = []


def check(name, ok, got=None):
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"  {got}"))
    if not ok:
        fails.append(name)


FIELDS = ["id", "vin", "year", "make", "model", "row", "dateAdded", "yard", "partSet", "maxValue", "premium"]
ODD = "eichelbergers-springgrove-70092 3.0-good 6spd-good 4dr 260k black no damage 10/15/25"
ROWS = [
    ["harrys-1a", "", 2004, "Ford", "Ranger", "1", "2026-12-01", 0, 0, 10, 0],
    [7878997, "4T1BE32K05U512345", 2005, "Toyota", "Camry", "2", "2026-12-01", 0, 0, 10, 0],
    ["x-2", "1ftsw21p05ea12345", 2005, "Ford", "F-250", "3", "2026-12-01", 1, 0, 10, 0],
    [ODD, "", 2001, "BMW", "330i", "4", "2026-12-01", 1, 0, 10, 0],
    ["old-1", "B53554", 1965, "Ford", "Mustang", "5", "2026-12-01", 0, 0, 10, 0],       # a short VIN only one car has
    ["old-2", "UNKNOWN", 1970, "Ford", "F-100", "6", "2026-12-01", 0, 0, 10, 0],         # two cars have it: names neither
    ["old-3", "UNKNOWN", 1971, "Dodge", "Dart", "7", "2026-12-01", 1, 0, 10, 0],
    ["old-4", "old-1", 1972, "Dodge", "Dart", "8", "2026-12-01", 1, 0, 10, 0],           # a "VIN" that is another car's id
]
DATA = {"schemaVersion": 2, "scrapedAt": "2026-12-28T04:00:00Z", "fields": FIELDS, "yardFields": ["location"],
        "yards": [["Harrys - Hazle", "Hazle", "PA", 41, -76], ["Other - Town", "Town", "ST", 40, -75]],
        "vehicles": ROWS, "vpic": {}, "partSets": [[]]}
WANT = {"harrys-1a": [0, "harrys-1a"], "7878997": [0, 7878997], "4T1BE32K05U512345": [0, 7878997], "x-2": [1, "x-2"],
        "1FTSW21P05EA12345": [1, "x-2"], ODD: [1, ODD], "B53554": [0, "old-1"], "old-1": [0, "old-1"],
        "UNKNOWN": None, "old-2": [0, "old-2"], "OLD-1": [1, "old-4"], "nothere": None}


def in_text(shards, token):
    """substr(body, instr(body, needle), n), then the value behind the needle."""
    got = shards.get(f"vindex/{pi.vindex_bucket(token)}/text")
    needle = json.dumps(token) + ":"
    at = got[0].decode().find(needle) if got else -1
    return json.JSONDecoder().raw_decode(got[0].decode()[at + len(needle):][:200])[0] if at >= 0 else None


directory, shards = pi.build_shards(DATA)
gz = {t: json.loads(gzip.decompress(shards[f"vindex/{pi.vindex_bucket(t)}/all"][0])).get(t)
      if f"vindex/{pi.vindex_bucket(t)}/all" in shards else None for t in WANT}
check("gzip blocks: every key names its car", gz == WANT, gz)
check("a directory with gzip blocks says nothing about text", "vindexText" not in directory)
before = {k: v[1] for k, v in shards.items()}
check("the index goes out as text", pi.text_index(directory, shards) is True and directory.get("vindexText") == 1)
check("no gzip index block left, the other blocks untouched",
      not any(k.startswith("vindex/") and not k.endswith("/text") for k in shards)
      and {k: v[1] for k, v in shards.items() if not k.startswith("vindex/")} == {k: v for k, v in before.items() if not k.startswith("vindex/")})
check("the same content hash either way", all(shards[k.replace("/all", "/text")][1] == v for k, v in before.items() if k.startswith("vindex/")))
text = {t: in_text(shards, t) for t in WANT}
check("text: every key names its car", text == WANT, text)

# A block too big for one database value stays gzipped, all of them.
directory, shards = pi.build_shards(DATA)
big = pi.canonical({f"k{i}": [0, "x" * 80] for i in range(20000)})
shards["vindex/1/all"] = (gzip.compress(big), "0" * 64)
check("a block over the limit: the index stays gzipped", pi.text_index(directory, shards) is False
      and "vindexText" not in directory and not any(k.endswith("/text") for k in shards))

print("\nFAILED" if fails else "\nALL PASS")
sys.exit(1 if fails else 0)
