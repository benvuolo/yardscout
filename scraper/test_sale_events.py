#!/usr/bin/env python3
"""The watch for sale days on Pick Your Part's site (sale_events.py): their
2026-12-22 redesign has no page for them, so each scan looks for the words of
a sale on the front page and one yard's page. A find is a note for a person,
never an event. No network.   python3 scraper/test_sale_events.py"""
import contextlib
import io
import json
import sys
import tempfile
import types
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sale_events as se  # noqa: E402

FAILS = 0


def check(name, ok, got=""):
    global FAILS
    FAILS += not ok
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"   got: {got!r}"[:400]))


# The words of their front page on 2026-12-22 that come nearest to a sale.
FRONT = ('<title>Quality Discount Used Auto Parts | Pick Your Part</title><style>.sale{{color:red}}</style>'
         '<script>var promo = "50% off";</script><a href="/shop/products">24/7 Buy Parts Online</a><p>BRING YOUR TOOLS, '
         'PULL YOUR PARTS, &amp; SAVE!</p><a href="/sales-policy">Sales Policies</a>{}')
YARD = '<h1>Sun Valley Used Car Inventory</h1>{}<div id="yard-vehicle-results"><article>2004 SPECIAL DEAL 50% OFF</article></div>'
check("their pages as they are: nothing", [se.pyp_sale_notes(p.format("")) for p in (FRONT, YARD)] == [[], []],
      [se.pyp_sale_notes(p.format("")) for p in (FRONT, YARD)])
notes = se.pyp_sale_notes(FRONT.format("<div>New Year&#39;s Half-Price Days<br>December 31 - January 2 at all yards</div>"))
check("a banner is one note, in plain words", len(notes) == 1 and "New Year's Half-Price Days December 31 - January 2" in notes[0], notes)
for words in ("50% off everything", "Memorial Day Sale", "Coupons", "Today's special", "Discount days", "HALF PRICE WEEKEND"):
    check(f"seen: {words}", len(se.pyp_sale_notes(YARD.format(f"<b>{words}</b>"))) == 1, se.pyp_sale_notes(YARD.format(f"<b>{words}</b>")))
check("an empty page, or none", se.pyp_sale_notes("") == [] and se.pyp_sale_notes(None) == [])

ASKED = []


def site(pages):
    """requests.get stand-in: {path: (status, html) or an exception}."""
    def get(url, headers=None, timeout=0):
        path = url.replace(se.PYP_BASE, "")
        ASKED.append(path)
        got = pages.get(path, (404, ""))
        if isinstance(got, Exception):
            raise got
        return types.SimpleNamespace(status_code=got[0], text=got[1])
    return types.SimpleNamespace(get=get, RequestException=OSError)


def run(pages, hour=0):
    ASKED.clear()
    se.requests = site(pages)
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        got = se.fetch_pyp_events(hour)
    return got, err.getvalue()


with tempfile.TemporaryDirectory() as td:
    se.PYP_STORES_FILE = Path(td) / "pyp_stores.json"
    se.PYP_STORES_FILE.write_text(json.dumps({"stores": [
        {"name": "Pick Your Part - Sun Valley", "slug": "11201-pendleton-street"},
        {"name": "Pick Your Part - Chattanooga", "slug": "400 Workman Road"}]}))
    A, B = "/yard-inventory/11201-pendleton-street", "/yard-inventory/400%20Workman%20Road"
    quiet = {"/": (200, FRONT.format("")), A: (200, YARD.format("")), B: (200, YARD.format(""))}
    (events, un), log = run(quiet)
    check("no sale: no event, no note, nothing in the log", (events, un, log) == ([], [], ""), (events, un, log))
    check("two pages a scan: the front page and one yard", ASKED == ["/", A], ASKED)
    run(quiet, 1)
    check("...another yard the next hour, its address written out", ASKED == ["/", B], ASKED)
    (events, un), log = run({**quiet, A: (200, YARD.format("<p>50% off all parts December 31 - January 2</p>"))})
    check("a sale on a yard's page is a note with the yard's name, never an event",
          events == [] and len(un) == 1 and un[0]["yard"] == "Pick Your Part - Sun Valley" and "50% off all parts" in un[0]["raw"], un)
    check("...with what it reads like, for the person who enters it",
          un[0].get("readsLike", {}).get("pct") == 50 and un[0]["readsLike"]["start"][5:] == "12-31" and un[0]["readsLike"]["end"][5:] == "01-02", un)
    check("...and the log says so", "mentions a sale" in log, log)
    (events, un), _ = run({**quiet, "/": (200, FRONT.format("<p>Big sale soon</p>"))})
    check("one without a date is a note too, for the whole chain", len(un) == 1 and un[0]["yard"] is None and "readsLike" not in un[0], un)
    (events, un), log = run({**quiet, "/": (403, "")})
    check("refused: nothing more is asked", (events, un, ASKED) == ([], [], ["/"]) and "HTTP 403" in log, (ASKED, log))
    (events, un), log = run({**quiet, "/": OSError("no answer")})
    check("no answer from one page: the other is still read", (un, ASKED) == ([], ["/", A]), (ASKED, log))
    se.PYP_STORES_FILE = Path(td) / "missing.json"
    (events, un), log = run(quiet)
    check("no yard list: the front page alone", ASKED == ["/"] and "yard list unreadable" in log, (ASKED, log))

print(f"\n{FAILS} FAILED" if FAILS else "\nall passed")
sys.exit(1 if FAILS else 0)
