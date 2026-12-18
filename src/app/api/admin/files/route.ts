import { MAX_FILE_BYTES } from "@/lib/contracts";
import { uploadOutboundFile } from "@/modules/attachments/public";
import { activeServiceExists } from "@/modules/identity/public";
import { getAdminSession } from "@/server/admin-auth";
import { readRequestBytes } from "@/server/request-body";
import {
  adminMutationFailure,
  type AdminFailure,
} from "@/server/admin-mutation-errors";

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session)
    return Response.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
  try {
    const serviceId = new URL(request.url).searchParams.get("serviceId");
    if (!(await activeServiceExists(serviceId)))
      return Response.json(
        { error: { code: "ACTIVE_SERVICE_REQUIRED" } },
        { status: 422 },
      );
    const fileName = decodeURIComponent(
      request.headers.get("x-file-name") ?? "",
    );
    const contentType =
      request.headers.get("content-type")?.split(";")[0] ??
      "application/octet-stream";
    const bytes = await readRequestBytes(request, MAX_FILE_BYTES);
    const result = await uploadOutboundFile(
      serviceId!,
      fileName,
      contentType,
      bytes,
      request.headers.get("x-sending-domain") ?? "",
    );
    return Response.json(result, { status: 201 });
  } catch (error) {
    const failure: AdminFailure =
      error instanceof URIError
        ? { status: 422, error: { code: "FILE_NAME_INVALID" } }
        : adminMutationFailure(error);
    return Response.json(
      {
        error: failure.error,
        ...(failure.fields ? { fields: failure.fields } : {}),
      },
      { status: failure.status },
    );
  }
}
