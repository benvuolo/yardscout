#!/usr/bin/env python3
"""Offline test of the Play offer choice (android/.../OfferChoice.java).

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
SRC = os.path.join(ROOT, "android/app/src/main/java/com/benvuolo/yardscout/OfferChoice.java")
TEST = os.path.join(ROOT, "android/app/src/test/java/com/benvuolo/yardscout/OfferChoiceTest.java")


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
    with tempfile.TemporaryDirectory() as out:
        r = subprocess.run([javac, "-d", out, "-cp", cp, SRC, TEST], capture_output=True, text=True)
        if r.returncode != 0:
            print("FAIL  javac\n" + r.stdout + r.stderr)
            return 1
        r = subprocess.run([java, "-cp", os.pathsep.join([out, cp]), "org.junit.runner.JUnitCore",
                            "com.benvuolo.yardscout.OfferChoiceTest"], capture_output=True, text=True)
        text = (r.stdout + r.stderr).strip()
        lines = [l for l in text.splitlines() if not l.startswith("Picked up ")]
        print("\n".join(lines))
        if r.returncode != 0:
            print("FAIL  OfferChoiceTest")
            return 1
    print("PASS  OfferChoiceTest (Play offer token: trial offer when listed, else the base plan)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
