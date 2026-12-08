# Exact QI status for P.I.G.

Sam authorized this bounded PP implementation on December 8, 2026. Claude remains project owner; this does not transfer startup, feed or adjacent-system ownership.

POST /api/pig/qi-status uses the existing requirePigReadAccess authentication (existing P.I.G. machine key or signed-in team/admin). No new scopes or secrets.

Request: {"candidates":[{"sourceRecordId":"optional-exact-PP-excerpt-ID","author":"Poet","book":"Book or empty string for bookless","title":"Poem","text":"Full excerpt"}]}. 1–50 candidates. textHash may replace text: SHA-256 of UTF-8 text normalized with Unicode NFKC, whitespace collapsed to one ASCII space, and outer whitespace trimmed. Text case and punctuation are preserved. A supplied text/hash mismatch returns 400. A known exact EXC ID can supply missing text when metadata agrees; a poem ID cannot.

Response schemaVersion 1 includes checkedAt, generation, count, rows in request order. Each row contains index, sourceRecordId, textHash, status (confirmed_QI / confirmed_no_QI / unknown), reason and matches. Positive matches expose canonical imageId/contentId, source completion/record ID, text hash, approvalStatus, assetStatus, active/eligible, hosted imageUrl and source driveLink. Metadata equality is only a candidate prefilter, never positive evidence. Full sourceText hash must match and the current graphic must be active, have a usable HTTPS asset reference and have recorded approval or completed Weaver import. Asset status describes stored availability, not a new byte/HTTP verification of the file.

The existing full content snapshot is requested with allowStale:false; only the bounded candidate graphics are then read fresh from Firestore. It does not read rankings, download media, mutate records or add feed/startup work. More than 500 candidate graphics returns 422. Read failures or a generation change during the read return 503 with retryable:true and NO negative results. Legacy metadata-only QI, missing source text, unscoped legacy graphics, inactive exact matches or unrecorded approvals return unknown conservatively. Thus unknown may be common initially; P.I.G. must show it rather than treat it as no graphic.

P.I.G. integration: batch local search/random candidates through this endpoint; suppress only confirmed_QI. Preserve unknown/error visibility, and keep Weaver's lifecycle queue separate. Do not use the capped ranked-text window or author/title/book-only matching as a substitute. No approvals, poem text, votes or folder permissions are changed.

Tests: node --test functions/pig-qi-status.test.js. Nine focused cases cover post-May imported graphics, sibling excerpt distinction, current replacement evidence, unknown legacy/inactive cases, hashes/EXC-ID resolution, failures/generation races, request/read limits, stored document identity and protected route authentication. The existing firebase.yml test command includes this file; no new workflow or deployment method.

Original handoff: https://docs.google.com/document/d/1VbXHGGYgBmr2WvY6pwISig-o4ktcUrme5NbHobcjTWo/edit

Release and live acceptance receipts belong in that shared handoff after the approved workflow succeeds. P.I.G. owns its client wiring.
