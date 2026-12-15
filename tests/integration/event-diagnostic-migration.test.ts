import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Client, Pool, type PoolClient } from "pg";
import { expect, it } from "vitest";
import { loadApplicationMigrations } from "../../db/migrations";
import { initializeApplicationSchema } from "@/platform/database/initialization";
import { diagnostic } from "@/modules/outbound/domain/diagnostics";

async function isolated(work: (client: PoolClient) => Promise<void>) {
  const adminUrl=process.env.TEST_DATABASE_ADMIN_URL!, name="envoy_event_upgrade_"+randomUUID().replaceAll("-","");
  const admin=new Client({connectionString:adminUrl});await admin.connect();await admin.query(`CREATE DATABASE "${name}"`);
  const url=new URL(adminUrl);url.pathname="/"+name;
  const pool=new Pool({connectionString:url.toString()}),client=await pool.connect();
  try { await work(client); } finally {const disconnected=new Promise<void>(resolve=>client.once("end",resolve));client.release(true);await pool.end();await disconnected;await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);await admin.end();}
}
async function priorDatabase(client: PoolClient) {
  const migrations=await loadApplicationMigrations(),prior=migrations.slice(0,10);
  await initializeApplicationSchema(client,prior,prior.map(item=>item.sql).join("\n"));
  await client.query(`INSERT INTO services(id,name) VALUES('svc','Service');
    INSERT INTO sending_domains(id,domain) VALUES('domain','example.test');
    INSERT INTO messages(id,service_id,sending_domain_id,sender_snapshot,idempotency_key,payload_hash,recipient_count,subject,text_body,message_category)
      VALUES('message','svc','domain','{}','retained','hash',1,'subject','body','security');
    INSERT INTO deliveries(id,message_id,recipient_email,recipient_role) VALUES('delivery','message','receiver@example.test','to');
    INSERT INTO submissions(id,message_id) VALUES('submission','message');`);
  return migrations;
}
it("normalizes persisted event diagnostics once without changing source facts", async()=>{
  await isolated(async client=>{
    const migrations=await priorDatabase(client);
    const value=diagnostic("PROVIDER_UNAVAILABLE","SUBMISSION");
    const payload={sourceId:"source",diagnostic:value,metadata:{retained:"fact"},recipient:"receiver@example.test"};
    await client.query("INSERT INTO delivery_events(id,delivery_id,event_type,source_key,occurred_at,canonical_payload) VALUES('event','delivery','failed','source',now(),$1)",[payload]);
    await client.query("INSERT INTO submission_events(id,submission_id,event_type,source_key,occurred_at,canonical_payload) VALUES('submission_event','submission','failed','source',now(),$1)",[payload]);
    const snapshot=await readFile("db/schema.sql","utf8");
    expect(await initializeApplicationSchema(client,migrations,snapshot)).toBe("upgraded");
    for(const table of ["delivery_events","submission_events"]) {
      const rows=(await client.query(`SELECT canonical_payload FROM ${table}`)).rows;
      expect(rows[0].canonical_payload).toEqual({sourceId:"source",metadata:{retained:"fact",diagnostic:value},recipient:"receiver@example.test"});
    }
    expect(await initializeApplicationSchema(client,migrations,snapshot)).toBe("validated");
  });
});
it("rolls back on conflicting diagnostics without changing historical evidence", async()=>{
  await isolated(async client=>{
    const migrations=await priorDatabase(client);
    const payload={diagnostic:diagnostic("PROVIDER_UNAVAILABLE","SUBMISSION"),metadata:{diagnostic:diagnostic("PROVIDER_RATE_LIMITED","SUBMISSION")}};
    await client.query("INSERT INTO delivery_events(id,delivery_id,event_type,source_key,occurred_at,canonical_payload) VALUES('conflict','delivery','failed','source',now(),$1)",[payload]);
    await expect(initializeApplicationSchema(client,migrations,await readFile("db/schema.sql","utf8"))).rejects.toThrow("diagnostic conflict");
    expect((await client.query("SELECT canonical_payload FROM delivery_events WHERE id='conflict'")).rows[0].canonical_payload).toEqual(payload);
    expect((await client.query("SELECT count(*)::int AS count FROM envoy_meta.migrations")).rows[0].count).toBe(10);
  });
});
