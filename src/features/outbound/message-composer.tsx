"use client";

import { useTranslations } from "next-intl";
import {
  AdminActionError,
  adminErrorMessage,
} from "@/i18n/admin-error-presentation";
import { emailAddressSchema } from "@/lib/contracts";

import styles from "@/components/mail-views.module.css";
import {
  Alert,
  Button,
  Card,
  Divider,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tabs,
  Tooltip,
  Typography,
} from "@arco-design/web-react";
import {
  IconCode,
  IconDesktop,
  IconMobile,
  IconSend,
} from "@arco-design/web-react/icon";
import { useRef, useState, type ComponentRef } from "react";

type Service = { id: string; name: string };
type MessageFormValues = {
  serviceId: string;
  fromEmail: string;
  fromName: string;
  to: string;
  cc: string;
  bcc: string;
  replyTo: string;
  category: string;
  subject: string;
  html: string;
  text: string;
};

export function MessageComposer({ services }: { services: Service[] }) {
  const t = useTranslations();
  const defaultSubject = t("outbound.testMessageFromEnvoy");
  const heading = t("outbound.envoyTest");
  const body = t(
    "outbound.thisRenderedMessageWasSubmittedDirectlyToTheDelivery",
  );
  const defaultHtml = `<main style="font-family:Arial,sans-serif;padding:32px"><h1>${heading}</h1><p>${body}</p></main>`;
  const defaultText = `${heading}\n\n${body}`;
  const [form] = Form.useForm<MessageFormValues>();
  const [serviceId, setServiceId] = useState(services[0]?.id ?? "");
  const [subject, setSubject] = useState(defaultSubject);
  const [html, setHtml] = useState(defaultHtml);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [source, setSource] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [attachments, setAttachments] = useState<
    Array<{ fileId: string; fileName: string }>
  >([]);
  const [uploading, setUploading] = useState(false);
  const [messageId, setMessageId] = useState<string>();
  const [recipientError, setRecipientError] = useState("");
  const submission = useRef<{ fingerprint: string; key: string } | null>(null);

  const sending = useRef(false);
  const confirming = useRef(false);
  const recipientInput = useRef<ComponentRef<typeof Input>>(null);

  function handleServiceChange(nextServiceId: string | number) {
    const serviceIdValue = String(nextServiceId);
    if (serviceIdValue === serviceId) return;
    const apply = () => {
      setServiceId(serviceIdValue);
      setAttachments([]);
      form.setFieldsValue({ serviceId: serviceIdValue });
      setNotice(null);
    };
    if (attachments.length) {
      form.setFieldsValue({ serviceId });
      Modal.confirm({
        title: t("outbound.changeService"),
        content: t(
          "outbound.changingTheServiceRemovesTheSelectedAttachmentsFromThis",
        ),
        okText: t("outbound.continue"),
        cancelText: t("outbound.cancel"),
        onOk: apply,
      });
    } else apply();
  }

  function handleValuesChange(changedValues: Partial<MessageFormValues>) {
    if (typeof changedValues.subject === "string")
      setSubject(changedValues.subject);
    if (typeof changedValues.html === "string") setHtml(changedValues.html);
    setNotice(null);
    if (
      "to" in changedValues ||
      "cc" in changedValues ||
      "bcc" in changedValues
    )
      setRecipientError("");
  }

  function confirmSubmit(values: MessageFormValues) {
    if (confirming.current || sending.current) return;
    const recipients = [values.to, values.cc, values.bcc].flatMap((value) =>
      (value ?? "")
        .split(/[,;\n]/)
        .map((item) => item.trim())
        .filter(Boolean),
    );
    const count = recipients.length;
    if (!count) {
      setRecipientError(t("outbound.enterAtLeastOneRecipientInToCcOr"));
      recipientInput.current?.focus();
      return;
    }
    if (
      recipients.some(
        (email) => !emailAddressSchema.safeParse({ email }).success,
      )
    ) {
      setRecipientError(t("outbound.checkTheRecipientAddressesAndTryAgain"));
      recipientInput.current?.focus();
      return;
    }
    setRecipientError("");
    confirming.current = true;
    Modal.confirm({
      title: t("outbound.sendARealEmail"),
      content: (
        <Space direction="vertical">
          <span>
            {t("outbound.service")}:{" "}
            {services.find((service) => service.id === values.serviceId)
              ?.name ?? values.serviceId}
          </span>
          <span>
            {t("outbound.fromAddress")}: {values.fromEmail}
          </span>
          <span>
            {t("outbound.recipients")}: {count}
          </span>
          <span>
            {t("outbound.attachments")}: {attachments.length}
          </span>
        </Space>
      ),
      okText: t("outbound.queueTestMessage"),
      cancelText: t("outbound.cancel"),
      onCancel: () => {
        confirming.current = false;
      },
      onOk: async () => {
        try {
          await submit(values);
        } finally {
          confirming.current = false;
        }
      },
    });
  }

  async function submit(values: MessageFormValues) {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setNotice(null);
    setMessageId(undefined);
    try {
      const addresses = (value: string | undefined) =>
        (value ?? "")
          .split(/[,;\n]/)
          .map((email) => email.trim())
          .filter(Boolean)
          .map((email) => ({ email }));
      const message = {
        from: {
          email: values.fromEmail,
          ...(values.fromName ? { name: values.fromName } : {}),
        },
        to: addresses(values.to),
        cc: addresses(values.cc),
        bcc: addresses(values.bcc),
        replyTo: addresses(values.replyTo),
        category: values.category || "transactional",
        subject: values.subject,
        html: values.html || undefined,
        text: values.text || undefined,
        attachments: attachments.map((file) => ({
          ...file,
          disposition: "attachment",
        })),
        metadata: { source: "admin_test" },
      };
      const fingerprint = JSON.stringify({
        serviceId: values.serviceId,
        message,
      });
      if (!submission.current || submission.current.fingerprint !== fingerprint)
        submission.current = { fingerprint, key: crypto.randomUUID() };
      const response = await fetch("/api/admin/messages/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          method: "POST",
          path: `/api/admin/messages/test`,
          payload: {
            idempotencyKey: submission.current.key,
            serviceId: values.serviceId,
            message,
          },
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        result?: { id?: string };
      };
      if (!response.ok) throw AdminActionError.fromResponse(payload);
      setMessageId(payload.result?.id);
      setNotice({
        type: "success",
        message: t("outbound.yourTestMessageIsQueuedCheckItsDeliveryResults"),
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: adminErrorMessage(error, t),
      });
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setNotice(null);
    try {
      for (const file of Array.from(files)) {
        const response = await fetch(
          `/api/admin/files?serviceId=${encodeURIComponent(serviceId)}`,
          {
            method: "POST",
            headers: {
              "x-sending-domain":
                String(form.getFieldValue("fromEmail") ?? "")
                  .split("@")
                  .at(-1) ?? "",
              "x-file-name": encodeURIComponent(file.name),
              "content-type": file.type || "application/octet-stream",
            },
            body: file,
          },
        );
        const payload = (await response.json()) as {
          id: string;
          fileName: string;
          error?: string;
        };
        if (!response.ok) throw AdminActionError.fromResponse(payload);
        const uploaded = { fileId: payload.id, fileName: payload.fileName };
        setAttachments((current) => [...current, uploaded]);
      }
    } catch (error) {
      setNotice({
        type: "error",
        message: adminErrorMessage(error, t),
      });
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className={styles.composerGrid}>
      <Card
        className={styles.card}
        bordered={false}
        title={t("outbound.testMessage")}
      >
        <Form<MessageFormValues>
          form={form}
          initialValues={{
            serviceId,
            fromEmail: "",
            fromName: "",
            to: "",
            cc: "",
            bcc: "",
            replyTo: "",
            category: "transactional",
            subject: defaultSubject,
            html: defaultHtml,
            text: defaultText,
          }}
          layout="vertical"
          onSubmit={confirmSubmit}
          onValuesChange={handleValuesChange}
          disabled={pending || uploading}
          requiredSymbol
        >
          <Alert
            showIcon
            type="warning"
            content={t("outbound.thisTestSendsARealEmailToTheRecipients")}
          />
          <div className={styles.formFields}>
            <Form.Item
              field="serviceId"
              label={t("outbound.service")}
              rules={[
                { required: true, message: t("outbound.selectAService") },
              ]}
            >
              <Select
                placeholder={t("placeholders.service")}
                options={services.map((item) => ({
                  label: item.name,
                  value: item.id,
                }))}
                onChange={handleServiceChange}
              />
            </Form.Item>
            <Form.Item
              field="fromEmail"
              label={t("outbound.fromAddress")}
              rules={[
                {
                  required: true,
                  type: "email",
                  message: t("outbound.enterAnAuthorizedSenderAddress"),
                },
              ]}
            >
              <Input type="email" placeholder="orders@mail.company.com" />
            </Form.Item>
            <Form.Item field="fromName" label={t("outbound.fromName")}>
              <Input placeholder={t("outbound.orderService")} />
            </Form.Item>
            <Form.Item
              field="to"
              label={t("outbound.to")}
              validateStatus={recipientError ? "error" : undefined}
              help={recipientError || undefined}
            >
              <Input ref={recipientInput} placeholder="customer@example.com" />
            </Form.Item>
            <Form.Item field="cc" label={t("outbound.cc")}>
              <Input placeholder="manager@company.com" />
            </Form.Item>
            <Form.Item field="bcc" label={t("outbound.bcc")}>
              <Input placeholder="archive@company.com" />
            </Form.Item>
            <Form.Item field="replyTo" label={t("outbound.replyTo")}>
              <Input placeholder="support@company.com" />
            </Form.Item>
            <Form.Item
              field="category"
              label={t("outbound.category")}
              rules={[
                {
                  required: true,
                  message: t("outbound.enterAMessageCategory"),
                },
              ]}
            >
              <Input placeholder={t("placeholders.category")} />
            </Form.Item>
            <Form.Item
              className={styles.fullField}
              field="subject"
              label={t("outbound.subject")}
            >
              <Input placeholder={t("placeholders.subject")} />
            </Form.Item>
          </div>
          <Form.Item
            label={t("outbound.attachments")}
            extra={t("outbound.upTo20Files10MBEach20MB")}
          >
            <input
              className={styles.fileInput}
              aria-label={t("outbound.uploadAttachments")}
              type="file"
              multiple
              disabled={pending || uploading || !serviceId}
              onChange={(event) => {
                void upload(event.target.files);
                event.target.value = "";
              }}
            />
            {attachments.map((file) => (
              <Space key={file.fileId}>
                <Typography.Text>{file.fileName}</Typography.Text>
                <Button
                  type="text"
                  size="small"
                  onClick={() =>
                    setAttachments((current) =>
                      current.filter((item) => item.fileId !== file.fileId),
                    )
                  }
                >
                  {t("outbound.remove")}
                </Button>
              </Space>
            ))}
          </Form.Item>
          <Divider />
          <Tabs defaultActiveTab="html" headerPadding={false} lazyload={false}>
            <Tabs.TabPane key="html" title={t("outbound.hTMLContent")}>
              <Form.Item field="html" label="HTML">
                <Input.TextArea
                  autoSize={{ minRows: 10, maxRows: 20 }}
                  placeholder={t("placeholders.html")}
                  spellCheck={false}
                />
              </Form.Item>
            </Tabs.TabPane>
            <Tabs.TabPane key="text" title={t("outbound.plainText")}>
              <Form.Item field="text" label={t("outbound.plainText")}>
                <Input.TextArea
                  autoSize={{ minRows: 10, maxRows: 20 }}
                  placeholder={t("placeholders.text")}
                />
              </Form.Item>
            </Tabs.TabPane>
          </Tabs>
          <div className={styles.formFooter}>
            <Typography.Text type="secondary">
              {t("outbound.thisSendsARealEmailSeparateAddressesWithCommas")}
            </Typography.Text>
            <Button
              disabled={!services.length || uploading}
              htmlType="submit"
              icon={<IconSend />}
              loading={pending}
              type="primary"
            >
              {t("outbound.queueTestMessage")}
            </Button>
            {notice && (
              <Alert
                showIcon
                type={notice.type}
                title={
                  notice.type === "success"
                    ? t("outbound.messageQueued")
                    : t("outbound.unableToQueueMessage")
                }
                content={
                  <Space direction="vertical">
                    {notice.message}
                    {messageId && notice.type === "success" && (
                      <Button
                        href={`/emails?q=${encodeURIComponent(messageId)}`}
                        type="text"
                      >
                        {t("outbound.viewDeliveryResults")}
                      </Button>
                    )}
                  </Space>
                }
              />
            )}
          </div>
        </Form>
      </Card>
      <Card
        className={styles.card}
        bordered={false}
        title={t("outbound.messagePreview")}
        extra={
          <Space size="mini">
            <Tooltip content={t("outbound.desktopPreview")}>
              <Button
                aria-label={t("outbound.desktopPreview")}
                aria-pressed={viewport === "desktop"}
                icon={<IconDesktop />}
                onClick={() => setViewport("desktop")}
                type={viewport === "desktop" ? "primary" : "secondary"}
              />
            </Tooltip>
            <Tooltip content={t("outbound.mobilePreview")}>
              <Button
                aria-label={t("outbound.mobilePreview")}
                aria-pressed={viewport === "mobile"}
                icon={<IconMobile />}
                onClick={() => setViewport("mobile")}
                type={viewport === "mobile" ? "primary" : "secondary"}
              />
            </Tooltip>
            <Tooltip
              content={
                source
                  ? t("outbound.showRenderedHTML")
                  : t("outbound.showHTMLSource")
              }
            >
              <Button
                aria-label={
                  source
                    ? t("outbound.showRenderedHTML")
                    : t("outbound.showHTMLSource")
                }
                aria-pressed={source}
                icon={<IconCode />}
                onClick={() => setSource((current) => !current)}
                type={source ? "primary" : "secondary"}
              />
            </Tooltip>
          </Space>
        }
      >
        <div className={styles.previewContent}>
          <Typography.Text bold>
            {subject || t("outbound.noSubject")}
          </Typography.Text>
          {source ? (
            <Input.TextArea
              autoSize={{ minRows: 20, maxRows: 32 }}
              readOnly
              spellCheck={false}
              value={html}
            />
          ) : (
            <div className={styles.previewCanvas}>
              <iframe
                sandbox=""
                srcDoc={html}
                className={`${styles.previewFrame} ${styles.composerPreview} ${viewport === "mobile" ? styles.previewMobile : styles.previewDesktop}`}
                title={t("outbound.messagePreview")}
              />
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
