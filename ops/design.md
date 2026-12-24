# Design — workstream status

Owner brief (2026-11-06): the app "looks obviously vibecoded"; wants a unique,
user-friendly layout, keeping the logo and colour scheme. Screenshots first,
nothing to prod until the owner decides.

## State (2026-11-06, evening) — Direction A built on `design/pull-sheet`

Owner (via hub, 2026-11-06): "for the design stuff do what you think. I want no
words cut off and I want everything super clean. I'll want to test this test
flight for sure." Hub chose A and answered the three questions: part names free
(prices/values stay Pro, every other gate unchanged); "Saved" renamed "Pull
sheet" in the UI only (jh_saved and watch storage untouched, rule 6); map deferred.

- Branch `design/pull-sheet` (from main 7ae3af1; head ad26151; NOT merged). Touches only
  docs/app.js, docs/index.html, docs/styles.css, docs/sw.js (jh-v146) and adds
  backend/test/ui_no_truncation.mjs. No native, store or workflow changes.
- Steps done, one commit each: 1 tokens · 2 base styles (one button system,
  44px targets, no ellipsis/nowrap, no hazard stripe/card rails) · 3+4 car card
  (row plate, stay meter, one "Add to pull sheet" action) and car screen (pushed,
  sticky action bar with pull sheet / watch / share, "If equipped" group apart,
  VIN, directions) · 5 zip chip beside Filters · 6 Pull sheet rename + tappable
  rows, watch hits as pull-sheet cards, shorter Pro sheet with one-tap
  "Already have Pro?" placed after every purchase flow.
- Free tier now sees part names + fitment markers (alphabetical, so the value
  order stays Pro); yard price, online price, savings, sell speed stay locked.
- Guard: `node backend/test/ui_no_truncation.mjs` serves docs/ and checks 18
  screens at 320/375/390/430/768/1280, light+dark, 100%+200% text: no
  ellipsis/line-clamp, no text wider than its box or clipped, no sideways
  scroll, fields fit their text, 44px targets, WCAG AA contrast.
- Deferred: combined part-or-car search box (step 5 second half). (B's walk-by-row yard view and the
  map have since shipped: Rounds 8 and 9.)
