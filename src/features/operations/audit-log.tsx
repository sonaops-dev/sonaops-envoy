"use client";

import { useTranslations } from "next-intl";
import {
  ActionButton,
  CopyableValue,
  type Data,
  DataTable,
  date,
  JsonPreview,
  StatusTag,
  TableCard,
  value,
} from "@/components/admin-console-shared";
import styles from "@/components/admin-views.module.css";
import { Space, Typography } from "@arco-design/web-react";
export function Logs({ data }: { data: Data }) {
  const t = useTranslations();
  return (
    <Space direction="vertical" size="large" className={styles.stack}>
      <TableCard title={t("operations.failedAndOverdueWork")}>
        <DataTable
          pagination={false}
          searchable={false}
          data={data.failedWork ?? []}
          minWidth="900px"
          columns={[
            {
              title: t("operations.work"),
              render: (_, item) => (
                <Space direction="vertical" size="mini">
                  <Typography.Text code>
                    {value(item, "event_type")}
                  </Typography.Text>
                  <CopyableValue
                    text={value(item, "id")}
                    label={t("operations.workID")}
                  />
                </Space>
              ),
            },
            {
              title: t("operations.resource"),
              render: (_, item) =>
                `${value(item, "aggregate_type")} / ${value(item, "aggregate_id")}`,
            },
            {
              title: t("operations.status"),
              render: (_, item) => (
                <StatusTag>{value(item, "status")}</StatusTag>
              ),
            },
            {
              title: t("operations.attempts"),
              render: (_, item) => value(item, "attempt_count"),
            },
            {
              title: t("operations.due"),
              render: (_, item) => date(item.available_at),
            },
            {
              title: t("operations.action"),
              render: (_, item) =>
                item.status === "failed" ? (
                  <ActionButton
                    body={{
                      method: "POST",
                      path: `/api/admin/outbox-events/${encodeURIComponent(String(item.id))}/retries`,
                      payload: { id: item.id },
                    }}
                    confirmText={t(
                      "operations.retryPublishingThisFailedWorkItem",
                    )}
                  >
                    {t("operations.retryWork")}
                  </ActionButton>
                ) : (
                  <Typography.Text type="secondary">
                    {t("operations.recoveryScanWillInspectOverdueWork")}
                  </Typography.Text>
                ),
            },
          ]}
        />
      </TableCard>
      <TableCard title={t("operations.auditLog")}>
        <DataTable
          pagination={false}
          searchable={false}
          data={data.audit ?? []}
          minWidth="900px"
          columns={[
            {
              title: t("operations.actor"),
              render: (_, audit) => value(audit, "actor"),
            },
            {
              title: t("operations.action"),
              render: (_, audit) => (
                <Typography.Text code>{value(audit, "action")}</Typography.Text>
              ),
            },
            {
              title: t("operations.resource"),
              render: (_, audit) =>
                `${value(audit, "resource_type")} / ${value(audit, "resource_id")}`,
            },
            {
              title: t("operations.details"),
              render: (_, audit) => (
                <JsonPreview
                  data={audit.details}
                  title={t("operations.auditDetails")}
                />
              ),
            },
            {
              title: t("operations.time"),
              render: (_, audit) => date(audit.created_at),
            },
          ]}
        />
      </TableCard>
    </Space>
  );
}
