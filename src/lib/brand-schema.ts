/** Validation of the custom brand colours. Apart from gym-colors so the browser never downloads zod. */
import { z } from "zod";
import { HEX_RE } from "./color";
import type { Brand } from "./gym-colors";

const hex = z
  .string()
  .trim()
  .toLowerCase()
  .regex(HEX_RE, "v:invalid");

export const brandSchema = z.object({
  primary: hex,
  secondary: hex.nullable().default(null),
  base: hex.nullable().default(null),
});

export function parseBrand(v: unknown): Brand | null {
  const r = brandSchema.safeParse(v);
  return r.success ? r.data : null;
}
