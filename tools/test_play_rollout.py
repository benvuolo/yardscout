#!/usr/bin/env python3
"""Offline tests for tools/play_rollout.py (staged Android rollouts).

No network: the Play track is a dict shaped like the API's answer.

  python3 tools/test_play_rollout.py
"""
import copy
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import play_rollout as pr  # noqa: E402

FAILS = []


def check(name, cond, detail=""):
    print(("PASS  " if cond else "FAIL  ") + name + (f"  ({detail})" if detail and not cond else ""))
    if not cond:
        FAILS.append(name)


def raises(name, fn, needle):
    try:
        fn()
    except pr.RolloutError as e:
        check(name, needle in str(e), str(e))
        return
    check(name, False, "no error")


OLD = {"name": "1.13.7 (51)", "versionCodes": ["51"], "status": "completed",
       "releaseNotes": [{"language": "en-US", "text": "Ram watches"}]}
NEW = {"name": "1.13.8 (52)", "versionCodes": ["52"], "status": "inProgress", "userFraction": 0.2,
       "releaseNotes": [{"language": "en-US", "text": "Faster cars list"}]}


def track(*releases):
    return {"track": "production", "releases": [copy.deepcopy(r) for r in releases]}


AV = {"min": {"ios": "", "android": ""}, "message": "",
      "ios": {"latest": "1.13.5"},
      "android": {"latest": "1.13.7", "releasedAt": "2026-12-13T17:52:53Z",
                  "pending": {"version": "1.13.8", "code": 52, "uploadedAt": "2026-12-20T10:00:00Z", "rollout": 20.0}}}

# --- version names ---
check("version from releaseName '1.13.8 (52)'", pr.version_of({"name": "1.13.8 (52)"}) == "1.13.8")
check("version from a bare name", pr.version_of({"name": "1.14"}) == "1.14")
check("no version from an empty name", pr.version_of({}) is None)

# --- raise ---
t = track(NEW, OLD)
body, after, said = pr.plan(t, "raise", "50")
check("raise: the staged release goes to 50%", after["userFraction"] == 0.5 and after["status"] == "inProgress")
check("raise: the track keeps both releases, the completed one untouched",
      len(body["releases"]) == 2 and body["releases"][1] == OLD)
check("raise: name and release notes kept", after["name"] == NEW["name"] and after["releaseNotes"] == NEW["releaseNotes"])
check("raise: the track read is not modified", t["releases"][0]["userFraction"] == 0.2)
check("raise: the sentence says from and to", "20% -> 50%" in said, said)
raises("raise to the same share is refused", lambda: pr.plan(track(NEW, OLD), "raise", "20"), "already at 20%")
raises("raise to less is refused", lambda: pr.plan(track(NEW, OLD), "raise", "10"), "already at 20%")
raises("raise to 100 points to complete", lambda: pr.plan(track(NEW, OLD), "raise", "100"), "use complete")
raises("raise without a number is refused", lambda: pr.plan(track(NEW, OLD), "raise", "lots"), "must be a number")
raises("raise a halted release is refused", lambda: pr.plan(track(dict(NEW, status="halted"), OLD), "raise", "50"), "resume it first")

# --- complete ---
body, after, said = pr.plan(track(NEW, OLD), "complete", code="52")
check("complete: status completed, no share", after["status"] == "completed" and "userFraction" not in after)
check("complete: only the completed release is sent (a track holds one)",
      len(body["releases"]) == 1 and body["releases"][0]["versionCodes"] == ["52"])
check("complete: release notes kept", after["releaseNotes"] == NEW["releaseNotes"])
body, after, _ = pr.plan(track(dict(NEW, status="halted"), OLD), "complete")
check("complete: a halted release can be completed", after["status"] == "completed")
raises("complete: the wrong versionCode is refused", lambda: pr.plan(track(NEW, OLD), "complete", code="53"), "no versionCode 53")
raises("complete: nothing staged is refused", lambda: pr.plan(track(OLD), "complete"), "no release is in a staged rollout")

