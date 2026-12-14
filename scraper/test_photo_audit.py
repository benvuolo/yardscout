#!/usr/bin/env python3
"""Photo audit 2026-12-14 (yards/photos-1214): reader changes that publish a
yard's OWN car photos where the reader used to miss them. Offline.
  - U-Pull and Save (Pontiac): the first image of each car's own detail
    record -> "g{uuid}" (source "upas": medium on cards, large in the viewer);
    "" kept for a car with no photo; cached cars without "img" are re-read
    after unknown ids, inside UPAS_DETAIL_BACKFILL_CAP.
  - Ario: Aero (the yard's own site) and Samson (its own folder in Ario's
    live storage) as full-URL codes, each for that yard only; Paul's CDN
    paths with 2-character segments.
Sample records: shapes and values as read from the live APIs on 2026-12-14.
Run:  python3 scraper/test_photo_audit.py   (offline)"""
import json
import re
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

fails = []
SRC = json.loads((Path(__file__).resolve().parent / "photo_sources.json").read_text())["sources"]


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        fails.append(name)


def resolve(code):
    """(source key, card url) of the FIRST enabled source matching, as the app does."""
    for k, s in SRC.items():
        if not s.get("enabled"):
            continue
        for p in s["patterns"]:
            m = re.fullmatch(p["code"], code)
            if m:
                url = p["card"]
                for i, g in enumerate(m.groups(), 1):
                    url = url.replace("{%d}" % i, g)
                return k, url
    return None, None


# ---- U-Pull and Save ---------------------------------------------------------
U1 = "072c3075-a03d-49dd-b3b8-c8438efa6e23"
DETAIL = {   # /api/vehicles/15922062 (2026-12-14), trimmed
    "vehicleID": 15922062, "storeNumber": 105, "stockID": "P55946", "VIN": "3MEHM0HA5AR637597",
    "modelYear": 2010, "vehicleMake": "MERCURY", "modelName": "MILAN", "colorOfVehicle": "SILVER",
    "YardLocationDT": "2026-12-10T08:32:52.097Z", "YardRow": 1,
    "images": [
        {"displayOrder": 1, "image": "https://static.u-pullandsave.com/343d72d8-8bd2-4f9c-9ab5-66bea9347a44.jpg"},
        {"displayOrder": 0, "image": f"https://static.u-pullandsave.com/{U1}.jpg"},
    ]}
rec = js._upas_detail_record(DETAIL)
check("detail record: VIN, date and the FIRST image by displayOrder",
      rec == {"vin": "3MEHM0HA5AR637597", "date": "2026-12-10", "img": U1}, rec)
check("a car with no images -> img ''", js._upas_detail_record({**DETAIL, "images": []})["img"] == "")
check("an image on another host is not taken",
      js._upas_detail_record({**DETAIL, "images": [{"displayOrder": 0, "image": "https://x.example/a.jpg"}]})["img"] == "")
k, url = resolve("g" + U1)
check("'g' code -> source upas, the medium copy on the yard's own host",
      k == "upas" and url == f"https://static.u-pullandsave.com/medium/{U1}.jpg", (k, url))
check("upas source: on cards, viewer uses 'large', never the original",
      SRC["upas"]["onCards"] is True and "/large/" in SRC["upas"]["patterns"][0]["large"]
      and "thumbHost" not in SRC["upas"])

# The reader end to end with a fake API: one cached car without "img", one
# unknown car; both are read; the photo lands on the car.
calls = []
SEARCH = {"vehicleID": 15922062, "stockID": "P55946", "modelYear": 2010, "modelMake": "MERCURY",
          "modelName": "Milan", "colorOfVehicle": "SILVER", "yardRow": 1}
SEARCH2 = {**SEARCH, "vehicleID": 15922063, "modelName": "Milan"}


def fake_get(session, path):
    calls.append(path)
    if path.startswith("/api/vehicles/recent/"):
        return [{"vehicleMake": "MERCURY", "modelYear": 2010, "modelName": "MILAN",
                 "storeNumber": 105, "vehicleID": 15922063}]
    if path.startswith("/api/vehicles/search/"):
        return [SEARCH, SEARCH2]
    if path == "/api/vehicles/15922062":
        return DETAIL
    if path == "/api/vehicles/15922063":
        return {**DETAIL, "vehicleID": 15922063, "images": []}
    return None


