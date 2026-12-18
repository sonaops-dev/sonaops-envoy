"use client";

import { useTranslations } from "next-intl";
import {
  AdminActionError,
  adminErrorMessage,
} from "@/i18n/admin-error-presentation";
import {
  ActionButton,
  ActionForm,
  type Data,
  DnsRecords,
  Field,
  formValue,
  type FormValues,
  formValues,
  mutate,
  Notice,
  record,
  requiredRule,
  type Row,
  rows,
  StatusTag,
  useAction,
  value,
} from "@/components/admin-console-shared";
import styles from "@/components/admin-views.module.css";
import {
  FormDrawer,
  focusFormError,
  useFormDrawer,
} from "@/components/form-drawer";
import { PageHeader } from "@/components/page-header";
import { LocalTime } from "@/components/local-time";
import { AddDomainProvider } from "@/features/outbound/config-editors";
import {
  Button,
  Card,
  Checkbox,
  Collapse,
  Empty,
  Form,
  Grid,
  Input,
  Message,
  Modal,
  Space,
  Typography,
} from "@arco-design/web-react";
import {
  IconPlus,
  IconRefresh,
  IconSettings,
} from "@arco-design/web-react/icon";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { useRouter } from "next/navigation";

function IdentityRecoveryActions({ identity }: { identity: Row }) {
  const t = useTranslations();
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "request" | "polling">("idle");
  const [notice, setNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const request = useRef<AbortController | null>(null);
  const identityId = value(identity, "id");
  const providerType = value(identity, "type");
  const basePath = `/api/admin/provider-identities/${encodeURIComponent(identityId)}`;
  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (phase !== "polling") return;
    const controller = new AbortController();
    const deadline = Date.now() + 180_000;
    const deadlineTimer = setTimeout(() => {
      controller.abort();
      setPhase("idle");
      setNotice({
        kind: "success",
        text: t("channels.automaticPageChecksHaveStoppedAfter3MinutesUse"),
      });
    }, 180_000);
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        const result = record(
          await mutate(
            { method: "POST", path: `${basePath}/refresh`, payload: {} },
            controller.signal,
          ),
        );
        if (controller.signal.aborted) return;
        router.refresh();
        if (result.status === "verified" || result.status === "failed") {
          setPhase("idle");
          setNotice(
            result.status === "verified"
              ? {
                  kind: "success",
                  text: t(
                    "channels.domainVerifiedTheLatestProviderRecordsAreDisplayedBelow",
                  ),
                }
              : {
                  kind: "error",
                  text: t(
                    "channels.dNSVerificationFailedReviewTheProviderRecordsAndCorrect",
                  ),
                },
          );
        } else if (Date.now() >= deadline) {
          setPhase("idle");
          setNotice({
            kind: "success",
            text: t(
              "channels.verificationIsStillPendingAutomaticPageChecksHaveStopped",
            ),
          });
        } else {
          timer = setTimeout(() => void poll(), 10_000);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        setPhase("idle");
        setNotice({
          kind: "error",
          text: t(
            "channels.automaticSyncStoppedTheLastSuccessfullySyncedRecordsAre",
            {
              error: adminErrorMessage(error, t),
            },
          ),
        });
      }
    }
    timer = setTimeout(() => void poll(), 5_000);
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearTimeout(deadlineTimer);
    };
  }, [phase, basePath, router, t]);

  async function run(operation: "refresh" | "verify" | "reconcile") {
    // The ref also guards rapid clicks before React renders the loading state.
    if (request.current || phase !== "idle") return;
    const controller = new AbortController();
    request.current = controller;
    setPhase("request");
    setNotice(null);
    try {
      const result = record(
        await mutate(
          { method: "POST", path: `${basePath}/${operation}`, payload: {} },
          controller.signal,
        ),
      );
      if (controller.signal.aborted) return;
      router.refresh();
      const verifying =
        operation === "verify" && result.verificationRequested === true;
      setPhase(verifying ? "polling" : "idle");
      setNotice({
        kind: "success",
        text: verifying
          ? t(
              "channels.dNSVerificationSubmittedCheckingTheProviderEvery10Seconds",
            )
          : t("notices.PROVIDER_RECORDS_SYNCED"),
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      setPhase("idle");
      setNotice({
        kind: "error",
        text: adminErrorMessage(error, t),
      });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  const busy = phase !== "idle";
  return (
    <Space direction="vertical" size="small" className={styles.stack}>
      <Space wrap>
        <Button
          disabled={busy}
          loading={phase === "request"}
          onClick={() => void run("refresh")}
        >
          <IconRefresh />
          {t("channels.syncProvider")}
        </Button>
        {providerType === "resend" && (
          <>
            <Button disabled={busy} onClick={() => void run("verify")}>
              {t("channels.verifyDNS")}
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                Modal.confirm({
                  title: t("channels.repairProviderBinding"),
                  content: t(
                    "channels.findThisExactDomainInTheSelectedProviderAccount",
                  ),
                  onOk: () => run("reconcile"),
                })
              }
            >
              {t("channels.repairBinding")}
            </Button>
          </>
        )}
        {phase === "polling" && (
          <Button
            onClick={() => {
              setPhase("idle");
              setNotice({
                kind: "success",
                text: t(
                  "channels.automaticPageChecksStoppedUseSyncProviderToCheck",
                ),
              });
            }}
          >
            {t("channels.stopPageChecks")}
          </Button>
        )}
      </Space>
      <Notice notice={notice} />
    </Space>
  );
}

function InboundSourcesEditor({
  domain,
  providers,
  onClose,
}: {
  domain: Row;
  providers: Row[];
  onClose: () => void;
}) {
  const t = useTranslations();
  const action = useAction();
  const [selected, setSelected] = useState<string[]>(() =>
    rows(domain.inbound_source_account_ids).map(String),
  );
  return (
    <Modal
      title={t("channels.inboundSources", { domain: value(domain, "domain") })}
      visible
      onCancel={onClose}
      confirmLoading={action.pending}
      onOk={async () => {
        try {
          await action.run({
            method: "PUT",
            path: `/api/admin/domains/${encodeURIComponent(value(domain, "id"))}/inbound-sources`,
            payload: { accountIds: selected },
          });
          onClose();
        } catch {
          /* The notice retains the failure. */
        }
      }}
    >
      <Space direction="vertical" size="medium" className={styles.stack}>
        <Typography.Text type="secondary">
          {t("channels.onlySignedInboundEventsFromSelectedAccountsCanReach")}
        </Typography.Text>
        <Checkbox.Group
          value={selected}
          onChange={(next) => setSelected(next.map(String))}
          options={providers.map((provider) => ({
            value: value(provider, "id"),
            label: `${value(provider, "name")} (${provider.status === "active" && provider.webhook_status === "active" && provider.security_configured ? t("channels.ready") : t("channels.notReady")})`,
          }))}
        />
        <Notice notice={action.notice} />
      </Space>
    </Modal>
  );
}

export function Domains({
  data,
  title,
  description,
}: {
  data: Data;
  title: string;
  description: string;
}) {
  const t = useTranslations();
  const [addingProvider, setAddingProvider] = useState<Row | null>(null);
  const [editingInbound, setEditingInbound] = useState<Row | null>(null);
  const action = useAction();
  const [draftDomain, setDraftDomain] = useState("");
  const [form] = Form.useForm();
  const firstInput = useRef<ComponentRef<typeof Input>>(null);
  const primaryTrigger = useRef<HTMLButtonElement>(null);
  const submitting = useRef(false);
  const drawer = useFormDrawer({
    pending: action.pending,
    fallback: primaryTrigger,
    onReset: () => {
      form.resetFields();
      action.reset();
      setDraftDomain("");
    },
  });
  const domains = rows(data.domains);
  const descriptors = rows(data.descriptors);
  const managedTypes = new Set(
    descriptors
      .filter((item) => record(item.capabilities).domainManagement === true)
      .map((item) => value(item, "type")),
  );
  const allProviders = rows(data.providers);
  const providers = allProviders.filter(
    (provider) => provider.status === "active",
  );
  const readyInbound = providers.filter(
    (provider) =>
      provider.webhook_status === "active" &&
      provider.security_configured === true,
  );

  async function submit(values: FormValues) {
    if (submitting.current) return;
    submitting.current = true;
    const allowedAccountIds = new Set(
      providers
        .filter((provider) => {
          const type = value(provider, "type");
          const mailgunDomain =
            type === "mailgun"
              ? String(
                  record(provider.public_config).sendingDomain ?? "",
                ).toLowerCase()
              : "";
          return (
            !mailgunDomain ||
            !draftDomain.trim() ||
            mailgunDomain === draftDomain.trim().toLowerCase()
          );
        })
        .map((provider) => value(provider, "id")),
    );
    try {
      const result = record(
        await action.run({
          method: "POST",
          path: `/api/admin/domains`,
          payload: {
            domain: formValue(values, "domain"),
            accountIds: formValues(values, "accountIds").filter((id) =>
              allowedAccountIds.has(id),
            ),
            ...(readyInbound.length > 1
              ? { inboundAccountIds: formValues(values, "inboundAccountIds") }
              : {}),
          },
        }),
      );
      const failures = rows(result.identities).some(
        (identity) => identity.status === "failed",
      );
      if (failures) Message.warning(t("channels.domainAddedPartial"));
      else
        Message.success(
          formValues(values, "accountIds").length
            ? t("channels.domainAdded")
            : t("channels.domainAddedInbound"),
        );
      drawer.complete();
    } catch (error) {
      if (error instanceof AdminActionError)
        focusFormError(form, Object.keys(error.fields)[0]);
    } finally {
      submitting.current = false;
    }
  }

  return (
    <Space direction="vertical" size="large" className={styles.stack}>
      <PageHeader
        title={title}
        description={description}
        actions={
          <Button
            ref={primaryTrigger}
            type="primary"
            icon={<IconPlus />}
            onClick={drawer.openFrom}
          >
            {t("channels.addDomain")}
          </Button>
        }
      />
      <FormDrawer
        title={t("channels.addDomain")}
        visible={drawer.visible}
        pending={action.pending}
        submitLabel={t("channels.addDomain")}
        onClose={drawer.close}
        onSubmit={() => form.submit()}
        afterClose={drawer.afterClose}
        afterOpen={() => firstInput.current?.focus()}
      >
        <Space direction="vertical" size="large" className={styles.stack}>
          <Typography.Text type="secondary">
            {t("channels.addADomainForInboundMailOrSelectProvider")}
          </Typography.Text>
          <ActionForm
            form={form}
            scrollToFirstError
            onSubmitFailed={(errors) =>
              focusFormError(form, Object.keys(errors)[0])
            }
            fieldErrors={action.fields}
            layout="vertical"
            onSubmit={(values) => void submit(values as FormValues)}
            onValuesChange={(changed) => {
              drawer.markDirty();
              if ("domain" in changed)
                setDraftDomain(String(changed.domain ?? ""));
            }}
          >
            <Grid.Row gutter={[16, 0]}>
              <Grid.Col xs={24}>
                <Field
                  field="domain"
                  label={t("channels.domain")}
                  required
                  rules={requiredRule}
                >
                  <Input
                    ref={firstInput}
                    placeholder="mail.example.com"
                    allowClear
                  />
                </Field>
              </Grid.Col>
              <Grid.Col xs={24}>
                <Field
                  field={providers.length ? "accountIds" : undefined}
                  label={t("channels.providerAccounts")}
                  hint={
                    providers.length
                      ? t(
                          "channels.optionalForInboundOnlyDomainsResendAndAmazonSES",
                        )
                      : t("channels.youCanRegisterAnInboundOnlyDomainNowAnd")
                  }
                >
                  {providers.length ? (
                    <Checkbox.Group
                      options={providers.map((provider) => {
                        const type = value(provider, "type");
                        const mailgunDomain =
                          type === "mailgun"
                            ? String(
                                record(provider.public_config).sendingDomain ??
                                  "",
                              ).toLowerCase()
                            : "";
                        const incompatible = Boolean(
                          mailgunDomain &&
                          draftDomain.trim() &&
                          mailgunDomain !== draftDomain.trim().toLowerCase(),
                        );
                        return {
                          value: value(provider, "id"),
                          disabled: incompatible,
                          label: (
                            <Space size="mini" wrap>
                              <Typography.Text>
                                {value(provider, "name")}
                              </Typography.Text>
                              <Typography.Text type="secondary">
                                {incompatible
                                  ? t("channels.uses", {
                                      domain: mailgunDomain,
                                    })
                                  : managedTypes.has(type)
                                    ? t("channels.dNSRecordsHere")
                                    : t("channels.verifyAtProvider")}
                              </Typography.Text>
                            </Space>
                          ),
                        };
                      })}
                    />
                  ) : (
                    <Space direction="vertical" size="small" align="start">
                      <Typography.Text type="secondary">
                        {allProviders.length
                          ? t(
                              "channels.noProviderAccountsAreReadyEnableAnAccountIf",
                            )
                          : t(
                              "channels.noProviderAccountsConnectedYetConnectOneAndRun",
                            )}
                      </Typography.Text>
                      <Button
                        href="/providers"
                        type="text"
                        icon={<IconSettings />}
                      >
                        {t("channels.manageProviderAccounts")}
                      </Button>
                    </Space>
                  )}
                </Field>
              </Grid.Col>
              <Grid.Col xs={24} className={styles.formNotice}>
                {readyInbound.length > 1 && (
                  <Field
                    field="inboundAccountIds"
                    label={t("channels.inboundSourceAccounts")}
                    hint={t(
                      "channels.selectTheAccountsConfiguredToReceiveThisDomainLeave",
                    )}
                  >
                    <Checkbox.Group
                      options={readyInbound.map((provider) => ({
                        value: value(provider, "id"),
                        label: value(provider, "name"),
                      }))}
                    />
                  </Field>
                )}
                {readyInbound.length === 1 && (
                  <Typography.Text type="secondary">
                    {t("channels.autoInboundSource", {
                      provider: value(readyInbound[0], "name"),
                    })}
                  </Typography.Text>
                )}
                {!readyInbound.length && (
                  <Typography.Text type="secondary">
                    {t(
                      "channels.noInboundSourceIsReadyConfigureAProviderWebhook",
                    )}
                  </Typography.Text>
                )}
              </Grid.Col>
            </Grid.Row>
          </ActionForm>
          <Notice
            notice={action.notice?.kind === "error" ? action.notice : null}
          />
        </Space>
      </FormDrawer>
      {!domains.length && (
        <Card>
          <Empty
            description={
              <Space direction="vertical" align="center" size="medium">
                <Typography.Text type="secondary">
                  {t("channels.noDomains")}
                </Typography.Text>
                <Button icon={<IconPlus />} onClick={drawer.openFrom}>
                  {t("channels.addDomain")}
                </Button>
              </Space>
            }
          />
        </Card>
      )}
      {domains.map((domain) => (
        <Card
          className={styles.card}
          key={value(domain, "id")}
          title={
            <Space>
              <Typography.Text code>{value(domain, "domain")}</Typography.Text>
              {Boolean(domain.archived_at) && (
                <StatusTag>{"archived"}</StatusTag>
              )}
            </Space>
          }
          extra={
            <Space wrap>
              <Button size="small" onClick={() => setEditingInbound(domain)}>
                {t("channels.inboundSourcesLabel")}
              </Button>
              <Button size="small" onClick={() => setAddingProvider(domain)}>
                {t("channels.addProvider")}
              </Button>
              {!domain.archived_at && (
                <ActionButton
                  danger
                  confirmText={t(
                    "channels.archiveThisDomainThisDisablesTheDomainAndRemoves",
                  )}
                  body={{
                    method: "POST",
                    path: `/api/admin/domains/${encodeURIComponent(String(domain.id))}/archive`,
                    payload: {},
                  }}
                >
                  {t("channels.archive")}
                </ActionButton>
              )}
              <ActionButton
                danger
                confirmText={t(
                  "channels.removeThisDomainFromEnvoyReferencedDomainsMustBe",
                )}
                body={{
                  method: "DELETE",
                  path: `/api/admin/domains/${encodeURIComponent(String(domain.id))}`,
                  payload: {},
                }}
              >
                {t("channels.delete")}
              </ActionButton>
              <ActionButton
                body={{
                  method: "PATCH",
                  path: `/api/admin/domains/${encodeURIComponent(String(domain.id))}`,
                  payload: {
                    id: domain.id,
                    enabled: domain.status !== "active",
                  },
                }}
              >
                {domain.archived_at
                  ? t("channels.restore")
                  : domain.status === "active"
                    ? t("channels.disable")
                    : t("channels.enable")}
              </ActionButton>
            </Space>
          }
        >
          <div className={styles.domainSummary}>
            <div className={styles.domainSummaryGroup}>
              <Typography.Text type="secondary">
                {t("channels.inbound")}
              </Typography.Text>
              {domain.status !== "active" ? (
                <StatusTag>{"disabled"}</StatusTag>
              ) : Number(domain.receiving_service_count) ? (
                <Typography.Text>
                  {t("channels.receivingServices", {
                    count: Number(domain.receiving_service_count),
                  })}
                </Typography.Text>
              ) : (
                <Typography.Text type="secondary">
                  {t("channels.noReceivingService")}
                </Typography.Text>
              )}
              {!Number(domain.receiving_service_count) && (
                <Button href="/api-keys" type="text" size="small">
                  {t("channels.configureService")}
                </Button>
              )}
            </div>
            <div className={styles.domainSummaryGroup}>
              <Typography.Text type="secondary">
                {t("channels.sources")}
              </Typography.Text>
              <Typography.Text>
                {rows(domain.inbound_source_account_ids)
                  .map(
                    (id) =>
                      value(
                        allProviders.find((provider) => provider.id === id) ??
                          {},
                        "name",
                      ) || String(id),
                  )
                  .join(", ") || t("channels.none")}
              </Typography.Text>
            </div>
          </div>
          <Collapse bordered>
            {rows(domain.identities).map((identity) => (
              <Collapse.Item
                key={value(identity, "id")}
                name={value(identity, "id")}
                header={
                  <Space size="small" wrap>
                    <Typography.Text>
                      {value(identity, "account")}
                    </Typography.Text>
                    <StatusTag>
                      {identity.archivedAt
                        ? "archived"
                        : value(identity, "status")}
                    </StatusTag>
                  </Space>
                }
                extra={
                  <Space size="small" wrap>
                    {!managedTypes.has(value(identity, "type")) && (
                      <Typography.Text type="secondary">
                        {t("channels.verifiedInProviderDashboard")}
                      </Typography.Text>
                    )}
                    <ActionButton
                      body={{
                        method: "PATCH",
                        path: `/api/admin/provider-identities/${encodeURIComponent(String(identity.id))}`,
                        payload: {
                          id: identity.id,
                          enabled: identity.status === "disabled",
                        },
                      }}
                    >
                      {identity.archivedAt
                        ? t("channels.restore")
                        : identity.status === "disabled"
                          ? t("channels.enable")
                          : t("channels.disable")}
                    </ActionButton>
                  </Space>
                }
              >
                <Space
                  direction="vertical"
                  size="small"
                  style={{ width: "100%" }}
                >
                  <Typography.Text type="secondary">
                    {t("channels.providerIdentity")}
                  </Typography.Text>
                  <Typography.Text code>
                    {value(identity, "externalId") || t("channels.notReported")}
                  </Typography.Text>
                  <Typography.Text type="secondary">
                    {t("channels.lastSynced")}{" "}
                    {identity.lastCheckedAt ? (
                      <LocalTime value={String(identity.lastCheckedAt)} />
                    ) : (
                      t("channels.never")
                    )}
                  </Typography.Text>
                  <Typography.Text type="secondary">
                    {t("channels.dnsRecordsExplanation")}
                  </Typography.Text>
                  {Boolean(identity.lastSyncAttemptAt) && (
                    <Typography.Text type="secondary">
                      {t("channels.lastSyncAttempt")}{" "}
                      <LocalTime value={String(identity.lastSyncAttemptAt)} />
                    </Typography.Text>
                  )}
                  {Boolean(identity.syncError) && (
                    <Notice
                      notice={{
                        kind: "error",
                        text: t(
                          "channels.lastSyncFailedTheRecordsBelowAreFromThe",
                          { error: String(identity.syncError) },
                        ),
                      }}
                    />
                  )}
                  {identity.status !== "disabled" &&
                    managedTypes.has(value(identity, "type")) && (
                      <IdentityRecoveryActions
                        key={value(identity, "id")}
                        identity={identity}
                      />
                    )}
                  {!identity.archivedAt && (
                    <ActionButton
                      danger
                      confirmText={t(
                        "channels.archiveThisProviderAssociationThisDisablesTheIdentityAnd",
                      )}
                      body={{
                        method: "POST",
                        path: `/api/admin/provider-identities/${encodeURIComponent(String(identity.id))}/archive`,
                        payload: {},
                      }}
                    >
                      {t("channels.archiveProvider")}
                    </ActionButton>
                  )}
                  <ActionButton
                    danger
                    confirmText={t(
                      "channels.removeThisProviderAssociationFromEnvoyReferencedIdentitiesCannot",
                    )}
                    body={{
                      method: "DELETE",
                      path: `/api/admin/provider-identities/${encodeURIComponent(String(identity.id))}`,
                      payload: {},
                    }}
                  >
                    {t("channels.removeProvider")}
                  </ActionButton>
                  <DnsRecords records={identity.dnsRecords} />
                </Space>
              </Collapse.Item>
            ))}
          </Collapse>
        </Card>
      ))}
      {addingProvider && (
        <AddDomainProvider
          key={value(addingProvider, "id")}
          domain={addingProvider}
          providers={providers}
          onClose={() => setAddingProvider(null)}
        />
      )}
      {editingInbound && (
        <InboundSourcesEditor
          key={value(editingInbound, "id")}
          domain={editingInbound}
          providers={allProviders}
          onClose={() => setEditingInbound(null)}
        />
      )}
    </Space>
  );
}
