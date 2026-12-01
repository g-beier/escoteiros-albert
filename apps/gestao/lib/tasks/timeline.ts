// Linha do tempo (aba Datas do Doc 04): colunas = semanas (segunda a domingo, rotuladas pelo sábado), linhas = órgãos.
// Cada evento ocupa da preparação (barra clara, com quem prepara) até o fim do evento; eventos que não se encostam
// dividem a mesma faixa, como na planilha. O período começa com uma margem em novembro do ano anterior (a transição).
// O mesmo cálculo desenha a tela e o PDF.

import { addDays, monthOf, weekday } from "@/lib/tasks/dates";
import { responsiblesLabel, shortTitle } from "@/lib/tasks/labels";
import type { EventRow, Organizer, PlanMonth, TaskRow } from "@/lib/tasks/model";

export type TimelineColumn = { saturday: string; month: string };

/** Sábado da semana (segunda a domingo) de uma data. */
export function saturdayOf(date: string): string {
  const day = weekday(date); // 0 = domingo
  return addDays(date, day === 0 ? -1 : 6 - day);
}

/** Primeiro dia mostrado: o menor entre o início do acompanhamento e 1º de novembro do ano anterior. */
export const timelineStart = (plan: { year: number; startsOn: string }) =>
  plan.startsOn < `${plan.year - 1}-11-01` ? plan.startsOn : `${plan.year - 1}-11-01`;

/**
 * Colunas da linha do tempo: uma por semana (segunda a domingo, rotulada pelo sábado), da semana do início
 * (`timelineStart`) até a última semana de dezembro. Semestre 1 = a margem + janeiro a junho; 2 = julho a dezembro.
 */
export function timelineColumns(plan: { year: number; startsOn: string }, half?: 1 | 2 | null): TimelineColumn[] {
  const { year } = plan;
  const first = saturdayOf(half === 2 ? `${year}-07-01` : timelineStart(plan));
  const last = saturdayOf(half === 1 ? `${year}-06-30` : `${year}-12-31`);
  // mês da coluna = o da quinta-feira (onde fica a maior parte da semana), sem sair do período mostrado
  const minMonth = monthOf(half === 2 ? `${year}-07-01` : timelineStart(plan));
  const maxMonth = half === 1 ? `${year}-06-01` : `${year}-12-01`;
  const columns: TimelineColumn[] = [];
  for (let d = first; d <= last; d = addDays(d, 7)) {
    const thursday = monthOf(addDays(d, -2));
    columns.push({ saturday: d, month: thursday < minMonth ? minMonth : thursday > maxMonth ? maxMonth : thursday });
  }
  return columns;
}

/** Primeiro e último dia cobertos pelas colunas (segunda da primeira semana, domingo da última). */
export function columnsRange(columns: TimelineColumn[]) {
  return { first: addDays(columns[0].saturday, -5), last: addDays(columns[columns.length - 1].saturday, 1) };
}

/** Meses do cabeçalho: cada mês com a primeira coluna e quantas colunas ocupa. */
export function monthSpans(columns: TimelineColumn[]) {
  const spans: { month: string; start: number; span: number }[] = [];
  columns.forEach((c, i) => {
    const last = spans[spans.length - 1];
    if (last && last.month === c.month) last.span += 1;
    else spans.push({ month: c.month, start: i, span: 1 });
  });
  return spans;
}

/** Coluna de uma data: a semana (segunda a domingo) que a contém; sábado e domingo ficam juntos. Fora = null. */
export function columnOf(columns: TimelineColumn[], date: string): number | null {
  if (columns.length === 0) return null;
  const { first, last } = columnsRange(columns);
  if (date < first || date > last) return null;
  const saturday = saturdayOf(date);
  return columns.findIndex((c) => c.saturday === saturday);
}

export type TimelineItem = {
  id: string;
  eventId: string;
  /** Nome curto do evento. */
  label: string;
  title: string;
  /** Quem prepara (nome curto), na barra clara. */
  prepLabel: string | null;
  /** Início da preparação (data), para o cartão do evento. */
  prepStartsOn: string | null;
  startsOn: string;
  endsOn: string | null;
  organizer: string;
  location: string | null;
  registrationUntil: string | null;
  link: string | null;
  /** Ação de preparação (link). */
  prepTaskId: string | null;
  /** Colunas (inclusive): início da preparação (ou do evento), início e fim do evento. */
  from: number;
  start: number;
  end: number;
  /** Até onde vai o nome do evento (pode passar do fim, como o texto que transborda na planilha). */
  labelEnd: number;
  /** Coluna do fim das inscrições, se cair no período. */
  registration: number | null;
  sectionIds: string[];
  highlight: boolean;
  /** O evento começa antes do período (barra cortada à esquerda). */
  clippedStart: boolean;
  clippedEnd: boolean;
};

