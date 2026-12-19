/**
 * Small colour toolkit (sRGB hex <-> OKLCH, WCAG contrast). Pure functions,
 * used to turn a gym's chosen brand colours into readable UI tokens.
 */

export type Oklch = { l: number; c: number; h: number };

export const HEX_RE = /^#[0-9a-f]{6}$/;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex([r, g, b]: [number, number, number]): string {
  return "#" + [r, g, b].map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join("");
}

export function rgbToOklch([r, g, b]: [number, number, number]): Oklch {
  const [lr, lg, lb] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.sqrt(A * A + B * B);
  const h = c < 1e-4 ? 0 : ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  return { l: L, c, h };
}

/** OKLCH -> linear-free sRGB (may be out of gamut: values outside 0..1). */
function oklchToRgbRaw({ l: L, c, h }: Oklch): [number, number, number] {
  const A = c * Math.cos((h * Math.PI) / 180);
  const B = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const inGamut = (rgb: [number, number, number]) => rgb.every((v) => v >= -0.001 && v <= 1.001);

/** Brings a colour into sRGB by lowering chroma (keeps lightness and hue). */
export function toGamut(o: Oklch): Oklch {
  const x = { l: clamp(o.l, 0, 1), c: Math.max(0, o.c), h: o.h };
  if (inGamut(oklchToRgbRaw(x))) return x;
  let lo = 0;
  let hi = x.c;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToRgbRaw({ ...x, c: mid }))) lo = mid;
    else hi = mid;
  }
  return { ...x, c: lo };
}

export function oklchToRgb(o: Oklch): [number, number, number] {
  return oklchToRgbRaw(toGamut(o)).map((v) => clamp(v, 0, 1)) as [number, number, number];
}

export const hexToOklch = (hex: string) => rgbToOklch(hexToRgb(hex));
export const oklchToHex = (o: Oklch) => rgbToHex(oklchToRgb(o));

/** CSS string for a colour (always in gamut, fixed precision: safe to inline in a <style>). */
export function css(o: Oklch, alpha?: number): string {
  const g = toGamut(o);
  const a = alpha === undefined ? "" : ` / ${Math.round(clamp(alpha, 0, 1) * 100)}%`;
  return `oklch(${g.l.toFixed(3)} ${g.c.toFixed(3)} ${g.h.toFixed(1)}${a})`;
}

export function luminance(o: Oklch): number {
  const [r, g, b] = oklchToRgb(o).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio (1..21). */
export function contrast(a: Oklch, b: Oklch): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

export const WHITE: Oklch = { l: 1, c: 0, h: 0 };
export const BLACK: Oklch = { l: 0, c: 0, h: 0 };

/**
 * Moves lightness (darker or lighter, whichever direction is asked) until the colour
 * reaches `ratio` against `bg`. Hue is kept; chroma is reduced only by the gamut.
 */
export function withContrast(o: Oklch, bg: Oklch, ratio: number, dir: "darker" | "lighter"): Oklch {
  let x = toGamut(o);
  for (let i = 0; i < 60 && contrast(x, bg) < ratio; i++) {
    x = toGamut({ ...x, l: clamp(x.l + (dir === "darker" ? -0.015 : 0.015), 0, 1) });
    if (x.l <= 0 || x.l >= 1) break;
  }
  return x;
}

/** White or near-black text, whichever reads better on `bg`. */
export function readableOn(bg: Oklch, hue = bg.h): Oklch {
  const light: Oklch = { l: 0.985, c: 0.008, h: hue };
  const dark: Oklch = { l: 0.18, c: 0.02, h: hue };
  return contrast(light, bg) >= contrast(dark, bg) ? light : dark;
}
