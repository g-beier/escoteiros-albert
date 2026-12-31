import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/associates/app-header";
import { AssociateForm } from "@/components/associates/associate-form";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import { people } from "@/lib/server/associates/enrollment";
import { list as listRelatives } from "@/lib/server/associates/relatives";
import * as sections from "@/lib/server/associates/sections";
import { pageSession } from "@/lib/server/session";
import { LastListLink } from "@/components/shell/last-list";

export const metadata = { title: "Novo associado" };

export default async function NewAssociate() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("associados:editar-cadastro")) redirect("/associados");
  const [catalog, relatives, associates] = await Promise.all([
    sections.catalog(member.db, member.groupId),
    listRelatives(member.db, member.groupId),
    people(member.db, member.groupId),
  ]);
  return (
    <div className="shell">
      <AppHeader current="/associados/novo" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Novo associado"
          crumbs={[
            { label: "Associados", render: <LastListLink scope="associados">Associados</LastListLink> },
            { label: "Novo associado" },
          ]}
          description="Nome, ramo e datas. Documentos e contatos ficam no Paxtu."
        />
        <SectionCard>
          <SectionHeader title="Associado" />
          <div className="p-4">
            <AssociateForm catalog={catalog} relatives={relatives} familyAssociates={associates} today={todayISO()} />
          </div>
        </SectionCard>
      </PageBody>
    </div>
  );
}
