import { shortPersonName, upperCaseName } from "@geas/ui/lib/text";
import { formatCents, dateBR, monthYearBR } from "@/lib/format";
import { monthTitle } from "@/lib/tasks/dates";
import type { ScoutBranch } from "./model";
import {
  courseDates,
  groupByAdvisor,
  groupForecast,
  investment,
  issueLabels,
  lacksAdvisor,
  lineLabel,
  needColumn,
  needLabel,
  planRows,
  priceLabel,
  situationLabel,
  statusLabels,
  type MonthRows,
  type PlanRow,
  type TrainingAdult,
  type TrainingCourse,
  yearRows,
} from "./training";

// Conteúdo do Doc 19 (Plano de formação de adultos) em PDF: textos prontos, só dados (o PDF é gerado numa worker).

export type ReportNeed = { text: string; done: boolean };
export type AdultReportRow = {
  id: string;
  name: string;
  /** Avisos do APF desta pessoa (sem "sem APF", que é a própria faixa). */
  issues: string[];
  lines: { label: string; situation: string; branch: ScoutBranch | null }[];
  /** Preliminar, Intermediário, Avançado e outros (cursos), como nas colunas da planilha. */
  needs: ReportNeed[][];
};
export type ForecastReportRow = {
  key: string;
  when: string;
  pending: boolean;
  name: string;
  what: string;
  /** Caixas: null = não se aplica (só curso tem inscrição). */
  enrolled: boolean | null;
  done: boolean;
  /** Curso cancelado, ou não realizado e por quê. */
  note: string | null;
};
export type TrainingReport = {
  year: number;
  advisors: { key: string; title: string; note: string | null; adults: AdultReportRow[] }[];
  forecast: {
    key: string;
    title: string;
    rows: ForecastReportRow[];
  }[];
  investment: {
    courses: {
      id: string;
      title: string;
      dates: string;
      people: { name: string; funded: boolean }[];
      price: string;
      funded: number;
      total: string;
    }[];
    funded: number;
    total: string;
    missingPrice: number;
  };
};

const forecastRow = (row: PlanRow, year: number): ForecastReportRow => ({
  key: row.key,
  when: row.course ? courseDates(row.course, year) : row.month ? monthYearBR(row.month) : "",
  pending: row.course !== null && (row.course.datePending || row.course.alternatives.length > 0),
  name: upperCaseName(row.name),
  what: row.text,
  enrolled: row.course ? row.status === "inscrito" || row.status === "realizado" : null,
  done: row.status === "realizado",
  note: row.course?.canceled
    ? "Curso cancelado"
    : row.status === "nao_realizado"
      ? [statusLabels.nao_realizado, row.reason].filter(Boolean).join(": ")
      : row.deadline
        ? `${row.course ? "Inscrever" : "Escolher"} até ${dateBR(row.deadline)}`
        : null,
});

/** Plano de formação no PDF do mês das Ações: o que ficou em aberto e o que é do mês. */
export type TrainingSection = { groups: { key: string; title: string; rows: ForecastReportRow[] }[] };
export function trainingSection(rows: MonthRows, month: string): TrainingSection {
  const year = Number(month.slice(0, 4));
  return {
    groups: [
      { key: "carried", title: "Em aberto de meses anteriores", rows: rows.carried },
      { key: "current", title: monthTitle(month), rows: rows.current },
    ]
      .filter((group) => group.rows.length > 0)
      .map((group) => ({ ...group, rows: group.rows.map((row) => forecastRow(row, year)) })),
  };
}

export function buildTrainingReport({
  year,
  adults,
  courses,
  today,
}: {
  year: number;
  adults: TrainingAdult[];
  /** De todos os anos: a previsão traz o que ficou em aberto. */
  courses: TrainingCourse[];
  today: string;
}): TrainingReport {
  const money = investment(courses.filter((c) => Number(c.startsOn.slice(0, 4)) === year));
  return {
    year,
    advisors: groupByAdvisor(adults).map((group) => ({
      key: group.advisor?.id ?? "sem",
      title: group.advisor ? `APF: ${upperCaseName(group.advisor.name)}` : "Sem APF",
      note: group.advisor
        ? `${group.adults.length} ${group.adults.length === 1 ? "assessorando" : "assessorandos"}`
        : null,
      adults: group.adults.map(({ adult, issues }) => ({
        id: adult.id,
        name: upperCaseName(adult.name),
        issues: issues.filter((issue) => !lacksAdvisor([issue])).map((issue) => issueLabels[issue]),
        lines: adult.lines.map((l) => ({ label: lineLabel(l), situation: situationLabel(l), branch: l.branch })),
        needs: [1, 2, 3, 0].map((column) =>
          adult.needs
            .filter((need) => needColumn(need) === column)
            .map((need) => ({ text: needLabel(need), done: need.done })),
        ),
      })),
    })),
    forecast: groupForecast(yearRows(planRows(adults, courses, today), year, today), "mes", year).map((group) => ({
      key: group.key,
      title: group.title,
      rows: group.rows.map((row) => forecastRow(row, year)),
    })),
    investment: {
      courses: money.courses.map(({ course, people, funded, totalCents }) => ({
        id: course.id,
        title: course.title,
        dates: courseDates(course, year),
        people: people.map((p) => ({ name: shortPersonName(p.name, p.nickname), funded: p.funded })),
        price: priceLabel(course.priceCents),
        funded,
        total: totalCents === null ? "sem valor" : formatCents(totalCents),
      })),
      funded: money.funded,
      total: formatCents(money.totalCents),
      missingPrice: money.missingPrice,
    },
  };
}
