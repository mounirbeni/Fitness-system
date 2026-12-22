"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { MinusIcon, PencilIcon, PlusIcon, Undo2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { PAYMENT_METHODS, type PaymentMethod } from "@/db/schema/app";
import { formatDh } from "@/lib/money";
import { cartTotal, changeQty, type Cart } from "@/lib/shop";
import { cn } from "@/lib/utils";
import { saveProductAction, sellProductsAction, voidSaleAction } from "@/server/actions/shop";
import type { ProductRow } from "@/server/queries/shop";

export function ProductDialog({ product }: { product?: ProductRow }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(saveProductAction, {
    successMessage: t("shop.saved"),
    onSuccess: () => setOpen(false),
  });
  return (
    <>
      {product ? (
        <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={`${t("shop.editProduct")} — ${product.name}`}>
          <PencilIcon />
        </Button>
      ) : (
        <Button className="h-9" onClick={() => setOpen(true)}>
          <PlusIcon />
          {t("shop.newProduct")}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{product ? t("shop.editProduct") : t("shop.newProduct")}</DialogTitle>
            <DialogDescription>{t("shop.productDesc")}</DialogDescription>
          </DialogHeader>
          <form {...formProps} className="grid gap-4">
            {product ? <input type="hidden" name="id" value={product.id} /> : null}
            <Field label={t("shop.name")} name="name" required maxLength={80} defaultValue={product?.name} error={fieldErrors.name} />
            <div className="grid grid-cols-2 items-start gap-3">
              <Field label={t("shop.price")} name="price" inputMode="decimal" required defaultValue={product ? String(product.price / 100) : ""} error={fieldErrors.price} />
              <Field label={t("shop.stock")} name="stock" type="number" min={0} defaultValue={product?.stock ?? ""} hint={t("shop.stockHint")} error={fieldErrors.stock} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={product?.active ?? true} className="size-4 accent-primary" />
              {t("shop.active")}
            </label>
            <DialogFooter>
              <SubmitButton pending={pending}>{t("common.save")}</SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function Till({ products, canManage, canSell }: { products: ProductRow[]; canManage: boolean; canSell: boolean }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [cart, setCart] = useState<Cart>({});
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const lines = products.filter((p) => cart[p.id] && p.active);
  const total = cartTotal(cart, products);
  const change = (p: ProductRow, by: number) => setCart((c) => changeQty(c, p, by));

  function sell() {
    const items = lines.map((p) => ({ productId: p.id, qty: cart[p.id] }));
    call(() => sellProductsAction({ method, items, total }), {
      onSuccess: (d) => {
        setCart({});
        if (d) toast.success(t("shop.sold", { n: d.receiptNumber }));
      },
    });
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      {products.length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center text-sm text-muted-foreground">{t("shop.empty")}</CardContent>
        </Card>
      ) : (
        <ul className="grid h-fit grid-cols-2 gap-3 sm:grid-cols-3">
          {products.map((p) => {
            const none = p.stock !== null && p.stock - (cart[p.id] ?? 0) <= 0;
            return (
              <li key={p.id} className={cn("relative rounded-xl border bg-card shadow-sm", !p.active && "opacity-60")}>
                <button
                  type="button"
                  disabled={!canSell || !p.active || none || pending}
                  onClick={() => change(p, 1)}
                  aria-label={t("shop.more", { name: p.name })}
                  className="flex size-full min-h-28 flex-col justify-between gap-2 rounded-xl p-3 text-start enabled:hover:bg-muted/60 disabled:cursor-not-allowed"
                >
                  <span className={cn("text-sm font-medium break-words", canManage && "pe-7")}>{p.name}</span>
                  <span>
                    <span className="block text-lg font-semibold tabular">{formatDh(p.price)}</span>
                    <span className={cn("block text-xs text-muted-foreground", p.active && p.stock === 0 && "font-medium text-red-700")}>
                      {!p.active ? t("shop.hidden") : p.stock !== null ? t("shop.stockLeft", { n: p.stock }) : " "}
                    </span>
                  </span>
                </button>
                {canManage ? (
                  <div className="absolute end-1.5 top-1.5">
                    <ProductDialog product={p} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {canSell ? (
        <Card className="h-fit lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle>{t("shop.cart")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {lines.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">{t("shop.cartEmpty")}</p>
            ) : (
              <ul className="divide-y">
                {lines.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium break-words">{p.name}</span>
                      <span className="text-xs text-muted-foreground tabular">{formatDh(p.price * cart[p.id])}</span>
                    </span>
                    <Button variant="outline" size="icon" className="size-9" onClick={() => change(p, -1)} aria-label={t("shop.less", { name: p.name })}>
                      <MinusIcon />
                    </Button>
                    <span className="w-7 text-center font-semibold tabular">{cart[p.id]}</span>
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-9"
                      disabled={p.stock !== null && cart[p.id] >= p.stock}
                      onClick={() => change(p, 1)}
                      aria-label={t("shop.more", { name: p.name })}
                    >
                      <PlusIcon />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <div className="grid gap-1.5">
              <Label htmlFor="shop-method">{t("sale.method")}</Label>
              <NativeSelect id="shop-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`methods.${m}`)}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <Button className="h-11 w-full text-base" disabled={lines.length === 0 || pending} onClick={sell}>
              {t("shop.sell", { amount: formatDh(total) })}
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

export function VoidSaleButton({ id, receiptNumber, amount }: { id: string; receiptNumber: number; amount: number }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  return (
    <>
      <Button variant="ghost" size="icon-sm" onClick={() => setOpen(true)} aria-label={t("payments.void")} title={t("payments.void")}>
        <Undo2Icon />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("shop.voidTitle", { n: receiptNumber })}</DialogTitle>
            <DialogDescription>{t("shop.voidDesc", { amount: formatDh(amount) })}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor={`void-${id}`}>{t("common.reason")}</Label>
            <Textarea id={`void-${id}`} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} rows={2} />
          </div>
          <DialogFooter>
            <Button
              variant="destructive"
              disabled={pending || reason.trim().length < 3}
              onClick={() => call(() => voidSaleAction({ id, reason }), { success: t("shop.voided"), onSuccess: () => setOpen(false) })}
            >
              {t("payments.void")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
