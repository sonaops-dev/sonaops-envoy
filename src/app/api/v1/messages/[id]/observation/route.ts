import { readMessageObservation } from "@/modules/outbound/public";
import { apiProblem, serviceRoute } from "@/server/service-api";

export const GET = serviceRoute(async (_request, identity, context: { params: Promise<{ id: string }> }) => {
  const result = await readMessageObservation(identity.serviceId, (await context.params).id);
  return result ? Response.json(result) : apiProblem("Not found", 404);
});
