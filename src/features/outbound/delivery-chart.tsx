"use client";

import { useTranslations, useLocale } from "next-intl";

import styles from "@/components/dashboard.module.css";
import { LocalTime, useLocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import {
  SetupChecklist,
  type SetupState,
} from "@/features/operations/setup-checklist";
import { EmailTable } from "@/features/outbound/email-table";
import type { EmailRecord } from "@/lib/types";
import {
  Link as ArcoLink,
  Badge,
  Card,
  Empty,
  List,
  Space,
  Statistic,
  Tooltip,
  Typography,
} from "@arco-design/web-react";
import { IconArrowRight } from "@arco-design/web-react/icon";
import { useEffect, useRef, useState } from "react";

export type DeliveryTrendPoint = {
  label: string;
  sent: number;
  delivered: number;
};

type DashboardStats = {
  windowStart: string;
  windowEnd: string;
  accepted: number;
  recipients: number;
  completedRecipients: number;
  delivered: number;
  bounced: number;
  deliveryRate: number;
  bounceRate: number;
  pending: number;
};

type DashboardHealth = {
  outbox: number;
  outboxFailed: number;
  deadLetters: number;
  unknown: number;
  workerAlive: boolean;
  rawErrors: number;
  oldestDueSeconds: number;
};

type DashboardOverviewProps = {
  stats: DashboardStats;
  health: DashboardHealth;
  trend: DeliveryTrendPoint[];
  recent: EmailRecord[];
  setup: SetupState;
};

function ChartTimeLabel({ value }: { value: string }) {
  return useLocalTime(value, { month: "short", day: "numeric" });
}

export function DeliveryChart({ data }: { data: DeliveryTrendPoint[] }) {
  const t = useTranslations();
  const containerRef = useRef<HTMLElement>(null);
  const [{ width, height }, setSize] = useState({ width: 640, height: 240 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (!width || !height) return;
      setSize((size) =>
        size.width === width && size.height === height
          ? size
          : { width, height },
      );
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const maximum = Math.max(
    4,
    ...data.flatMap((item) => [item.sent, item.delivered]),
  );
  const plot = { top: 16, right: width - 28, bottom: height - 32, left: 48 };
  const chartHeight = plot.bottom - plot.top;
  const chartWidth = plot.right - plot.left;
  const labelInterval = Math.max(
    1,
    Math.ceil(((data.length - 1) * 56) / chartWidth),
  );
  const xAt = (index: number) =>
    data.length <= 1
      ? width / 2
      : plot.left + (index * chartWidth) / (data.length - 1);
  const yAt = (value: number) =>
    plot.bottom - Math.round((value / maximum) * chartHeight);
  const points = (key: "sent" | "delivered") =>
    data.map((item, index) => `${xAt(index)},${yAt(item[key])}`).join(" ");

  return (
    <section
      ref={containerRef}
      className={styles.chart}
      aria-label={t("outbound.acceptedAndDeliveredMessagesOverSevenDays")}
    >
      {data.length ? (
        <svg
          aria-label={t("outbound.acceptedAndDeliveredMessagesOverSevenDays")}
          height="100%"
          role="img"
          viewBox={`0 0 ${width} ${height}`}
          width="100%"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = plot.bottom - chartHeight * ratio;
            return (
              <g key={ratio}>
                <text
                  x={plot.left - 12}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--color-text-3)"
                  fontSize="11"
                >
                  {Math.round(maximum * ratio)}
                </text>
                <line
                  stroke="var(--color-border-1)"
                  strokeWidth="1"
                  x1={plot.left}
                  x2={plot.right}
                  y1={y}
                  y2={y}
                />
              </g>
            );
          })}
          <polyline
            fill="none"
            points={points("sent")}
            stroke="rgb(var(--arcoblue-6))"
            strokeWidth="1.5"
          />
          <polyline
            fill="none"
            points={points("delivered")}
            stroke="rgb(var(--green-6))"
            strokeWidth="2"
          />
          {data.map((item, index) => (
            <g key={item.label}>
              <title>
                {t(
                  "outbound.recipientsQueuedCurrentlyDeliveredGroupedByQueueDate",
                  { queued: item.sent, delivered: item.delivered },
                )}
              </title>
              <circle
                cx={xAt(index)}
                cy={yAt(item.delivered)}
                fill="var(--color-bg-1)"
                r="3"
                stroke="rgb(var(--green-6))"
                strokeWidth="1.5"
              />
              {(index === data.length - 1 ||
                (index % labelInterval === 0 &&
                  data.length - 1 - index >= labelInterval)) && (
                <text
                  fill="var(--color-text-3)"
                  fontSize="12"
                  textAnchor="middle"
                  x={xAt(index)}
                  y={height - 8}
                >
                  <ChartTimeLabel value={item.label} />
                </text>
              )}
            </g>
          ))}
        </svg>
      ) : (
        <Empty description={t("outbound.noDeliveryDataIsAvailableYet")} />
      )}
    </section>
  );
}

