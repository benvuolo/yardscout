# Growth — workstream status

Owns: the signup funnel (first visit to paying), its counters, and the copy
and layout of the steps on it. Source: the funnel audit of 2026-11-12
(read-only walk of main 01d0d7ea; its ten ranked changes are numbered below
as "audit change N"). Standing rules in `/CLAUDE.md` apply; rules 1, 3 and 6
are the ones this work touches.

## Free Monday email for web watchers (audit change 2) — branch `growth/email-signup`, NOT merged

Owner approved 2026-11-12. Built on origin/main d6a83c10 (which already
contains `growth/funnel-1`). Pushed for the hub to review; nothing deployed,
merged, dispatched or released. Merging deploys the web app and the API
worker, and the deploy workflow applies migration 0015 (new tables only).

**What the visitor sees (web only; never in the app shells; not for Pro).**
Right after a new watch (card/car-screen bell, Cars watch strip, Parts watch,
the share-page one-tap card, and the Alerts form's Add), the watch toast's
second line becomes: "Get a free Monday email listing every **<Make Model>**
set out within <N> mi." + an email field + "Email me". Then: "Check your
inbox. Tap the link we sent to v•••@example.com to start your Monday email.
Nothing is sent until you do." The watch is saved before the offer shows.
The x, or 30 s untouched, = not asked again this visit (sessionStorage). The
confirmation button lands on `/#recap=confirmed&sub=<token>`: "You're in.
Your free Monday email to v•••@… is confirmed." Later watches: "Add <Make
Model> to your free Monday email?" + "Add" (one tap, no field).

**Server (`backend/src/recap_signup.js`, migration 0015).**
`POST /v1/recap/signup` stores the address + a COPY of the watch criteria
(make, model, years, centre rounded to ~1 km, radius ≤ 250; no trim/drive,
no browser ids), pending, and sends ONE confirmation (`email:confirm`). A
second watch within the hour rides the same link. `GET /v1/recap/confirm`
is a page with a button (mail scanners cannot opt anyone in); `POST`
confirms, counts `email-confirmed` server-side, 303s to the app with a
signed one-tap token. `POST /v1/recap/add {sub, watch}` adds a confirmed
copy. `GET|POST /v1/recap/unsubscribe` (signed, one click, RFC 8058) DELETES
the address, its copied watches, its recap dedupe and sale dedupe rows.
Unconfirmed addresses are deleted after 7 days (hourly cron). Limits: 8
sign-ups/hour per IP (in-memory bucket, IP never stored), 3 confirmation
emails/day per address, 5 watches per address. The reply never says whether
an address was already subscribed. Logs mask addresses.
Monday job (`alerts.js sendWeeklyDigests`): confirmed copies join the
existing recap (same email, same Pro teaser); dedupe in `recap_sent`; an
address that is also a free account gets one email.
**Every** weekly recap (accounts too) now has a footer saying why it came, a
one-click unsubscribe link and List-Unsubscribe headers; an account holder
who unsubscribes goes in `recap_optout` (account and its watches untouched).
**Resend cap:** confirmations and recaps are optional mail and stop while
fewer than 10 sends are left today (`ops.js optionalEmailAllowed`,
`RESEND_DAILY_CAP` env overrides 100). A held sign-up gets "Our email sender
has reached today's limit. Your watch is saved here; try the email again
tomorrow." and stores nothing; a held recap is not marked sent and the hourly
cron retries it on a later day (up to 5 days). Both are counted
(`<channel>:held`).

**Ops email.** USAGE: "Monday email (web sign-ups): N confirmed subscribers
(M watches) · K waiting for the confirmation click" (text + HTML). Funnel rows
"Monday email asked / given / confirmed" (web only; dashes for the apps).
SENDS: "HELD BACK at the Resend daily cap (24 h): …" when anything was held.

**Privacy page:** the web "never leaves your device" sentence names this one
opt-in exception; new section "The free Monday email (website)" says exactly
what is stored, why, how to unsubscribe, deleted on unsubscribe; tallies list
includes the three events. Date: November 12, 2026.

**Tests.** `recap_signup_unit.mjs` (65, real handlers on SQLite with all
migrations), `recap_ask_e2e.mjs` (35, client), `e2e-email.sh` phase 2 +
`recap_signup_e2e.mjs` (33, against mock Resend; mock now records html and
headers), `ui_no_truncation.mjs` screens `watch-toast-recap`, `-msg`,
`-sent`, `-add`. sw.js jh-v184.

**Needs the owner.**
1. Postal address for commercial email: `EMAIL_POSTAL_ADDRESS` in
   `backend/wrangler.toml` is empty, so no address line is printed. Set it
   (exact text to print) before relying on the recap commercially.
2. Sender: confirmations and recaps go from `EMAIL_FROM` = "YardScout
   <hello@yardscout.io>" (subject "Confirm your free YardScout Monday email"
   / "Your week at the yards — N watched cars arrived"). Keep or change.
3. `EMAIL_UNSUB_SECRET` must be set in production (it already signs Pro
   unsubscribe links); without it sign-up answers 503 `not_configured`.

**Seen, not fixed (other files / pre-existing).**
- Before this branch the free weekly recap had no unsubscribe link or
  List-Unsubscribe header (fixed here for all recaps). The Pro instant email
  fallback in `alerts.js` (API-mode accounts, unused) still has none.
- Full addresses in logs: `email_alerts.js` prod log "alert email sent to
  <email>", the Pro unsubscribe page shows the full address, `auth.js` DEV
  log of magic links; `magic_tokens.request_ip` stores the requester's IP.
- `ui_no_truncation`: with the `yards-map-watch` screen in the run, the
  Alerts tab badge "99+" sits past the right edge at 200% text on 320–390 px
  (same on main d6a83c10; tab bar, not this work).
- At 320 px and 200% text the toast head wraps "Watchi-ng" mid-word
  (existing head markup).

**Left.** The same field on the Parts results watch prompt is covered (it
goes through the toast); a standing "Monday email" row on the Alerts tab for
someone who dismissed the offer is not built. `utm_source=recap` on the
recap's links is not added.

## State (2026-11-12) — branch `growth/funnel-1` (since merged to main)

Three commits from main cd8e57e5, pushed for the hub to review. Nothing was
deployed, dispatched or released. Merging to main deploys the web app (GitHub
Pages) and the API worker. **The app shells bundle the web app, so app users
get none of this until a later store release, which needs the owner's
"ship" (rule 1).**

Touches `docs/app.js`, `docs/index.html` (Pro sheet markup only),
`docs/styles.css`, `docs/sw.js` (jh-v182; `seo/onpage-1` takes jh-v181),
`backend/src/attribution.js`, `backend/src/ops_monitor.js`, and tests under
`backend/test/`. No migration, no workflow, no native code, nothing under
`backend/site-proxy/`.

### 1. analytics: the funnel numbers are true (audit change 3)

- **The apps report again.** Both shells load the bundle from the hostname
  `localhost`, and the "never count local copies" guard (2026-11-02) matched
  it, so every app build made since sent no funnel events. The guard now
  exempts the native apps from the hostname rule; a local web copy and any
  automated browser stay silent.
- **Counted once.** "Entered a zip" fires when a zip is entered or changed,
  not on every launch with a saved one. A part search (and the "most
  searched" part and car signals) counts once per distinct part + car while
  the app is open, not on every re-render. "Paywall opens" count only someone
  who is not Pro; the re-opens after a checkout or an unlock code go under a
  name that is not a funnel counter. "Alerts turned on" in the apps counts a
  granted permission, not the tap. Saving an edited watch is not a new watch.
- **New counters.** Store-link taps, per store and place
  (`store-click/<appstore|play>-<sheet|toast|banner|header|footer|alerts>`),
  web only. Web checkout taps and purchases now carry their gate, like the
  apps' (`checkout/<gate>`, `purchase/<gate>`).
- **Privacy promise unchanged.** Still one anonymous +1 per event: no ids, no
  IPs, nothing stored about a person. Each event now also carries `v: 2`
  (the counting-rules version). The API writes one marker row per day and
  platform (`funnel-v2`) so the email knows which days predate the fix.

In the daily email:

- "Funnel" is by platform: Web / iOS / Android, each cell "yesterday / 7 d"
  (the text part has six number columns). Numbers are as each platform
  reported; nothing is apportioned.
- New row "Store link taps" (a dash for the apps, where there is no store
  link), and under the table "Store link taps (7 d, web): App Store N, Google
  Play N · from: app banner N, watch toast N, Pro sheet N".
- "Rating prompts" shows a dash for the web.
- Notes under the table say which columns predate the fix, and drop out by
  themselves: "Web: fixed counters since <day>. The 7 d column still includes
  N earlier days of the old counting…" (gone after seven days), and "iOS and
  Android: no app build with the fixed counters has reported yet…" (gone for
  each platform on the first day a fixed build reports, i.e. after the next
  store release).
- "App devices" is now "App installs with notifications turned on" (HTML
  tile: "Apps with alerts on"), with the line "An install that never turns
  notifications on is not counted here or anywhere else on the server." The
  old "alerts on" figure is "reachable by push now" ("Push token live").
- "What opens the Pro sheet": the Checkout and Bought columns now include the
  web.

What to expect after the merge: web "Entered a zip" and "Part searches" drop
(they were launches and re-renders), web "Paywall opens" drops by the Pro and
code-redemption opens, and the app columns stay near zero until a store
release. Do not compare the first week with the week before.

### 2. pro-sheet: buy button and first price pinned (audit change 1, and the store link from change 7)

- The sheet's primary button and one price line are in a pinned footer; the
  pitch, feature list and fine print scroll above it. Button bottom edge at
  100% text, before and after: 390x844 955 -> 805, 375x667 954 -> 628,
  320x568 1056 -> 529 (web; the apps 950 / 928 / 1031 -> the same 805 / 628 /
  529). In view at 200% text too, light and dark.
- Web: "Get Pro — $8.99/mo" + "$8.99/month, cancel anytime." Apps: "Start
  for $1.99 — first month" + "Then $8.99/mo. Cancel anytime." (the store's
  intro offer, when the store reports it). No price, product id or gate
  changed; the copy is the sheet's own, shortened to fit.
- On the web an Android visitor's "Prefer the app?" link goes to Google Play
  with Play's wording (it went to the App Store with "cancel in iOS
  Settings"). One builder (`webStorePlatform` + `storeLink`) now serves the
  sheet, the watch toast and the app banner.

In the daily email: "Checkout taps" / "Paywall opens" per platform (web now;
apps after a release), and the Checkout column of "What opens the Pro sheet".

### 3. alerts: share-page "Alert me" lands on a watch that can be set (audit change 4)

- `/#tab=alerts` from `/car/<vin>` shows a card at the top of Alerts: "Get
  told when another <make model> lands near you", with a zip field in the
  card when no location is saved, and one "Watch" button. The form below is
  prefilled with the same make and model. From `/landed/<make>` the form's
  make is prefilled. The car comes from the referrer (our own page) and the
  published scan's key index.
- The watch form's Make and Model lists come from `data/models.json` until
  the whole scan is loaded (they were empty for a visitor with no location).
- Any free visitor on the Alerts tab with no location gets the zip field
  there; the form's Add with no location asks for the zip in that card and
  then finishes the Add (it was a browser alert pointing at the Cars tab).
- The four "Set your zip code up top first" browser alerts (card bell, car
  screen "next one", Parts watch, Cars watch strip) are a zip field in the
  toast, which then makes that watch.
- Creation path only: every watch is still made by `addQuickWatch` /
  `addWatchItem`; stored watches are not read back, rewritten or migrated
  (rule 6; `share_watch_e2e.mjs` checks them byte for byte).

In the daily email: "Watches created" (web), and first-visit to watch per
source once the share links carry `utm_source` (below).

**For whoever owns `backend/site-proxy/src/share.js` (not edited here):**
the app now also accepts `/#watch=<make>|<model>|<years>` (URL-encoded;
model and years optional; years `2005-2009`, `2005-`, `-2009` or `2007`).
It does not depend on the referrer, which in-app browsers can strip.
Suggested: the car page's alert link becomes
`${SITE}/?utm_source=share&utm_medium=car#watch=${encodeURIComponent(v.make + '|' + v.model)}`,
the make page's `…#watch=${encodeURIComponent(mk)}`; the "gone" page can use
the same when the car is known. `#tab=alerts` keeps working.

### Tests added or extended

`backend/test/funnel_counters_unit.mjs`, `funnel_events_e2e.mjs`,
`pro_sheet_fold_e2e.mjs`, `share_watch_unit.mjs`, `share_watch_e2e.mjs`;
`ui_no_truncation.mjs` gained the fold check and the screens
`pro-sheet-store-ios|android`, `pro-sheet-app`, `pro-sheet-app-android`,
`pro-sheet-member`, `alerts-intent-car`, `alerts-intent-zip`,
`alerts-intent-car-located`, `watch-toast-zip`; `ops_e2e.mjs` follows the new
email. The hub runs the full `ui_no_truncation.mjs` before merging (only the
Pro sheet and watch/alerts screens were run here).

## Needs the owner

1. **"ship" for the app half** (rule 1). Until a store release, the apps
   keep sending nothing and keep the old sheet.
2. **Privacy text.** `docs/privacy.html` says "We don't run analytics or
   trackers… Full stop." The anonymous daily counters have existed since
   2026-10-26 and "What the app fetches" does not list them. Not changed
   here; the wording is the owner's call.
3. **Free weekly email for web watchers** (audit change 2): approved by the
   owner 2026-11-12; built on `growth/email-signup` (section above).
4. **Pricing** (audit change 10): annual plan, a short pass, a web first
   month to match the apps' $1.99. Not touched. (2026-12-22, hub: the numbers
   say fix the Pro sheet first. 14 days: 136 sheet opens, 8 checkout taps
   (6%). In the apps since 12-07, 8 checkout taps ended in 4 free trials and
   4 cancels, so checkout is not the leak. 44 of the 136 opens came from a
   tapped price (part-value, pf-value, yard-rows-value). The title in
   docs/index.html is "Get pinged when the car you want lands"; NOT checked
   whether the app swaps it when the sheet opens from a price. Check first.)

## Left, no owner decision needed

- First-run flow (audit change 5): a car and the job after the zip, the
  install banner later. Touches the approved Pull Sheet design.
- The free sample card where it is seen (6); the web sheet's promise of a
  push that a web purchase cannot deliver, and the out-of-date "one-tap
  watch" Pro bullet (7, copy); first donor car directly under the result
  count (8, owner confirms the notes may fold); keep asking for
  notifications and reorder Alerts (9).
- `ops/README.md` has no row for this file yet (hub's table).

## Weekly scorecard — branch `growth/scorecard`, NOT merged (2026-11-12)

Built on origin/main 5df6f218. Nothing deployed, merged, dispatched, sent
or called in production.

**What it is.** A "Weekly scorecard" block at the top of the daily ops email
(text and HTML, every day) and the same numbers as JSON from
`GET /v1/admin/scorecard` (x-admin-secret, like `/v1/admin/attribution`).
Always the last 7 full UTC days vs the 7 before. Five numbers: new visitors a
day (by platform, and "From:" top 5 tagged source / campaign + other links +
"no tag"); watches created; Monday email offered → address given → confirmed
(website only); Pro sheet opened → checkout → bought Pro with the rate; paying
subscribers (App Store + Google Play from KV `ops:store-subs`, web = Stripe
entitlements as the email already counts them). Then one line per tagged link:
visits (split by medium when there is more than one) → watches → emails
(addresses given; confirmations are counted server-side without a source) →
checkouts → Pro. Code: `backend/src/scorecard.js`; wiring in `ops_monitor.js`
(`buildDailyReport`, `composeDaily`, `composeDailyHtml`, `handleScorecard`)
and `index.js` (route).

**Honesty rules as built.** No change figure for a platform whose
`funnel-v2` marker day is after the first day of the earlier week: "not
comparable before <date>"; a platform with no marker (the apps until a fixed
build ships) says "not comparable yet (<app> update pending)". A total gets a
change only if every platform with data is comparable; per-platform changes
are still shown. A platform with no counter row at all in a week is "no data";
one that reported but had none of an event is 0. Changes and rates over a base
under 20 are raw counts ("2 of 9", "7 vs 5 the week before").

**Subscriber history (new KV key, no migration).** No history existed, so the
real 13:07 daily run now stores one small record in ENTITLEMENTS KV
`ops:subs-daily` = `{days: {YYYY-MM-DD: {apple, google, web, total,
complete}}}` (counts only, last 60 days). Dry runs and the admin endpoint
store nothing. The change compares with the snapshot from exactly 7 days
earlier; until one exists the email says "change: tracking starts <first
day>" (nothing back-filled or estimated; a gap says "no count stored for
<day>"; a missing store count on either day gives no change).

