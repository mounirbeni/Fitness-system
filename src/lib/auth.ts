import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema/auth";
import { mailEnabled, sendAccountMail } from "./mail";

/**
 * Public base URL. Production sets BETTER_AUTH_URL explicitly; Vercel preview
 * deployments fall back to their own branch URL so sign-in works there too.
 */
const vercelHost =
  process.env.VERCEL_ENV === "preview"
    ? (process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL)
    : undefined;
export const appUrl = (
  process.env.BETTER_AUTH_URL ??
  (vercelHost ? `https://${vercelHost}` : undefined) ??
  process.env.NEXT_PUBLIC_APP_URL ??
  "http://localhost:3000"
).replace(/\/+$/, "");

/** Exact origins allowed to call auth endpoints (CSRF protection). */
const trustedOrigins = Array.from(
  new Set(
    [
      appUrl,
      process.env.NEXT_PUBLIC_APP_URL,
      process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
      process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL
        ? `https://${process.env.VERCEL_BRANCH_URL}`
        : undefined,
    ].filter((o): o is string => Boolean(o)),
  ),
);

export const auth = betterAuth({
  appName: "MBNFit",
  baseURL: appUrl,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
      rateLimit: schema.rateLimit,
    },
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
    ...(mailEnabled && {
      // Links are built here, never from the address given by the caller.
      sendResetPassword: ({ user, token }: { user: { name: string; email: string }; token: string }) =>
        sendAccountMail("reset", user, `${appUrl}/reset-password?token=${encodeURIComponent(token)}`),
    }),
    resetPasswordTokenExpiresIn: 60 * 60, // 1 hour
    revokeSessionsOnPasswordReset: true,
  },
  // Verifying is encouraged, not required: accounts created before it keep working.
  emailVerification: mailEnabled
    ? {
        sendOnSignUp: true,
        expiresIn: 60 * 60 * 24, // 1 day
        sendVerificationEmail: ({ user, token }) =>
          sendAccountMail("verify", user, `${appUrl}/api/auth/verify-email?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent("/verify-email")}`),
      }
    : undefined,
  user: {
    additionalFields: {
      // Never accepted from client input — only set by server scripts.
      platformRole: { type: "string", required: false, input: false },
      locale: { type: "string", required: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // refresh daily
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 300, max: 5 },
      "/change-password": { window: 60, max: 5 },
      "/request-password-reset": { window: 300, max: 5 },
      "/send-verification-email": { window: 300, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
  },
  plugins: [nextCookies()],
});

export type Session = typeof auth.$Infer.Session;
