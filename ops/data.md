# Data quality workstream — status (opened 2026-11-04)

Owns: make/model normalization in `scraper/junkyard_scraper.py` (and its
tests `test_make_normalization.py`, `test_model_normalization.py`), the
lifespan writer `_write_model_lifespan_json` and `db.model_lifespan_stats`,
`scraper/test_model_lifespan.py`, and the lifespan display in `docs/app.js`
(`lifespanFor`, "leaves fast here", "Day N of ~X"); since 2026-11-18 also
yard list freshness (`scraper/yard_freshness.py`, its test, the app's
"YARD LIST FRESHNESS" block and share.js `yardListOf`).

## Rules specific to this work

- Saved watches are never rewritten (CLAUDE.md rule 6). Any normalization
  change must keep existing watches matching the same cars (match both
  old and new spellings if needed); add a test for that.
- Do not invent a lifespan. Where a yard's data is unreliable, the app shows
  nothing rather than a number.

## 2026-11-04 session — both open issues closed

Method note: the CI history DB lives only in the Actions cache (no download
path), so the 64-day history was rebuilt from the 293 scan commits of
`docs/data/inventory_live.json` (2026-09-02 → 11-04) with the same semantics
as `db.record_scan` (292 snapshots used; one, `d80f0fa5`, skipped on a
transient fetch error). All numbers below are from that rebuild; the CI DB
will differ slightly. The code change runs against the real DB on the next
scan, which publishes the real figures.

### 1. Split model spellings — fixed

Measured before (published `model_lifespan.json`, 17:29 scan): 640 model
keys, of which 54 groups were spellings of one model under one make
(`FORD|Focus`/`Ford|Focus`, `Lexus|Es300`/`Es 300`/`ES 300`, `Scion|TC`/`tC`,
`Dodge|RAM`/`Ram`, `MINI|Cooper`/`Mini|Cooper` …) plus 32 `General Motors|…`
keys (ION, VUE, Malibu, Cruze …). Live inventory: 2,198 make|model pairs,
53 groups colliding on case/space/hyphen (largest `Dodge|Ram1500` 113 rows
beside `Ram 1500` 3,579).

Two causes, two fixes:

1. **The history DB freezes make/model at first insert**, so every row
   written before the 2026-10 make/model merges keeps its old spelling and
   the writer counted it as its own model. Fix: `db.model_lifespan_stats`
   takes a `normalize` callback and the writer passes
   `_lifespan_canon_factory` = the scan's own three steps (`normalize_make`
   incl. the General Motors → division resolution by VIN/model,
   `normalize_model`, `resolve_model_blob` by cached NHTSA decode). Basis
   for each merge is therefore the existing canon tables plus the VIN
   decode; an unresolved blob stays a blob.
2. **~70 feed spellings had no canon entry** (`Ram1500`, `Trail Blazer`,
   `X-terra`, `325-I`, `Ats`, `300c`, `Blazers10`, `C/k 10`, `D-150`,
   `Allante'`, `Spectra 5`, `Fr-S`, `Le Mans`, bare Lexus `Gs`/`Es`/`Rx`/`Ls`
   …). Added to `_MODEL_CANON_BY_MAKE` with the audit cited; BMW rule now
   tolerates a hyphen; trailing apostrophes are stripped. Full list is the
   "2026-11 collision audit" section of `test_model_normalization.py`.

After (same writer on the rebuilt history): 531 model keys, 0 split groups,
0 General Motors keys; global median 61 → 60 d. Live inventory after
`normalize_model`: 0 collision groups except three one-row body-style
spellings (`F-150 ext cab`/`EXT Cab`) deliberately kept apart.

Deliberately NOT merged (different cars or different marques):
- `Dodge|Ram 1500` vs `Ram|1500`: marque split follows the feeds' own
  year boundary (3,476 of 3,579 Dodge-filed are ≤2010; 380 of 398 Ram-filed
  are 2011+). NHTSA itself decodes the 2011+ Dodge-filed trucks as DODGE
  (83) and the Ram-filed ones as both RAM (226) and DODGE (131), so there
  is no clean basis to move them. Watches already match across the two
  (`watchMatches` MAKE_IN_MODEL rule). Owner call if they want a year split.
- `Dodge|Ram` (37 departures, no decode) and `Dodge|Ram Pickup` (53) stay
  as blobs; `Ram` → `Ram 1500` only when the VIN decode says so (that
  resolved 1,928 → 2,308 Ram 1500 rows).

Saved watches: not touched. Proof added in two places:
- `test_model_normalization.py` "saved watches under old spellings": for
  26 old spellings, the scan's alert matcher (normalize both sides +
  substring) matches the renamed car, and the app's `canonicalModel` and
  the Worker's `canonModelLow` tables (parsed from `docs/app.js` /
  `backend/src/alerts.js`) map the old squashed key to the new canonical;
  also asserts the two JS tables agree.
- `backend/test/watch_match_unit.mjs` (node, real `watchMatches`): 36 → 58
  cases incl. `Ram1500`↔`Ram 1500`, `Trail Blazer`↔`Trailblazer`,
  `Es300`↔`ES 300`, `Allante'`↔`Allante`.
