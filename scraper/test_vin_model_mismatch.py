#!/usr/bin/env python3
"""VIN model mismatch (2026-11-19): _vpic_mismatch_msg flags a car whose VIN
decodes as another model only when the hand-sorted table
(scraper/vin_model_names.json) says the pair is 'different'.
Run:  python3 scraper/test_vin_model_mismatch.py   (offline)"""
import contextlib
import io
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import junkyard_scraper as js  # noqa: E402

fails = []
passes = 0


def check(name, ok, detail=""):
    global passes
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if ok:
        passes += 1
    else:
        fails.append(name)


def dec(make, model, year=0, **kw):
    return {"make": make, "model": model, "modelYear": str(year or ""), **kw}


def msg(make, model, year, dmake, dmodel, dyear=None, **kw):
    js._VIN_MODEL_TABLE = None if kw.pop("reload", False) else js._VIN_MODEL_TABLE
    return js._vpic_mismatch_msg({"make": make, "model": model, "year": year},
                                 dec(dmake, dmodel, dyear if dyear is not None else year), **kw)


# ---- the table itself ----
data = json.loads(js.VIN_MODEL_NAMES_FILE.read_text())
buckets = ("same", "different", "unsure", "decode_wrong")
check("table: four lists", all(isinstance(data.get(b), list) for b in buckets))
check("table: every entry has make, listed, decoded, cars, basis",
      all(all(k in e and e[k] not in (None, "") for k in ("make", "listed", "decoded", "cars", "basis"))
          for b in buckets for e in data[b]))
keys = [js._vin_model_key(e["make"], e["listed"], e["decoded"]) for b in buckets for e in data[b]]
check("table: no pair in two lists", len(keys) == len(set(keys)), str(len(keys) - len(set(keys))))
check("table: every pair really shares no word (else it would never be looked up)",
      all(js._model_words_disjoint(e["listed"], js.normalize_model(e["decoded"], e["make"]))
          for b in buckets for e in data[b]))

# ---- naming pairs: never flagged ----
for mk, li, dm, y in [("Chevrolet", "K1500", "GMT-400", 1995), ("Subaru", "Outback", "Legacy", 2002),
                      ("Volkswagen", "CC", "Passat", 2012), ("Mercedes-Benz", "ML350", "M-Class", 2008),
                      ("Ram", "1500", "Ram", 2011), ("Chevrolet", "C/K 1500", "GMT-400", 1994),
                      ("MINI", "Cooper", "Hardtop", 2012), ("Infiniti", "FX", "FX35", 2007)]:
    m = msg(mk, li, y, mk.upper(), dm)
    check(f"naming pair not flagged: {mk} {li} / {dm}", m is None, str(m))

# ---- different pairs: flagged with the year/make wording family ----
for mk, li, dm, y, want in [
        ("Infiniti", "QX80", "QX60", 2017, "VIN decodes as Infiniti QX60 (listed QX80)"),
        ("Subaru", "Outback", "Impreza", 2006, "VIN decodes as Subaru Impreza (listed Outback)"),
        ("Fiat", "500", "500L", 2014, "VIN decodes as Fiat 500L (listed 500)"),
        ("Lexus", "GS 300", "RX", 2003, "VIN decodes as Lexus RX (listed GS 300)"),
        ("Chevrolet", "Silverado 1500", "Suburban", 2000, "VIN decodes as Chevrolet Suburban (listed Silverado 1500)")]:
    m = msg(mk, li, y, mk.upper(), dm)
    check(f"different pair flagged: {mk} {li} / {dm}", m == want, str(m))

# ---- the pairs the hub expected different but the VIN says otherwise ----
for mk, li, dm, y in [("Chevrolet", "Silverado 1500", "S-10", 2001), ("Hyundai", "Genesis", "Equus", 2014)]:
    m = msg(mk, li, y, mk.upper(), dm)
    check(f"decode_wrong pair not flagged: {mk} {li} / {dm}", m is None, str(m))
check("decode_wrong lists Silverado / S-10 and Genesis / Equus",
      {(e["listed"], e["decoded"]) for e in data["decode_wrong"]} >= {("Silverado 1500", "S-10"), ("Genesis", "Equus")})

