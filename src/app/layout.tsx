import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import "@arco-design/web-react/dist/css/arco.css";
import "./globals.css";
import { NextIntlClientProvider } from "next-intl";
import { ArcoProvider } from "@/components/arco-provider";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return {
    title: {
      default: "Envoy",
      template: "%s · Envoy",
    },
    description: t("pages.aUnifiedEmailDeliveryControlPlaneForEveryService"),
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider messages={null}>
          <ArcoProvider locale={locale}>{children}</ArcoProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
