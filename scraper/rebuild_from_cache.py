#!/usr/bin/env python3
"""Rebuild docs/data/inventory_live.json part data after an UNOBTANIUM_DB edit
— no network calls.

Replays every cached vehicle row through the CURRENT match_vehicle() and
rewrites the deduplicated partSets table, each row's partSet index, and its
maxValue. Yard rows, lifespan columns, VIN-decode side table, photo extras,
and scrapedAt are preserved untouched — only match-derived data changes.

    python scraper/rebuild_from_cache.py            # in-place rewrite
    python scraper/rebuild_from_cache.py --out x.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

INVENTORY = Path(__file__).resolve().parent.parent / "docs" / "data" / "inventory_live.json"


def published_engines() -> dict[str, str]:
    """Car id -> engine as the site shows it, for the rows of one engine
    (PARTS_GAPS §36). Without the extras file those rows go "if equipped"."""
    path = INVENTORY.with_name("vehicle_extras.json")
    if not path.exists():
        return {}
    data = json.loads(path.read_text())
    col = data["extraFields"].index("engine")
    return {k: e[col] for k, e in data["extras"].items() if len(e) > col and e[col]}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=INVENTORY)
    args = ap.parse_args()

    data = json.loads(INVENTORY.read_text())
    if data.get("schemaVersion") != 2:
        raise SystemExit("expected schema v2 inventory_live.json")

    fields = data["fields"]
    yi, mki, mdi = fields.index("year"), fields.index("make"), fields.index("model")
    psi, mvi = fields.index("partSet"), fields.index("maxValue")
    vni = fields.index("vin") if "vin" in fields else None
    vpic = data.get("vpic", {})

    engines = published_engines()
    idi = fields.index("id")

    part_sets: list[list[dict]] = []
    part_set_idx: dict[str, int] = {}
    was_matched = now_matched = 0

    for i, row in enumerate(data["vehicles"]):
        # Canonical model spelling (same normalization the live scan applies).
        row[mdi] = js.normalize_model(row[mdi] or "", row[mki] or "")
        if row[psi] is not None and row[psi] >= 0:
            was_matched += 1
        dec = None
        vp = vpic.get(str(i))
        if vp:
            # side table: [trim, trimQuality, series, driveType, mismatch]
            dec = {"trim": vp[0], "trimQuality": vp[1], "series": vp[2],
                   "driveType": vp[3]}
        # Two bodies under one name and year: named and matched by VIN (§39).
        vin = (row[vni] or "") if vni is not None else ""
        row[mdi], model, year = js._carryover_body(row[mki] or "", row[mdi] or "", row[yi], vin)
        matches = js.match_vehicle(year, row[mki] or "", model, vin_decode=dec, vin=vin,
                                   engine=engines.get(str(row[idi]), ""))
        if not matches:
            row[psi], row[mvi] = -1, 0
            continue
        now_matched += 1
        parts = [
            {
                "name": p["name"], "rarity": p["rarity"],
                "low": p["low"], "high": p["high"], "cost": p["cost"],
                "sell_at": p.get("sell_at", ""),
                "sell_speed": p.get("sell_speed", ""),
                "sell_notes": p.get("sell_notes", ""),
                **({"fits": p["fits"]} if p.get("fits") else {}),
                **({"trim_status": p["trim_status"]} if p.get("trim_status") else {}),
                **({"verify": p["verify"]} if p.get("verify") else {}),
                **({"sharedWith": p["sharedWith"]} if p.get("sharedWith") else {}),
            }
            for p in matches[0]["top_parts"]
        ]
        pi = -1
        if parts:
            pkey = json.dumps(parts, sort_keys=True)
            pi = part_set_idx.get(pkey, -1)
            if pi < 0:
                pi = len(part_sets)
                part_set_idx[pkey] = pi
                part_sets.append(parts)
        row[psi] = pi
        row[mvi] = max(m["max_value"] for m in matches)

    data["partSets"] = part_sets
    data["pricesLastReviewed"] = js.PRICES_LAST_REVIEWED
    args.out.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    if args.out.resolve() == INVENTORY.resolve():
        # The app's radius-first shards (docs/data/inv/) carry the same part
        # data — rewrite them too, or they'd keep serving the old partSets.
        try:
            extras = json.loads(js.EXTRAS_FILE.read_text()).get("extras", {})
        except FileNotFoundError:
            extras = {}
        js._write_inventory_shards(data, extras)
    js.write_interchange_payload()  # part-first table follows every DB edit
    print(f"rows: {len(data['vehicles'])}  matched before: {was_matched}  "
          f"after: {now_matched}  partSets: {len(part_sets)}  -> {args.out}")


if __name__ == "__main__":
    main()
