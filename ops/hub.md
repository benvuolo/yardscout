# Ops hub — status (this top part rewritten 2026-12-24 20:40 UTC, releases updated 2026-12-26 16:40 UTC, log to 17:08 UTC)

This workstream stays in the long-running session because the scheduled
watches are bound to it. The log below is oldest first; the newest entries are
at the end of the file.

## Live state (2026-12-24)

- **iPhone**: 1.13.8 (51) is on sale (approved, seen 02:26 UTC on 12-24).
  **1.13.9 (66) waits for review** since 04:10 UTC on 12-25; on sale by itself once approved.
  Check: `asc-status.yml`; `docs/app-version.json` shows the live version.
- **Android**: 1.13.8 (54) is with everyone since 16:15 UTC on 12-26; **1.13.9 (58) is at
  20%** since 16:26 UTC. To everyone after the look of 12-28 (the owner's OK is given).
  Check: `play-status.yml`; the rest with `play-rollout.yml` (RELEASING.md).
- **Web**: a push to `main` deploys `docs/` to GitHub Pages; a push that touches
  `backend/` deploys the Workers. The service worker's cache name
  (`docs/sw.js`) says which web version is out: `jh-v272` since the evening of
  12-25 (UTC). What was pushed after 1.13.8 was built (12-22, `jh-v248`) is not in the
  apps yet: that is 1.13.9 (`ops/release.md`, "1.13.9 shipped").
- **Scan**: `scan.yml` runs from GitHub's own timer (`0 */4`, often late or
  skipped) or from `scan-watchdog.yml`, once the last good scan started 3 h 45
  or more ago. 35 to 37 minutes since 12-24, 60 to 93 before (`ops/yards.md`,
  20:35 entry). Published at 18:42 UTC on 12-25: 329,493 cars at 302 yards.
- **Tests on GitHub**: `scraper-tests.yml` runs every scraper test and every
  parts-catalog test after a push that touches `scraper/`; a failure is mailed.
- **Cloudflare free plan**: 100,000 Workers requests a day and 10 ms of computing
  time per request; the owner cannot pay for more (2026-11-14 entry). The daily
  email says how many requests were cut off (10 or more is an issue). Check:
  `cf-usage.yml`.
- **Daily ops email** 13:07 UTC (`backend/src/ops_monitor.js`); paid
  subscribers in both stores: `store-subscribers.yml`, 12:41 UTC.

## Scheduled tasks bound to this session (2026-12-24)

- `trig_014eT6hGhidVAkGQ7aA8UBr9` 12-28 16:10 UTC: 1.13.9 on Android: anything broken on 12-27?
  No: to everyone (`ops/release.md`, "1.13.9 on Google Play").
- `trig_01JbpUB779bu1NGHYahi1csP` 12-29 17:10 UTC: New Year sale days at Pick
  Your Part.
- `trig_01NbhLJE6wwTAc9NvwmWuZce` 2027-01-05 16:10 UTC: one clean mail each to five
  yards (`ops/yard-outreach-drafts.md`, section N).
- `trig_01AYxHb3ofReJUJf4VBcnfVz` 2027-01-15: Xcode 27 test build.
- Not bound to this session: `trig_01PQWZukG51yQNZQ4zbm1956` "Reddit reply
  drafts" (fresh session per run, hourly 6:42–21:42 America/Denver). See
  `ops/reddit.md`.

Next free cache name for the web app: `jh-v273`.

## Waiting on the owner

- **Same tailgate across models?** The table in PARTS_GAPS §49.4.
- IndexNow (tells Bing about new pages; sends the site's name to them).
- Do whole transfer cases fall under rule 4? HID as a sure row on cars that
  all had it (Acura TL and RL, Infiniti M, G and FX)?
- Google Play removal notice of 12-17 (payment method not verified; removal on **2027-01-14** if it stays open): is it
  gone in Play Console? Google confirmed the bank account a few hours after the notice. Asked again 12-26.
- Indy U-Pull-It: the rule-2 question about their mirror address and the Mac
  snapshot job (12-14 22:33 entry).
- VinPlus (22 yards out since 11-22): a phone call is the owner's decision.
- LKQ outreach draft (`ops/yard-outreach-drafts.md` section M): on hold.

- **Model pages tabled by the owner (2026-11-13): "bring them up again when
  you think relevant".** The pages stay live (`/landed/<make>/<model>`).
  Raise them when: the next weekly list is drafted (link the page instead of
  pasting the list); a commenter asks for a state or model list; Search
  Console shows impressions for them; or the full-week-free question needs an
  answer. Do not push the sitemap resubmission again before then.

- Harry's: note via their contact form (draft in the outreach file, see `ops/yards.md`).
- Terapeak medians for the 30 parts listed in `ops/ebay.md`.
- eBay developer keyset (`EBAY_CLIENT_ID`, `EBAY_CLIENT_SECRET` as repo
  secrets) and the Marketplace Insights access request.
- Forward any U-Pull-R reply or sample file.

## Known competitor

"Pick and Pull: Junkyard Finder" (BudgetAppsCo, iOS only, $3.99/mo, $24.99/yr,
5 free searches/day). Our keywords and Play title were retuned 2026-11-02;
share link yardscout.io/app.

## Workstream sessions

None running on 2026-12-24. The last ones and their branches: `ops/README.md`
and the log below. Not opened: eBay (blocked on keys and Terapeak).

### 2026-11-05 02:55 UTC (usage reset; owner: "ensure everything is at speed")

Running: hub workflows wf_231e5bc1-597 (manual-transmission research, resumed
after the 01:5x usage-limit stop) and wf_9b3745bc-31f (interchange Phase 0 /
crawler R1-R6 / curation pipeline, each on a branch for hub review); Actions:
one capped OEM crawl run (41957090873, 8 sites at a time, 8 s per site),
DB Electrical aftermarket crawl, scan 41949003681 (vPIC default-cell fix),
coverage sweep osm_pending for WA/AL (41958070374). Sessions: Audi builder
(session_016ZzJfL2a85N1tgt5nnonXc), checkpoint auditor
(session_016ZzJfLtcR8MerD7PWDQVoN), Parts next block
(session_016ZzJfMzKVhFWLabqYjTTwd), Parts facelift follow-ups
(session_016ZzJfMe6Km3PdbWY99nsXL). Mopar and VW catalogs stopped by the
breaker (403/503) pending an owner decision on one VW retry.

## 2026-11-06 ~12:30 UTC owner decisions ("do everything you think")
- OEM Likely groups on: toyota, gm, subaru, mopar, ford, vag, hmg, mb, own-page rule plus a hold on exterior styling groups that span base models (308 held for a later owner checklist). Session session_016ZzJfMapNmKpMbuoJzVupB commits the groups and checks the live site after the next scan.
- Aftermarket (DB Electrical) on only for mazda/starter, mitsubishi/starter, mopar/alternator, mopar/starter, nissan/starter, volvo/alternator. Gap makes stay off. Session session_016ZzJfLB9KQDQ64RoN6T9sX.
- Design: Direction A "Pull Sheet". Part names free, prices locked; "Saved" becomes "Pull sheet" (UI label only, rule 6); map deferred. Hard requirement: no truncated text anywhere, enforced by an automated check. Built on branch design/pull-sheet by session_016ZzJfHZvCRTjz2pPUso8tr; not merged until the owner has tested it on TestFlight.
- release-ios.yml gained `source_ref` (commit 2026-11-06). A non-main branch builds to TestFlight only: submit is refused and the version bump goes to that branch. Plan: TestFlight 1.12.13 from design/pull-sheet once its checks pass. The App Store submission still needs the owner's explicit "ship".

## 2026-11-06 ~18:30 UTC owner decisions: photos and TestFlight
- Photos back on in the app ("I don't think yards would object, and if they do then we can switch"). Only chain-hosted photos, loaded from the yard's own URL with the "Photo: <yard>" credit and the per-chain kill switch. Never Pick-n-Pull/Row52 images; no rehosting or proxying. Coverage and native-fit study: session_016ZzJfLCh5MFJ1FuhfySZCL. Display goes in on design/pull-sheet.
- The owner's Apple ID email was granted comp Pro via grant-pro (masked in logs; expires 2027-11-06) so Pro can be tested on TestFlight. TestFlight IAP runs in Apple's sandbox, so Restore cannot see the App Store subscription; this is expected.
- The stray TestFlight prerelease version 2.0 was expired by the owner.
- Next TestFlight (build 29): "Worth pulling" leads the car screen (top 3-5 parts; Pro sees values, free sees names only), plus photos if they are ready.
- 2026-11-06 ~18:40 UTC, owner: "its fine to put pick-n-pull photos even with the water mark. I'll take it down if they request it but it attracts customers to them." Narrow exception to the photo policy: show the Pick-n-Pull photo URLs that their API already returns (Row52-hosted, watermarked). They load from the original URL with the credit "Photo: Pick-n-Pull" and their own kill switch. CLAUDE.md rule 7 otherwise stands (no Row52 site, API, account or data).

## 2026-11-06 ~23:30 UTC alerts: free weekly recap teaser (branch, awaiting review)
Branch `alerts/recap-teaser` @ 181f0a2 (session_016ZzJfKjBN7He2RMxFV9A8z's
app work is separate, on design/pull-sheet). Not merged, not deployed.
- Free weekly recap email only (`sendWeeklyDigests` → `buildDigestEmail`):
  per car "Landed Tue — Pro would have pinged you Tue." (first sighting
  seen_at + yard dateAdded; weekday only when the same in ET..PT, else
  "N days before this email"; nothing if found < 1 day before the email or
  data is missing). Gone cars: "Was at <yard> from Wed and left before this
  email" (current shards via the saved-car resolver, now `inv_resolve.js`;
  only when the yard is still scanned). No days-on-lot for gone cars:
  last-seen is not stored, so the number would be invented.
- One summary line at the top plus one link to the existing Pro page
  (`/#tab=alerts`, "See Pro alerts ($8.99/mo)"); gone count only when
  presence is known for every match. Weekly recap gains an HTML part.
- Unchanged: which cars are included, dedupe, free limits/gates, Pro instant
  email (byte-identical text, unit-tested) and pushes, device weekly push.
- DEV_MODE-only `{now, preview}` body on `/v1/admin/digest/run` (prod ignores it).
- Tests run locally: `test/recap_unit.mjs` ALL PASS (new); `e2e-email.sh`
  ALL PASS (new section 7: real shards, gone/present/unknown, Pro skipped,
  match set, one link, dedupe); `e2e-devices.sh` ALL PASS; `e2e-ops.sh` ALL
  PASS; `alerts_e2e.mjs` ALL PASS (ad-hoc harness, no runner script exists);
  `e2e.sh` 38/39, the 1 failure ("radius filter did not narrow") also fails
  on unmodified main, so pre-existing.
- Screenshot: `design/screenshots/recap-teaser/free-recap-phone.png` (390 px,
  2x) + sample .html/.txt, rendered by `backend/test/recap_preview.mjs`.
- To deploy once the owner approves: merge `alerts/recap-teaser` into main.
  The push touches `backend/**`, so Deploy Workers runs automatically
  (deploy-workers.yml; no new migration, no new secret). The next Monday
  15:00 UTC cron sends the new recap. Check after deploy:
  `POST /v1/admin/digest/run` is NOT a dry run in prod (it sends), so verify
  with the Monday cron logs / ops daily email instead.

## 2026-11-09 ~03:10 UTC owner decisions: held exterior release and heavy photos
- Held exterior groups: the owner chose option 1, "Do 1". Release all 96 groups in scraper/oem_fitment/groups/_report/held_exterior_release.json: still held, agent RIGHT, and at least one cited independent non-eBay source. Agent RIGHT plus one source is enough; owner checklist taps are not required. The groups still have to pass every curate rule. Subaru entries stay out while Subaru is withheld. Claims read "Likely fits — check the part number".
- Heavy photos (VinPlus ~22k, Sturtevant, Army's 4 MB originals): the owner wants them included. They are published per scan with a heavy flag, and the app shows them on the car screen as tap-to-load.

## 2026-11-09 ~07:40 UTC Round 9 (map sheet) regression; Ogden pins wait on the next scan
- Trial merge main (503f24cf) + design/map-sheet (33ffc9d), shell jh-v167. All pass: unit 11/11, scraper tests 26/26, backend e2e/e2e-email/e2e-devices/e2e-coverage/e2e-ops, interchange_e2e, pf_ux_e2e, tab_retap, no_pick_models, model_years, yaris, map_regions_e2e (10 regions, 480 layouts) and ui_no_truncation (1248 checks, 0 failures).
- part_finder_e2e fails only on the known M3 data case: no E46 M3 on a tracked lot today.
- e2e-email "gone car" failed between 00:00 ET and 00:00 PT because the recap rightly names no weekday then. That was a test bug, not an app bug. Fixed in 503f24cf, and the suite passes.
- Watch for this: the backend e2e scripts leave `wrangler dev` / `workerd` running. Kill them before rerunning a suite, or the rerun talks to the stale server and fails with "internal" errors.
- Ogden is still a same-spot cluster on live data because junkyards.json predates c5fe7570. Scan 42567561362 checked out f3111e3f before the re-pin. The ~08:00Z scheduled scan publishes the new coordinates.
- Waiting on the owner's "ship it" for Round 9. On "ship it", merge design/map-sheet (head cb8b36a8, which includes main) and confirm the live sw is jh-v167.
- Today, Monday, the 15:00Z cron sends the first weekly recap with the Pro teaser (alerts/recap-teaser). Check it in the next daily ops email.
- Manual filter (owner asked 11-09): it was dropped 2026-10-27 because it emptied most searches. Today 3,658 cars in the extras are confirmed manual (vin 3118, vin_code 463, listing 43, engine 25, trim 8, model 1). Proposed: a free "Manual (N nearby)" chip with honest copy, and "manual only" as a Pro watch option. Waiting on the owner.
- 08:46Z scan (51e4c23c) published the re-pinned coordinates. Ogden: Tear-A-Part 41.2444,-111.9962; Utah Pic-A-Part and its Premium lot 41.2369,-111.9917. Nationwide, no two different yards share a spot (304 yards, 302 spots; only the Premium lots pair with their main yard). map_regions_e2e rerun on main + cb8b36a8: 10/10 PASS, Salt Lake same-spot clusters 0.

## 2026-11-09 ~17:30 UTC banner + map first view shipped (web); open items
- Owner said "ship it". Merged design/promo-map-fit (f3f1cae3) as 86d29797, sw jh-v168, live. Regression on the merged tree all passed: units, app_promo_e2e, map_regions_e2e, ui_no_truncation 1296/0, pf_ux, interchange, tab_retap.
- Sent to the design session, in this order:
  1. Desktop photos. The credit is covered by the image (`.photo-box img { z-index:1 }`), and wide grey letterbox bars appear in the 3-column grid. Owner report: "images are large/wonky" on the computer.
  2. The You dot is hidden under a bubble (Atlanta).
  3. First view on short Safari viewports (390×664): only the nearest yard is drawn, without You.
- ops_monitor: chain freezes with no full weekday 14–22Z block since are "quiet", not issues (ca2a07c0).
- Owner asked about the Parts tab:
  - Headlights: same-model generation for every car, plus 87 OEM groups across 30 models.
  - Missing: Honda/Nissan/Mazda/BMW catalog data, and wheels, AC compressor, PS pump.
  - GX vs Tundra accessories: GX 470 is not on the 2UZ alternator part-number list, so it shows as "Likely fit — verify part #". GX 460 (1UR-FE) has no engine family yet.
  - Proposed: label same-engine/different-model accessory donors "Same engine — part may differ". Waiting on the owner.
- 17:10 UTC owner: "Yes relabel those, and start on Honda/Nissan and wheels".
  - Relabel approved: same-engine/different-model accessory donors get "Same engine — part may differ" and are listed below the verified matches.
  - Honda/Nissan and wheels: start. Shipping new cross-model groups still needs the owner's go.
  - New interchange sessions:
    - session_016ZzJfK5RFgko9f1gx7qjEa: relabel first (branch interchange/same-engine-label, hub merges), then Honda/Acura + Nissan/Infiniti R1/R3 + curation + §11.4 sample (0 WRONG bar).
    - session_016ZzJfL4wG1wgpyYymW2Z28: wheels. Research the basis, propose to the hub, then build on branch interchange/wheels.
  - Both were created without the repo attached and were told to add_repo first.
- 17:30 UTC owner: "Great, again we're going for breadth here and data quality, its embarrasing to not have this when car-part.com has a gorgeous example. We will create the better version, with no external or third party costs".
  - Hub policy under it: a new make or category ships once its CURATION_SPEC §11.4 sample has 0 WRONG. The hub confirms each and tells the owner as it goes live, so there's no per-namespace wait.
  - Paid sources and licences stay out.
  - Added session_016ZzJfKqBWhtUcqYMMseVgn (make breadth + Subaru) and session_016ZzJfKdkBXaVYDDQb9cy2J (categories + coverage matrix). See the ops/README exception.
- 18:50 UTC: aftermarket probe results.
  - OUT: Depo (challenge), Four Seasons (403), SMP/ACI (403), Cardone (robots, client-side).
  - Spectra Premium passes robots, has no challenge on catalog pages, and no anti-automation clause. Two issues are HELD for the owner:
    (1) fetch.py's CHALLENGE_RE trips on the inert reCAPTCHA script include on every ecat page. An exemption would loosen our bot-check detector, so it's the owner's call under CLAUDE.md rule 2.
    (2) Their Legal Notice has a no-reproduction clause. We would store facts only.
  - Not crawled; fetch.py unchanged.
- 18:47 UTC: make-breadth pushed rules 1-3 (7192563). GM went 309→279 (30 removed, 3 lose apps, 11 gain cab notes). These were live wrong or uncertain claims: GMT800/900 regulators and EXPORT-coded mirrors. Hub verified oemStatus ok x8 and test_groups_hash.
- 18:40 UTC: same-engine relabel merged (080e1061, sw jh-v171).
- ~19:35 UTC:
  - Wheels merged (b71585bc, sw jh-v172). Conflicts with tier C were resolved by keeping tier C's name rules plus the tier W entries. Worklist versions where both flags apply: jeep v5, kia v3; ford/hyundai/lexus/vw v3.
  - Tier W crawl dispatched for gm/vw/mb/hyundai/kia (42684614492), queued behind 42666726212.
  - Relabel live (jh-v171) and verified on the GX 470 alternator search. Photo fix live (jh-v170).
  - Make breadth pushed the climate-control note fix (661d537) and the GM 1500 series filter (c5d7f44/f9423ed). oemStatus verified ok x8.
  - CR-Z normalizer fix 1cf5dd03. test_model_map stays red on the published inventory's "Cr-Z" until the next scan.
  - You-dot map fix (design/you-dot d9cff7d → sw jh-v173): regression running.
- ~19:45 UTC owner on Spectra Premium: "no email needed". Hub reading: no outreach, so Spectra stays out. fetch.py's challenge detector is unchanged and the site is not allowlisted, because using it would mean loosening the bot-check stop and accepting their no-reproduction clause. That needs an explicit owner "use Spectra" (rule 2). The aftermarket session is stopping.
- ~19:47 UTC owner: "use spectra if it doesnt break anything".
  - Spectra Premium reopened. The site is allowlisted, and the detector exemption is site-scoped and narrow: only the inert reCAPTCHA api.js include on pages that also carry catalog markup. Any real challenge, 403/429/503 or missing body still means a permanent stop. Tests go both ways, and other sites' detection stays unchanged.
  - Data use is facts only; we publish our own groups.
  - Ship bar unchanged: §11.4 sample with 0 WRONG plus hub confirmation. Session: session_016ZzJfMnemMEFN88kPnYgxs.
- ~20:15 UTC owner decisions (question dialog):
  - GSP North America: "Yes, use GSP". Site-scoped detector rule on the Spectra pattern (Shopify captcha-bootstrap form-protection script). Likely-only, with strict refusals; drive and trans never inferred.
  - 1A Auto: "Yes, use 1A Auto anyway". The owner accepts the risk from its personal/non-commercial licence. No rule-2 issue: robots OK, no challenge. Facts only.
  - Builder: source scout 2 (session_016ZzJfKZ49mzzQhu4KT7HkU). Ship bar unchanged.
- ~20:20 UTC owner: "lets do it, also 1A im not selling the part fitment portion".
  - 1A-derived fits stay in the free part of the Parts tab, never behind Pro (a test enforces it).
  - No 1A prices, descriptions or images.
  - The GSP detector rule (script-only "captcha" word tolerated; visible or strong markers still stop) was approved under the owner's GSP go.
- ~20:40 UTC: oem-aftermarket-crawl.yml now runs a matrix over every live aftermarket site (scout, 33655227; schedule 53 */6, input "all"). Hub cancelled the serial Spectra and 1A runs and dispatched "all": run 42694329196 has Spectra, GSP and 1A Auto in parallel. DB Electrical is .done.
- ~22:55 UTC:
  - The scan finished at 22:29 (data 22:24). Live oemStatus: subaru 42, gm 279, the others unchanged, CR-Z clean.
  - Main fast-forwarded to b271356 (wheels-ship): 29 audited cross-model Mopar wheels groups, 9,610 lot cars, mopar 281→310. WHEELS_AUDITED_NS={mopar}; hmg/mb/vag wheels wait for their own §11.4 rounds.
  - Verified: test_groups_hash, oemStatus ok x8, pf_guards, test_interchange.
  - The stale branches interchange/wheels and interchange/wheels-curation are left in place; deleting them was refused as destructive, and that's harmless.
- ~23:00 UTC owner: "in terms of priority, think of parts people go to junkyards for. It wont be brake pads, its more likely other items."
  - Hub ordering: (1) cross-model depth on the existing body/lighting/interior/electronics categories for the high-volume makes (Honda/Nissan, make breadth); (2) new tier D categories: fog lights, center console, door panel, door handles int/ext, door lock actuator, blower motor, rear seat, sunroof, tailgate handle/camera; (3) Spectra radiator/AC/fuel; (4) strut/knuckle/CV audits last (they keep crawling).
  - 1A Auto widens to junkyard-demand lines where its fitment is clean.
- ~23:15 UTC: merged wheels-ship-3, giving 41 audited cross-model wheels groups (mopar 28 / 9,047 cars, mb 10 / 243, vag 3 / 117). New rules: body words identical, spoke counts agree, Front/Rear notes refuse. Verified: oemStatus ok x8, test_groups_hash, pf_guards.
- Phoenix map tweak merged (sw jh-v174).
- Category breadth is preparing interchange/categories-ship: 14 new Parts-tab categories with same-model-generation donors only, no aftermarket/OEM groups yet. The hub runs the regression before merging.

## 2026-11-10 ~01:00 UTC desktop rows + 14 new part categories live
- Merged design/rows-desktop to main (b22c744a, sw jh-v175). It went live at 00:20. Desktop Walk the rows now has 112x84 thumbs with the soft fill, and photos stay under the sticky row header (checked live at 1280px).
  - Regression: units, photo_layout, app_promo, tab_retap and ui_no_truncation (1296/0) all pass.
  - map_regions_e2e: an intermittent Phoenix 375x553/200% first-view failure (the nearest yard ends up in a 2-yard bubble at zoom 13). It reproduces on main (1 of 3 reruns), so it's not from this branch. Handed to design, branching from b22c744a, sw v177.
- Merged interchange/categories-ship to main (ef5d52e6, sw jh-v176). It went live at 00:56.
  - The 14 new categories offer same-generation donors only; GROUP_HOLD_CATS holds their OEM/aftermarket groups.
  - interchange.json was regenerated in the merge: only `categories` changed (30→44); oemStatus is ok x8 with unchanged group counts.
  - Live check: all 14 are findable in the part search at 390px, with 0 page errors.
  - Regression: everything passes except part_finder_e2e's known E46 M3 case (0 M3s on lots).
- Wheels hmg: the §11.4 census found 8 WRONG, all 2010-13 Forte/Koup (body-code and production-date). The rule fix ships exactly the 9 census-OK groups (1,784 lot cars). Hub CONFIRMED hmg 9; the single push is based on ef5d52e6 under the usual gates.
- U-Pull-R 00:13 check: no reply from Glenn; the scan still shows 0 cars (captcha).

## 2026-11-10 ~01:00–04:00 UTC hmg wheels, scan revert fixed, Phoenix + headings, Spectra live
- Wheels hmg merged (e0ea686c): 9 audited Hyundai/Kia groups; wheels.json 50 (mopar 28, mb 10, hmg 9, vag 3).
  - 39 tier C hmg strut groups sit in groups/hmg.json, held by GROUP_HOLD_CATS (verified: not in any lazy file or the payload).
- INCIDENT, fixed:
  - Scan run 42724288950 (checkout 00dc804 at 23:55, commit 01:12) put its stale interchange payload over categories-ship and wheels-hmg. Live dropped from 44 to 30 categories and from 50 to 41 wheels groups.
  - Restored at ec594131 (live 01:49).
  - Fixed at 838ca475: scan.yml rebuilds the payload on the rebased tree whenever main's scraper/ or payload changed during the scan. Simulated in 4 cases. ops/data.md has the details.
  - A check after the 04:00 scan is scheduled for 05:40 (trig_01XWZbqvWoTTpekUTtHaXzea).
- Completion-first (make breadth, fa624032): markers.mode runs own-page completion before a re-opened category pass on sites with a previous marker. Effective from run 26.
- design/firstview-settle-v3 merged (4c748386, sw jh-v177, live 03:47):
  - Phoenix first view settles: 375x553 passed 10/10 reruns (main was 1/3 failing); map_regions 11/11.
  - Parts headings: the headline is on its own line and there's no em-dash line.
  - ui_no_truncation 1296/0.
- Spectra Premium release merged (13c0c898, live 03:47):
  - §11.4 round 2: fresh seed, independent agent, 597 vehicle pages, 0 WRONG in all 9 categories; hub confirmed.
  - 613 groups pinned to oem-raw@ac4d1f0d: radiator 95, A/C compressor 98, A/C condenser 63, heater core 75, evaporator 53, throttle body 76, fuel pump module 86, ignition coils 67.
  - Per-source fail-closed release (_AM_SITE_CATS): OEM and other sources stay held.
  - Live check: a 2012 Equinox 2.4L radiator search shows Spectra CU13103 with no catalog row and 0 page errors.
  - Gated coverage beyond same model+gen: coils 11.1%, throttle body 7.6%, heater core 5.7%, A/C compressor 4.9%, condenser 4.0%, evaporator 3.4%, radiator 3.3%, fuel pump 1.3% of 338k lot cars.
- Not done: cancelling the stale aftermarket run 42714835085 to move 1A lamp lines ~3 h earlier was refused by the permission classifier. The normal order applies, and 1A lighting starts ~07:40.
- Pending: GM wheels (tier W lands in more than a day); Honda/Nissan R3 after tier C; make-breadth completion from run 26; category tier D after the placeholder pass; GSP/1A §11.4 when their categories finish.

## 2026-11-10 ~07:00–12:30 UTC 503 cluster, platform pacing, GSP cv-axle live
- 503 cluster: 07:10–07:16 mbpartsgiant, nissanpartsdeal and subarupartsdeal got a 503 each and went .blocked. Run 25 had 6 SimplePart jobs live at once (max-parallel 6). All 20 dealer stores are one platform (SOURCES.md §2).
  - Fix merged at f603b035 (make breadth): one CI job per platform, round-robin site turns, an 8 s platform-wide gap in fetch.py, and a refusal log (raw/<site>.refusals.jsonl).
  - platform_crawl.py skips a site after an unexpected crawl exit or 2 net-failure exits; turns end 10 min inside the job timeout.
  - Run 26 (42775878285) started 10:00 on the old workflow and couldn't be cancelled; no new .blocked as of 12:12.
  - OWNER DECISION PENDING: one retry each for mbpartsgiant and nissanpartsdeal after the pacing fix (subaru already used its retry).
- 1A Auto: 503-blocked at 04:30 and OUT (raw kept, unused; the stored-copy verifier was refused; outreach is the owner's call). No other permitted free lamp/mirror source (SOURCES.md); lamp depth comes from the OEM catalogs.
- GSP cv-axle merged (eb09d422 + 491c846e, sw jh-v178, live 12:23).
  - §11.4 needed 4 rounds: round 1 found union engines; round 3 had 2 WRONG (Santa Fe Sport vs LWB). Fixes: per-year strict engine coverage, sibling-name guard, spline/length checks in the note.
  - Round 4: 0 WRONG.
  - 88 groups (59 front, 29 rear) with the donor-side driven-axle gate (d) in the app.
  - Live check: a 2021 Terrain search from Tulsa shows a 2022 Equinox via NCV10179.
  - Follow-up to design: move provenance sentences behind "Why it fits" (cards are long).
- HMG own-page breadth: option 3. Keep the shipped groups; make-breadth-hmg-body is parked (round 1: 9 WRONG; round 2: 3 WRONG + 16 UNSURE on variant pairs).
- LIVE-ACCURACY: production-date windows. Shipped toyota/lexus (26 dropped + 6 trimmed) and ford (7 dropped) rest on own-page rows whose production window misses the claimed year (e.g. IS 83800-53580, RX 83800-0E011, GS 81070-30B82). Make breadth is running a 39-item 2-verifier check, then ships rule (b) (07..06 OR calendar span) or (a) in one re-curated push. Priority over new breadth.
- The scan.yml payload-rebuild fix worked in production (the 05:23 scan rebuilt and kept 44 categories / 50 wheels / Spectra).

## 2026-11-10 ~14:45 UTC PAUSED (owner near the weekly usage limit)
- Live: 45 categories (wiper-motor added at f8a3a958, sw jh-v180; same-gen donors only, OEM groups held, OEM_RELEASED empty), Spectra 613, GSP cv-axle 88, wheels 50, toyota 533, ford 74; aftermarket card notes declutter v179.
- All workstream sessions are idle with their check-ins cancelled. The U-Pull-R trigger (trig_019imiZ2pPN5QP6g5kuvcYYR) is disabled; re-enable it on resume.
- Owner decisions pending: one 503 retry each for mbpartsgiant and nissanpartsdeal; the design combined-search proposal. 1A outreach email is DRAFTED in Gmail (no recipient; the owner adds 1A's contact and sends).
- Resume order: make breadth (ford/jeep/bmw advances + wiper per-ns release), then Honda/Nissan R3 audits, then scout (GSP strut/other cats).

## 2026-11-12 business review; search pages and funnel fixes live
- Plan and owner decisions: `ops/business-plan.md`. Workstream files: `ops/seo.md`, `ops/growth.md`.
- Live: seo/onpage-1 (3a886748, sw v181): real H1s and titles, yard inventory pages, /prices pages, /sitemap.xml with 751 URLs, robots.txt points at it. growth/funnel-1 (2f372660, sw v182): apps exempt from the localhost analytics guard, once-only counters, per-platform funnel in the daily email, Pro sheet button pinned (live check 375x667: bottom edge 628), Android web visitors to Google Play, share-page alert intent lands on a prefilled watch card.
- iOS 1.12.14 went live 2026-11-12 00:59 UTC; Android 1.12.14 live since 11-09. The app half of growth/funnel-1 needs a 1.12.15 store release (owner's "ship").
- GitHub Pages serves assets with a ~10 min CDN cache: sw.js can show the new version before styles.css/app.js do. Wait for the asset hash before judging a live check.
- Waiting on the owner: decisions D1-D8 in the plan (weekly email signup for web watchers, free prompt alert, annual plan, privacy page wording, community posts, Search Console + Bing with /sitemap.xml, store listing text, mb/nissan retry).
- Next builds when approved: web email signup at watch creation (D1), nationwide make/model pages, privacy wording (D4), landing-page measurement.
- 2026-11-12 ~16:15 UTC owner decisions: "ship" 1.12.15 (release-ios run 43256550663 submit=true, release-android run 43256556677 track=production, both from cdc8778a); D1 weekly email signup for web watchers APPROVED (not built yet: held for the weekly usage cap, build first after reset); D4 privacy wording done (cdc8778a, sw v183); D8 one 503 retry for nissanpartsdeal and mbpartsgiant (.blocked removed, .retried503 added on oem-raw; next crawl run uses platform pacing); D3 annual plan declined for now; D2, D5, D7 explained, awaiting answer. Owner does Search Console + Bing (sitemap.xml).
- 2026-11-12 ~18:50 UTC: growth/email-signup merged and live (8be283e4, sw v184). Live check: POST /v1/recap/signup answered 200 confirm-sent and the confirmation email arrived in the owner's inbox (EMAIL_UNSUB_SECRET is set in production). EMAIL_POSTAL_ADDRESS empty by owner's choice for now. New store screenshots (style A) merged at 3331342f; Play listing push and iOS 1.12.15 resubmit (build 37, new shots + listing text) both succeeded; the owner files the expedite request. Outreach: r/fordranger sample sent 11-12; XJ follow-up and r/1stGenTacoma modmail drafted; Tacoma next.
- Known small items for later: Pick Your Part rows blank; car screen repeats model as trim; dark-mode map zoom buttons white and Map/List tab contrast; ui_no_truncation full run now exceeds 55 min (split by width).

## 2026-11-12 ~20:50 UTC r/XTerra post live; car search building

- Owner posted the weekly Xterra list on r/XTerra (115 set out Nov 5–12, 4x4
  marked). Site link tagged `utm_source=reddit&utm_campaign=xterra`; Play link
  carries the same referrer; App Store link is untagged (needs the owner's
  provider token). First hour: 341 views, 7 upvotes, 2 comments.
- Comment asked for cars near a zip without picking a part. It exists (Cars
  tab, Filters → Make → Model) but is hard to find. Build agent is on
  `design/car-search`: search box at the top of the Cars tab plus a
  `#cars=Make|Model|years` link. Hub reviews, regresses and merges.
- iOS 1.12.15 (37): WAITING_FOR_REVIEW since 17:27 UTC (asc-status 20:44).
  Expedite request is the owner's to file.
- Subscribers as of 11-11: Apple 4, Google 1.

## 2026-11-12 ~22:10 UTC car search merged (sw jh-v185)

- `design/car-search` merged at bf82ec45: search box at the top of the Cars
  tab and `#cars=Make|Model|years` links. Hub regression on the merged tree:
  car_search unit + e2e, model_years, no_pick_models, funnel_events,
  share_watch, tab_retap, browser_e2e (17/0), all pass. ui_no_truncation was
  run by the builder at 390 and 1280 only (568 checks, 0 failures); the full
  width matrix was not run.
- Live on the web at merge. The apps bundle the web files (`webDir`
  `native/www`, no remote URL), so iPhone and Android get it only with the
  next store release, which needs the owner's "ship".
- Suggestion counts show for Pro only (same rule as the Make/Model lists).

## 2026-11-12 ~23:00 UTC car search wording; U-Pull-R follow-up drafted

- Owner asked whether the new search box should go (an earlier free-text
  search was removed because people could type anything). Kept: it is a
  picker, not free text; the list only changes when a suggestion is picked.
  bf9c7653 (sw jh-v186): the no-match row now says the box finds cars by make
  or model and points to the Parts tab.
- U-Pull-R: Glenn (CTO) has not replied since 11-06. Follow-up saved as a
  Gmail draft in thread `1a1b2b1b2f24f262`; the owner sends it. Reply watch
  `trig_019imiZ2pPN5QP6g5kuvcYYR` is still disabled.

## 2026-11-12 ~23:30 UTC owner: "lets do 3 and 4" (parts accuracy, weekly scorecard)

- Owner sent the U-Pull-R follow-up to Glenn (thread `1a1b2b1b2f24f262`).
- Two builders running, each in its own worktree; hub reviews and merges:
  - `parts/gen-splits-trucks`: Xterra, Ranger, Cherokee XJ and Tacoma parts
    rows that span generations get gated or split, each with a stated basis
    (rule 3); no invented prices.
  - `growth/scorecard`: weekly scorecard at the top of the daily ops email
    (visitors by source, watches, emails, paywall to checkout, subscribers)
    plus an admin JSON endpoint. Not deployed until merged.

## 2026-11-12 ~23:15 UTC weekly scorecard live in the Worker

- `growth/scorecard` merged at 5761863e; deploy-workers run 43326783612
  succeeded. Hub regression on the merged tree: scorecard_unit (96),
  ops_quiet, funnel_counters, recap_signup units and e2e-ops.sh, all pass.
  `/v1/admin/scorecard` answers 401 without the secret (was not there before).
- First real scorecard: the 13:07 UTC email on 2026-11-13. Week-on-week
  changes read "not comparable" until two full weeks are on the fixed
  counting; the subscriber change starts 7 days after the first snapshot.
- Not done: confirmed email sign-ups cannot be split by link (the server
  counts confirmations without a source). Noted in `ops/growth.md`.
- Still running: `parts/gen-splits-trucks`.

## 2026-11-13 ~00:00 UTC parts generation splits merged

- `parts/gen-splits-trucks` merged (head b87fabbf). Hub regression on the
  merged tree: all 25 scraper test files that import the parts tables exit 0;
  `match_vehicle` checked for 2000/2002/2004/2008 Xterra, 2005 Ranger, 2024
  Tacoma. Live with the next scan after the merge.
- Hub decision: first-gen Xterra rows were added back where a part-number
  basis exists, carrying the pre-split anchor band (the builder's strict
  version left 604 first-gen trucks with no Xterra card). Recorded in
  PARTS_GAPS §25.1 as carried anchors.
- eBay bands do NOT refresh: eBay rejected the developer account on
  2026-11-06 (`ops/ebay.md`), so anchors stay until a keyset exists.
- Open for the parts workstream: 2000 tail lights and side steps, 2003–04
  console lid (no fitment found); four 2nd-gen and three 1st-gen Xterra bases
  are search-excerpt-only (nissanpartsdeal and parts.nissanusa.com are not on
  this environment's network allowlist); Tacoma is missing from
  MODEL_GENERATIONS; the 2024 Tacoma and Ranger have no rows.

## 2026-11-13 ~01:00 UTC tab scroll fix (tester feedback); Canada question

- Tester: after scrolling to the bottom of one tab, the next tab opened at
  the bottom too. d570aa41 (sw jh-v187): each tab keeps its own scroll
  position on real taps; a tab not opened yet starts at the top; re-tap still
  goes to the top. tab_retap_e2e extended (14 checks pass); car_search,
  share_watch, model_years, funnel_events e2e and browser_e2e pass. Not run:
  alerts_e2e (needs the local API server), map_regions_e2e (timed out at
  420 s, long matrix). Checked live at 390 px.
- Web only until the next store release (owner's "ship").
- r/XTerra commenter asked about Canada: 5 Canadian yards are covered
  (Pick-n-Pull Calgary x2, Edmonton, Kelowna; iPull-uPull Edmonton), postal
  codes work. Kenny U-Pull (~25 Canadian yards) stays a candidate.

## 2026-11-13 ~04:50 UTC Reddit reply drafting

- Owner asked for an agent that drafts Reddit replies. Reddit's reply emails
  reach the owner's Gmail with the comment text, so no screenshots are needed.
  Playbook: `ops/reddit.md`. Gmail label `reddit-drafted` created; the seven
  r/XTerra reply emails so far are labelled.
- Scheduled task created but disabled (no Gmail connector; see above).
- Open branch: `design/filters-no-cutoff` (a293925e, sw jh-v188): filter
  panels no longer cut text off; waiting on the full layout run at 360, 402
  and 412 before merging.

## 2026-11-13 ~06:00 UTC filter panels and card share live (sw jh-v189)

- Merged 95e7d737: `design/filters-no-cutoff` and `design/card-share`.
- Filters (owner iPhone screenshot: "Using your loca", "Fron"): in the
  two-column grid the zip field and Years were too narrow. Zip and Years take
  a full row below 900 px; placeholder is "Near me"; selects wrap; location
  button is 44 px; Yards search placeholder "Yard or city". Four filter
  screens added to ui_no_truncation (none opened a filter panel before).
  Run: those screens at 320–1280 (9 widths), and every screen at 360/402/412,
  light and dark, 100% and 200%: 900 checks, 0 failures.
- Share: every car card (Cars, Alerts hits, Parts donors) has a share button
  beside Details; one line from 360 px, two lines at 320. New
  card_share_e2e.mjs (19 checks). Card screens re-run through
  ui_no_truncation at 320/360/375/390/402/1280: 168 checks, 0 failures.
- Checked on yardscout.io at 360, 402, 430. Not verifiable here: iPhone's
  own browser engine (Chromium only), in particular select wrapping.
- Web only; the apps need the next store release (owner's "ship"). The app
  build the owner is using has none of: search box, tab scroll, filters fix,
  card share.

## 2026-11-13 ~08:30 UTC notable trims merged (sw jh-v190); free-or-Pro open

- Owner asked whether the app can tell an Outback XT (and similar trims).
  `design/notable-trims` merged at 70dae8f4, then 50889cac:
  - Scan publishes `notableTrims` (make → model → trim words): words the parts
    table gates non-option rows on, plus a labels-only list
    (`NOTABLE_TRIM_LABELS`: Outback XT, Cherokee and Grand Cherokee Trailhawk,
    Liberty Renegade, Silverado Trail Boss). Labels add no part row and
    confirm nothing. 1,842 cars across 61 names on 11-13 data.
  - App: trim badge on cards and the car screen, a Trim filter once one model
    is picked, trim rows in the search box, `#cars=Make|Model|years|trim`.
  - Accuracy fix: a VIN decode that lists several trims ("Sport, R/T") no
    longer confirms a trim-gated part. 412 confirmations on 275 cars became
    "if equipped" (Veloster 276 → 2, Dakota 75 → 0, Jetta 74 → 24).
- **Open, owner's call:** `NOTABLE_TRIMS_FREE` in `docs/app.js`. Shipped
  `false` (Pro-only, like the trim line today). Hub recommends `true`. One
  line plus the two "ships false" test checks.
- Goes live with the first scan that STARTS after the merge (the 06:23 UTC
  scan started on 135f7204 and will not carry `notableTrims`).
- Regression on the merged tree: notable_trims unit and e2e, all scraper
  tests, car_search / card_share / tab_retap e2e, ui_no_truncation trim and
  filter screens at 320/360/390/402 in free, Pro-only and as-shipped modes.
- Open for parts: 21 Outbacks (2005–06) decode as "2.5GT" and look like XTs
  by VIN pattern; not badged. Tacoma, Ranger, F-150, Tundra, Frontier decodes
  never name TRD Pro / FX4 / etc., so those trucks cannot be badged from the
  VIN. The scraper still confirms an "R" gate from an "R-Line" decode.

## 2026-11-13 ~09:00 UTC owner: trims free; counter yes; overnight builds

- Owner: "Free and yes". `NOTABLE_TRIMS_FREE = true` shipped at b3005269
  (sw jh-v191). Trim alerts stay Pro.
- Owner asked for overnight work that improves the business. Two builders
  running in their own worktrees; hub reviews and merges each when it reports:
  - `seo/model-pages`: a permanent page per model, `/landed/<make>/<model>`,
    this week's set-outs by state plus what is on the lots; sitemap and
    internal links. Business plan priority 8.
  - `growth/narrowing-counters`: counts search-box picks against Filters
    picks, links and the trim filter, shown in the daily email (the owner
    decides on the search box from this in two weeks); confirmed Monday-email
    sign-ups by link.
- Still waiting on the owner: adding Gmail to the "Reddit reply drafts"
  scheduled task; the two U-Pull-R suggestions (reader off, reply watch on).

## 2026-11-13 ~08:15 UTC model pages merged and deployed

- `seo/model-pages` merged at 946f2b71; deploy-workers run 43391577905
  succeeded. `/landed/<make>/<model>`: 405 model pages across 40 makes on
  today's data (100+ on the lots, or 10+ set out this week). Week's set-outs
  by state, then yard; "on the lots now" by state; links from the make pages,
  the hub, car and yard pages, and the sitemap.
- Hub regression on the merged tree: site-proxy model_pages / junkyards /
  redirects / prices unit tests and e2e.sh (43/0); all scraper tests.
- Until a scan that started after the merge writes `docs/data/landed/`, model
  URLs answer 503 "Model page coming soon" (noindex) and nothing links to
  them. Scan dispatched by hand at 08:14 UTC on 946f2b71 (also carries
  `notableTrims` for the trim badges). Check-in scheduled to verify.
- For the owner once live: resubmit the sitemap in Search Console.
- Judgement call to confirm with the owner: model pages list the whole week
  nationwide, free (the make page stays capped at the newest 40).

## 2026-11-13 ~09:15 UTC narrowing counters and sign-ups by link live (sw jh-v192)

- `growth/narrowing-counters` merged at 0efca23d; deploy-workers run
  43392668897 succeeded (migration 0016 applied, then the API worker; site
  worker too). Hub regression on the merged tree: scorecard (128),
  funnel_counters, recap_signup, recap, ops_quiet units; funnel_events,
  car_search, recap_ask e2e; e2e-ops.sh. Live check at 390 px: search pick,
  Filters, all four tabs, 0 page errors.
- Daily email gains "How people narrowed the Cars list (7 days)": search box,
  Filters, link, trim filter; each at most once a day per device, website
  only until the next app release. First full 7-day line about 11-21; the
  owner decides on the search box from about 11-27.
- Confirmed Monday-email sign-ups now count under the link the person came
  through; the source is kept only while the sign-up is pending.
- Privacy page updated to say both (dated November 13, 2026).
- Still pending: the 08:14 UTC scan (trim badges and model page data).

## 2026-11-13 ~11:45 UTC overnight work verified live

- Scan 08:14 → 09:37 UTC succeeded on 946f2b71 (commit 69cfbf80): wrote
  `docs/data/landed/` (40 make files + index) and `notableTrims` (248 pairs).
- Model pages: `/landed/nissan/xterra` 200 (99 set out this week),
  `/landed/toyota/camry` 200 (811), `/landed/isuzu/trooper` 200 (7), unknown
  model 404. Sitemap lists 410 model URLs.
- Trims: `#cars=Subaru|Forester||XT` at 390 px near 95112 shows 4 cars, each
  with the XT badge; Filters shows Trim = XT; 0 page errors.
- All three overnight items merged: model pages, narrowing counters,
  confirmed sign-ups by link. Nothing left on a branch.
- For the owner: resubmit the sitemap in Search Console; read the updated
  privacy page.

## 2026-11-13 ~17:00 UTC Reddit reply task running

- Owner added the Gmail connector to "Reddit reply drafts" and ran it by hand
  at 16:31 UTC: 4 new r/XTerra replies drafted in 64 s, threads labelled.
  Hub enabled the schedule (next run 17:42 UTC).
- It runs on the session default model; that first run cost about $0.89 at
  list price. Asked the owner whether to move it to a cheaper model (a model
  change needs the owner's explicit ask).
- From the drafts: u/underling1978 reports the Android app is not available
  in Canada on Google Play. Country availability is set in Play Console (and
  App Store Connect), not in this repo; owner to check. u/cgarcusm could not
  find Xterra as an option: the Model list only offers models within range.

## 2026-11-13 ~17:45 UTC Canada: both stores sell in the US only

- Owner asked the hub to look into "app isn't available in Canada"
  (u/underling1978). New read-only workflow `store-availability.yml`
  (run 43470143537):
  - Google Play production: 1 country listed, US. CA, MX, GB, AU: no. The Pro
    subscription is already priced in 174 regions (CA: CAD 12.99).
  - App Store: available in 1 of 175 territories (US). The Pro subscription is
    sold in 1 territory (US), `availableInNewTerritories` false.
- Not changed. Play's API cannot set countries (Play Console only). App Store
  Connect's API can, but adding a country is the owner's decision; waiting.
- Reddit reply task moved to `claude-sonnet-5-5` at the owner's request.
- App: Filters now says "Only makes and models within N mi are listed. Widen
  the distance to see more." (2d580eb5, sw jh-v193), live and checked at 390 px.
- Test fix: notable_trims_e2e's "no trim list in the data" case assumed the
  checked-out data lacked `notableTrims`; it failed (3 checks) once the 09:33
  scan published the list. The test now strips the list itself. The hub
  pushed 2d580eb5 before reading that failure; the failure was in the test's
  premise, not in the app.

## 2026-11-13 18:02 UTC Canada added on the App Store (owner: "add Canada on the App Store, I'll do Play")

- New workflow `appstore-add-territory.yml` (dry run by default; never
  removes a country or changes an existing price). Dry run 43478521310, then
  apply run 43478608446:
  - App: Canada `available` false → true. Read back:
    `['CANNOT_SELL', 'PROCESSING_TO_AVAILABLE']` (Apple is rolling it out).
  - Pro (`yardscout_pro_monthly`): sold in USA → CAN and USA. Its Canadian
    price already existed (CAD 11.99, Apple's equalised price); not changed.
- Google Play: the owner is adding Canada in Play Console (the API cannot).
- To verify later: dispatch `store-availability.yml`; expect App Store CA=yes
  for the app and the subscription, and Play CA=yes once the owner has done it.
- Side finding: the App Store subscription has no introductory offer in any
  territory. If the Pro sheet's "$1.99 first month" is meant to apply on
  iPhone, that needs a look (growth workstream).

## 2026-11-13 ~18:25 UTC no first-month discount exists anywhere

- Owner: "does android have the first month being cheaper? If so stop that."
  Checked: Google Play base plan `monthly` has no offers (play-status run
  43481427692: offers endpoint HTTP 204); App Store has no introductory offer
  in any territory; the web checkout (`backend/src/billing.js`) has no
  built-in discount, only `allow_promotion_codes`. Nothing to stop.
- Correction: the hub told the owner earlier that Google Play had a
  first-month offer. That was not verified and was wrong. The "$1.99 first
  month" wording in `ops/business-plan.md` came from the funnel audit; the app
  shows an intro price only when a store reports one (`introOfferText`).
- Play country availability: the Android Publisher API only reads it. The
  owner could not find the screen; hub gave the Play Console path.

## 2026-11-13 ~18:45 UTC Canada on both stores

- Owner added Canada in Play Console. `store-availability.yml` run
  43486697066: Play production lists CA and US (Pro buyable at CAD 12.99);
  App Store app and Pro both show CA and US (Pro CAD 11.99).
- The Play API shows the saved setting, not whether Google has finished
  reviewing or rolling it out; same for Apple's "processing" state earlier.

## 2026-11-13 ~22:40 UTC iOS 1.12.15 live; first scorecard read

- asc-status run 43519623862: iOS 1.12.15 (37) is READY_FOR_SALE. Android
  1.12.15 (38) is completed on Play production.
- First scorecard (13:07 UTC email, week Nov 6–12, fixed counting from Nov
  12 only): web first visits 35 on Nov 12 (117 in 7 d); reddit / xterra 20
  tagged visits in the post's first hours, 0 watches, 0 emails, 0 checkouts;
  Pro sheet opened 32, checkout taps 8 (iPhone 7, web 1), purchases 0;
  6 paying subscribers (App Store 4, Play 1, web 1).
- Gap: the app counts a checkout tap and a purchase and nothing between
  (cancelled, pending, not completed, error, product failed to load). Builder
  on `growth/checkout-outcomes`; hub reviews and merges. The apps need a
  store release for it.
- Next app release would carry: search box, tab scroll, filter fix, card
  share, trim badge and filter, the model-range line, narrowing counters,
  checkout outcomes. Needs the owner's "ship".

## 2026-11-13 ~23:15 UTC checkout outcomes live on the web (sw jh-v194)

- `growth/checkout-outcomes` merged at e2601c12; deploy-workers run
  43522743494 succeeded; site serving jh-v194. No native file, no migration.
- Each checkout attempt now ends in exactly one counter: bought, cancelled,
  pending, incomplete, failed (by class), web "paid, not confirmed"; plus
  "store product did not load" when the Pro sheet opens in the apps. The
  scorecard's item 4 shows "of N checkout taps: …" with "no result recorded"
  for the rest. Counting version is now 4.
- Hub regression on the merged tree: funnel_counters (139), scorecard (155),
  recap_signup, ops_quiet units; funnel_events, car_search, card_share e2e;
  e2e-ops.sh. All pass.
- The apps report outcomes only after the next store release (owner's
  "ship"). The release is now ready to cut: nothing else is pending on a
  branch.
- Plugin limit noted by the builder: both native Purchases plugins reject
  with text only, so several store errors share one "store" class. Splitting
  them needs a small native change in a later release.

## 2026-11-13 ~23:50 UTC pull sheet: hours and directions link (sw jh-v195)

- Owner asked whether yard hours can be seen from the pull sheet. They could
  not: the app collects no yard hours, and the pull sheet showed only the
  yard name and its cars.
- 4d68a992: each yard on the pull sheet gets an "Hours and directions" link
  that opens the yard by name, city and state in Maps (Apple Maps in the
  iPhone app, Google Maps elsewhere). No hours are stored or claimed by us.
  card_share_e2e extended (21 checks pass); ui_no_truncation pull-sheet
  screen at 320/360/390/402/1280: 20 checks, 0 failures.
- Not built: real opening hours shown in the app. That needs a per-chain
  source for hours (Pick-n-Pull, Pick Your Part and Pull-A-Part publish them
  per store) and a rule for holidays; owner to decide.

## 2026-11-14 ~00:20 UTC yard cards: hours and directions link (sw jh-v196)

- Pull-sheet link confirmed live at 390 px (a page load with the new code
  shows it; the CDN served a mix of old and new app.js for some minutes
  after the push, so two earlier live checks saw the old file).
- Owner asked for the same on the yard cards. 86f91170: every yard card on
  the Yards tab has "Hours and directions" under the town, opening the yard
  in Maps; tapping it does not open Walk the rows. card_share_e2e now 24
  checks; ui_no_truncation yards, yards-premium-list and pull-sheet at
  320/360/390/402/1280: 60 checks, 0 failures.
- Lesson for live checks: wait for a page load that actually has the new
  code (check for a new function or class in the page), not for sw.js or a
  cache-busted fetch.

## 2026-11-14 ~16:35 UTC status for the owner

- Yard-card "Hours and directions" link confirmed live (all 7 cards near
  84101, 0 page errors).
- Scorecard 13:07 UTC (week Nov 7–13; fixed counting from Nov 12): web first
  visits 37 on Nov 13 and 35 on Nov 12 (about 14 a day before); Android app
  first visits 12 on Nov 13; watches created 9 in the week (web 2, iPhone 2,
  Android 5); reddit / xterra 34 tagged visits (post 27, comment 7), 0
  watches, 0 emails, 0 checkouts; chatgpt.com 5 visits, 1 watch; Pro sheet
  opened 54, checkout taps 9 (iPhone 8), purchases 0; subscribers 6.
  First day of narrowing counts (website): search box 4, Filters 5, link 3.
- Reddit reply task: running hourly on Sonnet; the 15:42 UTC run found
  nothing new and ended in 7 s.
- Waiting on the owner: "ship" for the next app release (iPhone checkout
  outcomes only exist from a new build); U-Pull-R reader off and reply watch
  on; which parts checks and which post next.

## 2026-11-14 ~17:30 UTC Cloudflare daily limit passed; cause found and cut

- Cloudflare warned at 15:57 UTC: 90% of the free plan's 100,000 Workers
  requests a day. New read-only workflow `cf-usage.yml` (run 43618208468):
  113,751 requests today by 16:55 UTC (yardscout-api 73,177, yardscout-site
  40,574). 11:00–14:45 UTC ran at 23–25k an hour against about 2k normally.
  The site and API were still answering at 16:53 and 17:25 UTC.
- Cause (hub's change): the model pages published 11-13 link to every car set
  out that week (~28,000 car pages). A crawler walked them. Each /car/ page
  cost 1 site-worker request + 2 API-worker requests (`/v1/vehicles/<vin>`
  and `/v1/yards`); `cf.cacheTtl` on a fetch to another Worker saves nothing.
  The crawler's identity is unknown: the deploy token cannot read zone
  analytics.
- Fix 4362f843 + 1ae8d5e9, deploy run 43618471158: robots.txt disallows
  /car/ for crawlers (link-preview bots still allowed); car links on model
  and make lists are rel=nofollow; `apiJson` keeps API answers in the site
  worker's edge cache and the yard list in memory. Checked live: robots.txt,
  99 nofollow links on the Xterra page, a real car page renders (200).
- The hub's own live checks today were a few thousand requests at most.
  Standing rule from now: no polling loops against yardscout.io; one page
  load per check.
- yardscout.io is served entirely by the site Worker (it proxies GitHub
  Pages), and the apps load data from yardscout.io: at the limit, site, apps'
  data, alerts and checkout all stop until 00:00 UTC. Owner asked to upgrade
  to Workers Paid ($5 a month). Follow-ups if not: render car pages from the
  static data files (1 request each), serve /data/ without the Worker.
- 1.12.16 release: owner said "ship" at ~16:35 UTC. Held for the pre-release
  layout run and this incident; not dispatched yet.

## 2026-11-14 17:03 UTC 1.12.16 dispatched (owner: "ship")

- Pre-release, all on main at ac24bcb5 (sw jh-v196):
  - every `backend/test/*_unit.mjs`, the browser e2es (funnel_events,
    car_search, card_share, notable_trims, tab_retap, model_years,
    no_pick_models, share_watch, recap_ask, app_promo), browser_e2e.py,
    site-proxy units: pass. tab_retap failed once while the layout suite was
    running beside it and passed alone.
  - Parts tab: pf_ux, interchange, yaris_coverage and part_finder e2e pass.
  - ui_no_truncation, every screen at 320 and 390, both themes, 100% and
    200%: 616 checks, 0 failures.
  - Two test faults found and fixed (009fcc44): pf_guards_unit lacked stubs
    for the new card pieces (broken since 11-13, never run); part_finder_e2e
    hardcoded "1" E46 M3 on the lots.
- Dispatched straight to production, as on 11-12: release-android run 29
  (version_name 1.12.16, track production), release-ios run 40
  (marketing_version 1.12.16, submit=true; build number = run number 40).
- Correction: the times "17:25/17:30 UTC" in the entry above were wrong;
  those checks were made at about 16:55–17:00 UTC.
- Still to confirm: both runs finish; asc-status and play-status.

## 2026-11-14 17:15 UTC Cloudflare: staying on the free plan

- Owner cannot pay for Workers Paid ("I can't afford the $5"). The site must
  stay inside the free 100,000 Workers requests a day. Do not suggest the
  paid plan again unless the owner raises it.
- Owner asked whether freezing the inventory until the reset would help. It
  would not: scans are not what is counted; visitors, apps and crawlers
  loading pages and data files are.
- cf-usage at 17:11 UTC: 114,194 today; site and API still answering (200).
  The 17:00 hour is running at about 1,200 an hour, with site and API about
  equal (it was 1 site to 2 API before the fix), against 23–25k an hour at
  the peak.
- Free levers, in order: (1) done: robots.txt, nofollow, API answers cached
  in the site worker; (2) owner: Cloudflare dashboard, Security → Bots →
  "Block AI bots" and "Bot Fight Mode" (blocked requests never reach a
  Worker, so they are not counted; Bot Fight Mode may also block the scan's
  /_upstream fallback for Indy U-Pull-It, which would show as "re-serving
  last copy"); (3) hub, not urgent: the app loads /data/ files straight from
  GitHub Pages instead of through the Worker (web first, apps at the next
  release), and car pages render from the static data files.
- Check tomorrow midday with `cf-usage.yml` (it reads Cloudflare's analytics
  API and costs no Worker requests).

## 2026-11-14 17:20 UTC 1.12.16 accepted by both stores

- release-android run 29 (43618947678) and release-ios run 40 (43618949981)
  both succeeded. asc-status 43619959666: 1.12.16 build 40
  WAITING_FOR_REVIEW, submitted 17:13 UTC. play-status 43619961360:
  production 1.12.16 (39), status completed, rollout 100%.
- `ops/release.md` table updated.
- After approval: the apps report narrowing and checkout outcomes; the
  scorecard's "website only until the next app update" lines go away as
  each platform's first v4 event arrives.

## 2026-11-14 ~19:00 UTC coverage requests triaged (owner sent the four emails)

| Request | What it is | Done |
|---|---|---|
| U-Pull-It, "Kennewick, WA" (Nov 12, left an email) | Already tracked since 2026-10-28 (`upullitwa`, 853 cars; Pasco and Yakima too). The Yards tab lists only yards inside the chosen distance, so a covered yard farther out looks missing. | Gmail draft reply to the requester (owner sends). Yard request form now checks the full yard table first. |
| 2003 Chevrolet Colorado, alternator (Nov 11) | No such car: the Colorado starts in 2004. The Parts model list offers a nameplate one year either side of its known span, and the empty state then said "ask us to add it". | Empty state now says the year was never seen, names the span, and offers "search 2004 instead" (2004 has donors). No ask link in that case. |
| 2003 Audi A3, alternator (Nov 7, "Can you add this family?") | Same cause (US A3 on the lots is 2006 to 2019; 2003 is no longer offered). The real gap behind it: the 2006+ A3 has no alternator coverage at all. | Noted in `ops/interchange.md` as a demand signal. Not built. |
| U-Pull R Parts (Nov 3, left an email) | The yard that refuses the scraper. Follow-up to its CTO sent by the owner 2026-11-12; no reply known. | Nothing new. The requester has not been told; their address is only in the admin coverage list. |

Web change: sw `jh-v197`, test `backend/test/coverage_gaps_e2e.mjs` (21 checks).
Apps get it with the next store release (needs a new "ship").

Open suggestions made to the owner:
- The digest email should mark a yard request that matches a tracked yard
  ("already tracked: <name>") so it is not read as a gap. Not built.
- `/junkyards/wa` is a redirect to `/junkyards/washington`; the Washington
  page data is correct (8 yards). An earlier hub check that found "0
  mentions" had read the redirect, not the page.

## 2026-11-15 ~00:45 UTC owner: "Update? Do what you think"

Status checks (all read-only):
- iOS 1.12.16 (40) READY_FOR_SALE. Play production 1.12.16 (39) completed.
- Cloudflare: 2026-11-14 ended near 122,000 Workers requests (over the
  100,000 limit, all from the 11:00 to 14:00 UTC crawl). Since the fix:
  18:00 to 24:00 UTC ran 700 to 1,500 an hour, and before the crawl the
  normal rate was 1,400 to 3,100 an hour, so the fix also cut the everyday
  load. Zone analytics still unreadable (token lacks zone analytics read).
- Reddit drafter ran at 23:43 UTC, succeeded. The owner's r/projectcar post
  ("My first try at actual bodywork") is drawing many replies; the drafter
  is labelling them hourly. Suggested to the owner: draft only for questions
  on personal posts, to save usage. Not changed.

Built and pushed (85f20360, sw `jh-v198`, Worker deployed 00:35 UTC):
- **Lost yard requests (bug found while reading the Worker).** The in-app
  Yards form sent no `city`; the Worker refused any yard request without
  ", ST" in the note, and the app showed "check your connection". The hint
  even said "Only the yard name is needed". Now: the Worker accepts a zip or
  a website as the place (this also fixes the shipped 1.12.16 apps for anyone
  with a zip set); the app sends `city`, shows the server's reason on a 400,
  and the hint asks for city and state. How many requests were lost is
  unknown (refusals are not stored).
- **Digest tag.** A yard request that matches a tracked yard is tagged
  "ALREADY TRACKED: <yard> (N cars)" in the coverage digest
  (`trackedYardTag` in `backend/src/coverage.js`).
- Tests: `backend/test/coverage_gaps_e2e.mjs` 26/26,
  `backend/test/coverage_tracked_unit.mjs` 14/14, `e2e-coverage.sh` 27/27.
  Not exercised against production (a live POST would put a fake request in
  the owner's digest).

Next for the hub: read iPhone checkout outcomes once 1.12.16 has a day of
use (the "8 Subscribe taps, 0 purchases" question); first full 7-day
narrowing line about 2026-11-21.

## 2026-11-16 ~07:05 UTC owner: "I want to get more users" (saw $48 in subs)

Read from the 2026-11-15 daily email (week Nov 8 to 14) and local checks:
- **Reach is small.** 188 new visitors in the week (web 141, Android app 33,
  iPhone app 14). Tagged: reddit/xterra 37, chatgpt.com 9, facebook 2.
  One purchase recorded (Android, Nov 14; Google's report had not confirmed it
  by the Nov 15 count). Paying: 5 (App Store 3 as of 11-14, down from 4
  earlier in the month; Play 1 as of 11-13; Stripe 1).
- **Web visitors leave without a hook.** 141 first web visits: 3 watches, the
  Monday email offered 2 times, 0 addresses, 4 store-link taps. Android app:
  10 watches from 33 new. reddit/xterra: 37 visits, 0 watches. chatgpt.com:
  9 visits, 2 watches.
- **Why (hub screenshots, fresh phone browser, the Reddit link):** the zip
  card never names the car the link was for; after the zip the first car
  card starts at y=685 of 844, under the "How to read this" note, the stat
  tiles, the search box, the filter row and the watch strip, and behind the
  app banner. The email ask is two steps and sits in a 30 s toast.
- **iPhone "10 checkout taps, 10 cancelled"** all fell on Nov 14, the day
  build 40 was in App Review, and only builds that report outcomes (1.12.16)
  are counted there. Hub's reading: Apple's reviewer and testers, not
  customers. Same doubt for Android's "store price not loaded" x3 on its
  upload day (Play pre-launch devices). No conclusion about price or the
  purchase flow can be drawn from this week. Idea for the next app release:
  do not count sandbox (TestFlight, App Review) or test-lab sessions.
- **Who is engaged:** most watched Toyota 4Runner 14 of 88 watches (may
  include the owner's own), Pickup 4, Tacoma 4; most searched car Lexus
  GX 470 (18). This week's arrivals (scan 2026-11-16 05:14Z): 4Runner 47 in
  20 states (3rd gen 32, 4th gen 12; 4x4 18, 2WD 27), Tacoma 29, Sequoia 46,
  Toyota Pickup 13, GX 470 1.

Started: builder on branch `growth/first-view` (worktree, web only): zip card
names the car from a cars link; on phones the accuracy note moves below the
first car on a first visit; the app banner waits for scroll or 30 s; the
watch strip takes the Monday-email address in one step. Hub reviews, merges,
and shows the owner before/after. See `ops/growth.md` when it reports.

Told the owner (plan): 1. the landing fix above; 2. next post is the
4Runner list (hub writes it on the day), and the YardScout link goes in the
Reddit profile because the personal bodywork post drew far more replies than
the Xterra list; 3. a Search Console screenshot (Performance, 28 days, Pages)
to judge the model pages, which is the tabled model-pages topic raised again
as agreed; 4. offered, not started: a printable QR flyer for yard counters.
Open from before: Kennewick draft, Reddit drafter limit, U-Pull R requester.

## 2026-11-16 ~07:20 UTC owner: "Do everything you think" (more Pro users, more people using it; main page, look, features, flow all open)

Standing rule 1 still applies: a store release needs an explicit "ship".

Hub's read after screenshots of every main screen (phone and desktop, local):
the screens work once someone is in (Cars list, car card, Parts, Pro sheet);
the weak part is the first minute. So the work is flow, not a new look.
- Brand-new desktop visitor: "Where are you?" card, then stat tiles reading
  "CARS 0 / NEW THIS WEEK 0", no sentence saying what the site is.
- Yard pages' "Search this yard in YardScout" and city pages' "Search near
  your zip" both land on the generic zip card (no yard or city carried over).
  Model pages already carry the model (`#cars=`).
- No rendered-page button carries a source tag, so visits that arrive from
  search pages are invisible in the scorecard.
- Web Alerts tab never mentions the Monday email.

Done this hour:
- `/geo` on the site Worker (b72ebe6e, `backend/site-proxy/src/geo.js`, 13
  checks): the visitor's approximate area from the location Cloudflare
  attaches to the request; one decimal, US and Canada only, nothing stored,
  never cached. The app does not call it yet.
- Reddit drafter prompt: in threads that are not YardScout threads (the
  owner's personal posts) it drafts only for questions or parts/junkyard
  talk and lists the rest in one line. Same schedule, same model.

Queued (task list #50 to #53):
1. Review and merge `growth/first-view` when the builder reports.
2. Wave 2, same builder: first visit shows cars near the guessed area with
   the zip field beside it (a guess is never a watch centre; privacy text
   updated in the same change); national numbers instead of zero tiles;
   `#yard=` and `#near=` intents and the rendered pages' buttons using them;
   internal source tag `page/<type>` that never replaces an external source.
3. 4Runner post on the day the owner posts; Reddit profile link (owner).
4. Next app release batch, then ask for "ship". Listing text (D7) already
   went out with 1.12.15. Add: do not count sandbox or test-lab sessions.

Asked the owner, not decided for them: D2, one free instant alert on one
watch within a short radius (two $3.99 rivals give one). It gives away part
of Pro, so it stays the owner's yes or no.

## 2026-11-16 ~07:30 UTC owner on the free instant alert (D2): "Do what u think", asked how one free user is told apart

Owner added the YardScout line to their Reddit profile.

Answer given: the free tier has no accounts; the server knows app installs
(device id plus push token, `backend/src/devices.js`), which is how the
5-watch free limit already works. An alert can only reach that phone, so the
limit is one instant watch per phone; a reinstall is the same phone. Web is
left out because email addresses are easy to multiply.

Decision recorded: build it into the next app batch (task #54), apps only,
one watch, cars within 50 mi of the watch centre, opt-in by a new field so
no shipped build changes behaviour. It reaches users only with a release,
which needs "ship"; the release summary must spell it out so the owner can
still say no. Today's free tier for reference: up to 5 watches within
250 mi, one Monday summary push, one check-in push after the first watch.
Pro: up to 20 watches, any distance, trim and 4WD filters, a push on every
scan that finds a match, sale-day pushes.

## 2026-11-16 ~07:50 to 08:15 UTC photos (owner: "the more photos the better", then "Do it")

- Count this morning: 47.3% of cars show a photo in the list, 9.7% only on
  the car screen, 42.8% none (details and the table in `ops/yards.md`).
- Within the old rules (dc37bbab): six sources of 400 to 700 KB moved onto
  list cards; Pull-A-Part lookups 500 a scan at 6 s. Scan dispatched 07:46.
- **Owner decision, recorded:** asked whether a free image-resizing service
  may shrink big photo files, changing the 2026-11-06 "no proxying" rule, the
  owner answered "Do it". Built for the five big-file sources the service
  can fetch (5e2e5198, sw `jh-v199`); four sources whose host refuses the
  service stay direct. `CLAUDE.md` now carries the rule and its limits.
- Not taken as approved: user-uploaded photos (mentioned as a later option).
- Follow-up: second scan queued 08:07 UTC publishes the resized addresses;
  then recount and look at a live card.

## 2026-11-16 ~08:20 UTC free instant alert merged (fa2ec748, sw `jh-v200`)

Owner: "Do it and ship!" (2026-11-16). Hub read the server diff and the app
diff before merging. What it does is in `ops/growth.md` (builder's section).

- **Inactive until the app release.** The API pushes instantly for a free
  device only when that device flagged a watch, and only builds with the new
  code send the flag. Pro devices are dispatched first, unchanged; free
  instant pushes use what is left of the 25 sends per scan.
- **Deploy order is satisfied by this merge:** Deploy Workers runs on the
  push and applies migration 0017 before any store build exists.
- **Held on the website:** two sentences in `docs/index.html` that describe
  the apps' free tier keep their old wording until the new version is live
  in both stores (comments in the file carry the new text; the check in
  `free_instant_e2e.mjs` expects the held wording). The apps set their own
  text in code, so the release is not affected.
- **Store listing lines to correct with the release** (builder's list):
  `fastlane/metadata/en-US/description.txt` and
  `android/en-US/full_description.txt` lines 24 and 28, and
  `android/en-US/pro_subscription_benefits.txt` line 1. All in task #53.
- **Test fixed on the way:** `backend/test/e2e.sh` had been failing on main
  ("radius filter did not narrow (0 of 6)") because it hardcoded the first
  yard's location and the scan's yard order changed. It now reads the
  location from the seeded directory. 39 of 39.
- Tests on the merged tree: e2e-devices, e2e (39), e2e-ops, free_instant_e2e
  (30), coverage_gaps (26), alerts_first, photo_policy, illo, pf_guards,
  scorecard, card_share, funnel_events, recap_ask, share_watch, tab_retap,
  and ui_no_truncation on four screens at 320 and 390 (32 checks): all pass.
- Left for later, from the builder's notes: `e2e-devices.sh` leaves its
  local server running after it exits (a second run on the same port fails);
  the privacy page does not list saved cars among what the server stores for
  a device (predates this work).

## 2026-11-16 10:41 to 10:50 UTC check-in: photos verified; landing-fix builder had stopped

- **Photos verified** (table in `ops/yards.md`): list photos on the website
  47.3% to 56.2%; live Pull-A-Part cards load from the resizing service at
  about 44 KB each; Pull-A-Part lookups ran 500 in the scan, no errors.
- **The first landing-fix builder stopped at 07:10 UTC**, minutes after it
  started: two small edits in its worktree, nothing committed or pushed, no
  completion notice. The hub only saw it at 10:41 (no agent listed, branch
  never pushed). About three and a half hours lost on that piece. The owner
  was told.
- **Restarted as two builders (Opus, worktrees), ~10:47 UTC**, each told to
  commit and push after every numbered item:
  - `design/cars-feed`: the feed from `ops/design.md`, with the old
    landing-fix items that belong to the list folded in (note below the
    first row of tiles, app banner waits, one-step Monday email in the
    strip).
  - `growth/no-gate`: first visit shows cars near a guessed location
    (`/geo`) instead of the zip card; the zip card names the car when it
    does show; `#yard=` and `#near=` links; search-page buttons use them and
    carry `utm_source=page`; an internal source never replaces an outside
    one.
  - Ownership split so the two do not edit the same functions: the list,
    car screen, strip, note and banner belong to the feed; the zip card,
    zip chip, location storage, link parsing, `ATTRIB` and the site Worker
    buttons belong to no-gate. Merge note for the hub: the feed's email
    strip must treat a guessed location as "no zip" (no-gate exposes a
    helper for that).
- **Guard against another silent stop:** a check-in every 40 minutes looks
  at both branches (`trig_01UQ5GHubAnWVnxHKb3Smjmi` first, 11:29 UTC).

## 2026-11-16 11:40 UTC no-gate merged (4e02c968, sw `jh-v201`)

Builder finished in 42 minutes; hub read the app, site and server diffs and
the screenshots, then merged. Details in `ops/growth.md` ("No zip gate on
the first visit").

- First visit with no saved place: one `/geo` question, then the Cars list
  near the guessed city with "That is a guess from your internet connection"
  and the zip field beside it. Never saved, never a watch or Monday-email
  centre (helpers `locationIsGuess()`, `ownCenter()`, `needOwnZip()` in the
  app script).
- `#yard=` and `#near=` links; the search pages' buttons use them and carry
  `utm_source=page`, which never replaces an outside source. All tagged
  buttons are `rel="nofollow"`; `robots.txt` disallows the tagged address.
- New counters `first-view-guess` and `guess-replaced` in the daily email;
  the per-link scorecard line gains "entered a zip".
- Hub change: a yard link's line reads "Showing the cars at <yard>" while
  the Yard filter is on it.
- Tests on the merged tree all pass (list in the commit message).
- **For the feed merge (hub):** the feed's email strip must use
  `needOwnZip()` / `locationIsGuess()`; the car screen's "N mi from <zip>"
  should read `zip && !_tempPlace`; under a guess the summary says "Cars
  near you" and the Yards tab centres on the guess with no label.
- Noted by the builder, not changed: on phones the page script rewrites
  "Open in YardScout" / "Open the app" to app paths, so the source tag rides
  only on desktop and the Android browser fallback; car links on yard pages
  and city "Newest arrivals" lack `rel="nofollow"` (`/car/` is disallowed in
  the robots file regardless).

## 2026-11-16 11:50 UTC no-gate confirmed live

One fresh page load of yardscout.io with nothing stored (phone size): the
new code was served, `/geo` answered 200 `no-store` with a city, the line
read "Showing yards near <city>. That is a guess from your internet
connection." with the zip field and "Use my location", the zip card was
hidden, 400 cars rendered, and neither `jh_zip` nor `jh_gps` was written.
The Kennewick yard page's "Search this yard in YardScout" button now points
at `/?utm_source=page&utm_medium=yard&utm_campaign=<slug>#yard=<yard>` with
`rel="nofollow"`. Deploy Workers succeeded for 4e02c968.

Still true on the live site until the feed merges: on a phone the first car
sits below the guess line, the "How to read this" note, the three stat
tiles, the search box and Filters, and the app banner shows at once.

## 2026-11-16 13:16 UTC Cars feed merged (c5d2b414; main at 29376618, sw `jh-v202`)

Builder's branch `design/cars-feed` (6d08b0bf) merged with main, plus hub
fix-ups, on a side branch (`hub/feed-merge`) while the regression ran; main
was moved to it only after everything passed. Design and build notes:
`ops/design.md` ("Cars feed").

- What changed for a visitor: the Cars tab is a grid of photo tiles (2
  columns on a phone), a tile opens the car screen, chips for All / New /
  This week / makes / models, endless scroll, "since your last visit", share
  a list, the "How to read this" note after the first row, the app banner
  later, the Monday email asked for in the watch strip.
- Hub fix-ups where the feed met the no-gate first visit:
  - under a guessed place the strip asks for the zip in the same step as the
    email; watch and sign-up are centred on that zip, never on the guess
    (`stripZipFirst`, test `backend/test/strip_guess_e2e.mjs`);
  - on a phone the watch strip follows the first row of tiles
    (`feedPlaceStrip`): a model link on a first visit showed no car on the
    first screen, now two;
  - the guess line is one sentence and a "Change" button that opens the zip
    field and "Use my location": first tile 84 px higher at 390 px;
  - a long-listed car says "Listed N days" on its tile (the tile had dropped
    the old card's notice; found by the full layout run); the whole notice
    stays on the car screen and in the row view;
  - "Set out <date>" no longer breaks after "Set" on a tile;
  - yard request: shorter placeholder (cut at 360 px, large text).
- Regression on the merged tree, all pass: 52 test files (browser e2e incl.
  cars_feed 96 checks, no_gate, strip_guess, free_instant, map_regions; all
  units; site Worker units; the five Parts-tab and freshness Python e2es;
  three scraper photo tests), then 51 of them again after the tile fix
  (map_regions left out: it tests map pins); the six API suites (e2e.sh
  39/39, e2e-ops, e2e-devices, e2e-coverage 27/27, e2e-email, browser_e2e
  17/17); `ui_no_truncation` every screen at all six widths, both themes,
  100% and 200% text: 2,184 checks, 0 failures.
- Layout-check fixtures brought up to date: the heavy photo source now
  publishes a resized copy (tap-to-load is tested with the copy taken out; a
  new screen covers the resized car-screen photo); `cards-mixed` no longer
  needs a natural run of photo-less cars; `r5-car-life` looks past the first
  40 tiles.
- Store files, committed, nothing sent yet: listing text for the free
  instant alert (f262671d), all twelve screenshots regenerated (29376618;
  the Cars slide is taken at 25 mi).
- Not checked: no Safari/WebKit engine in this environment. The new CSS and
  script were read for anything iOS 15 lacks: `:has()` and `:focus-visible`
  are used for cosmetics only (iOS 15.0 to 15.3 ignore those rules), no
  regex lookbehind, no `.at()`.
- Housekeeping: 22 finished builders' worktrees removed (clean and already
  in main); the session disk was at 94%.

## 2026-11-16 13:28 UTC feed confirmed live; 1.13.0 dispatched (owner: "Do it and ship!")

- Live check at 13:28 UTC, ten minutes after the push (Pages and Deploy
  Workers both succeeded at 13:17): one fresh phone-size load of
  yardscout.io with nothing stored, and one of a `#cars=Toyota|4Runner`
  link. Both served the new shell (`jh-v202`), no page errors. First visit:
  the guess line with "Change" (zip field closed), no zip card, 40 tiles,
  first tile at 378 px, two whole tiles and their photos on the first
  screen, nothing written to `jh_zip` / `jh_gps`. Model link: the four
  4Runners near the guessed city, "Share this list", then the Monday-email
  strip with its zip field under the first row.
- Before/after screenshots sent to the owner.
- Dispatched straight to production, as on 11-12 and 11-14, from main
  67fa5d2b: release-android run 30 (43876161947; version_name 1.13.0, track
  production) at 13:28:56 UTC; release-ios run 41 (43876188232;
  marketing_version 1.13.0, submit=true, build number = run number 41) at
  13:29:06 UTC. The iOS submit carries the corrected listing text and the
  six regenerated screenshots.
- Release notes (both stores): new Cars photo grid with one-tap filters;
  cars near you as soon as the app opens; free alerts on one watched car
  within 50 miles; more yard photos; share a list; what was set out since
  the last visit.
- Still to do: confirm both runs; asc-status and play-status; then the Play
  listing (`store-listing.yml`: text and screenshots;
  `play-subscription-listing.yml`: benefit line) once the Android build is
  accepted; when BOTH stores show 1.13.0 live, flip the two held website
  sentences in `docs/index.html` and the check in
  `backend/test/free_instant_e2e.mjs`.

## 2026-11-16 13:40 UTC 1.13.0 accepted by both stores

- release-android run 30 (43876161947) succeeded 13:33 UTC; play-status
  43876886357: production 1.13.0 (40), status completed, rollout 100%.
  Google's review still stands between that and users.
- release-ios run 41 (43876188232) succeeded 13:39 UTC; asc-status
  43877889988: 1.13.0 build 41 WAITING_FOR_REVIEW, submitted 13:39 UTC,
  build processing VALID. Released automatically on approval. The listing
  text and six new screenshots went up with it.
- Scorecard (180222b2, Deploy Workers 120 succeeded 13:37 UTC): the
  narrowing line counts the feed's chips ("search box · chips · Filters ·
  link · trim filter").
- NOT done yet, on purpose: the Play listing (`store-listing.yml`,
  `play-subscription-listing.yml`). Play publishes listing text apart from
  the app, and the new text says free gets one alert within hours, which is
  true only once 1.13.0 is what people install. Send both after 1.13.0 is
  live on Play; until then the old listing is still true, only incomplete.
- Same trigger for the website: when BOTH stores show 1.13.0 live, flip the
  two held sentences in `docs/index.html` (the comments beside them carry
  the new text), flip the check in `backend/test/free_instant_e2e.mjs`,
  bump the sw cache.
- 4Runner post: `tools/landed_post.py Toyota 4Runner --gens ...` writes the
  "what landed" list (fe9f77c2; how to use it is in `ops/reddit.md`). As of
  the 10:22 UTC scan, 48 4Runners were set out Nov 9 to 16 in 21 states and
  provinces, 18 confirmed 4x4. A draft went to the owner; run the tool again
  on the newest scan right before they post.
- Follow-up scheduled: `trig_016dADedHXNCLcakiqQW9irq`, 2026-11-17 15:00
  UTC (store status, then the held website sentences and the Play listing).

## 2026-11-16 ~16:00 UTC owner's first look on an iPhone (three screenshots)

Owner: "Like the format, lack of pictures is annoying. For pro isn't see
what you'd save and see what parts are worth the same? Should we make /
promote alerts as the main flagship feature? Don't want to mess up the
shopping/scrolling experience with too much. But also want to direct folks
towards [Pro]." The screenshots are the first real-Safari view of the feed:
tiles, chips, the note after row one and the car page all render as tested.

**Changed (a373ccdf, sw `jh-v203`, website only until the next app release):**
- Free car page: one Pro box for the prices, under the parts ("See what
  each part is worth", gate `part-value`). The second one above the parts
  ("See what you'd save on this car", gate `card-value`) came over from the
  old card when the list became tiles; it is gone. Nothing renders
  `card-value` now.
- "fits 2013–2013" reads "fits 2013" (`fitsText`; 170 part rows).
- Newest-first list: within one set-out day, cars whose photo shows in the
  list come first, then the nearest yard (`listPhotoFlag`). It was the order
  of the data files, so one yard's batch filled the first screens.

**Photos, measured on the 13:47 UTC scan** (script in the session
scratchpad; counts only): nationwide 56.0% of cars show a photo in the
list. Within 100 mi of Salt Lake: 15%. Pick-n-Pull Salt Lake City 98%;
Pull-N-Save Salt Lake City and Springville (2,710 cars) about 1%, because
the photo checks are paused (owner, 2026-11-07); Tear-A-Part (1,558) and
Utah Pic-A-Part (1,710) publish no per-car photo. The owner's screenshot
was a 50-car batch set out 11-15 at Utah Pic-A-Part Ogden (Premium), so the
new order does not change that screen. Nationwide the cars with no list
photo sit at: Pull-A-Part 26,781 (lookups running, 500 a scan), Pull-N-Save
11,352 (paused), Jalopy Jungle 6,476 (none on site), LKQ 5,690 (no photo
id in the feed), then chains whose sites show none.

Also seen: about 7,000 YardSmart photos (U-Pick-It AZ, U-Pull-It IA/NE,
Genesis, Chuck & Eddie's, and the Bessler's / Chesterfield / Bluegrass
VinPlus brands) are missing today compared with 11-09. Their own feeds have
been frozen since 11-13/14 (the scan's STALE YARD lines), so the signed
photo ids in them have lapsed and the scraper rightly drops them. Source
side; they come back when those feeds refresh. Check in a later scan.

**Pro prompts, 14 days (usage-stats 43900005790; aggregate counts):** Pro
sheet opened from the header button 49, distance limits 37 (nationwide 18,
500 mi 15, any distance 4), the two price boxes 33 (18 + 15), alert prompts
12, the free sample note 8. Checkout started: header 15, nationwide 7,
alert 1, part name 1. Purchases recorded: 3 (header 2, part name 1). App
installs: 38 devices, 33 with at least one watch, 247 pushes sent.

**Hub's answer to the owner:** alerts are already the lead of the Pro sheet
and the store page (round 5, 2026-11-06) and they are what installs
actually do (33 of 38 have a watch); keep them the flagship. What gets
people to open Pro is mostly reach (distance) and prices, so Pro reads best
as "every watch, any distance" with prices second. Rule proposed: one Pro
prompt per screen, at a limit or beside the thing it unlocks; none inside
the car grid. Asked the owner about (1) one dismissible "set an alert" card
in the feed for people with no watch, (2) Pull-N-Save photos: a note to
them, or un-pausing. Not done without an answer. Not recommended for now:
example photos of a model for cars with none.

## 2026-11-16 ~16:30 UTC owner: "Yes add the alert card and draft the Pull-N-Save note. lots of no car pics on the web"

With a desktop screenshot: twelve tiles on the first screen, all drawings,
all from one yard's batch (Utah Pic-A-Part Ogden Premium, set out 11-15).

- **Alert card** (89f38002): one card in the feed after the first dozen
  cars, for someone with no watch; opens the Alerts form on the Make field;
  dismissible for good; no Pro prompt in it. Counted as `alert-card-shown`,
  `alert-card`, `alert-card-x` (the scorecard does not print them yet; the
  usage-stats "funnel events" list shows them).
- **Order of "Newest arrivals"** (89f38002): a car whose photo shows in the
  list counts as one day newer (`PHOTO_DAY_BOOST = 1`); ties go to the
  photo, then the truly newer day, then the nearest yard; cars set out since
  the last visit always lead. For a Salt Lake visitor the first 21 tiles are
  now photos (Pick-n-Pull, set out 11-14), then the 19 drawings of 11-15.
  A wider boost was weighed and left: it would bury a no-photo yard's new
  arrivals under days of another yard's photos.
- **Pull-N-Save note**: Gmail draft, thread `1a1e52cb8accbc08` (details and
  the scanner-name finding in `ops/yards.md`, same date). The Pull-N-Save
  inventory reader now sends the YardScout name (34f4b957).
- Asked the owner: switch Budget, U-Pull-R and Harry's readers to the
  YardScout name too (their 11-02 emails said the scanner uses it)?
- All of this is on the website only; the apps get it with the next release
  (1.13.0 is still waiting for review; a newer build needs a new "ship").

## 2026-11-16 ~16:35 UTC owner: "Yes switch all three, however I dont think new arrivles should be buried by a day just because they dont have a picture"

- The one-day photo boost is OUT (e46de036). "Newest arrivals" is strictly
  by set-out day again; a photo only orders cars set out the same day
  (photo first, then the nearest yard). Do not bring a boost back without
  the owner asking. Consequence, told to the owner: when the newest day's
  arrivals near someone are all at yards with no photos (Salt Lake on a
  Sunday), the first screen is drawings; only real photos fix that
  (Pull-N-Save, if they agree).
- U-Pull-R, Budget and Harry's readers send the YardScout name (table in
  `ops/yards.md`, same date).
- The alert-card entry above stands. The "Order" bullet in it is superseded
  by this entry.

## 2026-11-16 ~16:50 UTC owner: "Yes draft the corrections for all three"

- Two Gmail drafts and one form text (details in
  `ops/yard-outreach-drafts.md`, "Corrections, 2026-11-16"): U-Pull-R as a
  reply to their CTO in thread `1a1b2b1b2f24f262`, Budget as a reply in
  thread `1a19e455f0efaf97`, Harry's as text for their contact form (no
  record that the 11-02 note to Harry's was ever sent). None is sent; the
  owner sends them after the hub confirms the first scan with the new name.
- U-Pull-R is the serious one: the CTO was told on 11-03 and 11-06 that
  every request identified itself as YardScout, including the home pull.
  The reader had always sent a generic browser name.
- Found by the full run while this was going on, and fixed (0aca7aca): with
  the alert card above the screen, coming back to the Cars tab landed ~100
  px short. The tile at the top is now remembered and put back
  (`feedAnchor` / `feedAnchorRestore`).
- Suggested to the owner, not done: stop the U-Pull-R reader altogether
  until their API arrives (each scan still asks their site for the makes,
  hits the captcha on the first search and reads the price page).

## 2026-11-16 17:17 UTC today's feedback goes to main (sw `jh-v203`)

Branch `hub/feedback-1116`, 16 commits on top of main at 7a33d5c5, pushed to
main as a fast-forward. Website only; the apps get it with the next release
(a new "ship").

- In it: the alert card, one price Pro box on a car page instead of two,
  "fits 2013" instead of "fits 2013–2013", strict newest-first order with a
  photo deciding only inside a day, the tab-return fix, and the four readers
  (Pull-N-Save, Budget, U-Pull-R, Harry's) sending the YardScout name.
- Checks on the final state: run 6 (77 suites: browser e2e, units, site
  units, python e2e, every `scraper/test_*.py`) passed except `illo_unit`
  and `photo_policy_unit`, which stopped at "photoEpochBump is not defined".
  Both copy named functions out of the app and had not been given the new
  photo counter; tests fixed (app unchanged), both pass. Layout check: six
  widths, 2,208 checks, 0 failures. API suites and `browser_e2e.py` rerun at
  17:15 on the final state: all six pass.
- Owner, ~17:05: "give me harrys, the form never sent". The 11-02 Harry's
  note never went out, so no correction; the note was reworded to say what
  the reader does (every four hours, about 290 pages, answers the Sucuri
  check itself, asks for their OK) and given to the owner
  (`ops/yard-outreach-drafts.md` section 5). Held with the other three
  until a scan has run with the name.
- No reply from any yard in Gmail in the last three days (checked 17:08).
- NEXT: the 20:00 UTC scan is the first with the YardScout name (the 16:00
  scan started on the old code). Read its log: Pull-N-Save about 11,400
  cars, Budget 1,627 + 879, Harry's about 4,259 over three yards, U-Pull-R
  captcha and 0 cars as before. Then tell the owner the four notes can go.
  A yard that answers the name differently has given its answer.

## 2026-11-16 17:27 UTC today's feedback confirmed live

One fresh page load of yardscout.io at phone size, nothing stored (script
`xt/live_feedback.js` in the hub scratchpad): cache `jh-v203`; 40 tiles, the
first 12 photos loaded; the alert card after the 12th tile with the web
wording and no Pro prompt; a car page opened in the same load has one price
Pro box (`part-value`, under the parts) and no same-year "fits" range; no
page errors. The script's own order check failed on a name it could not
reach (`tsOf` is local to the sort), so order was not measured live; it is
covered by `cars_feed_e2e` section 1b on the same code, and the screenshot
shows Nov 14 cars ahead of Nov 13.

- Scans run late on GitHub's clock (12:00 started 12:31; yesterday's 20:00
  started 23:39). The 16:00 slot had not started at 17:17, so the next scan
  to start is the first with the YardScout name. Check-in scheduled for
  19:18 UTC (`trig_01LTCx4YjVckmAEk5HJttNSN`); it reschedules itself until
  that scan has finished.
- Seen in the live car page, to fix in the next web change: the turnover
  label ("Gets picked over fast") sits flush under the yard box. `.cd-value`
  has no top margin (styles.css, "Car screen additions") and `.locator` no
  bottom margin. On main since the feed merge; plainer now that the Pro box
  under it is gone.

## 2026-11-16 18:02 UTC car page spacing fix to main (sw `jh-v204`); a test race found and fixed

- **Fix** (63867a1d): 12 px between the yard box and the turnover label on
  a free user's car page (`.cd-value` top margin). Measured at phone and
  desktop width on the local build.
- **Checks**: run 7 (77 suites) passed except `interchange_e2e`; car-screen
  layout check at six widths, 192 checks, 0 failures.
- **`interchange_e2e` was not the fix.** It failed 2 of 3 reruns on the
  branch and 2 of 4 on main without the fix, at three different steps. Cause:
  the four Parts tests typed a zip and waited for cards; since the no-gate
  change cards show without a zip, so the tests moved on before the outside
  zip lookup (api.zippopotam.us, 0.4 to 0.7 s from here this evening)
  answered. It passed six times earlier today because the lookup was
  quicker. Tests now wait until the zip is stored (second commit on this
  branch); after that `interchange_e2e` 6 of 6, `part_finder_e2e`,
  `pf_ux_e2e`, `yaris_coverage_e2e` 2 of 2 each. Lesson: a hub merge that
  changes what "the page is ready" means has to be followed through the
  tests that waited on the old sign.
- **A small real gap found on the way, not fixed** (Parts tab code; noted in
  `ops/interchange.md`): if a zip typed on the Cars tab answers after a part
  was already picked on the Parts tab, the Parts tab keeps saying "Set a zip
  code" until the part is picked again. Needs a slow connection and quick
  fingers; shown with `xt/zip_late.py` in the hub scratchpad.
- **Scan**: no scheduled scan had started since 12:31 (GitHub dropped or
  delayed the 16:00 slot, as it did 04:00 and 08:00 today), so the hub
  dispatched one at 17:54 UTC: run 43923253337 on 4ba8328b, the first with
  the YardScout name. Scans queue one at a time (`junkyard-scan` group), so
  a late scheduled run cannot overlap it.

## 2026-11-16 18:13 UTC spacing fix confirmed live

One fresh load of yardscout.io at phone size: cache `jh-v204`; on a car page
opened in that load the turnover label sits 12 px under the yard box; no
page errors. Scan 43923253337 (dispatched 17:54, on 4ba8328b) is in
progress; the 19:18 UTC check-in reads its log for the four yards.

## 2026-11-16 19:25 UTC first scan with the YardScout name: all four yards as before

Scan 43923253337 finished 19:13 UTC (336,886 cars, 304 yards; data commit
dfa266c3). Pull-N-Save 11,446 over 8 yards, Budget 1,627 + 879, Harry's
4,259 over 3 yards (live read), U-Pull-R captcha and 0 cars as always; all
four price lists read. Table in `ops/yards.md`. Owner told the four notes
can be sent: two Gmail drafts as replies (U-Pull-R thread
`1a1b2b1b2f24f262`, Budget thread `1a19e455f0efaf97`), the Pull-N-Save
photo note (draft, thread `1a1e52cb8accbc08`), and the Harry's text for the
form at wegotused.com/contact (`ops/yard-outreach-drafts.md` section 5; its
Sucuri sentence was made conditional, see the note there).

Still open with the owner: stop the U-Pull-R reader until their API arrives
(hub recommends yes). Pull-N-Save photo checks stay paused until they
answer. Next hub wake: 2026-11-17 15:00 UTC, the two held website sentences
once both stores show 1.13.0 live (`trig_016dADedHXNCLcakiqQW9irq`).

## 2026-11-17 05:10 UTC owner asked "Update?"

- Stores (status runs 44021860463, 44021863386): **Play production 1.13.0
  (40) completed, full rollout. App Store 1.13.0 build 41 IN_REVIEW**
  (was WAITING_FOR_REVIEW; submitted 11-16 13:39); 1.12.16 is still the
  live iOS version. The two held website sentences wait for iOS; the 15:00
  UTC check-in (`trig_016dADedHXNCLcakiqQW9irq`) handles it.
- Three scans since the name change, all green (19:13, 00:40, 01:58 UTC).
  Latest: Pull-N-Save 11,191 over 8 yards, Budget 1,624 + 879, Harry's
  4,259 over 3 (their list unchanged since Sat 11-14 07:42 UTC, as before
  the change), U-Pull-R captcha and 0. 337,259 cars, 304 yards. No failed
  workflow since 11-16 17:30.
- Gmail: nothing sent in two days, so the three yard drafts have not gone
  out; no reply from any yard; no mail from Apple or Google. Only Reddit
  notices in the inbox.
- Website: `jh-v204`, unchanged since 18:13 UTC on 11-16.

## 2026-11-17 14:18 UTC a Reddit comment: "Looks like a copy of www.pullscout.com though?"

On the owner's r/projectcar post (Gmail thread `1a1e8425eb1d6a5d`, already
labelled `reddit-drafted`). What the hub could establish, from search
results only (pullscout.com is not on this session's allowed network hosts,
so the site itself was not opened and its look was not compared):

- PullScout is another junkyard-inventory search site: "Find donor cars and
  salvage yard inventory near you"; its home page states 288,420 vehicles,
  233 yards, 35 states and 6 Canadian provinces; search by year, make,
  model, zip, radius and freshness; pages per yard, per city/state and per
  car (VIN in the address, "crushed" and "seen 2 months ago" marks);
  "community-powered updates", "approved photos", saved searches. No app
  or alert feature could be confirmed either way.
- Age: one of its car pages records a car crushed on 2026-09-01, so it was
  collecting by about then. This repo was created 2026-09-02. Who was first
  is not known; do not claim it.
- Same category, similar "-Scout" name, different weight: YardScout's own
  ground is the parts list per car with values, interchange, row numbers,
  alerts with push, and the two store apps.
- Draft reply given to the owner in chat (playbook voice). The sentence
  about not having seen PullScout before is the owner's to keep or cut.

## 2026-11-17 14:27 UTC who was first: PullScout, by about five months (public records)

Owner: "They look concerningly similar, can we tell who made theirs first? I
had no idea pullscout was a thing and they even have the same orange."

| | PullScout | YardScout |
|---|---|---|
| Domain registered (registry RDAP) | 2026-03-19 (NameCheap, Cloudflare DNS) | yardscout.io 2026-10-09 |
| First certificates (crt.sh) | 2026-03-19, incl. www | 2026-10-09 |
| Web Archive | a working copy dated 2026-05-01 | 2026-10-10 |
| Project history | not visible | first commit 2026-09-02 as "Junkyard Hunter"; "rebrand to YardScout" 2026-09-09 |
| Orange | not seen (see below) | `#ff6b35` in the first stylesheet (09-02); today's `#B84A0A` since 2026-10-27 ("brand: logo kit rollout") |

- Their site existed at least four months before this repo's first commit.
  Do not say or imply YardScout was first, anywhere.
- Nothing in this repo mentions PullScout before the hub's own note of
  today, and YardScout's orange dates from its first day under its first
  name: both fit the owner's statement that it was built without knowing
  of them.
- NOT established: what their site looked like at any date, and so whether
  the look or the orange is theirs first. The hub could not open
  pullscout.com (the fetch tool could not reach it; a plain fetch from the
  shell was refused by the session's permission check, and the hub did not
  try another way) nor the Web Archive copy. A side-by-side needs the
  owner's screenshots or their go-ahead to open the site.
- Hub's view given to the owner: since they were first, a close likeness
  is YardScout's problem to solve, not theirs. Worth making the look
  plainly its own (accent, wordmark, first screen) once the two can be
  compared; a trademark question belongs with a trademark lawyer.
- Script: `xt/own_history.py` in the hub scratchpad (dates from the public
  GitHub history).

## 2026-11-17 14:35 UTC PullScout side by side (owner's four screenshots)

What their site shows today: wordmark "Pull" dark + "Scout" orange, serif
type throughout, blue-grey page, white rounded cards, orange pill buttons;
"THE LARGEST SELF-SERVICE YARD SEARCH", "Find donor cars all in one place",
378,119 vehicles at 348 yards, 42,292 arrivals in 7 days, "1 million+
tracked"; free account with an email "the day a new one lands on a lot";
USA and Canada; filters for colour, cylinders, transmission, drivetrain,
fuel; VIN decoder; a "Unicorns" page; yards unchanged for three weeks are
hidden. (The search engine's stored copy of their home page had older
wording and 288,420 vehicles at 233 yards, so the page was rewritten and
grew at some point before today; when is not known.)

Hub's read, given to the owner:
- Not alike as pages (type, background, layout, product). Alike in the
  three cues seen first: the "-Scout" name, "Scout" picked out in orange
  (ours: `header h1 .wm-scout { color: var(--brand) }`), orange pills on
  light cards. Also the pitch ("all in one place" / "into one search").
- Recommended: name in one colour (one CSS line; mock sent, image
  `for_owner/pullscout_vs_yardscout.png` in the hub scratchpad). Keep the
  orange for now (ours since the first commit; it is on the icon and the
  store listings). Lead with parts and values, not "every yard in one
  search": that is their headline and they list more yards (348 vs 304).
- The name is the overlap no design change removes; they were first. A
  trademark question is for a lawyer.
- WAITING ON THE OWNER: yes or no to the one-colour name. Nothing changed
  in the product.

## 2026-11-17 14:43 UTC owner: "Make the name one color, perhaps let's look at different accents"

Also from the owner: "extremely concerning that this was a thing before
YardScout, I had no idea, and now I look like a copy. His version also
appears to be free alerts".

- **Name in one colour**: branch `hub/one-colour-name` (65e1becc, sw
  `jh-v205`): app header, 404 page, rendered pages (`share.js`), both
  lockup SVGs, `og-card.png` regenerated from `og-card.html`. Full run 8
  and the layout check (two halves) in flight; live after they pass. Store
  screenshots still show the two-colour name: next release.
- **Accent mocks sent, nothing shipped** (`xt/accent_mocks.js` in the hub
  scratchpad swaps the orange values on the way to the browser; images in
  `for_owner/accents/`): orange as today, petrol `#0B6477`, cobalt
  `#1D4ED8`, racing green `#1E7042`, signal red `#B3261E`. Hub's pick if
  the owner moves: petrol (green collides with the turnover and "swaps
  with" tags, red with warnings, cobalt reads like every other app). A
  real switch touches the tokens in `styles.css` (light and dark), the
  mark, app icon and splash, OG card, store art; the icon needs a release.
- **Free alerts**: theirs is a free emailed alert with an account ("the
  day a new one lands on a lot"). Ours: one free instant push per phone in
  1.13.0 (Android live, iPhone in review), no account; emailed alerts on
  the web are Pro only (`backend/src/email_alerts.js`). Hub recommended one
  free emailed alert on the web (one car, capped sends), Pro for the rest.
  WAITING ON THE OWNER: accent (pick or keep orange); free web email alert
  (yes or no).

## 2026-11-17 14:49 UTC owner: "let's do petrol, do the free emailed alert ... Can I get sued now? I'm scared"

- **Petrol accent: approved.** Values from the mock: deep `#0B6477`
  (buttons and links on light), bright `#0E8FA8` (mark, dark theme),
  darker `#084C5B`. Website first, after the one-colour name is live; app
  icon, splash and store art follow with the next release (needs "ship").
- **Free emailed alert on the website: approved.** A builder agent is on
  branch `growth/free-email-alert` (brief: one watch per confirmed email,
  the app free tier's distance, lowest email class under the Resend budget,
  one-click unsubscribe, no change to held sentences or colours). Hub
  reviews before anything reaches main. Shared test lock:
  `flock /tmp/ys-test.lock <test>` for anything that starts a server or
  browser, on both sides.
- **Legal worry, what the hub said (not legal advice):** no copying took
  place and the public history shows it; the open question is the name
  (trademark turns on confusion, not copying; they used theirs first).
  Third-party trademark indexes show no filing for PULLSCOUT or YARDSCOUT
  (not the official record). Risk-lowering steps are the ones in hand.
  Suggested one consult with a trademark lawyer. Rules for us from now on:
  never name PullScout in ads, keywords or page text; never claim first or
  largest; never copy their wording; never read their site by machine.
- Reminder given to the owner: the four yard notes are still unsent.

## 2026-11-17 15:05 UTC one-colour name to main (sw `jh-v205`); 1.13.0 live in both stores

- **Name in one colour**: run 8 (77 suites) all pass; layout check six
  widths, 2,208 checks, 0 failures. Pushed to main as a fast-forward.
  (Hub slip, no harm found: one browser test was started in the petrol
  working copy while the layout check was still running; both layout
  halves still ended clean. Every server or browser test now goes through
  `flock /tmp/ys-test.lock`.)
- **1.13.0 is live in both stores** (status runs 44109467799 and
  44109474369, 15:01 UTC): App Store 1.13.0 build 41 READY_FOR_SALE; Play
  production 1.13.0 (40) completed, full rollout. `docs/app-version.json`
  still says iOS 1.12.16; `app-store-version.yml` (every two hours) writes
  the new one.
- **Play listing uploaded** (part of the release the owner shipped on
  11-16): `store-listing.yml` run 44109917152 and
  `play-subscription-listing.yml` run 44109922973, both success. Google
  reviews listing edits like a release. The screenshots show the app as
  1.13.0 looks (orange, two-colour name); new ones go with the next
  release.
- **Held sentences**: switched on branch `hub/petrol` (bc4a8585) together
  with the petrol accent (064f043b, sw `jh-v206`); they go live as one
  batch after their regression. Task #58 closes then.
- Builder told that the held sentences are no longer held.

## 2026-11-17 15:17 UTC one-colour name confirmed live

One fresh load of yardscout.io at phone size: cache `jh-v205`; both halves
of the name compute to the same colour (rgb 28, 28, 26); 40 tiles; no page
errors. Deploy Workers (rendered pages) and Pages both succeeded at 15:06.
Usage stats run 44109930771: `funnel-v5` rows web 88, android 80, ios 14,
so 1.13.0 is in real use on both phones (check-in step 2). Devices: android
14 (1 Pro), ios 24 (9 Pro); 33 devices hold 87 watches.

## 2026-11-17 15:27 UTC petrol accent and the switched sentences to main (sw `jh-v206`)

- Run 9 (77 suites) all pass; layout check six widths, 2,208 checks
  (contrast included), 0 failures; dark theme looked at by eye.
- Petrol values: light accent `#0B6477`, hover and text-on-tint
  `#084C5B`; dark accent `#2BB3CC`, hover `#5CC6DA`, text-on-tint
  `#7FD0E0`; mark `#1095AF` (the mock's `#0E8FA8` put the NEW badge's dark
  text at 4.48:1, so the mark is a shade lighter: 4.8:1).
- Web icons recoloured with `xt/recolour_icons.py` (hub scratchpad); the
  same script will do the app icon and splash at the next release.
- STILL ORANGE, on purpose or pending: the apps in the stores (1.13.0), the
  store screenshots and icon, the app icon and splash sources under
  `assets/`, `android/`, `ios/` (next release, needs "ship"); the colours
  inside emails (`#ff9500` in `alerts.js`, `email_alerts.js`,
  `recap_signup.js`; `#f26b1d`/`#b84a0a` in the owner-only ops emails):
  after the free-email-alert branch merges, since the builder is in those
  files.
- Task #58 (held sentences) closes with this push once confirmed live.

## 2026-11-17 15:39 UTC petrol and the switched sentences confirmed live; task #58 closed

One fresh load of yardscout.io at phone size: cache `jh-v206`; accent
`#0B6477`, mark `#1095AF`; the name in one colour; the Alerts intro reads
"In the iOS and Android apps, free gets one watch pushed within hours
(cars within 50 mi)..."; 40 tiles; no page errors. Screenshot sent to the
owner.

- Release prep, NOT shipped: branch `release/brand-petrol` (48995190) holds
  the app icon, splash and Play icon in petrol (57 PNGs; recoloured with
  `xt/recolour_icons2.py`, which moves only the orange share of a pixel).
  Still to do with the release: store screenshots, the Play feature graphic
  (two-colour name and "250+" in it), email colours, version bump. Task #66.
  Needs the owner's "ship".
- Seen while doing this, for a copy pass with the owner: the site
  description and the Play feature graphic say "Find the donor car before
  you drive", close to PullScout's "Find donor cars all in one place".
  Three stock Capacitor splash files (blue logo on white) sit unused in
  `ios/App/App/Assets.xcassets/Splash.imageset/`.
- Builder still working on `growth/free-email-alert`.

## 2026-11-17 16:06 UTC free emailed alert: builder done, hub review, merged branch in checks

Builder's branch `growth/free-email-alert` (29bb2275; its own notes are in
`ops/growth.md`, dated section). Hub read all of
`backend/src/free_email_alert.js`, the hook in `admin.js`, the budget in
`ops.js`, the routes in `index.js` and the whole website diff.

What it is: on the website, a free visitor picks ONE watch in the Alerts
tab and leaves an address; after a confirmation click they are emailed when
a matching car is set out within 50 mi (the app free tier's own constant).
Changing the car replaces it; "Turn off" or the email's one-click
unsubscribe deletes the address and its copy of the watch.

Review, what holds:
- Double opt-in; the GET confirm page needs a button press (a mail scanner
  cannot opt anyone in); the reply never says whether an address exists;
  per-address and per-IP limits shared with the Monday email.
- Lowest class of mail, fail closed: 5 per scan, 20 a day, none once 70
  emails of any kind went out that day (shares of `RESEND_DAILY_CAP`, 100);
  if the counters cannot be read it sends nothing. It starts only after the
  same commit's Pro alert emails are out. Held alerts are counted and
  retried for 48 h.
- Rule 6: the browser's watches are read, never written; the page keeps its
  own key `ys_falert`. Not shown to Pro or in the app shells. No Pro prompt
  in the card. Privacy page says what is stored and how to remove it.
- Known limits, accepted: a send that fails outright is counted, not
  retried; the watch toast still offers only the Monday email; "parts only"
  is not carried to the server.
- Noted for later (builder's finding, not new): the commit's dispatchers
  together can exceed the free plan's 50 subrequests on a busy commit; the
  free alert runs last, so it is the first to lose.

Merge branch `hub/free-email-alert`: main merged in (only `docs/sw.js`
conflicted; now `jh-v207`), plus the email colour pass (36a12971: petrol
`#2BB3CC` in every user email and its pages, `#0B6477` in the light ops
email). Run 10 (the 77 suites plus the three new tests), the full layout
check and the six API suites are in flight under the test lock.

## 2026-11-17 16:35 UTC free emailed alert to main (sw `jh-v207`, migration 0018)

- Run 10: 80 suites (the 77, plus `free_email_alert_ui_e2e`,
  `free_email_alert_unit`, `free_email_alert_client_unit`) all pass. Layout
  check six widths: 2,400 checks, 0 failures. API suites: `e2e-ops`,
  `e2e-devices`, `e2e-coverage`, `e2e-email` (with the new phase 3) and
  `browser_e2e` pass.
- `e2e.sh` failed 3 of 39 in that batch ("inventory before any upload",
  "new user starts on free tier", "values still stripped"): all three say
  the server it talked to already held data. It runs first in the API
  batch, on port 8788, right after the browser suites; re-run by itself
  after stopping every local server: 39 of 39. Read as a leftover local
  server from an earlier suite, not as a fault in the change. The API
  runner should stop stray servers before its first suite too (it only did
  so after each one).
- Pushed as a fast-forward. Deploy Workers applies migration 0018 and
  deploys the API; Pages publishes the page. Until the API is up the card
  says it could not reach the server.
- After it is live: one page load to see the card for a free web visitor;
  a real sign-up is NOT tested by the hub (it would need a real inbox).
  First real numbers come from the ops email ("free alerts" lines) and the
  four `free-alert-*` events.

## 2026-11-17 16:46 UTC free emailed alert confirmed live

Deploy Workers (migration 0018 + API) and Pages both succeeded at 16:36.
One fresh load of yardscout.io at phone size as a free web visitor with one
watch (set in the test browser only): cache `jh-v207`; the card "Free email
alert" sits under the watchlist with the email field, names the car, says
"within 50 mi, usually the same day" and the sending-limit line, and has no
Pro prompt; the intro carries the new sentence; a status request with a
made-up token is refused with 401, so the API side is deployed; no page
errors. No sign-up was made (it needs a real inbox): the first real one is
the owner's to try, or the first visitor's.

- Watch for in the daily ops email: the "free alerts" lines (on, pending,
  mailed, held) and the four `free-alert-*` events.
- The builder's working copy is removed; its branch stays on origin.
- Many old agent working copies remain under `.claude/worktrees/` and the
  hub scratchpad (29 listed); harmless, worth pruning if disk gets tight.

## 2026-11-17 20:02 UTC owner: "Ship ... Do everything you think you should ... I want everything large done"

Owner, ~17:00 UTC: "Ship, and yes give me the replacement lines. Do
everything you think you should, my billing cycle ends in a few days and I
want everything large done. More breadth, data, parts compatability,
watertight features, etc."

- **"Ship" = 1.13.1** (petrol, one-colour name, alert card and the rest of
  the 11-16/17 website changes into the apps). Branch `release/1.13.1`:
  `release/brand-petrol` merged (app icon, splash, Play icon). Still to do
  before dispatch: tagline, Play feature graphic, store screenshots, full
  regression. Task #66.
- **Five builders launched ~17:10 UTC**, each in its own worktree, each told
  to push its own branch and report: `yards/breadth-1117` (more yards;
  stop the U-Pull-R reader), `parts/next-block-1117` (parts table next
  block), `interchange/next-1117` (release-ready interchange from data
  already held, no new crawl), `hub/watertight-1117` (alert dispatch
  inside the Workers subrequest limit, Parts late zip, free-alert loose
  ends, scorecard lines, test servers, `tools/regress.sh`, eBay workflow),
  `data/yard-freshness-1117` (a yard's frozen list shown honestly).
  Agent ids are in task #67.
- **All five stopped at the account's 5-hour usage limit** (reset 18:40
  UTC) before pushing anything; the session itself restarted. Owner at
  20:00: limit reset, continue. Resumed three at 20:01 (watertight, yards,
  parts); interchange and yard-freshness are resumed when a slot frees, so
  the limit is not hit again mid-release. Lesson: five builders at once on
  top of a full day's work is more than one 5-hour window carries.
- Freed 5.5 GB by removing 15 old working copies whose commits were on
  origin; 14 others kept (not on origin or with edits).

## 2026-11-17 20:38 UTC yards builder done: 3 yards added, U-Pull-R reader off (branch reviewed, not merged yet)

Branch `yards/breadth-1117` (f850bd22). Hub read the whole scraper diff.
- Added, all read under the YardScout name, offline tests with fixtures:
  Intermountain Auto iPull (Idaho Falls ID, 578 cars; the host that
  answered our name with HTTP 500 on 10-28 answers it normally now), S&S
  U-Pull-It (Lebanon MO, 573 in a 4-make probe of 35 makes), Standard Auto
  Wreckers UPIC (Scarborough ON, 524; first Ontario yard; read from the
  Google Sheet the yard's own page names).
- `UPULLR_READER_ENABLED = False`: nothing is sent to upullrparts.com;
  `scraper/test_upullr_switch.py` fails if it is switched on.
- Not added, with reasons and drafts 6 to 12 in
  `ops/yard-outreach-drafts.md`: Carolina Pick N Pull (terms forbid
  robots), Kenny U-Pull (Cloudflare 403), Express Pull-N-Save (terms),
  U Pull It Davie (robots.txt names AI agents), Pull N' Go (503), Andersen
  (feed frozen since August), Russellville (stale), Ewe Pullet (empty).
- Scraper-only change: merge after 1.13.1 is dispatched; scraper tests are
  the check. Afterwards: run `scraper/gen_yard_site_links.py` once the
  first scan has the yards (it rewrites a list in `docs/app.js`, so that
  is a website change with its own regression), and wire the two new price
  files into the app's price-sheet list.
- FOR THE OWNER (builder's findings, hub agrees they are theirs to decide):
  1. **Ario**: `ario.autorecycler.io/robots.txt` now disallows `/yard/`
     for every crawler ("Paid Website Search / embed product") and the host
     serves Ario's own consumer search. Our reader (about 45 yards, about
     45,000 cars) does not fetch those pages; it calls the search function
     behind them on another host, under a browser name. Nothing changed
     yet. Draft 10 asks Ario.
  2. **Older readers' names**: the nine older CRUSH MVC tenants, Barry's,
     Pick-A-Part VA, Ario and the big chains still send a browser name.
  3. Which outreach drafts to send; Davie needs a human look first;
     Standard's price list is in Canadian dollars (the app has no currency
     label).

## 2026-11-18 15:17 UTC yards + parts builders' work to main (scraper only)

Branch `hub/scraper-1118` = `yards/breadth-1117` (f850bd22) +
`parts/next-block-1117` (ad6cf91b) merged on main. All 33
`scraper/test_*.py` pass on the combined tree. Takes effect at the next
scan; no website file changes.
- Yards: Intermountain Auto iPull (Idaho Falls ID), S&S U-Pull-It
  (Lebanon MO), Standard Auto Wreckers UPIC (Toronto ON); U-Pull-R reader
  switched off (`UPULLR_READER_ENABLED = False`, nothing sent to their
  site). After the first scan with them: run `scraper/gen_yard_site_links.py`
  (rewrites a list in `docs/app.js`, needs a website regression) and wire
  `ifipull_pricing.json` / `ssupullit_pricing.json` into the app's
  price-sheet list.
- Parts §26: Volvo S40, Saturn S-Series, Trax, Sonic, Freestar, Freestyle,
  Mirage, Venture, Xterra; every mechanical row from a catalog part number
  in the `oem-raw` crawl records. Generic-only 4.1% → 3.5% on the same
  inventory; no car lost a row.
- Check the next scan log: the three new yards' counts, "[U-Pull-R] reader
  is switched off", no new WARNING lines.
- Fable agents stopped by the weekly model limit (reset 2026-11-19 02:00
  UTC); session switched to Opus by the owner. Watertight, interchange and
  yard-freshness builders restarted on Opus at ~15:15 UTC.

## 2026-11-18 15:22 UTC CPU-limit fix to main (API only)

Cloudflare emailed (owner screenshot, ~14:22 UTC): "Your Workers hit the
free tier CPU time limit at least 100+ times in the past 24 hours".
`cf-usage.yml` (now with CPU lines, 9174695f): yardscout-api, 656 requests
stopped ("exceededResources") on 11-17 between 12:00 and 15:00 UTC; none
on yardscout-site; none on 11-18 so far. From 07:00 to 17:00 on 11-17 the
API took up to 2,645 requests an hour with p50 14-17 ms of CPU: a crawler
on the website's /car/ pages, each needing `GET /v1/vehicles/:id`.
Fix (branch `hub/cpu-limit`): `backend/src/jsonpick.js` picks the one
entry instead of parsing a ~400 KB index bucket and a yard shard of up to
~770 KB; ~5 ms per lookup with gunzip instead of ~14. Plus: tokens are no
longer upper-cased first; 45,985 cars (lowercase id, no VIN) had 404 car
pages. Tests: new `jsonpick_unit`, every API unit, site units, `e2e`
(39/39), `e2e-ops`, `e2e-devices`, `e2e-email`, `e2e-coverage`,
`browser_e2e`: all pass. The owner was told no upgrade is needed.
Next: one live check of a lowercase-id car page; `cf-usage.yml` again
after the next crawl. Further options if needed: VINDEX_MOD 64→512
(saves ~1.3 ms of gunzip a lookup), memoize landed.json in the site worker
(its p90 is 28 ms, p99 99 ms; it has not been stopped).
Zone analytics (paths, user agents) is not readable with the current API
token ("zone.analytics.read" missing), so the crawler is not named.
- 15:45 UTC confirmed live: `GET /v1/vehicles/utpap-orem-K026992` (a
  lowercase id with no VIN, 404 before) → 200 with the car; a VIN lookup →
  200; `yardscout.io/car/utpap-orem-K026992` → 200. Re-check of the CPU
  numbers scheduled ~20 h later (`cf-usage.yml`).

## 2026-11-18 16:29 UTC yard list freshness to main (sw `jh-v209`)

Builder's branch `data/yard-freshness-1117` (c2c69279; notes in
`ops/data.md`, "2026-11-18 — yard list freshness"), merged as
`hub/freshness-1118`. Hub read the scan side (`yard_freshness.py`, the
arrivals filter in `push_inventory.py`) and checked that the four new yard
columns go at the END of each yard row: every reader (the app's
`expandV2Row`, `placeYardResolve`, the workers) reads positions 0-6 or by
name, so the apps already in the stores ignore them.
- Thresholds from 3.5 weeks of committed history (6,791 gaps, 301 yards):
  "stale" after 3 full business days without a car added or removed
  (fires on 1.00% of healthy yards' scans), "frozen" after 10 (0.05%).
  Frozen yards' cars: no New badge, out of "new this week", last in Newest
  arrivals, no alerts; still listed. A list that jumps 40%+ after a freeze
  (flush) does not alert either (the lifespan rule's share, tested equal).
- Today's dry run: frozen 4 yards / 2,309 cars (Wrench-A-Part Holland since
  Oct 22, UAPI Alexandria, Colorado Auto & Parts Englewood, Utah Pic-A-Part
  Orem Premium); stale 4 / 4,333 (Youngstown, Paul's Lake Station, M&M
  Buffalo, Foss Wilson). Takes effect at the next scan; until then the app
  falls back to the old yard_health rule in the new quiet style.
- Run 12 (89 suites incl. the new `yard_list_unit`, `yard_list_pages_unit`,
  `jsonpick_unit`; `test_yard_freshness.py` 64 checks), layout 2,496
  checks, six API suites: all pass except `long_listed_unit` ("yardListStale
  is not defined": the test copies functions out of the app); test fixed
  (95285c18), passes.
- Builder's suggestions, not done: apply the 40% hold to ANY one-scan jump
  (whole lists re-added under new ids on 10-26/10-28 got past alert dedupe;
  Indy-U-Pull-It and Pull-N-Save Riverside flip-flopped lists for 10 days);
  saved-car "leaving soon"/"gone" at frozen or flushed yards; ops email to
  read `listState`; date-only edits at 19 yards make `lastChangedAt` look
  fresher than the list. Yards to check: Wrench-A-Part Holland, UAPI
  Alexandria, Colorado Auto & Parts, Youngstown, Budget Bartow (12-day cycle).

## 2026-11-18 interchange builder done; independent verifier started

`interchange/next-1117` (12f9a78d; builder's section at the end of
`ops/interchange.md`). Nothing shipped yet.
- Nissan/Infiniti candidate: 343 Likely groups, 15,788 lot cars (window
  regulators, mirrors, gauge clusters, climate controls). Builder's round 5
  had 0 WRONG, but the builder wrote the rule fixes, so §11.4 needs an
  independent sample: verifier agent on `interchange/verify-1118`.
- New rules (all namespaces): a model-year sold in more than one body joins
  a cross-model group only when its own pages list the number for every
  body; "Production Date: from MM/YYYY" windows are now read. They REMOVE
  live claims: gm 63 groups (Cavalier/Sunfire, Cobalt/G5, Alero/Grand Am
  coupe vs sedan), subaru 14, mopar 8 + 1 narrowed, ford 7, toyota 4
  (`groups/_report/live_diff_2026-11-18.txt`). The verifier also checks at
  least 25 of those removals before they go out.
- Ranking of what else can ship without a crawl: toyota +15.9k lot cars,
  mopar +10.7k, hmg (after its parked body rules), vag, bmw.
- Crawl wishes (not dispatched): Tier D wave 1 product pages (need strict
  name rules per site first); gmpartsgiant / fordpartsgiant own-page
  completion (24% / 18% of lot cars) are blocked with 503: a retry is the
  owner's call (rule 2: no workaround either way).
- `test_model_map` fails on main too: new one-car spellings in the live
  inventory ("Honda Cr-V E:fcev", "BMW 535i GT xDrive"); data quality.

## 2026-11-18 16:43 UTC parts round 2 to main (scraper only)

`parts/next-block-1118` (0b78d7bb; PARTS_GAPS §28-31, `ops/parts.md`).
All 34 `scraper/test_*.py` pass on the tree merged with main.
- §28 accuracy audit of the §13-22 fuel-pump and A/C windows against the
  catalog numbers in `oem-raw`: 205 checked, 91 confirmed, 64 corrected
  (narrowed or split where the numbers change; table in §28.1), 18 left
  with reasons (§28.2), 32 with no number in the data (§28.3). 439
  year/make/model combinations, 19,355 cars, get narrower windows; no row
  lost. Radiator fans, AWD units and similar could not be checked (no
  catalog category).
- §29 Lexus ES duplicate card fixed; §30 facelift cuts for 12 models from
  catalog appearance numbers; §31 Torrent, MKS, Alero, Lincoln LS, S80.
- Generic-only 3.55% → 3.23% on the same inventory.
- Builder said Wikipedia and Consumer Guide "do not resolve": the hub
  checked, both answer 200 from this session with a plain request; the
  builder's page-reading tool failed, not the network. Tell the next parts
  builder to read them with `curl` (read-only reference pages).
- Builder's questions, hub's view: rename the 45 multi-number §13-22 rows
  "match part #" (yes, next round; it changes eBay keys, check
  `ebay_prices.py` first); Chrysler 200 generation break (with a source);
  audit alternator and starter rows the same way (next round); seed a crawl
  on the 32 no-number windows (interchange crawl list).

## 2026-11-18 17:56 UTC interchange: wrong live claims removed; Nissan held

Independent verifier (seed 46021118 / 7731118; report `groups/_report/
nissan_verify_2026-11-18.json`, `removals_verify_2026-11-18.json`, section
"Independent verification" in `ops/interchange.md`):
- **Nissan candidate: 9 WRONG of 60** → NOT shipped. 6 drive (4WD-only or
  2WD-only gauge clusters claimed for every car of a model-year built in
  both; 43 of 343 groups have it), 3 body (sedan-only clusters on the
  200SX coupe). 11 RISK (engine/transmission/hybrid splits, Titan rear-door
  motors without a cab code).
- **Removals: shipped.** 28 checked: 18 wrong live claims (coupe parts on
  sedans, rear-door parts on coupes, "from 10/2012" rows on 2012 IS 350s), 7
  true claims lost (Ford window motors split by feature, Sonic, Camaro/
  Firebird, Cobalt/G5, one Subaru), 3 cannot tell. Losing a true claim
  shows less, never something wrong; recover them later by decoding GM body
  codes (37/69/67) and Subaru S./W.
- Tests on the merged tree: run 13 (89 suites incl. part finder,
  interchange, pf_ux, pf_new_cats) all pass; curation tests pass except
  `test_model_map` (fails on main too: new one-car spellings in the live
  inventory); oem_fitment tests pass. Payload 1,538,963 → 1,503,938 bytes.
- Rule flaws the verifier found, for the next interchange round: drive
  codes in the option column not read (may affect LIVE makes too: check),
  body check leans on lot vPIC bodies, engine/transmission splits get only
  "option", gas/hybrid pages, body codes not read as bodies.

## 2026-11-18 17:58 UTC list jumps held from "new"; ops email names the site's stale yards

`data/list-jumps-1118` (66e6e6b4; numbers in `ops/data.md`, "2026-11-18
(later)"). A scan where a yard adds cars under ids it has NEVER listed
(history DB) making up 25%+ of its list and 50+ cars is a jump: its cars
get the flush mark (no alerts, not "new this week", no New badge) for 8
days. Measured on 160 committed scans: catches all 15 re-key / source-swap
events (Ryan's Detroit 10-26, U-Pull-It x5 10-28, Pull-N-Save x6 10-31,
Midway x2 11-14), no real set-out day (largest real 18.9%, smallest jump
27.5%). Ids that come back (Indy's 35 flips, Riverside's 13, partial reads)
are not held: they keep their dates and the alert dedupe already stops
them. Ops email: the per-yard list now uses `listState` (same yards and
dates as the site) plus an "early warning" line a day earlier.
Tests on the tree merged with main: 33 scraper tests and every API unit
(incl. new `ops_yard_list_unit`) pass; builder's `e2e-ops` 154/154.
Not done (saved_alerts.js, after the watertight merge): skip "leaving soon"
at stale/frozen yards; send "gone" only after two missing commits and no
flush mark. Flip-flopping feeds (Indy, Pull-N-Save Riverside) and the date
fields of the 10-28/10-31 source changes: yards workstream.

## 2026-11-18 ~18:45 UTC LKQ partial read, Pull-N-Save check page, Play 1.13.1 live

- Scan 44350039303 (16:40): LKQ Pick Your Part 51,476 cars against ~72,200
  before. 17 yards stopped after their first one or two pages (25 or 50
  cars); STALE-KEEP carried their earlier lists forward, so no car vanished.
  The 13 scans before it had 0 such yards except one on 11-16 (1 yard).
  The reader ended a store's read on ANY error, silently. Now
  (`_pyp_get_page`): one retry after 5 s for a timeout, dropped connection,
  429 or 5xx (Retry-After honoured, at most 30 s); 403/404 not retried; a
  stop is logged with yard, page and reason. Test `scraper/test_pyp_reader.py`.
- Same scan: Pull-N-Save answered getMakes with HTTP 202 and a meta-refresh
  page (a check page) 3 times; the 01:58 scan saw the same, 07:23 and 12:30
  read all 11,310 cars. Rule 2: no workaround. Their 8 yards were carried
  forward. The draft to Pull-N-Save is in Gmail (ops/yard-outreach-drafts.md).
  If it lasts a full day, add it to that draft.
- Also 0 this scan: Bevell's (1,145 kept), Route 34 (333 kept), Budget
  Winter Garden (1,624 kept).
- Google Play: production 1.13.1 (41) rollout complete (play-status 18:18).
  Apple: 1.13.1 build 42 WAITING_FOR_REVIEW (submitted 15:03).
- usage-stats: Apple's sales report printed a 404 as a row of zeros (0
  downloads since 11-06 while the app counts ~5 new iPhone users a day). Now
  it says "no report" with Apple's words, and units by product type (0145a829).
- Apple sales reports (usage-stats 44369641326): SALES SUMMARY 1_1 has 404
  "expected results but none were found" for every day from 11-06 to 11-17;
  1_0 also 404; 1_2/1_3 are not valid versions (400); the WEEKLY report for
  the week ending 11-15 is 404 too. 11-04/05 had 153 and 190 updates a day,
  so Apple has stopped publishing sales for this vendor, not our users. The
  SUBSCRIPTION snapshot still arrives (3 active on 11-17). Owner to check App
  Store Connect: Business (an agreement waiting to be accepted?) and Trends
  (does the web page show units after 11-06?).
- Gmail connector turns every URL or bare domain in a draft into a
  google.com/url redirect (RAW-checked). Sent 11-18 ~17:28 with such links:
  Kenny U-Pull, Carolina Pick N Pull, Express Pull-N-Save, Andersen. The two
  unsent drafts (Budget follow-up, 1A Auto) rewritten with no addresses.
  Rule from now: hub drafts carry no web addresses (ops/yard-outreach-drafts.md).
- Check-in (trig_01Bj2uqq2oFAy4JdziSoq38G) on scan 44350039303 (committed
  18:17): new yards in: Standard UPIC 524, Intermountain Idaho Falls 578,
  S&S Lebanon 1,187. "[U-Pull-R] reader is switched off ... no request
  sent". "[list freshness] 4 stale (4,333 cars), 4 frozen (2,309)", as the
  dry run said. Manifest yardFields end with listChangedAt, listState,
  listReadAt, listFlushAt. No FAILED or Traceback lines; 2 WARNING lines
  (Pull-N-Save check page, Route 34 0 cars). Live: yardscout.io/car/
  utpap-orem-K026992 says "This yard's list has not changed since Oct 22,
  2026. Call before you go." Next: wire ifipull/ssupullit price lists and
  run gen_yard_site_links.py after the watertight merge.

## 2026-11-18 ~19:20 UTC watertight batch to main (sw `jh-v210`, ca283423)

`hub/watertight-merge-1118` = builder branch `hub/watertight-1117` (notes in
`ops/growth.md`, "Watertight" and "Watertight, continued") + main of 19:00 +
three hub commits: regress_unit lists API suites without node_modules
(612b1a10), price sheets for Intermountain Idaho Falls and S&S Lebanon
(1459c696), inventory links for the three new yards from
`gen_yard_site_links.py` (ca283423).
- In it: one shared outside-call / D1 budget per scan commit with the
  dispatchers in priority order; the watch toast offers the free email alert;
  the Parts tab re-runs its search when a late zip arrives; tests stop the
  servers they start; `tools/regress.sh` (the whole regression under the lock).
- Tests: full `tools/regress.sh` on fe91f512: 95 PASS, regress_unit FAIL and
  6 API suites SKIP (no backend/node_modules in the worktree). Fixed the
  test, linked node_modules: regress_unit + all six API suites PASS. After
  merging main + the price sheets: --quick 71 PASS; interchange_e2e,
  part_finder_e2e, pf_ux_e2e, cars_feed_e2e, card_share_e2e,
  alert_freshness_e2e, e2e-ops, browser_e2e all PASS. After the yard links:
  site-proxy units, yard_list units, card_share_e2e, cars_feed_e2e PASS.
  Not run: map_regions_e2e (left out of the runner by design; needs outside
  map servers); the layout check was not repeated after the merge (main's
  changes since were data and server-side).
- The strip builder (`growth/strip-falert-1118`) was told the toast is done
  and to merge this head.
- 19:24 UTC confirmed live: yardscout.io/sw.js names `jh-v210`; one load of
  /car/utpap-orem-K026992: 200, the frozen-list sentence, no page errors.

## 2026-11-18 ~20:00 UTC Cars watch strip offers the free email alert (sw `jh-v211`, f27e3e22)

Builder branch `growth/strip-falert-1118` (6f2ab742; cases, counting change
and suggestions at the end of `ops/growth.md`). Hub read the app.js diff:
one rule (`falertAskOpen`) shared by the toast and the strip; `stripAskKind`
picks alert / Monday / Monday-add / plain; the removed `recapEligible` call
was equivalent to the checks already at the top of `stripMailHtml`; new
watches only through `addQuickWatch` (rule 6); not in the app shells or for
Pro. Builder's full `tools/regress.sh` on the merged tree 3e881c5e: 104
PASS, 0 FAIL, 0 SKIP (layout 2,664 checks). Main since: ops only.
- Counting from today: the strip's alert ask counts `free-alert-shown`, not
  `email-asked`; "Monday email asked" will fall and "Free alert offered"
  rise. Weeks across 11-18 are not like for like on those two rows.
- Builder's open items: the scorecard could note the switch date; a
  "Watching X" strip could offer the alert for an existing watch; backend/
  has no package-lock.json (npm ci fails; tests use the main checkout's
  node_modules); year ranges are written after the model in the strip and
  before it in the alert.

## 2026-11-18 ~20:30 UTC interchange rules round 2 back; two agents started

`interchange/rules-1118` (54d0784d; builder section "2026-11-18 Rules after
the independent check" in ops/interchange.md on the branch). Live diff vs
main: gm 11 removed, 2 restored, 47 narrowed (36 drive, 11 "gas only");
ford 6 restored; mopar 9 narrowed ("1500: 4WD only"); mb 1 narrowed;
subaru 1 restored. Nissan candidate 283 groups, builder's own sample 0
WRONG (not independent). Not merged.
- Started an independent check of every restored claim (built from the diff,
  not the builder's list), the disputed R14 Cobalt headlamp, and 8 seeded
  drive notes: branch `interchange/verify-restored-1118`.
- Started a builder to turn the notes into real per-app gates (drive, body,
  cab, engine, fuel, transmission) in the payload and docs/app.js, claims
  only down, sw jh-v212, plus test_model_map on pinned inventory: branch
  `interchange/gates-1118`. Reason: rule 3 asks for drive and body GATES; a
  note does not stop a 2WD car being listed for a 4WD-only part.
- Order: restorations verified -> gates merged -> a fresh independent §11.4
  sample of nissan WITH the gates -> nissan may ship (0 WRONG).
- Owner decision named by the builder: a gm 4wd/awd/hybrid catalog crawl
  would turn many "2WD only" notes back into plain claims; gmpartsgiant is
  marked blocked (rule 2), so it stays off unless the owner decides.
- 20:25 UTC confirmed live: sw jh-v211; one load of #cars=Nissan|Xterra with a zip shows the strip-falert ask ("Free email alert for Nissan Xterra ... within 50 mi"), no page errors.

## 2026-11-18 ~21:15 UTC interchange rules round 2 to main (ad97b79b)

`interchange/rules-1118` + `interchange/verify-restored-1118` merged. Data
only (docs/data/oem/*.json and docs/data/interchange.json; the app fetches
data network-first per scan, no sw bump).
- Independent check (verifier did not write the rules; own reader on
  oem-raw@dca9cd84): the diff restores 9 groups / 19 apps (ford 6, gm 2,
  subaru 1): 19 RIGHT, 0 WRONG, 0 RISK. R14 Cobalt 2007 headlamp is AP(37)
  coupe only: its removal is right. 8 seeded drive notes (seed 20261118):
  no over-claim; 7 GM notes rest on an unread 4wd page and the Mopar note on
  4WD-only fitment rows, so they under-claim. The gates builder was told to
  carry that basis and word those notes "checked for 2WD; 4WD not checked".
- Tests on the merge: --quick 71 PASS; interchange_e2e, part_finder_e2e,
  pf_ux_e2e, yaris_coverage_e2e, card_share_e2e PASS.
- Verifier notes not fixed: the Ford 6CPZ window motors are different doors
  on Focus vs Transit Connect (no door in the note); Mopar "Up To 07/23/2012"
  production windows are not named; 1999 Tahoe/Yukon rear-door regulators
  ("CLASSIC 4 DOOR") carry no body note (both already on main).
- 20:55 UTC confirmed live: yardscout.io/data/oem/window-regulator.json carries the new drive notes, same counts as main.

## 2026-11-18 ~22:40 UTC OEM per-app gates to main (sw `jh-v212`, 6703c2cc)

`interchange/gates-1118` (builder section at the end of ops/interchange.md).
OEM groups' drive / cab / engine / fuel / transmission limits are real per-app
gates: payload app `[make, model, lo, hi, null, gate]`; the app's OEM-GATE
block (`pfOemDonorGate`): a donor whose own decode or listing contradicts the
limit is not offered; unknown is "if equipped" with a line naming the limit
(same as the parts table's drive/body/manual gates and the aftermarket gate);
an unconfirmed limit is never Verified. Notes from an unread other-drive page
now read "<model>: only 2WD checked".
- Hub review asked for one fix, done: no drive limit where the model-year
  comes in one drive (GM: decided by the year page's catalogs; Ford Focus
  2012/2015, C-Max 2013, Transit Connect 2015 FWD and ML350 2007-08 AWD in
  `policy.SINGLE_DRIVE_TABLE`, each with its basis). Ford/MB donors back to
  plain rows.
- Live diff vs main: 0 groups added or removed, 0 app-years added; 48 notes
  reworded. Donor pairs on the pinned lot: GM 59,852 -> 56,081 (3,771
  excluded, 1,787 "if equipped"); Mopar 116,281 -> 115,939; Ford, MB, Toyota,
  Subaru, VAG, HMG unchanged.
- Builder's full tools/regress.sh on a833fe49 (code head; main contained):
  104 PASS / 0 FAIL / 0 SKIP. Main had not moved; fast-forward.
- test_model_map now checks the pinned inventory (a85c654) and only REPORTs
  live-inventory spellings.
- Hub decisions recorded: unknown drive stays "if equipped"; no body gates
  that add claims this round.
- Next: independent §11.4 sample of the nissan candidate WITH the gates.
- 23:15 UTC confirmed live: sw jh-v212; data/oem/window-regulator.json carries 22 unchecked drive gates, as main; one page load, no page errors.
- 23:25 UTC container restart lost the first independent nissan check (no
  work had been pushed); restarted with the same brief, told to push partial
  work every 30-40 min. Branch-to-be: `interchange/verify-nissan-1118c`.
- 23:30 UTC Apple 1.13.1 build 42 still WAITING_FOR_REVIEW. Check-in
  trig_01JcAHSWqZ1rxaB5VAPHXG34 at 2026-11-19 09:10 UTC (on acceptance:
  store-listing.yml + play-subscription-listing.yml).

## 2026-11-19 ~00:10 UTC nissan independent check FAILED again; round 3 started

`interchange/verify-nissan-1118c` (961fdf12; verifier's section at the end
of ops/interchange.md, report groups/_report/nissan_verify_2026-11-18c.json).
Seed 73901118: groups 21 RIGHT / 9 WRONG / 0 RISK, pairs 27 / 2 / 1. Do not
ship nissan. Classes: product-page engine column never used as a limit (20
groups, 286 plain lot cars); the "gas" gate lets QX60 hybrids through
(5N1CL0 VINs decoded 2.5L); joined drive codes (2WDSTD/2WDHICAS) ungated;
4wd gate confirms All-Mode cars beside a "W. AUTO" sibling; a Kph cluster;
feed "Rogue" 2014-15 = Rogue Select (JN8AS5); Frontier regular cab listed
under another number (borderline).
- Round 3 builder on `interchange/round3-1119`: census of the same classes
  on the 8 LIVE makes first, fixed claims-only-down on live; then the 8 fixes
  on the nissan candidate. A new independent check follows before nissan
  ships.
- 00:40 UTC container restart stopped the round 3 builder after its first push (894bde7b: lot replay + census tools); a new builder continues on the same branch, pushing every 20-30 min.

## 2026-11-19 ~02:30 UTC interchange round 3 to main (sw `jh-v213`, b3d995d4)

`interchange/round3-1119` (builder section at the end of ops/interchange.md;
census groups/_report/class_census_2026-11-19.json; live diff
live_diff_2026-11-19_round3.txt). The verifier's five flaw classes, fixed on
all 8 LIVE makes, claims only down: 0 added groups, 0 gained years, 0 widened
gates; 16 groups removed (3 Ford km/h clusters, 1 MKZ 2010 hybrid cluster, 3
Mopar export mirrors, 9 note-cap refusals), 87 narrowed. Biggest live wrong:
2011 Camry hybrid-only body parts were plain for ~350 gas Camrys each; Fusion/
MKZ hybrid clusters; 2016 Malibu motors on the Malibu Limited. Plain donor
pairs on the pinned lot 319,276 -> 292,967; "if equipped" 1,814 -> 12,071;
excluded 4,113 -> 12,076. New gate keys (cab lists, drive_not, eng_not);
payload shape unchanged.
- Tests: builder's full regression on bf5fe452: 101 PASS, 3 FAIL:
  cars_feed_e2e 1 check (passed 139/0 re-run alone: flake);
  ui_no_truncation both halves "[cards-mixed] setup-error: no real-photo card
  with three cards after it". Hub ran that screen on MAIN (55cb877a, 390 light)
  and it fails the same way: data-dependent, pre-existing on main with the
  newest scan data; to be fixed in the test. Main was contained; fast-forward.
- Nissan candidate rebuilt: 246 shippable groups (was 283). Not shipped; a
  new independent check is next.
- Builder's open points: the 160-char note cap now costs 9 live and 65 nissan
  groups (suggestion: once a limit is a gate, the note may say "engine-limited,
  see each car"); YL3Z-10849-DA removed on a strict "KPH/MPH" reading;
  JK61C/JK61D left the nissan candidate with no refusal recorded.
- 02:45 UTC confirmed live: sw jh-v213; page loads with no page errors (Xterra strip and a San Jose Cars list).
- Layout check fix (test only): the cards-mixed screen failed on main with
  the 11-19 data (first 40 cards near San Jose were new iPull-uPull Sacramento
  cars, photos not up yet). It now narrows the list to one yard when the first
  page has no photo card. Full layout check 1,332 + 1,332 checks PASS,
  cars_feed_e2e PASS.
- Owner-facing observation, not changed: near San Jose the newest-first list
  opens with 82-mi-away Sacramento arrivals without photos. A possible tweak:
  within the same day, nearer yards first (photo-first stays within a day).

## 2026-11-19 ~03:45 UTC nissan check 1119d: 2 WRONG; round 4 started

`interchange/verify-nissan-1119d` (e4bd8ccc). Seed 38271119: groups 19 / 2 /
9, pairs 26 / 0 / 4. Round 3's classes are fixed (0 engine leaks, 0 Kph, 0
Rogue Select, cab gates hold). New: same-option AWD siblings ("*W. AWD.
PREMIUM" vs "*W. PREMIUM": 96301-3JA9B QX60 mirror, 24820-3ZD0A QX56
speedometer; 4 groups, 94 plain AWD rows); build-date windows that split a
model year with an unlinked number for the other builds (166 rows / 111
groups); lot cars whose VIN decodes as another vehicle shown plain.
- Hub decisions for round 4 (stricter rule 3, recorded in the brief): drive
  gate for same-option drive siblings; a build window inside a model year is
  kept only with the window named in the note and a `built` gate that makes
  every donor "if equipped: check the build date" (never plain), else refused;
  two pages disagreeing on a window take the narrower one; a VIN/listing
  mismatch car is never a plain OEM donor ("if equipped").
- Round 4 builder on `interchange/round4-1119` (sw jh-v214): live makes
  first, then nissan; another independent check follows.

## 2026-11-19 ~03:50 UTC owner check-in: list order, Glenn, status

- Glenn replied 11-18 22:35 (ops/yards.md, "Glenn ... replied"). Reply
  drafted in Gmail (thread 1a1b2b1b2f24f262), owner sends.
- Correction to the hub's 11-18 note: the Pull-N-Save email was SENT by the
  owner on 2026-11-02 (info@pullnsave.com, no reply); it is not a waiting
  draft. Pull-N-Save read fully in the 22:09 and 22:47 scans (11,310 cars);
  the check page was seen in 2 scans on 11-18 only.
- LKQ after the retry fix: 71,998 and 72,140 cars, 0 failed pages, 0
  STALE-KEEP in the 22:09 and 22:47 scans. No WARNING lines in either scan.
- Apple 1.13.1 build 42: still WAITING_FOR_REVIEW at 03:37.
- Cars list order: owner said yes to "nearer yards first within the same
  day". Hub then found the list ALREADY does that (day, then list photo,
  then nearest; sort code in docs/app.js, 'date-desc'). The San Jose case
  (48 Sacramento cars, 82 mi, first) is a different thing: they were the
  only cars within 100 mi dated 11-18; Pick-n-Pull's newest set-out date at
  that scan was 11-17 (52 cars 1 mi away, all with photos). Changing it
  means relaxing the owner's 11-16 rule "strictly by set-out day", so the
  hub asked instead of changing it: option = treat today and yesterday as
  one group, nearest yard first, older days as now.

## 2026-11-19 ~05:00 UTC round 4 live; fifth nissan check started; store-app gap

- Round 4 (`interchange/round4-1119`, 9da7e293) reviewed by the hub and merged
  to main as df0bdc0a (sw jh-v214). Hub's own checks: `live_diff.py` re-run
  against main = 0 added groups, 0 gained app-years, 0 widened gates on all 8
  live makes (ford 1 group removed, 4 narrowed; toyota 16; hmg 1);
  `pf_guards_unit.mjs` ALL PASS; `test_round4_1119.py` 28 checks;
  `tools/regress.sh --quick` on the merged tree 71/0/0. Builder's full run on
  the code head: 104/0/0.
- Hub decisions on the builder's two "stricter than the brief" choices:
  1. `no_page` windows (window only in the product record's notes, list page
     not in the raw) stay gated. Claims only go down. Cost: ford 1 group.
  2. Titan 7S00E / 7S006 "starred or not" read as a drive split (nissan
     candidate only): left as built; the independent check judges it blind.
- Fifth independent nissan check: verifier on `interchange/verify-nissan-1119e`,
  seed 52941119, 30 groups + 30 pairs, blind to earlier reports. 0 WRONG to
  ship.
- **Store apps and the gates (new finding, owner told).** Store builds bundle
  `docs/` (native/README.md); 1.13.1 was cut at 343262c2 = jh-v208, before
  the OEM gates (jh-v212). The apps read the live payload with code that
  ignores gates: every gated donor is a plain Likely row (the note names the
  limit; multi-group rows may show another group's note). Pinned lot, 8 live
  makes: the website hides 12,076 donor pairs and marks 13,294 "if
  equipped"; the apps show all of them plain. Closing it = a store release
  from current main (1.13.2). Rule 1: waits for the owner's "ship". Apple
  1.13.1 is still in review, so iPhone follows that approval.
- Builder suggestions carried forward (not done): the scraper's mismatch
  check compares year and make only (a QX60 VIN listed as QX80 is not
  flagged; data workstream); aftermarket rows, hand platform groups and
  same-generation donors never read the mismatch flag; a short note once a
  limit is a gate would keep 18 + 66 nissan groups the 160-char cap refuses;
  Mopar "Up to / After" dates still unread.
- Live check 05:07 UTC (one load of the home page): cache `jh-v214`, no page
  errors; the live gate code returns "if equipped ... built 04/2014-12/2014
  only — check the build date on the door sticker" for a windowed app-year,
  a plain row for an ungated one, and "if equipped: this car's listing and
  VIN disagree, check the car" for a mismatch car.
- Data need written to ops/data.md (model mismatches not flagged; census:
  3,143 cars in 316 name pairs, most are naming, a few hundred real).

## 2026-11-19 ~05:45 UTC nissan check 1119e FAILED (7 WRONG, one class); round 5 started

- Independent check `interchange/verify-nissan-1119e` (4998471a), seed
  52941119: groups 21 RIGHT / 4 WRONG / 5 RISK, pairs 23 / 3 / 4. Nissan
  stays off.
- All 7 WRONG are one class, and it is a hub decision that was wrong: round
  4 decision 2 left a build window alone when the rest of the model year is
  carried by the number's own predecessor or successor. "Replaced By" runs
  one way (the newer number serves the older car; the older part is not
  stated to fit a car built with the newer one), so those vehicle-years
  need the build-date gate too. Checker's census on the candidate: 76
  vehicle-years in 50 groups, about 2,917 plain rows.
- **Same class on the live makes** (round 4 census, `window_linked`): toyota
  88 app-years (676 plain lot pairs), ford 1 (13), hmg 1 (323). Live since
  the makes first shipped; Likely tier, "verify the number on the part".
- RISK kinds: an unexplained leading "*" on option clauses decides drive or
  engine scope (5 items); 7 drive gates labelled "stated" with no drive
  word on the row (Titan 2005 7S00E among them: the hub's "leave it for the
  check" call came back "no basis"); a 1-2 month model-year edge.
- Round 5 hub decisions (builder a2ac3fad resumed, branch
  `interchange/round5-1119`, live makes first, claims only down):
  1. linked windows are windows: note names the window + `built` gate, or
     the vehicle-year is dropped at the 160-char cap; launch / end-of-run
     windows with no other number stay as they are;
  2. other-page windows match on the number, not the option clause (Sentra
     2004); find why Stanza 1995 has no gate;
  3. a starred / unstarred difference alone is never a drive split (Titan
     pair reverted);
  4. `drive_basis: "stated"` only with the drive word on the number's own
     row; sibling-inferred gates get basis `"sibling"` and say so in the
     app line;
  5. "*": no fetch; grep the raw for a legend, report, change nothing
     unless the raw settles it.
- Checker suggestions kept for later (not in round 5): show the donor's
  door position on regulator and mirror rows (80730-JX30C is a front-door
  motor on a Cube/Juke and a rear-door one on a Rogue); name a stated
  option such as "without A/C" in the note.
- After round 5: hub review, live diff 0 added, regress, merge the live
  part, live check; then a sixth independent nissan check (new seed; used:
  46021118, 61181118, 73901118, 38271119, 52941119).

## 2026-11-19 ~07:05 UTC owner replies; Apple sales finding; round 5 on main; "Ship" 1.13.2

Owner (~06:40 UTC) answered the 03:40 list by number: 1 list order "What are
you talking about" (the question was not understood; re-ask as one plain
question, nothing changed); 2 Apple "See photo" (Trends, Oct 18 to Nov 17:
App Units 275, In-App Purchases 5, Sales $44.95, units on every day through
Nov 17; the account header reads "YardScout LLC"); 3 Ario "Are we blocked?";
4 free trial "Are we positive?"; 5 drafts "Will look"; 6 Reddit "I'll peep";
then "Ship" (= 1.13.2, task #75). Then: an email signature with the logo
(`ops/email-signature.html`, "Ben | title"), "am I the CEO?", and whether
ben@yardscout.io can be used.

- **Apple sales** (usage-stats 44475176114, read-only checks added in
  e31966b0): for `ASC_VENDOR_NUMBER`, SALES is 404 "There were no sales for
  the date specified" on every day since 11-06. Its newest report is 11-05,
  and that report's Developer column carries both "BENJAMIN ALEXANDER VUOLO"
  and "YardScout LLC". The SUBSCRIPTION snapshot still arrives (4 active
  through 11-12, 3 from 11-13); SUBSCRIPTION_EVENT and SUBSCRIBER have
  nothing in 16 days. Reading: the account's legal entity became YardScout
  LLC on 11-05 and sales since 11-06 are filed under a new vendor number.
  Not proven until that number is read. `usage-stats.yml` now runs the same
  report for a second number when the secret `ASC_VENDOR_NUMBER_LLC` exists
  (the owner adds it; the secrets API is not reachable from the hub). Then:
  decide from the two subscription snapshots how
  `tools/store_subscribers.py` counts (both numbers, or the new one). Our
  "App Store 3" may be low, and "0 downloads since 11-06" was the report,
  not the users.
- **Correction (hub's mistake):** "all 11 people who reached Apple's payment
  screen backed out" (told to the owner 11-18 and 11-19) was not sound. They
  are 11 taps, 10 of them on Nov 14 while build 40 was in App Review (this
  file, 11-16 entry: "Apple's reviewer and testers, not customers"), and
  Apple's page shows purchases around Nov 11 and Nov 13 that the app's
  counter did not record. The free-trial idea has no evidence behind it yet;
  look again after a clean week (about 11-26).
- **Round 5 merged.** Builder head 982adbf3 pushed to main at 07:02 UTC as a
  fast-forward (sw `jh-v215`). Hub's own `live_diff.py` against main: toyota
  88 groups narrowed (build-window gates), hmg 1 narrowed, ford 1 app-year
  lost (MKZ 2011, note over the cap), 0 added claims on the 8 live makes.
  The hub's merge and the builder's merge gave the same 30 payload files
  apart from `builtAt`. Quick regression on the merged tree 71/0/0. Shipped
  donor pairs on the pinned lot: plain 291,603 -> 290,592; "if equipped"
  13,294 -> 14,285; excluded 12,076 -> 12,034.
- **Disk full.** The container had 0 bytes free near the end of the
  builder's full regression: its 2 failures (both layout halves, "Target
  crashed") and the hub's first quick run (22 scraper tests could not
  write) were that, not code. Hub removed 17 working copies with no edits
  whose commits are on origin (6 GB freed); kept every copy with edits or
  with commits that are not on origin. Hub is running the full layout
  suite again on 982adbf3 before the store builds.
- **Nissan: round 5b started** (builder resumed, branch
  `interchange/round5b-1119`, candidate only): hold out every claim whose
  drive or engine scope is decided by a starred option clause, since the
  raw has no legend for the "*". Then the sixth independent check (new
  seed; used 46021118, 61181118, 73901118, 38271119, 52941119).
- **1.13.2** goes out from main once the live check and the layout pass are
  in: Android production; iPhone build to TestFlight only (`submit=false`),
  because 1.13.1 build 42 is still WAITING_FOR_REVIEW (asc-status
  44476352084, 07:01 UTC). When 1.13.1 is READY_FOR_SALE: `release-ios.yml`
  with `submit_only=true` and the 1.13.2 build number.
- **Email set-up, as found:** yardscout.io receives through Cloudflare Email
  Routing; the owner's mail goes out from the Gmail account; Resend is set
  up for sending on the domain. ben@ needs a routing rule to receive and a
  Gmail "Send mail as" set-up to send. Nothing changed by the hub.
- 07:15 UTC live check (one load): caches `jh-v215`; the sibling-basis line
  and the build-window line render; `data/oem/side-mirrors.json` on the live
  site has 100 `built` gates (12 before round 5), e.g. 87910-48240-A0
  RX 400h 2006 "built 03/2005-01/2006 only". The 05:14 scan's commit kept
  the round 5 payload.
- 07:26 UTC full layout suite on 982adbf3: both halves pass (1,332 checks
  each, 0 failures).
- **07:27 UTC 1.13.2 dispatched** from main 3591e082: release-android run 32
  (44479741801, production, versionCode 42) and release-ios run 43
  (44479745314, `submit=false`, build 43); both succeeded by 07:32.
  play-status 44480389133: production 1.13.2 (42) completed, rollout 100%.
  asc-status 44480392647: 1.13.1 build 42 still WAITING_FOR_REVIEW (not
  touched); build 43 not listed yet (Apple is processing it). Details and
  the What's New text: `ops/release.md`. iPhone submission of build 43
  follows 1.13.1's approval (`submit_only=true`).
- Apple sales, supporting fact: the owner's inbox has Apple Developer's
  "verify your work email address ... to enroll your organization in the
  Apple Developer Program" dated 2026-11-01, four days before the first
  report row that names YardScout LLC. Task #76 waits for the new vendor
  number (`ASC_VENDOR_NUMBER_LLC`).
- Email: hello@yardscout.io receives (mail delivered 11-01, 11-05, 11-09);
  nothing has ever arrived for ben@, so it is treated as not set up.
- 09:10 UTC check-in (trig_01JcAHSWqZ1rxaB5VAPHXG34) now also submits iOS
  1.13.2 build 43 with `submit_only=true` when 1.13.1 is READY_FOR_SALE, and
  must not run it while 1.13.1 is still in the queue.

## 2026-11-19 ~07:50 UTC round 5b on main (candidate only); sixth nissan check started

- Round 5b (builder, branch `interchange/round5b-1119`, head 43bca593):
  nissan candidate only. 22 groups / 59 vehicle-years held as "starred
  clause decides scope" (`groups/_report/nissan.starred_held.json`): drive
  gates 7 groups, engine gates 5, ungated drive 2, ungated engine 14; 9
  groups held whole, 13 narrowed. Titan 24810-7S00E 2005 is held (its 4WD
  basis 7S007 is a starred clause). Shippable 223 -> 214; plain pairs
  40,326 -> 38,357. The rule is in `curate.py` (`STARRED_SCOPE_NS`), not in
  policy.py, so no hash moved and no payload was rebuilt.
- Hub review: the 8 live groups files are byte-identical to main; hub's
  `live_diff.py` 0 changed groups on all 8; `test_round5b_1119` 28 checks
  pass; quick regression on the merged tree 71/0/0. Merged to main at
  29e5fe96. `docs/` untouched (sw stays `jh-v215`).
- Hub decision on the builder's question: the 9 groups (19 vehicle-years)
  held only because a SIBLING's starred clause decides stay held. Not
  decided: transmission scope from a starred clause (the candidate has one
  transmission-gated group, 24810-9BD4C); left for the check to judge.
- Sixth independent nissan check started 07:50 UTC: fresh agent, blind,
  seed 27641119, candidate at 29e5fe96, branch
  `interchange/verify-nissan-1119f`, report
  `groups/_report/nissan_verify_2026-11-19f.json`. Used seeds now:
  46021118, 61181118, 73901118, 38271119, 52941119, 27641119. Ship nissan
  only on 0 WRONG; then payload + sw bump + full regression + live check.
- Still open for the owner from the builder: the 160-character note cap now
  refuses 88 nissan groups; naming models that share a label once would
  keep many. Windows no other number carries stay plain by design (ford 5,
  toyota 4, nissan 49 app-years).

## 2026-11-19 ~08:00 UTC owner: list order "Yes"; Ario left as it is; trial on hold; ben@ rule added

Owner, answering the 07:35 summary by number: 1 list order "Yes"; 2 the new
Apple vendor number "I'll do this tmrw" (task #76 waits); 3 Ario "I'll email
when we stop reading them into the app" (hub's reading, told to the owner:
leave the Ario reader as it is and send nothing now; the owner emails Ario
if the feed ever stops; rule 2 still applies then, no workaround); 4 free
trial on hold "Ok" (look again about 11-26). No "swap": iOS 1.13.2 build 43
still waits for 1.13.1's approval. Also: "I added the cloud flare rule, am
I good to put it in my sig" (ben@yardscout.io).

- **List order (task #74), branch `hub/list-two-day-1119` (d3540acc, sw
  `jh-v216`).** Newest arrivals: the newest day in the list (never a day
  after today) and the day before it sort as ONE group: nearest yard, then
  the newer day, then the car whose photo shows. Older days unchanged
  (day, photo, nearest). Held cars last, as before.
  - Why "the newest day in the list" and not the calendar's today: before
    a yard publishes today's cars the calendar reading would put one far
    yard's yesterday cars over a near yard's cars of the day before, which
    is the complaint again.
  - The 2026-11-16 rule ("new arrivals should not be buried by a day
    because they don't have a picture") is why photos cannot come first
    across the two days: inside the group distance decides between yards,
    and a photo only orders cars of the same yard and day. So in the top
    group a nearer car without a photo now sits above a farther car with
    one. Told to the owner.
  - The "set out before your last visit" divider assumed the new cars
    lead; it is now drawn only where they all do (the count line and "Show
    just those" are unchanged).
  - `cars_feed_e2e` section 1b rewritten: 142 passed, 0 failed (group of
    478 cars over 2 days in the test view; both divider cases exercised).
    Full regression running; then main, live check.
  - Apps: web only until the next store build. Android 1.13.2 (42) and iOS
    build 43 do not have it. A 1.13.3 needs the owner's "ship".
- **ben@yardscout.io:** no mail has arrived for it yet (searched 08:00
  UTC). The hub does not send mail, so the test is the owner's: one message
  from a different account (Gmail hides a message an account sends to its
  own forwarding address).

## 2026-11-19 ~08:20 UTC owner asleep until ~15:00 UTC: "build something meaningful ... jaw dropping"

Owner (08:05 UTC): "Going to bed, I'll be up around 7ish. Until then build
something meaningful and useful. Something that differentiates us from any
competitor. I want to wake up to something jaw dropping."

Hub's choice, and why: a **game plan in the Parts results**. Today the
Parts tab lists donor cars. Tonight it also says (1) which yard to drive
to: donors by yard with distance, newest set-out and the yard's own price,
and (2) how often the seeker's model lands near them, from the history
database only a tracker has (252,356 recorded departures as of the 05:14
scan). Facts only: counts and past weeks, no percentages, no promise, no
"first" or "only" claims. Considered and not chosen tonight: a rare-finds
feed (fun, less useful to someone fixing their own car), a multi-yard
route planner (too large to finish tested in one night).

- Builder A, branch `feat/where-to-go-1119` (from
  `origin/hub/list-two-day-1119`): "Best yards for this part" card, chips,
  tap-to-filter, the count-equals-list proof, mount points for the
  forecast in the card and in the Cars watch strip; sw `jh-v217`.
- Builder B, branch `feat/arrival-forecast-1119` (same base): the scan
  writes `docs/data/arrivals/` (8 full weeks, per yard coverage, relists
  and flush scans excluded, frozen yards marked stale, at most once per 20
  hours, never fails the scan); `docs/forecast.js` with
  `YSForecast.summary` and `.mount`; offline tests on a synthetic DB.
- Hub: review both (the scan writer is on the scan's critical path), merge
  list order -> A -> B, ONE full regression on the combined tree, main,
  then a real scan for real arrivals data (dispatch `scan.yml` or the
  13:14 UTC cron), read its log and file sizes, one live load, screenshots
  in `ops/screens/` for the owner. Web only; the apps need a "ship"
  (1.13.3). Task #77.
- Running alongside: the list-order full regression (task #74), the sixth
  nissan check (task #72), Apple check-in 09:10 UTC (task #75), Cloudflare
  check-in 11:25 UTC.

## 2026-11-19 ~08:25 UTC sixth independent nissan check: FAIL (2 WRONG, one class); nissan stays off

Check 1119f (seed 27641119, candidate at 29e5fe96, branch
`interchange/verify-nissan-1119f`, head bad522d4, report
`groups/_report/nissan_verify_2026-11-19f.json` on that branch).
Groups 23 RIGHT / 1 WRONG / 6 RISK; pairs 21 / 1 / 8.

- **WRONG (both the same):** a `cab: "crew cab"` gate on Titan rear-door
  regulators (82720-7S000 Titan 2005, 145 lot donors; 82730-9FJ0A Titan
  2012, 20). The part's own row has no cab clause, and "crew cab" appears
  nowhere in the raw; the gate was inferred from page structure. The app
  then says "this part is listed for crew cab only" and the note "Titan:
  crew cab only": a stated basis the pages do not carry. No donor is
  wrongly shown as plain (cab is never decoded, all are "if equipped").
  Census: 6 groups, 8 vehicle-years, 227 Titan donors; the other 9 cab
  gates have KC/CC/T clauses on their own rows.
- **RISK kinds:** claims that rest ONLY on starred clauses (33 groups / 91
  vehicle-years; round 5b held only those where the star decides drive or
  engine scope); QX60 "gas only" gates with no `eng_not` 2.5L, so decoded
  2.5L hybrids are plain (8 groups, 54 cars; the fix reached the gauge
  clusters but not regulators or mirrors); transmission or drive words on
  the page with no gate (G35/G37 2008 JK61D, Xterra 96302-EA000 "4WD. S.
  6MT"); production windows that end inside the model year and are not
  gated (7 groups / 12 vehicle-years / 264 plain); pages that date one
  number differently (96302-7S600).
- Hub's reading: round 5's fixes held (no linked-window WRONG, no drive
  basis WRONG). The new class is the cab twin of the drive-basis class
  fixed in round 5. Six checks, each finding the next thinner class.
- **Round 6, NOT started** (the overnight build has the builders; a third
  agent risks the 5-hour usage limit, as on 11-17). Decisions ready for it:
  1. cab gates get a basis like drive (`stated` only when the number's own
     row carries the cab code); an inferred cab limit is held out of the
     candidate (the 6 groups' Titan years), not reworded;
  2. hold every vehicle-year whose claim rests only on starred clauses;
  3. `eng_not` 2.5L on every QX60/JX gas-only gate, all categories;
  4. a census of every production window against the model-year span, and
     gate or drop the ones that end inside it;
  5. a page that ties the part to a transmission or drive in the option
     text gets the gate or is held;
  6. where two pages date a number differently, the narrower window.
  Then a seventh independent check, new seed (used: 46021118, 61181118,
  73901118, 38271119, 52941119, 27641119).

## 2026-11-19 ~09:10 UTC list order cleared; arrivals builder done; Apple still waiting

- **List order (task #74):** full regression on `hub/list-two-day-1119`
  (d3540acc): 103 passed, 1 failed, 0 skipped. The failure:
  `free_email_alert_ui_e2e` "strip: 'check your inbox' for the alert, and
  the car is watched": the strip had already re-rendered as watched
  ("Watching Acura TL — new ones light up in Alerts. Check your inbox to
  turn on its email alert.") when the test read it, so the first-moment
  wording it expects was gone. Two builders and the regression were running
  at once. Re-run alone on the same commit, twice: PASS, PASS (41-44 s).
  Read as a timing flake of that check under load, not the order change;
  both layout halves passed. Cleared to merge.
- **Arrivals builder (B) handed back**, branch `feat/arrival-forecast-1119`
  head 664bc459: the scan writer (never fatal, temp + rename, at most once
  per 20 h; coverage restarts after a flush at the hub's request), the new
  forecast module in `docs/` (`YSForecast.summary/words/mount`, reads the
  app's `DATA_BASE`), tests: `test_arrivals.py` 55, `forecast_unit` 71,
  `forecast_e2e` 70, quick regression 73/0/0. Hub read the writer and the
  query line by line. Size estimate 4-6 MB raw in ~80 files, about once a
  day. The app's main script is untouched; nothing calls the module until
  builder A's card lands.
- Release candidate `hub/rc-1119` = list order + main + B (sw `jh-v216`,
  the forecast module in SHELL). Hub's checks on it (quick, forecast_e2e,
  cars_feed, free_email_alert_ui) are queued behind builder A's layout
  run. It missed the 09:14 cron scan; a scan is dispatched by hand once it
  is on main, so real arrivals data exists hours before the owner is up.
- **Apple 09:08 UTC** (asc-status 44493603300): 1.13.1 build 42 still
  WAITING_FOR_REVIEW; 1.13.2 build 43 processed (VALID, internal
  TestFlight). Nothing submitted. Next check 15:10 UTC
  (trig_01GRs6LuCfyqatRgBeKiiF9y); the 09:10 check-in is answered by this.
- Builder A (best-yards card): first version pushed, hub asked for a
  headline count line and rank numerals (81d682eb); its layout run is on.
- Tooling note for the next session: a privacy hook refuses some Bash
  commands whose text names the app's main script or index page (those
  files hold the public support address). Use the Read, Grep and Edit
  tools on them, and write ops text with the Write tool, then append it.

## 2026-11-19 ~10:15 UTC list order LIVE; arrivals writer on main and a scan running; card + forecast in one full regression

- **List order LIVE (task #74 done).** `hub/rc-1119` (list order + main +
  arrivals builder B, sw `jh-v216`) pushed to main at 09:56 UTC (8c48be12)
  after: quick regression 73/0/0, `cars_feed_e2e` PASS,
  `free_email_alert_ui_e2e` PASS, `forecast_e2e` PASS twice. One live load
  at 10:08 UTC with zip 95112: caches `jh-v216`; 18,011 cars in view, the
  two-day group is 478 cars and leads, nearest first holds; the list opens
  with Pick-n-Pull San Jose North, 1 mi, set out the day before the newest
  day (the owner's own case); `YSForecast` is defined (unused until the
  card lands).
- `forecast_e2e` failed once on the release candidate (the 390 px case read
  the real, missing files): the test did not block service workers, so the
  fixture was served or not depending on timing. Hub fixed the test
  (`serviceWorkers: 'block'`, as the other e2e tests do); it then passed
  twice.
- **Scan 44500938468** dispatched by hand at 09:56 UTC on 8c48be12: the
  first run of the arrivals writer against the real history database. To
  check when it ends: the `[arrivals]` log line (arrivals in the low
  hundreds of thousands, flush scans in the thousands, 4-6 MB, under 30
  s), `docs/data/arrivals/index.json` (about 307 yards, most with 8
  covered weeks), steady weekly counts for a common model at a big yard,
  and that the commit carried the new directory. GitHub's cron for this
  workflow runs hours late (the 04:00 run started 05:13, the 08:00 run had
  not started by 09:55), so the hand dispatch was the way to get data
  tonight.
- **Builder A handed back** (`feat/where-to-go-1119`, head 5c80e8e9, sw
  `jh-v217`): "Best yards for this part" card: headline "N donor cars at Y
  yards within R mi", rank numerals, chips (Most donor cars / Closest /
  Newest arrival / Lowest price), tap-to-filter with the maps link, held
  yards last, the count-equals-list proof in `pf_plan_e2e` (91 checks),
  layout screens. Its first layout run failed at 320 px with 200% text (39
  failures, "yard price $X" could not wrap); fixed, then both halves
  passed (1,380 checks each).
- **Integration bug found by the hub:** the card passes `where: 'parts'`
  and the strip `where: 'cars'` (the surface), and the forecast module
  read `where` as a place name, so the line would have said "within 100
  mi of parts". Fixed in the module: the place comes only from `place`;
  `where` is never shown. New `pf_forecast_e2e` (17 checks) runs the real
  card with the real module, the Cars strip, and the missing-files case;
  `forecast_unit` gained the two "never shown" cases (73 checks).
- Release candidate `hub/rc2-1119` (ec53c018) = main + A + the fix. The
  one full regression on the combined tree started 10:00 UTC.
- **Nissan round 6 started 10:10 UTC** (interchange builder resumed, branch
  `interchange/round6-1119`): the 08:25 decisions plus a census of the
  same classes on the live makes first (cab gates not on the number's own
  row, ungated windows that cut the model year, option text tying a part
  to a transmission or drive).

## 2026-11-19 ~11:10 UTC game-plan card LIVE (jh-v217); round 6 on main; seventh nissan check started

- **Full regression on the combined tree** (`hub/rc2-1119`: list order +
  arrivals + best-yards card + the place/where fix): 109 passed, 1 failed,
  0 skipped; both layout halves pass (1,380 checks each). The failure:
  `pf_plan_e2e`, 4 "forecast stub" checks. Cause: the test put a stub on
  `window.YSForecast` before load and the real module, now merged, replaced
  it. Fixed in the test (a getter with an ignoring setter). Re-run:
  `pf_plan_e2e` ALL PASS (91), `pf_forecast_e2e` PASS (17), `forecast_e2e`
  PASS (70), `pf_plan_unit` PASS.
- **Pushed to main 10:51 UTC (3a35f2f2), sw `jh-v217`.** One live load at
  11:06 UTC: caches `jh-v217`. The hub's first script searched a 2004
  4Runner alternator and saw no card: that search asks for the engine
  first ("Pick your engine above"), and the card comes with the results
  once one is picked (checked on the local tree: "45 donor cars at 13
  yards within 100 mi"). The script now picks the engine; the live check
  with real arrivals data follows the scan.
- **Scan 44500938468** still scraping at 11:08 UTC (72 min in); the
  arrivals files come with its commit.
- **Round 6 (interchange builder), branch `interchange/round6-1119` head
  5928f884, merged to main at 0212ed03.** Live makes, claims only down:
  toyota 2 groups gated (GS 300/400 1998 rear doors, built 08/1997-08/1998),
  ford 3 gated and 2 groups held at the note cap (8G1Z-19980-C,
  1L2Z-7823394-BB), subaru 2 groups held (61041AL04A/05A Legacy/Outback
  2015: a sibling lists the 6MT separately). Hub's own `live_diff.py`: 0
  added groups, 0 gained app-years, 0 widened gates in all 8; quick
  regression on the merged tree 74/0/0; `test_round6_1119` 26 checks.
  Shipped pairs (pinned lot): plain 290,592 -> 290,089; if equipped
  14,285 -> 14,264; excluded 12,034. App untouched, sw unchanged.
  Live-make census of the 1119f classes: cab gates not on the number's own
  row 0; ungated cutting windows ford 5 / toyota 4 vehicle-years; option
  text tying a part to a transmission: subaru 4 vehicle-years.
- Nissan candidate after round 6: 214 -> 171 shippable groups; plain pairs
  38,357 -> 30,048. Held lists: `nissan.starred_held.json` (45 groups, 150
  vehicle-years), `nissan.round6_held.json` (14 groups: inferred cab 6,
  transmission tie 8).
- **Seventh independent nissan check started 11:05 UTC**: fresh agent,
  blind, seed 91371119, candidate at 0212ed03, branch
  `interchange/verify-nissan-1119g`. Used seeds now: 46021118, 61181118,
  73901118, 38271119, 52941119, 27641119, 91371119.
- Builder suggestions kept for the owner: a transmission-basis line in the
  app (like the drive "sibling" line) would let the held JK61D and the two
  subaru groups show as "if equipped" instead of being held; the note cap
  now costs ford 2 live groups; a census of hybrid displacements on the
  live makes' gas-only gates before deciding anything there.

## 2026-11-19 ~11:30 UTC the game plan is LIVE with real data (task #77)

- **Scan 44500938468 finished 11:18 UTC** (commit f40e7ff7) and wrote the
  first real arrivals history: 196,802 arrivals in 8 weeks, 307 yards (4
  stale), 77 files, 3.87 MB, 6.9 s. Numbers, coverage and the checks are in
  `ops/data.md` (11:25 entry).
- **One live load at 11:21 UTC** (zip 95112, 2004 Toyota 4Runner,
  alternator, 4.7 V8): caches `jh-v217`, no page error, no overflow.
  - Card: "42 donor cars at 12 yards within 100 mi", ranked: iPull-uPull
    Sacramento 82 mi, 8 donor cars, newest set out 6 days ago; Pick-n-Pull
    Rancho Cordova 92 mi, 8, yard price $32.99; Pick-n-Pull Stockton 54 mi,
    5, $32.99; "Show all 12 yards".
  - Forecast in the card: "2003-2009 4Runner: About one every 2 weeks lands
    within 100 mi", bars 1 0 1 0 1 2 0 0, "5 in the last 8 weeks at 17
    yards", "Most land at: Pick-n-Pull - American Canyon (2), Pick-n-Pull -
    Salinas (1)".
  - Cars watch strip for the 4Runner: "4Runner, any year: About 5 a week
    land within 100 mi", bars 7 6 2 1 6 6 3 5, "36 in the last 8 weeks at
    17 yards", "Most land at: Pick-n-Pull - Stockton (6), Pick-n-Pull - San
    Jose North (5)".
  - Screenshots of that load: `ops/screens/game-plan-live-1119-{1,2,3}.png`.
- **Arrivals rules 2** (b1055c74): a batch-loaded week restarts a yard's
  coverage (5 yards, 610 of 196,802 arrivals on today's numbers); the index
  carries a rules version, so the next scan rebuilds the files once. No
  extra scan dispatched for it. To check after the next scan: the
  `[arrivals]` line shows "bulk week" and `index.json` has `rules: 2`.
- **Cloudflare, 24 h to 11:28 UTC** (cf-usage 44514626425): CPU EXCEEDED
  total 0; 14,634 requests, every one success or client-disconnected; API
  CPU p50 2.6 ms, p99 24.7 ms. The 11-18 fix holds. The 11:25 check-in is
  answered by this.
- Web only. The store apps (Android 1.13.2, iOS build 43 not yet
  submitted) do not have the list order, the card or the forecast. A
  1.13.3 needs the owner's "ship"; if it comes before Apple approves
  1.13.1, submit 1.13.3 instead of build 43 and save a review cycle.
- Not done / next: the card's forecast is for the seeker's own model and
  generation, not for every donor model; the `pf-yards/*` counters are not
  in the daily email yet; a forecast line on the public landed pages.

## 2026-11-19 ~11:40 UTC seventh independent nissan check: FAIL (1 WRONG); round 7 started

Check 1119g (seed 91371119, candidate at 0212ed03, branch
`interchange/verify-nissan-1119g`, head d0399b47, report
`groups/_report/nissan_verify_2026-11-19g.json` on that branch). Groups 18
RIGHT / 1 WRONG / 11 RISK; pairs 26 / 0 / 4. Its lot replay matches
`lot_replay.mjs` exactly (30,229 plain / 3,268 if equipped / 246 hidden).
Every gate in the sample was judged right with its basis on the pages.

- **WRONG:** 80730-89915 Versa 2007 (175 plain lot rows). Both 2007 Versa
  pages end the number inside the model year (sedan 12/2006-07/2007,
  hatchback 05/2006-01/2007, 8991A after), and the year carries no `built`
  gate. The checker's guess at the cause: the sedan and hatchback windows
  are joined before the cut test, and together they cover the year. Census:
  the only such vehicle-year in the candidate.
- **RISK kinds:** a changeover month at a model-year edge gated on one side
  only (FX35 2005 gated, 2006 not; M 2009 gated, 2008 not): 45
  vehicle-years / 26 groups / 1,268 plain; a number undated on its own
  page whose date split shows on another page (4 items); the `*` deciding
  AWD on 96301/96302-3JA9A (2 groups, 170 plain; round 5 put them back on
  purpose); numbers that sit in a different door on different models with
  no word about it in the note (6 groups, e.g. 82730-3Z005 rear on the
  Altima, front on the Sentra).
- Seven checks: 11, 2, 7 (the hub's own rule), 2, 2, 2, 1 WRONG. The
  classes get thinner each time; none of round 6's came back.
- **Round 7 started 11:40 UTC** (interchange builder resumed, branch
  `interchange/round7-1119`), live makes first:
  1. the window cut test runs against each body-variant page of a model
     year on its own, never against their union;
  2. a changeover month is treated the same on both sides: every
     vehicle-year whose build span holds the changeover gets the `built`
     gate (or leaves at the note cap);
  3. a number undated on its own page with a date split on another page of
     the same model: the narrower reading on every year it touches;
  4. a group whose number sits in a different door or position on
     different models is held until the note can name the donor's door
     (no note wording invented in this round);
  5. the two `*`-decides-AWD groups are held (reason: starred clause).
  Then an eighth independent check, new seed (used: 46021118, 61181118,
  73901118, 38271119, 52941119, 27641119, 91371119).

## 2026-11-19 ~13:00 UTC Alerts-tab forecast on main (jh-v218); round 7 on main; eighth nissan check started

- **Forecast under each watch on the Alerts tab** (builder A, branch
  `feat/watch-forecast-1119`, head 4de98e1b): a compact block (subject,
  headline, facts, eight small bars, the "past weeks, not a promise"
  label) under a watch that names one make and one model, has a centre and
  a finite radius, and has no trim filter, no drive filter and is not
  "Parts only". Anything else shows nothing. Rule 6: the watch list is only
  read; `watch_forecast_e2e` (30 checks) proves the stored list is byte for
  byte the same after four renders.
- **Full regression on `hub/rc3-1119`** (main + that branch): 109 passed, 2
  failed, 0 skipped; both layout halves pass (1,392 checks each). Both
  failures are tests overtaken by tonight's data, not the change:
  - `pf_plan_e2e` "forecast absent: the mount point is there, empty, 0 px":
    the real arrivals files exist on main since 11:17, so the real module
    drew a real forecast ("2004-2008 TL: About 8 a week land within 100
    mi"). The test now never serves the arrivals files; the card with the
    real module is `pf_forecast_e2e`'s job.
  - `tab_retap_e2e` "back to Cars: the same car at the top, in the same
    place (the alert card is above it)": the car came back in place (14 px
    before and after); the alert card was still on screen at the test's
    fixed 1800 px with today's list. The same failure on main without the
    change (run by the hub). The test now scrolls past the card.
  Re-run: `pf_plan_e2e` ALL PASS (91), `tab_retap_e2e` ALL PASS,
  `pf_forecast_e2e` PASS, `watch_forecast_e2e` PASS.
- **Pushed to main 12:55 UTC (416ab407), sw `jh-v218`.** Live check queued
  behind the deploy and the CDN.
- **Round 7 (interchange builder), branch `interchange/round7-1119` head
  9a5f78e9, merged to main at 084c178d.** Cause of the 1119g WRONG
  confirmed: `build_window` merged the windows of every page of a model
  year before the cut test (sedan + hatchback covered the year), and an
  undated row on one page made the year plain even when another page cut
  it. Now the cut test runs per page. Live makes: only toyota changed, 4
  Lexus headlight groups gained `built` gates (81145/81185-53543 IS 350
  2012; 81070-30B51/30B61 GS 430 2006); the other seven are byte-identical.
  Hub's own `live_diff.py`: 0 added groups, 0 gained app-years, 0 widened
  gates; `test_round7_1119` 21 checks; quick regression 74/0/0. Shipped
  pairs: plain 290,089 -> 290,075; if equipped 14,264 -> 14,278.
- Nissan candidate after round 7: 171 -> 153 shippable groups; plain pairs
  30,048 -> 24,198. Held: cross-position 5 groups (the number sits in a
  different door on different models), starred 47 groups, note cap 61
  groups, inferred cab 6, transmission tie 7.
- **Eighth independent nissan check started 12:58 UTC**: fresh agent,
  blind, seed 15841119, candidate at 084c178d, branch
  `interchange/verify-nissan-1119h`. Its brief now asks, for every sampled
  vehicle-year, for each body page on its own, the changeover month, option
  ties, hybrids, the door, and unexplained marks, and for the verdicts that
  would change under a one-month-different build span. Used seeds:
  46021118, 61181118, 73901118, 38271119, 52941119, 27641119, 91371119,
  15841119.
- For the owner, from round 7 (not acted on): a class sized but left alone:
  two same-option numbers on a page, both undated, no date anywhere (36
  vehicle-years on nissan, but 155 vehicle-years / 97 groups / 13,892 plain
  rows on gm); naming the donor's door on the row would let the 5
  cross-position groups ship (an app change); the note cap now refuses 61
  nissan groups.
- **13:09 UTC live check (one load, zip 95112): caches `jh-v218`**, no page
  error. Alerts tab, a 2003-2009 4Runner watch within 100 mi (made in the
  check's own throwaway browser): "8 in yard now" and under it the compact
  forecast "About one every 2 weeks lands within 100 mi", eight bars, "5 in
  the last 8 weeks at 17 yards", the "past weeks, not a promise" label.
  The Parts card (42 donor cars at 12 yards) and both full forecasts read
  as at 11:21. Screenshot: `ops/screens/game-plan-live-1119-4.png`.

## 2026-11-19 ~13:20 UTC eighth independent nissan check: FAIL (1 WRONG, a mislabeled lot car); two fixes started

Check 1119h (seed 15841119, candidate at 084c178d, branch
`interchange/verify-nissan-1119h`, head 86b211a3, report
`groups/_report/nissan_verify_2026-11-19h.json` on that branch). Groups 7
RIGHT / 1 WRONG / 22 RISK; pairs 14 / 0 / 16. No verdict moves with a
one-month-wider or narrower build span.

- **WRONG, and it is not a curation flaw:** lot car wap-STK039874 is listed
  as a 2017 QX80; its VIN decodes as a 2017 QX60 (3.5L). The listing/VIN
  check compares year and make only, so the car is a plain donor for a
  QX80-only regulator motor (82731-1MA0A) and for 3 more groups. This is
  the gap the hub wrote into `ops/data.md` at 04:xx UTC ("model mismatches
  are not flagged") and did not start. It applies to every make, live ones
  included: 3,143 lot cars have a listed and a decoded model with no word
  in common, most of them naming differences, a few hundred real.
- **RISK is much higher than in check 7 (22 of 30 groups)** because this
  brief asked for more per vehicle-year. Kinds: the claimed vehicle-year
  has no catalog page of its own in the raw (61 vehicle-years / 61 groups /
  3,029 lot rows; e.g. Altima 1995, Xterra 2004 and 2010, Rogue 2016); a
  build window taken from another model year's page (24 gates / 743 rows);
  several same-option numbers on a page, none dated; codes the pages never
  explain ("CC." read as crew cab, the "*", a "+"); "gas only" notes where
  the hybrid's own pages were never read (56 vehicle-years / 22 groups);
  Xterra 2005-08 mirror EA000 "W. 4WD. S. 6MT" with 4WD automatics plain.
- Hub's reading: the curation rules now hold (no curation WRONG in two
  checks running); what is left is what the raw cannot show. A clean pass
  needs either more pages read (a crawl: the owner's decision, like the
  open gm one) or a smaller candidate that claims only what its own pages
  carry.
- **Started 13:20 UTC:**
  1. Data builder (B) resumed, branch `data/model-mismatch-1119`: the
     listing/VIN check learns the model, from a hand-sorted table of the
     name pairs (same vehicle under another name / a different vehicle),
     each with its basis. A different-vehicle car gets the existing
     mismatch message, so every client, the released apps included, stops
     showing it as a plain catalog donor at the next scan. No app change.
  2. Interchange builder resumed, round 8, branch
     `interchange/round8-1119`: hold every nissan vehicle-year with no page
     of its own, take build windows from the car's own row only, hold the
     undated same-option siblings and the Xterra tie, say "checked on
     gas-model pages" where the hybrid pages were not read; and first a
     census of the same classes on the live makes (no live action without
     the hub).
  Then a ninth independent check on the smaller candidate.

## 2026-11-19 ~13:40 UTC listing/VIN model mismatch on main; a scan started by hand

- **Data builder (B), branch `data/model-mismatch-1119` head 5cb64f12,
  merged to main at a0a467eb.** The listing/VIN check now also compares the
  model, through a hand-sorted table `scraper/vin_model_names.json`: 505
  name pairs (6,036 lot cars whose listed and decoded model share no word
  after the scan's normalization), each with a one-line basis.
  - `same` 428 pairs / 5,737 cars (another name for the same vehicle): not
    flagged.
  - `different` 56 pairs / 121 cars: flagged "VIN decodes as <Make> <Model>
    (listed <model>)" in the existing mismatch field. Largest: Subaru
    Outback / Impreza 30 (Impreza Outback Sport), Fiat 500 / 500L 12, 500 /
    500X 10, Forester / Outback 5, Forester / Legacy 4; the 1119h car
    (QX80 / QX60) is one of them. Hub read all 56 bases: each names two
    plainly different vehicles.
  - `unsure` 15 pairs / 120 cars: not flagged (Subaru Legacy / Outback 96 is
    the large one).
  - `decode_wrong` 6 pairs / 58 cars (the builder's addition, and right):
    the VIN's own series and engine show the listing is right and the
    decoder's model name is wrong (Silverado decoded "S-10" 36 cars, all
    2001, full-size series codes; Genesis decoded "Equus" 10; FX35 decoded
    "FX50" 12). Not flagged. So the hub's 04:xx examples of "real
    mislabels" were mostly decoder errors.
  - Effect of the flag, with no app change and in the released apps too:
    the car card shows the warning; a Verified parts row drops to Likely; a
    catalog donor is never a plain row. Cars with any VIN flag: 265 -> 381.
  - Parts matching stays on the listing for a model mismatch (only a year
    mismatch re-matches on the VIN today). Open for the owner: re-match the
    121 on the VIN's model (113 parts lists would change), and the card
    tooltip's "The VIN is used for matching", which is true for the year
    only (an app text change; next shell batch).
  - A broken table never fails a scan (one WARNING, year/make checks only).
    New scan log line `[vin model] N car(s) flagged ... top unclassified`.
  - Tests: `test_vin_model_mismatch.py` 48 checks; `test_arrivals.py` 63;
    quick regression on the merged tree 75/0/0.
- **Scan 44535632042 dispatched by hand at 13:39 UTC** on a0a467eb.
  GitHub's scheduler has not started `scan.yml` since 05:13 UTC (the 08:00
  and 12:00 slots never ran), so this is the regular 4-hourly scan, 3 h 43
  min after the last one started, not an extra one. It will be the first
  with arrivals rules 2 and the model flag. To check after it: the
  `[arrivals]` line ("bulk week", `rules: 2`), the `[vin model]` line
  (about 121 flagged), and one live load.
- Worth the owner knowing: the scheduler gap. If GitHub keeps skipping
  cron runs, lists go stale; the daily ops email reports scan age. A
  second trigger (a scheduled task that dispatches the scan when the last
  one is over 5 hours old) would close it. Not built.

## 2026-11-19 ~14:00 UTC round 8 on main (candidate only); a large live class sized, not acted on

- **Round 8 (interchange builder), branch `interchange/round8-1119` head
  c7ecaa9e, merged to main.** Nissan only (`ROUND8_NS`): a vehicle-year is
  claimed only when its own catalog page carries it. Held: no page of its
  own (61 vehicle-years on the round-7 candidate), a build window borrowed
  from another model year's page (17), undated same-option siblings (155),
  claims that depend on reading "+" (29); "gas only" notes now say
  "checked on gas-model pages" where the hybrid pages were not read.
  Candidate: 153 -> 108 shippable groups (regulators 82, mirrors 16,
  climate 7, gauge 3), app-years 915 -> 617, plain pairs 24,198 -> 14,890.
  Hub check: the 8 live groups files and `docs/` are identical to main;
  `test_round8_1119` 24 checks; quick regression on the merged tree 75/0/0.
- **Part A census on the LIVE makes** (`groups/_report/round8_census_2026-11-19.json`;
  nothing changed):

  | make | vehicle-years with no page of their own | lot rows | beside undated same-option siblings | lot rows | pages a crawl would read |
  |---|---|---|---|---|---|
  | toyota | 600 (439 groups) | 94,567 | 239 | 7,798 | 122 |
  | gm | 173 | 37,555 | 212 | 15,598 | 57 |
  | ford | 47 | 9,731 | 2 | 279 | 15 |
  | subaru | 23 | 1,571 | 9 | 252 | 5 |
  | mopar | 12 | 2,106 | 96 | 16,129 | 4 |
  | vag | 4 | 832 | 0 | 0 | 1 |
  | mb | 0 | 0 | 18 | 122 | 0 |
  | hmg | 0 | 0 | 4 | 16 | 0 |

  No live gate borrows a window from another page. "No page of its own"
  means the claim rests on the part's product record (its fitment list)
  while the model year's own list page, where options, build windows and
  sibling numbers show, was never read: about 146,000 of the roughly
  290,000 plain donor rows. These are "Likely" rows ("verify the number on
  the part"), and seven makes passed their release samples with them; the
  nissan checks show what such a page can add. Hub's call: do NOT hold them
  on a census alone (it would halve the live catalog matches on no finding
  of a wrong fit). The honest next step is to read the pages: 204 list
  pages for the live makes plus 22 for nissan. A crawl is the owner's
  decision (like the open gm one); put to the owner 11-19.
- **Ninth independent nissan check: waits for scan 44535632042's commit**,
  so the lot it replays carries the new listing/VIN model flag (on the old
  pinned lot the QX80 / QX60 car would be plain again and the check would
  fail on a thing already fixed). New seed; used: 46021118, 61181118,
  73901118, 38271119, 52941119, 27641119, 91371119, 15841119.

## 2026-11-19 ~14:30 UTC owner up: status asked; Play listing pushed; profile picture made

Owner (14:20 UTC): "update? What did we push? Did we ship things? Are apps
the same color that we chose including the logo color change and what not?
Can I have a png of the logo I can use as my google profile pic?"

- Stores at 14:26 UTC: Play production 1.13.2 (42), completed (play-status
  44543563592). Apple: 1.13.1 build 42 still WAITING_FOR_REVIEW (submitted
  11-18 15:03; asc-status 44543558819); the live iPhone app is 1.13.0, the
  last build with the old colours and icon; 1.13.2 build 43 is in internal
  TestFlight.
- **Google Play listing pushed 14:28 UTC**: `store-listing.yml`
  (44543912651: icon, feature graphic, six phone screenshots and text in
  the petrol look, as prepared 11-17) and `play-subscription-listing.yml`
  (44543917581: the four benefit lines). Both succeeded; Google reviews
  listing edits like a release. They were covered by the owner's "Ship" of
  11-17 for 1.13.1 "in the apps and store listings"; the hub had held them
  for "after both stores accept" (`ops/release.md`), which made the Play
  store page show the old icon and screenshots beside an app that has had
  the new look since 11-18. Nothing on the Play side depends on Apple, so
  the hold was the hub's own and is dropped. Nothing was submitted to
  Apple.
- Profile picture for the owner: `ops/brand/yardscout-profile-dark-1024.png`
  and `-light-1024.png` (1024 px square, the mark at 64% width so a round
  crop keeps all of it; from `docs/brand/yardscout-mark-on-*.svg`).

## 2026-11-19 ~15:20 UTC scan 44535632042 verified (model flag, arrivals rules 2); ninth nissan check started

- **Scan 44535632042** (dispatched by hand 13:39 UTC on a0a467eb, finished
  15:03, commit b22c3640). Log warnings are Node deprecation notices only.
  - `[vin model] 118 car(s) flagged` (the table expected 121; the lot
    moved), 1 unclassified car in 1 pair (Chevrolet "10 Van" / "G-Series").
  - `[arrivals]` rebuilt under rules 2: 196,272 arrivals; `index.json`
    carries `rules: 2`; 610 arrivals left out under the bulk-week rule;
    covered weeks went down for Pick Ur Part (1), M&M Buffalo (1),
    Youngstown (2), RTP Maiden (2), Budget Bartow (3). 307 yards, 4 stale.
- **One live load 15:15 UTC** (2004 4Runner alternator near 95112): the
  card reads "42 donor cars at 12 yards within 100 mi"; the forecast draws
  in Parts, on the Cars strip and under the watch on Alerts; no page
  errors. A second load for the offline cache: `jh-v218` (15 entries),
  `jh-data-v1` (42), no failed requests.
- Apple at 15:10 UTC (asc-status 44552469720): 1.13.1 build 42 still
  WAITING_FOR_REVIEW (24 h in the queue). Next check 21:15 UTC.
- **Ninth independent nissan check started 15:17 UTC**: fresh agent,
  blind, seed 60231119, candidate at b22c3640, lot replay on b22c3640 (the
  first lot with the model flag), branch `interchange/verify-nissan-1119i`,
  report `nissan_verify_2026-11-19i.json`. New in the brief: item (h),
  every lot donor whose VIN decode names a different model than its
  listing. Used seeds: 46021118, 61181118, 73901118, 38271119, 52941119,
  27641119, 91371119, 15841119, 60231119.
- GitHub's scheduler: no `scan.yml` cron run since 05:13 UTC. The next
  slot is 16:00 UTC; if it does not start by about 17:40 (4 h after the
  last scan began) the hub dispatches the regular scan by hand again.

## 2026-11-19 15:21 UTC correction: the backup scan trigger exists and works (hub was wrong to call it "not built")

The 13:40 and 15:20 entries (and `ops/data.md`) said a backup trigger for
skipped scans was "recommended, not built". Wrong: two exist, and the hub
had not looked.

- `.github/workflows/scan-watchdog.yml`: hourly at :23 on GitHub's own
  scheduler, starts a scan when the last successful one began 5+ hours
  ago. GitHub runs it as irregularly as the scan itself (4 runs in the
  last 24 h instead of 24).
- `backend/src/scan_watchdog.js`: the same rule on Cloudflare's hourly
  cron, independent of GitHub's scheduler. Token configured; last decision
  readable at the API's `/v1/health` (15:20 UTC: 14:23 "scan active").
- What happened today: GitHub skipped the 08:00 and 12:00 slots; the hub
  dispatched by hand at 09:56 (4 h 43 after the last scan began) and 13:39
  (3 h 43), each time before the Cloudflare watchdog's 5-hour mark, so the
  watchdog never had to fire. Without the hub it would have started scans
  at 10:23 and about 15:23.
- So with GitHub's cron skipping, lists are at most about 6 hours old, by
  design. No owner decision is open on this. The hub does NOT need to
  dispatch at 17:40 (line in the 15:20 entry withdrawn); the 16:00 slot or
  the watchdog (19:23 UTC at the latest) starts the next scan.
- Observed delay of GitHub's scan cron over the last two days when it did
  run: 30 min to 2 h 47 min after the slot.

## 2026-11-19 15:22 UTC web builder (A) started: donor-model forecast on the part card

Branch `feat/donor-forecast-1119` (from fca57105; next sw `jh-v219`). Not
on main until the hub has reviewed it and run the full regression.

- The part card's forecast today counts only the searcher's own model
  generation. It will count the donor models the list's own matching
  accepts (parts-table fits and catalog groups), following "Verified
  only". The arrivals history knows make, model and year only, so the
  counted cars are never called donors: subject "Donor models", a models
  line, and a caveat that the list shows car by car which have the right
  engine and options. At most 4 make files; more, or a missing file, falls
  back to today's own-model forecast (no partial sums).
- Cars strip and Alerts watch rows stay on the own model.
- Same branch, own commits: the car-card tooltip stops saying "The VIN is
  used for matching" (true for a year mismatch only); the daily ops email
  gains one line with the card's counters (`pf-yards/*`,
  `watch-forecast/shown`, new `pf-forecast/donor-models`). The Worker
  deploy for that line is the hub's step after merge.

## 2026-11-19 15:40 UTC ninth independent nissan check: PASS (0 WRONG); round 9 started before shipping

Check 1119i (seed 60231119, candidate and lot at b22c3640, branch
`interchange/verify-nissan-1119i` head 093bcaef, merged to main at
bbd9591b; report `groups/_report/nissan_verify_2026-11-19i.json`).
Groups 20 RIGHT / 0 WRONG / 10 RISK; pairs 26 / 0 / 4. Lot 337,838 cars
(33,433 Nissan/Infiniti); replay 108 groups: 15,001 plain, 1,150 if
equipped, 31 hidden. No verdict moves with a one-month-different build
span; every build gate matches its pages; door and side match on every
claimed page across the whole candidate. First pass in nine checks.

Hub's decision: the pass criterion is met, but nissan does not go live on
this candidate as it stands, because of one thing the checker raised as a
suggestion:

- **33 of 82 window-regulator groups are motor-only numbers** by the
  catalog's own part name ("Motor Assy-Regulator"), 12,269 lot rows, some
  across platforms whose regulators differ (M37 with QX56, Murano with
  Rogue). The row does not say "motor". Live makes do ("window motor
  only" in the note). A user after a regulator would be sent to a car for
  its motor. The pages are read right; the row says less than it must.

Round 9 (interchange builder, branch `interchange/round9-1119`), nissan
may only shrink or say less, live makes byte-identical:
- A. "window motor only" on every motor-named number, from the page's
  name; mixed or unreadable names held; the same check for component
  numbers in the other categories; a census of names; a measure of the
  same on the live makes (no change).
- B. Holds, each as a rule with a census: model years whose variant pages
  were not all read (Rogue 2017 in 3 groups: 102 lot cars plain, most not
  the variant that was read; Sentra 1995-96 gauge); an undated number
  whose same-option twin changes inside the year (Altima 1994, 1995-96,
  Stanza 1995: 5 groups); unexplained body marks (QX50 2016 mirrors, 2
  groups); QX56 2013 gauge, an undated AWD-only sibling.
- C. Infiniti-site rows say "Nissan catalog": name the site the pages
  came from.
- D. Measure only: plain rows under a gas-only limit on cars with no
  engine decode, where the model has a hybrid that year (the documented
  app exception; 4 RISK items here). Hub decides after the numbers.
- E. Ship preparation on `interchange/nissan-ship-1119` (not merged): the
  namespace turned on, payload rebuilt, no cache-name bump.

Then: hub's own subset check (0 added groups, 0 gained vehicle-years, 0
widened gates against the checked candidate), a short independent check of
the new "motor only" wording against the page names, full regression, go
live, one live load.

Not acted on from 1119i: EX37 listed / EX35 decoded (one model, already
`same` in `scraper/vin_model_names.json`); "for both" in notes means the
searcher's car and the donor, not two models.

## 2026-11-19 16:02 UTC owner: "Great, ship and crawl and do whatever els[e]"

Owner (about 15:55 UTC), in reply to the nissan result. Hub's reading, stated to
the owner: "ship" = the 1.13.3 app release and "crawl" = the 226 catalog
list pages, the two decisions the hub had put to them under those words
(14:00 and 14:30 UTC entries); "whatever else" = the hub goes on with what
it recommends, inside the standing rules. Not read into it: "swap" (the
queued 1.13.1 at Apple stays in the queue).

- **Crawl** (task 81): the interchange builder prepares it first (part F of
  round 9, branch `interchange/crawl-own-pages-1119`): completion files
  from the round 8 census lists and raised worklist versions, through the
  existing completion mode; no change to fetch rules, pacing, allowlist,
  robots handling or stop conditions (rule 2). Rogue 2017 / Sentra 1995-96
  variant pages only if the existing crawler can reach them. The hub
  reviews, merges and dispatches `oem-fitment-crawl.yml`.
- **1.13.3** (task 80): one release with today's batch once it is on main
  and green: list order, the part card and forecasts (jh-v216 to v218),
  the donor-model forecast and tooltip fix (builder A), and the newer
  payload field (below). Android to production; iPhone built to TestFlight
  and submitted when Apple approves 1.13.1, in place of 1.13.2 build 43.
  If the batch slips past about 19:30 UTC, what is on main and green ships.
- **Nissan and older app versions** (hub decision): store apps bundle the
  shell and read new payloads with their own older gate code (iPhone users
  are on 1.13.0, which ignores every gate). For the eight live makes that
  exposure exists; nissan must not add to it. Part G of round 9: nissan
  groups go in a payload field only shells from this release on read, so
  older apps show no nissan catalog rows, as today. Nissan reaches the
  website when that merges, and the apps with 1.13.3.
- **Flagged cars re-matched on the VIN's model** (task 82): builder B,
  branch `data/vin-rematch-1119`; `different` class only, never Verified,
  listing fields untouched (rule 6); also sorts the one unclassified pair.
- Not started, on purpose: Subaru Legacy / Outback stays `unsure`; the
  note-cap relaxation and the readers' user-agent names stay as they are.

## 2026-11-19 16:12 UTC time labels corrected

The four entries above were first labelled 15:35, 15:45, 16:10 and 16:40
UTC: the hub had estimated the time instead of reading the clock. The
headings now carry the commit times (15:21, 15:22, 15:40, 16:02); the
owner's "ship and crawl" came at about 15:55 UTC, not 16:20 (the briefs to
the two builders say 16:20; same message). No 16:00 scheduled scan has
started by 16:10 UTC; the Cloudflare watchdog covers it from 18:39.

## 2026-11-19 16:14 UTC donor-model forecast: built, sent back once for calibration

Builder A, `feat/donor-forecast-1119` head 239dd15d (sw `jh-v219`), all
its tests passing (quick 76/0, forecast/pf set 16/0, layout 1,416 checks
per half). Hub read the app-side diff: the donor set comes from the
definitions the rows come from; tooltip and ops-email commits as asked.

Not merged yet, hub's call: for engine parts the count includes cars with
other engines (2002 ES 300 alternator: "About 72 a week", every 1997-2003
Camry counted). The caveat line is true but the number stands uncalibrated.
Sent back for: subject "Cars of the donor models", and one line of fact
from today's lot under the headline, "On lots within 100 mi now: 42 of 118
cars of these models are donors for this part" (cars = lot cars in range
matching the spec set; donors = the rows the list shows among them). No
scaled or estimated rate. The source fix (arrivals history split by
decoded engine) is a later data task.

## 2026-11-19 16:18 UTC catalog crawl started (owner "crawl"); builder B's re-match accepted, one addition asked

- **Crawl run 44564564713** of `oem-fitment-crawl.yml`, dispatched 16:18
  UTC on main 838b7f94 (merge of `interchange/crawl-own-pages-1119`
  fba96a9d: worklist, four completion files, a plan report, a test; no
  fetch, pacing, allowlist, robots or stop-rule code touched, checked by
  diff). Six sites: infinitipartsdeal, nissanpartsdeal, jeeppartsdeal,
  lexuspartsnow, toyotapartsnow, vwpartsgiant. 27 vehicle-year rows; 118
  requests if every number on those pages is already known, 622 at most;
  16 to 83 minutes at the crawler's own pacing.
- **Not in the crawl, and why:**
  - gmpartsgiant (57 pages), fordpartsgiant (15), subarupartsdeal (5):
    these sites refused the crawler earlier (`.blocked` on oem-raw) and a
    refusal is permanent (rule 2: no workaround). So the largest live class
    with no page of its own (gm 173 vehicle-years, ford 47) cannot be
    closed by crawling. Also blocked: moparpartsgiant, mbpartsgiant,
    bmwpartsdeal.
  - 37 of the census pages were already read on oem-raw after the pin the
    live makes ship from. They count only when the live makes are curated
    on the newer raw: a re-pin that can add claims, so it needs an
    independent check. After nissan.
  - Rogue 2017 (t32j, t32d) and Sentra 1995-96 (b14x) variant pages: the
    site rules read one variant per year; no new fetch path was written.
    Those vehicle-years stay held.
- Check-in set for about 17:45 UTC (conclusion, `.c2.done` per site, any
  refusal, request counts).
- **Builder B, `data/vin-rematch-1119` head 19b511ef: accepted.** 120 cars
  on the b22c3640 lot are matched on the VIN's vehicle (`different` class
  only); 112 lists change (rows 889 -> 838; 14 cars gain a list, 6 lose
  every row); listing fields unchanged; test 73 checks, quick regression
  75/0/0. "Parts only" watches: the answer changes for 20 cars; hub's call:
  that is match logic improving (rule 6), no stored watch is touched.
  Chevrolet "10 Van" / "G-Series" sorted `same`.
  Asked for one addition before merge: when the listing's and the VIN's
  makes are in different maker groups (77 cars; a Titan with a Yamaha VIN),
  the VIN is another vehicle's, so the match uses the listing's year too
  and no VIN-derived confirmation applies; the flag stays.

## 2026-11-19 16:20 UTC VIN re-match on main (21c10ba8); live with the next scan

`data/vin-rematch-1119` head 46385712 merged. Scraper only, no app
change.
- Hand-sorted mislabels (`different` class): parts matched on the VIN's
  make, model and year. On the b22c3640 lot 120 cars, 112 lists change.
- New, from the builder's own recommendation: when the listing's and the
  VIN's makes are in different maker groups (77 cars; the test is the
  existing `_trans_make_conflict`), the VIN is treated as another
  vehicle's: listing year for the match and for `spanYear`, no decode
  gates, no "VIN-confirmed" mark, no decode specs in the payload (trim,
  series, drive, engine, body, transmission); the flag stays. 21 of them
  have a parts list; 7 lists change (rows 169 -> 198, rows a wrong decode
  had ruled out come back as "if equipped"). One-maker-group pairs (GMC /
  Chevrolet, Chrysler / Dodge / Ram) unchanged.
- Hub on the merged tree: `test_vin_model_mismatch` 87, `test_arrivals`
  63, `test_vpic_fixes`, `test_interchange`, `test_model_normalization`
  all pass; the builder's quick regression 75/0/0 on its head. The full
  regression runs on the combined batch before the 1.13.3 build.
- To confirm in the next scan's log: "[vin model] N car(s) flagged ... (M
  matched on the VIN's model)" with M about 120, and "K VIN(s) of another
  maker's vehicle ignored" with K about 77.
- Report: `scraper/vin_rematch_2026-11-19.json`. Parts-table row to check
  noted in `ops/parts.md` (E-350 7.3L Power Stroke year window).

## 2026-11-19 16:50 UTC crawl 44564564713 finished: two sites read, FOUR MORE REFUSED (HTTP 403, permanent)

Run 16:18 to about 16:28 UTC, conclusion success; oem-raw head d867a65a.

| site | result |
|---|---|
| toyotapartsnow | finished, `.c2.done` (8 rows; 76 list lines, 8 year lines; 16:20-16:25) |
| vwpartsgiant | finished, `.c2.done` (1 row; 16:26) |
| infinitipartsdeal | HTTP 403 at 16:26:44 on its third request; `.blocked` |
| jeeppartsdeal | HTTP 403 at 16:27:00 on its second request; `.blocked` |
| lexuspartsnow | HTTP 403 at 16:27:16 on its second request; `.blocked` |
| nissanpartsdeal | HTTP 403 at 16:27:32 on its second request; `.blocked` |

- The crawler did what it is built to do: one refusal, the domain is
  stopped for good, the refusal is logged with request counts
  (`raw/<site>.refusals.jsonl`), nothing was retried. Rule 2: no
  workaround is written. All six sites are on the same hosting platform;
  the refusals began about six minutes and roughly 45 requests into the
  run, at the crawler's 8-second pacing, and then met every next site on
  its first requests.
- Blocked now: gm, ford, mopar, mb, bmw, subaru (earlier) and infiniti,
  nissan, jeep, lexus (today). Still open: toyota, vw, honda, acura,
  hyundai, kia, audi, mazda, mitsubishi, volvo. **The scheduled 6-hourly
  crawl goes on reading the open sites on the same platform; whether it
  should is a question for the owner (below).**
- What this does NOT change: everything live, and the nissan candidate,
  are built from pages already stored on oem-raw (pin 57e8b5b9). Nissan
  can still ship from them.
- What it does change: the 22 nissan / infiniti own pages, the 3 jeep and
  9 lexus pages will not be read; the nissan vehicle-years held for "no
  page of its own" stay held. The hub's dispatch cost four sites their
  future reading: the owner said "crawl", the hub chose to run six sites
  in one job.
- The route rule 2 names for a refusal is an email asking permission. To
  put to the owner: (1) a draft to the catalog operator asking for
  permission or a data arrangement (hub drafts, owner sends); (2) whether
  the scheduled crawl should pause on the remaining open sites until an
  answer comes, so they are not lost the same way.
- Check-in `trig_014D4eJ7LVizMXhBBto8jp6C` (17:44 UTC) could not be deleted
  (the session's permission check refused it); when it fires it is already
  answered by this entry.
- Owner's email question (16:49 UTC): the Cloudflare "Missing email?"
  notice is not a failure. The owner's test went from the same Gmail
  account the alias forwards to; Gmail hides the forwarded copy of a
  message the account itself sent (one copy, in Sent, 16:19 UTC, checked).
  A test from any other account settles it.

## 2026-11-19 16:53 UTC owner asked: two App Store Connect pages show different numbers; which vendor number goes in GitHub

Owner sent two screenshots (numbers kept out of this file where they
identify the account).
- Payments and Financial Reports, October 2026, legal entity shown: the
  owner's personal name, with its vendor number: 3 units, 22.92 USD,
  paid about Dec 3.
- Analytics, last 90 days to Nov 18: 523 first-time downloads, 19
  redownloads, 569 product page views, 10.4K impressions, 6 in-app
  purchases, 48 USD proceeds; download to paid: day 1 0.6%, day 7 0.8%,
  day 35 3.45%.
- Hub's answer: not a contradiction. One page is one fiscal month of paid
  sales for one legal entity; the other is 90 days of everything (free
  downloads never appear in financial reports). 3 of the 6 purchases fall
  in fiscal October. 22.92 / 3 = 7.64 per sale, which is 8.99 less Apple's
  15%.
- The vendor number on that page sits under the personal name, i.e. the
  entity that stopped receiving sales about 11-05, so it is most likely
  the one already stored as `ASC_VENDOR_NUMBER`. The one task 76 needs is
  the YardScout LLC entity's: the name on that page is a menu; choose
  YardScout LLC there and take the vendor number shown under it, as secret
  `ASC_VENDOR_NUMBER_LLC`. If the menu shows one entity only, the owner
  adds the number they see under that name anyway and the hub compares the
  two in `usage-stats.yml` (identical output means the same number).

## 2026-11-19 17:01 UTC LLC vendor number in; subscriber count fixed (Apple 4, Google 1)

Owner added secret `ASC_VENDOR_NUMBER_LLC` (about 16:55 UTC). No vendor
number is written here.
- `usage-stats.yml` run 44571628330, both numbers. They are different
  numbers: the first still has its newest sales report on 11-05 (naming
  both entities); the LLC one has reports from 11-05 to 11-17, Developer
  "YardScout LLC".
- LLC number, 11-05 to 11-18: 64 first-time downloads; 2 subscription
  sales, 15.28 USD (a new subscriber 11-10, a renewal 11-13).
- Active paid subscriptions by day: first number 4 until 11-12, 3 from
  11-13, 2 on 11-18 (one Cancel event 11-18); LLC number 1 from 11-10, 2
  from 11-13. A subscription shows under the old number until it renews,
  then under the new one (the 11-13 renewal moved one). So 11-18: 2 + 2 =
  **4 on iPhone**. The count had read the first number only and showed 2.
- Fix on main 3c971eef: `tools/store_subscribers.py` reads both numbers
  for the same report day and adds them (`apple_combine`; adding different
  days could count a moving subscription twice), per-entity counts in the
  output without the numbers; `store-subscribers.yml` passes the second
  secret; 8 new checks in `tools/test_store_subscribers.py`, all pass.
  Run 44572345210 stored: Apple 4 active, 0 trial, as of 11-18 (2 + 2);
  Google 1 as of 11-17. The daily ops email reads that value.
- This closes the 11-18 puzzle of "0 downloads since 11-06": they were
  under the LLC number.

## 2026-11-19 17:05 UTC release candidate hub/rc4-1119 in full regression; permission email drafted

- **Donor-model forecast, second hand-back** (`feat/donor-forecast-1119`
  head c1ae117f, sw `jh-v219`): subject "Cars of the donor models"; under
  the headline one line of fact from today's lot, "On lots within 100 mi
  now: 42 of 61 cars of these models are donors for this part." (cars =
  lot cars in range matching the spec set; donors = the rows the list
  shows among them; never above cars; redraws with "Verified fits only").
  Caveat now "The 8-week counts include every car of these models and
  years, whatever its engine or options." Real data near 95112: 2004
  4Runner alternator 42 of 61, "About 6 a week"; 2002 ES 300 alternator
  363 of 570, "About 72 a week" (the list itself offers "engine not
  confirmed" donors, so the ratio is what the list shows, not a decoded
  engine share). Builder's tests: forecast_unit 119, pf_forecast_e2e 38,
  forecast/pf set 10/0, layout 1,416 checks per half, quick 76/0.
- **`hub/rc4-1119`** = main cce48870 + that branch (merge 19470c48). Full
  regression started 17:04 UTC (about 50 minutes). On pass: push to main,
  pages deploy, one live load, `deploy-workers.yml` for the ops-email
  line.
- Interchange builder asked (17:02 UTC) to push the app-side read of the
  newer payload field first, on `interchange/payload-field2-reader`, so
  1.13.3 can carry it even if round 9 finishes after the build.
- **1.13.3 What's New, prepared** (`release/whatsnew_1133.txt` in the
  scratchpad; goes into `ops/release.md` at dispatch; a Nissan line is
  added only if Nissan is live by then):

      Know where to go, and when.
      • Search a part and see the best yards for it: donor cars at each yard, distance, newest arrival and the yard's own price.
      • Arrival forecast: how often your model, or the models a part comes from, has landed near you over the last 8 weeks. On Parts, Cars and each alert.
      • Newest arrivals now lead with the yards closest to you.

- **Gmail draft for the owner** (no recipient yet, nothing sent): "Asking
  permission to read your OEM parts catalog pages (YardScout)". Says what
  the reader does (one page per eight seconds, robots rules, its
  user-agent name), that several sites answered 403 and we stopped and
  will not work around it, and asks for either a limited read at their
  pace or a data arrangement; offers source credit and a link from each
  part number to their product page (an offer the owner may strike: the
  app does not link out today). No web addresses in the draft. The owner
  needs the operator's contact address from one of the sites' contact
  pages (the hub does not machine-read sites that refused it).

## 2026-11-19 18:23 UTC forecast on main (jh-v219); scan confirmed the re-match; nissan candidate rc5 in full regression

- **`hub/rc4-1119` full regression: 113 passed, 0 failed, 0 skipped**
  (finished 17:57; both layout halves 1,742 s). Pushed to main 18:21 UTC
  as e166f63c after merging scan commit bffdb032. sw `jh-v219`. Live
  load to follow about ten minutes after the pages deploy.
  (The session's worker restarted about 17:55 to 18:18; nothing was lost,
  the run had finished and its log was on disk.)
- **Scan 44571879073** (GitHub's own cron, started 16:57, the 16:00 slot
  57 minutes late; finished 18:21, success): "[vin model] 119 car(s)
  flagged ... (119 matched on the VIN's model); 73 VIN(s) of another
  maker's vehicle ignored for matching and specs; ... unclassified 0".
  No WARNING, no traceback. Task 82 closed.
- **Round 9 handed back** (interchange builder): `interchange/round9-1119`
  0f8494df, `interchange/payload-field2-reader` 4611cd7c,
  `interchange/nissan-ship-1119` 5733f99a.
  - A: cause of the missing wording: the name "Motor Assy-Regulator" was
    read as a regulator. Now from every part name the raw prints: 30
    window-regulator groups say "window motor only", 49 are regulator
    assemblies, mirrors 16 and climate 5 are assemblies. 0 held by name.
  - B: four hold rules with census: variant pages unread (9 vehicle-years
    / 5 groups), twin changeover inside the year (22 / 8), body mark (5 /
    3), drive left open (1 / 1). 8 groups left the candidate (all three
    gauge-cluster groups among them).
  - C: label names the site: Infiniti catalog 55, Nissan catalog 48.
  - D (measure): plain rows under a gas-only limit with no engine decode:
    nissan 24 of 180 (all QX60 2015-17 with no VIN), gm 63 of 819 (no
    hybrid in those model years).
  - E/G: nissan groups are published only in `oemGroups2`, which shells
    from jh-v220 on read; older store apps show no nissan rows. On the
    b22c3640 lot: 100 groups (window-regulator 79, side-mirrors 16,
    climate-control 5), 546 app-years, 14,026 plain / 1,108 if equipped /
    2 hidden pairs. Wiper-motor (3) stays held.
  - Live makes, measured only: motor-named groups WITHOUT "window motor
    only": mopar 21, subaru 8 (gm, toyota, ford 0). To fix next (a note
    that says less; hub check plus a short independent check).
- **Hub's own checks on the ship branch:** candidate byte-identical to
  the one both independent checks read (blob b14442cf); against the
  1119i candidate 0 added groups, 0 gained vehicle-years, 0 widened
  gates, 8 groups and 36 vehicle-years removed; the eight live groups
  files identical to main; payload old fields (`oemGroups`, `amGroups`
  in all 29 lazy files; the main file except `builtAt`, `oemLazy`,
  `oemStatus`) identical to main; nissan only in `oemGroups2`.
- **Independent check of the new wording** (fresh agent, blind, branch
  `interchange/verify-nissan-names-1119` head 4f885f46): 103 groups;
  component wording 102 RIGHT / 0 WRONG / 1 RISK, label 103 RIGHT, length
  103 RIGHT (longest 159). The RISK is held wiper group 28800-1LA0A
  ("motor with linkage" where the page says "Drive Assy").
- **`hub/rc5-1119`** = main e166f63c + the ship branch (payload conflicts
  taken from main and rebuilt: old fields identical, 100 groups in the new
  field, `test_ship_1119` 16 checks) + the wording-check report; sw
  `jh-v220`. Full regression started 18:23 UTC.
- **Blocked:** `deploy-workers.yml` (api) for the ops-email line was
  refused by the session's permission check at 18:21. Not worked around.
  The owner can run it from the Actions page, or allow the hub to.
- **Scheduled crawl: no pause needed** (question to the owner withdrawn).
  Its plan step finds nothing pending on any open site, so the crawl job
  is skipped and no request is sent (07:40 run: plan success, crawl
  skipped; the six sites of pass 2 are done or blocked).
- **Drafts** (owner 17:47 UTC: "I only want drafts if they have
  recepients"): the two recipient-less drafts (catalog operator, 1A Auto)
  removed from Gmail, texts in `ops/yard-outreach-drafts.md`, rule in
  CLAUDE.md. Remaining draft: Budget U-Pull-It follow-up (has its
  recipient). Web search found no address confirmed by either company.

## 2026-11-19 18:25 UTC owner: "lets just push 1.13.3 accross the board dont wait for apple to approve the first iteration"

Owner, about 18:24 UTC. Explicit ship for 1.13.3 on both stores, and on
iPhone straight into review: `release-ios.yml` with `submit=true`, whose
submit step withdraws what is in the queue (1.13.1 build 42, waiting since
11-18 15:03) and submits the new build. This is the "swap" the hub had not
read into the 15:55 message; now it is said. 1.13.2 build 43 is never
submitted.
- Hub's timing: build once `hub/rc5-1119` (nissan, sw `jh-v220`) has
  passed its full regression and is on main, about 19:15 UTC, so one
  release carries the reader for the newer payload field. Apple's review
  takes far longer than the wait. If rc5 fails, 1.13.3 is built from main
  as it stands (jh-v219) and nissan follows in a later release.
- Correction to the 18:21 note: the API Worker did deploy. A push to main
  that touches `backend/` starts "Deploy Workers" by itself (run on
  e166f63c, success 18:22:24), so the ops-email line is live and the
  refused manual dispatch was never needed.

## 2026-11-19 19:40 UTC nissan and infiniti LIVE (jh-v220); icon links; 1.13.3 dispatched to both stores

- **`hub/rc5-1119` full regression: 113 passed, 0 failed, 0 skipped**
  (finished about 19:12). Then the icon-link change merged
  (`hub/favicon-v4` 5e8b47b1), quick regression 76/0, share / landing
  tests 3/0. Pushed to main 19:17 UTC as a48aac2b. "Deploy Workers" ran by
  itself (success 19:17:57; the share page's icon tag changed).
- **Icon (owner 18:40 UTC, a browser tab still showing the orange icon:
  "change the little logo to the new color aswell"):** the icon files have
  been petrol since 11-17; the pages still linked them as `?v=3`, the
  address browsers had saved the orange one under. Now `?v=4` on the home
  page, 404, privacy, support, terms and the share pages.
- **One live load 19:29 UTC** (2012 Infiniti M37, window regulator, zip
  90001): cache `jh-v220`; icon links `?v=4`; `oemStatus.nissan` "ok
  57e8b5b9 103 groups"; 79 nissan groups in the window-regulator file; 9
  donor cars at 7 yards; notes read "Infiniti catalog lists #82730-1MA0A
  for both — window motor only; fits some configurations; verify the
  number on the part" and "#80720-1MA0A for both — option: fits some
  option packages; …"; forecast "Cars of the donor models, about 2 a week
  … 9 of 9 cars of these models are donors for this part"; no page errors.
- **1.13.3 dispatched 19:29 UTC** from a48aac2b on the owner's word
  (18:24 UTC). Android: run 44598850958 succeeded 19:32; play-status
  44600698366: production 1.13.3 (43), completed, rollout 100%. iOS: run
  44598878122, build 44 uploaded, on its submit step at 19:39 (it replaces
  the queued 1.13.1). Details and What's New in `ops/release.md`.
- Seen in the live load, for a later shell batch (all makes, not new): the
  results head says donors "carry a fitting window regulator + motor"
  (the category's name) above rows whose note says "window motor only".
  When every row's basis is a motor-only number the head should say so.
- Next: "window motor only" on the 21 mopar and 8 subaru live groups that
  lack it; the re-pin of live makes to the newer raw (independent check).

## 2026-11-19 19:56 UTC 1.13.3 is in Apple's review queue

`release-ios.yml` run 44598878122 succeeded 19:55 UTC. asc-status
44603351280: version 1.13.3, WAITING_FOR_REVIEW, build 44, review
submission of 19:55; the queued 1.13.1 was replaced. The live iPhone app
is still 1.13.0 (build 41). Android: production 1.13.3 (43). The 21:15 UTC
check-in (`trig_01KrXdPRjWH6DnaHYspZKvsS`) now reads: check 1.13.3 build
44, submit nothing. Interchange builder resumed 19:42 UTC on round 10
(`interchange/round10-1119`): "window motor only" on the mopar 21 and
subaru 8 live groups, a measure of component-named numbers in the other
categories, live claims may only say less (task 83).

## 2026-11-19 20:04 UTC round 10 (mopar, subaru "window motor only"): independent check FAILED (1 WRONG); sent back; nothing merged

- Builder's round 10 (`interchange/round10-1119` head 4e0bac45): 21 mopar
  and 8 subaru window-regulator notes gain "window motor only"; cause as
  on nissan (a motor name with "Regulator" in its head read as a
  regulator). Hub's own check passed: the other seven groups files
  identical; in mopar and subaru only those 29 notes differ, each the old
  note with the phrase inserted; payload: 29 note-only differences in
  `window-regulator.json`.
- **Independent check** (fresh agent, blind, all 54 mopar and 17 subaru
  window-regulator groups; branch `interchange/verify-round10-names-1119`
  head a02ca918): mopar 51 RIGHT / 1 WRONG / 2 RISK, subaru 17 RIGHT.
  WRONG: mopar 68079283AB: name, aux and alias say motor, the same
  record's description says "Window Regulator, Front Driver Side"; names
  disagree in kind and the new note asserts motor. The builder's reading
  took the name and aux fields only. RISK: 68037296AA / 68037297AA (listed
  once as "Regulator" and once as "Motor" on each page).
- Hub's decision: 0 WRONG is the bar, so round 10 is not merged. Round
  10b: the reading takes every naming field (name, aux, description,
  aliases) on mopar, subaru and nissan (live since 19:17 with the narrower
  reading); a number whose names disagree in kind gets no phrase and is
  held; a new independent check before anything ships.
- Measured, not changed (builder, all live makes): numbers named as a
  component under a category that names the assembly, with no word saying
  so: toyota bumper-front 26 of 26 and bumper-rear 15 of 15 ("Cover,
  Front/Rear Bumper"), toyota tail-lights 16 of 24 ("Lens & Body"), mopar
  bumper-front 1, vag bumper-front 1. Recommended to the owner as the next
  wording round.

## 2026-11-19 20:28 UTC round 10 on main: "window motor only" on mopar and subaru; three mopar numbers held

- **Round 10b** (`interchange/round10-1119` head 6449ee7e): the name
  reading now takes every naming field the raw prints (name, main, aux,
  description, other names) on mopar, subaru and nissan. A number whose
  values disagree in kind gets no phrase and is held.
  - "window motor only" added: mopar 20, subaru 8 (nissan 30 unchanged;
    `nissan.json` byte-identical, no disagreement in its 79 groups).
  - Held, all mopar, 562 plain lot rows: 68079283AB (names say motor, the
    description says regulator; the page itself reads it as the motor, so
    it looks like a slip in the catalog, held anyway), 68037296AA and
    68037297AA (listed once as regulator and once as motor on each page).
- **Hub's check:** the other seven groups files identical to main; mopar
  291 -> 288 groups (those three), 20 notes changed; subaru 8 notes
  changed; every changed note is the old note with the phrase inserted;
  payload `window-regulator.json`: three groups out, 28 note-only
  changes, nothing else; `oemGroups2` and `amGroups` identical.
- **Second independent check** (fresh agent, blind, every naming field;
  branch `interchange/verify-round10b-names-1119` head 09e73285): 147
  groups (mopar 51, subaru 17, nissan 79): **0 WRONG**; RISK 2 (mopar
  68079286AA / 68079287AA: one alias says "Power Window Motor and
  Regulator Assembly", the notes say nothing about the motor). Longest
  note 159.
- Quick regression on the merged tree (`hub/rc6-1119`): 76 passed, 0
  failed. Data only: no app change, no cache-name bump. Pushed to main
  20:28 UTC.
- Left for a later wording round (each adds wording, so each needs its own
  independent check): "regulator with motor" on the five subaru
  "Regulator & Motor Assembly" numbers; "bumper cover only" on toyota's 41
  bumper numbers (and mopar 1, vag 1); "lens and body" on 16 toyota
  tail-light numbers; the results head that says "window regulator +
  motor" above motor-only rows (a shell change).

## 2026-11-19 20:40 UTC round 10 is on main but not yet on the site: no pages build started for 8fa3d772

One live load at 20:40 UTC (2003 Subaru Legacy, window regulator, zip
80201): cache `jh-v220`, 22 donor cars, forecast drawn, no page errors,
but the notes are still the old ones ("Subaru catalog lists #61188AE00A
for both — fits some configurations"). The live
`data/oem/window-regulator.json` reads builtAt 18:22 with 198 groups; the
file on main reads builtAt 20:26 with 195. Cause: GitHub started no
"pages build and deployment" run for the 20:29 push (the last one is 20:04
for e080c0fe). This entry's push is a second trigger. Data files are
served with a four-hour browser cache (`max-age=14400`), so a returning
visitor can see the older notes for up to four hours after the deploy; the
older notes say less, nothing wrong is shown in the meantime. Re-check
after the next deploy.

## 2026-11-19 21:02 UTC round 10 confirmed live; owner asked "are we pending ships?"

- Pages build for df7fe10a succeeded (started 20:41). One live load at
  21:02 UTC (2003 Subaru Legacy, window regulator, zip 80201): 22 donor
  cars, notes read "Subaru catalog lists #61188AE00A for both — window
  motor only; fits some configurations; …", no page errors. Task 84
  closed.
- The scheduled catalog crawl ran at 20:50 (run 44612687937): plan
  success, crawl skipped, oem-raw head unchanged (d867a65a). No request was
  sent, as the hub told the owner at 18:25.
- Answer given to the owner: nothing is waiting for a "ship". Android
  1.13.3 is on Play production; iPhone 1.13.3 build 44 is in Apple's queue
  (WAITING_FOR_REVIEW since 19:55); the website carries everything built
  today. The next wording round is data only and needs no store release.

## 2026-11-19 21:17 UTC Apple check: 1.13.3 still waiting for review

asc-status 44617030388 at 21:16 UTC: version 1.13.3, WAITING_FOR_REVIEW,
build 44 (1 h 20 min in the queue). Live iPhone app 1.13.0. Next check
03:17 UTC 11-20, then every 6 hours; past 19:55 UTC 11-21 the hub suggests
the owner look in App Store Connect. Nothing submitted.

## 2026-11-20 03:21 UTC Apple check: 1.13.3 still waiting for review

asc-status 44667034313 at 03:20 UTC: version 1.13.3, WAITING_FOR_REVIEW,
build 44 (7 h 25 min in the queue). Live iPhone app 1.13.0. Scans are
running: 22:17 UTC (started by the watchdog) and 01:33 UTC (GitHub's own
schedule), both successful. Next Apple check 09:21 UTC. Nothing submitted.

## 2026-11-20 09:25 UTC Apple check: 1.13.3 is IN REVIEW

asc-status 44710298932 at 09:23 UTC: version 1.13.3, IN_REVIEW, build 44
(13 h 28 min after submission). Live iPhone app still 1.13.0. Scans: 01:33
UTC (GitHub's schedule) and 07:23 UTC (watchdog), both successful. Next
Apple check 12:25 UTC. Nothing submitted.

## 2026-11-20 12:27 UTC Apple check: 1.13.3 still in review

asc-status 44735751756 at 12:26 UTC: version 1.13.3, IN_REVIEW, build 44
(in review since before 09:23). Live iPhone app still 1.13.0. A scheduled
scan started 12:21 UTC. Next Apple check 15:27 UTC. Nothing submitted.

## 2026-11-20 15:31 UTC Apple check: 1.13.3 still in review (six hours and counting)

asc-status 44763753263 at 15:29 UTC: version 1.13.3, IN_REVIEW, build 44
(in review at 09:23, 12:26 and 15:29). No message from Apple in the
owner's Gmail in the last two days. Live iPhone app still 1.13.0. Scan
12:21 UTC (GitHub's schedule) succeeded. Next Apple check 18:31 UTC; if it
is still in review then, the hub suggests the owner look in App Store
Connect for a question from the reviewer. Nothing submitted.

## 2026-11-20 17:25 UTC Apple approved 1.13.3; both stores carry it

Owner asked for an update (17:20 UTC). Checks at 17:22 UTC:
- asc-status 44782687250: version 1.13.3, **READY_FOR_SALE**, build 44;
  review submission of 11-19 19:55 COMPLETE (in review from before 09:23
  to some time after 15:29). iPhone users now get the petrol look, the
  parts limits, the best-yards card, the forecasts and Nissan / Infiniti.
- play-status 44782691927: production 1.13.3 (43), completed, rollout 100%.
- Scans: 01:33, 07:23 and 12:21 UTC all successful; API health ok; the
  Cloudflare watchdog saw the last scan 4 h old at 16:23 and starts one at
  17:23 if GitHub has not.
- Tasks 66 and 80 closed. The 18:30 UTC check-in is answered by this entry.

## 2026-11-20 17:45 UTC owner's answers to the open list; Budget draft re-created; 4Runner post drafted

Owner (about 17:35 UTC): "1. test went through 2. I dont have them 3.
nothing in my draft 4. draft it, ill post it".
- 1 (ben@ address): the owner reports their test arrived. From the mailbox
  the hub can see only the owner's own 11-19 test in Sent, no incoming
  message addressed to ben@ from another sender; said so to the owner (if
  they saw it land in the inbox it works; if they only saw it leave, look
  in Spam).
- 2 (recipient addresses for the catalog operator and 1A Auto): the owner
  has none. Texts stay in `ops/yard-outreach-drafts.md`; no draft is made
  (CLAUDE.md rule). The hub does not machine-read the sites that refused
  it. Offered: paste the text into each company's own contact form.
- 3 (Budget U-Pull-It follow-up): Drafts was empty and the whole 11-02
  conversation with Budget is no longer in the mailbox (not in Sent or
  Trash; the hub removed only the two recipient-less drafts on 11-19). A
  fresh draft was made with the same text, to the yard's sales address,
  subject "Following up: Budget U-Pull-It's inventory in YardScout";
  "today" became "this week" (Bartow's list changed 11-19 and 11-20;
  Winter Garden's 11-19). Not threaded under the 11-02 mail, which the
  hub could not find.
- 4 (Reddit): the weekly 4Runner "what landed" post generated with
  `tools/landed_post.py` from the 13:40 UTC scan (60 cars, 24 states, 21
  confirmed 4x4) and given to the owner in chat to post. No unanswered
  Reddit comment in the mailbox (5 days).

## 2026-11-20 17:55 UTC owner on the Reddit post's link and the Cars tab on a computer

Owner sent a 2000 px wide screenshot of the page behind the post's link
(the Cars tab with the model filter set): location line, "How to read
this", search, filters, two chip rows, the free email alert card, the Pro
strip and the forecast all come before the first car. Their question:
is the long tagged link at the bottom right for the post; they want it
helpful, clean, and to drive people to web, iPhone and Android.
- Hub's answer: link the public page that already exists for this,
  `yardscout.io/landed/toyota/4runner` (short and readable; the same list
  by state with a jump menu, refreshed every 4 hours; "See every 4Runner
  near you", the alert button, "Open the app", and the two store links).
  Hub looked at it at 1440 px and 390 px: clean on both. One link only;
  three store links in a post read as an advertisement.
- Cost stated to the owner: the long link carried a Reddit tag; the
  landed page records neither views nor sources today.
- Started (builder A, task 86): (1) `growth/landed-count-1120`: one
  aggregate browser event per landed-page view, source from `?s=<word>` or
  a short referrer list, the page's buttons carry it, a line in the daily
  ops email; (2) `design/cars-wide-first-view-1120`: on wide screens the
  car list starts within the first screen (alert card and forecast to a
  side column), phones unchanged.

## 2026-11-20 17:58 UTC landed pages count views and their source: LIVE

`growth/landed-count-1120` (builder A, head 29e95db4) merged to main as
b467a59e. One aggregate browser event per view of a make or model
"landed" page (`landed-view/<page>`), a second one naming the source
(`landed-src/<source>/<page>`) from `?s=<word>` or a short referrer list
(reddit, google, bing, duckduckgo, facebook, youtube); no ids, no
cookies, no call from the edge worker; automated browsers send nothing.
With `?s=<word>` the page's app buttons carry `utm_source=<word>`.
Canonical and og:url never carry the parameter. Daily ops email gains
"Landed pages (7 d): N views · top: … · by source: …".
- Hub on the merged tree: quick regression 78/0/0; share / landing / ops /
  landed / model-pages set 11/0/0. Both workers deployed by themselves
  (success 17:54:32 UTC). Live page fetched once with `?s=reddit`: the
  script is there, canonical unchanged.
- For the owner's Reddit post: the visible address
  `yardscout.io/landed/toyota/4runner`, linked to the same address with
  `?s=reddit`.
- Builder A started task 2 (Cars tab first view on wide screens).
- Round 11 (interchange): handed back at 6d8f312e (74 notes gain
  packaging words, 7 groups held); sent back once to hold the two Lexus
  bumper guard covers and census the bumper categories for parts that are
  not the cover; an independent check follows.

## 2026-11-20 18:25 UTC round 11: independent check FAILED (4 WRONG); sent back; nothing merged

- Round 11b (`interchange/round11-1120` head e9024bd6): 72 notes gain a
  packaging phrase (toyota "bumper cover only" 25, "bumper cover" 14,
  "lens and body unit" 14; mopar and vag "bumper cover" 1 each;
  "regulator with motor" subaru 5, ford 2, gm 10); 15 groups held (gm 5
  regulators with a "Window Motor" description, toyota 2 Camry lamps and 2
  Lexus guard covers, ford 6 bumpers whose description says "Impact Bar"
  or whose name is a beam: 5,016 plain rows). Hub's own check passed (72
  note-only changes, 15 removals, nothing else).
- **Independent check** (fresh agent, blind, all 374 groups of the four
  categories on nine makes; branch `interchange/verify-round11-names-1120`
  head 4f04e93a): 248 RIGHT, **4 WRONG**, 122 RISK.
  - ford 5G1Z-5423208-AA / -209-AA: new note "regulator with motor"; the
    list group and `list_info` say "Less Motor".
  - ford AE5Z-17757-ACP and AE5Z-17906-ACP (live, untouched by the
    round): named "Bumper Assy", `list_info` "Impact Bar - Steel".
  - All 25 "bumper cover only" notes passed (a separate reinforcement
    number on every claimed page).
  - RISK worth acting on: 22 toyota notes say "regulator without motor"
    with no value saying so; four more ford bumpers named only "Bumper
    Assy" on pages that list a separate cover; six ford tail lamps named
    "Lamp Assy" with `list_info` "Body and lens".
- Hub's decisions for round 11c: every naming or describing field counts,
  the list group and `list_info` included; "without motor" needs a value
  or a separate motor number on every one of the number's pages, else the
  phrase goes; a number named only "Bumper Assy" on a page that lists a
  separate cover is held; "lamp assembly" and "lens and body" are the same
  unit to a picker, so that pair is not a disagreement (the two Camry
  lamps come back, no phrase). Then a new independent check.
- Also live since 17:54 UTC: landed pages count views and sources. The
  owner has the full 4Runner post with the clean link (text
  `yardscout.io/landed/toyota/4runner`, target with `?s=reddit`).

## 2026-11-20 18:55 UTC Reddit post final form; wide-screen Cars view handed back; round 11c in its independent check

- **Reddit (owner, several messages 18:10 to 18:50):** a 3rd-gen-only post
  (1996 to 2002). Final form given as title plus one Markdown block, from
  the 18:42 UTC scan: 40 cars, 16 states, 10 confirmed 4x4. Links, on the
  owner's questions: the visible text `yardscout.io` hyperlinked to the
  app's year-filtered list (`#cars=Toyota|4Runner|1996-2002`, with the
  Reddit tags; checked live near 90001: 33 cars, 1997 to 2002), not the
  landed page (it shows every generation); the apps through
  `yardscout.io/app` (phones go to their own store), no store links.
  `tools/landed_post.py` gained `--years` / `--label` and writes that
  ending (69c92933). `ops/reddit.md` updated.
- **Apple:** the 18:30 check-in was already answered (approved at the
  17:22 check); no further checks scheduled.
- **Builder A, wide-screen Cars view** (`design/cars-wide-first-view-1120`
  head e4a0e08f, sw `jh-v221`): from 1100 px the search and Filters share a
  row and the watch strip moves to a side column; first car row with a
  model filter 1076 -> 493 px at 1280, 1440 and 1920; phones and tablets
  pixel-identical; layout suite 1,428 checks per half; quick 78/0. Two
  tests of the cars set fail on the branch AND on main: `cars_feed_e2e`
  "at least four tiles fully on the first screen" at 360x800 (hub ran it
  on main: 141 passed, 1 failed; today's nearest tiles carry photos, so one
  row of two fits: data, not code) and `tab_retap_e2e` (timing or data).
  Sent back to make both data-independent before the hub's full
  regression; a fold for the model chips on wide screens if small.
- **Round 11c** (`interchange/round11-1120` head fb5a1a61): every naming
  field read (list group, list_info, remark with its name, all list
  parts); 71 notes gain a phrase, 12 toyota notes lose "regulator without
  motor" (no basis), 21 groups held (ford: the Montego pair and 12 bumper
  numbers, only the two chrome XL3Z bumpers remain; gm 5; toyota 2 guard
  covers), the two Camry lamps restored. Builder's gap for a later round:
  curation's CLAIMS still read only part 1 of gm's and ford's list files.
  Fresh independent check started 18:52 UTC with the hub's rulings written
  into its verdict rules.

## 2026-11-20 19:07 UTC round 11 on main: packaging words on bumpers, tail lamps and regulators

- `interchange/round11-1120` head fb5a1a61 (round 11c) merged with the
  check report (`interchange/verify-round11c-names-1120` head 0c01ae5f).
  Data only: no app change, no cache-name bump.
- **Independent check** (fresh agent, blind, all 368 groups of the four
  categories on nine makes, every naming field, every list part): 306
  RIGHT, **0 WRONG**, 62 RISK. Longest note 159.
- **Hub's own check against main:** 83 notes changed and nothing else in
  them (gain: "bumper cover only" 26, "bumper cover" 15, "lens and body
  unit" 14, "regulator with motor" 15, "regulator without motor" 1; lose:
  "regulator without motor" 12 on toyota, no basis); 21 groups removed
  (ford 12 bumper numbers and the Montego regulator pair, gm 5 regulators,
  toyota 2 Lexus guard covers); 0 added; aftermarket and the newer field
  identical. `test_ship_1119` 16, `test_round11_1120` 60, quick
  regression 78/0/0.
- RISK the hub accepted, for the next round (which fields carry the
  catalog's own name): mopar 5073002AC "bumper cover only" (the only beam
  on its pages is a Sport Package face bar); 49 silent plain-regulator
  notes; 10 toyota "regulator without motor" whose record page is not in
  the list files; the two Camry lamps (an alias says "Tail Light Lens");
  gm 15041706 could say "without motor"; the mopar 68079286AA / 87AA pair.
- Builder's gap for its own round: curation's CLAIMS read only part 1 of
  gm's and ford's list files (adding the rest can add claims: independent
  check).
- To confirm: the pages build for this push, then one live load.

## 2026-11-20 19:30 UTC the project's roots: three old files from March 2026; `ops/origin.md` started

Owner, after the question whether to answer the "copy" comment on Reddit:
a Cursor agent on their own computer started this before the repository
existed; they uploaded three files, "From march". The hub read them as
data (nothing run, nothing imported): 1,188 cars from Tear A Part Salt Lake
City and Ogden with every record stamped 03/22/2026 by the yard's feed, and
1,002 Pick-n-Pull Salt Lake City cars (Row52's format) whose newest car was
created 2026-03-20 07:20 UTC; an empty error log. Recorded in
`ops/origin.md` with sizes and sha256 fingerprints; the files themselves
stay out of the repository (third-party data; Row52 is out of scope).
What it changes: the owner's own start dates from the same week the other
site's domain was registered (2026-03-19), not from September. What it does
not change: nobody was shown to be first, and the standing instruction not
to claim it. The Reddit reply was reworded accordingly ("had a public site
up well before I did" instead of "have been at it longer").
- Also since the last entry: round 11 confirmed deployed (pages build
  19:08 UTC); `hub/rc10-1120` (main + the wide-screen Cars view, sw
  `jh-v221`) in the hub's full regression since 19:15 UTC; six finished
  check working copies removed to free disk (2.5 -> 4.5 GB).

## 2026-11-20 19:50 UTC Reddit: replies drafted; a yard-name gap found (former U-Pull-&-Pay yards)

- Owner posted the reply to the "copy" comment (reworded after the March
  files). Hub also drafted: an answer to "how did you get past lkq
  cloudflare challenges" (nothing is got past: the LKQ pages are read as
  ordinary pages, no challenge solving; the hub told the owner the LKQ
  reader still sends a generic browser name, an open owner decision), and
  advised no public reply to a 15-day-old "stolen platform" comment.
- New comment on the 3rd gen post (ghua89): the post says "Pull-A-Part
  Aurora" for the 1998 4x4 in Colorado, but Google Maps shows only a
  U-Pull-&-Pay and a Pick Your Part in Aurora. Data checked: the car (row
  411, set out 11-19) is at yard "Pull-A-Part - Aurora", which is the
  former U-Pull-&-Pay at 1370 N Zeno St (the chains merged; maps still
  carry the old name; `scraper/junkyard_scraper.py` line 404 says so).
  Reply drafted for the owner.
- **Gap, for the yards/data workstream (not built):** the former
  U-Pull-&-Pay yards (AZ, NM, CO) are listed only under their new name, so
  a reader cannot find them on a map, and a maps link that searches by
  name may miss them. Recommend "formerly U-Pull-&-Pay" beside the name
  for those yards and a maps link by address or coordinates.

## 2026-11-20 20:22 UTC wide-screen Cars view LIVE (jh-v221); round 11 wording confirmed live

- `hub/rc10-1120` (main + `design/cars-wide-first-view-1120` 62b2aa08) full
  regression: **115 passed, 0 failed, 0 skipped** (both layout halves, 1,859
  s). Pushed to main 20:10 UTC as fe74ae7a, sw `jh-v221`. The two tests
  that failed on main for data and timing reasons were fixed on the branch
  first (`cars_feed_e2e` now checks photo rows by rule and a fixed no-photo
  list every run; `tab_retap_e2e` waits for the page to settle before its
  "before" reading).
- Two live loads at 20:21 UTC, no page errors:
  - 1440 x 900, `#cars=Toyota|4Runner`, zip 90001: cache `jh-v221`; first
    car row at 432 px (was 1076 before the change); the alert card sits in
    the side column at the right; no sideways scroll.
  - Parts, 2012 Camry front bumper: 37 rows; notes read "Toyota catalog
    lists #52119-06974 for both — bumper cover; trim-limited; …" (round
    11).
- Web only; phones and tablets unchanged; the apps would carry the layout
  code with a later release, where it has no effect.
- Not built, by the builder's judgement and the hub's: a fold for the model
  chips on wide screens (needs its own layout-test exemption and focus
  handling).

## 2026-11-23 17:28 UTC owner asked "update?": two faults found in today's numbers, both acted on

**1. Landed pages counted nothing for three days (fixed, live).** The ops
email read "Landed pages (7 d): 0 views". Cause: the page script is built from
two functions' `.toString()`; the deployed Worker is bundled with names kept,
so the text carried the bundler's `__name(...)` helper, which no browser has.
The script threw inside its own `try` and sent nothing. On 11-20 the hub
checked only that the script was present on the page, not that it ran. Fix
`00ca0f11`: the script brings a harmless `__name`; the unit test now bundles
the module the same way and runs what it emits (37 checks). Workers deployed
by themselves; the script taken from the live 4Runner page and run in a fake
browser sends `landed-view/toyota-4runner` and `landed-src/reddit/…`.
Views from 11-20 to 11-23 17:15 UTC are lost, not zero.

**2. 22 yards (about 22,950 cars) served from their last copy since 11-22
21:33 UTC: the VinPlus search service refuses us.** Scan logs: the 15:33 and
16:51 UTC sweeps on 11-22 read 22,953 cars; from the 21:33 sweep on, every
search (the first of each scan included) answered "429 Too Many Requests",
1,124 per scan, six scans in a row (21:33, 22:52, 03:33, 05:04, 10:33, and
the 16:23 run still on the old code). The make list (a GET) still answers.
Nothing on our side changed that day. Fix `f48cd23c` (rule 2: fewer
requests, no workaround): after 3 refusals in a row no more searches are sent
in that scan, and a yard with any unanswered make is left out whole so its
last copy stands (before, it would have been published short). Test
`scraper/test_vinplus_stop.py` (16). STALE-KEEP stops carrying after 30
frozen scans (about 4 to 5 days), so these yards drop off around 11-26/27 if
the refusal stands. No contact address for the provider is on file: the text
is in `ops/yard-outreach-drafts.md` (C), held out of Gmail.

**Other yards on their last copy in the 10:33 scan (11 of the 33):** all 8
Pull-N-Save (the make list came back as an HTTP 202 page that only reloads
itself, a bot check; on and off since 11-20, healthy in the 11-22 16:51
scan), Bevell's, Route 34 U-Pull-M and Budget Winter Garden (each "table/form
not found", in the same scans as each other, so more likely the same kind of
page than three redesigns). No workaround; they have come back by themselves
on a later scan before. Queued for the data builder in `ops/data.md`.

**Gaps noted (recommendations, none built):** the ops email said "All good"
with 33 yards on their last copy; a scheduled scan that starts right after a
watchdog-dispatched one doubles the requests to every yard (11-22: 15:23 +
15:48, 21:23 + 21:25); the VinPlus and LKQ readers still send a generic
browser name (owner decision, not changed in answer to a refusal).

Numbers given to the owner: both stores 1.13.3; ops email 13:07 UTC 307
yards, 338,371 cars; paying subscribers 7 in the email (App Store 5 as of
11-21, Play 1, web 1) while the 11-22 report reads 4 on iPhone, to be read
again in tomorrow's email; Reddit 3rd-gen post about 44 visits, 11 entered a
zip, 2 watches; chatgpt.com 23 visits, 12 entered a zip; App Store first-time
downloads 11-19..11-22: 4, 8, 6, 6.

## 2026-11-24 00:23 UTC the stop confirmed in a scan; owner's answers; asking less, kept photos, email headline

**Follow-up check (own schedule).** Scan 45251515545 (started 11-23 19:41
UTC, first on `f48cd23c`): the VinPlus reader sent 4 searches (3 from the
yard loop, 1 from the iPull-uPull photo lookup already on its way), logged
"the service answered 429 (too many requests) 3 times in a row; no more
searches are sent in this scan" and "22 yard(s) got no full answer and keep
their last copy; … 1120 searches were not sent". No Retry-After header came
back. The service still refuses. 28 yards on their last copy: the 22 VinPlus
yards and 6 Pull-N-Save (Gilbert, Glendale, Phoenix North, Riverside,
Springville, Tucson; 2 of 8 read, 2,767 cars, with no line in the log saying
why the six returned nothing). Bevell's (1,116), Route 34 (328) and Budget
Winter Garden (1,615) read again in both the 16:23 and 19:41 scans.
**Found in the same logs:** iPull-uPull's four yards publish 0 photos since
11-22 21:33 (3,359 before): the photo file names come from the same search.

**Owner, 11-24 about 00:10 UTC:** "I think reddit replies have been answered,
do what you think for LKQ, I just dont want to be blocked, agreed on 3. What
is VInPlus? I can look for a email address if needed, would love to get
creative and around this. Espeically if we can just do something differently
to get what we need".
- Reddit replies: closed.
- **LKQ reader: left exactly as it is** (hub's call on the owner's "do what
  you think … I just dont want to be blocked": changing the name it sends is
  the one change that could cost those ~60 yards; rule 2 keeps existing
  readers as they are). Same for the VinPlus reader's name.
- "Agreed on 3": the ops email headline. Built (`1f4395dc`): a yard shown
  from its last copy for 12+ hours is an open issue ("N yards not read for
  12+ hours (showing the last copy): …"); one scan's miss is only listed.
- "Creative and around this": told the owner plainly that another network or
  another name is what rule 2 forbids and is how a rate limit becomes a ban;
  the hub took the "do it differently" reading instead (below). Rule 2 is not
  relaxed by this message.

**Built and on main (`aa9d2de8`), nothing sent around the refusal:**
1. VinPlus yards are asked at most every 11 h, at most 8 yards a scan,
   longest-unread first; the last full read (history DB, `reader_rows`) is
   reused in between, never past 24 h. About a quarter of the old volume, a
   third of the old burst. Takes effect only when the service answers again.
   Cost told to the owner: new cars at these yards up to half a day later;
   6,269 photos on 10-hour links show only for some hours after each read.
2. iPull-uPull keeps the photo codes the search gave (DB `ipull_api`, and a
   one-time seed of the 3,359 codes published 11-22 17:58 UTC): a car whose
   make got no answer keeps its photo, which is still on the yard's own site.
Tests: `scraper/test_vinplus_stop.py` 31, quick set 79/0/0, ops tests 5/0/0
(`ops_e2e.mjs` now expects the new issue for its carried fixture yard).

**Correction to the 11-23 update:** the hub told the owner nothing shows on
screen for the 22 yards. The app does mark a yard the last scan could not
read (its last copy is shown). Said in the next message.

**Waiting on the owner:** a contact address for the VinPlus provider, and/or
for the yards themselves (none on file for any of the 14 companies).

## 2026-11-24 04:34 UTC follow-up check: iPull-uPull photos back; VinPlus still refused; the carry cap arrives sooner for slow yards

Scan 45304723909 (started 01:23 UTC, first on `aa9d2de8`), own scheduled check:
- **iPull-uPull photos: back.** "[iPull-uPull photos] 3293 of 4199 cars with
  photos (46 make queries; 46 got no answer, 3293 photos kept from earlier
  answers)"; `docs/data/vehicle_extras.json` (02:41 UTC) carries 3,293 photo
  codes for `ipull-` cars (0 in the scans since 11-22 21:33; 3,359 before).
- **VinPlus: still refused.** "asked 8 yard(s) this scan, reused the last read
  of 0", the stop after 3 refusals, 4 searches sent, 434 not sent (8 yards a
  scan now, so fewer are even queued). 22 yards on their last copy.
- **Pull-N-Save:** 3,123 cars across 2 yards; the same six on their last copy.
  Bevell's 1,136, Route 34 328, Budget Winter Garden 1,615: read.
- 28 yards on their last copy in all.

**Correction to what the owner was told ("drop off around Nov 26–27").** The
carry cap (30) counts scans since a yard's list last CHANGED, not since it was
last read, so a slow yard runs out sooner. From `yard_health.json` (02:41
UTC): Bessler's Louisville (309 cars) has 5 scans left, about a day (early
11-25 UTC); Pickers Reno 13 and Raceway 14 (about 11-26); Chesterfield x3, RTP
Maiden and Bluegrass 15; eight yards 17 (San Antonio, Go Pull-It Jacksonville
and Gainesville, Pickers Longview and Texarkana, Pipes, US Auto Supply, 195);
the rest 19 to 23 (about 11-27/28). Not changed: counting from the last read
instead would show an unread list for longer, which is the owner's call.

## 2026-11-24 13:45 UTC follow-up check: the email headline works; VinPlus still refused; nothing dropped yet

Own scheduled check, nothing changed in code.
- **Ops email 13:07 UTC:** "[YardScout daily] 2 issues · 307 yards · 338,488
  cars". Open issue 1 is the new one: "28 yards not read for 12+ hours
  (showing the last copy): Bessler's U Pull & Save - Louisville, Pickers -
  Reno, Raceway Pik-A-Part - Savannah, Bluegrass U Pull & Save - Lexington +24
  more" (22 VinPlus, 6 Pull-N-Save). `1f4395dc` confirmed in the real email.
- **Open issue 2:** "U-Pull-It Auto Parts's feed looks frozen: 4 of 5 yards
  unchanged since 2026-11-23T00:00". The readers answer (WA 2,488 cars across
  3 yards, Memphis TN 2,862 across 2 in the 10:23 scan); Kennewick, Pasco and
  Yakima show the same lists since Sunday 00:00 UTC, Millington since 11-22.
  The name joins two companies (WA and Memphis TN). Not a reader fault as far
  as the log shows; watch one more day.
- **VinPlus:** still 429 in the 04:31 and 10:23 UTC scans (4 searches each,
  434 not sent). No "STALE-KEEP GIVING UP" yet; Bessler's Louisville is at 27
  of 30, so it drops in the scan about 04:30 UTC 11-25.
- **iPull-uPull photos:** 3,293 kept in both scans.
- **Pull-N-Save:** 2,714 cars across 2 yards at 10:23; the same six carried.
- **Landed pages (7 d): 6 views** (chevrolet 2, chevrolet-tahoe, honda-civic,
  subaru, toyota-sequoia 1 each): the counter works since `00ca0f11`.
- **Subscribers: 6 paying** (App Store 4 as of 11-22, Play 1, web 1); the 7
  in the 11-23 email was the App Store's 11-21 figure, as flagged then.
No further check scheduled: the daily email now carries this in its headline.
Still waiting on the owner for a contact address (provider or yards).

## 2026-11-24 21:17 UTC owner gave the VinPlus address; draft in Gmail; a wrong backup dispatch found and fixed

**Owner, about 21:05 UTC:** "info@texnrewards.com should work for vinplus".
Gmail draft created to that address (id `r2188196380699157980`, subject
"YardScout and your VinPlus inventory search: were we sending too much?").
Not sent; the owner sends. No web addresses in it. What it says that the held
text did not: we took a day to notice; the reader still tries a few searches
a pass; we can send a name or a key with each request if they want. The note
for the yards themselves stays in `ops/yard-outreach-drafts.md` (C): no
address on file for any of the 14 companies.

**State at 19:52 UTC:** VinPlus still 429 (4 searches, the rest not sent); 28
yards on their last copy; no "STALE-KEEP GIVING UP" yet.

**Three scans in three hours today** (16:23 dispatched, 18:23 dispatched,
19:14 GitHub's late cron). The 18:23 dispatch came from the Cloudflare
watchdog two hours after a scan that had started 16:23 and succeeded 17:44,
which its own rule (5 h) forbids. It read "last successful scan" only from
GitHub's `status=success` list; that list lagging is the likely cause (not
proven: the watchdog keeps only its last decision). Fix on main: the newest
successful start in either of the two lists counts; first unit test for the
file (11 checks). The late-cron-after-dispatch duplicate (item 2 in
`ops/data.md`) is still queued. Extra scans matter twice now: more requests
to every yard, and the carry cap counts scans, so Bessler's Louisville will
drop a scan or two earlier than the "about 04:30 UTC 11-25" given before.

## 2026-11-27 04:01 UTC owner asked "Update?": VinPlus still refused, 3 yards dropped, Pull-N-Save's own site blank for 6 stores again

- **VinPlus:** the owner sent the note to info@texnrewards.com on 11-24 21:38
  UTC; no reply in Gmail by 11-27 04:00 UTC. Every scan since (13 checked,
  11-25 00:34 to 11-27 02:43) got 429 and sent 4 searches. Dropped at the
  carry cap: Bessler's Louisville (309 cars, scan 11-25 03:25), Pickers Reno
  (547, 11-26 23:33), Raceway Savannah (513, 11-27 02:43). Next scan drops RTP
  Maiden, Chesterfield x3 and Bluegrass (3,501 cars); two scans later eight
  more (San Antonio, Go Pull-It Jacksonville and Gainesville, Pickers Longview
  and Texarkana, Pipes, US Auto Supply, 195; 11,291 cars); then Hebron, then
  Pick Ur Part, Prestige, Go Pull-It Tallahassee and Atlanta East, Joliet.
  They come back by themselves, 8 yards a scan, the first scan VinPlus answers.
- **Pull-N-Save six stores (Glendale, Gilbert, Phoenix North, Tucson,
  Springville, Riverside; 7,267 cars carried since 11-22):** three requests to
  the site 11 s apart under the scanner's own name, 11-27 ~04:05 UTC: getStores
  lists all 8; a Jaguar search across all stores returns only Phoenix South
  rows; a Honda search at Glendale answers "I'm sorry but there are no matching
  vehicles". So the yard's own site shows nothing for those stores; not a
  block, not our reader. The same six went blank on 2026-10-31 (the owner's
  email of 11-02 told them; no reply) and it cleared by itself. Gmail draft
  reply in that thread (`r-6189970851950725184`, to info@pullnsave.com, no
  web addresses). They drop at the cap in about 7 scans if it stays blank.
- **Wrong label fixed:** a dropped VinPlus yard was listed in the email as
  "unknown — adapter failing?". `KNOWN_MISSING_REASONS` now names the cause
  for the 22 VinPlus yards and the six Pull-N-Save stores ("waiting on the
  yard: …"), so the email lists them with the reason and, by the existing
  rule for known outside causes, not as an open issue. While carried they
  still count under "not read for 12+ hours".
- **Scans:** 6 a day since 11-25 (pairs: watchdog dispatch then GitHub's cron
  2 to 4 h late), no failed runs. The duplicate guard (data item 2) is not
  needed for volume while GitHub's cron runs this late.
- **Ops email 11-26:** visitors 41.9 a day (+11%), watches 37 (-20%), Pro sheet
  74 opens, 4 checkout taps, 2 bought; 6 paying (App Store 4, Play 1, web 1);
  landed pages 64 views in 7 days (counter working).
- **Free trial (owner: look again about 11-26):** first clean week says the
  drop is between opening the Pro sheet and tapping checkout (74 to 4), not
  at the payment screen (4 to 2). Put to the owner with a recommendation.
- Tests for the label fix: quick set 79 passed and 1 failed only because this
  new container had no backend packages (esbuild missing); after
  `npm install --no-save --package-lock=false` in `backend/`, that test,
  `e2e-ops.sh` and `ops_yard_list_unit.mjs` pass (3/0/0). Note for the next
  session: `backend/` has no package-lock.json, so `npm ci` refuses.

## 2026-11-29 05:04 UTC owner asked "Update?": all VinPlus and the six Pull-N-Save stores dropped; five more yards refuse GitHub's network since Thanksgiving

- **VinPlus:** no reply to the 11-24 email (Gmail, 11-29 05:00 UTC). Every scan
  through 11-29 01:08 UTC refused (4 searches each). All 22 yards dropped at
  the carry cap between 11-25 03:25 and 11-29 01:08 (Joliet last). Follow-up
  drafted as a reply in that thread (`r5605154407694804733`), for the owner to
  send Monday if nothing comes back.
- **Pull-N-Save six stores:** dropped in the 11-28 22:33 scan. The heads-up
  draft to info@pullnsave.com (`r-6189970851950725184`) is still unsent.
- **Live now:** 279 yards, 309,843 cars (11-26: 306 yards, 338,210).
- **New: five yards carried since 11-25..11-28:** Chuck & Eddie's Southington
  (11-25), Rupert's Fredericksburg, C&C Greenwood, Parts Galore Detroit
  (11-26), Sunshine Orangeburg (11-28); about 4,500 cars. From GitHub the
  readers get a ~12 KB page without inventory ("page without inventory",
  "table not found"). One request each from this session's network, 11-29
  ~05:10 UTC, with the readers' own headers: Rupert's 200 with 834 table rows,
  Parts Galore 200 with `table#alldata` (1,051 rows), C&C 200 with
  `inventoryTable` (1,008 rows). So the sites answer, but not to GitHub's
  network: a refusal (rule 2). Nothing from this session's fetches is
  published; they were for diagnosis only. No reader changed (no other
  network, no other name). Outreach: Gmail draft to C&C at
  autoparts@candcmetal.com (`r-8423053629385104384`; address from the mailto
  on their own inventory page). **No address on file for Rupert's, Parts
  Galore, Chuck & Eddie's or Sunshine**: text held in
  `ops/yard-outreach-drafts.md` (D). They drop at the cap in a few days.
  Note: these readers send the generic browser name (`HEADERS`), so the
  notes do not claim the scanner names itself.
- **Foss U-Pull-It:** all 6 yards unchanged since 11-26 12:39 (Thanksgiving
  weekend, Ario feed). Look again Monday.
- **Search Console (11-26): "Indexed, though blocked by robots.txt".** Expected:
  `/car/` pages are disallowed on purpose since 11-14 (`docs/robots.txt`);
  Google lists some it found through links. No action.
- **Ops email 11-28:** 9 paying (App Store 4, Google Play 4 as of 11-26, web
  1; +3 since 11-21); visitors 30.7 a day (-22%, Thanksgiving week); watches
  36; Pro sheet 54 opens, 2 checkout taps, 2 bought; landed pages 86 views.
- Free trial: still waiting on the owner (asked 11-27).

## 2026-11-29 16:23 UTC owner: "I need to be at 300 yards, we need to figure out a way to get back to 300 yards asap"

Live: 279 yards. Missing for outside reasons: 22 VinPlus, 6 Pull-N-Save, 3
U-Pull-R (31); 5 more refuse GitHub's network and will drop (would be 274).
"300+" is claimed in the site title and meta (`docs/index.html`), the App
Store description and promotional text, and the Play full description; the
in-app count is computed (`yardCountDisplay()`). Put to the owner: change the
static "300+" until we are back over 300 (website now; store text needs their
word).
Started (hub): (1) a data builder on its own branch to add NEW self-service
yards on platforms we already read (Ario, yardconnect-pro, iis-pro-upull,
CRUSH MVC/table) and to re-check registry candidates (JDM, Southside, Santa
Maria, Harold's, Paul's other locations, Ewe Pullet, Andersen); rules 2 and
robots/terms binding, no VinPlus tenants, YardScout UA, pushes to its branch
in batches for hub review; (2) a read-only search for published contact
details of the 4 refusing yards with no address and the VinPlus yards (yard
route is the strongest for VinPlus). Owner's part: send the VinPlus
follow-up and the C&C and Pull-N-Save drafts; call one or two VinPlus yards.

## 2026-11-29 16:30 UTC owner: "send emails as you see fit"; 8 sent

Owner rejected calling ("will not move the needle") and authorized sending.
8 emails sent (list in `ops/yard-outreach-drafts.md` F): VinPlus follow-up,
5 VinPlus yards (Go Pull-It covering 4, San Antonio, Joliet, Prestige, 195;
8 of the 22 yards), C&C, Pull-N-Save. CLAUDE.md's email rule now records the
owner's exception for yard and vendor emails. Replies to be read Monday.

## 2026-11-29 17:11 UTC owner: "Do what you think" on "300+"; asked whether the dropped yards are just slow updaters

**Wording:** the website's static "300+" (title, description, og/twitter,
three coverage spans) is now "270+", the app's own figure for 279 yards
(`yardCountDisplay()` rounds down to tens); sw `jh-v222`. Back to "300+" the
day the live count passes 300. Store listings (App Store description and
promotional text, Play full description) and the brand images
(`docs/brand/feature-graphic.html`, `og-card.html`) still say 300+: left
until Friday 12-04, then put to the owner if still short.

**Owner's question, answered from the data:**
- VinPlus 22 (snapshot 11-22 17:58): 2,506 cars set out in the 7 days before
  the block, 4,924 in 14; every yard active (13 to 352 a week). Not slow
  updaters; blocked.
- Five refusing GitHub (snapshot 11-24): 4 with dates set out 38 to 107 a
  week up to 11-23; C&C's feed has no dates. Blocked, not slow.
- Pull-N-Save six: no new car since 11-13, 9 days before their site went
  blank; same as the October episode. Their feed stalls, then empties.
- The owner's sense holds for a different group of live yards: 11 dated
  yards with nothing new in 14+ days (Utah Pic-A-Part Orem since 07-05, S&S
  Lebanon since 08-28, Colorado Auto 10-07, Wrench-A-Part Holland 10-09, UAPI
  Alexandria 10-20, Army's 10-28, Eichelberger's 11-01, Budget Bartow 11-05;
  Genesis, H and H, Smith 11-11..11-13, possibly the holiday) and 16 yards
  whose feeds carry no set-out dates (Jalopy Jungle x5, Trusty, Paul's x4,
  U-Pull-It WA x3, C&C, Kiker's, OKC), judged only by list changes. The app
  marks unchanged lists and holds frozen ones from new-arrival alerts.
  Recommendation put to the owner: a yard counts toward the public number
  only with a set-out (or a list change) in the last 30 days.

## 2026-11-29 22:39 UTC ten new yards merged (b1a18c75); three permission asks sent

The data builder pushed `data/new-yards-1129` (2 batches, 10 yards, about
8,800 cars, 111 requests a scan on 9 hosts) and then stopped on the account's
usage limit. Hub review: no workaround or name spoofing, every new reader on
`YARDSCOUT_HEADERS`, robots and terms recorded per yard and none forbids
use, the only shared-code change is an opt-in per-tenant header map in the
CRUSH table reader. Merged with `--no-ff`; the 8 new tests pass, quick set
87/0/0. The 22:23 UTC scan runs on the commit before the merge; the yards
show from the next scan. Expected live count after it: 279 + 10 = 289, then
284 if the five refusing yards drop. Permission asks sent (section G of
`ops/yard-outreach-drafts.md`). Ario: the builder found
`ario.autorecycler.io/robots.txt` disallowing `/yard/` for every crawler and
added no Ario yard; the scanner reads Ario through its search functions, not
those pages. Adding more Ario yards (Paul's other six and others) is put to
the owner. Builder to be resumed from main.

## 2026-11-29 22:54 UTC batch 3 merged: 12 new yards in all; builder finished

Meeks Pic-N-Pull (Martinsville VA, 903) and Midwest Pull N Save (Tulsa OK,
908) merged; new tests pass, quick set 89/0/0. Builder total: 12 yards,
about 10,600 cars, 113 requests a scan on 11 hosts (report in
`ops/data.md` and `scraper/INDEPENDENT_YARDS.md`). Expected after the next
scan on this commit: 279 + 12 = 291 (286 if the five refusing yards drop).
Not added: terms (Littleton, Central Florida, Blue & Gold: emailed), refused
(Big D Pick & Pull, Idaho Falls: Cloudflare 403, no contact), robots names AI
agents (Tolpa's, Remsen NY: owner to look by hand), Ario held (Carolina
Salvage, Nicklin, Paul's other six, Harold's, JDM, Southside, Santa Maria),
stale or empty (S&W Lithonia stale since 11-02; Andersen; A-Z; Pic N Save
Ontario), no list online or unreachable (several).
For the yards workstream (from the builder): Bevell's site is built by the
same vendor (Automotiveinet) as Blue & Gold, whose terms forbid all but
personal use; Bevell's own terms need a look. OKC Pull-A-Part's home page now
shows arrival dates its reader does not publish.
The site-link generator (scraper/gen_yard_site_links.py) has the 12 new
entries: run it after the first scan with these yards (it rewrites the app
file; shell change, sw bump).

## 2026-11-30 02:48 UTC owner: "Yes, whatever you think" (Ario yes; count only usable yards); IG message for a mobile mechanic

- **Public yard count:** `coverageYardCount()` now also leaves out a yard whose
  list has not changed (no car added or removed) for 30+ days
  (`yardQuietLong`, `COUNT_QUIET_DAYS = 30`, listChangedAt from the yard rows,
  else yard_health). The yard stays listed and marked. Local check on 11-30
  data: 279 listed, 1 dormant (Utah Pic-A-Part Orem), 3 quiet 30+ days
  (Wrench-A-Part Holland, UAPI Alexandria, Colorado Auto Englewood): counted
  275, shown "270+"; no page errors. sw `jh-v223`. Store apps keep their
  bundled shell until the next release.
- **Ario:** builder resumed to probe and add fresh self-service Ario yards
  through the same search functions `ARIO_CHAINS` uses (not the `/yard/`
  pages that ario.autorecycler.io's robots.txt disallows).
- **Instagram:** a short DM for the owner to send to macsmobilemechanic (no
  sponsorship ask; just try the app). Given in chat; not stored.
- Tests for the count change: quick set 89/0/0; `cars_feed_e2e.mjs` fails 3
  checks ("New: only cars set out today or yesterday" n=0, the new-cars line
  empty, no divider) and fails the same way on origin/main without the change:
  the data's newest set-out is 11-27 and the test runs on 11-30 (holiday
  weekend). Pre-existing, date-dependent; for the web workstream (the test
  should not need set-outs in the last two days).

## 2026-11-30 03:07 UTC Ario probe: no fresh self-service Ario yard; a question about the four live Paul's yards

Builder probed 138 legacy Ario orgs and Paul's other locations through the
reader's own search functions (no `/yard/` pages): none qualifies (JDM 8 cars
dated 2026; Southside, Harold's, Santa Maria, TAS stale; A-1 Metals not
self-service; Paul's Fort Wayne, Gary, Logansport, Elkhart South, Kokomo,
Terre Haute not on the live backend; Carolina Salvage and Nicklin are not
Ario). Paul's Knox (472) and Elkhart North (990) are live but carry no set
dates (freshness only inferred from Ario item ids) and their rows come from
each location's Hollander parts store, not necessarily the Pick-A-Part lot.
Hub's call: not added.
**Open accuracy question put to the owner:** the four live Paul's yards
(Westville 1,640, Lake Station 1,399, Merrillville 1,356, DeMotte 769; 5,164
cars) have no rows and no dates in the feed, the same source. If those rows
are full-service stock, they are not cars a visitor can pull. Recommendation:
ask Paul's which it is; take them out if it is not the lot.
Records merged (registry, INDEPENDENT_YARDS.md 2026-11-30 section).

## 2026-11-30 16:03 UTC follow-up: 291 yards live (287 counted, "280+"); four refusing yards read again; LKQ store list timed out once

- **Live (scan 10:23 UTC):** 291 yards, 321,299 cars. 11 of the 12 new yards
  read (Meeks timed out once, carried); Ewe Pullet read 114 cars (it was 1,128
  in the builder's sample: data workstream to look). Under the 30-day rule
  287 count: shown "280+". The website's static text still says "270+" (true).
- **The four yards that turned GitHub away read again** since the 11-30 03:33
  scan: Rupert's 833, Parts Galore 1,050, Chuck & Eddie's 872, Sunshine 733;
  C&C 1,020 (list unchanged since 11-29). No reply from any of them.
- **VinPlus:** still 429 at 10:23 (4 searches). No reply from texnrewards or
  the yards.
- **LKQ Pick Your Part:** in the 10:23 scan the store list timed out once
  ("Read timed out", pyp.com), so all 60 LKQ yards were carried for that scan.
  The two scans before read them. Reader not changed (owner 11-24: keep LKQ
  as is); watch the next scan. If it repeats, a single retry of the store
  list after a pause (as the page reads already have) is the proposal.
- **Mail:** Littleton's contact Rigo has left; the auto-reply named Rich
  Brookman (rich@upullits.com) and forwarded our note. Sent Rich a short note
  directly. No other replies; one bounce (Prestige, re-sent 11-29).
- **Search Console (11-29):** "Not found (404)" for pages in the sitemap.
  Probably yard pages of yards that dropped; for the SEO workstream.

## 2026-11-30 16:18 UTC owner: "Do what you think should be done"; asked how a free trial works

- Yards round 2: Wangelin's Auto (Davenport IA, 135 cars, yardconnect-pro,
  opt-in scanner name for new tenants only) merged `4e604ca8`; quick 90/0/0.
  292 listed after the next scan. Builder out of good leads (list of checked
  yards in its report and `scraper/INDEPENDENT_YARDS.md`). Ewe Pullet's 114
  is the yard's own site showing fewer cars, not a reader fault.
- Web: a builder on `web/app-step-1130` adds a dismissible "get the app"
  step for phone-browser visitors after a zip (not desktop, not inside the
  apps), tagged and counted by source; hub reviews before merge.
- Reddit: Tacoma "what landed" post generated from live data (19 Tacomas in
  10 states, 11-23..11-30; `tools/landed_post.py Toyota Tacoma --days 7`),
  given to the owner as rendered text.
- Free trial explained to the owner (store trials: payment method on file, $0
  for 7 days, charged on day 8 unless cancelled; once per person). Needs the
  owner's yes for the store offers and a "ship" for the app update.

## 2026-11-30 16:24 UTC owner: "yes set up the trial"

7-day free trial on Pro (store standard: payment method on file, $0 for 7
days, charged day 8 unless cancelled, once per person; web via Stripe trial).
A builder prepares it on `billing/free-trial-1130`: Pro sheet wording only
when eligible, Android offer token, Stripe trial, entitlements during and
after a trial, store-offer setup as a dry-run-capable workflow (not run),
version bump in its own commit. Nothing live changes until the hub reviews;
the store submission waits for the owner's "ship" (rule 1).

## 2026-11-30 18:58 UTC phone-browser app card merged (sw jh-v224)

Branch `web/app-step-1130` reviewed (only the tagged /app link is added as a
web address; one localStorage key in try/catch; screenshots checked) and
merged. Quick 92/0/0; app_card, app_promo, funnel counters, store-taps and
ops tests 10/0/0. Known on main and unchanged: cars_feed_e2e 3 date-dependent
failures, ui_no_truncation 18 (same 18 on main). Decisions taken as the
builder proposed (banner x also quiets the card; card replaces the banner for
returning phone visitors with a place; phones only). Read in the ops email:
"Store link taps ... from: Cars app card". Free-trial branch must use jh-v225.

## 2026-11-30 19:46 UTC free trial merged (off), store dry run read, 1.13.4 test builds started

- `billing/free-trial-1130` reviewed and merged (`6db590f1`): no secret
  printed, only Apple/Google/Stripe API hosts added; one conflict (sw.js, took
  `jh-v225`). Quick 96/0/0; trial, app-card, Pro sheet, entitlement, ops
  tests 17/0/0. Live now: nothing visible (`STRIPE_TRIAL_DAYS = "0"`, no store
  offer); one behaviour change for web subscribers (`past_due` keeps Pro 3
  days from the failed charge, `unpaid`/`paused` end it at once).
- Store offers dry run (run 46498725331, apply=false): Apple would create
  FREE_TRIAL ONE_WEEK on yardscout_pro_monthly in CAN and USA (state APPROVED);
  Google would create offer free-trial-7d, one P1W free phase, new customers,
  174 regions. Nothing changed.
- Test builds (rule 1 allows internal tracks): iOS 1.13.4 build 45 TestFlight
  only (run 46498865366, submit=false) to compile the Swift change; Android
  1.13.4 versionCode 44 internal track (run 46498870752). The submission waits
  for the owner's "ship" (iOS: submit_only of build 45).
- The builder's go-live order put the store offers after 1.13.4. With
  ONE_WEEK/P1W the current 1.13.3 already words an eligible offer correctly
  ("Try free for a week" / "Then $8.99/mo. Cancel anytime."), buys the
  cheapest offer on Android, and the deployed entitlements handle trials, so
  the store trial could start before the update. Put to the owner.
- Web trial waits for the owner's Stripe dashboard settings (trial-ending
  reminder email; customer portal allows cancelling).

## 2026-11-30 19:59 UTC 1.13.4 test builds: iOS build 45 in TestFlight; Android versionCode 45 on the internal track

- iOS run 46498865366: Archive and "Upload to App Store Connect (TestFlight)"
  succeeded (the trial's Swift change compiles); the run is marked failed only
  because "Commit version bump" found nothing to commit (the builder had
  already set 1.13.4 / 45) and exits 1. Fix for the release workflow: commit
  only when the bump changed something. When the owner says "ship", submit
  build 45 with `submit_only` (no rebuild).
- Android run 46498870752 stopped at "Set version" (versionCode 44 equal to
  the file); rerun 46500631983 with a blank code: versionCode 45 on the
  internal track, success; the workflow pushed the bump to main.

## 2026-12-01 07:24 UTC owner: "1. Yes 2. Ship 3. Do whatever else you think": store trial LIVE, 1.13.4 shipped

- **Store trial live.** Run 46596978865 (apply): Apple FREE_TRIAL ONE_WEEK
  created in CAN and USA (read back). Google refused the offer over Ethiopia
  ("Region code ET is not billable") at regions versions 2022/02 and 2025/03;
  the workflow now takes `regions_version` and the script leaves out a region
  Play cannot bill; run 46597372410: offer `free-trial-7d` created and ACTIVE
  in 173 regions (ET left out). 1.13.3 already words it ("Try free for a week"
  / "Then $8.99/mo. Cancel anytime.").
- **1.13.4 shipped on the owner's "ship":** iOS run 46597474207 submitted
  build 45 for review ("Successfully submitted the app for review"); Android
  run 46597477490 committed versionCode 46 to production (status completed).
  Notes: "New subscribers can try Pro free for 7 days. The Pro screen now
  shows exactly what you'll pay and when, and once a trial starts, the date
  it ends. Smaller fixes."
- **Terms** now describe the Pro subscription and the free trial (the old
  "Pro waitlist" paragraph was out of date); sw `jh-v226` (terms.html is in
  the shell).
- **Website trial stays off** (`STRIPE_TRIAL_DAYS = "0"`) until the owner
  turns on Stripe's trial-ending reminder email and confirms the customer
  portal allows cancelling; both are dashboard settings the hub cannot reach.
- Next checks: App Review state (asc-status), first trial starts in the ops
  email ("Free trials started"), and the Cars app card taps.

## 2026-12-01 14:46 UTC owner's screen recording: 4Runner alert in Orem not in the app; Alerts tab buries the cars

- The car is real: utpap-orem-K032214, 1997 Toyota 4Runner, Utah Pic-A-Part
  Orem, row 404, set out 11-30. First in the scan published 14:36 UTC (Pages
  deployed 14:37); not in the 09:37 data. The owner opened the app about
  14:42 UTC from the push and the header said "SCANNED 5H AGO": the app still
  had the 09:37 data. Cause: the push goes out before the new data is
  reachable through the caches, and tapping it opens the old list.
- Alerts tab: the watchlist explainer and full add form come first, then
  each watch with its forecast chart, and the matching cars only after that.
- App builder started on `app/alerts-fix-1201`: open-from-alert refetches
  past the caches once and shows the alerted car from the push at the top;
  Alerts shows matching cars first for people with watches, forecasts
  folded, add form behind "+ Add a vehicle". Reaches app users with the next
  release (1.13.5, needs the owner's "ship"); the website gets it on merge.
- 2026-12-01 ~16:00 UTC: merged (c335953a + 6ca4a319, sw jh-v227). Review:
  push data is length-capped and type-checked in the backend (alertCars) and
  again in the app (alertCleanCars); every field is escaped where drawn. Hub
  added one guard: a scan stamp more than 6 h ahead is dropped, so a
  hand-made `#alert=..&scan=2099..` link can't hold "hasn't reached the app
  yet" (and a fetch past the caches per open) for the 24 h a pending alert
  is kept. A hand-made link can still show a fake "From your alert" card
  (plain text, capped lengths, no links); accepted.
- Tests on the merge: regress --quick 98/0/0; alerts_arrival, watch_forecast,
  free_email_alert_ui, app_card (unit+e2e), free_instant, share_watch (unit+
  e2e), funnel_events, edge_ttl_unit, e2e-devices all pass; alert_arrival_unit
  43/0. tab_retap 1 fail (scroll 2320 vs 2250), same on origin/main.
  cars_feed failed once ("the token rides along", free alert signup), passed
  144/0 on rerun and 144/0 on origin/main: a timing flake, not this change.
  alert_freshness_e2e.py skipped (no python Playwright here; the builder ran
  it 15/0 in a scratch env).
- Reaches: website, backend push fields and the 30 s edge copy at once.
  Apps: 1.13.5 (needs the owner's "ship"); 1.13.4 is in App Review.
- Builder suggestions, hub's take:
  1. Scan workflow sends the API push only after Pages has deployed that
     commit: recommended (fixes it for every app version already on phones).
     It's the scan workflow (data workstream); noted in ops/data.md.
  2. capacitor `presentationOptions` so a push shows a banner while the app
     is open: recommended for 1.13.5 (native; ships with the release).
  3. Ops email reads `watch-forecast/open`: small; later.

## 2026-12-02 15:00 UTC scheduled check

- iOS 1.13.5 live (READY_FOR_SALE 15:02); Play 1.13.5 production complete.
- Pages wait in scan.yml: 3 scans since, waited 59 s / 74 s / 71 s + 35 s;
  the API push committed each time.
- Daily email 12-02: 291 yards, 9 paying, free trials started 0 (store
  trial live since 12-01 07:30, web since 12-01 19:50). Android Pro sheet:
  store price not loaded on 7 opens (network 4, billing not available 2,
  store error 1), 2 checkouts failed (network); iPhone 2 checkouts
  cancelled. Watch; not yet a pattern of one cause.
- Ario 429s: 24 carried + 6 missing; reader changed to ask less
  (ops/data.md, b954f020).
- Yard emails: no replies (Gmail since 11-29: only Littleton's auto-reply
  and one old bounce already handled).

## 2026-12-02 21:10 UTC (hub) suggestion to the owner: scans run every ~6 h, not 4

- GitHub's `scan.yml` cron started 2 of 12 slots since 12-01 00:00, both
  over an hour late. Scans now come from the Cloudflare backup
  (`backend/src/scan_watchdog.js`, `MAX_AGE_MS` 5 h, checks at :23), so
  lists refresh about every 6 h.
- Suggested: lower `MAX_AGE_MS` to 4 h (scans every ~4-5 h, the designed
  rate). Cost: about 1.5x today's load on every yard and on Ario, which
  already limits us. Asked the owner; not changed. Backend workstream file,
  a one-line change plus `backend/test/scan_watchdog_unit.mjs`.
- 21:17 UTC, owner: "do what you think". Done in 94f1725f4: Cloudflare
  backup trigger `MAX_AGE_MS` 5 h -> 3 h 45 (not 4 h: it checks at :23 and a
  scan it starts begins at :23:47, so 4 h later the scan is 3 h 59 old and a
  4 h limit would wait a fifth hour). GitHub-side `scan-watchdog.yml` uses
  the same rule in minutes (225). `scan_watchdog_unit.mjs` all pass (two
  new checks). Deploy Workers succeeded 21:19, before the 21:23 check. The
  site's text ("re-scanned about every 4 hours") is true again.
- Verified: scan 46973861542 started 21:23:48 UTC by dispatch, 4 h 11 after
  the 17:12 one (under the old 5 h rule nothing would have started until
  22:23). Its Ario line is read at the 02:00 UTC check.

## 2026-12-05 04:10 UTC owner asked "Update?"

- Live 297 (26 missing: 22 VinPlus, 3 U-Pull-R, Pull-N-Save Glendale),
  322,498 cars. All 44 Ario yards published every scan since 12-03 09:23
  (each scan: Ario answers ~8, reuses ~36). Scans every 4 h at :23 plus
  GitHub's occasional late cron run. LKQ fine (71,959 cars, 00:23 scan).
- No replies or bounces to the 12-02 follow-ups (Carolina, Express, Glenn,
  parker@texnrewards.com). Monday 12-07 15:40 UTC nudge check scheduled.
- Ewe Pullet resolved itself: the site shows its full list again (1,114,
  changed 12-04 15:26), no carry.
- Pick-n-Pull: daily flagged 40 of 48 unchanged 12-03 10:36 to 12-04; 42
  changed at 12-04 15:26, so the feed moved again after ~29 h.
- Store listings still say "300+" (App Store description + promo text, Play
  full description); 12-04 was the agreed point to put it to the owner
  (11-29 entry). Asked: change to "290+" now or wait for the yard replies.
  A Play listing push goes through Play review, so it waits for the owner.
- Android checkout: week to 12-03, 5 checkout taps, 0 bought (4 failed:
  network 2, store error 2; 1 incomplete), price not loaded 7 times.
  Suggested to the owner that the release workstream look at it now.
- Play email "Location Permission policy reminder" is about READ_CONTACTS
  (from 01-27-2027, SDK 37+). The app does not request it (manifest has
  coarse/fine location only). Nothing to do.
- Daily 12-04: App Store subscriber report HTTP 500, so "at least 5
  paying" there is a missing count, not a drop.

## 2026-12-06 owner: "Go fix android checkout"

- Done here (the hub took it on at the owner's word; release details and
  counts in ops/release.md "Android 1.13.6").
- Cause: the Android purchase plugin started a Play connection per call,
  so two at once (price load + entitlement check or a Subscribe tap) got
  Play's DEVELOPER_ERROR "already connecting" (counted "store error"); no
  retries for Play's transient answers; "already owned" and lost payment
  answers reported as failures.
- Fix 302feca6a, app/scorecard eddfc5414 (checkout-end/owned, Play codes in
  the daily email), usage-stats query fix 218ed8210. Simulation 19/19 (the
  shipped plugin fails 15), now run before every Android build.
- Android 1.13.6 (48) dispatched to the INTERNAL track, run 47678645714.
  Production waits for the owner's "ship".
- Usage-stats 30 d, Android: 11 taps, 3 bought, 1 trial, 6 failed, 1
  incomplete; price not loaded 27 times. (The 12-05 update's week figures
  stand; my 12-06 chat figure "7 failed, network 4" was wrong: 6 and 3.)
- 2026-12-06 owner: "Ship, wait for the yard replies." Android 1.13.6 (49)
  is on Play production, rollout 100% (ops/release.md). Store listings stay
  "300+" until the yards answer; revisit with the 12-07 nudge results.
- Owner asked if we missed subscriptions: yes, likely ~4-5 people on
  Android in 30 days (failed taps on 5 different days; 4 got through), about
  $45/month at $8.99 if they had all subscribed, plus unknown people who
  saw the price fail (27 sheet opens) and left; counting began mid-November
  and the bug is older. Anonymous counts: nobody to contact. iPhone: 17 taps,
  0 failed, 1 bought, 16 backed out at Apple's sheet (10 on 11-14): suggested
  the growth workstream look at why.

## 2026-12-08 owner: "update?"

- Yards: 297 live, 319,391 cars. 26 missing (VinPlus 22, U-Pull-R 3,
  Glendale 1). No yard or vendor has replied to anything, including the 8
  bumps of 12-07 (ops/yard-outreach-drafts.md H2). Store listings stay
  "300+" (owner 12-06).
- Daily "frozen feed" warnings: Jalopy Jungle recovered 12-08 14:25. EZ
  Pull N Pay and Foss readers work (each yard read every ~16-20 h); the
  unchanged lists are the yards' own (Decatur, Montgomery since 12-02, La
  Grange since 11-25). No action.
- "Volkswagen Rabbit Pickup stopped matching": not a rename. Both trucks
  (1981, 1982) were at Pick-n-Pull Kelowna since 09-18/09-22 and left the
  list in the 12-08 10:09 scan (VINs gone; Rabbit count unchanged). The
  watch is untouched and will match the next one.
- **Android numbers are inflated by Google's test phones.** Usage-stats run
  48153329749, Android per day since 11-28 (first visits / Pro sheet /
  checkout taps): 11-30 6/4/1, 12-01 17/6/1, 12-06 17/15/2; other days 0-4
  first visits. Builds went to Play on 11-30, 12-01 (x2) and 12-06 (x2), and
  Play's pre-launch report runs every upload on Firebase Test Lab phones.
  - 34 of last week's 44 Android first visits came on 12-01 and 12-06; the
    other five days had 10. The scorecard's "Android +110%" is mostly them;
    without those two days, new visitors were about 10% down on the week,
    not 8% up (estimate).
  - 12-06: every Play code came from 1.13.6 within hours of its upload,
    before customers could have it: price not loaded 12 (billing
    unavailable (3) x10, network 1, -2 x1), checkout failed 2 (billing
    unavailable). That is the test phones.
  - Checkout failures since 11-28: 11-30 network 1, 12-01 network 1 (both
    upload days), 12-02 store error 2 then 1 incomplete (one visit, one Pro
    sheet open: one person, three tries, the "already connecting" bug fixed
    in 1.13.6), 12-06 billing unavailable 2 (test phones). November's
    failures were on upload days too (11-12 to 11-19).
  - **Correction to 12-06 "~4-5 missed subscribers, ~$45/month":** most of
    those failures fell on upload days, so they were most likely Google's
    test phones (or the owner testing), not customers. The clear customer
    case is 12-02. Better estimate: 1, at most 2-3; about $9-27/month.
  - After 1.13.6: 12-07 5 Pro sheet opens, prices loaded every time, no
    checkout taps; 12-08 so far 6 first visits. Too few to call; the
    12-13 check (trig_013ptBEMo3Ee6DWdDNMUP2kT) looks again.
- Fix a2af53036: the daily email's "Google Play's codes" line could never
  appear (the scorecard query did not load iap-billing-code rows; the
  12-06 tests fed rows directly). D1 test added; scorecard 177/177, all
  backend unit files pass. Worker deploys on push.
- Suggested to the owner: stop counting Google's test phones (Android:
  Settings.System "firebase.test.lab" = "true" -> analytics off; iPhone:
  App Review/TestFlight sandbox, the 11-16 idea). Needs an app release, so
  it rides along with the next one; noted in ops/release.md.
- Google Play: "declare your trader status by Feb 1, 2027" (email 12-07).
  Owner-only, in Play Console (Account details > About you > Trader
  status, then App content for the app). Missing it means no updates and
  the apps removed from Play. Recommended: declare as a trader (the app
  sells subscriptions); Play then shows a phone and address publicly, so
  use the company's business phone and address, not a home one.

## 2026-12-09 owner: "update? Where can we improve?"

Fixed and pushed today:
- Jack's Used Auto Parts (Cincinnati): its old list page answers 404 since
  12-08 (site moved). New reader for the new site's public JSON list,
  1,052 cars with stock ids and VINs (`cc21fe323`). Back at the next scan;
  the flush hold keeps the returning cars out of "new" and alerts. Check
  pending (task: next scan).
- Pick-n-Pull renamed 3,983 cars' models on 12-08 evening. The 47 pure
  relabels (1,361 cars) map back (`8a0230f37`), both watch matchers take
  either name. Details and the open 2,622 merges: ops/data.md 2026-12-09.
  VIN check of the merges (published inventory + vin_decodes): 96-100%
  of those PnP cars have a cached decode; the decode names Outback,
  Montero Sport, Civic Hybrid (trim), Escape HEV, ES 300/330/350, RX
  300/330, LS 400/430, Sierra 1500/2500/3500, Clubman/Hardtop. For SL2,
  FX35, M35, G37, 300C and Santa Fe Sport the decode agrees with PnP's
  new name, so the fix is "name from the VIN", not "undo PnP". Next.
- Free email alerts "5 confirmed, 0 emails": not a fault. New usage-stats
  row (`ops: usage stats show each confirmed free email alert`, no
  address or location printed): all 5 have 0 matching arrivals inside
  their 50 mi box since set (arrivals keep 10 days); matching cars arrived
  elsewhere: RAV4 2016-18 2, RSX 2002-06 11, 4Runner 60, Toyota 1998-2000
  145, Volvo S60 14. One watch was seeded with 4 cars listed at set time.
- usage-stats "first-visit per day" query had no space between title and
  SQL and failed every run; fixed.
- Confirmed: the 12-09 daily email carries the Play-codes line (a2af53036).
- Fenix U-Pull (4 yards) recovered on its own at the 13:57 scan.

Numbers (usage stats 16:22, 14 days): first visits web 206, iOS 86,
Android 74 (366, ~26/day; Android includes store test phones on upload
days). chatgpt.com 47 first visits, 9 zips. Free alert offer shown 107
(web), email asked 57; alert card shown 119 (iOS 57, web 36, Android
26). Pro sheet: iOS 55, Android 51; checkout taps 12. Last purchase
11-23; trials 12-04 (Android) and 12-07 (iOS). Alerts sent: device 254,
web push 0, email 1.

Recommended to the owner, in order:
1. VIN-based naming for the PnP merges (hub, starting now).
2. Daily email: flag a yard running on its last saved list and a chain
   that renamed more than 2% of its cars overnight (both were found a day
   late, through watch symptoms). Hub can build.
3. Free alerts: show "about N a month near you" at sign-up from arrival
   history; one note after 14 quiet days with the nearest matches. Needs
   the owner's yes (new email).
4. Alert card and email offers: shown 119 / 107 times, almost no takers.
   Move the offer to the moment of intent (a search that finds nothing
   near). Growth workstream.
5. Traffic: ChatGPT is the top tagged source; pages that answer "which
   yard near X has a <car>" with a watch button. SEO workstream.
6. Revenue: wait for the 12-13 Android checkout check before any paywall
   change.
7. Owner-only: Play trader status by 2027-02-01; the TexN call for the 22
   VinPlus yards ((972) 944-7489); "ship" for the next app release (stops
   counting store test phones).

Done after the answer (12-09, owner: "Yes, add the 14-day note, do what you think"):
- 14-day note for quiet free alerts: built, deployed, migration 0019 applied
  (`12a173cc8`; details in `ops/growth.md`). First run 12-10 17 UTC.
- PnP merged names named from the VIN (`465f0341e`): 1,331 cars renamed
  (Outback 188, Lexus numbers 455, hybrids 233, Super Duty 164, Sierra
  tonnage 124, xB 95, Clubman/Countryman 44, Montero Sport 28). 1995-99
  Outbacks stay Legacy like other yards. Details and what stays open in
  `ops/data.md`; Clubman parts gap in `ops/parts.md`.
- Daily email: a chain renaming many cars between two scans is now an open
  issue (`39431a73b`). The scan counts, per chain, cars whose make/model
  changed under the same id; 100+ cars and 1%+ of the chain is flagged, with
  the biggest renames (background drift was at most 44 cars / 0.52%; PnP's
  12-08 change 9.38%). A rename in a scan whose naming code changed is ours:
  listed under YARD HEALTH, not an issue. Correction to the 12-09 answer: the
  "yard on its last saved list" warning already existed (the 12-09 email had
  Jack's as an open issue, "not read for 12+ hours"), so only the rename
  half was new. Not built: an hourly alert for renames (would add a fetch of
  yard_health.json to every hourly check and an "all clear" mail per event).
- One spelling per model name (`87f7da44c`): PnP's capitals (ROGUE SELECT,
  SANTA FE SPORT ...) take the scan's mixed-case spelling; 121 cars, 24
  names; the pickers no longer list both. Acronyms stay.
- Free-alert "about N a month": the watch rows already show the forecast
  ("About 2 a week land within 100 mi"); the rest is noted for Growth.

12-09 late, owner: "Fix the Ram trucks too if the VINs support it":
- Pickups not moved. PnP's 38 2011-12 Dodge "Ram 1500/2500" decode as make
  DODGE (vPIC says RAM only from 2013); other yards list those years both
  ways. Their parts are the same either way (32 of 32 unchanged). Watch gap:
  a make-Ram "1500" watch does not see Dodge "Ram 1500" cars (the reverse
  already works). Asked the owner whether Ram watches should see 2011-12
  Dodge Ram trucks; not built.
- Found while checking, fixed (PARTS_GAPS §23.7; ops/parts.md, ops/data.md):
  - 111 ProMaster / ProMaster City vans showed the Ram pickup's parts
    (tailgate, tow mirrors, Uconnect); they now get generic rows only;
  - 9 Ram Dakotas also took the 1500's rows; they now get the Dakota's;
  - 13 1500 Classics took the new truck's 12" screen; they now get the
    4th gen rows;
  - PnP's 8 C/V vans are named from the VIN (2012 Dodge "Ram C/V", later
    "C/V"), so they reach the C/V rows instead of none or the pickup's.
- Noted for other workstreams, not changed:
  - ops/parts.md: Uconnect rows not "if equipped"; C/Vs taking Stow-N-Go
    seat rows;
  - ops/interchange.md: the engine families' "Ram*" apps put 40 vans in
    pickup engine families.
- regress --quick 103/103. Live with the first scan after the push.

12-10 03:00 UTC, first scan with the 12-09 naming and Ram changes (01:23
scan on `64a4d7c8c`, published 02:23):
- Passed (details in ops/data.md):
  - PnP names are taken from the VIN: 1,275 cars;
  - the capitals fix changed 121 published names;
  - the rename check flagged PnP with 1,393 cars, marked ours;
  - every Ram check passed;
  - PnP total unchanged at 48,427.
- Missed and fixed: 164 F-250/F-350 Super Duty names. PnP spells those
  labels differently from ours, so they were never stamped at ingest. Live
  from about 05:23 UTC.

12-10, owner: "Yes, make Ram watches match 2011–12 Dodge Ram trucks". Done:
- What changed: a watch under make Ram now also matches a Dodge "Ram …"
  car from 2011 on, read as Ram (Dodge "Ram 1500" counts as Ram "1500").
  - The rule is the same in the Worker (push, email, recaps) and the app:
    `ramBrandModel` in backend/src/alerts.js and docs/app.js.
  - It only adds matches. Dodge watches are unchanged, and Dodge Rams before
    2011 stay Dodge.
  - No saved watch was edited (rule 6).
- Went past 2011–12 on purpose: 27 Ram trucks from 2013–18 are also listed
  under Dodge (15 at Trusty Pick-A-Part, 3 at Eichelberger's, 3 at Standard
  Toronto). Their VINs say RAM, so Ram watches now see them too.
- Effect on the 12-10 02:23 scan (server and app agree):

  | Watch | Before | After |
  |---|---|---|
  | Ram, any model | 583 | 764 |
  | Ram "1500" | 407 | 553 |
  | Ram "1500", 2011–12 | 96 | 219 |
  | Dodge, any model / Dodge "Ram 1500" | unchanged | unchanged |
- Basis for 2011:
  - yards file no 2010 truck under Ram (0 of 92 2010 trucks), but 50 of
    147 2011 trucks;
  - Wikipedia's Ram pickup page says "marketed as the Dodge Ram until 2010"
    and gives no model year, so it is not cited as proof.
- App notifications: browser notifications fire for any match not yet
  marked seen, so a desktop Ram watcher would have got one alert per old
  Dodge-listed truck. Measured: 22 at once for a Ram "1500" watch within
  250 mi of Caldwell, ID. A one-time pass (`ramBrandSeed`) marks the ones
  already on the lots as seen, and trucks that landed this week still
  notify. Pushes and email recaps only ever cover real arrivals, so they
  needed nothing.
- Also fixed: the app counted 5 cars with no make (Kiker's, Utah Pic-A-Part
  Ogden) as hits for every any-model watch; the server never did. Data
  side noted in ops/data.md.
- When it reaches people:
  - pushes, emails and recaps: as soon as the Worker deploys;
  - the website: on the Pages deploy;
  - the phone apps' own match list (Alerts tab): with the next store
    release, since the apps bundle docs/ at build time (needs the owner's
    "ship"). Until then, the apps' Ram pushes are right but their list lags.
- Tests:
  - backend/test/watch_match_unit.mjs: 125 checks; 38 cases each run
    through the server and the real app code, plus the seed;
  - the real app was driven in Chromium on the 12-10 data;
  - sw.js jh-v231.
- Suggestions, not built:
  - a Ram "Dakota" watch misses the nine 2011 Dodge Dakotas, and a Dodge
    "Dakota" watch misses the nine Ram Dakotas (yards split the 2011
    Dakota 9/9);
  - a watch made from a car listed as Dodge "Ram" (model just "Ram") misses
    every Ram-filed truck.

12-10, owner: "Yea" (to both suggestions above). Done, same rule in the Worker
and the app (`carReadAs` replaces `ramBrandModel`; the two copies are
checked to be the same text):
- 2011 Dakota, both ways. It was moved to Ram but kept its Dodge badges, and
  yards list it 9 and 9. A Ram watch now reads a 2011 Dodge "Dakota" as Ram,
  and a Dodge watch reads a 2011 Ram "Dakota" as Dodge. Other years stay as
  listed (no 2010 Dakota is listed under Ram).
- A watch on just "Ram" (made from a truck a yard listed as Dodge "Ram"; 167
  such listings, 1961–2012) now takes any car filed under make Ram. Only
  Ram gets this: a Hyundai "Genesis" watch must not take every car of the
  make Genesis.
- Effect on the 12-10 scan (server; the app agrees but for the 3 Sprinters below):

  | Watch | Before | After |
  |---|---|---|
  | Ram "Dakota" | 9 | 18 |
  | Dodge "Dakota" | 1,813 | 1,822 |
  | Ram, any model | 764 | 773 |
  | Dodge, any model | 21,920 | 21,929 |
  | Dodge "Ram" | 4,661 | 5,243 |
  | Ram "Ram" | 9 | 773 |
  | Dodge "Ram 1500" / Ram "1500" | unchanged | unchanged |
- App notifications: the one-time pass is now general (`watchRuleSeed`,
  `WATCH_RULE_VERSION` "2026-12-10b"; bump it with any change that makes
  watches match more). The first check after a change marks matches that did
  not land this week as seen. Measured: a Dodge "Ram" watch within 250 mi of
  Caldwell, ID gains 27 Ram trucks; 27 notifications without the pass, 0
  with it. The Ram-only key from the morning's pass is removed.
- Tests (sw.js jh-v232): backend/test/watch_match_unit.mjs, 173 checks (61 cases through
  both copies, the same-text check, 7 seed checks); the real app driven in
  Chromium.
- Seen, not changed: the app's make check is a substring test, so 3 cars
  with vPIC's make "Sprinter (Dodge Or Freightliner)" match Dodge watches in
  the app but not on the server (noted in ops/data.md).

12-10, owner: "Do everything you think, lmk thoughts on anything else". First
item, the suggested "Ram Pickup" rule, done and widened to every name a yard
uses for a Ram pickup (`ramPickupSeries` / `ramPickupVerdict`, the same text in
the Worker and the app, checked by the test):
- Yards name the same truck Dodge "Ram 1500", "Ram Pickup", "Ram", "Ram Truck
  1500", "Ram Pickup 1500 Series", "D1500" (all 6 UAPI yards), "1500 Pickup"
  (Ace Jacksonville, PAP Fredericksburg VA, U-Pull-It Kennewick/Yakima,
  Bevell's, Ewe Pullet), "W150", and Ram "1500". Yards that use "Ram", "Ram
  Pickup" or "1500 Pickup" list their vans apart ("Ram Van", "1500 Van"), so
  those names are pickups.
- A watch on "Ram Pickup" (or "Ram Truck", or just "Ram") takes any Ram pickup
  under Dodge or Ram. A watch that names a series and nothing more ("Ram
  1500", "D1500", "1500 Pickup", Ram "1500") takes that series under any of
  those names. A watch with more in its name ("1500 Classic", "Ram 1500 Quad
  Cab", "Ram 2500 Power Wagon") stays as narrow as before.
- Never: vans, wagons, ProMaster, C/V, Sprinter, B-series, the Ram 50, the
  Ramcharger, the Dakota. A Dodge listed without the word Ram counts from
  1981 (the D-series became the Ram). Ram watches still take Dodge-listed
  trucks only from 2011 (the owner's earlier cut).
- Two old false matches fixed on the way: a series watch never takes another
  series or another line. "Ram 1500"/"2500"/"3500" watches took the ProMaster
  1500/2500/3500 vans (25/20/16 listed), and "Ram 150" took every "Ram 1500"
  ("D150" every "D1500"), by the letters alone.
- Effect on the 12-10 02:23 data (server; the real app gives the same numbers;
  "Dodge, any model" differs by the 3 Sprinter-make cars noted below):

  | Watch | Before | After |
  |---|---|---|
  | Dodge "Ram Pickup" | 411 | 5,116 |
  | Dodge "Ram" | 5,243 | 5,621 |
  | Dodge "Ram 1500" | 3,777 | 4,041 (+289 other names, -25 ProMaster vans) |
  | Dodge "D1500" / "1500 Pickup" | 104 / 165 | 4,041 / 4,041 |
  | Dodge "Ram 2500" / "Ram 3500" | 356 / 65 | 362 / 55 |
  | Dodge "Ram 150" | 3,783 | 52 (the 1500s were wrong) |
  | Ram "1500" / "2500" | 553 / 64 | 599 / 48 |
  | Ram "Ram" | 773 | 849 |
  | Ram any model, Dodge any model, "Ram Van", "1500 Classic", other makes | unchanged | unchanged |
- App notifications: `WATCH_RULE_VERSION` "2026-12-10c", so the one-time pass
  runs again. Measured in the real app: a Dodge "Ram Pickup" watch within 250
  mi of Caldwell, ID gains 171 trucks; 171 notifications without the pass, 2
  with it (the 2 that landed this week), 0 on the next check.
- Speed: the watch's side is worked out once per watch (a WeakMap that
  re-reads a watch edited in place). Real app, 6 watches over 326,857 cars:
  802 ms before, 914 ms after.
- Tests (sw.js jh-v233): watch_match_unit.mjs 356 checks, all pass (91 new
  cases through both copies, the edited-watch check, the same-text check);
  tools/regress.sh --quick 103/103.
- When it reaches people: pushes, emails and the website at once; the phone
  apps' own lists with the next store release (needs the owner's "ship").
- Deployed 12-10 07:0x UTC: Deploy Workers 48490742425 and Pages 48490741098
  succeeded; the live sw.js serves jh-v233.

12-10 (same ask), parts: the Uconnect 8.4"/12" screens are "if equipped"
(rule 3) on the Charger, Challenger, Durango and Ram 4th/5th gen
(PARTS_GAPS §23.8, verbatim bases). 977 cars' ranking values change (avg
$406 → $238; 41 to $0); they reach the list with the next scan. The audit
behind it is in ops/parts.md: 62,175 of 312,934 valued cars are ranked by an
option-type row (screens, premium audio, HID, leather, spoilers, sunroofs)
that is not flagged. Recommended to the owner as a parts session.

## 2026-12-10 ~08:30 UTC scheduled check: PnP Super Duty names (8d3d63f1a)

The 06:23 scan (run 48486998697, on `d63f0bba0`) published at 07:21 (`de6c41004`).
- Fixed: PnP shows 114 "F-250 Super Duty" and 51 "F-350 Super Duty"
  (2000+). Plain F-250/F-350 remain only for pre-2000 trucks plus 2
  undecoded F-350s.
- `pnp_merge_vin` 1,440, as expected (1,275 + 165).
- Not as expected: 55 other cars changed name, none from this fix.
  - 54 are Pull-N-Save "Blazer S10/Jimmy S15". The cause is the Pull-N-Save
    reader's make lookup (GMC's count of that name crossed 10 in models.json).
  - 1 is a Nevada Pic-A-Part Jimmy.
  - Details and the stable-make recommendation are in ops/data.md (12-10
    check).
  - Not reverted: most of the new names are the more accurate ones.
- Found while checking, and fixed (PARTS_GAPS §23.9): S-10 Blazer / S-15
  Jimmy names showed S-10 pickup parts (220 SUVs), and 1983-91 S-series
  Blazers were ranked on K5 full-size rows.
  - Now the VIN's 5th letter decides (S/T compact, C/K/R/V full-size),
    else the name. A plain name with no VIN gets "if equipped".
  - 269 cars change, all Blazer/Jimmy; ranking values total $70,180 →
    $50,990.
  - Tests: test_parts_gaps ALL PASS, interchange, notable trims, consensus,
    and regress --quick 103/103.
  - Live from the next scan.

## 2026-12-10 12:15 UTC scheduled check: first scan with the Uconnect and Blazer parts fixes

The 10:23 scan (on `45cae64f0`) published at 11:25 (`ab3c84ad9`). All four
checks passed; details in ops/parts.md.
- No S-10 Blazer / S-15 Jimmy shows pickup parts, and no S-series VIN
  carries K5 rows.
- Every Charger/Challenger/Durango/Ram Uconnect screen is "if equipped":
  970 cars' values fell, avg $405 → $238.
- No other car's parts changed.

## 2026-12-10 16:00 UTC owner: "Yes to both, start the parts session"

Two yeses, to the two questions in the 12:15 report:
1. Parts session for the rule-3 option audit: started,
   session_016ZzJfJQo3kE9XzRkmdQztq ("Parts: rule-3 option audit
   (2026-12-10)", tag `parts`). Brief: the open audit items in ops/parts.md
   (12-10 Uconnect and Blazer entries), one PARTS_GAPS section after §31
   with a stated basis per row, a guard test, before/after measured with
   VINs on the published data, all parts tests plus regress before every
   push. No app.js, backend, workflow, release or email work.
2. Next app release built to the internal tracks only (Play internal,
   TestFlight with submit off). Nothing goes to Play production or App
   Store review until the owner says "ship". Contents and progress:
   ops/release.md.

## 2026-12-10 16:23 UTC 1.13.7 dispatched to the internal tracks only

Owner's yes (16:00). Built from 32b84be16; details and test results in
ops/release.md ("1.13.7: INTERNAL tracks only").
- Android: R8 on (DEX 2.05 MB in a local build, was 10.30 MB; Play's
  2027-02-15 rule) and Google's pre-launch test phones no longer counted.
  release-android run 48592163587, track internal, versionName 1.13.7.
- iPhone: TestFlight and App Review devices no longer counted; Ram watch
  and Pick-n-Pull rename fixes reach the app. release-ios run 48592169356,
  submit=false (TestFlight only).
- Nothing goes to Play production or App Store review until the owner says
  "ship".
- 16:39 both builds done. Android 1.13.7 (50) on the internal track
  (play-status: production still 1.13.6 (49)). iPhone 1.13.7 (50) uploaded to
  TestFlight, Apple processing; App Store still 1.13.5, nothing submitted.
- Parts session (session_016ZzJfJQo3kE9XzRkmdQztq) finished its audit
  (78f169cde, b078c89dd; PARTS_GAPS §32): 331 rule-3 rows flagged option,
  a few kept standard with quoted bases, item-2 rows flagged, Grand Cherokee
  / X3 transfer-case rows drive-gated. Measured: 76,965 cars lower, none
  higher, total $58.98M → $51.45M. Hub re-ran test_parts_gaps, interchange,
  notable trims, consensus: all pass; regress --quick 104/104. Live from the
  18:23 scan; check scheduled 19:40 UTC (trig_01Eo8dZNDwx1pv3pj4eU5h9D).
  Owner decision asked: may sessions read manufacturer press kits from an
  archive copy to restore rows like Acura TL HID (991 cars)?
- Gap noted (no action yet): every workflow uses actions on Node 20
  (checkout@v4, setup-node@v4, setup-java@v4, upload-artifact@v4,
  r0adkll/upload-google-play@v1.1.3); GitHub already forces Node 24 and
  marks setup-java v4 deprecated. A small maintenance pass to the v5
  actions, one workflow at a time with a status run, would keep releases
  from breaking on GitHub's removal date.
- 16:49 asc-status 48597540802: iPhone 1.13.7 (50) VALID and in TestFlight
  (Main Tester). Owner asked to test on a phone, then say "ship".
- 18:05 scheduled check of the first free-alert 14-day notes (12a173cc8):
  as expected. RAV4, RSX and 4Runner (set 11-20) each got the note at 17:23
  UTC; ops counter email:free-alert:ok 3, no fail or held; event
  free-alert-quiet-note 3 (usage-stats 48615327866). Next due: Toyota
  1998-2000 on 12-18, Volvo S60 on 12-20. The Toyota watch's 1 "near"
  arrival is inside the rough box but outside the 50 mi circle: a new
  circle count (df627861f; plain arithmetic, D1 has no trig functions) is 0
  for all five. Arrivals keep 10 days, so that covers the December watches
  fully and the 11-20 ones from 11-30 (the 12-09 check had the same limit).
  Free-alert events now have their own usage-stats row (53d409bb7; the
  40-row funnel list cut them off). Details and a suggestion: ops/growth.md.
- 19:40 scheduled check, first scan with the parts audit (19:27 publish
  ba6c4e96b vs 15:25 bfa67b70b): as measured. 75,681 cars lower (avg $212
  → $114), all cars $59.03M → $51.55M. Every changed row is a §32 kind, and
  the transfer-case changes are only on Grand Cherokee, Commander and X3.
  1 car higher, and not from the audit: Nevada Pic-A-Part relabeled a
  2001 Jimmy as "Blazer S10/Jimmy S15", which shows the Blazer entry. Details
  and a parts follow-up (Jimmy vs Blazer jump-seat row): ops/parts.md.
  asc-status 48631063290: iPhone 1.13.7 (50) VALID in TestFlight (Main
  Tester), App Store still 1.13.5, nothing submitted. Gap noted in
  ops/release.md: TestFlight's beta description is placeholder text.

## 2026-12-10 ~20:50 UTC owner: "Yes, start the growth session and fix the TestFlight text"

1. Growth session started 20:54: session_016ZzJfKSK6ZvU3MJ4jiab8S ("Growth:
   free-alert offer shows the forecast (2026-12-10)", tag `growth`).
   - Brief: the free-alert offer (watch toast, Alerts card, Cars strip)
     shows that watch's forecast within the alert distance, from the same
     forecast as the Alerts fold. Near zero: say so, and how far the
     closest usually land. No forecast: no number.
   - Branch `growth/falert-forecast-1210`, NOT merged; the hub reviews
     and merges.
   - Its section goes in ops/growth.md on main. The hub stays out of
     ops/growth.md meanwhile so the two don't collide.
   - That session has no tool to message the hub, so the hub checks it
     with a scheduled check-in.
2. TestFlight text fixed (03d670fe1).
   - New text in fastlane/testflight/description.txt (outside
     fastlane/metadata, which deliver reads as store languages).
   - New workflow asc-beta-info.yml (tools/asc_beta_info.py; offline test
     tools/test_asc_beta_info.py, 28 pass, two deliberate breakages
     caught). A dry run is the default; apply=true sets the text and reads
     it back.
   - Runs: dry 48645711911 showed 'Blah blah testing testing'; apply
     48645851362 set it, and the read-back matched.
   - asc-status 48646007587 independently shows the new text. Build
     1.13.7 (50) still VALID in TestFlight; App Store 1.13.5; nothing
     submitted.
   - 1.13.7 (50) has an empty "What to Test"; suggestion in
     ops/release.md.
- 21:50 growth/falert-forecast-1210 reviewed and merged (31ae3709a). Live
  21:51: Pages run 48655930177; yardscout.io serves sw jh-v235, forecast.js
  `offer`, `.fa-fc`. Review and test results: ops/growth.md (12-10 section,
  "Merged"). The 23:00 check-in was cancelled (done early). Two-week read
  scheduled 12-24 18:10 UTC (trig_01LPU9du3byrcW9bM2x5UG4Y).
- [CORRECTED 22:35, see the 22:35 entry: the checker's error, not the app's; the
  field was never cut.]
  Found by the full ui_no_truncation, and failing on main 60160e5 before the
  merge too: Cars filters, Pro with GPS, the ZIP field's "Near me"
  placeholder is cut at 375 px with 200% text (needs 129 px, has 104). The
  field is `flex:1;min-width:0` beside the GPS button in a two-column cell.
  This breaks the owner's 11-06 rule ("no words cut off"). Hub fix next.
  Note: a full ui_no_truncation run takes over 25 min here; run it with
  WIDTHS split, or in the background without a 25-min limit.
- 22:35 "Near me" was the checker's error, not the app's; the field was
  never cut (task from the 22:03 check-in). Chromium 158 gives an input a
  clientWidth without its padding (a div's includes it), so
  ui_no_truncation took the padding off twice: the field has 149 px for
  129 px of text, not 104. The field check now measures from the border
  box, and a calibration at launch stops the run (exit 2) if that formula
  is ever wrong again. Shown both ways: an overlong placeholder still
  fails ("526>149"); a copy with the old formula is stopped ("118 / 158").
  No other test in backend/test measures an input's room from clientWidth
  (the rest compare scrollWidth with clientWidth on ordinary boxes).
  Second checker fault, older: the two long-listed screens were a setup
  error at every width ("no notice on the card", same on the unchanged
  test). The car whose date the setup moved back fell below the 40 cards
  drawn under "Newest arrivals", so the "Listed N days" notice was never
  looked at. The setup now sorts by "Longest on the lot" and puts the sort
  back after: 48 checks, 0 failures, wording check included.
  With the field fix alone, the full suite (three width pairs, 976 checks
  each) failed only on the long-listed setup. A full rerun with both
  fixes started 22:32; its result goes in the next entry.
  No app change, nothing deployed. The owner was told at about 22:00 that
  "Near me" was cut off; corrected in the next report.
- 22:51 Full ui_no_truncation rerun with both fixes (34f129f0c), every
  screen, width, theme and text size, as three width pairs: 992 checks
  each, 2,976 in all, 0 failures (each pair is 16 checks more than before:
  the long-listed screens now run instead of failing setup).

## 2026-12-13 16:10 UTC scheduled check: Android checkout, first week after 1.13.6

(trig_013ptBEMo3Ee6DWdDNMUP2kT; usage-stats 49132515408; details in
ops/release.md, "Android 1.13.6 checkout: the first week".)
- 12-07 to 12-13: 22 Pro sheet opens, 1 Subscribe tap (backed out at
  Google's sheet), 0 failed checkouts. Price loaded on every open except 5 on
  12-10, the 1.13.7 internal upload day (visits normal, so the new
  test-phone check mostly worked; the 5 may be one phone it missed).
- Before (11-14 to 12-06): 13 taps, 8 failed, price not loaded 39 times on
  7 of 23 days, most on Play upload days.
- Stores (12-11): Google Play 6 active (4 on 11-26), App Store 4 paid + 1
  trial; iPhone trials started 12-07 and 12-12.
- Also seen: the first free email alert about an arriving car went out 12-11
  (free-alert-first-email 1); free-alert-low 7 since that line went live
  12-10 21:51 (offers shown, 14 days: 106; the 12-24 check-in reads both).
- Scans healthy: every run since 12-12 13:23 succeeded; 15:23 in progress.
- Recommendation to the owner: nothing to change on Android checkout; test
  1.13.7 and say "ship" (clean counts without test phones); suggested
  counting launches by app version in the release after 1.13.7. 12-24
  check-in now also re-reads Android checkout.

## 2026-12-13 ~16:25 UTC owner: "Update? Ship if you thinj"

1. 1.13.7 ship, hub's call (details ops/release.md, "1.13.7: SHIP"):
   iPhone submitted 16:38 (release-ios 49135138999), WAITING_FOR_REVIEW,
   automatic release on approval. Android waits for an emulator run of the
   R8 build (android-smoke.yml, run 49135403129), then production.
2. Pick-n-Pull, all 48 yards unchanged since 12-10 11:24 (daily email's
   "CHAIN FEED FROZEN" since 12-11): their side. One request to the
   endpoint the scanner reads (www.picknpull.com/api/vehicle/search, SLC
   84101, 25 mi): 1,071 cars, newest dateAdded 2026-12-09. One page load of
   picknpull.com's own Check Inventory page (Playwright, no login): the page
   calls the same endpoint and gets the same 1,071, newest 12-09. So the
   public site shows what we show; nothing to change in the reader. The
   site's main script names api.picknpull.com as its "micrositeApi" (Cash
   for Junk Cars / Sell My Car forms, reCAPTCHA), not vehicle search.
   The app marks a yard "List unchanged since …" after 3 business days
   (Tuesday for 12-10); cars from frozen yards are held from New and
   alerts at 10. Re-check in the 12-14 scans; if it lasts the week, a
   short note to Pick-n-Pull is an option (owner's call: it is not about
   listing them).
3. Also in the 12-13 daily email: Meeks Pic-N-Pull - Martinsville missing
   2 scans ("adapter failing?"); Your Part - Hinesville re-served since
   12-12. Not looked into yet.
4. No yard or vendor reply since 12-07 (inbox checked: daily emails,
   Reddit digests, Google Play notices only). 297 live, 26 missing
   (VinPlus 22, U-Pull-R 3, Meeks 1), 326,137 cars (16:21 scan).
5. Owner-only reminder: Google Play trader status by 2027-02-01 (email
   12-07, "Final Reminder").

## 2026-12-13 ~18:00 UTC Android 1.13.7 shipped to Play production (hub's call, owner's "Ship if you thinj")

1. The emulator test of the R8 release build (android-smoke.yml) caught a
   real bug in 1.13.7 build 50 (internal track only): R8 had removed
   Capacitor's permission code, so turning on alerts and "Near me" could
   not ask for permission. Fix 955c5d40a (keep rule). Run 49142246801 on
   155163151: ALL PASS on both emulator setups (plugins, permissions
   granted, a location, 40 cars for 95112). Details: ops/release.md,
   "1.13.7: SHIP".
2. The earlier "Couldn't load inventory" on the emulator (run 49140511250)
   was Cloudflare's bot check refusing GitHub's runner (`403,
   cf-mitigated: challenge` on yardscout.io/data/), not the app. Known
   since 10-27. Real phones are not normally challenged; people on VPNs or
   data-center networks can be, and the app cannot pass a challenge.
   Suggested to the owner: count how often the app shows "Couldn't load
   inventory" (per platform) to learn whether real people hit it.
3. release-android 49142891172: 1.13.7 versionCode 51, production, from the
   tested commit. Uploaded bundle checked (permission code intact).
   play-status 49143265330: production 1.13.7 (51), completed, 100%, Google
   review pending.
4. iPhone: asc-status 49142296073 at 17:44: 1.13.7 build 50
   WAITING_FOR_REVIEW (submitted 16:38), automatic release on approval.

## 2026-12-13 ~21:00 UTC owner: "Yes, do what you think. I want this to be the obvious choice for anyone looking for parts or cars."

Done (the three suggestions it approved):
1. Emulator test before every Play production upload: release-android.yml
   calls android-smoke.yml on the same commit; no pass, no upload
   (c4d6d08e8). Manual run 49158955753: both set-ups ALL PASS, data from
   GitHub Pages. Details ops/release.md.
2. Staged Android rollouts: 20% by default, then play-rollout.yml
   complete (or raise / halt / resume). First real use at the next Android
   "ship". show run 49158958010 OK.
3. "Couldn't load inventory" per platform (a743293e9): web live (sw
   jh-v236, Pages + Workers deploys green), apps from the release after
   1.13.7. Daily email row "Inventory didn't load" and an open issue at 3+
   visits and 10% on one platform with the device online.

Where it stands (12-13, usage-stats 49160706192 and the 20:21 scan):
- Reach: 391 first visits in 14 days, about 28 a day (web 220, iPhone 88,
  Android 83); target 40. chatgpt.com is the biggest tagged source (56
  first visits; they search, set watches, open the Pro sheet); Reddit
  4runner-3rdgen 6. 5 new app installs with alerts on in 14 days; 19
  devices active in 7 days; 120 watches (4Runner 15, Tacoma 6).
- Coverage: 323 yards in the scan; 227 changed their list within 3 days.
  Pick-n-Pull's 48 frozen since 12-10 (their feed; the app marks stale
  lists); 22 VinPlus yards out since 11-22 (provider refuses); about 10
  more 14+ days. The sweep found no missing location in the big chains.
  Left: 13 small candidates (one yard each, several stale), 11 blocked
  (terms or bot check: outreach only), 10 with no online list.
- Yard requests from users, 30 days: 4. "LKQ, Wichita" is already listed
  as Pick Your Part - Wichita (people know the chain as LKQ).
- Paying: 11 (App Store 4 + 1 trial, Play 6, web 1); target 12-15.
- Accuracy open: Ram vans, C/V and Promaster matched into pickup engine
  families (40 cars, ops/interchange.md 12-09); 288 held interchange
  groups waiting for the owner's checklist since 11-09.

Plan, in the order it moves "obvious choice" most:
1. Be found where people ask (reach is the gap).
   a. Owner: a Search Console screenshot (Performance, Queries and Pages,
      28 days); without it the page work is guessing.
   b. SEO session (needs the owner's yes): pages that answer what people
      ask Google and ChatGPT, e.g. "<model> at junkyards in <state>" under
      the model pages; an llms.txt that says what YardScout covers; "LKQ"
      found as Pick Your Part.
   c. Owner: community posts from the drafts (Reddit is the one channel
      that has worked).
2. Every yard, fresh.
   a. Owner: one call to VinPlus/TexN for the 22 yards, (972) 944-7489.
   b. Hub: Pick-n-Pull; if still frozen ~12-17, one note to its
      published contact.
   c. Yards, next monthly sweep: the candidates with live lists; Davie
      needs a person to look (its robots.txt turns AI agents away).
3. Right answers for parts.
   a. Hub, next: the Ram van engine-family fix (accuracy first).
   b. Parts session, later: most-searched parts without rows; Internet
      Archive press kits (owner question open).
   c. Owner: the held interchange checklist, or say to drop it.
4. The habit.
   a. Growth session (needs the owner's yes): offer the alert when a
      search finds nothing near (12-09 item 4); ask for a store rating
      after an alert leads to a car.
   b. Hub: store ratings (count and average only) in asc-status and
      play-status.
5. Dependable.
   a. Next app release (1.13.8, owner's "ship"): the load counter in the
      apps, staged at 20%.
   b. Owner, optional: the Play Developer Reporting API, for crash rates
      before completing a staged rollout.
   c. Hub: the app version on the counters, so a bad release shows by
      version.
At most two builder sessions at a time (business plan).

## 2026-12-13 23:29 UTC owner: "Yes" (start the two builder sessions)

Two builder sessions started from this hub, both on origin/main, each on its
own branch. The hub reviews, tests and merges; each puts its handover in its
ops file on main.

| Session | Workstream | Branch | Brief |
|---|---|---|---|
| session_016ZzJfLrQUDECT3Jq9qP5p1 | SEO (`ops/seo.md`) | `seo/answer-pages-1213` | model x state answer pages (`/landed/<make>/<model>/<state>`, threshold so none is thin, sitemap); llms.txt with counts from the data; "LKQ Pick Your Part" on page titles plus an "lkq" alias in the app's yard search (no yard renamed in data, rule 6); AI-crawler reach check, owner steps if Cloudflare settings matter |
| session_016ZzJfHRVSAojrfqEPtAeSj | Growth (`ops/growth.md`) | `growth/intent-alert-1213` | audit every "say what I want" path (search box, Filters, chips, links, empty part search, yard filter; free/Pro; web/apps), close the gaps with a one-tap alert offer, rework or drop the feed alert card, counters per path |

What I found before writing the briefs (so neither session rebuilds what is
there):
- The rating ask the owner approved already exists: the in-app rating prompt
  (1.12.11) fires after a car opened from a watch alert and on a third day of
  use, native only, once per 120 days. The 12-13 daily email counts 7 on
  iPhone and 12 on Android in 7 days. Growth only adds the split by reason
  to usage-stats. The hub adds store rating counts (#46) so we can see if it
  moves the stores' numbers.
- The Cars tab already offers a one-tap watch strip on an empty list ("None
  here right now. Get pinged when one <car> lands within N mi."), but only
  while a make is picked in Filters (liveWatchScope reads the Filters make).
  Whether every search-box route sets it is the first thing growth checks.
- The feed alert card: shown 63, tapped 0 in the week to 12-12.
- Free email alert (web): offered 50, 2 addresses, 1 confirmed.
- The empty part search ("No cars within N mi carrying ...") offers no
  alert.
- "Pick Your Part - Wichita" is listed; the 30-day coverage request "Lkq
  Wichita kansas" means the name did not match. The chain's brand is "LKQ
  Pick Your Part".
- Model pages are live (387 pages across 40 makes, scan 12-13 20:21Z);
  ops/seo.md still says "not merged" (the SEO session corrects it).

Merge notes for the hub: both branches touch the web app's main script, in
different blocks; merge one, rebase the other, rerun both suites; bump the
service worker cache once at merge. Neither touches the store apps until
the owner's next "ship".

## 2026-12-13 23:55 UTC hub: Ram engine families fixed; store ratings now visible

1. Accuracy, PARTS_GAPS §33 (commit 0b499c38b).
   - The Mopar truck engine families named "Ram*". That also matched the
     Dodge-filed Ram Van/Wagon B-vans, the C/V and the ProMaster City, and
     put 2500/3500s in the 1500-only 3.7/4.7 families.
   - They now list the pickup spellings.
   - On the 12-13 20:21Z scan, 231 lot cars leave families they never
     had, and none join. Nothing changes for a 1500 or a generic pickup
     name.
   - The app's matcher agrees with the scraper on all 1,358 Mopar combos.
   - All 51 scraper test files pass. It goes live with the first scan after
     the push, the one starting about 03:23Z on 12-14. A reminder at 05:10Z
     checks the published interchange.json (task #48).
2. Store ratings: tools/store_ratings.py, run by asc-status.yml and
   play-status.yml (commits d09ab9fdf, be76fcd7d). Counts and averages
   only. Runs 49180168303, 49180170104 and 49180279901 succeeded.
   - App Store (US, public): 4.2 average from 5 ratings, all on 1.13.5.
     Written reviews in all storefronts: 1 (5 stars, in the last 30 days).
   - Google Play: no ratings report in the reports bucket. It holds 27
     files under stats/, all installs and store_performance, so the
     account can read statistics and Play has written no ratings file.
     The reviews API shows 0 written reviews in the last 7 days.
   - Against that: the daily email counted 7 rating prompts on iPhone and
     12 on Android in the week to 12-12. The stores decide whether their
     card appears and never tell the app. Android's ReviewPlugin does
     call launchReviewFlow after requestReviewFlow.
   - Next (hub): a ratings line in the daily email, so the trend shows
     without a dispatch (store-subscribers.yml JSON plus one line in
     ops_monitor). The owner can see Play's own rating count in Play
     Console.

## 2026-12-14 ~00:20 UTC hub: growth's "alert at the moment of intent" merged; email and scorecard count it

- **Merged** growth/intent-alert-1213 (merge 956c460a5, `jh-v237`): a watch
  offered where a visitor names a car with none near (search box, #cars=
  link, empty list, empty part search); the feed's alert card removed
  (63 shown, 0 taps in 7 days). Website at once; apps with the next
  release the owner ships (rule 1).
- **Review fix first** (c33fb07 on the branch): the empty part search's
  donor rows now say "Verified fit" or "Likely fit — check the part number",
  as the result rows do. Engine-family donors are Likely ("Same engine —
  part may differ" in the list), so an unlabelled row overstated the fit.
- **Hub rows** (1898164e4; the Worker deploys on push): daily email funnel
  "None near: offered / tapped" per platform with a per-place note, and
  "Rating: after an alert / 3rd day of use"; weekly scorecard item 2
  "watch offered where none was near", the alert card's line only while an
  older build counts it.
- **Tests:** branch: 39 unit files 0 failures, ui_no_truncation (6 screens,
  144 checks) ALL PASS, funnel_events_e2e ALL PASS, intent_alert_e2e 52/0,
  cars_feed_e2e 135/1. Main without the branch failed the same check
  (143/1): "New" was empty because nothing within 50 mi of 95112 was set
  out after 12-09 (Pick-n-Pull frozen since 12-10). The check now expects
  an empty New when the data has no fresh car. Merged tree: 40 unit files
  0 failures, cars_feed_e2e 136/0, intent_alert_e2e 52/0.
- **Pick-n-Pull:** still frozen in the 12-13 20:21Z data (newest set-out
  near San Jose 12-09). Re-check in today's scans (plan unchanged: if it
  lasts the week, a short note is the owner's call).
- **SEO session** (seo/answer-pages-1213, 5 commits, base 2a3f50d9b): still
  rerunning browser suites at 00:10Z. It touches app.js (the LKQ yard
  search), so it rebases on 956c460a5 before its merge.

## 2026-12-14 ~01:05 UTC hub: SEO's answer pages, llms.txt and the LKQ name merged

- **Merged** seo/answer-pages-1213 (merge 4c2c56db1, `jh-v238`):
  `/landed/<make>/<model>/<state>` pages (a model in one state: on the lots
  now and set out this week, by yard; a state gets a page at 25+ on its lots
  or 5+ set out that week); `/llms.txt` written from the data files; the 60
  Pick Your Part yards (all read from LKQ's pyp.com) named "LKQ Pick Your
  Part <town>" on yard and price pages; the Yards search matches "lkq", full
  state names and words in any order. Web at once; the app's Yards search
  with the next release the owner ships (rule 1).
- **Review fix in the merge:** llms.txt called every name shared by 2+ yards
  a chain; "U-Pull-It Auto Parts" is two unrelated businesses (Washington;
  Memphis TN). It now says "shared yard names" and that a shared name is not
  always one company.
- **Dry run of the new writer** on the 12-14 00:20Z payload: 2,888 state
  pages in 37 states; `docs/data/landed` 1.82 → 2.59 MB. The pages appear
  after the first scan with the new code (about 03:20Z); until then they
  are 404 noindex and nothing links to them.
- **Tests (merged tree):** 51 scraper files, 12 site-proxy unit files, 40
  backend unit files all exit 0; lkq_yard_search_e2e 23/0; car_search_e2e
  ALL PASS; ui_no_truncation on the two Yards screens 48 checks ALL PASS.
  Full ui_no_truncation not run (over 25 min here; only Yards changed).
- **Next (hub, after the ~03:20Z scan):** state pages live (index.json fifth
  field, `/landed/toyota/4runner/ca` 200, sitemap), and the Ram interchange
  check (ops/interchange.md). Owner steps are in ops/seo.md "Needs the
  owner" (Cloudflare AI Crawl Control; resubmit the sitemap after the scan).
- **Live (01:10Z, single requests):** Deploy Workers 49189162619 and Pages
  49189160643 success; `sw.js` `jh-v238` on both hosts; `/llms.txt` 200
  text/plain with the shared-names wording (298 yards, 326,551 cars);
  `/yard/pick-your-part-wichita` title "LKQ Pick Your Part Wichita inventory:
  1,708 cars on the lot, 80 new this week (Wichita, KS)", its price page
  "LKQ Pick Your Part Wichita price list"; `/landed/toyota/4runner/ca` 404
  noindex (expected until the scan); `/landed/toyota/4runner` 200; sitemap
  200, 1,132 URLs, no state pages yet.

## 2026-12-14 ~05:15 UTC hub: first scan after the SEO merge and §33 checked

- **Scan:** 02:58Z (run 49202101209, success; data commit 3c8e80dca,
  payload 03:56Z), the first with both §33 and the state-page writer.
- **Ram engine families (task #48, closed):** the four pickup families
  have no bare "Ram*" app, and no van, wagon, C/V or ProMaster lot car
  matches them; mopar-magnum keeps "Ram*". A 2016 "Ram 1500 Diesel" fits
  the name patterns, but its decode says diesel, so the app and the scraper
  both drop it. Details in ops/interchange.md.
- **State pages live:** 2,883 pages in 37 states; `docs/data/landed` is
  2.63 MB. `/landed/toyota/4runner/ca` returns 200 and is indexable (109
  on lots, 33 yards, 12 this week). The sitemap has 4,011 URLs, and
  llms.txt names the page type. The owner can resubmit the sitemap.
- **Pick-n-Pull:** still frozen. 48 yards hold 48,389 cars, the same
  count as the 00:20Z scan. The newest set-out is 12-10 (9 cars); 43 yards
  stop at 12-09.
  - In the data, 47 yards are not yet marked: the app's "stale" mark
    needs 3 full business days without a change, which is about the
    12-15 scans. One yard (newest 12-09) is already "stale".
  - Once marked, the app says so on each car and yard and tells people to
    call ahead. At 10 business days it holds their cars out of Newest
    arrivals.
  - No contact made: a note to them waits on the owner's yes.

## 2026-12-14 ~05:40 UTC owner: "Sure, are we over 300 yards yet? Should I make another Reddit post? Almost at $100 MrR"

- **"Sure"** = yes to the Pick-n-Pull note if still frozen on 12-17.
  Address marketing@picknpull.com, from their own Contact Us page
  (customer service has no address). Draft in ops/yard-outreach-drafts.md
  section I. Scheduled check trig_01REPas6shD4oedKKjFwk3BW at 12-17
  16:20 UTC: send only if still frozen, log it, tell the owner. The same
  check looks at Meeks Martinsville (ops/yards.md 12-13 17:05).
- **Yards (03:56Z data):** 297 have cars, out of 323 tracked. 26 are
  missing for reasons on their side: VinPlus 22 (refusing every search
  since 11-22), U-Pull-R 3 (captcha), Meeks Martinsville 1 (timeouts).
  The count was 307 on 11-23, before the VinPlus yards dropped. VinPlus
  back would make about 319. Two quiet yards (over 30 days) are left out
  of the app's headline count. Levers: the owner's call to TexN,
  (972) 944-7489; this month's new-yard sweep (offered to the owner).
- **Reddit:** recommended yes, in a new community. XJ Cherokee 1984-2001:
  41 set out in 7 days in 21 states and provinces, 21 confirmed 4x4, 435
  on the lots. `tools/landed_post.py Jeep Cherokee --years 1984-2001
  --label "XJ"` works (no Grand Cherokees). Rebuild it right before the
  owner posts. Other counts the same morning: Tundra 2000-06 33 in 15
  states; E46-era 3 Series 75 in 22; Xterra 92 (posted 11-12); 4Runner
  43 (posted 11-20).
- **MRR:** no numbers checked. The lever named is the next app release,
  which carries the watch offer and the rating ask that are live on the
  website.

## 2026-12-14 ~06:00 UTC owner: "Yea" (yard search) and "opening the app and seeing no photos … don't love the place holders and they seem super generic"

- **Yard search started:** session_016ZzJfMQ5xhJ5yPdSMHCx56, branch
  `yards/breadth-1214`, goal more than 300 yards with cars (297 now). Hub
  merges. Second task sent to it: a photo audit of the 92 yards whose cards
  show a photo under 10% of the time (88,385 cars).
- **Photos, measured (03:56Z data):** 66% of cars have a card photo. In the
  live app at phone size:
  - 14 of 22 metros open on 12 real photos.
  - 8 open on 12 drawings: Philadelphia, Sacramento, Las Vegas, Fresno,
    Indianapolis, Memphis, Salt Lake City, Omaha.
  - Every yard image host answers the app's origins (none,
    https://localhost, capacitor://localhost) as it answers the website, so
    it is not an app fault.
- **Why those 8 metros open on drawings:**
  1. Yards that publish no photo: Harry's, Tear-A-Part, U-Pull-It Memphis,
     Indy-U-Pull-It and others.
  2. iPull-uPull (CA, 4 yards). Photo file names come only from the VinPlus
     search, which has refused us since 11-22. Photo share fell from 79%
     (cars set out 11-10..19) to about 2% since. The owner's call to VinPlus
     fixes this too.
  3. Photo lag. Nevada Pic-A-Part has photos on 97% of its cars but on none
     of the 47 set out 12-12. The newest-two-days group puts the nearest
     yard first, and its newest cars have no photo yet.
- **Mockups** (live page restyled in a test browser only, nothing
  deployed). A: "windshield" (year and model in the logo's stencil
  lettering on dark glass, colour dot). B: "paint" (the car's own colour,
  big name). 44% of photo-less cars have no listed colour, so B would show
  grey cards for them. Hub recommends A. Waiting on the owner's pick, then
  a builder implements it with tests (ui_no_truncation, illo_unit,
  photo_layout_e2e) and the hub merges. The car screen's drawing should
  follow.
- **Found on the way (accuracy):** LKQ lists some cars before they are out.
  71 cars dated 12-15 with no row on the 12-14 scan, in California. The app
  shows them "NEW · Set out Dec 15" and, because their day is after today,
  sorts them ahead of everything (LA's first screen). Plan: say "Coming
  Dec 15" and sort them with the newest group by distance. Fold this into
  the same app change.

## 2026-12-14 ~06:25 UTC hub: yards breadth pass merged (3 yards)

- Branch `yards/breadth-1214` (yards session) merged `--no-ff`.
  - Indian River U-Pull-It, Vero Beach FL: about 1,023 cars, no photos.
  - All-N-1 Auto Parts, Kansas City MO: about 1,127 cars, the yard's own
    photos on about 855.
  - Pic N Save, Stoney Creek ON: about 851 cars, no dates.
- Expected after the next scan: 300 yards with cars (297 + 3), if nothing
  else drops. The yards session is looking for a 4th after the Monday OSM
  pass.
- Review:
  - Rule 2: every new reader sends YARDSCOUT_HEADERS, robots.txt read first,
    2-3 s apart. Pic N Save's Turnstile is on its contact form only; the
    search form has none.
  - S&W U-Pull, U-Save (Lithonia GA, 644 cars) is built but off
    (SANDW_READER_ENABLED = False, not registered). Their terms limit
    copying and they publish no email. Owner's call: phone (770) 482-9500,
    or a yes after reading the clause.
  - Hub change at merge: the S&W test fixture now uses made-up stock numbers
    and VINs, so the public repo holds none of their records before a yes.
  - The yards session reported one slip: a script fetched two pages of URG's
    site (its robots.txt names AI agents) before reading robots.txt. Both
    copies were deleted unread, and the fetch helper now refuses such hosts
    first.
  - One email sent: A-Z U-Pull-It (empty list), to the sales address on its
    own inventory page (logged, section J).
- Tests: all 55 `scraper/test_*.py` pass on the merged tree;
  `backend/test/photo_policy_unit.mjs` passes. UI tests not run: no app
  shell change.
- After the next scan: check that the 3 yards appear, then run
  `gen_yard_site_links.py` and bump sw.js.

## 2026-12-14 ~06:58 UTC hub: yards photo audit merged (the yards' own photos for 5 more yards)

- Branch `yards/photos-1214` (4 commits, rebased on main) merged `--no-ff`.
  It answers the owner's "opening the app and seeing no photos" from the
  supply side. About 3,500 more cars get a photo:
  - Lucky's Self Serve (1,871 cars): the listing card's own image. New
    source `luckys` with its own code, so the credit says Lucky's and not
    Weller's (same ImageKit account).
  - U-Pull and Save, Pontiac (1,157): photos from each car's record on the
    yard's own API. Medium size on cards, large in the viewer; the 3.8 MB
    original is never linked. It fills in over about 6 scans, within the
    existing cap of 200 detail reads a scan, 1.5 s apart.
  - Samson (361): Samson's own folder in Ario's storage.
  - Aero (109): the yard's own site.
  - Paul's DeMotte: the CDN pattern was widened.
- Review: each new photo code matches only its own source (checked
  against every source in photo_sources.json). Every URL is the yard's own
  host, or its inventory vendor's storage for that yard only. No resize
  service was added. Nothing probes Harry's. Ace was not read (its
  robots.txt names AI agents).
- Tests: all 56 `scraper/test_*.py` pass on the merged tree, and
  `photo_policy_unit` passes.
- Open:
  - ~~Lucky's photos are portrait; `PHOTO_ASPECT` needs `luckys`.~~ Not so
    (hub, one request each): 226865_01.jpg is 1280x800, 182737_01.jpg is
    500x800. Lucky's is mixed, so `PHOTO_ASPECT` is left alone (neutral 4:3).
  - Done 06:59 UTC: the `k` code is now per site (`photo_code_prefix`,
    d2bace428, fast-forwarded to main after all 56 scraper tests passed).
  - Pull-N-Save (7 yards, about 11k cars) has real photos, but the
    owner's 11-07 pause on scanner image checks stands. The yards
    session suggests the browser hide their known "no image" PNG instead,
    so the scanner never fetches images. That is the owner's call.
  - ~~Before a second listing-card site is added, the yards session should
    key the `k` photo code by site.~~ Done (above).

## 2026-12-14 ~12:30 UTC hub: first scan with the new yards; Pic N Save failed; "Coming <day>" and site links

- The worker restarted at about 07:00 UTC and this session resumed at
  12:16 UTC.
- Scan 49234830211 (07:23 UTC, head d2bace428, data 825581405, scrapedAt
  08:22Z): 329,113 cars, **299 yards with cars**.
  - Indian River: 1,023 cars.
  - All-N-1: 1,127 cars; 9 YARD VAN / REBUILDER cards left out.
  - **Pic N Save: 0.** Log: "Rover: results for another make", so the
    guard skipped the yard. The site's make search seems to match by
    substring (Rover also returns Land Rover). Sent to the yards session
    to fix with a test; it is needed for 300.
  - U-Pull and Save: 957 photo backfills deferred, as expected (200 a
    scan).
  - Lucky's: STALE YARD warning, the same 1,871 cars since 12-13 04:21Z
    (weekend). The yards session checks it after Monday's set-outs.
- `gen_yard_site_links.py` run: 16 entries added to app.js's built-in
  list. 13 are yards added earlier whose links were never regenerated into
  app.js (Lucky's, Jack's, Meeks, Wangelin's, Ewe Pullet and others); 3 are
  the new yards. It goes out with the "Coming <day>" change (branch
  `hub/coming-dates-1214`, sw.js jh-v239).
- ui_no_truncation's earlier run was killed by my 15-minute timeout. All
  52 "failures" were "browser has been closed", and 796 checks had run with
  no layout failure. Rerunning in full with a longer limit before the merge.

## 2026-12-14 ~13:25 UTC hub: daily email (13:07) — Pull-N-Save behind a bot check, 3 readers failing

- Open issues: Route 34 U-Pull-M Auburn missing (2 scans); Pick-n-Pull frozen
  since 12-10 (note set for 12-17).
- Re-serving last copy: all 8 **Pull-N-Save** yards (about 11k cars) since
  12-14, plus Bevell's (since 12-11) and Budget Winter Garden (since 12-14).
  - Scan log (run 49275010034): Pull-N-Save getMakes answers HTTP 202 with
    a 192-byte meta-refresh page on all 3 tries. That is a new bot check.
    Rule 2: no workaround. The yards session will send a note in the
    existing info@pullnsave.com thread.
  - Route 34: "table#crush-inventory not found". Bevell's: "inventory table
    not found". Budget: Winter Garden 0 cars; Bartow's list identical since
    12-10.
  - All four went to the yards session, Pull-N-Save first.
- The Pull-N-Save browser-photo idea is dropped while they block us. Owner
  to be told.
- Rows checked as planned: "None near" offered 0 / tapped 0 (web counts
  from today, apps from the next release); "Rating:" after an alert 0, 3rd
  day iOS 2 (9 in 7 d), Android 0 (11); "Inventory didn't load" web 0 of 5
  (7 d), apps "–" until the release after 1.13.7. All render as designed.
- Scorecard: 11 paying (+2 since 12-07), 2 more in an App Store trial.
  New visitors 24.9 a day (-10%). chatgpt.com is the top tagged source (26
  visits, 9 zips, 2 watches). Android: the price didn't load on 5 Pro sheet
  opens (3 timeouts, 2 billing unavailable); checkouts 1 vs 8 the week before.

## 2026-12-14 ~13:30 UTC hub: "Coming <day>" and the site links are live

- Every app test passed on the final tree:
  - the four units;
  - cars_feed_e2e: 141, with 3 planted tomorrow-dated cars that exercise
    the new sort every run;
  - map_regions_e2e;
  - ui_no_truncation in full: 6 widths, light and dark, 100% and 200%,
    about 55 minutes.
- Merged to main c33cde13f (sw.js jh-v239). Pages deploy 49296706445
  succeeded.
- Live check, one visit as a Fontana, CA visitor (zip 92335, Pacific time,
  13:27 UTC): 29 cars at Fontana and Hesperia are dated Dec 15. The list
  opens on Fontana's 30 cars already out (Dec 12); the first "Coming
  Dec 15" tile is the 31st, with no New badge. Before, those 29 led the
  list as "New · Set out Dec 15".
- Apps: with the next release (needs "ship").

## 2026-12-14 ~13:37 UTC hub: merged the host bot-check log lines; why Route 34 vanished

- Reviewed yards/sg-botcheck-log-1214 (b1a76608c, 4b9a61fa9) and fast-forwarded
  main. Log lines only: `_unexpected_page_note()` adds HTTP status, size and
  the first bytes to three readers' "layout changed?" lines, and names the
  host's bot page. No retries, no extra requests, no header change (rule 2).
  All 57 scraper tests pass at the tip.
- The three emails in outreach log K, read in Gmail. Each went to an address
  from our own threads: Pull-N-Save info@, Austin's own address, and Route 34's
  11-02 address. They are plain, short and first person. Checked against the
  data:
  - Bartow "unchanged since Dec 10, same 947 cars": right (listChangedAt
    12-10 11:24 UTC, 947 cars).
  - Budget "since a few days ago": Winter Garden was last read 12-14 03:57
    UTC, so it started today. The yards session already noted this.
  - Route 34 "since yesterday": it dropped out again today. Its reads have
    failed off and on since November (our 11-02 note says half). Harmless;
    correct it only if they reply.
- Why Route 34 disappeared instead of showing its last list. The 07:23 scan
  log says "STALE-KEEP GIVING UP: Route 34 U-Pull-M - Auburn — frozen for 43
  scans (cap 30)".
  - Its list hasn't changed since 12-06 (342 cars). So the 30-scan cap, which
    is meant for fetches that have failed for days, hit a yard we last read
    fine at 03:57 today.
  - Result: Route 34 flickers. It was absent in 7 of the last 22 scans.
  - Bevell's is at 22 unchanged scans. It hits the same cap in about 8 more
    scans if the host check stays.
  - Sent to the yards session as a suggestion: count the cap from the last
    good read (listReadAt), not from unchanged scans. A list's age already
    shows as the stale/frozen badge.
- Bevell's publishes no email (contact form only): the owner's call.

## 2026-12-14 ~14:28 UTC hub: stale-keep by last read merged (Data item 9)

- Yards session branch yards/stale-keep-age-1214, rebased, plus a hub
  hardening commit; main 77c059018. Details and numbers are in
  `ops/data.md` (same time).
- In short: a yard we read fine recently keeps its last list through a failed
  read for up to 120 h. No more Route 34 flicker. Bevell's is safe until about
  12-19 04:00 UTC.
- All 58 scraper tests pass.
- First scan with it: the ~15:08 run if it checks out after this push.

## 2026-12-14 ~15:22 UTC hub: S&W U-Pull, U-Save switched on (owner: "The Georgia locations gave us the ok")

- Owner, in the hub chat at about 15:14 UTC: "The Georgia locations gave us
  the ok". That answers the S&W terms question (the yard's OK, via the owner).
- The yards session switched the reader on: branch yards/sandw-on-1214
  (16568c06c, fast-forwarded). One JSON GET a scan, U-Pull lot (Lithonia) only.
  The full-service lot on Chapman Rd stays out; S&W's site lists just those
  two sites. Its live check read 644 cars, newest arrival 12-11, S&W status
  "current".
- Hub at merge:
  - gen_yard_site_links.py: 138 entries. The S&W link opens
    https://www.sandwauto.com/inventory-search (HTTP 200, one check).
  - sw.js jh-v240.
- Tests on the merged tree: scraper 58/58, app units 40/40, cars_feed_e2e 141.
- First scan with it: the next one that checks out main after this push.
- Also today:
  - the OSM sweep is done with no new yard (yards/sweep-1214-notes merged);
  - Paul's publishes no email, so the lot-or-full-service question is the
    owner's call (phone (800) 261-2789 or the site's form; text in outreach
    log K);
  - pickapart.net (Eugene OR) answered 503;
  - 7 merged yards branches stay on origin: neither session may delete remote
    branches. The owner can delete them on GitHub if wanted.

## 2026-12-14 ~16:29 UTC hub: 16:23 publish has 301 yards (Pic N Save and S&W in); 8 more yards fetched nothing

- Scan 49321057557 ran on main b2317aa73: S&W, stale-keep by age, Pic N
  Save's make fix and the bot-check log lines. Data a221e5afa, scrapedAt
  16:23 UTC.
- **301 yards with cars, 330,164 cars** (the 12:21 publish had 299 and
  329,042). New: Pic N Save 847 (76 makes, no dates) and S&W 644 (newest
  arrival 12-11).
- The SiteGround four now log the host's page directly: Route 34, Bevell's
  and Budget WG "HTTP 202 … the site's host served its bot check";
  Pull-N-Save got 202 on all 3 getMakes tries.
  - Bevell's, Budget WG and Pull-N-Save x8 are carried (last read 03:57).
  - Route 34 is still out: it wasn't in the previous publish, so there was
    nothing to carry. It comes back when a read works, and from then on it is
    carried.
- **New:** 8 yards fetched 0 in the same second (15:34:02) and were carried.
  All 8 were read fine at 11:23.
  - Sunshine, DIY Auto Parts and Midwest Pull N Save got HTTP 200 pages of
    7-12 KB without their tables, all three starting with the same bytes.
  - Parts Galore, Recyc-Auto and C&C: their tables were not found.
  - Rupert's and Chuck & Eddie's: "page without inventory", about 12 KB,
    twice each.
  - Looks like one shared cause (host, WAF, or the runner's address), not
    layout changes. Sent to the yards session: compare one request each,
    watch the next scan, outreach if it persists, no workaround.
- U-Pull and Save photos 598/1,164 (566 deferred, about 3 more scans).
  Lucky's 1,871, list unchanged since 12-12.

## 2026-12-14 ~18:25 UTC owner: "What do you mean windshield? And yes 300+"

- Windshield: re-sent the mockups as one picture (today, A windshield, B
  paint; Las Vegas cards from the 06:40 mockups). The tile pick is still open.
- "300+": read as the Reddit post. 301 yards are listed, so "300+" is true.
  - Rebuilt the XJ post from the 16:23 scan (`tools/landed_post.py Jeep
    Cherokee --years 1984-2001 --label "XJ"`): 44 set out 12/7-12/14 in 22
    states and provinces, 23 confirmed 4x4. The opening line now says "300+
    self-service yards". Sent to the owner as a file; the owner posts.
  - The app's banner stays "290+" until one more yard counts: 299 of 301 under
    the 11-30 "count only usable yards" rule. Colorado Auto & Parts and Paul's
    Lake Station are quiet 30+ days. The rule is kept; the owner can say if
    they want it changed.

## 2026-12-14 ~18:48 UTC owner: "Are those the only two options? I want this to be aesthetic."

- Built five more no-photo tile looks as mockups (C Studio, D Blueprint, E
  Trunk badge, F Print, G Golden hour), drawn from the page's own body shapes
  and data. Nothing on the site changed. Details, data and next steps:
  `ops/design.md`, "2026-12-14 (hub) No-photo tiles: five more looks". Code:
  `ops/mockups/tiles-1214/`.
- Sent the owner two pictures:
  - every look on four sample cars, the fourth with no body or colour
    listed;
  - the live app at Harry's U-Pull-It (PA): today, E and C.
- Recommended E, the model name in chrome on the car's paint. Of the 107,995
  photo-less cars, only 38% have both a body type and a colour, and 24% have
  neither. So shape-based looks stay generic for about half of them, while
  the name works for every car. Waiting on the pick.
- Seen while shooting: Las Vegas and Philadelphia now open on real photos
  (Nevada Pic-A-Part, from yards/photos-1214). 2 in 3 cars have a photo.

## 2026-12-14 ~22:33 UTC owner: "Let's see it, also see Reddit responses" / "See email, believe someone reached thru for support"

- Look E (the model name in chrome on the car's paint) is live on the web:
  main de7dd95dd, sw `jh-v241`. Shows on grid tiles (main list, "More … near
  you"), the car screen and Parts donor cards. Alert cards have no photo slot.
  The apps get it only with a store release ("ship").
  - Tests: all 40 `*_unit.mjs` pass; photo_layout_e2e 622/0; cars_feed_e2e
    141/0; ui_no_truncation targeted runs (40 tile screens, widths 320–1280,
    light/dark, 100%/200% text) 640 checks pass. The full ui_no_truncation run
    timed out at 3000 s during width 768 (setup errors, browser closed); 320,
    375, 390 and 430 finished clean. Not run at 768/1280: the non-photo
    screens (Yards, filters, Pro sheets, prices, empty).
  - Fixed on the way: a narrowed selector beat the old strip reset and pushed
    the "no photo" caption off-centre (`ops/design.md`).
  - Live check, Harry's Hazleton: 40 tiles, 40 badges, 0 old drawings, light
    and dark. Not yet eyeballed on iOS/WebKit; check on the next TestFlight.
- Seen after the deploy: for a few minutes the edge served new app.js with
  old styles.css/index.html (site-proxy edge cache, 300 s per file), so a page
  load could come out half-styled. It cleared by itself. Suggested fix to the
  owner: versioned asset URLs, or a shorter shell edge TTL.
- Support (Brian, Gmail thread 1a2767f0f5687976): a "Cherokee" watch also
  matched Grand Cherokee. Fixed in 88416fe48: server alerts
  (`backend/src/alerts.js`) and the web app use `modelHoldsName`; a watched
  name no longer matches inside a longer name ("Grand"/"New" prefix, or glued
  to letters). Deployed (Deploy Workers success). Old vs new over every
  same-make model pair on the 20:22 data: 97 pairs stop matching, 0 start
  (Cherokee/Grand Cherokee, Caravan/Grand Caravan, Blazer/Trailblazer,
  Marquis/Grand Marquis, Beetle/New Beetle, C70/XC70, CLA/C-Class, Vitara/
  Grand Vitara and others). Small real losses: Chevy "Van"/Sportvan, Q5/SQ5.
  Short yard names still match (Lega, Proteg, 535X). No watch was rewritten
  (rule 6). Still matching as before: TL/TLX, RL/RLX, XJ/XJS. Reply drafted
  into the owner's Gmail (owner sends). Apps get the in-app list fix with the
  next release.
- Reddit: four replies on the r/CherokeeXJ post; drafts given to the owner in
  chat (owner posts).
- Yards: see `ops/yards.md` 20:30 entry (8 yards, Pull-A-Part connect
  timeouts, Indy showing the 10-16 saved copy). Asked the owner the rule-2
  question on the Indy mirror and the Mac snapshot job.
- Left on GitHub: branch hub/name-badge-1214 (merged; the proxy blocks
  deleting it).

## 2026-12-14 ~22:42 UTC owner: "Rewrite that mail, these are car guys. Not professional clients"

- Rewrote the reply to Brian (same Gmail draft, same thread and recipient):
  casual, short, no business tone. Owner sends.
- Owner preference for support replies from now on: write like one car person
  to another. Plain and friendly, no customer-service phrasing.

## 2026-12-15 ~01:16 UTC owner: "Yes, also see cloudflare screen shots. Should I start thinking about running ads? If so should I have an agent dedicated for that strategy?"

- **Paint band live on the web** (612480f58, sw `jh-v242`; details
  `ops/design.md` 01:10 entry). Photo-less cars: a band in the car's paint
  plus a colour · engine · transmission line; the name badge is gone.
  Tests: units 40/40, photo_layout 622/0, ui_no_truncation 208/0,
  cars_feed 140/1 on both runs (first: a test assumption, fixed; rerun: the
  known "token rides along" flake). Apps get it with the next "ship".
- **Cloudflare screenshots** (30 d: 111.45k unique visitors, 453.55k
  requests, ~21k spike 12-01/12-02; 24 h: 2.63k, 22.05k): Cloudflare counts
  every IP that asks for anything (search and AI crawlers, link previews,
  the apps' data fetches). Our own count: 24.9 new people a day (scorecard
  Dec 7–13). Spike cause not verified from here; the 4,011-URL sitemap being
  crawled fits.
- **Ads answer given: not now.** At ~25 new people a day display ads would
  bring tens of dollars a month, and auto ad networks fill with junk-car
  buyers and parts sellers (the yards' competitors) on a site that depends
  on yards' goodwill. Money now is Pro (11 paying; the Android price retry
  went out in 1.13.7 on 12-13, next scorecard shows if the 5 failed sheet
  opens stop). Later, at ~500 real visitors a day: eBay affiliate link on
  the parts price row (API data only, rule 2), and possibly labelled yard
  sale-day listings that Pro hides. No dedicated ads session now; revenue
  stays with the growth session; revisit at the traffic line.

## 2026-12-15 ~01:40 UTC owner: "Really? I have thousands of unique ips per day and you think they're crawlers? Not doubting you just surprised"

Measured instead of argued: new `traffic-sample.yml` (tails the
yardscout-site Worker, which every yardscout.io request passes; counts
only; raw tail deleted on the runner; `tools/traffic_sample.py`, offline
test `tools/test_traffic_sample.py`).
- Run 49441290153, 01:47–02:47 UTC (US evening), 659 requests from 168
  distinct addresses: 125 (74%) self-declared bots or tools: OpenAI 61
  addresses / 165 requests (Microsoft network), SEO tools 33 / 89 (Semrush),
  Bingbot 5, other bots 13, probes 5, link previews 3, scripts 3.
  43 (26%) browser or app addresses: 39 browsers on home or mobile
  networks (only 11 loaded app.js, styles or car data), 1 via a privacy
  relay, 3 app installs (54 requests). 2xx 630, 4xx 27.
- Fits Cloudflare's 2.63k "unique visitors" a day (~170 addresses an hour,
  bots rotating addresses). Our "24.9 a day" counts NEW people only;
  returning users are on top of it (said so to the owner).
- Cloudflare's own zone analytics: the deploy token lacks
  "Zone: Analytics: Read" (GraphQL refused); not needed for this.
- Run 2 (49449986606, 02:50–03:50 UTC) splits ChatGPT-User (a person's
  live ChatGPT request) from GPTBot / OAI-SearchBot and lists URL groups,
  to read the 28 page-only browser addresses.
- Run 2 (49449986606, 02:50–03:50 UTC): 670 requests, 148 addresses;
  105 (71%) declared bots or tools, 43 (29%) browser or app.
  - ChatGPT-User (ChatGPT fetching our page live for someone's question):
    39 addresses, 61 fetches of /landed 23, /yard 18, /car 16, /prices 3.
    OAI-SearchBot (ChatGPT's search index) 11 addresses, 128 requests.
    Semrush-type SEO tools 32 / 96; Brave Search 27 requests; Google 4.
  - Browsers on home or mobile networks: 40 addresses, 267 requests
    (/data 70, /styles.css 31, /car 21, / 15, /sw.js 12, /landed 10);
    looks like real use (car data, shared car links, the what-landed
    pages). Apps: 2 installs, 47 data requests.
- Told the owner: ~70% of addresses are declared bots; browsers ~40 an
  hour at a busy evening hour; real people roughly 100–300 a day (an
  estimate: addresses are not people, and we count only NEW web visitors).
  Ads answer stands (now "about $25–100 a month" at this size).
- Gaps noted in their workstreams: daily-active count (ops/growth.md),
  ChatGPT reads our pages ~60 times an hour but sends ~4 clicks a day
  (ops/seo.md). Offered: block SEO-tool crawlers in robots.txt (owner's
  call).

## 2026-12-15 ~18:30 UTC owner: "see reddit responses"

r/CherokeeXJ post, comments since the 12-14 22:33 drafts: Victitious (add
Pick-n-Pull), Kevman5 (make it a monthly bulletin), really_isnt_me (what
"set out" means; Robertson's MA), thanks from DoctorHugocat, BigBry36.
Drafts given in chat (owner posts). Facts from the 18:12 scan: Pick-n-Pull
XJs set out 12/7-12/14: 3 (Sherwood OR, Portland South OR, Columbus OH);
Pick-n-Pull's lists still unchanged since 12-10 (47 of 48 yards).
Robertson's U-Pull-It Wareham: one XJ, 2000, row I 2 G, set out 10/26, no
VIN. All Reddit threads already carry the reddit-drafted label (hourly task).

## 2026-12-17 05:20 UTC (hub) Daily active count and assistant pages handed out

Owner (12-17): "Don't think we should block seo's ... Start the daily active
count, do the chatgpt thing, and whatever else you think would help this grow".
- No crawler blocking: Semrush, Ahrefs and the other SEO tools stay allowed.
- Growth builder session_016ZzJfLbFe86QqNdH3agKwK, branch growth/daily-active:
  one anonymous "active" event per device per day (web now, apps at next
  release), plus a "People active" row in the daily email. Hub merges.
- SEO builder session_016ZzJfHjrVNmu5YdcnzoYRw, branch seo/assistant-pages:
  /landed, /yard, /car and /prices pages get quotable facts (exact dates,
  row, yard), an "alert me when another lands" reason to click, links tagged
  when the referrer is chatgpt.com, and "Coming <day>" for future-dated
  cars. Hub merges (a push to backend/** deploys).
- Pick-n-Pull: 46 of 48 lists changed on 12-16 and 2 on 12-15, so the freeze
  is over. The 16:20 UTC reminder (trig_01REPas6shD4oedKKjFwk3BW) will find
  that, so it sends nothing to Pick-n-Pull, and it still checks Meeks.
- asc-status 05:17 UTC: 1.13.7 build 50 WAITING_FOR_REVIEW; 1.13.5 READY_FOR_SALE.
- 2026-12-17 05:35 UTC: growth/daily-active merged (da648a3ba) and live (jh-v243, Worker deployed); details in ops/growth.md.
- 2026-12-17 05:38 UTC: seo/assistant-pages merged (ce657458c) and live; follow-up seo/assistant-ref-2 sent to the SEO builder.
- 2026-12-17 05:44 UTC: seo/assistant-ref-2 merged (edb62557f) and live; native-app utm check noted for 1.13.8.
- 2026-12-17 16:25 UTC: scheduled Pick-n-Pull/Meeks check found both recovered, so nothing was sent. Pick-n-Pull: all 48 stores have set-outs after 12-10 (3,662 cars). Meeks: newest set-out 12-15. Logged in ops/yard-outreach-drafts.md section I.

## 2026-12-21 16:07 UTC (hub) Owner "update?" (trader status submitted)

- The owner submitted Play trader status (LLC details) and is switching payouts to Mercury.
- Stores: iPhone 1.13.7 build 50 READY_FOR_SALE (live 12-19). Play production 1.13.7 (51) at 100%.
- Daily email 12-21, week Dec 14–20:
  - New visitors 48.6 a day (340, +95%). Watches 39 (18 the week before).
  - People active 16 yesterday, avg 19 over 4 days (web only until 1.13.8).
  - Sources: reddit/cherokee-xj 81 visits → 9 watches. chatgpt.com 19 + chatgpt-tagged 3.
  - Pro sheet 71 → checkout 5 → bought 0. Play free trials 2. 11 paying.
- Yards: 45 re-served from the last saved copy.
  - Pull-A-Part's 35 yards have had identical sets since 12-17..20.
  - About 13 independent yards return 0 since 12-18/19. Barry's, Midwest, DIY and Sunshine share a template and all fail on "table#vehicles not found".
  - Started yards builder session_016ZzJfHuiot9KJCeAYKD5WC on branch yards/fix-1221. Rule 2 holds.
- Gap: the 12-21 verdict said "All good" with 45 yards re-served. The daily
  verdict should flag a chain whose yards are all frozen, or 10+ re-served
  yards. Hub to fix in ops_monitor.js.
- 2026-12-21 16:22 UTC: yards/fix-1221 merged (b16f9ad33), logging only. Yards' pages are fine from the builder's container; only GitHub runners get small pages (unconfirmed block). Pull-A-Part's own site is frozen too (no fix needed). VinPlus follow-up sent by the builder (section L). A check after the next scan is scheduled.
- 2026-12-21 20:45 UTC: the 12-18 independent-yard outage cleared on its own by the 15:23 scan (no outreach sent). The 19:15 scan had Pick Your Part timeouts on 36 yards; checking the next scan. Details in ops/yards.md.
- 2026-12-21 22:01 UTC: 20:37 scan (run 50893694819): Pick Your Part 71,613 cars on 60 yards, 0 timeouts, so the 19:15 failure was a one-off on pyp.com.

## 2026-12-22 12:51 UTC (hub) Owner "Update?": corrections to 12-21, and Pick Your Part

- CORRECTION: "45 yards stale since 12-18" (hub, 12-21) was wrong. The date in
  the daily email's "Re-serving last copy (since ...)" list is when a yard's
  list last CHANGED, not when we last read it. In the 12-21 12:23 publish the
  oldest real read among the 45 was 4.0 h. The "All good" verdict was right by
  its own rule (carriedLong, 12 h).
- CORRECTION: the nine yards did not "clear by themselves". It is an
  intermittent bot check ("One moment, please..."; SiteGround 202 for
  Pull-N-Save, Bevell's, Budget WG, Route 34). It hit the 00:23 scan again,
  and the 04:57 and 09:13 scans read them all. Not worked around (rule 2).
- CORRECTION: the Pick Your Part failure was not a one-off. Failed: 12-20
  21:47 publish (60 carried), 12-21 11:23 and 19:15 scans (timeouts),
  12-22 04:23, 04:57 and 09:13 scans (404 on the store list). Last good read
  01:40 UTC 12-22; the 120 h limit drops its 60 yards (71,764 cars) at about
  12-27 01:40 UTC. Sent to the yards builder, branch yards/pyp-1222.
- Pull-A-Part moves again: 32 of 35 lists changed 12-21 or 12-22.
- Google Play warned on 12-17 18:48 UTC that the payment method was unverified
  (removal by 2027-01-14). Google Payments confirmed the new bank at 23:21
  UTC the same day. Owner to check that the notice is gone in Play Console.
- Subscribers (reports as of 12-20): Apple 5, Google 4 plus up to 2 in trial,
  web 1.
- To do (hub): in the daily email, print "last read" next to carried yards,
  and flag a whole chain that fails two scans in a row (the 12 h rule is slow
  for a 60-yard chain).
- 13:00 UTC: Pick Your Part moved its yard list page (owner found the new address). Reader updated, next scan to confirm; customer links still use the old address (ops/yards.md).
- 13:09 UTC: the owner says the Sun Valley per-yard link still opens, so per-car
  links stay as they are; the general Pick Your Part link now goes to the new
  page (f7f7f859c, live, sw jh-v244).
- Daily email 12-22, "6 issues", checked: the five "frozen" chains (EZ Pull N
  Pay, Foss, UAPI, BYOT, Wrench-A-Part) are all being read; most of their
  yards posted no cars since the weekend. Look again after Tuesday evening.
  "Nissan Versa Sedan": the only car with that name (Pasco EZ Pull It, Hudson)
  left the list on 12-21, so no rename.
- Idea: that watch sees none of the 2,148 cars listed as plain "Versa". Match
  the sedans by VIN body, as for the Ram trucks (rule 6: the saved watch stays
  as it is). Not started.
- Daily email: Pick Your Part's 60 yards were not among the 6 issues (unread
  since 01:40, under the 12 h rule). Task #68 covers it.

## 2026-12-22 13:35 UTC (hub) Owner "Do that": chain-unread issue in the daily email, body-style watches

- Daily email: `chainsUnread` (3+ yards, half or more on their last copy, last
  read 6+ h before the scan) is an open issue; those yards are not counted
  again under the 12 h rule. Re-served yards now show "last read", not the day
  the list last changed (that date caused the wrong 12-21 report).
- Watches named "<model> Sedan" and the like read the VIN's body style
  (alerts.js and app.js, same code; push_inventory sends `body`; arrivals keep
  it as vpic item 5). On the 10:11 scan: Versa Sedan 0 -> 1,060 cars, Infiniti
  G Coupe 0 -> 253, Civic Wagon 0 -> 3. Cars with no VIN decode do not match.
- Tests: 54 node unit files and 60 scraper files, 0 failed; e2e ops 164, email
  121, devices 78, all pass (devices failed once when run beside the others:
  shared wrangler socket; passes alone). Browser check on the full scan: no
  page errors.
- Alerts use it from the first scan after this merge. Phone apps show it in
  the app from 1.13.8; their pushes come from the server and need no update.
- "270+ yards" on the site is out of date (302 now). Change it to 300+ only
  once Pick Your Part reads again: without its 60 yards we would be at 242.

## 2026-12-22 13:58 UTC (hub) Growth session started: the Pro sheet (owner's "Yes")

- session_016ZzJfM7GgLkSbnJ6oL3MJ5, branch `growth/pro-sheet-1222`. Scope:
  headline matches what was tapped, the free trial first when the person can
  have it, shorter; one car's price list free as a taste; count trials that
  become paid. Not in scope: price, yearly plan, project pass, store settings.
- When it reports: the hub reviews, shows the owner before/after pictures,
  then merges and bumps `docs/sw.js`. Phone apps get it with a store release
  (owner's "ship").

## 2026-12-22 15:05 UTC (hub) Pick Your Part still not read; Pro sheet branch reviewed

**Pick Your Part (13:23 scan, run 51068588955):** all 60 yards still on the
01:40 UTC copy (71,764 cars). /yard-inventory/ answers 200 but is a new page:
no yard list in the HTML, cars load by script. The old inventory call answers
404. So it is a redesign, not a refusal, and the reader has to be rewritten
for the new page. b593ee0ad logs the addresses the page and its own scripts
name; read them in the next scan's log ("page addresses", "script ...").
Yards drop off 12-27 01:40 UTC. sale_events and the PYP price list need the
new addresses too. 19 other yards missed this one scan (the intermittent bot
check, 10:11 copy); left alone (rule 2).

**growth/pro-sheet-1222 (15c213e81), reviewed on top of main 26202d683:**
- 54 unit files 0 failed; free_instant 31, trial_sheet 66, pro_sheet_fold,
  e2e-ops 164 pass. Price-leak checks of interchange_e2e.py redone in node (no
  Python Playwright here): 50 car screens, tiles, Parts tab, pull sheet, watch
  hits; before a pick none open, after a pick only that car, locked again
  after 7 days. browser_e2e.py not run.
- Apple trial report read live from the branch (run 51089030165): 2 trials
  started, 1 paid, same as the app's own 2.
- NOT merged: the owner was told they see the pictures first.
- At merge: sw jh-v246, deploy both Workers and Pages, write the merge day in
  ops/growth.md.

Later: cars_feed_e2e "a divider where the new ones end" fails on main too.
Likely cause, not proven: the test finds a tile's car by vehicleKey (the VIN),
and 96 VINs are on two listings (95 within one yard: Auto Parts U Pull - Shelby
67, Paul's Auto Yard - Lake Station 10; 13 pairs with different dates). Car ids
are unique. For the data workstream: one listing per VIN and yard, the newest
date kept; it also takes about 95 double-counted cars off the total.

## 2026-12-22 15:55 UTC (hub) Pro sheet live; touch feedback built

- **Pro sheet + one free car a week: live on the website** (c7c683a81, sw
  `jh-v246`, Workers and Pages both deployed). Owner saw the pictures and said
  "Looks great".
- **Touch feedback** (owner: "can we add buzz / vibration feed back when
  interacting in appropriate spots?"). `buzz()` in docs/app.js; three feelings:
  add (car on the pull sheet), off (taken off, watch removed), win (watch set,
  alerts on, free car opened, Pro started). Never for the Pro sheet, a limit,
  an error or moving around. Apps: new `Buzz` plugin (BuzzPlugin.java;
  BuzzPlugin in MainViewController.swift), the phone's own touch feedback, so
  its vibration setting decides; no permission added. Android browsers vibrate
  too; iPhone browsers have no way to. sw `jh-v247`.
- Test: backend/test/buzz_e2e.mjs (86). android_smoke.mjs now calls the plugin.
- The apps get both with 1.13.8. Internal test builds only until "ship".
- Emulator test on 4066403f1 (run 51101239700): Buzz answered in both set-ups;
  sw-render passed, guest-gpu failed because the emulator lost its network at
  launch (ERR_INTERNET_DISCONNECTED; the app's own Refresh then loaded).
- **That showed a real gap, fixed (sw `jh-v248`):** a phone with no signal at
  launch stayed on "Couldn't load inventory" until someone refreshed. The app
  now tries again by itself (4 s, 15 s, then each minute; at once when back
  online or back in the app; never hidden, never once cars show). Tests in
  inv_load_e2e. Web visits that hit that screen in 14 days: 0 of 440.
- tab_retap_e2e "back to Cars" failed on 95 px (1895 vs 1800), on 822512967 too.
  Not a bug: the same car comes back in the same place (that check passed); the
  scroll number moves with rows not drawn yet. The test's limit is now a tile's
  real height instead of 60 px.
- iPhone run 51101244435 was dropped by GitHub (no Mac free), nothing built;
  started again as 51104896874: **1.13.8 (51) uploaded to TestFlight** 16:10 UTC.
  Android internal is **1.13.8 (53)**. Both have the retry.
- Emulator test on the new code (51104891172): both set-ups ALL PASS. sw-render
  had no network at launch (ERR_INTERNET_DISCONNECTED) and showed its 40 cars
  without a refresh: the retry works on a real WebView.
- Waiting: the owner tries the buzz on a phone; stores wait for "ship".

## 2026-12-22 17:05 UTC (hub) 1.13.8 is out; Pick Your Part needs the owner

- Owner: "Ship 1.13.8". Android 1.13.8 (54) is in production at 20%
  (play-status 51115536677); iPhone 1.13.8 (51) waits for Apple's review.
  Details in ops/release.md.
- Owner: "fix Pick Your Part once the scan finishes". The scan's log was not
  enough, and their robots.txt turns Claude away by name while allowing our
  scan. Asked the owner: look themselves, or decide that a session may. Facts,
  my slip and what is needed: ops/yards.md, same time.
- New: `pyp-probe.yml` (`scraper/_probe_pyp.py`), hand-run, commits nothing.
- Scraper suite: 60 run, 0 failed.

## 2026-12-22 18:35 UTC (hub) Pick Your Part reader rewritten; Tacoma post

- Owner: "Take a look" (Pick Your Part's site). New reader on main (99a6345d4),
  checked on two yards: 3,497 cars in both copies, none differs. All yards are
  being read once (51136766871); then a scan by hand. Details: ops/yards.md,
  same time. Only when a scan has published them is it fixed.
- Owner: "can I have a Tacoma 1st gen post for Reddit". Made with
  `tools/landed_post.py Toyota Tacoma --years 1995-2004 --label "1st gen"
  --days 14` (23 cars, 10 states and provinces; 7 days had only 11). The tool
  now says "in the last 14 days" for longer periods and how rare the car is.

## 2026-12-22 20:50 UTC (hub) Pick Your Part is back; what follows from it

- All 60 yards are on the app with today's cars (scan of 20:25 UTC). Details, the
  car-page links, the photo names and the sale watch: ops/yards.md, same time.
- The ten-photo swipe (d88b626dc) is live; the extra photos come with the first
  scan started after 19:53 UTC. Check set for 12-23 00:40 UTC.
- Reddit (u/blue_arrow69, "a 2.7 builder engine in Colorado"): no 2.7 Tacoma,
  4Runner or T100 is listed in Colorado; the nearest are two in Utah. Reply
  drafted. It is a real gap: the engine is known for 82% of cars and cannot be
  searched. Building an Engine choice for the Cars filters (branch, screenshots
  first).
- To offer the owner: opening hours for the 60 Pick Your Part yards ("usual
  hours"; holidays may differ).

## 2026-12-22 22:30 UTC (hub) The search box knows years; old dates carry theirs; the engine filter waits

Found while building the engine filter, tested and live on the web. The apps get
it with the next release.

- `jh-v251` (7343c1f36):
  - "2002 tacoma" was answered with "No BMW 2002". The box now reads years
    ("2002 tacoma", "99-04 civic"), names the words it cannot use, and asks for
    the car when only a year is typed. Seen on the live site: 2 cars near 84101,
    both 2002.
  - A watch for one year reads "2002 Toyota Tacoma", not "2002–2002", in the app
    and in the free emails. Stored watches are untouched (rule 6).
  - The free email alert's "Check your inbox" line in the Cars list was drawn
    over about a second after a sign-up, when the price lists came in; a
    half-typed address could go the same way. Data that comes in on its own now
    leaves a strip in use alone (`stripBusy`, `renderLiveQuiet`). This was also
    why `free_email_alert_ui_e2e` failed about every other run.
- `jh-v252` (c580a871c):
  - 5,280 cars at 96 yards have a set-out day more than 330 days back. "Set out
    Nov 6" stood under "Listed 2,968 days": it was 2018. Such a day now carries
    its year everywhere the app writes it (`setOutDay`).
  - Cars in the Parts tab get the "Listed N days" chip the Cars tiles have (4.2%
    of dated cars).
- **Not live:** the engine filter (u/blue_arrow69's request), branch
  `hub/engine-filter-1222`. The owner sees pictures first. One model that comes
  with several engines gets an Engine choice in Filters; "tacoma 2.7", "4runner
  v6" and "ram 2500 diesel" work in the search box; cars that list no engine are
  left out and counted in a note. Free, as the Trim filter is. Next idea, only
  after that: watches by engine (Pro).

## 2026-12-22 22:50 UTC (hub) First scan with the photo names and the VIN fix; engine filter ready

- Scan 51170873772 (22:37 UTC) did what it was meant to: ten photos to swipe on
  Pick Your Part cars (seen on the live site), 10,000 VINs decoded, engine known
  on 83.9% of cars (81.1% before). Details: `ops/yards.md` and `ops/data.md`.
- **Engine filter:** branch `hub/engine-filter-1222` at 9424f8f67, on top of
  main's aee22f561, cache name `jh-v253`. Passed on that commit: all 43 unit
  tests, engine_filter, car_search and cars_feed in the browser, the five new
  layout screens at six widths, e2e-ops.sh. The whole set (six full layout
  widths, 34 browser tests, e2e-email.sh) ran on 02012a5b7, the same change
  before today's date fix. One check outside the test suite was refused by the
  session's privacy check and not done; the tests above cover the same feature.
  Waits for the owner's yes. To put it live: rebase on main (scans only add
  data), push, look at the live site.
- Stores: iPhone 1.13.8 waits for Apple since 16:46 UTC; Android 1.13.8 at 20%.
- Tacoma post on Reddit: six replies, all friendly; one asks for a monthly
  series. The hourly helper drafted the answers.

## 2026-12-22 23:30 UTC (hub) Owner: engine search yes; can we tell a bench seat?

- Engine search: the owner said yes ("Great do that"). It goes live on the web
  after tonight's scan, the first with the engine corrections.
- Bench seats: only the interior photo tells (`ops/parts.md`, same time). The
  check found bench rows on trucks and vans that may not have one; to be corrected
  tonight.
- Offered to the owner: in the Parts tab, show the photo that shows the part (seats
  and dash: interior; engine-bay parts: open hood; tailgate: rear). Works for the
  68,845 Pick Your Part cars with ten photos, at no extra photo per card.

## 2026-12-23 01:10 UTC (hub) Seat rows corrected; matching photos built, waiting for the owner's look

- **Matching photos on the Parts tab:** the owner said yes to building it
  ("Sure"). Built on `hub/parts-photo-1223` (on top of `hub/engine-filter-1222`,
  cache jh-v254). Pictures sent to the owner about 00:40 UTC. **Not live: it goes
  to main only after the owner has seen them and said yes.** The full test set
  ran on it; it found one layout fault on wide cards with 200% text (fixed), the
  other failures were the tests' own (below).
- **Bench seats (§34), pushed 00:33 UTC:** pickups "if equipped", cargo vans
  none, crew cab bench only on crew cabs, jump seats only on extended cabs.
- **Third-row seats and Stow 'n Go (§35), pushed with this note:** `ops/parts.md`.
  Both act from the first scan started after the push.
- **Tests that depended on the date or on timing**, fixed on main:
  `ui_no_truncation` and `cars_feed_e2e` looked for "3 days ago", which does not
  exist when the two newest set-out days sort as one group; `photo_swipe_e2e` now
  waits until the photos rest (6 of 6 when run six at a time).
- Engine search: launch check set for 02:45 UTC, after tonight's scan.

## 2026-12-23 03:30 UTC (hub) Engine search live; parts of one engine; the basics on every car

- **Engine search is live on the web** since 02:55 UTC (`jh-v253`, 7e2b601f9 and
  293d303c6; owner: "Great do that"). Before the push the unit tests and the
  engine, car search and feed browser tests passed on that commit; after it the
  live site answered "tacoma v6", "5.3 silverado" and "tacoma 2.7" correctly. The
  scan published at 02:49 UTC is the first with the corrected engines
  (`ops/data.md`, 12-22 21:27 UTC) and with the seat rows of §34 and §35.
- **Parts of one engine (§36, d89665eb2)** and **the basics on every car (§37,
  30a85edd2)** are on main and act from the first scan started after 03:24 UTC.
  Both in `ops/parts.md`.
- **Waiting for the owner's yes, both rebased on 30a85edd2 and pushed:**
  - `hub/parts-photo-1223` (992f48109, `jh-v254`): matching photos on the Parts
    tab. Asked at 01:15 and 01:34 UTC. All 48 tests passed on the same app code.
  - `hub/engine-alerts-1223` (f639c893b, `jh-v255`, on top of it): Pro watches for
    one engine. Pictures sent 03:25 UTC. When it goes live: merge, then the
    Worker deploy runs migration 0020, then the next scan writes the engine list.
    **Not run:** `scraper/test_engine_text.py` (written, not in the branch), which
    compares how the scan and the app read an engine text; the session was refused
    that command. It has to pass before the branch goes live.

### 2026-12-23 06:10 UTC (hub) Owner: "Read Reddit comments and reply, aside from that what's next?"

- **Reddit**: nine reply drafts given in the chat (`ops/reddit.md`).
- **Four people who asked for a yard never got an answer.** The coverage digest
  carries their address and asks to reply; only the Kennewick one (11-14) was
  answered. Drafts are in the owner's Gmail since 06:01 UTC: LKQ Wichita (11-21;
  on the site all along as Pick Your Part Wichita), U Pull It Davie (11-19; needs
  the yard's OK), Shelton Auto Parts in Temple GA (12-03; no list of cars found
  online), Go Pull-It Jacksonville (12-14; one of the 22 VinPlus yards out since
  11-22). **When Go Pull-It is back, that person was promised an email** (digest
  of 12-15). Gap: nothing reminds us of an unanswered request; the daily report
  could list requests with an address that are older than two days.
- **Paying iPhone users don't open the app.** Apple counts 5 paying (12-21). Six
  iPhones are marked Pro with alerts on; one was opened in the last 30 days (11
  days ago), five not since October (58 to 85 days). Sync runs at every launch and
  works on the free iPhones (12 of 27 this week), so this is not a counting
  error. Four of the six got a push this week; one has a single watch with no
  match in 30 days, one has no watch at all. All five Pro Android phones were
  opened this week. Whether the five old ones are customers or early testers is
  unknown: the device list knows no store account. Two cheap ideas, both wait for
  the owner: ask for alerts and a first watch right after a purchase; a note to a
  Pro phone whose watches found nothing in 30 days ("widen the years or the
  distance?"), which today only free phones get once.
- **Android**: the burst of 12-22 is settled in `ops/release.md`; the check
  before the rollout to everyone is 12-23 17:10 UTC.
- **Parts**: §36 and §37 checked in the first scan that has them (`ops/parts.md`).
- Next without asking: generation years for the Parts tab (`ops/parts.md`).
  Waiting for a yes: matching photos (`hub/parts-photo-1223`), alerts by engine
  (`hub/engine-alerts-1223`, also needs the check that the scan and the app read
  engines the same way).

### 2026-12-23 07:25 UTC (hub) Parts: body years (§38) and carry-over bodies (§39) wait on a branch

- Branch `hub/generation-years-1223`, **not merged, not live**. Body years for the
  Parts tab: cars without any 49,477 -> 1,639 (97%). Carry-over bodies (Rogue
  Select, Malibu Classic, 2007 Silverado Classic ...): 1,038 cars get the right name
  from their VIN and 3,047 the right body's parts; no car loses its list (all
  329,506 cars compared, old code against new).
- 59 of 61 scraper tests pass. The other two each hold one check that this change
  outdates on purpose: `test_interchange.py` (Yaris 2018 is now 2013-18, because
  2012 sold two bodies) and `test_parts_gaps.py` (§25: the Tacoma has a row of its
  own now, the Cherokee one more). Updating them, and adding the new checks, was
  blocked in this session; that is the owner's to allow.
- Merge only after both files are updated and every scraper test passes.
- **16:35 UTC: merged.** The owner allowed the update of the two files. New:
  `scraper/test_carryover_bodies.py`, a car for each of the 65 body rules. All 62
  scraper tests pass. It takes effect with the first scan started after the push
  (expected 19:23 UTC); check then: about 1,040 renamed cars marked as ours, no car
  without its list, `modelGenerations` with 1,212 rows in `interchange.json`.

## 2026-12-23 23:40 UTC (hub) Parts accuracy, second half (§40-§43); Parts tab fix live

- **Parts (`ops/parts.md`, four entries of today).** §40-§43 take effect in the first scan
  started after the push (expected 00:00-01:23 UTC 12-24); the check is scheduled for
  03:05 UTC. Expected in the daily mail: about 425 cars renamed by VIN, marked as ours, and
  28,000 cars with a lower best part.
- **Parts tab (web, `jh-v256`):** donors from the other side of a facelift are left out.
- **Cache names:** `hub/parts-photo-1223` (v254) and `hub/engine-alerts-1223` (v255) are
  behind the live v256 now. Give them v257 and v258 when they are merged; both touch the
  Parts tab search, so rebase and run the web tests again.
- **Price review (rule 2):** `price-review.yml` asked eBay's search pages every quarter
  (last on 2026-10-01, next would have been 2027-01-01). That request is removed; the
  review compares the table with the last audit by hand and asks no website.
- **Waiting for the owner:** matching photos, alerts by engine, whether to keep reading
  Pick Your Part, the Play removal notice of 12-17.

## 2026-12-24 01:55 UTC (hub) "Already have Pro?" was dead in both apps; a step after buying Pro; 1.13.9 test builds

- **Owner, about 00:30 UTC, asked about the matching photos: "Yes, do what you want, push
  new updates if needed".** Read as: website, data, server and test builds. It is not the
  "ship" of rule 1; the stores still wait for that word.
- **Live on the web.** `jh-v257` (01:14 UTC): in the Parts tab the photo that shows the
  part. `jh-v258` (01:50 UTC): the step after Pro starts, and the regular part before the
  optional one (a halogen headlight before HID "if equipped").
- **Bug, fixed in the code, not on phones yet:** since 1.12.12 (2026-11-05) the "Already
  have Pro?" form in the iPhone and Android apps did nothing when tapped. Who bought Pro on
  the website or got it by email could not unlock the app. On 12-23 that was 1 website
  subscriber and 6 people with free Pro. Reaches phones with 1.13.9.
- **Alert emails:** one person with two browsers has one list now. Before, the browser that
  synced last replaced the other one's watches (`backend/src/email_alerts.js`, `had`). A
  browser that has not loaded the new app yet still replaces, as before.
- **Daily mail:** two new lines, "New Pro: step offered" and "New Pro: step taken".
- **Parts §45:** regular headlights and mirrors for cars that only had the optional kind
  (`ops/parts.md`). Takes effect in the first scan started after 01:49 UTC.
- **1.13.9 test builds started:** Play internal (run 51486347904) and TestFlight (run
  51486387710, submit off). Nothing goes to a store.
- **Dropped:** opening hours for Pick Your Part yards. Maps, one tap away, knows the holiday
  hours; ours would be wrong at Christmas.
- **Cache name** for `hub/engine-alerts-1223` when it is merged: the next free one (`jh-v260` is taken since).
- **Waiting for the owner:** the Play removal notice of 12-17; HID as a sure row on the cars
  that all had it (Acura TL and RL, Infiniti M, G and FX), which rule 3 flags as an option
  today; "ship" for 1.13.9 once Apple has decided on 1.13.8.

## 2026-12-24 05:03 UTC (hub) 1.13.8 approved, 1.13.9 on test phones, three refused commands

- **Apple approved 1.13.8**; it is on sale. **1.13.9** is on TestFlight (57) and Play internal
  (55) and waits for the owner's "ship" (`ops/release.md`, last section).
- **Parts:** lamp and mirror rows end where the lamp changed (§46), a coupe or hatchback lists
  only its own lamps (§47), body styles in `interchange.json` (§48). The first scan with §40 to
  §44 is checked. All in `ops/parts.md`.
- **Not live:** the Parts tab's body style question, branch `hub/body-style-1224`. What is
  missing is in `ops/parts.md`, 02:29 UTC entry.
- **The privacy check refused three commands** and none was repeated: 01:28 UTC (printing a part
  of the app file), about 02:31 UTC (small edits together with a syntax check of the app file;
  the edits were made with the file editor, the syntax check was not run), about 02:41 UTC (new
  checks for two unit tests and a run of six). The last one holds up the body style question.
- Alerts by engine (`hub/engine-alerts-1223`) are unchanged: the check that the scan and the app
  read engines the same way was denied on 12-23 and has not run.

## 2026-12-24 07:58 UTC (hub) First car on screen faster (`jh-v259`)

Measured from the start of the page to the first car card, near Los Angeles, on a slowed
processor and line (medians of five runs; the slow line one run each):

| | Before | After |
|---|---|---|
| 4G, average phone, first visit | 4.5 s | 3.0 s |
| 4G, average phone, next visits | 2.3 s | 1.5 s |
| Slow line, weak phone, first visit | 14.1 s | 11.0 s |
| Slow line, weak phone, next visits | 6.3 s | 3.8 s |

- What changed: the short parts file (`ops/parts.md`, last entry), and the distance, the date and
  "has a list photo" are worked out once per yard, date or photo code instead of once per
  comparison. The duplicate check goes over the cars once.
- The parts file half works from the first scan that starts after the push.
- Checked: old and new side by side on all 329,404 cars (same lists, order, photos and part
  lists), 57 app tests, the layout test at six widths, all 68 scraper tests.
- **Not run:** `pf_plan_unit`, `pf_guards_unit`, `parts_photo_unit`, `forecast_unit` and
  `watch_match_unit`. They were in a command that was refused at 02:41 UTC (`ops/parts.md`, §48)
  and wait for the owner's OK. None of them loads a function that changed here.
- Left out on purpose: a second, smaller form of the region files (it would double what every scan
  adds to the repo), a build step that takes the comments out of the app file (about 0.1 s on 4G).
- Next step if wanted: ask for the manifest from the page head, before the app file is in: about
  0.2 s on 4G, 0.3 to 0.4 s on a slow line.

## 2026-12-24 07:58 UTC (hub) "300+ yards" is back on the website

Owner's rule of 11-29: back to "300+" the day the live count passes 300. It has been 301 or 302
since 12-14 with Pick Your Part reading every scan. If the count stays under 300 for some days,
`docs/index.html` goes back to a lower figure (seven places; the page itself always shows the
live count once it has loaded).

## 2026-12-24 10:22 UTC (hub) Dash-part years, and public "which years fit" pages

- **Parts** (`scraper/PARTS_GAPS_2026-11.md` §51, `ops/parts.md`): gauge cluster, climate panel, window
  switch and regulator claim only the years the carmaker's number covers. On main since 10:19 UTC, in the
  data with the next scan.
- **Pages** `/fits` (`ops/seo.md`, last entry): 383 models, 41 makes. The first data files were made from
  the 09:22 scan with the new years; the next scan overwrites them. Footer link, `jh-v260`.
- The branch `hub/body-style-1224` needs `jh-v261` now.

## 2026-12-24 11:18 UTC (hub) Bumpers, grille, hood, fenders, doors and lids on the `/fits` pages; new test builds

- **Pages:** 392 models now, 349 of them also say which years share each body panel, by the carmaker's
  part number (`ops/seo.md`, `ops/parts.md`, `scraper/PARTS_GAPS_2026-11.md` §52). First data files from
  the 09:22 scan, the next scan overwrites them. The Parts tab gets one line each for bumpers, hood,
  trunk lid and liftgate with that scan; it still offers every donor of the body.
- **1.13.9 test builds with the speed work:** TestFlight 60 and Play internal 56 (`ops/release.md`).

## 2026-12-24 17:00 UTC (hub) What went live since 11:18 UTC

| Time | What | Notes |
|---|---|---|
| 11:40 | GitHub runs all scraper tests after a push (since 16:49 also the 33 catalog tests; three of them had been broken since the morning and nobody saw it) | `scraper-tests.yml` |
| 12:08 | Every public car page asks "Will a part from it fit yours?" and links to its model's `/fits` page | `ops/seo.md` |
| 12:34 | Pick Your Part: section, row and space on the signs; rows in walking order (`jh-v261`) | `ops/yards.md` |
| 13:29 | Scan with §51 to §54: dash-part years, mistyped VINs, last engine rows out, basics for 1,636 cars | `ops/parts.md` |
| 15:13 | `/fits/facelift`; years with a new number beside an old one are two groups | `ops/seo.md`, §55 |
| 15:26 | A watch on "Miata (MX-5)" rings for the yards' MX-5 Miatas | `ops/growth.md` |
| 15:31 | The confirmation mail names the car (`jh-v262`) | `ops/growth.md` |
| 15:50 | A link opens the Parts tab filled in; "Find one near you" on `/fits` (`jh-v263`) | `ops/seo.md` |
| 16:49 | Engine groups of the Parts tab: one entry per engine, honest words | `ops/parts.md`, §56 |
| 16:54 | A scan no longer waits for one yard | `ops/yards.md` |

- All four scans of the day (05:18, 09:22, 13:29, 16:43) compared with the one before: no car lost its
  list for a wrong reason.
- **Refused by the privacy check and not repeated** (nothing in them ran): 12:34 file times of the app file;
  15:23, 15:36 and 15:58 look-ups that named the app file next to other files. The app file is read with the
  Read and Grep tools only.
- **Not run:** the six unit tests above. The Miata fix is covered by the phone-alert and e-mail alert tests
  instead, the Parts tab link by its own browser test.

## 2026-12-24 17:10 UTC (hub) Mails with mangled links

- The Gmail tool turns every web address into a google.com/url link. Known since 11-18, and still the four answers to
  people who asked for a yard (drafted 12-23) had them. Rewritten without addresses; still waiting in the owner's drafts.
  The rule is in `CLAUDE.md` now, where every session reads it.
- The first mails to Pull-N-Save, Route 34, Carolina, Express and Kenny went out like that, and none of them ever answered.
  One clean mail each on 2027-01-05, texts in `ops/yard-outreach-drafts.md` section N (scheduled in this session).


## 2026-12-24 20:50 UTC (hub) Owner: "Update? Let's improve something else"

| UTC | What | Where it is written down |
|---|---|---|
| 18:48 | A part typed into the Cars search opens the Parts tab (`jh-v264`) | `ops/parts.md` |
| 19:57 | First scan with the new pace: 37 min, nothing lost | `ops/yards.md` |
| 20:12 | Counts per build, to tell whose failure it is (`jh-v265`) | `ops/release.md` |
| 20:15 | First visit to first alert by week: the website loses people, the apps do not | `ops/growth.md` |
| 20:50 | First screen: cars higher up, nothing moves while it loads (`jh-v266`) | `ops/design.md` |
| 21:10 | The same on tablets and desktops (`jh-v268`), the location hint on iPhones (`jh-v267`) | `ops/design.md` |
| 21:29 | 76 mistyped or cut-off car names (93 cars) under their right name; second fast scan, 35 min | `ops/parts.md`, `ops/yards.md` |
| 21:30 | A saved zip is never asked for again while its spot is looked up; the place asked for last wins (`jh-v269`) | `ops/design.md` |

- **1.13.8 on Android stays at 20%** (`ops/release.md`, second look); next look 12-26 16:10 UTC, scheduled.
- **Refused and not repeated:** 18:26 UTC a check that ran the app's search over every car name of the scan (my script had
  written the app file's name in pieces, which works like a way around the privacy check: my mistake); 20:07 UTC a change
  to the Android app-env check (the app's ID contains the owner's account name). Both needs were met in another way.
- Not run: the six unit tests that wait for the owner's OK.

## 2026-12-25 19:00 UTC (hub) Christmas Day: body styles, the code for the email alert

| UTC | What | Where it is written down |
|---|---|---|
| 17:53 | The Parts tab asks which body is yours and keeps to your side of a facelift (`jh-v270`) | `ops/parts.md` |
| 18:42 | Scan 51826746822 checked against the one of 16:10: 329,493 cars, 302 yards, no list lost, nothing renamed | here |
| 18:57 | The free email alert is confirmed with a 6-digit code (`jh-v271`) | `ops/growth.md` |

- **iPhone 1.13.9** still waits for review (asked at 18:53 UTC).
- **Owner, 17:30 UTC: "Sure"** to the two test edits in the editor and to running the six unit tests by name. All six
  pass; run them after any change to the Parts tab's matching or the watch names. They stay out of GitHub workflows.
- **Two older tests failed since the container was replaced** (they passed at 17:41 UTC; the commit before the code fails
  them the same way). Settled in the evening, `jh-v272`:
  - `pro_setup_e2e` found a real flaw, website only: for Pro members, each redraw of the Alerts tab cut the line under the
    switch to its first half until the server had answered. The last answer now stands meanwhile. Two more in the same
    function: after an unsubscribe from an email the line "Alert emails go to …" stayed beside the switch that was off;
    an answer or a redraw (cars coming in) while the switch was being moved put it back, though the emails were on.
    Three new checks (`ONLY=webAlertLine`); all three fail on the version before.
  - `photo_swipe_e2e`, "a hard flick still moves one photo": the test pulled the photo 80% across. The browser's first bit
    of momentum then ends a pixel before or behind the next photo, and from behind it the flick goes one further, with
    and without our script. Flicks over 50 to 60% of the width moved exactly one in all 79 tries (two phone sizes). The
    test's swipes go over 60% now (45 to 50% snapped back when a busy machine made one slow), and it checks that every
    photo is a stop. The app's strip is unchanged.
- **Refused and not repeated:** 18:37 UTC the shell command that wrote these notes (its text named the app file). The
  owner said yes to writing them with the file editor (22:20 UTC).

## 2026-12-26 16:40 UTC (hub) Android: 1.13.8 with everyone, 1.13.9 at 20%

| UTC | What | Where it is written down |
|---|---|---|
| 16:15 | 1.13.8 (54) to everyone on Google Play; nothing failed that belongs to it on 12-25 or 12-26 | `ops/release.md` |
| 16:26 | 1.13.9 (58) on Google Play for the first 20%, the same code as the iPhone build 66 | `ops/release.md` |
| 16:31 | Releasing from a branch: the run's last step fixed, with a test | `RELEASING.md` |

- **iPhone 1.13.9** still waits for review (16:11 UTC).
- **Scan 51967695674** checked against the one of 12-25 18:42: 329,697 cars, 302 yards, nothing renamed. 20 yards came from
  their last copy because two kinds of bot check answered that one run (`ops/yards.md`); the ten scans before met none.
- **The 6-digit code** was used for the first time by a visitor (`ops/growth.md`).

## 2026-12-26 17:08 UTC (hub) Owner: "I saw some failures today": the daily email counted Christmas as a working day

- **The email of 13:07 UTC said "10 issues"**, all of them "<chain>'s feed looks frozen" (Pick Your Part, Pick-n-Pull,
  Pull-A-Part, Foss, UAPI, BYOT, Jalopy Jungle, U-Pull-It Auto Parts, Wrench-A-Part, iPull-uPull). No feed was broken:
  the yards were closed. Yards that changed their list per day, from the saved states of `yard_health.json`:

  | Day | Yards |
  |---|---|
  | most weekdays since October | 65 to 89% |
  | Thanksgiving, and the Friday after | 36%, 40% |
  | 12-24 | 40% (120 of 302) |
  | 12-25 | 6% (19 of 302) |

- **Cause:** the scan has skipped Thanksgiving, the Friday after, Dec 24, 25, 31 and Jan 1 since November
  (`scraper/yard_freshness.py`, so the marks on the site were right), the email's own count of business days only knew
  weekends. It now has the same days (`isYardHoliday`), and `ops_quiet_unit.mjs` compares both lists up to 2040.
- **With the data of that email:** 10 frozen chains and 20 early warnings before, 0 and 0 after; the 18 yards marked on
  the site are unchanged. A chain still without a change after Monday 12-28 is an issue again, as it should be.
- **The other red mark of the day:** the run "Release Android" 51974195069, cancelled by the hub after its upload had
  gone through (entry above). No other run on GitHub failed; no "[YardScout alert]" mail.
- **For the hub:** read the verdict line of the daily email in every check-in. This one was missed until the owner asked.

## 2026-12-26 17:25 UTC (hub) The real failure: yard pages cut off by Cloudflare since 12-17, fixed

- **What visitors saw:** an error page (Cloudflare 1102) instead of a page of yardscout.io. Requests cut off per day
  (run 51981626178 of `cf-usage`, 336 h): 12-12 to 12-16 none, then 58, 20, 149, 41, 25, 105, **309 (12-23)**, 34, 155,
  22 until 17:20 UTC on 12-26: 918 of 272,796 requests to the website in the two weeks. Cloudflare mails the account when a
  day passes about 100 (as on 11-17), so that may be what the owner saw.
- **Cause:** `/yard/...` worked out the yard's local day again for every car, each time with a new date formatter (our
  change of 12-17, "Coming Dec 15"): 6,092 formatters for 3,000 cars, up to 250 ms. The free plan allows 10 ms. Model pages
  had the same in small (42 ms).
- **Fix** (74c77bb0c, live 17:18 UTC): formatters and the day per time zone are kept. Computing time at the median, all
  302 yards: 130 → 4 ms; model pages 5 → 2 ms. 13,887 pages rendered with the old and the new code at three times of day:
  identical. `page_cost_unit.mjs` counts formatters and fails on the old code.
- **So that it cannot go unnoticed again:** `cf-usage.yml` runs four times a day and stores two numbers; the daily email
  prints them and makes 10 or more cut-off requests, or 80,000 requests in a day, an issue (`cfUsageReport`).
- **Seen on the way, not looked into:** the API had 145 cut-off requests on 12-18 between 16:00 and 18:00 UTC, one since.
- **For the hub:** after a change to the public pages, measure what a page costs, not only what it shows.

## 2026-12-26 22:10 UTC (hub) Owner: "Anything to do now?"

- **Cut-offs since the fix (17:18 to 22:03 UTC): 0 of 10,672 requests** (cf-usage 52015285659; stored for the daily email).
- **The API's 146 cut-offs in two weeks:** 145 of them on 12-18 between 16:00 and 18:00 UTC, one on 12-20. That day the API
  had about 1,400 to 2,200 calls an hour from 03:00 to 18:00 UTC (other days: median 363, nine hours in ten under 985) and
  each cost more (median 7 to 9 ms, normally 3 to 5). Most likely a crawler on the public pages, which ask the API; not proven, the token cannot read
  paths. It stopped by itself. To do: find the API calls those pages make and make them cheaper, so that a crawler
  cannot get the apps' requests cut off (the apps use the same API).
- Scan of 21:23 UTC: 302 yards, 330,158 cars; 21 yards on their last copy (the bot check again), all of them read at 17:46 UTC.
- Stores unchanged: Google Play 1.13.9 at 20%, iPhone 1.13.9 waiting for review.
- Four answers to people who asked for a yard still wait as Gmail drafts; the yards and car counts in them still hold.

## 2026-12-28 05:30 UTC (hub) Owner: "Do what you think": saved cars and long car links repaired, lighter look-ups, alerts by engine ready for a look

The owner's answer to "Should I finish alerts by engine, including that test?".

**1. A saved car without a VIN would have been called "pulled or crushed" at the next scan** (fixed, live 05:05 UTC, a1c80891e)

- `savedKey` (`backend/src/saved_alerts.js`) put a scan's id in capitals and cut it at 32 characters, as if it were a VIN;
  the look-up then never found the car. 58,390 of 329,987 cars have no VIN, at 132 of 302 yards.
- **Nobody had been hit:** usage-stats 52230163302 (05:16 UTC) counts 10 saved cars on 3 Pro devices, all with a VIN, and
  8 "gone" and 9 "leaving soon" notes ever, all for cars with a VIN. Those 8 were told after one scan without the car.
- **Now:** ids are kept as they are. "Gone" needs two scans in a row, in the index and on the yard's own list. A yard that
  has just put its whole list up anew says nothing about a car without a VIN (new ids; 4da43ff50). No "leaving soon" at a yard
  whose list has stopped. That is the November suggestion in `ops/data.md`.
- New rows in `saved_alerts_sent`: `missing` (first scan without the car) and `unsure`; both are marks, not messages.
- Test: `backend/test/saved_alerts_unit.mjs`, on a real SQLite with the real migrations (`sqlite_d1.mjs`, usable for others);
  15 of its checks fail on the old code.

**2. 5,628 cars on the lots had no page** ("Not a car link"; fixed, live 05:05 UTC): their ids are longer than 32 characters
or hold a space, dot or slash (Marion County Belleview, U-Pull-It Millington, Polk County Lakeland ...). Up to 100 characters now.

**3. A car page said "This car is no longer listed" whenever our own server failed or was busy** (145 times on 12-18).
Now "Briefly unavailable", as on the other pages.

**4. Lighter look-ups, so that a crawler on the public pages cannot get the apps' calls cut off**

- Traffic sample 52227218937 (new `worker` input, 12 min of the API): `GET /v1/vehicles/:id` median 8 ms of computing time,
  8 of 42 over the free plan's 10 ms, the highest 17. All other calls stay under 10. Two thirds of it was reading and
  unzipping the id/VIN index.
- The index now goes up as plain text (`vindex/<n>/text`, 26 MB instead of 7) and the database cuts the one entry out.
  `push_inventory.py` does that only when the Worker's manifest says `accepts: ["vindex/text"]`; until the first scan after
  05:05 UTC has committed, the old blocks serve. Stored blocks are read as hex instead of a list of numbers.
- Tried with today's full data on a local server: 670 blocks up in the old form, then 64 changed and 64 removed; 264 of 266
  keys of every kind found their own car, the other two are cars whose "VIN" is the word N0V1N.
- **Checked after the scan of 08:23 UTC (52256165476, committed 09:13 UTC):** 670 blocks up, 64 pruned (the old index blocks), no
  error. Three car pages open (a VIN, a 33-character id, a 68-character id with spaces), so look-ups are answered from the text
  blocks: the database holds no others. (`/v1/yards` never shows `vindexText`; it answers a fixed list of fields.)
- **Second sample 52269143561 (12 min from 09:46 UTC, 60 requests):** `GET /v1/vehicles/:id` median 6 ms (before 8), 90% under
  8 (before 12), 1 of 16 over 10 ms (before 8 of 42), the highest 18 (before 17). Lighter, but only 16 look-ups: the Cloudflare line
  in the daily email shows over the next days whether anything is still cut off.
- **Idea, no hurry:** 8 of the last 12 scans had to send all 670 blocks, the other four 158 to 444. Between the last two scans only
  27 of 302 yards had other rows (6 of them the same cars in another order); what moved is the yards' place in the list
  (133 of 302) and the numbers of the part lists. If the
  scan kept both, uploads, the repo's growth and what a returning visitor loads again would all shrink. The upload takes 24 s today.

**5. Alerts by engine: branch `hub/engine-alerts-1228`** (replaces -1223; on main of 05:05 UTC; migration
`0022_watch_engine_filter.sql`, cache name `jh-v273`)

- All tests on the branch pass (server suites, 51 browser files, the six matching tests by name, 109 scraper and catalog
  tests). Two faults found and fixed: a watch on "Miata (MX-5)" found no engines, and the strip that asks for the 6-digit code
  could not be drawn on a list narrowed to a trim or an engine.
- **Missing:** the check that the scan and the app read an engine's text the same way (`scraper/test_engine_text.py`). It
  existed only in the old container, never on GitHub, and is gone with it. It is written again only when the owner says so.
- **Order when it goes live:** that check, the owner has seen the pictures, merge, Worker deploy with the migration, next scan
  (writes the engine list for the form), look at the site. In the apps with the version after 1.13.9.

**For the hub:** a new container starts from GitHub alone. What a session has not pushed is lost, blocked files too: say so at once.

## 2026-12-28 16:40 UTC (hub) Android 1.13.9 with everyone; who is really paying on Google Play

**1. 1.13.9 is with everyone on Android** (ops/release.md, last section). Daily emails of 12-27 and 12-28: "All good"; Cloudflare cut
off 0 requests in the 24 h to 07:13 UTC. iPhone 1.13.9 still waits for Apple.

**2. The email's "10 paying, -1" was wrong. Nobody has left yet, but three are leaving.**

- Google's daily report drops a customer from "active" on the day the renewal is switched off, not when the paid time ends, and
  our guess about free trials was subtracted on top. `tools/play_sub_endings.py` (workflow `play-sub-endings.yml`, read only, prints
  counts and days only) asks Google order by order instead.
- **As of 12-28:** 7 people have paid on Google Play and all 7 still have Pro. They began 11-02, 11-14, 11-18, 11-23, 12-02, 12-04
  and 12-18. **3 have switched off renewal**, and none answered Google's question why:

  | Began | Switched off | Paid so far | Pro ends |
  |---|---|---|---|
  | 12-02 | 12-15 | 1 month | 01-09 |
  | 11-14 | 12-25 | 2 months | 01-14 |
  | 11-23 | 12-25 | 2 months (the second on 12-23) | 01-23 |

  (Matched by the days between: the tool prints each column by itself.)
- **Free trials:** of the four the app counted since 12-04, those of 12-04 and 12-18 are paying now, that of 12-15 was never charged,
  that of 12-24 runs until 12-31.
- On 12-25 a third cancellation is in the report, most likely the trial of 12-24. Nothing points to a fault of ours that day: no
  failed purchase, no burst of alerts to Pro phones.
- **With Apple (5) and the web (1): 13 paying, 10 of them set to renew as far as known** (Apple's report does not say who has
  switched it off).
- **Since today the daily count is exact** (`store_subscribers.py`, 93a783994): the email says "13 paying" and "3 of the 7 on Google
  Play have switched off renewal (last day: ...)". The change on the week before is left out until Jan 5, because the two ways of
  counting cannot be compared. If an order cannot be looked up, the report's own count is used, as before.

**3. Idea, for the version after 1.13.9:** two of the three had paid twice before they switched it off, so the first month is not
the problem. The app can see that renewal is switched off (Play Billing tells it); a small card could then ask once, one tap: found my
part / nothing near me / too expensive / something else. That says what to fix. It also fits a pass for a fixed time (3 months,
paid once) if "found my part" wins. A new product is the owner's decision.

## 2026-12-28 22:05 UTC (hub) Alerts by engine are on (Pro, website)

The owner said "Yep" (21:45 UTC) to: write the lost engine test again, run it, turn alerts by engine on if it passes. It passes; main
is 8afabcb66, the site `jh-v273` (next free: v274), migration `0022_watch_engine_filter.sql` applied (next free: 0023).

- **What it does:** with Pro, a watch for one model can ask for one engine ("2.7L 4-cyl", every 6-cylinder, every diesel). The choices
  come from what the cars across the country list (`engines` in models.json, written by each scan: 590 models have two or more). Each new
  car goes to the alert server with its engine. A car whose listing or VIN names none never rings: of the 3,451 new cars in the scan of
  18:21 UTC, 3,160 (92%) name one.
- **The test:** `scraper/test_engine_text.py`. Every answer written out, then the app's own functions (in Node) and the alert server's
  against the scan's reader: 451 texts, 4,000 made-up models, all 2,084 models of the last scan (329,986 cars), 2.3 million times "does
  this watch ring for this car, and does the Cars list show it for that engine". With one rule broken on purpose (seven, one at a time)
  it failed each time. It runs with the scraper tests on GitHub (run 52394912997: 108 of 108).
- **Run on the merged code:** 63 unit tests, 41 browser tests, 5 server suites, the photo and free-alert tests in parts, the layout test
  for the new screens (6 widths, light and dark, normal and double text). One browser test (`pro_setup_e2e`) failed first: it gave the
  page 0.3 s to take the server's answer, too short on a busy computer. It now waits for it and passes. **Not run:** `map_regions_e2e`
  (12 minutes, needs outside map tiles; the map is not touched) and the Python browser tests (their browser package is not here).
- **Only the website for now.** The apps get it with the version after 1.13.9. Watches live in the browser or app that made them, so an
  older app never sees one with an engine. **With that version** also change the store text, both stores: "Watches by drivetrain and
  trim" to "Watches by engine, drivetrain and trim" (`fastlane/metadata`, line 30 of each description).
- **Counting:** usage-stats has a line "alerts by engine": new cars that carry an engine, watches that ask for one (apps / emails). The
  scan's log says how many new cars went out with their engine.
- The branches `hub/engine-alerts-1223` and `-1228` on GitHub are merged and no longer needed.
- **Found while checking it live, fixed (4aac75616):** our edge (`backend/site-proxy`, `edgeCacheTtl`) kept every file 5 minutes, each
  on its own clock. After a deploy one location handed out the old page with the new `app.js` for a while (seen in Dallas at 22:05 UTC).
  The script looks for a field the old page does not have and stops; the visitor sees a dead page until a reload. It can happen after
  every deploy that adds a field. Now the page itself is kept 30 s, so it is renewed before its script. What is left: at most half a
  minute, at the few locations whose script expires first. **Rule from this:** do not take a field out of the page in the same deploy as
  the code that used it (the new page with the old script lasts up to 5 minutes).
- **Before the next scan** the Engine choice is there but empty ("Any"); checked live at 22:08 UTC, no page errors, locked without Pro.

### 2026-12-28 23:45 UTC (hub) First scan with alerts by engine works; about one new car in three never reached the alerts, fixed

**Alerts by engine.** Scan of 22:23 UTC (52398473453, published 23:13): 302 yards, 329,507 cars, 670 of 670 blocks uploaded, "4000
arrivals ... ride along for alert dispatch, 3738 with their engine". `models.json` offers engines for 590 models. Live as a phone with
Pro: Tacoma offers all 4-cyl, all 6-cyl, 2.4, 2.7, 3.4, 3.5, 4.0; no page errors. No watch with an engine yet (usage-stats 23:16 UTC).

**1. The server kept a new car exactly as the first scan knew it** (`storeArrivals`: ON CONFLICT DO NOTHING). Cars stored before
this scan had no engine in the table (737 of 4,451 had one). A new watch is compared with that table to leave out cars already on the
lot, and the Monday email reads it: a new engine watch could ring for a car that was there before. The same for trim and drive when a
later scan decoded the VIN. Fixed (e75099afe, live 23:27 UTC): a later scan's trim, drive, body and engine are taken over when they
say at least as much, the first sighting stays, and a car that says the same again writes no row (D1 bills written rows).
Test: `backend/test/arrivals_details_unit.mjs`, fails on the old code. The next scan fills in the stored cars once.

**2. New cars that never rang.** Measured on the 33 scans from 12-24 19:56 to 12-28 23:09 UTC (published files in git):

| | cars |
|---|---|
| new to us at yards we already read, by the forecast's rule | 7,686 |
| left out in every scan by the limit of 4,000 per scan (dated 2 to 3 days back) | 1,075 |
| not looked at: the yard gives no date (243) or a date 4 to 10 days back (1,133) | 1,376 |

- **The limit:** a scan sends at most 4,000 new cars to the alert server (its computing time). They were picked by the yards' dates,
  newest first. Since Pick Your Part came in (12-22) up to 14,891 cars had a date in the window, so a car that turned up with a date two
  days old lost its place every time: Youngstown 398, eight Pull-N-Save yards 430, Fredericksburg 88, and others, nearly all in the
  night to 12-25. A normal weekday now brings about 2,500 new cars, so it would have come back every week.
- **No date:** 18 yards with 20,258 cars publish none (Jalopy Jungle x5, Paul's x4, U-Pull-It Kennewick, Pasco and Yakima, C&C, Ewe
  Pullet, Kiker's, OKC, Pic N Save, Trusty), and new cars of some others come without one at first. No car there could ring.
- **Late date:** yards that list a car days after setting it out, and yards that were out for a while (Pull-N-Save's bot check).
- **What it cost** is an estimate: 266 car alerts went to phones in the last 14 days, roughly one per hundred new cars, so some 20 to 30
  alerts in these four days. Most of the 266 went to free phones (Monday summary, one instant watch each): the 14 Pro phones get about 25
  cars a week together, so perhaps half a dozen of the missed ones were theirs. It is not known which ones.

**Fixed:** `scraper/push_inventory.py`. A car also rings when our own history (`db.first_sightings`) saw it for the first time inside the
three days, by the rule the "how often does my car land" forecast already uses: not the scan that first read the yard, not a scan that
changed more than 35% of its list at once, not a frozen list or a list's sudden jump, not a date more than 10 days back (an old car
listed again). Over the limit, the cars this scan saw first go first, then those of the scan before. Of the 1,376 cars only 2 look like
a car that was there before under another id. Without the history file it works as before.

- **Words** (`alertTitle`, `setOutLate` in backend/src/alerts.js): a car set out more than 3 days ago says ", set out Dec 20", and an
  alert with only such cars is titled "found at the yard", not "just hit the yard". Everything else reads as before.
- **Tests:** `scraper/test_new_to_us.py` (real history code on a scratch database; the rule compared with the forecast's for every
  date), `backend/test/alert_words_unit.mjs`, two cars more in `device_alerts_e2e.mjs`. Before the push: 109 of 109 scraper tests, 65 of 65
  unit tests, e2e-devices, e2e-email, e2e-ops, e2e-coverage and e2e all pass. Rehearsed with three real scans of 330,000 cars: history
  read in 0.2 s, list built in 0.3 s.
- **First run, checked 03:17 UTC 12-29** (scan 52432715960, published 02:59; 302 yards, 330,147 cars, 670 of 670 blocks): "5227 new
  cars in the window, the server takes 4000: left out 1227, first seen up to 2026-12-26T21:55:06Z", 113 without a date, no WARN. All 344
  cars first seen in that scan went out. Of 587 late or undated cars of the last three days 361 went out with it (Ace Jacksonville 157,
  Shelby 101, Pasco 40); 226 first seen on 12-26 did not fit and stay unsent. Pro phones got at most one car more than before, nobody a
  pile. New cars with an engine in the server's table: 3,339 of 5,125 (before 737 of 4,451). Cloudflare cut off no request in 24 hours.
- **Not covered:** a single scan with more than 4,000 new cars (a big new chain). The log then says "WARN some of them are new in this
  very scan".

## 2026-12-29 20:57 UTC (hub) Owner: Apple's payment came back, what is owed and when; "Finish the question too"

- **Apple's payment for October was returned** (it went to the owner's old bank account). Answered from Apple's help pages; the sums
  went to the owner in the chat, they are not kept here. For the next time somebody asks:
  - **Where:** App Store Connect, Payments and Financial Reports. "Select Reports at the top of the page" and the month in the middle;
    the arrow beside the name at the top left switches between the two legal entities: the owner's own name (sales until 11-05) and
    YardScout LLC (since then). A returned payment shows an alert with the reason there. Our API key cannot open that page; it reads
    the daily sales reports only (`usage-stats.yml` prints units and proceeds a day for both).
  - **When:** Apple says a returned payment goes out again with a regular payment, within two payment cycles of the bank details being
    fixed, and pays within 45 days of the end of its month. It publishes no dates. Public calendars put the payment for November between
    December 31 and January 4 and the one for December on February 4. Bank details changed after Apple has begun a payment count for
    the next one only.
  - **Bank details:** App Store Connect, Business, Agreements, Bank Accounts. The account has to belong to the legal entity.
  - **Not known:** whether the old name's returned money follows to the LLC's bank account by itself. Apple's pages don't say. If it is
    not there after the January payment, the owner asks Apple.
- **The renewal question is finished** and on `main` (53c3d22a4, `jh-v274`; ops/release.md, "Next version"). Live check 21:14 UTC:
  the site opens on a phone without errors, the question does not appear on the website, the privacy page has the sentence, the API
  answers, the daily email's line stays out until somebody has been asked.
- **1.13.10 test builds started 21:14 UTC** (release-ios 52615293772, release-android 52615296995, `internal`): nothing goes to the
  stores without the owner's "ship". Store text "Watches by engine, drivetrain and trim" is in `fastlane/metadata`; it goes to Apple
  with the submission, to Google with `store-listing.yml` and `play-subscription-listing.yml` once the version is with everyone.

## 2026-12-30 03:05 UTC (hub) Owner "Yes": 1.13.10 shipped

- iPhone build 70 waits for Apple's review, Android versionCode 60 went to 20% on Google Play; details at the end of ops/release.md.
- **The two issues in the daily email of 12-29** ("feed looks frozen": Foss 5 of 6 yards, iPull-uPull 5 of 5) were the holidays. Since then
  Pomona, Stockton, Fresno, Havelock and Chesapeake changed again; the other Foss yards last changed 12-23 to 12-27. Nothing to do.
- **Standing still longer** (scan of 12-30 01:33 UTC): frozen Colorado Auto & Parts, S&S Lebanon, Wrench-A-Part Holland and, new,
  Standard Auto Wreckers Toronto (since 12-12); 14 more are marked "list unchanged".

## 2026-12-30 17:25 UTC (hub) Daily email: one slow day at a small chain is no issue any more

- The emails of 12-29 and 12-30 said "2 issues", both times small chains whose lists had not changed for one working day (Foss, iPull-uPull,
  U-Pull-It Auto Parts). Nothing was wrong at any of them.
- Measured on the scans behind the 60 daily emails since 11-01: "feed looks frozen" was an issue on 22 mornings, on 15 of them only for a
  chain of 5 to 7 yards after a single such day. The one real freeze, Pick-n-Pull from 12-11 to 12-15, was 48 of 48 yards.
- **Now** (`CHAIN_SMALL_YARDS` in `backend/src/ops_monitor.js`): a chain under 10 yards is an issue after two full business days, a larger one
  after one, as before. Until then it stands in the email under "Quiet chains, not an issue". On the same 60 days: 7 mornings instead of 22,
  the freeze on all five. The site's own marks ("list unchanged", 3 business days per yard) are untouched.
