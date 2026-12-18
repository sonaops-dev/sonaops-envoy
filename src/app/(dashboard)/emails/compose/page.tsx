import { ClientMessages } from "@/i18n/client-boundary";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { ComposeMessageView } from "@/features/outbound/compose-message-view";
import { messageComposerData } from "@/server/admin-queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("pages.sendATest") };
}

export default async function ComposeMessagePage() {
  const data = await messageComposerData();
  return (
    <ClientMessages namespaces={["common", "outbound"]}>
      <ComposeMessageView services={data.services} />
    </ClientMessages>
  );
}
