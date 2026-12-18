import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { clientMessages, type Namespace } from "./client-messages";

export async function ClientMessages({
  namespaces,
  children,
}: {
  namespaces: Namespace[];
  children: ReactNode;
}) {
  return (
    <NextIntlClientProvider
      messages={await clientMessages(
        "errors",
        "notices",
        "placeholders",
        ...namespaces,
      )}
    >
      {children}
    </NextIntlClientProvider>
  );
}
