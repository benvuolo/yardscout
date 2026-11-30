#!/usr/bin/env python3
"""Offline tests for tools/store_trial_offers.py and its workflow.

  plan      Apple: create where no current intro offer, skip where the
            7-day free trial exists, never replace a different offer, ended
            offers do not count. Play: create, activate a draft, leave an
            active one; the offer body is one free P1W phase, new customers
            of this subscription only, every region sold to new subscribers.
  dry run   against a fake API: reads only (no write call at all, apart from
            Google's sign-in), prints the plan.
  apply     the exact writes: one POST per missing App Store territory; Play
            create then activate; a second run changes nothing (idempotent).
  workflow  workflow_dispatch only, apply false by default, the release
            workflows' secret names, nothing echoed.
Run: python3 tools/test_store_trial_offers.py"""
import io
import json
import sys
import types
from contextlib import redirect_stdout
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import store_trial_offers as st  # noqa: E402

fails = []
def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)

# ---------------------------------------------------------------- pure: Apple
p = st.apple_plan(["USA", "CAN"], [], "2026-11-30")
check("Apple: no offers -> create in every territory sold", p["create"] == ["CAN", "USA"] and not p["exists"], str(p))
p = st.apple_plan(["USA", "CAN"], [{"territory": "USA", "offerMode": "FREE_TRIAL", "duration": "ONE_WEEK", "endDate": None}], "2026-11-30")
check("Apple: USA has the trial -> only CAN", p["create"] == ["CAN"] and p["exists"] == ["USA"], str(p))
p = st.apple_plan(["USA"], [{"territory": "USA", "offerMode": "PAY_UP_FRONT", "duration": "ONE_MONTH", "endDate": None}], "2026-11-30")
check("Apple: a different current offer is reported and left alone", p["create"] == [] and "USA" in p["other"], str(p))
p = st.apple_plan(["USA"], [{"territory": "USA", "offerMode": "PAY_UP_FRONT", "duration": "ONE_MONTH", "endDate": "2026-11-01"}], "2026-11-30")
check("Apple: an offer that ended does not block", p["create"] == ["USA"], str(p))
b = st.apple_offer_body("sub123", "CAN")
a = b["data"]["attributes"]
check("Apple body: FREE_TRIAL, ONE_WEEK, 1 period, the subscription and the territory",
      a == {"duration": "ONE_WEEK", "offerMode": "FREE_TRIAL", "numberOfPeriods": 1}
      and b["data"]["relationships"]["subscription"]["data"]["id"] == "sub123"
      and b["data"]["relationships"]["territory"]["data"]["id"] == "CAN" and "subscriptionPricePoint" not in b["data"]["relationships"], json.dumps(b))

# ---------------------------------------------------------------- pure: Play
BP = {"basePlanId": "monthly", "state": "ACTIVE", "autoRenewingBasePlanType": {"billingPeriodDuration": "P1M"},
      "regionalConfigs": [{"regionCode": "US", "newSubscriberAvailability": True, "price": {}},
                          {"regionCode": "CA", "newSubscriberAvailability": True, "price": {}},
                          {"regionCode": "FR", "newSubscriberAvailability": False, "price": {}}],
      "otherRegionsConfig": {"newSubscriberAvailability": True}}
check("Play: picks the single active auto-renewing base plan", st.play_pick_base_plan({"basePlans": [BP]}, None) is BP)
check("Play: a named base plan that does not exist -> None", st.play_pick_base_plan({"basePlans": [BP]}, "yearly") is None)
check("Play: regions = sold to new subscribers", st.play_regions(BP) == ["CA", "US"], st.play_regions(BP))
body = st.play_offer_body(BP, "yardscout_pro_monthly", "P1W")
ph = body["phases"][0]
check("Play body: one free phase of P1W in every such region (+ future regions)",
      len(body["phases"]) == 1 and ph["recurrenceCount"] == 1 and ph["duration"] == "P1W"
      and ph["regionalConfigs"] == [{"regionCode": "CA", "free": {}}, {"regionCode": "US", "free": {}}]
      and ph["otherRegionsConfig"] == {"free": {}}, json.dumps(ph))
check("Play body: new customers of this subscription only; available to new subscribers; tagged",
      body["targeting"] == {"acquisitionRule": {"scope": {"thisSubscription": {}}}}
      and all(c["newSubscriberAvailability"] is True for c in body["regionalConfigs"])
      and body["offerTags"] == [{"tag": "free-trial"}] and body["offerId"] == "free-trial-7d" and body["basePlanId"] == "monthly", json.dumps(body))
