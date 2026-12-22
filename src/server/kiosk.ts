import "server-only";
import { cookies } from "next/headers";
import { findDevice, type ConnectedDevice } from "@/server/devices";

/** Holds the screen's key, so that it never shows in the address bar of a tablet anyone can touch. */
export const KIOSK_COOKIE = "kiosk";

/** The self check-in screen this browser is linked to, if any. */
export async function getKiosk(token?: string): Promise<ConnectedDevice | null> {
  const key = token ?? (await cookies()).get(KIOSK_COOKIE)?.value;
  if (!key || key.length < 20 || key.length > 100) return null;
  const found = await findDevice({ token: key });
  return found?.device.kind === "kiosk" ? found : null;
}
