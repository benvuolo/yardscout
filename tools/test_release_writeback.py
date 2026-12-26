#!/usr/bin/env python3
"""The last step of release-android.yml ("Commit version bump"), run as it
stands in the workflow against a small stand-in repository: a runner's shallow
copy of the built commit, while main has moved on.

2026-12-26: 1.13.9 was built from a release branch (the iPhone build's commit).
The step rebased onto main then; the shallow copy shared no history with it, so
it downloaded all of main (gigabytes) and would have ended in conflicts. The
upload was fine, the version had to be written down by hand.

Offline. python3 tools/test_release_writeback.py
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORKFLOW = os.path.join(ROOT, ".github", "workflows", "release-android.yml")
failed = 0


def check(ok, what, detail=""):
    global failed
    print(("PASS  " if ok else "FAIL  ") + what + ("" if ok else f"  {detail}"))
    failed += 0 if ok else 1


def step_script(name="Commit version bump"):
    """The step's `run: |` block, without its indentation."""
    lines = open(WORKFLOW, encoding="utf-8").read().split("\n")
    at = next(i for i, l in enumerate(lines) if l.strip() == f"- name: {name}")
    run = next(i for i in range(at, len(lines)) if lines[i].strip() == "run: |")
    pad = len(lines[run]) - len(lines[run].lstrip()) + 2
    body = []
    for l in lines[run + 1:]:
        if l.strip() and len(l) - len(l.lstrip()) < pad:
            break
        body.append(l[pad:])
    return "\n".join(body)


def git(cwd, *args):
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError(f"git {' '.join(args)}: {r.stderr[-400:]}")
    return r.stdout.strip()


def write(base, path, text):
    p = os.path.join(base, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, "w", encoding="utf-8").write(text)


def gradle(code, name):
    return f'android {{\n    defaultConfig {{\n        versionCode {code}\n        versionName "{name}"\n    }}\n}}\n'


VERSIONS = {"min": {"ios": "", "android": ""}, "message": "",
            "ios": {"latest": "1.13.8", "liveAt": "2026-12-24T09:22:14Z"},
            "android": {"latest": "1.13.8", "releasedAt": "2026-12-22T16:53:24Z"}}


def scene(tmp, on_branch, main_code=57):
    """origin.git with main moved on, and a runner's depth-1 copy of the built commit."""
    seed, origin, runner = (os.path.join(tmp, d) for d in ("seed", "origin.git", "runner"))
    os.makedirs(seed)
    git(seed, "init", "-q", "-b", "main")
    git(seed, "config", "user.name", "t")
    git(seed, "config", "user.email", "t@example.com")
    write(seed, "android/app/build.gradle", gradle(57, "1.13.9"))
    write(seed, "docs/app-version.json", json.dumps(VERSIONS, indent=2) + "\n")
    write(seed, "docs/data/inventory.json", '{"scan": 1}\n')
    os.makedirs(os.path.join(seed, "tools"))
    shutil.copy(os.path.join(ROOT, "tools", "play_rollout.py"), os.path.join(seed, "tools"))
    git(seed, "add", "-A")
    git(seed, "commit", "-q", "-m", "the built commit")
    if on_branch:
        git(seed, "checkout", "-q", "-b", "release/x")
        write(seed, "docs/note.txt", "only on the branch\n")
        git(seed, "add", "-A")
        git(seed, "commit", "-q", "-m", "release branch")
    built = git(seed, "rev-parse", "HEAD")
    git(seed, "checkout", "-q", "main")
    for n in (2, 3):
        write(seed, "docs/data/inventory.json", '{"scan": %d}\n' % n)
        git(seed, "commit", "-q", "-am", f"scan {n}")
    if main_code != 57:
        write(seed, "android/app/build.gradle", gradle(main_code, "1.14.0"))
        git(seed, "commit", "-q", "-am", "a newer build")
    git(tmp, "clone", "-q", "--bare", seed, origin)
    git(origin, "config", "uploadpack.allowAnySHA1InWant", "true")
    os.makedirs(runner)
    git(runner, "init", "-q")
    git(runner, "remote", "add", "origin", "file://" + origin)
    git(runner, "fetch", "-q", "--depth", "1", "origin", built)
    git(runner, "checkout", "-q", "--detach", built)
    # what the build leaves behind: the new version, changed and stray files
    write(runner, "android/app/build.gradle", gradle(58, "1.13.9"))
    write(runner, "whatsnew/whatsnew-en-US", "notes\n")
    return origin, runner


