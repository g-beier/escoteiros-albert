import { notFound, redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/inventory/app-header";
import { MaterialForm } from "@/components/inventory/materials/material-form";
import { ReviewNotice } from "@/components/inventory/materials/review-notice";
import { LastListLink } from "@/components/shell/last-list";
import { SetupNeeded } from "@/components/shell/setup-needed";
import * as families from "@/lib/server/inventory/families";
import * as materials from "@/lib/server/inventory/materials";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Editar material" };

export default async function EditMaterial({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detailHref = `/inventario/materiais/${id}`;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("inventario:editar-materiais")) redirect(detailHref);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const found = await materials.getForEdit(member.db, member.groupId, id);
  if (!found) notFound();
  const { material, hasStock } = found;
  const familyOptions = await families.listOptions(member.db, member.groupId, material.family_id);
  return (
    <div className="shell">
      <AppHeader current={`/inventario/materiais/${id}`} member={member} />
      <PageBody width="narrow">
        <PageHeader
          title={`Editar ${material.name}`}
          crumbs={[
            { label: "Inventário", href: "/inventario" },
            { label: "Materiais", render: <LastListLink scope="materiais">Materiais</LastListLink> },
            { label: material.name, href: detailHref },
            { label: "Editar" },
          ]}
        />
        {!member.can("inventario:revisar-movimentacoes") && <ReviewNotice />}
        <SectionCard>
          <SectionHeader title="Material" />
          <div className="p-4">
            <MaterialForm families={familyOptions} material={material} hasStock={hasStock} cancelHref={detailHref} />
          </div>
        </SectionCard>
      </PageBody>
    </div>
  );
}
