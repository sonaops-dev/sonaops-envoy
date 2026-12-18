import { ClientMessages } from "@/i18n/client-boundary";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { MessagesPageView } from "@/features/outbound/messages-page-view";
import { messageFilters } from "@/modules/admin/contracts";
import { listEmailPage } from "@/server/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("pages.messages") };
}

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    if (typeof value === "string") params.set(key, value);
  const filters = messageFilters(params);
  const page = await listEmailPage(filters);
  return (
    <ClientMessages
      namespaces={[
        "common",
        "outbound",
        "status",
        "diagnosticReason",
        "diagnosticClass",
        "diagnosticDetail",
        "deliveryState",
        "retryState",
      ]}
    >
      <MessagesPageView {...page} filters={filters} />
    </ClientMessages>
  );
}
