import { themeCss, type GymThemeId } from "@/lib/themes";

/**
 * Applies the gym's colour theme to the whole document (portals and dialogs included).
 * The CSS comes only from the fixed allow-list in src/lib/themes.ts.
 */
export function GymThemeStyle({ theme }: { theme: GymThemeId }) {
  return <style id="gym-theme" dangerouslySetInnerHTML={{ __html: themeCss(theme) }} />;
}
