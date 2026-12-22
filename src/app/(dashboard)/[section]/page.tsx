import { ClientMessages } from "@/i18n/client-boundary";
import type { Namespace } from "@/i18n/client-messages";
import { getTranslations } from "next-intl/server";
import { AdminBrowseControls } from "@/components/admin-browse-controls";
import type { AdminSearchParams } from "@/lib/admin-browse";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AdminConsole } from "@/features/admin-console";
import { PageHeader } from "@/components/page-header";
import { adminData, type AdminSection } from "@/server/admin-queries";

const sections = {
  attachments: ["sectionTitles.attachments", "sectionDescriptions.attachments"],
  providers: ["sectionTitles.providers", "sectionDescriptions.providers"],
  domains: ["sectionTitles.domains", "sectionDescriptions.domains"],
  "api-keys": ["sectionTitles.api_keys", "sectionDescriptions.api_keys"],
  webhooks: ["sectionTitles.webhooks", "sectionDescriptions.webhooks"],
  events: ["sectionTitles.events", "sectionDescriptions.events"],
  suppressions: [
    "sectionTitles.suppressions",
    "sectionDescriptions.suppressions",
  ],
  inbound: ["sectionTitles.inbound", "sectionDescriptions.inbound"],
  logs: ["sectionTitles.logs", "sectionDescriptions.logs"],
} as const;
type Section = keyof typeof sections;
const sectionNamespaces: Record<Section, Namespace[]> = {
  attachments: ["attachments"],
  providers: ["channels", "forms"],
  domains: ["channels", "outbound", "forms"],
  "api-keys": ["identity", "forms"],
  webhooks: ["callbacks"],
  events: ["operations", "event"],
  suppressions: ["suppressions", "forms"],
  inbound: ["inbound"],
  logs: ["operations"],
};

function valid(value: string): value is Section {
  return value in sections;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ section: string }>;
}): Promise<Metadata> {
  const key = (await params).section;
  return {
    title: valid(key) ? (await getTranslations())(sections[key][0]) : undefined,
  };
}

export default async function SectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<AdminSearchParams>;
}) {
  await connection();
  const section = (await params).section;
  if (!valid(section)) notFound();
  const t = await getTranslations();
  const filters = await searchParams;
  const data = await adminData(section as AdminSection, filters);
  const managedHeader = [
    "domains",
    "suppressions",
    "providers",
    "api-keys",
  ].includes(section);
  const title = t(sections[section][0]);
  const description = t(sections[section][1]);
  const browse = data.pages ? (
    <AdminBrowseControls pages={data.pages} params={filters} />
  ) : undefined;
  return (
    <ClientMessages
      namespaces={[
        "common",
        "admin",
        "history",
        "status",
        ...sectionNamespaces[section],
      ]}
    >
      <div className="page-stack">
        {!managedHeader && (
          <PageHeader title={title} description={description} />
        )}
        {!managedHeader && browse}
        <AdminConsole
          section={section}
          data={data}
          title={title}
          description={description}
          browse={managedHeader ? browse : undefined}
        />
      </div>
    </ClientMessages>
  );
}
