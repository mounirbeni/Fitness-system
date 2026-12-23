/** Where a photo of the gym belongs on its public page. */
export const PHOTO_ZONES = ["hero", "general", "hall_men", "hall_women", "cardio", "chest", "back", "legs", "shoulders", "arms", "abs", "free_weights", "kickboxing"] as const;
export type PhotoZone = (typeof PHOTO_ZONES)[number];
/** Zones shown as equipment; the others illustrate the club and its halls. */
export const MACHINE_ZONES = PHOTO_ZONES.filter((z) => z !== "hero" && z !== "general" && z !== "hall_men" && z !== "hall_women");
export const MAX_GYM_PHOTOS = 40;
/** Decoded size; the browser re-encodes to fit (server actions accept 1 MB). */
export const MAX_GYM_PHOTO_BYTES = 600 * 1024;

/** Machines by zone. Picked from a list, never typed, so that their names exist in every language. */
export const MACHINES: Partial<Record<PhotoZone, readonly string[]>> = {
  cardio: ["treadmill", "bike", "spinning", "elliptical", "stairs", "rower"],
  chest: ["bench_press", "incline_press", "decline_press", "chest_press", "pec_deck", "cable_crossover"],
  back: ["lat_pulldown", "seated_row", "t_bar", "pullup_bar", "back_extension"],
  legs: ["leg_press", "leg_extension", "leg_curl", "squat_rack", "smith_machine", "hack_squat", "calf_raise", "hip_thrust", "abductor"],
  shoulders: ["shoulder_press", "lateral_raise"],
  arms: ["biceps_curl", "triceps_pushdown", "preacher_bench", "dip_station", "dip_machine"],
  abs: ["ab_crunch", "ab_bench"],
  free_weights: ["dumbbells", "barbells", "kettlebells", "plates"],
  kickboxing: ["punching_bag", "ring", "gloves", "tatami"],
};
