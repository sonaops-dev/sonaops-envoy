import { randomUUID } from "node:crypto";
import { Client, Pool, type PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import { initializeApplicationSchema, initializeDatabase } from "@/platform/database/initialization";
import { loadApplicationMigrations } from "../../db/migrations";

async function isolated(work: (client: PoolClient) => Promise<void>) {
  const adminUrl = process.env.TEST_DATABASE_ADMIN_URL!;
  const name = `envoy_generation_upgrade_${randomUUID().replaceAll("-", "")}`;
  const admin = new Client({ connectionString: adminUrl }); await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(adminUrl); url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString() }), client = await pool.connect();
  try { await work(client); }
  finally { const disconnected=new Promise<void>(resolve=>client.once("end",resolve)); client.release(true); await pool.end(); await disconnected; await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`); await admin.end(); }
}
async function previous(client: PoolClient) {
 const migrations=await loadApplicationMigrations(),old=migrations.slice(0,16);
 await initializeApplicationSchema(client,old,old.map(m=>m.sql).join("\n"));
 await client.query(`INSERT INTO services(id,name) VALUES('generation-service','Generation service');
  INSERT INTO provider_accounts(id,type,name,public_config) VALUES('provider','mock','Provider','{}');
  INSERT INTO provider_webhook_endpoints(id,provider_account_id,opaque_token) VALUES('webhook','provider','generation');
  INSERT INTO raw_provider_events(id,provider_account_id,webhook_endpoint_id,native_type,signature_valid,replay_valid,headers,processing_attempt_count)
    VALUES('raw','provider','webhook','email.delivered',true,true,'{}',4);
  INSERT INTO callback_endpoints(id,service_id,name,url,secret_ciphertext,encrypted_dek,key_version,subscribed_events)
    VALUES('endpoint','generation-service','Endpoint','https://example.test','cipher','dek','1','{email.delivered}');
  INSERT INTO callback_deliveries(id,endpoint_id,event_type,payload,status,attempt_count)
    VALUES('callback','endpoint','email.delivered','{}','retrying',5);`);
 return {migrations,old,before:await facts(client)};
}
async function facts(client: PoolClient,upgraded=false) {
 const exclude=upgraded ? "-'claim_generation'" : "";
 return (await client.query(`SELECT jsonb_build_object(
  'raw',(SELECT to_jsonb(r)${exclude} FROM raw_provider_events r WHERE id='raw'),
  'callback',(SELECT to_jsonb(c)${exclude} FROM callback_deliveries c WHERE id='callback')) AS facts`)).rows[0].facts;
}
describe("monotonic claim generation upgrades",()=>{
 it("seeds claim fences from existing attempt budgets without changing stored work",async()=>{
  await isolated(async client=>{
   const {before}=await previous(client);
   expect(await initializeDatabase(client)).toBe("upgraded");
   expect(await facts(client,true)).toEqual(before);
   expect((await client.query("SELECT claim_generation FROM raw_provider_events WHERE id='raw'")).rows[0].claim_generation).toBe("4");
   expect((await client.query("SELECT claim_generation FROM callback_deliveries WHERE id='callback'")).rows[0].claim_generation).toBe("5");
   expect(await initializeDatabase(client)).toBe("validated");
  });
 });
 it("rolls back new claim fences after late migration failure",async()=>{
  await isolated(async client=>{
   const {before,migrations,old}=await previous(client);
   const failing=[...old,{...migrations[16],sql:migrations[16].sql+"\nSELECT missing_generation_upgrade_function();"}];
   await expect(initializeApplicationSchema(client,failing,old.map(m=>m.sql).join("\n"))).rejects.toThrow("missing_generation_upgrade_function");
   expect(await facts(client)).toEqual(before);
   expect((await client.query("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND column_name='claim_generation'")).rows[0].n).toBe(0);
   expect(await initializeDatabase(client)).toBe("upgraded");
  });
 });
});
