/** Cart of the shop till: product id → quantity. */
export type Cart = Record<string, number>;
type Item = { id: string; price: number; stock: number | null; active: boolean };

/** Adds or removes units, never below zero nor above the stock. */
export function changeQty(cart: Cart, p: Item, by: number): Cart {
  const qty = Math.min((cart[p.id] ?? 0) + by, p.stock ?? 999, 999);
  const rest = { ...cart };
  delete rest[p.id];
  return qty > 0 ? { ...rest, [p.id]: qty } : rest;
}

/** Total in centimes. Products withdrawn meanwhile don't count: they can't be sold. */
export function cartTotal(cart: Cart, products: readonly Item[]): number {
  return products.reduce((a, p) => a + (p.active ? p.price * (cart[p.id] ?? 0) : 0), 0);
}
