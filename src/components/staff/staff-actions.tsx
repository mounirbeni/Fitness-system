"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CopyIcon, MessageCircleIcon, UserPlusIcon, XIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Field, NativeSelect, SubmitButton, useFormAction } from "@/components/forms/form";
import { useCall } from "@/components/forms/use-call";
import { inviteStaffAction, revokeInvitationAction, updateStaffAction } from "@/server/actions/staff";
import type { StaffRole } from "@/db/schema/app";

export function InviteDialog({ roles, gymName }: { roles: StaffRole[]; gymName: string }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const { formProps, pending, fieldErrors } = useFormAction(inviteStaffAction, { onSuccess: (d) => d && setLink(d.link) });
  const wa = link ? `https://wa.me/?text=${encodeURIComponent(t("staff.inviteMessage", { gym: gymName, link }))}` : null;
  return (
    <>
      <Button
        className="h-9"
        onClick={() => {
          setLink(null);
          setOpen(true);
        }}
      >
        <UserPlusIcon />
        {t("staff.invite")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("staff.invite")}</DialogTitle>
            <DialogDescription>{link ? t("staff.linkReady") : t("staff.inviteDesc")}</DialogDescription>
          </DialogHeader>
          {link ? (
            <div className="grid gap-3">
              <div className="flex gap-2">
                <Input readOnly value={link} className="h-9 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
                <Button
                  variant="outline"
                  size="icon"
                  className="size-9"
                  aria-label={t("common.copy")}
                  onClick={() => navigator.clipboard.writeText(link).then(() => toast.success(t("common.copied")))}
                >
                  <CopyIcon />
                </Button>
              </div>
              {wa ? (
                <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", className: "h-9" })}>
                  <MessageCircleIcon className="text-emerald-600" />
                  {t("staff.shareWhatsapp")}
                </a>
              ) : null}
              <p className="text-xs text-muted-foreground">{t("staff.linkNote")}</p>
            </div>
          ) : (
            <form {...formProps} className="grid gap-4">
              <Field label={t("common.email")} name="email" type="email" required error={fieldErrors.email} />
              <Field label={t("staff.role")} name="role" error={fieldErrors.role}>
                <NativeSelect id="f-role" name="role" defaultValue={roles.includes("receptionist") ? "receptionist" : roles[0]}>
                  {roles.map((r) => (
                    <option key={r} value={r}>
                      {t(`roles.${r}`)} — {t(`roleDesc.${r}`)}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <DialogFooter>
                <SubmitButton pending={pending}>{t("staff.createLink")}</SubmitButton>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function StaffRoleSelect({ id, role, roles }: { id: string; role: StaffRole; roles: StaffRole[] }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <NativeSelect
      className="h-8 w-40"
      defaultValue={role}
      disabled={pending}
      onChange={(e) => call(() => updateStaffAction({ id, role: e.target.value as StaffRole }), { success: t("common.saved") })}
    >
      {roles.map((r) => (
        <option key={r} value={r}>
          {t(`roles.${r}`)}
        </option>
      ))}
    </NativeSelect>
  );
}

export function StaffActiveSwitch({ id, active }: { id: string; active: boolean }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <Switch
      checked={active}
      disabled={pending}
      aria-label={t("staff.access")}
      onCheckedChange={(v) => call(() => updateStaffAction({ id, active: v }), { success: v ? t("staff.reactivated") : t("staff.deactivated") })}
    />
  );
}

export function RevokeInviteButton({ id }: { id: string }) {
  const t = useTranslations();
  const { call, pending } = useCall();
  return (
    <Button variant="ghost" size="icon-sm" disabled={pending} aria-label={t("staff.revoke")} title={t("staff.revoke")} onClick={() => call(() => revokeInvitationAction({ id }), { success: t("staff.revoked") })}>
      <XIcon />
    </Button>
  );
}
