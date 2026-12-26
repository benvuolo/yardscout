# Search (SEO) workstream

Getting YardScout's server-rendered pages found in search. Owns
`backend/site-proxy/src/share.js` (the rendered pages and sitemap), the routes
for them in `backend/site-proxy/src/index.js`, their tests
(`backend/site-proxy/test/junkyards_unit.mjs`, `prices_unit.mjs`, the www
cases in `redirects_unit.mjs`), `docs/404.html`, and the search-facing parts
of the `docs/index.html` head. Starts on an owner ask. The audit behind this
work is dated 2026-11-12 (YardScout appeared in none of 13 searches, its own
name included).

## Rules for every rendered page (tests enforce them)

- One `<h1>`, and it says what the page is. The header wordmark is a `<p>`.
- Titles, descriptions and counts come only from the data file that render
  used. No "best", no ratings, no fitment claims.
- JSON-LD is `BreadcrumbList` and `ItemList` only (plus `WebSite`,
  `Organization`, `MobileApplication` on the home page). Never `Vehicle`,
  `Product`, `Offer` or `aggregateRating`.
- No new fetches beyond the data files the worker already reads; price files
  and the junkyards index are parsed once per isolate and cached.

## Answer pages, llms.txt, "LKQ": branch `seo/answer-pages-1213`, not merged (2026-12-13)

Started by the hub on the owner's "Yes" (12-13; goal: "the obvious choice for
anyone looking for parts or cars"). Pushed, not merged: the hub reviews, runs
the tests, merges, bumps `docs/sw.js` (the app shell changed) and deploys.

Correction to the section below: model pages are **live**, not "not merged".
`docs/data/landed/index.json` lists 387 model pages across 40 makes (scan
2026-12-13T20:21Z). Evidence the hub passed on (counts only): about 26 new
visitors a day; chatgpt.com was the top tagged source in the last 7 days (26
of 183 new visitors; 56 first visits in 14 days); 125 landed-page views in 7
days (honda-accord 15, ford 11, toyota 9, ford-fusion 7).

