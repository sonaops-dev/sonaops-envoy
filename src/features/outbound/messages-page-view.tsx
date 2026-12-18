"use client";

import { useTranslations } from "next-intl";

import styles from "@/components/mail-views.module.css";
import { PageHeader } from "@/components/page-header";
import { EmailTable } from "@/features/outbound/email-table";
import type { EmailRecord } from "@/lib/types";
import {
  messageFilterQuery,
  type MessageFilters,
} from "@/modules/admin/contracts";
import { Button, Card } from "@arco-design/web-react";
import { IconDownload, IconSend } from "@arco-design/web-react/icon";

export function MessagesPageView({
  records,
  filters,
  nextCursor,
}: {
  records: EmailRecord[];
  filters: MessageFilters;
  nextCursor: string | null;
}) {
  const t = useTranslations();
  return (
    <section className={styles.page}>
      <PageHeader
        actions={
          <Button href="/emails/compose" icon={<IconSend />} type="primary">
            {t("outbound.sendATest")}
          </Button>
        }
        description={t("outbound.findAMessageAndInspectItsDeliveryHistory")}
        title={t("outbound.messages")}
      />
      <Card
        className={styles.card}
        bordered={false}
        title={t("outbound.deliverySearch")}
        extra={
          <Button
            href={`/api/admin/export/messages?${messageFilterQuery(filters)}`}
            title={t("outbound.exportUpTo10000MatchingDeliveries")}
            icon={<IconDownload />}
          >
            {t("outbound.exportCSV")}
          </Button>
        }
      >
        <EmailTable
          key={`${filters.q}:${filters.status}`}
          records={records}
          filters={filters}
          nextCursor={nextCursor}
          variant="embedded"
        />
      </Card>
    </section>
  );
}
