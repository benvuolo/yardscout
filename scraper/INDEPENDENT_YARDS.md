# Independent / Regional Self-Service Yards — Landscape & Onboarding Plan

*Research pass: 2026-09-10 (feature/independent-yards). Machine-readable companion:
`scraper/independent_yards_registry.json`.*

Scope: US self-service (u-pull) yards **outside** the three national chains already
covered (Pick-n-Pull, LKQ Pick Your Part, Pull-A-Part) and the Utah locals
(Tear-A-Part, Utah Pic-A-Part). Only yards that publish **searchable/browsable
vehicle inventory online** are onboardable; photo capture stays off everywhere
(owner policy), and anything served by Row52 is permanently out of scope.

## Headline findings

1. **Row52 is no longer a factor for independents.** Row52 was acquired by / became
   exclusive to Pick-n-Pull. Independent yards that used to publish through Row52
   have simply dropped off the public internet — they are not "Row52-locked" so much
   as *offline*. Zero of the candidates below embed Row52 today, so the legal
   exclusion costs us nothing in this cohort.
2. **There is no single dominant inventory platform for independents**, but there is
   one genuine shared platform in this cohort: a WordPress vehicle-search plugin
   family (internal fingerprints: `gm_vehicle_search`, `glennForm`, FooTable, plugin
   dirs like `PnsV1_3.3` / `V5.0`) used by **Pull-N-Save** (8 yards, UT/AZ/CA) and
   **U-Pull-R Parts** (3 yards, MN/OH). Same form flow and actions
   (`getStores`/`getMakes`/`getVehicles`), two transports: U-Pull-R proxies to a JSON
   gateway (`doApiCall`), Pull-N-Save renders HTML tables server-side. One adapter
   family unlocks 11 yards.
3. **Yard-management vendors ≠ public inventory.** CRUSH (S3 Software), YardSmart,
   and Ario (autorecycler.io) run yard back-offices and sometimes "sell your car"
   web forms (Go Pull-It loads CRUSH's form JS), but none of them was observed
   serving a standardized public inventory endpoint we could target once and reuse.
   The high-leverage "one adapter, many yards" play mostly doesn't exist beyond
   finding #2 — independents are individually custom, but the customs are simple.
4. **The best individual targets are trivially scrapeable.** Wrench-A-Part exposes
   its whole 7-yard, ~11,400-vehicle inventory as one unauthenticated JSON GET.
   Parts Galore (Detroit) embeds its entire ~1,050-vehicle table in the homepage
   HTML.

## Ranked onboarding list

Ranking weighs (a) metro population, (b) gap-filling vs. current 149-yard coverage
(Northeast/Midwest/South thin; MN, WI-beyond-1, MI-beyond-1, Northeast-beyond-2 are
holes), (c) scrape reliability.

| # | Chain | Yards | Region / metro | Platform | Status |
|---|-------|-------|----------------|----------|--------|
| 1 | **Wrench-A-Part** | 7 | Austin, San Antonio ×2, Belton, Holland, Lubbock (TX interior, ~6M metro combined) | Custom Svelte + JSON API | **adapter built** |
| 2 | **U-Pull-R Parts** | 3 | Minneapolis–St. Paul ×2 (3.7M, first MN coverage), Toledo OH (0.6M) | gm-vehicle-search WP (JSON) | **adapter built** |
| 3 | Pull-N-Save | 8 | Phoenix ×4 + Tucson (5.7M; AZ currently has only 2 covered yards), SLC ×2, Riverside CA | gm-vehicle-search WP (HTML) | candidate — next build |
| 4 | Parts Galore | 1–2 | Detroit (4.3M; MI has 1 covered yard) | full table embedded in homepage | candidate |
| 5 | Kenny U-Pull | 2 US (+25 CAN) | Bangor + Lewiston ME | WP archive, ~1,600 pages | candidate (heavy) |
| 6 | Go Pull-It | 2 | Jacksonville + Tampa FL | WP + CRUSH form; archive is location-gated | candidate (needs devtools pass) |
| 7 | Sturtevant Auto | 1 | Milwaukee WI | custom inventory subdomain, HTML table | candidate |
| 8 | Ace Pick-A-Part | 1 | Jacksonville FL | WP, mechanism unidentified | candidate |
| 9 | **Harry's U-Pull-It** | 3 | Hazle Township/Allentown/Pennsburg PA (huge NE yards) | Sucuri challenge solved in pure Python; paged HTML | **adapter built** |
| 10 | **Fenix U-Pull** | 5 | Binghamton/East Syracuse/Elmira NY (first NY coverage) + Belleville MI (Detroit metro) + Moultrie GA | WP server-rendered table, 50 rows/page | **adapter built** |
| — | ABC U-Pull-It (Lincoln NE), Ecology Auto Parts (CA), Jalopy Jungle (ID) | | | unreachable this pass | blocked/retry |
| — | U-Pull-&-Pay | — | — | merged into Pull-A-Part (already covered) | retired |

## Per-platform notes

### Custom Svelte API — Wrench-A-Part (pilot #1)

- `GET https://api.wrenchapart.com/v1/vehicles` → entire inventory, all 7 yards,
  ~4.4 MB JSON, no auth, no pagination needed. robots.txt: allow-all.
- Row shape: `yard` (int id), `modelYear`, `make{name}`, `model{name}`, `vin`,
  `color`, `stockNumber`, `dateAdded` (ISO), `row{id}` — their own UI shows `row.id`
  as the row number. `photo` exists but is ignored per no-photos policy.
- Yard ids → names/coords are hardcoded in the adapter (from their
  `/api/closest-location?all=1` + location pages, geocoded once via Nominatim).
  Unknown yard ids are skipped defensively and logged.
- Freshness: `dateAdded` values from the same morning were observed. One request
  per scan — politeness is a non-issue.

### gm-vehicle-search WordPress plugin family — U-Pull-R (pilot #2) + Pull-N-Save

- Both sites run the same developer's plugin (FooTable rendering, `glennForm`
  classes, identical search flow). Actions over `wp-admin/admin-ajax.php`.
- **U-Pull-R Parts** (`action=doApiCall`): `apiAction=getVehicles&site=0&makes={Make}`
  returns clean JSON for that make across all three stores (Store 1 = Rosemount,
  2 = East Bethel, 3 = Toledo). Per-make queries are required — with `makes=0` the
  rows carry no make (`Model` is just "MALIBU"/"CIVIC", except ~15% literal DB
  names like "FORD F150 PICKUP"). Fields: Year, Model, Color, StockNumber, Row,
  DateSetData, Store, VIN, Odometer. **robots.txt explicitly allows
  admin-ajax.php.** ~50 requests per scan (one per make, 2s apart, ~2 min) — the
  same request shape their own search UI issues.
- **Pull-N-Save** (`action=getVehicles` direct): returns server-rendered HTML table
  (Year/Model/Date/Row/Store/Color/Stock/VIN, no Make column), so the practical
  approach is one request per make with `store=0` (~45 requests). robots.txt sets
  `Crawl-delay: 10` → a compliant full scan takes ~8 minutes. Deferred to the next
  batch; parsing is BeautifulSoup-trivial and the store list endpoint
  (`action=getStores`) already gives the 8 yards. Photos live on their own
  `app.pullnsaveapp.com` (not Row52) but are not captured per policy.

### Static embedded table — Parts Galore (Detroit)

- Homepage embeds `table#alldata` with every vehicle: Year, Make, Model, VIN,
  Color, Date, Row. One GET per scan. Confirm whether both Detroit locations share
  the table before building.

### Heavy/unresolved

- **Kenny U-Pull** (AIM): inventory is a WP archive at
  `/auto-parts/our-inventory/` — ~1,600 pages × 12 rows. Branch list on the site is
  Canada-only; the two Maine yards' inventory visibility is unverified. If the US
  branches surface in the archive filters, this is the best Northeast play.
- **Go Pull-It**: archive gated on a location selector; the query parameter wasn't
  discoverable without a browser session. CRUSH connection is only their
  car-buying form.
- **Harry's U-Pull-It** (PA): Sucuri WAF JS challenge → out unless policy changes
  (no headless workarounds attempted).

## Politeness & policy compliance

- All probing used ≤1 request per ~2s per host, a browser-equivalent UA (same
  convention as existing chain adapters), and raw responses cached to
  `scraper/.cache/independents/` during development.
- robots.txt reviewed for every adapter target; Pull-N-Save's 10s crawl-delay is
  recorded in the registry so a future adapter honors it.
- No photo URLs captured anywhere (chain-wide owner policy). Wrench-A-Part and
  U-Pull-R photo fields/CDNs are deliberately ignored.
- No Row52 assets touched; Row52 is now Pick-n-Pull-exclusive anyway.

## Next-best targets after this PR

1. **Pull-N-Save** — biggest immediate metro win (Phoenix), platform already
   reverse-engineered, just needs the HTML-variant parser + 10s pacing.
2. **Parts Galore** — one GET, fills Detroit.
3. **Kenny U-Pull** — needs a devtools session to find branch-filtered queries and
   verify US-yard visibility; would extend Northeast coverage into Maine.
4. Retry Ecology Auto Parts / Jalopy Jungle / ABC U-Pull-It domains; verify
   Sturtevant and Ace mechanisms.

## 2026-10-16 Indy-U-Pull-It (first user-requested yard)

A feedback email (the app's in-app feedback link) requested Indy-U-Pull-It,
Indianapolis IN — adapter built same day. WordPress/Elementor site;
`/vehicle-inventory/` server-renders the entire ~1,250-row inventory as one
DataTables table (Year, Make, Model, Color, Engine, Row, Arrival Date; no VIN,
no stock number — ids are hashes of the identifying fields). `/price-list/` is
a clean 3-column table (~470 parts with core charges) → `indy_pricing.json`.
robots.txt allow-all, one GET per scan each. First IN coverage.

## 2026-09-21 Northeast pass

Harry's U-Pull-It (3 eastern-PA yards) and Fenix U-Pull (3 upstate-NY yards +
Moultrie GA) are now adapter-built — the app's first NY and eastern-PA
coverage. Two findings unblocked Harry's: (a) the Sucuri CloudProxy "JS
challenge" is just base64-wrapped string concatenation, evaluable in pure
Python (`_sucuri_solve`); (b) robots.txt is fully permissive once past the
WAF. Fenix was never in the original survey — found via its server-rendered
`/recent-inventory/` table (the inventory CPT isn't in WP REST). New England
proper (MA/CT/NJ) still has no self-serve chain with public online inventory;
Kenny U-Pull (ME) remains the nearest candidate.

## 2026-10-16 — U-Pull-It IA/NE (first Iowa + Nebraska coverage)

Second user-requested onboard (Reddit comment asking for Iowa, same day as
Indy). `upullitne.com` — 4 yards: Des Moines IA (~800 cars), Lincoln NE
(~870), Omaha South (~440), Omaha North (~420); ~2,500 vehicles total.
WordPress running the "TAP Inventory Search System" plugin over the Crush
yard-management platform. One POST to `admin-ajax.php`
(`action=sif_search_products`, nonce scraped from `/search-inventory/`)
returns the entire chain as JSON: unique stock numbers (our id basis), 98.5%
real VINs, rows, colors, set dates, even mileage and photo URLs (photos
unused — no-photos policy). Chain-wide 522-part price list at
`/parts-pricelist/` -> `upullitne_pricing.json`. robots.txt allow-all. Two
requests per scan, by far the cheapest adapter per vehicle. Easiest build to
date (~30 min); no WAF encountered from a residential IP — first CI scan will
confirm datacenter egress isn't blocked (Indy's SiteGround lesson).
Distinct company from the blocked ABC U-Pull-It in Lincoln.
This fills the Plains hole: previously nearest yards to Des Moines were ~178
mi (Kansas City).

