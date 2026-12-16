/**
 * Platform price shown to owners, in whole dirhams (PLATFORM_PRICE_MAD).
 * What PayPal actually charges is the plan's EUR amount (PAYPAL_PLAN_ID).
 */
export function platformPriceMad() {
  const n = Number(process.env.PLATFORM_PRICE_MAD);
  return Number.isInteger(n) && n > 0 && n < 100_000 ? n : null;
}
