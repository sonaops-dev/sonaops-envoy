import { Client } from "pg";
import { afterAll, describe, expect, it, vi } from "vitest";
import { acceptMessage, listMessages } from "@/modules/outbound/public";
import { createMessageSchema } from "@/lib/contracts";
import { query } from "@/platform/database";
import { inboundReceivedEventSchema, callbackEventSchema } from "@/contracts/callbacks";

const identity = { serviceId: "svc_atlas_auth", serviceName: "Atlas Auth", rateLimitPerMinute: 600 };
const prefix = crypto.randomUUID();
const ids: string[] = [];
const input = (count: number) => createMessageSchema.parse({ from: { email: "security@mail.atlas.test" }, to: Array.from({ length: count }, (_, index) => ({ email: `batch-${prefix}-${index}@example.test`, name: `Recipient ${index}` })), subject: "Batch acceptance", text: "Content" });

afterAll(async () => {
  await query("DELETE FROM outbox_events WHERE aggregate_id IN(SELECT id FROM submissions WHERE message_id=ANY($1::text[])) OR aggregate_id IN(SELECT id FROM callback_deliveries WHERE payload#>>'{data,messageId}'=ANY($1::text[]))", [ids]);
  await query("DELETE FROM callback_deliveries WHERE payload#>>'{data,messageId}'=ANY($1::text[])", [ids]);
  await query("DELETE FROM messages WHERE id=ANY($1::text[])", [ids]);
  await query("DELETE FROM suppressions WHERE email_normalized LIKE $1", [`batch-${prefix}%`]);
});

describe("set-based message acceptance", () => {
  it("bounds database calls independently of recipient count and records every stream event", async () => {
    const counts: number[] = [];
    for (const count of [1, 10, 50]) {
      const spy = vi.spyOn(Client.prototype, "query");
      let id: string;
      try {
        const result = await acceptMessage({ identity, input: input(count), idempotencyKey: crypto.randomUUID() });
        id = result.message.id;
        ids.push(id);
        counts.push(spy.mock.calls.length);
      } finally { spy.mockRestore(); }
      const deliveries = (await query("SELECT * FROM deliveries WHERE message_id=$1", [id])).rows;
      expect(deliveries).toHaveLength(count);
      expect(deliveries.every(row => row.current_submission_id && row.lifecycle_status === "queued" && row.compliance_status === "clean")).toBe(true);
      const events = (await query("SELECT e.*,c.position FROM delivery_events e JOIN deliveries d ON d.id=e.delivery_id JOIN outbound_changes c ON c.id=e.id WHERE d.message_id=$1 ORDER BY c.position", [id])).rows;
      expect(events).toHaveLength(count);
      expect(events.every(row => row.event_type === "queued" && row.canonical_payload.metadata && row.source_key.startsWith(`message:${id}:`))).toBe(true);
      expect(new Set(events.map(row => row.position)).size).toBe(count);
    }
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts).toEqual([counts[0], counts[0], counts[0]]);
    expect(Math.max(...counts)).toBeLessThan(25);
    console.info("Acceptance database calls for 1/10/50 recipients", counts);
  });

  it("reads list summaries without loading persisted bodies or encrypted content", async () => {
    const result = await acceptMessage({ identity, input: { ...input(1), text: "large-body-marker".repeat(5000) }, idempotencyKey: crypto.randomUUID() });
    ids.push(result.message.id);
    const spy = vi.spyOn(Client.prototype, "query");
    try {
      const page = await listMessages(identity.serviceId, { limit: 100 });
      expect(page.data.some(row => row.id === result.message.id)).toBe(true);
      const summaries = spy.mock.calls.filter(([sql]) => typeof sql === "string" && sql.includes("AS cursor_at"));
      expect(summaries).toHaveLength(1);
      expect(summaries[0][0]).not.toMatch(/m\.\*|html_body|text_body|sensitive_content|attachment_snapshot/);
    } finally { spy.mockRestore(); }
  });

  it("preserves scoped suppression priority, roles, callbacks and transactional stream writes", async () => {
    const mail = input(1), email = mail.to[0].email;
    await query("INSERT INTO suppressions(id,scope_type,service_id,email_normalized,reason,source) VALUES($1,'service',$2,lower($3),'manual','test'),($4,'global',NULL,lower($3),'hard_bounce','test')", [crypto.randomUUID(), identity.serviceId, email, crypto.randomUUID()]);
    const result = await acceptMessage({ identity, input: { ...mail, to: [], bcc: mail.to }, idempotencyKey: crypto.randomUUID() });
    ids.push(result.message.id);
    const delivery = (await query("SELECT * FROM deliveries WHERE message_id=$1", [result.message.id])).rows[0];
    expect(delivery).toMatchObject({ lifecycle_status: "failed", compliance_status: "suppressed", recipient_role: "bcc", current_submission_id: null, diagnostic: { evidence: { suppressionReason: "HARD_BOUNCE" } } });
    const callbacks = (await query("SELECT c.payload,o.payload AS work FROM callback_deliveries c JOIN outbox_events o ON o.aggregate_id=c.id WHERE c.payload#>>'{data,messageId}'=$1", [result.message.id])).rows;
    expect(callbacks).toHaveLength(1);
    expect(callbackEventSchema.parse(callbacks[0].payload)).toMatchObject({ type: "email.suppressed", scope: "recipient", data: { deliveryId: delivery.id } });
    expect(inboundReceivedEventSchema.safeParse(callbacks[0].payload).success).toBe(false);
    const event = (await query("SELECT e.event_type,e.canonical_payload,c.id FROM delivery_events e JOIN outbound_changes c ON c.id=e.id WHERE e.delivery_id=$1", [delivery.id])).rows[0];
    expect(event.event_type).toBe("suppressed");
    expect(event.canonical_payload.metadata.diagnostic).toEqual(delivery.diagnostic);
    expect(callbacks[0].payload.id).toBe(event.id);
  });
});

it("notifies subscribed initial queued events with one immutable callback per recipient", async () => {
  const previous = (await query("SELECT subscribed_events FROM callback_endpoints WHERE id='cb_atlas_local'")).rows[0].subscribed_events;
  try {
    await query("UPDATE callback_endpoints SET subscribed_events=ARRAY['email.queued'] WHERE id='cb_atlas_local'");
    const mail=input(3); mail.to=mail.to.map(address=>({...address,email:"queued-"+address.email}));
    const result=await acceptMessage({identity,input:mail,idempotencyKey:crypto.randomUUID()});
    ids.push(result.message.id);
    const rows=(await query(`SELECT c.payload,c.delivery_event_id,e.delivery_id FROM callback_deliveries c
      JOIN delivery_events e ON e.id=c.delivery_event_id WHERE c.payload#>>'{data,messageId}'=$1`,[result.message.id])).rows;
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map(row=>row.payload.id)).size).toBe(3);
    for(const row of rows) {
      expect(callbackEventSchema.parse(row.payload)).toMatchObject({type:"email.queued",scope:"recipient",id:row.delivery_event_id,
        data:{messageId:result.message.id,deliveryId:row.delivery_id}});
    }
  } finally { await query("UPDATE callback_endpoints SET subscribed_events=$1 WHERE id='cb_atlas_local'",[previous]); }
});