check("Play offer id and tag follow Play's rules", __import__("re").fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", st.OFFER_ID) and len(st.TRIAL_TAG) <= 20)
check("Play plan: none -> create", st.play_plan([])["action"] == "create")
check("Play plan: draft -> activate", st.play_plan([{"offerId": "free-trial-7d", "state": "DRAFT"}])["action"] == "activate")
check("Play plan: active -> nothing", st.play_plan([{"offerId": "free-trial-7d", "state": "ACTIVE"}])["action"] == "none")
check("Play plan: another active free-trial offer -> nothing (no duplicate)",
      st.play_plan([{"offerId": "trial-x", "state": "ACTIVE", "phases": [{"regionalConfigs": [{"regionCode": "US", "free": {}}]}]}])["action"] == "none")
check("Play: latest regions version read from an error", st.latest_regions_version("... ExternalRegionLaunchVersionId{versionId=2025/03} ...") == "2025/03"
      and st.latest_regions_version("nothing") is None)

# ---------------------------------------------------------------- fake APIs
class Resp:
    def __init__(self, status, obj=None):
        self.status_code = status
        self._obj = obj
        self.text = json.dumps(obj) if obj is not None else ""
    def json(self):
        return self._obj if self._obj is not None else {}

class Fake:
    """Answers the endpoints the script uses; records every call."""
    def __init__(self):
        self.calls = []
        self.apple_offers = []          # [{"territory", "offerMode", "duration"}]
        self.play_offers = []
    def request(self, method, url, params=None, data=None, headers=None, timeout=None):
        self.calls.append((method, url, params, data))
        A = "https://api.appstoreconnect.apple.com"
        if url == "https://oauth2.googleapis.com/token":
            return Resp(200, {"access_token": "fake"})
        if url.startswith(A + "/v1/apps/") and url.endswith("/subscriptionGroups"):
            return Resp(200, {"data": [{"id": "g1"}], "included": [{"type": "subscriptions", "id": "sub1",
                                                                      "attributes": {"productId": "yardscout_pro_monthly", "state": "APPROVED"}}]})
        if url.endswith("/v1/subscriptions/sub1/subscriptionAvailability"):
            return Resp(200, {"data": {"id": "av1"}})
        if url.endswith("/v1/subscriptionAvailabilities/av1/availableTerritories"):
            return Resp(200, {"data": [{"id": "USA"}, {"id": "CAN"}]})
        if url.endswith("/v1/subscriptions/sub1/introductoryOffers"):
            return Resp(200, {"data": [{"id": f"io{i}", "attributes": {"offerMode": o["offerMode"], "duration": o["duration"]},
                                        "relationships": {"territory": {"data": {"id": o["territory"]}}}} for i, o in enumerate(self.apple_offers)]})
        if url == A + "/v1/subscriptionIntroductoryOffers" and method == "POST":
            d = json.loads(data)["data"]
            self.apple_offers.append({"territory": d["relationships"]["territory"]["data"]["id"],
                                      "offerMode": d["attributes"]["offerMode"], "duration": d["attributes"]["duration"]})
            return Resp(201, {"data": {"id": "new"}})
        P = st.PLAY + "/io.yardscout.app/subscriptions/yardscout_pro_monthly"
        if url == P and method == "GET":
            return Resp(200, {"productId": "yardscout_pro_monthly", "basePlans": [BP]})
        if url == P + "/basePlans/monthly/offers" and method == "GET":
            return Resp(200, {"subscriptionOffers": self.play_offers}) if self.play_offers else Resp(204)
        if url == P + "/basePlans/monthly/offers" and method == "POST":
            o = json.loads(data)
            o["state"] = "DRAFT"
            self.play_offers.append(o)
            return Resp(200, o)
        if url == P + "/basePlans/monthly/offers/free-trial-7d:activate" and method == "POST":
            for o in self.play_offers:
                if o["offerId"] == "free-trial-7d":
                    o["state"] = "ACTIVE"
            return Resp(200, {})
        return Resp(404, {"error": {"message": "unexpected " + method + " " + url}})

fake = Fake()
req = types.ModuleType("requests")
req.get = lambda url, **k: fake.request("GET", url, **k)
req.post = lambda url, **k: fake.request("POST", url, **k)
req.request = lambda method, url, **k: fake.request(method, url, **k)
fjwt = types.ModuleType("jwt")
fjwt.encode = lambda *a, **k: "signed"
sys.modules["requests"], sys.modules["jwt"] = req, fjwt
st.time.sleep = lambda s: None
SECRET_P8 = "-----BEGIN PRIVATE KEY-----\nNOT-A-REAL-KEY-0123456789\n-----END PRIVATE KEY-----"
SECRET_SA = json.dumps({"client_email": "fake@example.iam.gserviceaccount.com", "private_key": "NOT-A-REAL-PRIVATE-KEY-abcdef"})
st.os.environ.update({"ASC_KEY_ID": "FAKEKEYID1", "ASC_ISSUER_ID": "00000000-fake", "ASC_P8": SECRET_P8, "PLAY_SA_JSON": SECRET_SA})

def run(argv):
    buf = io.StringIO()
    with redirect_stdout(buf):
        rc = st.main(argv)
    return rc, buf.getvalue()

writes = lambda: [c for c in fake.calls if c[0] != "GET" and c[1] != "https://oauth2.googleapis.com/token"]

rc, out = run([])
check("dry run: exit 0, both stores read", rc == 0 and "APPLE: sold in 2 territories: CAN,USA" in out and "GOOGLE: yardscout_pro_monthly base plan monthly" in out, out)
check("dry run: no write call at all", writes() == [], str(writes()))
check("dry run: says what it would do", "PLAN create FREE_TRIAL ONE_WEEK in: CAN,USA" in out and "PLAN CREATE" in out and "DRY RUN COMPLETE: nothing was changed" in out, out)
check("dry run: never prints a secret", SECRET_P8 not in out and "NOT-A-REAL" not in out and "fake@example" not in out)

fake.calls.clear()
rc, out = run(["--apply"])
w = writes()
apple_posts = [c for c in w if c[1].endswith("/v1/subscriptionIntroductoryOffers")]
play_create = [c for c in w if c[1].endswith("/basePlans/monthly/offers")]
play_act = [c for c in w if c[1].endswith(":activate")]
check("apply: one App Store POST per territory (CAN, USA)", sorted(json.loads(c[3])["data"]["relationships"]["territory"]["data"]["id"] for c in apple_posts) == ["CAN", "USA"], str(apple_posts))
check("apply: Play create with offerId and regions version, then activate",
      len(play_create) == 1 and play_create[0][2] == {"offerId": "free-trial-7d", "regionsVersion.version": "2022/02"} and len(play_act) == 1, str(w))
check("apply: read back says both done", rc == 0 and "APPLE READ BACK: free trial in CAN,USA; missing: none" in out and "free-trial-7d state=ACTIVE free-trial=True" in out, out)
check("apply: nothing else written", len(w) == 4, str(w))
check("apply: never prints a secret", "NOT-A-REAL" not in out and "fake@example" not in out)

fake.calls.clear()
rc, out = run(["--apply"])
check("second apply: idempotent, no write", rc == 0 and writes() == [] and "nothing to do" in out and "exists and is ACTIVE" in out, out + str(writes()))

fake2 = Fake()
fake.__dict__.update(fake2.__dict__)
rc, out = run(["--store", "google"])
check("--store google: Apple not touched", not any("appstoreconnect" in c[1] for c in fake.calls) and rc == 0, out)

# ---------------------------------------------------------------- workflow
wf = (HERE.parent / ".github/workflows/store-trial-offers.yml").read_text()
import re as _re
on = wf[wf.index("\non:"):wf.index("\npermissions:")]
check("workflow: manual only (workflow_dispatch, no schedule / push / pull_request)",
      "workflow_dispatch:" in on and not _re.search(r"^\s+(schedule|push|pull_request)\s*:", on, _re.M), on)
check("workflow: apply defaults to false", _re.search(r"apply:\s*\n(?:.*\n){0,3}?\s+default: false", wf) is not None)
rel_ios = (HERE.parent / ".github/workflows/release-ios.yml").read_text()
rel_and = (HERE.parent / ".github/workflows/release-android.yml").read_text()
for s in ("ASC_KEY_ID", "ASC_ISSUER_ID", "ASC_API_KEY_P8"):
    check(f"workflow: uses the release secret {s}", f"secrets.{s}" in wf and f"secrets.{s}" in rel_ios)
check("workflow: uses the release secret PLAY_SERVICE_ACCOUNT_JSON", "secrets.PLAY_SERVICE_ACCOUNT_JSON" in wf and "secrets.PLAY_SERVICE_ACCOUNT_JSON" in rel_and)
check("workflow: never echoes a secret variable", not _re.search(r"echo[^\n]*\$(ASC_P8|ASC_KEY_ID|ASC_ISSUER_ID|PLAY_SA_JSON)", wf))
check("workflow: no build, upload or review submission", not _re.search(r"xcodebuild|gradle|bundleRelease|submit|upload", wf, _re.I))

print("\n" + ("ALL PASS" if not fails else f"{len(fails)} FAILURES"))
sys.exit(1 if fails else 0)
