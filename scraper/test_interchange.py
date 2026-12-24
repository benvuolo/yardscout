#!/usr/bin/env python3
"""Interchange (platform-family) test suite — standalone, no network.

Covers the PLATFORM_FAMILIES engine, sharedWith provenance scoping, the
word-boundary gate fix, and output_json passthrough.  Run:

    python3 scraper/test_interchange.py
"""
import sys

import junkyard_scraper as js

FAILS: list[str] = []


def check(name: str, cond: bool, detail: str = ""):
    tag = "ok  " if cond else "FAIL"
    print(f"{tag} {name}" + (f"  [{detail}]" if detail and not cond else ""))
    if not cond:
        FAILS.append(name)


def parts_for(year, make, model, vin_decode=None):
    out = {}
    for m in js.match_vehicle(year, make, model, vin_decode):
        for p in m["top_parts"]:
            out[p["name"]] = p
    return out


# --- import-time lints already passed or we wouldn't be here -------------
check("import + gate lint + family lint pass", True)
check("at least 20 platform families", len(js.PLATFORM_FAMILIES) >= 20,
      str(len(js.PLATFORM_FAMILIES)))

# --- provenance lands on the right generation row ------------------------
p = parts_for(2009, "GMC", "Yukon").get("3rd Row Seat (complete)", {})
check("2009 Yukon 3rd row cites GMT900 group",
      "Tahoe 2007\u201314" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(2017, "GMC", "Yukon").get("3rd Row Seat (complete)", {})
check("2017 Yukon 3rd row cites the 2015-20 group",
      "Tahoe 2015\u201320" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(2004, "Cadillac", "Escalade").get("3rd Row Seat", {})
check("2004 Escalade cites the short-body caveat",
      "Suburban/Yukon XL differ" in p.get("sharedWith", ""),
      p.get("sharedWith", ""))

# --- copied rows: member had no row of its own ---------------------------
p = parts_for(2005, "Porsche", "Cayenne").get("Air Suspension Compressor", {})
check("Cayenne gains Touareg air compressor row",
      "Touareg 2004\u201310" in p.get("sharedWith", ""), str(p))
# Raw DB row (pre-calibration) must carry the donor's pricing verbatim.
_cay = next(pp for pp in js.UNOBTANIUM_DB["cayenne"]["top_parts"]
            if pp["name"] == "Air Suspension Compressor")
check("copied row keeps donor pricing", _cay["low"] == 120 and _cay["high"] == 280,
      f"{_cay['low']}-{_cay['high']}")
p = parts_for(2010, "GMC", "Sierra").get("Tailgate (straight)", {})
check("2010 Sierra gains Silverado tailgate row",
      "Silverado 2007\u201313" in p.get("sharedWith", ""), str(p))
p = parts_for(2000, "Toyota", "Tacoma").get("Rear E-Locker Actuator Motor", {})
check("1st-gen Tacoma gains e-locker row (option-gated → unconfirmed)",
      p.get("trim_status") == "unconfirmed"
      and "4Runner" in p.get("sharedWith", ""), str(p))

# --- sharedYears scoping: claim dropped outside the group window ---------
p = parts_for(2012, "Dodge", "Charger").get('Uconnect 8.4" Touchscreen', {})
check("2012 Charger keeps LX 11\u201314 Uconnect claim",
      "RE2/RB5" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(2016, "Dodge", "Charger").get('Uconnect 8.4" Touchscreen', {})
check("2016 Charger drops the 11\u201314 claim", "sharedWith" not in p, str(p))
check("sharedYears is internal only — never shipped",
      all("sharedYears" not in pp for pp in
          parts_for(2012, "Dodge", "Charger").values()))

# --- trim-gated family rows attach but are never copied ------------------
p = parts_for(2008, "Subaru", "Forester XT").get("XT Turbo Intercooler + Piping", {})
check("Forester XT TMIC listing-confirmed w/ WRX provenance",
      p.get("trim_status") == "listing" and "WRX" in p.get("sharedWith", ""),
      str({k: p.get(k) for k in ("trim_status", "sharedWith")}))

# --- word-boundary gate fix regression (commit 1) ------------------------
p = parts_for(2015, "Ford", "Fiesta ST").get("ST Steering Wheel", {})
check("'Fiesta ST' listing confirms trim ST", p.get("trim_status") == "listing",
      p.get("trim_status", "?"))
p = parts_for(2015, "Ford", "Fiesta").get("ST Steering Wheel", {})
check("plain 'Fiesta' stays unconfirmed", p.get("trim_status") == "unconfirmed",
      p.get("trim_status", "?"))

# --- output_json passthrough ---------------------------------------------
fake = {"id": "t1", "vin": "", "year": 2009, "make": "GMC", "model": "Yukon",
        "_matches": js.match_vehicle(2009, "GMC", "Yukon", None)}
fake["_top_parts"] = fake["_matches"][0]["top_parts"]
fake["_max_value"] = 1
row = js.output_json([fake])[0]
shared = [tp for tp in row["topParts"] if tp.get("sharedWith")]
check("output_json ships sharedWith", bool(shared))
check("output_json never ships sharedYears",
      all("sharedYears" not in tp for tp in row["topParts"]))

# --- phase-3 families: Toyota deep ----------------------------------------
p = parts_for(2002, "Toyota", "Camry").get("Alternator (spin-test at yard)", {})
check("2002 Camry alternator cites 1MZ family w/ V6 caveat",
      "ES300" in p.get("sharedWith", "") and "V6" in p.get("sharedWith", ""),
      p.get("sharedWith", ""))
p = parts_for(2005, "Toyota", "Camry").get("Alternator (spin-test at yard)", {})
check("2005 Camry (3MZ era) drops the claim", "sharedWith" not in p, str(p))
p = parts_for(2001, "Lexus", "RX 300").get("Alternator (spin-test at yard)", {})
check("RX300 gains copied 1MZ alternator row",
      "Camry V6" in p.get("sharedWith", ""), str(p))
p = parts_for(1990, "Toyota", "4Runner").get("22RE EFI Intake/Throttle Body", {})
check("4Runner gains copied 22RE intake row",
      "Toyota Pickup" in p.get("sharedWith", ""), str(p))
p = parts_for(1990, "Toyota", "4Runner").get(
    "Climate Control Panel (works, knobs intact)", {})
check("4Runner climate panel names the trucks of its own era and warns of the other",
      p.get("sharedWith", "").startswith("Toyota Pickup 1989–95 — the 84–88 truck"), p.get("sharedWith", ""))

# --- phase-3: donor notes ship verbatim (no member labels) ----------------
p = parts_for(2006, "Toyota", "Prius").get("Hybrid Battery Pack (complete)", {})
check("gen2 Prius pack carries NiMH module donor note",
      p.get("sharedWith", "").startswith("NiMH modules interchange"),
      p.get("sharedWith", ""))
p = parts_for(2018, "Toyota", "Prius").get("Hybrid Battery Cells (bulk)", {})
check("2018 Prius (Li-ion era) drops the module claim",
      "sharedWith" not in p, str(p.get("sharedWith")))
p = parts_for(1998, "Acura", "Integra").get(
    "Rear Disc Brake Conversion Parts (trailing arms)", {})
check("Integra rear-disc donor note warns about Type R 5-lug",
      "5-lug Type R" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(2007, "Acura", "TL").get("Brembo Front Calipers (Type-S)", {})
check("TL-S Brembo donor note demands knuckles",
      "knuckles" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(2000, "Pontiac", "Grand Prix").get(
    "GTP Supercharger Accessories (pulleys/brackets)", {})
check("L67 donor note scoped to Gen-3 era",
      "Regal GS" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(2005, "Pontiac", "Grand Prix").get(
    "GTP Supercharger Accessories (pulleys/brackets)", {})
check("2005 GTP (Gen-5) drops the L67 claim", "sharedWith" not in p, str(p))

# --- phase-3: Subaru + classics -------------------------------------------
p = parts_for(2005, "Subaru", "Impreza").get("WRX Top-Mount Intercooler", {})
check("Impreza TMIC joins EJ-turbo family",
      "Forester XT" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(2003, "Subaru", "Baja").get("Headlights (clear, non-hazed)", {})
check("Baja gains Legacy GT headlight row w/ base-lamp caveat",
      "base Legacy lamp differs" in p.get("sharedWith", ""),
      p.get("sharedWith", ""))
p = parts_for(2006, "Subaru", "Outback").get("Headlights (clear, non-hazed)", {})
check("2006 Outback cites the 05–07 halogen group (not 00–04)",
      "2005\u201307" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(1999, "Jeep", "Wrangler").get("Half Doors (pair)", {})
check("TJ half doors cite YJ w/ striker caveat",
      "YJ pin vs TJ hoop" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(1985, "Chevrolet", "Blazer").get("K5 Removable Hardtop Parts", {})
check("K5 hardtop excludes 73–75 full tops",
      "73\u201375 full tops differ" in p.get("sharedWith", ""),
      p.get("sharedWith", ""))
p = parts_for(1995, "Chevrolet", "K1500").get("Tailgate (straight)", {})
check("OBS K1500 tailgate cites C/K 88–98",
      "C/K 1988\u201398" in p.get("sharedWith", ""), p.get("sharedWith", ""))
p = parts_for(1980, "Chevrolet", "Monte Carlo").get(
    "Dash Pad (uncracked, G-body)", {})
check("G-body dash pad cites Cutlass + Regal",
      "Cutlass" in p.get("sharedWith", "")
      and "Regal" in p.get("sharedWith", ""), p.get("sharedWith", ""))

# --- family engine data hygiene ------------------------------------------
seen, gated_copies = set(), []
for key, info in js.UNOBTANIUM_DB.items():
    if id(info) in seen:
        continue
    seen.add(id(info))
    for pp in info["top_parts"]:
        if pp.get("sharedWith") and "\n" in pp["sharedWith"]:
            gated_copies.append(f"{key}: newline in sharedWith")
check("sharedWith strings are single-line", not gated_copies, str(gated_copies[:3]))

# =========================================================================
# Part-first interchange v2: verified-groups quality bar
# =========================================================================
import itertools
import json
import os
import re
import random

EF = js.ENGINE_FAMILIES

# --- every family carries at least one verified group (any category) ------
# Phase A (2026-10): some platforms publish clean starter spans while every
# alternator row is turbo-/vendor-/OEM-number-qualified (Z32, BMW M54, VW
# 2.0T, LT1 F-body) — those families are starter-verified and the alternator
# honestly stays at Likely. The gate is: verified evidence SOMEWHERE.
# §56: gm-gen4-60 was split off from gm-gen4-truck (hybrid caution); no list
# we have names the 6.0, so everything in it stays Likely.
_SPLIT_OFF = {"gm-gen4-60"}
_no_group = [fid for fid, f in EF.items()
             if fid not in _SPLIT_OFF and not any(p.get("verified") for p in f["parts"].values())]
check("every family has >=1 verified group (any category)", not _no_group,
      str(_no_group[:5]))

# --- evidence strings are real citations (length + retrieval date) --------
_bad_ev = []
for fid, f in EF.items():
    for cat, p in f["parts"].items():
        v = p.get("verified")
        if not v:
            continue
        ev = v.get("evidence", "")
        if len(ev) < 20 or "retrieved" not in ev:
            _bad_ev.append(f"{fid}/{cat}")
        if not v.get("groups"):
            _bad_ev.append(f"{fid}/{cat}: empty groups")
check("every verified block cites evidence w/ retrieval date", not _bad_ev,
      str(_bad_ev[:5]))

# --- group spans are well-formed and anchored to the family ----------------
_bad_span = []
for fid, f in EF.items():
    for cat, p in f["parts"].items():
        for g in p.get("verified", {}).get("groups", []):
            if len(g) < 1:
                _bad_span.append(f"{fid}/{cat}: empty group")
            for s in g:
                if len(s) != 4 or not (1900 < s[2] <= s[3] < 2035):
                    _bad_span.append(f"{fid}/{cat}: {s}")
        v = p.get("verified")
        if v and not any(
                a[0] == s[0] and s[2] <= a[3] and a[2] <= s[3]
                for g in v["groups"] for s in g for a in f["apps"]):
            _bad_span.append(f"{fid}/{cat}: no group span overlaps family apps")
check("verified group spans well-formed + overlap family apps", not _bad_span,
      str(_bad_span[:5]))

# --- research notes: every family id documented ----------------------------
_notes_path = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "interchange_research.md")
check("interchange_research.md exists", os.path.exists(_notes_path))
_notes = open(_notes_path).read() if os.path.exists(_notes_path) else ""
_undoc = [fid for fid in EF if f"### {fid} " not in _notes]
check("every family has a research-notes section", not _undoc, str(_undoc[:5]))

# --- symmetric consistency: tier(A,B) == tier(B,A) --------------------------
random.seed(20261022)
_asym = []
for fid, f in EF.items():
    cars = []
    for a in f["apps"]:
        make = a[0].split("|")[0]
        model = a[1].rstrip("*") + (" 1500" if a[1].endswith("*") else "")
        for yr in {a[2], a[3], (a[2] + a[3]) // 2}:
            cars.append((yr, make, model))
    for s, d in itertools.islice(itertools.combinations(cars, 2), 40):
        for cat in f["parts"]:
            t1 = js.interchange_tier(f, cat, s, d)
            t2 = js.interchange_tier(f, cat, d, s)
            if t1 != t2:
                _asym.append(f"{fid}/{cat}: {s}->{d} {t1} vs {t2}")
check("interchange_tier is symmetric", not _asym, str(_asym[:3]))

# --- verified tier actually reachable where groups are unambiguous ---------
def _famb(f, yr, mk, md):
    """True when (yr, mk, md) hits an ambig-flagged family app."""
    for a in f["apps"]:
        if js._app_matches(a, yr, mk, md) and len(a) > 4 and a[4].get("ambig"):
            return True
    return False

_unreach = []
for fid, f in EF.items():
    for cat, p in f["parts"].items():
        v = p.get("verified")
        if not v:
            continue
        hit = None
        for g in v["groups"]:
            cars = []
            for s in g:
                mk = s[0].split("|")[0]
                md = s[1].rstrip("*") + (" 1500" if s[1].endswith("*") else "")
                cars.append((s[2], mk, md))
                cars.append((s[3], mk, md))
            for a, b in itertools.combinations(cars, 2):
                if _famb(f, *a) or _famb(f, *b):
                    continue
                if js.interchange_tier(f, cat, a, b) == "verified":
                    hit = (a, b)
                    break
            if hit:
                break
        all_ambig = all(
            _famb(f, s[2], s[0].split("|")[0], s[1].rstrip("*"))
            for g in v["groups"] for s in g)
        if hit is None and not all_ambig:
            _unreach.append(f"{fid}/{cat}")
check("verified tier reachable in every non-ambig family", not _unreach,
      str(_unreach[:5]))

# --- payload: vg groups shipped for every family ----------------------------
# Built here, not read from docs/data: the published file is written by the
# scan, so it is one scan behind whenever the families change.
_payload = js.build_interchange_payload()
_pf = _payload["engineFamilies"]
check("payload family count matches module", len(_pf) == len(EF),
      f"{len(_pf)} vs {len(EF)}")
_no_vg = [pf["id"] for pf in _pf
          if pf["id"] not in _SPLIT_OFF and not any(p.get("vg") for p in pf["parts"].values())]
check("payload ships vg for every family (some category)", not _no_vg,
      str(_no_vg[:5]))
_bad_vg = []
for pf in _pf:
    for cat, pp in pf["parts"].items():
        for g in pp.get("vg", []):
            for s in g:
                if len(s) != 4 or not isinstance(s[0], str) \
                        or not isinstance(s[2], int):
                    _bad_vg.append(f"{pf['id']}/{cat}")
check("payload vg spans are [make, model, lo, hi]", not _bad_vg,
      str(_bad_vg[:5]))
_tiers = [pf for pf in _pf
          for pp in pf["parts"].values() if "tier" in pp]
check("payload never ships a declared tier key", not _tiers)

# =========================================================================
# Phase B explicit fixtures — mirror the hand-verified spot-checks
# =========================================================================
def _tier(fid, cat, a, b):
    return js.interchange_tier(EF[fid], cat, a, b)

check("IS 250 <-> IS 350 06-09 alternator verified",
      _tier("lexus-is2", "alternator",
            (2009, "Lexus", "IS 250"), (2007, "Lexus", "IS 350")) == "verified")
check("IS 250 2012 alternator NOT verified (Base-qualified rows)",
      _tier("lexus-is2", "alternator",
            (2012, "Lexus", "IS 250"), (2009, "Lexus", "IS 250")) != "verified")
check("RDX 2.3T 08<->11 alternator verified",
      _tier("acura-rdx", "alternator",
            (2008, "Acura", "RDX"), (2011, "Acura", "RDX")) == "verified")
check("RDX 3.5 13<->15 starter verified",
      _tier("acura-rdx35", "starter",
            (2013, "Acura", "RDX"), (2015, "Acura", "RDX")) == "verified")
check("Transit Connect 2010<->2013 alternator verified",
      _tier("ford-tc", "alternator",
            (2010, "Ford", "Transit Connect"),
            (2013, "Ford", "Transit Connect")) == "verified")
check("Transit Connect 2011 alternator NOT verified (vendor-qualified)",
      _tier("ford-tc", "alternator",
            (2011, "Ford", "Transit Connect"),
            (2010, "Ford", "Transit Connect")) != "verified")
check("Passat 2.0T 08 <-> GTI 07 starter verified",
      _tier("vw-20t", "starter",
            (2008, "Volkswagen", "Passat"),
            (2007, "Volkswagen", "GTI")) == "verified")
check("Passat 2.0T 2010 starter NOT verified (Bosch-qualified row)",
      _tier("vw-20t", "starter",
            (2010, "Volkswagen", "Passat"),
            (2008, "Volkswagen", "Passat")) != "verified")
check("Sonata/Optima 2.0T 2011-13 share one alternator; the 2.4 of 2014 is not in the 2013 Sonata's list",
      _tier("hk-theta2gdi", "alternator",
            (2012, "Hyundai", "Sonata"), (2012, "Kia", "Optima")) == "verified"
      and _tier("hk-theta-gdi", "alternator",
                (2013, "Hyundai", "Sonata"), (2014, "Hyundai", "Sonata")) != "verified")
check("Intrepid 2.7 99<->01 alternator verified",
      _tier("mopar-lh27", "alternator",
            (1999, "Dodge", "Intrepid"), (2001, "Dodge", "Intrepid")) == "verified")
check("feed alias: Chrysler-make 'Dodge 1500 Pickup' 1998 reaches mopar-magnum",
      "mopar-magnum" in [f["id"] if isinstance(f, dict) and "id" in f else fid
                         for fid, f in EF.items()
                         if any(js._app_matches(a, 1998, "Chrysler", "Dodge 1500 Pickup")
                                for a in f["apps"])])
check("feed alias: raw 'Town &amp; Country' entity 2012 reaches mopar-pentastar",
      any(js._app_matches(a, 2012, "Chrysler", "Town &amp; Country")
          for a in EF["mopar-pentastar"]["apps"]))

# =========================================================================
# Performance-trim platform groups (2026-10) — body parts follow the
# platform even when the engine is trim-unique.
# =========================================================================
_payload2 = js.build_interchange_payload()
_trim_ids = set(js.TRIM_PLATFORM_GROUPS)
_trim_groups = [g for g in _payload2["platformGroups"]
                if g["id"].split("#")[0] in _trim_ids]
check("payload ships a group per trim family x category, or one per list of cars (§50)",
      len(_trim_groups) == sum(1 if isinstance(c, str) else len(c)
                               for t in js.TRIM_PLATFORM_GROUPS.values() for c in t["cats"].values()),
      str(len(_trim_groups)))
check("every trim platform group ships tier=likely (reasoned, not published)",
      all(g["tier"] == "likely" for g in _trim_groups))
check("every trim platform group carries a caveat note",
      all(len(g["note"]) >= 15 for g in _trim_groups))
_said_likely = {f"{f}#{i}" for f, fam in js.PLATFORM_FAMILIES.items() for i, g in enumerate(fam["shared"])
                if g.get("tier") == "likely"}
check("legacy platform groups still ship tier=verified, unless the group itself says likely",
      _said_likely == {"vw-mk7#1"}
      and all(g["tier"] == ("likely" if re.sub(r"-\d+$", "", g["id"]) in _said_likely else "verified")
              for g in _payload2["platformGroups"]
              if g["id"].split("#")[0] not in _trim_ids and g["id"] not in js.SERIES_GROUPS))

# =========================================================================
# §49: a truck under every name the yards use, and one tailgate number across
# the series of one model line.
# =========================================================================
def _tiers(cat, year, make, model, donor):
    """Tiers of the groups that hold both cars, best first."""
    return sorted({g["tier"] for g in _payload2["platformGroups"] if g["cat"] == cat
                   and any(js._app_matches(tuple(a), year, make, model) for a in g["apps"])
                   and any(js._app_matches(tuple(a), *donor) for a in g["apps"])}, reverse=True)


for (cat, y, mk, md, donor), want in {
    ("tailgate", 2005, "Chevrolet", "Silverado 1500", (2003, "GMC", "Sierra 1500")): ["verified"],
    ("tailgate", 2005, "Chevrolet", "Silverado 1500", (2003, "GMC", "Sierra")): ["verified"],
    ("tailgate", 2007, "Chevrolet", "Silverado 1500 Classic", (2003, "GMC", "Sierra 1500")): ["verified"],
    ("tailgate", 2010, "GMC", "Sierra 1500", (2012, "Chevrolet", "Silverado 1500")): ["verified"],
    ("tailgate", 2007, "Chevrolet", "Silverado 1500", (2003, "GMC", "Sierra 1500")): [],          # another body
    ("tow-mirrors", 2004, "Chevrolet", "Silverado 1500", (2003, "GMC", "Sierra 1500")): ["verified"],
    ("tailgate", 1990, "Chevrolet", "S-10", (1989, "GMC", "S-15")): ["verified"],
    ("tailgate", 1998, "GMC", "Sonoma", (2002, "Chevrolet", "S10/S15/Sonoma")): ["verified"],
    ("tailgate", 1998, "GMC", "Sonoma", (1989, "GMC", "S-15")): [],
    ("tailgate", 1995, "Chevrolet", "C1500", (1990, "Chevrolet", "K2500")): ["verified"],
    ("tailgate", 1995, "Chevrolet", "C1500", (1993, "Chevrolet", "1500 Pickup")): ["verified"],
    ("tailgate", 1995, "Chevrolet", "C1500", (1995, "Chevrolet", "K1500 Suburban")): [],          # no pickup
    ("tailgate", 2012, "Ford", "F-250 Super Duty", (2010, "Ford", "F-350 Super Duty")): ["verified"],
    ("headlights", 2006, "Subaru", "Legacy", (2005, "Subaru", "Legacy Outback")): ["verified"],
    # one number across the series of a line: Likely
    ("tailgate", 2005, "Chevrolet", "Silverado 1500", (2004, "Chevrolet", "Silverado 2500HD")): ["likely"],
    ("tailgate", 2010, "GMC", "Sierra 1500", (2014, "GMC", "Sierra 2500HD")): ["likely"],
    ("tailgate", 2005, "Dodge", "Ram 1500", (2009, "Dodge", "Ram 2500")): ["likely"],
    ("tailgate", 2009, "Dodge", "Ram 1500", (2009, "Dodge", "Ram 2500")): [],                     # the new 1500
    ("tailgate", 2000, "Chevrolet", "Silverado 1500", (2000, "Chevrolet", "Silverado 2500")): [],  # may be the old body
    # one number too, but another model: waits for the owner
    ("tailgate", 2005, "Chevrolet", "Silverado 2500HD", (2004, "GMC", "Sierra 2500HD")): [],
    ("tailgate", 2005, "Ford", "F-250 Super Duty", (2004, "Ford", "F-350 Super Duty")): [],
    ("tailgate", 1995, "Chevrolet", "C1500", (1995, "GMC", "Sierra 1500")): [],
    # §50: a facelift, a new number or another body inside a group's years
    ("side-mirrors", 2004, "Ford", "Escape", (2006, "Mazda", "Tribute")): ["verified"],
    ("side-mirrors", 2004, "Ford", "Escape", (2009, "Mercury", "Mariner")): [],
    ("side-mirrors", 2012, "Ford", "Escape", (2009, "Mercury", "Mariner")): ["verified"],
    ("headlights", 2000, "Ford", "F-150", (2002, "Ford", "Expedition")): ["verified"],
    ("headlights", 1997, "Ford", "F-150", (2002, "Ford", "Expedition")): [],
    ("climate-control", 1988, "Toyota", "Pickup", (1989, "Toyota", "4Runner")): ["verified"],
    ("climate-control", 1988, "Toyota", "Pickup", (1992, "Toyota", "4Runner")): [],
    ("gauge-cluster", 1992, "Toyota", "Pickup", (1986, "Toyota", "4Runner")): [],
    ("headlights", 2016, "Volkswagen", "Golf", (2017, "Volkswagen", "GTI")): ["likely"],
    ("headlights", 2016, "Volkswagen", "Golf", (2019, "Volkswagen", "GTI")): [],
    ("headlights", 2005, "Ford", "Crown Victoria", (2005, "Mercury", "Grand Marquis")): [],
    ("headlights", 2005, "Lincoln", "Town Car", (2005, "Mercury", "Grand Marquis")): [],
    ("tail-lights", 2004, "Mercury", "Marauder", (2004, "Mercury", "Grand Marquis")): ["likely"],
    ("headlights", 2004, "Mercury", "Marauder", (2007, "Mercury", "Grand Marquis")): [],
    ("window-switch", 2005, "Ford", "Crown Victoria", (2007, "Mercury", "Grand Marquis")): ["likely"],
    ("window-switch", 2005, "Ford", "Crown Victoria", (2009, "Mercury", "Grand Marquis")): [],      # §51: another number
    ("window-switch", 2011, "Ford", "Crown Victoria", (2009, "Mercury", "Grand Marquis")): ["likely"],
    ("window-switch", 2005, "Ford", "Crown Victoria", (2009, "Lincoln", "Town Car")): [],
    ("headlights", 2003, "BMW", "325i", (2004, "BMW", "330i")): ["likely"],
    ("headlights", 2003, "BMW", "325i", (2003, "BMW", "325ci")): [],                                # sedan, coupe
    ("headlights", 2003, "BMW", "325i", (2001, "BMW", "325i")): [],                                 # facelift 9/2001
    ("headlights", 2006, "BMW", "M3", (2003, "BMW", "330ci")): ["likely"],
    ("headlights", 2006, "BMW", "M3", (2005, "BMW", "330ci")): [],
    ("tail-lights", 2006, "BMW", "M3", (2005, "BMW", "330ci")): ["likely"],
    ("window-switch", 2003, "BMW", "325i", (2003, "BMW", "325ci")): ["likely"],
    ("window-switch", 2003, "BMW", "325i", (2006, "BMW", "325i")): [],                              # the next body
    ("window-regulator", 2003, "BMW", "325ci", (2003, "BMW", "325i")): [],
    ("headlights", 2006, "BMW", "530i", (2009, "BMW", "535i")): [],
    ("tail-lights", 2010, "BMW", "M5", (2009, "BMW", "528i")): ["likely"],
    ("headlights", 2004, "Dodge", "Neon SRT-4", (2005, "Dodge", "Neon")): ["likely"],
    ("headlights", 2004, "Dodge", "Neon SRT-4", (2001, "Dodge", "Neon")): [],
    ("climate-control", 2009, "Subaru", "Impreza WRX", (2011, "Subaru", "Impreza")): [],            # §51: automatic / manual
    ("climate-control", 2009, "Subaru", "Impreza WRX", (2011, "Subaru", "WRX")): ["likely"],
    ("window-switch", 2009, "Subaru", "Impreza WRX", (2011, "Subaru", "Impreza")): ["likely"],
    ("window-switch", 2016, "Subaru", "WRX", (2013, "Subaru", "Impreza")): [],
    ("window-switch", 2016, "Subaru", "WRX", (2016, "Subaru", "Impreza")): ["likely"],
    ("window-switch", 2006, "BMW", "525i", (2008, "BMW", "528i")): [],
    ("window-switch", 2009, "BMW", "528i", (2010, "BMW", "535i")): ["likely"],
    ("window-switch", 2005, "Mercedes-Benz", "E55 Amg", (2006, "Mercedes-Benz", "E-Class")): ["likely"],
    ("window-switch", 2005, "Mercedes-Benz", "E55 Amg", (2008, "Mercedes-Benz", "E-Class")): [],
    ("climate-control", 2009, "Subaru", "Impreza WRX", (2013, "Subaru", "Impreza")): [],
    ("window-switch", 2008, "Volkswagen", "GTI", (2007, "Volkswagen", "Rabbit")): ["likely"],
    ("window-switch", 2008, "Volkswagen", "GTI", (2006, "Volkswagen", "Golf")): [],                 # still the MkIV
    ("liftgate", 2012, "Chevrolet", "Traverse", (2012, "GMC", "Acadia")): [],                       # only its motor
    ("liftgate", 2016, "Chevrolet", "Tahoe", (2016, "GMC", "Yukon")): [],
}.items():
    got = _tiers(cat, y, mk, md, donor)
    check(f"{cat}: {y} {md} and {donor[0]} {donor[2]}: {want[0] if want else 'no claim'}", got == want, str(got))
check("a series group never leaves its model line, and says which number it rests on",
      all(len({(a[0], a[1].split()[0]) for a in g["apps"]}) == 1 and re.search(r"\d{7,8}", g["note"])
          for g in js.SERIES_GROUPS.values()))


def _on_car(year, make, model, part):
    """(row's years, its "same part on" text) of a car's own list."""
    rows = [p for e in js.match_vehicle(year, make, model) for p in e["top_parts"] if p["name"].startswith(part)]
    return [(p.get("fits"), p.get("sharedWith", "").split(" — ")[0]) for p in rows]


for (y, mk, md, part), want in {
    (2004, "Ford", "Escape", "Side Mirrors"): [("2001–2007", "Tribute 2001–07 · Mariner 2005–07")],
    (2009, "Mercury", "Mariner", "Side Mirrors"): [("2008–2011", "Escape 2008–12 · Tribute 2008–11")],
    (2012, "Ford", "Escape", "Side Mirrors"): [("2008–2012", "Tribute 2008–11 · Mariner 2008–11")],
    (1997, "Ford", "Expedition", "Headlights"): [("1997–1998", "")],
    (2000, "Ford", "Expedition", "Headlights"): [("1999–2002", "F-150 1998–2002")],
    (1987, "Toyota", "4Runner", "Climate Control Panel"): [("1984–1989", "Toyota Pickup 1984–88")],
    (1993, "Toyota", "Pickup", "Climate Control Panel"): [("1989–1995", "4Runner 1990–95")],
}.items():
    got = _on_car(y, mk, md, part)
    check(f"§50 on the car's own list, {y} {md} {part}: {want[0]}", got == want, str(got))

check("§50 each version has its own note",
      "blind-spot" not in js.match_vehicle(2004, "Ford", "Escape")[0]["top_parts"][0].get("sharedWith", "")
      and ["blind-spot" in g["note"] for g in _payload2["platformGroups"] if g["id"].startswith("escape-cd2#")] == [False, True])
# §50: the words of a category find the part, not a row that only names it.
_ROWS = {p["name"].lower() for e in js.UNOBTANIUM_DB.values() for p in e["top_parts"]}
for cat, want, never in (
        ("liftgate", ("rear liftgate (", "rear hatch +"), r"motor|tail light|glass \+|door|seat|regulator"),
        ("fender", ("fenders",), r"amp|dually|flare|trim"),
        ("hood", ("hood",), r"scoop$|ornament|strut|grille"),
        ("tailgate", ("tailgate",), r"steps|spoiler|hardtop|motor|latch"),
        ("headlights", ("headlight",), r"bezel|switch|module|ballast"),
        ("window-regulator", ("window regulator +",), r"liftgate|vent glass"),
        ("starter", ("starter (",), r"coils|accessories|alternator")):
    toks = js.INTERCHANGE_PART_CATEGORIES[cat]["tokens"]
    hits = {n for n in _ROWS if any(t in n for t in toks)}
    bad = sorted(n for n in hits if re.search(never, n))
    check(f"§50 {cat}: its words find {len(hits)} row names, none of another part",
          hits and not bad and all(any(w in n for w in want) for n in hits), str(bad or sorted(hits)[:4]))
_ten = _payload2["trimEngineNotes"]
check("trimEngineNotes shipped for unique-engine trims", len(_ten) >= 10)
check("E46 M3 2002 hits a trim engine note (S54 honesty)",
      any(any(js._app_matches(tuple(a), 2002, "BMW", "M3") for a in t["apps"])
          for t in _ten))
check("E46 M3 2002 reaches the window-regulator platform group",
      any(g["cat"] == "window-regulator"
          and any(js._app_matches(tuple(a), 2002, "BMW", "M3")
                  for a in g["apps"])
          and any(js._app_matches(tuple(a), 2003, "BMW", "325ci")
                  for a in g["apps"])
          for g in _trim_groups))
check("Mercedes prefixed feed spelling reaches the AMG groups",
      any(g["id"].startswith("mb-w211-e55")
          and any(js._app_matches(tuple(a), 2005, "Mercedes-Benz",
                                  "Mercedes E-Class") for a in g["apps"])
          for g in _trim_groups))
check("no trim group claims an engine category",
      all(g["cat"] not in ("alternator", "starter") for g in _trim_groups))
check("gauge clusters never cross a trim boundary (unique faces)",
      all(g["cat"] != "gauge-cluster" for g in _trim_groups))

# Trim engine families with published rows get real tiers.
check("Neon SRT-4 04<->05 alternator verified",
      _tier("mopar-srt4", "alternator",
            (2004, "Dodge", "Neon Srt-4"),
            (2005, "Dodge", "Neon Srt-4")) == "verified")
check("Marauder 03<->04 starter verified (dual case styles noted)",
      _tier("mercury-marauder", "starter",
            (2003, "Mercury", "Marauder"),
            (2004, "Mercury", "Marauder")) == "verified")
check("R32 2008 starter verified",
      _tier("vw-r32-32", "starter",
            (2008, "Volkswagen", "R32"),
            (2008, "Volkswagen", "R32")) == "verified")
check("SRT-4 never matches the 2.0 Neon family (engine split)",
      not any(js._app_matches(a, 2004, "Dodge", "Neon Srt-4")
              for a in EF["mopar-neon"]["apps"]))

# =========================================================================
# P0 part catalog (PART_CATALOG_SPEC, 2026-10) — rule classes, honesty
# notes, taxonomy fixes, generation windows.
# =========================================================================
_p0 = js.build_interchange_payload()
CATS = {c["id"]: c for c in _p0["categories"]}
PC = js.INTERCHANGE_PART_CATEGORIES

check("payload ships schemaVersion 2", _p0["schemaVersion"] == 2)
check("45 categories ship (25 P0 + 4 intake/P1 lights-up + wheels + 9 aftermarket-layer + 5 tier D + wiper)",
      len(CATS) == 45, str(len(CATS)))
check("tier C wiper-motor present, body kind, exact price rows only",
      CATS.get("wiper-motor", {}).get("kind") == "body"
      and CATS["wiper-motor"].get("priceTokens") == ["=wiper motor", "=windshield wiper motor"])
check("tier D wave 1 categories present, body kind",
      all(CATS.get(c, {}).get("kind") == "body" for c in
          ("sunroof", "center-console", "door-panel", "blower-motor", "fog-lights")))
# 2026-11-09 aftermarket-layer categories (scraper/test_am_gates.py checks
# their kinds, tokens and the gated app rows)
check("aftermarket-layer categories present",
      all(c in CATS for c in ("radiator", "ac-compressor", "ac-condenser", "heater-core", "evaporator",
                              "throttle-body", "fuel-pump-module", "cv-axle", "strut")))
_P0_NEW = ["engine-assembly", "ignition-coils", "transmission-auto", "ecm",
           "radio", "front-seats", "door-front", "fender", "hood",
           "bumper-front", "grille", "trunk-lid", "liftgate"]
check("all 13 new categories present", all(c in CATS for c in _P0_NEW))
_INTAKE_NEW = ["intake-manifold", "airbox", "door-rear", "bumper-rear"]
check("intake + P1 lights-up categories present",
      all(c in CATS for c in _INTAKE_NEW))

# Rule classes (spec §3): A=engine, B=body, C=combo, D=exact.
check("engine assembly + coils are class A (engine kind)",
      CATS["engine-assembly"]["kind"] == "engine"
      and CATS["ignition-coils"]["kind"] == "engine")
check("transmission + ECM are class C (combo kind)",
      CATS["transmission-auto"]["kind"] == "combo"
      and CATS["ecm"]["kind"] == "combo")
check("radio is class D (exact kind) — electronics never cross models",
      CATS["radio"]["kind"] == "exact")
check("panels are class B (body kind)",
      all(CATS[c]["kind"] == "body" for c in
          ("door-front", "fender", "hood", "bumper-front", "grille",
           "trunk-lid", "liftgate", "front-seats")))

# Mandatory honesty notes (spec §4) — computed into the payload, not UI-only.
_ea_notes = " ".join(CATS["engine-assembly"]["notes"]).lower()
# §56: "any donor in this family carries the same long block" was wrong for the
# 54 families that hold several sizes, and for many with one.
_ea = {f["id"]: f["parts"]["engine-assembly"]["note"] for f in _p0["engineFamilies"]}
check("engine assembly: a family with several sizes says so, one with one size names versions",
      all(("more than one size" in _ea[k]) == (len(f["engine"]["liters"]) > 1)
          and ("one size, but versions changed" in _ea[k]) == (len(f["engine"]["liters"]) == 1)
          for k, f in EF.items())
      and not any("same long block" in n for n in _ea.values()))
check("engine assembly: every size can be read (in the family's name or in its note)",
      all(all(f"{x:.1f}" in f["display"] or f"{x:.1f}" in _ea[k] for x in f["engine"]["liters"])
          for k, f in EF.items() if len(f["engine"]["liters"]) > 1))
check("engine assembly: the 8th VIN character only where it is the engine code",
      "8th character" in _ea["gm-gen3-truck"] and "8th character" in _ea["ford-46-2v"]
      and not any("8th character" in _ea[k] for k, f in EF.items()
                  if any(m in ("Toyota", "Lexus", "Scion", "Honda", "Acura", "Nissan", "Infiniti",
                               "Subaru", "Volkswagen", "Audi", "BMW", "MINI", "Mercedes-Benz", "Volvo")
                         for a in f["apps"] for m in a[0].split("|"))))
check("engine assembly ships all three §4 honesty notes",
      "long block" in _ea_notes and "mileage" in _ea_notes
      and "hours" in _ea_notes and "call ahead" in _ea_notes)
check("engine assembly + transmission ship no resale band (noValue)",
      CATS["engine-assembly"].get("noValue") is True
      and CATS["transmission-auto"].get("noValue") is True
      and not any(CATS[c].get("noValue")
                  for c in CATS if c not in
                  ("engine-assembly", "transmission-auto")))
check("transmission rowWarn demands the case-tag code check",
      "code" in CATS["transmission-auto"]["rowWarn"]
      and "code" in " ".join(CATS["transmission-auto"]["notes"]).lower())
check("radio note covers VIN-lock/anti-theft",
      "vin-lock" in " ".join(CATS["radio"]["notes"]).lower()
      or "anti-theft" in " ".join(CATS["radio"]["notes"]).lower())
check("front seats warn about seat-mounted airbags",
      "airbag" in " ".join(CATS["front-seats"]["notes"]).lower())
check("every combo/exact category carries notes (never a bare fit claim)",
      all(CATS[c].get("notes") for c in CATS
          if CATS[c]["kind"] in ("combo", "exact")))
check("headlights + tail lights carry the facelift note",
      "facelift" in " ".join(CATS["headlights"]["notes"]).lower()
      and "facelift" in " ".join(CATS["tail-lights"]["notes"]).lower())

# Class A synthesis: every family answers assembly + coils with no vg
# (Verified for assemblies comes only from a donor VIN decode, app-side).
check("every engine family ships engine-assembly + ignition-coils parts",
      all("engine-assembly" in f["parts"] and "ignition-coils" in f["parts"]
          for f in _p0["engineFamilies"]))
check("no family claims a verified group for the assembly (decode-only tier)",
      all("vg" not in f["parts"]["engine-assembly"]
          for f in _p0["engineFamilies"]))

# Honest refusal: exact/combo categories never ride platform groups —
# a chassis-mate's radio or transmission is not a claim we can make.
check("no platform group ships an exact/combo category",
      all(g["cat"] not in ("radio", "transmission-auto", "ecm")
          for g in _p0["platformGroups"]))
check("no platform group ships an engine category",
      all(CATS.get(g["cat"], {}).get("kind") != "engine"
          for g in _p0["platformGroups"]))

# Taxonomy fixes (spec §6): ordered priceTokens, specific-first.
check("starter quotes exact row first (STARTER SOLENOID hazard)",
      PC["starter"]["priceTokens"][0] == "=starter")
check("tow mirrors quote tow rows before any plain mirror",
      PC["tow-mirrors"]["priceTokens"][0].startswith("tow")
      and PC["tow-mirrors"]["priceTokens"][-1] == "mirror")
check("3rd row seat never substring-matches a brake light",
      all("row" in t or "seat" in t
          for t in PC["third-row-seat"]["priceTokens"])
      and "3rd" not in PC["third-row-seat"]["priceTokens"]
      and "third" not in PC["third-row-seat"]["priceTokens"])
check("3rd row seat: every donor line says the car may not have had one (PARTS_GAPS §35)",
      "third row" in PC["third-row-seat"].get("rowWarn", "")
      and "third row" in CATS["third-row-seat"].get("rowWarn", ""))

# Generation windows (spec §5.1).
GENS = {(mk, md): wins for mk, md, wins in js.MODEL_GENERATIONS}


def _gen_win(mk, md, yr):
    for lo, hi in GENS.get((mk, md), ()):
        if lo <= yr <= hi:
            return (lo, hi)
    return None


check("payload ships the generation table",
      len(_p0["modelGenerations"]) == len(js.MODEL_GENERATIONS)
      and len(_p0["modelGenerations"]) >= 190)
check("Altima 2015<->2013 share a window; 2012 does not",
      _gen_win("Nissan", "Altima", 2015) == _gen_win("Nissan", "Altima", 2013)
      and _gen_win("Nissan", "Altima", 2012)
      != _gen_win("Nissan", "Altima", 2013))
check("Tahoe 2008<->2014 share the GMT900 window",
      _gen_win("Chevrolet", "Tahoe", 2008)
      == _gen_win("Chevrolet", "Tahoe", 2014) == (2007, 2014))
check("feed aliases carry identical windows (Ram Pickup = Ram 1500)",
      all(w in GENS[("Dodge", "Ram 1500")]
          for w in GENS[("Dodge", "Ram Pickup")]))
check("Ram-make 1500 row exists for post-split feed spellings",
      _gen_win("Ram", "1500", 2015) == (2009, 2018))
check("Town & Country ships all three feed spellings",
      GENS[("Chrysler", "Town & Country")]
      == GENS[("Chrysler", "Town And Country")]
      == GENS[("Chrysler", "Town &amp; Country")])
check("civic 1995<->1997 do NOT share a window (EG/EK split)",
      _gen_win("Honda", "Civic", 1995) != _gen_win("Honda", "Civic", 1997))
check("no window predates 1960 or runs past 2035",
      all(1960 < lo <= hi < 2036
          for wins in GENS.values() for lo, hi in wins))
# The 2026-10 model-normalization worker rewrites feed spellings before they
# reach the payload. Generation rows key on squashed forms, which must absorb
# every canon rewrite — a canon change that squashes a row out of the table
# would silently kill its class-B coverage.
_gen_keys = {(mk.lower(), js._squash_model(md, mk))
             for mk, md, _ in js.MODEL_GENERATIONS}
check("every generation row survives model normalization (squash-stable)",
      all((mk.lower(), js._squash_model(js.normalize_model(md, mk), mk))
          in _gen_keys for mk, md, _ in js.MODEL_GENERATIONS))

# PARTS_GAPS §38 (2026-12-23): the other ~940 names, model_generations.txt.
_txt38 = js._read_model_generations(js.MODEL_GENERATIONS_FILE.read_text(encoding="utf-8"))
check("§38 every line of model_generations.txt is in the table and names its basis",
      len(_txt38) > 900 and all(basis.strip() and (mk, md, w) in js.MODEL_GENERATIONS for mk, md, w, basis in _txt38),
      str(len(_txt38)))


def _raises38(line):
    try:
        js._read_model_generations(line)
    except ValueError as exc:
        return "line 1" in str(exc)
    return False


check("§38 a line without a basis, or with a window that is no span, stops the scan's import",
      _raises38("Ford | Escort | 1991-1996") and _raises38("Ford | Escort | 1991 | CT120")
      and _raises38("Ford | Escort |  | CT120") and not js._read_model_generations("# a comment\n\n"))
_dup38 = ("Ford", "Windstar!", ((1995, 2003),))
js.MODEL_GENERATIONS.append(_dup38)
_lint38 = js._lint_model_generations()
js.MODEL_GENERATIONS.remove(_dup38)
check("§38 the lint refuses one name under two spellings with different years",
      any("other windows" in x for x in _lint38) and not js._lint_model_generations(), str(_lint38))
_win38 = {
    # one body, one window; the next body, the next window
    ("Ford", "Windstar", 1998): (1995, 1998), ("Ford", "Windstar", 1999): (1999, 2003),
    ("Lexus", "RX 330", 2005): (2004, 2006), ("BMW", "528i", 2009): (2004, 2010),
    ("Chevrolet", "Silverado 1500", 2006): (1999, 2006), ("Chevrolet", "Silverado 1500", 2007): (2007, 2013),
    ("Toyota", "Tacoma", 2004): (1995, 2004), ("Ford", "Mustang", 2010): (2010, 2014),
    # the app's own spellings (its model aliases)
    ("Subaru", "Crosstrek", 2014): (2013, 2017), ("Subaru", "WRX", 2012): (2008, 2014),
    ("Subaru", "WRX STI", 2016): (2015, 2021), ("Mazda", "Miata (MX-5)", 1992): (1990, 1997),
    # a year that holds two bodies has none
    ("Nissan", "Versa", 2012): None, ("Volkswagen", "Jetta", 2005): None, ("Chevrolet", "Tahoe", 2000): None,
    ("GMC", "Yukon", 2000): None, ("Kia", "Optima", 2006): None, ("Kia", "Spectra", 2004): None,
    ("Jeep", "Compass", 2017): None, ("Ford", "F-250", 1997): None, ("Ford", "F-250", 1999): None,
    ("Cadillac", "CTS", 2014): None, ("BMW", "328i", 2012): None, ("Jeep", "Wrangler", 2018): None,
    # bodies sold on under a name of their own (§39)
    ("Nissan", "Rogue Select", 2014): (2008, 2015), ("Chevrolet", "Cruze Limited", 2016): (2016, 2016),
    ("Chevrolet", "Impala Limited", 2015): (2014, 2016), ("Ram", "1500 Classic", 2021): (2019, 2024),
    ("Pontiac", "Montana SV6", 2005): (2005, 2009), ("Pontiac", "Montana", 2005): (1999, 2005),
}
_bad38 = [(k, _gen_win(*k), w) for k, w in _win38.items() if _gen_win(*k) != w]
check(f"§38 body years of {len(_win38)} sample cars", not _bad38, str(_bad38))
_sq38 = {}
for _mk, _md, _w in js.MODEL_GENERATIONS:
    _sq38.setdefault((_mk.lower(), re.sub(r"[^a-z0-9]", "", _md.lower())), set()).add(_w)
check("§38 two spellings the app squashes to one carry the same years",
      not [k for k, w in _sq38.items() if len(w) > 1])
_nowin39 = [(mk, own, y) for mk, _n, y0, y1, _v, own, _r in js._CARRYOVER_RULES
            if own and not own.startswith(("=", "Impreza WRX")) for y in range(y0, y1 + 1) if _gen_win(mk, own, y) is None]
check("§39 every name a car gets from its VIN has body years", not _nowin39, str(_nowin39))

# =========================================================================
# Intake system + P1 lights-up (owner request, 2026-10-25)
# =========================================================================
check("intake manifold is class A (engine kind)",
      CATS["intake-manifold"]["kind"] == "engine")
check("airbox + rear door + rear bumper are class B (body kind)",
      all(CATS[c]["kind"] == "body"
          for c in ("airbox", "door-rear", "bumper-rear")))

# Class A synthesis: every family answers the manifold search, and NO
# family carries a verified group — no published manifold application list
# exists in the research notes, so every donor is "Likely fit — verify
# part number". The doctrine: never invent fitment.
check("every engine family ships an intake-manifold part",
      all("intake-manifold" in f["parts"] for f in _p0["engineFamilies"]))
check("no family claims a verified group for the manifold (no evidence)",
      all("vg" not in f["parts"]["intake-manifold"]
          for f in _p0["engineFamilies"]))

# Mandatory verify note + rowWarn (the transmission-code-note pattern):
# within-family manifold variations must be said out loud.
_im_notes = " ".join(CATS["intake-manifold"]["notes"]).lower()
check("manifold notes flag California emissions + throttle-type splits",
      "california" in _im_notes and "throttle" in _im_notes)
check("manifold rowWarn demands the casting/part-number check",
      "casting" in CATS["intake-manifold"]["rowWarn"])

# Token hygiene (spec §6.3 hazard class):
check("manifold never quotes a bare intake/manifold substring",
      "intake" not in PC["intake-manifold"]["priceTokens"]
      and "manifold" not in PC["intake-manifold"]["priceTokens"])
check("rear door never substring-matches GLASS DOOR REAR",
      all(t not in "glass door rear"            # "="-prefixed = exact match,
          for t in PC["door-rear"]["priceTokens"]  # immune by definition
          if not t.startswith("=")))
check("rear bumper never quotes a bare rear-bumper substring (REINFORC rows)",
      "rear bumper" not in PC["bumper-rear"]["priceTokens"]
      and "bumper" not in PC["bumper-rear"]["priceTokens"])
check("rear panel clones carry the paint rowWarn",
      "paint" in CATS["door-rear"]["rowWarn"]
      and "paint" in CATS["bumper-rear"]["rowWarn"])
check("airbox note says engine-specific (platform claim stays honest)",
      "engine" in " ".join(CATS["airbox"]["notes"]).lower())

# Part-picker synonym contract: the app's suggest filter is
# label.includes(q) || tokens.some(t => t.includes(q)) — all five owner
# synonyms must surface an intake category.
def _suggest_hits(q):
    return [c["id"] for c in _p0["categories"]
            if q in c["label"].lower()
            or any(q in t for t in c["tokens"])]

check("'intake' finds both intake categories",
      {"intake-manifold", "airbox"} <= set(_suggest_hits("intake")))
for _q, _want in [("airbox", "airbox"), ("air box", "airbox"),
                  ("air cleaner", "airbox"),
                  ("intake manifold", "intake-manifold")]:
    check(f"'{_q}' finds {_want}", _want in _suggest_hits(_q),
          str(_suggest_hits(_q)))

# Acceptance fixture (owner, 2026-10-25): 1998 Toyota 4Runner 'intake'.
# Manifold: both 3rd-gen families answer, both Likely (no vg).
_r98_fams = [f for f in _p0["engineFamilies"]
             if "intake-manifold" in f["parts"]
             and any(js._app_matches(tuple(a[:4]), 1998, "Toyota", "4Runner")
                     for a in f["apps"])]
check("1998 4Runner manifold -> 3RZ + 5VZ families (chip chooser)",
      {f["id"] for f in _r98_fams} == {"toyota-rz", "toyota-5vz"},
      str([f["id"] for f in _r98_fams]))
check("1998 4Runner manifold donors are all Likely (no vg shipped)",
      all("vg" not in f["parts"]["intake-manifold"] for f in _r98_fams))
# Airbox: class B rides the 3rd-gen window — 1998 donor pool is 1996-2002.
check("1998 4Runner airbox window is the 3rd gen (1996-2002)",
      _gen_win("Toyota", "4Runner", 1998) == (1996, 2002))

# Browse mode (2026-10-23): engine-class categories browse by FAMILY data
# (select a family, donors by application list + decode) — they must not
# carry spotted-part tokens that would silently keyword-match instead.
# Body-class categories browse by spotted-part tokens — they must have some.
check("browse: engine assembly ships no spotted tokens (family browse only)",
      PC["engine-assembly"]["tokens"] == [])
check("browse: every body category ships spotted-part tokens",
      all(PC[c]["tokens"] for c in PC if PC[c]["kind"] == "body"),
      str([c for c in PC if PC[c]["kind"] == "body" and not PC[c]["tokens"]]))

# Yaris/Echo/Scion 1NZ coverage (2026-10-23, owner-reported miss): the
# Canadian-market MY2006 XP90 Yaris and the 2016-18 XP130 facelift are both
# 1NZ-FE and belong to the family; the 2019-20 US Yaris is the Mazda2-based
# P5 1.5 and must stay OUT. Toyota-prefixed feed spellings of the Scion
# models must land in the same families as their Scion-make rows.
_1nz = js.ENGINE_FAMILIES["toyota-1nz"]["apps"]


def _fam_hit(fid, year, make, model):
    return any(js._app_matches(a, year, make, model)
               for a in js.ENGINE_FAMILIES[fid]["apps"])


check("1nz: 2006 Yaris (Canadian MY2006 XP90) is in the family",
      _fam_hit("toyota-1nz", 2006, "Toyota", "Yaris"))
check("1nz: 2016-18 XP130 facelift Yaris is in the family",
      _fam_hit("toyota-1nz", 2016, "Toyota", "Yaris")
      and _fam_hit("toyota-1nz", 2018, "Toyota", "Yaris"))
check("1nz: 2019 Mazda2-based Yaris is honestly excluded",
      not any(any(js._app_matches(a, 2019, "Toyota", "Yaris")
                  for a in f["apps"])
              for f in js.ENGINE_FAMILIES.values()))
check("1nz: 'Toyota / Scion xA' and 'Toyota / Scion xB' aliases match",
      _fam_hit("toyota-1nz", 2005, "Toyota", "Scion xA")
      and _fam_hit("toyota-1nz", 2005, "Toyota", "Scion xB"))
check("2az/2ar: 'Toyota / Scion tC' alias lands in the right gen's family",
      _fam_hit("toyota-2az", 2008, "Toyota", "Scion tC")
      and _fam_hit("toyota-2ar", 2013, "Toyota", "Scion tC"))
check("2zr: 'Toyota / Scion xD' alias matches",
      _fam_hit("toyota-2zr", 2010, "Toyota", "Scion xD"))
check("1nz: starter has NO verified groups (dual-published 0336/0401)",
      "verified" not in js.ENGINE_FAMILIES["toyota-1nz"]["parts"]["starter"])
check("1nz: alternator verified covers 16-18 but NOT the 2015 date-split",
      any(any(r[:2] == ("Toyota", "Yaris") and r[2] == 2016 and r[3] == 2018
              for r in g)
          for g in js.ENGINE_FAMILIES["toyota-1nz"]["parts"]["alternator"]
          ["verified"]["groups"])
      and not any(any(r[2] <= 2015 <= r[3] and r[:2] == ("Toyota", "Yaris")
                      for r in g)
                  for g in js.ENGINE_FAMILIES["toyota-1nz"]["parts"]
                  ["alternator"]["verified"]["groups"]))
check("gens: Yaris window opens 2006, 2012 (old sedan, new hatch) has none and the Mazda-based 19-20 is its own",
      _gen_win("Toyota", "Yaris", 2006) == (2006, 2011)
      and _gen_win("Toyota", "Yaris", 2012) is None
      and _gen_win("Toyota", "Yaris", 2019) == (2019, 2020)
      and _gen_win("Toyota", "Yaris", 2018) == (2013, 2018))
# Next-tier coverage (2026-10-23): Sentra B17, Juke, R52 Pathfinder.
check("mra8: Sentra 2013-19 covered; 2020+ (B18, different engine) is not",
      _fam_hit("nissan-mra8", 2013, "Nissan", "Sentra")
      and _fam_hit("nissan-mra8", 2019, "Nissan", "Sentra")
      and not _fam_hit("nissan-mra8", 2020, "Nissan", "Sentra"))
check("mr16t: Juke 2011-17 covered, alternator verified spans all years",
      _fam_hit("nissan-mr16t", 2011, "Nissan", "Juke")
      and _fam_hit("nissan-mr16t", 2017, "Nissan", "Juke")
      and js.ENGINE_FAMILIES["nissan-mr16t"]["parts"]["alternator"]
      ["verified"]["groups"] == [[("Nissan", "Juke", 2011, 2017)]])
check("vq35de: R52 Pathfinder 13-16 in; VQ35DD-era 2017 honestly out",
      _fam_hit("nissan-vq35de", 2013, "Nissan", "Pathfinder")
      and _fam_hit("nissan-vq35de", 2016, "Nissan", "Pathfinder")
      and not _fam_hit("nissan-vq35de", 2017, "Nissan", "Pathfinder"))
check("fusion-cd4: 2016 Fusion covered; alt group skips the VIN-split 2014",
      _fam_hit("ford-fusion-cd4", 2016, "Ford", "Fusion")
      and js.ENGINE_FAMILIES["ford-fusion-cd4"]["parts"]["alternator"]
      ["verified"]["groups"] == [[("Ford", "Fusion", 2013, 2013),
                                  ("Ford", "Fusion", 2015, 2016)]])
check("fusion: no 1.5/1.6 EcoBoost family ships (all rows option-qualified)",
      "ford-fusion-15eb" not in js.ENGINE_FAMILIES)
check("vw-mk4: Jetta/Golf/Beetle + New Beetle spellings all land; Mk3 is out",
      _fam_hit("vw-mk4", 2002, "Volkswagen", "Jetta")
      and _fam_hit("vw-mk4", 2003, "Volkswagen", "Golf")
      and _fam_hit("vw-mk4", 2001, "Volkswagen", "New Beetle")
      and _fam_hit("vw-mk4", 2001, "Volkswagen", "Beetle")
      and not _fam_hit("vw-mk4", 1997, "Volkswagen", "Jetta"))
check("vw-mk4: Valeo dual-source years (2000-02) are outside the alt group",
      not any(r[2] <= 2001 <= r[3] and r[1] == "Jetta"
              for g in js.ENGINE_FAMILIES["vw-mk4"]["parts"]["alternator"]
              ["verified"]["groups"] for r in g))
check("malibu-20t: 16-22 covered; starter verified 17-21; 17 alt stays Likely",
      _fam_hit("gm-malibu-20t", 2019, "Chevrolet", "Malibu")
      and js.ENGINE_FAMILIES["gm-malibu-20t"]["parts"]["starter"]
      ["verified"]["groups"] == [[("Chevrolet", "Malibu", 2017, 2021)]]
      and not any(r[2] <= 2017 <= r[3]
                  for g in js.ENGINE_FAMILIES["gm-malibu-20t"]["parts"]
                  ["alternator"]["verified"]["groups"] for r in g))
# Explicit tier fixtures mirroring the 2026-10-23 hand-verified spot-checks
# (see interchange_research.md, "Coverage run spot-checks 2026-10").
check("sc1: 2006<->2008 Yaris alternator is Likely (no published 2006 row)",
      _tier("toyota-1nz", "alternator",
            (2006, "Toyota", "Yaris"), (2008, "Toyota", "Yaris")) == "likely")
check("sc2: 2016<->2018 Yaris alternator verified (210-0893)",
      _tier("toyota-1nz", "alternator",
            (2016, "Toyota", "Yaris"), (2018, "Toyota", "Yaris")) == "verified")
check("sc3: 2015 Yaris stays Likely against 2016 (build-date split)",
      _tier("toyota-1nz", "alternator",
            (2015, "Toyota", "Yaris"), (2016, "Toyota", "Yaris")) == "likely")
check("sc4: xB <-> Toyota-alias xB alternator verified (210-0527)",
      _tier("toyota-1nz", "alternator",
            (2005, "Scion", "xB"), (2004, "Toyota", "Scion xB")) == "verified")
check("sc5: Yaris starter 2013<->2014 demoted to Likely (dual-published)",
      _tier("toyota-1nz", "starter",
            (2013, "Toyota", "Yaris"), (2014, "Toyota", "Yaris")) == "likely")
check("sc6: Sentra starter 2014<->2016 verified (280-3139)",
      _tier("nissan-mra8", "starter",
            (2014, "Nissan", "Sentra"), (2016, "Nissan", "Sentra")) == "verified")
check("sc7: Juke alternator 2012<->2017 verified (210-4009)",
      _tier("nissan-mr16t", "alternator",
            (2012, "Nissan", "Juke"), (2017, "Nissan", "Juke")) == "verified")
check("sc8: R52 Pathfinder alternator 2014<->2015 verified (210-4006)",
      _tier("nissan-vq35de", "alternator",
            (2014, "Nissan", "Pathfinder"),
            (2015, "Nissan", "Pathfinder")) == "verified")
check("sc9: Fusion alt 2013<->2016 verified; 2014 donor only Likely",
      _tier("ford-fusion-cd4", "alternator",
            (2013, "Ford", "Fusion"), (2016, "Ford", "Fusion")) == "verified"
      and _tier("ford-fusion-cd4", "alternator",
                (2013, "Ford", "Fusion"), (2014, "Ford", "Fusion")) == "likely")
check("sc10: Golf<->Jetta Mk4 alt verified; Valeo-year Jetta only Likely",
      _tier("vw-mk4", "alternator",
            (2003, "Volkswagen", "Golf"),
            (2004, "Volkswagen", "Jetta")) == "verified"
      and _tier("vw-mk4", "alternator",
                (2003, "Volkswagen", "Golf"),
                (2001, "Volkswagen", "Jetta")) == "likely")

check("jeep-kl: 2.4 and 3.2 families split; XJ-era Cherokee stays jeep-40",
      _fam_hit("jeep-kl-24", 2016, "Jeep", "Cherokee")
      and _fam_hit("jeep-kl-32", 2016, "Jeep", "Cherokee")
      and _fam_hit("jeep-kl-24", 2016, "Jeep", "Cherokee Kl")
      and not _fam_hit("jeep-kl-24", 1999, "Jeep", "Cherokee")
      and _fam_hit("jeep-40", 1999, "Jeep", "Cherokee"))
check("jeep-kl-24: alternator 2015<->2019 verified; 2020 donor only Likely",
      _tier("jeep-kl-24", "alternator",
            (2015, "Jeep", "Cherokee"), (2019, "Jeep", "Cherokee")) == "verified"
      and _tier("jeep-kl-24", "alternator",
                (2015, "Jeep", "Cherokee"), (2020, "Jeep", "Cherokee")) == "likely")
check("jeep-kl-32: shield/module-qualified years outside the alt group",
      _tier("jeep-kl-32", "alternator",
            (2014, "Jeep", "Cherokee"), (2018, "Jeep", "Cherokee")) == "verified"
      and _tier("jeep-kl-32", "alternator",
                (2015, "Jeep", "Cherokee"), (2018, "Jeep", "Cherokee")) == "likely")

check("gens: Golf/Rabbit/New Beetle/Beetle/Spark rows exist and split right",
      _gen_win("Volkswagen", "Golf", 2003) == (1999, 2006)
      and _gen_win("Volkswagen", "Rabbit", 2008) == (2006, 2009)
      and _gen_win("Volkswagen", "New Beetle", 2005) == (1998, 2010)
      and _gen_win("Volkswagen", "Beetle", 2014) == (2012, 2019)
      and _gen_win("Volkswagen", "Beetle", 2005) == (1998, 2010)
      and _gen_win("Chevrolet", "Spark", 2015) == (2013, 2015)
      and _gen_win("Chevrolet", "Spark", 2016) == (2016, 2022))

check("gens: Echo/xA/xD rows exist; Toyota-alias Scion rows mirror Scion's",
      _gen_win("Toyota", "Echo", 2003) == (2000, 2005)
      and _gen_win("Scion", "xA", 2005) == (2004, 2006)
      and _gen_win("Scion", "xD", 2010) == (2008, 2014)
      and GENS[("Toyota", "Scion tC")] == GENS[("Scion", "tC")]
      and GENS[("Toyota", "Scion xB")] == GENS[("Scion", "xB")]
      and GENS[("Toyota", "Scion xA")] == GENS[("Scion", "xA")]
      and GENS[("Toyota", "Scion xD")] == GENS[("Scion", "xD")])

# --- Starter list mining 2026-10-26 (audit-driven) -------------------------
# ford-46-2v: Lester 3267 (Panthers 98-05 + Mustang 98-99) and Lester 6691
# (Panthers 06-08, CV 09) — dual-published 2009(GM/TC)-2011 stay Likely, and
# truck/Mustang-00+ rows aren't on either list.
_f46 = js.ENGINE_FAMILIES["ford-46-2v"]
_tier46 = lambda s, d: js.interchange_tier(_f46, "starter", s, d)
check("46-2v starter: Panther 98-05 pairs verified (Lester 3267)",
      _tier46((2000, "Ford", "Crown Victoria"),
              (2003, "Mercury", "Grand Marquis")) == "verified"
      and _tier46((1998, "Ford", "Mustang"),
                  (2004, "Lincoln", "Town Car")) == "verified")
check("46-2v starter: Panther 06-08 pairs verified (Lester 6691)",
      _tier46((2007, "Ford", "Crown Victoria"),
              (2008, "Lincoln", "Town Car")) == "verified")
check("46-2v starter: units differ across the 05/06 split — likely",
      _tier46((2004, "Ford", "Crown Victoria"),
              (2007, "Ford", "Crown Victoria")) == "likely")
check("46-2v starter: dual-sourced 2010-11 Panthers stay likely",
      _tier46((2010, "Ford", "Crown Victoria"),
              (2011, "Ford", "Crown Victoria")) == "likely")
check("46-2v starter: truck unit differs — F-150 x Panther likely",
      _tier46((2004, "Ford", "F-150"),
              (2004, "Ford", "Crown Victoria")) == "likely")
check("46-2v starter: Mustang 00-04 rows unpublished — likely",
      _tier46((2002, "Ford", "Mustang"),
              (2000, "Ford", "Crown Victoria")) == "likely")

# ford-mzr: Lester 17944 — ONE unit for Fusion/Milan 06-10 across 2.3 AND 2.5.
_fmzr = js.ENGINE_FAMILIES["ford-mzr"]
_tiermzr = lambda s, d: js.interchange_tier(_fmzr, "starter", s, d)
check("mzr starter: Fusion/Milan 06-10 verified across 2.3/2.5 (Lester 17944)",
      _tiermzr((2007, "Ford", "Fusion"),
               (2010, "Mercury", "Milan")) == "verified"
      and _tiermzr((2008, "Ford", "Fusion"),
                   (2009, "Ford", "Fusion")) == "verified")
check("mzr starter: Mazda/Escape/Focus units differ — likely",
      _tiermzr((2007, "Ford", "Fusion"), (2007, "Mazda", "6")) == "likely"
      and _tiermzr((2007, "Ford", "Fusion"),
                   (2008, "Ford", "Escape")) == "likely")
check("mzr starter: 2011+ Fusion not on the published list — likely",
      _tiermzr((2012, "Ford", "Fusion"), (2008, "Ford", "Fusion")) == "likely")

# =========================================================================
# CURATION_SPEC §7.2 P0.5 (2026-11-05): hybrids that decode to the family's
# displacement cap at Likely. Fixtures are the apps that
# _audit_verified_fits.py section (e) found hybrid lot cars falling into.
# client_tier mirrors docs/app.js pfRunSearch's engine branch over the
# shipped payload (first matching app, pfEngineVerdict, sole/ambig, vg).
# =========================================================================
_pl = {f["id"]: f for f in js.build_interchange_payload()["engineFamilies"]}


def _first_app(fam, y, mk, md):
    return next((a for a in fam["apps"] if js._app_matches(a, y, mk, md)), None)


def client_tier(fid, cat, seeker, donor, donor_engine):
    """'verified' / 'likely' as the app would show the donor row, or None
    when the app leaves the donor out (not a family app, or decode denies)."""
    fam = _pl[fid]
    part = fam["parts"][cat]
    s_app = _first_app(fam, *seeker)
    d_app = _first_app(fam, *donor)
    if s_app is None or d_app is None:
        return None
    s_ambig = s_app[5]
    lit, cyl = js._parse_engine_str(donor_engine)
    if donor_engine and "diesel" in donor_engine.lower():
        verdict = False
    elif lit is None:
        verdict = None
    elif not any(abs(lit - w) < 0.05 for w in fam["liters"]):
        verdict = False
    elif cyl is not None and fam["cyl"] is not None and cyl != fam["cyl"]:
        verdict = False
    else:
        verdict = True
    if verdict is False:
        return None
    engine_ok = verdict is True or (verdict is None and bool(d_app[4]) and not d_app[5])
    tier = "likely"
    if engine_ok and not d_app[5] and not s_ambig and part.get("vg"):
        for g in part["vg"]:
            if (any(js._app_matches(sp, *seeker) for sp in g)
                    and any(js._app_matches(sp, *donor) for sp in g)):
                tier = "verified"
                break
    if cat == "engine-assembly":
        tier = "verified" if (verdict is True and not d_app[5] and not s_ambig) else "likely"
    return tier


# (family, make, model, hybrid year, gas year outside the hybrid span)
_HYB_AMBIG = [
    ("toyota-2az", "Toyota", "Camry", 2008, 2005),
    ("toyota-2ar", "Toyota", "Camry", 2013, 2011),
    ("toyota-2gr", "Toyota", "Highlander", 2012, 2009),
    ("toyota-3mz", "Toyota", "Highlander", 2006, 2005),
    ("honda-j30", "Honda", "Accord", 2006, 2004),
    ("ford-mzr", "Ford", "Fusion", 2010, 2008),
    ("ford-mzr", "Ford", "Escape", 2009, None),
    ("ford-mzr", "Mercury", "Milan", 2010, 2008),
    ("ford-mzr", "Mercury", "Mariner", 2008, 2005),
    ("ford-mzr", "Mazda", "Tribute", 2009, 2006),
    ("ford-fusion-cd4", "Ford", "Fusion", 2016, None),
    ("gm-ecotec24", "Chevrolet", "Malibu", 2009, 2011),
    ("gm-ecotec24", "Saturn", "VUE", 2009, None),
    ("gm-ecotec24", "Saturn", "Aura", 2008, None),
    ("gm-ecotec24", "Buick", "Regal", 2012, 2011),   # eAssist, VIN pos 8 "R"
    ("gm-ecotec24", "Buick", "Regal", 2013, 2011),
    ("gm-ecotec-lcv", "Chevrolet", "Malibu", 2013, 2014),  # Malibu Eco (eAssist)
    ("gm-ecotec-lcv", "Chevrolet", "Impala", 2014, 2015),  # Impala eAssist
    ("hk-theta-gdi", "Hyundai", "Sonata", 2012, 2017),
    ("hk-theta-gdi", "Kia", "Optima", 2013, 2019),
    # §56: the 2-mode hybrids decode as 6.0, and the 6.0 has a family of its own
    ("gm-gen4-60", "Chevrolet", "Silverado 1500", 2010, 2008),
    ("gm-gen4-60", "Chevrolet", "Silverado", 2011, 2007),
    ("gm-gen4-60", "GMC", "Sierra", 2009, 2008),
    ("gm-gen4-60", "GMC", "Sierra 1500", 2012, 2007),
    # §23.6 dropped the "Sierra*" prefix, so the yard name "Sierra Hybrid"
    # is not a family app at all (no claim): accepted below.
    ("gm-gen4-60", "GMC", "Sierra Hybrid", 2009, None),
    ("gm-gen4-60", "GMC", "Yukon Hybrid", 2009, None),  # "Yukon*" prefix catches it
    ("gm-gen4-60", "Chevrolet", "Tahoe", 2009, None),
    ("gm-gen4-60", "GMC", "Yukon", 2010, None),
    ("gm-gen4-60", "Cadillac", "Escalade", 2011, None),
    ("mopar-hemi57", "Chrysler", "Aspen", 2009, 2008),
    ("nissan-qr25", "Nissan", "Altima", 2008, 2005),
]
_no_ambig, _gas_ambig, _bad_note = [], [], []
# Yard names that are hybrids by name may instead be left out of the
# family entirely (not a family app = no claim, which is also safe).
_NAMED_HYBRID_OK_OUT = {("GMC", "Sierra Hybrid")}
for fid, mk, md, hy, gy in _HYB_AMBIG:
    a = _first_app(EF[fid], hy, mk, md)
    if a is None and (mk, md) in _NAMED_HYBRID_OK_OUT:
        continue
    note = js._app_flags(a).get("ambig", "") if a else ""
    if not note:
        _no_ambig.append(f"{fid} {hy} {md}")
    elif "Hybrid" not in note and "hybrid" not in note or "check for" not in note:
        _bad_note.append(f"{fid} {hy} {md}: {note}")
    if gy is not None:
        g = _first_app(EF[fid], gy, mk, md)
        if g is None or js._app_flags(g).get("ambig"):
            _gas_ambig.append(f"{fid} {gy} {md}")
check("P0.5: every audited hybrid app-year is ambig-flagged", not _no_ambig, str(_no_ambig))
check("P0.5: hybrid ambig notes name the hybrid and say what to check",
      not _bad_note, str(_bad_note[:3]))
check("P0.5: split keeps gas-only years outside the hybrid span un-flagged",
      not _gas_ambig, str(_gas_ambig))
check("P0.5: the spec's Camry note ships in the payload",
      any(a[1] == "Camry" and a[2] == 2007 and a[3] == 2009
          and "Camry Hybrids also decode as 2.4L" in a[5]
          and "no belt alternator or starter" in a[5]
          for a in _pl["toyota-2az"]["apps"]))
_app_union_ok = []
for fid, mk, md, lo, hi in [("toyota-2az", "Toyota", "Camry", 2002, 2009),
                            ("toyota-2ar", "Toyota", "Camry", 2010, 2017),
                            ("toyota-2gr", "Toyota", "Highlander", 2008, 2016),
                            ("gm-gen4-truck", "Chevrolet", "Silverado 1500", 2007, 2013),
                            ("nissan-qr25", "Nissan", "Altima", 2002, 2018),
                            ("hk-theta-gdi", "Kia", "Optima", 2011, 2020),
                            ("gm-ecotec24", "Buick", "Regal", 2011, 2013),
                            ("gm-ecotec-lcv", "Chevrolet", "Malibu", 2013, 2015),
                            ("gm-ecotec-lcv", "Chevrolet", "Impala", 2014, 2015)]:
    if not all(_first_app(EF[fid], y, mk, md) for y in range(lo, hi + 1)):
        _app_union_ok.append(f"{fid} {md}")
check("P0.5: splits keep every model-year a family app (no coverage hole)",
      not _app_union_ok, str(_app_union_ok))

# The over-claim itself, end to end through the client's tiering.
check("P0.5: 2008 Camry Hybrid (2.4L decode) donor -> 2009 Corolla is Likely, not Verified",
      client_tier("toyota-2az", "alternator", (2009, "Toyota", "Corolla"),
                  (2008, "Toyota", "Camry"), "2.4L 4-cyl") == "likely")
check("P0.5: 2009 Matrix <-> 2010 Corolla 2AZ alternator stays Verified",
      client_tier("toyota-2az", "alternator", (2009, "Toyota", "Matrix"),
                  (2010, "Toyota", "Corolla"), "2.4L 4-cyl") == "verified")
check("P0.5: 2005 Camry <-> 2006 Highlander 2AZ alternator stays Verified",
      client_tier("toyota-2az", "alternator", (2005, "Toyota", "Camry"),
                  (2006, "Toyota", "Highlander"), "2.4L 4-cyl") == "verified")
check("P0.5: 2013 Camry Hybrid (2.5L) donor -> 2014 Scion tC is Likely",
      client_tier("toyota-2ar", "alternator", (2014, "Scion", "tC"),
                  (2013, "Toyota", "Camry"), "2.5L 4-cyl") == "likely")
check("P0.5: a 2013 Camry seeker gets no Verified 2AR donor (seeker ambig)",
      client_tier("toyota-2ar", "alternator", (2013, "Toyota", "Camry"),
                  (2014, "Scion", "tC"), "2.5L 4-cyl") == "likely")
check("P0.5: 2012 Highlander (3.5L, maybe hybrid) -> 2010 Camry V6 is Likely",
      client_tier("toyota-2gr", "alternator", (2010, "Toyota", "Camry"),
                  (2012, "Toyota", "Highlander"), "3.5L 6-cyl") == "likely")
check("P0.5: 2010 Highlander <-> 2010 Camry V6 2GR alternator stays Verified",
      client_tier("toyota-2gr", "alternator", (2010, "Toyota", "Camry"),
                  (2010, "Toyota", "Highlander"), "3.5L 6-cyl") == "verified")
check("P0.5: 2010 Fusion Hybrid -> 2008 Milan starter is Likely",
      client_tier("ford-mzr", "starter", (2008, "Mercury", "Milan"),
                  (2010, "Ford", "Fusion"), "2.5L 4-cyl") == "likely")
check("P0.5: 2007 Fusion <-> 2008 Milan MZR starter stays Verified",
      client_tier("ford-mzr", "starter", (2008, "Mercury", "Milan"),
                  (2007, "Ford", "Fusion"), "2.3L 4-cyl") == "verified")
check("P0.5: 2010 Silverado (6.0L, maybe 2-mode) alternator is Likely, and no donor for a 5.3",
      client_tier("gm-gen4-60", "alternator", (2008, "Chevrolet", "Silverado 1500"),
                  (2010, "Chevrolet", "Silverado 1500"), "6.0L 8-cyl") == "likely"
      and client_tier("gm-gen4-truck", "alternator", (2008, "Chevrolet", "Silverado 1500"),
                      (2010, "Chevrolet", "Silverado 1500"), "6.0L 8-cyl") is None)
check("§56: without the 6.0, a 2010 Silverado 5.3 is Verified again for a 2008 one",
      client_tier("gm-gen4-truck", "alternator", (2008, "Chevrolet", "Silverado 1500"),
                  (2010, "Chevrolet", "Silverado 1500"), "5.3L 8-cyl") == "verified"
      and not js._app_flags(_first_app(EF["gm-gen4-truck"], 2010, "Chevrolet", "Tahoe")).get("ambig"))
check("P0.5: 2007 <-> 2008 Silverado gen4 alternator stays Verified",
      client_tier("gm-gen4-truck", "alternator", (2008, "Chevrolet", "Silverado 1500"),
                  (2007, "GMC", "Sierra 1500"), "5.3L 8-cyl") == "verified")
check("P0.5: 2008 Camry Hybrid engine-assembly is Likely (2AZ-FXE != 2AZ-FE)",
      client_tier("toyota-2az", "engine-assembly", (2005, "Toyota", "Camry"),
                  (2008, "Toyota", "Camry"), "2.4L 4-cyl") == "likely")
check("P0.5: 2012 Sonata Hybrid (2.4L) -> 2012 Optima alternator is Likely",
      client_tier("hk-theta-gdi", "alternator", (2012, "Kia", "Optima"),
                  (2012, "Hyundai", "Sonata"), "2.4L") == "likely")

# sole means "every US example carried a family engine": wrong where a
# hybrid/EV of another displacement shares the years, because a decode-less
# one would then pass. Decoded ones are excluded by displacement.
for fid, mk, md, y, want_sole in [
        ("toyota-2gr", "Toyota", "Avalon", 2014, False),
        ("toyota-2gr", "Toyota", "Avalon", 2010, True),
        ("toyota-2ar", "Toyota", "RAV4", 2013, False),
        ("toyota-2ar", "Toyota", "RAV4", 2016, True),
        ("ford-cyclone", "Lincoln", "MKZ", 2011, False),
        ("ford-cyclone", "Lincoln", "MKZ", 2009, True)]:
    a = _first_app(EF[fid], y, mk, md)
    check(f"P0.5: {fid} {y} {md} sole={want_sole}",
          a is not None and bool(js._app_flags(a).get("sole")) == want_sole, str(a))
check("P0.5: decode-less 2014 Avalon donor (maybe the 2.5 hybrid) is Likely",
      client_tier("toyota-2gr", "alternator", (2010, "Toyota", "Avalon"),
                  (2014, "Toyota", "Avalon"), "") == "likely")
check("P0.5: decoded 2014 Avalon Hybrid (2.5L) is left out of the 2GR family",
      client_tier("toyota-2gr", "alternator", (2010, "Toyota", "Avalon"),
                  (2014, "Toyota", "Avalon"), "2.5L 4-cyl") is None)
check("P0.5: decode-less 2010 Avalon still rides sole to Verified",
      client_tier("toyota-2gr", "alternator", (2008, "Toyota", "Avalon"),
                  (2010, "Toyota", "Avalon"), "") == "verified")
check("P0.5: decode-less 2012 MKZ (maybe the 2.5 hybrid) starter is Likely",
      client_tier("ford-cyclone", "starter", (2011, "Lincoln", "MKZ"),
                  (2012, "Lincoln", "MKZ"), "") == "likely")

# gm-ecotec-lcv: 280-0434 lists the 2013 Malibu 2.0T and 2.5 only, while
# the span admits the 2.4 eAssist Eco. 210-0255 also names the 2.4, but the
# eAssist Eco has a belt motor-generator in place of the alternator, so that
# row conflicts with the hardware and is withheld: the 2013 Malibu app is
# ambig, so the (2013-only) alternator group can verify no pair.
check("P0.5: gm-ecotec-lcv starter group withdrawn (2.4 Eco unpublished)",
      "verified" not in EF["gm-ecotec-lcv"]["parts"]["starter"]
      and not _pl["gm-ecotec-lcv"]["parts"]["starter"].get("vg"))
_lcv_alt_ver = [
    (sy, dy, eng)
    for sy in range(2013, 2016) for dy in range(2013, 2016)
    for eng in ("2.0L 4-cyl", "2.4L 4-cyl", "2.5L 4-cyl", "")
    if client_tier("gm-ecotec-lcv", "alternator", (sy, "Chevrolet", "Malibu"),
                   (dy, "Chevrolet", "Malibu"), eng) == "verified"]
check("P0.5 review: no gm-ecotec-lcv alternator pair is Verified (2.4 eAssist row withheld)",
      not _lcv_alt_ver, str(_lcv_alt_ver[:5]))
check("P0.5 review: the 2013 Malibu app is ambig and names the Eco",
      "Malibu Ecos" in js._app_flags(_first_app(EF["gm-ecotec-lcv"], 2013, "Chevrolet", "Malibu")).get("ambig", ""))
check("P0.5 review: 2013 Malibu Eco (2.4L) alternator donor -> 2013 Malibu is Likely",
      client_tier("gm-ecotec-lcv", "alternator", (2013, "Chevrolet", "Malibu"),
                  (2013, "Chevrolet", "Malibu"), "2.4L 4-cyl") == "likely")
check("P0.5 review: 2013 Malibu 2.5 <-> 2.5 alternator is Likely (seeker may be an Eco)",
      client_tier("gm-ecotec-lcv", "alternator", (2013, "Chevrolet", "Malibu"),
                  (2013, "Chevrolet", "Malibu"), "2.5L 4-cyl") == "likely")
# Engine assembly is Verified on a confirming decode alone, so a 2.4 eAssist
# donor passed the multi-displacement gate for every gm-ecotec-lcv seeker.
for _sk in [(2014, "Chevrolet", "Malibu"), (2016, "Chevrolet", "Malibu Limited"),
            (2015, "Chevrolet", "Impala"), (2013, "Chevrolet", "Malibu")]:
    check(f"P0.5 review: 2013 Malibu Eco engine-assembly donor -> {_sk[0]} {_sk[2]} is Likely",
          client_tier("gm-ecotec-lcv", "engine-assembly", _sk,
                      (2013, "Chevrolet", "Malibu"), "2.4L 4-cyl") == "likely")
check("P0.5 review: 2014 Impala eAssist (2.4L) engine-assembly donor -> 2015 Malibu is Likely",
      client_tier("gm-ecotec-lcv", "engine-assembly", (2015, "Chevrolet", "Malibu"),
                  (2014, "Chevrolet", "Impala"), "2.4L 4-cyl") == "likely")
check("P0.5 review: decode-less 2013 Malibu (maybe an Eco) no longer rides sole",
      not js._app_flags(_first_app(EF["gm-ecotec-lcv"], 2013, "Chevrolet", "Malibu")).get("sole")
      and js._app_flags(_first_app(EF["gm-ecotec-lcv"], 2014, "Chevrolet", "Malibu")).get("sole"))
# gm-ecotec24 Regal: 2012-13 eAssist (VIN "R") decodes 2.4L with ordinary
# trims; 5 lot cars showed Verified engine assembly.
check("P0.5 review: 2013 Regal eAssist (2.4L) engine-assembly donor -> 2012 Equinox is Likely",
      client_tier("gm-ecotec24", "engine-assembly", (2012, "Chevrolet", "Equinox"),
                  (2013, "Buick", "Regal"), "2.4L 4-cyl") == "likely")
check("P0.5 review: 2012 Regal seeker gets no Verified engine assembly (seeker ambig)",
      client_tier("gm-ecotec24", "engine-assembly", (2012, "Buick", "Regal"),
                  (2012, "Chevrolet", "Equinox"), "2.4L 4-cyl") == "likely")
check("P0.5 review: 2011 Regal 2.4 <-> 2012 Equinox engine assembly stays Verified",
      client_tier("gm-ecotec24", "engine-assembly", (2012, "Chevrolet", "Equinox"),
                  (2011, "Buick", "Regal"), "2.4L 4-cyl") == "verified")
check("P0.5 review: gm-ecotec24 Equinox/Terrain alternator group untouched",
      client_tier("gm-ecotec24", "alternator", (2012, "Chevrolet", "Equinox"),
                  (2014, "GMC", "Terrain"), "2.4L 4-cyl") == "verified")
# §23.6 + P0.5 merge: the yard-named 2-mode trucks are out of the family;
# every base spelling of the hybrid years is capped.
check("P0.5 merge: yard-named Silverado/Sierra Hybrid are not gm-gen4-truck apps",
      _first_app(EF["gm-gen4-truck"], 2010, "GMC", "Sierra Hybrid") is None
      and _first_app(EF["gm-gen4-truck"], 2010, "Chevrolet", "Silverado Hybrid") is None)
check("P0.5 merge: a 2011 Sierra Denali 1500 that decodes 6.0 (maybe 2-mode) is no 5.3 donor",
      client_tier("gm-gen4-truck", "alternator", (2008, "GMC", "Sierra 1500"),
                  (2011, "GMC", "Sierra Denali 1500"), "6.0L 8-cyl") is None)
check("P0.5: no ambig app is also sole (payload)",
      not [a for f in _pl.values() for a in f["apps"] if a[4] and a[5]])
# The ambig flag is per app, so its note shows on EVERY engine-kind category
# (alternator, starter, ignition coils, intake manifold, engine assembly) in
# the "Your car:" header and on each donor row. A hybrid note must give a
# reason that holds for all of them, not only the charging/starting one.
_hyb_note_re = re.compile(r"ybrid|Energi|eAssist|Green Line")
_eng_cats = [c for c, pc in js.INTERCHANGE_PART_CATEGORIES.items() if pc["kind"] == "engine"]
_narrow = sorted({a[5] for f in _pl.values() for a in f["apps"]
                  if a[5] and _hyb_note_re.search(a[5])
                  and "engine parts can differ" not in a[5]})
check("P0.5 review: hybrid ambig notes hold for every engine category "
      f"({', '.join(_eng_cats)})", not _narrow, str(_narrow[:3]))
check("P0.5 review: every payload family answers those categories (so the note shows on each)",
      all(set(_eng_cats) <= set(f["parts"]) for f in _pl.values()
          if any(a[5] and _hyb_note_re.search(a[5]) for a in f["apps"])))

# §23.6: "Silverado*"/"Sierra*" prefix apps used to catch HD trucks (6.6
# Duramax, 8.1, HD 6.0) and 1999-2000 GMT400 "Classic" trucks.
_fam = lambda y, mk, mo: sorted(f for f, _, _ in js.engine_families_for(y, mk, mo))
_hd = [(y, mk, mo) for y in (2001, 2005, 2007, 2010, 2013)
       for mk, mo in (("Chevrolet", "Silverado 2500HD"), ("Chevrolet", "Silverado 2500"),
                      ("Chevrolet", "Silverado 3500"), ("GMC", "Sierra 2500HD"),
                      ("GMC", "Sierra 3500"), ("Chevrolet", "Silverado 1500HD"),
                      ("Chevrolet", "Silverado 2500HD Classic"))]
check("§23.6 HD Silverado/Sierra never join the light-duty V8 engine families",
      all(not _fam(*k) for k in _hd), str([(k, _fam(*k)) for k in _hd if _fam(*k)]))
check("§23.6 1500s keep their families; 2007 Classic is Gen III only",
      _fam(2004, "Chevrolet", "Silverado 1500") == ["gm-gen3-truck"]
      and _fam(2010, "GMC", "Sierra 1500") == ["gm-gen4-60", "gm-gen4-truck"]
      and _fam(2005, "GMC", "Sierra") == ["gm-gen3-truck"]
      and _fam(2007, "Chevrolet", "Silverado 1500 Classic") == ["gm-gen3-truck"]
      and _fam(2007, "Chevrolet", "Silverado 1500") == ["gm-gen3-truck", "gm-gen4-60", "gm-gen4-truck"]
      and _fam(2000, "Chevrolet", "Silverado Classic") == [])
check("§23.6 HD donor never verified against a 1500 seeker",
      _tier("gm-gen3-truck", "alternator", (2005, "Chevrolet", "Silverado 1500"),
            (2005, "Chevrolet", "Silverado 2500HD")) != "verified"
      and _tier("gm-gen3-truck", "alternator", (2005, "Chevrolet", "Silverado 1500"),
                (2004, "GMC", "Sierra 1500")) == "verified")

# §56 (2026-12-24): one engine, one entry. Two families may hold the same size
# and cylinder count for one car only where the car really came with two
# engines of that size, and its owner has to say which.
_REAL_QUESTIONS = {
    ("subaru-ej25na", "subaru-ej25t"): "2.5 with or without turbo",
    ("subaru-ej25t", "subaru-fb25"): "2011-13 Forester: XT turbo or the FB",
    ("gm-gen3-truck", "gm-gen4-truck"): "2007: Classic or new body",
    ("gm-gen3-truck", "gm-gen4-60"): "2007: Classic or new body",
    ("gm-ecotec22", "gm-jbody22"): "2002: OHV or DOHC",
    ("ford-duratec30", "ford-vulcan30"): "Taurus 3.0: OHV or DOHC",
    ("nissan-vq-hr", "nissan-vq35de"): "2007 G35: coupe or sedan",
    ("hk-sirius24", "hk-theta-mpi"): "2006 Optima: old or new body",
}
_names56 = {(m, a[1].rstrip("*")) for f in EF.values() for a in f["apps"] for m in a[0].split("|")}
_in56 = {}
for mk, mo in _names56:
    for fid, f in EF.items():
        ys = {y for a in f["apps"] for y in range(a[2], a[3] + 1) if js._app_matches(a, y, mk, mo)}
        if ys:
            _in56.setdefault((mk, mo), {})[fid] = ys
_twice = {}
for car, fs in _in56.items():
    for a in fs:
        for b in fs:
            ea, eb = EF[a]["engine"], EF[b]["engine"]
            if a < b and ea["cyl"] == eb["cyl"] and set(ea["liters"]) & set(eb["liters"]) and fs[a] & fs[b]:
                _twice.setdefault((a, b), (*car, min(fs[a] & fs[b])))
check("§56 no car finds one engine under two names", not set(_twice) - set(_REAL_QUESTIONS),
      str([(k, v) for k, v in _twice.items() if k not in _REAL_QUESTIONS][:4]))
check("§56 the list of real questions has no leftovers", not set(_REAL_QUESTIONS) - set(_twice),
      str(set(_REAL_QUESTIONS) - set(_twice)))
check("§56 merged entries: minivan 3.3/3.8, Theta 2.4, J32, Tahoe, first Santa Fe",
      _fam(2005, "Dodge", "Grand Caravan") == ["mopar-minivan"]
      and _fam(2008, "Hyundai", "Sonata").count("hk-theta-mpi") == 1
      and _fam(2002, "Acura", "TL") == ["acura-tl"] == _fam(2002, "Acura", "CL")
      and _fam(2005, "Chevrolet", "Tahoe") == ["gm-gen3-truck"]
      and _fam(2010, "Chevrolet", "Tahoe") == ["gm-gen4-60", "gm-gen4-truck"]
      and _fam(2003, "Hyundai", "Santa Fe") == ["hk-delta27", "hyundai-santafe1", "hyundai-santafe24"])
# The same car under another spelling: every row of the table adds something,
# the added names carry "*" (the picker leaves them out), and the flags are
# those of the base name.
check("§56 every spelling row adds years to a family", not js._SAME_CAR_IDLE, str(js._SAME_CAR_IDLE))
check("§56 the yards' spellings find their engines",
      "mopar-minivan" in _fam(2009, "Dodge", "Caravan")
      and _fam(2010, "Honda", "Accord Crosstour") == ["honda-j35-z"]
      and "gm-vortec57" in _fam(1996, "Chevrolet", "K1500 Suburban")
      and "gm-vortec57" in _fam(1995, "GMC", "Sierra 1500")
      and "gm-gen3-truck" in _fam(2004, "Chevrolet", "Avalanche 1500")
      and "gm-gen4-truck" in _fam(2008, "Chevrolet", "Avalanche 1500")
      and "mopar-hemi57" in _fam(2006, "Chrysler", "300C")
      and _fam(2010, "Infiniti", "G37X") == ["nissan-vq-hr"] == _fam(2010, "Infiniti", "G37 Sedan")
      and "ford-54-3v" in _fam(2008, "Ford", "Expedition EL")
      and "ford-cyclone" in _fam(2008, "Ford", "Taurus X")
      and js._app_flags(_first_app(EF["subaru-ej25na"], 2007, "Subaru", "Legacy Outback")).get("ambig")
      == js._app_flags(_first_app(EF["subaru-ej25na"], 2007, "Subaru", "Outback")).get("ambig"))
check("§56 a spelling never pulls a truck of another size class in",
      not _fam(1996, "Chevrolet", "K3500") and not _fam(1996, "GMC", "Sierra 3500")
      and not _fam(2001, "Chevrolet", "K2500HD"))
# The app shows every MX-5 as "Miata (MX-5)": that name must find the engine.
check("§56 a Miata owner finds the engine under the name the app shows",
      all(_fam(y, "Mazda", n) == [f] for n in ("Miata (MX-5)", "MX-5 Miata", "MX-5", "Miata")
          for y, f in ((1991, "mazda-miata-16"), (1999, "mazda-miata-18"), (2008, "mazda-miata-nc"))),
      str([(y, n, _fam(y, "Mazda", n)) for n in ("Miata (MX-5)", "MX-5 Miata", "MX-5", "Miata") for y in (1991, 1999, 2008)]))
# Doubles in the model picker leave as "X*", and still match.
_apps56 = [a for f in _pl.values() for a in f["apps"]] + [a for g in _p0["platformGroups"] for a in g["apps"]]
check("§56 doubles are not offered in the picker, their listings still match",
      not [a for a in _apps56 if any((m, a[1]) in js._PICKER_DOUBLES for m in a[0].split("|"))]
      and any(js._app_matches(tuple(a[:4]), 2012, "Chrysler", "Town &amp; Country") for a in _pl["mopar-pentastar"]["apps"])
      and any(js._app_matches(tuple(a[:4]), 2005, "Toyota", "Solara") for a in _pl["toyota-2az"]["apps"]))
check("§56 the 2007 G35 asks which body it is",
      _fam(2007, "Infiniti", "G35") == ["nissan-vq-hr", "nissan-vq35de"]
      and _fam(2008, "Infiniti", "G35") == ["nissan-vq-hr"] and _fam(2007, "Infiniti", "G35X") == ["nissan-vq-hr"])

# §33 (2026-12-13): the Mopar truck families named "Ram*", which also caught
# the Dodge-filed Ram Van / Ram Wagon B-vans, the C/V and the ProMaster City
# (40 lot cars on 12-09), and put Ram 2500/3500s in the 3.7/4.7 families.
_vans = [(2002, "Dodge", "Ram Van"), (2003, "Dodge", "Ram Van 2500"),
         (2002, "Dodge", "Ram Van 1500"), (2002, "Dodge", "Ram Wagon"),
         (2012, "Dodge", "Ram C/V"), (2016, "Dodge", "Ram Promaster City"),
         (2014, "Ram", "ProMaster 1500"), (2013, "Ram", "C/V")]
check("§33 Ram vans (B-van, C/V, ProMaster) never join a Mopar truck engine family",
      all(not _fam(*k) for k in _vans), str([(k, _fam(*k)) for k in _vans if _fam(*k)]))
check("§33 Ram 2500/3500 and chassis cabs: 5.7 HEMI only, never the 3.7/4.7",
      _fam(2005, "Dodge", "Ram 2500") == ["mopar-hemi57"]
      and _fam(2008, "Dodge", "Ram 3500") == ["mopar-hemi57"]
      and _fam(2008, "Dodge", "Ram Chassis Cab") == ["mopar-hemi57"])
check("§33 Ram 1500 and generic pickup spellings keep their families",
      _fam(2005, "Dodge", "Ram 1500") == ["mopar-37", "mopar-47", "mopar-hemi57"]
      and _fam(2007, "Dodge", "Ram Pickup") == ["mopar-37", "mopar-47", "mopar-hemi57"]
      and _fam(2004, "Dodge", "Ram 1500 Quad Cab") == ["mopar-37", "mopar-47", "mopar-hemi57"]
      and _fam(2006, "Dodge", "Ram Pickup 1500 Series") == ["mopar-37", "mopar-47", "mopar-hemi57"]
      and _fam(2010, "Dodge", "Ram Truck 1500") == ["mopar-37", "mopar-47", "mopar-hemi57"]
      and _fam(2002, "Dodge", "Ram Quad Cab") == ["mopar-37", "mopar-47"]
      and _fam(2016, "Dodge", "Ram 1500") == ["mopar-hemi57", "mopar-pentastar"]
      and _fam(2015, "Ram", "1500") == ["mopar-hemi57", "mopar-pentastar"]
      and _fam(2019, "Ram", "Ram15New") == ["mopar-hemi57", "mopar-pentastar"])
check("§33 1994-2001 B-vans keep the Magnum family; a van donor is likely, never verified",
      _fam(1998, "Dodge", "Ram Van") == ["mopar-magnum"]
      and _fam(2000, "Dodge", "Ram Wagon") == ["mopar-magnum"]
      and _tier("mopar-magnum", "alternator", (1997, "Dodge", "Ram 1500"),
                (1998, "Dodge", "Ram Van")) == "likely"
      and _tier("mopar-magnum", "alternator", (1997, "Dodge", "Ram 1500"),
                (1996, "Dodge", "Ram 2500")) == "verified"
      and _tier("mopar-47", "alternator", (2005, "Dodge", "Ram 1500"),
                (2004, "Dodge", "Ram Pickup")) == "verified")
check("§33 no Mopar truck family or verified group uses the bare 'Ram*' prefix but Magnum's apps",
      not [(fid, a) for fid, f in js.ENGINE_FAMILIES.items() for a in f["apps"]
           if a[1] == "Ram*" and fid != "mopar-magnum"]
      and not [(fid, cat) for fid, f in js.ENGINE_FAMILIES.items()
               for cat, p in f["parts"].items()
               for g in ((p.get("verified") or {}).get("groups") or [])
               for s in g if s[1] == "Ram*"])

# --- Wheels (ops/interchange.md "Wheels") ---------------------------------
import json
import re
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
_W = js.INTERCHANGE_PART_CATEGORIES["wheels"]
_WPAY = next(c for c in js.build_interchange_payload()["categories"] if c["id"] == "wheels")
check("wheels: body kind, perEach exported, every price token a plain string",
      _W["kind"] == "body" and _WPAY.get("perEach") is True
      and all(isinstance(t, str) for t in _W["priceTokens"]))
check("wheels: no platform family names a wheel (no cross-model claim)",
      js._category_for_part_name("Steering wheel") != "wheels"
      and not any(c == "wheels" for c in
                  (js._category_for_part_name(g["part"])
                   for f in js.PLATFORM_FAMILIES.values() for g in f["shared"])))


def _wheel_rows(path):
    d = json.loads(Path(path).read_text())
    out = []

    def walk(o, k=None):
        if isinstance(o, dict):
            if "description" in o and "price" in o:
                out.append(str(o["description"]))
                return
            if "price" in o and k and not isinstance(o.get("price"), dict):
                out.append(str(k))
                return
            for kk, v in o.items():
                walk(v, kk)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(d)
    return out


def _first_tier(rows, toks):
    """Mirror of the app's ordered quote (yardPartQuote): the first token
    with any hit wins; '=' demands the exact row name."""
    for t in toks:
        ex = t.startswith("=")
        n = t[1:] if ex else t
        hits = [r for r in rows if (r.lower().strip() == n if ex else n in r.lower())]
        if hits:
            return hits
    return []


_BAD = re.compile(r"tire|casing(?! ?no)|set\b|dual|1 ton|2 ton|8 ?lug|heavy|steel|\bstl\b|scrap|mtr cyc|"
                  r"cap|cover|spacer|bearing|steer", re.I)
_priced = 0
for _p in sorted((ROOT / "docs" / "data").glob("*_pricing.json")):
    _hits = _first_tier(_wheel_rows(_p), [t.lower() for t in _W["priceTokens"]])
    _priced += bool(_hits)
    check(f"wheels price rows at {_p.stem} are alloy rim-only rows",
          not any(_BAD.search(re.sub(r"(?i)no (casing|tire)", "", h)) for h in _hits), str(_hits))
check("wheels: most yard lists price an alloy wheel", _priced >= 20, str(_priced))

print()
if FAILS:
    print(f"{len(FAILS)} FAILURE(S):", *FAILS, sep="\n  - ")
    sys.exit(1)
print("all interchange tests passed")
