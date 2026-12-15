import { afterAll, expect, it } from "vitest";
import { db, query } from "@/platform/database";
import { createMessageSchema } from "@/lib/contracts";
import { acceptMessage, prepareSubmission, markDeterminateFailure, markUnknown } from "@/modules/outbound/public";
import { createRoutingRepository } from "@/modules/outbound/infrastructure/routing.repository";

const messages:string[]=[];
afterAll(async()=>{
  await query("UPDATE provider_accounts SET quota=$1 WHERE id='pa_mock'",[{monthlyLimit:100000}]);
  await query("DELETE FROM messages WHERE id=ANY($1::text[])",[messages]);await db().end();
});
async function submission(recipients=1){
  const accepted=await acceptMessage({identity:{serviceId:"svc_atlas_auth",serviceName:"Atlas Auth",rateLimitPerMinute:600},idempotencyKey:crypto.randomUUID(),input:createMessageSchema.parse({from:{email:"sender@mail.atlas.test"},to:Array.from({length:recipients},(_,n)=>({email:`receiver${n}@example.test`})),subject:"usage",text:"test"})});
  messages.push(accepted.message.id);
  return (await query("SELECT id FROM submissions WHERE message_id=$1",[accepted.message.id])).rows[0].id as string;
}
async function assertOriginalUsage(){
  const original=(await query(`SELECT count(*) FILTER(WHERE a.started_at>=date_trunc('month',now()))::text AS monthly,
    count(*) FILTER(WHERE a.started_at>=date_trunc('day',now()))::text AS daily
    FROM submission_attempts a JOIN submission_deliveries sd ON sd.submission_id=a.submission_id
    WHERE a.provider_account_id='pa_mock' AND a.started_at>=date_trunc('month',now())
      AND a.status IN ('submitting','accepted','reconciled','unknown','reconciling')`)).rows[0];
  const counters=(await createRoutingRepository(db()).readAccountUsage({providerAccountId:"pa_mock"})).rows[0];
  expect(counters).toEqual(original);return counters;
}
it("matches original recipient reservations, releases definite rejection and retains uncertain capacity",async()=>{
  const before=await assertOriginalUsage(),id=await submission(2),attempt=await prepareSubmission(id);
  if(!attempt||"reconcileAttemptId" in attempt)throw new Error("Expected attempt");
  expect((await query("SELECT usage_recipient_count FROM submission_attempts WHERE id=$1",[attempt.attemptId])).rows[0].usage_recipient_count).toBe(2);
  expect((await assertOriginalUsage()).monthly).toBe(String(Number(before.monthly)+2));
  await markUnknown(attempt.attemptId,"lost response");expect((await assertOriginalUsage()).monthly).toBe(String(Number(before.monthly)+2));
  await query("UPDATE submission_attempts SET status='failed' WHERE id=$1",[attempt.attemptId]);expect((await assertOriginalUsage()).monthly).toBe(before.monthly);
  await expect(query("UPDATE submission_attempts SET usage_recipient_count=1 WHERE id=$1",[attempt.attemptId])).rejects.toThrow("immutable");
});
it("serializes quota reservations across simultaneous messages and allows released capacity to be reused",async()=>{
  const baseline=await assertOriginalUsage();
  await query("UPDATE provider_accounts SET quota=$1 WHERE id='pa_mock'",[{dailyLimit:Number(baseline.daily)+3}]);
  const ids=await Promise.all(Array.from({length:8},()=>submission()));
  const outcomes=await Promise.all(ids.map(id=>prepareSubmission(id)));
  const started=outcomes.filter((a):a is Exclude<typeof a,null|{reconcileAttemptId:string}>=>!!a&&!("reconcileAttemptId" in a));
  expect(started).toHaveLength(3);
  expect(Number((await assertOriginalUsage()).daily)).toBe(Number(baseline.daily)+3);
  await markDeterminateFailure(started[0].attemptId,{category:"provider",code:"PROVIDER_REJECTED",message:"rejected"},false);
  const deferred=ids.find(id=>!started.some(a=>a.submissionId===id))!;
  await query("UPDATE submissions SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=$1",[deferred]);
  const replacement=await prepareSubmission(deferred);
  expect(replacement&&!("reconcileAttemptId" in replacement)).toBe(true);
  expect(Number((await assertOriginalUsage()).daily)).toBe(Number(baseline.daily)+3);
});
