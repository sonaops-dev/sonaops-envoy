"use client";

import { useTranslations } from "next-intl";
import {
  AdminActionError,
  adminErrorMessage,
  adminFieldMessages,
} from "@/i18n/admin-error-presentation";
import type { AdminMutation } from "@/components/admin-console-shared";

import styles from "@/components/admin-views.module.css";
import {
  FormDrawer,
  focusFormError,
  useFormDrawer,
} from "@/components/form-drawer";
import { PageHeader } from "@/components/page-header";

import type { ProviderType } from "@/integrations/providers/contracts";
import {
  Alert,
  Badge,
  Button,
  Card,
  Collapse,
  Descriptions,
  Empty,
  Form,
  Grid,
  Input,
  Message,
  Modal,
  Radio,
  Select,
  Space,
  Tag,
  Typography,
} from "@arco-design/web-react";
import {
  IconCheck,
  IconLaunch,
  IconLock,
  IconPlus,
  IconPoweroff,
  IconRefresh,
  IconRotateLeft,
  IconSafe,
  IconSend,
  IconSettings,
} from "@arco-design/web-react/icon";
import { useRouter } from "next/navigation";
import {
  type ComponentRef,
  type ReactNode,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  ActionForm,
  mutate,
  useServerFieldError,
} from "@/components/admin-console-shared";
import { LocalTime } from "@/components/local-time";

type Row = Record<string, unknown>;
type Data = import("@/modules/admin/contracts").AdminData;
type FormValues = Record<string, unknown>;
type Notice = { kind: "success" | "error"; text: string } | null;

const requiredRule = [{ required: true }];
const providerTypes: ProviderType[] = [
  "resend",
  "ses",
  "sendgrid",
  "mailgun",
  "postmark",
];
const awsRegions = [
  "us-east-1",
  "us-east-2",
  "us-west-1",
  "us-west-2",
  "ca-central-1",
  "sa-east-1",
  "eu-central-1",
  "eu-central-2",
  "eu-west-1",
  "eu-west-2",
  "eu-west-3",
  "eu-north-1",
  "eu-south-1",
  "eu-south-2",
  "ap-northeast-1",
  "ap-northeast-2",
  "ap-northeast-3",
  "ap-south-1",
  "ap-south-2",
  "ap-southeast-1",
  "ap-southeast-2",
  "ap-southeast-3",
  "ap-southeast-4",
  "me-central-1",
  "me-south-1",
  "af-south-1",
  "us-gov-east-1",
  "us-gov-west-1",
];

const providerMeta: Record<
  Exclude<ProviderType, "mock">,
  {
    name: string;
    mark: string;
    color: string;
    requirement: string;
    credentialPath:
      | "channels.resendApiKeyLocation"
      | "channels.sesCredentialLocation"
      | "channels.sendgridApiKeyLocation"
      | "channels.mailgunApiKeyLocation"
      | "channels.postmarkTokenLocation";
    credentialDocs: string;
    webhookPath:
      | "channels.resendSigningSecretLocation"
      | "channels.sesEventTopicLocation"
      | "channels.sendgridWebhookKeysHint"
      | "channels.mailgunSigningKeyLocation"
      | "channels.postmarkWebhookLocation";
    webhookDocs: string;
  }
> = {
  resend: {
    name: "Resend",
    mark: "R",
    color: "green",
    requirement: "API key",
    credentialPath: "channels.resendApiKeyLocation",
    credentialDocs: "https://resend.com/docs/dashboard/api-keys/introduction",
    webhookPath: "channels.resendSigningSecretLocation",
    webhookDocs: "https://resend.com/docs/webhooks/verify-webhooks-requests",
  },
  ses: {
    name: "Amazon SES",
    mark: "A",
    color: "orange",
    requirement: "AWS IAM",
    credentialPath: "channels.sesCredentialLocation",
    credentialDocs:
      "https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html",
    webhookPath: "channels.sesEventTopicLocation",
    webhookDocs:
      "https://docs.aws.amazon.com/ses/latest/dg/event-destinations-manage.html",
  },
  sendgrid: {
    name: "SendGrid",
    mark: "S",
    color: "arcoblue",
    requirement: "API key",
    credentialPath: "channels.sendgridApiKeyLocation",
    credentialDocs:
      "https://www.twilio.com/docs/sendgrid/api-reference/how-to-use-the-sendgrid-v3-api/authentication",
    webhookPath: "channels.sendgridWebhookKeysHint",
    webhookDocs:
      "https://www.twilio.com/docs/sendgrid/for-developers/tracking-events/getting-started-event-webhook-security-features",
  },
  mailgun: {
    name: "Mailgun",
    mark: "M",
    color: "red",
    requirement: "API key + domain",
    credentialPath: "channels.mailgunApiKeyLocation",
    credentialDocs:
      "https://documentation.mailgun.com/docs/mailgun/user-manual/api-key-mgmt/rbac-mgmt",
    webhookPath: "channels.mailgunSigningKeyLocation",
    webhookDocs:
      "https://documentation.mailgun.com/docs/mailgun/user-manual/webhooks/securing-webhooks",
  },
  postmark: {
    name: "Postmark",
    mark: "P",
    color: "purple",
    requirement: "Server API token",
    credentialPath: "channels.postmarkTokenLocation",
    credentialDocs: "https://postmarkapp.com/developer/api/overview",
    webhookPath: "channels.postmarkWebhookLocation",
    webhookDocs: "https://postmarkapp.com/developer/webhooks/webhooks-overview",
  },
};

function rows(input: unknown) {
  return Array.isArray(input) ? (input as Row[]) : [];
}

function value(row: Row, key: string) {
  return String(row[key] ?? "");
}

function record(input: unknown) {
  return input && typeof input === "object" && !Array.isArray(input)
    ? (input as Row)
    : {};
}

