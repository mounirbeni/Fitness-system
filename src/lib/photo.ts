import { AppError } from "./errors";

const MAX_PHOTO_BYTES = 400 * 1024;
export const MAX_LOGO_BYTES = 300 * 1024;

/** Decodes and validates an uploaded member photo data URL (client-side resized). */
export function decodePhoto(dataUrl: string): { data: Buffer; mime: string } {
  return decodeImage(dataUrl, MAX_PHOTO_BYTES);
}

/** Decodes a base64 image data URL, checking its size and real type (magic bytes). */
export function decodeImage(dataUrl: string, maxBytes: number): { data: Buffer; mime: string } {
  const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new AppError("photo_invalid");
  const data = Buffer.from(m[2], "base64");
  if (data.length === 0 || data.length > maxBytes) throw new AppError("photo_too_large");
  // Verify magic bytes so the declared type can't lie.
  const isJpeg = data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  const isPng = data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = data.subarray(0, 4).toString("ascii") === "RIFF" && data.subarray(8, 12).toString("ascii") === "WEBP";
  const mime = isJpeg ? "image/jpeg" : isPng ? "image/png" : isWebp ? "image/webp" : null;
  if (!mime) throw new AppError("photo_invalid");
  return { data, mime };
}
