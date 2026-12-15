import { afterAll, describe, expect, it, vi } from "vitest";
import { query } from "@/platform/database";
import { runRetention, retentionOptions } from "@/platform/retention/public";
vi.mock("@/platform/outbox/public", () => ({ publishedOutboxJobSettled: vi.fn().mockResolvedValue(true) }));
import { publishedOutboxJobSettled } from "@/platform/outbox/public";
const prefix = `archive_${crypto.randomUUID()}`;
const ids: string[] = [];
afterAll(async () => {
  await query("DELETE FROM outbox_events WHERE id=ANY($1::text[])", [ids]);
  await query("DELETE FROM outbox_event_archive WHERE id=ANY($1::text[])", [ids]);
  await query("DELETE FROM callback_deliveries WHERE id=ANY($1::text[])", [ids]);
  await query("DELETE FROM messages WHERE id LIKE $1", [`${prefix}%`]);
});
async function callback(name: string, status = "delivered", publication = "published") {
  const id = `${prefix}_${name}`; ids.push(id);
  await query("INSERT INTO callback_deliveries(id,endpoint_id,event_type,payload,status) VALUES($1,'cb_atlas_local','endpoint.test','{}',$2)", [id,status]);
  await query("INSERT INTO outbox_events(id,aggregate_type,aggregate_id,event_type,payload,status,created_at,available_at,published_at,attempt_count) VALUES($1,'callback',$1,'callback.requested',jsonb_build_object('callbackDeliveryId',$1::text),$2,clock_timestamp()-interval '90 days',clock_timestamp()-interval '90 days',clock_timestamp()-interval '60 days',3)", [id,publication]);
  return id;
}
const options = (apply: boolean) => ({ apply, batchSize: 1000, days: { outboxArchive: 30 } });
describe("published outbox archival", () => {
  it("defaults to disabled, previews bounded eligible work and preserves complete original facts atomically", async () => {
    expect(retentionOptions({}).days.outboxArchive).toBeUndefined();
    const id = await callback("completed");
    const original = (await query("SELECT to_jsonb(o) AS fact FROM outbox_events o WHERE id=$1", [id])).rows[0].fact;
    const preview = await runRetention(options(false));
    expect(preview.outboxArchive).toMatchObject({ enabled: true, eligible: 1, applied: 0, failed: 0 });
    expect((await query("SELECT id FROM outbox_events WHERE id=$1", [id])).rowCount).toBe(1);
    const result = await runRetention(options(true));
    expect(result.outboxArchive.applied).toBe(1);
    expect((await query("SELECT id FROM outbox_events WHERE id=$1", [id])).rowCount).toBe(0);
    expect((await query("SELECT original FROM outbox_event_archive WHERE id=$1", [id])).rows[0].original).toEqual(original);
    expect((await runRetention(options(true))).outboxArchive.applied).toBe(0);
  });
  it("retains pending, failed, dead letters, claims, active jobs and nonterminal or unknown attempts", async () => {
    const pending=await callback("pending","delivered","pending"),failed=await callback("failed","delivered","failed"),dead=await callback("dead","dead_letter"),delivering=await callback("delivering","delivering"),claim=await callback("claim"),active=await callback("active");
    await query("UPDATE outbox_events SET lease_token='live',lease_expires_at=clock_timestamp()+interval '1 hour' WHERE id=$1",[claim]);
    vi.mocked(publishedOutboxJobSettled).mockImplementation(async (_type,id) => id!==active);
    const sub=`${prefix}_unknown`; ids.push(sub);
    await query("INSERT INTO messages(id,service_id,sending_domain_id,sender_snapshot,idempotency_key,payload_hash,recipient_count,subject,text_body,message_category) VALUES($1,'svc_atlas_auth','sd_atlas','{}',$1,'hash',1,'subject','body','security')",[sub]);
    await query("INSERT INTO submissions(id,message_id,status) VALUES($1,$1,'unknown')",[sub]);
    await query("INSERT INTO outbox_events(id,aggregate_type,aggregate_id,event_type,payload,status,published_at) VALUES($1,'submission',$1,'submission.requested','{}','published',clock_timestamp()-interval '60 days')",[sub]);
    expect((await runRetention(options(true))).outboxArchive.applied).toBe(0);
    expect((await query("SELECT id FROM outbox_events WHERE id=ANY($1::text[])",[[pending,failed,dead,delivering,claim,active,sub]])).rowCount).toBe(7);
    vi.mocked(publishedOutboxJobSettled).mockResolvedValue(true);
  });
  it("keeps the active row if the archive insertion fails", async () => {
    const id=await callback("collision");
    await query("INSERT INTO outbox_event_archive(id,original) VALUES($1,'{}')",[id]);
    const result=await runRetention(options(true));
    expect(result.outboxArchive.failed).toBe(1);
    expect((await query("SELECT id FROM outbox_events WHERE id=$1",[id])).rowCount).toBe(1);
    expect((await query("SELECT original FROM outbox_event_archive WHERE id=$1",[id])).rows[0].original).toEqual({});
  });
});
