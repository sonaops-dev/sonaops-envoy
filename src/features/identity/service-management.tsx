"use client";

import { useTranslations } from "next-intl";
import {
  FormDrawer,
  focusFormError,
  useFormDrawer,
} from "@/components/form-drawer";
import { PageHeader } from "@/components/page-header";
import {
  AdminActionError,
  localizeAdminIssue,
} from "@/i18n/admin-error-presentation";
import { validationIssue } from "@/contracts/admin-validation";

import {
  ActionButton,
  ActionForm,
  DataTable,
  Field,
  Notice,
  Secret,
  StatusTag,
  TableCard,
  date,
  record,
  requiredRule,
  rows,
  useAction,
  value,
  type Data,
  type Row,
} from "@/components/admin-console-shared";
import styles from "@/components/admin-views.module.css";
import {
  serviceConfigurationSchema,
  type ServiceConfiguration,
  type ServiceDomainBinding,
} from "@/lib/service-configuration";
import {
  Alert,
  Button,
  Checkbox,
  Collapse,
  Drawer,
  Form,
  Empty,
  Input,
  Message,
  Modal,
  Select,
  Space,
  Typography,
} from "@arco-design/web-react";
import { useRef, useState, type ComponentRef } from "react";
import { IconPlus } from "@arco-design/web-react/icon";

type EditorBinding = ServiceDomainBinding & { send: boolean };
type EditorConfiguration = Omit<ServiceConfiguration, "domains"> & {
  domains: EditorBinding[];
};

function DomainBindingsEditor({
  domains,
  value: bindings = [],
  onChange,
}: {
  domains: Row[];
  value?: EditorBinding[];
  onChange?: (bindings: EditorBinding[]) => void;
}) {
  const t = useTranslations();
  const selected = bindings.map((binding) => binding.domainId);
  const update = (domainId: string, change: Partial<EditorBinding>) =>
    onChange?.(
      bindings.map((binding) =>
        binding.domainId === domainId ? { ...binding, ...change } : binding,
      ),
    );
  return (
    <Space direction="vertical" size="medium" className={styles.stack}>
      <Select
        mode="multiple"
        showSearch
        allowClear
        maxTagCount={2}
        placeholder={t("identity.selectDomains")}
        value={selected}
        options={domains
          .filter(
            (domain) =>
              domain.status === "active" ||
              selected.includes(value(domain, "id")),
          )
          .map((domain) => ({
            value: value(domain, "id"),
            label: `${value(domain, "domain")}${domain.status === "active" ? "" : t("identity.disabled")}`,
          }))}
        onChange={(domainIds: string[]) =>
          onChange?.(
            domainIds.map(
              (domainId) =>
                bindings.find((binding) => binding.domainId === domainId) ?? {
                  domainId,
                  receive: true,
                  send: false,
                  outboundIdentityId: null,
                },
            ),
          )
        }
      />
      {bindings.map((binding) => {
        const domain = domains.find((item) => item.id === binding.domainId);
        const identities = rows(domain?.identities);
        const ready = identities.filter(
          (identity) => identity.sendReady === true,
        );
        const choices = identities.filter(
          (identity) =>
            identity.sendReady === true ||
            identity.id === binding.outboundIdentityId,
        );
        const selectedIdentity = identities.find(
          (identity) => identity.id === binding.outboundIdentityId,
        );
        return (
          <Space
            key={binding.domainId}
            direction="vertical"
            size="mini"
            align="start"
          >
            <Space wrap align="center">
              <Typography.Text code>
                {value(domain ?? {}, "domain")}
              </Typography.Text>
              <Checkbox
                checked={binding.receive}
                onChange={(receive) => update(binding.domainId, { receive })}
              >
                {t("identity.receiveForThisService")}
              </Checkbox>
              <Checkbox
                checked={binding.send}
                disabled={!binding.send && !ready.length}
                onChange={(send) =>
                  update(binding.domainId, {
                    send,
                    outboundIdentityId: send
                      ? ready.length === 1
                        ? value(ready[0], "id")
                        : null
                      : null,
                  })
                }
              >
                {t("identity.send")}
              </Checkbox>
              {binding.send &&
                (choices.length > 1 || !binding.outboundIdentityId) && (
                  <Select
                    style={{ minWidth: 190 }}
                    placeholder={t("identity.chooseSendingProvider")}
                    value={binding.outboundIdentityId ?? undefined}
                    options={choices.map((identity) => ({
                      value: value(identity, "id"),
                      label: `${value(identity, "account")} (${value(identity, "status")})`,
                    }))}
                    onChange={(identityId) =>
                      update(binding.domainId, {
                        outboundIdentityId: identityId
                          ? String(identityId)
                          : null,
                      })
                    }
                  />
                )}
              {binding.send &&
                binding.outboundIdentityId &&
                choices.length === 1 && (
                  <Typography.Text type="secondary">
                    {t("identity.sendVia")}{" "}
                    {value(selectedIdentity ?? {}, "account")}
                  </Typography.Text>
                )}
            </Space>
            {binding.send &&
              selectedIdentity &&
              selectedIdentity.sendReady !== true && (
                <Typography.Text type="warning">
                  {t(
                    "identity.thisProviderIsUnavailableSelectAnotherProviderOrTurn",
                  )}
                </Typography.Text>
              )}
            {binding.send && !binding.outboundIdentityId && (
              <Typography.Text type="error">
                {t("identity.chooseASendingProvider")}
              </Typography.Text>
            )}
            {!binding.receive && !binding.send && (
              <Typography.Text type="error">
                {t("identity.enableReceiveOrSendOrRemoveThisDomain")}
              </Typography.Text>
            )}
          </Space>
        );
      })}
    </Space>
  );
}

