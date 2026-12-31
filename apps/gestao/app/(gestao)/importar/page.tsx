import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { ImportBatch } from "@/components/shell/import-batch";
import { todayISO } from "@/lib/associates/model";
import { FILHOTES_ENABLED } from "@/lib/features";
import { FILES } from "@/lib/import/contract";
import * as imports from "@/lib/server/import";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Importar dados" };

/** Importação por CSV (docs/importacao.md): pede `dados:importar`. O extrato do banco entra pela tela do Extrato. */
export default async function ImportPage() {
  const { member } = await pageSession();
  if (!member) notFound();
  const kinds = FILES.map((spec) => spec.kind).filter((kind) => imports.canImportFile(member, kind));
  if (!kinds.length) notFound();
  const state = await imports.state(member.db, member.groupId);
  if (imports.canImport(member, "acoes")) state.tasks = await imports.tasksState(member.db, member.groupId);
  return (
    <div className="shell">
      <GestaoHeader current="/importar" member={member} />
      <PageBody>
        <PageHeader
          title="Importar dados"
          crumbs={[{ label: "Administração" }, { label: "Importar dados" }]}
          description="Carregue planilhas convertidas para CSV no formato do contrato. Envie um ou mais arquivos, confira o que muda e importe; enviar de novo não duplica nada."
        />
        <ImportBatch state={state} options={{ filhotes: FILHOTES_ENABLED, today: todayISO() }} kinds={kinds} />
      </PageBody>
    </div>
  );
}
