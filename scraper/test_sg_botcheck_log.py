#!/usr/bin/env python3
"""Host bot-check pages are named in the log (2026-12-14). Four SiteGround-
hosted yards (Pull-N-Save, Route 34, Bevell's, Budget Winter Garden) stopped
reading from the scan's runners; the host answered with a tiny self-reloading
page (HTTP 202, meta refresh). Readers logged "layout changed?". Now the log
line also carries HTTP status, size, the first bytes, and says when it is the
host's bot check. Nothing is retried or worked around (rule 2): the readers
still return no cars and make no extra requests.
The page below starts with the bytes the 2026-12-14 11:23 UTC scan logged for
Pull-N-Save; its tail (the refresh target) is assumed.
Run:  python3 scraper/test_sg_botcheck_log.py   (offline)"""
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


BOT = ('<html><head><link rel="icon" href="data:;"><meta http-equiv="refresh" '
       'content="0;/.well-known/sgcaptcha/?r=%2Finventory%2F&y=abc"></head><body></body></html>')
note = js._unexpected_page_note(202, BOT)
check("202 self-reloading page -> named as the host's bot check, with status and size",
      note.startswith("HTTP 202, ") and "bot check" in note and "not worked around" in note, note)
check("a normal page without the table -> status and bytes only, no bot-check claim",
      "bot check" not in js._unexpected_page_note(200, "<html><body>Inventory coming soon</body></html>"))
check("a large 202 page is not called a bot check by size alone",
      "bot check" not in js._unexpected_page_note(202, "<html>" + "x" * 5000 + "</html>"))
check("'sgcaptcha' anywhere -> bot check", "bot check" in js._unexpected_page_note(200, "...sgcaptcha..."))


class FakeResponse:
    def __init__(self, text, status=200):
        self.text, self.status_code, self.content = text, status, text.encode()

    def raise_for_status(self):
        if self.status_code >= 400:
            raise js.requests.HTTPError(f"HTTP {self.status_code}")


calls = []


def fake_get(url, headers=None, timeout=None, **kw):
    calls.append(url)
    return FakeResponse(BOT, 202)


real = (js.requests.get, js._indep_cache_raw)
js.requests.get = fake_get
js._indep_cache_raw = lambda *a, **k: None
try:
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        out = js.fetch_route34_inventory()
    log = err.getvalue()
    check("Route 34 (static table) on the bot page: no cars, one request",
          out == [] and len(calls) == 1, (len(out), calls))
    check("...and the log says it was the host's bot check", "bot check" in log and "HTTP 202" in log, log)
    calls.clear()
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        out = js.fetch_bevells_inventory()
    check("Bevell's on the bot page: no cars, stops after page 1, log names the bot check",
          out == [] and len(calls) == 1 and "bot check" in err.getvalue(), (calls, err.getvalue()))
finally:
    js.requests.get, js._indep_cache_raw = real

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
