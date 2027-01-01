# Yards workstream — status (updated 2026-12-24; the newest sections are at the end)

Owns: independent-yard adapters in `scraper/junkyard_scraper.py`
(`INDEPENDENT_FETCHERS`), `scraper/independent_yards_registry.json`,
`scraper/INDEPENDENT_YARDS.md`, `scraper/coverage_sweep.py` +
`coverage-sweep.yml` (monthly, 70-min budget), `coverage_sweep.md/json`,
`scraper/gen_yard_site_links.py` → `docs/data/yard_site_links.json`.

## Rule

No bypasses. A yard that blocks the scraper (Cloudflare, Sucuri, captcha)
gets an email asking for a feed or permission. The existing Harry's Sucuri
solver is left as is; no new solvers. Yards without inventory online are
directory-only entries.

## State

| Yard | State |
|---|---|
| Bevell's Pull It Yourself (NC) | adapter live (`fetch_bevells_inventory`, 50 rows/page, hash ids) |
| Blue & Gold | directory-only, no website |
| Ewe Pullet | not added: site renders no inventory cards |
| U-Pull-R | **reader switched off 2026-11-17** (`UPULLR_READER_ENABLED = False`; nothing is sent to their site; see "U-Pull-R reader is switched off" at the end of this file). History: blocked (Cloudflare Turnstile). Email sent 2026-11-03 to sales@ and jessef@upullrparts.com. sales@ bounced (Microsoft 365 550 5.4.1, address rejected); jessef@ (the contact from the owner's call) did not bounce, so it was delivered. Do not use sales@ again; reader stops at the first 403. Watch in `ops/hub.md`. 2026-11-06: their CTO (Glenn Wear, glennw@aaaparts.com) replied: an official API route is likely, after an exec-team talk; he said he would be back "early next week". No reply by 2026-11-12; the hub saved a follow-up as a Gmail draft for the owner to send. Note for this workstream: `fetch_upullr_inventory` still makes two requests per scan (makes list, then the first search, which 403s) before stopping. Consider skipping the reader entirely until the API exists, so nothing of ours reaches their site while they decide. |
| Harry's | Sucuri; the owner is sending a note via their contact form |
| Pull-N-Save, Budget, Route 34 | outreach sent 2026-11-02, no reply yet. Budget: sales@budgetupullit.com delivered; the CC to Craig@budgetfl.com bounced (user does not exist). |
| Harold's Auto Parts U-Pull-It (Briggs TX) | registry `candidate`. Ario feed embedded on their own site, 612 cars, but all set out 2026-09-09..09-29 and none since (looks like a one-time load). Wire it as config-only in `ARIO_CHAINS` once set-outs newer than 30 days appear. Refine the pin to the parcel first. |
| Young's U-Pull-It (Dudley NC) | directory-only. The site's "inventory" is a full-service part-type search; latest-arrivals shows no cars |
| Sam's Pull-A-Part (Worcester MA) | directory-only. Linder's recent-arrivals is their full-service stock, not the self-service lot |
| Route 50 U-Pull-It (Mays Landing NJ), U-Pull It Auto Salvage of Paducah (KY) | directory-only, no website |
| **OKC Pull-A-Part** (Oklahoma City OK) | **adapter live** (`fetch_okcpap_inventory`): 1,025 cars at build, from one WebForms POST per make. The name avoids the "Pull-A-Part" prefix, which the app keys the national chain on. No dates or VIN on the site. Test: `test_okcpap.py` |
| UAPI Bossier City / South Shreveport | already tracked. Their pins were copies of North Shreveport's and are now fixed (address geocodes) |
| Ewe Pullet (SD) | still `candidate`: no cards render on any inventory page (re-checked 2026-11-04) |
| Wally's U-Pull-It (Oshkosh WI) | directory-only. Devtools check 2026-11-04: its "inventory" is the URG iis-pro-v2 parts locator (year → catalog make → model → part category). The make list is a parts catalog (2010 lists Tesla, Kenworth) and no endpoint lists lot vehicles |
| Littleton U-Pull (CO), Andersen's U-Pull-It (Greeley CO, now Alter Trading), One Stop You Pull It (Klamath Falls OR), Vince's U-Pull-It (Marcy NY) | directory-only, no online inventory |
| U-Pull and Save Mason (MI), Pick A Part of Arizona (Phoenix, Mesa), A-1 Metals (CA) | registry `retired` so the sweep skips them: vehicle purchasing only / closed to the public / not self-service |
| **Intermountain Auto iPull** (Idaho Falls ID), **S&S U-Pull-It** (Lebanon MO), **Standard Auto Wreckers UPIC** (Toronto ON) | **readers built 2026-11-17 on branch `yards/breadth-1117`** (not on main until the hub merges). Tests `test_ifipull.py`, `test_ssupullit.py`, `test_standardupic.py` |
| Carolina Pick N Pull, Kenny U-Pull, Express Pull-N-Save, U Pull It Davie, Pull N' Go, Andersen Self-Service, U-Pull It Russellville | checked 2026-11-17, not added; reasons in the 2026-11-17 breadth section, drafts 6 to 12 in `ops/yard-outreach-drafts.md` |

Outreach drafts: `ops/yard-outreach-drafts.md` (all sent except Harry's).
No new drafts from the 2026-11-04 sweep review, because no checked yard blocked us.

## 2026-11-04 sweep review

`coverage_sweep.md` (2026-11-03) had 0 tier A, 0 tier B and 0 tier C, so no
adapters were built and no outreach was needed. I checked every named tier D/E
yard by hand. Per-yard outcomes are in `scraper/INDEPENDENT_YARDS.md`, under the
2026-11-04 section. Not added: A-Z U-Pull-It PA (listed closed), TAS Kingsport,
Salisbury MA and A-1 Metals CA (full-service), Jamm, Jalopy Wizards, Southern
Auto Salvage and Gaston Towing (no site, self-service unconfirmed), Yank A Part
(1 row from 2024), and vendor test/demo orgs. I added `ario_slug` to Bevell's,
Blue & Gold and Prestige so the sweep stops re-listing them.
`coverage_candidates.md` is the Parts workstream's report and has no yard tiers.

Sweep coverage gap. On 2026-11-03 OSM covered no state at all (60 s client
timeout, dead mirror, "3 failed states → stop", Ario eating the discovery
budget). The first fix (ff72088) made the timeouts long and the retries
patient. Its run (41852487799, 2026-11-04, 70 min, dispatched by the hub)
covered only 5 states: AR 2 yards, CA 20. AL, AK and AZ failed on all three
servers (overpass-api.de 502, kumi and private.coffee read timeouts at 210 s),
about 10 minutes each. The real problem was the query: a case-insensitive name
regex over every named object in a state is too heavy for the public servers.
`osm_pending` now holds the 48 uncovered states, and the next run resumes from
them.

Second fix (this commit, unconfirmed live):
- `overpass_query` selects by exact, indexed tags first (`OSM_TAG_CLAUSES`:
  shop=car_parts/car/car_repair/scrap_yard, industrial=scrap_yard/auto_wrecker,
  landuse=industrial, amenity=scrap_yard/recycling, craft=car_repair). The
  name regex sits inside every clause (`nwr["shop"="car_parts"]["name"~RE,i](area.s);`),
  so nothing is collected before it is filtered. A collect-then-filter step
  would first materialise every shop=car or landuse=industrial element in
  CA or TX (the hub's review). The query uses `[timeout:90]` and
  `[maxsize:64MB]`, and the client read timeout is 120 s.
- Trade-off: a yard mapped with a name and no tag is missed. Compare CA's
  count with the 20 found by the name-only query.
- 502/503/504 move to the next server at once. Only 429 gets a same-server
  retry (after 30 s).
- Any server failure is a strike, and 3 in a row skip that server for the
  pass. If every server fails the first states, the pass stops (worst case
  about 3 states × 3 servers × 2 min) and everything stays pending.
- The retry pass runs only when some server answered.
- No geographic tiling: the repo has no reliable state bounding boxes, and the
  indexed query should make a whole state cheap. If the next run still fails
  on whole states, add tiling then.
- New `--osm-pending` mode, also the `osm_pending` dispatch input of
  coverage-sweep.yml (plus a `budget_min` input). It skips Ario, queries only
  the pending states with 75% of the budget, checks the new sites, merges into
  the existing report and shrinks `osm_pending`. Dispatch it repeatedly until
  the list is empty. With nothing pending it exits without changes.
- Weekly schedule (owner-requested 2026-11-04): `17 11 * * 1` (Mondays,
  11:17 UTC) runs the `--osm-pending` pass. It exits with no commit when
  `osm_pending` is empty. The monthly full sweep (`43 9 3 * *`) is unchanged
  and shares the concurrency group, so the two never overlap.

Third run (41861399360, osm_pending, on d982e71): covered 0 of 48 states. AL,
AK and AZ failed on all three servers (overpass-api.de 502 or read timeout,
both mirrors read timeouts), then the pass stopped as designed after
17 minutes. Even AK failed with the cheap per-clause query, so query size is
not the cause. The suspects now are the `area["ISO3166-2"=...]` lookup, or the
servers refusing or throttling GitHub runner IPs.

Third fix (unconfirmed live):
- **Diagnostic step:** before the sweep, `coverage-sweep.yml` runs
  `coverage_sweep.py --diagnose` (continue-on-error, 5 min cap). For each
  server it logs GET /api/status and a tiny Anchorage bbox query, each with
  its HTTP code and seconds.
- **Bbox tiles:** `area[...]` is gone. States come from `STATE_BBOX`, the
  Census 2023 cartographic boundary extents. Alaska is clipped at 179.2 W, at
  the antimeridian.
- **Tiling:** states larger than 4° are tiled (Alaska at 8°), 179 tiles in
  total. A state counts as covered only when all its tiles answer.
- **De-duplication:** results are de-duped across tiles and states by OSM
  element id. A row whose `addr:state` names another state is left to that
  state. A row with no `addr:state` in an overlap of several state boxes keeps
  a blank state instead of a guess.
- **Pending order:** `osm_pending` now lists unqueried states first and
  failed ones last, so a pass no longer hits the same failing states first
  every time.
- **Stop rule:** if the diagnostics show the servers refuse runner IPs
  outright, the hub takes it to the owner. Nothing will work around it.

Fourth run (41868290780, on 56fae4b): the diagnostics showed the runners are
**not refused**; the public servers are just overloaded. overpass-api.de took
35.8 s to answer a 1-element bbox query and its /api/status timed out. kumi
and private.coffee timed out on both checks. Then AL, AK and AZ failed again,
and 0 states were covered.

Fourth fix: discovery now uses **Geofabrik state extracts**
(`fetch_osm_geofabrik`, the default; `--osm-source overpass` keeps the old
path).
- One sequential download per state from
  `download.geofabrik.de/north-america/us/<slug>-latest.osm.pbf`, with the
  honest UA, 5 s between states and one retry after 429/503.
- Slugs and sizes are from Geofabrik's index page (2026-11-04): 21 MB (DE) to
  1.2 GB (CA), about 11.6 GB for all 50. The page states no download limits
  beyond the ODbL licence.
- Each file is filtered locally with `osmium tags-filter` (the same tags as
  `OSM_TAG_CLAUSES`) and `osmium export -f geojsonseq -a type,id`. The name
  filter and centroids are done in Python, one row per OSM id.
- The pbf and intermediates are deleted before the next state. A download is
  refused when free disk is under 2.5× its size, and short reads fail.
- Same `osm_pending` contract (unqueried first, failed last) and deadline.
- The workflow installs osmium-tool via apt and logs `df` before the sweep.
  The Overpass diagnostics step runs only with `osm_source=overpass`.
- Tests: mocked downloads and osmium cover the retry, disk guard, short read,
  cleanup, a missing osmium, the deadline and de-duplication across states.
  A real osmium 1.16 test on an inline .osm fixture (skipped where osmium is
  absent) caught that osmium exports a closed area way twice, as a LineString
  and a Polygon. That is now de-duped, and the closing point is no longer
  counted in centroids.

Tests: `scraper/test_coverage_sweep.py` all pass offline, with mocked cases for
the query shape, fast failover on 502, the stop when all servers fail, the
retry pass, 429 handling, the merge, and the `--osm-pending` paths. Live
Overpass is unreachable from the Claude sandbox, so the speed of the new query
is untested until a run happens. After that run, review any tier A/B rows.

## 2026-11-04 review of the Geofabrik sweep (runs 41872828891 + 41881651649)

The Geofabrik source covered 48 of 50 states; WA and AL hit download read
timeouts. The report had A:1, B:5, D:4. I checked each by hand:
- **A, Ewe Pullet:** unchanged, no cards. Stays candidate.
- **B, U Auto Pull It (Bossier City):** already tracked as UAPI. The
  sweep missed it because our pin was wrong: three UAPI yards shared the
  North Shreveport pin. Fixed (c58e2a6).
- **B, U-Pull and Save (MI):** the Mason store. The site says "Vehicle
  Purchasing Only" and its store has 0 arrivals. Recorded as retired.
- **B, Pull-A-Part Auto Parts Yard (OKC):** independent, self-service,
  inventory open on its own site. Adapter built (6e9bcb4).
- **B, Pick A Part (Phoenix, Mesa):** "Closed to the Public", inventory
  empty since 11/17/24. Recorded as retired.
- **D:** Littleton (dead site), Andersen's (Alter Trading, no inventory
  page) and One Stop Klamath Falls (no inventory) became directory-only.
  A-1 Metals (not self-service) was recorded as retired.
- **E, quick pass:** Wally's became a candidate and Vince's directory-only.
  Danny's U-Pull (Tulsa), Lambert's Pick-a-Part (Powell TN), Grand Junction
  Pick-A-Part (CO) and the rest have no website, so they stay in tier E.
  Barry's Pass Christian MS is the second Barry's yard, already inside
  Barry's blended table (documented in the adapter).

No yard blocked us, so no outreach drafts. No emails were sent.

Sweep follow-ups (mine):
- **Done:** Geofabrik downloads now retry once on a transient network error,
  with a 300 s read timeout (f9838c7). WA and AL stay pending for Monday's
  pass.
- **Fixed (owner-requested, 2026-11-04):** six of the seven chain-yard pins
  the sweep exposed. Pull-A-Part Jackson, Memphis, El Paso and Aurora were
  ZIP centroids 3.6–4.6 km off. Utah Pic-A-Part Orem was 3.2 km off and
  U-Pick-It Flagstaff 8 km off (a Leupp Road centroid). Each was re-pinned
  from the yard's street address: Pull-A-Part's own Location API, utpap.com
  and upickitaz.com. Each was checked against a Nominatim or Census geocode
  and/or the named OSM yard feature on the right road. Pick-n-Pull Portland
  South was already correct: Pick-n-Pull's feed pin matches 6241 SE 111th
  Ave exactly. The OSM "Pick-n-Pull" way/318885801 9 km away is a different
  or stale feature. The app shows the new pins after the next scan
  rewrites docs/data/junkyards.json.
- **Done (owner-requested, 2026-11-04):** the other 31 `PAP_COORDS` entries
  were ZIP centroids 0.5–6 km off. They are now geocoded from the street
  addresses in Pull-A-Part's Location API:
  - 21 confirmed by the US Census geocoder and Nominatim agreeing within
    500 m.
  - 1 (Atlanta East) confirmed by a named OSM "Pull-A-Part Atlanta East"
    yard 170 m from the Census point.
  - 9 are Census exact-address matches only (Augusta, New Orleans West
    (Harvey LA), Baton Rouge, Indianapolis, Tucson, West Palm Beach, Orlando,
    Colorado Springs, Pittsburgh). For these Nominatim found nothing, the
    wrong place, or only the street, and pullapart.com's pages give only
    "directions to <address>" links.
  - Each entry's comment names its basis. Largest moves: Tucson 6.1 km,
    Albuquerque 5.6 km.
  - The app shows the new pins after the next scan.

## 2026-11-09 watch: Pull-N-Save 202 page

Scan 42588733706 (08:49Z): `getMakes` got HTTP 202 with a 194-byte
meta-refresh page three times. It looks like a bot-check/challenge page, so
all 8 PNS yards were carried by stale-keep. The 12:22Z scan fetched them
normally (11,533 cars). Rule 2: no workaround. If it repeats or sticks,
follow up with outreach (the 2026-11-02 email to PNS has no reply).

Bevell's, Budget Winter Garden and Route 34 fetched 0 in the same scan.
They are back now, but still serve identical sets (STALE YARD).

The hub changed `ops_monitor` (ca2a07c0): a chain unchanged only over a
weekend or overnight is now listed as "quiet", not an issue.

## 2026-11-09 photos round 5 (open every car) + yard pins

**Photos.** Owner: "Can we get them from the thumbnails within the lists?
Could we open a car and then grab the photos?" I opened a car on every
"no photo" site in a real browser (Playwright: pick a make, click the first
car, record image and XHR requests).

**Found and captured (all URLs only, kill switch per source):**
- **iPull-uPull** (`ipull`): opening a car shows its photo from the site's
  catalog folder. File names vary, so the URL comes from the same search API
  the site's own page calls (VinPlus API, tenant `ipull_upull_auto_parts`):
  ~47 requests per scan at 2 s. 3,248 of 4,208 cars. Images ~1920×1440,
  ~585 KB, onCards false.
- **US Auto Supply** (`usautosupply`): its own `inventory-photos/{STK}.jpg`,
  from the VinPlus row. 1,073 cars; 2048×1536, ~250–500 KB.
- **VinPlus and Army's**: their YardSmart full-size blobs (~4 MB) render
  through YardSmart's OWN 325×600 resize endpoint (the same signed blob id
  plus the platform's public variation), ~45 KB. One source per brand
  (`ys_vinplus_va`…`vn`). Only Bessler's, Bluegrass, Chesterfield and
  Pick Ur Part have photos; Go Pull-It, San Antonio, Joliet, Tri-State, 195
  and Prestige list none on their own sites.
- **Rupert's, Chuck & Eddie's, Robertson's**: the table row shows a generic
  icon; the photo sits in the page's hidden grid card for the same stock
  number. Now read from there.
- **YardSmart expiry, measured over three scans:** signed ids expire at one
  fixed time of day (~10:20 UTC), not N hours after issue. Codes are now
  published while ≥ 1 h remains; the app hides a lapsed one until the next
  scan. A scan in the hour before 10:20 publishes fewer YardSmart photos
  (VinPlus 6,070 at 08:45Z → 3,799 at 10:06Z).
- **Sturtevant**: only the 3.8 MB camera original exists, so it is
  published with `heavy: true, approxKB: 3800` (tap to load, never on
  cards). The new field was sent to design.

**Opened, still no per-car photo anywhere on the site:** Budget (both
sites), Cagle's, Indy, Bevell's, OKC, U-Pull and Save, C&C, Hwy 82,
Sunshine, Barry's, Tear-A-Part, Jalopy Jungle, the CRUSH table sites,
St. Cloud ("No photo" on every row), EZ Pull N Pay, Parts Galore, Harry's,
Utah PAP, and the Ario tenants with empty image_url.

**Coverage, scan 42588733706 (2026-11-09T10:06Z): 174,626 of 338,797
(51.5%).** 175,563 (51.8%) at 08:45Z, outside the YardSmart expiry hour.
Base this morning was 147,254 (43.5%).
- LKQ 66,498; Pick-n-Pull 47,417; Wrench-A-Part 9,647.
- Ario 9,427; BYOT 5,318; Pick-A-Part VA 4,848; Wilbert's 4,384.
- VinPlus 3,799–6,070; iPull 3,248; Nevada PAP 2,529.
- U-Pick-It AZ 2,339; U-Pull-It WA 1,848; Pull-A-Part 1,775 (growing
  ~300/scan); U-Pull-It IA/NE 1,720; Paul's 1,505; Weller 1,372;
  US Auto Supply 1,073.
- AESOP 928; Pasco 910; Rupert's 766; Midway 760; Sturtevant 741 (heavy);
  Fenix 691 (growing); Kiker's 656; Genesis 237; Pull-N-Save 94 (paused);
  Chuck & Eddie's 64; Robertson's 18; Army's 14.

`vehicle_extras.json` is 23.3 MB (gzip 4.2 MB). Most of the growth since
round 4 is another session's `body` column (e39635cf).

**Yard pins** (c5fe7570, 01ab6c72; live from those scans):
- Re-pinned to the address on the yard's own site, each a Census exact
  match: Tear-A-Part SLC and Ogden, Utah PAP Ogden (all three were city
  centroids; Tear-A-Part Ogden stacked on UPAP Ogden), Rupert's (1489
  Richmond Hwy; the old pin was 16.7 km off, on the ZIP centroid of an
  address the site doesn't list), Ace, Sturtevant, 195 Used, AESOP, CP's,
  BYOT Baton Rouge, BYOT Bryan (9 km), Buddy's (3.6 km), Polk County
  (3.4 km), Chesterfield Southside (2.9 km), Kiker's (2.7 km).
- Nationwide: all 299 US pins are in their labelled state (Census reverse
  lookup); no two different chains' yards within 30 m; 85 homepage
  addresses from 61 sites agree within 2 km otherwise.
- Still on town/ZIP centroids (no geocoder resolves the house number):
  Kennewick, Hwy 82, Marion County, BYOT Waco, C&C.
- Test: `test_yard_coords.py`.

## 2026-11-09 photo completeness audit (round 4): yards' public sites

Owner: "Can we ensure we get every photo if there is one on the yard's
website?" Base: 147,254 of 338,900 cars (43.5%). This round looked at what
each site SHOWS, not only our feeds. Same rules: no bypasses, robots/terms,
URLs only, per-source kill switch; Pull-N-Save checks stay paused.

| Source | Lot cars | Photo on the site? Where | URL | Extra requests per scan | Verdict |
|---|---|---|---|---|---|
| Pull-A-Part | 42,699 | Yes: the inventory results call `imageservice.pullapart.com/img/retrieveimage/` per car → `papimages.blob.core.windows.net/carinventory/...png` (their Azure) | Stable; path holds an upload timestamp, so not derivable | ≤300 lookups (1 per NEW car, cached forever; newest first, 10 s; no robots on that host), in a thread beside the independents | **Captured** (`pap`, onCards false: 640×640 PNG ~700 KB, octet-stream). Backlog clears gradually (~1,800/day) |
| Ario tenants (EZ Pull N Pay, Foss, Paul's, UAPI, RG, Ryan's, Youngstown, Auto Parts U Pull, … ~45k) | ~45,000 | Per tenant: list `image_url` (already fetched). 40-car samples: Ryan's 40/40, Paul's 31/39, Foss 15/40, Auto Parts U Pull 8/37 (Copart auction photos), EZ / UAPI / RG / Youngstown 0/40 | Stable | 0 | **Captured** where on Ario's YMS storage (path = the yard's slug; `ario_<chain>`, onCards false, 1280×720 ~270 KB) or Paul's CDN (`paulsautoyard`, ~115 KB). **Copart photos skipped** (another company's). Tenants with empty `image_url` show none on their site |
| U-Pick-It AZ, U-Pull-It IA/NE, Robertson's, Genesis, Chuck & Eddie's, Rupert's (yardconnect / YardSmart) | ~9,000 | Yes: row thumbnail = YardSmart "representation" (resize 325×600, ~30 KB) | Rupert's / Chuck & Eddie's mostly never expire; the rest expire **10.0 h** after the page is served (measured 2026-11-09) | 0 (same page) | **Captured** (`ys_<site>`), republished every 4-hourly scan; a code with <6 h left is not written |
| VinPlus tenants (Go Pull-It, San Antonio PnP, Chesterfield, Pickers, 195, Bessler's, Joliet, US Auto Supply, Prestige, Pick Ur Part, RTP, Pipes, Raceway, Bluegrass; ~22k) | ~22,000 | Yes, but only YardSmart full-size **blobs**: 4032×3024 camera originals, ~4.2 MB, expiring ~10 h | Expiring | 0 | **Off**: too heavy for a phone (same reason as Sturtevant); no resized variant is offered |
| Fenix U-Pull | 5,752 | List shows the theme placeholder; each car's page `/inventory/{stock}/` shows photos at `/wp-content/uploads/{yyyy}/{mm}/{stock}_1.jpg` | Stable | ≤150 HEADs (1 per NEW car, cached; set-out month then next month; 10 s) | **Captured** (`fenix`, onCards false, 900×1200 ~75–230 KB). Sample: 8/10 at the set-out month |
| Pull-N-Save | 11,500 | Yes (own app host) | Stable | 0 while paused | **Paused** (owner): only already-verified photos publish |
| Harry's | 4,294 | No per-car image on the list pages (checked 3 pages via the existing fetch) | — | — | None on site |
| Jalopy Jungle (x5), Buddy's, Marion County, 662, Polk County, U-Pull-It TN, Trusty, M&M, CP's (CRUSH table sites) | ~17,000 | No image column, no per-car page | — | — | None on site |
| St. Cloud | 262 | Photo column exists; 10/10 sampled rows "No photo" | — | — | Not captured yet; re-check if photos appear |
| Sturtevant | 741 | Yes (own) | Stable | 0 | Off: 4032×3024 ~3.8 MB originals |
| iPull-uPull (+ Canada CSV), Budget, Cagle's, Indy, Bevell's, OKC, U-Pull and Save (JSON has no image field), Parts Galore, C&C, Hwy 82, Sunshine, Barry's, Route 34, Utah PAP (XML), Tear-A-Part | ~35,000 | No per-car image on list pages or in the data; no per-car pages found | — | — | None on site |
| Ace | 2,557 | Not checkable from CI (Cloudflare blocks datacenter IPs) | — | — | Unknown |
| Army's | 238 | Full-size blobs, expiring | — | — | Off |

**Result:** commits 3a16d2b9 and 63236fe7; scan 42540250682, published
2026-11-09T02:41Z, ran ~78 min. All 25 `scraper/test_*.py` pass;
`test_photo_round4.py` is new, and all 47 published patterns are checked
in Node. Cars with a photo rose from 147,254 (43.5%) to **162,807 of
338,652 (48.1%)**.

New this scan:
- Ario 9,427 (YMS storage) + Paul's 1,505.
- YardSmart thumbnails 4,296.
- Pull-A-Part 290 (backlog 42,399).
- Fenix 36 (backlog 5,602; the newest cars mostly have no photo yet, and
  "none" is re-asked after 3 days).

Unchanged: LKQ 66,498, Pick-n-Pull 47,390, Wrench-A-Part 9,647, BYOT 5,318,
Pick-A-Part VA 4,919, Wilbert's 4,384, Nevada PAP 2,529, U-Pull-It WA 1,848,
Weller 1,372, AESOP 928, Pasco 910, Midway 760, Kiker's 656, Pull-N-Save 94
(paused).

**Size:** `vehicle_extras.json` 17.75 → 18.90 MB (gzip 3.69 → 3.97 MB). The
yardconnect codes change every scan, since the signed ids are re-issued.

**Still growing:** the Pull-A-Part and Fenix backlogs (300 and 150 lookups
per scan).

**Sites with truly no per-car photos:** Harry's; Jalopy Jungle; the
CRUSH-table sites (Buddy's, Marion County, 662, Polk County, U-Pull-It TN,
Trusty, M&M, CP's); iPull-uPull (+ Canada); Budget; Cagle's; Indy; Bevell's;
OKC; U-Pull and Save; Parts Galore; C&C; Hwy 82; Sunshine; Barry's;
Route 34; Utah PAP; Tear-A-Part; and the Ario tenants with empty
`image_url` (EZ Pull N Pay, UAPI, RG, Youngstown, others).

**Photos exist but deliberately not shown:** VinPlus (~22k) and Sturtevant
(4 MB originals only), Army's (expiring originals), Auto Parts U Pull
(Copart's photos), Pull-N-Save (checks paused).

**Unknown:** Ace (blocked in CI); St. Cloud (column exists, no photos seen).

## 2026-11-08 daily ops email: frozen and missing yards

0. **Utah Pic-A-Part - Orem (Premium)** (owner asked "is this right?"):
   **correct, source-side.** utpap.com's own `invupdPremiumOrem.html` still
   filters `VEHICLE_ROW` 900–925 (Ogden 294–300), which matches
   `UTPAP_PREMIUM_ROW_RANGE`.
   - `1065_inventory.xml` (2026-11-08) has 86 cars in 900–925, newest
     YARD_DATE 2026-07-05.
   - No other row is ≥ 600, and no REFERENCE says PREMIUM. Regular Orem has
     661 cars, newest 11-03.
   - The yard has added no premium cars since July; the warning stands, and
     there is no code change.

1. **Wrench-A-Part:** the source is frozen for **Holland only**. WAP's own
   API returns the same 1,113 Holland cars, newest set-out 2026-10-09, so we
   are not re-serving a stale copy.
   - The other six WAP yards fetch live (11,279 cars). Their newest set-outs
     are 11-06; their last change was late 11-06 to 11-07 UTC (weekend since).
   - The email's chain line ("5 of 5 since 10-22") counts every yard
     unchanged for 6+ scans and prints the OLDEST lastChangedAt, here
     Holland's. That's an `ops_monitor.js` wording issue (hub's file); not
     changed here.
2. **Pull-A-Part and BYOT:** the weekend, not our side. Both fetch live
   (PAP 42,683 cars from 35 yards; BYOT 5,318). Newest set-outs are 11-05 to
   11-07, and nothing new since Friday. No stale-keep involved.
3. **Midway Muncie:** the source has been frozen since 10-23 at both
   Midway yards (Muncie 419 cars, Liberty 344, newest set date 10-23). That
   explains Liberty's "identical for 59 scans".
   - On 11-08 the Muncie page timed out once at 60 s; it loads in ~5 s
     otherwise. Stale-keep had already passed its 30-scan cap (the yard was
     unchanged), so it published 0 and Muncie dropped out.
   - **Fix:** `_iis_upull_get` retries a read timeout once, after 30 s, with
     a 120 s timeout. Same request; other errors are not retried. Test:
     `test_iis_timeout_retry.py`.
   - Midway's frozen index is the yard's issue; noted for outreach if it
     stays frozen.
   - **Verified:** scan 42499474067 (includes a631d750, published
     2026-11-08T17:31Z): Muncie 419 cars again, Liberty 344.

## 2026-11-07 Pull-N-Save make/model accuracy fix (hub-approved)

**Problem** (data-quality session): Pull-N-Save cars contradicted their
VINs. VIN JTEBU5JR0D5116438 (2013 Toyota 4Runner) was published as Audi
"A3", and 59 cars disagreed across families (e.g. Acura "MDX" =
Dodge Grand Caravan, VINs 2D4RN5D18AR323652 and 2C4RDGCG1CR241704).

**Cause** (checked with one Audi query, the same request the scan makes):
it is not query bleed or a parse shift. Pull-N-Save's own rows contradict
their VINs:
- "2013 AUDI A3" carries the 4Runner VIN.
- "1985 AUDI 4000" carries a 1985 Chrysler VIN.
- "2000 AUDI A6" carries a 2000 Lexus RX VIN.

Each VIN's model year matches the row's year, so the yard's model pick is
what's wrong and the VIN is right. The adapter also stamped the queried make
on every row. Rows were already one per stock number (id `pns-{stock}`, first
wins); a test now covers that.

**Fix** (3edce5bc, `pns_resolve_make_model`, test `test_pns_make_model.py`):
1. If a confident cached vPIC decode's make differs from the row's, the
   car takes the decoded make and concrete model (`vin`). If the make agrees,
   the row's own model text stays (`vin_agrees`).
2. With no confident decode, the car keeps its own model text (with the
   query-make prefix stripped). The make is the one make owning that model
   (≥10 cars in the previous `models.json`) (`model`).
3. Otherwise the car keeps the queried make and is flagged not-pickable
   (`_noPickAdapter` → `noPick`) (`nopick`).

Same requests and pacing; the photo checker stays paused. A car first seen
with a new VIN gets rule 2 or 3 and is corrected on the next scan, once its
VIN is decoded and cached. The scan log prints
`[Pull-N-Save make/model] {rule: count}`.

On the Audi sample, 4 of 69 rows were corrected from the VIN: 4Runner, Dodge
Ram, Chrysler Fifth Avenue, Ford Escape.

**Verified:** scan 42328162999 on 3edce5bc published 2026-11-07T03:23Z.
- JTEBU5JR0D5116438 → Toyota 4Runner (Phoenix North).
- 2D4RN5D18AR323652 → Dodge Grand Caravan (Phoenix South).
- 2C4RDGCG1CR241704 → Dodge Grand Caravan (Gilbert).

Of 10,822 Pull-N-Save cars with a cached decode, 142 show a make different
from the decoded one:
- 139 are within one family: Chrysler/Dodge 89, Scion/Toyota 50.
- 3 cross families: Alfa Romeo/BMW, Cadillac/McCullough, Hyundai/Peterbilt.
  Their decodes name implausible makes (likely VIN typos at the yard), so
  the decode isn't trusted there.

Before the fix, 59 cross-family contradictions.

## 2026-11-06 vehicle photos, round 3 (more coverage)

Owner, via the hub: "can we get better photo coverage?" The rules are
unchanged.

**Published before this round** (scan 20:33Z): 125,672 of 334,524 cars.
**After round 3, expected** (each source fills on the next scans):
~155,400 cars (~46%). New sources:

- **Pull-N-Save, ~9,000 cars:** fills over ~10 days at 150 checks per scan.
- **Pick-A-Part VA, ~5,000 cars:** ~67% of cards.
- **BYOT, ~5,275 cars.**
- **Wilbert's, ~4,400 cars.** Grows as cached cars are re-read.
- **Nevada Pic-A-Part, ~2,555 cars.**
- **U-Pull-It WA, ~1,800 cars.**
- **AESOP, ~930 cars.**
- **Midway, ~760 cars.**

Commit 3b1e2379. All 22 `scraper/test_*.py` pass, including the new
`test_photo_capture.py`.

`vehicle_extras.json`, simulated on today's file: 16.80 MB grows by about
0.6 MB (+~4%). `docs/data/wilberts_cache.json` gains a `photo` field per car
(~+0.3 MB).

### New sources (checks done for each one)

Every source passes the same checks: a plain GET with and without a
yardscout.io Referer returns 200. A real Chromium page on a yardscout.io
origin renders it (`naturalWidth` > 0). The URL comes from the data the scan
already fetches. WebKit was not tested.

| Source (key) | Host | Image | Notes |
|---|---|---|---|
| Pull-N-Save (`pns`) | app.pullnsaveapp.com (own) | 200×200 PNG ~100 KB | See the next subsection |
| Pick-A-Part VA, U-Pull-It WA, AESOP, Midway (`papva`, `upullitwa`, `aesop`, `midwayupull`) | da8h1v3w8q6n5.cloudfront.net | 800×600 JPEG ~400 KB, the only size | URG (United Recyclers Group) hosts the yard's inventory plugin and its photos. One source per URG image folder (tt87/uu81, jj65, oo95, mo06) so each gets its own credit. A folder no source owns is dropped (fails closed). Cards showing the yard's logo placeholder get no code |
| BYOT (`byot`) | storage.googleapis.com/byotautoparts.appspot.com | 540×720 JPEG ~450–570 KB, the only size | 1,225/1,225 in the recent-arrivals sample |
| Wilbert's (`wilberts`) | buyingtoolrg.blob.core.windows.net | 652×489 JPEG ~60 KB | Served as `application/octet-stream` without `nosniff`; Chromium renders it. 315/316 in sample |
| Nevada Pic-A-Part (`nvpap`) | www.nvpap.com (own) | 200×150 JPEG ~6 KB | Only the preview URL the page gives. A bigger `/photos/` file exists, but nothing in the data names it, so it isn't used |
| Sturtevant (`sturtevant`) | inventory.sturtevantauto.com (own) | **4032×3024 ~3.8 MB** | Captured but **OFF**: too heavy for a phone card |

**Data cost:** BYOT and the four URG yards serve only ~400–570 KB files,
heavy for a list on cellular. If design wants, these could show on the car
screen only. Each source is separate, so that is a per-source display
choice.

### Pull-N-Save placeholder (solved, fails closed)

**PAUSED 2026-11-07 (hub, for the owner).** `PNS_PHOTO_CHECKS_PAUSED = True`
in `junkyard_scraper.py`, so the checker makes no image requests at all.
Reason: U-Pull-R's CTO, whose company appears to run the same
gm_vehicle_search platform, told the owner that scanners pulling many images
are why they added their check, and an official API is expected.

Already-verified `photo` results still publish, since that only references
the yard's URL. One scan ran with the checker on before the pause: run
42308781489, started 2026-11-06 22:59Z on 4e6fbe76. It makes at most 150
image requests at 10 s, newest cars first; it was not cancelled, since by
the time of the pause it had most likely finished them. Before that the
only checks were 18 manual samples on 2026-11-06. Every later scan makes
none. Un-pause by
setting the flag to `False`, only when the owner says so (or switch to the
official API).


- **The problem:** every row links
  `…/StockId/{STK}-{n}/OrderId/1`, and a car without a photo gets the same
  3,474 B "no image" PNG.
- **Why not HEAD or Range:** HEAD returns 405 and Range is ignored.
- **The check:** a streamed GET, closed after the headers.
  - Over 8 KB and `image/*` → `photo`.
  - ≤ 8 KB → read and SHA-256'd. The known placeholder → `none`, and so is
    any other small image (logged).
  - Anything else → unknown, retried on the next scan.
- **Storage:** results go in the history DB (`pns_photo_checks`, which
  persists through the Actions cache). A `photo` result is never downgraded.
  `none` is re-checked once after 3 days.
- **Politeness:** 10 s between requests (`pullnsave.com` robots.txt asks
  Crawl-delay 10; the image host has no robots.txt). At most
  `PNS_PHOTO_CHECK_MAX` = 150 checks per scan, newest set-outs first, which
  adds ~25 min to the Pull-N-Save thread. Honest YardScout UA. Stops after
  5 consecutive errors.
- **Sample:** 15/15 random cars had a real photo, so coverage should
  approach 100% once the backlog clears (~9,000 / 150 per scan ≈ 60 scans ≈
  10 days).
- **If the cache is lost:** checks simply start over at the same pace.

### Biggest chains still without photos, and why

| Chain | Lot cars | Why no photo |
|---|---|---|
| Pull-A-Part | 42,527 | Source has none (`Vehicle/Search` has no image field) |
| EZ Pull N Pay, Foss, Paul's, UAPI, RG, Auto Parts U Pull, Youngstown, Ryan's and the other Ario tenants (~35k) | | Ario search has no per-car photo (only a "coming soon" placeholder and logos) |
| Go Pull-It, San Antonio PnP, Chesterfield, Pickers, 195, Bessler's, Joliet, US Auto Supply, Prestige, Pick Ur Part, RTP, Pipes (VinPlus, ~22k) | | YardSmart signed blob URLs that expire (~12 h). Off, as with Army's |
| Pick-A-Part Jalopy Jungle | 6,466 | Source has none (results table has no image) |
| Fenix U-Pull | 5,758 | Source has the theme placeholder only |
| U-Pull-It Auto Parts TN, Buddy's, Marion County, 662, Polk County, Trusty, M&M, CP's (CRUSH table sites) | | Source has none (no image column) |
| iPull-uPull (+ Canada CSV) | 5,277 | None found in the data |
| Harry's | 4,298 | Not probed (Sucuri; the existing solver is left as is, no new probing) |
| U-Pull-It IA/NE, U-Pick-It AZ, Robertson's, Genesis (yardconnect) | | YardSmart representation URLs with an expiry. Off |
| Rupert's (819), Chuck & Eddie's (868) | | yardconnect, but **mostly non-expiring** YardSmart URLs (`exp: null`). Candidate for a later round: needs per-URL exp filtering in the yardconnect parser |
| Ace Pick-A-Part | 2,572 | Not probed (Cloudflare blocks CI) |
| Budget, Cagle's, Indy, Bevell's, OKC, U-Pull and Save, Parts Galore, C&C, Barry's, Hwy 82, Sunshine, Tear-A-Part, Utah PAP | | None in the data we fetch |
| Sturtevant | 711 | Captured, OFF (3.8 MB originals) |
| St. Cloud | — | Undetermined (sampled pages had no rows) |

## 2026-11-06 vehicle photos: coverage, capture, native fit

**Status: done.** Study, capture, remote kill switch and design hand-off.
Basis, from `ops/hub.md`:
- 2026-11-06 ~18:30 UTC: chain-hosted photos, own URL, credit, kill switch.
- ~18:40 UTC owner exception, verbatim: "its fine to put pick-n-pull photos
  even with the water mark. I'll take it down if they request it but it
  attracts customers to them". Pick-n-Pull's API photo URLs (Row52 CDN) are
  now captured under their own switch. Nothing else from Row52.

Owner priority (via hub): "low risk but the best UX. No lawsuits."

### Coverage (scan of 2026-11-06 16:51Z: 334,499 lot cars)

Lot counts come from `inventory_live.json`. Photo counts come from the
`vehicle_extras.json` photo column, plus one sample request per source for
chains not captured today. No crawling beyond what `scan.yml` already
fetches.

| Chain | Lot cars | With photo URL | Host | https | Whose host | Captured before today | Sample (≤3 imgs, plain GET; with and without a yardscout.io Referer) | Stable across scans | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| LKQ Pick Your Part | 72,188 | 66,041 (91%) | cdn.pypapps.com | yes | LKQ's own CDN (PYP watermark) | yes, `p<id>` | 3/3 200, image/webp, 640×427, 17–40 KB, no referer check, no CORP, max-age 7 d | 65,075/65,075 identical over 16 h | **pass** |
| Wrench-A-Part | 11,274 (`wap-*`) | 9,612 (85%) | storage.googleapis.com/wrench-car-photos | yes | WAP's own GCS bucket | **no, added today** (`w` code) | thumb 240×320 JPEG ~15 KB; old ".png" shape is served as a 320×240–392×294 JPEG, 40–70 KB; full 1536×2048 ~450 KB; 200 both ways; max-age 1 h | path carries an upload timestamp; first capture, so not yet compared across scans | **pass** |
| Weller Self Serve | 1,380 | 1,373 | ik.imagekit.io/rm8xun1iy5t | yes | Weller's own ImageKit account (a CDN vendor, not a competitor) | yes, full URL | 3/3 200 JPEG 960×1280, 68–136 KB, max-age 1 y | 1,363/1,363 | **pass** |
| Pasco EZ Pull It | 901 | 901 | cdn.shopify.com | yes | the yard's own Shopify store files | yes, full URL | 3/3 200 JPEG 400×533 / 400×300, 20–50 KB | 901/901 | **pass** |
| Kiker's U-Pull-It | 656 | 656 | www.kikersupullit.com | yes | own site | yes, full URL | 3/3 200 JPEG 1600×1200, **320–420 KB**, immutable | 653/653 | **pass**, but heavy (see data cost) |
| Army's Auto Wrecking | 238 | 14 | api.yardsmartapp.com | yes | YardSmart (platform vendor) | yes, full URL | 3/3 **404**: signed blob URLs whose token expires within hours | 0/14 | **fail**, do not enable |
| Pull-N-Save | 9,008 | every row (658/658 in a Honda sample) | app.pullnsaveapp.com | yes | own app domain | no | URL is built from the stock #. A real photo is a 200×200 PNG of ~100 KB; a car without one gets a 3,474 B "no image" PNG at the same kind of URL | n/a | **fail**: the feed can't tell real photos from placeholders without fetching every one |
| Pick-n-Pull | 47,440 | ~47,150 (99.4%: 4,754 of 4,782 in a national Honda sample) | cdn.row52.com (Azure blob) | yes | **Row52, PnP's photo partner and a competitor**; owner exception 2026-11-06 | **added today** (`n` + 32 hex, from the API's `imageName`) | all 200 with and without a yardscout.io Referer; `access-control-allow-origin: *`; no content-type header but no `nosniff` either, so `<img>` sniffs it (real JPEG); imageName 600×400 ~41–47 KB with the Row52 watermark intact; max-age 600 | blob GUID with last-modified = upload time; not yet compared across scans | **pass** (owner exception) |
| Pull-A-Part | 42,385 | 0 | — | — | — | — | `Vehicle/Search` has no image field | — | none |
| Fenix U-Pull | 5,758 | 0 | — | — | — | — | page 1: all 50 rows show the theme's `placeholder-150x100.jpg` | — | none |
| yardconnect-pro tenants (U-Pick-It AZ 3,098; Chuck & Eddie's, Genesis, Robertson's, Barry's, Hwy 82, Route 34, Sunshine) | — | thumbnails in table | api.yardsmartapp.com | — | YardSmart | no | **not sampled**; same signed-blob backend as Army's, so expect the same expiry | — | not pursued |
| Ario tenants, CRUSH (Sturtevant, St. Cloud), Ace | — | image column/field noted in code | — | — | — | no | **not sampled** (Ario is rate-limited; Ace is Cloudflare-blocked in CI) | — | open |
| All other chains | — | not checked: their fetchers note no image field | | | | | | | open |

**Total that passes: ~125,700 of 334,499 lot cars (~37.6%).** LKQ 66,041,
Pick-n-Pull ~47,150, Wrench-A-Part 9,612, Weller 1,373, Pasco 901,
Kiker's 656.

LKQ crop: the original is 1280×720 with the PYP watermark bottom-right. The
old card URL used `mode=crop` to 640×427, which trims the sides and can
clip the mark. The card now uses `mode=max` (640×360, whole image), and the
large form is the original file. Pick-n-Pull's 600×400 image already shows
its full Row52 watermark.

### Capture (on main, data only)

Commits: 9343692d (Wrench-A-Part) and 3662bf2c (kill switch + Pick-n-Pull).
`fetch_wrenchapart_inventory` now stores `_photo` = `_wap_photo_code(item)`.
The code takes one of two forms:

- `w{yard}/{VIN}/{ms}.j` for the feed's `photoThumb`
  `…/v1%2F{yard}%2F{VIN}%2F{ms}-front_driver-thumb.jpg`
- `w{yard}/{VIN}/{ms}.p` for the older `photo` `…%2F{ms}.png`

Any other URL shape gets no code. Test: `scraper/test_wap_photo.py`.
`_pnp_ingest_group` stores `n<32 hex>` from the API's own `imageName`
(`_pnp_photo_code`). Test: `scraper/test_photo_sources.py`. All 21
`scraper/test_*.py` pass.

`vehicle_extras.json` size, simulated on today's data: 14,898,768 B before.
After WAP it is 15,246,089 B (+2.3%). After WAP + PnP + photoSources it is
16,807,722 B (+12.8%); gzip goes 2.03 → 3.03 MB, because GUIDs don't
compress. It is still lazy and off the critical path. The `inv/` shards carry
the same per-car codes for their own yards. It stays a
lazy shard. The app renders nothing for `w` codes until a `PHOTO_SOURCES`
entry exists and is enabled. Army's capture is left as is: its URLs are dead
on arrival, and `photoInfo` must never render them (see the hand-off).

### Remote kill switch (`scraper/photo_sources.json`)

Each source has `enabled`, `label`, `host`, and `patterns`: anchored regexes
valid in both Python and JS, with `card`/`large` URL templates using `{1}`…
At write time (`_write_extras_and_shards`, after stale-keep) the scraper
blanks every photo code that no enabled pattern matches. It publishes the
enabled sources as `photoSources` in `vehicle_extras.json` and in
`data/inv/manifest.json`. The app renders only through that published map,
so a source missing from it means no photo, even if a stale code survives
somewhere. Missing or unreadable file means no sources: it fails closed.
`armys` is listed but off. Pull-N-Save has no entry and no capture.

### Photo takedown

1. In `scraper/photo_sources.json`, set the chain's `"enabled": false`
   (do not delete the entry). Commit to main: `photos: takedown <chain>
   (<who asked, date>)`.
2. Dispatch a scan:
   `gh api -X POST repos/benvuolo/yardscout/actions/workflows/scan.yml/dispatches --input body.json`
   with `{"ref":"main"}`. Takes the usual scan time.
3. The scan commit drops that chain from `photoSources` and blanks its codes
   in `vehicle_extras.json` and `inv/` shards. Web and every installed native
   version stop showing the photos on their next data fetch: the manifest is
   revalidated on each launch, and no app release is needed.
4. Check: `photoSources` in `docs/data/inv/manifest.json` on main lacks the
   chain, and `grep -c` of its code prefix/host in `vehicle_extras.json` is 0.
5. Reply to the requester (the terms page promises usually within 24 h) and
   log it under this section with the date.

Only the further photos of a car (the swipe, Pick Your Part, 2026-12-22):
delete the `more` lists in `scraper/photo_sources.json` (three of the four
`pyp` patterns have one), commit, and dispatch a scan as above. Every car is
back to its one photo; no release. To drop one kind (say the interiors),
delete that entry of each `more`.

### Native fit (iOS WKWebView / Android WebView, Capacitor 8)

- No CSP anywhere: no `<meta http-equiv>` in `docs/index.html`, none in
  `backend/site-proxy`, no `_headers`. Nothing blocks `img-src`.
- iOS: `Info.plist` has no `NSAppTransportSecurity`, so default ATS applies.
  All passing hosts are https on major CDNs. TLS couldn't be checked from here
  (the session proxy terminates TLS). The one small origin worth a device check
  is www.kikersupullit.com (needs TLS 1.2+ with forward secrecy).
- Android: no `networkSecurityConfig`, and cleartext is off by default. All
  passing hosts are https, so nothing changes.
- `capacitor.config.json` `server.allowNavigation` only governs navigation,
  not `<img>` subresources, so no change is needed.
- **No native project changes are needed.**
- The service worker skips cross-origin requests (`docs/sw.js:41`), so yard
  images are never cached or rehosted by us. The `jh-vNNN` name is unaffected
  unless the shell changes.
- Referer: WKWebView on `capacitor://localhost` sends none, and Android sends
  `https://localhost/`. Every host returned 200 with no Referer and with a
  cross-site Referer.
- Lazy loading: `loading="lazy"` works in WKWebView on iOS 15.4+ and in
  Android WebView (Chromium 77+). WebP (LKQ) works on iOS 14+.
- Decode size: cards should use the small form. A full 1536×2048 WAP shot
  decodes to ~12.6 MB RGBA; a Kiker's 1600×1200 to ~7.7 MB. Load the large
  form only on tap-to-enlarge, with `decoding="async"` and width/height set.
- Cellular cost per car screen (one photo): LKQ ~17–40 KB, WAP thumb ~15 KB
  (old shape 40–70 KB), Pasco 20–50 KB, Weller 68–136 KB, Kiker's 320–420 KB.
  A list screen of 20 LKQ cards is ~0.5–0.8 MB. Kiker's only offers the
  full-size file. Weller's ImageKit could serve a smaller size with `?tr=w-480`
  (not tested here).
- Privacy note for the owner: a hotlinked image sends the viewer's IP and UA
  to the yard's host. The privacy policy / App Privacy answers should say
  that images load from yards' servers. No tracking is involved.

### Hand-off to design (sent 2026-11-06 to session_016ZzJfKjBN7He2RMxFV9A8z)

Superseded by a second message (also 2026-11-06). The app now renders from the
published `photoSources` (no hard-coded hosts), uses object-fit: contain
(never crop a watermark), and adds a viewer credit, a "View on <yard>" link
and a "Photo owner? Request removal" mailto. Pick-n-Pull is added; sw must be
jh-v150+. The first message is kept below for the record.

> Photos, from the yards workstream (owner decision: ops/hub.md 2026-11-06
> ~18:30). `docs/app.js` `PHOTO_SOURCES` / `photoInfo` on
> design/pull-sheet:
> 1. `pyp`: keep the entry and set `enabled: true`. Code `p<id>`, label
>    "Photo: LKQ Pick Your Part", URL as now (640×427 webp).
> 2. Add `wap`: label "Photo: Wrench-A-Part". Code `w{yard}/{VIN}/{ms}.j|.p`.
>    `const [y,vin,ms]=code.slice(1,-2).split('/'), b='https://storage.googleapis.com/wrench-car-photos/v1%2F'+y+'%2F'+vin+'%2F'+ms;`
>    For `.j`, card = `b+'-front_driver-thumb.jpg'` and large = `b+'-front_driver.jpg'`.
>    For `.p`, card = large = `b+'.png'`.
> 3. Full-URL codes (start with `https://`): pick the source by exact host,
>    and render only these hosts:
>    `www.kikersupullit.com` → "Photo: Kiker's U-Pull-It";
>    `ik.imagekit.io` with path prefix `/rm8xun1iy5t/` → "Photo: Weller Self Serve";
>    `cdn.shopify.com` with path prefix `/s/files/1/0731/9250/5650/` → "Photo: Pasco EZ Pull It".
>    Never render `api.yardsmartapp.com` (Army's signed URLs expire, 404),
>    `cdn.row52.com`, or `r…` codes. Unknown hosts → null.
> 4. Each source keeps its own `enabled` kill switch, and `photoInfo` returns
>    null when it is off.
> Display: photo on the car card and the car screen. `loading="lazy"`,
> `decoding="async"`, inside a fixed aspect-ratio box (4:3 is fine; object-fit:
> cover) so nothing shifts. A clean CSS placeholder sits under it; `onerror`
> hides the img, so no broken-image icon ever shows. The credit line
> "Photo: <yard>" sits under the image. Tap opens the large form. The photo
> must not affect the no-truncation check (the box takes its own row/column;
> titles and part names keep their width). Kiker's files are 320–420 KB:
> fine on the car screen, and acceptable on cards with lazy load.
> No native config changes are needed (no CSP/ATS/Android rules block these
> https hosts). Details: ops/yards.md "2026-11-06 vehicle photos".

## Next

1. When a reply arrives: build the adapter from whatever feed they offer,
   add a `test_<yard>.py`, register in `INDEPENDENT_FETCHERS`, add the pin
   and site link.
2. Re-check Harold's Ario feed for fresh set-outs (one `_ario_live_post` call).
3. After each monthly sweep: review tiers A–B in `coverage_sweep.md`, verify
   each has self-service inventory online before adding.
4. Chains frozen for 6+ scans show in the daily email as `chain-frozen:<chain>` (a chain under 10 yards after two full business days without
   a change, since 2026-12-30).
6. From the 2026-11-17 pass: re-check Pull N' Go (503) once; add Andersen Self-Service when its set dates move past 2026-08-22; build Davie after a person has looked at its pages; finish Express Pull-N-Save, Carolina Pick N Pull and Kenny U-Pull only on a yes from the yard; the Ario question is the owner's.
5. Photos: Rupert's and Chuck & Eddie's non-expiring YardSmart URLs (yardconnect parser, per-URL exp check). Pull-N-Save checker is PAUSED (2026-11-07); watch the backlog in the scan log only once un-paused ("[Pull-N-Save photos] … still unchecked"). After the next scan, confirm `photoSources` in `inv/manifest.json` and real PnP/WAP code counts; compare PnP/WAP URLs across scans. Sample the Ario, CRUSH and remaining chains, and re-check WAP URL stability after a few scans.

## 2026-11-14 request for a yard already tracked (Kennewick)

A coverage request on 2026-11-12 asked for "U-Pull-It", "Kennewick, WA". It
has been tracked since 2026-10-28 (`upullitwa`: Kennewick, Pasco, Yakima).
Cause: the Yards tab shows only yards inside the chosen distance. The request
form now looks the name and city up in the whole yard table and says "We
already track ..." before sending (`coveredYardMatches` in the app script, sw
`jh-v197`); a second tap still sends. Hub drafted a reply to the requester.

## 2026-11-16 photos: more of them in the list (owner: "the more photos the better")

Count, scan 2026-11-16 05:14Z, 337,311 cars:

| | Cars | Share |
|---|---|---|
| Photo shows in the list | 159,438 | 47.3% |
| Photo only on the car screen (file too big for the list) | 32,833 | 9.7% |
| Tap to load (4 MB originals, Sturtevant) | 765 | 0.2% |
| No photo | 144,275 | 42.8% |

Where "no photo" sits: Pull-A-Part 28,386 (28,225 never looked up yet; the
photos exist), Pull-N-Save 11,097 (checks paused 2026-11-07, see below),
LKQ 5,706 (no photo id in the feed for those cars; not checked further),
and about 99,000 that are either at yards whose sites show no per-car photo
(round 4 and 5 lists above) or are cars a yard has not photographed (for
example Paul's 3,600 of 5,100, Foss 3,360 of 5,400, U-Pull-It Auto Parts
3,444 of 5,328, Pick-A-Part VA 2,454 of 7,557, EZ Pull N Pay 2,070 of 7,148,
iPull-uPull 2,029 of 5,342).

Changed by the hub (dc37bbab; live from the scan dispatched 07:46 UTC):
- **On list cards now:** `pap`, `byot`, `papva`, `upullitwa`, `aesop`,
  `midwayupull`. Their images are at most ~800 px (640x640, 540x720,
  800x600) and 400 to 700 KB. Cards load photos lazily over the drawing, so
  a slow connection shows the drawing first. About 28,400 more cars with a
  photo in the list at today's counts (47.3% to about 55.7%), more as the
  Pull-A-Part backlog clears. This replaces the 2026-11-09 line of "300 KB
  and under"; the new line is in `scraper/photo_sources.json` `_doc`.
- **Still car screen only:** `kikers` (1600x1200), `ipull` (1920x1440),
  `usautosupply` (2048x1536): too many pixels for a list on a phone.
- **Pull-A-Part lookups:** 500 a scan at 6 s (was 300 at 10 s): 3,000 a day
  in the same 50 minutes. Newest cars first, so new arrivals were already
  covered within a scan or two; this drains the older backlog faster.

Not changed, and why:
- **Pull-N-Save (11,097 cars, 200x200 PNG ~100 KB, would suit the list):**
  stays paused. The platform's operator told the owner that scanners pulling
  images are why it added its check; a 202 challenge page appeared once on
  2026-11-09. Un-pause only on the owner's word or through the official API
  the operator mentioned.
- **A resizing service or our own thumbnails** would make every photo about
  25 KB and let `ipull`, `usautosupply`, `kikers` and the 4 MB originals
  show in the list. It breaks the owner's 2026-11-06 rule ("loaded from the
  yard's own URL ... no rehosting or proxying"), so it is the owner's
  decision. Asked 2026-11-16.

Check after the scan: recount with the same script
(`photosrc.py` logic: match each extras photo code against the manifest's
`photoSources`, split by `onCards` and `heavy`), and look at one
Pull-A-Part and one BYOT card on the live site.

## 2026-11-16 resized photos for big files (owner: "Do it")

**Owner decision.** Asked whether a free image-resizing service may shrink
big photo files (it changes the 2026-11-06 rule "loaded from the yard's own
URL ... no rehosting or proxying"), the owner answered "Do it". Scope as
asked: big files only.

**Service: wsrv.nl** (images.weserv.nl). Terms read on 2026-11-16 from its
own FAQ and privacy policy: free for anyone; "Using the free service
provided on wsrv.nl in your products is also permitted", support is best
effort, no uptime promise; logs (IP, browser, URL, time) kept 7 days;
servers in Finland and Germany behind Cloudflare; 2,500 uncached images per
10 minutes per visitor IP, then that IP is blocked for an hour; it refuses
some origin domains (OpenDNS tagging).

**Measured on real photos (hub, 2026-11-16, two per source):**

| Source | Yard's file | Resized (640x480 box, webp q75) |
|---|---|---|
| pap | 786 KB, 767 KB (640x640 PNG) | 44 KB, 41 KB (480x480) |
| byot | 676 KB, 460 KB | 17 KB, 12 KB (360x480) |
| ipull | 470 KB | 43 KB |
| usautosupply | 273 KB, 269 KB | 38 KB, 42 KB |
| sturtevant | 5.5 MB, 3.4 MB | 66 KB, 27 KB (640x480) |
| papva, upullitwa, aesop, midwayupull (URG CloudFront) | 190 to 840 KB | **refused**: the host answers the service 403 |

One iPull sample was 404 at the yard itself (photo gone at the source).

**Built (5e2e5198, sw `jh-v199`):**
- `scraper/photo_sources.json`: `thumbHost` and per-pattern `thumb` on pap,
  byot, ipull, usautosupply, sturtevant; `thumbLarge` (1600x1200 box) on
  sturtevant. `published_photo_sources()` publishes them only for a host in
  `PHOTO_RESIZE_HOSTS` and only when the address asks for a file on the
  source's own host. `card` and `large` are unchanged, so app builds up to
  1.12.16 ignore the new fields and behave as before.
- App: lists use `thumb`; if it fails, a source whose own file may show in
  lists (pap, byot) falls back to that file, the others to the drawing. The
  car screen keeps the yard's own file. Sturtevant's 4 MB original is no
  longer tap-to-load in new code: the car screen and viewer show
  `thumbLarge`, and the original is never loaded on its own.
- `docs/privacy.html` names the service, what it receives, and the yards.
- Local look with the image hosts allowed: 12 Pull-A-Part and 12 BYOT cards
  all loaded from the service (480x480 and 360x480); 15 photos came to
  389 KB in total.

**Rule 2 note.** URG's CloudFront refusing the service is a refusal. Those
four sources get no thumb and nobody adds one by another route. The same
holds for any future source: add a thumb only after a direct test shows the
host serves the service.

**Off switch.** Delete the thumb fields (or `thumbHost`) for a source,
commit, dispatch `scan.yml`. A full takedown is still `enabled: false`.

**Live when:** the scan queued at 08:07 UTC (after the one already running)
publishes the fields; the website uses them from then, the apps from the
next release. Check: recount, and one page load of a Pull-A-Part card.

## 2026-11-16 10:45 UTC photos after both scans (check-in)

Scans 43826202703 (07:46 to 09:07) and 43828750168 (08:07 to 10:26) both
succeeded. Published data `scrapedAt` 2026-11-16T10:22:50Z, 337,647 cars.

| | This morning (05:14Z) | Now (10:22Z) |
|---|---|---|
| Photo in the list, website | 159,438 (47.3%) | 189,876 (56.2%) |
| Photo in the list, apps up to 1.12.16 | 159,438 (47.3%) | 184,717 (54.7%) |
| Car screen only | 32,833 (9.7%) | 0 |
| Tap to load | 765 (0.2%) | 0 |
| No photo | 144,275 (42.8%) | 147,771 (43.8%) |

- Of the list photos on the website, 25,905 come as small copies: pap
  15,465, byot 5,281, ipull 3,313, usautosupply 1,081, sturtevant 765.
- The manifest publishes `thumbHost` for exactly those five.
- "No photo" is higher at this hour because this scan published at 10:22,
  inside the hour before the YardSmart links expire (round 5 note above), so
  fewer of those are written. Compare like with like on a later scan.
- Pull-A-Part: "looked up 500 this scan"; 15,465 of 42,851 cars have a
  photo; 27,225 not yet looked up. No error lines.
- Live, one page load of yardscout.io near Atlanta (zip 30318), yard filter
  "Pull-A-Part - Atlanta South": the first six cards loaded from wsrv.nl,
  480x480, six photos 264 KB in total, nothing fetched from the yard's host.

## 2026-11-16 Pull-N-Save: the reader says who it is; photo note drafted

**Found while drafting the photo note (owner: "draft the Pull-N-Save
note").** The outreach emails of 2026-11-02 told five yards "our scanner
identifies itself as YardScout/1.12 (+https://yardscout.io)". Checked in the
scraper on 2026-11-16:

| Yard | What its inventory reader sent | Now |
|---|---|---|
| Pull-N-Save (8 yards) | generic browser name (`HEADERS`); only the photo checks sent the YardScout name | **YardScout name** (`PNS_HEADERS`, constant `YARDSCOUT_UA`) |
| Route 34 | YardScout name | unchanged, the email was right |
| Budget (2 yards) | generic browser name | **YardScout name** (`BUDGET_HEADERS`, inventory and price lists) |
| U-Pull-R (3 yards, blocked by its captcha, 0 cars) | generic browser name | **YardScout name** (`UPR_HEADERS`, inventory and price list) |
| Harry's (3 yards) | generic browser name, with the Sucuri solver (frozen by rule 2) | **YardScout name** (inventory and price list); the Sucuri step itself is untouched |

Owner, 2026-11-16, asked whether to switch the last three: "Yes switch all
three" (e46de036). One request to each with the new name, from this session:
Budget Winter Garden HTTP 200 with the page (100 KB), U-Pull-R `getMakes`
HTTP 200, Harry's page 1 HTTP 200 with the list (128 KB, no Sucuri page).
`scraper/test_pns_make_model.py` fails if any of the four readers goes back
to a browser name. Watch the first scan after the change for all four: a
yard that answers the name differently from GitHub's network has given its
answer (outreach, never another name). No correction has been sent to
Budget, U-Pull-R or Harry's for the 11-02 sentence; offered to the owner.

Pull-N-Save test, one request each, 11 s apart (their Crawl-delay is 10):
`getMakes` answered the YardScout name exactly as the browser name (HTTP
200, 3,024 bytes, the same 42 makes). `scraper/test_pns_make_model.py` now
fails if that reader stops sending the scanner's own name. Watch the first
scan after the change: Pull-N-Save should still read ~11,400 cars; a drop or
"re-serving last copy" means the yard treats the name differently from
GitHub's network, which is the yard's answer (outreach, never another name).

**Photo note.** Gmail draft to info@pullnsave.com, subject "May YardScout
show your car photos?" (thread `1a1e52cb8accbc08`; not sent, the owner
sends). It asks for an OK to show their photo beside each car (their URL,
credited, never copied), says what the check costs them (about 11,000 image
requests once, over about two weeks at one per 10 s, then new cars only),
that about 170 were tried on 11-06 before the pause, asks for an easier
signal (a field or feed), and corrects the 11-02 sentence about the name.
Photo checks stay paused (`PNS_PHOTO_CHECKS_PAUSED = True`) until they say
yes or the owner says to un-pause.

### First scan with the YardScout name: all four as before (2026-11-16)

Scan 43923253337 (dispatched by the hub 17:54 UTC on 4ba8328b, finished
19:13; 336,886 cars, 304 yards). From its log:

| Yard | This scan, YardScout name | Before |
|---|---|---|
| Pull-N-Save | 11,446 cars over 8 yards; make/model check `vin_agrees` 10,412; price list 809 parts; photo checks 0 (paused) | about 11,400 over 8 |
| Budget | 2,506 (Winter Garden 1,627, Bartow 879); price lists 1,322 parts over 2 yards | 1,627 and 879 |
| Harry's | 4,259 over 3 yards, read live (about 8 minutes of pages); price list 452 parts | 4,259 |
| U-Pull-R | captcha at the first search, 0 cars, "will drop out" as on every scan; price list 338 parts | the same |

No yard answered the name differently. Unrelated to the name and as before:
Budget Bartow has served the same 879 cars since 11-06, and Harry's three
lists have not changed since Saturday 11-14 07:42 UTC (their source, a
weekend). The four notes (Pull-N-Save photo note, U-Pull-R and Budget
corrections, Harry's form note) are true as written from this scan on; the
owner was told they can be sent.

## 2026-11-17 U-Pull-R reader is switched off

**Why.** Since about 2026-10-21 their vehicle search answers every client
with a captcha. Each scan still sent two requests (the makes list, then one
search that got `captcha_missing`) and published 0 cars. Their CTO wrote on
2026-11-06 that an official API is likely. The hub recommended stopping the
reader until it arrives and the owner said to do what the hub thinks right.

**What changed.** One switch in `scraper/junkyard_scraper.py`:
`UPULLR_READER_ENABLED = False` (above `UPR_AJAX`). While it is False:
- `fetch_upullr_inventory()` returns no cars before any request is built.
- `refresh_upullr_pricing_file()` sends nothing and keeps the published
  `docs/data/upullr_pricing.json` (338 parts, last refreshed 2026-11-16).
- `scraper/update_upullr_snapshot.sh` calls those two functions, so it also
  sends nothing (it exits with "only 0 vehicles").
- The scan log prints one line, "[U-Pull-R] reader is switched off", and the
  "returned 0 vehicles, adapter broken?" warning skips it.
- The three yards stay listed as missing in the daily email with a reason
  that starts "waiting on the yard" (so it is not counted as an open issue).

Nothing else in the repo names their host in code. The reader stays
registered in `INDEPENDENT_FETCHERS`, so switching on needs no re-wiring.

**Test.** `python3 scraper/test_upullr_switch.py` refuses and counts every
network call, checks both functions stay silent, checks that every function
naming their site tests the switch first, and **fails if the switch is True**.

**How to turn it on again.** Only when their API or feed arrives, or the
owner says so. Never to try the captcha again (rule 2).
1. If they give an API or a feed: write the reader for that (new URL, their
   key through GitHub secrets if there is one, the YardScout name), with an
   offline `scraper/test_upullr*.py` from a small saved sample. Keep the ids
   `upullr-{store}-{stock}` so history and saved watches line up.
2. Set `UPULLR_READER_ENABLED = True` and, in the same commit, change the
   first check in `scraper/test_upullr_switch.py` and say in the commit
   message who approved it.
3. Remove the three names from `KNOWN_MISSING_REASONS` once cars come back.
4. Watch the first scan: "[U-Pull-R] N vehicles across 3 yards", about 3,000.

## 2026-11-17 breadth pass (branch `yards/breadth-1117`; nothing on main)

Asked by the hub for the owner ("more breadth ... watertight"): add real
self-service yards with a public online inventory, biggest first, honestly;
switch off the U-Pull-R reader (section above). Every site was read under the
scanner's own name at 2 s or slower (10 s where robots.txt asks). No full
scan was run, no workflow dispatched, nothing sent to any yard.

### Added: 3 yards, about 1,700 cars seen

| Yard | Where | Cars | Reader | robots.txt and terms |
|---|---|---|---|---|
| Intermountain Auto iPull | Idaho Falls ID | 578 on the page (557 with a VIN; arrivals 2026-03-30 to 11-16; "Updated: 11/17/26") | `ifipull`: one GET, the CRUSH static-table reader. Stock-number ids | robots.txt disallows only /cgi-bin/ and /tmp/. No terms page on the site |
| S&S U-Pull-It | Lebanon MO | 573 in the 4 makes probed (Chevrolet 283, Ford 254, Toyota 30, Acura 6); the other 31 makes were not counted | `ssupullit`: the CRUSH MVC reader, 1 GET + 35 POSTs at 1 s. No VIN or stock number, so content-hash ids | no robots.txt (404). No terms page; "Yard Policies" is about returns |
| Standard Auto Wreckers UPIC | Scarborough (Toronto) ON | 524 in the sheet (517 with a valid VIN; dates 2026-09-03 to 11-13) | `standardupic`: the yard's page, then the Google Sheet that page names (the yard published it as CSV); 2 GETs. Stock-number ids | the site's robots.txt allows the page; docs.google.com allows /spreadsheet (Crawl-delay 1). The terms page is warranty terms only |

Notes on each:
- **Intermountain Auto iPull** is the yard the registry had as `blocked`: on
  2026-10-28 its host answered our scanner's name with HTTP 500. On 11-17 the
  same name gets the page. Nothing changed on our side. If the 500 returns,
  the yard drops out and that is its answer. It is named "Intermountain Auto
  iPull", not "iPull by Intermountain Auto", because the app's site-link list
  sends any name starting "ipull" to iPull-uPull (California). Price list
  parsed (557 parts; the DRINKS, ATV/MOWER and I-CARRY categories are left
  out).
- **S&S U-Pull-It**: the date the site calls ARRIVAL DATE is the date the ROW
  was set. In the probe every physical row had one date; 16 dates from
  2017-06-20 to 2026-08-28. So cars dated 2017 are rows still standing, and
  the dates are published as the yard gives them. Between batches (about every
  four months) the daily email's "no new arrivals in 30 days" line will name
  this yard; that is expected, not a fault. Price list parsed (537 parts).
- **Standard Auto Wreckers UPIC** is the first Ontario yard and the sixth
  Canadian one. Only the self-service ("UPIC") list is read; the site's
  full-service parts search is not. Its price list is also a published sheet,
  in Canadian dollars; not wired (owner decision, see the hub report).
- No photos for any of the three: none of them shows a per-car photo.
- Pins: Census exact address matches for the two US yards; OpenStreetMap
  house-level match for 1216 Sewells Road.

Requests added per scan: 1 + 36 + 2 = 39, on three hosts.

### Not added (9), and why

| Yard | Cars (claimed or seen) | Why not | Draft |
|---|---|---|---|
| Carolina Pick N Pull (NC/SC, 3 yards) | about 4,300 (October count) | Terms of Service forbid "any robot, spider or other similar automatic technology". The page itself now answers our scanner | 6 |
| Kenny U-Pull (QC/ON/NB/NS, about 25 yards) | not seen | Cloudflare block page (403) to our scanner | 7 |
| Express Pull-N-Save (TN, 3 yards) | not seen | Site notice forbids reproduction; its terms sit on a host that answered 403. Old unmerged reader on `yards/express-pull-n-save` | 8 |
| U Pull It Davie (FL) | "over 2,000" (their site, via a search result) | robots.txt turns away AI agents by name; this session is one, so only robots.txt was read | 9 |
| Ario yards (any new one) | n/a | Ario's robots.txt now disallows `/yard/` ("Paid Website Search / embed product"); see below | 10 |
| Pull N' Go (Bradenton FL) | not seen | 503 to both requests | 11 |
| Andersen Self-Service (Kearney NE) | 1,721 on the page | Feed frozen: nothing set after 2026-08-22 | 12 |
| U-Pull It Russellville (AR) | 532 on the page | Undated table whose newest model year is 2010; looks years old | none |
| Ewe Pullet (SD), sweep tier A | 0 | Still "No Results Found" | none |

Also checked and dropped: West Fargo Self Service (list still "under
construction"), Hanser's (Billings) and Brandywine (MD) (full-service parts
locators), Gary's U-Pull-It (now Fenix Binghamton, tracked), pickapartde.com
(parked), picapartyard.com (self-signed certificate; not read), Sam's
Riverside (Ario embed), two dead s3softwaresolutions hosts.

### Where candidates were looked for

- **Sweep tiers A and B (2026-11-05 report):** A is Ewe Pullet (above). All
  five B rows were settled on 11-04 (two retired, two tracked, OKC built).
- **Covered chains with missing locations:** Pick-n-Pull, LKQ and Pull-A-Part
  list their own yards on every scan. Fenix's site lists the same four yards
  we have. No missing location was found.
- **Canada:** the app takes Canadian postal codes (`normalizePostal`, looked
  up at zippopotam.us) and five Canadian yards were listed before this pass:
  Pick-n-Pull Kelowna, Calgary (two) and Edmonton, and iPull-uPull Edmonton.
  Pick-n-Pull's Canadian yards come from the same national query as the US
  ones. Kenny U-Pull is blocked (above).
- **Web search** for the page wording of platforms we already read found S&S,
  Standard, Andersen, Russellville, Davie and Pull N' Go. No competitor's site
  was opened or copied from.

### Ario: robots.txt changed (owner decision)

`ario.autorecycler.io/robots.txt`, read 2026-11-17, says for every crawler
`Disallow: /yard/`, with the comment "Paid Website Search / embed product —
not for organic indexing". The same host now serves Ario's own consumer
search site, "U-Pull Yards". Our reader (about 45 yards, about 45,000 cars)
does not fetch `/yard/` pages: it calls the search function behind them on
another host, with the page's public key, and it sends a browser name, not
our scanner's. I added no Ario yard and changed nothing in that reader.
Options for the owner: ask Ario (draft 10); move EZ Pull N Pay and
Cash-N-Carry to the tables on their own sites (seen in search results only;
needs the usual check); or leave it as it is.

### Reader names

New yards are read under the scanner's own name. Readers that still send a
browser name, as the code stands: the nine older CRUSH MVC tenants, Barry's,
Pick-A-Part VA, Ario and the big chains. The owner switched four on 11-16
after one test request each; the same could be done for these. Not done
here (outside the brief, and each needs its own test request).

### For other workstreams (not done here: `docs/app.js` is not mine)

- **Site links:** `gen_yard_site_links.py` has the three new entries. It needs
  a run after the first scan with the new yards (it rewrites the list in
  `docs/app.js` and `docs/data/yard_site_links.json`). Until then the three
  yards have no "view on the yard's site" link.
- **Price sheets:** the scan will write `ifipull_pricing.json` and
  `ssupullit_pricing.json`; the app's price-sheet list does not load them yet.

### Tests

Every `scraper/test_*.py` passes (33 files: the 29 on main plus
`test_upullr_switch.py`, `test_ifipull.py`, `test_ssupullit.py` and
`test_standardupic.py`). Fixtures: `scraper/fixtures/<yard>/`.

### What was read, for the record

One request each unless said: robots.txt for every site named above;
ifipull.com /inventory/ and /pricelist/; ssupullit.com /Home/Inventory,
/Home/YardPolicies, /Home/PartPrices and 4 make searches;
standardautowreckers.com home, /upic-inventory/, /terms-of-service/,
/upic-yard-toronto/, /upic-price-list/ and the inventory sheet;
carolinapicknpull.com /inventory/ and /terms-of-service plus its policy text;
expresspullnsave.com home, /inventory and the terms shell; kennyupull.com home
(blocked); andersenselfservice.com home and /junk-cars-inventory;
upullitrsvl.com home, /inventory/ and /new-arrivals/; ewepullet.com inventory;
the home pages of hansers.com, wfselfservice.com (and /yard-vehicles),
samsriverside.com and ario.autorecycler.io. One slip: brandywineparts.com's
home page was fetched once before its robots.txt (which names AI agents, as
Davie's does) had been read; nothing more was requested there.

### 2026-11-18 22:35 UTC — Glenn (U-Pull-R / aaa auto parts) replied

To the owner's correction email of 11-18. No objection to it. Not discussed
with their exec team yet (he was at a conference); he has told two in-house
developers "we should do something"; it may be a while. He mentioned
YardScout to other yards there, "wrench a part, Nevada pick and pull, and
Pull N Save", who "seemed open to an API or something as well", and offered
to "talk through things with them and help". We list all three today from
their public pages (Wrench-A-Part 7 yards, Pull-N-Save 8, Nevada Pic-A-Part
2 if that is who he meant). Reply drafted in Gmail for the owner to send
(no web addresses in it): no rush, thanks, we would take the same feed
format from the others, an intro would be welcome, our reader stays off.
The U-Pull-R reader stays switched off (`UPULLR_READER_ENABLED = False`).

## 2026-11-23 17:28 UTC (hub) VinPlus yards on their last copy; Pull-N-Save bot check on and off

- **VinPlus tenants (22 yards, about 22,950 cars):** the search service has
  answered 429 to every request since the 11-22 21:33 UTC scan. The reader now
  stops after 3 refusals (`f48cd23c`); the yards show their 11-22 16:51 copy
  until the service answers or the 30-scan carry cap drops them (about
  11-26/27). Outreach text: `ops/yard-outreach-drafts.md` (C). **Missing: a
  contact address for the provider.** Nothing is sent around the refusal.
- **Pull-N-Save (8 yards, about 10,000 cars):** the make list returned a
  bot-check page (HTTP 202, reloads itself) in the 11-21 04:33/10:33 and 11-23
  03:33/10:33 scans; other scans read all 8 yards. Not worked around. The
  photo note to info@pullnsave.com (thread `1a1e52cb8accbc08`) is still the
  open contact; if the owner sends it, two lines about the scanner can go in.

## 2026-11-24 00:23 UTC (hub) VinPlus yards: stop confirmed (4 searches a scan); asked about twice a day once it answers; LKQ reader unchanged

Scan 45251515545: 4 searches sent, 1,120 not sent; still refused. When the
service answers again the yards come back over three scans (8 a scan) and are
then read about every 11 h (`aa9d2de8`). Owner decision 11-24: the LKQ
reader stays exactly as it is. No contact on file for the provider or for any
of the 14 yard companies; the owner offered to look for an address.

## 2026-11-24 21:17 UTC (hub) VinPlus provider: draft to info@texnrewards.com in Gmail (owner sends)

Address supplied by the owner on 11-24. Draft id `r2188196380699157980`.
Still refused at 19:52 UTC. If they answer with a pace, set
`VINPLUS_MIN_HOURS` / `VINPLUS_YARDS_PER_SCAN` to it (`ops/data.md`).

## 2026-12-13 17:05 UTC (hub) Two lists stopped moving on the yards' side; nothing to change in the readers

- **Meeks Pic-N-Pull, Martinsville** (`meeks`): two things at once.
  1. Their list is flat: the same 905 cars since 2026-12-01 09:37 UTC. One
     read of their page today (17:00 UTC, from a session, not a scan): its
     stamp says "Updated: 12/13/26 1:30 am", but the newest set-out date in
     its 905 rows is 2026-11-30. The page is rebuilt nightly; the list has
     not taken a car since 11-30.
  2. The scan cannot always reach them: of the last 5 scans, 12-12 23:33,
     12-13 07:23 and 10:57 got `ConnectTimeoutError ... (connect
     timeout=120)`; 03:23 and 15:23 read 905. On a failed read,
     `STALE-KEEP GIVING UP` (frozen 65+ scans, cap 30) publishes 0, so the
     yard drops out of the app for that scan and comes back on the next good
     one ("MISSING YARD" in the 12-13 daily email).
  Not a reader change (rule 2: no workarounds for a host that will not
  answer). For this workstream to decide: one short note to the yard
  (published address only, CLAUDE.md email rule) covering both, if the list
  is still flat on ~12-17.
- **Pick-n-Pull (all 48)**: frozen since 2026-12-10 11:24 UTC. Their own Check
  Inventory page calls the same `www.picknpull.com/api/vehicle/search` and gets
  the same 1,071 cars (SLC, 25 mi), newest 2026-12-09, so it is their feed, not
  our reader (details in `ops/hub.md`, 2026-12-13 ~16:25 UTC).

## 2026-12-14 breadth pass (branch `yards/breadth-1214`; nothing on main)

Asked by the hub for the owner (12-14, "Yea" to this month's search): more
than 300 yards with cars; the 12-14 03:56Z scan has 297. Every site read under
the scanner's own name, robots.txt first, 2-3 s apart. No scan run.

### Added: 3 yards, about 3,000 cars seen

| Yard | Where | Cars | Photos | Reader |
|---|---|---|---|---|
| Indian River U-Pull-It | Vero Beach FL | 1,023 (newest 12-09; 106 in 30 days) | none on its list | `indianriver`, 3 GETs |
| All-N-1 Auto Parts | Kansas City MO | 1,127 (newest 12-11; 94 in December) | **yes, 855 cars**: the yard's own photo on URG's CloudFront, photo source `alln1` (on cards, no resize service) | `alln1`, iis-pro-upull tenant, 3 GETs |
| Pic N Save | Stoney Creek ON | 851 (no dates on the site; stock numbers show turnover) | none | `picnsave`, 1 GET + 76 POSTs at 3 s |

Expected after merge and the next scan: 297 + 3 = 300 if nothing else
drops. That is not yet "more than 300"; see "Sweep" below for the 4th.

**Built and switched off: S&W U-Pull, U-Save (Lithonia GA), 644 cars.**
Their feed is current again, but their terms say "S&W content and branding
may not be copied or used to impersonate S&W" and they publish no email
address. Owner's call (phone on their site, or a yes on reading the clause).
Switch-on steps are in the registry entry and the reader's comment.

Details per yard, robots and terms: `scraper/INDEPENDENT_YARDS.md`
(2026-12-14 section) and the registry.

### Not added, and why

Harold's (newest set-out 09-29), JDM (11-25, mostly 2017-19 rows), Southside
(11-14), Santa Maria (08-24), Paul's Knox / Elkhart North (no dates; hub's
11-30 call), Andersen (frozen at 08-22), A-Z (empty list; emailed), DD Auto
(list only in Glide's private app API), Davie, Tolpa's, 603 Auto Salvage
(robots.txt names AI agents: not read; the owner can look by hand), plus yards
with no online list or no answer (full list in INDEPENDENT_YARDS.md).

### Candidate re-checks (brief item 2)

- Harold's Ario feed: no set-out newer than 30 days (newest 09-29). Not wired.
- Rupert's and Chuck & Eddie's per-URL exp filtering: **already in place**
  (`_yardsmart_photo_code` publishes `exp: null` ids, and expiring ids with
  at least an hour left). 03:56Z data: Rupert's 578 of 832 cars with photos,
  Chuck & Eddie's 128 of 833. The C&E gap is on their side: one read of their
  page (the scan's own request) had 833 grid cards: 545 with signed ids that
  expired on 12-07, 160 placeholders, 128 current. Their page serves
  week-old links; nothing to change in our reader.

### Email sent

A-Z U-Pull-It (the sales address on their own inventory page): the page
shows no cars. Logged in `ops/yard-outreach-drafts.md` section J.

### One slip

URG's robots.txt (the vendor behind the iis-pro-upull plugin) names ClaudeBot
and anthropic-ai. One script fetched two of its pages right after robots.txt,
before I read it; both copies were deleted unread and nothing from them was
used. The fetch helper now refuses any host whose robots.txt names an AI
agent before it requests a page.

### For other workstreams (not done here)

- Site links: `gen_yard_site_links.py` has the three new entries; run it after
  the first scan with them (it rewrites `docs/app.js`'s list).
- OKC Pull-A-Part's home page shows arrival dates the reader does not publish
  (noted 11-29, still open). Suggest a later pass matches them by stock number
  if the arrivals list carries one; never by guessing.

### Tests

All 55 `scraper/test_*.py` pass (the 51 on main plus `test_indianriver.py`,
`test_alln1.py`, `test_picnsave.py`, `test_sandw.py`; the photo, Ewe Pullet
and iis-timeout tests still pass with the new `skip_rows` option and photo
source).

### Sweep

The Monday OSM-only pass (11:17 UTC) had not started at 06:20 UTC; recent
scheduled runs began hours late. This session checks it after it lands.

**Result (2026-12-14, all 15 pending states now covered; `osm_pending` empty).**
The scheduled pass had still not started at 12:15 UTC, so this session
dispatched it three times (osm_pending=true), each run resuming where the last
stopped:

| Run | Started (UTC) | States covered | Tier A / B |
|---|---|---|---|
| 49284020057 | 12:15:54 | OK, OR, PA, RI, SC, SD, TN | 0 / 0 |
| 49294606806 | 13:14:11 | TX, UT, VT, VA, WA | 0 / 0 |
| 49307585890 | 14:20:25 | WV, WI, WY | 0 / 0 |

No tier A, B, C or D yard anywhere: the sweep did not yield the 4th yard. New
tier-E names (no website on the map), each checked by web search:
- Pick-A-Part / G & R Auto Wreckers, Eugene OR: a directory points to
  pickapart.net; this network could not reach it (proxy tunnel closed twice).
  Worth a look from a normal connection.
- Hanna's U-Pull It (Slatington PA), Lambert's Pick-a-Part (Powell TN),
  Pic-A-Part "Junk Yard Barbie" (Morrisville PA), U-Pick U-Pull (Pasadena TX),
  Pop's Pick & Pay (Mechanicsville VA), U-Pull-We-Pull (WA), Alan's Auto Parts
  & U Pull It Yard (PA): no website found.
- Danny's U Pull (Tulsa), Millerstown Pic-a-Part (PA): known (unreachable /
  self-signed certificate earlier).
- Pic-A-Part Fredericksburg VA is Pick-A-Part VA (tracked).

**Where that leaves the count.** 299 with cars after the 12-14 merges (hub);
Pic N Save makes 300 from the 15:08 scan (Rover fix merged). The quickest
route past 300 is S&W U-Pull, U-Save (644 cars, reader built and switched
off): an owner decision on its terms clause or a call to the yard. Other
candidates are all waiting on the yards (A-Z empty list, emailed; Andersen
frozen; Harold's/Southside/JDM stale) or on a hub call (Paul's Knox and
Elkhart North, undated).

**Lucky's** (hub asked after the STALE YARD warning): one read 14:3x UTC, the
site's own count is 1,872 (1,871 frozen since 12-13), so the list has moved;
page 1 is not date-sorted, so the scan will show the new set-outs.

### Hub merge (2026-12-14 ~06:25 UTC)

Merged to main by the hub (`--no-ff`). One change at merge:
`scraper/fixtures/sandw/vehicles.json` keeps the real response's shape, but
its 7 stock numbers and VINs are now made up (STK900001.., TESTSANDW0000000N).
Reason: S&W's terms limit copying and no yes has come, so the public repo
should not hold their records either. `test_sandw.py` follows. All 55
`scraper/test_*.py` pass on the merged tree; `backend/test/photo_policy_unit.mjs`
passes with the new `alln1` source. Still for after the first scan: run
`gen_yard_site_links.py` (hub will, with the sw.js bump).

## 2026-12-14 photo audit (hub's second task; branch `yards/photos-1214`, rebased on main after the breadth merge)

Owner (12-14): opening on a screen of drawings "makes it feel not as nice".
Hub's list: the yards with a photo on under 10% of cards. For each: does
the yard's own site (or its own feed) show car photos, and were they added.
All photos load from the yard's own URL, credited, with a
`photo_sources.json` entry; no resize service was added anywhere.

### Added (photos appear from the first scan after merge)

| Yard | Cars | Where the photo comes from | Source / code |
|---|---|---|---|
| Lucky's Self Serve, Grand Rapids | 1,871 | the listing card's own preview image (ImageKit account of the listing plugin, about 60 to 150 KB); ~85% of cards in the fixtures | `luckys`, `k{folder}/{file}` (own code so the app credits Lucky's, not Weller, which uses the same account) |
| U-Pull and Save, Pontiac | 1,157 | each car's record on the yard's own API lists its photos on static.u-pullandsave.com (medium ~145 KB on cards, large ~530 KB in the viewer; the 3.8 MB original never linked) | `upas`, `g{uuid}`. Fills over about six scans: cached cars are re-read within the existing 200-a-scan detail cap |
| Samson Auto Salvage (Ario) | 361 | the feed's image_url is Ario's live storage, Samson's own organisation folder (~130 KB) | `ario_samson_live`, full URL, that folder only |
| Aero Auto Salvage, Shreveport (Ario) | 109 | the feed's image_url is the yard's own site, aeroautosalvage.com/inventoryphotos (~240 KB; robots.txt allows all) | `ario_aero_own`, full URL, that yard only |
| Paul's Auto Yard (mostly DeMotte, 777) | part | Paul's CDN paths with 2-character segments were missed by a 3-character pattern | `paulsautoyard` pattern widened |

About 3,500 more cars with a photo once U-Pull and Save's backfill is done.
Test: `scraper/test_photo_audit.py` (new); `test_luckys.py` now checks the
photo codes (its "no photo taken" check recorded the 11-29 decision to leave
photos for a per-host step; this is that step).

### Checked, no photos to add

| Yard | Photos on its own site / feed? | Why not added |
|---|---|---|
| Harry's U-Pull-It (both) | not looked at | Sucuri; the existing solver stays as is and nothing new probes it (rule 2) |
| RG Pick-a-Part, Youngstown, UAPI x6, Roberts, Baughman's, A-1 Crashed, Eichelberger's, U Pull Pocatello, H&H, Cash-N-Carry, Milliron, Smith, Grandpa John's, Parts You Pull, Colorado Auto (Ario) | no: image_url is empty in Ario's feed (10 newest cars each, 12-14); RG's own site is a plain table | nothing to read |
| Paul's Westville, Lake Station, Merrillville | almost none in the feed (1 of 9 sampled) | nothing more to read |
| Ace Pick-A-Part, Jacksonville | unknown | robots.txt now names AI agents (this session is one); not read. The owner can look by hand; the snapshot script on the owner's Mac could carry a photo code if the Image column has real photos |
| Buddy's, Trusty, U-Pull-It Auto Parts TN (Memphis), Marion County, Jalopy Jungle (CRUSH MVC) | no: the result tables (live, 12-14) have no image column | none on the site |
| Indy, Cagle's, Bevell's, Budget Winter Garden | no per-car image on the inventory pages (12-14) | none on the site |
| Tear-A-Part SLC / Ogden | no: every car's image_url is the "coming soon" placeholder (571 of 571 sampled) | none on the site |
| Pull-N-Save (7 yards, ~11k cars) | yes (their image API; 15 of 15 sampled on 11-06 had real photos) | **owner's decision of 11-07 stands**: the photo checker is paused (`PNS_PHOTO_CHECKS_PAUSED = True`) after U-Pull-R's CTO said scanners pulling many images are why they added their check. Suggestion: the app could take Pull-N-Save's URL unchecked and hide the known 3,474-byte "no image" PNG in the browser by its pixel size, so the scanner never fetches images; that is a web change (`docs/app.js`, not this workstream) and an owner call |
| iPull-uPull California | yes | left alone as the hub asked (photo names come through VinPlus, refusing us since 11-22) |

### For other workstreams

- Lucky's photo shape (corrected by the hub, 12-14): mixed, not portrait.
  Two fixture photos measured 1280x800 (landscape, 146 KB) and 500x800
  (portrait, 58 KB), so `PHOTO_ASPECT` stays as it is and Lucky's keeps the
  neutral 4:3 default. Nothing to add to `docs/app.js`.

### Tests

All 56 `scraper/test_*.py` pass on `yards/photos-1214` (the 55 on main
plus `test_photo_audit.py`).

## 2026-12-14 (later) S&W U-Pull, U-Save switched on (branch `yards/sandw-on-1214`)

The owner got the yard's OK and wrote in the hub chat on 2026-12-14 (~15:14
UTC): "The Georgia locations gave us the ok". The reader built this morning
is now on (`SANDW_READER_ENABLED = True`) and registered. One JSON GET a
scan, only the U-Pull lot in Lithonia (644 cars when read at 05:5x UTC; S&W's
own status "current"); the full-service lot stays out. No photos (the feed's
imageUrl is null). With Pic N Save (15:08 scan) and S&W, the count passes 300
once both publish, if nothing else drops.

Other open items from today:
- pickapart.net (Pick-A-Part / G & R, Eugene OR): answered HTTP 503 twice to
  the hub's fetch path; down or refusing. Left for next month's sweep.
- Paul's question (lot or full-service stock): no published email; owner's
  call (outreach K). No code until they answer.
- Stale-keep now gives up 120 h after a yard's last good read (merged; Data
  item 9 closed).

## 2026-12-14 20:30 UTC (hub) After the 19:23 scan: three things for the yards session

Scan 49372000949, data 055c598a6, scrapedAt 20:22 UTC. The hub's 16:29 note
never got a turn here (this session hit its usage limit as it arrived), so it
is repeated below with today's second scan added.

1. **Indy-U-Pull-It shows a two-month-old list as a fresh scan (most
   urgent).**
   - Direct and mirror reads fail, so the adapter falls back to
     `scraper/snapshots/indy_inventory.html.gz`.
   - Git has only one commit for that file, 15f757e15 on 10-16; the Mac
     launchd job that should refresh it has not committed since.
   - Since the 08:22 publish the app shows that copy: 1,234 cars, newest
     set-out 10-15.
   - The 00:20 and 03:56 publishes read Indy live (1,201 cars, newest
     12-12).
   - One plain GET from the hub container at 20:27 (no UA change) got the
     yard's page: 1,322 rows, 604 set out in December, 707 in November.
     The saved copy has none from November and only one dated December.
   - Each flip resets `listChangedAt`, so `yardFrozenSince` never fires.
     The car screen says "scanned <time>" over October cars.
   - Ask: a saved copy older than the last live read must not replace it.
     Return nothing and let stale-keep carry the last live read with its
     real `listReadAt`, so the app's freshness note shows.
   - The `/_upstream` Worker mirror and the residential snapshot script
     both get around the host's block. That is a rule-2 question, and it
     is with the owner. Change neither until they answer.
2. **The 8 yards failed again at 19:33:59, all within half a second:**
   - Rupert's and Chuck & Eddie's: "page without inventory" (12.2-12.6 KB),
     twice each.
   - DIY Auto Parts, Midwest Pull N Save and Sunshine: HTTP 200, 7.2-12.1 KB,
     no `table#vehicles`, all with the same opening bytes.
   - C&C: `inventoryTable` not found. Parts Galore: `table#alldata` not found.
     Recyc-Auto: `table#list` not found.
   - All 8 are carried from their 12:21 read. The 120 h stale-keep limit
     drops them around 12-19 12:21 if nothing changes.
   - Still wanted: compare one request each from outside CI, decide whether
     it is a shared host/WAF or the runner's address, outreach if it
     persists, no workaround.
3. **Pull-A-Part (35 yards).**
   - `enterpriseservice.pullapart.com` timed out on connect at 19:25 (the
     pricing refresh) and at 19:46 (setup). All 35 yards are carried from
     16:23.
   - One GET from the hub container at 20:26 got HTTP 200 in 0.3 s, and the
     15:46 scan read it. So it is probably brief or runner-side. Watch the
     23:2x scan.
   - Separate: in the 16:23 publish, 17 of 35 Pull-A-Part yards had lists
     unchanged for 11-19 scans (newest arrival 12-11/12-12). One read of a
     yard on their own site would show whether their index lags.
- SiteGround four unchanged: Bevell's, Budget WG and Pull-N-Save x8 carried
  from 03:56; Route 34 missing 4 scans.

## 2026-12-14 23:20 UTC (hub) Zero-photo chains, biggest first (for when the yards session has room)

Owner, looking at a page of Pull-N-Save cars: "Feel like this still doesnt
look good". 59 chains (70,028 cars, 21%) list no photo at all. Biggest:
Pull-N-Save 11,063 (89 cars do carry an `s` photo code, so some exist),
Pick-A-Part Jalopy Jungle 6,593, Harry's U-Pull-It 4,285, UAPI 4,239,
RG Pick-a-Part 2,712, Ace Pick-A-Part 2,694, Budget U-Pull-It 2,516,
Buddy's Upull 2,111, Pull & Save Auto Parts 2,023, Utah Pic-A-Part 1,704,
Tear-A-Part 1,586, Cagle's 1,564, Youngstown 1,508, Trusty 1,397.
Partial: U-Pull-It Auto Parts 36%, iPull-uPull 38%, Foss 51%.
Ask: check each one's own site for per-car photos we could load from their
URL (same rules as yards/photos-1214: their URL, credited, never hosted;
no bot-check workarounds). Pull-N-Save first. Low priority next to the
Indy fix and the 8 failing yards.

Also small: 6 cars show Roman numerals title-cased ("Belvedere Ii",
"Mark Iv", "Ltd Ii", "Silver Shadow Ii") in the model name.

## 2026-12-21 ~16:30 UTC (yards) 45 yards on their last copy: cause per yard (branch `yards/fix-1221`, not merged)

Hub's task of 12-21 (scan 50789866131). Rule 2 held throughout: nothing was
retried, renamed or routed around. Every check below was one or two plain
requests from this session's container, with the scanner's own headers.

### A + B: nine yards fail only from the runners (no layout change)

| Yard | Runner got (12-21 12:37 scan) | This container got (12-21, one GET) | Current reader on that page |
|---|---|---|---|
| Barry's U Pull It - Mobile | 200, 7,179 b, `<meta charset="utf8">` page | 200, 529 KB, table#vehicles, "Updated: 12/20/26" | 707 cars, newest 12-18 |
| Midwest Pull N Save - Tulsa | 200, 7,103 b, same page | 200, 548 KB, table, "Updated: 12/21/26" | 896 cars |
| DIY Auto Parts - Denmark | 200, 7,076 b, same page | 200, 75 KB, table | 641 cars, newest 12-18 |
| Sunshine Auto Salvage - Orangeburg | 200, 12,065 b, same opening | 200, 1.2 MB, table | 722 cars, newest 12-19 |
| Parts Galore - Detroit | "table#alldata not found" | 200, 293 KB, table#alldata | 1,046 cars, newest 12-18 |
| C&C Pick A Part - Greenwood | "inventoryTable not found" | 200, 177 KB, table#inventoryTable | 1,021 cars |
| Recyc-Auto - Napierville | "table#list not found" | 200, 1.1 MB, table#list | 317 cars, newest 12-18 |
| Rupert's - Fredericksburg | "page without inventory", 12.1 KB, twice | 200, 7.0 MB in 35 s, 1,640 stock numbers | 820 cars, newest 12-18 |
| Chuck & Eddie's - Southington | "page without inventory", 12.5 KB, twice | 200, 5.9 MB, 1,758 stock numbers | 879 cars, newest 12-16 |

**Cause:** not a vendor redesign. The pages are unchanged and the unchanged
readers parse all nine. The runners get a different, small page. The four
`<meta charset="utf8">` sites are on four unrelated hosts (Sucuri, two
GoDaddy addresses, Newfold), so this is not one vendor's template. Most
likely something answers GitHub's runner addresses with a block or
challenge page. **Not confirmed:** the runner's page was never seen, and the
raw cache is gitignored, not kept.

**Fix on the branch (logging only, no parser change):** `_unexpected_page_note`
now adds the page's `<title>`. Parts Galore, C&C, Recyc-Auto, Rupert's and
yardconnect (Chuck & Eddie's) now log status, size, first bytes and title
too. Before, they logged only "not found". Request counts are unchanged.
The first scan after merge names what answers the runners.

**Outreach: none sent yet.** Reason: the cause is not confirmed, and an email
saying "your site blocks us" could be wrong. Once a scan logs the title:
- If it is a host or WAF block page: one short email per yard to a published
  address. C&C has autoparts@candcmetal.com (mailto on its inventory page;
  emailed 11-29 for the same symptom). The others had no address found on
  11-29: Rupert's, Parts Galore, Chuck & Eddie's, Sunshine. Barry's, Midwest
  and DIY were not checked yet.
- If it is the same page on unrelated hosts (a shared CDN or bot service
  turning away cloud ranges), say so to the owner. One note to that service
  may fix several yards at once.

**Deadline:** stale-keep drops a yard 120 h after its last good read. These
yards are still carried today, so they drop around 12-23/24 unless reads
come back.

### C: Pull-N-Save (7-8 stores)

Still HTTP 202 with a meta refresh (the SiteGround check) on all three tries.
Left alone (rule 2, task #56). info@pullnsave.com was emailed 12-14 (thread
`1a19e4588fae129e`). Gmail on 12-21: no reply. Route 34, Bevell's and Budget
WG show the same 202 page in this scan.

### D: Pull-A-Part (35 yards): their own site is frozen too, nothing to fix

- Our reader calls `inventoryservice.pullapart.com/Vehicle/Search`, the same
  call pullapart.com's own inventory page makes (their `app.js`, 12-21).
  It is read live each scan; there is no cache and no old endpoint.
- Canton, Chevrolet, one live search (12-21 ~16:15 UTC): 251 cars, newest
  set-out 12-17. Ours: 251 cars, newest 12-17, the same.
- The site's "new on yard" call (`Vehicle/NewOnYard`, 7 days) shows the same
  dates: Canton newest 12-17, Louisville 12-18, Denver 12-18.
- Houston's NewOnYard also stops at 12-18, but our Search read has Houston
  at 12-21. So NewOnYard lags on their side as well.
- Ten yards are still moving (Houston, Orlando, Nashville, Aurora and
  others; listReadAt 12-21).
- Four requests in all. **No code change.**
- Suggestion: if it lasts past about 12-28, one plain note to Pull-A-Part,
  in the same form as section I's Pick-n-Pull draft. The owner decides.

### E: VinPlus (22 yards answered 429 in this scan; "too many requests" since 11-22)

- Gmail (all folders, trash included), from texnrewards.com/.net since
  11-20: **no reply** to info@ (11-24, 11-29) or parker@ (12-02).
- **Sent 12-21 ~16:20 UTC:** a short follow-up to parker@texnrewards.com, in
  the 12-02 thread (`1a238a2a341cf9c9`, message `1a29961852d6103b`).
  Logged in ops/yard-outreach-drafts.md (L).
- This goes against H2's "no second bump"; the hub's task of 12-21 asked
  for it.
- Next lever: a phone call to TexN, (972) 944-7489. The owner decides.

### Tests (on `yards/fix-1221`, verbatim tails)

```
== python3 scraper/test_page_note_title.py

all passed
== python3 scraper/test_sg_botcheck_log.py

all passed
== python3 scraper/test_diyautoparts.py

all passed
== python3 scraper/test_midwestpullnsave.py

all passed
== python3 scraper/test_recycauto.py

all passed
== python3 scraper/test_parts_gaps.py

ALL PASS
```

All 59 `scraper/test_*.py` pass on the branch (59 run, 0 failed).
`test_page_note_title.py` is new; its block page is made up and has no
yard data. No real-page fixtures were added: no parser changed, and the
existing `test_diyautoparts`, `test_midwestpullnsave` and `test_recycauto`
fixtures still pass.

## 2026-12-21 20:45 UTC (hub) The 12-18 outage cleared by itself

The nine yards from the 12-21 handover (Barry's, Midwest Pull N Save, DIY,
Sunshine, Parts Galore, C&C, Recyc-Auto, Rupert's, Chuck & Eddie's) and
Route 34 read normally again by the 15:23 UTC scan (run 50833314515).
That was before the logging merge, so the page that answered the runners
was never seen. Pull-N-Save also returned 10,038 cars across 8 yards in the
19:15 scan. No outreach was sent. The extra logging stays in, so a repeat
will name what answered.
Still out: the VinPlus yards (Chesterfield, Go Pull-It, Prestige and
others; follow-up sent 12-21, section L).
New in the 19:15 scan (run 50878270093): Pick Your Part (pyp.com) had
ReadTimeouts on 36 yards and 48 yards were stale-kept. The 15:23 scan had
none, so this may be a blip on their side; checking the 20:37 scan.

PYP check (hub, 2026-12-21 22:01 UTC): the 20:37 scan read 71,613 cars, 0 timeouts, 0 PYP stale-keeps. The 19:15 failure was a one-off.

## 2026-12-22 ~13:40 UTC (yards) Pick Your Part store list fails; the nine yards are an intermittent check (branch `yards/pyp-1222`, not merged)

### 1. Pick Your Part (60 yards, ~71,800 cars)

**What fails:** the store-list step. The scans at 00:23 (last good read,
listReadAt 12-22 01:40), then runs 50971606786, 50976590922 and 51019346167
all logged "store list failed: 404 Client Error: Not Found for url:
https://www.pyp.com/inventory". We ask for `/inventory/` and end on
`/inventory`, so the site redirected us and then answered 404.

Same run (51019346167):
- `refresh_pyp_pricing_file` failed with the same 404. It reads the store
  list first.
- `sale_events.py` read `pyp.com/deals/`, which no longer carries its
  `_locationList` blob. That page does not check status.

So more than one page changed or refused at once.

**Cause: not known yet.** It is either a moved page (site redesign) or a
refusal served as a redirect plus 404. The hub container gets a Cloudflare
"Just a moment..." page, so per the hub nothing was asked of pyp.com from
this session. The inventory endpoint itself
(`DesktopModules/pyp_vehicleInventory/getVehicleInventory.aspx`) has not
been asked since the 00:23 scan.

**Changes on the branch:**
- (a) `fetch_pyp_stores` raises `PypStoreListError` naming the redirect
  chain (from the response's own history), status, size, first bytes and
  title. It is still one GET with no retry. A 200 page without store options
  is now an error too, not a silent empty list.
- (b) Every good read writes `docs/data/pyp_stores.json` (code, name, city,
  state, lat, lng, savedAt, basis), only when it has 40 or more stores. The
  scan's `git add docs/data/` commits it. This is a new file in the data
  directory, noted for the data workstream.
- When the store list fails, the reader uses that file. If the file does not
  exist yet (true for the first failing scan after merge), it takes each
  yard's code from the history DB (the prefix of car ids such as
  `1134-55524`, the majority among cars seen in the last 30 days) and its
  place from our own published `inventory_live.json`. Only yards still
  published are used.
- Then **one** ordinary inventory call goes to the first yard, page 0, with
  the same URL and headers as always. If it is refused (error status after
  the reader's usual rules, or a 200 page without `pypvi_` markup, which
  covers a challenge page), the chain stops: 0 cars, no other yard asked,
  and the log line carries the page note.
- If the call answers, all yards are read exactly as on a normal scan. The
  first yard's page 0 is fetched twice (the gate, then its read), one
  request more than usual.
- The normal path is unchanged: no gate when the store list works.
- Nothing about headers, proxies, runners or challenges changed (rule 2).
- Known limit: a first yard with truly zero cars would look refused. It is
  not the case today (smallest PYP yard ~600 cars).
- Pricing still needs the live store list. On failure it keeps the old
  price file, as before, now with the named error.

**If the gate is refused:** outreach to LKQ. Draft is in
ops/yard-outreach-drafts.md (M). **There is no recipient:** no LKQ / Pick
Your Part address is on file, and pyp.com was not read to find one. The
owner or hub needs to supply one from LKQ's own site.

**Deadline:** stale-keep (120 h) drops all 60 yards about 2026-12-27 01:40
UTC.

### 2. The nine yards: intermittent check, depends on the run

Correcting the hub's 12-21 20:45 "The 12-18 outage cleared by itself":
it did not clear for good.
- The new title note in the 00:23 scan (12-22) shows "One moment, please..."
  (HTTP 200, 7-12 KB) for these yards. Pull-N-Save, Bevell's, Budget Winter
  Garden and Route 34 got SiteGround's 202.
- The 04:57 and 09:13 scans read all of them.
- So a bot check answers some scan runs and not others. Every yard still
  gets a real read within a few hours, and stale-keep covers the gaps.
- Readers left alone. No workaround (rule 2), and no outreach while reads
  keep coming back.
- If a yard misses more than about 24 h in a row, that yard gets a short
  note asking its host to let the scanner through.

### 3. Meeks Pic-N-Pull (Martinsville)

- Connect timeouts to meeksrecycling.com:443 in the last two scans (run
  51019346167 at 09:24 UTC).
- Last good read was the 00:23 scan (905 cars), now carried by stale-keep.
- Noted only.

### Tests (on `yards/pyp-1222`, verbatim tails)

```
== python3 scraper/test_pyp_stores_fallback.py

all passed
== python3 scraper/test_pyp_reader.py

all passed
== python3 scraper/test_parts_gaps.py

ALL PASS
```

All 60 `scraper/test_*.py` pass on the branch (60 run, 0 failed).
`test_pyp_stores_fallback.py` is new (19 checks; its pages, codes and cars
are made up).
- The first run had 1 failure in the test itself: the last case left the
  store page answering 200. The test was fixed; no code change.

## 2026-12-22 13:00 UTC (hub) Pick Your Part: the page moved

The owner opened the old inventory page in a browser: it says it couldn't
find that page. The owner thinks the yard list is now at
https://www.pyp.com/yard-inventory/. So the 404 is what people see too, not
a refusal aimed at us, and the LKQ draft (section M) is on hold.
- yards/pyp-1222 is merged (97428ca6f): last-known yard list, one gate call.
- On top of it (hub): the reader asks /yard-inventory/ (PYP_STORE_LIST_PAGE).
  A 200 page with no stores logs which known markers it still has. The price
  refresh keeps the saved file when it loses more than half of the yards.
- Tests: test_pyp_stores_fallback "all passed"; scraper suite 60 run, 0 failed.
- NOT verified yet: that the new page parses, or that the inventory call still
  answers. The next scan's "[Pick Your Part]" lines will say.
- Customer links (13:07 UTC): the per-yard pages (/inventory/<town>-<code>/,
  pypStoreUrl) still open; the owner checked Sun Valley only, the other 59
  yards were not checked. Those links are unchanged. The general chain link
  was the dead page and now goes to /yard-inventory/ (gen_yard_site_links.py,
  sw jh-v244). The apps bundle app.js, so they get it with 1.13.8.
- Open: sale_events.py finds no _locationList on the /deals/ page either.

## 2026-12-22 17:05 UTC (hub) Pick Your Part: the scan may read it, a Claude session may not look

- **15:27 scan (51095716365):** /yard-inventory/ answers 200 but holds no yards
  (it loads them by script); the old inventory call answers 404. All 60 yards
  (71,764 cars, 22% of the list) still show the 01:40 UTC copy. They drop off
  about **2026-12-27 01:40 UTC**.
- **robots.txt** (read by pyp-probe run 51116776104): every crawler is allowed
  ("User-agent: * / Content-Signal: search=yes,ai-train=no,use=reference /
  Allow: /"; a second group closes old system folders only). It turns AI agents
  away by name: ClaudeBot, Claude-Web, anthropic-ai, GPTBot, CCBot and others.
- So the scan may keep reading them. A Claude session does not open their pages
  or scripts to work out the new page, also not under the scan's name: the same
  as U Pull It Davie (outreach draft 9) and Ace Pick-A-Part.
- **Slip (hub):** b593ee0ad made the 15:27 scan open three of their script files
  and log the addresses named there for this session to read. That was before
  robots.txt had been read. Four short path names were logged, no cars or text.
  Taken out again before the next scan; a test holds that no script is opened.
- **Needs the owner:** either a person's look (the address of the request that
  brings a yard's cars, and its answer, copied from the browser), or their
  decision that a session may look. Nothing else is missing.
- When known: write the reader in junkyard_scraper.py. Car ids stay
  `<store code>-<stock number>` and yard names stay the same, so nothing shows
  as new. The 60 codes, names and places are known without their page
  (_pyp_last_known_stores). `pyp-probe.yml` with mode `full` then runs the
  reader by itself and prints a table per yard; no full scan needed.
- Also out since the redesign: their price lists (saved copy kept) and sale days
  (sale_events.py finds no yard list on /deals/). A New Year sale would not
  show; it can be entered by hand in scraper/sale_events_manual.json.

## 2026-12-22 18:35 UTC (hub) Pick Your Part: the owner decided, new reader is on main

- **Owner, about 18:05 UTC:** "Take a look, I got permission from employees a
  while back and it's much easier to ask for forgiveness than permission." So
  a session may read pyp.com for this rewrite, although their robots.txt turns
  AI agents away by name. This site only: other sites that do so stay unread. A
  refusal or a bot check still ends it (rule 2). Suggested to the owner: write
  down who gave that permission and when.
- **What the site serves now** (probe runs 51131846878, 51132207072,
  51132540459, 51133138083, each 3 to 6 pages):
  - `/api/locations?only_in_use=0`: every yard as JSON, 61 of them. Store code
    is `gyant_iid`, the page address is `slug`. (`only_in_use=1` is a subset
    of 18; do not use it.)
  - `/yard-inventory/<slug>?page=N`: the yard's cars, 10 a page, newest first.
    Each card holds its car as JSON in `data-vehicle`. The last page has no
    `data-next-page` link.
  - `/yard-inventory/prices/<slug>`: the yard's price list, one table, 1.2 MB.
  - Old customer links (`/inventory/<town>-<code>/`) still forward.
- **How we read it** (99a6345d4, notes at the reader in junkyard_scraper.py):
  every scan reads each yard's newest pages until a page holds only known cars;
  a yard's whole list is read again after 20 h, at most about 1,800 such pages a
  scan. That is about half the requests of before, though their pages are half
  the size. A new car shows within one scan; a car that left can take about a
  day (before: one scan). Lists are kept in the history DB (`reader_rows`,
  `pyp:<code>`). Three refusals in a row end it for that scan.
- **Check on two yards** (run 51135468426, 358 pages, 281 s): Chattanooga 1,898
  cars (we publish 1,906), Sun Valley 1,664 (1,713). 3,497 cars are in both
  copies and none differs in VIN, make, model, row, date or color; 578 of them
  now have a photo they lacked. No car came twice; dates run newest first.
- Our 60 names stay where theirs changed (`PYP_STORE_NAMES`). New on their
  list: 1286 Oceanside CA, no cars yet; it appears by itself with its first car.
- Prices: three yards a scan, so all 60 in about four days. The saved prices
  stand until a yard's turn; the first compared numbers were the same.
- Tests: test_pyp_reader.py rewritten (44 checks), test_pyp_stores_fallback.py
  removed (its page is gone; the cases that still apply moved over). Scraper
  suite 59 files, 0 failed.
- Running: all yards once (51136766871, about 7,200 pages, one time only), then
  a scan started by hand so they publish today.
- Open: sale days. `pyp-probe.yml` with yards `sales` looks where the new site
  announces them; sale_events.py still reads the old page and finds nothing.
- **Idea:** each car has about ten photos (four sides, four corners, interior,
  open hood) and all carry the number we already store. The app could show them
  with no extra request to their site from us. Offered to the owner.

## 2026-12-22 19:10 UTC (hub) Pick Your Part: all yards read once

- Run 51136766871: 6,816 pages in 28 minutes, nothing refused. 55 of our 60
  yards read whole: 65,816 cars; 64,701 are in both copies. VIN, make, date and
  color are the same on every one. 314 cars gained a row and 1,596 a photo. Five
  model names differ only because we publish the VIN's reading of them.
- The other five (Fontana, Ontario, Riverside, East St. Louis, Memphis) stopped
  one page short: their car count is an exact multiple of 10, and then the site
  links to a next page that does not exist (404). Fixed in d25263d19: that 404
  is the end of the list. A whole read more than 10 percent short of the kept
  list is asked again before it counts.
- **Map pins:** their new list puts four yards 2 to 10 km from their own street
  address (Grand Rapids, Savannah, Blue Island, Santa Fe Springs; checked with
  the US Census address finder). Ours are within 200 m, so ours stay
  (`PYP_STORE_PINS`, e2b15b070).
- **Sale days:** /deals/ is gone (404) and the home page names no sale today. The
  menu has no page for sales. Next look (`yards` = `links`, 6 pages): a yard's
  own page under /locations/, and whether the app's links into their site still
  land right. Each car now has its own page there
  (`/yard-inventory/<slug>/<year-make-model>/<VIN>`).
- Scan 51143846210 started by hand at 19:03 UTC with all of this; it publishes
  the yards. Not confirmed yet.

## 2026-12-22 20:50 UTC (hub) Pick Your Part: back on the app, car pages linked, more photo names

- **Published:** scan 51143846210 (20:25 UTC): 60 yards, 71,429 cars, none on an
  old copy, newest set-out day 12-22 at 55 yards. 68,729 cars (96.2%) have a
  photo; prices for 3 more yards (three yards are read per scan).
- **Photos (4ce783875):** the cars without one had photos under other file names.
  `_pyp_photo_code` knows four kinds (`p`, `pr`, `pi`, `pf`); one photo of each
  kind was loaded and looked at. A car gets it when its yard's whole list is read
  again (about once a day), so they fill in over a day from the next scan.
- **Links (c98439d62, sw jh-v250, live):** "View on yard's site" now opens the
  car's own page, `<yard page>/<year-make-model>/<VIN>`, for all 71,429 cars.
  Seen on their site (pyp-probe runs 51162484522 `links`, 51163956760 `names`):
  the VIN decides, any name that starts with a year works; a car they no longer
  have gives "We couldn't find that page". When a yard opens or its address
  changes: `python3 scraper/gen_yard_site_links.py` (reads
  docs/data/pyp_stores.json, writes the table in the app and
  docs/data/yard_site_links.json).
- **Sale days:** not on the front page, not on a yard's page, /deals/ is gone.
  `sale_events.py` now looks for sale words on two pages a scan (front page and
  one yard, another each hour). A find is an open issue "sale-notes" in the daily
  ops email; the dates go into `sale_events_manual.json` by hand. Next look by
  hand: 12-29 (New Year).
- **Not used yet:** the yard list each scan reads also carries opening hours for
  all seven days, phone and street address of every yard.
- **22 other yards on an older copy in that scan:** the on-and-off check of the
  13:40 entry (section 2), nothing new. Over the last 14 scans 19 of them missed
  the same rounds (12-21 11:23, 12-22 00:23, 13:23, 19:03 UTC) and were read in
  between; only C&C Greenwood missed two in a row (12-22 00:23 and 04:23) and was
  read at 04:57. Barry's Mobile missed two rounds.
  Both Nevada Pic-A-Part yards missed one, their server did not answer in time.

## 2026-12-22 22:50 UTC (hub) Pick Your Part: ten photos to swipe, checked on the live site

- Scan 51170873772 (22:37 UTC): 60 yards, 71,548 cars. It read the newest pages
  only (77 pages asked), nothing refused.
- The published data now has four kinds of photo names, three of them with the
  further photos. Looked at on yardscout.io at phone width: a 2004 Lexus IS 300 at
  Denver 52nd Ave counts 1/10, 2/10, 3/10 while swiping, every photo loads and is
  credited. A 2021 Camaro at Monrovia, one of the new kinds, shows its one photo.
- 2,688 cars still have no photo. The other kinds are only seen when a yard's
  whole list is read again (about once a day per yard), so they fill in over a
  day. Of the 1,725 cars set out on 12-22 only 15 have none.
- The sale watch ran in that scan without an error and found no sale words.

## 2026-12-23 17:20 UTC (hub) Pick Your Part: one bot check, then slow answers

The scans since the new reader went live:

| Scan started (UTC) | Result |
|---|---|
| 12-22 19:03, 21:11; 12-23 01:23, 04:11 | all 61 yards answered |
| 12-23 08:23 | **HTTP 403, a Cloudflare page titled "Just a moment..."** (a bot check) on the yard list and the first yards |
| 12-23 12:23 | all 61 yards answered |
| 12-23 15:23 | 37 yards cut short: 22 timeouts, 15 HTTP 500; no refusal |
| 12-23 19:23, 20:59 | all yards answered; 72,327 cars, 1,667 pages asked in the last one |
| 12-24 01:23 | all 61 yards answered: 12 read whole, 49 newest pages; 72,224 cars, 1,704 pages, no refusal |
| 12-24 04:18 | all 61 yards answered: 13 read whole, 48 newest pages; 71,803 cars, 1,700 pages, no refusal |
| 12-24 08:23 | all 61 yards answered: 6 read whole, 55 newest pages; 71,569 cars, 688 pages, no refusal |
| 12-24 12:23 | all 61 yards answered: 61 newest pages; 71,569 cars, 61 pages, no refusal |
| 12-24 15:16 | all 61 yards answered: 61 newest pages; 71,582 cars, 63 pages, no refusal |

- The reader did what it should: after three refusals in a row it asked nothing more
  in that scan. Nothing was written to get past the check, and nothing will be
  (rule 2). The next scan asked in the ordinary way and was let in.
- What people see: 72,249 cars, all 60 yards. 45 yards are from the 16:51 scan, 15
  from the 13:22 one. A yard that cannot be read keeps its last list for at most
  120 h, so a refusal that lasts five days would take 22% of all cars off the site.
- Why the check appeared is unknown. We asked 62 to 103 pages a scan overnight.
- **Seen once in 14 scans** (12-23 08:23 UTC); the nine since then were let in (checked 12-24 18:20 UTC).
- **For the owner (rule 2):** keep reading while the site lets us in, or pause. The
  way forward is a contact: who gave the permission, and an address for a short note
  (draft M in `ops/yard-outreach-drafts.md` has no recipient).

## 2026-12-24 05:05 UTC (hub) 20 yards from an older copy; three lists that stand still

- The 01:23 UTC scan got nothing from 20 yards and kept their last copy: eight Pull-N-Save
  yards (bot check, rule 2), Barry's Mobile, Bevell's Goldsboro, Budget Winter Garden, C&C
  Greenwood, Chuck & Eddie's Southington, DIY Denmark, Midwest Tulsa, Parts Galore Detroit,
  Recyc-Auto Napierville, Route 34 Auburn, Rupert's Fredericksburg, Sunshine Orangeburg.
- Pick Your Part lists that answer but do not change: Grand Rapids since 12-18, Savannah since
  12-21, Riverside since 12-22. Look again after the holidays.

## 2026-12-24 06:30 UTC (hub) 19 of the 20 yards are read again

- The 04:18 UTC scan read all of them but one: Meeks Pic-N-Pull - Martinsville still comes from
  an older copy (its last read was the scan of 03:12 UTC).
- Pull-N-Save let the scan in without a bot check, asked in the ordinary way. Its eight yards
  brought 1,301 cars we did not have (Phoenix South 245, Phoenix North 206, Salt Lake City 186
  ...). Nothing was changed on our side. In the scan before it had answered with the check page.
- The lists of the other eleven are nearly the same as before: those yards have changed little
  or nothing.

## 2026-12-24 16:55 UTC (hub) A scan no longer waits for one yard

Scans took 60 to 65 min at night and 85 to 93 min in the US daytime (last 40 runs; two took 112 and
124). Read from two logs, every other yard was in after 25 to 35 min. The rest was waiting:

| What | Cost per scan | Now |
|---|---|---|
| BYOT's price list: 423 requests, one a second, with nothing else running | 8 min | read once a day, in the scan of 06-10 UTC. It changed on 5 days in two months |
| Wilbert's (3 yards, 4,939 cars): 240 searches at 10 s; today 16 of them ended in HTTP 504 after 1 to 2 min | 8 min at 12:23, **43 min** at 15:16 | stops after 20 min and goes on there next scan (`WILBERTS_SWEEP_MAX_SEC`) |
| Any chain that hangs | no limit | after 45 min the scan goes on without it, its yards keep their last copy (`INDEP_WAIT_MAX_SEC`, `INDEP_LATE`) |

- Expected: 36 to 46 min a scan. New cars, the site and the alerts come 20 to 50 min earlier. Compare after the next scans.
- The price: Wilbert's new cars still come with every scan (its "recent" list), but a car that was
  crushed or moved is noticed within about 16 h instead of 6 to 8 h. Fewer requests for a server that is struggling.
- Test: `scraper/test_scan_pace.py`. Next by length: Weller (137 pages at 10 s, 25 min), Fenix photos
  (up to 150 look-ups, 35 min on a day with many new cars).

## 2026-12-24 16:55 UTC (hub) Section and space, order of the rows, scans of the day

- **Pick Your Part signs** (live since the 13:29 UTC scan, looked at 14:57): 71,243 of 71,582 cars name their
  space, in all 60 yards: "Trucks / ROW / DD / Space 1". The pull sheet and "Walk the yard" follow the
  order of a walk. Before, 91 of 292 yards with letters or sections in their rows were sorted by the digits
  alone ("Mix2-25" counted as 225).
- **Pull-N-Save's bot check comes and goes.** Read by the scans of 04:18, 08:23 and 12:23 UTC, refused in the one of
  15:16: the eight yards show the copy of 12:23. In that scan 19 yards came from the last copy (the eight,
  Bevell's Goldsboro, Budget Winter Garden, C&C Greenwood, Chuck & Eddie's Southington, DIY Denmark, Midwest
  Tulsa, Parts Galore Detroit, Recyc-Auto Napierville, Route 34 Auburn, Rupert's Fredericksburg, Sunshine
  Orangeburg): the same group as on 12-24 at 01:23. Their hosts answer HTTP 202 with a check page. Rule 2: we ask in the ordinary way
  each scan, nothing else.
- **Lists that stand still** although they answer: Colorado Auto Englewood since 10-28, S&S Lebanon 12-04, M&M Buffalo
  12-05, Wrench-A-Part Holland 12-10, Youngstown 12-11, Standard Auto Wreckers Toronto 12-12, Meeks Martinsville
  12-16, CP's Dalton, U-Pick-It Flagstaff and Pick Your Part Grand Rapids 12-18. Eighty-six more since 12-23: the
  holidays. The app says so there ("This yard's list has not changed since ..."). Look again after 01-04.
- **Sale days:** in 437 data versions since 10-15 the badges had nothing to show. Pick-n-Pull's event feed answers
  but announces nothing; the other chains publish nothing we may read. Next look 12-29 (scheduled).

## 2026-12-24 20:35 UTC (hub) The faster scan, measured

- First scan with the change of 16:55: started 19:23:47, data on the site 19:57:49, done 20:00:36 UTC: **37 min** (the
  two before it 66 and 87 min).
- Compared with the scan before: 326,239 cars are in both, no yard and no parts list was lost, 302 yards. One yard came
  from its last copy (Meeks Martinsville answered with no cars). The other 18 that were carried at 16:43 answered again.
- The second one: started 20:57:31, data on the site 21:29:21, done 21:32:04 UTC: **35 min**. 327,691 cars, 302 yards,
  none carried from an old copy, no parts list lost, 12 cars gained one, 88 cars now under their right name (`ops/parts.md`).
- BYOT's price list was left alone ("read once a day"). Wilbert's stopped after its 20 min: 53 of 340 name pairs
  read, 6 of them ended in HTTP 504. At that pace one round takes about a day, at a healthy pace (120 a scan) half a day.
  **So the 16 h in the entry above are wrong: a car that left Wilbert's is noticed within 12 to 26 h.** New cars there
  still come with every scan (247 read).

## 2026-12-26 16:25 UTC (hub) One scan, two bot checks: 20 yards from their last copy

- Scan 51967695674 (data 16:01 UTC): the "One moment, please..." page at nine yards (Barry's, C&C, Chuck & Eddie's, DIY
  Denmark, Midwest Tulsa, Parts Galore, Recyc-Auto, Rupert's, Sunshine) and the HTTP 202 page at eleven (the eight
  Pull-N-Save yards, Bevell's, Budget Winter Garden, Route 34). All 20 had been read at 11:22 UTC.
- The ten scans before it (12-25 08:23 to 12-26 10:47 UTC) met neither page once. So it is the known on and off
  ("The nine yards", 12-22): nothing to change, nothing to get around, no mail. A yard that misses more than about
  24 h in a row gets the note to its host.
- Otherwise fine: 329,697 cars at 302 yards, nothing renamed. Six cars without a VIN lost their basics for this one scan
  (`scraper/PARTS_GAPS_2026-11.md` §54).

## 2026-12-29 17:21 UTC (hub) Pick Your Part: no New Year sale announced

- The scan's sale watch found no sale words (`docs/data/sale_events.json`: 0 events, 0 unparsed, updated 12:04 UTC). The look by hand
  (`pyp-probe.yml`, `sales`): no sale on the home page and none on the page of the Sun Valley yard, `/deals` still ends in a 404, all 61
  yards are in their list. Nothing entered in `scraper/sale_events_manual.json`. The sale watch goes on with every scan; a find shows up
  in the daily ops email.
- The scan of 07:23 UTC today met both intermittent bot checks (19 yards carried from their last copy, 330,391 cars published); all
  eight Pull-N-Save yards and the others answered again at 11:23 UTC.

## 2026-12-29 (hub) Idea: say "not out on the rows yet" where the yard's own row says so

- 419 cars at five yards have a row that is no row: A & A Auto Recycling HOLD-A/-B/-TEMP (267), Genesis Metal Recycling "ROW UNPROCESSED
  SECTION" (112), All-N-1 HOLD (23), Chuck & Eddie's Southington "Back Holding" (15), Pick-A-Part Fredericksburg PROCESSING (2). We
  publish them as the yard shows them, with "Row HOLD-B" and "Set out Dec 28", so someone may drive out for a car still on hold.
- Suggestion: the app and the alerts say "Not out on the rows yet" for these instead of a row and a set-out day.
- Genesis writes "ROW" into the field, so its 120 or so other cars read "Row ROW 5"; the reader should drop the word.

## 2026-12-31 (hub) S&W U-Pull, U-Save Lithonia: their own list has stood still since 12-29

- Their site calls its list "stale" (last synced 2026-12-29 12:02 UTC), most likely the holidays: it comes from the yard's daily report. Our
  reader publishes nothing under that flag, on purpose, so the 580 cars of the last good reading (12-31 00:19 UTC) stay on the site, marked as
  not read. It comes back by itself with their next report.
- The last copy is kept for 120 hours, until about 2027-01-05 00:19 UTC; after that the yard would drop off the site. Still stale on
  January 4: tell the owner, who has the contact there (they publish no email address).
- **Back by itself:** their list is current again since the scan of 2026-12-31 17:29 UTC (555 cars). Nothing to do.
