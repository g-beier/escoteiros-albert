import type { Metadata } from "next";
import { cache } from "react";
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
import { getSession, pageSession } from "@/lib/server/session";

/** Uma leitura por requisição, para o título e a página. */
const loadForEdit = cache(materials.getForEdit);

/** Aba do navegador com o nome do registro: várias abertas ficam identificáveis. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { member }] = await Promise.all([params, getSession()]);
  const found = member && /^[0-9a-f-]{36}$/i.test(id) ? await loadForEdit(member.db, member.groupId, id) : null;
  return { title: `Editar ${found?.material.name ?? "material"}` };
}

export default async function EditMaterial({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detailHref = `/inventario/materiais/${id}`;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("inventario:editar-materiais")) redirect(detailHref);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const found = await loadForEdit(member.db, member.groupId, id);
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
