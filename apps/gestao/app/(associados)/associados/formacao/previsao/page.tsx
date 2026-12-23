import { PageBody } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { SectionCard } from "@geas/ui/components/section-card";
import { IconCalendarQuestion } from "@tabler/icons-react";
import { AppHeader } from "@/components/associates/app-header";
import { NewActionButton } from "@/components/associates/training/action-dialog";
import { ForecastTable } from "@/components/associates/training/forecast-table";
import { TrainingFilters } from "@/components/associates/training/training-filters";
import { TrainingHeader } from "@/components/associates/training/training-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { matchesQuery } from "@/lib/associates/list";
import { todayISO } from "@/lib/associates/model";
import {
  FORECAST_GROUPINGS,
  forecastGrouping,
  forecastRows,
  groupForecast,
  PARTICIPATION_STATUSES,
  statusLabels,
  statusTotals,
  trainingYearOf,
} from "@/lib/associates/training";
import * as training from "@/lib/server/associates/training";
import { pageSession } from "@/lib/server/session";

type Search = { ano?: string; q?: string; situacao?: string; agrupar?: string; confirmar?: string };
const GROUPING_LABELS = { mes: "Mês", pessoa: "Pessoa", curso: "Curso" } as const;

/** Formação › Cursos e ações (aba Previsão do Doc 19): o ano, por mês, pessoa ou curso, e o que aconteceu. */
export default async function TrainingForecastPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  const { db, groupId } = member;
  const today = todayISO();
  const year = trainingYearOf(search.ano, today);
  const [adults, courses, actions] = await Promise.all([
    training.adults(db, groupId, today),
    training.courses(db, groupId, year),
    training.actions(db, groupId, year),
  ]);
  const canEdit = member.associates.canReview;
  const rows = forecastRows(courses, actions, today);
  const totals = statusTotals(rows);
  const late = rows.filter((r) => r.late).length;
  const shown = rows.filter(
    (row) =>
      matchesQuery(`${row.name} ${row.type === "curso" ? row.course.title : row.action.title}`, search.q ?? "") &&
      (!search.situacao || row.status === search.situacao) &&
      (search.confirmar !== "1" || row.late),
  );
  const by = forecastGrouping(search.agrupar);
  const toggle = new URLSearchParams(
    Object.entries(search).filter(([key, value]) => value && key !== "confirmar") as [string, string][],
  );
  if (search.confirmar !== "1") toggle.set("confirmar", "1");

  return (
    <div className="shell">
      <AppHeader current="/associados/formacao/previsao" member={member} />
      <PageBody>
        <TrainingHeader
          current="previsao"
          year={year}
          today={today}
          search={search}
          actions={
            <>
              {member.tasks.canWrite && (
                <Link
                  href={`/acoes/eventos?ano=${year}`}
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                  title="O curso é um evento das Ações: cadastre lá, com o tipo de curso em Mais opções"
                >
                  Cadastrar curso em Ações
                </Link>
              )}
              {canEdit && <NewActionButton adults={adults} year={year} />}
            </>
          }
        >
          <TrainingFilters
            clearable={["q", "situacao", "confirmar"]}
            searchLabel="Buscar por pessoa, curso ou ação"
            selects={[
              {
                param: "situacao",
                label: "Situação",
                emptyLabel: "Todas",
                options: PARTICIPATION_STATUSES.map((value) => ({ value, label: statusLabels[value] })),
              },
            ]}
            specials={
              (late > 0 || search.confirmar === "1") && (
                <AttentionLink
                  href={`/associados/formacao/previsao?${toggle}`}
                  active={search.confirmar === "1"}
                  icon={<IconCalendarQuestion />}
                  title="Cursos terminados e ações vencidas ainda sem dizer se aconteceram"
                >
                  {late} a confirmar
                </AttentionLink>
              )
            }
            grouping={{
              param: "agrupar",
              fallback: "mes",
              options: FORECAST_GROUPINGS.map((value) => ({ value, label: GROUPING_LABELS[value] })),
            }}
          />
        </TrainingHeader>
        <dl className="m-0 flex flex-wrap gap-x-6 gap-y-1 text-sm" aria-label={`Totais de ${year}`}>
          {PARTICIPATION_STATUSES.map((status) => (
            <div key={status} className="flex items-baseline gap-1.5">
              <dt className="text-muted-foreground">{statusLabels[status]}</dt>
              <dd className="m-0 num font-semibold">{totals[status]}</dd>
            </div>
          ))}
        </dl>
        <SectionCard aria-label={`Cursos e ações de ${year}`}>
          {shown.length ? (
            <ForecastTable
              groups={groupForecast(shown, by)}
              by={by}
              adults={adults}
              canEdit={canEdit}
              canOpenEvent={member.tasks.canRead}
              today={today}
              year={year}
            />
          ) : (
            <EmptyState
              title={rows.length ? "Nada com estes filtros." : `Nenhum curso ou ação em ${year}.`}
              description={
                rows.length
                  ? "Mude ou limpe os filtros para ver os demais."
                  : "Cursos vêm dos eventos das Ações marcados como curso de formação. Conclusões de nível e decisões entram por “Nova ação”."
              }
            />
          )}
        </SectionCard>
      </PageBody>
    </div>
  );
}
