import { NextIntlClientProvider } from "next-intl";
import { clientMessages } from "@/i18n/client-messages";
import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { LoginPageView } from "@/components/login-page-view";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("pages.signIn") };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = (await searchParams).next;

  const messages = await clientMessages("common", "errors");
  return (
    <NextIntlClientProvider messages={messages}>
      <LoginPageView next={next} />
    </NextIntlClientProvider>
  );
}
