"use client";

import { useTranslations, useLocale } from "next-intl";

import { deliveryPresentation } from "./diagnostic-presentation";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/mail-views.module.css";
import type { DeliveryStatus, EmailRecord } from "@/lib/types";
import {
  messageFilterQuery,
  type MessageFilters,
} from "@/modules/admin/contracts";
import type { TableColumnProps } from "@arco-design/web-react";
import {
  Link as ArcoLink,
  Button,
  Empty,
  Form,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from "@arco-design/web-react";
import { IconRefresh, IconSearch, IconSend } from "@arco-design/web-react/icon";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

const statusOptions = [
  { value: "all", label: "status.all" },
  { value: "delivered", label: "status.delivered" },
  { value: "accepted", label: "status.accepted" },
  { value: "submitting", label: "status.submitting" },
  { value: "queued", label: "status.queued" },
  { value: "deferred", label: "status.deferred" },
  { value: "unknown", label: "status.unknown" },
  { value: "bounced", label: "status.bounced" },
  { value: "failed", label: "status.failed" },
  { value: "canceled", label: "status.canceled" },
  { value: "suppressed", label: "status.suppressed" },
] as const;

const statusColors: Record<DeliveryStatus, string> = {
  delivered: "green",
  accepted: "arcoblue",
  submitting: "arcoblue",
  queued: "gray",
  deferred: "orange",
  unknown: "orange",
  bounced: "red",
  failed: "red",
  canceled: "gray",
  suppressed: "purple",
};

const statusLabels = Object.fromEntries(
  statusOptions.map((option) => [option.value, option.label]),
) as Record<DeliveryStatus, (typeof statusOptions)[number]["label"]>;

const columns = (
  t: ReturnType<typeof useTranslations<never>>,
  back: string,
): TableColumnProps<EmailRecord>[] => [
  {
    title: t("outbound.recipient"),
    dataIndex: "recipient",
    width: 260,
    render: (_, email) => (
      <div>
        <ArcoLink
          className={styles.cellLink}
          href={`/emails/${email.id}?back=${encodeURIComponent(back)}`}
        >
          <span className={styles.cellText} title={email.recipient}>
            {email.recipient}
          </span>
        </ArcoLink>
        <Typography.Text
          className={styles.cellSubtext}
          type="secondary"
          title={email.referenceId ?? email.id}
        >
          {email.referenceId ?? email.id}
        </Typography.Text>
      </div>
    ),
  },
  {
    title: t("outbound.subject"),
    dataIndex: "subject",
    width: 240,
    render: (_, email) => (
      <ArcoLink
        className={styles.cellLink}
        href={`/emails/${email.id}?back=${encodeURIComponent(back)}`}
      >
        <span className={styles.cellText} title={email.subject}>
          {email.subject || t("outbound.noSubject")}
        </span>
      </ArcoLink>
    ),
  },
  {
    title: t("outbound.service"),
    dataIndex: "service",
    width: 150,
    render: (service: string) => (
      <span className={styles.cellText} title={service}>
        {service}
      </span>
    ),
  },
  {
    title: t("outbound.status"),
    dataIndex: "status",
    width: 130,
    render: (status: DeliveryStatus) => (
      <Tag color={statusColors[status]} bordered={false}>
        {t(statusLabels[status])}
      </Tag>
    ),
  },
  {
    title: t("outbound.detailsNextSteps"),
    width: 280,
    render: (_, email) => {
      const presentation = deliveryPresentation(email);
      return (
        <Space direction="vertical" size={2}>
          <Typography.Text>{t(presentation.title)}</Typography.Text>
          {presentation.followUp && (
            <Typography.Text type="secondary">
              {t(presentation.followUp)}
            </Typography.Text>
          )}
        </Space>
      );
    },
  },
  {
    title: t("outbound.acceptedAt"),
    dataIndex: "createdAt",
    width: 240,
    render: (_, email) => (
      <span className={styles.timestamp}>
        <LocalTime value={email.createdAt} />
      </span>
    ),
  },
];

export function EmailTable({
  records,
  compact = false,
  variant = "page",
  filters = { q: "", status: "all" },
  nextCursor,
}: {
  records: EmailRecord[];
  compact?: boolean;
  variant?: "embedded" | "page";
  filters?: MessageFilters;
  nextCursor?: string | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [query, setQuery] = useState(filters.q);
  const [status, setStatus] = useState<MessageFilters["status"]>(
    filters.status,
  );
  const [pending, startTransition] = useTransition();
  const filteredByUser = Boolean(filters.q) || filters.status !== "all";
  const navigate = (next: MessageFilters) =>
    startTransition(() =>
      router.push(`/emails?${messageFilterQuery(next, true)}`),
    );
  const reset = () => {
    setQuery("");
    setStatus("all");
    startTransition(() => router.push("/emails"));
  };
  const emptyState = (
    <Empty
      description={
        <Space direction="vertical" size="medium" align="center">
          <Typography.Text type="secondary">
            {filteredByUser
              ? t("outbound.noDeliveriesMatchTheseFilters")
              : filters.cursor
                ? t("outbound.noMoreDeliveriesOnThisPage")
                : t("outbound.noMessagesHaveBeenSentYet")}
          </Typography.Text>
          {filteredByUser || filters.cursor ? (
            <Button icon={<IconRefresh />} onClick={reset}>
              {t("outbound.resetFilters")}
            </Button>
          ) : (
            <Button href="/emails/compose" icon={<IconSend />} type="primary">
              {t("outbound.sendATest")}
            </Button>
          )}
        </Space>
      }
    />
  );

  if (compact) {
    return records.length ? (
      <div className={styles.recentList}>
        {records.map((email) => {
          const presentation = deliveryPresentation(email);
          return (
            <article className={styles.recentItem} key={email.id}>
              <div className={styles.recentMain}>
                <ArcoLink
                  className={styles.recentSubject}
                  href={`/emails/${email.id}?back=${encodeURIComponent("/emails")}`}
                >
                  {email.subject || t("outbound.noSubject")}
                </ArcoLink>
                <Typography.Text
                  type="secondary"
                  className={styles.recentRecipient}
                >
                  {email.recipient}
                </Typography.Text>
                <Typography.Text
                  type="secondary"
                  className={styles.recentAdvice}
                >
                  {t(presentation.title)}
                </Typography.Text>
              </div>
              <div className={styles.recentMeta}>
                <Tag color={statusColors[email.status]} bordered={false}>
                  {t(statusLabels[email.status])}
                </Tag>
                <Typography.Text type="secondary">
                  <LocalTime value={email.createdAt} />
                </Typography.Text>
              </div>
            </article>
          );
        })}
      </div>
    ) : (
      <div className={styles.recentEmpty}>{emptyState}</div>
    );
  }

  return (
    <div className={styles.table}>
      {!compact && (
        <>
          <Form
            className={styles.filters}
            layout="vertical"
            onSubmit={() => navigate({ q: query, status })}
          >
            <div className={styles.filterGrid}>
              <Form.Item label={t("outbound.searchMessages")}>
                <Input
                  allowClear
                  aria-label={t(
                    "outbound.searchByIDReferenceRecipientSubjectOrService",
                  )}
                  placeholder={t("outbound.recipientSubjectOrID")}
                  prefix={<IconSearch />}
                  value={query}
                  onChange={setQuery}
                />
              </Form.Item>
              <Form.Item label={t("outbound.deliveryStatus")}>
                <Select
                  placeholder={t("placeholders.status")}
                  options={statusOptions.map((option) => ({
                    ...option,
                    label: t(option.label),
                  }))}
                  value={status}
                  onChange={setStatus}
                />
              </Form.Item>
              <Space className={styles.filterActions} wrap>
                <Button
                  htmlType="submit"
                  icon={<IconSearch />}
                  loading={pending}
                  type="primary"
                >
                  {t("outbound.search")}
                </Button>
                <Button
                  icon={<IconRefresh />}
                  onClick={reset}
                  disabled={pending}
                >
                  {t("outbound.reset")}
                </Button>
              </Space>
            </div>
          </Form>
          <div className={styles.resultBar}>
            <Typography.Text bold>
              {t("outbound.recipientDeliveries")}
            </Typography.Text>
            <Typography.Text type="secondary">
              {records.length.toLocaleString(locale)}{" "}
              {t("outbound.onThisPageLocalTime")}
            </Typography.Text>
          </div>
        </>
      )}
      <div className={styles.desktopDeliveries}>
        <Table<EmailRecord>
          border={variant === "page"}
          columns={columns(t, `/emails?${messageFilterQuery(filters, true)}`)}
          data={records}
          loading={pending}
          hover
          noDataElement={emptyState}
          pagination={false}
          rowKey="id"
          scroll={{ x: 1300 }}
          tableLayoutFixed
          size={compact ? "small" : "default"}
        />
      </div>
      <div className={styles.mobileDeliveries} aria-busy={pending}>
        {records.length
          ? records.map((email) => {
              const presentation = deliveryPresentation(email);
              const back = `/emails?${messageFilterQuery(filters, true)}`;
              return (
                <article className={styles.deliverySummary} key={email.id}>
                  <div>
                    <Tag color={statusColors[email.status]} bordered={false}>
                      {t(statusLabels[email.status])}
                    </Tag>{" "}
                    <LocalTime value={email.createdAt} />
                  </div>
                  <ArcoLink
                    href={`/emails/${email.id}?back=${encodeURIComponent(back)}`}
                  >
                    {email.recipient}
                  </ArcoLink>
                  <Typography.Text bold>
                    {email.subject || t("outbound.noSubject")}
                  </Typography.Text>
                  <Typography.Text>{t(presentation.title)}</Typography.Text>
                  {presentation.followUp && (
                    <Typography.Text type="secondary">
                      {t(presentation.followUp)}
                    </Typography.Text>
                  )}
                </article>
              );
            })
          : emptyState}
      </div>
      {!compact && (
        <div className={styles.pagination}>
          {filters.cursor && (
            <Button
              disabled={pending}
              onClick={() => navigate({ ...filters, cursor: undefined })}
            >
              {t("outbound.firstPage")}
            </Button>
          )}
          <Button
            disabled={!nextCursor || pending}
            onClick={() =>
              navigate({ ...filters, cursor: nextCursor ?? undefined })
            }
          >
            {t("outbound.nextPage")}
          </Button>
        </div>
      )}
    </div>
  );
}
