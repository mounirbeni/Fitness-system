import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE } from "@/i18n/config";
import { getKiosk, KIOSK_COOKIE } from "@/server/kiosk";

const YEAR = 365 * 86_400;

/** Links this browser to a self check-in screen, then drops the key from the address. */
export async function GET(_req: Request, { params }: RouteContext<"/kiosk/[token]">) {
  const { token } = await params;
  const kiosk = await getKiosk(token);
  if (kiosk) {
    const jar = await cookies();
    const options = { path: "/", maxAge: YEAR, sameSite: "lax", secure: process.env.NODE_ENV === "production" } as const;
    jar.set(KIOSK_COOKIE, token, { ...options, httpOnly: true });
    if (!jar.has(LOCALE_COOKIE)) jar.set(LOCALE_COOKIE, kiosk.gym.locale, options);
  }
  redirect("/kiosk");
}
