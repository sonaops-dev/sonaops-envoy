"use client";

import { useTranslations } from "next-intl";
import {
  ActionButton,
  CopyableValue,
  type Data,
  DataTable,
  date,
  record,
  rows,
  StatusTag,
  TableCard,
  value,
} from "@/components/admin-console-shared";
import styles from "@/components/admin-views.module.css";
import { Card, Space, Typography } from "@arco-design/web-react";
export function AttachmentSafety({ data }: { data: Data }) {
  const t = useTranslations();
  const configuration = record(data.configuration);
  return (
    <Space direction="vertical" size="large" className={styles.stack}>
      <Card title={t("attachments.safetyPolicy")}>
        <Typography.Paragraph>
          {t("attachments.policySummary", {
            mode: value(configuration, "mode"),
            version: value(configuration, "version"),
            scanner: configuration.configured ? "enabled" : "disabled",
            concurrency: value(configuration, "concurrency"),
            deadline: value(configuration, "timeout"),
          })}
        </Typography.Paragraph>
        <DataTable
          data={rows(data.observations)}
          columns={[
            {
              title: t("attachments.observedState"),
              render: (_, r) => <StatusTag>{value(r, "status")}</StatusTag>,
            },
            {
              title: t("attachments.count"),
              render: (_, r) => value(r, "count"),
            },
            {
              title: t("attachments.lastResult"),
              render: (_, r) =>
                r.last_observed_at
                  ? date(r.last_observed_at)
                  : t("attachments.notObserved"),
            },
          ]}
        />
      </Card>
      <TableCard title={t("attachments.attachmentTasksLatest200")}>
        <DataTable
          data={rows(data.tasks)}
          columns={[
            {
              title: t("attachments.resource"),
              render: (_, r) => (
                <CopyableValue
                  text={value(r, "resource_id")}
                  label={t("attachments.attachmentID")}
                />
              ),
            },
            {
              title: t("attachments.scope"),
              render: (_, r) =>
                `${value(r, "kind")} / ${value(r, "service_id") || t("attachments.administrator")}`,
            },
            {
              title: t("attachments.stateReason"),
              render: (_, r) => (
                <Space direction="vertical">
                  <StatusTag>{value(r, "status")}</StatusTag>
                  <Typography.Text>{value(r, "reason")}</Typography.Text>
                </Space>
              ),
            },
            {
              title: t("attachments.attemptsPolicy"),
              render: (_, r) =>
                `${value(r, "attempt_count")} / ${value(r, "policy_version")}`,
            },
            {
              title: t("attachments.observed"),
              render: (_, r) =>
                r.checked_at
                  ? date(r.checked_at)
                  : t("attachments.notProcessed"),
            },
            {
              title: t("attachments.recovery"),
              render: (_, r) =>
                r.status === "unavailable" ? (
                  <ActionButton
                    body={{
                      method: "POST",
                      path: `/api/admin/attachment-tasks/${encodeURIComponent(String(r.resource_id))}/retries`,
                      payload: { id: r.resource_id, kind: r.kind },
                    }}
                    confirmText={t(
                      "attachments.reprocessRetainedBytesUnderTheCurrentSafetyPolicy",
                    )}
                  >
                    {t("attachments.reprocess")}
                  </ActionButton>
                ) : (
                  "—"
                ),
            },
          ]}
        />
      </TableCard>
    </Space>
  );
}
