#!/usr/bin/env python3
"""Pick Your Part check, run by hand from .github/workflows/pyp-probe.yml: the
live reader (junkyard_scraper.fetch_pyp_inventory) for the yards named, beside
what we publish now for the same yards.

Per yard: cars read, cars published, ids in both, share with a VIN, row, date
and photo, and how often a date is newer than the one before it (the reader
counts on newest first). Over all: how many of the cars in both differ in VIN,
make, model, row, date, photo or color, with the commonest differences.
Publishes and commits nothing. The lists it reads are kept in the history DB,
so the next scan starts from them.

    python3 scraper/_probe_pyp.py 1263,1265     (store codes)
    python3 scraper/_probe_pyp.py all
    python3 scraper/_probe_pyp.py sales         (the yard list with addresses, and
                                                 where the site announces sale days:
                                                 4 requests, for sale_events.py)
    python3 scraper/_probe_pyp.py links         (do the app's links into the site
                                                 land where they should, and the photos of cars
                                                 without the usual front one: 15 pages)
"""
from __future__ import annotations

import collections
import html
import json
import math
import re
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

FIELDS = ("vin", "make", "model", "row", "date", "photo", "color")


def published() -> tuple[dict, dict]:
    """({id: {yard, vin, make, ...}}, {yard: (lat, lng)}) from docs/data."""
    inv = json.loads((js.DATA_DIR / "inventory_live.json").read_text())
    extras = json.loads((js.DATA_DIR / "vehicle_extras.json").read_text())["extras"]
    f = {n: i for i, n in enumerate(inv["fields"])}
    yards = inv["yards"]
    cars = {}
    for r in inv["vehicles"]:
        y = yards[r[f["yard"]]][0]
        if not y.startswith("Pick Your Part - "):
            continue
        x = extras.get(str(r[f["id"]])) or ["", ""]
        cars[str(r[f["id"]])] = {"yard": y, "vin": r[f["vin"]], "make": r[f["make"]], "model": r[f["model"]],
                                 "row": r[f["row"]], "date": r[f["dateAdded"]], "photo": x[0], "color": x[1]}
    at = {n: i for i, n in enumerate(inv["yardFields"])}
    pins = {y[0]: (y[at["lat"]], y[at["lng"]]) for y in yards if y[0].startswith("Pick Your Part - ")}
    return cars, pins


def km(a, b) -> float:
    dlat, dlng = math.radians(b[0] - a[0]), math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a[0])) * math.cos(math.radians(b[0])) * math.sin(dlng / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def as_published(v: dict) -> dict:
    """A read car in the published spelling (the first steps of enrich_vehicles)."""
    make = js.normalize_make(v["make"], model=v["model"], vin=v["vin"], year=v["year"])
    return {"vin": v["vin"], "make": make, "model": js.normalize_model(v["model"], make), "row": v["row"],
            "date": js._sanitize_date_added(v["dateAdded"]), "photo": v["_photo"], "color": v["_color"]}


SALE_WORD = re.compile(r"\d{1,2}\s?% ?off|half[- ]price|\b(?:sales?|deals?|coupons?|promo\w*|specials?|discounts?)\b", re.I)


def sale_words(page: str) -> tuple[list[str], list[str]]:
    """(the page's own links as "address text", the text around each sale word)
    (pure). The car list of a yard page is left out."""
    body = re.sub(r"(?s)<(script|style|svg|noscript)\b.*?</\1>", " ", page.split("yard-vehicle-results")[0])
    plain = lambda t: html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t))).strip()  # noqa: E731
    links = list(dict.fromkeys(f"{u} [{plain(t)[:40]}]" for u, t in
                               re.findall(r'(?s)<a\b[^>]*?\bhref="([^"]+)"[^>]*>(.*?)</a>', body)))
    text, near, end = plain(body), [], -1
    for m in SALE_WORD.finditer(text):
        if m.start() > end:
            near.append(text[max(0, m.start() - 90):m.end() + 160])
            end = m.end() + 160
    return links, near


def sales() -> int:
    r = js.requests.get(js.PYP_LOCATIONS_API, params={"only_in_use": "0"}, headers=js.PYP_HEADERS, timeout=30)
    if r.status_code != 200:
        print(f"yard list: HTTP {r.status_code}")
        return 1
    for x in r.json():
        print("yard " + " | ".join(str(x.get(k)) for k in
                                   ("gyant_iid", "public_name", "address", "city", "state", "postal_code",
                                    "latitude", "longitude", "slug")))
    for path in ("/", "/deals/", "/yard-inventory/11201-pendleton-street"):
        try:
            r = js.requests.get(js.PYP_BASE + path, headers=js.PYP_HEADERS, timeout=30)
        except js.requests.RequestException as e:
            print(f"{path}: {type(e).__name__}")
            return 1
        hops = [f"{h.status_code} {h.headers.get('Location', '')}" for h in r.history]
        links, near = sale_words(r.text or "")
        print(f"\n{path}: " + " -> ".join(hops + [f"{r.status_code}, {len(r.text or '')}b"]))
        print(f"  {len(links)} links: " + "; ".join(links[:90]))
        for n in near[:14]:
            print("  ... " + n)
        if r.status_code in (401, 403, 429):
            return 1   # refused: nothing more is asked (CLAUDE.md rule 2)
        time.sleep(2)
    return 0


