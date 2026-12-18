import enUS from "@arco-design/web-react/es/locale/en-US";
import zhCN from "@arco-design/web-react/es/locale/zh-CN";
import type { Locale } from "./locales";

export const arcoLocales = { "en-US": enUS, "zh-CN": zhCN } satisfies Record<
  Locale,
  typeof enUS
>;
