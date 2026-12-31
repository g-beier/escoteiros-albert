import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { QUICK_FIELDS } from "@/components/shell/quick-fields";
import { cn } from "@geas/ui/lib/utils";
import { SectionCard } from "@geas/ui/components/section-card";
import { AssociateForm } from "@/components/associates/associate-form";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import * as sections from "@/lib/server/associates/sections";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Novo associado" };

/** Novo associado pelo registro rápido: o formulário do cadastro, para quem revisa. */
export default async function QuickAssociate() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("associados:editar-cadastro")) redirect("/rapido");
  const catalog = await sections.catalog(member.db, member.groupId);
  return (
    <div className="shell">
      <GestaoHeader current="/rapido/associado" member={member} />
      <PageBody width="compact">
        <PageHeader
          title="Novo associado"
          crumbs={[{ label: "Registro rápido", href: "/rapido" }, { label: "Novo associado" }]}
          description="Nome, ramo e as datas que souber. Documentos e contatos ficam no Paxtu; quem revisa completa o cadastro."
        />
        <SectionCard>
          <div className={cn("p-4", QUICK_FIELDS)}>
            <AssociateForm catalog={catalog} today={todayISO()} quick userId={member.user.id} />
          </div>
        </SectionCard>
      </PageBody>
    </div>
  );
}
