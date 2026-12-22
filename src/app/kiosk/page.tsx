import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { GymThemeStyle } from "@/components/app/gym-theme-style";
import { KioskScreen } from "@/components/checkin/kiosk-screen";
import { getKiosk } from "@/server/kiosk";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t("kiosk.title"), robots: { index: false } };
}

/** Self check-in screen: a tablet left at the entrance, with nobody signed in on it. */
export default async function KioskPage() {
  const t = await getTranslations();
  const kiosk = await getKiosk();
  if (!kiosk) {
    return (
      <main className="grid min-h-svh place-items-center p-6 text-center">
        <div className="max-w-sm space-y-2">
          <h1 className="text-xl font-semibold">{t("kiosk.notLinked")}</h1>
          <p className="text-sm text-muted-foreground">{t("kiosk.notLinkedHint")}</p>
        </div>
      </main>
    );
  }
  return (
    <>
      <GymThemeStyle theme={kiosk.gym.theme} brand={kiosk.gym.brand} />
      <KioskScreen gymName={kiosk.gym.name} />
    </>
  );
}
