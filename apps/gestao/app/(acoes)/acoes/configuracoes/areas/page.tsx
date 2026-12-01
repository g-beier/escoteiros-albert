import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { AreasManager } from "@/components/tasks/settings/catalog-managers";
import { SettingsTabs, settingsCrumbs } from "@/components/tasks/settings/settings-tabs";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";

export default async function AreasSettingsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const [areas, adults, sections] = await Promise.all([
    catalog.areas(member.db, member.groupId),
    catalog.adults(member.db, member.groupId),
    catalog.sections(member.db, member.groupId),
  ]);
  return (
    <div className="shell">
      <AppHeader current="/acoes/configuracoes/areas" member={member} />
      <PageBody>
        <PageHeader title="Configurações" crumbs={settingsCrumbs("areas")} tabs={<SettingsTabs current="areas" />} />
        <AreasManager areas={areas} adults={adults} sections={sections} canManage={member.tasks.canReview} />
      </PageBody>
    </div>
  );
}
