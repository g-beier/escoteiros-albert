import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { YearCarry, type CarryGroup, type CarryItem } from "@/components/tasks/group-plan/year-carry";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import { broughtTo, yearTasks } from "@/lib/server/tasks/year-end";
import { creatableKinds } from "@/lib/tasks/access";
import { eventDatesLabel, responsiblesLabel, taskDateLabel } from "@/lib/tasks/labels";
import { YEAR_RESULT_LABELS, carriedDate, carriedToReview, yearResult } from "@/lib/tasks/year-end";

export const metadata = { title: "Trazer do ano anterior" };

const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);

/** Montar o ano com o que veio do anterior: ações contínuas, eventos e as ações que ficaram para trás. */
export default async function CarryYearPage({ searchParams }: { searchParams: Promise<{ plano?: string }> }) {
  const [{ user, member }, search] = await Promise.all([pageSession(), searchParams]);
  if (!member) return <SetupNeeded email={user.email} />;
  const target = await tasksContext(member, search.plano);
  const plan = target.plan;
  // o mais recente dos anteriores
  const before = plan && [...target.plans].filter((p) => p.year < plan.year).sort((a, b) => b.year - a.year)[0];
  const kinds = plan ? creatableKinds(member, plan.status) : [];
  if (!plan || !before || !kinds.length)
    redirect(`/acoes/plano-de-grupo${search.plano ? `?plano=${plan?.year ?? ""}` : ""}`);
  const [source, { tasks, checks }, brought] = await Promise.all([
    tasksContext(member, String(before.year)),
    yearTasks(member.db, member.groupId, before.id),
    broughtTo(member.db, plan.id),
  ]);
  const commemorative = new Set(source.organizers.filter((o) => o.commemorative).map((o) => o.id));
  const leads = new Map(tasks.filter((t) => t.kind === "evento" && t.eventId).map((t) => [t.eventId, t]));

  const events = source.events.map((event) => {
    const special = commemorative.has(event.organizerId);
    const lead = leads.get(event.id);
    const past = { title: event.title, startsOn: event.startsOn, commemorative: special };
    const date = carriedDate(past, before.year, plan.year);
    return {
      group: special ? "Datas especiais" : event.external ? "Eventos de outros órgãos" : "Eventos do grupo",
      item: {
        id: event.id,
        title: event.title,
        who: lead ? responsiblesLabel(lead.responsibles) : "",
        when: eventDatesLabel(event, before.year),
        result: event.outcome === "cancelado" ? "Cancelado" : null,
        brought: brought.has(event.id),
        event: { ...date, toReview: carriedToReview(past, date.pending) },
      } satisfies CarryItem,
    };
  });
  const actions = tasks
    .filter((task) => !(task.kind === "evento" && task.eventId))
    .map((task) => {
      const result = yearResult(task, checks, before);
      return {
        group:
          task.kind === "continua" ? "Ações contínuas" : result === "feita" ? "Ações feitas" : "Ações não concluídas",
        item: {
          id: task.id,
          title: task.title,
          who: responsiblesLabel(task.responsibles),
          when: taskDateLabel(task, before.year),
          result:
            result === "feita" || (task.kind === "continua" && result === "em_aberto")
              ? null
              : capital(YEAR_RESULT_LABELS[result][0]),
          brought: brought.has(task.id),
        } satisfies CarryItem,
      };
    });
  const all = [
    ...(kinds.some((kind) => kind !== "evento") ? actions : []),
    ...(kinds.includes("evento") ? events : []),
  ];
  const groups: CarryGroup[] = [
    { title: "Ações contínuas" },
    { title: "Ações não concluídas", description: "Não feitas, feitas em parte, em aberto ou canceladas." },
    { title: "Eventos do grupo", masculine: true },
    { title: "Eventos de outros órgãos", masculine: true },
    { title: "Datas especiais" },
    { title: "Ações feitas" },
  ]
    .map((group) => ({
      ...group,
      items: all.filter((entry) => entry.group === group.title).map((entry) => entry.item),
    }))
    .filter((group) => group.items.length > 0);
  return (
    <div className="shell">
      <AppHeader current="/acoes/plano-de-grupo" member={member} />
      <PageBody>
        <PageHeader
          title={`Trazer de ${before.year} para ${plan.year}`}
          crumbs={[
            { label: "Ações", href: "/acoes" },
            { label: "Plano de Grupo", href: `/acoes/plano-de-grupo?plano=${plan.year}` },
            { label: `Trazer de ${before.year}` },
          ]}
          description={`Marque o que continua em ${plan.year}. Responsáveis e origem vêm junto, e os prazos passam para o ano novo. Ao marcar um evento, confira a data proposta e se ele fica para revisar. Marcas e comentários ficam em ${before.year}.`}
        />
        <YearCarry planId={plan.id} from={before.year} year={plan.year} startsOn={plan.startsOn} groups={groups} />
      </PageBody>
    </div>
  );
}
