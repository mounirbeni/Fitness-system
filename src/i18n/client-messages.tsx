import type { ReactNode } from "react";
import { getMessages } from "next-intl/server";
import { MergeMessages } from "./merge-messages";

/**
 * Server components read every message for free, but what client components need travels
 * inside each page. So layouts declare the namespaces their client components use, instead
 * of sending all the texts of the app everywhere. `tests/client-messages.test.ts` checks
 * that no route misses one.
 */
export async function pickMessages(namespaces: readonly string[]) {
  const all = await getMessages();
  return Object.fromEntries(namespaces.map((n) => [n, all[n]]));
}

export async function ClientMessages({ namespaces, children }: { namespaces: readonly string[]; children: ReactNode }) {
  return <MergeMessages messages={await pickMessages(namespaces)}>{children}</MergeMessages>;
}

/** Layout that only adds client messages to a route. */
export function messagesLayout(...namespaces: string[]) {
  return function MessagesLayout({ children }: { children: ReactNode }) {
    return <ClientMessages namespaces={namespaces}>{children}</ClientMessages>;
  };
}
