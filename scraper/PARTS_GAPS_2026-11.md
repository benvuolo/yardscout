# Parts-gap curation — 2026-11

The most common cars on the lots matched only the generic commuter rows
(headlights, mirrors, tail lights, the seven consensus evergreens), so their
Pro value lines said little about the car. This pass adds model-specific
rows, one model at a time, with the owner reviewing each before the next.

**Basis for every row**

- *Pull cost*: the median of the category across the 30 yard price lists the
  app already publishes (`docs/data/*_pricing.json`, 2026-11-03), e.g.
  fuel pump $24, throttle body $32, A/C compressor $40, fan assembly $16,
  seat $24 (power seats run higher), alloy wheel $25 each, spoiler $28,
  tail light $23, headlight $10–25.
- *Band*: a conservative used-OEM resale anchor for that exact part, kept
  in line with the audited bands for the same category elsewhere in the
  table (e.g. the Camry/Accord headlight and seat rows). The display pass
  (`_resale_sold_calibrate`) scales anchors down toward sold prices, and
  the live eBay feed (`ebay_prices.py`) replaces each band with real
  listing data once the keys exist. These anchors are placeholders for
  that, not claims of measured sold prices.
- *Gates*: options (spoilers, leather, wheels, HID) are flagged `option`
  so they ship "if equipped" and add $0 to ranking; coupe-only parts use
  the new `body` gate, which the VIN decode confirms or excludes.
- Never engines, transmissions or catalytic converters.

## 1. Nissan Altima (8,700 cars tracked; #3 nationally)

Generations: L31 2002–2006 · L32 2007–2012 (sedan + 2008–2013 coupe) ·
L33 2013–2018 · L34 2019+.

| Row | Years | Gate | Why |
|---|---|---|---|
| Electronic Steering Column Lock (ESCL) | 2007–2012 | — | Push-button start was standard on every L32; the ESCL is the generation's famous failure (dealer fix $800+), so working used units sell steadily. Overlay row widened from 2009-only. |
| Fuel Pump Module | 2002–2018 | — | Common DIY replacement on QR25/VQ35 cars; cheap pull, reliable seller. |
| Electronic Throttle Body | 2002–2018 | — | Known QR25DE failure point; match the part number across the three generations. |
| A/C Compressor | 2002–2018 | — | High-population application; verify the clutch spins. |
| Radiator Fan Assembly | 2002–2018 | — | Dual-fan assembly, frequent failure, low pull cost. |
| Rear Spoiler (factory) | 2002–2018 | option | Trim-package option on every generation. |
| Leather Power Driver Seat (SL) | 2007–2018 | option | SL package; never VIN-decodable. |
| 17"/18" Alloy Wheels (set) | 2007–2018 | option | SE/SL/SR wheels; set price, local sale. |
| HID Xenon Headlights (pair) | 2010–2012 | option | 3.5 SR premium package only; rare. |
| Headlights w/ LED Signature (facelift) | 2016–2018 | — | The 2016 facelift lamps resell well above the pre-2016 halogen row, which now stops at 2015. |
| Coupe Tail Lights (pair) | 2008–2013 | body: coupe | Coupe-only lamps, far fewer cars built. |
| Coupe Headlights (pair) | 2008–2013 | body: coupe | Same. |

Also: the overlay's Bose row extended 2005–2012 (the base entry covers
2013+).

Not added, on purpose: CVT (transmission), QR25DE/VQ35 engines, catalytic
converter, key fobs (programming), ignition coils (cheap new).

## 2–10. The next nine (same basis; "mech" = fuel pump module, A/C compressor, radiator fan assembly)

| Model | Cars | Rows added | Notes |
|---|---|---|---|
| Toyota Camry | 7,600 | mech 2002–17; Entune touchscreen 2012–17 and Entune 3 2018+; JBL and hybrid pack extended to 2015–17; SE/XSE spoiler, 17"/18" wheels, XLE leather seat, sunroof (options) | The 2012–17 Camry had no head-unit row at all. |
| Honda Civic | 6,500 | mech per generation 2001–15; EX sunroof, EX/Si wheels (options); tail lights; 8th-gen EX-L navigation unit (option) | Rows go on the generation entries, since the split replaces the base entry. |
| Ford Focus | 6,350 | mech 2008–18; DCT transmission control module 2012–18; MyFord Touch screen 2012–14; mirrors and tail lights (the entry had neither); hatchback tail lights (body gate); Titanium wheels and heated leather seats (options) | The TCM is the electronic module, not the gearbox. |
| Chevrolet Malibu | 5,760 | mech 2004–24; sunroof, LTZ heated leather, 17"/18" wheels, remote-start BCM (options) | |
| Ford Escape | 4,850 | mech 2001–19; EcoBoost turbo 2013–19 (option: engine not gated); AWD power transfer unit 2013–19 (drive gate); MyFord Touch 2013–16; roof rack crossbars; heated leather (options) | PTU confirmed only on an AWD decode; FWD decodes exclude it. |
| Chevrolet Equinox | 4,140 | mech 2005–24; mirrors and tail lights (missing before); AWD rear differential/transfer unit (drive gate); sunroof, Pioneer audio, LTZ leather, 18"/19" wheels (options) | |
| Nissan Sentra | 4,130 | mech 2007–19; SR spoiler and SR 17" wheels (trim); Bose (SL), sunroof, leather seat (options) | |
| Toyota Corolla | 3,450 | mech 2003–19; S/XSE spoiler, 16"/17" wheels, sunroof (options) | |
| Hyundai Elantra | 3,170 | mech 2007–16; headlights, mirrors, tail lights for 2011–16 (the overlay's cover 2005–10); Limited navigation and heated leather, sunroof, wheels (options) | |

**Merge fix that came out of this:** the overlay merge used to skip any
part whose name already existed in the entry, regardless of years, so a
new 2011–16 Elantra headlight row silently dropped the 2005–10 one. It now
skips only when the model-year windows overlap.

## 11. Breadth pass (2026-11-04)

Measured against the lots (334k cars): 9% of cars had no entry at all and 9%
matched only generic rows.

- **101 mid-volume models with no entry** (80–490 cars each, ~16,500 cars:
  Lincoln MKZ/MKX/MKS, Uplander, Mazda5, Windstar, Spark, Captiva Sport, Juke,
  Encore, Park Avenue, Stratus, Trax, Escort, Volvo S40/V70/XC60/C70, Fiat
  500, Jaguar S-/X-Type/XF/XJ, Infiniti QX60/Q50/EX35/I30 …) get the commuter
  lamp/mirror rows plus the consensus evergreens (`_GAP_GENERIC_KEYS`).
  Year ranges are the model's US run; nothing model-specific is claimed.
- **Feed spellings routed to existing entries:** "Dodge 1500 Pickup"/"D1500"
  → Ram, "Chevrolet Gmt-400"/K2500/C2500/C10 → C/K, "Chrysler Caravan" →
  Caravan, "Chevrolet Classic" → Malibu.
- **Curated** (same basis as the Altima block): Rogue 2008–20, CR-V 2002–16,
  RAV4 2001–18, Explorer 2011–19 — pre-LED headlight rows (all three had only
  LED rows), the three mechanical pulls, AWD transfer units on a drive gate,
  Entune/navigation units, and option-flagged sunroofs, leather, wheels,
  roof-rack crossbars, JBL/Bose.

## 12. Enthusiast audit (2026-11-04)

The cars people flip most, reviewed row by row:

- **WRX / Impreza:** a "Subaru Impreza WRX" listing matched both the `impreza`
  entry (whose interchange rows carry WRX parts "if equipped") and the `wrx`
  entry, so the hood scoop and intercooler showed twice. The `wrx` entry now
  owns the "impreza wrx"/"impreza sti" spellings, so those listings match it
  alone; it gained headlight and tail-light rows so the WRX card isn't poorer
  than the Impreza one. 1998–2001 2.5RS: gold wheels and hood scoop (trim RS).
- **Miata:** no headlight row existed before 2006. NA pop-up motors + lamps
  (1990–97), NB lamps (1999–2005), NC power-hardtop mechanism (option).
- **4Runner:** 4th/5th gen power rear-window regulator (a known failure),
  sliding cargo deck and 3rd row (options), Limited X-REAS shocks (trim),
  2014–19 Entune unit.
- **Tacoma:** TRD skid plate, TRD Pro grille and colour-matched flares were
  listed as if every truck had them; now option-flagged. Added deck-rail
  system (option), 2nd-gen flares (option), 3rd-gen Entune unit.
- **Cherokee XJ:** had three rows. Added liftgate, uncracked dash bezel and
  door panels (the plastics everyone hunts), tail lights, 1997–2001
  composite headlights and fog lights (option), mirrors.
- Civic Si needed nothing; vPIC supplies its trims and the rows were right.

## 13. Measured block (2026-11-04): Camry/Corolla 1990s, Accent, LeSabre, LaCrosse, Soul

**Measurement.** Every distinct year/make/model on the lots (333,460 cars,
`docs/data/inventory_live.json`) re-matched with the current tables;
"generic-only" means every matched row is in the miner's generic tier
(`GENERIC_PART_TOKENS` in `mine_coverage_gaps.py`: lamps, mirrors, window
regulators/switches and the consensus evergreens). `interchange_coverage.py`
measures engine-family donors, not this, so the count was taken offline
with the same rule (the miner's `--no-fetch` analysis; its eBay page fetch
was not used, see rule 2). Before this block: no entry 12,298 cars (3.7%),
generic-only 43,010 (12.9%).

| Order | Model (years) | Cars | Generic-only before |
|---|---|---|---|
| 1 | Toyota Camry 1990–2001 | 2,271 | 2,047 |
| 2 | Hyundai Accent | 1,331 | 1,323 |
| 3 | Buick LeSabre | 1,144 | 1,098 |
| 4 | Buick LaCrosse | 1,077 | 1,077 |
| 5 | Toyota Corolla 1990–2001 (+2002) | 1,044 | 983 (+153 for 2002) |
| 6 | Kia Soul 2010–2013 | 1,673 total | 915 (all 2010–13; 2014+ already curated) |

**Pull costs**, re-checked against the 30 price lists (median of each yard's
median, regex on the description): fuel pump $25, A/C compressor $40,
radiator/cooling fan $21, spoiler $26, sunroof $39, alloy wheel $22, tail
light $21. These are within a few dollars of the §1 figures, so the new rows
reuse the audited `_GAP_MECH` costs and the existing row templates (sunroof
$30, leather power seat $40, wheel set $100) unchanged, for consistency.

**Generation bounds.** `_GEN_MECH_EXCLUDE_RE` keeps pump/compressor/motor
rows out of the automatic generation split, which is why the §2–10
mechanical rows show spans like "2002–2017". The rows in this block are
bounded per generation by hand (`_per_gen`), so no new "fits" badge crosses a
generation. The older spans are left as they are (an owner decision, not
changed in passing).

### 13.1 Toyota Camry 1992–2001 (XV10 1992–96, XV20 1997–2001)

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 1992–96, 1997–01 | — | Same commodity pulls as the 2002–17 rows; every car has them. |
| Leather power driver seat (XLE) | 1992–96, 1997–01 | option | XLE trim from 1992; not VIN-decodable. |
| Sunroof glass + motor | 1992–96, 1997–01 | option | Optional on LE/XLE. |
| Alloy wheels (set) | 1992–96, 1997–01 | option | Band below the 17"/18" row (smaller, older wheels). |

Left out, no stated basis: JBL audio before 2002 (offer years not confirmed),
coupe (1994–96) and wagon (1992–96) body lamps (exact years not confirmed),
distributor (ignition; cheap new). 1990–91 (V20) stays outside the entry.

Result: Camry 1990–2001 generic-only 2,047 → 0. Lots: generic-only 43,010
(12.9%) → 40,963 (12.3%); no-entry unchanged at 12,298 (3.7%).

### 13.2 Hyundai Accent 2000–2017 (LC 2000–05, MC 2006–11, RB 2012–17)

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2000–05, 2006–11, 2012–17 | — | Commodity pulls on every car. |
| A/C compressor | 2000–05, 2006–11 | option | A/C was optional on the base LC/MC cars. |
| A/C compressor | 2012–17 | — | Standard on the RB. |
| Tail lights (pair) | 2000–05, 2006–11, 2012–17 | — | The entry had no tail-light row. |
| Hatchback tail lights | 2006–11, 2012–17 | body: hatchback | 3-door (MC) / 5-door (RB) lamps differ from the sedan's; fewer built. Same band as the Focus hatch row. |
| Sunroof, alloy wheels | 2006–11, 2012–17 | option | SE/premium-package options. |

Left out, no stated basis: LC (2000–05) hatch lamps, sunroof and wheels
(offer years not confirmed), SE rear spoiler. Headlights and gauge cluster
were already generation-split. 2018+ (HC, 29 cars) not in this block.

Result: Accent generic-only 1,323 → 29 (all 2018+). Lots: generic-only
40,963 (12.3%) → 39,669 (11.9%).

### 13.3 Buick LeSabre 1992–2005 (1992–99, 2000–05)

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 1992–99, 2000–05 | — | Commodity pulls on every car. |
| Leather power driver seat (Limited) | 1992–99, 2000–05 | option | Limited trim; not VIN-decodable. |
| Alloy wheels (set) | 1992–99, 2000–05 | option | |
| Tail lights (pair) | 2000–05 | — | The entry had none. |
| Sunroof | 2000–05 | option | |

Left out, no stated basis: 1992–99 tail lights and sunroof (a mid-run
lamp change could not be confirmed), head-up display (offer years not
confirmed), upper intake plenum (an engine component, and buyers replace the
failure-prone OEM part with the revised new one, so a used one has little
value). Pre-1992 LeSabres (46 cars) stay outside the entry.

Result: LeSabre generic-only 1,098 → 0. Lots: generic-only 39,669 (11.9%)
→ 38,571 (11.6%).

### 13.4 Buick LaCrosse 2005–2016 (W-body 2005–09, Epsilon II 2010–16)

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2005–09, 2010–16 | — | Commodity pulls on every car. |
| Tail lights (pair) | 2005–09, 2010–16 | — | The entry had none. |
| Headlights (clear, non-hazed) | 2005–09 | — | Halogen lamps; the entry's only lamp row was the 2010+ HID/LED one. |
| AWD rear differential / transfer unit | 2010–16 | drive: awd/4wd | AWD offered on the Epsilon II; same band as the Equinox row. A FWD decode excludes it. |
| Harman Kardon amp + speakers | 2010–16 | option | Premium-audio option. |
| Sunroof, leather power seat (CXL/CXS), 17"/18" wheels | 2005–09, 2010–16 | option | |

Left out, no stated basis: IntelliLink touchscreen (first model year not
confirmed between 2013 and 2014), halogen lamps for 2010–16 base cars.
2017–19 (8 cars) not in this block.

Result: LaCrosse generic-only 1,077 → 8 (all 2017+). Lots: generic-only
38,571 (11.6%) → 37,502 (11.2%).

### 13.5 Toyota Corolla 1993–2002 (E100 1993–97, E110 1998–2002)

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 1993–97, 1998–02 | — | Commodity pulls on every car. |
| A/C compressor | 1993–97, 1998–02 | option | A/C was optional on the base 1990s cars. |
| Sunroof | 1993–97, 1998–02 | option | |

2002 is included because it is the last E110 year and the 2003+ rows start
at E120 (153 cars). Left out, no stated basis: alloy wheels (offer by trim
and year not confirmed), 1993–97 wagon lamps. 1990–92 (E90, 61 cars) stay
outside the entry.

Result: Corolla 1990–2001 generic-only 983 → 0, and 2002 153 → 0. Lots:
generic-only 37,502 (11.2%) → 36,366 (10.9%).

### 13.6 Kia Soul 2010–2019 (AM 2010–13, PS 2014–19)

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2010–13, 2014–19 | — | Commodity pulls on every car. |
| Tail lights (pair) | 2010–13, 2014–19 | — | The entry had none. |
| Side mirrors (pair) | 2010–13, 2014–19 | — | The entry had none; the row does not claim power mirrors. |
| Sunroof, alloy wheels | 2010–13 | option | 2014+ keeps its trim-gated panoramic-roof row. |

Left out, no stated basis: the 2010–13 premium audio (speaker-light /
Infinity package offer years not confirmed). 2020+ not in this block.

Result: Soul generic-only 915 → 0. Lots: generic-only 36,366 (10.9%) →
35,451 (10.6%).

### 13.7 Block totals and what is next

Before → after (333,460 cars): generic-only **43,010 (12.9%) → 35,451
(10.6%)**, 7,559 cars moved to model-specific rows; no-entry unchanged at
12,298 (3.7%). Leftovers in the six models: Accent 2018+ (29), LaCrosse
2017+ (8), and the pre-entry years (Camry 1990–91, Corolla 1990–92,
LeSabre pre-1992).

Largest generic-only groups now: Ford Focus 2000–07 (1,535), Explorer
1st/2nd gen (1,173), Jeep Compass (911), Kia Rio (781), Buick Century
(704), Chevrolet Aveo (674), VW Passat (652), Buick Lucerne (621), Kia
Forte (582), Buick Regal (576), Hyundai Tucson (564), Kia Sportage (550),
Kia Spectra (548), Subaru Legacy (538), Lincoln MKZ (501).

## 14. Gap-block rows bounded per generation (2026-11-04, owner go-ahead)

**Why.** The part finder (`docs/app.js` ~5926) treats a row's "fits" range
as the same-generation donor window. `_apply_generation_bounds` skips
names containing pump/compressor/motor (`_GEN_MECH_EXCLUDE_RE`) and names it
does not consider sensitive (fans, throttle bodies, AWD units, crossbars),
so 56 rows from the §1–12 blocks shipped spans across generations (e.g.
Camry fuel pump "2002–2017", Malibu "2004–2024"). That made a false
cross-generation fitment claim.

**Change.** Gap-block calls go through `_gap_extend`, which registers each
row object, holding a reference so ids are not reused. `_bound_gap_rows_per_generation()`
runs after `_apply_generation_bounds` and splits any registered row that
crosses a `GENERATION_BREAKS` break (every gap model has breaks; no
PARTS_GAPS notes were needed). Rows from outside the gap blocks are not
touched.

**Rows split (56 → 153 per-generation rows):** fuel pump, A/C compressor,
radiator fan on Altima (with throttle body), Camry, Corolla, CR-V, Elantra,
Equinox, Escape, Focus, Malibu, RAV4, Rogue, Sentra; sunroof rows on Camry,
Corolla, CR-V, Elantra, Equinox, Malibu, RAV4, Rogue, Sentra; AWD rear units
on CR-V, Equinox, RAV4, Rogue; roof-rack crossbars on Escape, RAV4, Rogue;
side mirrors on Equinox and Focus; Malibu remote-start BCM. Civic, Explorer
2011–19, the §12 enthusiast rows and the §13 rows already sat inside one
generation.

**Checks.**
- Bands, costs and gates are identical on every piece, and the pieces
  exactly cover the original span.
- Whole-table diff against the previous commit: only those 56 rows changed.
- All 12,740 distinct year/make/model combinations on the lots match
  identical part names, gate statuses and bands before and after; only
  "fits" moved.
- Coverage did not drop: no entry 12,298 (3.7%) and generic-only 35,451
  (10.6%), both unchanged.
- New tests: no registered row crosses a break; the registry holds only
  gap-block entries; spot checks on Camry, Malibu, Altima and Equinox; the
  shared alternator row is untouched.

**Out of scope, still crossing:** 776 rows on 196 entries outside the gap
blocks. These are mostly the shared standard rows (alternator, starter,
climate panel, window regulator and switch, control module, mirrors) plus
some power liftgate/sliding-door motors and tow mirrors. Not changed here:
owner decision whether those get the same treatment.

## 15. Every row bounded per generation (2026-11-04, owner: "go on the 776 rows")

**Scope.** The 776 rows outside the gap blocks whose "fits" span crossed a
`GENERATION_BREAKS` break (196 entries): mostly the shared standard rows
(alternator, starter, climate panel, window regulator and switch, control
module, mirrors), plus overlay rows (e.g. Elantra 2005–10 lamps across the
2007 break, Camry JBL 2002–14), liftgate/sliding-door motors, tow mirrors,
and platform-family rows.

**Change.** `_bound_gap_rows_per_generation` became `_bound_rows_per_generation`.
It now applies to every row on a `GENERATION_BREAKS` model and runs once,
right after `_apply_platform_families` (the overlay merge and the platform
copies are the last steps that add rows). Each crossing row becomes one row
per generation; bands, costs, gates and `sharedWith` carry over; nothing is
dropped. The §14 gap-block registry is still recorded.

**Ordering matters, caught in testing.** A first version ran the pass before
the platform families. The families locate each member's row by name and
best year overlap, so their interchange note landed on one generation piece
only. Per-car comparison showed 200 car/part notes lost, e.g. 2008–11 Escape
mirrors losing "Tribute/Mariner share doors", 2002–03 Camry alternators the
1MZ note, and the Yukon Autoride note. Running after the families fixed it.

**Checks.**
- Table: 5,079 → 6,649 rows; the 776 crossing rows became 2,346 pieces with
  identical fields that exactly cover the original years. No row on a
  `GENERATION_BREAKS` model crosses a break now.
- Lots: all 12,740 distinct year/make/model combinations match identical
  part names, gate statuses and bands, and identical `sharedWith` notes, as
  before. Only "fits" changed.
- Coverage unchanged: no entry 12,298 (3.7%), generic-only 35,451 (10.6%).
- `test_interchange.py`, `test_consensus_parts.py`, `test_vpic_fixes.py` and
  the other offline scraper tests pass; the platform/trim/generation/engine
  lints are clean.
- `test_parts_gaps.py`: three checks asserted the old cross-generation
  spans (Elantra overlay lamps "2005–2010", Camry JBL "2002–2014", and the
  §14 "alternator untouched" check). Each now asserts the per-generation
  span and keeps its intent. New checks: no row on any `GENERATION_BREAKS`
  model crosses a break, and interchange notes survive the split.

Models not in `GENERATION_BREAKS` are unchanged (no break data to bound by).

## 16. Next measured block (2026-11-04, owner: "start the next parts block")

Same basis and measurement as §13. Every row is bounded to one generation
(or facelift window where the notes give one), and §15's pass guarantees
no row crosses a `GENERATION_BREAKS` year. Before: generic-only 35,451
cars (10.6%), no entry 12,298 (3.7%).

| Order | Model (years) | Generic-only cars |
|---|---|---|
| 1 | Ford Focus 2000–07 | 1,535 |
| 2 | Ford Explorer 1991–2001 | 1,173 |
| 3 | Jeep Compass 2007–16 | 911 |
| 4 | Kia Rio 2001–23 | 781 |
| 5 | Buick Century 1983–2005 | 704 |
| 6 | Chevrolet Aveo 2004–11 | 674 |
| 7 | VW Passat 1998–2011 | 652 |
| 8 | Buick Lucerne 2006–11 | 621 |

New pull-cost medians (30 lists): transfer case $83, shock/strut $13,
amplifier $24, rear differential $36. The rows below reuse the audited
templates; these medians are recorded for the categories they touch.

### 16.1 Ford Focus 2000–2007 (C170)

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2000–04, 2005–07 | — | Every car. Split at the 2005 facelift, which also changed the engine (Zetec → Duratec 2.0). |
| A/C compressor | 2000–04, 2005–07 | option | A/C was optional on the early base cars. |
| Sunroof | 2000–04, 2005–07 | option | |
| SVT front seats (pair), SVT 17" wheels | 2002–04 | trim: SVT | SVT Focus run. Seat band matches the audited leather-seat pair rows. |

Windows follow the repo's own Focus platform notes (00–04 housings, HVAC
and switchgear shared). Left out, no stated basis: ZX3/ZX5 hatch and wagon
lamps (whether the rear lamps changed in 2005 is not confirmed), Audiophile
audio. The existing 2000–07 lamp rows were left as they are; they cross the
2005 facelift, which is not a `GENERATION_BREAKS` year.

Result: Focus 2000–07 generic-only 1,535 → 0. Lots: generic-only 35,451
(10.6%) → 33,916 (10.2%).

### 16.2 Ford Explorer 1991–2001 (1991–94, 1995–2001)

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module | 1991–94, 1995–01 | — | In-tank on every truck. |
| A/C compressor | 1991–94, 1995–01 | option | Not confirmed standard on base XL trucks. |
| Transfer case shift motor | 1991–94, 1995–01 | drive: 4wd/awd | Electric-shift 4x4 and the 1996+ AWD; a RWD decode excludes it. Same band as the Grand Cherokee row. |
| Leather power driver seat (Eddie Bauer/Limited), sunroof, alloy wheels | 1991–94, 1995–01 | option | |

Left out, no stated basis: a radiator-fan row (these trucks use an
engine-driven clutch fan, not the electric assembly the row describes), the
transfer case itself (a drivetrain gearbox, kept out with transmissions),
Mach audio (offer years not confirmed), 2-door Sport body parts.

Result: Explorer 1991–2001 generic-only 1,173 → 0. Lots: generic-only
33,916 (10.2%) → 32,743 (9.8%).

### 16.3 Jeep Compass 2007–2016 (MK49)

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2007–16 | — | One generation; mechanicals carried through the facelift. |
| A/C compressor | 2007–16 | option | Standard fitment on the base car not confirmed. |
| AWD rear differential / transfer unit | 2007–16 | drive: awd/4wd | Freedom Drive cars; same band as the Equinox row. |
| Tail lights, side mirrors (pair) | 2007–10, 2011–16 | — | The entry had neither; split at the 2011 facelift. The mirror row does not claim power mirrors. |
| Sunroof, leather power seat (Limited), alloy wheels | 2007–16 | option | |

Left out, no stated basis: Boston Acoustics audio (offer by year not
confirmed), the CVT (transmission). The existing headlight row spans
2007–16 across the 2011 facelift, which changed the front end. It is not a
`GENERATION_BREAKS` year, so the row was left as is and is flagged here.

Result: Compass generic-only 911 → 0. Lots: generic-only 32,743 (9.8%) →
31,832 (9.5%).

### 16.4 Kia Rio 2001–2017 (DC 2001–05, JB 2006–11, UB 2012–17)

The JB and UB share their platforms with the MC and RB Accent, so the rows
follow §13.2.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan, tail lights | 2001–05, 2006–11, 2012–17 | — | Every car; the entry had no tail-light row. |
| A/C compressor | 2001–05, 2006–11 | option | Optional on base cars. |
| A/C compressor | 2012–17 | — | Standard on the UB. |
| Hatchback tail lights | 2006–11, 2012–17 | body: hatchback | Rio5 / 5-door lamps differ from the sedan's. |
| Sunroof, alloy wheels | 2006–11, 2012–17 | option | SX/EX options. |

Left out, no stated basis: 2001–05 Rio Cinco wagon lamps, sunroof and
wheels; 2018+ (YB, 30 cars, not in this block).

Result: Rio generic-only 781 → 30 (all 2018+). Lots: generic-only 31,832
(9.5%) → 31,081 (9.3%).

### 16.5 Buick Century 1986–2005 (A-body to 1996, W-body 1997–2005)

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 1986–96, 1997–05 | — | Every fuel-injected car; the FWD A-body has an electric fan. |
| A/C compressor | 1986–96 | option | Standard fitment not confirmed on base A-bodies. |
| A/C compressor | 1997–05 | — | Standard on the W-body. |
| Side mirrors (pair) | 1997–05 | — | The entry had none. |
| Leather power driver seat (Limited), alloy wheels | 1997–05 | option | |

Left out, no stated basis: 1982–85 cars (carbureted engines had an
engine-mounted mechanical pump; 3 cars stay generic-only), sunroof (offer
not confirmed), the 3.1 V6 intake gaskets/manifold (engine).

Result: Century generic-only 704 → 3 (pre-1986). Lots: generic-only 31,081
(9.3%) → 30,380 (9.1%).

### 16.6 Chevrolet Aveo 2004–2011 (new `GENERATION_BREAKS`: 2007, 2009)

The Aveo had no breaks on record. The T200 ran 2004–06; the T250 sedan
arrived for 2007 while the hatch stayed T200 through 2008, and the Aveo5 was
restyled for 2009. Both years are now breaks, so no window mixes T200 and
T250 cars of one body. This also bounds the existing Aveo rows, e.g. the
headlight row is now 2004–06 / 2007–08 / 2009–11 instead of 2004–11 (§15
pass).

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2004–06, 2007–08, 2009–11 | — | Every car. |
| A/C compressor | same | option | A/C was optional on the base cars. |
| Sunroof | same | option | |

Left out, no stated basis: tail lights and mirrors (2007–08 sedan and
hatch lamps are from different generations, and the rows carry no body
gate that could separate them confidently), Aveo5 hatch-specific rows.

Result: Aveo generic-only 674 → 0. Lots: generic-only 30,380 (9.1%) →
29,706 (8.9%).

### 16.7 VW Passat 1998–2011 (B5/B5.5 1998–2005, B6 2006–11)

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 1998–05, 2006–11 | — | Every car. |
| 4Motion rear differential | 1998–05, 2006–11 | drive: awd/4wd | 4Motion cars only; band matches the audited Audi quattro/Haldex rear-diff row; cost is the rear-differential median ($36). |
| Monsoon amp + speakers | 1998–05 | option | B5 premium-audio option; cost is the amplifier median ($24). |
| Sunroof, leather power seat (GLX), alloy wheels | 1998–05, 2006–11 | option | |

Left out, no stated basis: tail lights and headlights for 1998–2005 (the
B5.5 refresh changed them mid-2001, and 2001 is split across both), W8
parts, Dynaudio on the B6 (offer years not confirmed), coil packs (cheap
new), the DSG/Tiptronic units (transmissions).

Result: Passat generic-only 652 → 0. Lots: generic-only 29,706 (8.9%) →
29,054 (8.7%).

### 16.8 Buick Lucerne 2006–2011 (one generation)

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2006–11 | — | Every car. |
| Tail lights (pair) | 2006–11 | — | The entry had none. |
| Sunroof, leather heated seats (CXL/CXS), Harman Kardon audio, 17"/18" wheels | 2006–11 | option | |

Left out, no stated basis: CXS Magnetic Ride shocks. The only audited band
for that category is the CTS-V's ($300–700 a pair), which is not a fair
anchor for a Lucerne. Also the Northstar V8 (engine).

Result: Lucerne generic-only 621 → 0. Lots: generic-only 29,054 (8.7%) →
28,433 (8.5%).

### 16.9 Block totals

Generic-only **35,451 (10.6%) → 28,433 (8.5%)**: 7,018 cars moved to
model-specific rows. No entry unchanged at 12,298 (3.7%). Compared with the
commit before §16, none of the 12,740 distinct year/make/model combinations
on the lots lost a part or had an existing part's band or gate status
change. `test_interchange.py`, `test_consensus_parts.py` and the other
offline scraper tests pass. Leftovers in these models: Rio 2018+ (30),
Century pre-1986 (3).

## 17. Facelift bounds for appearance rows (2026-11-04, owner: "go on facelifts")

**Rule.** `FACELIFT_BREAKS` lists the first US model year of each mid-cycle
facelift that restyled the exterior. The §15 pass (run after
`_apply_platform_families`) cuts appearance rows, those matching
`_FACELIFT_SENSITIVE_RE` (headlights, tail lights, grille, bumpers,
fog/marker/corner lights), at those years as well as at the generation
breaks. Mechanical and interior rows are not cut at facelifts. A cut
applies to every appearance row on the model even where a source does not
say that particular lamp changed: splitting only narrows a "fits" window,
so it cannot create a false fitment claim; leaving a span across a
facelift could.

**Sources.** Researched 2026-11-04, mostly Wikipedia model pages
(en.wikipedia.org/wiki/<model page>), corroborated by manufacturer press
material where noted. Quotes were read through a summarising fetch tool;
spot-check one against the page before relying on it for fitment.

| Model | Facelift MY | Basis |
|---|---|---|
| Nissan Altima | 2005, 2010, 2016 | L31 "new front grille, all-red taillights"; L32 2010 "new front fascia, hood, and headlights"; L33 2016 "new front and rear bumpers, headlamps, and taillights" (Nissan_Altima) |
| Toyota Camry | 2000, 2005, 2010, 2015 | XV20 "mid-model upgrade to the front and rear fascias"; XV30 "new headlight and taillight designs, redesigned front bumper"; XV40 "updated front fascia, including grille and bumper"; XV50 near-total reskin (Wikipedia per generation; pressroom.toyota.com 2014 NYIAS reveal) |
| Ford Focus | 2005, 2015 | C170 "a new front bumper facia", "new tail lamps"; 2015 refresh "thinner and sharper headlights, a new trapezoidal grille". **2008–11: no facelift found.** |
| Chevrolet Malibu | 2006, 2014, 2019 | 2006 "front fascia removing the chrome bar in favor of a smaller rectangular grille"; 2014 front restyle (Autoblog: headlamps carried over); 2019 "new larger front grille". **2008–12: no facelift.** |
| Honda Accord | 2006, 2011 | hondanews.com 2006: "new front and rear styling with new bumper fascias, front grille"; 2011 "new front fascias and updated tail lamps" (sedan and coupe) |
| Ford Fusion | 2010, 2017, 2019 | 2010 "revised front and rear end fascias"; 2017 "new front and rear end styling"; 2019 "updated front and rear styling" |
| Ford Escape | 2005, 2017 | 2005 "a redesigned front bumper" plus press "new grille and quad headlamps"; 2017 "reshaped LED taillights", new grille |
| Ford F-150 | 2013 | "a new 2011+ Super Duty–styled grille" (twelfth generation page) |
| Chevrolet Cruze | 2015 | US 2015 refresh (new front fascia/headlamps). The 2013 facelift was other markets only, so it is not used. |
| Hyundai Sonata | 2014, 2018 | YF "facelift in late 2013, for the 2014 model year"; LF 2018 "new headlights, tail lights, cascading grille" |
| Nissan Sentra | 2010, 2016 | B16 2010 "Altima-inspired grille", front bumper; B17 2016 "new front and rear bumpers, lights" |
| Chevrolet Equinox | 2016 | "a new grille, headlights, wheels, and front fascia, as well as reworked tail lights" |
| Toyota Corolla | 2005, 2011, 2017 | E120 2005 "revised front bumper and grille"; E140 2011 grille, headlights, bumpers, rear lamps; E170 2017 "new headlight design", "redesigned taillights" |
| Hyundai Elantra | 2014, 2019 | MD 2014 "new front and rear styling with tinted tail lights"; AD 2019 new headlights and "redesigned tail lights" |
| Ford Explorer | 2016, 2018 | 2016 "redesigned front fascia, hood, and lower bumper", "restyled LED tail lamps"; 2018 front fascia and fog-light update |
| Ford Taurus | 2013 | "revised hood, front and rear fascias", "restyled headlamps", LED taillights |
| VW Jetta | 2015 | A6 2015 updates incl. front and rear styling |
| Nissan Versa | 2015 | sedan: "redesigned tail lights and larger headlights". The Versa Note's year is unconfirmed; the cut also applies to it, which can only narrow its windows. |
| Nissan Rogue | 2011, 2017 | S35 2011 "new front fascia and grille"; T32 2017 "restyled headlights and tail lights" |
| Honda Civic | 2004, 2009 | 7th gen 2004 "new headlights, bumper, and grille"; 8th gen 2009 "front bumper and grille were restyled" |
| Jeep Compass | 2011 | Stellantis media release: "new fascia, new headlamps and a new grille ... new rear fascia ... new LED taillamps" |
| Chevrolet Impala | 2012 | "the exterior received a slight refresh"; new grille (cars.com) |
| Kia Optima | 2014, 2019 | kiamedia.com 2014: "updated front and rear fascias"; 2019 US refresh (secondary press for part detail) |
| Mazda3 | 2012, 2017 | 2012 "revised grille and air intakes ... rear valance"; 2017 "new front and rear exterior styling" |

**Left out (no confirmed facelift, or not yet researched):** Focus
2008–11 and Malibu 2008–12 (none found); the Versa Note's own facelift
year and the Elantra coupe (unconfirmed). Every other `GENERATION_BREAKS`
model is not researched yet and is left as is. The top remaining by cars:
Grand Caravan, Odyssey, Expedition, Town & Country, Silverado, Ram, BMW 3,
Maxima, Ranger, Suburban, Traverse, Pathfinder.

**Checks.**
- 75 appearance rows became 152 facelift-bounded pieces, with identical
  fields that exactly cover the original years. No mechanical or interior
  row was touched.
- On the current lots (332,883 cars after today's scan), every distinct
  year/make/model matches identical part names, gate statuses, bands and
  `sharedWith` notes before and after. Coverage is therefore unchanged:
  generic-only 28,395 (8.5%), no entry 12,291 (3.7%).
- `test_interchange.py`, `test_consensus_parts.py` and the other offline
  scraper tests pass. Two `test_parts_gaps.py` checks asserted spans that
  crossed a facelift (Equinox tail lights 2010–17, Elantra headlights
  2011–16); they now assert the facelift-bounded windows.
- New checks: no facelift-sensitive row crosses a listed facelift year;
  every table key is a real entry; Focus/Compass spot checks; a mechanical
  row (Compass fuel pump) is not cut.

## 18. Next measured block (2026-11-04, owner: "start the next parts block")

Same basis as §13/§16. Rows stay inside one generation, and appearance rows
inside one facelift window (§15/§17 pass). Generations, facelifts and the
per-model fitment questions were researched first. Sources are cited per
model; "fetched" means the page was read, while "snippet" (weaker) means
only a search-result summary was available. Before: generic-only 28,344
(8.5%) of 332,476 cars, no entry 12,301 (3.7%).

| Order | Model | Generic-only cars |
|---|---|---|
| 1 | Kia Forte 2010–13 | 582 |
| 2 | Buick Regal (1988–2019) | 574 |
| 3 | Hyundai Tucson 2005–23 | 562 |
| 4 | Kia Sportage 2005–23 | 546 |
| 5 | Kia Spectra 2001–09 | 545 |
| 6 | Subaru Legacy 1995–2004, 2013–14 | 528 |
| 7 | Lincoln MKZ 2007–20 | 507 |
| 8 | Hyundai Elantra 2001–06 | 498 |

### 18.1 Kia Forte 2010–2013 (TD)

Basis: en.wikipedia.org/wiki/Kia_Forte and consumerguide.com/used/2010-13-kia-forte
(fetched). No US facelift: 2012 changed only the Koup door handles and 2013
only wheels and LED DRLs; the 2012–13 restyle seen in search results is
China-market.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan, tail lights | 2010–13 | — | Every car; the entry had no tail-light row. |
| A/C compressor | 2010–11 | option | A/C was in the LX Convenience Package for 2010–11 (Consumer Guide). |
| A/C compressor | 2012–13 | — | Standard from 2012. |
| Koup tail lights | 2010–13 | body: coupe | A separate part number from the sedan's (Kia parts catalog via kiapartsnow; snippet). Same band as the Altima coupe row. |
| Sunroof, alloy wheels | 2010–13 | option | Sunroof optional on EX/SX (Consumer Guide). |

Left out, no stated basis: 5-door hatch-specific lamps (no source says they
differ from the sedan's).

Result: Forte generic-only 582 → 0. Lots: generic-only 28,344 (8.5%) →
27,762 (8.4%).

### 18.2 Buick Regal 1997–2004 (W-body), 2011–2017 (5th gen)

Basis: en.wikipedia.org/wiki/Buick_Regal; cars.com "2014 Buick Regal: What's
New" and "2003 Buick Regal: What's New" (fetched).
- **Facelift 2014 (added to `FACELIFT_BREAKS`):** "New grille styling",
  "Available xenon high-intensity-discharge headlights and LED daytime
  running lights", "LED taillights … new elements that extend into the
  trunklid" (cars.com). The existing Regal lamp rows are now cut at 2014
  as well.
- **No W-body facelift found:** 2003 brought "two new body colors". The
  2003 grille and fascia change belongs to the Century.
- **AWD:** 2014–17 only, with the 2.0T and 6-speed automatic (Wikipedia).

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 1997–04, 2011–17 | — | Every car; A/C as on the W-body Century (§16.5). |
| Tail lights | 1997–04, 2011–13, 2014–17 | — | The entry had none; cut at the 2014 facelift. |
| AWD rear differential / transfer unit | 2014–17 | drive: awd/4wd | Same band as the Equinox row. |
| Leather power driver seat (LS/GS) | 1997–04 | option | |
| Sunroof, leather heated seats | 2011–17 | option | |
| Alloy wheels | 1997–04, 2011–17 | option | |

Left out, no stated basis: the GS supercharger (engine), GS-specific seats
and wheels, and 1988–96 cars (about 70; not researched in this block).

Result: Regal 1997–2017 generic-only 507 → 0 (the remaining 67 are
1988–96 and 2018–19). Lots: generic-only 27,762 (8.4%) → 27,255 (8.2%).

### 18.3 Hyundai Tucson 2005–2021 (JM 2005–09, LM 2010–15, TL 2016–21)

Basis: en.wikipedia.org/wiki/Hyundai_Tucson; consumerguide.com/used/2005-09-hyundai-tucson;
cars.com 2005 "What's New", 2014 "What's Changed", 2019 "What's New"
(all fetched).
- **Facelifts added to `FACELIFT_BREAKS`:**
  - 2009: "slightly freshened exterior styling" (Consumer Guide, no part
    detail; the cut is conservative).
  - 2014: "new projector-type headlights with LED accents and LED
    taillights" (cars.com); in North America only the lamps changed.
  - 2019: "cascading grille", "slightly restyled" bumpers, "revised
    headlight and taillight designs" (cars.com).
- **AWD:** offered on all three generations.
- **A/C:** standard on the 2005 GL (Consumer Guide and cars.com).

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2005–09, 2010–15, 2016–21 | — | Every car. |
| A/C compressor | 2005–09 | — | Standard per the sources. |
| A/C compressor | 2010–15, 2016–21 | option | Standard fitment not confirmed by a source. |
| AWD rear differential / coupling | 2005–09, 2010–15, 2016–21 | drive: awd/4wd | Same band as the Rogue/RAV4 rows. |

Left out, no stated basis: sunroof, leather and wheel rows (option
availability not researched).

Result: Tucson 2005–21 generic-only 558 → 0 (4 cars from 2022–23 remain).
Lots: generic-only 27,255 (8.2%) → 26,697 (8.0%).

### 18.4 Kia Sportage 2005–2022 (KM 2005–10, SL 2011–16, QL 2017–22)

Basis: en.wikipedia.org/wiki/Kia_Sportage; kbb.com/kia/sportage/2009;
autotrader.ca/research/kia/sportage/2014; carscoops.com 2019/02 "2020 Kia
Sportage gets refreshed looks" (fetched).
- **Facelifts added to `FACELIFT_BREAKS`:**
  - 2009: "a new grille and headlamp treatment, color keyed front and rear
    bumpers" (KBB).
  - 2014: "a new front grille", new HID and LED-tail options (autotrader.ca).
  - 2020: "redesigned headlights and bumpers" (Wikipedia), "new front and
    rear fascias" (Carscoops).
- **Lamp rows re-cut:** the existing tail-light and LED-headlight rows are
  now cut at those years (e.g. tail lights 2005–08 / 2009–10).
- **AWD/4WD:** offered on all three generations.
- **Panoramic sunroof:** an SL EX option (cars.com and others; snippets).

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2005–10, 2011–16, 2017–22 | — | Every car. |
| A/C compressor | same | option | Standard fitment not confirmed by a source. |
| AWD rear differential / coupling | same | drive: awd/4wd | |
| Panoramic sunroof assembly | 2011–16 | option | Same band as the Soul row. |

Left out, no stated basis: KM/QL sunroofs, leather, wheels (not
researched).

Result: Sportage 2005–22 generic-only 543 → 0 (3 cars from 2023 remain).
Lots: generic-only 26,697 (8.0%) → 26,154 (7.9%).

### 18.5 Kia Spectra 2000–2003, 2005–2009

Basis: en.wikipedia.org/wiki/Kia_Spectra; consumerguide.com/used/2005-09-kia-spectra;
cars.com "2007 Kia Spectra: What's New" (fetched).
- **Generations:** gen 1 is Sephia-based and runs to early 2004. The LD
  went on sale in spring 2004 as a "2004.5", i.e. still a 2004 model, and
  ran through 2009. With two generations under one model year, 2004 cars
  get no new rows (35 stay generic-only).
- **Facelift 2007 (added to `FACELIFT_BREAKS`):** "updated front and rear
  styling — including the grille, bumper, lights and deck lid"; "the
  Spectra5 received similar styling changes for 2007" (cars.com).
- **Spectra5 hatch:** 2005–09 (Consumer Guide).

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2000–03, 2005–09 | — | Every car. |
| A/C compressor | 2000–03, 2005–09 | option | Standard fitment not confirmed by a source. |
| Tail lights | 2005–06, 2007–09 | — | The entry had none; cut at the facelift. |
| Hatchback tail lights | 2005–06, 2007–09 | body: hatchback | Spectra5 rear lamps; same band as the Accent/Rio hatch rows. |

Left out, no stated basis: gen-1 tail lights (sedan vs 5-door differ and
the 2001 "slight facelift" has no part detail), sunroof, wheels.

Result: Spectra generic-only 545 → 35 (all 2004). Lots: generic-only 26,154
(7.9%) → 25,644 (7.7%).

### 18.6 Subaru Legacy 1995–2004, 2010–2014

Basis: en.wikipedia.org/wiki/Subaru_Legacy; Consumer Guide used reviews
1995–99, 2000–04, 2010–14; autoblog.com 2012/04/04 "Subaru tweaks Legacy and
Outback for 2013" (fetched).
- **Facelifts added to `FACELIFT_BREAKS`:**
  - 2003: "revisions to suspension and front styling" (Consumer Guide); new
    grille and front fascia (cars.com, snippet).
  - 2013: "new front-end styling with a redesigned grille, bumper, and
    headlights" (Consumer Guide).
- **No facelift found for 1995–99:** "no major change for '98".
- **AWD:** standard 2000–04 and 2010–14. In 1995 the base and L were FWD,
  and in 1996 FWD remained only on the L; the whole line was AWD from 1997
  (Consumer Guide). Wikipedia instead says standard from 1996.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 1995–99, 2000–04, 2010–14 | — | Every car. |
| A/C compressor | same | option | Standard fitment not confirmed by a source. |
| Rear differential (match final-drive ratio) | 1995–99 | drive: awd/4wd | FWD cars existed in 1995–96. Cost is the rear-diff median ($36); the band is conservative for an open/viscous rear. |
| Rear differential (match final-drive ratio) | 2000–04, 2010–14 | — | AWD standard. |

Left out, no stated basis: tail lights (sedan vs wagon lamps differ, with
no body split researched), sunroof, leather, wheels. How the Outback is
named on US titles in these years is unconfirmed, so no Outback routing
was changed.

Result: Legacy generic-only 528 → 0. Lots: generic-only 25,644 (7.7%) →
25,116 (7.6%).

### 18.7 Lincoln MKZ 2007–2020 (1st gen 2007–12, 2nd gen 2013–20)

Basis: en.wikipedia.org/wiki/Lincoln_MKZ; jalopnik.com "2010 Lincoln MKZ";
autoblog.com "2017 Lincoln MKZ" (LA 2015); cars.com "2017 Lincoln MKZ first
look" (fetched).
- **New `GENERATION_BREAKS` "mkz": [2013]:** the entry had no breaks.
- **Facelifts added to `FACELIFT_BREAKS`:**
  - 2010: "the split-wing grille and thinner wraparound head lamps", "LED
    taillamps" (Jalopnik).
  - 2017: "the all-new one-piece Lincoln signature grille", adaptive LED
    headlamps (Autoblog).
- **Lamp rows re-cut:** the existing MKZ headlight, tail-light and mirror
  rows are now bounded by generation, and the lamps also by facelift.
- **AWD:** optional with the 3.5 V6 from 2007, and on the 2nd gen with the
  2.0T, 3.7 and 3.0TT. Hybrids were FWD.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2007–12, 2013–20 | — | Every car. |
| A/C compressor | same | option | Standard fitment not confirmed by a source (conservative). |
| AWD rear differential / transfer unit | same | drive: awd/4wd | |

Left out, no stated basis: THX/Revel audio, panoramic roof, seats and
wheels (not researched), the hybrid battery (years known, but no audited
band for this car), the 2006 Zephyr.

Result: MKZ generic-only 507 → 0. Lots: generic-only 25,116 (7.6%) →
24,609 (7.4%).

### 18.8 Hyundai Elantra 2001–2006 (XD)

Basis: en.wikipedia.org/wiki/Hyundai_Elantra; consumerguide.com/used/2001-06-hyundai-elantra
(fetched).
- **Facelift 2004 (added to `FACELIFT_BREAKS`):** "Elantra gets a new
  grille, taillights, interior console, and interior controls for 2004"
  (Consumer Guide); new headlights and bumpers (Wikipedia, XD2).
- **A/C:** standard on US cars ("all American market models came with …
  air conditioning").
- **GT 5-door hatch:** 2002–06 ("joined the sedan during the 2001 model
  year", sold as a 2002 model).

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2001–06 | — | Every car. |
| Headlights, tail lights | 2001–03, 2004 | — | The entry had no lamp rows before 2005; cut at the 2004 facelift. They stop at 2004 because the overlay's lamp rows start at 2005, and an overlapping same-name base row would make the window-aware merge skip them. |
| Hatchback tail lights | 2002–03, 2004–06 | body: hatchback | GT hatch rear lamps. |

Left out, no stated basis: sunroof, wheels and GT-specific rows (not
researched).

Result: Elantra 2001–06 generic-only 498 → 0. Lots: generic-only 24,609
(7.4%) → 24,111 (7.3%).

### 18.9 Block totals

Generic-only **28,344 (8.5%) → 24,111 (7.3%)**: 4,233 cars moved. No entry
unchanged at 12,301 (3.7%).
- **New `GENERATION_BREAKS`:** mkz 2013.
- **New `FACELIFT_BREAKS`:** regal 2014; tucson 2009/2014/2019; sportage
  2009/2014/2020; spectra 2007; legacy 2003/2013; mkz 2010/2017; elantra
  2004.
- **Compared with the commit before §18:** none of the 12,726 distinct
  year/make/model combinations on the lots lost a part or had an existing
  part's band or gate status change, and `sharedWith` notes are identical.
- **Tests:** `test_interchange.py`, `test_consensus_parts.py` and the
  other offline scraper tests pass.

Leftovers in these models: Regal 1988–96 and 2018–19 (67), Spectra 2004
(35), Tucson 2022–23 (4), Sportage 2023 (3).

## 19. Next measured block (2026-11-04, owner: "start the next parts block")

Same basis and method as §18: generations and facelifts were researched
first with cited sources. FETCHED means the page was read (Wikipedia via
raw wikitext, Consumer Guide used reviews, cars.com "What's New",
manufacturer releases); SNIPPET means search text only. Before:
generic-only 24,111 (7.3%) of 332,476 cars, no entry 12,301 (3.7%).

| Order | Model | Generic-only cars |
|---|---|---|
| 1 | Mitsubishi Galant 1999–2012 | 493 |
| 2 | Pontiac Grand Am 1996–2005 | 486 |
| 3 | Kia Sorento 2003–09 | 463 |
| 4 | Hyundai Santa Fe 2001–06 | 414 |
| 5 | Lincoln MKX 2007–18 | 413 |
| 6 | Ford Five Hundred 2005–07 | 409 |
| 7 | Kia Optima 2001–10 | 396 |
| 8 | VW CC 2009–17 | 396 |

### 19.1 Mitsubishi Galant 1999–2003, 2004–2012

Basis: en.wikipedia.org/wiki/Mitsubishi_Galant; consumerguide.com/used/1999-03-mitsubishi-galant
and /used/2004-12-mitsubishi-galant; cars.com "What's New" 2002, 2007, 2009;
auto123 2009 launch (all fetched).
- **Facelifts added to `FACELIFT_BREAKS`:**
  - 2002: "revised front and rear styling" (CG); "a new grille", "New aero
    bumpers and fresh taillights" (cars.com).
  - 2007: "revised nose and tail appearance" (CG); "front and rear fascias
    include a single-piece grille" (cars.com).
  - 2009: "freshened styling" (CG); "new grille, taillights … a new bumper
    in back" (auto123).
- **Lamp rows re-cut:** the existing Galant headlight and tail-light rows
  are now cut at those years.
- **A/C:** standard on the DE (1999–2008) and the ES (2009–12) per CG
  equipment lists.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 1999–03, 2004–12 | — | Every car. |
| Sunroof | 1999–03, 2004–12 | option | Optional or standard by trim and year per CG (ES/LS/GTS/SE/Ralliart). |

Left out, no stated basis: Ralliart-specific rows (2007–09; trim parts not
researched), seats and wheels.

Result: Galant generic-only 493 → 0. Lots: generic-only 24,111 (7.3%) →
23,618 (7.1%).

### 19.2 Pontiac Grand Am 1996–1998, 1999–2005

Basis: en.wikipedia.org/wiki/Pontiac_Grand_Am; consumerguide.com/used/1992-98-pontiac-grand-am
and /used/1999-05-pontiac-grand-am; gmpartsgiant.com Grand Am tail-light
catalog (fetched; a dealer catalog, so check the part number against the
VIN).
- **Facelifts:** the 4th gen's 1996 facelift is the entry's first year, so
  no cut is needed. No 5th-gen facelift was found: the only changes were
  wheels (2001) and sedan cladding (2003).
- **A/C:** CG says A/C was added to "the standard equipment list of all
  models" for 1997, and lists it standard on the SE in 2000–04. The 1999
  and 2005 lists were not available.
- **Tail lamps:** 1999–2005 lamps are split by trim (SE 22612876/77 vs GT
  22612878/79), each shared by coupe and sedan. The 1996–98 lamps are one
  part across GT and SE.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 1996–98, 1999–05 | — | Every car. |
| A/C compressor | 1997–98, 2000–04 | — | Standard per CG. |
| A/C compressor | 1996, 1999, 2005 | option | Standard not confirmed for those years. |
| GT tail lights | 1999–05 | trim: GT | Separate GT part numbers; same band as the other trim/body lamp rows. |

Left out, no stated basis: sunroof, wheels and GT seats (not researched),
the 3.4 V6 intake gaskets (engine).

Result: Grand Am generic-only 486 → 0. Lots: generic-only 23,618 (7.1%) →
23,132 (7.0%).

### 19.3 Kia Sorento 2003–2009 (BL)

Basis: en.wikipedia.org/wiki/Kia_Sorento; consumerguide.com/used/2003-09-kia-sorento;
autotrader.ca/research/kia/sorento/2007; cars.com "What's New" 2007 and 2009
(fetched).
- **Facelift 2007 (added to `FACELIFT_BREAKS`):** "a new grille, front and
  rear bumpers, head- and taillamps" (autotrader.ca); "Projector beam
  headlamps were added, along with new tail lamps" (Wikipedia).
- **2009 not used:** CG says "slightly freshened", while cars.com says "no
  significant changes". The sources disagree, so there is no cut.
- **A/C:** standard on the LX 2003–07. The 2007 Base had it as an option,
  and it was standard again from 2008. The row is plain 2003–06 and
  option-flagged 2007–09.
- **Sunroof:** standard on the EX 2003–06, optional from 2007.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2003–09 | — | Every truck. |
| A/C compressor | 2003–06 | — | Standard. |
| A/C compressor | 2007–09 | option | Optional on the 2007 Base. |
| Tail lights | 2003–06, 2007–09 | — | The entry had none; cut at the facelift. |
| Sunroof | 2003–09 | option | |

Left out, no stated basis: 4WD rows. Part-time 4WD and full-time
Torque-on-Demand were both offered, but the sources disagree on trims, and
no part-level basis was found for a shift motor or transfer unit.

Result: Sorento 2003–09 generic-only 463 → 0. Lots: generic-only 23,132
(7.0%) → 22,669 (6.8%).

### 19.4 Hyundai Santa Fe 2001–2006 (SM)

Basis: en.wikipedia.org/wiki/Hyundai_Santa_Fe; consumerguide.com/used/2001-06-hyundai-santa-fe;
cars.com "2005 Hyundai Santa Fe: What's New" (fetched).
- **Facelift 2005 (added to `FACELIFT_BREAKS`):** "Changes were made to the
  grille, tail lights, rear bumper" (Wikipedia); "new grille and
  taillights" (cars.com).
- **A/C:** standard (CG).
- **AWD:** offered on the V6 models (GL V6/GLS/LX in 2001, V6 models from
  2002; no low range from 2005).
- **Sunroof:** "a sunroof option was added in May 2002" (Wikipedia).

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2001–06 | — | Every truck. |
| Tail lights | 2001–04, 2005–06 | — | The entry had none; cut at the facelift. |
| AWD rear differential / coupling | 2001–06 | drive: awd/4wd | Same band as the Tucson row. |
| Sunroof | 2002–06 | option | Not offered for 2001. |

Left out, no stated basis: leather and wheels (not researched), the
2.7/3.5 V6 parts (engine).

Result: Santa Fe 2001–06 generic-only 414 → 0. Lots: generic-only 22,669
(6.8%) → 22,255 (6.7%).

### 19.5 Lincoln MKX 2007–2015, 2016–2018

Basis: en.wikipedia.org/wiki/Lincoln_MKX; cars.com "2011 Lincoln MKX: What's
New"; autoblog.com 2007 MKX; slashgear.com 2011 MKX THX; Lincoln 2016 MKX
pricing sheet (all fetched; 2015 package details snippet only).
- **New `GENERATION_BREAKS` "mkx": [2016]:** the entry had no breaks.
- **Facelift 2011 (added to `FACELIFT_BREAKS`):** "Along with the new grille
  comes new headlights"; "The full-width taillight design … has been
  replaced by new split taillights" (cars.com). The existing MKX lamp rows
  are now cut at 2011, and every row at 2016.
- **AWD:** optional on both generations.
- **Audio:** THX II (14 speakers) optional 2007–15; Revel 13- or 19-speaker
  2016–18, with no THX.
- **Vista Roof:** optional (standard on the 2016 Reserve and Black Label).

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2007–15, 2016–18 | — | Every vehicle. |
| A/C compressor | same | option | Standard fitment not confirmed by a source (conservative). |
| AWD power transfer unit | same | drive: awd/4wd | Same band as the Escape/Explorer PTU rows. |
| Vista panoramic roof | same | option | Same band as the Soul/Sportage panoramic rows. |
| THX II amp + speakers | 2007–15 | option | Cost is the amplifier median ($24); band as the Harman Kardon rows. |
| Revel amp + speakers | 2016–18 | option | Same. |

Left out, no stated basis: the rear drive unit (only the PTU is a known
pull for this platform here), seats and wheels.

Result: MKX generic-only 413 → 0. Lots: generic-only 22,255 (6.7%) →
21,842 (6.6%).

### 19.6 Ford Five Hundred 2005–2007

Basis: en.wikipedia.org/wiki/Ford_Five_Hundred; consumerguide.com/used/2005-07-ford-five-hundred
(fetched).
- **No facelift:** the only change was a mid-2006 side-molding swap. The
  2008 Taurus restyle is the renamed car and outside this entry.
- **A/C:** standard on the SE (CG lists).
- **AWD:** optional on every trim.
- **Moonroof:** optional ($895). The sources disagree on SE availability;
  it is option-flagged either way.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2005–07 | — | Every car. |
| AWD rear differential / transfer unit | 2005–07 | drive: awd/4wd | Same band as the Equinox row. |
| Sunroof | 2005–07 | option | |

Left out, no stated basis: the CVT and 6-speed (transmissions), the
chrome mesh grille option (2007, no audited band).

Result: Five Hundred generic-only 409 → 0. Lots: generic-only 21,842 (6.6%)
→ 21,433 (6.4%).

### 19.7 Kia Optima 2001–2005 (MS), 2007–2010 (MG)

Basis: en.wikipedia.org/wiki/Kia_Optima; consumerguide.com/used/2001-06-kia-optima
and /used/2007-10-kia-optima; Kia 2003 release (theautochannel.com
2002/11/08); cars.com "2005 Kia Optima: What's New"; conceptcarz.com copy of
the 2009 Kia release (fetched).
- **2006 is ambiguous:** "Midway through the 2006 model year, Kia issued a
  redesigned version … as a '2006.5' model" (CG). With both generations
  sold as 2006 models, 2006 gets no new rows (58 cars stay generic-only).
- **MS facelift added to `FACELIFT_BREAKS` at 2003, 2004 and 2005:** the
  sources disagree. CG and the Kia 2003 release give 2003 ("new hood and
  grille … new tail lights"). cars.com says "A new grille went on 2004
  models". Wikipedia says "headlamps were restyled for 2004 (2005 model
  year)". Cutting at all three can only narrow windows.
- **MG facelift 2009 (added):** "headlamps narrowed", "taillights are
  narrowed", redesigned rear fascia (Kia release).
- **A/C:** standard on the LX every year 2001–10.
- **Sunroof:** never on the LX; standard or optional on SE/EX (MS) and
  optional on EX/SX packages (MG).

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2001–05, 2007–10 | — | Every car. |
| Tail lights | 2001–05, 2007–10 (cut at the facelifts) | — | The entry had none. |
| Sunroof | 2001–05, 2007–10 | option | |

The existing 2001–06 headlight row also crosses the 2006 split. It is now
cut at 2003/04/05, and its 2005–06 piece is left as is (flagged here).

Result: Optima 2001–10 generic-only 396 → 58 (all 2006). Lots:
generic-only 21,433 (6.4%) → 21,095 (6.3%).

### 19.8 VW CC 2009–2017

Basis: en.wikipedia.org/wiki/Volkswagen_CC; cars.com "2013 Volkswagen CC at
the 2011 LA Auto Show" and "2009 Volkswagen CC: What's New";
consumerguide.com/used/2009-14-volkswagen-cc; carvana.com 2017 CC
(fetched). The US name "CC" (not "Passat CC") rests on search text only;
the entry already matches both "volkswagen cc" and "vw cc".
- **Facelift 2013 (added to `FACELIFT_BREAKS`):** "Newly standard bi-xenon
  headlights … in new surrounds", "the grille and front bumper have a more
  horizontal, angular appearance", "new rectangular LED taillights"
  (cars.com).
- **4Motion:** VR6 only, 2009–16. It was dropped for 2017 (Carvana).
- **Sunroof:** standard on most trims, but not the 2009 4-cylinder Sport.
  The sources disagree on pop-up vs panoramic.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2009–17 | — | Every car. |
| A/C compressor | 2009–17 | option | Standard fitment not confirmed by a source (conservative). |
| 4Motion rear differential | 2009–16 | drive: awd/4wd | Same band and cost basis as the Passat row (§16.7). |
| Sunroof | 2009–17 | option | Not on every trim. |

The existing CC lamp rows are now cut at 2013. Left out, no stated basis:
DSG units (transmission), seats and wheels.

Result: CC generic-only 396 → 0. Lots: generic-only 21,095 (6.3%) → 20,699
(6.2%).

### 19.9 Block totals

Generic-only **24,111 (7.3%) → 20,699 (6.2%)**: 3,412 cars moved. No entry
unchanged at 12,301 (3.7%).
- **New `GENERATION_BREAKS`:** mkx 2016.
- **New `FACELIFT_BREAKS`:** galant 2002/2007/2009, sorento 2007, santa fe
  2005, mkx 2011, optima 2003/2004/2005/2009, volkswagen cc 2013.
- **Compared with the commit before §19:** none of the 12,726 distinct
  year/make/model combinations on the lots lost a part or had an existing
  part's band or gate status change, and `sharedWith` notes are identical.
- **Tests:** `test_interchange.py`, `test_consensus_parts.py` and the
  other offline scraper tests pass.

Leftovers in these models: Optima 2006 (58).

## 20. Next measured block (2026-11-04, owner: "start the next parts block")

Same basis and method as §18/§19 (generations and facelifts researched
first; FETCHED/SNIPPET as before). The §20 code sits just before
`_apply_consensus_evergreens()`, because several of these entries are
created by the §11 breadth pass after the §16–19 blocks. The Saturn Aura
entry is created by the overlay, so its rows go in `parts_overlay.json`.
Before: generic-only 20,699 (6.2%) of 332,476 cars, no entry 12,301 (3.7%).

| Order | Model | Generic-only cars |
|---|---|---|
| 1 | Chevrolet Malibu 1997–2003 | 384 |
| 2 | Mazda Tribute 2001–11 | 379 |
| 3 | Chevrolet Uplander 2005–09 | 376 |
| 4 | Mazda5 2006–15 | 364 |
| 5 | Lexus ES 1992–2006 | 361 |
| 6 | Saturn Aura 2007–09 | 353 |
| 7 | Ford Windstar 1995–2003 | 347 |
| 8 | GMC Savana 1996–2019 | 343 |

### 20.1 Chevrolet Malibu 1997–2003 (N-body), and the Chevrolet Classic fix

Basis: consumerguide.com/used/1997-03-chevrolet-malibu; en.wikipedia.org/wiki/Chevrolet_Malibu
(raw; fetched).
- **Facelift 2000 (added to `FACELIFT_BREAKS`):** "Malibu earned a modest
  facelift this season" (CG); "For 2000, the grille was restyled with a
  chrome center bar" (Wikipedia).
- **A/C:** standard ("Standard equipment included … air conditioning", CG).
- **LS options:** a power sunroof (in the 2000 option table) and, from
  2000, a rear spoiler. Sunroof availability before 2000 is unconfirmed.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 1997–2003 | — | Every car. |
| Sunroof, LS rear spoiler | 2000–03 | option | |

**Fix: Chevrolet Classic 2004–05 (87 cars).** Wikipedia lists the N-body
as "1997–2003 (Chevrolet Malibu) / 2004–2005 (Chevrolet Classic)". The §11
breadth pass had routed "Chevrolet Classic" to the malibu entry, so those
cars got the 2004–07 Epsilon Malibu's rows. The part names happened to be
the same (pump, compressor, fan, lamps, evergreens), but their "fits"
windows said 2004–07, so the part finder offered Epsilon Malibus as
same-generation donors: a false fitment claim from this workstream's own
earlier change. The per-car check (§20.9) confirms no part was lost; only
those windows changed, to 2004–05.
- The Classic now has its own entry ("Chevrolet Classic (N-body Malibu)",
  2004–05). It carries copies of the Malibu's lamp and mirror rows, the
  mechanical pulls, the sunroof and spoiler options, and the evergreens,
  all bounded 2004–05.
- The malibu entry no longer claims the Classic spelling.
- The §11 test that asserted the old routing now asserts the new entry.
- No interchange with any Malibu year is claimed.

Result: Malibu 1997–2003 generic-only 384 → 0. Lots: generic-only 20,699
(6.2%) → 20,315 (6.1%).

### 20.2 Mazda Tribute 2001–2006, 2008–2011

Basis: en.wikipedia.org/wiki/Mazda_Tribute (raw); cars.com/research/mazda-tribute-2005;
fueleconomy.gov model menus (fetched). A/C evidence is snippet only (KBB,
CarGurus).
- **Generations:** 2001–06, then 2008–11. There was no 2007 US model year
  (EPA lists none).
- **Facelift 2005 (added to `FACELIFT_BREAKS`):** "a different grille and
  headlamps that were redesigned for 2005", "A new rear fascia features
  vertical taillights" (cars.com). No 2nd-gen facelift was found (2009 was
  mechanical only).
- **Drive:** FWD or 4WD in both generations.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2001–06, 2008–11 | — | Every vehicle. |
| A/C compressor | same | option | Standard only per snippets. |
| AWD power transfer unit | same | drive: awd/4wd | Escape platform twin; same band as the Escape PTU row. |

Left out, no stated basis: sunroof, leather and wheels (not researched),
and hybrid parts (only a very limited number were built).

Result: Tribute generic-only 379 → 0. Lots: generic-only 20,315 (6.1%) →
19,936 (6.0%).

### 20.3 Chevrolet Uplander 2005–2009

Basis: consumerguide.com/used/2005-08-chevrolet-uplander; en.wikipedia.org/wiki/Chevrolet_Uplander
(raw; fetched).
- **Span:** US 2005–08; Canada and Mexico to 2009.
- **No facelift:** 2006 brought 6-lug wheels, a door logo and a short
  wheelbase.
- **A/C:** front A/C standard every year; rear A/C standard on LS/LT
  trims.
- **AWD:** 2005–06 only; it was dropped for 2007 ("could not handle the
  torque of the 3.9 L").
- **Power sliding doors:** offered every year (passenger side standard on
  LT, driver side optional).

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2005–09 | — | Every van. |
| Power sliding door motor | 2005–09 | option | Band kept below the audited minivan rows (Rare, $60–150), conservative. |
| AWD rear differential / transfer unit | 2005–06 | drive: awd/4wd | |

Left out, no stated basis: wheels (5-lug 2005 vs 6-lug 2006+, so a set
would need a split not researched), rear-A/C parts (no audited band), the
third row.

Result: Uplander generic-only 376 → 0. Lots: generic-only 19,936 (6.0%) →
19,560 (5.9%).

### 20.4 Mazda5 2006–2010, 2012–2015

Basis: consumerguide.com/used/2006-10-mazda-5; cars.com/research/mazda-mazda5;
fueleconomy.gov; en.wikipedia.org/wiki/Mazda_Premacy (raw; fetched).
- **New `GENERATION_BREAKS` "mazda5": [2012]:** 1st gen 2006–10, 2nd gen
  2012–15. There was no 2011 US model year (EPA lists none). The existing
  Mazda5 lamp and mirror rows are now bounded by generation.
- **Facelift 2008 (added to `FACELIFT_BREAKS`):** "a new front fascia,
  grille, headlights, and taillights" (CG). No 2nd-gen facelift was found.
- **Gen 1:** A/C standard on all trims. Sunroof standard on Touring and
  optional on Sport for 2006–07; Sport automatic only in 2008; Touring and
  Grand Touring only for 2009–10.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2006–10, 2012–15 | — | Every car. |
| A/C compressor | 2006–10 | — | Standard (CG). |
| A/C compressor | 2012–15 | option | Unconfirmed. |
| Sunroof | 2006–10 | option | Trim-dependent. |

Left out, no stated basis: the gen-2 sunroof (unconfirmed), and LED rear
lamps on the 2008+ Touring/Grand Touring (a trim gate on lamps was not
researched further).

Result: Mazda5 generic-only 364 → 0. Lots: generic-only 19,560 (5.9%) →
19,196 (5.8%).

### 20.5 Lexus ES 1992–2006 (XV10 1992–96, XV20 1997–2001, XV30 2002–06)

Basis: en.wikipedia.org/wiki/Lexus_ES (raw); consumerguide.com/used/1997-01-lexus-es-300
and /used/2002-06-lexus-es-300es-330; Lexus Knowledge Center pricing and
spec PDFs 1992–2005 (xr793.com; fetched).
- **Facelifts added to `FACELIFT_BREAKS`:**
  - 1995: "a revised grille insert …, new headlights and fog lights".
  - 2000: "new, clear tail lights and turn signals, a revised front end
    with a new grille, headlights, and lower bumper".
  - 2005: "new front and rear fascias, clear taillights, projector
    headlights, and a redesigned grille".
  The existing ES lamp rows are now cut at these years.
- **Moonroof:** option code SR on XV10/XV20; standard on the XV30 (CG and
  the pricing sheets).
- **Audio:** Nakamichi was option code NK 1998–2001. Mark Levinson
  (2002–06) is already an existing row.
- **A/C:** standard on the XV20 and XV30 (CG). For the XV10 it is only
  implied by its absence from the option lists, so it is option-flagged.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 1992–96, 1997–01, 2002–06 | — | Every car. |
| A/C compressor | 1992–96 | option | Not stated outright for the XV10. |
| A/C compressor | 1997–01, 2002–06 | — | Standard. |
| Sunroof | 1992–96, 1997–01 | option | |
| Sunroof | 2002–06 | — | Standard on the XV30. |
| Nakamichi amp + speakers | 1998–01 | option | Cost is the amplifier median ($24); band as the Harman Kardon rows. |

Also flagged: "ES 300"/"ES 330" listings match both the `lexus es` entry
and the overlay-created `es 300` entry, so they show two "Lexus ES" cards.
This is pre-existing and was not changed here; merging the overlay entry
into `lexus es` is a follow-up.

Result: Lexus ES 1992–2006 generic-only 361 → 0. Lots: generic-only 19,196
(5.8%) → 18,835 (5.7%).

### 20.6 Saturn Aura 2007–2009 (rows in `parts_overlay.json`)

Basis: consumerguide.com/used/2007-09-saturn-aura; en.wikipedia.org/wiki/Saturn_Aura
(raw; fetched).
- **Where the rows live:** the Aura entry is created by the overlay merge,
  so its new rows were added to the overlay's Aura entry (`source:
  parts-gaps-§20.6`). The overlay carries no drive gate, which is not needed
  here.
- **No facelift:** one generation, 2007–09.
- **Equipment:** A/C standard on all trims. The power sunroof was optional
  on every trim and never standard (panoramic $1,500 in 2007). The XR had
  18" machined alloys; the XE had 17" covers.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2007–09 | — | Every car; same bands and costs as `_GAP_MECH`. |
| Sunroof | 2007–09 | option | |
| XR 18" alloy wheels | 2007–09 | trim: XR | XR-only wheels. |

Left out, no stated basis: Green Line/Hybrid parts (no audited band), the
3.6 V6 (engine).

Result: Aura generic-only 353 → 0. Lots: generic-only 18,835 (5.7%) →
18,482 (5.6%).

### 20.7 Ford Windstar 1995–1998, 1999–2003

Basis: consumerguide.com/used/1995-98-ford-windstar and /used/1999-03-ford-windstar;
en.wikipedia.org/wiki/Ford_Windstar (raw; fetched).
- **New `GENERATION_BREAKS` "windstar": [1999]:** the existing Windstar lamp
  and mirror rows are now bounded by generation.
- **Facelifts added to `FACELIFT_BREAKS`:**
  - 1998: "The front fascia underwent a facelift, adopting a trapezoidal
    grille and redesigned headlamps".
  - 2001: "Both the nose and tail were slightly restyled" (CG); "Slight
    cosmetic changes … to front and rear fascias for '01".
- **Doors:** gen 1 had a right-side slider only. Gen 2 had dual sliders,
  with power sliding doors standard on the SEL and optional on the SE.
- **A/C:** standard in gen 2. In gen 1 it is confirmed only for 1997–98.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 1995–98, 1999–03 | — | Every van. |
| A/C compressor | 1995–98 | option | 1995–96 base unconfirmed. |
| A/C compressor | 1999–03 | — | Standard. |
| Power sliding door motor | 1999–03 | option | Same conservative band as the Uplander row. |

Left out, no stated basis: rear A/C parts (no audited band), gen-1 power
doors (none found).

Result: Windstar generic-only 347 → 0. Lots: generic-only 18,482 (5.6%) →
18,135 (5.5%).

### 20.8 GMC Savana 1996–2024

Basis: en.wikipedia.org/wiki/Chevrolet_Express (raw); conceptcarz.com copy
of the GM 2003 release (fetched); 2010–15 Savana brochures and a fleet order
sheet (snippet).
- **Facelift 2003 (added to `FACELIFT_BREAKS`):** "the bodywork forward of
  the windshield was revised"; "Bolder front-end styling - including grille,
  bumper, fascia, fenders and hood", "larger, revamped taillamps" (GM). The
  existing Savana lamp rows are now cut at 2003.
- **2018 not used:** the 2018 headlamp change is confirmed for the Express
  but not stated for the Savana, so there is no 2018 cut.
- **AWD:** 2003–14 (1500 and light-duty 2500, 5.3L).

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module | 1996–2002, 2003–24 | — | Every van; also bounded at the 2003 revision (conservative). |
| A/C compressor | same | option | A front-A/C delete existed on fleet orders (snippet). |

Left out, no stated basis: a radiator-fan row (engine-driven clutch fan on
these V8 vans), AWD rows (the transfer case is kept out with gearboxes and
no other part-level basis was found), rear A/C parts (no audited band).

Result: Savana generic-only 343 → 0. Lots: generic-only 18,135 (5.5%) →
17,792 (5.4%).

### 20.9 Block totals

Generic-only **20,699 (6.2%) → 17,792 (5.4%)**: 2,907 cars moved. No entry
unchanged at 12,301 (3.7%).
- **New `GENERATION_BREAKS`:** mazda5 2012, windstar 1999.
- **New `FACELIFT_BREAKS`:** malibu 2000; tribute 2005; mazda5 2008; lexus
  es 1995/2000/2005; windstar 1998/2001; savana 2003.
- **Fixed:** the Chevrolet Classic now has its own N-body entry (§20.1).
- **Compared with the commit before §20:** none of the 12,726 distinct
  year/make/model combinations on the lots lost a part or had an existing
  part's band or gate status change, including the Classic, whose "fits"
  windows were what changed. `sharedWith` notes are identical.
- **Tests:** `test_interchange.py`, `test_consensus_parts.py` and the
  other offline scraper tests pass.

## 21. Next measured block (2026-11-04, owner: "start the next parts block")

Same basis and method as §18–20: generations and facelifts were researched
first. WP is Wikipedia raw wikitext, CG is Consumer Guide used reviews;
FETCHED/SNIPPET as before. Measured on the new scan: generic-only 17,883
(5.4%) of 333,739 cars, no entry 12,369 (3.7%).

| Order | Model | Generic-only cars |
|---|---|---|
| 1 | Mercury Mariner 2005–11 | 346 |
| 2 | Fiat 500 2012–19 (the count included 500L/500X listings; see §21.2) | 344 |
| 3 | Chevrolet Spark 2013–22 | 330 |
| 4 | Nissan Juke 2011–17 | 330 |
| 5 | Mercury Sable 1992–2009 | 326 |
| 6 | Dodge Stratus 1995–2006 | 325 |
| 7 | Ford Mustang S197 2005–06 | 320 |
| 8 | Ford Transit Connect 2010–22 | 310 |

### 21.1 Mercury Mariner 2005–2007, 2008–2011

Basis: WP Mercury_Mariner; consumerguide.com/used/2005-11-mercury-mariner
(fetched).
- **New `GENERATION_BREAKS` "mariner": [2008]:** the 2008 redesign brought
  "new seats, headlights, taillights, a new liftgate …". The existing
  Mariner lamp and mirror rows are now bounded by generation.
- **No facelift within either generation:** the only lamp change was the
  2010 removal of the turn-signal repeaters, which no row covers.
- **A/C:** standard (CG).
- **AWD:** optional on gas models, and every Hybrid was AWD. Escape twin, so
  AWD cars carry a PTU.
- **Sunroof:** a gen-1 option (Luxury/Premier).

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2005–07, 2008–11 | — | Every vehicle. |
| AWD power transfer unit | same | drive: awd/4wd | Same band as the Escape/Tribute PTU rows. |
| Sunroof | 2005–07 | option | Gen-2 availability not confirmed. |

Left out, no stated basis: hybrid battery and drive parts (no audited
band), the gen-2 sunroof.

Result: Mariner generic-only 346 → 0. Lots: generic-only 17,883 (5.4%) →
17,537 (5.3%).

### 21.2 Fiat 500 2012–2019, and the 500L / 500X / 500e routing fix

Basis: WP Fiat_500_(2007); consumerguide.com/used/2012-14-fiat-500;
autotrader.ca 2016 Fiat 500 1957 Edition test drive; fiat500usa.com 2013
features matrix; fueleconomy.gov model menus 2012–2023 (fetched).
- **No US facelift:** the 2016 European facelift was not sold in North
  America ("here in North America we don't get any of the exterior
  changes", autotrader.ca). One generation, 2012–19, with the Abarth and
  500c throughout.
- **A/C:** standard on Pop/Sport/Turbo/500c Pop for 2012–13 (CG and the
  2013 matrix). Later years rest on snippets only.

**Fix: 500L, 500X and 500e (91 cars).**
- **What was wrong:** the entry keyword "fiat 500" matched "Fiat 500L",
  "500X" and "500E" listings, because keyword patterns anchor only at the
  start. Those different cars got the 500's lamp, mirror and evergreen rows
  with "fits 2012–2019" windows, which made the part finder treat them as
  the same generation as the 500.
- **500L and 500X:** they now have their own entries over their EPA US runs
  (500L 2014–20, 500X 2016–23), carrying only the consensus evergreens.
  Nothing model-specific is claimed; their lamps await their own research.
- **500e:** it is electric, so its entry has no rows and its listings show
  no card, rather than an alternator, starter or fuel pump.
- **How it works:** the existing specificity guard in `match_vehicle` drops
  "fiat 500" whenever a longer keyword matches. Matching code is unchanged.
- **Code change:** `_max_entry_calibrated_high` (used by `--list-parts`)
  now tolerates an entry with no rows.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2012–19 | — | Every 500. |
| A/C compressor | 2012–13 | — | Standard. |
| A/C compressor | 2014–19 | option | Snippet-only for those years. |

Left out, no stated basis: a sunroof row (a hatch-only option, and an
undecoded "500C" listing would wrongly show it as "if equipped"), 500c-
specific lamps (unconfirmed), Abarth parts.

Result, measured on the same inventory (333,449 cars after a new scan):
generic-only 17,518 → 17,262; the Fiat 500's own 255 cars → 0. The 500L/500X
listings (89) stay generic-only by design. No entry 12,357 → 12,359 (the
two 500e listings).

### 21.3 Chevrolet Spark 2013–2015 (M300), 2016–2022 (M400)

Basis: WP Chevrolet_Spark; consumerguide.com/used/2013-15-chevrolet-spark;
kbb.com "2019 Chevrolet Spark freshened"; autoguide.com 2018/04 "2019
Malibu, Cruze, Spark get facelifts"; thetruthaboutcars.com 2016/01;
fueleconomy.gov model menus (fetched).
- **New `GENERATION_BREAKS` "spark": [2016]:** the existing Spark lamp and
  mirror rows are now bounded by generation.
- **Facelift 2019 (added to `FACELIFT_BREAKS`):** "a mid-cycle facelift …
  revised exterior styling" (WP); "new grille treatment … fog lights will
  be more angular … Projector-style headlights … available" (KBB). The US
  M300 launched already wearing its facelift styling, so it has no cut.
- **A/C:** "included across the board" for 2013–15 (CG). For the 2016+ US
  LS the sources disagree (TTAC says standard; an AutoGuide review calls
  the LS "a car without AC").
- **Spark EV (2014–16, EPA):** it is electric, so it now has an entry with
  no rows and its listings show no card. Before, it carried gas-car rows
  (alternator, starter). The specificity guard drops "spark" for these
  listings. Three cars move to no-entry.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2013–15, 2016–22 | — | Every gas Spark. |
| A/C compressor | 2013–15 | — | Standard. |
| A/C compressor | 2016–22 | option | The sources disagree. |

Left out, no stated basis: sunroof (no source mentions one), Spark EV
parts (no audited band).

Result (same 333,449-car inventory): generic-only 17,262 (5.2%) → 16,935
(5.1%); Spark generic-only → 0 except the 3 EVs, which now have no entry
(no entry 12,359 → 12,362).

### 21.4 Nissan Juke 2011–2017 (F15)

Basis: WP Nissan_Juke; consumerguide.com/used/2011-14-nissan-juke; Nissan
2015 Juke US press kit (usa.nissannews.com; fetched).
- **Facelift 2015 (added to `FACELIFT_BREAKS`):** "projector beam headlights
  and LED front Signature Accent Lamps"; "The grille incorporates the new
  Nissan V-Motion look"; "revised boomerang taillights with LED accents"
  (press kit). The existing Juke lamp rows are now cut at 2015.
- **A/C:** standard (manual on S, automatic on SV/SL).
- **AWD:** "Each grade level is available in All-Wheel Drive or Front-Wheel
  Drive".
- **Moonroof:** standard on SV 2011–14 and on SV/SL in 2015; not available
  on S.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2011–17 | — | Every car. |
| AWD rear differential / coupling | 2011–17 | drive: awd/4wd | Same band as the Rogue/Tucson rows. |
| Sunroof | 2011–17 | option | Not on S; not VIN-decodable by trim here. |

Left out, no stated basis: NISMO/NISMO RS parts (no audited band), the MR16
turbo (engine), the CVT (transmission).

Result (same inventory): generic-only 16,935 (5.1%) → 16,605 (5.0%). Juke
330 → 0.

### 21.5 Mercury Sable 1992–1995, 1996–1999, 2000–2005, 2008–2009

Basis: WP Mercury_Sable; Consumer Guide used reviews 1990–95, 1996–99,
2000–05, 2008–09 (fetched); 1996 A/C from an Edmunds snippet.
- **Facelifts added to `FACELIFT_BREAKS`:**
  - 1998: "new headlights and a centered Mercury emblem in the grille" (WP);
    "a new grille" (CG).
  - 2004: "a new front and rear fascia, taillights, and a new grille" (CG).
  The existing Sable lamp rows are now cut at those years.
- **No facelift found** for 1992–95 or 2008–09.
- **A/C:** standard 2000–05 (GS) and 2008–09 (CG). 1996 rests on a snippet,
  and 1992–95 is unconfirmed.
- **Sunroof:** optional 2000–05 (LS/LS Premium) and 2008–09 (Premier).
- **AWD:** optional on the 2008–09 Base and Premier.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 1992–95, 1996–99, 2000–05, 2008–09 | — | Every car. |
| A/C compressor | 1992–95, 1996–99 | option | Not confirmed from a fetched source. |
| A/C compressor, sunroof | 2000–05, 2008–09 | — / option | A/C standard; sunroof optional. |
| AWD rear differential / transfer unit | 2008–09 | drive: awd/4wd | Same band as the Five Hundred row (same platform). |

Left out, no stated basis: wagon lamps (wagons 1992–2004; whether their
tail lights differ from the sedan's is not stated), 1992–99 sunroofs.

Result (same inventory): generic-only 16,605 (5.0%) → 16,280 (4.9%). Sable
326 → 0.

### 21.6 Dodge Stratus 1995–2000 (JA sedan), 2001–2006 (JR sedan)

Basis: WP Dodge_Stratus; consumerguide.com/used/1995-00-dodge-stratus and
/used/2001-06-dodge-stratus (fetched).
- **New `GENERATION_BREAKS` "stratus": [2001]:** the existing Stratus lamp
  and mirror rows are now bounded by generation.
- **Facelifts added to `FACELIFT_BREAKS` at 2003 and 2004:**
  - The coupe got "revised styling … for both front and rear" for 2003.
  - The sedan "got revised front styling that mimicked the changes to the
    coupes in 2003" for 2004.
  The existing lamp rows cover both bodies, so both years are cut. Which
  specific lamps changed is not stated; the cut can only narrow windows.
- **The 2001–05 coupe is a different car** (Mitsubishi Eclipse-based
  ST-22). Every listing is spelled just "Stratus", so the JR rows carry a
  body gate (`body: sedan`):
  - a sedan decode confirms them;
  - a coupe decode excludes them;
  - an undecoded car shows them as "if equipped" ($0).
  On the current lots, 2001–05 decodes are 135 sedan and 6 coupe, with 43
  undecoded.
- **A/C:** standard on the 2001–06 sedan and coupe (CG). For 1995–2000 it is
  confirmed only on the 2000 SE.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 1995–2000 | — | Every JA. |
| A/C compressor | 1995–2000 | option | |
| Fuel pump module, A/C compressor, radiator fan | 2001–06 | body: sedan | JR sedan only. |
| Sunroof | 2001–06 | body: sedan + option | Optional on the sedan (R/T or SXT package in 2006). |

Left out, no stated basis: coupe-specific rows, and JA sunroofs (offered
only in some years: 1996, 1998, 2000).

Result (same inventory): generic-only 16,280 (4.9%) → 15,958 (4.8%).

### 21.7 Ford Mustang S197 2005–2009, 2010–2014

Basis: WP Ford_Mustang_(fifth_generation); consumerguide.com/used/2005-14-ford-mustang
(fetched).
- **Facelift 2013 (added to `FACELIFT_BREAKS` "mustang"):** "new front fascia
  featuring a larger grille, standard HiD headlamps and two LED accent
  strips"; "LED tail lamp clusters" (WP). The 2010 restyle is already a
  generation break. The existing S197 lamp rows are now cut at 2013. CG
  also mentions 2011 fascias, which WP does not corroborate, so there is no
  2011 cut.
- **2005–06 vs 2007–09:** no lamp or grille change is stated. HID
  headlamps became available for 2008.
- **A/C:** "All Mustangs came with air conditioning" (CG).
- **Shaker 500/1000:** the sources disagree on years. WP lists them as 2005
  options; CG's equipment lists show them for 2007–09.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor | 2005–09, 2010–14 | — | Every car. |
| Shaker 500/1000 amp + subwoofer | 2005–09 | option | Cost is the amplifier median ($24); band as the Harman Kardon rows. |

Left out, no stated basis:
- a radiator-fan row (electric vs clutch fan not confirmed for this
  longitudinal car);
- GT grille/fog-lamp assemblies (no audited band);
- convertible tops;
- the 2010+ premium audio.

Result (same inventory): generic-only 15,958 (4.8%) → 15,637 (4.7%).
Mustang 2005–06 → 0.

### 21.8 Ford Transit Connect 2010–2013, 2014–2023

Basis: WP Ford_Transit_Connect; consumerguide.com/used/2010-13-ford-transit-connect;
cars.com "2019 Ford Transit Connect: What's New"; kbb.com 2019 Transit
Connect Wagon (fetched); Ford media (snippet).
- **Facelift 2019 (added to `FACELIFT_BREAKS`):** "Front-end styling changes
  include a new grille and headlights" (cars.com); "available LED headlights
  and the company's signature hexagonal grille" (KBB). The existing lamp
  rows are now cut at 2019. Tail lights are not stated; the cut is
  conservative.
- **No US facelift for gen 1:** the US launch coincided with the European
  refresh.
- **A/C:** standard on the gen-1 Cargo XL (CG) and the 2019 XL (cars.com).
  For 2014–18 it rests on a snippet only.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 2010–13, 2014–23 | — | Every van (FWD, transverse). |
| A/C compressor | 2010–13, 2019–23 | — | Standard. |
| A/C compressor | 2014–18 | option | Snippet-only. |

Left out, no stated basis: the gen-2 rear liftgate option and rear doors
(no audited band), wagon-specific parts.

Result (same inventory): generic-only 15,637 (4.7%) → 15,325 (4.6%).

### 21.9 Block totals

Measured on the same 333,449-car inventory with the code before §21
(93f894e) and after: generic-only **17,864 (5.4%) → 15,325 (4.6%)**, so
2,539 cars moved. No entry 12,357 → 12,362: the five EV listings (3 Spark
EV, 2 Fiat 500e) that no longer carry gas-car rows.
- **New `GENERATION_BREAKS`:** mariner 2008, spark 2016, stratus 2001.
- **New `FACELIFT_BREAKS`:** spark 2019, juke 2015, sable 1998/2004,
  stratus 2003/2004, mustang 2013, transit connect 2019.
- **Routing fixes:** Fiat 500L, 500X and 500e no longer take the Fiat 500
  entry. 500L and 500X have evergreen-only entries over their EPA runs; the
  500e and Spark EV have empty entries (no card).
- **Per-car comparison against 93f894e:** of the 12,648 distinct
  year/make/model combinations on the lots, only those 12 changed (5 500L,
  3 500X, 2 500E, 2 Spark EV). No other car lost a part or had an existing
  part's band or gate status change, and `sharedWith` notes are identical.
- **Tests:** all offline scraper suites pass, including
  `test_interchange.py` and `test_consensus_parts.py`, and `--list-parts`
  runs with the empty entries.

## 23. Facelift follow-ups (2026-11-05, owner: "go on facelifts")

Same rule and machinery as §17: `FACELIFT_BREAKS` (entries under the
`# §23` comment) lists the first US model year of each exterior mid-cycle
facelift; only appearance rows (`_FACELIFT_SENSITIVE_RE`: headlights, tail
lights, grille, bumpers, fog/marker/corner lights) are cut there. Mechanical
and interior rows are never cut at a facelift. A cut applies to every
appearance row on the model even where the source names only some lamps;
it can only narrow a "fits" window. Every year below has a cited source.
Quotes were read through a summarising fetch tool (the Expedition 1999
quote was re-checked against the page). Models without a confirmed year
are left out and listed. Batches are pushed as §23.1, §23.2, …

**Check method (each batch).** Every distinct year/make/model on the lots
(333,449 cars, 12,655 distinct, inventory of 2026-11-04 23:03Z) is matched
before and after with seven decodes (none, sedan FWD, coupe, hatch, SUV AWD,
pickup 4WD, minivan RWD). Card list, `max_value`, and every part field
except `fits`/`yr_min`/`yr_max` (name, band, cost, rarity, gate statuses,
`sharedWith`, sell notes) must be identical; only `fits` may narrow.

### 23.1 Grand Caravan, Odyssey, Expedition, Town & Country

| Model | Facelift MY | Basis |
|---|---|---|
| Dodge Grand Caravan (and the `dodge caravan` alias, same entry) | 1999, 2005, 2011 | 1999: "the 1999 Caravan received new front styling on all trims above SE" (en.wikipedia.org/wiki/Dodge_Caravan); CarGurus 1999: "a front-end redesign on all models". 2005: "Changes for 2005 included a revised grille, new foglight fascia" (Wikipedia); cars.com 2005 Grand Caravan: "A new front fascia ... and new fog lamps". 2011: "new 'double-crosshair' grille" (Wikipedia); cars.com 2011: "new crosshair grille, new headlights and a new front bumper", "taillight revisions" |
| Honda Odyssey | 2002, 2008, 2014, 2021 | 2002: hondanews.com 2002 exterior update, "a more aggressive new grille", "taillight design now features amber-colored turn signals". 2008: "a redesigned dashboard, grille, and tail lights" (en.wikipedia.org/wiki/Honda_Odyssey_(North_America)); auto123 "a new grille and front bumper". 2014: "twin-bar grille and revised lower front fascia", "LED rear tail light bars" (Wikipedia); cars.com 2014 "new hood, front bumper, grille and fenders". 2021: hondanews.com 2021 release, "LED headlights", "redesigned blackout grille", "redesigned lower front facia and fog light housings" |
| Ford Expedition | 1999, 2015, 2022 | 1999: "The 1999 model year received a facelift similar to that of the contemporary Ford F-150 ... a new front grille ... a new front bumper that incorporated the fog lamps" (en.wikipedia.org/wiki/Ford_Expedition, re-checked). 2015: "All-new thinner headlamps ... an all-new front bumper" (Wikipedia; EL got the same); cars.com 2015 first look "new head- and taillights". 2022: "mid-cycle refresh ... revised front end styling" (Wikipedia); MotorWeek "standard LED headlamps, updated taillamps" |
| Chrysler Town & Country | 2005, 2011 | 2005: mid-cycle refresh with "revised exterior styling" (en.wikipedia.org/wiki/Chrysler_Town_%26_Country_(minivan)); cars.com 2005: "Sculpted headlights and a new front fascia that contains round fog lamps". 2011: "restyled exterior ... new fog lights" (Wikipedia); AutoGuide 2011 review "new front grille, bumper and lower fascia", "LED taillights" |

**Left out:** Grand Caravan 1998/2000 (colours, wheels, badges only), the
2012 logo change and 2014 appearance packages (trim, not facelifts);
whether the 1999 restyle reached base/SE vans and whether the 2005 fascia
reached the short-wheelbase Caravan are unconfirmed (the cut is applied to
the shared entry, which can only narrow windows). Odyssey 2022 (headlamp
internals only), the 2023 Black Edition (Canada/Mexico), 2025 (out of
range); Odyssey 2002 headlamps/bumpers and 2021 US tail lights are not
claimed to have changed. Expedition 2003–06 (no facelift found), 2000 and
2011 (trim colour/grille changes). Town & Country 2006–07 (no change),
2013–14 S trim and DRLs, 2016 projector headlamps (an equipment change;
a fitment check is needed before any headlamp row relies on it).

**Checks.** Of these four, only the Expedition has an appearance row today
(Headlights 1997–2002, now 1997–1998 and 1999–2002). The other three have no
appearance rows yet; their breaks bound future lamp rows. Per-car
comparison: 0 cars with any non-`fits` difference; 1,027 Expedition cars
(1997–2002) have a narrowed headlight window. Coverage is unchanged:
generic-only 15,326 (4.6%), no entry 12,360 (3.7%). `test_parts_gaps.py`
(new §23.1 check), `test_interchange.py`, `test_consensus_parts.py` and
`test_vpic_fixes.py` pass.

### 23.2 Silverado / Sierra, Ram 1500 and HD, BMW 3 Series, Maxima

| Model | Facelift MY | Basis |
|---|---|---|
| Chevrolet Silverado | 2003, 2016, 2022 | 2003: "refreshed in 2002 for the 2003 model year" (en.wikipedia.org/wiki/Chevrolet_Silverado); GM press text (theautochannel.com 2002-02-06): "redesigned headlamps, park-turn signals and daytime running lamps". 2016: "a new grille, headlights, and front fascia" (Wikipedia); Autoblog "2016 Chevy Silverado puts on a better face". 2022: "mid-cycle refresh ... new front-end design" (Wikipedia) |
| GMC Sierra | 2003, 2016, 2022 | 2003: GM press text (theautochannel.com 2002-02-06): "a restyled grille, bumper and fascia"; Wikipedia "slight design changes". 2016: "a new grille, headlights, and front fascia" (en.wikipedia.org/wiki/GMC_Sierra); Automotive Fleet 2016 styling update (LED headlights, fascia, grilles, bumpers, LED tails). 2022: "a new front-end design" (Wikipedia); GM Authority new grille and thinner headlights |
| Ram 1500 | 2006, 2013 | 2006: "the front fascia was modernized ... a facelift was given to all Ram models" (en.wikipedia.org/wiki/Ram_pickup); Autoblog 2006 Ram 1500 review: new headlamps, fascia, bumper, grille. 2013: "the Ram 1500 received a revised front fascia" (Wikipedia); cars.com 2013 Ram 1500 design deep dive (grille, projector headlamps, LED tails) |
| Ram 2500 / 3500 | 2006, 2013 | 2006: Wikipedia's "a facelift was given to all Ram models"; Edmunds 2006 Ram 2500 "freshened front-end styling" (search excerpt). 2013: Autoblog 2012-09-27 "a new, taller grille, which necessitated a new hood"; CarBuzz Ram 2013 HD reveal (taller grille, LED lamps on SLT) |
| BMW 3 Series | 2002, 2004, 2009, 2011, 2016, 2023 | E46 sedan/Touring 2002: "facelift versions of the sedan and Touring were released for the 2002 model year"; E46 coupe/convertible 2004: "released for the 2004 model year" (en.wikipedia.org/wiki/BMW_3_Series_(E46)). E90/E91 2009: "the facelift (LCI) versions of the saloon and estate were released for the 2009 model year" (Wikipedia E90). E92/E93 2011: Carvana 2011 3 Series "new headlights, taillights, hood, grille, bumpers"; BMWBlog 2011 coupe/convertible LCI. F30/F31 2016: "released in 2015 for the 2016 model year ... Revised headlights and tail-lights" (Wikipedia F30). G20 2023: "new front and rear bumpers, new headlights" (Wikipedia G20); Edmunds "refreshed 2023 BMW 3 Series" |
| Nissan Maxima | 1997, 2002, 2007, 2012, 2019 | 1997: "the Maxima's exterior was refreshed for 1997 ... clear-lens headlights ... redesigned tail-lights" (en.wikipedia.org/wiki/Nissan_Maxima); Nissan 1997 press kit. 2002: "a mild facelift ... larger, revised grille ... revised headlamp design" (Wikipedia); cars.com 2002. 2007: nissannews (Canada) 2007 release "new front grille, hood, bumper and headlights". 2012: "a new grille, taillights" (Wikipedia); Nissan 2012 press kit "new front grille design, new rear combination lights". 2019: AutoGuide 2018-11 (checked): "a larger grille", "Headlamps of the LED variety are also standard", "the taillights and fascia have been reworked"; Nissan US 2019 press kit |

**Body styles (BMW).** The cut is per model, not per body: sedan/wagon
and coupe/convertible facelift years are both applied. That makes some
windows narrower than the true one (a 2003 sedan's E46 headlights now read
2002–2003 where the sedan LCI lamp fits 2002–2005). Narrower is never a
false claim; a body-aware cut would be needed to widen it again.

**Left out:** Ram 1500 2007 (tail lights "slightly revised" only: the cut
cannot target one lamp and would make 2006 headlights read "2006–2006"),
Ram 1999 (Sport trim only), Ram 2025 refresh and Silverado/Sierra/Ram
2019+ beyond the cited years (out of range); Silverado/Sierra GMT900
(no facelift found); the Sierra 2003 headlamps are not claimed to have
changed (grille/bumper/fascia are; the cut is conservative). BMW E36 (no
facelift found), F34 GT (US year unconfirmed; its rows share the F30 cut),
G21 and E36 Touring (not US). Maxima: none.

**Checks.** 0 cars with any non-`fits` difference (seven decodes). 7,537
cars have a narrowed window, by listing make: Chevrolet 2,827 (Silverado
incl. HD and feed spellings), Dodge 2,558 (Ram), GMC 842, BMW 1,024,
Nissan 286. Coverage unchanged:
generic-only 15,326, no entry 12,360. Tests pass (new §23.2 check).

**Found, not fixed (routing, outside this task):** "Ram Van", "Ram Wagon"
(Dodge B-series vans) and "Chevrolet Ram1500" listings match the Ram
pickup entry, so a 2002–05 Ram Van shows pickup headlights. Silverado/
Sierra 2500/3500 listings also match the 1500 rows.

### 23.3 Ranger, Suburban, Traverse, Pathfinder

**Single-component rule (from §23.2 on).** The cut is per model and splits
every appearance row, so a year in which only one item changed (a grille
alone, tail lights alone) would split all the other lamps' windows with no
basis. Such years are listed as left out, not added.

| Model | Facelift MY | Basis |
|---|---|---|
| Ford Ranger | 1989, 2001, 2006 | 1989: "a restyled hood and grille, and flush-mounted composite headlamps ... the front bumper was redesigned" (en.wikipedia.org/wiki/Ford_Ranger_(Americas)). 2001: "the front fascia was redesigned with a new grille and headlamps" (Wikipedia); Autoblog 2001 Ranger review "revamped front styling ... new multi-beam reflector lamps". 2006: "The grille was restyled into a '3-slot' configuration ... adding clear-lens headlamps ... redesigned taillamps" (Wikipedia) |
| Chevrolet Traverse | 2013, 2022 | 2013: "a new grille and front fascia, a redesigned rear liftgate ... reworked Camaro-inspired tail lights" (en.wikipedia.org/wiki/Chevrolet_Traverse); cars.com 2012 NYIAS 2013 Traverse. 2022: "a facelift in 2021 for the 2022 model year ... thin LED headlights and tail lights" (Wikipedia); GM Authority 2021-07 (refresh slipped from MY2021 to 2022) |
| Nissan Pathfinder | 2002, 2008, 2017 | 2002: "another facelift occurred in 2001 for the 2002 model year ... a revised grille" (en.wikipedia.org/wiki/Nissan_Pathfinder); Consumer Guide 2001–04 "New for 2002 were a restyled grille, body-color bumpers". 2008: cars.com 2007 Chicago show "revised grille and slight changes to the front and back ends"; Wikipedia "The facelifted 2008 Pathfinder debuted at the 2007 Chicago Auto Show". 2017: "an exterior update which includes a new fascia with restyled headlights" (Wikipedia); Nissan US 2017 press kit (new tail lights, search summary) |

**Left out:** Ranger 1995 ("all Rangers adopted a four-hole grille") and
2004 ("the grille was enlarged"): grille only. Ranger 2019–23: no
facelift. **Chevrolet Suburban: no year added.** GMT400 1994 is a grille
plus a high-mount brake light (Edmunds, search excerpt; Wikipedia gives no
detail); GMT800 2003 front was "not carried over to the SUVs"; GMT900
2010 raised bumper (single source); K2 2018 LED DRLs only; the T1 refresh
is MY2025 (out of range). Pathfinder 1999.5: a mid-year change inside
MY1999, so no first model year can be cut without mislabelling part of
1999; 2001 (bumper colour and badge only); 2010 R51 (not US); R53 2022–24
(none in range). The 2008 headlamps and the 2017 tail lights (Platinum
only per Wikipedia) are not claimed to have changed.

**Checks.** Inventory after the 2026-11-05 scan: 334,595 cars, 12,673
distinct. 0 cars with any non-`fits` difference. 1,665 cars narrowed
(Ranger 1,626: headlights 1983–92 → 1983–88/1989–92, 1998–2018 →
1998–2000/2001–05/2006–18; Traverse 39: LED headlights 2018–21/2022–24).
Pathfinder has no appearance rows yet. Coverage unchanged: generic-only
15,400, no entry 12,407. Tests pass (new §23.3 check).

### 23.4 TrailBlazer, Pilot, Tahoe / Yukon, Liberty

| Model | Facelift MY | Basis |
|---|---|---|
| Chevrolet TrailBlazer | 2006, 2024 | 2006: "The TrailBlazer was updated in 2005 for the 2006 model year", "An updated front fascia on all models (except for the base version)" (en.wikipedia.org/wiki/Chevrolet_Trailblazer_(SUV)); Edmunds 2006 "new front and rear fascias for the LT" (search excerpt); go-parts grille guide: 2002–05 and 2006–09 grilles are not interchangeable. 2024: "received a facelift ... for the 2024 model year", "new front fascia", "new LED taillights" (en.wikipedia.org/wiki/Chevrolet_Trailblazer_(crossover)); Carscoops 2023-02 "narrowed daytime running lights and a tighter front fascia" |
| Honda Pilot | 2006, 2012, 2019 | 2006: hondanews.com 2006 Pilot summary "Revised taillight and headlight designs"; Wikipedia (en.wikipedia.org/wiki/Honda_Pilot) "a new fascia ... halogen projector headlights". 2012: "a redesigned front fascia ... changes to the bumper" (Wikipedia); Honda release reprint (conceptcarz) "three-bar horizontal" grille, "Reconfigured multi-reflector halogen headlights". 2019: "new bumpers, grille, wheels, standard LED headlights, and revised tail lights" (Wikipedia); Carscoops / Repairer Driven News 2019 refresh (search summaries) |
| Jeep Liberty | 2005 | "In 2005, all models received a minor facelift" (en.wikipedia.org/wiki/Jeep_Liberty); Stellantis media release id=125: "a freshened exterior design with new front fascia, grille, fog lamps" |

**Left out:** **Chevrolet Tahoe and GMC Yukon: no year added.** No
line-wide restyle is cited inside 1995–2024: the GMT400 grille change is
MY1994; GMT800 2003 was interior, and the 2004 "black outlined taillights"
line is uncorroborated; GMT900 2010 raised bumper (single, conflicting
sources); K2 2018 is LED DRLs on Tahoe and a Denali-only grille on Yukon;
Yukon Denali 2001 is trim-only; the T1 refresh is MY2025. TrailBlazer:
the 2006 SS fascias (trim), and the 2005 LT (Autobytel lists a new LT
fascia for 2005, against Wikipedia/Edmunds 2006; 2006 is used and the
2005 LT is noted as uncertain). Pilot 2022 (LED headlights standard, no
restyle), 2023–24 (none in range). Liberty 2005–06 Renegade hood/grille
(trim), KK 2008–12 (none; 2011 Jet package is an option).

**Checks.** Same inventory as §23.3. 0 cars with any non-`fits`
difference. 3,544 cars narrowed: TrailBlazer 2,217 (headlights 2002–05 /
2006–…), Liberty 1,327 (KJ headlights 2002–04 / 2005–07). The Pilot has no
appearance rows yet. Coverage unchanged: generic-only 15,400, no entry
12,407. Tests pass (new §23.4 check).

**Found, not fixed:** the TrailBlazer's second-segment rows read
"2006–2020", running past the GMT360's 2009 end into years with no
TrailBlazer (the crossover starts 2021). This is harmless (no car has
those years) and predates §23.

### 23.5 Edge, Charger, Dakota, Grand Cherokee

| Model | Facelift MY | Basis |
|---|---|---|
| Ford Edge | 2011, 2019 | 2011: "Exterior changes include a new front fascia, wheels, and a revised bumper" (en.wikipedia.org/wiki/Ford_Edge); MotorWeek 2011 Edge "a big drop-jaw Ford-truck style grille, more expressive headlamp housings". 2019: "a mid-cycle facelift for the 2019 model year, with a revised front grille" (Wikipedia); cars.com 2019 "new headlights, bumpers and taillights" |
| Dodge Charger | 2015 | "the most noticeable change coming in the new front grille and rounded LED headlights" (en.wikipedia.org/wiki/Dodge_Charger_(LX/LD)); cars.com 2015 first look "a new grille, headlights, bumper and fog lights" |
| Dodge Dakota | 1991, 2008 | 1991: "The 1991 model year featured a new grille and hood" (en.wikipedia.org/wiki/Dodge_Dakota, re-checked); Edmunds 1991 "composite headlamps (LE and Sport), new bumper, new grille" (search excerpt). 2008: "unveiled at the 2007 Chicago Auto Show as a 2008 model" (Wikipedia); Stellantis release id=7337 "newly styled hood, grille, front fascia ... and headlamps" |
| Jeep Grand Cherokee | 1996, 2004, 2008, 2014, 2017 | ZJ 1996: "a mid-cycle restyling, with new front and rear bumpers" (Wikipedia ZJ page; larger grille, revised headlamps). WJ 2004: "revised front grilles and fascias (bumpers) for all models" (Wikipedia WJ). WK 2008: "a minor facelift for 2008 with revised headlights" (Wikipedia; WK page: new grille, fascia, "new tail lamps"). WK2 2014: "new, smaller headlamps, and new tail lamps" (Wikipedia WK2); cars.com 2014 "the headlights slimmer", "taillights have gotten larger". WK2 2017: "All 2017 models received a second facelift" with "reshaped headlights, and a reshaped grille" (Wikipedia WK2) |

**Left out:** Charger 2009 (tail lamps only: single-component rule) and
2008/2012 (interior; SRT8 badge). Edge 2021 ST-Line/Titanium Elite
(trim). Dakota 1992 (no change described; Wikipedia's "1991 the only
model year for a unique front-end" concerns the mid-1991 headlamp
change-over), 1997–2004 (none; 2000 Quad Cab is a body style), 2006 R/T
(package). Grand Cherokee 1998 5.9 Limited and 2002 Limited grilles
(trim only), the 2016 75th Anniversary edition that already wore the 2017
front (a special edition; its rows read pre-facelift), the 2017 SRT
fascia (conflicting), WL 2022–24 (none). Single-source years: Grand
Cherokee 1996, 2004, 2008 and 2017 rest on Wikipedia alone (with the WK
page corroborating 2008 internally).

**Checks.** Same inventory as §23.3. 0 cars with any non-`fits`
difference. 120 cars narrowed (Edge LED headlights 2015–18 / 2019–24).
Charger, Dakota and Grand Cherokee have no appearance rows yet. Coverage
unchanged: generic-only 15,400, no entry 12,407. Tests pass (new §23.5
check).

### 23 summary

23 models researched; 21 FACELIFT_BREAKS keys added (Grand Caravan,
Odyssey, Expedition, Town & Country, Silverado, Sierra, Ram, Ram
2500, Ram 3500, BMW 3, Maxima, Ranger, Traverse, Pathfinder, TrailBlazer,
Pilot, Liberty, Edge, Charger, Dakota, Grand Cherokee). No year
confirmed, so left out: Suburban, Tahoe, Yukon. 13,893 cars had an
appearance-row window narrowed; none had any other change. Several
models (Odyssey, Grand Caravan, Town & Country, Pathfinder, Pilot,
Charger, Dakota, Grand Cherokee) have no appearance rows yet; their breaks
will bound lamp rows added later.

### 23.6 Routing fixes: Ram Van / Ram Wagon, Silverado / Sierra HD and Classic (2026-11-05)

Accuracy fix under rule 3 ("never invent fitment"), for the routing bugs
found in §23.2. Code: the `# 2026-11 §23.6` block in `junkyard_scraper.py`
(right after `_bound_rows_per_generation()`, so the rows are final as
written) and the engine-family apps of `gm-gen3-truck` / `gm-gen4-truck`.

**Mechanism.** New entries carry longer keywords ("ram van", "silverado
2500", "sierra classic 2500" …). `match_vehicle`'s specificity guard then
drops the shorter "ram" / "silverado" / "sierra" keyword, so these
listings no longer reach the pickup / 1500 entries. Nothing else about
matching changed.

**1. Dodge Ram Van / Ram Wagon / B-vans.** Every 1994–2003 "Ram Van",
"Ram Wagon", "Ram Van 1500/2500/3500" listing matched the Ram pickup
(2nd/3rd gen) and showed the pickup tailgate, the pickup's manual tow
mirrors, and pickup-window headlights and cluster rows.
Basis (en.wikipedia.org/wiki/Dodge_Ram_Van): 1994 facelift ("the model
line's most substantial revision and facelift since 1978"); 1998 third
generation (longer hood and front fenders, new dashboard, mirrors moved
to the doors), ended 2003. Every 1994+ engine is a Magnum multiport-injected
V6/V8. Entries `ram van 1994-1997` and `ram van 1998-2003`
(`GENERATION_BREAKS["ram van"] = [1998]`):

| Row | Gate | Why |
|---|---|---|
| Headlights, Tail Lights | — | Breadth-pass lamp rows (§11 bands), bounded per generation. |
| Side Mirrors (pair) | — | Does not claim power mirrors (Soul row and band, §13). |
| Fuel pump module | — | In-tank electric pump on every injected Magnum engine. |
| A/C compressor | option | Cargo vans were sold without A/C. |
| Evergreens | window regulator and master switch option | Power windows were not standard on cargo vans. |

Left out: tailgate/bed rows (no bed), radiator fan (engine-driven clutch
fan, as Savana), anything engine/transmission/converter. Pre-1994 Ram
Vans have no entry before or after. A "Ram Van" dated 2004+ hits an empty
suppressor entry. Feed spellings "Dodge Van", "B1500/B2500/B3500",
"B150/B250/B350", "1500/2500/3500 Van" route here too; those had no entry
before.

**Ram C/V (found while measuring).** Make Ram, model "C/V" / "Cargo Van" /
"Caravan" (the cargo Grand Caravan, 2012–15) also matched the Ram pickup
(4th gen: tailgate, power-fold tow mirrors, Uconnect 8.4). It now gets a
generic evergreen-only entry for 2012–15 and suppressors elsewhere. Grand
Caravan rows were not copied (the C/V has no rear seats and no row-level
basis was checked).

**2. Silverado / Sierra 2500, 2500HD, 3500, 1500HD.** These matched the
1500 entries, so they took 1500-only rows (tailgates, tow mirrors, running
boards, LED headlights, MultiPro/Multi-Flex steps, Bose, Denali grille)
and the 1500 generation windows. The HD generations differ
(en.wikipedia.org/wiki/Chevrolet_Silverado: GMT400 HD "continued until
2000, with the new GMT800 Silverado/Sierra HD ... released a year later";
GMT900 HD through 2014; K2XX HD 2015–19; T1XX HD from 2020), so a 2014 HD
showed K2XX 1500 rows and a 2019 HD showed T1XX 1500 LED headlights.
Per HD generation (`silverado hd …`, `sierra hd …`; GENERATION_BREAKS
2001/2007/2015/2020, FACELIFT_BREAKS 2003):

| HD generation | Rows | Basis |
|---|---|---|
| 1999–2000 | evergreens only | A "2500"/"3500" of these years is either the GMT400 carry-over or the GMT800 2500; the listing can't tell. |
| GMT800 HD 2001–06 | Silverado: headlights 2003–06; Sierra: headlights 2001–02, 2003–06; evergreens | GM 10396912 (chevypartsdeal.com, retrieved 2026-11-05): 2003–07 Silverado 1500, 2007 1500 Classic, 1500 HD, 2500 HD 2003–07, 2007 2500 HD Classic, 3500 2003–06. GM 15850351 (gmpartsgiant.com): 1999–2007 Sierra 1500/2500/3500 incl. Classic, 6.6 diesel and 8.1 among the engines. The Sierra cut at 2003 follows §23.2 (conservative). |
| GMT900 HD 2007–14 | headlights 2007–14; evergreens | GM 22853027: 2007–13 Silverado 1500, 2007–14 Silverado 2500 HD / 3500 HD. GM 22853029: 2007–13 Sierra 1500, 2007–14 Sierra 2500 HD / 3500 HD. |
| K2XX HD 2015–19 | evergreens only | Own front end; no catalog basis checked. |
| T1XX HD 2020–24 | evergreens only | Same. |

Left out, no basis found that the HD shares them: tailgates, manual and
power-fold tow mirrors, running boards, Bose, Denali grille, LED
headlights, tailgate steps, camera tailgate. Silverado HD 2001–02
headlights: GM 16526137 lists 1999–2002 Silverado 1500/2500 (with the
6.6/8.1 engines) but no 3500, so no row.

**"Classic".** The 2007 "Classic" is the GMT800 carry-over (Wikipedia),
but "Silverado 1500 Classic" 2007 matched the GMT900 entry (power-fold
tow mirrors etc.). Entries `silverado classic 2001-2007` /
`sierra classic 2001-2007` copy the GMT800 1500 rows with the windows
that ended in 2006 extended to 2007 (headlights: GM 10396912 / 15850351
list the 2007 Classic; tailgate and manual tow mirrors: the existing
gmt800-truck / gmt900-truck family notes "incl. 2007 Classic" / "2007
Classic uses GMT800 mirrors"). 1999–2000 "Classic" (GMT400 carry-over)
gets evergreens only. HD Classic 2001–07 gets the GMT800 HD rows (2007
in the headlight window); an HD "Classic" label in other years gets
evergreens only.

**Engine families.** `gm-gen3-truck` (1999–2007) and `gm-gen4-truck`
(2007–13) used `("Chevrolet", "Silverado*")` / `("GMC", "Sierra*")`
prefix apps, as did their verified alternator groups (2003–06, 2007–10).
The prefix caught every 2500/3500/HD truck. The engine guard already
kept out 6.6 Duramax and 8.1 decodes, but the HD 6.0 passed, and
decode-less HD donors and seekers were offered as "likely" (and inside
the verified 2003–06 group as "verified"). The apps are now explicit
light-duty spellings: Silverado, Silverado 1500, Sierra, Sierra 1500,
Sierra Denali 1500 (both families); Silverado/Sierra 1500 Classic,
Silverado/Sierra Classic, Sierra Classic 1500 for 2007 only, in Gen III
only (the Classic no longer also asks "Gen IV?"). The verified groups list
Silverado, Silverado 1500, Sierra, Sierra 1500. Left out on purpose:
"Sierra Hybrid" (the 2-mode hybrid has no belt alternator; 4 cars lose
the Gen IV app) and "Silverado 1500 Ext Cab" (2 cars; the spelling would
also show in the app's model picker). Explicit names were used so
`docs/app.js` (`pfAppMatches`) needs no change.

**Checks.** Every distinct year/make/model on the lots (334,588 cars,
12,666 distinct; main with §22 vs this change, same inventory) matched
with seven decodes (none, sedan FWD, coupe, hatch, SUV AWD, pickup 4WD,
van RWD). 1,140 cars changed, all in the intended groups, and every
decode gives the same row changes as no decode:

| Group | Cars | Before | After |
|---|---|---|---|
| Ram Van / Ram Wagon listings | 259 | Ram pickup 2nd/3rd gen: tailgate, manual tow mirrors, headlights, cluster + evergreens | Ram Van entry: lamps, mirrors, fuel pump, A/C (option), evergreens (windows option) |
| B-van spellings (Dodge Van, B2500 …) | 38 | no entry | Ram Van entry |
| Ram C/V | 31 | Ram pickup 4th gen (tailgate, power-fold mirrors, Uconnect 8.4) | evergreens only |
| Silverado HD (2500/2500HD/3500/1500HD/HD Classic) | 523 | Silverado 1500 entry of the year | HD entry: lost tailgate, tow mirrors, running boards, LED headlights, steps; headlights only where cited |
| Sierra HD | 186 | Sierra 1500 entry | HD entry: also lost Bose, Denali grille, camera tailgate |
| Silverado / Sierra 1500 Classic | 102 | GMT900 1500 (2007): power-fold mirrors, Denali grille | GMT800 rows (manual tow mirrors, tailgate, headlights 2003–07); the 1 1999–2000 car: evergreens |

Engine families: 678 HD/Classic-HD cars left `gm-gen3-truck` /
`gm-gen4-truck`; 102 2007 1500 Classics now resolve to Gen III only; one
1999–2000 GMT400 "Silverado Classic" left Gen III; 4 Sierra Hybrids and
2 "Silverado 1500 Ext Cab" lost the app (above).
Every other car, all 1500s included, is unchanged (matches and families).

Coverage is reported as it falls, not improved. Against main after
§22.1–22.5 (same inventory): generic-only 13,893 (4.2%) → 14,634 (4.4%),
+741 (Silverado HD 523, Sierra HD 186, C/V 31,
one 1999 Classic: they now show generic rows instead of 1500/pickup rows
they did not have a basis for). No entry 12,396 → 12,358 (−38, the
B-vans). Tests: new §23.6 checks in `test_parts_gaps.py` (Ram Van /
Ram Wagon / B-van / C/V never get a pickup card or pickup rows, any
decode; HD never gets 1500-only rows; HD headlight windows; Classic rows;
1500 cards unchanged) and `test_interchange.py` (HD never in the light-duty
families; 1500 families unchanged; HD donor never verified). All of
`test_parts_gaps.py`, `test_interchange.py`, `test_consensus_parts.py`,
`test_vpic_fixes.py`, `test_model_normalization.py` pass.

**Open.** Plain "Silverado" / "Sierra" listings (528 cars) can be HD
trucks the listing doesn't name; they keep the 1500 rows (a VIN decode
naming the series could route them later). HD rows for K2XX/T1XX and HD
tailgates/tow mirrors need catalog part numbers before they're added.
Pre-1999 C/K "Silverado 2500" listings (~80) have no entry, as before.

## 22. Next measured block (2026-11-05, owner via hub: "Ensure everything is at speed")

Same basis and method as §18–21 (generations and facelifts researched first;
FETCHED/SNIPPET as before). A second Parts session works the facelift
follow-ups as §23 at the same time (hub's temporary exception to one session
per workstream). My `FACELIFT_BREAKS` additions sit under a "# §22" comment
group. Measured on the 334,595-car scan with the code before §22:
generic-only 15,399 (4.6%), no entry 12,409 (3.7%).

| Order | Model | Generic-only cars |
|---|---|---|
| 1 | Mercury Milan 2006–11 | 311 |
| 2 | Buick Encore 2013–22 | 307 |
| 3 | Chevrolet Captiva Sport 2012–15 | 301 |
| 4 | Buick Park Avenue 1991–2005 | 299 |
| 5 | Scion xB 2008–15 | 293 |
| 6 | Hyundai Sonata 1999–2005 (EF) | 290 |
| 7 | Infiniti JX35/QX60 2013–20 | 288 |
| 8 | Ford Escort 1991–2003 | 285 |

### 22.1 Mercury Milan 2006–2011

Basis: WP Mercury_Milan; cars.com "2010 Mercury Milan: What's New";
jalopnik.com 2010 Milan (Ford release) and 2010 Fusion/Milan/MKZ design;
consumerguide.com/used/2006-11-mercury-milan; fueleconomy.gov menus
(fetched).
- **Facelift 2010 (added to `FACELIFT_BREAKS`):** "revised tail lamps and an
  enlarged grille, reshaped headlamps and revised front fascia" (WP);
  "taillights are narrower and taller" (cars.com). The existing Milan lamp
  rows are now cut at 2010.
- **A/C:** standard (CG base lists 2006–11).
- **AWD:** optional on the 3.0 V6 from 2007 ("Milan AWD" in EPA's menus
  2007–11).
- **Sunroof:** optional ($795 in 2006–07, packages from 2008, standard on
  the 2010–11 Hybrid).
- **Hybrid:** 2010–11. No "Milan Hybrid" listings are on the lots, and
  hybrid parts are not curated here.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2006–11 | — | Every car. |
| Sunroof | 2006–11 | option | |
| AWD rear differential / transfer unit | 2007–11 | drive: awd/4wd | V6 AWD only; same band as the Five Hundred row. |

Result (same inventory): generic-only 15,399 (4.6%) → 15,087 (4.5%). Milan
311 → 0.

### 22.2 Buick Encore 2013–2022, and the Encore GX routing fix

Basis: WP Buick_Encore; cars.com "2017 Buick Encore: What's New";
blog.consumerguide.com (2017 Encore); kbb.com 2013 Encore review and first
drive; fueleconomy.gov menus 2019–2025 (fetched).
- **Facelift 2017 (added to `FACELIFT_BREAKS`):** "revised headlights and
  bumpers, LED tail lights" (WP); a new grille, and LED headlamps on higher
  trims (cars.com). The existing Encore lamp rows are now cut at 2017.
- **A/C:** standard on the base ("The well-equipped base Encore includes …
  air conditioning", KBB 2013); applied to the generation, as in §18–21.
- **AWD:** available every year (EPA "Encore AWD").
- **Sunroof:** "All but the base model can be fitted with … a power sunroof".

**Fix: Encore GX (8 listings).** The GX is a different, larger vehicle; EPA
lists "Encore GX" separately for 2020–25. The "encore" keyword caught it, so
it showed the Encore's rows and windows. It now has its own evergreen-only
entry (2020–25), and the specificity guard drops "encore" for it.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2013–22 | — | Every vehicle. |
| AWD rear differential / coupling | 2013–22 | drive: awd/4wd | Same band as the Tucson/Juke rows. |
| Sunroof | 2013–22 | option | |

Result (same inventory): generic-only 15,087 (4.5%) → 14,788 (4.4%). Encore
→ 0; the 8 GX listings stay generic-only on their own entry by design.

### 22.3 Chevrolet Captiva Sport 2012–2015

Basis: WP Opel_Antara; automotive-fleet.com 2012 Captiva Sport; cars.com
2011 "The Saturn Vue is back as the 2012 Captiva Sport"; blog.consumerguide.com
(2013); kbb.com 2013/2014; foxnews.com 2014; fueleconomy.gov menus
2011–2016 (fetched).
- **Fleet-only** in the US for every year ("cannot be purchased new", CG
  2013).
- **No facelift found** (the 2015 model year was abbreviated).
- **A/C:** standard ("All models will include … air conditioning",
  cars.com).
- **Sunroof:** on the LTZ and up-level trims.
- **AWD:** confirmed for the 2012 LTZ V6. EPA also lists "Captiva AWD" for
  2013–14, but CG, Wikipedia, cars.com and KBB all say the V6 and AWD were
  dropped after 2012. The AWD row is therefore limited to 2012.

**Routing:** EPA names this vehicle "Captiva" for 2012–15, the only US
Captiva, so "Chevrolet Captiva" listings (6, all 2012–15) now match this
entry instead of nothing.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2012–15 | — | Every vehicle. |
| Sunroof | 2012–15 | option | Up-level trims. |
| AWD rear differential / transfer unit | 2012 | drive: awd/4wd | Same band as the Equinox row. |

Result (same inventory): generic-only 14,788 (4.4%) → 14,487 (4.3%); no
entry 12,409 → 12,403.

### 22.4 Buick Park Avenue 1991–1996, 1997–2005

Basis: WP Buick_Park_Avenue; consumerguide.com/used/1991-96-buick-park-avenue
and /used/1997-05-buick-park-avenue; blog.consumerguide.com 2005 review
flashback; cars.com 2003 "What's New"; 2005 Park Avenue brochure (pdf);
theautochannel.com 1996 review; GM parts catalog pages (chevypartsdeal.com)
for lamp part numbers (fetched).
- **New `GENERATION_BREAKS` "park avenue": [1997]:** the entry had no breaks.
- **Cuts added to `FACELIFT_BREAKS`:**
  - 1993: "new grilles and taillights" (CG); tail lamp part numbers change
    from 1991–92 to 1993–96 (GM catalog).
  - 1995: "Base cars also got a new grille, bodyside moldings, and fascias"
    (CG); headlamp part numbers change from 1994 to 1995 (catalog only).
  - 2003: "Ventiports returned on the Park Avenue Ultra along with a bolder
    grille" (WP); Ultra only, and the cut is conservative for base cars.
  - 2005: "revisions to grille and taillamps" (CG); updated rear fascia
    (WP); tail lamp part numbers change from 1998–2004 to 2005 (catalog).
  The existing Park Avenue lamp rows are now cut at these years and at
  1997.
- **A/C:** standard ("the usual standard comfort items … air conditioning",
  1996; CG 2000–01 lists dual-zone automatic climate control; 2005
  brochure).
- **Sunroof:** optional on the 2nd gen ($1,095 with the Prestige package in
  2000–01; Prestige/Ultra in 2005). 1st-gen availability is snippet-only.
- **Ultra vs base tail lamps:** they differ 1991–97 and are shared 1998–2005
  (GM catalog). The existing generic tail-light row does not separate Ultra
  in 1991–97; flagged, not changed.

| Row | Years (per gen) | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 1991–96, 1997–2005 | — | Every car. |
| Sunroof | 1997–2005 | option | |

Left out, no stated basis: the supercharger (engine), Ultra-specific lamp
rows, the 1st-gen sunroof.

Result (same inventory): generic-only 14,487 (4.3%) → 14,188 (4.2%). Park
Avenue 299 → 0.

### 22.5 Scion xB 2008–2015 (2nd gen)

Basis: WP Scion_xB; pressroom.toyota.com "Scion announces pricing for
restyled 2011 xB"; kbb.com 2013 xB update; cars.com "Scion xB lives another
year"; consumerguide.com/used/2008-14-scion-xb (fetched).
- **Appearance cuts added to `FACELIFT_BREAKS`:**
  - 2011: "fresh exterior styling including changes to the front and rear
    bumpers, grill, headlights and taillights" (Toyota).
  - 2013: "a mild nose and tail tweak", i.e. a revised front bumper and a
    gloss-black lower grille insert (KBB).
  The existing xB lamp rows are now cut at 2011 and 2013.
- **A/C:** standard (CG base lists 2008–13).
- **Sunroof:** no regular factory option; only limited Release Series cars
  had one.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2008–15 | — | Every car. |

Left out, no stated basis: a sunroof row, and Release Series parts.

Result (same inventory): generic-only 14,188 (4.2%) → 13,893 (4.2%). xB
2nd gen 293 → 0.

### 22.6 Hyundai Sonata 1999–2005 (EF)

Basis: WP Hyundai_Sonata; cars.com "2002 Hyundai Sonata: What's New";
consumerguide.com/used/1999-01-hyundai-sonata and /used/2002-05-hyundai-sonata;
drivechicago.com 1999 review; fueleconomy.gov menus (fetched).
- **Facelift 2002 (added to the existing `FACELIFT_BREAKS` "sonata"):** the
  EF-B revised "the hood/bonnet, grille, headlights … tail-lights and rear
  license plate location" (WP); "new front and rear sheet metal, lighting
  and bumpers" (cars.com). The EF had no lamp rows in the entry, so the cut
  will apply to any future appearance rows.
- **A/C:** standard every year (CG base lists, cars.com 2002, the 1999
  review).
- **Sunroof:** optional on both engine versions, in packages through 2005
  (not on the 2005 GL 4-cylinder manual).

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 1999–2005 | — | Every car. |
| Sunroof | 1999–2005 | option | |

Left out, no stated basis: EF lamp rows (no lamp rows existed and none were
added in this pass).

Result (same inventory): generic-only 13,893 (4.2%) → 13,604 (4.1%). Sonata
EF 290 → 0 (1 listing remains outside these years).

### 22.7 Infiniti JX35 / QX60 2013–2020

Basis: WP Infiniti_QX60; cars.com "2016 Infiniti QX60 first look" and
"2013 Infiniti JX35: What's New"; 2014 Infiniti QX60 factsheet (pdf);
automotiveworld.com (IIHS headlamp note); fueleconomy.gov menus 2012–2014
(fetched).
- **Appearance cuts added to `FACELIFT_BREAKS` "infiniti qx60":**
  - 2016: "new front and rear fascias with restyled headlights and
    taillights" (WP); "spindle grille now stretching deeper into the bumper"
    (cars.com).
  - 2019: "All 2019 QX60s built before September 2018 have HID headlights",
    and later builds have LED (IIHS). The switch follows build date, so the
    model-year cut at 2019 is the conservative boundary; within 2019 the
    lamp type still varies.
  The existing QX60 lamp rows are now cut at 2016 and 2019.
- **Standard equipment:** tri-zone automatic climate control and a power
  moonroof on every version (2014 factsheet; "Standard power moonroof",
  cars.com 2013).
- **AWD:** available every year (EPA).
- **Hybrid:** 2014–17. There are 2 "QX60 Hybrid" listings; see the
  hybrid note in §22.9.

**Routing:** "Infiniti JX" listings (12, all 2013) are the JX35, Infiniti's
only JX (EPA lists JX35 for 2013). They now match this entry instead of
nothing.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, A/C compressor, radiator fan | 2013–20 | — | Every vehicle. |
| Sunroof glass + motor | 2013–20 | — | Standard. |
| AWD rear differential / coupling | 2013–20 | drive: awd/4wd | Same band as the Rogue row (same Nissan platform family). |

Left out, no stated basis: the rear panoramic moonroof (option), hybrid
parts.

Result (same inventory): generic-only 13,604 (4.1%) → 13,315 (4.0%); no
entry 12,403 → 12,391.

### 22.8 Ford Escort 1991–1996, 1997–2003, and the ZX2

Basis: WP Ford_Escort_(North_America); consumerguide.com/used/1991-96-ford-escort
and /used/1997-03-ford-escort; Washington Post 1997 review (via cars.com);
drivechicago.com 1998 ZX2 review; NHTSA vPIC model lists and VIN decodes;
fueleconomy.gov; RockAuto catalog (1999 and 2002, both engines); Ford
parts catalog pages (fordpartsdeal.com) for lamp part numbers (fetched).
- **New `GENERATION_BREAKS` "escort": [1997]:** gen 2 ran 1991–96 (hatch,
  wagon, sedan from 1992); gen 3 sedan 1997–2002 (fleet-only 2001–02),
  wagon 1997–99, ZX2 1998–2003.
- **Appearance cuts added to `FACELIFT_BREAKS`:**
  - 1992 and 1993: a minor grille change. WP says 1992 ("the grille oval …
    enlarged") and CG says 1993 ("a slightly restyled grille"); both are
    cut.
  - 1999: "minor visual revision to the rear fascia (integrating the reverse
    lamps into the taillamp units)" (WP); the Ford catalog sedan rear-lamp
    part number changes between 1998 and 1999.
  - 2003: the ZX2's "front fascia underwent a revision" (WP).
  The existing Escort lamp rows are now cut at these years.
- **A/C:** optional in every generation (CG 1995; the 1997 LX review; the
  1998 ZX2 review).
- **Sunroof:** optional on gen 2 (CG); the ZX2 power moonroof was optional.

**ZX2 entry (16 "ZX2" + 5 "Escort ZX2" listings).**
- **Why a separate entry:** the ZX2 coupe has its own front end and lamps,
  and NHTSA decodes 1999+ VINs as model "ZX2".
- **Before:** "ZX2" listings matched nothing, and "Escort ZX2" listings got
  the sedan's lamp rows.
- **Now:** the ZX2 has its own entry ("Ford Escort ZX2", 1998–2003) with the
  pump, fan, A/C (option) and moonroof (option) rows plus the evergreens.
  RockAuto lists the same A/C compressor, fuel pump and radiator fan for the
  Zetec (ZX2) and SPI (sedan) engines in 1999 and 2002. This is aftermarket
  catalog fitment, and 1997–98 and the wagon were not checked.
- **Not covered:** plain "Escort" listings that decode as coupes (45 on the
  lots) stay on the Escort entry, because the listing doesn't say ZX2.
  Flagged.

| Row | Years | Gate | Why |
|---|---|---|---|
| Fuel pump module, radiator fan | 1991–96, 1997–2003 | — | Every car. |
| A/C compressor | same | option | Optional every generation. |
| Sunroof | 1991–96 | option | |
| ZX2: fuel pump, fan, A/C (option), moonroof (option) | 1998–2003 | — / option | As above, on the ZX2 entry. |

Left out, no stated basis: gen-3 sedan sunroof (not stated), wagon-specific
lamps (the 1997–99 wagon kept the gen-2 body from the windshield back), and
lamp rows on the ZX2 entry.

Result (same inventory): generic-only 13,315 (4.0%) → 13,030 (3.9%); no
entry 12,391 → 12,375.

### 22.9 Block totals, and a hybrid finding for the owner

Same 334,595-car inventory, code before §22 (33bce51) vs after:
generic-only **15,399 (4.6%) → 13,030 (3.9%)**, so 2,369 cars moved. No entry
12,409 → 12,375 (34 listings now match: 6 Captiva, 12 JX, 16 ZX2).
- **New `GENERATION_BREAKS`:** park avenue 1997, escort 1997.
- **New appearance cuts (`FACELIFT_BREAKS`, "# §22" group or existing
  keys):** milan 2010; encore 2017; park avenue 1993/1995/2003/2005;
  scion xb 2011/2013; sonata 2002; infiniti qx60 2016/2019; escort
  1992/1993/1999/2003.
- **Routing:** the Encore GX has its own entry; "Captiva", "JX" and "ZX2"
  listings now match their vehicles.
- **Per-car comparison:** only 7 of 12,666 combinations changed, all
  intended (5 Encore GX, 2 "Escort ZX2"). Interchange notes are identical.
  All offline suites and `--list-parts` pass.

**Hybrid finding (not changed; needs an owner decision).** 802 listings on
the lots name a hybrid ("Fusion Hybrid", "Escape Hybrid", "Civic Hybrid",
"Camry Hybrid", "Sonata Hybrid" …). 763 of them show at least one gas-only
row: the consensus-evergreen alternator and starter (752) and/or the
gap-block A/C compressor (405). Hybrids of these families typically use a
high-voltage electric A/C compressor and start/charge through the hybrid
system, so those rows are likely false fitment on hybrid listings.
Proposed fix: a negative gate (e.g. `"not_trim": ["hybrid"]`) on the
alternator, starter and A/C compressor rows that excludes them when the
listing or VIN decode says hybrid. That needs a small `match_vehicle`
change and a per-family check of which hybrids keep a conventional part,
so it is left for the owner's go-ahead.

### 22.10 Hybrid gate (owner via hub, 14:28 UTC: "do everything you think")

`match_vehicle` now drops three gas-only rows when the listing text or the
VIN decode's trim/series says hybrid: the alternator, the starter, and the
belt A/C compressor (`_HYBRID_GAS_ONLY_ROWS`). Hybrids of the families on the
lots generally start and charge through the hybrid system and use an
electric A/C compressor. Where a family is unconfirmed, the row is removed
(unknown is honest).
- **Exceptions:** `_HYBRID_KEEPS` would let a family with a cited
  conventional part keep that row. None are cited yet; the research was
  interrupted by the usage limit and is resuming.
- **Effect (334,595-car inventory):** 86 year/make/model combinations
  changed, all hybrid listings, and no gas car changed. Removed: alternator
  and starter on 81 combinations, A/C compressor on 42. 0 of 803 hybrid
  listings still show one of these rows.
- **ENGINE_FAMILIES (report only, not edited):** `gm-gen4-truck` still
  catches the GMC Yukon Hybrid and Cadillac Escalade Hybrid (2 cars each).
  Left for the hub's Phase 0 hybrid splits.
- **Tests:** Camry Hybrid and Fusion Hybrid lose the three rows and keep
  their other rows; their gas twins keep them; a decode with series
  "Hybrid" also drops them. All suites pass.

**§22.10 exceptions (cited, one source per family):**

| Family | Alternator | Starter | Belt A/C | Source |
|---|---|---|---|---|
| Toyota HSD (Camry/Highlander, Altima Hybrid) | no | no | no (electric) | WP Hybrid_Synergy_Drive ("replaces … alternator, and starter motor") |
| Ford full hybrid (Escape/Mariner, Fusion/Milan/MKZ) | no | no | 05–09 Escape belt, later electric | vehicleservicepros.com 2016-01-19 ("no external starter motor"); greencarreports 1022025; fenderbender |
| Honda IMA (Civic/Accord Hybrid) | no | **yes, backup** | hybrid-specific dual unit | WP Integrated_Motor_Assist ("a conventional starter motor as a backup") |
| Hyundai/Kia HSG (Sonata/Optima Hybrid) | no (270V HSG) | likely no | no (electric) | Kia Optima Hybrid press kit |
| GM two-mode (Tahoe/Yukon/Silverado Hybrid) | no | no | no (300V) | machinedesign.com ("Gone are the alternator, starter …") |
| GM BAS (Vue/Aura/Malibu) | no (36V motor-generator) | **yes (2009 Vue)** | belt-driven | WP BAS_hybrid; greencarreports 1021418 ("retains its standard 12-Volt starter") |

- **Kept rows:** Civic/Accord Hybrid and Vue Hybrid keep the starter row.
- **Still removed:**
  - BAS and early Escape belt compressors, because no source says they are
    the same part as the gas car's;
  - the Aura/Malibu Hybrid starter, which is inferred rather than stated.

### 23.7 Routing fixes: Ram ProMaster / ProMaster City, Ram Dakota, Ram 1500 Classic, Pick-n-Pull's C/V names (2026-12-09, hub)

Found while checking Pick-n-Pull's 2011–12 Ram trucks (owner: "Fix the Ram
trucks too if the VINs support it"). The Ram pickup entries' bare "ram"
keyword (`ram 2009-2018`, `ram 2019-2024`) still caught Ram-make listings
that are not that truck. §23.6 fixed the B-vans and the C/V the same way.

| Group | Cars (12-09 18:24 scan) | Before | After |
|---|---|---|---|
| Ram ProMaster 1500/2500/3500, ProMaster City | 111 | Ram pickup 4th/5th gen: tailgate, power-fold tow mirrors, Uconnect 8.4 or 12", ABS, evergreens | evergreens only, power-window rows "if equipped"; no rows outside the cited years |
| Ram Dakota (2011) | 9 | Dakota entry AND the 4th gen pickup's (a second tailgate, power-fold mirrors, Uconnect 8.4) | Dakota entry only, the same as a Dodge Dakota |
| Ram 1500 Classic (2019–24) | 13 | 5th gen pickup by year: 12" Uconnect, 5th gen tailgate and mirrors, backup camera | 4th gen rows, Uconnect 8.4 "if equipped" |
| PnP 2012 Dodge "Ram Van" (VIN: DODGE "Ram", Cargo Van) | 4 | the B-van suppressor: no rows | named Dodge "Ram C/V" from the VIN: C/V entry |
| PnP Ram "TRADESMAN" (VIN: RAM "Cargo Van") | 4 | 4th gen pickup | named "C/V" from the VIN: C/V entry |

Average listed value per car, measured without decodes: ProMaster $354 →
$106, Classic $590 → $305, Ram Dakota $305 → $165.

**Basis.**
- **Ram ProMaster.** "It entered the North American market as the Ram
  ProMaster in May 2014 as a 2014 model". For 2019 it "received a new front
  fascia" and the five-inch radio became standard. "For the 2023 model year,
  the Ram ProMaster received a second facelift" (en.wikipedia.org/wiki/
  Fiat_Ducato). Rows cover 2014–2021. A 2022 interior change is reported
  in summaries but is not in the page text, so 2022+ vans get a suppressor
  (no rows), not an unconfirmed window.
- **Ram ProMaster City.** "A rebadged version of the Fiat Doblò produced
  between 2015 and 2022" (en.wikipedia.org/wiki/Ram_ProMaster_City). Rows
  cover 2015–2022.
- **Both vans.** `_evergreen_rows()` only, the §23.6 C/V treatment. The two
  power-window rows are option-flagged, the §23.6 B-van treatment (power
  windows are not confirmed standard on cargo vans). No van rows (lamps,
  mirrors, sliding door) were added: none has a cited basis yet.
- **Ram Dakota.** "marketed as the Ram Dakota for the final two years of
  production" (en.wikipedia.org/wiki/Dodge_Dakota, model years 1987–2011).
  The Dakota entry gains the keyword "ram dakota"; its rows are unchanged.
- **Ram 1500 Classic.** "For 2019, the fourth-generation 1500 remained in
  production alongside the new fifth-generation 1500". It was renamed the
  Ram 1500 Classic, which "remained in production through the 2024 model
  year" (en.wikipedia.org/wiki/Ram_pickup). The 12" screen was "introduced
  in 2019" with the new truck. The 2007 Silverado Classic took the GMT800
  rows (§23.6); the same way, this Classic takes the 4th gen rows, window
  2019–2024. The Uconnect 8.4 row is option-flagged there: the screen is not
  confirmed standard on the Classic's trims.
- **Pick-n-Pull C/V names.** The VIN decode (vPIC) says:
  - 2012: make DODGE, model "Ram", body "Cargo Van";
  - 2013–15: make RAM, model "Cargo Van".

  The 2012 van keeps the VIN's make (Dodge). So do the 2011–12 Ram pickups:
  vPIC decodes them as DODGE "Ram" and names make RAM only from 2013.

**Not changed.**
- Pick-n-Pull's 2011–12 pickups (38) stay Dodge "Ram 1500" / "Ram 2500"
  (vPIC: DODGE; other yards list those years both ways). Their rows are the
  same under either name: 32 of 32 unchanged between the 12-08 and 12-09
  scans.
- Two screen rows are not option-flagged although both screens were trim
  content (rule 3): the 4th gen's Uconnect 8.4 and the 5th gen's 12"
  Uconnect ($400–800, Epic). Parts session to decide (`ops/parts.md`).
- Some C/Vs still take the full Grand Caravan rows, including both
  Stow-N-Go seat rows, although the C/V has no rear seats (§23.6). They are
  16 2008–11 Dodge Grand Caravan C/V listings (VIN trim "C/V", body "Cargo
  Van") and 3 2012–14 C/Vs listed as Dodge "Caravan". A VIN body gate would
  fix this.
- Lucky's "Ram15New" (1 car; VIN: RAM 1500 Classic) still takes the 5th gen
  rows.

**Tests.**
- `test_parts_gaps.py` §23.7:
  - ProMaster and City get exactly the generic rows in the cited windows
    (windows "if equipped"), nothing outside them, and never pickup rows,
    under any decode;
  - Ram Dakota matches like a Dodge Dakota;
  - the Classic gets the 4th gen rows, with no 12" screen and the Uconnect
    "if equipped";
  - the 1500 cards are unchanged;
  - the C/V names reach the C/V entry.
- `test_pnp_model_names.py`:
  - both labels;
  - B-van and no-decode rows unchanged;
  - end to end through ingest and enrich, the C/V rows included.

### 23.8 Uconnect screens are "if equipped" (rule 3) (2026-12-10, hub)

Owner, 2026-12-10: "Do everything you think". Follows the §23.7 note. The
big Uconnect screens were trim content, so under rule 3 they now ship "if
equipped" and add $0 to ranking. The rows, bands and windows are unchanged,
and so is the LX 2011–14 interchange claim.

| Entry | Row | Basis (verbatim) |
|---|---|---|
| `ram 2019-2024` | 12" Uconnect Touchscreen | "standard on Limited and optional on all models except the base Tradesman" (en.wikipedia.org/wiki/Ram_1500_(DT), in-car entertainment; that section cites no source). Laramie Longhorn: "The Uconnect 4C 12-inch touchscreen is optional." |
| `ram 2009-2018` (from 2013) | Uconnect 8.4 Touchscreen | No source states it standard on every trim (the Ram 1500 (DS) article names ST, SLT, Sport, Laramie and gives no screen by trim). The same screen on the same truck sold as the 1500 Classic was flagged this way in §23.7. |
| `charger` (from 2011) | Uconnect 8.4" Touchscreen | 2015 facelift: "The available 8.4-inch Uconnect touchscreen radio with available navigation has been revised". For 2011–14 the article ties the 8.4 to special editions (2013 Daytona, 2014 100th Anniversary); the base trims' screen is not stated. |
| `challenger` (from 2011) | Uconnect 8.4" Touchscreen | 2011 SE/SE Rallye: "Uconnect 130 System with AM/FM radio, CD player, six speakers". 2017: "the optional 8.4-inch touchscreen with navigation". 2018: "The SXT, R/T, R/T Shaker, and T/A models receive a standard 7.0-inch Uconnect touchscreen." (en.wikipedia.org/wiki/Dodge_Challenger_(2008)) |
| `durango` (from 2014) | Uconnect 8.4" Touchscreen | 2021: "an 8.4-inch screen is standard on SXT and GT models, while R/T and Citadel models have a 10.1-inch touchscreen." 2023: only SXT, SXT Plus and GT keep the 8.4. 2014–2020: the split is not stated. (en.wikipedia.org/wiki/Dodge_Durango) |

The FCA/Stellantis media site refused the fetch (403), so no press release
was read.

**Result** (12-10 02:23 data, from the published part sets): 977 cars'
ranking value changes: Charger 699, Challenger 142, Durango 112, Ram 1500 5th gen
24. The average goes from $406 to $238, and 41 fall to $0 (every part left is
"if equipped"). The Ram 4th gen 8.4 was never a car's top part, so only its
label changes.

**Not changed, for the parts session.**
- The cars' new top parts are often other option-type rows that are not
  flagged: the Charger's "Power-Fold Mirrors (pair)" (699 cars) and its
  "Alpine / Beats Amp + Speakers", the Durango's "Tow Hitch + Wiring
  Harness".
- Across the table, 62,175 of 312,934 valued cars get their ranking value
  from a row in a rule-3 category (touchscreens 25.7k, premium audio 16.3k,
  HID/xenon 9.9k, leather seats 7.8k, spoilers 2.0k, sunroofs 0.5k) that is
  neither option-flagged nor trim-gated. Some are standard on their model.
  Each needs a basis either way (`ops/parts.md`).
- The Dart, Chrysler 300 and other Uconnect rows (Journey, Grand Caravan,
  Town & Country, 200, Compass, Pacifica) are unchanged.

**Tests.** `test_parts_gaps.py` §23.8: the five rows are "if equipped" for
8 sample cars, and the 2012 Charger keeps its LX interchange claim.


### 23.9 S-10 Blazer / S-15 Jimmy: no pickup rows, no K5 rows (rule 3) (2026-12-10, hub)

Found while checking the 12-10 07:21 scan (Pull-N-Save renames, ops/data.md).
Owner, 2026-12-10: "Do everything you think". Two wrong claims came from the
name matcher. Nothing new is claimed: the rows these cars show now already
matched them.

1. **Pickup rows on the SUV.** The `s10` entry is the S-10 pickup
   ("Tailgate (straight)", "Extended Cab Jump Seats", ZR2, front clip). It hit
   every name containing "S10"/"S-10", and it comes first in DB order, so
   "Blazer S10/Jimmy S15", "Blazer S10" and "S-10 Blazer" showed pickup rows.
   It now carries `not_with: ["blazer", "jimmy"]` (read by `_keyword_hits`),
   so those names take the Blazer / Jimmy entries.
2. **K5 rows on the compact.** These rows applied to every 1983–91 Blazer or
   Jimmy: "K5 Removable Hardtop Parts" and "K5 Tailgate w/ Power Window"
   (`blazer`, yr_max 1991), and "Full-Size Hardtop/Tailgate Parts" (`jimmy`).
   But the S-10 Blazer and S-15 Jimmy sold alongside the K5 from model year
   1983 to 1991. The three rows are now flagged `fullsize`, and from 1983 on:
   - **GM light-truck VIN:** the 5th character is the chassis line. S/T drops
     the rows; C/K/R/V confirms them. A VIN of another vehicle
     (`_vin_other_vehicle`) is not read.
   - **No GM VIN:** a name that says S10/S-10/S15/S-15 drops them; "full
     size" or K5 confirms them; a plain name ships them "if equipped" ($0).
   - **Before 1983:** unchanged (there was no compact yet).

**Basis.**
- The names: an S-10 Blazer or S-15 Jimmy is the compact SUV; a tailgate
  and an extended cab belong to a pickup body; "K5" names the full-size
  Blazer.
- The 5th VIN character on the published lots (12-10 07:21, 1983–94 GM
  VINs):

  | Names | Letter counts |
  |---|---|
  | Compact pickups (S-10, S-15, Sonoma) | S 179 / T 57 (1 other) |
  | Full-size (Tahoe, Suburban, Yukon, C/K, Sierra/Silverado) | C 462 / K 268 / R 11 / V 9 (2 vans, G) |
  | Names that say S-10 Blazer / S-15 Jimmy | T 30 / S 9, plus K 3 |
  | Plain "Blazer"/"Jimmy" | T 40 / S 14 / K 10 / V 3 |

  The 3 with K are full-size by year and series: two 1993–94 GMT400
  Blazers and a 1986 K10 ("EK18H"). Foss U-Pull-It and EZ Pull N Pay filed
  them under the compact name.
- vPIC does not tell the two apart: both decode as model "Blazer", series
  "1/2 Ton Nominal", SUV. So the VIN's letter or the name has to decide.

**Result** (12-10 07:21 cars with cached decodes, through `match_vehicle`
before and after): 269 cars change, all Blazer/Jimmy names.
- 194 stop showing pickup rows (1992+ compact names; value unchanged).
- 25 compact names from 1983–91 stop showing pickup rows and lose the K5
  rows from their value.
- 39 lose the K5 / full-size rows: 34 plain "Blazer" with S/T VINs, 4
  "S-15 Jimmy", 1 plain "Jimmy".
- 10 VIN-less plain names from 1983–91 keep the K5 rows "if equipped".
- 1 keeps its K5 rows: the 1986 K5 at Foss, by its VIN. It now shows the
  Blazer entry.
- Ranking values of the changed cars total $70,180 → $50,990. No other car
  changed (all the targeted names, plus a 1-in-97 sample of the rest).

**Not changed.**
- "Rear Cargo/Jump Seat" and "Front Grille + Bezels" span the K5 and the
  S-10 Blazer alike. There is no basis to split them yet.
- A Chevrolet "Blazer S10/Jimmy S15" also hits the GMC Jimmy entry, because
  the label names both. It is never the shown entry, and its rows are the
  same parts.
- The S-10 pickup's ZR2 and front-clip rows may fit the S-10 Blazer too, but
  they are not claimed without a basis.
- GMC "S-15" pickups (34 cars) match no entry.

**Tests.** `test_parts_gaps.py` §23.9:
- the compact names get no pickup rows and no full-size rows, keep the
  Blazer rows, and show the Blazer entry;
- the pickups are unchanged;
- 14 VIN/name cases;
- the VIN-less 1989 Blazer is not ranked on the hardtop;
- the chassis letter and the name patterns.

## 24. Sensors (2026-11-06, owner via hub: "have we paid attention to sensors?")

Owner asked whether sensors were covered ("I know those can get expensive").
Before this block the table had 8 sensor rows (Subaru EyeSight, a few Hyundai/
Nissan radar rows, Distronic, one BMW MAF).

### 24.1 Federal-mandate rows (all light-vehicle entries)

- **ABS / ESC Pump + Module (match part #)**, MY2013+. Basis: FMVSS 126
  (49 CFR 571.126) requires electronic stability control on every vehicle
  with GVWR ≤ 10,000 lb built on or after 2011-09-01. ESC works through the
  ABS hydraulic unit, so the unit is present. MY2013 is the first model year
  built entirely after the deadline; MY2012 is left out because a few early
  builds came before it.
- **Backup Camera (match part #)**, MY2020+. Basis: FMVSS 111
  (49 CFR 571.111) rear-visibility amendment requires a rear-view camera on
  every vehicle with GVWR ≤ 10,000 lb built on or after 2018-05-01. MY2020 is
  the first full model year after it. MY2018–19 cars are left out because
  some were built before the deadline.
- Band: ABS $50–140 and camera $25–70, both before resale calibration.
  Pull cost: ABS $31 (median of 30 yard lists); camera $15 (minor electrical
  component).
- **Left out:** heavy-duty entries whose GVWR can exceed 10,000 lb
  (F-250/F-350, Ram 2500/3500, Silverado/Sierra HD, Express, Savana,
  Econoline, Transit). Empty suppressor entries stay empty, and entries
  that already track ABS or a camera keep their own row.
- These rows count as generic in `mine_coverage_gaps.GENERIC_PART_TOKENS`, so
  they never make a car look specifically covered.
- Lot reach: 62,176 of 334,432 lot cars get the ABS row; 1,194 get the camera
  row.
- **Not added:**
  - TPMS sensor sets. Several makes use indirect (wheel-speed) TPMS with no
    wheel sensors, and per-make 315 vs 433 MHz needs its own basis.
  - MAF. Speed-density engines (many Chrysler/GM) have none; fitment is
    per engine.

### 24.2 ADAS radar, windshield camera, blind-spot radar (named entries)

Every row name ends "(match part #; needs calibration after install)".
Each cell below comes from a source that names the sensor: radar, windshield
camera, or rear corner radar. AEB or forward-collision features whose sensor
type wasn't stated are left out.

**Optional rows.** These are flagged `option` and ship "if equipped" at $0
ranking value. Each runs from the cited first year to the end of that
generation, and carries a spot-it hint. **Standard rows** cover the cited
years only.

| Entry | Rows | Years | Basis |
|---|---|---|---|
| fusion | front radar opt | 2013–20 | Ford 2013 Fusion launch release (theautochannel reprint, 2012-05-10) |
| fusion | blind spot opt / **std** | 2013–18 / **2019–20** | same; Ford 2019 Fusion release, Co-Pilot360 standard (automotiveworld.com reprint) |
| escape | blind spot opt | 2013–19 | Ford 2013 Escape release (theautochannel, 2011-11-16) |
| escape | radar + camera opt | 2017–19 | Ford 2017 Escape product sheet (media.ford.com) |
| malibu | radar opt (Premier) | 2016–18 | autoblog 2015-07-28, 2016 Malibu safety |
| sentra | radar opt (Tech pkg) | 2016–19 | Nissan 2016 Sentra pricing release (usa.nissannews.com) |
| chrysler 200 | radar + blind spot (UWB radar) opt | 2015–17 | FCA/IIHS TSP+ release (prnewswire) |
| cherokee 2014-2024 | radar + camera + blind spot opt | 2014–18 | FCA 2014 Cherokee release (media.stellantisnorthamerica.com id=14042) |
| explorer 2011-2019 | radar + blind spot opt | 2016–19 | Edmunds 2016 Explorer trims |
| rogue | blind spot (radar) opt | 2017–20 | Nissan 2017 Rogue release (usa.nissannews.com) |
| corolla | radar + camera **std** (TSS-P / TSS 2.0) | 2017–20 | Toyota pressroom (TSS-P std 2017); 2020 Corolla eBrochure |
| camry | radar + camera opt | 2018–24 | auto123 2018 Camry (third-party only, so not claimed standard) |
| rav4 | radar + camera **std** 2017; opt 2018; blind spot opt 2016–18 | | automotive-fleet 2017 RAV4 TSS-P std; Toyota Canada 2016 RAV4 specs |
| accord 2013-2017 / 2018-2024 | radar + camera opt | 2016–17 / 2018–22 | conceptcarz 2016 Accord; autoguide 2018 (secondary, so opt) |
| civic 2016-2024 | radar + camera opt | 2016–21 | automotive-fleet 2016 Civic. The 2019 "standard" release covers sedan/coupe only; Type R lacked Honda Sensing, so the row stays opt. |
| cr-v | radar + camera opt / **std** / opt | 2017–19 / **2020** / 2021–22 | Honda 2017 CR-V release (std EX+); Honda 2020 CR-V release (std) |

**Re-flagged as `option`.** These existing radar rows were shipping as
confirmed. The sources show trim-limited or package-only fitment:
- Altima Blind Spot Radar: 2016 SV/SL only; 2019 Safety Shield 360 SV/SL only.
- Elantra Smart Cruise: 2017 Limited Ultimate package.
- Sonata Smart Cruise: optional in 2015; standard only by 2020.
- Maxima Adaptive Cruise Radar: no standard-equipment basis.

**Left out, no basis or sources conflict:**
- Altima 2013–15 blind spot: it uses the rear camera, not radar.
- Front-sensor type unstated, so no row:
  - Altima 2016+ forward sensor;
  - Cruze, Equinox and Impala FCA/LKA;
  - Malibu blind spot;
  - Hyundai/Kia lower-trim AEB;
  - Nissan AEB and Rogue cruise;
  - Fusion/Explorer 2020 Co-Pilot360 AEB.
- Sources conflict:
  - 2015 and 2020 Sonata blind spot;
  - RAV4 2016 XLE;
  - CR-V blind spot vs LaneWatch;
  - Optima 2019 (no Kia release).
- Not researched:
  - Camry 2013–17, Corolla 2013–16, RAV4 2019+;
  - Accord 2013–15, CR-V 2015–16;
  - Explorer 2013–15, Escape 2020.

**Not done in this block:**
- parking sensors;
- rain/light sensors;
- 360 cameras;
- TPMS and MAF (see 24.1).

**Lot reach** (334,432 cars):
- 9,955 cars now show at least one ADAS row.
- 1,139 of those have a standard (ranked) ADAS row.
- New rows: blind spot 5,750 cars, front radar 5,523, windshield camera 1,170.

## 25. Truck generation audit: Xterra, Ranger, Cherokee, Tacoma (2026-11-12, hub)

**Why.** The owner's weekly "what landed" posts go to owner communities
(r/XTerra today; Ranger, Cherokee XJ and 1st gen Tacoma next). Those owners
read the "fits" years. The Xterra rows said "fits 2000–2015", across two
generations.

**Method.** Every row `match_vehicle` returns for each model year from the
first generation to 2025, compared with the windows in `MODEL_GENERATIONS`
(Tacoma has no row there; its windows are the split entries 1995–2004,
2005–15, 2016+). A row is flagged when its "fits" span covers more than one
window, or years outside every window.

**Audit (before):**

| Row | Fits (before) | Crosses |
|---|---|---|
| Xterra Tail Lights (pair, uncracked) | 2000–2015 | 1st gen 2000–04 / 2nd gen 2005–15 |
| Xterra Side Steps / Rock Rails (pair) | 2000–2015 | 1st / 2nd gen |
| Xterra Center Console (lid intact) | 2000–2015 | 1st / 2nd gen |
| Xterra OEM Roof Rack (tube-style) | 2000–2015 | 1st / 2nd gen |
| Xterra Rear Diff Locker Switch (trim PRO-4X/Off-Road) | 2000–2015 | 1st / 2nd gen |
| Tacoma 3rd gen: all 19 rows | 2016–2024 | 3rd gen / 4th gen (MY2024) |
| Ranger 2019 gen: all 12 rows | 2019–2024 (camera 2020–24) | 2019–23 / P703 (MY2024) |
| Ranger 1998–2011 pieces: 9 rows (tailgate, alternator, starter, cluster, climate panel, window regulator and switch, ECM, 2006 headlights) | 1998–2018 / 2006–2018 | no US Ranger MY2012–18 (no generation crossed; the years do not exist) |
| Ranger ABS/ESC mandate piece | 2013–2018 | wholly in the no-sale years |
| Cherokee KL: all 7 rows | 2014–2024 | KL ended MY2023 (no 2024 Cherokee; no generation crossed) |

Not crossing: every Cherokee XJ row (one window 1984–2001), Ranger
1983–92 and 1993–97 pieces, Tacoma 1st and 2nd gen pieces (the §15 pass
already split them).

### 25.1 Nissan Xterra (2000–04, 2005–15)

Every row is a different part in each generation (different Nissan
numbers), so each row is gated to the generation its band was set for.
The bands have no recorded price basis (no audit row; git history
squashed at 6b170f92). The entry's only gated row (diff-lock switch,
PRO-4X/Off-Road) is 2nd-gen-only, so the entry was read as written for the
2nd gen and the bands stay there.

**1st gen rows (hub decision 2026-11-12, "add the first-gen halves").**
A row's low/high is an anchor by convention, which `ebay_prices.py`
replaces with fitment-filtered listing data once it runs. The 1st gen
trucks already showed these anchors, so each 1st gen row carries the
pre-split anchor (same band, rarity and cost as its 2nd gen twin): **anchor
carried from the pre-split row, no separate price basis; to be replaced
by eBay data.** Years are only those the cited numbers cover.

Basis type: **OEM** = opened catalog record in the repo's OEM data
(oem-raw); **excerpt** = web-search excerpt only, page not opened (to be
upgraded once the catalog hosts are reachable).

| Row | Now | Basis |
|---|---|---|
| Tail Lights (pair, uncracked) | 2005–2015 | Nissan catalog via repo OEM data (oem-raw `raw/www.nissanpartsdeal.com.jsonl`, retrieved 2026-11-05): 26550-EA025 / 26555-EA025 "2005-2015 Nissan Xterra, all trims". 1st gen numbers differ: 26550/26555-7Z825 (2001–04) and -ZD325 (2003–04 SE), so not the same part. 2000 is not in the data. |
| Side Steps / Rock Rails (pair, **match part #**) | 2005–2015 | Search excerpts, 2026-11-12 (pages not opened): 2nd gen 96100/96101-EA000 (2005 Off-Road/S/SE, used-parts listing) and 96100/96101-ZP70A (parts.nissanusa.com); 1st gen 96111-7Z060 and 96110/96111-7Z900. Different numbers by generation; more than one number inside the 2nd gen, so the name now says "match part #". |
| Center Console (lid intact) | 2005–2015 | Search excerpts, 2026-11-12: lid 96920-EA002 (2005–07) superseded by 96920-ZP00C (listed 2005/2006–2015 Xterra, nissanpartsdeal and a dealer site); 1st gen lids 96920-7Z000/7Z001. Covers the lid only; the console body's carry-over is not confirmed. |
| OEM Roof Rack (tube-style) | 2005–2015 | Search excerpts, 2026-11-12: 2nd gen roof side rail 76314-EA030 listed 2005–2015 (parts.nissanusa.com); 1st gen rear rail 73230-7Z030 listed 2000–2004 (nissanpartsdeal). Different parts. |
| Rear Diff Locker Switch (trim PRO-4X/Off-Road kept) | 2005–2015 | Search excerpts, 2026-11-12: switch 25154-7S200 listed for 2005–2015 Xterra with the M226 e-locker (nissanpartsdeal, Z1 Off-Road); no 1st gen fitment found. The trims named are 2nd gen trims. |

Basis type of the 2nd gen rows: tail lights OEM; the other four excerpt.

1st gen rows added (every band: anchor carried from the pre-split row, no
separate price basis; to be replaced by eBay data):

| Row | Years | Basis type | Basis |
|---|---|---|---|
| Tail Lights (pair, uncracked, **match part #**) | 2001–2004 | OEM | oem-raw nissanpartsdeal, retrieved 2026-11-05: 26550/26555-7Z825 "2001-2004 Xterra SE, XE" and 26550/26555-ZD325 "2003-2004" (SE / VG33ER option code). Two numbers in the generation, hence "match part #". **2000 left out:** no 2000 number in the data. |
| Side Steps / Rock Rails (pair, **match part #**) | 2001–2004 | excerpt | Search, 2026-11-12: 96110/96111-7Z900 "2001-2002 SE running boards"; 96111-7Z060 "2003-2004 XE pipe side step". Two numbers, hence "match part #". **2000 left out:** no number found. |
| Center Console (lid intact) | 2000–2002 | excerpt | Search, 2026-11-12: 96920-7Z000 listed "2000-2002 Xterra" (nissanpartsdeal). 96920-7Z001 listed "1998-2002 Nissan" with no model named, so not used. **2003–04 left out:** no number found. Lid only, like the 2nd gen row. |
| OEM Roof Rack (tube-style) | 2000–2004 | excerpt | Search, 2026-11-12: rear rail 73230-7Z030 listed "2000-2004 Xterra SE, XE" (nissanpartsdeal). |
| Rear Diff Locker Switch | none | — | No 1st gen fitment found; not added. |

`GENERATION_BREAKS["xterra"] = [2005]` added as a guard, so a later row
cannot cross the break unnoticed.

**Sites not reached:** www.nissanpartsdeal.com and parts.nissanusa.com do
not resolve from this session (host not on the network allowlist); the
excerpts above came through web search only. Opening those pages would
turn the search excerpts into catalog citations. Nothing was worked around.

### 25.2 Toyota Tacoma 3rd gen ends at 2023

2024 is the 4th generation (TNGA-F): motor1.com 2024 Tacoma vs Ranger
comparison, paultan.org 2023-05-19 "2024 fourth generation Toyota Tacoma
debuts", hagerty.com "The 2024 Tacoma" (search, 2026-11-12). The
`tacoma 2016-2024` entry now runs 2016–2023 (key kept: tests and price
keys use it). The one 2024 Tacoma on the lots gets no card until the
4th gen is researched.

### 25.3 Ford Ranger: 1998–2011 and 2019–2023

- 2024 is the new P703 generation in the US (same search sources as
  25.2). Entry window 1983–2024 → 1983–2023.
- No US Ranger MY2012–18: Ford Authority, last North American Ranger built
  2011-12-22 at Twin Cities; return for MY2019 (first truck 2018-10-22,
  Michigan Assembly); Wikipedia "Ford Ranger" (search, 2026-11-12). The
  1998–2011 pieces now say 1998–2011 (were 1998–2018), and the ABS/ESC
  piece for 2013–18 is dropped. Wikipedia mentions a short 2012 fleet run;
  the lots have no 2012 Ranger, so it is noted, not acted on.

### 25.4 Jeep Cherokee KL ends at 2023

KL production ended February 2023, model years 2014–2023 (Wikipedia
"Jeep Cherokee (KL)"; tflcar.com 2023-03; search, 2026-11-12). The
`cherokee 2014-2024` entry now runs 2014–2023. No car changes rows (no
2024 Cherokee exists).

**Change.** `_apply_gen_end_clamps()` runs right after
`_bound_rows_per_generation()`; it only narrows windows and drops pieces
left with no years. No row was added, no band changed, gates unchanged.

**Checks** (lots 2026-11-12, 336,892 cars, 12,470 distinct
year/make/model; main vs branch with `match_vehicle`):
- Only Xterra, Ranger, Cherokee and Tacoma combos changed.
- Ranger (1,352 cars) and Cherokee (533): "fits" only.
- Xterra 2nd gen (468 cars): "fits" plus the side-step name.
- Xterra 1st gen (604 cars): the rows above (2000: rack and console lid;
  2001–02: all four; 2003–04: tail lights, steps, rack). The diff-lock
  switch is gone from the 1st gen.
- The 2024 Tacoma (1 car) gets no card.
- `test_parts_gaps.py` §25 checks: no row on these four trucks leaves its
  generation window (every year to 2025).

**Needs a real price:** every 1st gen Xterra row carries the anchor
only (see 25.1). The eBay refresh would replace them, but no eBay keyset
exists (ops/ebay.md, 2026-11-06), so the anchors stay for now.

**Fitment still missing:** 2000 tail lights and side steps; 2003–04
console lid; any 1st gen diff-lock switch.

**Unresolved:**
- Whether the Xterra roof rack and side steps are on every 2nd gen trim.
  They are not option-flagged today; that was not changed.
- Inside one window but possibly across a mid-cycle change (leads, not
  checked; not crossings of the generation table, so not changed here):
  - Cherokee XJ dash bezel and door panels 1984–2001 (the 1997 interior
    redesign);
  - Tacoma 1st gen climate unit 1995–2004 (the 2001 refresh);
  - Xterra 2nd gen console body across the 2009 update.

## 26. Next measured block (2026-11-17, owner via hub: "I want everything large done. More breadth, data, parts compatibility.")

Order from `ops/parts.md` "Next" item 2. Measured on the 2026-11-17 scan
(336,279 cars, 12,478 distinct year/make/model) with the code before §26:
generic-only 13,880 (4.1%), no entry 12,381 (3.7%).

| Order | Model | Generic-only cars before |
|---|---|---|
| 1 | Volvo S40 2000–11 | 264 |
| 2 | Saturn SL / SL1 / SL2 1991–2002 (plus 171 S-Series, SC and SW listings with no entry) | 276 |
| 3 | Chevrolet Trax 2015–22 | 267 |
| 4 | Chevrolet Sonic 2012 | 281 |
| 5 | Ford Freestar 2004–07 | 253 |
| 6 | Ford Freestyle 2005–07 | 259 |
| 7 | Mitsubishi Mirage and Mirage G4 | 250 |
| 8 | Chevrolet Venture 1997–2005 | 224 |

**Basis rule for this block (stricter than §13–22).** The hub's brief:
a row needs a stated basis, and "probably the same" is not one.
- **Mechanical rows (fuel pump module, A/C compressor) need a catalog part
  number that lists the window.** The numbers come from the carmaker
  catalog records the interchange crawl already holds: branch `oem-raw`
  (read at 57e8b5b9, 2026-11-15), files `raw/www.gmpartsgiant.com.jsonl`,
  `raw/www.fordpartsgiant.com.jsonl`, `raw/www.volvopartsgiant.com.jsonl`,
  `raw/www.mitsubishipartsgiant.com.jsonl`. Each record carries the
  catalog's own fitment lines and a `retrieved` date (2026-11-05 to
  2026-11-10 for everything cited here). No catalog site was contacted for
  this block; the records were read from the branch.
- **A window is only the years a cited number lists.** The crawl was seeded
  one model year per model, so a year with no number is "not in the data",
  not "does not fit". Such years get no row and are listed as left out.
- **"match part #"** is in the row name where two or more numbers cover the
  same window (a drive, engine or equipment split the listing cannot see).
- **Standard or option:** a row is plain only where a fetched source lists
  the item as standard equipment for those years; otherwise `option`.
- **No radiator-fan rows.** §13–22 added the fan row on the layout alone
  ("every car, FWD transverse"). No source at hand names a fan assembly
  with its years (the crawl has no fan category), so the row is left out
  for every model here. See "For the hub" in §26.9.
- **Bands and pull costs** are the audited templates unchanged (§1, §13:
  `_GAP_MECH`, `_SUNROOF`, the AWD rear-unit rows, the Uplander
  sliding-door motor, the Accent/Rio/Focus hatch tail-light row). Nothing
  was priced from a web page; no eBay data was read.

**Other sources.** WP = Wikipedia raw wikitext; CG = Consumer Guide used
reviews (consumerguide.com/used/…); EPA = fueleconomy.gov model menus. All
read directly on 2026-11-17 (quotes are from the page text, not a summary).
Not used: cars.com (returned 403 to this session; not worked around) and
RockAuto (its robots.txt disallows ClaudeBot; not read).

**New mechanism: `PART_NUMBER_BREAKS`.** A cited catalog-number change cuts
one named row at that model year, the way `FACELIFT_BREAKS` cuts the
appearance rows. Narrowing only. One entry so far (the S40 mirrors).

### 26.1 Volvo S40 2000–2004, 2004.5–2011

Basis: WP Volvo_S40; consumerguide.com/used/2000-04-volvo-s40v40 and
/used/2005-11-volvo-s40v50; EPA menus 1999–2012; Volvo catalog records
(oem-raw `raw/www.volvopartsgiant.com.jsonl`, retrieved 2026-11-05 and
2026-11-10).
- **Generations, and why 2004 stands alone.** US sales began with the 2000
  model year (WP; EPA lists "S40 FWD" 2000–2011). The second generation
  went "on sale part way through the 2004 model year, it is sometimes known
  as the 2004.5 Volvo S40" (WP). The catalog agrees: first-generation
  numbers list "2000-2004 Volvo S40 | Base, LSE | 4 Cyl 1.9 L" and
  second-generation numbers "2004-2011 Volvo S40 | 2.4i, T5 … | 5 Cyl".
  A "2004 S40" listing can be either car, so
  `GENERATION_BREAKS["volvo s40"] = [2004, 2005]`: 2004 is its own window
  and gets no new rows (20 cars).
- **Facelifts added to `FACELIFT_BREAKS`:**
  - 2001: "got a thorough makeover, including freshened styling …
    subtly reshaped the fenders, reworked the front bumper with an
    integrated spoiler" (CG); "slightly different front wings and front
    bumper, and larger front indicators" (WP, Phase II). Volvo sedan tail
    lamps 30621883/4 list 2001–2004.
  - 2008: "Both the S40 and V50 received revised exterior and interior
    styling" (CG); "refreshed for April 2007" (WP). Volvo numbers: grille
    8620116 and tail-lamp lens 30698347 are noted "2004-07"; headlamps
    31265706/7 (halogen) and 31214756/7 (bi-xenon) are noted "2008-11".
- **Mirrors (`PART_NUMBER_BREAKS` 2007):** Volvo mirror assemblies
  30744586/9 list 2004–2006; 31278733/9 are noted "2007-11". The existing
  mirror row is now cut at 2007.
- **A/C:** standard ("air conditioning" in the base 2.4i list every year
  2005–11, CG).
- **AWD:** T5 only, 2005–2010 ("added wagon and all-wheel-drive variants
  for 2005"; "The 2011 Volvo S40 and V50 lineups deleted their
  manual-transmission and all-wheel-drive models", CG; EPA "S40 AWD"
  2005–2010; "the AWD system bought from Haldex Traction", WP).
- **Sunroof:** in option packages 2005–08 and 2010–11; "a sunroof were now
  standard" for 2009, and "power sunroof" is in the 2009 base list (CG).

| Row | Years | Gate | Basis |
|---|---|---|---|
| A/C compressor | 2005–11 | — | Volvo 36050586 lists 2004–2011 S40, every trim. Standard (CG). |
| Fuel pump module (match part #) | 2005–11 | — | Volvo 31261425 (noted 2WD, 2004–2010), 8629907 (4WD, 2004–2006), 30792729 (2007–2011), 30724566 and 30792778 (2005–2006). Several numbers, hence "match part #". |
| AWD rear differential / coupling | 2005–10 | drive: awd/4wd | CG, EPA, WP above. Same band as the Tucson/Juke/Encore rows. |
| Sunroof | 2005–08, 2010–11 | option | CG option packages. |
| Sunroof | 2009 | — | Standard in the 2009 base list (CG). |

Left out, no stated basis:
- First generation (2000–03) pump and compressor: no number in the data.
  A/C was standard ("air conditioning w/automatic climate control", CG
  2000–04 base lists), but a window needs a number in this block. 39 cars
  stay generic-only, with their lamp windows now cut at 2001.
- The 2004 cars (20): both generations, see above.
- First-generation sunroof (an option every year per CG, but the window
  crosses the 2001 makeover with no number).
- 2003 "egg crate" grille (WP; Volvo grille 30652182 lists 2003–2004):
  grille only, so not a cut (single-component rule, §23.3).
- T5 turbo parts, R-Design trim parts (not researched).

Result (same inventory): generic-only 13,880 (4.1%) → 13,675. S40
264 → 59 (39 first generation, 20 from 2004).

### 26.2 Saturn S-Series 1991–2002 (SL, SC, SW)

Basis: WP Saturn_S-Series; GM catalog records (oem-raw
`raw/www.gmpartsgiant.com.jsonl`, retrieved 2026-11-05 and 2026-11-06).
- **Generations** ("marketed in three generations … The model changes took
  place for the 1997 and 2000 model years", WP; per body from the WP
  infoboxes and text):
  - sedan (SL, SL1, SL2): 1991–95, 1996–99 ("a completely redesigned
    exterior"), 2000–02 ("new body panels from the belt-line down");
  - wagon (SW1, SW2): 1993–95, 1996–99, 2000–01;
  - coupe (SC, SC1, SC2): 1991–96, 1997–2000, 2001–02 ("redesigned fascias
    front and rear, as well as new headlamps and tail lamps for the 2001
    model year").
  New `GENERATION_BREAKS`: "saturn sl" [1996, 2000], "saturn sw"
  [1996, 2000], "saturn sc" [1997, 2001]. GM lamp and mirror numbers agree
  for the sedan: mirrors 21096065 list 1991–1995 and 21170588/9 1996–2002;
  headlamps 21111169/70 list 1996–1999 and 21112455/6 2000–2002. The
  existing SL lamp rows are now bounded by generation.
- **Fuel pump:** GM 21015330 lists 1991–1996 (SC 1991–92; SC1, SC2, SW1,
  SW2 1993–96; SL, SL1, SL2 1991–96); 21015072 lists 1997 for every body;
  21015152 lists 1998–2002 (SW1 to 1999, SW2 to 2001). One number per
  window, so the standard row name. The number windows do not follow the
  body generations; the rows are cut at both.
- **Power windows and mirrors were options:** "Some factory options such as
  power windows, power locks, or cruise control were not available on the
  SL"; the SL1 "could be optioned with power windows, power locks, power
  mirror" (WP). The window-regulator, master-switch and power-mirror rows
  on these entries are now `option` ("if equipped"). This changes existing
  rows on 276 SL cars from confirmed to "if equipped".

**Routing: 171 listings had no entry.** "Saturn S-Series" (51), "SC",
"SC1", "SC2" (76) and "SW", "SW1", "SW2" (44) matched nothing. They now
have entries `saturn s-series` (1991–2002), `saturn sc` (1991–2002) and
`saturn sw` (1993–2001) with the pump rows above and the consensus
evergreens. No lamp or mirror rows: they differ by body and no row-level
basis was checked. The bare "S-Series" spelling does not say the body, so
its rows are cut at every sedan and coupe break.

| Row | Years (by GM number, then by generation) | Gate | Basis |
|---|---|---|---|
| Fuel pump module | 1991–96, 1997, 1998–2002 | — | GM 21015330, 21015072, 21015152 (all bodies). |
| Window regulator, master switch, power mirrors (existing rows) | all | option | WP: power windows and mirrors were options. |

Left out, no stated basis: A/C compressor ("air conditioning … available
on the option sheet", WP, and no compressor number in the data); sunroof
("A rear spoiler and a sunroof were available options" on the 2000–02
sedan, WP, but no number); lamp rows for the coupe and wagon; the SC2's
pop-up headlamps (1991–96).

Result (same inventory): generic-only 13,675 → 13,399 (SL/SL1/SL2
276 → 0); no entry 12,381 → 12,210 (the 171 listings).

### 26.3 Chevrolet Trax 2015–2022

Basis: WP Chevrolet_Trax; consumerguide.com/used/2015-chevrolet-trax; EPA
menus 2011–2023; GM catalog records (oem-raw, retrieved 2026-11-05 and
2026-11-09).
- **Years:** "released in the United States for the 2015 model year";
  "discontinued the first-generation Trax … following the 2022 model year
  in North America" (WP). EPA lists Trax 2015–2022. The 2024+ Trax is a
  different, larger vehicle and has no entry.
- **Facelift 2017 (added to `FACELIFT_BREAKS`):** "new halogen projector
  headlights, LED daytime running lights, dual taillights, and a new grille
  design" (WP). GM numbers agree for the front: headlamps 42435939/40,
  hood 42599227, fenders 95210618/9 and the grilles all list 2015–2016.
  The bulb tail lamp 42599449/55 lists 2015–2022, so the tail-light cut is
  narrower than that number needs (conservative).
- **A/C:** standard ("Trax is well equipped with automatic transmission,
  air conditioning, power windows and mirrors", CG).
- **AWD:** "Front-wheel drive and all-wheel drive were available" (CG);
  EPA "Trax AWD" every year 2015–2022.
- **Engine:** the 1.4 turbo was the only US engine (CG); the catalog's
  1.8L numbers are other markets'.

| Row | Years | Gate | Basis |
|---|---|---|---|
| Fuel pump module (match part #) | 2015–22 | — | GM module kits 13516849 and 13516865 both list 2015–2022, 1.4L, LS/LT/LTZ. The catalog does not say what separates them, hence "match part #". |
| A/C compressor | 2015–21 | — | GM kit 42783843 lists 2015–2021, 1.4L. No number in the data for 2022, so the row ends at 2021. Standard (CG). |
| AWD rear differential / coupling | 2015–22 | drive: awd/4wd | CG and EPA. Same row and band as the Encore, its platform twin (§22.2). |

Left out, no stated basis: sunroof (no source read lists it); 2022 A/C
compressor; mirrors by trim (several numbers per year, no clean window).

Result (same inventory): generic-only 13,399 → 13,132. Trax 267 → 0.

### 26.4 Chevrolet Sonic 2012–2020

Basis: WP Chevrolet_Aveo (T300 section); consumerguide.com/used/2012-15-chevrolet-sonic;
EPA menus 2011–2023; GM catalog records (oem-raw, retrieved 2026-11-05).
- **Why 2012 only:** the entry had a headlight row and, from 2013, the
  MyLink row, so the 281 cars from 2012 were generic-only.
- **Years:** EPA lists Sonic 2012–2020; "Chevrolet discontinued the Sonic
  after the 2020 model year in the United States" (WP).
- **Facelift 2017 (added to `FACELIFT_BREAKS`):** "The facelift brought a
  restyled front fascia, new LED tail lights" (WP). GM headlamps
  42390433/4 and all four tail lamps list 2012–2016. The existing
  headlight row is now cut at 2017.
- **A/C:** standard on the LS for 2012–15 ("air conditioning" in the LS
  list, CG). 2016–20 is outside the CG page, so those years are `option`.
- **Bodies:** sedan and hatchback; the tail lamps are separate GM numbers.
- **Sunroof:** "Power sunroof" in the option tables 2012–15 (CG).

| Row | Years | Gate | Basis |
|---|---|---|---|
| Fuel pump module | 2012–16 | — | GM kit 13507609 lists 2012–2016, 1.4L and 1.8L, sedan and hatchback. |
| A/C compressor (match part #) | 2013–15 | — | GM kits 42783843 (1.4L, 2013–2020) and 42783863 (1.8L, 2013–2018): two numbers by engine. Standard (CG). |
| A/C compressor (match part #) | 2016–20 | option | Same numbers; standard fitment not confirmed for these years. |
| Sedan tail lights | 2012–16 | body: sedan | GM 42407872/3, sedan trims only. `_TAILS` band. |
| Hatchback tail lights | 2012–16 | body: hatchback | GM 42407868/9, hatchback trims only. Same band as the Accent/Rio/Focus hatch rows. |
| Sunroof | 2012–15 | option | CG. |

Left out, no stated basis: a 2012 A/C compressor (neither number lists
2012); fuel pump for 2017–20 (13507609 stops at 2016; 13592113 lists
2013–2018 for another 1.8L option code only); 2017–20 tail lamps; mirrors
(numbers at hand list 2013–2014 only); RS and turbo parts.
**Suggestion, not done:** the Sonic entry is not in the consensus-evergreen
list, so its 1,281 cars show 2 to 8 rows. Adding it would put "fits
2012–2020" on rows such as the gauge cluster with no source for that span.

Result (same inventory): generic-only 13,132 → 12,851. Sonic 2012:
281 → 0. The 999 cars from 2013–20 gain the rows above for their years.

### 26.5 Ford Freestar 2004–2007

Basis: consumerguide.com/used/2004-07-ford-freestar; WP Ford_Windstar
("Third generation (Ford Freestar; 2004–2007)"); EPA menus 2003–2008; Ford
catalog records (oem-raw `raw/www.fordpartsgiant.com.jsonl`, retrieved
2026-11-05 and 2026-11-06).
- **One generation, no facelift:** "virtually unchanged for 2005", "little
  changed" for 2006, "carries over unchanged during its last year" (CG).
  The Ford grille numbers list 2004–2007.
- **Drive:** "All-wheel drive was not offered" (CG; EPA lists FWD only).
- **A/C:** "front air conditioning" in the base list every year (CG).
- **Power sliding doors:** "Power operation was available for the sliding
  side doors"; standard on the Limited (CG).

| Row | Years | Gate | Basis |
|---|---|---|---|
| A/C compressor | 2004–07 | — | Ford 4F2Z-19703-AB (and the loaded assembly 4F2Z-19V703-AA) list 2004–2007, 3.9L and 4.2L. Standard (CG). |
| Fuel pump module | 2004–05 | — | Ford 3F2Z-9H307-AB lists 2004–2005. Its replacement 3F2Z-9H307-A is named, but its years are not in the data. |
| Power sliding door motor | 2004–07 | option | CG. Same conservative band as the Uplander/Windstar rows (§20.3). |

Left out, no stated basis: fuel pump 2006–07; rear A/C parts (no audited
band); the Mercury Monterey twin (no entry; not researched).

Result (same inventory): generic-only 12,851 → 12,598. Freestar 253 → 0.

### 26.6 Ford Freestyle 2005–2007

Basis: WP Ford_Freestyle; consumerguide.com/used/2005-07-ford-freestyle;
EPA menus 2003–2008; Ford catalog records (oem-raw, retrieved 2026-11-05
and 2026-11-06).
- **One generation, no facelift:** the 2006 change was "the availability of
  a navigation system" and 2007 made side airbags standard (CG). The 2008
  "mid-cycle revision" was sold as the Taurus X (WP), outside this entry.
  Ford headlamp 5F9Z-13008-A and grille 5F9Z-8200-AAA list 2005–2007.
- **A/C:** "front air conditioning" in the SE list every year (CG).
- **AWD:** "each with front-wheel drive or optional all-wheel drive" (CG);
  EPA "Freestyle AWD" 2005–2007; "the Haldex Traction-equipped all-wheel
  drive model" (WP).
- **Sunroof:** "Power sunroof" in the option tables 2005–07 (CG).

| Row | Years | Gate | Basis |
|---|---|---|---|
| A/C compressor | 2005–07 | — | Ford 5F9Z-19V703-DA lists 2005–2007. Standard (CG). |
| Fuel pump module | 2005 | — | Ford 5F9Z-9H307-AA lists 2005 only. Its replacement 6F9Z-9H307-A is named, but its years are not in the data. |
| AWD rear differential / transfer unit | 2005–07 | drive: awd/4wd | CG, EPA, WP. Same row and band as the Five Hundred, its platform twin (§19.6). |
| Sunroof | 2005–07 | option | CG. |

Left out, no stated basis: fuel pump 2006–07; the CVT (transmission);
third-row seat.

Result (same inventory): generic-only 12,598 → 12,339. Freestyle 259 → 0.

### 26.7 Mitsubishi Mirage 1997–2002, 2014–2024, and the Mirage G4

Basis: WP Mitsubishi_Mirage; consumerguide.com/used/1997-02-mitsubishi-mirage
and /used/2014-mitsubishi-mirage; EPA menus 1996–2004 and 2012–2025;
Mitsubishi catalog records (oem-raw
`raw/www.mitsubishipartsgiant.com.jsonl`, retrieved 2026-11-05 and
2026-11-10).

**Fix: the entry ran 1997–2024 as one window.** Every row said "fits
1997–2024", across two unrelated cars and across years with no US Mirage.
- EPA lists Mirage 1996–2002, nothing 2003–2013, Mirage 2014–2015, nothing
  for 2016, then Mirage and Mirage G4 2017–2024. "There was no 2016 model
  year in the North American market" (WP); "The last time Mitsubishi sold
  a car with the Mirage name in the U.S. was in 2002" (CG).
- Now three entries: `mirage` (1997–2002 sedan and coupe), `mirage
  2014-2024` (the hatchback) and `mirage g4` (the sedan, 2017–2024: "For
  the US market, the Mirage G4 sedan was available from spring 2016 as a
  2017 model", WP). `GENERATION_BREAKS["mirage"] = [2017]` cuts every
  hatchback row at the MY2016 gap, and the §25 clamp removes 2016.
- A Mirage listing dated 2003–2013 or 2016 now gets no card (none on the
  lots today).
- The G4's tail lamps are its own (Mitsubishi 8330B069/70, noted "Sedan",
  2017–2020; hatchback 8330A783/4, 2014–2015), which is why it has its own
  entry and lamp rows.

**Facelifts added to `FACELIFT_BREAKS`:**
- 2017 (hatchback): "a new front end design, projector headlights with LED
  daytime running lights, and LED tail lights" (WP). Already a cut through
  the 2016 gap.
- 2021 (hatchback and G4): "The second facelift of the Mirage was launched
  in November 2019, with new front end styling" (WP, global launch date).
  The US year comes from the catalog: G4 bumper cover 6400H293 and the
  headlamps 8301D117/8 are noted "2017-20".

| Row | Years | Gate | Basis |
|---|---|---|---|
| Fuel pump module (hatchback) | 2014–15, 2017–24 | — | Mitsubishi 17030W000P lists "2017-2024, 2014-2015 Mitsubishi Mirage". |
| Fuel pump module (G4) | 2017–24 | — | Same number lists the G4 2017–2024. |
| A/C compressor (hatchback) | 2014 | — | Mitsubishi 7813A524 (7813A531 is the same unit without clutch) lists 2014–2015 and 2017–2019. "automatic climate control" on the base DE (CG 2014). |
| A/C compressor (hatchback) | 2015, 2017–19 | option | Same number; CG covers 2014 only, so standard fitment is not confirmed. |
| A/C compressor (G4) | 2017–19 | option | Same number lists the G4 2017–2019. |
| Headlights, mirrors, tail lights (G4 and 2014+ hatchback entries) | by entry | — | The breadth-pass lamp rows (§11 bands) carried onto the new entries, as before the split. |

Left out, no stated basis:
- 1997–2002 Mirage (56 cars): no number in the data for pump or
  compressor. A/C was optional on base cars (CG option tables).
- 1999: "Minor revisions to the rear end" (CG), "a minor facelift" (WP):
  rear end only, so not a cut (single-component rule).
- A/C compressor 2020–24 (no number lists those years); sunroof (none
  offered in the sources read); HID headlamps (8301C965/6, an option).
- Note: the halogen headlamp 8301C693/4 lists 2014–15 and 2017–20, so the
  2017 cut is narrower than that number needs. The gap forces it anyway.

Result (same inventory): generic-only 12,339 → 12,145. Mirage and G4
250 → 56 (all 1997–2002).

### 26.8 Chevrolet Venture 1997–2005

Basis: WP Chevrolet_Venture; consumerguide.com/used/1997-05-chevrolet-venture;
GM catalog records (oem-raw, retrieved 2026-11-05, 2026-11-06, 2026-11-09).
- **One generation, 1997–2005** (WP; replaced by the Uplander).
- **Facelift 2001 (added to `FACELIFT_BREAKS`):** "The exterior was
  refreshed in 2001"; "2001: The front fascia and steering wheel were
  redesigned" (WP). GM front fascia 88895114/5 and grille 10310159 list
  2001–2005. The tail lamps 19206745/6 and mirrors 15935752/3 list
  1997–2005, so the tail-light cut is narrower than that number needs
  (conservative).
- **A/C:** "front air conditioning" in the base (Cargo/Value/Plus) lists
  2000–2005 (CG). CG's equipment lists start at 2000, so 1997–99 are
  `option`.
- **AWD:** "Optional all-wheel drive" for 2002; "Venture loses its
  regular-length and all-wheel-drive models for a shortened 2005 season"
  (CG); "GM's Versatrak all-wheel-drive system (on long-wheelbase models
  only) was introduced" in 2002 (WP).
- **Power sliding door:** "GM's exclusive power sliding passenger-side
  door was optional" from 1997; driver side from 2001 (CG).

| Row | Years | Gate | Basis |
|---|---|---|---|
| A/C compressor | 1997–99 | option | GM 89018902 lists 1997–2000. Standard not confirmed before 2000. |
| A/C compressor | 2000 | — | Same number. Standard (CG 2000 lists). |
| A/C compressor (match part #) | 2001–05 | — | GM 19130448 (option C69, rear A/C) and 19258827 (without) both list 2001–2005. Standard (CG). |
| Fuel pump module | 1998–2000 | — | GM 19180118 lists 1998–2000. |
| Fuel pump module | 2004–05 | — | GM 19180125 lists 2004–2005. |
| Power sliding door motor | 1997–2005 | option | CG. Same conservative band as the Uplander row (§20.3), its successor. |
| AWD rear differential / transfer unit | 2002–04 | drive: awd/4wd | CG, WP. Same row and band as the Uplander's Versatrak row (§20.3). |

Left out, no stated basis: fuel pump for 1997 and 2001–03 (no number in the
data); rear A/C parts (no audited band); the Oldsmobile Silhouette and
Pontiac Trans Sport/Montana twins (the pump and compressor records were not
checked for them). CG's 1997 trouble note names "the engine cooling fan",
but gives no part or years, so no fan row.

Result (same inventory): generic-only 12,145 → 11,921. Venture 224 → 0.

### 26.9 Block totals

Same 336,279-car inventory, code before §26 (origin/main 56f108c5) vs
after: generic-only **13,880 (4.1%) → 11,921 (3.5%)**, so 1,959 cars moved
to rows with a part-number basis. No entry **12,381 (3.7%) → 12,210
(3.6%)**: the 171 Saturn S-Series, SC and SW listings.
- **New `GENERATION_BREAKS`:** volvo s40 2004/2005; saturn sl 1996/2000;
  saturn sc 1997/2001; saturn sw 1996/2000; saturn s-series (all four);
  mirage 2017 (the MY2016 gap).
- **New `FACELIFT_BREAKS`:** volvo s40 2001/2008; trax 2017; sonic 2017;
  mirage 2017/2021; mirage g4 2021; venture 2001.
- **New `PART_NUMBER_BREAKS`:** volvo s40 side mirrors 2007.
- **New entries:** saturn sc, saturn sw, saturn s-series, mirage
  2014-2024, mirage g4. The `mirage` entry now ends at 2002.
- **Per-car comparison** (every distinct year/make/model, seven decodes:
  none, sedan FWD, coupe, hatch, SUV AWD, pickup 4WD, minivan RWD): 145
  combinations changed, 3,244 cars, all in the models above. No car lost a
  row. Outside these models nothing changed.
  - Changed on existing rows: "fits" windows narrowed (S40, Saturn SL,
    Trax, Sonic, Venture, Mirage); the Mirage G4 card is now titled
    "Mitsubishi Mirage G4"; Saturn SL window-regulator, master-switch and
    power-mirror rows went from confirmed to "if equipped" (§26.2).
- **Tests:** every `scraper/test_*.py` passes (29 files). New §26 checks in
  `test_parts_gaps.py`; one §22.10 check now names the three canonical
  hybrid-gate rows because the gate set also holds the "match part #" A/C
  name.

Leftovers in these models: S40 2000–04 (59), Mirage 1997–2002 (56).

**Not done (item 2 remainder): Fiat 500L, Fiat 500X, Buick Encore GX.**
They keep their evergreen-only entries (97 cars). The catalog data has no
pump, compressor or lamp record for any of them (no Fiat records in the
Mopar file; for the Encore GX the GM file holds only a hood bumper and two
window-switch numbers), so by this block's rule there is no row to add.

**For the hub.**
1. **Radiator-fan rows.** §13–22 added "Radiator Fan Assembly" to FWD
   transverse models on the layout alone. This block left it out for all
   eight models because no source names the part with its years. If the
   earlier convention is acceptable, it is one row per model
   (`_GAP_FAN`); if not, the fan rows on 64 existing entries have the same gap.
   Recommendation: add a cooling-fan category to the catalog crawl and
   settle it from part numbers.
2. **The catalog records can audit the older blocks.** They showed here
   that same-generation windows are sometimes too wide (Venture A/C
   changed at 2001; Saturn pump at 1997 and 1998; S40 mirrors at 2007).
   The §13–22 mechanical rows were windowed by generation without numbers.
   Recommendation: a pass that compares each existing pump/compressor row
   with the numbers on `oem-raw` and narrows where they disagree.
3. **Years with no number** (Freestyle and Freestar pump 2006–07, Venture
   pump 1997 and 2001–03, Trax A/C 2022, Sonic pump 2017–20, first-gen S40,
   1997–2002 Mirage) would close with a crawl seeded on those years. That
   is the interchange workstream's crawl; nothing was fetched here.

## 27. Nissan Xterra: a longer, sourced list (2026-11-17, `ops/parts.md` note of 2026-11-12)

**Why.** The 2026-11-12 note: "the Xterra parts list is thin" (five rows on
the first generation, six on the second). §25.1 fixed the windows; this
adds rows. 1,088 Xterras are on the lots (2026-11-17 scan).

**Rule.** As §26: a row needs a Nissan catalog number that lists its
window, "match part #" where several numbers share it, no radiator-fan
row. Source: the interchange crawl's records on branch `oem-raw`
(`raw/www.nissanpartsdeal.com.jsonl`, 344 Xterra records, retrieved
2026-11-05 to 2026-11-14; read from the branch, no site contacted).
Equipment and facelift facts: WP Nissan_Xterra;
consumerguide.com/used/2000-04-nissan-xterra and
/used/2005-14-nissan-xterra (read 2026-11-17).

**A caution on this catalog's year labels.** Parts that WP and CG date to
the 2002 front end (hood F5100-7Z830, front fascia F2022-7Z825, grilles
62310-7Z800/-7Z840, headlamps 26010-7Z825/6) are listed "2001-2004", and
parts WP dates to the 2009 facelift "(July 2008 production)" are listed
from 2008 (grille 62310-ZL00A, front fascia FBM22-ZL0MA). The catalog seems
to label by production date, one year ahead of the model year at a
mid-year change. Where it matters (the headlamps) the rows follow WP and CG
for the year and say "match part #".

**Facts used.**
- Generations 2000–04 and 2005–15 (`GENERATION_BREAKS["xterra"] = [2005]`,
  §25.1).
- 2002 front end: "revised front-end styling with rounded headlights and
  raised hood" (WP); "All ’02 Xterras had a 'power-bulge' hood and a
  revised dashboard" (CG).
- A/C: "Standard features on all models included antilock brakes, air
  conditioning" (CG 2000–04); "air conditioning" in the base S and X lists
  every year 2005–14 (CG).
- Power windows: first generation, SE equipment and an XE package ("SE
  adds: … power mirrors, power windows", CG). Second generation: not on the
  base S for 2005 or the base X for 2006–07 ("Off-Road adds: … power
  windows"; "S adds: … power windows"); in the base X list from the 2008
  lists on (CG).
- Rockford Fosgate: "For 2003 … a 6-speaker 300W Rockford Fosgate AM/FM/CD
  audio system with an 8-inch subwoofer" on SE models (WP); in the SE list
  and an XE V6 package for 2003 and 2004 (CG).

| Row | Years | Gate | Basis (Nissan numbers and what they list) |
|---|---|---|---|
| Fuel pump module | 2000–04 | — | 17042-4S400: 2000–2004, SE and XE. One number. |
| A/C compressor (match part #) | 2000–04 | — | By engine: 92600-7B410 (VG33E, 2000–2004), -8B401 (KA24DE, 2000–2004), -5S700 (VG33ER, 2001–2004), -4S100 (VG33E, 2000–2001). Standard (CG). |
| Side mirrors (pair, match part #) | 2000–04 | — | 96301/96302-3S500, -3S510, -ZD000, -S3800, -3B300: all 2000–2004, by trim and engine. Soul/Compass mirror band; the row does not claim power mirrors. |
| Window regulator + motor (front) | 2000–04 | option | Motors 80730/80731-7B400: 2000–2004. Power windows were not standard (CG). |
| Power window master switch | 2000–04 | option | 25401-9E000: 2000–2004. Same. |
| Headlights (pair, clear, match part #) | 2000–01, 2002–04 | — | 26010/26060-7B425 (listed 2000–2002) before the 2002 front end; 26010/26060-7Z825 (XE) and -7Z826 (SE) (listed 2001–2004) after. Years per WP and CG; see the caution above. Breadth-pass headlight band. |
| Rockford Fosgate amp + subwoofer | 2003–04 | option | WP and CG above. Same band and cost as the Shaker / Nakamichi rows (§20.5, §21.7). |
| Fuel pump module (match part #) | 2005–15 | — | 17040-ZZ00A: 2005–2015; also -EA000 (2005–2008) and -ZS00A (2007–2010). |
| A/C compressor (match part #) | 2005–15 | — | 92600-EA31A: 2005–2015; also -EA300 (2005–2007) and -EA30C (2007–2015). Standard (CG). |
| Side mirrors (pair, match part #) | 2005–15 | — | 96301/96302-9BC9A and -9BC9B: 2005–2015; -EA000/-EA005 (2005–2013) and -EA18E (SE, 2008–2011) by trim. |
| Headlights (pair, clear, match part #) | 2007–15 | — | 26010/26060-EA000 (SE, Off-Road): 2007–2015; -ZL00A (S, X): 2008–2015. Nothing in the data lists 2005–06, so those years have no headlight row. |
| Window regulator + motor (front) | 2005–07 | option | Motors 80730/80731-EA005: 2005–2015. Not standard on the base trim before 2008 (CG). |
| Window regulator + motor (front) | 2008–15 | — | Same numbers. Standard (CG). |
| Power window master switch | 2006–07 | option | 25401-ZP70A: 2006–2015. |
| Power window master switch | 2008–15 | — | Same number. |

Bands and pull costs are the audited templates (`_GAP_MECH`, the consensus
evergreen window rows, the breadth-pass headlight row, the Soul mirror
row). The ranking value of every Xterra is unchanged (the new rows sit
below the roof rack).

**Left out, with the reason:**
- **Alternator, starter, throttle body.** The numbers change inside each
  generation at different years by engine, and no one number spans a
  window (alternator 23100-3S500 2000–02 / -9Z000 2001–04 for the 2.4,
  -4S100 2000–03 / -1Z600 2002–04 for the V6; second generation -EA201,
  -EA20B, -ZH00A, -ZH00B, -ZH00C in steps from 2005 to 2013; throttle body
  16119-7S001 2005–10 / -7S00A 2009–13). The app's interchange finder
  already carries the verified alternator groups for these trucks.
- **Climate panel, gauge cluster.** Both changed with the 2002 dashboard
  (WP) and again later ("revised HVAC controls" for 2014, CG); 19 and 96
  numbers by trim and year, with no clean window.
- **2005–06 headlights, 2005 master switch:** no number in the data.
- **Radiator fan:** no source names one.
- **Liftgate, hood, bumpers, fenders:** numbers exist (e.g. liftgate
  K0100-EA031, 2005–2015) but there is no audited band for these on this
  truck; not added.
- **Second-generation Rockford Fosgate:** CG names only the radio
  ("Rockford Fosgate AM/FM radio w/in-dash 6-disc CD/MP3 changer"); no
  source read names an amplifier or subwoofer, so no row.
- **`FACELIFT_BREAKS` for the Xterra: not added.** A 2009 cut would split
  the tail-light row, and Nissan 26550/26555-EA025 lists 2005–2015 (§25.1).
  The headlight rows carry their own windows instead.

**Owner-thread leads (2026-11-12): status.**
- Now sourced and added: window regulators (front), with the switch.
- Still no basis or no audited band: roof gear basket and lid, IPDM, rear
  seat latch, roof lights and covers, ECM, door lock actuators, cam/crank
  sensors, evap canister, stalks, sun visors, rear door latches, rear
  cupholder, first-aid kit. Ignition coils stay excluded by rule.

**Checks** (2026-11-17 inventory, 336,279 cars; code before §27 vs after,
seven decodes): only the 16 Xterra year/make/model combinations changed
(1,088 cars); no row lost, no existing row's band, gate or window changed.
Coverage counts are unchanged (the Xterra was already model-specific):
generic-only 11,921, no entry 12,210. `test_parts_gaps.py`: the §25.1
exact-row check now expects the §27 rows as well; new §27 checks.

## 28. Audit of the §13–22 pump and A/C windows against catalog numbers (2026-11-18, hub brief; §26.9 item 2)

**Why.** §13–22 windowed the fuel pump and A/C compressor rows by
generation, with no part number. The app reads a row's "fits" window as
"a donor from any of these years fits", so a window that crosses a
part-number change tells a visitor a part fits when it may not (§14). §26
showed such changes inside generations (Venture A/C 2001, Saturn pump
1997/1998). This pass checks every §13–22 pump and A/C row.

**Source.** The interchange crawl's carmaker catalog records, branch
`oem-raw` at 57e8b5b9, read from git (no catalog site was contacted):
`raw/<site>.jsonl` for gmpartsgiant, fordpartsgiant, toyotapartsnow,
lexuspartsnow, hyundaipartsdeal, kiapartsnow, subarupartsdeal,
mitsubishipartsgiant, mazdapartsnow, vwpartsgiant, jeeppartsdeal,
moparpartsgiant, nissanpartsdeal, infinitipartsdeal (categories
`fuel-pump-module` and `ac-compressor`; every number cited here was
retrieved 2026-11-05 or 2026-11-06). A number's years are the years its own
fitment table lists for that make and model. The crawl has no fan, AWD-unit,
transfer-case or door-motor category, so those rows could not be checked.

**Rule used.**
- *Confirmed:* one catalog number lists every year of the window.
- *Cut (corrected):* the window is cut, with `PART_NUMBER_BREAKS`, at a year
  where (a) the numbers change: numbers exist on both sides and none lists
  both; or (b) every number at hand stops inside the window: the years with
  no number keep their own window (their old basis, nothing claimed across
  the cut); or (c) a single year holds both the outgoing and the incoming
  number of one engine (a mid-year change): that year stands alone, like
  the 2004 Volvo S40 (§26.1).
- *Kia, Hyundai, Nissan, Infiniti:* these catalogs often label years by
  production, one year ahead of the model year at a change (§27 caution;
  here, e.g., Sportage SL numbers list "2010–2015" for MY2011–16, and the
  numbers listed from "2016" are the next generation's). Where the labels
  look shifted, both candidate years are cut, so the uncertain year stands
  alone; where a later number's "first year" is the next generation, there
  is no cut.
- *Not changed, listed:* no clean change year (overlapping numbers, engine
  splits), catalog model names that cover two different cars, Mopar
  suffix-only revisions, and numbers of different kinds (bare pump vs
  sender) that disagree.
- Narrowing only. Names, bands, costs, gates and option flags are unchanged.

**Result.** 205 pump and A/C windows on 55 entries checked:
- 91 confirmed (46 by one number; 45 have several numbers in the window,
  by engine, drive or trim, with at least one listing all of it);
- 64 corrected (cut), on 40 entries (table below; the Transit Connect A/C
  line holds two windows);
- 18 mismatched but not clear: not changed (list below);
- 32 with no number in the data: not changed (list below).

### 28.1 Corrected rows

Windows before → after. Numbers and the years they list.

| Entry | Row | Before → after | Evidence |
|---|---|---|---|
| Camry | A/C | 1992–96 → 1992 / 1993–96 | 88320-33030 and -33060 list 1993–1996; nothing lists 1992. |
| LeSabre | A/C | 1992–99 → 1992–95 / 1996–99 | 89018865 lists 1996–1999. |
| LeSabre | pump | 2000–05 → 2000–03 / 2004–05 | Module kits 19369904 (2000–2003), 19369903 (2004–2005). |
| LaCrosse | A/C | 2010–16 → 2010–11 / 2012–16 | 19419917/-15/-18 list 2010–2011; 19419921, 23413999, 84378272 from 2012. |
| LaCrosse | pump | 2005–09 → 2005–06 / 2007 / 2008 / 2009 | 19331943, 19332071 (2005–2006); 3.8L 19370064 (2007–2008) and 23120337/-47 (2008–2009), so 2008 holds both. |
| Soul | A/C | 2010–13 → 2010–11 / 2012–13 | 977012K600/-K650 (1.6L), -K700/-K750 (2.0L) list 2012–2013. |
| Soul | pump | 2014–19 → 2014–16 / 2017–19 | 31110B2500/-01, 31120B2500/-01 list 2014–2016. |
| Focus | A/C (option) | 2000–04 → 2000–02 / 2003–04 | 3S4Z-19V703-AA/-BA (2003–2004), 4S4Z-19V703-AA (2003–2007). |
| Explorer 1991–2001 | A/C (option) | 1991–94 → 1991–92 / 1993–94 | FOTZ19703G lists 1991–1992. |
| Explorer 1991–2001 | pump | 1995–2001 → 1995–99 / 2000–01 | 1L2Z-9H307-GA lists 2000–2001. |
| Compass | A/C (option) | 2007–16 → 2007–08 / 2009 / 2010–16 | 5058228AI and 2AMA8228AA list 2007–2008 (list note "2007-09"); 55111610AB/-AC list from 2009 (note "2010-17"). Both years cut. |
| Rio | A/C | 2012–17 → 2012–15 / 2016–17 | 977011R100 lists 2012–2015. |
| Rio | pump | 2012–17 → 2012–15 / 2016–17 | 311101R500 lists 2012–2015. |
| Century | A/C (option) | 1986–96 → 1986 / 1987–92 / 1993 / 1994–96 | 89018893 (1987–1992); 1135277, 19253613, 89018863, 89018894 (1994–1996). |
| Century | pump | 1986–96 → 1986 / 1987 / 1988–92 / 1993–96 | 25116162 (1987); 25163468, 25116285, 25326793, sender 25093498 (1988/89–1992); sender 19111393 and pump 88962471 (1993–1996). |
| Century | pump | 1997–2005 → 1997–99 / 2000–03 / 2004 / 2005 | 19369955 (2000–2003), 19369965 (2004). |
| Passat | A/C | 2006–11 → 2006–10 / 2011 | 1K0-820-808-F (2006–2010), 1K0-820-859-S (2006–2008). |
| Passat | pump | 2006–11 → 2006–10 / 2011 | 3C8-919-051-A (2006–2010), -B (2006–2008). |
| Lucerne | pump | 2006–11 → 2006–07 / 2008–11 | 19331979, 19370076 list 2006–2007. |
| Regal | A/C | 2011–17 → 2011 / 2012–17 | 19419917 (2011); 23413999 (2012–2016), 84441491 (2014–2017). |
| Regal | pump | 1997–2004 → 1997–99 / 2000–03 / 2004 | 19369955 (2000–2003), 19369965 (2004). |
| Tucson | A/C (option) | 2016–21 → 2016–18 / 2019–21 | 97701-D3200/-D3201/-D3300/-D3301/-D9001 list 2016–2018. |
| Tucson | pump | 2010–15 → 2010–13 / 2014–15 | 31110-2S500/-2S510 "DOHC - MPI" 2009–2013; 31110-2S600, 31111-2W050 "DOHC - GDI" 2014–2015. |
| Sportage | pump | 2011–16 → 2011–13 / 2014 / 2015–16 | 311102S500/-S510, 311103W800/-W810 "2010–2013"; 311102S600, 311103W830, 311112W050, 311113Q500 "2014–2015". Production-year labels: 2014 and 2015 cut. |
| Spectra | A/C (option) | 2005–09 → 2005–06 / 2007–09 | 977012F100/-F110 (2003–2006), 977012F130 (2007–2009). |
| Spectra | pump | 2005–09 → 2005–06 / 2007–09 | 311102F600 lists 2007–2009. |
| Legacy | A/C (option) | 1995–99 → 1995–96 / 1997–99 | 73111AC002 (1997–1999), 73111AC070 (1998–1999). |
| Legacy | pump | 1995–99 → 1995–98 / 1999 | 42021AC072 (1995–1998) and others to 1998; 42021AC200 (1999). |
| Legacy | pump | 2000–04 → 2000–03 / 2004 | 42021AE02A (2000–2003), AE03A (2001–2003); AE05A/06A/07A/08A (2004). |
| Legacy | pump | 2010–14 → 2010–11 / 2012 / 2013–14 | 42021AJ060/070/090 and their -1 revisions (2010–2011); AJ150/160/170 (2012); AJ230/240 (2013–2014). |
| Galant | pump | 1999–2003 → 1999–2001 / 2002–03 | MR508283 (1999–2001), MR990817 (2002–2003). |
| Grand Am | pump | 1999–2005 → 1999 / 2000–05 | Module 19179627 (1999), 88967294 (2000–2005). |
| Sorento | pump | 2003–09 → 2003–05 / 2006 / 2007–09 | 311503E500 (3.3/3.8 Lambda) "2006–2008"; Kia labels Sorento years by production (its "2009" numbers are the next generation), so 2006 and 2007 are cut. |
| Five Hundred | pump | 2005–07 → 2005 / 2006–07 | 5G1Z-9H307-AA lists 2005 (as the Freestyle's, §26.6). |
| Optima | A/C | 2007–10 → 2007 / 2008 / 2009–10 | 977013K125/-K220/-L270 (2006–2008), 977012G270/-3K520 (2008–2010): 2008 holds both. |
| MKZ | pump | 2007–12 → 2007–09 / 2010–12 | 7E5Z-/8E5Z-9H307 (2007–2009), AE5Z-9H307 (2010–2012). |
| MKX | A/C (option) | 2007–15 → 2007 / 2008–10 / 2011–15 | 7T4Z-19703-A (2007), BT4Z-19703-A (2011–2015). |
| MKX | pump | 2007–15 → 2007–10 / 2011–15 | 8T4Z-9H307-A/-B (2007–2010), BT4Z-9H307-C/-D, DT4Z-9H307-A (2011–2015). |
| Malibu | pump | 1997–2003 → 1997 / 1998–99 / 2000–03 | Module 19179627 (1998–1999), 88967294 (2000–2005). |
| Tribute | pump | 2001–06 → 2001–04 / 2005–06 | YFTT-13-35XA (2001–2004), ZZC1-13-35XA (2005–2006). |
| Tribute | pump | 2008–11 → 2008 / 2009–11 | ZZC2-13-35XB, ZZCA-13-35XA list 2008. |
| Uplander | pump | 2005–09 → 2005–07 / 2008–09 | 19153047, 19352897 (2005–2007); 23106136/-37/-38 (2008–2009). |
| Windstar | pump | 1999–2003 → 1999–2000 / 2001–03 | XF2Z-9H307-BA (1999–2000), 1F2Z-9H307-AA (2001–2003). |
| Savana | A/C (option) | 1996–2002 → 1996–99 / 2000–02 | HT6 89019403 (1996–1999), HU6 89019356 (2000–2002). |
| Savana | A/C (option) | 2003–24 → 2003–07 / 2008–09 / 2010–16 / 2017–24 | 19433082/-85, 19130454 (to 2007); 19433083/-84 (2008–2009); 86811107/-09 (2010–2016); 86807272 (2017–2024). |
| Savana | pump | 2003–24 → 2003 / 2004–16 / 2017–24 | 19303373 (2003); 19331938/-39/-46/-49 and others from 2004; nothing lists 2017 on. |
| Mariner | pump | 2005–07 → 2005–06 / 2007 | 5L8Z-9H307-A/-B, 6L8Z-9H307 (2005–2006); 8L8Z-9H307-C (2007–2008). |
| Mariner | pump | 2008–11 → 2008 / 2009–10 / 2011 | 8L8Z-9H307-C/-D/-F/-G (2008); 9L8Z-9H307-A/-B/-C (2009–2010). |
| Spark | A/C | 2013–15 → 2013 / 2014 / 2015 | 42787366 (2013–2014); 94558242 ("use on vehicle built after" a 2014 date) and 95409044 (2014–2015). |
| Sable | A/C (option) | 1992–95 → 1992 / 1993–95 | 5U2Z-19V703-KA lists 1993–1995. |
| Mustang 2005–14 | A/C | 2010–14 → 2010 / 2011–14 | 8R3Z-19703-A, AR3Z-19703-A/-B list 2010; AU2Z-19V703-AE 2007–2010. |
| Mustang 2005–14 | pump | 2005–09 → 2005 / 2006 / 2007–09 | 6R3Z-9H307-AA lists 2006, every engine. |
| Transit Connect | A/C | 2014–18 (option) → 2014–16 / 2017 / 2018; 2019–23 → 2019 / 2020–23 | CV6Z-19703-C/-L (2014–2016); GV6Z-19703-C/-G (2018–2019). |
| Transit Connect | pump | 2014–23 → 2014–18 / 2019–23 | DV6Z-9H307-F lists 2014–2018. |
| Milan | pump | 2006–11 → 2006–07 / 2008–09 / 2010–11 | 2.3L 7E5Z-9H307-S (2006–2007), 8E5Z-9H307-S (2008–2009); 3.0L 6E5Z-9H307-G (2006–2007), 8E5Z-9H307-T (2008–2009); AE5Z-9H307 (2010–2011). |
| Encore | A/C | 2013–22 → 2013–21 / 2022 | 42783843 lists 2013–2021 (as the Trax's, §26.3). |
| Park Avenue | A/C | 1991–96 → 1991–95 / 1996 | 89018865 lists 1996. |
| Park Avenue | pump | 1997–2005 → 1997 / 1998–2003 / 2004–05 | 19369899, 19369904 (1998–2003), 19369903 (2004–2005). |
| Scion xB 2008–15 | A/C | 2008–15 → 2008–12 / 2013–15 | 88310-02520 lists 2008–2012. |
| Sonata | pump | 1999–2005 → 1999–2000 / 2001 / 2002–05 | 31110-38200/-38250/-38260, 31111-38050 "2001–2005"; the NF numbers start "2005" (MY2006), so production labels: 2001 and 2002 cut. |
| Juke | A/C | 2011–17 → 2011–13 / 2014 / 2015–17 | 92600-1KC1A (2011–2012), -1KC3A (2011–2013). Nissan labels: 2014 and 2015 cut. |
| QX60 | A/C | 2013–20 → 2013–16 / 2017 / 2018–20 | 92600-1JA1A (2013–2015), -9NB0A (2014–2016). |
| QX60 | pump | 2013–20 → 2013–17 / 2018 / 2019–20 | 17040-3KA1C (2013–2017); -3KA1A / -3KA1B to 2014 / 2015. |

### 28.2 Mismatched, not changed (not clear)

- **LeSabre pump 1992–99:** the sender changes (19111388 1992; 19179526
  1996–97; 19179430 1997–99) but the bare pump 88962472 lists 1994–99. The
  two kinds disagree.
- **LaCrosse pump 2010–16, Regal pump 2011–17, Park Avenue pump 1991–96,
  Savana pump 1996–2002:** overlapping numbers, no year where they all
  change.
- **Regal A/C 2012–17:** 23413999 (2012–16) and 84441491 (2014–17) overlap
  for the 2.4L.
- **Malibu A/C 1997–2003, Legacy A/C 2000–04, Uplander A/C 2005–09:** engine
  splits. Malibu 2.4L 89018887 (1997–99), 3.1L 89018903 (1999–2003, no 3.1L
  number for 1997–98). Legacy 2.5L changes at 2004 while the H6 73111AE040
  lists 2001–04. Uplander 3.5L 19129938 (2005–06), 3.9L 19257978
  (2006–09): each engine's number covers its own years.
- **Savana pump 2004–16:** the gas modules change at 2009 and 2010, but the
  6.6L diesel numbers (15127556, 19301237 and others) list 2006 or
  2008–2016.
- **Galant pump 2004–12:** only the 3.8L number 1760A177 (2006–09) is in
  the data; no 2.4L number.
- **Mustang pump 2010–14:** AR3Z-9H307-A (4.0/4.6) lists 2010 only, but
  the GT500's AR3Z-9H307-B lists 2010–13. No number for the 2011–14 3.7/5.0.
- **Stratus A/C 2001–06 and pumps 1995–2000 / 2001–06:** the catalog's
  "Dodge Stratus" includes the Mitsubishi-built coupe (MR… numbers), and the
  sedan changes are Mopar suffix revisions (4596550AB 2004–05 → AC 2006;
  4897804AC 2000 only).
- **Sportage A/C 2011–16 and 2017–22, Sorento A/C 2007–09:** the apparent
  changes at "2016" and "2009" are the next generation (production-year
  labels, see the rule); no change inside the model years.
- **Rio A/C and pump 2001–05:** the only numbers listing "2005" are the JB
  Rio's (977011G000, 311101G500, "2005–2011"), production-labelled; none
  for the DC car.

### 28.3 No number in the data (not changed)

Pump: Corolla 1998–2002, Focus 2000–04, Explorer 1991–94, Aveo (all three
windows), Spectra 2000–03, Grand Am 1996–98, Optima 2001–05, MKX 2016–18,
Mazda5 2012–15, Lexus ES (all three), Windstar 1995–98, Fiat 500, Sable
1992–95 / 1996–99 / 2000–05, Scion xB 2008–15, Escort (both), ZX2.
A/C: Explorer 1995–2001, Galant 1999–2003, Lexus ES 1992–96, Windstar
1999–2003, Fiat 500 (both), Escort (both), ZX2.
A crawl seeded on these models and years would settle them (interchange
workstream).

### 28.4 Not auditable here

93 "Radiator Fan Assembly" windows and 36 drive-unit and motor windows
(AWD rear differential / coupling / PTU, 4Motion and Legacy rear
differentials, Explorer transfer-case shift motor, power sliding-door
motor): the crawl has no category for them. Unchanged. The fan question is
§26.9 item 1.

### 28.5 Observations for the hub

- **Wider than a generation, not acted on:** some numbers cross a
  `GENERATION_BREAKS` year (Camry V6 reman 88320-33030-84 1994–2003;
  Mariner 8L8Z-9H307-C 2007–2008; Mustang V6 AU2Z-19V703-AE 2007–2010). The
  table never lets a row cross a generation break (§14/§15), so these stay
  split; the verified-interchange layer is the place for such links.
- **"match part #" naming:** 45 of the 91 confirmed windows have two or
  more numbers inside them (engine, drive, trim). §26 names such rows
  "match part #"; the §13–22 rows keep their old names. Renaming them is a
  display change on about 45 rows plus their eBay keys and tests.
  Recommendation: a small block of its own, if the hub agrees.
- **Evergreen alternator and starter rows** on these entries are also
  generation-windowed without numbers; the crawl has both categories, so the
  same audit applies to them.

**Checks.** Same 336,827-car inventory (2026-11-18 file), origin/main
94286349 vs this change, seven decodes: 439 year/make/model combinations
(19,355 cars) changed, every change a narrower "fits" window on one of the
rows above. No row lost; no band, cost, gate or "if equipped" status
changed. Coverage unchanged: no entry 12,228 (3.63%), generic-only 11,949
(3.55%). `test_parts_gaps.py`: 17 existing checks (18 window values) now
expect the §28 windows; new §28 checks. Every `scraper/test_*.py` passes.

## 29. Lexus ES: the overlay "es 300" entry merged into `lexus es` (2026-11-18, `ops/parts.md` Next item 3; §20.5 follow-up)

**What was wrong.** `parts_overlay.json` had an entry with match terms
`es 300` / `es 330`. No table entry used those keywords (the `lexus es`
entry matches on its key), so the overlay merge created a second entry
`es 300` (display "Lexus ES", years 1990–2026). Every listing spelled
"ES 300" or "ES 330" showed two "Lexus ES" cards; listings spelled "ES300"
or "ES" showed one card without the overlay rows. The overlay card's two
rows said "fits 1995–2009" and "fits 2002–2009", across the 1997, 2002 and
2007 generation breaks, because the per-generation pass only bounds
entries with `GENERATION_BREAKS` (the `es 300` entry had none).

**Change (data only, `parts_overlay.json`).** The entry's match is now
`lexus es`, so the overlay merge adds its rows to the `lexus es` entry and
creates no second entry. Both rows end at 2006:
- *Window Regulator + Motor (front)*, 1995–2006 (was 1995–2009). The
  §15 pass now bounds it per generation: 1995–96, 1997–2001, 2002–06.
- *Mark Levinson Amp + Speakers* (option), 2002–2006 (was 2002–2009).
  The `lexus es` entry has its own 2007+ "Mark Levinson Amp/Speakers" row,
  so 2007–09 would otherwise show two.
- **Why 2006.** Only "ES 300" / "ES 330" listings ever took these rows.
  Those models ran 1992–2003 (ES 300) and 2004–06 (ES 330); the 2007 ES is
  the ES 350 (§20.5 generations; FACELIFT_BREAKS and GENERATION_BREAKS for
  `lexus es`). So the 2007–09 part of the old windows reached no real car,
  and no ES 350 gets a row it did not have. No row, band, cost or flag was
  added or changed; the basis of the two rows is unchanged (overlay
  research of 2026-10-09).

**Checks** (same 336,827-car inventory; §28 state vs this change, seven
decodes): 31 year/make/model combinations, 778 cars, all Lexus ES.
- ES 300 / ES 330 listings 1995–2006 (706 cars): one card instead of two,
  same rows; the two rows now carry per-generation windows.
- Listings spelled "ES", and "ES 350" dated 1995–2006 (67 + 5 cars, the
  same ES 300/330 cars under other spellings): gain the two rows.
- Two "ES 300" listings dated 2007 and 2008 lose them (no ES 300 was built
  those years).
- Coverage unchanged (the ES was already model-specific). New §29 checks in
  `test_parts_gaps.py`.
- If `research_parts.py` proposes "es 300" rows again, they belong on this
  entry (match `lexus es`), not a new one.

## 30. Facelift years from catalog appearance numbers (2026-11-18, `ops/parts.md` Next item 4)

**Source.** Wikipedia and Consumer Guide (the §17–26 sources) did not
resolve from this session (`en.wikipedia.org`, `www.consumerguide.com`:
host not allowed), so no editorial page was read and no further web hosts
were tried. The basis here is the carmaker catalog records on branch
`oem-raw` (57e8b5b9, read from git; categories `headlights`,
`tail-lights`, `grille`, `bumper-front`, `bumper-rear`, with `hood` and
`fender` as a control; retrieved 2026-11-05 to 2026-11-13). A year is a
facelift cut only where the numbers of **two or more** appearance parts
change at that year inside a generation (none lists both sides), or stop
there while other body numbers of the same car run on (so the crawl does
cover the later years). One-part changes are not facelift cuts (§23.3
rule); where only the headlamp changes, the headlamp row alone is cut
(`PART_NUMBER_BREAKS`).

| Model | Year | Catalog evidence |
|---|---|---|
| Honda CR-V (RD4/5) | 2005 | Headlamps 33101/33151-S9A-A01, tail lamps 33501/33551-S9A-A00 and -SCA-A00, front and rear bumper covers all list 2002–2004; the hood lists 2002–2006. |
| Subaru Outback | 2008 | BP headlamps and tail lamps: numbers list 2005(–2007) and 2008(–2009), none both. |
| Subaru Outback | 2013 | Grille (2010–12 / 2013–14), front bumper (2010–12 / 2013–14) and headlamps (2012 / 2013–14). |
| Subaru Outback | 2018 | Grille (2015–17 / 2018–19), front bumper (2015–17 / 2018–19), rear bumper (2015–16 / 2018–19). |
| Chrysler 300 (LD) | 2015 | Headlamps, tail lamps, grilles, front and rear bumper covers: every number lists 2011–2014 or from 2015, none both; fenders list 2011–2023. |
| Mercedes C-Class (W204) | 2012 | Headlamps, tail lamps, front and rear bumper covers and hood: numbers list 2008–2011 or 2012–2014 (204-820-00-39-80 and others), none both. |
| Mercedes C-Class (W205) | 2019 | Headlamps (205-906-56-05, -57-05, -77-03-64, -78-03-64) and tail lamps list 2015–2018; rear bumper covers listed 2019–2021 only; grilles, hood and fenders list to 2021. |
| Acura TL (3rd gen) | 2007 | Tail lamps 33501/33551-SEP-A01 and front and rear bumper covers list 2004–2006; hood and fenders 2004–2008. |
| Acura TL (4th gen) | 2012 | Headlamps 33101/33151-TK4-A01 list 2010–2011, tail lamps 33500/33550-TK4-A02 2009–2011. |
| GMC Acadia | 2013 | Headlamps, tail lamps, grilles, front bumper covers: 2007(/2008)–2012 or 2013–2016, none both. |
| Ford F-250 Super Duty | 2011 | Headlamps, grilles, front bumpers: 2008–2010 or 2011–2016, none both (tail lamps run 2008–2016). |
| Dodge Durango (WD) | 2014 | Headlamps, grilles and front bumper covers list 2011–2013 only; tail lamps 2011–2013 vs 2014–2021. |
| Chevrolet S10 / GMC Sonoma | 1998 | Headlamps 1994–1997 vs 1998–2004 (both makes); Sonoma grille and front bumper 1994–1997 vs 1998 on. |
| Chrysler 200 | 2015 | Every appearance number at hand (19 headlamps, tail lamps, grilles, bumpers, hood, fenders) starts at 2015; none lists 2011–2014. |

Plus one `PART_NUMBER_BREAKS` cut: Acura TL headlamps 33101/33151-SEP-A02
(replacing -A01) list 2004–2005, so the HID headlight row is cut at 2006.

**What changes today** (appearance rows that exist): CR-V headlights and
tail lights 2002–06 → 2002–04 / 2005–06; Chrysler 300 HID/LED headlights
and chrome grille 2011–23 → 2011–14 / 2015–23; C-Class LED headlights
2015–21 → 2015–18 / 2019–21; Acura TL HID headlights 2004–08 →
2004–05 / 2006 / 2007–08 and 2009–14 → 2009–11 / 2012–14; Chrysler 200
headlights 2011–17 → 2011–14 / 2015–17. The Outback, Acadia, F-250,
Durango and S10 cuts bound future lamp rows (no row there crosses them
today).

**Left out, with the reason.**
- **Not in the data or not clean:** CR-V 2010 (only the bumper covers
  change; lamps run 2007–2011) and 2015/2020 (no records after 2011);
  Outback 2003 (grille and front bumper change, but the headlamps run
  2000–2004: cutting the headlight row would go against its number);
  Forester (records stop at 2005 for every part, hood and fenders too, so
  nothing shows a change); Murano (Z50 changes listed "2005" by a
  production-labelling catalog, and no Murano row is affected; Z51 numbers
  overlap); Journey (one headlamp number lists 2009–2020; the 2011 grille
  and bumper are a single front change with no lamp change); Sienna (no
  records after 2005 for the XL20; XL30 numbers overlap); Express (lamps and
  grille run 1996–2002 and 2003–2024, no change); C-Class W203, Durango
  1998–2010, F-250 1999–2007 (overlapping numbers).
- **Acura TL 2010:** the 4th-gen headlamp numbers list 2010–2011 and
  replace a "-999" placeholder, while the same-platform tail lamps list
  2009; no cut at 2010.
- **Chrysler 200:** the 2015 car is a new generation, not a facelift. Only
  the appearance rows are cut here (the hub's note allows FACELIFT_BREAKS
  for it); a `GENERATION_BREAKS["chrysler 200"] = [2015]` would also split
  its mechanical and evergreen rows. Recommended once a source page can be
  read; not done here.

**Checks** (same inventory; §29 state vs this change, seven decodes): 57
year/make/model combinations, 4,151 cars (Chrysler 200 1,971, Acura TL
1,090, CR-V 691, Chrysler 300 370, C-Class 28). Every change is a narrower
"fits" window on an appearance row; no row, band, gate or status changed.
Coverage unchanged. New §30 checks in `test_parts_gaps.py`.

## 31. Next models by generic-only cars: Torrent, MKS, Alero, Lincoln LS, S80 (2026-11-18, `ops/parts.md` Next item 5)

**Order.** The measuring script on the 2026-11-18 inventory (336,827 cars),
after §28–30: Silverado 2500 (332; HD rows need part numbers, §23.6 open),
Altima 1998–2001 (219), Lumina (214), **Torrent (214), MKS (213), Alero
(210)**, Sentra 1995–2001 (209), **S80 (209), Lincoln LS (205)**. Done here:
the five whose catalog records give clean windows. Altima 1998–2001,
Sentra 1995–2001 and Lumina were not reached (Lumina's GM records mix the
sedan with other bodies; not checked further).

**Rule** (as §26): a mechanical row needs an `oem-raw` catalog number that
lists its window (57e8b5b9, read from git, retrieved 2026-11-05 and
2026-11-06); "match part #" where several numbers share it; no radiator-fan
row. **No editorial source could be read this session** (Wikipedia and
Consumer Guide do not resolve), so standard A/C is not confirmed for any of
these: every A/C row is `option` ("if equipped", $0 to ranking). Pumps are
plain (every car has one). Bands and costs are the audited `_GAP_MECH`
templates; nothing was priced. Appearance cuts follow the §30 rule (two or
more parts change, or stop while other body numbers run on).

| Model | Row | Years | Gate | Basis (numbers and the years they list) |
|---|---|---|---|---|
| Pontiac Torrent | A/C compressor | 2006–09 | option | GM 19130251: 2006–2009. |
| Pontiac Torrent | Fuel pump module (match part #) | 2006 | — | GM module kits 19122388, 19370681 (primary), 19122391 (auxiliary): 2006. Nothing at hand lists 2007–09. |
| Lincoln MKS | A/C compressor | 2009–12, 2013–16 | option | Ford 8G1Z-19703-AA (kit): 2009–2012; FB5Z-19703-B (replaces DA8Z-19703-A): 2013–2016. |
| Lincoln MKS | Fuel pump module (match part #) | 2009, 2010–12, 2013–16 | — | Ford 8A5Z-9H307-A/-B/-C: 2009; AA5Z-9H307-B, AG1Z-9H307-A/-C: 2010–2012; DA5Z-9H307-F: 2013–2016, DG1Z-9H307-P: 2014–2016. |
| Oldsmobile Alero | Fuel pump module | 1999, 2000–04 | — | GM module 19179627: 1999; module kit 88967294: 2000–2004 (the Grand Am's, §28.1). |
| Oldsmobile Alero | A/C compressor (match part #) | 1999–2004 | option | GM 89018903 (3.4L): 1999–2004; 89018887 (2.4L): 1999–2001; 89019330: 2002–2004. |
| Lincoln LS | A/C compressor (match part #) | 2000–05 | option | Ford BU2Z-19V703-KA and XW4Z-19703-AA: 2000–2005; 2R8Z-19703-AA: 2003–2005. |
| Lincoln LS | A/C compressor | 2006 | option | Ford 2R8Z-19V703-BA (replaces 2R8Z-19703-AA): 2003–2006. |
| Lincoln LS | Fuel pump module | 2003–05 | — | Ford 4W4Z-9H307-AA (replaces 3W4Z-9H307-AD): 2003–2005. |
| Volvo S80 | A/C compressor | 1999–2006 | option | Volvo 8602621: 1999–2006. |
| Volvo S80 | A/C compressor (match part #) | 2008–15 | option | Volvo 36050840: 2008–2015; 36050839 (3.0L): 2011; 36050841 (2.5L): 2012–2015. |
| Volvo S80 | Fuel pump module | 1999–2002 | — | Volvo 30761743: 1999–2002. |
| Volvo S80 | Fuel pump module (match part #) | 2003–06, 2007–15 | — | Volvo 30761742: 2003–2006, 30761745 (AWD/R): 2005–2006; 31372880: 2007–2015, 31372883 (by chassis number): 2007–2014. |

**Appearance cuts** (existing breadth-pass lamp rows):
- MKS `FACELIFT_BREAKS` 2013: all 12 headlamp numbers, the tail lamps and
  the grille list 2009–2012 (some from 2009–2010); rear bumper covers
  2009–2012 / 2013–2016; front bumper covers run to 2016, so the crawl
  covers the later years.
- Lincoln LS `FACELIFT_BREAKS` 2003 and 2006: the headlamp and tail-lamp
  numbers list 2003–2005 (none before or after), while the fenders and a
  front bumper list 2000–2006.
- S80 `FACELIFT_BREAKS` 2004 (tail lamps and one headlamp pair list
  2004–2006) and `PART_NUMBER_BREAKS` headlights 2003 and 2015 (nothing
  lists 1999–2002; second-generation numbers list to 2014 or 2015–2016).

**Left out, no stated basis:** Torrent pump 2007–09; S80 A/C 2007 (only the
4.4L number 36002114) and 2016, pump 2016; LS pump 2000–02 and 2006; AWD
units for Torrent, MKS and S80 (no source names the drive availability:
EPA and editorial pages unreachable); radiator fans (no source).

**Result** (same inventory; §30 state vs this change, seven decodes): 42
year/make/model combinations, 1,053 cars; rows added and lamp windows
narrowed, no row lost, no band or gate changed. Generic-only **11,949
(3.55%) → 10,896 (3.23%)**; no entry unchanged at 12,228 (3.63%). New §31
checks in `test_parts_gaps.py`; the §14 registry list names the five
entries.

## 32. Rule-3 audit: option parts behind car values (2026-12-10, `ops/parts.md` 12-10 items 1–2)

Owner, 2026-12-10: "Yes to both, start the parts session", answering the
hub's question "Should I start a parts session to check the option parts
behind about 62,000 cars' values?" Follows §23.8.

**Rule.** A row for a touchscreen or head unit, premium audio, HID / xenon /
LED / laser lamps, leather seats or wheel, a spoiler or wing, or a sunroof /
T-top / targa (CLAUDE.md rule 3) is one of:
- `"option": True`: ships "if equipped" and adds $0 to ranking;
- trim-gated (`"trim"`), as before;
- `"standard": "§N"`: kept confirmed, because the section named quotes a
  source that says it is standard on every car the row matches.

When no source read here says the part is standard, it is flagged. That is
the default, not a finding that the car lacks it.

**Sources.** Only en.wikipedia.org (raw article text) could be read. The
press and editorial hosts tried with a plain request (acuranews.com,
hondanews.com, cars.com, autoblog.com, usa.infinitinews.com, truedelta.com,
kiamedia.com) answered 403, and nothing was done to get around that
(rule 2). Search-result summaries were not used as a basis.

Rows are found by name (the regex is in `test_parts_gaps.py` §32). The
Supra's "Anything — whole car is gold (… targa …)" is a whole-car note, not a
rule-3 part, and is excluded by name.

### 32.1 Flagged `option` (every rule-3 row without a basis)

331 row literals in `junkyard_scraper.py` (156 distinct names) and one row
in `parts_overlay.json` (LS 460 "AFS Xenon Headlight (each)") are now
`option`. The biggest rows by cars whose top value came from them (12-10
data), and what was read:

| Entry | Row | Cars | Read (verbatim, en.wikipedia.org) |
|---|---|---|---|
| Chevrolet Impala | Heated Leather Front Seats (pair) | 3,967 | "Leather upholstery was standard on LTZ models and optional on LT models." (Chevrolet Impala) |
| Hyundai Sonata | Bose/Infinity Amp + Speakers | 3,117 | "the Limited trim has an optional Infinity stereo"; "Additional options include … Infinity audio system (nine speakers)" (Hyundai Sonata) |
| Chevrolet Cruze | MyLink Touchscreen | 2,997 | "GM's optional MyLink entertainment system became available." No source read says it is on every 2016–19 Cruze. |
| Nissan Altima | Touchscreen / NissanConnect Unit | 2,938 | 2013–18: not stated. 2019+: "a standard 12.3-inch touchscreen in SL and SR VC-Turbo (optional in SV), replacing the previous 8-inch one" — the S is not named. |
| Ford Fusion | Sony Audio Amp + Speakers | 2,858 | "The SEL was the upper-end model, with … 290 watt Sony 12 speaker surround sound" (Ford Fusion (Americas)) |
| Dodge Journey | Uconnect Touchscreen Head Unit | 2,042 | Screen by trim not stated. |
| Nissan Maxima | Bose Subwoofer + Amp | 1,986 | "a Bose Sound System on the GLE (optional on the SE)"; "The luxurious SL model came standard with … Bose stereo" |
| Nissan Sentra | Touchscreen Head Unit | 1,945 | "NissanConnect which is standard on SV and SR grades." "All Sentra trims now come with a 12.3-inch center touchscreen" is the 2025+ car, outside the row. |
| Chevrolet Equinox | MyLink Touchscreen (2013–17) | 1,720 | 2nd gen: "a seven-inch touch screen radio and backup camera are now standard on the 1LT trim in addition to the 2LT and LTZ trims" — not the LS. 2018+ is §32.2. |
| Chrysler 200 | Uconnect Touchscreen | 1,706 | Not stated. |
| Kia Optima | Infinity Audio + Amp | 1,434 | Not stated (Kia K5 article). |
| Dodge Avenger | Touchscreen / Radio Bezel | 1,426 | Not stated. |
| Jeep Grand Cherokee ZJ/WJ, WK, WK2 | Heated Leather Seats (pair) | 3,045 | already `option`; their new top part is §32.5. |
| BMW 3 Series E90 | Harman Kardon / Logic7 Amp + Speakers | 1,237 | Not stated. |
| Chevrolet Malibu | MyLink / Infotainment Screen (2013–19) | 1,234 | 2020+ is §32.2; earlier not stated. |
| Dodge Charger | Alpine / Beats Amp + Speakers | 1,096 | Not stated (Dodge Charger (2006)). Item 2 of the 12-10 note. |
| Ford Focus | SYNC 3 Touchscreen (8") | 1,046 | "SE models gain standard SYNC" (2013) — SYNC, not the 8" screen. |
| Acura TL | OEM HID Headlights | 991 | Not stated in the article. A search summary cites a 2004 TL press kit saying HID was standard; the page answered 403 and was not read. |
| Dodge Dart | HID Headlights (pair) | 897 | Not stated. The 12-10 note's "still confirmed" Dart row. |
| Cadillac SRX | Xenon/HID Headlights (pair) | 896 | "the Driver Awareness package received Intellibeam headlights" (2014); HID by trim not stated. |
| Chrysler 300 | HID/LED Headlights (pair) | 360 | Not stated. The 12-10 note's "still confirmed" 300/300C/300S row. |
| Lexus ES | Mark Levinson Amp/Speakers | 286 | "Available new features included a 300-watt, 14-speaker Mark Levinson premium audio system" |
| Lexus LS 400/430 | Nakamichi Amp + Speakers | 241 | Not stated for the LS. On the ES: "a 230 watt Nakamichi premium sound system … were options." |
| Cadillac STS | Xenon/HID Headlights (pair) | 237 | "road-sensing HID Xenon headlights was optional with the 1SG trim for early 2004 models"; "Options previously limited to the V8 model (such as HID headlamps …) were available with the V6." |
| Hyundai Genesis Sedan | OEM HID Headlights | 283 | Standard only on the 4.6: "The 4.6 now featured as standard equipment … adaptive front lighting system with HID headlights" |
| Acura RL | OEM HID Headlights (2005–12) | 110 | 1999: "HID low-beam headlights became standard." For 2005–12, Canada: "The Elite Package added … Active Front Lighting System (AFS)"; standard HID on every 2005–12 car not stated. |
| Nissan 300ZX | T-Top Panels (pair) | 52 | "All Z32s initially featured T-tops as standard" — "initially", and the row also spans the Z31. |
| BMW 5 Series E60 | OEM Xenon Headlights (E60, pair) | 644 | "Other features available in the E60 initially included … Bi-Xenon headlights" |
| Mercedes-Benz M-Class | Xenon/HID Headlights (pair) | 542 | 2006: "optional Active Curve-Illuminating Bi-Xenon headlights" |
| Infiniti M, Volvo S80, Mini | xenon / HID rows | 368, 188, 432 | Not found in the Infiniti M, Volvo S80 and Mini Hatch articles. |
| Acura TL 1999–2003 | Front Seats (leather, heated) | 288 | "The only option on the sedan was a CD-based navigation system" (1999) suggests the rest was standard but names neither leather nor heat; not used. |
| Acura TSX | Front Seats (leather, heated) | 143 | US 2nd gen: leather is standard (§32.3), heating is not stated. |

Every other flagged row (LED headlamps, iDrive / MMI / COMAND units,
spoilers, Corvette / Camaro / Firebird / MR2 roof panels and the rest) has
no standard basis read here.

### 32.2 Standard touchscreens, by year (rows split)

| Entry | Row | Years | Gate | Basis (verbatim, en.wikipedia.org) |
|---|---|---|---|---|
| `equinox` | MyLink Touchscreen | 2013–17 / 2018–24 | option / standard | Chevrolet Equinox, Third generation (2018): "The infotainment system features a seven-inch (on L/LS/LT/RS) or eight-inch diagonal (on LT/RS/Premier) touch-screen". Every 3rd-gen trim has one. |
| `malibu` | MyLink / Infotainment Screen | 2013–19 / 2020–24 | option / standard | Chevrolet Malibu, 2019 mid-cycle refresh: "For the 2020 model year … All trim levels received the eight-inch Chevrolet Infotainment 3 systems as standard equipment, and the previous seven-inch touchscreen unit was discontinued." |

### 32.3 Standard by model

| Entry | Row | Years | Basis (verbatim, en.wikipedia.org) |
|---|---|---|---|
| `acura tsx` | OEM HID Headlights | 2009–14 standard; 2004–08 option | Acura TSX, second generation: "In the United States, the TSX came standard with luxury features like leather seat upholstery, dual-zone climate control, power driver's seat with memory, sunroof, Xenon headlights". Canada had a base trim with halogens; the yards are US. |
| `infiniti fx` | OEM HID Headlights; Bose Amp + Speakers | 2009–13 standard; 2003–08 option | Infiniti QX70 (the FX), second generation, FX35/FX50, Equipment: "Standard comfort features include … a premium 11-speaker, 300 watt Bose stereo"; "Other standard features include … high-intensity discharge (HID) headlamps". The first generation's equipment is not stated, so 2003–08 is flagged. |
| `del sol` | Targa Top (unleaky) | all | Honda CR-X del Sol: "a two-seater targa-top car manufactured by Honda from 1992 until 1998." Every car is a targa. |

### 32.4 Rows that name both versions

"OEM Headlight Assembly (E46 halogen/xenon, pair)" and "Headlight
assemblies (pair, E70 xenon/halogen)" are the car's headlamp pair in either
version. Every car has one, and the row does not claim xenon, so they stay
confirmed (`"standard": "§32.4"`). Their bands were set for both versions
(earlier sections).

The three sunroof rows already sourced as standard now carry their
section: Lexus ES XV30 2002–06 (§20.5), Infiniti QX60 2013–20 (§22.7) and
Volvo S40 2009 (§26.1).

### 32.5 Item 2: option rows that became the top part

Rows outside rule 3's list that became a changed car's top part, and the
three the hub named, get the same treatment.

| Entry | Row | Change | Basis |
|---|---|---|---|
| `charger` | Power-Fold Mirrors (pair) | option | Not stated standard (hub-named). |
| `durango` | Tow Hitch + Wiring Harness | option | A dealer/towing option; not stated standard (hub-named). |
| `equinox` | Power Liftgate Motor | option | Chevrolet Equinox, 2nd gen: "an optional height-programmable power liftgate". |
| `escape`, `rogue`, `murano`, `edge`, `santa fe`, `x1` | Power Liftgate Motor (+ Struts) | option | Not stated standard. |
| `fusion` | Power Heated Mirrors (BSM, pair) | option | Blind-spot mirrors were package content; not stated standard. |
| `camry` | BSM Side Mirror (heated, power fold) | option | Same. |
| `grand cherokee` (all gens and the split ZJ/WJ, WK, WK2), `commander` (copied, `copy_gates`) | Transfer Case Shift Motor | `drive` ["4wd", "awd"] | ZJ: "The drivetrain choices included rear-wheel drive or four-wheel-drive." WJ: "Laredo 2WD". WK and WK2 layout: "rear-wheel drive or four-wheel drive". Commander (XK) layout: "Front-engine, rear-wheel drive / four-wheel drive". |
| `bmw x3` | Transfer Case Actuator (common failure) | `drive` ["4wd", "awd"] | BMW X3: "A rear-wheel-drive sDrive28i model joined the X3 model line-up, marking the first non-xDrive BMW SAV to ever be sold in the United States." |

Not changed (listed in `ops/parts.md`): the Focus DCT TCM (needs an
automatic-transmission gate), the Altima "Headlights w/ LED Signature",
the Chrysler 300 "Chrome Grille" and other trim-dependent rows that became
top parts.

### 32.6 Result

Measured on the 12-10 published data (325,564 cars, decodes from
`vin_decodes.json.gz`, `vin=` passed), with origin/main `bfa67b7` and then
this change, through `match_vehicle`:
- **76,965 cars change ranking value**: average $212 → $114, 1,904 fall to
  $0. None goes up. Total $58.98M → $51.45M.
- 104,306 cars' part lists change, all of them only in the rows above
  (status or window). No other row moved.

By the row that was the car's top part before the change:

| Group | Cars | Avg value before → after |
|---|---|---|
| touchscreens / head units | 25,487 | $191 → $116 |
| premium audio | 16,425 | $172 → $103 |
| HID / xenon / LED / laser lamps | 14,164 | $301 → $121 |
| leather | 7,836 | $271 → $121 |
| power liftgate (item 2) | 6,476 | $148 → $117 |
| spoilers | 1,745 | $114 → $76 |
| Durango tow hitch (item 2) | 1,729 | $195 → $110 |
| BSM mirrors (item 2) | 1,456 | $135 → $110 |
| Charger power-fold mirrors (item 2) | 696 | $275 → $110 |
| sunroofs / T-tops / targas | 589 | $451 → $235 |
| Grand Cherokee transfer-case motor (drive gate) | 201 | $150 → $110 |
| X3 transfer-case actuator (drive gate) | 161 | $370 → $0 |

The sourced standard rows still rank 1,227 cars:
- ES sunroof: 465
- QX60 sunroof: 220
- TSX HID: 200
- Equinox screen: 138
- Malibu screen: 96
- FX HID: 80
- S40 sunroof: 14
- del Sol targa: 14

The cars' new top part is most often "Engine/Body Control Module (match
part #)" or "ABS / ESC Pump + Module (match part #)".

**Tests.** `test_parts_gaps.py` §32 has three parts:
- the guard: it fails when a row in a rule-3 category has none of `option`,
  `trim` or a `standard` naming a section of this file;
- the exact set of `standard` rows;
- sample cars and the Grand Cherokee drive gate.

## 33. Mopar truck engine families: Ram pickups only (2026-12-13, hub; `ops/interchange.md` 2026-12-09)

Accuracy fix under rule 3. It takes claims away and adds none. Before it,
the engine-family apps `("Dodge|Ram", "Ram*", …)` in mopar-37 (2002-12),
mopar-47 (2002-13), mopar-hemi57 (2003-24) and mopar-pentastar (2013-24)
matched every Dodge-filed model whose name starts with "Ram". On the scan
of 2026-12-13 20:21Z that put these in truck families they do not belong to:
- 34 Ram Van / Ram Wagon B-vans (2002-03, Magnum engines, §23.6);
- 4 Ram C/Vs (2012, a Grand Caravan with the 3.6);
- 3 Ram ProMaster Citys (2016-17, a 2.4);
- 188 Ram 2500/3500s and 2 chassis cabs (2002-12) in the 3.7 and 4.7
  families.

**Basis.** en.wikipedia.org/wiki/Ram_pickup (raw article text, read
2026-12-13), third-generation engine table:
- 1500: 3.7 PowerTech V6 2002-2008, 4.7 PowerTech V8 2002-2008, 5.9
  Magnum 2002-03, 5.7 Hemi 2003-08;
- 2500/3500: 5.7 Hemi, the Cummins diesels and the 8.0 V10;
- chassis cab: the 5.7 Hemi (3500 only, 2007-09) and the 6.7 Cummins;
- the fourth-generation text adds the 3.6 Pentastar to the 2013 Ram 1500.
No 3.7, 4.7 or 3.6 appears on a 2500, 3500 or chassis cab.

**Change.** `_ram_pickups(lo, hi, series, extra)` in `junkyard_scraper.py`
writes the pickup spellings the feeds use:
- always: "Ram", "Ram Pickup*", "Ram Truck*", "Ram Quad*", "Ram Ext*",
  "Ram Crew*", "Ram Club*", "Ram Reg*";
- plus "Ram 1*" (37, 47, pentastar) or "Ram 1*/2*/3*" (hemi57);
- plus "Ram Mega*" (37, 47, hemi57) and "Ram Chassis*" (hemi57).

The generic names stay in because the VIN decode settles which engine such a
truck has. The same helper replaces "Ram*" in the verified groups:
- mopar-47 and mopar-37 (evidence: Ram 1500);
- mopar-magnum (evidence: Ram 1500/2500/3500);
- mopar-hemi57 (evidence: "Ram 5.7").

mopar-magnum's apps keep "Ram*" on purpose. The 1994-2001 B-vans have
the 5.2/5.9 Magnum (§23.6 basis), so a van donor stays in the family as
"likely", never "verified".

**Effect** (lot cars of the 12-13 20:21Z scan, before vs after):
- 231 cars in 30 year/make/model combos leave a family. No car joins one.
- Nothing changes for a Ram 1500 or a generic pickup name.
- Donor tiers against six Ram seekers: 380 pairs drop out, and 30 go from
  verified to likely (the Magnum B-van and chassis-cab donors).
- The app's matcher, run on the new payload, agrees with the scraper on all
  1,358 Dodge/Ram/Chrysler/Jeep/Plymouth combos.

Gap left, not a claim: make Ram "C/V" (2012-15, 33 lot cars) is in no
family. It is a Grand Caravan with the 3.6 Pentastar. Adding it to
mopar-pentastar beside the Grand Caravan needs its own stated basis.

**Tests.** `test_interchange.py` §33 (5 checks):
- vans never join a truck family;
- 2500/3500 and chassis cab are hemi57 only;
- 1500 and generic spellings keep their families;
- the Magnum vans are likely, not verified;
- no "Ram*" is left outside Magnum's apps.

## 34. Seat rows: benches, crew cabs, extended cabs (2026-12-23, hub; owner's question about bench seats)

Owner, 2026-12-22: "is there a way to tell if a truck (I.e. tundra) has a
bench seat?" Looking for the answer showed rows that name a seat on trucks
and vans that may not have it. None of them said "if equipped" (rule 3).

### 34.1 Pickups' front bench: `option`

"Bench Seat ..." on F-150 1980–96, C/K, C1500, K1500, Toyota Pickup, T100 and
Nissan Pickup (8 rows). Neither the VIN nor the trim tells the seat: NHTSA
gives a seat count for 2 of 50 F-150s, none of 50 Silverados, 1 of 150
Tundras. No source read says the bench was the only seat of any of these
trucks, so the rows are flagged, as in §32. That is the default, not a finding
that a truck lacks it.

### 34.2 Vans' rear benches: new gate `rear_rows`

"Bench Seats (rear rows)" (Econoline, Express, Ford Transit) and "Rear Bench
Seats" (Astro). The first three VIN characters are the maker's own vehicle
type:

| WMI | Type | The row |
|---|---|---|
| 1FM, 1FB, 1GN, 1GA, 1GK, 1GJ | MPV or bus: passenger van | VIN-confirmed |
| 1FT, 1GC, 1GT | truck: cargo van | dropped |
| 1FD, 1GB, 1GD | incomplete: cutaway, or a van sold to a converter | dropped on a cutaway or chassis (NHTSA body "Incomplete ..."), else "if equipped" |

NHTSA's body class agrees in the decodes we hold: of 4,269 Ford E-series VINs
every 1FM/1FB is "Van" and every 1FT "Cargo Van"; the same for 154 Transits.
Without a VIN the name can say it ("Econoline Wagon", "Cargo"); else "if
equipped".

The two Stow-N-Go rows of the Grand Caravan carry the softer form
("not cargo"): dropped only on a known cargo van, the C/V, which has no rear
seats (the gap named in §23.6 and its follow-up).

### 34.3 Rows for one cab: new gate `cab`

"Crew Cab Rear Bench" (F-250) and "Extended Cab Jump Seats" (S-10). The VIN
gives the cab: Ford F-series 5th character W crew, X SuperCab, F regular; S-10
and Sonoma 7th character 3 crew, 9 extended, 4 regular. Checked on 2026-12-23
against NHTSA for every one of these trucks on the lots with a full VIN:

| Trucks | VIN says | NHTSA |
|---|---|---|
| 1,217 F-250 | W 306 | crew 306 |
| | X 535 | extended 533, crew 1 (a 1991 F-150's VIN), none 1 |
| | F 376 | regular 375, none 1 (a chassis cab) |
| 954 S-10 | 9 471 | extended 468, none 3 |
| | 4 450 | no cab type; two doors on all but 2 it cannot decode |
| | 3 33 | four doors on all 33 |

So one F-250 in four had the crew cab bench, and half of the S-10s the jump
seats.

### 34.4 Result

Measured on the 12-22 22:37Z data (328,091 cars; every car these entries can
reach, 32,190, and 1 in 60 of the rest), origin/main before and after,
through `match_vehicle`:

| Row | Cars | Confirmed now | "If equipped" | Gone |
|---|---|---|---|---|
| Pickups' front bench (5 names) | 2,809 | 0 | 2,809 | 0 |
| Bench Seats (rear rows) | 3,522 | 539 | 733 | 2,250 |
| Rear Bench Seats (Astro) | 517 | 242 | 122 | 153 |
| Crew Cab Rear Bench | 1,509 | 306 | 290 | 913 |
| Extended Cab Jump Seats | 1,217 | 472 | 282 | 463 |
| Stow-N-Go 2nd and 3rd row | 34 | – | – | 34 |

9,608 cars change, all only in these rows. Ranking values: 2,714 go down
(total $2.28M → $2.22M), none goes up, none falls to $0, and every car keeps
other rows. No sampled car outside these entries changed.

### 34.5 Seen, not changed: third-row seats

"3rd Row Seat" and "3rd Row Seat (complete)" shipped as confirmed on 26,394
cars, and on some of these models the third row was an option. Done in §35.

**Tests.** `test_parts_gaps.py` §34: 43 sample trucks and vans; a guard that
fails when a bench, jump seat or one-cab row has none of `option`, `cab`,
`rear_rows`; the "spot it" notes.

## 35. Third-row seats and Stow 'n Go (2026-12-23, hub; follow-up to §34.5)

29,847 cars had a "3rd Row Seat" or "Stow-N-Go" third-row line as confirmed,
and 5,804 the second-row Stow 'n Go seat. For each model the
standard-equipment lists of the base trim were read, year by year
(consumerguide.com/used/..., "CG" below), then Wikipedia where CG has no list.

### 35.1 Standard in every list read: unchanged

| Model | Base list names the third row |
|---|---|
| Explorer | 2011-14 |
| Expedition | 2000-06 (a 2000 XLT could drop it for a credit), 2013-14 |
| Suburban | 2002-14 |
| Tahoe, Yukon | 2009-14 |
| Escalade, ESV | 2002-14 |
| Acadia | 2007-14 |
| Commander | 2006, 2007, 2010 |
| Sequoia | 2001-13 |
| Armada, QX56 | 2004-14, 2004-13 |
| Excursion | 2000-05 |
| Sienna | 2000-10 |
| Pilot | 2003-13 |
| MDX | 2001-13 |
| Sedona | 2002-12 |
| Navigator | 2003-13 |
| CX-9 | 2007-13 (the 2009 list is silent) |
| Quest | 2011-14 |
| Enclave | 2008-14 |
| Grand Caravan | 2008-13, "3rd-row stowable" |
| XC90 | 2010-14 |

By Wikipedia: Tahoe 2015 on ("standard third-row seats"), Traverse (7 or 8
seats), Flex (6 or 7), Quest and Villager before 2011 (7). No list was read for
Sienna 1998-99, Navigator 1998-2002 and most model years after 2014; those
rows stay as they were.

### 35.2 New rule `_third_row`

| Model and years | What the sources say | The row |
|---|---|---|
| Suburban 1992-99 | "optional third seat" | if equipped |
| Suburban 2000-01 | with the LS and LT groups only | if equipped, unless the listing says LS or LT |
| Tahoe 1995-99, Yukon to 1999, Escalade 1999-2000 | not offered (Wikipedia, "Five-door body (1995-2000)": "not offered with a third-row seat") | dropped |
| the same body in 2000 | the new body came with 4.8, 5.3 and 6.0 engines, the old one kept the 5.7; the 2000 Denali is the old body | dropped when VIN character 8 is R (5.7: 64 of 64 trucks with a decoded engine), or a 2000 Denali without a VIN |
| Tahoe 2000-06, Yukon 2000-06 | option | if equipped |
| Yukon XL 2000-05, Denali 2001-06 | "standard in XLs and Denalis" | confirmed by name, or VIN character 7 = 6 (XL) and 6 = 6 (Denali: all 26 trucks the yards call Denali) |
| Yukon XL 2006 | SLE and up; the SL list is silent | if equipped, Denali confirmed |
| Tahoe 2007-08 | standard on LTZ (and the 2008 Hybrid) | confirmed for those, else if equipped |
| Yukon 2007-08 | standard on XL, Denali, 2008 Hybrid | the same |
| Tahoe police 2009 on | no source read | if equipped |
| Escalade EXT | five seats, a pickup | dropped |
| Expedition 1997-99 | option | if equipped |
| Expedition 2007-10 | standard except on the regular-length XLT | confirmed on EL / MAX (VIN character 5 = K), Eddie Bauer, Limited, King Ranch |
| Expedition 2011-12 | standard except on the regular-length XL | confirmed on XLT, Limited, King Ranch, EL |
| Explorer police | "A third-row seating option was not available" (Wikipedia, Police Interceptor Utility) | dropped |
| Commander 2008-09 | "previously standard third row was now optional" on the Sport | confirmed on Limited and Overland |
| XC90 2003-09 | "Standard with the V8 ... otherwise part of a Versatility option package" | by VIN characters 4-5: seven seats CZ, CY, CT, 95, 98, 85, A2 (240 of 240 with an NHTSA seat count), five seats CN, CM, CR (31 of 31); else if equipped |
| Acadia 2017 on | sold with five seats too | if equipped; "Acadia Limited" 2017 is the old body: confirmed |

### 35.3 New rule `_stow_n_go`

| Vans | What the sources say | The two rows |
|---|---|---|
| 2005-07, short body | "Exclusive to extendeds" (CG, Town & Country) | dropped |
| 2005-07 Town & Country, long | standard | confirmed |
| 2005-07 Grand Caravan SXT | standard | confirmed |
| 2005-07 Grand Caravan SE | an option; for 2006 the third row is in the standard list | if equipped; third row 2006 confirmed |
| 2008 | SE and LX: bench in the second row; SXT, Touring, Limited: Stow 'n Go | second row by trim |
| 2009-12 | standard (Town & Country 2009 on) | unchanged |
| 2013 Grand Caravan | SE: bench; SXT, Crew, R/T: Stow 'n Go | second row by trim |

The body length is VIN character 7: 4 long, 5 short, 1 and 3 cargo (Wikibooks,
"Vehicle Identification Numbers/Chrysler"; the Caravans' names and NHTSA's trims
agree). Character 6 is 4 on an SXT, 2 on an SE. For 2014-20 no equipment list
was read: the 2013 split by trim is carried on (Wikipedia, 2020: the SE Plus
"receives standard" second-row Stow 'n Go, so the SE still had none).

### 35.4 Result

Measured on the 12-22 22:37Z data (every car these entries can reach, 26,906,
and 1 in 90 of the rest), before and after, through `match_vehicle`:

| Row | Cars | Unchanged | Confirmed by VIN or name | "If equipped" | Gone |
|---|---|---|---|---|---|
| 3rd Row Seat (both names) | 26,394 | 19,930 | 1,667 | 4,386 | 411 |
| Stow-N-Go 2nd Row Seat | 5,804 | 2,448 | 1,532 | 1,560 | 264 |
| Stow-N-Go 3rd Row Seat | 3,453 | 2,545 | 396 | 347 | 165 |

9,820 cars change, only in these rows; no sampled car outside these models
changes. Ranking: 6,621 go down, none up, every car keeps other rows.
160 are left with no confirmed part, only "if equipped" ones: 115 Escalades
(1999-2001 and EXT) and 45 Commander Sports of 2008-09.

### 35.5 Seen, not changed

- The Escalade entry has only options besides this row (headlights, power
  running boards, Bose) until the ABS module of 2013. A gap for the parts
  workstream.
- Two rows are flagged `option` although some of the cars had the seat as
  standard (Pacifica minivan 2017 on, Durango in some years). They claim too
  little, not too much.
- Audi Q7 "Third Row / Power Seat Motors" (16 cars): the name covers the front
  seats too; left.

The Parts tab's "3rd row seat" category matches by model and generation, not by
these rows; its donor lines now carry a reminder (`ops/interchange.md`,
2026-12-23).

**Tests.** `test_parts_gaps.py` §35: 75 sample cars; a guard that fails when a
new third-row or Stow 'n Go row is neither an option nor in the list with a
basis; the "spot it" notes.

---

## 36. Rows of one engine: turbos, superchargers, diesels, engines by name (2026-12-23, hub)

A row like "7.3L Powerstroke Parts" or "Turbo Intercooler" stood on every car
of its model, whatever engine the listing named: a 7.3 Power Stroke part on a
5.4 van, a supercharger on a plain MINI Cooper. That is fitment we did not
know (rule 3). `match_vehicle` now reads the engine: gone from a car with
another engine, confirmed with that one, "if equipped" when nobody says.

### 36.1 How it reads

`_ENGINE_ROWS` in `junkyard_scraper.py`: per row, one line per engine that has
the part (years, size as the decodes write it, which cars). Which cars: `all`
with that engine; `only`, the same and the model had no other engine then, so a
car without engine text has it too; `some`, the same size was also sold without
the part, so only the trim tells; or a pattern over VIN characters 4-8. A year
no line covers has no such car. Read in this order: the yard's own engine
words, the VIN decode, the model's own name (GS 300, 328i). A diesel never
matches a gas engine, "0cyl" counts as unknown, and a size match beats a
cylinder count that disagrees, except where the count is what separates two
engines (5.9 Cummins six, 5.9 gas V8). The engine outranks the trim.

### 36.2 Basis

Engines, turbos and superchargers per model and year: EPA fueleconomy.gov
(`manual_detect/epa_sole_table.json.gz`). VIN letters: NHTSA's answers
(`Turbo`, `EngineModel`) for the 13,255 cars with a full VIN that carried such
a row on 12-23, and samples of Subarus, Eclipses, Stealths and 1993-95 Ford
diesels.

| Row | Engine lines | Evidence beyond the EPA table |
|---|---|---|
| Power Stroke 7.3, F-250/F-350, vans, Excursion | 1994: 7.3 diesel with VIN character 8 = F; 1995-2003: every 7.3 diesel (Excursion from 2000) | M and K are the older 7.3 (M without turbo); 1993 all M, 1994 mixed, 1995 all F. [ford-trucks.com](https://www.ford-trucks.com/forums/978908-pre-power-stroke-vin.html), [norcaldieselperformance.com](https://norcaldieselperformance.com/n-187-how-to-identify-your-powerstroke-engine.html) |
| Cummins, Ram 2500/3500 | 1994-2007 5.9 six diesel, 2007-24 6.7 diesel | gas 5.9 is a V8 |
| New Beetle / Beetle turbo | 1.8 1999-2005, 2.0 gas 2012-19, 1.8 2014-17 | 2006-11 only the 2.5 and a diesel |
| Flex, Taurus SHO | 3.5 with character 8 = T, 2010-19 | NHTSA "GTDI"; 8 and C are the plain 3.5. SHOs before 2010 had no turbo; police cars with T do |
| Escape 1.6/2.0, Explorer 2.0/2.3 | every 1.6 (2013-16), 2.0 (2013-19); 2.0 (2012-15), 2.3 (2016-19) | no other version, so no longer flagged `option`. The Escape's 1.5 has its own turbo, not named by the row |
| Fusion Sport twin turbo | 2.7, 2017-19 | the 2010-12 Sport has a plain 3.5 |
| Focus ST/RS | 2.0 with character 8 = 9, 2013-18; 2.3, 2016-18 | 2 is the plain 2.0 |
| Mazdaspeed3 | 2.3 with character 8 = L or M, 2007-09; every 2.3, 2010-13 | NHTSA "L3T" |
| CX-7 | 2.3; the only engine 2007-09 | |
| MINI Cooper S (R53, R52) | characters 4-5 RE, RH, 2002-06 | RC, RF are the Cooper |
| Eclipse 4G63T | 2.0 with character 8 = U or F, 1990-99 | |
| 3000GT VR-4, Stealth R/T Turbo | 3.0 with character 8 = C (to 1993), K (from 1994) | J is the plain DOHC, also where the decode or the yard writes "VR-4": three cars were confirmed wrongly |
| Lancer Ralliart | 2.0 with character 6 = 6 and 8 = V, 2009-15 | the 2004-06 Ralliart is a plain 2.4; the Evo (8 = V, 6 = 8) has its own entry |
| Genesis Coupe, Cobalt SS, SRT-4 Neon | every 2.0 (2010-14), 2.0 (2005-10), 2.4 (2003-05) | |
| Caliber SRT-4 | 2.4, 2008-09, by trim | the plain 2.4 was sold too |
| Cruze | every 1.4; diesels 2014-15 and 2017-19 | only the 1.8 has no turbo. GM 13330387 / 13311080 list by 1.4 ([gmpartsgiant.com](https://www.gmpartsgiant.com/parts/gm-cooler-13330387.html)) |
| Veloster turbo parts and front bumper | 1.6 with character 8 = E, 2013-18; every 1.6 2019-21 | D is the plain 1.6; the N is a 2.0 |
| WRX intercooler and scoop | every 2.0 2002-05; 2.5 with character 6 = 7 or 8 | NHTSA turbo = Yes on 2, 7, 8 |
| Forester XT intercooler and scoop | 2.5 by trim 2004-10; character 6 = G or H 2011-13; every 2.0 2014-18 | no scoop from 2014: "replaced by under-hood ducting" ([Subaru press kit](https://media.subaru.com/pressrelease/716/1/2014-subaru-forester-press-kit?fIId=391)) |
| Legacy GT intercooler and scoop | 2.5 by trim 2005-09; character 6 = F 2010-12 | the 2010 GT has the scoop ([topspeed.com](https://www.topspeed.com/cars/subaru/2010-subaru-legacy-25-gt-ar84186/pictures.html)) |
| Baja Turbo | 2.5, 2004-06, "if equipped" | nothing in the decode tells |
| Grand Prix GTP | 3.8 with character 8 = 1 (L67) or 4 (L32) | also the 2006-07 GT; the GXP is a V8 and left the trim list |
| Previa S/C | an option 1994-95, every van 1996-97 | [Wikipedia, Estima](https://www.wikipedia.org/wiki/Estima) |
| TRD supercharger, Tacoma | 3.4 V6 to 2004, 4.0 V6 2005-15; stays `option` | [Toyota VZ](https://en.wikipedia.org/wiki/Toyota_VZ_engine), [CARB D-425-44](https://ww2.arb.ca.gov/sites/default/files/aftermarket/devices/eo/d-425-44.pdf). No source for a four-cylinder kit |
| 2JZ-GE (GS, SC), 7M-GE, M52, LS1, 2ZZ, HEMI, OM61x, 1.0 Metro, SS 6.0 TrailBlazer, Z3 LSD | the engine in the name | 2ZZ: character 8 = L. M52: 2.8 from 1996, 2.5 in 1998 |
| 22RE intake, air flow meter | 2.4, "if equipped" | the carbureted 22R was sold beside it and nothing in the decode tells |
| G35 VQ35DE | 2003-06, and 2007 with character 4 = C | the 2007-08 sedan (B) has the VQ35HR with two intakes ([g35driver.com](https://g35driver.com/forums/drivetrain/457029-different-g35-engine-sedan-vs-coupe.html)), the 2008 coupe a 3.7 |
| Tiburon GT V6 6MT | 2.7, not on automatics, `option` | V6 manuals were five- and six-speeds |

### 36.3 Prices

The Cruze row goes from a few "Turbo" and "RS" trims to every 1.4 (2,772 cars
gain it), so its band had to be right: new aftermarket coolers start near $65
([walmart.com](https://www.walmart.com/ip/16335862711)). It goes from $80-200
"Rare" to $45-90 "Uncommon".

### 36.4 Trim words glued to a number

The decode writes "2.5XT LTD", "2.5GT Limited", "2SS", and a whole-word gate
never saw the XT, GT or SS: 29 Forester XTs, 13 Legacy GTs and 10 Camaro 2SS
had lost their own parts. `_unglue_trim` splits the number off ("2.5X" and
"3.0R" stay whole).

### 36.5 Result

Measured on the 12-22 22:37Z data (every car these entries can reach, 56,645, and
1 in 60 of the rest), before and after, through `match_vehicle`. 18,728 cars
change, all in the targeted models. The biggest rows:

| Row | Cars that change | Gone | Confirmed | "If equipped" | Row is new on the car |
|---|---|---|---|---|---|
| Chevrolet Cruze: Turbo Intercooler + Pipes | 3,075 | 64 | 239 | 0 | 2,772 |
| Ford Escape: EcoBoost Turbocharger | 1,781 | 491 | 1,290 | 0 | 0 |
| Chevrolet TrailBlazer: SS Intake / Engine Bay Trim | 1,605 | 1,603 | 2 | 0 | 0 |
| Mazda Mazda3: Mazdaspeed Turbo / Intercooler | 1,276 | 1,266 | 10 | 0 | 0 |
| Ford Fusion: Sport Twin-Turbo Intercooler | 1,215 | 1,215 | 0 | 0 | 0 |
| Ford Explorer (5th gen): EcoBoost Turbocharger | 967 | 902 | 65 | 0 | 0 |
| Ford Econoline (vanlife): 7.3L Powerstroke Parts | 924 | 768 | 22 | 134 | 0 |
| Infiniti G35: VQ35DE Intake/Plenum/Accessories | 765 | 251 | 492 | 22 | 0 |
| VW New Beetle / Beetle: Turbo Parts | 703 | 512 | 111 | 80 | 0 |
| Ford F-250 / Super Duty: 7.3L Powerstroke Parts | 642 | 441 | 83 | 118 | 0 |
| Ford Flex: EcoBoost Turbo Intercooler | 571 | 462 | 29 | 80 | 0 |
| Mitsubishi Lancer: Ralliart Turbo / TC-SST Parts | 567 | 567 | 0 | 0 | 0 |
| Ford Taurus: SHO Turbo / Intercooler Parts | 546 | 541 | 2 | 0 | 3 |
| Pontiac Grand Prix: GTP Supercharger Accessories | 415 | 376 | 13 | 0 | 26 |
| Mazda CX-7: Turbo Intercooler | 372 | 143 | 200 | 29 | 0 |
| Ram 2500 (Cummins candidates): Cummins Parts | 361 | 284 | 69 | 8 | 0 |
| Mini Cooper (R50/R53): Supercharger | 299 | 160 | 106 | 33 | 0 |
| Hyundai Veloster: Turbo Front Bumper + Grille | 218 | 150 | 60 | 0 | 8 |
| Hyundai Veloster: Turbo Parts | 218 | 150 | 60 | 0 | 8 |
| Lexus GS300 / GS400 / GS430: 2JZ-GE Accessories / Harness | 213 | 30 | 183 | 0 | 0 |
| Subaru Forester: XT Hood Scoop | 206 | 173 | 2 | 0 | 31 |
| Dodge Caliber: SRT-4 Recaro-style Seats | 203 | 203 | 0 | 0 | 0 |
| All 61 rows | 19,447 | 12,331 | 3,349 | 803 | 2,964 |

Of the 12,331 that are gone, 3,533 had been shown without any label, as fitting,
and 109 as confirmed (75 Fusion Sports with the plain 3.5, 9 Grand Prix GXPs,
8 Vibes with the 2.4, five 3000GTs, four Stealths, three Veloster Ns, three
Focuses, two old SHOs); the other 8,689 said "if equipped".

Seen, not changed:

- 193 plain MINI Coopers and 10 four-cylinder Metros are left with no confirmed
  part. The MINI entry (2002-13) has nothing else that is not an option. The
  biggest gap for the parts workstream.
- BMW 3 Series "MAF (M54)" 1999-2005: the 1999-2000 sixes and the
  four-cylinders were not checked.
- "Denali Grille / 6.2 Accessories": the 6.2 came in 2007; the grille is right,
  the name promises too much before.
- The Escape's 1.5 EcoBoost has a turbo and no row.

### 36.6 Another make's parts

Found on the way: the Scion xD entry listened to the bare word "xd", which is
in every "xDrive". 113 BMWs of 2008-14 carried Scion xD rows (four Alpinas
nothing else). It now needs "scion xd". "Mercedes-Benz / Benz E-350" (one car)
matched the Ford vans; the Econoline entry now has `not_with` for it. A pass
over the whole published inventory found no other entry matching a foreign make,
except listings whose make the yard itself has wrong (Plymouth Compass, Jeep
Nitro), where the parts are the right ones.

**Tests.** `test_parts_gaps.py` §36: 86 sample cars; a guard that fails when a
new row names an engine without a line or a written reason; the form of every
line; the glued trims.

## 37. The basics on every car, and none a car can't have (2026-12-23, hub)

**Why.** Three gaps on the 2026-12-23 02:49Z data (329,591 cars):

- 12,261 cars showed no parts at all: their model has no entry, or no row for
  the year.
- 3,987 cars showed nothing but "if equipped" rows (Audi A4 848, Chrysler
  Pacifica 406, MINI Cooper 402, Toyota Highlander 401, Lexus RX 365, BMW X3
  300, ...).
- 202 entries with 75,469 cars lacked at least three of the seven consensus
  basics (alternator, starter, gauge cluster, climate panel, window regulator,
  window switch, engine/body computer). On the other side, hybrids and electric
  cars listed an alternator, a starter or a fuel pump they don't have.

### 37.1 Hybrids and electric cars

`_powertrain()` replaces the word test of §22.10 (which looked for "hybrid" in
the name, trim or series, so it missed Volts, C-Maxes, plug-in Fusions, Leafs
and the "HEV" of Ford's decodes).
It reads the name, the engine the site shows ("Electric", "2.0L 4-cyl Electric")
and the decode:

| Result | Rows |
|---|---|
| electric | no alternator, starter, A/C compressor, fuel pump, radiator fan, engine or gearbox computer, cluster, turbo, intake or exhaust row |
| hybrid, plug-in | no alternator, starter or belt A/C compressor (§22.10), but for the exceptions below |
| GM eAssist, 2012-16 2.4 | no alternator or belt A/C row; keeps the starter |
| the VIN pattern lists hybrid and gas trims together | the three rows become "if equipped" |

- Honda: the starter exception now has years. Civic 2003-15, Accord 2005-07,
  Insight 2000-14 and CR-Z 2011-16 are IMA cars (§22.10). In the 2014+ Accord
  Hybrid ["the generator starts the engine"](https://techinfo.honda.com/rjanisis/pubs/OM/AH/A3D42525IOM/enu/details/driving_i-mmd.html),
  so it loses the starter row.
- eAssist: the motor/generator takes the alternator's place and the conventional
  starter stays ([cars.com, 2012 LaCrosse](https://www.cars.com/articles/2012-buick-lacrosse-with-eassist-first-drive-1420663162795));
  every 2.4 LaCrosse has it ([Autoblog](https://www.autoblog.com/2010/11/16/2012-buick-lacrosse-eassist-achieves-up-to-37-m/)).
  Regal, Malibu and Impala: VIN position 8 is R. Whether its A/C compressor is
  the gas car's was not checked, so the row goes (as for BAS in §22.10).

### 37.2 Generation years that were missing

Rows of these entries ran across a redesign: S-Class ("fits 1992-2020"; now
2000, 2007, 2014), Prius (2010, 2016, 2023), Volvo V70 XC / XC70 (2001), Vibe
(2009, as the Matrix), Passport (1998, as the Rodeo), Hyundai Genesis (2015),
Touareg (2011), Geo Metro (1995), MINI (2014; Clubman 2016). Four overlay
entries said "1990-2026" and get their US run: Saturn Aura 2007-09, Touareg
2004-17, VW Eos 2007-16, Lexus LS 460 2007-17.

### 37.3 Dashboards

A gauge cluster or climate panel does not fit across a new dashboard, and many
came mid-generation (Grand Caravan 2011, Fusion 2010, Silverado 2003).
`DASH_BREAKS` cuts these two rows there, on 26 model names. It only ever shortens a
span. Basis: general model history, no source line per year. The Parts tab,
which goes by whole generations, now carries a note on both categories.

### 37.4 MINI

"MINI Cooper" ran to 2013 and did not know Pick-n-Pull's "Hardtop"; Clubman,
Convertible, Coupe, Roadster and Paceman had no entry. The hatch now runs
2002-24 (its Xenon and sunroof rows still end in 2013), the others have an entry
with the basics only.

### 37.5 The basics, without years

187 entries get the basics they lack (`_BASICS_KEYS`), for the years no row of
their own covers. A model with no entry gets them when its VIN decode names an
engine and a normal car body (`_basics_entry`), from 1988 on.

- **They name no years** (`no_span`, no "fits" on the card). The rows say that
  this car has the part. That one number fits a whole generation is a different
  claim, which nobody checked for these models; it is why §26.4 (Sonic) and §27
  (Xterra) left the rows out. The Parts tab treats a missing span as no claim.
- **Basis:** the seven categories and their bands are the ones of
  `consensus_parts_research.md`; that a fuel-injected car has them is the basis
  per car. Exceptions are 37.1.
- **Power windows** are plain only where every US trim had them (luxury makes and
  the models listed as such, or from the year in the table: Legacy 2000, Sebring
  2001, Compass 2017, ...). For the rest, and for every model without an entry,
  the regulator and the switch are "if equipped" and add $0. Checked:
  [2003 Neon SE](https://www.kbb.com/dodge/neon/2003/specs) optional,
  [2001 PT Cruiser](https://edmunds.com/chrysler/pt-cruiser/2001/st-100000726/features-specs)
  standard.

### 37.6 Before and after

Every one of the 329,591 published cars through `match_vehicle`, old (d89665eb2)
against new:

| | Before | After |
|---|---|---|
| Cars without any part | 12,261 | 4,115 |
| Cars with "if equipped" rows only | 3,987 | 0 |
| Rows gone (all on hybrids and electric cars) | | 1,483 |
| New rows (555,726 of them name no years) | | 555,889 |
| "Fits" spans shortened | | 78,578 |

- 1,483 rows gone: 662 alternators, 416 starters, 315 A/C compressors, 90 others.
  Insight 118 cars, Escape Hybrid 117 (listed as plain Escape), Volt 103, C-Max 92,
  Malibu Eco 77, LaCrosse 65, Fusion Hybrid/Energi 53.
- No price band and no "if equipped" label changed on an existing row.
- The 4,115 left have no usable decode, no engine in it, or are older than 1988.
- 36,220 cars rank higher: the best confirmed part of a car that had none, or
  only cheap ones, is now the cluster or the engine computer ($110).

**Also fixed:** the trim badges GXP (Grand Prix), R/T (Stealth) and GT (Tiburon),
which §36 would have taken from 15 cars, stay as labels (`NOTABLE_TRIM_LABELS`).

**Tests.** `scraper/test_basics.py`; the §15, §25, §27 and §29 checks in
`test_parts_gaps.py` now look at rows that name years.

## 38. Body years for the other model names (2026-12-23, hub)

The Parts tab offers a donor of the same name when both model years sit in one
body window (`MODEL_GENERATIONS`). 1,841 names had no window at all: 49,477 of the
329,492 listed cars with a model year.

### 38.1 How it reads

- `scraper/model_generations.txt`, one line per car: make, names joined by ";",
  windows, basis. 952 names; with `MODEL_GENERATIONS` 1,212 rows. 72 older rows
  were corrected on the way.
- Names on one line are the same car under another spelling or badge.
- The import stops on a line without a basis or with a window that is no span.
  The lint refuses one name in both places, and two spellings that the app
  squashes to one with different years.
- `interchange.json` grows from 738 to 785 KB (limit 1,300).

### 38.2 A year with two bodies has no window

When 10% or more of the cars whose VIN tells carry the other body, the year is left
out: 1,587 cars, 217 names. The largest: Versa 2012 (363), F-250 1997 and 1999
(137), Jetta 1999 and 2005 (128), Tahoe 2000 (107), Optima 2006 (60), 328i 2012 (54),
Yukon 2000 (50), Compass 2017 (43). The tab says "check" for these. Counted on the
VINs of the listed cars and 656,000 decodes. Most Ford VINs do not show the body;
those rows rest on the model history alone.

### 38.3 Result

| | Before | After |
|---|---|---|
| Cars without any window | 49,477 (1,841 names) | 1,639 (894 names) |
| Year outside every window | 1,221 | 1,587 |

Left without: Mercedes 300 (59 cars, many bodies under one name), LeBaron (46), and
names with a handful of cars each.

## 39. Two bodies under one name in one model year (2026-12-23, hub)

Parts go by model year, so a car whose maker sold the old body on beside the new one
got the new body's rows: a 2014 Rogue Select the 2014 Rogue's headlights. The VIN
names the body. `_CARRYOVER_RULES` in `junkyard_scraper.py` holds one rule per body;
`_carryover_body` applies it in the scan, in `rebuild_from_cache.py` and in
`dry_run_match.py`.

- A VIN counts only when its tenth character fits the model year.
- The name changes only to one that contains the yard's ("Rogue" -> "Rogue Select"),
  so saved watches keep their cars (rule 6). One exception, by VIN only: a new-body
  2007 truck that a yard calls "Classic" (6 cars) is named Silverado 1500 / Sierra
  1500, which a watch on "Classic" then no longer finds.
- A car listed under its own name ("Cruze Limited") needs no VIN.

### 39.1 The rules

Cars = renamed, or given other rows under the same name, in the 05:08 UTC scan.
Positions count from the VIN's first character. Every pattern was run against the
listed cars and 656,000 decodes and hit no other body of that model.

| Listed as | Years | VIN | Body | Cars |
|---|---|---|---|---|
| Rogue | 2014-15 | 5-6 `S5` | Rogue Select | 34 |
| Versa | 2012 | 5-6 `C1` | hatch (the sedan was new) | 133 |
| Altima | 2013 | 4-6 `AL2`, `BL2` | coupe | 23 |
| G35 | 2007 | 5-6 `V5` | coupe | 10 |
| Yaris | 2012 | 4-5 `BT` | sedan (the hatch was new) | 13 |
| Impreza | 2012-14 | `JF1GR`/`JF1GV`, 6 `7` / `8` | WRX / STI | 10 |
| Cruze | 2016 | 4 `P` | Cruze Limited | 41 |
| Malibu | 2016 | 4 `1` | Malibu Limited | 12 |
| Malibu | 2004-05, 2008 | 4 `N`; 4-5 `ZS`, `ZT` | Malibu Classic | 51 |
| Classic | 2004-05 | none needed | Malibu Classic | 101 |
| Impala | 2014-16 | 4 `W` | Impala Limited | 42 |
| Aveo | 2004-11 | `KL1T`, 6 `6` | hatch, Aveo5 | 148 |
| Tahoe, Yukon | 2000 | 8 `R` | 1995-99 body (Denali: `1GKEK63R`) | 24, 20 |
| Acadia | 2017 | 4-5 `KR`, `KV` | Acadia Limited | 4 |
| Silverado / Sierra 1500 | 2007 | 8 `VZTBN`, or V6 (39.2) | Classic | 36 / 23 |
| Silverado / Sierra 2500, 3500 | 2007 | 8 `UGD` | Classic | 7 |
| CTS | 2014-15 | 4 `D` | coupe and wagon | 5 |
| F-150 | 2004 | 6 `0`/`1`, 7 `7`/`8` | F-150 Heritage | 12 |
| Explorer | 2001-03 | 5 `U`, 6 `6`/`7`, 7 `0` | Explorer Sport | 57 |
| Explorer | 2001-05 | 5 `U`, 6 `6`/`7`, 7 `7` | Explorer Sport Trac | 36 |
| Ram 1500, Dodge 1500 | 2019-24 | 5 `R`, 6 `6`/`7` | 1500 Classic | 8 |
| Compass | 2017 | `1C4` | 2007-16 body | 27 |
| Montana | 2005 | 8 `L` | Montana SV6 | 16 |
| Sonata / Optima | 2011-15 / 16 | `KMHEC4A4` / `KNAGM4AD`, `KNAGN4AD` | Hybrid (vPIC: "Strong HEV") | 111 / 115 |
| Tiguan | 2018 | `WVG` | Tiguan Limited | 1 |
| Golf; Golf, GTI, Jetta | 2006; 1999 | 7-8 `1J`; `1H` | Mk4; Mk3 | 3; 3 |
| A4 | 2009 | 7-8 `8H` | Cabriolet | 13 |
| BMW 3 Series | 2012-13; 1999 | `WBAD`, `WBAK`; `WBAB` + `FGJK` | coupe, convertible | 24; 9 |
| C-Class / E-Class / CLK | 2015 / 2003 / 2003 | 4-5 `GJ` / `JH` / `LK` | coupe / wagon / Cabriolet | 3 / 1 / 11 |
| Discovery, 9-3 | 1999, 2003 | `SALJ`, 4 `D` | Series I, convertible | 3, 5 |
| S40 | 2004 | 4-5 `VS` / `MS` | old / new | 8 / 9 |
| Jetta | 2005 | 7-8 `1K` | new body | 60 |
| Optima, Spectra | 2006, 2004 | `KNAGE`, `KNAFE` | new body | 29, 19 |
| F-250 | 1997; 1999 | 6-7 `25`, `26`; `20`, `21` | heavy duty; Super Duty | 19; 47 |
| F-250 | 1997-99 | 6-7 `27`, `28` (every 1998) | light duty, the F-150 body | 60 |
| Elantra | 2009-12; 2013-17; 2013-14 | `KMHDB8`/`C8`; `D25`/`D35`; `DH6` | Touring; GT; Coupe | 41; 19; 7 |
| Genesis | 2010-16 | `KMHHT6`, `KMHHU6` | Genesis Coupe | 26 |

### 39.2 2007 trucks with the 4.3 V6

The engine letter tells the two 2007 bodies apart, except X, which both had. The
serial number does it: Classics run from 100001, the new body from 500001. In the
decodes 224 of 225 trucks with an old-body engine are below 500000 and all 534 with a
new-body engine are above. That splits the 133 V6 trucks 100 to 33. Pick Your Part
calls every V6 Silverado of 2007 a Classic; five of its new-body trucks had the old
body's rows.

### 39.3 Rows of their own

- **F-250 light duty 1997-99:** the F-150's 1997-2003 rows, cut to 1997-99. Headlight
  listings pair the two and leave the Super Duty out
  ([American Trucks](https://www.americantrucks.com/f150-g2-crystal-headlights-111460.html),
  [eBay](https://www.ebay.com/b/Speed-Daddy-Headlight-Assemblies-for-1997-Ford-F-250/33710/bn_7090300582)).
  No Ford source found.
- **Explorer Sport 2001-03** and **Sport Trac 2001-05 / 2007-10:** lamps, mirrors and
  the basics only. The Sport's headlight (FO2503170) is sold with the Sport Trac's, not
  with the 2002+ Explorer's
  ([Sport](https://by.ebay.com/b/Headlight-Assemblies-for-2001-Ford-Explorer-Sport/33710/bn_7064711933),
  [Sport Trac](https://bo.ebay.com/b/Headlights-for-Ford-Explorer-Sport-Trac/33710/bn_1380548)).
- **Montana** ends at 2005; the SV6 body 2005-09 has its own rows.
- **Mercedes CLK** rows are cut at 2003 (`GENERATION_BREAKS`).

### 39.4 Before and after

All 329,506 cars of the 05:08 UTC scan, old code (8e8ca18fc) against new: 1,038 cars
renamed, 3,047 with other rows, all of them on models named above. No car lost its
list, none matches two entries. The best confirmed part is worth more on 147, less on
114, the same on 2,786.

### 39.5 Tests and what stays open

- `scraper/test_carryover_bodies.py`: a car for each of the 65 rules, 45 cars of the
  year's other body that must stay as they are, cars without a VIN or with a VIN of
  another year, and six cars through the scan step. A new rule needs a car there.
  `test_interchange.py` checks the body years (§38).
- The app does not know the body of a car that keeps the plain name (Versa hatch,
  Tahoe 2000), so those years have no window (38.2).

## 40. Parts that only some cars of a model had (2026-12-23, hub)

An audit of every row against rules 3 and 4. Rows like "Transfer Case", "Convertible
Top Motor" or "Power Sliding Door Motor" stood on every car of the model as certain
and set its value. `_SOME_CARS_ROWS` in `junkyard_scraper.py` now says per row (161
rows) which cars had it.

### 40.1 Gearboxes out (rule 4)

Removed: "CVT Transmission" (Versa, 2,440 cars, its best part at $505) and four BMW
rows that sold the gearbox with pedals and shifter (E36, E46, both M3). Pedals,
shifters and the Focus's gearbox computer stay; a gearbox or engine row now fails
`test_some_cars_rows.py`.

Whole transfer cases (TrailBlazer, X5, Astro, Samurai, Tracker, 4x4 Pathfinder parts)
stay, on 4WD cars only. Rule 4 does not name them. The owner may see that differently.

### 40.2 Which cars, and how we know

| Gate | Read from | Result |
|---|---|---|
| 4WD, two-door, convertible, manual | NHTSA decode | other cars lose the row; no decode: "if equipped" |
| trim (`_came_on`) | decode or the yard's own name | standard trims certain, trims without it lose the row, the rest "if equipped" |
| `vin_is` | the VIN's letters | Crown Victoria `P71`/`P7B` = Police Interceptor |
| every car (`_ALL`) | equipment list | certain, only in the years the list names |
| nothing tells | | "if equipped", $0 |

Equipment lists read (Consumer Guide's used-car pages, standard and optional equipment
per year and trim):

- **Power sliding doors.** Odyssey: EX and up, never LX ([1999-04](https://consumerguide.com/used/1999-04-honda-odyssey/),
  [2005-10](https://consumerguide.com/used/2005-10-honda-odyssey/), [2011-15](https://consumerguide.com/used/2011-15-honda-odyssey/)).
  Sienna: XLE and Limited from 2004, SE from 2011, LE from 2013
  ([2011-15](https://consumerguide.com/used/2011-15-toyota-sienna/)). Grand Caravan: none before 2001, then ES,
  SXT/EX, SXT, Crew and R/T; never the C/V ([2001-04](https://consumerguide.com/used/2001-04-dodge-caravan/)).
  Town & Country: EX, LXi, Limited, later Touring, all 2011-13
  ([2001-04](https://consumerguide.com/used/2001-04-chrysler-town-country/)).
- **Power liftgates.** Traverse LTZ, from 2011 also 2LT
  ([2009-15](https://consumerguide.com/used/2009-15-chevrolet-traverse/)); Acadia SLE-2, SLT, Denali from 2010;
  Enclave all to 2014; QX56 all; MDX all 2010-14.
- **4WD.** Liberty: a floor lever to 2007, a switch from 2008
  ([owners' guide](https://lr.eu.psf.lt/r/JeepLiberty/comments/sft4ti/transfer_case_guide),
  [jeepkj.com](https://www.jeepkj.com/goto/post?id=644690),
  [systems list](https://jeep.fandom.com/wiki/Jeep_four_wheel_drive_systems)). Pathfinder:
  the motor 2005-12, "if equipped" 2001-04, none before or after
  ([2005-12](https://consumerguide.com/used/2005-12-nissan-pathfinder/)). Every Q5 is AWD
  ([2009-14](https://consumerguide.com/used/2009-14-audi-q5/)), every Discovery 4WD
  ([1999-04](https://consumerguide.com/used/1999-04-land-rover-discovery/)), every GX 4WD (33 of 33 decodes),
  every X5 2004-13 AWD (440 of 440).
- **Air springs.** Crown Victoria and Grand Marquis: Watt's linkage on all from 1998
  ([Panther platform](https://handwiki.org/wiki/Engineering:Ford_Panther_platform),
  [Marauder forum](https://mercurymarauder.net/forums/archive/index.php/t-29563.html)).
  Town Car: rear air springs on all 1990-2011, row unchanged
  ([Strutmasters](https://strutmasters.com/products/1990-2011-lincoln-town-car-rear-air-suspension-conversion-kit-fa1r0)).
- **Roof racks.** Xterra all 2001-08 ([2005-14](https://consumerguide.com/used/2005-14-nissan-xterra/)), Forester all
  2000-08, Outback wagons 2000-04 and all 2010-14, Vibe all 2003-08 (row added to the
  Vibe's own entry; [2003-08](https://consumerguide.com/used/2003-08-pontiac-vibe/)).
- **Focus.** Fog lights: SES 2008-11, SE and up 2012, Titanium and ST from 2013. DCT
  computer: certain on the 2012 SEL, never on ST, RS or a manual, else "if equipped"
  ([2012-15](https://consumerguide.com/used/2012-15-ford-focus/)).
- **Z4.** Folding hardtop on all 2009-16 ([2009-14](https://consumerguide.com/used/2009-14-bmw-z4/)).

Not sourced: Patriot rails 2015-17 and everything after the lists end are "if
equipped"; the Z4 from 2019 has no roof-motor row (soft top, from memory).

### 40.3 Names

"Heated", "chrome" and "power" came out of mirror and grille names that stood on every
car ("Side Mirrors (heated, pair)" is now "Side Mirrors (pair)", "Chrome Grille" on the
300 is "Front Grille"). Prices unchanged.

### 40.4 Engine rows

T100 "3RZ" only on the 2.7 (VIN characters 4-5 `UD`, `JM`), Hardbody "KA24E" only on the
1990-97 four-cylinder (`S`), Prelude "H22" only on the VTEC (`BB1`, all from 1997), the
E46 air-flow meter from 2001 (M54). Basis: EPA engine table plus decodes.

### 40.5 "Spot it" tips

47 new `VERIFY_HINTS`, so nearly every part that became "if equipped" says how to tell
at the car ("Door buttons up front or on the door pillar. No buttons: the doors are
manual.").

## 41. "Fits" stays inside the car's own body (2026-12-23, hub)

On 13,329 cars a part claimed years of another body: a 2013 Chrysler 200 "2011-2017", a
1997 Sentra "1995-2006". The Parts tab offers a donor when the years match, so those
were false "Likely" donors.

- `match_vehicle` now cuts every row at the body years of the car's own name
  (`_own_body_years`, from `model_generations.txt`, §38): from the year after the body
  before it to the year before the next one. The years between stay in, because a name
  can end while the body goes on (the 328i of 2000 became the 330i).
- Pauses in which nobody could buy the model are breaks too: TrailBlazer 2010-20,
  Colorado 2013-14, Pacifica 2009-16, Regal 2005-10, Insight, Thunderbird, Monte Carlo,
  Ridgeline, Z4, MR2, Sable, XJ.
- New breaks: Prizm 1993/1998, I30 2000, V70 2001/2008, XJ 1998/2004/2011.
- 2006 BMW 325Ci and 330Ci (`WBABD`, `WBABW`) are the old body and take the 2005 rows
  (`_CARRYOVER_RULES`, §39).
- The heavy-duty F-250 kept its 1992-96 body in 1997.

### 41.1 Before and after (§40 and §41 together)

All 328,696 cars of the 19:23 UTC scan, old code (861d4c554) against new:

| | Cars |
|---|---|
| lost their list, gained one, or match two entries | 0 |
| lost a part they never had | 11,569 |
| a part is now "if equipped" | 49,463 |
| a part is now confirmed by the VIN or the listing | 10,155 |
| years corrected | 18,188 |
| best confirmed part worth less / more | 28,434 / 16 |

Rows that still reach into another body: only the carry-over cars of §39, on purpose.
24 old vans and trucks (F-350 1980-87, Astro and Safari 1986-87) have "if equipped"
rows only.

`scraper/test_some_cars_rows.py`: rule 4 by name, a gate for every row that names 4WD,
a roof, two doors or a manual, 68 sample cars, and all 1,212 model names against their
body years.

### 41.2 Open

- Cars that take another model's rows through their name: Versa Note 316, Outlander
  Sport 204, Range Rover Sport 201, Montero Sport 150, Elantra GT 131, Elantra Touring
  114, Prius C 73, Accord Crosstour 58, Rogue Sport 51, Elantra Coupe, Prius V, Evoque
  and smaller ones. Done in §42.
- Names that hit two entries: C/K Suburban about 93, Civic del Sol 13. Done in §42.3.

## 42. Cars that only share a word of their name (2026-12-23, hub)

"Versa Note" took the Versa sedan's rows, "Rogue Sport" the Rogue's, "Prius C" the
Prius', "City Express" the full-size Express van's: another car's years, trims and
parts. Each has rows of its own now (`_own_body_entries`): headlights, mirrors and tail
lights, the seven basics, the parts named below, and the rows a federal rule puts on
every car. The lamps are cut where the car was restyled. Nothing is said about the model
it shares the word with.

### 42.1 The cars, and the basis of each

"?" = ships "if equipped". Equipment by trim is from the linked Consumer Guide page
where there is one. Price bands are those of the same part elsewhere in the table.

| Car | Years | Lamps cut | Sure on every one | "If equipped" | Basis |
|---|---|---|---|---|---|
| Nissan Versa Note | 2014-19 | 2017 | A/C, mirrors | power windows (not on the S), navigation | [equipment](https://consumerguide.com/used/2014-nissan-versa-note/), 2017 front and rear: [Nissan](https://usa.nissannews.com/en-US/releases/release-c4f7631c42ad4d96af655e5df55d1760-us-2017-nissan-versa-note-press-kit), [KBB](https://www.kbb.com/car-news/2017-nissan-versa-note-refreshed) |
| Nissan Rogue Sport | 2017-22 | 2020 | | A/C, leather, navigation; AWD unit by drivetrain | AWD on every grade: [Nissan](https://usa.nissannews.com/en-US/releases/nissan-announces-u-s-pricing-for-new-2017-rogue-sport); SL: [Carvana](https://www.carvana.com/buy/2017-nissan-rogue-sport/); 2020: [Nissan](https://usa.nissannews.com/en-US/releases/2020-nissan-rogue-sport-adds-new-front-end-styling-interior-enhancements-and-standard-nissan-safety-shield), [Carscoops](https://www.carscoops.com/?p=1768838) |
| Nissan NV200 | 2013-21 | | A/C, windows | power mirrors (SV) | [equipment](https://consumerguide.com/used/2013-14-nissan-nv200/) |
| Chevrolet City Express | 2015-18 | | | mirrors, windows, A/C | the NV200 sold by Chevrolet; trims not checked |
| Mitsubishi Outlander Sport / RVR | 2011-24 | 2016, 2018, 2020 | A/C | rails, alloys, navigation; AWD unit by drivetrain | [equipment](https://consumerguide.com/used/2011-14-mitsubishi-outlander-sport/); [2016](https://www.autoblog.com/2015/11/19/2016-mitsubishi-outlander-sport-la-2015/), [2018](https://www.autoblog.com/2017/04/05/2018-mitsubishi-outlander-sport-refresh/), [2020](https://media.mitsubishicars.com/releases/mitsubishi-motors-what-s-new-for-2020), [bulletin](https://static.nhtsa.gov/odi/tsbs/2019/MC-10164841-9999.pdf) |
| Mitsubishi Montero Sport | 1997-2004 | 2000 | A/C from 2000 | A/C to 1999, rails, sunroof, leather | [equipment](https://consumerguide.com/used/1997-04-mitsubishi-montero-sport/); 2000: [Cars.com](https://www.cars.com/articles/2000-mitsubishi-montero-sport-whats-new-1420687108826), [Edmunds](https://www.edmunds.com/mitsubishi/montero-sport/2000/review). No inclinometer pod, Super Select shifter or rear locker row: those were the Montero's |
| Range Rover Sport | 2006-13, 2014-22 | 2010, 2018 | A/C, wheels; air suspension to 2013 | air suspension from 2014 (steel springs on some), sunroof, cooled seats | [2006-09](https://consumerguide.com/used/2006-09-land-rover-range-rover-sport/), [2010-13](https://consumerguide.com/used/2010-13-land-rover-range-rover-sport/); air suspension "standard on the HSE" in 2019: [Consumer Guide](https://blog.consumerguide.com/range-rover-sport-hse-p360/); 2010: [Carvana](https://www.carvana.com/buy/2010-land-rover-range-rover-sport/), [Cars.com](https://www.cars.com/articles/2009/04/2010-land-rover-range-rover-sport-at-2009-new-york-auto-show); 2018: [Carscoops](https://www.carscoops.com/2017/10/2018-range-rover-sport-lineup-revealed.html), [Carbuyer](https://www.carbuyer.co.uk/news/160586/2018-range-rover-sport-launches-with-plug-in-hybrid-option) |
| Range Rover Evoque | 2012-19, 2020-25 | 2016 | A/C | leather, navigation, liftgate; AWD unit by drivetrain | [equipment](https://consumerguide.com/used/2012-14-land-rover-range-rover-evoque/); 2016: [Cars.com](https://www.cars.com/articles/2016-land-rover-range-rover-evoque-first-look-1420668844269/), [CAR](https://carmagazine.co.uk/car-news/first-official-pictures/land-rover/range-rover-evoque-2016-model-year-update-official-details). Coil springs, so no air suspension row: [CarExpert](https://www.carexpert.com.au/land-rover/range-rover-evoque/handling-and-mechanics), [Land Rover part](https://parts.landrovercary.com/oem-parts/land-rover-coil-spring-lr024490) |
| Land Rover Discovery Sport | 2015-19, 2020-25 | | | A/C; AWD unit by drivetrain | 2020 is a new platform: [Autoblog](https://www.autoblog.com/2019/05/21/2020-land-rover-discovery-sport-new-platform-48-volt-hybrid/), [Land Rover](https://media.jaguarlandrover.com/en-us/news/2019/05/land-rover-announces-new-refined-versatile-2020-discovery-sport) |
| Hyundai Elantra GT | 2013-17, 2018-20 | 2016 | A/C | sunroof, leather, navigation, alloys | [equipment](https://consumerguide.com/used/2011-14-hyundai-elantra/); 2016: [WardsAuto](https://www.wardsauto.com/hyundai/hyundai-elantra-gt-gets-refresh), [Hyundai](https://prnewswire.com/news-releases/2016-hyundai-elantra-gt-sports-refreshed-look-and-new-tech-300035061.html) |
| Hyundai Elantra Touring | 2009-12 | | | A/C, sunroof, rails, alloys | [equipment](https://consumerguide.com/used/2007-10-hyundai-elantra/) |
| Hyundai Elantra Coupe | 2013-14 | | A/C | sunroof, leather, navigation, alloys | [equipment](https://consumerguide.com/used/2011-14-hyundai-elantra/) |
| Honda (Accord) Crosstour | 2010-15 | 2013 | A/C | sunroof, leather, navigation; AWD unit by drivetrain | [equipment](https://consumerguide.com/used/2010-15-honda-accord-crosstour/); 2013: [Cars.com](https://www.cars.com/articles/2012/11/2013-honda-crosstour-first-look), [Guideautoweb](https://mobile.guideautoweb.com/en/articles/18204/honda-releases-2013-honda-crosstour-details) |
| Toyota Prius C | 2012-19 | 2015, 2018 | battery, inverter, inverter pump | navigation | [equipment](https://consumerguide.com/used/2012-15-toyota-prius-c/); [2015](https://pressroom.toyota.com/toyota-2015-prius-c-pricing/); 2018: [Toyota](https://pressroom.toyota.com/2018-toyota-prius-c-toyota-most-affordable-hybrid-delivers-new-exterior-design-style-2018/), [Toyota Canada](https://media.toyota.ca/en/releases/2017/striking-nimble-advanced-and-efficient-the-2018-toyota-priusc.html) |
| Toyota Prius V | 2012-17 | 2015 | battery, inverter, inverter pump | navigation, sunroof | [equipment](https://consumerguide.com/used/2012-15-toyota-prius-v/); [2015](https://pressroom.toyota.com/toyota-2015-prius-v-restyled/) |
| VW Golf SportWagen / Alltrack | 2015-19 | 2018 | | sunroof | 2018: [Cars.com](https://www.cars.com/articles/volkswagen-refreshes-2018-golf-1420694959229/), [Carscoops](https://www.carscoops.com/2017/04/2018-vw-golf-facelift-family-including.html) |
| VW Jetta SportWagen | 2009-14 | 2010 | | sunroof | 2010: [Velocity Journal](https://velocityjournal.com/journal/2010/volkswagen/21460/whatsnew.html), [Cars.com](https://www.cars.com/articles/2010-volkswagen-golf-at-2009-new-york-auto-show-1420663249619) (the new nose; the lamp itself is not named) |
| Chevrolet Lumina APV | 1990-96 | 1994 | | mirrors, windows, A/C (standard only in 1996) | [equipment](https://consumerguide.com/used/1990-96-chevrolet-lumina-apvminivan/); 1994: [Auto Channel](https://www.theautochannel.com/vehicles/new/reviews/wk9348.html), [Cars.com](https://www.cars.com/reviews/chicagotribune-coms-view-1420689070201) |
| Scion iA, Toyota Yaris iA / Yaris sedan | 2016; 2017-20 | 2019 | | | Mazda's sedan, not the Yaris hatch. The 2019 cut is for safety |
| Toyota Corolla iM | 2017-18 | | | | the hatch, not the sedan |
| BMW 5 Series GT | 2010-17 | 2014 | | sunroof | 2014: [BMWBlog](https://www.bmwblog.com/2013/05/19/bmw-5-series-gt-facelift-world-premiere/), [BMW](https://www.press.bmwgroup.com/usa/article/detail/T0141999EN_US/the-new-bmw-5-series-sedan-and-bmw-5-series-gran-turismo) |
| BMW 3 Series GT | 2014-19 | 2017 | | sunroof | the 2017 cut is for safety |

A cut "for safety" never claims anything: it only shortens the years a lamp says it fits.

The Prius C and V have no alternator, no starter motor and no belt-driven A/C
compressor, so those rows stay away (§37.1). Their battery rows leave out the big Prius'
"swap all 28 modules": the C has 20 ([Toyota NZ](https://www.toyota.co.nz/globalassets/about-toyota/hybrid-battery-recycling-project/priu_c-nhp10-min.pdf),
[PriusChat](https://priuschat.com/goto/post?id=3090554)), the V the Prius' own pack
([Weekly Driver](https://theweeklydriver.com/reliability/batteries/toyota-prius-gen3-nimh/)).

### 42.2 Prius: no converter apart from the inverter

"DC-DC Converter" was a row of its own on every Prius. Toyota sells one "inverter assy
w/converter" ([Toyota parts](https://autoparts.toyota.com/products/product/inverter-assy-w-con-g920047150),
[bulletin](https://static.nhtsa.gov/odi/tsbs/2023/MC-10235230-9999.pdf)), so the row counted
one part twice. It is gone. The 2016-22 car had no inverter row; it has one now at
$100-200 (two units listed at $145 and $200:
[G9200-47260](https://www.ebay.com/itm/175395422249),
[G9200-47270](https://ahparts.com/buy-used/2017-toyota-prius-inverter-assembly-prime-plus-g9200-47270-g920047270/431187-1),
read as search results).

### 42.3 Names that hold two models' words

`not_with` picks one: "C1500 Suburban" is a Suburban (1988 on; the 1984-85 C10 and K20
Suburbans keep the square-body truck rows), "Civic Del Sol" a del Sol, "Legacy Outback"
an Outback, "Impreza Outback" an Impreza. Left with two entries: "Golf Except Gti" and
"Celica Supra", one car each.

### 42.4 Named by the VIN

22 new `_CARRYOVER_RULES` name the car when the yard only wrote the family's name (a
Jetta SportWagen listed as "Jetta"). Each pattern was run against all 656,250 decoded
VINs: it hits the car it names and no other of that name. 425 cars get a new name: 155
Legacy Outback, 87 Jetta SportWagen, 58 Escort ZX2, 54 Versa Note, 13 Camry Solara, 13
Prius C, 9 Explorer Sport Trac, 8 BMW 5 Series GT and smaller ones. A name only ever
grows, so a watch on "Jetta" still finds the SportWagen. Three "Lumina APV" are Lumina
sedans.

### 42.5 Before and after

All 328,696 cars of the 19:23 UTC scan, §41 (b0f963beb) against this:

| | Cars |
|---|---|
| lost their list, or match two entries | 0 |
| gained a list (NV200, Crosstour, RVR, iA, Discovery Sport) | 19 |
| lost a part they never had | 2,656 |
| a part is now "if equipped" | 547 |
| years corrected | 2,005 |
| best confirmed part worth less / more | 498 / 213 |

`scraper/test_own_rows.py` holds 32 of these cars, 14 base models that must not change
and the names of 42.3; `scraper/test_carryover_bodies.py` one car per naming rule.

### 42.6 Open

- **Rows shown for sure that the base trim lacked.** The Versa S sedan had crank windows,
  the 2007-10 Elantra GLS optional A/C, and `versa` and `elantra` show both rows as
  certain. The Consumer Guide pages list equipment by trim; go through all entries.
  Done in §43.
- Solara (566 cars), Escort ZX2 and Outback have no tail light or mirror row, as many
  others: 117,000 cars have no headlight row, 195,000 no tail light row, 169,000 no
  mirror row.
- 76 MINI convertibles and 42 Clubmans are listed as "Cooper". They show basics without
  years, so nothing is wrong; the names would help the search.
- One Versa Note listed as 2020 and one 2020 Yaris hatch (Mazda's) keep the base rows.

## 43. Power windows, power mirrors and A/C by trim (2026-12-23, hub)

A crank-window door has no window motor. The parts table still showed "Window Regulator +
Motor", "Power Window Master Switch", "Side Mirrors (power, pair)" and "A/C Compressor" for
sure on most cars, base trims included. Each now follows the car's trim:

- `scraper/standard_equipment.txt` says per parts list, item and model years which trims
  always had it ("on") and which never had it and could not order it ("not on").
- A trim that is "on", by the yard's own name for the car or by the VIN: the row is
  confirmed. A trim that is "not on": no row. Every other car: "if equipped" with a tip
  ("Window buttons in the driver's door, no cranks").
- "all" = every trim had it, the row is certain. "none" = no car of those years had it.
- `_apply_standard_equipment()` reads the file at import and stops on a line it cannot
  read, on years named twice and on a list that has no such row. **The scan does not start
  without this file**: commit the two together.

### 43.1 Where the lines come from

The equipment lists of consumerguide.com ("cg X" = https://consumerguide.com/used/X/), read
trim by trim for the model years 2000 to 2014. Rules:

- "adds to LX" carries the LX's equipment on. Power windows "(Unlimited)" or "(SR5,
  Limited)" count for those only. An item on the page's option list is never "not on".
- **A/C is never "not on":** dealers put it into base cars. "Base" is never an "on" word,
  because yards and VINs use it for anything.
- A year between two pages of the same body takes the words both share. Years of the same
  body after the last page keep the "on" words and rule nothing out ("as 2014, same body").
- Read by hand, where headings do not make words a VIN or a yard uses: Focus 2005-07, Soul,
  Sephia, Spectra, Camry 2000-01, Corolla mirrors 2001-02, B-Series, Mazda3 A/C, SX4 A/C,
  Lancer, Caravan and Voyager 2001-07, Venture, Canyon, Saturn L-Series, Golf and Jetta
  2000-02 (one heading for both cars).
- **2007-09 GM trucks:** the VIN decoder calls every half-ton "LS" or "SL" and every
  three-quarter-ton "LT" or "SLE", work trucks too. Those words count from 2010 only.

### 43.2 Lines without a page of their own

| Cars | Line | Basis |
|---|---|---|
| Econoline 2000-14, Savana 2000-23 | if equipped | Work vans came with cranks; no list found. |
| F-250 / Super Duty 2000-22 | if equipped | The XL had cranks, the Power Equipment Group was an option: [Ford-Trucks](https://www.ford-trucks.com/?p=2500), [2005 F-250 XL](https://www.autoblog.com/buy/2005-Ford-F_250-XL__4x4_SD_Crew_Cab_156_in._WB/equipment/). |
| F-150 2015-24 | on: XLT, Lariat, King Ranch, Platinum, Limited, Raptor | XL: Group 101A an option, [2015 XL](https://www.cars.com/research/ford-f_150-2015/specs/372620), [trims](https://www.buildpriceoption.com/2015-ford-f-150-trim-levels/). |
| Silverado and Sierra 2014-22, HD 2015-23 | on: every trim above the work truck | The 2014 page lists the four-door work truck. The two-door one had cranks through 2021: [The Drive, 2021](https://www.thedrive.com/news/41859/you-can-still-get-manual-crank-windows-on-the-2021-chevrolet-silverado-lineup), [2022](https://www.thedrive.com/news/43347/2022-chevy-silverado-1500-finally-ditches-manual-crank-windows-locks). |
| Silverado HD and Sierra HD 2001-14, 2007 Classics, Ram 1500 Classic | as the half-ton of the same body | Same cab. HD 2007-09 and 1999-2000: if equipped. |
| Spark 2016-22 | on: 1LT, 2LT, Activ; not on: LS | Edmunds trims [2017](https://www.edmunds.com/chevrolet/spark/2017/trims), [2021](https://www.edmunds.com/chevrolet/spark/2021/trims). |
| Renegade mirrors 2015-22 | on: Latitude, Limited | Sport only with the Power & Air Group: Edmunds [2017](https://www.edmunds.com/jeep/renegade/2017/trims), [2019](https://edmunds.com/jeep/renegade/2019/trims). |
| Wrangler 1987-2006 | none | Power windows were a new option for 2007 ([2007-14](https://consumerguide.com/used/2007-14-jeep-wrangler/)). |
| Civic A/C 2012 | on: LX, EX, EX-L, Si, Hybrid, HF | A/C on two of the sedan's three trims: [Honda](https://hondanews.com/en-US/releases/release-7173188f2d454403afef996afa921a2d-2012-honda-civic-sedan-specifications-and-features). |
| Transit Connect mirrors | on: XLT, Titanium | As the 2010-13 van. |
| Wrangler 2018-24, Ram 2019-24, Rio, Versa and Accent mirrors after 2018, Classic 2004-05 | if equipped | No list read. |

### 43.3 Before 2000

The lists read start with 2000. Older cars get the three rows "if equipped", except the
cars of `_EQUIPPED_BEFORE_2000`:

- luxury makes, whose 2000 list has it on every trim (Lexus, Lincoln, Cadillac, BMW ...);
- models whose first list of the same body has it on every trim, from that body's first
  year (Expedition 1997, Odyssey 1999, CR-V 1997, Camry Solara 1999, Passat 1998 ...);
- said on the pages: Regal 1994 windows, Century and LeSabre A/C, Durango windows from 1999,
  Quest 1999, Avalon 1995-99, Volvo S80 1999, Cougar from 1999.

### 43.4 Before and after

All 328,461 cars of the 20:59 UTC scan, §42 (3733ba41b) against this:

| | Cars |
|---|---|
| renamed, lost their list, or another row changed | 0 |
| a part is now "if equipped" | 63,904 |
| a part is now confirmed by the VIN or the listing | 17,194 |
| lost a row their trim never had (Wrangler to 2006, Civic DX, Cobalt LS, Jetta GL ...) | 1,064 |
| windows / A/C now certain, the list has it on every trim | 4,221 / 4,161 |
| best confirmed part worth less / more | 0 / 0 |

`scraper/test_standard_equipment.py` holds the reader's rules, 40 sample cars, and that no
other list calls the rows certain before 2000.

### 43.5 Open

- Certain although no list by trim was read: Chrysler 200, Trax, Mirage and Fit 2015+ (the
  text of their 2014-15 pages has the items on the base car); Rogue 2014+, Malibu and Cruze
  2016+, Sonata and Elantra after the last page (nothing read says otherwise).
- The same lists name leather, sunroof, alloys and navigation by trim. Those rows are
  "if equipped" on every car today; the trim could confirm them.

## 44. Headlights, tail lights and side mirrors (2026-12-24, hub)

Of 328,461 cars, 121,535 had no headlight row, 199,194 no tail light row and 173,011 no
mirror row: the 2011 Avenger, the 2002 Ranger, most trucks and vans. The parts were always on
the car; what was missing were the years one lamp fits.

- `scraper/lamp_years.txt` names those years: 347 parts lists, 769 lines, one line per list
  and part. `_apply_lamp_rows()` reads it at import and stops on a line it cannot read, on
  years named twice and on a list that does not exist. **The scan does not start without
  this file**: commit it together with the scraper.
- A year in which a list already has a row of the kind keeps that row; the new one fills only
  the other years. Names and prices are the three rows of `_GENERIC_LAMP_ROWS` (headlights
  $40-110, tail lights and mirrors $35-100).
- Mirrors: whether they were power follows `standard_equipment.txt` (443 new items, read by
  the rules of 43.1). A year it does not name says "if equipped".
- The Parts tab now names the body style for tail lights too: sedan, coupe, hatch and wagon
  differ, and so do stepside and fleetside beds (data in `interchange.json`).

### 44.1 When two years count as one lamp

Only with a source. In the order used:

1. **A carmaker's part number** whose catalog years span the whole run (our crawl, branch
   `oem-raw`; the number stands on the line). Bulbs, sockets and brackets do not count.
2. **guide:** a consumerguide.com page goes through these years one by one and names no
   change of the lamps.
3. **facelifts §17:** our table of facelift years looked at this body.
4. **shop listings:** aftermarket fitment, links in 44.3.
5. **body**, mirrors only: one body, cut where the mirrors changed inside it (signals in the
   housing, another shape). This is the weakest basis; 14,300 cars rest on it alone.
6. **one year:** nothing found, so the row names the car's own year and claims no more.

A window also ends at every facelift year the table knows and never crosses a new body. When
in doubt it ends: a short window hides a donor, a long one would name a wrong one.

### 44.2 Sealed beams

An all-glass sealed beam is a bulb, there is no lamp to pull. Until June 1983 the US allowed
nothing else ([NHTSA](https://www.nhtsa.gov/interpretations/1984-13)). Cars that kept them
later have no headlight line. Where only the base trim had them the line says "some trims"
and the row "if equipped": S-10 and Sonoma 1994-97, Blazer and Jimmy 1995-97, Astro and
Safari 1995-2005, C/K, Tahoe, Yukon and Suburban to 1999, the carry-over 2000 trucks, Express,
Savana and Econoline, Super Duty 1999-2007 ([Ford-Trucks](https://www.ford-trucks.com/forums/1428282-headlights.html),
[Go-Parts](https://www.go-parts.com/ford-f-450-super-duty-headlights.html)), Dakota 1991-96, Saturn SC 1993-96.

Nine lists had a plain headlight row in sealed-beam years. It is gone from 392 cars, and on the
later years its "fits" now starts with the first replaceable bulb (`_SEALED_BEAMS`):

| List | Sealed beams until | Source |
|---|---|---|
| Jeep Cherokee (XJ) | 2001 (never changed) | Mopar L00H6054, "Sealed Beam ... XJ, MJ Series"; [Go-Parts](https://www.go-parts.com/garage/headlight-assembly-jeep-cherokee-1997-2001), [Quadratec](https://www.quadratec.com/products/97000_101.htm) |
| Ford Ranger | 1988 | Ford F1TZ13008C begins with 1989 |
| Ford Mustang | 1986 | [LMR, 1979-86 sealed beam](https://lmr.com/item/LRS-13007E/79-86-Mustang-Low-Beam-Headlight), [AmericanMuscle, 1987-93 kit](https://www.americanmuscle.com/oe-stock-headlight-kit-8793.html) |
| Chevrolet Caprice | 1986 | [Go-Parts, 1987-90 lamp](https://www.go-parts.com/garage/headlight-assembly-chevrolet-caprice-1987-1990) |
| Cadillac Eldorado | 1985 | [GM number 16513910 from 1986](https://www.gmpartsgiant.com/oem-1986-cadillac-eldorado-headlight.html) |
| Ford Thunderbird | 1986 | [Ford number E7SZ-13007-A from 1987](https://FordPartsGiant.com/oem-1987-ford-thunderbird-headlight.html) |
| Buick Century | 1988 | [1988 sealed beam](https://www.autopartsprime.com/p/1988-buick-century-headlight), [1989 lamp](https://autopartsprime.com/p/1989-buick-century-headlight) |
| Oldsmobile Cutlass Ciera | 1988 | [1986 sealed beam](https://www.gmpartswarehouse.com/v-1986-oldsmobile-cutlass-ciera--ls--2-5l-l4-gas/electrical--headlamp-components), [1989 lamp](https://autopartsprime.com/p/1989-oldsmobile-cutlass-ciera-headlight); 1987-88 not settled, so no row |
| Toyota Tercel | 1990 | Toyota 81110-16410, "Sealed Beam", 1987-90 |

The Blazer and Jimmy of 1995-97 came with either kind:
[GM's list for the 1997 Jimmy](https://www.gmpartsdirect.com/v-1997-gmc-jimmy--sle--4-3l-v6-gas/electrical--headlamp-components).

### 44.3 Shop listings

Read as search excerpts, not opened one by one. Our windows can be shorter than the listing.

| Lamp | The listing fits | Listing |
|---|---|---|
| Econoline tail lights | 1992-94, 1995-2002 | [Go-Parts](https://www.go-parts.com/ford-e-150-econoline-tail-lights.html) |
| Express, Savana | 1996-2002 | facelift of 2003: [Savana](https://www.wikipedia.org/wiki/GMC_Savana), [eBay](https://www.ebay.com/itm/115758977348) |
| Fiesta | 2014-19 | [Walmart](https://www.walmart.com/ip/363407907), [eBay](https://ebay.com/itm/306111757152) |
| Lancer | 2008-17 | [eBay](https://www.ebay.com/itm/257233106983), [Walmart](https://www.walmart.com/ip/697200856) |
| Enclave headlights | 2013-17 | [eBay](https://www.ebay.com/itm/336459557281) |
| Flex headlights | 2013-19 | [eBay](https://www.ebay.com/itm/168263663243) |
| S-10, Sonoma tail lights | second design from 2002 | [Go-Parts](https://www.go-parts.com/chevrolet-s10-tail-lights.html), [Dorman 1610000](https://www.summitracing.com/parts/rnb-1610000), [Anzo](https://realtruck.com/p/anzo-black-led-tail-lights/anz-311015/) |
| Yukon, Tahoe, Suburban tail lights | 2000-06 | [1A Auto](https://www.1aauto.com/chevy-gmc-passenger-side-tail-light/i/1altl00610), [Dorman 1610122](https://www.walmart.com/ip/110596385) |
| Nissan Hardbody tail lights | 1986-97 | [1A Auto](https://content.1aauto.com/nissan-d21-hardbody-pickup-pickup-driver-and-passenger-side-2-piece-tail-light-set-diy-solutions-lht07296/i/1altp00025/262377/1986) |
| Charger tail lights | 2015-23 | [Mopar 68213144AD](https://www.americanmuscle.com/mopar-charger-tail-light-assembly-68213144ad.html), [Walmart](https://www.walmart.com/ip/395507528) |

### 44.4 Before and after

All 328,461 cars of the 20:59 UTC scan, §43 (36d378865) against this:

| Row | Cars without it before | after | new: certain | confirmed | "if equipped" |
|---|---|---|---|---|---|
| Headlights | 121,535 | 14,024 | 99,610 | 0 | 8,293 |
| Tail lights | 199,194 | 11,753 | 187,441 | 0 | 0 |
| Side mirrors | 173,011 | 15,748 | 112,648 | 7,060 | 37,555 |

No car was renamed or lost its list, and no other row changed. The best confirmed part is
worth the same on every car but 24, which had none ($0 to $75).

The app loads all part lists at launch (`docs/data/inv/partsets.json`). They grow by a third
(about 330 to 450 KB on the wire): the file no longer carries `sell_notes`, which no version
of the app shows and which made up a quarter of it. `sell_at` and `rarity` are not read
either (a fifth of the file); versions before 2026-11-30 were not checked for them.

`scraper/test_lamp_rows.py` holds the reader's rules and sample cars.

### 44.5 Open

- Still without a row: 4,201 cars that match no parts list; cars with sealed beams or pop-up
  headlights; Sierra 1500 before 1999, EcoSport, Leaf, SX4, Amanti, MKT, ILX, Aztek and other
  lists nobody has read lamp years for.
- 18,974 cars have only an HID or LED headlight "if equipped" (Acura TL, DeVille, Dart, SRX,
  G35, MINI) and 39,028 only tow, folding or heated mirrors "if equipped". The regular lamp or
  mirror was still missing there: done in §45.
- Lamp rows that were there before keep their years. The same windows could cut them where
  they run over a facelift.
- Tail lights of the Grand Am differ by trim (SE, GT); the Escort wagon of 1997-99 has lamps
  of its own.

## 45. Regular headlights and mirrors next to the optional ones (2026-12-24, hub)

An HID row says "if equipped". On a car whose only headlight row it was, the list never said
that the car has headlights at all: 18,974 cars. The same with tow, folding and heated
mirrors: 39,028 cars, most of them pickups and vans.

- `_only_some_had_it()`: a lamp or mirror row that is an option **and** says so in its name
  (HID, Xenon, LED, Adaptive, Tow, Fold, Heated) no longer counts as the row of its kind. A
  year of `lamp_years.txt` puts the regular row next to it. A row that is standard on the car
  (HID on the 2009-14 TSX, §32.3) still counts, so it gets no second one.
- 512 windows more, found and cut by the rules of 44.1. By cars, headlights: part number
  15,300, facelifts 300, guide 1,600, one year 1,800; mirrors: part number 36,200, body
  1,300, one year 200. Three mirror cuts were set by hand, where the mirror changed inside a
  body: Silverado and Sierra 2003, Ram 1500 1998, Fiesta 2014.
- 60 lines more in `standard_equipment.txt` say on which trims those trucks had power mirrors
  (F-150 XLT and up, Silverado LS and LT ...). No line for the trim: "if equipped".
- **XC90:** "Headlights (clear/xenon pair)", if equipped, is now "Xenon Headlights (pair)".
  The guide lists them as an option from 2003 on ("Xenon headlights 500 425 Requires Climate
  Pkg.", later "Bi-xenon headlights 700 602"). It ends with 2014, the last year of that body.
- **Parts tab** (`pfPartRow`, website `jh-v258`): of two rows for one part the app took the
  first, which here was the HID one. A row "if equipped" now counts only when there is no
  other. 2012 LaCrosse headlights: $35-75 and 2010-2013 instead of $130-240 and 2010-2016.

All 328,461 cars of the 20:59 UTC scan, §44 (b2fa37bf6) against this:

| Row | Cars | certain | confirmed | "if equipped" | only an optional row left |
|---|---|---|---|---|---|
| Headlights | 18,974 | 18,974 | 0 | 0 | 0 |
| Side mirrors | 37,738 | 9,864 | 1,052 | 26,822 | 1,290 |

No car was renamed or lost a row (483 XC90 have the xenon row under its new name, 4 newer
ones have it no longer), and the best confirmed part is worth the same on every car.
`partsets.json` grows by 3%.

Open: where HID was standard on every trim (Acura TL and RL, Infiniti M, G and FX), our row
still says "if equipped". Rule 3 names HID as an option, so making it certain by model is the
owner's call; §32.3 did it for the TSX and the 2009-13 FX.

## 46. Lamp and mirror rows end where the lamp changed (2026-12-24, hub)

Rows that were there before §44 ran over facelifts: the 2001-2005 RAV4 headlights are two
different lamps (2001-03, 2004-05), the 2013-2019 Escape mirrors two different mirrors. The
Parts tab then called a car of the other half a likely donor.

127 cuts on 87 rows of 58 lists went into `PART_NUMBER_BREAKS`, each with its basis in the
line's comment. A cut needs two things that agree:

1. the carmakers' numbers change there (our catalog crawl, branch `oem-raw`): one number ends
   and another one starts, or
2. the buying guide (consumerguide.com) names the facelift, and a number starts or stops in
   that year, or
3. shops list two parts (46.1).

The guide alone was enough only where it names the lamps or a new nose and we hold no number
for the body: CR-V 2015, RAV4 2016, Kia Rio 2003, RL headlights 2009, Impreza 2004 and 2006.

A cut only narrows. Too narrow hides a donor, too wide names a wrong one, so a year that is
split between two lamps ("2001.5" Passat, production-year labels at Toyota and Nissan) stands
alone.

**Not cut, because one number runs across the year the guide names:** F-150 1997-2003 and
2009-12, Focus headlights 2006 and 2014, Escape and Mariner mirrors 2010, Taurus 2004 and
2013-19, Cruze 2014, Malibu, Journey, Patriot, G6, Versa 2010, Mazda3 2007, Equinox 2007,
Jetta 2010, Mustang 2000, CR-V 2010, Sebring 2010, Grand Prix, FX, X5, Outback and others.
Nor where our numbers merely stop in the middle of a body and nothing else says why: the
crawl has holes (Cruze 2011/12).

**BMW 5 Series (E39):** "Headlights (E39 halo, pair)" ran from 1997, but the halo rings came
with the facelift of 2001. It now starts there; 1997-2000 cars get the plain headlight row.

### 46.1 Shop listings

Read as search excerpts, not opened one by one.

| Lamp | Years apart | Listing |
|---|---|---|
| BMW E39 halo headlights | 2001-03 | [BimmerWorld](https://www.bimmerworld.com/Lighting/Headlamps/Headlight-Xenon-Right-E39-525i-530i-540i-M5-2001-2003-BMW-63126912434.html), [Hella](https://dm-autoteile.de/OEM-Facelift-Hella-headlights-Left-Celis-fits-on-BMW-E39-00-03-H7-H7-Saloon-Estate) |
| Accord headlights | 2013-15, 2016-17 | [2013-15](https://www.go-parts.com/1315-honda-accord-headlight-assembly-left-driver-p-266986.html), [2016-17](https://www.go-parts.com/1617-honda-accord-headlight-assembly-right-passenger-p-900183829.html) |
| Cavalier headlights | 1995-99, 2000-02, 2003-05 | [Go-Parts](https://www.go-parts.com/chevrolet-cavalier-headlights.html), [GM Parts Giant](https://gmpartsgiant.com/oem-chevrolet-cavalier-headlight.html) |
| Cherokee (XJ) tail lights | to 1996, 1997-2001 | [Quadratec](https://www.quadratec.com/p/crown-automotive/tail-light-assembly-late-cherokee-xj) |
| Civic tail lights | 2012, 2013-15 | [2012](https://hondapartsnow.com/oem-2012-honda-civic-tail_light.html), [2013-15](https://www.ebay.com/itm/315020928014) |
| Corolla tail lights | 1993, 1996-97 | [81550-02050](https://www.toyotapartsdeal.com/oem-1993-toyota-corolla-tail_light.html), [81550-02060](https://www.toyotapartsdeal.com/oem-1996-toyota-corolla-tail_light.html) |
| Explorer tail lights | 1998-2001 | [Vivid Racing](https://www.vividracing.com/spyder-auto-altezza-black-tail-lights-for-ford-explorer-19982001-except-sport-sport-trac-p-147857.html), [Go-Parts](https://www.go-parts.com/0101-ford-explorer-tail-light-rear-lamp-left-driver-p-15223.html) |
| Focus tail lights | 2008, 2009-11 | [Auto Parts Prime](https://www.autopartsprime.com/p/2008-ford-focus-tail-light) |
| Impreza headlights | 2012-13, 2015-16 | [2012-13](https://www.go-parts.com/12-13-subaru-impreza-headlight-assembly-left-driver-p-260736.html), [2015-16](https://www.go-parts.com/1516-subaru-impreza-headlight-assembly-right-passenger-p-900183899.html) |
| LaCrosse headlights | 2005-07, 2008-09 | [Go-Parts](https://www.go-parts.com/buick-lacrosse-headlights.html) |
| Mazda6 headlights | 2003-05, 2006-08 | [Go-Parts](https://www.go-parts.com/mazda-6-headlights.html) |
| Passat headlights | 2012-15, 2016-19 | [561-941-005](https://oemwolf.com/oem-parts/561941005.html), [561-941-005-F](https://www.rareelectrical.com/i-26968464-left-driver-side-headlight-assembly-compatible-with-2016-2019-volkswagen-passat-sedan-s-se.html) |
| RAV4 tail lights | 2006-08, 2009-12 | [2006-08](https://www.go-parts.com/0608-toyota-rav4-tail-light-rear-lamp-right-passenger-p-15989.html), [2009-12](https://www.go-parts.com/0911-toyota-rav4-tail-light-rear-lamp-right-passenger-p-41855.html) |
| Saab 9-3 headlights | 2003-07, 2008-11 | [Walmart](https://www.walmart.com/ip/243226796), [Go-Parts](https://www.go-parts.com/saab-9-3-headlights.html) |
| Sentra headlights | 2004-06 | [Walmart](https://www.walmart.com/ip/178081916), [26060-5M026](https://parts.nissanusa.com/parts/nissan-headlight-assembly-260605m026) |
| Soul tail lights | 2010-11, 2012-13 | [2010-11](https://www.ebay.com/itm/191928901380), [2012-13](https://www.go-parts.com/1213-kia-soul-tail-light-rear-lamp-left-driver-p-53206.html) |
| 4Runner headlights | 2003-05 | [81130-35420](https://www.toyotapartsdeal.com/oem/toyota~unit~assy~headlamp~rh~81130-35420.html) |

### 46.2 Before and after

All 328,461 cars of the 20:59 UTC scan, §45 (691305e9d) against this:

| Row | Rows with narrower years |
|---|---|
| Headlights | 20,090 |
| Tail lights | 15,713 |
| Side mirrors | 12,448 |

They sit on 40,626 cars of 65 lists (Focus 4,915, Equinox 3,340, Accord 2,091, Escape 2,081,
Elantra 1,502, Civic 1,241, PT Cruiser 1,224, Terrain 1,167 ...). No car was renamed, lost a
list or was left without a lamp or mirror row it had. 88 BMW E39 of 1997-2000 have the plain
headlights instead of the halo pair, which makes their best part worth $10 less; on every other
car it is worth the same.

`scraper/test_lamp_rows.py` checks for every lamp and mirror cut that no row crosses it and that
the year before and the year itself both have a row, plus 28 sample cars.

### 46.3 Open

- Numbers that start or stop inside a body with nothing else to confirm a change, so the rows
  stay whole: Accord 1990-93 lamps (33100-SM4-A04 and 33500-SM4-A03 are 1992-93, the guide
  names no change), Insight 2010-14 lamps (numbers to 2011), Mazda6 2009-13 headlights
  (GS3L-51-0K0G to 2010, while one tail light number runs 2009-13), RAV4 2006-12 mirrors
  (87910-42870 to 2008).
- A hatchback or coupe whose body the VIN names still shows the sedan's lamps next to its own
  (Focus 2012-18, Altima): done in §47.

## 47. A coupe or hatchback lists only its own lamps (2026-12-24, hub)

Eight lists have a lamp row for one body style: "Coupe Headlights" and "Coupe Tail Lights"
(Altima), "Koup Tail Lights" (Forte), "Hatchback Tail Lights" (Focus, Accent, Elantra, Rio,
Spectra, Sonic). A car whose VIN says it is that body listed the sedan's lamps as well, as
certain, with years that make a sedan owner drive out for them.

`_own_body_lamps()`: once the VIN or the yard's own name confirms the body's row, the plain row
of the same kind goes, HID ones included (the coupe's are its own). With the body unknown every
row stays, the body's own "if equipped". A list without such a row does not change: a Civic
coupe still says "Tail Lights", which is true of the car; the Parts tab has to tell a sedan
owner that the donor is a coupe.

All 328,461 cars of the 20:59 UTC scan, §46 against this: 1,967 cars lose the other body's
lamps (Focus 1,050, Accent 352, Altima 298 with both lamps, Rio 119, Forte 74, Spectra 49,
Elantra 25). No car was renamed, no list lost, no best part changed.

## 48. Names sold in several body styles (2026-12-24, hub)

The Parts tab offered every car of the same name and generation as a "Likely fit". For a body
part that is wrong when the name was sold in several bodies: a 2009 Accord sedan is no donor for
a coupe's tail lights, doors or trunk lid. 206 lines (223 names and years, 67,002 of 328,461
listed cars, one in five) carry such a name: Focus, Civic, Accord, Altima, Cobalt, Mustang,
Versa, Sonic, Fiesta, Mazda3 ...

`scraper/body_styles.txt` lists them, picked by hand from the bodies in the VIN decodes of the
listed cars (its head has the rules and what was left out because the decode is wrong, such as
the 2005-07 Audi A6, whose sedans all read as wagons). It is published as `bodyStyles` in
interchange.json. It says nothing about a fit; the app uses it to ask which body yours is, to
name each donor's, and to list the others last as "part may differ". Parts on the cars (names,
rows, prices) do not change.

Open: two- and four-door SUVs (Cherokee, Blazer, Explorer Sport, Tahoe 1995-99) have the same
problem with doors and glass, and pickups with their cabs; no decode gives the doors.

## 49. Truck tailgates (2026-12-24, hub)

Every pickup has a tailgate, but 4,626 of the 27,018 pickups on the lots (by VIN decode, scan of
04:18 UTC) had no sure one on their list: all Super Duty and older F-250/F-350, Frontier, Tundra,
Sport Trac, Canyon, the 2500/3500 Silverado and Sierra, Mazda B-Series, trucks without a list.
At the same time 114 trucks sold as a bare chassis listed one, and the Ram 2500 listed it twice.

### 49.1 The rows

- `lamp_years.txt` takes a fourth part, "tailgate". A window needs a carmaker's part number whose
  catalog years span it (the crawl on `oem-raw`). Where no number was found the line says **"no
  years claimed"**: the truck has one, nothing says which years share it, so the row shows no
  "fits". That basis is refused for lamps and mirrors.

| Truck | Years | Number |
|---|---|---|
| Silverado, Sierra 2500/3500/HD | 2001-06, Classic to 2007 | 15231877 |
| the same | 2007-14 | 20885079 (with a lock), 20885080 (without) |
| F-250, F-350 | 1992-97 / 1999-2007 / 2008-10 / 2011-16 | F2TZ-9940700-A / F65Z-9940700-AX / 8C3Z-9940700-A / DC3Z-9940700-A |
| F-150 | 2015-17 | FL3Z-9940700-A |
| Explorer Sport Trac | 2001-05 | 1L5Z-9940700-CA |
| Mazda B-Series | 1994-2009 | 1F70-65-600 |
| Frontier | 1998-99 / 2002-04 / 2005-07 | 93400-8B430 / 9Z430 / EA830 |

  1998 is not in the F-250 line: every F-250 of that year is the light-duty truck with the F-150's
  body, which has its own list (tailgate 1997-99). The Frontier's numbers of 2000-01 overlap, so
  those years claim nothing.
- **A bare chassis has no bed.** A truck whose decode says "Incomplete" (chassis cab, cutaway)
  loses every tailgate and bed row (239 trucks). A one-ton (3500, F-350, C30 ...) without a decode
  shows them "if equipped" with the hint "Only with a factory pickup bed" (151 trucks).
- **GMC Sierra of 1988-98** (386 trucks) had the seven basics only, or no list without a VIN (95);
  the same truck under the name C1500 had the full list. It now has that list, with the lamp and mirror years of the numbers GM
  lists for the C/K trucks (15034930, 5977868, 15635582).
- A pickup without a list of its own gets the tailgate next to the basics (Hombre, Raider, Mark LT,
  D21 ...; not the Lincoln Blackwood, which has two side-opening doors).
- El Camino, Baja and Escalade EXT have it too; the EXT by its VIN or its name.
- Mazda pickups listed as "B2500" or "Truck" get the B-Series list. A Dodge B2500 is a Ram Van:
  the match word is "mazda b2500".

### 49.2 The Parts tab

It compares names exactly. The groups of twin trucks said "Silverado" and "Sierra", the yards say
"Silverado 1500" and "Sierra 1500", so a Silverado owner was never shown a Sierra's tailgate.
`"also"` on a group names the same cars as the yards list them (never another model); note and
tier stay.

| Group | Listed trucks in it before | now |
|---|---|---|
| Silverado and Sierra 1999-2006 (tailgate, tow mirrors) | 359 | 3,133 |
| Silverado and Sierra 2007-13 (tailgate, tow mirrors) | 192 | 1,597 |
| Chevrolet C/K 1988-98 | 708 | 1,322 |
| F-250 and F-350 2008-16 | 221 | 469 |
| S-10, Sonoma, S-15 | 1,362 | 1,500 |

The C/K group also held 18 K1500 Suburbans (a "K1500*" prefix); they are out. The same change
adds "Legacy Outback" 2005-07 to the Legacy's headlight group (36 cars, Outbacks by VIN) and
"528i xDrive" and "535i xDrive" to the E60 group (16 cars).

`SERIES_GROUPS`: one number across the 1500, 2500 and 3500 of **one** model line, "Likely", with
the number in the note: Silverado and Sierra 1999-2007 and 2007-14, Dodge Ram 2002-09
(55275969AB). HD names count from 2001: a 1999-2000 "2500" may be the old body.

In the browser, around Chicago: donors for a 2005 Silverado 2500HD tailgate 9 -> 291, 2005
Silverado 1500 221 -> 407, 2010 Sierra 1500 58 -> 228, 1995 C1500 26 -> 112, 2004 Ram 1500
163 -> 192.

### 49.3 Before and after

All 329,404 cars of the scan of 04:18 UTC, before and after: 7,233 cars change, none lost its
list, 97 gained one (Sierras of 1988-98 without a VIN).

| Pickups by VIN | Before | After |
|---|---|---|
| no sure tailgate | 4,626 | 176 (161 of them have no list at all) |
| the plain tailgate twice | 337 | 0 |
| gained one with years / without years | | 2,809 / 1,641 |

### 49.4 Waits for the owner

The catalogs name one number for trucks of different models as well. The owner's hold of
2026-11-06 (CURATION_SPEC §5.16, body parts across models need a person who knows the trucks)
covers them, so none is claimed:

| Same number | Trucks |
|---|---|
| 15231877 / 20885079 | Silverado and Sierra 2500 and 3500, 2001-07 / 2007-14 |
| 12540226 | Chevrolet C/K and GMC Sierra 1988-98 |
| F65Z-9940700-AX | F-150 1997-2003 (and 2004 Heritage), F-250 and F-350 Super Duty 1999-2007 |
| F2TZ-9940700-A | F-150 1992-96, F-250 and F-350 1992-97 |
| 8L3Z-9940700-A | F-150 2004-08, Lincoln Mark LT 2006-08 |
| 68105727AR | Ram 1500, 2500 and 3500 2011-18 |
| 1F70-65-600 | Mazda B2300, B2500, B3000 and B4000 1994-2009 |

### 49.5 Open

- No number found: Tundra, Tacoma, Colorado, Canyon, Avalanche, GM trucks from 2014, F-150 from
  2018, Super Duty from 2017.
- 59 Mazda B2000, B2200 and B2600 (1986-93) and 102 trucks from before 1988 have no list.
- The Parts tab does not know a bare chassis: it can still offer one as a tailgate donor.

## 50. Parts tab: cars joined whose part differs, and prices from another row (2026-12-24, hub)

The Parts tab offers every car of a shared group to every other car of that group and does not
look at the donor's own years there. So a group that reaches across a facelift, a new number or
another body gives a wrong "Same part" or "Likely". All 88 groups were compared with the numbers
in our own crawl (`oem-raw`) and with our own lamp and mirror years (§44, §46).

### 50.1 Groups corrected

| Group | Was | Is | Why |
|---|---|---|---|
| Traverse, Acadia, Enclave; Tahoe, Yukon 2015-20: liftgate | whole liftgate "Verified" | no claim | the row was the liftgate's **motor**; GM has a liftgate number for each model |
| Crown Victoria, Grand Marquis, Town Car, Marauder: headlights, tail lights | one group 2003-11 | Marauder 2003-04 with Grand Marquis 2003-05 only | 6W7Z-13008, 6W3Z-13008 and 3W1Z-13008 name one model each |
| the same: regulator, window switch | with the Town Car | without it | 6W7Z-5423208-AA, 5L1Z-14529-AA, 8E5Z-14529-AA name the other two only |
| BMW E46: headlights | one group 1999-2006 | five | sedans and wagons to 2001 (63126902753) and 2002-05 (63127165771); coupes and convertibles 2000-01 (63126904279), 2002-03 (63127165903, M3 to 2006), 2004-06 |
| BMW E46: tail lights | one | four | sedans to 2001 and 2002-05 (63218364921, 63216946533); coupes and convertibles to 2003 and from 2004 |
| BMW E46: window regulator | one | coupes and convertibles; sedans and wagons | the research note already said they differ |
| BMW E46: all | with the 325i and 330i of 2006 | to 2005 | those are the next body (E90) |
| BMW 5 Series 2004-10: headlights, tail lights | one | to 2007, from 2008 | 63127166115, 63127177731 |
| Neon and SRT-4: headlights, tail lights | Neon 2000-05 | Neon 2003-05 | facelift of 2003; the note already said "03+ only" |
| Impreza WRX 2008-14 and Impreza | Impreza to 2014 | to 2011 | the plain Impreza of 2012 is the next body |
| R32, GTI, Rabbit 2006-09 | with "Golf" | without | the cars sold as Golf in 2006-09 are the older MkIV (VIN 1J) |
| CLK 55 and CLK | to 2003 | to 2002 | 2003 has two bodies |
| Escape, Tribute, Mariner: mirrors | 2001-11 | 2001-07 and 2008-12 | 3L8Z-17683-MAA; 8L8Z-17682-BA; from 2010 a blind-spot glass (AL8Z-17683-AA) |
| F-150 and Expedition: headlights | 1997-2002 | 1998-2002 | F85Z-13008-BA/AA; F6TZ-13008-B on the 1997 F-150 |
| Toyota Pickup and 4Runner: climate panel, cluster | 1984-95 | 1984-88/89 and 1989/90-95 | the group's own note: "two eras, don't mix" |
| Golf and GTI: LED headlights | 2015-21 "Verified" | 2015-17 "Likely" | 5GM-941-005-C/006-C; none found for 2018-21; halogen lamps differ |

Left as it is: Legacy and Outback 2000-04 (both number pairs name both cars), and the groups for
which the crawl holds no numbers (Mercedes AMG, F10, CTS-V, Focus SVT).

### 50.2 How a group says it

- `"eras"` on a group of `PLATFORM_FAMILIES`: one dict of `{member: (first year, last year)}` per
  version of the part. Each becomes its own group in the Parts tab, and the car's own row names the
  cars of its own version only ("Tribute 2001-07 · Mariner 2005-07" on a 2004 Escape). `"note"` can
  be a list, one text per era. `"tier": "likely"` where the group is not proven for every version.
- `cats` in `TRIM_PLATFORM_GROUPS`: a text (all cars of the group) or a list of
  `(note, [cars])`, one per set that shares the part.

### 50.3 The words that find a part's row

The resale value, "all cars with this part" and the row's years come from the first row of a car
whose name holds one of the category's words. "hatch", "fender" or "hood" also stand in the names
of other parts. The words now find the part itself:

| Part | Cars that showed another row's value |
|---|---|
| Liftgate | 18,487 the liftgate motor, 3,056 "Hatchback Tail Lights" (the name came with §47), 846 a glass or a rear window regulator |
| Headlights | 997 the bezels round them |
| Fender | 597 dually fenders, 268 the Fender stereo of a VW, 84 flares |
| Hood | 480 a hood scoop |
| Window regulator | 150 the one of the liftgate glass |
| Starter | 127 a bundle of Lexus V8 parts |
| Tailgate | 27 bed steps, 2 hardtop parts |

### 50.4 Before and after

All 329,404 cars of the scan of 04:18 UTC: no car lost or gained a row. 7,720 cars change, only in
the "same part on" text of the mirrors, headlights, panels and clusters above (and the LED row of
27 Golfs and GTIs, now "fits 2015-2017" or, on the one from 2018, "2018-2021"). Tiers of the other groups are unchanged. 88 groups -> 99.

Donors near Chicago in the browser, before -> after: 2005 Crown Victoria headlights 107 -> 26, 2005
Grand Marquis tail lights 99 -> 31, 2012 Traverse liftgate 794 -> 336, 2003 325i headlights 58 ->
21, 2004 330ci headlights 58 -> 3, 2003 Escape mirrors 513 -> 159, 2010 Escape mirrors 575 -> 416,
2006 530i headlights 40 -> 23, 2009 Impreza window switch 39 -> 20.

### 50.5 Open

- The app could check a group donor's own row years as well, as it does for cars of the same model
  (§ "a donor's own row decides", 2026-12-23): then a group that is too wide could do no harm.
- The Mercedes AMG groups rest on "same platform" alone; the crawl has no number for either side.

## 51. Dash parts, window switches and regulators: the years one number covers (2026-12-24, hub)

Gauge cluster, climate panel, window switch and window regulator claimed the whole body ("fits
2007-2014" on a Ford Edge, although the dash was new in 2011). The Parts tab takes a donor's years
from these rows, so an owner of a 2009 Edge was offered the panel of a 2013 one. The carmakers'
part numbers in our own crawl (`oem-raw`) say where such a part changes inside a body.

### 51.1 The rule

`scraper/oem_fitment/number_breaks.py` writes `scraper/number_breaks.txt` (950 lines: one per car
name and part, with the numbers on both sides); the matcher reads it and shortens the "fits"
years, never lengthens them. One part = a number with the numbers that replaced it. A break before
model year S needs that no part lists both S-1 and S, and one of:

| How | Breaks | What else is known | Wrong when one list is hidden |
|---|---|---|---|
| both | 479 | numbers for S-1 and for S | 1 of 157 |
| list | 215 | numbers for one of the years; the catalog's list for this part was read for one of them | 0 of 7 |
| table | 834 | numbers for one of the years; their own tables end there | 13 of 201 (6%) |
| second | 170 | weaker, and the lamps or another of the four parts change in the same year | 10 of 96 before the second source is asked for |
| dash | 35 | cluster only: the climate panel and the window switch both change | 1 of 42 |

- The kinds with numbers on one side only also need six numbers of any part of that car that run
  across the year. Without them the name just ends in the catalog (Dodge Ram 1500 becomes Ram 1500).
- Hyundai and Kia label many parts with production years: their change-over year stands alone
  unless a second source names the year.
- A wrong break hides a donor that would have fit, and the Parts tab says how many cars of the same
  generation it left out and why. A missing break sends someone to a part that does not fit.
- Tried and dropped: "the climate panel changes when the cluster and the switch do" (19 of 61
  panels ran across), "the dash changes with the lamps" (wrong in 47 to 89% of the known cases).

Examples (parts of one body):

| Car | Cluster | Climate panel | Window switch |
|---|---|---|---|
| Ford Edge 2007-14 | 07, 08-10, 11-12, 13, 14 | 07, 08-10, 11-14 | 07, 08-10, 11-14 |
| Ford Focus 2012-18 | | 12-14, 15-18 | |
| Silverado 1500 1999-2006 | 99, 00-02, 03-05, 06 | 99-02, 03-06 | 99, 00-02, 03-06 |
| Honda Pilot 2003-08 | 03-05, 06-07, 08 | 03-05, 06-08 | 03-05, 06-08 |
| Hyundai Elantra 2011-16 | 11-13, 14-16 | 11-13, 14-16 | 11-13, 14-16 |
| GMC Acadia 2007-16 | 07-12, 13-16 | 07-12, 13-16 | |

### 51.2 Shared groups the numbers contradict

| Group | Was | Is | Why |
|---|---|---|---|
| Impreza WRX 2008-14 and Impreza: climate panel | with the plain Impreza of 2008-11 | WRX names only | 72311FG000 to -060 are automatic units (WRX, STI), 72311FG010 is the manual one (2.5i, Outback Sport) |
| WRX 2015-21 and Impreza: window switch | Impreza 2012-16 | Impreza 2015-16 | 83071FJ010 and -011 end with 2014 |
| Crown Victoria, Grand Marquis, Marauder: window switch | 2003-11 | 2003-08 and 2009-11 | 5L1Z14529AA; 8E5Z14529AA |
| BMW 5 Series 2004-10: window switch | one | to 2007, from 2008 | 61319122110 to -113 start with 2008 |
| E55 AMG and E-Class: window switch | 2003-09 | 2003-06 | 2118213679 starts with the facelift of 2007 |

No shared group of these four parts reaches across a break any more. The groups' notes are in plain
words now (no "SWB", "K2XX", "Lambda", "HVAC", "switchgear"): they show in the Parts tab and on the
car's own row.

### 51.3 Model years nobody could buy

"Fits 2009-2015" on a Maxima names a car that was never sold: Nissan went from 2014 to 2016. 39 names
skip years between two bodies (`_YEARS_NOT_SOLD`: Maxima 2015, Murano 2008, Durango 2010, Pathfinder
2021, Titan 2016 other than the XD, Fit 2014, Camaro 2003-09 ...). Basis: not one VIN of that year
among 656,000 decodes, and the model history. Left in on purpose: names whose car was sold under
another name in that year (BMW 328i 2001-06, Lexus IS 300 2014-15), and years with few cars that do
exist (Tahoe 2000, Versa 2012, Jetta 1999 and 2005, F-250 1997 and 1999, C-Class 2015 ...).

`model_generations.txt`: the 2007 Sierra Classic trucks have the body of 2001-07 like the
Silverado's, not one of their own.

### 51.4 Before and after

All 327,784 cars of the scan of 08:23 UTC: no car lost or gained a list, no row, name or price
changed, no years got wider. Narrower on 172,461 cars:

| Part | Cars | Average years before -> after | One year only |
|---|---|---|---|
| Gauge cluster | 136,568 | 6.5 -> 3.2 | 17,047 |
| Climate panel | 77,745 | 6.7 -> 3.6 | 4,488 |
| Window switch | 54,982 | 7.4 -> 4.0 | 1,775 |
| Window regulator | 10,922 | 7.1 -> 5.4 | 420 |
| Years nobody could buy (all parts) | 8,021 | 8.4 -> 7.4 | 53 |

Donors near Chicago in the browser, before -> after: 2009 Edge climate panel 278 -> 105, 2012 Edge
cluster 278 -> 66, 2016 Focus climate panel 417 -> 120, 2013 Elantra cluster 134 -> 93, 2005 Pilot
climate panel 151 -> 78, 2002 Accord cluster 78 -> 39, 2005 Silverado 1500 window switch 221 -> 113,
2006 Silverado 1500 cluster 113 -> 31, 2010 Impreza WRX climate panel 20 -> 1, 2007 530i window
switch 40 -> 23. Unchanged: 2008 Altima cluster 246, 2010 Camry climate panel 150.

### 51.5 Open

- The same tool, pointed at lamps, mirrors and tailgates, finds changes inside our windows too
  (headlights on about 20,700 cars, tail lights 20,100, mirrors 31,800, tailgates 3,300; counted with
  the looser rule before the six-numbers test). Measure it for these parts first.
- No catalog in our crawl: MINI, Fiat, Jaguar, Land Rover, Isuzu, Suzuki, Saab, Porsche, Smart, Geo.
- Body parts that change with a facelift (liftgate, trunk lid, bumpers, hood, fenders, grille) are
  still offered across the whole body in the Parts tab (§52).

## 52. Bumpers, grille, hood, fenders, doors and lids: which years of a body share one (2026-12-24, hub)

"Will a 2012 Edge bumper fit my 2009?" No car's parts list has a row for these parts, so neither the
public pages (`yardscout.io/fits/...`) nor the Parts tab knew: the pages said nothing, the Parts tab
offers every donor of the body. The carmakers' part numbers in our own crawl answer it.

### 52.1 The rule

`scraper/oem_fitment/panel_years.py` writes `scraper/panel_years.txt` (3,537 lines, one per car name
and panel): the groups of years inside each body, each with the number that covers all of its years,
or `?` when no single number does. **Only a group with such a number is ever claimed.** `~` = another
number starts or ends inside the group (one body style or trim changed): claimed only for a model
sold in one body style.

A facelift is no answer by itself. Counted over 323 of them (30 makes, 1993-2022; the headlights and
the tail lights both change inside a body), each panel where the numbers are known on both sides
(`scraper/oem_fitment/facelift_study.py`, public as yardscout.io/fits/facelift):

| | Rear door | Front door | Liftgate | Front fender | Hood | Trunk lid | Rear bumper | Front bumper | Grille |
|---|---|---|---|---|---|---|---|---|---|
| Same number, no other starts | 90% | 89% | 80% | 79% | 74% | 65% | 54% | 28% | 19% |
| A new one beside one that runs on (§55) | 6% | 7% | 7% | 6% | 8% | 12% | 15% | 18% | 19% |
| New number only | 4% | 3% | 13% | 15% | 17% | 23% | 31% | 54% | 61% |
| Facelifts compared | 204 | 233 | 83 | 201 | 235 | 94 | 188 | 147 | 108 |

(The first version of this table was wrong: it filed the numbers of a car's several catalog names
under one index, so unrelated numbers looked like one that runs across. It also counted a car once
per listed name, Silverado 1500, 2500 and 3500 as three.) So the numbers decide. Two groups are apart when

| How | Changes | What is known | Wrong when one list is hidden |
|---|---|---|---|
| both | 418 | numbers for S-1 and for S, none lists both | 0 of 314 |
| facelift | 310 | new lamps in S, one number ends there and another starts there | |
| list | 316 | numbers for one of the years, the catalog's list was read for one of them | 0 of 20 |
| table | 529 | numbers for one of the years; their own tables end there | 35 of 415 (8%) |
| second | 69 | weaker still: a successor we never read | 1 of 66 |

| joins | 337 | new lamps in S, one number starts there while the older one runs on (§55) | |

`list`, `table` and `second` also need a second source: new lamps in S (a star in the file: `table*`), or
another panel that changes in S by one of the first three kinds. A lone list was not enough: it had the F-150 fender change in
1998 and the Forester door in 2011 (114 such changes went).

Mistakes found on the way, each now a test: Nissan's "(MultiSupersession)" was read as a part number
and joined unrelated parts (a grille showed up under a door); the number of the older body, sold on
for two years beside the new one (Malibu Classic), "proved" years of the new body; names were thrown
out for GM's instructions behind them ("HOOD, (INCLUDES ... LATCH ...)"); a number that knows only
the two years around a facelift split the Camry hood of 1997-2001. GM's catalog lists all Silverado
and Sierra series under one name: the trim list tells them apart, and the 1500HD (the name of one
truck, the front of the other) gets nothing.

**"Bumper" is the one you see.** The catalogs file its pieces under the same heading, and they run on
where the bumper changes: a lower strip ran 2005-2019 on the Frontier, whose front changed in 2009; the
bar behind the cover ran 2009-2019 on the Flex (new front in 2013) and 2000-2005 on the Sable (2004).
Left out: bars, lower and side pieces, rubber stops, a grille's frame. Ford's part code tells: 17D957
and 17K835 are covers, 17757 and 17906 the metal bumper, which on a car hides behind the cover and on a
truck is the bumper. Trucks and vans with a metal bumper count only that one: a cover in the book is
another trim's (Silverado SS, Sierra Denali), so the Silverado's and Sierra's front bumper gets no
claim (our crawl has only covers). The Ram's metal one (55077946AB) runs 2002-08 across its facelift.

Read against what is known of the 160 most common bodies: Camry front bumper 97-99, 00-01, 02-04,
05-06, 07-09, 10-11, 12-14, 15-17 while the hood runs 07-11; Altima 07-09, 10-12, 13-15, 16-18 with
one door each for 07-12 and 13-18; Fusion 06-09, 10-12, 13-16, 17-18, 19-20; Silverado 1500 grille,
hood and fender 99-02, 03-06; F-150 front bumper 97-98, 99-03; Civic 01-03, 04-05 with the hood.

### 52.2 Where it shows

- **Public pages**: a section of its own, "Bumpers, grille, hood, fenders and doors", on 349 of 392
  model pages (9 of them new: with the panels they have enough to say). A year group with its cars on
  the lots; for the other years of that body, and for a group of one year, "we can only confirm the
  same year". Share of the cars in a group of two years or more: hood 78%, rear bumper 72%, front
  bumper 67%, front door 67%, fender 66%, rear door 62%, grille 58%, trunk lid 33%, liftgate 25% (many
  cars have none).
- **Parts tab**: today only words. The caveat lines of bumpers, hood, trunk lid and liftgate say what
  a facelift does to them (data, so the apps in the field show it too).

### 52.3 Open

- **Parts tab by year group: live on the website since 2026-12-25, in the apps with the version after 1.13.9.** Each panel's file in
  `docs/data/oem/` carries `cuts`: per car the model years in which the panel became another one
  (`_panel_cuts`, 1 to 8 kB a file; apps in the field ignore it). Here a wrong cut hides a good donor, so
  only `both`, `facelift` and the starred kinds count: with one list hidden, 8 of 180 weaker changes are
  refuted when the lamps change that year, 28 of 235 when they do not. The app part (`pfCutWindow`, 20
  lines, `backend/test/pf_cuts_e2e.mjs`) is live on the website since 2026-12-25 with the body style
  question (§48): "Left out: 38 cars of the same generation from 2011-2014 ...". What it changes, with the
  cars on the lots as a stand-in for the cars people search for:

  | | Front bumper | Grille | Rear bumper | Hood | Fender | Rear door | Trunk lid | Front door | Liftgate |
  |---|---|---|---|---|---|---|---|---|---|
  | Cars with fewer donors | 51% | 45% | 32% | 23% | 14% | 11% | 11% | 10% | 9% |
  | Of their donors so far, from the other side | 41% | 38% | 40% | 43% | 40% | 44% | 43% | 43% | 42% |

  Near Chicago: 2009 Edge front bumper 278 -> 145 donors, 2008 Camry 150 -> 114, 2005 Silverado 1500
  grille 221 -> 113, 2002 Civic hood 160 -> 89, 2004 Impala trunk lid 95 -> 95. No shared group in the
  data reaches across one of these years.
- Not covered, no catalog in our crawl: MINI, Fiat, Jaguar, Land Rover, Isuzu, Suzuki, Saab, Porsche,
  Smart, Geo; and 42 page models without a proven group (Chrysler 200 2011-14 front end, Kia Sorento
  2011-15, Buick Century and other cars whose numbers are gone from the books).
- Run it again after a new crawl or when `model_generations.txt` or the lamp years change.

## 53. A mistyped VIN decides nothing, and the last engine rows are out (2026-12-24)

### 53.1 The VIN against the yard's year

The VIN's model year beats the yard's when parts are matched, because lot signs are often off by a year.
139 of 264,152 decoded cars disagree on the year. In 33 of them the VIN was wrong, not the yard: a 2024
Terrain with a wrong seventh character read as a 1994 and had no list, four Cruzes likewise, a 2016 Malibu
showed the parts of a 2008-12, a 1991 Camry those of a 2021.

How they tell apart (`_vin_year_wrong` in `junkyard_scraper.py`; every one of the 139 read by eye):

| The VIN | Then |
|---|---|
| check digit (position 9, computed from the other 16) wrong, and NHTSA knows no model for it or reads another model of the make | the yard's year; none of the VIN's specs; flag "VIN has a typo, so we go by the yard's year" |
| no model known, the year exactly 30 years off (same letter) | the yard's year; no specs; no flag |
| it names the listed model | the VIN's year, as before (a "1987" Camaro is a 2017; four cars listed as 1980 are newer) |
| the model was not sold in the yard's year (a 1995 Z3) | the VIN's year, as before |

A car whose yard gives no year (0 or 1901; 27 cars, 8 of them with a sound VIN) takes the VIN's year, on its card too,
so a search by year finds it.

Result over the 139: 41 cars changed, 8 got a list they did not have, 1 lost one (the Camry: nothing in the
table reaches 1991 without a decode). All other cars are not touched: the rule only looks at a VIN that
names another year. Test: `scraper/test_vin_model_mismatch.py`.

### 53.2 Rule 4: engine and drivetrain rows

"1.0L 3-Cylinder Engine Parts" (56 Geo Metros) sold parts of the engine itself: out. Three turbo rows named
the drivetrain or the gearbox and now name what the other turbo rows name, at their value ($200-500): "SRT-4
Turbo / Intercooler Parts" (58 Neons; was $300-800), "Ralliart Turbo / Intercooler Parts" (48 Lancers; was
"TC-SST", a gearbox), "4G63T Turbo / Intercooler Parts (1G/2G DSM)" (19 Eclipses; was $200-600). All 327,784
cars compared: 181 changed, no list lost. `test_some_cars_rows.py` covers these words now.

Left as they are: manifolds, injectors and "engine accessories" (bolted to an engine, not the engine), pedals
and shifters. Whole transfer cases wait for the owner (§40.1).

## 54. The basics for cars without a VIN (2026-12-24)

4,028 cars had no parts list; 2,591 of them came from yards that publish no VIN. §37.5 gives a model without
an entry its basics only when the car's own VIN decode names an engine and a normal body, so a Pontiac Aztek
with a VIN had a list and the same Aztek without one had none.

`_basics_from_siblings()` in `junkyard_scraper.py`, after every car has its final name: a car without a usable
decode takes the basics when the lots' own decoded cars show what it is.

- At least two decoded cars of the same make and model, at most a year older or newer than it.
- Every one of them with the same kind of powertrain (plain engine, hybrid or electric) and a normal body.
  An Acura ILX of 2014 came as a gas car and as a hybrid: no list.
- Cars whose VIN contradicts the yard do not count as evidence (§53).
- From 1988 on, no years claimed, power windows "if equipped", as in §37.5; the tailgate where every one of
  them is a pickup. Nothing of a sibling's own (engine, trim, body) goes on the car.

On the 09:22 UTC data: 1,300 cars of 289 models get a list (Eighty-Eight 21, Town & Country 20, Aztek 19, MKT
17, Roadmaster 17, Leaf 17 ...), 2,728 stay without one: 1,865 are older than 1988, 863 have a name no decoded
car shares ("L-Series", "1500 Pickup", "60 Series") or no kind that fits. Test: `scraper/test_basics.py`, 5b.

### 54.1 Pickups listed by their number alone

"1500 Pickup", "Pickup 1500 Series", "1500 Ext Cab", "2500 HD", "3500 Pickup" (Chevrolet, GMC, Dodge), Dodge
"D2500" and Ford "500": 82 cars, all without a VIN. The name says pickup (or extended cab), the year says which:
a Chevrolet 1500 Pickup of 1988-98 is a C/K 1500, from 1999 a Silverado 1500; GMC's are Sierras from 1988 on; the
Ford 500 of 2005-07 is the Five Hundred. They take those rows through `_CARRYOVER_RULES`; the listed name stays.
Not covered on purpose: a bare "1500", "2500" or "3500" (30 cars, could be a van), a 2500 Pickup of 1999-2000 (sold in two
bodies).

Still open: a search or a watch for "Silverado 1500" does not find "1500 Silverado Pickup" (13), nor "F-150"
"Pickup F150 Series" (23), "Ram 1500" "1500 Pickup" (124; watches do, search does not). Renaming them needs the
same entries in the name tables of the app and the server.

### 54.2 A decode that names the body and not the engine size

vPIC leaves the engine out for many cars of the early 1990s (26 of 28 Mazda B2200, Volvo 740 and 960, Mercedes
560) and gives only "Diesel" or "4-cyl" for some later ones (Sprinter 2500). `_basics_engine()`: cylinders or
"diesel" name an engine, and before model year 1997 no electric or hybrid car was sold in the US (the first were the
GM EV1 and the S-10 Electric), so the seven basics hold for any car with a normal body. 94 cars.

### 54.3 Names for a whole line, and cars sold in Canada only

- `_BASICS_LINES`: "L-Series" (35 Saturns), "60 Series" and the other Volvo lines (36), "7 Series", "5 Series", "FX
  Series", "B-Series": the cars of the line count as siblings, with the same test (all of one kind of powertrain).
  F-450, F-550 and E-450 with and without "Super Duty" are one truck; Ford's catalog lists the F-350's alternators,
  starters, clusters, climate panels, regulators and switches for the F-450 and F-550 too (all but one of 343 numbers).
- `_BASICS_KNOWN`: Acura EL 1997-2005 (1.6 and 1.7 L) and CSX 2006-11 (2.0 L), Mercedes B200 2006-11 (2.0 L), Nissan
  Micra 2015-19 (1.6 L). The US decoder answers them with nothing, 55 cars. All are plain 4-cylinder petrol cars:
  wikipedia.org/wiki/Acura_EL, mymotorlist.com/models/acura-csx, auto123.com/en/news/mercedes-benz-b-class-used/50528,
  auto123.com/en/news/2019-nissan-micra-end-canada-production-mexico/66402. Basics only: the EL has its own lamps and
  bumpers, so nothing is taken over from the Civic.

With 54.1-54.3: about 1,640 cars get a list, 2,390 stay without one, about 520 of them from 1988 on (motorcycles, trailers,
heavy trucks, buses, bare numbers, hybrids whose kind the lots do not settle). Tests: `test_basics.py` 5b and 5c,
`test_carryover_bodies.py`.

Known limit (seen 2026-12-26): a yard that a scan serves from its last copy joins after the parts are matched, so its
cars cannot vouch for anyone in that scan. Six cars whose only two siblings included one at Pull-N-Save or Budget
(2015 i3, 2000 Nubira, 1990 G-Series and G2500 Vandura, 2023 Kona, 1989 Mercedes 420) had no list until those yards are
read again. Left as it is: six of 329,697 cars, and nothing wrong is shown.

## 55. A new part number beside the old one (2026-12-24)

The 2015 Focus has a new hood, F1EZ-16612-A. Ford's table for the old one, CP9Z-16612-B, runs on to 2018
all the same. §52 only asked for a number that covers all years of a body, so the public page said one hood
fits 2012-2018. Found while checking the examples for the facelift page. 1,117 claimed groups had another
number starting inside, 120 of them in a year with new lamps.

Rule (`joins` in `panel_years.py`): where the lamps change in S, one number starts there and another runs on,
the years before and after S are two groups, each with its own number. The public page adds the reason: "From
2015 Ford lists a new number next to the older one. Match the number when you cross that year."

It is a caution, not a finding: the Camry hood has 53301-06090 for 2007-2011 and 53301-33120 for 2010-2011,
and nobody says whether the two differ in shape. So **the Parts tab hides nothing for it**: `_panel_cuts`
leaves `joins` out. Of its 1,116 cuts one changed, for another reason: the front bumper of the 2000 Dodge
Caravan stood on new headlights that only a 2007 Caravan with a typo in its VIN had (§53). 228 panels of 87
models carry the line. The split also puts more cars in a claimed group (front bumper 212,376 -> 216,196,
hood 244,964 -> 246,727, trunk lid 103,638 -> 103,957), where one number covers the years of one side only.

Tests: `test_panel_years.py` (rule, reader, Camry and Focus as fixed cases), `test_fits_pages.py`,
`test_facelift_study.py`, `backend/site-proxy/test/fits_pages_unit.mjs`.

Open: the Parts tab could say the same line for these donors (needs `joins` years in the panel files and the
app half of §52.3, which waits).

## 56. Engine entries: one per engine, and what "same engine" may claim (2026-12-24)

People pick the alternator more often than any other part in the Parts tab (41 of 306 picks, 11-13 to 12-24),
the starter 19 and the engine assembly 20 times. All three go through `ENGINE_FAMILIES`. Four things were wrong.

### 56.1 "Any donor in this family carries the same long block"

That was the engine assembly's text, also for the 54 of 184 entries that hold more than one size (89,536 cars). A
2005 Silverado 1500 got 120 "Verified" donors, the 4.8s and 6.0s among them. One size is no guarantee either:
the VIN's 8th character changes inside 64 family sizes (5.7 Hemi 2009, Ford 3.0 Duratec 2009, GM 3.5).

`_assembly_note()` now says "came in more than one size: open a donor to see which one it has" or "one size, but
versions changed over the years", and what to compare: the 8th character of both VINs for the makes where it names
the engine (`_VIN8_MAKES`), else the engine code on the block. Measured on our 656,000 NHTSA decodes, as the share of
cars whose size follows from make, model, year and that character: 0.994 to 1.000 for GM, Ford, Chrysler, Jeep, Mazda,
Mitsubishi, Hyundai, Kia, Isuzu, Fiat, Jaguar and Saab. Nissan and Infiniti use the 4th, Toyota, Lexus, VW, Audi
and Suzuki the 5th, Honda, Acura, Subaru, BMW and MINI the 6th, Mercedes and Land Rover the 7th.

The chip still says "Verified" for a donor of another size: that is app code (`pfRunSearch`) and waits with §48/§52.3.

### 56.2 One engine, one entry

22,765 cars had an owner who was asked to choose between two entries that can hold the same engine ("Chrysler 3.3/3.8
OHV V6" or "Chrysler minivan 3.3/3.8 OHV V6 (01-10)"). Each showed part of the donors, and the published part list
sat in only one of them. Merged or cut apart by year (182 entries, 184 before):

- `mopar-minivan-ohv` into `mopar-minivan`, `hk-theta24` into `hk-theta-mpi`, `acura-j32` into `acura-tl`,
  `gm-vortec-gen3` into `gm-gen3-truck` and `gm-gen4-truck`. Their published lists moved along unchanged.
- `hk-theta2gdi` is the 2.0 turbo only; the 2.4 GDI is `hk-theta-gdi`. `hyundai-santafe1` is the 3.5 only, the 2.4 is
  `hyundai-santafe24` (new), the 2.7 was `hk-delta27` already. `hyundai-santafe2` without the Santa Fe Sport.
- `subaru-legacy25` to 1999, the later years are `subaru-ej25na`, `-ej25t` and `-fb25`. `ford-mzr` Fusion to 2012,
  `hk-beta20` Elantra to 2010, `kia-forte1` Forte to 2013. `gm-jbody22` is the pushrod 2.2 (to 2002), `gm-ecotec22`
  the DOHC one.
- **GM 6.0, 2007-13:** its own entry, `gm-gen4-60`. The 2-mode hybrids decode as 6.0, and their caution had capped
  every 4.8, 5.3 and 6.2 Tahoe, Yukon, Silverado, Sierra and Escalade of those years at "Likely". On the lots: all 73
  Tahoes and Yukons and 25 Escalades of 2008-13 with a 6.0 carry the hybrid's engine character (5 to 2009, J from
  2010). 317 of about 6,500 half-tons of 2007-14 are 6.0s.
- **Infiniti G35 2007:** in both `nissan-vq35de` and `nissan-vq-hr`, with a caution. The coupe (VIN JNKCV54, 11 of 123)
  is the 2006 car with the older engine, the sedan (JNKBV61) has the new one.

Left: 4,700 cars with a real question: turbo or not (Subaru), Vulcan or Duratec 3.0 (Taurus), old or new body in the
changeover year (2007 Silverado, 2002 Cavalier, 2006 Optima, 2007 G35, 2011-13 Forester). `test_interchange.py` names
these eight pairs and fails on any other.

### 56.3 The same car under another spelling

47,892 cars matched no engine entry; for about 2,900 of them only the name was different. `_SAME_CAR_NAMES` (29 rows) adds
the spelling to the entries of the base name, for the years they do not know it. Basis: the decoded engines of the
cars on the lots under each spelling, for example Suburban 1500/2500 and C/K Suburban 1992-99 (497 cars: 433 5.7,
34 7.4), GMC Sierra 1500/2500 and C/K 1989-98 (362), Avalanche 1500 (342: 306 5.3), 300C/300S (216), Malibu Classic
(200), Caravan 2008-20 (440, all Grand Caravans), G37X and G37 Sedan (444), Legacy Outback (168), Expedition
EL/MAX (108), Taurus X (100), Malibu Maxx (81), Armada 2004 (65), Accord Crosstour (61). `D1500` (105) has no VIN and is
the yards' short form of Ram 1500. A published part list keeps the names it was read with, so these cars are "Likely".
"1500 Pickup" is left out: the app strips "pickup" from the car's name and never from the entry's; it needs the rename.

The app calls every Miata "Miata (MX-5)"; the entries said "Miata" and matched none of the 101 cars from the picker.

### 56.4 The model picker

17 names the app offered twice are sent with a "*" now ("Town &amp; Country", "Cherokee Kl", "Mercedes E-Class"
...): they still match their listings, the picker leaves them out. Left for the app: "Dodge 1500", "Impreza WRX", "Ram".

### 56.5 Tests and what is open

Tests: `test_interchange.py` (section 56; it builds the payload itself now instead of reading the published file).
`oem_fitment/curation_tests/` had three files broken since §50 and §52 (a group's id, the cuts in the lazy files): repaired,
and GitHub runs that folder too now.

Open, all in the app and with §48/§52.3: ask the size for an engine assembly, donors of another size out, "Verified" only
with the same engine character, the donor's engine on its card; own-model donors under the car's other spelling. NHTSA
reads 39 VW CCs (VIN WVW…AN) as "2.5L 5-cyl", an engine the US car never had.
