/** VAT contained in an amount that already includes it. The two parts always add up to the total. */
export function splitVat(amount: number, rate: number | null) {
  const net = rate ? Math.round((amount * 100) / (100 + rate)) : amount;
  return { net, vat: amount - net };
}

export const invoiceNumber = (year: number, n: number) => `${year}-${String(n).padStart(4, "0")}`;
