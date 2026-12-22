import { ClientMessages } from "@/i18n/client-messages";
import { mailEnabled } from "@/lib/mail";
import { getSession } from "@/lib/session";
import { VerifyEmailBanner } from "./verify-email-banner";

/** Asks signed-in people to verify their email address, on every screen until it is done. */
export async function VerifyEmailNotice({ autoOpen = true }: { autoOpen?: boolean }) {
  if (!mailEnabled) return null;
  const session = await getSession();
  if (!session || session.user.emailVerified) return null;
  return (
    <ClientMessages namespaces={["auth", "errors", "validation"]}>
      <VerifyEmailBanner email={session.user.email} autoOpen={autoOpen} />
    </ClientMessages>
  );
}
