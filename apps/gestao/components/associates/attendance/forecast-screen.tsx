import { EmptyState } from "@geas/ui/components/empty-state";
import { SectionCard } from "@geas/ui/components/section-card";
import { Link } from "@geas/ui/components/link";
import { PageBody, PageHeader } from "@geas/ui";
import { YearSelect } from "@/components/shell/year-select";
import { attendanceYearOf, attendanceYears } from "@/lib/associates/attendance";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { ForecastAttendance } from "./forecast-attendance";
import { QuickForecast } from "./quick-forecast";
import type { GridGroup } from "@/lib/associates/attendance-grid";
import { forecastGrid } from "@/lib/associates/attendance-grid";
import { todayISO } from "@/lib/associates/model";
import { editableSessionEvents } from "@/lib/server/associates/attendance";
import { forecastData } from "@/lib/server/associates/attendance-forecast";
import { pageSession } from "@/lib/server/session";

export type ForecastSearch = Promise<{ ano?: string; minha?: string }>;

export async function ForecastScreen({
  searchParams,
  quick = false,
}: {
  searchParams: ForecastSearch;
  quick?: boolean;
}) {
  const [{ user, member }, search] = await Promise.all([pageSession(), searchParams]);
  if (!member) return <SetupNeeded email={user.email} />;
  const today = todayISO();
  const year = attendanceYearOf(search.ano, today);
  const data = await forecastData(member.db, member.groupId, year);
  const editableEvents = quick
    ? []
    : await editableSessionEvents(
        member,
        data.sessions.map((session) => session.id),
      );
  const canAdmin = member.tasks.canAdmin || member.associates.canAdmin;
  const dated = data.sessions.flatMap((session) => (session.day ? [{ ...session, day: session.day }] : []));
  const grid = forecastGrid(data, year, today);
  const { groups } = grid;
  const columns = grid.columns.map((column) => ({
    ...column,
    past: !!column.day && column.day < today,
    locked: !column.day,
  }));
  // as células vêm das respostas no navegador, que as atualiza na hora (useForecastAnswers)
  const forecastGroups: GridGroup[] = groups.map((group) => ({
    ...group,
    rows: group.rows.map((row) => ({ ...row, cells: [] })),
  }));
  const listed = forecastGroups.some((group) => group.rows.some((row) => row.associateId === member.associateId));
  const ownId = listed ? member.associateId : null;
  const mode = { canAdmin, ownId, today, revisions: Object.fromEntries(dated.map((s) => [s.id, s.date_revision])) };
  const people = forecastGroups.flatMap((group) =>
    group.rows.map((row) => ({
      id: row.associateId,
      name: row.fullName,
      nickname: data.people.find((person) => person.id === row.associateId)?.nickname ?? null,
    })),
  );
  const href = quick ? "/rapido/presenca" : "/presenca";

  return (
    <div className="shell">
      <GestaoHeader current={href} member={member} />
      <PageBody width={quick ? "compact" : undefined}>
        <PageHeader
          title="Previsão de presença"
          crumbs={
            quick
              ? [{ label: "Registro rápido", href: "/rapido" }, { label: "Previsão de presença" }]
              : [{ label: "Previsão de presença" }]
          }
          actions={
            <YearSelect
              year={year}
              links={attendanceYears(today, [year]).map((y) => ({
                year: y,
                href: `${href}?ano=${y}${search.minha === "1" ? "&minha=1" : ""}`,
              }))}
            />
          }
        />
        {!ownId && !canAdmin && (
          <p className="mb-4 rounded-md border px-3 py-2 text-sm text-muted-foreground">
            {member.associateId
              ? "A previsão lista os adultos de uma seção ou área. Para responder, peça ao Associados para registrar sua função."
              : "Para responder, peça a um administrador do Associados para vincular seu acesso ao seu cadastro."}
          </p>
        )}
        {quick ? (
          <QuickForecast
            key={year}
            sessions={dated}
            people={people}
            responses={data.responses}
            ownId={ownId}
            canAdmin={canAdmin}
            today={today}
          />
        ) : columns.length ? (
          <ForecastAttendance
            key={year}
            columns={columns}
            groups={forecastGroups}
            responses={data.responses}
            mode={mode}
            editableEventSessions={editableEvents.map((event) => event.session_id)}
            canChangeDates={member.associates.canReview}
            year={year}
            startWithOwn={search.minha === "1"}
          />
        ) : (
          <SectionCard>
            <EmptyState
              title={`Nenhuma atividade em ${year}.`}
              description={
                member.associates.canRead ? (
                  <Link href={`/associados/frequencia/adultos?ano=${year}`}>Abrir a Frequência dos adultos</Link>
                ) : (
                  "As atividades são cadastradas na Frequência dos adultos."
                )
              }
            />
          </SectionCard>
        )}
      </PageBody>
    </div>
  );
}
