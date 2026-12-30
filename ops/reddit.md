# Reddit replies — playbook (hub, 2026-11-13)

The owner posts weekly "what landed" lists as u/YardScout and answers every
comment personally. A session drafts the replies; the owner copies and posts
them. Never post, and never send email.

To use it: in a session with the Gmail connector, say "check Reddit". The
session follows the steps below.

## Steps

1. **Find new replies.** Gmail search
   `from:noreply@redditmail.com newer_than:3d -label:reddit-drafted`, minimal
   view (subject + snippet). The subject says who replied and where; the
   snippet starts with the comment. Do not open full bodies by default (a
   Reddit email is thousands of tokens of tracking links); open one only when
   its snippet is cut off. A reply with no text is an image or GIF: no draft.
2. **Look up facts** in `docs/data/inventory_live.json` with a short script
   (never print the file). `vehicles` rows use the columns in `fields`; `yards`
   uses `yardFields`; `vpic` is keyed by the vehicle's ROW INDEX as a string:
   [trim, quality, series, driveType, mismatch]. Drive containing "4WD" or
   "4x4" = 4x4; "4x2" = 2WD; empty = "drive unknown".
3. **Draft** each reply between two horizontal rules, rendered as normal chat
   text (not a code block) so bold, bullets and links copy into Reddit.
   - Voice: first person, casual, short, one owner to another. No sales pitch,
     no emoji, no em dashes, nothing that reads as written by AI.
   - Car lists: newest first, at most 10, as
     `* 2008 **4x4**, Pick-n-Pull Springfield, row 25, set out 11/10`.
   - At most one link, to the model near the reader:
     `https://yardscout.io/?utm_source=reddit&utm_medium=comment&utm_campaign=<model>#cars=Make|Model`
     (posts use `utm_medium=post`).
   - Only what the data supports. Never invent a car, yard, fitment, price,
     feature or date. Not covered = say so and ask which yard they use.
   - Hostile, off-topic or moderation comments: no draft, flag for the owner.
4. **Mark handled:** add the Gmail label `reddit-drafted` to every thread
   looked at. Nothing else in the mailbox changes.
5. End with "Worth knowing" when a comment holds a feature request, a bug, a
   missing yard, or a sign the post is landing badly.

## The weekly "what landed" post

`tools/landed_post.py <Make> <Model>` writes the whole post in the form
above (state first, then generation with `--gens`, newest first, one tagged
link) from `docs/data/inventory_live.json`. `git pull` first so it reads the
newest scan, and run it right before the owner posts: the list goes stale
with every scan. Example:

    python3 tools/landed_post.py Toyota 4Runner \
      --gens "1989:1st gen,1995:2nd gen,2002:3rd gen,2009:4th gen,2024:5th gen,9999:6th gen"

It posts nothing. The owner reads the draft, checks the subreddit's rules on
self-promotion (or asks its moderators first), and posts it themselves.

## Lessons so far (r/XTerra, 2026-11-12)

- Group lists by state first, then generation: people look for their state.
- "Is there any in <state>?" usually means the post had them further down.
- Feature requests from comments led to the Cars-tab search box.

## Scheduled task

`trig_01PQWZukG51yQNZQ4zbm1956` "Reddit reply drafts": hourly 6:42–21:42
America/Denver, a fresh session each run, push notification when it has
drafts. The owner added the Gmail connector in the Claude app on 2026-11-13 (a
session cannot attach one through the API here); enabled since 16:58 UTC.

## One-generation posts (owner, 2026-11-20: "this would be for just 3rd gens")

The owner posts in generation-specific subreddits too. `--years` and `--label`
make that post; for a car that lands rarely, take two weeks:

    python3 tools/landed_post.py Toyota Tacoma --years 1995-2004 --label "1st gen" --days 14

