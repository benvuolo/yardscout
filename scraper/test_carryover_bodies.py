"""§39 (PARTS_GAPS): two bodies sold under one name in one model year. The VIN
names the car and says whose parts rows it takes. Offline:
    python3 scraper/test_carryover_bodies.py
The serial numbers are made up; the first eleven characters are the patterns of
real cars.
"""
import contextlib
import io
import os
import re
import sys

os.environ["YS_EBAY_PRICES"] = "0"
with contextlib.redirect_stdout(io.StringIO()):
    import junkyard_scraper as js

failures = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + ("" if ok else f" — {detail}"))
    if not ok:
        failures.append(name)


def sign_of(matches, sign):
    """What the car shows for a sign: the entry's display for a string, the
    years of a row (None = no such row) for a pair."""
    if isinstance(sign, str):
        return matches[0]["display"] if matches else None
    fits = [p.get("fits") for m in matches for p in m["top_parts"] if p["name"].startswith(sign[0])]
    return (sign[0], fits[0] if fits else None)


GEN4 = "Ram 1500 Classic (4th gen carry-over)"
LIGHT = "Ford F-250 Light Duty (F-150 body)"
# make, listed as, year, VIN, published as, rows of (0 = its own year and name,
# a year, or a model), and a sign of the right body: (row, its years) or the entry
BODIES = [
    ("Nissan", "Rogue", 2014, "JN8AS5MT0EW100001", "Rogue Select", 2013, ("Headlights", "2011–2013")),
    ("Nissan", "Rogue Select", 2015, "", "Rogue Select", 2013, ("Headlights", "2011–2013")),
    ("Nissan", "Versa", 2012, "3N1BC1CP0CK200001", "Versa", 2011, ("Gauge Cluster", "2007–2011")),
    ("Nissan", "Altima", 2013, "1N4AL2EP0DC100001", "Altima", 2012, ("Headlights", "2010–2012")),
    ("Infiniti", "G35", 2007, "JNKCV54E07M100001", "G35", 2006, ("Gauge Cluster", "2004–2006")),
    ("Toyota", "Yaris", 2012, "JTDBT4K30C1400001", "Yaris", 2011, ("Headlights", "2007–2011")),
    ("Subaru", "Impreza", 2012, "JF1GR7E60CG200001", "Impreza WRX", 0, ("OEM Headlights", "2008–2014")),
    ("Subaru", "Impreza", 2014, "JF1GR8H60EL200001", "Impreza WRX STI", 0, ("OEM Headlights", "2008–2014")),
    ("Chevrolet", "Cruze", 2016, "1G1PE5SB0G7100001", "Cruze Limited", 2015, ("Headlights", "2015–2015")),
    ("Chevrolet", "Cruze Limited", 2016, "", "Cruze Limited", 2015, ("Headlights", "2015–2015")),
    ("Chevrolet", "Malibu", 2016, "1G11C5SA0GF100001", "Malibu Limited", 2015, ("Tail Lights", "2014–2015")),
    ("Chevrolet", "Malibu", 2008, "1G1ZS58F08F100001", "Malibu Classic", 2007, ("Headlights", "2006–2007")),
    ("Chevrolet", "Malibu", 2004, "1G1ND52F04M500001", "Malibu Classic", 0, "Chevrolet Classic (N-body Malibu)"),
    ("Chevrolet", "Classic", 2005, "", "Malibu Classic", 0, "Chevrolet Classic (N-body Malibu)"),
    ("Chevrolet", "Impala", 2014, "2G1WB5E30E1100001", "Impala Limited", 2013, ("Gauge Cluster", "2006–2013")),
    ("Chevrolet", "Aveo", 2005, "KL1TD62605B300001", "Aveo5", 0, ("Headlights", "2004–2006")),
    ("Chevrolet", "Aveo", 2007, "KL1TD66607B700001", "Aveo5", 2006, ("Headlights", "2004–2006")),
    ("Chevrolet", "Aveo", 2010, "KL1TD6DE0AB000001", "Aveo5", 0, ("Headlights", "2009–2011")),
    ("Chevrolet", "Tahoe", 2000, "1GNEK13R0YJ100001", "Tahoe", 1999, ("Gauge Cluster", "1996–1999")),
    ("GMC", "Yukon", 2000, "1GKEK13R0YJ100001", "Yukon", 1999, ("Gauge Cluster", "1996–1999")),
    ("GMC", "Yukon", 2000, "1GKEK63R0YJ100001", "Yukon Denali", 1999, ("Gauge Cluster", "1995–1999")),
    ("GMC", "Acadia", 2017, "1GKKRRKD0HJ100001", "Acadia Limited", 2016, ("Gauge Cluster", "2007–2016")),
    ("Chevrolet", "Silverado 1500", 2007, "1GCEK19Z07Z100001", "Silverado 1500 Classic", 0, ("Gauge Cluster", "2006–2007")),
    ("Chevrolet", "Silverado 1500", 2007, "1GCEC14X07Z100001", "Silverado 1500 Classic", 0, ("Gauge Cluster", "2006–2007")),
    ("Chevrolet", "1500 Silverado Pickup", 2007, "1GCEC19V07Z100001", "1500 Silverado Pickup", "Silverado 1500 Classic",
     ("Gauge Cluster", "2006–2007")),
    ("Chevrolet", "Silverado 1500 Classic", 2007, "1GCEC14X07Z600001", "Silverado 1500", 0, ("Gauge Cluster", "2007–2013")),
    ("GMC", "Sierra 1500", 2007, "1GTEC14V07Z100001", "Sierra 1500 Classic", 0, ("Gauge Cluster", "2006–2007")),
    ("GMC", "Sierra Classic", 2007, "1GTEC14X07Z600001", "Sierra 1500", 0, ("Gauge Cluster", "2007–2013")),
    ("Chevrolet", "Silverado 2500", 2007, "1GCHK23U07F100001", "Silverado 2500HD Classic", 0, ("Gauge Cluster", "2006–2007")),
    ("Chevrolet", "Silverado 3500", 2007, "1GCJK33D07F100001", "Silverado 3500 Classic", 0, ("Gauge Cluster", "2006–2007")),
    ("GMC", "Sierra 2500", 2007, "1GTHK23U07F100001", "Sierra 2500HD Classic", 0, ("Gauge Cluster", "2006–2007")),
    ("GMC", "Sierra 3500", 2007, "1GTJK33D07F100001", "Sierra 3500 Classic", 0, ("Gauge Cluster", "2006–2007")),
    # pickups listed by their number alone, no VIN (§54.1)
    *[(make, listed, year, "", listed, rows, sign) for make, listed, year, rows, sign in (
        ("Chevrolet", "1500 Pickup", 1995, "C/K 1500", "Chevy C/K OBS Truck"),
        ("Chevrolet", "Pickup 1500 Series", 1998, "C/K 1500", "Chevy C/K OBS Truck"),
        ("Chevrolet", "1500 Pickup", 1999, "Silverado 1500", ("Headlights", "1999–2002")),
        ("Chevrolet", "1500 Ext Cab", 1998, "C/K 1500 ext cab", "Chevy C/K OBS Truck"),
        ("Chevrolet", "1500 Ext Cab", 2000, "Silverado 1500 ext cab", ("Headlights", "1999–2002")),
        ("Chevrolet", "1500 crew Cab", 2003, "Silverado 1500 crew cab", ("Headlights", "2003–2006")),
        ("Chevrolet", "2500 Pickup", 1994, "C/K 2500", "Chevy C/K OBS Truck"),
        ("Chevrolet", "2500 Hd", 2006, "Silverado 2500HD", "Chevy Silverado HD (GMT800 HD)"),
        ("Chevrolet", "3500 Pickup", 2000, "C/K 3500", "Chevy C/K OBS Truck"),
        ("GMC", "1500 Pickup", 1990, "Sierra 1500", "GMC Sierra (C/K)"),
        ("GMC", "2500 Pickup", 1998, "Sierra 2500", "GMC Sierra (C/K)"),
        ("GMC", "2500 Hd", 2002, "Sierra 2500HD", "GMC Sierra HD (GMT800 HD)"),
        ("GMC", "3500 Pickup", 1999, "Sierra 3500", "GMC Sierra HD (1999–2000 HD (GMT400 carry-over or GMT800))"),
        ("Dodge", "2500 Pickup", 2018, "Ram 2500", ("Headlights", "2013–2018")),
        ("Dodge", "D2500", 2004, "Ram 2500", ("Headlights", "2003–2005")),
        ("Dodge", "3500 Pickup", 2001, "Ram 3500", ("Headlights", "1994–2002")),
        ("Ford", "500", 2006, "Five Hundred", "Ford Five Hundred"))],
    ("Cadillac", "CTS", 2014, "1G6DE5E50E0100001", "CTS", 2013, ("Tail Lights", "2008–2013")),
    ("Ford", "F-150", 2004, "2FTRF17W04C100001", "F-150 Heritage", 2003, ("Gauge Cluster", "1997–2003")),
    ("Ford", "Explorer", 2001, "1FMYU60E01U100001", "Explorer Sport", 0, ("Headlights", "2001–2003")),
    ("Ford", "Explorer", 2003, "1FMZU70E03U100001", "Explorer Sport", 2001, ("Headlights", "2001–2003")),
    ("Ford", "Explorer", 2003, "1FMZU67E03U100001", "Explorer Sport Trac", 0, ("Headlights", "2001–2005")),
    ("Ram", "1500", 2019, "1C6RR7LG0KS500001", "1500 Classic", 0, GEN4),
    ("Dodge", "1500 Pickup", 2021, "1C6RR6GG0MS500001", "1500 Pickup", "Ram 1500 Classic", GEN4),
    ("Jeep", "Compass", 2017, "1C4NJCBA0HD100001", "Compass", 2016, ("Tail Lights", "2014–2016")),
    ("Pontiac", "Montana", 2005, "1GMDV33L05D100001", "Montana SV6", 0, ("Headlights", "2005–2009")),
    ("Hyundai", "Sonata", 2012, "KMHEC4A40CA000001", "Sonata Hybrid", 0, ("Alternator", None)),
    ("Hyundai", "Sonata", 2015, "KMHEC4A40FA100001", "Sonata Hybrid", 2014, ("Gauge Cluster", "2011–2014")),
    ("Kia", "Optima", 2012, "KNAGM4AD0C5000001", "Optima Hybrid", 0, ("Alternator", None)),
    ("Kia", "Optima", 2016, "KNAGM4AD0G5000001", "Optima Hybrid", 2015, ("Gauge Cluster", "2011–2015")),
    ("Volkswagen", "Tiguan", 2018, "WVGAV7AX0JK000001", "Tiguan Limited", 2017, ("Tail Lights", "2012–2017")),
    ("Volkswagen", "Golf", 2006, "9BWFR61J064000001", "Golf", 2005, ("Gauge Cluster", "1999–2005")),
    ("Volkswagen", "Jetta", 1999, "3VWRA81H0XM000001", "Jetta", 1998, ("Gauge Cluster", "1998–1998")),
    ("Audi", "A4", 2009, "WAUDF48H09K000001", "A4", 2008, ("OEM Xenon", None)),
    ("BMW", "328i", 2012, "WBADW3C50CE000001", "328i", 2011, ("OEM LED/Adaptive", None)),
    ("BMW", "328i", 1999, "WBABF8330XE000001", "328i", 1998, ("Instrument Cluster", "1992–1998")),
    ("BMW", "325Ci", 2006, "WBABW33476P000001", "325Ci", 2005, ("Instrument Cluster", "1999–2005")),
    ("Mercedes-Benz", "C250", 2015, "WDDGJ4HB0FG000001", "C250", 2014, ("OEM LED Headlights", None)),
    ("Mercedes-Benz", "CLK320", 2003, "WDBLK65G03T000001", "CLK320", 2002, ("Headlights", "1998–2002")),
    ("Mercedes-Benz", "E320", 2003, "WDBJH65J03X000001", "E320", 2002, "Mercedes-Benz E-Class"),
    ("Land Rover", "Discovery", 1999, "SALJY1240XA000001", "Discovery", 1998, "Land Rover Discovery"),
    ("Volvo", "S40", 2004, "YV1VS27504F000001", "S40", 2003, ("Headlights", "2001–2003")),
    ("Volvo", "S40", 2004, "YV1MS382042000001", "S40", 2005, ("Headlights", "2005–2007")),
    ("Saab", "9-3", 2003, "YS3DF75K037000001", "9-3", 2002, ("Headlights", "1999–2002")),
    ("Volkswagen", "Jetta", 2005, "3VWRF71K05M600001", "Jetta", 2006, ("Gauge Cluster", "2006–2008")),
    ("Kia", "Optima", 2006, "KNAGE123065000001", "Optima", 2007, ("Headlights", "2007–2008")),
    ("Kia", "Spectra", 2004, "KNAFE121045000001", "Spectra", 2005, ("Headlights", "2005–2006")),
    ("Ford", "F-250", 1997, "1FTHX25H0VEA00001", "F-250 HD", 0, "Ford F-250 / Super Duty"),
    ("Ford", "F-250", 1997, "1FTHX2760VKA00001", "F-250", "F-250 Light Duty", LIGHT),
    ("Ford", "F-250", 1998, "", "F-250", "F-250 Light Duty", LIGHT),
    ("Ford", "F-250", 1999, "1FTPX28L0XKA00001", "F-250", "F-250 Light Duty", LIGHT),
    ("Ford", "F-250", 1999, "1FTNX20L0XEA00001", "F-250 Super Duty", 0, ("Gauge Cluster", "1999–2004")),
    ("Hyundai", "Elantra", 2010, "KMHDB8AE0AU000001", "Elantra Touring", 0, "Hyundai Elantra Touring"),
    ("Hyundai", "Elantra", 2013, "KMHD35LE0DU000001", "Elantra GT", 0, "Hyundai Elantra GT"),
    ("Hyundai", "Elantra", 2013, "KMHDH6AE0DU000001", "Elantra Coupe", 0, "Hyundai Elantra Coupe"),
    ("Hyundai", "Genesis", 2013, "KMHHT6KD0DU000001", "Genesis Coupe", 0, "Hyundai Genesis Coupe"),
    # §42.4: listed under the name of another car of the family
    ("Hyundai", "Elantra", 2019, "KMHH35LE0KU100001", "Elantra GT", 0, ("Headlights", "2018–2020")),
    ("Nissan", "Versa", 2015, "3N1CE2CP0FL100001", "Versa Note", 0, ("Headlights", "2014–2016")),
    ("Toyota", "Prius", 2012, "JTDKDTB30C1100001", "Prius C", 0, "Toyota Prius C"),
    ("Toyota", "Prius", 2013, "JTDZN3EU0D3100001", "Prius V", 0, "Toyota Prius V"),
    ("Toyota", "Camry", 2007, "4T1CE30P07U100001", "Camry Solara", 0, ("Headlights", "2007–2008")),
    ("Toyota", "Yaris", 2019, "3MYDLBYV0KY100001", "Yaris", "Yaris iA", "Toyota Yaris iA / Yaris Sedan"),
    ("Mitsubishi", "Outlander", 2015, "4A4AP3AU0FE100001", "Outlander Sport", 0, ("Headlights", "2011–2015")),
    ("Land Rover", "Range Rover", 2006, "SALSF25406A100001", "Range Rover Sport", 0, ("Headlights", "2006–2009")),
    ("Land Rover", "SPT", 2011, "SALSH2E40BA100001", "SPT", "Range Rover Sport", ("Headlights", "2010–2013")),
    ("Land Rover", "Rover Spt", 2015, "SALWR2VF0FA100001", "Rover Spt", "Range Rover Sport", ("Headlights", "2014–2017")),
    ("Land Rover", "Disco Spt", 2016, "SALCP2BG0GH100001", "Disco Spt", "Discovery Sport", "Land Rover Discovery Sport"),
    ("Volkswagen", "Jetta", 2009, "3VWTZ71K09M100001", "Jetta SportWagen", 0, ("Headlights", "2009–2009")),
    ("Volkswagen", "Jetta TDI", 2013, "3VWPP7AJ0DM100001", "Jetta TDI", "Jetta SportWagen", ("Headlights", "2010–2014")),
    ("Volkswagen", "Jetta", 2013, "3VWPP7AJ0DM100001", "Jetta SportWagen", 0, ("Headlights", "2010–2014")),
    ("Volkswagen", "Golf", 2016, "3VWC17AU0GM100001", "Golf Sportwagen", 0, ("Headlights", "2015–2017")),
    ("Volkswagen", "Golf", 2018, "3VWH17AU0JM100001", "Golf Alltrack", 0, ("Headlights", "2018–2019")),
    ("BMW", "535i", 2010, "WBASN2C50AC100001", "535i GT", 0, "BMW 5 Series Gran Turismo"),
    ("BMW", "550i", 2011, "WBASN4C50BC100001", "550i GT", 0, "BMW 5 Series Gran Turismo"),
    ("BMW", "328i", 2015, "WBA8Z5C50FD100001", "328i GT", 0, "BMW 3 Series Gran Turismo"),
    ("Honda", "Accord", 2011, "5J6TF1H50BL100001", "Accord Crosstour", 0, "Honda Crosstour"),
    ("Ford", "Escort", 2000, "3FAKP1130YR100001", "Escort ZX2", 0, "Ford Escort ZX2"),
    ("Ford", "Explorer", 2007, "1FMEU53807U100001", "Explorer Sport Trac", 0, ("Headlights", "2007–2010")),
    ("Subaru", "Legacy", 2008, "4S4BP61C087100001", "Legacy Outback", 0, "Subaru Outback"),
    ("Chevrolet", "Lumina", 1991, "1GNCU06D0MT100001", "Lumina APV", 0, "Chevrolet Lumina APV"),
    ("Chevrolet", "Lumina APV", 1998, "2G1WN52K0W9100001", "Lumina", 0, "Chevrolet Lumina"),
]
# The other body of the same name and year: name and rows stay as they were.
OTHERS = [
    ("Nissan", "Rogue", 2014, "5N1AT2MT0EC700001", ("Headlights", "2014–2016")),
    ("Nissan", "Versa", 2012, "3N1CN7AP0CL800001", ("Gauge Cluster", "2012–2019")),
    ("Nissan", "Altima", 2013, "1N4AL3AP0DC100001", ("Headlights", "2013–2015")),
    ("Infiniti", "G35", 2007, "JNKBV61E07M700001", ("Gauge Cluster", "2007–2008")),
    ("Toyota", "Yaris", 2012, "JTDKTUD30CD500001", ("Headlights", "2012–2018")),
    ("Subaru", "Impreza", 2012, "JF1GJAC60CG000001", ("OEM Headlights", "2012–2013")),
    ("Chevrolet", "Cruze", 2016, "1G1BE5SM0G7200001", ("Headlights", "2016–2019")),
    ("Chevrolet", "Malibu", 2016, "1G1ZE5ST0GF100001", ("Tail Lights", "2016–2018")),
    ("Chevrolet", "Malibu", 2008, "1G1ZG57B084100001", ("Headlights", "2008–2012")),
    ("Chevrolet", "Malibu", 2004, "1G1ZS52F04F100001", "Chevrolet Malibu"),
    ("Chevrolet", "Impala", 2014, "2G1125S30E9100001", ("Gauge Cluster", "2014–2020")),
    ("Chevrolet", "Aveo", 2007, "KL1TD56607B700001", ("Headlights", "2007–2008")),
    ("Chevrolet", "Tahoe", 2000, "1GNEK13T0YJ100001", ("Gauge Cluster", "2000–2002")),
    ("GMC", "Yukon", 2000, "1GKEK13T0YJ100001", ("Gauge Cluster", "2000–2002")),
    ("GMC", "Acadia", 2017, "1GKKNLLS0HZ100001", ("Gauge Cluster", "2017–2024")),
    ("Chevrolet", "Silverado 1500", 2007, "1GCEK19J07Z500001", ("Gauge Cluster", "2007–2013")),
    ("Chevrolet", "Silverado 1500", 2007, "1GCEC14X07Z600001", ("Gauge Cluster", "2007–2013")),
    ("Chevrolet", "Silverado 1500 Classic", 2007, "1GCEC14X07Z100001", ("Gauge Cluster", "2006–2007")),
    ("Chevrolet", "Silverado 1500 Classic", 2007, "", ("Gauge Cluster", "2006–2007")),
    ("GMC", "Sierra 1500", 2007, "1GTEC19J07Z500001", ("Gauge Cluster", "2007–2013")),
    ("Chevrolet", "Silverado 2500", 2007, "1GCHK23K07F500001", ("Gauge Cluster", "2007–2014")),
    ("GMC", "Sierra 3500", 2007, "1GTJK33607F500001", ("Gauge Cluster", "2007–2014")),
    ("Cadillac", "CTS", 2014, "1G6AR5SX0E0100001", ("Tail Lights", "2014–2019")),
    ("Ford", "F-150", 2004, "1FTPW14504K100001", ("Gauge Cluster", "2004–2008")),
    ("Ford", "Explorer", 2001, "1FMZU63E01Z100001", ("Headlights", "1995–2001")),
    ("Ford", "Explorer", 2003, "1FMZU73E03Z100001", ("Headlights", "2002–2005")),
    ("Ram", "1500", 2019, "1C6SRFFT0KN500001", "Ram / Dodge Ram Truck (5th gen)"),
    ("Jeep", "Compass", 2017, "3C4NJDBB0HT600001", ("OEM LED Headlights", "2017–2024")),
    ("Pontiac", "Montana", 2005, "1GMDU03E05D100001", ("Headlights", "1999–2005")),
    ("Hyundai", "Sonata", 2015, "5NPE24AF0FH000001", ("Gauge Cluster", "2015–2017")),
    ("Kia", "Optima", 2016, "5XXGT4L30GG000001", ("Gauge Cluster", "2016–2018")),
    ("Volkswagen", "Tiguan", 2018, "3VV2B7AX0JM000001", ("Tail Lights", "2018–2024")),
    # §41: under the name Golf the years to 2006 are the old body's
    ("Volkswagen", "Golf", 2006, "WVWDR71K06W000001", ("Gauge Cluster", "2006–2006")),
    ("Volkswagen", "Jetta", 1999, "3VWSA29M0XM000001", ("Gauge Cluster", "1999–2005")),
    ("Audi", "A4", 2009, "WAULF78K09N000001", ("OEM Xenon", "2009–2016")),
    ("BMW", "328i", 2012, "WBA3A5C50CF000001", ("OEM LED/Adaptive", "2012–2015")),
    ("BMW", "328i", 1999, "WBAAM3330XF000001", ("Instrument Cluster", "1999–2005")),
    ("Mercedes-Benz", "C250", 2015, "55SWF4JB0FU000001", ("OEM LED Headlights", "2015–2018")),
    ("Mercedes-Benz", "CLK320", 2003, "WDBTJ65J03F000001", ("Headlights", "2003–2009")),
    ("Saab", "9-3", 2003, "YS3FB49S031000001", ("Headlights", "2003–2007")),
    ("Volkswagen", "Jetta", 2005, "3VWSK69M05M000001", ("Gauge Cluster", "1999–2005")),
    ("Kia", "Optima", 2006, "KNAGD126065400001", ("Headlights", "2005–2006")),
    ("Kia", "Spectra", 2004, "KNAFB121045300001", ("Headlights", "2000–2004")),
    ("Hyundai", "Elantra", 2013, "5NPDH4AE0DH000001", "Hyundai Elantra"),
    ("Hyundai", "Genesis", 2013, "KMHGC4DD0DU000001", "Hyundai Genesis Sedan"),
    # §42.4
    ("Hyundai", "Elantra", 2019, "5NPD84LF0KH100001", "Hyundai Elantra"),
    ("Nissan", "Versa", 2015, "3N1CN7AP0FL100001", ("Gauge Cluster", "2012–2019")),
    ("Toyota", "Prius", 2012, "JTDKN3DU0C5100001", "Toyota Prius"),
    ("Toyota", "Prius", 2016, "JTDKBRFU0G3100001", "Toyota Prius"),
    ("Toyota", "Camry", 2007, "4T1BE46K07U100001", "Toyota Camry"),
    ("Mitsubishi", "Outlander", 2015, "JA4AD3A30FZ100001", "Mitsubishi Outlander"),
    ("Land Rover", "Range Rover", 2011, "SALMF1D40BA100001", "Range Rover"),
    ("Volkswagen", "Jetta", 2009, "3VWRM71K09M100001", "Volkswagen Jetta / GLI"),
    ("Volkswagen", "Jetta", 2012, "3VWDP7AJ0CM100001", "Volkswagen Jetta / GLI"),
    ("Volkswagen", "Golf", 2016, "3VW217AU0GM100001", "Volkswagen Golf / GTI / R"),
    ("BMW", "535i", 2012, "WBAFR7C50CC100001", "BMW 5 Series"),
    ("BMW", "328i", 2015, "WBA3A5G50FN100001", "BMW 3 Series"),
    ("Honda", "Accord", 2011, "1HGCP2F30BA100001", "Honda Accord (7th/8th gen)"),
    ("Ford", "Escort", 2000, "3FAFP13P0YR100001", "Ford Escort"),
    ("Ford", "Explorer", 2007, "1FMEU73E07U100001", "Ford Explorer (3rd/4th gen)"),
    ("Subaru", "Legacy", 2008, "4S3BL616087100001", "Subaru Legacy"),
    ("Chevrolet", "Lumina", 1991, "2G1WL54T0M9100001", "Chevrolet Lumina"),
    ("Chevrolet", "Lumina APV", 1992, "1GNDU06L0NT100001", "Chevrolet Lumina APV"),
]

