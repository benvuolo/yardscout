#!/usr/bin/env python3
"""Offline test of tools/asc_beta_info.py against a fake App Store Connect.

No network and no real key: a throwaway P-256 key signs the token. Checks
the dry run changes nothing, apply sets the text once and reads it back, a
bad text file stops before any call, errors fail loudly, and nothing secret
or any email address reaches the output. Run: python3 tools/test_asc_beta_info.py
"""
import json
import os
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asc_beta_info as abi  # noqa: E402

import jwt  # noqa: E402
from cryptography.hazmat.primitives import serialization  # noqa: E402
from cryptography.hazmat.primitives.asymmetric import ec  # noqa: E402

PASS = FAIL = 0


def check(name, ok, detail=""):
    global PASS, FAIL
    if ok:
        PASS += 1
        print(f"  PASS {name}")
    else:
        FAIL += 1
        print(f"  FAIL {name} {detail}")


KEY = ec.generate_private_key(ec.SECP256R1())
PEM = KEY.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                        serialization.NoEncryption()).decode()
PEM_BODY = PEM.splitlines()[1]
ENV = {"ASC_KEY_ID": "TESTKEY123", "ASC_ISSUER_ID": "0000-issuer-test",
       "ASC_P8": PEM.replace("\n", "\\n"),   # as a one-line secret, the way the workflow may get it
       "BUNDLE_ID": "com.benvuolo.yardscout"}
FEEDBACK = "feedback-person@example.com"
OLD = "Blah blah testing testing"


class Resp:
    def __init__(self, status, body):
        self.status_code = status
        self.text = json.dumps(body) if body is not None else ""
        self._body = body

    def json(self):
        return self._body


class FakeASC:
    """Just enough of the API: one app, its beta localizations, one build."""

    def __init__(self, locs=None, sticky=False, patch_status=200, whats_new="Check the Pro price."):
        self.locs = [dict(l) for l in (locs if locs is not None else
                     [{"id": "loc-1", "locale": "en-US", "description": OLD, "feedbackEmail": FEEDBACK}])]
        self.sticky = sticky            # the server ignores changes (read-back must catch it)
        self.patch_status = patch_status
        self.whats_new = whats_new
        self.calls = []
        self.tokens = []

    def _auth(self, headers):
        self.tokens.append(headers["Authorization"].split(" ", 1)[1])

    def _loc_json(self, l):
        return {"type": "betaAppLocalizations", "id": l["id"],
                "attributes": {"locale": l["locale"], "description": l["description"],
                               "feedbackEmail": l.get("feedbackEmail")}}

    def get(self, url, headers=None, params=None, timeout=None):
        self._auth(headers)
        self.calls.append(("GET", url.replace(abi.API, ""), params))
        path = url.replace(abi.API, "")
        if path == "/apps":
            return Resp(200, {"data": [{"type": "apps", "id": "app-1"}]})
        if path == "/betaAppLocalizations":
            assert params["filter[app]"] == "app-1"
            return Resp(200, {"data": [self._loc_json(l) for l in self.locs]})
        if path == "/builds":
            return Resp(200, {"data": [{"type": "builds", "id": "build-50", "attributes": {"version": "50"},
                                        "relationships": {"preReleaseVersion": {"data": {"type": "preReleaseVersions", "id": "pre-1"}}}}],
                              "included": [{"type": "preReleaseVersions", "id": "pre-1", "attributes": {"version": "1.13.7"}}]})
        if path == "/builds/build-50/betaBuildLocalizations":
            data = [] if self.whats_new is None else [
                {"type": "betaBuildLocalizations", "id": "bbl-1", "attributes": {"locale": "en-US", "whatsNew": self.whats_new}}]
            return Resp(200, {"data": data})
        return Resp(404, {"errors": [{"detail": f"no route {path}"}]})

    def patch(self, url, headers=None, json=None, timeout=None):
        self._auth(headers)
        self.calls.append(("PATCH", url.replace(abi.API, ""), json))
        if self.patch_status >= 300:
            return Resp(self.patch_status, {"errors": [{"status": str(self.patch_status), "detail": "An attribute value is invalid."}]})
        lid = url.rsplit("/", 1)[1]
        for l in self.locs:
            if l["id"] == lid and not self.sticky:
                l["description"] = json["data"]["attributes"]["description"]
        return Resp(200, {"data": {"type": "betaAppLocalizations", "id": lid}})

    def post(self, url, headers=None, json=None, timeout=None):
        self._auth(headers)
        self.calls.append(("POST", url.replace(abi.API, ""), json))
        a = json["data"]["attributes"]
        if not self.sticky:
            self.locs.append({"id": "loc-new", "locale": a["locale"], "description": a["description"]})
        return Resp(201, {"data": {"type": "betaAppLocalizations", "id": "loc-new"}})

    def writes(self):
        return [c for c in self.calls if c[0] in ("PATCH", "POST")]


def text_file(content):
    f = tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8")
    f.write(content)
    f.close()
    return f.name


