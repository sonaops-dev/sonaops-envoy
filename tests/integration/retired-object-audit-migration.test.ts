import { randomUUID } from "node:crypto";
import { Client, Pool, type PoolClient } from "pg";
import { expect, it } from "vitest";
import { initializeApplicationSchema, initializeDatabase } from "@/platform/database/initialization";
import { loadApplicationMigrations } from "../../db/migrations";

async function isolated(work:(client:PoolClient)=>Promise<void>) {
  const adminUrl=process.env.TEST_DATABASE_ADMIN_URL!,name="envoy_retired_upgrade_"+randomUUID().replaceAll("-","");
  const admin=new Client({connectionString:adminUrl});await admin.connect();await admin.query(`CREATE DATABASE "${name}"`);
  const url=new URL(adminUrl);url.pathname="/"+name;
  const pool=new Pool({connectionString:url.toString()}),client=await pool.connect();
  try {await work(client);}finally{
    const disconnected=new Promise<void>(resolve=>client.once("end",resolve));client.release(true);
    await pool.end();await disconnected;await admin.query(`DROP DATABASE "${name}"`);await admin.end();
  }
}
it("preserves retirement facts, schedules daily audits, validates replay and rolls back a failed upgrade",async()=>{
  await isolated(async client=>{
    const migrations=await loadApplicationMigrations(),prior=migrations.slice(0,15),snapshot=prior.map(m=>m.sql).join("\n");
    await initializeApplicationSchema(client,prior,snapshot);
    await client.query("INSERT INTO retired_object_keys(object_key,retired_at) VALUES('retired-key','2026-01-01Z')");
    const failing=[...prior,{...migrations[15],sql:migrations[15].sql+"\nSELECT missing_retired_upgrade_function();"}];
    await expect(initializeApplicationSchema(client,failing,snapshot)).rejects.toThrow("missing_retired_upgrade_function");
    expect((await client.query("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name='retired_object_keys' AND column_name='next_check_at'")).rows[0].n).toBe(0);
    expect((await client.query("SELECT retired_at FROM retired_object_keys WHERE object_key='retired-key'")).rows[0].retired_at.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(await initializeDatabase(client)).toBe("upgraded");
    expect((await client.query("SELECT next_check_at>clock_timestamp() AS future FROM retired_object_keys WHERE object_key='retired-key'")).rows[0].future).toBe(true);
    expect(await initializeDatabase(client)).toBe("validated");
  });
});
