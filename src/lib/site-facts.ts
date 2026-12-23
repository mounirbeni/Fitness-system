/** Figures and claims only the owner knows, shown large on the page (premium gyms). */
import { z } from "zod";

const n = (min: number, max: number) => z.number().int().min(min).max(max).nullable().catch(null);
const factsSchema = z.object({
  /** Number of machines, floor area in m², opening year. */
  machines: n(1, 2000),
  area: n(10, 100_000),
  since: n(1950, 2100),
  /** The yearly price is kept for this many people. null = no limit announced. */
  yearSpots: n(1, 10_000),
  /** The owner states that most gyms of the city do not have this equipment. */
  rare: z.boolean().catch(false),
});
export type SiteFacts = z.infer<typeof factsSchema>;

export const parseFacts = (v: unknown): SiteFacts => factsSchema.parse(v && typeof v === "object" ? v : {});
