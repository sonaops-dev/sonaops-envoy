# Contributing to Sonaops Envoy

[简体中文](docs/zh-CN/contributing.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security policy](SECURITY.md)

For a bug, include a minimal reproduction, the commit or version, and expected and observed behavior.
For changes to the public API, persistence, provider contracts or deployment, discuss the proposal before
starting substantial work. Keep credentials, real mail, customer addresses and webhook payloads out of issues,
fixtures and logs. Report vulnerabilities [privately](SECURITY.md).

## Develop and verify

Follow [local setup](README.md#run-locally) and review the [module boundaries](docs/ARCHITECTURE.md).
Use the Node.js and pnpm versions in [package.json](package.json). For a quick check without PostgreSQL,
run `pnpm test:unit`. To select the provider protocol tests, run `pnpm test:unit tests/providers`.

Before opening a pull request, set `TEST_DATABASE_ADMIN_URL` to a **dedicated test PostgreSQL instance**
where the account may create and drop databases. The default is `postgresql://envoy:envoy@localhost:5432/postgres`.
The test suite creates and drops disposable databases. Never point it at a deployment.

```bash
pnpm architecture:check
pnpm db:check
pnpm i18n:check
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test
pnpm build
```

## Change guidelines

- Keep provider behavior in `src/integrations/providers`. Expose only provider-neutral contracts through the Service API.
- Write comments and schema descriptions in English. Update both message catalogs for UI changes.
  Keep the [English](README.md) and [Chinese](README.zh-CN.md) guides aligned with user-visible behavior.
- For database changes, append a numbered SQL migration and its SHA-256 entry. Preserve applied SQL bytes.
  Update typed definitions and database comments, then run `pnpm db:generate` and `pnpm db:check`.
  Verify clean setup, populated upgrades, repeat execution, drift rejection and transactional rollback.
- Keep shared examples free of secrets and runnable with the documented environment.
  Format only the files you change. Add focused tests and describe operational impact and recovery steps in the PR.

## Console acceptance checks

Use a controlled recipient and a test provider. Verify Bcc-only sends, empty-recipient focus, confirmation
of sender, recipient and attachment counts, cancellation of Service changes with attachments and single submission
on repeated clicks. Check that first-time setup distinguishes provider connection, domain grants, queued mail and delivery.

Check server-side history search separately from filtering loaded rows. Reset cursors on query changes,
retain filters on return from details and show the CSV limit. Check uncertainty warnings, retry eligibility
and the scope, skipped items and result counts of callback replays. Verify secret-copy feedback and keyboard focus
after closing a one-time credential dialog. Preserve non-sensitive input after validation errors.

Review both languages at 375, 768 and 1440 pixels. Check long addresses, empty and failed requests, status text
alongside color, keyboard navigation, Escape and focus restoration. When measuring task completion or timing,
record only operation type, elapsed time and outcome category.
