// Linha do tempo (aba Datas do Doc 04): colunas = sábados (cada data vai para o sábado mais próximo), linhas = órgãos.
// Cada evento ocupa da preparação (barra clara, com quem prepara) até o fim do evento; eventos que não se encostam
// dividem a mesma faixa, como na planilha. O período começa com uma margem em novembro do ano anterior (a transição).
// O mesmo cálculo desenha a tela e o PDF.

import { addDays, addMonths, calendarDays, monthOf, weekday } from "@/lib/tasks/dates";
import { responsiblesLabel, shortTitle } from "@/lib/tasks/labels";
import type { EventRow, Organizer, PlanMonth, TaskRow } from "@/lib/tasks/model";

export type TimelineColumn = { saturday: string; month: string };

/**
 * Sábado mais próximo de uma data, como na planilha (Dia do Fundador, segunda 22.2, fica no sábado 20.2): domingo a
 * terça vão para o sábado anterior; quarta a sexta, para o seguinte. Nunca empata (a semana tem 7 dias).
 */
export function saturdayOf(date: string): string {
  const day = weekday(date); // 0 = domingo
  return addDays(date, day <= 2 ? -(day + 1) : 6 - day);
}

/** Primeiro dia mostrado: o menor entre o início do acompanhamento e 1º de novembro do ano anterior. */
export const timelineStart = (plan: { year: number; startsOn: string }) =>
  plan.startsOn < `${plan.year - 1}-11-01` ? plan.startsOn : `${plan.year - 1}-11-01`;

/**
 * Colunas da linha do tempo: um sábado por coluna, do primeiro sábado do mês do início (`timelineStart`) ao último de
 * dezembro, cada um no cabeçalho do próprio mês (31.10 nunca aparece em novembro). Semestre 1 = a margem + janeiro a
 * junho; 2 = julho a dezembro.
 */
export function timelineColumns(plan: { year: number; startsOn: string }, half?: 1 | 2 | null): TimelineColumn[] {
  const { year } = plan;
  const start = half === 2 ? `${year}-07-01` : monthOf(timelineStart(plan));
  const end = half === 1 ? `${year}-06-30` : `${year}-12-31`;
  let first = start;
  while (weekday(first) !== 6) first = addDays(first, 1);
  const columns: TimelineColumn[] = [];
  for (let d = first; d <= end; d = addDays(d, 7)) columns.push({ saturday: d, month: monthOf(d) });
  return columns;
}

