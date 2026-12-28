#!/usr/bin/env python3
"""Offline tests for tools/store_subscribers.py's Google report handling.
Run:  python3 tools/test_store_subscribers.py"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import store_subscribers as ss

fails = []
def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok: fails.append(name)

csv_text = ("Date,Package Name,Product ID,Country,New Subscriptions,Cancelled Subscriptions,Active Subscriptions\n"
            "2026-11-01,io.yardscout.app,yardscout_pro_monthly,US,0,0,1\n"
            "2026-11-02,io.yardscout.app,yardscout_pro_monthly,US,1,0,2\n"
            "2026-11-02,io.yardscout.app,yardscout_pro_monthly,CA,0,0,1\n")
for label, raw in (("utf-16 with BOM", csv_text.encode("utf-16")), ("utf-8", csv_text.encode("utf-8")),
                   ("utf-16-le no BOM", csv_text.encode("utf-16-le"))):
    n, day = ss.active_from_report(ss.decode_report(raw))
    check(f"{label}: newest date summed across countries", (n, day) == (3, "2026-11-02"), f"{n} {day}")
check("active column is not 'New'/'Cancelled'", ss._col(["New Subscriptions", "Cancelled Subscriptions", "Active Subscriptions"], "active",
      avoid=("cancel", "new")) == "Active Subscriptions")
ex = {"active": 7, "renewOff": 3, "renewOffEnds": ["2027-01-09", "2027-01-14", "2027-01-23"], "exact": True, "asOf": "2026-12-28"}
rep = {"active": 3, "asOf": "2026-12-27", "file": "x.csv", "trial": 1, "trialUpTo": True, "activeInReport": 4}
got = ss.with_exact(rep, ex, 0)
check("the exact count replaces the report's, the trial guess stays beside it",
      got == {**ex, "file": "x.csv", "trial": 1, "trialUpTo": True, "reportActive": 4}, got)
check("a new subscription that was already charged is no trial", ss.with_exact(rep, ex, 1)["trial"] == 0)
check("per day: new, cancelled and active, countries together",
      ss.per_day(csv_text.replace("US,1,0,2", "US,1,2,2")) == [("2026-11-01", 0, 0, 1), ("2026-11-02", 1, 2, 3)], ss.per_day(csv_text))
check("per day: a report with other columns gives nothing", ss.per_day("Date,Installs\n2026-11-01,4\n") == [] and ss.per_day("") == [])
names = ["financial-stats/subscriptions/subscriptions_io.yardscout.app_202610_country.csv",
         "financial-stats/subscriptions/subscriptions_io.yardscout.app_202611_country.csv",
         "financial-stats/subscriptions/subscriptions_com.other.app_202612_country.csv"]
check("newest month for our package", ss.pick_report(names, "io.yardscout.app") == names[1])
check("no report for the package", ss.pick_report(names[2:], "io.yardscout.app") is None)
check("bucket from gs:// URI", ss.bucket_name("gs://pubsite_prod_rev_0123/") == "pubsite_prod_rev_0123")
try:
    ss.active_from_report("Foo,Bar\n1,2\n"); check("unknown columns raise", False)
except ValueError:
    check("unknown columns raise", True)
# Apple: two vendor numbers (the account became YardScout LLC on 2026-11-05)
import datetime as _dt
T = _dt.date(2026, 11, 19)
old = {"2026-11-16": (3, 0), "2026-11-17": (3, 0), "2026-11-18": (2, 0)}
llc = {"2026-11-16": (2, 0), "2026-11-17": (2, 0), "2026-11-18": (2, 1)}
r = ss.apple_combine([old, llc], T)
check("two entities, same newest day: added", (r["active"], r["trial"], r["asOf"]) == (4, 1, "2026-11-18"), str(r))
check("two entities: per-entity counts, no vendor numbers", r.get("entities") == [{"active": 2}, {"active": 2}], str(r))
r = ss.apple_combine([old, {k: v for k, v in llc.items() if k != "2026-11-18"}], T)
check("one entity a day behind: the newest day BOTH have (no double count)", (r["active"], r["asOf"]) == (5, "2026-11-17"), str(r))
r = ss.apple_combine([old, {}], T)
check("second entity with no report counts 0", (r["active"], r["asOf"], r["entities"]) == (2, "2026-11-18", [{"active": 2}, {"active": 0}]), str(r))
r = ss.apple_combine([{"2026-11-18": (2, 0)}, {"2026-11-16": (1, 0)}], T)
check("no shared day: each newest, said so", r["active"] == 3 and r["asOf"] == "2026-11-16" and "different days" in r.get("note", ""), str(r))
r = ss.apple_combine([old], T)
check("one vendor number: as before, no entities key", r == {"active": 2, "trial": 0, "asOf": "2026-11-18"}, str(r))
r = ss.apple_combine([{}, {}], T)
check("no report anywhere: 0 with the note", r["active"] == 0 and r["asOf"] == "2026-11-18" and "none active" in r["note"], str(r))
# Google free trial (billing/free-trial-1130): Play counts trialists as active.
H = "Date,Package Name,Product ID,Country,New Subscriptions,Cancelled Subscriptions,Active Subscriptions\n"
nov = H + "".join(f"2026-11-{d:02d},io.yardscout.app,yardscout_pro_monthly,US,{n},0,{a}\n"
                  for d, n, a in ((22, 5, 9), (23, 1, 10), (24, 0, 10), (28, 2, 12), (29, 1, 13), (30, 3, 16)))
check("new subs in the 7 days up to the report day (Nov 24..30)", ss.new_in_window([nov], "2026-11-30") == 6, ss.new_in_window([nov], "2026-11-30"))
octo = H + "2026-10-29,io.yardscout.app,yardscout_pro_monthly,US,4,0,3\n2026-10-31,io.yardscout.app,yardscout_pro_monthly,US,2,0,5\n"
dec = H + "2026-12-02,io.yardscout.app,yardscout_pro_monthly,US,1,0,6\n"
check("a window across the month boundary reads both reports (Oct 27..Dec 2 = Nov 26..Dec 2 here)",
      ss.new_in_window([octo, nov, dec], "2026-12-02") == 1 + 2 + 1 + 3, ss.new_in_window([octo, nov, dec], "2026-12-02"))
check("new column found, not Cancelled/Active", ss._col(["New Subscriptions", "Cancelled Subscriptions", "Active Subscriptions"], "new",
      avoid=("cancel", "active")) == "New Subscriptions")
g = ss.google_with_trials(16, 6, True)
check("trial offer live: paid = active - new in 7 days; 'up to' that many in a trial",
      g == {"active": 10, "trial": 6, "trialUpTo": True, "activeInReport": 16}, str(g))
check("trial offer live, more new than active: never below 0", ss.google_with_trials(2, 9, True)["active"] == 0)
check("no trial offer on Play: the report's count as before", ss.google_with_trials(16, None, False) == {"active": 16})
g = ss.google_with_trials(16, None, None)
check("could not check Play: the count with a note, nothing subtracted", g["active"] == 16 and "free trial" in g["trialNote"], str(g))
check("reports listed oldest month first", ss.pick_reports(names, "io.yardscout.app") == names[:2])
# Apple trials to paid (2026-12-22): SUBSCRIPTION_EVENT rows.
E = lambda ev, n, kind="Free Trial": {"Event": ev, "Quantity": str(n), "Subscription Offer Type": kind}
F, L = ss.TRIAL_SINCE, ss.dt.date(2026, 12, 20)
r = ss.trial_events({
    "2026-12-07": [E("Start Introductory Offer", 1), E("Start Introductory Offer", 2, "Pay Up Front"), E("Renew", 9, "")],
    "2026-12-12": [E("Start Introductory Price", 1, "")],
    "2026-12-14": [E("Paid Subscription from Introductory Offer", 1), E("Paid Subscription from Introductory Offer", 1, "Pay Up Front"),
                   E("Paid Subscription from Introductory Price", 1, "")],
    "2026-12-19": [E("Start Introductory Offer", 1), E("Billing Retry from Introductory Offer", 1), E("Cancel", 1, "")],
}, F, L)
check("trials: started, started in the last 7 days, paid; the old paid intro is no trial; blank type apart",
      r == {"started": 3, "recent": 1, "paid": 1, "unclear": 1, "from": "2026-12-01", "to": "2026-12-20"}, str(r))
r = ss.trial_events({"2026-12-13": [E("Start Introductory Offer", 1)], "2026-12-14": [E("Start Introductory Offer", 1)]}, F, L)
check("trials: 'recent' is the 7 days up to the last report day", (r["started"], r["recent"]) == (2, 1), str(r))
check("trials: no events is 0, not an error", ss.trial_events({}, F, L)["started"] == 0)
wf = (Path(__file__).resolve().parent.parent / ".github/workflows/store-subscribers.yml").read_text()
check("workflow passes the second vendor number", "ASC_VENDOR_LLC: ${{ secrets.ASC_VENDOR_NUMBER_LLC }}" in wf)
print("\n" + ("ALL PASS" if not fails else f"{len(fails)} FAILURES"))
sys.exit(1 if fails else 0)
