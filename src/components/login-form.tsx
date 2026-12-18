"use client";

import { useTranslations } from "next-intl";

import { Alert, Button, Form, Input, Space } from "@arco-design/web-react";
import { IconUser } from "@arco-design/web-react/icon";
import { useState } from "react";

type LoginValues = {
  email: string;
  password: string;
};

export function localRedirect(next?: string, origin = window.location.origin) {
  if (!next) return "/";
  try {
    const current = new URL(origin);
    const destination = new URL(next, current);
    return destination.origin === current.origin
      ? `${destination.pathname}${destination.search}${destination.hash}`
      : "/";
  } catch {
    return "/";
  }
}

export function LoginForm({ next }: { next?: string }) {
  const t = useTranslations();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(values: LoginValues) {
    setPending(true);
    setError("");

    try {
      const response = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: values.email,
          password: values.password,
        }),
      });

      if (!response.ok) {
        setError(
          response.status === 429
            ? t("errors.RATE_LIMITED")
            : response.status >= 500
              ? t("errors.AUTH_UNAVAILABLE")
              : t("common.theEmailOrPasswordIsIncorrect"),
        );
        return;
      }

      window.location.href = localRedirect(next);
    } catch {
      setError(t("common.unableToSignInRightNowTryAgainIn"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Form<LoginValues>
      layout="vertical"
      onSubmit={submit}
      requiredSymbol={false}
      validateTrigger="onBlur"
    >
      <Form.Item
        field="email"
        label={t("common.email")}
        rules={[
          { required: true, message: t("common.enterYourAdministratorEmail") },
          { type: "email", message: t("common.enterAValidEmailAddress") },
        ]}
      >
        <Input
          autoComplete="username"
          placeholder="name@company.com"
          type="email"
        />
      </Form.Item>
      <Form.Item
        field="password"
        label={t("common.password")}
        rules={[{ required: true, message: t("common.enterYourPassword") }]}
      >
        <Input.Password
          autoComplete="current-password"
          placeholder={t("common.passwordPlaceholder")}
        />
      </Form.Item>
      <Space direction="vertical" size="medium" style={{ width: "100%" }}>
        {error && <Alert content={error} showIcon type="error" />}
        <Button
          htmlType="submit"
          icon={<IconUser aria-hidden="true" />}
          loading={pending}
          long
          type="primary"
        >
          {t("common.signIn")}
        </Button>
      </Space>
    </Form>
  );
}
