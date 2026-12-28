#!/usr/bin/env python3
"""Active paid subscriptions per store, for the daily ops email.

Writes one JSON object to stdout (the workflow stores it in KV
ops:store-subs, which backend/src/ops_monitor.js reads):

  {"at": "...Z",
   "apple":  {"active": 4, "trial": 0, "asOf": "2026-11-02"} | {"error": "..."},
   "google": {"active": 1, "asOf": "2026-11-02", "file": "..."} | {"error": "..."},
   "trials": {"apple": {"started": 3, "recent": 1, "paid": 1, "unclear": 0,
                        "from": "2026-12-01", "to": "2026-12-20"} | {"error": "..."}}}

Trials that became paying (2026-12-22): Apple's SUBSCRIPTION_EVENT/SUMMARY
       daily reports name each event ("Start Introductory Offer", "Paid
       Subscription from Introductory Offer") with a quantity; the last 60
       days, never before the trial began. Google's subscriptions report has
       no trial column, so there is no Google figure (the email says so).

Apple: App Store Connect Sales and Trends, SUBSCRIPTION/SUMMARY (the newest
       published day; Apple publishes a day behind). Counts paid
       subscriptions only: comps, TestFlight and sandbox purchases never
       appear in it.
       Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_P8 (a Sales-role key), ASC_VENDOR,
       and optional ASC_VENDOR_LLC (the account became YardScout LLC on
       2026-11-05 with a second vendor number; both are read for the same
       day and added, see apple_combine).
       Free trials are their own column there ("trial"), never in "active".
Google: Play Console's monthly subscriptions report, which Google writes to
       the developer account's Cloud Storage bucket
       (financial-stats/subscriptions/subscriptions_<package>_<YYYYMM>_*.csv).
       The service account needs Play Console permission "View financial
       data"; the bucket name is on Play Console → Download reports →
       Financial → "Copy Cloud Storage URI".
       Env: PLAY_SA_JSON (service-account JSON), PLAY_REPORTS_BUCKET
       ("pubsite_prod_rev_…" or the gs:// URI), PLAY_PACKAGE.
       Play counts free-trial subscriptions as active. While a free-trial
       offer is live on Play (checked read-only through androidpublisher),
       "active" is the report's count minus the new subscriptions of the
       last 7 days (an upper bound on people in the trial), with
       "trial": that bound and "trialUpTo": true (see google_with_trials).

Either store failing leaves an "error" for that store only. Nothing secret
is printed.
"""

from __future__ import annotations

import csv
import datetime as dt
import gzip
import io
import json
import os
import re
import sys
import time


