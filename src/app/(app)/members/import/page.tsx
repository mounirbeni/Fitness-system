import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/app/page-header";
import { ImportMembers } from "@/components/members/import-members";
import { requirePagePermission } from "@/lib/context";

export async function generateMetadata() {
  const t = await getTranslations();
  return { title: t("import.title") };
}

export default async function ImportMembersPage() {
  await requirePagePermission("clients.import");
  const t = await getTranslations();
  return (
    <div className="max-w-5xl">
      <PageHeader title={t("import.title")} description={t("import.subtitle")} />
      <ImportMembers />
    </div>
  );
}
