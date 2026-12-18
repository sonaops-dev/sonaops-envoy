import { ClientMessages } from "@/i18n/client-boundary";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DeliveryDetailView } from "@/features/outbound/delivery-detail-view";
import { getDeliveryDetail } from "@/server/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("pages.deliveryDetails") };
}

export default async function DeliveryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string }>;
}) {
  const detail = await getDeliveryDetail((await params).id);
  if (!detail) notFound();

  const requestedBack = (await searchParams).back;
  const back =
    requestedBack && /^\/emails(?:\?|$)/.test(requestedBack)
      ? requestedBack
      : "/emails";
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
        "retryReason",
        "event",
      ]}
    >
      <DeliveryDetailView detail={detail} back={back} />
    </ClientMessages>
  );
}
