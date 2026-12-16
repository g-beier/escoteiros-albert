import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/associates/app-header";
import { ControlItemsManager } from "@/components/associates/control-items-manager";
import { SettingsTabs, settingsCrumbs } from "@/components/associates/settings-tabs";
import { SetupNeeded } from "@/components/shell/setup-needed";
import * as controls from "@/lib/server/associates/controls";
import { pageSession } from "@/lib/server/session";

export default async function ControlItemsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const [items, statusCounts] = await Promise.all([
    controls.items(member.db, member.groupId),
    controls.statusCounts(member.db, member.groupId),
  ]);
  const canEdit = member.associates.canReview;

  return (
    <div className="shell">
      <AppHeader current="/associados/configuracoes/itens" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="itens" canReview={member.associates.canReview} />}
          crumbs={settingsCrumbs("itens")}
          description={
            canEdit
              ? "O que se acompanha por pessoa (as colunas da planilha Doc 22: documentos, sistemas, canais, etapas), por diretoria: a quem se aplicam, validade e se saem no desligamento. Arraste pela alça para mudar a ordem das colunas da matriz. Inative o que deixou de valer (o histórico fica); excluir apaga também as situações registradas no item."
              : "Itens do controle de dados pessoais, por diretoria. Só Editores do Associados alteram."
          }
        />
        <ControlItemsManager items={items} statusCounts={statusCounts} canEdit={canEdit} />
      </PageBody>
    </div>
  );
}
