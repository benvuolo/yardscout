#!/usr/bin/env python3
"""2026-11 parts-gap curation: the model-specific rows for the most common
cars on the lots, and the body-style gate they introduced.

  1. Body gate: a part with "body": ["coupe"] is VIN-confirmed on a Coupe
     decode, excluded on a Sedan decode, listing-confirmed when the yard's
     own model text says Coupe, and "if equipped" with no decode.
  2. Nissan Altima: a 2008 sedan gets the L32 rows (ESCL, fuel pump, throttle
     body, A/C compressor, fan) and not the coupe lamps; 2017 gets the
     facelift headlights and not the generic pre-2016 row; 2014 the reverse;
     2004 gets the mechanical rows but no ESCL.
  3. Every curated row: 0 < cost < low < high and high <= 6x low (the same
     guard research_parts.py applies), and the gate lint stays clean.

Run:  python3 scraper/test_parts_gaps.py
"""

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

failures = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        failures.append(name)


def parts(year, make, model, decode=None):
    out = {}
    for m in js.match_vehicle(year, make, model, vin_decode=decode):
        for p in m["top_parts"]:
            out[p["name"]] = p
    return out


def dated(rows):
    """Without the §37 basics, which name no years."""
    return {n: q for n, q in rows.items() if q.get("fits")}


SEDAN = {"trim": "", "series": "", "trimQuality": "empty", "bodyClass": "Sedan/Saloon", "driveType": "", "transmission": "CVT"}
COUPE = {**SEDAN, "bodyClass": "Coupe"}

# 1. body gate
p = parts(2010, "Nissan", "Altima", COUPE)
check("coupe decode: coupe tail lights VIN-confirmed", p.get("Coupe Tail Lights (pair, uncracked)", {}).get("trim_status") == "vin", str(p.get("Coupe Tail Lights (pair, uncracked)")))
p = parts(2010, "Nissan", "Altima", SEDAN)
check("sedan decode: coupe lamps excluded", not any(n.startswith("Coupe ") for n in p), str([n for n in p if n.startswith("Coupe ")]))
p = parts(2010, "Nissan", "Altima Coupe")
check("listing says Coupe, no decode: listing-confirmed", p.get("Coupe Headlights (pair, clear)", {}).get("trim_status") == "listing", str(p.get("Coupe Headlights (pair, clear)")))
p = parts(2010, "Nissan", "Altima")
check("no decode, plain listing: coupe lamps are 'if equipped'", p.get("Coupe Tail Lights (pair, uncracked)", {}).get("trim_status") == "unconfirmed", str(p.get("Coupe Tail Lights (pair, uncracked)")))
check("no decode: unconfirmed coupe lamps add $0 to the ranking value",
      max(m["max_value"] for m in js.match_vehicle(2010, "Nissan", "Altima")) == max(m["max_value"] for m in js.match_vehicle(2010, "Nissan", "Altima", vin_decode=SEDAN)))

# §47: a car known to be the coupe or the hatchback does not list the sedan's lamps next to its own
def lamps(*car):
    return sorted(n for n in parts(*car) if "headlight" in n.lower() or "tail light" in n.lower())


HATCHB = {**SEDAN, "bodyClass": "Hatchback/Liftback/Notchback"}
_CL, _CT, _ST = "Coupe Headlights (pair, clear)", "Coupe Tail Lights (pair, uncracked)", "ST3/RS HID Headlights (pair)"
_HL, _TL, _HT = "Headlights (clear, non-hazed)", "Tail Lights (pair, uncracked)", "Hatchback Tail Lights (pair, uncracked)"
for car, want in {
    (2010, "Nissan", "Altima", "coupe"): [_CL, _CT],
    (2010, "Nissan", "Altima Coupe", ""): [_CL, _CT],
    (2010, "Nissan", "Altima", "sedan"): ["HID Xenon Headlights (pair)", _HL, _TL],
    (2010, "Nissan", "Altima", ""): [_CL, _CT, "HID Xenon Headlights (pair)", _HL, _TL],
    (2014, "Ford", "Focus", "hatch"): [_HT, _HL, _ST],       # one headlight for both bodies
    (2014, "Ford", "Focus", "sedan"): [_HL, _ST, _TL],
    (2014, "Hyundai", "Accent", "hatch"): ["Headlights (clear pair)", _HT],
    (2011, "Kia", "Forte", "coupe"): [_HL, "Koup Tail Lights (pair, uncracked)"],
}.items():
    y, mk, md, body = car
    got = lamps(y, mk, md, {"coupe": COUPE, "sedan": SEDAN, "hatch": HATCHB, "": None}[body])
    check(f"§47 {y} {md} {body or 'body unknown'}: its own lamps", got == sorted(want), str(got))

# 2. Altima rows by year
p08 = parts(2008, "Nissan", "Altima", SEDAN)
for n in ("Electronic Steering Column Lock (ESCL)", "Fuel Pump Module (in-tank, test before listing)",
          "Electronic Throttle Body (match part #)", "Radiator Fan Assembly (dual fan)"):
    check(f"2008: {n}", n in p08 and p08[n].get("trim_status") is None, str(p08.get(n)))
check("2008: A/C 'if equipped' (the 2.5 went without it, §43), certain in 2010",
      p08["A/C Compressor (clutch spins free)"].get("trim_status") == "unconfirmed"
      and parts(2010, "Nissan", "Altima", SEDAN)["A/C Compressor (clutch spins free)"].get("trim_status") is None)
check("2008: ESCL fits the whole L32", p08["Electronic Steering Column Lock (ESCL)"]["fits"] == "2007–2012", p08["Electronic Steering Column Lock (ESCL)"]["fits"])
check("2008: Bose (option) still unconfirmed", p08.get("Bose Amp + Speakers", {}).get("trim_status") == "unconfirmed")
check("2008: no facelift or LED headlight rows", not any("LED" in n or "HID" in n for n in p08), str([n for n in p08 if "LED" in n or "HID" in n]))
p11 = parts(2011, "Nissan", "Altima", SEDAN)
check("2011: HID row present as an option", p11.get("HID Xenon Headlights (pair)", {}).get("trim_status") == "unconfirmed")
p17 = parts(2017, "Nissan", "Altima", SEDAN)
check("2017: facelift headlights, not the generic row", "Headlights w/ LED Signature (2016+ facelift, pair)" in p17 and "Headlights (clear, non-hazed)" not in p17, str([n for n in p17 if "eadlight" in n]))
p14 = parts(2014, "Nissan", "Altima", SEDAN)
check("2014: generic headlights, not the facelift row", "Headlights (clear, non-hazed)" in p14 and "Headlights w/ LED Signature (2016+ facelift, pair)" not in p14, str([n for n in p14 if "eadlight" in n]))
check("2014: no coupe rows (coupe ended 2013)", not any(n.startswith("Coupe ") for n in p14))
p04 = parts(2004, "Nissan", "Altima", SEDAN)
check("2004: mechanical rows yes, ESCL no", "Fuel Pump Module (in-tank, test before listing)" in p04 and "Electronic Steering Column Lock (ESCL)" not in p04)
check("2020: none of the 2002-2018 rows", not any(n in parts(2020, "Nissan", "Altima", SEDAN) for n in ("Fuel Pump Module (in-tank, test before listing)", "Rear Spoiler (factory)")))

# 2b. the other nine models
FWD = {**SEDAN, "driveType": "FWD/Front-Wheel Drive"}
AWD = {**SEDAN, "bodyClass": "Sport Utility Vehicle (SUV)/Multipurpose Vehicle (MPV)", "driveType": "AWD/All-Wheel Drive"}
HATCH = {**SEDAN, "bodyClass": "Hatchback/Liftback/Notchback"}
def names(year, make, model, decode):
    return set(parts(year, make, model, decode))
check("Camry 2007: mechanical rows + XLE seat option", {"Fuel Pump Module (in-tank, test before listing)", "A/C Compressor (clutch spins free)"} <= names(2007, "Toyota", "Camry", FWD)
      and parts(2007, "Toyota", "Camry", FWD)["Leather Power Driver Seat (XLE)"]["trim_status"] == "unconfirmed")
check("Camry 2014: Entune row, 2019: Entune 3 row (not both)", "Entune / Touchscreen Head Unit" in names(2014, "Toyota", "Camry", FWD)
      and "Entune 3 Touchscreen Head Unit" in names(2019, "Toyota", "Camry", FWD) and "Entune / Touchscreen Head Unit" not in names(2019, "Toyota", "Camry", FWD))
check("Civic 2008: gen entry got the rows + Navi option; Civic 1998 did not", "A/C Compressor (clutch spins free)" in names(2008, "Honda", "Civic", FWD)
      and "Navigation Head Unit (EX-L w/ Navi)" in names(2008, "Honda", "Civic", FWD) and "A/C Compressor (clutch spins free)" not in names(1998, "Honda", "Civic", FWD))
check("Focus 2013 hatch: hatch tail lights VIN-confirmed; sedan excluded; no decode 'if equipped'",
      parts(2013, "Ford", "Focus", HATCH)["Hatchback Tail Lights (pair, uncracked)"]["trim_status"] == "vin"
      and "Hatchback Tail Lights (pair, uncracked)" not in names(2013, "Ford", "Focus", FWD)
      and parts(2013, "Ford", "Focus")["Hatchback Tail Lights (pair, uncracked)"]["trim_status"] == "unconfirmed")
check("Focus 2013: TCM row; Focus 2010: none", "DCT Transmission Control Module (TCM, match part #)" in names(2013, "Ford", "Focus", FWD)
      and "DCT Transmission Control Module (TCM, match part #)" not in names(2010, "Ford", "Focus", FWD))
check("Escape 2014 AWD: PTU VIN-confirmed; FWD decode: excluded", parts(2014, "Ford", "Escape", AWD)["AWD Power Transfer Unit (PTU)"]["trim_status"] == "vin"
      and "AWD Power Transfer Unit (PTU)" not in names(2014, "Ford", "Escape", FWD))
check("Escape 2014: turbo is 'if equipped'", parts(2014, "Ford", "Escape", FWD)["EcoBoost Turbocharger (1.6/2.0, match part #)"]["trim_status"] == "unconfirmed")
check("Equinox 2012/2016: tail lights exist, bounded at the 2016 facelift (§17)", parts(2012, "Chevrolet", "Equinox", FWD)["Tail Lights (pair, uncracked)"]["fits"] == "2010–2015"
      and parts(2016, "Chevrolet", "Equinox", FWD)["Tail Lights (pair, uncracked)"]["fits"] == "2016–2017")
check("Sentra 2015 listed as SR: spoiler listing-confirmed", parts(2015, "Nissan", "Sentra SR")["SR Rear Spoiler"]["trim_status"] == "listing")
check("Elantra 2013: headlights/mirrors/tails now exist", {"Headlights (clear, non-hazed)", "Side Mirrors (power, pair)", "Tail Lights (pair, uncracked)"} <= names(2013, "Hyundai", "Elantra", FWD))
# §15: the 2005-10 overlay row is now bounded at the 2007 break (2005-06 / 2007-10).
check("Elantra 2005 + 2008: still have the 2005-10 overlay lamp rows (merge is window-aware), per generation",
      parts(2005, "Hyundai", "Elantra", FWD).get("Headlights (clear, non-hazed)", {}).get("fits") == "2005–2006"
      and parts(2008, "Hyundai", "Elantra", FWD).get("Headlights (clear, non-hazed)", {}).get("fits") == "2007–2010", str(parts(2008, "Hyundai", "Elantra", FWD).get("Headlights (clear, non-hazed)")))
check("Elantra 2013/2015: lamp row is the 2011-16 one, bounded at the 2014 facelift (§17)", parts(2013, "Hyundai", "Elantra", FWD)["Headlights (clear, non-hazed)"]["fits"] == "2011–2013"
      and parts(2015, "Hyundai", "Elantra", FWD)["Headlights (clear, non-hazed)"]["fits"] == "2014–2016")
check("Camry 2010/2013: overlay JBL (2002-14) survives next to the 2015-17 row, per generation",
      parts(2010, "Toyota", "Camry", FWD).get("JBL Amp + Speakers", {}).get("fits") == "2007–2011"
      and parts(2013, "Toyota", "Camry", FWD).get("JBL Amp + Speakers", {}).get("fits") == "2012–2014", str(parts(2010, "Toyota", "Camry", FWD).get("JBL Amp + Speakers")))
check("Camry 2016: JBL row is the 2015-17 one", parts(2016, "Toyota", "Camry", FWD).get("JBL Amp + Speakers", {}).get("fits") == "2015–2017")
check("Corolla 2010 / Malibu 2011: mechanical rows", "Radiator Fan Assembly" in names(2010, "Toyota", "Corolla", FWD) and "Radiator Fan Assembly" in names(2011, "Chevrolet", "Malibu", FWD))

# 2c. breadth pass: uncovered models get the commuter rows; feed spellings route to their entries
def disp(year, make, model):
    return [m.get("display") for m in js.match_vehicle(year, make, model)]
check("Lincoln MKZ 2012 now has rows (lamps + evergreens)", len(parts(2012, "Lincoln", "MKZ", FWD)) >= 8)
check("Lincoln LS does not steal Lexus LS", disp(2004, "Lexus", "LS") == ["Lexus LS400 / LS430"] and disp(2003, "Lincoln", "LS") == ["Lincoln LS"])
check("'Dodge 1500 Pickup' routes to the Ram entry", any("Ram" in d for d in disp(2005, "Dodge", "1500 Pickup")))
check("Grand Caravan still matches (shared entry kept both keywords)", disp(2010, "Dodge", "Grand Caravan") == ["Dodge Grand Caravan"] and disp(2008, "Chrysler", "Caravan") == ["Dodge Grand Caravan"], str(disp(2010, "Dodge", "Grand Caravan")))
check("1997 Sentra now matches with lamp rows", "Headlights (clear, non-hazed)" in names(1997, "Nissan", "Sentra", FWD))
check("'Chevrolet Classic' routes to its own N-body entry (§20), not the Epsilon Malibu", disp(2005, "Chevrolet", "Classic") == ["Chevrolet Classic (N-body Malibu)"])
check("'Chevrolet K2500' routes to the C/K entry", any("C/K" in d for d in disp(1995, "Chevrolet", "K2500")))
check("Saturn SL2 and Mazda 5 spellings match", disp(1999, "Saturn", "SL2") == ["Saturn SL"] and disp(2010, "Mazda", "Mazda5") == ["Mazda Mazda5"] and disp(2010, "Mazda", "Mazda 5") == ["Mazda Mazda5"])
check("every breadth key exists and carries the evergreens", all(k in js.UNOBTANIUM_DB and any("Alternator" in q["name"] for q in js.UNOBTANIUM_DB[k]["top_parts"]) for k in js._GAP_GENERIC_KEYS))
check("Rogue 2010: headlights + AWD coupling gated", "Headlights (clear, non-hazed)" in names(2010, "Nissan", "Rogue", FWD) and "AWD Rear Differential / Coupling" not in names(2010, "Nissan", "Rogue", FWD)
      and parts(2010, "Nissan", "Rogue", AWD)["AWD Rear Differential / Coupling"]["trim_status"] == "vin")
check("CR-V 2005: compressor + headlights; 2019: the plain row next to the LED one, which only some trims had (§45)", "A/C Compressor (clutch spins free)" in names(2005, "Honda", "CR-V", FWD) and "Headlights (clear, non-hazed)" in names(2005, "Honda", "CR-V", FWD)
      and "trim_status" not in parts(2019, "Honda", "CR-V", FWD)["Headlights (clear, non-hazed)"]
      and parts(2019, "Honda", "CR-V", FWD)["OEM LED Headlights"]["trim_status"] == "unconfirmed")
check("RAV4 2015: Entune row; 2008: none", "Entune / Touchscreen Head Unit" in names(2015, "Toyota", "RAV4", FWD) and "Entune / Touchscreen Head Unit" not in names(2008, "Toyota", "RAV4", FWD))
check("Explorer 2014 AWD: PTU confirmed; 2008: no PTU row", parts(2014, "Ford", "Explorer", AWD)["AWD Power Transfer Unit (PTU)"]["trim_status"] == "vin" and "AWD Power Transfer Unit (PTU)" not in names(2008, "Ford", "Explorer", AWD))

# 2d. §13 block (measured order)
MECH3 = {"Fuel Pump Module (in-tank, test before listing)", "A/C Compressor (clutch spins free)", "Radiator Fan Assembly"}
check("Camry 1992/1997/2001: mechanical rows", all(MECH3 <= names(y, "Toyota", "Camry", FWD) for y in (1992, 1997, 2001)))
check("Camry 1998: XLE seat, sunroof, alloys are 'if equipped'",
      all(parts(1998, "Toyota", "Camry", FWD)[n]["trim_status"] == "unconfirmed" for n in ("Leather Power Driver Seat (XLE)", "Sunroof Glass + Motor", "Alloy Wheels (set of 4, straight)")))
check("Camry 1998: no 2002+ rows (Entune, 17\"/18\" wheels)", not ({"Entune / Touchscreen Head Unit", "17\"/18\" Alloy Wheels (set of 4, straight)"} & names(1998, "Toyota", "Camry", FWD)))
check("Camry 2004: one fuel pump row, fits 2002+ window", parts(2004, "Toyota", "Camry", FWD)["Fuel Pump Module (in-tank, test before listing)"]["fits"].startswith("2002"),
      parts(2004, "Toyota", "Camry", FWD)["Fuel Pump Module (in-tank, test before listing)"]["fits"])
