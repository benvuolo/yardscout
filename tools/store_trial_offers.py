#!/usr/bin/env python3
"""Set up the 7-day free trial on YardScout Pro in both stores (owner,
2026-11-30: "yes set up the trial"). Run by .github/workflows/store-trial-offers.yml
(workflow_dispatch only). DRY RUN by default: it reads, prints the plan and
changes nothing. --apply makes the changes, then reads them back.

App Store (App Store Connect API, v1):
  the Pro subscription (yardscout_pro_monthly) gets an introductory offer
  FREE_TRIAL, ONE_WEEK, numberOfPeriods 1, in every territory the
  subscription is sold in (POST /v1/subscriptionIntroductoryOffers, one per
  territory). A territory that already has a current FREE_TRIAL ONE_WEEK
  offer is left alone; one with a different current intro offer is reported
  and left alone (never replaced). Apple applies it only to people eligible
  for it (once per Apple ID per subscription group), with the payment method
  on file; no app change is needed for StoreKit to apply it.
  Key: ASC_KEY_ID / ASC_ISSUER_ID / ASC_P8, the release key (App Manager,
  RELEASING.md). That key already set the subscription's price and
  availability on 2026-11-13 (appstore-add-territory.yml), the same
  permission area. The Sales-role key (ASC_SALES_*) cannot write and is not
  used here. A 403 on the POST means the key's role cannot manage
  subscription pricing: the owner then needs an App Manager or Admin key.

Google Play (Android Publisher API, monetization.subscriptions.basePlans.offers):
  on the Pro base plan, an offer "free-trial-7d": one free phase of P1W
  (7 days), for new customers only (acquisitionRule scope thisSubscription:
  Play shows it only to people who never had this subscription), in every
  region the base plan is sold to new subscribers (and Play's future regions
  if the base plan has those), tagged "free-trial"; created (DRAFT), then
  activated. An existing offer with that id is activated if it is not
  active, else left alone; another ACTIVE offer with a free first phase
  counts as already done. P1W, not P7D: the 1.13.3 app reads "P1W" as
  "1 week"; 1.13.4 reads both (--play-duration P7D if Play refuses P1W).
  Key: PLAY_SERVICE_ACCOUNT_JSON (the release service account). It already
  edits the Pro subscription through this API (play-subscription-listing.yml,
  2026-11-19). A 403 means it lacks the Play Console permission to manage
  the app's products and subscriptions (Users and permissions).

Idempotent: a second run finds everything in place and changes nothing.
Never prints a secret (only ids, territory codes, states and HTTP codes).

  python3 tools/store_trial_offers.py                     # both stores, dry run
  python3 tools/store_trial_offers.py --store google --apply
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys
import time

ASC = "https://api.appstoreconnect.apple.com"
PLAY = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications"
APP_ID = os.environ.get("ASC_APP_ID", "6817126581")
PRODUCT_ID = os.environ.get("PRO_PRODUCT_ID", "yardscout_pro_monthly")
PACKAGE = os.environ.get("PLAY_PACKAGE", "io.yardscout.app")
OFFER_ID = os.environ.get("PLAY_TRIAL_OFFER_ID", "free-trial-7d")
APPLE_DURATION = "ONE_WEEK"
TRIAL_TAG = "free-trial"


# ======================================================================= pure
def apple_plan(territories: list[str], offers: list[dict], today: str) -> dict:
    """What to do per territory. offers: [{territory, offerMode, duration,
    startDate, endDate}] as App Store Connect lists them. Returns
    {create: [...], exists: [...], other: {terr: "MODE DURATION"}}."""
    current: dict[str, list[dict]] = {}
    for o in offers:
        end = o.get("endDate")
        if end and end < today:
            continue   # an offer that has ended does not count
        current.setdefault(o.get("territory") or "?", []).append(o)
    plan = {"create": [], "exists": [], "other": {}}
    for t in sorted(set(territories)):
        cur = current.get(t, [])
        if any(o.get("offerMode") == "FREE_TRIAL" and o.get("duration") == APPLE_DURATION for o in cur):
            plan["exists"].append(t)
        elif cur:
            plan["other"][t] = ", ".join(f"{o.get('offerMode')} {o.get('duration')}" for o in cur)
        else:
            plan["create"].append(t)
    return plan


def apple_offer_body(subscription_id: str, territory: str) -> dict:
    return {"data": {"type": "subscriptionIntroductoryOffers",
                     "attributes": {"duration": APPLE_DURATION, "offerMode": "FREE_TRIAL", "numberOfPeriods": 1},
                     "relationships": {"subscription": {"data": {"type": "subscriptions", "id": subscription_id}},
                                       "territory": {"data": {"type": "territories", "id": territory}}}}}


def play_pick_base_plan(sub: dict, wanted: str | None) -> dict | None:
    """The Pro base plan: the one named, else the single ACTIVE auto-renewing one."""
    plans = sub.get("basePlans") or []
    if wanted:
        return next((b for b in plans if b.get("basePlanId") == wanted), None)
    auto = [b for b in plans if "autoRenewingBasePlanType" in b and b.get("state") == "ACTIVE"]
    return auto[0] if len(auto) == 1 else None


def play_regions(base_plan: dict) -> list[str]:
    """Regions the base plan sells to new subscribers."""
    out = []
    for c in base_plan.get("regionalConfigs") or []:
        if c.get("regionCode") and c.get("newSubscriberAvailability", True) is not False:
            out.append(c["regionCode"])
    return sorted(set(out))


def play_offer_is_free_trial(offer: dict) -> bool:
    phases = offer.get("phases") or []
    return bool(phases) and bool(phases[0].get("regionalConfigs")) and all("free" in c for c in phases[0]["regionalConfigs"])


def play_plan(offers: list[dict]) -> dict:
    """{action: create|activate|none, detail} for the trial offer on this base plan."""
    mine = next((o for o in offers if o.get("offerId") == OFFER_ID), None)
    if mine:
        if mine.get("state") == "ACTIVE":
            return {"action": "none", "detail": f"offer {OFFER_ID} exists and is ACTIVE"}
        return {"action": "activate", "detail": f"offer {OFFER_ID} exists, state {mine.get('state')}"}
    other = next((o for o in offers if o.get("state") == "ACTIVE" and play_offer_is_free_trial(o)), None)
    if other:
        return {"action": "none", "detail": f"another ACTIVE free-trial offer exists: {other.get('offerId')}"}
    return {"action": "create", "detail": f"no offer {OFFER_ID}"}


def play_offer_body(base_plan: dict, product_id: str, duration: str) -> dict:
    regions = play_regions(base_plan)
    other = "otherRegionsConfig" in base_plan
    phase = {"recurrenceCount": 1, "duration": duration,
             "regionalConfigs": [{"regionCode": r, "free": {}} for r in regions]}
    if other:
        phase["otherRegionsConfig"] = {"free": {}}
    body = {
        "packageName": PACKAGE, "productId": product_id, "basePlanId": base_plan["basePlanId"], "offerId": OFFER_ID,
        "phases": [phase],
        # New customers only: Play lists the offer only to someone who never
        # had this subscription (once per person, Play's own eligibility).
        "targeting": {"acquisitionRule": {"scope": {"thisSubscription": {}}}},
        "regionalConfigs": [{"regionCode": r, "newSubscriberAvailability": True} for r in regions],
        "offerTags": [{"tag": TRIAL_TAG}],
    }
    if other:
        body["otherRegionsConfig"] = {"otherRegionsNewSubscriberAvailability": True}
    return body


def drop_region(body: dict, code: str) -> bool:
    """Remove one region from a Play offer body (its availability and every
    phase's prices); pure. True when something was removed."""
    before = len(body.get("regionalConfigs") or [])
    body["regionalConfigs"] = [c for c in body.get("regionalConfigs") or [] if c.get("regionCode") != code]
    for ph in body.get("phases") or []:
        ph["regionalConfigs"] = [c for c in ph.get("regionalConfigs") or [] if c.get("regionCode") != code]
    return len(body["regionalConfigs"]) < before


def latest_regions_version(error_text: str) -> str | None:
    """Play names the latest regions version in some 400s ("versionId=2025/03")."""
    m = re.search(r"versionId=(\d{4}/\d{2})", error_text or "")
    return m.group(1) if m else None


# ======================================================================= I/O
def _err(r) -> str:
    try:
        j = r.json()
        if "errors" in j:
            return "; ".join(f"{e.get('code')}: {e.get('detail')}" for e in j["errors"])[:400]
        if "error" in j:
            return str(j["error"].get("message") or j["error"])[:400]
    except Exception:
        pass
    return (r.text or "")[:300]


def apple(apply: bool) -> bool:
    import jwt
    import requests
    for k in ("ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_P8"):
        if not os.environ.get(k):
            print(f"APPLE: {k} is not set; skipped")
            return False
    key = os.environ["ASC_P8"].strip().replace("\\n", "\n")

    def H():
        t = jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": int(time.time()), "exp": int(time.time()) + 600,
                        "aud": "appstoreconnect-v1"}, key, algorithm="ES256",
                       headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})
        return {"Authorization": f"Bearer {t}", "Content-Type": "application/json"}

    def pages(url, params=None):
        out, inc = [], []
        while url:
            r = requests.get(url, headers=H(), params=params, timeout=60)
            params = None
            if r.status_code != 200:
                return None, None, f"HTTP {r.status_code} {_err(r)}"
            j = r.json()
            d = j.get("data", [])
            out += d if isinstance(d, list) else [d]
            inc += j.get("included", [])
            url = (j.get("links") or {}).get("next")
        return out, inc, None

    _, inc, e = pages(f"{ASC}/v1/apps/{APP_ID}/subscriptionGroups", {"include": "subscriptions", "limit": 50})
    if e:
        print("APPLE: reading subscriptions:", e)
        return False
    sub = next((i for i in inc if i.get("type") == "subscriptions" and (i.get("attributes") or {}).get("productId") == PRODUCT_ID), None)
    if not sub:
        print(f"APPLE: no subscription {PRODUCT_ID}")
        return False
    sid = sub["id"]
    print(f"APPLE: subscription {PRODUCT_ID} ({sid}) state={(sub.get('attributes') or {}).get('state')}")
    av, _, e = pages(f"{ASC}/v1/subscriptions/{sid}/subscriptionAvailability")
    if e or not av:
        print("APPLE: reading where it is sold:", e or "no availability record")
        return False
    tl, _, e = pages(f"{ASC}/v1/subscriptionAvailabilities/{av[0]['id']}/availableTerritories", {"limit": 200})
    if e:
        print("APPLE: reading territories:", e)
        return False
    territories = sorted(t["id"] for t in tl)
    print(f"APPLE: sold in {len(territories)} territories: {','.join(territories)}")

    def current_offers():
        io, _, e = pages(f"{ASC}/v1/subscriptions/{sid}/introductoryOffers", {"include": "territory", "limit": 200})
        if e:
            return None, e
        rows = []
        for o in io:
            a = o.get("attributes") or {}
            rows.append({"territory": (((o.get("relationships") or {}).get("territory") or {}).get("data") or {}).get("id"),
                         "offerMode": a.get("offerMode"), "duration": a.get("duration"),
                         "startDate": a.get("startDate"), "endDate": a.get("endDate")})
        return rows, None

    offers, e = current_offers()
    if e:
        print("APPLE: reading introductory offers:", e)
        return False
    plan = apple_plan(territories, offers, dt.date.today().isoformat())
    print(f"APPLE: already have the 7-day free trial: {','.join(plan['exists']) or 'none'}")
    for t, what in plan["other"].items():
        print(f"APPLE: {t} has a different current intro offer ({what}); left as it is")
    print(f"APPLE: {'CREATE' if apply else 'PLAN create'} FREE_TRIAL {APPLE_DURATION} in: {','.join(plan['create']) or 'nothing to do'}")
    if not apply or not plan["create"]:
        return True
    ok = True
    for t in plan["create"]:
        r = requests.post(f"{ASC}/v1/subscriptionIntroductoryOffers", headers=H(), data=json.dumps(apple_offer_body(sid, t)), timeout=60)
        if r.status_code == 201:
            print(f"APPLE: {t}: created (HTTP 201)")
        elif r.status_code == 409:
            print(f"APPLE: {t}: HTTP 409 (an offer exists or overlaps): {_err(r)}")
        else:
            ok = False
            print(f"APPLE: {t}: HTTP {r.status_code} {_err(r)}")
            if r.status_code == 403:
                print("APPLE: the key cannot manage subscription pricing; an App Manager or Admin key is needed")
                break
    time.sleep(3)
    offers, e = current_offers()
    if not e:
        after = apple_plan(territories, offers, dt.date.today().isoformat())
        print(f"APPLE READ BACK: free trial in {','.join(after['exists']) or 'none'}; missing: {','.join(after['create']) or 'none'}")
        ok = ok and not after["create"]
    return ok


