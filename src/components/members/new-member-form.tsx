"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton, useFormAction } from "@/components/forms/form";
import { createClientAction } from "@/server/actions/clients";
import { MemberFields, type MemberDefaults } from "./member-fields";
import { PhotoPicker } from "./photo-picker";
import { SaleFields, type PlanOption } from "./sale-fields";

export function NewMemberForm({
  plans,
  today,
  canSell,
  canDiscount,
  lead,
}: {
  plans: PlanOption[];
  today: string;
  canSell: boolean;
  canDiscount: boolean;
  /** Prospect being registered: fills the form in. */
  lead?: { id: string; planId: string | null; defaults: MemberDefaults };
}) {
  const t = useTranslations();
  const router = useRouter();
  const { formProps, pending, fieldErrors } = useFormAction(createClientAction, {
    successMessage: t("members.created"),
    onSuccess: (d) => d && router.push(`/members/${d.id}`),
  });
  return (
    <form {...formProps} className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <Card>
        <CardHeader>
          <CardTitle>{t("members.identity")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6">
          <PhotoPicker />
          {lead ? <input type="hidden" name="leadId" value={lead.id} /> : null}
          <MemberFields errors={fieldErrors} defaults={lead?.defaults} />
        </CardContent>
      </Card>
      <div className="space-y-4">
        {canSell && plans.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>{t("sale.title")}</CardTitle>
              <CardDescription>{t("sale.optionalHint")}</CardDescription>
            </CardHeader>
            <CardContent>
              <SaleFields plans={plans} errors={fieldErrors} defaultStart={today} canDiscount={canDiscount} optional defaultPlanId={lead?.planId ?? undefined} />
            </CardContent>
          </Card>
        ) : null}
        <SubmitButton pending={pending} className="w-full">
          {t("members.save")}
        </SubmitButton>
      </div>
    </form>
  );
}
