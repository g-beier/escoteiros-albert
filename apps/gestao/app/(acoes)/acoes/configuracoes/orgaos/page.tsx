import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { OrganizersManager } from "@/components/tasks/settings/catalog-managers";
import { SettingsTabs, settingsCrumbs } from "@/components/tasks/settings/settings-tabs";
import { pageSession } from "@/lib/server/session";
import { permittedSettings } from "@/lib/tasks/access";
import * as catalog from "@/lib/server/tasks/catalog";

export const metadata = { title: "Configurações: órgãos" };

export default async function OrganizersSettingsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!permittedSettings(member).includes("orgaos")) redirect("/acoes/configuracoes");
  const organizers = await catalog.organizers(member.db, member.groupId);
  return (
    <div className="shell">
      <AppHeader current="/acoes/configuracoes/orgaos" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          crumbs={settingsCrumbs("orgaos")}
          tabs={<SettingsTabs current="orgaos" member={member} />}
          description="Quem promove os eventos: o grupo e os órgãos de fora. Cada órgão ocupa uma linha no Calendário, na ordem definida aqui (arraste pela alça)."
        />
        <OrganizersManager organizers={organizers} canManage />
      </PageBody>
    </div>
  );
}
