import { randomUUID } from "node:crypto";
import { Client, Pool, type PoolClient } from "pg";
import { describe, expect, it } from "vitest";
import { initializeApplicationSchema, initializeDatabase } from "@/platform/database/initialization";
import { loadApplicationMigrations } from "../../db/migrations";

async function isolated(work: (client: PoolClient) => Promise<void>) {
  const adminUrl = process.env.TEST_DATABASE_ADMIN_URL!;
  const name = `envoy_erasure_upgrade_${randomUUID().replaceAll("-", "")}`;
  const admin = new Client({ connectionString: adminUrl }); await admin.connect();
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(adminUrl); url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString() }), client = await pool.connect();
  try { await work(client); }
  finally { const disconnected=new Promise<void>(resolve=>client.once("end",resolve)); client.release(true); await pool.end(); await disconnected; await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`); await admin.end(); }
}
async function seed(client: PoolClient) {
  await client.query(`INSERT INTO services(id,name) VALUES('service','Kept service');
    INSERT INTO sending_domains(id,domain) VALUES('domain','example.test');
    INSERT INTO outbound_files(id,service_id,sending_domain_id,file_name,content_type,size_bytes,sha256,object_key)
      VALUES('exclusive','service','domain','secret.pdf','application/pdf',12,'sha','exclusive-key'),
      ('shared','service','domain','shared.pdf','application/pdf',12,'sha','shared-key');
    INSERT INTO messages(id,service_id,sending_domain_id,sender_snapshot,idempotency_key,payload_hash,recipient_count,subject,text_body,message_category,metadata,headers,provider_tags,attachment_snapshot,content_purged_at)
      VALUES('erased','service','domain','{"fromEmail":"sender@example.test"}','old-key','original-hash',1,'','', 'security','{"private":"secret"}','{"X-Private":"secret"}','{"private":"secret"}','[{"fileId":"exclusive"},{"fileId":"shared"}]','2026-01-01T00:00:00Z'),
      ('retained','service','domain','{"fromEmail":"sender@example.test"}','current-key','current-hash',1,'Retained','Retained','security','{}','{}','{}','[{"fileId":"shared"}]',NULL);
    INSERT INTO deliveries(id,message_id,recipient_email,recipient_role,lifecycle_status)
      VALUES('delivery','erased','recipient@example.test','to','delivered');
    INSERT INTO callback_endpoints(id,service_id,name,url,secret_ciphertext,encrypted_dek,key_version,subscribed_events)
      VALUES('endpoint','service','Endpoint','https://example.test/callback','cipher','dek','1','{email.delivered}');
    INSERT INTO delivery_events(id,delivery_id,event_type,source_key,occurred_at,canonical_payload)
      VALUES('event','delivery','delivered','source',now(),'{}');
    INSERT INTO callback_deliveries(id,endpoint_id,delivery_event_id,event_type,payload,status,last_error)
      VALUES('callback','endpoint','event','email.delivered','{"private":"secret"}','delivered','private echo');`);
}
async function initializePrevious(client: PoolClient) {
  const migrations = await loadApplicationMigrations(), previous = migrations.slice(0, 8);
  await initializeApplicationSchema(client, previous, previous.map(m => m.sql).join("\n"));
  await seed(client);
  return { migrations, previous };
}
describe("complete erasure of existing tombstones", () => {
  it("scrubs historical residues while preserving shared files, business facts and idempotency", async () => {
    await isolated(async client => {
      await initializePrevious(client);
      expect(await initializeDatabase(client)).toBe("upgraded");
      expect((await client.query("SELECT metadata,headers,provider_tags,attachment_snapshot,payload_hash,idempotency_key,content_purged_at FROM messages WHERE id='erased'")).rows[0]).toEqual({
        metadata: {}, headers: {}, provider_tags: {}, attachment_snapshot: [], payload_hash: "original-hash", idempotency_key: "old-key", content_purged_at: new Date("2026-01-01"),
      });
      expect((await client.query("SELECT subject,text_body FROM messages WHERE id='retained'")).rows[0]).toEqual({ subject: "Retained", text_body: "Retained" });
      expect((await client.query("SELECT object_key FROM pending_object_deletions")).rows).toEqual([{ object_key: "exclusive-key" }]);
      expect((await client.query("SELECT file_name,content_purged_at FROM outbound_files WHERE id='shared'")).rows[0]).toEqual({ file_name: "shared.pdf", content_purged_at: null });
      expect((await client.query("SELECT lifecycle_status FROM deliveries WHERE id='delivery'")).rows[0]).toEqual({ lifecycle_status: "delivered" });
      expect((await client.query("SELECT payload,last_error,status FROM callback_deliveries WHERE id='callback'")).rows[0]).toEqual({ payload: {}, last_error: null, status: "delivered" });
      expect(await initializeDatabase(client)).toBe("validated");
    });
  });
  it("rolls back deletion intents and field erasure on a late migration failure", async () => {
    await isolated(async client => {
      const { migrations, previous } = await initializePrevious(client);
      const before = (await client.query("SELECT to_jsonb(m) AS value FROM messages m WHERE id='erased'")).rows[0].value;
      const failing = [...previous, { ...migrations[8], sql: migrations[8].sql + "\nSELECT missing_erasure_function();" }];
      await expect(initializeApplicationSchema(client, failing, previous.map(m => m.sql).join("\n"))).rejects.toThrow("missing_erasure_function");
      expect((await client.query("SELECT to_jsonb(m) AS value FROM messages m WHERE id='erased'")).rows[0].value).toEqual(before);
      expect((await client.query("SELECT count(*)::int AS count FROM pending_object_deletions")).rows[0].count).toBe(0);
      expect((await client.query("SELECT count(*)::int AS count FROM envoy_meta.migrations")).rows[0].count).toBe(8);
      expect(await initializeDatabase(client)).toBe("upgraded");
    });
  });
});

it("captures old tombstoned storage references before dropping them",async()=>{
  await isolated(async client=>{
    await initializePrevious(client);
    await client.query(`INSERT INTO provider_accounts(id,type,name,public_config) VALUES('provider','mock','Provider','{}');
      INSERT INTO provider_webhook_endpoints(id,provider_account_id,opaque_token) VALUES('webhook','provider','endpoint');
      INSERT INTO inbound_messages(id,provider_account_id,from_email,to_emails,subject,status,received_at,raw_mime_object_key,content_purged_at)
      VALUES('inbound','provider','sender@example.test','{receiver@example.test}','', 'ready',now(),'retained-mime','2026-01-01Z');
      INSERT INTO inbound_attachments(id,inbound_message_id,file_name,content_type,size_bytes,object_key,sha256,content_purged_at)
      VALUES('attachment','inbound','secret-name','text/plain',1,'retained-attachment','sha','2026-01-01Z');
      INSERT INTO outbound_files(id,service_id,sending_domain_id,file_name,content_type,size_bytes,sha256,object_key,content_purged_at)
      VALUES('purged-file','service','domain','secret-name','text/plain',1,'sha','retained-file','2026-01-01Z');
      INSERT INTO raw_provider_events(id,provider_account_id,webhook_endpoint_id,native_type,signature_valid,replay_valid,headers,raw_object_key,verification,content_purged_at)
      VALUES('raw','provider','webhook','event',true,true,'{}','retained-raw','{"objectKey":"retained-receipt"}','2026-01-01Z');`);
    await initializeDatabase(client);
    expect((await client.query("SELECT raw_mime_object_key FROM inbound_messages WHERE id='inbound'")).rows[0].raw_mime_object_key).toBeNull();
    expect((await client.query("SELECT raw_object_key,verification FROM raw_provider_events WHERE id='raw'")).rows[0]).toEqual({raw_object_key:null,verification:{}});
    expect((await client.query("SELECT object_key FROM pending_object_deletions ORDER BY object_key")).rows.map(row=>row.object_key)).toEqual([
      "exclusive-key","retained-attachment","retained-file","retained-mime","retained-raw","retained-receipt"
    ]);
  });
});