tmp = Path(tempfile.mkdtemp()) / "upas_cache.json"
tmp.write_text(json.dumps({"max_id": 15922063, "pairs": [["MERCURY", "MILAN", 2010]],
                           "details": {"15922062": {"vin": "3MEHM0HA5AR637597", "date": "2026-12-10"}}}))
real = (js._upas_get, js.UPAS_CACHE_PATH, js._indep_cache_raw)
js._upas_get, js.UPAS_CACHE_PATH = fake_get, tmp
js._indep_cache_raw = lambda *a, **k: None
try:
    rows = {r["id"]: r for r in js.fetch_upas_inventory()}
    check("unknown id read first, then the cached car without 'img'",
          [c for c in calls if c in ("/api/vehicles/15922062", "/api/vehicles/15922063")]
          == ["/api/vehicles/15922063", "/api/vehicles/15922062"], calls)
    check("the car with a photo gets its 'g' code", rows.get("upas-15922062", {}).get("_photo") == "g" + U1,
          rows.get("upas-15922062"))
    check("the car without a photo gets none", "_photo" not in rows.get("upas-15922063", {"_photo": 1}))
    cached = json.loads(tmp.read_text())["details"]
    check("cache keeps img for both ('' for none), so they are not re-read",
          cached["15922062"]["img"] == U1 and cached["15922063"]["img"] == "", cached)
    calls.clear()
    js.fetch_upas_inventory()
    check("next scan: no detail re-reads", not any(c in ("/api/vehicles/15922062", "/api/vehicles/15922063")
                                                    for c in calls), calls)
finally:
    js._upas_get, js.UPAS_CACHE_PATH, js._indep_cache_raw = real

# ---- Ario -------------------------------------------------------------------
SAM = ("https://zqfzqcyteuemzbnwtmcr.supabase.co/storage/v1/object/public/inventory-images/"
       "67aded0f-437f-4b46-9b93-494c2189b58f/c1f6ceb2-d9fd-4c70-a08e-f5c6c9830577/main/"
       "8fd7f449-e500-424a-bd68-24ba0a365c32.jpg")
AERO = "https://aeroautosalvage.com/inventoryphotos/STK007320.jpeg"
c = js._ario_photo_code(SAM + "," + SAM, "samson-auto-salvage")
check("Samson: its own folder in Ario's live storage -> full-URL code, source ario_samson_live",
      c == SAM and resolve(c) == ("ario_samson_live", SAM), resolve(c))
check("Samson's URL under another yard's slug -> no code", js._ario_photo_code(SAM, "uapi") == "")
check("another organisation's folder under Samson -> no code",
      js._ario_photo_code(SAM.replace("67aded0f", "77aded0f"), "samson-auto-salvage") == "")
c = js._ario_photo_code(AERO + "," + AERO.replace(".jpeg", "-A.jpeg"), "aero-auto-parts-llc-shreveport-la")
check("Aero: the first photo on the yard's own site -> source ario_aero_own",
      c == AERO and resolve(c) == ("ario_aero_own", AERO), resolve(c))
check("an aeroautosalvage.com URL under another yard -> no code", js._ario_photo_code(AERO, "samson-auto-salvage") == "")
c = js._ario_photo_code("https://d1vnbry5hm94g5.cloudfront.net/6G/Y7/FL/5O/J.jpg", "pauls-auto-yard-demotte")
check("Paul's CDN path with 2-character segments -> 'c' code, source paulsautoyard",
      c == "c6G/Y7/FL/5O/J" and resolve(c) == ("paulsautoyard", "https://d1vnbry5hm94g5.cloudfront.net/6G/Y7/FL/5O/J.jpg"),
      (c, resolve(c)))
c = js._ario_photo_code("https://d1vnbry5hm94g5.cloudfront.net/ADY/HZC/NJO/27E/Q.jpg", "pauls-auto-yard-westville-in")
check("Paul's 3-character paths still work", c == "cADY/HZC/NJO/27E/Q", c)
check("an empty image_url -> no code (most Ario tenants: the feed has none)",
      js._ario_photo_code("", "rg-pick-a-part-anthony-tx") == "")

print()
print(f"{len(fails)} failed" if fails else "all passed")
sys.exit(1 if fails else 0)
