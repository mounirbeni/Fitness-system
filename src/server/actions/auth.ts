"use server";

import { headers, cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action";
import { AppError } from "@/lib/errors";
import { clearRateLimit, hitRateLimit, requestIp } from "@/lib/rate-limit";
import { requireUser } from "@/lib/session";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { ACTIVE_GYM_COOKIE } from "@/lib/context";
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