check("Camry 1995 / 1999: mechanical rows bounded to their own generation",
      parts(1995, "Toyota", "Camry", FWD)["A/C Compressor (clutch spins free)"]["fits"] == "1993–1996"
      and parts(1999, "Toyota", "Camry", FWD)["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1997–2001"
      and parts(1999, "Toyota", "Camry", FWD)["Sunroof Glass + Motor"]["fits"] == "1997–2001")
ONLY_BASICS = {p["name"] for p, _ in js._EVERGREEN_PARTS}   # §54.2: a VIN decode and a normal body, before 1997
check("Camry 1991: still outside the entry", names(1991, "Toyota", "Camry", FWD) <= ONLY_BASICS)
a09, a14 = parts(2009, "Hyundai", "Accent", FWD), parts(2014, "Hyundai", "Accent", FWD)
check("Accent 2009/2014: pump, fan, tail lights in their generation", MECH3 <= set(a09) and MECH3 <= set(a14)
      and a09["Tail Lights (pair, uncracked)"]["fits"] == "2006–2011" and a14["Radiator Fan Assembly"]["fits"] == "2012–2017")
check("Accent: A/C 'if equipped' 2006-11, plain 2012-17", a09["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed"
      and a14["A/C Compressor (clutch spins free)"].get("trim_status") is None)
check("Accent 2014 hatch decode: hatch lamps VIN-confirmed; sedan decode excludes them",
      parts(2014, "Hyundai", "Accent", HATCH)["Hatchback Tail Lights (pair, uncracked)"]["trim_status"] == "vin"
      and "Hatchback Tail Lights (pair, uncracked)" not in names(2014, "Hyundai", "Accent", SEDAN))
check("Accent 2003: no hatch/sunroof/wheel rows; 2019: none of the new rows",
      not ({"Hatchback Tail Lights (pair, uncracked)", "Sunroof Glass + Motor"} & names(2003, "Hyundai", "Accent", FWD))
      and not (MECH3 & names(2019, "Hyundai", "Accent", FWD)))
check("Accent 2010: one row per name", len(js.match_vehicle(2010, "Hyundai", "Accent")) == 1
      and len([p for p in js.match_vehicle(2010, "Hyundai", "Accent")[0]["top_parts"] if p["name"] == "Tail Lights (pair, uncracked)"]) == 1)

l97, l03 = parts(1997, "Buick", "LeSabre", FWD), parts(2003, "Buick", "LeSabre", FWD)
check("LeSabre 1997/2003: mechanical rows in their generation", MECH3 <= set(l97) and MECH3 <= set(l03)
      and l97["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1992–1999" and l03["A/C Compressor (clutch spins free)"]["fits"] == "2000–2005")
check("LeSabre 2003: tail lights + sunroof; 1997: no sunroof, tail lights by their own GM number (§44)",
      {"Tail Lights (pair, uncracked)", "Sunroof Glass + Motor"} <= set(l03)
      and "Sunroof Glass + Motor" not in l97 and l97["Tail Lights (pair, uncracked)"]["fits"] == "1997–1999")
check("LeSabre: Limited seat and wheels are 'if equipped'", all(l03[n]["trim_status"] == "unconfirmed" for n in ("Leather Power Driver Seat (Limited)", "Alloy Wheels (set of 4, straight)", "Sunroof Glass + Motor")))

c07, c12 = parts(2007, "Buick", "LaCrosse", FWD), parts(2012, "Buick", "LaCrosse", FWD)
check("LaCrosse 2007/2012: mechanical rows + tail lights in their generation", MECH3 <= set(c07) and MECH3 <= set(c12)
      and c07["Tail Lights (pair, uncracked)"]["fits"] == "2005–2009" and c12["Radiator Fan Assembly"]["fits"] == "2010–2016")
check("LaCrosse 2007: halogen lamp row, not HID; 2012: both, HID if equipped (§45)", "Headlights (clear, non-hazed)" in c07 and "OEM HID/LED Headlights" not in c07
      and c12["OEM HID/LED Headlights"]["trim_status"] == "unconfirmed" and "trim_status" not in c12["Headlights (clear, non-hazed)"])
check("LaCrosse 2012: AWD decode confirms the rear unit; FWD decode excludes; 2007 has none",
      parts(2012, "Buick", "LaCrosse", AWD)["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin"
      and "AWD Rear Differential / Transfer Unit" not in c12 and "AWD Rear Differential / Transfer Unit" not in names(2007, "Buick", "LaCrosse", AWD))
check("LaCrosse 2012: Harman Kardon 'if equipped'; 2018: none of the new rows", c12["Harman Kardon Amp + Speakers"]["trim_status"] == "unconfirmed"
      and not (MECH3 & names(2018, "Buick", "LaCrosse", FWD)))

r95, r02 = parts(1995, "Toyota", "Corolla", FWD), parts(2002, "Toyota", "Corolla", FWD)
check("Corolla 1995/2002: pump + fan in their generation; A/C and sunroof 'if equipped'", MECH3 <= set(r95) and MECH3 <= set(r02)
      and r95["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1993–1997" and r02["Radiator Fan Assembly"]["fits"] == "1998–2002"
      and r02["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed" and r95["Sunroof Glass + Motor"]["trim_status"] == "unconfirmed")
check("Corolla 2005: A/C is the plain 2003+ row (one row, not 'if equipped')",
      parts(2005, "Toyota", "Corolla", FWD)["A/C Compressor (clutch spins free)"].get("trim_status") is None)
check("Corolla 1991: still outside the entry", names(1991, "Toyota", "Corolla", FWD) <= ONLY_BASICS)

k12, k16 = parts(2012, "Kia", "Soul", FWD), parts(2016, "Kia", "Soul", FWD)
check("Soul 2012/2016: mechanical rows, tail lights, mirrors in their generation", MECH3 <= set(k12) and MECH3 <= set(k16)
      and k12["Tail Lights (pair, uncracked)"]["fits"] == "2012–2013" and k16["Side Mirrors (pair)"]["fits"] == "2014–2019")
check("Soul 2012: sunroof + wheels 'if equipped'; 2016 keeps the panoramic row, not the plain sunroof",
      k12["Sunroof Glass + Motor"]["trim_status"] == "unconfirmed" and "Panoramic Sunroof Assembly" in k16 and "Sunroof Glass + Motor" not in k16)
check("Soul 2021: none of the new rows", not (MECH3 & names(2021, "Kia", "Soul", FWD)))


# 2e. §14: no gap-block row crosses a generation break (the part finder reads
# "fits" as the same-generation donor window)
import re as _re
def _breaks(key):
    return js.GENERATION_BREAKS.get(_re.sub(r" \d{4}-\d{4}$", "", key), [])
crossing = [r for r in js._GAP_BLOCK_ROWS if any(r[2] < b <= r[3] for b in _breaks(r[0]))]
check("§14: no gap-block row on a GENERATION_BREAKS model crosses a break", not crossing, str(crossing[:10]))
check("§14: registry covers the gap models (Altima, Camry, Malibu, RAV4, Soul ...)",
      {"altima", "camry", "malibu", "rav4", "soul", "lacrosse"} <= {r[0] for r in js._GAP_BLOCK_ROWS})
check("§14: only gap-block entries are registered (no id reuse leaks)",
      {r[0] for r in js._GAP_BLOCK_ROWS} <= {"altima", "camry", "focus", "malibu", "escape", "equinox", "sentra", "corolla", "elantra",
       "civic 2001-2005", "civic 2006-2011", "civic 2012-2015", "rogue", "cr-v", "rav4", "explorer 2011-2019", "wrx", "impreza", "mx-5",
       "4runner 2003-2009", "4runner 2010-2024", "tacoma 2005-2015", "tacoma 2016-2024", "accent", "lesabre", "lacrosse", "soul",
       # §16
       "explorer 1991-2001", "compass", "kia rio", "century", "aveo", "passat", "lucerne",
       # §18
       "forte", "regal", "tucson", "sportage", "spectra", "legacy", "mkz", "elantra",
       # §19
       "galant", "grand am", "sorento", "santa fe", "mkx", "five hundred", "optima", "volkswagen cc",
       # §20
       "tribute", "uplander", "mazda5", "lexus es", "windstar", "savana", "chevrolet classic",
       # §21
       "mariner", "fiat 500", "spark", "juke", "sable", "stratus", "mustang 2005-2014", "transit connect",
       # §22
       "milan", "encore", "captiva sport", "park avenue", "scion xb 2008-2015", "sonata", "infiniti qx60", "escort", "ford zx2", "encore gx",
       # §27
       "xterra",
       # §31
       "torrent", "mks", "alero", "lincoln ls", "volvo s80",
       # §26
       "volvo s40", "saturn sl", "saturn sc", "saturn sw", "saturn s-series", "trax", "sonic", "freestar", "freestyle", "mirage 2014-2024", "mirage g4", "venture"},
      str(sorted({r[0] for r in js._GAP_BLOCK_ROWS})))
c04, c15 = parts(2004, "Toyota", "Camry", FWD), parts(2015, "Toyota", "Camry", FWD)
check("§14: Camry 2004 pump fits 2002–2006, 2015 fits 2012–2017",
      c04["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2002–2006" and c15["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2012–2017")
check("§14: Malibu 2010 compressor fits 2008–2012; Altima 2010 throttle body 2007–2012; Equinox 2012 AWD unit 2010–2017",
      parts(2010, "Chevrolet", "Malibu", FWD)["A/C Compressor (clutch spins free)"]["fits"] == "2008–2012"
      and parts(2010, "Nissan", "Altima", SEDAN)["Electronic Throttle Body (match part #)"]["fits"] == "2007–2012"
      and parts(2012, "Chevrolet", "Equinox", AWD)["AWD Rear Differential / Transfer Unit"]["fits"] == "2010–2017")
# §15 widened the bound to every row: the shared alternator row is now per generation too.
check("§15: shared evergreen rows bounded too (Camry 2004 alternator fits 2002–2006)",
      parts(2004, "Toyota", "Camry", FWD)["Alternator (spin-test at yard)"]["fits"] == "2002–2006")
crossing_all = []
_seen = set()
for _k, _e in js.UNOBTANIUM_DB.items():
    if id(_e) in _seen:
        continue
    _seen.add(id(_e))
    _lo, _hi = _e["year_range"]
    for _p in _e["top_parts"]:
        if _p.get("no_span"):
            continue  # §37: names no years
        _a, _b = max(_lo, _p.get("yr_min", _lo)), min(_hi, _p.get("yr_max", _hi))
        if any(_a < b <= _b for b in _breaks(_k)):
            crossing_all.append((_k, _p["name"], _a, _b))
check("§15: no row on any GENERATION_BREAKS model crosses a break", not crossing_all, str(crossing_all[:10]))
check("§15: interchange notes survive the split (2010 Escape mirrors still share with Tribute/Mariner; 2002 Camry alternator keeps the 1MZ note)",
      "Tribute" in parts(2010, "Ford", "Escape", FWD)["Side Mirrors (power, pair)"].get("sharedWith", "")
      and "1MZ" in parts(2002, "Toyota", "Camry", FWD)["Alternator (spin-test at yard)"].get("sharedWith", ""))


# 2f. §16 block (measured order)
f03, f06 = parts(2003, "Ford", "Focus", FWD), parts(2006, "Ford", "Focus", FWD)
check("§16 Focus 2003/2006: pump, fan in their window; A/C and sunroof 'if equipped'", MECH3 <= set(f03) and MECH3 <= set(f06)
      and f03["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2000–2004" and f06["Radiator Fan Assembly"]["fits"] == "2005–2007"
      and f03["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed")
check("§16 Focus SVT: seats listing-confirmed on 'Focus SVT', 'if equipped' on plain Focus 2003, absent 2006",
      parts(2003, "Ford", "Focus SVT")["SVT Front Seats (pair)"]["trim_status"] == "listing"
      and f03["SVT Front Seats (pair)"]["trim_status"] == "unconfirmed" and "SVT Front Seats (pair)" not in f06)
check("§16 Focus 2010: still the 2008-11 rows, not the 2005-07 ones", parts(2010, "Ford", "Focus", FWD)["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2008–2011")

FOUR = {**SEDAN, "bodyClass": "Sport Utility Vehicle (SUV)/Multipurpose Vehicle (MPV)", "driveType": "4WD/4-Wheel Drive/4x4"}
RWD = {**FOUR, "driveType": "RWD/Rear-Wheel Drive"}
e93, e99 = parts(1993, "Ford", "Explorer", FOUR), parts(1999, "Ford", "Explorer", FOUR)
check("§16 Explorer 1993/1999: pump in its generation, no electric-fan row", e93["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1991–1994"
      and e99["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1995–1999" and "Radiator Fan Assembly" not in e99)
check("§16 Explorer 1999: 4WD decode confirms the shift motor; RWD decode excludes it",
      e99["Transfer Case Shift Motor (match part #)"]["trim_status"] == "vin" and "Transfer Case Shift Motor (match part #)" not in names(1999, "Ford", "Explorer", RWD))
check("§16 Explorer 2004: none of the 1991-2001 rows", "Leather Power Driver Seat (Eddie Bauer/Limited)" not in names(2004, "Ford", "Explorer", FOUR))

j09, j14 = parts(2009, "Jeep", "Compass", AWD), parts(2014, "Jeep", "Compass", FWD)
check("§16 Compass: pump/fan/A-C 2007-16; tail lights split at the 2011 and 2014 (§46) facelifts", MECH3 <= set(j09) and MECH3 <= set(j14)
      and j14["Radiator Fan Assembly"]["fits"] == "2007–2016" and j09["Tail Lights (pair, uncracked)"]["fits"] == "2007–2010"
      and j14["Tail Lights (pair, uncracked)"]["fits"] == "2014–2016")
check("§16 Compass: AWD decode confirms rear unit, FWD excludes; 2018 none", j09["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin"
      and "AWD Rear Differential / Transfer Unit" not in j14 and not (MECH3 & names(2018, "Jeep", "Compass", FWD)))

k09, k13 = parts(2009, "Kia", "Rio", FWD), parts(2013, "Kia", "Rio", FWD)
check("§16 Rio 2009/2013: pump, fan, tail lights per generation; A/C 'if equipped' 2009, plain 2013", MECH3 <= set(k09) and MECH3 <= set(k13)
      and k09["Tail Lights (pair, uncracked)"]["fits"] == "2006–2011" and k13["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2012–2015"
      and k09["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed" and k13["A/C Compressor (clutch spins free)"].get("trim_status") is None)
check("§16 Rio 2013 hatch decode: hatch lamps VIN-confirmed; sedan excluded", parts(2013, "Kia", "Rio", HATCH)["Hatchback Tail Lights (pair, uncracked)"]["trim_status"] == "vin"
      and "Hatchback Tail Lights (pair, uncracked)" not in names(2013, "Kia", "Rio", SEDAN))

b92, b02 = parts(1992, "Buick", "Century", FWD), parts(2002, "Buick", "Century", FWD)
check("§16 Century 1992/2002: pump in its generation; A/C 'if equipped' 1992, plain 2002; 1984 none",
      b92["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1988–1992" and b02["A/C Compressor (clutch spins free)"]["fits"] == "1997–2005"
      and b92["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed" and b02["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and "Fuel Pump Module (in-tank, test before listing)" not in names(1984, "Buick", "Century", FWD))
check("§16 Century 2002: mirrors + Limited seat 'if equipped'", "Side Mirrors (pair)" in b02 and b02["Leather Power Driver Seat (Limited)"]["trim_status"] == "unconfirmed")

check("§16 Aveo: pump per window (2005 -> 2004-06, 2008 -> 2007-08, 2010 -> 2009-11); existing headlight row now bounded too",
      parts(2005, "Chevrolet", "Aveo", FWD)["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2004–2006"
      and parts(2008, "Chevrolet", "Aveo", FWD)["Radiator Fan Assembly"]["fits"] == "2007–2008"
      and parts(2010, "Chevrolet", "Aveo", FWD)["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed"
      and parts(2010, "Chevrolet", "Aveo", FWD)["Headlights (clear pair)"]["fits"] == "2009–2011")

v03, v08 = parts(2003, "Volkswagen", "Passat", FWD), parts(2008, "Volkswagen", "Passat", AWD)
check("§16 Passat 2003/2008: mechanical rows per generation; Monsoon 'if equipped' on B5 only", MECH3 <= set(v03) and MECH3 <= set(v08)
      and v03["A/C Compressor (clutch spins free)"]["fits"] == "1998–2005" and v08["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2006–2010"
      and v03["Monsoon Amp + Speakers"]["trim_status"] == "unconfirmed" and "Monsoon Amp + Speakers" not in v08)
check("§16 Passat 2008: AWD decode confirms 4Motion diff; FWD decode excludes", v08["4Motion Rear Differential (match part #)"]["trim_status"] == "vin"
      and "4Motion Rear Differential (match part #)" not in names(2008, "Volkswagen", "Passat", FWD))

u07 = parts(2007, "Buick", "Lucerne", FWD)
check("§16 Lucerne 2007: mechanical rows + tail lights 2006-11; options 'if equipped'", MECH3 <= set(u07)
      and u07["Tail Lights (pair, uncracked)"]["fits"] == "2006–2011" and u07["Harman Kardon Amp + Speakers"]["trim_status"] == "unconfirmed")


# 2g. §17: appearance rows (lamps, grille, bumpers, fog/marker lights) do not
# cross a listed facelift year; other rows are not cut at facelifts.
fl_cross, fl_mech_cut = [], []
_seen = set()
for _k, _e in js.UNOBTANIUM_DB.items():
    if id(_e) in _seen:
        continue
    _seen.add(id(_e))
    _fl = js.FACELIFT_BREAKS.get(_re.sub(r" \d{4}-\d{4}$", "", _k), [])
    _lo, _hi = _e["year_range"]
    for _p in _e["top_parts"]:
        _a, _b = max(_lo, _p.get("yr_min", _lo)), min(_hi, _p.get("yr_max", _hi))
        if js._FACELIFT_SENSITIVE_RE.search(_p["name"]) and any(_a < y <= _b for y in _fl):
            fl_cross.append((_k, _p["name"], _a, _b))
check("§17: no facelift-sensitive row crosses a listed facelift year", not fl_cross, str(fl_cross[:10]))
check("§17: every FACELIFT_BREAKS key is a real entry base and its years fall inside the entry",
      all(any(_re.sub(r" \d{4}-\d{4}$", "", k) == base and any(e["year_range"][0] < y <= e["year_range"][1] for y in ys)
              for k, e in js.UNOBTANIUM_DB.items()) for base, ys in js.FACELIFT_BREAKS.items()))

check("§17: Focus 2003 lamps fit 2000–2004, Compass 2013 headlights 2011–2016; Focus 2003 fuel pump not cut (mechanical)",
      parts(2003, "Ford", "Focus", FWD)["Headlights (clear, non-hazed)"]["fits"] == "2000–2004"
      and parts(2013, "Jeep", "Compass", FWD)["Headlights (clear pair)"]["fits"] == "2011–2016"
      and parts(2008, "Jeep", "Compass", FWD)["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2007–2016")

# §18
COUPE_D = {**SEDAN, "bodyClass": "Coupe"}
t10, t12 = parts(2010, "Kia", "Forte", FWD), parts(2012, "Kia", "Forte", FWD)
check("§18 Forte: pump/fan/tails 2010-13; A/C 'if equipped' 2010, plain 2012", MECH3 <= set(t10) and MECH3 <= set(t12)
      and t10["Tail Lights (pair, uncracked)"]["fits"] == "2010–2013" and t10["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed"
      and t12["A/C Compressor (clutch spins free)"].get("trim_status") is None)
check("§18 Forte: Koup lamps VIN-confirmed on a coupe decode, excluded on a sedan; 2015 none",
      parts(2011, "Kia", "Forte", COUPE_D)["Koup Tail Lights (pair, uncracked)"]["trim_status"] == "vin"
      and "Koup Tail Lights (pair, uncracked)" not in names(2011, "Kia", "Forte", SEDAN) and not (MECH3 & names(2015, "Kia", "Forte", FWD)))

g01, g12, g15 = parts(2001, "Buick", "Regal", FWD), parts(2012, "Buick", "Regal", FWD), parts(2015, "Buick", "Regal", AWD)
check("§18 Regal: mechanical rows per generation; tail lights cut at the 2014 facelift", MECH3 <= set(g01) and MECH3 <= set(g12)
      and g01["Tail Lights (pair, uncracked)"]["fits"] == "1997–2004" and g12["Tail Lights (pair, uncracked)"]["fits"] == "2011–2013"
      and g15["Tail Lights (pair, uncracked)"]["fits"] == "2014–2017" and g12["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2011–2017")
check("§18 Regal: AWD unit 2014-17 only (AWD decode confirms 2015; no row 2012)", g15["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin"
      and "AWD Rear Differential / Transfer Unit" not in names(2012, "Buick", "Regal", AWD))

h06, h12 = parts(2006, "Hyundai", "Tucson", AWD), parts(2012, "Hyundai", "Tucson", FWD)
check("§18 Tucson: pump/fan per generation; A/C plain 2006 and 2012 (§43), 'if equipped' 2017; AWD decode confirms coupling", MECH3 <= set(h06) and MECH3 <= set(h12)
      and h06["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2005–2009" and h12["Radiator Fan Assembly"]["fits"] == "2010–2015"
      and h06["A/C Compressor (clutch spins free)"].get("trim_status") is None and h12["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and parts(2017, "Hyundai", "Tucson", FWD)["A/C Compressor (clutch spins free)"].get("trim_status") == "unconfirmed"
      and h06["AWD Rear Differential / Coupling"]["trim_status"] == "vin" and "AWD Rear Differential / Coupling" not in h12)

s07, s13 = parts(2007, "Kia", "Sportage", AWD), parts(2013, "Kia", "Sportage", FWD)
check("§18 Sportage: pump/fan per generation, AWD coupling gated, SL panoramic roof 'if equipped'; tails cut at the 2009 facelift",
      MECH3 <= set(s07) and MECH3 <= set(s13) and s07["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2005–2010"
      and s07["AWD Rear Differential / Coupling"]["trim_status"] == "vin" and "AWD Rear Differential / Coupling" not in s13
      and s13["Panoramic Sunroof Assembly"]["trim_status"] == "unconfirmed" and s07["Tail Lights (pair, uncracked)"]["fits"] == "2005–2008")

p03, p06, p08 = parts(2003, "Kia", "Spectra", FWD), parts(2006, "Kia", "Spectra", FWD), parts(2008, "Kia", "Spectra", HATCH)
check("§18 Spectra: pump per generation, none for ambiguous 2004; tails cut at the 2007 facelift; hatch lamps VIN-confirmed",
      p03["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2000–2003" and p06["Radiator Fan Assembly"]["fits"] == "2005–2009"
      and "Fuel Pump Module (in-tank, test before listing)" not in names(2004, "Kia", "Spectra", FWD)
      and p06["Tail Lights (pair, uncracked)"]["fits"] == "2005–2006" and p08["Hatchback Tail Lights (pair, uncracked)"]["fits"] == "2007–2009"
      and p08["Hatchback Tail Lights (pair, uncracked)"]["trim_status"] == "vin")

l97, l02, l13 = parts(1997, "Subaru", "Legacy", AWD), parts(2002, "Subaru", "Legacy", FWD), parts(2013, "Subaru", "Legacy", FWD)
check("§18 Legacy: pump per generation; rear diff gated 1995-99 (AWD decode confirms), ungated 2000-04/2010-14",
      l97["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1995–1998" and l02["Radiator Fan Assembly"]["fits"] == "2000–2004"
      and l97["Rear Differential (match final-drive ratio)"]["trim_status"] == "vin"
      and "Rear Differential (match final-drive ratio)" not in names(1997, "Subaru", "Legacy", FWD)
      and l02["Rear Differential (match final-drive ratio)"].get("trim_status") is None and l13["Rear Differential (match final-drive ratio)"]["fits"] == "2010–2014")

z08, z15 = parts(2008, "Lincoln", "MKZ", AWD), parts(2015, "Lincoln", "MKZ", FWD)
check("§18 MKZ: rows per generation (new 2013 break); AWD gated; existing lamp rows cut at the 2010/2017 facelifts",
      z08["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2007–2009" and z15["Radiator Fan Assembly"]["fits"] == "2013–2020"
      and z08["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin" and "AWD Rear Differential / Transfer Unit" not in z15
      and z08["Headlights (clear, non-hazed)"]["fits"] == "2007–2009" and z15["Tail Lights (pair, uncracked)"]["fits"] == "2013–2016")

x02, x05, x09 = parts(2002, "Hyundai", "Elantra", FWD), parts(2005, "Hyundai", "Elantra", HATCH), parts(2009, "Hyundai", "Elantra", FWD)
check("§18 Elantra XD: mech 2001-06; lamps 2001-03 (2004 facelift cut); hatch lamps VIN-confirmed 2004-06; overlay 2007-10 lamps kept",
      MECH3 <= set(x02) and x02["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2001–2006"
      and x02["Headlights (clear, non-hazed)"]["fits"] == "2001–2003" and x02["Tail Lights (pair, uncracked)"]["fits"] == "2001–2003"
      and x05["Hatchback Tail Lights (pair, uncracked)"]["fits"] == "2004–2006" and x05["Hatchback Tail Lights (pair, uncracked)"]["trim_status"] == "vin"
      and x09["Headlights (clear, non-hazed)"]["fits"] == "2007–2010")

# §19
m01, m08 = parts(2001, "Mitsubishi", "Galant", FWD), parts(2008, "Mitsubishi", "Galant", FWD)
check("§19 Galant: mech per generation, A/C plain; tail lights cut at the 2002/2007/2009 facelifts",
      MECH3 <= set(m01) and MECH3 <= set(m08) and m08["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and m01["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1999–2001" and m01["Tail Lights (pair, uncracked)"]["fits"] == "1999–2001"
      and m08["Tail Lights (pair, uncracked)"]["fits"] == "2007–2008")

a97, a03 = parts(1997, "Pontiac", "Grand Am", FWD), parts(2003, "Pontiac", "Grand Am", FWD)
check("§19 Grand Am: mech per generation; A/C plain 1997/2003, 'if equipped' 1999; GT lamps listing-confirmed on 'Grand Am GT'",
      MECH3 <= set(a97) and MECH3 <= set(a03) and a97["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1996–1998"
      and a03["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and parts(1999, "Pontiac", "Grand Am", FWD)["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed"
      and parts(2003, "Pontiac", "Grand Am GT")["GT Tail Lights (pair, uncracked)"]["trim_status"] == "listing"
      and "GT Tail Lights (pair, uncracked)" not in a97)

r05, r08 = parts(2005, "Kia", "Sorento", FWD), parts(2008, "Kia", "Sorento", FWD)
check("§19 Sorento: mech 2003-09; tails cut at the 2007 facelift; A/C plain 2005 and 2008 (§43), 'if equipped' 2007 (an option on the Base)",
      MECH3 <= set(r05) and MECH3 <= set(r08) and r05["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2003–2005"
      and r05["Tail Lights (pair, uncracked)"]["fits"] == "2003–2006" and r08["Tail Lights (pair, uncracked)"]["fits"] == "2007–2009"
      and r05["A/C Compressor (clutch spins free)"].get("trim_status") is None and r08["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and parts(2007, "Kia", "Sorento", FWD)["A/C Compressor (clutch spins free)"].get("trim_status") == "unconfirmed")

q03, q06 = parts(2003, "Hyundai", "Santa Fe", AWD), parts(2006, "Hyundai", "Santa Fe", FWD)
check("§19 Santa Fe: mech 2001-06; tails cut at the 2005 facelift; AWD coupling gated; no sunroof row 2001",
      MECH3 <= set(q03) and q03["Tail Lights (pair, uncracked)"]["fits"] == "2001–2004" and q06["Tail Lights (pair, uncracked)"]["fits"] == "2005–2006"
      and q03["AWD Rear Differential / Coupling"]["trim_status"] == "vin" and "AWD Rear Differential / Coupling" not in q06
      and "Sunroof Glass + Motor" not in names(2001, "Hyundai", "Santa Fe", FWD))

k09, k13 = parts(2009, "Lincoln", "MKX", AWD), parts(2013, "Lincoln", "MKX", FWD)
check("§19 MKX: rows per generation (new 2016 break); PTU gated; THX 'if equipped'; lamps cut at the 2011 facelift",
      MECH3 <= set(k09) and k09["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2007–2010"
      and k09["AWD Power Transfer Unit (PTU)"]["trim_status"] == "vin" and "AWD Power Transfer Unit (PTU)" not in k13
      and k13["THX II Amp + Speakers"]["trim_status"] == "unconfirmed" and "Revel Amp + Speakers" not in k13
      and k09["Tail Lights (pair, uncracked)"]["fits"] == "2007–2010" and k13["Headlights (clear, non-hazed)"]["fits"] == "2011–2015")

v06 = parts(2006, "Ford", "Five Hundred", AWD)
check("§19 Five Hundred: mech 2005-07, AWD decode confirms the rear unit, moonroof 'if equipped'",
      MECH3 <= set(v06) and v06["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin"
      and "AWD Rear Differential / Transfer Unit" not in names(2006, "Ford", "Five Hundred", FWD) and v06["Sunroof Glass + Motor"]["trim_status"] == "unconfirmed")

o02, o08 = parts(2002, "Kia", "Optima", FWD), parts(2008, "Kia", "Optima", FWD)
check("§19 Optima: mech per generation, none for 2006; tails cut at the MS (2003/04/05) and MG (2009) facelifts",
      MECH3 <= set(o02) and MECH3 <= set(o08) and o02["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2001–2005"
      and "Fuel Pump Module (in-tank, test before listing)" not in names(2006, "Kia", "Optima", FWD)
      and o02["Tail Lights (pair, uncracked)"]["fits"] == "2001–2002" and o08["Tail Lights (pair, uncracked)"]["fits"] == "2007–2008")

w11, w15 = parts(2011, "Volkswagen", "CC", AWD), parts(2015, "Volkswagen", "CC", FWD)
check("§19 CC: mech 2009-17; 4Motion diff gated 2009-16; lamps cut at the 2013 facelift",
      MECH3 <= set(w11) and w11["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2009–2017"
      and w11["4Motion Rear Differential (match part #)"]["trim_status"] == "vin" and "4Motion Rear Differential (match part #)" not in w15
      and "4Motion Rear Differential (match part #)" not in names(2017, "Volkswagen", "CC", AWD)
      and w11["Tail Lights (pair, uncracked)"]["fits"] == "2009–2012" and w15["Tail Lights (pair, uncracked)"]["fits"] == "2013–2017")

# §20
c99, c02 = parts(1999, "Chevrolet", "Malibu", FWD), parts(2002, "Chevrolet", "Malibu", FWD)
check("§20 Malibu 1997-2003: mech rows (A/C plain); sunroof/spoiler 'if equipped' 2000-03 only; 2005 keeps the Epsilon rows",
      MECH3 <= set(c99) and c99["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1998–1999"
      and c02["Sunroof Glass + Motor"]["trim_status"] == "unconfirmed" and "LS Rear Spoiler" not in c99
      and parts(2005, "Chevrolet", "Malibu", FWD)["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2004–2007")

cl = js.match_vehicle(2005, "Chevrolet", "Classic")
check("§20 Chevrolet Classic 2005: own N-body entry, rows bounded 2004-05, evergreens kept, no Epsilon Malibu rows",
      [m["display"] for m in cl] == ["Chevrolet Classic (N-body Malibu)"]
      and parts(2005, "Chevrolet", "Classic")["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2004–2005"
      and "Alternator (spin-test at yard)" in parts(2005, "Chevrolet", "Classic") and "Headlights (clear, non-hazed)" in parts(2005, "Chevrolet", "Classic")
      and "MyLink / Infotainment Screen" not in parts(2005, "Chevrolet", "Classic"), str([m["display"] for m in cl]))

b03, b09 = parts(2003, "Mazda", "Tribute", FOUR), parts(2009, "Mazda", "Tribute", FWD)
check("§20 Tribute: mech per generation; PTU on 4WD decodes only; tails cut at the 2005 facelift",
      MECH3 <= set(b03) and b03["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2001–2004"
      and b09["Radiator Fan Assembly"]["fits"] == "2008–2011" and b03["AWD Power Transfer Unit (PTU)"]["trim_status"] == "vin"
      and "AWD Power Transfer Unit (PTU)" not in b09 and b03["Tail Lights (pair, uncracked)"]["fits"] == "2001–2004")

VAN_AWD = {**AWD, "bodyClass": "Minivan"}
u06, u08 = parts(2006, "Chevrolet", "Uplander", VAN_AWD), parts(2008, "Chevrolet", "Uplander", VAN_AWD)
check("§20 Uplander: mech 2005-09; AWD unit 2005-06 only; sliding-door motor 'if equipped'",
      MECH3 <= set(u08) and u06["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin" and "AWD Rear Differential / Transfer Unit" not in u08
      and u08["Power Sliding Door Motor"]["trim_status"] == "unconfirmed")

d07, d13 = parts(2007, "Mazda", "Mazda5", FWD), parts(2013, "Mazda", "Mazda5", FWD)
check("§20 Mazda5: rows per generation (new 2012 break); A/C plain in both (gen 2: §43), 'if equipped' 2015; tails cut at the 2008 facelift",
      MECH3 <= set(d07) and MECH3 <= set(d13) and d07["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2006–2010"
      and d13["Radiator Fan Assembly"]["fits"] == "2012–2015" and d07["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and d13["A/C Compressor (clutch spins free)"].get("trim_status") is None and "Sunroof Glass + Motor" not in d13
      and parts(2015, "Mazda", "Mazda5", FWD)["A/C Compressor (clutch spins free)"].get("trim_status") == "unconfirmed"
      and d07["Tail Lights (pair, uncracked)"]["fits"] == "2006–2007")

e98, e04 = parts(1998, "Lexus", "ES 300", FWD), parts(2004, "Lexus", "ES 330", FWD)
check("§20 Lexus ES: mech per generation; moonroof 'if equipped' 1998, plain 2004; Nakamichi option 1998; tails cut at the 2000 facelift",
      MECH3 <= set(e98) and MECH3 <= set(e04) and e98["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1997–2001"
      and e98["Sunroof Glass + Motor"]["trim_status"] == "unconfirmed" and e04["Sunroof Glass + Motor"].get("trim_status") is None
      and e98["Nakamichi Amp + Speakers"]["trim_status"] == "unconfirmed" and "Nakamichi Amp + Speakers" not in e04
      and e98["Headlights (clear, non-hazed)"]["fits"] == "1997–1999")

n08 = parts(2008, "Saturn", "Aura", FWD)
check("§20 Aura (overlay rows): mech 2007-09; sunroof 'if equipped'; XR wheels listing-confirmed on 'Aura XR'",
      MECH3 <= set(n08) and n08["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2007–2009"
      and n08["Sunroof Glass + Motor"]["trim_status"] == "unconfirmed"
      and parts(2008, "Saturn", "Aura XR")['XR 18" Alloy Wheels (set of 4, straight)']["trim_status"] == "listing")

VAN = {**FWD, "bodyClass": "Minivan"}
s96, s02 = parts(1996, "Ford", "Windstar", VAN), parts(2002, "Ford", "Windstar", VAN)
check("§20 Windstar: rows per generation (new 1999 break); sliding-door motor gen 2 only; tails cut at the 2001 facelift",
      MECH3 <= set(s96) and MECH3 <= set(s02) and s96["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1995–1998"
      and s02["A/C Compressor (clutch spins free)"].get("trim_status") is None and "Power Sliding Door Motor" not in s96
      and s02["Power Sliding Door Motor"]["trim_status"] == "unconfirmed" and s02["Tail Lights (pair, uncracked)"]["fits"] == "2001–2003")

g00, g10 = parts(2000, "GMC", "Savana", FWD), parts(2010, "GMC", "Savana", FWD)
check("§20 Savana: pump bounded at the 2003 revision; A/C 'if equipped'; no electric-fan row; lamps cut at the 2003 facelift",
      g00["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1996–2002" and g10["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2004–2016"
      and g10["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed" and "Radiator Fan Assembly" not in g10
      and g00["Headlights (clear, non-hazed)"]["fits"] == "1996–2002")

# §21
r06, r09 = parts(2006, "Mercury", "Mariner", AWD), parts(2009, "Mercury", "Mariner", FWD)
check("§21 Mariner: rows per generation (new 2008 break); PTU on AWD decodes; sunroof gen 1 only; lamps bounded by generation",
      MECH3 <= set(r06) and MECH3 <= set(r09) and r06["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2005–2006"
      and r09["A/C Compressor (clutch spins free)"]["fits"] == "2008–2011" and r06["AWD Power Transfer Unit (PTU)"]["trim_status"] == "vin"
      and "AWD Power Transfer Unit (PTU)" not in r09 and "Sunroof Glass + Motor" not in r09 and r06["Tail Lights (pair, uncracked)"]["fits"] == "2005–2007")

check("§21 Fiat: 500L/500X get their own entries (own runs; lamps by the car's own year, §44, never the 500's); 500e matches nothing; 500/Abarth/500C stay on the 500",
      [m["display"] for m in js.match_vehicle(2015, "Fiat", "500L")] == ["Fiat 500L"]
      and [m["display"] for m in js.match_vehicle(2017, "Fiat", "500X")] == ["Fiat 500X"]
      and js.match_vehicle(2014, "Fiat", "500E") == []
      and [m["display"] for m in js.match_vehicle(2014, "Fiat", "500 Abarth")] == ["Fiat 500"]
      and [m["display"] for m in js.match_vehicle(2013, "Fiat", "500C")] == ["Fiat 500"]
      and parts(2015, "Fiat", "500L")["Alternator (spin-test at yard)"]["fits"] == "2014–2020"
      and parts(2015, "Fiat", "500L")["Headlights (clear, non-hazed)"]["fits"] == "2015–2015")
f12, f16 = parts(2012, "Fiat", "500", FWD), parts(2016, "Fiat", "500", FWD)
check("§21 Fiat 500: pump/fan 2012-19; A/C plain 2012, 'if equipped' 2016; list-parts ceiling safe on empty entries",
      MECH3 <= set(f12) and f12["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2012–2019"
      and f12["A/C Compressor (clutch spins free)"].get("trim_status") is None and f16["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed"
      and js._max_entry_calibrated_high(js.UNOBTANIUM_DB["fiat 500e"]) == 0)

k14, k18 = parts(2014, "Chevrolet", "Spark", FWD), parts(2018, "Chevrolet", "Spark", FWD)
check("§21 Spark: rows per generation (new 2016 break); A/C plain 2014, 'if equipped' 2018; lamps cut at the 2019 facelift; Spark EV matches nothing",
      MECH3 <= set(k14) and MECH3 <= set(k18) and k14["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2013–2015"
      and k18["Radiator Fan Assembly"]["fits"] == "2016–2022" and k14["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and k18["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed" and k18["Headlights (clear, non-hazed)"]["fits"] == "2016–2018"
      and js.match_vehicle(2015, "Chevrolet", "Spark EV") == [])

j12, j16 = parts(2012, "Nissan", "Juke", AWD), parts(2016, "Nissan", "Juke", FWD)
check("§21 Juke: mech 2011-17; AWD coupling gated; moonroof 'if equipped'; lamps cut at the 2015 facelift",
      MECH3 <= set(j12) and j12["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2011–2017"
      and j12["AWD Rear Differential / Coupling"]["trim_status"] == "vin" and "AWD Rear Differential / Coupling" not in j16
      and j16["Sunroof Glass + Motor"]["trim_status"] == "unconfirmed" and j12["Tail Lights (pair, uncracked)"]["fits"] == "2011–2014")

m97, m02, m08 = parts(1997, "Mercury", "Sable", FWD), parts(2002, "Mercury", "Sable", FWD), parts(2008, "Mercury", "Sable", AWD)
check("§21 Sable: mech per generation; A/C 'if equipped' 1997, plain 2002; AWD unit 2008-09 only; tails cut at the 2004 facelift",
      MECH3 <= set(m97) and MECH3 <= set(m02) and m97["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1996–1999"
      and m97["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed" and m02["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and m08["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin" and "AWD Rear Differential / Transfer Unit" not in m02
      and m02["Tail Lights (pair, uncracked)"]["fits"] == "2000–2003")

COUPE_D2 = {**SEDAN, "bodyClass": "Coupe"}
t98, t03s, t03c = parts(1998, "Dodge", "Stratus", FWD), parts(2003, "Dodge", "Stratus", SEDAN), parts(2003, "Dodge", "Stratus", COUPE_D2)
check("§21 Stratus: JA rows 1995-2000; JR rows sedan-gated (sedan decode confirms, coupe decode excludes, no decode 'if equipped'); lamps cut at 2003/2004",
      t98["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1995–2000" and t98["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed"
      and t03s["Fuel Pump Module (in-tank, test before listing)"]["trim_status"] == "vin" and t03s["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2001–2006"
      and "Fuel Pump Module (in-tank, test before listing)" not in t03c
      and parts(2003, "Dodge", "Stratus")["Fuel Pump Module (in-tank, test before listing)"]["trim_status"] == "unconfirmed"
      and t03s["Tail Lights (pair, uncracked)"]["fits"] == "2003–2003")

s05, s12 = parts(2005, "Ford", "Mustang", FWD), parts(2012, "Ford", "Mustang", FWD)
check("§21 Mustang S197: pump + A/C per generation; Shaker 'if equipped' 2005-09; no fan row; lamps cut at the 2013 facelift",
      s05["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2005–2005" and s12["A/C Compressor (clutch spins free)"]["fits"] == "2011–2014"
      and s05["Shaker 500/1000 Amp + Subwoofer"]["trim_status"] == "unconfirmed" and "Shaker 500/1000 Amp + Subwoofer" not in s12
      and "Radiator Fan Assembly" not in s05 and s12["Headlights (clear, non-hazed)"]["fits"] == "2010–2012")

VAN2 = {**FWD, "bodyClass": "Van"}
c11, c16, c20 = parts(2011, "Ford", "Transit Connect", VAN2), parts(2016, "Ford", "Transit Connect", VAN2), parts(2020, "Ford", "Transit Connect", VAN2)
check("§21 Transit Connect: pump/fan per generation; A/C plain 2011 and 2020, 'if equipped' 2016; lamps cut at the 2019 facelift",
      MECH3 <= set(c11) and MECH3 <= set(c16) and c11["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2010–2013"
      and c16["Radiator Fan Assembly"]["fits"] == "2014–2023" and c11["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and c16["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed" and c20["A/C Compressor (clutch spins free)"].get("trim_status") is None
      and c16["Headlights (clear pair)"]["fits"] == "2014–2018")

# §23 facelift follow-ups: FACELIFT_BREAKS years for further models (cited in PARTS_GAPS §23)
ex98, ex00 = parts(1998, "Ford", "Expedition"), parts(2000, "Ford", "Expedition")
check("§23.1 Expedition: headlights cut at the 1999 facelift; minivan/Odyssey keys present",
      ex98["Headlights (clear, non-hazed)"]["fits"] == "1997–1998" and ex00["Headlights (clear, non-hazed)"]["fits"] == "1999–2002"
      and js.FACELIFT_BREAKS["grand caravan"] == [1999, 2005, 2011] and js.FACELIFT_BREAKS["odyssey"] == [2002, 2008, 2014, 2021]
      and js.FACELIFT_BREAKS["town & country"] == [2005, 2011] and js.FACELIFT_BREAKS["expedition"] == [1999, 2015, 2022])

def _fits(y, mk, mo, name):
    return parts(y, mk, mo)[name]["fits"]
check("§23.2 Silverado/Sierra/Ram/BMW 3/Maxima: lamp rows cut at the cited facelifts; Ram tail-only 2007 not a cut",
      _fits(2002, "Chevrolet", "Silverado 1500", "Headlights (clear, non-hazed)") == "1999–2002"
      and _fits(2016, "Chevrolet", "Silverado 1500", "Headlights (clear, non-hazed)") == "2016–2018"
      and _fits(2003, "GMC", "Sierra 1500", "Headlights (clear, non-hazed)") == "2003–2006"
      and _fits(2006, "Dodge", "Ram 1500", "Headlights (clear, non-hazed)") == "2006–2008"
      and _fits(2003, "BMW", "325i", "OEM Headlight Assembly (E46 halogen/xenon, pair)") == "2002–2003"
      and _fits(1997, "Nissan", "Maxima", "Headlights (clear pair)") == "1997–1999"
      and _fits(2019, "Nissan", "Maxima", "OEM LED Headlights") == "2019–2024")

check("§23.3 Ranger/Traverse/Pathfinder: lamp rows cut at the cited facelifts; grille-only years are not cuts",
      _fits(1990, "Ford", "Ranger", "Headlights (clear, non-hazed)") == "1989–1992"
      and _fits(1995, "Ford", "Ranger", "Headlights (clear, non-hazed)") == "1993–1997"
      and _fits(2004, "Ford", "Ranger", "Headlights (clear, non-hazed)") == "2001–2005"
      and _fits(2020, "Chevrolet", "Traverse", "OEM LED Headlights") == "2018–2021"
      and js.FACELIFT_BREAKS["pathfinder"] == [2002, 2008, 2017] and "suburban" not in js.FACELIFT_BREAKS)

check("§23.4 TrailBlazer/Liberty/Pilot: lamp rows cut at the cited facelifts; Tahoe/Yukon left out",
      _fits(2004, "Chevrolet", "Trailblazer", "Headlights (clear, non-hazed)") == "2002–2005"
      and _fits(2007, "Chevrolet", "Trailblazer", "Headlights (clear, non-hazed)").startswith("2006–")
      and _fits(2003, "Jeep", "Liberty", "Headlights (clear, non-hazed)") == "2002–2004"
      and _fits(2006, "Jeep", "Liberty", "Headlights (clear, non-hazed)") == "2005–2007"
      and js.FACELIFT_BREAKS["pilot"] == [2006, 2012, 2019] and "tahoe" not in js.FACELIFT_BREAKS and "yukon" not in js.FACELIFT_BREAKS)

check("§23.5 Edge/Charger/Dakota/Grand Cherokee: Edge LED headlights cut at the 2019 facelift; tail-only Charger 2009 not a cut",
      _fits(2017, "Ford", "Edge", "OEM LED Headlights") == "2015–2018" and _fits(2020, "Ford", "Edge", "OEM LED Headlights") == "2019–2024"
      and js.FACELIFT_BREAKS["charger"] == [2015] and js.FACELIFT_BREAKS["dakota"] == [1991, 2008]
      and js.FACELIFT_BREAKS["grand cherokee"] == [1996, 2004, 2008, 2014, 2017])

# §22
n08, n06 = parts(2008, "Mercury", "Milan", AWD), parts(2006, "Mercury", "Milan", AWD)
check("§22 Milan: mech 2006-11; AWD unit 2007-11 only (AWD decode confirms 2008); lamps cut at the 2010 facelift",
      MECH3 <= set(n08) and n08["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2008–2009"
      and n08["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin" and "AWD Rear Differential / Transfer Unit" not in n06
      and n08["Tail Lights (pair, uncracked)"]["fits"] == "2006–2009")

b14, b19 = parts(2014, "Buick", "Encore", AWD), parts(2019, "Buick", "Encore", FWD)
check("§22 Encore: mech 2013-22; AWD coupling gated; lamps cut at the 2017 facelift; Encore GX has its own entry",
      MECH3 <= set(b14) and b14["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2013–2022"
      and b14["AWD Rear Differential / Coupling"]["trim_status"] == "vin" and "AWD Rear Differential / Coupling" not in b19
      and b14["Tail Lights (pair, uncracked)"]["fits"] == "2013–2016" and b19["Tail Lights (pair, uncracked)"]["fits"] == "2017–2022"
      and [m["display"] for m in js.match_vehicle(2021, "Buick", "Encore GX")] == ["Buick Encore GX"]
      and "Fuel Pump Module (in-tank, test before listing)" not in parts(2021, "Buick", "Encore GX"))

v12, v14 = parts(2012, "Chevrolet", "Captiva Sport", AWD), parts(2014, "Chevrolet", "Captiva Sport", AWD)
check("§22 Captiva Sport: mech 2012-15; AWD unit 2012 only; 'Captiva' listings route here",
      MECH3 <= set(v14) and v14["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2012–2015"
      and v12["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin" and "AWD Rear Differential / Transfer Unit" not in v14
      and [m["display"] for m in js.match_vehicle(2013, "Chevrolet", "Captiva")] == ["Chevrolet Captiva Sport"])

a94, a00 = parts(1994, "Buick", "Park Avenue", FWD), parts(2000, "Buick", "Park Avenue", FWD)
check("§22 Park Avenue: mech per generation (new 1997 break); sunroof gen 2 only; lamps cut at 1993/1995 and 2003/2005",
      MECH3 <= set(a94) and MECH3 <= set(a00) and a94["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1991–1996"
      and a00["Radiator Fan Assembly"]["fits"] == "1997–2005" and "Sunroof Glass + Motor" not in a94
      and a94["Tail Lights (pair, uncracked)"]["fits"] == "1993–1994" and a00["Tail Lights (pair, uncracked)"]["fits"] == "1997–2002")

x09, x12 = parts(2009, "Scion", "xB", FWD), parts(2012, "Scion", "xB", FWD)
check("§22 Scion xB 2nd gen: mech 2008-15; lamps cut at the 2011 facelift and 2013 update; no sunroof row",
      MECH3 <= set(x09) and x09["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2008–2015"
      and x09["Headlights (clear pair)"]["fits"] == "2008–2010" and x12["Tail Lights (pair, uncracked)"]["fits"] == "2011–2012"
      and "Sunroof Glass + Motor" not in x09)

y01, y04 = parts(2001, "Hyundai", "Sonata", FWD), parts(2004, "Hyundai", "Sonata", FWD)
check("§22 Sonata EF: mech 1999-2005 (A/C plain); sunroof 'if equipped'; lamps cut at the 2002 facelift; 2008 untouched",
      MECH3 <= set(y01) and y01["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "2001–2001"
      and y04["A/C Compressor (clutch spins free)"].get("trim_status") is None and y04["Sunroof Glass + Motor"]["trim_status"] == "unconfirmed"
      and "Fuel Pump Module (in-tank, test before listing)" not in parts(2008, "Hyundai", "Sonata", FWD))

i14, i18 = parts(2014, "Infiniti", "QX60", AWD), parts(2018, "Infiniti", "QX60", FWD)
check("§22 QX60: mech + standard moonroof 2013-20; AWD coupling gated; lamps cut at 2016 and 2019; 'JX' listings route here",
      MECH3 <= set(i14) and i14["Sunroof Glass + Motor"].get("trim_status") is None and i14["Sunroof Glass + Motor"]["fits"] == "2013–2020"
      and i14["AWD Rear Differential / Coupling"]["trim_status"] == "vin" and "AWD Rear Differential / Coupling" not in i18
      and i14["Headlights (clear, non-hazed)"]["fits"] == "2013–2015" and i18["Headlights (clear, non-hazed)"]["fits"] == "2016–2018"
      and [m["display"] for m in js.match_vehicle(2013, "Infiniti", "JX")] == ["Infiniti QX60"])

# §23.6 routing: Ram Van / Ram Wagon never match the pickup; Silverado /
# Sierra HD never take 1500-only rows; 1500s unchanged.
def _cards(y, mk, mo, dec=None):
    return [m["display"] for m in js.match_vehicle(y, mk, mo, vin_decode=dec)]
_PICKUP4 = {"trim": "", "series": "", "trimQuality": "empty", "bodyClass": "Pickup", "driveType": "4WD/4-Wheel Drive/4x4"}
_VAN = {"trim": "", "series": "", "trimQuality": "empty", "bodyClass": "Van", "driveType": "RWD/Rear-Wheel Drive"}
_PICKUP_ONLY = {"Tailgate (clean)", "Tow Mirrors (manual, pair)", "Power-Fold Tow Mirrors (pair)",
                "Uconnect 8.4 Touchscreen", "12\" Uconnect Touchscreen"}
_bad = []
for _y in range(1994, 2004):
    for _mo in ("Ram Van", "Ram Wagon", "Ram Van 1500", "Ram Van 2500", "Ram Van 3500", "Ram Wagon 3500", "B2500"):
        for _dec in (None, _PICKUP4, _VAN):
            _c = _cards(_y, "Dodge", _mo, _dec)
            _p = set(parts(_y, "Dodge", _mo, _dec))
            if any("Ram Truck" in c for c in _c) or _p & _PICKUP_ONLY or not any("Ram Van" in c for c in _c):
                _bad.append((_y, _mo, _c))
for _y in (2005, 2012):
    if any("Ram Truck" in c for c in _cards(_y, "Dodge", "Ram Van")):
        _bad.append((_y, "Ram Van", "suppressor"))
for _y in (2012, 2014):
    for _mk, _mo in (("Ram", "C/V"), ("Ram", "Cargo Van"), ("Ram", "Caravan")):
        if any("Ram Truck" in c for c in _cards(_y, _mk, _mo)):
            _bad.append((_y, _mo))
check("§23.6 Ram Van / Ram Wagon / B-van / Ram C/V never match the Ram pickup entry or its rows", not _bad, str(_bad[:5]))
_rv = js.UNOBTANIUM_DB["ram van 1998-2003"]["top_parts"]
check("§23.6 Ram Van rows: A/C and power-window rows option-flagged; no tailgate, engine, transmission or converter",
      all(q.get("option") for q in _rv if q["name"] in ("A/C Compressor (clutch spins free)", "Window Regulator + Motor (front)", "Power Window Master Switch"))
      and not any(re.search(r"tailgate|engine assembly|transmission\b|catalytic", q["name"], re.I) for q in _rv)
      and _fits(2000, "Dodge", "Ram Van", "Headlights (clear, non-hazed)") == "1998–2003"
      and _fits(1995, "Dodge", "Ram Wagon", "Headlights (clear, non-hazed)") == "1994–1997")

_HD_ONLY_1500 = {"Tow Mirrors (manual, pair)", "Power-Fold Tow Mirrors (pair)", "Power Fold Tow Mirrors (pair)",
                 "Power Retractable Running Boards", "OEM LED Headlights", "Multi-Flex Tailgate Steps", "MultiPro Tailgate Steps",
                 "Bose Amp + Speakers", "Denali Grille / Trim", "Tailgate (w/ camera)"}
_bad = []
for _y in range(1999, 2025):
    for _mk, _mo in (("Chevrolet", "Silverado 2500HD"), ("Chevrolet", "Silverado 2500"), ("Chevrolet", "Silverado 3500"),
                     ("Chevrolet", "Silverado 3500HD"), ("Chevrolet", "Silverado 1500HD"), ("GMC", "Sierra 2500HD"),
                     ("GMC", "Sierra 2500"), ("GMC", "Sierra 3500"), ("Chevrolet", "Silverado 2500HD Classic"),
                     ("GMC", "Sierra Classic 2500HD"), ("Chevrolet", "2500 Silverado Pickup")):
        for _dec in (None, _PICKUP4):
            _c = _cards(_y, _mk, _mo, _dec)
            _p = set(parts(_y, _mk, _mo, _dec))
            if len(_c) != 1 or "HD" not in _c[0] or _p & _HD_ONLY_1500:
                _bad.append((_y, _mo, _c, sorted(_p & _HD_ONLY_1500)))
check("§23.6 Silverado/Sierra 2500/3500/HD get only the HD entry, never 1500-only rows", not _bad, str(_bad[:5]))
check("§23.6 HD headlight windows follow the cited GM catalog numbers",
      _fits(2005, "Chevrolet", "Silverado 2500HD", "Headlights (clear, non-hazed)") == "2003–2006"
      and _fits(2002, "Chevrolet", "Silverado 2500HD", "Headlights (clear, non-hazed)") == "2001–2002"   # §44: cut at the 2003 facelift
      and _fits(2002, "GMC", "Sierra 2500HD", "Headlights (clear, non-hazed)") == "2001–2002"
      and _fits(2014, "Chevrolet", "Silverado 2500HD", "Headlights (clear, non-hazed)") == "2007–2014"
      and _fits(2007, "Chevrolet", "Silverado 2500HD Classic", "Headlights (clear, non-hazed)") == "2003–2007"
      and _fits(2016, "Chevrolet", "Silverado 2500HD", "Headlights (clear, non-hazed)") == "2016–2016"   # §44: no number, own year only
      and parts(2000, "Chevrolet", "Silverado 2500")["Headlights (clear, non-hazed)"]["trim_status"] == "unconfirmed")   # sealed beams on base trucks
check("§23.6 2007 Classic 1500 gets GMT800 rows (manual tow mirrors), not GMT900 power-fold mirrors",
      "Tow Mirrors (manual, pair)" in parts(2007, "Chevrolet", "Silverado 1500 Classic")
      and "Power-Fold Tow Mirrors (pair)" not in parts(2007, "Chevrolet", "Silverado 1500 Classic")
      and _fits(2007, "GMC", "Sierra Classic 1500", "Tailgate (straight)") == "2001–2007"
      and "Tailgate (straight)" not in parts(1999, "GMC", "Sierra Classic"))
_ld = {(2004, "Chevrolet", "Silverado 1500"): "Chevy Silverado (GMT800)", (2010, "GMC", "Sierra 1500"): "GMC Sierra (Silverado twin) (GMT900)",
       (2016, "Chevrolet", "Silverado"): "Chevy Silverado (K2XX)", (2021, "GMC", "Sierra"): "GMC Sierra (Silverado twin) (T1XX)",
       (2007, "Chevrolet", "Silverado 1500"): "Chevy Silverado (GMT900)"}
check("§23.6 1500s keep their own entry",
      all(_cards(*k) == [v] for k, v in _ld.items()) and "Power-Fold Tow Mirrors (pair)" in parts(2010, "Chevrolet", "Silverado 1500"),
      str({k: _cards(*k) for k in _ld}))

# §23.7 (2026-12-09, hub): Ram-make listings the bare "ram" keyword still sent
# to the pickup. ProMaster / ProMaster City get the generic rows only (power
# windows "if equipped"), Ram Dakota only its own entry, 1500 Classic the 4th
# gen rows; the C/V names PnP's VINs give reach the C/V entry.
_EVER = {p["name"] for p, _t in js._EVERGREEN_PARTS}
_VWIN = {"Window Regulator + Motor (front)", "Power Window Master Switch"}
_LAMPS44 = {r["name"] for r in js._GENERIC_LAMP_ROWS}   # §44: with windows of their own
_DASH51 = _VWIN | {"Gauge Cluster", "Climate Control Panel (works, knobs intact)"}   # §51: the carmakers' numbers cut their years
_bad = []
for _mo, (_lo, _hi), _disp in (("ProMaster 1500", (2014, 2021), "Ram ProMaster (van)"),
                               ("ProMaster 2500", (2014, 2021), "Ram ProMaster (van)"),
                               ("ProMaster 3500", (2014, 2021), "Ram ProMaster (van)"),
                               ("ProMaster", (2014, 2021), "Ram ProMaster (van)"),
                               ("ProMaster City", (2015, 2022), "Ram ProMaster City (compact van)")):
    for _y in range(2009, 2027):
        for _dec in (None, _VAN):
            _c = _cards(_y, "Ram", _mo, _dec)
            _p = parts(_y, "Ram", _mo, _dec)
            if any("Ram Truck" in c for c in _c) or set(_p) & _PICKUP_ONLY:
                _bad.append((_y, _mo, "pickup", _c))
            elif _lo <= _y <= _hi and (_c != [_disp] or set(_p) != _EVER | _LAMPS44
                                       or any(_p[n].get("trim_status") != "unconfirmed" for n in _VWIN)
                                       or any(_p[n].get("fits") != f"{_lo}–{_hi}" for n in set(_p) - _LAMPS44 - _DASH51)
                                       or any(not _lo <= int(_p[n]["fits"][:4]) <= _y <= int(_p[n]["fits"][-4:]) <= _hi for n in _DASH51)):
                _bad.append((_y, _mo, "rows", _c, sorted(_p)))
            elif not _lo <= _y <= _hi and _p:
                _bad.append((_y, _mo, "suppressor", sorted(_p)))
check("§23.7 Ram ProMaster / ProMaster City: generic rows in their cited years (windows 'if equipped'), nothing outside, never pickup rows",
      not _bad, str(_bad[:4]))
_dk = parts(2011, "Ram", "Dakota", _PICKUP4)
check("§23.7 Ram Dakota (2011) takes only the Dakota entry; Dodge Dakota unchanged",
      _cards(2011, "Ram", "Dakota") == ["Dodge Dakota"] and not set(_dk) & _PICKUP_ONLY and "Tailgate (straight)" in _dk
      and set(parts(2011, "Dodge", "Dakota", _PICKUP4)) == set(_dk) and _cards(2005, "Dodge", "Dakota") == ["Dodge Dakota"],
      str((_cards(2011, "Ram", "Dakota"), sorted(_dk))))
_bad = []
for _y in range(2019, 2025):
    for _mk, _mo in (("Ram", "1500 Classic"), ("Ram", "1500 CLASSIC"), ("Ram", "Classic"), ("Dodge", "Ram 1500 Classic")):
        _p = parts(_y, _mk, _mo, _PICKUP4)
        if (_cards(_y, _mk, _mo) != ["Ram 1500 Classic (4th gen carry-over)"] or "12\" Uconnect Touchscreen" in _p
                or "Tailgate (clean)" not in _p or _p["Uconnect 8.4 Touchscreen"].get("trim_status") != "unconfirmed"):
            _bad.append((_y, _mo, _cards(_y, _mk, _mo), sorted(_p)))
check("§23.7 Ram 1500 Classic 2019-24 gets the 4th gen rows (Uconnect 8.4 'if equipped'), never the 5th gen's 12\" screen",
      not _bad, str(_bad[:3]))
check("§23.7 Ram 1500 (5th gen) and 4th gen 1500 keep their entries",
      "12\" Uconnect Touchscreen" in parts(2020, "Ram", "1500", _PICKUP4) and _cards(2020, "Ram", "1500") == ["Ram / Dodge Ram Truck (5th gen)"]
      and _cards(2015, "Ram", "1500") == ["Ram / Dodge Ram Truck (4th gen)"] and _cards(2011, "Dodge", "Ram 1500") == ["Ram / Dodge Ram Truck (4th gen)"],
      str((_cards(2020, "Ram", "1500"), _cards(2015, "Ram", "1500"), _cards(2011, "Dodge", "Ram 1500"))))
check("§23.7 PnP C/V names reach the C/V entry (Dodge 'Ram C/V' 2012, Ram 'C/V' 2013), not the pickup",
      _cards(2012, "Dodge", "Ram C/V") == ["Ram C/V (cargo Grand Caravan)"] and _cards(2013, "Ram", "C/V") == ["Ram C/V (cargo Grand Caravan)"]
      and not set(parts(2012, "Dodge", "Ram C/V")) & _PICKUP_ONLY,
      str((_cards(2012, "Dodge", "Ram C/V"), _cards(2013, "Ram", "C/V"))))
o94, o99 = parts(1994, "Ford", "Escort", FWD), parts(1999, "Ford", "Escort", SEDAN)
check("§22 Escort: rows per generation (new 1997 break); A/C 'if equipped'; sunroof gen 2 only; tails cut at the 1999 update",
      MECH3 <= set(o94) and MECH3 <= set(o99) and o94["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1991–1996"
      and o99["A/C Compressor (clutch spins free)"]["trim_status"] == "unconfirmed" and "Sunroof Glass + Motor" not in o99
      and o99["Tail Lights (pair, uncracked)"]["fits"] == "1999–2002")
check("§22 ZX2: 'ZX2' and 'Escort ZX2' listings get the ZX2 entry (mech + moonroof + evergreens), its own lamps (§44), not the sedan's 1999–2002",
      [m["display"] for m in js.match_vehicle(2001, "Ford", "ZX2")] == ["Ford Escort ZX2"]
      and [m["display"] for m in js.match_vehicle(2002, "Ford", "Escort ZX2")] == ["Ford Escort ZX2"]
      and parts(2001, "Ford", "ZX2")["Fuel Pump Module (in-tank, test before listing)"]["fits"] == "1998–2003"
      and "Alternator (spin-test at yard)" in parts(2001, "Ford", "ZX2") and parts(2001, "Ford", "ZX2")["Tail Lights (pair, uncracked)"]["fits"] == "1998–2002")

# §22.10 hybrid gate
_G = js._HYBRID_GAS_ONLY_ROWS
check("§22.10 Camry Hybrid and Fusion Hybrid never get the alternator/starter/belt A/C rows; gas twins keep them",
      not (_G & set(parts(2010, "Toyota", "Camry Hybrid"))) and not (_G & set(parts(2012, "Ford", "Fusion Hybrid")))
      and (_G - {"A/C Compressor (clutch spins free, match part #)"}) <= set(parts(2010, "Toyota", "Camry", FWD)) and {"Alternator (spin-test at yard)", "Starter (verify part number)"} <= set(parts(2012, "Ford", "Fusion")))
check("§22.10 a VIN decode naming Hybrid in the series also drops them",
      not (_G & set(parts(2010, "Toyota", "Camry", {**FWD, "series": "Hybrid"}))))
check("§22.10 other rows on hybrids are kept (lamps, pump)", "Fuel Pump Module (in-tank, test before listing)" in parts(2010, "Toyota", "Camry Hybrid"))

check("§22.10 cited exception: Civic Hybrid keeps the (backup) starter, not the alternator or belt A/C",
      "Starter (verify part number)" in parts(2008, "Honda", "Civic Hybrid")
      and not ({"Alternator (spin-test at yard)", "A/C Compressor (clutch spins free)"} & set(parts(2008, "Honda", "Civic Hybrid"))))

# §24 federal-mandate sensor rows (FMVSS 126 ESC from MY2013, FMVSS 111 camera from MY2020)
_ABS, _CAM = "ABS / ESC Pump + Module (match part #)", "Backup Camera (match part #)"
check("§24 ABS/ESC row on MY2013+ light vehicles only", _ABS in parts(2015, "Ford", "Fusion") and _ABS not in parts(2012, "Ford", "Fusion"))
check("§24 backup camera row from MY2020 only", _CAM in parts(2021, "Toyota", "Camry") and _CAM not in parts(2019, "Toyota", "Camry"))
check("§24 heavy-duty entries (GVWR can exceed 10,000 lb) get neither",
      not ({_ABS, _CAM} & set(parts(2021, "Ford", "F-350"))) and not ({_ABS, _CAM} & set(parts(2021, "Chevrolet", "Express"))))
_mand_cross = [(k, q["name"], q.get("yr_min")) for k, e in js.UNOBTANIUM_DB.items() for q in e["top_parts"]
               if q["name"] in (_ABS, _CAM) and q.get("yr_min", 0) < (2013 if q["name"] == _ABS else 2020)]
check("§24 no mandate row starts before its mandate year", not _mand_cross, str(_mand_cross[:5]))
check("§24 mandate rows count as generic for coverage", __import__("mine_coverage_gaps").is_generic_only({_ABS, _CAM}))

_R, _C, _B = js._ADAS_R["name"], js._ADAS_C["name"], js._ADAS_B["name"]
def _st(y, mk, md, name):
    return next((q.get("trim_status") for m in js.match_vehicle(y, mk, md) for q in m["top_parts"] if q["name"] == name), "absent")
check("§24.2 every ADAS row name carries the calibration note",
      all("match part #; needs calibration after install" in n for n in (_R, _C, _B)))
check("§24.2 cited standard cells are confirmed (Corolla 2017 TSS-P, CR-V 2020, Fusion 2019 BLIS)",
      _st(2017, "Toyota", "Corolla", _R) is None and _st(2020, "Honda", "CR-V", _C) is None and _st(2019, "Ford", "Fusion", _B) is None)
check("§24.2 optional cells ship 'if equipped' (Fusion 2015 radar, Camry 2021, CR-V 2018)",
      _st(2015, "Ford", "Fusion", _R) == "unconfirmed" and _st(2021, "Toyota", "Camry", _R) == "unconfirmed" and _st(2018, "Honda", "CR-V", _R) == "unconfirmed")
check("§24.2 no ADAS row before its cited first year (Corolla 2016, Fusion 2012, Altima 2015 blind spot)",
      _st(2016, "Toyota", "Corolla", _R) == "absent" and _st(2012, "Ford", "Fusion", _R) == "absent" and _st(2015, "Nissan", "Altima", "Blind Spot Radar Module") == "absent")
check("§24.2 existing Hyundai/Nissan radar rows now 'if equipped'",
      _st(2017, "Hyundai", "Elantra", "Smart Cruise Radar Module") == "unconfirmed" and _st(2017, "Nissan", "Altima", "Blind Spot Radar Module") == "unconfirmed")
check("§24.2 a windshield-camera row doesn't block the 2020+ backup camera", _CAM in parts(2021, "Toyota", "Camry"))

# §25 truck generation audit (Xterra, Ranger, Cherokee, Tacoma): no matched
# row's "fits" leaves the car's own MODEL_GENERATIONS window.
_GEN25 = {("Nissan", "Xterra"): ((2000, 2004), (2005, 2015)),
          ("Ford", "Ranger"): ((1983, 1992), (1993, 1997), (1998, 2011), (2019, 2023)),
          ("Jeep", "Cherokee"): ((1984, 2001), (2014, 2023)),
          ("Toyota", "Tacoma"): ((1995, 2004), (2005, 2015), (2016, 2023))}
# MODEL_GENERATIONS goes further back (Cherokee 1974-83) and on (Tacoma 2024).
_MG = dict(((mk, md), w) for mk, md, w in js.MODEL_GENERATIONS)
check("§25 truck windows are in MODEL_GENERATIONS and match the Tacoma split entries",
      all(set(w) <= set(_MG[k]) for k, w in _GEN25.items())
      and tuple(sorted(e["year_range"] for k, e in js.UNOBTANIUM_DB.items() if k.startswith("tacoma "))) == _GEN25[("Toyota", "Tacoma")],
      str({k: _MG[k] for k in _GEN25}))
_bad25 = []
for (mk, md), wins in _GEN25.items():
    for y in range(wins[0][0], 2026):
        win = next((w for w in wins if w[0] <= y <= w[1]), None)
        for name, q in dated(parts(y, mk, md)).items():
            a, b = map(int, q["fits"].split("–"))
            if win is None or a < win[0] or b > win[1]:
                _bad25.append((y, md, name, q["fits"]))
check("§25 no Xterra/Ranger/Cherokee/Tacoma row leaves its generation (incl. 2024 new gens, Ranger 2012-18)",
      not _bad25, str(_bad25[:6]))
_x08 = parts(2008, "Nissan", "Xterra")
check("§25.1 Xterra 2nd gen rows",
      {"Tail Lights (pair, uncracked)", "OEM Roof Rack (tube-style)", "Rear Diff Locker Switch",
       "Center Console (lid intact)", "Side Steps / Rock Rails (pair, match part #)"} <= set(_x08)
      and _x08["Tail Lights (pair, uncracked)"]["fits"] == "2005–2015", str(sorted(_x08)))
# 1st gen: only the years each cited number covers (PARTS_GAPS §25.1)
_RACK, _TL1, _ST, _CON = ("OEM Roof Rack (tube-style)", "Tail Lights (pair, uncracked, match part #)",
                          "Side Steps / Rock Rails (pair, match part #)", "Center Console (lid intact)")
_X1 = {2000: {_RACK: "2000–2004", _CON: "2000–2002"},
       2001: {_RACK: "2000–2004", _CON: "2000–2002", _TL1: "2001–2004", _ST: "2001–2004"},
       2002: {_RACK: "2000–2004", _CON: "2000–2002", _TL1: "2001–2004", _ST: "2001–2004"},
       2003: {_RACK: "2000–2004", _TL1: "2001–2004", _ST: "2001–2004"},
       2004: {_RACK: "2000–2004", _TL1: "2001–2004", _ST: "2001–2004"}}
_x1bad = {y: {n: q["fits"] for n, q in dated(parts(y, "Nissan", "Xterra")).items()} for y in _X1}
# §27 added catalog-number rows to both generations; the §25.1 rows and
# windows are unchanged, and the exact per-year row set is asserted below.
_X27_1 = {"Fuel Pump Module (in-tank, test before listing)": "2000–2004", "A/C Compressor (clutch spins free, match part #)": "2000–2004",
          "Side Mirrors (pair, match part #)": "2000–2004", "Window Regulator + Motor (front)": "2000–2004",
          "Power Window Master Switch": "2000–2004"}
_HL27, _RF27 = "Headlights (pair, clear, match part #)", "Rockford Fosgate Amp + Subwoofer"
_X1_27 = {y: {**_X1[y], **({"Tail Lights (pair, uncracked)": "2000–2000"} if y == 2000 else {}), **_X27_1,   # §44: the 2001 number starts later
               _HL27: "2000–2001" if y <= 2001 else "2002–2004", **({_RF27: "2003–2004"} if y >= 2003 else {})} for y in _X1}
check("§25.1 1st gen Xterra years get exactly their cited rows (no diff-lock switch); §27 rows added, §25 rows unchanged",
      all(_x1bad[y] == _X1_27[y] for y in _X1), str(_x1bad))
_x00, _x03, _x05, _x06, _x09 = (parts(y, "Nissan", "Xterra") for y in (2000, 2003, 2005, 2006, 2009))
check("§27 Xterra 1st gen: power-window rows and Rockford Fosgate are 'if equipped'; pump, A/C and mirrors are plain; no alternator, starter, throttle body or fan row that names years",
      all(_x03[n]["trim_status"] == "unconfirmed" for n in ("Window Regulator + Motor (front)", "Power Window Master Switch", _RF27))
      and all("trim_status" not in _x00[n] for n in ("Fuel Pump Module (in-tank, test before listing)", "A/C Compressor (clutch spins free, match part #)", "Side Mirrors (pair, match part #)"))
      and not any(t in n for n in set(dated(_x03)) | set(dated(_x09)) for t in ("Alternator", "Starter", "Throttle", "Radiator Fan")))
check("§27 Xterra 2nd gen: pump, A/C, mirrors 2005-15 by Nissan numbers; headlights only 2007-15; power windows 'if equipped' to 2007, plain from 2008; no switch row for 2005",
      _x09["Fuel Pump Module (in-tank, match part #)"]["fits"] == "2005–2015" and _x09["A/C Compressor (clutch spins free, match part #)"]["fits"] == "2005–2015"
      and _x09["Side Mirrors (pair, match part #)"]["fits"] == "2005–2015" and _x09[_HL27]["fits"] == "2007–2015" and _HL27 not in _x05 and _HL27 not in _x06
      and _x05["Window Regulator + Motor (front)"]["trim_status"] == "unconfirmed" and "Power Window Master Switch" not in dated(_x05)
      and _x06["Power Window Master Switch"]["fits"] == "2006–2007" and "trim_status" not in _x09["Window Regulator + Motor (front)"]
      and _x09["Power Window Master Switch"]["fits"] == "2008–2015" and _RF27 not in _x09)
check("§27 Xterra: the new rows sit below the roof rack, which every Xterra of 2001-08 had (§40: an option in 2000 and from 2009)",
      [max(m["max_value"] for m in js.match_vehicle(y, "Nissan", "Xterra")) for y in (2000, 2003, 2005, 2009, 2014)] == [110, 265, 265, 110, 110])
check("§25.1 1st gen bands are the pre-split anchors",
      [(q["low"], q["high"]) for q in js.UNOBTANIUM_DB["xterra"]["top_parts"] if q.get("yr_max") == 2004 and q["name"] == _RACK] == [(150, 350)])
check("§25.1 diff-lock switch keeps its trim gate", _x08["Rear Diff Locker Switch"].get("trim_status") == "unconfirmed")
check("§25.2 2024 Tacoma (4th gen) gets no 3rd-gen rows", not parts(2024, "Toyota", "Tacoma"))
check("§25.2 2023 Tacoma keeps its 3rd-gen rows", "TRD Pro Grille" in parts(2023, "Toyota", "Tacoma"))
check("§25.3 Ranger 1998-2011 pieces say fits 1998-2011; 2024 Ranger (P703) gets none",
      parts(2005, "Ford", "Ranger")["Tailgate (clean)"]["fits"] == "1998–2011" and not parts(2024, "Ford", "Ranger"))
check("§25.4 Cherokee KL rows end at 2023 (lamps cut at the 2019 facelift, §46)",
      parts(2016, "Jeep", "Cherokee")["Tail Lights (pair, uncracked)"]["fits"] == "2014–2018"
      and parts(2020, "Jeep", "Cherokee")["Tail Lights (pair, uncracked)"]["fits"] == "2019–2023")

# §26 (PARTS_GAPS §26): mechanical rows only where a catalog part number
# lists the window; "match part #" where two or more numbers share it.
_PUMP, _PUMP_PN = "Fuel Pump Module (in-tank, test before listing)", "Fuel Pump Module (in-tank, match part #)"
_AC, _AC_PN = "A/C Compressor (clutch spins free)", "A/C Compressor (clutch spins free, match part #)"
_SUN, _FAN = "Sunroof Glass + Motor", "Radiator Fan Assembly"

s02, s04, s06, s07, s09, s11 = (parts(y, "Volvo", "S40", FWD) for y in (2002, 2004, 2006, 2007, 2009, 2011))
check("§26.1 Volvo S40: 2004 stands alone (both generations sold as 2004); no new rows on 2000-04; no row crosses 2004/2005",
      all(q["fits"] == "2004–2004" for q in s04.values()) and not ({_PUMP, _PUMP_PN, _AC, _SUN} & (set(s02) | set(s04)))
      and all(int(q["fits"][-4:]) <= 2003 for q in s02.values()) and all(int(q["fits"][:4]) >= 2005 for q in s06.values()), str(s04))
check("§26.1 Volvo S40 2nd gen: A/C 2005-11 (one Volvo number), pump 'match part #', no fan row",
      s06[_AC]["fits"] == "2005–2011" and s11[_PUMP_PN]["fits"] == "2005–2011" and _PUMP not in s06 and _FAN not in s06)
check("§26.1 Volvo S40: AWD coupling 2005-10 only, gated (AWD decode confirms, FWD excludes); sunroof 'if equipped' 2006, standard 2009, 'if equipped' 2011",
      parts(2008, "Volvo", "S40", AWD)["AWD Rear Differential / Coupling"]["trim_status"] == "vin"
      and "AWD Rear Differential / Coupling" not in s06 and "AWD Rear Differential / Coupling" not in parts(2011, "Volvo", "S40", AWD)
      and s06[_SUN]["trim_status"] == "unconfirmed" and "trim_status" not in s09[_SUN] and s11[_SUN]["trim_status"] == "unconfirmed")
check("§26.1 Volvo S40: lamps cut at the 2001 and 2008 facelifts; mirror row cut at the 2007 part-number change; other rows not",
      parts(2000, "Volvo", "S40")["Headlights (clear, non-hazed)"]["fits"] == "2000–2000" and s02["Tail Lights (pair, uncracked)"]["fits"] == "2001–2003"
      and s06["Headlights (clear, non-hazed)"]["fits"] == "2005–2007" and s09["Tail Lights (pair, uncracked)"]["fits"] == "2008–2011"
      and s06["Side Mirrors (power, pair)"]["fits"] == "2005–2006" and s07["Side Mirrors (power, pair)"]["fits"] == "2007–2011"
      and s07["Gauge Cluster"]["fits"] == "2005–2011")

_sl95, _sl96, _sl97, _sl99, _sl01 = (parts(y, "Saturn", "SL2") for y in (1995, 1996, 1997, 1999, 2001))
check("§26.2 Saturn SL: pump rows follow the GM numbers (1991-96, 1997, 1998-2002) and the sedan generations (1996, 2000)",
      [_sl95[_PUMP]["fits"], _sl96[_PUMP]["fits"], _sl97[_PUMP]["fits"], _sl99[_PUMP]["fits"], _sl01[_PUMP]["fits"]]
      == ["1991–1995", "1996–1996", "1997–1997", "1998–1999", "2000–2002"]
      and _sl99["Headlights (clear, non-hazed)"]["fits"] == "1996–1999" and _AC not in _sl99 and _FAN not in _sl99)
check("§26.2 Saturn S-Series: power-window and power-mirror rows are 'if equipped'",
      all(_sl99[n]["trim_status"] == "unconfirmed" for n in ("Window Regulator + Motor (front)", "Power Window Master Switch", "Side Mirrors (power, pair)")))
check("§26.2 Saturn SC / SW / S-Series listings get their own entries: pump + evergreens, their own lamps (§44); SL listings stay on the SL",
      _cards(1998, "Saturn", "SC2") == ["Saturn SC (coupe)"] and _cards(1994, "Saturn", "SC") == ["Saturn SC (coupe)"]
      and _cards(1997, "Saturn", "SW1") == ["Saturn SW (wagon)"] and _cards(2000, "Saturn", "S-Series") == ["Saturn S-Series"]
      and _cards(1999, "Saturn", "SL1") == ["Saturn SL"] and _cards(1999, "Saturn", "SL") == ["Saturn SL"]
      and parts(1998, "Saturn", "SC2")[_PUMP]["fits"] == "1998–2000" and parts(2001, "Saturn", "SC1")[_PUMP]["fits"] == "2001–2002"
      and parts(1997, "Saturn", "SW2")[_PUMP]["fits"] == "1997–1997" and parts(2000, "Saturn", "S-Series")[_PUMP]["fits"] == "2000–2000"
      and parts(1998, "Saturn", "SC2")["Headlights (clear, non-hazed)"]["fits"] == "1997–1999"     # GM 21111170
      and parts(1998, "Saturn", "S-Series")["Headlights (clear, non-hazed)"]["fits"] == "1998–1998"   # coupe or sedan: the name does not say
      and not any("Mirror" in n for n in parts(1998, "Saturn", "SC2"))
      and not _cards(2002, "Saturn", "SW2") and _cards(2008, "Saturn", "Sky") == [])

x16, x19, x22 = parts(2016, "Chevrolet", "Trax", AWD), parts(2019, "Chevrolet", "Trax", FWD), parts(2022, "Chevrolet", "Trax", FWD)
check("§26.3 Trax: pump 'match part #' 2015-22; A/C 2015-21 only (the cited GM number); no fan row",
      x16[_PUMP_PN]["fits"] == "2015–2022" and x16[_AC]["fits"] == "2015–2021" and _AC not in x22 and _PUMP_PN in x22 and _FAN not in x16)
check("§26.3 Trax: AWD coupling gated (AWD decode confirms, FWD excludes); lamps cut at the 2017 facelift; 2024 Trax (2nd gen) gets no card",
      x16["AWD Rear Differential / Coupling"]["trim_status"] == "vin" and "AWD Rear Differential / Coupling" not in x19
      and x16["Headlights (clear, non-hazed)"]["fits"] == "2015–2016" and x19["Tail Lights (pair, uncracked)"]["fits"] == "2017–2022"
      and not parts(2024, "Chevrolet", "Trax"))

o12s, o12h, o12, o14, o18 = parts(2012, "Chevrolet", "Sonic", SEDAN), parts(2012, "Chevrolet", "Sonic", HATCH), parts(2012, "Chevrolet", "Sonic"), parts(2014, "Chevrolet", "Sonic", SEDAN), parts(2018, "Chevrolet", "Sonic", SEDAN)
check("§26.4 Sonic 2012: pump 2012-16 (GM 13507609); no A/C row for 2012; tail lamps by body (sedan decode confirms sedan, excludes hatch; no decode 'if equipped')",
      o12s[_PUMP]["fits"] == "2012–2016" and _AC_PN not in o12s and _AC not in o12s
      and o12s["Sedan Tail Lights (pair, uncracked)"]["trim_status"] == "vin" and "Hatchback Tail Lights (pair, uncracked)" not in o12s
      and o12h["Hatchback Tail Lights (pair, uncracked)"]["trim_status"] == "vin" and "Sedan Tail Lights (pair, uncracked)" not in o12h
      and o12["Sedan Tail Lights (pair, uncracked)"]["trim_status"] == "unconfirmed" and o12h["Hatchback Tail Lights (pair, uncracked)"]["fits"] == "2012–2016")
check("§26.4 Sonic: A/C 'match part #' plain 2013-15, 'if equipped' 2016-20; no pump or body tail lamps after 2016; sunroof 'if equipped' 2012-15; headlights cut at the 2017 facelift",
      "trim_status" not in o14[_AC_PN] and o14[_AC_PN]["fits"] == "2013–2015" and o18[_AC_PN]["trim_status"] == "unconfirmed"
      and _PUMP not in o18 and "Sedan Tail Lights (pair, uncracked)" not in o18
      and o14[_SUN]["trim_status"] == "unconfirmed" and _SUN not in o18
      and o14["Headlights (clear, non-hazed)"]["fits"] == "2012–2016" and o18["Headlights (clear, non-hazed)"]["fits"] == "2017–2020" and _FAN not in o14)

r04, r06 = parts(2004, "Ford", "Freestar", FWD), parts(2006, "Ford", "Freestar", FWD)
check("§26.5 Freestar: A/C 2004-07 (Ford 4F2Z-19703-AB); pump 2004-05 only (the cited number); sliding-door motor 'if equipped'; no fan or AWD row",
      r04[_AC]["fits"] == "2004–2007" and r04[_PUMP]["fits"] == "2004–2005" and _PUMP not in r06 and _AC in r06
      and r06["Power Sliding Door Motor"]["trim_status"] == "unconfirmed" and _FAN not in r04
      and not any("AWD" in n for n in parts(2005, "Ford", "Freestar", AWD)))

y05, y07, y07f = parts(2005, "Ford", "Freestyle", AWD), parts(2007, "Ford", "Freestyle", AWD), parts(2007, "Ford", "Freestyle", FWD)
check("§26.6 Freestyle: A/C 2005-07 (Ford 5F9Z-19V703-DA); pump 2005 only (the cited number); AWD unit gated; sunroof 'if equipped'; no fan row",
      y05[_AC]["fits"] == "2005–2007" and y05[_PUMP]["fits"] == "2005–2005" and _PUMP not in y07
      and y07["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin" and "AWD Rear Differential / Transfer Unit" not in y07f
      and y07[_SUN]["trim_status"] == "unconfirmed" and _FAN not in y05)

m00, m14, m15, m18, m22, g18, g22 = (parts(2000, "Mitsubishi", "Mirage"), parts(2014, "Mitsubishi", "Mirage", HATCH), parts(2015, "Mitsubishi", "Mirage", HATCH),
                                     parts(2018, "Mitsubishi", "Mirage", HATCH), parts(2022, "Mitsubishi", "Mirage", HATCH),
                                     parts(2018, "Mitsubishi", "Mirage G4", SEDAN), parts(2022, "Mitsubishi", "Mirage G4", SEDAN))
check("§26.7 Mirage: 1997-2002 car keeps its own window and gets no new rows; no card for the no-sale years 2003-13 and 2016",
      all(q["fits"] == "1997–2002" for q in m00.values()) and not ({_PUMP, _AC} & set(m00))
      and not parts(2008, "Mitsubishi", "Mirage") and not parts(2016, "Mitsubishi", "Mirage") and not parts(2016, "Mitsubishi", "Mirage G4"))
check("§26.7 Mirage hatch: pump 2014-15 / 2017-24, A/C plain 2014, 'if equipped' 2015 and 2017-19, none after 2019; no row crosses the MY2016 gap; lamps cut at 2017 and 2021",
      m15[_PUMP]["fits"] == "2014–2015" and m18[_PUMP]["fits"] == "2017–2024" and "trim_status" not in m14[_AC]
      and m15[_AC]["trim_status"] == "unconfirmed" and m18[_AC]["fits"] == "2017–2019" and _AC not in m22
      and all(int(q["fits"][-4:]) <= 2015 for q in m15.values()) and all(int(q["fits"][:4]) >= 2017 for q in m18.values())
      and m18["Headlights (clear, non-hazed)"]["fits"] == "2017–2020" and m22["Tail Lights (pair, uncracked)"]["fits"] == "2021–2024" and _FAN not in m18)
check("§26.7 Mirage G4 (sedan) has its own entry from 2017: own lamp windows, pump 2017-24, A/C 'if equipped' 2017-19",
      _cards(2018, "Mitsubishi", "Mirage G4") == ["Mitsubishi Mirage G4"] and _cards(2018, "Mitsubishi", "Mirage") == ["Mitsubishi Mirage"]
      and g18[_PUMP]["fits"] == "2017–2024" and g18[_AC]["trim_status"] == "unconfirmed" and _AC not in g22
      and g18["Tail Lights (pair, uncracked)"]["fits"] == "2017–2020" and g22["Tail Lights (pair, uncracked)"]["fits"] == "2021–2024")

u97, u00, u01, u03, u03f, u05 = (parts(1997, "Chevrolet", "Venture", FWD), parts(2000, "Chevrolet", "Venture", FWD), parts(2001, "Chevrolet", "Venture", FWD),
                                 parts(2003, "Chevrolet", "Venture", AWD), parts(2003, "Chevrolet", "Venture", FWD), parts(2005, "Chevrolet", "Venture", AWD))
check("§26.8 Venture: A/C 'if equipped' 1997-99, plain 2000, 'match part #' 2001-05 (two GM numbers); pump only 1998-2000 and 2004-05 (the cited numbers)",
      u97[_AC]["trim_status"] == "unconfirmed" and u97[_AC]["fits"] == "1997–1999" and "trim_status" not in u00[_AC] and u01[_AC_PN]["fits"] == "2001–2005" and _AC not in u01
      and _PUMP not in u97 and u00[_PUMP]["fits"] == "1998–2000" and _PUMP not in u01 and _PUMP not in u03 and u05[_PUMP]["fits"] == "2004–2005" and _FAN not in u00)
check("§26.8 Venture: Versatrak AWD unit 2002-04 only, gated; sliding-door motor 'if equipped'; lamps cut at the 2001 facelift",
      u03["AWD Rear Differential / Transfer Unit"]["trim_status"] == "vin" and "AWD Rear Differential / Transfer Unit" not in u03f
      and "AWD Rear Differential / Transfer Unit" not in u01 and "AWD Rear Differential / Transfer Unit" not in u05
      and u00["Power Sliding Door Motor"]["trim_status"] == "unconfirmed"
      and u00["Headlights (clear, non-hazed)"]["fits"] == "1997–2000" and u03["Headlights (clear, non-hazed)"]["fits"] == "2001–2005")

_pnb = [(k, p["name"], a, b) for k, e in js.UNOBTANIUM_DB.items() for p in e["top_parts"]
        for (bk, tok), ys in js.PART_NUMBER_BREAKS.items() if _re.sub(r" \d{4}-\d{4}$", "", k) == bk and tok in p["name"].lower()
        for a, b in [(max(e["year_range"][0], p.get("yr_min", e["year_range"][0])), min(e["year_range"][1], p.get("yr_max", e["year_range"][1])))]
        if any(a < y <= b for y in ys)]
check("§26 no row crosses a PART_NUMBER_BREAKS year; every key names a real entry",
      not _pnb and all(any(_re.sub(r" \d{4}-\d{4}$", "", k) == bk for k in js.UNOBTANIUM_DB) for bk, _t in js.PART_NUMBER_BREAKS), str(_pnb[:5]))
check("§26 no radiator-fan row was added in this block",
      not any(p["name"] == _FAN for k in ("volvo s40", "saturn sl", "saturn sc", "saturn sw", "saturn s-series", "trax", "sonic", "freestar", "freestyle", "mirage 2014-2024", "mirage g4", "venture",) for p in js.UNOBTANIUM_DB[k]["top_parts"]))

# §28 (PARTS_GAPS §28): the §13-22 pump and A/C windows cut where the
# oem-raw catalog numbers change. Narrowing only: every year that had the
# row still has it, with the same band, cost and gate.
_PUMP, _AC = "Fuel Pump Module (in-tank, test before listing)", "A/C Compressor (clutch spins free)"
check("§28 LeSabre: pump 2000-03 / 2004-05 (GM 19369904 / 19369903); A/C 1992-95 / 1996-99 (89018865); 1992-99 pump unchanged (not clear)",
      parts(2002, "Buick", "LeSabre", FWD)[_PUMP]["fits"] == "2000–2003" and parts(2005, "Buick", "LeSabre", FWD)[_PUMP]["fits"] == "2004–2005"
      and parts(1994, "Buick", "LeSabre", FWD)[_AC]["fits"] == "1992–1995" and parts(1998, "Buick", "LeSabre", FWD)[_AC]["fits"] == "1996–1999"
      and parts(1997, "Buick", "LeSabre", FWD)[_PUMP]["fits"] == "1992–1999")
check("§28 LaCrosse: pump 2005-06 / 2007 / 2008 (both numbers) / 2009; A/C 2010-11 / 2012-16; 2010-16 pump unchanged (not clear)",
      [parts(y, "Buick", "LaCrosse", FWD)[_PUMP]["fits"] for y in (2005, 2007, 2008, 2009, 2013)] == ["2005–2006", "2007–2007", "2008–2008", "2009–2009", "2010–2016"]
      and parts(2011, "Buick", "LaCrosse", FWD)[_AC]["fits"] == "2010–2011" and parts(2014, "Buick", "LaCrosse", FWD)[_AC]["fits"] == "2012–2016")
check("§28 Savana: A/C (option) 1996-99 / 2000-02 / 2003-07 / 2008-09 / 2010-16 / 2017-24; pump 2003 / 2004-16 / 2017-24",
      [parts(y, "GMC", "Savana", FWD)[_AC]["fits"] for y in (1998, 2001, 2005, 2009, 2012, 2020)]
      == ["1996–1999", "2000–2002", "2003–2007", "2008–2009", "2010–2016", "2017–2024"]
      and all(parts(y, "GMC", "Savana", FWD)[_AC]["trim_status"] == "unconfirmed" for y in (1998, 2020))
      and [parts(y, "GMC", "Savana", FWD)[_PUMP]["fits"] for y in (2003, 2010, 2020)] == ["2003–2003", "2004–2016", "2017–2024"])
check("§28 Kia/Hyundai/Nissan production-year labels: both candidate years cut (Sportage pump 2014, Sonata pump 2001, Juke A/C 2014, Sorento pump 2006 stand alone)",
      parts(2014, "Kia", "Sportage", FWD)[_PUMP]["fits"] == "2014–2014" and parts(2016, "Kia", "Sportage", FWD)[_PUMP]["fits"] == "2015–2016"
      and parts(2001, "Hyundai", "Sonata", FWD)[_PUMP]["fits"] == "2001–2001" and parts(2003, "Hyundai", "Sonata", FWD)[_PUMP]["fits"] == "2002–2005"
      and parts(2014, "Nissan", "Juke", FWD)[_AC]["fits"] == "2014–2014" and parts(2006, "Kia", "Sorento", FWD)[_PUMP]["fits"] == "2006–2006")
check("§28 Sportage A/C and Sorento A/C unchanged (the catalog's later numbers are the next generation)",
      parts(2013, "Kia", "Sportage", FWD)[_AC]["fits"] == "2011–2016" and parts(2008, "Kia", "Sorento", FWD)[_AC]["fits"] == "2007–2009")
check("§28 rows with a spanning number untouched (Accent 2006-11 A/C, Corolla 1998-2002 A/C, Santa Fe pump, Elantra XD pump)",
      parts(2008, "Hyundai", "Accent", FWD)[_AC]["fits"] == "2006–2011" and parts(2000, "Toyota", "Corolla", FWD)[_AC]["fits"] == "1998–2002"
      and parts(2004, "Hyundai", "Santa Fe", FWD)[_PUMP]["fits"] == "2001–2006" and parts(2004, "Hyundai", "Elantra", FWD)[_PUMP]["fits"] == "2001–2006")
_28 = [k for k in js.PART_NUMBER_BREAKS if k[1] in ("a/c compressor", "fuel pump module")]
_28_lost = []
for (bk, tok), ys in js.PART_NUMBER_BREAKS.items():
    if (bk, tok) not in _28:
        continue
    for k, e in js.UNOBTANIUM_DB.items():
        if _re.sub(r" \d{4}-\d{4}$", "", k) != bk:
            continue
        rows = [p for p in e["top_parts"] if tok in p["name"].lower()]
        for y in ys:
            for yy in (y - 1, y):
                if not (e["year_range"][0] <= yy <= e["year_range"][1]):
                    continue
                if any(p.get("yr_min", 0) <= y - 1 and p.get("yr_max", 9999) >= y for p in rows):
                    _28_lost.append((k, tok, y, "crosses"))
_28_band = {(p["low"], p["high"], p["cost"]) for (bk, tok) in _28 for k, e in js.UNOBTANIUM_DB.items()
            if _re.sub(r" \d{4}-\d{4}$", "", k) == bk for p in e["top_parts"] if tok in p["name"].lower() and js._is_gap_row(p)}

# §29 (PARTS_GAPS §29): the overlay "es 300"/"es 330" entry merged into
# lexus es: one "Lexus ES" card; its two rows bounded to the ES 300/330
# years and per generation; no 2007+ ES gets them.
_es = {y: js.match_vehicle(y, "Lexus", "ES 300") for y in (1996, 2003, 2005)}
check("§29 Lexus ES: one card for ES 300 / ES 330 / ES300 / ES listings; no 'es 300' entry",
      all(len(js.match_vehicle(y, "Lexus", mo)) == 1 for y in (1996, 2003, 2005) for mo in ("ES 300", "ES 330", "ES300", "ES"))
      and "es 300" not in js.UNOBTANIUM_DB, str({y: [m["display"] for m in ms] for y, ms in _es.items()}))
check("§29 Lexus ES: window regulator per generation 1995-96 / 1997-2001 / 2002-06; Mark Levinson (option) 2002-06 next to the 2007+ row; none on 2008",
      parts(1996, "Lexus", "ES 300")["Window Regulator + Motor (front)"]["fits"] == "1995–1996"
      and parts(1999, "Lexus", "ES300")["Window Regulator + Motor (front)"]["fits"] == "1997–2001"
      and parts(2005, "Lexus", "ES 330")["Window Regulator + Motor (front)"]["fits"] == "2002–2006"
      and parts(2004, "Lexus", "ES 330")["Mark Levinson Amp + Speakers"]["trim_status"] == "unconfirmed"
      and parts(2004, "Lexus", "ES 330")["Mark Levinson Amp + Speakers"]["fits"] == "2002–2006"
      and not ({"Window Regulator + Motor (front)", "Mark Levinson Amp + Speakers"} & set(dated(parts(2008, "Lexus", "ES 350", FWD))))
      and "Mark Levinson Amp/Speakers" in names(2008, "Lexus", "ES 350", FWD)
      and "Window Regulator + Motor (front)" not in dated(parts(1994, "Lexus", "ES 300", FWD)))
# §30 (PARTS_GAPS §30): facelift years from catalog appearance numbers.
check("§30 facelift years from catalog numbers: CR-V 2005, Chrysler 300 2015, C-Class 2012/2019, Acura TL 2007/2012, Chrysler 200 2015 (+ Outback, Acadia, F-250, Durango, S10)",
      js.FACELIFT_BREAKS["cr-v"] == [2005] and js.FACELIFT_BREAKS["chrysler 300"] == [2015] and js.FACELIFT_BREAKS["c-class"] == [2012, 2019]
      and js.FACELIFT_BREAKS["acura tl"] == [2007, 2012] and js.FACELIFT_BREAKS["chrysler 200"] == [2015]
      and js.FACELIFT_BREAKS["outback"] == [2008, 2013, 2018] and js.FACELIFT_BREAKS["acadia"] == [2013]
      and js.FACELIFT_BREAKS["f-250"] == [2011] and js.FACELIFT_BREAKS["durango"] == [2014] and js.FACELIFT_BREAKS["s10"] == [1998])
check("§30 lamp windows cut: CR-V 2003 / 2006, 300 2013 / 2016, C-Class 2017 / 2020, TL 2005 / 2006 / 2008 / 2013, 200 2012 / 2016",
      parts(2003, "Honda", "CR-V", FWD)["Headlights (clear, non-hazed)"]["fits"] == "2002–2004"
      and parts(2006, "Honda", "CR-V", FWD)["Tail Lights (pair, uncracked)"]["fits"] == "2005–2006"
      and parts(2013, "Chrysler", "300")["HID/LED Headlights (pair)"]["fits"] == "2011–2014"
      and parts(2016, "Chrysler", "300")["Front Grille"]["fits"] == "2015–2023"
      and parts(2017, "Mercedes-Benz", "C-Class")["OEM LED Headlights"]["fits"] == "2015–2018"
      and parts(2020, "Mercedes-Benz", "C-Class")["OEM LED Headlights"]["fits"] == "2019–2021"
      and [parts(y, "Acura", "TL")["OEM HID Headlights"]["fits"] for y in (2005, 2006, 2008, 2013)] == ["2004–2005", "2006–2006", "2007–2008", "2012–2014"]
      and parts(2012, "Chrysler", "200")["Headlights (clear, non-hazed)"]["fits"] == "2011–2014"
      and parts(2016, "Chrysler", "200")["Headlights (clear, non-hazed)"]["fits"] == "2015–2017")
# §31 (PARTS_GAPS §31): Torrent, MKS, Alero, Lincoln LS, S80 rows, each
# window a catalog number's years; A/C "if equipped" (standard not sourced).
_ACN, _ACP, _PN = "A/C Compressor (clutch spins free)", "A/C Compressor (clutch spins free, match part #)", "Fuel Pump Module (in-tank, match part #)"
check("§31 Torrent: A/C 2006-09 on every trim (§43); pump 'match part #' 2006 only; no fan row",
      parts(2008, "Pontiac", "Torrent", AWD)[_ACN]["fits"] == "2006–2009" and parts(2008, "Pontiac", "Torrent", AWD)[_ACN].get("trim_status") is None
      and parts(2006, "Pontiac", "Torrent", AWD)[_PN]["fits"] == "2006–2006" and _PN not in names(2007, "Pontiac", "Torrent", AWD)
      and "Radiator Fan Assembly" not in names(2007, "Pontiac", "Torrent", AWD))
check("§31 MKS: A/C 2009-12 / 2013-16, certain through 2014 (§43), then 'if equipped'; pump 2009 / 2010-12 / 2013-16 'match part #'; lamps cut at 2013",
      [parts(y, "Lincoln", "MKS", FWD)[_PN]["fits"] for y in (2009, 2011, 2015)] == ["2009–2009", "2010–2012", "2013–2016"]
      and parts(2014, "Lincoln", "MKS", FWD)[_ACN]["fits"] == "2013–2016" and parts(2014, "Lincoln", "MKS", FWD)[_ACN].get("trim_status") is None
      and parts(2016, "Lincoln", "MKS", FWD)[_ACN].get("trim_status") == "unconfirmed"
      and parts(2011, "Lincoln", "MKS", FWD)["Headlights (clear, non-hazed)"]["fits"] == "2009–2012")
check("§31 Alero: pump 1999 / 2000-04 (GM 19179627 / 88967294); A/C 'match part #' 1999-2004, 'if equipped' 1999, on every trim from 2000 (§43)",
      parts(1999, "Oldsmobile", "Alero", FWD)[_PUMP]["fits"] == "1999–1999" and parts(2003, "Oldsmobile", "Alero", FWD)[_PUMP]["fits"] == "2000–2004"
      and parts(1999, "Oldsmobile", "Alero", FWD)[_ACP].get("trim_status") == "unconfirmed"
      and parts(2003, "Oldsmobile", "Alero", FWD)[_ACP].get("trim_status") is None)
check("§31 Lincoln LS: A/C 'match part #' 2000-05, plain-name 2006, both 'if equipped'; pump 2003-05 only; lamps cut at 2003 and 2006",
      parts(2001, "Lincoln", "LS", FWD)[_ACP]["fits"] == "2000–2005" and parts(2006, "Lincoln", "LS", FWD)[_ACN]["fits"] == "2006–2006"
      and _PUMP not in names(2001, "Lincoln", "LS", FWD) and parts(2004, "Lincoln", "LS", FWD)[_PUMP]["fits"] == "2003–2005"
      and parts(2004, "Lincoln", "LS", FWD)["Tail Lights (pair, uncracked)"]["fits"] == "2003–2005")
check("§31 Volvo S80: A/C 1999-2006 and 2008-15 (none 2007, 2016); pump 1999-2002 / 2003-06 / 2007-15; headlamps 1999-2002 / 2003 / 2004-06 / 2007-14",
      parts(2002, "Volvo", "S80", FWD)[_ACN]["fits"] == "1999–2006" and parts(2010, "Volvo", "S80", FWD)[_ACP]["fits"] == "2008–2015"
      and not ({_ACN, _ACP} & names(2007, "Volvo", "S80", FWD)) and parts(2001, "Volvo", "S80", FWD)[_PUMP]["fits"] == "1999–2002"
      and parts(2005, "Volvo", "S80", FWD)[_PN]["fits"] == "2003–2006" and parts(2012, "Volvo", "S80", FWD)[_PN]["fits"] == "2007–2015"
      and [parts(y, "Volvo", "S80", FWD)["Xenon/HID Headlights (pair)"]["fits"] for y in (2000, 2003, 2005, 2010)] == ["1999–2002", "2003–2003", "2004–2006", "2007–2014"])
check("§28 every cut names a pump or A/C row and none crosses; the cut rows keep the _GAP_MECH bands",
      len(_28) >= 50 and not _28_lost and _28_band <= {(40, 90, 24), (60, 130, 40)}, str((_28_lost[:5], _28_band)))

# 3. band sanity + lint
bad = []
for key in ("xterra", "volvo s40", "saturn sl", "saturn sc", "saturn sw", "saturn s-series", "trax", "sonic", "freestar", "freestyle", "mirage 2014-2024", "mirage g4", "venture", "altima", "accent", "lesabre", "lacrosse", "soul", "milan", "encore", "captiva sport", "park avenue", "scion xb 2008-2015", "sonata", "infiniti qx60", "escort", "mariner", "fiat 500", "spark", "juke", "sable", "stratus", "mustang 2005-2014", "transit connect", "tribute", "uplander", "mazda5", "lexus es", "windstar", "savana", "galant", "grand am", "sorento", "santa fe", "mkx", "five hundred", "optima", "volkswagen cc", "forte", "regal", "tucson", "sportage", "spectra", "legacy", "mkz", "compass", "kia rio", "century", "aveo", "passat", "lucerne", "explorer 1991-2001", "rogue", "cr-v", "rav4", "explorer 2011-2019", *js._GAP_GENERIC_KEYS, "camry", "civic 2001-2005", "civic 2006-2011", "civic 2012-2015", "focus", "malibu", "escape", "equinox", "sentra", "corolla", "elantra"):
    for q in js.UNOBTANIUM_DB[key]["top_parts"]:
        if not (0 < q["cost"] < q["low"] < q["high"] <= 6 * q["low"]):
            bad.append((key, q["name"], q["cost"], q["low"], q["high"]))
check("bands sane: 0 < cost < low < high <= 6x low", not bad, str(bad))
check("gate lint clean (body tokens included)", js.lint_gate_tokens() == [], str(js.lint_gate_tokens()))

# §23.8 (rule 3): the big Uconnect screens were trim content, so they ship
# "if equipped" and add $0 to ranking; the rows themselves stay.
_uc = [(2016, "Dodge", "Charger", 'Uconnect 8.4" Touchscreen'), (2012, "Dodge", "Charger", 'Uconnect 8.4" Touchscreen'),
       (2013, "Dodge", "Challenger", 'Uconnect 8.4" Touchscreen'), (2018, "Dodge", "Challenger", 'Uconnect 8.4" Touchscreen'),
       (2016, "Dodge", "Durango", 'Uconnect 8.4" Touchscreen'), (2016, "Ram", "1500", "Uconnect 8.4 Touchscreen"),
       (2021, "Ram", "1500", '12" Uconnect Touchscreen'), (2020, "Ram", "1500 Classic", "Uconnect 8.4 Touchscreen")]
_ucbad = [(y, mk, mo, n, parts(y, mk, mo).get(n, {}).get("trim_status", "missing")) for y, mk, mo, n in _uc
          if parts(y, mk, mo).get(n, {}).get("trim_status") != "unconfirmed"]
check("§23.8 Uconnect 8.4 (Charger, Challenger, Durango, Ram 4th gen) and Ram 12\" are 'if equipped'", not _ucbad, str(_ucbad))
_lx = parts(2012, "Dodge", "Charger").get('Uconnect 8.4" Touchscreen', {})
check("§23.8 the 2012 Charger's screen keeps its LX 11-14 interchange claim", bool(_lx.get("sharedWith")), str(_lx))

# §23.9 (rule 3): a name that says S-10 Blazer / S-15 Jimmy is the SUV. It takes
# no S-10 pickup rows (tailgate, extended-cab seats) and, in 1983-91, no K5 /
# full-size Jimmy rows. Plain names and the pickups are unchanged.
_PICKUP_ONLY = {"Tailgate (straight)", "Extended Cab Jump Seats"}
_FULLSIZE = {"K5 Removable Hardtop Parts", "K5 Tailgate w/ Power Window", "Full-Size Hardtop/Tailgate Parts"}
_suv = [(1998, "Chevrolet", "Blazer S10/Jimmy S15"), (1989, "Chevrolet", "Blazer S10/Jimmy S15"),
        (2001, "GMC", "Blazer S10/Jimmy S15"), (1998, "Chevrolet", "Blazer S10"), (1988, "Chevrolet", "Blazer S10"),
        (1989, "Chevrolet", "S-10 Blazer"), (1993, "Chevrolet", "S-10 Blazer"), (1990, "Chevrolet", "S10 Blazer"),
        (1989, "GMC", "S-15 Jimmy"), (1987, "GMC", "S15 Jimmy"), (2001, "General Motors", "Blazer S10/Jimmy S15")]
_suvbad = [(y, mk, mo, sorted(set(parts(y, mk, mo)) & (_PICKUP_ONLY | _FULLSIZE))) for y, mk, mo in _suv
           if set(parts(y, mk, mo)) & (_PICKUP_ONLY | _FULLSIZE)]
check("§23.9 S-10 Blazer / S-15 Jimmy names: no pickup rows, no full-size rows", not _suvbad, str(_suvbad))
_suvnone = [(y, mk, mo) for y, mk, mo in _suv if mk != "GMC" and "Front Grille + Bezels" not in parts(y, mk, mo)]
check("§23.9 they keep the Blazer rows (Front Grille + Bezels)", not _suvnone, str(_suvnone))
_first = js.match_vehicle(1998, "Chevrolet", "Blazer S10/Jimmy S15")
check("§23.9 the car's shown entry is the Blazer, not the S-10 pickup",
      bool(_first) and "Blazer" in _first[0]["display"], str([m["display"] for m in _first]))
_keep = [(1998, "Chevrolet", "S-10", "Tailgate (straight)"), (1989, "Chevrolet", "S-10", "Extended Cab Jump Seats"),
         (1998, "GMC", "Sonoma", "Tailgate (straight)"), (1999, "Chevrolet", "S10 Pickup", "Tailgate (straight)")]
_keepbad = [(y, mk, mo, n) for y, mk, mo, n in _keep if n not in parts(y, mk, mo)]
check("§23.9 unchanged: S-10/Sonoma pickups keep the pickup rows", not _keepbad, str(_keepbad))


def _fs(year, make, model, vin=""):
    """Full-size row name -> trim_status ('' = confirmed) for one car."""
    return {p["name"]: p.get("trim_status", "") for m in js.match_vehicle(year, make, model, vin=vin)
            for p in m["top_parts"] if p["name"] in _FULLSIZE}


_vincases = [
    # (year, make, model, vin, expected {row: status}); VIN letter 5 = GM chassis line
    (1989, "Chevrolet", "Blazer", "1GNCT18Z2K8100000", {}),                       # T: S-10 Blazer
    (1988, "Chevrolet", "Blazer", "1GNCS18R7J8100000", {}),                       # S: S-10 Blazer
    (1989, "Chevrolet", "Blazer", "1GNEV18K0KF100000",                            # V: K5
     {"K5 Removable Hardtop Parts": "", "K5 Tailgate w/ Power Window": ""}),
    (1986, "Chevrolet", "Blazer S10/Jimmy S15", "1G8EK18H1GF204761",              # K5 named S10 by the yard: VIN wins
     {"K5 Removable Hardtop Parts": "", "K5 Tailgate w/ Power Window": "",       # (the name also hits the Jimmy entry:
      "Full-Size Hardtop/Tailgate Parts": ""}),                                   #  same hardtop, K5/Jimmy 1976-91)
    (1989, "Chevrolet", "Blazer", "",                                             # no VIN: "if equipped"
     {"K5 Removable Hardtop Parts": "unconfirmed", "K5 Tailgate w/ Power Window": "unconfirmed"}),
    (1979, "Chevrolet", "Blazer", "",                                             # before the S-10 Blazer: K5
     {"K5 Removable Hardtop Parts": "", "K5 Tailgate w/ Power Window": ""}),
    (1985, "GMC", "Jimmy", "", {"Full-Size Hardtop/Tailgate Parts": "unconfirmed"}),
    (1985, "GMC", "Jimmy", "1GKEK18H0FF100000", {"Full-Size Hardtop/Tailgate Parts": ""}),
    (1989, "GMC", "S-15 Jimmy", "1GKCT18Z0K0100000", {}),
    (1989, "GMC", "Jimmy", "1GKCT18Z0K0100000", {}),                              # plain name, T VIN
    (1989, "Chevrolet", "S-10 Blazer", "", {}),                                   # no VIN, the name says compact
    (1987, "Chevrolet", "BLAZER-JIMMY (full size)", "",                            # no VIN, the name says full size
     {"K5 Removable Hardtop Parts": "", "K5 Tailgate w/ Power Window": "", "Full-Size Hardtop/Tailgate Parts": ""}),
    (1988, "Chevrolet", "K5 Blazer", "", {"K5 Removable Hardtop Parts": "", "K5 Tailgate w/ Power Window": ""}),
    (1989, "Chevrolet", "Blazer", "JT3VN39W0K0100000",                            # not a GM VIN: as no VIN
     {"K5 Removable Hardtop Parts": "unconfirmed", "K5 Tailgate w/ Power Window": "unconfirmed"}),
]
_vinbad = [(y, mk, mo, vin, _fs(y, mk, mo, vin), exp) for y, mk, mo, vin, exp in _vincases if _fs(y, mk, mo, vin) != exp]
check("§23.9 K5 / full-size Jimmy rows, 1983-91: VIN letter 5 S/T drops them, C/K/R/V confirms, no GM VIN = name or 'if equipped'",
      not _vinbad, str(_vinbad))
_v89 = max(m["max_value"] for m in js.match_vehicle(1989, "Chevrolet", "Blazer"))
check("§23.9 a VIN-less 1989 Blazer is not ranked on the K5 hardtop", _v89 < 400, str(_v89))
check("§23.9 compact-name pattern", all(bool(js._COMPACT_GM_RE.search(s)) for s in ("blazer s10/jimmy s15", "s-10 blazer", "s15 jimmy", "s 10 blazer"))
      and not any(js._COMPACT_GM_RE.search(s) for s in ("blazer", "k5 blazer", "s100", "jimmy", "es10")), "")
check("§23.9 chassis letter", [js._gm_chassis(v) for v in ("1GNCT18Z2K8100000", "1GNEK18K4RJ404378", "2GCEK19T0Y1", "JT3VN39W0K0100000", "")]
      == ["compact", "fullsize", "", "", ""], "")

# §32 (rule 3) guard: a row in a rule-3 category (touchscreens / head units,
# premium audio, HID / xenon / LED / laser lamps, leather, spoilers and wings,
# sunroofs / T-tops / targas) must be "option" (ships "if equipped", $0 to
# ranking), trim-gated, or carry "standard": "§N" naming the PARTS_GAPS section
# whose quoted source says it is standard on every car the row matches.
_RULE3 = re.compile(
    r"touch ?screen|head unit|\bmylink\b|nissanconnect|uconnect|navigation|\bnav\b|\bsync\b|entune|infotainment|"
    r"display screen|\bcue\b|\bmbux\b|idrive|\bmmi\b|comand|\buvo\b|starlink|\bmib\b|virtual cockpit|digital cockpit|"
    r"\bbose\b|infinity|harman|\bjbl\b|\bsony\b|alpine|\bbeats\b|mark levinson|monsoon|rockford|dynaudio|b&o|bang|"
    r"burmester|meridian|premium audio|premium sound|subwoofer|\bamp\b|amplifier|audio system|sound system|"
    r"\bspeakers?\b|nakamichi|logic7|\belsb?\b|\bakg\b|krell|revel|mcintosh|\bb&w\b|lexicon|pioneer|"
    r"\bhid\b|xenon|led headl|\bled\b.*headl|adaptive headl|laser|\bafs\b|"
    r"leather|spoiler|\bwing\b|sunroof|moonroof|panoramic|sky ?roof|t-tops?|targa", re.I)
# Not a rule-3 part, though the name says "targa": the Supra's whole-car note.
_RULE3_NOT = {"Anything — whole car is gold (2JZ/7M, targa, interior)"}
_gaps_text = (Path(__file__).resolve().parent / "PARTS_GAPS_2026-11.md").read_text()
_gaps_secs = set(re.findall(r"^#{2,3} (\d+(?:\.\d+)?)[ .]", _gaps_text, re.M))
_r3bad, _r3std, _seen = [], [], set()
for _key, _e in js.UNOBTANIUM_DB.items():
    if id(_e) in _seen:
        continue
    _seen.add(id(_e))
    for _p in _e.get("top_parts", []):
        if _p["name"] in _RULE3_NOT or not _RULE3.search(_p["name"]):
            continue
        _std = _p.get("standard")
        if _std:
            _r3std.append((_key, _p["name"], _std))
            if not (isinstance(_std, str) and _std.startswith("§") and _std[1:] in _gaps_secs):
                _r3bad.append((_key, _p["name"], "standard basis not a PARTS_GAPS section", _std))
        elif not (_p.get("option") or _p.get("trim")):
            _r3bad.append((_key, _p["name"], _p.get("yr_min"), _p.get("yr_max")))
check("§32 rule-3 guard: every screen/audio/HID/leather/spoiler/sunroof row is option, trim-gated or 'standard' with a basis",
      not _r3bad, str(_r3bad[:20]))
check("§32 rule-3 'standard' rows are the sourced ones (no new one without a PARTS_GAPS section)",
      {(k, n) for k, n, _ in _r3std} == {
          ("malibu", "MyLink / Infotainment Screen"), ("equinox", "MyLink Touchscreen"),
          ("bmw 3", "OEM Headlight Assembly (E46 halogen/xenon, pair)"), ("x5", "Headlight assemblies (pair, E70 xenon/halogen)"),
          ("acura tsx", "OEM HID Headlights"), ("del sol", "Targa Top (unleaky)"), ("infiniti fx", "OEM HID Headlights"), ("infiniti fx", "Bose Amp + Speakers"), ("lexus es", "Sunroof Glass + Motor"),
          ("volvo s40", "Sunroof Glass + Motor"), ("infiniti qx60", "Sunroof Glass + Motor")}, str(sorted(set(_r3std))))


def _ts(year, make, model, name, decode=None):
    p = parts(year, make, model, decode)
    return p[name].get("trim_status", "") if name in p else "missing"


_r3cases = [
    # flagged: biggest rows first (§32.1)
    (2010, "Chevrolet", "Impala", "Heated Leather Front Seats (pair)", "unconfirmed"),
    (2012, "Hyundai", "Sonata", "Bose/Infinity Amp + Speakers", "unconfirmed"),
    (2014, "Chevrolet", "Cruze", "MyLink Touchscreen", "unconfirmed"),
    (2017, "Chevrolet", "Cruze", "MyLink Touchscreen", "unconfirmed"),
    (2015, "Nissan", "Altima", "Touchscreen / NissanConnect Unit", "unconfirmed"),
    (2010, "Ford", "Fusion", "Sony Audio Amp + Speakers", "unconfirmed"),
    (2014, "Dodge", "Journey", "Uconnect Touchscreen Head Unit", "unconfirmed"),
    (2015, "Dodge", "Dart", "HID Headlights (pair)", "unconfirmed"),
    (2015, "Chrysler", "300", "HID/LED Headlights (pair)", "unconfirmed"),
    (2007, "Acura", "TL", "OEM HID Headlights", "unconfirmed"),
    (2005, "Pontiac", "Grand Prix", "Rear Spoiler", "unconfirmed"),
    (2006, "Lexus", "ES 330", "Mark Levinson Amp/Speakers", "missing"),
    (2010, "Lexus", "ES 350", "Mark Levinson Amp/Speakers", "unconfirmed"),
    # standard with a quoted basis (§32.2-32.4)
    (2019, "Chevrolet", "Equinox", "MyLink Touchscreen", ""),
    (2015, "Chevrolet", "Equinox", "MyLink Touchscreen", "unconfirmed"),
    (2021, "Chevrolet", "Malibu", "MyLink / Infotainment Screen", ""),
    (2017, "Chevrolet", "Malibu", "MyLink / Infotainment Screen", "unconfirmed"),
    (2011, "Acura", "TSX", "OEM HID Headlights", ""),
    (2006, "Acura", "TSX", "OEM HID Headlights", "unconfirmed"),
    (1995, "Honda", "Del Sol", "Targa Top (unleaky)", ""),
    (2011, "Infiniti", "FX35", "OEM HID Headlights", ""),
    (2006, "Infiniti", "FX35", "OEM HID Headlights", "unconfirmed"),
    (2011, "Infiniti", "FX35", "Bose Amp + Speakers", ""),
    # item 2 (§32.5): option rows that became the top part
    (2016, "Dodge", "Charger", "Power-Fold Mirrors (pair)", "unconfirmed"),
    (2009, "Dodge", "Charger", "Alpine / Beats Amp + Speakers", "unconfirmed"),
    (2015, "Dodge", "Durango", "Tow Hitch + Wiring Harness", "unconfirmed"),
    (2014, "Chevrolet", "Equinox", "Power Liftgate Motor", "unconfirmed"),
    (2016, "Ford", "Fusion", "Power Heated Mirrors (BSM, pair)", "unconfirmed"),
]
_r3casebad = [(y, mk, mo, n, _ts(y, mk, mo, n), exp) for y, mk, mo, n, exp in _r3cases
              if exp != "missing" and _ts(y, mk, mo, n) != exp]
check("§32 sample cars: flagged rows 'if equipped', sourced standard rows confirmed", not _r3casebad, str(_r3casebad))
_gc = [_ts(2003, "Jeep", "Grand Cherokee", "Transfer Case Shift Motor", d) for d in
       ({"driveType": "4WD/4-Wheel Drive/4x4"}, {"driveType": "4x2"}, None)]
check("§32.5 Grand Cherokee transfer-case motor: 4WD decode confirms, 2WD drops, none = 'if equipped'",
      _gc == ["vin", "missing", "unconfirmed"], str(_gc))

# §34 (rule 3): seat rows. A pickup's bench is one of two seats it was sold
# with: "if equipped". Rows for one cab follow the VIN (F-series 5th letter,
# S-10 7th digit). Rear benches: not in a cargo van or a cutaway.
def _seat(year, make, model, name, vin="", decode=None):
    """'' = confirmed for every such car, 'vin' / 'listing' / 'unconfirmed', 'missing'."""
    return next((q.get("trim_status", "") for m in js.match_vehicle(year, make, model, vin_decode=decode, vin=vin)
                 for q in m["top_parts"] if q["name"] == name), "missing")


def _v(head):  # a full-length VIN with these first letters
    return (head + "0" * 17)[:17]


_van = lambda body: {"trim": "", "series": "", "trimQuality": "empty", "bodyClass": body, "driveType": ""}  # noqa: E731
_BENCH, _JUMP, _ROWS, _AROWS = "Crew Cab Rear Bench", "Extended Cab Jump Seats", "Bench Seats (rear rows)", "Rear Bench Seats"
_seatcases = [
    # §34.1 pickups: no VIN, trim or name tells the seat
    (1994, "Ford", "F-150", "Bench Seat (uncracked)", _v("1FTEF15N0RL"), None, "unconfirmed"),
    (1990, "Toyota", "Pickup", "Bench Seat (uncracked)", "", None, "unconfirmed"),
    (1996, "Toyota", "T100", "Bench Seat", "", None, "unconfirmed"),
    (1993, "Nissan", "Pickup", "Bench Seat", "", None, "unconfirmed"),
    (1995, "Chevrolet", "C/K 1500", "Bench Seat (60/40, uncracked)", "", None, "unconfirmed"),
    (1995, "Chevrolet", "K1500", "Bench Seat (60/40)", "", None, "unconfirmed"),
    (1995, "Chevrolet", "C1500", "Bench Seat (60/40)", "", None, "unconfirmed"),
    # §34.2 vans: maker's vehicle type in the VIN
    (2004, "Ford", "E-350", _ROWS, _v("1FBSS31L04H"), _van("Van"), "vin"),
    (2004, "Ford", "E-150", _ROWS, _v("1FMRE11W04H"), None, "vin"),
    (2004, "Ford", "E-250", _ROWS, _v("1FTNE24W04H"), _van("Cargo Van"), "missing"),
    (2004, "Ford", "E-250", _ROWS, _v("1FTNE24W04H"), None, "missing"),
    (2004, "Ford", "E-350", _ROWS, _v("1FDWE35L04H"), _van("Incomplete - Cutaway"), "missing"),
    (1998, "Ford", "E-150", _ROWS, _v("1FDRE14L0WH"), _van("Cargo Van"), "unconfirmed"),      # sold to a converter
    (2004, "Ford", "Econoline", _ROWS, "", None, "unconfirmed"),
    (2004, "Ford", "Econoline Wagon", _ROWS, "", None, "listing"),
    (2010, "Chevrolet", "Express 2500", _ROWS, _v("1GAZGXBG0A1"), None, "vin"),
    (2010, "Chevrolet", "Express 2500", _ROWS, _v("1GCZGGBA0A1"), None, "missing"),
    (2001, "Chevrolet", "Express 1500", _ROWS, _v("1GBFG15R011"), _van("Van"), "unconfirmed"),  # conversion van
    (2017, "Chevrolet", "City Express", _ROWS, _v("3N63M0YN0HK"), _van("Cargo Van"), "missing"),
    (2017, "Ford", "Transit", _ROWS, _v("1FBZX2YM0HK"), None, "vin"),
    (2017, "Ford", "Transit", _ROWS, _v("1FTYR1ZM0HK"), None, "missing"),
    (2001, "Chevrolet", "Astro", _AROWS, _v("1GNDM19W01B"), _van("Minivan"), "vin"),
    (2001, "Chevrolet", "Astro", _AROWS, _v("1GCDM19W01B"), _van("Minivan"), "missing"),
    (2001, "Chevrolet", "Astro", _AROWS, "", None, "unconfirmed"),
    (2001, "Chevrolet", "Astro Cargo", _AROWS, "", None, "missing"),
    # the Grand Caravan C/V; every other Caravan keeps its seat rows
    (2010, "Dodge", "Grand Caravan", "Stow-N-Go 3rd Row Seat", _v("2D4RN1AG0AR"), _van("Cargo Van"), "missing"),
    (2010, "Dodge", "Grand Caravan C/V", "Stow-N-Go 2nd Row Seat (each)", "", None, "missing"),
    (2010, "Dodge", "Grand Caravan", "Stow-N-Go 3rd Row Seat", _v("2D4RN5D10AR"), _van("Minivan"), ""),
    (2010, "Dodge", "Grand Caravan", "Stow-N-Go 2nd Row Seat (each)", "", None, ""),
    # §34.3 cabs
    (2003, "Ford", "F-250 Super Duty", _BENCH, _v("1FTNW21P03E"), None, "vin"),
    (2003, "Ford", "F-250 Super Duty", _BENCH, _v("1FTNX21P03E"), None, "missing"),
    (2013, "Ford", "F-250", _BENCH, _v("1FTBF2B60DE"), None, "missing"),
    (1997, "Ford", "F-250", _BENCH, _v("3FEHF25H0VM"), None, "missing"),
    (1980, "Ford", "F-250", _BENCH, "F26GPGJ4000", None, "unconfirmed"),
    (2003, "Ford", "F-250", _BENCH, "", None, "unconfirmed"),
    (2003, "Ford", "F-250 Crew Cab", _BENCH, "", None, "listing"),
    (2003, "Ford", "F-250 Super duty EXT Cab", _BENCH, "", None, "missing"),
    (1998, "Chevrolet", "S-10", _JUMP, _v("1GCCS19X0W8"), None, "vin"),
    (1998, "Chevrolet", "S-10", _JUMP, _v("1GCCS14X0W8"), None, "missing"),
    (2003, "Chevrolet", "S-10", _JUMP, _v("1GCDT13X03K"), None, "missing"),
    (2001, "Chevrolet", "S-10", _JUMP, _v("1GCEC14V01Z"), None, "unconfirmed"),                 # a Silverado's VIN
    (1998, "Chevrolet", "S-10", _JUMP, "", None, "unconfirmed"),
    (1996, "Chevrolet", "S10 EXT Cab", _JUMP, "", None, "listing"),
]
_seatbad = [(y, mk, mo, n, vin[:8], _seat(y, mk, mo, n, vin, d), exp) for y, mk, mo, n, vin, d, exp in _seatcases
            if _seat(y, mk, mo, n, vin, d) != exp]
check(f"§34 seat rows on {len(_seatcases)} sample trucks and vans", not _seatbad, str(_seatbad))
_seatrows = [(k, p["name"]) for k, e in js.UNOBTANIUM_DB.items() for p in e["top_parts"]
             if re.search(r"\bbench\b|jump seats|\b(?:crew|extended|super|quad|double|king|access|mega) ?cab\b", p["name"].lower())
             and not (p.get("option") or p.get("cab") or p.get("rear_rows")) and p["name"] != "Jump Seats (pair)"]
check("§34 guard: every bench, jump seat or one-cab row says how it is known", not _seatrows, str(_seatrows))
_hinted = [n for n in ("Bench Seat", "Bench Seat (60/40)", _ROWS, _AROWS, _BENCH, _JUMP) if not js._verify_hint(n)]
check("§34 each has a 'spot it' note for when it is unknown", not _hinted and "Extended cab" not in js._verify_hint("Jump Seats (pair)"), str(_hinted))
_f250 = [max(m["max_value"] for m in js.match_vehicle(2003, "Ford", "F-250", vin=_v(h))) for h in ("1FTNW20P03E", "1FTNF20P03E")]
check("§34 a regular cab F-250 keeps its other rows", _f250[1] > 0, str(_f250))

# §35 (rule 3): third-row seats and Stow 'n Go. Certain where every car of that
# year had it, by VIN / name where the body or trim tells, "if equipped" where
# it was an option, gone where it was never fitted.
def _dec(trim="", series="", body="", model=""):
    return {"trim": trim, "series": series, "trimQuality": "usable" if trim else "empty",
            "bodyClass": body, "driveType": "", "model": model}


_R3, _R3C, _SG2, _SG3 = "3rd Row Seat", "3rd Row Seat (complete)", "Stow-N-Go 2nd Row Seat (each)", "Stow-N-Go 3rd Row Seat"
_thirdcases = [
    (2000, "Chevrolet", "Tahoe", _R3, _v("1GNEK13R0YJ"), None, "missing"),          # 5.7: the 1995-99 body
    (2000, "Chevrolet", "Tahoe", _R3, _v("1GNEK13T0YJ"), None, "unconfirmed"),
    (2004, "Chevrolet", "Tahoe", _R3, "", None, "unconfirmed"),
    (2007, "Chevrolet", "Tahoe", _R3, "", _dec("LS", "1/2 Ton"), "unconfirmed"),
    (2007, "Chevrolet", "Tahoe LTZ", _R3, "", None, "listing"),
    (2008, "Chevrolet", "Tahoe", _R3, "", _dec("Hybrid"), "vin"),
    (2010, "Chevrolet", "Tahoe", _R3, "", None, ""),
    (2010, "Chevrolet", "Tahoe", _R3, "", _dec("Police Vehicle", "1/2 Ton"), "unconfirmed"),
    (2018, "Chevrolet", "Tahoe", _R3, "", None, ""),
    (1997, "GMC", "Yukon", _R3C, "", None, "missing"),
    (2000, "GMC", "Yukon Denali", _R3C, "", None, "missing"),                       # old body too
    (2000, "GMC", "Yukon", _R3C, _v("1GKEK13T0YJ"), None, "unconfirmed"),
    (2003, "GMC", "Yukon", _R3C, _v("1GKEK13Z03R"), None, "unconfirmed"),
    (2003, "GMC", "Yukon", _R3C, _v("1GKEK63U03R"), None, "vin"),                    # Denali
    (2003, "GMC", "Yukon", _R3C, _v("3GKFK16Z03G"), None, "vin"),                    # XL
    (2003, "GMC", "Yukon XL 1500", _R3C, "", None, "listing"),
    (2006, "GMC", "Yukon XL", _R3C, "", None, "unconfirmed"),
    (2006, "GMC", "Yukon XL Denali", _R3C, "", None, "listing"),
    (2008, "GMC", "Yukon Hybrid", _R3C, "", None, "listing"),
    (2012, "GMC", "Yukon", _R3C, "", None, ""),
    (1997, "Chevrolet", "Suburban 1500", _R3, "", None, "unconfirmed"),
    (1997, "GMC", "Suburban", _R3, "", None, "unconfirmed"),
    (2001, "Chevrolet", "Suburban 1500", _R3, "", None, "unconfirmed"),
    (2001, "Chevrolet", "Suburban 1500 LT", _R3, "", None, "listing"),
    (2005, "Chevrolet", "Suburban 1500", _R3, "", None, ""),
    (2000, "Cadillac", "Escalade", _R3, "", None, "missing"),
    (2004, "Cadillac", "Escalade", _R3, "", None, ""),
    (2004, "Cadillac", "Escalade ESV", _R3, "", _dec("ESV", "1500 (1/2 ton)"), ""),
    (2004, "Cadillac", "Escalade EXT", _R3, "", None, "missing"),
    (2004, "Cadillac", "Escalade", _R3, "", _dec("EXT - Sport Utility Truck", "", "Pickup"), "missing"),
    (1998, "Ford", "Expedition", _R3, "", None, "unconfirmed"),
    (2003, "Ford", "Expedition", _R3, "", None, ""),
    (2008, "Ford", "Expedition", _R3, _v("1FMFU15508L"), _dec("XLT"), "unconfirmed"),
    (2008, "Ford", "Expedition", _R3, "", _dec("XLT/ KING RANCH"), "unconfirmed"),
    (2008, "Ford", "Expedition", _R3, "", _dec("Limited"), "vin"),
    (2008, "Ford", "Expedition", _R3, _v("1FMFK15508L"), None, "vin"),               # EL
    (2008, "Ford", "Expedition EL", _R3, "", None, "listing"),
    (2011, "Ford", "Expedition", _R3, "", _dec("XLT/ KING RANCH"), "vin"),
    (2012, "Ford", "Expedition", _R3, "", None, "unconfirmed"),
    (2015, "Ford", "Expedition", _R3, "", None, ""),
    (2014, "Ford", "Explorer", _R3, _v("1FM5K8AR0EG"), _dec("Police"), "missing"),
    (2014, "Ford", "Explorer", _R3, "", _dec("XLT"), ""),
    (2007, "Jeep", "Commander", _R3, "", None, ""),
    (2008, "Jeep", "Commander", _R3, "", _dec("Sport/Rocky Mountain Edition", "XK"), "unconfirmed"),
    (2008, "Jeep", "Commander", _R3, "", _dec("Limited", "XK"), "vin"),
    (2010, "Jeep", "Commander", _R3, "", None, ""),
    (2005, "Volvo", "XC90", _R3, _v("YV1CZ852051"), None, "vin"),
    (2005, "Volvo", "XC90", _R3, _v("YV1CN592051"), None, "missing"),
    (2005, "Volvo", "XC90", _R3, "", None, "unconfirmed"),
    (2012, "Volvo", "XC90", _R3, "", None, ""),
    (2012, "GMC", "Acadia", _R3, "", None, ""),
    (2017, "GMC", "Acadia Limited", _R3, "", None, "listing"),
    (2018, "GMC", "Acadia", _R3, "", None, "unconfirmed"),
    # Stow 'n Go: the long 2005-07 minivans (VIN character 7 = 4), then by trim
    (2005, "Dodge", "Grand Caravan", _SG2, _v("2D4GP44L05R"), None, "vin"),
    (2005, "Dodge", "Caravan", _SG3, _v("2D4GP44L05R"), None, "vin"),                 # a Grand by its VIN
    (2005, "Dodge", "Grand Caravan", _SG3, _v("1D4GP24R05B"), None, "unconfirmed"),   # Grand SE: an option
    (2006, "Dodge", "Grand Caravan", _SG3, _v("1D4GP24R06B"), None, "vin"),           # standard for 2006
    (2006, "Dodge", "Grand Caravan", _SG2, _v("1D4GP24R06B"), None, "unconfirmed"),
    (2005, "Dodge", "Caravan", _SG2, _v("1D4GP45R05B"), None, "missing"),             # short body
    (2005, "Dodge", "Caravan", _SG3, _v("1D4GP45R05B"), None, "missing"),
    (2006, "Dodge", "Caravan", _SG3, _v("1D4GP23R06B"), None, "missing"),             # cargo
    (2005, "Dodge", "Grand Caravan", _SG2, "", None, "unconfirmed"),
    (2008, "Dodge", "Grand Caravan", _SG2, "", _dec("SE"), "unconfirmed"),
    (2008, "Dodge", "Grand Caravan", _SG2, "", _dec("SXT"), "vin"),
    (2008, "Dodge", "Grand Caravan", _SG3, "", _dec("SE"), ""),
    (2010, "Dodge", "Grand Caravan", _SG2, "", _dec("SE"), ""),
    (2014, "Dodge", "Grand Caravan", _SG2, "", _dec("SE"), "unconfirmed"),
    (2014, "Dodge", "Grand Caravan", _SG2, "", _dec("R/T"), "vin"),
    (2018, "Dodge", "Grand Caravan", _SG2, "", _dec("GT (US), GT FWD (Can)"), "vin"),
    (2006, "Chrysler", "Town & Country", _SG2, _v("2A4GP54L06R"), None, "vin"),
    (2006, "Chrysler", "Town & Country", _SG2, _v("1A4GP45R06B"), None, "missing"),   # short body
    (2006, "Chrysler", "Town & Country", _SG2, "", None, "unconfirmed"),
    (2008, "Chrysler", "Town & Country", _SG2, "", _dec("LX"), "unconfirmed"),
    (2008, "Chrysler", "Town & Country", _SG2, "", _dec("Touring/Signature"), "vin"),
    (2012, "Chrysler", "Town & Country", _SG2, "", None, ""),
]
_thirdbad = [(y, mk, mo, n, vin[:8], _seat(y, mk, mo, n, vin, d), exp) for y, mk, mo, n, vin, d, exp in _thirdcases
             if _seat(y, mk, mo, n, vin, d) != exp]
check(f"§35 third-row and Stow 'n Go rows on {len(_thirdcases)} sample cars", not _thirdbad, str(_thirdbad))
# Entries whose third row has a written basis in §35 (standard, or by the rule).
_THIRD_BASIS = {"sequoia", "sienna", "pilot", "suburban", "grand caravan", "expedition", "town & country", "yukon",
                "excursion", "armada", "quest", "traverse", "acadia", "enclave", "escalade", "navigator", "sedona",
                "cx-9", "xc90", "mdx", "commander", "explorer 2011-2019", "explorer 2020-2024", "tahoe 1995-2006",
                "tahoe 2007-2014", "tahoe 2015-2024", "flex", "qx56"}
_seen35, _nobasis = set(), []
for _k, _e in js.UNOBTANIUM_DB.items():
    if id(_e) in _seen35:
        continue
    _seen35.add(id(_e))
    for _p in _e["top_parts"]:
        if re.search(r"(?:3rd|third|2nd|second)[ -]row seat|stow", _p["name"].lower()) and not _p.get("option"):
            if _k not in _THIRD_BASIS or _p["name"] not in js._THIRD_ROW_ROWS | js._STOW_ROWS:
                _nobasis.append((_k, _p["name"]))
check("§35 guard: every third-row or Stow 'n Go row is an option or has its basis written down", not _nobasis, str(_nobasis))
check("§35 the 'spot it' notes", "folds into" in js._verify_hint(_SG2) and "folds into" in js._verify_hint(_SG3)
      and "rear glass" in js._verify_hint(_R3), "")
_tah = max(m["max_value"] for m in js.match_vehicle(2004, "Chevrolet", "Tahoe"))
check("§35 a Tahoe without the seat still ranks on its other parts", _tah > 0, str(_tah))

# §36 (rule 3): rows of one engine (turbo, supercharger, diesel, an engine's name).
# Gone from a car with another engine, confirmed with that one, "if equipped"
# when neither the listing nor the VIN says which engine it is.
def _eng(year, make, model, name, engine="", vin="", decode=None):
    return next((q.get("trim_status", "") for m in js.match_vehicle(
        year, make, model, vin_decode=decode, vin=vin, engine=engine) for q in m["top_parts"] if q["name"] == name), "missing")


_vd = lambda engine, trim="", trans="": {**_dec(trim), "engine": engine, "transmission": trans}  # noqa: E731
_PS, _PSV = "7.3L Powerstroke Parts (turbo, HPOP — verify engine)", "7.3L Powerstroke Parts (verify engine)"
_CUM, _BTL = "Cummins Parts (injectors, turbo — verify engine)", "Turbo Parts (1.8T/2.0T — verify engine)"
_XT, _XTH, _GTP = "XT Turbo Intercooler + Piping", "XT Hood Scoop", "GTP Supercharger Accessories (pulleys/brackets)"
_ECO, _R53, _MS = "EcoBoost Turbocharger (1.6/2.0, match part #)", "Supercharger (R53 Cooper S — verify)", "Mazdaspeed Turbo / Intercooler"
_JZ, _M52 = "2JZ-GE Accessories / Harness", "M52 DME + OBD2 Engine Harness (96-98; E30/E36 swap)"
_engcases = [
    # diesels: gas trucks lose the row; F marks the Power Stroke in 1994, when the older 7.3 was still sold
    (1999, "Ford", "F-250", _PS, "", _v("1FTNX20L0XE"), _vd("5.4L 8-cyl"), "missing"),
    (1999, "Ford", "F-250", _PS, "", _v("1FTNX20F0XE"), _vd("7.3L 8-cyl Diesel"), "vin"),
    (1999, "Ford", "F-250", _PS, "7.3L 8-cyl Diesel", "", None, "listing"),
    (1999, "Ford", "F-250", _PS, "", "", None, "unconfirmed"),
    (1994, "Ford", "F-250", _PS, "", _v("1FTHF25F0RL"), _vd("7.3L 8-cyl Diesel"), "vin"),
    (1994, "Ford", "F-250", _PS, "", _v("1FTHF25M0RL"), _vd("7.3L 8-cyl Diesel"), "missing"),
    (1994, "Ford", "F-250", _PS, "7.3L 8-cyl Diesel", "", None, "unconfirmed"),
    (1992, "Ford", "F-250", _PS, "7.3L 8-cyl Diesel", "", None, "missing"),
    (2004, "Ford", "F-250", _PS, "6.0L 8-cyl Diesel", "", None, "missing"),
    (1999, "Ford", "E-350", _PSV, "", "", _vd("5.4L 8-cyl"), "missing"),
    (2002, "Ford", "E-350", _PSV, "7.3L 8cyl", "", None, "listing"),
    (1999, "Dodge", "Ram 2500", _CUM, "", "", _vd("5.9L 8-cyl"), "missing"),
    (1999, "Dodge", "Ram 2500", _CUM, "", "", _vd("5.9L 6-cyl Diesel"), "vin"),
    (1999, "Dodge", "Ram 2500", _CUM, "5.9L", "", None, "unconfirmed"),
    (2012, "Ram", "2500", _CUM, "", "", _vd("6.7L 8-cyl Diesel"), "vin"),                        # vPIC's cylinder slip
    (2012, "Ram", "2500", _CUM, "", "", _vd("5.7L 8-cyl"), "missing"),
    (1985, "Mercedes-Benz", "300D", "OM61x Diesel Injection Pump / Turbo (verify engine)", "", "", _vd("3.0L 5-cyl Diesel"), "vin"),
    (1990, "Mercedes-Benz", "300E", "OM61x Diesel Injection Pump / Turbo (verify engine)", "", "", _vd("3.0L 6-cyl"), "missing"),
    # turbos
    (2000, "Volkswagen", "New Beetle", _BTL, "", "", _vd("2.0L 4-cyl"), "missing"),
    (2000, "Volkswagen", "New Beetle", _BTL, "", "", _vd("1.8L 4-cyl"), "vin"),
    (2013, "Volkswagen", "Beetle", _BTL, "", "", _vd("2.0L 4-cyl"), "vin"),
    (2013, "Volkswagen", "Beetle", _BTL, "", "", _vd("2.0L 4-cyl Diesel"), "missing"),
    (2008, "Volkswagen", "New Beetle", _BTL, "", "", None, "missing"),                          # only the 2.5
    (2015, "Ford", "Escape", _ECO, "", "", _vd("1.6L 4-cyl", "SE"), "vin"),
    (2015, "Ford", "Escape", _ECO, "", "", _vd("2.5L 4-cyl", "S"), "missing"),
    (2017, "Ford", "Escape", _ECO, "", "", _vd("1.5L 4-cyl", "SE"), "missing"),
    (2015, "Ford", "Escape", _ECO, "", "", None, "unconfirmed"),
    (2013, "Ford", "Flex", "EcoBoost Turbo Intercooler (verify engine)", "", _v("2FMHK6DT0DB"), _vd("3.5L 6-cyl"), "vin"),
    (2013, "Ford", "Flex", "EcoBoost Turbo Intercooler (verify engine)", "", _v("2FMHK6D80DB"), _vd("3.5L 6-cyl"), "missing"),
    (2013, "Ford", "Flex", "EcoBoost Turbo Intercooler (verify engine)", "3.5L 6-cyl", "", None, "unconfirmed"),
    (2011, "Ford", "Fusion", "Sport Twin-Turbo Intercooler", "", "", _vd("3.5L 6-cyl", "Sport"), "missing"),
    (2018, "Ford", "Fusion", "Sport Twin-Turbo Intercooler", "", "", _vd("2.7L 6-cyl", "Sport"), "vin"),
    (1996, "Ford", "Taurus", "SHO Turbo / Intercooler Parts", "", "", _vd("3.4L 8-cyl", "SHO"), "missing"),
    (2012, "Chevrolet", "Cruze", "Turbo Intercooler + Pipes", "", "", _vd("1.4L 4-cyl", "1LT"), "vin"),
    (2012, "Chevrolet", "Cruze", "Turbo Intercooler + Pipes", "", "", _vd("1.8L 4-cyl", "LS"), "missing"),
    (2010, "Mazda", "Mazda3", _MS, "", "", _vd("2.3L 4-cyl", "Touring/GS"), "vin"),              # vPIC names the wrong trim
    (2010, "Mazda", "Mazda3", _MS, "", "", _vd("2.5L 4-cyl"), "missing"),
    (2008, "Mazda", "Mazda3", _MS, "", _v("JM1BK3330 8"), _vd("2.3L 4-cyl"), "missing"),         # the plain 2.3
    (2008, "Mazda", "CX-7", "Turbo Intercooler (2.3 DISI)", "", "", None, ""),                   # no other engine
    (2011, "Mazda", "CX-7", "Turbo Intercooler (2.3 DISI)", "2.5L 4-cyl", "", None, "missing"),
    (2016, "Hyundai", "Veloster", "Turbo Parts (1.6T)", "", _v("KMHTC6AE0GU"), _vd("1.6L"), "vin"),
    (2016, "Hyundai", "Veloster", "Turbo Parts (1.6T)", "", _v("KMHTC6AD0GU"), _vd("1.6L"), "missing"),
    (2020, "Hyundai", "Veloster N", "Turbo Parts (1.6T)", "", "", _vd("2.0L 4-cyl"), "missing"),
    (2012, "Mitsubishi", "Lancer", "Ralliart Turbo / Intercooler Parts", "", _v("JA32V6FV0CU"), _vd("2.0L 4-cyl"), "vin"),
    (2012, "Mitsubishi", "Lancer", "Ralliart Turbo / Intercooler Parts", "", _v("JA32U2FU0CU"), _vd("2.0L 4-cyl"), "missing"),
    (1995, "Mitsubishi", "3000GT", "VR-4 Twin Turbo / AWD Parts", "", _v("JA3AM84J0SY"), _vd("3.0L 6-cyl", "VR-4"), "missing"),
    (1996, "Mitsubishi", "3000GT", "VR-4 Twin Turbo / AWD Parts", "", _v("JA3AN74K0TY"), _vd("3.0L 6-cyl", "VR-4"), "vin"),
    (1992, "Dodge", "Stealth", "R/T Turbo AWD Parts", "", _v("JB3XD64B0NY"), _vd("3.0L 6-cyl", "R/T"), "missing"),
    # Subaru: the decode glues the trim to the size ("2.5XT"), or never says XT
    (2006, "Subaru", "Forester", _XT, "", _v("JF1SG69606H"), _vd("2.5L", "2.5XT"), "vin"),
    (2006, "Subaru", "Forester", _XT, "", _v("JF1SG63606H"), _vd("2.5L", "2.5X"), "missing"),
    (2006, "Subaru", "Forester", _XT, "2.5L", "", None, "unconfirmed"),
    (2012, "Subaru", "Forester", _XT, "", _v("JF2SHGGC0CH"), _vd("2.5L", "Ltd Plus"), "vin"),
    (2015, "Subaru", "Forester", _XT, "", _v("JF2SJHWC0FH"), _vd("2.0L 4-cyl", "Touring+Moonroof"), "vin"),
    (2015, "Subaru", "Forester", _XTH, "", _v("JF2SJHWC0FH"), _vd("2.0L 4-cyl", "Touring+Moonroof"), "missing"),  # no scoop from 2014
    (2012, "Subaru", "Forester", _XTH, "", _v("JF2SHGGC0CH"), _vd("2.5L", "Ltd Plus"), "vin"),
    (2000, "Subaru", "Forester", _XT, "", "", None, "missing"),                                  # no XT before 2004
    (2006, "Subaru", "Legacy", "GT Hood Scoop", "", "", _vd("2.5L", "2.5GT Limited"), "vin"),
    (2008, "Subaru", "Impreza", "WRX Top-Mount Intercooler", "", _v("JF1GH7E608G"), _vd("2.5L"), "vin"),
    (2008, "Subaru", "Impreza", "WRX Top-Mount Intercooler", "", _v("JF1GH63608G"), _vd("2.5L"), "missing"),
    # superchargers
    (2004, "MINI", "Cooper", _R53, "", _v("WMWRE33404T"), _vd("1.6L 4-cyl"), "vin"),
    (2004, "MINI", "Cooper", _R53, "", _v("WMWRC33404T"), _vd("1.6L 4-cyl"), "missing"),
    (2004, "MINI", "Cooper", _R53, "", "", None, "unconfirmed"),
    (2006, "Pontiac", "Grand Prix", _GTP, "", _v("2G2WR55406 "), _vd("3.8L 6-cyl", "GT"), "vin"),    # L32 in a GT
    (2006, "Pontiac", "Grand Prix", _GTP, "", _v("2G2WP55206 "), _vd("3.8L 6-cyl", "GT"), "missing"),
    (2008, "Pontiac", "Grand Prix", _GTP, "", "", _vd("5.3L 8-cyl", "GXP"), "missing"),
    (1998, "Toyota", "Tacoma", "TRD Supercharger (complete)", "", "", _vd("2.7L 4-cyl"), "missing"),
    (1998, "Toyota", "Tacoma", "TRD Supercharger (complete)", "", "", _vd("3.4L 6-cyl"), "unconfirmed"),   # a dealer option
    (1996, "Toyota", "Previa", "Supercharger (S/C models)", "", "", None, ""),
    (1994, "Toyota", "Previa", "Supercharger (S/C models)", "2.4L 4-cyl", "", None, "unconfirmed"),
    # rows named after an engine; the model name can say it
    (1999, "Lexus", "GS 300", _JZ, "", "", None, "listing"),
    (1999, "Lexus", "GS 400", _JZ, "", "", None, "missing"),
    (1998, "BMW", "328i", _M52, "", "", None, "listing"),
    (1998, "BMW", "318ti", _M52, "", "", None, "missing"),
    (1998, "BMW", "3 Series", _M52, "", "", None, "unconfirmed"),
    (2005, "Pontiac", "Vibe", "GT (2ZZ) Engine Accessories", "", _v("5Y2SM678052"), _vd("1.8L 4-cyl"), "missing"),
    (2005, "Pontiac", "Vibe", "GT (2ZZ) Engine Accessories", "", _v("5Y2SN67L052"), _vd("1.8L 4-cyl"), "vin"),
    (2009, "Pontiac", "Vibe", "GT (2ZZ) Engine Accessories", "", "", _vd("2.4L 4-cyl", "GT"), "missing"),
    (2004, "Infiniti", "G35", "VQ35DE Intake/Plenum/Accessories (350Z twin)", "", "", None, ""),
    (2007, "Infiniti", "G35", "VQ35DE Intake/Plenum/Accessories (350Z twin)", "", _v("JNKBV61E07M"), _vd("3.5L 6-cyl"), "missing"),
    (2007, "Infiniti", "G35", "VQ35DE Intake/Plenum/Accessories (350Z twin)", "", _v("JNKCV54E07M"), _vd("3.5L 6-cyl"), "vin"),
    (2000, "Pontiac", "Firebird", "LS1 Accessories (98-02)", "3.8L 6cyl", "", None, "missing"),
    (2007, "Chevrolet", "TrailBlazer", "SS Intake / Engine Bay Trim", "", "", _vd("4.2L 6-cyl", "LS"), "missing"),
    (2005, "Hyundai", "Tiburon", "GT V6 6MT Parts (shifter, pedals)", "", "", _vd("2.7L", "GT"), "unconfirmed"),
    (2005, "Hyundai", "Tiburon", "GT V6 6MT Parts (shifter, pedals)", "", "", _vd("2.7L", "GT", "Automatic"), "missing"),
    (1991, "Toyota", "4Runner", "AFM (Air Flow Meter, 22RE/3.0)", "", "", _vd("3.0L 6-cyl"), "vin"),
    (1991, "Toyota", "4Runner", "22RE EFI Intake/Throttle Body", "", "", _vd("3.0L 6-cyl"), "missing"),
]
_engbad = [(c[:4], c[4], c[5][:8], _eng(*c[:7]), c[7]) for c in _engcases if _eng(*c[:7]) != c[7]]
check(f"§36 one-engine rows on {len(_engcases)} sample cars", not _engbad, str(_engbad))
# A new row that names an engine needs its line in _ENGINE_ROWS, or a reason here.
_ENGINE_RX = re.compile(
    r"turbo|supercharg|\bs/c\b|diesel|cummins|power ?stroke|duramax|ecoboost|hemi\b|\bv6\b|\b[1-9]\.\d(?:l|t)?\b|intercooler|cylinder"
    r"|\b(?:1jz|2jz|22r|22re|7m|2zz|4g63t?|ls1|ls2|lt1|sr20|vq35|rb2\d|m5\d|s5\d|om6|k20|b1[68]|vtec)", re.I)
_NO_ENGINE_NEEDED = {
    ("wrx", "Turbo Intercooler (TMIC)"): "every WRX and STI",
    ("bmw 3", "MAF (OEM Siemens/VDO, M54)"): "open: 1999-2000 sixes and four-cylinders not checked (§36.5)",
    ("bmw m3", "S52 DME + OBD2 Engine Harness (96-99; E30/E36 swap)"): "every US M3 of 1996-99",
    ("supra", "Anything — whole car is gold (2JZ/7M, targa, interior)"): "the whole car",
    ("integra", "B18 Engine Accessories / Intake Manifold"): "every Integra but the GS-R's B17/B18C",
    ("rsx", "K20 Intake Manifold / Throttle Body"): "every RSX",
    ("sentra se-r", "SR20DE Intake / Accessories"): "every SE-R to 1994",
    ("lancer evolution", "Anything — Evo parts are gold (Brembos, Recaros, diffs, turbo)"): "the whole car",
    ("yukon", "Denali Grille / 6.2 Accessories"): "the grille is on every Denali",
    ("pontiac gto", "LS1/LS2 Accessories + Interior — everything sells"): "every GTO of 2004-06",
    ("pt cruiser", "GT Turbo Trim + Spoiler"): "trim parts, by trim",
}
_seen36, _noengine = set(), set()
for _k, _e in js.UNOBTANIUM_DB.items():
    if id(_e) not in _seen36:
        _seen36.add(id(_e))
        _noengine |= {(_k, _p["name"]) for _p in _e["top_parts"]
                      if _ENGINE_RX.search(_p["name"]) and "engine" not in _p
                      and not re.search(r"uconnect|montero sport|gen2/2\.5", _p["name"], re.I)}
check("§36 guard: every row that names an engine says which cars have it", _noengine == set(_NO_ENGINE_NEEDED),
      f"new: {sorted(_noengine - set(_NO_ENGINE_NEEDED))} gone: {sorted(set(_NO_ENGINE_NEEDED) - _noengine)}")
_badline = [(k, x) for k, lines in js._ENGINE_ROWS.items() for x in lines
            if not (len(x) == 4 and x[0] <= x[1] and js._parse_engine_str(x[2])[0]
                    and (x[3] in ("all", "only", "some") or re.fullmatch(r"(?:\.|[A-Z0-9]|\[[A-Z0-9]+\]){1,5}", x[3])))]
check("§36 every engine line reads as years, size and which cars", not _badline, str(_badline))
check("§36 '2.5XT' reads as XT, '2.5X' and '3.0R' do not",
      js._unglue_trim("2.5xt ltd") == "2.5 xt ltd" and js._unglue_trim("2.5x") == "2.5x"
      and js._unglue_trim("3.0r") == "3.0r" and js._unglue_trim("2ss") == "2 ss", js._unglue_trim("2.5xt ltd"))
_disp = lambda *c: sorted(m["display"] for m in js.match_vehicle(*c))  # noqa: E731
check("§36.6 'xDrive' is no Scion xD, 'Benz E-350' no Ford van",
      _disp(2011, "BMW", "328i xDrive") == ["BMW 3 Series"] and "Scion xD" in _disp(2010, "Scion", "xD")
      and "Scion xD" in _disp(2010, "Toyota", "Scion xD") and not any("Econoline" in d for d in _disp(2013, "Mercedes-Benz", "Benz E-350"))
      and any("Econoline" in d for d in _disp(2003, "Ford", "E-350")),
      str((_disp(2011, "BMW", "328i xDrive"), _disp(2010, "Scion", "xD"), _disp(2013, "Mercedes-Benz", "Benz E-350"))))
_gasvan = js.match_vehicle(1999, "Ford", "E-350", vin_decode=_vd("5.4L 8-cyl"))
check("§36 a gas van keeps its other rows", bool(_gasvan and _gasvan[0]["top_parts"]), "")

print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
sys.exit(1 if failures else 0)
