# Parts workstream — status (updated 2026-11-18, §28–31 on branch parts/next-block-1118, not merged; §26–27 merged 2026-11-18)

Owns: parts entries and gap curation in `scraper/junkyard_scraper.py`
(`_GAP_MECH`, `_gap_rows`, `_GAP_GENERIC_KEYS`, per-model blocks),
`scraper/parts_overlay.json`, `scraper/PARTS_GAPS_2026-11.md`,
`scraper/test_parts_gaps.py`.

## Rules specific to this work

- Every row has a basis: pull cost = median of the category across the 30
  published yard price lists; band = conservative used-OEM anchor consistent
  with audited rows of the same category. Write the basis in PARTS_GAPS.
- Options are `option`-flagged. Coupe/hatch rows use `body`, AWD rows `drive`.
- No engines, transmissions, catalytic converters, key fobs, ignition coils.
- Generation-split models (Civic, Cherokee) replace the base entry: add rows
  after the split, on the generation entries.
- Match lists that share a dict must list every spelling (the "grand
  caravan" lesson: 3,240 cars went dark when one spelling was dropped).
- Run `python3 scraper/test_parts_gaps.py` and `test_vpic_fixes.py` after
  each change. Measure with `scraper/interchange_coverage.py` (cars with no
  entry; cars matching only generic rows).

## Done

- §1–10: Altima, Camry, Civic, Focus, Malibu, Escape, Equinox, Sentra,
  Corolla, Elantra (model-specific rows).
- §11 breadth: 101 mid-volume models get generic rows; feed spellings routed
  (Ram, C/K, Caravan, Malibu/Classic). No-entry share 8.9% → 3.7%.
- §12 enthusiast audit: WRX/Impreza, Miata, 4Runner, Tacoma, Cherokee XJ.
- Overlay merge is window-aware (same name skipped only when years overlap).
- §13 measured block (2026-11-04, PARTS_GAPS §13): Camry 1992–2001, Accent
  2000–17, LeSabre 1992–2005, LaCrosse 2005–16, Corolla 1993–2002, Soul
  2010–19, done in measured order. Generic-only cars 43,010 (12.9%) →
  35,451 (10.6%); no-entry unchanged 12,298 (3.7%). New rows are bounded
  per generation with `_per_gen` (the splitter skips pump/compressor/motor
  names). Rows without a stated basis were left out and listed per model.
- §14 (owner go-ahead): the 56 §1–12 gap-block rows whose "fits" crossed a
  generation (pump, compressor, fan, throttle body, sunroof, AWD units,
  crossbars, Focus/Equinox mirrors, Malibu BCM) are split per generation by
  `_bound_gap_rows_per_generation` (153 rows). Every car's matched parts
  are unchanged; coverage unchanged (3.7% / 10.6%). Test guards it.
- §15 (owner: "go on the 776 rows"): every remaining crossing row on a
  GENERATION_BREAKS model is split per generation by
  `_bound_rows_per_generation`, which runs after `_apply_platform_families`
  (running it earlier dropped interchange notes). 776 → 2,346 rows; per-car
  parts, bands and sharedWith identical; coverage unchanged. Test asserts
  no row on any GENERATION_BREAKS model crosses a break.

- §16 (owner: "start the next parts block"): Focus 2000–07, Explorer
  1991–2001, Compass 2007–16, Rio 2001–17, Century 1986–2005, Aveo 2004–11
  (new GENERATION_BREAKS 2007/2009), Passat 1998–2011, Lucerne 2006–11, done
  in measured order. Generic-only 35,451 (10.6%) → 28,433 (8.5%); no-entry
  unchanged 12,298 (3.7%). No car lost or changed an existing part.

- §17 (owner: "go on facelifts"): `FACELIFT_BREAKS` for 24 high-volume
  models, each year cited in PARTS_GAPS §17. Appearance rows (lamps, grille,
  bumpers, fog/marker lights) are cut at those years: 75 → 152 rows.
  Per-car parts, bands and interchange notes are identical; coverage
  unchanged. A test guards it.

- §18 (owner: "start the next parts block"): Forte 2010–13, Regal
  1997–2004/2011–17, Tucson 2005–21, Sportage 2005–22, Spectra
  2000–03/2005–09, Legacy 1995–2004/2010–14, MKZ 2007–20, Elantra 2001–06,
  in measured order. Generations and facelifts were researched with cited
  sources first. Generic-only 28,344 (8.5%) → 24,111 (7.3%). New breaks:
  MKZ generation 2013; facelifts for Regal, Tucson, Sportage, Spectra,
  Legacy, MKZ, Elantra 2004. No car lost or changed an existing part.

- §19 (owner: "start the next parts block"): Galant 1999–2012, Grand Am
  1996–2005, Sorento 2003–09, Santa Fe 2001–06, MKX 2007–18, Five Hundred
  2005–07, Optima 2001–05/2007–10, CC 2009–17, in measured order, each
  researched with cited sources first. Generic-only 24,111 (7.3%) → 20,699
  (6.2%). New breaks: MKX generation 2016; facelifts for Galant, Sorento,
  Santa Fe, MKX, Optima, CC. No car lost or changed an existing part.
- Breadth-pass entries (mkz, mkx, volkswagen cc …) are created after the
  §16–19 blocks; their rows go just before `_apply_consensus_evergreens()`.

- §20 (owner: "start the next parts block"): Malibu 1997–2003, Tribute
  2001–11, Uplander 2005–09, Mazda5, Lexus ES 1992–2006, Aura (overlay),
  Windstar, Savana, researched with cited sources first. Generic-only
  20,699 (6.2%) → 17,792 (5.4%). New breaks: Mazda5 2012 and Windstar 1999
  generations; facelifts for Malibu 2000, Tribute, Mazda5, ES, Windstar,
  Savana. Fixed the Chevrolet Classic routing (own N-body entry). No car
  lost or changed an existing part.
- Overlay-created entries (Aura, es 300 …) take their rows in
  `parts_overlay.json`; §20 code sits just before
  `_apply_consensus_evergreens()` so breadth-pass entries exist.

- §21 (owner: "start the next parts block"): Mariner, Fiat 500, Spark,
  Juke, Sable, Stratus, Mustang S197, Transit Connect, researched with cited
  sources first. Same-inventory generic-only 17,864 (5.4%) → 15,325 (4.6%).
  New breaks: Mariner 2008, Spark 2016, Stratus 2001 generations;
  facelifts for Spark, Juke, Sable, Stratus, Mustang 2013, Transit Connect.
  Fixed routing: Fiat 500L/500X get their own evergreen-only entries; the
  500e and Spark EV get empty entries (no gas-car rows on EVs). Stratus
  2001–05 rows are sedan-gated (the coupe is a different car).
- Empty entries are a supported "suppressor": the specificity guard drops
  the broader keyword, and an entry with no rows produces no card.
- Measuring across a mid-block scan: compare HEAD and working tree on the
  same inventory (a measure script that takes the scraper path).

- §23 (owner: "go on facelifts"; facelift follow-ups, PARTS_GAPS §23):
  23.1 Grand Caravan 1999/2005/2011, Odyssey 2002/2008/2014/2021,
  Expedition 1999/2015/2022, Town & Country 2005/2011, each year cited.
  23.2 Silverado/Sierra 2003/2016/2022, Ram 1500 and HD 2006/2013, BMW 3
  2002/2004/2009/2011/2016/2023 (sedan and coupe LCIs), Maxima
  1997/2002/2007/2012/2019. Per car: only `fits` narrowed (1,027 + 7,537
  cars); coverage unchanged. Tail-only revisions (Ram 2007) are not cuts.
  Found, not fixed: Dodge "Ram Van"/"Ram Wagon" listings match the Ram
  pickup entry (PARTS_GAPS §23.2).
  23.3 Ranger 1989/2001/2006, Traverse 2013/2022, Pathfinder 2002/2008/2017
  (1,665 cars narrowed). Suburban: no confirmed year, left out.
  Single-component years (grille-only, tail-only) are not cuts.
  23.4 TrailBlazer 2006/2024, Pilot 2006/2012/2019, Liberty 2005 (3,544
  cars narrowed). Tahoe and Yukon: no line-wide year confirmed, left out.
  23.5 Edge 2011/2019, Charger 2015, Dakota 1991/2008, Grand Cherokee
  1996/2004/2008/2014/2017 (120 cars narrowed). §23 total: 21 keys, 13,893
  cars with a narrowed lamp window, no other per-car change, coverage
  unchanged.

- §22 (owner via hub: "Ensure everything is at speed"): Milan, Encore,
  Captiva Sport, Park Avenue, Scion xB 2nd gen, Sonata EF, JX35/QX60, Escort,
  researched with cited sources first. Same-inventory generic-only 15,399
  (4.6%) → 13,030 (3.9%); no entry 12,409 → 12,375. New breaks: Park Avenue
  and Escort generations 1997; appearance cuts for Milan, Encore, Park
  Avenue, xB, Sonata 2002, QX60, Escort. Routing: Encore GX own entry;
  Captiva, JX and ZX2 listings now match (ZX2 has its own entry).
- §22.10 hybrid gate (owner go 14:28): alternator, starter and belt A/C
  rows dropped on hybrid listings (86 combos, 0 gas cars changed). Cited
  exceptions: Civic/Accord Hybrid and Vue Hybrid keep the starter; gm-gen4-truck still
  catches Yukon/Escalade Hybrid (reported to the hub Phase 0).

- §23.6 (hub, accuracy fix, rule 3; PARTS_GAPS §23.6): routing.
  Ram Van / Ram Wagon / B-vans get their own 1994–97 / 1998–2003 entries
  (no pickup rows; lamps, mirrors, fuel pump, A/C option, evergreens with
  power windows option); Ram C/V (cargo Grand Caravan) off the pickup
  entry (evergreens only). Silverado/Sierra 2500/3500/HD get per-HD-
  generation entries (1999–2000, 2001–06, 2007–14, 2015–19, 2020–24):
  evergreens plus headlights only where a GM part number lists the HD
  (GMT800 2003–06, Sierra 2001–06, GMT900 2007–14). 2007 Classic → GMT800
  rows. `gm-gen3-truck`/`gm-gen4-truck` apps and verified groups use
  explicit light-duty spellings (no `Silverado*`/`Sierra*` prefix).
  1,140 cars changed, all 1500s unchanged. Generic-only 13,893 (4.2%) →
  14,634 (4.4%) after §22.1–22.5 (HD/C/V now show generic rows instead
  of unsupported 1500/pickup rows); no entry 12,396 → 12,358. Open: HD tailgate / tow
  mirror / K2XX–T1XX HD rows need part-number bases; plain "Silverado" /
  "Sierra" listings can be unnamed HDs (528 cars, unchanged).

## For the parts session: 41 hand vg groups to re-check (from interchange, 2026-11-05)

Hub decision: nothing is hand-withdrawn. CURATION_SPEC §7.6 already withholds
these groups automatically from the payload once their cells are OEM-closed
(R1/R2 manifests); today no cell is closed, so nothing changes in the app.
Please re-check each against its stated basis (`scraper/PARTS_GAPS_2026-11.md`,
ENGINE_FAMILIES evidence) and decide whether the hand group itself should be
narrowed. The interchange session does not edit the parts table.

Source: toyota + mopar curation on oem-raw@50ac4a48 with every cell assumed
closed (hypothetical, never shipped), `_oem_contradictions` on main's hand
payload (467 hand vg groups; the hub run counted 468). Reproduced
2026-11-05 by the interchange session: 41 vg groups, 0 platform groups.
The last column counts member cells by the real split the OEM catalog prints
there (option_split = two or more numbers for the family's own engine, e.g.
4Runner/Tacoma 1996 alternators 27060-62180 and 27060-75170, both listing 2.7
and 3.4; conditional:trim/engine/plant/production = a printed condition).
Evidence gaps are not counted. Totals: option_split 240, conditional:trim 44,
conditional:engine 5, conditional:plant 1, conditional:production 1.

| group | apps | split cells |
|---|---|---|
| `mopar-pentastar/alternator#0` | Dodge Grand Caravan 2011-2020; Chrysler Town & Country 2011-2016; Chrysler Town And Country 2011-2016; Dodge Journey 2011-2019; Dodge Avenger 2011-2014; Chrysler 200 2011-2014 | option_split 13 |
| `mopar-pentastar/starter#0` | Dodge Avenger 2011-2014; Dodge Journey 2011-2014 | option_split 3 |
| `mopar-world24/alternator#0` | Chrysler Sebring 2007-2010; Chrysler 200 2011-2013; Dodge Avenger 2008-2013; Dodge Caliber 2007-2012; Jeep Compass 2007-2017; Jeep Patriot 2007-2017 | option_split 38 |
| `mopar-world24/starter#0` | Dodge Caliber 2007-2011; Jeep Compass 2008-2011; Jeep Compass 2015-2015; Jeep Patriot 2008-2011; Jeep Patriot 2015-2015; Chrysler Sebring 2007-2010; Dodge Avenger 2008-2010; Dodge Journey 2009-2010; Dodge Journey 2015-2015 | conditional:trim 3, option_split 8 |
| `mopar-47/alternator#0` | Dodge Durango 2001-2007; Jeep Grand Cherokee 2005-2006; Jeep Commander 2006-2009 | conditional:engine 4, conditional:trim 1, option_split 2 |
| `mopar-47/alternator#1` | Dodge\|Ram Ram* 2002-2008 | conditional:trim 4, option_split 2 |
| `mopar-37/alternator#0` | Jeep Liberty 2002-2005; Jeep Grand Cherokee 2005-2006; Jeep Commander 2006-2010 | conditional:trim 1, option_split 7 |
| `mopar-37/alternator#1` | Dodge\|Ram Ram* 2002-2008 | conditional:trim 4, option_split 2 |
| `jeep-40/alternator#0` | Jeep Cherokee 1991-1998; Jeep Comanche 1991-1992; Jeep Wrangler 1991-1998; Jeep Grand Cherokee 1993-1998 | conditional:engine 1, conditional:trim 15, option_split 7 |
| `jeep-40/alternator#1` | Jeep Wrangler 2001-2006 | conditional:trim 2 |
| `jeep-kl-24/alternator#0` | Jeep Cherokee 2014-2019; Jeep Cherokee Kl 2014-2019 | option_split 5 |
| `jeep-kl-24/starter#0` | Jeep Cherokee 2014-2018; Jeep Cherokee Kl 2014-2018 | conditional:trim 1, option_split 4 |
| `jeep-kl-32/alternator#0` | Jeep Cherokee 2014-2014; Jeep Cherokee 2017-2019; Jeep Cherokee Kl 2014-2014; Jeep Cherokee Kl 2017-2019 | option_split 4 |
| `mopar-magnum/alternator#0` | Dodge\|Ram Ram* 1994-1998; Dodge Dakota 1992-1998; Dodge Durango 1998-1998; Jeep Grand Cherokee 1993-1998 | conditional:trim 4 |
| `toyota-rz/alternator#0` | Toyota Tacoma 1995-1996; Toyota T100 1994-1996 | option_split 1 |
| `toyota-rz/alternator#1` | Toyota Tacoma 1997-1999; Toyota T100 1997-1998; Toyota 4Runner 1996-1999 | option_split 5 |
| `toyota-5vz/alternator#0` | Toyota Tacoma 1995-1996; Toyota Tacoma 1998-1999; Toyota T100 1995-1998; Toyota 4Runner 1998-1998; Toyota Tundra 2000-2000 | option_split 4 |
| `toyota-5vz/alternator#1` | Toyota 4Runner 1996-1998; Toyota T100 1997-1998; Toyota Tacoma 1997-1999; Toyota Tundra 2000-2002 | option_split 8 |
| `toyota-5vz/alternator#2` | Toyota 4Runner 1999-2002; Toyota Tacoma 2000-2004; Toyota Tundra 2000-2002 | option_split 3 |
| `toyota-5vz/alternator#3` | Toyota Tundra 2003-2004 | option_split 2 |
| `toyota-5s/alternator#0` | Toyota Camry 1997-2001; Toyota Solara 1999-2001; Toyota Camry Solara 1999-2001 | option_split 8 |
| `toyota-1mz/alternator#0` | Toyota Camry 1997-2001; Lexus ES 300 1997-2001 | option_split 5 |
| `toyota-3mz/alternator#0` | Lexus ES 330 2004-2006; Lexus RX 330 2004-2006; Toyota Camry 2004-2004; Toyota Highlander 2004-2007 | option_split 5 |
| `toyota-3mz/alternator#1` | Lexus RX 330 2004-2006; Toyota Sienna 2004-2006 | option_split 3 |
| `toyota-2gr/alternator#0` | Toyota Camry 2007-2017; Toyota Avalon 2005-2018; Toyota Highlander 2008-2013; Toyota RAV4 2009-2010; Toyota Venza 2009-2015; Lexus ES 350 2007-2018; Lexus RX 350 2007-2009 | option_split 26 |
| `toyota-2az/alternator#0` | Toyota Camry 2004-2006; Toyota Highlander 2004-2007; Toyota RAV4 2004-2005; Toyota Solara 2004-2008; Toyota Camry Solara 2004-2008; Scion tC 2005-2010; Toyota Scion tC 2005-2010 | option_split 15 |
| `toyota-2az/alternator#1` | Toyota Camry 2007-2009; Toyota Matrix 2009-2013; Toyota Corolla 2009-2010 | conditional:plant 1, option_split 4 |
| `toyota-2az/starter#0` | Toyota RAV4 2004-2005 | option_split 2 |
| `toyota-2az/starter#1` | Toyota RAV4 2006-2008 | conditional:trim 2, option_split 1 |
| `toyota-2ar/alternator#0` | Scion tC 2011-2016; Toyota Scion tC 2011-2016; Toyota Camry 2012-2015; Toyota RAV4 2009-2012 | conditional:trim 6, option_split 4 |
| `toyota-1zz/alternator#0` | Toyota Corolla 2003-2008; Toyota Matrix 2003-2008; Pontiac Vibe 2003-2008; Toyota Celica 2000-2005; Toyota MR2 Spyder 2000-2005 | option_split 17 |
| `toyota-2zr/alternator#0` | Scion xD 2008-2009; Toyota Scion xD 2008-2009; Toyota Corolla 2009-2009 | option_split 1 |
| `toyota-2uz/alternator#0` | Toyota Tundra 2003-2009; Toyota Sequoia 2003-2009 | option_split 12 |
| `toyota-1gr/alternator#0` | Toyota Tacoma 2005-2015; Toyota 4Runner 2003-2009; Toyota FJ Cruiser 2007-2010; Toyota Tundra 2006-2010 | option_split 8 |
| `toyota-4a/alternator#0` | Toyota Corolla 1993-1997 | option_split 5 |
| `toyota-4a/starter#2` | Toyota Corolla 1997-1997 | option_split 1 |
| `toyota-3s/alternator#1` | Toyota Celica 1987-1987 | conditional:trim 1 |
| `toyota-1nz/alternator#3` | Scion xB 2004-2006; Toyota Scion xB 2004-2006 | option_split 3 |
| `toyota-1nz/alternator#4` | Scion xA 2005-2006; Toyota Scion xA 2005-2006 | conditional:production 1 |
| `toyota-rav4-1/alternator#0` | Toyota RAV4 1996-1997 | option_split 1 |
| `toyota-rav4-1/alternator#1` | Toyota RAV4 1998-2000 | option_split 1 |

### Parts re-check of the 41 vg groups (2026-11-06)

Every group's basis is an aftermarket application list (one reman unit
published for all members). Against the OEM splits:
- **option_split (most groups):** the basis holds for what the app claims.
  "Verified fit" says "cross-checked against public part-number fitment data
  … Still match the part number at the yard", and the alternator note says
  "match amperage, pulley and plug … options packages used higher-amp units".
  The OEM's two numbers for one engine (e.g. 100A vs 130A) are that option
  case. No change.
