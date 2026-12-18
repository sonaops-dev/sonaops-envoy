import { ClientMessages } from "@/i18n/client-boundary";
import { connection } from "next/server";
import { DashboardOverview } from "@/features/outbound/delivery-chart";
import { dashboardData } from "@/server/admin-queries";

export default async function OverviewPage() {
  await connection();
  const data = await dashboardData();

  return (
    <ClientMessages
      namespaces={[
        "common",
        "outbound",
        "operations",
        "status",
        "diagnosticReason",
        "diagnosticClass",
        "diagnosticDetail",
        "deliveryState",
        "retryState",
      ]}
    >
      <DashboardOverview
        health={data.health}
        recent={data.recent}
        setup={data.setup}
        stats={data.stats}
        trend={data.trend}
      />
    </ClientMessages>
  );
}
