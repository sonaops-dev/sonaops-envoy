import { randomUUID } from "node:crypto";
import { Client, Pool, type PoolClient } from "pg";
import { expect, it, vi } from "vitest";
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
it("upgrades populated outbox records without moving them and rolls archive DDL back on failure", async () => isolated(async client => {
  const migrations=await loadApplicationMigrations(),before=migrations.slice(0,17);
  await initializeApplicationSchema(client,before,before.map(row=>row.sql).join("\n"));
  await client.query("INSERT INTO outbox_events(id,aggregate_type,aggregate_id,event_type,payload,status,attempt_count) VALUES('retain','callback','missing','callback.requested','{}','published',4)");
  const original=(await client.query("SELECT to_jsonb(o) AS fact FROM outbox_events o")).rows;
  const failing=[...before,{...migrations[17],sql:migrations[17].sql+"\nSELECT missing_archive_upgrade_function();"}];
  await expect(initializeApplicationSchema(client,failing,before.map(row=>row.sql).join("\n"))).rejects.toThrow("missing_archive_upgrade_function");
  expect((await client.query("SELECT to_regclass('outbox_event_archive') AS name")).rows[0].name).toBeNull();
  expect((await client.query("SELECT to_jsonb(o) AS fact FROM outbox_events o")).rows).toEqual(original);
  expect(await initializeDatabase(client)).toBe("upgraded");
  expect((await client.query("SELECT to_jsonb(o) AS fact FROM outbox_events o")).rows).toEqual(original);
  expect((await client.query("SELECT * FROM outbox_event_archive")).rowCount).toBe(0);
  expect(await initializeDatabase(client)).toBe("validated");
}));
