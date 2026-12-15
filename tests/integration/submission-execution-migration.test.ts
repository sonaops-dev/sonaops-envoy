import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client, Pool, type PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import { initializeApplicationSchema, initializeDatabase } from "@/platform/database/initialization";
import { loadApplicationMigrations } from "../../db/migrations";

vi.setConfig({testTimeout:30_000});
async function isolated(work:(client:PoolClient)=>Promise<void>) {
  const adminUrl=process.env.TEST_DATABASE_ADMIN_URL!;
  const name=`envoy_execution_upgrade_${randomUUID().replaceAll("-","")}`;
  const admin=new Client({connectionString:adminUrl});await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  const url=new URL(adminUrl);url.pathname=`/${name}`;
  const pool=new Pool({connectionString:url.toString()});
  const client=await pool.connect();
  try {await work(client);}
  finally {const disconnected=new Promise<void>(resolve=>client.once("end",resolve));client.release(true);await pool.end();await disconnected;await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);await admin.end();}
}
describe("submission execution migration", () => {
  async function seed(client: PoolClient) {
    await client.query(`INSERT INTO services(id,name) VALUES('svc_due','Execution due');
      INSERT INTO sending_domains(id,domain) VALUES('sd_due','due.test');
      INSERT INTO messages(id,service_id,sending_domain_id,sender_snapshot,idempotency_key,payload_hash,recipient_count,subject,text_body,message_category)
      VALUES('msg_due','svc_due','sd_due','{}','retained-key','retained-hash',1,'Retained subject','Retained body','security');
      INSERT INTO submissions(id,message_id,status) VALUES('sub_due','msg_due','deferred');
      INSERT INTO outbox_events(id,aggregate_type,aggregate_id,event_type,payload,available_at)
        VALUES('out_due','submission','sub_due','submission.requested','{"submissionId":"sub_due"}',clock_timestamp()+interval '1 hour');`);
  }
  it("preserves populated schedules, message identity and repeated execution", async () => {
    await isolated(async client => {
      const migrations=await loadApplicationMigrations(), baseline=migrations.slice(0,9);
      await initializeApplicationSchema(client,baseline,baseline.map(row=>row.sql).join("\n"));
      await seed(client);
      await client.query(`INSERT INTO outbox_events(id,aggregate_type,aggregate_id,event_type,payload,available_at,created_at)
        VALUES('stale_due','submission','sub_due','submission.requested','{"submissionId":"sub_due"}',
          clock_timestamp()-interval '1 minute',clock_timestamp()-interval '1 day')`);
      const before=(await client.query("SELECT to_jsonb(m) AS fact FROM messages m WHERE id='msg_due'")).rows[0].fact;
      expect(await initializeDatabase(client)).toBe("upgraded");
      expect((await client.query("SELECT next_attempt_at=available_at AS retained FROM submissions s JOIN outbox_events o ON o.aggregate_id=s.id WHERE s.id='sub_due' AND o.id='out_due'")).rows[0].retained).toBe(true);
      expect((await client.query("SELECT to_jsonb(m) AS fact FROM messages m WHERE id='msg_due'")).rows[0].fact).toEqual(before);
      expect(await initializeDatabase(client)).toBe("validated");
    });
  });
  it("rolls back added columns, indexes and schedule backfill on late failure", async () => {
    await isolated(async client => {
      const migrations=await loadApplicationMigrations(), baseline=migrations.slice(0,9);
      await initializeApplicationSchema(client,baseline,baseline.map(row=>row.sql).join("\n")); await seed(client);
      const broken=[...baseline,{...migrations[9],sql:migrations[9].sql+"\nSELECT missing_execution_migration_function();"}];
      await expect(initializeApplicationSchema(client,broken,await readFile("db/schema.sql","utf8"))).rejects.toThrow("missing_execution_migration_function");
      expect((await client.query("SELECT count(*)::int AS count FROM information_schema.columns WHERE table_name='submissions' AND column_name='next_attempt_at'")).rows[0].count).toBe(0);
      expect((await client.query("SELECT to_regclass('outbox_aggregate_latest') AS value")).rows[0].value).toBeNull();
      expect(await initializeDatabase(client)).toBe("upgraded");
    });
  });
});
