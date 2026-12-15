import { randomUUID } from "node:crypto";
import { Client, Pool, type PoolClient } from "pg";
import { expect, it } from "vitest";
import { initializeApplicationSchema, initializeDatabase } from "@/platform/database/initialization";
import { loadApplicationMigrations } from "../../db/migrations";

async function isolated(work:(client:PoolClient)=>Promise<void>){
 const adminUrl=process.env.TEST_DATABASE_ADMIN_URL!,name="envoy_quota_upgrade_"+randomUUID().replaceAll("-","");
 const admin=new Client({connectionString:adminUrl});await admin.connect();await admin.query(`CREATE DATABASE "${name}"`);
 const url=new URL(adminUrl);url.pathname="/"+name;
 const pool=new Pool({connectionString:url.toString()}),client=await pool.connect();
 try{await work(client);}finally{const disconnected=new Promise<void>(resolve=>client.once("end",resolve));client.release(true);await pool.end();await disconnected;await admin.query(`DROP DATABASE "${name}"`);await admin.end();}
}
async function previous(client:PoolClient){
 const migrations=await loadApplicationMigrations(),prior=migrations.slice(0,18);
 await initializeApplicationSchema(client,prior,prior.map(m=>m.sql).join("\n"));
 await client.query(`INSERT INTO services(id,name) VALUES('service','Service');
  INSERT INTO sending_domains(id,domain) VALUES('domain','example.test');
  INSERT INTO provider_accounts(id,type,name,public_config) VALUES('account','mock','Account','{}'),('other','mock','Other','{}');
  INSERT INTO provider_identities(id,sending_domain_id,provider_account_id,status) VALUES('identity','domain','account','verified');
  INSERT INTO messages(id,service_id,sending_domain_id,sender_snapshot,idempotency_key,payload_hash,recipient_count,subject,text_body,message_category)
   VALUES('message','service','domain','{}','original-key','hash',2,'Subject','Body','security');
  INSERT INTO deliveries(id,message_id,recipient_email,recipient_role) VALUES('d1','message','one@example.test','to'),('d2','message','two@example.test','to');
  INSERT INTO submissions(id,message_id) VALUES('submission','message');
  INSERT INTO submission_deliveries(submission_id,delivery_id) VALUES('submission','d1'),('submission','d2');
  INSERT INTO submission_attempts(id,submission_id,attempt_number,provider_account_id,provider_identity_id,routing_snapshot,request_fingerprint,status,started_at)
   VALUES('old','submission',1,'account','identity','{}','hash','accepted','2026-11-30T23:59:00Z'),
    ('unknown','submission',2,'account','identity','{}','hash','unknown','2026-12-01T00:01:00Z'),
    ('failed','submission',3,'account','identity','{}','hash','failed','2026-12-01T00:02:00Z');`);
 return {migrations,prior};
}
async function assertCounts(client:PoolClient){
 const projected=(await client.query("SELECT provider_account_id,period_kind,period_start::text,recipient_count::text FROM provider_usage_counters WHERE recipient_count>0 ORDER BY 1,2,3")).rows;
 const original=(await client.query(`SELECT a.provider_account_id,p.kind AS period_kind,p.starts::text AS period_start,count(*)::text AS recipient_count
  FROM submission_attempts a JOIN submission_deliveries sd ON sd.submission_id=a.submission_id
  CROSS JOIN LATERAL(VALUES('day',(a.started_at AT TIME ZONE 'UTC')::date),('month',date_trunc('month',a.started_at AT TIME ZONE 'UTC')::date))p(kind,starts)
  WHERE a.status IN ('submitting','accepted','reconciled','unknown','reconciling') GROUP BY 1,2,3 ORDER BY 1,2,3`)).rows;
 expect(projected).toEqual(original);
}
it("seeds populated UTC periods and maintains counts through status, time, provider and cascade changes",async()=>{
 await isolated(async client=>{
  await previous(client);expect(await initializeDatabase(client)).toBe("upgraded");await assertCounts(client);
  expect((await client.query("SELECT DISTINCT usage_recipient_count FROM submission_attempts")).rows).toEqual([{usage_recipient_count:2}]);
  const original=(await client.query("SELECT sender_snapshot,idempotency_key,subject,text_body FROM messages WHERE id='message'")).rows[0];
  expect(original).toMatchObject({idempotency_key:"original-key",subject:"Subject",text_body:"Body"});
  expect(await initializeDatabase(client)).toBe("validated");
  await client.query("UPDATE submission_attempts SET status='failed' WHERE id='old'");await assertCounts(client);
  await client.query("UPDATE submission_attempts SET started_at='2027-01-01T00:00:00Z',provider_account_id='other' WHERE id='unknown'");await assertCounts(client);
  await client.query("UPDATE submission_attempts SET status='reconciling' WHERE id='failed'");await assertCounts(client);
  await expect(client.query("UPDATE submission_attempts SET usage_recipient_count=9 WHERE id='unknown'")).rejects.toThrow("immutable");
  await client.query("DELETE FROM messages WHERE id='message'");
  expect((await client.query("SELECT COALESCE(sum(recipient_count),0)::int AS remaining FROM provider_usage_counters")).rows[0].remaining).toBe(0);
 });
});
it("rolls back a failed populated counter migration and preserves its journal",async()=>{
 await isolated(async client=>{
  const {migrations,prior}=await previous(client);
  const failing=[...prior,{...migrations[18],sql:migrations[18].sql+"\nSELECT missing_quota_upgrade_function();"}];
  await expect(initializeApplicationSchema(client,failing,prior.map(m=>m.sql).join("\n"))).rejects.toThrow("missing_quota_upgrade_function");
  expect((await client.query("SELECT to_regclass('provider_usage_counters') AS table_name")).rows[0].table_name).toBeNull();
  expect((await client.query("SELECT count(*)::int AS n FROM envoy_meta.migrations")).rows[0].n).toBe(18);
  expect((await client.query("SELECT count(*)::int AS n FROM submission_attempts")).rows[0].n).toBe(3);
  expect(await initializeDatabase(client)).toBe("upgraded");await assertCounts(client);
 });
});
