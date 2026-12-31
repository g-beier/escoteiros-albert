import { EmptyState } from "@geas/ui/components/empty-state";
import { PageBody, PageHeader } from "@geas/ui";
import { Link } from "@geas/ui/components/link";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { NoPlan } from "@/components/tasks/no-plan";
import { PlanSelect } from "@/components/tasks/plan-select";
import { EventOutcomeButtons, ReviewList } from "@/components/tasks/review-list";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as tasksData from "@/lib/server/tasks/tasks";
import { reviewQueue } from "@/lib/tasks/review";

export const metadata = { title: "Revisar e confirmar" };

/**
 * Pendências das Ações (050): o que quem não revisa, registro rápido ou fila sem sinal gravaram, os eventos trazidos de outro ano ou sinalizados (pede
 * `acoes:revisar-acoes`) e o que passou da data sem confirmação (marcas previstas, eventos do grupo).
 */
export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  const crumbs = [{ label: "Ações", href: "/acoes" }, { label: "Revisar e confirmar" }];
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/revisar" member={member} />
        <PageBody>
          <PageHeader title="Revisar e confirmar" crumbs={crumbs} />
          <NoPlan canManage={member.can("acoes:planejar")} />
        </PageBody>
      </div>
    );
  }
  const plan = ctx.plan;
  const [tasks, checks] = await Promise.all([
    tasksData.list(member.db, member.groupId, { planId: plan.id }),
    tasksData.checks(member.db, member.groupId, { planId: plan.id }),
  ]);
  const sectionName = new Map(ctx.sections.map((s) => [s.id, s.name]));
  const { toReview, confirmEvents, confirmChecks } = reviewQueue({
    tasks,
    events: ctx.events,
    checks,
    today: ctx.today,
    commemorative: new Set(ctx.organizers.filter((o) => o.commemorative).map((o) => o.id)),
    sectionName: (id) => sectionName.get(id) ?? "Seção",
    canReview: member.can("acoes:revisar-acoes"),
  });
  const nothing = !toReview.length && !confirmEvents.length && !confirmChecks.length;
  return (
    <div className="shell">
      <AppHeader current="/acoes/revisar" member={member} />
      <PageBody>
        <PageHeader
          title="Revisar e confirmar"
          crumbs={crumbs}
          actions={<PlanSelect plans={ctx.plans} current={plan.year} href={(year) => `/acoes/revisar?ano=${year}`} />}
          description={
            member.can("acoes:revisar-acoes")
              ? "Confirme o que passou da data e revise o que outras pessoas gravaram ou sinalizaram, o que veio sem sinal e os eventos trazidos de outro ano."
              : "Confirme o que passou da data nas ações e eventos pelos quais você responde. O que você grava fica para outra pessoa revisar."
          }
        />
        {nothing && (
          <div className="surface">
            <EmptyState art="start" title="Nada para revisar ou confirmar." />
          </div>
        )}
        {(confirmEvents.length > 0 || confirmChecks.length > 0) && (
          <section aria-labelledby="confirmar" className="grid gap-3">
            <h2 id="confirmar" className="m-0 text-base font-semibold">
              A confirmar
            </h2>
            {confirmEvents.length > 0 && (
              <div className="surface">
                <h3 className="m-0 border-b px-3 py-2 text-xs font-semibold text-muted-foreground uppercase">
                  Eventos que passaram ({confirmEvents.length})
                </h3>
                <ul className="m-0 list-none p-0">
                  {confirmEvents.map(({ event, detail }) => (
                    <li key={event.id} className="flex flex-wrap items-center gap-3 border-b px-3 py-2 last:border-b-0">
                      <span className="grid min-w-0 flex-1 text-sm">
                        <span className="font-medium">{event.title}</span>
                        <span className="text-xs text-muted-foreground">{detail}</span>
                      </span>
                      <EventOutcomeButtons eventId={event.id} title={event.title} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {confirmChecks.length > 0 && (
              <div className="surface">
                <h3 className="m-0 border-b px-3 py-2 text-xs font-semibold text-muted-foreground uppercase">
                  Marcas previstas ({confirmChecks.length})
                </h3>
                <ul className="m-0 list-none p-0">
                  {confirmChecks.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 border-b px-3 py-2 last:border-b-0">
                      <span className="grid min-w-0 flex-1 text-sm">
                        <span className="font-medium">{item.title}</span>
                        <span className="text-xs text-muted-foreground">{item.detail}</span>
                      </span>
                      <Link href={item.href} className="text-xs font-medium text-primary hover:underline">
                        Confirmar
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
        {toReview.length > 0 && (
          <section aria-labelledby="revisar" className="grid gap-3">
            <h2 id="revisar" className="m-0 text-base font-semibold">
              Para revisar
            </h2>
            <ReviewList items={toReview} />
          </section>
        )}
      </PageBody>
    </div>
  );
}
