import { describe, expect, it, vi } from "vitest";
import { callbackEvent, callbackEventSchema } from "@/contracts/callbacks";
import { createCallbackService } from "@/modules/callbacks/application/service";
import type { CallbackDependencies, CallbackRepository } from "@/modules/callbacks/application/ports";

const base = { id: "event", apiVersion: "v1" as const, occurredAt: "2026-12-15T08:00:00.000Z" };
describe("one callback contract", () => {
  it("contains only resource references and rejects sender content and alternate versions", () => {
    const event = callbackEvent({ ...base, type: "inbound.received", data: { serviceId: "service", inboundMessageId: "inbound" } });
    expect(callbackEventSchema.safeParse({ ...event, data: { ...event.data, subject: "private" } }).success).toBe(false);
    expect(callbackEventSchema.safeParse({ ...event, apiVersion: "2026-09-01" }).success).toBe(false);
    expect(callbackEventSchema.safeParse({ ...base, type: "email.delivered", scope: "recipient", data: { messageId: "message", submissionId: "submission" } }).success).toBe(false);
  });
  it("quarantines a stored invalid event before any network request", async () => {
    const recordFailure = vi.fn().mockResolvedValue(null), send = vi.fn();
    const repository = { claim: async () => ({ id: "callback", eligible: true, attempt: 1, generation: "1", payload: { ...base, apiVersion: "2026-09-01", type: "inbound.received" } }), recordFailure } as unknown as CallbackRepository;
    const service = createCallbackService({
      repository, unitOfWork: { run: (work: (repository: CallbackRepository) => Promise<unknown>) => work(repository) }, transport: { send },
      id: () => "id", now: () => new Date(),
    } as unknown as CallbackDependencies);
    await service.deliverCallback("callback");
    expect(send).not.toHaveBeenCalled();
    expect(recordFailure).toHaveBeenCalledWith("callback", "1", expect.objectContaining({ dead: true, message: "CALLBACK_CONTRACT_INVALID" }));
  });
});
