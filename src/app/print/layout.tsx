import { PrintButton } from "@/components/app/print-button";
import { GymThemeStyle } from "@/components/app/gym-theme-style";
import { getGymContext } from "@/lib/context";

export const metadata = { robots: { index: false } };

export default async function PrintLayout({ children }: LayoutProps<"/">) {
  const ctx = await getGymContext();
  return (
    <div className="min-h-svh bg-muted/40 py-10 print:bg-white print:py-0">
      <GymThemeStyle theme={ctx.gym.theme} brand={ctx.gym.brand} />
      <div className="mx-auto mb-6 flex max-w-md justify-end print:hidden">
        <PrintButton />
      </div>
      {children}
    </div>
  );
}
