"use client";

import { useTranslations } from "next-intl";
import {
  ActionButton,
  ActionForm,
  type Data,
  DataTable,
  date,
  Field,
  formValue,
  type FormValues,
  Notice,
  optionalValue,
  requiredRule,
  TableCard,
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
import { AdminActionError } from "@/i18n/admin-error-presentation";
import {
  Button,
  Empty,
  Form,
  Grid,
  Input,
  Message,
  Select,
  Space,
  Typography,
} from "@arco-design/web-react";
import { IconDelete, IconPlus } from "@arco-design/web-react/icon";
import { useRef, useState, type ComponentRef, type ReactNode } from "react";
export function Suppressions({
  data,
  title,
  description,
  browse,
}: {
  data: Data;
  title: string;
  description: string;
  browse?: ReactNode;
}) {
  const t = useTranslations();
  const reasonLabels: Record<string, string> = {
    hard_bounce: t("suppressions.previousHardBounce"),
    soft_bounce_threshold: t(
      "suppressions.softBounceThresholdReachedWithin30Days",
    ),
    complained: t("suppressions.recipientComplaint"),
    suppressed: t("suppressions.providerSuppression"),
    unsubscribe: t("suppressions.unsubscribed"),
    manual: t("suppressions.manualSuppression"),
  };
  const action = useAction();
  const [scope, setScope] = useState<"global" | "service" | "list">("global");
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
      setScope("global");
    },
  });
  const services = data.services ?? [];
  const suppressions = data.suppressions ?? [];

  async function submit(values: FormValues) {
    if (submitting.current) return;
    submitting.current = true;
    try {
      const expiresAt = optionalValue(values, "expiresAt");
      await action.run({
        method: "POST",
        path: `/api/admin/suppressions`,
        payload: {
          email: formValue(values, "email"),
          scope,
          serviceId:
            scope === "global" ? undefined : formValue(values, "serviceId"),
          listId: scope === "list" ? formValue(values, "listId") : undefined,
          reason: formValue(values, "reason"),
          expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        },
      });
      Message.success(t("suppressions.ruleAdded"));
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
            {t("suppressions.addSuppression")}
          </Button>
        }
      />
      {browse}
      <FormDrawer
        title={t("suppressions.addSuppression")}
        visible={drawer.visible}
        pending={action.pending}
        submitLabel={t("suppressions.addSuppression")}
        submitDisabled={scope !== "global" && !services.length}
        onClose={drawer.close}
        onSubmit={() => form.submit()}
        afterClose={drawer.afterClose}
        afterOpen={() => firstInput.current?.focus()}
      >
        <Space direction="vertical" size="large" className={styles.stack}>
          <Typography.Text type="secondary">
            {t("suppressions.globalServiceOrListScope")}
          </Typography.Text>
          <ActionForm
            form={form}
            initialValues={{ scope: "global" }}
            scrollToFirstError
            onSubmitFailed={(errors) =>
              focusFormError(form, Object.keys(errors)[0])
            }
            onValuesChange={drawer.markDirty}
            fieldErrors={action.fields}
            layout="vertical"
            onSubmit={(values) => void submit(values as FormValues)}
          >
            <Grid.Row gutter={[16, 0]}>
              <Grid.Col md={8} xs={24}>
                <Field
                  field="email"
                  label={t("suppressions.email")}
                  required
                  rules={[{ required: true, type: "email" }]}
                >
                  <Input
                    ref={firstInput}
                    type="email"
                    placeholder="recipient@example.com"
                  />
                </Field>
              </Grid.Col>
              <Grid.Col md={8} xs={24}>
                <Field field="scope" label={t("suppressions.scope")} required>
                  <Select
                    placeholder={t("placeholders.scope")}
                    value={scope}
                    options={[
                      { value: "global", label: t("suppressions.global") },
                      { value: "service", label: t("suppressions.service") },
                      { value: "list", label: t("suppressions.list") },
                    ]}
                    onChange={(next) => setScope(next as typeof scope)}
                  />
                </Field>
              </Grid.Col>
              {scope !== "global" && (
                <Grid.Col md={8} xs={24}>
                  <Field
                    field="serviceId"
                    label={t("suppressions.service")}
                    required
                    rules={requiredRule}
                  >
                    <Select
                      placeholder={t("suppressions.chooseAService")}
                      options={services.map((service) => ({
                        value: value(service, "id"),
                        label: value(service, "name"),
                      }))}
                    />
                  </Field>
                </Grid.Col>
              )}
              {scope === "list" && (
                <Grid.Col md={8} xs={24}>
                  <Field
                    field="listId"
                    label={t("suppressions.listID")}
                    required
                    rules={requiredRule}
                  >
                    <Input placeholder="marketing-newsletter" />
                  </Field>
                </Grid.Col>
              )}
              <Grid.Col md={8} xs={24}>
                <Field
                  field="reason"
                  label={t("suppressions.reason")}
                  initialValue="manual"
                  required
                  rules={requiredRule}
                >
                  <Input
                    placeholder={t(
                      "suppressions.eGRecipientRequestedNoFurtherMail",
                    )}
                  />
                </Field>
              </Grid.Col>
              <Grid.Col md={8} xs={24}>
                <Field
                  field="expiresAt"
                  label={t("suppressions.expiresAt")}
                  hint={t("suppressions.optional")}
                >
                  <Input
                    type="datetime-local"
                    placeholder={t("placeholders.dateTime")}
                  />
                </Field>
              </Grid.Col>
            </Grid.Row>
          </ActionForm>
          <Notice
            notice={action.notice?.kind === "error" ? action.notice : null}
          />
        </Space>
      </FormDrawer>
      <TableCard title={t("suppressions.suppressions")}>
        {suppressions.length ? (
          <DataTable
            pagination={false}
            searchable={false}
            data={suppressions}
            columns={[
              {
                title: t("suppressions.email"),
                render: (_, suppression) =>
                  value(suppression, "email_normalized"),
              },
              {
                title: t("suppressions.scope"),
                render: (_, suppression) =>
                  `${value(suppression, "scope_type")} ${value(suppression, "service")}${value(suppression, "list_id") ? ` / ${value(suppression, "list_id")}` : ""}`,
              },
              {
                title: t("suppressions.reason"),
                render: (_, suppression) =>
                  `${reasonLabels[value(suppression, "reason")] ?? t("suppressions.recordedSuppressionRule")} (${value(suppression, "reason")})${value(suppression, "scope_type") === "global" ? t("suppressions.appliesGlobally") : ""}`,
              },
              {
                title: t("suppressions.source"),
                render: (_, suppression) => value(suppression, "source"),
              },
              {
                title: t("suppressions.expires"),
                render: (_, suppression) =>
                  suppression.expires_at
                    ? date(suppression.expires_at)
                    : t("suppressions.permanent"),
              },
              {
                title: t("suppressions.action"),
                render: (_, suppression) => (
                  <ActionButton
                    danger
                    body={{
                      method: "DELETE",
                      path: `/api/admin/suppressions/${encodeURIComponent(String(suppression.id))}`,
                      payload: { id: suppression.id },
                    }}
                    confirmOkText={t("suppressions.remove")}
                    confirmText={t(
                      "suppressions.thisRecipientWillBecomeEligibleForDeliveryAgainImmediately",
                    )}
                    confirmTitle={t("suppressions.removeSuppression")}
                  >
                    <IconDelete />
                    {t("suppressions.remove")}
                  </ActionButton>
                ),
              },
            ]}
          />
        ) : (
          <Empty
            description={
              <Space direction="vertical" align="center" size="medium">
                <Typography.Text type="secondary">
                  {t("suppressions.noRules")}
                </Typography.Text>
                <Button icon={<IconPlus />} onClick={drawer.openFrom}>
                  {t("suppressions.addSuppression")}
                </Button>
              </Space>
            }
          />
        )}
      </TableCard>
    </Space>
  );
}