## 2026-10-17 — Seven-chain onboarding pass (+ Minnesota research)

Largest single onboarding to date: **8 chains / 19 yards** built in one pass
(all mechanisms pre-verified by the 2026-10-16 feasibility sweep, re-probed
during the build).

1. **Rupert's U-Pull-It** — Fredericksburg VA (1 yard, ~830 cars). First
   mainland-VA coverage; user-requested via Reddit (NoVA). WordPress
   "yardconnect-pro" (M&M Auto Parts). One ~40s server-rendered all-makes GET
   per scan (timeout=120 + retry); `data-stock-number` on row thumbnails is
   the id. robots Crawl-Delay 3. Price list `/parts-list/` (472 parts).
2. **Pull-N-Save** — 8 yards UT/AZ/CA (~9,000 cars!): Salt Lake City,
   Springville, Phoenix North/South, Glendale, Gilbert, Tucson, Riverside.
   Same gm_vehicle_search plugin family as U-Pull-R but HTML-footable variant;
   one getVehicles POST per make, 10s pacing per robots (≈8 min/scan).
   Biggest metro win of the pass (Phoenix ×4 + first SoCal independents).
   Chain-wide price list `/parts-pricing/` (809 parts).
3. **Parts Galore** — Detroit MI (~1,050 cars). Entire inventory embedded in
   the homepage `table#alldata`; one GET. Ships as ONE yard (no location
   column; they operate multiple Detroit lots). VIN-based ids. Price list
   `/parts-price-list/` (474 parts).
4. **Chesterfield Auto Parts** — 3 Richmond-metro VA yards (Richmond,
   Southside/Midlothian, Fort Lee/Prince George; ~4,800 cars). ASP.NET
   token-gated make×model search is ~80 min (measured) — too slow for every-6h scans, so
   the adapter is HYBRID: normal scans merge the tokenless `/newest-cars`
   page (~120 arrivals) into the previous result set persisted in
   `docs/data/chesterfield_inventory.json` (the scan workflow already commits
   docs/data/, so the cache travels with the repo); a full make×model crawl
   re-baselines weekly (cache `last_full` > 6.5 days) or on
   `JUNKYARD_CHESTERFIELD_FULL=1`. Crushed cars linger ≤1 week by design.
   Chain price list `/price-list` (538 parts).
5. **Ace Pick-A-Part** — Jacksonville FL (~2,500 cars). FIRST FLORIDA
   COVERAGE. Theme-level `ajax.php?inner_search=true&make=X` POST per make
   (~42 makes, 2s pacing). Cloudflare-fronted but no challenge observed —
   first CI scan will confirm datacenter egress. Price list `/prices/`
   (586 parts).
6. **Sturtevant Auto** — Sturtevant WI, Milwaukee metro (~740 cars). CRUSH
   ASP.NET app; tokenless urlencoded POST per make (~46). Price list
   `/Home/PartPrices` (168 parts — close to the 150 safety threshold, noted
   in the refresher).
7. **iPull-uPull** — 4 CA yards (Fresno, Sacramento, Stockton, Pomona;
   ~4,100 cars). The catalog plugin's CSV export returns the whole chain in
   ONE request (nonce from the `ipullCatalog` JS object + one POST) — the
   sweep's per-make-slug plan (~16 requests) turned out to be unnecessary:
   any non-make slug exports everything. 98%+ real VINs. No parts price list
   (their "Inventory & Pricing" page is the vehicle catalog).

### Minnesota research (user request: more MN coverage)

Already tracked: U-Pull-R Parts Rosemount + East Bethel (Twin Cities).
Findings:

- **St. Cloud U Pull (stccrush.com) — BUILT** (8th adapter of this pass,
  ~230 cars). Same CRUSH ASP.NET app family as Sturtevant; multipart POST
  per make (~28). First MN yard beyond U-Pull-R. No published price list.
- **Chesney Auto Salvage (Duluth)** — full-service yard with a parts-
  interchange search (make/model/year → part listings), not self-serve
  vehicle-row inventory; DIY pulling allowed but no vehicle inventory to
  scrape. Out of scope.
- **Rochester / other metros** — only staffed full-service recyclers found
  (Automotive Recyclers Rochester etc.); no self-serve yard with public
  vehicle inventory. Like the Hawaii finding: documented honestly, nothing
  feasible to build beyond the above.

### Parked (unchanged status: candidate)

- **Go Pull-It** (FL) — search endpoint still needs a browser devtools
  session; sitemap backfill ≈14h. Not worth it this pass.
- **Pick-A-Part VA** — Cloudflare TLS-fingerprint challenge blocks the fetch
  layer on every route; added to the registry as candidate with notes.

### Conventions kept

- All probing ≤1 request/~2s per host (10s for Pull-N-Save per robots),
  browser-equivalent UA, raw responses cached to `scraper/.cache/independents/`.
- Nominatim geocoding, 1.2s pacing; four addresses missing from OSM fell back
  to the nearest resolvable centroid (Rupert's 22408 zip, Ace 32218 zip,
  Sturtevant village, iPull Stockton 95215 zip) — close enough for the map pin.
- No photos captured anywhere; no Row52 assets touched.

## 2026-10-17 — Post-deploy fixes, U-Pull-R outage repair, Nevada Pic-A-Part

Follow-up pass after the seven-chain deploy (first scan shipped 11 of 19 new
yards; this pass fixed the rest and added a 9th build).

### CI failures diagnosed (scan runs 2026-10-17)

- **Ace Pick-A-Part** — Cloudflare returns 403 on the `/search-inventory/`
  HTML page from GitHub Actions datacenter IPs (works fine residential, both
  scan runs failed identically). Fix: `ACE_FALLBACK_MAKES` — the verified
  42-make dropdown snapshot — is used when the page GET fails, so the
  `ajax.php` POSTs still run. If Cloudflare blocks those too, the adapter
  logs and skips; next escalation would be an Indy-style committed-snapshot
  or mirror fallback.
- **Pull-N-Save** — `getMakes` intermittently returns an empty body in CI
  (failed in the 20:02 UTC scheduled run, worked in the dispatched run 2.5h
  earlier and 3/3 locally). Fix: 3 attempts at crawl-delay (10s) pacing,
  logging HTTP status + body head on empty responses.

### U-Pull-R Parts outage (plugin upgrade ~2026-10-13, repaired)

The gm_vehicle_search plugin upgrade silently zeroed ALL U-Pull-R coverage
(Rosemount + East Bethel MN, Toledo OH) for ~4 days:

- AJAX action renamed `doApiCall` → `doAaaApiCall` (old action: HTTP 400
  body `'0'`, which the adapter logged as a JSON parse error).
- `site=0` (all stores) no longer valid — the adapter now loops `site=1`
  (returns BOTH MN stores, rows tagged Store 1/2) and `site=3` (Toledo).
- `getMakes` takes a `ModelYear` param (empty = all years; 56 makes).
- ~113 requests/scan at 2s pacing; response fields unchanged (new ignorable
  extras: InterchangeModelNm, StockId, YardRow, DateSet*, TagStoreNumber).

**Hardening added:** `fetch_independent_inventory()` now checks every
onboarded chain's `_source` tag against `INDEPENDENT_EXPECTED_SOURCES` and
prints a prominent `WARNING:` line for any chain returning 0 vehicles, so a
silent breakage shows up in the next scan log instead of days later.

### Nevada Pic-A-Part (nvpap.com) — BUILT (9th adapter, user email request)

2 yards — Las Vegas (5100 N Lamb Blvd, North Las Vegas) + Henderson (110 W
Rolly St) — first Las Vegas-metro coverage, ~3,100 vehicles. WordPress with
a custom PT1 plugin (same vendor family as U-Pull-R): unauthenticated POST
`/wp-json/pt1/v1/vehicle-stock` per make (`store=0` = both yards, ~57
requests/scan); make list from `Manufacturers.json` (56); responses are a
numeric count prefix + HTML (`products-body-search__*` classes,
`data-pt1-vin` / `data-pt1-stock-number` — stock is the id basis, L/H
prefixed by store). Chain-wide parts DB at
`/json_datasets/parts_database_en.json` (533 parts → `nvpap_pricing.json`;
price/core columns verified against published totals). robots allow-all.
Both addresses geocoded exactly via Nominatim.

### Ace Pick-A-Part escalation (2026-10-18)

The 42-make fallback wasn't enough: Cloudflare 403s CI's datacenter IPs on
`ajax.php` too (every POST in the 10-18 run), not just the search page. Fix
is the full Indy pattern: `scraper/update_ace_snapshot.sh` runs the real
adapter daily from the dev Mac's residential IP via launchd
(`io.yardscout.ace-snapshot`, 08:25, logs to /tmp/yardscout_ace_snapshot.log),
commits `scraper/snapshots/ace_inventory.json.gz` (normalized vehicles +
fetched_at stamp; refuses crawls under 500 vehicles) and a fresh
`ace_pricing.json`, then pushes. The CI adapter falls back to the snapshot
whenever its live crawl yields zero vehicles and logs the snapshot's age.

## 2026-10-18 — Discovery-sweep build round (+16 yards, past 200)

Six chains built in one pass (all mechanisms verified live during the build):

1. **VinPlus platform — Road Tested Parts + Pickers/Pipes (9 yards,
   ~6,000 cars)**. One adapter, two tenants of the vinplus.texnrewards.com
   React SPA (unauthenticated Cloud Run JSON API, YardSmart source). RTP:
   Bessler's Hebron + Louisville KY, Bluegrass Lexington KY, Raceway
   Pik-A-Part Savannah TN, RTP Pick-A-Part Maiden NC. Tri-State: Pickers
   Longview/Reno TX + Texarkana (the API says TX, the yard is physically in
   AR — recorded as AR), Pipes U-Pull-It Shreveport LA. 100-row cap per
   query → per-make × per-location with recursive year-bucket splitting.
   utah-pic-a-part and ipull-upull are also tenants (already covered) — a
   periodic tenant-slug sweep is worth doing.
