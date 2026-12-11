# Automatic Weaver caption certificates

Sam authorized this connection on 11 December 2026: automatic and deterministic,
preserve reviews/excerpts, no reimports or inventory/event changes, and clear
review-only only when the checks pass.

Approving an excerpt in Weaver uses the existing excerpt-delivery worker. This
change starts **after** that approved excerpt reaches PP. PP's new Firestore
triggers check again when an excerpt, hosted media asset, verified copy, or
exact-output transcript evidence arrives. Arrival order does not matter. Nothing
in this worker imports a video/excerpt, changes an approval, edits text, or writes
to Weaver or Footage Inventory. No AI, fuzzy matching, or title-only pairing.

The worker requires one current verified library asset, matching actual Storage
size/checksum/generation, and an existing approved, selected canonical excerpt
with the same author/title and video identity. It chooses the earliest qualifying
approval, then excerpt ID, deterministically. It preserves existing certificates,
intentional hides, restrictions and undone releases.

An approval on the exact finished Drive file is sufficient. An approval on a
different file (including another orientation or an earlier cut) needs an exact,
unique match against a trusted transcript of the **finished output**. Missing,
changed, repeated or nonmatching words remain held. Approval is not evidence that
an excerpt survived an edit. No transcript or editorial approval is invented.

## Evidence producer contract

Server-owned `weaverCaptionOutputEvidence/<canonicalVideoId>` contains:
`status: verified`, `verifiedBy`, `verifiedAt`, `canonicalVideoId`, `outputFileId`,
`storageGeneration`, `checksum` (MD5 base64), `byteCount`, `outputSha256`,
`evidenceUrl`, `durationSeconds`, and ordered nonoverlapping
`segments: [{fromMs, toMs, text}]`. `transcriptSha256` is SHA-256 of
`JSON.stringify(segments.map(s => ({fromMs:s.fromMs,toMs:s.toMs,text:s.text})))`
with the explicit field order above (Firestore map order is not stable). The trusted producer must verify that the
transcript comes from the exact media bytes identified by the digest and Storage
generation; simply copying a transcript from another version is not valid.
This worker consumes evidence; it does not generate or assert a transcript.
Do not expose this collection as a client-writable API. Only normal privileged
backend evidence producers may write it. A separate producer is needed when the
finished file has no existing verified transcript or embedded subtitle source.

The resulting certificate passes the **existing** receipt validator. PP's
existing auto-release trigger then reads video, caption and asset in one Firestore
transaction and rechecks Storage metadata before clearing `reviewOnly`. Caption,
approval or asset edits during that transaction cause a retry with current data.
The ordinary authenticated Weaver receipt remains the authoritative return path.

## Audit, retry and undo

`weaverCaptionCertificationStates/<videoId>` records the deterministic hold reason
or certificate audit ID. Repeated held checks with the same outcome do not write.
`weaverCaptionCertificationAudit` retains the exact before/after certificate
fields, source update times and Storage generation. Auto-release appends a separate
visibility audit. Transactions prevent duplicate certificates; existing bindings
are never replaced. No automated undo or reopening occurs.

Undo requires Sam's approval. Restore only the fields named by that audit after
checking the exact current after-state; never restore a whole content document,
reviews, excerpts or inventory. A visibility undo must retain an explicit
`autoReleaseUndoneBy` marker so a future event cannot silently undo the staff hide.

## Kyle canary

Use the existing `firebase.yml` workflow's `kyle-caption-dry-run` (read only) and
`kyle-caption-check` (runs the worker twice) options. The script is pinned to four
existing Action Cam Kyle IDs and checks review arrays, excerpt links, existing PP
excerpt records and every other protected video field after each run. It never
calls an import, approval, closure, or resend endpoint.

Before this build Kyle had 23 pending excerpts and no approved PP captions.
A real held result is expected until an approved excerpt arrives. The horizontal
review files and selected vertical finished files are different: even after
approval they need verified transcript evidence for those exact vertical outputs.
Tests cover both positive certificate/release validation and fail-closed cases;
they do not stand in for a successful live Kyle release.

## Kyle exact-output evidence producer (11 December 2026)

The `kyle-output-transcripts` option in the same `firebase.yml` workflow reads
only the four existing Kyle finished copies. Full downloaded byte count, MD5 and
SHA-256 must match the finished Drive files re-read on 11 December; the PP Storage
copy is pinned to its exact generation. It prefers a single embedded subtitle
track. Otherwise it uses local faster-whisper 1.2.1 / CTranslate2 4.6.0, small.en
model revision `d1d751a5f8271d482d14ca55d9e2deeebbae577f`, CPU int8,
temperature zero, beam size five, seed zero, no excerpt prompt, no previous-text
conditioning and no VAD filter. It does not upload media to a transcription API.

The full transcript, decoder provenance, media probe, source state and field-only
undo instructions are archived privately in the existing PP bucket before a
new server-owned proof is created. Full bytes and archive readback are checked.
Existing proofs are preserved, never overwritten. Only proof/audit records and
private evidence objects may be created; video/review/excerpt records and all
inventory/events remain untouched by this producer. The ordinary caption worker
reacts to the proof when a genuine approved canonical excerpt also exists.

`status: verified` attests exact-media provenance and evidence integrity, not an
editorial guarantee that speech recognition got every word right. The archive
records `editoriallyApproved: false`. Transcripts are not edited to agree with
submitted excerpts; the matching rule remains exact and unique, with no fuzzy
or language-model decision. A nonmatching approved excerpt stays held.

Do not print transcript text or archive it in the source repository/public CI
artifacts. The job logs only IDs, methods, hashes, durations, counts and private
archive references. Rerunning preserves matching existing proofs and does not
reimport anything. Undo requires Sam's approval and must not roll back content.

## Spoken-word comparison correction

Kyle's actual Whistle transcript exposed a punctuation-only blocker: five submitted
excerpt candidates have the identical spoken-word sequence, but the speech decoder
and submitter use different commas, colons, quote marks or sentence punctuation.
The deterministic `exact_spoken_words_v1` fallback ignores case and punctuation;
Unicode apostrophes within contractions normalize to ASCII. All words must match
in order, contiguously, exactly once in the finished-output transcript. No spelling
corrections, substitutions, synonyms, numeric conversion or fuzzy/AI matching.
"Don't" does not match "do not"; "our" does not match "out".

The full original approved caption fingerprint/hash is still required by the
receipt validator, and original transcript/excerpt text is never edited. The
certificate records the matching-rule version, word count and word hashes when
this fallback is used. Existing literal-text certificate shape is retained when
literal matching also succeeds. The raw transcript hash and exact media version
checks remain mandatory. This changes only comparison of spoken words, not an
editorial approval, import, rights decision, identity match or visibility override.
