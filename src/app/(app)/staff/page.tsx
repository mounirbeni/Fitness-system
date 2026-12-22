import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InviteDialog, RevokeInviteButton, StaffActiveSwitch, StaffRoleSelect } from "@/components/staff/staff-actions";
import { requirePagePermission } from "@/lib/context";
import { assignableRoles } from "@/lib/permissions";
import { formatDh } from "@/lib/money";
import { cn } from "@/lib/utils";
import { listStaff } from "@/server/queries";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("nav.staff") };
}

export default async function StaffPage() {
  const ctx = await requirePagePermission("staff.read");
  const t = await getTranslations();
  const f = await getFormatter();
  const { members, invitations } = await listStaff(ctx);
  const roles = assignableRoles(ctx.role);
  const canManage = ctx.can("staff.manage") && ctx.writable;

  return (
    <div className="space-y-6">
      <PageHeader title={t("nav.staff")} description={t("staff.subtitle")} actions={canManage ? <InviteDialog roles={roles} gymName={ctx.gym.name} /> : null} />

      <Card className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-start text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">{t("staff.person")}</th>
                <th className="px-4 py-2.5 font-medium">{t("staff.role")}</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">{t("staff.collectedMonth")}</th>
                <th className="hidden px-4 py-2.5 font-medium md:table-cell">{t("staff.lastSeen")}</th>
                <th className="px-4 py-2.5 font-medium">{t("staff.access")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {members.map((m) => {
                const editable = canManage && m.userId !== ctx.user.id && m.role !== "owner" && roles.includes(m.role);
                return (
                  <tr key={m.id} className={cn(!m.active && "opacity-60")}>
                    <td className="px-4 py-3">
                      <p className="font-medium">
                        {m.name}
                        {m.userId === ctx.user.id ? <span className="ms-1.5 text-xs text-muted-foreground">({t("staff.you")})</span> : null}
                      </p>
                      <p className="text-xs text-muted-foreground">{m.email}</p>
                    </td>
                    <td className="px-4 py-3">{editable ? <StaffRoleSelect id={m.id} role={m.role} roles={roles} /> : t(`roles.${m.role}`)}</td>
                    <td className="hidden px-4 py-3 tabular md:table-cell">{formatDh(m.monthCollected)}</td>
                    <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{m.lastSeen ? f.relativeTime(new Date(m.lastSeen)) : "—"}</td>
                    <td className="px-4 py-3">{editable ? <StaffActiveSwitch id={m.id} active={m.active} /> : <span className="text-xs text-muted-foreground">{m.active ? t("staff.enabled") : t("staff.disabled")}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {invitations.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("staff.pending")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {invitations.map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="flex-1">
                    <span className="font-medium">{i.email}</span>
                    <span className="ms-2 text-xs text-muted-foreground">{t(`roles.${i.role}`)}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">{t("staff.expires", { when: f.relativeTime(i.expiresAt) })}</span>
                  {canManage ? <RevokeInviteButton id={i.id} /> : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("staff.rolesTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(["owner", "manager", "receptionist", "coach"] as const).map((r) => (
            <div key={r} className="rounded-lg border p-3">
              <p className="font-medium">{t(`roles.${r}`)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t(`roleDesc.${r}`)}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
