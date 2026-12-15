import { type RetentionCategory, type RetentionOptions, retentionPolicies, type RetentionResult } from "../options";
import type { RetentionDependencies, RetentionRepository } from "./ports";

export function createRetentionService(dependencies: RetentionDependencies) {
  async function purge(client: RetentionRepository, category: RetentionCategory, id: string) {
    if (category === "messages") {
      // Serialize with retry/submit and recheck after locks: pending work must keep its original content.
      await client.lockMessage(id);
      await client.lockMessageSubmissions(id);
      await client.lockMessageDeliveries(id);
      const row = await client.findPurgeableMessage(id);
      if (!row.rowCount)
        return false;
      await client.purgeMessage(id);
    } else if (category === "outboundFiles") {
      // Acceptance takes FOR SHARE on these rows before committing its message
      // snapshot. Lock first, then recheck references in a fresh statement snapshot.
      await client.lockOutboundFile(id);
      const row = await client.findPurgeableFile(id);
      if (!row.rowCount)
        return false;
      await client.purgeFile(id);
    } else if (category === "rawEvents") {
      const row = await client.findPurgeableProviderEvent(id);
      if (!row.rowCount)
        return false;
      if (row.rows[0].raw_object_key)
        await client.enqueueObjectDeletion(row.rows[0].raw_object_key);
      if (row.rows[0].receipt_object_key)
        await client.enqueueObjectDeletion(row.rows[0].receipt_object_key);
      await client.purgeProviderEvent(id);
    } else if (category === "inbound") {
      const row = await client.findPurgeableInbound(id);
      if (!row.rowCount)
        return false;
      await client.purgeInbound(id);
    } else if (category === "callbacks") {
      const row = await client.findPurgeableCallback(id);
      if (!row.rowCount)
        return false;
      await client.purgeCallback(id);
    } else if (category === "requestLogs") {
      await client.deleteRequestLog(id);
    } else if (category === "auditDetails") {
      await client.purgeAuditDetails(id);
    }
    return true;
  }

  return async function runRetention(options: RetentionOptions): Promise<RetentionResult> {
    return dependencies.session.run(async (client) => {
      const result = {} as RetentionResult;
      for (const category of Object.keys(retentionPolicies) as RetentionCategory[]) {
        const days = category === "outboundFiles" ? options.days.outboundFiles ?? options.days.messages : options.days[category];
        const summary = result[category] = { enabled: Boolean(days), eligible: 0, applied: 0, failed: 0 };
        if (!days)
          continue;
        const candidates = await client.selectCandidates(category, days, options.batchSize);
        summary.eligible = candidates.rowCount ?? 0;
        if (!options.apply && category !== "outboxArchive") continue;
        if (category === "outboxArchive") summary.eligible = 0;
        for (const { id, event_type } of candidates.rows) {
          try {
            if (category === "outboxArchive") {
              if (!event_type || !await dependencies.publishedJobSettled(event_type, id)) continue;
              summary.eligible++;
              if (!options.apply) continue;
            }
            const applied = await client.transaction(repository => category === "outboxArchive"
              ? repository.archivePublishedOutbox(id, days) : purge(repository, category, id));
            if (applied)
              summary.applied++;
          } catch (error) {
            summary.failed++;
            dependencies.log(category, id, error);
          }
        }
      }
      for (const kind of ["inbound", "outbound"] as const) {
        const category = kind === "inbound" ? "inboundChanges" : "outboundChanges";
        const summary = result[category] = { enabled: true, eligible: 0, applied: 0, failed: 0, streams: [] as NonNullable<RetentionResult[typeof category]["streams"]> };
        for (const { service_id: serviceId } of (await client.listExpiredStreams(options.batchSize, kind)).rows) {
          try {
            const plan = await client.transaction(async repository => {
              await repository.lockStream(serviceId, kind);
              const plan = await repository.planStreamPruning(serviceId, options.batchSize, kind);
              if (options.apply && plan.count) await repository.pruneStream(serviceId, plan.through, kind);
              return plan;
            });
            summary.eligible += plan.count;
            summary.applied += options.apply ? plan.count : 0;
            summary.streams.push({ serviceId, fromFloor: plan.floor, throughPosition: plan.through,
              eligible: plan.count, applied: options.apply ? plan.count : 0 });
          } catch (error) {
            summary.failed++;
            dependencies.log(category, serviceId, error);
          }
        }
      }
      result.objectDeletions = await dependencies.cleanupObjects(options.apply, options.batchSize);
      return result;
    });
  };
}
