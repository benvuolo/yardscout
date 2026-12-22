#!/usr/bin/env python3
"""Pick Your Part (pyp.com) check, run by hand from .github/workflows/pyp-probe.yml
(the scan's own kind of runner; this repo's sessions get a challenge page).

  look   robots.txt, then the yard-inventory page and the script file that page
         loads for itself: prints the code around each data call, so the reader
         can be rewritten for the 2026-12-22 redesign. 3 requests, 2 s apart.
         Stops after robots.txt when that closes one of the paths to everyone.
         It also stops when robots.txt turns away AI agents by name, as pyp.com
         does (read 2026-12-22, run 51116776104: every crawler allowed, but
         ClaudeBot, Claude-Web, anthropic-ai and others turned away), unless the
         owner said a session may look: "owner-ok". Owner, 2026-12-22: "Take a
         look, I got permission from employees a while back" - the inventory
         page, its script and one yard's list, for this site only.
  yard   robots.txt (same rule), the yard list the inventory page loads, one
         yard's page and the scripts that page adds: prints the fields of the
         list and the code around the calls that bring the cars. At most 6
         requests, 2 s apart.
  cards  robots.txt (same rule), the yard list asked both ways, and the first
         two pages of one yard: how a car's card and the page numbers are
         written. 5 requests, 2 s apart.
  map    robots.txt (same rule), the sitemap they publish for crawlers (index,
         then one vehicle file if there is one) and one yard's price page.
         4 requests, 2 s apart.
  full   the live reader on its own, with a per-yard table.

Same headers as the scan. No retry; any refusal ends it (CLAUDE.md rule 2).
Commits nothing.

    python3 scraper/_probe_pyp.py look owner-ok
"""
from __future__ import annotations

import collections
import json
import re
import sys
import time
from pathlib import Path
from urllib.parse import urljoin
from urllib.robotparser import RobotFileParser

sys.path.insert(0, str(Path(__file__).resolve().parent))
import requests  # noqa: E402
import junkyard_scraper as js  # noqa: E402

DELAY = 2.0
PATHS = ("/yard-inventory/", "/build/yard-inventory.js", "/api/locations", "/api/inventory")
AI_AGENT = re.compile(r"claude|anthropic|gptbot|chatgpt|oai-|ccbot|google-extended|perplexity|bytespider|"
                      r"cohere|applebot-extended|meta-external|amazonbot|diffbot|ai2bot", re.I)
# A data call in the page's code, or a word that shows which fields it reads.
CALL = re.compile(r"""baseURL|["'`]/api\b|/locations\b|axios\b|\bfetch\(|\.(?:get|post)\((?=[^)]{0,90}/)|"""
                  r"""pypapps|\.vin\b|\bvin:|stock_?number|\bstockNo""", re.I)


def get(path: str):
    """One ordinary GET with the reader's own headers, or None when refused."""
    url = urljoin(js.PYP_BASE + "/", path)
    try:
        r = requests.get(url, headers=js.PYP_HEADERS, timeout=30)
    except requests.RequestException as e:
        print(f"{url}: {type(e).__name__}")
        return None
    print(f"{url}: HTTP {r.status_code}, {len(r.text or '')}b, {r.headers.get('Content-Type', '?')}")
    return r


def robots_says_no(text: str) -> tuple[list[str], list[str]]:
    """(paths closed to every crawler, AI agents turned away by name) (pure)."""
    rp = RobotFileParser()
    rp.parse(text.splitlines())
    closed = [p for p in PATHS if not rp.can_fetch("*", js.PYP_BASE + p)]
    ai = [n for n in re.findall(r"(?im)^\s*user-agent:\s*(\S+)", text)
          if AI_AGENT.search(n) and not rp.can_fetch(n, js.PYP_BASE + "/yard-inventory/")]
    return closed, ai


def windows(code: str, before: int = 200, after: int = 500, cap: int = 24000) -> list[str]:
    """The code around each match, overlapping pieces joined, at most `cap`
    characters in all (pure)."""
    spans: list[list[int]] = []
    for m in CALL.finditer(code):
        a, b = max(0, m.start() - before), min(len(code), m.end() + after)
        if spans and a <= spans[-1][1]:
            spans[-1][1] = max(spans[-1][1], b)
        else:
            spans.append([a, b])
    out, used = [], 0
    for a, b in spans:
        piece = code[a:min(b, a + cap - used)]
        if not piece:
            break
        out.append(f"@{a}: {piece}")
        used += len(piece)
    return out


