import "server-only";
import { after } from "next/server";
import { getLocale, getTranslations } from "next-intl/server";
import { dirOf } from "@/i18n/config";
import { BRAND } from "./brand";
import { isAppError } from "./errors";
import { reportError } from "./error-report";
import { hitRateLimit } from "./rate-limit";

/**
 * Account emails, sent over SMTP. Defaults to Gmail with an app password
 * (SMTP_USER + SMTP_PASSWORD). Without them every email feature stays hidden.
 */
const user = process.env.SMTP_USER?.trim();
// Google shows app passwords in groups of four: the spaces are not part of it.
const pass = process.env.SMTP_PASSWORD?.replace(/\s+/g, "");
const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
const port = Number(process.env.SMTP_PORT) || 465;

export const mailEnabled = Boolean(user && pass);

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Anyone can sign up with someone else's address: a "name" must not carry a message or a link to them. */
export const greetingName = (name: string) => (/^[\p{L}\p{M}' -]{1,40}$/u.test(name.trim()) ? name.trim() : "");

type Content = { subject: string; title: string; hello: string; lines: string[]; steps?: string[]; button: string; url: string; note: string; /** Shown at the top instead of the platform name. */ brand?: string };

export function renderMail(c: Content, locale: string) {
  const dir = dirOf(locale);
  const align = dir === "rtl" ? "right" : "left";
  const p = (s: string, style = "") => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#404040;${style}">${escapeHtml(s)}</p>`;
  const html = `<!doctype html><html lang="${locale}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(c.subject)}</title></head>
<body style="margin:0;padding:0;background:#f5f5f5"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" dir="${dir}"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;font-family:Arial,Helvetica,sans-serif;text-align:${align}">
<tr><td style="background:#0a0a0a;border-radius:12px 12px 0 0;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold">${escapeHtml(c.brand ?? BRAND.name)}</td></tr>
<tr><td style="padding:28px"><h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0a0a0a">${escapeHtml(c.title)}</h1>
${p(c.hello)}${c.lines.map((l) => p(l)).join("")}${c.steps ? `<ol style="margin:0 0 16px;padding-inline-start:22px;font-size:15px;line-height:1.8;color:#404040">${c.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ol>` : ""}
<p style="margin:24px 0"><a href="${escapeHtml(c.url)}" style="display:inline-block;background:#dc2626;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;padding:12px 24px;border-radius:8px">${escapeHtml(c.button)}</a></p>
<p dir="ltr" style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#737373;word-break:break-all;text-align:${align}">${escapeHtml(c.url)}</p>
${p(c.note, "margin:0;font-size:13px;color:#737373")}</td></tr></table></td></tr></table></body></html>`;
  const text = [c.title, c.hello, ...c.lines, ...(c.steps ?? []).map((s, i) => `${i + 1}. ${s}`), `${c.button}: ${c.url}`, c.note].join("\n\n");
  return { subject: c.subject, html, text };
}

type Mail = { subject: string; html: string; text: string; /** Sent on behalf of a gym: its name, and where answers go. */ from?: string; replyTo?: string };

/** One connection for several emails. Call `close` when done. */
export async function openMailer() {
  const { createTransport } = await import("nodemailer");
  const transport = createTransport({ pool: true, maxConnections: 3, host, port, secure: port === 465, requireTLS: !["localhost", "127.0.0.1"].includes(host), auth: { user: user!, pass: pass! }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
  return {
    send: ({ from, ...mail }: Mail, to: string) => transport.sendMail({ from: { name: from ?? BRAND.name, address: user! }, to, ...mail }),
    close: () => transport.close(),
  };
}

async function deliver(to: string, mail: Mail) {
  const mailer = await openMailer();
  try {
    await mailer.send(mail, to);
  } finally {
    mailer.close();
  }
}

type Kind = "verify" | "reset" | "welcome";

/**
 * Writes the email in the visitor's language and sends it once the response is out,
 * so its duration never tells whether an account exists. Failures land in the error reports.
 */
export async function sendAccountMail(kind: Kind, to: { name: string; email: string }, url: string) {
  if (!mailEnabled) return;
  try {
    // Counted here because Better Auth's own endpoints end up here too: nobody can flood an inbox.
    await hitRateLimit(`mail-${kind}`, to.email.toLowerCase(), { max: 3, windowSec: 900 });
  } catch (e) {
    if (!isAppError(e)) await reportError(e, { source: "action", context: { mail: kind } });
    return;
  }
  const [t, locale] = await Promise.all([getTranslations(), getLocale()]);
  const name = greetingName(to.name);
  const mail = renderMail(
    {
      subject: t(`emails.${kind}.subject`),
      title: t(`emails.${kind}.title`),
      hello: name ? t("emails.hello", { name }) : t("emails.helloPlain"),
      lines: [t(`emails.${kind}.text`)],
      steps: kind === "welcome" ? [t("emails.welcome.step1"), t("emails.welcome.step2"), t("emails.welcome.step3")] : undefined,
      button: t(`emails.${kind}.button`),
      url,
      note: t(`emails.${kind}.note`),
    },
    locale,
  );
  after(() => deliver(to.email, mail).catch((e) => reportError(e, { source: "action", context: { mail: kind } })));
}
