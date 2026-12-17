# Contest process: how it works and why

Updated: November 18, 2026  
Status: working process document. Current behavior and future proposals are deliberately separated.  
Owner: contest administrators; product decisions belong to Sam.  
Development roadmap: [Contest workspace #360](https://github.com/samvancook/poetryplease-org/issues/360).

## Purpose

Run a fair, understandable contest that produces a small winners’ circle, usually five to ten pieces, with an optional single grand winner. Staff should be able to explain why a poem advanced, what remains to be read, and what each action changes. Review effort should help find excellent work rather than add reads without a purpose.

This document starts an end-to-end account of intake, judging, decisions, notifications, graphics, publication, and follow-up. It is a working reference, not evidence that every old feature or integration has just been tested. Keep the current process, intended policy, implementation gaps, and proposed changes distinct.

## Vocabulary

- **Prelims:** the first three independent Yes / Maybe / No responses.
- **Semis:** additional selection reads and quality checks after prelims.
- **Finals:** assigned Champion / Possible / Pass reads of qualifying poems.
- **Finalist:** a poem qualified directly by three preliminary Yes votes, explicitly advanced from Semis, or holding an existing finalist assignment.
- **Shortlist:** currently a saved editorial flag. It is not the same as being in the winners’ circle or being unarchived.
- **Selection candidates:** a current UI view whose membership overlaps the shortlist and qualifying finalist votes. Consolidation is on the roadmap.
- **Winners’ circle:** the final celebrated set. A winner is selected from this set.
- **Archive:** remove from active judging while preserving records and votes; Unarchive restores judging availability.
- **Supplemental read:** a separately preserved late preliminary response; it does not rewrite the first-three vote set.
- **Spot check:** a sample used to evaluate an excluded group and the reliability of the review process. It should not silently become a more generous qualification route.

## End-to-end operating flow

| Stage | Staff task and surface | Result and reason |
|---|---|---|
| Build | Contest Builder: title, opening/closing times, rules/description, banner, and public entrant link. Confirm the intended last day and timezone. | A clearly defined contest that staff can preview before opening. |
| Launch | Check the public form, dates, submission enablement, and banner. Verify the actual entrant experience. | Staff know the advertised rules and the form agree. |
| Intake | Entrants submit through the contest landing page and sign in through the supported account flows. | Their work and private entrant/contact information are saved separately from blinded judging. |
| Entrant access | My Submissions lets entrants find their own work. Contest workspace → Entrants provides staff search and CSV. | Submitters can verify receipt; authorized staff can resolve support questions without exposing identities to judges. |
| Close | End the submission window and confirm the form no longer accepts entries. Reconcile the actual contest total. | Fix the field before judging; do not mistake the generic pending submission status for a judgment outcome. |
| Prelims | Assign work and collect three independent Yes / Maybe / No responses per active poem. | A first screening with visible coverage and unfinished work. |
| Semis | Apply the contest’s recorded qualification and audit rules. | Extra reading has a defined purpose and a traceable next step. |
| Finals | Assign the qualifying set for Champion / Possible / Pass reads. | Fresh editorial judgments identify favorites rather than simply accumulating preliminary votes. |
| Decide | Compare poems and notes, narrow an editorial shortlist, choose the circle, then optionally one winner. | A deliberate final decision with clear distinctions between comparison, shortlist, circle, and winner. |
| Notify | Save templates, preview recipients, test where appropriate, and explicitly send outcomes. | Entrants receive the intended message with the right links and sender/reply settings. |
| Produce | Send selected work along the canonical Poetry Please → Weaver → P.I.G. → Weaver → Poetry Please route. | Graphics return to the correct existing contest/content records without creating an alternate pipeline. |
| Publish | Verify each returned graphic, the contest collection/lane, individual links, mobile/swipe, and embeds before sharing. | Every celebrated piece can actually be opened; a production receipt alone is insufficient. |
| Follow up | Share winner/collection links with authors and the audience; connect to future contests and account notification settings. | The contest leads to an ongoing Poetry Please experience rather than a dead-end email. |

## Inviting past submitters (automatic since 14 December 2026)

Sam chose fully automatic invites. When a contest is saved in Contest Builder with entries on and its opening still ahead, Poetry Please schedules three emails to past submitters (`functions/contest-invite-series.js`):

1. Opening invite: 9 AM Central on opening day, or at the opening time if later. Wording from November's opening email.
2. Midpoint reminder: 10 AM Central on the middle day, only for contests of three or more days.
3. Last-day reminder: 10 AM Central on the last day. Wording from November's last-day email. A contest that closes at midnight ends the day before.

- **Who:** everyone who entered an earlier Poetry Please contest and has "Notify me when the next contest opens" on (`contestNotificationPreferences`). Each send works the list out again, so people who already entered this contest are skipped.
- **Wording:** placeholders such as `{{shortName}}`, `{{dateRange}}`, `{{closesOn}}`, `{{closeTime}}` and `{{submitLink}}` are filled in from the live contest when each email goes out. No month is written into the text.
- **Staff control:** Contest Review > Scheduled contest notifications lists the three emails with a preview. Staff can edit, test (sends only to themselves), cancel one, or cancel and restart the whole series. A time a person sets is kept if the dates change later.
- **Date changes:** an extended or shortened deadline moves the unsent emails. Emails that no longer fit are canceled. Turning entries off cancels them. An automatic email whose contest is closed or not accepting entries is skipped at send time.
- **Not automatic:** contests that were already open when saved (December 2026 and earlier) get no series. One-off emails can still be scheduled by hand, at least 12 hours from any other pending email for that contest.

## Links to our other submissions (since 14 December 2026)

Contest Builder > "Links to our other submissions (all contests)" holds the lines every contest's entrants see about Button Poetry's other opportunities (Firestore `systemState/contestPromos`, code `functions/contest-promos.js`, page script `public/contest-promos.js`). Each line has a sentence, optional link words, an https link, an optional "stop showing after" day (Central time) and where it shows: contest emails (invites, reminders, results), the submit page, the thank-you screen, and My Submissions.

- Starting lines (from buttonpoetry.com/submissions and the November results emails): "Check out our other submission opportunities." linking to https://buttonpoetry.com/submissions/, and "Our 2026 Chapbook Contest is open until January 4. Check out our Submittable page for more information" linking to the 2026 Chapbook Contest on Submittable, ending after January 4, 2027.
- Emails pick the lines up at send time and place them before the sign-off. A line whose link or sentence is already in the email is skipped. A send already under way finishes without them.
- Contest builders, Contest Admins and admins can edit the lines. Saving an empty list turns them all off.

Production details must follow the existing canonical Weaver/P.I.G. integration documentation; this document does not replace its contracts or authorize a new route.

## Roles and visibility

Contest Builder is for setup. Contest Admin/Admin manage contest records, assignments, decisions, and messages. Reviewer access is for judging. The exact permission matrix must remain documented alongside implementation; do not assume general Team or Builder access implies every administrative permission.

Judging is intended to hide entrant identity, contact information, and social metrics. Private records and exports belong in the authorized Entrants surface. A future audit-blinding decision must also address whether reviewers can see previous votes or infer the source cohort from a label or email.

## Current judging behavior — November 2026

### Time per poem

Every contest assignment email gives the reader a suggested time range per poem and a total for their list. The low end comes from the measured gaps between votes across the Fall, November and December 2026 contests, set between the typical and the slower readers. The high end is twice the low end. Readers should average somewhere in between (Sam, December 15, 2026). The numbers live in `CONTEST_SECONDS_PER_POEM` in `functions/author-invite-mail.js`.

| Pass | Suggested range per poem | Measured typical / slower quarter |
|---|---|---|
| Prelims (first three reads) | 15 to 30 seconds | 10 s / 17 s |
| Semis additional read (after two Yes votes) | 20 to 40 seconds | 15 s / 21 s |
| Semis spot check (three-No sample) | 15 to 30 seconds | 12 s / 18 s |
| Finals (Champion / Possible / Pass) | 30 to 60 seconds | 16 s / 30 s |
| Finals poem with a written note | 1½ to 3 minutes | 76 s / 103 s |

### Prelims and assignments

Each active poem needs three preliminary responses. Assignments are advisory queues rather than reserved vote slots: an eligible staff reader can fill a slot before an assigned person reaches it. Coverage must distinguish unfinished reads from assignments made unavailable by other completed reads. Late responses may be retained as supplemental reads rather than changing the first-three results. A truly simultaneous vote collision remains a separate roadmap item.

The Prelims assign form takes one or more reviewer emails, comma-separated, in the same format as the Finals reader box: `name@buttonpoetry.com 10` gives that reviewer exactly 10 new reads, and reviewers without a number get the amount in the per-reviewer box. Reviewers are assigned one after another, so each batch skips poems already holding three readers, and each reviewer gets their own queue email. Unassign accepts the same list.

An assignment preview shows the proposed count and reviewer split. Finalist assignments support one to three independent finalist readers per poem, filling the requested total coverage rather than giving every listed person the whole field. Previously participating readers are skipped; the preview identifies insufficient independent-reader coverage. Assignment emails are sent through the existing Mandrill flow with queue links and instructions, and now distinguish newly added reads from remaining work.

### Current qualification rules

- Three preliminary Yes votes qualify directly for Finals. A later extra No or Maybe must not undo that qualification.
- Exactly two preliminary Yes votes enter the full-group 2-Yes check. Eligible extra reads are divided among the listed reviewers.
- Exactly one preliminary Yes with two preliminary Nos enters the full-group 1-Yes, 2-No check (added December 2026 at the user's request): every such poem gets one fresh read, divided among the listed reviewers, using the same Semis outcomes below.
- Three preliminary No votes may enter a distinct random 10% sample per listed reviewer, rounded up. The current sample plans avoid overlap and previously assigned/checked poems.
- In these Semis checks, one new Yes currently makes a poem ready to advance. A Maybe requests another eye; two Maybes call for an editor; a No closes the check.
- Ready-to-advance Semis poems join the saved shortlist when the administrator advances them.
- Other one-Yes (one Yes with Maybes) and mixed no-Yes combinations, including two Nos plus a Maybe, do not have a complete, uniform second-chance process. This is a policy gap, not an implied rejection rule.

The user has explicitly rejected the current one-positive-read rescue policy as the durable design. Keep it documented as current behavior until a replacement is agreed and implemented; do not silently change this contest or reverse its saved decisions.

### Finals and outcome controls

Finalist reviewers choose Champion, Possible, or Pass and may save private notes with the choice. The admin chart exposes reviewer progress, finalist votes, and finalist-only filters. Open / Previous / Next / Back browses the filtered result set without casting votes.

The current 2+ Passes filter can include a pending read or a different third vote, including Champion. The stricter 3 Passes filter requires at least three completed finalist reads, all Pass, with no pending read. The existing three-Pass bulk archive protects winner/circle entries. Stronger action-time Champion protection and possible two-Pass bulk archiving are roadmap work.

Archive, remove from shortlist, remove from compare, and remove from circle are different actions today. Clearing the shortlist flag does not cancel assignments or delete votes, and independent candidate criteria can keep the poem visible. Finalist and Selection candidate panels overlap; their intended relationship and names need resolution.

Selecting/advancing poems and saving outcomes do not themselves send contestant emails. Keep decision actions separate from explicit notification sends.

## What happened in the previous contest

A read-only check of Fall 2026 records on November 18 found 72 poems with two or three preliminary Yes votes received finalist assignments, each with three completed Champion / Possible / Pass reads: 216 total. No one-Yes poems in that contest received finalist reads.

The present Finals source dropdown still exposes legacy groups, including exactly one initial Yes. Its existence does not establish that the option was used. Removing that dropdown in favor of the actual qualifying set is on the roadmap.

## Agreed next-contest qualification route — not implemented

Agreed in the November 18 discussion: routinely run the two-Yes qualification round; open the one-Yes route only if that completed round leaves too few finalists. Keep three independent Yes votes as the qualification line. This supersedes the earlier proposal allowing one initial Yes plus one fresh Yes to qualify.

The working preset is **5% of the original eligible contest field**, rounded up. Other presets such as 10% were discussed, but are not the working default. Snapshot the denominator after intake reconciliation; do not let later archives or finalist eliminations continually reopen qualification.

| Preliminary Yes count (three readers) | Normal opportunity | Route to Finals |
|---|---|---|
| 3 | No qualification reread | Direct qualification. |
| 2 | Routinely offer up to two fresh independent reads | Either Yes supplies the third Yes and qualifies. Stop after success. If the first is No, offer the second; two Nos close the route. |
| 1 | Open a declared batch only if the completed two-Yes round leaves Finals below the preset target | One fresh Yes earns another independent read. Another Yes reaches three total and qualifies. A No closes this route. |
| 0 | Quality-audit sample only | No routine advancement route. A failed audit triggers a defined expansion/reread process, which still needs approval. |

### Round boundaries and the percentage gate

1. Qualify all unanimous-Yes poems.
2. Complete the routine two-Yes round, including earned second opportunities and any already assigned reads.
3. Count the distinct qualifying poems. If the count meets or exceeds the preset, do not open the one-Yes round.
4. If below target, open a declared one-Yes batch using a fair selection rule. Every included poem receives its earned opportunities.
5. Finish the whole opened batch even if it takes the pool over the target. Check again before opening another batch.
6. Once qualification closes, later finalist Passes or archiving do not automatically reopen qualification.

Five percent is an expansion trigger, not a hard finalist cap. Do not stop individual opportunities according to reviewer speed or poem order. Batch selection and batch size still need an explicit product decision; random selection is a candidate, not a silently approved rule.

All poems already have three prelim reads. The fresh qualification reads above are fourth or later reads, not a missing third prelim read. Use independent readers and stop a successful poem’s qualification route rather than accumulating unnecessary votes.

### Historical sizing check

Original fields: Fall 2026 had 926 poems (5% target 47), with five unanimous-Yes and 67 exactly-two-Yes poems. November had 933 poems (target 47), with eight unanimous-Yes and 58 exactly-two-Yes poems before later archiving. November’s existing positive qualification results supplied 36 of those 58, for 44 qualifiers excluding three-No rescues; three further successes among the remaining two-Yes poems would have reached 47. The proposed second-shot votes were not all cast, so neither contest proves whether the one-Yes route would have opened under this exact policy. Fall’s Champion/Possible/Pass reads must not be recoded as hypothetical Yes/No qualification votes.

At a 10% preset, the targets would be 93 and 94; even every two-plus-Yes poem qualifying would leave both contests short, requiring expansion.

### What dropping Maybe resolves

A binary first-stage question should be explicit: “Should this poem receive finalist consideration?” Yes does not mean winner or Champion. Removing Maybe gives four preliminary groups and definite qualification outcomes, rather than an expanding set of Maybe/Maybe/editor branches.

Keep **Possible in Finals** as a separate consideration: it can mean worth retaining, but not a personal Champion. Removing preliminary Maybe does not imply removing finalist Possible.

Decide what to do with existing Maybe records if a policy is ever changed mid-contest. Preferred rollout is the next contest with a versioned rule; never silently recode historical Maybe votes.

### No-Yes audits and confirmation

Under binary prelims, a one-Yes poem already has two Nos and enters qualification only when the target-triggered one-Yes round opens. A zero-Yes poem has three Nos and is sampled to test screening, not to give it a more generous advancement route.

If Maybe remains available, include mixed no-Yes groups too: three No, two No plus Maybe, one No plus two Maybe, and three Maybe. Track strata separately and define how they enter qualification. Do not keep auditing only unanimous Nos while overlooking uncertain exclusions.

The latest direction gives zero-Yes audit samples **no normal path into Finals**. An audit failure should trigger a defined expansion/reread process. Decide its thresholds, scope, and eventual qualification rules explicitly; do not silently retain the earlier one-positive rescue rule or combine prior Yes/Maybe rescue proposals with this route.

Audit reviewers should be independent of previous readers. Consider hiding previous decisions, reviewer names, scores, and cohort labels, with neutral assignment emails. Administrators retain cohort and audit visibility.

A positive audit signal measures screening disagreement; it is not automatically a finalist or evidence that reviewers behaved badly.

### Mandatory expansion triggers

Set thresholds before a contest opens. Record distinct sampled poems, completed sample reads, first positive signals, confirmed rescues, and the initial result stratum. Distinguish first signals from repeated reads of the same poem. If Maybe stays, report it separately from Yes.

When a declared positive-signal threshold is reached, require another fresh non-overlapping sample and independent readers before declaring the excluded field settled. If disagreement persists, escalate to a larger or full reread of the affected stratum and editorial review of the process. Decide actual counts/rates, minimum sample size, expansion steps, and stopping criteria with the user; none are approved yet.

Do not interpret a small clean sample as proof that every promising excluded poem was found. Compare the benefit of more reading against the time it takes.

## Proposed Finals reset and final selection

Once a poem qualifies, judge it afresh on the same Champion / Possible / Pass scale as the other finalists. Do not carry an accumulated prelim score into the primary finalist ranking.

The user wants preliminary support available as a visual tie-breaker. Suggested presentation: keep it collapsed or hidden during independent voting, then show the prelim pattern and qualification route during editorial comparison if needed. Confirm that visibility rule before building it.

Choose the finalist reader count, a shared rubric, and a consistent assignment policy. Surface Champion support clearly, including multiple Champions. Decide whether every finalist needs the same completed coverage before final comparison. A Champion-backed poem should not be swept into a Pass-based bulk archive; explicit action-time protection is on the roadmap.

Build the circle from the comparison, then pick a winner if desired. A chosen winner should remain in the circle. Keep graphics-ready publication metadata distinct from draft judging outcomes.

## Notification, production, and wrap-up checks

- Outcome emails: preview the real recipient set and saved template, verify sender and monitored reply address, test links, and show sent/failed/pending state. Decisions do not imply delivery.
- Rejections: a future template should link to the winners when that collection is ready; avoid a link that is not public yet.
- Winners: collect/verify display names, attribution, Instagram handles, and any production details needed without exposing them to blind judging.
- Graphics: use the existing canonical route and stable IDs. Reconcile every selected poem to its returned graphic and contest lane, not just a grand winner.
- Public experience: verify winner/circle links, downloads where offered, mobile/swipe, embeds, and a route into Poetry Please and the next contest.
- Closeout: reconcile final entrants, read coverage, saved decisions, notifications, graphic/public-link completeness, and unresolved support or delivery items. Retain decision and assignment history.

## Decisions still needed before the next redesign

1. Implement the agreed three-Yes line: routine two-Yes two-shot round, then target-triggered one-Yes batches with earned sequential reads. Set batch selection/size and snapshot the target before the contest.
2. Decide whether to remove Maybe from prelims and qualification reads while retaining finalist Possible.
3. Set audit-failure thresholds and expansion/reread behavior, plus any explicit editor override. Zero-Yes samples have no routine finalist route.
4. Approve no-Yes audit strata, sample sizes, mandatory expansion triggers, and reviewer blinding.
5. Approve Finals coverage and when preliminary tie-break information becomes visible.
6. Resolve shortlist/candidate/finalist/archive states and consolidate overlapping panels.
7. Define action-time Champion protection and two-Pass archive eligibility.
8. Publish a short staff guide from the approved policy, with examples and one status diagram.

## Maintaining this document

For each substantive change, record: policy and rationale; affected contests; current versus proposed status; examples of who qualifies or stops; UI/actions and permissions; assignment/email behavior; verification evidence; and preservation/migration requirements.

Before coding, update the relevant rule here and get the product decision settled. After delivery, move that rule into Current behavior with its date. Preserve historical contest policies rather than silently applying a new rule retroactively.
