import { EmptyState } from "@geas/ui/components/empty-state";
import { upperCaseName } from "@geas/ui/lib/text";
import { PageBody, PageHeader } from "@geas/ui";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { AppHeader } from "@/components/tasks/app-header";
import { AttendanceMatrix, type AttendanceCell, type AttendanceGroup } from "@/components/tasks/attendance-matrix";
import { NoPlan } from "@/components/tasks/no-plan";
import { PlanSelect } from "@/components/tasks/plan-select";
import { pageSession } from "@/lib/server/session";
import { tasksContext } from "@/lib/server/tasks/context";
import * as eventsData from "@/lib/server/tasks/events";
import { eventDatesLabel, sectionFill, shortTitle } from "@/lib/tasks/labels";
import { AREA_COLOR_FILL, personShortName } from "@/lib/tasks/model";

/**
 * Previsão de presença dos adultos nos eventos que pedem presença: escotistas por seção (cor do ramo), depois a
 * Diretoria (dirigentes). Por padrão só os eventos de hoje em diante (`?todos=1` mostra o ano todo).
 */
export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ ano?: string; todos?: string }>;
}) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const ctx = await tasksContext(member, search.ano);
  const all = search.todos === "1";
  const header = (
    <PageHeader
      title="Previsão de presença"
      crumbs={[{ label: "Ações", href: "/acoes" }, { label: "Presença" }]}
      description={
        <>
          Quem pretende ir a cada evento.{" "}
          {member.tasks.canReview ? "Clique numa célula para anotar." : "Clique na sua coluna para responder."}{" "}
          <a
            href={`/acoes/presenca?${new URLSearchParams({ ...(search.ano ? { ano: search.ano } : {}), ...(all ? {} : { todos: "1" }) })}`}
            className="font-medium text-primary hover:underline"
          >
            {all ? "Só os próximos" : "Ver o ano todo"}
          </a>
        </>
      }
      actions={
        <PlanSelect
          plans={ctx.plans}
          current={ctx.plan?.year ?? null}
          href={(year) => `/acoes/presenca?ano=${year}${all ? "&todos=1" : ""}`}
        />
      }
    />
  );
  if (!ctx.plan) {
    return (
      <div className="shell">
        <AppHeader current="/acoes/presenca" member={member} />
        <PageBody>
          {header}
          <NoPlan canManage={member.tasks.canReview} />
        </PageBody>
      </div>
    );
  }
  const events = ctx.events.filter((e) => e.attendance && (all || (e.endsOn ?? e.startsOn) >= ctx.today));
  const answers = await eventsData.attendance(
    member.db,
    member.groupId,
    events.map((e) => e.id),
  );
  const cells: Record<string, AttendanceCell> = {};
  for (const a of answers) cells[`${a.eventId}|${a.associateId}`] = { answer: a.answer, code: a.code };
  const me = member.associateId;
  const canAll = member.tasks.canReview;
  const canMine = member.tasks.canWrite;
  const column = (a: (typeof ctx.adults)[number]) => ({
    id: a.id,
    label: personShortName(a.name, a.nickname),
    name: upperCaseName(a.name),
    editable: canAll || (canMine && a.id === me),
  });
  const active = ctx.adults.filter((a) => a.active);
  const placed = new Set<string>();
  const groups: AttendanceGroup[] = ctx.sections
    .filter((s) => s.active && s.branch !== "adulto")
    .map((s) => {
      const people = active.filter((a) => a.scouterSectionIds.includes(s.id) && !placed.has(a.id));
      people.forEach((a) => placed.add(a.id));
      return { label: s.name, fill: sectionFill(s.branch), columns: people.map(column) };
    })
    .filter((g) => g.columns.length > 0);
  const board = active.filter((a) => a.dirigente && !placed.has(a.id));
  if (board.length) groups.push({ label: "Diretoria", fill: AREA_COLOR_FILL.azul, columns: board.map(column) });
  board.forEach((a) => placed.add(a.id));
  // quem respondeu sem ser escotista nem dirigente (ex.: colaborador) aparece no fim
  const answered = new Set(answers.map((a) => a.associateId));
  const others = active.filter((a) => !placed.has(a.id) && (answered.has(a.id) || a.id === me));
  if (others.length) groups.push({ label: "Outros", fill: AREA_COLOR_FILL.laranja, columns: others.map(column) });

  return (
    <div className="shell">
      <AppHeader current="/acoes/presenca" member={member} />
      <PageBody>
        {header}
        {events.length === 0 ? (
          <div className="surface">
            <EmptyState
              title={`Nenhum evento pede previsão de presença ${all ? "neste plano" : "daqui para frente"}.`}
              description="Marque “Pedir previsão de presença” no evento."
            />
          </div>
        ) : groups.length === 0 ? (
          <div className="surface">
            <EmptyState title="Nenhum escotista ou dirigente ativo no Associados." />
          </div>
        ) : (
          <AttendanceMatrix
            groups={groups}
            events={events.map((e) => ({
              id: e.id,
              date: eventDatesLabel(e, ctx.plan!.year),
              label: shortTitle(e),
              title: e.title,
            }))}
            cells={cells}
          />
        )}
      </PageBody>
    </div>
  );
}
