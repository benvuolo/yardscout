#!/usr/bin/env python3
"""Google Play: which subscriptions ended, when, and who ended them (2026-12-28).

Read only, run by .github/workflows/play-sub-endings.yml. The daily count
(tools/store_subscribers.py) fell from 7 to 4 on 2026-12-25 and cannot say why.

  1. The sales reports in the Play Console bucket (sales/salesreport_YYYYMM.zip)
     name every order; a renewal is the first order's number with "..0", "..1".
  2. orders.get gives an order's purchase token, subscriptionsv2.get its state:
     when it began and ends, whether it still renews, and how it was cancelled
     (by the customer, by Google after a failed payment, by the developer).

The log is public. This prints COUNTS AND DAYS ONLY: never an order number, a
token, a place, a device, or the words a customer wrote in Google's survey.

Env: PLAY_SA_JSON, PLAY_REPORTS_BUCKET, PLAY_PACKAGE.
Offline test: python3 tools/test_play_sub_endings.py
"""
from __future__ import annotations

import csv
import datetime as dt
import io
import json
import os
import re
import sys
import time
import zipfile
from collections import Counter, defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from store_subscribers import _col, bucket_name, decode_report  # noqa: E402

API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications"


def first_order(number: str) -> tuple[str, int]:
    """("GPA.1-2-3-4", renewals): the order a subscription began with, and which
    renewal this one is (0 = the first order itself)."""
    m = re.match(r"^(.*?)(?:\.\.(\d+))?$", number.strip())
    return m.group(1), int(m.group(2)) + 1 if m.group(2) is not None else 0


def subs_in_report(text: str, package: str) -> set[str]:
    """First order numbers of our subscriptions named in one sales report."""
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows:
        return set()
    fields = list(rows[0].keys())
    num, pkg, kind = _col(fields, "order", "number"), _col(fields, "product", "id"), _col(fields, "product", "type")
    if not num:
        raise ValueError(f"no order number column: {fields[:8]}")
    out = set()
    for r in rows:
        if pkg and (r.get(pkg) or "").strip() not in ("", package):
            continue
        if kind and "subscription" not in (r.get(kind) or "").lower():
            continue
        if (r.get(num) or "").strip():
            out.add(first_order(r[num])[0])
    return out


def day(ts: str | None) -> dt.date | None:
    try:
        return dt.date.fromisoformat((ts or "")[:10])
    except ValueError:
        return None


def facts(sub: dict) -> dict:
    """What counts from one subscriptionsv2 answer: nothing that names a person."""
    items = sub.get("lineItems") or [{}]
    ends = [d for d in (day(i.get("expiryTime")) for i in items) if d]
    offer = " ".join(str((i.get("offerDetails") or {}).get("offerId") or "") for i in items).lower()
    ctx = sub.get("canceledStateContext") or {}
    how, when, reason = "", None, ""
    if "userInitiatedCancellation" in ctx:
        u = ctx["userInitiatedCancellation"] or {}
        how, when = "customer", day(u.get("cancelTime"))
        reason = str((u.get("cancelSurveyResult") or {}).get("reason") or "").replace("CANCEL_SURVEY_REASON_", "")
    elif "systemInitiatedCancellation" in ctx:
        how = "google (payment)"
    elif "developerInitiatedCancellation" in ctx:
        how = "developer"
    elif "replacementCancellation" in ctx:
        how = "replaced"
    return {
        "state": str(sub.get("subscriptionState") or "").replace("SUBSCRIPTION_STATE_", ""),
        "start": day(sub.get("startTime")),
        "end": max(ends) if ends else None,
        "renewals": first_order(str(sub.get("latestOrderId") or ""))[1],
        "trial": "trial" in offer or "free" in offer,
        "renews": any((i.get("autoRenewingPlan") or {}).get("autoRenewEnabled") for i in items),
        "how": how, "when": when, "reason": reason,
        "test": "testPurchase" in sub,
        "acknowledged": str(sub.get("acknowledgementState") or "").endswith("_ACKNOWLEDGED"),
    }


def paid_months(f: dict) -> int:
    """How often it was charged: the free trial's own order costs nothing."""
    return f["renewals"] + (0 if f["trial"] else 1)


# Seen on 2026-12-28: Google's daily report (store_subscribers.py) counts a customer
# as "cancelled", and out of "active", on the day the renewal is switched off; the
# subscription itself runs on to its paid end. A trial shows up here only once it
# was charged: the sales report does not name orders of $0.
def summary(all_facts: list[dict], today: dt.date) -> list[str]:
    real = [f for f in all_facts if not f["test"]]
    live = [f for f in real if f["end"] and f["end"] >= today and f["state"] not in ("EXPIRED", "PENDING")]
    gone = [f for f in real if f not in live]
    say = lambda c: ", ".join(f"{k or 'not said'} {n}" for k, n in sorted(c.items(), key=lambda x: (-x[1], str(x[0]))))
    stage = lambda f: "in the free trial" if paid_months(f) == 0 else f"after {paid_months(f)} paid month{'s' if paid_months(f) > 1 else ''}"
    out = [f"subscriptions looked up: {len(real)} (and {len(all_facts) - len(real)} test purchases left out)",
           f"RUNNING: {len(live)} — {say(Counter(stage(f).replace('after', 'in or after') for f in live))}"]
    off = Counter(str(f["end"]) for f in live if not f["renews"])
    out.append(f"  renewal already switched off: {sum(off.values())}" + (f" (they end: {say(off)})" if off else ""))
    out.append(f"  states: {say(Counter(f['state'] for f in live))}")
    out.append(f"  not acknowledged: {sum(not f['acknowledged'] for f in live)}")
    out.append(f"ENDED: {len(gone)}")
    by_day: dict[str, list[dict]] = defaultdict(list)
    for f in gone:
        by_day[str(f["end"])].append(f)
    for d in sorted(by_day):
        fs = by_day[d]
        out.append(f"  {d}: {len(fs)} — {say(Counter(stage(f) for f in fs))} — ended by: {say(Counter(f['how'] for f in fs))}")
    mine = [f for f in gone + live if f["how"] == "customer"]
    out.append(f"switched off by the customer: {len(mine)}; Google's survey: {say(Counter(f['reason'] or 'no answer' for f in mine)) if mine else '-'}")
    waits = Counter()
    for f in mine:
        if f["when"] and f["start"]:
            n = (f["when"] - f["start"]).days
            waits["on the first day" if n <= 0 else "within 7 days" if n <= 7 else "within a month" if n <= 31 else "later"] += 1
    if waits:
        out.append(f"  switched off: {say(waits)}")
    by_when = lambda key: ", ".join(f"{k} {n}" for k, n in sorted(Counter(str(key(f)) for f in mine).items()))
    if mine:
        out.append(f"  switched off on: {by_when(lambda f: f['when'])}")
        out.append(f"  these began on: {by_when(lambda f: f['start'])}")
        out.append(f"  paid so far: {say(Counter(stage(f) for f in mine))}")
    out.append("all began on: " + ", ".join(f"{k} {n}" for k, n in sorted(Counter(str(f["start"]) for f in real).items())))
    return out


