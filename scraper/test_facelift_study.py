#!/usr/bin/env python3
"""Offline test: how oem_fitment/facelift_study.py counts what a facelift
changes (yardscout.io/fits/facelift, PARTS_GAPS §52.1), and the file it wrote.
Run: python3 scraper/test_facelift_study.py"""
import contextlib
import io
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE / "oem_fitment")]
with contextlib.redirect_stdout(io.StringIO()):
    import facelift_study as fs

FAILED = []


def check(name, ok, why=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f" — {why}" if why and not ok else ""))
    if not ok:
        FAILED.append(name)


# 1. One panel in one facelift: a body of 2007-2012 with new lamps in 2010
def says(*spans, slack=0, body=(2007, 2012), s=2010):
    return fs.answer([set(range(a, b + 1)) for a, b in spans], body, s, slack)


check("one number over the whole body: the same", says((2007, 2012)) == "same" and says((2007, 2012), slack=1) == "same")
check("one ends, one starts: new", says((2007, 2009), (2010, 2012)) == "new")
check("a new one beside one that runs on: both", says((2007, 2012), (2010, 2012)) == "some" and says((2007, 2009), (2007, 2012), (2010, 2012)) == "some")
check("one that only ends beside one that runs on: the same", says((2007, 2009), (2007, 2012)) == "same")
check("only one side is listed: not counted", says((2007, 2009)) is None and says((2010, 2012)) is None and says() is None)
check("a Ford number that ends in the facelift year runs across", says((2007, 2010), (2010, 2012)) == "some")
check("... a Toyota one may just end a year late", says((2007, 2010), (2010, 2012), slack=1) == "new" and says((2007, 2009), (2009, 2012), slack=1) == "new")
check("... but not when it knows only the two years around the change", says((2009, 2010), slack=1) is None)
check("numbers of another body do not count", says((2001, 2006), (2010, 2012)) is None and says((2007, 2009), (2013, 2018)) is None)

# 2. One car under several names
P = [None] * (len(fs.NAMES) - 2)
ev = lambda name, a, b, n=5, make="Chevrolet", year=2010: {"make": make, "body": (2007, 2013), "year": year, "names": {name: n}, "panels": [a, b, *P]}  # noqa: E731
one = fs.one_car([ev("Silverado 1500", "new", None, 9), ev("Silverado 2500HD", "new", "same")])
check("names whose answers agree are one car, and fill each other's gaps", len(one) == 1 and one[0]["panels"][:2] == ["new", "same"] and one[0]["names"] == {"Silverado 1500": 9, "Silverado 2500HD": 5})
check("names that contradict each other are two", len(fs.one_car([ev("A", "new", None), ev("B", "same", None)])) == 2)
check("another year, another make: two", len(fs.one_car([ev("A", "new", None), ev("A", "new", None, year=2011), ev("A", "new", None, make="GMC")])) == 3)
check("a facelift no catalog covers is not counted", fs.one_car([ev("A", None, None)]) == [])

# 3. The count and the example cars
cars = fs.one_car([ev("A", "new", "same"), ev("B", "some", "same", make="GMC"), ev("C", "same", None, make="Ram")])
first, second = list(fs.NAMES.values())[:2]
found = fs.study(cars)
check("each panel: changed, both, compared; the steadiest first",
      [p for p in found["parts"] if p[3]] == [[second, 0, 0, 2], [first, 1, 1, 3]] and found["facelifts"] == 3 and found["makes"] == 3, str(found["parts"]))
full = dict(zip(fs.NAMES, ["new", "new", "same", None, "same", None, "same", "same", "same"]))
event = lambda name, n, **kw: {"make": "Ford", "body": (2007, 2013), "year": 2010, "names": {name: n}, "panels": [{**full, **kw}[c] for c in fs.NAMES]}  # noqa: E731
shown = [c[1] for c in fs.study([event("Few", 3), event("Many", 9), event("Door", 5, **{"door-rear": "new"}), event("Rear", 5, grille="same", **{"bumper-front": "same"})])["cars"]]
check("examples: most cars first, a new front, doors that carry over", shown == ["Many", "Few"], str(shown))

# 4. The file the page reads
text = fs.OUT.read_text(encoding="utf-8")
data = json.loads(text[text.index("= {") + 2:text.rindex(";")].replace(",\n]}", "\n]}"))
check("it is there and whole", data["facelifts"] > 250 and sorted(p[0] for p in data["parts"]) == sorted(fs.NAMES.values()) and all(0 <= a + b <= n <= data["facelifts"] for _, a, b, n in data["parts"]))
check("every example names a year inside its body, and each panel once",
      all(lo + 1 < y < hi and len({*new, *both, *same}) == len(new) + len(both) + len(same) >= fs.EXAMPLE_PARTS for _, _, y, (lo, hi), new, both, same in data["cars"]) and len(data["cars"]) > 8)

print()
if FAILED:
    print(f"{len(FAILED)} FAILURE(S): " + "; ".join(FAILED))
    sys.exit(1)
print("all facelift study tests passed")
