"use client";

import { useTranslations } from "next-intl";
import { statusKey } from "@/i18n/status";

import {
  deliveryPresentation,
  diagnosticPresentation,
  eventKey,
} from "./diagnostic-presentation";
import { LocalTime } from "@/components/local-time";
import styles from "@/components/mail-views.module.css";
import { PageHeader } from "@/components/page-header";
import { RetryDeliveryButton } from "@/features/outbound/retry-delivery-button";
import { HostedMailReader } from "@/components/hosted-mail-reader";
import type { DeliveryStatus } from "@/lib/types";
import {
  Alert,
  Card,
  Collapse,
  Descriptions,
  Empty,
  Input,
  Space,
  Tabs,
  Tag,
  Timeline,
  Typography,
} from "@arco-design/web-react";
import { useRouter } from "next/navigation";

import type { DeliveryDetailDto as DeliveryDetail } from "@/modules/admin/contracts";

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

const retryReasons = {
  content_expired: "retryReason.content_expired",
  suppressed: "retryReason.suppressed",
  configuration_disabled: "retryReason.configuration_disabled",
  status_not_retryable: "retryReason.status_not_retryable",
  not_found: "retryReason.not_found",
} as const;

function colorForEvent(status: string) {
  if (["accepted", "delivered", "opened", "clicked"].includes(status))
    return "green";
  if (["unknown", "deferred", "reconciling"].includes(status)) return "orange";
  if (["failed", "bounced", "complained"].includes(status)) return "red";
  return "gray";
}

function timestamp(value: unknown) {
  return value instanceof Date ? value.toISOString() : String(value);
}

function JsonDetails({ value }: { value: unknown }) {
  const t = useTranslations();
  return (
    <Input.TextArea
      autoSize={{ minRows: 3, maxRows: 12 }}
      readOnly
      spellCheck={false}
      value={JSON.stringify(value, null, 2) ?? t("outbound.notReported")}
    />
  );
}

