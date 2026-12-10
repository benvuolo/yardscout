#!/usr/bin/env python3
"""TestFlight text: print, or set, the beta app description testers see.

Run by .github/workflows/asc-beta-info.yml; offline test:
tools/test_asc_beta_info.py. Reads ASC_KEY_ID, ASC_ISSUER_ID, ASC_P8 and
BUNDLE_ID from the environment (GitHub secrets, never printed).

- Always prints each beta app description App Store Connect has now, and the
  newest build's "What to Test" text.
- APPLY=true also sets the en-US description from
  fastlane/testflight/description.txt and reads it back.

Not a release: nothing is uploaded or submitted for review. Prints no secrets
and no email addresses (a localization's feedback email is never printed).
"""
import os
import sys
import time

API = "https://api.appstoreconnect.apple.com/v1"
LOCALE = "en-US"
TEXT_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                         "..", "fastlane", "testflight", "description.txt")
MAX_LEN = 4000   # App Store Connect's limit for a beta app description


class Fail(Exception):
    pass


def load_text(path=TEXT_FILE):
    with open(path, encoding="utf-8") as f:
        text = f.read().strip()
    name = os.path.basename(path)
    if not text:
        raise Fail(f"{name} is empty")
    if len(text) > MAX_LEN:
        raise Fail(f"{name} has {len(text)} characters; the limit is {MAX_LEN}")
    return text


def make_token(env):
    import jwt
    key = env["ASC_P8"].strip().replace("\\n", "\n")
    now = int(time.time())
    return jwt.encode({"iss": env["ASC_ISSUER_ID"], "iat": now, "exp": now + 900,
                       "aud": "appstoreconnect-v1"}, key, algorithm="ES256",
                      headers={"kid": env["ASC_KEY_ID"], "typ": "JWT"})


def _json(r, what):
    if r.status_code >= 300:
        # Apple's error body names the field and the reason; it holds no secrets.
        raise Fail(f"{what}: HTTP {r.status_code} {r.text[:600]}")
    return r.json() if r.text else {}


def short(s, n=300):
    s = s or ""
    return repr(s if len(s) <= n else s[:n] + "...")


def _locale_of(loc):
    return (loc.get("attributes") or {}).get("locale")


def _desc_of(loc):
    return ((loc.get("attributes") or {}).get("description") or "").strip()


def run(http, env, text_path=TEXT_FILE, out=print):
    apply = (env.get("APPLY") or "").strip().lower() == "true"
    text = load_text(text_path) if apply else None   # a bad file fails before any call
    H = {"Authorization": f"Bearer {make_token(env)}"}

    apps = _json(http.get(f"{API}/apps", headers=H,
                          params={"filter[bundleId]": env["BUNDLE_ID"]}, timeout=60),
                 "find the app").get("data", [])
    if len(apps) != 1:
        raise Fail(f"expected 1 app for the bundle id, found {len(apps)}")
    app_id = apps[0]["id"]

    def localizations():
        return _json(http.get(f"{API}/betaAppLocalizations", headers=H,
                              params={"filter[app]": app_id, "limit": 50}, timeout=60),
                     "read the beta app descriptions").get("data", [])

    locs = localizations()
    if not locs:
        out("beta app description: none set")
    for loc in locs:
        out(f"beta app description {_locale_of(loc)}: {short(_desc_of(loc))}")

    newest = _json(http.get(f"{API}/builds", headers=H,
                            params={"filter[app]": app_id, "sort": "-uploadedDate", "limit": 1,
                                    "include": "preReleaseVersion"}, timeout=60),
                   "read the newest build")
    versions = {i["id"]: (i.get("attributes") or {}).get("version")
                for i in newest.get("included", []) if i.get("type") == "preReleaseVersions"}
    for b in newest.get("data", [])[:1]:
        rel = (((b.get("relationships") or {}).get("preReleaseVersion") or {}).get("data") or {})
        label = f"{versions.get(rel.get('id'), '?')} ({(b.get('attributes') or {}).get('version')})"
        notes = _json(http.get(f"{API}/builds/{b['id']}/betaBuildLocalizations", headers=H, timeout=60),
                      "read What to Test").get("data", [])
        if not notes:
            out(f"newest build {label} What to Test: none set")
        for n in notes:
            a = n.get("attributes") or {}
            out(f"newest build {label} What to Test {a.get('locale')}: {short(a.get('whatsNew'))}")

    if not apply:
        out("dry run (apply is not true): nothing changed")
        return 0

    mine = [loc for loc in locs if _locale_of(loc) == LOCALE]
    if mine and _desc_of(mine[0]) == text:
        out(f"beta app description {LOCALE} already matches the file: nothing changed")
        return 0
    if mine:
        body = {"data": {"type": "betaAppLocalizations", "id": mine[0]["id"],
                         "attributes": {"description": text}}}
        _json(http.patch(f"{API}/betaAppLocalizations/{mine[0]['id']}", headers=H,
                         json=body, timeout=60), "set the description")
    else:
        body = {"data": {"type": "betaAppLocalizations",
                         "attributes": {"locale": LOCALE, "description": text},
                         "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}}
        _json(http.post(f"{API}/betaAppLocalizations", headers=H, json=body, timeout=60),
              f"add the {LOCALE} description")

    got = [loc for loc in localizations() if _locale_of(loc) == LOCALE]
    if not got or _desc_of(got[0]) != text:
        raise Fail("read back after the change does not match the file")
    out(f"set beta app description {LOCALE}: {short(text)}")
    return 0


def main():
    import requests
    try:
        return run(requests, os.environ)
    except Fail as e:
        print(f"::error::{e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
