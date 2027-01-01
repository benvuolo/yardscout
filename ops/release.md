# Release workstream — status (updated 2026-11-30)

Owns: version bumps and store submissions via `release-ios.yml` and
`release-android.yml`, `fastlane/metadata/`, release notes.
Procedure: `RELEASING.md`. **Dispatch only after the owner says "ship".**

## Shipped

| Version | iOS | Android |
|---|---|---|
| 1.13.3 | DISPATCHED 2026-11-19 19:29 UTC (owner, 2026-11-19 18:24 UTC: "lets just push 1.13.3 accross the board dont wait for apple to approve the first iteration"). Built from main a48aac2b (sw jh-v220). iOS build 44, **submit=true**, run 44598878122: build uploaded and version bump pushed (322344e9, "submitted"); the submit step replaces what is in Apple's queue (1.13.1 build 42, waiting since 11-18 15:03). 1.13.2 build 43 stays in TestFlight, never submitted. Run succeeded 19:55 UTC ("Successfully submitted the app for review!"). asc-status 44603351280 at 19:58: version 1.13.3 **WAITING_FOR_REVIEW**, build 44, review submission of 19:55; the 1.13.1 version record became 1.13.3. Live iPhone app was 1.13.0 (build 41) until Apple approved 1.13.3: READY_FOR_SALE at the 17:22 UTC 11-20 check. | versionCode 43, track production, run 44598850958, succeeded 19:32. play-status 44600698366: production 1.13.3 (43), status completed, rollout 100% (Google review pending). |
| 1.13.2 | BUILT 2026-11-19 07:27 UTC (owner, 2026-11-19 ~06:40 UTC: "Ship"). Built from main 3591e082 (sw jh-v215, round 5 parts gates). iOS build 43, **submit=false** (TestFlight only), run 44479745314, succeeded 07:31. NOT submitted: 1.13.1 build 42 is still WAITING_FOR_REVIEW (asc-status 44480392647, 07:33) and the workflow's submit step withdraws whatever is in the queue. When 1.13.1 is READY_FOR_SALE: `release-ios.yml` with `submit_only=true`, `build_number=43`, `marketing_version=1.13.2` and the notes below. | versionCode 42, track production, run 44479741801, succeeded 07:32. play-status 44480389133: production 1.13.2 (42), status completed, rollout 100% (Google review pending). |
| 1.13.0 | SHIPPED 2026-11-16 13:29 UTC (owner: "Do it and ship!"). Built from main 67fa5d2b (sw jh-v202). iOS build 41, submit=true, run 43876188232. asc-status 43877889988: 1.13.0 build 41 WAITING_FOR_REVIEW, submitted 13:39 UTC, automatic release on approval; listing text and six new screenshots went up with it. | versionCode 40, run 43876161947, uploaded 13:32 UTC. play-status 43876886357: production 1.13.0 (40), status completed, rollout 100% (Google review pending). Play listing text and screenshots NOT sent yet: send after 1.13.0 is live. |
| 1.12.16 | SHIPPED 2026-11-14 17:03 UTC (owner: "ship"). Built from main ac24bcb5 (sw jh-v196). iOS build 40, submit=true, run 43618949981. asc-status: 1.12.16 build 40 WAITING_FOR_REVIEW, submitted 17:13 UTC, automatic release on approval. Carries: Cars-tab search box, per-tab scroll, filter panel fix, card share button, trim badge and filter, model-range line, hours and directions links, narrowing and checkout-outcome counters. | versionCode 39, Play production, status completed, rollout 100% (run 43618947678); Google review pending |
| 1.12.15 | build 37, live (READY_FOR_SALE) | versionCode 38, Play production, completed |
| 1.12.10 | build 26, live (READY_FOR_SALE) | — |
| 1.12.11 | — | versionCode 33, Play production, in review |
| 1.12.14 | SHIPPED 2026-11-09 14:24 UTC (owner: "Ship the latest"). Round 9 map merged to main (4c1b482e, sw jh-v167). iOS build 36, submit=true, run 42634279207: the workflow withdrew 1.12.13 build 34 from review (WAITING_FOR_REVIEW since 11-07 04:40, built at jh-v155 without the price-copy fix). asc-status confirms 1.12.14 build 36 WAITING_FOR_REVIEW, submitted 14:46 UTC, automatic release on approval. Build 35 is TestFlight only. | versionCode 37, Play production, committed 14:27 UTC (run 42634274314); Google review pending |
| 1.12.13 | SHIPPED 2026-11-07 (owner: "push this to prod"). design/pull-sheet merged to main (4331322, sw jh-v154), then the coverage-count fix (sw jh-v155). Build 33 was submitted and then replaced by build 34 (with the fix), WAITING_FOR_REVIEW since 04:40 UTC. 1.12.12 was withdrawn and never reached iOS users; 1.12.13 includes it. | versionCode 35, then 36 (with the fix): Play production, completed, rollout 100% |
| 1.12.12 | build 27, submitted 2026-11-05 19:42 UTC, WAITING_FOR_REVIEW, auto-release on approval | versionCode 34, Play production, status completed, rollout 100% (Google review pending) |

1.12.11 added the review prompt (`ReviewPlugin.swift` / `ReviewPlugin.java`,
`maybeAskForReview` in app.js) and the keyword/title retune.

## In 1.13.0 (owner said "Do it and ship!" 2026-11-16)

- Cars feed: photo tiles, chips, endless scroll, since-last-visit, share a
  list, the car screen from a tile.
- No zip gate on the first visit (a guessed place, never saved, never a
  watch centre); yard and place links.
- Free instant alert: one watch per install, within 50 miles (apps only).
- Resized photos from five more yards in the list.
- Fixes since 1.12.16: yard request form, "search <year> instead" on the
  Parts empty state, long-listed label on tiles.
- Pre-flight on the merged tree: see `ops/hub.md` 2026-11-16 13:16 UTC.
- After both stores show it live: flip the two held website sentences
  (`docs/index.html`), dispatch `store-listing.yml` and
  `play-subscription-listing.yml` for the Play listing.

## In 1.12.12 (owner said "ship" 2026-11-05)

- Native "Already have Pro?" unlock (Owen's iOS report): redeem block shown outside the purchase form.
  **Correction (2026-12-24): only the form was shown.** Its buttons did nothing in either app
  from 1.12.12 to 1.13.8; they work from 1.13.9 (section at the end of this file).
- Phase 0 part-finder guards (hybrid splits, VIN-confirmed chip fails closed).
- Manual badge source labels.

- "Sold on eBay" labels and the sold-prices link.
- "leaves fast here" lifespan tag and urgency sort.
- Search-signal events (pf/, pf-car/).
- sw cache `jh-v144`.
- Pre-flight: all scraper tests pass, site-proxy redirects ALL PASS, app.js/sw.js syntax OK.

## Next: 1.12.13 when OEM-verified matches can be displayed (§7.4 client).

## Checklist when the owner says ship

1. `git pull`; confirm `docs/` tests pass (`backend/test/e2e.sh` subset the
   change touches; `node backend/site-proxy/test/redirects_unit.mjs`).
2. Bump sw cache name if the shell changed.
3. Write notes (what users see, two lines).
4. Dispatch Android to internal, then production; dispatch iOS with
   `submit=true`. Use `gh api -X POST .../dispatches`.
5. Watch the runs; `asc-status.yml` / `play-status.yml` to confirm.
6. iOS archive note: the workflow mints a fresh provisioning profile via the
   ASC API; a 403 there means an Apple account change is in progress.

## 1.13.1 — dispatched 2026-11-18 14:52 UTC (owner, 2026-11-17: "Ship")

Built from main after `release/1.13.1` (sw `jh-v208`) went to main as a
fast-forward. Regression run 11 on the release tree: 81 suites, the full
layout check (6 widths) and the six API suites all pass.
In it: petrol accent and the name in one colour (app icon, splash, Play
icon recoloured; `release/brand-petrol`), "Know what to pull before you
drive" in the site descriptions and the Play banner (rebuilt from
`docs/brand/feature-graphic.html`, 300+ yards), new store screenshots
(`tools/capture_store_shots.py`), and every website change since 1.13.0:
the alert card, one price Pro box, photo-first within a day, the Cars-tab
return fix, the free emailed alert (web only; hidden in the apps).
What's New (both stores): `scratchpad/release/whatsnew_1131.txt`.
After both stores accept: dispatch `store-listing.yml` and
`play-subscription-listing.yml` (new screenshots and banner on Play; iOS
screenshots go up with the submission).

## Apple notice 2026-11-18: ITMS-90725, iOS 27 SDK required from April 2027

On the 1.13.1 build 42 delivery (a warning; delivery succeeded and the
build is in review): "This app was built with the iOS 26.5 SDK. Starting
April 2027, iOS and iPadOS apps must be built with the iOS 27 SDK or later,
included in Xcode 27 or later."
- Why: `release-ios.yml` runs on `macos-latest` and uses whatever Xcode is
  that image's default (26.5 today); it never selects a version.
- To do, well before April 2027: add a step that selects Xcode 27 on the
  runner (list `/Applications/Xcode_*.app`, `sudo xcode-select -s` the
  newest 27.x, fail loudly if none), build ONCE to TestFlight only
  (`submit=false`), and have the owner open it on a phone before any store
  submission uses it: a new SDK can change how the web view and system
  controls look. Hub check-in suggested for mid-January 2027.

## 1.13.2 — dispatched 2026-11-19 07:27 UTC (owner, 2026-11-19: "Ship")

Why: the store apps carry their own copy of the web shell, and 1.13.1 was cut
at `jh-v208`, before the parts gates. Those apps show every catalog donor as
a plain row whatever the part's limit (about 12,000 contradicted pairs and
14,000 "if equipped" pairs on the pinned lot).
Built from main 3591e082 = the round 5 tree 982adbf3 plus ops and scan data
(no shell or native change in between). Checks on that tree: builder's full
regression 102 passed, 2 failed (both layout halves, browser crashed with the
disk full); hub's quick regression 71/0/0; hub's full layout suite on
982adbf3 after freeing disk: both halves pass, 1,332 checks each, 0 failures.
Live check of the website at 07:15 UTC: `jh-v215`.
In it since 1.13.1: catalog donors honour each part's limits (drive, body,
cab, engine, fuel, transmission, build window); a donor whose listing and VIN
disagree is never a plain row; "list has not changed for a while" on a
yard's page; the Parts tab re-runs its search when a late zip arrives; links
and price sheets for Intermountain Auto iPull, S&S U-Pull-It and Standard
UPIC. The free emailed alert stays web only.

What's New (both stores):

    More accurate parts matches.
    • Donor cars are now checked against each part's limits: 2WD or 4WD, body style, cab, engine, transmission and build date. Cars that can't fit are hidden, and uncertain ones tell you what to check.
    • A car whose listing and VIN disagree is marked "check the car".
    • A yard whose list hasn't updated in a while now says so.
    • Links and price lists for newly added yards.

Still to do: submit iOS build 43 once 1.13.1 is live (see the table row);
then `store-listing.yml` and `play-subscription-listing.yml` as planned for
1.13.1.

