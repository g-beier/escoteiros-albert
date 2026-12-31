import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { AppHeader } from "@/components/associates/app-header";
import { NewEnrollmentWizard } from "@/components/associates/enrollment/new-enrollment";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { LastListLink } from "@/components/shell/last-list";
import { todayISO } from "@/lib/associates/model";
import { people, quarantinedNames } from "@/lib/server/associates/enrollment";
import { list as listRelatives } from "@/lib/server/associates/relatives";
import * as sections from "@/lib/server/associates/sections";
import { pageSession, permissionHolderNames } from "@/lib/server/session";

export const metadata = { title: "Inscrição de jovem" };

/** Assistente do POP 01 – nova inscrição de jovem (ao lado do "Novo associado", que segue para adultos e correções). */
export default async function NewEnrollmentPage() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("associados:inscrever")) redirect("/associados");
  const { db, groupId } = member;
  const [catalog, counts, everyone, quarantined, relatives, editors] = await Promise.all([
    sections.catalog(db, groupId),
    sections.activeCounts(db, groupId),
    people(db, groupId),
    quarantinedNames(db, groupId),
    listRelatives(db, groupId),
    member.can("controle:editar") ? Promise.resolve([]) : permissionHolderNames(db, groupId, "controle:editar"),
  ]);
  return (
    <div className="shell">
      <AppHeader current="/associados" member={member} />
      <PageBody>
        <PageHeader
          title="Inscrição de jovem"
          crumbs={[
            { label: "Associados", render: <LastListLink scope="associados">Associados</LastListLink> },
            { label: "Inscrição de jovem" },
          ]}
          description="Passo a passo do POP 01: conversas, documentos e o que já vai para o sistema."
        />
        <NewEnrollmentWizard
          today={todayISO()}
          sections={catalog.sections}
          patrols={catalog.patrols}
          counts={counts.youth}
          people={everyone}
          quarantined={quarantined}
          relatives={relatives}
          canEditControl={member.can("controle:editar")}
          editors={editors}
        />
      </PageBody>
    </div>
  );
}
