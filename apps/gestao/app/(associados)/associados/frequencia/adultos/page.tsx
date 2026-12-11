import { PageBody } from "@geas/ui";
import { SectionCard } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/associates/app-header";
import { AttendanceGrid } from "@/components/associates/attendance/attendance-grid";
import {
  AttendanceHeader,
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
  const { columns, groups, review } = adultGrid({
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
          review={review}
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
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              Nenhum lançamento em {year}.{" "}
              {canEdit ? "Use “Datas” para incluir os dias (sábados, CDE, reuniões…)." : ""}
            </p>
          ) : groups.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-muted-foreground">
              {search.revisar === "1" ? "Nenhuma marca para revisar." : "Nenhum adulto com função em " + year + "."}
            </p>
          ) : (
            <AttendanceGrid
              kind="adultos"
              columns={columns}
              groups={groups}
              canEdit={canEdit}
              caption={`Frequência dos adultos em ${year}`}
              highlightBelow={settings.adultHighlightPct}
            />
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
