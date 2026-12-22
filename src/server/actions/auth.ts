"use server";

import { headers, cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { and, eq, like, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { user as userTable, verification } from "@/db/schema/auth";
import { appUrl, auth } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action";
import { AppError } from "@/lib/errors";
import { clearRateLimit, hitRateLimit, requestIp } from "@/lib/rate-limit";
import { requireUser } from "@/lib/session";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { ACTIVE_GYM_COOKIE } from "@/lib/context";
import { mailEnabled, sendAccountMail } from "@/lib/mail";
import { LOCALE_COOKIE, isLocale } from "@/i18n/config";

function mapAuthError(e: unknown): never {
  if (e instanceof APIError) {
    const code = (e.body as { code?: string } | undefined)?.code ?? "";
    if (e.statusCode === 429 || e.status === "TOO_MANY_REQUESTS") throw new AppError("rate_limited");
    if (code.includes("ALREADY_EXISTS")) throw new AppError("email_taken");
    if (code.includes("INVALID_EMAIL_OR_PASSWORD") || code.includes("INVALID_PASSWORD")) {
      throw new AppError("invalid_credentials");
    }
    if (code.includes("PASSWORD_TOO_SHORT")) throw new AppError("password_too_short");
    if (code.includes("PASSWORD_TOO_LONG")) throw new AppError("password_too_long");
    if (code.includes("INVALID_EMAIL")) throw new AppError("invalid_email");
  }
  throw e;
}

const signUpSchema = z.object({
  name: z.string().trim().min(2, "v:name").max(80),
  email: z.email("v:email").trim().toLowerCase().max(254),
  password: z.string().min(8, "v:password_min").max(128),
  next: z.string().optional(),
});

export async function signUpAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  let next = "/onboarding";
  const res = await runAction(signUpSchema, formData, async (d) => {
    next = safeRedirectPath(d.next, "/onboarding");
    await hitRateLimit("sign-up", await requestIp(), { max: 10, windowSec: 600 });
    try {
      await auth.api.signUpEmail({
        body: { name: d.name, email: d.email, password: d.password },
        headers: await headers(),
      });
    } catch (e) {
      mapAuthError(e);
    }
    // For new gyms; invited staff join one that is already set up.
    if (!next.startsWith("/invite/")) await sendAccountMail("welcome", d, `${appUrl}/onboarding`);
  });
  if (res.ok) redirect(next);
  return res;
}

const signInSchema = z.object({
  email: z.email("v:email").trim().toLowerCase().max(254),
  password: z.string().min(1).max(128),
  next: z.string().optional(),
});

export async function signInAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  let next = "/dashboard";
  const res = await runAction(signInSchema, formData, async (d) => {
    next = safeRedirectPath(d.next, "/dashboard");
    const ip = await requestIp();
    const target = `${ip}|${d.email}`;
    // Per account, and per address across accounts (a whole gym may share one IP).
    await hitRateLimit("sign-in", target, { max: 6, windowSec: 300 });
    await hitRateLimit("sign-in-ip", ip, { max: 60, windowSec: 300 });
    try {
      await auth.api.signInEmail({
        body: { email: d.email, password: d.password },
        headers: await headers(),
      });
    } catch (e) {
      mapAuthError(e);
    }
    await clearRateLimit("sign-in", target);
  });
  if (res.ok) redirect(next);
  return res;
}

const forgotSchema = z.object({ email: z.email("v:email").trim().toLowerCase().max(254) });

/** Emails a reset link. The answer is the same whether or not the account exists. */
export async function forgotPasswordAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(forgotSchema, formData, async (d) => {
    if (!mailEnabled) throw new AppError("mail_unavailable");
    await hitRateLimit("forgot-password", await requestIp(), { max: 10, windowSec: 900 });
    await auth.api.requestPasswordReset({ body: { email: d.email }, headers: await headers() });
  });
}