def paid_now(all_facts: list[dict], today: dt.date) -> dict:
    """The exact count for the daily email: everyone who was charged at least once
    and still has Pro, and how many of them switched the renewal off (with their
    last days). Google's own daily report leaves those out of "active"."""
    have = [f for f in all_facts if not f["test"] and f["end"] and f["end"] >= today and paid_months(f) > 0
            and f["state"] in ("ACTIVE", "IN_GRACE_PERIOD", "CANCELED")]
    off = sorted(str(f["end"]) for f in have if f["state"] == "CANCELED")
    return {"active": len(have), "renewOff": len(off), "renewOffEnds": off, "exact": True, "asOf": today.isoformat()}


def look_up(sa: dict, bucket: str, package: str, log=print) -> list[dict]:
    """facts() of every subscription the last six sales reports name. Raises when
    a report or an answer is missing: half a count is worse than none."""
    import jwt       # pip install pyjwt cryptography requests (the workflows do)
    import requests
    from urllib.parse import quote

    def token(scope: str) -> dict:
        now = int(time.time())
        r = requests.post("https://oauth2.googleapis.com/token", timeout=30, data={
            "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
            "assertion": jwt.encode({"iss": sa["client_email"], "scope": scope, "aud": "https://oauth2.googleapis.com/token",
                                     "iat": now, "exp": now + 3600}, sa["private_key"], algorithm="RS256")})
        r.raise_for_status()
        return {"Authorization": f"Bearer {r.json()['access_token']}"}

    H = token("https://www.googleapis.com/auth/devstorage.read_only")
    r = requests.get(f"https://storage.googleapis.com/storage/v1/b/{bucket}/o", headers=H, timeout=30,
                     params={"prefix": "sales/", "fields": "items(name)"})
    if r.status_code != 200:
        raise RuntimeError(f"sales reports: HTTP {r.status_code}")
    names = sorted(i["name"] for i in (r.json().get("items") or []))
    names = [n for n in names if re.search(r"salesreport_\d{6}\.zip$", n)][-6:]
    orders: set[str] = set()
    for n in names:
        b = requests.get(f"https://storage.googleapis.com/storage/v1/b/{bucket}/o/{quote(n, safe='')}", headers=H,
                         params={"alt": "media"}, timeout=60)
        if b.status_code != 200:
            raise RuntimeError(f"{n.rsplit('/', 1)[-1]}: HTTP {b.status_code}")
        got: set[str] = set()
        with zipfile.ZipFile(io.BytesIO(b.content)) as z:
            for f in z.namelist():
                got |= subs_in_report(decode_report(z.read(f)), package)
        log(f"  {n.rsplit('/', 1)[-1]}: {len(got)} subscriptions named")
        orders |= got
    if not orders:
        raise RuntimeError("no subscription orders in the sales reports")

    P = token("https://www.googleapis.com/auth/androidpublisher")
    found, codes = [], Counter()
    for o in sorted(orders):
        r = requests.get(f"{API}/{package}/orders/{quote(o, safe='')}", headers=P, timeout=30)
        codes[f"orders.get {r.status_code}"] += 1
        tok = r.json().get("purchaseToken") if r.status_code == 200 else None
        if not tok:
            continue
        r = requests.get(f"{API}/{package}/purchases/subscriptionsv2/tokens/{quote(tok, safe='')}", headers=P, timeout=30)
        codes[f"subscriptionsv2 {r.status_code}"] += 1
        if r.status_code == 200:
            found.append(facts(r.json()))
        elif r.status_code == 410:      # ended more than 60 days ago: Google no longer keeps it
            continue
    log("  answers: " + ", ".join(f"{k}: {n}" for k, n in sorted(codes.items())))
    if any(k not in ("orders.get 200", "subscriptionsv2 200", "subscriptionsv2 410") for k in codes):
        raise RuntimeError("an order could not be looked up")
    return found


def main() -> int:
    raw = os.environ["PLAY_SA_JSON"].strip()
    sa, _ = json.JSONDecoder().raw_decode(raw[raw.find("{"):])
    found = look_up(sa, bucket_name(os.environ["PLAY_REPORTS_BUCKET"]), os.environ.get("PLAY_PACKAGE", "io.yardscout.app"))
    print("\n".join(summary(found, dt.datetime.now(dt.timezone.utc).date())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
