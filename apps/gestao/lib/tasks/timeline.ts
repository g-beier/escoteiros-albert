// Linha do tempo (aba Datas do Doc 04): colunas = sábados (cada data vai para o sábado mais próximo), linhas = órgãos.
// Cada evento ocupa só a semana em que começa, com a preparação (faixa desbotada) antes dele; eventos que não se
// encostam dividem a mesma linha, como na planilha. O período começa com uma margem em novembro do ano anterior (a
// transição). O mesmo cálculo desenha a tela (semanas largas, nome cortado com reticências) e o PDF (semanas estreitas,
// `wideNames`: o nome avança para a esquerda).

import { addDays, addMonths, dayMonth, monthOf, rangeDays, weekday } from "@/lib/tasks/dates";
import { FILL_COLOR_HEX as AREA_COLOR_FILL } from "@geas/ui/lib/fill-colors";
import {
  originsLabel,
  resolveService,
  responsiblesLabel,
  eventFill,
  sectionFill,
  shortTitle,
  taskFill,
  type ServiceResolver,
} from "@/lib/tasks/labels";
import {
  taskPendingFields,
  type DateOption,
  type EventPart,
  type EventRow,
  type Organizer,
  type PendingField,
  type PlanMonth,
  type Responsible,
  type TaskRow,
} from "@/lib/tasks/model";
import { closedAs, TASK_STATE_LABELS, type TaskState } from "@/lib/tasks/periods";

/** Medidas da grade na tela (px): a semana, como na planilha do grupo, e a coluna dos órgãos. */
export const WEEK_WIDTH = 190;
export const LABEL_WIDTH = 150;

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
  /** Nome no calendário: os dias e o nome curto do evento ("20-22 – AGG"). */
  label: string;
  /** Os dias do rótulo, sempre presentes ("13", "20-22", "29.4-20.5", "17 ou 18"). */
  days: string;
  /** Nome curto (ou o nome, sem ele), sem os dias. */
  name: string;
  /**
   * Bloco colorido (e faixa da preparação) ou só o texto: Datas especiais nunca são pintadas, nem eventos de outros
   * órgãos sem ação (o grupo não terá inscritos), como na planilha.
   */
  painted: boolean;
  /**
   * Cor do bloco e da preparação (só vale onde `painted`): a escolhida no evento, senão a do responsável pela ação do
   * evento, senão a da primeira seção, senão azul.
   */
  fill: string;
  title: string;
  /** Quem responde pela preparação (nomes curtos), na faixa dela. */
  prepLabel: string | null;
  /** Os responsáveis, para o cartão mostrar os nomes. */
  responsibles: Responsible[];
  /** Início da preparação (data), para o cartão do evento. */
  prepStartsOn: string | null;
  /** A faixa da preparação aparece: item pintado, com preparação começando semanas antes, e sem ocultá-la. */
  hasPrep: boolean;
  /** Origem da ação do evento ("(127-128) · Calendário"), para o cartão. */
  origin: string;
  startsOn: string;
  endsOn: string | null;
  organizer: string;
  location: string | null;
  /** Tema do evento, para o cartão. */
  theme: string | null;
  registrationUntil: string | null;
  link: string | null;
  /** Ação de preparação (link). */
  prepTaskId: string | null;
  /** Títulos das outras ações vinculadas ao evento, para o cartão; a janela de acompanhamento mostra todas. */
  linkedActions: string[];
  /** Comentários do evento, para o cartão. */
  comments: number;
  /** Datas alternativas do evento ("17 ou 24"), para o cartão. */
  alternatives: DateOption[];
  /** Colunas (inclusive): início da preparação (ou do evento), início do evento e fim da peça (partes e alternativas). */
  from: number;
  start: number;
  end: number;
  /** Partes EAD / Presencial (para o cartão). */
  parts: EventPart[];
  /** Blocos das partes depois da primeira (a primeira é o bloco do evento): a semana, o texto e onde ele começa. */
  partSpans: { start: number; days: string; textStart: number }[];
  /** Colunas realmente ocupadas, para encaixar nas linhas: os vãos ficam livres para outros eventos do mesmo órgão. */
  segments: [number, number][];
  /** Datas alternativas em outras semanas: um bloco desbotado por semana ("ou 23-24"). A da semana do início vai nos
   * dias do nome ("17 ou 18"). */
  alternativeSpans: { start: number; days: string }[];
  /** Onde começa o nome: a semana do evento ou, com `wideNames`, antes dela, por cima da preparação. */
  blockStart: number;
  /** Evento de outro órgão (a aba "Outros órgãos" em Eventos). */
  external: boolean;
  /** Cancelado: cinza, tachado, sem a faixa da preparação e nas últimas linhas do órgão. */
  cancelled: boolean;
  /** Já passou, exceto datas comemorativas, ou cancelado: tachado. */
  struck: boolean;
  /** Prazo de inscrição ("inscr. até 3.1"), na faixa da preparação; vazio sem prazo ou depois que ele passou. */
  registrationLabel: string;
  sectionIds: string[];
  /** Evento do supersábado do mês: o nome vai no destaque da linha dos sábados. */
  superSaturday: boolean;
  /** Data especial marcada como feriado. */
  holiday: boolean;
  /** Campos a definir do evento e da ação dele: só eles em vermelho (data = os dias; responsável = quem prepara). */
  pending: PendingField[];
};

