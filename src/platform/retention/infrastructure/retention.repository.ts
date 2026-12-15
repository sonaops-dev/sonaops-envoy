import { eraseRetainedContent } from "@/modules/content-lifecycle/public";
import { pool, transactionContext } from "@/platform/database";
import type { PoolClient } from "pg";
import type { RetentionRepository } from "../application/ports";
import type { RetentionCategory } from "../options";

const terminal = "('delivered','bounced','failed','canceled')";
const messageSafe = `NOT EXISTS(SELECT 1 FROM deliveries d WHERE d.message_id=m.id AND d.lifecycle_status NOT IN ${terminal})
  AND NOT EXISTS(SELECT 1 FROM submission_attempts a JOIN submissions s ON s.id=a.submission_id
    WHERE s.message_id=m.id AND a.status IN ('submitting','unknown','reconciling')
      AND (a.retry_authorized_at IS NULL OR EXISTS(SELECT 1 FROM deliveries current_delivery
        WHERE current_delivery.current_attempt_id=a.id AND current_delivery.current_submission_id=a.submission_id)))
  AND NOT EXISTS(SELECT 1 FROM callback_deliveries c
    LEFT JOIN delivery_events e ON e.id=c.delivery_event_id LEFT JOIN deliveries d ON d.id=e.delivery_id
    LEFT JOIN submission_events se ON se.id=c.submission_event_id LEFT JOIN submissions s ON s.id=se.submission_id
    WHERE (d.message_id=m.id OR s.message_id=m.id) AND c.status NOT IN ('delivered','terminated'))`;
const fileSafe = `NOT EXISTS(SELECT 1 FROM messages m WHERE m.content_purged_at IS NULL
    AND m.attachment_snapshot @> jsonb_build_array(jsonb_build_object('fileId',f.id)))`;
const rawSafe = `NOT EXISTS(SELECT 1 FROM delivery_events e JOIN deliveries d ON d.id=e.delivery_id
    WHERE e.raw_provider_event_id=r.id AND d.lifecycle_status NOT IN ${terminal})
  AND NOT EXISTS(SELECT 1 FROM submission_events e JOIN submission_deliveries sd ON sd.submission_id=e.submission_id JOIN deliveries d ON d.id=sd.delivery_id
    WHERE e.raw_provider_event_id=r.id AND d.lifecycle_status NOT IN ${terminal})
  AND NOT EXISTS(SELECT 1 FROM submission_attempts a JOIN submission_deliveries sd ON sd.submission_id=a.submission_id
    JOIN delivery_events e ON e.delivery_id=sd.delivery_id
    WHERE e.raw_provider_event_id=r.id AND a.status IN ('submitting','unknown','reconciling')
      AND (a.retry_authorized_at IS NULL OR EXISTS(SELECT 1 FROM deliveries current_delivery
        WHERE current_delivery.current_attempt_id=a.id AND current_delivery.current_submission_id=a.submission_id)))
  AND NOT EXISTS(SELECT 1 FROM submission_events e JOIN submission_attempts a ON a.submission_id=e.submission_id
    WHERE e.raw_provider_event_id=r.id AND a.status IN ('submitting','unknown','reconciling')
      AND (a.retry_authorized_at IS NULL OR EXISTS(SELECT 1 FROM deliveries current_delivery
        WHERE current_delivery.current_attempt_id=a.id AND current_delivery.current_submission_id=a.submission_id)))
  AND NOT EXISTS(SELECT 1 FROM inbound_messages i WHERE i.raw_provider_event_id=r.id AND i.status='scanning')
  AND NOT EXISTS(SELECT 1 FROM callback_deliveries c LEFT JOIN delivery_events e ON e.id=c.delivery_event_id
    LEFT JOIN submission_events se ON se.id=c.submission_event_id LEFT JOIN inbound_messages i ON i.id=c.inbound_message_id
    WHERE c.status NOT IN ('delivered','terminated') AND (e.raw_provider_event_id=r.id OR se.raw_provider_event_id=r.id OR i.raw_provider_event_id=r.id))`;
