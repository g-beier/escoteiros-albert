import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { AreasManager, GroupRowColorSettings } from "@/components/tasks/settings/catalog-managers";
import { SettingsTabs, settingsCrumbs } from "@/components/tasks/settings/settings-tabs";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";

export default async function AreasSettingsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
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
          tabs={<SettingsTabs current="areas" canReview={member.tasks.canReview} />}
        />
        <GroupRowColorSettings color={groupRowColor} canManage={member.tasks.canReview} />
        <AreasManager areas={areas} adults={adults} sections={sections} canManage={member.tasks.canReview} />
      </PageBody>
    </div>
  );
}
