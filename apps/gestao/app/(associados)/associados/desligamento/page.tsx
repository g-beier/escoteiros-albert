import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { titleCasePt } from "@geas/ui/lib/text";
import { AppHeader } from "@/components/associates/app-header";
import { LeaveWizard } from "@/components/associates/leave-wizard";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { LastListLink } from "@/components/shell/last-list";
import { MAX_LEAVING } from "@/lib/associates/leaving";
import { canOpenLeaving } from "@/lib/associates/access";
import { todayISO } from "@/lib/associates/model";
import { leaveContext, leavePendencies, pendingRemovalIds } from "@/lib/server/associates/leaving";
import { pageSession, permissionHolderNames } from "@/lib/server/session";

export const metadata = { title: "Desligamento" };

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
  if (!canOpenLeaving(member)) redirect("/associados");
  const { db, groupId } = member;
  if (params.pendentes) {
    // fixa quem aparece: marcar um acesso não tira ninguém da tela enquanto o assistente está aberto
    const pending = (await pendingRemovalIds(db, groupId)).slice(0, MAX_LEAVING);
    if (pending.length)
      redirect(`/associados/desligamento?${pending.map((id) => `id=${encodeURIComponent(id)}`).join("&")}`);
  }
  const requested = [params.id ?? []].flat().filter((id) => UUID.test(id));
  const ids = [...new Set(requested)].slice(0, MAX_LEAVING);
  const today = todayISO();
  let { people, groups } = await leaveContext(db, groupId, ids);
  // sem `movimentar`, só a remoção dos acessos de quem já saiu
  if (!member.can("associados:movimentar") && people.some((p) => p.active))
    ({ people, groups } = await leaveContext(
      db,
      groupId,
      people.filter((p) => !p.active).map((p) => p.id),
    ));
  const active = people.filter((p) => p.active).map((p) => p.id);
  // só quem vê mensalidades e quem deve; os demais sabem a quem perguntar, sem saber se há dívida
  const seesPendencies = member.can("mensalidades:ver") && member.can("dividas:ver-nomes");
  const [pendencies, financeContacts, removers] = await Promise.all([
    seesPendencies && active.length
      ? leavePendencies(db, groupId, active, Number(today.slice(0, 4)))
      : Promise.resolve([]),
    !seesPendencies && active.length ? permissionHolderNames(db, groupId, "dividas:ver-nomes") : Promise.resolve([]),
    member.can("controle:editar") ? Promise.resolve([]) : permissionHolderNames(db, groupId, "controle:editar"),
  ]);
  const single = people.length === 1 ? people[0]! : null;

  return (
    <div className="shell">
      <AppHeader current="/associados" member={member} />
      <PageBody width="narrow">
        <PageHeader
          title="Desligamento"
          crumbs={[
            { label: "Associados", render: <LastListLink scope="associados">Associados</LastListLink> },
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
            canReadFinance={seesPendencies}
            canRemove={member.can("controle:editar")}
            canSeeControls={member.can("controle:ver")}
            financeContacts={financeContacts}
            removers={removers}
            today={today}
          />
        ) : (
          <EmptyState
            art="start"
            title={params.pendentes ? "Nenhum acesso a remover" : "Ninguém para desligar"}
            description={
              params.pendentes
                ? "Todos os desligados já tiveram os acessos removidos."
                : "Escolha um associado no perfil ou selecione vários na lista."
            }
            action={
              <LastListLink scope="associados" className={buttonVariants({ variant: "outline" })}>
                Voltar aos Associados
              </LastListLink>
            }
          />
        )}
      </PageBody>
    </div>
  );
}
