import type { ReactNode } from "react";
import { VerifyEmailNotice } from "@/components/account/verify-email-notice";
import { messagesLayout } from "@/i18n/client-messages";

const Messages = messagesLayout("errors", "validation", "activities", "onboarding", "settings", "themes");

/** The verification email has only just been sent here: the banner is enough. */
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <VerifyEmailNotice autoOpen={false} />
      <Messages>{children}</Messages>
    </>
  );
}