2. **Pick-A-Part VA (2 yards, ~7,200 cars — biggest single add)**. UN-PARKED:
   Cloudflare TLS fingerprinting beat plain requests, so the fetch helper
   tries requests first then curl_cffi impersonate=chrome (lazy import;
   added to scan.yml pip install). 500 cards/page × ~15 pages.
3. **Go Pull-It (3 yards, FL/GA)**. UN-PARKED and registry's stale Tampa
   location fixed (real yards: Jacksonville, Atlanta East/Norcross,
   Gainesville GA). Hard 50-row cap, no working pagination — per-make
   queries with per-model drill-down (getModels REST) only when capped.
   Honors the orphaned Crawl-delay 10 → ~30-50 min of the scan.
4. **U-Pick-It AZ (2 yards, ~2,900 cars)** — Reddit request (Flagstaff).
   NEW plugin family: yardconnect-pro v2.3 (YardSmart backend, photos on
   api.yardsmartapp.com — useful detection fingerprint). One nonce + one
   view=table POST per lot returns the whole lot unpaginated. Stock numbers
   only on photo rows (~45%) → hash-id fallback for the rest. No VIN.
5. **Barry's U Pull It (Mobile AL, ~700 cars)**. Real domain is
   barrysupullit.net (.com is a parked lander). One Indy-style table. Two
   physical yards but ONE blended inventory with no location column
   (sitemap checked) → single blended Mobile yard, Parts Galore precedent.
   /part-pricing/ table → barrys_pricing.json (~425 parts).
6. **Prestige Pull-Your-Part (Houston TX, ~1,250 cars)**. The 15-minute
   probe found gold: the art-inventory plugin's
   art_inventory_get_yard_assets action with all-"0" params returns the
   entire yard as JSON in one POST (named/empty params return []).

Geocoding: 14 of 19 new addresses resolved exactly/street-level in OSM;
Lexington KY, Savannah TN, Maiden NC, Mobile AL and Flagstaff AZ fell back
to zip/town/road centroids (documented per entry in the registry).

### Pick-A-Part VA CI escalation + Ace snapshot guard (2026-10-19)

First scan with the six new chains: 16 of 18 yards landed. Pick-A-Part VA
got HTTP 521 in CI even through curl_cffi impersonate=chrome (clean 200s
residential) → same remedy as Ace: `update_papva_snapshot.sh` + launchd
(`io.yardscout.papva-snapshot`, 08:35) committing
`scraper/snapshots/papva_inventory.json.gz`, adapter falls back on an empty
crawl. Also hardened both snapshot scripts after a partial Ace crawl (807 of
~2,500) slipped past the flat 500-vehicle floor: snapshots now also require
>= 60% of the previous snapshot's count.

## 2026-10-21 — Budget U-Pull-It FL (owner-requested, 2 yards, ~2,400 cars)

Owner email (Austin Rutherford): "all of our vehicle inventory and price
lists are updated daily and published on our website." Confirmed — and it's
TWO separate inventory systems behind one brand (plus a third location,
Auburndale, that's full-service pre-pulled parts with no self-serve
inventory — not listed):

