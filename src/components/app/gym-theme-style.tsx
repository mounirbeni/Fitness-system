import { themeCss, type GymThemeId } from "@/lib/themes";
import { parseBrand } from "@/lib/brand-schema";
import { brandCss } from "@/lib/gym-colors";

/** CSS for a gym: its custom colours when it chose some, else its preset theme. */
export function gymColorsCss(theme: GymThemeId, brand: unknown): string {
  const b = parseBrand(brand);
  return b ? brandCss(b) : themeCss(theme);
}

/**
 * Applies the gym's colours to the whole document (portals and dialogs included).
 * The CSS is generated from validated input only (preset allow-list or checked hex values).
 */
export function GymThemeStyle({ theme, brand }: { theme: GymThemeId; brand?: unknown }) {
  return <style id="gym-theme" dangerouslySetInnerHTML={{ __html: gymColorsCss(theme, brand) }} />;
}
