"use client";

import { useTranslations } from "next-intl";
import {
  AdminActionError,
  adminErrorMessage,
} from "@/i18n/admin-error-presentation";

import type { Row } from "@/components/admin-console-shared";
import styles from "@/components/admin-views.module.css";
import { Alert, Button, Drawer, Spin } from "@arco-design/web-react";
import { type ReactNode, useEffect, useState } from "react";

/** A detail stays on its list page so filters and scroll position are retained. */
export function ResourceDetail({
  title,
  path,
  onClose,
  children,
}: {
  title: string;
  path: string;
  onClose: () => void;
  children: (resource: Row) => ReactNode;
}) {
  const t = useTranslations();
  const [resource, setResource] = useState<Row | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(path, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw AdminActionError.fromResponse(payload);
        setResource(payload);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(adminErrorMessage(error, t));
      });
    return () => controller.abort();
  }, [path, t]);
  return (
    <Drawer
      title={title}
      visible
      width="min(760px, 100vw)"
      footer={<Button onClick={onClose}>{t("common.close")}</Button>}
      onCancel={onClose}
      autoFocus
      focusLock
    >
      <div className={styles.detail}>
        {error ? (
          <Alert type="error" content={error} showIcon />
        ) : resource ? (
          children(resource)
        ) : (
          <div className={styles.loading}>
            <Spin tip={t("common.loadingDetails")} />
          </div>
        )}
      </div>
    </Drawer>
  );
}
