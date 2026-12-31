import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { SpacesManager } from "@/components/tasks/settings/catalog-managers";
import { SPACES_ADMIN_PATH } from "@/lib/tasks/bookings";
import { pageSession } from "@/lib/server/session";
import * as catalog from "@/lib/server/tasks/catalog";

export const metadata = { title: "Espaços da sede" };

/** Cadastro dos espaços que se reservam em /espacos, no menu da conta › Administração. */
export default async function SpacesAdminPage() {
  const { member } = await pageSession();
  if (!member?.can("espacos:configurar")) notFound();
  const spaces = await catalog.spaces(member.db, member.groupId);
  return (
    <div className="shell">
      <GestaoHeader current={SPACES_ADMIN_PATH} member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Espaços da sede"
          crumbs={[{ label: "Administração" }, { label: "Espaços da sede" }]}
          description="Os espaços que as seções podem reservar. Marque os que precisam ser pedidos à Comunidade."
        />
        <SpacesManager spaces={spaces} canManage />
      </PageBody>
    </div>
  );
}
