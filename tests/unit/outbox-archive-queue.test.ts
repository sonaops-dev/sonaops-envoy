import { expect, it, vi } from "vitest";
const getJob = vi.hoisted(() => vi.fn());
vi.mock("@/platform/queues", () => ({ queues: () => ({ delivery: { getJob } }) }));
import { publishedOutboxJobSettled } from "@/platform/outbox/infrastructure/queue-adapter";
it("requires queue completion or expiration before published work can leave the active outbox", async () => {
  getJob.mockResolvedValueOnce(null);
  expect(await publishedOutboxJobSettled("submission.requested", "expired-job")).toBe(true);
  for (const state of ["completed", "active", "waiting", "delayed", "failed", "prioritized", "unknown"]) {
    getJob.mockResolvedValueOnce({ getState: async () => state });
    expect(await publishedOutboxJobSettled("submission.requested", state)).toBe(state === "completed");
  }
});