Link form for posts since 11-20: the visible text
`yardscout.io/landed/<make>/<model>`, linked to the same address with
`?s=reddit` (the landed pages count views and sources since 11-20).
Correction the same day (owner: the landed page shows every generation):
for a one-generation post the link is the app's own year-filtered list,
`https://yardscout.io/?utm_source=reddit&utm_medium=post&utm_campaign=<model>-<gen>#cars=Make%7CModel%7C1996-2002`
(the `#cars=` link takes `<make>|<model>|<years>`), put behind the visible
text `yardscout.io` as a hyperlink. Checked live 11-20: near 90001 it
opened the Cars tab with 33 cars, 1997 to 2002 only. One closing sentence
names the iPhone and Android apps without store links.
Apps in a post (owner asked 11-20 whether to link the stores or spell them
out): neither. Use the existing say-it-out-loud address `yardscout.io/app`
(phones go straight to their own store, everything else to the site; made
11-02 because people who searched the store by name sometimes landed on
another app). Visible text `yardscout.io/app`, linked to the same address
with the post's `utm_*` tags (Play receives them as the install referrer).

Done 11-20 (hub): `tools/landed_post.py` takes `--years 1996-2002 --label
"3rd gen"` (only those model years; title, counts and link for that range),
and every post it writes now ends with the two agreed lines: the visible
`yardscout.io` linked to the tagged, filtered list, and the apps through
`yardscout.io/app`. Example:

    python3 tools/landed_post.py Toyota 4Runner --years 1996-2002 --label "3rd gen"

Still to do: a year range on the public landed page.

Lesson 11-20 (owner's screenshot from the Reddit iPhone app): a Markdown
block pasted into the phone app's composer shows its symbols as typed
(`**State**`, `[text](url)`), and the hub cannot see how the app renders
them after posting. For a post the owner makes from the phone, give plain
text: state names on their own lines with no asterisks, rows as `* ` lines,
no bold, the app address as a plain `https://yardscout.io/app`, and the one
hyperlink added with the composer's link button (text `yardscout.io`, the
tagged link as its target). The Markdown block is for a computer, in
"Markdown Editor" mode. `tools/landed_post.py` should grow a `--plain`
option for this.

Correction to the lesson above (owner, 11-20 19:00 UTC, with a screenshot):
what pastes correctly into the Reddit phone app is the post RENDERED in the
chat (bold state names, real bullets, links as links), exactly as the
playbook's step 3 says. A code block does not: its symbols paste as typed.
So: always give the post as normal rendered chat text between two rules,
never in a code block; the plain-text version is only a fallback.

## 2026-12-22 r/1stGenTacomas (1st gen Tacoma post, 14 days)

- First reply, u/blue_arrow69: "I wish the pick/pull description said v6 or
  v4", looking for a 2.7 in Colorado for a year. Draft given to the owner.
- `tools/landed_post.py` now names the engine on every line ("2.7L 4-cyl"),
  for cars with a full VIN. The owner got the same post again with engines, to
  replace the text of the posted one.
- What the lists say (every day since 10-15, six Colorado yards): 20 different
  1st gen Tacomas, 96-00 4Runners and T100s, one with a 2.7 (a 1996 4Runner at
  Pull-A-Part Denver, gone by 10-25). Nearest on 12-22: Ogden and Salt Lake City.
- VIN tip used in the draft, checked on our lists: on 1996 and newer Tacomas,
  T100s and 3rd gen 4Runners the 5th character is the engine (L 2.4, M 2.7,
  N 3.4); it fits all 121 Tacomas, and none of the six 1995 ones.
- **Feature request: search and alerts by engine.** We know the engine on 82%
  of cars, and 57% of cars are models with two or more common engine sizes.
  The Cars filters and the watches have drive and trim, not engine.
- **2026-12-23, replies so far** (drafts for all nine given to the owner in the
  hub at 06:10 UTC, seven here and two older or on another post): u/69VWslayer
  (Victorville, needs parts), u/UserPrincipalName ("how do I subscribe"),
  u/rockerguy246 ("monthly series for the sub"), u/Lazy-Potential, u/forestdude
  (lock cylinder), u/Exotic_Aspect9819, u/Andraste_Sideyr, plus a second answer
  to u/blue_arrow69: engine search is live on the website.
