# Poetry Please Roadmap

Completed work is recorded in `ROADMAP_ARCHIVE.md`.

## Starter cards for new Swipe visitors (14 December 2026, live)

Sam picked "Build it and turn it on" after seeing the plan. Before this, every signed-out visitor got the same first cards, chosen only by our vote scores, with some poets twice and the classic at card 10. Only about 1 in 10 visitors reached card 10.

- **What visitors see.** A new signed-out visitor on plain Swipe gets 10 starter cards: loved, contest winner, did well on social, classic (card 4), contest, social, loved, contest, social, loved. Each group is shuffled per visitor, never the same poet twice. From card 11 the rest of that visit is proven-first (`functions/proven-feed.js`). Book, poet and shared-poem links, signed-in readers and typewriter mode are unchanged.
- **The pool.** `functions/starter-cards.json` (about 23 quote images: most-loved here, contest winners with the best Love rate, and quote images whose poem did well on social). Edit the list to change it.
- **Code and switch.** `functions/starter-feed.js`; off switch `STARTER_SWIPE = false`. Classics use `at: 4` for starter visitors (`functions/classics-feed.js`).
- **Measuring.** Swipe sends the analytics event `swipe_depth` (cards 3, 5, 10, 15, 20, 30, 50, 100; `first_visit` 1 or 0). After card 10 the browser stores `pp_starter_seen`, and later visits get the regular feed. Compare Loves per new visitor and how many reach card 10 for the week before and the week after.

## Swipe loading screen, intros and typewriter — decisions (9 December 2026)

Sam (9 Dec): "we lost the loading screen. Which is fine. But it should be formal and we should clean up. We should revisit the intros and the typewriter mode." Then OK'd the proposal: "Yep do your suggestions roadmap B & C".

- **Swipe has no loading screen (decision).** Nothing removed one on 8–9 December: Swipe (`/m`, the phone default since 19 October) never had the logo loading screen. Phones go from the device check (`detect.html`) to Swipe's black page, which shows a short "Loading…" line until the first card (about 1.5 s on a fast phone). `detect.html` is black on phones from 9 December, so there is no white flash, and its "Detecting your device…" note only appears if the hand-off stalls for 1.5 s. Test: `tests/browser-startup.test.js` "Swipe has no loading screen". The logo loading screen (`#pp-loader`, `startup-loader.js`) stays on Desktop (`/app`) and classic mobile; Sam has not decided whether to drop it there too.
- **Intro wording.** The card is Love, Share and Info now, so the lines that asked for a reaction ("tell us how it landed") point to Love and the poet instead (`INTRO_COPY` in `public/swipe-intro-rules.js`).
- **Typewriter is a Look.** Look (beta) in Swipe's Account menu offers Today, Book page and Typewriter. Typewriter loads `public/swipe-typewriter.js`, and the feed leads with typewriter quote images from the first page. Only one look applies at a time: the typewriter intro replaces Book page for that visit rather than mixing the two.
- **B. An intro as the official welcome (roadmap, not built).** Instead of a 1-in-5 test, play one intro on a visitor's first Swipe visit while the first card loads underneath, so the first thing a new visitor sees is the poetry dispenser rather than "Loading…". Open questions: which machine (or rotate), whether returning visitors ever see it again, and whether signed-in visitors skip it.
- **C. End the 1-in-5 intro test (roadmap, not built).** The 3 December check found only about one real visitor saw a test intro in 9 days (most plays were our own probes), so the test cannot answer anything. Stop assigning `pp_intro_variant`, keep the intros reachable as links (`/intros`, `/posts-swipe?intro=…`), and keep the analytics events for links. Do this together with B or on its own.

## Swipe paper looks (9 December 2026)

Sam asked for "very paper texture" looks for Swipe on 9 December, saw five mock-ups (pictures in the Claude project folder `swipe-paper/`), and chose: **Book page** goes into a beta as an alternate option in the Account menu; **testing the other four** goes on the roadmap.

Paper textures come from Button's own book-interior photos: Codex Drive, PIG > "Paper textures" (`catalog.csv`, BP-PAPER-0001 to 0029, still "pending review" for PIG). The beta uses BP-PAPER-0013 (cream heavy-tooth paper from the Andrea Gibson *Lord of the Butterflies* interior photo, batch-02), made seamless and lightened, at `public/swipe-looks/paper-cream.jpg`.

1. **Book page (live as a beta option, 9 December).** Warm cream book paper, ink-black serif type (EB Garamond), soft page shading, buttons drawn in ink, photos and quote images sit on the page as printed plates. Everyone sees **Look (beta)** in Swipe's Account menu: **Today** (default) or **Book page**; the choice is remembered per device. Code: `public/swipe-looks.js`, started from `public/swipe-intro.js`. Undo: set `LOOKS_ON = false` in `public/swipe-looks.js`. Analytics event `look_switch`. Next: check on real phones, decide whether it becomes the default.
2. **Sheet on charcoal (to test).** Charcoal backdrop paper behind each card; the poem on a white sheet, slightly crooked, taped down; photos as taped prints; paper-chip buttons. Needs real masking-tape and torn-edge photos.
3. **Color stock (to test).** Each card is a full sheet of the blue, yellow or green backdrop paper from the book shoots, changing card to card, ink color flipping for contrast. Check contrast on every stock before testing; the blue is mottled.
4. **Typewriter sheet (to test).** The live typewriter mode (`public/swipe-typewriter.js`) on real paper grain with ink bleed. Could become a paper option of that mode rather than a new look. Since 9 December the typewriter mode itself is a third Look (beta) option.
5. **Cut-paper collage (to test).** Each poem line on a torn white strip over colored stock, yellow credit scrap, torn-tab buttons. The loudest; check that long poems (about 12 lines) still fit and stay readable.

Better source material for all of them: flat, evenly lit photos of real stock (cream book paper, kraft, newsprint, the backdrop colors), masking tape, and torn paper edges. The current white papers come from small page margins and are faint.

## Swipe: sign-out, sharing and lanes — after 1.0 (8 December 2026)

Sam asked for these on 8 December. They are roadmap only: 1.0 is in a feature freeze. What exists today was read in the code and checked on the live site that day as a signed-out visitor on an iPhone 13 profile. Link behavior follows `LINK_GUIDE.md`.

1. **Make sign-out easy to find in Swipe.** Sam couldn't find a way to log out on a phone. Today it is there but hidden: tap **Account** (top right, next to "Poetry, Please · Swipe"), then **Sign out**. The Account button disappears while a full poem or video opened from a card's Info is showing; it comes back after **×** or **Continue browsing**. Proposed: keep Account visible in that view too, and make it look like a button.
2. **Easy Share button on or next to the card.** Today Share is two taps deep: tap the poem to open **Info**, then **Share ↗**. On phones it opens the phone's share menu, or copies the link. The link is `https://poetryplease.org/app?item=ID`, which opens Swipe on a phone (the item, then the normal feed) and `/app` on desktop. Classics have no Share. Proposed: a Share button on the card or in the vote dock, using the same link and share code (`sharePost` in `public/post-cards.js`).
3. **Lock the feed to a lane from Account ("more from this book", "more from this author").** Today Swipe has no lane controls and no "more from" links. Info shows the book name, **View book ↗** (the store page), and "Read the full poem" / "Watch the video" links to related pieces. "More from this poet: BOOK" is a label, not a link. Book, author, type and catalog lanes exist, but only as links, and on a phone they open the classic single-item view, not Swipe (see item 4). Proposed: in Account, "More from this book" and "More from this author" for the card being read, staying in the lane until it runs out, then **Show me more poems!** back to the normal feed, the same as `locked=1` links. Needs item 4 first.
4. **Book and author lanes inside Swipe.** Sam chose "Build book lanes in Swipe, show me first" on 24 November; not started. Today these links leave Swipe on a phone and open the classic view, which shows the lane correctly: `book`, `author`, `type`, `catalog`, and `item` combined with any of them. That includes every book-embed tap on buttonpoetry.com and the Rudy-style "poem then the rest of the book" links. Moving them is a change to protected routing (`classicMobileTarget` in `public/mobile-entry.js`); it needs Sam's named OK and the **Checking links before a change** run in `LINK_GUIDE.md`.
5. **Workshop video embed opens a different lane.** `/embed?type=VV&catalog=2025 Vertical Workshop Excerpts` shows workshop clips, but **Explore collection** opens `/app?catalog=Spring 2026&type=VV&locked=1`, because the embed uses the shown clip's own catalog (`deepLink` in `public/embed.html`). On a phone that is the classic view, with Spring 2026 videos rather than the workshop set. Proposed: point it at the Swipe workshop clips lane (`/m?event=Workshop%20Clips`). Visitors would see this change, so it needs Sam's OK.

Live check, 8 December 2026 (phone, signed out):

| Link or embed | Opens on a phone | Result |
| --- | --- | --- |
| `/?item=ID` and the Share link `/app?item=ID` | Swipe | The item, then the normal feed |
| `/m?bookGroup=chapbook-winners&type=QI` | Swipe | Winners lane |
| `/m?catalog=Contest&event=…&type=QI&locked=1&reading=1` | Swipe | Nine winners, then the end message |
| `/m?event=Workshop%20Clips` | Swipe | Workshop clips |
| `?item=…&book=…&locked=1`, `book`, `author`, `type`, `catalog`, contest `book` lanes | Classic view | Right first card and lane; not Swipe |
| Book embed (`/embed?book=…`) | Embed works | Tapping a piece or **Explore collection** opens the classic view, book lane |
| Chapbook winners embed | Embed works | Tap opens Swipe, tapped piece first |
| Short-form contest winners embed | Embed works | Tap opens Swipe winners reading |
| Workshop video embed (`/embed?type=VV&catalog=…`) | Embed works | **Explore collection** opens a different catalog in the classic view (item 5) |

## Author suite — takeover priority (23 November 2026)

Sam made the whole author suite a priority of the Claude takeover: author accounts, public author pages, the author editor, the command center, invites, claims and submissions. Owner: Claude (see `docs/OWNERSHIP.md`). The detailed wish list under "Get author accounts fully usable" and "Build the Author Account Command Center" below still stands; this section is the starting point and the order.

**What exists today.**
- Pages: public profile `author.html` (`/authorProfiles/:slug`), the editor `author-edit.html` (`/my/authorProfile`, `/my/authorProfileEditorData`), the admin command center `author-command-center.html` (`/admin/authorCommandCenter`), and `my-submissions.html` (`/my/submissions/claim`).
- Invites: admin create, regenerate, test and send (`/admin/authorInvites…`); redeem (`/authorInvites/redeem`). Sent through Mandrill (`functions/author-invite-mail.js`). Real sends need Sam's approval.
- Claims: authors claim existing content (`/contentClaims`, `/contentClaims/candidates`); admins review claims (`/admin/contentClaims/:claimId/review`).
- Assets: author downloads and photo upload (`/authorAssets`, `/authorAssetDownload/:imageId`, `/authorAssets/uploadPhoto`).
- Repair notices: after an accepted replacement, admins preview and send the author a notice (`functions/author-repair-notices.js`, live since 18 Oct).
- Specs and records: `AUTHOR_STORYBOARD_SPEC.md`; invitation drafts and the Eric/Madison walkthrough further down this file; on Drive, the Author Onboarding & Mobile Experience Working Record (29 Sep), the draft Author Guide (13 Sep) and the Staff Login & Author Onboarding Test Checklist (28 Aug).

**Known gaps.**
- `/my/authorProfileEditorData` does four full reads, and the signed-in Desktop startup has waited on it. The startup owner owns the wait; this workstream owns making the data call smaller.
- Swipe has author scoping but no author guide or author/staff download and correction controls.
- The editor mixes profile, featured picks and issue review on one surface.
- Invitation and help copy is drafted but not sent beyond the Eric/Madison pilot.

