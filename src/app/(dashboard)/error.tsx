"use client";

import { useTranslations } from "next-intl";

import { Button, Result, Space, Typography } from "@arco-design/web-react";
import { IconHome, IconRefresh } from "@arco-design/web-react/icon";
import { useEffect } from "react";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Result
      status="error"
      title={t("pages.unableToLoadThisPage")}
      subTitle={t("pages.theRequestCouldNotBeCompletedCheckServiceHealth")}
      extra={
        <Space direction="vertical" size="medium" align="center">
          <Space wrap>
            <Button icon={<IconRefresh />} onClick={reset} type="primary">
              {t("pages.tryAgain")}
            </Button>
            <Button href="/" icon={<IconHome />}>
              {t("pages.backToOverview")}
            </Button>
          </Space>
          {error.digest && (
            <Typography.Text code type="secondary">
              {t("pages.reference")} {error.digest}
            </Typography.Text>
          )}
        </Space>
      }
    />
  );
}