export type TimelineRow = { organizer: Organizer; lanes: TimelineItem[][] };

/** Semanas que um nome ocupa no PDF (cada uma cabe uns 8 caracteres e meio; 2 de folga para as margens). */
export const labelColumns = (label: string) => Math.max(1, Math.ceil((label.length + 2) / 8.5));

/** Empacota em faixas: cada item entra na primeira faixa em que não encosta em outro. */
export function packLanes<T extends { from: number; end: number; segments?: [number, number][] }>(items: T[]): T[][] {
  const lanes: { items: T[]; taken: [number, number][] }[] = [];
  const sorted = [...items].sort((a, b) => a.from - b.from || a.end - b.end);
  // colunas que o item ocupa de fato: um evento só texto ocupa só os textos, e os vãos ficam livres
  const segmentsOf = (item: T) => item.segments ?? [[item.from, item.end] as [number, number]];
  const hits = (a: [number, number], b: [number, number]) => a[0] <= b[1] && b[0] <= a[1];
  for (const item of sorted) {
    const segments = segmentsOf(item);
    const lane = lanes.find((l) => !segments.some((s) => l.taken.some((t) => hits(s, t))));
    if (lane) {
      lane.items.push(item);
      lane.taken.push(...segments);
    } else lanes.push({ items: [item], taken: [...segments] });
  }
  return lanes.map((l) => l.items);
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
  /** Ramo de uma seção (cor de áreas de seção e de seções); sem ele, azul. */
  branchOf?: (sectionId: string) => string | null;
  scouterBranchOf?: (associateId: string) => string | null;
  /** Sem a faixa da preparação: cada evento ocupa só o próprio nome e os órgãos ficam com menos linhas. */
  hidePreparation?: boolean;
  /** Área da seção de serviço do mês (responsável "Seção de serviço"). */
  service?: ServiceResolver;
  /** PDF: a semana é estreita, então o nome avança para a esquerda e conta no espaço do evento. */
  wideNames?: boolean;
}): TimelineRow[] {
  const branchOf = input.branchOf ?? (() => null);
  const scouterBranchOf = input.scouterBranchOf ?? (() => null);
  const { columns, organizers, events, tasks, today } = input;
  const commemorative = new Set(organizers.filter((o) => o.commemorative).map((o) => o.id));
  if (columns.length === 0) return [];
  const { first: firstDay, last: lastDay } = columnsRange(columns);
  const preps = new Map<string, TaskRow>();
  const linked = new Map<string, string[]>();
  for (const t of tasks) {
    if (!t.eventId) continue;
    if (t.kind !== "evento") {
      linked.set(t.eventId, [...(linked.get(t.eventId) ?? []), t.title]);
      continue;
    }
    const current = preps.get(t.eventId);
    if (!current || (t.startsOn ?? "9999") < (current.startsOn ?? "9999")) preps.set(t.eventId, t);
  }
  const items = new Map<string, TimelineItem[]>();
  const clampColumn = (date: string) =>
    columnOf(columns, date < firstDay ? firstDay : date > lastDay ? lastDay : date)!;
  for (const e of events) {
    const alternatives = e.alternatives ?? [];
    const options = [{ startsOn: e.startsOn, endsOn: e.endsOn }, ...alternatives];
    const endDate = options.reduce((max, o) => ((o.endsOn ?? o.startsOn) > max ? (o.endsOn ?? o.startsOn) : max), "");
    if (endDate < firstDay || e.startsOn > lastDay) continue;
    const start = clampColumn(e.startsOn);
    const inPeriod = alternatives
      .filter((a) => (a.endsOn ?? a.startsOn) >= firstDay && a.startsOn <= lastDay)
      .map((a) => ({ ...a, column: clampColumn(a.startsOn) }));
    // a alternativa na semana do início vai nos dias do nome; as outras, uma por semana: "ou 27, 28, 29"
    const together = inPeriod.filter((a) => a.column === start);
    const alternativeSpans: TimelineItem["alternativeSpans"] = [];
    for (const a of inPeriod.filter((x) => x.column > start).sort((x, y) => x.startsOn.localeCompare(y.startsOn))) {
      const last = alternativeSpans.at(-1);
      const days = rangeDays(a.startsOn, a.endsOn);
      if (last?.start === a.column) last.days += `, ${days}`;
      else alternativeSpans.push({ start: a.column, days: `ou ${days}` });
    }
    // partes EAD / Presencial: um bloco na semana em que cada uma começa; a modalidade fica no cartão e nas listas
    const partGroups: { start: number; days: string }[] = [];
    for (const part of [...(e.parts ?? [])]
      .filter((x) => (x.endsOn ?? x.startsOn) >= firstDay && x.startsOn <= lastDay)
      .sort((x, y) => x.startsOn.localeCompare(y.startsOn))) {
      const column = clampColumn(part.startsOn);
      const days = rangeDays(part.startsOn, part.endsOn);
      const last = partGroups.at(-1);
      if (last?.start === column) last.days += ` · ${days}`;
      else partGroups.push({ start: column, days });
    }
    const cancelled = e.outcome === "cancelado";
    const name = shortTitle(e);
    // só no PDF o texto avança para a esquerda; o de uma parte não passa do bloco anterior
    const textStart = (column: number, text: string, min: number) =>
      input.wideNames ? Math.min(column, Math.max(min, column - labelColumns(text) + 1)) : column;
    const partSpans = partGroups.slice(1).map((g, index) => ({
      ...g,
      textStart: textStart(g.start, `${g.days} – ${name}`, partGroups[index].start + 1),
    }));
    const prep = preps.get(e.id);
    const responsibles = prep
      ? input.service
        ? resolveService(prep.responsibles, input.service(e.planId, monthOf(e.startsOn)))
        : prep.responsibles
      : [];
    const painted = !commemorative.has(e.organizerId) && !(e.external && !prep);
    const end = Math.max(start, ...alternativeSpans.map((a) => a.start), ...partSpans.map((p) => p.start));
    const prepStart = prep?.startsOn && prep.startsOn < e.startsOn ? prep.startsOn : null;
    const prepColumn = prepStart
      ? Math.min(start, columnOf(columns, prepStart < firstDay ? firstDay : prepStart) ?? start)
      : start;
    const hasPrep = painted && !cancelled && prepColumn < start && !input.hidePreparation;
    const from = hasPrep ? prepColumn : start;
    const days = partGroups.length
      ? partGroups[0].days
      : [e, ...together].map((o) => rangeDays(o.startsOn, o.endsOn)).join(" ou ");
    const label = `${days} – ${name}`;
    const registrationOpen = !cancelled && e.registrationUntil && !(today && e.registrationUntil < today);
    const registrationLabel = registrationOpen ? `inscr. até ${dayMonth(e.registrationUntil!)}` : "";
    const blockStart = textStart(start, registrationLabel ? `${registrationLabel} · ${label}` : label, 0);
    const first = Math.min(from, blockStart);
    const item: TimelineItem = {
      id: e.id,
      eventId: e.id,
      label,
      days,
      name,
      painted,
      fill: cancelled
        ? AREA_COLOR_FILL.cinza
        : e.color
          ? AREA_COLOR_FILL[e.color]
          : responsibles.length
            ? eventFill(taskFill(responsibles, branchOf, scouterBranchOf))
            : e.sectionIds.length
              ? sectionFill(branchOf(e.sectionIds[0]))
              : AREA_COLOR_FILL.azul,
      title: cancelled ? `${e.title} (cancelado)` : e.title,
      prepLabel: prep ? responsiblesLabel(responsibles) : null,
      responsibles,
      prepStartsOn: prepStart,
      hasPrep,
      origin: prep ? originsLabel(prep.origins) : "",
      startsOn: e.startsOn,
      endsOn: e.endsOn,
      organizer: e.organizerName,
      location: e.location,
      theme: e.theme,
      alternatives,
      parts: e.parts ?? [],
      registrationUntil: cancelled ? null : e.registrationUntil,
      link: e.link,
      prepTaskId: prep?.id ?? null,
      linkedActions: linked.get(e.id) ?? [],
      comments: e.comments ?? 0,
      from: first,
      start,
      end,
      alternativeSpans,
      partSpans,
      blockStart,
      segments: [
        [first, start],
        ...partSpans.map((p): [number, number] => [p.textStart, p.start]),
        ...alternativeSpans.map((a): [number, number] => [a.start, a.start]),
      ],
      external: e.external,
      cancelled,
      struck: cancelled || (!!today && endDate < today && !commemorative.has(e.organizerId)),
      registrationLabel,
      sectionIds: e.sectionIds,
      superSaturday: e.superSaturday,
      holiday: e.holiday,
      // cancelado: nada mais a decidir
      pending: cancelled ? [] : [...new Set<PendingField>([...e.pendingFields, ...(prep?.pendingFields ?? [])])],
    };
    items.set(e.organizerId, [...(items.get(e.organizerId) ?? []), item]);
  }
  // na mesma semana, em ordem de dia
  const byDay = (a: TimelineItem, b: TimelineItem) => a.startsOn.localeCompare(b.startsOn);
  return organizers
    .filter((o) => items.has(o.id))
    .map((organizer) => {
      const all = items.get(organizer.id)!.sort(byDay);
      const lanesOf = (cancelled: boolean) => packLanes(all.filter((item) => item.cancelled === cancelled));
      return { organizer, lanes: [...lanesOf(false), ...lanesOf(true)] };
    });
}

