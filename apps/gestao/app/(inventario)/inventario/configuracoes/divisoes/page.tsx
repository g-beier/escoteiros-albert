import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/inventory/app-header";
import { SettingsTabs, settingsCrumbs } from "@/components/inventory/settings-tabs";
import { LocationsManager } from "@/components/inventory/locations/locations-manager";
import { SetupNeeded } from "@/components/shell/setup-needed";
import * as locations from "@/lib/server/inventory/locations";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Configurações: divisões" };

export default async function LocationsPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("inventario:configurar")) notFound();
  const items = await locations.listForSettings(member.db, member.groupId);

  return (
    <div className="shell">
      <AppHeader current="/inventario/configuracoes/divisoes" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="divisoes" member={member} />}
          crumbs={settingsCrumbs("divisoes")}
          description="Onde os materiais do grupo ficam guardados, em árvore (Diretoria › Armário de ferro). Arraste pela alça para reordenar ou pôr dentro de outra; clique numa divisão para ver o que há nela. Inative a que não se usa mais; só se exclui a divisão que nunca guardou material."
        />
        <LocationsManager locations={items} canManage />
      </PageBody>
    </div>
  );
}
