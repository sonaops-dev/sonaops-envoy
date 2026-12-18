import { match } from "@formatjs/intl-localematcher";
import Negotiator from "negotiator";

export const locales = ["en-US", "zh-CN"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en-US";
export const localeCookie = "envoy_locale";

export function isLocale(value: string | undefined): value is Locale {
  return locales.some((locale) => locale === value);
}

export function negotiateLocale(
  acceptLanguage: string | null,
  preference?: string,
): Locale {
  if (isLocale(preference)) return preference;
  const requested = new Negotiator({
    headers: { "accept-language": acceptLanguage ?? "" },
  })
    .languages()
    .flatMap((language) => {
      if (language === "*") return [];
      try {
        return Intl.getCanonicalLocales(language);
      } catch {
        return [];
      }
    });
  try {
    return match(requested, [...locales], defaultLocale) as Locale;
  } catch {
    return defaultLocale;
  }
}
