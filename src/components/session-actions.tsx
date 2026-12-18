"use client";

import { useTranslations } from "next-intl";

import { Button, Tooltip } from "@arco-design/web-react";
import { IconPoweroff } from "@arco-design/web-react/icon";
import { useRouter } from "next/navigation";

export function LogoutButton() {
  const t = useTranslations();
  const router = useRouter();

  return (
    <Tooltip content={t("common.signOut")}>
      <Button
        aria-label={t("common.signOut")}
        icon={<IconPoweroff aria-hidden="true" />}
        onClick={async () => {
          await fetch("/api/admin/session", { method: "DELETE" });
          router.push("/login");
          router.refresh();
        }}
        shape="circle"
        type="text"
      />
    </Tooltip>
  );
}
