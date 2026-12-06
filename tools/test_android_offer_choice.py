#!/usr/bin/env python3
"""Offline tests of the plain-Java parts of the Android purchase plugin:
the Play offer choice (OfferChoice.java), and since 2026-12-06 the retry rule
(BillingRetry.java) and the shared connection (ConnectionGate.java).

Compiles OfferChoice.java and its JUnit 4 test with javac into a temporary
directory and runs them with JUnitCore: the Pro button buys the free-trial
offer's token when Play lists one for this user, else the base plan's. No
Android SDK and no network: JUnit 4 comes from a local jar (Gradle's own
lib folder, the Gradle or Maven cache, or JUNIT_JAR). Exits 1 with the
reason when javac or JUnit is missing (counted as a failure, never a pass).

Run: python3 tools/test_android_offer_choice.py
"""
from __future__ import annotations

import glob
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PKG_MAIN = os.path.join(ROOT, "android/app/src/main/java/com/benvuolo/yardscout")
PKG_TEST = os.path.join(ROOT, "android/app/src/test/java/com/benvuolo/yardscout")
# (class under test, its JUnit test, what a pass means)
SUITES = [
    ("OfferChoice", "OfferChoiceTest", "Play offer token: trial offer when listed, else the base plan"),
    ("BillingRetry", "BillingRetryTest", "transient Play answers retried twice with a pause; product read reused 15 min"),
    ("ConnectionGate", "ConnectionGateTest", "one Play connection attempt shared by every waiting call"),
]


def find_jar(pattern_names: list[str]) -> str | None:
    home = os.path.expanduser("~")
    roots = ["/opt/gradle*/lib", f"{home}/.gradle/caches/modules-2/files-2.1/*/*/*/*",
             f"{home}/.m2/repository/*/*/*", "/usr/share/java"]
    for name in pattern_names:
        for r in roots:
            hits = sorted(glob.glob(os.path.join(r, name)))
            if hits:
                return hits[-1]
    return None


def main() -> int:
    javac, java = shutil.which("javac"), shutil.which("java")
    if not javac or not java:
        print("FAIL  javac/java not found: cannot compile the Android offer choice offline")
        return 1
    junit = os.environ.get("JUNIT_JAR") or find_jar(["junit-4*.jar"])
    ham = os.environ.get("HAMCREST_JAR") or find_jar(["hamcrest-core-1*.jar", "hamcrest-2*.jar", "hamcrest-*.jar"])
    if not junit or not ham:
        print(f"FAIL  JUnit 4 / hamcrest jar not found (junit={junit}, hamcrest={ham}); set JUNIT_JAR and HAMCREST_JAR")
        return 1
    cp = os.pathsep.join([junit, ham])
    srcs = [os.path.join(PKG_MAIN, c + ".java") for c, _, _ in SUITES]
    tests = [os.path.join(PKG_TEST, t + ".java") for _, t, _ in SUITES]
    failed = 0
    with tempfile.TemporaryDirectory() as out:
        r = subprocess.run([javac, "-d", out, "-cp", cp, *srcs, *tests], capture_output=True, text=True)
        if r.returncode != 0:
            print("FAIL  javac\n" + r.stdout + r.stderr)
            return 1
        for _, test, what in SUITES:
            r = subprocess.run([java, "-cp", os.pathsep.join([out, cp]), "org.junit.runner.JUnitCore",
                                "com.benvuolo.yardscout." + test], capture_output=True, text=True)
            text = (r.stdout + r.stderr).strip()
            lines = [l for l in text.splitlines() if not l.startswith("Picked up ")]
            print("\n".join(lines))
            if r.returncode != 0:
                print(f"FAIL  {test}")
                failed += 1
            else:
                print(f"PASS  {test} ({what})")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