# ---- 1. each body: its name, whose rows, and a row that shows it -----------
check("sample VINs have 17 characters and the listed model year",
      not [c[:4] for c in BODIES + OTHERS
           if c[3] and (len(c[3]) != 17 or js._VIN_YEAR_CODES.get(c[3][9]) not in (c[2], c[2] - 30))])
bad = []
for make, listed, year, vin, name, rows, sign in BODIES:
    got = js._carryover_body(make, listed, year, vin)
    want = (name, rows if isinstance(rows, str) else name, rows if rows and isinstance(rows, int) else year)
    if got != want:
        bad.append((year, make, listed, vin, got, want))
        continue
    seen = sign_of(js.match_vehicle(got[2], make, got[1], vin=vin), sign)
    if seen != sign:
        bad.append((year, make, listed, vin, seen, sign))
check(f"{len(BODIES)} cars of the body the VIN names: name, rows and years", not bad, str(bad))
bad = []
for make, listed, year, vin, sign in OTHERS:
    got = js._carryover_body(make, listed, year, vin)
    seen = sign_of(js.match_vehicle(got[2], make, got[1], vin=vin), sign)
    if got != (listed, listed, year) or seen != sign:
        bad.append((year, make, listed, vin, got, seen, sign))
check(f"{len(OTHERS)} cars of the year's other body keep their name and rows", not bad, str(bad))


