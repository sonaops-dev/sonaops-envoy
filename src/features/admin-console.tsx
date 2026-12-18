"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { type Data, EmptyState } from "@/components/admin-console-shared";
import dynamic from "next/dynamic";
const AttachmentSafety = dynamic(() =>
  import("@/features/attachments/safety").then(
    (module) => module.AttachmentSafety,
  ),
);
const Callbacks = dynamic(() =>
  import("@/features/callbacks/callbacks").then((module) => module.Callbacks),
);
const Domains = dynamic(() =>
  import("@/features/channels/domains").then((module) => module.Domains),
);
const ProviderAccounts = dynamic(() =>
  import("@/features/channels/provider-accounts").then(
    (module) => module.ProviderAccounts,
  ),
);
const Services = dynamic(() =>
  import("@/features/identity/service-management").then(
    (module) => module.Services,
  ),
);
const Inbound = dynamic(() =>
  import("@/features/inbound/inbound").then((module) => module.Inbound),
);
const Logs = dynamic(() =>
  import("@/features/operations/audit-log").then((module) => module.Logs),
);
const Events = dynamic(() =>
  import("@/features/operations/provider-events").then(
    (module) => module.Events,
  ),
);
const Suppressions = dynamic(() =>
  import("@/features/suppressions/suppressions").then(
    (module) => module.Suppressions,
  ),
);

export function AdminConsole({
  section,
  data,
  title,
  description,
  browse,
}: {
  section: string;
  data: Data;
  title: string;
  description: string;
  browse?: ReactNode;
}) {
  const t = useTranslations();
  if (section === "attachments") return <AttachmentSafety data={data} />;
  if (section === "providers")
    return (
      <ProviderAccounts data={data} title={title} description={description} />
    );
  if (section === "domains")
    return <Domains data={data} title={title} description={description} />;
  if (section === "api-keys")
    return <Services data={data} title={title} description={description} />;
  if (section === "webhooks") return <Callbacks data={data} />;
  if (section === "events") return <Events data={data} />;
  if (section === "suppressions")
    return (
      <Suppressions
        data={data}
        title={title}
        description={description}
        browse={browse}
      />
    );
  if (section === "inbound") return <Inbound data={data} />;
  if (section === "logs") return <Logs data={data} />;
  return <EmptyState text={t("admin.unknownSection")} />;
}
