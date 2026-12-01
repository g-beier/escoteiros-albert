import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { ImportBatch } from "@/components/shell/import-batch";
import { todayISO } from "@/lib/associates/model";
import { FILHOTES_ENABLED } from "@/lib/features";
import * as imports from "@/lib/server/import";
import { pageSession } from "@/lib/server/session";

/** Importação por CSV (docs/importacao.md): editores do Associados, do Inventário ou das Ações e administradores do Financeiro (o Editor do Financeiro importa extratos na tela do Extrato). */
export default async function ImportPage() {
  const { member } = await pageSession();
  if (
    !member ||
    !(member.associates.canReview || member.inventory.canReview || member.finance.canAdmin || member.tasks.canReview)
  )
    notFound();
  const state = await imports.state(member.db, member.groupId);
  if (member.tasks.canReview) state.tasks = await imports.tasksState(member.db, member.groupId);
  return (
    <div className="shell">
      <GestaoHeader current="/importar" member={member} />
      <PageBody>
        <PageHeader
          title="Importar dados"
          crumbs={[{ label: "Administração" }, { label: "Importar dados" }]}
          description="Carregue planilhas convertidas para CSV no formato do contrato. Envie um ou mais arquivos, confira o que muda e importe; enviar de novo não duplica nada."
        />
        <ImportBatch
          state={state}
          options={{ filhotes: FILHOTES_ENABLED, today: todayISO() }}
          modules={{
            associados: member.associates.canReview,
            inventario: member.inventory.canReview,
            financeiro: member.finance.canAdmin,
            acoes: member.tasks.canReview,
          }}
        />
      </PageBody>
    </div>
  );
}
