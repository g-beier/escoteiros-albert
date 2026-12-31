import { redirect } from "next/navigation";
import { PageBody, PageHeader } from "@geas/ui";
import { QuickAttendance, type RollSection } from "@/components/associates/attendance/quick-attendance";
import { GestaoHeader } from "@/components/shell/gestao-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { isSaturday, isoDate, saturdaysOf, type YouthMark } from "@/lib/associates/attendance";
import { youthGrid } from "@/lib/associates/attendance-grid";
import { SCOUT_BRANCHES, todayISO } from "@/lib/associates/model";
import * as attendance from "@/lib/server/associates/attendance";
import * as sectionsData from "@/lib/server/associates/sections";
import { pageSession } from "@/lib/server/session";

export const metadata = { title: "Frequência" };

const shift = (day: string, weeks: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + weeks * 7);
  return isoDate(d);
};

/** Último sábado até hoje (o de hoje, se for sábado). */
function lastSaturday(today: string) {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7));
  return isoDate(d);
}

/**
 * Frequência pelo registro rápido (071): uma seção e um sábado por vez, a chamada em caixas de marcar. Para quem lança
 * a frequência. `?secao=` e `?sabado=` escolhem; abre no último sábado.
 */
export default async function QuickAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ secao?: string; sabado?: string }>;
}) {
  const { secao, sabado } = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("frequencia:lancar")) redirect("/rapido");
  const { db, groupId } = member;
  const today = todayISO();
  const latest = lastSaturday(today);
  const day =
    sabado && /^\d{4}-\d{2}-\d{2}$/.test(sabado) && isSaturday(sabado) && sabado <= shift(latest, 1) ? sabado : latest;
  const year = Number(day.slice(0, 4));

  const catalog = await sectionsData.catalog(db, groupId);
  const sections = catalog.sections
    .filter((s) => s.active && s.branch !== "adulto" && SCOUT_BRANCHES.includes(s.branch))
    .sort(
      (a, b) =>
        SCOUT_BRANCHES.indexOf(a.branch) - SCOUT_BRANCHES.indexOf(b.branch) || a.name.localeCompare(b.name, "pt"),
    );
  const section = sections.find((s) => s.id === secao) ?? sections[0];

  // todas as seções do sábado de uma vez: a troca de seção é no aparelho, então a tela guardada para abrir sem sinal
  // (só a URL limpa: último sábado) serve para qualquer seção
  const rolls: RollSection[] = [];
  if (section) {
    const [people, data] = await Promise.all([
      attendance.histories(db, groupId),
      attendance.youthYear(db, groupId, year),
    ]);
    // o ano inteiro, sem o período: dá para lançar qualquer sábado
    const grid = youthGrid({
      year,
      today,
      period: null,
      sections: catalog.sections,
      people,
      marks: data.marks,
      offDays: data.offDays,
      hidden: new Set(),
      onlyReview: false,
    });
    const c = grid.columns.findIndex((col) => col.day === day);
    for (const s of sections) {
      const group = grid.groups.find((g) => g.sectionId === s.id);
      const cells = group && c >= 0 ? group.rows.map((row) => ({ row, cell: row.cells[c] })) : [];
      rolls.push({
        id: s.id,
        name: s.name,
        off: cells.some(({ cell }) => cell.off),
        rows: cells
          .filter(({ cell }) => !cell.derived && cell.sectionId === s.id)
          .map(({ row, cell }) => ({
            associateId: row.associateId,
            name: row.name,
            mark: cell.mark as YouthMark | null,
          })),
      });
    }
  }
  const previous = shift(day, -1);
  const next = shift(day, 1);
  const canNext = next <= shift(latest, 1);

  return (
    <div className="shell">
      <GestaoHeader current="/rapido/frequencia" member={member} />
      <PageBody width="compact">
        <PageHeader
          title="Frequência"
          crumbs={[{ label: "Registro rápido", href: "/rapido" }, { label: "Frequência" }]}
          description="Uma seção e um sábado por vez: marque quem veio. Quem fica sem marcar leva falta (FJ e ? já lançados ficam)."
        />
        {sections.length === 0 ? (
          <p className="m-0 surface px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhuma seção de jovens ativa.
          </p>
        ) : (
          <>
            <QuickAttendance
              key={day}
              day={day}
              latest={latest}
              sections={rolls}
              initialSection={section.id}
              previous={previous}
              next={canNext ? next : null}
              position={
                day === latest
                  ? "último sábado"
                  : day > today
                    ? "próximo sábado"
                    : `${saturdaysOf(year).indexOf(day) + 1}º sábado do ano`
              }
              userId={member.user.id}
            />
          </>
        )}
      </PageBody>
    </div>
  );
}