def go(fake, apply, content="New text for testers.\n\nSecond paragraph."):
    lines = []
    env = dict(ENV, APPLY="true" if apply else "false")
    path = text_file(content)
    try:
        rc = abi.run(fake, env, text_path=path, out=lines.append)
        err = None
    except abi.Fail as e:
        rc, err = 1, str(e)
    finally:
        os.unlink(path)
    return rc, "\n".join(lines), err


def no_leaks(name, out, fake):
    check(f"{name}: no key, issuer, token or email in output",
          PEM_BODY not in out and ENV["ASC_ISSUER_ID"] not in out and FEEDBACK not in out
          and not any(t in out for t in fake.tokens), out)


print("1. dry run")
f = FakeASC()
rc, out, err = go(f, apply=False)
check("returns 0", rc == 0 and err is None, err)
check("prints the current description", f"en-US: {OLD!r}" in out, out)
check("prints the newest build and its What to Test", "newest build 1.13.7 (50) What to Test en-US: 'Check the Pro price.'" in out, out)
check("says nothing changed", "dry run" in out and "nothing changed" in out, out)
check("no write calls", f.writes() == [], f.writes())
no_leaks("dry run", out, f)

print("2. apply, text differs")
f = FakeASC()
rc, out, err = go(f, apply=True)
w = f.writes()
check("returns 0", rc == 0 and err is None, err)
check("exactly one PATCH to the en-US localization", len(w) == 1 and w[0][0] == "PATCH" and w[0][1] == "/betaAppLocalizations/loc-1", w)
body = w[0][2]["data"] if w else {}
check("PATCH body: type, id, description only",
      body.get("type") == "betaAppLocalizations" and body.get("id") == "loc-1"
      and body.get("attributes") == {"description": "New text for testers.\n\nSecond paragraph."}, body)
check("read back after the change", [c[1] for c in f.calls].count("/betaAppLocalizations") == 2, f.calls)
check("prints the new text", "set beta app description en-US: 'New text for testers." in out, out)
no_leaks("apply", out, f)

print("3. apply, text already matches")
f = FakeASC(locs=[{"id": "loc-1", "locale": "en-US", "description": "Same text.\n"}])
rc, out, err = go(f, apply=True, content="Same text.")
check("returns 0 and writes nothing", rc == 0 and f.writes() == [], (rc, f.writes()))
check("says it already matches", "already matches the file" in out, out)

print("4. apply, no en-US localization yet")
f = FakeASC(locs=[{"id": "loc-fr", "locale": "fr-FR", "description": "Bonjour"}])
rc, out, err = go(f, apply=True)
w = f.writes()
check("returns 0", rc == 0 and err is None, err)
check("one POST that creates en-US for this app",
      len(w) == 1 and w[0][0] == "POST" and w[0][2]["data"]["attributes"]["locale"] == "en-US"
      and w[0][2]["data"]["relationships"]["app"]["data"] == {"type": "apps", "id": "app-1"}, w)
check("the other locale is left alone", f.locs[0]["description"] == "Bonjour", f.locs)

print("5. apply, the server keeps the old text")
f = FakeASC(sticky=True)
rc, out, err = go(f, apply=True)
check("fails on the read-back", rc == 1 and err and "does not match" in err, err)

print("6. apply, Apple refuses the change")
f = FakeASC(patch_status=409)
rc, out, err = go(f, apply=True)
check("fails with the HTTP status", rc == 1 and err and "HTTP 409" in err, err)

print("7. a bad text file stops before any call")
for label, content in (("empty", "  \n"), ("too long", "x" * (abi.MAX_LEN + 1))):
    f = FakeASC()
    rc, out, err = go(f, apply=True, content=content)
    check(f"{label}: fails with no call made", rc == 1 and f.calls == [], (err, f.calls))
f = FakeASC()
rc, out, err = go(f, apply=False, content="")
check("dry run does not read the file", rc == 0, err)

print("8. no What to Test on the newest build")
f = FakeASC(whats_new=None)
rc, out, err = go(f, apply=False)
check("says none set", "newest build 1.13.7 (50) What to Test: none set" in out, out)

print("9. the token")
f = FakeASC()
go(f, apply=False)
tok = f.tokens[0]
hdr = jwt.get_unverified_header(tok)
claims = jwt.decode(tok, KEY.public_key(), algorithms=["ES256"], audience="appstoreconnect-v1")
check("ES256 with the key id", hdr.get("alg") == "ES256" and hdr.get("kid") == "TESTKEY123", hdr)
check("issuer, audience and a 15-minute life", claims["iss"] == ENV["ASC_ISSUER_ID"]
      and claims["exp"] - claims["iat"] == 900, claims)

print("10. the real text file")
text = abi.load_text()
check("loads, within the limit", 0 < len(text) <= abi.MAX_LEN, len(text))
check("no placeholder left", "blah" not in text.lower() and "lorem" not in text.lower(), text)
check("names the app", "YardScout" in text, text)

print(f"\n{PASS} passed, {FAIL} failed")
sys.exit(1 if FAIL else 0)