export type TimelineRow = { organizer: Organizer; lanes: TimelineItem[][] };

/** Colunas que um nome ocupa (uma coluna de semana cabe uns 6 caracteres). */
export const labelColumns = (label: string) => Math.max(1, Math.ceil(label.length / 6));

/** Empacota em faixas: cada item entra na primeira faixa em que não encosta em outro (até onde vai o nome). */
export function packLanes<T extends { from: number; end: number; labelEnd?: number }>(items: T[]): T[][] {
  const lanes: T[][] = [];
  const reach = (i: T) => Math.max(i.end, i.labelEnd ?? i.end);
  const sorted = [...items].sort((a, b) => a.from - b.from || a.end - b.end);
  for (const item of sorted) {
    const lane = lanes.find((l) => reach(l[l.length - 1]) < item.from);
    if (lane) lane.push(item);
    else lanes.push([item]);
  }
  return lanes;
}

/**
 * Linhas da linha do tempo: um item por evento do período, com a preparação (a ação `preparacao` do evento que começa
 * mais cedo) e o fim das inscrições; agrupados por órgão, na ordem dos órgãos.
 */
export function timelineRows(input: {
  columns: TimelineColumn[];
  organizers: Organizer[];
  events: EventRow[];
  tasks: TaskRow[];
}): TimelineRow[] {
  const { columns, organizers, events, tasks } = input;
  if (columns.length === 0) return [];
  const { first: firstDay, last: lastDay } = columnsRange(columns);
  const preps = new Map<string, TaskRow>();
  for (const t of tasks) {
    if (t.kind !== "preparacao" || !t.eventId) continue;
    const current = preps.get(t.eventId);
    if (!current || (t.startsOn ?? "9999") < (current.startsOn ?? "9999")) preps.set(t.eventId, t);
  }
  const items = new Map<string, TimelineItem[]>();
  for (const e of events) {
    const endDate = e.endsOn ?? e.startsOn;
    if (endDate < firstDay || e.startsOn > lastDay) continue;
    const start = columnOf(columns, e.startsOn < firstDay ? firstDay : e.startsOn)!;
    const end = columnOf(columns, endDate > lastDay ? lastDay : endDate)!;
    const prep = preps.get(e.id);
    const prepStart = prep?.startsOn && prep.startsOn < e.startsOn ? prep.startsOn : null;
    const from = prepStart ? (columnOf(columns, prepStart < firstDay ? firstDay : prepStart) ?? start) : start;
    const item: TimelineItem = {
      id: e.id,
      eventId: e.id,
      label: shortTitle(e),
      title: e.title,
      prepLabel: prep ? responsiblesLabel(prep.responsibles) : null,
      prepStartsOn: prepStart,
      startsOn: e.startsOn,
      endsOn: e.endsOn,
      organizer: e.organizerName,
      location: e.location,
      registrationUntil: e.registrationUntil,
      link: e.link,
      prepTaskId: prep?.id ?? null,
      from: Math.min(from, start),
      start,
      end,
      labelEnd: Math.min(columns.length - 1, Math.max(end, start + labelColumns(shortTitle(e)) - 1)),
      registration: e.registrationUntil ? columnOf(columns, e.registrationUntil) : null,
      sectionIds: e.sectionIds,
      highlight: e.highlight,
      clippedStart: e.startsOn < firstDay,
      clippedEnd: endDate > lastDay,
    };
    items.set(e.organizerId, [...(items.get(e.organizerId) ?? []), item]);
  }
  return organizers
    .filter((o) => items.has(o.id))
    .map((organizer) => ({ organizer, lanes: packLanes(items.get(organizer.id) ?? []) }));
}

/** Faixa "Seção de serviço" e temas: um trecho por mês com a seção de serviço e o tema do mês. */
export function monthBands(columns: TimelineColumn[], months: PlanMonth[]) {
  const byMonth = new Map(months.map((m) => [m.month, m]));
  return monthSpans(columns).map((span) => ({ ...span, value: byMonth.get(span.month) ?? null }));
}
