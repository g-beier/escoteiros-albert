import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/inventory/app-header";
import { SettingsTabs, settingsCrumbs } from "@/components/inventory/settings-tabs";
import { FamiliesManager } from "@/components/inventory/families/families-manager";
import { SetupNeeded } from "@/components/shell/setup-needed";
import * as families from "@/lib/server/inventory/families";
import { pageSession } from "@/lib/server/session";

export default async function FamiliesPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const items = await families.listForSettings(member.db, member.groupId);

  return (
    <div className="shell">
      <AppHeader current="/inventario/configuracoes/familias" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="familias" canReview={member.inventory.canReview} />}
          crumbs={settingsCrumbs("familias")}
          description={
            member.inventory.canReview
              ? "Agrupam materiais do mesmo tipo (todas as barracas, todos os fogareiros); o código de 3 dígitos entra na etiqueta: GEAS-001-0001. Clique numa família para ver os materiais dela. Inative a que não se usa mais; só se exclui a família sem materiais."
              : "Agrupam materiais do mesmo tipo; o código de 3 dígitos entra na etiqueta: GEAS-001-0001. Só Editores do Inventário alteram as famílias."
          }
        />
        <FamiliesManager families={items} canManage={member.inventory.canReview} />
      </PageBody>
    </div>
  );
}
