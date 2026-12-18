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
import { SessionDates } from "@/components/associates/attendance/session-dates";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { adultGrid } from "@/lib/associates/attendance-grid";
import { todayISO } from "@/lib/associates/model";
import * as attendance from "@/lib/server/associates/attendance";
import * as functionsData from "@/lib/server/associates/functions";
import * as sectionsData from "@/lib/server/associates/sections";
import { pageSession } from "@/lib/server/session";

/**
 * Frequência dos adultos (071): colunas = lançamentos do Editor (data + rótulo, vários na mesma data), linhas =
 * escotistas por seção e os demais adultos pela primeira área das Ações; percentual SIM / (SIM + NÃO) no ano.
 */
export default async function AdultAttendancePage({ searchParams }: { searchParams: Promise<AttendanceSearch> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const today = todayISO();
  const year = attendanceYear(search, today);

  const [catalog, people, functions, data, settings] = await Promise.all([
    sectionsData.catalog(db, groupId),
    attendance.histories(db, groupId),
    functionsData.list(db, groupId),
    attendance.adultYear(db, groupId, year),
    attendance.settings(db, groupId),
  ]);
  const grid = adultGrid({
    year,
    today,
    sessions: data.sessions,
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
  const canEdit = member.associates.canReview;
  const marksBySession = new Map<string, number>();
  for (const m of data.marks) marksBySession.set(m.session_id, (marksBySession.get(m.session_id) ?? 0) + 1);

  return (
    <div className="shell">
      <AppHeader current="/associados/frequencia/adultos" member={member} />
      <PageBody>
        <AttendanceHeader
          current="adultos"
          search={search}
          year={year}
          today={today}
          actions={
            canEdit ? (
              <SessionDates
                year={year}
                today={today}
                sessions={data.sessions.map((s) => ({ ...s, marks: marksBySession.get(s.id) ?? 0 }))}
              />
            ) : undefined
          }
        />
        <SectionCard className="min-w-0">
          {columns.length === 0 ? (
            <EmptyState
              title={search.confirmar === "1" ? "Nenhum lançamento a confirmar." : `Nenhum lançamento em ${year}.`}
              description={canEdit ? "Use “Datas” para incluir os dias (sábados, CDE, reuniões…)." : undefined}
            />
          ) : groups.length === 0 ? (
            <EmptyState
              title={search.revisar === "1" ? "Nenhuma marca para revisar." : `Nenhum adulto com função em ${year}.`}
            />
          ) : (
            <AttendanceGrid
              kind="adultos"
              columns={columns}
              groups={groups}
              canEdit={canEdit}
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