## Google Play listing in the petrol look: pushed 2026-11-19 14:28 UTC

`store-listing.yml` run 44543912651 (icon, feature graphic, six phone
screenshots, text) and `play-subscription-listing.yml` run 44543917581 (the
four benefit lines), both success. Covered by the 11-17 "Ship" for 1.13.1.
Not waiting for Apple any more: the Play page has nothing to do with the App
Store review. iOS screenshots still go up with the iOS submission.

## 1.13.3 — dispatched 2026-11-19 19:29 UTC (owner, 2026-11-19: "lets just push 1.13.3 accross the board dont wait for apple to approve the first iteration")

Built from main a48aac2b (sw `jh-v220`). Checks on that tree: hub's full
regression on `hub/rc5-1119` 113 passed, 0 failed, 0 skipped (both layout
halves); after the icon-link merge, quick regression 76/0 and the share /
landing tests 3/0. Live check of the website at 19:29 UTC: `jh-v220`, an
Infiniti window-regulator search shows catalog rows with "window motor
only", no page errors.
In it since 1.13.2: the Cars list order (two newest days, nearest yard
first); the Parts "Best yards for this part" card; the arrival forecast on
Parts, Cars and each watch, with donor models and the "N of M cars of these
models are donors" line on the Parts card; the reader for the newer catalog
field, so Nissan and Infiniti catalog rows show (older app versions show
none); the car-card mismatch tooltip wording.

What's New (both stores):

    Know where to go, and when.
    • Search a part and see the best yards for it: donor cars at each yard, distance, newest arrival and the yard's own price.
    • Arrival forecast: how often your model, or the models a part comes from, has landed near you over the last 8 weeks. On Parts, Cars and each alert.
    • Newest arrivals now lead with the yards closest to you.
    • Nissan and Infiniti added to factory-catalog parts matching: window regulators and motors, mirrors, climate controls.

Apple's state confirmed 19:58 UTC: 1.13.3 (44) WAITING_FOR_REVIEW; IN_REVIEW
from before 09:23 UTC 11-20; **READY_FOR_SALE at the 17:22 UTC 11-20 check**
(asc-status 44782687250; review submission COMPLETE). Play at the same
time: production 1.13.3 (43), completed, rollout 100% (play-status
44782691927). Both stores carry 1.13.3.

## 2026-11-30 7-day free trial on Pro: prepared on `billing/free-trial-1130`, nothing live

Owner, 2026-11-30: "yes set up the trial" (store standard trial: payment
method on file, $0 for 7 days, charged on day 8 unless cancelled, once per
person; the web the same through Stripe; Pro subscription only). Builder
branch, for the hub to review. Nothing dispatched, no store setting changed,
nothing built, uploaded or submitted.

**How it worked before this branch (read from the code):**
- Prices on the Pro sheet: web, static $8.99 in `docs/index.html`; the buy
  button appears when `/api/ent/config` (site Worker,
  `backend/site-proxy/src/entitlements.js`, not `backend/src/`) says billing
  is on; Stripe Checkout through `/api/ent/checkout` (`STRIPE_PRICE_PRO`).
  Apps: `refreshNativeIapUi` asks `Purchases.getProduct`; since 10-30 both
  plugins report an intro offer (introPrice/introPeriod/introCycles) only to
  an eligible person, and `introOfferText` worded it. No intro offer exists in
  either store (hub 11-13).
- iOS: StoreKit 2 `product.purchase()`, which applies an eligible intro offer
  by itself; eligibility from `subscription.isEligibleForIntroOffer`.
- Android (Play Billing 8.0.0): `bestOffer` passed the token of the eligible
  offer with the cheapest first phase, ties to the base plan (`monthly` on
  `yardscout_pro_monthly`).
- Entitlement on a phone comes from the store at each launch
  (`Transaction.currentEntitlements`; `queryPurchasesAsync`). The server (KV)
  holds web Stripe Pro and the optional email link only (verify-ios: offline
  JWS; verify-android: subscriptionsv2). No App Store Server Notifications or
  Play RTDN handler exists. A linked email kept the expiry of the transaction
  shown at link time, so it lapsed after that period unless linked again.
- Stripe webhook: trialing and past_due counted as active to the period end
  + 3 days; the return confirm already accepted `no_payment_required`.
- Daily email: App Store from Apple's SUBSCRIPTION report (trials in their own
  column); Google from Play's monthly report, whose "active" includes free
  trials; web = KV records with source stripe; app/web counters
  `iap-purchased` / `ent-purchased` -> "Purchases".
- `backend/src/billing.js` is the dormant account path (its
  `STRIPE_PRICE_PRO` is empty); the live web checkout is the site Worker.

**What the branch changes** (commits 9271817a..67e4b5dc):
- Sheet (`docs/app.js`, `index.html`, `styles.css`, sw `jh-v225`): only when
  the store lists the trial for this person (iOS eligibility; Play lists the
  new-customer offer only to the eligible) or, on the web, the Worker's
  `trialDays` is on and this browser never had a web trial or web Pro:
  button "Start 7-day free trial", line "Free for 7 days, then
  **$8.99/month**. Cancel at least 24 hours before it ends and you won't be
  charged." (iOS; Android and web: "Cancel before it ends ..."), the store's
  localized price; the store fine print names the trial terms. Otherwise
  exactly today's text. Pro state: "Free trial until Dec 7" and how to cancel.
  Screenshots: run `SHOTS=<dir> node backend/test/trial_sheet_e2e.mjs`.
- Purchase: iOS unchanged (StoreKit applies the offer); Android passes the
  free-trial offer's token when listed, else the base plan's
  (`OfferChoice.java`); web asks Stripe for `trial_period_days=7`,
  `payment_method_collection=always`, cancel if no card at the end, only
  when the button said "free trial".
- Entitlements: a trial is Pro on every platform. Stripe: one mapping
  (`stripeSubPatch`): trialing = Pro to the trial end + 1 day (late-webhook
  cover), cancelled trial ends at `customer.subscription.deleted`, active =
  paid, past_due = 3-day grace from the failed charge, unpaid/paused/canceled
  = off. Store links: Apple FREE_TRIAL (offerType 1) and Play
  `offerPhase.freeTrial` link Pro to the trial's own end, no grace. Phones
  re-check when their trial has ended (resume) and the web daily check runs
  at once after it; a linked email is re-verified quietly once a day so a
  converted trial stays Pro on other devices.
- Never counted as paid: client counts `trial-started` and
  `checkout-end/trial` (never `pro-converted`/`bought`); the email shows
  "Free trials started"; web trials are listed apart from paying; Google's
  count while a Play trial offer is live = report active minus new subs of
  the last 7 days, "up to N more in a free trial".
- Store setup as code, NOT run: `tools/store_trial_offers.py` +
  `.github/workflows/store-trial-offers.yml` (workflow_dispatch only, dry run
  unless `apply=true`, idempotent): App Store intro offer FREE_TRIAL ONE_WEEK
  in every territory the subscription is sold in (today USA, CAN); Play offer
  `free-trial-7d` (one free P1W phase, new customers of this subscription,
  every region sold to new subscribers, tag free-trial), created and
  activated. Secrets: the release ones (ASC_KEY_ID, ASC_ISSUER_ID,
  ASC_API_KEY_P8; PLAY_SERVICE_ACCOUNT_JSON).
- Web trial switch: `STRIPE_TRIAL_DAYS` in `backend/site-proxy/wrangler.toml`,
  committed as "0" (off).
- Versions in their own commit 67e4b5dc (drop it if the release workflow's
  own bump is preferred): 1.13.4, Android versionCode 44, iOS build 45.

**Go-live order:**
1. Hub reviews and merges the branch. The web shell (jh-v225) and the site
   Worker deploy on push; the sheet looks as today (trial switch "0", no
   store offer). Live at once: the Stripe status mapping above (see risks).
2. Web trial, independent of the stores: owner turns on Stripe Dashboard ->
   Settings -> Billing -> Subscriptions and emails -> trial-ending reminder
   email (card-network rule for trials; dashboard only, no API) and checks
   that the customer portal allows cancelling. Then the hub sets
   `STRIPE_TRIAL_DAYS = "7"` (one-line commit; deploy-workers.yml runs).
3. Owner says "ship": 1.13.4 through `release-android.yml` and
   `release-ios.yml` as RELEASING.md. Suggest iOS `submit=false` first (a
   TestFlight build): the Swift change has not been compiled anywhere yet.