# ---- 2. every rule has a car above; every name keeps the yard's --------------
def applies(rule, case):
    make, names, y0, y1, vin_re, own, _rows = rule
    known = {js._squash_model_key(n) for n in [*names.split(";"), own] if n and n[0] != "="}
    return (case[0] == make and y0 <= case[2] <= y1 and js._squash_model_key(case[1]) in known
            and bool(re.match(vin_re, case[3]) if vin_re else not case[3]))


untested = [r[:6] for r in js._CARRYOVER_RULES if not any(applies(r, c) for c in BODIES)]
check(f"each of the {len(js._CARRYOVER_RULES)} rules has a car above", not untested, str(untested))
bad = []
for make, names, y0, y1, _re, own, _rows in js._CARRYOVER_RULES:
    for listed in names.split(";"):
        vins = [c[3] for c in BODIES if c[0] == make and y0 <= c[2] <= y1 and c[3]]
        for vin in vins or [""]:
            for year in range(y0, y1 + 1):
                got = js._carryover_body(make, listed, year, vin)[0]
                if own[:1] != "=" and got != listed and js._squash_model_key(listed) not in js._squash_model_key(got):
                    bad.append((year, make, listed, got))
check("a new name always contains the yard's, so a saved watch keeps its car (CLAUDE.md rule 6)", not bad, str(bad[:5]))