const inboundSafe = "NOT EXISTS(SELECT 1 FROM callback_deliveries c WHERE c.inbound_message_id=i.id AND c.status NOT IN ('delivered','terminated'))";
const callbackSafe = `NOT EXISTS(SELECT 1 FROM delivery_events e JOIN deliveries d ON d.id=e.delivery_id
  WHERE e.id=c.delivery_event_id AND d.lifecycle_status NOT IN ${terminal})
  AND NOT EXISTS(SELECT 1 FROM submission_events e JOIN submission_deliveries sd ON sd.submission_id=e.submission_id JOIN deliveries d ON d.id=sd.delivery_id
    WHERE e.id=c.submission_event_id AND d.lifecycle_status NOT IN ${terminal})
  AND NOT EXISTS(SELECT 1 FROM submission_attempts a JOIN submission_deliveries sd ON sd.submission_id=a.submission_id
    JOIN delivery_events e ON e.delivery_id=sd.delivery_id WHERE e.id=c.delivery_event_id
      AND a.status IN ('submitting','unknown','reconciling')
      AND (a.retry_authorized_at IS NULL OR EXISTS(SELECT 1 FROM deliveries current_delivery
        WHERE current_delivery.current_attempt_id=a.id AND current_delivery.current_submission_id=a.submission_id)))
  AND NOT EXISTS(SELECT 1 FROM submission_events e JOIN submission_attempts a ON a.submission_id=e.submission_id
    WHERE e.id=c.submission_event_id AND a.status IN ('submitting','unknown','reconciling')
      AND (a.retry_authorized_at IS NULL OR EXISTS(SELECT 1 FROM deliveries current_delivery
        WHERE current_delivery.current_attempt_id=a.id AND current_delivery.current_submission_id=a.submission_id)))`;
const archiveSafe = `o.status='published' AND o.published_at<clock_timestamp()-$1*interval '1 day'
  AND o.lease_token IS NULL AND o.lease_expires_at IS NULL AND CASE
  WHEN o.event_type='submission.requested' AND o.aggregate_type='submission' THEN EXISTS(
    SELECT 1 FROM submissions s WHERE s.id=o.aggregate_id AND s.status IN ('accepted','failed','canceled')
    AND NOT EXISTS(SELECT 1 FROM submission_deliveries sd JOIN deliveries d ON d.id=sd.delivery_id
      WHERE sd.submission_id=s.id AND d.lifecycle_status NOT IN ('delivered','bounced','failed','canceled'))
    AND NOT EXISTS(SELECT 1 FROM submission_attempts a WHERE a.submission_id=s.id AND a.status IN ('submitting','unknown','reconciling')))
  WHEN o.event_type='submission.reconcile' AND o.aggregate_type='attempt' THEN EXISTS(
    SELECT 1 FROM submission_attempts a WHERE a.id=o.aggregate_id AND a.status IN ('accepted','failed','reconciled') AND a.reconcile_after IS NULL
      AND NOT EXISTS(SELECT 1 FROM submission_deliveries sd JOIN deliveries d ON d.id=sd.delivery_id
        WHERE sd.submission_id=a.submission_id AND d.lifecycle_status NOT IN ('delivered','bounced','failed','canceled')))
  WHEN o.event_type='callback.requested' AND o.aggregate_type='callback' THEN EXISTS(
    SELECT 1 FROM callback_deliveries c WHERE c.id=o.aggregate_id AND c.status IN ('delivered','terminated'))
  ELSE false END`;

const selections: Record<RetentionCategory, string> = {
  outboxArchive: `SELECT o.id,o.event_type FROM outbox_events o WHERE ${archiveSafe} ORDER BY o.published_at,o.id LIMIT $2`,
  messages: `SELECT m.id FROM messages m WHERE m.content_purged_at IS NULL AND m.accepted_at<now()-$1*interval '1 day' AND ${messageSafe} ORDER BY m.accepted_at,m.id LIMIT $2`,
  outboundFiles: `SELECT f.id FROM outbound_files f WHERE f.content_purged_at IS NULL AND f.created_at<now()-$1*interval '1 day'
    AND ${fileSafe} ORDER BY f.created_at,f.id LIMIT $2`,
  rawEvents: `SELECT r.id FROM raw_provider_events r WHERE r.content_purged_at IS NULL AND (r.processed_at IS NOT NULL OR r.terminated_at IS NOT NULL)
    AND r.received_at<now()-$1*interval '1 day' AND ${rawSafe} ORDER BY r.received_at,r.id LIMIT $2`,
  inbound: `SELECT i.id FROM inbound_messages i WHERE i.content_purged_at IS NULL AND i.status IN ('ready','rejected')
    AND GREATEST(i.created_at,COALESCE(i.ready_at,i.created_at))<now()-$1*interval '1 day' AND ${inboundSafe} ORDER BY GREATEST(i.created_at,COALESCE(i.ready_at,i.created_at)),i.id LIMIT $2`,
  callbacks: `SELECT c.id FROM callback_deliveries c WHERE c.payload_purged_at IS NULL AND c.status IN ('delivered','terminated')
    AND COALESCE(c.terminated_at,c.delivered_at)<now()-$1*interval '1 day' AND ${callbackSafe} ORDER BY c.delivered_at,c.id LIMIT $2`,
  requestLogs: "SELECT id::text FROM request_logs WHERE created_at<now()-$1*interval '1 day' ORDER BY created_at,id LIMIT $2",
  auditDetails: "SELECT id::text FROM audit_logs WHERE details<>'{}'::jsonb AND created_at<now()-$1*interval '1 day' ORDER BY created_at,id LIMIT $2",
};

