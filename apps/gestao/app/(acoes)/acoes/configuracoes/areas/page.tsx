import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { AreasManager, GroupRowColorSettings } from "@/components/tasks/settings/catalog-managers";
import { SettingsTabs, settingsCrumbs } from "@/components/tasks/settings/settings-tabs";
import { pageSession } from "@/lib/server/session";
import { permittedSettings } from "@/lib/tasks/access";
import * as catalog from "@/lib/server/tasks/catalog";

export const metadata = { title: "Configurações: áreas" };

export default async function AreasSettingsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!permittedSettings(member).includes("areas")) redirect("/acoes/configuracoes");
  const [areas, adults, sections, groupRowColor] = await Promise.all([
    catalog.areas(member.db, member.groupId),
    catalog.adults(member.db, member.groupId),
    catalog.sections(member.db, member.groupId),
    catalog.groupRowColor(member.db, member.groupId),
  ]);
  return (
    <div className="shell">
      <AppHeader current="/acoes/configuracoes/areas" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          crumbs={settingsCrumbs("areas")}
          tabs={<SettingsTabs current="areas" member={member} />}
        />
        <GroupRowColorSettings color={groupRowColor} canManage />
        <AreasManager areas={areas} adults={adults} sections={sections} canManage />
      </PageBody>
    </div>
  );
}
