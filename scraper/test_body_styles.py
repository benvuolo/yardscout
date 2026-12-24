"""Names sold in several body styles (PARTS_GAPS §48): body_styles.txt, its
reader and the key the app reads. Run: python3 scraper/test_body_styles.py"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js

fails = 0


def check(name, ok, detail=""):
    global fails
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"  {detail}"))
    fails += 0 if ok else 1


ROWS = js.BODY_STYLES
sq = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
GENS = {}
for mk, md, wins in js.MODEL_GENERATIONS:
    GENS[(sq(mk), sq(md))] = wins


def styles(mk, md, yr):
    hit = [r for r in ROWS if (r[0], r[1]) == (mk, md) and r[2] <= yr <= r[3]]
    return {s["b"]: s for s in hit[0][4]} if hit else {}


check("223 names and years or more", len(ROWS) >= 223, len(ROWS))
check("every row names two styles or more, each once",
      all(len(r[4]) >= 2 and len({s["b"] for s in r[4]}) == len(r[4]) for r in ROWS),
      [r for r in ROWS if len({s["b"] for s in r[4]}) != len(r[4]) or len(r[4]) < 2])
bad = [r[:4] for r in ROWS if (sq(r[0]), sq(r[1])) not in GENS]
check("every name is one the generation table knows", not bad, bad)
bad = [r[:4] for r in ROWS if not any(lo <= r[2] and r[3] <= hi for lo, hi in GENS.get((sq(r[0]), sq(r[1])), ()))]
check("the years stay inside one generation", not bad, bad)
seen = {}
bad = []
for mk, md, lo, hi, _ in ROWS:
    for y in range(lo, hi + 1):
        if seen.setdefault((mk, sq(md), y), (lo, hi)) != (lo, hi):
            bad.append((mk, md, y))
check("a name has one line per model year", not bad, bad)
VPIC = set(js._BODY_STYLE_BY_VPIC.values())
bad = [(r[:4], s) for r in ROWS for s in r[4] if s.get("vin", s["b"]) not in VPIC]
check("every style has a word the VIN decode uses", not bad, bad)
bad = [r[:4] for r in ROWS if len({s.get("vin", s["b"]) for s in r[4]}) != len(r[4])]
check("no two styles of a line read the same in a decode", not bad, bad)
bad = [(r[:4], s) for r in ROWS for s in r[4] if s.get("doors") and s["b"] != "hatchback"]
check("doors are only noted for hatchbacks", not bad, bad)

lines = [ln for ln in js.BODY_STYLES_FILE.read_text(encoding="utf-8").splitlines() if ln.strip() and not ln.startswith("#")]
bad = []
for ln in lines:
    cells = ln.split(" | ")
    n = len(js._read_body_styles(ln)[0][4])
    if len(re.findall(r"\b[1-9][\d,]* (?:sedan|coupe|hatchback|wagon|convertible)", cells[4])) != n:
        bad.append(ln)
check("every style was seen on a listed car (basis)", not bad, bad)
check("no line twice", len(lines) == len(set(lines)), len(lines))

check("a 2009 Accord is a sedan or a coupe", list(styles("Honda", "Accord", 2009)) == ["sedan", "coupe"])
check("a 2005 Focus also came as a wagon and a hatchback with 3 or 5 doors",
      set(styles("Ford", "Focus", 2005)) == {"sedan", "hatchback", "wagon"} and styles("Ford", "Focus", 2005)["hatchback"]["doors"] == "3/5")
check("a 2010 Focus is a sedan or a coupe", list(styles("Ford", "Focus", 2010)) == ["sedan", "coupe"])
check("a 2003 Sebring coupe is another car", styles("Chrysler", "Sebring", 2003)["coupe"].get("own") == "all")
check("a Yaris hatchback has its own front", styles("Toyota", "Yaris", 2008)["hatchback"].get("own") == "front")
check("an Eclipse coupe reads as a hatchback in the decode", styles("Mitsubishi", "Eclipse", 2003)["coupe"].get("vin") == "hatchback")
check("no line for a 2006 Audi A6 (its sedans read as wagons)", not styles("Audi", "A6", 2006))
check("no line for a one-body car (Camry 2010, F-150)", not styles("Toyota", "Camry", 2010) and not styles("Ford", "F-150", 2010))

for text, why in (("Honda | Accord | 2008-2012 | sedan, coupe", "a cell missing"),
                  ("Honda | Accord | 2008 | sedan, coupe | basis", "one year without a dash"),
                  ("Honda | Accord | 2008-2012 | sedan, targa | basis", "a style we do not know"),
                  ("Honda | Accord | 2008-2012 | sedan, coupe (red) | basis", "a note we do not know")):
    try:
        js._read_body_styles(text)
        check(f"refuses {why}", False, text)
    except ValueError:
        check(f"refuses {why}", True)

p = js.build_interchange_payload(lazy_out={})
check("the payload ships the table", p["bodyStyles"] == [list(r) for r in ROWS])
size = len(json.dumps(p["bodyStyles"], separators=(",", ":")))
check("and it stays small (under 30 KB)", size < 30000, size)

print("ALL PASS" if not fails else f"{fails} FAILED")
sys.exit(1 if fails else 0)
