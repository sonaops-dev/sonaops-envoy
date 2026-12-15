# Callback V1 cutover

All new events use the shared strict CallbackEvent schema. Outbound notifications contain message, delivery or submission identifiers, plus an attempt identifier when known. Inbound notifications contain serviceId and inboundMessageId. Fetch the current resource through the authenticated V1 API. Read the event history when reconciling historical facts.

The API version is v1 for inbound, outbound, permission and test events. The HMAC signature remains v1 with the original UTF-8 body, timestamp, event ID and the existing 300-second verification window. Repeated delivery preserves the event body and ID.

Finish the following steps during the coordinated maintenance window.

1. Stop business writes and all callback producers. Drain requests to old receivers where possible, then stop old Workers. Preserve provider ingress and durable receipts.
2. Run the preview command against the intended release database. Preview does not change business rows.

   ```sh
   pnpm exec tsx scripts/callback-cutover.ts > callback-cutover-preview.json
   ```

3. Reconcile every inventory row with the service owner. Keep the preview inventory as release evidence. Save only its manifest property to a separate JSON file. Fill every row's resolution with the actual consumer checkpoint or recorded compensation plan. Outbound callbacks that already say v1 must also be reconciled. Their version alone does not identify the new contract.
4. Wait for in-flight callback leases to finish or expire, then export a fresh preview if state changed. Ensure incremental cursors, historical resource reads and retained event history can account for all unresolved business notifications.
5. Apply the reconciled manifest explicitly.

   ```sh
   pnpm exec tsx scripts/callback-cutover.ts --apply callback-cutover-manifest.json --actor release-operator
   ```

The operation verifies the entire unfinished inventory and every record fingerprint inside a transaction. Active requests, missing resolutions and changed records cause rollback. It terminates only the manifest's unfinished notification deliveries. Original payloads remain available under their established retention policy. Every transition records its previous status, event ID, service, fingerprint and reconciliation evidence in the audit log. Reapplying the same completed manifest returns its previous operation result.

Deploy the unified contract producer and new receivers together. Keep service identities, message IDs, idempotency keys and stream positions. Rebuild downstream resource state without triggering historical business side effects, catch up from the recorded watermarks, and then resume callback Workers and submission traffic. No old event transformation is performed at runtime. Invalid stored payloads become dead letters before sending, and require explicit operator reconciliation.
