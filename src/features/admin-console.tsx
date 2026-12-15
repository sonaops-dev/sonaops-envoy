"use client";
import { type Data,EmptyState } from "@/components/admin-console-shared";
import dynamic from "next/dynamic";
const AttachmentSafety = dynamic(() => import("@/features/attachments/safety").then(module => module.AttachmentSafety));
const Callbacks = dynamic(() => import("@/features/callbacks/callbacks").then(module => module.Callbacks));
const Domains = dynamic(() => import("@/features/channels/domains").then(module => module.Domains));
const ProviderAccounts = dynamic(() => import("@/features/channels/provider-accounts").then(module => module.ProviderAccounts));
const Services = dynamic(() => import("@/features/identity/service-management").then(module => module.Services));
const Inbound = dynamic(() => import("@/features/inbound/inbound").then(module => module.Inbound));
const Logs = dynamic(() => import("@/features/operations/audit-log").then(module => module.Logs));
const Events = dynamic(() => import("@/features/operations/provider-events").then(module => module.Events));
const Suppressions = dynamic(() => import("@/features/suppressions/suppressions").then(module => module.Suppressions));

function Providers({ data }: { data: Data }) {
  return <ProviderAccounts data={data} />;
}

export function AdminConsole({ section, data }: { section: string; data: Data }) {
  if (section === "attachments") return <AttachmentSafety data={data} />;
  if (section === "providers") return <Providers data={data} />;
  if (section === "domains") return <Domains data={data} />;
  if (section === "api-keys") return <Services data={data} />;
  if (section === "webhooks") return <Callbacks data={data} />;
  if (section === "events") return <Events data={data} />;
  if (section === "suppressions") return <Suppressions data={data} />;
  if (section === "inbound") return <Inbound data={data} />;
  if (section === "logs") return <Logs data={data} />;
  return <EmptyState text="Unknown section." />;
}