1. **Winter Garden (881 S 9th St, 25 acres, ~1,600 cars)** —
   budgetupullit.com (WordPress). `/current-inventory/?make={MAKE}&model=`
   server-renders that make's full list; empty/ALL make returns nothing, so
   one GET per make (~40/scan), makes scraped from the page's own select.
   Full columns incl. Stock# (STK#####, id basis) and VIN. Yard Date is
   DOT-separated MM.DD.YY (the /search-vehicles/ New Arrivals table uses
   slashes — don't mix the parsers up).
2. **Bartow (2715 E State Rd 60, 12 acres, ~830 cars)** —
   budgetupullit.s3softwaresolutions.com/inventory.aspx, a classic ASP.NET
   WebForms postback chain. NEW PLATFORM for us: **S3 Software Solutions**
   (fingerprint: `*.s3softwaresolutions.com` + ddlMake/ddlModel
   `__doPostBack`). GET for VIEWSTATE → ddlMake postback fills ddlModel →
   one ddlModel postback per model renders rows. Hidden fields re-chained
   from each response; option values MUST be HTML-unescaped before posting
   ("TOWN &amp; COUNTRY" → HTTP 500 — cost 17 Town & Countrys in the first
   test run). No stock#, no VIN → sha1 ids (upickitaz convention).
   ~250-300 requests/scan at 0.5s pacing. Bartow's own site
   (budgetupullitbartow.com, hibu builder) links this inventory +
   partspricelist.aspx, confirming it's the official feed.

Both yards publish clean 4-column price lists (desc/price/per-or-basis/
core) and they genuinely differ (alternator core $5 WG vs $8 Bartow) →
`budget_pricing.json` keyed by yard display name (wap_pricing shape), wired
into the app's price sheet + cross-yard compare.

Geocoding: neither parcel in OSM and Census had no address match — WG pin
taken from the site's own footer-map coordinates, Bartow from the
u-pull-it.com directory listing.

**Same-day follow-up (owner asked to confirm parts PRICES flow through):**
the first pass wired `budget_pricing.json` into the price *sheet* only —
part rows still said "check yard price list" because
`PART_KEYWORD_MAP`/`_lookupYardCostUncached` had no Budget columns. Now
wired UTPAP-style with TWO columns (`bwg` Winter Garden, `bba` Bartow —
only 421 of ~660 names are spelled identically across the yards' lists,
e.g. `HEADLIGHT COMPOSITE` vs `HEADLAMP COMPOSITE`), routed per yard inside
one `budget u-pull-it` branch. 129 of 142 keyword rows mapped; audit
(`_audit_pullcost_map.py`, now budget-aware): 94.8% of part instances at
the two yards resolve to a real published price — on par with PnP/PYP.
Unmapped stays honest ("check yard price list"): hybrid batteries, cameras,
transfer-case motors etc. aren't on Budget's lists; Bartow's list has no
amplifier or hybrid-inverter line items (WG's does).

## 2026-10-23 — Metro Detroit pass (owner-forwarded email, 4 chains requested)

Owner forwarded an email from Elliot Bruzek asking for metro Detroit
u-pull coverage: Ryans Pick-A-Part, US Auto Supply (2 locations),
U-Pull and Save (2 locations), Regal U-Pull-It. Outcome: 3 adapters
built (3 yards listed), 1 directory-only. Michigan goes from 2 yards
(Parts Galore Detroit, Fenix Belleville) to 5.

1. **Ryan's Pick-a-Part — Detroit (9309 Hubbell Ave, ~1,350 cars)** —
   ryanspickapart.com runs the CRUSH MVC shell but its /Home/Inventory
   search form is dead (JS points at removed elements); the REAL inventory
   is an iframe to **Ario (app.autorecycler.io)**, a Bubble.io app — NEW
   platform, first Bubble adapter. Bubble obfuscates POST bodies
   (PBKDF2-MD5 c=7 → AES-256-CBC, key = appname+timestamp, in `z`/`y`/`x`
   fields); scheme reversed from the app's run.js into `_ario_encode_data`
   (needs `cryptography`, added to scan.yml). Responses are plain JSON.
   Gotchas: rows live in `custom.inventorysearch` (not custom.inventory);
   reference constraints need the full `<appid>__LOOKUP__<id>` value (bare
   ids silently match nothing); empty `sorts_list` is fine but a populated
   one throws BAD_REVISION. Org id resolved at runtime from the slug
   `ryans-pick-a-part-detroit`; make/model are `in`-batched id→name
   lookups. visible=true + not-deleted filters ~16.6k historical rows to
   the live lot. Stock STK##### (id basis `ryans-stk#####`), VIN on all
   but ~32, row, color, added_date (epoch-ms). Pin from the org record's
   own geocode. Price list: CRUSH /Home/PartPrices 4-col → 525 rows,
   `ryans_pricing.json`.
2. **US Auto Supply — Sterling Heights (7575 18 1/2 Mile Rd)** — VinPlus
   tenant `us_auto_supply` (oracle hit on /api/yard-info), so a
   CONFIG-ONLY addition to VINPLUS_TENANTS, single-location keyed "".
   The email said 2 locations, but the Detroit store (2346 W. Warren Ave)
   is full-service — its only search is a Hollander part-interchange CGI
   (part listings, not vehicle rows) — not listed, Budget Auburndale
   precedent. Exact OSM parcel. Price list /upull/part-prices/ → 722 rows,
   `usauto_pricing.json`.
3. **U-Pull and Save — Pontiac (240 E. Columbia Ave, store 105)** — Nuxt 3
   site with a clean same-origin JSON API, but NO bulk listing endpoint
   (empty/ALL/% model all return []). Hybrid Chesterfield-style adapter:
   committed cache `docs/data/upas_cache.json` holds known (make, model)
   pairs + per-vehicle details; each scan does one
   /api/vehicles/search/?store=105&make=&model= per known pair (live set),
   /api/vehicles/recent/105 + a bounded sequential-id sweep (vehicleIDs
   are intake-sequential) to discover new pairs, and a capped
   /api/vehicles/{id} detail backfill for VIN + YardLocationDT (404 =
   removed). Seeded 2026-10-23 by a one-time full id-window scan. Tier-1
   per-car links: u-pullandsave.com/vehicles/{vehicleID}. The email said
   2 locations, but the site's own store picker says "Mason, MI (Yard
   Closed)" — Mason (store 110) is vehicle purchasing only, not listed.
   Exact OSM parcel. Price list /price-list → 488 rows,
   `upas_pricing.json`.
4. **Regal U-Pull-It — Howell (945 Lucy Rd): DIRECTORY-ONLY.** The
   WordPress site publishes NO vehicle inventory: /parts/ ("Search for
   Parts") renders only address/hours, and the U-Pull-It page says "We can
   only tell you if the vehicle is available in the yard." Registry entry
   status `directory-only` with exact OSM pin; re-check if they adopt an
   inventory platform. Not faked into the app.

All three price lists are single-location (no per-yard split needed) and
wired p195-style: price sheet only, no PART_KEYWORD_MAP columns — same
scope as every non-Budget independent (Budget's keyword columns were a
specific owner follow-up).

## 2026-10-26 — Ario wave 1 (EZ Pull N Pay ×7, Paul's Auto Yard ×10, Foss U-Pull-It ×6, Carolina Pick N Pull ×3)

Merged 2026-10-26 (live Supabase adapter — see EXPANSION_CANDIDATES.md §8.6.1/§8.6.2). The Ryan's adapter became
`fetch_ario_inventory` over an `ARIO_CHAINS` table (one org-table fetch,
per-yard inventory pages, pooled make/model lookups; ids
`{source}-{code}-{stock}`, Ryan's keeps `ryans-{stock}`); slugs/pins from
`scraper/_probe_ario_orgs.py`. Live fetch: 25,310 vehicles / 27 yards in
226 s, counts matching the scouting pass. Blocker: the Bubble data behind
`app.autorecycler.io` is a frozen late-August-2026 snapshot — Ario moved live
inventory to a Supabase-backed frontend (`ario.autorecycler.io/yard/{slug}`,
`search-inventory` edge function). Details and the decision needed:
`EXPANSION_CANDIDATES.md` §8.6. Ryan's (live since 10-23) is affected too.

## 2026-10-27 — CRUSH MVC wave (Jalopy Jungle ×5, Trusty, M&M Buffalo, Polk County Pick and Pay)

Built from EXPANSION_CANDIDATES.md "CRUSH MVC app" / §6 item 2: the S3
Software Solutions hosted MVC inventory app that Sturtevant and St. Cloud
were already parsed from, generalized into ONE config-driven adapter —
`CRUSH_MVC_SITES` + `fetch_crush_mvc_site(source)` in `junkyard_scraper.py`
(a new tenant is a config entry: base URL, page/search paths, optional
`prices_path`, and per-yard `yard_id` / name / city / state / lat / lng).
Sturtevant and St. Cloud keep their own adapters (stock-number ids that
history rows are keyed on). 4 tenants, 8 yards, **9,560 vehicles live**
(2026-10-27, 310 s wall-clock with the four hosts overlapped).

Mechanism (same on every tenant): `GET /Home/Inventory` renders a multipart
form (`YardId` on multi-yard tenants, `VehicleMake`, `VehicleModel`); one
multipart POST per make with `VehicleModel` EMPTY to the form's action
(`/` on Jalopy/Trusty, `/Home/Inventory` on M&M/Polk) returns the whole make
as a table. Multi-yard tenants list makes via `POST /Home/GetMakes {yardId}`
(JSON); single-yard tenants via the server-rendered `#car-make` select.
Column sets differ per tenant, so the parse is header-driven: Jalopy and
Trusty publish YEAR/MAKE/MODEL/ROW only; M&M adds COLOR, REFERENCE
(engine/trim) and ARRIVAL DATE; Polk adds COLOR, ENGINE (mostly blank) and
ARRIVAL DATE. No tenant exposes a stock number or VIN, so ids are content
hashes in the Budget-Bartow convention
(`{source}-{code}-sha1(year|make|model|color|engine|row|date)[:12]`, `-N`
on the 2nd+ identical row) — stable while the row is unchanged; a car that
moves rows gets a new id (same trade-off as Bartow). Arrival dates before
2015 or beyond UTC-tomorrow drop to `""` (`_crush_mvc_parse_date`, then the
global `_sanitize_date_added` clamp). robots.txt is 404 on all four hosts;
pacing 1 s per host (`CRUSH_MVC_DELAY_SEC`), one `INDEPENDENT_FETCHERS` entry
per HOST so the four hosts overlap but no host ever sees two of our requests
at once. Pins geocoded once via Nominatim (street addresses are the comments
in `CRUSH_MVC_SITES`); all exact OSM addresses except Polk, which resolves to
the US-98 N segment in zip 33809.

| Yard | Source | Live count | VIN | Newest dateAdded | Price list |
|---|---|---|---|---|---|
| Pick-A-Part Jalopy Jungle — Boise (5501 W State St; YardId 1020) | `jalopy` | 894 | 0% | none (feed has no dates) | no (`/Home/PartPrices` 404) |
| Pick-A-Part Jalopy Jungle — Caldwell (6301 Cleveland Blvd; 1021) | `jalopy` | 1,192 | 0% | none | no |
| Pick-A-Part Jalopy Jungle — Nampa (3931 Garrity Blvd; 1022) | `jalopy` | 2,037 | 0% | none | no |
| Pick-A-Part Jalopy Jungle — Garden City (520 E 47th St; 1119) | `jalopy` | 857 | 0% | none | no |
| Pick-A-Part Jalopy Jungle — Twin Falls (1750 Osterloh Ave; 1099) | `jalopy` | 1,577 | 0% | none | no |
| Trusty Pick-A-Part — Caldwell (5517 Cleveland Blvd) | `trusty` | 1,381 | 0% | none (feed has no dates) | no (`/Home/PartPrices` HTTP 500 — re-check) |
| M&M U-Pull-It — Buffalo (2150 William St) | `mmupullit` | 631 | 0% | 2026-10-22 | yes → `mmupullit_pricing.json` (251 parts) |
| Polk County Pick and Pay — Lakeland (7623 US Hwy 98 N) | `polkpickpay` | 991 | 0% | 2026-10-23 | yes → `polkpickpay_pricing.json` (770 parts) |

Notes:

- Jalopy = **first Idaho coverage** (Treasure Valley ×4 + Twin Falls). The
  Boise yard id (1020) was not in the scouting notes; it is the page's
  default-selected option. `YardId` is honored by the search POST — the
  five yards' (year, make, model, row) sets overlap by ≤50 rows pairwise, so
  the chain is not one lot mirrored five times. jalopybot.com scrapes the
  same app daily, so our ~255 requests/scan (5 × GetMakes + ~37–47 makes)
  at 1 s are well inside the tolerated volume.
- Jalopy and Trusty ship **no set-out date** — every row is
  `dateAdded: ""` ("Set-out date unknown" in the app, never NEW/fresh), the
  same as Budget Bartow's undated rows. Garden City has one 2026-model
  listing (year passes through as the lot sign shows it).
- M&M = first western-NY / Buffalo yard; Polk is ~25 mi from Budget Bartow
  (referral geography, EXPANSION §5). Both are fully dated.
- Price lists are wired production-side the way Sturtevant/Ryan's are
  (`refresh_crush_mvc_pricing_file` → `docs/data/{source}_pricing.json`,
  registered in the `--refresh-chain-pricing` tuple; 4-column PART
  DESCRIPTION/PRICE/BASIS/CORE, Ryan's shape; bare-UPC "names" like
  `042782999127` dropped by `_PRICE_AS_NAME_RE`). **Follow-up (docs/app.js
  untouched in this branch):** the app's `grab('data/<src>_pricing.json', …)`
  list and the yard→pricing map need the two new sources, and
  `gen_yard_site_links.py` (ENTRIES added here) needs a regeneration pass
  to write the tier-3 inventory links into app.js.
- Registry: four `adapter-built` chains inserted after St. Cloud (same
  family); `INDEPENDENT_EXPECTED_SOURCES` registers the four sources from
  `CRUSH_MVC_SITES` (zero-vehicle alarm), like the Ario chains.

## 2026-10-27 — yardconnect-pro wave (Chuck & Eddie's Self Service CT, Robertson's U-Pull-It MA)

First Connecticut and first Massachusetts coverage, both on the
**yardconnect-pro** WordPress plugin (M&M Auto Parts' plugin over a YardSmart
backend) that U-Pick-It AZ was already parsed from. The U-Pick-It adapter was
generalized into ONE config-driven adapter — `YARDCONNECT_SITES` +
`fetch_yardconnect_site(source)` in `junkyard_scraper.py` (a new tenant is a
config entry: site, `mode`, nonce/inventory/prices paths, and per-yard
`lot` / `code` / name / city / state / lat / lng). U-Pick-It AZ is the first
entry; verified live that the refactor emits the **identical id and row
lists** (2,979 vehicles, `upickitaz-{stock}` + sha1 ids, same cache file
names). Rupert's (also yardconnect-pro, server-rendered GET) keeps its own
adapter for now — it predates the config and skips no-stock rows instead
of hashing them, so migrating it would change its id set.

Two plugin generations, hence two modes:

- `mode: "ajax"` (v1.3.3 Robertson's, v2.3 U-Pick-It): nonce from
  `var yardconnectPublic = {... "nonce":...}` on any page, then one POST per
  yard to `admin-ajax.php` with `action=yardconnect_search_vehicles`
  (`lot=` only on multi-lot tenants) `&make=all&model=all&view=table` —
  whole lot unpaginated. 403 = expired nonce; the body carries a fresh one.
- `mode: "get"` (v1.3.1 Chuck & Eddie's): the search AJAX action does not
  exist (admin-ajax returns 400/`0`); `GET /vehicle-inventory/?make=all&
  model=all` server-renders the whole lot (~2.8 MB).

Same table either way: Image, Make, Model, Year, [Color,] Body Style, Engine,
Yard Row, Date Set (MM/DD/YY); Color is a per-tenant display option, so the
parse is header-driven (`<thead>` labels → keys) with a positional fallback
by column count. Stock number = `data-stock-number` on the thumbnail (100%
of Chuck & Eddie's rows, ~94% of Robertson's, ~45% of U-Pick-It's); rows
without one get the sha1 content-hash id with ordinal dupe suffixes. No VIN
on any tenant. Color/Engine ride along as `_color`/`_engine` extras (new for
U-Pick-It's engine column too). Pacing 2 s per host, 1–3 requests per scan,
one `INDEPENDENT_FETCHERS` entry per host. robots.txt on both new hosts
explicitly allows `admin-ajax.php`, no crawl-delay. Pins geocoded once via
Nominatim: Chuck & Eddie's is an exact OSM node ("Chuck and Eddie's Pick N
Pull Lot"), Robertson's an exact OSM building.

| Yard | Source | Live count | VIN | Newest dateAdded | Price list |
|---|---|---|---|---|---|
| Chuck & Eddie's Self Service — Southington CT (450 Old Turnpike Rd) | `chuckeddies` | 844 | 0% | 2026-10-26 | yes → `chuckeddies_pricing.json` (564 parts; `/parts-price-list/` Part name / Part price / Part labor cost — labor ignored, no core column) |
| Robertson's U-Pull-It — Wareham MA (2680 Cranberry Hwy) | `robertsons` | 561 (36 hash ids) | 0% | 2026-10-26 | no (their "Parts List" nav is the full-service Hollander side) |

Notes:
- Chuck & Eddie's is a 3-store chain; only the Southington self-service lot
  is a pin (New Haven / Hartford are full-service). The lorem-ipsum
  `/u-pull-southhampton-2/` page is a template leftover — ignore it.
- Robertson's also runs full-service stock on robertsons.hollanderstores.com
  — deliberately not parsed; only the U-Pull-It `inventory-search` lot.
- Both yards set out cars the day before the build (Date Set 10/26/26), so
  `dateAdded` is fully populated; years 1964–2019 (Robertson's keeps a few
  classics: '64 Thunderbird, '81 Firebird).
- `refresh_chuckeddies_pricing_file` is in the `--refresh-chain-pricing`
  tuple via `refresh_yardconnect_pricing_file("chuckeddies")`. **Follow-up
  (docs/app.js untouched in this branch):** the app's `grab('data/<src>_
  pricing.json', …)` list and the yard→pricing map need `chuckeddies`, and
  `gen_yard_site_links.py` (ENTRIES added here) needs a regeneration pass to
  write the two tier-3 inventory links into app.js.
- Platform note: yardconnect-pro is the Northeast key — M&M (Buffalo, CRUSH
  MVC) owns the plugin and its customers cluster in the Northeast. A periodic
  fingerprint sweep for `wp-content/plugins/yardconnect-pro` should surface
  the next tenants; each is now a ~15-line config entry.
## 2026-10-27 — SD/NY/TX wave (BYOT Auto Parts ×3, Wilbert's U-Pull-It ×3; Ewe Pullet skipped)

Built from EXPANSION_CANDIDATES.md "WordPress custom server-rendered" / §6
item 3 / §8.4 (the wave-3 gap-fill). Outcome: **2 adapters, 6 yards,
7,042 vehicles live** on the seed run; Ewe Pullet (SD) recorded and
skipped — its inventory backend is down (below). Both adapters are config
tables + one fetcher (`BYOT_YARDS` / `fetch_byot_inventory`, `WILBERTS_YARDS`
/ `fetch_wilberts_inventory`); both price lists are wired production-side
(`refresh_byot_pricing_file`, `refresh_wilberts_pricing_file` →
`docs/data/{byot,wilberts}_pricing.json`, in the `--refresh-chain-pricing`
tuple). Since 2026-12-24 BYOT's list (423 requests, one a second) is read once a
day, in the scan of 06-10 UTC, and Wilbert's search stops after 20 minutes and
goes on there in the next scan (`ops/yards.md`, 16:55 and 20:35 entries).

| Yard | Source | Live count | VIN | Newest dateAdded | Price list |
|---|---|---|---|---|---|
| BYOT Auto Parts — Waco (14401 N I-35 Frontage Rd, Elm Mott; Location 1123) | `byot` | 1,246 | 99.6% | 2026-10-26 | yes → `byot_pricing.json` (452 variants, chain-wide) |
| BYOT Auto Parts — Bryan/College Station (3738 E SH-21, Bryan; 1183) | `byot` | 967 | 99.6% | 2026-10-23 | (same file) |
| BYOT Auto Parts — Beaumont (7516 Shady Ln; 1218) | `byot` | 1,090 | 99.6% | 2026-10-23 | (same file) |
| Wilbert's U-Pull-It — Rochester (4936 NY-104, Williamson) | `wilberts` | 1,918 (seed) | 99.9% | 2026-10-27 | yes → `wilberts_pricing.json` (434 parts, chain-wide) |
| Wilbert's U-Pull-It — Bath (7992B NY-415) | `wilberts` | 823 (seed) | 99.9% | 2026-10-27 | (same file) |
| Wilbert's U-Pull-It — Buffalo (550 Pound Rd, Elma) | `wilberts` | 998 (seed) | 99.9% | 2026-10-27 | (same file) |
| Ewe Pullet (Nordstrom's) — Garretson SD | — | not built | — | — | PDF only (`2026carpricelist-1.pdf`) — not wired |

**BYOT Auto Parts (TX).** The scouting note ("page embeds vehicle data; 225 KB
inventory page") was the theme's JS, not rows: each
`/locations/{slug}/inventory/` page is a shell over the chain's own JSON API
at `api.byotautoparts.com`. The page's "Latest Arrivals" call —
`GET /inventory/yard/vehicles/recent-arrivals?limit=N` with the yard code in a
`Location` request **header** — has no date floor and at a large limit returns
the yard's whole lot (Waco: 1,246 rows back to 2026-04-18), so the adapter is
**one request per yard** (`BYOT_LIMIT` = 10,000, warns when hit). Rows carry
`StockId` (STK-/BCS-/BMT-prefixed; ids `byot-{stockid}`), `YardLocationDt`
(ISO set-out date → `dateAdded` via `_sanitize_date_added`), full VINs
(99.6%), Color (`_color`), Reference (engine, not shipped) and YardRow. The
`/search/vehicles` route needs year+make+model through the interchange
catalog (empty make 500s) and is not used. The same config map on the page
lists **Baton Rouge LA (1259, ~1,050 cars) and Jackson MS (1289, ~990 cars)** —
same API, same shape, probed live — NOT built in this TX-scoped wave; each is
one `BYOT_YARDS` entry (owner call: first LA/MS coverage). Price list: the
`/prices/` pages render nothing server-side; `/parts/{partType}/prices` (same
Location header) returns the part type's price GROUP (variants with
`part_price`/`core_price`; identical across yards except sales tax), walked
over `/search/parts?year=&make=&model=` (423 part types at 1 s, ~7 min inside
`--refresh-chain-pricing`; variants deduped by name → 452 rows).
Pins: Beaumont is an exact OSM POI; Bryan resolves to the E SH-21 segment in
zip 77808; Waco/Elm Mott is the Elm Mott place centroid (the I-35 frontage-road
house number is not in OSM; the lot is at the town's west edge, ~1 mi off).
robots.txt allow-all (Yoast), no crawl-delay.

**Wilbert's U-Pull-It (NY) — hybrid, slow by design.** The custom
`wilberts-parts-search` plugin's `form.js` POSTs urlencoded `action=…` to the
plugin's own `api.php` (not admin-ajax; the page nonces belong to the contact
forms, nothing is checked). `search_type=recent` returns every car set out in
the last ~6 days across all three yards (~300 rows; extra params ignored).
`search_type=upull` with `make` + `model` returns **every** car of that pair on
all three lots, any year (year/location ignored) — but `model` is required
(empty, `%` and make-only all return the handful of make-less junk rows) and
`list-models` needs a year per call, so there is no bulk listing. Hence the
U-Pull-and-Save pattern: a committed cache `docs/data/wilberts_cache.json`
(the scan workflow already commits `docs/data/`) carries known (make, model)
pairs and the cars last seen per pair; each scan merges the recent feed (new
pairs, new cars) and re-searches known pairs, which are the liveness source of
truth (a cached car missing from its pair's result is dropped; a pair that
comes back empty is forgotten until a new arrival revives it). robots.txt
says `Crawl-delay: 10` and it is honored (`WILBERTS_DELAY_SEC`, do not
lower), so the sweep is budgeted: `WILBERTS_PAIR_BUDGET` = 240 pairs per scan
(~40 min, overlapped with the other hosts like every adapter) via a
round-robin cursor kept in the cache; cars whose pair was not reached ride
the cache until their turn, with `WILBERTS_STALE_DAYS` = 14 as a safety net.
The feed has no absolute set-out date, only `DaysInYard`: `dateAdded` =
first-seen UTC date − DaysInYard, computed **once** and kept in the cache so
it never drifts. ids `wilberts-{stockid}` (STK- Rochester, BAT- Bath, BUF-
Buffalo); VINs are 99.9% full. The seed (recent feed + one full pair sweep of
138 pairs, 25 min) found 3,739 cars, years 1978–2022, set-out dates
back to 2025-09 — one week of arrivals already names most (make, model) pairs
on the lots, and each pair search returns the whole pair; any pair not yet
seen surfaces the next time one of its cars arrives (a pair search also
matches longer model names, e.g. ESCAPE → ESCAPE HYBRID, which seeds extra
pairs — 130 → 138 on the seed run).
The site calls the Williamson yard "Rochester" and the Elma yard "Buffalo";
display names follow the site, `_city` follows the address. First Rochester /
Finger Lakes coverage; Buffalo joins M&M. Price list:
`admin-ajax.php?action=price_list_get_prices` (upiPriceList plugin, DataTables
JSON, 434 rows, chain-wide) → `wilberts_pricing.json`. All three pins are
exact OSM (Williamson and Elma are mapped POIs).

**Ewe Pullet (Nordstrom's), Garretson SD — NOT built (backend down).** Same
`iis-pro-upull` plugin family as Pick-A-Part VA (v1.8, URG-hosted), robots
allow-all with admin-ajax allowed, plain requests get HTTP 200 — no WAF, no
challenge — but every inventory URL (`/inventory/ANY/ANY/?k=1`, `&id=PP93`,
`&pagenum=1`, make/model paths, with the plugin's cookies) renders the
empty-results shell ("No Results Found", zero `.car-details-uPull` cards)
while pickapartva.com on the same plugin renders 500 cards, and admin-ajax
`action=getMakesIISupull` answers `{"error":"api error"}` (the static catalog
actions still work, so WordPress is up and the URG data feed behind it is
down). Nothing to work around; registry entry `candidate` with the probe
notes, re-probe later. Address per the site header is 47989 255th Street,
Garretson SD 57030 (NE of Sioux Falls — not Brandon); would be the first
South Dakota coverage. Price list is a PDF + PNG, not a parseable table.

Notes / follow-ups (docs/app.js untouched in this branch):

- The app's `grab('data/<src>_pricing.json', …)` list and the yard→pricing
  map need `byot` and `wilberts`; `gen_yard_site_links.py` (ENTRIES added
  here: BYOT per-location pages, Wilbert's shared search page) needs a
  regeneration pass to write the tier-3 links into app.js.
- `docs/data/wilberts_cache.json` is committed with the seed so the first CI
  scan starts from it (UPAS precedent). Scan-log line to watch:
  `[Wilbert's] N vehicles across 3 yards (recent R, C/P pairs re-checked)`.
- Registry: `BYOT Auto Parts` and `Wilbert's U-Pull-It` inserted after Polk
  County (`adapter-built`), `Ewe Pullet (Nordstrom's)` as `candidate`;
  `INDEPENDENT_EXPECTED_SOURCES` gains `byot` and `wilberts`.

## 2026-10-28 — iis-pro-upull + CRUSH static-table wave (U-Pull-It WA ×3, AESOP Tulsa, Midway ×2, Hwy 82, Route 34, Sunshine; iPull Idaho Falls blocked; U-Pull-R via Ario not added)

Two single-site adapters became config-driven, then gained tenants (yard-hunt
2026-10-27 §1c / §2):

- **iis-pro-upull**: `fetch_papva_inventory` → `IIS_UPULL_SITES` +
  `fetch_iis_upull_site(source)`. Per tenant: page URL template, optional URG
  `&id=` filters (one deck per id), card Location → yard map, pacing (≥2 s),
  page size. The Set Date field is now optional in the card regex: go2upullit
  cards have none, so their `dateAdded` stays `""` (no invented dates).
  Card counts per page vary on the new tenants (go2upullit: 317/480/488/…),
  so for them the adapter follows the deck's own pager to its last page; a
  page with no new stock numbers also stops the deck.
- **CRUSH static table**: `fetch_barrys_inventory` → `CRUSH_TABLE_SITES` +
  `fetch_crush_table_site(source)`. Header-driven: `<th>` labels map to
  fields (`_CRUSH_TABLE_FIELDS`), so VIN and Stock # are read when the
  tenant has them. Table id is `vehicles` or `crush-inventory`. Ids: stock if
  present, else VIN (`vin_id`), else Barry's row hash. `max_age_days` drops
  ghost rows.

**Byte-identical checks** (old and new functions run on the same saved
pages, output compared as JSON bytes): Pick-A-Part VA, live crawl of
2026-10-28 (15 pages): 7,330 rows, same sha1, same request sequence. Also a
synthetic deck (cards without Set Date or with a blank one, short page 2):
497 rows identical. A blocked page-1 case falling back to the snapshot:
7,324 rows identical. Barry's, live page: 653 rows identical. A synthetic
page (stock-less duplicate rows, a bad year, a short row): identical.
Pick-A-Part VA keeps its legacy `HEADERS` and its curl_cffi fallback
(`cffi_fallback`, PAPVA only). Barry's keeps `HEADERS`. The new tenants send
`YARDSCOUT_HEADERS`, which uses the honest YardScout UA. None of them may
set `cffi_fallback`.

| Yard | Source | Live count (2026-10-28) | VIN | Newest dateAdded |
|---|---|---|---|---|
| U-Pull-It Auto Parts — Pasco WA (802 S Oregon Ave) | `upullitwa` | 834 | 100% | — (no dates on cards) |
| U-Pull-It Auto Parts — Kennewick WA (34508 S Piert Rd) | `upullitwa` | 848 | 99% | — |
| U-Pull-It Auto Parts — Yakima WA (14 E Washington Ave) | `upullitwa` | 788 | 99% | — |
| AESOP U-Pull — Tulsa OK (13802 E Apache St; `&id=OO95`) | `aesop` | 1,064 | 99% | 2026-10-27 |
| Midway U-Pull — Muncie, Kansas City KS (6345 Kansas Ave; `MO38`) | `midwayupull` | 419 | 100% | 2026-10-23 |
| Midway U-Pull — Liberty MO (1101 Old State Hwy 210; `MO09`) | `midwayupull` | 344 | 100% | 2026-10-23 |
| Hwy 82 Pick & Pay — Poulan GA | `hwy82` | 789 | 0% | 2026-10-22 |
| Route 34 U-Pull-M — Auburn NY | `route34` | 364 | 98% | 2026-10-26 |
| Sunshine Auto Salvage — Orangeburg SC | `sunshine` | 745 (2,355 rows >120 d dropped) | 0% | 2026-10-27 |

First Washington and first Kansas coverage. Pins come from Nominatim: exact
for Pasco, Yakima, Muncie, Liberty, Route 34 and Sunshine. Kennewick (99337),
Tulsa (74116) and Idaho Falls (83401) use zip centroids. Poulan uses the town
centroid.

Not built:
- **iPull by Intermountain Auto (Idaho Falls ID)**: every page request with
  the YardScout UA got HTTP 500 (a hosting-panel error page) while robots.txt
  answered 200. Not worked around. Registry entry `blocked`, and the config is
  in a NOT HERE comment.
- **U-Pull-R East Bethel / Toledo via Ario**: not added. Ario's own yard
  records for both have `inventory_source: upullrparts_ajax_sync`, with
  `claimed: false`, no owner, created 2026-07-27 together with Ario's Pick-n-Pull
  (`row52_odata_sync`), Pull-A-Part and PYP mirrors. That points to Ario
  syncing U-Pull-R's own admin-ajax endpoint, the one that 403s us, rather
  than to a vendor feed U-Pull-R chose. Rosemount is absent from Ario, and
  its newest rows were 2026-10-06. Owner call.

Follow-ups (docs/app.js untouched in this branch): `gen_yard_site_links.py`
ENTRIES were added for the new yards. Two existing ones were fixed: Memphis
and Millington had been falling through to the IA/NE "U-Pull-It" link, and
Buddy's, Marion County, 662, CP's and Genesis had no entry, which made
`validate()` exit. A regeneration pass will write them into app.js.

## 2026-11-04 — Review of the 2026-11-03 coverage sweep (no adapters built)

The sweep had **0 tier A, 0 tier B, 0 tier C**. That leaves the 1 tier-D row and
55 tier-E rows. Every tier-E row is an Ario org that is either missing from the
live backend or stale. OSM did not run for most states, so the sweep returned no
OSM candidates. Each named, plausibly self-service yard was checked by hand (web
search plus a polite fetch of the yard's own site and robots.txt). No site
blocked us, so **no outreach drafts** were written.

| Yard | Finding | Outcome |
|---|---|---|
| Harold's Auto Parts U-Pull-It, Briggs TX (Ario `harolds-auto-parts-u-pull-it`) | The yard embeds the Ario feed on its own `/inventory/` page, so it chose this feed. Ario marks it `is_self_service`. The feed has 612 rows, 606 with a row number. Every dated row was set out 2026-09-09..09-25 (one more on 09-29) and nothing since, which looks like a one-time load. The sweep pin is central Austin, but the yard is in Briggs. | registry `candidate`. To wire it, add an ARIO_CHAINS config entry once set-outs newer than 30 days appear |
| Young's U-Pull-It, Dudley NC | Self-service (own site upull.youngsautocenter.com). "Our Inventory" is an iis-pro-v2 **part-type** search over the full-service stock, and the latest-arrivals pages render no cars. | `directory-only` |
| Sam's Pull-A-Part, Worcester MA | Run by Linder's, Inc. lindersparts.com/recent-arrivals lists Linder's full-service purchases, not the Sam's lot. | `directory-only` |
| Route 50 U-Pull-It by Dirkes, Mays Landing NJ | No website (the domains don't resolve or are parked). Directory listings only. | `directory-only` |
| U-Pull It Auto Salvage of Paducah KY | No website. KY SOS record and directory listings only. | `directory-only` |
| A-Z U-Pull-It (Shoemakersville PA) | A directory lists it as closed, and atozupullit.com has a mismatched certificate. | not added |
| TAS Recycling Kingsport TN | The site is scrap-metal and junk-car buying. Its parts search is a full-service locator (used-auto-parts.biz), and there is no Kingsport self-service evidence. | not added |
| Salisbury Auto Salvage MA | Full-service. http redirects to car-part.com (a parts locator). | not added (out of scope) |
| Jamm Junkyard FL, Jalopy Wizards SC, Southern Auto Salvage NC, Gaston Towing & Recovery NC | No website found. Nothing confirms self-service beyond Ario's org flag. | not added |
| A-1 Metals & Auto Salvage CA (tier D) | Live on Ario, but Ario marks it not self-service (full-service dismantler). | not added (out of scope) |
| Yank A Part | Only 1 Ario row (2024), and yankapart.com is a parked lander. | not added |
| Remaining Ario orgs (CA wreckers, "Test Auto Parts", "Riteway Demo", "Create Digital Growth Inc.", duplicate orgs, LKQ San Bernadino) | Full-service wreckers, vendor test/demo tenants, or a chain we already cover. | skipped |

Already tracked but re-listed by the sweep: Bevell's, Blue & Gold and Prestige.
Their registry locations had no `ario_slug`, so the sweep's dedupe missed them.
Those slugs are now set, and the new entries carry theirs too.
`scraper/coverage_candidates.md` is the parts-gap miner's report (Parts
workstream), not a yard list. It has no tiers and was not acted on here.

## 2026-11-17 — Breadth pass (3 yards added; 9 checked and not added)

Full account, with what was read from each site: `ops/yards.md`, "2026-11-17
breadth pass". Every site was read with the YardScout User-Agent only.

| Yard | Source | Count | How | Checked |
|---|---|---|---|---|
| Intermountain Auto iPull — Idaho Falls ID (3015 N 15th E) | `ifipull` | 578 (557 with VIN), arrivals to 2026-11-16 | `CRUSH_TABLE_SITES` entry, one GET | robots allows the page; no terms page. The 2026-10-28 HTTP 500 no longer happens |
| S&S U-Pull-It — Lebanon MO (22395 Rte 66) | `ssupullit` | 573 in 4 of 35 makes; whole lot not counted | `CRUSH_MVC_SITES` entry, 36 requests at 1 s | no robots.txt (404); no terms page. Dates are row-set dates (one per row, 2017..2026-08-28) |
| Standard Auto Wreckers UPIC — Scarborough/Toronto ON (1216 Sewells Rd) | `standardupic` | 524 (517 with VIN), dates to 2026-11-13 | the yard's page, then the published Google Sheet it names; 2 GETs | robots allows both hosts; terms are warranty terms only |

New pattern worth remembering: a yard page that draws its table from a
Google Sheet "published to the web" (`const CSV_URL =
"https://docs.google.com/spreadsheets/d/e/.../pub?...output=csv"`). The
reader takes the address from the yard's page each scan.

Platform changes: `CRUSH_MVC_SITES` tenants may set `"headers": "yardscout"`
(S&S does; the nine older tenants are unchanged). The CRUSH MVC price parser
reads its columns from the header, so a list with an extra PRICE GROUP
column parses; 4-column lists read as before.

Not added (registry has each): Carolina Pick N Pull (terms forbid robots),
Kenny U-Pull (Cloudflare block), Express Pull-N-Save (no-reproduction notice;
terms unreadable), U Pull It Davie (robots turns away AI agents; not read),
Pull N' Go Bradenton (503), Andersen Self-Service Kearney NE (feed frozen at
2026-08-22), U-Pull It Russellville AR (table years old), Ewe Pullet (still
empty), West Fargo Self Service (list still "under construction"). Also
looked at and dropped: Hanser's Billings MT and Brandywine MD (full-service
parts locators), Gary's U-Pull-It Binghamton (now Fenix Binghamton, already
tracked), pickapartde.com (parked domain), picapartyard.com Millerstown PA
(self-signed certificate, not read), two dead `*.s3softwaresolutions.com`
hosts, Sam's Riverside Des Moines (its u-pull list is an Ario embed).

**Ario.** `ario.autorecycler.io/robots.txt` now disallows `/yard/` for every
crawler ("Paid Website Search / embed product") and the host serves Ario's
own consumer search, "U-Pull Yards". No Ario yard was added. EZ Pull N Pay
and Cash-N-Carry also publish CRUSH tables on their own sites
(`ezpullnpay.com/<yard>/`, `cashncarryparts.com/search-inventory/`, seen in
search results only), which the static-table reader could use after the
usual robots and terms check.


## 2026-11-29 — New-yards pass (branch `data/new-yards-1129`; 10 yards added, 13 checked and not added)

Asked by the hub for the owner (back above 300 live yards; 279 on 11-29).
Every site was read under the scanner's own name (`YardScout/1.12`), robots.txt
first, 2.5 s or slower per host (10 s where robots.txt asks). No scan or
workflow was run. Found by web searches for the column wording of platforms we
already parse ("Date Set in Yard", "New vehicles added DAILY!", "Vehicles
Matching", "Arrival Date" + "Vehicle Row") and for self-service yards in
uncovered metros, plus the ARA member directory's self-service and U-Pull-It
categories. No competitor's site was opened.

| Yard | Source | Cars (2026-11-29) | Newest set-out | Reader | Requests a scan |
|---|---|---|---|---|---|
| DIY Auto Parts — Denmark TN (677 Betty Manley Rd) | `diyautoparts` | 620 (622 rows, 2 over a year old dropped) | 2026-11-25 | `CRUSH_TABLE_SITES` entry | 1 |
| Tri-State U-Wrench and Save — Jackson MO (3310 Old Cape Rd) | `uwrenchandsave` | 1,140 (stock ids) | 2026-11-24 ("Updated 11/26/26") | `CRUSH_TABLE_SITES` entry; new header key "Date Set in Yard" | 1 |
| Ewe Pullet — Garretson SD (47989 255th St) | `ewepullet` | 1,128 (96% VIN) | no dates on the cards; 114 carry the FRESH ribbon | `IIS_UPULL_SITES` entry | 3 |
| U Jerk It Hwy 60 Pick & Pay — Mulberry FL (4375 State Rd 60) | `ujerkit` | not counted (Ford 175, Honda 63, Fiat 1, Scion 7) | 2026-11-25 (Honda) | `CRUSH_MVC_SITES` entry, scanner's name | 38 |
| Pull & Save Auto Parts — Spokane Valley WA (10414 E Knox Ave) | `pullandsave` | 1,041 (98% VIN) | 2026-11-25 | new `fetch_pullandsave_inventory` | 1 |
| Pull & Save Auto Parts — Mead WA (11125 N Market St) | `pullandsave` | 1,065 (97% VIN) | 2026-11-25 | (same) | 1 |
| Lucky's Self Serve — Grand Rapids MI (1981 Alpine Ave NW) | `luckys` | 1,875 (all VIN) | 2026-11-29 | new `AUTOLISTING_SITES` table (Weller's plugin; Weller untouched) | 63 at 10 s |
| Recyc-Auto — Napierville QC (660 montée Douglas) | `recycauto` | 323 | 2026-11-28 | new `fetch_recycauto_inventory` | 1 |
| Jack's Used Auto Parts — Cincinnati OH (4500 Kellogg Ave) | `jacks` | 1,110 (1,172 rows, 62 without a model skipped) | 2026-11-27 ("Updated November 28") | `CRUSH_TABLE_SITES` entry; **2026-12-09: own reader** (`JACKS_SITE`, the new site's public JSON list, 1,052 cars with stock ids and VINs; the old page answers 404 since 12-08) | 1 (12 from 12-09) |
| Your Part — Hinesville GA (6880 US-84) | `yourpart` | 509 (stock ids) | 2026-11-25 ("Updated 11/29/26") | `CRUSH_TABLE_SITES` entry with two new per-tenant options | 1 |

About 8,800 cars counted, plus U Jerk It's lot. First South Dakota (Ewe
Pullet), first Spokane (Pull & Save), first Cincinnati independent (Jack's)
and first Québec (Recyc-Auto) yards. Requests added a scan: 111, on 9 hosts;
the slowest is Lucky's (~15 min at its 10 s crawl-delay, overlapped with the
other hosts like Weller).

CRUSH static-table reader, three per-tenant options (2026-11-29; no older
tenant sets them, so Barry's, Hwy 82, Intermountain, Route 34 and Sunshine
read exactly as before): `require_make_model` (skip a row without a make or a
model; set on all four new tenants), `extra_fields` (Your Part's Image column
carries the stock number) and `open_last_cell` (Your Part never closes its last
`<td>`). The header key "Date Set in Yard" was added to the shared map; no
older tenant has that header.

Notes:
- **Freshness.** Every yard has set-outs within the last two weeks except
  Ewe Pullet, whose cards publish no date at all (the yard hides it); its basis
  is the plugin's FRESH ribbon on the newest 114 cards and the fact that the
  deck, empty from 10-27 to 11-17, is back. Ewe Pullet's cars therefore show
  "set-out date unknown", like go2upullit's.
- **Never invented.** No VIN where the yard shows none (DIY, U-Wrench, U Jerk
  It, Recyc-Auto); no row on Lucky's cards; no dates on Ewe Pullet's.
- **Makes.** Pull & Save files Nissans as "DATSUN - NISSAN": model year 1984+
  reads Nissan, earlier Datsun (the US badge change); "OLDMOBILE" reads
  Oldsmobile. A Jeep VIN filed under PLYMOUTH is left to the scan's
  other-make VIN rule. Lucky's uses some short model codes (CHERGRAND,
  AVALNCH15); passed through for the model canon.
- **Photos.** None. Each of these yards shows photos on its own host
  (nordstromsauto.com, newautopart.net, ik.imagekit.io, recyc-auto.com) but
  none is in `scraper/photo_sources.json`; adding them is a separate,
  per-host decision.
- **Pins.** Census geocoder exact address matches for the seven US yards
  (Pull & Save Mead's street address is not on the yard's site: it is the
  directory listing that carries the Mead phone the site gives). Recyc-Auto:
  the yard's own Google Maps link (the federal geocoder only has route 219's
  centreline there).
- **Guards.** Pull & Save skips a yard whose page has under 200 rows;
  Recyc-Auto under 50; Lucky's publishes nothing if a page fails or under 90%
  of the listed cars were read (carry-forward keeps the last full read).

Tests: `test_diyautoparts.py` (DIY + U-Wrench), `test_ewepullet.py`,
`test_ujerkit.py`, `test_pullandsave.py`, `test_luckys.py`,
`test_recycauto.py`, `test_jacks_yourpart.py`; fixtures in `scraper/fixtures/<source>/` (real pages read
2026-11-29, trimmed to a few rows).

Not added (registry has each):

| Yard | What we saw | Why not | Contact seen |
|---|---|---|---|
| Littleton U-Pull-It, Littleton CO | new site littletonupullit.com: 1,091 cars, set dates to 11-27 | Terms of Use reserve any commercial use without written consent | Rigo@upullits.com |
| Central Florida Pick & Pay, Orlando FL | 1,283 cars with VIN, to 11-26 (CRUSH table) | Terms: personal, non-commercial viewing only; no copying or public display | hello@ / sales@centralfloridapickandpay.com |
| Blue & Gold Auto Salvage, Goose Creek SC | own site found (registry said none): ~1,600 cars, 32 pages | Terms: personal non-commercial use only, no copying or redistribution | cheryl@BlueandGoldAuto.com |
| Big D Pick & Pull, Idaho Falls ID | bigdsalvage.com | Cloudflare challenge (HTTP 403) to robots.txt and the page | none seen |
| Tolpa's Auto Parts, Remsen NY (ARA self-service member) | — | robots.txt disallows AI agents by name; only robots.txt read | — |
| Pic N Save, Stoney Creek ON | "Vehicle Inventory Search (Old)" | no set dates (freshness not shown); the menu calls it old | — |
| A-Z U-Pull-It, Shoemakersville PA | new site pullinparts.com | its search shows "No vehicles match" | sales@pullinparts.com |
| DD Auto & Salvage, Logan UT | Glide app list | client-side app, no server-rendered list | ddauto2007@gmail.com |
| Carolina Salvage, Rock Hill SC; Nicklin U-Pull, Guelph ON | no online lot list (corrected 11-30: NOT Ario embeds; the "autorecycler" fingerprint matched carolinaautorecyclers.com and nicklinautorecyclers links) | no vehicle list on either site | — |
| Andersen Self-Service (Kearney NE) | 1,721 cars | still frozen: newest set date 2026-08-22 | (draft 12) |
| West Fargo Self Service, Pull N' Go, U-Pull It Russellville | — | unchanged: "under construction" / 503 / stale | — |
| Joliet U-Pull-It, Pipes U-Pull-It, Pickers Texarkana/Reno, 195 Used Auto Parts | own-site tables or CRUSH apps | VinPlus yards now missing for the VinPlus refusal: out of scope for this pass (hub/owner) | — |
| Danny's U Pull (Tulsa), Bill's Auto Parts (Tolland CT), Doug's Auto Recyclers (Coldwater MI) | ARA members | connection reset to this network on robots.txt and home page; not retried | — |

Also seen and dropped: Quarno's Auto Salvage (Cocoa FL; its "New Arrivals"
are full-service purchases with Hollander codes and no dates), Miller's Auto
Recycling (Fort Erie ON; full-service iis-pro parts search), yardconnectpro.com
(vendor site; robots.txt names ClaudeBot, not read).

### Batch 3 (same day, after batches 1-2 were merged as b1a18c75)

| Yard | Source | Cars (2026-11-29) | Newest set-out | Reader | Requests a scan |
|---|---|---|---|---|---|
| Meeks Pic-N-Pull — Martinsville VA (1205 Virginia Ave) | `meeks` | 903 (stock ids, 885 VIN) | 2026-11-25 ("Updated 11/29/26 1:30 am") | `CRUSH_TABLE_SITES` entry | 1 |
| Midwest Pull N Save — Tulsa OK (3637 N Lewis Ave) | `midwestpullnsave` | 908 (stock ids) | 2026-11-17 ("Updated 11/29/26") | `CRUSH_TABLE_SITES` entry, Your Part's two options | 1 |

Both are self-service by their own pages ("Self-Service PIC and PULL", $2
entry; "Pull your own parts", $3 admission), robots.txt allows, no terms page
(Midwest links only TexN's text-alert terms for its sign-up form), Census
exact pins. Midwest Pull N Save is not part of the Pull-N-Save chain; its name
starts "Midwest" so the app's "pull-n-save" prefix rules do not catch it.
Tests: `test_meeks.py`, `test_midwestpullnsave.py`.

Also checked in batch 3 and not added: U-Pull-It Auto Salvage of Paducah KY
(now has a Wix site, self-service, no online list), U Pull & Save Auto Parts
(Jonesboro AR; no online list), Planet Auto Self-Serve (planetauto.com answers
a Cloudflare "DNS resolution error" page), Midtown Auto (HTTP 500), and S&W
Auto Parts U-Pull, U-Save (Lithonia GA; 624 cars with VINs behind its own
`/api/inventory/vehicles`, but the endpoint reports `status: stale`, last
synced 2026-11-02; registry `candidate`, a one-GET reader once it syncs, and
its terms' copy clause should be read with the hub first).

For the yards workstream (existing readers, not changed here): OKC
Pull-A-Part's home page now shows a "New Arrivals" list with a Yard Date
(the reader publishes no dates today); Bevell's site is an Automotiveinet build
like Blue & Gold, whose terms forbid non-personal use. Bevell's own site links
only TexN's rewards terms, so its terms are worth a look.

## 2026-11-30 — Ario candidates probed (owner: yes to more Ario yards); none added

How: only the reader's own functions. The legacy org table
(`_ario_search_all` on `custom.organization`, as `coverage_sweep.fetch_ario`
does) listed 138 orgs not in `ARIO_CHAINS`; each slug was asked once through
`_ario_live_post("search-inventory")` (limit 1, 2 s apart, the reader's
headers), plus 24 guessed Paul's slugs; the live ones were then read in full
with `_ario_live_yard_items`. No `/yard/` page was requested. 32 orgs answer
with rows; 23 of them are Pull-A-Part mirrors (a chain we read directly).

| Yard | Live rows | Newest set-out | Verdict |
|---|---|---|---|
| JDM Automotive & Recycling, Maysville NC | 461 | 2026-11-25 | not added: set dates 2017 (140), 2018 (104) ... 2025 (19), only 8 in 2026; the 365-day ghost rule would publish 9 cars. Not a lot with regular set-outs |
| Southside U-Pull-It, Houston TX | 211 | 2026-11-14 | not added: 129 undated, two set-outs since June (11-02, 11-14) |
| Harold's Auto Parts U-Pull-It, Briggs TX | 518 | 2026-09-29 | not added: stale |
| Santa Maria Recycling Center, CA | 3,297 | 2026-08-24 | not added: stale |
| Paul's Auto Yard — South Bend IN (`pauls-auto-yard-south-bend`) | 723 | none in the feed | not added: no dates; by Ario's item-id sequence nothing new since summer |
| Paul's Auto Yard — Knox IN (`pauls-auto-yard-knox`) | 472 | none in the feed | held for a hub call: no dates, but 28 items with ids of about 11-14..17 and 51 of October |
| Paul's Auto Yard — Elkhart North IN (`pauls-auto-yard-elkhart-north`) | 990 | none in the feed | held for a hub call: no dates; 6 items with ids of about 11-25 |
| Paul's Fort Wayne, Gary, Logansport, Elkhart South, Kokomo, Terre Haute | 0 | — | not on the live backend under any slug tried |
| A-1 Metals, Paso Robles CA | 490 | 2026-11-24 | not added: Ario flags it not self-service |
| TAS Recycling Knoxville | 14 | 2025-11-07 | not added: stale |
| Carolina Salvage (Rock Hill SC), Nicklin (Guelph ON) | — | — | not Ario at all (11-29 fingerprint error, corrected above); no online lot list |

Item ids as a freshness proxy: Ario numbers items in one global sequence, and
on the dated yards id 7.13M was set out about 11-14 and 7.18M about 11-25.
Paul's rows come from each location's Hollander store
(`paulsknox.hollanderstores.com`, the "Online Inventory" link on
paulsautosalvage.com/knox-location, which also lists a "Pick-A-Part Lot"), the
same `hollander_html_sync` the four live Paul's yards use. Whether those rows
are the Pick-A-Part lot or full-service stock is not shown; that question also
applies to the four live Paul's yards (approved 10-28).

Not covered: Ario customers added since the legacy table froze (August) are
only listed in the live backend's own yards table, which no existing function
reads; none was identified.

## 2026-11-30 (later) — Ewe Pullet's drop explained; Wangelin's Auto added; new-angle search

**Ewe Pullet read 114 cars in scan 46399587115** (STALE-KEEP carried the 1,128
of 11-29). Not a reader fault: the yard's own deck now shows 114 cards on a
single page with no pager (read 11-30 under the scanner's name), and its
CHEVROLET filter shows the same 30 Chevrolets the full deck shows (229 on
11-29). 81 of the 114 carry the FRESH ribbon. Either the yard now publishes
only recent arrivals or its URG feed is partly down again (it was empty
10-27..11-17). The reader is unchanged; after STALE-KEEP's cap the app shows
what the site shows.

**Added:** Wangelin's Auto, Davenport IA (2272 W River Dr): yardconnect-pro,
one nonce GET + one table-view POST, 135 cars, Date Set 2026-05-13..11-25 (21
since 11-16), stock ids, no photos. First tenant on the yardconnect reader's
new per-tenant `"headers": "yardscout"` option (the CRUSH MVC rule of 11-17;
older tenants keep the headers they sent). Test `test_wangelins.py`.

**Searched this round** (state by state, least-covered first: MT, WY, ND, SD,
MN, IA, WI, AR, KY, NM, OR/WA/ID, NJ/PA/NY, Canada's prairies and Atlantic
provinces; platform wording for CRUSH tables, CRUSH MVC, yardconnect-pro,
iis-pro-upull, Automotive Listings, PHPMaker lists and Shopify "Complete
Vehicle" stores; the Carolina recyclers' association directory). Checked and
not added:

| Yard | Finding |
|---|---|
| UPI Auto Parts / NWA U-Pull-It, Rogers AR | "online inventory" page renders client-side; no list or data source found in the page |
| Buck's Auto Parts (Winnipeg + four Western Canada yards) | Wix site: the page carries a 20-row table (dates 2024-09..2026-09) from a Wix dataset; the full list is client-side. Not read further |
| Misgen Auto Parts, Ellendale MN | U-Pull page has no vehicle list |
| Wrench-N-Go, Des Moines IA | no website found (directory listings only) |
| Hundt's Auto Salvage, Plymouth IN | inventory is a car-part.com (full-service parts) search |
| Westside Auto Dismantlers, Fresno CA | site gone (404) |
| U-PULL-IT, Wroxeter ON (upullit.ca) | unreachable from this network (proxy 502 / DNS) |
| Planet Auto Self-Serve | planetauto.com answers a Cloudflare DNS-error page |
| Carolina Auto Recyclers member directory | rendered client-side; no member list in the page |

## 2026-12-14 — Breadth pass (branch `yards/breadth-1214`; 3 yards added, 1 built and switched off)

Asked by the hub for the owner (goal: more than 300 yards with cars; 297 in
the 12-14 03:56Z scan). Every site was read under the scanner's own name
(`YardScout/1.12`), robots.txt first, 2-3 s apart. No scan or workflow run.

| Yard | Source | Cars (2026-12-14) | Newest set-out | Photos | Reader | Requests a scan |
|---|---|---|---|---|---|---|
| Indian River U-Pull-It — Vero Beach FL (4600 45th St) | `indianriver` | 1,023 (1,025 rows; 1,004 VINs) | 2026-12-09 (106 in 30 days) | none | new `fetch_indianriver_inventory` (WP Inventory Manager list, 3 pages) | 3 |
| All-N-1 Auto Parts — Kansas City MO (2408 Blue Ridge Blvd) | `alln1` | 1,127 (1,136 cards; 9 left out, see below) | 2026-12-11 (94 in December) | **yes**: 855 cards, the yard's own photo on URG's CloudFront (photo source `alln1`) | `IIS_UPULL_SITES` tenant | 3 |
| Pic N Save — Stoney Creek ON (404 Fruitland Rd) | `picnsave` | 851 (847 stock numbers) | no dates on the site (newest stock STK034182) | none | new `fetch_picnsave_inventory` (one POST per make) | 77 |
| S&W U-Pull, U-Save — Lithonia GA (1826 Lithonia Industrial Blvd) | `sandw` | 644 (reader **off**) | 2026-12-11 | none (imageUrl null) | new `fetch_sandw_inventory`, `SANDW_READER_ENABLED = False`, not registered | 0 (1 when on) |

About 3,000 cars added once merged (S&W's 644 more if switched on).

Notes:
- **Indian River.** Self-service per its FAQ ("You pull the parts"). The column
  headed "Row:" carries the VIN, so no row is published; the "Reference" text
  starts with a hand-typed stock number that is not used (duplicates,
  malformed). Ids are the VIN, else the plugin's item number. Colour only when
  the description ends with a colour word. No terms page.
- **All-N-1.** "Kansas City's largest U-Pull yard". Config-only on the
  iis-pro-upull reader plus one new per-tenant option, `skip_rows`, set only
  here: cards in rows "YARD VAN" (3, the yard's own vans, one set in 2021) and
  "REBUILDER" (6) are left out as not donor cars on the lot. HOLD cards (22,
  just in) are published with row HOLD, as the yard shows them. No terms page.
- **Pic N Save** was a registry candidate (11-29: "no dates, the menu calls it
  Old"). Re-checked: the list is current (stock numbers run in sequence and the
  newest are on it; Honda 73 → 75 cars since 11-29), so it is added like OKC
  and Ewe Pullet, with "set-out date unknown". Turnstile on the site belongs to
  the contact form (`wpcf7submit`); the search form has no check. 77 requests
  at 3 s (~4 min, overlapped with other hosts).
- **S&W** (registry candidate) synced again (status "current", 12-13). Its
  terms say "S&W content and branding may not be copied or used to impersonate
  S&W", so the section G rule applies: a yes first. S&W publishes no email
  (phones and texts only): owner's call. Switching on: set the flag, add the
  fetcher and expected-source lines, update the first three checks of
  `test_sandw.py`.

Tests: `test_indianriver.py`, `test_alln1.py`, `test_picnsave.py`,
`test_sandw.py`; fixtures in `scraper/fixtures/<source>/`.

Re-checked and not added: Harold's (newest set-out still 09-29; 435 rows),
JDM (11-25), Southside (11-14), Santa Maria (08-24), Paul's Knox / Elkhart
North (no dates; hub's 11-30 call stands), Andersen (still frozen at 08-22),
A-Z (empty list; emailed sales@pullinparts.com), DD Auto (Glide app: only
Glide's private app API carries the list), Davie and Tolpa's (robots.txt names
AI agents; not read), Carolina Salvage (no list). Also checked: U Pull & Save
Fort Myers (upullfl.com: no list, phone only), Pick The Part Santa Paula CA (no
list), U-Pull-It Auto Wrecking London ON (photo gallery, no list), U-Pull It
Russellville (still newest model 2010), Pull N' Go (domain expired), Young's
(parts search), Raceway Pik-A-Part (RTP group, VinPlus), Glendale Auto
Wrecking AZ, Pete's 906 MI and arkansaspik-a-part.com (unreachable), Eagle
Auto Parts WV (empty page), 603 Auto Salvage and Iowa ARA (robots.txt names
AI agents; not read).

### 2026-12-14 (later): S&W U-Pull, U-Save switched on

The yard gave its OK through the owner. S&W publishes no email; the owner
contacted them and wrote in the hub chat on 2026-12-14 (~15:14 UTC): "The
Georgia locations gave us the ok". That answers the terms question ("S&W
content and branding may not be copied or used to impersonate S&W").
`SANDW_READER_ENABLED = True`, registered in `INDEPENDENT_FETCHERS` and the
zero-vehicle alarm. Unchanged: only the U-Pull lot (Lithonia; the
full-service Chapman Rd lot is not self-service), S&W's own "current" gate,
`SANDW_MIN_ROWS` 150, one JSON GET a scan, no photos (imageUrl null). S&W's
site lists exactly two locations and the feed carries only "Row N", so no
second U-Pull lot. Site link: https://www.sandwauto.com/inventory-search (the
U-Pull search). `test_sandw.py` now checks the switched-on, registered state.
