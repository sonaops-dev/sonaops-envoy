import { it,expect } from "vitest";
import { db,query } from "@/platform/database";
import { callbackRepository } from "@/modules/callbacks/infrastructure/callback.repository";
it("rejects old callback completions after the dead-letter budget is reset",async()=>{
 const id="generation_"+crypto.randomUUID(),repository=callbackRepository(db());
 await query(`INSERT INTO callback_deliveries(id,endpoint_id,event_type,payload)
 VALUES($1,'cb_atlas_local','email.delivered','{}')`,[id]);
 try {
  const first=await repository.claim(id);
  expect(first?.attempt).toBe(1);
  await query("UPDATE callback_deliveries SET status='dead_letter',updated_at=now()-interval '3 minutes' WHERE id=$1",[id]);
  expect(await repository.resetDeadLetters({deliveryId:id})).toEqual([id]);
  const second=await repository.claim(id);
  expect(second?.attempt).toBe(1);
  expect(BigInt(second!.generation)).toBeGreaterThan(BigInt(first!.generation));
  expect(await repository.currentDispatch(id,first!.generation)).toBeNull();
  await repository.markDelivered(id,first!.generation,200);
  expect(await repository.recordFailure(id,first!.generation,{dead:true,delaySeconds:0,message:"late failure",responseCode:503})).toBeNull();
  expect((await query("SELECT status,last_error,claim_generation FROM callback_deliveries WHERE id=$1",[id])).rows[0]).toEqual({
    status:"delivering",last_error:null,claim_generation:second!.generation,
  });
  await repository.markDelivered(id,second!.generation,200);
  expect((await query("SELECT status FROM callback_deliveries WHERE id=$1",[id])).rows[0].status).toBe("delivered");
 }finally{await query("DELETE FROM callback_deliveries WHERE id=$1",[id]);}
});
