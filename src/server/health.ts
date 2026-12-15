import { databaseHealth } from "@/platform/database";
import { queueSchemaHealth } from "@/platform/queues";
import { outboxBacklog } from "@/platform/outbox/public";

export async function checkSystemHealth() {
  await Promise.all([databaseHealth(), queueSchemaHealth(), outboxBacklog()]);
}

/** Delivery readiness is monitored separately from Web admission and liveness. */
export async function checkDeliveryHealth() {
  const [{ workerGroupsAlive }, { query }] = await Promise.all([
    import("@/platform/runtime-store"), import("@/platform/database"),
  ]);
  await checkSystemHealth();
  if (!await workerGroupsAlive()) throw new Error("Required worker groups are unavailable");
  const row = (await query<{ overdue: boolean }>(`SELECT
    EXISTS(SELECT 1 FROM outbox_events WHERE status='pending' AND available_at<clock_timestamp()-interval '5 minutes')
    OR EXISTS(SELECT 1 FROM messages WHERE sensitive_content IS NOT NULL AND send_before<clock_timestamp()-interval '60 seconds')
    AS overdue`)).rows[0];
  if (row.overdue) throw new Error("Background work is overdue");
}
