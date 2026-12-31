import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { IndicatorsManager } from "@/components/tasks/group-plan/indicators-manager";
import { SettingsTabs, settingsCrumbs } from "@/components/tasks/settings/settings-tabs";
import { pageSession } from "@/lib/server/session";
import * as groupPlan from "@/lib/server/tasks/group-plan";
import { permittedSettings } from "@/lib/tasks/access";

export const metadata = { title: "Configurações: indicadores" };

export default async function IndicatorsSettingsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!permittedSettings(member).includes("indicadores")) redirect("/acoes/configuracoes");
  const indicators = await groupPlan.indicators(member.db, member.groupId);
  return (
    <div className="shell">
      <AppHeader current="/acoes/configuracoes/indicadores" member={member} />
      <PageBody>
        <PageHeader
          title="Configurações"
          crumbs={settingsCrumbs("indicadores")}
          tabs={<SettingsTabs current="indicadores" member={member} />}
          description="Os indicadores do Façamos um Plano de Grupo e os próprios do grupo. Cada plano guarda o texto que o indicador tinha na época."
        />
        <IndicatorsManager indicators={indicators} />
      </PageBody>
    </div>
  );
}
