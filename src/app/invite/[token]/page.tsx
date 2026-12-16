import Link from "next/link";
import { and, eq, gt } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { MailCheckIcon } from "lucide-react";
import { db } from "@/db";
import { gym, staffInvitation } from "@/db/schema/app";
import { Logo } from "@/components/brand/logo";
import { buttonVariants } from "@/components/ui/button";
import { AcceptInviteButton } from "@/components/staff/accept-invite-button";
import { getSession } from "@/lib/session";
import { sha256 } from "@/lib/tokens";

export const metadata = { robots: { index: false } };

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const t = await getTranslations();
  const [inv] =
    token.length >= 20 && token.length <= 100
      ? await db
          .select({ email: staffInvitation.email, role: staffInvitation.role, gymName: gym.name })
          .from(staffInvitation)
          .innerJoin(gym, eq(gym.id, staffInvitation.gymId))
          .where(and(eq(staffInvitation.tokenHash, sha256(token)), eq(staffInvitation.status, "pending"), gt(staffInvitation.expiresAt, new Date())))
      : [];
  const session = await getSession();
  const next = `/invite/${token}`;

  return (
    <div className="grid min-h-svh place-items-center bg-muted/30 p-6">
      <div className="w-full max-w-md space-y-6 rounded-2xl border bg-card p-8 text-center shadow-sm">
        <Logo className="justify-center" />
        {!inv ? (
          <>
            <h1 className="text-xl font-semibold">{t("invite.invalidTitle")}</h1>
            <p className="text-sm text-muted-foreground">{t("invite.invalidText")}</p>
          </>
        ) : (
          <>
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
              <MailCheckIcon />
            </span>
            <h1 className="text-xl font-semibold">{t("invite.title", { gym: inv.gymName })}</h1>
            <p className="text-sm text-muted-foreground">
              {t("invite.text", { role: t(`roles.${inv.role}`), email: inv.email })}
            </p>
            {session ? (
              <AcceptInviteButton token={token} />
            ) : (
              <div className="grid gap-2">
                <Link href={`/sign-up?next=${encodeURIComponent(next)}`} className={buttonVariants({ className: "h-9" })}>
                  {t("invite.createAccount")}
                </Link>
                <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className={buttonVariants({ variant: "outline", className: "h-9" })}>
                  {t("invite.haveAccount")}
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
