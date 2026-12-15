import { expect, it } from "vitest";
import { acceptMessage, getRequestDiagnostic } from "@/modules/outbound/public";
import { createMessageSchema } from "@/lib/contracts";
import { recordRequest } from "@/server/request-log";
import { query } from "@/platform/database";

it("commits accepted request outcomes with business state and preserves them after a response failure", async () => {
  const requestId = "req_" + crypto.randomUUID();
  const idempotencyKey = crypto.randomUUID();
  const identity = { serviceId: "svc_atlas_auth", serviceName: "Atlas Auth", rateLimitPerMinute: 600 };
  const input = createMessageSchema.parse({ from: { email: "security@mail.atlas.test" }, to: [{ email: "receipts@example.test" }], subject: "Receipt", text: "Body" });
  const accepted = await acceptMessage({ identity, input, idempotencyKey, requestId });
  expect(await getRequestDiagnostic(requestId, identity.serviceId)).toMatchObject({ statusCode: 202, messageId: accepted.message.id, problem: null });
  await recordRequest({ requestId, method: "POST", path: "/api/v1/messages", statusCode: 503, durationMs: 47, serviceId: identity.serviceId });
  expect(await getRequestDiagnostic(requestId, identity.serviceId)).toMatchObject({ statusCode: 202, messageId: accepted.message.id, durationMs: 47 });
  const replayId = "req_" + crypto.randomUUID();
  const replay = await acceptMessage({ identity, input, idempotencyKey, requestId: replayId });
  expect(replay.duplicate).toBe(true);
  expect(await getRequestDiagnostic(replayId, identity.serviceId)).toMatchObject({ messageId: accepted.message.id, statusCode: 202 });
  // Failure to register the receipt rolls back the entire new acceptance transaction.
  const anotherKey = crypto.randomUUID();
  await expect(acceptMessage({ identity, input, idempotencyKey: anotherKey, requestId })).rejects.toThrow();
  expect((await query("SELECT id FROM messages WHERE service_id=$1 AND idempotency_key=$2", [identity.serviceId, anotherKey])).rowCount).toBe(0);
});
