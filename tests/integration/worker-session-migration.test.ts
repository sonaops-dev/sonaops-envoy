import { randomUUID } from "node:crypto";
import { Client, Pool, type PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import { initializeApplicationSchema, initializeDatabase } from "@/platform/database/initialization";
import { loadApplicationMigrations } from "../../db/migrations";
vi.setConfig({ testTimeout: 30_000 });
async function isolated(work: (client: PoolClient) => Promise<void>) {
  const adminUrl = process.env.TEST_DATABASE_ADMIN_URL!;
  const name = `envoy_workers_sessions_${randomUUID().replaceAll("-", "")}`;
  const admin = new Client({ connectionString: adminUrl }); await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(adminUrl); url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString() }), client = await pool.connect();
  try { await work(client); }
  finally { client.release(); await pool.end(); await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`); await admin.end(); }
}
async function previous(client: PoolClient, count: number) {
  const migrations = await loadApplicationMigrations(), before = migrations.slice(0, count);
  await initializeApplicationSchema(client, before, before.map(row => row.sql).join("\n"));
  await client.query(`INSERT INTO services(id,name) VALUES('svc_migration','Preserved service');
    INSERT INTO audit_logs(actor,action,resource_type,details) VALUES('migration','retained','service','{"retained":true}');
    INSERT INTO worker_heartbeats(worker_id,last_seen_at) VALUES('old-live',clock_timestamp()),('old-stale',clock_timestamp()-interval '1 day')`);
  return {
    migrations,
    before,
    business: (
      await client.query("SELECT to_jsonb(s)-'suppression_management_allowed' AS fact FROM services s ORDER BY id")
    ).rows,
  };
}
describe("worker groups and revocable session upgrades", () => {
  it("retains old heartbeat facts without claiming old workers cover new execution groups", async () => isolated(async client => {
    const { business } = await previous(client, 12);
    const facts = (await client.query("SELECT worker_id,last_seen_at FROM worker_heartbeats ORDER BY worker_id")).rows;
    expect(await initializeDatabase(client)).toBe("upgraded");
    expect((await client.query("SELECT worker_id,last_seen_at FROM worker_heartbeats ORDER BY worker_id")).rows).toEqual(facts);
    expect((await client.query("SELECT groups FROM worker_heartbeats")).rows.every(row => row.groups.length === 0)).toBe(true);
    expect((await client.query("SELECT DISTINCT unnest(groups) AS name FROM worker_heartbeats WHERE last_seen_at>clock_timestamp()-interval '45 seconds'")).rows).toEqual([]);
    await client.query("UPDATE worker_heartbeats SET groups=ARRAY['delivery','maintenance'] WHERE worker_id='old-live'");
    await client.query("UPDATE worker_heartbeats SET groups=ARRAY['events'] WHERE worker_id='old-stale'");
    expect((await client.query("SELECT DISTINCT unnest(groups) AS name FROM worker_heartbeats WHERE last_seen_at>clock_timestamp()-interval '45 seconds' ORDER BY name")).rows).toEqual([{ name: "delivery" }, { name: "maintenance" }]);
    expect(
      (await client.query("SELECT to_jsonb(s)-'suppression_management_allowed' AS fact FROM services s ORDER BY id"))
        .rows,
    ).toEqual(business);
    expect(await initializeDatabase(client)).toBe("validated");
  }));
  it("creates empty session registry on populated installation and preserves new revocations through repeated setup", async () => isolated(async client => {
    const { business } = await previous(client, 13);
    const audit = (await client.query("SELECT * FROM audit_logs")).rows;
    expect(await initializeDatabase(client)).toBe("upgraded");
    expect((await client.query("SELECT * FROM admin_sessions")).rows).toEqual([]);
    await client.query("INSERT INTO admin_sessions(id,subject,expires_at) VALUES('session-keep','admin@example.test',clock_timestamp()+interval '1 hour'),('session-revoke','admin@example.test',clock_timestamp()+interval '1 hour')");
    await client.query("DELETE FROM admin_sessions WHERE id='session-revoke'");
    expect(await initializeDatabase(client)).toBe("validated");
    expect((await client.query("SELECT id FROM admin_sessions ORDER BY id")).rows).toEqual([{ id: "session-keep" }]);
    expect((await client.query("SELECT * FROM audit_logs")).rows).toEqual(audit);
    expect(
      (await client.query("SELECT to_jsonb(s)-'suppression_management_allowed' AS fact FROM services s ORDER BY id"))
        .rows,
    ).toEqual(business);
  }));
  it.each([12, 13])("rolls back partial migration %s without changing historical facts or journal", async count => isolated(async client => {
    const { before, migrations, business } = await previous(client, count);
    const journal = (await client.query("SELECT * FROM envoy_meta.migrations ORDER BY file")).rows;
    const heartbeats = (await client.query("SELECT to_jsonb(w) AS fact FROM worker_heartbeats w ORDER BY worker_id")).rows;
    const failing = [...before, { ...migrations[count], sql: migrations[count].sql + "\nSELECT nonexistent_workers_sessions_upgrade_function();" }];
    await expect(initializeApplicationSchema(client, failing, before.map(row => row.sql).join("\n"))).rejects.toThrow("nonexistent_workers_sessions_upgrade_function");
    expect((await client.query("SELECT * FROM envoy_meta.migrations ORDER BY file")).rows).toEqual(journal);
    expect((await client.query("SELECT to_jsonb(w) AS fact FROM worker_heartbeats w ORDER BY worker_id")).rows).toEqual(heartbeats);
    expect(
      (await client.query("SELECT to_jsonb(s)-'suppression_management_allowed' AS fact FROM services s ORDER BY id"))
        .rows,
    ).toEqual(business);
    if(count === 12) expect((await client.query("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND table_name='worker_heartbeats' AND column_name='groups'")).rows[0].n).toBe(0);
    else expect((await client.query("SELECT to_regclass('admin_sessions') AS name")).rows[0].name).toBeNull();
    expect(await initializeDatabase(client)).toBe("upgraded");
  }));
});