**1. `/landed/<make>/<model>/<state>`** ("Toyota 4Runner at junkyards in
California"; state is the two-letter code, lower case).
- **Threshold:** a model with a page gets a state page when 25+ of it are on
  that state's lots now, or 5+ set out there in the last 7 days; US states and
  DC only (no Canadian provinces). Constants `LANDED_STATE_MIN_ON_LOTS` /
  `LANDED_STATE_MIN_WEEK` in the scraper. On the 12-13 scan that is **2,893
  pages in 37 states** (322 of them with none set out that week; they still
  list 25+ on the lots by yard). CA 279, TX 226, FL 188 … IA 3, RI 3.
- **Data (scraper change):** `_write_landed_models_json` now writes, per
  model in `landed/<make>.json`, `lots: [[yard, onLots], …]` (every yard
  holding one, most first; same counting rules), and in `index.json` a fifth
  field per model row listing its state-page codes, plus `stateMinOnLots` /
  `stateMinWeek`. Make files grow by the per-yard list (yards on the lots are
  now in the make file's `yards` too).
- **Page:** one h1 = the title's query; lead with on-lots count, yards, set
  out this week, scan time; stats; CTAs `/#cars=Make|Model`,
  `/#watch=Make|Model` (tagged `utm_campaign=<make>-<model>-<st>`); "Set out
  in <State> this week" by yard (newest first, rows, dates, 4x4/AWD/2WD, trim);
  "On the lots in <State> now" table by yard (lot count, this week); other
  states with a page; links to the model page and `/junkyards/<state>`.
  JSON-LD BreadcrumbList + ItemList (the week's cars, or the yards when none
  set out). Unlisted state/model/make → 404 noindex; data unreadable → 503.
  Same view-count script as model pages.
- **Wired:** model page "On the lots now" table links each state that has a
  page (others keep the `/junkyards/<state>` link); sitemap entries with
  lastmod.
- **Rollout:** until the first scan after the merge writes the new fields,
  index.json has no state lists, so every state URL is a 404 noindex and
  nothing links to one. A make file from before the change (no `lots`) gives
  503, never made-up counts.

**2. `/llms.txt`** rendered by the site proxy (llmstxt.org shape) from
`junkyards.json` and `landed/index.json`: what YardScout is, coverage
(yards, chain names shared by 2+ yards, US states, provinces, cars, set out
this week, all counted at render time), page types with example URLs picked
from the data (state, city, yard, make, model, model-in-state, prices),
`/#cars=Make|Model` and `/#watch=`, what it does not do (no fitment guarantee,
no parts sales or shipping, call ahead). "Chains" = yard-name prefixes shared
by two or more tracked yards (26 on 12-13, 233 yards); Pick Your Part is
printed "LKQ Pick Your Part". text/plain, 1 h cache, 503 if data unreadable.
Rendered on 12-13 data: 297 yards, 39 US states + 4 provinces, 326,220 cars.

**3. "LKQ" finds Pick Your Part.**
- Pages: yard page title/h1/description/breadcrumb and the per-yard price
  page say "LKQ Pick Your Part <town>" (`yardPageName()` in share.js); the
  chain price page already said "LKQ Pick Your Part". URLs, slugs, data
  files, the app's yard names and `#yard=` hashes keep "Pick Your Part -
  <town>" (rule 6).
- App (`docs/app.js`, one block "LKQ <city>" above `getYardsView`, plus three
  one-line hooks): the Yards tab search and the request-a-yard check match
  "lkq" for Pick Your Part yards and a yard's full state name ("kansas");
  the Yards search matches every typed word in any order; with no match
  inside the distance it names up to 5 matching tracked yards farther out
  with "See its cars" (free users beyond 250 mi get the Pro sheet, as the
  request form already did). "Lkq" + "Wichita kansas" in the request form
  now shows "We already track Pick Your Part - Wichita" before sending.
  The growth session's code is untouched; rebased on main before each push.

**Tests (run 2026-12-13/14):**
- site-proxy: junkyards_unit 236, redirects_unit 52, prices_unit 39,
  model_pages_unit 66, landed_count_unit 37 (needs `esbuild`: `cd backend &&
  npm install --no-save esbuild`; without it the file fails to import),
  yard_list_pages_unit 23; new: model_state_pages_unit 44, llms_txt_unit 21,
  lkq_pages_unit 14.
- scraper: `python3 scraper/test_landed_models.py` 62 checks (was 52; 10 new
  for state pages and per-yard lots).
- app: all 39 `backend/test/*_unit.mjs` files exit 0; browser:
  new lkq_yard_search_e2e 23/23; after rebasing onto main 2110de3 (growth
  intent-alert merged, no conflicts): car_search_e2e ALL PASS (49 ok lines),
  coverage_gaps_e2e 26/26, tab_retap_e2e ALL PASS, app_promo_e2e ALL PASS,
  card_share_e2e ALL PASS, map_regions_e2e ALL PASS (730 s).
  ui_no_truncation, full run: **did not finish** in 1,500 s (exit 124; 1,280
  checks run, 56 failures, all setup-error/harness-error from the browser
  closing at the timeout, the same kind ops/interchange.md and
  ops/release.md record). Run on the two Yards screens instead
  (`SCREENS=yards,yards-filters-gps`): 48 checks, ALL PASS on the branch and
  on main alike. The hub may want the full run on a longer clock.

**4. AI search crawlers.** Live `/robots.txt` is byte-for-byte
`docs/robots.txt` (Cloudflare's managed robots.txt is not adding AI-bot
blocks); it allows everything but `/admin.html`, `/data/`, `/car/`,
`/?utm_source=`. One plain request from this session's cloud container to
`/landed/honda/accord` got 200 (no challenge). GitHub runners get "403
cf-mitigated: challenge", so the zone does challenge some automated traffic.
Not tested with any crawler's user agent (rule 2).

### Needs the owner

1. **Cloudflare dashboard, yardscout.io zone** (only the owner can see these):
   - *AI Crawl Control* (left menu; older name "AI Audit") → Crawlers: for
     OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User,
     Claude-SearchBot, Claude-User, Bingbot and Googlebot, the action should
     be **Allow**. Blocking the training crawlers (GPTBot, ClaudeBot, CCBot…)
     is a separate choice; the search/assistant ones are what bring
     chatgpt.com visitors.
   - *Security → Settings* (or *Security → Bots*): **Block AI bots** off (or
     "only on hostnames with ads"); note whether **Bot Fight Mode** is on.
     If it is, it can challenge automated traffic that is not on Cloudflare's
     verified-bot list; the search crawlers above are verified bots.
   - *Security → Events*, last 7 days, filter Action = Managed Challenge /
     Block / JS Challenge and look at the "Verified bot category" and user
     agent columns: any of the crawlers above being challenged is the thing
     to fix (add a WAF skip rule for `cf.verified_bot_category` in "AI
     Search", "AI Assistant", "Search Engine Crawler").
   - *Security → WAF → Custom rules*: any rule that challenges by ASN or
     country also hits crawlers; check it skips verified bots.
2. After the merge and the first scan after it: resubmit
   `https://yardscout.io/sitemap.xml` in Search Console and Bing Webmaster
   Tools (about 2,900 new URLs); inspect `/landed/toyota/4runner/ca` (or any
   listed one) and `/llms.txt`.
3. Optional: the Wichita requester asked through the coverage form; the yard
   is listed. A reply is the owner's call (sessions do not email visitors).

### Left / suggestions
- `docs/sw.js` bump at merge (app shell changed; hub does it).
- The answer pages and llms.txt are new indexable surface; watch Search
  Console "Crawled – not indexed" for the state pages over the next weeks. If
  many sit there, raise `LANDED_STATE_MIN_ON_LOTS` (40 would give 2,071 on the 12-13 scan).
- Suggest: link the model-in-state page from city/state `/junkyards` pages
  ("Most common models here") once indexed; and from Reddit replies
  (`ops/reddit.md`) where a state is named.
- llms.txt counts "chains" by name prefix; a real chain field in
  `junkyards.json` (Yards workstream) would make that exact.
- robots.txt does not mention `/llms.txt` (no standard for it); nothing to do.

### Merged (hub, 2026-12-14 ~01:05 UTC)

- **Review fix before merge:** `/llms.txt` said "26 chain names" and
  "Chains, by tracked yards", but a shared name prefix is not proof of one
  company: "U-Pull-It Auto Parts 5" is two unrelated businesses (3 WA
  yards, go2upullit.com; Memphis and Millington TN, upullitap.com). It now
  says "26 yard names are each used by two or more tracked yards (233 yards
  in all; mostly chains, though a shared name is not always one company)"
  and "Shared yard names, by tracked yards: …". `llms_txt_unit` updated:
  21/0. A real chain field in `junkyards.json` (Yards workstream) is still
  the exact fix; then llms.txt can say "chains" again.
- **Checked:** every "Pick Your Part - <town>" yard (60) comes from the LKQ
  pyp.com reader, so "LKQ Pick Your Part <town>" is accurate. The app reads
  only fields 0-1 of the index's model rows, so the fifth field is safe.
  The new writer, run on the 12-14 00:20Z scan's payload into a scratch
  folder: 390 model pages, 2,888 state pages in 37 states (CA 281, TX 226,
  FL 187, GA 151); `docs/data/landed` grows 1.82 → 2.59 MB (ford.json
  306 KB, the largest). Rendered through the Worker on that data:
  `/landed/toyota/4runner/ca` 200 (109 on the lots at 33 yards, 12 set out
  this week), `/landed/honda/accord/tx` 200, `/landed/toyota/4runner/zz`
  404 noindex.
- **Tests on the merged tree (hub):** all 51 scraper test files exit 0
  (test_landed_models all passed); all 12 site-proxy unit files exit 0
  (model_state_pages 44, llms_txt 21, lkq_pages 14 included); all 40
  backend unit files exit 0; lkq_yard_search_e2e 23/0; car_search_e2e ALL
  PASS; ui_no_truncation `SCREENS=yards,yards-filters-gps` 48 checks, ALL
  PASS. Full ui_no_truncation not run (it needs well over 25 min here).
- **Merged** with `docs/sw.js` `jh-v237` → `jh-v238`. The site Worker
  deploys on the push; state pages appear after the first scan that writes
  the new fields (next scan about 03:20 UTC 12-14). Until then they are 404
  noindex and nothing links to them.
- **Live (hub, 2026-12-14 05:15 UTC):** the 02:58Z scan (data 03:56Z,
  commit 3c8e80dca) wrote the state data. `landed/index.json` has
  `stateMinOnLots` 25 / `stateMinWeek` 5 and a fifth field on 321 of 389
  model rows: **2,883 state pages in 37 states** (CA 281, TX 226, FL 187,
  GA 151 … IA 3, RI 3). `docs/data/landed` is 2.63 MB.
  - `/landed/toyota/4runner/ca`: 200, `index,follow`. Its h1 is "Toyota
    4Runner at junkyards in California"; the lead says 109 on the lots at 33
    yards and 12 set out in the last 7 days.
  - Sitemap 200, 4,011 URLs (2,883 of them state pages).
  - `/llms.txt` lists the page type ("Ford F-150 at junkyards in Alabama
    … 2,883 such pages").
  - The owner can resubmit the sitemap now ("Needs the owner" item 2).

## Model pages: live (merged; 387 pages across 40 makes on the 2026-12-13T20:21Z scan). Built on branch `seo/model-pages` (2026-11-13)

Business plan priority 8 and the r/XTerra lesson (a weekly per-model list,
state first). `/landed/<make>/<model>`, e.g. `/landed/nissan/xterra`
(slugs are `slugify()` of the scan's make and model names).

- **Threshold:** 100+ cars on the lots now, or 10+ set out in the last 7
  days. 2026-11-13 scan: 380 + 25 = **405 model pages across 40 makes**.
  No-pick and blank model names never get a page. Constants
  `LANDED_MODEL_MIN_ON_LOTS` / `LANDED_MODEL_MIN_WEEK` in the scraper.
- **Data:** `docs/data/landed/index.json` (~14 KB: models with pages and
  their counts) and one file per make (`landed/<make>.json`, 41 files,
  ~2.1 MB in all, Ford largest at ~290 KB), written each scan by
  `_write_landed_models_json` beside landed.json (same counting rules).
  Per car: year, yard, row, date, drive ("4x4"/"AWD"/"2WD"/"" from the VIN
  decode), notable trim ("" unless the app's badge rule names one; Python
  port of `notableTrimHits`, checked equal to app.js on all 108,723
  candidate decodes of the 11-13 scan), share key.
- **Pages:** query-shaped title/H1, lead with count, yards, states, scan time;
  the whole week's list by state (A–Z), then yard (newest first), then car;
  jump list; "On the lots now" by-state table (so a zero week still has a
  page); CTAs `/#cars=Make|Model` and `/#watch=Make|Model`; stores line;
  honest note; links up (make), across (sibling models), hub (junkyards).
  JSON-LD BreadcrumbList + ItemList (newest 100 cars). Unknown → 404 noindex;
  data unreadable → 503 "briefly unavailable"; **before the first scan writes
  `docs/data/landed/`** (index 404) → 503 noindex holding page linking the
  make page. Nothing links to model pages until the index exists.
- **Wired:** sitemap (lastmod = scan), make pages (model headings + "every
  model" grid), `/landed` hub (top 24 models this week), car pages ("Every
  <Make> <Model> set out this week"), yard pages (model tiles link).
- Tests: `node test/model_pages_unit.mjs` (57) beside the three above;
  scraper `python3 scraper/test_landed_models.py` (52 checks, incl. a node
  run of app.js for the trim rule).

**On merge:** `deploy-workers.yml` deploys the Worker (path `backend/**`);
the next 4-hourly `scan.yml` run that starts after the merge writes
`docs/data/landed/`; GitHub Pages serves it a few minutes after that scan's
commit. Until then model URLs answer the holding page. Owner: submit the
sitemap again in Search Console once the files are live.

**Open / next:**
- The make page caps its list at 40 ("the nationwide search is Pro's Any
  distance"); model pages list the whole week, as the Reddit post did.
  Owner's call if that should change.
- AWD is printed as "AWD" (neither bold 4x4 nor 2WD).
- Truck trims (TRD Pro, FX4, PRO-4X…) rarely show: the VIN decode does not
  name them (ops/hub.md 11-13).
- Suggest: a "this week in <state>" filter or `/landed/<make>/<model>/<state>`
  pages if the model pages get traffic; Reddit replies can link the model
  page (`ops/reddit.md`) instead of the app hash.

## Status: branch `seo/onpage-1`, not merged, not deployed (2026-11-12)

Merging to main deploys the worker (`deploy-workers.yml`) and the Pages
files. The hub merges after review.

1. **On-page basics.** Real `<h1>`s; query-shaped titles; BreadcrumbList and
   ItemList; links between yard, city, state, make and car pages; sitemap
   with `<lastmod>`, the home page, and `/sitemap.xml` (it returned 503);
   `Last-Modified` headers; www to apex 301 for rendered routes (after
   `/open` and `?app=1`); "near <metro>" pages for Seattle, Las Vegas and
   San Diego; `docs/404.html`; home title, static "300+", JSON-LD and
   visible hub links (sw `jh-v181`).
2. **Yard pages are inventory pages.** H1 "<Yard> inventory", cars by make
   (top 12) and model (top 15, with model-year span), newest arrivals, map
   link. Counts only: the car-by-car list and search stay in the app.
3. **Price lists.** `/prices`, `/prices/<chain>`, `/prices/<chain>/<yard>`
   (only where a yard's list differs). Car pages link to them instead of
   carrying the list; yard pages show a short common-parts table.

Tests: `cd backend/site-proxy && node test/junkyards_unit.mjs && node
test/redirects_unit.mjs && node test/prices_unit.mjs` (222 + 51 + 39 checks).

## After the merge (owner)

- Search Console and Bing Webmaster Tools: confirm the property, submit
  `https://yardscout.io/sitemap.xml`, request indexing for `/junkyards`,
  `/yards`, `/landed`, `/prices`. No session can do this.
- Check on the live site: `/sitemap.xml` is 200, a made-up path shows the
  branded 404, `www.yardscout.io/landed` redirects, and the iPhone
  "Open the app" button still opens the app.

## Owner decisions open

- Price pages show each yard's full published list, engine and transmission
  rows included, as the app's price sheet does. Catalytic converter rows are
  never shown. Say if engines and transmissions should be hidden too.
- Yard pages now show counts by make and model. Say if that is more of the
  lot than should be public.
- Car pages stay indexable (the audit suggested `noindex` until they had
  content of their own; they now do, and the price list is gone from them).

## Deliberately left

- **Measurement beacon** on rendered pages (referrer, landing page type,
  crawler counts): waits for the owner's wording of the "no analytics" line
  in `docs/privacy.html`.
- **Make/model pages**: built as `/landed/<make>/<model>` (see above); was: needs a per-model aggregate
  from the scan (scraper change) and a call on free versus Pro detail.
- **Interchange pages**: built 2026-12-24 as `/fits` (last entry). They show only what the app shows for
  free; the Interchange workstream's release gate still applies to anything from new part-number groups.
- **Store listing text**: needs the owner's "ship" (standing rule 1).
- **Yard deep link** for the "Search this yard" button: a `docs/app.js`
  change, not made here.
- **Price list read date**: the price files carry none. Adding one is a
  scraper change (Yards or Data workstream); the pages will show it once it
  exists.
- **A gone car's yard and make** on its 404 page: the API keeps no record of
  a car once it leaves, so the page links to the hubs instead.
- `robots.txt` still names `/sitemap-yards.xml` (same body as
  `/sitemap.xml`). `ops/README.md` has no row for this workstream yet.

## Store screenshots, round 2 (2026-11-12)

Branch `store/screenshots-2` (not merged): six new slides per store, a
headline over a real light-theme capture, built by
`tools/capture_store_shots.py` (rewritten: serves docs/ itself, runs the page
as the native shell with stubbed plugins, blocks API/analytics calls, then
composes the slides). Zip 78219 (San Antonio, Wrench-A-Part photos carry no
watermark; Pick-n-Pull photos carry a ROW52 mark and Pick Your Part a PYP
logo, so those yards were avoided). Files renamed 01_cars … 06_value; the old
01_live … 06_alerts were removed so the upload does not carry twelve.
Waiting on the owner's look. Upload: iOS goes up with the next
`release-ios.yml` run with `submit=true` (needs "ship"); Play with a manual
`store-listing.yml` dispatch.

### For SEO (hub, 2026-12-14): cars dated after today

The app now says "Coming Dec 15" for a car the yard dates after today (LKQ
lists the next day's cars the evening before; see ops/design.md, 12-14).
The site proxy still says "Set out Dec 15" for such a car (`share.js` car page,
`descBits` and the meta line around line 657). The "Set out this week" counts
may include them too. Suggest the same rule there: compare the date with the
yard's local today (the proxy has the state) and say "Coming <day>". Not
urgent: such cars are out the next morning.

## 2026-12-15 (hub) ChatGPT reads us far more than it sends us

Traffic sample 02:50–03:50 UTC (`ops/hub.md` 12-15): ChatGPT-User (ChatGPT
fetching a page live while answering someone) 61 fetches from 39 addresses
in one hour: /landed 23, /yard 18, /car 16, /prices 3. OAI-SearchBot 128
requests. Yet chatgpt.com sends ~26 clicks a week (scorecard Dec 7–13).
Worth a look: what those pages give an assistant to quote, and whether
each carries a reason to click through (the row and date, "set an alert
for this model"). Done on a branch: see the next section (12-17).

## 2026-12-17 (SEO) Assistant pages: branch `seo/assistant-pages`, pushed, NOT merged

Owner approved 12-17. One commit (a98c210) on `seo/assistant-pages`, all in
`backend/site-proxy/` (a merge to main deploys the site worker). For the hub
to review and merge. docs/app.js untouched.

**What changed**
- Quotable facts in a plain `<p id="facts">` right under the h1, exact dates
  only. Car: year make model (trim, drive), yard, city/state, row, the yard's
  set-out date, the yard's average stay (avgLifespanDays, with its basis),
  scan time. Yard: cars on the lot, set-outs with the date range, top 3
  makes, average stay, when we last read the yard's list (listReadAt, or the
  scan time when the scan read it). /landed and /landed/<make>: the count,
  the date range, top makes (index) or cars on the lots (make), scan time.
  Every scan stamp on these pages now has the year ("Dec 17, 2026, 4:57 AM
  UTC").
- "In the app" section on each: what the app does (reads every list every
  4 hours, alerts). Car pages lead with "Get an alert when another 1995 Jeep
  Wrangler lands near you" → `#watch=Jeep|Wrangler|1995` (the app's existing
  watch link, prefilled). /landed/<make> → `#watch=<Make>`. Yard and /landed
  lead with the alert button (`#tab=alerts`).
- Wording: the average stay is said as an average ("stay about 86 days on
  average before they leave"), not "usually leave within N days": an
  average is not a "within".
- Tagging: new `src/assistant_ref.js`, an inline script at the end of every
  rendered page. When `document.referrer` is chatgpt.com (or a subdomain) it
  turns `utm_source=page` into `utm_source=chatgpt` on the app buttons
  (medium and campaign kept). In the browser on purpose: the pages are
  cached `public`, and the server HTML stays the same for everyone (no
  Referer or user-agent tagging; tested). An explicit `?s=` on /landed still
  wins. `landed_count.js` now also counts chatgpt.com as a referrer source
  (`landed-src/chatgpt/<page>` in the ops email).
- "Cars dated after today" (hub 12-14): the yard's today is read in its
  state's time zone (one zone per state/province). Such a car: "Coming Dec
  17, 2026 · not on the lot yet", no New badge, no day count or countdown,
  "coming" in the meta description. Yard pages list them in a "Coming"
  block and leave them out of the set-out count ("169 were set out …, and
  21 more cars are listed as coming Dec 17, 2026" on Hesperia at 05:30Z).
  /landed, make, model and model-state rows say "Coming <day>".
- JSON-LD: checked. These pages carry only BreadcrumbList and ItemList, and
  every name in them is on the page (tested). One fix: the /landed/<make>
  kicker now reads "What landed this week · <Make>", the breadcrumb's names.

**Tests (verbatim tails)**
- New `backend/site-proxy/test/assistant_pages_unit.mjs`: `ALL PASS (66)`
  (date rules at a fixed evening clock, facts text, buttons, Coming, the
  referrer script run in a vm and from an esbuild bundle, identical server
  HTML with a chatgpt.com Referer or an assistant user agent, JSON-LD names
  shown).
- Site-proxy suite, all exit 0: assistant_pages 66 PASS, edge_ttl 11,
  junkyards 236, landed_count `ALL PASS (38)`, lkq_pages 14, llms_txt 21,
  model_pages 66, model_state_pages 44, prices 39, redirects 52,
  trial_entitlements `37 passed, 0 failed`, yard_list_pages 23, geo
  `13 passed, 0 failed`.
- Changed on purpose in old tests: the stamp strings (year added), the yard
  and make button assertions (new wording, alert first, `#watch=Ford`), and
  four fixtures now date cars by the Pacific day instead of UTC (otherwise
  they fail every evening US time, when a UTC-today car is "Coming"); the
  flush fixture in yard_list_pages moved its flush a day earlier for the
  same reason.
- `for t in backend/test/*_unit.mjs; do node "$t"; done`: all 40 exit 0
  (e.g. scorecard `ALL PASS (182)`, share_watch `ALL PASS`).
- landed_count_unit needs esbuild: it failed with ERR_MODULE_NOT_FOUND until
  `npm install` in backend/ (wrangler brings it). Pre-existing, not a code bug.
- Real browser: wrangler dev + Chromium, /car/1J4FY29S2SP208114 opened with
  referer chatgpt.com → all three app links
  `utm_source=chatgpt&utm_medium=car&utm_campaign=jeep-wrangler`; with
  google.com or no referrer → `utm_source=page`.
- Not run: share_watch_e2e.mjs (it mocks these pages, so unaffected).

**Before (live yardscout.io, 12-17 ~05:20Z), car page text**
```
Junkyards · Indiana · South Bend · Pick Your Part - South Bend
1995 Jeep Wrangler at Pick Your Part - South Bend
[] Pick Your Part - South Bend · South Bend, INRow Ford-36
Set out Dec 16, 2026 · VIN 1J4FY29S2SP208114
SE · 4WD
Day 2 on the lot · ~86 typical at this yard
New
Day 2 on the lot. Cars typically last ~86 days at this yard, so roughly 85 days left if this one follows the average. …
Open in YardScout   Alert me when the next Jeep Wrangler lands near me
… (inventory as of Dec 17, 4:57 AM UTC) …
```
**After (wrangler dev, same car, live data)**
```
Junkyards · Indiana · South Bend · Pick Your Part - South Bend
1995 Jeep Wrangler at Pick Your Part - South Bend
1995 Jeep Wrangler (SE, 4WD) at LKQ Pick Your Part South Bend in South Bend, IN, row Ford-36. The yard set it out on Dec 16, 2026. Cars at this yard stay about 86 days on average before they leave. Inventory as of Dec 17, 2026, 4:57 AM UTC, from the yard's own published list.
[] Pick Your Part - South Bend · South Bend, INRow Ford-36
Set out Dec 16, 2026 · VIN 1J4FY29S2SP208114
SE · 4WD
Day 2 on the lot · ~86 typical at this yard
New
Day 2 on the lot. Cars typically last ~86 days at this yard, so roughly 85 days left if this one follows the average. …
In the app
YardScout reads every tracked yard's published list every 4 hours. Set an alert and it tells you when another 1995 Jeep Wrangler is set out at a yard near you.
Get an alert when another 1995 Jeep Wrangler lands near you   Open in YardScout
… (inventory as of Dec 17, 2026, 4:57 AM UTC) …
```
A car the yard dates ahead (Hesperia, CA, at 05:30Z) now reads: "2006 Acura
TL (BASE) at LKQ Pick Your Part Hesperia in Hesperia, CA. The yard lists it
as coming Dec 17, 2026: it is not on the lot yet. …" and "Coming Dec 17,
2026 · not on the lot yet". Before, the page said "Set out Dec 17, 2026" and
"Day 1".

**Before, yard page text (top)**
```
LKQ Pick Your Part South Bend inventory
967 cars are on the lot at LKQ Pick Your Part South Bend in South Bend, IN, 81 of them set out in the last 7 days. Counted from the yard's own published inventory as of Dec 17, 4:57 AM UTC.
On the lot 967 · New this week 81 · Typical stay ~86 days
```
**After**
```
LKQ Pick Your Part South Bend inventory
967 cars are on the lot at LKQ Pick Your Part South Bend in South Bend, IN. 81 were set out from Dec 10, 2026 to Dec 17, 2026. Most common makes: Chevrolet 155, Ford 154, Nissan 100. Cars at this yard stay about 86 days on average before they leave. We last read the yard's own list on Dec 17, 2026, 4:57 AM UTC.
On the lot 967 · New this week 81 · Typical stay ~86 days
…
In the app
The full list of 967 cars here, with search and filters, is in YardScout. It reads this yard's list every 4 hours and can alert you when a car you want is set out here or at another yard near you.
Get an alert when a car you want lands here   Search this yard in YardScout
```
/landed after: "26,530 cars at 256 self-service junkyards we track carry a
set-out date of Dec 10, 2026 or later on the yards' own lists (the 7 days to
Dec 17, 2026). Most by make: Ford 3,860, Chevrolet 3,606, Nissan 2,579. As
of Dec 17, 2026, 4:57 AM UTC." ("carry a set-out date", not "were set out":
the scraper's count includes cars listed the evening before.)

**For the owner / hub (suggestions)**
1. ChatGPT's phone app opens links with no referrer, so those clicks stay
   `page`. ChatGPT adds `?utm_source=chatgpt.com` to the links it shows;
   honoring that incoming tag too would catch them. Not done: the brief said
   referrer only. Recommend yes.
2. On iPhone, "Open in YardScout" and the header button go through
   `www.yardscout.io/…?app=1`, whose redirect drops the query, so only the
   alert button keeps the tag there. Recommend carrying `utm_*` through the
   `?app=1` redirect in index.js (small, site worker).
3. The scorecard groups by source + campaign, so ChatGPT clicks will be
   split across many campaigns (jeep-wrangler, pick-your-part-south-bend…).
   A per-source total line would show them at a glance (scorecard owner).
4. Scraper (not this workstream): landed.json and landed/*.json count cars
   listed the evening before as set out; a separate "coming" count there
   would let /landed say "set out" plainly. Model-page ItemList names say
   "set out …" and can include such cars.
5. Time zone is one per state; a yard in the minority zone of a split state
   (west Texas, Florida panhandle, …) is off by an hour around midnight.
   /junkyards city "newest" lists were not changed (outside the four types).

### Merged (hub, 2026-12-17 05:38 UTC)

seo/assistant-pages merged as ce657458c. On the merged tree the site-proxy and
backend unit tests gave 54 pass, 0 fail, and Deploy Workers succeeded. Live
check: /landed shows the facts line ("26,530 cars at 256 self-service
junkyards ... As of Dec 17, 2026, 4:57 AM UTC"). The car page for 2005 Jeep
Liberty at Lucky's Grand Rapids shows its facts line and the
#watch=Jeep|Liberty|2005 button, which the app's parseWatchHash reads.
Follow-up sent to the builder: also read an incoming utm_source=chatgpt.com
and keep utm_* through the iPhone ?app=1 redirect (branch seo/assistant-ref-2).

### 2026-12-17 (SEO) Follow-up: branch `seo/assistant-ref-2` (3abe58a), pushed, NOT merged

Both follow-ups the hub approved are done, all in `backend/site-proxy/`:
- `utm_source=chatgpt.com` (or `chatgpt`) on the page's own URL now also
  counts as ChatGPT, so clicks from the phone app (which sends no referrer)
  are caught. The app buttons switch to `utm_source=chatgpt` in the browser,
  and /landed view counts log `landed-src/chatgpt/…`. An explicit `?s=`
  still wins, and the server HTML is byte-identical with or without the tag
  (tested on car, yard, /landed, /landed/<make>).
- The "Open the app" buttons keep their `utm_*` tags. On iPhone, the
  `www.yardscout.io/…?app=1` link carries them, and the Worker passes them on:
  `/car/<key>?app=1` goes to `yardscout.io/?utm_…#car=<key>`, and on Android
  or desktop `/open` sends them to Play as the install referrer or to the
  site. Android's store fallback for the intent link carries them as Play's
  install referrer. Only `utm_*` pairs are passed on (`utmQuery`, at most 5,
  ≤100 chars each). Limits, not fixable here: the App Store link has no place
  for them. And when the app is installed, iOS hands the www link to the
  native app; whether the shell passes `utm_*` to the web app is up to the
  native code and docs/app.js, which I did not check or touch.
- Tests: assistant_pages_unit `ALL PASS (81)`, redirects_unit `ALL PASS`
  (7 new checks), landed_count_unit `ALL PASS (39)`. All 13 site-proxy
  unit files exit 0, and all 41 `backend/test/*_unit.mjs` exit 0. Real browser
  (wrangler dev + Chromium, iPhone 13 emulation) on
  /car/1J4FY29S2SP208114?utm_source=chatgpt.com with no referrer: header
  `www.yardscout.io/open?app=1&utm_source=chatgpt&utm_medium=car&utm_campaign=jeep-wrangler`,
  car button `www.yardscout.io/car/1J4FY29S2SP208114?app=1&utm_source=chatgpt&…`,
  and the alert `yardscout.io/?utm_source=chatgpt&…#watch=Jeep|Wrangler|1995`.
  Desktop with no tag or referrer: `utm_source=page`.

### Merged (hub, 2026-12-17 05:44 UTC): assistant-ref-2

Merged as edb62557f. On the merged tree the site-proxy and backend unit tests
gave 54 pass, 0 fail, and Deploy Workers succeeded. Live check:
www /car/<key>?app=1&utm_source=chatgpt&... returns 302 to
yardscout.io/?utm_source=chatgpt&utm_medium=car&utm_campaign=jeep-liberty#car=<key>.
Open for 1.13.8 (hub): when the app is installed, iOS hands the link to the
native app. Check that the native shell passes utm_* through to the app's
first-visit attribution. The App Store link itself cannot carry tags.

## 2026-12-24 10:22 UTC (hub) "Which years fit" pages: `/fits`, `/fits/<make>`, `/fits/<make>/<model>`

People ask search engines and assistants "will a 2012 Edge headlight fit a 2009". Each model with enough
cars on the lots (383 today, 41 makes) has a page with the years that share its headlights, tail lights,
mirrors, window and dash parts, the other cars that carry the same part, and how many are on the lots.

- **Data:** every scan writes `docs/data/fits/` (`scraper/fits_pages.py`, 260 kB): the years on the cars'
  own part lists and the shared groups of `interchange.json`, both free in the app. Nothing is decided
  in the Worker. No prices, no promise that a part fits: "match the number before you pay".
- **Pages:** `renderFitsPage` in `backend/site-proxy/src/share.js`; in the sitemap and `llms.txt`,
  linked from `/landed` and its make and model pages and from the footer of the home page. A year group
  opens those cars in the app (`#cars=`), a button sets the alert (`#watch=`).
- **Wording:** years in one group "fit"; a year without a known neighbour says "we can only confirm the
  same year"; another car says "Same part" (verified group) or "Likely the same part, check the number".
- **Counted** as `landed-view/fits-<make>-<model>` and `landed-src/<source>/fits-...`; the daily mail
  adds them to the page views it already shows. App links carry `utm_medium=fits`.
- Before the first data file is there, or when it cannot be read, `/fits` answers 503 and every link to
  it is left out.
- **Tests:** `backend/site-proxy/test/fits_pages_unit.mjs`, `scraper/test_fits_pages.py` (`--real` for
  the published data).
- **Next:** see in January which pages search engines and ChatGPT send people to. Ideas: a link that
  opens the Parts tab with the car filled in (needs the app), and links from the car pages.

## 2026-12-24 11:13 UTC (hub) `/fits` pages: bumpers, grille, hood, fenders, doors and lids

- 349 of 392 model pages (9 new ones) have a second section, "Bumpers, grille, hood, fenders and
  doors": which years share each panel, by the carmaker's part number, and how many are on the lots
  (`scraper/PARTS_GAPS_2026-11.md` §52). For the other years of a body the page says "we can only
  confirm the same year". Models sold in several body styles say "match the body style too".
- A "Jump to" list under the buttons when a page has more than five parts; bumper and hood years in
  the page descriptions; the hub, the make pages and `llms.txt` name the panels.
- The data file has a new field per model, `panels` (`scraper/fits_pages.py`), and `index.json` says
  how many pages have it. A page without the field looks as before.
- Checked: 434 pages rendered, 871 links answer, descriptions 60 to 160 characters, no price.

## 2026-12-24 12:07 UTC (hub) Links to the `/fits` pages from the other public pages

- A car page asks "Will a part from it fit yours?" and links to its model's page (94% of the cars on the
  lots have one, matched by the exact name: an Escape Hybrid gets no Escape link). The state pages of a
  model link to it under the buttons.
- The yard pages, the junkyard pages (all states, a state, a city) and the price lists link to the hub.
- As before, every link is left out while the data file cannot be read, and the page works without it.
- Tests: `backend/site-proxy/test/fits_pages_unit.mjs` (86 checks).

## 2026-12-24 15:15 UTC (hub) `/fits/facelift`: which body parts change at a facelift?

- One page with an answer nobody else publishes: 323 facelifts of 30 makes (1993-2022) compared by the
  carmakers' part numbers. The rear door keeps its number in 90%, the hood in 74%, the front bumper in 28%,
  the grille in 19%. Then what that means at the yard, 14 example cars, and how it was counted.
- The numbers are fixed in `backend/site-proxy/src/facelift_study.js`, written by
  `scraper/oem_fitment/facelift_study.py` from our own crawl. They change only with a new crawl; run it again
  then, and `node tools/facelift_card.mjs` for the picture.
- Linked from `/fits` and from every model page with body panels; in the sitemap and `llms.txt`; its own
  preview picture `docs/og-facelift.png` (raise `?v=` in `share.js` when it changes).
- Counted as `landed-view/fits-facelift`.
- **For sharing:** `node tools/facelift_card.mjs <file.png>` draws the tall version of the chart.
- Tests: `fits_pages_unit.mjs` (106 checks), `scraper/test_facelift_study.py`.

## 2026-12-24 17:05 UTC (hub) "Find one near you" on the `/fits` pages (live since 15:50 UTC)

- Next to every lamp, mirror, tailgate, window, dash and third-row part there is a link into the Parts tab with
  car and part filled in (`#tab=parts&parts=<make>|<model>|<year>|<part>`). The tab asks for the year when the
  page cannot know it, and for the zip when none is known. Looked at live on a phone screen at 15:52 UTC: Focus,
  headlights, 2013 → 106 donor cars near Chicago.
- Not next to body panels, "Hatchback / Coupe / Sedan tail lights" and "Coupe headlights": there the Parts tab
  still offers more cars than the page allows. That changes with `hub/body-style-1224`; then add their ids to
  `FIT_PART_ID` in `share.js` and change the test "body panels: no link into the Parts tab yet".
- `llms.txt` has a line on the link's form, so an assistant can send someone straight to the cars.
- The app opens only `/car/` links itself, so these stay on the web.
- Pages now: 393 models, 41 makes, 350 with body panels (scan of 16:43 UTC).

## 2026-12-26 17:25 UTC (hub) Yard pages were cut off by Cloudflare from 12-17 to 12-26

- 918 page requests in ten days ended in an error page, because `/yard/...` needed up to 250 ms of computing time (the
  free plan allows 10 ms). Fixed and live since 17:18 UTC; details in `ops/hub.md`, same day.
- Search engines met those errors too. If impressions or crawled pages dipped after 12-17, this is a likely reason; look
  again in the first week of January.
- **Rule for these pages:** no `new Intl.DateTimeFormat`, `toLocaleDateString` or `toLocaleString` with options per row;
  use `dateFormatter`. `node test/page_cost_unit.mjs` (in `backend/site-proxy`) checks it.

