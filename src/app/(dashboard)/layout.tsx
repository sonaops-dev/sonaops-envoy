import { NextIntlClientProvider } from "next-intl";
import { clientMessages } from "@/i18n/client-messages";
import { AppShell } from "@/components/app-shell";
import { getAdminSession } from "@/server/admin-auth";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { isLocale, localeCookie } from "@/i18n/locales";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/login");
  const preference = (await cookies()).get(localeCookie)?.value;
  const messages = await clientMessages(
    "common",
    "navigation",
    "status",
    "pages",
    "placeholders",
    "language",
  );
  return (
    <NextIntlClientProvider messages={messages}>
      <AppShell
        email={session.email}
        languagePreference={isLocale(preference) ? preference : undefined}
      >
        {children}
      </AppShell>
    </NextIntlClientProvider>
  );
}