function initialConfiguration(service: Row | undefined): EditorConfiguration {
  return {
    serviceName: service ? value(service, "name") : "",
    domains: service
      ? rows(service.domain_bindings).map((binding) => ({
          domainId: value(binding, "sending_domain_id"),
          receive: binding.receive_enabled === true,
          send: Boolean(binding.outbound_provider_identity_id),
          outboundIdentityId: binding.outbound_provider_identity_id
            ? value(binding, "outbound_provider_identity_id")
            : null,
        }))
      : [],
    callbackUrl: service ? value(service, "callback_url") : "",
    suppressionManagement: service?.suppression_management_allowed === true,
  };
}

function ServiceEditor({
  service,
  data,
  drawer,
  action,
  onSaved,
}: {
  service?: Row;
  data: Data;
  drawer: ReturnType<typeof useFormDrawer>;
  action: ReturnType<typeof useAction>;
  onSaved: (result: Row) => void;
}) {
  const t = useTranslations();
  const [form] = Form.useForm();
  const firstInput = useRef<ComponentRef<typeof Input>>(null);
  const reviewing = useRef(false);
  const [initial] = useState(() => initialConfiguration(service));
  const [revision] = useState(() => service?.configuration_revision);
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});
  const [draft, setDraft] = useState(initial);
  const noMail = draft.domains.length === 0;

  function review(input: EditorConfiguration) {
    if (reviewing.current || action.pending) return;
    if (
      input.domains.some(
        (binding) => binding.send && !binding.outboundIdentityId,
      )
    ) {
      setValidationErrors({
        domains: t("identity.chooseASendingProviderForEveryDomainWithSend"),
      });
      return;
    }
    const parsed = serviceConfigurationSchema.safeParse({
      ...input,
      domains: input.domains.map((binding) => ({
        domainId: binding.domainId,
        receive: binding.receive,
        outboundIdentityId: binding.outboundIdentityId,
      })),
    });
    setValidationErrors({});
    if (!parsed.success) {
      setValidationErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [
            issue.path.join("."),
            localizeAdminIssue(validationIssue(issue), t),
          ]),
        ),
      );
      return;
    }
    const configuration = parsed.data;
    reviewing.current = true;
    Modal.confirm({
      className: styles.readable,
      title: service
        ? t("identity.saveServiceConfiguration")
        : t("identity.createService"),
      okText: service
        ? t("identity.saveConfiguration")
        : t("identity.createServiceAndIssueKey"),
      content: (
        <Space direction="vertical" className={styles.stack}>
          <Typography.Text>
            {t("identity.service")} {service ? `${initial.serviceName} → ` : ""}
            {configuration.serviceName}
          </Typography.Text>
          <Typography.Text>
            {t("identity.domains")}{" "}
            {configuration.domains
              .map(
                (binding) =>
                  `${value(rows(data.domains).find((domain) => domain.id === binding.domainId) ?? {}, "domain")} (${[binding.receive ? t("identity.receive") : "", binding.outboundIdentityId ? t("identity.send") : ""].filter(Boolean).join(" + ")})`,
              )
              .join(", ") || t("identity.none")}
          </Typography.Text>
          <Typography.Text>
            {t("identity.eventCallbackURL")}{" "}
            {service
              ? `${initial.callbackUrl || t("identity.pollingOnly")} → `
              : ""}
            {configuration.callbackUrl || t("identity.pollingOnly")}
          </Typography.Text>
          <Typography.Text>
            {t("identity.suppressionManagement")}{" "}
            {service
              ? `${initial.suppressionManagement ? t("identity.allowed") : t("identity.disabledState")} → `
              : ""}
            {configuration.suppressionManagement
              ? t("identity.allowed")
              : t("identity.disabledState")}
          </Typography.Text>
          <Typography.Text bold>
            {service
              ? t("identity.thisConfigurationAppliesToEveryActiveAPIKeyFor", {
                  service: configuration.serviceName,
                })
              : t("identity.theFirstAPIKeyWillBeShownOnce", {
                  callback: configuration.callbackUrl ? "yes" : "no",
                })}
          </Typography.Text>
          {!configuration.domains.length && (
            <Alert
              type="info"
              content={t("identity.thisServiceHasNoDomains")}
            />
          )}
        </Space>
      ),
      onCancel: () => {
        reviewing.current = false;
      },
      onOk: async () => {
        try {
          const result = record(
            await action.run(
              service
                ? {
                    method: "PUT",
                    path: `/api/admin/services/${encodeURIComponent(String(service.id))}`,
                    payload: { id: service.id, revision, configuration },
                  }
                : {
                    method: "POST",
                    path: `/api/admin/services`,
                    payload: { configuration },
                  },
            ),
          );
          onSaved(result);
          drawer.complete();
        } catch (error) {
          if (error instanceof AdminActionError)
            focusFormError(form, Object.keys(error.fields)[0]);
        } finally {
          reviewing.current = false;
        }
      },
    });
  }

  return (
    <FormDrawer
      title={
        service
          ? t("identity.editConfiguration", { service: value(service, "name") })
          : t("identity.createServiceAction")
      }
      width={640}
      visible={drawer.visible}
      pending={action.pending}
      submitLabel={t("identity.reviewConfiguration")}
      onClose={drawer.close}
      onSubmit={() => form.submit()}
      afterClose={drawer.afterClose}
      afterOpen={() => firstInput.current?.focus()}
    >
      <Space direction="vertical" size="large" className={styles.stack}>
        <ActionForm
          fieldErrors={{ ...action.fields, ...validationErrors }}
          form={form}
          initialValues={initial}
          layout="vertical"
          scrollToFirstError
          onSubmitFailed={(errors) =>
            focusFormError(form, Object.keys(errors)[0])
          }
          onValuesChange={(_, input) => {
            drawer.markDirty();
            const values = input as Partial<EditorConfiguration>;
            setValidationErrors({});
            setDraft({
              ...initial,
              ...values,
              domains: values.domains ?? initial.domains,
            });
          }}
          onSubmit={(values) => review(values as EditorConfiguration)}
        >
          <Field
            field="serviceName"
            label={t("identity.serviceName")}
            hint={t("identity.useAUniqueNameToIdentifyTheApplicationOr")}
            required
            rules={requiredRule}
          >
            <Input
              ref={firstInput}
              placeholder={t("identity.eGOrderNotifications")}
            />
          </Field>
          <Field
            field="domains"
            label={t("identity.domainsLabel")}
            hint={t("identity.eachSelectedDomainCanReceiveMailForThisService")}
          >
            <DomainBindingsEditor domains={rows(data.domains)} />
          </Field>
          <Field
            field="callbackUrl"
            label={t("identity.eventCallbackUrlLabel")}
            hint={t("identity.leaveEmptyToPollForEventsANewSigning")}
          >
            <Input
              placeholder="https://api.example.com/mail/events"
              allowClear
            />
          </Field>
          {service?.callback_status === "disabled" && initial.callbackUrl && (
            <Alert
              type="info"
              content={t(
                "identity.callbackDeliveryIsPausedEditingTheServiceKeepsIt",
              )}
            />
          )}
          <Collapse bordered={false}>
            <Collapse.Item
              name="advanced"
              header={t("identity.advancedPermissions")}
            >
              <Field
                field="suppressionManagement"
                label={t("identity.suppressionManagementLabel")}
                triggerPropName="checked"
                hint={t("identity.allowsThisServiceToManageItsOwnRecipientAnd")}
              >
                <Checkbox>{t("identity.allowSuppressionManagement")}</Checkbox>
              </Field>
            </Collapse.Item>
          </Collapse>
        </ActionForm>
        {noMail && (
          <Alert
            type="info"
            content={t("identity.thisServiceHasNoDomainsYouCanBindDomains")}
          />
        )}
        <Notice notice={action.notice} />
      </Space>
    </FormDrawer>
  );
}