4. When 1.13.4 is live in both stores (asc-status READY_FOR_SALE,
   play-status completed), and a few days later for auto-updates: dispatch
   `store-trial-offers.yml` with `apply=false`, read the plan, then
   `apply=true`. It creates the store offers; nothing needs review by Apple
   or Google for that. Why after the app: the wording ships in the app
   bundle; 1.13.3 would show an eligible trial in the old words ("Try free
   for a week" / "Then $8.99/mo. Cancel anytime."), and "Try free for a 7
   day" if StoreKit reports the period as 7 days.
5. Next ops emails: "Free trials started", the App Store trial column,
   Google "up to N in a free trial", "Web (Stripe): N more in a free trial".

**What the owner must do:** say "ship" for the 1.13.4 store submission; tick
the one Stripe dashboard setting before the web trial is switched on. The
store offers need no other owner step if the keys have the roles below.

**Keys:** the release App Store key (ASC_KEY_ID / ASC_API_KEY_P8, App
Manager per RELEASING.md) set the Pro subscription's price and availability
on 11-13 (appstore-add-territory apply run 43478608446), the same permission
area as intro offers; expected to work. The Sales key (ASC_SALES_*) is read
only and is not used. The Play service account edited the Pro subscription
through the same monetization API on 11-19 (play-subscription-listing run
44543917581); expected to work. Neither can be proven without a write: a
403 in the apply run is printed with the fix (App Manager/Admin key; Play
Console permission to manage the app's products).

**Risks:**
- iOS plugin not compiled (no Xcode here); Android `PurchasesPlugin.java`
  parse-checked only (javac without the Billing library); `OfferChoice.java`
  compiled and unit-tested.
- App Review 3.1.2 asks that the billed amount be the most prominent price
  and the trial subordinate. $8.99/mo is the largest price on the sheet
  (tier card) and bold in the line under the button, but the button itself
  says "Start 7-day free trial". If Apple rejects it: button "Subscribe —
  $8.99/mo", line "Starts with a 7-day free trial ..." (one function,
  `trialOfferText`).
- Web "once per person" is per browser and per known email; a new email in
  a new browser can start another web trial (recorded as a repeat only when
  the email returns). A card-fingerprint check would close it; worth it
  only if repeats show.
- Stripe mapping change affects every web subscriber (1 today): a failed
  renewal keeps Pro 3 days from the failed charge (was: to the next period
  end); unpaid/paused now end Pro at once.
- Play `P1W`: if Play refuses it, run with `play_duration=P7D`, but only once
  nearly all Android users have 1.13.4 (1.13.3 would show "Try free for a
  P7D").
- Google paying count while the trial is live is a lower bound (a
  re-subscriber in the last 7 days is counted as a possible trialist).
- A store-linked email still follows the transaction it was shown: after a
  trial converts, other devices stay Pro only once the app has re-verified
  (now daily, on launch); an app not opened for days lets them lapse until
  it is.

**Tests (2026-11-30, branch head b9fa0676 and later docs-only commits):**
- `tools/regress.sh --quick`: 94 passed, 0 failed, 0 skipped (includes the
  new `trial_sheet_unit` 48, `trial_entitlements_unit` 37,
  `test_android_offer_choice` 10 JUnit, `test_store_trial_offers`,
  `test_store_subscribers`, and `scorecard_unit` 172).
- `--only 'trial|pro_sheet|funnel_events|free_email_alert_ui|free_instant|cars_feed|/e2e\.sh|e2e-ops|e2e-devices|scorecard'`:
  12 passed, 1 failed: `cars_feed_e2e`, its 3 known date checks ("New: only
  cars set out today or yesterday" n=0, empty new-cars line, no divider; the
  data's newest set-out is 11-27), as on main. `trial_sheet_e2e` 65/0,
  `pro_sheet_fold_e2e` pass.
- `backend/site-proxy/test/e2e.sh` (by hand, wrangler): 43 passed, 0 failed.
- Layout `ui_no_truncation` both halves: FAIL, 18 distinct failures, all at
  200% text (zip/yard-name/yard-search placeholders, Pro car-detail price
  row at 320) plus 3 data/date setup errors (feed-since, divider, pf-am-cv).
  The same screens on origin/main (`git archive` copy) fail identically;
  no failure is on the Pro sheet.
- Not run: the iOS build (no Xcode), the Android build (no SDK), any
  workflow.

## 1.13.5 — dispatched 2026-12-01 16:40 UTC (owner, 2026-12-01: "ship")

- What's in it: the Alerts fix (an alert opens Alerts with its car on top,
  fetched past the caches; the car from the push until the list has it;
  matching cars first, watches folded, "+ Add a vehicle"); a push that lands
  while the app is open shows as a banner (capacitor.config.json
  PushNotifications presentationOptions badge/sound/banner/list). Shell
  sw `jh-v227`. Details: ops/design.md, ops/hub.md 2026-12-01.
- Notes (both stores): "Tapping an alert now opens the car it found, even
  right after a scan. The Alerts tab shows your matching cars first, and
  alerts show as a banner while the app is open."
- Android: run 46694047222, version_name 1.13.5, versionCode blank (47),
  track production.
- iOS: 1.13.4 (build 45) is IN_REVIEW (asc-status run 46694015986), and App
  Store Connect takes one version in review at a time; submitting now would
  pull 1.13.4. So: run 46694409963 builds 1.13.5 build 46 to TestFlight
  (submit=false); once 1.13.4 is approved, submit build 46 with
  `submit_only=true` (the owner's "ship" covers it). Scheduled check does it.
- release-ios "Commit version bump" no longer fails when the version is
  already in the file (3e82ffb1).
- 2026-12-01 17:07 UTC: Android run 46694047222 success (versionCode 47 /
  1.13.5 uploaded to production, bump 61ddf617). iOS run 46694409963 attempt
  1 never started ("not acquired by Runner of type hosted": GitHub macOS
  capacity), rerun as attempt 2: archive + upload succeeded, build 46 in
  TestFlight, bump 9626583f (the new commit-step guard was not needed).
  Submission waits for 1.13.4 to leave review (checks 23:30 UTC today and
  12-02 15:00 UTC).
- 2026-12-01 17:28 UTC owner: "remove 1.13.4, just do 1.13.5 and ill
  expadite it". Submit run 46699831810 never got a macOS runner (twice);
  release-ios now runs submit_only on ubuntu-latest (23d3f485: conditional
  runs-on, perl version bump, fastlane installed when missing). Run
  46703061694: withdrew the IN_REVIEW 1.13.4 submission (HTTP 200), deliver
  renamed the editable version to 1.13.5, attached build 46, notes below,
  "Successfully submitted the app for review". asc-status: 1.13.5
  WAITING_FOR_REVIEW build 46; 1.13.3 stays live until 1.13.5 is approved
  (automatic release). iOS never ships 1.13.4.
- iOS notes (covers 1.13.4 too): "New subscribers can try Pro free for 7
  days, and the Pro screen shows exactly what you'll pay and when. Tapping an
  alert now opens the car it found, even right after a scan. The Alerts tab
  shows your matching cars first, and alerts show as a banner while the app
  is open."
- The owner requests the expedited review with Apple.
- 2026-12-01 ~19:50 UTC: **web trial ON.** Owner: "stripe settings are
  done, turn on the web trial" (trial-ending reminder email and portal
  cancelling, both dashboard-only; not verifiable from here).
  `STRIPE_TRIAL_DAYS = "7"` in backend/site-proxy/wrangler.toml (ccc37622);
  deploy-workers success; one read of /api/ent/config: {"billing":true,
  "trialDays":7}. Tests before the switch: trial_sheet unit+e2e,
  trial_entitlements_unit, pro_sheet_fold_e2e, test_store_trial_offers 5/0.
  backend/wrangler.toml stays "0" (that Worker's Stripe checkout is not the
  live one; STRIPE_PRICE_PRO is empty there).
- 2026-12-01 23:31 UTC check: iOS 1.13.5 build 46 still WAITING_FOR_REVIEW
  (submitted 17:28); 1.13.3 live. Play: production 1.13.5 (47) status
  completed, rollout 1 (Google's own review state is not readable by our
  tools). First scan with the Pages wait (run 46714227814, sha 96ad0772):
  "GitHub Pages deployed 96ad0772 after 77s; waiting 35s", then the API push
  committed 660 shards (scrapedAt 19:42:32Z). Works as designed: alerts went
  out ~2 min after the scan commit, with the data already on the site.
- 2026-12-02 15:02 UTC: **iOS 1.13.5 READY_FOR_SALE** (review submission
  COMPLETE; the owner had asked for an expedited review). app-store-version
  run recorded ios.latest 1.13.5 (liveAt 15:02:58Z), so the in-app "Update
  available" card now points 1.13.3 users at it. Play: production 1.13.5
  (47) completed, rollout 1.

## Android 1.13.6 (48) — checkout fix, INTERNAL track only (2026-12-06)

Owner 2026-12-06: "Go fix android checkout". Production waits for the
owner's "ship" (standing rule 1). iOS is not part of this release (its
plugin is unchanged; the app.js counting reaches iOS with its next build and
does nothing there).

- Why: Android, 30 days to 12-06 (usage-stats run 47676571886): 11 taps,
  3 bought, 1 trial (12-04), 6 failed (network 3, store 2 both on 12-02,
  store-unavailable 1), 1 incomplete; the price did not load on 27 sheet
  opens (network 14, store-unavailable 10, store 3). Intermittent, as with
  Play connection trouble.
- Causes in the plugin (302feca6a): a connection started per call (two at
  once: Play refuses the second with DEVELOPER_ERROR "Client is already in
  the process of connecting", counted "store"); every Play call tried once;
  the product re-read at the tap; ITEM_ALREADY_OWNED and a payment whose
  answer was lost reported as failures; a connection Play never answers
  would wedge billing until restart.
- Fix: ConnectionGate (one shared attempt, 15 s per waiter, abandoned with
  its client when nobody waits), BillingRetry (codes -3, -1, 2, 6, 12 tried
  twice more, 0.7 s and 2 s), product reuse under 15 min, purchase records
  read after "already owned" or a transient sheet error, data.billingCode on
  rejections.
- App/scorecard (eddfc5414): checkout-end/owned ("already had Pro (turned
  back on)"), iap-billing-code/<purchase|product>-<n> counters and a
  "Google Play's codes behind the failures" line in the daily email.
- Tests: tools/test_android_billing_sim.py, the real plugin against a
  scripted Play with the real Billing 8.0.0 classes: 19/19 (the plugin as
  shipped in 1.13.5: 15 of 19 fail). Now a step in release-android.yml
  before the build. JUnit 25/25 (OfferChoice 10, BillingRetry 7,
  ConnectionGate 8). scorecard_unit 175, funnel_counters_unit all pass,
  funnel_events_e2e 166 pass, trial_sheet_unit 48.
- Notes (en-US): "Pro checkout is more reliable: when Google Play is slow to
  answer, the price and the Subscribe button try again on their own, and if
  your Google account already has Pro it turns on right away."
- Dispatched 2026-12-06 ~17:22 UTC, run 47678645714, track internal.
- Result: run 47678645714 success (simulation step passed on the runner,
  bundleRelease built, uploaded, version bump 48 committed to main).
  play-status run 47678992326: internal 1.13.6 (48) completed, production
  1.13.5 (47) completed. Owner asked for "ship" 2026-12-06.
- 2026-12-06 owner: "Ship". Run 47684599995 (track production, versionCode
  49, same notes): every step success incl. the simulation; bump commit
  2d0ec66ae; docs/app-version.json android.latest 1.13.6 (releasedAt
  18:23:01Z), so older Android installs get the "Update available" card.
  play-status run 47684968563: production 1.13.6 (49) completed, rollout 1.
  Google's own review state is not readable by our tools.
- Watch: the daily email's Android checkout lines for the week to 12-13
  (outcomes + "Google Play's codes behind the failures"). min.android left
  "" (a forced update would block free users too; not proposed).
- To ship (after the owner's "ship" only): dispatch release-android.yml
  with version_name 1.13.6, version_code blank (it becomes 49: this run
  commits 48 back to main and Play takes each code once), track production,
  the same notes; then play-status.yml.

## Next app release: do not count store test devices (hub, 2026-12-08)

Not started; rides along with the next release (owner's "ship" as usual).
Play's pre-launch report (Firebase Test Lab) runs every Android upload and
was counted as customers: 12-06 had 17 first visits, 15 Pro sheet opens and
14 Play failure codes from 1.13.6 within hours of upload (ops/hub.md
2026-12-08). Proposal: Android native reads Settings.System
"firebase.test.lab" and the web shell turns analytics off when it is "true"
(docs/app.js analyticsOff); iPhone: skip counting in App Review/TestFlight
sandbox builds. Needs a test in tools/test_android_* and funnel_counters_unit.

## Google Play product requirements by 2027-02-15 (hub, 2026-12-10)

Google Play's 12-09 developer update: from 2027-02-15 an app with more than
10 MB of DEX code must reach 25% "optimization, shrinking and obfuscation"
coverage (R8), and every app must keep memory under Play's P90 limits.
Missing either can bring reduced visibility, update limits or paused
installs.
- DEX: the 1.13.6 (49) bundle carries 10.30 MB of DEX (classes.dex 8.80 MB +
  classes2.dex 1.99 MB, from the release-android artifact). That is over the
  line, and `android/app/build.gradle` has `minifyEnabled false`. The next
  release needs R8 on (`minifyEnabled true`), with keep rules for the
  Capacitor plugins registered in MainActivity and for Play Billing, then a
  full checkout and push test on the internal track before anything goes
  further (owner's "ship" as usual).
- Memory: Play Console → Android vitals shows our P90. Not readable from
  here; the web view holds about 327k cars in memory.

## 1.13.7: INTERNAL tracks only (Play internal, TestFlight) (hub, 2026-12-10)

Owner 2026-12-10 16:00 UTC: "Yes to both, start the parts session" (yes to
building the next release to the internal tracks only). Nothing goes to
Play production or App Store review until the owner says "ship" (standing
rule 1).

- R8 on for Android (Google Play's 2027-02-15 rule above): `minifyEnabled
  true` with `proguard-android-optimize.txt`, compat mode
  (`android.enableR8.fullMode=false` in android/gradle.properties; full mode
  can follow once 1.13.7 has run a week without new crashes).
  `android/app/proguard-rules.pro` keeps our package whole and line numbers;
  Capacitor's own rules keep every plugin class and method by name.
  - Local unsigned build of this commit (AGP 8.13, same steps as the
    workflow): DEX 2.05 MB (1.13.6: 10.30 MB), bundle 4.08 MB, mapping file
    inside the bundle (Play Console uses it for crash traces), 94% of 3,484
    classes renamed. Checked in the shrunk DEX: Purchases, Review, AppEnv and
    the four npm plugins keep their class and method names and their
    @CapacitorPlugin / @PluginMethod annotations; the bridge's postMessage,
    Firebase Messaging's registrar, the push service and Play Billing's
    purchase screen keep theirs. Not run on a phone here (no emulator in the
    cloud container): the internal-track test below is that check.
  - release-android.yml: new step "Bundle DEX and R8 mapping" prints the
    sizes and warns when the mapping is missing or DEX passes 10 MB.
- Store test devices not counted (the 12-08 item above): AppEnv plugin on
  both shells. Android: `Settings.System` "firebase.test.lab" == "true"
  (Firebase's documented check; Play's pre-launch report runs on Test Lab).
  iPhone: the App Store receipt file is "sandboxReceipt" (TestFlight, App
  Review); the plugin sits in MainViewController.swift so the Xcode project
  needs no new file entry. The web shell holds its events until the answer
  (4 s at most); only a "yes" drops them; no plugin, an error or no answer
  counts as before. The website never waits.
  - Tests: tools/test_android_app_env.py (new, 21 checks; also a step in
    release-android.yml before the build), funnel_counters_unit 200 pass
    (new "test device" group), funnel_events_e2e 172 pass (shells answering
    yes and no), billing sim 19/19, offer choice / retry / gate all pass,
    app_card, trial_sheet, app_version, yard_list, free_email_alert_client
    units pass.
  - How to tell it works: after the 1.13.7 internal upload, the daily email
    should show no burst of Android first visits / Pro sheet opens / Play
    codes like 12-06's (17 / 15 / 14 within hours of the 1.13.6 upload).
- Also in this build (already live on the website): Ram watches catch Ram
  pickups a yard lists under Dodge, 2011 Dakota both makes, a "Ram" watch
  takes any Ram, series watches skip vans (d63f0bba0, c74b99497,
  d6b303da8); Pick-n-Pull's renamed models mapped back (8a0230f37,
  465f0341e). iPhone also gets the 12-06 checkout counters (eddfc5414).
- Notes (en-US): "Watches now catch Ram pickups however a yard lists them
  (Dodge or Ram, 2011 Dakota included), and cars at yards that renamed their
  models still match. Smaller Android app."
- Owner test on a phone before "ship": the app opens and lists cars; the Pro
  sheet shows the price and checkout opens Google Play / the App Store; a
  watch alert arrives as a push.
- Notes as dispatched: Android adds " The app is also a smaller download."
  to the text above; iPhone has the text above only.
- Android: run 48592163587 success on 32b84be16 (both test steps passed on
  the runner; "Bundle DEX and R8 mapping": classes.dex 2.05 MB, mapping in
  the bundle: yes; no size warning). Uploaded to internal as 1.13.7 (50);
  bump committed to main. play-status run 48592926391: production 1.13.6
  (49) completed (unchanged), internal 1.13.7 (50) completed.
- iPhone: run 48592169356 success (waited 10 min for a Mac runner;
  ARCHIVE SUCCEEDED with the AppEnv plugin, upload succeeded, submit step
  skipped). Build 1.13.7 (50); bump 209df0f65. asc-status run 48595459310
  (16:41, minutes after upload): build 50 not listed yet (Apple still
  processing); App Store version still 1.13.5 READY_FOR_SALE, no new
  version created. Apple's upload warning about the iOS 27 SDK (April 2027)
  is the known item (reminder set for 2027-01-15).
  asc-status run 48597540802 (16:49): build 1.13.7 (50) processing=VALID,
  internal=IN_BETA_TESTING, group Main Tester (in TestFlight now); App
  Store version still 1.13.5 READY_FOR_SALE.
- To ship (after the owner's "ship" only): release-android.yml with
  version_name 1.13.7, version_code blank (becomes 51), track production,
  the Android notes; release-ios.yml with submit_only=true, build_number =
  the TestFlight build above, marketing_version 1.13.7, the iPhone notes;
  then play-status.yml and asc-status.yml.

- 12-10 19:41 asc-status 48631063290: 1.13.7 (50) VALID, IN_BETA_TESTING
  (Main Tester); App Store 1.13.5 READY_FOR_SALE; nothing submitted.
  Gap (hub): the TestFlight beta app description (en-US) is placeholder
  text, "Blah blah testing testing". Testers see it in TestFlight, and it
  matters if the external "Friends" group is ever used. Fix the next time
  App Store Connect is touched: set a one-line real description on
  betaAppLocalizations. It is not a release and needs no review.

- 12-10 ~21:00 (hub, owner's yes) Fixed: the TestFlight description is now
  fastlane/testflight/description.txt, set by asc-beta-info.yml (apply=true;
  dry run by default). Runs 48645711911 (dry) and 48645851362 (apply; read
  back matched); asc-status 48646007587 shows it. To change the text: edit the
  file, push, dispatch asc-beta-info.yml with {"apply":"true"}.
  Next (suggestion, not done): build 1.13.7 (50) has an empty "What to Test".
  release-ios.yml could set it from the release notes on each TestFlight
  upload (betaBuildLocalizations whatsNew), so testers see what changed.

## Android 1.13.6 checkout: the first week (hub, 2026-12-13)

Scheduled check (trig_013ptBEMo3Ee6DWdDNMUP2kT). usage-stats run
49132515408 (12-13 16:12 UTC; 12-13 is a part day). Android only, counts.

- After, 12-07 to 12-13 (1.13.6 on production since 12-06 18:23): 26 first
  visits, 22 Pro sheet opens, 1 Subscribe tap (12-09, backed out at
  Google's sheet: checkout-end/cancelled), 0 failed, 0 incomplete, 0
  bought or trial in the app. Price not loaded 5 times, all on 12-10:
  network 3 (Play code -3, timeout, x3), store-unavailable 2 (Play code 3,
  billing unavailable, x2). The other six days the price loaded on every
  open (16 of 16).
- Before, same report, 11-14 to 12-06 (the 30-day window now starts 11-13):
  13 taps: 3 bought, 1 trial (12-04), 8 failed (network 3,
  store-unavailable 3, store 2), 1 incomplete. Price not loaded 39 times
  (store-unavailable 20, network 15, store 4), on 7 of the 23 days. That is
  the 12-06 baseline (11 taps, 6 failed, 27 price failures, run
  47676571886) plus the 12-06 evening test-phone run (2 failed taps, 12
  price failures).
- 12-10 is the day 1.13.7 (50) went to Play internal (~16:30 UTC), the first
  build that does not count Firebase Test Lab phones. First visits that day:
  6 (12-08: 7, 12-09: 6), not a burst like 12-06 (17, two uploads) or 12-01
  (17). So the check silenced most of the pre-launch run, if not all. The 5
  failed price loads could be one test phone without the "firebase.test.lab"
  setting (a robot opening the sheet five times looks exactly like this) or
  a customer whose phone can't reach Play billing. Day counts can't tell
  them apart. The next Android upload is the test.
- Not visible: how many Android users run 1.13.6. Events carry no app
  version. Billing codes come only from 1.13.6 and later and only when
  something fails, so the 12-10 five are 1.13.6 or 1.13.7 and the other
  days say nothing.
- Store counts (store-subscribers 49069002149, as of 12-11): Google Play 6
  active (4 on 11-26), none in a free trial by the report's 7-day bound.
  The app counted no Android purchase after 11-23, only the 12-02
  "incomplete" (one person, two "already connecting" errors first) and the
  12-04 trial. The likeliest +2 are those two: the trial converting, and
  the 12-02 payment going through after the app lost Google's answer (the
  case 1.13.6 fixes). Not provable from counts. App Store: 4 paid + 1 in
  trial (Start Introductory Offer 12-07; another $0 subscription unit on
  12-12; the app counted iPhone trials on 12-07 and 12-12).
- Verdict: no Android checkout failures since the fix, and prices load.
  One tap in a week says little about purchases either way. Nothing to
  change. Re-check folded into the 12-24 check-in (trig_01LPU9du3byrcW9bM2x5UG4Y).
- Gap (suggestion, not done): count launches by app version (e.g. one
  `app-version/<v>` event per launch, from the version the native build
  stages; a Worker allowlist entry, no schema change), so checks like this
  can say which build an error came from and how fast people update. Needs
  an app release; best in the one after 1.13.7.

## 1.13.7: SHIP (owner 2026-12-13 ~16:25 UTC: "Update? Ship if you thinj")

The owner left the call to the hub. The hub's call: iPhone now; Android once
the R8 build has run on a device (it had only been checked by reading the
shrunk DEX, and the owner's phone test of the internal build is not known to
have happened). App shells unchanged since the 1.13.7 builds except version
numbers (`git diff 32b84be16 -- android ios native capacitor.config.json
package*.json`: build.gradle and project.pbxproj bumps only).
- iPhone: release-ios 49135138999 (submit_only, build 50, marketing 1.13.7,
  notes as in TestFlight: "Watches now catch Ram pickups however a yard
  lists them (Dodge or Ram, 2011 Dakota included), and cars at yards that
  renamed their models still match."). deliver: version 1.13.7 created,
  metadata unchanged (no fastlane/metadata change since 11-17), the six
  screenshots re-sent, build 50 selected, "Successfully submitted the app
  for review" 16:38:26, automatic release on approval. asc-status
  49135415165: 1.13.7 WAITING_FOR_REVIEW, build 50; 1.13.5 still on sale.
  (TestFlight's version list also shows a "2.0" pre-release: the stray one
  the owner already expired, `ops/hub.md`; App Store Connect keeps listing
  expired version numbers. Nothing to do.)
- Android: new android-smoke.yml + tools/android_smoke.mjs (100a143e4): the
  release APK, R8 as in the store build, on an API 35 emulator; every
  plugin called from JavaScript, cars for a ZIP, logcat scanned. Run
  49135403129. Production upload only if it passes.
- Run 49135403129: no result. The app installed, ran (pid 2008) and the
  check attached to its WebView at https://localhost/; 40 s later the
  emulator itself was gone (teardown's `adb emu kill`: "could not connect
  to TCP port 5554"), the devtools connection closed with a call
  outstanding, and Node quit (exit 13, unsettled await) before writing
  anything. Not an app failure, and not a pass either.
- d44928614: the check now times every call, re-attaches after a closed
  connection, waits out a page reload (noted, never silent), streams logcat
  from launch so it survives an emulator crash, and says plainly when the
  emulator, not the app, stopped. Dry-run locally against the web shell with
  a stand-in adb: normal, page reload, page replaced and emulator-gone cases
  each end with the right result (the last in ~2 min, exit 1, files
  written). Workflow: API 35 and API 34 side by side, 4 GB emulators, host
  memory / kernel OOM log / emulator crash reports kept. Run 49137399311.
- Run 49137399311: both emulators died again, and this time the check said
  so and kept the evidence. API 34: app installed, running (pid 2463),
  MainActivity displayed in 3.4 s, WebView renderer started (WebView 113);
  host-side "Failed to find ColorBuffer: 62 / Failed to bind to texture:
  invalid color buffer" as it started drawing; logcat (streamed) ends 2 s
  later, emulator gone. API 35: attached, web shell loaded 4 s after launch,
  emulator gone right after (logcat ends 17:02:50). Host: 11 GB free, no
  OOM kill in the kernel log, disk 78 GB free. No FATAL, no missing class
  or method in either logcat. An app cannot take down the emulator process;
  the emulator's software GPU path (gfxstream + SwiftShader Vulkan, emulator
  37.3.10) can. Not an app result either way.
- 20b86c5cb: two ways round it, both API 35. sw-render: this test copy only
  sets android:hardwareAccelerated="false" (WebView draws on the CPU; a
  manifest attribute, so R8 keeps and renames the same code). no-vulkan:
  the store APK as built, emulator with -feature -Vulkan. Run 49138342619.
- Run 49138342619: no-vulkan attached, shell loaded 2 s after launch, then
  the emulator went the same way (no output, no crash dump; netsim logs
  show only the emulator's stream closing). sw-render never ran: Gradle got
  "Could not find org.jetbrains.kotlin:kotlin-stdlib:2.2.0" (and
  commons-io, httpmime) from Maven Central, which served them a minute
  earlier to the other job. Pattern across all runs: guest logcat stops
  ~2 s after the WebView starts drawing (host "Failed to find ColorBuffer"
  just before, API 34), emulator process gone ~60 s later: the emulator's
  hang watchdog timing. The app's map is WebGL (MapLibre) but only drawn
  when the yards map is opened, not at launch.
- Seen in passing (not R8, not a blocker): the WebView console shows
  "Error injecting safe area CSS: TypeError: Cannot read properties of null
  (reading 'style')" twice at launch, from Capacitor's native side. The shell
  uses `env(safe-area-inset-*)`, not Capacitor's injected variables, so
  nothing on screen depends on it. Worth a look by whoever next upgrades
  Capacitor.
- 31803e520: run 49139389753, all API 35: sw-render, guest-gpu (APK as
  built, -gpu guest), sw-guest (both); the build retries once.
- Run 49139389753: all three emulators held (guest-gpu: the image turned
  -gpu guest into lavapipe; sw-render on the default GPU mode). Every plugin
  registered; App, AppEnv (testDevice: true), Purchases (billingCode 3,
  "billing isn't available": no Play Store on the image, the right answer),
  Review and StatusBar answered. **PushNotifications.checkPermissions and
  Geolocation.checkPermissions answered nothing** (the test then stopped on
  its own bug: an empty answer broke its report line).
- **Why (R8 bug in 1.13.7 build 50, internal track only).** The 1.13.7-50
  bundle (release-android 48592163587 artifact) has Capacitor's annotation
  types renamed (CapacitorPlugin -> j1.b, Permission -> j1.c, ...) with the
  plugins' permission lists intact, but `PluginHandle` has no annotation
  field left and `Plugin.getPermissionStates()` is compiled to "log
  'missing @CapacitorPlugin annotation', return an empty map". Also gutted:
  `getPermissionStringsForAliases` (same), `isPermissionDeclared` (always
  false), `requestPermissions` (straight to the legacy path),
  `requestAllPermissions` (returns without answering the call: the JS
  promise never settles). R8 saw no class implementing @CapacitorPlugin
  (Android makes annotation objects at runtime) and decided the stored
  annotation was always null. Effect on phones: turning on alerts and "Near
  me" could not ask for permission (hang or no-op). Capacitor's own rules
  keep plugin classes, not its annotation types. iPhone unaffected.
- Fix 955c5d40a: `-keep class com.getcapacitor.** { *; }` (classes,
  interfaces, annotation types) in proguard-rules.pro. The smoke test now
  grants notification and location permission with adb and requires check
  and request to answer "granted" for both plugins, and a location to come
  back. Dry-run locally both ways (fixed: pass; empty answers: 4 failures).
  Run 49140511250 (guest-gpu, sw-render). Production only if it passes,
  as a new build (versionCode 51) from a commit whose app files match it.
- Recommendation (release workstream): make production uploads run this
  emulator test first (a job the upload `needs`), so an R8 or plugin change
  cannot reach Play production untested again.
- Run 49140511250 (955c5d40a, guest-gpu and sw-render): **the fix works.**
  PushNotifications check and request `{"receive":"granted"}`, Geolocation
  check and request `{"coarseLocation":"granted","location":"granted"}`.
  Two failures, both on the test's side: getCurrentPosition timed out
  (a balanced-power request; the emulator has GPS only, no Wi-Fi or cell
  location), and no cars for 95112, the screen showing "Couldn't load
  inventory" with no JavaScript error (the app catches it).
- 155163151: the test records every request to yardscout.io the WebView
  makes (status, or the error and CORS reason), and when no cars show, a
  fetch from inside the page, the app's state and the app's own retry. It
  asks for a high-accuracy location after a fresh GPS fix. The workflow
  makes one request from the runner to compare. Dry-run locally three ways
  (local data; data from yardscout.io: 40 cars; yardscout.io blocked: the
  probe and the four failed requests reported).
- Run 49142246801 (155163151): **ALL PASS on both** (guest-gpu, sw-render).
  Every plugin answers; permissions granted; location 37.338, -121.886; 40
  cars for 95112. The runner's own request for
  yardscout.io/data/inv/manifest.json: `HTTP 403, cf-mitigated: challenge`.
  In sw-render the app's /geo, yard_health, model_lifespan and sale_events
  requests were refused the same way (net::ERR_FAILED,
  MissingAllowOriginHeader: the challenge page carries no CORS header)
  while the manifest and shards came through. So run 49140511250's empty
  list was Cloudflare's bot check refusing a datacenter machine (known since
  10-27: backend/src/comps.js, grant-pro.yml), not the app. A later run can
  fail the same way; the notes then name the refused requests.
- **17:49 UTC: release-android 49142891172 dispatched**, 1.13.7, versionCode
  51 (current + 1), track production, from 155163151: the tested commit,
  main's head at dispatch, so the app files are the ones that passed. Notes
  as body_android_ship (Ram watches, renamed models, smaller download).
- Run succeeded 17:53: DEX 2.11 MB (build 50: 2.05; the keep rule adds
  Capacitor's core back), R8 mapping in the bundle, Play edit committed.
  The uploaded bundle (artifact yardscout-1.13.7-51.aab) read with
  androguard: the annotation types keep their names
  (com.getcapacitor.annotation.CapacitorPlugin, Permission, ...),
  PluginHandle has its pluginAnnotation field again, Plugin's permission
  methods have their real bodies, and both plugins carry their permission
  lists. play-status 49143265330: **production 1.13.7 (51), status
  completed, rollout 100%** (Google review pending); internal still 1.13.7
  (50), which internal testers no longer get (51 is higher).
- After it is live: watch the `push-enabled` and `gps-used` counts in the
  usage stats for a few days (both need the permission code build 50 lost;
  only the internal track had build 50).

## Android production: emulator test first, staged rollout (owner 2026-12-13: "Yes, do what you think")

- `release-android.yml`, `track=production`: job `emulator-test` calls
  `android-smoke.yml` (guest-gpu set-up) on `github.sha`; `build-upload`
  then checks out that same commit and runs only if the test passed. No
  pass, no upload. `skip_emulator_test` + `skip_reason`: the owner's
  explicit say-so only (an emulator outage); the run summary shows it.
- `rollout` input, default 20: the upload goes to that percent of users
  (status inProgress, userFraction). 100 = everyone at once, as before.
  docs/app-version.json keeps a staged release under `android.pending`; the
  in-app update card is not shown for it.
- `play-rollout.yml` (tools/play_rollout.py, offline tests
  tools/test_play_rollout.py, 39 pass): show / raise / complete / halt /
  resume. Complete sets `android.latest` (the 48 h review wait counts from
  the upload). Routine: next day, look at play-status, the daily email and
  the usage stats, then complete. Halt is always allowed.
- The emulator test's build reads the data files from GitHub Pages
  (benvuolo.github.io/yardscout/) instead of yardscout.io, because the
  zone's bot check answers GitHub's runners "403, cf-mitigated: challenge"
  at random (run 49140511250 lost its car list to it). Store builds are
  unchanged.
- Not testable without a release: the production path of
  `release-android.yml` (it needs a "ship"). Checked: actionlint 1.7.12 on
  all three workflows (it validates the call's inputs), the rollout tool's
  offline tests, the data-address swap on a stand-in file, and a manual
  `android-smoke.yml` run plus `play-rollout.yml action=show` (below).
- Manual `android-smoke.yml` run 49158955753 on c4d6d08e8 (both set-ups,
  the first run through the new plan job and the GitHub Pages data swap):
  **ALL PASS** on guest-gpu and sw-render. 40 cars for the zip, a GPS fix
  (37.338, -121.886), every data request answered 200 by GitHub Pages
  (`pages:` in the net list). The runner's own request to
  yardscout.io/data/ was challenged again (`403, cf-mitigated:
  challenge`), so the swap is needed. Known limit of the test build: `/geo`
  (the "where does this connection appear to be" guess) is served only by
  the yardscout.io edge Worker, so in the test build it goes to Pages and
  404s; the app then asks for a zip, as it does whenever /geo fails. The
  store builds are unchanged.
- play-rollout.yml `action=show`, run 49158958010: tests pass, "Play now:
  1.13.7 (51) status=completed rollout=100%".

## "Couldn't load inventory", counted (2026-12-13, hub; owner: "Yes, do what you think")

- docs/app.js (COULDN'T LOAD INVENTORY, COUNTED): each page load (an app
  launch or a web visit) sends one `inv-load/<outcome>` for its FIRST
  inventory load: `ok`, or `failed-<why>` when the Cars list showed
  "Couldn't load inventory" (why: `offline`, `http-<status>`, `bad-data`,
  `network`, `app-error`). A later refresh in the same page load is not
  counted. The web counts from this push (sw jh-v236); the apps from the
  release after 1.13.7 (they carry the web code of their build).
- A real WebView cannot read a Cloudflare challenge page (no CORS header),
  so a bot-check refusal counts as `network`, the same as a dropped
  connection on a phone that says it is online. `http-403` means the host
  answered 403 with CORS headers (not Cloudflare's challenge).
- Daily ops email (backend/src/ops_monitor.js): funnel row "Inventory
  didn't load" per platform (a dash where no build counted a visit in the 7
  days), a note with the 7-day figures and reasons in words, and an OPEN
  ISSUE `inv-load-failed:<platform>` when yesterday at least 3 visits, and
  10% of that platform's counted visits, opened to the error with the
  device online.
- When the open issue fires: (1) which reason? `network` on one app
  platform points at the yardscout.io zone's bot check (Bot Fight Mode /
  "Block AI bots", ops/hub.md 11-14) or the edge Worker; `http-5xx` at
  GitHub Pages or the edge; `bad-data` at a scan that published a broken
  file; `app-error` at our own code (look at the last shell change). (2)
  One request to https://yardscout.io/data/inv/manifest.json from a
  workstation, and usage-stats ("inventory load per visit") for the days
  around it. No bypass of the bot check from our side (rule 2): the fix is
  a setting the owner changes, or the data served from a host that does
  not challenge.
- Tests: backend/test/inv_load_counter_unit.mjs (43 checks: the real app
  code in a vm, the wiring, the email row / note / issue thresholds, and
  the whole daily report on SQLite) and backend/test/inv_load_e2e.mjs (21,
  Chromium: web ok / 503 / unreachable / offline, a reload counts again, a
  refresh does not; the Android shell ok / 403 / refused). Also run: all 39
  backend unit files exit 0; funnel_events_e2e 172 PASS, 0 FAIL.

## iPhone 1.13.7 build 50 REJECTED (hub, 2026-12-17)

Owner: "Apple Store rejected latest ship". asc-status 49963730287: version
1.13.7 state=REJECTED, review submission (sent 2026-12-13 16:38)
UNRESOLVED_ISSUES. 1.13.5 (46) stays on sale, so users are unaffected.
Apple's reason is not in the API or the Gmail inbox: waiting for the
owner to paste the App Review message (App Store Connect → the app →
App Review). Fix, then resubmit only on the owner's "ship" (rule 1).
- Reason (owner's screenshot, review 2026-12-16 on iPad Air 11" M3):
  Guideline 2.3.7 Accurate Metadata: screenshots reference price; "free"
  counts as a price reference. Culprit: slide 05_alerts sub-line "Free on
  one watch. Pro on every watch."
- Fixed: sub-line now "Set a watch. We check every yard near you." in
  `tools/capture_store_shots.py` and repainted on both 05_alerts.png (iOS
  1320x2868, Android 1080x2160; same capture, Inter Medium, same colours;
  Python Playwright is not on this container, so no recapture). Other
  slides read: no app-price wording. 06_value shows part prices ("Yard
  $44.99 · Save ~$85–$260"): part data, not the app's price; left as is.
- Resubmit: release-ios.yml submit_only=true, marketing_version 1.13.7,
  build_number 50 (deliver uploads the screenshots with the version).
  Waits for the owner's "ship" (rule 1). Play listing images updated in the
  repo; they go up with the next store-listing run.
- Owner "Yes" (= ship) 2026-12-17. release-ios 49973797705 (submit_only,
  1.13.7 build 50, same notes): six screenshots re-uploaded incl. the new
  05_alerts, "Successfully submitted the app for review" 04:14 UTC,
  automatic release on approval.

## 1.13.8: SHIP (owner 2026-12-22 ~16:43 UTC: "Ship 1.13.8")

Owner tried TestFlight 1.13.8 (51) first ("looks good"). No app change between
the test builds and the ship (only version numbers, tests, ops).
- What is new for app users since 1.13.7: touch feedback (Buzz plugin), the new
  Pro sheet and one free car a week, cars load again by themselves after a lost
  signal, watches that name a body style, paint-colour cards, the alert offer
  when nothing is near, "Coming <day>", the daily active count, the inventory
  load count (`inv-load/*`), the Pick Your Part link.
- Notes, both stores: "Feel a light buzz when you save a car or set a watch.
  Pick one car a week and see what all its parts are worth. Cars now load by
  themselves after a lost signal. Watches match body styles like sedan and
  coupe." The word "free" was taken out before sending: Apple counts it as a
  price reference (2.3.7, the 1.13.7 rejection). Keep it out of store notes.
- iPhone: release-ios 51113437997 (submit_only, build 51), automatic release on
  approval. asc-status 51114013522: 1.13.8 WAITING_FOR_REVIEW, build 51.
- Android: release-android 51113443822 (production, versionCode 54, rollout
  20%): emulator test passed, uploaded 16:53 UTC. play-status 51115536677:
  production 1.13.8 (54) inProgress rollout 0.2. Then everyone with play-rollout.yml
  action=complete, version_code 54, after a look at play-status, the daily
  email and usage stats (RELEASING.md).

## Android counts on the day of the 1.13.8 uploads (hub, 2026-12-23)

usage-stats 51260827338 and 51261420756. On 12-22 Android counted 20 first
visits (1 to 3 on 12-20 and 12-21), 14 Pro sheet opens, 10 failed price loads
(Play codes 12 six times, -3 three times, -2 once) and 2 checkout tries, both
"failed-network". Three uploads went to Play that day (15:54, 16:05, 16:53 UTC).
- **Settled as far as it can be: Google's own phones, and our check works.** The
  emulator test on the very commit that became 54 (run 51113443822) shows the
  shrunk release build answering `AppEnv.testDevice` = true when the Test Lab
  setting is on. So the phones of 12-22 do not carry that setting.
- Why Google's and not customers': since 11-28 a price has failed to load on 5 of
  the 6 days with an upload to Play (11-30: 3, 12-01: 4, 12-06: 12, 12-10: 5,
  12-13: 0, 12-22: 10) and on none of the other 20 days, with 47 Pro sheet opens
  on them. Code -2 (feature not supported) came twice in all, on 12-06 and 12-22.
  On 12-22 all 30 inventory loads worked while Play answered "network error", so
  those phones were online. 13 phones counted as "active", a counter that only
  1.13.8 sends, on the first day of a 20% rollout.
- 12-23 is the first ordinary day for 1.13.8. At 17:10 UTC: no failed price load
  on 12-23 = go on to everyone; a failed one = wait and look. Android's "active"
  row says how many phones ran 1.13.8 that day.
- For the next app version: Android can say which app installed it
  (`getInstallSourceInfo`); customers come from the Play Store
  (`com.android.vending`), a phone set up by a test script does not. Count the
  others apart from the customers instead of hoping for the setting.
- Idea: send the app version with these counters, so a new version's failures can
  be told apart from the old one's.

## 1.13.8, first ordinary day: stays at 20% (hub, 2026-12-23 17:20 UTC)

play-status 51390906474, asc-status 51390910840, usage-stats 51390914092.

- **Android:** production 1.13.8 (54) inProgress at 20%, 1.13.7 (51) for the rest. On
  12-23 until 17:12 UTC: no failed price load, no failed checkout, no failed
  inventory load; 4 first visits, 2 Pro sheet opens, 1 inventory load. But only
  **1 phone** ran 1.13.8 ("active"), too few to conclude anything. Rule of the check:
  0 or 1 = wait a day. Next look 12-24 18:10 UTC, then `play-rollout.yml`
  `action=complete`, `version_code=54` if nothing failed on more than one phone.
- **iPhone:** 1.13.8 (51) WAITING_FOR_REVIEW since 12-22 16:46 UTC, 1.13.7 on sale.
  5 paid subscriptions on 12-22 (Apple).

## 1.13.9: what is in it (hub, 2026-12-24)

Everything the website got after 1.13.8 was built (12-22, `jh-v248`), up to `jh-v260` (the first
pair of test builds, 57 and 55, stopped at `jh-v258` and lacks the speed work):

- **"Already have Pro?" works.** From 1.12.12 (2026-11-05) to 1.13.8 the form was on screen in
  both apps, but the code that listens to its buttons was behind an early return for the apps,
  so a tap did nothing. Who bought Pro on the website or got it by email could not unlock the
  app, which the Pro sheet promises. On 12-23 that was 1 website subscriber and 6 people with
  free Pro. Found by reading, proven with a click in both shells
  (`backend/test/pro_setup_e2e.mjs`). **Rule from now on: a new control in the apps is tested
  with a click in both shells.**
- One step right after Pro starts: watch the car you bought it over, or turn notifications on.
- Search by year ("2002 tacoma") and by engine; a car's photos to swipe through; Parts tab:
  the photo that shows the part, donors from the other side of a facelift left out, the
  regular headlights before HID "if equipped".
- The first cars show up faster (`ops/hub.md`, 12-24): a smaller parts file, fewer steps at the
  start.
- **Notes, both stores** (no price words, 2.3.7; nothing about buying outside the app, 3.1.1):
  "Search by year or engine, like 2002 Tacoma or 5.3 Silverado. The first cars show up faster.
  Swipe through a car's photos. The Parts tab shows the photo with the part you need. Already
  have Pro? Your emailed code now unlocks the app."
- **Order:** test builds first. iPhone: never submit while 1.13.8 waits in Apple's queue, the
  submit step would withdraw it. Android: 1.13.8 goes to everyone first. Stores only on the
  owner's "ship".
- **State 2026-12-24 02:26 UTC:** Apple approved 1.13.8; it is on sale. Test builds of 1.13.9
  are out: TestFlight **57** (VALID, group "Main Tester"), Play internal **versionCode 55**
  (completed). Both are from `main` at `jh-v258`. The first iPhone run failed because GitHub
  had no free Mac; the second went through. Android 1.13.8 (54) is still at 20%.
- **State 2026-12-24 11:18 UTC:** second pair of test builds, from `main` at `jh-v260`, confirmed by the
  status checks: TestFlight **60** (VALID, group "Main Tester"), Play internal **versionCode 56**
  (completed). Two iPhone runs before it ended after 15 minutes because GitHub had no free Mac
  (the message is "The job was not acquired by Runner of type hosted"); they used up the numbers
  58 and 59. Nothing to fix, start it again.
- **Waiting for the owner's "ship".** iPhone can go at once: `release-ios.yml` with
  `submit_only` for build **60**. Android waits until 1.13.8 is with everyone (next look 12-24
  18:10 UTC).
- The body style question of the Parts tab (`hub/body-style-1224`) is not in these builds; it
  goes into the version after.

## 1.13.8, second look: stays at 20% (hub, 2026-12-24 18:20 UTC)

play-status 51641151804, asc-status 51641155188, usage-stats 51641148206.

- **Android:** production 1.13.8 (54) inProgress at 20%, 1.13.7 (51) for the rest, internal 1.13.9 (56).
  The whole of 12-23 (no upload to Play): 8 first visits, 2 phones active on 1.13.8, 4 Pro sheet opens, 2
  inventory loads, **nothing failed**. 12-24 until 18:12 UTC: 12 first visits, 8 active, 7 Pro sheet opens, 19
  inventory loads fine, but **6 failed price loads** (Play codes -2 three times, 3, 12 and -3 once each) and 1
  failed inventory load. By the rule of 12-23 a failure means: stay at 20% and look into it.
- **What they are, as far as it can be seen:** all six fell before 15:15 UTC (the counts of 15:15, 15:25, 16:05
  and 18:10 are the same), on a day with two test uploads to Play (01:55 and 10:28 UTC, 1.13.9). Since 11-28:

  | Days | Pro sheet opens | Failed price loads |
  |---|---:|---:|
  | 7 with an upload to Play | 56 | 40 |
  | 20 without one | 51 | 0 |

  So they come with an upload, not with customers: Google's own phones trying the new test build. The one thing
  missing is proof for a single day, because the counters carry neither version nor origin. Cloudflare's look-back
  is closed to our token, and `traffic-sample.yml` only sees live requests.
- **Therefore:** the next build of 1.13.9 sends its version and where it was installed from with these counters
  (`appv/*`, `appv-fail/*`). 1.13.8 goes to everyone when a day shows no failure that belongs to it.
- **Android checkout since 12-07:** 4 real tries: 2 free trials started (12-15, 12-18), 2 backed out at Google's
  sheet (12-09, 12-14); the 2 failed ones are of 12-22 (three uploads that day). 1.13.7 went to production on
  12-13: no failed price load that day. Paid on Google Play: 5 (6 on 12-11), App Store 5 (4 and a trial then).
- **iPhone:** 1.13.8 (51) READY_FOR_SALE, 1.13.9 (60) VALID in TestFlight. 7 ratings, average 4.4; 1 written review, 5 stars.

## Counts per build: whose failure is it? (hub, 2026-12-24 20:15 UTC)

From the first app build made after this entry (1.13.9, iPhone 63 / Android 57 or later) the app sends a second
count next to five of its own, with its version and build (from Capacitor's App plugin, nothing native):

| Count | Sent with | Example |
|---|---|---|
| `appv/<tag>` | the phone was open that day | `appv/1-13-9-57` |
| `appv-new/<tag>` | first visit | |
| `appv-sheet/<tag>` | the Pro screen opened | |
| `appv-fail/<tag>-price`, `-pay`, `-load` | a price, a checkout or the inventory failed | `appv-fail/1-13-9-57-price` |

- Read it in usage-stats, "apps by version and build". The website and older builds send none; a phone that says it is a
  test phone counts nothing, as before.
- **For a staged rollout:** all failed price loads of the day minus the `appv-fail/...-price` of builds that are only on
  the internal track = what belongs to the build in the store. 1.13.8 and older have no tag, so the rest is theirs.
  On the day of a production upload Google's own test phones run that same build: look a day later.
- iPhone 1.13.9 (62) was made in between: it asks the shell's AppEnv for the same (with "store" / "other" behind the
  build number). That native part is out again: the Android release's own check (`tools/test_android_app_env.py`) holds
  the plugin to its one answer, and version and build were in the App plugin all along.
- The code: `askTestDevice`, `appTagOf`, `appTagEvent` in the app file. Said on the privacy page.

## 1.13.9, third pair of test builds (hub, 2026-12-24 21:00 UTC)

- **Android: versionCode 57** on Play internal, completed (run 51665016163, play-status 51665685226). From `main` at
  `jh-v266`. The first build whose counts carry a tag (`appv/1-13-9-57`).
- **iPhone: build 63** (run 51665019486, 13 minutes, 12 of them waiting for a Mac): VALID, internal testing, group "Main
  Tester" (asc-status 51667495180, 21:10 UTC). From `main` at `jh-v267`: the right Settings path for the location on iPhones.
- **iPhone: build 66**, run 51672356614 (uploaded 21:48 UTC), from `jh-v269`: the calm first screen on wide layouts (an iPhone held
  sideways gets one too) and the saved-zip fix. Two runs before it never began: 51667837186 was withdrawn for the zip fix,
  51670185080 ended after 15 minutes because GitHub had no free Mac ("not acquired by Runner"). Start such a run again;
  the two used up the numbers 64 and 65. **VALID, internal testing, group "Main Tester" (asked 21:53 UTC): this is the
  iPhone build to submit on the owner's "ship"** (`submit_only`, `build_number` 66).
- New since the builds of 11:18 UTC: a car or a part in one search box, the first screen (cars higher up, nothing moves),
  honest engine entries on the Parts tab, links that open the Parts tab filled in, counts per build.
- **Notes, both stores** (replaces the text above): "Type a car or a part, like 2004 Tacoma tailgate. Search by year or
  engine, like 5.3 Silverado. The first cars show up faster. Swipe through a car's photos. The Parts tab shows the photo
  with the part you need. Already have Pro? Your emailed code now unlocks the app."
- **Before an Android build, run its three own checks here:** `tools/test_android_billing_sim.py`,
  `tools/test_android_app_env.py`, `tools/test_play_rollout.py`. Run 51658312952 (20:05 UTC) stopped at the second one;
  nothing was uploaded.
- **On the owner's "ship":** iPhone with `submit_only` for the newest confirmed build; Android after 1.13.8 is with
  everyone (next look 12-26 16:10 UTC).

## 1.13.9 shipped (hub, 2026-12-25 04:15 UTC)

- Owner "Yes" (12-25, about 04:07 UTC) to "Should I ship 1.13.9 to Apple now and to Google Play once 1.13.8 is with
  everyone, and may I run last night's blocked test command once?"
- **iPhone:** release-ios 51722155756 (`submit_only`, build 66): submitted 04:10 UTC, goes on sale by itself on approval.
  asc-status 51722461422 (04:12 UTC): 1.13.9 WAITING_FOR_REVIEW, build 66. Reviews can take longer over the holidays.
- **Android:** not yet. First 1.13.8 (54) goes to everyone (`trig_01WmNwxt5NbKFrTuFhnit1oG`, 12-26 16:10 UTC; the same
  look then ships 1.13.9 with `release-android.yml`, `track=production`, 20% first). That OK is given; no new "ship" needed.
- **Notes, both stores** (these went to Apple; use the same text for Google Play):
  "Type a car or a part, like 2004 Tacoma tailgate. Search by year or engine, like 5.3 Silverado. The first cars show
  up faster and higher on the screen. Swipe through a car's photos. The Parts tab shows the photo with the part you
  need. Already have Pro? Signing in with your email works again."
- The test command: refused again by the privacy guard at 04:10 UTC (`ops/parts.md` §48 entry). It did not touch this release.

## 1.13.8 with everyone on Android (hub, 2026-12-26 16:15 UTC)

- **Done** with `play-rollout.yml`, `complete`, versionCode 54 (run 51973815178, 16:15 UTC). play-status 51973954541
  (16:16 UTC): 1.13.8 (54) completed, 100%. Covered by the owner's "Ship 1.13.8" (12-22) and "Yes" (12-25).
- **Why** (usage-stats 51973312326): on 12-25 one failed price load on Android, and it carries the tag of our own
  internal build (`appv-fail/1-13-9-57-price`). No failed checkout and no failed inventory load on 12-25; nothing at all
  on 12-26 until 16:14 UTC. So nothing failed that belongs to 1.13.8. The six of 12-24 did not come back.
- **How sure:** two quiet days (4 first visits and 2 returning phones on 12-25, the price screen opened 4 times), and
  1.13.8 sends no tag, so its own share is not known. On 12-24 one Android free trial was started.

## 1.13.9 on Google Play, 20% first (hub, 2026-12-26 16:27 UTC)

- **Out:** release-android 51974195069, versionCode **58**, uploaded 16:26:52 UTC. play-status 51975367859 (16:28 UTC):
  production 1.13.9 (58) inProgress 20%, 1.13.8 (54) completed. Same notes as at Apple.
- **Built from the iPhone build 66's commit** (c4919bf1c, `jh-v269`; branch `release/android-1.13.9`), not from `main`:
  that is what the owner said yes to. The Parts tab's body style question (`jh-v270`) comes to both stores with the next
  version.
- **Checked before:** the three own checks here on that commit, then the emulator test of the R8 build in the run: every
  plugin registered, notification and location permission answered, ALL PASS.
- **The run shows as cancelled:** after the upload, its last step could not write the version to `main`. The runner holds
  one commit of the release branch, so the rebase fetched all of `main`'s history and would have ended in conflicts
  (reproduced offline). I stopped it and wrote the version by hand (5ecff4a26). Fixed: the step now writes onto `main`'s
  newest commit; `tools/test_release_writeback.py`, also run in the workflow before the build. RELEASING.md, "From a
  release branch".
- **Next look 12-28 16:10 UTC** (`trig_014eT6hGhidVAkGQ7aA8UBr9`): the whole of 12-27, counts tagged `1-13-9-58`. Nothing
  broken: to everyone (`complete`, 58). The upload day itself says little, Google's test phones run the build then.
- **iPhone:** 1.13.9 (66) still waits for review (asc-status 51973317490, 16:11 UTC); on sale by itself once approved.

## 1.13.9 with everyone on Android (hub, 2026-12-28 16:20 UTC)

- **Done** with `play-rollout.yml`, `complete`, versionCode 58 (run 52335191137, 16:18 UTC). play-status 52335322300: 1.13.9 (58)
  completed, 100%. Covered by the owner's "Yes" of 12-25. `docs/app-version.json` says 1.13.9 for Android.
- **Why** (usage-stats 52333751996, play-status 52333756347): build 58 ran on 2 phones on 12-27 and on 2 on 12-28 until 16:12 UTC
  (one new each day), nothing failed; all Android phones together loaded the inventory 22 times, no failed price, checkout or load.
- **The gap in that, and how it was closed:** nobody opened the Pro sheet on build 58 on those two days, and the one time on the
  upload day the price did not load (Play code 3, no billing on the device: most likely one of Google's test phones). So the purchase
  code was compared with 1.13.8 (eab48dfd6 against 481c110d6): `android/` and `native/` differ in the version number only, loading
  the price is the same word for word, and the buy button differs only in the setup step that opens after a purchase.
- **iPhone:** 1.13.9 (66) still WAITING_FOR_REVIEW (asc-status 52333761014, 16:11 UTC; sent 12-25 04:10 UTC). Next look with the
  check of 12-29 17:10 UTC (`trig_01JbpUB779bu1NGHYahi1csP`), together with build 58's first day with everyone.

## 1.13.9 on sale at Apple too (hub, 2026-12-29 17:20 UTC)

- **iPhone 1.13.9 (66): READY_FOR_SALE** (asc-status 17:11 UTC; the public store lookup says 1.13.9). It went on sale between 13:05 UTC
  (app-store-version still read 1.13.8) and 17:11 UTC, four and a half days after it was sent in. `docs/app-version.json` says 1.13.9 for
  iPhone since 17:14 UTC (app-store-version started by hand), so older iPhone versions show the update card.
- **Android 1.13.9 (58), first day with everyone** (usage-stats 17:11 UTC): 6 phones on 12-28, 5 on 12-29 so far, 3 new ones each day,
  the Pro sheet opened twice, no failed price, checkout or inventory load. One Android free trial was started on 12-28.
- **iPhone build 66 on 12-29:** 4 phones, all first visits, the Pro sheet opened twice, nothing failed (some may be Apple's reviewers).
- **One iPhone checkout on 12-29 has no end recorded** (usage-stats 17:22 UTC: 1 `checkout-try`, no `checkout-end`; every iPhone attempt
  since 12-01 had one). An attempt has no end when the app is closed at Apple's payment screen. Against a bug: `ios/` and `native/` differ
  from 1.13.8 (eab48dfd6) in the version number only, and on 12-25, when one phone ran build 66 and opened the Pro sheet, the day's only
  iPhone checkout ended normally ("cancelled"). Next look 12-30 17:10 UTC, after the first full day on sale.
- **Next version** (nothing sent anywhere without the owner's "ship"): website changes since then, `jh-v270` to `jh-v273` (body style
  question and facelift years in the Parts tab, the Pro line in Alerts, the email code, alerts by engine), store text "Watches by engine,
  drivetrain and trim" in both stores, and the question for people who switch off Pro renewal if the owner wants it.

## Next version: "Why did you turn off Pro renewal?" (hub, 2026-12-29)

- **Owner, 12-29:** "add the question". That is a yes to building it into the next version, not a "ship".
- **What it does:** someone switches off Pro's renewal in the App Store or in Google Play. The next time they open the app, or come back
  to it from the store, a small card asks once: "You turned off Pro renewal. What was the main reason?" with Found my part, Nothing near
  me, Too expensive, Something else. One tap, a thank-you that says how long Pro stays on, never asked again for 180 days. Counted
  without a name as `renew-off/<answer>`, with `-trial` during the free trial.
- **Where it is:** finished and on `main` since 12-29 (built on branch `hub/renew-question-1229`), website cache `jh-v274`. Nothing shows
  on the website: only the apps can ask the store, so it reaches people with the next app version. The parts: the card, the look-up in
  both shells (`PurchasesPlugin.renewal`), `backend/test/renew_ask_e2e.mjs`, two screens in `ui_no_truncation.mjs`, the privacy page's
  sentence, one line in the daily email, and a new workflow `ios-purchases-test.yml` that runs the iPhone purchase code against Apple's
  test store on a simulator (no secrets, no upload).
- **Android half:** Play's own purchase record on the phone says `autoRenewing`; a record that does not say it counts as "not known" and
  nobody is asked. `tools/test_android_billing_sim.py` has 8 cases for it (27 in all, pass), and the emulator test calls it: in the
  shrunk release build it answers (run 52613586350, 21:10 UTC, ALL PASS). Play gives the app no end date, so on Android the thank-you
  says "until your current period ends" (during the trial it knows the date).
- **Daily email:** under "Paying subscribers", from the first person asked: "why renewal was switched off (asked 4 times in the apps since
  Jan 3): found their part 2 (1 in the free trial) · too expensive 1 · no answer 1". All answers since the question exists, not one week
  (`renewWhyText` in `backend/src/scorecard.js`).
- **The iPhone test passed** (run 52605149341, 12-29 20:27 UTC, `macos-latest`, iOS 26.2 simulator): nothing bought, a pretend
  purchase, renewal switched off (still Pro, same end, `renews` false), on again, ended; and the app can call `renewal`. Apple's test
  store refuses purchases on the iOS 26.3 to 26.5 simulators when `xcodebuild` starts the test ("notEntitled"), so the test takes
  iOS 26.2; the Intel Macs (`macos-26-intel`) are too slow for it.
- **GitHub's ARM Macs can be all taken:** a run then sits in "queued" and fails after 15 minutes with "not acquired by Runner"
  (12-24 the release build, 12-29 this test). Start it again.
- **The owner's OK for the refused edits:** a privacy check on the session had refused the Android half, the privacy sentence, the email
  line and the cache name; "Finish the question too" (12-29, about 20:58 UTC) allowed them with the file editor.
- **Expect few answers:** Google asks everyone who cancels, too; none of the three who did so on Android answered (12-28). Their Pro ends
  January 9, 14 and 23: they see the question only if the next version is on their phone before that and they open the app.

## 1.13.10 test builds are ready (hub, 2026-12-29 21:57 UTC)

- **Android: versionCode 59** in Google Play's internal track (release-android 52615296995; play-status 21:31 UTC). **iPhone: build 70**
  in TestFlight, VALID, internal testing, group "Main Tester" (release-ios 52620781619; asc-status 52622271612). Same app code in
  both, `jh-v274`. Shipped the same night, see below.
- **New since 1.13.9:** alerts by engine, the Parts tab's body style question and facelift years, "Verified" for engine parts only for the
  same size, the Pro line in Alerts, the renewal question.
- **Notes, both stores:** "Alerts by engine (Pro): hear only about the 2.7L, not every Tacoma. The Parts tab asks for your body style, and
  body panels come only from the years that fit yours. Small fixes."
- **On the owner's "ship":** iPhone `release-ios.yml` with `submit_only` true, `build_number` 70, the notes above. Android
  `release-android.yml` with `track=production`, 20% first (it builds again with the next versionCode and runs the emulator test before the
  upload), then `play-rollout.yml` `complete` after a look at the counts. Once it is with everyone: `store-listing.yml` and
  `play-subscription-listing.yml` for the new store text.
- **By when:** the three Android customers who switched off renewal lose Pro on January 9, 14 and 23. Google's review plus the 20% step
  took two days for 1.13.9.
- **Two iPhone runs never began** (52615293772, 52618169738: no free Mac for 15 minutes); the third got one at once.

## 1.13.10 shipped (hub, 2026-12-30 02:55 UTC)

- Owner "Yes" (12-30, about 02:53 UTC) to "Should I ship 1.13.10 to the App Store and Google Play?"
- **Before it:** no app code changed since the test builds; the four Android checks pass again here.
- **iPhone:** release-ios 52666603386 (`submit_only`, build 70): submitted 02:56 UTC, WAITING_FOR_REVIEW (asc-status 52666905667). It goes
  on sale by itself once Apple approves it. 1.13.9 took four and a half days over the holidays.
- **Android:** release-android 52666605660, versionCode **60**, uploaded 03:02 UTC to production at **20%**, same notes. The emulator test of
  the shrunk build ran first on the same commit: every plugin registered, `Purchases.renewal` answers, permissions work, ALL PASS.
- **Next looks:** 12-30 17:10 UTC (`trig_0186tPUb4wWk7VFU9xkx1UfU`: iPhone 1.13.9's first full day, 1.13.10's state at both stores);
  12-31 16:10 UTC (`trig_018u3kJRLXbBTcmNuj8scL5i`): nothing broken, then `complete` (60) and the new store text on Google Play.
- **Look of 12-30 17:10 UTC** (asc-status 52799493808, play-status 52799497547, usage-stats 52799490129): Apple WAITING_FOR_REVIEW, Google
  production 1.13.10 (60) at 20%. Newest scan 302 yards, 328,834 cars, no WARN.
  - **iPhone 1.13.9, first full day (12-29):** 6 phones, the price loaded on every Pro screen, 1 checkout tap without a recorded end; on
    12-30 no tap so far. One says nothing (an app closed at Apple's sheet sends no end), a second one would.
  - **Android, counted up to 12-30 17:16 UTC. Subtract these at the next look:**

    | Build | Phones (per day) | First visits | Pro screens | Price failed | Checkout failed |
    |---|---:|---:|---:|---:|---:|
    | 60, 20% of the store, 12-30 | 4 | 5 | 3 | 3 | 1 |
    | 59, test track only, 12-29 and 12-30 | 4 | 4 | 5 | 5 | 0 |
    | 58 (1.13.9), the store, 12-30 | 8 | 4 | 4 | 0 | 0 |

  - Reads as Google's test phones again: no customer can get 59 and it fails the same way (Play codes -2, -3, 12), every phone on 60 was a
    fresh install, and since 1.13.9 the purchase code only gained `renewal`, asked of Pro members alone. The failed checkout is "Google Play
    said no" without Play's number, which the app sends along each time: that count got lost, so it is not settled whose tap it was.
  - **Before it goes to everyone:** a failure on 60 beyond these is looked into first. About 8 to 14 Android phones open the app a day, so 20%
    is two or three of them.

## 1.13.10 with everyone on Android (hub, 2026-12-31 16:20 UTC)

- **Done** with `play-rollout.yml`, `complete`, versionCode 60 (run 52998227984, 16:19 UTC). play-status 52998355457: 1.13.10 (60) completed,
  100%. Covered by the owner's "Yes" of 12-30. `docs/app-version.json` says 1.13.10 for Android, so older versions show the update card.
- **Why** (usage-stats 52997004283, play-status 52997008241): since the look of 12-30 17:16 UTC build 60 ran on more phones, one of them on
  12-31 not for the first time (so customers have it), and nothing failed: 12-30 ended with the same 3 failed prices and 1 failed checkout,
  12-31 has none until 16:14 UTC.
- **The gap in that, as with 1.13.9:** nobody opened the Pro screen on build 60 since, so its price has not been seen loading on a customer's
  phone yet. Compared with 1.13.9 (481c110d6 against 83d33680d): 963 lines of the app differ, none in loading the price, the buy button or
  turning Pro on; the Android purchase plugin only gained `renewal`. The emulator test of this very build asked it for the price and got
  Google's own answer ("no billing on this device").
- **Google Play text:** `store-listing.yml` (52998358149) and `play-subscription-listing.yml` (52998361108) sent, both accepted: "Watches by
  engine, drivetrain and trim" and "Watch by engine, trim and 4WD".
- **iPhone:** 1.13.10 (70) WAITING_FOR_REVIEW (asc-status 52997011707). 1.13.9 on 12-31 until 16:14 UTC: 18 phones, 5 Pro screens, the price
  loaded each time, 1 checkout, cancelled at Apple's sheet and counted as that. So the tap of 12-29 without an end stays the only one.
- **Next look 2027-01-01 17:10 UTC:** the first day with everyone on Android (Pro screens on 60 against failed prices), Apple's state.
- **Small thing for the next store text:** `store-listing.yml` runs on Ruby 3.3 and fastlane says it will want 3.4. It keeps working (the
  older fastlane is installed then); set `ruby-version` to 3.4 with the next text change, that run tests it.
- **Look of 2027-01-01 17:12 UTC (usage-stats 53171176348, asc-status 53171178952): settled.** Today a customer opened the Pro screen on build
  60, the price loaded, and they started a free trial (the only Pro screen on Android that day, so it is this build; they came from a locked
  part price). No failed price and no failed checkout since the upload day. Build 60 was on 3 phones on 01-01, 1.13.9 on 4: Google Play hands
  the update out over days. No `renew-off` count yet. Apple: 1.13.10 (70) still WAITING_FOR_REVIEW, since 12-30 02:56 UTC.
