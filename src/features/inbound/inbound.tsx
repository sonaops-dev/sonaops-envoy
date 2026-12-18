"use client";

import { useTranslations, useLocale } from "next-intl";

import styles from "@/components/admin-views.module.css";

import {
  Alert,
  Button,
  Card,
  Collapse,
  Descriptions,
  Space,
  Typography,
} from "@arco-design/web-react";

import { useState } from "react";

import {
  CopyableValue,
  type Data,
  DataTable,
  date,
  EmptyState,
  record,
  rows,
  StatusTag,
  TableCard,
  value,
} from "@/components/admin-console-shared";
import { HostedMailReader } from "@/components/hosted-mail-reader";
import { ResourceDetail } from "@/components/admin-resource-detail";

export function Inbound({ data }: { data: Data }) {
  const t = useTranslations();
  const locale = useLocale();
  const items = data.inbound ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <Space direction="vertical" size="large" className={styles.stack}>
      {items.length ? (
        <TableCard title={t("inbound.inboundMessages")}>
          <DataTable
            pagination={false}
            searchable={false}
            data={items}
            columns={[
              {
                title: t("inbound.from"),
                render: (_, item) => value(item, "from_email"),
              },
              {
                title: t("inbound.to"),
                render: (_, item) =>
                  Array.isArray(item.to_emails)
                    ? item.to_emails.join(", ")
                    : "",
              },
              {
                title: t("inbound.subject"),
                render: (_, item) => (
                  <Button
                    type="text"
                    onClick={() => setSelectedId(value(item, "id"))}
                  >
                    {value(item, "subject") || t("inbound.noSubject")}
                  </Button>
                ),
              },
              {
                title: t("inbound.serviceVisibility"),
                render: (_, item) => (
                  <Space direction="vertical" size="mini">
                    <Typography.Text>
                      {value(item, "service") || t("inbound.notForwarded")}
                    </Typography.Text>
                    {!item.service_id && (
                      <Typography.Text type="secondary">
                        {t("inbound.envoyOnly")}
                      </Typography.Text>
                    )}
                  </Space>
                ),
              },
              {
                title: t("inbound.attachments"),
                render: (_, item) => value(item, "attachment_count"),
              },
              {
                title: t("inbound.status"),
                render: (_, item) => (
                  <StatusTag>
                    {!item.service_id && item.status === "ready"
                      ? "received"
                      : item.rejection_reason === "NO_RECEIVING_SERVICE"
                        ? "previously_not_forwarded"
                        : value(item, "status")}
                  </StatusTag>
                ),
              },
              {
                title: t("inbound.stored"),
                render: (_, item) => date(item.received_at),
              },
            ]}
          />
        </TableCard>
      ) : (
        <Card className={styles.card} title={t("inbound.inboundMessages")}>
          <EmptyState text={t("inbound.noInboundMessagesHaveBeenReceived")} />
        </Card>
      )}
      {selectedId && (
        <ResourceDetail
          key={selectedId}
          title={t("inbound.inboundMessage")}
          path={`/api/admin/inbound/${encodeURIComponent(selectedId)}`}
          onClose={() => setSelectedId(null)}
        >
          {(item) => (
            <>
              <div className={styles.section}>
                <Typography.Text bold>
                  {value(item, "subject") || t("inbound.noSubject")}
                </Typography.Text>
                <Descriptions
                  column={1}
                  layout="vertical"
                  tableLayout="fixed"
                  data={[
                    {
                      label: t("inbound.status"),
                      value: (
                        <StatusTag>
                          {!item.service_id && item.status === "ready"
                            ? "received_not_forwarded"
                            : item.rejection_reason === "NO_RECEIVING_SERVICE"
                              ? "previously_not_forwarded"
                              : value(item, "status")}
                        </StatusTag>
                      ),
                    },
                    {
                      label: t("inbound.stored"),
                      value: date(item.received_at),
                    },
                    {
                      label: t("inbound.authorDate"),
                      value: item.author_date
                        ? date(item.author_date)
                        : t("inbound.notSuppliedInvalid"),
                    },
                    {
                      label: t("inbound.trustedIngress"),
                      value: item.ingress_received_at
                        ? date(item.ingress_received_at)
                        : t("inbound.unknown"),
                    },
                    {
                      label: t("inbound.readableSince"),
                      value: item.ready_at
                        ? date(item.ready_at)
                        : t("inbound.unknownNotReady"),
                    },
                    {
                      label: "Envoy ID",
                      value: (
                        <CopyableValue
                          text={value(item, "id")}
                          label={t("inbound.inboundMessageID")}
                        />
                      ),
                    },
                    {
                      label: "RFC Message-ID",
                      value:
                        value(item, "message_id") || t("inbound.notSupplied"),
                    },
                    {
                      label: t("inbound.routingRecipients"),
                      value:
                        Array.isArray(item.envelope_recipients) &&
                        item.envelope_recipients.length
                          ? item.envelope_recipients.join(", ")
                          : t("inbound.unknownUnverified"),
                    },
                    {
                      label: t("inbound.replyTo"),
                      value: Array.isArray(item.reply_to)
                        ? item.reply_to.join(", ")
                        : "",
                    },
                    {
                      label: t("inbound.inReplyTo"),
                      value:
                        value(item, "in_reply_to") || t("inbound.notSupplied"),
                    },
                    {
                      label: t("inbound.references"),
                      value: Array.isArray(item.references_ids)
                        ? item.references_ids.join(" ")
                        : "",
                    },
                    {
                      label: t("inbound.from"),
                      value: value(item, "from_email"),
                    },
                    {
                      label: t("inbound.to"),
                      value: Array.isArray(item.to_emails)
                        ? item.to_emails.join(", ")
                        : "",
                    },
                    {
                      label: t("inbound.service"),
                      value:
                        value(item, "service") ||
                        t("inbound.envoyOnlyNotForwarded"),
                    },
                  ]}
                />
              </div>
              {item.rejection_reason ? (
                <Alert
                  type={
                    item.rejection_reason === "NO_RECEIVING_SERVICE"
                      ? "info"
                      : "error"
                  }
                  content={
                    item.rejection_reason === "NO_RECEIVING_SERVICE"
                      ? t(
                          "inbound.thisOlderMailWasMarkedRejectedBecauseNoService",
                        )
                      : value(item, "rejection_reason")
                  }
                  showIcon
                />
              ) : null}
              {item.content_purged_at ? (
                <Alert
                  type="info"
                  content={t(
                    "inbound.messageContentWasRemovedUnderTheRetentionPolicy",
                  )}
                />
              ) : (
                <>
                  <Collapse defaultActiveKey={["html"]}>
                    <Collapse.Item
                      name="text"
                      header={t("inbound.plainTextContent")}
                    >
                      <pre className={styles.code}>
                        {value(item, "text_body") ||
                          t("inbound.noPlainTextContent")}
                      </pre>
                    </Collapse.Item>
                    <Collapse.Item
                      name="html"
                      header={t("inbound.mailContent")}
                    >
                      <HostedMailReader kind="INBOUND" id={value(item, "id")} />
                    </Collapse.Item>
                  </Collapse>
                </>
              )}
              <div className={styles.section}>
                <Typography.Text bold>
                  {t("inbound.attachments")}
                </Typography.Text>
                <DataTable
                  pagination={false}
                  searchable={false}
                  minWidth="640px"
                  data={rows(item.attachments)}
                  columns={[
                    {
                      title: t("inbound.file"),
                      render: (_, file) => value(file, "file_name"),
                    },
                    {
                      title: t("inbound.sizeType"),
                      render: (_, file) =>
                        `${Number(file.size_bytes).toLocaleString(locale)} B · ${value(file, "content_type")}`,
                    },
                    {
                      title: t("inbound.scan"),
                      render: (_, file) => (
                        <StatusTag>
                          {value(record(file.usage), "state")}
                        </StatusTag>
                      ),
                    },
                    {
                      title: t("inbound.download"),
                      render: (_, file) =>
                        file.content_purged_at ? (
                          t("inbound.removed")
                        ) : item.status === "ready" &&
                          file.downloadable !== false ? (
                          <Button
                            href={`/api/admin/inbound/${encodeURIComponent(value(item, "id"))}/attachments/${encodeURIComponent(value(file, "id"))}`}
                            size="small"
                          >
                            {t("inbound.download")}
                          </Button>
                        ) : (
                          t("inbound.unavailable")
                        ),
                    },
                  ]}
                  emptyText={t("inbound.noAttachments")}
                />
              </div>
            </>
          )}
        </ResourceDetail>
      )}
    </Space>
  );
}
