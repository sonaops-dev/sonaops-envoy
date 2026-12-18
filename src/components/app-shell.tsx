"use client";

import { useTranslations, useLocale } from "next-intl";
import { LanguageSelector } from "@/components/language-selector";
import type { Locale } from "@/i18n/locales";

import { EnvoyLogo } from "@/components/envoy-logo";
import {
  Avatar,
  Badge,
  Breadcrumb,
  Button,
  Drawer,
  Layout,
  Menu,
  Message,
  Popover,
  Space,
  Tooltip,
  Typography,
} from "@arco-design/web-react";
import {
  IconBook,
  IconCloud,
  IconDashboard,
  IconFile,
  IconLiveBroadcast,
  IconLock,
  IconMenu,
  IconMenuFold,
  IconMenuUnfold,
  IconMessage,
  IconMessageBanned,
  IconPoweroff,
  IconPublic,
  IconRefresh,
  IconSettings,
} from "@arco-design/web-react/icon";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import styles from "./app-shell.module.css";

const navigation = [
  {
    label: "",
    items: [
      { href: "/", label: "navigation.overview", icon: IconDashboard },
      { href: "/emails", label: "navigation.messages", icon: IconMessage },
      { href: "/inbound", label: "navigation.inbound", icon: IconBook },
    ],
  },
  {
    label: "navigation.infrastructure",
    items: [
      {
        href: "/attachments",
        label: "navigation.attachmentSafety",
        icon: IconFile,
      },
      {
        href: "/providers",
        label: "navigation.providerAccounts",
        icon: IconCloud,
      },
      { href: "/domains", label: "navigation.domains", icon: IconPublic },
      {
        href: "/events",
        label: "navigation.providerEvents",
        icon: IconLiveBroadcast,
      },
    ],
  },
  {
    label: "navigation.developer",
    items: [
      { href: "/api-keys", label: "navigation.services", icon: IconLock },
      { href: "/webhooks", label: "navigation.callbacks", icon: IconSettings },
      {
        href: "/suppressions",
        label: "navigation.suppressions",
        icon: IconMessageBanned,
      },
      { href: "/logs", label: "navigation.auditLog", icon: IconFile },
    ],
  },
] as const;

