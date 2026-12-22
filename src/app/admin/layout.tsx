import type { ReactNode } from "react";
import { VerifyEmailNotice } from "@/components/account/verify-email-notice";
import { messagesLayout } from "@/i18n/client-messages";

const Messages = messagesLayout("errors", "validation", "admin", "adminSupport", "announcements", "errorReports", "notifications", "quote", "support");

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <VerifyEmailNotice />
      <Messages>{children}</Messages>
    </>
  );
}
