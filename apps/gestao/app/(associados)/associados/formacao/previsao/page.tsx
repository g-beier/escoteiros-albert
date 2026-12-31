import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { PageBody } from "@geas/ui";
import { AttentionLink } from "@geas/ui/components/attention-link";
import { buttonVariants } from "@geas/ui/components/button";
import { EmptyState } from "@geas/ui/components/empty-state";
import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { IconAlertTriangle, IconCalendarQuestion } from "@tabler/icons-react";
import { AppHeader } from "@/components/associates/app-header";
import { EmptyCoursesTable } from "@/components/associates/training/empty-courses-table";
import { ForecastTable, LinkedDialog } from "@/components/associates/training/forecast-table";
import { TrainingFilters } from "@/components/associates/training/training-filters";
import { TrainingHeader } from "@/components/associates/training/training-header";
import { SetupNeeded } from "@/components/shell/setup-needed";
import { matchesQuery } from "@/lib/associates/list";
import { todayISO } from "@/lib/associates/model";
import {
  coursesWithoutPeople,
  FORECAST_GROUPINGS,
  forecastGrouping,
  groupForecast,
  PARTICIPATION_STATUSES,
  planRows,
  rowSearchText,
  statusLabels,
  statusTotals,
  trainingYearOf,
  yearRows,
} from "@/lib/associates/training";
import * as training from "@/lib/server/associates/training";
import { pageSession } from "@/lib/server/session";
import * as taskCatalog from "@/lib/server/tasks/catalog";
import { creatableKinds } from "@/lib/tasks/access";
import { FORECAST_GROUPING } from "@/lib/view-cookies";

export const metadata = { title: "Formação: previsão" };

type Search = {
  ano?: string;
  q?: string;
  situacao?: string;
  agrupar?: string;
  /** `marcar` = sem marca depois do mês; `conferir` = curso escolhido sem inscrição acompanhada. De todos os anos. */
  aviso?: string;
  /** Diálogo aberto pelo cartão do mês das Ações: a linha a planejar ou o adulto a atualizar. */
  planejar?: string;
  atualizar?: string;
};
const GROUPING_LABELS = { mes: "Mês", pessoa: "Pessoa", curso: "Curso" } as const;

