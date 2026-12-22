import { readMessageReceipt } from "@/modules/outbound/public";
import { apiProblem, serviceRoute } from "@/server/service-api";

export const GET = serviceRoute(async (request, identity) => {
  const key = request.headers.get("Idempotency-Key")?.trim();
  if (!key || key.length > 256) return apiProblem("Invalid idempotency key", 400);
  const receipt = await readMessageReceipt(identity.serviceId, key);
  return receipt
    ? Response.json(receipt)
    : apiProblem("Receipt unavailable", 404, undefined, undefined, "RECEIPT_UNAVAILABLE");
});