function Credentials({
  service,
  credentials,
  onClose,
}: {
  service: Row;
  credentials: Row[];
  onClose: () => void;
}) {
  const t = useTranslations();
  const action = useAction();
  const [key, setKey] = useState("");
  async function issue(id?: string, scope: "service" | "reader" = "service") {
    if (key) {
      Modal.confirm({
        title: t("identity.replaceTheDisplayedKey"),
        content: t("identity.theCurrentKeyCannotBeShownAgainSaveIt"),
        okText: t("identity.continue"),
        cancelText: t("identity.cancel"),
        onOk: () => performIssue(id, scope),
      });
      return;
    }
    await performIssue(id, scope);
  }
  async function performIssue(id: string | undefined, scope: "service" | "reader") {
    try {
      setKey("");
      const result = record(
        await action.run(
          id
            ? {
                method: "POST",
                path: `/api/admin/service-credentials/${encodeURIComponent(String(id))}/rotation`,
                payload: { id },
              }
            : {
                method: "POST",
                path: `/api/admin/services/${encodeURIComponent(String(service.id))}/credentials`,
                payload: { serviceId: service.id, scope },
              },
        ),
      );
      setKey(value(result, "key"));
      action.setNotice(
        id
          ? t("identity.replacementIssuedSwitchCallersAndRevokeTheOldKey")
          : t("identity.keyIssuedForThisServiceSExistingConfiguration"),
      );
    } catch {
      /* The notice retains the failure. */
    }
  }
  function closeCredentials() {
    if (!key) {
      onClose();
      return;
    }
    Modal.confirm({
      title: t("identity.closeSecretView"),
      content: t("identity.thisSecretCannotBeShownAgainSaveItIn"),
      okText: t("identity.closeView"),
      cancelText: t("identity.cancel"),
      onOk: onClose,
    });
  }
  return (
    <Drawer
      title={t("identity.credentials", { service: value(service, "name") })}
      visible
      width="min(1120px, 100vw)"
      onCancel={closeCredentials}
      footer={<Button onClick={closeCredentials}>{t("identity.close")}</Button>}
      autoFocus
      focusLock
    >
      <Space direction="vertical" size="large" className={styles.stack}>
        <Typography.Text type="secondary">
          {t("identity.allKeysUseThisServiceConfigurationPlaintextKeysAre")}
        </Typography.Text>
        <Button
          type="primary"
          disabled={service.status !== "active"}
          loading={action.pending}
          onClick={() => void issue()}
        >
          {t("identity.issueKey")}
        </Button>
        <Button
          disabled={service.status !== "active"}
          loading={action.pending}
          onClick={() => void issue(undefined, "reader")}
        >
          {t("identity.issueReaderKey")}
        </Button>
        {key && <Secret value={key} />}
        <Notice notice={action.notice} />
        <DataTable
          data={credentials}
          minWidth="960px"
          columns={[
            {
              title: t("identity.keyID"),
              render: (_, credential) => <Typography.Text code>{value(credential, "id")}</Typography.Text>,
            },
            {
              title: t("identity.prefix"),
              render: (_, credential) => `${value(credential, "key_prefix")}…`,
            },
            {
              title: t("identity.created"),
              render: (_, credential) => date(credential.created_at),
            },
            {
              title: t("identity.lastUsed"),
              render: (_, credential) =>
                credential.last_used_at ? date(credential.last_used_at) : t("identity.never"),
            },
            {
              title: t("identity.validUntil"),
              render: (_, credential) =>
                credential.valid_to ? date(credential.valid_to) : t("identity.noFixedExpiry"),
            },
            {
              title: t("identity.status"),
              render: (_, credential) => (
                <StatusTag>
                  {credential.status === "active" &&
                  credential.valid_to &&
                  Date.parse(String(credential.valid_to)) <= Date.now()
                    ? "expired"
                    : value(credential, "status")}
                </StatusTag>
              ),
            },
            {
              title: t("identity.actions"),
              render: (_, credential) => (
                <Space wrap>
                  <Button
                    size="small"
                    disabled={
                      service.status !== "active" ||
                      credential.status !== "active" ||
                      Boolean(credential.valid_to && Date.parse(String(credential.valid_to)) <= Date.now())
                    }
                    loading={action.pending}
                    onClick={() => void issue(value(credential, "id"))}
                  >
                    {t("identity.issueReplacement")}
                  </Button>
                  {credential.status === "active" && (
                    <ActionButton
                      danger
                      body={{
                        method: "DELETE",
                        path: `/api/admin/service-credentials/${encodeURIComponent(String(credential.id))}`,
                        payload: { id: credential.id },
                      }}
                      confirmTitle={t("identity.revokeKey")}
                      confirmOkText={t("identity.revoke")}
                      confirmText={t("identity.thisKeyWillStopWorkingImmediatelyOtherKeysAnd")}
                    >
                      {t("identity.revoke")}
                    </ActionButton>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Space>
    </Drawer>
  );
}

export function Services({
  data,
  title,
  description,
}: {
  data: Data;
  title: string;
  description: string;
}) {
  const t = useTranslations();
  const services = rows(data.services);
  const editorAction = useAction();
  const primaryTrigger = useRef<HTMLButtonElement>(null);
  const pendingSecrets = useRef<{ key: string; callbackSecret: string } | null>(
    null,
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [credentialServiceId, setCredentialServiceId] = useState<string | null>(
    null,
  );
  const [issuedSecrets, setIssuedSecrets] = useState<{
    key: string;
    callbackSecret: string;
  } | null>(null);
  const selectedService = services.find(
    (service) => service.id === credentialServiceId,
  );
  const drawer = useFormDrawer({
    pending: editorAction.pending,
    fallback: primaryTrigger,
    onReset: () => {
      setEditingId(null);
      editorAction.reset();
      if (pendingSecrets.current) {
        setIssuedSecrets(pendingSecrets.current);
        pendingSecrets.current = null;
      }
    },
  });
  function closeIssuedSecrets() {
    Modal.confirm({
      title: t("identity.closeSecretView"),
      content: t("identity.thisSecretCannotBeShownAgainSaveItIn"),
      okText: t("identity.closeView"),
      cancelText: t("identity.cancel"),
      onOk: () => setIssuedSecrets(null),
    });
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
            onClick={(event) => {
              setEditingId("new");
              drawer.openFrom(event);
            }}
          >
            {t("identity.createServiceAction")}
          </Button>
        }
      />
      <Modal
        title={
          issuedSecrets?.key
            ? t("identity.serviceCreated")
            : t("identity.callbackConfigured")
        }
        visible={issuedSecrets !== null}
        onCancel={closeIssuedSecrets}
        footer={
          <Button type="primary" onClick={closeIssuedSecrets}>
            {t("identity.done")}
          </Button>
        }
      >
        <Space direction="vertical" size="large" className={styles.stack}>
          <Typography.Text type="secondary">
            {t("identity.copyTheseValuesNowTheyCannotBeShownAgain")}
          </Typography.Text>
          {issuedSecrets?.key && (
            <Secret
              value={issuedSecrets.key}
              label={t("identity.serviceKey")}
            />
          )}
          {issuedSecrets?.callbackSecret && (
            <Secret
              value={issuedSecrets.callbackSecret}
              label={t("identity.callbackSigningSecret")}
            />
          )}
        </Space>
      </Modal>
      <TableCard title={t("identity.services")}>
        {services.length ? (
          <DataTable
            data={services}
            minWidth="980px"
            columns={[
              {
                title: t("identity.serviceLabel"),
                render: (_, service) => value(service, "name"),
              },
              {
                title: t("identity.status"),
                render: (_, service) => (
                  <StatusTag>{value(service, "status")}</StatusTag>
                ),
              },
              {
                title: t("identity.sendingDomains"),
                render: (_, service) =>
                  rows(service.domain_bindings).filter(
                    (binding) => binding.outbound_provider_identity_id,
                  ).length,
              },
              {
                title: t("identity.receivingDomains"),
                render: (_, service) =>
                  rows(service.domain_bindings).filter(
                    (binding) => binding.receive_enabled === true,
                  ).length,
              },
              {
                title: t("identity.eventCallback"),
                render: (_, service) =>
                  !service.callback_url
                    ? t("identity.pollingOnly")
                    : service.callback_status === "active"
                      ? t("identity.configured")
                      : t("identity.paused"),
              },
              {
                title: t("identity.actions"),
                render: (_, service) => (
                  <Space wrap>
                    <Button
                      size="small"
                      onClick={(event) => {
                        setEditingId(value(service, "id"));
                        drawer.openFrom(event);
                      }}
                    >
                      {t("identity.editConfigurationAction")}
                    </Button>
                    <Button
                      size="small"
                      onClick={() =>
                        setCredentialServiceId(value(service, "id"))
                      }
                    >
                      {t("identity.manageCredentials")}
                    </Button>
                    <ActionButton
                      body={{
                        method: "PATCH",
                        path: `/api/admin/services/${encodeURIComponent(String(service.id))}`,
                        payload: {
                          id: service.id,
                          enabled: service.status !== "active",
                        },
                      }}
                      danger={service.status === "active"}
                      confirmTitle={
                        service.status === "active"
                          ? t("identity.pauseService")
                          : t("identity.resumeService")
                      }
                      confirmText={
                        service.status === "active"
                          ? t(
                              "identity.aPIAccessAndNewMailSendingAndReceivingWill",
                            )
                          : t(
                              "identity.aPIAccessAndMailPermissionsWillBecomeAvailableAgain",
                            )
                      }
                    >
                      {service.status === "active"
                        ? t("identity.pause")
                        : t("identity.resume")}
                    </ActionButton>
                  </Space>
                ),
              },
            ]}
          />
        ) : (
          <Empty
            description={
              <Space direction="vertical" size="medium" align="center">
                <Typography.Text type="secondary">
                  {t(
                    "identity.createAServiceToConfigureMailPermissionsReceiveEvents",
                  )}
                </Typography.Text>
                <Button
                  icon={<IconPlus />}
                  onClick={(event) => {
                    setEditingId("new");
                    drawer.openFrom(event);
                  }}
                >
                  {t("identity.createServiceAction")}
                </Button>
              </Space>
            }
          />
        )}
      </TableCard>
      {editingId && (
        <ServiceEditor
          key={editingId}
          service={services.find((service) => service.id === editingId)}
          data={data}
          drawer={drawer}
          action={editorAction}
          onSaved={(result) => {
            const callback = record(result.callback);
            const key = value(result, "key"),
              callbackSecret = value(callback, "secret");
            if (key || callbackSecret)
              pendingSecrets.current = { key, callbackSecret };
            else Message.success(t("identity.configurationSaved"));
          }}
        />
      )}
      {selectedService && (
        <Credentials
          service={selectedService}
          credentials={rows(data.credentials).filter(
            (credential) => credential.service_id === selectedService.id,
          )}
          onClose={() => setCredentialServiceId(null)}
        />
      )}
    </Space>
  );
}