export function DashboardOverview({
  stats,
  health,
  trend,
  recent,
  setup,
}: DashboardOverviewProps) {
  const t = useTranslations();
  const locale = useLocale();
  const metrics = [
    {
      label: t("outbound.messagesAccepted"),
      value: stats.accepted,
      extra: t("outbound.recipientDeliveriesInTheAcceptedMessageCohort", {
        recipients: stats.recipients.toLocaleString(locale),
      }),
      groupSeparator: true,
    },
    {
      label: t("outbound.recipientDeliveryRate"),
      value: stats.deliveryRate,
      extra: t("outbound.completedRecipientsPending", {
        delivered: stats.delivered.toLocaleString(locale),
        completed: stats.completedRecipients.toLocaleString(locale),
        pending: stats.pending.toLocaleString(locale),
      }),
      precision: 1,
      suffix: "%",
    },
    {
      label: t("outbound.recipientBounceRate"),
      value: stats.bounceRate,
      extra: t("outbound.completedRecipients", {
        bounced: stats.bounced.toLocaleString(locale),
        completed: stats.completedRecipients.toLocaleString(locale),
      }),
      precision: 2,
      suffix: "%",
    },
    {
      label: t("outbound.unknownOutcomes"),
      value: health.unknown,
      extra: t("outbound.awaitingReconciliation"),
      groupSeparator: true,
    },
  ];

  const healthItems = [
    {
      name: t("outbound.deliveryWorker"),
      href: "/logs",
      status: health.workerAlive
        ? t("outbound.healthy")
        : t("outbound.attention"),
      detail: health.workerAlive
        ? t("outbound.online")
        : t("outbound.noRecentHeartbeat"),
      healthy: health.workerAlive,
    },
    {
      name: t("outbound.overdueWork1Minute"),
      href: "/logs",
      status: health.outbox ? t("outbound.attention") : t("outbound.healthy"),
      detail: t("outbound.oldestDueS", {
        count: health.outbox.toLocaleString(locale),
        seconds: Math.floor(health.oldestDueSeconds),
      }),
      healthy: health.outbox === 0,
    },
    {
      name: t("outbound.outboxFailures"),
      href: "/logs",
      status: health.outboxFailed
        ? t("outbound.attention")
        : t("outbound.healthy"),
      detail: health.outboxFailed.toLocaleString(locale),
      healthy: health.outboxFailed === 0,
    },
    {
      name: t("outbound.unknownOutcomes"),
      href: "/emails?status=unknown",
      status: health.unknown
        ? t("outbound.reconciling")
        : t("outbound.healthy"),
      detail: health.unknown.toLocaleString(locale),
      healthy: health.unknown === 0,
    },
    {
      name: t("outbound.rawEventProcessingErrors"),
      href: "/events",
      status: health.rawErrors
        ? t("outbound.attention")
        : t("outbound.healthy"),
      detail: health.rawErrors.toLocaleString(locale),
      healthy: health.rawErrors === 0,
    },
    {
      name: t("outbound.callbackDeadLetters"),
      href: "/webhooks",
      status: health.deadLetters
        ? t("outbound.attention")
        : t("outbound.healthy"),
      detail: health.deadLetters.toLocaleString(locale),
      healthy: health.deadLetters === 0,
    },
  ];

  return (
    <div className="page-stack">
      <PageHeader
        description={t("outbound.aClearViewOfYourMessagesAndTheWork")}
        title={t("outbound.overview")}
      />
      <div className={styles.metrics}>
        {metrics.map((metric) => (
          <Card key={metric.label} className={styles.metric}>
            <Statistic
              groupSeparator={metric.groupSeparator}
              precision={metric.precision}
              suffix={metric.suffix}
              title={metric.label}
              value={metric.value}
            />
            <div className={styles.metricFoot}>{metric.extra}</div>
          </Card>
        ))}
      </div>
      <div className={styles.window}>
        <Tooltip
          content={t("outbound.dailyCohortsStartAt0000UTCAllTimestamps")}
        >
          <span>
            {t("outbound.reportingWindow")}{" "}
            <LocalTime value={stats.windowStart} /> —{" "}
            <LocalTime value={stats.windowEnd} />
          </span>
        </Tooltip>
      </div>
      <div className={styles.overview}>
        <Card
          className={styles.trendCard}
          title={t("outbound.recipientDeliveryCohortsByQueueDate")}
          extra={
            <Space wrap size="medium">
              <Badge color="arcoblue" text={t("outbound.recipientsQueued")} />
              <Badge color="green" text={t("outbound.currentlyDelivered")} />
            </Space>
          }
        >
          <Typography.Paragraph
            className={styles.trendDescription}
            type="secondary"
          >
            {t(
              "outbound.dailyQueuedCohortsDeliveredCountsUpdateAsEventsArrive",
            )}
          </Typography.Paragraph>
          <DeliveryChart data={trend} />
        </Card>
        <Card
          title={t("outbound.pipelineHealth")}
          extra={
            <Badge
              status={
                healthItems.every((item) => item.healthy)
                  ? "success"
                  : "warning"
              }
              text={
                healthItems.every((item) => item.healthy)
                  ? t("outbound.healthy")
                  : t("outbound.attention")
              }
            />
          }
        >
          <List bordered={false} size="small">
            {healthItems.map((item) => (
              <List.Item key={item.name}>
                <div className={styles.healthRow}>
                  <div>
                    <ArcoLink href={item.href}>{item.name}</ArcoLink>
                    <div className={styles.healthDetail}>{item.detail}</div>
                  </div>
                  <Badge
                    status={item.healthy ? "success" : "warning"}
                    text={item.status}
                  />
                </div>
              </List.Item>
            ))}
          </List>
        </Card>
      </div>
      <Card
        title={t("outbound.recentMessages")}
        extra={
          <ArcoLink href="/emails" icon={<IconArrowRight aria-hidden="true" />}>
            {t("outbound.viewAll")}
          </ArcoLink>
        }
      >
        <EmailTable compact records={recent} variant="embedded" />
      </Card>
      <SetupChecklist state={setup} />
    </div>
  );
}
