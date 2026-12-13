#!/usr/bin/env python3
"""Store ratings: counts and averages only.

This repo is public: no review text, title, nickname or reviewer name is
ever read into the output, printed or stored. Only star values, dates and
counts.

  python3 tools/store_ratings.py apple
      Public App Store lookup (US storefront): average and number of
      ratings, for all versions and for the current one. With an App Store
      Connect key (ASC_KEY_ID, ASC_ISSUER_ID, ASC_P8): the written reviews
      in every storefront, by star, in all and in the last 30 days.
      APPLE_APP_ID defaults to YardScout's (6817126581).
  python3 tools/store_ratings.py google
      Play Console's monthly ratings report in the developer account's
      Cloud Storage bucket (stats/ratings/ratings_<package>_<YYYYMM>_
      overview.csv): the newest day's all-time average ("Total Average
      Rating") and that day's average. Then the reviews API's last 7 days
      (Google returns only reviews written or edited in the last week), by
      star. Env: PLAY_SA_JSON, PLAY_REPORTS_BUCKET (as the subscriber count
      uses), PLAY_PACKAGE (default io.yardscout.app).

Prints one plain line per figure, then one line "RATINGS {json}". Each part
that fails prints its reason and carries {"error": ...}; nothing secret is
printed. Exit status is 0 unless the arguments are wrong.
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

APPLE_APP_ID = "6817126581"
PLAY_PACKAGE = "io.yardscout.app"


# ---------------------------------------------------------------- pure parts
def star_counts(stars: list[int]) -> dict:
    """{"n", "avg" (2 dp, None when n is 0), "byStar": {"5": .., .. "1": ..}}."""
    s = [int(x) for x in stars if isinstance(x, (int, float)) and 1 <= int(x) <= 5]
    by = {str(k): s.count(k) for k in (5, 4, 3, 2, 1)}
    return {"n": len(s), "avg": round(sum(s) / len(s), 2) if s else None, "byStar": by}


def stars_text(c: dict) -> str:
    if not c.get("n"):
        return "0"
    parts = [f"{k}★ {v}" for k, v in c["byStar"].items() if v]
    return f"{c['n']} (average {c['avg']}: {', '.join(parts)})"


def apple_lookup_summary(d: dict) -> dict:
    """The iTunes lookup answer -> averages and counts (no text fields)."""
    res = (d or {}).get("results") or []
    if not res:
        return {"error": "the App Store lookup found no app with that id in the US storefront"}
    r = res[0]
    return {"avg": r.get("averageUserRating"), "count": r.get("userRatingCount"),
            "avgCurrent": r.get("averageUserRatingForCurrentVersion"),
            "countCurrent": r.get("userRatingCountForCurrentVersion"),
            "version": r.get("version")}


def apple_written_summary(items: list[dict], now: dt.datetime) -> dict:
    """App Store Connect customerReviews data items -> star counts, all and
    last 30 days. Reads only attributes.rating and attributes.createdDate."""
    stars, recent = [], []
    cutoff = now - dt.timedelta(days=30)
    for it in items:
        a = (it or {}).get("attributes") or {}
        r = a.get("rating")
        if not isinstance(r, int):
            continue
        stars.append(r)
        try:
            when = dt.datetime.fromisoformat(str(a.get("createdDate", "")).replace("Z", "+00:00"))
        except ValueError:
            continue
        if when.tzinfo is None:
            when = when.replace(tzinfo=dt.timezone.utc)
        if when >= cutoff:
            recent.append(r)
    return {"all": star_counts(stars), "last30d": star_counts(recent)}


def pick_ratings_report(names: list[str], package: str) -> str | None:
    """Newest monthly overview report for the package, by its YYYYMM."""
    pat = re.compile(r"(?:^|/)ratings_" + re.escape(package) + r"_(\d{6})_overview\.csv$")
    found = sorted((m.group(1), n) for n in names for m in [pat.search(n)] if m)
    return found[-1][1] if found else None


def decode_report(raw: bytes) -> str:
    """Play reports are UTF-16 (with BOM) or UTF-8; handle both."""
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    if raw[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return raw.decode("utf-16")
    if len(raw) > 4 and raw[1:2] == b"\x00" and raw[3:4] == b"\x00":
        return raw.decode("utf-16-le")
    return raw.decode("utf-8-sig")


def _num(v: str) -> float | None:
    v = (v or "").strip()
    if not v or v.upper() in ("NA", "N/A", "-"):
        return None
    try:
        return float(v)
    except ValueError:
        return None


def play_overview_latest(text: str) -> dict:
    """The newest day of a ratings overview report that has an all-time
    average: {"asOf", "totalAvg", "dailyAvg"}. Raises ValueError when the
    columns are not there."""
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows:
        raise ValueError("the report is empty")
    cols = {c.strip().lower(): c for c in rows[0].keys() if c}
    date_c = cols.get("date")
    total_c = cols.get("total average rating")
    daily_c = cols.get("daily average rating")
    if not date_c or not total_c:
        raise ValueError("no Date / Total Average Rating columns")
    best = None
    for r in rows:
        d = (r.get(date_c) or "").strip()
        t = _num(r.get(total_c, ""))
        if not d or t is None:
            continue
        if best is None or d > best["asOf"]:
            best = {"asOf": d, "totalAvg": round(t, 2),
                    "dailyAvg": (round(x, 2) if (x := _num(r.get(daily_c, "") if daily_c else "")) is not None else None)}
    if best is None:
        raise ValueError("no day with an all-time average yet")
    return best


def play_reviews_summary(reviews: list[dict]) -> dict:
    """reviews.list items -> star counts. Reads only the user comment's
    starRating (the first user comment of each review)."""
    stars = []
    for rv in reviews:
        for c in (rv or {}).get("comments") or []:
            uc = c.get("userComment")
            if uc and isinstance(uc.get("starRating"), int):
                stars.append(uc["starRating"])
                break
    return star_counts(stars)


# ---------------------------------------------------------------- fetchers
def apple_public(app_id: str) -> dict:
    import requests
    try:
        r = requests.get("https://itunes.apple.com/lookup", params={"id": app_id, "country": "us"}, timeout=30)
    except Exception as e:  # network
        return {"error": f"App Store lookup failed ({type(e).__name__})"}
    if r.status_code != 200:
        return {"error": f"App Store lookup answered HTTP {r.status_code}"}
    return apple_lookup_summary(r.json())


def apple_written(key_id: str, issuer: str, p8: str, app_id: str) -> dict:
    import jwt  # pyjwt
    import requests
    key = p8.strip().replace("\\n", "\n")
    tok = jwt.encode({"iss": issuer, "iat": int(time.time()), "exp": int(time.time()) + 900, "aud": "appstoreconnect-v1"},
                     key, algorithm="ES256", headers={"kid": key_id, "typ": "JWT"})
    H = {"Authorization": f"Bearer {tok}"}
    url = f"https://api.appstoreconnect.apple.com/v1/apps/{app_id}/customerReviews"
    params = {"sort": "-createdDate", "limit": 200, "fields[customerReviews]": "rating,createdDate"}
    items: list[dict] = []
    for _ in range(10):   # at most 2,000 reviews
        r = requests.get(url, headers=H, params=params, timeout=60)
        if r.status_code != 200:
            return {"error": f"customerReviews answered HTTP {r.status_code}"}
        j = r.json()
        items += j.get("data", [])
        url = (j.get("links") or {}).get("next")
        params = None
        if not url:
            break
    return apple_written_summary(items, dt.datetime.now(dt.timezone.utc))


def _google_token(sa_json: str, scope: str) -> str | None:
    import jwt  # pyjwt
    import requests
    raw = sa_json.strip()
    sa, _ = json.JSONDecoder().raw_decode(raw[raw.find("{"):])
    now = int(time.time())
    assertion = jwt.encode({"iss": sa["client_email"], "scope": scope, "aud": "https://oauth2.googleapis.com/token",
                            "iat": now, "exp": now + 3600}, sa["private_key"], algorithm="RS256")
    r = requests.post("https://oauth2.googleapis.com/token", timeout=30,
                      data={"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion})
    return r.json().get("access_token") if r.status_code == 200 else None


def google_report(sa_json: str, bucket_raw: str, package: str) -> dict:
    import requests
    from urllib.parse import quote
    tok = _google_token(sa_json, "https://www.googleapis.com/auth/devstorage.read_only")
    if not tok:
        return {"error": "Google sign-in failed"}
    H = {"Authorization": f"Bearer {tok}"}
    bucket = re.sub(r"^gs://", "", bucket_raw.strip()).split("/", 1)[0]
    names: list[str] = []
    page = None
    while True:
        params = {"prefix": "stats/ratings/", "fields": "items(name),nextPageToken"}
        if page:
            params["pageToken"] = page
        r = requests.get(f"https://storage.googleapis.com/storage/v1/b/{bucket}/o", headers=H, params=params, timeout=30)
        if r.status_code in (401, 403):
            return {"error": "the service account can't read the ratings reports: in Play Console, Users and "
                             "permissions, it needs \"View app information and download bulk reports\""}
        if r.status_code != 200:
            return {"error": f"listing the ratings reports failed (HTTP {r.status_code})"}
        j = r.json()
        names += [i["name"] for i in j.get("items", [])]
        page = j.get("nextPageToken")
        if not page:
            break
    name = pick_ratings_report(names, package)
    if not name:
        # Tell "Play has no ratings report yet" from "this account sees no
        # statistics at all" (a permission): count everything under stats/.
        r = requests.get(f"https://storage.googleapis.com/storage/v1/b/{bucket}/o", headers=H, timeout=30,
                         params={"prefix": "stats/", "fields": "items(name)", "maxResults": 1000})
        under = [i["name"] for i in r.json().get("items", [])] if r.status_code == 200 else []
        kinds = sorted({n.split("/")[1] for n in under if n.count("/") >= 2})
        return {"error": f"no ratings overview report in the bucket ({len(names)} files under stats/ratings/; "
                         f"{len(under)} under stats/" + (f": {', '.join(kinds)}" if kinds else "") + ")"}
    r = requests.get(f"https://storage.googleapis.com/storage/v1/b/{bucket}/o/{quote(name, safe='')}",
                     headers=H, params={"alt": "media"}, timeout=60)
    if r.status_code != 200:
        return {"error": f"downloading {name.rsplit('/', 1)[-1]} failed (HTTP {r.status_code})"}
    try:
        out = play_overview_latest(decode_report(r.content))
    except ValueError as e:
        return {"error": f"couldn't read {name.rsplit('/', 1)[-1]}: {e}"}
    out["file"] = name.rsplit("/", 1)[-1]
    return out


def google_reviews(sa_json: str, package: str) -> dict:
    import requests
    tok = _google_token(sa_json, "https://www.googleapis.com/auth/androidpublisher")
    if not tok:
        return {"error": "Google sign-in failed"}
    H = {"Authorization": f"Bearer {tok}"}
    url = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{package}/reviews"
    reviews: list[dict] = []
    params: dict = {"maxResults": 100}
    for _ in range(10):
        r = requests.get(url, headers=H, params=params, timeout=60)
        if r.status_code != 200:
            return {"error": f"reviews answered HTTP {r.status_code}"}
        j = r.json()
        reviews += j.get("reviews", [])
        nxt = (j.get("tokenPagination") or {}).get("nextPageToken")
        if not nxt:
            break
        params = {"maxResults": 100, "token": nxt}
    return play_reviews_summary(reviews)


# ---------------------------------------------------------------- main
def run_apple(env: dict) -> dict:
    app_id = env.get("APPLE_APP_ID") or APPLE_APP_ID
    out = {"public": apple_public(app_id)}
    p = out["public"]
    if "error" in p:
        print(f"App Store ratings (US storefront): {p['error']}")
    else:
        print(f"App Store ratings (US storefront, public): average {p['avg']} from {p['count']} ratings; "
              f"current version {p['version']}: average {p['avgCurrent']} from {p['countCurrent']}")
    if env.get("ASC_KEY_ID") and env.get("ASC_ISSUER_ID") and env.get("ASC_P8"):
        try:
            w = apple_written(env["ASC_KEY_ID"], env["ASC_ISSUER_ID"], env["ASC_P8"], app_id)
        except Exception as e:
            w = {"error": f"customerReviews failed ({type(e).__name__})"}
        out["written"] = w
        if "error" in w:
            print(f"App Store written reviews: {w['error']}")
        else:
            print(f"App Store written reviews, all storefronts: {stars_text(w['all'])}; "
                  f"last 30 days: {stars_text(w['last30d'])}")
    else:
        print("App Store written reviews: skipped (no App Store Connect key in the environment)")
    return out


def run_google(env: dict) -> dict:
    package = env.get("PLAY_PACKAGE") or PLAY_PACKAGE
    sa = env.get("PLAY_SA_JSON", "")
    if not sa:
        print("Google Play ratings: skipped (no service account in the environment)")
        return {"error": "no service account"}
    out: dict = {}
    if env.get("PLAY_REPORTS_BUCKET"):
        try:
            rep = google_report(sa, env["PLAY_REPORTS_BUCKET"], package)
        except Exception as e:
            rep = {"error": f"ratings report failed ({type(e).__name__})"}
    else:
        rep = {"error": "not set up: the PLAY_REPORTS_BUCKET repository variable is missing"}
    out["report"] = rep
    if "error" in rep:
        print(f"Google Play ratings report: {rep['error']}")
    else:
        daily = f"; that day's new ratings averaged {rep['dailyAvg']}" if rep.get("dailyAvg") is not None else "; no new rating that day"
        print(f"Google Play ratings (report {rep['file']}, {rep['asOf']}): all-time average {rep['totalAvg']}{daily}")
    try:
        rv = google_reviews(sa, package)
    except Exception as e:
        rv = {"error": f"reviews failed ({type(e).__name__})"}
    out["last7d"] = rv
    if "error" in rv:
        print(f"Google Play written reviews, last 7 days: {rv['error']}")
    else:
        print(f"Google Play written reviews, last 7 days (Google's window): {stars_text(rv)}")
    return out


def main(argv: list[str]) -> int:
    if len(argv) != 2 or argv[1] not in ("apple", "google"):
        print(__doc__)
        return 2
    env = dict(os.environ)
    res = run_apple(env) if argv[1] == "apple" else run_google(env)
    print("RATINGS " + json.dumps({argv[1]: res, "at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ")},
                                  separators=(",", ":")))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
