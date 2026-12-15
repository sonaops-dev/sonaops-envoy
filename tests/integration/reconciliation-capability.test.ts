import { afterAll, expect, it, vi } from "vitest";
import { acceptMessage, prepareSubmission, markUnknown, reconcileAttempt } from "@/modules/outbound/public";
import { createMessageSchema } from "@/lib/contracts";
import { db, query } from "@/platform/database";
import { providerRegistry } from "@/integrations/providers/registry";

afterAll(async () => { await db().end(); });
it("waits for evidence without futile provider polling when external identity is unavailable", async () => {
  const accepted = await acceptMessage({
    identity: { serviceId: "svc_atlas_auth", serviceName: "Atlas Auth", rateLimitPerMinute: 600 },
    idempotencyKey: crypto.randomUUID(),
    input: createMessageSchema.parse({ from: { email: "sender@mail.atlas.test" }, to: [{ email: "recipient@example.test" }], subject: "test", text: "body" }),
  });
  const submission = (await query("SELECT id FROM submissions WHERE message_id=$1", [accepted.message.id])).rows[0];
  const attempt = await prepareSubmission(submission.id);
  if (!attempt || "reconcileAttemptId" in attempt) throw new Error("Expected initial attempt");
  await markUnknown(attempt.attemptId, "Lost provider response");
  await query("UPDATE submission_attempts SET reconcile_after=clock_timestamp()-interval '1 second' WHERE id=$1", [attempt.attemptId]);
  const lookup = vi.spyOn(providerRegistry("mock").reconciliation!, "reconcile");
  try {
    await reconcileAttempt(attempt.attemptId);
    await reconcileAttempt(attempt.attemptId);
    expect(lookup).not.toHaveBeenCalled();
    const stored = (await query("SELECT status,reconcile_after,reconciliation_count FROM submission_attempts WHERE id=$1", [attempt.attemptId])).rows[0];
    expect(stored).toEqual({ status: "unknown", reconcile_after: null, reconciliation_count: 1 });
    const delivery = (await query("SELECT lifecycle_status,retry_disposition FROM deliveries WHERE message_id=$1", [accepted.message.id])).rows[0];
    expect(delivery).toEqual({ lifecycle_status: "unknown", retry_disposition: { owner: "UNKNOWN", action: "MANUAL_REVIEW", nextAttemptAt: null } });
  } finally { lookup.mockRestore(); }
});
