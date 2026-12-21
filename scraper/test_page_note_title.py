#!/usr/bin/env python3
"""The page a reader could not use is named in the log (2026-12-21).

Since about 12-14, nine yards fail only from the scan's runners: Barry's,
Midwest Pull N Save, DIY Auto Parts, Sunshine (HTTP 200, 7-12 KB page that
opens '<!DOCTYPE html> <html lang="en"> <head> <meta charset="utf8">'), Parts
Galore, C&C, Recyc-Auto, Rupert's and Chuck & Eddie's. The same URLs with the
same headers, fetched once each from a session container on 12-21, gave the
full inventories, and the unchanged readers parsed all nine. So no layout
changed; something in front of the sites answers the runners differently.
The opening bytes are boilerplate, so the log now also carries the page's
<title>, and the five readers that logged only "not found" now log HTTP
status, size, first bytes and title too. Nothing is retried or worked
around (rule 2): the readers still return no cars and send no extra requests.

BLOCK below is made up: its first bytes are the ones the 12-21 12:37 UTC scan
logged; the title and body are assumed (the runner's page was never seen).
Run:  python3 scraper/test_page_note_title.py   (offline)"""
import contextlib
import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

fails = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)


BLOCK = ('<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf8">\n'
         '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
         '<title>\n  Access   denied\n</title>\n</head><body><p>Example block page</p>'
         + "<!-- pad -->" * 500 + "</body></html>")

# --- the helper ---------------------------------------------------------------
note = js._unexpected_page_note(200, BLOCK)
check("note carries status, size and first bytes",
      note.startswith(f"HTTP 200, {len(BLOCK)}b: '<!DOCTYPE html> <html lang=\"en\"> <head> <meta charset=\"utf8\">"),
      note)
check("note carries the page title, whitespace collapsed", note.endswith(", title 'Access denied'"), note)
check("no title -> no title part",
      "title" not in js._unexpected_page_note(200, "<html><body>x</body></html>"))
check("empty title -> no title part",
      ", title" not in js._unexpected_page_note(200, "<html><title> </title></html>"))
check("title is capped at 80 characters",
      js._unexpected_page_note(200, "<title>" + "A" * 300 + "</title>").endswith("'" + "A" * 80 + "'"))
check("a title far down the page is not searched (first 20,000 chars only)",
      ", title" not in js._unexpected_page_note(200, " " * 20001 + "<title>late</title>"))
check("the SiteGround bot-check wording still works",
      "bot check" in js._unexpected_page_note(
          202, '<html><head><meta http-equiv="refresh" content="0;/.well-known/sgcaptcha/"></head></html>'))


# --- the readers, fed the block page ------------------------------------------
class FakeResponse:
    def __init__(self, text, status=200):
        self.text, self.status_code, self.content = text, status, text.encode()
        self.headers, self.url = {}, ""

    def raise_for_status(self):
        if self.status_code >= 400:
            raise js.requests.HTTPError(f"HTTP {self.status_code}")


calls = []


def fake_get(url, *a, **kw):
    calls.append(url)
    return FakeResponse(BLOCK)


class FakeSession:
    def __init__(self):
        self.headers = {}
        self.cookies = js.requests.cookies.RequestsCookieJar()

    def get(self, url, *a, **kw):
        return fake_get(url)

    def post(self, url, *a, **kw):
        calls.append(url)
        return FakeResponse("0", 400)

    def mount(self, *a, **kw):
        pass

    def close(self):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


real = (js.requests.get, js.requests.Session, js._indep_cache_raw, js.time.sleep)
js.requests.get = fake_get
js.requests.Session = FakeSession
js._indep_cache_raw = lambda *a, **k: None
js.time.sleep = lambda *a, **k: None
try:
    cases = [
        ("Parts Galore", js.fetch_partsgalore_inventory, 1),
        ("C&C", js.fetch_candc_inventory, 1),
        ("Recyc-Auto", js.fetch_recycauto_inventory, 1),
        ("Rupert's", js.fetch_ruperts_inventory, 2),          # its existing one retry
        ("Chuck & Eddie's", lambda: js.fetch_yardconnect_site("chuckeddies"), None),
        ("Barry's (CRUSH table)", js.fetch_barrys_inventory, 1),
    ]
    for name, fn, want_calls in cases:
        calls.clear()
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            out = fn()
        log = err.getvalue()
        check(f"{name}: no cars from the block page", out == [], len(out))
        check(f"{name}: log names status and title",
              "HTTP 200" in log and "title 'Access denied'" in log, log)
        if want_calls is not None:
            check(f"{name}: {want_calls} request(s), as before", len(calls) == want_calls, calls)
        else:
            inv = [c for c in calls if "vehicle-inventory" in c]
            check(f"{name}: inventory page asked at most twice, as before", 1 <= len(inv) <= 2, calls)
finally:
    js.requests.get, js.requests.Session, js._indep_cache_raw, js.time.sleep = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
