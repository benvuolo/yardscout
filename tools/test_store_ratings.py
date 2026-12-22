#!/usr/bin/env python3
"""Offline tests for tools/store_ratings.py: the parsing, the counts, and
that no review text, title or name can reach the output.
Run:  python3 tools/test_store_ratings.py"""
import re
import datetime as dt
import io
import json
import sys
from contextlib import redirect_stdout
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import store_ratings as sr

fails = []
def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok: fails.append(name)

# star counts
c = sr.star_counts([5, 5, 4, 1, 0, 6, "x"])
check("star counts: only 1-5 counted, average to 2 dp",
      c == {"n": 4, "avg": 3.75, "byStar": {"5": 2, "4": 1, "3": 0, "2": 0, "1": 1}}, str(c))
check("star counts: none gives n 0 and no average", sr.star_counts([]) == {"n": 0, "avg": None,
      "byStar": {"5": 0, "4": 0, "3": 0, "2": 0, "1": 0}})
check("stars text lists only stars that occur", sr.stars_text(c) == "4 (average 3.75: 5★ 2, 4★ 1, 1★ 1)",
      sr.stars_text(c))
check("stars text for none", sr.stars_text(sr.star_counts([])) == "0")

# Apple public lookup
look = {"resultCount": 1, "results": [{"trackName": "YardScout", "averageUserRating": 4.2, "userRatingCount": 5,
        "averageUserRatingForCurrentVersion": 4.2, "userRatingCountForCurrentVersion": 5, "version": "1.13.5",
        "description": "SECRET-ISH TEXT", "sellerName": "Someone"}]}
s = sr.apple_lookup_summary(look)
check("lookup: averages, counts and version only",
      s == {"avg": 4.2, "count": 5, "avgCurrent": 4.2, "countCurrent": 5, "version": "1.13.5"}, str(s))
check("lookup: no app is an error, not a crash", "error" in sr.apple_lookup_summary({"resultCount": 0, "results": []}))

# Apple written reviews
now = dt.datetime(2026, 12, 13, 23, 0, tzinfo=dt.timezone.utc)
items = [
    {"attributes": {"rating": 5, "createdDate": "2026-12-10T08:00:00-08:00", "title": "T1", "body": "B1", "reviewerNickname": "N1"}},
    {"attributes": {"rating": 3, "createdDate": "2026-11-01T08:00:00Z", "title": "T2", "body": "B2", "reviewerNickname": "N2"}},
    {"attributes": {"rating": 4, "createdDate": "not a date"}},
    {"attributes": {"title": "no rating"}},
]
w = sr.apple_written_summary(items, now)
check("written: all reviews by star, unparsable dates still counted in all",
      w["all"]["n"] == 3 and w["all"]["byStar"]["5"] == 1 and w["all"]["byStar"]["3"] == 1 and w["all"]["byStar"]["4"] == 1,
      json.dumps(w))
check("written: last 30 days by date", w["last30d"]["n"] == 1 and w["last30d"]["byStar"]["5"] == 1, json.dumps(w))
check("written: no text, title or nickname in the summary",
      not any(t in json.dumps(w) for t in ("T1", "B1", "N1", "T2", "B2", "N2")), json.dumps(w))

# Play report picking and parsing
names = ["stats/ratings/ratings_io.yardscout.app_202611_overview.csv",
         "stats/ratings/ratings_io.yardscout.app_202612_overview.csv",
         "stats/ratings/ratings_io.yardscout.app_202612_country.csv",
         "stats/ratings/ratings_com.other.app_202701_overview.csv"]
check("newest overview report for our package", sr.pick_ratings_report(names, "io.yardscout.app") == names[1])
check("no overview report", sr.pick_ratings_report(names[2:], "io.yardscout.app") is None)
rep = ("Date,Package Name,Daily Average Rating,Total Average Rating\n"
       "2026-12-01,io.yardscout.app,NA,4.40\n"
       "2026-12-11,io.yardscout.app,5.00,4.52\n"
       "2026-12-12,io.yardscout.app,NA,4.52\n")