function retentionRepository(client: PoolClient): RetentionRepository {
  return {
    enqueueObjectDeletion(key: string) {
      return client.query("INSERT INTO pending_object_deletions(object_key,available_at) VALUES($1,clock_timestamp()) ON CONFLICT(object_key) DO UPDATE SET available_at=EXCLUDED.available_at", [key]);
    },
    async archivePublishedOutbox(id, days) {
      const event = (await client.query<{ event_type: string; aggregate_id: string }>("SELECT event_type,aggregate_id FROM outbox_events WHERE id=$1", [id])).rows[0];
      if (!event) return false;
      // Follow aggregate lock order before touching the queue intent. Retry/cancel operations serialize here.
      if (event.event_type === "submission.requested") await client.query("SELECT m.id FROM messages m JOIN submissions s ON s.message_id=m.id WHERE s.id=$1 FOR SHARE OF m", [event.aggregate_id]);
      else if (event.event_type === "submission.reconcile") await client.query("SELECT m.id FROM messages m JOIN submissions s ON s.message_id=m.id JOIN submission_attempts a ON a.submission_id=s.id WHERE a.id=$1 FOR SHARE OF m", [event.aggregate_id]);
      else if (event.event_type === "callback.requested") await client.query("SELECT id FROM callback_deliveries WHERE id=$1 FOR SHARE", [event.aggregate_id]);
      else return false;
      const archived = await client.query(`WITH candidate AS (
        SELECT o.* FROM outbox_events o WHERE o.id=$2 AND ${archiveSafe} FOR UPDATE OF o
      ), saved AS (
        INSERT INTO outbox_event_archive(id,original) SELECT id,to_jsonb(candidate) FROM candidate RETURNING id
      ) DELETE FROM outbox_events WHERE id IN(SELECT id FROM saved) RETURNING id`, [days,id]);
      return Boolean(archived.rowCount);
    },
    lockMessage(id: string) {
      return client.query<Record<string, unknown>>("SELECT id FROM messages WHERE id=$1 FOR UPDATE", [id]);
    },
    lockMessageSubmissions(id: string) {
      return client.query<Record<string, unknown>>("SELECT id FROM submissions WHERE message_id=$1 ORDER BY id FOR UPDATE", [id]);
    },
    lockMessageDeliveries(id: string) {
      return client.query<Record<string, unknown>>("SELECT id FROM deliveries WHERE message_id=$1 ORDER BY id FOR UPDATE", [id]);
    },
    findPurgeableMessage(id: string) {
      return client.query<Record<string, unknown>>(`SELECT m.* FROM messages m WHERE m.id=$1 AND m.content_purged_at IS NULL AND ${messageSafe} FOR UPDATE`, [id]);
    },
    async purgeMessage(id: string) {
      const row = (await client.query("SELECT * FROM messages WHERE id=$1", [id])).rows[0];
      await eraseRetainedContent("message", id, row.service_id, row, transactionContext(client));
      return { rows: [], rowCount: 1 };
    },
    lockOutboundFile(id: string) {
      return client.query<Record<string, unknown>>("SELECT id FROM outbound_files WHERE id=$1 FOR UPDATE", [id]);
    },
    findPurgeableFile(id: string) {
      return client.query<{
        object_key: string;
      }>(`SELECT f.object_key FROM outbound_files f
      WHERE f.id=$1 AND f.content_purged_at IS NULL AND ${fileSafe}`, [id]);
    },
    async purgeFile(id: string) {
      const row = (await client.query("SELECT * FROM outbound_files WHERE id=$1", [id])).rows[0];
      await eraseRetainedContent("file", id, row.service_id, row, transactionContext(client));
      return { rows: [], rowCount: 1 };
    },
    findPurgeableProviderEvent(id: string) {
      return client.query<{
        raw_object_key: string | null;
        receipt_object_key: string | null;
      }>(`SELECT r.raw_object_key,r.verification->>'objectKey' AS receipt_object_key FROM raw_provider_events r
      WHERE r.id=$1 AND r.content_purged_at IS NULL AND (r.processed_at IS NOT NULL OR r.terminated_at IS NOT NULL) AND ${rawSafe} FOR UPDATE`, [id]);
    },
    purgeProviderEvent(id: string) {
      return client.query<Record<string, unknown>>("UPDATE raw_provider_events SET normalized_events=NULL,raw_body=NULL,raw_object_key=NULL,headers='{}',verification='{}',content_purged_at=now() WHERE id=$1", [id]);
    },
    findPurgeableInbound(id: string) {
      return client.query<{
        raw_mime_object_key: string | null;
      }>(`SELECT i.raw_mime_object_key FROM inbound_messages i
      WHERE i.id=$1 AND i.content_purged_at IS NULL AND i.status IN ('ready','rejected') AND ${inboundSafe} FOR UPDATE`, [id]);
    },
    async purgeInbound(id: string) {
      const row = (await client.query("SELECT * FROM inbound_messages WHERE id=$1", [id])).rows[0];
      await eraseRetainedContent("inbound", id, row.service_id, row, transactionContext(client));
      return { rows: [], rowCount: 1 };
    },
    findPurgeableCallback(id: string) {
      return client.query<Record<string, unknown>>(`SELECT c.id FROM callback_deliveries c WHERE c.id=$1 AND c.payload_purged_at IS NULL AND c.status IN ('delivered','terminated') AND ${callbackSafe} FOR UPDATE`, [id]);
    },
    purgeCallback(id: string) {
      return client.query<Record<string, unknown>>("UPDATE callback_deliveries SET payload='{}',last_error=NULL,payload_purged_at=now() WHERE id=$1", [id]);
    },
    deleteRequestLog(id: string) {
      return client.query<Record<string, unknown>>("DELETE FROM request_logs WHERE id=$1", [id]);
    },
    purgeAuditDetails(id: string) {
      return client.query<Record<string, unknown>>("UPDATE audit_logs SET details='{}' WHERE id=$1", [id]);
    },
    listExpiredStreams(limit: number, kind: "inbound" | "outbound") {
      const streams = kind === "outbound" ? "outbound_streams" : "inbound_streams",
        changes = kind === "outbound" ? "outbound_changes" : "inbound_changes";
      return client.query<{
        service_id: string
      }>(`SELECT service_id FROM ${streams} s WHERE EXISTS(SELECT 1 FROM ${changes} c WHERE c.service_id=s.service_id AND c.recorded_at<now()-interval '90 days') ORDER BY service_id LIMIT $1`, [limit]);
    },
    lockStream(serviceId: string, kind: "inbound" | "outbound") {
      const streams = kind === "outbound" ? "outbound_streams" : "inbound_streams";
      return client.query<Record<string, unknown>>(`SELECT service_id FROM ${streams} WHERE service_id=$1 FOR UPDATE`, [serviceId]);
    },
    async planStreamPruning(serviceId, limit, kind) {
      const streams = kind === "outbound" ? "outbound_streams" : "inbound_streams",
        changes = kind === "outbound" ? "outbound_changes" : "inbound_changes";
      const row = (await client.query<{ floor: string; through: string; count: number }>(`WITH prefix AS (
        SELECT position FROM ${changes} WHERE service_id=$1
          AND position<COALESCE((SELECT min(position) FROM ${changes} WHERE service_id=$1 AND recorded_at>=clock_timestamp()-interval '90 days'),9223372036854775807)
        ORDER BY position LIMIT $2
      ) SELECT s.floor::text,COALESCE((SELECT max(position) FROM prefix),s.floor)::text AS through,
        (SELECT count(*)::int FROM prefix) AS count FROM ${streams} s WHERE service_id=$1`, [serviceId, limit])).rows[0];
      return row;
    },
    pruneStream(serviceId, through, kind) {
      const streams = kind === "outbound" ? "outbound_streams" : "inbound_streams",
        changes = kind === "outbound" ? "outbound_changes" : "inbound_changes";
      return client.query(`WITH removed AS (
        DELETE FROM ${changes} WHERE service_id=$1 AND position<=$2 RETURNING position
      ) UPDATE ${streams} SET floor=GREATEST(floor,$2) WHERE service_id=$1`, [serviceId, through]);
    },
    selectCandidates(category, days, limit) {
      return client.query<{
        id: string;
      }>(selections[category], [days, limit]);
    },
    async transaction(work) {
      await client.query("BEGIN");
      try {
        const result = await work(retentionRepository(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  };
}

export const retentionSession = {
  async run<T>(work: (repository: RetentionRepository) => Promise<T>): Promise<T> {
    const client = await pool().connect();
    let locked = false;
    try {
      locked = Boolean((await client.query<{
        locked: boolean;
      }>("SELECT pg_try_advisory_lock(hashtext('envoy-content-retention')) AS locked")).rows[0]?.locked);
      if (!locked)
        throw new Error("Another retention pass is already running");
      return await work(retentionRepository(client));
    } finally {
      try {
        if (locked)
          await client.query("SELECT pg_advisory_unlock(hashtext('envoy-content-retention'))");
      } finally {
        client.release();
      }
    }
  }
};
