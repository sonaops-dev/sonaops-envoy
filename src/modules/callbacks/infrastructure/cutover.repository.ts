import { createHash } from "node:crypto";
import { query, transaction } from "@/platform/database";
import { z } from "zod";

const rowSchema = z.object({
  id: z.string().min(1), fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  resolution: z.string().trim().min(1).max(2000),
}).strict();
export const callbackCutoverManifestSchema = z.object({
  contract: z.literal("v1"), rows: z.array(rowSchema),
}).strict();
export type CallbackCutoverManifest = z.infer<typeof callbackCutoverManifestSchema>;

const selection = `SELECT d.id,e.service_id,d.status,d.event_type,d.payload,d.attempt_count,d.updated_at,
  d.delivery_event_id,d.submission_event_id,d.inbound_message_id,
  (d.status='delivering' AND d.updated_at>clock_timestamp()-interval '2 minutes') AS active
  FROM callback_deliveries d JOIN callback_endpoints e ON e.id=d.endpoint_id
  WHERE d.status IN ('pending','retrying','delivering','dead_letter') ORDER BY d.id`;
type StoredRow = {
  id: string; service_id: string; status: string; event_type: string; payload: Record<string, unknown>;
  attempt_count: number; updated_at: Date; delivery_event_id: string | null; submission_event_id: string | null;
  inbound_message_id: string | null; active: boolean;
};
function fingerprint(row: StoredRow) {
  // PostgreSQL JSONB text has stable ordering, including all original payload facts.
  return createHash("sha256").update(JSON.stringify(row)).digest("hex");
}
export async function previewCallbackCutover() {
  const rows = (await query<StoredRow>(selection)).rows;
  return {
    manifest: { contract: "v1", rows: rows.map(row => ({ id: row.id, fingerprint: fingerprint(row), resolution: "" })) },
    inventory: rows.map(row => ({
      id: row.id, serviceId: row.service_id, status: row.status, type: row.event_type,
      eventId: row.payload.id ?? null, deliveryEventId: row.delivery_event_id,
      submissionEventId: row.submission_event_id, inboundMessageId: row.inbound_message_id, active: row.active
    })),
  };
}
/** One explicit release operation, never invoked by application or Worker startup. */
export async function applyCallbackCutover(input: unknown, actor: string) {
  const manifest = callbackCutoverManifestSchema.parse(input);
  if (!actor.trim()) throw new Error("Cutover actor is required");
  if (new Set(manifest.rows.map(row => row.id)).size !== manifest.rows.length) throw new Error("Duplicate cutover IDs");
  return transaction(async client => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('envoy-callback-cutover'))");
    const operationId = "cutover_" + createHash("sha256").update(JSON.stringify({ ...manifest, rows: [...manifest.rows].sort((a,b) => a.id.localeCompare(b.id)) })).digest("hex");
    const prior = (await client.query<{ details: { count: number } }>("SELECT details FROM audit_logs WHERE resource_id=$1 AND action='callback.contract_cutover'", [operationId])).rows[0];
    if (prior) return { operationId, terminated: prior.details.count };
    await client.query("LOCK TABLE callback_deliveries IN SHARE ROW EXCLUSIVE MODE");
    const rows = (await client.query<StoredRow>(selection + " FOR UPDATE OF d")).rows;
    const acknowledged = new Map(manifest.rows.map(row => [row.id, row]));
    if (rows.length !== acknowledged.size || rows.some(row => acknowledged.get(row.id)?.fingerprint !== fingerprint(row)))
      throw new Error("Callback cutover inventory changed; stop producers and workers, export and reconcile a fresh manifest");
    if (rows.some(row => row.active)) throw new Error("Wait for in-flight callback leases before cutover");
    for (const row of rows) {
      await client.query(`UPDATE callback_deliveries SET status='terminated',terminated_at=clock_timestamp(),updated_at=clock_timestamp()
        WHERE id=$1`, [row.id]);
      await client.query(`INSERT INTO audit_logs(actor,action,resource_type,resource_id,details)
        VALUES($1,'callback_delivery.contract_cutover','callback_delivery',$2,$3)`,
      [actor, row.id, { priorStatus: row.status, fingerprint: acknowledged.get(row.id)!.fingerprint,
        resolution: acknowledged.get(row.id)!.resolution, eventId: row.payload.id ?? null, serviceId: row.service_id }]);
    }
    await client.query(`INSERT INTO audit_logs(actor,action,resource_type,resource_id,details)
      VALUES($1,'callback.contract_cutover','release',$2,$3)`, [actor, operationId, { contract: "v1", count: rows.length }]);
    return { operationId, terminated: rows.length };
  });
}