**What to expect the first week.** Web's marker day is when the v2 build
first reported; for 14 days after it, web changes read "not comparable
before <that day>". The apps read "not comparable yet" until a store release
with the fixed counters (needs the owner's "ship"). Subscriber change appears
7 days after the first daily run after the deploy.

**Tests.** `node backend/test/scorecard_unit.mjs` (96, fixture rows +
SQLite with all migrations + the whole daily email); `ops_e2e.mjs` gained
the admin route (401 / 200 / no addresses) and "scorecard before OPEN
ISSUES" (e2e-ops.sh 150 pass).

**App counters.** None needed for this. Not built: a per-source count of
confirmed Monday emails (the server counts the confirmation without the
visitor's source; carrying it would mean storing the source with the pending
sign-up — a decision for this workstream later, not done here).

## Narrowing counters + confirmed sign-ups by link — branch `growth/narrowing-counters`, NOT merged (2026-11-13)

Built on origin/main b3005269, main merged in at 946f2b71 (no conflicts).
Nothing deployed, merged, dispatched, sent or called in production.

**Why.** (A) The owner will decide in two weeks whether the Cars search box
(added 2026-11-12) stays; its picks went only to the switched-off analytics
(`track('car-search')`, GOATCOUNTER_CODE null), so nothing was counted. (B)
The scorecard's per-link line could show addresses given but not confirmed.

**A. Counters (docs/app.js, EVENTS_V 2 -> 3).** Through `/v1/events` as
ordinary anonymous daily counters (no ids, no IPs), names `narrow/<kind>`:
- `narrow/search` a make or model picked from the search box;
- `narrow/search-trim` a trim row picked from it (not also `search`);
- `narrow/filters-model` Filters Make -> Model: counted when the Model list
  closes with a changed, non-empty choice (Done, tap outside, closing
  Filters), never per checkbox tick;
- `narrow/filters-make` a Filters make NOT followed by a Filters model or
  another route; counted when the person moves on (another make, leaving the
  Cars tab, closing Filters, the page going to the background);
- `narrow/trim` the Filters Trim control set to a trim;
- `narrow/link` a `#cars=` link opened (was `car-link`, off-analytics only).
Once per device per UTC day per kind: the day each kind last counted is kept
in the browser's own storage (`ys_narrow`, never sent); memory fallback in
private mode. (The v2 rules have no per-day rule; the nearest is "a part
search once per distinct search while open", also decided on the device.)
One action, one route: a search pick or link sets the filters directly and
cancels any Filters choice in progress; the box syncing to Filters is not a
pick; the week chips and the box's clear button dispatch a tagged change so
the make select does not count them as Filters. Week chips count nothing.
A v3 event also writes a `funnel-v3` marker per (day, platform) (like
`funnel-v2`); clients may not post either marker.

**Email + JSON.** Directly under the scorecard's notes, text and HTML:
"How people narrowed the Cars list (7 days): search box 14 · Filters 9 ·
link 22 · trim filter 3", then "search box: 12 make or model, 2 trim rows ·
Filters: 6 model, 3 make only", "counting starts Nov 22: 4 of 7 days so far"
(until the first v3 day is on or before the window's first day), "website
only until the next app update" (until an app sends v3), "A person counts at
most once a day for each way." No v3 marker in the window = "no data" with
"counting starts …"; reporting but unused = 0. Per-platform lines appear only
once an app reports. `/v1/admin/scorecard` gains `narrowing` (window, since,
daysCounted, full, total, platforms, appsReporting).

**B. Sign-ups by link (migration 0016).** The sign-up request carries the
remembered `src/cmp/med`; `recap_subscribers.pending_source/_campaign/_medium`
hold it only while the address waits for its click; the click counts
`email-confirmed` under it and NULLs it in the same UPDATE. A link reused
within the hour keeps the first request's source; a new link (after the hour)
takes the new request's; an already-confirmed address stores none; the hourly
prune NULLs an expired link's source; unconfirmed rows still go at 7 days.
No source -> the empty source, as before. Per-link line now reads
"3 emails given, 2 confirmed".

**Privacy page** (dated November 13, 2026): tallies list adds "how the Cars
list was narrowed: by the search box, the filters, a car link or the trim
filter (each counted at most once a day per device)"; the Monday email
section adds the link source kept until confirmation, then deleted.
sw.js jh-v192.

**Merging triggers:** GitHub Pages (web app) and Deploy Workers
(`backend/**`): `wrangler d1 migrations apply --remote` (0016: three
`ALTER TABLE … ADD COLUMN`, nothing back-filled) then the API worker deploy.
Nothing by hand. The apps count narrowing only after the next store release
(owner's "ship").

**Tests (merged tree):** scorecard_unit 128, funnel_counters_unit 87,
recap_signup_unit 91, recap_unit 28, ops_quiet_unit 10, funnel_events_e2e 49,
car_search_e2e 47, notable_trims_e2e 40, card_share_e2e 19, tab_retap_e2e 14,
recap_ask_e2e 35, e2e-ops.sh 150 — all pass. ui_no_truncation not run (no
screen changed).

**When to decide on the box.** Counting starts the day the merge reaches
users; a full 7-day line exists 8 days later. Two weeks of numbers ≈ 15 days
after the merge.

**Suggestions.** (1) Count the week chips too if the owner wants every route
(today they count nothing). (2) `ops/README.md` still has no row for this
file. (3) Rename nothing else: `car-search` / `car-link` are gone from the
code; GoatCounter would see `narrow/*` if it is ever switched on.

## Checkout outcomes — branch `growth/checkout-outcomes`, NOT merged (2026-11-13)

Built on origin/main db015e9c (main since moved only in `ops/hub.md`).
Nothing deployed, merged, dispatched, sent or called in production. No
native file changed.

**Why.** Scorecard day one: iPhone Pro sheet 11 opens, 7 subscribe taps, 0
bought, and nothing between the tap and a purchase was counted.

**Counters (docs/app.js, EVENTS_V 3 -> 4; same anonymous daily counters).**
- `checkout-try`: a tap on Subscribe (apps) or Get Pro (web), counted only by
  v4 clients (the base for "no result recorded"; `checkout-start` still counts
  every client's taps as before).
- exactly one `checkout-end/<outcome>` per attempt: `bought`, `cancelled`,
  `pending`, `incomplete` (store answered without entitled/pending/cancelled),
  `unconfirmed` (web: back from Stripe, Pro not confirmed when the 8 polls
  gave up), `failed-<class>`. Classes: `product-unavailable`, `network`,
  `store-unavailable`, `unverified`, `store`, `not-configured` (web 503),
  `server` (web other answer), `unknown`. Never the error text; an unlisted
  name is sent as `failed-unknown`.
- `iap-product-failed/<class>` (apps): `getProduct` did not return a product
  when the Pro sheet opened (the "button keeps its baked-in price" path),
  once per open.
- Web attempts span the Stripe redirect via sessionStorage `ys_co_try` ("1"),
  cleared at the end. A tap whose end never arrives (app killed, tab closed
  at Stripe) is "no result recorded" = taps - ends.
- v4 events bump a `funnel-v4` marker per (day, platform) (client may not
  post it).

**What the plugins can tell apart today (no native change made).**
- iOS (`PurchasesPlugin.swift`): bought, cancelled, pending, "did not
  complete" (`@unknown default`), reject "Product not available.",
  "Purchase could not be verified."; every other error is StoreKit's
  localized description -> `store` (network, payments not allowed, etc. are
  NOT separable without a native change).
- Android (`PurchasesPlugin.java`): bought, cancelled, pending, incomplete;
  rejects "billing isn't available on this device" (BILLING_UNAVAILABLE /
  SERVICE_UNAVAILABLE / SERVICE_DISCONNECTED -> `store-unavailable`), "Can't
  reach Google Play" (NETWORK_ERROR -> `network`), "Product not available."
  (no offer), "Purchase failed." (no activity -> `unknown`); everything else
  (ITEM_ALREADY_OWNED, ITEM_UNAVAILABLE, DEVELOPER_ERROR, ERROR, and a
  product query that returns OK but empty) -> Play debug text or "Google
  Play billing error." -> `store`.
- Suggested (needs a store release): reject with a code
  (`call.reject(msg, "network")`) in both plugins so `store` splits.

**Email + JSON.** Item 4 of the scorecard gains, text and HTML:
"how checkout taps ended (website): of 7 checkout taps: 0 bought ·
5 cancelled · 1 failed (store product not available) · 1 no result
recorded"; per platform once an app reports; apps also "the store product
did not load on N Pro sheet opens (class n, …)"; "checkout outcomes:
counting starts <date>: N of 7 days so far"; "website only until the next
app update". No v4 marker in the window = "no data (counting starts …)".
Funnel by platform gains Checkout cancelled / pending / incomplete / failed,
Paid, not confirmed, Checkout: no result, Store price not loaded (a dash
where it cannot happen or the platform has no v4 build) and a note.
`/v1/admin/scorecard` carries `proSheet.outcomes`.

**Privacy page:** tallies list adds how a checkout ended (dated November
13, 2026; adjust if merged later). sw.js jh-v194.

**Merging triggers:** GitHub Pages (web app) and Deploy Workers (API worker;
no migration). The apps count outcomes only after a store release (owner's
"ship").

**Tests:** funnel_counters_unit, scorecard_unit 155, recap_signup_unit,
ops_quiet_unit, funnel_events_e2e 128, car_search_e2e 49,
notable_trims_e2e 40, card_share_e2e 19, e2e-ops.sh 150 — all pass.

## Free instant alert (apps) — branch `growth/free-instant-alert`, NOT merged (2026-11-16)

Owner decision 2026-11-16. Built on origin/main f9bae8c0. Nothing deployed,
merged, dispatched or released. Merging deploys the web app (Pages) and the
API worker, and the deploy applies **migration 0017** (one nullable column +
a partial index on `devices`). The apps get the control only after a store
release (owner's "ship"); deploy the worker first.

**Rule as built.** A free app install has ONE instant watch: cars matching it
within 50 mi of its centre (or its own radius if smaller) get the same
arrivals push Pro gets, on each inventory commit. Other watches, and cars
farther out, stay on the Monday summary. Default: the first watch in the
list; "Make this my instant alert" moves it (one at a time; only among the
first 5, the ones free alerts at all). Pro unchanged. Web unchanged (Monday
email). "One per phone": no accounts; one device row carries at most one
instant watch, and registration already steals a push token from any other
row (now also clearing that row's instant watch), so a reinstall that gets
the same token leaves one pushable row. A reinstall that gets a NEW token
(FCM usually does) leaves the old row with a dead token, pruned on the first
send (UNREGISTERED / 410).

**Payload.** `POST /v1/device/register` `watches[]`: the chosen entry carries
`instant: true`. Server (`sanitizeWatches`) keeps the first flagged KEPT
watch of a free device, clamps `radius_mi` to `FREE_INSTANT_RADIUS_MI` (50),
stores it in `devices.instant_watch_json`; every re-registration rewrites it
(no flag = NULL = today's behaviour; Pro = NULL). The response adds
`instant: {make, model, radiusMi}` only when one was kept.

**Dispatch.** `dispatchDeviceAlerts`: Pro first; then free devices with an
instant watch, longest-unpushed first, from what Pro left of
`MAX_SENDS_PER_COMMIT` (25). Same payload, `device_alerts_sent` dedupe and
token pruning. A budget cut marks nothing sent, so the Monday summary still
lists the car. Counter `free-instant:ok` (ops_counters).

**Monday summary / check-in.** For a device with an instant watch, the one
Pro line becomes "<N of these are | Both are | This one is> outside your
instant alert (Volvo 240, 50 mi); Pro pushes every watch at any distance."
counting only cars the instant watch certainly does not cover; if none, the
old line. The first-watch check-in says "Your instant alert is <watch>
within 50 mi; the rest come in the Monday recap. Pro pushes every watch."
Devices without the flag: unchanged text.

**Ops daily report.** Under SENDS: "of the app pushes, free instant alerts:
N" (24 h); kept out of the per-channel rows.

**App.** `docs/app.js` FREE INSTANT ALERT block: `ys_instant_watch` = the
chosen watch's `addedAt` (stored watches never edited); badge "Instant
alert, within 50 mi" (`badge badge-new`), link-button on the others. Near-
miss lines and the card recap line no longer claim "Pro would have / your
recap" for cars inside the instant scope. Copy changed: Alerts intro (web
and native), native push panel, its Pro box, web app-store panel,
`PRO_PUSH_LINE`, `watchGateLead` (native variant), native Pro sheet intro and
alerts bullet, native free watch toast line, "Push is on" status, privacy
page (flag listed; date Nov 16). sw.js jh-v199. No funnel event added.

**Store listings to fix (hub):** `fastlane/metadata/en-US/description.txt`
and `android/en-US/full_description.txt` line 24 ("Free watches get a
weekly recap push…") and line 28 (Pro "a push within hours…" reads as
Pro-only); `android/en-US/pro_subscription_benefits.txt` line 1 ("Alerts
within hours when a car lands").

**Tests (all pass):** e2e-devices.sh 74 (new: old build no push; flag inside
50 / none at 80 mi; 25 mi radius kept; two flags keep the first; Pro ignores
flag; move + drop flag; 25 Pro devices use the budget and the free car lands
in Monday; token moved = one push; ops count), e2e-coverage 27, e2e-ops 151,
free_instant_e2e 30, ui_no_truncation (alerts, alerts-hits, alerts-instant
new, r5-alerts-recap, pro-sheet; 6 widths, light/dark, 1x/2x) 120 checks 0
failures, alerts_first_unit 13 (3 new), pf_guards_unit, funnel_events_e2e
128, tab_retap_e2e 14, share_watch_e2e 33, notable_trims_e2e 40,
recap_ask_e2e 35, pro_sheet_fold_e2e 188, app_promo_e2e 174, and every
*_unit.mjs. e2e.sh: 38 pass, 1 fail ("radius filter did not narrow"), the
same failure on untouched origin/main, so pre-existing.

**Left.** Store listings (above). The web Pro sheet text still says "Free
gets a Monday recap instead" (true for the web). `freeDeliveryNote()` (in the
first-view builder's strip) is unchanged and still true, but does not
mention the instant watch.

## No zip gate on the first visit — branch `growth/no-gate`, NOT merged (2026-11-16)

Owner: "make it as intuitive as possible", "Do it and ship". Built on
origin/main 004eeda0. Nothing merged, deployed, dispatched or released; no
file in `ios/`, `android/`, `native/`, `fastlane/`, `scraper/`. Merging
deploys the web app (Pages), the site Worker (yardscout.io pages) and the API
worker (attribution, ops email, scorecard; no migration). The apps get the
app half only with a store release (owner's "ship").

**1. A first visit shows cars.** With no saved place (no zip, no GPS, not
Pro "browse nationwide") the app asks `/geo` once per page load
(`DATA_BASE + 'geo'`, gives up after 2.5 s). Ok: the Cars list around that
point at the default radius, with a line above it: "Showing yards near
**Sacramento, CA**. That is a guess from your internet connection." + zip
field, "Show me", "Use my location" (no city: "near your internet
connection's location. That is a guess."). Not ok, failing, slow or abroad:
today's zip card, unchanged. While the answer is on its way the list shows
its loading state (no flash of the zip prompt).
- Rules (app.js block "A PLACE FOR THIS VISIT ONLY"): the guess lives in
  `_tempPlace` + `activeZipCoords` for the page only; never written to
  `jh_zip`, `jh_zip_coords`, `jh_gps`. **Helper for the strip:
  `locationIsGuess()`** (true while a guess or a link's place is on screen
  for someone with nothing saved). Also `ownCenter()` (the visitor's own
  zip/GPS centre, never a guess) and `needOwnZip()`. `addQuickWatch` answers
  'no-zip' while `locationIsGuess()` (Pro too), so `askZipForWatch` runs;
  watch centres in `addQuickWatch`, `addWatchItem`, `syncWatchToServer`
  (legacy), `deviceSyncWatches`, `inInstantScope`, the Alerts watch card and
  `recapNoteNewWatch` read `ownCenter()`. A zip (any field) or GPS replaces
  the guess for good (`placeReplaced`).
- The radius loader and the yard filter read `activeZipCoords` as before, so
  they work from the guess unchanged. The zip chip hides while the line shows.
  The Parts tab's "Searching within 100 mi of …" says "Sacramento, CA (a guess)".
- **Counters** (no new counting-rules version; same anonymous +1):
  `first-view-guess` once per visit (sessionStorage) when the list opens on
  a guess, and `guess-replaced` once per visit when a zip or GPS then
  replaces it. Decision: two names, not one, because "Entered a zip" also
  counts people who saw the zip card, so it cannot say how many corrected a
  guess. API: both in `attribution.js` FUNNEL; daily email funnel rows "Saw
  cars from a guess" / "Entered a zip" / "Guess then corrected". iOS/Android
  columns stay 0 until a store release.
- Privacy page (`#first-view`): what is read (the city the connection
  appears to come from, as Cloudflare reports it), used for that one answer,
  not stored or logged by us, kept only while the page is open, never a watch
  or Monday-email centre, replaced by a zip; the tallies list and "What the
  app fetches" say the same.

**2. Zip card names the car** when it shows and the page came with a cars
link: "Find a Nissan Xterra near you" / "Enter your zip or postal code and
we'll list every Nissan Xterra in the self-service yards near you." (make
only when no model; "an" before A/E/I/O; an all-lowercase link word is
capitalised). Without a cars link: unchanged.

**3. Links that carry a place** (parsed beside `#cars=`, combine with it as
`#yard=…&cars=…`): `#yard=<name as in the data>` centres on the yard's
coordinates from the inventory manifest (else the loaded inventory) and sets
the Yard filter; `#near=<lat>,<lng>,<label>` (US/Canada bounds, label plain
text ≤ 40). Line: "Showing yards near <label> (from the page you came
from)." Same rules as a guess. A visitor with a saved zip or GPS keeps it:
the link's place is for this visit, the line offers "Back to <zip>" ("Back to
my location" for GPS), and their watches keep their own centre. An unknown
yard or a bad `#near=`: ignored (zip card / own place). No `/geo` call when
a link carries a place.

**4. Search pages' buttons** (`backend/site-proxy/src/share.js`): yard page
"Search this yard" → `#yard=`; state and city pages → `#near=` at a point
among their yards (`pointAmongYards`: the yard with most of the group within
100 mi; a metro alias page uses its own point), labelled "See the cars in
Dallas" / "See the cars in Texas yards" / "See the cars near Seattle"; make
page's second button → `#cars=<Make>` ("See every Ford near you"); model
pages keep `#cars=`/`#watch=`. Every button into the app, and the header's
"Open the app", carries `?utm_source=page&utm_medium=<yard|city|state|model|
make|landed|prices|yards|car>&utm_campaign=<slug>` and `rel="nofollow"`;
`docs/robots.txt` adds `Disallow: /?utm_source=`. The /junkyards hub uses
medium `state`, campaign `all`; a gone car uses `car`/`gone`. App side:
`ATTRIB` keeps a remembered outside source when the new one is `page`
(`attribKeepsStored`), tags still stripped from the address bar.

**5. Scorecard** per-link line: "30 visits → 12 entered a zip → 4 watches →
…" (`zip-entered` added to the scorecard's events; tagged zips only).

sw.js `jh-v201` (hub re-bumps at merge).

**Tests (final tree, all pass):** no_gate_e2e 76, ui_no_truncation (home,
results, place-guess, place-link, place-link-saved, zip-card-car at 320/360/
390/1280, light/dark, 100/200%) 96 checks 0 failures, site units redirects 52,
model_pages 60, junkyards 236, prices 39, geo 13; car_search_e2e 48,
coverage_gaps 26, funnel_events 128, tab_retap 14 (one run failed 309 vs 300
while eight browser tests ran beside it; passed twice alone), free_instant 30,
recap_ask 35, share_watch 33, pf_guards 167, scorecard_unit 155,
funnel_counters_unit, e2e.sh 39, e2e-ops.sh ALL PASS, alert_freshness 15,
browser_e2e 17, app_promo 174, card_share 24, model_years 18, notable_trims
40, photo_layout 584, pro_sheet_fold 188, map_regions, no_pick_models,
pf_new_cats.
New `backend/test/no_gate_e2e.mjs` (the real bundle served as yardscout.io,
beacons caught; `NOGATE_SHOTS=<dir>` writes 390 px light/dark shots);
`ui_no_truncation.mjs` screens `place-guess`, `place-link`,
`place-link-saved`, `zip-card-car`; site units (junkyards_unit sweeps 13
rendered pages for tagged nofollow buttons + robots); `ops_e2e.mjs`
(attribution columns, email rows); `scorecard_unit`; `funnel_counters_unit`
harness gained stubs for the new names `setZipCenter` uses.

**For the hub at merge (other workstream's code, not edited here):**
- Car screen (`renderCarDetail`): "N mi from <zip>" reads `jh_zip`; while a
  link's place is on screen for someone with a saved zip, the distance is
  from the link's place but labelled with their zip. One-word fix there:
  `zip && !_tempPlace`.
- `#live-stats-bar` says "Cars near you" and the header "N yards in your
  range" under a guess; the line above says it is a guess. The strip
  (`watchStripHtml`) should use `locationIsGuess()` if it wants to word the
  offer differently ("enter your zip to watch").

**Seen, not changed.** The Yards tab and its map centre on a guess too, with
no line saying so (the Cars line is the only label). iPhone/Android "Open in
YardScout" and the header button are rewritten to app paths by the page's
script, so the utm tag only rides on desktop and as the Android browser
fallback. Car links on yard and city pages (`/yard/…` newest arrivals, city
"Newest arrivals") have no `rel="nofollow"` (model and make pages do);
`/car/` is disallowed in robots.txt either way. The stores line's "web
version" link and the logo are left untagged (links, not buttons).

**Suggestions.** (1) Count the line's "Use my location" separately from a
typed zip if the owner wants to know which correction people use. (2) Put
the same guess line on the Yards tab. (3) A "Not here?" link on the stats
bar for a guess, once the Cars-feed work settles.
## Note from design/cars-feed (2026-11-16): counting rules v5, for this workstream

The Cars feed branch (`design/cars-feed`, not merged) bumped `EVENTS_V` to
5 in docs/app.js and added the `funnel-v5` marker in
`backend/src/attribution.js` (with a recap_signup_unit check). Two changes
the scorecard does not read yet (backend/src/scorecard.js is this
workstream's file, so it was left alone):
- a new narrowing kind `narrow/chip` (a make or model chip above the Cars
  grid, once per device per UTC day, like the others). `NARROW_EVENTS` and
  the "How people narrowed the Cars list" block need a "chips" route, with
  "counting starts" from the first `funnel-v5` day;
- `email-asked` now also counts the Monday-email field in the Cars watch
  strip (once per visit), not only the one in the watch toast. Asked can
  rise without more watches from the day v5 reaches users; the scorecard
  could note "since <first funnel-v5 day> asked includes the Cars strip".
Privacy page already updated on that branch (chip tally, the strip).

## Free emailed alert (website) — branch `growth/free-email-alert`, NOT merged (2026-11-17)

Owner decision 2026-11-17 ("do the free emailed alert"). Built on origin/main
6f6e545d. Nothing deployed, merged, dispatched or released; no file in
`ios/`, `android/`, `native/`, `fastlane/`, `scraper/`; no price or
entitlement rule changed. Merging deploys the web app (Pages) and the API
worker, and the deploy applies **migration 0018** (two new tables, nothing
existing altered).

**Rule as built.** On the website a free visitor (not Pro, never in the app
shells) gets ONE emailed alert: one of their watches, one email address, cars
set out within 50 mi of that watch's centre (or its own radius if smaller),
no account. It is the web counterpart of the apps' free instant push and
uses the same distance constant. Pro is unchanged: every watch, any
distance. The Monday email is unchanged and separate (own tables, own
unsubscribe link).

**What the visitor sees** (`docs/app.js` block FREE EMAILED ALERT ON THE
WEB; card `#free-alert` in `docs/index.html`; styles at the end of
`docs/styles.css`). A card under the watchlist in Alerts, above the matches:
- *Ask:* "Free email alert. Pick one car and we email you when one is set
  out within 50 mi, usually the same day. One car, one address, no account."
  Then their watches as rows to pick from (only when there is more than one;
  only the first 5, the ones free alerts at all; rows, not a drop-down,
  because a drop-down cut a long name off at 320 px with large text), an
  email field, "Email me", and "Free emails share a small daily sending
  limit, so one can arrive late or be skipped." With one watch the car is
  named ("For Toyota 4Runner") and the line starts "Get an email when…". No
  watch yet: no card.
- *Waiting (since 2026-12-25):* "Check your inbox. We sent a 6-digit code to
  (address). Type it here to turn on your email alert for (car)." with the
  field, "Turn on", "Not there? Look in spam. The link in the email works
  too." and "Use a different address or car". Goes back to the ask after 7
  days. More: "Free email alert: the 6-digit code", at the end of this file.
- *On:* "Free email alert is on. (car), within N mi, to v•••@example.com. At
  most one email per scan, usually the same day a car is listed." with
  "Change car" (the other watches as rows, Save / Cancel; one request, no
  new confirmation email) and "Turn off". The watch it stands for wears a mark in the list
  ("Email alert, within N mi"). If that watch is removed from the list, the
  card says the alert keeps running until changed or turned off.
- The confirmation button lands on `/#falert=confirmed&sub=(token)`: Alerts
  opens, toast "Your free email alert is on."
- One sentence is added after `#alerts-intro-copy` by app.js (element
  `#alerts-free-email-copy`, free web visitors only): "On this website, free
  gets one watch emailed: pick it under your watchlist and we email you when
  one is set out within 50 mi." The two sentences the hub owns
  (`#alerts-intro-copy`, `#appstore-alerts-panel`) and the check in
  `free_instant_e2e.mjs` are not touched, and `index.html` has no change next
  to them, so the hub's rewording merges without a conflict.
- No Pro prompt in the card. The existing "Email alerts (Pro)" panel further
  down is as it was (its one "See Pro" button for a free visitor).
- Rule 6: stored watches are never edited, moved or reordered. The browser
  keeps its own key `ys_falert` (address, state, token, which watch, label,
  miles); the server keeps its own COPY of the one watch's free criteria
  (make, model, years, centre rounded to about 1 km, radius at most 50; no
  trim, drive or "parts only"). A watch with no centre of its own (made
  before the radius picker) is sent centred on the visitor's zip; the stored
  watch is not changed.

**Server** (`backend/src/free_email_alert.js`, migration
`0018_free_email_alert.sql`). It reuses the Monday email's machinery from
`recap_signup.js` (helpers exported there, no behaviour change): the
confirmation-token scheme, the signed browser token, masked addresses in
logs, the same limits.
- `POST /v1/free-alert/signup`: stores the address and the copy as PENDING
  and sends ONE confirmation email (subject since 2026-12-25: "482913 is your
  Toyota Tacoma alert code", from `EMAIL_FROM`). The reply never says whether the address
  already has an alert. With the token a browser holds after a confirmation
  click for the same address (this alert's or the Monday email's) the watch
  is set at once and no email goes out.
- `GET /v1/free-alert/confirm` is a page with a button that names the car
  (mail scanners cannot opt anyone in); `POST` confirms: the pending copy
  becomes THE watch for the address (a different car replaces the old one,
  and only after its own click), then 303 to the app with the token.
- `POST /v1/free-alert/code {email, code}` (2026-12-25): what the link's
  button does, for the 6-digit code from the same email; answers with the token.
- `POST /v1/free-alert/status`, `POST /v1/free-alert/off` (the page's "Turn
  off": deletes the address).
- `GET|POST /v1/free-alert/unsubscribe` (signed, one click, RFC 8058):
  DELETES the address, its watch and its dedupe rows.
- Alerts are for FUTURE arrivals: when a watch is set, the cars already
  listed are recorded as known (as the Pro email alerts do).
- An address whose Pro email alerts are on (and Pro active) is left to the
  Pro email: never two emails for one car.

**Sending** (`dispatchFreeEmailAlerts`, called from `admin.js` handleCommit).
It starts only after that commit's Pro email dispatch has finished, and runs
on every commit (also one with no new cars, so held alerts can go out). At
most ONE email per address per scan, deduped per (address, car) in
`free_email_alerts_sent`. From `EMAIL_ALERTS_FROM`, with the signed
unsubscribe link in the body and `List-Unsubscribe` +
`List-Unsubscribe-Post` headers, as the Pro emails. Copy says "usually the
same day", never "instant". One Pro line, no price. Up to 10 cars listed
per email, "…and N more on the site" for the rest (all marked sent).

**Every limit, and where it lives.**

| Limit | Value | Where |
|---|---|---|
| Distance | 50 mi, or the watch's own radius if smaller | `FREE_ALERT_RADIUS_MI` = `FREE_INSTANT_RADIUS_MI` (`devices.js`), imported in `free_email_alert.js`; `FREE_EMAIL_ALERT_RADIUS_MI` in `docs/app.js` (a test holds them equal) |
| Watches | 1 per address (primary key = address, one `watch_json`); 1 alert per browser (`ys_falert`) | migration 0018; `docs/app.js` |
| Which watches can carry it | the first 5 | `FREE_WATCH_LIMIT`, `falertChoices` in `docs/app.js` |
| Free alert emails per scan | 5 | `FREE_ALERT_MAX_PER_SCAN`, `free_email_alert.js` |
| Free alert emails per UTC day | 20 (20% of the daily cap) | `FREE_ALERT_DAY_SHARE`, `ops.js` |
| Reserve under all other mail | none once 70 emails of any kind went out today (30% of the cap kept back; always more than the 10 kept for confirmations and recaps) | `FREE_ALERT_RESERVE_SHARE`, `freeAlertBudget`, `ops.js` |
| Retry of a held alert | later scans, for 48 h, then not sent | `FREE_ALERT_CATCHUP_MS`, `free_email_alert.js` |
| Confirmation link and code | 7 days; a second ask within 1 h rides the email already sent (not when its code is used up) | `CONFIRM_TTL_MS`, `CONFIRM_REUSE_MS`, `recap_signup.js` |
| Tries per code | 6, then the link or a new email; 30 codes an hour per network | `FREE_ALERT_CODE_TRIES`, `IP_CODES_PER_HOUR`, `free_email_alert.js` |
| Confirmation emails | 3 a day per address; refused ("try tomorrow") while fewer than 10 sends are left today | `CONFIRMS_PER_DAY`, `optionalEmailAllowed` |
| Sign-ups per network | 8 an hour per IP, one bucket shared with the Monday email sign-up; 32 an hour for token changes | `IP_SIGNUPS_PER_HOUR` |
| Unconfirmed address | deleted 7 days after the last ask (hourly job) | `pruneFreeAlerts` |
| Dedupe rows | 90 days | `pruneFreeAlerts` |

The daily cap is the Resend free tier's 100 (`RESEND_DAILY_CAP`; the env
variable overrides it). The two shares follow it if the plan changes.

**The budget, plainly.** Free alert emails are the lowest class of mail. The
daily ops email, sign-in links, Pro alerts, saved-car emails, confirmations
and the Monday recap all still have room after free alerts have stopped. A
matched alert the budget cannot carry is HELD: counted
(`email:free-alert:held`, once per held stretch), not marked sent, flagged
on its row (`held_at`), and retried on later scans (longest-waiting first)
for 48 h. After that the car is not emailed. A send Resend refuses is
counted as a failure and not retried. If the send counters cannot be read,
nothing is sent (held). The page, the confirmation email and the privacy
page all say an email "can arrive late or be skipped".

**Cost per scan** (the commit's dispatchers share one small budget): nobody
signed up, or nobody matched = 1 D1 statement. Otherwise 3, plus 1 per email
sent, plus 1 when something is held, plus 1 read while a held alert is
waiting; at most 5 calls to Resend. A latitude/longitude box runs before the
exact match rule, so a nationwide scan costs little per address.

**Counting** (no counting-rules version step; counting starts on the deploy
day). The app sends `free-alert-shown` (the ask on screen, once a visit) and
`free-alert-asked` (an address given; a car change is not counted). The API
counts `free-alert-confirmed` (the click, under the link the sign-up came
from, once per address) and `free-alert-first-email` (the first alert email
an address is sent); a client cannot post those two. All four are in
`/v1/admin/attribution` and in the daily email's funnel table ("Free alert
offered / asked / confirmed / 1st email", web only). The daily email also
has, under USAGE, "Free email alert (web): N addresses with an alert on · K
waiting for the confirmation click · M emailed at least once"; under SENDS,
the `email:free-alert` row and, when anything was held, "HELD BACK for the
free-alert email budget (24 h): N free alert emails (lowest class of mail;
retried on later scans for 48 h, then not sent)".

**Privacy page** (`docs/privacy.html`, dated November 17, 2026). New section
"The free email alert (website)": what is stored (the address, the copy of
the one watch, dates, the link source until the click, the list of cars
already emailed), one watch per address, how to remove it (the unsubscribe
link in every email, "Turn off" in Alerts, or writing to us; each deletes
the address, the watch and the list), what the browser keeps, and that an
email can be late or not sent. The location and watchlist paragraphs name it
as the third opt-in exception; the tallies list has the four events.

**Deploy order.** One push to main is enough. "Deploy Workers" applies
migration 0018 and then deploys the API; Pages publishes the web app on its
own. If Pages is first by a minute, the card answers "We could not reach
our server… try again in a minute" until the API is up (a 404 is treated as
unreachable); nothing is lost. No new secret or variable.
`EMAIL_UNSUB_SECRET` must be set in production (it already signs the Pro
and Monday links); without it a sign-up answers 503. sw.js `jh-v205` (hub
renumbers at merge).

**Not done.**
- The watch toast still offers the Monday email after a new watch and does
  not mention the alert. The alert is found in the Alerts tab only.
- The weekly scorecard does not read the four events.
- A browser that is "waiting" cannot tell that the link was opened on
  another device; it goes on asking for the code until the visitor starts
  over or 7 days pass. The code still works then and says "on"; the alert
  itself works either way.
- No count of alerts dropped after the 48 h (only "held").
- A Pro member who had a free alert keeps getting it unless their Pro email
  alerts are on for the same address; the card is hidden for Pro, so they
  stop it with the unsubscribe link.
- "Parts only" on a watch is a display filter in the browser; the emailed
  alert covers every matching car.
- No postal address line unless `EMAIL_POSTAL_ADDRESS` is set (as for the
  Monday email; still empty).

**Decisions taken here that the owner may want to change.** (1) 5 per scan,
20 a day, stop at 70. (2) Held alerts retry for 48 h. (3) The card sits
under the watchlist, not in "How alerts reach you" at the bottom of the tab.
(4) An address already confirmed for the Monday email in the same browser
needs no second confirmation email. (5) The alert and the Monday email
unsubscribe separately. (6) One Pro line in the alert email, with a link, no
price. (7) Subjects: "New: 2004 Toyota Tacoma at (yard)" for one car, "3
new: Toyota Tacoma within 50 mi" for several.

**Tests (final tree; server, wrangler and browser runs each behind the
shared lock).** New: `free_email_alert_unit.mjs` 141 (real handlers on SQLite
with every migration: limits, opt-in, dedupe, budget, held and retried,
removal, the commit hook order, statements per scan, logs),
`free_email_alert_client_unit.mjs` 42 (the page's pure rules against the
server's; app.js parses), `free_email_alert_ui_e2e.mjs` 79 (free web visitor
through every state, Pro unchanged, both app shells hidden, rule 6 byte for
byte), `e2e-email.sh` phase 3 = `free_email_alert_e2e.mjs` 53 (wrangler +
mock Resend: sign-up, confirm, real scan commits, one email, per-scan and
per-day limits, ops email lines, unsubscribe). `ui_no_truncation.mjs`
gained 8 screens (`alerts-falert-ask`, `-ask-one`, `-ask-cap`, `-pending`,
`-on`, `-change`, `-on-gone`, `-off`); run for those plus `alerts`,
`alerts-hits`, `alerts-instant` at 320 / 390 / 768 / 1280, light and dark,
100% and 200%: 176 checks, 0 failures.
Existing, all pass: `e2e-email.sh` 118 in all (phases 1 and 2 unchanged),
`e2e.sh` 39, `e2e-devices.sh` 74, `e2e-ops.sh` 154, `free_instant_e2e` 30,
`funnel_events_e2e` 128, `recap_ask_e2e` 35, `share_watch_e2e` 33,
`tab_retap_e2e` 15, `cars_feed_e2e` 117, `no_gate_e2e` 78, and all 22
`*_unit.mjs`.
Not run: the full `ui_no_truncation` (only the screens above, as the hub
asked), `e2e-coverage.sh`, the other browser suites (pro sheet, app promo,
trims, photos, car search, card share, part finder, the `.py` ones) and the
site-proxy units; none of their files were touched.
What the tests caught on the way, now fixed: the first card used a
drop-down, which cut "Mercedes-Benz" at 320 px with 200% text (also on the
existing `alerts-instant` screen), and its "Use a different address or car"
link was 4.22:1 on the card's tint; the cars are rows now and that is a
plain button. The server e2e once died on a closed keep-alive socket to the
local mock (the test's own request, fixed in the test). One browser check
read the watchlist before the scan had filled it (the test now waits).

**Seen, not fixed.**
- A typed address is wider than a phone's field at 200% text (19 characters
  need 336 px, the field has 226). The field scrolls, as every one-line
  field does, and the Monday-email field is the same; no screen in the
  layout check holds a whole address in a field.
- A watch with the email alert on still shows the near-miss line with its
  Pro box ("Would have sent a push within hours") for cars the free email
  may already have covered. The apps leave that line out for the instant
  watch's own nearby cars (`inInstantScope`); the web does not know when the
  alert was set. Other workstream's block (`renderAlerts` near-miss).
- `alerts.js` says "free plan: 50/req" for the commit's subrequest budget.
  Web push (35), device pushes (25), Pro emails (20) and the rest already
  add up past 50 on a busy commit; this adds at most 5 emails and about 10
  statements. If that limit is hit, later sends in the commit fail,
  whichever dispatcher they belong to. Worth a look at the plan's real limit.
- `/v1/recap/add` and `/v1/recap/signup` share one per-IP bucket with
  different limits, so adds use up the sign-up allowance.
- The hourly check's "Resend near daily cap" text names only confirmations
  and recaps as held; free alerts now stop earlier (at 70).

**Suggestions.** (1) Offer the alert in the watch toast instead of, or
beside, the Monday email: it is the stronger free promise and today it is
only found by opening Alerts. (2) Add the four events to the weekly
scorecard as one line (offered, asked, confirmed, first email). (3) If free
alerts are held on most days, a paid Resend plan lifts every limit here by
setting `RESEND_DAILY_CAP`. (4) Count alerts dropped after 48 h, so "held"
and "never sent" can be told apart.

## Watertight — branch `hub/watertight-1117`, NOT merged (2026-11-17)

Hub brief of 2026-11-17 (owner: "I want everything large done ... watertight
features"). Built on origin/main 56f108c5. Nothing deployed, merged,
dispatched or released; no file in `scraper/`, `fastlane/`, `ios/`,
`android/`; no price or entitlement rule changed; no migration. One commit
per item; items 5 to 7 (test scripts, the regression runner, the eBay
workflow) are in the builder's report to the hub, not here.

### 1. The commit budget: alerts cannot fail unseen on a busy scan

**What was wrong.** `handleCommit` started every dispatcher at once, each
with a private cap on *sends*: web push 35, app push 25, Pro email 20,
saved-car 20, sale pushes 35 + 25, check-ins 20, free email 5, the owner's
coverage digest 1. That is up to 186 sends in one Worker invocation, and an
FCM push can cost 2 to 4 calls (token request, retry). The new test's
worst-case load made **162 outside calls, up to 5 at once**, on the old
tree. Past the platform limit a send simply fails, whichever dispatcher it
belongs to, and nothing recorded which.

**The documented limits (Workers Free).** Read 2026-11-17. NOTE: this
session could not open developers.cloudflare.com itself (the host is not in
its allowed network); the figures below are what the search tool returned
from these pages, quoted as returned. Worth one look by a person.
- Outside calls: "50 subrequests per invocation" on Free (10,000 on Paid,
  configurable to 10 million). Every `fetch()` counts, and "each subrequest
  in a redirect chain counts against this limit".
  <https://developers.cloudflare.com/workers/platform/limits/> (page dated
  2026-07-28 by the search result)
- Cloudflare's own services (D1, KV): "Workers on the free plan remain
  limited to 50 external subrequests and 1000 subrequests to Cloudflare
  services per invocation."
  <https://developers.cloudflare.com/changelog/post/2026-02-11-subrequests-limit/>
  (the Workflows limits page repeats 50 / 1,000:
  <https://developers.cloudflare.com/workflows/reference/limits/>)
- D1's own page gives a different number: "Queries per Worker invocation
  (read subrequest limits): 1000 (Workers Paid) / 50 (Free)", and says a
  `batch()` counts as one. <https://developers.cloudflare.com/d1/platform/limits/>
  **The two pages disagree for D1 on Free (1,000 or 50).** See "The open
  question" below.
- `ctx.waitUntil` work may run "for up to 30 seconds" after the response.
  At most six connections wait for response headers at once. CPU time on
  Free is 10 ms per request (same limits page).
- Not a per-commit limit, but new: D1 Free's daily row limits are enforced
  since 2026-09-01 (queries fail past them).
  <https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/>

**What is built** (`backend/src/commit_budget.js`, the runner
`runCommitDispatch` in `admin.js`).
- ONE budget per commit: **45 outside calls** (limit 50), **900 D1 + KV
  calls** (limit 1,000; plus the one counter write at the end), and no new
  send or step starts **25 s** after the commit began (limit 30 s).
- It holds by construction, not by counting sends: every outside call in
  the commit path goes through `meteredFetch` (APNs, FCM and its token
  request, web push, Resend) and every D1 / KV call through a metered `env`;
  both count before the call and refuse at the ceiling. A test fails if any
  file in the commit path has a bare `fetch(`.
- The dispatchers run **one after another, in priority order**:
  1. Pro web push (email fallback) 2. Pro app push 3. Pro email alerts
  4. saved-car alerts (Pro) 5. sale-day pushes (Pro) 6. storing the arrivals
  for the Monday recap (no outside call) 7. the owner's coverage digest
  8. free instant push 9. first-watch check-ins 10. free emailed alert.
  The order of sacrifice is the reverse: the free emailed alert loses first.
  Once any step is carried for lack of outside calls, no later step sends in
  that commit (a cheap free send cannot slip past a carried Pro one).
- Before each send a dispatcher asks for room for the send AND the write
  that records it, so it stops between recipients, never between a send and
  its "sent" row.
- **Carried, never dropped.** A recipient that was not served has no "sent"
  row, and every scan carries the last 3 days of arrivals
  (`push_inventory.py`, `ARRIVAL_WINDOW_DAYS`), so the next scan finds the
  same cars. Recipients are now taken longest-unserved first (Pro web users
  by their last alert, devices by `last_push_at`, Pro email by
  `last_email_at`), so whoever was cut leads the next scan. A carried free
  emailed alert is flagged `held_at` as before and keeps its 48 h catch-up.
- **Counted.** Per step, in `ops_counters`: `commit:<step>:held` (had
  something to send, not served) and `commit-unchecked:<step>:held` (never
  looked at), plus the day's busiest commit (`commit:ext:max`,
  `commit:svc:max`). The daily ops email gains, under SENDS: "Busiest scan
  since yesterday (UTC): N of 45 outside calls, M of 900 database calls" and,
  when anything was carried, "CARRIED TO THE NEXT SCAN by the per-scan call
  budget (24 h): ..." per step. Carried **Pro** alerts are also an open
  issue in the verdict line ("N Pro alerts were carried to a later scan").
  Each commit logs one line: `commit budget: outside calls 12/45, ...`.
- Private Pro caps (35 / 25 / 20 / 20) no longer apply inside a commit (the
  shared budget is the limit; otherwise a Pro user could be carried by a cap
  while a free send went out). They still apply on the admin test routes.
  The free tier's own limits are unchanged: 5 free alert emails a scan,
  20 check-ins a scan, the Resend shares.
- D1 round trips cut: the per-car "already sent?" reads and "sent" writes of
  web push, app push, Pro email and the Monday pushes go as D1 batches (one
  round trip per 100 cars instead of one per car); orphan shard deletes too.
- Outside a commit (admin routes, Monday cron) there is no budget and
  nothing changes.

**Worst-case arithmetic** (test `commit_budget_unit.mjs`, counted at the
network stub and the D1 shim, not by the code under test). Load: 60 Pro web
users, 40 Pro devices, 30 Pro email members, 30 free instant devices, 20
check-ins due, 10 free alert addresses, a sale, a coverage request, 4,000
arrivals (the scraper's cap).

| | outside calls | D1 + KV calls |
|---|---|---|
| limit (Workers Free) | 50 | 1,000 (D1's page: 50) |
| old tree, same load | **162** | not the problem measured |
| new: worst case | **45** | 364 (Pro web 153, Pro app 41, Pro email 62, arrivals store 51, free instant 31, rest 26) |
| new: busy scan (10 + 10 + 5 Pro, 30 free instant) | 45 | 146 |
| new: quiet scan | 0 | 21 |

Capacity that follows: 45 pushes or emails per scan, about 270 a day at six
scans. The worst case above (262 sends owed) cleared in 7 scans, everyone
reached exactly once. Today's real load is about 10 Pro devices.

**Promises.** None changed. Pro: every watch, pushed within hours, first in
line. Free instant and the free emailed alert already said "from what Pro
left" / "can arrive late or be skipped". What IS new and should be known: if
Pro alone ever needs more than 45 sends in one scan, the rest arrive one
scan (about 4 h) later and the free tier gets nothing that scan; a car
carried for more than 3 days (the arrivals window) is lost. Both show in the
daily email long before that. The paid Workers plan ($5/mo) lifts it.

**The open question (stopped here, on purpose).** If D1 really allows only
50 queries per invocation on Free (its own page), no arrangement inside one
invocation is enough: storing 4,000 arrivals alone takes 51 batches today
(and did before this change), and the fixed reads of ten dispatchers come to
about 45. Staying inside *that* reading means splitting the commit across
invocations (the scan calling one endpoint per dispatcher, or an outbox the
hourly cron drains), which touches `scraper/push_inventory.py` or needs a
migration. Not done; it needs the hub's call. **One check settles which page
is right:** `wrangler tail` (or the Workers logs) on the next scan commit.
`arrivals stored: 4000` together with the new `commit budget:` line means D1
calls are not capped at 50. A line `... failed: Too many API requests` (or a
missing `arrivals stored`) means they are, and then alerts have been failing
unseen on busy scans for some time.

**Tests.** `backend/test/commit_budget_unit.mjs`: 73 checks, all pass (the
limits under the worst case; order of sacrifice; counted and shown; nothing
marked sent for the unserved; carry-over until everyone is reached once; the
deadline; the backstop at the network; no bare `fetch(`). Against the old
sources (`YS_SRC=<old src> node test/commit_budget_unit.mjs`) it fails at
once: "outside calls stay under the platform's 50 a commit: made 162",
"one outside call at a time: up to 5 at once". All other `*_unit.mjs` pass.
`e2e-devices.sh` runs one commit with the ceiling lowered to 25 (dev-only
`COMMIT_EXT_CEILING_TEST`, ignored unless `DEV_MODE=1`) for its existing
"Pro first when the budget is tight" check.

**Decisions here the owner may want to change.** (1) Order among Pro: web
push, then app push, then Pro email, then saved cars, then sale pushes (the
order they ran in before). Most paying members are on the apps; putting app
push first is one line. (2) The owner's coverage digest goes before the free
tier. (3) Ceilings 45 / 900 / 25 s. (4) Carried Pro alerts are an open issue
in the daily email but do NOT raise an hourly "[YardScout alert]".

**Not done / known limits.** Saved-car and sale pushes are not rotated
(same owners first each scan; both re-evaluate every commit). No count of
alerts lost after 3 days of carry-over. The 10 ms CPU limit is not measured
or guarded here (see the report to the hub). The saved-car step was not in
the worst-case load (it needs inventory shards); it goes through the same
meter.

## Watertight, continued — branch `hub/watertight-1117`, NOT merged (2026-11-18)

Second builder on the hub's brief (the first stopped at a usage limit after
items 1 and 7). Same base, same rules: nothing deployed, merged, dispatched
or released; no file in `scraper/`, `fastlane/`, `ios/`, `android/`,
`backend/src/inventory.js`, `backend/src/jsonpick.js`; no price or
entitlement rule changed; no migration. Items 5 and 6 are in the report to
the hub.

### 1. The commit budget: review

**Re-run.** `commit_budget_unit.mjs` 73 of 73 on the branch; against the
sources before the change (`YS_SRC=<56f108c5 src>`) it fails at once ("made
162", "up to 5 at once"), so the test does fail without the fix. All 23
`*_unit.mjs` pass. `e2e-devices.sh` passes (its "tight budget" checks
included).

**The limits, checked again (2026-11-18).** developers.cloudflare.com is not
reachable from this session either; these are from search results quoting
the pages, the same as the first builder's.
- Workers limits page and the 2026-02-11 changelog: Free = **50 outside
  subrequests and 1,000 subrequests to Cloudflare services (D1, KV) per
  invocation**; Paid = 10,000 (raisable to 10 million).
  <https://developers.cloudflare.com/workers/platform/limits/>,
  <https://developers.cloudflare.com/changelog/post/2026-02-11-subrequests-limit/>
- D1 limits page: "Queries per Worker invocation (read subrequest limits):
  1000 (Workers Paid) / 50 (Free)", pointing at the Workers page.
  <https://developers.cloudflare.com/d1/platform/limits/>
- **The open question is settled on paper:** the D1 row still gives Paid
  1,000, the figure the 2026-02-11 change replaced with 10,000, so that row
  is the old Workers table copied before the change, and the Workers page it
  points to governs: 1,000 on Free. The first builder's `wrangler tail`
  check (an `arrivals stored: 4000` line next to the `commit budget:` line on
  a real scan) is still the proof and costs nothing.
- Not confirmed by an official page I could read: that a D1 `batch()` counts
  as ONE subrequest (a third-party write-up says so; Cloudflare's D1
  introduction calls a batch one round trip). The budget's 900 assumes it.
  If a batch counted per statement, the worst case would be about 4,450 D1
  calls (the 4,000 arrival rows alone), far past 1,000; again the tail line
  settles it.

**Arithmetic, worst case** (test load: 60 Pro web users, 40 Pro devices, 30
Pro email, 30 free instant, 20 check-ins, 10 free alert addresses, a sale, a
coverage request, 4,000 arrivals): outside calls **45 of 50** (Pro web push
took all 45; 5 left for redirects); D1 + KV **364 of 1,000** (36%), plus the
one counter write; one call at a time (the six-connection limit is never
near); no step starts after 25 s of the 30 s `waitUntil` allows. It holds.

**Fixed in review.** `fits()` closed outside calls only when the OUTSIDE
count was short. A send refused because D1 room was short is carried just
the same, but a later, cheaper, lower-priority send could still go out:
the priority promise broken in a corner. It now closes outside calls in
that case too. New check "fits: a send refused for D1 room closes outside
calls too" (fails on the first builder's `fits()`, passes now).

**NOT solvable by this design: the 10 ms CPU limit (new, 2026-11-18).** The
commit is one request, and the dispatch runs in its `waitUntil`; CPU spent
there is (by every account I found; not stated on a page I could open)
counted against the same request. Measured in Node 22 on this machine (the
same V8 engine, not a Worker; scratch script, not in the repo): a commit
body with 4,000 arrivals is about 1.1 MB and `JSON.parse` of it takes about
**6 ms**; `watchMatches` over 4,000 arrivals takes about **4.7 ms per
watch**, so 50 watches is about 175 ms. Every dispatcher matches every
arrival against its watches, so a commit's CPU grows with arrivals x
watches and is far past 10 ms today (the hub's count on 11-17: 87 watches
on devices alone). Budgeting calls cannot fix that; if Cloudflare stops the
commit for CPU, the dispatch ends wherever it was and no `commit budget:`
line or counter is written, which is exactly the silent failure item 1 is
about. Whether it happens is in the usage report the hub already has (CPU
stops on `POST /v1/admin/inventory/commit`). Options, none done here: (a)
Workers Paid ($5/mo: 30 s CPU, 10,000 subrequests) lifts both limits at
once; (b) make matching cheaper (memoize the make/model normalisation per
string, precompute each watch once, bucket arrivals by make): perhaps 5 to
10 times less, still not 10 ms at 4,000 arrivals; (c) have the scan send
only arrivals new since the last commit (touches `scraper/push_inventory.py`,
another workstream). Recommendation: (a), then (b).

### 2. Parts tab: a zip that arrives late (`docs/app.js`, sw `jh-v208`)

**What was wrong.** A part picked while the zip lookup was still out left
"Set a zip code (or use your location) up top" on the Parts tab after the
zip arrived (the hub's note in `ops/interchange.md`, 2026-11-16). Testing
the obvious fix found a second half: run again the moment the zip lands,
the search saw only the cars loaded so far and said "No cars within 100 mi
listing a spotted headlights right now", because the radius-first loader
had not yet fetched the cars around the new centre, and nothing re-ran the
Parts search when they came.

**What changed.**
- The waiting line carries `data-wait-place`. `pfSyncWhere()`, which every
  centre change already goes through (a zip lookup coming back, the /geo
  guess and links through `afterPlaceChange`, "Use my location"), now ends
  with `pfRerunIfPlaceArrived()`: when that line is on screen, a part is
  picked and a centre exists, it runs the search again.
- The launch call: a saved zip is restored (and, with its coordinates
  cached, `setZipCenter` runs to its end) before `let pfCat` is
  initialised. The new function reads the results box first; it is empty at
  launch, so `pfCat` is never read before it exists.
- A Parts search that runs while the cars around its centre are still
  loading (`invViewPending({ focus: false })`) is marked, and
  `afterInventoryChange` runs it once more when they land (the mark clears
  when the area is in). Counting is unchanged: `pfCountSearch` already
  counts one search once.
- Also covered by the same hook, not asked for: the same stale line after a
  late /geo guess or a late "Use my location".

**Test.** `backend/test/pf_late_zip_e2e.mjs` (new; the real `docs/` served
as https://yardscout.io/ through Playwright, no port, the zip lookup held
until the test releases it): typed zip, late; saved zip, late; saved zip
with cached coordinates (the launch order). 13 of 13. With
`PF_DOCS=<docs before the fix>` it fails 2: "once the zip arrives, the
results come" in both late cases, with the waiting line still on screen.
`pf_guards_unit.mjs` gained a stub for the loader check. Also run, all pass:
`no_gate_e2e` 78, `pf_new_cats_e2e`, `part_finder_e2e.py`,
`pf_ux_e2e.py`, `interchange_e2e.py`, `funnel_events_e2e`, all 23
`*_unit.mjs`.

### 3. Free emailed alert: the four loose ends

**(a) No "would have sent a push" for cars the alert covers** (`docs/app.js`
near-miss in `renderAlerts`). The line "One landed on …, after you set this
watch" with its Pro box "Would have sent a push within hours" now leaves out,
on the one watch whose free email alert is on, the cars that alert covers:
within the copy's radius of the copy's centre (exactly as
`falertWatchBody` sends them) and listed no earlier than the day before the
alert went on (the API records the cars already listed as known, so earlier
ones were never emailed and stay a near-miss). The browser now records when
it saw the alert go on (`onAt` in its own `ys_falert`; no watch touched).
With no `onAt` (an alert turned on before this change, or changed from
another browser) every car in range counts as covered: the line must never
claim a miss the email may have brought. Pending (no click yet) covers
nothing. Pure helper `falertCovers`. Not known to the page: whether a
covered car's email was actually sent or held past 48 h by the daily limit;
such a car shows no near-miss line.
Test: `free_email_alert_ui_e2e.mjs` case 7b (8 checks, 3 fail on the docs
before the change, run with the new `YS_DOCS` override);
`free_email_alert_client_unit.mjs` +11 checks of `falertCovers`.

**(b) The watch toast offers the free email alert** (`showWatchToast`). After
a new watch on the website, a free visitor who has not asked for the alert
in this browser is offered THAT for the new watch, in place of the Monday
email: "Free email alert for (car): we email you when one is set out within
50 mi, usually the same day. One car, one address, no account.", one field,
"Email me". One offer, no Pro box, no store link. The reply is the card's:
"Check your inbox … to turn on your email alert for (car)" (or "on" at once
when this browser already holds a token for the address). The Monday email
offer comes back, as before, once the alert is asked for, for a batch of
several new watches, for a watch past the first 5, and after the alert offer
was dismissed (x or 30 s) this visit (`ys_falert_no`, session). Counted as
the card is: `free-alert-shown` once a visit (shared key), `free-alert-asked`
on an address; `email-asked` is not counted when the Monday offer is not
shown. The request is the card's own (`falertSignup`, now shared by the card,
"Change car" and the toast). Layout check gained `watch-toast-falert`,
`-msg`, `-sent`.
Test: `free_email_alert_ui_e2e.mjs` cases 10 and 10b (17 checks: the offer,
wording, one field and no Pro box, counts, a bad address, the request is a
copy of the NEW watch, pending state keyed to it, rule 6 byte for byte, the
card waits for the click, the next watch gets the Monday offer, dismissal);
`recap_ask_e2e.mjs` now runs its web cases with the alert already asked for
(the state in which the toast still offers the Monday email).

**(c) Per-IP buckets** (`backend/src/recap_signup.js`). `/v1/recap/add` (32
an hour) and `/v1/recap/signup` (8 an hour) bumped one counter, so eight
one-tap adds from a network used up its sign-ups. Adds now have
`recap:add:ip:` and the named constant `IP_ADDS_PER_HOUR` (also used by the
free alert's car change, in its own `falert:chg:ip:`). Sign-ups (Monday
email and free alert, both send a confirmation) still share `recap:ip:`.
Test: `recap_signup_unit.mjs` 8b (3 checks; "10 adds from one network leave
its sign-ups untouched" fails with 429 on the shared bucket).

**(d) Hourly "Resend near daily cap"** (`backend/src/ops_monitor.js`). The
detail now reads: "Held back before that, lowest class first: free alert
emails (web) once 70 emails of any kind went out today (and after 20 free
alert emails; held alerts are retried on later scans), then sign-up
confirmations (Monday email and free alert) and Monday recaps once 10 or
fewer sends are left." Built from the limits `ops.js` enforces, so it
follows `RESEND_DAILY_CAP`. Test: `free_email_alert_unit.mjs` +4 (wording at
100 and 1,000 a day; the real hourly check firing at 95 of 100 with it).

**Decisions the owner may want to change.** (1) The toast offers the alert
INSTEAD of the Monday email until the alert is asked for; the Monday email
is then offered on later watches. (2) Dismissing the alert offer brings the
Monday offer back on the next watch the same visit (not nothing). (3) An
alert with an unknown start counts every car in range as covered (fewer Pro
prompts rather than a wrong one).

### 4. The weekly scorecard: the alert card and the free emailed alert (`backend/src/scorecard.js`)

Two lines, this week's counts only, in the style of item 3's "offered →
gave an address → confirmed" line:
- under item 2 (Watches created), every platform summed (the feed is the
  same in the apps): `alert card in the Cars feed: shown 42 → "Set an
  alert" 5 · dismissed 6`
- under item 3 (Monday email sign-ups), website only:
  `free email alert (website): offered 40 → gave an address 6 → confirmed
  4 → first email 2`

Honesty rules, as for the other lines: "no data" when no platform it
exists on reported anything this week; "nothing counted yet" when
platforms reported but none of these counters exists in either week (not a
row of 0s); a first counter inside this week adds "(counting started Nov
22)" (no counting-rules marker exists for these events, so the first
counted day is the start). No week-on-week change on either line yet (both
started on 11-16 and 11-17). The seven events are added to the one read
the scorecard already makes (daily email and the admin route; no public
request path).

Test: `scorecard_unit.mjs` 169 (14 new: both lines, sums across
platforms, web only for the free alert, placement under items 2 and 3, the
HTML email, "counting started", "nothing counted yet", "no data", last week
only, a read error, and the lines read back from SQLite with every
migration). Against the scorecard before the change the new checks fail.

Decision the owner may want to change: the free alert line sits under the
Monday email item rather than as a sixth numbered item.

### Final run (branch head 5c0e402c, 2026-11-18 16:47 UTC)

`tools/regress.sh` (new in this branch, item 6), one test at a time under
the shared lock: **93 passed, 1 failed, 0 skipped**, about 80 minutes. The
one failure is `cars_feed_e2e.mjs` "New: only cars set out today or
yesterday" (0 such cars in the test's area): it fails the same way against
the docs before this branch. The checked-in inventory on this base was
scraped 11-17 18:45 and the check reads today's date, so it should pass on
fresher data. Layout check at six widths: 2,472 checks, 0 failures. All six
API suites pass and left nothing listening.

## The Cars watch strip asks for the free email alert — branch `growth/strip-falert-1118`, NOT merged (2026-11-18)

Hub brief 2026-11-18: in the 7 days to 11-18 the Monday-email ask (strip and
toast, `email-asked`) was shown 17 times and no one gave an address; the free
emailed alert (live since 11-17 16:46 UTC, hub.md) was only offered in the
Alerts card. The watch toast already offers the alert on this base
(5c0e402c, "Watertight, continued" 3b), so this branch is the Cars watch
STRIP only, on the toast's own rule and request. Built on
`origin/hub/watertight-merge-1118` (fe91f512), then merged its head ca283423
and main fee45c10. Nothing deployed, merged into main, dispatched or sent.

**What the strip shows** (website, a make picked in the Cars list, not
already watched; `stripAskKind`, block "the free email alert comes first"
under ONE-STEP MONDAY EMAIL IN THE WATCH STRIP in `docs/app.js`):

| Case | Strip |
|---|---|
| One model, free, a location, no alert on or waiting here, not declined this visit, a free list with room | "Want the next one? Free email alert for **Nissan Xterra**: we email you when another is set out within 50 mi, usually the same day. One car, one address, no account." [email] [Email me], "or just watch it here". No cars in the list: "None here right now. … when one is set out …". The distance is the alert's (the list's radius, at most 50). No Pro prompt in the ask; the strip's Pro box under it is unchanged. |
| …after "Email me" | One watch through `addQuickWatch` (source `strip`, the list's radius, as before), one `POST /v1/free-alert/signup` with a copy of it (make, model, years, centre rounded, at most 50 mi; the toast's `falertToastSubmit` / `falertSignup`). The strip: "✓ Watching X; new ones light up in Alerts." and, since 2026-12-25, the field for the 6-digit code from the email. With a token this browser holds for that address (a confirmed Monday subscriber): "Your free email alert is on for X, to v•••@…" and no confirmation email. `ys_falert` pending (or on); the Alerts card shows the same. |
| …a later render (a scan coming in) | "Watching X; new ones light up in Alerts." and the field for the code, for a day after the ask (then "Check your inbox to turn on its email alert.") / "Its free email alert is on." |
| Several models (2 to 5) or the whole make | The Monday email, as before ("Add X to your free Monday email?" for a confirmed subscriber). More than 5: the plain strip. |
| An alert on or waiting for its click here | The Monday email (or "Add"). No "change your alert to this car": it would silently replace the car chosen for the one alert; "Change car" stays in the Alerts card. |
| The alert declined this visit (toast x or 30 s, or the strip's "or just watch it here") | The Monday email; both declined: the plain strip. |
| A free list at 5 watches | The Monday strip, as before (its submit opens the upgrade sheet, nothing sent): a full list cannot make the alert's watch. |
| Pro / the app shells | The plain strip with its Watch button, unchanged. |
| No location at all | The plain strip; Watch asks for the zip in the toast, and the toast then offers the alert (unchanged path). |
| A guessed place or a link's place | The alert ask carries the zip field (`stripZipFirst`): "within 50 mi of your zip"; the zip is saved first and the watch is centred on it, never on the guess. With a saved zip under a link's place: "of your own location". |

"or just watch it here" on the alert ask makes the watch (`jhWatchSearch`)
and counts as declining the alert this visit (`ys_falert_no`), so the toast
that follows offers the Monday email, not the same ask again.

**The toast** is as 5c0e402c built it. Its rule is now one function,
`falertAskOpen()` (free web visitor, no alert on or waiting here, not
declined this visit), which `falertToastPick` and the strip both call; no
behaviour change in the toast.

**Counting (dated; the daily email compares weeks).** From the day this is
deployed the strip's alert ask counts `free-alert-shown` ("Free alert
offered"): when at least half of it is on screen, once a visit, under the
key the card and the toast use (`ys_falert_seen`), so a visit that sees the
ask in two places counts once. An address given counts `free-alert-asked`.
`email-asked` still means the Monday-email field only and is NOT counted for
the alert's ask. So "Monday email asked" falls and "Free alert offered" rises
by the visits whose strip covered one model; weeks across the deploy day are
not like for like on those two rows. No counting-rules version step (as for
the alert itself). Written in `docs/app.js` (EVENTS_V comment, FUNNEL_EVENTS,
the strip block).

**Rule 6.** Watches are made only by `addQuickWatch`, exactly as before;
stored watches are never edited (byte-for-byte checks in three suites). The
alert keeps its own key `ys_falert`.

**Files.** `docs/app.js`, `docs/sw.js` (`jh-v211`); tests
`backend/test/cars_feed_e2e.mjs` (11, 11a, 11b rewritten: 43 strip checks),
`strip_guess_e2e.mjs` (the alert under a guess; the Monday email under a
guess with an alert waiting: 20), `free_email_alert_ui_e2e.mjs` case 11 (15,
real beacons; against the base docs its first checks fail and the case stops
at the missing ask), `free_email_alert_client_unit.mjs` (+19: `stripAskKind`
for every case above, the shared rule, the ask's wording, no Pro prompt in
it), `ui_no_truncation.mjs` (`feed-strip-mail` now with an alert waiting;
new `feed-strip-falert`, `-zip`, `-msg`, `-sent`, longest model in range with
years: those plus the toast's alert screen and `r5-cars-next` at six widths,
light and dark, 100% and 200%: 168 checks, 0 failures).

**Decisions the owner may want to change.** (1) One model only: a whole
make keeps the Monday email. (2) No "change your alert to this car" in the
strip. (3) "or just watch it here" declines the alert for the visit; the
toast then offers the Monday email. (4) A full free list keeps the Monday
strip (and its upgrade sheet) rather than the plain strip.

**Seen, not fixed.**
- With 5 free watches the strip still asks for an email and then opens the
  upgrade sheet (before this branch too); the plain strip would be kinder.
- The strip names a year range after the car ("Silverado 1500 2003–2007")
  and the alert before it ("2003–2007 Silverado 1500"), so the reply shows
  both forms.
- On the Monday strip (several models), "or just watch it here" is followed
  by the toast asking for the Monday email again (before this branch too;
  `cars_feed_e2e` 11b checks it).
- `backend/` has no `package-lock.json`, so `npm ci` stops with EUSAGE; the
  run below used the main checkout's `backend/node_modules` through a link
  (as the hub did), not committed.
- `tools/regress.sh` takes the shared lock itself and says never to run it
  under `flock`: wrapped in `flock /tmp/ys-test.lock` it would wait on itself
  forever. Run as `bash tools/regress.sh --out DIR`.

**Suggestions.** (1) The scorecard's Monday-email item could say "the Cars
strip asks for the free alert first since (deploy day)", so the drop in
"asked" is not read as interest falling. (2) A strip that says "Watching X"
could offer the alert for that watch when `falertAskOpen()` and it is among
the first 5 (today only the Alerts card does). (3) With 17 asks a week, give
it two weeks before judging the switch.

**Final run** (branch head 3e881c5e = the work above merged with main
fee45c10; 2026-11-18 19:14 UTC): `bash tools/regress.sh --out DIR`, one
test at a time under the shared lock it takes itself: **104 passed, 0
failed, 0 skipped** (units, scraper, tools, every self-contained browser
suite, the six API suites, the layout check). Layout at six widths: 2,664
checks, 0 failures. `cars_feed_e2e` passed in full this time (its "New:
only cars set out today or yesterday" check, which failed on the older
inventory in the watertight run, passes on today's data).

## 2026-11-20 Landed page views counted, with their source (branch `growth/landed-count-1120`)

- The make and model "what landed" pages (`/landed/<make>`,
  `/landed/<make>/<model>`) carry one inline script
  (`backend/site-proxy/src/landed_count.js`, put in by `share.js`). In the
  visitor's browser it sends, by `navigator.sendBeacon` to the API's
  existing `/v1/events` (text/plain, body `{"e":"<name>","p":"web"}` only):
  `landed-view/<page>` once per view, and `landed-src/<source>/<page>` when
  the source is known. `<page>` = make slug or `<make>-<model>`, cut to fit
  the 48-character name rule. No ids, cookies or storage; the edge worker
  makes no call; automated browsers and local copies send nothing; scripts
  off or the endpoint down, the page is the same (the server renders the
  same HTML for `?s=`).
- Source: `?s=<word>` (letters, digits, hyphen, starts with a letter or
  digit, at most 12, lowercased) wins; else the referrer site when reddit,
  google, bing, duckduckgo, facebook or youtube; else none.
- With `?s=<word>`, the page's app buttons say `utm_source=<word>` instead
  of `utm_source=page` (utm_medium and utm_campaign stay), so the app's
  first-visit attribution records the outside source with the page as
  medium/campaign. Canonical and og:url never carry `?s=`.
- Daily ops email: "Landed pages (7 d): N views · top: <page> n, ... · by
  source: reddit n, ..." (printed at 0 as "0 views · by source: none named").
- For the owner's Reddit post: link `yardscout.io/landed/toyota/4runner?s=reddit`
  if you want the source named even when Reddit's app strips the referrer.

## 2026-11-23 17:28 UTC (hub) landed-page counts: 11-20 to 11-23 are missing, not zero

The counting script never ran in a browser until `00ca0f11` (bundler helper
`__name` in the emitted text; details in `ops/hub.md`). Read "Landed pages
(7 d)" in the ops email only from 11-23 17:15 UTC on. The Reddit 3rd-gen post
linked the app, not a landed page, so its numbers (about 44 visits, 11 zip
entries, 2 watches) were never affected.

## 2026-11-30 The app, as the next step after the first cars (branch `web/app-step-1130`, sw `jh-v224`, NOT merged)

Why (daily report, Nov 23-29): website 110 first visits, 24 zips, 4 watches;
iPhone app 45 / 21 / 18; Android 20 / 12 / 9; one store-link tap from the
website all week. A watch brings people back, and watches happen in the apps.

**What a phone-browser visitor sees.** After the second row of car tiles
(after the "How to read this" note on a first visit), one full-row card in
the petrol style (accent border, accent-soft ground):

> **Get a ping on your phone when a car you want lands.** Watch it in the
> free app and we'll send a push when one is set out near you.
> [Get the app]  ✕

The button goes to `https://yardscout.io/app?utm_source=web&utm_medium=cars&utm_campaign=app-card`
(new tab); the site proxy's `/app` sends an iPhone to the App Store and an
Android phone to Google Play (Play gets the tag as its install referrer;
Apple has none). Its accessible name says which store. It is a row in the
list: it never covers a car. Screens: `ops/screens/app-card-1130-light.png`,
`ops/screens/app-card-1130-dark.png` (390 x 844, iPhone, first visit, just
after a zip; yard photos left out of the shots on purpose).

**When.** Website only, on an iPhone or an Android phone (`appCardPlatform`:
iPhone/iPod, or Android + Mobile), once the visitor's own place is set (a
zip or "Use my location"; the /geo guess alone never) and the list has
cars. Never in the app shells (`IS_NATIVE`, the same Capacitor check the
banner uses), an installed web app, a desktop, an iPad, an Android tablet,
for Pro, or in a shared car's view. A list shorter than two rows: after its
last car. A one-model list: the watch strip stays after row one, the card
after row two.

**Respect.** One "not now" clock in this browser (`ys_app_card_x`, the time
in ms, never sent): the card's ✕, its button, or the app banner's ✕ start
it, and for 14 days neither the card nor the banner asks. Storage that
throws: the ✕ still holds for the visit. One app ask on screen: once the
card has been half in view, the banner stands down for the visit. On a
later day, a phone with a saved place: the banner now waits as on the first
day (third row or 30 s) instead of showing at once and vanishing when the
card is seen. Elsewhere (no saved place, Pro, header and footer badges, the
watch toast's "Get the app", the Monday email and free email alert asks)
nothing changed. `?appbanner=` (QA) still forces the banner, and the card
does not hold it.

**Counting.** `app-card-shown` (half in view, once a visit), `app-card-x`
(✕), and the button as a store-link tap, `store-click/appstore-cars` or
`store-click/play-cars` (store = the visitor's platform; `storeClickEvent`
now also knows `yardscout.io/app`). Daily email: "Store link taps (7 d,
web): ... · from: Cars app card N, ..." (label added to `PLACE_NAMES` in
`backend/src/ops_monitor.js`; it deploys with the API worker on merge, and
until then the line says "cars N"). The two card events are stored but not
printed in the email yet (suggestion 1). No counting-rules version step.

**Files.** `docs/app.js` (GET THE APP AFTER THE FIRST CARS block,
`storeClickEvent`/`storeClickPlace`, banner: `appCardQuietNow` check,
`appCardExpected`, `appPromoHold`, its ✕ starts the clock),
`docs/styles.css` (`.app-card`), `docs/sw.js` (`jh-v224`),
`backend/src/ops_monitor.js` (label; `storeTapsLine` exported for its test).
Tests: new `backend/test/app_card_e2e.mjs`, `app_card_unit.mjs`,
`ops_store_taps_unit.mjs`; `funnel_counters_unit.mjs` (the /app link, the
listener's platform argument), `ui_no_truncation.mjs` (new `feed-app-card`),
`app_promo_e2e.mjs` (its "returning visitor: banner at once" case now has no
saved place; with one, the card is the ask).

**Decisions the owner may want to change.** (1) The banner's ✕ also quiets
the card for 14 days. (2) A later-day phone visit with a saved place gets the
card, not the banner (the banner waits, and stands down once the card is
seen). (3) The button tap starts the 14 days, like the ✕. (4) Phones only:
iPads and Android tablets keep the banner and badges. (5) Shown on one-model
lists too, below the watch strip. Each is a line or two in `docs/app.js`.

**Seen, not fixed / suggestions.**
1. Add "Cars app card (7 d): shown N, taps N, dismissed N" to the ops email
   so taps can be read against views (`app-card-shown`, `app-card-x` and
   `store-click/*-cars` are all in `events_daily`).
2. `/app` drops the tag on iPhone (Apple has no install referrer). App Store
   Connect campaign links (`pt=<provider token>&ct=<campaign>` on the
   apps.apple.com URL) would carry `ct=app-card`: a small change in
   `backend/site-proxy/src/index.js` (SEO workstream), with the owner's
   provider token.
3. A visitor with no watch sees both this card (row 2) and the alert card
   ("Hunting one car?", after 12 cars). Both lead to a watch; if the app
   card does well, the alert card could stand down on phones while the app
   card is up.
4. On a first visit the card sits just below the first screen (390 x 844:
   top at about 950 px) because the "How to read this" note takes row one's
   slot; returning visitors see it on the first screen.
5. The free app's instant push covers one watch within 50 mi (others get the
   Monday recap); the card's line is true for the first car watched.

**Test runs (2026-11-30, branch head e73a7a63 + a comment-only change).**
- `tools/regress.sh --quick`: 92 passed, 0 failed, 0 skipped.
- `app_card_e2e.mjs` 48/48, `app_card_unit.mjs` 28/28 (re-run after the
  comment change), `ops_store_taps_unit.mjs` 4/4, `funnel_counters_unit.mjs`
  all pass; `ui_no_truncation.mjs SCREENS=feed-app-card,feed-alert-card`:
  48 checks, 0 failures.
- `tools/regress.sh --only 'app_card|app_promo|car_search|card_share|cars_feed|free_email_alert_ui|funnel_events|no_gate|no_pick_models|photo_layout|recap_ask|share_watch|strip_guess|tab_retap|ui_no_truncation'`:
  16 passed, 3 failed. All three fail the same way on main (`origin/main`
  docs and tests, same data):
  - `cars_feed_e2e.mjs`: 111 ok, 3 FAIL ("New: only cars set out today or
    yesterday", and the two "since your last visit" checks: nothing set out
    after 11-27, the newest set-out day in the data is 11-26), then a
    30 s timeout waiting for `.since-show` at line 711 stops the run before
    sections 8-12. Main: the same 114 checks, the same 3 FAIL, the same
    stop. With the faked last visit moved from 3 to 6 days back (a scratch
    copy, not committed) the branch runs every section: 143 passed, 1
    failed (the "New" chip check), including 10 (the banner waits) and 12
    (the alert card).
  - `ui_no_truncation.mjs` both halves: 18 distinct failures, the same 18 on
    main (200% text at 320-390 px in the car screen's Pro price line and
    five input placeholders; setup errors for `feed-since`,
    `feed-since-divider` (the same data date) and `pf-am-cv` (no
    aftermarket donor card for a 2013 Audi A6 CV axle in today's data)).
    None involves the app card; `feed-app-card` passed at all six widths.
- Not run: the API suites (wrangler) and the rest of the browser tests.

## 2026-12-09 (hub, owner's yes) Free email alert: one note after 14 quiet days (`12a173cc8`)

Owner, 12-09: "Yes, add the 14-day note". Why: all 5 confirmed free alerts
had 0 matching arrivals within 50 mi since they were set, so those addresses
had heard nothing since the confirmation (arrivals anywhere: 2 to 145).
- `sendFreeAlertQuietNotes` (backend/src/free_email_alert.js) runs in the
  hourly chain, only in the 17 UTC hour, at most 5 sends a run.
- Due: confirmed watch set 14+ days ago, no alert email since the watch was
  set, no quiet note since (`free_email_alerts.quiet_note_at`, migration
  0019). A changed watch is due again 14 days after the change.
- Content: subject "No <car> within <r> mi yet", the 3 closest matching
  cars anywhere (yard, row, miles away, date listed, link; no coordinates),
  List-Unsubscribe.
- Skipped: Pro email alerts on for the address; nothing matching anywhere
  (left unmarked, retried daily); budget exhausted (held, retried).
- A send that Resend refuses is marked and not retried (no repeat mail).
- The confirmation email now says one such note comes after 14 quiet days.
- Event `free-alert-quiet-note` counts sends. Tests: section 21 of
  `backend/test/free_email_alert_unit.mjs`. Deployed, migration applied.
- First due 12-10 17 UTC (expected 3: RAV4, RSX, 4Runner); a scheduled
  check reads the result at 18:05 UTC.
Next (recommended, not built): "about N a month near you" at sign-up, from
arrival history, so the wait is expected rather than silent. Correction
(hub, later 12-09): most of this exists. Each watch row in the Alerts tab
already has a forecast fold headed like "About 2 a week land within 100 mi"
(docs/forecast.js, `watchForecastMountAll`), right above the free-alert
card. What is left for Growth: repeat that headline inside the ask
("For 2003-2009 Toyota 4Runner: about N a month within 50 mi") and in the
confirmation email, using the same forecast so the numbers agree.

## 2026-12-10 (hub) First 14-day notes: 3 sent, as expected

- 17:23 UTC: the RAV4 2016-18, RSX 2002-06 and 4Runner watches (set 11-20)
  each got the note (`quiet_note_at` set). Ops counter
  `email:free-alert:ok` 3 for 12-10, no `fail` or `held`; event
  `free-alert-quiet-note` 3. usage-stats run 48615327866.
- Next due: Toyota 1998-2000 (set 12-04) on 12-18 and Volvo S60 (set 12-06)
  on 12-20, unless an alert email goes out first.
- No missed alert in the data kept: a new usage-stats row counts matching
  arrivals inside each watch's 50 mi circle (not the rough box) and how
  many of those are in the address's sent log. 0 for all five. Arrivals
  keep 10 days: that is the whole time for the December watches, and from
  11-30 for the 11-20 ones (their first nine days were never checkable).
- Free-alert events, 14 days (new usage-stats row; the 40-row funnel list
  hid the small ones): offer shown 105, address given 3, confirmed 2,
  first alert email 0, 14-day note 3.
- Suggestion (hub, for Growth): none of the 5 watches has a match within
  50 mi in the days on record (4 to 10 each), while the same cars turned up
  farther away (2 to 145 in 10 days). The "Next" above (the forecast headline in the
  offer) would also catch the near-zero case: there, say how far the
  closest ones usually are before asking for an address, so nobody signs
  up for an alert that rarely fires.

## 2026-12-10 Free-alert offer shows the forecast — branch `growth/falert-forecast-1210`, NOT merged

Owner's yes 12-10 ("Yes, start the growth session") to the hub's suggestion:
before asking for an email, say how often that car lands within the alert's
distance, and where the closest ones land when that is near zero. Built on
origin/main 48761c4. Branch head: 4532f47. Nothing merged, deployed,
dispatched or released; no file in `ios/`, `android/`, `native/`,
`fastlane/`, `scraper/`, `backend/src/`; no stored watch or
`free_email_alerts` row touched (rule 6). Merging deploys the website only.

**What the visitor sees.** One line, in the same place in all three asks:
after the ask's sentence (card: after the car name or the car rows), right
before the email field. The rest of each ask is word for word as before.
The line is the Alerts fold's own headline (`YSForecast.words`, same
`summary`), computed at the alert's distance (`falertRadiusMi`, at most 50),
plus a full stop. So for a watch of 50 mi or less the line is exactly its
fold's label with a "."; for a 100 mi watch the fold says 100 mi and the
offer 50 mi (the alert's distance), same rules.

| Case (within the alert's 50 mi, last 8 weeks) | Line |
|---|---|
| 1.5 or more a week | "About 9 a week land within 50 mi." |
| 0.75 to 1.5 a week | "About one a week lands within 50 mi." |
| less | "About one every 4 weeks lands within 50 mi." |
| none, and somewhere a counted yard had 2+ | "None landed within 50 mi in the last 8 weeks. The closest usually land about 320 mi away." |
| none, and only single cars elsewhere | "None landed within 50 mi in the last 8 weeks. The closest one landed about 100 mi away." |
| exactly one, and a yard farther had 2+ | "Rare here: 1 landed within 50 mi in the last 8 weeks. More often they land about 140 mi away." |
| no counted yard within 50 mi | "Not enough history near you yet. The closest usually land about 210 mi away." |
| none anywhere | the headline alone, no distance |
| no forecast: the make has no history, the files fail or are offline, a build mismatch, no centre, a whole make, or the strip under a guessed place (zip not known yet) | no line at all; the offer exactly as before |

(Example numbers above are real: 4Runner 2003-09, RSX, RAV4 2016-18,
Volvo S60, Civic at Phoenix / San Jose / Atlanta / Boise / Burlington on
today's `docs/data/arrivals`.)

"How far" = the nearest counted yard (the fold's rules: list updating, 2+
covered weeks) with at least 2 of that car (model, years) in the 8 weeks;
with none, the nearest with 1 ("The closest one landed"). Miles rounded UP
to the next 10, so it is never nearer than it is and always past 50.
"Near zero" = no counted yard, or 0 or 1 in 8 weeks within the distance.

The ask stays in every case; the visitor can still sign up.

**Where it comes from.** `docs/forecast.js` gains `YSForecast.offer(ctx)`
(loads the same files as the fold, cached; resolves to `{ line, low }` or
null, never rejects), `offerWords` and `closest` (pure). `docs/app.js`
(block "THE FORECAST IN THE FREE ALERT'S OFFER"): `falertForecastCtx(e,
center)` = the fold's `watchForecastCtx` at `falertRadiusMi`, centred where
the alert's copy is (the watch's centre, else the visitor's own place). It
drops trim / drive / "parts only", as the alert itself does (the fold hides
itself for those watches, so there is nothing to disagree with). The slot is
filled after render; answers are kept for the visit, so re-renders show the
line at once. Only real answers are kept; a failure is retried at the next
render. In the card, picking another car swaps the line.

**Counting.** New event `free-alert-low`: an offer showing a near-zero line
was at least half on screen, once a visit (`ys_falert_low`). Old events keep
their meaning; `EVENTS_V` stays 5. The server takes the name as is (no allow-list), and the
usage-stats row "free email alert events (14d…)" already selects
`event LIKE 'free-alert%'`, so it appears there with no workflow change.
Counts only. Not in the daily ops email's funnel table (that list is in
`backend/src/ops_monitor.js`, the hub's file): see "For the hub" below.

**Files.** `docs/app.js` (the web shell), `docs/forecast.js`,
`docs/styles.css` (`.fa-fc`), `docs/sw.js` (`jh-v235`); new tests
`backend/test/falert_forecast_unit.mjs`, `backend/test/falert_forecast_e2e.mjs`.

**Tests.**
All on branch head 4532f47, 2026-12-10, one at a time:
- New: `falert_forecast_unit.mjs` 38 passed, 0 failed (wording for every
  case, rounding, the fold equality, offer() on missing / offline / other
  build, the counters, EVENTS_V 5). `falert_forecast_e2e.mjs` (Chromium)
  45 passed, 0 failed. It covers four cases: the line shows (card, strip,
  toast); near zero gives "The closest usually land about N mi away."
  (card after picking the car, strip) and counts `free-alert-low` once; no
  forecast (no history file; index failing) shows no number and the sign-up
  still posts; the offer equals the watch's own fold label + "." for the
  same 50 mi watch. Rule 6 is checked byte for byte.
- Existing browser suites: `funnel_events_e2e` 172/0,
  `free_email_alert_ui_e2e` 118/0, `cars_feed_e2e` 144/0,
  `watch_forecast_e2e` 32/0, `forecast_e2e` 70/0, `strip_guess_e2e` 20/0,
  `free_instant_e2e` 30/0, `recap_ask_e2e` 35/0, `pf_forecast_e2e` 38/0,
  `no_gate_e2e` 78/0.
- All 41 `backend/test/*_unit.mjs` exit 0 (including
  `free_email_alert_client_unit` 75, `funnel_counters_unit` 199,
  `app_card_unit` 28, `trial_sheet_unit` 48, `yard_list_unit` 24,
  `app_version_unit` 11, `forecast_unit` 119).
- Layout check `ui_no_truncation.mjs` with SCREENS =
  alerts-falert-ask, alerts-falert-ask-one, feed-strip-falert,
  watch-toast-falert, alerts (real arrivals data on disk): 120 checks, 0
  failures.
- Not run: the full `ui_no_truncation`, `tools/regress.sh`, the API e2e
  scripts (`e2e-*.sh`). No Worker file changed, so `free_email_alert_unit`
  and the free-alert e2e scripts were not needed.

**Confirmation email: not done (item 3), next step.** Not clean enough to do
here. The Worker has no arrivals data; repeating the line means either (a)
the browser sends the sentence and the Worker puts client text into an email
to any address typed in (a spam-content hole even with a strict pattern), or
(b) the browser sends numbers and the Worker re-words them (a second copy of
the wording to keep equal), or (c) the Worker fetches
`yardscout.io/data/arrivals/index.json` and the make file (two subrequests,
~1 MB index) and runs the same `summary`. Recommendation: (b) with a strict
shape `{kind: 'rate'|'none'|'rare'|'thin', rate, total, closest, usual}`,
numbers bounded, the Worker building the sentence from a shared word list
tested against forecast.js's `offerWords` (one test feeding both). About a
day's work including the e2e-email phase.

**Decisions the owner may want to change.**
1. The line is the fold's wording ("a week" / "one every N weeks"), not "a
   month", so the two places agree word for word. Switching both to "a month"
   is one change in `words()`, but it changes the Alerts fold and the Parts
   card too.
2. "Near zero" includes exactly one in 8 weeks ("Rare here: 1 …"), not only
   none.
3. "Usually" needs a yard with 2+ of that car in 8 weeks; distances are
   rounded up to 10 mi.
4. The line is semi-bold, same size as the ask's text.
5. The strip under a guessed place shows no line (the watch's centre is the
   zip the visitor has not typed yet).

**For the hub (not this workstream's files).**
- `backend/src/ops_monitor.js` funnel table: if wanted, a "Free alert
  offered, near zero" row for `free-alert-low` (web only), next to "Free
  alert offered".
- Give it two weeks: with ~105 offers in 14 days, `free-alert-low / shown`
  says how often the offer is for a car that rarely lands nearby, and
  asked-per-shown for those visits says whether the line scares off or just
  filters.

**Suggestions.** (1) When the line is near zero, the ask could offer a
wider free distance only if the owner wants that (it is a pricing rule; not
built). (2) The 14-day quiet note could start with the same line, so the
person hears the same numbers they saw when signing up.

**Merged (hub, 12-10 21:50 UTC).** Reviewed on 4532f47 and merged as
31ae3709a. Live at 21:51 (Pages run 48655930177): yardscout.io serves sw
jh-v235, forecast.js `offer`, `.fa-fc`.
- The hub's own runs on the branch:
  - all 38 `backend/test/*_unit.mjs` exit 0 (there are 38, not 41);
  - browser suites: falert_forecast_e2e 45/0, funnel_events,
    free_email_alert_ui, watch_forecast (32), forecast 70/0, strip_guess
    20/0, cars_feed, no_gate 78/0, recap_ask, free_instant 30/0,
    pf_forecast 38/0;
  - ui_no_truncation on the six free-alert screens (every width, theme
    and text size): 144 checks, 0 failures.
- The full ui_no_truncation run was cut by the hub's time limit. Its one
  real failure (Cars filters, Pro with GPS: "Near me" in the ZIP field at
  375 px with 200% text) fails the same way on main before the merge, so it
  is not this branch. The hub fixes it separately.
  Correction (hub, 22:35): that failure was the checker's, not the app's.
  Chromium 158 reports an input's inner width without its padding, and
  the check took the padding off a second time; the field has 149 px for
  129 px of text. Fixed in the test, nothing in the app changed. Details:
  ops/hub.md, 12-10 22:35.
- Left for now: the ops-email row for `free-alert-low` (usage-stats has it).
  Two-week read scheduled 12-24.

**From the hub (2026-12-13): a new per-visit counter, not a funnel event.**
`inv-load/<outcome>` (docs/app.js COULDN'T LOAD INVENTORY, COUNTED;
REASON_EVENTS 'inv-load'): one beacon per page load for its first
inventory load, `ok` or `failed-<why>`. EVENTS_V stays 5 (no counting-rule
change for the funnel). Your suites filter by kind and still pass
(funnel_events_e2e 172/0 on the change). The daily-email row and the open
issue are the hub's (ops_monitor.js); details in ops/release.md. If the
scorecard ever wants a reliability line, `inv-load/*` per platform is the
source.

## 2026-12-13 The alert at the moment of intent — branch `growth/intent-alert-1213`, NOT merged

Hub brief 12-13 (owner's "Yes"; goal: "the obvious choice for anyone looking
for parts or cars"). Built on origin/main 5ea9a63. Pushed for the hub to
review; nothing merged, deployed, dispatched or released; `docs/sw.js` not
bumped (the hub bumps it at merge). No stored watch or `free_email_alerts`
row touched (rule 6); no file in `backend/src/`, `ios/`, `android/`,
`native/`, `fastlane/`, `scraper/`.

### 1. Audit: every way a visitor says what they want, and what they saw when it was not there (main 5ea9a63)

"Gap" = the visitor named a car and was offered no watch.

| Path | What shows when it isn't there now | Alert offered (before → now) | Counter |
|---|---|---|---|
| Search box, a make in range | suggestion "Make · all models"; the pick sets Filters' make (carSearchSetFilter), so the strip shows | yes, the strip (make-wide watch; web: Monday email) | `narrow/search`; `email-asked` |
| Search box, a model / make + model in range | suggestion; the pick sets make + model; strip with forecast | yes, the strip (web free: the free email alert ask) | `narrow/search`; `free-alert-shown` |
| Search box, a notable trim ("forester xt") in range | trim row; the pick sets make, model, trim | yes, the strip (watches the model, not the trim) | `narrow/search-trim` |
| Search box, alias ("chevy", "vw", "f150", "4 runner") | same as the make/model rows (aliases and squashing match) | as above | as above |
| **Search box, a car the scan has with none in range ("civic hybrid", "tribute")** | "No car called X within N mi right now…" and nothing else | **no → yes: a row per car (up to 3) with Watch** | **`intent-ask/search-none-shown/-used`** |
| Search box, words past the model ("f150 raptor"), the model not in range | "No car called…" | **no → yes**: matched without the trailing words, row says "(raptor is not a model name: the watch covers every one)" | `search-none` |
| Search box, words past a model that IS in range ("forester xt", no XT near) | "No car called…" | no (unchanged; the cut-back model is in range, so "none here" would be false). Gap, see Suggestions | — |
| Search box, misspelling ("camary") / text that names no car | "No car called…" | no (unchanged: we do not guess a car) | — |
| Search box, typed but not picked | the list unchanged; the box goes back to the filter's label on blur | n/a (nothing picked) | — |
| Search box, no location yet | "Enter your zip above, then search the cars near you." | no (unchanged; see Suggestions) | — |
| Filters (make, model) | lists only makes/models in range, so the list is never empty from these alone | yes, the strip | `narrow/filters-*` |
| Filters + years or a yard that leave the list empty | "No matches. Try adjusting your filters." + the strip on top ("None here right now. Get pinged when one X lands…") | yes (already); **now counted** | **`intent-ask/strip-empty-shown/-used`** |
| A yard filter with no make | "No matches" | no (no car named) | — |
| Radius empties the list ("No covered yards within N mi") | closest yard + "Widen radius to include it" + nationwide (kept) + the strip if a make is picked | yes when a make is picked | `strip-empty` |
| Chips | built from the cars in view, never empty | yes, the strip | `narrow/chip` |
| `#cars=` link (model pages, /landed pages, AI-assistant referrals), car in range | filters applied, strip | yes, the strip | `narrow/link` |
| **`#cars=` link, car not in range** | box prefilled, note "No X within N mi right now — showing every car near you." | **no → yes: the note gains Watch (the link's years kept)** | **`intent-ask/link-none-shown/-used`** |
| `#cars=` link, no location yet | zip card names the car; applies once a zip is in | after the zip, as above | `narrow/link` |
| **Part search (a car), no donor within the distance** (`pf-empty`) | "No donor cars … widen the search area, or watch for one below" + the plan card "No donor cars within N mi" + Watch on the seeker's own generation | own generation only → **also each other donor model the search already names** (up to 4 rows, Watch each, with that model's years) | **`intent-ask/parts-none-shown/-used`** |
| Part browse (no car: a spotted part or an engine), nothing in range | "No cars within N mi carrying/listing …" | no (no car named; a watch would need us to pick one) | — |
| Part search, no interchange data for the car/engine | "We'd rather show nothing than guess" + coverage request | n/a (a data gap, not an empty lot) | coverage requests |
| Feed, nothing picked | the alert card after 12 cars | **removed** (see 3) | `alert-card*` stop |

Free vs Pro, web vs apps — what the offer says before the tap
(`intentDeliveryHtml`), and what the tap gives (the watch toast, unchanged):

| Visitor | Line beside Watch | After the tap |
|---|---|---|
| Apps, free | "Get pinged when one lands within N mi." | watch made; toast asks to turn on notifications if off (free instant push, as today) |
| Pro (web or apps) | "Get alerted when one lands within N mi." | watch made |
| Web free, one model, the free email alert open (`falertAskOpen`, list has room) | "Watch it free, and get a free email when one is set out within ≤50 mi." | watch made; the toast asks for the email (free email alert, with the forecast line) |
| Web free, a whole make, or the alert already used/declined | "Watch it free: new ones show in Alerts[ and your Monday email]." | watch made; the toast offers the Monday email (and the store link on a phone) as today |

Every route that picks a car sets the Filters make select
(`carSearchPick`/`applyCarsIntent` → `carSearchSetFilter`), so
`liveWatchScope` sees it. Two notes: a trim pick's strip watches the model,
not the trim; a yard filter's empty strip says "within N mi", not "at this
yard" (the watch is by distance).

### 2. What changed (`docs/app.js` block THE ALERT AT THE MOMENT OF INTENT, `docs/styles.css` `.intent-*`)

- **search-none.** Nothing in range matches: the text is matched against
  every make and model in the scan (`data/models.json`, or the whole loaded
  scan; canonical names as the Cars lists hold them; junk makes and no-pick
  models left out), then without its last words one at a time. Up to 3 rows,
  each "Make **Model**" + Watch ("Watching" when already watched). A row for
  a car that is in range is never shown. models.json still loading: the old
  message, re-drawn when it arrives if the box still shows the same text.
- **link-none.** The note keeps its words and gains the line and Watch for
  the link's car (its years too) when the scan has it.
- **strip-empty.** The strip over an empty list was already the offer; it
  is now marked `.strip-empty` and counted.
- **parts-none.** Below the own-generation watch: "Other donor models for
  this part, none within N mi right now." and one row per donor model from
  the search's own specs (`pfDonorWatchList`: own model out, windows of one
  model joined only where they touch, Verified first, then the widest; 4
  rows + "and N more"). No new fitment (rule 3).
- **One tap** = `addQuickWatch` (free limit → upgrade sheet; no zip → the
  toast's zip field; source `intent-<path>`), then `showWatchToast`.
- Nearest-yard help and "Widen radius" untouched.

### 3. The feed alert card: removed

7 days to 12-13: shown 63, "Set an alert" 0, dismissed 0. Zero taps AND
zero dismissals means it was scrolled past, not considered. It spoke to
visitors who had not named a car, and its button led to a form on another
tab. In the same week 128 visitors used the search box (127 a make or
model): the intent is there, at the box. So the card is gone (code, CSS,
its test screen) and the offer sits at the moments in the table above.
`FUNNEL_EVENTS` keeps the three `alert-card*` names so an old app build's
events still count; they fall to zero on the web at merge and in the apps
with the next release. `ys_alert_card_x` stays in browsers, unread.

### 4. Counting

`intent-ask/<path>-shown` the first time a visit sees that offer,
`intent-ask/<path>-used` the first time a visit taps it (any of its
buttons; on the strip: Watch, Email me, or "or just watch it here"), each
once a visit per path (`onceThisVisit`, sessionStorage), sent with the
platform like every event. Paths: `search-none`, `link-none`,
`strip-empty`, `parts-none`. Counts only. `EVENTS_V` stays 5 (no change to
what an existing event means; `alert-card*` simply stop). The server takes
the names as they are (no allow-list).

`.github/workflows/usage-stats.yml` gains two rows:
- "in-app rating prompts by reason and platform (14d)":
  `review-prompt/alert-car` vs `review-prompt/third-day`, 14 d and 7 d.
- "alert at the moment of intent, per path and platform (14d and 7d)":
  `intent-ask/%`, with the first day seen.

### For the hub

- `backend/src/ops_monitor.js` (yours), if wanted in the daily email, one
  row under the funnel table, web / iOS / Android, each "yesterday / 7 d":
  `Alert offered where the list had none: shown S · used U` with
  S = sum of `intent-ask/%-shown`, U = sum of `intent-ask/%-used`, and a
  line under it: `by path (7 d, all platforms): search box S/U · link S/U ·
  empty list S/U · part search S/U`. SQL (7 d, per platform):
  `SELECT platform, substr(event, 12) k, SUM(n) n FROM events_daily WHERE
  day >= date('now','-6 day') AND event LIKE 'intent-ask/%' GROUP BY
  platform, k`.
- Rating prompts by reason, same table: `Rating prompts: alert-car A ·
  third-day D` (iOS / Android; dash for web) from `review-prompt/<reason>`.
- The "Alert card in the feed" line, wherever it is printed
  (`backend/src/scorecard.js` ALERT_CARD_EVENTS reads it for the weekly
  scorecard), will read 0 from the merge day; drop it or label it "removed
  12-13". Not changed here (only if I must).
- Merge: bump `docs/sw.js`. The apps get this with the next release the
  owner ships (rule 1).

### Tests

Run one at a time in this container, 2026-12-13, docs/data as of the 12-13
scan.

- **New suite, `intent_alert_e2e.mjs`: 51 passed, 0 failed.** It covers
  all four paths, the wording for the apps, Pro and the website, the pure
  matching (`intentMatch`, `pfDonorWatchList`), that the card is gone, and
  rule 6 byte for byte.
- Browser suites from the brief:
  - funnel_events_e2e 172/0. The first run in the batch timed out loading
    the page (`waitForFunction` 120 s, at `open`). It passed alone.
  - free_email_alert_ui_e2e ALL PASS.
  - cars_feed_e2e 136/0. Section 12 now checks that no card appears, at
    three sizes, and that nothing is counted for it.
  - watch_forecast_e2e 32/0, forecast_e2e 70/0, strip_guess_e2e 20/0,
    free_instant_e2e 30/0.
  - recap_ask_e2e, inv_load_e2e: ALL PASS.
  - pf_forecast_e2e 38/0, no_gate_e2e 78/0, falert_forecast_e2e 45/0.
- Also run: car_search_e2e ALL PASS, tab_retap_e2e ALL PASS. tab_retap's
  "same car in place" check no longer needs a card above the car.
- All 39 `backend/test/*_unit.mjs` files exit 0. Two failed on the first
  run because of this change, and each test was updated:
  - `app_card_unit` checked the wiring "after the alert card"; it now
    checks "after the watch strip": 28/0.
  - `pf_guards_unit` builds `pfRunSearch` from extracted functions, and
    `pfNoneAskHtml` was missing. It is now a stub returning the
    own-generation watch: ALL PASS.
- `ui_no_truncation`: new screens `car-search-intent` and
  `parts-intent-donors`, plus `car-search-note`, `car-search` and
  `results`. Six widths, light and dark, 100% and 200% text: 120 checks,
  0 failures. The `feed-alert-card` screen is removed.
- Not run: the full `ui_no_truncation`, `tools/regress.sh`, and the API
  e2e scripts (no Worker file changed).

### Suggestions

1. **A trim with none near, the model near** ("forester xt"): today the box
   says "No car called…". It could offer the model's own suggestion row
   ("Subaru Forester, no XT near right now") so the pick and the strip
   follow. Small change in carSearchRender; not built (no alert gap: the
   model's strip offers the watch once picked).
2. **Search before a zip**: the box says "Enter your zip above". With the
   national names it could offer the same row; the tap already asks the zip
   in the toast (`askZipForWatch`). Not built: the first visit's zip card
   is the focus there and a second ask beside it may compete.
3. **Misspellings**: a one-letter-off match ("camary" → Camry) only among
   national names, shown as "Did you mean". Not built: a guess is a guess;
   worth it only if the box's "No car called" count stays high.
4. Give the counters two weeks (about 128 searches a week) before judging;
   `search-none-used / shown` is the number to watch, against the old card's
   0 of 63.

**Handover (2026-12-13).** Branch `growth/intent-alert-1213`, head 8e52ec1,
pushed, NOT merged (the text above is copied here from the branch). To merge:
review, bump `docs/sw.js`, merge; the website gets it at once, the apps with
the next release the owner ships. Rows for the daily email are under "For the
hub" above (ops_monitor.js is the hub's file). Suggested two-week read: 12-27.

### Merged (hub, 2026-12-14 ~00:20 UTC)

- **Review fix before merge** (commit c33fb07 on the branch): in an empty
  part search, each "other donor model" row now says how sure the fit is,
  as the result rows' tier chips do: "Verified fit", or "Likely fit —
  check the part number" (`.intent-tier`). The specs a search collects for
  engine-family donors are Likely (the list shows those as "Same engine —
  part may differ"), so an unlabelled row read as a confirmed donor (rule 3
  spirit). `intent_alert_e2e` now renders a Verified and a Likely row and
  checks both labels: 52/0.
- **Merged** into main with `docs/sw.js` `jh-v236` → `jh-v237`. The website
  gets it on the Pages deploy; the apps with the next release the owner
  ships (rule 1).
- **Hub rows done** (ops_monitor.js and scorecard.js, commit 1898164):
  - daily email funnel: "None near: offered" / "None near: tapped" per
    platform (every place summed), a note with the 7 days per place
    (search box, link, empty list, part search), and "Rating: after an
    alert" / "Rating: 3rd day of use" (dash on the web);
  - weekly scorecard, item 2: "watch offered where none was near: shown S
    → tapped U (shown/tapped per place)". The alert card's line prints only
    while an older build still counts it, labelled "removed Dec 14".
  - Tests: new `ops_intent_rows_unit` (18 checks), `scorecard_unit`
    extended, all 40 backend unit files exit 0.
- **Tests the hub ran on the branch (around midnight UTC, 12-13/14):** all 39 unit
  files exit 0; `ui_no_truncation` on parts-intent-donors, car-search-intent,
  car-search-note, car-search, empty, part-finder-likely: 144 checks, ALL
  PASS; `funnel_events_e2e` ALL PASS; `intent_alert_e2e` 52/0;
  `cars_feed_e2e` 135/1. The one failure ("New: only cars set out today or
  yesterday", n = 0) failed the same way on main without the branch
  (143/1): no car within 50 mi of the test zip was set out after 12-09
  because Pick-n-Pull's feed has been frozen since 12-10, and the clock had
  passed midnight UTC. The check now counts the data's fresh cars first
  and expects an empty "New" when there are none.
- **On the merged tree:** all 40 backend unit files exit 0; `cars_feed_e2e`
  136/0 (the "New" check printed its note: no fresh car in range);
  `intent_alert_e2e` 52/0.
- Two-week read stays 12-27: `search-none-used / shown` against the old
  card's 0 of 63.

## 2026-12-15 (hub) Gap: no daily-active count

Owner asked about ads (and doubted the "25 a day"). The funnel counts
first visits only; returning web visitors and app opens are not counted, so
nobody can say how many people use YardScout on a day. Traffic sample
(`ops/hub.md` 12-15, `traffic-sample.yml`): ~40 browser addresses an hour at
a busy evening hour, ~70% of all addresses are declared bots. Proposed: one
anonymous "active today" event per device per day (web and apps, no id
kept), a "People active (yesterday / 7 d)" row per platform in the daily
email. Waiting on the owner.

## 2026-12-17 (growth) People active: built on `growth/daily-active` (d6d9cda), not merged

Owner approved the 12-15 proposal on 12-17 (via the hub).
- **App (`docs/app.js`, PEOPLE ACTIVE TODAY, after the first-visit line):**
  `trackActive()` sends one anonymous `active` per device per local
  calendar day, on page/app open, on `visibilitychange` to visible and on
  Capacitor `resume` (an app left open overnight counts on the next
  foreground). Keeps only localStorage `ys_active_day` (last day sent);
  no id, hash or counter, and the day is never sent. Storage that throws:
  memory decides, at most one per page load and day. Reuses the existing
  `localDayStr`, platform tagging and test-device hold. `sw.js` jh-v243.
- **API:** `/v1/events` already takes any well-formed name, so nothing
  needed allow-listing; `active` added to the admin attribution FUNNEL list.
- **Daily email (`ops_monitor.js`):** above the funnel table, text and
  HTML: "People active: yesterday N (web a / iPhone b / Android c), last 7
  days avg M a day". While counting is under 7 days old: "avg M a day over
  the N days counted so far (since <day>, that day only partly)". Before
  any count: "not counted yet". A note under the funnel says what it counts
  (devices, not people: phone + laptop = 2; private browsing and cleared
  data count again). No funnel table row (a 7-day sum of person-days misleads).
- **Scorecard:** one line under "New visitors a day": average a day this
  week by platform, "over N of 7 days (counting started <day>)" when new;
  nothing when no platform reported.
- **Tests:** new `backend/test/active_day_unit.mjs` (50 checks, ALL PASS):
  same day = 1, next day = 1 more, reload = 0, private mode 25 foregrounds
  = 1 with no crash, local day ≠ UTC day, beacon keys unchanged, iOS/Android
  tags, wiring, email line (full week, partial, none), whole daily report
  on SQLite, scorecard line. Whole unit suite: "files exit 0: 41,
  non-zero: 0" (`scorecard_unit` ALL PASS (182), `funnel_counters_unit`
  ALL PASS). `funnel_events_e2e`: exit 0, ALL PASS. One failure on the way,
  fixed before the push: `scorecard_unit` "nothing reported in either week"
  failed because my line added a second "no data" line; it now prints nothing then.
- **Hub to do:** review and merge `growth/daily-active`; deploy the Worker
  (email line) and check the web serves jh-v243. The first email with a
  number is the one after the first full UTC day live. The apps count only
  from the next store release (owner's "ship").
- **Caveats / suggestions:** (1) local-day rule as specified: a device
  active late at night around UTC midnight can land 2 events on one UTC
  day (small overcount); a UTC-day rule would match the server's buckets
  exactly if the hub prefers. (2) It counts devices; the note says so.
  (3) Until the app release, the iPhone/Android figures are 0 by design.

### Merged (hub, 2026-12-17 05:35 UTC)

Reviewed: the load-time call is safe, because localDayStr, track and sendEvent
are hoisted function declarations. The events query in loadUsage picks up
'active' with no allow-list change. Merged as da648a3ba. On the merged tree
the unit suite gave 41 pass, 0 fail, and funnel_events_e2e reported ALL PASS.
Deploy Workers and Pages both succeeded, and the live sw.js serves jh-v243.
The website counts from 12-17. The first full day, 12-18, shows in the
12-19 email. The apps count from the release after 1.13.7 (owner's "ship").

## 2026-12-22 The Pro sheet, one free car a week, trials to paid — branch `growth/pro-sheet-1222`, merged

**Live on the website from 2026-12-22, sw `jh-v246`** (owner saw the pictures and
said "Looks great"). That day splits old from new in every rate below. The apps
get it with the first store release after 1.13.7. Apple's trial report read live
(run 51089030165): 2 started, 1 paid.

Cut from main `3bad6df`, three separate commits. `docs/sw.js` is NOT bumped:
the sheet changes **from sw `jh-v245`**. Hub: write the new number and the
merge day here; that day splits old from new in every rate below.
Before/after screenshots (private page): https://claude.ai/artifact/M6dqnDMXr22GCQCmYUGvjX

**Checked first** (usage-stats run 51061362437, 14 days to 12-22)
- The headline never changed with the trigger: always "Get pinged when the
  car you want lands". Only the watch gates and a tapped car had a line of
  their own; the radius, saved cap and trim filter got "124 cars were set
  out…", which has nothing to do with them.
- Opens: iPhone 58, Android 42, website about 36 (136 minus the apps; its row
  fell under the report's 40-row cut). Checkout taps: iPhone 3, Android 4,
  website about 1 (same way). So about 3 in 4 opens are in the apps, which
  get this sheet only with the next store release (owner's "ship").
- The "8 checkout tries since 12-07: 4 trials, 4 cancels" are apps only.
- Old website sheet at 390 px: 258 words, 1091 px of content in a 619 px window.

**1. The sheet.** `proSheetPitch` (`docs/app.js`) holds every headline, line
and benefit, per gate and platform. Header pill, website: 165 words, 758 px.
- *Trial first* = the line over the headline ("YardScout Pro, free for 7
  days") and the button, set only by the store's answer or the Worker's config
  (`setSheetTrial`). The apps clear it on each open until the store answers.
- *Price* in bold under the button and on the "Everything in Pro" row; renewal
  and how to cancel stay unfolded.
- *The website promises an email, not a push* (the fault listed under "Left").
  The full list adds that the apps push, unlocked with the same email.
- *Website fine print was wrong*: it said the App Store bills a website
  purchase. It now says Stripe, and Manage billing to cancel; the store's
  terms are labelled "Bought in the app:".
- With website checkout live the store is a text link, so there is one button.
- The yard's own price is always "if/where it posts one".
- Counter names unchanged (`paywall/<gate>`, `checkout/<gate>`, outcomes). The
  old plan card's tap event (`plan-selected/pro`) is gone with the card.

**2. One free car a week.** The per-view sample already was this feature, so it
was reworked, not doubled. It moved to another car with every filter (so
filtering opened many cars), nothing at the top of the screen said it was the
free one, and someone who tapped a price on another car could not use it.
- *Which car*: the one the person picks, with "See this car's prices free"
  under the Pro box. The car they care about is the best taste.
- *Reset*: 7 days after the pick. Once ever is too little for someone who
  comes back weekly; daily would cover most trips. Every other car says which
  car is the free one and when the next pick is. Kept in the browser only
  (`jh_free_car`).
- The best car in view keeps the "Free Pro look" badge until the pick; then the
  picked car says "Your free car". Members see none of it.
- Limit: clearing browser data gives a new pick. Accepted; before, a filter did.
- New counter `free-car` (+1 when picked, never which car), named in
  `docs/privacy.html`.
- **Reading the numbers:** some people will take the free car instead of
  tapping a locked price, so `part-value` opens may fall. Judge by checkout
  taps in total as well as per open.

**3. Trials to paid**, scorecard item 5 (top of the daily email), counts only:
- *Website*: our entitlement records (`webTrialOf`): started, paying, still in
  the trial, ended. New field `trialPaidAt`, set on the first paid month, taken
  back if that charge fails; older records use their history note.
- *App Store*: Apple's daily SUBSCRIPTION_EVENT report, last 60 days, never
  before 12-01 (`tools/store_subscribers.py`, the key it already uses). **Not yet
  run against Apple**: event and column names come from Apple's documentation.
  Missing columns show as an error; a differently named event would read as 0,
  so compare the first result with the app's own count (2 iPhone trials: 12-07, 12-12).
- *Google Play* cannot tell us: its report has no trial column. The line gives
  trials started (the app's counter) and says the rest is not in the report.
- Small edits outside growth's usual files: `ops_monitor.js`,
  `backend/site-proxy/src/entitlements.js`, `tools/store_subscribers.py`.

**Tests**
- Unit: 65 files (backend, site-proxy, `tools/`). 64 exit 0. `test_store_ratings.py`
  fails ("apple runs: no store text printed") and fails the same on main.
  `landed_count_unit` and `assistant_pages_unit` first failed for lack of
  `esbuild`; both pass after `npm install` in `backend/`.
- Browser, all pass: pro_sheet_fold 188, trial_sheet 65, free_instant 31,
  funnel_events, alerts_arrival, lkq_yard_search, notable_trims, recap_ask,
  intent_alert, strip_guess, pf_plan. free_email_alert_ui failed once ("check
  your inbox") with two other suites running, then passed twice alone.
- cars_feed 147/1: "a divider where the new ones end" fails the same on main.
- API: `e2e-ops.sh` ALL PASS, `site-proxy/test/e2e.sh` 43/0.
- Extended: `trial_sheet_unit` (every gate's words), `free_instant_e2e`,
  `cars_feed_e2e` (the free car), `scorecard_unit`, `trial_entitlements_unit`,
  `test_store_subscribers.py`.
- `ui_no_truncation`, every screen at 320, 375, 390, 430, 768 and 1280, light
  and dark, 100% and 200% text: 508 checks per width, 0 failures.
- Not run: the Python browser tests (`interchange_e2e.py`, `browser_e2e.py`: no
  Python Playwright here), the other API suites, `tools/regress.sh`.
  `interchange_e2e.py` checks for leaked prices: run it before merging.
- The privacy check refused two shell commands (one writing a new test file, one
  writing these notes). Nothing in them ran; the checks went into the existing
  tests and these notes were written with the Edit tool.

**Hub to do:** review; run `interchange_e2e.py`; bump `docs/sw.js`; deploy Pages,
the API Worker and the site Worker; after the next `store-subscribers` run
(12:41 UTC) check `trials.apple` in its output. Optional: add `free-car` to the
admin FUNNEL list in `attribution.js`.

**Recommendations (owner decides; nothing built)**
- *Price*: leave $8.99. 8 taps in 14 days cannot show a price problem.
- *Yearly plan*: decide once about 20 trials have ended, from the lines above.
- *Project pass*: the better second offer for someone fixing one car, but only
  after the new sheet has two weeks of numbers.
- *Website first month at $1.99*: no; the free trial already does that job.
- *Google Play*: real-time developer notifications (a Play Console setting and
  a small Worker endpoint), if the Android trials-to-paid number is wanted.
- *Store release*: most opens are in the apps, so the sheet cannot be judged
  properly until the owner says "ship".

## 2026-12-24 17:00 UTC (hub) Free email alert: people do not click the confirmation

`usage-stats.yml` now prints this per week (weeks start on Monday):

| Week | 46 | 47 | 48 | 49 | 50 | 51 (to Thu) |
|---|---|---|---|---|---|---|
| Offered | 94 | 61 | 47 | 59 | 153 | 69 |
| Address given | 2 | 1 | 2 | 2 | 10 | 2 |
| Confirmed | 3 | 0 | 2 | 0 | 4 | 1 |

- Last 14 days: 260 offered, 13 addresses, 5 confirmed. 9 alerts are on.
- Changed (live since 15:31 UTC, looked at 16:55): the subject names the car, the inbox preview says "One
  tap turns it on. Nothing is sent until you do.", the page says "Not there? Look in spam." Compare after
  two weeks.
- Suggestion, not built: one reminder to an address that never clicked. It breaks "ONE confirmation email".

## 2026-12-24 18:20 UTC (hub) The forecast line in the free alert's offer, two weeks on

usage-stats 51641148206, 14 days to 12-24, against the 14 days before (reading of 12-10):

| | 14 days to 12-10 | 14 days to 12-24 |
|---|---:|---:|
| Offered | 105 | 263 |
| of these, the line said "near zero" | not counted | 69 (26%) |
| Address given | 3 (2.9%) | 13 (4.9%) |
| Confirmed | 2 | 5 |

- One offer in four was for a car that rarely lands within 50 miles. Those visitors now read it before they sign up.
- Sign-ups per offer look a little higher, but 3 against 13 is a handful: no trend claimed. Since 12-13 a search
  that finds nothing also leads to this offer, so the two halves are not quite alike.
- 5 of 13 confirmed. The new subject line is live since 15:31 UTC on 12-24; compare around 2027-01-07.

## 2026-12-24 17:00 UTC (hub) The Parts tab on the web is hardly used; which parts people pick

- Searches per week, weeks 45 to 51: web 20, 4, 5, 5, 2, 8, 0; iPhone 1, 24, 7, 25, 9, 9, 12; Android 12, 10,
  6, 9, 18, 12, 7. First visits on the web in the same weeks: 100 to 257. The counter works. (Before the commit
  of 11-12, ccb4957a9, it counted differently.)
- So a link can open the Parts tab filled in: `#tab=parts&parts=<make>|<model>|<year>|<part>`, every field may
  be empty; without a year the tab asks "Which year is your Focus?". The `/fits` pages use it ("Find one near
  you"). Counted: `pf-link/asked`, `pf-link/searched`, `pf-link/opened`. Not in the daily mail yet.
- Picked parts, 11-13 to 12-24, all platforms (306): alternator 41, front seats 35, side mirrors 31, headlights
  28, engine assembly 20, automatic transmission 19, starter 19, gauge cluster 19, wheels 17, front bumper 16,
  tail lights 11, front door 10, fender 7, rear door 7, window regulator 6, climate control 6, hood 3, center
  console 2, rear bumper 2.

## 2026-12-24 17:00 UTC (hub) A watch on "Miata (MX-5)" never rang

- The app calls every Miata "Miata (MX-5)", the yards write "MX-5 Miata" (101 cars), and the server compared the
  two as text. One stored alert was affected. Fixed in `backend/src/alerts.js` (`APP_MODEL_NAMES`): the name is
  looked up when comparing, the stored watch is untouched (rule 6). Only new arrivals ring.
- Tests: `e2e-devices.sh`, `e2e-email.sh`. The Subaru name "Impreza STI" is in the same table.
- Suggestion: the daily mail's line "Naming no car right now" should warn when the name has cars under another
  spelling.

## 2026-12-24 20:15 UTC (hub) From first visit to first alert, week by week

First visits → watches made (alerts turned on). Weeks run Monday to Sunday, 51 began on 12-21. Android's visits
include Google's own test phones; alerts can only be turned on in the apps.

| Week | Web | iPhone | Android |
|---|---|---|---|
| 45 | 148 → 3 | 17 → 4 (1) | 40 → 12 (3) |
| 46 | 183 → 8 | 46 → 17 (4) | 71 → 24 (6) |
| 47 | 110 → 4 | 45 → 18 (2) | 20 → 9 (4) |
| 48 | 100 → 4 | 44 → 5 (1) | 50 → 5 (1) |
| 49 | 108 → 3 | 36 → 9 (1) | 30 → 6 (3) |
| 50 | 257 → 15 | 51 → 9 (0) | 32 → 15 (3) |
| 51 (to 12-24) | 123 → 5 | 21 → 9 (2) | 41 → 10 (4) |
| Watches per 100 first visits | 4 | 27 | 28 |

- One person can set several watches, so these are not shares of people. Still: 27 and 28 watches per 100 first visits in the apps,
  4 on the website. **The website is where people are lost.**
- Zips typed on the web fell from 567 (week 43, when the zip was demanded first) to 24 to 73 a week since the list opens
  on a guess. That is the price of showing cars at once; the guess is replaced by 21% (112 of 528 guesses, 14 days to
  12-24). **Baseline for the new first screen** (`ops/design.md`, live 12-24): compare `guess-replaced` with
  `first-view-guess`, and watches per first visit, around 2027-01-07.
- The table comes from `usage-stats.yml`, section "from first visit to first alert, per week and platform".
- Next ideas for the website, by value: an "Open Gmail" button after someone gives an address (8 of 13 never
  confirm); a shorter "How to read this". (Apple's own app banner in Safari stood here too; the site has had it all
  along, `apple-itunes-app` in `docs/index.html`.)

## 2026-12-25 19:00 UTC (hub) Free email alert: the 6-digit code (`jh-v271`, live since 18:57 UTC)

Owner, 12-25: "Yes, add the code". Of the last 13 addresses given, 5 were confirmed, most of those within 1 to 70
minutes. The step that loses people is leaving the page for the mail app and tapping a link that opens another
browser. The confirmation email now carries a code to type on the page the visitor is on. The link stays.

- **The email:** subject "482913 is your Toyota Tacoma alert code" (readable in a phone's notification), the code in
  large digits, then the button for the link. The field asks the phone to offer the code from the mail by itself
  (`autocomplete="one-time-code"`); not tried on a real phone.
- **The page** (`docs/app.js`, "THE CODE FROM THE EMAIL"): one block, `falertWaitHtml`, in the Alerts card, the watch
  toast and the Cars strip. Six digits send themselves; a pasted "482 913" works. A toast that asks for the code does
  not hide by itself.
- **The address is shown in full right after it was typed**, so a slip in it is seen; after a reload it is masked, as
  before. "Wrong address?" (toast, strip) leads to the card, which asks again.
- **A phone that dropped the page** while the mail app was open: the next load asks once more ("One step left for your
  free email alert"), for a day, until its x is tapped (`hush` in `ys_falert`).
- **The link tapped in another tab** of the same browser: this tab follows as soon as it is looked at.
- **Website only.** The apps never show this alert, so nothing waits for a store release.
- **Server** (`backend/src/free_email_alert.js`, migration `0021_free_alert_code.sql`; 0020 stays unused,
  the engine-alerts branch carries 0022 since 2026-12-28): the code is stored only as a keyed hash next to the link's, for at most 7 days. A try is
  counted before it is compared. A wrong, used-up or expired code and an unknown address get the same answer, so it
  never tells who has an alert. The code goes on working after the link was tapped elsewhere (it then says "on").
- **Counted by the server:** `free-alert-code` (first confirmations made with the code) and `free-alert-code-wrong`;
  `free-alert-confirmed` still counts both ways. `usage-stats.yml`, weekly alert table: `by_code`, `wrong_codes`.
- **Compare around 2027-01-07** (before: 5 of 13 confirmed).
- **Privacy page** (dated December 25, 2026): the code, the scrambled copies we keep, the two new tallies.
- **Checked:** 143 server checks (real Worker and D1, stand-in mail sender), 180 page checks, the new screens from 320
  to 1280 px and at 200% text. Live, in a phone browser: the question, a wrong code, "Wrong address?".
- **First real use, 2026-12-26** (usage-stats 51973312326, 16:14 UTC): one address given on the website that day, confirmed
  with the code, no wrong try. So the email arrives and the code works outside our tests. One person says nothing yet
  about the rate.
- **Tests:** `free_email_alert_unit`, `free_email_alert_e2e`, `free_email_alert_client_unit`, `free_email_alert_ui_e2e`
  (case 12; `ONLY=12` runs just that), five screens in `ui_no_truncation`.
- **Next, if it helps:** the same code for the Monday email's confirmation; a hint for mistyped mail domains
  (gmial.com) before the mail goes out.

## 2027-01-01 17:20 UTC (hub) The step after buying Pro: offered three times, tapped by nobody yet

- `usage-stats.yml` has a new line, "after Pro starts" (first run 53171753830): purchases and trials with the gate they came from, the setup
  step shown and tapped, what turning alerts on came to, the `renew-off` answers; per day and platform.
- Since the step is in the apps (1.13.9) it came up three times and nobody tapped it: 12-29 Android "pick the car", 12-30 iPhone "turn alerts
  on", 01-01 Android "Want a push when the next <car> lands?", right after a free trial that started from a locked part price.
- Three times says little about the words, but it shows the hole: the card goes after 30 seconds and does not come back by itself
  (`proSetupAtStart` stops once `ys_pro_setup` is set); after that only the member's own Pro sheet has it. Someone who just unlocked the
  prices looks at the prices first.
- Why it matters: three of the seven on Google Play have switched off renewal, and an alert that arrives is the best reason to stay.
- **Suggested to the owner:** while nothing is set up, show the card again when the app is opened on a later day, at most twice more. On the
  website at once, in the apps with the version after 1.13.10.
- Free trials since December 4, by what opened the Pro screen: locked part price 3, the Pro button at the top 3, a wider radius 1, not known 1
  (Android 6, iPhone 2).
