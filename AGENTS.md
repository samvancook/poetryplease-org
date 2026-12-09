# Poetry Please Workspace Rules

## Production Deployment

- Canonical repository: https://github.com/samvancook/poetryplease-org. Land production changes on `main` through a pull request with passing checks. This is a solo-developer repository; an additional person's PR review is not required.
- The existing `.github/workflows/firebase.yml` workflow deploys production from `main` after a merge. Use that established GitHub Actions path; do not invent or switch deployment methods.
- Manual jobs that read or write Firestore or Cloud Storage go in `firebase.yml` as `preview_backfill` options (like `hide-cut-coin-laundry`, `count-fp-links`, `graphic-poem-keys-*`). The Google Cloud identity pool only accepts sign-ins from that workflow; any other workflow file (for example `excerpt-maintenance.yml`) fails with `unauthorized_client ... rejected by the attribute condition` (#511, #515, #518).
- The production Firebase project must be `poetry-please` and the HTTPS function must remain public.
- After every deployment, confirm `/api/healthz` and anonymous `/api/bootstrap` succeed.

## Ownership map

Who runs each part of Poetry Please (modules, scheduled functions, workflows, adjacent systems and manual work), and the order for taking over the rest, is in [docs/OWNERSHIP.md](docs/OWNERSHIP.md). Read it before starting work. When a part changes hands, update its row in the same PR.

## Reading Poetry Please data (read-only, any thread)

Use this before writing any one-off database job or asking Sam to look something up. It needs no PR, no merge and no access to Sam's computer.

- Key: `/mnt/project-files/pp-read/reader-key.json` in the Claude project's shared folder (every thread sees it). Account `pp-data-reader@poetry-please.iam.gserviceaccount.com`, created by Sam on December 2, 2026 with only Cloud Datastore Viewer and Storage Object Viewer. It cannot change anything. Do not use it for writes or swap in a stronger key.
- Tool: `python3 scripts/pp_read.py <command>` (same file at `/mnt/project-files/pp-read/pp_read.py`). Python standard library plus `openssl`; run with no arguments for help. Database `poetrypleasedatabase`, bucket `poetry-please.firebasestorage.app`.
- Cheapest first. The app keeps full copies in Cloud Storage, which cost no Firestore reads:
  - `snapshot content`: every content item (about 30,000, every type, including retired and staff-only). Full poem text is in the `excerpt` field.
  - `snapshot ratings`: vote counts per item id (`likes`, `movedMe`, `meh`, `dislikes`).
  - `full-poems --out file.jsonl`: every full poem (FP) with text, flags and votes.
  - `storage-ls system/` and `storage-cat <path>`: other stored files (votes ledger, scoreboard).
- Firestore, billed per document read: `collections`, `count <collection> --where field==value` (nearly free), `get <collection>/<doc>`, and `query <collection> --where ... --limit N --select a,b`. Keep queries narrow. Never scan a whole large collection (for example `votes`) per question; billing was repaired at great effort (see ROADMAP.md).
- Check (December 2, 2026): 4,502 full poems in `fullPoems`, 4,476 not retired, 1,260 of those with votes, 368 with 3+.
- Writes and repairs still go through a `preview_backfill` option in `.github/workflows/firebase.yml` with Sam's OK.

## Capability Verification

- Treat listed skills as available capabilities, even if their underlying tools are not visible in an initial tool inventory.
- Never declare a capability unavailable based only on `ALL_TOOLS`, tool search, or missing obvious method names.
- When a relevant skill exists, attempt that skill's documented workflow once before reporting a blocker.
- If the user says an approach worked previously, treat that as evidence and reproduce it before proposing alternatives.
- Report the exact attempted action and exact failure. Do not replace evidence with inference.
- Do not switch approaches without explicit approval.

## Workflow

Standard git/GitHub workflow applies: branch, commit, open a pull request, check it, and merge it. The existing GitHub Actions workflow deploys merged `main` to production. Follow the current workspace's tool restrictions when carrying out these steps.

## Protected startup boundary

Sam's explicit approval is required before editing startup orchestration, entry routing, the bootstrap response contract, or work scheduled before the first readable card. Approval must identify the startup work being changed. Ordinary content-type, catalog, repair, and viewer work should use the existing interfaces.

Current protected areas include the startup portions of public/app.js and public/scroll.js, public/mobile-entry.js, the script/bootstrap declarations in public/index.html, public/mobile.html and public/posts-swipe*.html, and server bootstrap contracts. These shared files contain other behavior too. Changes to that unrelated behavior should preserve startup and run the startup checks.

The loader and startup owner owns public/startup-loader.js (Desktop and classic mobile), public/feed-startup.js (Swipe and related feed variants), and changes to the startup interface. Since November 10, 2026 that owner is Claude in the Poetry Please Claude project; the earlier ChatGPT "Poetry Please loader and startup" chat is retired as owner. Coordinate protected startup work through that owner and obtain Sam's explicit approval identifying the change. The ownership handoff, interfaces, verification steps and open issues are in the Drive doc "START HERE — Poetry Please Loader and Startup": https://docs.google.com/document/d/1ox_GEvK057BFb-r9-EoqyJeG3GgALAMkMxICC2r92Bs/edit

Swipe has no loading screen (Sam's decision, 9 December 2026): phones go from public/detect.html (black on phones) to Swipe's black page with only a short "Loading…" line. Do not add a logo splash or other loading screen to the Swipe shells without Sam's approval; tests/browser-startup.test.js checks this. The logo loading screen (#pp-loader with startup-loader.js) belongs to Desktop and classic mobile only.

tests/browser-startup.test.js fingerprints those two modules, public/mobile-entry.js, and the script declarations in public/index.html, public/mobile.html, public/posts-swipe.html and public/posts-swipe-outline.html. Ordinary content and presentation edits can use the existing interfaces. A protected edit fails the baseline check. Update only the affected baseline after Sam explicitly approves the startup change, and include that approval's scope in the PR description. The baseline is a guard against accidental edits; Sam's approval is the ownership policy. Do not update baselines simply to make an unrelated change pass.

Before changing startup, run the existing CI test entry, node --test tests/explorer.test.js. This includes the boundary checks and real local Chrome startup checks with synthetic account and feed responses. It does not measure production network or Firebase SDK availability.