# ---- unsure and unknown pairs: not flagged ----
check("unsure pair not flagged (Legacy / Outback)", msg("Subaru", "Legacy", 2012, "SUBARU", "Outback") is None)
check("pair in no list not flagged", msg("Toyota", "Corolla", 2010, "TOYOTA", "Hilux") is None)
check("names sharing a word not looked up", msg("Ford", "F-150 XL", 2010, "FORD", "F-150") is None)
check("names equal once punctuation drops not looked up", msg("Honda", "CRV", 2010, "HONDA", "CR-V") is None)
check("decoded model blank: not flagged", msg("Infiniti", "QX80", 2017, "INFINITI", "") is None)

# ---- year and make behaviour unchanged ----
check("year only", msg("Honda", "Civic", 2005, "HONDA", "Civic", 2006) == "VIN decodes as 2006 (listed 2005)")
check("make only (no model check across makes)",
      msg("Acura", "ILX", 2014, "CHEVROLET", "Cruze") == "VIN decodes as Chevrolet (listed Acura)",
      msg("Acura", "ILX", 2014, "CHEVROLET", "Cruze"))
check("brand family still not a make mismatch", msg("Scion", "tC", 2008, "TOYOTA", "tC") is None)
check("year + model joined like year + make",
      msg("Infiniti", "QX80", 2016, "INFINITI", "QX60", 2017)
      == "VIN decodes as 2017 (listed 2016); VIN decodes as Infiniti QX60 (listed QX80)")
check("check_model=False keeps year/make only", msg("Infiniti", "QX80", 2017, "INFINITI", "QX60", check_model=False) is None)
check("_trans_make_conflict: a model-only mismatch is not a make conflict",
      js._trans_make_conflict({"make": "Infiniti", "model": "QX80", "year": 2017}, dec("INFINITI", "QX60", 2017)) is False)
check("no decode: None", js._vpic_mismatch_msg({"make": "Honda", "model": "Civic", "year": 2005}, None) is None)

# ---- stats for the scan log ----
js.MODEL_MISMATCH_STATS.clear()
js.MODEL_MISMATCH_UNCLASSIFIED.clear()
msg("Infiniti", "QX80", 2017, "INFINITI", "QX60", stats=True)
msg("Chevrolet", "K1500", 1995, "CHEVROLET", "GMT-400", stats=True)
msg("Toyota", "Corolla", 2010, "TOYOTA", "Hilux", stats=True)
msg("Toyota", "Corolla", 2011, "TOYOTA", "Hilux", stats=True)
check("stats count verdicts", js.MODEL_MISMATCH_STATS == {"different": 1, "same": 1, "unclassified": 2}, str(js.MODEL_MISMATCH_STATS))
err = io.StringIO()
with contextlib.redirect_stderr(err):
    js._log_model_mismatch_stats()
line = err.getvalue()
check("log: one line, flagged count and top unclassified pair",
      line.count("\n") == 1 and "1 car(s) flagged" in line and "Toyota Corolla / Hilux 2" in line, line)

# ---- end to end through enrich_vehicles' call (stats=True) on a QX80 with a QX60 VIN ----
v = {"make": "Infiniti", "model": "QX80", "year": 2017}
check("enrich-style call sets the flag", js._vpic_mismatch_msg(v, dec("INFINITI", "QX60", 2017), stats=True)
      == "VIN decodes as Infiniti QX60 (listed QX80)")

