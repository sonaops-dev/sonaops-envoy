"use client";

import { statusKey } from "@/i18n/status";
import {
  AdminActionError,
  adminErrorMessage,
  adminFieldMessages,
} from "@/i18n/admin-error-presentation";
import { useTranslations } from "next-intl";

import {
  Alert,
  Button,
  Card,
  Empty,
  Form,
  Input,
  Message,
  Modal,
  Space,
  Table,
  Tag,
  Typography,
  type PaginationProps,
  type TableColumnProps,
} from "@arco-design/web-react";
import { IconCheck } from "@arco-design/web-react/icon";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";

import styles from "@/components/admin-views.module.css";
import { LocalTime } from "@/components/local-time";

export type Row = Record<string, unknown>;
export type { AdminData as Data } from "@/modules/admin/contracts";
export type AdminMutation = {
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  payload: Record<string, unknown>;
};
export type FormValues = Record<string, unknown>;
export type ActionNotice = { kind: "success" | "error"; text: string } | null;

export const requiredRule = [{ required: true }];
export const rows = (input: unknown) =>
  Array.isArray(input) ? (input as Row[]) : [];
export const record = (input: unknown) =>
  input && typeof input === "object" && !Array.isArray(input)
    ? (input as Row)
    : {};
export const value = (row: Row, key: string) => String(row[key] ?? "");
export const formValue = (values: FormValues, key: string) =>
  String(values[key] ?? "");
export const formValues = (values: FormValues, key: string) =>
  Array.isArray(values[key]) ? values[key].map(String) : [];
export const optionalValue = (values: FormValues, key: string) => {
  const result = formValue(values, key).trim();
  return result || undefined;
};
function Unscheduled() {
  const t = useTranslations();
  return <>{t("common.notScheduled")}</>;
}

export const date = (input: unknown) =>
  input ? (
    <LocalTime
      value={input instanceof Date ? input.toISOString() : String(input)}
    />
  ) : (
    <Unscheduled />
  );

export function statusColor(status: string) {
  const normalized = status.toLowerCase();
  if (
    [
      "active",
      "verified",
      "processed",
      "delivered",
      "ready",
      "completed",
      "clean",
    ].some((item) => normalized.includes(item))
  )
    return "green";
  if (
    ["failed", "error", "rejected", "dead_letter"].some((item) =>
      normalized.includes(item),
    )
  )
    return "red";
  if (["disabled", "revoked", "suspended", "skipped"].includes(normalized))
    return "gray";
  if (
    [
      "pending",
      "unknown",
      "degraded",
      "needs",
      "queued",
      "submitting",
      "deferred",
      "retrying",
      "delivering",
    ].some((item) => normalized.includes(item))
  )
    return "orange";
  return "arcoblue";
}

export function StatusTag({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const status = String(children ?? "unknown") || "unknown";
  const key = statusKey(status);
  return <Tag color={statusColor(status)}>{key ? t(key) : status}</Tag>;
}

const FieldErrorContext = createContext<Record<string, string>>({});
export function useServerFieldError(field?: string) {
  const errors = useContext(FieldErrorContext);
  if (!field) return undefined;
  return (
    errors[field] ??
    Object.entries(errors).find(
      ([path]) => path.startsWith(`${field}.`) || path.endsWith(`.${field}`),
    )?.[1]
  );
}
export function ActionForm({
  fieldErrors,
  className,
  ...props
}: ComponentProps<typeof Form> & { fieldErrors?: Record<string, string> }) {
  return (
    <FieldErrorContext.Provider value={fieldErrors ?? {}}>
      <Form
        labelAlign="left"
        colon={false}
        {...props}
        className={[
          styles.form,
          ...(Array.isArray(className) ? className : [className]),
        ]
          .filter(Boolean)
          .join(" ")}
      />
    </FieldErrorContext.Provider>
  );
}

export async function mutate(body: AdminMutation, signal?: AbortSignal) {
  const response = await fetch(body.path, {
    method: body.method,
    signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body.payload),
  });
  const payload = (await response.json()) as { result?: unknown };
  if (!response.ok) throw AdminActionError.fromResponse(payload);
  return payload.result;
}

