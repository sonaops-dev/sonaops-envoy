"use client";

import { useTranslations } from "next-intl";
import {
  ActionButton,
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
import { IconRotateLeft } from "@arco-design/web-react/icon";
import { eventKey } from "@/features/outbound/diagnostic-presentation";
export function Events({ data }: { data: Data }) {
  const t = useTranslations();
  return (
    <Space direction="vertical" size="large" className={styles.stack}>
      <TableCard title={t("operations.rawProviderEvents")}>
        <DataTable
          pagination={false}
          searchable={false}
          data={data.rawEvents ?? []}
          minWidth="980px"
          columns={[
            {
              title: t("operations.nativeType"),
              render: (_, event) => (
                <Typography.Text code>
                  {value(event, "native_type")}
                </Typography.Text>
              ),
            },
            {
              title: t("operations.account"),
              render: (_, event) => (
                <Space size="mini">
                  <Typography.Text>{value(event, "account")}</Typography.Text>
                  <Typography.Text type="secondary">
                    ({value(event, "type")})
                  </Typography.Text>
                </Space>
              ),
            },
            {
              title: t("operations.providerEventID"),
              render: (_, event) => (
                <Typography.Text code>
                  {value(event, "provider_event_id")}
                </Typography.Text>
              ),
            },
            {
              title: t("operations.verification"),
              render: (_, event) => (
                <StatusTag>
                  {event.signature_valid && event.replay_valid
                    ? "verified"
                    : "rejected"}
                </StatusTag>
              ),
            },
            {
              title: t("operations.receivedAt"),
              render: (_, event) => date(event.received_at),
            },
            {
              title: t("operations.processing"),
              render: (_, event) =>
                event.terminated_at ? (
                  <StatusTag>{"terminated"}</StatusTag>
                ) : event.processing_error ? (
                  <Typography.Text type="error">
                    {value(event, "processing_error")}
                  </Typography.Text>
                ) : (
                  <StatusTag>
                    {event.processed_at ? "processed" : "pending"}
                  </StatusTag>
                ),
            },
            {
              title: t("operations.action"),
              render: (_, event) => (
                <Space>
                  {!event.terminated_at && !event.content_purged_at ? (
                    <ActionButton
                      body={{
                        method: "POST",
                        path: `/api/admin/provider-events/${encodeURIComponent(String(event.id))}/replays`,
                        payload: { id: event.id },
                      }}
                    >
                      <IconRotateLeft />
                      {t("operations.replay")}
                    </ActionButton>
                  ) : null}
                  {!event.terminated_at &&
                  Number(event.processing_attempt_count) >= 20 &&
                  !event.processed_at ? (
                    <ActionButton
                      danger
                      body={{
                        method: "POST",
                        path: `/api/admin/provider-events/${encodeURIComponent(String(event.id))}/termination`,
                        payload: { id: event.id },
                      }}
                      confirmText={t(
                        "operations.permanentlyStopThisExhaustedReceiptUnfinishedCopiesAreRejected",
                      )}
                    >
                      {t("operations.terminateRecovery")}
                    </ActionButton>
                  ) : null}
                </Space>
              ),
            },
          ]}
        />
      </TableCard>
      <TableCard title={t("operations.canonicalDeliveryEvents")}>
        <DataTable
          pagination={false}
          searchable={false}
          data={data.canonicalEvents ?? []}
          minWidth="900px"
          columns={[
            {
              title: t("operations.type"),
              render: (_, event) => (
                <Typography.Text>
                  {eventKey(value(event, "event_type"))
                    ? t(eventKey(value(event, "event_type"))!)
                    : value(event, "event_type")}
                </Typography.Text>
              ),
            },
            {
              title: t("operations.scopeRecipient"),
              render: (_, event) =>
                `${value(event, "scope")} / ${value(event, "recipient_email") || t("operations.entireSubmission")}`,
            },
            {
              title: t("operations.occurred"),
              render: (_, event) => date(event.occurred_at),
            },
            {
              title: t("operations.canonicalPayload"),
              render: (_, event) => (
                <JsonPreview
                  data={event.canonical_payload}
                  title={t("operations.canonicalEventPayload")}
                />
              ),
            },
          ]}
        />
      </TableCard>
    </Space>
  );
}
