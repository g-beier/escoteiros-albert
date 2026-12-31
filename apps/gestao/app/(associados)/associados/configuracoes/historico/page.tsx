import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/associates/app-header";
import { SettingsTabs, settingsCrumbs } from "@/components/associates/settings-tabs";
import { ModuleAudit } from "@/components/shell/module-audit";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { canReadAssociatesHistory } from "@/lib/associates/access";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Configurações: histórico" };

/** Histórico de alterações do Associados (067). */
export default async function AssociatesAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!canReadAssociatesHistory(member)) notFound();
  const path = "/associados/configuracoes/historico";

  return (
    <div className="shell">
      <AppHeader current={path} member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="historico" member={member} />}
          crumbs={settingsCrumbs("historico")}
          description="Quem mudou o quê no Associados: cadastros, funções, controle de dados, vida escoteira, seções e itens de controle. Os registros mais recentes primeiro. Filtre por tipo de registro, por quem fez ou por período."
        />
        <ModuleAudit member={member} module="associados" path={path} searchParams={await searchParams} />
      </PageBody>
    </div>
  );
}
