import { checkDeliveryHealth } from "@/server/health";

export const runtime = "nodejs";
export async function GET() {
  try {
    await checkDeliveryHealth();
    return Response.json({ name: "envoy", status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ name: "envoy", status: "degraded" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
