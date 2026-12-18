import { cookies } from "next/headers";
import { EmptyState } from "@geas/ui/components/empty-state";
import { PageBody } from "@geas/ui";
import { SectionCard } from "@geas/ui/components/section-card";
import { AppHeader } from "@/components/associates/app-header";
import { AttendanceGrid } from "@/components/associates/attendance/attendance-grid";
import { SectionFilter } from "@/components/associates/attendance/attendance-filters";
import {
  AttendanceHeader,
  attendanceYear,
  type AttendanceSearch,
} from "@/components/associates/attendance/attendance-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { youthGrid } from "@/lib/associates/attendance-grid";
import { SCOUT_BRANCHES, todayISO } from "@/lib/associates/model";
import * as attendance from "@/lib/server/associates/attendance";
import * as sectionsData from "@/lib/server/associates/sections";
import { pageSession } from "@/lib/server/session";
import { NAME_WIDTH_COOKIES, nameWidthOf } from "@/lib/column-width";

/**
 * Frequência dos jovens (071): uma grade só por ano, as seções empilhadas (faixa na cor do ramo), uma coluna por
 * sábado. Em transição o jovem aparece nas duas seções; depois da passagem, a linha na seção nova traz o histórico
 * da anterior. `?ocultar=` esconde seções; `?revisar=1` deixa só quem tem marca para revisar.
 */
export default async function YouthAttendancePage({ searchParams }: { searchParams: Promise<AttendanceSearch> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const today = todayISO();
  const year = attendanceYear(search, today);
  const hidden = (search.ocultar ?? "").split(",").filter(Boolean);

  const nameWidth = nameWidthOf((await cookies()).get(NAME_WIDTH_COOKIES.frequencia)?.value);
  const [catalog, people, data] = await Promise.all([
    sectionsData.catalog(db, groupId),
    attendance.histories(db, groupId),
    attendance.youthYear(db, groupId, year),
  ]);
  const { columns, groups, review } = youthGrid({
    year,
    period: data.period,
    today,
    sections: catalog.sections,
    people,
    marks: data.marks,
    offDays: data.offDays,
    hidden: new Set(hidden),
    onlyReview: search.revisar === "1",
    acks: data.acks,
  });
  const filterSections = catalog.sections
    .filter((s) => s.branch !== "adulto" && (s.active || hidden.includes(s.id)))
    .sort(
      (a, b) =>
        SCOUT_BRANCHES.indexOf(a.branch) - SCOUT_BRANCHES.indexOf(b.branch) || a.name.localeCompare(b.name, "pt"),
    );

  return (
    <div className="shell">
      <AppHeader current="/associados/frequencia/jovens" member={member} />
      <PageBody>
        <AttendanceHeader current="jovens" search={search} year={year} today={today} review={review}>
          <SectionFilter sections={filterSections} hidden={hidden} />
        </AttendanceHeader>
        <SectionCard className="min-w-0">
          {groups.length === 0 ? (
            <EmptyState
              title={
                search.revisar === "1" ? "Nenhuma marca para revisar." : `Nenhum jovem nas seções mostradas em ${year}.`
              }
            />
          ) : (
            <AttendanceGrid
              kind="jovens"
              columns={columns}
              groups={groups}
              canEdit={member.associates.canReview}
              caption={`Frequência dos jovens em ${year}`}
              nameWidth={nameWidth}
            />
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
