import { getLocale, getTranslations } from "next-intl/server";
import { PRODUCT_NAME } from "@/lib/product";
import type { Metadata } from "next";
import "@arco-design/web-react/dist/css/arco.css";
import "./globals.css";
import { NextIntlClientProvider } from "next-intl";
import { ArcoProvider } from "@/components/arco-provider";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return {
    title: {
      default: PRODUCT_NAME,
      template: `%s · ${PRODUCT_NAME}`,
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