function Navigation({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const router = useRouter();
  const active = navigation
    .flatMap((group) => [...group.items])
    .find((item) =>
      item.href === "/"
        ? pathname === "/"
        : pathname === item.href || pathname.startsWith(`${item.href}/`),
    );

  return (
    <nav className={styles.menu} aria-label={t("common.mainNavigation")}>
      <Menu
        mode="vertical"
        collapse={collapsed}
        selectedKeys={active ? [active.href] : []}
        onClickMenuItem={(key) => {
          onNavigate?.();
          router.push(key);
        }}
      >
        {navigation.flatMap((group) => {
          const items = group.items.map((item) => {
            const Icon = item.icon;
            return (
              <Menu.Item
                key={item.href}
                aria-label={t(item.label)}
                aria-current={active?.href === item.href ? "page" : undefined}
                renderItemInTooltip={() => t(item.label)}
              >
                <Icon aria-hidden="true" />
                <span>{t(item.label)}</span>
              </Menu.Item>
            );
          });
          return group.label && !collapsed ? (
            <Menu.ItemGroup key={group.label} title={t(group.label)}>
              {items}
            </Menu.ItemGroup>
          ) : (
            items
          );
        })}
      </Menu>
    </nav>
  );
}

function LocationBreadcrumb() {
  const t = useTranslations();
  const pathname = usePathname();
  const group = navigation.find((group) =>
    group.items.some((item) =>
      item.href === "/"
        ? pathname === "/"
        : pathname === item.href || pathname.startsWith(`${item.href}/`),
    ),
  );
  const item = group?.items.find((item) =>
    item.href === "/"
      ? pathname === "/"
      : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const detail = item && pathname !== item.href;
  if (!group?.label && !detail) return null;
  return (
    <Breadcrumb className={styles.breadcrumb}>
      {group?.label && (
        <Breadcrumb.Item key="group">{t(group.label)}</Breadcrumb.Item>
      )}
      <Breadcrumb.Item key="page">
        {detail ? (
          <Link href={item.href}>{t(item.label)}</Link>
        ) : (
          t(item?.label ?? "navigation.overview")
        )}
      </Breadcrumb.Item>
      {detail && (
        <Breadcrumb.Item key="detail">
          {pathname === "/emails/compose"
            ? t("common.composeMessage")
            : t("common.details")}
        </Breadcrumb.Item>
      )}
    </Breadcrumb>
  );
}

export function AppShell({
  children,
  email,
  languagePreference,
}: {
  children: ReactNode;
  email: string;
  languagePreference?: Locale;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const [healthy, setHealthy] = useState<boolean | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(true);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  async function checkHealth() {
    setCheckingHealth(true);
    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      setHealthy(response.ok);
    } catch {
      setHealthy(false);
    } finally {
      setCheckingHealth(false);
      setLastChecked(new Date());
    }
  }

  useEffect(() => {
    let active = true;
    const check = async () => {
      setCheckingHealth(true);
      try {
        const response = await fetch("/api/health", { cache: "no-store" });
        if (active) {
          setHealthy(response.ok);
          setLastChecked(new Date());
        }
      } catch {
        if (active) {
          setHealthy(false);
          setLastChecked(new Date());
        }
      } finally {
        if (active) setCheckingHealth(false);
      }
    };
    void check();
    const timer = setInterval(check, 30_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  async function signOut() {
    setSigningOut(true);
    try {
      const response = await fetch("/api/admin/session", { method: "DELETE" });
      if (!response.ok)
        throw new Error(t("common.signOutFailedPleaseTryAgain"));
      router.push("/login");
      router.refresh();
    } catch {
      Message.error(t("common.signOutFailedPleaseTryAgain"));
      setSigningOut(false);
    }
  }

  const healthStatus =
    healthy === null ? "default" : healthy ? "success" : "error";
  const healthText =
    healthy === null
      ? t("common.checkingAPI")
      : healthy
        ? t("common.aPIHealthy")
        : t("common.aPIDegraded");

  return (
    <Layout className={`${styles.shell} ${collapsed ? styles.collapsed : ""}`}>
      <Layout.Header className={styles.header}>
        <div className={styles.headerLeft}>
          <Button
            ref={mobileTriggerRef}
            className={styles.mobileTrigger}
            type="text"
            shape="circle"
            icon={<IconMenu />}
            aria-label={t("common.openNavigation")}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
          />
          <Link
            className={styles.brand}
            href="/"
            aria-label={t("common.envoyOverview")}
          >
            <EnvoyLogo />
          </Link>
        </div>
        <div className={styles.headerRight}>
          <Popover
            position="br"
            title={t("common.serviceHealth")}
            trigger="click"
            content={
              <Space
                direction="vertical"
                size="small"
                className={styles.healthPanel}
              >
                <Badge status={healthStatus} text={healthText} />
                <Typography.Text>
                  {healthy === null
                    ? t("common.checkingApplicationDependencies")
                    : healthy
                      ? t(
                          "common.theAPIAndItsRequiredDependenciesAreResponding",
                        )
                      : t("common.oneOrMoreRequiredDependenciesAreUnavailable")}
                </Typography.Text>
                <Typography.Text type="secondary">
                  {lastChecked
                    ? t("common.lastChecked", {
                        time: lastChecked.toLocaleTimeString(locale),
                      })
                    : t("common.notCheckedYet")}
                </Typography.Text>
                <Button
                  icon={<IconRefresh aria-hidden="true" />}
                  loading={checkingHealth}
                  onClick={() => void checkHealth()}
                  size="small"
                  type="secondary"
                >
                  {t("common.checkAgain")}
                </Button>
              </Space>
            }
          >
            <Button
              type="text"
              className={styles.healthTrigger}
              aria-label={healthText}
            >
              <Badge status={healthStatus} />
              <span className={styles.healthLabel}>{healthText}</span>
            </Button>
          </Popover>
          <Popover
            position="br"
            trigger="click"
            content={
              <div className={styles.accountPanel}>
                <div className={styles.accountIdentity}>
                  <Avatar size={40}>{email.slice(0, 2).toUpperCase()}</Avatar>
                  <div className={styles.accountDetails}>
                    <strong>{t("common.administrator")}</strong>
                    <span>{email}</span>
                  </div>
                </div>
                <LanguageSelector preference={languagePreference} />
                <Button
                  type="text"
                  className={styles.signOutButton}
                  icon={<IconPoweroff aria-hidden="true" />}
                  loading={signingOut}
                  onClick={() => void signOut()}
                >
                  {t("common.signOut")}
                </Button>
              </div>
            }
          >
            <Button
              type="text"
              shape="circle"
              className={styles.accountTrigger}
              aria-label={t("common.account", { email: email })}
            >
              <Avatar size={32}>{email.slice(0, 2).toUpperCase()}</Avatar>
            </Button>
          </Popover>
        </div>
      </Layout.Header>
      <Layout className={styles.workspace}>
        <Layout.Sider
          className={styles.sider}
          width={220}
          collapsedWidth={48}
          collapsed={collapsed}
          collapsible
          trigger={null}
          theme="light"
        >
          <div className={styles.siderContent}>
            <Navigation collapsed={collapsed} />
            <div className={styles.siderFooter}>
              <Tooltip
                content={
                  collapsed
                    ? t("common.expandNavigation")
                    : t("common.collapseNavigation")
                }
                position="right"
              >
                <Button
                  size="mini"
                  type="secondary"
                  icon={collapsed ? <IconMenuUnfold /> : <IconMenuFold />}
                  aria-label={
                    collapsed
                      ? t("common.expandNavigation")
                      : t("common.collapseNavigation")
                  }
                  aria-expanded={!collapsed}
                  onClick={() => setCollapsed((value) => !value)}
                />
              </Tooltip>
            </div>
          </div>
        </Layout.Sider>
        <Layout className={styles.body}>
          <LocationBreadcrumb />
          <Layout.Content className={`app-content ${styles.content}`}>
            {children}
          </Layout.Content>
        </Layout>
      </Layout>
      <Drawer
        title={<EnvoyLogo />}
        placement="left"
        width="min(280px, calc(100vw - 48px))"
        visible={mobileOpen}
        footer={
          <Button long onClick={() => setMobileOpen(false)}>
            {t("common.closeNavigation")}
          </Button>
        }
        focusLock
        unmountOnExit
        bodyStyle={{
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          padding: 0,
        }}
        onCancel={() => setMobileOpen(false)}
        afterClose={() => mobileTriggerRef.current?.focus()}
      >
        <Navigation onNavigate={() => setMobileOpen(false)} />
      </Drawer>
    </Layout>
  );
}