/**
 * Supersábados: as colunas (sábados) escolhidas nos meses do plano (Configurações › Plano do ano, um por mês), com os
 * nomes dos eventos do grupo que começam nelas (lista vazia = nenhum evento no dia). O destaque vai na linha dos sábados
 * do calendário, como no Doc 04, e não no bloco do evento.
 */
export function superSaturdays(
  rows: TimelineRow[],
  months: PlanMonth[],
  columns: TimelineColumn[],
): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const m of months) {
    const c = m.superSaturday ? columns.findIndex((col) => col.saturday === m.superSaturday) : -1;
    if (c >= 0) out.set(c, []);
  }
  for (const item of rows.flatMap((r) => r.lanes.flat())) {
    if (!item.superSaturday) continue;
    // o sábado do início (ou o da parte) que é o supersábado, não a duração inteira
    for (const c of new Set([item.start, ...item.partSpans.map((p) => p.start)])) out.get(c)?.push(item.title);
  }
  return out;
}

export type MonthBand = { month: string; start: number; span: number; serviceSectionId: string | null };

/** Faixa "Seção de serviço": um trecho por mês com a seção de serviço do mês. */
export function monthBands(columns: TimelineColumn[], months: PlanMonth[]): MonthBand[] {
  const byMonth = new Map(months.map((m) => [m.month, m]));
  return monthSpans(columns).map((span) => ({
    ...span,
    serviceSectionId: byMonth.get(span.month)?.serviceSectionId ?? null,
  }));
}