- **conditional:trim / engine:** the same reasoning (trim-dependent amperage
  or starter nose; engine is gated by the decode). No change.
- **`toyota-1nz/alternator#4` (xA 2005–06, production):** the condition is
  "From 8/03" (27060-21140-84), and every 2005–06 xA was built after it, so
  the split never applies inside the group. No change.
- **`toyota-2az/alternator#1` (plant): basis does not cover it.** Toyota lists
  27060-37041 "Japan Built" for the 2009–10 Corolla (incl. 2.4) besides the
  100A units (toyotapartsnow, oem-raw). Recommended narrowing: drop Corolla
  2009–2010 from this group. **Not done here:** `test_interchange.py` (P0.5)
  asserts "2009 Matrix <-> 2010 Corolla 2AZ alternator stays Verified", which
  is interchange-owned. Handed to the hub to route to the interchange
  session.
  - **Interchange check (2026-11-06): the split is 1.8L only; group left
    as is, P0.5 test unchanged.** oem-raw (toyotapartsnow, list page
    `/parts-list/2010-toyota-corolla/charging-starting/alternator`):
    27060-37041 "Japan Built" is a current-layout row printing every trim
    (Base, LE, S, XLE, XRS) and both engines, i.e. the model-level list. Its
    own predecessor 27060-37040 (same page, catalog-only layout, which prints
    chassis codes) is "1.8L L4 | 2ZRFE; ZRE142" only. Every 2AZ number on the
    Corolla/Matrix pages names chassis AZE141: 27060-0H111 (Corolla 09-13,
    Matrix 09-14; also the group's stated basis 27060-0H111-84), 0T041,
    0T040, 0H110. Lots (inventory_live + vin_decodes, 2026-11-06): 569
    2009-10 Corollas; all 98 decoded Japan-built (VIN `J…`) cars are 1.8L,
    and all 5 decoded 2.4L cars are North-American built (VIN `1…`/`2…`).
    So "Japan Built" separates 1.8L cars, which this group does not contain.
    Reopen if a Japan-built 2.4L Corolla, or a 37041 row naming AZE141,
    turns up.

## How to measure

`interchange_coverage.py` measures engine-family donors, not generic-only.
The generic-only count re-matches every distinct year/make/model in
`docs/data/inventory_live.json` with `js.match_vehicle` and applies
`mine_coverage_gaps.is_generic_only` (≈15 s). The miner is offline-only now
(no eBay page fetching).

## Open for the owner

- Models without GENERATION_BREAKS entries keep whole-entry spans; adding
  breaks for more models would let the §15 pass bound them too.
- `mine_coverage_gaps.py`: the eBay page fetcher is removed (2026-11-04);
  the script is offline-only. `--no-fetch` and `--categories` are still
  accepted as no-ops so `coverage-mine.yml` keeps working. The gap ranking
  and JSON output are identical to the old `--no-fetch` run. Hub: the
  workflow's `pip install requests beautifulsoup4` step is no longer needed
  (workflow file not touched here).

## §24 sensors (2026-11-06, owner via hub: "have we paid attention to sensors?")

- **24.1, federal-mandate rows** on every light-vehicle entry that already
  ships rows. Heavy-duty entries are excluded.
  - ABS/ESC pump + module, MY2013+ (FMVSS 126): 62,176 lot cars.
  - Backup camera, MY2020+ (FMVSS 111): 1,194 lot cars.
  - Both count as generic in coverage metrics.
- **24.2, ADAS rows on 15 entries.** Every name says "match part #; needs
  calibration after install". Cells and sources are in PARTS_GAPS §24.2.
  - Standard (ranked): Corolla 2017–20, RAV4 2017, CR-V 2020 radar + camera;
    Fusion 2019–20 blind spot.
  - Everything else is option ("if equipped", $0 rank) with a spot-it hint.
  - Existing Altima/Elantra/Sonata/Maxima radar rows re-flagged option.
  - Lot reach: 9,955 cars show an ADAS row; 1,139 have a ranked one.
- **Not done (no basis or not researched):**
  - TPMS (indirect systems on some makes; 315/433 MHz per make);
  - MAF (speed-density engines);
  - parking sensors, rain/light sensors, 360 cameras;
  - ADAS cells where the source doesn't name the sensor type (list in §24.2).
- **App note (not Parts' file):** `docs/app.js` shows the `verify` hint only
  on "if equipped" rows. That's why the calibration note is in the row name.

## Next

1. Sensors follow-up: research the not-researched ADAS cells (§24.2 list) and parking/rain sensors per model. Needs a source that names the sensor (not reachable on 2026-11-18, see §29–31 above).
2. Next by generic-only cars (2026-11-18, after §31): Silverado 2500 (332;
   HD rows need part numbers, §23.6), Altima 1998–2001 (219), Lumina (214;
   sedan and APV records mixed), Sentra 1995–2001 (209), RDX (195),
   Endeavor (191), Sunfire (190), Renegade (189), Cube (187), Outlook
   (181). Same §26 rule (a catalog number per window). The Fiat 500L/500X
   and Encore GX still have no catalog records.
3. §28 follow-ups (hub decision): "match part #" names on the 45 confirmed
   multi-number §13–22 rows; the same number audit for the evergreen
   alternator/starter rows; a crawl seeded on the 32 no-number windows
   (§28.3).
4. Facelifts still open: Murano, Sienna, Forester, Journey, Express,
   CR-V 2010/2015/2020, Suburban/Tahoe/Yukon, and an editorial cite for the
   §30 years. `GENERATION_BREAKS["chrysler 200"] = [2015]` once a source
   page can be read (the 2015 car is a new generation).
5. When the daily email's "Most searched parts / cars (7 d)" has a week of
   data, let it reorder the list. Re-measure after each model.

## 2026-11-12 (hub): Xterra parts list is thin and spans generations; owner-community leads
- Today the app flags 5 parts for first gen Xterras and 6 for second gen. The roof rack, side steps, tail lights, diff-lock switch and center console rows all say "fits 2000–2015", which spans the 2000–04 and 2005–15 generations. Those parts are not the same across generations: split the rows by generation or state the basis (rule 3).
- Leads from an r/XTerra owner thread ("What parts to grab at the junkyard?", 2026-11-12). These are leads, NOT a fitment basis; each needs its own stated basis and price before a row is added:
  second gen (2005–15): roof gear basket and lid (owners report no longer sold new), IPDM relay box (owners prefer the later black revision), rear seat-bottom latch with pull loop, under-seat subwoofer (premium audio: option), roof lights and covers (Off-Road / Pro-4X: option), ECM, door lock actuators, window regulators, cam/crank sensors, ignition coils, evap canister, wiper and light stalks (markings wear off), sun visors, rear door latches, rear cupholder, first-aid kit.
- Option parts stay flagged `option` with $0 to ranking.

## §25 truck generation audit (2026-11-12, hub task; branch `parts/gen-splits-trucks`, not merged)

- Done (PARTS_GAPS §25): Xterra's five rows gated to 2005–15 (Nissan numbers
  differ per generation); Tacoma 3rd gen, Ranger 2019 gen and Cherokee KL
  windows end at 2023 (2024 = new Tacoma/Ranger generations, KL ended);
  Ranger 1998–2011 pieces no longer say "fits 1998–2018". Narrowing only.
- Hub decision 2026-11-12: 1st gen Xterra rows added with the pre-split
  anchor bands, only for the cited years: tail lights 2001–04 (OEM),
  side steps 2001–04, roof rack 2000–04, console lid 2000–02 (search
  excerpts). No 1st gen diff-lock switch. The 2024 Tacoma gets no card.
- Missing fitment: 2000 tail lights and steps, 2003–04 console lid.
- Excerpt-only bases (upgrade when catalog hosts are reachable): every
  Xterra row except the tail lights.
- eBay: the new rows get their own query keys (`xterra|<name>|<window>`),
  but no keyset exists (ops/ebay.md), so anchors stay until keys exist.
- Unresolved: Xterra rack/steps standard vs option on 2nd gen trims;
  in-window mid-cycle leads (XJ 1997 interior, Tacoma 2001, Xterra 2009).
- Network: www.nissanpartsdeal.com and parts.nissanusa.com do not resolve
  from cloud sessions (not on the allowlist). §25.1 uses search excerpts
  for everything except the tail lights. Allowing those hosts would let a
  session cite catalog pages directly.
- Owner-thread Xterra leads (2026-11-12 section above): none added. None
  has a price basis; several are also excluded by rule (ignition coils)
  or are option content needing their own source (subwoofer, roof lights).
- Not this workstream's file: Tacoma has no `MODEL_GENERATIONS` row
  (the interchange/model-generation table). Worth adding (1995–2004,
  2005–15, 2016–23, 2024+) so lifespan and part-first windows agree.
- No app change needed; goes live with the next scan after merge.

## 2026-11-13 — notable trims read the trim gates (design/notable-trims)

The app now badges a car with a model's trim gate word ("XT", "TRD Pro",
"Raptor") when the car's usable VIN trim names it, and the Cars Filters get
a Trim control from the same words. The words are derived from this
table's NON-option `trim` gates (scan field `notableTrims`, see
ops/data.md), so a new trim gate here becomes a badge and a filter option
with the next scan, and removing one removes them. Option-only gates do
not count. No parts rows or gating were changed.
- Gap the owner asked about: the Outback has no XT gate (its only trim
  gate is "Wilderness", 2022+), so the 11 Outbacks that decode as XT on
  11-13 get no badge and the Outback has no XT filter option. Same for
  Legacy Outback rows filed under "legacy" (gates "gt"/"spec" only).
  Recommendation: add 2005–09 Outback XT rows (turbo, top-mount
  intercooler, hood scoop) with a stated basis (the XT shares the Legacy
  GT's EJ255; cite the part numbers), gated `["XT"]`. The Tacoma also has
  no TRD Pro / TRD Off-Road gate (the "TRD Pro" gate is the 4Runner's).
- Odd words the derivation surfaces, all from existing non-option gates:
  Camry/Escape "Hybrid" (battery pack rows), Sonata/4Runner/BRZ "Limited",
  Accord/Fusion/Elantra "Sport", GR86 "Premium", VW "R"/"Autobahn". If any
  of those is not a real trim split for parts, the gate itself is the
  thing to revisit.
- 2026-11-13 hub follow-up: `NOTABLE_TRIM_LABELS` (junkyard_scraper.py),
  a separate LABEL list merged into notableTrims after the gate words.
  Labels only: a word there adds no parts row, confirms no gated row and
  changes no value (match_vehicle output identical to main on 37,407
  combinations with the list in place). Kept, each seen in this repo's own
  decodes for that model on 11-13: Outback XT (11 cars), Cherokee
  Trailhawk (24), Grand Cherokee Trailhawk (3), Liberty Renegade (82),
  Silverado 1500 Trail Boss (3). Dropped, the decode never produces them
  for the model: Baja Turbo, Tacoma TRD Pro / TRD Off-Road / PreRunner /
  X-Runner, Tundra TRD Pro, FJ Cruiser Trail Teams, Ranger FX4, F-150
  Lightning / Harley-Davidson, Sierra 1500 AT4, Frontier Nismo, Explorer
  ST (its only hit is "ST-Line", an appearance package; the app no longer
  reads "<word>-Line" as the word).
- 2005–06 Outbacks decoding "2.5GT" / "2.5GT Limited" (21 cars): VINs
  4S4BP67C / 4S4BP68C, same BP body and engine code "C" as the 2007–09
  "XT Limited" (4S4BP63C), with the 5-speed automatic or 5MT the NA 2.5i
  did not have then. They look like Outback XTs under the Legacy GT name.
  Not badged (the label is "XT"; "GT" is not an Outback word). If wanted:
  a label alias "2.5GT" -> "XT" for 2005–06 Outbacks, with a basis.

## 2026-11-13 — trim gates no longer confirmed from multi-trim decodes (hub follow-up 3)

Bug under rule 3: `match_vehicle` VIN-confirmed a trim-gated row when the
gate word appeared anywhere in the usable decode, including decodes that
list several trims ("Sport, R/T") or negate ("Premier (non R design)").
Measured on 11-13 data: 15,707 usable decodes list several trims, 6,674
more list on the series side only, 201 negate. Of those, 275 cars carried
412 (car, gated row) VIN confirmations from a list; 0 from a negation.
Top strings: Veloster "Base/ BaseStyle/ Base Tech Turbo/ Turbo Ultimate"
91, Dakota "Sport, R/T" 48, Veloster "Standard / Turbo / R-Spec / Rally
Edition" 46, Jetta "GLS, GLI 1.8T" 34, Dakota "SLT, R/T" 27, Jetta "GLS,
GLI" 16, PT Cruiser "GT/Dream Cruiser" 10, MX-5 "Grand Touring/GT" 2,
MX-5 "Club/GS" 1.
Fix (`_vin_trim_gate`, `_trim_alternatives`): a trim gate is VIN-confirmed
only when, on the trim or series side, every alternative names a gate word
and no side says "non/except/without". Otherwise the row is "unconfirmed"
(if equipped, $0), as for an unknown trim. A decode where no alternative
names the gate is still excluded, as before. "R/T", "S/T" (letter/letter)
and "1/2 Ton" (digit/digit) are names, not lists. Same rule as the app's
trim badge (unit test checks both split alike).
Confirmed gated rows: 2,081 -> 1,669 (all 412 changes vin -> unconfirmed;
0 single-trim decodes changed). Drops over 20: Veloster 276 -> 2, Dakota
75 -> 0, Jetta 74 -> 24. Others: PT Cruiser 63 -> 53, MX-5 4 -> 1.
Known loss: MX-5 "Grand Touring/GT" (two names for one trim) now reads as
a list (2 cars, "if equipped"). match_vehicle on the 37,407 single-decode
combinations is identical to main. Live with the next scan after merge.

## §26 next block (2026-11-17, hub brief; branch `parts/next-block-1117`, not merged)

Owner via hub: "I want everything large done. More breadth, data, parts
compatibility." Basis and numbers per model: PARTS_GAPS §26.

- **Rule used in this block (stricter than §13–22):** a mechanical row needs
  a catalog part number that lists its window. The numbers were read from
  the interchange crawl's records on branch `oem-raw` (no catalog site was
  contacted). A window is only the years a number lists; "match part #" in
  the name where several numbers share a window; no radiator-fan rows (no
  source names one).
- **Done, 8 models (item 2):** Volvo S40 2005–11, Saturn S-Series
  1991–2002 (SL, plus new SC / SW / S-Series entries), Trax 2015–22, Sonic
  2012–20, Freestar, Freestyle, Mirage (split into 1997–2002, 2014–2024
  and G4), Venture.
- **Coverage, same inventory (336,279 cars, 2026-11-17 scan):**
  generic-only 13,880 (4.1%) → 11,921 (3.5%); no entry 12,381 (3.7%) →
  12,210 (3.6%). No car lost a row.
- **New mechanism:** `PART_NUMBER_BREAKS` (a cited number change cuts one
  named row; first entry: S40 mirrors 2007).
- **Not done:** Fiat 500L / 500X and Encore GX (no catalog records for
  them); first-gen S40 and 1997–2002 Mirage mechanical rows (no numbers);
  the pump years with no number (Freestyle/Freestar 2006–07, Venture 1997
  and 2001–03, Sonic 2017–20) and Trax A/C 2022.
- **For the hub (PARTS_GAPS §26.9):** the fan-row convention; an audit of
  the §13–22 mechanical windows against `oem-raw`; a crawl seeded on the
  missing years.
- No docs/data file ships with this change; it goes live with the next
  scan after merge.

## §28 window audit (2026-11-18, hub brief; branch `parts/next-block-1118`, not merged)

- Every §13–22 fuel pump and A/C row (205 windows, 55 entries) checked
  against the `oem-raw` catalog numbers (read from git, no site contacted).
  Rule, numbers and years per row: PARTS_GAPS §28.
- 91 confirmed (a number lists the whole window); **64 corrected** on 40
  entries (cut with `PART_NUMBER_BREAKS` where the numbers change, stop, or
  a mid-year change makes one year hold both); 18 mismatched but not clear
  (left, listed in §28.2); 32 with no number (left, §28.3).
- Kia/Hyundai/Nissan catalogs label some years by production: there both
  candidate years are cut; next-generation numbers are not cuts.
- Narrowing only: 439 year/make/model combos (19,355 cars) get narrower
  "fits" windows; no row, band, gate or status changed; coverage unchanged.
- Not auditable (no crawl category): 93 fan windows, 36 AWD-unit/diff/
  motor windows.
- For the hub (§28.5): "match part #" naming on 45 confirmed multi-number
  rows; the evergreen alternator/starter rows could get the same audit.

## §29–31 (2026-11-18, same branch)

- **§29 Lexus ES duplicate (Next item 3): done.** The overlay entry matched
  "es 300"/"es 330" and created a second "Lexus ES" card. It now matches
  `lexus es`; its two rows (window regulator, Mark Levinson option) end at
  2006 (ES 300/330 years) and are bounded per generation. 778 cars; ES
  300/330 listings show one card; 2 mislabeled 2007–08 "ES 300" listings
  lose the two rows.
- **§30 facelifts (Next item 4): 10 models**, years from `oem-raw`
  appearance numbers (two or more parts change at once): CR-V 2005,
  Outback 2008/2013/2018, Chrysler 300 2015, C-Class 2012/2019, Acura TL
  2007/2012 (+ headlamp 2006), Acadia 2013, F-250 2011, Durango 2014, S10
  1998, Chrysler 200 2015. 4,151 cars get narrower lamp windows. Not done
  (no clean catalog change or no records): Murano, Sienna, Forester,
  Journey, Express, CR-V 2010/2015/2020, Outback 2003.
- **Network:** `en.wikipedia.org` and `www.consumerguide.com` do not
  resolve from this session (§17–27 sources). No other web host was tried;
  §30–31 rest on catalog records only. Allowing those two hosts would let
  the next session cite editorial pages (facelift text, standard A/C).
- **§31 next models (Next item 5): Torrent, MKS, Alero, Lincoln LS, S80**
  (1,053 cars): pump and A/C rows windowed by catalog numbers; A/C rows
  `option` (standard fitment not sourced); lamp cuts MKS 2013, LS
  2003/2006, S80 2003/2004/2015.
- **Coverage, same 336,827-car inventory (2026-11-18 file), origin/main
  94286349 vs branch head:** generic-only 11,949 (3.55%) → 10,896 (3.23%);
  no entry 12,228 (3.63%) unchanged. 569 year/make/model combos (25,337
  cars) changed: narrower windows or added rows; the only rows lost are the
  two mislabeled ES listings above.
- **Not done: sensors (Next item 1).** No source at hand names a sensor:
  the crawl has no sensor category and the editorial hosts are unreachable.
- Tests: every `scraper/test_*.py` passes (33 files).

## 2026-11-19 16:15 UTC (hub) one row to check, found by the data workstream

Not changed by the hub. While re-matching mislabeled cars on the VIN's
vehicle (`data/vin-rematch-1119`), a 1993 E-350 gained the existing E-350
row "7.3L Powerstroke Parts (verify engine)". The Power Stroke began with
the 1994.5 model year (1993 and early 1994 7.3L diesels are the IDI
engine), so that row's year window looks one to two years too wide. Check
the row's stated basis in `scraper/PARTS_GAPS_2026-11.md` and narrow the
window if the basis agrees (rule 3: only with a stated basis).

## 2026-12-09 (hub) MINI Clubman has no parts row

Not changed by the hub (rule 3). Since `465f0341e` Pick-n-Pull's merged
COOPER rows are named from the VIN, so 21 Clubmans (2008-16) no longer take
the "Mini Cooper (R50/R53)" row (2002-13) and now match nothing, like the 32
Clubmans other chains list. 53 cars, none with a parts entry. A Clubman row
needs its own stated basis (R55 2008-14, F54 2016-24); whether any R50/R53
or R56 parts carry over has to be sourced, not assumed. Same fix also named
188 Outbacks (2000+) and 21 Countrymen, which now match their own rows.

## 2026-12-09 (hub) Ram routing: ProMaster, Ram Dakota, 1500 Classic (PARTS_GAPS §23.7)

Done by the hub while checking the owner's Ram question (owner: "Fix the
Ram trucks too if the VINs support it"); no parts branch touched these
entries. The Ram pickup's bare "ram" keyword still caught 111 ProMaster /
ProMaster City vans, 9 Ram Dakotas and 13 1500 Classics (tailgates, tow
mirrors, the 5th gen's 12" Uconnect on vans and Classics). Now:
- vans: generic rows only (§23.6 C/V treatment), windows "if equipped";
- Ram Dakota: the Dakota entry only;
- Classic: the 4th gen rows (Silverado Classic precedent), Uconnect 8.4
  "if equipped".

Bases are cited in §23.7. Nothing new is claimed. Tests:
`test_parts_gaps.py` §23.7.

For the parts session (not changed):
1. Uconnect rows are not option-flagged: the 4th gen's 8.4 and the 5th gen's
   12" ($400-800, Epic). Both screens were trim content; rule 3 says option.
2. Some C/Vs still take the Grand Caravan's two Stow-N-Go seat rows; the C/V
   has no rear seats. They are 16 2008-11 Grand Caravan C/V listings and 3
   2012-14 C/Vs listed as Dodge "Caravan". A VIN gate on body "Cargo Van" or
   trim "C/V" would fix it.
3. ProMaster rows stop at 2021: a 2022 interior change is reported, not
   confirmed. Van-specific rows (lamps, mirrors, sliding door) need a source.

## 2026-12-10 (hub) Uconnect screens "if equipped"; rule-3 audit needed (PARTS_GAPS §23.8)

Done by the hub (owner, 2026-12-10: "Do everything you think"). Item 1 of
the 12-09 list above is done, and extended to the Charger, Challenger and
Durango 8.4" rows. All five rows have verbatim bases in §23.8. 977 cars'
ranking values change (avg $406 → $238; 41 to $0).

Next for a parts session (the biggest accuracy gap found, not started):
1. **Rule-3 audit.** 62,175 of 312,934 valued cars get their ranking value
   from a row in a rule-3 category that is neither `option` nor trim-gated:
   touchscreens 25,702 cars (MyLink 5,827, "Touchscreen Head Unit" 2,995,
   NissanConnect 2,962, Uconnect head unit 2,036), premium audio 16,279
   (Bose/Infinity 3,125, Sony 2,861), HID/xenon 9,941, leather seats 7,824,
   spoilers 1,961, sunroof 468. Average drop if flagged: $15–143 a car.
   Some are standard on their model and should stay; each row needs a stated
   basis either way. Suggested guard: a test that fails when a row named in
   a rule-3 category has neither `option`, a trim gate, nor a "standard"
   basis comment.
2. Rows that become a car's top part once the screens are flagged: the
   Charger's "Power-Fold Mirrors (pair)" (699 cars) and "Alpine / Beats Amp
   + Speakers", the Durango's "Tow Hitch + Wiring Harness".
3. Still open from 12-09: the C/V Stow-N-Go rows (VIN body gate), ProMaster
   rows after 2021.

## 2026-12-10 (hub) S-10 Blazer / S-15 Jimmy: no pickup rows, no K5 rows (PARTS_GAPS §23.9)

Found while checking the 12-10 07:21 scan (ops/data.md). Done by the hub
(owner: "Do everything you think"). Narrowing only, so nothing new is
claimed.
- The S-10 pickup entry no longer applies to names with "Blazer" or
  "Jimmy" (`not_with`). Before, "Blazer S10/Jimmy S15", "Blazer S10" and
  "S-10 Blazer" showed "Tailgate (straight)" and "Extended Cab Jump Seats".
- The K5 / full-size Jimmy rows (`fullsize`, 1983-91) follow the VIN's 5th
  letter: S/T drops them, C/K/R/V confirms them. With no GM VIN, an
  S10/S15 name drops them, "full size"/K5 confirms, and a plain name gets
  "if equipped".
- Result on the 12-10 cars: 269 change, all Blazer/Jimmy names. Their
  ranking values total $70,180 → $50,990. No other car changed.
- Tests: test_parts_gaps §23.9.

Left for a parts session:
- "Rear Cargo/Jump Seat" and "Front Grille + Bezels" span the K5 and the
  S-10 Blazer alike.
- The S-10 pickup's ZR2 / front-clip rows may also fit the S-10 Blazer
  (shared front clip; Blazer ZR2 from 1996). They need a basis before
  either is claimed.
- GMC "S-15" pickups (34 cars) match no entry.

Checked 2026-12-10 12:15 UTC (hub, scheduled): the 10:23 scan (run
48524540572, on `45cae64f0`, which contains `7ca819fa0`) published at
11:25 (`ab3c84ad9`). Compared with `de6c41004`:
- §23.9: 221 cars named S-10 Blazer / Blazer S10 / Blazer S10/Jimmy S15;
  none shows a pickup row.
- §23.9: 0 Blazer/Jimmy cars from 1983-91 with an S/T VIN carry a K5 or
  full-size Jimmy row.
  - Without a GM VIN: 9 have those rows "if equipped". Ace's "BLAZER-JIMMY
    (full size)" has them confirmed, by its name.
  - 5 full-size VINs have them confirmed, including the 1986 Foss K5 filed
    as "Blazer S10/Jimmy S15".
- §23.8: every Uconnect 8.4"/12" row on the Charger (701), Challenger (140),
  Durango (113) and the Ram trucks under any name (360) is "if equipped".
  - 970 cars with one dropped in value: avg $405 → $238, 41 to $0. The
    measure was 977; the difference is cars sold between scans.
  - Still confirmed, as planned for the audit: the Dart (901) and the
    Chrysler 300/300C/300S (361).
- Nothing else moved.
  - Among cars present in both scans under the same name, 1,046 changed
    value (net -$181,095). Of these, 1,042 are the Uconnect and Blazer
    changes (the 4 Dodge "1500 Pickup" are 2021-23 Rams with the 12"
    screen).
  - The other 3 are VIN decodes that arrived and confirmed a gate (Encore
    and CR-V AWD, Forte Koup), +$100.
  - No car gained or lost its parts. 2 renames: new PnP decodes (Sierra
    1500, Outback).
- Totals: cars 326,017 → 325,953; valued 313,899 → 313,816; total value
  $59.31M → $59.11M. The rest is lot turnover.

## 2026-12-10 16:00 UTC (hub) rule-3 option audit session started

Owner said yes to the audit (hub, 12-10 16:00). Session
session_016ZzJfJQo3kE9XzRkmdQztq owns it; it reads this file first and logs
here. Scope: option parts confirmed without an option gate (the 12-10
Uconnect entry's list), a new PARTS_GAPS section after §31, a guard test,
before/after measured with VINs. The hub does not edit the parts tables
while it runs.

## 2026-12-10 (parts session) Rule-3 option audit, items 1 and 2 (PARTS_GAPS §32)

Started by the hub on the owner's go ("Yes to both, start the parts
session"). Item 1 and item 2 of the 12-10 note are done. Bases are in
PARTS_GAPS §32, and every quote is from en.wikipedia.org.

**What changed**
- **Flagged `option`:** every row for a touchscreen or head unit, premium
  audio, HID / xenon / LED / laser lamps, leather, a spoiler or wing, or a
  sunroof / T-top / targa that had no option flag, no trim gate and no
  source saying it is standard.
  - 331 row literals (156 names) in `junkyard_scraper.py`, and one overlay
    row (LS 460 AFS).
  - Included: the Dart HID and the Chrysler 300 HID/LED rows the hub had
    left confirmed.
- **Kept confirmed, with a quoted basis (`"standard": "§N"` on the row):**
  - Equinox touchscreen 2018–24 (2013–17 flagged).
  - Malibu screen 2020–24 (2013–19 flagged).
  - TSX HID 2009–14 (2004–08 flagged).
  - Infiniti FX HID and Bose 2009–13 (2003–08 flagged).
  - del Sol targa.
  - The E46 and E70 rows that name both halogen and xenon.
  - The three sunroofs already sourced: ES XV30 §20.5, QX60 §22.7, S40 2009
    §26.1.
- **Item 2:**
  - `option`: Charger power-fold mirrors; Durango tow hitch; power liftgate
    on Equinox, Escape, Rogue, Murano, Edge, Santa Fe and X1; Fusion and
    Camry BSM mirrors. The Charger Alpine/Beats amp was covered by item 1.
  - `drive` ["4wd", "awd"]: the Grand Cherokee transfer-case motor (all
    gens, and the Commander copy with `copy_gates`) and the X3 transfer-case
    actuator. Both were sold in RWD.
- **Guard test (`test_parts_gaps.py` §32):** it fails when a rule-3 row has
  none of `option`, `trim` or a `standard` naming an existing PARTS_GAPS
  section. It also pins the exact set of standard rows, and checks sample
  cars and the Grand Cherokee drive gate.

**Measured** (12-10 published cars, 325,564, base `bfa67b7` vs this change):
- 76,965 cars change ranking value: avg $212 → $114, 1,904 to $0, none up.
- Total value $58.98M → $51.45M.
- Every part-list difference is in an audited row. No other car changed.
- Breakdown: PARTS_GAPS §32.6.

**Tests:** `test_parts_gaps`, `test_interchange`, `test_notable_trims` and
`test_consensus_parts` all pass. `tools/regress.sh --quick`: 102 passed,
1 failed. The failure is `backend/site-proxy/test/landed_count_unit.mjs`:
"Cannot find package 'esbuild'". This container has no
`backend/site-proxy/node_modules`, and this change touches nothing there.

**Sources:** only Wikipedia's raw text could be read. acuranews,
hondanews, cars.com, autoblog, infinitinews, truedelta and kiamedia
answered 403 to a plain request; nothing was done to get around that. So
most rows are flagged by the rule-3 default ("no basis that it is
standard"), not because a source says the car lacks the part.

**For the hub or owner to decide**
1. **Value drop.** The values are honest, but lower: 77k cars lose about $98
   on average. Value sorts and "parts value up to" lines will read lower
   from the next scan.
2. **Leads that would restore rows if a page can be read.**
   - Acura TL HID 2004–14 (991 cars): a search summary cites the 2004 TL
     press kit saying HID was standard; hondanews answered 403.
   - Acura TL 1999–2003 heated leather (288): Wikipedia says the nav system
     was "the only option", but names no seats.
   - Cadillac SRX HID.
   - Acura RL HID 2005–12.
   If the owner allows another source (a readable press-kit archive), those
   could go back to confirmed.

**Left (not done)**
- Item 2 rows outside this pass that became top parts:
  - Focus "DCT Transmission Control Module" needs an automatic-only gate
    (manual Focus cars exist); no such gate exists yet.
  - Altima "Headlights w/ LED Signature (2016+)".
  - Chrysler 300 "Chrome Grille" (trim-dependent).
  - Volvo S60 heated mirrors.
  - E-Class and C-Class wood trim.
  - Pacifica power sliding door.
- Power liftgate rows on other entries (Sequoia, Highlander, Yukon,
  Traverse, Acadia, Enclave, MDX, Flex, QX56, Armada, X3): not top parts
  for changed cars, so not checked. A wider option-category guard
  (liftgate, BSM, tow, 3rd row) would be the next step.
- Item 3 (C/V Stow-N-Go, ProMaster after 2021), MINI Clubman, and the S-10
  Blazer items: not reached.

Measuring scripts (not committed; the scratchpad is session-only):
- `measure.py <scraper dir> <out.pkl>`: runs `match_vehicle` over
  `inventory_live.json` with the gz decodes.
- `cmp.py`: compares two runs.
Both are described here so the next session can rebuild them in a few
minutes.

## 2026-12-10 19:40 (hub) First scan with the §32 audit: as measured

Publish 15:25 (bfa67b70b, before the audit) vs 19:27 (ba6c4e96b, the first
scan on 78f169cde), car by car over the 323,726 cars in both:
- Value lower: 75,681 cars (avg $212 → $114; 1,855 to $0). Higher: 1 (below).
  Same: 248,044, of which 26,985 had a row flagged that was not their top
  part. All cars: $59.03M → $51.55M (the session measured $58.98M → $51.45M
  on its own snapshot; 1,838 cars left and 1,614 arrived between the scans).
- Every lower car has a changed row, and none changed year/make/model.
- Changed rows, all of §32's kinds:
  - 137,350 standard → "if equipped": screens, premium audio,
    HID/LED/xenon lamps, leather seats and wheel, spoilers,
    sunroof/panoramic/T-top/targa roofs, power liftgate, BSM and
    power-fold mirrors, tow hitch, transfer case.
  - 2,300 transfer-case rows VIN-confirmed 4WD ("vin", still counted).
  - 885 transfer-case rows removed (VIN says 2WD).
- Transfer-case changes are only on Grand Cherokee (1 Grand Cherokee L),
  Commander and X3. They also hit 2 cars that Pull & Save (Spokane Valley)
  lists as 2006 "Plymouth Commander": the VINs are Jeep Commanders, which
  is matched by the VIN, as designed.
- The 1 higher car ($135 → $190) is not the audit. Nevada Pic-A-Part
  (Henderson) changed a 2001 GMC Jimmy's listing to "Blazer S10/Jimmy S15"
  between the scans; no name rule changed. That name shows the Blazer entry,
  which adds "Rear Cargo/Jump Seat".

Follow-up for a parts session (not done): §23.9 says the twin label's rows
"are the same parts", but the Jimmy entry has no "Rear Cargo/Jump Seat".
So the same truck gains or loses that row with the yard's label. Decide
with a stated basis: the row fits the twin Jimmy too, or neither compact.

## 2026-12-22 23:30 UTC (hub) Bench seats: named on trucks and vans that may not have one

**Done 2026-12-23 00:35 UTC** (PARTS_GAPS §34, in force from the first scan after the push).
Also corrected: "Extended Cab Jump Seats" on S-10s without that cab, and the
Stow-N-Go rows on Caravan cargo vans. **Next for this workstream:** the third-row
seat rows (§34.5), confirmed on 26,394 cars although some models had it as an option.

Owner's question: can we tell whether a truck (a Tundra) has a bench seat?

- **Not from the VIN.** NHTSA's decoder gives a seat count for 1 of 150 Tundras,
  2 of 50 F-150s, 7 of 50 Tacomas and none of 50 each of Silverado, Ram, Sierra,
  Ranger and Titan.
- **Hardly from the trim.** Toyota's own sheets:
  - 2000 and 2001: Regular Cab bench; Access Cab SR5 60/40 split bench with the
    automatic, captain's chairs with the manual and as an option; captain's
    chairs are an option on the Limited too.
  - 2007 Regular Cab and 2010 Double Cab and CrewMax: 40/20/40 bench standard,
    buckets optional, Limited buckets only. A bench comes with the column
    shifter, buckets with the console shifter.
  - 2004 Double Cab: captain's chairs standard (MotorWeek road test 2325).
- **From the photo, yes.** Pick Your Part's interior photo (third in the swipe):
  8 of 10 Tundras looked at show the seats clearly, one was blurred, one cut off.

**Rows to correct (rule 3); none says "if equipped" today:**
- "Bench Seat ..." on 2,711 pickups (F-150 to 1996, Chevrolet and GMC C/K, Toyota
  Pickup, T100, Nissan Pickup): nothing tells which seat a truck has. Flag
  `option`.
- "Bench Seats (rear rows)" on 3,525 Ford and Chevrolet vans, "Rear Bench Seats"
  on 517 Astros: many are cargo vans, which have no rear rows. NHTSA's body class
  in samples of 50: E-250 49 cargo, Express 2500 44, E-150 43, Express 1500 38,
  Astro 27, E-350 20. Drop the row on cargo vans and cutaways (the decode's
  `bodyClass` is in the cache), "if equipped" without a decode.
- "Crew Cab Rear Bench" on 1,509 F-250s: 14 of 50 sampled are crew cabs (19
  extended, 17 regular). Show it on crew cabs only. The cab type is not in the
  cache; the 5th VIN character may give it (W crew, X SuperCab, F regular):
  check that against NHTSA before using it.

## 2026-12-23 01:10 UTC (hub) Third-row seats and Stow 'n Go follow the car (§35)

Follow-up to the bench seats (§34.5). Two functions in
`scraper/junkyard_scraper.py`, `_third_row` and `_stow_n_go`, decide for every
"3rd Row Seat" and "Stow-N-Go" row: unchanged where every base list has it,
confirmed by VIN or name, "if equipped" where it was an option, dropped where it
was never fitted. Basis per model and year: `PARTS_GAPS_2026-11.md` §35.
9,820 cars change; takes effect with the first scan started after the push.

- A new entry with a third-row row needs its basis in §35 and its key in the
  test's list, or `option`; the guard in `test_parts_gaps.py` fails otherwise.
- Gap: the Escalade entry has only option rows besides the third row until 2013.

## 2026-12-23 03:00 UTC (hub) Rows of one engine: turbos, diesels, engines by name (§36)

Rows such as "7.3L Powerstroke Parts" or "Turbo Intercooler" stood on every car
of the model, whatever engine the listing named. `_ENGINE_ROWS` in
`scraper/junkyard_scraper.py` now holds, per row, which engine has the part (and
the VIN letters where the size alone does not tell). Basis: `PARTS_GAPS_2026-11.md`
§36. Takes effect with the first scan started after the push.

- Measured on 74,650 cars: 12,331 rows go (3,533 had no label, 109 said
  "VIN-confirmed" or came from the listing's name, 8,689 "if equipped"), 3,349 are
  confirmed, 803 become "if equipped", 2,964 are new on a car (2,772 of them the
  intercooler on 1.4 Cruzes, at a lower price).
- A new row that names an engine needs its line there, or a reason in the test's
  list; the guard in `test_parts_gaps.py` fails otherwise. A renamed row must take
  its line along (the import fails otherwise).
- `match_vehicle` has a new argument `engine` (the yard's words);
  `rebuild_from_cache.py` and `dry_run_match.py` read it from
  `vehicle_extras.json`. Note: `rebuild_from_cache.py --out x.json` still rewrites
  `docs/data/interchange.json` and `docs/data/oem/` in place.
- Fixed with it: Scion xD rows on 113 xDrive BMWs, Ford van rows on a Mercedes
  E-350 (§36.6), the hood scoop on 2014+ Forester XTs, "2.5XT" and "2SS" trims
  that the gate could not read (§36.4).
- Biggest gap then: MINI Cooper 2002-13 (193 plain Coopers with nothing confirmed).
  Closed by §37.

## 2026-12-23 03:30 UTC (hub) The basics on every car, none on hybrids that lack them (§37)

Takes effect with the first scan started after the push. Basis and numbers:
`PARTS_GAPS_2026-11.md` §37; tests: `scraper/test_basics.py`.

- Cars without any part 12,261 → 4,115; cars with "if equipped" rows only
  3,987 → 0 (measured on all 329,591 published cars).
- `_BASICS_KEYS`: 187 entries get the basics they lack. A model without an entry
  gets them from its VIN decode (`_basics_entry`). These rows carry `no_span`: no
  "fits" years, because nobody looked up where the number changes. To give such a
  row years, write a normal row with its basis; it then wins for its years.
- The value in `_BASICS_KEYS` is the first year with power windows on every trim
  (0 = always, `NEVER` = "if equipped"). Raise it only with a source.
- `_powertrain()` decides hybrid / electric / eAssist for all rows.
- `DASH_BREAKS`: dashboard years inside a generation, for cluster and climate rows.
- **First scan with §36 and §37** (published 05:08 UTC 12-23, 329,506 cars): cars
  without a parts list 4,123; none left with "if equipped" rows only; no
  supercharger on a 4-cylinder Tacoma, no Power Stroke row on a gas Ford van, no
  Scion row on a BMW, no SS row on a 4.2 TrailBlazer, no alternator on a Prius,
  Volt, Leaf or eAssist LaCrosse. A car with basics only (1997 Acura TL) opens
  fine on the live site.
- **Next gap (being worked on): the Parts tab has no generation years for 1,900
  model names, 49,492 cars** (counted with the app's own name rule; an earlier
  note here said 1,907 and 51,151) (S-10 1,119, E-250 688, F-250 Super Duty 604, Express
  2500 525, ...). For those it can offer same-model donors only where a row names
  years.

## 2026-12-23 16:40 UTC (hub) Body years (§38) and carry-over bodies (§39)

Takes effect with the first scan started after the push.

Basis, rules and numbers: `PARTS_GAPS_2026-11.md` §38 and §39.

- Cars without body years 49,477 -> 1,639. 1,038 cars get the right name from their
  VIN, 3,047 the right body's parts.
- Tests: `test_carryover_bodies.py` (every rule), `test_interchange.py` (body years).
- §38 and §39 belong together: the windows rely on the names. The first scan after the
  push renames about 1,000 cars; the daily mail marks those as ours.
- A new body under an old name is one line in `_CARRYOVER_RULES`; a new model name one
  line in `model_generations.txt`, with its basis.
- **First scan (run 51418126730, started 19:23 UTC, published 40b3c6d39): as measured.**
  1,024 cars got their name from the VIN's body, 2,989 other rows, none lost its list.
  206 Rogue Select of 2014-15 show 2011-2013 headlights, 130 Versa hatchbacks of 2012
  the 2007-2011 rows, 25 F-250 of 1998 the light-duty lamps; the 2007 V6 trucks split 14
  new body, 42 old. No Pick Your Part refusal, all 60 of its yards read.
- **Do not run `rebuild_from_cache.py` in place:** since §37 it drops the basics of
  7,273 cars whose model has no entry (it does not read `vin_decodes.json.gz`). The
  scan does not use it.

## 2026-12-23 21:45 UTC (hub) Parts only some cars had (§40), years inside the body (§41)

Takes effect with the first scan started after the push. Basis, rules and numbers:
`PARTS_GAPS_2026-11.md` §40 and §41.

- A row that only some cars of a model had goes into `_SOME_CARS_ROWS`, one gate per
  line, with its source in §40.2. A key that names no row stops the import.
- 28,434 cars rank lower, because their best part was not certain. The Versa's $505
  gearbox (rule 4) was the largest: 2,440 cars.
- After a change here run all of `scraper/test_*.py` (63 files, about a minute with four
  at a time). No workflow runs them.
- **Next, by value:**
  - Own rows for cars that take another model's rows through their name: done, see the
    next entry.
  - Names on one line of `model_generations.txt` are one car (F-250 = F-250 Super
    Duty): publish the groups, so the Parts tab counts them as donors.
  - Altima coupes show the sedan's lamps next to the coupe's.
  - For the owner: do whole transfer cases count under rule 4? They stay, on 4WD cars
    only.

## 2026-12-23 22:20 UTC (hub) Own rows for cars that only share a word of their name (§42)

Takes effect with the first scan started after the push. Basis, sources and numbers:
`PARTS_GAPS_2026-11.md` §42.

- 23 cars (Versa Note, Outlander Sport, Range Rover Sport, Prius C, Rogue Sport ...) have
  rows of their own. A new one is a line `_own_body_entries(...)` plus a car in
  `scraper/test_own_rows.py`.
- 425 cars listed under the family's name get their own ("Jetta" to "Jetta SportWagen"),
  by VIN. A naming rule needs a car in `scraper/test_carryover_bodies.py`.
- **Next, by value:**
  - Rows shown for sure that the base trim lacked: power windows, power mirrors, A/C
    (§42.6). Done, see the next entry.
  - Headlight, tail light and mirror rows for the entries without one (117,000, 195,000
    and 169,000 cars).
  - Names on one line of `model_generations.txt` are one car (F-250 = F-250 Super Duty,
    Legacy Outback = Outback): publish the groups, so the Parts tab counts them as donors.
  - Altima coupes show the sedan's lamps next to the coupe's.

## 2026-12-23 23:40 UTC (hub) Power windows, power mirrors and A/C by trim (§43)

Takes effect with the first scan started after the push. Basis, sources and numbers:
`PARTS_GAPS_2026-11.md` §43.

- `scraper/standard_equipment.txt` (669 lines, 383 parts lists) says which trims came with
  them. **The scraper reads it at import: never push `junkyard_scraper.py` without it.**
- A year the file does not name keeps the row as the parts table has it. When a page for
  newer years turns up, add a line and a car to `scraper/test_standard_equipment.py`.
- 63,904 cars now say "if equipped", 17,194 are confirmed by VIN or listing, 1,064 lose a
  row their trim never had. No car ranks lower.
- After a change here run all of `scraper/test_*.py` (65 files).

## 2026-12-23 23:40 UTC (hub) Parts tab: a donor's own row decides

Live on the website since 23:32 UTC (fe53fa757, `jh-v256`); the apps get it with the next
store version.

- A donor whose own row covers its year but not yours (the other side of a facelift, a new
  dash) is left out of "Likely", and the list says how many cars were left out and why.
  2011 Altima headlights near Denver: 31 donors, 32 left out.
- **Next, by value:**
  - Headlight, tail light and mirror rows for the entries without one (117,000, 195,000 and
    169,000 cars), with the facelift years from the same pages.
  - Names on one line of `model_generations.txt` are one car: publish the groups.
  - Altima coupes show the sedan's lamps next to the coupe's.
  - "Geo Metro" has the rows "1.0L 3-Cylinder Engine Parts" and "XFi-Specific Parts": check
    them against rule 4.

## 2026-12-24 00:30 UTC (hub) Headlight, tail light and mirror rows (§44)

Takes effect with the first scan started after the push. Basis, sources and numbers:
`PARTS_GAPS_2026-11.md` §44.

- `scraper/lamp_years.txt` names the years one lamp fits, with the source on every window.
  **The scraper reads it at import: never push `junkyard_scraper.py` without it.**
- New rows: headlights on 107,903 cars, tail lights on 187,441, side mirrors on 157,263.
  392 cars with sealed-beam headlights (Cherokee XJ, Ranger to 1988, Mustang to 1986 ...) lose
  a headlight row that was wrong.
- A better source for a "one year" window: replace the single years by one window with the
  part number, add a car to `scraper/test_lamp_rows.py`, run all `scraper/test_*.py`.
- `docs/data/inv/partsets.json` no longer carries `sell_notes` (nobody reads them).
- **Next, by value** (replaces the list of 12-23 23:40):
  - Regular headlight and mirror rows for cars whose only row is an option (HID, tow mirrors):
    done, see the next entry.
  - Cut the lamp rows that were there before by the same windows.
  - Names on one line of `model_generations.txt` are one car: publish the groups, so the
    Parts tab counts them as donors.
  - Altima coupes show the sedan's lamps next to the coupe's.
  - Leather, sunroof, alloys and navigation confirmed by trim, from the equipment lists.
  - "Geo Metro" has the rows "1.0L 3-Cylinder Engine Parts" and "XFi-Specific Parts": check
    them against rule 4.

## 2026-12-24 01:45 UTC (hub) Regular headlights and mirrors next to the optional ones (§45)

Takes effect with the first scan started after the push. Basis and numbers:
`PARTS_GAPS_2026-11.md` §45.

- 18,974 cars whose only headlight row was HID or LED "if equipped" get their regular pair,
  37,738 with only tow, folding or heated mirrors get their regular mirrors (26,822 of those
  "if equipped", because the base truck had manual ones).
- The Parts tab takes the row every such car has before an optional one (`pfPartRow`, live on
  the website with `jh-v258`; the phone apps with 1.13.9).
- Tests: all 66 `scraper/test_*.py`; `pf_guards_unit.mjs` for the app side.

## 2026-12-24 02:10 UTC (hub) Lamp and mirror rows end where the lamp changed (§46)

Takes effect with the first scan started after the push. Basis and numbers:
`PARTS_GAPS_2026-11.md` §46.

- 127 cuts on 87 headlight, tail light and mirror rows of 58 lists: a 2002 RAV4's headlights
  now say 2001-2003, not 2001-2005. 40,626 cars have a row with narrower years, no car lost
  one.
- "Headlights (E39 halo, pair)" starts with the 2001 facelift; 1997-2000 BMW 5 Series get the
  plain pair (88 cars).
- Tests: all 66 `scraper/test_*.py`; `test_lamp_rows.py` now checks both sides of every cut.

## 2026-12-24 02:16 UTC (hub) A coupe or hatchback lists only its own lamps (§47)

- 1,967 cars lose the sedan's headlights or tail lights that stood next to their own (Focus
  hatchback 1,050, Accent 352, Altima coupe 298 ...). Body unknown: as before.
- Tests: all 66 `scraper/test_*.py`, eight new sample cars in `test_parts_gaps.py`.
- For the Parts tab: 139 names with 63,274 cars came in two or more body styles (Accord, Focus,
  Civic, Versa, Mazda3, Cobalt ...), and it does not say which one a donor is.
- **Next, by value** (replaces the list of 02:10):
  - Names on one line of `model_generations.txt` are one car: publish the groups, so the
    Parts tab counts them as donors.
  - Leather, sunroof, alloys and navigation confirmed by trim, from the equipment lists.
  - For the owner: HID as a sure row on cars that all had it (Acura TL and RL, Infiniti M, G
    and FX)? Rule 3 flags HID as an option today.
  - "Geo Metro" has the rows "1.0L 3-Cylinder Engine Parts" and "XFi-Specific Parts": check
    them against rule 4.

## 2026-12-24 02:29 UTC (hub) Names that were sold in several body styles (§48)

- `scraper/body_styles.txt` (206 lines, 223 names with years, about 67,000 listed cars): which
  bodies a name came in, and which of them were different cars. Published as `bodyStyles` in
  `docs/data/interchange.json`, there since the 03:12 UTC scan. **The scraper reads the file at
  import: never push `junkyard_scraper.py` without it.**
- **App side: live on the website as `jh-v270` since 2026-12-25 (last entry of this file);** the
  rest of this item is how it got there. The Parts tab asks "Which one is yours?" when the part may differ, names each
  donor's body, puts cars with no body style on file (about one in six of these cars) in a
  "check first" group and other bodies last. State 06:42 UTC:
  - pass: `pf_body_unit.mjs`, `pf_body_e2e.mjs` (64 checks, phone and desktop), four new layout
    screens at six widths, all other browser tests of the Parts tab and the forecast.
    `pf_plan_e2e.mjs` had an old expectation (whole generation instead of the years the part
    fits), corrected on the branch.
  - **not run:** `pf_plan_unit`, `pf_guards_unit`, `parts_photo_unit`, `forecast_unit`,
    `watch_match_unit` on this code, and the two checks to be added to the first and fourth. The
    command that does that was refused by the privacy check at about 02:41 UTC; it was not
    repeated in any form and needs the owner's OK. Not to main before that.
    **2026-12-25 04:10 UTC:** the owner said yes to that exact command; run once, word for word, the
    privacy check refused it again (it reads the command, not the chat). Asked the owner whether the
    two test edits may be made in the editor and the six tests be run by name.
    **2026-12-25 17:30 UTC: yes.** Done that way; all six pass. From now on run them by name,
    `node backend/test/<name>.mjs`, after any change to the Parts tab's matching or the watch names.

## 2026-12-24 05:05 UTC (hub) First scan with §40 to §44: checked

Scan 51481977464 (started 01:23 UTC, published 03:12) against the one published at 22:24 UTC;
326,149 cars are in both. The scan after it (started 04:18 UTC) is the first with §45 to §47.

| Check | Result |
|---|---|
| Lists | no car lost its list, 14 got one |
| Names | 387 renamed (Legacy to Legacy Outback 131, Jetta to Jetta SportWagen 84, Escort to Escort ZX2 54, Versa to Versa Note 44 ...); the new names have their own rows |
| Headlights | on 305,800 cars, 204,841 before; 370 lost it, all with sealed beams |
| Tail lights | on 302,862, 127,162 before |
| Mirrors | on 300,800, 153,539 before; 195 lost "power" mirrors their trim never had |
| Best part | average $158 to $149; lower on 26,670 cars, higher on 213 |
| Versa CVT, Prius DC-DC converter, Cherokee XJ headlights | only left at the 20 yards served from an older copy |
| Years | outside the car's own model year on 1,560 cars of 85 names; the 33 largest names (1,491 cars) are all old bodies sold on (Cruze Limited, Rogue Select ...), as meant in §39 |

- `docs/data/inv/partsets.json`, which every launch loads, more than doubled: 2,815 to 6,409
  lists, 7.5 to 15.2 MB unpacked, 831 kB as the site sends it. **Fixed at 05:05 UTC**
  (`_sort_part_sets`): lists that look alike now stand next to each other, which packs to 296 kB
  (330 kB before the parts work). In effect with the first scan started after the push, for
  every app version. Test: `scraper/test_part_sets_order.py`.
- **Next, by value** (replaces the list of 02:16):
  - The parts file in a form that names each row once: done, see the last entry.
  - Finish the body style question (above).
  - Cars whose trim had manual mirrors (Spark LS, Civic DX, Cobalt LS, Accord DX ...) have no
    mirror row now. A plain row needs a basis per model: some had no mirror on the right.
  - Names on one line of `model_generations.txt` are one car: publish the groups, so the
    Parts tab counts them as donors.
  - Cars listed with the body in the name (Forte Koup, G37 Sedan, New Beetle Convertible, 158
    listings) are not joined with the plain name in the Parts tab.
  - Leather, sunroof, alloys and navigation confirmed by trim, from the equipment lists.
  - For the owner: HID as a sure row on cars that all had it (Acura TL and RL, Infiniti M, G
    and FX)? Rule 3 flags HID as an option today.
  - ~~"Geo Metro" rows against rule 4~~ done in §53.

## 2026-12-24 06:30 UTC (hub) First scan with §45 to §47: checked

Scan 51507838416 (started 04:18 UTC, published 05:18) against the one of 03:12 UTC; 326,460
cars are in both.

| Check | Result |
|---|---|
| Lists | no car lost its list; 49 renamed, at the yards that were read again |
| §45 headlights | 18,882 cars have the regular pair next to an optional one, all certain |
| §45 mirrors | 38,435 cars have regular ones next to an optional one: 10,773 certain, 1,057 confirmed, 26,605 "if equipped" |
| §46 years | narrower on 20,239 headlight, 15,804 tail light and 12,843 mirror rows; a 2002 RAV4 says 2001-2003 |
| §46 BMW E39 | all 84 cars of 1997-2000 have the plain headlights |
| §47 own lamps | all 1,053 Focus hatchbacks of 2012-2018 list only the hatchback's tail lights |
| Rows lost | 22 headlight rows (sealed beams) and 8 "power" mirror rows, all at yards that were on an older copy until now |

- The rows that were left at those yards are gone: Versa CVT 0, Prius DC-DC converter 0,
  Cherokee XJ headlights 0.
- `docs/data/inv/partsets.json`: 5,103 lists, 603 kB packed. This scan had started before the
  sorting went in; the next one should bring it to about 250 kB. Look on 12-24, 18:10 UTC.

## 2026-12-24 07:50 UTC (hub) The parts file in a tenth of the size (`inv/partrows.json`)

- Every scan writes `docs/data/inv/partrows.json` next to `partsets.json`:
  `{"rows": [...], "sets": [[row number, ...], ...]}`. Each row once, each list as row numbers.
  1.3 MB instead of 12.9 MB unpacked, 125 kB instead of 596 kB packed. The manifest says
  `"partRows": 1`. Code: `part_rows()` in `scraper/inventory_shards.py`.
- Four row fields the app never reads (`rarity`, `cost`, `sell_at`, `sell_notes`) are not in it
  (`PART_ROW_UNUSED`). If the app needs one some day, take it off that list first.
- The website reads the short file from `jh-v259` on and falls back to `partsets.json` when it is
  missing or damaged. **`partsets.json` has to stay**: every app version up to 1.13.8 reads it.
- Tests: `scraper/test_inventory_shards.py` (also `--real`), `backend/test/inv_partrows_e2e.mjs`.

## 2026-12-24 08:15 UTC (hub) Truck tailgates (PARTS_GAPS §49)

- **Every pickup lists its tailgate.** 4,626 of 27,018 pickups had none (Super Duty, F-250, F-350,
  Frontier, Tundra, 2500/3500 GM trucks ...); 176 are left, 161 of them trucks without any list.
  With years where a carmaker's part number gives them (2,809 trucks), else without (1,641).
- 239 trucks sold as a bare chassis no longer list a tailgate or bed; the Ram 2500 lists it once.
- 386 GMC Sierras of 1988-98 have the list of the same truck named C1500.
- **Parts tab:** the groups of twin trucks now know the names yards use ("Silverado 1500", not only
  "Silverado"). Trucks in the Silverado/Sierra 1999-2006 group: 359 before, 3,133 now. New "Likely"
  groups across 1500, 2500 and 3500 of one model line, by the carmaker's part number.
- Checked: all 68 scraper tests, all 329,404 cars before and after (no list lost), the search in a
  browser. In effect with the first scan started after the push.
- **For the owner** (hold of 11-06 on body parts across models): may the Parts tab treat these as
  the same tailgate, "Likely"? The catalogs give one number each: Chevrolet and GMC (HD trucks,
  1988-98), F-250 and F-350 Super Duty 1999-2007 with the F-150 1997-2003, F-150 2004-08 with the
  Lincoln Mark LT, Ram 1500 with 2500/3500 2011-18, Mazda B2300 to B4000. Table: §49.4.
- **Next** (added to the list of 05:05): a list for the 1986-93 Mazda B2000, B2200, B2600 (59
  trucks); the Parts tab can still offer a bare chassis as a tailgate donor.

## 2026-12-24 08:52 UTC (hub) Parts tab: wrong "Same part" and prices from another row (PARTS_GAPS §50)

- Found while checking the lines "same part on other cars" for the planned public pages: some shared
  groups joined cars whose part differs, and the Parts tab offers every car of a group to every other.
  Worst cases: a whole Acadia or Enclave liftgate "Verified" for a Traverse (the row was the liftgate
  **motor**), headlights of Crown Victoria, Grand Marquis and Town Car for each other, BMW 3 Series
  sedan and coupe lamps mixed across facelifts, Escape mirrors of 2001-07 and 2008-12 mixed.
- All 88 groups compared with our own crawl of the carmakers' numbers; 16 corrected or split by
  version, now 99. New: `"eras"` on a group, sets of cars per part in `TRIM_PLATFORM_GROUPS`.
- The resale value of "Liftgate / hatch" came from the liftgate motor on 18,487 cars, of "Fender"
  from the VW Fender stereo on 268, and so on. The words now find the part itself. **3,056 of the
  liftgate cases were mine:** the rows "Hatchback Tail Lights" of §47, live since 05:18 UTC.
- Checked: all 68 scraper tests, all 329,404 cars before and after (no row lost or gained), the
  search in a browser (donor counts in §50.4). In effect with the next scan that publishes.
- **Next:** in the app, let a group donor's own row years decide too (§50.5).

## 2026-12-24 09:27 UTC (hub) First scan with §49 and §50 and the short parts file: checked

Scan 51544926111 (started 08:23 UTC, published 09:22); 326,508 cars are also in the one before.

| Check | Result |
|---|---|
| Lists | 327,784 cars at 302 yards; no car lost its list, 87 gained one, 4,028 have none (before 4,119) |
| §49 tailgates | 175 of 26,834 pickups have no sure tailgate; 160 of those have no list at all |
| §50 groups | 99 groups and the new words are out; Traverse liftgate near Chicago 794 -> 334 donors, Crown Victoria headlights 107 -> 26, 325i headlights 58 -> 21, Escape mirrors 513 -> 159, Silverado 1500 tailgate 221 -> 407 |
| Parts file | `inv/partrows.json` 1.31 MB, 107 kB packed; the phone browser loads it instead of `partsets.json` (268 kB packed since the sorting) and shows the first card without errors |

## 2026-12-24 10:18 UTC (hub) Dash parts, window switches, regulators: the years one number covers (PARTS_GAPS §51)

- Gauge cluster, climate panel, window switch and window regulator claimed the whole body. Now they
  end where the carmaker's part number changes: `scraper/number_breaks.txt`, written by
  `scraper/oem_fitment/number_breaks.py` from our own crawl, read by the matcher. Narrowing only.
- All 327,784 cars before and after: no list lost, no price changed, nothing wider; years narrower on
  172,461 cars. A 2009 Edge near Chicago: 105 climate panel donors instead of 278, because the dash
  was new in 2011. How often a break is wrong was measured (§51.1).
- Five shared groups corrected (§51.2; a plain Impreza's manual climate panel was offered for a WRX),
  the groups' notes are in plain words, and no row names a model year nobody could buy (Maxima 2015,
  Murano 2008; §51.3).
- Checked: all 70 scraper tests, the comparison above, donor counts in a phone browser. In effect
  with the next scan that starts after the push.
- **Next, by value** (on top of the list of 05:05 UTC):
  - Measure the same tool on lamps, mirrors and tailgates (§51.5), then use it there.
  - Body parts that change with a facelift (liftgate, trunk lid, bumpers, hood, fenders, grille) are
    offered across the whole body in the Parts tab. The year groups exist now (§52, entry below).
  - In the app, let a group donor's own row years decide too (§50.5).

## 2026-12-24 11:13 UTC (hub) Body panels: which years share a bumper, grille, hood, fender, door or lid (PARTS_GAPS §52)

- `scraper/oem_fitment/panel_years.py` writes `scraper/panel_years.txt` from our own crawl of the
  carmakers' part numbers: 3,490 lines, a group of years per number, "?" where no number covers a
  group. Only groups with a number are claimed. When one catalog list is hidden, 0 of 314 firm
  changes are wrong; the weakest kind is wrong in 8% and needs a second source.
- A facelift is no answer by itself: over 323 of them the grille keeps its number in 19%, the front
  bumper in 28%, the hood in 74%, a fender in 79%, a door in 90% (corrected 15:10 UTC; the first
  numbers here were counted wrong, PARTS_GAPS §52.1).
- **"Bumper" is the one you see.** Before the pages went out I read what the catalogs call each
  number: bars behind the cover, lower strips and side pieces stood behind claims (Frontier 2005-19,
  Flex 2009-19, Sable 2000-05). They are out, and trucks count their metal bumper only.
- Shown on the public `/fits` pages (`ops/seo.md`). No parts list, no price and no donor count
  changes. In the Parts tab only the caveat lines of bumpers, hood, trunk lid and liftgate say what a
  facelift does to them, with the next scan, also in the apps people have.
- Checked: all 71 scraper tests, the pages of all 392 models, the 160 most common bodies by eye.
- **The Parts tab's half (11:29 UTC).** The data is on main: `docs/data/oem/<panel>.json` carries `cuts`
  (sure changes only) from the next scan on; apps in the field ignore it. The app part went live with
  the body style question on 2026-12-25 (`pf_cuts_e2e.mjs`, 29 checks). Effect near Chicago: 2009 Edge front bumper 278 →
  145 donors, 2008 Camry 150 → 114, 2005 Silverado 1500 grille 221 → 113, 2002 Civic hood 160 → 89.

## 2026-12-24 11:40 UTC (hub) A mistyped VIN decides nothing; the last engine rows are out (PARTS_GAPS §53)

- 139 cars have a VIN that names another year than the yard. In 33 the VIN was mistyped or misread and
  gave the car the parts of another generation, or none (2024 Terrain, four Cruzes, 2016 Malibu, 2012
  Caravan …). The check digit tells which side is wrong. 41 cars changed, 8 got a list they lacked.
- Eight cars with a placeholder year (0, 1901) and a sound VIN take the VIN's year.
- Rule 4: "1.0L 3-Cylinder Engine Parts" out; the turbo rows of the Neon SRT-4, Lancer Ralliart and
  Eclipse no longer name a drivetrain or gearbox. 181 cars, no list lost.
- **The basics for cars without a VIN (§54):** 1,300 cars of 289 models (Aztek, Eighty-Eight, Contour, MKT ...)
  get the basic parts because VIN-decoded cars of the same model and year on the lots show their engine and
  body. With pickups listed by number ("1500 Pickup"), family names ("L-Series"), old trucks and Canadian cars the
  US decoder does not know (§54.1-54.3) it is about 1,640. Cars without a list: 4,028 → about 2,390, of which
  about 520 from 1988 on.
- In the data with the scan of about 12:23 UTC; check it together with §51.

## 2026-12-24 15:15 UTC (hub) The scan with §51-§54 is checked; a new number beside the old one (PARTS_GAPS §55)

- The scan published at 13:29 UTC has it all: 327,835 cars, 302 yards. Of 327,367 cars that were there before,
  0 lost their list and 1,636 gained one. Without a list: 2,392 (524 of them from 1988 on). 49 cars have another
  best value and 145 other row names, all expected (Metro, Neon SRT-4, Lancer Ralliart, Eclipse, VIN typos).
  The dash years are right on the six sample cars. Rule 4 words left: only transfer-case rows (open question).
- **A mistake of mine on the public pages, corrected (§55):** where Ford or Toyota lists a second number from a
  facelift on beside an older one that runs on, the page said one part fits all years (Focus hood 2012-2018).
  Such years are two groups now and the page says why. 87 models. No parts list, price or donor changes.
- `scraper/oem_fitment/facelift_study.py` counts what a facelift changes; public page in `ops/seo.md`.
- Next, by value: as before; plus the caution of §55 for donors in the Parts tab.

## 2026-12-24 17:05 UTC (hub) Engine groups of the Parts tab (PARTS_GAPS §56); scan of 16:43 checked

- **A wrong promise is gone.** "Engine assembly" said "any donor in this family carries the same long block"
  also where a group mixes sizes (54 of 184 groups, 89,536 cars). The text now says to match size and engine
  code. It is data, so the installed apps have it too. Still open in the app: the "Verified" chip on a donor of
  another size (with §48, needs the owner's OK for the refused test command).
- **One entry per engine.** Owners of 22,765 cars had to choose between two entries that can hold the same
  engine and saw only a part of the donors; 4,700 are left, all real questions (changeover years, turbo or not).
- The 6.0 of the 2007-13 GM trucks has its own entry, so the hybrid caution no longer sits on every Tahoe.
- About 2,900 cars whose name is spelled differently find their engine; the Miata under the app's own name too.
- Near Chicago, before → after: 2009 Town & Country alternator 231 → 258 donors without a question, 2005 Acura TL
  41 → 57, 2010 Tahoe starter 0 → 18 verified, 1996 Suburban 1500 starter 0 → 100.
- Live and looked at on a phone screen at 16:55 UTC (182 entries, no error).
- **Scan of 16:43 UTC:** 327,843 cars, 302 yards; 5 cars lost a list and 6 gained one (basics that depend on
  sister cars on the lots, §54), 0 renamed. Without a list: 2,391 (521 from 1988 on).
- Found on the way, not done: NHTSA reads 39 VW CCs as "2.5L 5-cyl", an engine the US car never had; a search for
  "Ram 1500", "F-150" or "Silverado 1500" misses about 160 trucks that yards list as "1500 Pickup", "Pickup F150
  Series" or "1500 Silverado Pickup" (needs the same entry in both name tables, with §48).

## 2026-12-24 18:50 UTC (hub) A part typed into the Cars search opens the Parts tab (`jh-v264`)

- **Before:** "tacoma tailgate" in the box on the first screen answered '"tailgate" is left out: this box finds cars
  ... For a part, use the Parts tab', "tailgate" alone "No car called ...". On the website 24 people searched a part
  in the Parts tab in five weeks with 758 first visits (usage-stats, weeks 46 to 50), and this box is what they see
  first.
- **Now:** the first row is "Tailgate for your Toyota Tacoma / Parts tab", the cars follow. A tap or Enter opens the
  Parts tab with car, year (when one year was typed) and part filled in; the link code of 12-24 does the rest. A word
  for two parts ("door", "bumper", "intake") offers both. A part alone works too, and is for the car the list is
  narrowed to. A car with none near keeps its Watch offer below. Still typing ("tacoma tailg"): the car stays first.
- **The words** are in `CAR_SEARCH_PARTS` (all 45 parts of the tab; the unit test compares them with
  `interchange.json`: a new category needs a line there). No fitment is decided there.
- **When it offers nothing** (rule 3, no guesses): the text is a car's name or the start of one (Trans Sport, Transit,
  Mirage); words nobody knows ("door handle", "steering wheel", "back seat", "manual transmission"); words that make
  it another part ("engine mount", "seat cover", "radiator cap").
- Counted as `pf-link/box`; usage-stats "Parts tab per week", column `from_search_box`.
- Tests: car_search_unit (203), car_search_e2e (79), layout at 320 px (`car-search-part`).
- Seen on the way: 14 cars carry a model name cut off by the yard's system ("Wrangler Unlimi", "Proteg", "Contou",
  "Countryma", "Ramcharge") and so miss their alerts and part lists. Done the same evening, next entry.

## 2026-12-24 20:50 UTC (hub) Car names cut off, mistyped or with the trim behind them

- 93 cars stood under 76 names nobody looks for: cut off ("Wrangler Unlimi"), mistyped ("Expedtion", "Sihlouette",
  "Arcadia" for an Acadia), with the trim in the name ("Silverado 1500 Lt", "Accord Ex-L"), "Benz C-300", "Scion Scion tC".
  61 are at Indian River in Vero Beach, 19 at Eichelberger's in Spring Grove. They missed searches and alerts, 15 had no
  parts list.
- Fixed in the name table of the scraper (`_MODEL_CANON_BY_MAKE`). **In the data since 21:29 UTC, checked:** 88 cars
  changed their name (the other 5 have left the yards), none of the old spellings is left, 12 cars gained a parts
  list, none lost one. Every published name was run through the old and the new code: exactly these change. Where a
  car has a VIN it agrees.
- Left as they are, because the name says something or its VIN disagrees: "E320 4 matic", "Silverado C1500" (1998), a 1995
  Ford "Granad", a Hyundai "K5" whose VIN says Elantra, a MINI "S".
- Open: one car is a "Del Sol", 13 are "Civic Del Sol". The parts catalog's map knows "Del Sol" only
  (`oem_fitment/model_map.json`), so the 13 get nothing from it: bring the map to "Civic Del Sol" with the next catalog build.
- Tests: `test_model_normalization.py`. How to find new ones: names with up to five cars that look like a name with 25
  or more of the same make (`difflib`, same digits). Worth a look once a month.

## 2026-12-25 17:55 UTC (hub) The Parts tab asks which body is yours, and keeps to your side of a facelift (`jh-v270`)

- **Body style (§48).** For the 18 body parts that differ between bodies (tail lights, trunk lid, doors, window
  regulators, mirrors, front seats, for some cars the front end) the tab asks "Sold as a sedan or coupe, and this part can differ between them.
  Which one is yours?" Before an answer every card names its car's body. After it: matching cars first, then
  "No body style listed: check first" (about one in six), then "Another body style: this part may differ". The
  answer goes into the watch and the forecast, and is kept for that car; another car (picked, or from a link)
  is asked again. Half of the parts people picked since 11-12 are of this kind.
  2009 Accord tail lights near Chicago: 65 donors before, 6 for a coupe.
- **Facelift (§52.3).** A body panel is offered only from the years your side of the facelift covers; the rest is named
  in one line ("Left out: 38 cars of the same generation from 2011-2014 ..."). Only sure changes count.
- Website now; in the apps with the version after 1.13.9.
- Tests: the six unit tests by name (owner's OK of 12-25), pf_body_e2e (64), pf_cuts_e2e (29), pf_link_e2e (30, new: a
  link to another car asks again), every regular browser test, all Parts tab screens at six widths.
  `row_space_e2e` measured the "Walk the rows" screen while it was still sliding in and failed now and then; it waits now.
- **Next on this list:** a donor's own row years decide inside a platform group (§50.5); the engine's size asked for engine
  assemblies (§56); "Find one near you" on `/fits` for body panels and lamps too (the tab can ask now).
