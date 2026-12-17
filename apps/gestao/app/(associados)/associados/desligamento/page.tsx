import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { EmptyState } from "@geas/ui/components/empty-state";
import { titleCasePt } from "@geas/ui/lib/text";
import { AppHeader } from "@/components/associates/app-header";
import { LeaveWizard } from "@/components/associates/leave-wizard";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { todayISO } from "@/lib/associates/model";
import { leaveContext, leavePendencies, pendingRemovalIds } from "@/lib/server/associates/leaving";
import { pageSession } from "@/lib/server/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Assistente de desligamento: `?id=` (um ou vários, do perfil ou da seleção na lista) ou `?pendentes=1` (todos os
 * desligados com acesso a remover). Quem está ativo passa por data, Financeiro e confirmação; os já desligados vão
 * direto à remoção dos acessos.
 */
export default async function LeavePage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string | string[]; pendentes?: string }>;
}) {
  const params = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.associates.canWrite) redirect("/associados");
  const { db, groupId } = member;
  const requested = [params.id ?? []].flat().filter((id) => UUID.test(id));
  const ids = params.pendentes ? await pendingRemovalIds(db, groupId) : [...new Set(requested)].slice(0, 300);
  const today = todayISO();
  const { people, groups } = await leaveContext(db, groupId, ids);
  const active = people.filter((p) => p.active).map((p) => p.id);
  const pendencies =
    member.finance.canRead && active.length
      ? await leavePendencies(db, groupId, active, Number(today.slice(0, 4)))
      : [];
  const single = people.length === 1 ? people[0]! : null;

  return (
    <div className="shell">
      <AppHeader current="/associados" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Desligamento"
          crumbs={[
            { label: "Associados", href: "/associados" },
            ...(single ? [{ label: titleCasePt(single.name), href: `/associados/${single.id}` }] : []),
            { label: "Desligamento" },
          ]}
        />
        {people.length ? (
          <LeaveWizard
            // nova seleção = assistente do começo
            key={people.map((p) => p.id).join(",")}
            people={people}
            groups={groups}
            pendencies={pendencies}
            canReadFinance={member.finance.canRead}
            canRemove={member.associates.canReview}
            today={today}
          />
        ) : (
          <EmptyState
            title={params.pendentes ? "Nenhum acesso a remover" : "Ninguém para desligar"}
            description={
              params.pendentes
                ? "Todos os desligados já tiveram os acessos removidos."
                : "Escolha um associado no perfil ou selecione vários na lista."
            }
          />
        )}
      </PageBody>
    </div>
  );
}
