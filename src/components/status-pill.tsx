"use client";

import { useTranslations } from "next-intl";

import { statusKeys } from "@/i18n/status";
import type { DeliveryStatus } from "@/lib/types";
import { Tag } from "@arco-design/web-react";

const statusMeta: Record<DeliveryStatus, { color: string }> = {
  delivered: { color: "green" },
  accepted: { color: "arcoblue" },
  submitting: { color: "arcoblue" },
  queued: { color: "gray" },
  deferred: { color: "gold" },
  unknown: { color: "gold" },
  bounced: { color: "red" },
  failed: { color: "red" },
  canceled: { color: "gray" },
  suppressed: { color: "purple" },
};

export function StatusPill({ status }: { status: DeliveryStatus }) {
  const t = useTranslations();
  const { color } = statusMeta[status];

  return (
    <Tag bordered={false} color={color} size="small">
      {t(statusKeys[status])}
    </Tag>
  );
}
