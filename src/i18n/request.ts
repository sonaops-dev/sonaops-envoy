import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import { localeCookie, negotiateLocale } from "./locales";

export default getRequestConfig(async () => {
  const [requestHeaders, cookieStore] = await Promise.all([
    headers(),
    cookies(),
  ]);
  const locale = negotiateLocale(
    requestHeaders.get("accept-language"),
    cookieStore.get(localeCookie)?.value,
  );
  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