/** Primeiro e último dia do período das colunas: do 1º dia do primeiro mês ao último dia do último mês. */
export function columnsRange(columns: TimelineColumn[]) {
  return { first: columns[0].month, last: addDays(addMonths(columns[columns.length - 1].month, 1), -1) };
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

/**
 * Coluna de uma data: a do sábado mais próximo (sábado e domingo ficam juntos). Nas bordas do período, quando o sábado
 * mais próximo é de outro mês fora dele (domingo 1º.11 → 31.10), fica na primeira (ou na última) coluna. Fora = null.
 */
export function columnOf(columns: TimelineColumn[], date: string): number | null {
  if (columns.length === 0) return null;
  const { first, last } = columnsRange(columns);
  if (date < first || date > last) return null;
  const saturday = saturdayOf(date);
  if (saturday < columns[0].saturday) return 0;
  if (saturday > columns[columns.length - 1].saturday) return columns.length - 1;
  return columns.findIndex((c) => c.saturday === saturday);
}

export type TimelineItem = {
  id: string;
  eventId: string;
  /** Nome no calendário: os dias quando não é só o sábado da coluna ("20-22 - AGG"), e o nome curto do evento. */
  label: string;
  /** Os dias do rótulo ("29", "20-22", "29.4-20.5"), vazio para um dia no próprio sábado. */
  days: string;
  /**
   * Bloco colorido (e barra da preparação) ou só o texto: Datas especiais nunca são pintadas, nem eventos de outros
   * órgãos sem ação (o grupo não terá inscritos), como na planilha.
   */
  painted: boolean;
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
  /**
   * Onde começa o nome do evento: o início dele ou, se o nome não cabe nas semanas do evento, antes, por cima da
   * preparação (o nome fica alinhado à direita, na data; o bloco colorido continua só nas semanas do evento).
   */
  blockStart: number;
  /** Evento de outro órgão (a aba "Outros órgãos" em Eventos). */
  external: boolean;
  /** Já passou (tachado), exceto datas comemorativas. */
  struck: boolean;
  /** Asteriscos que levam às ações do mês ligadas ao evento ("*", "**"…), ou vazio. */
  mark: string;
  /** Coluna do fim das inscrições, se cair no período. */
  registration: number | null;
  sectionIds: string[];
  highlight: boolean;
  /** O evento começa antes do período (barra cortada à esquerda). */
  clippedStart: boolean;
  clippedEnd: boolean;
};

export type TimelineRow = { organizer: Organizer; lanes: TimelineItem[][] };

/** Colunas que um nome ocupa (uma coluna de semana cabe uns 10 caracteres, como no Doc 04). */
export const labelColumns = (label: string) => Math.max(1, Math.ceil(label.length / 10));

/** Empacota em faixas: cada item entra na primeira faixa em que não encosta em outro. */
export function packLanes<T extends { from: number; end: number }>(items: T[]): T[][] {
  const lanes: T[][] = [];
  const sorted = [...items].sort((a, b) => a.from - b.from || a.end - b.end);
  for (const item of sorted) {
    const lane = lanes.find((l) => l[l.length - 1].end < item.from);
    if (lane) lane.push(item);
    else lanes.push([item]);
  }
  return lanes;
}

/**
 * Linhas da linha do tempo: um item por evento do período, com a preparação (o início da ação do evento; havendo mais
 * de uma, a que começa mais cedo) e o fim das inscrições; agrupados por órgão, na ordem dos órgãos.
 */
export function timelineRows(input: {
  columns: TimelineColumn[];
  organizers: Organizer[];
  events: EventRow[];
  tasks: TaskRow[];
  /** Hoje (tachar o que passou); sem hoje, nada é tachado. */
  today?: string;
  /** Asteriscos por evento (`monthNotes`). */
  marks?: Map<string, string>;
}): TimelineRow[] {
  const { columns, organizers, events, tasks, today } = input;
  const commemorative = new Set(organizers.filter((o) => o.commemorative).map((o) => o.id));
  if (columns.length === 0) return [];
  const { first: firstDay, last: lastDay } = columnsRange(columns);
  const preps = new Map<string, TaskRow>();
  for (const t of tasks) {
    if (t.kind !== "evento" || !t.eventId) continue;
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
    const days = calendarDays(e.startsOn, e.endsOn);
    const label = days ? `${days} - ${shortTitle(e)}` : shortTitle(e);
    const item: TimelineItem = {
      id: e.id,
      eventId: e.id,
      label,
      days,
      painted: !commemorative.has(e.organizerId) && !(e.external && !prep),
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
      from: Math.min(from, start, Math.max(0, end - labelColumns(label) + 1)),
      start,
      end,
      blockStart: Math.min(start, Math.max(0, end - labelColumns(label) + 1)),
      external: e.external,
      struck: !!today && endDate < today && !commemorative.has(e.organizerId),
      mark: input.marks?.get(e.id) ?? "",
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

/** O mês já passou inteiro: o nome dele fica tachado (nada mais dele está por vir). */
export const monthStruck = (month: string, today: string) => month < monthOf(today);

export type MonthNote = {
  taskId: string;
  /** "*", "**"… quando a nota é de um evento do calendário; vazio nas ações do mês. */
  mark: string;
  title: string;
  /** "Resp.: DME e chefias". */
  responsible: string;
  /** Indicadores: "(127-128-129)". */
  origin: string;
  struck: boolean;
};

/**
 * Faixa "Ações do mês" (rodapé de cada mês, como a planilha): as ações a fazer dentro do mês (prazo "no mês") e, para
 * os eventos do mês com ações ligadas que têm indicador, a referência com asteriscos ("*", "**"…). Devolve as notas
 * por mês (1º dia) e o asterisco de cada evento.
 */
export function monthNotes(input: {
  months: string[];
  events: EventRow[];
  tasks: TaskRow[];
  today: string;
  label: (task: TaskRow) => { responsible: string; origin: string };
  done?: (task: TaskRow) => boolean;
}): { notes: Map<string, MonthNote[]>; marks: Map<string, string> } {
  const notes = new Map<string, MonthNote[]>();
  const marks = new Map<string, string>();
  const inMonths = new Set(input.months);
  for (const month of input.months) notes.set(month, []);
  // eventos do mês com ações ligadas que têm indicador
  const byEvent = new Map<string, TaskRow[]>();
  for (const t of input.tasks)
    if (t.eventId && t.origins.some((o) => o.kind === "indicador"))
      byEvent.set(t.eventId, [...(byEvent.get(t.eventId) ?? []), t]);
  const counter = new Map<string, number>();
  for (const e of [...input.events].sort((a, b) => a.startsOn.localeCompare(b.startsOn))) {
    const month = monthOf(e.startsOn);
    const linked = byEvent.get(e.id);
    if (!linked || !inMonths.has(month)) continue;
    const n = (counter.get(month) ?? 0) + 1;
    counter.set(month, n);
    const mark = "*".repeat(n);
    marks.set(e.id, mark);
    for (const t of linked) {
      const { responsible, origin } = input.label(t);
      notes.get(month)!.push({
        taskId: t.id,
        mark,
        title: t.title,
        responsible,
        origin,
        struck: (e.endsOn ?? e.startsOn) < input.today,
      });
    }
  }
  // ações do mês (sem data fixa, dentro do mês)
  for (const t of input.tasks) {
    if (t.dueKind !== "mes" || !t.dueOn) continue;
    const month = monthOf(t.dueOn);
    if (!inMonths.has(month)) continue;
    const { responsible, origin } = input.label(t);
    notes.get(month)!.push({
      taskId: t.id,
      mark: "",
      title: t.title,
      responsible,
      origin,
      struck: t.dueOn < input.today || !!input.done?.(t),
    });
  }
  return { notes, marks };
}