# ---- a malformed table never fails the scan ----
real = js.VIN_MODEL_NAMES_FILE
with tempfile.TemporaryDirectory() as td:
    for name, text in [("not json", "{not json"), ("missing list", json.dumps({"same": []})),
                       ("bad entry", json.dumps({"same": [], "different": [{"make": "Infiniti", "listed": 5}],
                                                 "unsure": [], "decode_wrong": []})),
                       ("missing file", None)]:
        f = Path(td) / "t.json"
        if text is None:
            f = Path(td) / "nope.json"
        else:
            f.write_text(text)
        js.VIN_MODEL_NAMES_FILE = f
        js._VIN_MODEL_TABLE = None
        err = io.StringIO()
        raised = None
        try:
            with contextlib.redirect_stderr(err):
                m1 = js._vpic_mismatch_msg({"make": "Infiniti", "model": "QX80", "year": 2016}, dec("INFINITI", "QX60", 2017))
                m2 = js._vpic_mismatch_msg({"make": "Acura", "model": "ILX", "year": 2014}, dec("CHEVROLET", "Cruze", 2014))
        except Exception as e:  # noqa: BLE001
            raised = e
        check(f"malformed table ({name}): no exception", raised is None, repr(raised))
        check(f"malformed table ({name}): falls back to year/make only",
              raised is None and m1 == "VIN decodes as 2017 (listed 2016)" and m2 == "VIN decodes as Chevrolet (listed Acura)",
              f"{m1!r} {m2!r}")
        check(f"malformed table ({name}): one warning", err.getvalue().count("WARNING") == 1, err.getvalue())
        with contextlib.redirect_stderr(io.StringIO()):
            check(f"malformed table ({name}): no re-match",
                  js._vin_rematch_model({"make": "Infiniti", "model": "QX80", "year": 2017}, dec("INFINITI", "QX60", 2017)) is None)
js.VIN_MODEL_NAMES_FILE = real
js._VIN_MODEL_TABLE = None
check("real table reloads after the fallback", msg("Infiniti", "QX80", 2017, "INFINITI", "QX60") is not None)

# ---- re-match on the VIN's vehicle (2026-11-19, 'different' only) ----
R = js._vin_rematch_model
car = lambda mk, md, y: {"make": mk, "model": md, "year": y}
check("re-match: different -> the VIN's make and model", R(car("Infiniti", "QX80", 2017), dec("INFINITI", "QX60", 2017)) == ("Infiniti", "QX60"))
check("re-match: Outback / Impreza", R(car("Subaru", "Outback", 2006), dec("SUBARU", "Impreza", 2006)) == ("Subaru", "Impreza"))
check("re-match: brand family uses the VIN's make (Saturn listing, Chevrolet VIN)",
      R(car("Saturn", "L-Series", 2001), dec("CHEVROLET", "Malibu", 2006)) == ("Chevrolet", "Malibu"),
      str(R(car("Saturn", "L-Series", 2001), dec("CHEVROLET", "Malibu", 2006))))
check("…and its flag names the VIN's make", js._vpic_mismatch_msg(car("Saturn", "L-Series", 2006), dec("CHEVROLET", "Malibu", 2006))
      == "VIN decodes as Chevrolet Malibu (listed L-Series)")
check("no re-match: same (K1500 / GMT-400)", R(car("Chevrolet", "K1500", 1995), dec("CHEVROLET", "GMT-400", 1995)) is None)
check("no re-match: unsure (Legacy / Outback)", R(car("Subaru", "Legacy", 2012), dec("SUBARU", "Outback", 2012)) is None)
check("no re-match: decode_wrong (Silverado / S-10)", R(car("Chevrolet", "Silverado 1500", 2001), dec("CHEVROLET", "S-10", 2001)) is None)
check("no re-match: pair in no list", R(car("Toyota", "Corolla", 2010), dec("TOYOTA", "Hilux", 2010)) is None)
check("no re-match: make mismatch (Titan / Yamaha)", R(car("Nissan", "Titan", 2008), dec("YAMAHA", "YZF-R1", 2008)) is None)
check("no re-match: no decode", R(car("Infiniti", "QX80", 2017), None) is None)
check("10 Van / G-Series is sorted 'same'", R(car("Chevrolet", "10 Van", 1990), dec("CHEVROLET", "G-Series", 1990)) is None
      and js._vin_model_table().get(js._vin_model_key("Chevrolet", "10 Van", "G-Series"), ("?",))[0] == "same")
# Never Verified: the app demotes any car with vpicMismatch (pfDonorIdentity,
# pfOemDonorGate). Every re-matched car must carry the flag.
both = all(js._vpic_mismatch_msg(car(e["make"], e["listed"], 2010), dec(e["make"].upper(), e["decoded"], 2010))
           for e in data["different"] if R(car(e["make"], e["listed"], 2010), dec(e["make"].upper(), e["decoded"], 2010)))
