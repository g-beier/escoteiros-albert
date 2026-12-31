import { redirect } from "next/navigation";
import { cookies } from "next/headers";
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
import { SetupNeeded } from "@/components/shell/setup-needed";
import {
  absenceCounts,
  COLLAPSED_SECTIONS_COOKIE,
  collapsedSectionsOf,
  youthGrid,
} from "@/lib/associates/attendance-grid";
import { todayISO } from "@/lib/associates/model";
import * as attendance from "@/lib/server/associates/attendance";
import * as sectionsData from "@/lib/server/associates/sections";
import { pageSession } from "@/lib/server/session";
import { NAME_WIDTH_COOKIES, nameWidthOf } from "@/lib/column-width";

export const metadata = { title: "Frequência dos jovens" };

/**
 * Frequência dos jovens (071): uma grade só por ano, as seções empilhadas (faixa na cor do ramo), uma coluna por
 * sábado. Em transição o jovem aparece nas duas seções; depois da passagem, a linha na seção nova traz o histórico
 * da anterior. A faixa de cada seção recolhe as linhas (lembrado no aparelho). Avisos que filtram, na barra da
 * grade: `?revisar=1` (marcas para revisar) e `?alerta=1` (alerta de faltas).
 */
export default async function YouthAttendancePage({ searchParams }: { searchParams: Promise<AttendanceSearch> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("frequencia:ver")) redirect("/associados");
  const { db, groupId } = member;
  const today = todayISO();
  const year = attendanceYear(search, today);

  const jar = await cookies();
  const nameWidth = nameWidthOf(jar.get(NAME_WIDTH_COOKIES.frequencia)?.value);
  const collapsed = collapsedSectionsOf(jar.get(COLLAPSED_SECTIONS_COOKIE)?.value);
  const [catalog, people, data] = await Promise.all([
    sectionsData.catalog(db, groupId),
    attendance.histories(db, groupId),
    attendance.youthYear(db, groupId, year),
  ]);
  const grid = youthGrid({
    year,
    period: data.period,
    today,
    sections: catalog.sections,
    people,
    marks: data.marks,
    offDays: data.offDays,
    hidden: new Set(),
    onlyReview: search.revisar === "1",
    acks: data.acks,
  });
  const { columns, review } = grid;
  // "Com alerta de faltas": as mesmas contas da grade (absenceCounts), sobre as marcas do servidor.
  const alerts = absenceCounts(
    columns,
    grid.groups.flatMap((g) => g.rows),
  );
  const groups =
    search.alerta === "1"
      ? grid.groups
          .map((g) => ({ ...g, rows: g.rows.filter((row) => alerts.has(row.associateId)) }))
          .filter((g) => g.rows.length)
      : grid.groups;
  return (
    <div className="shell">
      <AppHeader current="/associados/frequencia/jovens" member={member} />
      <PageBody>
        <AttendanceHeader current="jovens" member={member} search={search} year={year} today={today} />
        <SectionCard className="min-w-0">
          {groups.length === 0 ? (
            <EmptyState
              art="start"
              title={
                search.revisar === "1"
                  ? "Nenhuma marca para revisar."
                  : search.alerta === "1"
                    ? "Nenhum jovem com alerta de faltas."
                    : `Nenhum jovem nas seções em ${year}.`
              }
            />
          ) : (
            <AttendanceGrid
              kind="jovens"
              columns={columns}
              groups={groups}
              canEdit={member.can("frequencia:lancar")}
              caption={`Frequência dos jovens em ${year}`}
              nameWidth={nameWidth}
              collapsedInit={collapsed}
              specials={
                <AttendanceSpecials
                  current="jovens"
                  search={search}
                  counts={{ revisar: review, alerta: alerts.size }}
                />
              }
            />
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
