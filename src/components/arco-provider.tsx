"use client";

import { ConfigProvider } from "@arco-design/web-react";
import "@arco-design/web-react/es/_util/react-19-adapter";
import type { Locale } from "@/i18n/locales";
import { arcoLocales } from "@/i18n/arco-locales";
import type { ReactNode } from "react";

export function ArcoProvider({
  children,
  locale,
}: {
  locale: Locale;
  children: ReactNode;
}) {
  return (
    <ConfigProvider locale={arcoLocales[locale]} size="default">
      {children}
    </ConfigProvider>
  );
}
