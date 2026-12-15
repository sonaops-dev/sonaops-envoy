import { configuredWorkerGroups, type WorkerGroup } from "@/platform/worker-groups";
import {
  cancelUnauthorizedReaderDemand,
  deferReaderPreparationDemand,
  pendingReaderResources,
  prepareReaderResource,
  ReaderError
} from "@/modules/mail-reader/public";
import { syncProviderIdentities } from "@/modules/channels/public";
import { purgeExpiredSensitiveContent } from "@/modules/outbound/public";
import { processAttachmentScan, scanPolicy, scheduleAttachmentScans } from "@/modules/attachments/public";
import { randomUUID } from "node:crypto";
import {
  ATTACHMENT_QUEUE,
  CALLBACK_QUEUE,
  closeQueues,
  createQueueWorker,
  DELIVERY_QUEUE,
  EVENT_QUEUE,
  queueSchemaHealth,
  RECONCILIATION_QUEUE
} from "@/platform/queues";
import { cleanupRuntimeStore, removeWorkerHeartbeat, writeWorkerHeartbeat } from "@/platform/runtime-store";
import { dispatchOutboxBatch, markOutboxJobFailed, recoverWorkBatch } from "@/platform/outbox/public";
import { applicationSchemaHealth, db } from "@/platform/database";
import { deadLetterCallback } from "@/modules/callbacks/public";
import { processDelivery } from "@/worker/delivery";
import { processEvent } from "@/worker/event";
import { processCallback } from "@/worker/callback";
import { processReconciliation } from "@/worker/reconciliation";

const MAIL_READER_PREPARATION_BATCH_SIZE = 3;
const MAIL_READER_PREPARATION_INTERVAL_MS = 1_000;

export async function runWorker() {
  await applicationSchemaHealth();
  await queueSchemaHealth();
  const groups = configuredWorkerGroups();
  const enabled = (group: WorkerGroup) => groups.includes(group);
  const workers = [
    ...(enabled("attachments") ? [createQueueWorker(ATTACHMENT_QUEUE, job => processAttachmentScan(job.data.resourceId), scanPolicy().concurrency)] : []),
    ...(enabled("delivery") ? [createQueueWorker(DELIVERY_QUEUE, processDelivery, Number(process.env.DELIVERY_CONCURRENCY ?? 10))] : []),
    ...(enabled("events") ? [createQueueWorker(EVENT_QUEUE, processEvent, Number(process.env.EVENT_CONCURRENCY ?? 10))] : []),
    ...(enabled("callbacks") ? [createQueueWorker(CALLBACK_QUEUE, processCallback, Number(process.env.CALLBACK_CONCURRENCY ?? 5))] : []),
    ...(enabled("reconciliation") ? [createQueueWorker(RECONCILIATION_QUEUE, processReconciliation, Number(process.env.RECONCILIATION_CONCURRENCY ?? 3))] : []),
  ];
  const workerId = `${process.env.HOSTNAME || "worker"}-${process.pid}-${randomUUID()}`;
  let stopping = false;
  const active = new Set<Promise<unknown>>();
  const timers: ReturnType<typeof setInterval>[] = [];
  const schedule = (name: string, work: () => Promise<unknown>, milliseconds: number) => {
    let running = false;
    const tick = () => {
      if (stopping || running) return;
      running = true;
      const task = work().catch(error => console.error(`${name} error`, error)).finally(() => {
        running = false;
        active.delete(task);
      });
      active.add(task);
    };
    tick();
    timers.push(setInterval(tick, milliseconds));
  };
  for (const worker of workers) {
    worker.on("error", error => console.error("Worker error", error));
    worker.on("failed", (job, error) => {
      if (!job || job.attemptsMade < Number(job.opts.attempts ?? 1)) return;
      const task = (async () => {
        if (worker.name === CALLBACK_QUEUE && job.id) await deadLetterCallback((job.data as {
          callbackDeliveryId: string
        }).callbackDeliveryId, error.message, job.id);
        if (job.id) await markOutboxJobFailed(job.id, error);
      })().catch(failure => console.error("Failed to record exhausted task", failure)).finally(() => active.delete(task));
      active.add(task);
    });
  }
  let shutdownPromise: Promise<void> | undefined;
  const shutdown = () => {
    if (shutdownPromise) return shutdownPromise;
    stopping = true;
    shutdownPromise = (async () => {
    timers.forEach(clearInterval);
    await Promise.all(workers.map(worker => worker.close()));
    // Failure listeners can add durable acknowledgement work while processors close.
    while (active.size) await Promise.allSettled([...active]);
    await removeWorkerHeartbeat(workerId);
    await closeQueues();
    await db().end();
    })();
    return shutdownPromise;
  };
  const stop = () => void shutdown().catch(error => {
    console.error("Shutdown error", error);
    process.exitCode = 1;
  });
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    await Promise.all(workers.map(worker => worker.waitUntilReady()));
    // A signal may finish shutdown while queue readiness is still resolving.
    if (stopping) return;
    if (enabled("reader")) schedule("Mail reader preparation", async () => {
      const outcomes = await Promise.allSettled((await pendingReaderResources(MAIL_READER_PREPARATION_BATCH_SIZE)).map(async job => {
        try {
          await prepareReaderResource(job);
        } catch (error) {
          if (error instanceof ReaderError && error.status === 404) await cancelUnauthorizedReaderDemand(job);
          else if (error instanceof ReaderError && error.status === 409) await deferReaderPreparationDemand(job);
          else throw error;
        }
      }));
      const failures = outcomes.filter(result => result.status === "rejected").length;
      if (failures) throw new Error(`Mail reader preparation failed for ${failures} resources`);
    }, MAIL_READER_PREPARATION_INTERVAL_MS);
    if (enabled("attachments")) schedule("Attachment scan scheduler", scheduleAttachmentScans, 1000);
    if (enabled("maintenance")) schedule("Outbox dispatcher", dispatchOutboxBatch, 500);
    if (enabled("maintenance")) schedule("Work recovery", recoverWorkBatch, 30_000);
    schedule("Worker heartbeat", () => writeWorkerHeartbeat(workerId, groups), 15_000);
    if (enabled("maintenance")) schedule("Sensitive content cleanup", purgeExpiredSensitiveContent, 10_000);
    if (enabled("maintenance")) schedule("Runtime cleanup", cleanupRuntimeStore, 60_000);
    if (enabled("maintenance")) schedule("Provider identity sync", syncProviderIdentities, 10_000);
    console.log("Envoy PostgreSQL workers started");
    // A maintenance-only process remains alive through its timers until a signal.
    if (workers.length) await Promise.all(workers.map(worker => worker.run()));
    else await new Promise<void>(resolve => { process.once("SIGINT", resolve); process.once("SIGTERM", resolve); });
  } finally {
    await shutdown();
  }
}

