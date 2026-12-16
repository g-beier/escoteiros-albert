import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { SpacesManager } from "@/components/tasks/settings/catalog-managers";
import { SettingsTabs, settingsCrumbs } from "@/components/tasks/settings/settings-tabs";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";

export default async function SpacesSettingsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const spaces = await catalog.spaces(member.db, member.groupId);
  return (
    <div className="shell">
      <AppHeader current="/acoes/configuracoes/espacos" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          crumbs={settingsCrumbs("espacos")}
          tabs={<SettingsTabs current="espacos" canReview={member.tasks.canReview} />}
          description="Espaços da sede e do entorno para reservar; os marcados como “pedir” dependem de pedido a quem cede."
        />
        <SpacesManager spaces={spaces} canManage={member.tasks.canReview} />
      </PageBody>
    </div>
  );
}