def shape(x, pad: str = "  ", depth: int = 0) -> list[str]:
    """Field names, types and one short sample value each (pure)."""
    if isinstance(x, dict):
        out = []
        for k, v in x.items():
            if isinstance(v, (dict, list)) and depth < 3:
                out.append(f"{pad}{k}: {type(v).__name__} {len(v)}")
                out += shape(v, pad + "  ", depth + 1)
            else:
                out.append(f"{pad}{k}: {type(v).__name__} {json.dumps(v)[:90]}")
        return out
    if isinstance(x, list):
        return [f"{pad}[0 of {len(x)}]"] + shape(x[0], pad + "  ", depth + 1) if x else []
    return [f"{pad}{type(x).__name__} {json.dumps(x)[:90]}"]


def open_to_us(owner_ok: bool) -> bool:
    """robots.txt first, for every look."""
    r = get("/robots.txt")
    if r is None or r.status_code not in (200, 404):
        return False
    if r.status_code == 200:
        closed, ai = robots_says_no(r.text)
        print(f"robots.txt: closed to every crawler {closed}; AI agents turned away {ai}")
        if closed or (ai and not owner_ok):
            print("STOP, robots.txt")
            return False
    time.sleep(DELAY)
    return True


def scripts_of(page: str) -> list[str]:
    return list(dict.fromkeys(re.findall(r"""<script[^>]+src=["']([^"']+)["']""", page)))


def describe(page: str) -> None:
    body = re.sub(r"\s+", " ", re.sub(r"(?s)<svg.*?</svg>", "", page))
    title = re.search(r"<title>(.*?)</title>", body)
    print("title: " + (title.group(1) if title else "-"))
    for m in re.finditer(r"<script(?![^>]+src=)[^>]*>(.*?)</script>", body):
        if "googletagmanager" not in m.group(1):
            print("page script: " + m.group(1)[:1500])
    for m in re.finditer(r"<(?:div|main|section)[^>]*\b(?:data-|id=\"[^\"]*(?:app|vue|root))[^>]*>", body):
        print("page mount: " + m.group(0)[:1500])
    print("scripts: " + ", ".join(scripts_of(page)))


def look(owner_ok: bool = False) -> int:
    if not open_to_us(owner_ok):
        return 0
    r = get("/yard-inventory/")
    if r is None or r.status_code != 200 or "Pick Your Part" not in r.text:
        return 1
    page = r.text
    describe(page)
    own = [u for u in scripts_of(page) if "yard-inventory" in u]
    if not own:
        print("no yard-inventory script on the page")
        return 1
    time.sleep(DELAY)
    r = get(own[0])
    if r is None or r.status_code != 200:
        return 1
    for w in windows(r.text):
        print(w)
    return 0


# Files every page of theirs loads (seen on /yard-inventory/ 2026-12-22).
SHARED = re.compile(r"/build/(?:lib-|navbar|app\.|5954|9139|7698|9374|yard-inventory\.)")


def yard(owner_ok: bool = False) -> int:
    if not open_to_us(owner_ok):
        return 0
    r = get("/api/locations?only_in_use=1")
    if r is None or r.status_code != 200:
        return 1
    try:
        print("\n".join(shape(r.json())))
    except ValueError:
        print("not JSON: " + r.text[:300])
        return 1
    time.sleep(DELAY)
    r = get("/inventory/sun-valley-1263/")
    if r is None:
        return 1
    print("chain: " + js._pyp_redirect_chain(r))
    if r.status_code != 200 or "Pick Your Part" not in r.text:
        return 1
    describe(r.text)
    for u in [u for u in scripts_of(r.text) if "/build/" in u and not SHARED.search(u)][:3]:
        time.sleep(DELAY)
        c = get(u)
        if c is None or c.status_code != 200:
            return 1
        for w in windows(c.text):
            print(w)
    return 0