check("every re-matched 'different' pair is also flagged (so never Verified in the app)", both)
check("every 'different' pair re-matches", all(R(car(e["make"], e["listed"], 2010), dec(e["make"].upper(), e["decoded"], 2010))
                                               for e in data["different"]))

# Through the real enrich_vehicles path (decode functions stubbed, offline).
QX_VIN, GM_VIN = "5N1DL0MN0HC558063", "1GCEK14K8SZ100001"
DEC = {QX_VIN: dec("INFINITI", "QX60", 2017, trim="", series="", driveType="AWD", trimQuality="empty", bodyClass="Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)"),
       GM_VIN: dec("CHEVROLET", "GMT-400", 1995, trim="", series="1/2 Ton Nominal", driveType="4WD", trimQuality="empty", bodyClass="Pickup")}
saved = (js._decode_vpic_unique_parallel, js.fetch_vpic_decode)
js._decode_vpic_unique_parallel = lambda vins: [DEC.get(x) for x in vins]
js.fetch_vpic_decode = lambda vin: DEC.get(vin)
try:
    cars = [{"id": "wap-STK039874", "vin": QX_VIN, "year": 2017, "make": "Infiniti", "model": "QX80"},
            {"id": "t-2", "vin": GM_VIN, "year": 1995, "make": "Chevrolet", "model": "K1500"}]
    with contextlib.redirect_stderr(io.StringIO()):
        js.enrich_vehicles(cars, decode_vins=True)
    qx, gm = cars
    names = lambda ms: [p["name"] for p in (ms[0]["top_parts"] if ms else [])]
    want = names(js.match_vehicle(2017, "Infiniti", "QX60", vin_decode=qx["_vpic"]))
    listing = names(js.match_vehicle(2017, "Infiniti", "QX80", vin_decode=qx["_vpic"]))
    check("enrich: QX80 listing with a QX60 VIN gets the QX60's parts", [p["name"] for p in qx["_top_parts"]] == want and want != listing,
          f"{[p['name'] for p in qx['_top_parts']]} vs {want} (listing {listing})")
    check("enrich: QX80-only rows gone (3rd Row Seat)", "3rd Row Seat" in listing and "3rd Row Seat" not in want, str(listing))
    check("enrich: listing fields unchanged (make, model, year)", (qx["make"], qx["model"], qx["year"]) == ("Infiniti", "QX80", 2017))
    check("enrich: flagged and marked", qx.get("_vpic_mismatch") == "VIN decodes as Infiniti QX60 (listed QX80)"
          and qx.get("_vin_rematch") == "Infiniti QX60", f"{qx.get('_vpic_mismatch')!r} {qx.get('_vin_rematch')!r}")
    check("enrich: same field family as the year path (_matches/_top_parts/_max_value, spanYear from the VIN)",
          qx["_matches"] and qx["_max_value"] == max(m["max_value"] for m in qx["_matches"]) and qx["_spanYear"] == 2017)
    out = {e["id"]: e for e in js.output_json(cars, only_matches=False)}
    e = out["wap-STK039874"]
    check("output: record keeps the listing, carries vinRematch + vpicMismatch",
          (e["make"], e["model"], e["year"]) == ("Infiniti", "QX80", 2017) and e.get("vinRematch") == "Infiniti QX60"
          and e.get("vpicMismatch") and [p["name"] for p in e["topParts"]] == want, str({k: e.get(k) for k in ("make", "model", "vinRematch", "vpicMismatch")}))
    check("enrich: a 'same' car (K1500 / GMT-400) keeps its listing match",
          "_vin_rematch" not in gm and [p["name"] for p in gm["_top_parts"]] == names(js.match_vehicle(1995, "Chevrolet", "K1500", vin_decode=gm["_vpic"]))
          and "vinRematch" not in out["t-2"])
    # a broken table: the scan still runs, the listing is matched
    js.VIN_MODEL_NAMES_FILE = Path(tempfile.gettempdir()) / "no-such-vin-model-table.json"
    js._VIN_MODEL_TABLE = None
    cars2 = [{"id": "wap-STK039874", "vin": QX_VIN, "year": 2017, "make": "Infiniti", "model": "QX80"}]
    raised = None
    try:
        with contextlib.redirect_stderr(io.StringIO()):
            js.enrich_vehicles(cars2, decode_vins=True)
    except Exception as ex:  # noqa: BLE001
        raised = ex
    check("broken table: enrich does not raise and matches the listing",
          raised is None and "_vin_rematch" not in cars2[0] and [p["name"] for p in cars2[0]["_top_parts"]] == listing, repr(raised))
