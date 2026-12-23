/** Where a photo of the gym belongs on its public page. */
export const PHOTO_ZONES = ["hero", "general", "hall_men", "hall_women", "cardio", "chest", "back", "legs", "shoulders", "arms", "abs", "free_weights", "kickboxing"] as const;
export type PhotoZone = (typeof PHOTO_ZONES)[number];
/** Zones shown as equipment; the others illustrate the club and its halls. */
export const MACHINE_ZONES = PHOTO_ZONES.filter((z) => z !== "hero" && z !== "general" && z !== "hall_men" && z !== "hall_women");
export const MAX_GYM_PHOTOS = 40;
/** Decoded size; the browser re-encodes to fit (server actions accept 1 MB). */
export const MAX_GYM_PHOTO_BYTES = 600 * 1024;