def google(apply: bool, duration: str, regions_version: str, base_plan_id: str | None) -> bool:
    import jwt
    import requests
    raw = (os.environ.get("PLAY_SA_JSON") or "").strip()
    if not raw:
        print("GOOGLE: PLAY_SA_JSON is not set; skipped")
        return False
    sa, _ = json.JSONDecoder().raw_decode(raw[raw.find("{"):])
    now = int(time.time())
    assertion = jwt.encode({"iss": sa["client_email"], "scope": "https://www.googleapis.com/auth/androidpublisher",
                            "aud": "https://oauth2.googleapis.com/token", "iat": now, "exp": now + 3600},
                           sa["private_key"], algorithm="RS256")
    r = requests.post("https://oauth2.googleapis.com/token", timeout=30,
                      data={"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion})
    if r.status_code != 200:
        print(f"GOOGLE: sign-in failed (HTTP {r.status_code})")
        return False
    H = {"Authorization": f"Bearer {r.json()['access_token']}", "Content-Type": "application/json"}
    base = f"{PLAY}/{PACKAGE}/subscriptions/{PRODUCT_ID}"
    r = requests.get(base, headers=H, timeout=60)
    if r.status_code != 200:
        print(f"GOOGLE: reading {PRODUCT_ID}: HTTP {r.status_code} {_err(r)}")
        return False
    bp = play_pick_base_plan(r.json(), base_plan_id)
    if not bp:
        print(f"GOOGLE: no single active auto-renewing base plan on {PRODUCT_ID}; pass --base-plan")
        return False
    bid = bp["basePlanId"]
    regions = play_regions(bp)
    print(f"GOOGLE: {PRODUCT_ID} base plan {bid} state={bp.get('state')}, sold to new subscribers in {len(regions)} regions"
          f"{' (+ future regions)' if 'otherRegionsConfig' in bp else ''}")

    def list_offers():
        r = requests.get(f"{base}/basePlans/{bid}/offers", headers=H, timeout=60)
        if r.status_code == 204:
            return [], None
        if r.status_code != 200:
            return None, f"HTTP {r.status_code} {_err(r)}"
        return r.json().get("subscriptionOffers", []), None

    offers, e = list_offers()
    if e:
        print("GOOGLE: reading offers:", e)
        return False
    for o in offers:
        print(f"GOOGLE: existing offer {o.get('offerId')} state={o.get('state')} free-trial={play_offer_is_free_trial(o)}")
    plan = play_plan(offers)
    print(f"GOOGLE: {plan['detail']} -> {'' if apply else 'PLAN '}{plan['action'].upper()}")
    body = play_offer_body(bp, PRODUCT_ID, duration)
    if plan["action"] == "create":
        print(f"GOOGLE: {'' if apply else 'PLAN '}offer {OFFER_ID}: 1 x {duration} free, new customers of this subscription only, "
              f"{len(body['regionalConfigs'])} regions, tag {TRIAL_TAG}")
    if not apply or plan["action"] == "none":
        return True
    if plan["action"] == "create":
        version = regions_version
        dropped: list = []
        attempt = 0
        while True:
            attempt += 1
            r = requests.post(f"{base}/basePlans/{bid}/offers", headers=H, timeout=60, data=json.dumps(body),
                              params={"offerId": OFFER_ID, "regionsVersion.version": version})
            if r.status_code == 200:
                print(f"GOOGLE: created {OFFER_ID} (state {r.json().get('state')}), regions version {version}"
                      + (f"; left out (Play does not bill them at this version): {','.join(dropped)}" if dropped else ""))
                break
            # 2026-12-01: Play refused the whole offer over one region ("Region
            # code ET is not billable at the specified regions version"). An
            # offer may cover fewer regions than its base plan, so leave such a
            # region out and try again (at most 20 times).
            m = re.search(r"Region code ([A-Z]{2}) is not billable", r.text or "")
            if r.status_code == 400 and m and len(dropped) < 20 and drop_region(body, m.group(1)):
                dropped.append(m.group(1))
                print(f"GOOGLE: Play does not bill {m.group(1)} at regions version {version}; leaving it out of the offer")
                attempt -= 1
                continue
            newer = latest_regions_version(r.text)
            if not newer and r.status_code == 400 and "not billable at the specified regions version" in r.text:
                print(f"GOOGLE: regions version {version} is older than the base plan's regions; "
                      f"rerun with a newer --regions-version")
            if attempt == 1 and r.status_code == 400 and newer and newer != version:
                print(f"GOOGLE: Play asks for regions version {newer} (sent {version}); retrying once")
                version = newer
                continue
            print(f"GOOGLE: create failed: HTTP {r.status_code} {_err(r)}")
            if r.status_code == 403:
                print("GOOGLE: the service account cannot manage this app's subscriptions (Play Console permission)")
            return False
    r = requests.post(f"{base}/basePlans/{bid}/offers/{OFFER_ID}:activate", headers=H, timeout=60,
                      data=json.dumps({"packageName": PACKAGE, "productId": PRODUCT_ID, "basePlanId": bid, "offerId": OFFER_ID}))
    if r.status_code != 200:
        print(f"GOOGLE: activate failed: HTTP {r.status_code} {_err(r)}")
        return False
    time.sleep(2)
    offers, e = list_offers()
    mine = next((o for o in (offers or []) if o.get("offerId") == OFFER_ID), None)
    print(f"GOOGLE READ BACK: {OFFER_ID} state={mine and mine.get('state')} free-trial={bool(mine) and play_offer_is_free_trial(mine)}")
    return bool(mine) and mine.get("state") == "ACTIVE"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--store", choices=("both", "apple", "google"), default="both")
    ap.add_argument("--apply", action="store_true", help="make the changes (default: dry run, plan only)")
    ap.add_argument("--play-duration", default="P1W", choices=("P1W", "P7D"))
    ap.add_argument("--regions-version", default="2022/02")
    ap.add_argument("--base-plan", default=None, help="Play base plan id (default: the single active auto-renewing one)")
    a = ap.parse_args(argv)
    print(f"MODE: {'APPLY' if a.apply else 'DRY RUN (plan only, nothing changes)'}; store: {a.store}")
    ok = True
    if a.store in ("both", "apple"):
        ok = apple(a.apply) and ok
        print()
    if a.store in ("both", "google"):
        ok = google(a.apply, a.play_duration, a.regions_version, a.base_plan) and ok
    print("\n" + ("DONE" if a.apply else "DRY RUN COMPLETE: nothing was changed") + ("" if ok else " (with problems, see above)"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
