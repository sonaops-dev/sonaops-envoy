"use client";

import { useTranslations } from "next-intl";

import styles from "@/components/dashboard.module.css";
import {
  Alert,
  Badge,
  Button,
  Card,
  Collapse,
  Select,
  Space,
  Tag,
  Typography,
} from "@arco-design/web-react";
import { useState } from "react";

export type SetupChain = {
  id: string;
  service: string;
  sender: string;
  grant: boolean;
  credential: boolean;
  provider: boolean;
  identity: boolean;
  route: boolean;
  tested: boolean;
  observable: boolean;
  event_seen: boolean;
};
export type SetupState = { chains: SetupChain[] };

export function SetupChecklist({ state }: { state: SetupState }) {
  const t = useTranslations();
  const [selected, setSelected] = useState(state.chains[0]?.id);
  const chain =
    state.chains.find((row) => row.id === selected) ?? state.chains[0];
  const steps = [
    {
      title: t("operations.serviceCredential"),
      action: t("operations.createOrManageAServiceCredential"),
      done: chain?.credential,
      href: "/api-keys",
    },
    {
      title: t("operations.domainBinding"),
      action: t("operations.authorizeADomain"),
      done: chain?.grant,
      href: "/api-keys",
    },
    {
      title: t("operations.testedProvider"),
      action: t("operations.testProviderConnection"),
      done: chain?.provider,
      href: "/providers",
    },
    {
      title: t("operations.verifiedDomain"),
      action: t("operations.verifyTheDomain"),
      done: chain?.identity,
      href: "/domains",
    },
    {
      title: t("operations.sendingProvider"),
      action: t("operations.chooseASendingProvider"),
      done: chain?.route,
      href: "/api-keys",
    },
    {
      title: t("operations.testDeliveryAccepted"),
      action: t("operations.sendATestMessage"),
      done: chain?.tested,
      href: "/emails/compose",
    },
    {
      title: t("operations.verifiedEventReceived"),
      action: t("operations.checkProviderEvents"),
      done: chain?.observable && chain?.event_seen,
      href: "/events",
    },
  ];
  const next = steps.find((step) => !step.done);
  const ready = Boolean(
    chain?.credential &&
    chain.grant &&
    chain.provider &&
    chain.identity &&
    chain.route,
  );
  const completed = steps.filter((step) => step.done).length;
  return (
    <Card
      title={t("operations.outboundConfiguration")}
      extra={
        <Tag color={ready ? "green" : "orange"}>
          {ready
            ? t("operations.sendConfigurationReady")
            : t("operations.setupRequired")}
        </Tag>
      }
    >
      {chain ? (
        <Space direction="vertical" size="medium" style={{ width: "100%" }}>
          <div className={styles.readiness}>
            <Select
              placeholder={t("placeholders.authorization")}
              aria-label={t(
                "operations.serviceAndDomainAuthorizationReadiness",
              )}
              value={chain.id}
              onChange={setSelected}
              options={state.chains.map((row) => ({
                value: row.id,
                label: `${row.service} / ${row.sender}`,
              }))}
            />
            {next ? (
              <Button href={next.href} type="primary">
                {next.action}
              </Button>
            ) : (
              <Typography.Text type="success">
                {t("operations.allChecksComplete")}
              </Typography.Text>
            )}
          </div>
          {ready && !chain.event_seen && (
            <Alert
              type="info"
              content={t(
                "operations.sendingIsConfiguredAVerifiedDeliveryEventHasNot",
              )}
            />
          )}
          <Collapse bordered={false} style={{ width: "100%" }}>
            <Collapse.Item
              name="checks"
              header={t("operations.ofChecksComplete", {
                completed: completed,
                total: steps.length,
              })}
            >
              <div className={styles.readinessSteps}>
                {steps.map((step) => (
                  <div className={styles.readinessStep} key={step.title}>
                    <Badge status={step.done ? "success" : "default"} />
                    <Button href={step.href} type="text">
                      {step.title}
                    </Button>
                  </div>
                ))}
              </div>
              {!chain.observable && (
                <Alert
                  style={{ marginTop: 16 }}
                  type="info"
                  content={t(
                    "operations.configureProviderWebhookVerificationToObserveDeliveryEvents",
                  )}
                />
              )}
            </Collapse.Item>
          </Collapse>
        </Space>
      ) : (
        <Space direction="vertical" size="medium" style={{ width: "100%" }}>
          <Alert
            type="info"
            content={t("operations.connectAProviderVerifyADomainThenCreateA")}
          />
          <Space wrap>
            <Button href="/providers" type="primary">
              {t("operations.connectProvider")}
            </Button>
            <Button href="/domains">{t("operations.domains")}</Button>
            <Button href="/api-keys">{t("operations.services")}</Button>
          </Space>
        </Space>
      )}
    </Card>
  );
}
