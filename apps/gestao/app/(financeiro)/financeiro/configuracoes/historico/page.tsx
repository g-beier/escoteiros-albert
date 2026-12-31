import { notFound } from "next/navigation";
import { AppHeader } from "@/components/finance/app-header";
import { PageBody, PageHeader, settingsCrumbs, SettingsTabs } from "@/components/finance/nav/page-header";
import { ModuleAudit } from "@/components/shell/module-audit";
import { auditActorLabel, type AuditLogRow } from "@/lib/audit";
import { describeEntryEvent, type HistoryNames } from "@/lib/finance/entry-history";
import * as registry from "@/lib/server/finance/registry";
import { canReadFinanceHistory } from "@/lib/finance/access";
import { pageMember } from "@/lib/server/session";

export const metadata = { title: "Configurações: histórico" };

/** Histórico de alterações do Financeiro (067): cada evento conforme o que a pessoa vê; sem ver quem deve, o nome sai oculto. */
export default async function FinanceAuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const member = await pageMember();
  if (!canReadFinanceHistory(member)) notFound();
  const path = "/financeiro/configuracoes/historico";
  const catalogs = await registry.entryCatalogs(member.db, member.groupId);
  const byId = (items: { id: string; name: string }[]) => new Map(items.map((item) => [item.id, item.name]));
  const names: HistoryNames = {
    accounts: byId(catalogs.accounts),
    paymentMethods: byId(catalogs.paymentMethods),
    categories: new Map(catalogs.categories.map((c) => [c.id, c.code ? `${c.code} ${c.name}` : c.name])),
    associates: byId(catalogs.associates),
  };
  // lançamentos e conciliação: o mesmo texto do histórico na página do lançamento
  const entryEvent = (row: AuditLogRow) =>
    row.action.startsWith("ledger_entry.") || row.action.startsWith("reconciliation.")
      ? describeEntryEvent({ ...row, actor_email: auditActorLabel(row.actor_label) }, names)
      : null;

  return (
    <div className="shell">
      <AppHeader member={member} current="/financeiro/configuracoes" />
      <PageBody width="narrow" className="gap-4">
        <PageHeader
          title="Configurações"
          crumbs={settingsCrumbs("historico")}
          tabs={<SettingsTabs current="historico" member={member} />}
          description="Quem mudou o quê no Financeiro: lançamentos, conciliação, dívidas, mensalidades e cadastros. Os registros mais recentes primeiro. Filtre por tipo de registro, por quem fez ou por período."
        />
        <ModuleAudit
          member={member}
          module="financeiro"
          path={path}
          searchParams={await searchParams}
          custom={entryEvent}
        />
      </PageBody>
    </div>
  );
}
