import { Link } from "@geas/ui/components/link";
import { SectionCard, SectionHeader } from "@geas/ui/components/section-card";
import { upperCaseName } from "@geas/ui/lib/text";
import { IconArrowRight } from "@tabler/icons-react";
import {
  advisorIssues,
  courseDates,
  inPlan,
  statusLabels,
  type ForecastRow,
  type TrainingAdult,
} from "@/lib/associates/training";
import { MONTHS_SHORT } from "@/lib/format";
import { IssueBadges, LinesText, NeedsText } from "./training-text";

/** Formação na ficha do adulto, só para ver: APF, assessorandos, situação, necessidades e o que há no ano. */
export function TrainingCard({
  adult,
  all,
  rows,
  year,
}: {
  adult: TrainingAdult;
  all: TrainingAdult[];
  rows: ForecastRow[];
  year: number;
}) {
  const byId = new Map(all.map((a) => [a.id, a]));
  const advisor = adult.advisorId ? byId.get(adult.advisorId) : undefined;
  const advisees = all.filter((a) => a.advisorId === adult.id && inPlan(a));
  const person = (p: TrainingAdult) => (
    <Link key={p.id} href={`/associados/${p.id}`} className="font-medium text-primary hover:underline">
      {upperCaseName(p.name)}
    </Link>
  );
  return (
    <SectionCard aria-labelledby="training-card-title">
      <SectionHeader title="Formação" titleId="training-card-title">
        <Link
          href={`/associados/formacao/adultos?q=${encodeURIComponent(adult.name)}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          Abrir em Formação <IconArrowRight className="size-3.5" aria-hidden />
        </Link>
      </SectionHeader>
      <dl className="m-0 grid gap-x-6 gap-y-4 px-4 py-4 text-sm sm:grid-cols-2 [&_dd]:m-0 [&_dt]:mb-0.5 [&_dt]:text-xs [&_dt]:text-muted-foreground">
        <div>
          <dt>Assessor Pessoal de Formação (APF)</dt>
          <dd className="flex flex-wrap items-center gap-2">
            {advisor && person(advisor)}
            <IssueBadges issues={advisorIssues(adult, byId)} />
          </dd>
        </div>
        {advisees.length > 0 && (
          <div>
            <dt>Assessorandos ({advisees.length})</dt>
            <dd className="grid justify-items-start gap-0.5">{advisees.map(person)}</dd>
          </div>
        )}
        <div>
          <dt>Situação formativa</dt>
          <dd>
            <LinesText lines={adult.lines} />
          </dd>
        </div>
        <div>
          <dt>Necessidades</dt>
          <dd>
            <NeedsText needs={adult.needs} />
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt>Cursos e ações em {year}</dt>
          <dd>
            {rows.length ? (
              <ul className="m-0 grid list-none gap-1 p-0">
                {rows.map((row) => (
                  <li key={row.key} className="flex flex-wrap gap-x-3">
                    <span className="w-24 num text-muted-foreground">
                      {row.type === "curso"
                        ? courseDates(row.course, year)
                        : row.month
                          ? MONTHS_SHORT[row.month - 1]
                          : "sem mês"}
                    </span>
                    <span className="min-w-0 flex-1">{row.type === "curso" ? row.course.title : row.action.title}</span>
                    <span className="text-muted-foreground">
                      {row.type === "curso" && row.course.canceled ? "Curso cancelado" : statusLabels[row.status]}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-muted-foreground">Nada previsto.</span>
            )}
          </dd>
        </div>
      </dl>
    </SectionCard>
  );
}
