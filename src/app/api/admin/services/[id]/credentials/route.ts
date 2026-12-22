import { z } from "zod";
import { adminMutation, text } from '@/server/admin-mutation';
import { issueServiceCredential } from '@/modules/identity/public';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return adminMutation(request, async (body, actor) => {
    const scope = z.enum(["service", "reader"]).parse(body.scope);
    const result = await issueServiceCredential(text(body, "serviceId"), actor, scope);
    return { result, status: 201 };
  }, { serviceId: id });
}