function formValue(values: FormValues, key: string) {
  return String(values[key] ?? "");
}

function optional(values: FormValues, name: string) {
  const result = formValue(values, name).trim();
  return result || undefined;
}

function required(values: FormValues, name: string) {
  return formValue(values, name).trim();
}

function meta(type: string) {
  return providerMeta[
    (providerTypes.includes(type as ProviderType) ? type : "resend") as Exclude<
      ProviderType,
      "mock"
    >
  ];
}

export function postmarkWebhookUrl(
  path: string,
  username: string,
  password: string,
  origin: string,
) {
  const url = new URL(path, origin);
  url.username = username;
  url.password = password;
  return url.toString();
}

function useProviderAction() {
  const t = useTranslations();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<Notice>(null);

  async function run(
    body: AdminMutation,
    success: string | ((result: unknown) => Notice),
  ) {
    setPending(true);
    setFields({});
    setNotice(null);
    try {
      const result = await mutate(body);
      setNotice(
        typeof success === "function"
          ? success(result)
          : { kind: "success", text: success },
      );
      router.refresh();
      return result;
    } catch (error) {
      if (error instanceof AdminActionError)
        setFields(adminFieldMessages(error, t));
      setNotice({
        kind: "error",
        text: adminErrorMessage(error, t),
      });
      throw error;
    } finally {
      setPending(false);
    }
  }

  return {
    run,
    pending,
    notice,
    fields,
    setNotice,
    reset: () => {
      setFields({});
      setNotice(null);
    },
  };
}

function InlineNotice({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <Alert
      type={notice.kind === "success" ? "success" : "error"}
      content={notice.text}
      showIcon
    />
  );
}

function Field({
  label,
  field,
  hint,
  required: isRequired = false,
  initialValue,
  rules,
  children,
}: {
  label: ReactNode;
  field?: string;
  hint?: ReactNode;
  required?: boolean;
  initialValue?: string | number | string[];
  rules?: { required?: boolean; type?: string }[];
  children: ReactNode;
}) {
  const serverError = useServerFieldError(field);
  return (
    <Form.Item
      validateStatus={serverError ? "error" : undefined}
      help={serverError}
      field={field}
      label={label}
      required={isRequired}
      {...(initialValue !== undefined ? { initialValue } : {})}
      rules={rules}
      extra={hint}
    >
      {children}
    </Form.Item>
  );
}

function FormColumn({
  children,
  span = 12,
}: {
  children: ReactNode;
  span?: number;
}) {
  return (
    <Grid.Col xs={24} md={span}>
      {children}
    </Grid.Col>
  );
}

function SecretField({
  field,
  label,
  placeholder,
  required: isRequired = true,
  hint,
}: {
  field: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  hint?: string;
}) {
  return (
    <Field
      field={field}
      label={label}
      required={isRequired}
      rules={isRequired ? requiredRule : undefined}
      hint={hint}
    >
      <Input.Password
        placeholder={placeholder}
        autoComplete="new-password"
        visibilityToggle
      />
    </Field>
  );
}

function SubmitButton({
  pending,
  children,
  icon = <IconCheck />,
}: {
  pending: boolean;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <Button htmlType="submit" type="primary" loading={pending} icon={icon}>
      {children}
    </Button>
  );
}

function ProviderFields({
  type,
  authMode,
}: {
  type: ProviderType;
  authMode: string;
}) {
  const t = useTranslations();
  if (type === "resend") {
    return (
      <FormColumn>
        <SecretField
          field="apiKey"
          label={t("channels.aPIKey")}
          placeholder="re_..."
          hint={t("channels.useAFullAccessKeySoEnvoyCanCreate")}
        />
      </FormColumn>
    );
  }
  if (type === "sendgrid") {
    return (
      <>
        <FormColumn>
          <SecretField
            field="apiKey"
            label={t("channels.aPIKey")}
            placeholder="SG...."
          />
        </FormColumn>
        <FormColumn>
          <Field
            field="providerRegion"
            label={t("channels.aPIRegion")}
            initialValue="global"
            required
            rules={requiredRule}
            hint={t("channels.chooseEUOnlyForASendGridEURegionalSubuser")}
          >
            <Select
              placeholder={t("placeholders.region")}
              options={[
                { value: "global", label: t("channels.global") },
                { value: "eu", label: t("channels.europeanUnion") },
              ]}
            />
          </Field>
        </FormColumn>
      </>
    );
  }
  if (type === "mailgun") {
    return (
      <>
        <FormColumn>
          <SecretField
            field="apiKey"
            label={t("channels.aPIKey")}
            placeholder="key-..."
          />
        </FormColumn>
        <FormColumn>
          <Field
            field="sendingDomain"
            label={t("channels.sendingDomain")}
            required
            rules={requiredRule}
            hint={t("channels.theMailgunDomainUsedInTheMessagesAPIURL")}
          >
            <Input placeholder="mg.example.com" />
          </Field>
        </FormColumn>
        <FormColumn>
          <Field
            field="providerRegion"
            label={t("channels.mailgunRegion")}
            initialValue="us"
            required
            rules={requiredRule}
          >
            <Select
              placeholder={t("placeholders.region")}
              options={[
                { value: "us", label: t("channels.unitedStates") },
                { value: "eu", label: t("channels.europeanUnion") },
              ]}
            />
          </Field>
        </FormColumn>
      </>
    );
  }
  if (type === "postmark") {
    return (
      <>
        <FormColumn>
          <SecretField
            field="serverToken"
            label={t("channels.serverAPIToken")}
            placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
          />
        </FormColumn>
        <FormColumn>
          <Field
            field="messageStream"
            label={t("channels.messageStream")}
            initialValue="outbound"
            required
            rules={requiredRule}
            hint={t(
              "channels.postmarkUsesOutboundForTransactionalEmailByDefault",
            )}
          >
            <Input placeholder="outbound" />
          </Field>
        </FormColumn>
      </>
    );
  }
  return <SesFields authMode={authMode} />;
}

