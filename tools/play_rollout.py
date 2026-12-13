#!/usr/bin/env python3
"""Staged Android rollouts on Google Play's production track (2026-12-13).

Owner, 2026-12-13 ("Yes, do what you think"): Android releases reach a share
of users first (release-android.yml, `rollout`, default 20%), then everyone.
A bad build then reaches a fifth of phones, not all of them, and can be
halted. This tool moves a staged release on, through the Play Developer API
(an edit: read the track, change the one release, commit), and keeps
docs/app-version.json in step: the in-app "Update available" banner
("android.latest", backend/src/app_version.js) is set only when a release
reaches everyone; until then it waits as "android.pending".

  show                          the production track as Play has it (read-only)
  raise --percent 50            more users (still staged)
  complete                      everyone
  halt                          no new installs of it; phones that have it keep it
  resume [--percent 20]         a halted release goes on (default: its old share)
  record-upload --name 1.13.8 --code 52 --percent 20
                                no API call: what release-android.yml writes to
                                docs/app-version.json after a production upload

`--code N` makes sure the staged release is versionCode N (recommended for
complete). Raise and complete are for a release the owner said "ship" to;
halt is always allowed (it only stops a release spreading).

Google's documented way (developers.google.com/android-publisher/tracks):
a staged release is status "inProgress" with userFraction; completing sets
status "completed" and drops the fraction. As fastlane's supply does, a
change keeps the track's other releases as Play returned them, except that
completing leaves only the completed release (a track holds one).

Reads the service-account key from SA_RAW (the PLAY_SERVICE_ACCOUNT_JSON
secret); never prints it. The pure parts are tested offline in
tools/test_play_rollout.py.
"""
import argparse
import copy
import datetime
import json
import os
import re
import sys

PACKAGE = "io.yardscout.app"
TRACK = "production"
APP_VERSION = "docs/app-version.json"
STAGED = ("inProgress", "halted")


class RolloutError(Exception):
    """A change that must not be made, with the reason in plain words."""


def version_of(release):
    """'1.13.8 (52)' (release-android's releaseName) -> '1.13.8'; None if absent."""
    m = re.match(r"\s*(\d+(?:\.\d+){0,3})\b", str(release.get("name") or ""))
    return m.group(1) if m else None


def pct_of(release):
    f = release.get("userFraction")
    return 100.0 if f is None else round(float(f) * 100, 2)


def describe(track):
    rows = []
    for r in track.get("releases", []):
        rows.append(f"{r.get('name', '?'):<22} codes={','.join(r.get('versionCodes', []))} "
                    f"status={r.get('status')} rollout={pct_of(r):g}%")
    return rows or ["(no releases on the track)"]


def staged_release(track, code=None):
    """The one release in a staged rollout (inProgress or halted)."""
    found = [r for r in track.get("releases", []) if r.get("status") in STAGED]
    if code is not None:
        found = [r for r in found if str(code) in [str(c) for c in r.get("versionCodes", [])]]
    if not found:
        what = f"versionCode {code} " if code is not None else ""
        raise RolloutError(f"no {what}release is in a staged rollout on {TRACK} "
                           f"(releases: {'; '.join(describe(track))})")
    if len(found) > 1:
        raise RolloutError("more than one staged release; name one with --code")
    return found[0]


def _fraction(percent):
    try:
        p = float(percent)
    except (TypeError, ValueError):
        raise RolloutError(f"percent must be a number, got {percent!r}")
    if not 0 < p < 100:
        raise RolloutError(f"a staged share is more than 0 and less than 100 percent, got {p:g} "
                           "(for everyone, use complete)")
    return round(p / 100, 4)


def plan(track, action, percent=None, code=None):
    """-> (body for edits.tracks.update, the release as it will be, a sentence)."""
    target = staged_release(track, code)
    after = copy.deepcopy(target)
    if action == "raise":
        if target.get("status") != "inProgress":
            raise RolloutError(f"{target.get('name')} is {target.get('status')}, not rolling out; resume it first")
        new = _fraction(percent)
        old = float(target.get("userFraction") or 0)
        if new <= old:
            raise RolloutError(f"{target.get('name')} is already at {old * 100:g}%; raise means more than that")
        after["userFraction"] = new
        said = f"{target.get('name')}: {old * 100:g}% -> {new * 100:g}% of users"
    elif action == "complete":
        after["status"] = "completed"
        after.pop("userFraction", None)
        said = f"{target.get('name')}: {pct_of(target):g}% -> everyone"
    elif action == "halt":
        if target.get("status") != "inProgress":
            raise RolloutError(f"{target.get('name')} is {target.get('status')}, nothing to halt")
        after["status"] = "halted"
        said = f"{target.get('name')}: halted at {pct_of(target):g}% (no new installs of it)"
    elif action == "resume":
        if target.get("status") != "halted":
            raise RolloutError(f"{target.get('name')} is {target.get('status')}, not halted")
        after["status"] = "inProgress"
        if percent not in (None, ""):
            after["userFraction"] = _fraction(percent)
        elif not target.get("userFraction"):
            raise RolloutError("give --percent: the halted release has no share on record")
        said = f"{target.get('name')}: resumed at {pct_of(after):g}%"
    else:
        raise RolloutError(f"unknown action {action!r}")
    if action == "complete":
        releases = [after]
    else:
        releases = [after if r is target else r for r in track.get("releases", [])]
    return {"track": TRACK, "releases": releases}, after, said


