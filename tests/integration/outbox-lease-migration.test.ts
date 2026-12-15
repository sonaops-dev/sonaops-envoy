import { randomUUID } from "node:crypto";
import { Client, Pool, type PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import { initializeApplicationSchema, initializeDatabase } from "@/platform/database/initialization";
import { loadApplicationMigrations } from "../../db/migrations";

async function isolated(work: (client: PoolClient) => Promise<void>) {
  const adminUrl = process.env.TEST_DATABASE_ADMIN_URL!;
  const name = `envoy_outbox_upgrade_${randomUUID().replaceAll("-", "")}`;
  const admin = new Client({ connectionString: adminUrl }); await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(adminUrl); url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString() }), client = await pool.connect();
  try { await work(client); }
  finally { const disconnected=new Promise<void>(resolve=>client.once("end",resolve)); client.release(true); await pool.end(); await disconnected; await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`); await admin.end(); }
}
async function previous(client: PoolClient) {
  const migrations=await loadApplicationMigrations(), old=migrations.slice(0,11);
  await initializeApplicationSchema(client,old,old.map(m=>m.sql).join("\n"));
  await client.query(`INSERT INTO outbox_events(id,aggregate_type,aggregate_id,event_type,payload,status,attempt_count,available_at)
    VALUES('pending','submission','aggregate','submission.requested','{"submissionId":"aggregate"}','pending',3,'2030-01-01Z'),
      ('published','submission','aggregate2','submission.requested','{"submissionId":"aggregate2"}','published',1,'2026-01-01Z'),
      ('failed','submission','aggregate3','submission.requested','{"submissionId":"aggregate3"}','failed',20,'2026-01-01Z')`);
  return {migrations,old,before:(await client.query("SELECT to_jsonb(o) AS row FROM outbox_events o ORDER BY id")).rows};
}
describe("Outbox publication lease upgrades",()=>{
  it("preserves pending schedules, stable IDs, payloads and retry budgets across repeated setup",async()=>{
    await isolated(async client=>{
      const {before}=await previous(client);
      expect(await initializeDatabase(client)).toBe("upgraded");
      expect((await client.query("SELECT to_jsonb(o)-'lease_token'-'lease_expires_at' AS row FROM outbox_events o ORDER BY id")).rows).toEqual(before);
      expect((await client.query("SELECT count(*)::int AS n FROM outbox_events WHERE lease_token IS NOT NULL OR lease_expires_at IS NOT NULL")).rows[0].n).toBe(0);
      expect(await initializeDatabase(client)).toBe("validated");
      await client.query("INSERT INTO outbox_recovery_cursors(name,aggregate_type,aggregate_id) VALUES('work-recovery','submission','pending')");
      expect((await client.query("SELECT aggregate_id FROM outbox_recovery_cursors")).rows[0].aggregate_id).toBe("pending");
    });
  });
  it("rolls back partial lease structures and preserves work on late upgrade failure",async()=>{
    await isolated(async client=>{
      const {before,migrations,old}=await previous(client);
      const failing=[...old,{...migrations[11],sql:migrations[11].sql+"\nSELECT missing_outbox_upgrade_function();"}];
      await expect(initializeApplicationSchema(client,failing,old.map(m=>m.sql).join("\n"))).rejects.toThrow("missing_outbox_upgrade_function");
      expect((await client.query("SELECT to_jsonb(o) AS row FROM outbox_events o ORDER BY id")).rows).toEqual(before);
      expect((await client.query("SELECT to_regclass('outbox_recovery_cursors') AS table_name")).rows[0].table_name).toBeNull();
      expect(await initializeDatabase(client)).toBe("upgraded");
    });
  });
});
