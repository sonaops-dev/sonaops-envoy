import { afterAll, expect, it } from "vitest";
import { createId } from "@/platform/ids";
import { db, query } from "@/platform/database";
import { createEventsRepository } from "@/modules/outbound/infrastructure/events.repository";

const ids: string[] = [];
afterAll(async () => { await query("DELETE FROM raw_provider_events WHERE id=ANY($1::text[])", [ids]); await db().end(); });
it("fences every terminal and retry write from an expired provider processor", async () => {
  const id = createId("raw"); ids.push(id);
  await query(`INSERT INTO raw_provider_events(id,provider_account_id,webhook_endpoint_id,native_type,signature_valid,replay_valid,headers,verification)
    VALUES($1,'pa_mock','pwe_mock','email.delivered',true,true,'{}','{}')`, [id]);
  const repository = createEventsRepository(db());
  const first = (await repository.claimProviderEvent({ rawEventId: id })).rows[0];
  expect(first.processing_attempt_count).toBe(1);
  await query("UPDATE raw_provider_events SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=$1", [id]);
  const second = (await repository.claimProviderEvent({ rawEventId: id })).rows[0];
  expect(second.processing_attempt_count).toBe(2);
  const stale = { id, generation: first.claim_generation };
  expect((await repository.saveNormalizedFacts({ ...stale, factsJson: "[]" })).rowCount).toBe(0);
  expect((await repository.completeProviderEvent(stale)).rowCount).toBe(0);
  expect((await repository.lockProviderReceipt(stale)).rowCount).toBe(0);
  expect((await repository.rejectInboundReceipt({ ...stale, message: "Inbound event processing was rejected." })).rowCount).toBe(0);
  expect((await repository.deferProviderEvent({ ...stale, message: "Provider event processing failed; durable verified receipt/facts retained for retry." })).rowCount).toBe(0);
  expect((await repository.completeAndPurgeProviderReceipt(stale)).rowCount).toBe(0);
  const row=(await query("SELECT processed_at,raw_payload_purged_at,normalized_events,processing_error FROM raw_provider_events WHERE id=$1", [id])).rows[0];
  expect(row).toEqual({ processed_at: null, raw_payload_purged_at: null, normalized_events: null, processing_error: null });
  expect((await repository.saveNormalizedFacts({ id, generation: second.claim_generation, factsJson: "[]" })).rowCount).toBe(1);
  expect((await repository.completeAndPurgeProviderReceipt({ id, generation: second.claim_generation })).rowCount).toBe(1);
});

it("locks messages before raw receipts and rechecks the lease after the wait", async () => {
  const { acceptMessage,prepareSubmission,markAccepted,applyCanonicalEvent }=await import("@/modules/outbound/public");
  const { createMessageSchema }=await import("@/lib/contracts");
  const accepted=await acceptMessage({
    identity:{serviceId:"svc_atlas_auth",serviceName:"Atlas Auth",rateLimitPerMinute:600},
    idempotencyKey:createId("lock-order"),
    input:createMessageSchema.parse({from:{email:"security@mail.atlas.test"},to:[{email:"lock-order@example.test"}],subject:"Lock order",text:"Body"}),
  });
  const messageId=accepted.message.id;
  const submission=(await query("SELECT id FROM submissions WHERE message_id=$1",[messageId])).rows[0].id;
  const prepared=await prepareSubmission(submission);
  if(!prepared || "reconcileAttemptId" in prepared)throw new Error("Expected prepared attempt");
  const externalId=createId("external");
  await markAccepted(prepared.attemptId,externalId);
  const id=createId("raw");ids.push(id);
  await query(`INSERT INTO raw_provider_events(id,provider_account_id,webhook_endpoint_id,native_type,signature_valid,replay_valid,headers,verification)
    VALUES($1,'pa_mock','pwe_mock','email.delivered',true,true,'{}','{}')`,[id]);
  const raw=(await createEventsRepository(db()).claimProviderEvent({rawEventId:id})).rows[0];
  const holder=await db().connect();
  let apply:Promise<boolean>|undefined;
  try {
    await holder.query("BEGIN");
    await holder.query("SELECT id FROM messages WHERE id=$1 FOR UPDATE",[messageId]);
    apply=applyCanonicalEvent("pa_mock",id,{id:createId("event"),externalMessageId:externalId,type:"delivered",recipient:"lock-order@example.test",occurredAt:new Date(),metadata:{}},raw.claim_generation);
    const {vi}=await import("vitest");
    await vi.waitFor(async()=>{
      const waiting=await query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database()
        AND wait_event_type='Lock' AND query LIKE 'SELECT id FROM messages WHERE id=%'`);
      expect(waiting.rows[0].n).toBeGreaterThan(0);
    });
    // The worker waiting on this message must not already hold the raw receipt.
    await holder.query("SELECT id FROM raw_provider_events WHERE id=$1 FOR UPDATE NOWAIT",[id]);
    await holder.query("UPDATE raw_provider_events SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=$1",[id]);
    await holder.query("COMMIT");
    expect(await apply).toBe(true);
    expect((await query("SELECT lifecycle_status FROM deliveries WHERE message_id=$1",[messageId])).rows[0].lifecycle_status).toBe("accepted");
  }finally{
    await holder.query("ROLLBACK");holder.release();await apply;
    await query("DELETE FROM outbox_events WHERE aggregate_id=$1 OR aggregate_id IN(SELECT id FROM callback_deliveries WHERE payload#>>'{data,messageId}'=$2)",[submission,messageId]);
    await query("DELETE FROM callback_deliveries WHERE payload#>>'{data,messageId}'=$1",[messageId]);
    await query("DELETE FROM messages WHERE id=$1",[messageId]);
  }
});

it("keeps generation monotonic when an administrator resets the processing budget", async () => {
  const { transaction }=await import("@/platform/database");
  const { inboundManagementRepository }=await import("@/modules/inbound/infrastructure/management.repository");
  const id=createId("raw");ids.push(id);
  await query(`INSERT INTO raw_provider_events(id,provider_account_id,webhook_endpoint_id,native_type,signature_valid,replay_valid,headers,verification)
    VALUES($1,'pa_mock','pwe_mock','email.delivered',true,true,'{}','{}')`,[id]);
  const repository=createEventsRepository(db());
  const first=(await repository.claimProviderEvent({rawEventId:id})).rows[0];
  expect(await transaction(client=>inboundManagementRepository(client).resetRaw(id))).toBe(true);
  const second=(await repository.claimProviderEvent({rawEventId:id})).rows[0];
  expect(first.processing_attempt_count).toBe(1);expect(second.processing_attempt_count).toBe(1);
  expect(BigInt(second.claim_generation)).toBeGreaterThan(BigInt(first.claim_generation));
  const stale={id,generation:first.claim_generation};
  expect((await repository.completeProviderEvent(stale)).rowCount).toBe(0);
  expect((await repository.saveNormalizedFacts({...stale,factsJson:"[]"})).rowCount).toBe(0);
  expect((await repository.rejectInboundReceipt({...stale,message:"Inbound event processing was rejected."})).rowCount).toBe(0);
  expect((await repository.deferProviderEvent({...stale,message:"Provider event processing failed; durable verified receipt/facts retained for retry."})).rowCount).toBe(0);
  expect((await repository.completeAndPurgeProviderReceipt(stale)).rowCount).toBe(0);
  expect((await repository.completeProviderEvent({id,generation:second.claim_generation})).rowCount).toBe(1);
});