**Order (set by Sam, 23 Nov: get the tool to authors first).** Nothing is sent to any author without Sam's OK in the thread; test sends go only to Sam or a test address Sam names. Working doc: [Author tools: pre-send review](https://claude.ai/artifact/Rf2z7FUMCG7BURoWoiMJDZ).
1. Mail through Mandrill with replies to Sam and support. Done 23 Nov (PR #452): From sam@, Reply-To sam@ and support@, and a repeatable Sam-only test invite.
2. Make the emails clear and useful. A rewrite of the invitation is in the working doc, waiting on Sam's approval and one name for the top vote button (Love or Moved Me). The repair notice stays as is.
3. Make the site and flow simple and clear: a visible message when an invite link fails (wrong email, expired, already used), one button vocabulary on desktop, phone, tour and help page, plain names instead of QI/INT/EXC, and a help page that matches the email.
4. Check what's what for everyone before sending: each author's book, items and account state; Kyle Tran Myhre's account linked to his catalog name; author email addresses for the first group.
5. Send in waves, each with Sam's approval by name: forthcoming and recent authors first (28 authors, 22 never invited), then legacy authors after a content check.
6. Then the deeper work: make the editor data call smaller, split the editor into profile, featured selections and issue review, and add the author guide and controls to Swipe.

**Later test project: author comments.** Let authors see what readers say about their poems and where their poems appear, and help them respond. Roadmap only; run it as a test after the first invite wave.

## Weaver graphics handoff is open without sign-in — security gap (30 November 2026)

Found while fixing the stuck November contest graphic *Us*. Sam asked for this to go on the roadmap; nothing is changed yet. Severity: moderate. Anyone with the Weaver address can read, and change, the graphics queue. No passwords or payment data are exposed.

- **Open without a key or sign-in** (Weaver repo `samvancook/weaver`, `server.mjs`): `GET /graphics-handoff/status`, `GET /graphics-handoff/queue`, `GET /graphics-handoff/<id>`, `GET /api/review/graphics-books`, `GET /api/review/graphics-records`. These show poem text, author names and contest entries before they are announced.
- **Writes open the same way:** `PATCH /graphics-handoff/<id>` (changes a request's handoff, P.I.G. and QC status), `POST /graphics-handoff/<id>/claim` and `POST /graphics-handoff/requests`. Poetry Please already sends its `x-api-key` on that last one, but Weaver does not check it. Only the paths in `ADMIN_MUTATION_PATHS` require a staff Google sign-in.
- **Fix outline:** require the Poetry Please key (already shared with Weaver) or a staff sign-in on every `/graphics-handoff/*` and `/api/review/*` route. First list every caller (P.I.G., Poetry Please, the Weaver page itself) so none of them breaks, then roll it out.

## Poetry dispenser toy mode — idea (23 November 2026)

Sam's idea after seeing the Swipe intros (PR #449, live 23 Nov): a version of the toy where each turn of the crank or drop of the claw hands out a real poem short enough to fit on the slip that unfolds from the capsule.

- **What fits.** The slip today holds about 3 lines of about 28 characters (roughly 20–25 words). It can grow to 5–6 lines before it crowds the machine. Draw from excerpts (EXC) and short quote-image text under that limit, with line breaks kept as the author wrote them.
- **The loop.** Turn → capsule → slip with the poem, its numbered "POEM No." ticket and the author → react (moved me, like, meh, dislike) → turn again. Tapping the slip opens the full card, poem or book.
- **Where it lives.** Its own page (for example `/dispenser`), linked from the about page and the Swipe intro. It is not a replacement for the feed.
- **Demo flow (Sam, 23 Nov).** Capsule 1 dispenses the instructions, capsules 2–4 are short poems you react to, and then the machine hands you the real tool (Swipe). Clickable demo: [Poetry Dispenser Demo](https://claude.ai/artifact/BJySQaVL1vq48GmRCcBKJJ).
- **First step.** Count how many excerpts fit at 3 and at 5 lines, so we know the size of the pool before building.
- Prototype art: [Poetry Dispenser Intros](https://claude.ai/artifact/SbHSc2bM3NYW9RYfSuN4qn). Intro test code: `public/swipe-intro*.js`.

## Public-domain classics in Swipe — plan (3 December 2026)

Sam liked the classics mix on the test link and asked for a plan: start with a small amount live, expand on a drip, rotate out what doesn't do well, and offer deep links for a famous poet or two. Nothing is live yet. Test link (until 10 Dec): [Swipe with classics](https://poetryplease-org--claude-project-thread-n2nyr1-buu2bvim.web.app/posts-swipe?classics=1).

- **What we have (3 Dec).** `imports/dispenser-pool/pool.json` holds 8,141 short public-domain poems by 193 poets: 5,579 from the public-domain-poetry.com collection, 1,560 from 26 Gutenberg books and 1,002 from PoetryDB. 5,930 of them fit one phone screen (5,604 are not dark). The whole collection (33,728 poems, each marked cleared or not) is in the project files under `poem-collections/`. Sources, rights rules and scoring are in `imports/dispenser-pool/README.md`.
- **What's held back.**
  - 14,181 collection poems: the poet lived past 1930, or it's a translation with no known translator, or the poet isn't checked yet.
  - Dickinson, Clare and Owen are taken only from safe early editions, because some of their poems were first printed after 1930.
  - Dropped: 706 with lost characters, 546 fragments and 686 duplicates.
  - Gutenberg books contribute only poems of 16 lines or fewer.
- **Rights check.** US public domain means first published before 1931. Death dates were checked against a source only for the 36 sample poets (`imports/dispenser-pool/classics-sample-2026-11-28.json` on the test branch). Check every new batch's dates before it goes live.
- **Skew.** Herrick (820), Dickinson (366), Wordsworth (341) and Tagore (322) dominate, so rotation caps each poet.
- **Plan.**
  1. **Give classics a home.** Classic poems become real items so votes count (today the test keeps classic votes on the phone). They stay out of Button book and author scores, author pages, outreach and contests. Label: "Classic · Public domain".
  2. **Start tiny.** About 50 live, at most 3 per poet, one card in 10 on Swipe, never two in a row. Desktop follows after Swipe.
  3. **Drip.** About 25 more each week from the best-scoring poems left in the pool, with dates checked per batch.
  4. **Rotate out.** After about 15 votes, a classic whose Love+Like share is below the classics median leaves rotation. Strong ones stay.
  5. **Deep links.** A link that plays only one famous poet's classics (for example Dickinson), for texts and posts.
  6. **Ingest sources one at a time.** Each new free source (more Gutenberg books, the sets from the poetry database survey) goes through the same rights check, cleanup and tests before joining the pool.
- **Open before building.** Sam's OK on the label, the 1-in-10 rate and the rotation rule.

## Typewriter Swipe mode — idea (26 November 2026)

Sam's idea: a whole version of Swipe where you load in and everything is in typewriter fonts, with typewriter-style quote images (QI) shown first. Sam (27 Nov): the typewriter intro should lead into this mode eventually; for now it is fine that it leads into regular Swipe. Roadmap only; not approved for the live site yet.

**Update:** built as typewriter mode (PR #495, live 3 December, started by the typewriter intro) and, from 9 December, a Look (beta) option anyone can pick. See "Swipe loading screen, intros and typewriter" above. The separate `/typewriter` page below was not needed.

- **Entry.** The typewriter intro (PR #489) hands off to typewriter mode instead of regular Swipe. A link of its own (proposed `/typewriter`) also opens it. Regular Swipe at `/m` stays as it is.
- **Look.** Typewriter faces throughout, red ribbon ink for credits, excerpts typed out on arrival, vote buttons as typewriter keys, optional key sound. Mock-up: [Typewriter Swipe preview](https://claude.ai/artifact/7UqnfNyuHvwi3WuHEbWXCm).
- **Typewriter QIs.** No field marks them. A lettering scan of all 7,026 visible QIs (26 Nov) found 510 strong matches (about 5 in 6 right by eye) and 465 possible ones. The list is `typewriter-qi-candidates-2026-11-26.csv` in the project files (folder `typewriter-swipe/`). Before building: review the list, then store a `typewriter` flag on those graphics so the feed can move them up.
- **Care.** `posts-swipe.html` script declarations are startup-protected (AGENTS.md), so build this as its own page that reuses Swipe, not as an edit to the Swipe shell.

## Compact startup ratings — 5 November 2026

The anonymous Desktop welcome response previously returned ratings for all 8,224 content IDs even when the client requested includeRatingsSummary:false. A measured 12-card response was 1,621,904 bytes. Scoping its ratings to the selected cards reduced the equivalent JSON to 8,121 bytes. The bootstrap receiver now applies that scope after ranking when the compact response is requested. Full-summary callers retain their response. Focused tests compare identical selected cards and per-card ratings, including voted and author-excluded content.

Baseline samples on this machine, with real anonymous production requests, measured first readable card at 3151/880 ms cold/warm Desktop and 2225/1313 ms Swipe. These are individual unthrottled observations. The cold Desktop snapshot also recorded a 5.5 MB lead image and a 4 MB background feed download. Next, assess that background request's timing and gather throttled/signed-in measurements before module extraction.

## Startup speed and isolation — planned

1. Measure desktop and Swipe from navigation to the first readable card. Record shell paint, session and role resolution, bootstrap response, and first media or text render separately. Compare cold and warm loads on desktop and throttled mobile, with anonymous and signed-in sessions. Set a budget from the baseline for time to first card, requests and bytes before it.
2. Put startup orchestration behind a small module with a documented contract: route and invite handling, session and role resolution, first feed request, and loading/error recovery. Keep content renderers, scoring, and feature UI behind that contract. Keep the first ranked batch small, defer later pages and secondary tools, and start prefetch only after the first card is usable. Validate access before showing role-restricted content.
3. Browser startup checks are implemented in the existing CI test entry. Real local Chrome exercises Desktop and Swipe, verifies a readable first card, exercises Swipe feed retry, and detects an injected runtime failure. Account and feed responses are synthetic. Next, measure production cold/warm startup before extracting the module. Check that desktop and Swipe reach a readable card, that a failed bootstrap leaves a usable retry, and that protected entry links still route correctly. Extend the existing PR #289 parse checks rather than replacing them. Compare measurements before and after each slice.
4. Make the boundary explicit in repository instructions. Startup module edits, entry shells and routing, bootstrap contracts, and changes that add work before the first card require Sam’s explicit approval. Include the protected paths and behavior in AGENTS.md when the boundary is defined. Plan a check in existing CI to flag changes to those paths and require a recorded approval. Ordinary content and viewer work should use the documented interface. AGENTS.md now records the current protected startup areas. Automated approval enforcement and module extraction remain planned.

## Chapbook winner label audit — 4 November 2026

Read-only production check of the three flagged books using exact labels, observed case variants, and the Aunt Jemima ID prefix. Found nine conflicting records, all EXC. Their exclusion from the winner lane is correct as labelled.

| Stored book | Conflicting excerpt IDs | Next step |
| --- | --- | --- |
| Hated for the Gods | `HFTG-EXC-ROBIN-S-EGG-BLUE` (Adrienne Novy), `HFTG-EXC-TONE` (Selena Rose) | Verify the source poem and edition before changing either book assignment. |
| Sadness Workshop | `SW-EXC-HOLES-IN-THE-MOUNTAIN-1`, `SW-EXC-HOLES-IN-THE-MOUNTAIN-2`, `SW-EXC-HOLES-IN-THE-MOUNTAIN-3` (Kai Carlson-Wee) | [The Missouri Review](https://missourireview.com/article/poetry-feature-kai-carlson-wee/) confirms poem and author. Two records carry `BPP-04156`, with no matching PP FP under that key. Verify the intended edition and the third record's relationship before relabelling. |
| Me, Aunt Jemima and the nailgun | `MAJT-EXC-ASK-A-BLACK-DUDE-CUPSI-2015-1` and `-2` (Gabriel Green), `MAJT-EXC-URSULA-NPS-2014-1` and `-2` (William Nu’utupu Giles) | Verify the performance sources and whether the correct book field should be empty. |

The check found no graphics with conflicting authors under the tested book labels. The Aunt Jemima prefix returned 25 Aziza Barnes excerpts plus four conflicts and zero graphics. Hated For The Gods also has six Sean Patrick Mulroy graphics under a capitalization variant already covered by normalized matching. These findings do not explain missing QI in the winner lane. Poetry Please owns the follow-up once source metadata is confirmed. Production records were read only.

## Contest email enrollment — 4 November 2026

- **Planned:** Make contest entry one form and one submit. The form should clearly ask for permission to receive Button Poetry emails; a successful entry should save that consent and add the entrant to the existing Mailchimp audience, while sending a submission confirmation and contest notices through the established transactional email path. Preserve existing unsubscribes and show staff any enrollment failures for retry.
- **Current state:** Poetry Please stores entrant email but does not add it to Mailchimp or send a submission confirmation. The separate newsletter link is temporary; remove it only when the integrated flow, audience connection, and a controlled end-to-end test are verified. Do not tell entrants they have joined the list before then.

## Closeout — 30 October 2026

- **Chapbook embed live:** [PP #308](https://github.com/samvancook/poetryplease-org/pull/308), production workflow 41059477530 succeeded. Public embed and mobile click-through verified; LINK_GUIDE.md and the shared roadmap contain deep links and copyable iframe HTML. [Count audit](docs/CHAPBOOK_WINNER_QI_COUNTS_2026-10-30.md): 15 winning books, 228 eligible QI records across 12 books; 20 is the rotation-pool cap. Decision deferred: broader rotation or cross-book representation. No new dispatch for the three zero-QI books.
- **Click rendition handoff complete:** [PP #309](https://github.com/samvancook/poetryplease-org/pull/309), production workflow 41060868621 succeeded. Master and verified platform version attached to the same canonical video; repeat registrations create nothing. Entire video data/primary/reviews/links retained. Signed-in version UI verified. [Contract and receipt](docs/VIDEO_RENDITIONS_2026-10-30.md) · [Shared handback](https://drive.google.com/file/d/1jZCIH3kkgI8Qq0Z9azs2l02q_paezeWx/view).
- **Four backlist QIs complete:** created, approved in Weaver, imported once, exact Catalog keys linked, public PNG bodies verified at 1080×1080. [IDs, checks and remaining owners](docs/BACKLIST_PROBE_QI_COMPLETION_2026-10-30.md). Command Center owns unticked calendar placement. No scheduling/publication performed.
- **Necessary P.I.G. queue fix live:** [P.I.G. #1](https://github.com/samvancook/PIG/pull/1), pig-00286-v2p via its existing named script, preserving production settings. Searches now reach the supported second page instead of silently stopping at 500.
- **Follow-up: explicit poem-key propagation.** Owner: Poetry Please intake, coordinating P.I.G./Weaver. Preserve explicit Catalog key through request/completion/QC/PP mapping; do not infer from titles. Four completed new QIs already have verified keys and must not be resent. Existing Politics of Elegy and Mickey Mouse Gas Mask FPs remain unchanged/unkeyed pending source comparison. Weaver owns missing nextCursor metadata on full queue pages.

## Chapbook winner review lane — 29 October 2026

Implemented book-level contest result/year attributes for 15 confirmed winning chapbooks (2012–2025; 2016 has two winners). Three published 2024 runners-up retain accurate metadata but are excluded from the winner lane. Sources and scope: [implementation receipt](docs/CHAPBOOK_WINNER_REVIEW_2026-10-29.md).

- Team desktop: Content, Book group, Book and Contest year; secondary settings are under **More filters**. The winner shortcut starts with FP. Copy review link shares the current lane without invitation tokens or a selected item.
- The same book attribute works for existing QI, INT, EXC and FPI. Existing ranking, account vote history and voted-item exclusions are retained. Shared lane links work in primary Swipe without general mobile filter controls.
- Follow-up owner: Poetry Please. Audit legacy book/author label conflicts in Hated for the Gods, Sadness Workshop and Me, Aunt Jemima and the nailgun before correcting those assets. They are excluded when the author/book pair does not match; no identities, content or votes were changed for this release.
- Reviewer emails/assignment notifications are not sent by this feature. Distribute the review link to the selected reviewers when ready.

## Current status and blocker register — 28 October 2026

This section supersedes conflicting status and next-step claims in older entries below. Dated release notes are historical evidence, not current operating instructions. The only approved production route is branch → PR with passing checks → merge → existing `.github/workflows/firebase.yml` on main. Do not use the retired `scripts/deploy-production.sh`, create another workflow, request new scopes, or switch methods after failure.

### Completed releases
- **October 28 Catalog execution:** 45 additional permanent-key assignments, 30 text/title corrections, 43 Future metadata corrections, 65 DBAT mappings and eight reversible non-poem retirements. Counts overlap; all 131 saved votes and 25 flags retained. [Results, holds and private evidence](docs/CATALOG_HANDOFF_EXECUTION_2026-10-28.md).
- **Startup hotfix:** PR #284 removed the classic-script ESM import regression and reset-state UI; desktop and classic mobile opened with no script errors. Startup parser/dependency coverage shipped in PR #289; browser/runtime automation remains next. [Incident and release receipt](https://drive.google.com/file/d/1UThGeQbTaEHr8fCLnNyxLBzodSZxpjHL/view).
- **Spring 2027:** WG has 52 and BBFR 26 imported FPs with permanent keys; 78 created, zero errors, no existing content changed. [Import/readback receipt](https://drive.google.com/file/d/1EmityTk1cHh8Gvf1oWK66ei4kqn_qLwc/view).
- **Catalog full text:** 510 existing FPs across 17 books updated; 135 backed-up votes retained. Cottonmouth's 39 updates are complete; its earlier spacing-only hold is superseded. [Execution and held-record receipt](https://drive.google.com/file/d/1JbrYeqJHcLSvIirjHCA8PLCgWV3h0W6B/view).
- **Contest graphics:** the Contest owning task reports all nine winner graphics and the event-only embed live; the previous 8/1 CONFLUENCE hold is historical. [Current link guide](https://docs.google.com/document/d/1hiY1oB500Ly8FW9RY-m5GF_LVXcEfz0VOPGrMdXyE1I/edit). The proposed admin gallery remains unimplemented and must derive counts from current receipts, never hardcode 8/1.
- **Explorer product links:** owning task reports 107 products and 82 existing short links live, preserving editions. [Live Product links view](https://poetryplease.org/explorer/?view=products). Retain the old lookup until redirect checks and two metadata gaps are resolved.

### Remaining blockers: one accountable owner per item
| Blocker | Owner | Next action and evidence |
| --- | --- | --- |
| Startup regression coverage | Poetry Please | [PR #289](https://github.com/samvancook/poetryplease-org/pull/289) adds four parse/dependency checks using the real desktop, classic-mobile and Swipe HTML modes, included by the existing CI command. Ten tests pass through that entry and 12 routing tests pass; manual live Chrome opened all three paths with content and no console errors. Next: automated browser/runtime startup checks and narrow module isolation. This first slice does not test SDK/network availability or change the workflow/deploy job. [Incident](https://drive.google.com/file/d/1UThGeQbTaEHr8fCLnNyxLBzodSZxpjHL/view). |
| Multi-card staff creation follow-up | P.I.G. coordinating task | Private repair canary is complete per the owning task's final readback: repair `zCuaPxBQ4O2qVE28ZmGL` accepted in PP and resolved in Weaver; only card 2 changed, cards 1/3 and canonical identity retained, syntheticTest still true. [PP targeting fix #287](https://github.com/samvancook/poetryplease-org/pull/287) · [Weaver return fix](https://github.com/samvancook/weaver/commit/defa378). Next: a staff-created real multi-page FPI to test creation/reorder/preview/export; do not rerun the completed synthetic repair. |
| Historical 194-record Catalog exceptions | Poetry Please | October 28: 45 additional verified key assignments and 30 source/title corrections applied; seven reviewed front/back-matter records retired. The two shared-key pairs are now resolved: original Chicago and Once IDs keyed; duplicates retired reversibly, with all eight Once votes retained on their original IDs. Remaining duplicate copies, author conflicts and partial/no-match cases stay held. [Execution and owners](docs/CATALOG_HANDOFF_EXECUTION_2026-10-28.md). |
| Future edition metadata — complete | Poetry Please | Catalog explicitly confirmed original edition. All 43 retain original keys/IDs and now use TF, the original product link and Spring 2018. Fresh preview: zero updates/missing/skipped/errors. [Receipt](docs/CATALOG_HANDOFF_EXECUTION_2026-10-28.md). |
| Admin full-poem JSON identity metadata | Poetry Please | [PR #300](https://github.com/samvancook/poetryplease-org/pull/300) merged/deployed via existing workflow run40817050137.109 function/10 Explorer tests pass; actual deployed reader retains explicit docId, keys/confidence0, source IDs and private marker. Health/anonymous ranked bootstrap pass. Metadata-only signed-in UI reimport of existing Siaara IDs remains blocked by disabled local browser use; no duplicate poems. |
| DBAT composite exception | Catalog | Historical HTTP 409 resolved. PP mapped 65 existing contributor records, restoring poem titles, contributor attribution and poem-only text. Siaara’s two separate poems are now published with explicit approval, exact source text, correct attribution, fresh voting and permanent keys. Combined record archived reversibly; its vote/body retained. BONUS PROMPTS retired reversibly. [Receipt](docs/CATALOG_HANDOFF_EXECUTION_2026-10-28.md). |
| Choir identity canary — complete | Poetry Please | Two keys were applied earlier with all four votes retained; October 28 source/title follow-up is now applied and independently verified. Do not replay historical book-wide plans. [Receipt](docs/CATALOG_HANDOFF_EXECUTION_2026-10-28.md). |
| Catalog book-list/status and consumer revision contract | Catalog | Define supported pagination, book/edition identity, revisions and retirement semantics; Weaver then replaces its wildcard-search workaround. Automatic Catalog → PP intake is not live. [Catalog blocker register](https://docs.google.com/document/d/1Yibvh-YYGQRKpwN8ZidpEtM-QxnHgnq-Ro29QKk6MrQ/edit). |
| Current video attempt reconciliation | Weaver | Kenneth pilot COMPLETE: same canonical/source ID, 11 reviews / 8 links, 1,447,300,329-byte verified durable copy, review-only; live Refresh PP receipt persisted completion on the same attempt. Rachel remains blocked/untouched; reconcile one exact gate before any retry. Earlier received:false/FV-derived lookups were superseded by verified legacy source ancestry. [Completion and remaining owners](docs/handoffs/WEAVER_VIDEO_PILOT_2026-10-29.md). |
| Trees downstream refresh | Poetry Please / Catalog classification | Complete: Catalog PR92 approved/merged and named rollout40819013461 passed. PP imported only Yearning WILF-FP-YEARNING/BPP-02980. Independent readback:87active/87total Trees FPs; all86existing poem documents and16votes unchanged. Final preview:0updates/missing/skipped/errors. Do not replay completed refresh/import. [Completion receipt](docs/TREES_YEARNING_COMPLETION_2026-10-28.md). |
| Large final-video capability / Black Chakra | Weaver, with PP receipt verification | Durable receiver and real Kenneth pilot COMPLETE; PP #303/#304 preserve reviews, links and verified metadata. Weaver #49–#51 retain source identity and refresh final copy receipts. Five MPMU transfers remain held. Reconcile Black Chakra’s own exact saved gate/receipt before a selected retry; no bulk replay or publication. [Verified pilot](docs/handoffs/WEAVER_VIDEO_PILOT_2026-10-29.md). |
| Pink Elephant source exceptions | Catalog | Both PP records are resolved in place. Worcester BPP-00714 retains its ID/Camacho/assets. My dear brother BPP-00653 title/body corrected against final PDF page83; exact source verified, one staff vote unchanged, one content flag resolved, ID/assets retained. Catalog partial_extraction label is a false source hold; classification-only follow-up remains with Catalog. Older manuscript differs and was not adopted. Earlier McKibbens rename proposal is superseded. [Source adjudication and repair](docs/PINK_ELEPHANT_BROTHER_REPAIR_2026-10-28.md). |
| John McPhee two-card QC | Weaver admin QC / PP verification | Both retained assets visually checked; all132 words match BPP-00146. Normal signed-in admin APPROVE and PP forwarding receipt remain pending; local browser use is disabled in this session. No QC decision saved or completed private repair canary rerun. [Receipt](docs/HANDOFF_FOLLOWUP_2026-10-28.md). |
| Old dirty PP checkout | Poetry Please | Preserve and reconcile local changes in `/Users/buttonpublishingone/Desktop/CODEX/Poetry Please/poetry-please`; it reports hundreds of commits behind. Do not reset, delete or deploy it. Canonical checkout: `poetryplease-org-roads112`. Evidence: Oct 27 read-only workspace audit; no preservation/reconciliation receipt exists yet. |
| Explorer retirement checks | Explorer | Verify existing short-link destinations and fill the two missing author/catalog fields before retiring the old lookup. [Live view](https://poetryplease.org/explorer/?view=products); release task: “Build Poetry Please Content Explorer…”. |
| Author invitation/help alignment | Poetry Please | Use the refreshed drafts below, QI/INT first then EXC, with Love / Meh / Like / Dislike. Verify claim/help links and controlled recipient before any authorized Mandrill send; broader sends still require approval. Public help/tour wording is not changed by this documentation edit. |

**Order:** reconcile documentation → startup regression protection → bounded Catalog identity exceptions. Keep the independently resumed P.I.G. canary under its one owner. Catalog's 76-book / 1,101-row spacing file is historical triage, not a current unfinished-work count; Roads, Stunt Water and Keep This To Yourself have later source-backed checks in the Catalog register.


## Active Focus
- **Hardening and module isolation (high priority; planned, 2026-10-27):** normal content-type updates should touch their own adapter/renderer and focused tests, with stable contracts protecting startup/loading, authentication/session/roles, routing/deep links, the shared viewer frame, feed ranking/pagination and vote submission/history.
  - **First slice — protect startup:** test scripts in the mode their real HTML declares (classic versus module), then open desktop, Swipe and preserved classic-mobile/special-link routes in a real browser. The October 27 outage was an ESM-only import added to the classic `app.js`; Node syntax checks and API health did not catch it. [Incident and verified hotfix](https://drive.google.com/file/d/1UThGeQbTaEHr8fCLnNyxLBzodSZxpjHL/view).
  - **Content boundaries:** separate text/excerpt, graphic/card-set and video renderers/adapters behind a small documented interface. Keep import validation, media storage and repair state transitions separate from presentation. Preserve canonical IDs, permanent poem keys, source IDs, votes and review history.
  - **Failure isolation:** optional type modules load after the core can start. A failed module/media request must affect its item, with a clear fallback/error, rather than leave the whole app loading. Do not introduce reset/sign-out controls as an incidental recovery measure.
  - **Explicit scope:** identify and agree any necessary change to protected core behavior before including it in content-type work. Do not silently change script mode, loaders, session state, navigation or approved wording.
  - **Delivery:** stabilize startup first, then extract one renderer/adapter at a time with behavior-parity checks; isolate viewer/feed/voting and backend import/repair responsibilities in subsequent small slices. Keep the existing approved deployment workflow and verify the actual app opens after each release. No broad rewrite is started by this roadmap entry.
  - **Acceptance:** a new content capability can ship without editing the protected core; a deliberately failing type module cannot block startup; anonymous/author/staff paths, existing content, IDs, votes and navigation remain correct. [Shared roadmap](https://docs.google.com/document/d/1J8EwXSR4SqVmeATQDHUjAbvTkrJ7RbzzODftEjk4Pps/edit). The synthetic repair canary has resumed under P.I.G.; see the current blocker register above.
- Double-spaced full poems (2026-12-02, thread "Fix double-spaced full poems"): live Swipe still showed a blank line after every line for 1,597 of the 2,871 full poems readable on public pages. The Oct 20-23 syncs fixed only the books named in those handoffs; 39 books the Catalog corrected on Oct 17 were never handed over, and 18 held books were never re-run. Offline check against the Catalog snapshot: about 1,243 are spacing-only (identical lines), 224 are double-spaced in the Catalog too (source-side, Catalog's call), 111 are prose paragraphs (keep). Blank-line-only fix: `fp-spacing-dry-run` / `fp-spacing-fix` / `undo-fp-spacing-fix` in firebase.yml (functions/fp_spacing_fix_2026_12_02.js); apply needs Sam's OK and the approved planHash in docs/handoffs/fp-spacing-plan-2026-12-02.json.
- Catalog full-text sync (2026-10-23): **510 existing FPs updated across 17 books**, three books already current, 26 books held. All 510 source checks and ten public checks passed; 135 existing votes were unchanged. No new content, asset replacement or review reopening. [Execution, exceptions and safeguards](docs/CATALOG_FULLTEXT_SYNC_2026-10-23.md). Follow-up code uses permanent keys before titles, prevents keyed renames becoming creations, binds scope/review policy into the plan hash, stops ambiguous/missing-record books before writes, and separates Future edition requests with an explicit legacy-identity conflict. Existing IDs and stored titles remain unchanged. 58 focused tests pass. Remaining: map 194 unkeyed held FPs; resolve Catalog DBAT HTTP 409; resolve 43 mislabeled TFLE records (41 keys belong to original edition, none to Limited Edition); review the two missing Choir FPs. The previous 29-book spacing hold is superseded by this 46-book full-text pass. [Shared results](https://drive.google.com/file/d/1JbrYeqJHcLSvIirjHCA8PLCgWV3h0W6B/view) · [Private backups](https://drive.google.com/file/d/1t0TIqhlbZcY9ldh_zoVfJyM0HOKbg9Zg/view).
- Newcomer Swipe showcase (2026-10-22; PRs #267 and #268 deployed): anonymous readers and signed-in users with fewer than eight saved reviewed item IDs receive proven QI (at least three community votes) first, ordered by the existing mobile vote-quality/confidence score, Love count and vote count, without jitter/discovery interleaving; aggregate score alone must not reward exposure when most responses are Meh. Other rated content follows if that pool runs out; voted, flagged, broken and author-excluded content stays excluded. Author ownership queues remain separate. Swipe requests three cards per page and refills near the end without requiring a vote; image requests start only for the active card and its next neighbor. Thirty-two focused tests cover this change, including positive response quality versus accumulated exposure. This reduces payload/image downloading, not the existing cached full-catalog/rating reads. Existing GitHub Actions deployment workflow retained; health and anonymous bootstrap pass. Live checks verified three cards per page, no ID overlap in the next batch, and only the first two graphic sources assigned initially. Final live readback matched the highest-ranked six among 560 eligible rated QI; two three-card batches had no overlap. Observe first-review conversion and bandwidth before changing the eight-review threshold or expanding the optimization.
- Catalog permanent-key update process (historical plan, superseded in part by the October 23 safeguards above): [implementation plan and Catalog handoff](docs/CATALOG_KEY_SYNC_PLAN_2026-10-22.md). Verified gaps: existing planner matches titles before keys; missing-FP detection counts titles; TFLE and TF lookup records both resolve to the base title. Next PP slice: exact-key/edition-scoped dry run with retitles and key-only changes, explicit review policy, no new records, and unchanged public IDs. Catalog must confirm TF/TFLE edition identities and key sets, adjudicate Cottonmouth's 24 non-spacing changes, and report existing revision/retirement delivery capabilities. Durable intake, replay protection and explicit retirement follow a verified canary; no automatic follower is live. This pass changed documentation only; handoff prepared, not sent to another thread.
- Catalog handoffs executed (2026-10-22): **123 verified spacing-only updates across four books**, preserving review state; three-book reconciliation applied to **400 distinct existing records**: 22 FP retitles, 39 source-text updates, 57 reversible retirements, 316 keys, 71 other title corrections, five markup fixes. Combined: 523 intended content changes, zero unexpected paths or deletions; graphic assets retained. Resolved 25 proven flags and one source-only repair; 14 author votes reopened with history retained. Keep design/epigraph/strikethrough notes open. See [execution record](docs/CATALOG_HANDOFF_2026-10-22.md) for held work, undo order and private receipt locations.
  - **Historical hold — superseded by the October 23 full-text pass:** 29 spacing books / 449 requested keys. Initial broad dry runs would update 1,017 FPs rather than only the 572 authorized keys. Cottonmouth also adds body text beyond blank lines; The Future: Limited Edition routes to the wrong book. Do not broaden this batch or choose ambiguous repeated titles.
  - **Human review:** 88 wording/image/unmatched rows remain; no automatic passage rewrite or graphic recreation. Missing FP coverage remains five LABC and 16 TGIT records; no new poems were added.
  - **Next bounded work:** automatic Catalog updates/retirements by key; legacy FP/FPI shared-ID audit; Themes beta UI after targeted file-scope approval (public themes only, filter on desktop, no filters in Swipe). Performance-only keys require verified performer/title matching and manual review of ties.
- Swipe / previous-mobile migration decisions (2026-10-20):
  - **Keep:** `/m` is primary Swipe; `/m-classic` stays an alternate. Black frame, in-frame graphic zoom, logical poem lineation, title/author attribution, book information, share, related canonical FP/video links, ranked unreviewed feed, and fixed **Love / Meh / Like / Dislike** controls remain the current direction. FP stays out of normal discovery but can be read publicly by direct/related link.
  - **Return navigation live (PR #259):** related links now temporarily show their canonical card while retaining the original DOM, loaded queue, ranking seed/cursor and scroll position. X, browser Back, or **Continue browsing** restores that exact feed without refetching. Nested FP/video links retain the first origin. Account changes discard retained content. Modified clicks keep ordinary shareable `/m?item=` navigation. Approved hosting deployment and health/bootstrap passed. Live Chrome at 390×844 verified X and Continue browsing restore all 12 original IDs and the exact 4,220px scroll position, with no console errors or test votes; 41 focused tests passed. Independently opened/deep-linked items have no invented origin; browser Forward after a closed visit reloads its canonical deep link.
  - **High-priority migration decisions:** previous mobile has role-gated graphic download and flag/correction entry points; Swipe Info currently has neither. Decide the smallest author/staff-only controls and reuse existing permissions/endpoints, rather than expose moderation to public viewers. Keep author corrections secondary to graphics/excerpt ranking.
  - **Author guidance:** the previous viewer's collapsible author guide links QI/INT first, then EXC, and asks about future poem review/landing pages. Swipe has author ownership/preview scoping but no equivalent guide. Review whether a brief role-only introduction is enough. The old guide says **Moved Me** while Swipe says **Love**; align help text with the approved labels when that guide is next edited. Do not restore profile editing or poem ranking as primary author tasks.
  - **Deliberately different:** no browsing filters in Swipe. Book/contest locked reading, invite/claim and other specialized query paths continue through the preserved classic route when required; audit those flows before migrating them, rather than silently dropping their scope. Lane counters remain a staff verification decision, not a public/author feature to port automatically.
  - **Continuity and navigation:** investigate anonymous-to-account vote exclusion without copying/deleting vote history by default; review cross-tab prefetched cards, repaired/superseded votes, and visually duplicate assets with different IDs when reproducing repeated content. A Loved-only account history and optional Loved resurfacing remain roadmap-only. Review the shared `/app?item=` share URL's mobile routing, role-aware staff navigation, and phone accessibility/landscape fit before further migration.
  - **Relationship coverage follow-up:** live `CIPO-EXC-SOFT-1` (Chelsea Guevara, Soft) returned no FP/video links, while `GLAN-EXC-WHEN-I-HEARD-OF-YOUR-DEATH-1` resolved its canonical FP and passed the return check. Verify permanent keys/source relationship coverage separately; do not invent a target or assume every excerpt has a video.
  - **Catalog boundary:** upstream owns extraction, stanza/line breaks, and authoritative source corrections. PP owns rendering and applying verified changes to existing IDs after a source handoff. Catalog's assessment is back (draft PR #63): 1,101 candidate rows across 76 books are triage candidates, not confirmed repairs. Do not repeat the completed 46-item PP sync or strip blank lines globally.
- Primary Swipe review controls (2026-10-20): promote the existing black-filled, color-edged review icons from the outline variant to /m. User-approved labels are **Love, Meh, Like, Dislike**; do not replace Meh with Neutral or add words. Stored vote types remain `moved me`, `meh`, `like`, `dislike`. A wording/icon contract test protects this requirement.
- Repeat-content investigation (2026-10-20): current /m Chrome session uses sam@buttonpoetry.com; its 12-card sample has no overlap with that account's 2,448 active voted IDs. Two sample IDs were reviewed under samvancook@gmail.com; Sam confirms normal reviewing is sam@, so this does not resolve the reported same-account repeats. Leave the bug open; do not merge account histories. Preserve exact-ID exclusions and session served-ID deduplication. Existing regression tests cover both. Anonymous-to-signed-in exclusion continuity also needs review; Swipe has no equivalent of desktop's anonymous-vote merge call. Do not change vote history based on that observation alone.
- Account review-history feed (roadmap only, 2026-10-20): add an account-accessible view of previously ranked items, starting with Loved-only as the main/possibly only view. Keep ordinary review feeds focused on unreviewed content. Consider a separate, explicit policy for relevant Loved items to resurface later; do not change resurfacing/ranking rules today.
- Related FP/video return navigation (2026-10-20): Sam requests an X back to the original card or continued scrolling from the linked poem/video. Recommendation: support both, preserving the original feed and position, with X as the clear immediate return. Continue should resume the original feed rather than rank FP into it or route to the retired mobile alternate. Implemented in the retained-feed return flow above; production verification is recorded with its release.
- William Evans/SINK formatting sync (2026-10-20, completed): after Sam's explicit approval, the existing catalogFullPoemSync updated 39 **Still Cant Do My Daughters Hair** FPs and the seven verified SINK mismatches. All 46 exact text/key checks passed; IDs and unrelated content fields stayed unchanged, all 9 linked vote records were retained, one eligible author vote reopened, and no flags or repair requests closed. Public readbacks independently matched the corrected source for **Anatomy of Dap (i)** and **Of All the Muscles**. Local backup/plan/receipts/verification: `/tmp/pp-fp-spacing-20261020-{backup,plan,receipts,verification}.json`. No new content identities, emails or broader source writes.
- Wider Catalog formatting assessment (2026-10-20): Sam suspects the spacing issue affects most books and requested a handoff to **Catalog Canon and Roadmap** (thread `01a08c12-6bd0-7f92-a233-7fb20eba8e00`). Assessment returned in Catalog draft PR #63; Catalog owns its source corrections. It must compare live/preferred/repository revisions, authoritative EPUB/manuscript structure, affected books and legitimate layout exceptions, then report verified source defects separately from PP records awaiting source refresh. **SINK / 10 Candles** remains an upstream example with extra blank lines in current Catalog text. Assessment/report only; no Catalog production write or blanket blank-line cleanup authorized. Shared roadmap contains the full evidence and scope.
- Swipe FP fallback styles (2026-10-20): a controlled missing-`scroll.css` check reproduced joined poem lines and an off-screen title. Essential post box sizing and logical-line display now live in `posts.css` too, refreshed through the existing stylesheet synchronizer. At 390×844 without the base stylesheet, the card now measures 844px rather than 1,024px and the title is within the visible frame. This verifies the failure class; it does not prove what failed to load on Sam's phone. No FP text, IDs, metadata, votes, controls or layout redesign.
- SINK exact-text audit (2026-10-20): 56 stored FPs all have titles; 54 contain actual newlines. 49 exactly match current Catalog text. Seven whitespace-only differences were subsequently corrected through the existing Catalog full-poem update route (see the completed 46-item batch above): **At Last**, **Grief Vignettes for Kaiya**, **Jemez Springs, New Mexico**, **Ode to My Strap-On Dildo and Ode for My Love on His Hands and Knees in Front of Me**, **Of All the Muscles**, **Talk // Talk // Talk**, and **Thighs Say**. Do not flatten whitespace to declare these repaired. The source itself still has 44 poems with a blank between every nonempty line under the audit heuristic; review manuscript/EPUB structure before changing that spacing. **Sink** (source classified prose poem) and **It Took My Mother 3 Days to Give Birth to Me** are single paragraphs in both PP and Catalog; do not invent lineation. No source writes during this audit. Also retain follow-up on four sampled SINK EXC links returning no related FP despite existing FPs; verify permanent keys/author normalization before changing relationships.
- Graphic loading recovery (2026-10-20): the shared post renderer keeps the image after a failed load, retries once automatically, then offers **Retry graphic**. Swipe hides zoom controls/instructions until the image is loaded and restores them after recovery. Same source URL and content identity; no catalog, text or vote writes. Covered by 13 focused tests and a Chrome fixture that fails two real image requests before a successful manual retry. The original phone request's failure cause remains unproven; Stretch Marks' public INT asset is valid and loads in Swipe.
- Full-poem formatting audit (2026-10-20): compare current Catalog `served_text` and exact PP FP records without flattening whitespace; distinguish actual missing/extra line breaks, literal escaped separators, and viewer wrapping/line spacing. Preserve stanza intent, IDs and votes. Initial current Roads sample **When You Put a Bench in the Woods by Your House** has identical line/stanza text in Catalog and PP; this is not a full-catalog verdict. Do not blanket-overwrite the known source-coverage exceptions below.
- DBAT anthology context (roadmap only, 2026-10-20): use the card's Info sheet to explain that the book is an anthology and link the associated prompt after verifying its source. Consider including the prompt directly as the lowest-lift extension; a sideways-swipe prompt view is an optional later idea. Keep the implementation small and specific to this one anthology.
- Emory's moderation and source-update issues (2026-10-15):
  - corrected the admin lazy-loader role precedence: staff with both `team` and `contest_admin` must load Flags/Recreation requests, while contest-only users remain excluded. Emory's saved roles confirm this exact combination. Added **Refresh flags and repairs**, retry after failure, and separate loading/error messages for the two subpanels; six role/collapse cases and failed-load retry are covered by regression tests.
  - Weaver repair book/count controls: `loadGraphicsBooks` uses general graphics summaries while repair rows come from `/api/repair-requests` without applying the selected book. Sent the verified code finding to the Weaver chat to compare with production and fix using repair-specific counts/filters or a clearly labeled all-repairs view. Do not use general graphics counts as repair counts. PP currently has 30 requests: 23 in progress, 5 returned, 2 resolved; preserve those request/job IDs.
    - Weaver reports the fix live in PR #18, revision `weaver-00469-kj2` at 100% traffic: **All repairs** replaces misleading book counts; a live load returned all 30 repair rows. No jobs, requests, or catalog metadata changed.
  - historical production verification for PP PR #216 (retired deployment method; use the current workflow above): deployed through `./scripts/deploy-production.sh hosting`; health and anonymous bootstrap passed. Sam's admin session loaded 1,165 flags including system quarantine and opened the existing LABC title/text editor. Emory's exact roles passed the regression test; her fresh browser session remains unobserved. No editorial correction or deletion was submitted during this check.
  - LABC removed/renamed poems: identify the exact cut poems and confirmed new titles against the updated manuscript; apply source corrections in Catalog, preserve the permanent poem identity on renames, retire removed works deliberately, then update existing PP content and prevent removed items from reappearing on import. Do not infer a deletion list. Current PP has 48 full poems; all 48 match current Catalog text after whitespace normalization, so a PP refresh alone cannot supply the editorial update.
    - existing pending flags identify **About living at Baggage Claim** (`6alYwM0lfrsxWauzmr5l`, incorrect title), **How to survive the apocalypse** (`fzGePyKb6BpkZG9Bnpi0`, asks to confirm whether cut), and **the boy remembers he is a dehu(e)manized God?** (`mfcX6tRviRWCy6nBB2UX`, conditional removal only if required strikethrough cannot be preserved). These are not three confirmed deletions. Killmonger's QI rename is already resolved on its existing repair; carry the verified new title through the source/full-poem relationship separately.
  - TGIT appended/floating text: current PP's 23 full poems all match current Catalog text after whitespace normalization. Repair source poem boundaries in Catalog first, then update those same PP IDs. Existing repair requests already identify Communal will from the last dry-born, John McPhee, Lazarus (fragments of persistent joy), Living Autopsy Report: New Orleans, Louisiana, Maybe You Should Write a Poem, Novel Ecosystem, Political Theatre, Out Past the Levee Districts, Records of Bienvenue, Tooth Gaps in the Archives, and Visiting Hours. Keep those requests; do not create duplicates or send plain-text source cleanup blindly through graphic recreation.
  - Roads update reconciliation: 67 PP full-poem records versus 65 current Catalog rows; 55 normalize identically, 9 have text differences, and 3 titles are unmatched. `ROADS-FP-WHEN-ASKED-WHAT-I-AM-THANKFUL-FOR-11-18-2020` appends **8 Beautiful Things (About This Last Year)** beyond the Catalog match. Conversely the Catalog response for **When Asked to Write a Poem on a Photo of a Border Fence** contains only a 65-character epigraph versus PP's 2,102-character normalized text: do not blanket-overwrite. Resolve exact source coverage, renamed/removed titles, and current reconciliation status before resuming the existing full-poem content update path. No stanza-break count difference was found among exact-title matches in this audit; this does not prove the latest manuscript is preferred.
  - Catalog disagreement across Weaver/PP: audit exact `sourceRecordId`/content IDs, book, release catalog, source revision and poem key; distinguish publication catalog from source/event labels, present conflicts, and fix only verified fields in place. PP currently labels the three audited books Fall 2026; Weaver comparison remains pending. The stuck Roads/LABC source updates need an explicit source -> preferred Catalog revision -> PP import receipt -> live item status trail, including the exact blocked step and existing run ID.
  - Comparison tool: https://poetryplease.org/manuscript-reconciliation.html (staff sign-in). Confirm the current run and its supported write actions before treating it as the repair route; the existence of the comparison UI does not establish that a manuscript update was applied.
- Shared Catalog poem keys (bounded rollout, 2026-10-15; PR #210):
  - first pass attached 7,770 keys; second pass (PR #215) added 4,584 and corrected 36 incorrect Both True seed mappings with passage proof. Total: 12,354 of 14,764 excerpts (83.7%). All 4,620 second-pass writes verified with zero non-key changes; 20 Catalog checks and three live PP API checks passed after the existing 15-minute memory-cache window.
  - new excerpt writes look up a unique Catalog book/title key; ambiguous, missing-source or unavailable lookups remain unkeyed for review, and existing matching keys are preserved
  - remaining: 2,410 unkeyed excerpts and 536 prior mappings needing source review. The first pass trusted the seed too much; the seed CLI now requires a matching poem title. Do not guess or change excerpt IDs, text, votes, visibility or ordering timestamps. Second-pass plan, review queue, rollback and verification: https://docs.google.com/document/d/1jY_WUycBYmDQQXzIAtL4ZMo6P4jbOxr6kVj7W-ZFYAs/edit
  - rollback backup: https://drive.google.com/file/d/1msBxfoSfayFdWe6coFqtYpkfMf02Zu62/view ; verification: https://drive.google.com/file/d/1hS_ECUNQA6PqfeuE2Q3I8hgMW4x9rl4l/view
  - undo with `node functions/backfill_excerpt_poem_keys.js --undo /path/to/downloaded-backup.json --apply`; this restores only the key metadata on unchanged mappings and refreshes the existing content feed
- Repair quote-source follow-up (2026-10-15): North Of Omaha request `j2haBi5yCultXa0hx881` and THEY// HE `hZOR8r64CQmEPeybelX0` now carry verified source excerpts; Weaver confirmed their existing jobs each actionable once in P.I.G. Piano `DKJzR2G3UiMYwYUQ1mDl` and GHOST STORY `quwNpxfPPtYR5XaN9Ywx` remain blocked pending authoritative quote selection from their original source rows. Do not infer text from images or poem titles, or create new requests.
- Contest program and judging workflow (live; initial pilot closed):
  - end-to-end process and rationale: [CONTEST-PROCESS.md](CONTEST-PROCESS.md), with current behavior separated from proposed next-contest rules; workspace/action roadmap: [#360](https://github.com/samvancook/poetryplease-org/issues/360)
  - November 18 design discussion: consider binary preliminary/qualification reads, three Yes directly to Finals, two Yes earning up to two fresh shots, one Yes earning one fresh shot, and independent confirmation plus mandatory expansion triggers for no-Yes audits. Proposed only; do not change live judging from these notes.
  - native Poetry Please intake is live with Google and email-link sign-in, My Submissions, required poem title, eligibility/terms checks, and an internal test program
  - three-reviewer Yes / Maybe / No adjudication and Admin totals are live; three synthetic entries reached three saved reviews, and the Admin totals display was repaired
  - a separate Contest Builder role is live for selected staff; the builder supports contest name, opening/closing times, submission enablement, entrant link, and banner upload with a recommended 1600 × 600 image
  - Emory verified that a test contest stayed closed until enabled and closed after its end time; the closed entrant page is intended to retain its banner and contest details
  - next: visually verify an uploaded dummy banner and its crop on the entrant page; collect staff feedback on the builder and reviewer flow
  - launch gate: confirm whether every verified @buttonpoetry.com address should have reviewer access, and verify reviewer/Admin denial with a non-Button contestant account
  - next: confirm the ranked shortlist, admin override, export, and content-featuring path before declaring the Google Form/response-sheet replacement complete; the completed pilot entries are sufficient for the initial review check
- Google Analytics tuning (tracking live since 2026-10-10; plan and audit notes in the project's `ga/` folder):
  - done 2026-10-15: event data retention set to 14 months on all four GA properties; `vote` and `sign_up` marked as key events on poetry-please; custom dimensions `vote_value`, `content_type`, `author` (event scope) and `view`, `user_type` (user scope) registered; `poetry-please.firebaseapp.com` added to unwanted referrals so the Google sign-in redirect no longer shows up as Referral traffic
  - decision pending (buttonpoetry.com - GA4 property): un-mark `first_visit` as a key event; it inflates that property's key-event rate to about 87%, but the property is linked to the "Button Poetry" Google Ads account, so first check Google Ads > Goals > Conversions for an imported GA4 `first_visit` action before un-marking
  - optional follow-on: set Firebase `authDomain` to `poetryplease.org` so sign-in redirects stay on the site, after adding `https://poetryplease.org/__/auth/handler` to the Google OAuth client's authorized redirect URIs; deploy only after that URI is in place or Google sign-in breaks
  - skipped, likely for good (Sam, 2026-10-15): neilhilborn.com sends no GA data because the site loads no GA tag (WordPress/WooCommerce; PixelYourSite is configured for Meta only). The Neil Hilborn - GA4 property (stream 5871924228) stays as is; only revisit if the site becomes a priority, by adding the tag through wp-admin
  - next: tag Mailchimp links with `utm_source=mailchimp&utm_medium=email&utm_campaign=…` (see `LINK_GUIDE.md`) and compare votes per session for Email vs Direct
- Shared staff navigation (planned, incremental):
  - replace scattered page-specific links with a consistent, persistent navigation shell across the main app, Admin, Contest Builder, Contest Review, and other staff tools
  - show only destinations each signed-in role can use; preserve the current page, selected contest/program, and useful deep links when moving between screens
  - make it clear on desktop and mobile where staff can build a contest, preview its entrant page, inspect submissions, and compare programs; roll it out page by page rather than requiring a one-shot redesign
- Content Explorer (live at https://poetryplease.org/explorer/):
  - staff can search and filter author, book, work, catalog, content type, coverage, relationship confidence, flags, and product-link presence; filters are shareable in the URL
  - canonical product links now flow through the full-poem response; image assets offer Poetry Please, Drive, download, and source actions when available, plus optional ranking sort and visible rank labels
  - next: observe 3–5 staff using Explorer for video-to-book and book-to-video discovery; record confusing controls separately from missing or uncertain source relationships
  - follow-on: use that feedback to prioritize compact results, mobile presentation, platform filtering, grouping, and a lightweight correction-report action; keep matching confidence visible
- Deployment integrity (top priority):
  - automate JavaScript/CSS asset versioning instead of hand-maintained date query strings
  - fail deployment when changed assets retain stale HTML references
  - expose the deployed commit/build revision in the UI and verify it after every production deployment

- Poem-centered Scoreboard:
  - keep four distinct views: Books for collection health, Poems for poem-centered ranking, Content for individual assets/export, and Coverage for production targets
  - preserve the Content table and Google Sheet export for calendar planning
  - show book-level canonical-title FP matching, missing poems, extra/unmatched imports, review coverage, no/low-signal poems, flags, average score, and top poem
  - let Books expand likely exact duplicates, repeated-title variants, and titles absent from the canonical catalog without deleting any item automatically
  - keep every poem score explainable as direct FP votes, author adjustment, connected-content bonus, diagnostic connected vote score, and direct links to contributing items
  - next: resolve extra FP review candidates as duplicate imports, legitimate repeated titles, or catalog classification gaps
  - next: add a poem-level export and a calendar-candidate workflow without hiding the underlying content rows
  - next: decide and document whether a fraction of connected-content vote scores should roll into the source poem score
  - next: add book-level ranking and signal-distribution comparisons once the per-book summaries have been validated
  - next: build a general unmatched-content audit that identifies assets lacking a reliable poem/book connection, explains which matching fields are missing or ambiguous, and offers a review path; prioritize `VV` and `YT` videos first
- Weaver/Firestore integration stability goal set:
  - research and repair missing line breaks in Matt Mason's *Roads* excerpts: on October 13, 2026, nine of his 165 currently disliked EXC records still had no explicit line breaks in Poetry Please, across **North Of Omaha, 2am** (`ROAD-EXC-NORTH-OF-OMAHA-2AM-2`, `-3`), **Ode to the Sehnert's Bieroc Café Apple Planter Sandwich** (base ID, `-5`), and **Line Up For Lightning** (base ID, `-2` through `-5`)
  - trace where the corrected lineation was entered, compare it with the canonical poem text and Weaver source rows, then update those same excerpt records in place; preserve IDs, votes, and review links, and verify each result in Firestore and the live viewer without guessing line-break positions
  - next: add a correct-and-retry workflow for failed ledger records instead of requiring payload reconstruction
  - next: expand reconciliation from resulting content IDs to source-record IDs and metadata/type mismatches
  - next: add a formal preflight/canary gate before bulk imports using a new content type or schema version
  - next: harden idempotency around `sourceSystem + sourceRecordId` across every supported content type and document duplicate-signal precedence
  - next: add import volume, latency, duplicate-rate, snapshot-age, and last-success trend diagnostics
- App polish and reliability
- Safer development and deploy workflow so new features do not destabilize existing app behavior
- Public/general-user onboarding polish, load-time improvements, and non-Google account options
- Mobile-specific UX cleanup
- Feed and scoreboard clarity
- Admin workflow improvements
- Author account framework and implementation
- Import and pipeline reliability into Poetry Please
- Maintain `APP_FUNCTION.md` as the canonical app/storage model reference
- Weaver -> Poetry Please graphics handoff (`QI` first)
- Catalog coverage diagnostics for low/missing marketing support by book
- Ranked texts endpoint for P.I.G. (`EXC` + `FP` first)
- Social performance signals ingestion for Poetry Please content
- Published social asset history ingestion tied back to Poetry Please items
- Catalog-consistent `INT` import workflow for new Drive folders so incoming assets match existing catalog metadata and conventions
- Shared Drive migration for durable Poetry Please handoff docs, imports, exports, and operating notes

## Top Product Priorities
- Complete the native contest replacement: finish Contest Builder banner testing, resolve the reviewer access policy and non-Button denial check, verify the ranked shortlist/export, then prepare the first real contest for launch.
- Validate the live Content Explorer with staff and use their feedback to improve the most common author/book/content discovery paths.
- Smooth the general user experience:
  - make logged-out and anonymous entry feel intentional instead of like a loading state
  - keep first content load fast and predictable
  - improve account creation options beyond Google/Gmail where useful
  - make login, continue-without-login, and account creation visually polished
  - add lightweight load/error timing so stuck sessions are easier to diagnose
- Get author accounts fully usable:
  - make the review queue the author starting point; keep the compact review guide collapsible and connect its QI, INT, EXC, and FP links to the relevant lanes
  - split the current author editor into three clearly explained surfaces: public profile, featured selections, and granular issue review, with links between them and the review queue
  - restrict featured selection to pieces this author voted Moved Me on; if none exist, show an empty state with a review queue link; add an author-scoped vote list to the editor API before changing the UI
  - add author voting for Full Poems in the editor or another author-scoped surface so poem rankings can guide marketing, while keeping Full Poems out of the author review queue and public view
  - restrict granular issue review to pieces this author flagged, voted Meh on, or voted Dislike on; expose those author-scoped states in the API and keep the review list separate from profile editing
  - later add a separate, non-pausing adjustment request for formatting or version changes, with clear status and a deliberate pull action for urgent concerns; for now the editor’s “Send note” uses `contentFlags` and pauses the piece during team review
  - measure author page load and list rendering, then lazy-fetch or paginate each module’s data so opening the profile does not load hundreds of content cards; verify desktop and mobile parity
  - finish author claim/invite flow
  - give authors a simple dashboard of their own content
  - let authors flag or suggest corrections on their own content
  - show author-facing response summaries without exposing raw admin tooling
  - harden admin Author View parity: render the preview through the same permissions and author-scoped data contract as the real account, keep admin-only switching controls outside the simulated author surface, and add regression tests proving admin/team controls never leak into the author view
- Reduce development risk while continuing feature work:
  - use small scoped changes and checkpoint commits before risky edits
  - add a short smoke-test checklist for every deploy
  - add automated checks for logged-out load, logged-in load, filtered queue, scoreboard, and admin
  - avoid mixing data repair, UI work, and unrelated deploys in one pass when possible
  - keep lightweight deploy notes so we know what changed and why
  - retire stale Poetry Please entrypoints such as `buttonpoetry.com/poetryplease` so old builds cannot create false bug reports

## Near-Term Build Order
- Finish Contest Builder testing with Emory’s dummy banner. Use the completed judging pilot as the initial review evidence; resolve the non-Button access gate and shortlist/export behavior before the first real contest.
- Run a short staff Explorer usability pass; prioritize fixes to common search, link, and asset-selection friction shown by that pass.
- Establish a low-friction safety rail before larger product changes:
  - create a one-command smoke test covering public load, logged-in feed API, filtered queue API, scoreboard API, and admin health
  - create a tiny deploy notes template/checklist so each deploy records what changed and what was verified
  - keep this process lightweight enough that it does not add meaningful manual work
- Then improve the public entry experience:
  - polish the first screen and login/anonymous choice
  - document and preserve the Short Form 2026 locked-lane share link: `https://poetryplease.org/app?catalog=Contest&book=Short%20Form%202026&locked=1`, ending with `Show me more poems!`
  - measure first content load timing
  - investigate non-Google account creation path after the entry flow is stable
- Continue the normal-user load-time stability pass:
  - keep the optimized fast path: small startup bootstrap, deferred ratings summary, moderate background hydration, and larger filtered review queues only where needed
  - monitor the remaining cold backend case: a fresh function instance can still take roughly 10 seconds while rebuilding the in-memory content cache from `20k+` Firestore records
  - trial `minInstances: 1` for the Firebase 2nd-gen `api` function so one container stays warm; confirm the reserved-instance estimate during deploy and watch real user timing for a few days
  - decide whether to keep both `minInstances: 1` and the persistent snapshot after measuring the single-instance warm path
- Build out the shared Drive migration:
  - maintain `MIGRATION_MANIFEST.md` as the local and Drive-facing map of what moved, where it lives, and whether Drive or GitHub is canonical
  - keep GitHub canonical for app code, functions, hosting assets, and deployable source
  - use Shared Drive for team-facing handoff files, import/export artifacts, production seed files, operating notes, and workflow documentation
  - migrate the next documentation batch: `SCORING_REFERENCE.md`, `APP_FUNCTION.md`, `LINK_GUIDE.md`, import/export templates, deploy notes, and smoke-test checklists
  - decide whether important Markdown files should remain raw `.md` snapshots or become Google Docs for easier team editing
  - decide how long to preserve older production import/export versions, and whether to add a `Deprecated / Do Not Use` folder
  - split large local workspaces such as `Social Media Dev` into code, source catalog data, exports, and generated media before moving anything bulky
  - avoid bulk-uploading whole repos, `.git`, `node_modules`, caches, generated build output, or unreviewed scratch folders
- Use the existing Poetry Please admin/content-library area as the first-pass Weaver intake surface
- Improve admin/content-library item inspection:
  - add thumbnails where content has an image/thumbnail URL so admins can visually identify records before editing
  - keep an `Open in Poetry Please` item link available for every row with a content id
  - mirror the thumbnail affordance in author mode so authors can recognize image-backed work without opening each item
- Reuse the current JSON-style preview/import flow for Weaver-fed `QI`
- Preserve per-item metadata even when Weaver groups requests upstream
- Resolve and visibly preview `releaseCatalog` during Weaver imports before commit
- Strengthen `bookLink` on handoff so imported assets carry a more complete catalog connection
- Reuse or port the Weaver excerpt/viewer module into Poetry Please so text previews behave consistently across tools
- Replace the separate `Title:` metadata row for text excerpts with a title displayed above or integrated into the poem text itself
- Move Drive service-account-backed folder import automation earlier in the import-assistant roadmap because it should reduce repeated manual recovery/import work long-term
- Move from preview/import to direct ingest once the handoff contract is stable
- Show a clear loading indicator in data-backed admin panels, starting with Flagged Content and its Recreation requests and Flags subpanels. Replace the initial empty-state text only after the request finishes, and distinguish loading, genuinely empty, and failed states.
- Build a durable Poetry Please -> Weaver -> P.I.G. repair loop for deleted or flawed graphics:
  - make Poetry Please Flagged Content the canonical moderation inbox: confirm the problem and choose `Re-approve`, `Correct source/text`, `Delete permanently`, or `Recreate`; show the consequence before confirmation
  - let Weaver own accepted cross-tool repair jobs and their lifecycle, while Poetry Please owns the flag, moderation decision, visibility, and final resolution
  - consolidate flag and recreate status into one future moderation command center instead of requiring staff to reconcile separate Poetry Please and Weaver panels
  - expose `Delete permanently` and `Recreate` as distinct admin actions from both Flags and Content Library
  - make permanent deletion remove the Poetry Please item from active content, preserve a compact deletion audit record, and send no new work downstream
  - make recreation hide the flawed item from review, create a stable repair request linked to the original content id, and send that request to Weaver
  - repair intake is live through Poetry Please PRs #206-#208 and Weaver PR #15: Recreate atomically reuses a flag's existing repair request; a retrying Firestore creation trigger sends its stable ID with the existing key, and Weaver fetches authoritative details and reuses one durable job. Poetry Please saves delivery only after validating a matching, unblocked, error-free receipt. A controlled re-delivery of Plantain request `SS1YeP4kTyNNx3DIrw86` returned the same job `weaver:repair:101ee5d4809632b71d44e7de98c83c21`; independent live readback confirmed one repair record and one actionable P.I.G. queue entry. Observe the next genuine new-request event through automatic delivery; the canary exercised the shared sender and live endpoint, not a newly created Firestore event. P.I.G.'s contract is unchanged.
  - have Weaver track the repair request as a separate lifecycle (`requested`, `accepted`, `in P.I.G.`, `returned`, `reviewed`, `completed`, or `failed`) instead of treating it as a fresh unrelated graphic
  - have P.I.G. receive the original image/source asset, editable metadata, problem note, and available creation history so staff can revise the existing work rather than start blind
  - return the replacement through Weaver into Poetry Please, preserving lineage between the original item, repair request, P.I.G. output, and replacement item
  - after a correction or accepted replacement is active, notify the author with a direct link to review that corrected item and cast a fresh vote; keep the earlier vote as superseded history rather than overwriting it, and use the fresh vote for the current version
  - show administrators a confirmation and status trail for both outcomes, including who acted, when, why, downstream status, and final replacement link
  - after accepting a returned repair, show an immediate success state tied to that request, then refresh the row with its resolved status, corrected title, replacement asset, and reopened author-vote count; avoid a temporary empty or stale panel that makes the result look uncertain
  - prevent deleted items from silently reappearing through later imports unless they belong to an explicit approved recreation request
  - prep first: define canonical cross-tool ids, deletion tombstones, repair-request schema, history fields safe to share with P.I.G., retry/idempotency rules, and service authentication for Poetry Please -> Weaver
  - prep first: inventory which P.I.G. source files and editable generation settings actually survive today; fall back to original image plus notes when an editable source is unavailable
  - begin with one QI canary and an admin-only manual action before extending the workflow to `INT`, `EXC`, `FPI`, or bulk repairs
  - finish the returned-repair acceptance loop:
    - Killmonger request `EXIQB20UoNj1vAWDqrL7` was accepted with the confirmed title `I grew my hair as a promise to the boy`; Poetry Please readback shows the same existing graphic ID, resolved request, and one reopened author vote. Confirm the corrected item is available for the author's fresh vote in the UI.
    - require Weaver to send structured `replacementAssetId` and `replacementAssetLink` fields instead of preserving them only in status notes/history
    - confirm Weaver mirrors Poetry Please `returnReviewStatus: accepted` or `status: resolved` into its repair ledger
    - test rejection end to end, including the required note and resuming the same job without creating another repair request
    - decide and implement the accepted-replacement activation rule: update the original item, create a linked replacement, or require one final admin action
    - resolve the source flag only after the accepted replacement is active, while preserving the complete lineage and moderation history
    - add reconciliation for missing replacement fields, inaccessible replacement assets, and Poetry Please/Weaver status disagreements
  - add an FP-specific decision path based on the pending-flag audit:
    - source exclusions (`not a poem`, epigraph-only, section break, front/back matter) should be removed from the canonical catalog export and tombstoned in Poetry Please so they do not return on the next import
    - repairable FP text (`bad lineation`, joined words, missing/incomplete poem, title typo) should return to the catalog/source layer, then idempotently update the same stable FP id while preserving votes and moderation history
    - visually dependent poems such as erasures/blackout poems should be routed toward an `FPI` asset rather than forced into damaged plain text
    - show source-repair status and the corrected record beside the original flag in Poetry Please
- Expose Poetry Please ranked texts as a P.I.G.-friendly source feed with stable text identity and duplication guard rails
- Wire the durable `FP`/`FPI` path across Poetry Please, Weaver, and P.I.G.:
  - keep `FP` as text-backed full poems from the local poetry catalog export
  - keep `FPI` as image-backed full poem photos/scans/screenshots that may need OCR or manual review
  - accept Weaver `FPI` imports into Poetry Please as graphics-backed review items with preserved book, author, title, catalog, page, Drive/image URL, OCR text, and review status metadata
  - keep `FP` and `FPI` distinct in filters, scoring, and downstream handoffs
  - expose Poetry Please scores for `FP` and `FPI` through an internal P.I.G.-friendly score feed so P.I.G. can isolate highly ranked poems/images for graphics generation
  - deploy and smoke-test `/api/internal/contentScores?type=FP` and `/api/internal/contentScores?type=FPI` with the Poetry Please API key
  - send Weaver the final import contract for `contentType: "FPI"` and confirm its payload shape
  - send P.I.G. the final score-consumer contract and confirm it can rank/select from Poetry Please scores
  - import a tiny FPI canary from Weaver before allowing bulk FPI imports
  - confirm `FPI` appears in Poetry Please image-type filters, scoreboard rows, voting, and score export
  - later decide whether reviewed `FPI` items should convert into canonical `FP`, link to an existing `FP`, or remain separate image evidence
- Add feed dedupe protection so sibling duplicate records do not re-serve after a recent vote
- Add a first-pass social ingest path for post metrics (views, likes, comments, saves, shares) tied to Poetry Please content ids
- Add published-post history so Poetry Please knows what assets have already gone out on social and where
- Take down or redirect the old Poetry Please version at `buttonpoetry.com/poetryplease` to the current app at `https://poetryplease.org/app`, and verify no team-facing docs or bookmarks still point at the stale build
- Follow up on the newly imported `INT` sets:
  - normalize `DBAT` title spelling/cleanup where the source filenames currently say things like `Promt`, `Statment`, `Assult`, and `Curce`
  - decide whether `WTF - INT - hi-05.jpg` and `WTF - INT - hi-06.jpg` should remain distinct variants
- Finish the large `QI` bucket repair cleanup:
  - resolve the remaining unrepaired records with missing source info:
    - `ETSA-QI-TOUCHING-V2`
    - `NABF-QI-ALTERNATE-UNIVERSE-IN-WHICH-I-AM-UNFAZED-BY-THE-MEN-WHO-DO-NOT-LOVE-ME-V4`
    - `NIO-QI-THE-OPPOSITE-OF-UP-V4`
    - `TF-QI-GET-UP-EARLY-GET-TO-THE-DOCK`
  - spot-check repaired `QI` records in the live app and confirm no lingering broken-image examples remain
  - make bucket-backed asset URLs the enforced default for future `QI` and `INT` imports so we do not regress to Drive thumbnails
- Expand Content Health into an audit-ready cleanup workflow:
  - show recent cleanup actions, including ID renames, metadata-only fixes, old ID -> new ID, book/catalog/shortener changes, actor, and timestamp
  - group remaining blockers by reason, such as missing title, duplicate graphic review, missing shortener, suffix exhausted, and unresolved catalog ambiguity
  - add a clear re-preview-after-cleanup state so admins can confirm counts dropped after applying fixes
- Build the next-generation import assistant:
  - centralize book/catalog metadata lookup
  - first pass: resolve filenames/rows against catalog metadata inside admin before import
  - add Drive service account support so the tool can enumerate shared folder contents without depending on an interactive browser session
  - add true folder import automation so a pasted Drive folder link can list candidate assets directly in admin (first pass for `INT`, 30 Nov 2026: **Load INT folder + sheet** pairs a book's photo folder with its INT Photo Request tab, fills catalog metadata and checks size/4:5; the sheet's File Name/Drive Link columns no longer need filling by hand)
  - add Canva folder/subfolder inventory support for Poetry Please imports once the Canva connector is reauthenticated, including image/design separation, original-export needs, metadata preview, and blocked-row review before import
  - infer metadata from Drive folder hierarchy, filenames, EPUB/catalog context, and handle sheets
  - produce a ready-import file plus a follow-up review file instead of relying on one-off manual reshaping
- Surface YouTube social signal data more clearly in admin/content-library views, not only in Feed Signals
- Keep the content library count improvements generalized and trustworthy across all content types
- Make Scoreboard lighter and cheaper after first-pass pagination:
  - separate loaded rows from rendered rows throughout the table UI
  - consider server-side filtering/pagination for large scoreboard queries
  - make summary/progress views avoid loading/rendering the full item table
  - lazy-render expensive cells such as links and long IDs only for visible rows
  - make zero-vote inclusion an intentional heavier mode where useful
- Continue Team Progress as its own admin surface:
  - keep `/team-progress` backed by `/api/admin/teamProgress` instead of client-side full-scoreboard calculations
  - add Google Sheet export after the first-pass CSV export proves useful
  - add richer date presets if staff review cadence needs more than all time, today, 7 days, 30 days, and custom dates
  - add per-user remaining-work drilldown when admins need exact not-yet-reviewed item lists
  - decide whether Button team progress should eventually be visible to team leads or remain admin-only
- Expand full-poem scoring after the first derivative-content point pass:
  - evaluate whether all or some fraction of derivative content scores should roll back into the source `FP`
  - preserve direct `FP` vote score separately enough that we can explain whether a poem is winning because the poem itself works or because its excerpts/images/videos work
  - decide whether score-back should apply equally across `EXC`, `QI`, `INT`, `VV`, and `YT`, or use different weights by content type
- Continue refining the shared `INT`/`FPI` Scoreboard coverage lane:
  - preserve separate per-book `INT` and `FPI` counts while requiring at least 10 combined items
  - treat having both content types as desirable even though either type contributes equally to the shared baseline
  - consider whether future catalogs need a minimum of each type in addition to the combined target
- Finish full-poem import hardening:
  - preserve the catalog-backed `full-poems-all.json` export as the current FP source for P.I.G.
  - preserve `full-poems-all-review-needed.json` as the blocked/problem row review file
  - keep `Flee` excluded from normal poem-backed `FP` imports because it is fiction/chapter-backed
  - prevent repeated FP imports from creating suffixed sibling duplicates
  - add an admin cleanup/report for FP duplicate families if future imports regress
  - keep a short operational note for the July 2026 duplicate cleanup: 526 suffixed FP docs were deleted after the repeated bad import, leaving no suffixed FP docs with matching base IDs
  - add a preflight/import summary for FP JSON imports showing create/update/delete risk before execution
- Build mobile-first full-poem pagination as the successor/companion to auto-scroll:
  - split long `FP` text into stable reading pages that fit the Poetry Please viewing window on phones first, then desktop
  - preserve stanza breaks and avoid orphaning poem titles, single lines, or very short final pages
  - offer an explicit reading-mode toggle between paginated and auto-scroll views
  - remember a user's preferred reading mode without changing the poem's stored text
  - add previous/next page controls, page position, and accessible keyboard/touch navigation
  - test page boundaries across small phones, large phones, and desktop before making pagination the default
- Clarify excerpt presentation across viewers and generated graphics:
  - explore a stylized opening quotation mark at the top of excerpt graphics as an additional visual cue that the text is an excerpt
  - standardize whether excerpts include quotation marks across formats, including how marks interact with the new "Excerpt from" caption and poem punctuation
- Add visible book-disambiguation diagnostics to Scoreboard:
  - show possible duplicate book records caused by punctuation, case, spacing, or subtitle variants such as `The Willies` / `Thewillies`
  - flag subtitle-style splits where one canonical book is being counted as two scoreboard books
  - provide an admin review path before automated cleanup touches ambiguous book/catalog records
- Build a unified Poetry Please filter/menu system:
  - share the same catalog -> book filtering logic across the main app, Scoreboard, Admin, Import Assistant, Author review tools, and future lane-specific surfaces
  - when a catalog is selected, only show books available in that catalog
  - when a book is selected first, keep catalog choices consistent with that book where possible
  - use canonical book/catalog metadata instead of raw content values so subtitle, case, punctuation, and spacing variants do not leak into menus
  - expose reusable helpers for book, catalog, image type, queue mode, author, locked lane, and deep-link filters
  - keep existing deep links compatible with unified filter state, including contest, author, FP, and FPI lanes
  - add fallbacks for legacy URLs and content with missing catalog metadata
- Keep improving user submissions:
  - strengthen Admin review filters, search, and status visibility where staff testing shows friction
  - validate shortlist override and export before retiring the response-sheet workflow
  - later convert approved submissions into regular Poetry Please content when that workflow is ready
- Keep improving author accounts:
  - better admin diagnostics for invites, claims, and linked profiles
  - clearer review of what authored content and submissions are tied to each profile
  - add normal voting/ranking in author mode, or define a clear author-specific up/downrank workflow for content they are reviewing
  - make the author ranking workflow explicit in the UI so authors know whether they are judging quality, fit, priority, feature-worthiness, or correction needs
- Build the Author Account Command Center:
  - create an Admin dashboard for author onboarding, claimed accounts, associated work, feedback, and public profile readiness
  - show author profile statuses: `not invited`, `invited`, `claimed`, `profile incomplete`, `ready for review`, and `published`
  - add a per-author detail panel with invite status, claimed user, email mismatch warnings, associated content count, featured picks, unresolved author notes, and public/private state
  - interim: open author invitations in browser-based Gmail with recipient, subject, message, expiration note, and secure link prefilled; keep the link copied as a fallback
  - later: send author invites directly from Poetry Please through an approved transactional provider, including email entry, reusable templates, delivery status, resend, copy-link fallback, expiration, and claimed-state visibility
  - consolidate author feedback workflow: `not mine`, `typo`, `wrong book`, `don't feature`, and `missing work`, grouped by author with resolve buttons
  - add content association cleanup controls showing whether content is tied by author name, claimed ids, or manual association, with remove/add association actions
  - add a public profile readiness checklist covering bio, social links, featured work or fallback, profile published state, and review queue link readiness
- Clean up remaining ambiguous YouTube-derived book-title oddities:
  - investigate author-only labels where the author has multiple possible books, including `Ebonystewart`, `Neilhilborn`, `Rachelwiley`, and `Sierrademulder`
  - use item-level YouTube titles, authors, source URLs, and catalog metadata before assigning canonical book titles
  - keep these out of automated cleanup until the intended book can be confirmed

## Parked For Return
### Rename without "Poetry" (16 December 2026)
Early idea from Sam, not a decision. Sam's words: "i think it is really possible the word Poetry SHOULD NOT be in the title of this project. I think it might want to be called verse, or lyric or something that encapsulates other great kinds of excerpts/short pasages of speeach (passages could bne a cool name)." Sam also asked that name ideas take website address availability into account.
First round (16 Dec): about 60 names checked against live registry lookups for .com/.org/.net/.app, write-up: https://claude.ai/artifact/4E3ccRt88V7uTbyXtZvXoH. Shortlist was Passages Please, Lines Please, Passages (crowded: passages.com/.org/.net/.app taken, passages.app is a live product, "Passages for Readers" iPhone app, Passages Malibu rehab), Read Me Something, Moved Me. Verse and Lyric: good addresses taken. None of the first round landed with Sam ("not my fav"), so this is parked. Nothing was registered, bought or changed. When revisiting: start a fresh round, re-check addresses (availability changes), and add a trademark and social-handle check for finalists.

### Votes cast faster than anyone can read (9 December 2026)
Problem, no fix chosen yet (Sam: "lets roadmap"). Measured 9 Dec 2026 from `system/votes-ledger.json` (server time of each saved vote) and the content snapshot: the gap between a staff reader's consecutive votes is the most time they could have spent on the item (skips save no vote). Some staff vote on 40+ word text faster than 15 words a second (about 900 words a minute) on half or more of those items; one reader cast 709 votes in an hour, 308 under a second apart, including 300 to 540 word poems in 3 to 5 seconds. Those fast votes were about 90% Like and did not track other readers' votes on the same items; the same people's slower votes looked normal. Per-person numbers stay out of this file (project thread "Analyze Natalie's voting behavior").
Options for Sam to choose from (none decided; nothing staff or visitors see changes without Sam's OK):
- Detect only: a "too fast" share per reader on the Staff review page (and in the coverage table), so Sam can see it and talk to people.
- Discount: store how long the item was on screen with each vote (`dwellMs`), and leave votes under a floor (by text length, video length or item type) out of scores and out of "covered" counts for assigned reads. Old votes have no dwell time; the ledger gap could be used for them.
- Prevent: keep the vote buttons disabled for a short, length-based moment after an item appears, or nudge ("Take a second to read it all") after several very fast votes in a row.
- Assignment side: count only votes above the floor toward an assigned read's target, so lists aren't finished by tapping through.
Check before building: how the scoreboard and SCORING.md treat staff votes, and the 3 backlist / 5 for 2026+ coverage rule (Dec 4).

### Duplicate content: leftovers after the 4 December cleanup
Done 4 Dec 2026 with Sam's OK at each step: 1,769 duplicate copies hidden (reviewOnly, nothing deleted), votes moved to the kept copy (each voter keeps their latest vote; older repeats set aside with `supersededAt`), assigned reads pointed at the kept copies. Rule (Sam): keep the copy with a poem key, book, etc.; votes move. Jobs and undo: `hide-duplicates`, `merge-duplicates`, `merge-duplicates-same-image`, `swap-assigned-dupes` in firebase.yml (plans in `docs/handoffs/duplicate-*-2026-12-04.json`).
Parked by Sam (4 Dec), each needs a decision or a look, not a rule:
- 62 sets: the same poem in the DON'T BE AFRAID TO BE BAD anthology (or BPL Charm City) and in the poet's own book, each with its own poem key. Policy call for Sam: keep both as separate items or not.
- 6 sets: one image file linked to two different poem keys (TCAW, unreliable narrator); 8 sets with no poem key whose titles disagree. List: project files `/mnt/project-files/duplicates/remaining-duplicates-merge-dry-run-2026-12-04.csv` (status "held").
- ~190 graphics sharing a Drive file but with different titles: likely mislinked records (like the Nov 17 quote-image audit), not just duplicates.
- 127 images filed as both an interior page (INT) and a quote image (QI).
- ~370 excerpt/full-poem pairs with 97%+ identical text (typos, small edits).
- 759 graphics with no file name or Drive link, so same-file matching can't check them.
Next (Sam chose 4 Dec): prevention in the shared save step (`upsertContentLibraryItem`): refuse to create a new record when a copy with the same Drive file (graphics) or same text (excerpts, full poems) exists; log it to the Duplicate Review ledger; admin "allow duplicate" override.

### Revisit "My assigned reads" with Sam (3 December 2026)
Sam flagged that assigned reads got their own page, `public/my-reads.html` (PR #506, Dec 1), separate from the existing review flow, without Sam being asked about that first. The approved plan said reads would be added to the Staff review priorities page; the separate page was first described in the PR #506 note, before Sam OK'd the merge. Revisit with Sam: whether assigned reads should live inside the existing review flow (staff review page, desktop or Swipe) instead. No change until Sam decides.

### Assign reads: "go past the target" checkbox (3 December 2026)
Sam's idea, parked: a checkbox in the Assign reads panel (staff-review.html) to assign reads beyond the usual maximum of 5 votes per piece. For now the "Until each item has this many votes" pulldown covers it (pick 4 or 5 instead of the 3/5 default). If built: allow fixed targets above 5 in `/readAssignments/preview` and the email wording (`readTargetSentence`), since shares already keep their own target.

### Long Full Poems (`FP`)
Status: Paused intentionally for now.

When we come back to this thread, pick up here:
- Import the canary set:
  - `/Users/buttonpublishingone/Desktop/CODEX/Poetry Please/poetry-please/exports/full-poems-3000-plus-clean-test-15.json`
- Review long-poem behavior in the live app
- Decide whether the cleaned export is poem-like enough for a larger import
- Revisit whether prose-like pieces should be handled differently from poem-like `FP`
- Continue tuning auto-scroll only after the content-shape decision is clearer

Why this is parked:
- We proved the long-`FP` mechanic can work.
- The bigger open question is content classification: poem vs prose-poem vs prose.
- It makes sense to pause until we want to re-open that product decision.

### Swipe on desktop looked full-width (reported 23 November 2026)
Status: Parked by Sam on 23 Nov to revisit with clearer work. No code was changed.

- What Sam saw: Swipe opened in a desktop browser filled the whole screen instead of the usual phone-width column, and the title sat far from the poem, so only one thing was in view at a time.
- Not reproduced: on the live site at 1024 and 1440 wide, signed in and signed out, `/m`, the contest-winners view and the Rudy link (`/m?item=EMAI-FP-NOW-I-ONLY`) all showed the normal 480px column. Today's Swipe merges (#449, #460, #461, #463, #464) don't change the column width; the column held even with `posts-swipe.css` switched off.
- Possible match: on a short full poem such as Rudy's, the poem sits at the top of the card and the title sits down by the vote buttons with a large gap. That layout predates 23 Nov.
- Next time it appears: get the exact page address and a screenshot from Sam before changing anything.
- Side finding: `/m?intro=dispenser` (or `claw`/`none`) is sent to classic mobile because `classicMobileTarget` doesn't know the `intro` parameter; `/posts-swipe?intro=…` works.

### Workshop clips to look at again (2 December 2026)
Status: Sam (2 Dec): "I dont need us to remove anything (except maybe a duplicate), I'm fine to table things and roadmap their revisit." The clips below go in with the rest; nothing is hidden. Teaching notes: [review sheet](https://docs.google.com/spreadsheets/d/1MzFbR7v01dVlnVTNqBi_XUY2K6cOzroZNiqC-izi5lQ); data: `imports/workshop-clips.json`. Student consent is settled: students give full permission with a checkbox.

- Left out as a likely duplicate: Spring clip `1rRJQim9zQRdIzA8vO67M-hbbKW3w9zgT` (Edythe Rodriguez, Dec 4 2025, 1-5 min) shows the same moment as live clip `1DXi0zgKqivsA4vBpVbFVvE1p84kQ-uwx`. Confirm and drop it, or add it if it is a different cut.
- Language not bleeped: Phil SaintDenisSanchez, June 4 2026, excerpt 1 (`1lzOxrXFo_-VWLH30g1xA2bQyzOi_Y9N6`).
- Another poet's whole poem played or read (possible rights question):
  - Mickie Kennedy: Andrea Gibson, "The Nutritionist" (`1MMTp1T4E_hcpVkGhIK2MzAuKIQcw92A0`); Jericho Brown, "Duplex" (`16KkiTDcCQCMq3p8Lg8SUm5-msUZCSjjD`)
  - Neil Hilborn: a 2015 slam poem, poet unverified (`110lTIdywobwfhtA2HKncnh7Kx1iIhlI_`)
  - FreeQuency: Martín Espada, "Imagine the Angels of Bread" (`12dizmwEF3Gyw5D5skV9SPgaw5_wRyFYl`)
  - Adrienne Novy: Hanif Abdurraqib essay read at length (`1lhPCXaBtrPm76cHdZsOytJ59CrSsHLOJ`)
  - Edythe Rodriguez: Kai Davis, "My Father Becomes Their Wedding Bouquet" (`1LwEDiIyqvFfATNGsvmkdPuql4dq9Inu3`)
  - Josh Tvrdy: Sasha Debevec-McKenney, "NoFap Found Poem" (`1n2ujN6LbYqxjcJw0-ZfeC6YxoiMIpemD`)
  - Najya Williams: Afaa Michael Weaver, "Rambling" (`1tut0-rX5v_HB6KMltkC4ZcQmzSb9yT8H`)
- Poet names marked "unverified" in the notes came from transcripts and need a listen.
- Class schedule: each instructor's next class is stored once (`systemState/workshopSchedule`) from the 2026 and 2027 Workshop Planning sheets as of 2 Dec 2026, with no per-class links (the sheets have none), so the button opens the workshops page. It needs refreshing as classes are added; automating that from the sheets is still to do.

## Next Good Threads
- Protect Poetry Please production deployment ownership:
  - [ ] make the full smoke test an enforced post-deploy requirement rather than a manual follow-up
  - [ ] move production deployment to a dedicated Poetry Please service account unavailable to unrelated projects and generated workspaces
  - [ ] add a deployment/configuration alert for unexpected runtime, memory, reserved-instance, or public-invoker changes
- Clean up post-import metadata for the new `WTF` and `DBAT` `INT` sets
- Build the author account system
- YouTube library lane (`YT`) import and curation
- Deep-link/share tools
- Full Poems reading polish for shorter and medium-length poems
- Scoreboard and admin diagnostics
- General desktop/mobile presentation cleanup

## Author email copy — draft, not sent

Updated 27 October 2026. These drafts replace the older three-part invitation copy; they do not change the live mail template or authorize a send. Preserve personal invitation and book-specific help resources, and verify their exact URLs and recipient before sending through Mandrill. Do not use Gmail drafts or sends. The September 29 staff walkthrough below is a historical sent-message record, not current author instructions.

### Revised invitation for future authors

**Subject:** Help shape how we share [Book Title]

Hi [First Name],

We'd love your help choosing how we share your work from **[Book Title]**.

The easiest place to start is your graphics: the quote images (QI) and interior photos (INT). Choose **Love**, **Meh**, **Like**, or **Dislike**. Love tells us which pieces you'd most like us to feature and use in more places. Meh means you don't have a strong preference; Like tells us you'd be happy for us to use it. Dislike tells our team you don't want that graphic used.

Then review the excerpts you'd most like us to share when promoting your book. Those choices help guide what we feature and which excerpts we make more graphics from. You don't need to review everything at once.

[Open your personal invitation]([Personal Invitation URL]) and sign in with the same email address that received this message. [Your book's help page]([Verified Book Help URL]) has a short explanation; the guided tour in Poetry Please can help you get started.

If you'd prefer different formatting or we're using an early version of a piece, reply with the title and your notes so we can adjust or recreate it. This is a chance to tell us your preferences, with room for more specific notes when you want to give them.

Would you be interested in reviewing or ranking full poems in the future? We'd like to hear what would be useful to you.

Questions or thoughts? Reply to this email.

Button Poetry

### Follow-up for previously invited authors

**Subject:** Your Poetry Please invitation for [Book Title]

Hi [First Name],

We'd love your thoughts on the graphics and excerpts we share from **[Book Title]**. Start with the quote images (QI) and interior photos (INT), using **Love**, **Meh**, **Like**, or **Dislike** to tell us which you'd most like us to use. Your favorites help guide what we feature; Dislike tells our team you don't want that graphic used.

Then, if you'd like, review the excerpts you'd most like us to share. A few reactions are useful—you don't have to work through everything.

[Open your personal invitation]([Personal Invitation URL]) using the email address that received this message. [Your book's help page]([Verified Book Help URL]) and the in-app tour explain how to get started.

If you'd prefer different formatting or we're using an early version, reply with the title and your notes so we can adjust or recreate it. We'd also like to know whether reviewing or ranking full poems would interest you in the future.

Thank you,
Button Poetry

**Recipient check before preparing a follow-up:** confirm the current invite/claim state and delivery evidence for each person. Use an existing invitation or an explicitly prepared replacement; do not infer that an unclaimed account means the earlier email was delivered. Bring the message, working links and recipient plan back for approval before any broader send.

## Eric and Madison author walkthrough — historical sent record, 2026-09-29

Sent from sam@buttonpoetry.com to Eric Tu and Madison Melby. Gmail message ID: `1a0ee7b2a6a6e1d7`. Both recipients and the desktop/mobile links were verified in Sent.

**To:** Eric Tu <eric61tu@buttonpoetry.com>, Madison Melby <mmelby@buttonpoetry.com>  
**Subject:** Timely: Please test Poetry Please on desktop and mobile today

Hi Eric and Madison,

Could you each do two separate passes through the author experience as if you were Matt Mason reviewing *Roads*: one on a desktop and one on a phone? Please reply to this email with your observations today if you can. We are testing whether the invitation, help page, tour, and app make the author’s choices clear.

We want authors to understand three things: they can tell us which graphics they like, feel neutral about, or do not want used; they can tell us when formatting or an earlier version needs adjustment or recreation; and they can vote up the poems and excerpts they most want us to use to market the book and inspire new graphics. We want the quickest first step to be reviewing QI quote images and INT interior photos.

**Desktop pass:** Read the exact invitation Matt received below. Then open the [Roads author help page](https://buttonpoetry.com/poetryplease/author-help/?book=Roads) and the [Matt Mason / Roads desktop author view](https://poetryplease.org/app?author=Matt%20Mason&book=Roads&locked=1&authorPreview=1). Use **Replay tour** if the guided tour does not appear. Explore the review guide, voting, and links to other sections.

**Mobile pass:** On a phone, read the same invitation and help page, then open the [Matt Mason / Roads mobile author view](https://poetryplease.org/m?author=Matt%20Mason&book=Roads&locked=1&authorPreview=1). Use **Replay tour** there too. Please note anything missing or harder to understand compared with desktop.

Please inspect the controls without casting votes, flagging or sending notes, or saving profile changes; these affect live content. If a link or author view is inaccessible, tell me where you got stuck.

Please reply by email under **Invitation**, **Help page**, **Desktop**, and **Mobile**. For each, tell me what you thought you were supposed to do, what was unclear, and the one change that would help most. Please call out where one part contradicts another.

**The exact invitation sent to Matt on September 28** (included here so you do not need access to his mailbox):

> Hi Matt Mason,
>
> This is an automated message from Button Poetry.
>
> We’re beginning to test a brand-new tool called **Poetry Please** with our authors, and we’d love for you to try it. The graphics, photos, and excerpts in the tool are pieces our team has already created or selected. What’s new is that Poetry Please gives us a way to share that work with you and makes it easy for you to tell us what you’d like to see more of, less of, or not at all.
>
> Please begin with your personalized author help page:
>
> **Review your Poetry Please instructions and example:**  
> https://buttonpoetry.com/poetryplease/author-help/?book=Roads
>
> The page includes additional instructions for signing in and using the tool. At the bottom of the page, you’ll find an example of Poetry Please in action.
>
> When you’re ready to enter the tool, go here:
>
> **Open Poetry Please:**  
> https://poetryplease.org/
>
> Please sign in or create an account using the same email address that received this message. Then review the materials connected to **Roads** and reply with your thoughts:
>
> - What you’re excited for us to share
> - What you’d prefer we feature less
> - Anything you think we’ve missed
> - Any errors in the information about you or your book
>
> This message was sent automatically, but you can reply directly to it. Sam will personally respond to your questions. You can also contact our monitored support address at support@buttonpoetry.com.
>
> This link is intended for you, so please don’t forward it.
>
> We’re excited to hear what you think.
>
> Best,  
> Button Poetry Team

Thanks,  
Sam

### Author help page copy proposed; WordPress login required to publish

The live page still has the older graphics-only introduction. Replace its introductory guidance and steps with this author-facing copy when WordPress editor access is available:

**Start with the graphics for your book.** In Poetry Please, select **My content**, then start with **QI Quote Images** and **INT Interior Photos**. These are the quickest pieces to review. Like a graphic you want us to share; use **Moved Me** for a favorite you want in prominent positions and more places; choose **Meh** if you do not care either way; and **Dislike** a graphic you do not want us to run again.

**Tell us what you would adjust.** If you do not like the formatting or we used an early version, reply to your invitation or email support@buttonpoetry.com with the title and your notes. We can adjust or recreate it. If a piece needs to be pulled while we review it, use Flag issue under Info.

**Shape what we make next.** After reviewing graphics, vote for the poems and excerpts you most want used to market your book. Your choices guide what we feature and which new graphics we make. You do not need to review everything at once.

### Short form contest handoff follow-up (2026-10-14)

After the short form contest is fully enacted, verify and complete the assignment route from Poetry Please to P.I.G., then Weaver, then back to Poetry Please. Confirm the return receipt and status are visible on the original contest assignment; preserve its identity across the handoff.

## Quarantined quote images awaiting new artwork — 16 November 2026

Low priority. After the November restore ([PR #386](https://github.com/samvancook/poetryplease-org/pull/386)), these 8 quote-image records stay on the quarantine list in `functions/broken-qi-ids.json`. Sam decided on 16 November to keep them hidden. They are tracked in the [recreate tracker](https://claude.ai/artifact/5not14BqyuknDfgb2AjaRn).

- **No surviving image (5):** `ETSA-QI-CHURCH-GIRLS-FIRST-SINNER-FRIEND`, `ISST-QI-CONTINENT-FROM-THE-LATIN-CONTINERE-MEANING-TO-CONTAIN`, `NABF-QI-THE-RITUAL`, `TOWW-QI-NEW-YEARS-EVE-2015-V2` and `WSH-QI-HOW-TO-DEFINE-YOU`. Each bucket object is still the 342-byte Drive "File not found" stub. The fix is to recreate each one from the quote clue and a sibling template.
- **Shows another poem's image (3):** each record was linked to the wrong file before the restore.
  - `DOMT-QI-ON-THE-LAST-GESTURE-BETWEEN-US-V2` shows "poem from the beach trip".
  - `APP-QI-WISHES-FOR-THE-RICH-AFTER-LUCILLE-CLIFTON-V2` (Steven Willis) shows a Stevie Edwards *Sadness Workshop* quote.
  - `AT-QI-NOTES-APP-EXCERPT-HORMEL-PEPPERONI-GUY-ONE-MAN-BAND-DEPRESSION` shows an *Our Numbered Days* quote.
  - The fix is to attach the correct image.

To finish one, attach the new image with the `reattach-originals` workflow choice from [PR #377](https://github.com/samvancook/poetryplease-org/pull/377), which keeps the record's id and votes. Then take its id off the quarantine list. To drop one instead, retire it with `catalogRetired: true`. In the 40-image sample, about 1 in 20 records was linked to the wrong file. An audit of the remaining quote images for this kind of mismatch would be a separate, optional pass.
