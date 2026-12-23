"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2Icon } from "lucide-react";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { requestCallbackAction } from "@/server/actions/site-lead";
import { cn } from "@/lib/utils";

/** "Call me back": the request lands in the gym's prospects. */
export function CallbackForm({ slug, gym, plans, draft, btn }: { slug: string; gym: string; plans: { id: string; name: string }[]; draft: boolean; btn: string }) {
  const t = useTranslations();
  const [done, setDone] = useState(false);
  const { formProps, pending, fieldErrors } = useFormAction(requestCallbackAction, { onSuccess: () => setDone(true) });
  if (done) {
    return (
      <div role="status" className="grid min-h-64 place-content-center justify-items-center gap-3 text-center">
        <CheckCircle2Icon className="pop-in size-14 text-primary" />
        <p className="text-xl font-semibold">{t("site.public.pro.joinDoneTitle")}</p>
        <p className="text-muted-foreground">{t("site.public.pro.joinDone", { gym })}</p>
      </div>
    );
  }
  return (
    <form {...formProps} className="grid gap-4">
      <input type="hidden" name="slug" value={slug} />
      <div aria-hidden className="absolute -start-[9999px]">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <Field label={t("site.public.pro.joinName")} name="name" required maxLength={80} autoComplete="name" className="[&_input]:h-11" error={fieldErrors.name} />
      <Field label={t("site.public.pro.joinPhone")} name="phone" type="tel" dir="ltr" required maxLength={30} autoComplete="tel" placeholder="06 12 34 56 78" className="[&_input]:h-11" error={fieldErrors.phone} />
      {plans.length ? (
        <Field label={t("site.public.pro.joinPlan")} name="planId" error={fieldErrors.planId}>
          <NativeSelect id="f-planId" name="planId" defaultValue="" className="h-11">
            <option value="">{t("site.public.pro.joinAny")}</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
      ) : null}
      <SubmitButton pending={pending} disabled={draft} className={cn("h-12 text-base", btn)}>
        {t("site.public.pro.joinSend")}
      </SubmitButton>
      <p className="text-xs text-muted-foreground">{t(draft ? "site.public.pro.joinDraft" : "site.public.pro.joinPrivacy")}</p>
    </form>
  );
}
