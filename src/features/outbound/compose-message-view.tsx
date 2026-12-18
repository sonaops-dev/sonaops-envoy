"use client";

import { useTranslations } from "next-intl";

import styles from "@/components/mail-views.module.css";
import { PageHeader } from "@/components/page-header";
import { MessageComposer } from "@/features/outbound/message-composer";
import { Button, Card, Result } from "@arco-design/web-react";
import { IconArrowRight } from "@arco-design/web-react/icon";
import { useRouter } from "next/navigation";

type Service = { id: string; name: string };

export function ComposeMessageView({ services }: { services: Service[] }) {
  const t = useTranslations();
  const router = useRouter();
  return (
    <section className={styles.page}>
      <PageHeader
        backIcon
        description={t("outbound.sendATestMessageAndFollowItsDeliveryResults")}
        onBack={() => router.push("/emails")}
        title={t("outbound.sendATest")}
      />
      {services.length ? (
        <MessageComposer services={services} />
      ) : (
        <Card className={styles.card} bordered={false}>
          <Result
            extra={
              <Button href="/api-keys" icon={<IconArrowRight />} type="primary">
                {t("outbound.configureServices")}
              </Button>
            }
            status="warning"
            subTitle={t("outbound.createAServiceAndIssueAnAPIKeyBefore")}
            title={t("outbound.noActiveServices")}
          />
        </Card>
      )}
    </section>
  );
}