function SesFields({ authMode }: { authMode: string }) {
  const t = useTranslations();
  return (
    <>
      <FormColumn>
        <Field
          field="providerRegion"
          label={t("channels.aWSRegion")}
          initialValue="us-east-1"
          required
          rules={requiredRule}
          hint={t("channels.sESIdentitiesAndMostReceivingResourcesAreRegional")}
        >
          <Select
            placeholder={t("placeholders.region")}
            showSearch
            options={awsRegions.map((region) => ({
              value: region,
              label: region,
            }))}
          />
        </Field>
      </FormColumn>
      <FormColumn>
        <Field
          field="authMode"
          label={t("channels.authentication")}
          initialValue="runtime"
          required
          rules={requiredRule}
          hint={t(
            "channels.runtimeIAMCredentialsAreRecommendedForAWSWorkloads",
          )}
        >
          <Select
            placeholder={t("placeholders.authentication")}
            options={[
              { value: "runtime", label: t("channels.runtimeIAMCredentials") },
              { value: "role", label: t("channels.assumeAnIAMRole") },
              { value: "keys", label: t("channels.accessKeys") },
            ]}
          />
        </Field>
      </FormColumn>
      {authMode === "role" && (
        <>
          <FormColumn>
            <Field
              field="roleArn"
              label={t("channels.roleARN")}
              required
              rules={requiredRule}
            >
              <Input placeholder="arn:aws:iam::123456789012:role/envoy" />
            </Field>
          </FormColumn>
          <FormColumn>
            <SecretField
              field="externalId"
              label={t("channels.externalID")}
              placeholder={t("channels.optionalExternalID")}
              required={false}
              hint={t("channels.optionalUseTheValueRequiredByTheRoleTrust")}
            />
          </FormColumn>
        </>
      )}
      {authMode === "keys" && (
        <>
          <FormColumn>
            <Field
              field="accessKeyId"
              label={t("channels.accessKeyID")}
              required
              rules={requiredRule}
            >
              <Input placeholder="AKIA..." />
            </Field>
          </FormColumn>
          <FormColumn>
            <SecretField
              field="secretAccessKey"
              label={t("channels.secretAccessKey")}
              placeholder={t("channels.enterAWSSecretAccessKey")}
            />
          </FormColumn>
          <FormColumn>
            <SecretField
              field="sessionToken"
              label={t("channels.sessionToken")}
              placeholder={t("channels.optionalTemporarySessionToken")}
              required={false}
            />
          </FormColumn>
        </>
      )}
      <FormColumn>
        <Field
          field="configurationSet"
          label={t("channels.configurationSet")}
          hint={t("channels.optionalSetThisWhenSESDeliveryEventsArePublished")}
        >
          <Input placeholder="envoy-events" />
        </Field>
      </FormColumn>
    </>
  );
}

