"use client";

import { useTranslations } from "next-intl";

import Link from "next/link";
import { Button, Card, Input, Space } from "@arco-design/web-react";
import type { AdminPage, AdminSearchParams } from "@/lib/admin-browse";
const labels = {
  inbound: "history.inbound",
  rawEvents: "history.rawEvents",
  canonicalEvents: "history.canonicalEvents",
  callbackDeliveries: "history.callbackDeliveries",
  audit: "history.audit",
  failedWork: "history.failedWork",
  suppressions: "history.suppressions",
} as const;
export function AdminBrowseControls({
  pages,
  params,
}: {
  pages: Record<string, AdminPage>;
  params: AdminSearchParams;
}) {
  const t = useTranslations();
  const query = new URLSearchParams(
    Object.entries(params).flatMap(([key, value]) =>
      typeof value === "string" ? [[key, value]] : [],
    ),
  );
  const href = (key: string, cursor: string | null) => {
    const next = new URLSearchParams(query);
    if (cursor) next.set(`${key}Cursor`, cursor);
    else next.delete(`${key}Cursor`);
    return `?${next.toString()}`;
  };
  return (
    <section aria-label={t("common.searchHistory")} className="page-stack">
      <Card title={t("common.searchHistory")}>
        <form method="get">
          <Space wrap align="end">
            <label style={{ display: "grid", gap: 6 }}>
              {t("common.searchIDOrText")}
              <Input
                name="q"
                placeholder={t("placeholders.searchText")}
                defaultValue={query.get("q") ?? ""}
                maxLength={160}
              />
            </label>
            <label style={{ display: "grid", gap: 6 }}>
              {t("common.statusEventAction")}
              <Input
                name="status"
                placeholder={t("placeholders.statusEvent")}
                defaultValue={query.get("status") ?? ""}
                maxLength={80}
              />
            </label>
            {Object.keys(pages).some((key) =>
              [
                "inbound",
                "canonicalEvents",
                "callbackDeliveries",
                "suppressions",
              ].includes(key),
            ) && (
              <label style={{ display: "grid", gap: 6 }}>
                {t("common.serviceIDMailCallbacksAndSuppressions")}
                <Input
                  name="service"
                  placeholder={t("placeholders.serviceId")}
                  defaultValue={query.get("service") ?? ""}
                  maxLength={160}
                />
              </label>
            )}
            <Button htmlType="submit" type="primary">
              {t("common.searchHistory")}
            </Button>
            <Button href="?">{t("common.reset")}</Button>
          </Space>
        </form>
      </Card>
      {Object.keys(pages).includes("rawEvents") && (
        <span>
          {t(
            "common.serviceFilteringAppliesToCanonicalEventsRawProviderEvents",
          )}
        </span>
      )}
      <nav
        aria-label={t("common.historyPages")}
        style={{ display: "flex", gap: 20, flexWrap: "wrap" }}
      >
        {Object.entries(pages).map(([key, page]) => (
          <span key={key}>
            {key in labels ? t(labels[key as keyof typeof labels]) : key} ·{" "}
            {t("history.pageCount", { count: page.count })}{" "}
            <Link href={href(key, null)}>{t("common.latest")}</Link>
            {page.nextCursor && (
              <>
                {" "}
                ·{" "}
                <Link href={href(key, page.nextCursor)}>
                  {t("common.older")}
                </Link>
              </>
            )}
          </span>
        ))}
      </nav>
    </section>
  );
}
