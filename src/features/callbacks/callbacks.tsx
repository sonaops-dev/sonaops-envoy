"use client";

import { useTranslations } from "next-intl";
import { callbackSubscriptionTypes } from "@/contracts/callbacks";

import styles from "@/components/admin-views.module.css";

import {
  Alert,
  Button,
  Checkbox,
  Collapse,
  Descriptions,
  Form,
  Input,
  Modal,
  Space,
  Typography,
} from "@arco-design/web-react";
import {
  IconRefresh,
  IconRotateLeft,
  IconSend,
} from "@arco-design/web-react/icon";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useEffect, useState } from "react";

import {
  ActionButton,
  ActionForm,
  CopyableValue,
  type Data,
  DataTable,
  Field,
  Notice,
  EmptyState,
  Prerequisite,
  type Row,
  Secret,
  StatusTag,
  TableCard,
  date,
  record,
  useAction,
  value,
} from "@/components/admin-console-shared";
import { ResourceDetail } from "@/components/admin-resource-detail";

export function Callbacks({ data }: { data: Data }) {
  const t = useTranslations();
  const action = useAction();
  const services = (data.services ?? []).filter(
    (service) => service.status === "active",
  );
  const callbacks = data.callbacks ?? [];
  const deliveries = data.callbackDeliveries ?? [];
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(
    null,
  );
  const [editing, setEditing] = useState<Row | null>(null);
  const [endpointQuery, setEndpointQuery] = useState("");
  const endpointTerm = endpointQuery.trim().toLocaleLowerCase();
  const visibleCallbacks = endpointTerm
    ? callbacks.filter((callback) =>
        [
          value(callback, "name"),
          value(callback, "service"),
          value(callback, "url"),
          ...(Array.isArray(callback.subscribed_events)
            ? callback.subscribed_events.map(String)
            : []),
        ].some((item) => item.toLocaleLowerCase().includes(endpointTerm)),
      )
    : callbacks;
  const deadLetters = callbacks.reduce(
    (total, row) => total + Number(row.dead_letters ?? 0),
    0,
  );
  if (!services.length) {
    return (
      <Prerequisite
        title={t("callbacks.createAnActiveServiceFirst")}
        description={t("callbacks.callbacksAreOwnedByAServiceAndDeliverEvents")}
        href="/api-keys"
        action={t("callbacks.createAService")}
      />
    );
  }

  return (
    <Space direction="vertical" size="large" className={styles.stack}>
      <Alert
        type="info"
        content={
          <span>
            {t.rich("callbacks.configureInServices", {
              services: (chunks) => <Link href="/api-keys">{chunks}</Link>,
            })}
          </span>
        }
      />
      <Collapse bordered={false} className={styles.recovery}>
        <Collapse.Item
          name="advanced"
          header={
            <div className={styles.recoveryHeading}>
              <span>{t("callbacks.advancedRecovery")}</span>
              <Typography.Text type="secondary">
                {t("callbacks.deadLetterCount", { count: deadLetters })}
              </Typography.Text>
            </div>
          }
        >
          <div className={styles.recoveryBody}>
            <Typography.Text type="secondary">
              {deadLetters
                ? t("callbacks.recoveryGuidance")
                : t("callbacks.recoveryEmpty")}
            </Typography.Text>
            <ActionButton
              disabled={!deadLetters}
              body={{
                method: "POST",
                path: "/api/admin/callback-replays",
                payload: {},
              }}
              confirmOkText={t("callbacks.replay")}
              confirmText={t(
                "callbacks.replayEligibleDeadLettersAcrossAllActiveEndpointsExpired",
              )}
              confirmTitle={t("callbacks.replayEligibleDeadLetters")}
            >
              <IconRotateLeft />
              {t("callbacks.replayEligibleDeadLettersAction")}
            </ActionButton>
          </div>
        </Collapse.Item>
      </Collapse>
      <TableCard title={t("callbacks.callbackEndpoints")}>
        <div className={styles.toolbar}>
          <Input.Search
            className={styles.search}
            allowClear
            placeholder={t("callbacks.filterEndpoints")}
            aria-label={t("callbacks.filterEndpoints")}
            value={endpointQuery}
            onChange={setEndpointQuery}
          />
          <Typography.Text type="secondary" className={styles.resultCount}>
            {endpointTerm
              ? t("common.matchingLoadedCount", {
                  count: visibleCallbacks.length,
                  total: callbacks.length,
                })
              : t("common.loadedCount", { count: callbacks.length })}
          </Typography.Text>
        </div>
        {visibleCallbacks.length ? (
          <div className={styles.endpointList}>
            {visibleCallbacks.map((callback) => (
              <article
                key={value(callback, "id")}
                className={styles.endpointCard}
              >
                <div className={styles.endpointHeader}>
                  <div className={styles.endpointIdentity}>
                    <Typography.Text bold>
                      {value(callback, "name")}
                    </Typography.Text>
                    <Typography.Text type="secondary">
                      {value(callback, "service")}
                    </Typography.Text>
                  </div>
                  <StatusTag>{value(callback, "status")}</StatusTag>
                </div>
                <div className={styles.endpointSection}>
                  <Typography.Text
                    type="secondary"
                    className={styles.endpointLabel}
                  >
                    {t("callbacks.eventCallbackURL")}
                  </Typography.Text>
                  <Typography.Text
                    className={styles.endpointUrl}
                    copyable={{ text: value(callback, "url") }}
                  >
                    {value(callback, "url") || "—"}
                  </Typography.Text>
                </div>
                <div className={styles.endpointSection}>
                  <Typography.Text
                    type="secondary"
                    className={styles.endpointLabel}
                  >
                    {t("callbacks.events")}
                  </Typography.Text>
                  <div className={styles.eventTokens}>
                    {Array.isArray(callback.subscribed_events) &&
                    callback.subscribed_events.length
                      ? callback.subscribed_events.map((event) => (
                          <span
                            className={styles.eventToken}
                            key={String(event)}
                          >
                            {String(event)}
                          </span>
                        ))
                      : "—"}
                  </div>
                </div>
                <div className={styles.endpointFooter}>
                  <div className={styles.endpointStats}>
                    <span>
                      <Typography.Text type="secondary">
                        {t("callbacks.dLQ")}
                      </Typography.Text>
                      <Typography.Text bold>
                        {value(callback, "dead_letters")}
                      </Typography.Text>
                    </span>
                    <span>
                      <Typography.Text type="secondary">
                        {t("callbacks.inFlight")}
                      </Typography.Text>
                      <Typography.Text bold>
                        {value(callback, "in_flight")}
                      </Typography.Text>
                    </span>
                  </div>
                  <div className={styles.actions}>
                    {callback.status === "active" && (
                      <Button
                        loading={action.pending}
                        onClick={async () => {
                          try {
                            const result = record(
                              await action.run({
                                method: "POST",
                                path: `/api/admin/callback-endpoints/${encodeURIComponent(String(callback.id))}/tests`,
                                payload: { id: callback.id },
                              }),
                            );
                            if (typeof result.deliveryId === "string")
                              setSelectedDeliveryId(result.deliveryId);
                          } catch {
                            /* The inline notice shows the failure. */
                          }
                        }}
                      >
                        <IconSend />
                        {t("callbacks.test")}
                      </Button>
                    )}
                    <Button
                      disabled={!callback.url}
                      onClick={() => setEditing(callback)}
                    >
                      {t("callbacks.manageCallback")}
                    </Button>
                    {Number(callback.dead_letters ?? 0) > 0 && (
                      <ActionButton
                        body={{
                          method: "POST",
                          path: "/api/admin/callback-replays",
                          payload: { endpointId: callback.id },
                        }}
                        confirmTitle={t("callbacks.replayEndpointDeadLetters")}
                        confirmText={t(
                          "callbacks.endpointHasRecordedDeadLettersOnlyRetainedPayloadsFor",
                          {
                            endpoint: value(callback, "name"),
                            count: Number(callback.dead_letters ?? 0),
                          },
                        )}
                      >
                        <IconRotateLeft />
                        {t("callbacks.replayEndpoint")}
                      </ActionButton>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState
            text={t(
              endpointTerm
                ? "callbacks.noMatchingEndpoints"
                : "callbacks.noEndpoints",
            )}
          />
        )}
      </TableCard>
      <Notice notice={action.notice} />
      <TableCard title={t("callbacks.callbackDeliveryHistory")}>
        <DataTable
          pagination={false}
          searchable={false}
          data={deliveries}
          minWidth="1080px"
          columns={[
            {
              title: t("callbacks.eventDelivery"),
              width: 260,
              render: (_, item) => (
                <Space direction="vertical" size="mini">
                  <Button
                    type="text"
                    size="small"
                    onClick={() => setSelectedDeliveryId(value(item, "id"))}
                  >
                    {value(item, "event_type")}
                  </Button>
                  <Typography.Text
                    type="secondary"
                    ellipsis={{ showTooltip: true }}
                  >
                    {value(item, "id")}
                  </Typography.Text>
                </Space>
              ),
            },
            {
              title: t("callbacks.endpoint"),
              render: (_, item) => value(item, "endpoint"),
            },
            {
              title: t("callbacks.status"),
              render: (_, item) => (
                <StatusTag>{value(item, "status")}</StatusTag>
              ),
            },
            {
              title: t("callbacks.attemptsHTTP"),
              render: (_, item) =>
                `${value(item, "attempt_count")} / ${value(item, "response_code") || t("callbacks.noResponse")}`,
            },
            {
              title: t("callbacks.nextAttempt"),
              render: (_, item) =>
                ["pending", "retrying", "delivering"].includes(
                  value(item, "status"),
                )
                  ? date(item.next_attempt_at)
                  : t("callbacks.notScheduled"),
            },
            {
              title: t("callbacks.lastError"),
              render: (_, item) => (
                <Typography.Text ellipsis={{ showTooltip: true }}>
                  {value(item, "last_error") || "—"}
                </Typography.Text>
              ),
            },
            {
              title: t("callbacks.action"),
              render: (_, item) =>
                item.status === "dead_letter" && !item.payload_purged_at ? (
                  <ActionButton
                    body={{
                      method: "POST",
                      path: `/api/admin/callback-replays`,
                      payload: { deliveryId: item.id },
                    }}
                    confirmText={t(
                      "callbacks.queueCallbackDeliveryForEndpointAgain",
                      {
                        delivery: value(item, "id"),
                        endpoint: value(item, "endpoint"),
                      },
                    )}
                  >
                    {t("callbacks.replay")}
                  </ActionButton>
                ) : (
                  <Button
                    size="small"
                    onClick={() => setSelectedDeliveryId(value(item, "id"))}
                  >
                    {t("callbacks.details")}
                  </Button>
                ),
            },
          ]}
        />
      </TableCard>
      {editing && (
        <EditCallback
          key={value(editing, "id")}
          callback={callbacks.find((item) => item.id === editing.id) ?? editing}
          onClose={() => setEditing(null)}
        />
      )}
      {selectedDeliveryId && (
        <ResourceDetail
          key={selectedDeliveryId}
          title={t("callbacks.callbackDelivery")}
          path={`/api/admin/callback-deliveries/${encodeURIComponent(selectedDeliveryId)}`}
          onClose={() => setSelectedDeliveryId(null)}
        >
          {(item) => (
            <>
              <Descriptions
                column={1}
                layout="vertical"
                tableLayout="fixed"
                data={[
                  {
                    label: t("callbacks.status"),
                    value: <StatusTag>{value(item, "status")}</StatusTag>,
                  },
                  {
                    label: t("callbacks.endpoint"),
                    value: value(item, "endpoint"),
                  },
                  { label: "URL", value: value(item, "url") },
                  {
                    label: t("callbacks.deliveryID"),
                    value: (
                      <CopyableValue
                        text={value(item, "id")}
                        label={t("callbacks.callbackDeliveryID")}
                      />
                    ),
                  },
                  {
                    label: t("callbacks.eventID"),
                    value: (
                      <CopyableValue
                        text={value(item, "event_id")}
                        label={t("callbacks.eventIdLabel")}
                      />
                    ),
                  },
                  {
                    label: t("callbacks.attempts"),
                    value: value(item, "attempt_count"),
                  },
                  {
                    label: t("callbacks.hTTPResponse"),
                    value:
                      value(item, "response_code") || t("callbacks.noResponse"),
                  },
                  {
                    label: t("callbacks.created"),
                    value: date(item.created_at),
                  },
                  {
                    label: t("callbacks.nextAttempt"),
                    value: ["pending", "retrying", "delivering"].includes(
                      value(item, "status"),
                    )
                      ? date(item.next_attempt_at)
                      : t("callbacks.notScheduled"),
                  },
                ]}
              />
              {item.last_error ? (
                <Alert
                  type="error"
                  content={value(item, "last_error")}
                  showIcon
                />
              ) : null}
              {item.payload_purged_at ? (
                <Alert
                  type="info"
                  content={t(
                    "callbacks.payloadRemovedUnderTheRetentionPolicyThisCallbackCannot",
                  )}
                />
              ) : (
                <Collapse>
                  <Collapse.Item
                    name="payload"
                    header={t("callbacks.signedEventPayload")}
                  >
                    <pre className={styles.code}>
                      {JSON.stringify(item.payload, null, 2)}
                    </pre>
                  </Collapse.Item>
                </Collapse>
              )}
              {item.status === "dead_letter" ? (
                <ActionButton
                  danger
                  body={{
                    method: "POST",
                    path: `/api/admin/callback-deliveries/${encodeURIComponent(String(item.id))}/termination`,
                    payload: { id: item.id },
                  }}
                  confirmText={t(
                    "callbacks.permanentlyStopRecoveryRetentionCanThenClearThePayload",
                  )}
                >
                  {t("callbacks.terminateRecovery")}
                </ActionButton>
              ) : null}
              {item.status === "dead_letter" && !item.payload_purged_at ? (
                <ActionButton
                  body={{
                    method: "POST",
                    path: `/api/admin/callback-replays`,
                    payload: { deliveryId: item.id },
                  }}
                  confirmText={t(
                    "callbacks.queueCallbackDeliveryForEndpointAgain",
                    {
                      delivery: value(item, "id"),
                      endpoint: value(item, "endpoint"),
                    },
                  )}
                >
                  {t("callbacks.replayThisDelivery")}
                </ActionButton>
              ) : null}
            </>
          )}
        </ResourceDetail>
      )}
    </Space>
  );
}

function EditCallback({
  callback,
  onClose,
}: {
  callback: Row;
  onClose: () => void;
}) {
  const t = useTranslations();
  const action = useAction();
  const rotation = useAction();
  const router = useRouter();
  const [form] = Form.useForm();
  const initialEvents = Array.isArray(callback.subscribed_events)
    ? callback.subscribed_events.map(String)
    : [];
  const [events, setEvents] = useState(initialEvents);
  const [secret, setSecret] = useState("");
  const endpointPath = `/api/admin/callback-endpoints/${encodeURIComponent(String(callback.id))}`;
  const paused = callback.status === "disabled";
  const inFlight = Number(callback.in_flight ?? 0);

  useEffect(() => {
    if (!paused || inFlight === 0) return;
    const timer = window.setInterval(() => router.refresh(), 2000);
    return () => window.clearInterval(timer);
  }, [paused, inFlight, router]);

  async function toggle(enabled: boolean) {
    try {
      await rotation.run({
        method: "PATCH",
        path: endpointPath,
        payload: { id: callback.id, enabled },
      });
      rotation.setNotice(
        enabled
          ? t("callbacks.deliveryResumedReplayFailedCallbacksIfNeeded")
          : t("callbacks.deliveryPausedWaitingForActiveRequestsToFinish"),
      );
    } catch {
      /* Inline notice owns the failure. */
    }
  }

  function generateSecret() {
    Modal.confirm({
      title: t("callbacks.generateANewCallbackSecret"),
      content: t(
        "callbacks.theCurrentSecretWillStopWorkingImmediatelyUpdateThe",
      ),
      okText: t("callbacks.generateSecret"),
      onOk: async () => {
        const result = (await rotation.run({
          method: "PUT",
          path: `${endpointPath}/signing-secret`,
          payload: {},
        })) as { secret: string };
        setSecret(result.secret);
        rotation.setNotice(
          t(
            "callbacks.newSecretGeneratedUpdateTheConsumerBeforeResumingDelivery",
          ),
        );
      },
    });
  }

  function resume() {
    if (!secret) {
      void toggle(true);
      return;
    }
    Modal.confirm({
      title: t("callbacks.resumeCallbackDelivery"),
      content: t("callbacks.confirmThatTheConsumerNowUsesTheNewSecret"),
      okText: t("callbacks.resumeDelivery"),
      onOk: () => toggle(true),
    });
  }

  return (
    <Modal
      title={t("callbacks.manageCallback")}
      style={{ width: 640, maxWidth: "calc(100vw - 32px)" }}
      visible
      footer={null}
      onCancel={() => {
        if (!secret) {
          onClose();
          return;
        }
        Modal.confirm({
          title: t("callbacks.closeSecretView"),
          content: t("callbacks.thisSecretCannotBeShownAgainSaveItIn"),
          okText: t("callbacks.closeView"),
          onOk: onClose,
        });
      }}
    >
      <Space direction="vertical" size="large" className={styles.stack}>
        <Space direction="vertical" size="small" className={styles.stack}>
          <Typography.Text bold>{t("callbacks.subscriptions")}</Typography.Text>
          <Typography.Text type="secondary">
            {value(callback, "url")}
          </Typography.Text>
          <ActionForm fieldErrors={action.fields} form={form} layout="vertical">
            <Field label={t("callbacks.events")} required>
              <Checkbox.Group
                className={styles.eventChoices}
                value={events}
                onChange={(next) => setEvents(next.map(String))}
                options={[...callbackSubscriptionTypes]}
              />
            </Field>
          </ActionForm>
          <Button
            size="small"
            loading={action.pending}
            disabled={!events.length}
            onClick={async () => {
              await form.validate();
              try {
                await action.run({
                  method: "PUT",
                  path: `${endpointPath}/subscriptions`,
                  payload: { id: callback.id, events },
                });
              } catch {
                /* Preserve the form for correction. */
              }
            }}
          >
            {t("callbacks.saveSubscriptions")}
          </Button>
          <Notice notice={action.notice} />
        </Space>
        <Space direction="vertical" size="small" className={styles.stack}>
          <Typography.Text bold>{t("callbacks.signingSecret")}</Typography.Text>
          {paused && inFlight > 0 && (
            <Alert
              type="info"
              content={t("callbacks.waitingForInFlightToFinish", {
                count: inFlight,
              })}
            />
          )}
          <Space wrap>
            {!paused && (
              <Button
                size="small"
                loading={rotation.pending}
                onClick={() => void toggle(false)}
              >
                {t("callbacks.pauseDelivery")}
              </Button>
            )}
            {paused && inFlight > 0 && (
              <Button
                size="small"
                icon={<IconRefresh />}
                onClick={() => router.refresh()}
              >
                {t("callbacks.refreshStatus")}
              </Button>
            )}
            {paused && inFlight === 0 && !secret && (
              <Button
                size="small"
                type="primary"
                loading={rotation.pending}
                onClick={generateSecret}
              >
                {t("callbacks.generateNewSecret")}
              </Button>
            )}
            {paused && (
              <Button
                size="small"
                disabled={inFlight > 0 || rotation.pending}
                onClick={resume}
              >
                {t("callbacks.resumeDelivery")}
              </Button>
            )}
          </Space>
          {secret && <Secret value={secret} />}
          <Notice notice={rotation.notice} />
        </Space>
      </Space>
    </Modal>
  );
}