for label, raw in (("utf-16 with BOM", rep.encode("utf-16")), ("utf-8", rep.encode("utf-8")),
                   ("utf-16-le no BOM", rep.encode("utf-16-le"))):
    o = sr.play_overview_latest(sr.decode_report(raw))
    check(f"{label}: newest day, all-time average, NA day average is none",
          o == {"asOf": "2026-12-12", "totalAvg": 4.52, "dailyAvg": None}, str(o))
import gzip
check("gzip report decoded", sr.play_overview_latest(sr.decode_report(gzip.compress(rep.encode("utf-16"))))["asOf"] == "2026-12-12")
try:
    sr.play_overview_latest("Date,Package Name\n2026-12-12,io.yardscout.app\n")
    check("report without the average column raises", False)
except ValueError:
    check("report without the average column raises", True)
try:
    sr.play_overview_latest("Date,Package Name,Daily Average Rating,Total Average Rating\n2026-12-12,io.yardscout.app,NA,NA\n")
    check("report with no average yet raises", False)
except ValueError:
    check("report with no average yet raises", True)

# Play reviews
rv = [{"reviewId": "r1", "authorName": "Person One", "comments": [
          {"userComment": {"text": "great app", "starRating": 5}}, {"developerComment": {"text": "thanks"}}]},
      {"reviewId": "r2", "authorName": "Person Two", "comments": [{"userComment": {"text": "meh", "starRating": 2}}]},
      {"reviewId": "r3", "comments": []}]
p = sr.play_reviews_summary(rv)
check("play reviews by star", p["n"] == 2 and p["byStar"]["5"] == 1 and p["byStar"]["2"] == 1 and p["avg"] == 3.5, str(p))
check("play reviews: no text or author in the summary",
      not any(t in json.dumps(p) for t in ("great app", "meh", "Person", "thanks", "r1")), json.dumps(p))

# main: the printed output never carries text from the stores
orig_pub, orig_w = sr.apple_public, sr.apple_written
sr.apple_public = lambda app_id: sr.apple_lookup_summary(look)
sr.apple_written = lambda *a: sr.apple_written_summary(items, now)
buf = io.StringIO()
with redirect_stdout(buf):
    res_key = sr.run_apple({"ASC_KEY_ID": "k", "ASC_ISSUER_ID": "i", "ASC_P8": "p"})
    res_nokey = sr.run_apple({})
out = buf.getvalue()
check("apple run prints the public average and, with a key, the written counts",
      "average 4.2 from 5 ratings" in out and "written reviews, all storefronts: 3 (average 4.0" in out
      and res_key["written"]["all"]["n"] == 3, out)
check("apple run without a key skips the written reviews",
      "skipped (no App Store Connect key" in out and "written" not in res_nokey, out)
buf = io.StringIO()
with redirect_stdout(buf):
    code = sr.main(["store_ratings.py", "apple"])
out_main = buf.getvalue()
sr.apple_public, sr.apple_written = orig_pub, orig_w
check("main apple: exit 0 and a final RATINGS line in JSON",
      code == 0 and json.loads(out_main.strip().splitlines()[-1][len("RATINGS "):])["apple"]["public"]["count"] == 5,
      out_main)
check("apple runs: no store text printed",
      not any(re.search(rf"\b{t}\b", out + out_main) for t in ("SECRET-ISH", "Someone", "T1", "B1", "N1", "YardScout")), out + out_main)
buf = io.StringIO()
with redirect_stdout(buf):
    code = sr.main(["store_ratings.py"])
check("wrong arguments exit 2 with the usage", code == 2 and "store_ratings.py apple" in buf.getvalue())
buf = io.StringIO()
with redirect_stdout(buf):
    res = sr.run_google({})
check("google without a service account is skipped, not a crash", "error" in res and "skipped" in buf.getvalue())

# workflows wire it with counts only
root = Path(__file__).resolve().parent.parent
asc = (root / ".github/workflows/asc-status.yml").read_text()
play = (root / ".github/workflows/play-status.yml").read_text()
check("asc-status runs the apple ratings", "python3 tools/store_ratings.py apple" in asc)
check("play-status runs the google ratings with the reports bucket",
      "python3 tools/store_ratings.py google" in play and "PLAY_REPORTS_BUCKET" in play and "pyjwt" in play)

print("\n" + ("ALL PASS" if not fails else f"{len(fails)} FAILURES"))
sys.exit(1 if fails else 0)
