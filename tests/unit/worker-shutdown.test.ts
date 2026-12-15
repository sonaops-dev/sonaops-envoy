import { afterEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ ready: Promise.withResolvers<void>(), closed: vi.fn(), ended: vi.fn(), heartbeat: vi.fn(), run: vi.fn() }));
vi.mock("@/modules/mail-reader/public", () => ({ cancelUnauthorizedReaderDemand: vi.fn(), deferReaderPreparationDemand: vi.fn(), pendingReaderResources: vi.fn(), prepareReaderResource: vi.fn(), ReaderError: class extends Error {} }));
vi.mock("@/modules/channels/public", () => ({ syncProviderIdentities: vi.fn() }));
vi.mock("@/modules/outbound/public", () => ({ purgeExpiredSensitiveContent: vi.fn() }));
vi.mock("@/modules/attachments/public", () => ({ processAttachmentScan: vi.fn(), scanPolicy: vi.fn(), scheduleAttachmentScans: vi.fn() }));
vi.mock("@/modules/callbacks/public", () => ({ deadLetterCallback: vi.fn() }));
vi.mock("@/platform/database", () => ({ applicationSchemaHealth: vi.fn(), db: () => ({ end: state.ended }) }));
vi.mock("@/platform/queues", () => ({ ATTACHMENT_QUEUE: "attachment", CALLBACK_QUEUE: "callback", DELIVERY_QUEUE: "delivery", EVENT_QUEUE: "events", RECONCILIATION_QUEUE: "reconcile", queueSchemaHealth: vi.fn(), closeQueues: vi.fn(), createQueueWorker: () => ({ name: "delivery", on: vi.fn(), waitUntilReady: () => state.ready.promise, close: state.closed, run: state.run }) }));
vi.mock("@/platform/runtime-store", () => ({ cleanupRuntimeStore: vi.fn(), removeWorkerHeartbeat: vi.fn(), writeWorkerHeartbeat: state.heartbeat }));
vi.mock("@/platform/outbox/public", () => ({ dispatchOutboxBatch: vi.fn(), markOutboxJobFailed: vi.fn(), recoverWorkBatch: vi.fn() }));
vi.mock("@/worker/delivery", () => ({ processDelivery: vi.fn() }));
vi.mock("@/worker/event", () => ({ processEvent: vi.fn() }));
vi.mock("@/worker/callback", () => ({ processCallback: vi.fn() }));
vi.mock("@/worker/reconciliation", () => ({ processReconciliation: vi.fn() }));
import { runWorker } from "@/bootstrap/worker";
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });
it("does not restart heartbeat intervals or processors after a signal during queue readiness", async () => {
  vi.stubEnv("WORKER_GROUPS", "delivery");
  let stop: (() => void) | undefined;
  const once = process.once.bind(process);
  vi.spyOn(process, "once").mockImplementation((name, listener) => {
    if (name === "SIGTERM") { stop = listener as () => void; return process; }
    if (name === "SIGINT") return process;
    return once(name, listener);
  });
  const interval = vi.spyOn(globalThis, "setInterval");
  const running = runWorker();
  // The deferred readiness promise provides a deterministic startup boundary.
  await vi.waitFor(() => expect(stop).toBeDefined());
  stop!();
  await vi.waitFor(() => expect(state.ended).toHaveBeenCalledOnce());
  state.ready.resolve();
  await running;
  expect(state.closed).toHaveBeenCalledOnce();
  expect(interval).not.toHaveBeenCalled();
  expect(state.heartbeat).not.toHaveBeenCalled();
  expect(state.run).not.toHaveBeenCalled();
});
