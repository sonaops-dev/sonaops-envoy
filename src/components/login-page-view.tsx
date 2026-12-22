"use client";

import { useTranslations } from "next-intl";

import { EnvoyLogo } from "@/components/envoy-logo";
import { LoginForm } from "@/components/login-form";
import { Card, Space, Typography } from "@arco-design/web-react";

export function LoginPageView({ next }: { next?: string }) {
  const t = useTranslations();
  return (
    <main className="login-page">
      <Card style={{ maxWidth: 420, width: "100%" }}>
        <Space direction="vertical" size="large" style={{ width: "100%" }}>
          <EnvoyLogo fullName />
          <Space direction="vertical" size="mini" style={{ width: "100%" }}>
            <Typography.Title
              heading={4}
              id="login-title"
              style={{ margin: 0 }}
            >
              {t("common.adminConsole")}
            </Typography.Title>
            <Typography.Paragraph style={{ margin: 0 }} type="secondary">
              {t("common.signInWithYourAdministratorCredentials")}
            </Typography.Paragraph>
          </Space>
          <LoginForm next={next} />
        </Space>
      </Card>
    </main>
  );
}
