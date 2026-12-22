<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Database changes

Preserve executed SQL migrations byte for byte. Add the next ordered migration and checksum, update typed schema
and regenerate `db/schema.sql`; `db:generate` must never rewrite executed SQL. Verify empty database setup,
populated upgrades, repeated execution, checksum/catalog drift rejection and rollback in isolated databases.

## Project conventions

Read [the architecture](docs/ARCHITECTURE.md) and the relevant [API contract](docs/API.md).
Use Node.js 24 and the pinned pnpm release. Follow [the contribution checks](CONTRIBUTING.md#develop-and-verify).
Use the checkout selected by the operator for deployments. Never test against a deployment database.

- Keep provider details behind adapters, SQL in repository implementations and transaction boundaries in application services.
  Background jobs must run without Next.js dependencies. Return explicit DTOs, never credential records.
- Enforce Service ownership and current domain authorization before protected reads and external effects.
  Recheck deadlines and authorization after asynchronous work, immediately before transmission.
- Preserve idempotency, event IDs, immutable acceptance facts and the distinction between queued and delivered.
  Reconcile unknown submissions without automatic resends. Keep sensitive text out of logs, previews and diagnostics.
- Verify signed callbacks over the exact raw body. Durably record events before acknowledgement.
  Use independent committed cursors for inbound and outbound changes.
- Keep Web and Worker on the same storage, encryption, attachment and reader policies.
  Follow [operations](docs/OPERATIONS.md), [attachment safety](docs/ATTACHMENT-SAFETY.md) and
  [hosted reading](docs/MAIL_READER.md). Preserve the [diagnostic schemas](docs/contracts/).