/** O mês já passou inteiro: o nome dele fica tachado (nada mais dele está por vir). */
export const monthStruck = (month: string, today: string) => month < monthOf(today);

export type MonthNote = {
  taskId: string;
  /** Dias do evento, quando a nota é da ação ligada a um evento do calendário; vazio nas ações do mês. */
  eventDays: string;
  title: string;
  /** "Resp.: DME e Chefias". */
  responsible: string;
  /** Indicadores: "(127-128-129)". */
  origin: string;
  /** Cor escolhida na ação do mês; sem ela, a do primeiro responsável, como nos cartões. */
  fill: string;
  /** Tachada: a ação do mês está feita; a ligada a um evento, o evento já passou. */
  struck: boolean;
  /** "Cancelada": cinza e tachada, vai para o fim, sem contar entre as feitas. */
  closed: string | null;
  /** Ação do mês cujo mês terminou sem ela estar feita. */
  late: boolean;
  /** Campos a definir da ação (o responsável fica em vermelho). */
  pending: PendingField[];
};

/**
 * Faixa "Ações do mês" (rodapé de cada mês, como a planilha): as ações a fazer dentro do mês (prazo "no mês") e, só com
 * `eventReferences` (PDF, que não tem o cartão do evento), as ações com indicador ligadas aos eventos do mês, com os dias
 * do evento na frente. Em cada mês, as feitas vão para o fim. Notas por mês (1º dia).
 */
