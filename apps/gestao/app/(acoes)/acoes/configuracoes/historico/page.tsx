import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/tasks/app-header";
import { SettingsTabs, settingsCrumbs } from "@/components/tasks/settings/settings-tabs";
import { ModuleAudit } from "@/components/shell/module-audit";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { pageSession } from "@/lib/server/session";
import { permittedSettings } from "@/lib/tasks/access";

export const metadata = { title: "Configurações: histórico" };

/** Histórico de alterações das Ações. */
export default async function TasksAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!permittedSettings(member).includes("historico")) redirect("/acoes/configuracoes");
  const path = "/acoes/configuracoes/historico";

  return (
    <div className="shell">
      <AppHeader current={path} member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="historico" member={member} />}
          crumbs={settingsCrumbs("historico")}
          description="Quem mudou o quê nas Ações: ações, eventos, marcas de acompanhamento, plano do ano e cadastros. Os registros mais recentes primeiro. Filtre por tipo de registro, por quem fez ou por período."
        />
        <ModuleAudit member={member} module="acoes" path={path} searchParams={await searchParams} />
      </PageBody>
    </div>
  );
}