export function DeliveryDetailView({
  detail,
  back = "/emails",
}: {
  detail: DeliveryDetail;
  back?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const localizedStatus = (value: string) => {
    const key = statusKey(value);
    return key ? t(key) : value;
  };
  const displayValue = (value: unknown) =>
    value === null || value === undefined || value === ""
      ? t("outbound.notReported")
      : String(value);
  const reason = detail.diagnostic
    ? diagnosticPresentation(detail.diagnostic)
    : null;
  const presentation = deliveryPresentation(detail);

  return (
    <section className={styles.page}>
      <PageHeader
        actions={
          detail.retry.allowed ? (
            <RetryDeliveryButton
              id={detail.id}
              unknown={detail.retry.requiresUnknownAcknowledgement}
              recipient={detail.recipient}
            />
          ) : undefined
        }
        backIcon
        description={t("outbound.deliveryTo", { recipient: detail.recipient })}
        onBack={() => router.push(back)}
        title={detail.subject || t("outbound.noSubject")}
      />
      {detail.lifecycle === "unknown" && (
        <Alert
          content={t(
            "outbound.theProviderHasNotConfirmedTheOutcomeAutomaticChecks",
          )}
          showIcon
          title={t("outbound.deliveryOutcomeIsUnknown")}
          type="warning"
        />
      )}
      {detail.diagnostic && reason && (
        <Alert
          type={detail.lifecycle === "deferred" ? "warning" : "error"}
          showIcon
          title={t(reason.title)}
          content={
            <Space direction="vertical">
              <span>{t(reason.detail)}</span>
              <span>{t(reason.advice)}</span>
              <Typography.Text type="secondary">
                {detail.diagnostic.code}
                {detail.diagnostic.reasonCode
                  ? ` / ${detail.diagnostic.reasonCode}`
                  : ""}
              </Typography.Text>
            </Space>
          }
        />
      )}
      <Card bordered={false} title={t("outbound.deliveryFactsAndNextSteps")}>
        <Descriptions
          column={{ xs: 1, md: 2 }}
          layout="vertical"
          data={[
            {
              label: t("outbound.status"),
              value: (
                <Tag color={statusColors[detail.status]}>
                  {t(presentation.title)}
                </Tag>
              ),
            },
            {
              label: t("outbound.nextStep"),
              value: t(presentation.followUp),
            },
            { label: t("outbound.recipient"), value: detail.recipient },
            {
              label: t("outbound.currentAttempt"),
              value: detail.transport?.attemptId ?? t("outbound.notSubmitted"),
            },
          ]}
        />
        {!detail.retry.allowed && detail.retry.reason && (
          <Alert
            type="info"
            content={`${t("outbound.manualRetryUnavailable")} ${detail.retry.reason in retryReasons ? t(retryReasons[detail.retry.reason as keyof typeof retryReasons]) : detail.retry.reason}`}
          />
        )}
        {detail.transport && (
          <Collapse bordered={false}>
            <Collapse.Item
              name="facts"
              header={t("outbound.technicalDeliveryFacts")}
            >
              <Descriptions
                column={{ xs: 1, md: 2 }}
                data={[
                  {
                    label: t("outbound.currentRevision"),
                    value: detail.transport.revision,
                  },
                  {
                    label: t("outbound.providerAccepted"),
                    value: detail.transport.acceptedAt ? (
                      <LocalTime value={detail.transport.acceptedAt} />
                    ) : (
                      t("outbound.notConfirmed")
                    ),
                  },
                  {
                    label: t("outbound.delivered"),
                    value: detail.transport.deliveredAt ? (
                      <LocalTime value={detail.transport.deliveredAt} />
                    ) : (
                      t("outbound.notConfirmed")
                    ),
                  },
                  ...(detail.diagnostic?.evidence.smtpStatus
                    ? [
                        {
                          label: t("outbound.sMTPStatus"),
                          value: detail.diagnostic.evidence.smtpStatus,
                        },
                      ]
                    : []),
                  ...(detail.diagnostic?.evidence.smtpReplyCode
                    ? [
                        {
                          label: t("outbound.sMTPReplyCode"),
                          value: detail.diagnostic.evidence.smtpReplyCode,
                        },
                      ]
                    : []),
                  ...(detail.diagnostic?.evidence.bounceClass
                    ? [
                        {
                          label: t("outbound.bounceClassification"),
                          value: detail.diagnostic.evidence.bounceClass,
                        },
                      ]
                    : []),
                ]}
              />
            </Collapse.Item>
          </Collapse>
        )}
      </Card>
      <Card
        className={styles.card}
        bordered={false}
        title={t("outbound.deliveryOverview")}
        extra={
          <Tag color={statusColors[detail.status]} bordered={false}>
            {localizedStatus(detail.status)}
          </Tag>
        }
      >
        <Descriptions
          className={styles.descriptions}
          column={{ xs: 1, md: 2, xl: 3 }}
          layout="vertical"
          tableLayout="fixed"
          data={[
            {
              label: t("outbound.recipient"),
              value: `${detail.recipient} (${detail.recipientRole ?? "to"})`,
            },
            { label: t("outbound.from"), value: detail.from },
            {
              label: t("outbound.serviceCategory"),
              value: `${detail.service} / ${detail.category}`,
            },
            {
              label: t("outbound.acceptedAt"),
              value: <LocalTime value={detail.createdAt} />,
            },
            {
              label: t("outbound.lastUpdated"),
              value: <LocalTime value={detail.updatedAt} />,
            },
            {
              label: t("outbound.lifecycleEngagementCompliance"),
              value: `${localizedStatus(detail.lifecycle)} / ${localizedStatus(detail.engagement)} / ${localizedStatus(detail.compliance)}`,
            },
            {
              label: t("outbound.messageID"),
              value: (
                <Typography.Text copyable>
                  {detail.messageId ?? t("outbound.notReported")}
                </Typography.Text>
              ),
            },
            {
              label: t("outbound.deliveryID"),
              value: <Typography.Text copyable>{detail.id}</Typography.Text>,
            },
            {
              label: t("outbound.reference"),
              value: detail.referenceId ?? t("outbound.notSet"),
            },
          ]}
        />
      </Card>
      <Card className={styles.card} bordered={false}>
        <Tabs
          className={styles.detailTabs}
          defaultActiveTab="activity"
          headerPadding={false}
        >
          <Tabs.TabPane
            key="activity"
            title={t("outbound.activity", { count: detail.events.length })}
          >
            {detail.events.length ? (
              <Timeline>
                {detail.events.map((event) => {
                  const type = String(event.event_type);
                  return (
                    <Timeline.Item
                      key={String(event.id)}
                      dotColor={`rgb(var(--${colorForEvent(type)}-6))`}
                    >
                      <div className={styles.eventContent}>
                        <div className={styles.eventHeading}>
                          <Typography.Text bold>
                            {eventKey(type) ? t(eventKey(type)!) : type}
                          </Typography.Text>
                          {event.scope === "submission" && (
                            <Tag>{t("outbound.submissionEvent")}</Tag>
                          )}
                          <Typography.Text type="secondary">
                            <LocalTime value={timestamp(event.occurred_at)} />
                          </Typography.Text>
                        </div>
                        <Collapse bordered={false}>
                          <Collapse.Item
                            name="payload"
                            header={t("outbound.eventDetails")}
                          >
                            <JsonDetails value={event.canonical_payload} />
                          </Collapse.Item>
                        </Collapse>
                      </div>
                    </Timeline.Item>
                  );
                })}
              </Timeline>
            ) : (
              <Empty
                description={t(
                  "outbound.noDeliveryEventsYetActivityWillAppearHereAs",
                )}
              />
            )}
          </Tabs.TabPane>
          <Tabs.TabPane key="content" title={t("outbound.messageContent")}>
            {detail.content.content_policy === "sensitive" ? (
              <Alert
                showIcon
                type="info"
                content={t(
                  "outbound.sensitiveMessageContentIsEncryptedForDeliveryAndIs",
                )}
              />
            ) : detail.content.content_purged_at ? (
              <Alert
                showIcon
                type="info"
                content={t(
                  "outbound.messageContentHasExpiredUnderTheRetentionPolicyIdentifiers",
                )}
              />
            ) : (
              <div className={styles.tabPanel}>
                <Descriptions
                  className={styles.descriptions}
                  layout="vertical"
                  tableLayout="fixed"
                  column={{ xs: 1, md: 2 }}
                  data={[
                    { label: t("outbound.from"), value: detail.from },
                    ...(
                      [
                        [t("outbound.to"), detail.content.to_recipients],
                        [t("outbound.cc"), detail.content.cc_recipients],
                        [t("outbound.bcc"), detail.content.bcc_recipients],
                        [t("outbound.replyTo"), detail.content.reply_to],
                      ] as const
                    ).map(([label, addresses]) => ({
                      label,
                      value:
                        addresses
                          .map((address) =>
                            address.name
                              ? `${address.name} <${address.email}>`
                              : address.email,
                          )
                          .join(", ") || t("outbound.notSet"),
                    })),
                    {
                      label: t("outbound.attachments"),
                      value:
                        detail.content.attachment_snapshot
                          .map((item) => String(item.fileName ?? item.fileId))
                          .join(", ") || t("outbound.none"),
                    },
                    {
                      label: t("outbound.inReplyTo"),
                      value: detail.content.in_reply_to ?? t("outbound.notSet"),
                    },
                    {
                      label: t("outbound.references"),
                      value:
                        detail.content.references_ids.join(" ") ||
                        t("outbound.notSet"),
                    },
                  ]}
                />
                {Object.keys(detail.content.headers).length > 0 && (
                  <Collapse>
                    <Collapse.Item
                      name="headers"
                      header={t("outbound.customMailHeaders")}
                    >
                      <JsonDetails value={detail.content.headers} />
                    </Collapse.Item>
                  </Collapse>
                )}
                {detail.content.html_body || detail.content.text_body ? (
                  <Tabs
                    type="capsule"
                    defaultActiveTab={
                      detail.content.html_body ? "html" : "text"
                    }
                  >
                    {detail.content.html_body && (
                      <Tabs.TabPane
                        key="html"
                        title={t("outbound.hTMLPreview")}
                      >
                        <HostedMailReader kind="OUTBOUND" id={detail.id} />
                      </Tabs.TabPane>
                    )}
                    {detail.content.text_body && (
                      <Tabs.TabPane key="text" title={t("outbound.plainText")}>
                        <Input.TextArea
                          autoSize={{ minRows: 8, maxRows: 24 }}
                          readOnly
                          value={detail.content.text_body}
                        />
                      </Tabs.TabPane>
                    )}
                  </Tabs>
                ) : (
                  <Empty description={t("outbound.noSavedMessageContent")} />
                )}
              </div>
            )}
          </Tabs.TabPane>
          <Tabs.TabPane
            key="attempts"
            title={t("outbound.providerAttempts", {
              count: detail.attempts.length,
            })}
          >
            {detail.attempts.length ? (
              <Collapse defaultActiveKey={[String(detail.attempts[0].id)]}>
                {detail.attempts.map((attempt) => {
                  const status = String(attempt.status);
                  return (
                    <Collapse.Item
                      key={String(attempt.id)}
                      name={String(attempt.id)}
                      header={
                        <Space wrap>
                          <Typography.Text bold>
                            {t("outbound.attempt")}{" "}
                            {String(attempt.attempt_number)}
                          </Typography.Text>
                          <Typography.Text type="secondary">
                            {displayValue(attempt.provider_account)}
                          </Typography.Text>
                          <Tag color={colorForEvent(status)} bordered={false}>
                            {localizedStatus(status)}
                          </Tag>
                        </Space>
                      }
                    >
                      <div className={styles.tabPanel}>
                        {attempt.diagnostic && (
                          <Alert
                            showIcon
                            type="error"
                            title={t(
                              diagnosticPresentation(attempt.diagnostic).title,
                            )}
                            content={`${t(diagnosticPresentation(attempt.diagnostic).detail)} ${t(diagnosticPresentation(attempt.diagnostic).advice)}`}
                          />
                        )}
                        <Descriptions
                          className={styles.descriptions}
                          layout="vertical"
                          tableLayout="fixed"
                          column={{ xs: 1, md: 2, xl: 3 }}
                          data={[
                            {
                              label: t("outbound.submissionID"),
                              value: displayValue(attempt.submission_id),
                            },
                            {
                              label: t("outbound.provider"),
                              value: displayValue(attempt.provider_type),
                            },
                            {
                              label: t("outbound.providerExternalID"),
                              value: displayValue(attempt.external_message_id),
                            },
                            {
                              label: t("outbound.actualRFCMessageID"),
                              value: attempt.rfc_message_id
                                ? displayValue(attempt.rfc_message_id)
                                : t("outbound.unknownUnconfirmed"),
                            },
                            {
                              label: t("outbound.outcomeConfirmed"),
                              value:
                                attempt.outcome_determinate === true
                                  ? t("outbound.yes")
                                  : attempt.outcome_determinate === false
                                    ? t("outbound.no")
                                    : t("outbound.notReported"),
                            },
                            {
                              label: t("outbound.started"),
                              value: attempt.started_at ? (
                                <LocalTime
                                  value={timestamp(attempt.started_at)}
                                />
                              ) : (
                                t("outbound.notReported")
                              ),
                            },
                            {
                              label: t("outbound.finished"),
                              value: attempt.finished_at ? (
                                <LocalTime
                                  value={timestamp(attempt.finished_at)}
                                />
                              ) : (
                                t("outbound.notReported")
                              ),
                            },
                            ...(attempt.diagnostic
                              ? [
                                  {
                                    label: t(
                                      "outbound.diagnosticCategoryReason",
                                    ),
                                    value: `${attempt.diagnostic.code} / ${attempt.diagnostic.reasonCode ?? t("outbound.notRecorded")}`,
                                  },
                                ]
                              : []),
                            ...(attempt.retry_authorized_at
                              ? [
                                  {
                                    label: t("outbound.duplicateRiskAccepted"),
                                    span: 3,
                                    value: (
                                      <Space wrap>
                                        {displayValue(
                                          attempt.retry_authorized_by,
                                        )}
                                        <LocalTime
                                          value={timestamp(
                                            attempt.retry_authorized_at,
                                          )}
                                        />
                                      </Space>
                                    ),
                                  },
                                ]
                              : []),
                          ]}
                        />
                        <Collapse bordered={false}>
                          <Collapse.Item
                            name="routing"
                            header={t("outbound.providerSelection")}
                          >
                            <JsonDetails value={attempt.routing_snapshot} />
                          </Collapse.Item>
                        </Collapse>
                      </div>
                    </Collapse.Item>
                  );
                })}
              </Collapse>
            ) : (
              <Empty
                description={t(
                  "outbound.noProviderAttemptsYetTheMessageIsWaitingFor",
                )}
              />
            )}
          </Tabs.TabPane>
        </Tabs>
      </Card>
    </section>
  );
}
