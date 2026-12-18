"use client";

import { useTranslations } from "next-intl";
import { ActionButton } from "@/components/admin-console-shared";
import {
  IconExclamationCircle,
  IconRotateLeft,
} from "@arco-design/web-react/icon";
export function RetryDeliveryButton({
  id,
  unknown,
  recipient,
}: {
  id: string;
  unknown: boolean;
  recipient: string;
}) {
  const t = useTranslations();
  return (
    <ActionButton
      body={{
        method: "POST",
        path: `/api/admin/deliveries/${encodeURIComponent(String(id))}/retries`,
        payload: { id, acknowledgeDuplicateRisk: unknown },
      }}
      confirmOkText={
        unknown ? t("outbound.acceptRiskAndRetry") : t("outbound.retry")
      }
      confirmText={
        unknown
          ? t("outbound.theProviderOutcomeIsUnknownRetryingDeliveryToMay", {
              recipient: recipient,
            })
          : t("outbound.retryDeliveryTo", { recipient: recipient })
      }
      confirmTitle={
        unknown
          ? t("outbound.retryWithDuplicateRisk")
          : t("outbound.retryDelivery")
      }
    >
      {unknown ? <IconExclamationCircle /> : <IconRotateLeft />}
      {t("outbound.manualRetry")}
    </ActionButton>
  );
}