# ---------------------------------------------------------------- Google parsing
def decode_report(raw: bytes) -> str:
    """Play reports are UTF-16 (with BOM) or UTF-8; handle both."""
    if raw[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return raw.decode("utf-16")
    if len(raw) > 4 and raw[1:2] == b"\x00" and raw[3:4] == b"\x00":
        return raw.decode("utf-16-le")
    return raw.decode("utf-8-sig")


def _col(fields: list[str], *want: str, avoid: tuple[str, ...] = ()) -> str | None:
    for f in fields:
        low = f.strip().lower()
        if all(w in low for w in want) and not any(a in low for a in avoid):
            return f
    return None


def active_from_report(text: str) -> tuple[int, str]:
    """(active subscriptions on the newest date, that date) from one report."""
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows:
        raise ValueError("empty report")
    fields = list(rows[0].keys())
    date_col = _col(fields, "date")
    act_col = _col(fields, "active", avoid=("cancel", "new"))
    if not date_col or not act_col:
        raise ValueError(f"unexpected columns: {fields[:8]}")
    newest = max(r[date_col].strip() for r in rows if r.get(date_col))
    total = 0
    for r in rows:
        if r.get(date_col, "").strip() == newest:
            try:
                total += int(float(r.get(act_col) or 0))
            except ValueError:
                pass
    return total, newest


def per_day(text: str) -> list[tuple[str, int, int, int]]:
    """[(day, new, cancelled, active)] of one monthly report, all countries together.
    For the log only: "active" minus the possible trials jumps when a trial starts
    or ends, and the one number in the email cannot say which of the two it was."""
    rows = list(csv.DictReader(io.StringIO(text)))
    fields = list(rows[0].keys()) if rows else []
    date_col = _col(fields, "date")
    cols = [_col(fields, "new", avoid=("cancel", "active")), _col(fields, "cancel"),
            _col(fields, "active", avoid=("cancel", "new"))]
    if not date_col or not all(cols):
        return []
    days: dict[str, list[int]] = {}
    for r in rows:
        day = (r.get(date_col) or "").strip()[:10]
        if not day:
            continue
        got = days.setdefault(day, [0, 0, 0])
        for i, c in enumerate(cols):
            try:
                got[i] += int(float(r.get(c) or 0))
            except ValueError:
                pass
    return [(d, *days[d]) for d in sorted(days)]


def pick_report(names: list[str], package: str) -> str | None:
    """Newest month's subscriptions report for this package."""
    got = pick_reports(names, package)
    return got[-1] if got else None


def pick_reports(names: list[str], package: str) -> list[str]:
    """This package's subscriptions reports, oldest month first."""
    cands = [n for n in names if package in n and re.search(r"_(\d{6})", n) and n.lower().endswith(".csv")]
    return sorted(cands, key=lambda n: re.search(r"_(\d{6})", n).group(1))


# ---------------------------------------------------------------- Google free trial
# Play's report counts a subscription in its free trial as ACTIVE (Play
# Console help: active subscriptions include free trials). With the Pro free
# trial live (billing/free-trial-1130) the email must not call those paying.
# The report has no trial column, so: everyone in a 7-day trial on the
# report's day started within the 7 days up to it, so "new subscriptions" in
# those 7 days is an upper bound on trialists (re-subscribers, who get no
# trial and pay at once, are in it too). Paid = active - that bound (a lower
# bound), and the email says "up to N more in a free trial".
PLAY_TRIAL_DAYS = 7


def new_in_window(texts: list[str], as_of: str, days: int = PLAY_TRIAL_DAYS) -> int:
    """New subscriptions on the `days` days up to and including as_of, over
    one or more monthly reports (a window can span the month boundary)."""
    end = dt.date.fromisoformat(as_of)
    start = end - dt.timedelta(days=days - 1)
    total = 0
    for text in texts:
        rows = list(csv.DictReader(io.StringIO(text)))
        if not rows:
            continue
        fields = list(rows[0].keys())
        date_col = _col(fields, "date")
        new_col = _col(fields, "new", avoid=("cancel", "active"))
        if not date_col or not new_col:
            raise ValueError(f"no new-subscriptions column: {fields[:8]}")
        for r in rows:
            try:
                d = dt.date.fromisoformat((r.get(date_col) or "").strip()[:10])
            except ValueError:
                continue
            if start <= d <= end:
                try:
                    total += int(float(r.get(new_col) or 0))
                except ValueError:
                    pass
    return total


def google_with_trials(active: int, new7: int | None, trial_offer: bool | None) -> dict:
    """{active (paid), trial?, trialUpTo?, activeInReport?, trialNote?} (pure).
    trial_offer: True = a free-trial offer is active on Play, False = none,
    None = could not check."""
    if trial_offer is False:
        return {"active": active}
    if trial_offer is None:
        return {"active": active, "trialNote": "could not check Play for a free-trial offer; "
                                               "this count may include people in a free trial"}
    up_to = max(0, min(active, int(new7 or 0)))
    return {"active": active - up_to, "trial": up_to, "trialUpTo": True, "activeInReport": active}


def with_exact(out: dict, exact: dict, charged_new: int) -> dict:
    """The report's record with the exact count in it (pure). charged_new: how many
    of the last 7 days' new subscriptions were already charged, so not in a trial."""
    res = {**out, **exact, "reportActive": out.get("activeInReport", out.get("active"))}
    res.pop("activeInReport", None)
    if "trial" in res:
        res["trial"] = max(0, res["trial"] - charged_new)
    return res


def play_trial_offer_active(headers: dict, package: str) -> bool | None:
    """True when any subscription base plan of the app has an ACTIVE offer whose
    first phase is free; False when none; None when Play could not be read."""
    import requests
    app = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{package}"
    r = requests.get(f"{app}/subscriptions", headers=headers, timeout=30)
    if r.status_code != 200:
        return None
    for s in r.json().get("subscriptions", []):
        for bp in s.get("basePlans", []):
            o = requests.get(f"{app}/subscriptions/{s.get('productId')}/basePlans/{bp.get('basePlanId')}/offers",
                             headers=headers, timeout=30)
            if o.status_code == 204:
                continue
            if o.status_code != 200:
                return None
            for of in o.json().get("subscriptionOffers", []):
                phases = of.get("phases") or []
                if of.get("state") == "ACTIVE" and phases and any("free" in c for c in phases[0].get("regionalConfigs", [])):
                    return True
    return False


def bucket_name(raw: str) -> str:
    raw = raw.strip()
    raw = re.sub(r"^gs://", "", raw)
    return raw.split("/", 1)[0]


# ---------------------------------------------------------------- Google fetch
def google_count(sa_json: str, bucket_raw: str, package: str) -> dict:
    import jwt  # pyjwt
    import requests
    raw = sa_json.strip()
    sa, _ = json.JSONDecoder().raw_decode(raw[raw.find("{"):])
    now = int(time.time())
    assertion = jwt.encode({"iss": sa["client_email"], "scope": "https://www.googleapis.com/auth/devstorage.read_only",
                            "aud": "https://oauth2.googleapis.com/token", "iat": now, "exp": now + 3600},
                           sa["private_key"], algorithm="RS256")
    r = requests.post("https://oauth2.googleapis.com/token", timeout=30,
                      data={"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion})
    if r.status_code != 200:
        return {"error": f"Google sign-in failed (HTTP {r.status_code})"}
    H = {"Authorization": f"Bearer {r.json()['access_token']}"}
    bucket = bucket_name(bucket_raw)
    names: list[str] = []
    page = None
    while True:
        params = {"prefix": "financial-stats/subscriptions/", "fields": "items(name),nextPageToken"}
        if page:
            params["pageToken"] = page
        r = requests.get(f"https://storage.googleapis.com/storage/v1/b/{bucket}/o", headers=H, params=params, timeout=30)
        if r.status_code in (401, 403):
            return {"error": "the service account can't read Play reports: in Play Console → Users and permissions, "
                             "give it \"View financial data\""}
        if r.status_code != 200:
            return {"error": f"listing reports failed (HTTP {r.status_code})"}
        j = r.json()
        names += [i["name"] for i in j.get("items", [])]
        page = j.get("nextPageToken")
        if not page:
            break
    reports = pick_reports(names, package)
    if not reports:
        return {"error": "no subscriptions report in the bucket yet"}
    name = reports[-1]
    from urllib.parse import quote

    def fetch(n: str) -> str | None:
        r = requests.get(f"https://storage.googleapis.com/storage/v1/b/{bucket}/o/{quote(n, safe='')}",
                         headers=H, params={"alt": "media"}, timeout=60)
        if r.status_code != 200:
            return None
        body = r.content
        if body[:2] == b"\x1f\x8b":
            body = gzip.decompress(body)
        return decode_report(body)

    text = fetch(name)
    if text is None:
        return {"error": f"downloading {name.rsplit('/', 1)[-1]} failed"}
    try:
        active, as_of = active_from_report(text)
    except ValueError as e:
        return {"error": f"couldn't read {name.rsplit('/', 1)[-1]}: {e}"}
    out = {"active": active, "asOf": as_of, "file": name.rsplit("/", 1)[-1]}
    for day, new, cancelled, act in per_day(text):
        print(f"  Google Play {day}: {new} new, {cancelled} cancelled, {act} active", file=sys.stderr)
    # Free trial: is a free-trial offer live on Play? (androidpublisher, read only)
    trial_offer = None
    try:
        r = requests.post("https://oauth2.googleapis.com/token", timeout=30, data={
            "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
            "assertion": jwt.encode({"iss": sa["client_email"], "scope": "https://www.googleapis.com/auth/androidpublisher",
                                     "aud": "https://oauth2.googleapis.com/token", "iat": int(time.time()),
                                     "exp": int(time.time()) + 3600}, sa["private_key"], algorithm="RS256")})
        if r.status_code == 200:
            trial_offer = play_trial_offer_active({"Authorization": f"Bearer {r.json()['access_token']}"}, package)
    except Exception:  # never sink the count
        trial_offer = None
    new7 = None
    if trial_offer:
        texts = [text]
        if dt.date.fromisoformat(as_of).day < PLAY_TRIAL_DAYS and len(reports) > 1:
            prev = fetch(reports[-2])
            if prev is not None:
                texts.insert(0, prev)
        try:
            new7 = new_in_window(texts, as_of)
        except ValueError:
            trial_offer = None
    out.update(google_with_trials(active, new7, trial_offer))
    # The exact count, order by order (2026-12-28). The report drops a customer from
    # "active" on the day the renewal is switched off, weeks before the paid time
    # ends: on 12-27 it said 4 (3 after the trial guess) while 7 people had paid.
    try:
        import play_sub_endings as pe
        today = dt.datetime.now(dt.timezone.utc).date()
        found = pe.look_up(sa, bucket, package, log=lambda m: print(m, file=sys.stderr))
        out = with_exact(out, pe.paid_now(found, today), sum(1 for f in found if f["start"] and (dt.date.fromisoformat(as_of) - f["start"]).days < PLAY_TRIAL_DAYS))
    except Exception as ex:  # the report's own count stands
        print(f"  exact Google Play count not possible: {type(ex).__name__}: {str(ex)[:120]}", file=sys.stderr)
    return out


# ---------------------------------------------------------------- Apple
def apple_combine(per_vendor: list[dict], today: dt.date) -> dict:
    """One count from several vendor numbers' daily snapshots (pure).

    per_vendor: for each vendor number, {day: (active, trial)} for the days
    of the window that had a report. The account became YardScout LLC on
    2026-11-05 with a new vendor number; a subscription shows under the old
    number until it renews, then under the new one. So the snapshots are
    added for ONE day, the newest day every reporting vendor number has
    (adding different days could count a subscription twice on the day it
    moves). A vendor number with no report in the window has none active."""
    have = [d for d in per_vendor if d]
    if not have:
        return {"active": 0, "trial": 0, "asOf": (today - dt.timedelta(days=1)).isoformat(),
                "note": "no subscription report in 5 days (none active)"}
    common = set(have[0])
    for d in have[1:]:
        common &= set(d)
    if common:
        day = max(common)
        out = {"active": sum(d[day][0] for d in have), "trial": sum(d[day][1] for d in have), "asOf": day}
    else:   # no shared day: each one's newest, and say so
        out = {"active": sum(d[max(d)][0] for d in have), "trial": sum(d[max(d)][1] for d in have),
               "asOf": min(max(d) for d in have), "note": "legal entities read on different days"}
    if len(per_vendor) > 1:
        out["entities"] = [{"active": d[out["asOf"]][0] if out["asOf"] in d else (d[max(d)][0] if d else 0)} for d in per_vendor]
    return out


def apple_count(key_id: str, issuer: str, p8: str, vendor: str, today: dt.date | None = None,
                more_vendors: tuple[str, ...] = ()) -> dict:
    import jwt
    import requests
    key = p8.strip().replace("\\n", "\n")
    tok = jwt.encode({"iss": issuer, "iat": int(time.time()), "exp": int(time.time()) + 900, "aud": "appstoreconnect-v1"},
                     key, algorithm="ES256", headers={"kid": key_id, "typ": "JWT"})
    H = {"Authorization": f"Bearer {tok}", "Accept": "application/a-gzip"}
    today = today or dt.date.today()
    per_vendor: list[dict] = []
    for vn in [vendor, *[v for v in more_vendors if v and v != vendor]]:
        days: dict = {}
        for i in range(1, 6):
            day = (today - dt.timedelta(days=i)).isoformat()
            r = requests.get("https://api.appstoreconnect.apple.com/v1/salesReports", headers=H, timeout=60, params={
                "filter[frequency]": "DAILY", "filter[reportType]": "SUBSCRIPTION", "filter[reportSubType]": "SUMMARY",
                "filter[vendorNumber]": vn, "filter[reportDate]": day, "filter[version]": "1_4"})
            if r.status_code == 404:
                continue
            if r.status_code == 403:
                return {"error": "the App Store key can't read Sales and Trends (needs the Sales role)"}
            if r.status_code != 200:
                return {"error": f"App Store report HTTP {r.status_code}"}
            rows = list(csv.DictReader(io.StringIO(gzip.decompress(r.content).decode()), delimiter="\t"))
            days[day] = (sum(int(x.get("Active Standard Price Subscriptions") or 0) for x in rows),
                         sum(int(x.get("Active Free Trial Introductory Offer Subscriptions") or 0) for x in rows))
        per_vendor.append(days)
    return apple_combine(per_vendor, today)


# ---------------------------------------------------------------- Apple trials to paid
TRIAL_SINCE = dt.date(2026, 12, 1)   # the App Store free trial went live
TRIAL_WINDOW_DAYS = 60
APPLE_TRIAL_DAYS = 7


def trial_events(by_day: dict[str, list[dict]], first: dt.date, last: dt.date) -> dict:
    """Trials started and trials that started paying, from Apple's event rows
    per report day (pure). Apple wrote "... Introductory Price" before it wrote
    "... Introductory Offer"; both are read. An offer type that is given and is
    not a free trial (the old $1.99 first month) is not a trial; a paid start
    whose type is left blank is "unclear", counted apart, never as a trial."""
    started = recent = paid = unclear = 0
    recent_from = (last - dt.timedelta(days=APPLE_TRIAL_DAYS - 1)).isoformat()
    for day, rows in by_day.items():
        for r in rows:
            event = re.sub(r"\s+", " ", r.get("Event") or "").strip().lower()
            kind = (r.get("Subscription Offer Type") or "").strip().lower()
            try:
                n = int(float(r.get("Quantity") or 0))
            except ValueError:
                continue
            if kind and "trial" not in kind:
                continue
            if re.match(r"(start|reactivate to) introductory (offer|price)\b", event):
                started += n   # blank type: since TRIAL_SINCE the trial is the only offer
                recent += n if day >= recent_from else 0
            elif re.match(r"paid subscription from introductory (offer|price)\b", event):
                if kind:
                    paid += n
                else:
                    unclear += n
    return {"started": started, "recent": recent, "paid": paid, "unclear": unclear,
            "from": first.isoformat(), "to": last.isoformat()}


def apple_trials(key_id: str, issuer: str, p8: str, vendors: list[str], today: dt.date | None = None) -> dict:
    import jwt
    import requests
    key = p8.strip().replace("\\n", "\n")
    tok = jwt.encode({"iss": issuer, "iat": int(time.time()), "exp": int(time.time()) + 900, "aud": "appstoreconnect-v1"},
                     key, algorithm="ES256", headers={"kid": key_id, "typ": "JWT"})
    H = {"Authorization": f"Bearer {tok}", "Accept": "application/a-gzip"}
    today = today or dt.date.today()
    # Yesterday's report is usually not out when this runs; a day with no
    # event has no report either (404 both ways), so the window ends two days
    # ago, where a 404 means nothing happened.
    last = today - dt.timedelta(days=2)
    first = max(TRIAL_SINCE, last - dt.timedelta(days=TRIAL_WINDOW_DAYS - 1))
    by_day: dict[str, list[dict]] = {}
    for vn in dict.fromkeys(v for v in vendors if v):
        for i in range((last - first).days + 1):
            day = (first + dt.timedelta(days=i)).isoformat()
            r = requests.get("https://api.appstoreconnect.apple.com/v1/salesReports", headers=H, timeout=60, params={
                "filter[frequency]": "DAILY", "filter[reportType]": "SUBSCRIPTION_EVENT", "filter[reportSubType]": "SUMMARY",
                "filter[vendorNumber]": vn, "filter[reportDate]": day, "filter[version]": "1_3"})
            if r.status_code == 404:
                continue
            if r.status_code != 200:   # part of the window is not a count
                return {"error": f"App Store event report HTTP {r.status_code}"}
            rows = list(csv.DictReader(io.StringIO(gzip.decompress(r.content).decode()), delimiter="\t"))
            if rows and not {"Event", "Quantity", "Subscription Offer Type"} <= set(rows[0]):
                return {"error": "App Store event report has unexpected columns"}
            by_day.setdefault(day, []).extend(rows)
    return trial_events(by_day, first, last)


def main() -> int:
    out: dict = {"at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}
    e = os.environ
    if e.get("ASC_VENDOR") and e.get("ASC_P8") and e.get("ASC_KEY_ID") and e.get("ASC_ISSUER_ID"):
        try:
            out["apple"] = apple_count(e["ASC_KEY_ID"], e["ASC_ISSUER_ID"], e["ASC_P8"], e["ASC_VENDOR"],
                                       more_vendors=tuple(x for x in (e.get("ASC_VENDOR_LLC", ""),) if x))
        except Exception as ex:  # never sink the other store
            out["apple"] = {"error": f"{type(ex).__name__}"}
        try:
            out["trials"] = {"apple": apple_trials(e["ASC_KEY_ID"], e["ASC_ISSUER_ID"], e["ASC_P8"],
                                                   [e["ASC_VENDOR"], e.get("ASC_VENDOR_LLC", "")])}
        except Exception as ex:
            out["trials"] = {"apple": {"error": f"{type(ex).__name__}"}}
    else:
        out["apple"] = {"error": "not set up (App Store Sales key / vendor number missing)"}
    if e.get("PLAY_SA_JSON") and e.get("PLAY_REPORTS_BUCKET"):
        try:
            out["google"] = google_count(e["PLAY_SA_JSON"], e["PLAY_REPORTS_BUCKET"], e.get("PLAY_PACKAGE", "io.yardscout.app"))
        except Exception as ex:
            out["google"] = {"error": f"{type(ex).__name__}"}
    else:
        out["google"] = {"error": "not set up: add the PLAY_REPORTS_BUCKET repository variable "
                                  "(Play Console → Download reports → Financial → Copy Cloud Storage URI)"}
    json.dump(out, sys.stdout)
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
