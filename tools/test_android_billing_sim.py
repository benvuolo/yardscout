#!/usr/bin/env python3
"""Android checkout, end to end against a scripted Google Play (2026-12-06).

Compiles the real PurchasesPlugin.java (with BillingRetry, ConnectionGate and
OfferChoice) against the real Play Billing classes plus small Android and
Capacitor stand-ins (tools/android_billing_sim/src), then runs BillingSim:
19 checkout cases on a virtual clock (calls at once share one connection,
Play's transient answers are retried, a payment Play recorded is not
reported as a failure, "already owned" turns Pro on, every call answered
exactly once). The plugin as shipped before the fix failed 15 of the 19.
Since 2026-12-29 also 8 cases of renewal(), which tells the app whether Pro
is set to renew (27 cases in all).

Needs javac/java and, the first time, the network: Play Billing's aar from
Google's Maven repository and org.json from Maven Central, checked against
the SHA-256 below and cached in ~/.cache/yardscout-android-sim (or
YS_SIM_CACHE). The billing version must match android/app/build.gradle.
Exits 1 with the reason when anything is missing (never counted as a pass).

Run: python3 tools/test_android_billing_sim.py
"""
from __future__ import annotations

import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PKG_MAIN = os.path.join(ROOT, "android/app/src/main/java/com/benvuolo/yardscout")
SIM_SRC = os.path.join(ROOT, "tools/android_billing_sim/src")
GRADLE = os.path.join(ROOT, "android/app/build.gradle")
PLUGIN_FILES = ["PurchasesPlugin", "BillingRetry", "ConnectionGate", "OfferChoice"]

BILLING_VERSION = "8.0.0"
DOWNLOADS = {
    "billing.aar": (
        f"https://dl.google.com/android/maven2/com/android/billingclient/billing/"
        f"{BILLING_VERSION}/billing-{BILLING_VERSION}.aar",
        "76b3d92c30d2d5e8d22599f8d9c6d46cda031f3477fcdf2732fe1a88748c4f75",
    ),
    "json.jar": (
        "https://repo1.maven.org/maven2/org/json/json/20240303/json-20240303.jar",
        "3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed",
    ),
}


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(cache: str, name: str) -> str:
    url, want = DOWNLOADS[name]
    path = os.path.join(cache, name)
    if os.path.exists(path) and sha256(path) == want:
        return path
    tmp = path + ".part"
    with urllib.request.urlopen(url, timeout=60) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f)
    got = sha256(tmp)
    if got != want:
        os.remove(tmp)
        raise RuntimeError(f"{name}: SHA-256 {got} is not the pinned {want}")
    os.replace(tmp, path)
    return path


def main() -> int:
    javac, java = shutil.which("javac"), shutil.which("java")
    if not javac or not java:
        print("FAIL  javac/java not found: cannot run the Android checkout simulation")
        return 1
    with open(GRADLE, encoding="utf-8") as f:
        m = re.search(r"com\.android\.billingclient:billing:([0-9.]+)", f.read())
    if not m or m.group(1) != BILLING_VERSION:
        print(f"FAIL  the app uses Play Billing {m.group(1) if m else '?'}, the simulation {BILLING_VERSION}: "
              "update BILLING_VERSION and its SHA-256 here, then re-check FakeBillingClient")
        return 1
    cache = os.environ.get("YS_SIM_CACHE") or os.path.expanduser("~/.cache/yardscout-android-sim")
    os.makedirs(cache, exist_ok=True)
    try:
        aar = fetch(cache, "billing.aar")
        json_jar = fetch(cache, "json.jar")
    except Exception as e:  # network, proxy, hash
        print(f"FAIL  could not get the Play Billing / org.json jars: {e}")
        return 1
    classes = os.path.join(cache, f"billing-{BILLING_VERSION}-classes.jar")
    if not os.path.exists(classes):
        with zipfile.ZipFile(aar) as z, open(classes + ".part", "wb") as out:
            out.write(z.read("classes.jar"))
        os.replace(classes + ".part", classes)
    cp = os.pathsep.join([classes, json_jar])

    srcs = [os.path.join(PKG_MAIN, c + ".java") for c in PLUGIN_FILES]
    for d, _, files in os.walk(SIM_SRC):
        srcs += [os.path.join(d, f) for f in files if f.endswith(".java")]
    with tempfile.TemporaryDirectory() as out:
        r = subprocess.run([javac, "-encoding", "UTF-8", "-Xlint:all", "-Werror", "-d", out, "-cp", cp] + srcs,
                           capture_output=True, text=True)
        if r.returncode != 0:
            print("FAIL  compile\n" + "\n".join(l for l in (r.stdout + r.stderr).splitlines()
                                              if not l.startswith("Picked up")))
            return 1
        r = subprocess.run([java, "-Dstdout.encoding=UTF-8", "-cp", os.pathsep.join([out, cp]),
                            "com.benvuolo.yardscout.BillingSim"], capture_output=True, text=True,
                           encoding="utf-8")
        text = "\n".join(l for l in (r.stdout + r.stderr).splitlines() if not l.startswith("Picked up"))
        print(text)
        return 0 if r.returncode == 0 and "\nPASS  " in "\n" + text else 1


if __name__ == "__main__":
    sys.exit(main())