# ---- 3. what must not change a car ------------------------------------------
KEEP = [
    ("no VIN under the plain name", "Nissan", "Rogue", 2014, ""),
    ("no VIN under the plain name", "Nissan", "Versa", 2012, ""),
    ("a VIN of another model year", "Nissan", "Rogue", 2014, "JN8AS5MT0DW100001"),
    ("the year before", "Nissan", "Rogue", 2013, "JN8AS5MT0DW100001"),
    ("a masked VIN", "Nissan", "Rogue", 2014, "JN8AS5MT0EW******"),
    ("a wrong name is corrected by VIN only", "Chevrolet", "Silverado Classic", 2007, ""),
    ("another make's car of the same name", "Buick", "Classic", 2005, ""),
    ("a model without a rule", "Honda", "Civic", 2012, "19XFB2F50CE000001"),
    ("a bare number, a pickup or a van", "Chevrolet", "1500", 1994, ""),
    ("another make's 500", "Fiat", "500", 2015, ""),
    ("a 2500 of a year with two bodies", "Chevrolet", "2500 Pickup", 2000, ""),
    ("before the body", "GMC", "1500 Pickup", 1984, ""),
]
bad = [(why, js._carryover_body(*c)) for why, *c in KEEP if js._carryover_body(*c) != (c[1], c[1], c[2])]
check(f"{len(KEEP)} cars stay as listed", not bad, str(bad))
check("a name the VIN contradicts keeps its label and takes its year's rows",
      js._carryover_body("Ford", "F-150 Heritage", 2004, "1FTPW14504K100001") == ("F-150 Heritage", "F-150 Heritage", 2004),
      str(js._carryover_body("Ford", "F-150 Heritage", 2004, "1FTPW14504K100001")))
