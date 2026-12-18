import { attachmentUsage } from "@/modules/attachments/public";
import { readAdminInboundDetail } from "@/modules/inbound/public";
import { getAdminSession } from "@/server/admin-auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await getAdminSession()))
    return Response.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
  const { id } = await context.params;
  const detail = await readAdminInboundDetail(id);
  if (!detail)
    return Response.json(
      { error: { code: "INBOUND_NOT_FOUND" } },
      { status: 404 },
    );
  const { message, attachments } = detail;
  return Response.json(
    {
      ...message,
      attachments: attachments.map((file) => {
        const usage = attachmentUsage(
          !file.content_purged_at,
          file.sha256,
          file.safety,
          "inbound",
        );
        return {
          ...file,
          usage,
          downloadable: message.status === "ready" && usage.canDownload,
        };
      }),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