def _now():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def record_upload(d, name, code, percent, now=None):
    """docs/app-version.json after a production upload (release-android.yml)."""
    d = copy.deepcopy(d)
    a = d.setdefault("android", {})
    now = now or _now()
    if float(percent) >= 100:
        a["latest"] = name
        a["releasedAt"] = now
        a.pop("pending", None)
    else:
        a["pending"] = {"version": name, "code": int(code), "uploadedAt": now, "rollout": float(percent)}
    return d


def app_version_after(d, action, release, now=None):
    """docs/app-version.json after a rollout change; None when it does not change.

    complete: the banner may now offer this version. Its 48 h review hold
    (backend/src/app_version.js) counts from the upload when the upload left a
    matching "pending", else from now."""
    d = copy.deepcopy(d)
    a = d.setdefault("android", {})
    pending = a.get("pending") or {}
    codes = [str(c) for c in release.get("versionCodes", [])]
    same = str(pending.get("code", "")) in codes
    if action == "complete":
        version = version_of(release) or pending.get("version")
        if not version:
            raise RolloutError(f"cannot tell the version name of {release.get('name')!r}")
        a["latest"] = version
        a["releasedAt"] = pending.get("uploadedAt") if same and pending.get("uploadedAt") else (now or _now())
        a.pop("pending", None)
        return d
    if not same:
        return None
    if action in ("raise", "resume"):
        pending["rollout"] = pct_of(release)
        pending.pop("halted", None)
    elif action == "halt":
        pending["halted"] = True
    a["pending"] = pending
    return d


# ---- Play Developer API (not exercised by the offline tests) ----

def _session():
    import requests
    from google.oauth2 import service_account
    from google.auth.transport.requests import Request
    raw = os.environ.get("SA_RAW", "").strip()
    if not raw:
        raise RolloutError("PLAY_SERVICE_ACCOUNT_JSON secret missing (SA_RAW)")
    obj, _ = json.JSONDecoder().raw_decode(raw[raw.find("{"):])
    obj.setdefault("type", "service_account")
    obj.setdefault("token_uri", "https://oauth2.googleapis.com/token")
    cred = service_account.Credentials.from_service_account_info(
        obj, scopes=["https://www.googleapis.com/auth/androidpublisher"])
    cred.refresh(Request())
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {cred.token}"
    return s


def _ok(r, what):
    if r.status_code != 200:
        raise RolloutError(f"{what}: HTTP {r.status_code} {r.text[:300]}")
    return r.json()


def run(action, percent=None, code=None):
    s = _session()
    base = f"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PACKAGE}/edits"
    edit = _ok(s.post(base, timeout=60), "open an edit")["id"]
    committed = False
    try:
        track = _ok(s.get(f"{base}/{edit}/tracks/{TRACK}", timeout=60), "read the track")
        print("Play now:")
        for row in describe(track):
            print("  " + row)
        if action == "show":
            return None, None
        body, after, said = plan(track, action, percent, code)
        print("Change:", said)
        _ok(s.put(f"{base}/{edit}/tracks/{TRACK}", json=body, timeout=60), "update the track")
        _ok(s.post(f"{base}/{edit}:commit", timeout=120), "commit the edit")
        committed = True
        check = _ok(s.post(base, timeout=60), "open an edit to check")["id"]
        try:
            again = _ok(s.get(f"{base}/{check}/tracks/{TRACK}", timeout=60), "read the track again")
            print("Play after:")
            for row in describe(again):
                print("  " + row)
        finally:
            s.delete(f"{base}/{check}", timeout=60)
        return after, said
    finally:
        if not committed:
            s.delete(f"{base}/{edit}", timeout=60)   # nothing changed on Play


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("action", choices=["show", "raise", "complete", "halt", "resume", "record-upload"])
    ap.add_argument("--percent", default=None)
    ap.add_argument("--code", default=None)
    ap.add_argument("--name", default=None)
    ap.add_argument("--app-version", default=APP_VERSION)
    a = ap.parse_args(argv)
    code = a.code.strip() if a.code and a.code.strip() else None
    percent = a.percent.strip() if a.percent and a.percent.strip() else None
    try:
        if a.action == "record-upload":
            if not (a.name and code and percent):
                raise RolloutError("record-upload needs --name, --code and --percent")
            d = record_upload(json.load(open(a.app_version)), a.name, code, percent)
        else:
            after, said = run(a.action, percent, code)
            if after is None:
                return 0
            d = app_version_after(json.load(open(a.app_version)), a.action, after)
            summary = os.environ.get("GITHUB_STEP_SUMMARY")
            if summary:
                with open(summary, "a") as f:
                    f.write(f"Play production: **{said}**\n")
            if d is None:
                print(f"{a.app_version}: unchanged")
                return 0
        with open(a.app_version, "w") as f:
            json.dump(d, f, indent=2)
            f.write("\n")
        print(f"{a.app_version} android:", json.dumps(d.get("android"), indent=2))
        return 0
    except RolloutError as e:
        print(f"::error::{e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
