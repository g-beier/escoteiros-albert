import { shortPersonName, upperCaseName } from "@geas/ui/lib/text";
import { formatCents } from "@/lib/format";
import type { ScoutBranch } from "./model";
import {
  courseDates,
  forecastRows,
  groupByAdvisor,
  groupForecast,
  investment,
  issueLabels,
  lacksAdvisor,
  lineLabel,
  needColumn,
  needLabel,
  priceLabel,
  situationLabel,
  statusLabels,
  type TrainingAction,
  type TrainingAdult,
  type TrainingCourse,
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
export type TrainingReport = {
  year: number;
  advisors: { key: string; title: string; note: string | null; adults: AdultReportRow[] }[];
  forecast: {
    key: string;
    title: string;
    rows: {
      key: string;
      when: string;
      pending: boolean;
      name: string;
      what: string;
      status: string;
      reason: string | null;
    }[];
  }[];
  investment: {
    groups: {
      key: string;
      label: string;
      funded: number;
      total: string;
      courses: {
        id: string;
        title: string;
        dates: string;
        people: { name: string; funded: boolean }[];
        price: string;
        funded: number;
        total: string;
      }[];
    }[];
    funded: number;
    total: string;
    missingPrice: number;
  };
};

export function buildTrainingReport({
  year,
  adults,
  courses,
  actions,
  today,
}: {
  year: number;
  adults: TrainingAdult[];
  courses: TrainingCourse[];
  actions: TrainingAction[];
  today: string;
}): TrainingReport {
  const money = investment(courses);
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
    forecast: groupForecast(forecastRows(courses, actions, today), "mes").map((group) => ({
      key: group.key,
      title: group.title,
      rows: group.rows.map((row) => ({
        key: row.key,
        when: row.type === "curso" ? courseDates(row.course, year) : "",
        pending: row.type === "curso" && (row.course.datePending || row.course.alternatives.length > 0),
        name: upperCaseName(row.name),
        what: row.type === "curso" ? row.course.title : row.action.title,
        status: row.type === "curso" && row.course.canceled ? "Curso cancelado" : statusLabels[row.status],
        reason: row.reason,
      })),
    })),
    investment: {
      groups: money.groups.map((group) => ({
        key: group.key,
        label: group.label,
        funded: group.funded,
        total: formatCents(group.totalCents),
        courses: group.courses.map(({ course, people, funded, totalCents }) => ({
          id: course.id,
          title: course.title,
          dates: courseDates(course, year),
          people: people.map((p) => ({ name: shortPersonName(p.name, p.nickname), funded: p.funded })),
          price: priceLabel(course.priceCents),
          funded,
          total: totalCents === null ? "sem valor" : formatCents(totalCents),
        })),
      })),
      funded: money.funded,
      total: formatCents(money.totalCents),
      missingPrice: money.missingPrice,
    },
  };
}