finally:
    js._decode_vpic_unique_parallel, js.fetch_vpic_decode = saved
    js.VIN_MODEL_NAMES_FILE = real
    js._VIN_MODEL_TABLE = None

# ---- a VIN typed wrong decides nothing (PARTS_GAPS §53) ----
OKD, WY = js._vin_check_digit_ok, js._vin_year_wrong
check("check digit: the standard's example, and one character changed", OKD("1M8GDM9AXKP042788") is True and OKD("1M8GDM9A1KP042788") is False)
check("check digit: not a 17-character VIN", OKD("J123") is None and OKD("") is None and OKD("1M8GDM9AXKPO42788") is None)
GOOD, BAD = "1M8GDM9AXKP042788", "1M8GDM9A1KP042788"
vc = lambda y, mk, md, vin: {"year": y, "make": mk, "model": md, "vin": vin}
check("typo: the check digit is wrong and NHTSA knows no model: the yard's year stands, the flag says why",
      WY(vc(2024, "GMC", "Terrain", BAD), dec("GMC", "", 1994)) == js.VIN_TYPO_MSG)
check("typo: the check digit is wrong and the VIN reads as another model (Cruze / Cavalier)",
      WY(vc(2014, "Chevrolet", "Cruze", BAD), dec("CHEVROLET", "Cavalier", 1984)) == js.VIN_TYPO_MSG)
check("read 30 years off: same year letter, no model known: no flag at all",
      WY(vc(1984, "Mitsubishi", "SP", GOOD), dec("MITSUBISHI", "", 2014)) == "" and WY(vc(1991, "Toyota", "Camry", GOOD), dec("TOYOTA", "", 2021)) == "")
check("a VIN that names the listed model keeps its year, check digit right or wrong",
      WY(vc(1987, "Chevrolet", "Camaro", GOOD), dec("CHEVROLET", "Camaro", 2017)) is None
      and WY(vc(2010, "Chrysler", "PT Cruiser", BAD), dec("CHRYSLER", "PT Cruiser", 2003)) is None
      and WY(vc(1981, "Chevrolet", "S10/S15/Sonoma", BAD), dec("CHEVROLET", "S-10 Pickup", 1998)) is None)
check("a listed year the model was never sold in: the VIN's year stands (a 1995 Z3)",
      WY(vc(1995, "BMW", "Z3", BAD), dec("BMW", "", 2000)) is None and WY(vc(1997, "BMW", "Z3", BAD), dec("BMW", "", 2000)) == js.VIN_TYPO_MSG)
check("a sister make is no typo (Chevrolet C2500 / GMC Sierra)", WY(vc(1998, "Chevrolet", "C2500", BAD), dec("GMC", "Sierra", 1995)) is None)
check("a sound VIN of another model keeps its year too", WY(vc(2000, "Chevrolet", "Silverado 1500", GOOD), dec("CHEVROLET", "Suburban", 2002)) is None)
check("same year, no year, no decode: nothing to decide",
      WY(vc(2014, "Chevrolet", "Cruze", BAD), dec("CHEVROLET", "", 2014)) is None and WY(vc(2014, "Chevrolet", "Cruze", BAD), dec("CHEVROLET", "", None)) is None
      and WY(vc(2014, "Chevrolet", "Cruze", BAD), None) is None and WY(vc(2008, "BMW", "745i", GOOD), dec("BMW", "", 2005)) is None)