export function actionResultText(
  result: unknown,
  t: ReturnType<typeof useTranslations<never>>,
) {
  const details = record(result);
  const noticeKeys = {
    PROVIDER_RECORDS_SYNCED: "notices.PROVIDER_RECORDS_SYNCED",
    DNS_VERIFICATION_SUBMITTED: "notices.DNS_VERIFICATION_SUBMITTED",
    DOMAIN_ARCHIVED: "notices.DOMAIN_ARCHIVED",
    PROVIDER_ASSOCIATION_ARCHIVED: "notices.PROVIDER_ASSOCIATION_ARCHIVED",
    DOMAIN_REMOVED: "notices.DOMAIN_REMOVED",
    PROVIDER_ASSOCIATION_REMOVED: "notices.PROVIDER_ASSOCIATION_REMOVED",
  } as const;
  if (
    typeof details.outcome === "string" &&
    Object.hasOwn(noticeKeys, details.outcome)
  )
    return t(noticeKeys[details.outcome as keyof typeof noticeKeys]);
  if (Array.isArray(details.identities)) {
    const failed = rows(details.identities).filter(
      (identity) => identity.status === "failed",
    );
    if (failed.length) {
      const errors = [
        ...new Set(
          failed.map((identity) => value(identity, "error")).filter(Boolean),
        ),
      ];
      return t("common.domainSavedButProvider", {
        count: failed.length,
        detail:
          errors.join("; ") || t("common.refreshTheFailedIdentitiesToRetry"),
      });
    }
    return t("common.domainSavedProviderIdentitiesAreAssociatedRefreshDNSFor");
  }
  if (details.queued === false)
    return t("common.noNewWorkQueued", {
      reason: String(details.reason ?? t("common.notEligible")).replaceAll(
        "_",
        " ",
      ),
    });
  if (typeof details.count === "number")
    return t("common.recordsQueuedForRetry", { count: details.count });
  if (typeof details.id === "string")
    return t("common.saved", { id: details.id });
  return t("common.actionCompletedSuccessfully");
}

function actionResultFailed(result: unknown) {
  const details = record(result);
  return (
    details.queued === false ||
    rows(details.identities).some((identity) => identity.status === "failed")
  );
}

