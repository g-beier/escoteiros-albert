import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/inventory/app-header";
import { SettingsTabs, settingsCrumbs } from "@/components/inventory/settings-tabs";
import { FamiliesManager } from "@/components/inventory/families/families-manager";
import { SetupNeeded } from "@/components/shell/setup-needed";
import * as families from "@/lib/server/inventory/families";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Configurações: famílias" };

export default async function FamiliesPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("inventario:configurar")) notFound();
  const items = await families.listForSettings(member.db, member.groupId);

  return (
    <div className="shell">
      <AppHeader current="/inventario/configuracoes/familias" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="familias" member={member} />}
          crumbs={settingsCrumbs("familias")}
          description="Agrupam materiais do mesmo tipo (todas as barracas, todos os fogareiros); o código de 3 dígitos entra na etiqueta: GEAS-001-0001. Clique numa família para ver os materiais dela. Inative a que não se usa mais; só se exclui a família sem materiais."
        />
        <FamiliesManager families={items} canManage />
      </PageBody>
    </div>
  );
}
