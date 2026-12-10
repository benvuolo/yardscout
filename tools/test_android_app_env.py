#!/usr/bin/env python3
"""Store test devices are not customers (2026-12-10, app 1.13.7).

Google Play's pre-launch report installs every Android upload on Firebase
Test Lab phones and taps through the app; 1.13.6's run was counted as 17
first visits, 15 Pro sheet opens and 14 Play failure codes. The AppEnv plugin
tells the web shell whether it runs on such a phone, and the web shell then
counts nothing (backend/test/funnel_counters_unit.mjs, "test device").

1. Compiles the real AppEnvPlugin.java against small Android and Capacitor
   stand-ins (tools/android_app_env_sim/src) and runs AppEnvSim: a Test Lab
   phone ("firebase.test.lab" = "true") answers { testDevice: true }; no
   setting, any other value, a read that throws or no context answers false;
   every call is answered exactly once; Capacitor finds it as "AppEnv".
2. Reads the shells' sources: Android registers AppEnvPlugin before
   super.onCreate (MainActivity.java); iPhone registers its AppEnvPlugin
   (MainViewController.swift), named AppEnv with a testDevice method that
   answers from the sandbox receipt (TestFlight, App Review).

Needs javac/java only (no Android SDK, no network). Exits 1 with the reason
when anything is missing (never counted as a pass).

Run: python3 tools/test_android_app_env.py
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PKG_MAIN = os.path.join(ROOT, "android/app/src/main/java/com/benvuolo/yardscout")
SIM_SRC = os.path.join(ROOT, "tools/android_app_env_sim/src")
MAIN_ACTIVITY = os.path.join(PKG_MAIN, "MainActivity.java")
IOS_MAIN = os.path.join(ROOT, "ios/App/App/MainViewController.swift")

failures = 0


def check(name: str, ok: bool, detail: str = "") -> None:
    global failures
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f" — {detail}"))
    if not ok:
        failures += 1


def run_sim() -> None:
    javac, java = shutil.which("javac"), shutil.which("java")
    if not javac or not java:
        check("javac/java present", False, "cannot compile AppEnvPlugin.java")
        return
    srcs = [os.path.join(PKG_MAIN, "AppEnvPlugin.java")]
    for d, _, files in os.walk(SIM_SRC):
        srcs += [os.path.join(d, f) for f in files if f.endswith(".java")]
    with tempfile.TemporaryDirectory() as out:
        r = subprocess.run([javac, "-encoding", "UTF-8", "-Xlint:all", "-Werror", "-d", out] + srcs,
                           capture_output=True, text=True)
        if r.returncode != 0:
            check("AppEnvPlugin.java compiles", False,
                  "\n".join(l for l in (r.stdout + r.stderr).splitlines() if not l.startswith("Picked up")))
            return
        r = subprocess.run([java, "-Dstdout.encoding=UTF-8", "-cp", out, "com.benvuolo.yardscout.AppEnvSim"],
                           capture_output=True, text=True, encoding="utf-8")
        text = "\n".join(l for l in (r.stdout + r.stderr).splitlines() if not l.startswith("Picked up"))
        print(text)
        if r.returncode != 0 or "\nALL PASS" not in "\n" + text:
            check("AppEnvSim", False, f"exit {r.returncode}")


def read(path: str) -> str:
    with open(path, encoding="utf-8") as f:
        return f.read()


def check_registration() -> None:
    act = read(MAIN_ACTIVITY)
    reg = act.find("registerPlugin(AppEnvPlugin.class);")
    sup = act.find("super.onCreate(")
    check("Android: MainActivity registers AppEnvPlugin before super.onCreate", 0 <= reg < sup, f"register at {reg}, super.onCreate at {sup}")

    swift = read(IOS_MAIN)
    check("iPhone: MainViewController registers AppEnvPlugin()", "bridge?.registerPluginInstance(AppEnvPlugin())" in swift)
    m = re.search(r"public class AppEnvPlugin: CAPPlugin, CAPBridgedPlugin \{(.*?)\n\}", swift, re.S)
    body = m.group(1) if m else ""
    check("iPhone: the plugin is named AppEnv, like Android's", 'public let jsName = "AppEnv"' in body, body[:200])
    check("iPhone: it offers testDevice as a promise",
          'CAPPluginMethod(name: "testDevice", returnType: CAPPluginReturnPromise)' in body and "@objc func testDevice(_ call: CAPPluginCall)" in body)
    check("iPhone: a sandbox receipt (TestFlight, App Review) answers testDevice true, anything else false",
          'lastPathComponent' in body and 'call.resolve(["testDevice": receipt == "sandboxReceipt"])' in body, body[-300:])


def main() -> int:
    run_sim()
    check_registration()
    print("\nALL PASS" if failures == 0 else f"\n{failures} FAILURES")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