T_VIN, C_VIN, F_VIN, M_VIN = "2GKALREK7R6000001", "1G1FF2LFXHL000001", "1FAHP35N88W000001", "4T1SV2UE0MU000001"
fixd = lambda x: next(x[:8] + c + x[9:] for c in "0123456789X" if OKD(x[:8] + c + x[9:]))
C_VIN, F_VIN, M_VIN = fixd(C_VIN), fixd(F_VIN), fixd(M_VIN)
T_VIN = next(T_VIN[:8] + c + T_VIN[9:] for c in "0123456789X" if not OKD(T_VIN[:8] + c + T_VIN[9:]))
DEC3 = {T_VIN: dec("GMC", "", 1994, trim="SLE", series="", driveType="", trimQuality="usable", bodyClass="Pickup", engine="2.4L 4-cyl"),
        C_VIN: dec("CHEVROLET", "Camaro", 2017, trim="LT", series="", driveType="RWD", trimQuality="usable", bodyClass="Coupe"),
        F_VIN: dec("FORD", "Focus", 2008, trim="SE", series="", driveType="FWD", trimQuality="usable", bodyClass="Sedan/Saloon"),
        M_VIN: dec("TOYOTA", "", 2021, trim="", series="", driveType="", trimQuality="empty", bodyClass="")}
saved = (js._decode_vpic_unique_parallel, js.fetch_vpic_decode)
js._decode_vpic_unique_parallel = lambda vins: [DEC3.get(x) for x in vins]
js.fetch_vpic_decode = lambda vin: DEC3.get(vin)
try:
    cars = [{"id": "x-1", "vin": T_VIN, "year": 2024, "make": "GMC", "model": "Terrain"},
            {"id": "x-2", "vin": C_VIN, "year": 1987, "make": "Chevrolet", "model": "Camaro"},
            {"id": "x-3", "vin": F_VIN, "year": 1901, "make": "Ford", "model": "Focus"},
            {"id": "x-4", "vin": M_VIN, "year": 1991, "make": "Toyota", "model": "Camry"}]
    with contextlib.redirect_stderr(io.StringIO()):
        js.enrich_vehicles(cars, decode_vins=True)
    rows = lambda v: [p["name"] for p in v["_top_parts"]]
    fits = lambda v: {p.get("fits") for p in v["_top_parts"] if p.get("fits")}
    out = {e["id"]: e for e in js.output_json(cars, only_matches=False)}
    check("enrich: a mistyped Terrain VIN: the parts of a 2024, none of the VIN's specs, the flag says typo",
          rows(cars[0]) == [p["name"] for p in (js.match_vehicle(2024, "GMC", "Terrain") or [{"top_parts": []}])[0]["top_parts"]]
          and out["x-1"].get("vpicMismatch") == js.VIN_TYPO_MSG and not out["x-1"].get("body") and not out["x-1"].get("engine")
          and not out["x-1"].get("vpicTrim") and cars[0]["_spanYear"] == 2024, str((rows(cars[0]), out["x-1"].get("vpicMismatch"), out["x-1"].get("body"))))
    check("enrich: a sound 2017 Camaro VIN listed as 1987 keeps the 2017's parts and its flag",
          cars[1]["_spanYear"] == 2017 and out["x-2"].get("vpicMismatch") == "VIN decodes as 2017 (listed 1987)" and out["x-2"]["year"] == 1987)
    check("enrich: a car without a year (1901) takes the VIN's, unflagged",
          out["x-3"]["year"] == 2008 and not out["x-3"].get("vpicMismatch") and rows(cars[2]) == [p["name"] for p in js.match_vehicle(2008, "Ford", "Focus", vin_decode=cars[2]["_vpic"])[0]["top_parts"]],
          str((out["x-3"]["year"], out["x-3"].get("vpicMismatch"))))
    check("enrich: a 1991 Camry read as a 2021: nothing of a 2021, no flag",
          cars[3]["_spanYear"] == 1991 and not [w for w in fits(cars[3]) if int(w[:4]) > 1991] and not out["x-4"].get("vpicMismatch"), str(fits(cars[3])))
finally:
    js._decode_vpic_unique_parallel, js.fetch_vpic_decode = saved

# ---- a VIN of another maker's vehicle steers nothing (hub 2026-11-19) ----
YAM_VIN, GMC_VIN = "JYARN23E1FA000001", "1GTGC24K0PE500001"
DEC2 = {YAM_VIN: dec("YAMAHA", "YZF-R1", 2015, trim="R1", series="", driveType="RWD", trimQuality="usable",
                     bodyClass="Motorcycle - Sport", transmission="6-Speed Manual", engine="1.0L 4-cyl"),
        GMC_VIN: dec("GMC", "Sierra", 1993, trim="SLE", series="3/4 Ton Nominal", driveType="4WD", trimQuality="usable",
                     bodyClass="Pickup", transmission="", engine="5.7L 8-cyl")}