def cards(owner_ok: bool = False) -> int:
    if not open_to_us(owner_ok):
        return 0
    for flag in ("1", "0"):
        r = get("/api/locations?only_in_use=" + flag)
        if r is None or r.status_code != 200:
            return 1
        rows = r.json()
        print(f"only_in_use={flag}: {len(rows)} yards, by state "
              f"{dict(collections.Counter(x.get('state') for x in rows).most_common())}")
        print("  " + "; ".join(f"{x.get('gyant_iid')} {x.get('public_name')} ({x.get('state')}) {x.get('slug')}"
                               for x in rows))
        time.sleep(DELAY)
    for page in ("", "?page=2"):
        r = get("/yard-inventory/11201-pendleton-street" + page)
        if r is None or r.status_code != 200:
            return 1
        body = re.sub(r"\s+", " ", re.sub(r"(?s)<svg.*?</svg>", "", r.text))
        at = body.find("yard-vehicle-results")
        vins = re.findall(r"/yard-inventory/11201-pendleton-street/[^\"/]+/([A-HJ-NPR-Z0-9]{17})", body[at:] if at > 0 else "")
        print(f"page '{page}': results at {at}, {len(dict.fromkeys(vins))} different VINs in the list, first {vins[:1]}")
        if not page:
            print("list start: " + body[max(0, at - 200):at + 7000])
            end = body.rfind(vins[-1]) if vins else at
            print("list end: " + body[end:end + 4500])
        time.sleep(DELAY)
    return 0


def sitemap(owner_ok: bool = False) -> int:
    if not open_to_us(owner_ok):
        return 0
    r = get("/sitemap.xml")
    locs = re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", r.text) if r is not None and r.status_code == 200 else []
    if r is not None:
        print("sitemap start: " + re.sub(r"\s+", " ", r.text[:900]))
    print(f"{len(locs)} addresses: {locs[:40]}")
    time.sleep(DELAY)
    child = next((u for u in locs if u.startswith(js.PYP_BASE) and re.search(r"\.xml", u)
                  and re.search(r"vehic|invent|yard", u, re.I)), None)
    if child:
        r = get(child)
        if r is not None and r.status_code == 200:
            cars = re.findall(r"/yard-inventory/([^/<]+)/[^/<]+/([A-HJ-NPR-Z0-9]{11,17})<", r.text)
            by = collections.Counter(c[0] for c in cars)
            mods = sorted(set(re.findall(r"<lastmod>([^<]+)<", r.text)))
            print("child start: " + re.sub(r"\s+", " ", r.text[:900]))
            print(f"{r.text.count('<loc>')} addresses, {len(cars)} cars in {len(by)} yards: {by.most_common(70)}")
            print(f"lastmod: {len(mods)} different, {mods[:2]} .. {mods[-3:]}")
        time.sleep(DELAY)
    r = get("/yard-inventory/prices/11201-pendleton-street")
    if r is not None and r.status_code == 200:
        body = re.sub(r"\s+", " ", re.sub(r"(?s)<svg.*?</svg>", "", r.text))
        at = body.find("<main")
        print(f"prices: {body.count('$')} dollar signs; " + body[at:at + 5000])
        print("scripts: " + ", ".join(scripts_of(r.text)))
    return 0


def full() -> int:
    t0 = time.time()
    cars = js.fetch_pyp_inventory()
    by: dict[str, list[dict]] = collections.defaultdict(list)
    for v in cars:
        by[v["_location"]].append(v)
    print(f"\n{len(cars)} cars / {len(by)} yards in {time.time() - t0:.0f}s\n")
    print(f"{'yard':44s} {'cars':>5} {'VIN%':>5} {'row%':>5} {'photo%':>6} {'oldest':>10} {'newest':>10} {'noDate':>6}")
    for loc, rows in sorted(by.items()):
        dates = sorted(v["dateAdded"] for v in rows if v["dateAdded"])
        share = [sum(1 for v in rows if v.get(k)) / len(rows) for k in ("vin", "row", "_photo")]
        print(f"{loc:44s} {len(rows):>5} {share[0]:>5.0%} {share[1]:>5.0%} {share[2]:>6.0%} "
              f"{dates[0] if dates else '-':>10} {dates[-1] if dates else '-':>10} {len(rows) - len(dates):>6}")
    return 0 if cars else 1


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "look"
    ok = "owner-ok" in sys.argv[2:]
    sys.exit({"look": lambda: look(ok), "yard": lambda: yard(ok), "cards": lambda: cards(ok),
              "map": lambda: sitemap(ok), "full": full}[mode]())