/** Formação › Previsão (Doc 19): os cursos a escolher e a fazer e os níveis a concluir no ano, com as caixas da planilha. */
export default async function TrainingForecastPage({ searchParams }: { searchParams: Promise<Search> }) {
  const search = await searchParams;
  const { user, member } = await pageSession();
  if (!member) return <SetupNeeded email={user.email} />;
  if (!member.can("formacao:ver")) redirect("/associados");
  const { db, groupId } = member;
  const today = todayISO();
  const year = trainingYearOf(search.ano, today);
  const [adults, courses, plans] = await Promise.all([
    training.adults(db, groupId, today),
    training.courses(db, groupId),
    taskCatalog.plans(db, groupId),
  ]);
  // o curso é um evento das Ações: com o ano aprovado, só quem coordena eventos cadastra
  const plan = plans.find((p) => p.year === year);
  const createsCourse = creatableKinds(member, plan?.status ?? "rascunho").includes("evento");
  const canEdit = member.can("formacao:editar");
  const all = planRows(adults, courses, today);
  const rows = yearRows(all, year, today);
  const totals = statusTotals(rows);
  const late = all.filter((r) => r.late).length;
  const toReview = all.filter((r) => r.issue).length;
  const warning = search.aviso === "marcar" || search.aviso === "conferir" ? search.aviso : null;
  const shown = (warning ? all : rows).filter(
    (row) =>
      matchesQuery(rowSearchText(row), search.q ?? "") &&
      (!search.situacao || row.status === search.situacao) &&
      (warning !== "marcar" || row.late) &&
      (warning !== "conferir" || row.issue !== null),
  );
  const considered = new Set(all.flatMap((r) => [r.course, ...r.options].flatMap((c) => c?.id ?? [])));
  const empty = coursesWithoutPeople(
    courses.filter((c) => Number(c.startsOn.slice(0, 4)) === year && !considered.has(c.id)),
  );
  const by = forecastGrouping(search.agrupar ?? (await cookies()).get(FORECAST_GROUPING.name)?.value);
  const special = (value: "marcar" | "conferir") => {
    const next = new URLSearchParams(
      (["ano", "q", "situacao", "agrupar"] as const).flatMap((key) => (search[key] ? [[key, search[key]]] : [])),
    );
    if (warning !== value) next.set("aviso", value);
    return `/associados/formacao/previsao?${next}`;
  };
  const editing = (id: string | undefined) => (canEdit && id ? id : null);
  const planning = all.find((r) => r.key === editing(search.planejar) && r.needs.some((n) => !n.done)) ?? null;
  const updating = adults.find((a) => a.id === editing(search.atualizar)) ?? null;

  return (
    <div className="shell">
      <AppHeader current="/associados/formacao/previsao" member={member} />
      <PageBody>
        <TrainingHeader
          current="previsao"
          member={member}
          year={year}
          today={today}
          search={search}
          actions={
            createsCourse && (
              <Link
                href={`/acoes/eventos?ano=${year}`}
                className={buttonVariants({ variant: "outline", size: "lg" })}
                title="O curso é um evento das Ações: cadastre lá, com o órgão Cursos"
              >
                Cadastrar curso em Ações
              </Link>
            )
          }
        >
          <TrainingFilters
            clearable={["q", "situacao", "aviso"]}
            searchLabel="Buscar por pessoa, curso ou nível"
            selects={[
              {
                param: "situacao",
                label: "Situação",
                emptyLabel: "Todas",
                options: PARTICIPATION_STATUSES.map((value) => ({ value, label: statusLabels[value] })),
              },
            ]}
            specials={
              <>
                {(late > 0 || warning === "marcar") && (
                  <AttentionLink
                    href={special("marcar")}
                    active={warning === "marcar"}
                    icon={<IconCalendarQuestion />}
                    title="O mês, o curso ou o prazo (de escolha ou das inscrições) passou e nada foi marcado, em qualquer ano"
                  >
                    {late} sem marca
                  </AttentionLink>
                )}
                {(toReview > 0 || warning === "conferir") && (
                  <AttentionLink
                    href={special("conferir")}
                    active={warning === "conferir"}
                    icon={<IconAlertTriangle />}
                    title="Curso escolhido sem acompanhamento das inscrições em Ações, ou pessoa fora da lista"
                  >
                    {toReview} {toReview === 1 ? "inscrição a conferir" : "inscrições a conferir"}
                  </AttentionLink>
                )}
              </>
            }
            grouping={{
              param: "agrupar",
              value: by,
              cookie: FORECAST_GROUPING,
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
        <SectionCard aria-label={`Previsão de ${year}`}>
          {shown.length ? (
            <ForecastTable
              groups={groupForecast(shown, by, year)}
              by={by}
              adults={adults}
              courses={courses}
              userId={member.user.id}
              canEdit={canEdit}
              canOpenEvent={member.can("acoes:ver")}
              today={today}
              year={year}
            />
          ) : (
            <EmptyState
              art={rows.length ? "filtered" : "start"}
              title={
                rows.length
                  ? "Nada com estes filtros."
                  : empty.length
                    ? `Ninguém previsto em ${year}.`
                    : `Nada previsto em ${year}.`
              }
              description={
                rows.length
                  ? "Mude ou limpe os filtros para ver os demais."
                  : "As linhas vêm das necessidades de cada adulto (aba Adultos) e de quem está nos cursos cadastrados em Ações."
              }
            />
          )}
        </SectionCard>
        {empty.length > 0 && (
          <SectionCard aria-labelledby="courses-without-people">
            <SectionHeader
              titleId="courses-without-people"
              title="Cursos sem ninguém previsto"
              description="Escolha no evento, em Ações, quem vai se inscrever; as pessoas aparecem na lista acima."
            />
            <EmptyCoursesTable courses={empty} year={year} today={today} canOpenEvent={member.can("acoes:ver")} />
          </SectionCard>
        )}
        <LinkedDialog row={planning} adult={updating} adults={adults} courses={courses} today={today} />
      </PageBody>
    </div>
  );
}
