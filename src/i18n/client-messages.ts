import "server-only";
import { getMessages } from "next-intl/server";
import type messages from "../../messages/en-US.json";

export type Namespace = keyof typeof messages;

/** Serialize only the namespaces used by this page and its shared controls. */
export async function clientMessages(...namespaces: Namespace[]) {
  const messages = await getMessages();
  const requested = new Set<Namespace>(namespaces);
  return Object.fromEntries(
    [...requested].map((namespace) => [namespace, messages[namespace]]),
  );
}