Mirror entries added to both JS tables (marked "2026-11-04 collision
audit"); `docs/sw.js` cache bumped to `jh-v141`.

### 2. Implausible yard lifespans — cause found, rule added

Per yard (rebuilt history; "flow" = live count ÷ departures per day, a
second estimate of lifespan that is immune to bad dates):

| Yard | median | flow | largest single-scan share of departures | verdict |
|---|---|---|---|---|
| Prestige Pull-Your-Part - Houston | 296 d | 22 d | 866 of 916 (95%) on 10-28 | **excluded** — the legacy endpoint had been frozen since 07-10 (newest `yard_date`); when the adapter moved to VinPlus the whole old list "departed" in one scan |
| Pick-n-Pull - Dallas South | 161 d | 124 d | 699 of 1,101 (63%) on 10-28 | **excluded** — the PnP index re-listed 360 cars dated Mar–Jun on 10-21 with no removals, then purged 699 on 10-28 (508 cold-start cars dated Mar–Aug + 184 of the re-listed). Same pattern at Sherwood (60%, excluded) and Little Rock (359 of 737 = 38%, under the line, 121 d stays) |
| Pick Your Part - Wichita | 180 d | 154 d | 19 of 699 (3%), 48 departure scans | kept — removals continuous, new listings dated 0.1 d before first seen, 21% of listed cars > 120 d old: a genuinely slow yard |
| Wrench-A-Part - Belton | 180 d | 143 d | 101 of 877 (12%), 35 scans | kept — genuinely slow; Lubbock / Del Valle / San Antonio WAP (120–139 d) look the same |
| San Antonio Pick-N-Pull (Independent) | 233 d | 208 d | 48 of 241 (20%), 8 scans | kept by the rule, **watch it**: only 13 days of history, 58% of listed cars > 120 d old; cannot yet tell a slow yard from a VinPlus tenant listing old stock |

Rule (`db.yard_departure_reliability`, thresholds `LIFESPAN_FLUSH_SHARE =
0.4`, `LIFESPAN_STALE_SCANS = 36` in `junkyard_scraper.py`): a yard's
departure data is unreliable when
- **flush** — the largest single-scan group holds ≥ 40% of its departures
  (every span in a flush is "time until the feed caught up"), or
- **stale** — it is still listed and no departure was detected in the last
  36 scans (~6 days; Pull-A-Part's weekly removal batches top out at 31).

Effect of an exclusion: `typical` null and no yard+model figures (the entry
ships as `{"typical": null, "models": {}, "unreliable": "<reason>"}` so the
file documents it), the yard's rows leave the chain, global and national
model aggregates, and the inventory payload's `avgLifespanDays`/`basis`
columns are null with **no chain/global fallback**. The app's `lifespanFor`
then finds nothing and shows nothing (no display change needed).

Measured effect: 70 of 299 yards with departures excluded (list in the
JSON; mostly small independents whose feeds remove in batches: Pull-N-Save
×6, U-Pull-It NE ×4, Chesterfield ×3, U-Pull-R ×3, BYOT ×5, Foss ×6,
Ryan's, Indy, Des Moines …), 223 yards keep a yard-basis figure, yard+model
figures 2,401 → 2,154, inventory-payload global average 66.7 d. Tests:
`test_model_lifespan.py` builds a flush yard and a stale yard and checks
verdicts, aggregates, the JSON shape and the payload columns.

Caveat on all lifespans: with 64 days of history the medians are mostly
cold-start cars (long-stayers over-represented), so figures will drift
down as history grows. Not a per-yard problem; noted for the owner.

### Next

- Read the next scan log for `[lifespan] excluded …` (only yards with
  ≥ 30 departures are logged) and the `unreliable` entries in
  `model_lifespan.json`; confirm Prestige and Dallas South show no number.
- Little Rock (38%) sits just under the flush line; revisit if the PnP
  index re-lists again.
- Owner question: year-split Dodge Ram → Ram (2011+)? Not done; no clean
  basis (see above).

## Manual-transmission detection (opened 2026-11-05, hub workflow wf_231e5bc1-597)

Baseline: 4,091 confirmed manuals of 333k cars (4,047 vPIC, 44 listing);
transmission known for ~49k cars; Ford/Toyota/Nissan ~0 confirmed. VW/Audi/
BMW/Mercedes VINs do not encode the transmission; build (PR/option) codes are
not public in bulk. Evidence tracks, each validated against the known-
transmission cars (>= 99.5% agreement) and adversarially re-checked:
1. VIN-encoded transmission from manufacturer Part 565 filings (NHTSA MID).
2. EPA fueleconomy.gov sole-offering: manual-only year/make/model/engine/drive.
3. Manual-only trims identified from the VIN decode/VIN patterns.
Work files: scraper/manual_detect/. Integration lands on a worktree branch for
hub review before merge.
- 2026-11-05 01:35 UTC: live accuracy fix b55e403. The manual-detection
  baseline found 14 vPIC cells (17 model-years) where vPIC returns "manual"
  for every decoded car although EPA lists automatics: 887 lot cars were
  badged Manual on that basis. `VPIC_TRANS_DEFAULT_CELLS` now drops the
  decoded transmission there (unknown, no badge); 1,193 cached decodes
  affected, nothing else. Live with scan 41949003681. True manuals in those
  cells return only through independent evidence (manual-detection work).
- 2026-11-05 integration (worktree branch, NOT merged, NOT live): the
  verified worklists (vin_rules_0..7, manual_trims, epa_sole) compile into
  `scraper/manual_detect/trans_rules.json`
  (`python3 -I scraper/manual_detect/compile_trans_rules.py`; rerun after any
  worklist edit, `test_manual_detect.py` fails on a stale table).
  `scraper/trans_evidence.py` applies it in `output_json`: precedence vPIC >
  listing > VIN code > manual-only trim > EPA sole offering; any
  disagreement records nothing; rule claims only ever add "Manual"
  (automatic codes only withhold). New transSrc: vin_code, trim, engine,
  model; app.js names them in plain words (badge tooltip + spec line), sw
  jh-v144. On the 17:18Z data (cached decodes, no network): confirmed
  manuals 3,207 -> 3,573 (+476 new, -110 withheld: 109 MY1997 Accords and
  the 1989 Integra DA344 where Honda's filing contradicts vPIC). Ground
  truth: manual claims 2,738/2,738, all claims 27,701/27,702.
  Hub decisions open: (1) the 1997 Accord rule is used conflict-only
  (CONFLICT_ONLY in compile_trans_rules.py; remove it to keep vPIC's 1997
  labels); (2) listing-vs-vPIC disagreements now record nothing (was:
  listing wins); no lot car has both today.

## 2026-11-06 — cross-family make in the model (owner report: Toyota "Audi A3")

Commit 4e6fbe7, scan dispatched 42308781489. Measured on the 21:10Z
inventory: **40 cars** (25 make|model pairs) have a model opening with a
different marque after the existing family rule — not ~480 as first
estimated. All Pull-N-Save / Nevada Pic-A-Part; 39 have a cached decode, and
the decodes show the rows are scrambled, not mislabelled (Toyota "Audi A3" =
JTEBU5JR0D5116438 4Runner; Acura "Bmw Rl" = WBAVC535X7FZ81105 BMW 328i;
Volvo/Lexus "Ls600hl" = S60s; Alfa Romeo "Hyundai Alfa-Romeo 4c" =
KMHEC4A40FA137265 Hyundai Sonata).

`resolve_foreign_make_model` (in `_apply_match`, and in the lifespan canon
with VIN only): confident decode agreeing with either make -> decoded
make/model; else strip onto a model the scan lists >= 3x under the row's
make; else raw text kept, row flagged `noPick`. Untouched: GM twins whose
make the VIN confirms, "Mini Ram", own-make spellings.
`noPickModels` {make: [models]} is in inventory_live.json and
inv/manifest.json; models.json moves those pairs to `noPick` (out of
`makes`). The app does not read it yet — sent to the design session.
Toyota folds: Rav-4 Sport/Prius Awd-E/T100 Pickup (canon, basis in code),
"EL" by VIN only, Scion tC/xB/xD filed under Toyota -> Scion when the VIN
decode names the same Scion model. Left: "Celica Supra", "Corona" (real
names).

Before/after on that data: 46 cars changed — vin 32 (19 of them change
make), canon fold 3, Toyota EL by VIN 1, Scion by VIN 10, noPick 2 (BMW
"Alfa-Romeo 4C" — decode is "750i, Alpina B7"; Lexus "Audi A6"), twin
untouched 3. Toyota 57 -> 49 names, Acura 20 -> 18, BMW 129 -> 127,
Dodge 134 -> 133.

Open / next:
- Same scrambling WITHOUT a make prefix is still there: Dodge "Civic Crx",
  "CL", "CSX", "EL", "MDX", "RDX", "RL"; BMW "EL", "MDX", "TSX". The VIN
  decode can fix these the same way (model not known for the row's make +
  confident decode of another make); not done here.
- BMW decode names with commas ("750i, Alpina B7", "750Li, Alpina B7") show
  up as models via blob resolution; should stay the blob.
- App/Worker canon mirrors (app.js `canonicalModel`, alerts.js
  `canonModelLow`) lack rav4sport/priusawde/t100pickup; the scan's alert
  matcher handles them. Add to both together (the mirror-agreement test
  requires it).

## 2026-11-07 — follow-up: another make's model without a make word; comma decodes

Commit d40a940, scan 42318061784 (published 4ebc0aa, 02:00Z). Rule
`resolve_other_make_model`: model not known for the row's make (< 3 cars)
and owned by exactly one other-family make (>= 10 cars) -> confident VIN
decode (make agrees with the row's make or the owner) wins; else noPick.
Skipped: numeric names, makes outside the mainstream list, Sprinter twins;
a decode agreeing with the row's model leaves it as is. `resolve_model_blob`
treats comma decodes ("750i, Alpina B7") as unconfident.

Counts. Pre-scan, on the 00:19Z data: 33 cars resolved by VIN (2 change
make), 9 noPick, 8 comma-named BMWs back to "7 Series". In the CI scan log:
other_vin 3, other_nopick 8, vin 20, scion_vin 10, twin 10. Live noPick
now: Chevrolet Capri/Ram1500, Chrysler XTS, Ford KONA, Mercury Aspen,
Plymouth SW, Pontiac Optima, Subaru Bravada.
Known false positive: a Dodge "Lancer" with no decode would be flagged
noPick (a real 1985-89 car). That follows the hub's "no decode -> noPick".

Follow-up commit (no scan dispatched; the next scheduled scan applies it): a
row whose own model is a comma list is flagged noPick. One car: US Auto
Supply's VIN-only feed takes the model straight from the decode ("750Lxi,
Alpina B7").

**Open, needs a hub/owner call — Pull-N-Save scramble moves between
columns.** `fetch_pns_inventory` sets `make` to the make we QUERIED
(getVehicles per make); the site's per-make answers include other makes'
cars with wrong models. Which column is wrong changes from scan to scan.
At 00:19Z JTEBU5JR0D5116438 was Toyota "Audi A3" (fixed to 4Runner); at
02:00Z the same car came back as Audi "A3", which no make-in-model rule can
catch. The 02:00Z data has 59 Pull-N-Save cars whose row make contradicts
a confident VIN decode across corporate families (e.g. Acura "MDX" =
Dodge Grand Caravan / Kia Optima / Subaru Outback). Proposed fix: for
Pull-N-Save rows only, take make/model from a confident decode when the
decode's make is in another family. Basis: the row's make there is our
query parameter, not the yard's data. Not done; it belongs to the
Pull-N-Save adapter (yards workstream) and needs a decision.

## 2026-11-08 — Geo Tracker watch regression; junk model names; modelYears

**Geo Tracker (5aa00ba, scan 42499474067, live 17:31Z).** The daily email
reported a saved "Geo Tracker" watch matching no car. No car was renamed (the
VIN rules skip Geo; Prizm/Metro/Storm untouched). Cause: noPickModels was
built per make|model pair from ANY flagged car. The PNS adapter flag
(3edce5b) on one undecoded PNS "Tracker" (Geo or Chevrolet) moved all 27 Geo
Trackers out of models.json `makes`. The same thing hid Ford F-150 (9,374),
Mazda3 (2,256), Sierra 1500, Express 2500, Fiat 500 ... Fix: a pair is listed
only when every car of it is flagged, in compact_inventory_v2 and in the
carry-forward merge. After: Geo Tracker 27 back, noPick 23 cars. No watch,
matcher or app change. "Ford Mustang Svt Cobra" and "Infiniti Q60 Coupe" are
already absent from the oldest models.json in the clone (2026-11-06 06:02,
before the VIN rules): no lot car carries those names, unrelated.

**Junk model names (3667837, live in the scheduled scan 42504914255,
18:43Z).** `junk_model_kind`: make alias ("chevy", "Smart", "Dodge"),
alternatives (" or ", "/" except canon names like C/K 1500 and Blazer
S10/Jimmy S15, and VIN blobs like SC 300/400 and Jimmy Or Envoy), bare body
type or "Unknown". Confident VIN decode -> decoded model, else noPick. Real
generic names are kept, with the basis in `_JUNK_MODEL_REAL` (Toyota/Nissan
Pickup, Nissan/Mazda Truck, Toyota/Mitsubishi Van, Saturn SW, MINI
Convertible, VW Bus, Dodge Ram, Range Rover, Fleetwood). "S10/S15/Sonoma
Pickup|Truck" fold into the canon "S10/S15/Sonoma". Audit on the 12:05Z
data: alias 49 cars (19 VIN / 30 noPick), alternatives 45 (9 / 36), body or
Unknown 77 (3 / 74). After publish: 0 junk names left in models.json `makes`;
noPick 134 cars / 72 names.

**modelYears** {make: {model: [min, max]}} (VIN model year where decoded,
else the listing year; 1900..now+1) in inventory_live.json,
inv/manifest.json and models.json: 81 makes / 2,053 pairs. The app on main
(design, 8bbac6d) filters pickers to span +-1. 2003 Chevrolet: 62 of 211
names. Limits: one span per model, no gaps (Caprice [1966, 2017]); a typo
year only widens (Impala min 1901 from an undecoded listing).

## 2026-11-09 — body style in vehicle_extras (design request)

`extraFields` gains "body" (index 5), from the cached vPIC bodyClass only
(`body_style_from_vpic`): sedan/coupe/hatchback/wagon/suv/pickup/van/
convertible, else "". SUT -> pickup, Step Van -> van; Incomplete, Truck,
Truck-Tractor, Limousine, Motorcycle, Bus -> "". Blank when the decode's
make contradicts the row's make across corporate families. On the
2026-11-09 data: 281,687 / 338,652 cars (83.2%) non-empty. No scan
dispatched; the next scheduled scan publishes it.

## 2026-11-09 Honda "Cr-Z" spelling (hub)
The auto-scan 77423a1 published one car as "Cr-Z", which split the CR-Z key. scraper/oem_fitment's model_map validator (M3/M5) then refused every curate run, blocking OEM fixes. Added "crz": "CR-Z" to _MODEL_CANON, plus a check in test_model_normalization. The next scan republishes the inventory with "CR-Z". Watches are untouched (rule 6).

## 2026-11-10 ~01:50 UTC (hub): scan no longer reverts merged interchange payloads
- Incident: scan run 42724288950 checked out 00dc804 at 23:55 and committed at 01:12. The "scan wins" rebase rule put its stale interchange payload over two newer merges (categories-ship ef5d52e6, wheels-ship-hmg e0ea686c).
  - Live dropped from 44 categories to 30, and from 50 wheels groups to 41 (no hmg).
  - The hub restored it at ec594131 by rebuilding on main.
- Fix in scan.yml, "Commit and push inventory": after every rebase, if scraper/ or the payload changed on main since the scan's checkout (SCAN_BASE), the step clears __pycache__ and reruns write_interchange_payload() on the rebased tree (main's code and groups + this scan's inventory), then amends the scan commit. If the rebuild fails, main's payload is kept and a warning is logged.
- Simulated in a scratch repo with a stub payload writer and all four cases correct: code changed mid-scan, rebuild fails, ops-only change, main didn't move.
- Still to watch: other generated docs/data files built from code (not only the scan) still take the scan's copy on conflict. None is known to be code-built today besides the interchange payload.
- 2026-11-10 ~13:00 UTC (hub): the feed spelled one Jeep "J-10" (auto-scan 6f12e6d), which split the J10 key and broke curate M3/M5 (same pattern as Cr-Z). _MODEL_CANON jeep gets "j10": "J10", with a test in test_model_normalization. The next scan writes the canonical name.

## 2026-11-13 — notableTrims in the scan output (design/notable-trims)

New top-level field `notableTrims` in `docs/data/inventory_live.json` and
`docs/data/inv/manifest.json`: `{make: {model: [word, ...]}}`, the trim
words the parts table gates NON-option rows on for that make/model
(`notable_trims_from_spans` in junkyard_scraper.py, over the scan's
`modelYears` spans, with the same entry selection as `match_vehicle` via the
new `_keyword_hits` / `_matched_entries` helpers; row yr_min/yr_max
respected). Left out: option rows, words already in the model name, words
with no letters, body styles gated through "trim". Recomputed after a
stale-keep carry-forward. ~6 KB, 244 make/model pairs on the 11-13 data.
The app's trim badge and Cars Trim filter read it; before the first scan
after the merge the field is absent and the app shows neither. Refactor of
match_vehicle checked identical on 37,407 (year, make, model, decode)
combinations against main. Test: `python3 scraper/test_notable_trims.py`.
- Data-quality gap (for this workstream): vPIC trims rated `usable` include
  multi-trim lists ("SE / SE NAVI / Limited / Limited NAVI" on 254 Sonatas,
  "Sport, R/T" Dakotas, "Base/ BaseStyle/ Base Tech Turbo/ Turbo Ultimate"
  Velosters) and negations ("Premier (non R design)" on Volvo S60s). The
  app now ignores those for the badge, but the scraper's trim gate
  (`_gate_hit` on trim + series, whole words) treats any word in such a
  list as a match, so it can VIN-confirm a trim-gated part the car may not
  have (not measured here).
  Recommendation: rate such decodes `ambiguous` in the trim-quality pass.
- Hub follow-up: notableTrims also carries `NOTABLE_TRIM_LABELS` words
  (labels only, appended after the gate words; list and drops in
  ops/parts.md). 248 pairs, ~6.5 KB. Badged cars on 11-13: 1,809 across
  61 make/model names (1,686 from gates + 123 from labels).

## 2026-11-18 — yard list freshness (branch data/yard-freshness-1117, hub review)

Owner ask (11-17, "watertight"): be honest when a yard's own published list
has gone stale. Before this, the scan only logged it (`STALE YARD`); the
app showed an orange "yard list unchanged since" stamp on the car screen
only, from yard_health.json, at 3 weekdays (a guess).

### What the scan publishes (`scraper/yard_freshness.py`)

Four columns appended at the END of every yard row in inventory_live.json,
inv/manifest.json and the API's yard directory (push_inventory copies
`yardFields`/`yards`, so `/v1/yards` carries them without touching
backend/src), named in `yardFields`:

| column | meaning |
|---|---|
| `listChangedAt` | scan at which a car was last ADDED or REMOVED (id set; a date-only edit is not a change) |
| `listState` | `""` / `"stale"` (3+ full business days unchanged) / `"frozen"` (10+) |
| `listReadAt` | null when this scan read the yard; else the last scan that did (carried yard) |
| `listFlushAt` | a frozen list that then changed by >= 40% in one scan (kept 8 days) |

Unread scans (stale-keep carried, or yard missing) neither change nor
confirm a list; the next read is compared with the last READ copy, and the
flush check asks "frozen as of the last read" (unread days are not frozen
days). yard_health.json gets the same values (`listFingerprint`,
`listChangedAt`, `listReadAt` only when it is not that scan, `listFlushAt`;
+23 KB raw on a 51 KB file the app also loads); its own fields, which the ops
email reads, are unchanged. First scan after merge: a yard whose
id|date fingerprint did not change seeds `listChangedAt` from its
`lastChangedAt` (so the dates match the ops email from day one); anything
else seeds "now" (never claims a list is older than known).

Compatibility: positions 0..6 of a yard row are untouched; every reader
found indexes them by position (app `expandV2Row` y[0..6], Worker
`inventory.js` y[3]/y[4]) or by name (`yardFields.indexOf`), so old app
builds in the stores and the current Workers ignore the extra columns.
Cost: +11 KB raw / +0.6 KB gzipped on the 304-yard table (manifest 121 KB);
the Workers read it from the directory they already parse.

### Thresholds: how they were measured

Sources reachable here: 163 committed versions of yard_health.json and 160
of inventory_live.json (2026-10-25 16:15 -> 11-18 13:47 UTC; the clone is
shallow, nothing earlier). The CI history DB (Actions cache) is not
reachable. Per yard, a "change" = the id set differs from the last scan
that READ the yard; gaps spanning an unread scan (192) set aside. Unit:
full business days = weekdays whose 14:00-22:00 UTC block lies wholly in
the gap (the ops email's `fullBusinessDaysBetween`), Thanksgiving + Friday,
Dec 24/25/31 and Jan 1 not counted (no holiday was in the window: that rule
is judgment, not measurement).

6,791 closed gaps, 301 yards (cumulative): 0 bd 65.5% · 1 bd 95.3% · 2 bd
98.9% · 3 bd 99.4% · 4 bd 99.7% · 5 bd 99.8% · 6 bd 99.87% · 8 bd 99.97% ·
10 bd 99.985% · 12 bd 100%. Calendar days: p50 0.83, p90 2.76, p99 4.67,
p99.9 11.0. Weekends are the 1-bd bump (a daily yard's Fri->Mon gap).

Healthy = the 265 yards whose median gap is <= 1.25 days (daily updaters).
Share of their yard-scans that a threshold would flag / yards ever flagged
in 24 days: 2 bd 2.84% / 94 · **3 bd 1.00% / 25** · 4 bd 0.57% / 16 ·
5 bd 0.35% / 5 · 6 bd 0.22% / 2 · 8 bd 0.13% / 2 · **10 bd 0.05% / 1**.
Daily yards' 3+ bd gaps: 27 of 6,561 (0.41%), all plausibly feed lags (five
yards of one feed together 10-22 -> 10-28, Pull-A-Part, Pick-n-Pull Carson
City/Kelowna, Flagstaff 8 bd). The 36 slower yards are weekly-batch feeds
(Foss, EZ Pull N Pay, Shelby, Utah Pic-A-Part Ogden, St. Cloud ...) and
Budget Bartow (~12-day cycle, 8 bd): 3 bd flags 25% of their scans, 10 bd
2.2% (5 yards).

- **Stale = 3 full business days** without a car added or removed: almost
  never on a daily updater (1% of scans, all lag-shaped); 2 bd would flag
  ordinary lulls (173 gaps). Weekly-batch lists will carry the notice part
  of most weeks; their lists really are days old then.
- **Frozen = 10 full business days** (two working weeks): 2 closed gaps in
  the window ever reached it (Eichelberger's 12, M&M Buffalo 10); the
  slowest regular updater (Bartow) peaks at 8.
- Flush: the lifespan writer's `LIFESPAN_FLUSH_SHARE` (0.4), one constant
  (a test checks they agree). No post-freeze flush happened in the window
  (Eichelberger and M&M resumed with 3% and 9% changes, i.e. real
  arrivals); the canonical case is Prestige Houston on 10-28 (frozen since
  07-10, then 866 of 916 replaced).
- The ops email's per-yard rule (3+ weekdays, today counted) flags 1.45% of
  daily yards' scans / 53 yards; it stays as is (an early warning for us);
  the visitor-facing rule waits for one more complete business day.

### What would be marked today (11-18 13:47 UTC data, first scan after merge)

Frozen: Wrench-A-Part - Holland (1,113 cars, since Oct 22), UAPI -
Alexandria (827, Oct 29), Colorado Auto & Parts - Englewood (283, Oct 28),
Utah Pic-A-Part - Orem (Premium) (86, Oct 22): 4 yards, 2,309 cars.
Stale: Youngstown U-Pull-It (1,557, Nov 6 UTC), Paul's Auto Yard - Lake
Station (1,399, Nov 10), M&M U-Pull-It - Buffalo (702, Nov 12), Foss
U-Pull-It - Wilson (675, Nov 8): 4 yards, 4,333 cars. 14 more sit at 2 bd
(Pull-A-Part Canton / Corpus Christi / New Orleans West, BYOT Baton Rouge /
Jackson, RG Anthony ...) and turn stale at 22:00 UTC if still unchanged.
Agreement with the ops email: the same "since" date for all 8 (seeded from
`lastChangedAt`); the email's frozen list has those 8 plus the 14 at 2 bd.
Over time the id-only date can be earlier than the email's: on 11-18 19
yards' `lastChangedAt` was one scan after their last id change (a date-only
edit the scan after), and Utah Pic-A-Part Ogden (Premium) / Army's Auto
Wrecking - Lima have had date edits only since Nov 2 / Nov 10.

### What a visitor sees

- App tiles (stale or frozen yard): a quiet `badge-long` chip "List
  unchanged since Nov 6" in the status slot (before New / Leaving soon).
- App car screen: in place of the stay meter, the quiet `.long-listed`
  notice "This yard's list has not changed since Nov 6. Call before you
  go." (+ ", and we have not been able to read it since Nov 16" when the
  last scan could not read it); frozen adds "Until it changes, its cars are
  left out of Newest arrivals and alerts." The orange stamp is gone.
- App Yards tab card and the yard's rows sheet: the same notice.
- Frozen yard's cars and flush cars: not "New", not in any "new this week"
  count or the New / This week / since-last-visit chips, and sorted after
  every other car in Newest arrivals (unless that yard is picked). Still
  listed, still searchable, in order on the yard's own views.
- Site worker /yard/<slug> and /car/<key>: the same sentence (UTC date with
  year); the car page drops the "~N days left" countdown and the yard
  page's new-this-week list leaves held cars out.
- Alerts (all paths read push_inventory's arrivals) and the weekly counts in
  landed.json, landed/<make>.json and junkyards.json skip held cars.
- Old data files (no columns): the app falls back to yard_health at 3
  weekdays, shown the new quiet way; nothing is held back.

Tests (all pass): `python3 scraper/test_yard_freshness.py` (64 checks),
`node backend/test/yard_list_unit.mjs` (24), `node backend/site-proxy/test/
yard_list_pages_unit.mjs` (23), ui_no_truncation SCREENS=list-stale-tiles,
list-stale-detail,list-frozen-yard,list-frozen-rows at 320/390/768/1280
(64 checks). Re-run unchanged: test_inventory_shards, test_model_lifespan,
test_junkyards_json, test_landed_models, test_notable_trims,
test_photo_sources, and the five site-proxy unit tests. sw jh-v209.

### Open / for the owner or hub

- Decisions to confirm: 3 / 10 business days; weekly-batch yards showing
  the notice part of each week; frozen cars moved to the end of Newest
  arrivals (not hidden, unlike dormant yards); the flush rule applies only
  after a 10-bd freeze, as asked, and holds 8 days by set-out date; a stale
  (not frozen) yard's new cars still alert; holidays list.
- Suggest: the same 40% hold for ANY single-scan change, not only after a
  freeze. Measured re-keys and flaps that re-added whole lists: Ryan's
  Detroit 10-26 (+1,348), U-Pull-It Omaha N/S, Lincoln, Des Moines and
  Prestige 10-28 (+4,313 new ids), Indy-U-Pull-It alternating two lists
  every scan 10-30 -> 11-09, Pull-N-Save Riverside likewise; new ids defeat
  the Worker's per-vehicle alert dedupe for cars dated in the last 3 days.
- Hub: the ops email could read `listState` for its per-yard frozen list so
  the email and the site name the same yards (one line in ops_monitor.js).
- Yards workstream: outreach / adapter check for Holland (since Oct 22),
  UAPI Alexandria, Colorado Auto & Parts, Youngstown, and Budget Bartow's
  12-day cycle.
- Backend (other builder): saved-car "leaving soon" alerts
  (saved_alerts.js) still count days against the typical stay at a frozen
  yard; a flush also sends "gone" for every car it removes at once.

## 2026-11-18 (later) — one-scan list jumps held from "new"; ops email reads listState

Branch `data/list-jumps-1118` (hub follow-up to the freshness work above).

### Rule (`scraper/yard_freshness.py`, `JUMP_SHARE`, `JUMP_MIN_CARS`)

A scan that adds cars under ids the yard has **never listed** (history DB,
`db.ids_listed_before`) for **25%+ of its list and 50+ cars** is a list
jump: a re-key, a source swap, our adapter suddenly seeing more of the lot.
It is marked exactly like a flush (`listFlushAt`, with `listFlushWhy`
"jump" in yard_health.json), so everything that already honours the flush
holds its cars (dated on or before that day, for 8 days): alert arrivals
(push_inventory), "new this week" in landed.json / landed models /
junkyards.json, the app's New badge, counts, chips and Newest-arrivals
order, and the site worker's yard and car pages. No app or worker change
was needed (no sw bump).

Ids that come back (a feed flipping between two lists, a partial read
recovering) do not count. Measured: they carry their own set-out dates (no
inflated "new this week"), and the Worker's alert dedupe is per vehicle id
for 90 days, so they never re-alert. Holding them would have hidden real
arrivals at healthy yards for 8 days after a one-scan partial read
(16 Pick Your Part yards) and at Indy-U-Pull-It continuously for 2 weeks.
A re-key is different: new ids defeat the dedupe, and the re-keyed lists
came with implausible "set out this week" shares (U-Pull-It Omaha South
576 of 856 cars dated within 7 days, Lincoln 296 of 799).

### Measured on the committed history (160 scans, 10-25 16:15 -> 11-18 13:47 UTC)

Every added car classified per scan: id listed at that yard before ("back"),
new id with a VIN the yard listed before (re-key), or never listed. 5,629
yard-scans added cars.

| rule (never-listed >= max(50, S x list)) | S=15% | 20% | **25%** | 30% | 40% |
|---|---|---|---|---|---|
| events caught | 19 | 15 | **15** | 12 | 7 |
| of them real set-out days | 4 | 0 | **0** | 0 | 0 |

Counting returning ids too (added >= 20%) would catch 92, 16 of them real days.

**Held (15):** Ryan's Pick-a-Part Detroit 10-26 (+1,348, the whole list
re-keyed); U-Pull-It Des Moines, Lincoln, Omaha North, Omaha South and
Prestige Houston 10-28 (+4,313, a source swap); Pull-N-Save Glendale,
Phoenix North, Gilbert, Springville, Tucson, Riverside 10-31 (2,801 never-listed, the
adapter suddenly saw 25-41% more of each lot, mostly old-dated); Midway
U-Pull Muncie and Liberty 11-14 (+251, a third of each list replaced);
Indy-U-Pull-It 10-25 23:18 (+323), which is an artefact of the window
starting that day: the scan's DB has the full history and knows those ids,
so in production it is a flip, not a jump. What the holds cost: 831 cars
dated within 3 days kept out of alerts and 2,336 dated within 7 days out of
"new this week" across the 14 real events (Omaha South alone 228 / 576);
before the re-keys most of them had been listed and alerted under old ids.

**Not held, real big days (never-listed >= 10% or >= 100 cars), biggest
first by share:** Harry's Allentown 11-14 (102 of 540, 18.9%), Pick Ur Part
11-10 (204 of 1,087, 18.8%), U-Pull-It Omaha South 11-04 (188, 17.9%),
Omaha North 10-31 (124, 15.7%), Indy 10-31 (184, 14.2%), U-Pull-It Lincoln
11-14 (98, 13.6%), Sturtevant 11-10 (108, 13.5%), Utah Pic-A-Part Orem
10-27 (80, 11.6%), Pull-A-Part Denver 11-03 (106), Harry's Hazle Township
(+156..204 on four days), Pick-A-Part VA Stafford 11-05 (169), Ace
Jacksonville 11-07 / 11-14 (155 / 168), Hwy 82 Poulan, Edmonton, Fenix
Moultrie, A-1 Crashed Cars, Route 34 Auburn, St. Cloud, plus small lots
under the 50-car floor (Pick-n-Pull Sherwood +10..13 on a 70-car lot,
Utah Pic-A-Part Ogden Premium +19 on 50). Nearly all of their added cars
are dated within 3 days. The gap: real days <= 18.9%, jumps >= 27.5%
(Riverside); 25% sits between.

**Not held, old-dated additions under 25%:** Wilbert's Rochester 10-28
(138), OKC Pull-A-Part 11-05 (107, none dated in 7 days), San Antonio
Pick-N-Pull 11-06 (108), Bevell's Goldsboro 11-13 (135 and 179, the second
none in 7 days), Auto Parts U Pull Shelby's weekly batches. Their cars are
old by their own dates, so they do not count as new anyway.

**Not held, ids coming back (>= 50 and >= 10% of the list), 28 yards:**
Indy-U-Pull-It flipped on 35 scans (25,716 ids back, 2,248 of them dated
within 3 days; all deduped), Pull-N-Save Riverside 13 scans (6,210),
Pull-N-Save Glendale / Phoenix North / Gilbert / Springville / Tucson twice
each, Tear-A-Part Ogden, US Auto Supply, Go Pull-It Gainesville,
Chesterfield Richmond, Ace Jacksonville, and partial reads coming back at 16
Pick Your Part yards (Fayetteville, Chicago South, Wichita, Sun Valley,
Denver 52nd, Largo, Blue Island, Bakersfield, Fontana, Huntsville, Greer,
Houston SW, Milwaukee, Chattanooga, Nashville, Houston Northville).

The scan logs every candidate: `[list freshness] <yard>: +N in one scan,
B listed here before, M never (P% of the list) — LIST JUMP ...` or "...
flip / partial read back: normal". Without the history DB every added id
counts as never listed (hold: the cautious side).

### Daily ops email (backend/src/ops_monitor.js, yardFlags + the two lines)

The scan writes `listState` into yard_health.json (only when set). The
email's per-yard list is now "Marked on the site, list unchanged 3+
business days (frozen = 10+, cars held from new and alerts)" from
`listState`, with the site's own since-date (`listChangedAt`) and frozen /
not-read tags; a carried yard the site marks is listed there too. The old
3-weekday rule stays as a separate "Early warning, not on the site yet"
line, only for yards the site has not marked (useful: about a business day
earlier, e.g. the 14 two-business-day yards on 11-18 morning). A file
without list fields keeps the old single list.

### Tests

`python3 scraper/test_yard_freshness.py` (86 checks: re-key held, flip and
partial-read recovery not held, a real 13-20% day not held, small-lot
floor, no-DB fallback, measured events replayed, `db.ids_listed_before`,
apply_stale_keep handing over the previous ids, alerts through
push_inventory), `node backend/test/ops_yard_list_unit.mjs` (9),
`node backend/test/ops_quiet_unit.mjs`; unchanged: test_inventory_shards,
test_model_lifespan, test_junkyards_json, test_landed_models.

### Saved-car alerts (saved_alerts.js, not changed here; another builder owns it)

**Done 2026-12-28 (hub):** both points, and the larger fault nobody had seen: every saved car without a VIN was told
"gone" at the next scan (`ops/hub.md`, 2026-12-28). "Gone" now needs two scans in a row; at a yard that has just put its
whole list up anew, a car without a VIN gets no word at all, because the softer sentence suggested below would be a guess.

- "Leaving soon": skip it when the car's yard row has `listState` stale or
  frozen (read by `yardFields.indexOf('listState')` from the directory the
  dispatch already holds). The app and site already drop the typical-stay
  countdown there; a push saying "go soon" from a list that may be weeks
  old is the wrong message.
- "Gone": today a key missing from one commit sends "off the yard's list,
  pulled or crushed", once, forever. Three measured cases make that false:
  a flip (Indy 35 times, Riverside 13: the car is back 4 hours later), a
  partial read (16 Pick Your Part yards), and a car saved by id in a
  re-key (in the U-Pull-It, Ryan's, Prestige and Midway re-keys no added
  car matched a VIN the yard listed before, so a saved key there is the old
  id; VIN keys survive a re-key). Suggest: send "gone" only when the key has been
  missing on two consecutive commits AND the yard's row has no
  `listFlushAt` from this or the previous scan; for a flush after a long
  freeze, say "off the yard's list after N weeks without updates" rather
  than "pulled or crushed".

## 2026-11-19 need noted by the hub: model mismatches are not flagged

- `_vpic_mismatch_msg` (scraper/junkyard_scraper.py) compares year and make
  only, on purpose (model names vary by feed). Found by the interchange round
  4 builder: a car listed "QX80 2017" with a QX60 VIN is not flagged, so it
  matches as a QX80 everywhere.
- Hub census on the live inventory (338,999 cars; 282,657 with a decoded
  model): 3,143 cars where the listed and decoded model share no token, in
  316 distinct pairs. Most are naming, not mislabels (K1500 / GMT-400,
  Outback / Legacy, CC / Passat, ML350 / M-Class, Ram 1500 / Dodge Ram).
  Likely real ones are few: Silverado 1500 with an S-10 VIN (30), Outback
  with an Impreza VIN (31), Genesis with an Equus VIN (10), and a tail.
- Suggested fix (not started): classify the 316 pairs by hand into "same
  model, other name" and "different model"; flag only the second kind, with
  the same wording as the year/make flag. Size: a few hundred cars. Tests:
  no false flag on the naming pairs above.

## 2026-11-19 — arrivals history and the arrival forecast (branch feat/arrival-forecast-1119)

Owner ask (11-19, "something that differentiates us"), hub's pick: answer
"How often does my car land near me?" from the months of history only
YardScout has. Two parts: the scan publishes an arrivals history; a small
client module (`docs/forecast.js`, global `YSForecast`) turns it into one
line, a facts line and eight weekly bars. The Parts "Best yards for this
part" card (another builder, `docs/app.js`) calls it through a hook.

### What the scan publishes (`docs/data/arrivals/`)

Writer `_write_arrivals_json` / `_write_arrivals_safe` in
`scraper/junkyard_scraper.py`, query `db.arrival_history` in `scraper/db.py`.
Called right AFTER `_record_scan_to_db` (both `--save` paths), so the DB
already holds this scan. Rewritten at most every 20 h
(`ARRIVALS_REBUILD_HOURS`, compared with the index's own `builtAt`), i.e.
about once a day; the other scans log `[arrivals] kept`. Any exception logs
`[arrivals] WARNING: not written (...)` and leaves the previous files
(everything is built in memory, then written as temp + rename, index last).
The scan's commit step already stages all of `docs/data/`
(`git add docs/data/`), so scan.yml is unchanged.

Definitions (as built; also in the writer's docstring):
- **Window**: the 8 full weeks (56 days) ending the day before the scan's
  UTC date; week 1 oldest, week 8 newest.
- **Coverage**: a yard's coverage starts the day after the first scan that
  ever saw it (earliest `first_seen` at that `location`). Only weeks wholly
  inside coverage count (`coveredWeeks` 0..8, always the newest weeks);
  arrivals in other weeks are not written. Stricter than asked: the cars of
  that first scan are never arrivals (cold start), even when one is dated
  the day after.
- **Arrival day**: the yard's `date_added` when it is a real ISO date no
  later than `first_seen` + 1 day and no more than 10 days before
  `first_seen`; otherwise (missing, malformed, impossible, or later than
  first_seen + 1) the `first_seen` date. `date_added` more than 10 days
  before `first_seen` = a relist: not counted.
- **Flush scan**: when the cars first seen at one yard in one scan exceed
  max(40, 35% of the yard's list right after that scan), none of them
  count. "Current count" is read as the list at that scan (cars first seen
  at or before it, not departed by then), not today's list, so a yard that
  has grown since does not make an old flush look normal. Reused from the
  list freshness work: cars first seen in the very scan a yard's
  `listFlushAt` names (a flush after a freeze, or a list jump / re-key,
  `yard_freshness.py`) also do not count. Not reused: the lifespan writer's
  `yard_departure_reliability` (it judges departures, not arrivals) and
  `arrival_held` by date (it holds every car dated before a flush for 8
  days, which over a 56-day history would drop a yard's real earlier
  arrivals).
- **Coverage restarts after a flush** (hub review, 11-19): what landed
  before a flush is not known (a frozen list's real arrivals are the flush
  scan we drop), so a yard's coverage starts the day after its latest flush
  scan dated inside the window (a flush-scan group above, or its
  `listFlushAt`) when that is later than its cold-start coverage. Weeks not
  wholly after it are not covered and their arrivals are not written. Cost:
  a list jump / re-key at a healthy yard (also a `listFlushAt`) drops that
  yard's earlier weeks too, until they leave the window.
- **Carried yards** (read 0 this scan, list kept by stale-keep): the
  freshness state keeps the previous `listChangedAt` and computes
  `listState` from it against now, so one failed read changes nothing; the
  yard turns stale (in arrivals: frozen) only after 10 full business days
  without an observed change, unread days included. The history DB does
  not mark a carried yard's cars departed (`record_scan` only touches yards
  present in the scan); cars that arrive while it is unread get
  `first_seen` at the next read and keep their own `date_added` under the
  10-day rule.
- **Stale**: a yard whose `listState` is "frozen" (10+ business days
  without a change) is written with `stale` 1; its rows are still written,
  the client leaves the yard out of the rate and says so.
- **Make/model**: every history row goes through `_lifespan_canon_factory`
  (normalize_make incl. General Motors resolution, normalize_model,
  resolve_model_blob by cached VIN decode), as `model_lifespan_stats`
  does, so keys equal the live inventory's. Model year kept (0 when the
  row has none).
- **Yards**: every yard in this scan's inventory, in payload order; a yard
  the DB knows but this scan does not carry is not written (its rows are
  dropped, logged as "yard not in this scan").

Format (compact JSON):
- `index.json`: `{builtAt, windowStart, windowEnd, weeks: 8, basis,
  yardFields: [location, lat, lng, coveredWeeks, stale], yards: [[...]],
  makes: {make: [slug, arrivals]}}`.
- `<make-slug>.json` (slug = `landed_slug`, as /landed): `{builtAt,
  windowEnd, make, slug, models: {model: [[yardIndex, year, c1..c8], ...]}}`,
  only (yard, year) pairs with at least one arrival. Yard indices are per
  build; the client reads a make file only against the index with the same
  `builtAt` (on a mismatch it fetches the index once more, else shows
  nothing).

Log line (one per rebuild): `[arrivals] window A..B: N arrivals, R rows, M
makes, Y yards (S stale), BYTES bytes total, T s; not counted: cold start
.., flush scan .., no make/model .., outside coverage .., outside window
.., relist .., yard not in this scan .. (of H history rows)`.

Size estimate (the real DB is not reachable here): the 11-19 07:02
inventory has 208,313 cars dated inside the window across 155,490 distinct
make/model/yard/year keys (75 makes, 307 yards); written as rows that is
~4.1 MB raw before cars that already left are added. A synthetic history
of 300,000 arrivals spread over the same cars gave 200,128 rows, 5.4 MB raw
in 80 files (Ford 0.76 MB raw / 111 KB gzipped, Chevrolet 0.72 MB, index
7 KB gzipped) and took 4.8 s to build. Expect 4-6 MB raw, rewritten about
once a day; a visitor loads the index plus one make file.

### What a visitor sees (`docs/forecast.js`)

`YSForecast.mount(el, {make, model, year, yrMin, yrMax, lat, lng, radiusMi,
where})`. Data from `DATA_BASE + 'data/arrivals/...'` (app.js's global:
empty on the web, the site's origin in the native shells); index loaded
once, make files on demand, kept in memory; the service worker is
network-first for them. A missing or failed file, a make not in the index,
or no place renders nothing and throws nothing. `summary()` (pure) counts
yards within the radius, skipping stale yards and yards with fewer than 2
covered weeks; rate = sum over counted yards of arrivals / covered weeks.
`year` is used as a one-year span only when yrMin and yrMax are both left
out; null means any year.

Words: "About N a week land within R mi" (rate >= 1.5), "About one a week
lands within R mi" (0.75 to 1.5), "About one every N weeks lands within R
mi" (below 0.75 with 2+ arrivals; N = round(1/rate) but never less than 2:
rates just under 0.75 round to 1 and are said as 2, the rarer side), "Rare
here: 1 landed within R mi in the last 8 weeks", "None landed within R mi
in the last 8 weeks", "Not enough history near you yet" (no counted yard);
"of <where>" follows "R mi" when given. Then the facts line "T in the last
8 weeks at Y yards (K yards not counted: lists not updating / new to
YardScout)" (only the reasons that apply, singular when one), the subject
("2003-2009 4Runner" / "Civic, any year"), "Most land at: A (9), B (7)"
when the total is 3+, the label "From set-out dates YardScout has recorded.
Past weeks, not a promise.", and eight bars (oldest to newest, `role="img"`
labelled with the numbers). A model the make file does not list reads as
zero arrivals (keys equal the live inventory by construction); a make the
index does not list renders nothing. Styles: end of `docs/styles.css`
("Arrival forecast"), page tokens only.

### Tests

- `python3 scraper/test_arrivals.py` (synthetic DB): 55 checks pass, incl. freeze then flush in week 5
- `node backend/test/forecast_unit.mjs`: 71 pass
- `node backend/test/forecast_e2e.mjs` (Playwright, fixture by routing,
  320/390/1280, dark, missing files, page errors): 70 pass; `SHOTS=1` writes the two owner screenshots (`ops/screens/arrival-forecast-1119-{1,2}.png`, fixture data)
- Re-run unchanged, all pass: test_model_lifespan (32), test_yard_freshness (86), test_landed_models, test_junkyards_json, test_inventory_shards, test_make_normalization, test_model_normalization
- `tools/regress.sh --quick` on 2323047f: 73 passed, 0 failed, 0 skipped (picks up both new tests). Full regression not run (hub runs it on the merged tree).

### For the hub: first real scan after merge

- The log line `[arrivals] window 2026-..: N arrivals ...`: N should be in
  the low hundreds of thousands (the inventory turns over in ~60 days);
  "flush scan" should name thousands (the 10-26..10-31 re-keys at Ryan's,
  U-Pull-It, Prestige and Pull-N-Save fall inside the 8 weeks); "relist"
  tens of thousands is expected (Pick-n-Pull's old-dated re-lists). Bytes
  total should be 4-6 MB; seconds under ~30.
- `docs/data/arrivals/index.json`: 300+ yards, almost all `coveredWeeks`
  8; Wrench-A-Part Holland / UAPI Alexandria / Colorado Auto & Parts / Utah
  Pic-A-Part Orem (Premium) stale if still frozen.
- Spot check: a Pick-n-Pull yard's Civic or F-150 counts per week should be
  steady (no week ten times the others); Ryan's Detroit and U-Pull-It Omaha
  must not show the re-key weeks as a spike.
- The next scan within 20 h must log `[arrivals] kept` and leave the files
  unchanged.

### Open / suggestions (not done)

- Wire-up: the Parts card hook (other builder). Nothing in `docs/app.js`
  calls `YSForecast` yet.
- Unread scans: a yard that could not be read for days counts those weeks
  as covered (arrivals then land on the next read's `first_seen`, which is
  inside the 10-day rule). A per-yard "read" history would make coverage
  exact; `listReadAt` only keeps the latest.
- A yard that re-keys its whole list outside the flush/jump rules (under
  35% / 25%) still counts the re-keyed cars whose dates are within 10 days.

## 2026-11-19 ~11:25 UTC arrivals history: first real build, and rules 2 (bulk week) (hub)

First real build, scan 44500938468 (dispatched by hand on 8c48be12):
`[arrivals] window 2026-09-24..2026-11-18: 196802 arrivals, 144520 rows, 76
makes, 307 yards (4 stale), 3872816 bytes total, 6.9 s; not counted: cold
start 158580, flush scan 9889, no make/model 5, outside coverage 6181,
outside window 6661, relist 5239, yard not in this scan 2940 (of 386297
history rows)`. 77 files, 3.87 MB raw (ford 537 KB the largest).

What the files say:
- Covered weeks per yard: 8 weeks 161 yards, 4 weeks 40, 3 weeks 95, 2 weeks
  6, 5 weeks 1, none 4. The many 3-week yards are the late-October re-keys
  (coverage restarts after a flush) and yards first scanned in the window.
  The history database itself is young: 158,580 of the rows are a yard's
  first scan inside the window.
- Stale (frozen list): Utah Pic-A-Part Orem (Premium), Wrench-A-Part
  Holland, UAPI Alexandria, Colorado Auto & Parts Englewood.
- A big steady yard reads steady: Pick-n-Pull San Jose North 249 to 273 a
  week over all 8 weeks; Stockton 136 to 204; Newark 85 to 139.
- Near zip 95112 (17 yards within 100 mi, all counted): 2003-2009 4Runner
  5 in 8 weeks (0.62 a week); 4Runner any year 36 (4.6 a week); 2007-2011
  Camry 108 (13.75 a week); Tacoma any year 30.

Rules 2, added by the hub the same hour (`ARRIVALS_RULES = 2`):
- **Bulk week.** Three yards showed one week far above their others with no
  single scan being a flush: Pick Ur Part Auto Salvage 0 / 245 / 0,
  Youngstown U-Pull-It 102 / 0 / 0, M&M U-Pull-It Buffalo 0 / 64 / 0. That
  is a list loaded in a batch, not a week's arrivals, and it would have
  put "about N a week" far too high near those yards. Rule: a covered week
  with at least 60 cars and more than 4 x the yard's median covered week
  (lower median, at least 1) restarts coverage after the latest such week,
  like a flush; a yard needs 3 covered weeks to be judged. On the first
  build's numbers it restarts 5 yards (those three, Budget U-Pull-It Bartow
  97 / 0 / 29 / 0 and RTP Pick-A-Part Maiden 0 / 102 / 43 / 1) and drops
  610 of 196,802 arrivals.
- **Rules version.** `index.json` carries `rules`; an index written under
  another version is rebuilt at the next scan whatever its age (the
  20-hour rule still holds between builds of one version). So the next
  scan rebuilds once with rules 2; no extra scan was dispatched for it.
- Tests: `scraper/test_arrivals.py` 63 checks (bulk week, a steady big
  yard untouched, the rules-version rebuild); quick regression 74/0/0.

Open, from the builder and the hub:
- Coverage does not know the days a yard could not be read.
- A list jump at a healthy yard restarts its coverage too (conservative).
- The client calls every yard with under 2 covered weeks "new to
  YardScout"; a yard reset by a flush or a bulk week is not new. Wording
  only; a shell change, so it waits for the next app-side batch.
- The Parts card's forecast counts the seeker's own model and generation,
  not every donor model the interchange finds. A donor-model forecast is
  the natural next step.

## 2026-11-19 — a VIN that decodes as another model is flagged (branch data/model-mismatch-1119)

Follows "need noted by the hub: model mismatches are not flagged" above and
the eighth independent nissan check (1119h: 1 WRONG, lot car
wap-STK039874 listed QX80, VIN decodes as QX60, offered as a plain donor).

### Census (inventory 2026-11-19T11:13:44Z, decodes exported 11-18 23:30)

338,426 cars; 280,551 with a cached decode; 390 with no model on one side;
91 already flagged for make; 280,070 compared. A pair counts when the
listed model and the decoded model (run through `normalize_model` with the
listing's make, as the scan does) share no word and are not the same name
once spaces and punctuation drop: **6,036 cars in 505 (make, listed,
decoded) pairs** (167 pairs with 5+ cars hold 5,494). The hub's earlier
3,143 used a looser comparison.

### The table (`scraper/vin_model_names.json`, every pair sorted by hand)

| list | pairs | cars | flagged |
|---|---|---|---|
| same (another name: platform code, badge, body or trim name, rename) | 428 | 5,737 | no |
| different (another vehicle) | 56 | 121 | **yes** |
| unsure (not settled from names + decode fields) | 15 | 120 | no |
| decode_wrong (the VIN's own series/engine prove the listing right) | 6 | 58 | no |

Each entry carries its basis and car count. `decode_wrong` is a fourth list
the brief did not name: for these the hub expected a flag, but the evidence
says the decode is wrong, not the listing:
- Silverado 1500 / 2500 / 2500HD listed, decoded "S-10" (36 cars, all
  2001): VINs `1GCEC14…`, `1GCGC24…`, `1GCHK24…` carry the full-size C/K
  series code (S-10 is S14/T14), and the decode's own series (1500 / 2500)
  and engines (6.0L V8, 6.6L diesel) are Silverado's.
- Genesis listed, decoded "Equus" (10, 2014): VIN `KMHGC4DD` is the
  Genesis sedan; the decode's own trim (GLS 3.8) and engine (3.8L V6) are
  Genesis; the Equus had only a V8.
- FX35 / FX listed, decoded "FX50" (12, 2011): VIN `JN8AS1M` is the FX35
  (FX50 is `JN8BS1M`), decode engine 3.5L.
Limit: the table is per pair, so a real S-10 VIN listed "Silverado 1500"
would not be flagged either.

Largest different pairs: Subaru Outback / Impreza 30 (VINs JF1GG, trim
"Outback" = Impreza Outback Sport, not the Legacy-based Outback), Fiat 500
/ 500L 12, 500 / 500X 10, Subaru Forester / Outback 5, Forester / Legacy 4
(the VIN is a Legacy Outback), Ram 2500 / ProMaster City 3, Volvo S40 /
S60 3 (S40 ended 2011; the cars are 2013), BMW X3 / 325i 2, X5 / 528i 2,
Chevrolet Blazer / Trailblazer 2 (2004-05: GMT360, not the S-10 Blazer),
GMC C3500 / W4 2, Lexus GS 300 / RX 2 (chassis MCU), Audi A6 / A5 1, BMW
528i / 328i 1, BMW X3 / 328i 1; also Infiniti QX80 / QX60 1 (the 1119h
car), Chevrolet Silverado 1500 / Suburban 1 (VIN 1GN = SUV), Lexus
ES 250 / IS, GS 350 / IS, GS 430 / LS, IS 350 / ES (chassis codes).

Unsure (all 15): Subaru Legacy / Outback 96 (the Outback is the
Legacy-based wagon, its own line since 2005: whether a "Legacy" listing
should match Outback parts is not settled by names), Chevrolet "Blazer
S10/Jimmy S15" / S-10 11 (a feed family label; the VIN is the pickup),
and 13 one-car pairs: 6 where the decode itself is inconsistent (a 2006
CT4, a 1983 ATS, a 1977 280ZX, a 1994 Sebring with a 2001+ series code, a
1901 Fuso chassis, a Sprinter decoded as a 1996 truck-tractor), 4 where the
listing names nothing placeable (MINI "1", Datsun "Sakura", 2001 Mercury
"LTD", 1982 "Crown Victoria"), and Amigo / Rodeo, Sunfire / Sunbird
(1995), TrailBlazer / Blazer (2002).

### What the scan does now (`_vpic_mismatch_msg`)

Year and make checks are unchanged. When the makes agree (no make message)
and the two models share no word, the pair is looked up (make, listed,
decoded; lowercase letters and digits only). `different` adds "VIN decodes
as <Make> <Model> (listed <model>)" to the same `vpicMismatch` field, joined
with "; " after a year message like the make message is. `same`, `unsure`,
`decode_wrong` and pairs in no list are not flagged. The file loads once; a
missing, non-JSON or malformed file logs one WARNING and the scan runs with
year/make only. `_trans_make_conflict` keeps asking the make-only question
(`check_model=False`). Log line per scan: `[vin model] N car(s) flagged:
VIN decodes as another model; not flagged: same name …, unsure …, decode
wrong …, unclassified … in P pair(s); top unclassified: <make> <listed> /
<decoded> <n>, …` (top 10). Cost about 1 s per scan (280k decoded cars).

On the census: **121 cars flagged by model**; 5 of them already carried a
year flag, so cars with any VIN flag go 265 -> 381.

### What a mismatch flag changes today (point 4, as found)

- **Year mismatch**: parts are matched on the VIN's model year
  (`enrich_vehicles`: `match_year` = decoded modelYear; `_spanYear` too);
  the listing year is still shown with the flag.
- **Make mismatch**: nothing is re-matched. Parts are matched on the
  listing's make and model; the decode's trim/series/drive/body/trans
  fields still gate within those parts (as for every car). Only the
  transmission rule claims (VIN code, trim, EPA) are skipped when the makes
  cross maker groups (`_trans_make_conflict`).
- **Any flag (year, make, and now model), app side, no change needed**: the
  car card shows the warning (tooltip "…The VIN is used for matching;
  verify at the yard"); Part Finder `pfDonorIdentity` demotes a Verified
  row to Likely ("the yard's listing doesn't match the VIN — verify"); the
  OEM interchange `pfOemDonorGate` turns a confirmed donor into "if
  equipped: this car's listing and VIN disagree, check the car". So the
  1119h QX80 becomes "if equipped" on the next scan with no app change.
  The backend (alerts, site worker) does not read the flag.
- **Model mismatch, matching left on the listing.** There is no existing
  path that re-matches on the VIN's model (only `resolve_model_blob` for
  generic blob names and the foreign-make resolution, neither of which
  fits), so none was added. If it were: of the 121 flagged cars, 113 would
  get a different parts list (93 different parts, 14 gain parts the listing
  model has none of, 6 lose all), 8 unchanged. The tooltip's "The VIN is
  used for matching" is true for the year only; it is not touched (app).

### Tests

- `python3 scraper/test_vin_model_mismatch.py`: 48 checks (table shape, no
  pair in two lists, every pair really disjoint; no flag on K1500 /
  GMT-400, Outback / Legacy, CC / Passat, ML350 / M-Class, Ram 1500 / Ram
  and three more; flags on QX80 / QX60, Outback / Impreza, 500 / 500L,
  GS 300 / RX, Silverado 1500 / Suburban; no flag on Silverado / S-10 and
  Genesis / Equus (decode_wrong); unsure and unknown pairs not flagged;
  year-only, make-only, brand family, year + model join, check_model=False,
  `_trans_make_conflict`; stats and the log line; malformed table (not
  JSON, missing list, bad entry, missing file): no exception, year/make
  only, one warning).
- Re-run, all pass: test_am_gates, test_interchange, test_inventory_shards,
  test_landed_models, test_listing_trans, test_manual_detect,
  test_model_normalization, test_make_normalization, test_notable_trims,
  test_parts_gaps, test_photo_sources, test_pns_make_model,
  test_vin_schema_upgrade, test_vpic_fixes, test_wap_photo,
  test_yard_freshness.
- `tools/regress.sh --quick` on 53f641ee: 75 passed, 0 failed, 0 skipped (picks up the new test).

### Open / for the hub or owner

- Decide whether a `different` car should be matched on the VIN's model
  (113 of 121 would change parts) and, if so, whether the tooltip stays.
- Grow the table from the scan log's "top unclassified" pairs (new cars and
  new decodes bring new pairs; unclassified pairs are never flagged).
- `decode_wrong` is per pair; a per-VIN check (GM series code, Hyundai /
  Infiniti VDS) would let a real S-10 under a "Silverado" listing be
  flagged.
- Legacy / Outback (96 cars) is the one large unsure pair; an owner call on
  whether an Outback is "another vehicle" for parts would settle it.

## 2026-11-19 ~15:20 UTC (hub) first scan with the model flag and arrivals rules 2: confirmed

Scan 44535632042 (commit b22c3640):
- `[vin model] 118 car(s) flagged`; not flagged: same name 5,751, unsure
  122, decode wrong 57; 1 unclassified car in 1 pair, Chevrolet "10 Van" /
  "G-Series" (to sort into `scraper/vin_model_names.json` with a basis;
  not flagged until then).
- `[arrivals]` rebuilt under rules 2 (`index.json` `rules: 2`): 196,272
  arrivals, 307 yards (4 stale); 610 arrivals left out under the bulk-week
  rule; covered weeks now Pick Ur Part 1, M&M Buffalo 1, Youngstown 2, RTP
  Maiden 2, Budget Bartow 3.
- Live load 15:15 UTC: forecasts draw on Parts, Cars and Alerts with the
  new files; no page errors.
- Still open here: re-match the flagged cars' parts on the VIN's model
  (owner's decision; 113 lists would change); Subaru Legacy / Outback (96
  cars, `unsure`); the scheduler gap (no cron scan since 05:13 UTC; a
  backup trigger is recommended, not built).

## 2026-11-19 ~15:35 UTC (hub) correction to the entry above

"The scheduler gap … a backup trigger is recommended, not built" is wrong.
Two backups exist (`.github/workflows/scan-watchdog.yml` and, independent
of GitHub's scheduler, `backend/src/scan_watchdog.js` on Cloudflare's
hourly cron, token configured, last decision at the API's `/v1/health`).
Both start a scan when the last successful one began 5+ hours ago. Nothing
is open on this; see `ops/hub.md` 15:35 UTC.

## 2026-11-19 — a "different" VIN is matched on the VIN's vehicle (branch data/vin-rematch-1119)

Owner (11-19 16:20 UTC): do what the hub thinks; the hub's task followed the
open item of the model-mismatch section above.

### Rule (`scraper/junkyard_scraper.py`)

- `_vin_rematch_model` (~line 25886): returns (make, model) to match on
  when the pair (listing make, listed model, decoded model) is hand-sorted
  `different` in `vin_model_names.json` and there is no make mismatch. Make
  = the VIN's make through `normalize_make` (`_vin_make`, ~25875); it differs
  from the listing only inside a brand family (one car on the b22c3640 lot:
  a "Saturn L-Series" with a 1G1 Chevrolet Malibu VIN). The flag text uses
  the same make ("VIN decodes as Chevrolet Malibu (listed L-Series)").
- `enrich_vehicles._apply_match` (~27301): the year path's precedent. The
  match year was already the VIN's; now make and model are too for these
  cars. Same fields written (`_matches`, `_top_parts`, `_max_value`,
  `_display`; `_spanYear` as before); same tier rules (`match_vehicle`'s
  `option` / `body` / `drive` / manual gates, run on the VIN decode as for
  every car). Only rows the parts table already has for the VIN's vehicle
  can appear (rules 3 and 4). `make`, `model`, `year` of the record stay the
  listing's: display, list search, watches and catalog-donor lookup by
  listing are untouched. `output_json` adds `vinRematch` ("Infiniti QX60")
  to the entry (not in the compact payload; for the log and audits).
- `same`, `unsure` (Legacy / Outback stays there), `decode_wrong`, pairs in
  no list, and make mismatches: no change. A broken table: no flag, no
  re-match, one warning (tested through `enrich_vehicles`).
- Log: `[vin model] N car(s) flagged: VIN decodes as another model (M
  matched on the VIN's model); …`.
- `vin_model_names.json`: Chevrolet "10 Van" / "G-Series" sorted `same`
  (the G10 half-ton full-size van; vPIC's G-Series), the one unclassified
  pair in scan 44535632042's log.

### What a user sees on a re-matched car (no app change)

The year path shows nothing beyond the flag either. On the car card: the
listing's name and year; the orange `vpicMismatch` chip "VIN decodes as
Infiniti QX60 (listed QX80)" whose tooltip already says "The VIN's factory
decode disagrees with the yard listing — the lot sign may be mislabeled. The
VIN is used for matching; verify at the yard." (now true for the model as
well as the year); the parts table is the QX60's. Part Finder: every flagged
car is demoted from Verified to Likely ("the yard's listing doesn't match
the VIN — verify"); OEM interchange rows become "if equipped: this car's
listing and VIN disagree, check the car". Every re-matched car carries the
flag (tested over every `different` pair), so none is ever Verified there.
The car card's own "VIN-confirmed" badge (`trim_status` "vin", the decode
confirms a trim/drive gate) follows the year path's tier rules unchanged:
2 re-matched rows on 2 cars carry it on the b22c3640 lot.

Proposed wording (not built; a data-field change, shown by released apps
in the same chip): "VIN decodes as Infiniti QX60 (listed QX80); parts
matched on the VIN". One string in `_vpic_model_mismatch`; the year
message could gain the same tail.

### Before/after on the committed lot b22c3640 (`scraper/vin_rematch_2026-11-19.json`)

Built offline from git objects (inventory + vin_decodes.json.gz at
b22c3640), no scan. "before" equals the published partSet for all 120 cars.
120 cars re-matched; 112 lists change, 8 unchanged; rows 889 -> 838 (323
added, 374 dropped); 14 cars gain a list (had none), 6 lose every row;
31 cars carry at least one "if equipped" row after. Examples:
- wap-STK039874 (Wrench-A-Part Holland), 2017 Infiniti QX80 -> QX60:
  drops 3rd Row Seat, Bose Amp + Speakers, Power Liftgate Motor (QX80
  rows); gains 14 general QX60 rows (headlights, mirrors, A/C compressor,
  modules …).
- 2006 Subaru Outback (VIN JF1GG, Impreza Outback Sport) -> Impreza, 30
  cars: e.g. drops Roof Rails + Crossbars and the Outback headlights, gains
  the Impreza's OEM Headlights.
- 2000 Chevrolet "Silverado 1500" with a 1GN (Suburban) VIN -> 2002
  Suburban: drops Tailgate and pickup tow mirrors, gains 3rd Row Seat,
  Rear Barn Door Glass.

### Make mismatches (the older check), unchanged

105 cars on b22c3640: 28 within one maker group (GMC / Chevrolet,
Chrysler / Dodge / Ram: 25 of them have a parts list, matched on the
listing's make and model, which is right for twins), 77 across groups. Of
the 77, 56 have no parts list (motorcycles, ATVs, semis: "Atv /
Motorcycle" listings, International trucks) and 21 do, all on the
listing's make and model: a Titan whose VIN is a Yamaha YZF-R1, a Yaris
with a Timpte trailer VIN, Tribecas with CPS trailer VINs, an Accord with
an International 9400i VIN, Acura CL / RL with Dodge Ram VINs, a Passat
with a Corolla Matrix VIN, a Sequoia with a Town and Country VIN, … These
read as a wrong VIN typed onto the car (a trailer or a semi on a self-serve
lot's car row), so the VIN's vehicle is the weaker evidence; re-matching
on it would be wrong for most. Today their parts use the VIN's model year
(`match_year`), 15 of the 105 have a year that differs.
Recommendation (not built, a different rule): when the makes cross maker
groups (`_trans_make_conflict`, already used to drop transmission claims
for the same reason), match on the listing year too, and keep the flag.
**Built after hub review, see "Addition" below.**

### Hub decisions (review of 19b511ef)

Accepted as built. "Parts only" watches: whether a car has parts is match
logic (rule 6 allows it to improve); no change. Chip wording "…; parts
matched on the VIN": not now (no layout test for a longer chip in released
shells); `vinRematch` is enough for a later app line. The E-350 7.3L Power
Stroke row goes to `ops/parts.md`; the table is left alone.

### Addition: a VIN of another maker group steers nothing

When `_trans_make_conflict(v, vin_dec)` is true (the listing's make and the
VIN's make are in different maker groups), `enrich_vehicles._apply_match`
marks the car `_vin_other_vehicle` and drops the decode for matching:
- **Changed:** match year = the listing's year (was the VIN's);
  `_spanYear` / `spanYear` = the listing's year (modelYears spans);
  `match_vehicle(..., vin_decode=None)`, so no decode gate (trim, drive,
  body, transmission, hybrid) confirms or rules out a row and no row is
  "VIN-confirmed" (gated rows are "if equipped", as for a car with no
  decode). In `output_json` the decode is not read: no `vpicTrim`,
  `vpicTrimQuality`, `vpicDecodeWell`, `vpicSeries`, `vpicDriveType`, no
  engine or body from the decode, and the transmission resolves from the
  listing only (the decode's own transmission used to be applied; only the
  rule claims were skipped). The payload's vpic side table therefore
  carries only the flag for these cars, so watch trim/drive filters,
  landed drive and notable-trim hits no longer read the other vehicle.
- **Kept:** `vpicMismatch` (the year and make messages, from the real
  decode); `_vpic` itself (the decode cache and the decode-well count).
- **Already safe, unchanged:** `resolve_model_blob` and `_scion_by_vin` run
  before the check and only use a decode whose make agrees; the
  foreign-make resolution changes the listing's make to the VIN's when it
  applies, after which the makes no longer conflict.
- One maker group (GMC / Chevrolet, Chrysler / Dodge / Ram): unchanged.
- Log line adds "K VIN(s) of another maker's vehicle ignored for matching
  and specs".

On b22c3640 (`crossMakeGroup` in `scraper/vin_rematch_2026-11-19.json`;
"before" equals the published list for every car): 105 make mismatches,
28 in one group (unchanged), 77 across groups. 21 had a parts list; 12
had a VIN year different from the listing's (the earlier 15 counted all
105; 3 are one-group cars and keep the VIN year). 7 lists change, rows
169 -> 198 (rows the other vehicle's decode had ruled out come back as
"if equipped"); 0 VIN-confirmed rows dropped. Example: a 1994 Ford F-150
with a 2002 Nissan Sentra VIN was matched as a 2002 F-150 (Headlights,
Tailgate); now as a 1994 (OBS Grille + Headlight Bezels, Tailgate
straight, rust-free, Bench Seat).

Tests: `test_vin_model_mismatch.py` 87 checks (+14: cross-group flag kept,
listing year, parts with no decode, no VIN-confirmed row, no re-match,
output without decode specs / engine / body / VIN transmission, listing
fields and spanYear; one-group car keeps the VIN year, decode gates and
specs; log line). `tools/regress.sh --quick` on 3634d957: 75 passed, 0 failed, 0 skipped.

### Tests

- `python3 scraper/test_vin_model_mismatch.py`: 73 checks (48 before + 25:
  re-match for `different` incl. the brand-family make, none for same /
  unsure / decode_wrong / unknown / make mismatch / no decode; every
  `different` pair re-matches and is flagged; through `enrich_vehicles`
  with stubbed decodes: QX80 listing gets the QX60 rows, listing fields
  unchanged, `vinRematch` + `vpicMismatch` in the output entry, a `same` car
  keeps its listing match, a broken table neither raises nor re-matches).
- Re-run, all pass: test_am_gates, test_interchange,
  test_inventory_shards, test_landed_models, test_listing_trans,
  test_manual_detect, test_model_normalization, test_make_normalization,
  test_notable_trims, test_parts_gaps, test_pns_make_model,
  test_vin_schema_upgrade, test_vpic_fixes, test_date_sanity,
  test_model_lifespan.
- `tools/regress.sh --quick` on 9ecd4336: 75 passed, 0 failed, 0 skipped.

### Open / noticed

- "Parts only" watches (`matchOnly`, app `watchlistMatches` and the
  scraper's local watchlist) read whether a car has parts. Watch records are
  never touched, and make / model / year matching is unchanged, but for the
  20 cars whose list appears (14) or disappears (6) a parts-only watch on
  the listing's make / model would now include / exclude them. CLAUDE.md
  rule 6 allows the match logic to improve; the hub's brief asked that
  what watches match not change, so this is named here for a decision.
- A 1993 Ford "F-450 Super Duty" with an E-350 VIN gains "7.3L Powerstroke
  Parts (verify engine)", an existing E-350 row; the Power Stroke began in
  1994.5, so the row's year window is a question for the parts workstream.

## 2026-11-23 17:28 UTC (hub) VinPlus refuses every search since 11-22 21:33 UTC; reader stops after 3 refusals (`f48cd23c`)

What happened and the fix are in `ops/hub.md` (same time). In the reader:
`VINPLUS_STOP_AFTER = 3`, shared by `fetch_vinplus_inventory` and
`_ipull_apply_api_photos`; `_vinplus_search(..., failed=[])` reports an
unanswered or unsent make; a yard with any is left out whole. The log line to
look for: "the service answered 429 (too many requests) 3 times in a row
… no more searches are sent in this scan", then "22 yard(s) got no full
answer and keep their last copy; … N searches were not sent".

Queued for the data builder (none started):
1. **Fewer VinPlus requests once it answers again.** We sent ~1,124 searches
   a sweep, 6 to 8 sweeps a day. Proposal for the owner: read these yards
   twice a day, or whatever the provider says it accepts.
2. **A scheduled scan right after a dispatched one.** Skip a `schedule` run
   when another scan succeeded and started under 3 h ago. Pitfall: a run whose
   scan job is skipped still concludes "success", and both watchdogs
   (`scan-watchdog.yml`, `backend/src/scan_watchdog.js`) measure from the
   last successful run's start, so a skipped run would push the next real
   scan out. They must ignore such runs (or the run must not end "success").
3. **Say "bot check" when it is one.** Pull-N-Save's make list came back HTTP
   202 with a page that only reloads itself; Bevell's, Route 34 and Budget
   Winter Garden logged "table/form not found — layout changed?" in the same
   scans. The readers should recognise a challenge page and say so (and the
   yard then gets a note, rule 2), instead of pointing at a redesign.
4. **iPull-uPull photos** come from the same search each scan: while it is
   refused those cars publish without photos. Carry the last photo codes.
5. **Ops email headline** read "All good" with 33 yards on their last copy.

## 2026-11-24 00:23 UTC (hub) VinPlus: asked less (`aa9d2de8`); iPull-uPull keeps photo codes; items 1, 4 and 5 of the 11-23 list done

- Item 1 done: `VINPLUS_MIN_HOURS` 11, `VINPLUS_YARDS_PER_SCAN` 8,
  `VINPLUS_KEEP_MAX_HOURS` 24 (`_vinplus_plan`, pure); kept reads in
  `db.reader_rows` (`store_reader_rows` / `load_reader_rows`). Both
  numbers read the environment, so the provider's answer can be applied
  without a code change. Log line: "[VinPlus] asked N yard(s) this scan,
  reused the last read of M".
- Item 4 done: `_ipull_kept_photo_codes`, seed
  `scraper/ipull_photo_seed.json` (3,359 codes as of 11-22 17:58 UTC).
  Log line: "[iPull-uPull photos] N of M cars with photos (… K got no
  answer, P photos kept from earlier answers)".
- Item 5 done in the backend (`carriedLong`, `1f4395dc`).
- Still queued: 2 (scheduled scan right after a dispatched one), 3 (say "bot
  check" when it is one). New: **6.** Pull-N-Save reads 2 of 8 yards with no
  log line for the six that return nothing (11-23 16:23 and 19:41 scans): the
  reader should say what each yard answered. **7.** The 6,269 VinPlus photos
  on 10-hour links: with reads 11 h apart they show part of the time; if the
  provider accepts a faster pace for the 9 photo yards, lower their hours.
  **8.** Unverified idea, only with the provider's OK: one search per yard
  with no make, split by year, instead of 49 per yard.

## 2026-11-24 04:34 UTC (hub) first scan on `aa9d2de8` checked; one more queued item

Confirmed in scan 45304723909: iPull-uPull 3,293 photos kept and published;
VinPlus "asked 8 yard(s) this scan, reused the last read of 0", 4 searches
sent, still refused. Details in `ops/hub.md` (same time).

Queued: **9.** STALE-KEEP's cap reads `unchangedScans` (scans since the list
last changed), so a yard whose list was quiet before its source failed is
dropped after fewer than 30 carried scans (Bessler's Louisville: last read
11-22 17:58, drops about 11-25, 2.5 days, not 5). If the owner wants "about 5
days since the last read", count from `listReadAt`. That shows an unread
list for longer, so it needs the owner's word.

## 2026-11-29 — ten new self-service yards (branch `data/new-yards-1129`, hub reviews and merges)

Asked by the hub: back above 300 live yards (279 on 11-29) by adding new
yards only; the 31 missing for outside reasons (VinPlus 429, Pull-N-Save's
blank stores, U-Pull-R captcha) and the five yards refusing GitHub's network
were left alone. Full account per yard: `scraper/INDEPENDENT_YARDS.md`
("2026-11-29 — New-yards pass") and the registry.

Added (10 yards, about 8,800 cars counted, 111 requests a scan on 9 hosts):
DIY Auto Parts (Denmark TN, 620), Tri-State U-Wrench and Save (Jackson MO,
1,140), Ewe Pullet (Garretson SD, 1,128, no set dates published), U Jerk It
Hwy 60 Pick & Pay (Mulberry FL), Pull & Save Auto Parts Spokane Valley (1,041)
and Mead (1,065) WA, Lucky's Self Serve (Grand Rapids MI, 1,875), Recyc-Auto
(Napierville QC, 323), Jack's Used Auto Parts (Cincinnati OH, 1,110), Your
Part (Hinesville GA, 509). Six are config entries on existing readers
(`CRUSH_TABLE_SITES` x4, `IIS_UPULL_SITES`, `CRUSH_MVC_SITES`); three are new
readers (`fetch_pullandsave_inventory`, `AUTOLISTING_SITES` /
`fetch_autolisting_site`, `fetch_recycauto_inventory`). All send the scanner's
own name; no photos; no existing reader's behaviour changed (shared changes:
a new header key, "Date Set in Yard", that no older CRUSH-table tenant has,
and three per-tenant options no older tenant sets: `require_make_model`,
`extra_fields`, `open_last_cell`).

Data-quality notes for this workstream:
- Pull & Save's "DATSUN - NISSAN" make is split by model year in its reader
  (1984+ Nissan, else Datsun) and "OLDMOBILE" is read as Oldsmobile. Its Jeep
  Compass/Patriot rows are filed under PLYMOUTH with Jeep VINs; left for the
  scan's other-make VIN rule (`resolve_other_make_model`). Worth a look in the
  first scan log.
- Lucky's (same plugin as Weller) uses short model codes: CHERGRAND,
  AVALNCH15, BLAZERS10, S10PICKUP, CROWN VIC. Passed through; candidates for
  `_MODEL_CANON_BY_MAKE` once the first scan shows the full list (with the
  app/Worker mirror rule).
- Ewe Pullet publishes no set date; its cars show "set-out date unknown"
  and never "new".

Not done, needs the hub or owner:
- **Ario**: `ario.autorecycler.io/robots.txt` still says `Disallow: /yard/`
  for every crawler (read 11-29). No Ario yard was added or probed (Harold's,
  JDM, Southside, Santa Maria, Paul's other six, Carolina Salvage and Nicklin
  embeds). If the owner says yes, each is an `ARIO_CHAINS` entry after a
  freshness probe.
- **Terms** forbid our use at Littleton U-Pull-It (fresh, 1,091 cars),
  Central Florida Pick & Pay (1,283) and Blue & Gold (about 1,600): about
  4,000 cars behind three notes to the yards (contacts are in the
  INDEPENDENT_YARDS.md table). No outreach text written here; outreach is the
  yards workstream's file.
- **Site links**: `gen_yard_site_links.py` has the ten new entries; run it
  after the first scan that has these yards (it rewrites `docs/app.js`).

Tests: the seven new `scraper/test_*.py` files pass; the `tools/regress.sh
--quick` result is in the commit message.

### 2026-11-29 batch 3 (after b1a18c75 merged batches 1-2)

Two more CRUSH static-table tenants: Meeks Pic-N-Pull (Martinsville VA, 903
cars, VINs, arrivals to 11-25) and Midwest Pull N Save (Tulsa OK, 908 cars,
arrivals to 11-17). One GET each. Tests `test_meeks.py`,
`test_midwestpullnsave.py`. Midwest's colour column often says "UNKNOWN",
published as given ("Unknown"). Ario still held (hub, 11-29); the three
terms-blocked yards were emailed by the hub and are not added.

### 2026-11-30 Ario candidates (owner said yes): probed, none added

Read only through the reader's own functions (org table + `search-inventory`,
2 s apart). JDM (461 rows, only 8 dated 2026), Southside (two set-outs since
June), Harold's (09-29), Santa Maria (08-24) are not fresh lots. Paul's
South Bend, Knox and Elkhart North are live but undated; Knox and Elkhart
North gained items in November by Ario's id sequence: held for a hub call
(one `ARIO_CHAINS` entry each). Carolina Salvage and Nicklin are not Ario
(the 11-29 note was a fingerprint error; corrected). Details:
`scraper/INDEPENDENT_YARDS.md` "2026-11-30".

### 2026-11-30 (later): Ewe Pullet's 114; Wangelin's Auto added

- Ewe Pullet's drop to 114 (scan 46399587115) is the site's own list: one
  page of 114 cards, no pager, its Chevrolet filter shows the same 30. Not a
  reader bug; no code change. STALE-KEEP carries the 11-29 list until its cap.
  Watch whether the deck comes back or stays a recent-arrivals list.
- Added Wangelin's Auto (Davenport IA, yardconnect-pro, 135 cars, set dates
  to 11-25). The yardconnect reader gained a per-tenant `"headers":
  "yardscout"` option; only Wangelin's sets it. Test `test_wangelins.py`.
- Search leads are thin now: a state-by-state and platform-wording pass
  found one fresh, allowed yard. Leads that failed are listed in
  `scraper/INDEPENDENT_YARDS.md` "2026-11-30 (later)".

## 2026-12-01 (hub) asked of the scan workflow: push to the API only after Pages has deployed the commit

- The owner's Orem 4Runner alert (ops/hub.md, 2026-12-01): `scan.yml` pushes
  the commit and then "Push inventory to API backend" right away; the alert
  pushes go out ~14:36:40, Pages deployed the same data 14:37:18, and the
  site's edge kept the old manifest up to 5 min more (now 30 s). Apps already
  on phones (1.13.3 / 1.13.4) open the old list when tapped that early.
- Ask: before the API push step, wait (bounded, up to 5 min) until GitHub
  says Pages has deployed this commit (`gh api repos/benvuolo/yardscout/pages/builds/latest`
  `.commit` == this sha and `.status` == built, or the pages deployment for
  the sha is success), then about 30 s more for the edge copy; then push. On
  timeout, push anyway and say so in the run log. Ask GitHub, not
  yardscout.io: no polling of our own site (standing rule).
- **Done by the hub 2026-12-01 (owner: "do what you think for the
  suggestion"):** `tools/wait_pages_deployed.py` + a scan.yml step "Wait for
  GitHub Pages to deploy this scan" between the commit and the API push.
  Reads the Actions run list (job token, `actions: read`); done when a
  successful "pages build and deployment" run is for the scan's commit or a
  later one on main; then 35 s for the edge copy; up to 6 min, then pushes
  anyway with a warning; `continue-on-error`, never fails the scan. Only runs
  when the scan pushed a commit. Tests: `tools/test_wait_pages_deployed.py`
  17/0; tried against the real run list (found the covering deploy in 0-1 s).
  Cost: the API push (and alerts) now go out about 1.5-2 min after the scan
  commit instead of at once.

## 2026-12-01 19:30 UTC (hub) Ewe Pullet - Garretson: the site now shows one page of ~114 cards

- Since the 11-30 04:40 scan the reader gets 114 cars (was 1,128); STALE-KEEP
  carries the 1,128 (open issue "1 yard not read for 12+ hours"). One look
  from here: `?k=1&pagenum=1/2/3` all return the same page (same length, ~114
  cards, the deck's only page link is pagenum=1). So it is the site, not a
  page-size change on our side: either the yard trimmed its list to the
  fresh set, or the deck is half-broken again (it showed "No Results" from
  10-27 to 11-17, then came back on 11-29).
- The carry stops after 30 scans from the 11-30 list change (about 12-05).
  If the site still shows ~114 then, those are its real list. Ask for the
  data workstream: decide before then whether to accept the 114 (and say so
  in the yard note) or hold the yard as "waiting on the yard"; do not keep
  serving 1,128 cars the yard no longer lists.

## 2026-12-02 (hub) Ario rate-limits us: reader now asks less (b954f020)

- Seen in the 12-02 ops email: 24 yards carried 12+ h and 6 dropped as
  missing. The 12:23 scan log: Ario live read 13 yards (Ryan's, EZ Pull N
  Pay x7, ...), then `search-inventory` answered 429 for every yard after
  (31 skipped, 94 rate-limit lines, 3 x 30 s retries per yard for 45 min).
  The list order was fixed, so the same ~30 yards (Foss, UAPI, Auto Parts U
  Pull, A & A, L and L, Samson, RG, Youngstown, Roberts, Baughman's, A-1,
  Eichelberger's, Pocatello, H and H, Cash-N-Carry, Milliron, Grandpa
  John's, ...) were never read; their carries ran out (Foss Chesapeake /
  Havelock / La Grange, UAPI Alexandria, Youngstown, Smith Pawnee City
  missing).
- Change (hub, same pattern as VinPlus aa9d2de8): yards asked oldest full
  read first; after 2 refused yards in a scan, no more asking; a yard not
  asked reuses its last full read from `db.reader_rows` ("ario:<source>/
  <code>") while under 36 h old, else its last published copy stands
  (STALE-KEEP); VIN look-ups skipped in a refused scan, cap 300 (was 600).
  Rule 2: asking less, nothing else. Test `scraper/test_ario_stop.py` 13/0;
  regress --quick 100/0/0.
- Expect: first scan on b954f020 reads the never-kept yards first; within
  ~3-4 scans every Ario yard has a kept read and the 6 missing come back.
  Watch the scan log line "[Ario live] ... asked N, reused the last read of
  M". If Ario refuses at under ~5 yards a scan, the 36 h window will not
  cover all 44: then lower the page count (ask the feed for fewer pages) or
  ask Ario (autorecycler.io) for a feed or a rate we can live with.
- Smith Auto Self Serve - Pawnee City IS an Ario yard (`ARIO_CHAINS["smithauto"]`;
  corrected 12-02 21:25, the earlier "not Ario" was wrong). All 6 missing are Ario.
- 2026-12-02 18:13 UTC, first scan on the change (run 46932362768, hub
  dispatched it; GitHub's 16:00 schedule had not fired): Ario answered 8
  yards (Ryan's, EZ Pull N Pay x7: 8,547 cars, ~215 requests at 40 a page)
  and refused the 9th and 10th; the reader stopped there ("asked 8, reused
  0, 36 keep their last published copy"), VIN look-ups skipped. Nothing was
  kept before this scan, so the order was the config order; from the next
  scan the never-read yards go first (Foss, UAPI, ...). At ~8 yards a scan,
  each of the 44 Ario yards is read about every 5-6 scans (1-1.5 days);
  between reads it shows its last read (reuse under 36 h, then STALE-KEEP).
- Ario allows us about 8 yards per scan. With its robots.txt note ("Paid
  Website Search / embed product — not for organic indexing") and its own
  consumer site (upullyards.com), this may be deliberate. Not raising the
  page size or anything else to get more out of it (rule 2). Owner decision
  asked 12-02: contact Ario (no address found yet, ops/yard-outreach-drafts.md
  section 10) and/or the yards (EZ Pull N Pay, Foss, UAPI, Paul's) for a
  direct feed.
- 2026-12-02 21:05 UTC check: no scan since 17:12 (GitHub skipped its
  20:00 slot again; since 12-01 00:00 it started 2 of 12 slots, both over
  an hour late).
  The Cloudflare watchdog (`backend/src/scan_watchdog.js`) starts one at
  22:23 UTC (5 h after 17:12) unless GitHub does first; a scan takes about
  1.5 h. The hub reads that scan's Ario line at 02:00 UTC 12-03 (scheduled
  check). Nothing new for the owner until then.
- 2026-12-03 02:05 UTC check, second scan on the change (run 46973861542,
  started 21:23 by the Cloudflare backup trigger at its new 3 h 45 limit):
  "[Ario live] 17352 vehicles across 19 yards; asked 11, reused the last
  read of 8 (under 36 h old), 25 keep their last published copy". Read this
  time: Foss x6 (Winston-Salem, Jacksonville, La Grange, Chesapeake, Wilson,
  Havelock), UAPI x5 (North/South Shreveport, Bossier City, Monroe,
  Alexandria); refused at UAPI Texarkana (offset 440) and Auto Parts U Pull
  Shelby, then stopped. Reused: Ryan's + EZ Pull N Pay x7. Rotation works.
- Of the 6 missing: Foss Chesapeake, Havelock, La Grange and UAPI Alexandria
  are back. Youngstown and Smith Pawnee City not yet (not asked).
- Three other Ario yards dropped instead: Colorado Auto & Parts - Englewood
  (list unchanged since 10-28), Paul's Auto Yard - Lake Station (since
  11-10), Parts YoU Pull - Amite (since 11-25, 30 scans). Not asked in the
  last two scans, and STALE-KEEP does not carry a list unchanged for 30+
  scans, so they go missing until read. They have no kept read yet, so the
  planner asks them among the first ~25 "never kept" yards (01:23 or 05:23
  scan). At ~11 yards a scan every yard has a kept read within ~3 scans,
  and then 44/11 = 4 scans (16 h) between reads, inside the 36 h reuse
  window: all 44 published every scan from then on. Possible refinement for
  the data workstream (likely moot after the first round): among never-kept
  yards, ask first those with no carry. Log noise: the reader still prints
  "independent chain ... returned 0 vehicles" for a yard simply not asked.
- Live: 292 yards (323 in yard_health, 31 missing), 319,759 cars (scraped
  22:33). Scans now 4 h apart: 21:23, 01:23 (in progress).
- Owner answered 12-02 on direct Ario feeds ("if we have access already
  dont ask for access"): we can read every Ario yard, so no emails to them.
- 2026-12-03 07:10 UTC check, scans 3 and 4 on the change:
  - 01:23 (47011191076): "25192 vehicles across 26 yards; asked 7, reused
    19, 18 keep their last published copy". Read UAPI Texarkana, Auto Parts
    U Pull Shelby + Lincolnton, L and L, A & A, Samson, RG Anthony; refused
    at Youngstown (offset 320) and Roberts Moffett.
  - 05:23 (47042267653): "33268 vehicles across 35 yards; asked 9, reused
    26, 9 keep their last published copy". Read Youngstown, Roberts,
    Baughman's, A-1 Crashed Cars, Eichelberger's, U Pull Pocatello, H and H,
    Cash-N-Carry, Milliron; refused at Smith Pawnee City (offset 480) and
    Grandpa John's.
  - Ario allows 7-11 yards a scan. Not read yet under the rotation (asked
    first at 09:23): Smith Pawnee City, Grandpa John's, Parts YoU Pull
    Amite, Colorado Auto Englewood, Aero Shreveport, Paul's x4. Of these,
    Smith, Amite, Colorado and Paul's Lake Station are missing (no carry,
    lists frozen); the others are carried.
  - First reuse expiry: Ryan's + EZ x7 (read 12-02 17:12) pass 36 h at
    12-04 05:12. At ~8 yards a scan the round is ~5.5 scans (22 h), so
    they are re-read before then.
- Live 293 (323 in yard_health, 30 missing), 321,751 cars (scraped 06:24).
  Missing: 23 VinPlus, 3 U-Pull-R, Pull-N-Save Glendale, and the 4 Ario
  above (Youngstown back at 05:23; Foss x3 and UAPI Alexandria back at 21:23).
- 2026-12-03 11:05 UTC check, 09:23 scan (47075594083): "40308 vehicles
  across 44 yards; asked 10, reused the last read of 34" and nothing left on
  a last copy. First round done: every Ario yard has a kept read. Smith
  Pawnee City, Parts YoU Pull Amite, Colorado Auto Englewood, Paul's Lake
  Station all back (Colorado and Lake Station lists still frozen since 10-28
  / 11-10; Ario serves the same list).
- Live 297 (323 in yard_health, 26 missing), 321,174 cars (scraped 10:36).
  Missing: 22 VinPlus (earlier hub notes said 23; it is 22), 3 U-Pull-R,
  Pull-N-Save Glendale. No reply yet to the 12-02 follow-ups.
- Coverage request (Parts tab digest 10:40): "Shelton Auto Parts, Temple
  Georgia", the requester left an email. For the coverage workstream to
  verify (self-service or not, inventory online or not).

## 2026-12-09 (hub) Pick-n-Pull renames: relabels mapped back (`8a0230f37`); merges still open

What happened: between the 2026-12-08 18:25 and 22:26 UTC scans Pick-n-Pull's
own API changed its model names (its catalog now uses salvage-industry
descriptions). Same car ids before and after: 42,682 cars before, 48,606
after, 42,480 in both, 3,983 of those renamed, 55 also changed make. 890 PnP
cars lost their parts value (no parts row under the new name). Found from
two owner-side symptoms: watches on Honda "Civic Wagon" and Infiniti
"G Coupe" stopped matching.

Fixed (1,361 of the 3,983 cars): `PNP_MODEL_RENAMES` in the scraper maps the
47 pure relabels back when the cars are read. A pure relabel is a name no
other chain uses whose cars all had one name the day before, the name we and
the other chains use: Mercedes C/E/S/ML/GL/R/CL/CLK/SL (and "C GENERATION
2006") to the -Class names, Chevrolet S TRUCK to S-10, EXPRESS G1500-G3500 to
Express 1500-3500, CAPTIVA to Captiva Sport, Acura 3.2TL/3.5RL/3.2CL/1.7EL
and their kin to TL/RL/CL/EL, CAMRY NEW GENERATION to Camry, SCION XB to xB,
Nissan TRUCK/720 and Isuzu CONVENTIONAL/PUP to Pickup, Kia NEW SPECTRA/NEW
SPORTAGE, VW NEW JETTA/CITY JETTA/NEW GTI/TOUAREG 2, Lexus GS GENERATION
2006 and CT, and seven one-to-three-car names. GMC S TRUCK goes by year:
S-15 through 1990, Sonoma from 1991. Per-row counts are in the code comment.

Rule 6: the same labels went into both watch-matcher mirrors (app
`MODEL_RENAMES_2026_10`, Worker `MODEL_RENAMES`), both ways. A watch saved
on PnP's label during the window keeps matching the car under our name, and
a watch on our name matches the arrivals the Worker already stored under
PnP's label (arrivals keep the first sighting). One exception, tested:
Mercedes "CLK" is not remapped because other chains publish CLK; a
CLK-Class watch misses only the CLK arrivals stored during the window.
Tests: `scraper/test_pnp_model_names.py` (new: ingest cases, table shape,
canonical targets, no merge mapped, both directions in both mirrors, mirrors
agree), `test_model_normalization.py`; `tools/regress.sh --quick` 102/102.
sw cache jh-v229.

Still open (2,622 cars), for a VIN-based fix: names that merged several
of ours, or moved a car into a name others use. These cannot be mapped by
name; the VIN decode (vPIC model, series, trim, bodyClass) has to choose.
Largest groups (cars):
- Subaru Outback to Legacy 169 (and 23 Outbacks to Impreza); Legacy Wagon
  to Legacy 80; Impreza Wagon to Impreza 34
- Ford F-250 Super Duty to F-250 118, F-350 Super Duty to F-350 51;
  Chevrolet Silverado 2500HD to Silverado 2500 43; GMC Sierra 2500HD 21
- GMC Sierra 1500 to NEW SIERRA 94 (NEW SIERRA also holds Sierra Classic
  1500 and a few 2500s)
- hybrids to the base model: Civic 90, Escape 53, Camry 36 (+26 into
  CAMRY NEW GENERATION, now Camry), Altima 30, Fusion 26, Highlander 21,
  Accord 20
- Lexus generations merged: ES 300/330/350 to ES (154), RX 300/330 to RX
  (90), LS 400/430 to LS (46), GS 300 to GS 20
- GMC Yukon Denali to Yukon XL 39 and to Yukon 34 (check: a Yukon Denali
  is not a Yukon XL)
- Infiniti FX to FX35 47, G Sedan to G37 40, M to M35 21; Chrysler 300 to
  300C 46 (not every 300 is a 300C); Saturn SL to SL2 27
- Ram 1500 (make Ram) to Dodge Ram 1500 45 (make changed)
- Kia Rio5 to Rio 29, Forte Koup to Forte 21; VW Passat Wagon to Passat
  25; Mitsubishi Montero Sport to Montero 24; Chevrolet S-10 Blazer to
  Blazer 24; MINI Countryman/Clubman to Cooper (19 + 17)
- Hyundai Santa Fe to SANTA FE SPORT 23; new upper-case names (ROGUE
  SELECT, ECOSPORT, CASCADA, ENVISION and others) also need title case.
Parts: the body gate reads vPIC bodyClass, so wagon/coupe parts still gate
right; hybrid-only and Super Duty/HD parts are the fitment risk. Watches on
the specific names (Outback, Civic Hybrid, ES 300, F-250 Super Duty, Sierra
1500, Yukon Denali) miss these PnP cars until the VIN-based fix lands.

## 2026-12-09 (hub) Pick-n-Pull merged names: named from the VIN (`465f0341e`)

`PNP_MERGE_LABELS` + `resolve_pnp_merge` in the scraper. The ingest stamps
PnP's merged label on the row (`_pnpLabel`, popped before output); in
`enrich_vehicles`, after `resolve_model_blob`, the VIN decode names the car
where it settles it, else PnP's name stays (no decode, or a decode of
another make). Rules (counts are the 12-09 published cars, 1,331 of 9,097
under a merged label renamed; every target is a name the scan already uses):
- LEGACY -> Outback when the decode model is Outback, or Legacy with every
  trim starting "Outback" (188). Only from model year 2000: other yards list
  1995-99 Outbacks as Legacy (153 of 156) and PARTS_GAPS 18.6 keeps them
  there, so PnP's 40 stay Legacy too.
- Lexus ES/RX/LS/GS -> ES 300, RX 400h, LS 460 ... from the decode trim
  number; GS by series JZS160 (GS 300) / UZS160 (GS 400) (455).
- CIVIC/ACCORD/ESCAPE/FUSION/ALTIMA/CAMRY/HIGHLANDER -> "... Hybrid" when the
  trim says Hybrid/HEV (every trim, for a decode listing several: a 2011
  "Base/Hybrid Base/SE" Highlander stays Highlander) or, for Camry and
  Highlander, every series code is a hybrid code (233).
- F-250/F-350 -> Super Duty when the series says so or year >= 2000 (164).
- NEW SIERRA -> Sierra 1500/2500/3500 from the series tonnage, else Sierra
  (124). Mirrors: `newsierra` -> Sierra 1500 in app and Worker, so a watch
  saved on NEW SIERRA and arrivals stored under it keep matching (rule 6).
- MONTERO -> Montero Sport (28); COOPER -> Clubman / Countryman (44).
- Toyota SCION -> xB etc. (95; by enrich time `normalize_make` has filed
  them under make Scion, so the label is looked up under both makes).
Parts: renamed cars match their own model's rows (Outback, Countryman, Sierra
HD, LS 460 gains). 21 Clubmans lose the Cooper R50/R53 row (2002-13) and gain
none: no Clubman row exists (53 Clubmans on the lots); noted in
`ops/parts.md`. Tests: `test_pnp_model_names.py` (284 checks, incl. ingest
-> enrich end to end with stubbed decodes); regress --quick 102/102.

Still open (no rename made, PnP's name stays):
- ~~New upper-case names need title case~~ done (`87f7da44c`,
  `_harmonize_model_case`): a capitals-only model with a 4+ letter word takes
  the scan's mixed-case spelling of the same name (121 rows, 24 names: ROGUE
  SELECT, SANTA FE SPORT, ECOSPORT, CADENZA ...). Acronyms stay (MDX, RAV4,
  GMT-400). NEW SIERRA has no other spelling; the VIN rule names it.
- ~~Dodge "Ram 1500" for 2011+ (36 cars): make Ram since 2011.~~ Checked
  2026-12-09 (owner: "Fix the Ram trucks too if the VINs support it"): the
  VINs do not support it. All 38 pickups (2011-12, WMIs 1D7/3D7/1C6/3C6)
  decode as make DODGE, model "Ram"; vPIC names make RAM only from 2013, and
  PnP lists no 2013+ truck under Dodge. Other yards list 2011-12 trucks both
  ways (2011 1D7: 51 Dodge "Ram 1500", 35 Ram "1500"). Left as Dodge. Their
  parts rows are the same under either name (32 of 32 unchanged since 12-08).
  Watches: a Dodge "Ram 1500" watch already matches Ram "1500" cars. ~~A
  make-Ram "1500" watch does not match Dodge "Ram 1500"~~ done 2026-12-10
  (owner: "Yes, make Ram watches match 2011–12 Dodge Ram trucks"): a watch
  under make Ram also reads a Dodge "Ram …" car from 2011 on as Ram, in the
  Worker and the app (`ramBrandModel`, ops/hub.md 12-10). Names unchanged.
  The VINs did support two PnP van names (PARTS_GAPS §23.7): the 2012 Dodge
  "Ram Van" (4, VIN: DODGE "Ram" Cargo Van) is now Dodge "Ram C/V", and Ram
  "TRADESMAN" (4, VIN: RAM "Cargo Van") is now "C/V" (`PNP_MERGE_LABELS`
  rule `ram_cv`). Both reach the C/V parts entry.
- Lucky's "Ram15New" (1 car, VIN: RAM 1500 Classic): no rename yet.
- Body-only names (Legacy/Impreza Wagon, Rio5, Forte Koup, Passat Wagon),
  Silverado/Sierra 2500 vs 2500HD, Yukon Denali, S-10 Blazer: the decode
  does not separate them, or parts already gate on bodyClass.
- Impreza Outback Sport listed as Impreza (37): left, an Impreza trim.
Check on the next scan: `pnp_merge_vin` and `case_harmonized` in the
FOREIGN_MAKE_STATS line; a "RENAMES: Pick-n-Pull" line marked ours
(`39431a73b`, the chain-rename check, first live on the same scan).

Checked 2026-12-10 03:00 UTC. The 01:23 scan ran `64a4d7c8c`, succeeded,
and was published at 02:23 (`b4592bf50`). Results:
- Counts: `pnp_merge_vin` 1,275. PnP still has 48,427 cars, the same as the
  scan before. No `_pnpLabel` was published.
- Names: Outback (378, none before 2000), ES 300/330/350 (121/24/38),
  Civic Hybrid 117, Sierra 1500 216 (NEW SIERRA 0), xB 109, Rogue Select 35
  and Santa Fe Sport 27, none in capitals.
- Ram (§23.7): 4 Dodge "Ram C/V" and 4 Ram "C/V", all with the C/V rows. No
  ProMaster has a pickup row, and 2022+ ProMasters have none. No Classic has
  the 12" screen. No Ram Dakota has "Tailgate (clean)".
- yard_health.json: `namingSha` 835536f45fcb. One Pick-n-Pull rename event:
  1,393 of 48,427 cars, ours true. The log line reads "after our naming
  code changed".
- `case_harmonized` logged 599 rows, but only 121 published names changed
  (118 PnP and 3 "OMNI" to "Omni" at BYOT, Cagle's and iPull-uPull). The
  rest ended with the same published name as before, and no other name
  changed between the two scans.
- Missed: Super Duty. 0 F-250/F-350 renamed. Every other label was stamped,
  but PnP's F-250/F-350 spelling is not ours (likely "F250"), so the label
  was never stamped at ingest. The rule itself names 164 of them from the
  VIN (113 F-250, 51 F-350).
  - Fixed (this commit): ingest also tries the name as normalize_model
    writes it.
  - E2E test: PnP-style "F250" and "F 350".
  - Live from the next scan, about 05:23 UTC.

Checked 2026-12-10 ~08:30 UTC (scheduled check). The 06:23 dispatch (run
48486998697) ran `d63f0bba0`, which contains `8d3d63f1a`. It succeeded and
published at 07:21 (`de6c41004`).
- Super Duty: fixed.
  - PnP now lists 114 Ford "F-250 Super Duty" and 51 "F-350 Super Duty",
    all 2000+.
  - Plain "F-250"/"F-350" remain for 112/18 pre-2000 trucks, plus 2 F-350s
    from 2000+ that no decode settles.
  - `pnp_merge_vin` 1,440 (1,275 + 165).
- Other renames against the previous publish (`cee667cc2`, same ids): 55,
  none from `8d3d63f1a` (the Pull-N-Save reader is not the PnP ingest).
  - Pull-N-Save, 54 cars named "Blazer S10/Jimmy S15": 36 are now Chevrolet
    "Blazer", 15 Chevrolet "S-10", and 3 (no VIN) make "General Motors".
  - Nevada Pic-A-Part, 1 car: a 2001 GMC "Blazer S10/Jimmy S15" is now
    "Jimmy". Not traced (one car).
- Cause of the Pull-N-Save renames: `pns_resolve_make_model` (2026-11-07).
  - Pull-N-Save files GM cars under "General Motors". The reader takes the
    make from the one make that owns the model name in the previous
    publish's models.json (10 cars or more).
  - GMC's "Blazer S10/Jimmy S15" count went from 9 to 11 in the
    models.json this scan read, so the name now has two owners.
  - Rows with a decode now take the "vin" rule (decode make + decode
    model). Rows without a VIN stay "General Motors", not pickable.
  - It flips back whenever GMC drops under 10. It is 10 in this publish, so
    the next scan keeps the new names. This is the background drift the
    rename check measured (`RENAME_MIN_CARS` comment); 54 cars is under
    the email's bar.
- Effect: mostly for the better, so nothing was reverted.
  - 15 of the 54 are S-10 pickups by VIN.
  - The 1995+ Blazers now get the Blazer rows instead of pickup rows.
  - Worse: 5 pre-1995 S-10 Blazers, now plain "Blazer", get the K5
    full-size rows, and the 3 VIN-less cars lost their make.
- Open for this workstream: make the GM-corporate rows stable.
  - A decode that names a GM division should count as agreement (make =
    the division).
  - For VIN-less rows, the make should not depend on one make crossing 10
    cars.
  - Not changed here: either way it moves names. The parts fix (next
    paragraph, ops/parts.md) comes first.
- Parts error found while checking: names that say S-10 Blazer / S-15
  Jimmy took the S-10 pickup rows (220 SUVs: "Tailgate (straight)",
  "Extended Cab Jump Seats"), and 1983-91 S-series Blazers took the K5
  rows. Fixed by the hub (PARTS_GAPS §23.9, ops/parts.md 12-10).
  - The fix reads the VIN's chassis letter and a name that says S10/S15 or
    "full size".
  - With it, the Pull-N-Save names (either way the flip goes) get the
    right rows.

## 2026-12-10 (hub) Open: 5 cars published with no make

Found while checking the Ram watch change. The 02:23 scan publishes 5 cars
with an empty make:
- Kiker's U-Pull-It - Pensacola: 2010 "Challenger", 1989 "Firebird", 2008
  "Aspen";
- Utah Pic-A-Part - Ogden: a 1986 "Honda" (the make sits in the model) and a
  1992 car with no make or model.
The app used to count them as hits for every any-model watch; that is fixed
in the matcher (hub, same commit). They still show in the feed with no
make. Not changed here: Kiker's and Utah Pic-A-Part adapters need a look,
e.g. take the make from the VIN decode, or from a model that is itself a
make, as for Ogden's "Honda". Data workstream's call.
- Also seen (hub, 12-10): 3 cars carry vPIC's make "Sprinter (Dodge Or
  Freightliner)" (Rupert's 2013 "Freightliner", A & A 2005 "Sprintv25",
  Wangelin's 2021 "cascadia 126", which is a Freightliner semi). The app's
  substring make test shows them to Dodge watches; the server does not.
  A make fix belongs here (Dodge or Freightliner from the VIN), not in the
  matcher.

## 2026-12-14 ~14:23 UTC (hub) Item 9 (stale-keep cap) assigned to the yards session

No Data session is open, so the hub gave queued item 9 (11-24) to the yards
session (session_016ZzJfMQ5xhJ5yPdSMHCx56) as one change on its own branch.
- What it fixes: Route 34 dropped out of the 12-14 08:22 publish ("frozen for
  43 scans, cap 30"), though we read it fine at 03:57. Its list hasn't changed
  since 12-06. Bevell's reaches the cap about 12-15 22:00 UTC.
- The change: the cap counts hours since the last good read (listReadAt, 120
  h) instead of unchanged scans.
- The owner question noted on 11-24 is decided by the hub. The longer showing
  only reaches stale or frozen lists, and the app already labels those "we
  have not been able to read it since …, call before you go".
- Scope: apply_stale_keep and its constants plus a new test. No change to
  yard_freshness.py. The hub reviews, merges and closes item 9 here.

## 2026-12-14 ~14:28 UTC (hub) Item 9 closed: stale-keep counts hours since the last good read

- Merged on main: a23e2a820 (yards session, branch
  yards/stale-keep-age-1214, rebased) and 77c059018 (hub hardening).
- `apply_stale_keep` gives up STALE_KEEP_MAX_HOURS = 120 after a yard's last
  good read. Before, it gave up after 30 scans with an unchanged list.
  - Last good read = health `listReadAt`. When that is absent, the previous
    publish's scrapedAt (the scan that read it).
  - A carried or missing entry with no `listReadAt` keeps the old 30-scan cap.
  - Hours are measured against the payload's scrapedAt, not the wall clock.
  - An odd time counts as unknown and never raises (hub change; there is no
    try at the call sites).
- Unchanged: the veto, RETIRED_YARDS, the rename check and the 40% floor.
- Tests: `scraper/test_stale_keep_age.py` runs 70 fake scans through the
  scan's save order.
  - Route 34's case is carried.
  - A dead yard and a collapsed one (Ewe Pullet's 114 of 1,128) both drop on
    the first scan at 120 h.
  - listReadAt stays at the last full read through every carry.
  - All 58 scraper tests pass on the merged tree.
- Effect on today's health (12:21 publish), if each yard's next read failed:
  - 16 yards would now be carried instead of dropped. All were read 4 h
    earlier and their lists have been unchanged 30+ scans: Route 34,
    Utah Pic-A-Part Ogden and Orem, St. Cloud, Paul's Lake Station and
    Merrillville, Colorado Auto & Parts, Meeks, and 8 more.
  - None would drop sooner than before.
  - The VinPlus yards unread since 11-22 still give up (526 h).

## 2026-12-22 ~20:54 UTC (hub) VINs of yards without set-out dates were never decoded (`60bacf2a2`)

- Found while checking engines: 8,521 cars had no engine, trim or drivetrain,
  nearly all at eight yards that publish no set-out date. Paul's Auto Yard
  Westville 1,522, Merrillville 1,356, Lake Station 1,304, DeMotte 698; Ewe
  Pullet Garretson 1,084; U-Pull-It Auto Parts Kennewick 838, Pasco 821,
  Yakima 776.
- Cause: the decode queue only took a VIN whose car had a date.
- Fix: `_vins_newest` takes every VIN, undated ones last. The cap stays
  10,000 VINs per scan; the first scan after the fix has about 10,150 to do.
- Also: at 20:21 UTC NHTSA answered 503 to all 33 batches for 72 seconds, and
  1,633 new cars were published without a decode. Failed batches are now tried
  again after 60 s and after 120 s more; four failures in a row end a pass.
- Tests: `test_vin_schema_upgrade.py`. A sample of 180 of those VINs: engine on
  all 180, a usable trim on 115, a drivetrain on 106.
- **Checked in the first real scan (51170873772, published 22:37 UTC):** 10,000
  VINs decoded, NHTSA answered every batch, 647 left for the next scan. Those
  eight yards: 8,540 cars, 8,399 with a full VIN, 7,707 now with an engine. The
  647 left over are mostly Ewe Pullet's (451 of 1,084 done). Engine known on
  83.9% of all cars (81.1% before). U-Pull-It Auto Parts Memphis and Millington
  stay at 0: they publish no VINs.

## 2026-12-22 ~21:27 UTC (hub) engines NHTSA has wrong for a whole model year (`26c465964`)

- NHTSA's decoder gives some model years one wrong engine: every 2007 Sentra
  "3.5L 6-cyl", 2000 Odyssey "3.5L 4-cyl", 2002 Camry four-cylinder "2.2L",
  2014 Sonata 2.4 "1.6L". It matters more now that tiles show the engine and
  an engine filter is being built.
- `VPIC_ENGINE_FIXES` (82 rows, beside `VPIC_TRANS_FIXES`): make, model, years,
  VIN characters 4-8, wrong text, right text. `_correct_vpic` applies it to
  cached decodes on every scan. It needs the VIN: no VIN, no change.
- A row goes in only when the EPA table in the repo lists the right engine for
  that car and year and not the wrong one, and the same VIN pattern decodes to
  the right engine in the years around it. Heavy trucks and Sprinters are not
  in the EPA table; those rows rest on the VIN code.
- Effect on the 528,779 cached decodes with a size: 3,571 corrected. 2,689
  times a car joins its engine family in the part search, 142 times it leaves
  a wrong one. The parts listed on the cars and the gearbox claims do not
  change.
- No automatic rule on purpose: most decodes the EPA table contradicts are
  right (Cummins Rams, police cars, 2007 Sebring 3.5, LR3 4.0).
- Left open, unclear: Mini Countryman and Paceman 2016 1.5, Impreza 1995 1.6,
  Forte 2014 2.4. A 2001 "S-10 Pickup" with a V8 is a Silverado whose model
  NHTSA has wrong.
- Tests: `test_vpic_fixes.py` checks every row against the EPA table and the
  VIN patterns. All 60 scraper tests pass.
- Not in the scan of 22:37 UTC (it started before the commit): 2007 Sentras
  still read "3.5L 6-cyl" there. The scan after it is the first with these rows.
- **Checked in the scan published 02:49 UTC on 12-23:** 184 Sentras of 2007 say
  2.0L (6 still "3.5L 6cyl", the yards' own words), 108 Odysseys of 2000 3.5L
  6-cyl, 385 four-cylinder Camrys of 2002 2.4L, 195 Sonatas of 2014 2.4L. Engine
  known on 84.2% of cars.
