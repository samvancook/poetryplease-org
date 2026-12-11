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
`JSON.stringify(segments)` as stored. The trusted producer must verify that the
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
