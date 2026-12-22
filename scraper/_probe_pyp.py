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
  full   the live reader on its own, with a per-yard table.

Same headers as the scan. No retry; any refusal ends it (CLAUDE.md rule 2).
Commits nothing.

    python3 scraper/_probe_pyp.py look owner-ok
"""
from __future__ import annotations

import collections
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


def look(owner_ok: bool = False) -> int:
    r = get("/robots.txt")
    if r is None or r.status_code not in (200, 404):
        return 1
    if r.status_code == 200:
        closed, ai = robots_says_no(r.text)
        print(f"robots.txt: closed to every crawler {closed}; AI agents turned away {ai}")
        if closed or (ai and not owner_ok):
            print("STOP, robots.txt")
            return 0
    print("robots.txt leaves these open: " + ", ".join(PATHS))
    time.sleep(DELAY)
    r = get("/yard-inventory/")
    if r is None or r.status_code != 200 or "Pick Your Part" not in r.text:
        return 1
    page = r.text
    body = re.sub(r"\s+", " ", re.sub(r"(?s)<svg.*?</svg>", "", page))
    for m in re.finditer(r"<script(?![^>]+src=)[^>]*>(.*?)</script>", body):
        print("page script: " + m.group(1)[:1500])
    for m in re.finditer(r"<(?:div|main|section)[^>]*\b(?:data-|id=\"[^\"]*(?:app|vue|root))[^>]*>", body):
        print("page mount: " + m.group(0)[:1500])
    own = [u for u in re.findall(r"""<script[^>]+src=["']([^"']+)["']""", page) if "yard-inventory" in u]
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
    sys.exit(full() if mode == "full" else look("owner-ok" in sys.argv[2:]))