# --- halt / resume ---
body, after, said = pr.plan(track(NEW, OLD), "halt")
check("halt: status halted, share kept", after["status"] == "halted" and after["userFraction"] == 0.2)
check("halt: both releases kept", len(body["releases"]) == 2)
raises("halt a halted release is refused", lambda: pr.plan(track(dict(NEW, status="halted"), OLD), "halt"), "nothing to halt")
body, after, said = pr.plan(track(dict(NEW, status="halted"), OLD), "resume")
check("resume: back in progress at the old share", after["status"] == "inProgress" and after["userFraction"] == 0.2)
body, after, said = pr.plan(track(dict(NEW, status="halted"), OLD), "resume", "10")
check("resume --percent 10: in progress at 10%", after["userFraction"] == 0.1)
raises("resume a release that is rolling out is refused", lambda: pr.plan(track(NEW, OLD), "resume"), "not halted")
two = track(NEW, dict(NEW, name="1.13.9 (53)", versionCodes=["53"]))
raises("two staged releases need --code", lambda: pr.plan(two, "halt"), "name one with --code")
check("two staged releases: --code picks one", pr.plan(two, "halt", code="53")[1]["versionCodes"] == ["53"])

# --- docs/app-version.json ---
done = pr.app_version_after(AV, "complete", dict(NEW, status="completed"), now="2026-12-21T09:00:00Z")
check("complete: the banner version becomes the release's", done["android"]["latest"] == "1.13.8")
check("complete: the 48 h review hold counts from the upload", done["android"]["releasedAt"] == "2026-12-20T10:00:00Z")
check("complete: pending is gone", "pending" not in done["android"])
check("complete: iOS and min untouched", done["ios"] == AV["ios"] and done["min"] == AV["min"])
check("complete: the input is not modified", AV["android"]["latest"] == "1.13.7" and "pending" in AV["android"])
nopend = copy.deepcopy(AV); nopend["android"].pop("pending")
done = pr.app_version_after(nopend, "complete", dict(NEW, status="completed"), now="2026-12-21T09:00:00Z")
check("complete without a pending record: hold counts from now",
      done["android"]["latest"] == "1.13.8" and done["android"]["releasedAt"] == "2026-12-21T09:00:00Z")
up = pr.app_version_after(AV, "raise", dict(NEW, userFraction=0.5))
check("raise: pending share updated, banner unchanged",
      up["android"]["pending"]["rollout"] == 50 and up["android"]["latest"] == "1.13.7")
h = pr.app_version_after(AV, "halt", dict(NEW, status="halted"))
check("halt: pending marked halted, banner unchanged", h["android"]["pending"].get("halted") is True and h["android"]["latest"] == "1.13.7")
r = pr.app_version_after(h, "resume", dict(NEW, status="inProgress", userFraction=0.1))
check("resume: halted mark cleared, share updated", "halted" not in r["android"]["pending"] and r["android"]["pending"]["rollout"] == 10)
check("raise for another versionCode: file unchanged", pr.app_version_after(AV, "raise", dict(NEW, versionCodes=["60"])) is None)

# --- record-upload (release-android.yml) ---
rec = pr.record_upload(nopend, "1.13.8", "52", "20", now="2026-12-20T10:00:00Z")
check("staged upload: pending recorded, banner unchanged",
      rec["android"]["pending"] == {"version": "1.13.8", "code": 52, "uploadedAt": "2026-12-20T10:00:00Z", "rollout": 20.0}
      and rec["android"]["latest"] == "1.13.7")
rec = pr.record_upload(AV, "1.13.8", "52", "100", now="2026-12-20T10:00:00Z")
check("everyone at once: banner set now, pending cleared",
      rec["android"]["latest"] == "1.13.8" and rec["android"]["releasedAt"] == "2026-12-20T10:00:00Z" and "pending" not in rec["android"])

print(f"\n{len(FAILS)} failure(s)" if FAILS else "\nALL PASS")
sys.exit(1 if FAILS else 0)
