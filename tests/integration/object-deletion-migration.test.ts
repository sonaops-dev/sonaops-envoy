import { randomUUID } from "node:crypto";
import { Client, Pool, type PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import { initializeApplicationSchema, initializeDatabase } from "@/platform/database/initialization";
import { loadApplicationMigrations } from "../../db/migrations";

async function isolated(work: (client: PoolClient) => Promise<void>) {
  const adminUrl = process.env.TEST_DATABASE_ADMIN_URL!;
  const name = `envoy_object_upgrade_${randomUUID().replaceAll("-", "")}`;
  const admin = new Client({ connectionString: adminUrl }); await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(adminUrl); url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString() }), client = await pool.connect();
  try { await work(client); }
  finally { const disconnected=new Promise<void>(resolve=>client.once("end",resolve)); client.release(true); await pool.end(); await disconnected; await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`); await admin.end(); }
}
async function previous(client: PoolClient) {
  const migrations=await loadApplicationMigrations(), old=migrations.slice(0,14);
  await initializeApplicationSchema(client,old,old.map(m=>m.sql).join("\n"));
  await client.query("INSERT INTO pending_object_deletions(object_key,available_at,attempt_count,last_error) VALUES('pending-key','2030-01-01Z',3,'old-error')");
  return {migrations,old,before:(await client.query("SELECT to_jsonb(p) AS row FROM pending_object_deletions p")).rows[0].row};
}
describe("storage deletion lease upgrades",()=>{
  it("preserves existing upload intents and schedules without retiring live keys",async()=>{
    await isolated(async client=>{
      const {before}=await previous(client);
      expect(await initializeDatabase(client)).toBe("upgraded");
      expect((await client.query("SELECT to_jsonb(p)-'deletion_started_at'-'lease_token'-'lease_expires_at' AS row FROM pending_object_deletions p")).rows[0].row).toEqual(before);
      expect((await client.query("SELECT count(*)::int AS n FROM retired_object_keys")).rows[0].n).toBe(0);
      expect((await client.query("SELECT deletion_started_at,lease_token,lease_expires_at FROM pending_object_deletions")).rows[0]).toEqual({deletion_started_at:null,lease_token:null,lease_expires_at:null});
      expect(await initializeDatabase(client)).toBe("validated");
    });
  });
  it("rolls back new deletion leases and retirement structures after a late failure",async()=>{
    await isolated(async client=>{
      const {before,migrations,old}=await previous(client);
      const failing=[...old,{...migrations[14],sql:migrations[14].sql+"\nSELECT missing_object_upgrade_function();"}];
      await expect(initializeApplicationSchema(client,failing,old.map(m=>m.sql).join("\n"))).rejects.toThrow("missing_object_upgrade_function");
      expect((await client.query("SELECT to_jsonb(p) AS row FROM pending_object_deletions p")).rows[0].row).toEqual(before);
      expect((await client.query("SELECT to_regclass('retired_object_keys') AS table_name")).rows[0].table_name).toBeNull();
      expect(await initializeDatabase(client)).toBe("upgraded");
    });
  });
});