- Not run here: python e2e scripts (backend/test/*_e2e.py need the Python
  playwright package, not installed in this container).
- Next: hub builds TestFlight from the branch for the owner. Merge to main
  only on the owner's word; releases still need the owner's "ship".

### Round 2 (2026-11-06, after the owner tested TestFlight 28: "looks good")
- Branch head a36ffbc (merged main; branch shell jh-v148, main jh-v147).
- Car screen leads with "Worth pulling": the top picks (up to 5) by value. Pro
  sees a value per pick plus a top total; free sees the same names and one
  quiet Pro line. Then "Also on this car" (collapsed), the labelled whole-car
  figure (Pro), "If equipped". Cards, pull sheet and watch hits lead with the
  top picks (free sees the value order now; hub's call).
- Tests at a36ffbc: ui_no_truncation 480/480 (20 screens); interchange_e2e
  covers the free/Pro gate on the Worth pulling block; pf_ux, yaris pass;
  part_finder fails only the known M3 data check (main identical).
- Photos: not added. Owner decision pending (chain photos were turned off in Sept).

### Round 3: photos (2026-11-06 evening)
- Branch head b4297b4 (merged main eb93379; branch shell jh-v151, since build 29 shipped jh-v150).
- Photos render only from the published `photoSources` (scraper/photo_sources.json
  patterns; no hosts in app.js; fail closed; URLs must be https on the source's
  own published host). Includes the PnP owner exception (ops/hub.md 18:40).
- Display: 4:3 box, object-fit: contain (never crop a watermark), slim
  "No photo from this yard" strip on the car screen, card photo only when one
  exists, viewer with credit, "View on <yard>" and a removal mailto.
- Tests: ui_no_truncation 552/552 (23 screens incl. photo card/screen/viewer);
  backend/test/photo_policy_unit.mjs (new) against photo_sources.json.
- Blocker for TestFlight 30: main's data has no photoSources until the next
  scan with the new scraper. Privacy policy should say images load from yards' servers.

### Round 4: Parts tab (2026-11-06 night; owner on TestFlight 30: "the parts tab seems lack luster")
- Branch head 4239892 (merged main; shell jh-v153). Screenshots only, no build requested yet.
- Start: your car (remembered) → part by name or 8 tiles → one-line search area → one button.
  Donors use the app's car card (photo, row plate, chip up front, "Why it fits",
  pull sheet, Details); Nearest/Newest sort; "Watch for another <model>" via addQuickWatch.
- Guards unchanged; pf_guards_unit now loads the real donor card. Tests: ui_no_truncation
  672/672 (28 screens), interchange/pf_ux/yaris pass, part_finder known M3 only.

### Round 5: alerts first (2026-11-06 night; owner: "alerts are the most valuable part of pro")
- Branch head 32466c5 (shell jh-v153; main jh-v152). Screenshots only, no build requested.
- Copy/order only, gates and limits unchanged: every upgrade surface (Pro sheet,
  native sheet, car-screen note, price-lock lines' sheet) leads with "Get pinged
  when the car you want lands"; restore sits after the purchase flow.
- Alerts tab, free only: "Landed X · your free recap comes Y / it was in your
  free recap Y · Pro would have pushed it the day it landed." Only for cars that
  landed after the watch was added; recap date only when a recap channel exists.
  "Left before recap" not built: app data holds only cars on the lot now.
- Car screen: lifespan line only on a model-here basis, plus "Alert me when the
  next one lands" (free: quiet "Pro: instant push"). Cars/Parts results end with
  "Want the next one?" (addQuickWatch; stored watches untouched, rule 6).
- Tests at 32466c5: ui_no_truncation 792/792 (33 screens), alerts_first_unit (new),
  watch_match_unit +5, no_pick_models_e2e 11/11, interchange/pf_ux/yaris pass,
  part_finder known M3 only. Artifact section "Round 5: alerts first".

### Final round: Pro box (2026-11-07; owner on build 32: "Make the pro a box or just look better ... then push this to prod!")
- Branch head 80f31bc (merged main; shell jh-v154 because the shell changed since build 32). Hub merges and ships; this session did not merge or release.
- One Pro box (`proBoxHtml` in app.js, `.pro-box` in styles.css): accent border, PRO badge, one line,
  chevron, the whole box opens the Pro sheet; Pro users see none. It replaces every free-user
  Pro link: car screen next-one (stacked under a full-width one-line button), watch hits,
  "Want the next one?" rows, card and part value locks, watch toast, Alerts tab, zip banner.
- Polish: tabular digits moved off body (Inter widened hyphens: "6 - cyl"); distances keep "mi" on the same line.
- Tests at 80f31bc: ui_no_truncation 792/792 (new rules: no bare "Pro" links, no box for Pro,
  next-one button one line from 375px); interchange, pf_ux, yaris, no_pick_models, all node units pass;
  part_finder known M3 only. Artifact section "Final round: the Pro box".

### Follow-up: model pickers follow the year (2026-11-08; owner: 2003 Chevrolet offered Chevelle, Chevette, Celebrity, Caprice)
- On main. App reads `modelYears` {make: {rawModel: [first, last]}} from inventory_live.json and
  inv/manifest.json (data session publishes it). With a year chosen, Parts "Your car", the Cars model
  filter and the Alerts watch builder offer only models whose span reaches within one year. No year =
  all; field missing = today's behaviour; no span = kept; a picked model is never dropped. Shell jh-v157.
- Tests: model_years_unit, model_years_e2e (both data paths), ui_no_truncation picker screens,
  interchange, pf_ux, no_pick_models, all node units pass. Reaches native apps in the next release.
- Premium lots (hub, same day): UTPAP "(Premium)" yards show a lifespan only from their own history
  (model entry, the scan's own yard figure, or their own typical in model_lifespan.json), never the
  chain/all-yards average. Orem Premium (chain 83) and Ogden Premium now show none. Shell jh-v158.
  Test: lifespan_premium_unit.

### Follow-up: heavy photo sources (2026-11-09)
- On main. `photoSources[key].heavy: true` (+ optional `approxKB`, yards session contract): never on
  cards; car screen shows the 4:3 box "Photo available — tap to load (~3.8 MB)" with the credit; the
  tap loads `large` into the box, then the viewer works as usual. In-memory for the session only, no
  auto-load. Today only sturtevant. Shell jh-v159. Tests: photo_policy_unit (+5),
  ui_no_truncation photo-heavy / photo-heavy-loaded screens.

### Round 9: lot map with bottom sheet — SHIPPED in 1.12.14 (2026-11-09)
- Owner: "Ship the latest". Hub merged `design/map-sheet` (cb8b36a8) into main as 4c1b482e,
  shell jh-v167; 1.12.14 dispatched to App Store review (build 36) and Play production (c1ae792).
- Yards tab List / Map switch. Full-height MapLibre map (OpenFreeMap positron/dark, keyless,
  attribution kept open) with a bottom sheet (peek / full / card / min); the page is locked in map
  mode. Credit line and map controls are never under the sheet (lifted, or moved into the sheet).
- Pins are our own layer: labelled yard pins, clustered by measured size so nothing overlaps at any
  zoom; pins that do not fit the open area are not drawn. "(Premium)" lots are one place with the main
  yard (pin, sheet, and List cards). Several yards at one spot open a list. Pull sheet button sits in
  the sheet header.
- Also in this release from main: Walk the rows (row-ordered yard view, "Seen" / "+ Pull sheet",
  checks expire after 24h or when the car leaves; 96641bf), drawings in place of missing photos,
  long-listed notice, tab re-tap closes the open layer then scrolls to top, labelled pins and row
  photo tags (70aa36d).
- Tests: map_regions_e2e (10 regions, 480/480 layouts), lot_rows_unit, long_listed_unit,
  tab_retap_e2e, illo_unit, ui_no_truncation (map, rows, premium, long-listed screens) all pass.
- Known: dense metros mostly show count bubbles at the fitted zoom; a shorter pin label is the
  lever if the owner wants more named pins. iOS status-bar tap to top not checked on a device.

### Round 9b: compact app banner + map first view (2026-11-09; merged by hub as 86d29797, jh-v168)
- Hub, from live jh-v167 (+ owner: "make the x so it's not its own line item"): banner was ~285px with the
  X on its own row and covered the map sheet; the map's first view near Ogden fit the whole 100 mi range,
  so the 6 Utah yards became one bubble at the sheet edge.
- Banner: one row (name, short line, "Get the app", X top-right), 62px at 320-768; hidden in the map view.
- Map: first view = yards within 25 mi (nearest 2-3) + your spot; fewer/closer until the nearest yard is a
  named pin; last resort zooms past your spot. Colliding single pins flip below their point before merging;
  side-docked sheet closes the left of the pin area; long credit moves into the sheet; key only with bells.
- Tests: app_promo_e2e (new, 174), map_regions_e2e 11 regions / 1,056 layouts, ui_no_truncation 1,296, units.
- Known (fixed in 9d): Atlanta first view, a "2 yards" bubble could cover the You dot.

### Round 9c: photos on the computer (2026-11-09; merged by hub)
- Owner: "on the computer, the images are large/wonky". Credit was under the photo (cards read "-Pull"):
  credit now above the photo, bottom-left (clear of ROW52-style watermarks). >=700px: card and car-screen
  photo boxes 3:2, no 16rem cap (no wide grey bars), cards even; never cropped, margins show a blur of the
  same loaded photo. Phones keep 4:3. jh-v170. Tests: photo_layout_e2e (new, fixture photos, 554),
  ui_no_truncation 1,296, units. WebKit not installed here: Safari/iPad-on-Mac unchecked.

### Round 9d: You dot + short phone screens (2026-11-09; merged by hub as design/you-dot-v2 56df682, jh-v173; then design/phoenix-cluster 5c28d32, jh-v174: an unsplittable bubble lists its yards nearest-first)
- Pins keep off the You dot (flip / slide; else dot on top). Short Safari screens (390x664, 375x553):
  pins slide around the zoom buttons instead of closing the top band, one-row sheet peek at <=760px tall,
  map min height 220px so the sheet never runs under the tab bar. jh-v169 (second of 9c/9d to merge
  needs jh-v171). Tests: map_regions_e2e 11 regions x 6 sizes (1,584 layouts), ui_no_truncation, units.

### Round 9e: Walk the rows on desktop (2026-11-09; merged by hub at b22c744, jh-v175)
- Sanity pass at 1024/1440/1920 with today's data: 672px column, no sideways scroll. Row thumbs get the
  photo fill (PYP 16:9 photos left beige bands), 112px at >=900px; thumbs and photo boxes isolate their
  stacking (fill layers had painted over the sticky row header). jh-v175. photo_layout_e2e 578 (adds rows
  checks; fails without the fix), ui_no_truncation 1,296, units. WebKit still unchecked.

### Round 9f: map first view made deterministic + Parts headings (2026-11-10; merged by hub at 4c748386, jh-v177; next free sw v178)
- Phoenix 375x553/200% flake: first view decided at zoom 13, then a map resize grew the open area ~5px, a
  Pull-N-Save point entered and merged with Pull-A-Part. Now the first view stays live until the map is
  moved (re-decided on any re-layout that bubbles the nearest yard below max zoom; capped), resizes go
  through mapResize(), the sheet goes to rest instantly on opening the map, and _firstViewSettled marks
  idle + fonts for tests. Phoenix 375x553 10/10 (was 6/10 failing mid-fix).
- Parts results headings: bold headline alone, line 2 starts plainly (no em dash) in browse, engine browse
  and fit search; plural labels drop "a". Checker fails a dash/lowercase line 2. jh-v177.
- Branch names: v2/v3 exist because a force-push to rewrite a rebased branch is refused in this session;
  cherry-picked onto current main instead.

### Round 9g: Parts polish and test hygiene (2026-11-10; all merged by hub)
- Aftermarket donor cards (cbfafb4, jh-v179): only the checks to make at the car stay inline (engine,
  amperage, body, drivetrain, splines/length, transmission); the listing's provenance ("listed for each of
  these vehicles", "not the carmaker's catalog", "Only the years shown", "No other unit", "Engines shown
  are", the rebuilder's fit notes) moves behind "Why it fits"; the unit stays visible on that line. App
  classifies sentences (pfAmSplitNote, fail-safe: unknown stays inline). GSP CV card at 390: ~12 -> 7 lines.
  Tests: am_notes_unit (all 1,448 notes, no word lost), ui_no_truncation pf-am-cv (max 8 lines at 390).
- interchange_e2e free-card checks: the demand badge ("Usually still there"/"Gets picked over fast") is
  turnover, not a price; free on purpose. Card surfaces check prices only; sell words stay Pro on the car
  screen; positive check that the badge carries no price (test-only).
- ui_no_truncation fixtures made data-independent (e91f429): long-listed backdates 3x the yard's typical
  + 30 days (Newark's typical reached 101, so 200 days no longer qualified); cards-mixed clears the photo of
  the unmarked cards (a car-screen-only photo correctly badges "Photo on car page"). App was right both times.
- Backlog: combined part-or-car search box (proposal to the hub first; design round, screenshots before merge).

## Earlier state (2026-11-06, exploration)

- Branch: `design/redesign-2026-11` (exploration only; nothing merged).
- Review artifact (private, owner's account): https://claude.ai/artifact/37NZkcuFtzMhH1jbcYhH2y
  — audit, current vs three directions per screen, desktop, dark/200% text,
  effort/risk, recommendation, open questions.
- Prototypes (static HTML, real data sample from the 2026-11-06 scan, zip 95112):
  - `design/pull-sheet/` — A, trip-first: row number as hero, parts checklist,
    one primary action in thumb reach. **Recommended.**
  - `design/lot-map/` — B, place-first: map home, yard view grouped by row.
  - `design/my-garage/` — C, vehicle-first: saved cars, "donors for your Civic".
  - Shared token layer `design/shared/base.css` (production palette unchanged;
    adds type scale, 4px spacing, radii, 48px touch target, focus ring).
  - Screens: `?s=home|results|car|part|watches|pro` (+`&theme=dark`, `&zoom=200`).
- Screenshots: `design/screenshots/{current,pull-sheet,lot-map,my-garage}/`
  (phone = iPhone 13 @2x, desktop = 1280). Scripts in `design/tools/`.

## Recommendation

Build A (Pull Sheet) in small CSS-first releases; later add B's per-yard
"walk by row" list as one screen inside it; park C (needs a new garage record
and alert changes; must not rewrite saved watches, rule 6).

## What implementing A touches (built on design/pull-sheet, see State)

1. `docs/styles.css` :root — add tokens only (no visual change).
2. `docs/styles.css` — one button system, Inter for sentences/mono for numbers,
   drop card rails + header hazard stripe, targets >= 44px.
3. `docs/app.js` car-card template — row plate, stay meter, single primary
   action, share into overflow. Bump `docs/sw.js` `jh-vNNN`.
4. Car detail as a pushed screen with sticky action bar; parts checklist,
   "if equipped" group unchanged in logic.
5. First run: zip chip in header, combined part-or-car search, remove notice stack.
6. Watches show live hits; shorter Pro sheet with one-tap "Already have Pro?".
Each step: Playwright before/after screenshots. Native shells load docs/, so a
store release is only needed for native-side changes (none planned). Releases
still need the owner's explicit "ship".

## Owner questions (answered 2026-11-06 via hub: names free, rename UI only, map deferred)

- Free tier shows blurred part names today. Show names free, lock only prices/demand?
- Rename "Saved" to "Pull sheet", grouped by yard?
- OK to defer the map (B)? Yard row layouts aren't in our data.

## Notes for other workstreams

- Audit saw results default-ordered with Newark (13 mi) before San Jose North
  (1 mi) and inconsistent radius copy (250 mi text vs 100 mi filter) — app.js
  owner should check when the card work starts.

- 2026-11-06: main moved to sw jh-v147 (typo fix) while this branch uses jh-v146. When merging design/pull-sheet into main, bump to jh-v148 or later so no two different shells share a cache name.

- 2026-11-12 (hub, from the r/XTerra post): a commenter said "I'd like to see
  donor cars near me without specifying a part". The Cars tab already lists
  every car near a zip, but narrowing to one model is Filters → Make → Model,
  below the fold on a phone (checked live at 390 px). The visitor read the site
  as part-search only. Proposal: a "Search a car (e.g. Xterra)" box at the top
  of the Cars tab, and a deep link (e.g. `#cars=Nissan|Xterra`) so posts can
  link straight to a model near the reader's zip. Needs an sw bump; app side
  needs the owner's "ship".

## State (2026-11-12) — car search on the Cars tab, branch `design/car-search`

Built from the r/XTerra note above; not merged (the hub reviews and merges;
going live on the web is a merge to main, the store shells need nothing).
- `docs/index.html`: "Search a car (e.g. Xterra, 4Runner)" box between the
  stats bar and the zip chip + Filters row (a textarea, like the Parts part
  box, so the placeholder wraps at 200% text). Visible above the fold at
  390x844 once a zip is set.
- `docs/app.js` CAR SEARCH: suggestions are the make + model pairs (plus
  "Make · all models") in the radius scope the Make list uses, spelling-
  insensitive (xterra, 4 runner, f150, cr v, chevy silverado). A pick sets
  the Make select + `selectedModels` through `populateModelFilter` and
  renders through `renderLive`, so it is identical to Filters -> Make ->
  Model (the e2e compares the two). Enter picks the single/only-exact
  match; arrows + Enter pick the highlighted one; x resets make + model
  (years stay, as Filters leaves them). The box follows Filters changes.
  Counts in suggestions are Pro-only, like the Make/Model lists.
- `#cars=Make|Model|YYYY-YYYY` (model, years optional; parsed like
  `#watch=`): opens Cars, applies once a zip and its inventory are in; with
  no zip the banner shows and the box is prefilled; a name not in range
  leaves every car listed with a note. Works with `?utm_source=` and while
  the app is open (hashchange). Example: https://yardscout.io/#cars=Nissan|Xterra|2005-2015
- `docs/styles.css`: car-search block; plus `.cc-head > .car-badges` may
  shrink so "Manual" + "Leaving soon" wrap at 320 px / 200% (found by the
  new truncation screens on a filtered Xterra list).
- sw `jh-v185`. Tests: `backend/test/car_search_unit.mjs`,
  `backend/test/car_search_e2e.mjs`, and three car-search screens in
  `ui_no_truncation.mjs`. Screens: scratchpad `xt/carsearch_{light,dark}.png`.
- Not changed: default sorts, free limits, watches and their matching, the
  Parts tab, backend, scraper.
- Open: Pro users who skipped the zip (nationwide, no location) have the
  Make filter disabled today, so a `#cars=` link waits for a zip for them
  too. No goatcounter event names beyond `car-search` / `car-link`.

## State (2026-11-13) — notable trims, branch `design/notable-trims`

From the owner: "For Subaru Outback, can we know which ones are Outback XT?
Same with Forester or other similar cars..." Not merged (hub reviews).
- Source of the words: the parts table's NON-option `trim` gates, published
  by the scan as `notableTrims` (scraper change, ops/data.md + ops/parts.md).
  Live with the first scan after the merge; until then the app shows no
  badge and no Trim control (checked by notable_trims_e2e).
- Badge (`.badge-trim`, Manual's sibling, keeps the table's spelling): Cars
  cards, Alerts hits, Parts donor cards, and a line on the car screen. Only
  when the decode is `usable` AND names the trim alone: multi-trim lists
  ("SE / Limited", "Sport, R/T") and "non R design" never badge. Matching is
  trimFilterMatches; a longer hit wins ("N Line" over "N"). Free for
  everyone (judgement call: the decoded trim line is Pro on cards, but the
  Trim filter was asked to be free and would reveal the same thing).
- Filters -> Trim: with exactly one model picked and a notable trim among
  the cars the other filters leave; "Any trim" + each trim present (counts
  Pro-only); note "N <Model>s have no single trim in their VIN data and are
  not shown"; counted in the Filters badge; resets when make/model change
  (state keyed to make+model); survives re-renders.
- Search box: "forester xt" -> "Subaru Forester · XT" row (sets the trim
  too); `#cars=Make|Model|years|Trim` (years may be empty). Both small and
  self-contained (CAR SEARCH header says so).
- Today's data (11-13): 1,686 cars badged across 56 make/model names; top
  pairs Mustang GT 244, Camry Hybrid 228, Monte Carlo SS 133, TL Type-S
  107, 4Runner Limited 95. Forester XT 32. Outback XT 0: no Outback XT gate
  (see ops/parts.md for the recommendation).
- sw `jh-v190`. Tests: notable_trims_unit (71), notable_trims_e2e (30),
  scraper/test_notable_trims.py, two ui_no_truncation screens
  (cards-trim-badges, cars-filters-trim). Browser tests add notableTrims to
  the served data via backend/test/notable_trims_fixture.mjs until the
  checked-out data carries it.
- Runs on this branch: ui_no_truncation (results, results-pro, car-card,
  cards-mixed, alerts-hits, cars-filters, cars-filters-gps-pro and the two
  new screens) at 320/360/375/390/402/430/1280, light+dark, 100%+200%:
  252 checks, 0 failures; part-finder-likely, pf-fit-pro, pf-am-cv,
  car-detail at 320/390: 32 checks, 0 failures. car_search_e2e 47,
  card_share_e2e 19, tab_retap_e2e 14, model_years_e2e 18, share_watch_e2e
  33, watch_match_unit, car_search_unit: all pass. All 27 scraper test
  files exit 0.
- Hub follow-up 2: free or Pro is the owner's call. One constant,
  `NOTABLE_TRIMS_FREE` in docs/app.js (true on this branch). false = Pro
  only: a free user gets no badge, no car-screen line, no trim search rows,
  no trim from a `#cars=` link (the box prefill drops it too), and Filters
  shows the standard Pro box "Filter this <Model> by trim" in the Trim
  control's place (no trim word). Both values covered in notable_trims_unit
  and notable_trims_e2e (the e2e serves app.js with the constant rewritten);
  `TRIMS_FREE=false` makes ui_no_truncation do the same. Existing behaviour
  left alone: the one free sample card still shows the decoded trim line
  ("2.5XT · AWD  PRO"), as before this branch.
- Hub follow-ups 1 and 3 (labels, multi-trim gate fix): see ops/parts.md.
  Badged cars on 11-13 now 1,842 across 61 names (labels +123; the
  "1/2 Ton" series is no longer read as a list, e.g. Yukon XL 1500 Denali
  18 -> 38). "-Line" packages never badge as the word (Explorer "ST-Line").
- Re-runs after all three: notable_trims_unit 107, notable_trims_e2e 40,
  car_search_e2e 47, card_share_e2e 19, all pass; ui_no_truncation same 9
  screens x 7 widths x 2 themes x 2 zooms: 252 checks, 0 failures; with
  TRIMS_FREE=false (cars-filters-trim, cars-filters, results, 7 widths):
  84 checks, 0 failures; 26 scraper test files importing junkyard_scraper
  + test_inventory_shards exit 0.

## 2026-11-16 Cars tab becomes a feed (owner: "intuitive, shareable, easy to scroll, Facebook Marketplace level addicting"; "Do it and ship")

Status: designed by the hub, not built. Starts when `growth/first-view` is
merged (same screen). Ships in the next app release, which the owner has
already approved ("ship", 2026-11-16).

Why: today a phone shows one car per screen (a 260 px picture, then seven
blocks of text and buttons) and a 1280 px desktop shows three. Photo cover
is good enough for a picture grid: 57% of all cars, 92% at LKQ Pick Your
Part, 99% at Pick-n-Pull (scan 2026-11-16); the rest get the existing drawing
in the car's paint colour.

What the Cars tab becomes:
1. **A grid of small tiles.** Two columns on a phone, more on wider screens.
   A tile is the picture, the year make model, the yard and distance, the
   set-out date and row, and the badges cards have today (NEW, trim). Target:
   at least four cars on the first phone screen.
2. **Tap a tile for everything.** The car screen (`openCarDetail`) holds all
   that the big card holds today: row, colour and engine, yard with hours and
   directions, set-out date and typical stay, the Pro value box, parts to
   check, add to pull sheet, share, watch this model. Nothing is removed from
   the product; it moves one tap down. Closing it returns to the same place
   in the list. Under it: "More <model> near you" tiles.
3. **Save and share on every tile** (owner asked for share on every card on
   2026-11-13): a bookmark for the pull sheet and the share button.
4. **Chips above the grid:** All, New (2 days), This week, then the makes
   with the most cars near you; picking a make shows its models as chips.
   They set the same filters as Filters and the search box.
5. **One summary line instead of three stat tiles:** cars near you, new this
   week, updated. "Updated" stays always visible (owner request 2026-10-24).
6. **Endless scroll:** tiles are added as you reach the bottom.
7. **A reason to come back:** "N set out near you since your last visit
   (date)" at the top on a return visit, and a divider in the list where the
   new ones end. Dates only: yards publish a set-out day, not a time.
8. **Share a list:** when the list is narrowed to a model, a share button
   sends the public model page (`/landed/<make>/<model>`) when one exists,
   else the tagged `#cars=` link.

Kept as they are: the accuracy note and its wording, the watch strip, the
free sample car, Pro gates and their names (`card-value` and the rest), the
search box, Filters, the pull sheet, per-tab scroll memory, no cut-off text.

## 2026-11-16 (built) Cars feed, branch `design/cars-feed` — NOT merged

From origin/main 004eeda0; pushed after every item (092a1520 … see git log).
Nothing merged, pushed to main, dispatched or sent. Web files only plus
`backend/src/attribution.js` (the one backend file allowed) and tests. sw
`jh-v201` (main jh-v200; the hub re-bumps at merge). Shared files touched
only in their own blocks: index.html (stats line, chip row), styles.css (one
"CARS FEED" block at the end, plus the per-feature rules beside it), sw.js,
ui_no_truncation.mjs (new screens, the data-hscroll exception).

What changed, per item:
1. **Tiles** (`carTileHtml`): picture (cardPhotoHtml unchanged), name, "yard ·
   12 mi · Row 31", badges + "Set out Nov 15". `class="car-card car-tile"`,
   `data-vkey`, `data-eid`, match/dim class kept. Two columns on phones
   (minmax 8.5rem; one column at 200% text on small phones), 13rem wider:
   5 columns at 1280. Phones: the tile photo box is 3:2 (16:10 at <=380px),
   contain as always, so nothing is cropped. Four tiles on the first screen
   at 360x800 and 390x844 (zip set, note acknowledged; asserted).
2. **Car screen** gained what only the card had: the card's value block
   (`card-value` Pro box + turnover badge, free; sample car unlocked as
   before), "N parts to check: …" line, the stale-yard scan line, an "Hours
   and directions" link (yardMapsUrl, as the pull sheet; plain Directions
   stays when the yard name is unknown), and "More <make model> near you":
   up to six tiles of the same make and model in range, newest first (none:
   no heading). A tile's picture opens the car screen; the car screen's
   picture opens the viewer. Closing returns to the same scroll offset (the
   list is not re-rendered).
3. **Bookmark + share** in the picture's top corners (44 px hit area, 34 px
   dot): share top-left (shareVehicle), bookmark top-right (toggleSaved, the
   `.heart-btn` hook; refreshPullBtns redraws it). The credit keeps
   bottom-left; bottom-right stays clear for chain watermarks.
4. **Summary line** `#live-stats-bar`: "17,906 cars near you · 1,837 new this
   week · updated 1h ago", wraps (never scrolls). No location: "337,647 cars
   on the lots · N new this week · updated …" (parts it lacks are left out,
   never 0).
5. **Chips** `#feed-chips`: All, New (set out today or yesterday,
   `liveNewOnly`), This week (`liveWeekOnly`), top 10 makes in range; a
   chosen make (pressed, × clears) shows all its models by count. Set
   through carSearchSetFilter, redrawn every render, so Filters, the search
   box and chips agree both ways. Counts Pro-only (as the Make list). Phones:
   one row that scrolls sideways (`data-hscroll`; ui_no_truncation allows
   that row only); 721px+: the row wraps. Make/model chip = `narrow/chip`.
   The near-you "This week" banner and its make chips went (the chip row is
   that now); the yard-week banner stays.
6. **Endless scroll**: 40 tiles, more as the bottom nears (IntersectionObserver,
   "Show more cars" button as fallback); cap 1,200 (was 400) with a plain
   line; a re-render of the same list keeps what was shown.
7. **Since your last visit**: `ys_last_visit_day` (local day, never sent);
   the day compared is fixed per session (`ys_since_day`). Counts cars whose
   set-out DAY is after the last visit's day (same day not counted; undated
   never). Line above the grid + "Show just those" (`liveSinceOnly`), and a
   divider in the newest-first list.
8. **Share a list** (one model): `/landed/<slug>/<slug>` when
   data/landed/index.json lists the model (what renderLandedModelPage reads),
   else `https://yardscout.io/?utm_source=share&utm_medium=list#cars=Make|Model`.
   Text: "57 Nissan Xterra are on self-service yard lots near me right now
   (YardScout)" (no zip in it).
9. **First visit**: "How to read this" (same element, words, Got it) moves
   after the first row of tiles on <=720px; a hidden marker keeps its home.
10. **App banner**: on the visitor's first day (`ys_first_day`) it waits for
   the third row of tiles to scroll past or 30 s after the list rendered;
   later days at once (as before). Header badges treat a waiting banner as
   showing. Dismiss and the toast step-aside unchanged.
11. **Watch strip** (web, free, location; recapEligible): the Monday-email
   ask with "Email me" and "or just watch it here". Watches made by
   addQuickWatch (source `strip`), then recapSubmit (/v1/recap/signup with
   src/cmp/med) or recapAddAll for a confirmed subscriber. Limit = upgrade
   sheet, nothing sent. The strip's watches are taken out of the toast's
   queue. Over RECAP_MAX models, Pro, apps, offer dismissed: today's strip.
   The strip keeps its Pro box (`strip-pro`, trigger `watch-toast`).

Counting: EVENTS_V 4 -> 5 (narrow/chip; email-asked also counts the strip's
field once per visit). attribution.js writes a `funnel-v5` marker. The
scorecard does not read either yet: noted in ops/growth.md (its file).
Privacy page: three sentences made true (Monday email can be asked in the
same step; chip tally from Nov 16).

Departures from the brief: "More <make model>" (not model alone: "More 300
near you" reads badly); badges sit in the tile text, not on the picture
(the corners are the buttons, credit and watermark); a "Free Pro look" badge
on the sample tile so free visitors can find it; the free car screen now
shows the card's turnover badge inside `.cd-value` (it was free on the card;
interchange_e2e checks that block for prices only, like the card); first
visit for the banner = first day, not first page load.

Tests (this branch, final run): cars_feed_e2e (new) 96/0; car_search_e2e
49/0; card_share_e2e 27/0 (rewritten for tile corners + bookmark);
coverage_gaps_e2e 26/0; funnel_events_e2e 128/0 (v5); notable_trims_e2e
40/0; tab_retap_e2e 14/0; pf_guards_unit 167/0; photo_policy_unit 48/0;
illo_unit 12/0; photo_layout_e2e 610/0; free_instant_e2e 30/0;
recap_ask_e2e 35/0; share_watch_e2e 33/0; app_promo_e2e 198/0 (waits for
the third row first); pro_sheet_fold_e2e 188/0; scorecard_unit 155/0;
funnel_counters_unit 140/0 (+chip); recap_signup_unit 97/0 (+v5 marker);
model_years_e2e 18/0; no_pick_models_e2e 11/0; pf_new_cats_e2e 162/0;
car_search_unit 75, notable_trims_unit 107, alerts_first_unit 13,
watch_match_unit 43, share_watch_unit 20 (all pass); python:
interchange_e2e 43/0 (follows the tiles), alert_freshness 15/0, pf_ux 38/0,
yaris 9/0, part_finder 74/0. ui_no_truncation, Cars screens (33 incl. 6 new)
at 320/360/390/1280, light+dark, 100%+200%: 464 checks, 0 check failures;
setup errors: cards-trim-badges (fixed, rerun 16/0) and cards-mixed,
photo-heavy, photo-heavy-loaded, which fail the same way on untouched
origin/main (the heavy source now publishes a resized copy, so there is no
tap-to-load box and the card shows the photo: test fixtures are stale).
Spot run of alerts, Parts, Yards, Pro sheet, toast at 360/390: only
`[yards] yr-where field-text-cut at 360/200%`, same on origin/main.
alerts_e2e needs a local worker (fails on main too). WebKit not checked.

Screenshots (scratchpad `feed/`): before-cars-390/1280 (origin/main),
after-cars-360/390 light+dark and 1280, car-screen-from-tile, car-screen-more,
chips-make-chosen, strip-email, since-last-visit (all 390).

Left / suggestions:
- Scorecard: read `narrow/chip` and `funnel-v5` (ops/growth.md note).
- ui_no_truncation fixtures for heavy photos (above) need the resized-copy
  case; not touched here.
- The car screen still says "No photo from this yard" where the tile shows
  the paint-coloured drawing: show the same drawing there.
- Desktop: a big make's model chips wrap to 3 rows; a "more models" fold or
  the phone's sideways row would keep the grid higher.
- Before merge, the hub re-bumps sw and merges `growth/no-gate` (zip card,
  chip, location guess): the Cars blocks there are untouched here, but the
  first-screen budget (four tiles at 360x800) depends on what sits above the
  grid; cars_feed_e2e asserts it.

## 2026-11-19 "Best yards for this part" (game-plan card, branch `feat/where-to-go-1119`)

Owner ask 2026-11-19 ("build something meaningful ... that differentiates
us"); hub chose a game plan on the Parts tab. This is the yard half; the
forecast half (`docs/forecast.js`, `YSForecast`) is another builder's.

- **Where:** fit search only (`pfRunSearch`, seeker year+make+model + part),
  a card `.pf-plan` right under `.pf-results-head` (+ its Pro box), before
  the watch line, sort and donor rows. Browse mode (no full car) has no card.
- **What it counts:** exactly the donor rows the list renders (the first
  CAP=120 rows; only Verified rows while "Verified fits only" is on; the
  toggle recounts via `pfPlanRefresh`). `pfPlanShownRows()` is the single
  source. Per yard: "N donor cars", "M to check first" (rows whose warns
  carry the list's own "if equipped" text), newest set-out
  (`pfPlanSetOutText`: today / yesterday / N days ago / date; nothing when
  unknown), the yard's published price for the part (`yardPartQuote` with
  the rows' own `quoteVariants`; nothing when not published), and the
  existing `lot-fast` "leaves fast here" when `lifespanFor` says so for a
  donor there.
- **Order (`pfPlanYards`, pure):** default Most donor cars, ties to the
  closer yard; chips Closest, Newest arrival (no dates last), Lowest price
  (no published price last); full ties by yard name. The line under the
  title states the rule and changes with the chip (`pfPlanRuleText`). Yards
  whose list has stopped changing (`yardListStale`: stale OR frozen) go
  after all others in every order and carry the app's "List unchanged since"
  badge (`yardListChipHtml`); their donors stay in the list.
- **Headline + ranks (hub review, same day):** under the title, "N donor
  cars at Y yards within R mi." from the same shown rows (singulars); when
  the list is at its 120-row cap it adds the list's own line "Showing the
  first 120 of T donors — tighten the radius to narrow." Each yard row
  starts with a plain rank numeral in the current order (held yards keep
  their numbers at the end).
- **UI:** top 3 yards, "Show all N yards" toggles. One yard: no chips. No
  donors: the card still shows "No donor cars within R mi right now." (the
  list's own `.pf-empty` stays above it). Tapping a yard hides other yards'
  rows (`.pf-yard-out`, no re-render), shows `.pf-yard-only` "Showing
  <yard> only · All yards" plus the car screen's maps link (`yardMapsUrl`,
  else `carDirectionsUrl`), and scrolls there. View state `pfPlanView`
  (order, yard, expanded) survives re-renders of the same search (sort,
  lazy files) and resets when part/car/engine/radius change.
- **Counters** (sendEvent, aggregate, no ids): `pf-yards/shown` once per
  search key, `pf-yards/tap`, `pf-yards/chip-<order>`, `pf-yards/all`. Not
  `pf/` (that prefix feeds the daily email's "most searched parts"). The
  ops email does not read them yet.
- **Forecast hook:** `<div class="pf-forecast">` inside the card;
  `ysForecastMount(el, ctx)` calls `YSForecast.mount` when defined, ctx
  `{make, model, year, yrMin, yrMax (pfGenWindow), lat, lng, radiusMi,
  where:'parts'}`. Cars tab: `watchStripHtml` adds `<div
  class="strip-forecast">` when the filter is exactly one model;
  `stripForecastMount()` runs after each list render (`where:'cars'`, year
  span from the year filters). Empty mount points are `display:none`.
- **CSS:** beside the `.pf-watch` rules in `docs/styles.css` (not at the end).
- **Tests:** `backend/test/pf_plan_unit.mjs` (pure functions),
  `backend/test/pf_plan_e2e.mjs` (count proof per yard incl. every chip,
  reset, verified-only, re-sort and one yard; ordering measured from the
  list's rows; tap/reset; empty; forecast absent and stubbed; counters),
  `ui_no_truncation` screens `pf-plan-many|long|one|none`.
  `pf_guards_unit.mjs` stubs `pfPlanStart`/`pfPlanAfterRender`.
- **Screens:** `ops/screens/where-to-go-1119-{1,2,3}.png` (2009 Camry side
  mirrors near 95112: several yards; Rancho Cordova tapped; 1985 4Runner, no
  donors).
- **Open / next:** the verified-only count proof ran on a search with 0
  Verified rows (side mirrors); a search with Verified rows would make it
  stronger. Show the counters in the ops email (backend, hub's call).

## 2026-11-19 Forecast under Alerts watch rows (branch `feat/watch-forecast-1119`, sw `jh-v218`)

- A watch row in the Alerts tab gets the compact arrival forecast
  (`<div class="watch-forecast">`, `ysForecastMount`-style call to
  `YSForecast.mount(el, {make, model, year:null, yrMin, yrMax, lat, lng,
  radiusMi, where:'alerts', compact:true})`) only when `watchForecastCtx(e)`
  says the history answers for exactly what is watched: one make AND one
  model, a saved centre (lat/lng numbers) and a finite radius > 0, and no
  trim, drive or "Parts only" (matchOnly) filter. Anything else: no mount
  point at all. A make whose arrivals file is missing or fails: empty, 0 px.
- Read only (rule 6): `renderAlerts` reads `loadWatchlist()` as before;
  nothing new writes it. `watch_forecast_e2e.mjs` proves the stored list's
  bytes are unchanged.
- `docs/forecast.js` compact mode: same subject, headline, facts and label
  words; eight 24 px bars with the same text alternative, no per-bar
  numbers; no "Most land at" line. Styles at the end of `docs/styles.css`.
- Counter `watch-forecast/shown`, once per visit, when one renders.
- Screenshot `ops/screens/watch-forecast-1119-1.png` (real data, 4Runner
  2003-2009 within 100 mi of 95112).

## 2026-11-19 Donor models in the Parts card's forecast (branch `feat/donor-forecast-1119`, sw `jh-v219`)

- **Donor set** (`pfRunSearch`, the app's main script, comments "DONOR
  MODELS"): beside the rows, the search collects the vehicle specs its own
  matching accepts, from the definitions (never from today's lot):
  - engine kinds: the chosen family's `apps` clipped to the part's years
    (Likely; engine assemblies: Verified-tier for unambiguous apps), plus
    the vg / oemVg number-list entries that name the seeker, intersected
    with the family apps (Verified-tier);
  - body kinds: the platform groups and OEM catalog groups (main and lazy
    file) that name the seeker, every app (Verified-tier only for a
    verified group and an ungated app, as the rows);
  - aftermarket units that list the seeker (`pfAmRows(..., specs)`), Likely;
  - the seeker's own generation (`pfGenWindow`), Likely.
  `pfSpecPush` skips empty ranges. `pfPlanForecastCtx` passes the specs
  (only Verified-tier with "Verified fits only" on); the toggle redraws.
- **forecast.js**: `q.specs` -> `summarySpecs`: makes split on "|",
  overlapping/touching ranges merged per make+model, every history row
  counted once (first matching spec), per-yard coverage rules unchanged; a
  "*" model matches by its letters-and-digits stem (the app's own rule for
  those rows), others as `modelRows` (same name, any case). At most 4 make
  files; more, a missing/failed file or another build -> today's own-model
  block. A make the index does not list counts 0. Specs equal to the own
  generation -> today's output byte for byte. Compact (watch rows) ignores
  specs.
- **Strings**: subject "Donor models"; existing headline/facts rules; the
  models line ("2003-09 4Runner, ..." most arrivals first, then "and N more"
  opening the rest, also in its title); caveat "Counts every car of these
  models and years. The list shows, car by car, which have the right engine
  and options."; the existing "not a promise" label.
- **Counter** `pf-forecast/donor-models` once per search when drawn. Ops
  email: "Parts card (7 d): shown, yard taps, order changes, show all,
  donor-model forecasts" and "Alert forecasts shown (7 d): N", printed at 0.
- **Fixes**: car-card mismatch tooltip now ends "...the lot sign may be
  mislabeled. Verify at the yard before you pull."
- **Gaps**: the arrivals history names models as yards list them, so a spec
  "ES 300" misses cars listed as plain "ES"; a seeker with no generation
  window whose rows come only from donors' own part-row fits gets no spec
  (the forecast stays the own model, any year). Counting every car of an
  engine family's models overstates where the model had other engines
  (2002 ES 300 alternator: every 1997-2003 Camry, 4-cyl included); the
  caveat says so, but a decoded-engine split in the arrivals data would fix it.
- **Calibration (hub review, same day; supersedes the strings above):**
  subject "Cars of the donor models"; directly under the headline, from
  today's lot (`pfPlanLotNow`, the app's own `pfAppMatches` over the specs
  in use, after Verified-only): "On lots within R mi now: D of C cars of
  these models are donors for this part." (D = the list's rows before the
  120 cap among those cars, so D <= C; singular "is a donor" / "1 car";
  no line when C is 0 or the numbers are missing). Caveat shortened to "The
  8-week counts include every car of these models and years, whatever its
  engine or options." Real data near 95112: 2004 4Runner alternator "About 6
  a week" with 42 of 61; 2002 ES 300 alternator "About 72 a week" with 363
  of 570. The ES 300 list itself offers "engine not confirmed" donors, so
  its ratio still includes cars the decode cannot rule out.

## 2026-11-20 Cars tab, first view on wide screens (branch `design/cars-wide-first-view-1120`, sw `jh-v221`)

- Owner: a `#cars=Toyota|4Runner` link on a 1440 px computer put the first
  car far below the fold (note, count, search, Filters, chips, then the
  watch strip with the free alert form, Pro line and forecast).
- From 1100 px only (`WIDE_CARS_MQ`, CSS `@media (min-width: 1100px)`):
  - the search box and the zip + Filters bar share one row (`#tab-live` is
    a two-column grid there; every other block spans both columns);
  - `feedPlaceSide()` moves the watch strip and the share line into one
    `.live-side` column, still inside `#live-grid` (its handlers and
    queries are scoped there), as the grid's last child (after the tiles
    and "Show more cars"), so the keyboard reaches the cars first. CSS
    puts it beside the tiles (absolute, right; the grid keeps its height);
    a width change across 1100 px re-renders.
  - Nothing removed, no wording changed; below 1100 px nothing applies.
- First car row (y, px, 900 px tall window), before -> after:

  | width | model filter | no filter | guess shown | guess dismissed |
  |---|---|---|---|---|
  | 1280 | 1076 -> 493 | 445 -> 433 | 527 -> 471 | 445 -> 433 |
  | 1440 | 1076 -> 493 | 445 -> 433 | 527 -> 471 | 445 -> 433 |
  | 1920 | 1076 -> 493 | 445 -> 433 | 527 -> 471 | 445 -> 433 |

  ("dismissed" = the zip typed into the place line's Change form.)
- Phones and tablets: screenshots at 360, 390, 768 and 1024 px (model
  filter and no filter) are pixel-identical to main's (one run showed
  anti-aliasing noise on a few corner pixels; a repeat run matched main).
- Screens: `ops/screens/cars-wide-1120-{before,after}.png` (1440 x 900).
- Next if wanted: the three rows of model chips (148 px) are the largest
  block left above the list on wide screens; a "more models" fold would
  bring the first row up another ~100 px.

## 2026-12-01 Alerts: a tapped alert shows its car; cars first in Alerts (branch `app/alerts-fix-1201`, sw `jh-v227`)

Owner on iPhone 1.13.3: "I got a notification that a 4Runner hit the lot in
Orem but I don't see one" and "a bit confusing that I had to scroll so far
down to see cars within alerts". Not merged (the hub reviews and merges).

**Root cause (1).** From the runs: scan 46654831911 pushed 5208e9c6 at
14:36:18 and ran "Push inventory to API backend" 14:36:18 to 14:36:39 (the
commit dispatches the pushes as it answers); Pages run 46669297812 deployed
5208e9c6 at 14:37:18. The push leads the data by about 40 s. yardscout.io
serves /data/ through the site Worker with an edge copy kept 300 s
(`cf.cacheTtl`) and `max-age=14400` to the browser (read on the live
manifest). In the app, a tap first brings the app to the foreground:
'resume' / visibilitychange runs the resume self-heal (data 5 h old, so a
plain `no-cache` revalidation of inv/manifest.json), and the tap's
`loadLiveInventory({fresh:true})` arrives while that load is in flight. The
in-flight guard (2026-10-21) handed the tap the running plain load, so the
fetch past the caches never ran; the plain request was answered from the
edge copy (old until about 14:42), the app found "nothing new" and stayed on
09:37 ("SCANNED 5H AGO"), its #car= focus showing the car absent. Had the
plain request seen the new manifest, it starts a background refresh that
swaps in only once all 40 regions are in (minutes on a phone). A cold start
is the same: the boot load is in flight when the plugin delivers the tap.
Reproduced in `alerts_arrival_e2e` with `BASELINE_REF=5208e9c6`: resume
then tap, edge still old: 8 s later the old shell shows the old scan without
the car, after one plain manifest request and no fetch past the caches.

**What changed**
- Backend (live for every app on merge, via deploy-workers): arrival pushes
  carry `scan` (the commit's scrapedAt) and `cars` (up to 3: id, year, make,
  model, yard, row, setOut; `alertCars` in alerts.js) beside the unchanged
  `url`: APNs top-level keys, FCM data strings (cars as JSON text), web push
  payload. Weekly recap and first-watch check-in carry `cars` only. Old
  builds ignore the keys.
- `docs/app.js` loading: a load that asks for more than the one in flight
  (past the caches, or shown now) runs right after it, once
  (`invLoadCovers`, `invMergeLoadOpts`); the fetch past the caches is
  `manifest.json?scan=<scan>&t=<now>`, cache 'reload' (`invBustQuery`); a
  background refresh of the same scan is promoted to show now instead of
  restarted; the alerted cars' regions (by yard name) come with the first
  screen (`invAlertShards`).
- ALERT ARRIVAL: opening from a push lands on the Alerts tab (no longer the
  Cars #car= focus) with "From your alert" on top: the car from the list
  when the list has it (pull sheet, Details), else from the push (row plate,
  year make model, yard, set-out) with a line: loading; "Your alert came from
  the 7:35 AM scan, which hasn't reached the app yet..." + Check again;
  loading the rest; no longer in the yard's list. When the push's scan is
  newer than the data: one fetch past the caches per tap or return to the
  app; the scan is remembered (`ys_alert_pending`, this phone, until the data
  has it or 24 h); no timer. A push received while the app is open (native
  `pushNotificationReceived`; no banner shows then) waits on top of Alerts
  and the data catches up once, without moving the person. Pushes from
  before carry only the url: same landing, car from the list. sw.js passes
  the push's scan and cars to the page (postMessage, or the new window's hash
  `#alert=..&scan=..&ac=..`, read once and cleared).
- Alerts tab order (`alertsArrange`, the same elements moved): with watches,
  the matching cars first ("Cars matching your watches", one summary line in
  place of the three tiles, newest first, 10 then "Show all N cars"), then
  "Your watches (N)" with "+ Add a vehicle" unfolding the form (Edit and a
  link's prefill open it; Cancel and a saved Add fold it), the web's free
  alert card under the list, then the explainer. Forecasts folded in a
  `<details>` labelled with their own headline. Without watches: explainer
  and open form first, as before.
- Site Worker: data/inv/manifest.json and inventory_meta.json kept 30 s at
  the edge (was 300); a separate commit, droppable. Helps the versions
  already on phones, whose tap rides on that plain revalidation.
- Counters: `watch-forecast/shown` unchanged (once a visit when a forecast
  renders, now inside its fold); new `watch-forecast/open` (first unfold a
  visit; the ops email does not read it yet). No other counter changed.

**Reaches users:** the website at once on merge (sw jh-v227). The apps
bundle the shell, so the new landing, the load fix and the cars-first tab
reach app users only with the next store release (1.13.5, needs the owner's
"ship"). 1.13.3 / 1.13.4 meanwhile: the new push keys are ignored; with the
30 s edge copy their resume revalidation sees a new scan within half a
minute of the deploy (their swap still waits for the whole scan).

**Tests (branch head; Chromium only, WebKit not installed here, no device)**
- New: `backend/test/alerts_arrival_e2e.mjs` 67/0 (the race, behind + Check
  again with no polling, resume, boot with a remembered alert, the alerted
  car's region with the first screen, web cold open, Alerts order with and
  without watches incl. Edit/Cancel/Remove/free limit/Pro fields/focus kept,
  folded forecast, rule 6); with `BASELINE_REF=5208e9c6` the old shell stays
  on the old scan without the car. `alert_arrival_unit` 41/0;
  `site-proxy/test/edge_ttl_unit` 11/0; `e2e-devices.sh` 78/0 (push carries
  scan + cars; mock FCM now rejects non-string data like the real API).
- `tools/regress.sh --quick`: 98 passed, 0 failed, 0 skipped.
- Browser: share_watch 33, free_instant 30, recap_ask 35, funnel_events 128,
  watch_forecast 32 (opens the fold now), free_email_alert_ui 118 (the card
  is under the list, now after the matches), alert_freshness (python, new
  landing) 15, cars_feed 144/0 (the 3 date-dependent failures did not show
  today), no_gate 78, strip_guess 20, app_card 48, app_promo 198,
  notable_trims 40, model_years 18, no_pick_models 11, car_search 49,
  card_share 27, interchange (python) 43, all 0 failed. tab_retap 14/1:
  "back to Cars ... scroll number within one row" 2320 vs 2250, identical on
  origin/main (the same-car-same-place check passes).
- ui_no_truncation on 34 screens (30 Alerts / Cars / first-view screens + 4
  new: alerts-cars-first, alerts-add-open, alerts-from-alert-push,
  alerts-from-alert-list; alerts-forecast now opens its folds) at 6 widths,
  light/dark, 100/200%: 816 checks, 0 failures; origin/main on the same 30:
  720, 0. The full run (where main has its 18 known failures) was not run.

**Screens** (390 px, real 09:37 and 14:35 scans, Pro, 3 watches near Ogden):
`ops/screens/alerts-fix-1201-{with-watches,watch-rows,forecast-open,add-open,from-alert,from-alert-behind}.png`;
before (5208e9c6): `alerts-fix-1201-before-{from-alert,alerts-tab}.png` (the
tap lands on "That car isn't in the current inventory", updated 5h ago).

**Suggestions**
- Scan workflow (hub; not touched here): run "Push inventory to API
  backend" after GitHub Pages has deployed the pushed commit (wait for the
  pages build of that SHA, about a minute). Then no app version, old or new,
  gets an alert before its data is on the site.
- `capacitor.config.json` PushNotifications `presentationOptions` ["badge",
  "sound", "alert"]: today a push that arrives while the app is open shows no
  banner on either platform (the app now puts the car on top of Alerts
  quietly). Native, so with a release.
- Ops email: read `watch-forecast/open` beside `/shown`.
- Ship this shell in 1.13.5 (owner's "ship"); until then app users keep the
  old landing.

## 2026-12-14 (hub) No-photo tiles: owner finds the drawings "super generic"

Owner, 12-14: "what do u feel about opening the app and seeing no photos.
Makes it feel not as nice, don't love the place holders and they seem super
generic". Measurements and causes are in ops/hub.md, 2026-12-14 ~06:40 UTC.

The hub made two mockups on the live page, in a test browser only:
- **A, windshield:** year and model in Saira Stencil One, yellow on dark
  glass, a colour dot with the listed colour.
- **B, paint:** the listed colour as the tile, with the name in big type.

The hub recommends A, because 44% of photo-less cars have no listed colour
and B turns those grey. Waiting on the owner's pick. Then:
- build it in `illoBoxHtml` / `cardPhotoHtml` and the `.photo-illo`
  styles, with the car screen to match;
- no cut-off text at 200%, AA contrast;
- keep `role="img"` and an honest label (a drawing, never passed off as a
  photo).

## 2026-12-14 (hub) No-photo tiles: five more looks (owner: "Are those the only two options? I want this to be aesthetic.")

Mockups only, in a test browser; nothing on the site changed. The code is in
`ops/mockups/tiles-1214/` (README there). Screenshots sent to the owner:
`ops/screens/tiles-1214-looks-board.jpg` (every look on four sample cars) and
`ops/screens/tiles-1214-in-app-today-E-C.jpg` (the live app at Harry's
U-Pull-It, PA: today, E, C).

- **C, Studio:** the body shape from the VIN decode, painted the listed
  colour and lit like a studio shot: shading, glass reflection, 5-spoke
  wheels, lights, door lines. No colour: a see-through car and "Color not
  listed".
- **D, Blueprint:** a white line drawing on a blueprint grid, with a title
  block for body and colour.
- **E, Trunk badge:** year, then the model name in chrome lettering, on the
  listed paint with a gloss and a lid edge. Light paints get dark chrome. No
  colour: brushed steel and "Color not listed". Lettering only, no logos.
- **F, Print:** an old parts-catalogue halftone print in the paint colour,
  captioned body · colour. No colour: outline only.
- **G, Golden hour:** the painted car under a sky that varies per car (dusk,
  dawn, night, day). No colour: a silhouette.
- A (windshield) and B (paint) from the morning are on the same board.

Data, 16:23 publish: 107,995 of 330,164 cars (33%) have no photo. Of those:
- 53% have a body type, 61% a colour;
- 38% have both, 24% have neither.

So C, D, F and G still show the same generic car for about half of the
photo-less cars. A, B and E use the car's own name, so they differ for every
car.

**Hub recommends E**, which replaces the morning's pick of A. Like A it works
for every car, and it looks finished, not like a placeholder. C is the
runner-up. Waiting on the owner's pick.

Where photo-less cars are now: Las Vegas and Philadelphia open on real photos
(Nevada Pic-A-Part, from yards/photos-1214). The rest are mostly the Idaho
yards (no colour, no VIN), Pull-N-Save AZ/UT, Ace Jacksonville, Harry's PA
and U-Pull-It Memphis.

When the owner picks:
- build it in `illoBoxHtml`, `cardPhotoHtml`, `illoSvgHtml` (the drawing
  under a loading photo), the 76 px `yr-thumb` and the car screen;
- keep `role="img"` and an honest label, e.g. "Name badge for a 2006
  Chrysler 300" for E;
- fit long names by length steps, wrapping the longest; no cut-off text;
- dark mode: E and G bring their own background, C needs a dark backdrop;
- update `cars_feed_e2e` and `ui_no_truncation`, and bump sw;
- the web gets it on push; the apps get it in the next release, which needs
  "ship".

Suggestion, not done: if C, D, F or G is picked, about half the cars still
lack a body type, because their yard lists no VIN. A lookup from VIN-decoded
cars of the same model could fill single-body models (an SRX is always an
SUV). But `illoBody` says the body is "never guessed from the name", so this
needs the owner's yes.

## 2026-12-14 (hub) Cars dated after today: "Coming Dec 15" (done, not waiting on the tile pick)

LKQ lists the next day's cars the evening before (its "Available" date), and
Lucky's does at times. On 16 of the 30 scans to 12-14, counted by the yard's
own day, 20 to 494 such cars were listed. The app said "New · Set out Dec 15"
and sorted them ahead of everything. Fixed on its own (accuracy), not folded
into the tile change:
- `setOutAhead(date)` / `setOutWords(date)`: "Coming Dec 15" on tiles, alert
  cards, Alerts matches and the saved list. The car screen says "Coming Dec 15
  · not on the lot yet". No New badge on such a car. `isNewArrival` is
  unchanged, so counts and alerts still treat it as new.
- Newest arrivals: such a car sorts in the newest group by its yard's
  distance, after that yard's cars already out.
- Tests: `cars_feed_e2e.mjs` (1b) adds the rule, the words, and three
  planted tomorrow-dated cars (always exercised, whatever the day's data).

## 2026-12-14 (hub) Look E built: the name badge (owner: "Let's see it")

On the web with shell jh-v241. The apps get it in the next release, which
needs "ship".

What shows for a car with no list photo:
- **Grid tiles (the main list and "More … near you" on the car screen) and
  Parts donor cards:** the car's model name
  (the make if no model) in chrome lettering on the paint the yard lists,
  the year above it, and a trunk-lid line. Light paints (white, silver,
  cream, gold, yellow) take dark chrome. No colour listed: brushed steel
  with "Color not listed"; the steel goes dark at night.
- **Under a photo that is loading or failed:** the same badge, so the slot
  is never a hole. The same under a large yard original while it downloads.
- **Lot map row thumbs (76 px):** the name alone, centred.
- **Car screen:** the slim strip stays (11-06: it keeps Worth pulling near
  the top). It is now in the car's paint, or steel, with "No photo from this
  yard" or "No photo or color from this yard" on a dark chip. No lettering
  there: the title under it names the car.
- **Grid tiles with a photo only on the car screen:** a short dark "Photo"
  chip in the credit's style, and the badge sits a little higher. The long
  "Photo at yard · tap to load" wrapped over the name on a phone. Wider
  cards keep the long words; the car screen still says "tap to load".

How it works:
- `nameBadgeHtml` in app.js. The lettering is SVG text, so it scales with
  its box. Android's large-text setting enlarges every HTML font in the
  WebView, because textZoom follows the system font scale and ignores
  `text-size-adjust`. Blink sizes SVG text from the SVG's own scale, so the
  lettering cannot run off a tile. The real name under the tile still
  grows.
- Size steps by length: 31/26/21/17/15 units on a 158-unit badge. Over 14
  characters with a space, the name goes on two lines (at most 21). A line
  still too wide is held to the badge width (`textLength`). The shadow and
  highlight are offset copies of the text, not filters.
- The chrome gradients `#nb-chrome` / `#nb-chrome-dk` are in index.html. The
  6 KB body drawings are gone from it; the mockup builder keeps a copy in
  `ops/mockups/tiles-1214/illo_symbols.svg.html`. `illoBody` is kept but no
  longer drives anything.
- Screen readers: the box is role="img", labelled e.g. "2014 Nissan Rogue,
  red. No photo listed", or "A photo is on the car screen". The lettering
  is aria-hidden.

Accuracy fixes found on the way:
- "Color not listed" states a fact about the listing, so it shows only once
  the extras (where colours live) have loaded. Before that, the badge is
  plain steel, marked `data-pending`, and `hydratePhotos` redraws it.
- `hydratePhotos` never reached grid tiles: their slot sits in
  `.tile-media`. On the full-extras-file path (no shards), tiles kept the
  pre-extras look, with no photo and no colour, until the next full render.
  It now redraws pending tiles too, keeping their tabindex.

Checks:
- All 1,976 distinct model names in the 16:23 data were drawn in Chromium
  with Inter loaded. None runs past the badge. The widest fills 99%; 4 are
  held to width ("Chevy/Gmc Suburban 1500 Series", "Heavy
  Duty-Freightliner", "Police Interceptor Sedan" and "Police Interceptor
  Utility").
- `illo_unit` rewritten (29 checks) for tones, steel, the pending note,
  lines and escaping, plus the car-screen strip.
- `ui_no_truncation`:
  - the card check reads each badge's name and checks that its lettering
    fits;
  - the last fixture card is steel with the note;
  - new screens `car-detail-nophoto` and `car-detail-nocolor`;
  - the 200% emulation leaves SVG text alone, as the WebView does.
- Results before the push (the commit's code on the 16:23 data):
  - all 40 `*_unit.mjs` files pass;
  - `photo_layout_e2e` 622 checks, 0 failed;
  - `cars_feed_e2e` 141 passed, 0 failed;
  - `ui_no_truncation`, the 16 screens with photo slots at 320, 430, 768
    and 1280 px, light and dark, 100% and 200% text: 256 checks, all pass.
    The same screens at 390 px passed in the runs during the build. The
    other 24 screens with car tiles at those four widths: 384 checks, all
    pass.
  - The full `ui_no_truncation` run (every screen, six widths) hit its
    50-minute limit during 768 px: 320, 375, 390 and 430 px finished with
    no failure. Its 16 "failures" are the 15 screens at 768 px that never
    loaded because the timeout closed the browser, plus one harness error.
    Not run at 768 and 1280 px: the screens without car photos (Yards,
    filters, Pro sheets, prices, empty).
- Fixed before the push: narrowing `.photo-none span` to skip the badge
  raised its priority over the 11-06 strip's `margin: 0`, which pushed the
  strip's caption off centre. The reset is now `.photo-box.photo-none >
  span:not(.nb)`; the plain strip measures as before.

Not checked here: WebKit (iOS). Playwright here runs Chromium only. SVG
gradient text is long-standing in WebKit, and no CSS `background-clip: text`
or filters are used. Look at the next TestFlight build before shipping.

## 2026-12-14 23:20 UTC (hub) Owner on look E: "Feel like this still doesnt look good"

The owner's screenshot: desktop, Pull-N-Save Salt Lake City and Springville,
a full screen of name badges and no photos.

Why it falls short (hub's read):
- 59 chains (70,028 cars, 21% of 330,123) list no photos at all. 108k cars
  (33%) have none. In those yards every tile is a badge, so the page reads
  as a wall of placeholders. Any decoration repeated 40 times would.
- The badge repeats the title printed right under it and adds no facts.
- On silver, white and gray paint the chrome lettering is low contrast
  (Caravan, Focus, Fiesta, Countryman, XV Crosstrek).
- A photo-sized slot that holds no photo costs height: about 6 cars per
  desktop screen at 2000 px, 4 on a phone.

Prototype, nothing deployed (`ops/mockups/tiles-1214/proto_textcard.cjs`
injects CSS into the live page): the **paint-chip card**.
- The photo slot shrinks to a 44 px band in the car's listed paint (subtle
  sheen), or the card's own surface colour when no colour is listed. Share
  and save stay on the band.
- A new line under the yard: colour · engine · transmission from the VIN
  decode / listing (`extras`). At the zero-photo chains: colour 56%,
  engine 49%, transmission 10%; 28% have no extras row (line is omitted).
- Footer (New + Set out) pinned to the bottom so rows line up.
- Result: about 24 cars per desktop screen (was 12–18) and about 8 on a
  phone (was 4); light and dark both read cleanly.
- Screens: Salt Lake City 2000×1160 light/dark and 390×844, before/after.

To settle before building:
- Mixed rows (a photo tile next to a text tile, at most once per date group
  since photo cars sort first): fixed band leaves a gap above the footer;
  a growing band fills it with paint. Pick one with real screens.
- Shorten long vPIC strings on tiles: "Flexible Fuel Vehicle (FFV)" →
  "Flex fuel", "Continuously Variable Transmission (CVT)" → "CVT".
- Parts donor cards and the car screen strip follow the same rule.
- The badge code (`nameBadgeHtml`) then only remains for the car screen,
  or goes.
- The real fix is photos from the yards' own sites (yards workstream,
  `ops/yards.md` 23:20 note).

## 2026-12-15 01:10 UTC (hub) Paint band built (owner: "Yes" to the paint-chip card; sw `jh-v242`, main)

What a car with no list photo shows now, everywhere the old name badge was:
- **Tiles and cards:** a 44 px band (`--tap`) in the car's listed paint with
  a soft sheen; the card's own surface colour when no colour is listed
  (`band-plain`). No lettering, no drawing. Share and save stay on it.
- **Spec line** on tiles (`.tile-spec`): colour · engine · transmission from
  `extras`, shortened (`shortEngine`: "6-cyl", "FFV", drops "0-cyl";
  new `shortTrans`: "CVT", "e-CVT", "AMT", "DCT", "Manual"). Hidden when
  empty. Photo tiles do not get it (their photo shows the car).
- **Photo inside the car screen only** (heavy or not in list): a dark chip
  on the band, "Photo at yard · tap to load" / "Photo on car page"; tiles
  show the short "Photo".
- **Yard rows, car screen badge:** a plain paint swatch (`paintSwatchHtml`).
- **Parts donor cards:** a 28 px band.
- **Pending** (legacy whole-file extras path only): a steel swatch until
  `hydratePhotos` redraws the slot and fills the spec line.
- **Mixed rows** (photo tile beside a band tile, about once per date group):
  fixed band, white space above the pinned footer. Judged acceptable on
  Phoenix 2000 px; revisit if the owner dislikes it.
- Removed: `nameBadgeHtml`, `illoBoxHtml`, `nbLines`, `nbSize`, `NB_W`,
  `paintIsLight`, the hidden chrome gradient `<svg>` in `index.html`, and
  the `--nb-steel-*` tokens other than `-1`/`-2`.

Checks:
- all 40 `backend/test/*_unit.mjs` pass (`illo_unit.mjs` rewritten for the
  band, chips, aria labels, spec text, `shortTrans`, `shortEngine`).
- `photo_layout_e2e`: 622 checks, 0 failed.
- `ui_no_truncation` (13 screens incl. cards-mixed, yard-rows-thumbs,
  parts-intent-donors, photo-heavy; widths 320/390/768/1280; light/dark;
  1x/2x text): 208 checks, ALL PASS.
- `cars_feed_e2e`: first run 140 passed, 1 failed: "share and bookmark,
  44 px, each in a top corner of the picture" wanted the buttons in the
  picture's top half, which a 44 px band cannot hold. The check now lets
  them fill a band (a photo keeps the top-half rule). Rerun: that check
  passes; 140 passed, 1 failed: "the token rides along" (free-alert strip
  empty after the click), the known flake (ops/hub.md 12-01,
  ops/interchange.md); it passed in the first run on the same app code.
- Live (612480f58): Pages and Workers deploys green; sw `jh-v242` and
  `photo-band` in styles.css served at 01:15 UTC.
- Live screens after the edge cache turned (01:20 UTC, one page load each):
  Salt Lake City 390 px light/dark and 1440 px: 200/240 tiles all bands,
  196/236 with a spec line, 0 old badge parts. Utah Pic-A-Part Ogden lists
  no colours (plain bands); Pull-N-Save SLC shows paint. Gap seen: model
  names keep the yard's "Ii" casing (1956 Plymouth Belvedere Ii), already
  noted for the yards workstream (`ops/yards.md` 12-14 23:20).
- Local screens: Salt Lake City 2000 px light (240 tiles, 236 spec lines),
  390 px dark, Phoenix 390 px (44 photo + 36 band) and 2000 px mixed.

Web only. The apps bundle `docs/`, so they get it with the next "ship".

## 2026-12-22 19:50 UTC (hub) Swipe through a car's photos (sw `jh-v249`, main)

Owner, asked whether to build it for Pick Your Part cars: "If you think? I
don't want it to mess with the flow but if it doesn't then sure". Shown with
screenshots at 19:50; owner: "thanks, do what you think". On main at 19:55 UTC.

- **What changes:** on the car screen the photo can be swiped. Same box, same
  first photo, a small "1/10" at the top right. Order: front left (as today),
  engine bay, interior, then around the car. The full-screen viewer does the
  same and names the photo ("Interior, 3 of 10"). Arrows show with a mouse
  only; arrow keys work. List cards and cars with one photo are unchanged.
- **Data, not code:** `more`, `label` and `blank` in
  `scraper/photo_sources.json`, published by a scan as part of `photoSources`.
  So it shows only after the code is on main AND a scan has run since. The
  apps in the stores ignore the new fields (checked in `setPublishedPhotoSources`).
- **Loading:** the photo in view and one ahead, 10 to 20 KB each. The large
  file (about 200 KB) only in the viewer.
- **Their server has no 404:** a missing photo comes back as a 200 with a
  259x194 "404 NOT FOUND" picture. The app knows it by its size (`blank`) and
  takes that photo out of the strip; on a list card it counts as failed.
- **How many:** of 67,844 cars about 65,650 have each of the ten photos.
  About 2,200 cars have no standard front-left photo and show none today;
  many of those have others under different names. Not built.
- **Checks:** `photo_swipe_e2e` (new) 110 checks in three sizes, 0 failed;
  `photo_layout_e2e` 622, 0 failed; `cars_feed_e2e` 148, 0 failed;
  `card_share_e2e` pass; `ui_no_truncation` car and photo screens at 320 and
  390 px, light/dark, 1x/2x text: 32, 0 failed; three photo unit tests pass;
  scraper suite 59 of 59. Not tested: Safari's own engine (none here).
- Two checks that failed on main for reasons in the tests are fixed on the
  branch (slim paint band; a car listed twice under one VIN).
- Not counted: swipes. `track()` drops names the backend does not list.

## 2026-12-24 (hub) First screen: cars higher up, nothing moves while it loads (sw `jh-v266`, main)

Owner: "Update? Let's improve something else". Chosen because the website loses people first (`ops/growth.md`,
12-24 20:15: 4 watches per 100 first visits, 27 in the apps). Watched a new visitor's first 25 seconds on a phone:

- The first car sat **402 px** down (of 664 on the screen). Above it: a loading line, a box about the place with a
  "Change" button, the summary, the search box, Filters, the chips.
- The page moved five times: the note, the place, the cars, the loading line leaving, and the headline under the name
  growing from one line to two. On a 360 px screen (the most common Android width) nearly every headline needed two
  lines and one did not, so **the whole page hopped every few seconds, for everybody, for as long as it was open**.

| First car, px from the top | Before | After |
|---|---:|---:|
| New visitor (place guessed), 390 px wide | 402 | 279 |
| Saved zip, 390 px wide | 318 | 279 |
| New visitor, 320 px wide | not measured | 329 |
| New visitor, tablet, 768 px wide | 622 | 361 |
| New visitor, desktop, 1280 px wide | 495 | 305 |
| The same with "How to read this" dismissed, 1280 px wide | 410 | 305 |

Movement while loading (the browser's own layout shift score, slow phone, under 0.1 counts as good): new visitor 0.670
before, 0.050 now; saved zip 0.288 and 0.073.

**Tablets and desktops (21:10 UTC, `jh-v268`).** The first live look on a wide screen, an hour after the phones were done,
showed what the local checks had missed because they ran with the note dismissed: for a new visitor the note still came in
above the list and pushed everything down by 84 to 103 px, and on a tablet the chips grew to a second line with the cars.
Now, at every width: the note stands after the first row of cars; the chips are as many makes as fit on one line (Filters
has them all); up to 1099 px the place fills its row and Filters keeps its spot at the right end, as on phones; the footer
waits below the screen while the cars load. Movement, new visitor: 1280 px 1.131 before, 0.108 now; 768 px 1.232 and 0.28,
the rest being tiles whose photo the local copy cannot load. **Lesson: check a layout as a new visitor at every width, not
only on phones.**

**A saved zip whose spot on the map is gone (`jh-v269`).** The zip and its spot are stored together, but when only the zip
is left (seen on the live look: two of four visits) the list said "Enter your zip to see cars near you" for a blink and
jumped by 52 px while the spot was looked up again. Now the list waits (6 s at most), the button with the saved zip stands
from the start, also when the look-up fails (before, that message pointed to a zip box that was not on screen), and the
place asked for last wins: a newer zip, a cleared field or "Use my location" is no longer undone by an older look-up that
answers late.

**In the apps (20:56 UTC, `jh-v267`).** The place button, its zip field and "Use my location" are tapped in both app shells
by `first_screen_e2e.mjs` (rule of 12-23: a new control in the apps gets a click in both shells). An iPhone whose owner had
refused the location was sent to Settings > Apps > YardScout > Permissions, a page only Android has; it now names
Privacy & Security > Location Services.

- **The place is a button beside Filters** in two short lines: "San Francisco, CA / Our guess · Change". A tap opens the zip
  field and "Use my location" under the row, with the whole sentence. From a link: "From your link · Change", "Only this yard ·
  Change", or "· Back to 94103" for someone with a saved zip (one tap back, as before). A saved zip: "94103 · 100 mi" as before.
- **Everything has its place from the first paint:** the button ("Finding your area…"), the chips and tile-shaped
  placeholders. The note "How to read this" waits for the cars on a phone (it stands after the first row anyway).
- **"Loading the rest of the inventory"** shows only where the rest matters: a Pro list with any distance, the Alerts tab with a
  watch, or a failure.
- **Headline:** each fact has shorter wordings; the longest that fits on one line is taken (`headTickerLines`), and a fact
  that fits in none is left out. Phones to 400 px drop "SELF-SERVICE" from the first one.
- **Summary:** whole facts wrap, not half of one; phones to 400 px read "17,939 near you" (a screen reader still hears "cars").
- Tests: `first_screen_e2e.mjs` (new, 101 checks: 390, 375, 360 and 320 px, 768 to 1600 px, both app shells, a saved zip without its spot), `no_gate_e2e` 80,
  `strip_guess_e2e`, `app_card_e2e`, `cars_feed_e2e`, `ui_no_truncation` place screens. The tests that described the old box say
  the new one now.
- What stays: a tile whose photo cannot be loaded gets its colour band late and moves by a few px.
- **Did it help?** Compare around 2027-01-07: `guess-replaced` against `first-view-guess` (21% in the 14 days before), and
  watches per first visit on the web.
