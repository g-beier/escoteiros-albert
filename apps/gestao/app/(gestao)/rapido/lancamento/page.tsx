import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { QUICK_FIELDS } from "@/components/shell/quick-fields";
import { cn } from "@geas/ui/lib/utils";
import { SectionCard } from "@geas/ui/components/section-card";
import { QuickEntryForm } from "@/components/finance/quick-entry-form";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayInSaoPaulo } from "@/lib/finance/fees";
import { entryCatalogs } from "@/lib/server/finance/registry";
import { ATTACHMENTS_ENABLED } from "@/lib/features";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Lançamento rápido" };

/** Lançamento pelo registro rápido: receita ou despesa (sem rubrica) e o comprovante; quem revisa classifica e completa. */
export default async function QuickEntry() {
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("financeiro:lancar")) redirect("/rapido");
  const { paymentMethods } = await entryCatalogs(member.db, member.groupId);
  return (
    <div className="shell">
      <GestaoHeader current="/rapido/lancamento" member={member} />
      <PageBody width="compact">
        <PageHeader
          title="Lançamento financeiro"
          crumbs={[{ label: "Registro rápido", href: "/rapido" }, { label: "Lançamento financeiro" }]}
          description={`Receita ou despesa, valor e nome do lançamento${ATTACHMENTS_ENABLED ? ", com a foto do comprovante" : ""}. A conta é a padrão da forma de pagamento; quem revisa completa rubrica, documento e rateio.`}
        />
        <SectionCard>
          <div className={cn("p-4", QUICK_FIELDS)}>
            <QuickEntryForm paymentMethods={paymentMethods} today={todayInSaoPaulo()} userId={member.user.id} />
          </div>
        </SectionCard>
      </PageBody>
    </div>
  );
}