const resetSchema = z
  .object({
    token: z.string().min(1).max(200),
    newPassword: z.string().min(8, "v:password_min").max(128),
    confirmPassword: z.string().max(128),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { message: "v:password_match", path: ["confirmPassword"] });

/** Sets a new password from an emailed link and signs every device out. */
export async function resetPasswordAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const res = await runAction(resetSchema, formData, async (d) => {
    await hitRateLimit("reset-password", await requestIp(), { max: 10, windowSec: 900 });
    try {
      await auth.api.resetPassword({ body: { token: d.token, newPassword: d.newPassword }, headers: await headers() });
    } catch (e) {
      if (e instanceof APIError && (e.body as { code?: string } | undefined)?.code === "INVALID_TOKEN") throw new AppError("reset_link_invalid");
      mapAuthError(e);
    }
  });
  if (res.ok) redirect("/sign-in?reset=1");
  return res;
}

/** Sends the verification email again to the signed-in user. */
export async function resendVerificationAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(z.object({}), formData, async () => {
    const user = await requireUser();
    if (!mailEnabled) throw new AppError("mail_unavailable");
    if (user.emailVerified) return;
    await hitRateLimit("resend-verification", user.id, { max: 2, windowSec: 900 });
    await auth.api.sendVerificationEmail({ body: { email: user.email }, headers: await headers() });
  });
}

const changeEmailSchema = z.object({
  email: z.email("v:email").trim().toLowerCase().max(254),
  password: z.string().min(1).max(128),
});

/**
 * Replaces an address that was never verified, then sends the link to the new one.
 * The password is asked for: whoever holds the address can reset the password.
 */
export async function changeEmailAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(changeEmailSchema, formData, async (d) => {
    const user = await requireUser();
    if (!mailEnabled) throw new AppError("mail_unavailable");
    if (user.emailVerified) throw new AppError("email_verified");
    await hitRateLimit("change-email", user.id, { max: 5, windowSec: 3600 });
    const h = await headers();
    try {
      await auth.api.verifyPassword({ body: { password: d.password }, headers: h });
    } catch (e) {
      if (e instanceof APIError && (e.body as { code?: string } | undefined)?.code === "INVALID_PASSWORD") throw new AppError("wrong_password");
      mapAuthError(e);
    }
    if (d.email !== user.email) {
      await db.transaction(async (tx) => {
        const [taken] = await tx.select({ id: userTable.id }).from(userTable).where(and(eq(userTable.email, d.email), ne(userTable.id, user.id)));
        if (taken) throw new AppError("email_taken");
        const changed = await tx
          .update(userTable)
          .set({ email: d.email, updatedAt: new Date() })
          .where(and(eq(userTable.id, user.id), eq(userTable.emailVerified, false)))
          .returning({ id: userTable.id });
        if (changed.length === 0) throw new AppError("email_verified");
        // Reset links already sent to the old address must stop working.
        await tx.delete(verification).where(and(eq(verification.value, user.id), like(verification.identifier, "reset-password:%")));
      });
    }
    await auth.api.sendVerificationEmail({ body: { email: d.email }, headers: h });
    revalidatePath("/", "layout");
  });
}

const nameSchema = z.object({ name: z.string().trim().min(2, "v:name").max(80) });

export async function updateAccountAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(nameSchema, formData, async (d) => {
    await requireUser();
    await auth.api.updateUser({ body: { name: d.name }, headers: await headers() });
    revalidatePath("/", "layout");
  });
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8, "v:password_min").max(128),
    confirmPassword: z.string().max(128),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { message: "v:password_match", path: ["confirmPassword"] });

/** Changes the password and signs every other device out. */
export async function changePasswordAction(_: ActionResult | null, formData: FormData): Promise<ActionResult> {
  return runAction(passwordSchema, formData, async (d) => {
    const user = await requireUser();
    await hitRateLimit("change-password", user.id, { max: 6, windowSec: 300 });
    try {
      await auth.api.changePassword({
        body: { currentPassword: d.currentPassword, newPassword: d.newPassword, revokeOtherSessions: true },
        headers: await headers(),
      });
    } catch (e) {
      if (e instanceof APIError && (e.body as { code?: string } | undefined)?.code === "INVALID_PASSWORD") throw new AppError("wrong_password");
      mapAuthError(e);
    }
    await clearRateLimit("change-password", user.id);
  });
}

export async function signOutAction() {
  try {
    await auth.api.signOut({ headers: await headers() });
  } finally {
    (await cookies()).delete(ACTIVE_GYM_COOKIE);
  }
  redirect("/sign-in");
}

export async function setLocaleAction(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: false,
  });
}
