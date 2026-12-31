import { redirect } from "next/navigation";
import { EmptyState } from "@geas/ui/components/empty-state";
import { PageBody } from "@geas/ui";
import { SectionCard } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/associates/app-header";
import { AttendanceGrid } from "@/components/associates/attendance/attendance-grid";
import {
  AttendanceHeader,
  AttendanceSpecials,
  attendanceYear,
  type AttendanceSearch,
} from "@/components/associates/attendance/attendance-header";
import { SessionEventsDialog } from "@/components/associates/attendance/session-events-dialog";
import { SessionDates } from "@/components/associates/attendance/session-dates";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { adultGrid } from "@/lib/associates/attendance-grid";
import { todayISO } from "@/lib/associates/model";
import * as attendance from "@/lib/server/associates/attendance";
import * as functionsData from "@/lib/server/associates/functions";
import * as sectionsData from "@/lib/server/associates/sections";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Frequência dos adultos" };

/**
 * Frequência dos adultos (071): colunas = lançamentos (data + rótulo, vários na mesma data), linhas =
 * escotistas por seção e os demais adultos pela primeira área das Ações; percentual SIM / (SIM + NÃO) no ano.
 */
export default async function AdultAttendancePage({ searchParams }: { searchParams: Promise<AttendanceSearch> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("frequencia:ver")) redirect("/associados");
  const { db, groupId } = member;
  const today = todayISO();
  const year = attendanceYear(search, today);

  const canEdit = member.can("frequencia:lancar");
  const [catalog, people, functions, data, settings, events] = await Promise.all([
    sectionsData.catalog(db, groupId),
    attendance.histories(db, groupId),
    functionsData.list(db, groupId),
    attendance.adultYear(db, groupId, year),
    attendance.settings(db, groupId),
    canEdit ? attendance.sessionEvents(db, groupId, year) : [],
  ]);
  const editableEvents = await attendance.editableSessionEvents(
    member,
    [...data.sessions, ...data.undated].filter((session) => session.event_id).map((session) => session.id),
  );
  const grid = adultGrid({
    year,
    today,
    sessions: [...data.sessions, ...data.undated.map((session) => ({ ...session, day: "", position: 0 }))],
    people,
    functions,
    sections: catalog.sections,
    areas: data.areas,
    marks: data.marks,
    onlyReview: search.revisar === "1",
  });
  const { review } = grid;
  // "A confirmar": lançamentos passados em que alguém mostrado ainda está em branco (nem marca, nem fora do período).
  const toConfirm = grid.columns.flatMap((col, c) =>
    col.past &&
    grid.groups.some((g) => g.rows.some((row) => !row.cells[c].mark && !row.cells[c].derived && !row.cells[c].off))
      ? [c]
      : [],
  );
  const keep = search.confirmar === "1" ? new Set(toConfirm) : null;
  const columns = keep ? grid.columns.filter((_, c) => keep.has(c)) : grid.columns;
  const groups = keep
    ? grid.groups.map((g) => ({
        ...g,
        rows: g.rows.map((row) => ({ ...row, cells: row.cells.filter((_, c) => keep.has(c)) })),
      }))
    : grid.groups;

  return (
    <div className="shell">
      <AppHeader current="/associados/frequencia/adultos" member={member} />
      <PageBody>
        <AttendanceHeader
          current="adultos"
          member={member}
          search={search}
          year={year}
          today={today}
          actions={
            canEdit ? (
              <>
                <SessionDates year={year} today={today} sessions={data.sessions.filter((s) => !s.event_id)} />
                <SessionEventsDialog year={year} events={events} />
              </>
            ) : undefined
          }
        />
        <SectionCard className="min-w-0">
          {columns.length === 0 ? (
            <EmptyState
              art="start"
              title={search.confirmar === "1" ? "Nenhum lançamento a confirmar." : `Nenhum lançamento em ${year}.`}
              description={
                canEdit
                  ? "Use “Datas” para incluir dias avulsos ou “Eventos” para incluir atividades do Ações."
                  : undefined
              }
            />
          ) : groups.length === 0 ? (
            <EmptyState
              art="start"
              title={search.revisar === "1" ? "Nenhuma marca para revisar." : `Nenhum adulto com função em ${year}.`}
            />
          ) : (
            <AttendanceGrid
              kind="adultos"
              columns={columns}
              groups={groups}
              canEdit={canEdit}
              editableEventSessions={editableEvents.map((event) => event.session_id)}
              caption={`Frequência dos adultos em ${year}`}
              highlightBelow={settings.adultHighlightPct}
              specials={
                <AttendanceSpecials
                  current="adultos"
                  search={search}
                  counts={{ revisar: review, confirmar: toConfirm.length }}
                />
              }
            />
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
