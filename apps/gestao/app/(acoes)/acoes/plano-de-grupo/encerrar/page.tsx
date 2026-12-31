import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { YearClose } from "@/components/tasks/group-plan/year-close";
import { TrackingDialog } from "@/components/tasks/tracking-dialog";
import { MONTHS_SHORT } from "@/lib/format";
import { pageSession } from "@/lib/server/session";
import { formContext, tasksContext } from "@/lib/server/tasks/context";
import { openTasks } from "@/lib/server/tasks/year-end";
import { creatableKinds } from "@/lib/tasks/access";
import { responsiblesLabel, taskDateLabel } from "@/lib/tasks/labels";
import type { TaskRow } from "@/lib/tasks/model";
import type { OpenCell } from "@/lib/tasks/year-end";

export const metadata = { title: "Encerrar o ano" };

/** "Falta mar., abr. e mai." nas de mês a mês; nas outras, só que não tem marca. */
function missingLabel(task: TaskRow, cells: OpenCell[]) {
  if (task.cadence !== "mensal" && task.cadence !== "continua") return "Sem marca";
  const months = [...new Set(cells.map((cell) => cell.month))].sort();
  const names = months.map((month) => MONTHS_SHORT[Number(month.slice(5, 7)) - 1]!.toLowerCase());
  return `Falta ${names.length > 6 ? `${names.length} meses` : names.join(", ")}`;
}

/** Encerrar o ano: decidir o que ficou em aberto e, com tudo decidido, encerrar. */
export default async function CloseYearPage({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const [{ user, member }, search] = await Promise.all([pageSession(), searchParams]);
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.plano);
  const { plan } = ctx;
  if (!plan || plan.status !== "aprovado" || !member.can("acoes:revisar-acoes"))
    redirect(`/acoes/plano-de-grupo/balanco${plan ? `?plano=${plan.year}` : ""}`);
  const open = await openTasks(member.db, member.groupId, plan);
  const next = ctx.plans.find((item) => item.year === plan.year + 1);
  const nextKinds = next ? creatableKinds(member, next.status) : creatableKinds(member, "rascunho");
  return (
    <div className="shell">
      <AppHeader current="/acoes/plano-de-grupo/balanco" member={member} />
      <PageBody>
        <PageHeader
          title={`Encerrar ${plan.year}`}
          crumbs={[
            { label: "Ações", href: "/acoes" },
            { label: "Plano de Grupo", href: `/acoes/plano-de-grupo?plano=${plan.year}` },
            { label: "Balanço", href: `/acoes/plano-de-grupo/balanco?plano=${plan.year}` },
            { label: "Encerrar" },
          ]}
          description={
            open.length > 0 && (
              <>
                O ano encerra quando nenhuma ação tiver caixa vazia, nem nos meses que ainda não chegaram.
                {!next && member.can("acoes:planejar") && (
                  <>
                    {" "}
                    Para levar ações para {plan.year + 1},{" "}
                    <Link href="/acoes/plano-de-grupo/novo" className="font-medium text-primary hover:underline">
                      crie antes o plano
                    </Link>
                    .
                  </>
                )}
              </>
            )
          }
        />
        <TrackingDialog context={formContext(ctx, plan, member)} userId={member.user.id}>
          <YearClose
            planId={plan.id}
            year={plan.year}
            items={open.map(({ task, cells }) => ({
              id: task.id,
              title: task.title,
              who: responsiblesLabel(task.responsibles),
              when: taskDateLabel(task, plan.year),
              missing: missingLabel(task, cells),
            }))}
            hasNext={Boolean(next)}
            can={{
              carry: nextKinds.length > 0,
              mark: member.can("acoes:marcar-todas"),
              cancel: member.can("acoes:criar") && member.can("acoes:editar-acoes"),
            }}
          />
        </TrackingDialog>
      </PageBody>
    </div>
  );
}
