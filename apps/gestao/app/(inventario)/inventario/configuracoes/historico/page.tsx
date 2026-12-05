import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/inventory/app-header";
import { SettingsTabs, settingsCrumbs } from "@/components/inventory/settings-tabs";
import { ModuleAudit } from "@/components/shell/module-audit";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { pageSession } from "@/lib/server/session";

/** Histórico de alterações do Inventário (067): só Editor. */
export default async function InventoryAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.inventory.canReview) redirect("/inventario/configuracoes/divisoes");
  const path = "/inventario/configuracoes/historico";

  return (
    <div className="shell">
      <AppHeader current={path} member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Configurações"
          tabs={<SettingsTabs current="historico" canReview />}
          crumbs={settingsCrumbs("historico")}
          description="Quem mudou o quê no Inventário: materiais, lotes, peças, divisões e famílias. Movimentações de estoque também ficam em Movimentações. Os registros mais recentes primeiro. Filtre por tipo de registro, por quem fez ou por período."
        />
        <ModuleAudit member={member} module="inventario" path={path} searchParams={await searchParams} />
      </PageBody>
    </div>
  );
}