check("a car without a year passes through", js._carryover_body("Nissan", "Rogue", None, "") == ("Rogue", "Rogue", 0)
      and js._carryover_body("Nissan", "Rogue", "?", "") == ("Rogue", "Rogue", 0))


# ---- 4. in the scan itself --------------------------------------------------
def dec(make, model, year, body="", engine=""):
    return {"make": make, "model": model, "modelYear": str(year), "trim": "", "series": "", "trimQuality": "empty",
            "bodyClass": body, "driveType": "", "transmission": "", "engine": engine}


SUV = "Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)"
SCAN = [  # VIN, make, model, year, decode, published as, sign
    ("JN8AS5MT0EW100001", "Nissan", "Rogue", 2014, dec("NISSAN", "Rogue", 2014, SUV), "Rogue Select", ("Headlights", "2011–2013")),
    ("5N1AT2MT0EC700001", "Nissan", "Rogue", 2014, dec("NISSAN", "Rogue", 2014, SUV), "Rogue", ("Headlights", "2014–2016")),
    ("3N1BC1CP0CK200001", "Nissan", "Versa", 2012, dec("NISSAN", "Versa", 2012, "Hatchback/Liftback/Notchback"),
     "Versa", ("Gauge Cluster", "2007–2011")),
    ("1GCEC14X07Z600001", "Chevrolet", "Silverado 1500 Classic", 2007, dec("CHEVROLET", "Silverado", 2007, "Pickup"),
     "Silverado 1500", ("Gauge Cluster", "2007–2013")),
    ("", "Ford", "F-250", 1998, None, "F-250", LIGHT),
    # the VIN is another maker's vehicle: it says nothing about this Rogue
    ("JN8AS5MT0EW100002", "Nissan", "Rogue", 2014, dec("TOYOTA", "Camry", 2014, "Sedan/Saloon"), "Rogue",
     ("Headlights", "2014–2016")),
]
DEC = {c[0]: c[4] for c in SCAN if c[4]}
cars = [{"id": f"c{n}", "vin": c[0], "make": c[1], "model": c[2], "year": c[3], "row": "1", "dateAdded": ""}
        for n, c in enumerate(SCAN)]
saved = (js._decode_vpic_unique_parallel, js.fetch_vpic_decode)
js._decode_vpic_unique_parallel = lambda vins: [DEC.get(x) for x in vins]
js.fetch_vpic_decode = lambda vin: DEC.get(vin)
log = io.StringIO()
try:
    with contextlib.redirect_stderr(log), contextlib.redirect_stdout(io.StringIO()):
        out = {v["id"]: v for v in js.enrich_vehicles(cars, decode_vins=True)}
finally:
    js._decode_vpic_unique_parallel, js.fetch_vpic_decode = saved
for n, c in enumerate(SCAN):
    v = out[f"c{n}"]
    got = (v["make"], v["model"], v["year"], sign_of(v.get("_matches") or [], c[6]))
    check(f"scan: {c[3]} {c[1]} {c[2]} ({c[0][:8] or 'no VIN'}) is published as {c[5]}",
          got == (c[1], c[5], c[3], c[6]), str(got))
check("scan: the log counts the cars named by their VIN's body", "2 named by their VIN's body" in log.getvalue(),
      [x for x in log.getvalue().splitlines() if "vin model" in x])

print("\n" + ("ALL PASS" if not failures else f"{len(failures)} FAILURES: {failures}"))
sys.exit(1 if failures else 0)