export function useAction() {
  const t = useTranslations();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [notice, setNoticeState] = useState<ActionNotice>(null);

  async function run(body: AdminMutation) {
    setPending(true);
    setFields({});
    setNoticeState(null);
    try {
      const result = await mutate(body);
      setNoticeState({
        kind: actionResultFailed(result) ? "error" : "success",
        text: actionResultText(result, t),
      });
      router.refresh();
      return result;
    } catch (error) {
      if (error instanceof AdminActionError)
        setFields(adminFieldMessages(error, t));
      setNoticeState({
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
    setNotice: (text: string) => setNoticeState({ kind: "success", text }),
    reset: () => {
      setFields({});
      setNoticeState(null);
    },
  };
}

export function Field({
  label,
  field,
  required = false,
  hint,
  initialValue,
  rules,
  children,
  triggerPropName,
}: {
  triggerPropName?: "checked";
  label: ReactNode;
  field?: string;
  required?: boolean;
  hint?: ReactNode;
  initialValue?: string | number | string[];
  rules?: { required?: boolean; type?: string }[];
  children: ReactNode;
}) {
  const serverError = useServerFieldError(field);
  return (
    <Form.Item
      validateStatus={serverError ? "error" : undefined}
      help={serverError}
      label={label}
      field={field}
      triggerPropName={triggerPropName}
      required={required}
      {...(initialValue !== undefined ? { initialValue } : {})}
      rules={rules}
      extra={hint}
    >
      {children}
    </Form.Item>
  );
}

export function Submit({
  pending,
  labelText,
  disabled = false,
}: {
  pending: boolean;
  labelText: string;
  disabled?: boolean;
}) {
  return (
    <Button
      htmlType="submit"
      type="primary"
      icon={<IconCheck />}
      loading={pending}
      disabled={disabled}
    >
      {labelText}
    </Button>
  );
}

export function Notice({ notice }: { notice: ActionNotice }) {
  const t = useTranslations();
  if (!notice) return null;
  return (
    <Alert
      type={notice.kind}
      title={
        notice.kind === "success"
          ? t("common.actionCompleted")
          : t("common.actionFailed")
      }
      content={notice.text}
      showIcon
    />
  );
}

export function ActionButton({
  body,
  children,
  danger = false,
  disabled = false,
  confirmText,
  confirmTitle,
  confirmOkText,
}: {
  body: AdminMutation;
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  confirmText?: string;
  confirmTitle?: string;
  confirmOkText?: string;
}) {
  const t = useTranslations();
  const action = useAction();

  async function run() {
    try {
      const result = await action.run(body);
      if (actionResultFailed(result))
        Message.warning(actionResultText(result, t));
      else Message.success(actionResultText(result, t));
    } catch (error) {
      Message.error(adminErrorMessage(error, t));
      throw error;
    }
  }

  function request() {
    if (!confirmText) {
      void run().catch(() => undefined);
      return;
    }
    Modal.confirm({
      title:
        confirmTitle ??
        (danger
          ? t("common.confirmDestructiveAction")
          : t("common.confirmAction")),
      content: confirmText,
      okText:
        confirmOkText ?? (danger ? t("common.confirm") : t("common.continue")),
      cancelText: t("common.cancel"),
      okButtonProps: { status: danger ? "danger" : "default" },
      onOk: run,
    });
  }

  return (
    <Button
      type={danger ? "outline" : "secondary"}
      status={danger ? "danger" : "default"}
      size="default"
      loading={action.pending}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        request();
      }}
    >
      {children}
    </Button>
  );
}

export function EmptyState({ text }: { text: string }) {
  return <Empty description={text} />;
}

export function Prerequisite({
  title,
  description,
  href,
  action,
}: {
  title: string;
  description: string;
  href: string;
  action: string;
}) {
  return (
    <Card>
      <Empty
        description={
          <Space direction="vertical" align="center">
            <Typography.Text bold>{title}</Typography.Text>
            <Typography.Text type="secondary">{description}</Typography.Text>
            <Button href={href} type="primary">
              {action}
            </Button>
          </Space>
        }
      />
    </Card>
  );
}

export const dataTablePagination: PaginationProps = {
  defaultPageSize: 10,
  hideOnSinglePage: true,
  showTotal: true,
};

export function DataTable<Item extends Row>({
  data,
  columns,
  minWidth,
  emptyText,
  bordered = false,
  pagination = dataTablePagination,
  searchable = true,
}: {
  data: Item[];
  columns: TableColumnProps<Item>[];
  minWidth?: string;
  emptyText?: string;
  bordered?: boolean;
  pagination?: PaginationProps | false;
  searchable?: boolean;
}) {
  const t = useTranslations();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const term = search.trim().toLocaleLowerCase();
  const filtered = term
    ? data.filter((row) =>
        Object.values(row).some((item) =>
          typeof item === "string" || typeof item === "number"
            ? String(item).toLocaleLowerCase().includes(term)
            : false,
        ),
      )
    : data;
  const tableColumns = columns.map((column) => ({
    ...column,
    width: column.width ?? 180,
  }));
  const columnsWidth = tableColumns.reduce(
    (width, column) =>
      width + (typeof column.width === "number" ? column.width : 180),
    0,
  );
  return (
    <div className={styles.table}>
      {searchable && (
        <div className={styles.toolbar}>
          <Input.Search
            className={styles.search}
            allowClear
            placeholder={t("common.searchLoadedRecords")}
            aria-label={t("common.searchLoadedRecords")}
            value={search}
            onChange={(next) => {
              setSearch(next);
              setPage(1);
            }}
          />
          <Typography.Text type="secondary" className={styles.resultCount}>
            {term
              ? t("common.matchingLoadedCount", {
                  count: filtered.length,
                  total: data.length,
                })
              : t("common.loadedCount", { count: data.length })}
          </Typography.Text>
        </div>
      )}
      <Table<Item>
        size="default"
        tableLayoutFixed
        border={bordered}
        data={filtered}
        columns={tableColumns}
        rowKey={(row) => value(row, "id") || JSON.stringify(row)}
        pagination={
          pagination === false
            ? false
            : {
                ...pagination,
                current: page,
                onChange: (current, pageSize) => {
                  setPage(current);
                  pagination.onChange?.(current, pageSize);
                },
              }
        }
        scroll={{
          x: Math.max(Number.parseFloat(minWidth ?? "0") || 0, columnsWidth),
        }}
        noDataElement={
          <EmptyState
            text={
              term
                ? t("common.noLoadedRecordsMatchYourSearch")
                : (emptyText ?? t("common.noRecordsFound"))
            }
          />
        }
      />
    </div>
  );
}

export function TableCard({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className={styles.card} title={title}>
      {children}
    </Card>
  );
}

export function JsonPreview({
  data,
  title,
}: {
  data: unknown;
  title?: string;
}) {
  const t = useTranslations();
  const text = JSON.stringify(data, null, 2) ?? "null";
  return (
    <Button
      type="text"
      size="small"
      onClick={() =>
        Modal.info({
          title: title ?? t("common.recordDetails"),
          style: { width: 800, maxWidth: "calc(100vw - 32px)" },
          content: (
            <div className={styles.section}>
              <Typography.Text copyable={{ text }}>
                {t("common.jSONPayload")}
              </Typography.Text>
              <pre className={styles.code}>{text}</pre>
            </div>
          ),
        })
      }
    >
      {t("common.viewDetails")}
    </Button>
  );
}

export function CopyableValue({
  text,
  label,
}: {
  text: string;
  label: string;
}) {
  const t = useTranslations();
  if (!text)
    return (
      <Typography.Text type="secondary">
        {t("common.notReported")}
      </Typography.Text>
    );
  return (
    <Typography.Text
      code
      copyable={{
        text,
        tooltips: [
          t("common.copy", { label: label }),
          t("common.copied", { label: label }),
        ],
      }}
    >
      {text}
    </Typography.Text>
  );
}

export function DnsRecords({ records }: { records: unknown }) {
  const t = useTranslations();
  const entries = rows(records)
    .map((item) => {
      const dns = record(item);
      return {
        id: `${value(dns, "type")}:${value(dns, "name")}:${value(dns, "value")}`,
        type: value(dns, "type"),
        name: value(dns, "name"),
        dnsValue: value(dns, "value"),
        purpose: value(dns, "record"),
        ttl: value(dns, "ttl"),
        priority: dns.priority === undefined ? "" : String(dns.priority),
        status: value(dns, "status"),
      };
    })
    .filter((item) => item.type || item.name || item.dnsValue);
  if (!entries.length) return null;
  return (
    <DataTable
      searchable={false}
      bordered
      data={entries}
      minWidth="620px"
      columns={[
        {
          title: t("common.purpose"),
          width: 100,
          render: (_, entry) => value(entry, "purpose") || "—",
        },
        {
          title: "TTL",
          width: 80,
          render: (_, entry) => value(entry, "ttl") || "—",
        },
        {
          title: t("common.priority"),
          width: 80,
          render: (_, entry) => value(entry, "priority") || "—",
        },
        {
          title: t("common.type"),
          width: 80,
          render: (_, entry) => (
            <Typography.Text>{value(entry, "type") || "DNS"}</Typography.Text>
          ),
        },
        {
          title: t("common.name"),
          width: 220,
          render: (_, entry) => (
            <CopyableValue
              text={value(entry, "name")}
              label={t("common.dNSName")}
            />
          ),
        },
        {
          title: t("common.value"),
          width: 400,
          render: (_, entry) => (
            <CopyableValue
              text={value(entry, "dnsValue")}
              label={t("common.dNSValue")}
            />
          ),
        },
        {
          title: t("common.status"),
          width: 120,
          render: (_, entry) => (
            <StatusTag>{value(entry, "status") || "not_reported"}</StatusTag>
          ),
        },
      ]}
    />
  );
}

export function Secret({
  value: secret,
  label,
}: {
  value: string;
  label?: string;
}) {
  const t = useTranslations();
  return (
    <Alert
      type="warning"
      title={label ?? t("common.copyThisValueNowItCannotBeShownAgain")}
      content={
        <Typography.Text
          code
          copyable={{
            text: secret,
            tooltips: [t("common.copySecret"), t("common.copySuccess")],
          }}
        >
          {secret}
        </Typography.Text>
      }
      showIcon
    />
  );
}