function CreateProvider({
  action,
  drawer,
}: {
  action: ReturnType<typeof useProviderAction>;
  drawer: ReturnType<typeof useFormDrawer>;
}) {
  const t = useTranslations();
  const [form] = Form.useForm();
  const firstInput = useRef<ComponentRef<typeof Input>>(null);
  const submitting = useRef(false);
  const [type, setType] = useState<ProviderType>("resend");
  const [accountName, setAccountName] = useState("Resend");
  const [authMode, setAuthMode] = useState("runtime");
  const selected = meta(type);

  function choose(next: ProviderType) {
    if (next === type) return;
    const apply = () => {
      const previousDefault = meta(type).name;
      const nextName =
        !accountName || accountName === previousDefault
          ? meta(next).name
          : accountName;
      setAccountName(nextName);
      setAuthMode("runtime");
      setType(next);
      form.resetFields();
      form.setFieldsValue({ accountName: nextName });
      drawer.markDirty();
    };
    if (!drawer.dirty) {
      apply();
      return;
    }
    Modal.confirm({
      title: t("forms.changeProviderTitle"),
      content: t("forms.changeProviderDescription"),
      okText: t("forms.discardAction"),
      cancelText: t("forms.keepEditing"),
      onOk: apply,
    });
  }

  async function submit(values: FormValues) {
    if (submitting.current) return;
    submitting.current = true;
    let configuration: Row = {};
    let credentials: Row = {};
    if (type === "resend") credentials = { apiKey: required(values, "apiKey") };
    if (type === "sendgrid") {
      configuration = { region: required(values, "providerRegion") };
      credentials = { apiKey: required(values, "apiKey") };
    }
    if (type === "mailgun") {
      configuration = {
        region: required(values, "providerRegion"),
        sendingDomain: required(values, "sendingDomain"),
      };
      credentials = { apiKey: required(values, "apiKey") };
    }
    if (type === "postmark") {
      configuration = { messageStream: required(values, "messageStream") };
      credentials = { serverToken: required(values, "serverToken") };
    }
    if (type === "ses") {
      const selectedAuthMode = required(values, "authMode");
      configuration = {
        region: required(values, "providerRegion"),
        ...(optional(values, "configurationSet")
          ? { configurationSet: optional(values, "configurationSet") }
          : {}),
        ...(selectedAuthMode === "role"
          ? {
              roleArn: required(values, "roleArn"),
              ...(optional(values, "externalId")
                ? { externalId: optional(values, "externalId") }
                : {}),
            }
          : {}),
      };
      credentials =
        selectedAuthMode === "keys"
          ? {
              accessKeyId: required(values, "accessKeyId"),
              secretAccessKey: required(values, "secretAccessKey"),
              ...(optional(values, "sessionToken")
                ? { sessionToken: optional(values, "sessionToken") }
                : {}),
            }
          : {};
    }
    try {
      await action.run(
        {
          method: "POST",
          path: `/api/admin/provider-accounts`,
          payload: { type, name: accountName, configuration, credentials },
        },
        t("channels.accountConnectedTestSendingThenConfigureItsEventWebhook", {
          provider: selected.name,
        }),
      );
      Message.success(
        t("channels.accountConnectedTestSendingThenConfigureItsEventWebhook", {
          provider: selected.name,
        }),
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
    <FormDrawer
      title={t("channels.connectAProvider")}
      width={640}
      visible={drawer.visible}
      pending={action.pending}
      submitLabel={t("channels.connectAccount")}
      onClose={drawer.close}
      onSubmit={() => form.submit()}
      afterClose={drawer.afterClose}
      afterOpen={() => firstInput.current?.focus()}
    >
      <Space direction="vertical" size="large" className={styles.stack}>
        <Typography.Text type="secondary">
          {t("channels.chooseAServiceThenEnterTheCredentialsShownIn")}
        </Typography.Text>
        <div className={styles.choices}>
          <Radio.Group
            type="button"
            mode="outline"
            value={type}
            options={providerTypes.map((provider) => {
              const item = meta(provider);
              return {
                value: provider,
                label: (
                  <Space size="mini">
                    <Tag color={item.color}>{item.mark}</Tag>
                    <span>{item.name}</span>
                  </Space>
                ),
              };
            })}
            onChange={(next) => choose(next as ProviderType)}
          />
        </div>
        <Grid.Row gutter={24} align="start">
          <Grid.Col xs={24} xl={16}>
            <ActionForm
              form={form}
              scrollToFirstError
              onSubmitFailed={(errors) =>
                focusFormError(form, Object.keys(errors)[0])
              }
              fieldErrors={action.fields}
              key={type}
              layout="vertical"
              initialValues={{ accountName }}
              onSubmit={(values) => void submit(values as FormValues)}
              onValuesChange={(changed) => {
                drawer.markDirty();
                if ("accountName" in changed)
                  setAccountName(String(changed.accountName ?? ""));
                if ("authMode" in changed)
                  setAuthMode(String(changed.authMode ?? "runtime"));
              }}
            >
              <Grid.Row gutter={16}>
                <FormColumn span={24}>
                  <Field
                    field="accountName"
                    label={t("channels.accountName")}
                    required
                    rules={requiredRule}
                    hint={t("channels.aLabelForYourTeamItIsNotSent")}
                  >
                    <Input
                      ref={firstInput}
                      maxLength={120}
                      placeholder={selected.name}
                    />
                  </Field>
                </FormColumn>
                <ProviderFields type={type} authMode={authMode} />
                <FormColumn span={24}>
                  <Space size="small" wrap>
                    <div className={styles.secretHint}>
                      <IconLock />
                      <span>
                        {t("channels.secretsAreEncryptedAndNeverShownAgain")}
                      </span>
                    </div>
                  </Space>
                </FormColumn>
              </Grid.Row>
            </ActionForm>
          </Grid.Col>
          <Grid.Col xs={24} xl={8}>
            <Alert
              type="info"
              showIcon
              title={t("channels.from", { provider: selected.name })}
              content={
                <Space direction="vertical" size="small">
                  <Typography.Text>
                    {t(selected.credentialPath)}
                  </Typography.Text>
                  <Button
                    type="text"
                    href={selected.credentialDocs}
                    target="_blank"
                    icon={<IconLaunch />}
                  >
                    {t("channels.openOfficialDocumentation")}
                  </Button>
                  <Typography.Text type="secondary">
                    {t(
                      "channels.providerWebhookVerificationIsConfiguredAfterThisAccountIs",
                    )}
                  </Typography.Text>
                </Space>
              }
            />
          </Grid.Col>
        </Grid.Row>
        <InlineNotice notice={action.notice} />
      </Space>
    </FormDrawer>
  );
}

function ActionButton({
  body,
  success,
  children,
  danger = false,
}: {
  body: AdminMutation;
  success: string | ((result: unknown) => Notice);
  children: ReactNode;
  danger?: boolean;
}) {
  const action = useProviderAction();
  return (
    <Space size="mini" wrap>
      <Button
        type={danger ? "outline" : "secondary"}
        status={danger ? "danger" : "default"}
        size="small"
        loading={action.pending}
        onClick={async (event) => {
          event.stopPropagation();
          try {
            await action.run(body, success);
          } catch {
            // The adjacent message renders request failures.
          }
        }}
      >
        {children}
      </Button>
      {action.notice && (
        <Typography.Text
          type={action.notice.kind === "error" ? "error" : "success"}
          ellipsis={{ showTooltip: true }}
        >
          {action.notice.text}
        </Typography.Text>
      )}
    </Space>
  );
}

const subscribeToBrowserOrigin = () => () => {};

function CopyableEndpoint({ path }: { path: string }) {
  const t = useTranslations();
  const origin = useSyncExternalStore(
    subscribeToBrowserOrigin,
    () => window.location.origin,
    () => "",
  );

  const endpoint = origin ? `${origin}${path}` : "";
  return (
    <Typography.Text
      code
      style={{ overflowWrap: "anywhere" }}
      copyable={
        endpoint
          ? {
              text: endpoint,
              tooltips: [
                t("channels.copyFullProviderWebhookURL"),
                t("channels.copied"),
              ],
            }
          : false
      }
    >
      {endpoint || path}
    </Typography.Text>
  );
}

function WebhookForm({ account }: { account: Row }) {
  const t = useTranslations();
  const action = useProviderAction();
  const [form] = Form.useForm();
  const type = value(account, "type") as ProviderType;
  const selected = meta(type);
  const endpointPath = `/api/provider-events/${type}/${value(account, "opaque_token")}`;
  const [postmarkUrl, setPostmarkUrl] = useState("");

  async function submit(values: FormValues) {
    let settings: Row = {};
    if (type === "resend")
      settings = { signingSecret: required(values, "signingSecret") };
    if (type === "sendgrid") {
      settings = {
        eventWebhookPublicKey: required(values, "eventWebhookPublicKey"),
        ...(optional(values, "inboundParsePublicKey")
          ? { inboundParsePublicKey: optional(values, "inboundParsePublicKey") }
          : {}),
      };
    }
    if (type === "mailgun")
      settings = { webhookSigningKey: required(values, "webhookSigningKey") };
    const postmarkUsername =
      type === "postmark" ? required(values, "username") : "";
    const postmarkPassword =
      type === "postmark" ? required(values, "password") : "";
    if (type === "postmark") {
      settings = {
        username: postmarkUsername,
        password: postmarkPassword,
        ipAllowlist: required(values, "ipAllowlist")
          .split(/[\s,]+/)
          .filter(Boolean),
      };
    }
    if (type === "ses")
      settings = { expectedTopicArn: required(values, "expectedTopicArn") };
    try {
      await action.run(
        {
          method: "PUT",
          path: `/api/admin/provider-webhooks/${encodeURIComponent(String(account.webhook_endpoint_id))}/security`,
          payload: { id: account.webhook_endpoint_id, settings },
        },
        t("channels.webhookVerificationConfiguredWaitingForTheFirstValidEvent"),
      );
      form.resetFields();
      if (type === "postmark")
        setPostmarkUrl(
          postmarkWebhookUrl(
            endpointPath,
            postmarkUsername,
            postmarkPassword,
            window.location.origin,
          ),
        );
    } catch {
      // The in-form Alert renders request failures.
    }
  }

  return (
    <Grid.Row gutter={24} align="start">
      <Grid.Col xs={24}>
        <Space
          direction="vertical"
          size="small"
          className={styles.stack}
          style={{ marginBottom: 16 }}
        >
          <Typography.Text>
            {t("channels.webhookPurpose", { provider: selected.name })}
          </Typography.Text>
          <Typography.Text type="secondary">
            {account.security_configured
              ? t(
                  "channels.verificationIsConfiguredAndStoredEncryptedSavedValuesAre",
                )
              : t(
                  "channels.verificationIsNotConfiguredAWorkingProviderAPIConnection",
                )}
          </Typography.Text>
          <Typography.Text type="secondary">
            {t("channels.credentialDirections", { provider: selected.name })}
          </Typography.Text>
        </Space>
      </Grid.Col>
      <Grid.Col xs={24} xl={16}>
        <ActionForm
          fieldErrors={action.fields}
          form={form}
          layout="vertical"
          onSubmit={(values) => void submit(values as FormValues)}
        >
          <Grid.Row gutter={16}>
            {type === "resend" && (
              <FormColumn span={24}>
                <SecretField
                  field="signingSecret"
                  label={t("channels.resendWebhookSigningSecret")}
                  placeholder="whsec_..."
                  hint={t(
                    "channels.pasteTheSigningSecretSuppliedByResendForThis",
                  )}
                />
              </FormColumn>
            )}
            {type === "sendgrid" && (
              <>
                <FormColumn span={24}>
                  <Field
                    field="eventWebhookPublicKey"
                    label={t("channels.eventWebhookPublicKey")}
                    required
                    rules={requiredRule}
                    hint={t("channels.requiredForDeliveryAndEngagementEvents")}
                  >
                    <Input.TextArea
                      autoSize={{ minRows: 5, maxRows: 8 }}
                      placeholder="-----BEGIN PUBLIC KEY-----"
                    />
                  </Field>
                </FormColumn>
                <FormColumn span={24}>
                  <Field
                    field="inboundParsePublicKey"
                    label={t("channels.inboundParsePublicKey")}
                    hint={t(
                      "channels.addTheSeparateParseSecurityPolicyKeyOnlyWhen",
                    )}
                  >
                    <Input.TextArea
                      autoSize={{ minRows: 5, maxRows: 8 }}
                      placeholder="-----BEGIN PUBLIC KEY-----"
                    />
                  </Field>
                </FormColumn>
              </>
            )}
            {type === "mailgun" && (
              <FormColumn>
                <SecretField
                  field="webhookSigningKey"
                  label={t("channels.webhookSigningKey")}
                  placeholder={t("channels.pasteMailgunWebhookSigningKey")}
                />
              </FormColumn>
            )}
            {type === "postmark" && (
              <>
                <FormColumn>
                  <Field
                    field="username"
                    label={t("channels.basicAuthUsername")}
                    initialValue="envoy"
                    required
                    rules={requiredRule}
                    hint={t(
                      "channels.includedInTheGeneratedPostmarkProviderWebhookURLAfter",
                    )}
                  >
                    <Input placeholder="envoy" autoComplete="off" />
                  </Field>
                </FormColumn>
                <FormColumn>
                  <SecretField
                    field="password"
                    label={t("channels.basicAuthPassword")}
                    placeholder={t("channels.enterANewRandomPassword")}
                    hint={t("channels.useANewRandomValueItIsEncodedInto")}
                  />
                </FormColumn>
                <FormColumn span={24}>
                  <Field
                    field="ipAllowlist"
                    label={t("channels.postmarkSourceIPs")}
                    hint={t(
                      "channels.optionalSeparateExactIPAddressesWithCommas",
                    )}
                  >
                    <Input placeholder="3.134.147.250, 50.31.156.6" />
                  </Field>
                </FormColumn>
              </>
            )}
            {type === "ses" && (
              <FormColumn span={24}>
                <Field
                  field="expectedTopicArn"
                  label={t("channels.expectedSNSTopicARN")}
                  required
                  rules={requiredRule}
                  hint={t("channels.theExactSNSTopicConfiguredAsTheSESEvent")}
                >
                  <Input placeholder="arn:aws:sns:us-east-1:123456789012:envoy-events" />
                </Field>
              </FormColumn>
            )}
            <FormColumn span={24}>
              <SubmitButton pending={action.pending} icon={<IconSafe />}>
                {account.security_configured
                  ? t("channels.updateWebhookVerification")
                  : t("channels.saveWebhookVerification")}
              </SubmitButton>
            </FormColumn>
          </Grid.Row>
        </ActionForm>
      </Grid.Col>
      <Grid.Col xs={24} xl={8}>
        <Alert
          type="info"
          showIcon
          title={
            type === "resend"
              ? t("channels.connectResendEventNotifications")
              : t("channels.findThisIn", { provider: selected.name })
          }
          content={
            <Space direction="vertical" size="small">
              {type === "resend" ? (
                <ol style={{ paddingInlineStart: 20, margin: 0 }}>
                  <li>
                    {t("channels.addEnvoySPublicHTTPSProviderWebhookURLTo")}
                    <br />
                    <CopyableEndpoint path={endpointPath} />
                  </li>
                  <li>
                    {t("channels.openThatWebhookSDetailsAndCopyItsSigning")}
                  </li>
                  <li>{t("channels.pasteItHereAndSaveWebhookVerification")}</li>
                </ol>
              ) : (
                <Typography.Text>{t(selected.webhookPath)}</Typography.Text>
              )}
              <Button
                type="text"
                href={selected.webhookDocs}
                target="_blank"
                icon={<IconLaunch />}
              >
                {t("channels.officialWebhookGuide")}
              </Button>
              {type === "sendgrid" && (
                <Button
                  type="text"
                  href="https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/securing-your-parse-webhooks"
                  target="_blank"
                  icon={<IconLaunch />}
                >
                  {t("channels.inboundParseSecurityGuide")}
                </Button>
              )}
            </Space>
          }
        />
      </Grid.Col>
      {action.notice && (
        <Grid.Col xs={24}>
          <InlineNotice notice={action.notice} />
        </Grid.Col>
      )}
      {postmarkUrl && (
        <Grid.Col xs={24}>
          <Alert
            type="warning"
            title={t("channels.copyThisPostmarkProviderWebhookURLNow")}
            content={
              <Typography.Text
                code
                copyable={{
                  text: postmarkUrl,
                  tooltips: [
                    t("channels.copyPostmarkProviderWebhookURL"),
                    t("channels.copied"),
                  ],
                }}
              >
                {postmarkUrl}
              </Typography.Text>
            }
            showIcon
          />
        </Grid.Col>
      )}
    </Grid.Row>
  );
}

function CredentialForm({ account }: { account: Row }) {
  const t = useTranslations();
  const action = useProviderAction();
  const type = value(account, "type") as ProviderType;

  async function submit(values: FormValues) {
    let secret: Row = {};
    if (type === "resend" || type === "sendgrid" || type === "mailgun")
      secret = { apiKey: required(values, "apiKey") };
    if (type === "postmark")
      secret = { serverToken: required(values, "serverToken") };
    if (type === "ses" && optional(values, "accessKeyId")) {
      secret = {
        accessKeyId: required(values, "accessKeyId"),
        secretAccessKey: required(values, "secretAccessKey"),
        ...(optional(values, "sessionToken")
          ? { sessionToken: optional(values, "sessionToken") }
          : {}),
      };
    }
    try {
      await action.run(
        {
          method: "POST",
          path: `/api/admin/provider-accounts/${encodeURIComponent(String(account.id))}/credentials`,
          payload: { id: account.id, secret },
        },
        t("channels.credentialRotatedTestTheNewCredentialBeforeSendingResumes"),
      );
    } catch {
      // The in-form Alert renders request failures.
    }
  }

  return (
    <ActionForm
      fieldErrors={action.fields}
      layout="vertical"
      onSubmit={(values) => void submit(values as FormValues)}
    >
      <Grid.Row gutter={16}>
        {(type === "resend" || type === "sendgrid" || type === "mailgun") && (
          <FormColumn>
            <SecretField
              field="apiKey"
              label={t("channels.newAPIKey")}
              placeholder={
                type === "resend"
                  ? "re_..."
                  : type === "sendgrid"
                    ? "SG...."
                    : "key-..."
              }
            />
          </FormColumn>
        )}
        {type === "postmark" && (
          <FormColumn>
            <SecretField
              field="serverToken"
              label={t("channels.newServerAPIToken")}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
            />
          </FormColumn>
        )}
        {type === "ses" && (
          <>
            <FormColumn>
              <Field
                field="accessKeyId"
                label={t("channels.accessKeyID")}
                hint={t("channels.leaveBothKeyFieldsBlankToReturnToRuntime")}
              >
                <Input placeholder="AKIA..." />
              </Field>
            </FormColumn>
            <FormColumn>
              <SecretField
                field="secretAccessKey"
                label={t("channels.secretAccessKey")}
                placeholder={t("channels.enterAWSSecretAccessKey")}
                required={false}
              />
            </FormColumn>
            <FormColumn>
              <SecretField
                field="sessionToken"
                label={t("channels.sessionToken")}
                placeholder={t("channels.optionalTemporarySessionToken")}
                required={false}
              />
            </FormColumn>
          </>
        )}
        <FormColumn span={24}>
          <SubmitButton pending={action.pending} icon={<IconRotateLeft />}>
            {t("channels.rotateCredential")}
          </SubmitButton>
        </FormColumn>
        {action.notice && (
          <FormColumn span={24}>
            <InlineNotice notice={action.notice} />
          </FormColumn>
        )}
      </Grid.Row>
    </ActionForm>
  );
}

function QuotaForm({ account }: { account: Row }) {
  const t = useTranslations();
  const action = useProviderAction();
  const quota = record(account.quota);

  async function submit(values: FormValues) {
    const monthly = optional(values, "monthlyLimit");
    const daily = optional(values, "dailyLimit");
    const quotaUpdate = {
      ...(daily !== undefined ? { dailyLimit: Number(daily) } : {}),
      ...(monthly !== undefined ? { monthlyLimit: Number(monthly) } : {}),
    };
    try {
      await action.run(
        {
          method: "PUT",
          path: `/api/admin/provider-accounts/${encodeURIComponent(String(account.id))}/quota`,
          payload: { id: account.id, quota: quotaUpdate },
        },
        t("channels.sendingLimitsSaved"),
      );
    } catch {
      // The in-form Alert renders request failures.
    }
  }

  return (
    <ActionForm
      fieldErrors={action.fields}
      layout="vertical"
      initialValues={{
        dailyLimit:
          quota.dailyLimit === undefined ? "" : String(quota.dailyLimit),
        monthlyLimit:
          quota.monthlyLimit === undefined ? "" : String(quota.monthlyLimit),
      }}
      onSubmit={(values) => void submit(values as FormValues)}
    >
      <Grid.Row gutter={16}>
        <FormColumn>
          <Field
            field="dailyLimit"
            label={t("channels.dailyMessages")}
            hint={t("channels.blankMeansUnlimited")}
          >
            <Input
              type="number"
              min="0"
              step="1"
              placeholder={t("channels.unlimited")}
            />
          </Field>
        </FormColumn>
        <FormColumn>
          <Field
            field="monthlyLimit"
            label={t("channels.monthlyMessages")}
            hint={t("channels.blankMeansUnlimited")}
          >
            <Input
              type="number"
              min="0"
              step="1"
              placeholder={t("channels.unlimited")}
            />
          </Field>
        </FormColumn>
        <FormColumn span={24}>
          <SubmitButton pending={action.pending}>
            {t("channels.saveLimits")}
          </SubmitButton>
        </FormColumn>
        {action.notice && (
          <FormColumn span={24}>
            <InlineNotice notice={action.notice} />
          </FormColumn>
        )}
      </Grid.Row>
    </ActionForm>
  );
}

function badgeStatus(
  tone: "good" | "warn" | "muted",
): "success" | "warning" | "default" {
  if (tone === "good") return "success";
  if (tone === "warn") return "warning";
  return "default";
}

function Account({ account }: { account: Row }) {
  const t = useTranslations();
  const type = value(account, "type") as ProviderType;
  const selected = meta(type);
  const endpointPath = `/api/provider-events/${type}/${value(account, "opaque_token")}`;
  const active = account.status === "active";
  const waitingForTest = account.status === "degraded";
  const health = value(account, "health") || "unknown";
  const configured = account.security_configured === true;
  const webhookActive = account.webhook_status === "active";
  const publicConfig = record(account.public_config);
  const healthCheckedAt = record(account.health_details).checkedAt;
  const configRegion = value(publicConfig, "region");
  const detail =
    type === "mailgun"
      ? String(publicConfig.sendingDomain ?? "")
      : type === "postmark"
        ? t("channels.stream", {
            stream: String(publicConfig.messageStream ?? "outbound"),
          })
        : type === "ses"
          ? configRegion
          : type === "sendgrid"
            ? configRegion === "eu"
              ? t("channels.eURegion")
              : t("channels.globalRegion")
            : "";
  const sending =
    active && health === "healthy"
      ? { status: t("channels.connectionVerified"), tone: "good" as const }
      : active || waitingForTest
        ? { status: t("channels.needsConnectionTest"), tone: "warn" as const }
        : { status: t("channels.disabled"), tone: "muted" as const };
  const eventWebhook = !webhookActive
    ? { status: t("channels.disabled"), tone: "muted" as const }
    : !configured
      ? {
          status: t("channels.verificationNotConfigured"),
          tone: "warn" as const,
        }
      : account.last_event_at
        ? { status: t("channels.validEventReceived"), tone: "good" as const }
        : {
            status: t("channels.configuredAwaitingFirstValidEvent"),
            tone: "warn" as const,
          };

  return (
    <Card
      className={`${styles.card} ${styles.readable}`}
      title={value(account, "name") || selected.name}
      extra={<Tag color={selected.color}>{selected.name}</Tag>}
    >
      <Space direction="vertical" size="large" className={styles.stack}>
        <Descriptions
          layout="vertical"
          tableLayout="fixed"
          column={1}
          data={[
            {
              label: t("channels.provider"),
              value: (
                <Space size="small">
                  <Tag color={selected.color}>{selected.mark}</Tag>
                  <Typography.Text>
                    {selected.name}
                    {detail ? ` · ${detail}` : ""}
                  </Typography.Text>
                </Space>
              ),
            },
            {
              label: t("channels.sendingAPI"),
              value: (
                <Badge
                  status={badgeStatus(sending.tone)}
                  text={sending.status}
                />
              ),
            },
            {
              label: t("channels.lastConnectionTest"),
              value: healthCheckedAt ? (
                <LocalTime value={String(healthCheckedAt)} />
              ) : (
                t("channels.notCheckedYet")
              ),
            },
            {
              label: t("channels.lastVerifiedEvent"),
              value: account.last_event_at ? (
                <Typography.Text>
                  <LocalTime
                    value={
                      account.last_event_at instanceof Date
                        ? account.last_event_at.toISOString()
                        : String(account.last_event_at)
                    }
                  />
                </Typography.Text>
              ) : (
                <Typography.Text type="secondary">
                  {t("channels.noneWithCurrentVerificationSettings")}
                </Typography.Text>
              ),
            },
            {
              label: t("channels.providerEventWebhook"),
              value: (
                <Badge
                  status={badgeStatus(eventWebhook.tone)}
                  text={eventWebhook.status}
                />
              ),
            },
          ]}
        />
        <Typography.Text type="secondary">
          {t(
            "channels.aPISubmissionAndRecipientDeliveryAreSeparateOnlyDelivery",
          )}
        </Typography.Text>
        {!configured && (
          <Alert
            type="info"
            content={t(
              "channels.aWorkingProviderAPIConnectionCanStillSubmitMail",
            )}
          />
        )}
        <Space direction="vertical" size="mini">
          <Typography.Text type="secondary">
            {t("channels.providerWebhookURL")}
          </Typography.Text>
          {type === "postmark" ? (
            <Typography.Text type="secondary">
              {t("channels.saveWebhookVerificationBelowToGenerateItsBasicAuth")}
            </Typography.Text>
          ) : (
            <CopyableEndpoint path={endpointPath} />
          )}
          {type === "mailgun" && (
            <>
              <Typography.Text type="secondary">
                {t("channels.inboundRouteURLJSONFormat")}
              </Typography.Text>
              <CopyableEndpoint path={`${endpointPath}/json`} />
            </>
          )}
        </Space>
        <Space wrap size="small">
          <ActionButton
            body={{
              method: "POST",
              path: `/api/admin/provider-accounts/${encodeURIComponent(String(account.id))}/health-checks`,
              payload: { id: account.id },
            }}
            success={(result) => {
              const healthy =
                (result as { healthy?: boolean }).healthy === true;
              return healthy
                ? {
                    kind: "success",
                    text: t(
                      "channels.connectionVerifiedAccountIsReadyForDomainSetup",
                    ),
                  }
                : {
                    kind: "error",
                    text: t(
                      "channels.connectionFailedReviewTheProviderCredentialAndAccountSettings",
                    ),
                  };
            }}
          >
            <IconSend />
            {t("channels.testConnection")}
          </ActionButton>
          <ActionButton
            body={{
              method: "PATCH",
              path: `/api/admin/provider-webhooks/${encodeURIComponent(String(account.webhook_endpoint_id))}`,
              payload: {
                id: account.webhook_endpoint_id,
                enabled: !webhookActive,
              },
            }}
            success={
              webhookActive
                ? t("channels.eventWebhookDisabled")
                : t("channels.eventWebhookEnabled")
            }
            danger={webhookActive}
          >
            <IconSettings />
            {webhookActive
              ? t("channels.disableEventWebhook")
              : t("channels.enableEventWebhook")}
          </ActionButton>
          {!waitingForTest && (
            <ActionButton
              body={{
                method: "PATCH",
                path: `/api/admin/provider-accounts/${encodeURIComponent(String(account.id))}`,
                payload: { id: account.id, enabled: !active },
              }}
              success={
                active
                  ? t("channels.accountDisabled")
                  : t("channels.accountEnabledForTesting")
              }
              danger={active}
            >
              <IconPoweroff />
              {active ? t("channels.disable") : t("channels.enableForTest")}
            </ActionButton>
          )}
        </Space>
        <Collapse bordered>
          <Collapse.Item
            name="webhook"
            header={
              <div className={styles.collapseHeading}>
                <span>
                  <IconSettings />
                  {t("channels.providerEventWebhook")}
                </span>
                <Typography.Text type="secondary">
                  {configured
                    ? t("channels.verificationConfigured")
                    : t("channels.setupRequired")}
                </Typography.Text>
              </div>
            }
          >
            <WebhookForm account={account} />
          </Collapse.Item>
          <Collapse.Item
            name="credentials"
            header={
              <div className={styles.collapseHeading}>
                <span>
                  <IconRefresh />
                  {t("channels.rotateCredential")}
                </span>
                <Typography.Text type="secondary">
                  v{value(account, "credential_version")}
                </Typography.Text>
              </div>
            }
          >
            <CredentialForm account={account} />
          </Collapse.Item>
          <Collapse.Item
            name="quota"
            header={
              <Space size="small">
                <IconRotateLeft />
                {t("channels.sendingLimits")}
              </Space>
            }
          >
            <QuotaForm account={account} />
          </Collapse.Item>
        </Collapse>
      </Space>
    </Card>
  );
}

export function ProviderAccounts({
  data,
  title,
  description,
}: {
  data: Data;
  title: string;
  description: string;
}) {
  const t = useTranslations();
  const providers = rows(data.providers);
  const action = useProviderAction();
  const [version, setVersion] = useState(0);
  const primaryTrigger = useRef<HTMLButtonElement>(null);
  const drawer = useFormDrawer({
    pending: action.pending,
    fallback: primaryTrigger,
    onReset: () => {
      action.reset();
      setVersion((value) => value + 1);
    },
  });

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
            {t("channels.addProvider")}
          </Button>
        }
      />
      <div className={styles.summary}>
        <Space direction="vertical" size="mini">
          <Typography.Text>
            {t("channels.connectedAccounts", { count: providers.length })}
          </Typography.Text>
          <Typography.Text type="secondary">
            {t(
              "channels.providerAPICredentialsAndEventWebhookVerificationAreManaged",
            )}
          </Typography.Text>
        </Space>
      </div>
      <CreateProvider key={version} action={action} drawer={drawer} />
      {providers.length ? (
        <div className={styles.accountList}>
          {providers.map((provider) => (
            <Account key={value(provider, "id")} account={provider} />
          ))}
        </div>
      ) : (
        <Empty
          description={
            <Space direction="vertical" align="center" size="medium">
              <Typography.Text type="secondary">
                {t("channels.noProviderAccountsYet")}
              </Typography.Text>
              <Button icon={<IconPlus />} onClick={drawer.openFrom}>
                {t("channels.addProvider")}
              </Button>
            </Space>
          }
        />
      )}
    </Space>
  );
}
