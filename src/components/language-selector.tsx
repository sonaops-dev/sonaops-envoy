"use client";

import { Select } from "@arco-design/web-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocalePreference } from "@/i18n/preference";
import type { Locale } from "@/i18n/locales";
import styles from "./app-shell.module.css";

export function LanguageSelector({ preference }: { preference?: Locale }) {
  const t = useTranslations("language");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className={styles.accountLanguage}>
      <label id="account-language-label">{t("label")}</label>
      <Select
        aria-labelledby="account-language-label"
        value={preference ?? "browser"}
        placeholder={t("label")}
        disabled={pending}
        options={[
          { value: "browser", label: t("browser") },
          { value: "en-US", label: "English" },
          { value: "zh-CN", label: "简体中文" },
        ]}
        onChange={(value) =>
          startTransition(async () => {
            await setLocalePreference(String(value));
            router.refresh();
          })
        }
      />
    </div>
  );
}
