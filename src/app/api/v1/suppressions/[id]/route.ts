import { removeSuppression } from "@/modules/suppressions/public";
import { apiProblem, serviceRoute } from "@/server/service-api";

export const DELETE = serviceRoute(async (request, identity, context: { params: Promise<{ id: string }> }) => {
  const removed = await removeSuppression((await context.params).id, identity.serviceId);
  return removed ? new Response(null, { status: 204 }) : apiProblem("Not found", 404, "Suppression not found.");
});