- r/CherokeeXJ, u/Swimming_Ad5902 asked how to know the interior color before
  driving out. No yard list says it. Pick Your Part posts about ten photos per
  car and the third is the interior (website only until the next app version).
  Of their 21 Cherokees from 1990 to 1996, none had a clearly blue interior.
- What a post brings (first visits on the web per day, about 15 on a normal
  day): XJ post 78, 67, 48, 26 (12-14 to 12-17); Tacoma post 43 on 12-22.

## 2026-12-24 (hub) A post that is not a list: "Which body parts change at a facelift?"

- Page: yardscout.io/fits/facelift. Picture for the post: `node tools/facelift_card.mjs <file.png>` (2160 x 2700).
  The owner got both with a draft on 12-24; not posted yet as far as we know.
- Where: r/dataisbeautiful as "[OC]" (as we know their rule: a comment by the poster names the data source and
  the tool; the owner reads the rules first), or a big car subreddit. One place first, not several on one day.
- Expect the question "where is the data from?": the carmakers' own part catalogs, 323 facelifts of 30 makes,
  1993 to 2022, "same" means the same part number on both sides of the facelift.

## What moderators said (write it here the day the owner tells us)

Reddit does not email moderator messages, so nothing else keeps them. Until 2026-12-29 the notes had none of this, and the hub nearly
suggested a post the moderators had already refused.

| Subreddit | Asked | Answer |
|---|---|---|
| r/fordranger | 10-29, sample list 11-12 | **No**, final, 11-12: no self-promotion, no exceptions. Answering people who look for parts is fine. |
| r/3rdGen4Runner | October | Yes to the first list (the owner wrote so on 10-29). Lists there: late October and 11-20. |
| r/XTerra, r/CherokeeXJ, r/1stGenTacomas | not known | Lists on 11-12, 12-14 and 12-22; the mailbox shows no removal. |
| r/Flipping | not asked | Post removed 10-14: tools you built are not allowed as a post of their own. |

- **r/fordranger, for the hourly reply drafts too:** no list there, neither by the owner nor by friends asked to do it. When someone
  there looks for a part, the owner may answer with the nearest trucks: no link and no app name.
- **Lists by model:** `--one-link` in `tools/landed_post.py` says who runs the site and links to it once, for a subreddit whose
  moderators were asked. Cars whose row the yard calls hold, unprocessed or processing are left out: not out for pulling yet.
  Since 12-29 the tool also leaves out yards whose own list has not moved for days, puts the town behind a yard name that does not say
  it, says that the Pull-A-Parts in Arizona, Colorado and New Mexico are the old U-Pull-&-Pays (a reader could not find Aurora on
  11-20), and every list says "I built the site this list comes from".

## 2026-12-29 (hub) Where the next lists go

- **Back to a subreddit that liked it, about once a month.** Commenters asked for a monthly one in r/CherokeeXJ and r/1stGenTacomas.
  - r/3rdGen4Runner (last list 11-20): the owner got a new one on 12-29 ("4runner list"): 30 days, 106 trucks still on the lots, 26
    states, 37 confirmed 4x4, both links opened as iPhone, Android and computer.
    Posted 12-29 (tag `4runner-3rdgen`). By 12-30 17:16 UTC: 29 first visits, 10 zips (the list of 11-20 brought about 44 and 11, and 2 watches).
    `python3 tools/landed_post.py Toyota 4Runner --years 1996-2002 --label "3rd gen" --days 30`, right before the owner posts.
  - r/CherokeeXJ from mid-January, r/1stGenTacomas around January 22 (Canada included, as asked).
- **New, moderators first:** r/CrownVictoria (rules read 10-22: parts may be sold, no ban on tools found, AI-written text banned, so the
  owner writes the words). Crown Victorias, Grand Marquis and Town Cars: 128 set out in the 7 days to 12-29 in 27 states, 2,466 on the
  lots. The tool takes one model at a time and needs a list of models before that post.
