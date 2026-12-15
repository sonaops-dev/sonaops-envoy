import { afterAll, describe, expect, it, vi } from "vitest";
import { query } from "@/platform/database";
import { adminBrowse, adminPage } from "@/lib/admin-browse";
import { adminData, dashboardData } from "@/server/admin-queries";
vi.mock("@/server/admin-auth", () => ({ getAdminSession: vi.fn().mockResolvedValue({ email: "admin@example.test" }) }));
const prefix = `admin_${crypto.randomUUID()}`;
afterAll(async () => {
  await query("DELETE FROM suppressions WHERE source=$1", [prefix]);
  await query("DELETE FROM audit_logs WHERE actor=$1", [prefix]);
  await query("DELETE FROM callback_deliveries WHERE id LIKE $1", [`${prefix}%`]);
});

describe("server-side admin history", () => {
  it("reaches older suppressions beyond 200 rows with tied timestamps and exact service filtering", async () => {
    await query(`INSERT INTO suppressions(id,scope_type,service_id,email_normalized,reason,source,created_at)
      SELECT $1||n,'service','svc_atlas_auth',$1||n||'@example.test','manual',$1,'2026-01-01' FROM generate_series(1,225)n`, [prefix]);
    const ids = new Set<string>();
    let cursor: string | undefined;
    do {
      const result = await adminData("suppressions", { q: prefix, status: "service", service: "svc_atlas_auth", suppressionsCursor: cursor });
      expect(result.suppressions!.length).toBeLessThanOrEqual(50);
      for (const row of result.suppressions!) { expect(ids.has(row.id)).toBe(false); ids.add(row.id); }
      cursor = result.pages!.suppressions.nextCursor ?? undefined;
    } while(cursor);
    expect(ids.size).toBe(225);
    expect((await adminData("suppressions", { q: prefix, service: "other" })).suppressions).toHaveLength(0);
    expect((await adminData("suppressions", { q: `${prefix}225@example.test` })).suppressions).toHaveLength(1);
  });
  it("paginates numeric audit IDs and callback dead letters without silently truncating", async () => {
    await query("INSERT INTO audit_logs(actor,action,resource_type,created_at) SELECT $1,'browse.test','test','2026-01-01' FROM generate_series(1,225)", [prefix]);
    await query(`INSERT INTO callback_deliveries(id,endpoint_id,event_type,payload,status,created_at)
      SELECT $1||n,'cb_atlas_local','endpoint.test','{}','dead_letter','2026-01-01' FROM generate_series(1,225)n`, [prefix]);
    for (const [section,key] of [["logs","audit"],["webhooks","callbackDeliveries"]] as const) {
      const ids = new Set<string>(); let cursor: string | undefined;
      do {
        const result = await adminData(section, { q: prefix, [`${key}Cursor`]: cursor });
        for (const row of result[key]!) { expect(ids.has(String(row.id))).toBe(false); ids.add(String(row.id)); }
        cursor = result.pages![key].nextCursor ?? undefined;
      } while(cursor);
      expect(ids.size).toBe(225);
    }
  });
  it("counts a multi-recipient message and recipient outcomes in distinct units", async () => {
    const before = await dashboardData();
    const id = `${prefix}_metrics`;
    await query("INSERT INTO messages(id,service_id,sending_domain_id,sender_snapshot,idempotency_key,payload_hash,recipient_count,subject,text_body,message_category) VALUES($1,'svc_atlas_auth','sd_atlas','{}',$1,'hash',3,'metric','body','security')", [id]);
    try {
      await query("INSERT INTO deliveries(id,message_id,recipient_email,recipient_role,lifecycle_status) SELECT $1||n,$1,'metric'||n||'@example.test','to',CASE n WHEN 1 THEN 'delivered' WHEN 2 THEN 'bounced' ELSE 'queued' END FROM generate_series(1,3)n", [id]);
      const after = await dashboardData();
      expect(after.stats.accepted - before.stats.accepted).toBe(1);
      expect(after.stats.recipients - before.stats.recipients).toBe(3);
      expect(after.stats.completedRecipients - before.stats.completedRecipients).toBe(2);
      expect(after.stats.delivered - before.stats.delivered).toBe(1);
      expect(after.stats.pending - before.stats.pending).toBe(1);
      expect(after.stats.deliveryRate).toBe(after.stats.delivered / after.stats.completedRecipients * 100);
      expect(after.stats.bounceRate).toBe(after.stats.bounced / after.stats.completedRecipients * 100);
    } finally { await query("DELETE FROM messages WHERE id=$1", [id]); }
  });

  it("executes all event and inbound page queries with filters and validates cursors", async () => {
    for (const section of ["events","inbound","logs"] as const) {
      const data = await adminData(section, { q: prefix, status: "not-a-record", service: "svc_atlas_auth" });
      for (const page of Object.values(data.pages!)) expect(page.count).toBe(0);
    }
    expect(() => adminBrowse({ inboundCursor: "broken" }, "inbound")).toThrow("Invalid page cursor");
    expect(adminPage([{ id: "a", cursor_at: "2026-01-01T00:00:00.000001Z" }]).page.nextCursor).toBeNull();
  });
});
