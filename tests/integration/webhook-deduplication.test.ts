import { expect, it, vi } from "vitest";
import { ingestProviderWebhook } from "@/modules/inbound/public";
import { objectStore } from "@/platform/storage/object-store";
import { query } from "@/platform/database";

it("verifies replay signatures and avoids repeated large receipt uploads", async () => {
  const id = "event_" + crypto.randomUUID();
  const rawBody = Buffer.from(JSON.stringify({ id, type: "delivered", externalMessageId: "external-" + id, padding: "a".repeat(100_000) }));
  const store = objectStore();
  const put = vi.spyOn(store, "put");
  try {
    const request = { rawBody, headers: { authorization: "Bearer test-webhook-token" } };
    const first = await ingestProviderWebhook("mock", "test-endpoint", request);
    if (first.status !== 202) throw new Error("Expected verified receipt");
    expect(put).toHaveBeenCalled();
    const uploads = put.mock.calls.length;
    const repeated = await ingestProviderWebhook("mock", "test-endpoint", request);
    expect(repeated).toMatchObject({ status: 202, duplicate: true, id: first.id });
    expect(put).toHaveBeenCalledTimes(uploads);
    expect(await ingestProviderWebhook("mock", "test-endpoint", { rawBody, headers: { authorization: "Bearer invalid-token" } })).toMatchObject({ status: 401 });
    expect((await query("SELECT count(*)::int AS count FROM raw_provider_events WHERE provider_event_id=$1", [id])).rows[0].count).toBe(1);
  } finally { put.mockRestore(); }
});