def run_step(runner, track="production", percent="20", code="58"):
    quick = os.path.join(os.path.dirname(runner), "bin")      # no waiting between the tries here
    os.makedirs(quick, exist_ok=True)
    write(quick, "sleep", "#!/bin/sh\nexit 0\n")
    os.chmod(os.path.join(quick, "sleep"), 0o755)
    env = {**os.environ, "TRACK": track, "PERCENT": percent, "VNAME": "1.13.9", "VCODE": code,
           "PATH": quick + os.pathsep + os.environ["PATH"]}
    return subprocess.run(["bash", "-c", step_script()], cwd=runner, env=env, capture_output=True, text=True, timeout=90)


def on_main(origin, path):
    return git(origin, "show", f"main:{path}")


for on_branch in (True, False):
    where = "built from a release branch" if on_branch else "built from main"
    with tempfile.TemporaryDirectory() as tmp:
        origin, runner = scene(tmp, on_branch)
        before = int(git(origin, "rev-list", "--count", "main"))
        r = run_step(runner)
        check(r.returncode == 0, f"{where}: the step ends well", (r.stdout + r.stderr)[-500:])
        check("versionCode 58" in on_main(origin, "android/app/build.gradle"), f"{where}: main has the new versionCode")
        a = json.loads(on_main(origin, "docs/app-version.json"))["android"]
        check(a.get("latest") == "1.13.8" and (a.get("pending") or {}).get("code") == 58 and a["pending"].get("rollout") == 20.0,
              f"{where}: 20% first is written down as pending, the banner's version stays", a)
        check('"scan": 3' in on_main(origin, "docs/data/inventory.json"), f"{where}: main's own files stay as they are")
        check(int(git(origin, "rev-list", "--count", "main")) == before + 1, f"{where}: exactly one new commit")
        names = git(origin, "show", "--name-only", "--format=%s", "main").split("\n")
        check(names[0] == "chore(release): Android versionCode 58 / 1.13.9 (production, 20% rollout)"
              and sorted(n for n in names[1:] if n) == ["android/app/build.gradle", "docs/app-version.json"],
              f"{where}: it holds only the two version files", names)
        check(int(git(runner, "rev-list", "--count", "HEAD")) <= 2, f"{where}: main's history was not downloaded")

with tempfile.TemporaryDirectory() as tmp:
    origin, runner = scene(tmp, True)
    r = run_step(runner, track="internal", percent="100")
    check(r.returncode == 0 and "versionCode 58" in on_main(origin, "android/app/build.gradle")
          and "pending" not in on_main(origin, "docs/app-version.json"),
          "internal track: the version goes to main, the app-version file is left alone", (r.stdout + r.stderr)[-500:])

with tempfile.TemporaryDirectory() as tmp:
    origin, runner = scene(tmp, True, main_code=60)
    r = run_step(runner)
    g = on_main(origin, "android/app/build.gradle")
    check(r.returncode == 0 and "versionCode 60" in g and '"1.14.0"' in g,
          "main already holds a higher versionCode: it is not turned back", (r.stdout + r.stderr)[-500:])

with tempfile.TemporaryDirectory() as tmp:
    # The first push is turned away, as when a scan pushes in the same second.
    origin, runner = scene(tmp, True)
    before = int(git(origin, "rev-list", "--count", "main"))
    hook = os.path.join(origin, "hooks", "update")
    write(origin, "hooks/update", '#!/bin/sh\n[ -e "$GIT_DIR/seen" ] && exit 0\ntouch "$GIT_DIR/seen"\nexit 1\n')
    os.chmod(hook, 0o755)
    r = run_step(runner)
    check(r.returncode == 0 and os.path.exists(os.path.join(origin, "seen"))
          and "versionCode 58" in on_main(origin, "android/app/build.gradle")
          and int(git(origin, "rev-list", "--count", "main")) == before + 1,
          "a push that is turned away once: tried again, still one commit", (r.stdout + r.stderr)[-500:])

print("ALL PASS" if not failed else f"{failed} FAILED")
sys.exit(1 if failed else 0)