saved = (js._decode_vpic_unique_parallel, js.fetch_vpic_decode)
js._decode_vpic_unique_parallel = lambda vins: [DEC2.get(x) for x in vins]
js.fetch_vpic_decode = lambda vin: DEC2.get(vin)
try:
    cars = [{"id": "x-titan", "vin": YAM_VIN, "year": 2008, "make": "Nissan", "model": "Titan"},
            {"id": "x-c2500", "vin": GMC_VIN, "year": 1992, "make": "Chevrolet", "model": "C2500"}]
    js.MODEL_MISMATCH_STATS.clear()
    with contextlib.redirect_stderr(io.StringIO()):
        js.enrich_vehicles(cars, decode_vins=True)
    ti, ck = cars
    names = lambda ms: [p["name"] for p in (ms[0]["top_parts"] if ms else [])]
    check("cross group: flag kept", ti.get("_vpic_mismatch") == "VIN decodes as 2015 (listed 2008); VIN decodes as Yamaha (listed Nissan)",
          repr(ti.get("_vpic_mismatch")))
    check("cross group: marked, counted", ti.get("_vin_other_vehicle") is True and js.MODEL_MISMATCH_STATS["vin_other_vehicle"] == 1)
    check("cross group: matched on the listing's year (not the VIN's 2015)", ti["_spanYear"] == 2008)
    check("cross group: parts = listing make/model/year with no decode",
          [p["name"] for p in ti["_top_parts"]] == names(js.match_vehicle(2008, "Nissan", "Titan", vin_decode=None)) and ti["_top_parts"],
          str([p["name"] for p in ti["_top_parts"]]))
    check("cross group: no VIN-confirmed row", not any(p.get("trim_status") == "vin" for p in ti["_top_parts"]))
    check("cross group: no re-match", "_vin_rematch" not in ti)
    out = {e["id"]: e for e in js.output_json(cars, only_matches=False)}
    t = out["x-titan"]
    check("cross group output: no decode specs (trim, series, drive, quality, decode-well)",
          not any(k in t for k in ("vpicTrim", "vpicTrimQuality", "vpicSeries", "vpicDriveType", "vpicDecodeWell")),
          str({k: t.get(k) for k in ("vpicTrim", "vpicSeries", "vpicDriveType")}))
    check("cross group output: engine, body and transmission not from the VIN",
          t.get("engine") == "" and t.get("body") == "" and t.get("transSrc") != "vin" and "Manual" not in str(t.get("trans")),
          str({k: t.get(k) for k in ("engine", "body", "trans", "transSrc")}))
    check("cross group output: listing fields and flag kept, spanYear the listing's",
          (t["make"], t["model"], t["year"]) == ("Nissan", "Titan", 2008) and t.get("vpicMismatch") and t.get("spanYear") == 2008)
    # one maker group (Chevrolet listing, GMC VIN): unchanged behaviour
    check("same group: flagged for make but not marked", ck.get("_vpic_mismatch") and "_vin_other_vehicle" not in ck, repr(ck.get("_vpic_mismatch")))
    check("same group: still matched on the VIN's year", ck["_spanYear"] == 1993)
    check("same group: parts use the decode",
          [p["name"] for p in ck["_top_parts"]] == names(js.match_vehicle(1993, "Chevrolet", "C2500", vin_decode=ck["_vpic"])))
    c = out["x-c2500"]
    check("same group output: decode specs kept", c.get("vpicTrim") == "SLE" and c.get("vpicDriveType") == "4WD" and c.get("body") == "pickup",
          str({k: c.get(k) for k in ("vpicTrim", "vpicDriveType", "body")}))
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        js._log_model_mismatch_stats()
    check("log line names the ignored VINs", "1 VIN(s) of another maker's vehicle ignored" in err.getvalue(), err.getvalue())
finally:
    js._decode_vpic_unique_parallel, js.fetch_vpic_decode = saved

print(f"\n{passes} passed, {len(fails)} failed")
if fails:
    print("FAILED:", ", ".join(fails))
    sys.exit(1)