def links() -> int:
    """The newest car of Sun Valley on its own page, by their address and by
    ours; our current link with a search, and the same search on the new page;
    the yard's own page (hours, sale days?)."""
    def get(path):
        try:
            r = js.requests.get(js.PYP_BASE + path, headers=js.PYP_HEADERS, timeout=30)
        except js.requests.RequestException as e:
            print(f"{path}: {type(e).__name__}")
            return None
        text = r.text or ""
        hops = [f"{h.status_code} {h.headers.get('Location', '')}" for h in r.history]
        title = re.search(r"(?s)<title>(.*?)</title>", text)
        print(f"\n{path}: " + " -> ".join(hops + [f"{r.status_code}, {len(text)}b"])
              + f"; title: {re.sub(chr(10), ' ', title.group(1)).strip()[:110] if title else '-'}")
        time.sleep(2)
        return text if r.status_code == 200 else None

    yard = "/yard-inventory/11201-pendleton-street"
    page = get(yard) or ""
    cars, _ = js._pyp_page_cars(page, "1263")
    if not cars:
        return 1
    print("  first car: " + str(cars[0][:3]))
    vin, (year, make, model) = cars[0][2], js._split_ymm(cars[0][1])
    theirs = re.search(r'href="(?:https://www\.pyp\.com)?(' + re.escape(yard) + r'/[^"/]+/' + re.escape(vin) + ')"', page)
    for path in (theirs.group(1) if theirs else f"{yard}/{year}-{make}-{model}/{vin}".lower().replace(vin.lower(), vin),
                 f"{yard}/car/{vin}"):
        text = get(path) or ""
        print(f"  shows the VIN {text.count(vin)} times, row {cars[0][3]}-{cars[0][4]}: {cars[0][4] in text}")
    q = f"{make}+{model}".replace(" ", "+")
    for path in (f"/inventory/sun-valley-1263/?search={q}", f"{yard}?search={q}"):
        got, more = js._pyp_page_cars(get(path) or "", "1263")
        print(f"  {len(got)} cars, more: {more}: " + "; ".join(c[1] for c in got))
    text = get("/locations/ca/sun-valley/11201-pendleton-street") or ""
    words, near = sale_words(text)
    body = re.sub(r"(?s)<(script|style|svg|noscript)\b.*?</\1>", " ", text)
    print("  " + html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", body)))[:2500])
    odd_photos()
    return 0


def odd_photos(yards: int = 8) -> None:
    """Cars without the front-left photo we publish: what their cards list
    instead. One page per yard, the one with the most such cars in the lists
    kept from the last reads."""
    import db
    slugs = {st["code"]: st["slug"] for st in js.fetch_pyp_stores()}
    best = []
    for name, (_, rows) in db.load_reader_rows("pyp:").items():
        code = name.split(":", 1)[1]
        n = collections.Counter(i // js.PYP_PAGE_SIZE + 1 for i, r in enumerate(rows) if not r[7])
        if n and code in slugs:
            best.append((n.most_common(1)[0][1], code, n.most_common(1)[0][0], sum(n.values()), len(rows)))
    print(f"\ncars without the usual photo, by yard (at most 8 shown): "
          + "; ".join(f"{c}: {t} of {k}" for _, c, _, t, k in sorted(best, key=lambda x: -x[3])[:8]))
    kinds = collections.Counter()
    for _, code, page, _, _ in sorted(best, reverse=True)[:yards]:
        time.sleep(2)
        r = js.requests.get(js.PYP_YARD_PAGE + slugs[code], params={"page": page}, headers=js.PYP_HEADERS, timeout=30)
        print(f"\n{code} page {page}: {r.status_code}, {len(r.text or '')}b")
        if r.status_code in (401, 403, 429):
            return   # refused: nothing more is asked (CLAUDE.md rule 2)
        for m in js._PYP_CARD_RE.finditer(r.text or ""):
            try:
                d = json.loads(html.unescape(m.group(1)))
            except ValueError:
                continue
            shots = [str(u) for u in d.get("images") or []]
            if js._pyp_photo_code(shots)[:1] == "p" and js._pyp_photo_code(shots)[1:2].isdigit():
                continue
            names = [u.split("?")[0].rsplit("/", 1)[-1] for u in shots]
            kinds["none at all" if not shots else re.sub(r"[0-9a-f]{6,}|\d+", "#", names[0])] += 1
            print(f"  {d.get('stockNumber')} {d.get('title')} {d.get('availableDate')}: {len(shots)}; "
                  f"{shots[0] if shots else '-'}; {', '.join(names[1:12])}")
    print(f"\nfirst photo of the cars without the usual one: {kinds.most_common(20)}")


def main() -> int:
    which = (sys.argv[1] if len(sys.argv) > 1 else "").strip().lower()
    if which in ("sales", "links"):
        return {"sales": sales, "links": links}[which]()
    only = None if which == "all" else set(re.findall(r"\d{4}", which))
    if only is not None and not only:
        print("name store codes, or all")
        return 2
    # What each card offers beyond what the reader keeps.
    more = {"cards": 0, "sub": collections.Counter(), "shots": collections.Counter(), "kinds": collections.Counter()}
    parse, lock = js._pyp_page_cars, threading.Lock()

    def counted(text, code):
        for m in js._PYP_CARD_RE.finditer(text or ""):
            try:
                d = json.loads(html.unescape(m.group(1)))
            except ValueError:
                continue
            shots = [str(u) for u in d.get("images") or []]
            with lock:
                more["cards"] += 1
                if d.get("subModel"):
                    more["sub"][str(d["subModel"])] += 1
                more["shots"][len(shots)] += 1
                more["kinds"].update({re.sub(r"_?\d+", "", u.split("?")[0].rsplit("/", 1)[-1]) for u in shots})
        return parse(text, code)
    js._pyp_page_cars = counted

    t0 = time.time()
    cars = js.fetch_pyp_inventory(only=only)
    old, pins = published()
    print(f"\n{len(cars)} cars in {time.time() - t0:.0f} s; {js._PYP_STOP['asked']} pages with {more['cards']} cards")
    by: dict[str, list[dict]] = collections.defaultdict(list)
    for v in cars:
        by[v["_location"]].append(v)
    pub: dict[str, list[str]] = collections.defaultdict(list)
    for i, v in old.items():
        pub[v["yard"]].append(i)
    print(f"{'yard':38s} {'read':>5} {'publ.':>5} {'both':>5} {'VIN%':>5} {'row%':>5} {'date%':>5} {'pic%':>5} "
          f"{'newest':>10} {'oldest':>10} {'newer':>5}  pin moved")
    for loc in sorted(set(by) | (set(pub) if only is None else set())):
        rows = by.get(loc, [])
        ids = {v["id"] for v in rows}
        dates = [v["dateAdded"] for v in rows if v["dateAdded"]]
        share = [sum(1 for v in rows if v.get(k)) / max(1, len(rows)) for k in ("vin", "row", "dateAdded", "_photo")]
        ups = sum(1 for a, b in zip(dates, dates[1:]) if b > a)
        moved = f"{km(pins[loc], (rows[0]['_lat'], rows[0]['_lng'])):.1f} km" if rows and loc in pins else "-"
        print(f"{loc[17:]:38s} {len(rows):>5} {len(pub[loc]):>5} {sum(1 for i in pub[loc] if i in ids):>5} "
              + " ".join(f"{x:>5.0%}" for x in share)
              + f" {max(dates, default='-'):>10} {min(dates, default='-'):>10} {ups:>5}  {moved}")
    both = [(old[v["id"]], as_published(v)) for v in cars if v["id"] in old]
    print(f"\n{len(both)} cars are in both; differences:")
    for k in FIELDS:
        diff = [(str(a[k]), str(b[k])) for a, b in both if str(a[k]) != str(b[k])]
        kinds = collections.Counter("now empty" if a and not b else "new" if b and not a else "changed"
                                    for a, b in diff)
        print(f"  {k}: {len(diff)} {dict(kinds)}")
        for (a, b), n in collections.Counter(diff).most_common(12 if k in ("make", "model", "row", "color") else 4):
            print(f"      {n:>5}  {a!r} -> {b!r}")
    n = max(1, more["cards"])
    print(f"\non the {more['cards']} cards: subModel on {sum(more['sub'].values()) / n:.0%}, "
          f"e.g. {more['sub'].most_common(12)}")
    print(f"  photos per car: {sorted(more['shots'].items())}")
    print(f"  photo kinds: {more['kinds'].most_common(20)}")
    return 0 if cars else 1


if __name__ == "__main__":
    sys.exit(main())
