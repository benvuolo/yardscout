#!/usr/bin/env python3
"""Offline test for tools/play_sub_endings.py. Run: python3 tools/test_play_sub_endings.py"""
import datetime as dt
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import play_sub_endings as pe

fails = []
def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok: fails.append(name)

check("a renewal belongs to its first order", pe.first_order("GPA.1-2-3-4..0") == ("GPA.1-2-3-4", 1) and pe.first_order("GPA.1-2-3-4..11") == ("GPA.1-2-3-4", 12))
check("the first order is itself", pe.first_order("GPA.1-2-3-4") == ("GPA.1-2-3-4", 0))
text = ("Order Number,Order Charged Date,Financial Status,Product ID,Product Type,SKU ID,City of Buyer\n"
        "GPA.1-1,2026-11-25,Charged,io.yardscout.app,subscription,pro,Secretville\n"
        "GPA.1-1..0,2026-12-25,Charged,io.yardscout.app,subscription,pro,Secretville\n"
        "GPA.2-2,2026-11-25,Charged,io.yardscout.app,subscription,pro,Secretville\n"
        "GPA.3-3,2026-11-25,Charged,com.other,subscription,x,Y\n"
        "GPA.4-4,2026-11-25,Charged,io.yardscout.app,inapp,x,Y\n")
check("our subscriptions only, renewals folded", pe.subs_in_report(text, "io.yardscout.app") == {"GPA.1-1", "GPA.2-2"}, pe.subs_in_report(text, "io.yardscout.app"))
check("an empty report names none", pe.subs_in_report("", "io.yardscout.app") == set())

def sub(state, start, end, order, offer="", on=False, ctx=None, **more):
    return {"subscriptionState": "SUBSCRIPTION_STATE_" + state, "startTime": start + "T10:00:00Z", "latestOrderId": order,
            "acknowledgementState": "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED",
            "lineItems": [{"expiryTime": end + "T10:00:00Z", "offerDetails": {"basePlanId": "monthly", **({"offerId": offer} if offer else {})},
                           "autoRenewingPlan": {"autoRenewEnabled": on}}], **({"canceledStateContext": ctx} if ctx else {}), **more}
user = lambda when, reason=None, words="": {"userInitiatedCancellation": {"cancelTime": when + "T09:00:00Z",
        **({"cancelSurveyResult": {"reason": "CANCEL_SURVEY_REASON_" + reason, "reasonUserInput": words}} if reason else {})}}
subs = [
    sub("ACTIVE", "2026-11-18", "2027-01-18", "GPA.9-1..0", on=True),
    sub("ACTIVE", "2026-12-24", "2026-12-31", "GPA.9-2", offer="free-trial", on=True),
    sub("CANCELED", "2026-12-04", "2027-01-11", "GPA.9-3..0", offer="free-trial", ctx=user("2026-12-20")),
    sub("EXPIRED", "2026-12-18", "2026-12-25", "GPA.9-4", offer="free-trial", ctx=user("2026-12-18", "COST_RELATED")),
    sub("EXPIRED", "2026-11-25", "2026-12-25", "GPA.9-5", ctx=user("2026-12-10", "OTHERS", "my own private words")),
    sub("EXPIRED", "2026-10-25", "2026-12-25", "GPA.9-6..0", ctx={"systemInitiatedCancellation": {}}),
    sub("EXPIRED", "2026-10-01", "2026-10-02", "GPA.9-7", testPurchase={}),
]
out = "\n".join(pe.summary([pe.facts(s) for s in subs], dt.date(2026, 12, 28)))
print(out)
check("running and ended are told apart, test purchases left out", "looked up: 6 (and 1 test" in out and "RUNNING: 3" in out and "ENDED: 3" in out)
check("renewal already off, with its day", "renewal already switched off: 1 (they end: 2027-01-11 1)" in out)
check("one day's endings, by stage and by who ended them",
      "2026-12-25: 3 — after 1 paid month 1, after 2 paid months 1, in the free trial 1 — ended by: customer 2, google (payment) 1" in out)
check("the survey is counted by category", "switched off by the customer: 3; Google's survey: COST_RELATED 1, OTHERS 1, no answer 1" in out)
check("the days renewals were switched off", "switched off on: 2026-12-10 1, 2026-12-18 1, 2026-12-20 1" in out and "these began on: 2026-11-25 1, 2026-12-04 1, 2026-12-18 1" in out)
check("a trial's first paid renewal is one paid month", pe.paid_months(pe.facts(subs[2])) == 1 and pe.paid_months(pe.facts(subs[1])) == 0)
check("no order number and no customer's words in the log", "GPA" not in out and "private" not in out)
now = pe.paid_now([pe.facts(x) for x in subs + [sub("ON_HOLD", "2026-10-05", "2027-01-05", "GPA.9-8..0")]], dt.date(2026, 12, 28))
check("paid now: charged at least once and still has Pro; a trial, an ended one and a failed payment are not in it",
      now == {"active": 2, "renewOff": 1, "renewOffEnds": ["2027-01-11"], "exact": True, "asOf": "2026-12-28"}, now)
src = (Path(__file__).resolve().parent / "play_sub_endings.py").read_text(encoding="utf-8")
check("the tool only reads", "requests.post(" in src and src.count("requests.post(") == 1 and "requests.delete" not in src and ":cancel" not in src and ":refund" not in src)
print("\nALL PASS" if not fails else f"\n{len(fails)} FAILED"); sys.exit(1 if fails else 0)