export function monthNotes(input: {
  months: string[];
  events: EventRow[];
  tasks: TaskRow[];
  today: string;
  /** Situação de uma ação (`taskState`): só a feita é tachada; a que passou do mês sem marca fica atrasada. */
  state: (task: TaskRow) => TaskState;
  branchOf?: (sectionId: string) => string | null;
  scouterBranchOf?: (associateId: string) => string | null;
  /** Área da seção de serviço do mês (responsável "Seção de serviço"). */
  service?: ServiceResolver;
  eventReferences?: boolean;
}): Map<string, MonthNote[]> {
  const notes = new Map<string, MonthNote[]>();
  const inMonths = new Set(input.months);
  const label = (t: TaskRow, month: string) => {
    const closed = closedAs(t);
    const responsibles = resolveService(t.responsibles, input.service?.(t.planId, month) ?? null);
    return {
      responsible: responsiblesLabel(responsibles),
      origin: originsLabel(t.origins.filter((o) => o.kind === "indicador")),
      fill: closed
        ? AREA_COLOR_FILL.cinza
        : t.kind === "mes" && t.color
          ? AREA_COLOR_FILL[t.color]
          : taskFill(responsibles, input.branchOf ?? (() => null), input.scouterBranchOf ?? (() => null)),
      closed: closed && TASK_STATE_LABELS[closed],
    };
  };
  for (const month of input.months) notes.set(month, []);
  // eventos do mês com ações ligadas que têm indicador
  const byEvent = new Map<string, TaskRow[]>();
  for (const t of input.eventReferences ? input.tasks : [])
    if (t.eventId && t.origins.some((o) => o.kind === "indicador"))
      byEvent.set(t.eventId, [...(byEvent.get(t.eventId) ?? []), t]);
  for (const e of [...input.events].sort((a, b) => a.startsOn.localeCompare(b.startsOn))) {
    const month = monthOf(e.startsOn);
    const linked = byEvent.get(e.id);
    if (!linked || !inMonths.has(month)) continue;
    for (const t of linked) {
      notes.get(month)!.push({
        taskId: t.id,
        eventDays: rangeDays(e.startsOn, e.endsOn),
        title: t.title === e.title ? shortTitle(e) : shortTitle(t),
        ...label(t, month),
        struck: (e.endsOn ?? e.startsOn) < input.today,
        late: false,
        pending: [...taskPendingFields(t)],
      });
    }
  }
  // ações do mês (sem data fixa, dentro do mês)
  const done: [string, MonthNote][] = [];
  const closed: [string, MonthNote][] = [];
  for (const t of input.tasks) {
    if (t.dueKind !== "mes" || !t.dueOn) continue;
    const month = monthOf(t.dueOn);
    if (!inMonths.has(month)) continue;
    const state = input.state(t);
    const note: MonthNote = {
      taskId: t.id,
      eventDays: "",
      title: shortTitle(t),
      ...label(t, month),
      struck: state === "feita",
      late: state === "atrasada",
      pending: [...taskPendingFields(t)],
    };
    if (note.closed) closed.push([month, note]);
    else if (note.struck) done.push([month, note]);
    else notes.get(month)!.push(note);
  }
  for (const [month, note] of [...done, ...closed]) notes.get(month)!.push(note);
  return notes;
}

/** Id da faixa "Ações do mês" entre as linhas recolhidas (os outros são ids de órgãos). */
export const NOTES_ROW = "acoes-do-mes";

export type AgendaMonth = { month: string; items: TimelineItem[]; notes: MonthNote[]; serviceSectionId: string | null };

/**
 * O mesmo calendário em lista, mês a mês, para o celular: os eventos em ordem de data (o que começou antes do período
 * entra no primeiro mês) e as ações do mês. Os cancelados ficam no fim do mês.
 */
export function agendaMonths(
  columns: TimelineColumn[],
  rows: TimelineRow[],
  months: PlanMonth[],
  notes: Map<string, MonthNote[]>,
): AgendaMonth[] {
  const items = rows
    .flatMap((row) => row.lanes.flat())
    .sort(
      (a, b) =>
        Number(a.cancelled) - Number(b.cancelled) ||
        a.startsOn.localeCompare(b.startsOn) ||
        a.title.localeCompare(b.title, "pt-BR"),
    );
  const first = columns[0]?.month ?? "";
  const monthOfItem = (item: TimelineItem) => (item.startsOn < first ? first : monthOf(item.startsOn));
  return monthBands(columns, months).map(({ month, serviceSectionId }) => ({
    month,
    serviceSectionId,
    items: items.filter((item) => monthOfItem(item) === month),
    notes: notes.get(month) ?? [],
  }));
}
