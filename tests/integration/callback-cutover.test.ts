import { afterAll, expect, it } from "vitest";
import { db, query } from "@/platform/database";
import { createId } from "@/platform/ids";
import { previewCallbackCutover, applyCallbackCutover } from "@/modules/callbacks/infrastructure/cutover.repository";

const ids: string[] = [];
afterAll(async () => {
  await query("DELETE FROM callback_deliveries WHERE id=ANY($1::text[])", [ids]);
  await db().end();
});
it("requires a reconciled unchanged manifest and preserves old payload while ending delivery", async () => {
  const id = createId("cbx"); ids.push(id);
  const payload = { id: createId("event"), apiVersion: "2026-09-01", type: "inbound.received", data: { subject: "old retained evidence" } };
  await query("INSERT INTO callback_deliveries(id,endpoint_id,event_type,payload) VALUES ($1,'cb_atlas_local','inbound.received',$2)", [id, payload]);
  const preview = await previewCallbackCutover();
  expect(preview.inventory.some(row => row.id === id)).toBe(true);
  await expect(applyCallbackCutover(preview.manifest, "operator")).rejects.toThrow();
  expect((await query("SELECT status FROM callback_deliveries WHERE id=$1", [id])).rows[0].status).toBe("pending");
  const manifest = { ...preview.manifest, rows: preview.manifest.rows.map(row => ({ ...row, resolution: "Snapshot and event history reconciled at release boundary" })) };
  await query("UPDATE callback_deliveries SET attempt_count=1 WHERE id=$1", [id]);
  await expect(applyCallbackCutover(manifest, "operator")).rejects.toThrow("inventory changed");
  const fresh = await previewCallbackCutover();
  const acknowledged = { ...fresh.manifest, rows: fresh.manifest.rows.map(row => ({ ...row, resolution: "Reconciled with consumer checkpoint" })) };
  const result = await applyCallbackCutover(acknowledged, "operator");
  expect(result.terminated).toBeGreaterThanOrEqual(1);
  expect(await applyCallbackCutover(acknowledged, "operator")).toEqual(result);
  const stored = (await query("SELECT status,payload FROM callback_deliveries WHERE id=$1", [id])).rows[0];
  expect(stored).toEqual({ status: "terminated", payload });
  const audit = (await query("SELECT details FROM audit_logs WHERE resource_id=$1 AND action='callback_delivery.contract_cutover'", [id])).rows[0];
  expect(audit.details).toMatchObject({ priorStatus: "pending", resolution: "Reconciled with consumer checkpoint" });
});
it("refuses an active callback lease without changing state", async () => {
  const id=createId("cbx");ids.push(id);
  await query("INSERT INTO callback_deliveries(id,endpoint_id,event_type,payload,status) VALUES ($1,'cb_atlas_local','endpoint.test','{}','delivering')", [id]);
  const snapshot=await previewCallbackCutover();
  await expect(applyCallbackCutover({ ...snapshot.manifest, rows:snapshot.manifest.rows.map(row=>({...row,resolution:"checked"}))},"operator")).rejects.toThrow("in-flight");
  expect((await query("SELECT status FROM callback_deliveries WHERE id=$1",[id])).rows[0].status).toBe("delivering");
});
