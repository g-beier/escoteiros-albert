import type { Metadata } from "next";
import { cache } from "react";
import { titleCasePt } from "@geas/ui/lib/text";
import { notFound, redirect } from "next/navigation";
import { PageBody } from "@geas/ui";
import { SectionBody, SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { AssociatePageHeader } from "@/components/associates/associate-page-header";
import { AppHeader } from "@/components/associates/app-header";
import { AssociateForm } from "@/components/associates/associate-form";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import * as associates from "@/lib/server/associates/associates";
import * as sections from "@/lib/server/associates/sections";
import { getSession, pageSession } from "@/lib/server/session";

/** Uma leitura por requisição, para o título e a página. */
const loadAssociate = cache(associates.get);

/** Aba do navegador com o nome da pessoa: várias fichas abertas ficam identificáveis. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const [{ id }, { member }] = await Promise.all([params, getSession()]);
  const associate = member && /^[0-9a-f-]{36}$/i.test(id) ? await loadAssociate(member.db, member.groupId, id) : null;
  return { title: associate ? `${titleCasePt(associate.name)}: dados cadastrais` : "Dados cadastrais" };
}

export default async function EditAssociate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("associados:editar-cadastro")) redirect(`/associados/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [associate, catalog] = await Promise.all([
    loadAssociate(member.db, member.groupId, id),
    sections.catalog(member.db, member.groupId),
  ]);
  if (!associate) notFound();
  return (
    <div className="shell">
      <AppHeader current={`/associados/${id}`} member={member} />
      <PageBody width="narrow">
        <AssociatePageHeader associate={associate} view="editar" />
        <SectionCard aria-labelledby="associate-edit-title">
          <SectionHeader title="Dados cadastrais" titleId="associate-edit-title" />
          <SectionBody className="max-sm:[&_:is([data-slot=input],[data-slot=select-trigger],[data-slot=combobox-trigger],[data-slot=textarea])]:min-h-11 max-sm:[&_:is([data-slot=input],[data-slot=select-trigger],[data-slot=combobox-trigger],[data-slot=textarea])]:text-base">
            <AssociateForm catalog={catalog} associate={associate} today={todayISO()} />
          </SectionBody>
        </SectionCard>
      </PageBody>
    </div>
  );
}
