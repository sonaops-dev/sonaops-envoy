# Unified V1 release

## Mail rollout

Drain submitting clients and retain pending keys, receipts and feed cursors. Deploy the API and reader
workers together before switching consumers. Verify discovery, scoped receipt lookup, lightweight observations
and the rate-limit problem response. Verify that the admin backend uses the existing Service connection
for reading sessions and that revoked domain grants prevent access. Remote images default to disabled.
Set `MAIL_READER_REMOTE_IMAGES=true` consistently on web and workers only after evaluating tracking exposure.
Policy changes invalidate reader fingerprints. Resume after checking both feeds and existing unknowns.
Drain old Web and Worker instances before applying migration 020. It drops the Service suppression
permission column and preserves existing suppression rules. Every active Service key can manage that
Service’s recipient and list rules. Review active keys before resuming traffic. Global rules still apply,
and exact email searches expose only Service-owned records. Deploy the matching admin UI and API
together. Old builds referencing the removed column cannot run against the upgraded schema.

This release requires every downstream service to integrate the current V1 contract. The seven
previous V2 diagnostic endpoints are removed. V1 discovery, OpenAPI, resource locations and callbacks
describe one contract. Existing service identities, message IDs, delivery/attempt facts, idempotency
records, encryption keys and retained object ownership remain authoritative.

## Deployment configuration

Before replacing an installation using the previous Compose project name, follow the
[Compose cutover](DEPLOYMENT.md#compose-cutover) to prevent overlapping Workers and port conflicts.

Use the tracked docker-compose.yml directly. All three processes load one .env.production and use
the same DATABASE_URL. Keep the existing file during upgrades. New installations create it from
.env.example. Local development uses .env.local from the same template.

If the server previously kept an ignored docker-compose.yml, move that file outside the checkout
before pulling the commit that begins tracking it. Preserve a copy for comparison, then use the
tracked configuration. Keep backups outside the source checkout so source validation remains useful.

## Database changes

Executed migrations 001 through 008 are unchanged. Run the ordered migrations before starting the
new Web and Worker processes.

| Migration | Change |
| --- | --- |
| 009 | Finish erasing fields on records already marked purged and preserve object deletion intents |
| 010 | Persist submission execution time, preserving the latest pending scheduling intention |
| 011 | Normalize event diagnostics once and reject conflicting historical facts |
| 012 | Fence concurrent Outbox publication and persist recovery scan progress |
| 013 | Identify live Worker execution groups |
| 014 | Register revocable administrator sessions |
| 015 | Fence object deletion and permanently retire object keys |
| 016 | Recheck retired keys to reclaim uploads that finish after an abandoned claim |
| 017 | Separate monotonic claim generation from resettable processing budgets |
| 018 | Add optional terminal Outbox archival preserving full original records |
| 019 | Materialize provider day/month quota usage from existing attempt facts |

Migration 009 completes existing erasure decisions. It does not erase retained messages.
Migration 011 rejects contradictory diagnostic fields for operator investigation.
Existing administrator sessions require a new sign-in. Existing Worker heartbeats cannot satisfy
the new execution-group readiness check until the new Worker starts.

## Coordinated cutover

1. Freeze the current OpenAPI and callback schemas with the downstream owners and finish their integration tests.
2. Verify database and object-store recovery using an isolated copy. Measure populated migration duration.
3. Pause service submissions, retries and configuration mutations. Drain callbacks and in-flight sends,
   then stop old Workers. Keep verified provider ingress durably accepting receipts or use a verified
   durable buffering arrangement during the database maintenance window.
4. Back up the production database and retain the KEK/key ring and storage namespace.
   Run the new migration container using the existing DATABASE_URL.
5. Reconcile every unfinished old callback using [CALLBACK_CUTOVER.md](CALLBACK_CUTOVER.md).
   Use the explicit preview and manifest tool. Preserve original payloads and reconciliation evidence.
   Do not clear queues, rewrite unknown sends as queued, or infer delivery from local API acceptance.
6. Start the new Web and Workers together. Check /api/health, /api/health/delivery and a real test delivery.
   An isolated maintenance Worker can be selected with WORKER_GROUPS when needed.
7. Rebuild downstream state from retained resources and catch up both change streams from recorded
   watermarks. Persist notifications before acknowledging them, deduplicate event IDs, and compare
   delivery revisions. Resynchronizing history must not resend historical mail or replay business effects.
8. Resume traffic and monitor unknown outcomes, overdue work, callback failures and content cleanup.

After new external sends or writes resume, pause affected work and repair forward if a defect appears.
Restoring an old database snapshot and automatically resending work can duplicate accepted mail.

## Operational behavior

Initial acceptance uses a fixed number of database calls for 1, 10 and 50 recipients. Accepted request
receipts commit with business state. Permission, deadline and attachment checks run immediately before
provider submission in a short transaction. Storage and provider I/O do not hold that transaction open.

Automatic retention and service erasure share one content lifecycle implementation. Physical deletion
follows durable deletion intents. Preview also reports bounded change-prefix pruning. Optional
ENVOY_RETENTION_OUTBOX_DAYS archives only aged terminal work after queue-state checks and retains the
complete original row. Unknown work, failed publication and recoverable callback dead letters stay active.

Outbound retry execution time, task claim generation and current permissions are checked against
database state. Unavailable provider reconciliation enters manual review without futile polling or a
new send. See [OPERATIONS.md](OPERATIONS.md) for Worker groups, cleanup and history search.

## Verification record

The implementation was checked with Node 24 and isolated PostgreSQL 14 and 17 instances.
Both full runs passed 108 test files and 654 tests. The pure/unit configuration passed 132 tests.
Architecture boundaries, typed schema, ordered migration checksums, ESLint and TypeScript passed.
The original 001–008 migration bytes were compared against the original Git revision.

The production Docker image built successfully. Its runtime-file check and actual HTTP smoke verified
database readiness, missing Worker coverage, all seven retired V2 routes returning 404, V1 acceptance,
resource location/detail, same-key idempotency and the committed request receipt. Browser checks
covered administrator sign-in, dashboard, inbound history search with persisted URL filters and logout.
Production dependency audit reported no known vulnerabilities at verification time.

No production database, supplier account or downstream service was changed during verification.
Production migration duration, real provider delivery and the coordinated downstream cutover must be
verified against the deployment environment using the procedure above.
