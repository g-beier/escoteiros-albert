import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { QUICK_FIELDS } from "@/components/shell/quick-fields";
import { cn } from "@geas/ui/lib/utils";
import { SectionCard } from "@geas/ui/components/section-card";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { QuickForm } from "@/components/inventory/quick/quick-form";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { locationOptions } from "@/lib/inventory/locations";
import * as families from "@/lib/server/inventory/families";
import * as locations from "@/lib/server/inventory/locations";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Novo material" };

/** Cadastro rápido: o material e a primeira entrada de uma vez; quem revisa completa valor e detalhes. */
export default async function QuickNewMaterial() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("inventario:editar-materiais")) redirect("/rapido");
  const [familyOptions, paths] = await Promise.all([
    families.listOptions(member.db, member.groupId),
    locations.listPaths(member.db, member.groupId),
  ]);
  return (
    <div className="shell">
      <GestaoHeader current="/rapido/inventario/novo" member={member} />
      <PageBody width="compact">
        <PageHeader
          title="Novo material"
          crumbs={[{ label: "Registro rápido", href: "/rapido" }, { label: "Novo material" }]}
          description="Só o essencial: nome, controle, onde está e quanto tem. Valor, origem e os demais dados ficam para quem revisa completar."
        />
        <SectionCard>
          <div className={cn("p-4", QUICK_FIELDS)}>
            <QuickForm
              kind="novo"
              locations={locationOptions(paths)}
              families={familyOptions}
              userId={member.user.id}
            />
          </div>
        </SectionCard>
      </PageBody>
    </div>
  );
}
