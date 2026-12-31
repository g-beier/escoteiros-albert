// Página (e documento) do mês: as ações ativas no mês, em blocos por tipo (como a planilha) ou por responsável, cada uma
// com a grade do acompanhamento (colunas = períodos até o mês, linhas = grupo, seções ou pessoas). Usada pela tela /acoes/mes/[mes] e pelo PDF do mês.

import { compareSections } from "@/lib/associates/model";
import { dayMonth, monthHeading, monthName } from "@/lib/tasks/dates";
import {
  areaFill,
  originsLabel,
  resolveService,
  responsiblesLabel,
  sectionFill,
  taskDateLabel,
  taskFill,
  type ServiceResolver,
} from "@/lib/tasks/labels";
import {
  AREA_COLOR_FILL,
  type AreaColor,
  type Area,
  CHECK_LABELS,
  MONTH_BLOCKS,
  type TaskCheck,
  type TaskPlan,
  type TaskRow,
  personShortName,
  taskPendingFields,
} from "@/lib/tasks/model";
import {
  closedAs,
  indexChecks,
  planMonths,
  openSince,
  selectedSingleMonths,
  taskGrid,
  taskState,
  visibleIn,
  type TaskState,
} from "@/lib/tasks/periods";

/** Coluna da grade: "FEVEREIRO", "NOV/26", a etapa ("1º SEMESTRE", com os meses em `sub`: "JAN–JUL") ou vazio (única). */
export type GridColumn = {
  key: string;
  period: string | null;
  stageId: string | null;
  label: string;
  sub?: string;
  current: boolean;
  na: boolean;
  /**
   * Cor das caixas da coluna quando o responsável é a seção de serviço: a área da seção de serviço daquele mês (cada mês
   * com a sua), sobre a cor do cartão; a seção vai em `sub`.
   */
  fill?: string;
};

const shortMonth = (month: string) => monthName(month).slice(0, 3).toUpperCase();
/** Meses de uma etapa: "JAN–JUL", ou só "JUL". */
export const stageWindow = (start: string, end: string) =>
  start === end ? shortMonth(start) : `${shortMonth(start)}–${shortMonth(end)}`;
/** Linha da grade: seção (com a cor do ramo), grupo ou pessoa. */
export type GridRow = {
  key: string;
  label: string;
  sectionId: string | null;
  associateId: string | null;
  /** Cor da seção (nulo no grupo e nas pessoas). */
  fill: string | null;
};
export type GridCellView = {
  check: TaskCheck | null;
  na: boolean;
  done: boolean;
  late: boolean;
  /** O que a célula mostra: "4.4", "OK", "NÃO", "-----" ou vazio. */
  text: string;
};

export type MonthCard = {
  task: TaskRow;
  fill: string;
  responsible: string;
  /** Quem responde, na ordem gravada (o primeiro é o principal): chave do grupo de responsável. */
  responsibleKey: string;
  /** Posição de cada responsável na mesma ordem (área pela ordem das áreas; adulto depois, pelo nome): ordena os grupos. */
  responsibleSort: ResponsibleSortKey[];
  date: string;
  origin: string;
  columns: GridColumn[];
  rows: GridRow[];
  /** cells[linha][coluna] */
  cells: GridCellView[][];
  state: TaskState;
  /** Sem data fixa feita uma vez: primeiro mês marcado que passou sem ela feita ("Em aberto desde mar."). */
  openSince: string | null;
  /** Hoje (São Paulo) no servidor: a caixa decide "prevista" / "a confirmar" (050). */
  today: string;
};

/** Texto da célula: a data feita ("4.4"), senão a marca, senão "-----" quando não se aplica. */
export function cellText(cell: { check: Pick<TaskCheck, "doneOn" | "value"> | null; na: boolean }): string {
  if (cell.check?.doneOn) return dayMonth(cell.check.doneOn);
  if (cell.check?.value) return CHECK_LABELS[cell.check.value];
  return cell.na ? CHECK_LABELS.na : "";
}

/** Observações escritas nas caixas, na ordem da grade: onde ("SÊNIOR, MARÇO") e o texto. */
export function cardNotes(card: Pick<MonthCard, "rows" | "columns" | "cells">) {
  return card.rows.flatMap((row, r) =>
    card.columns.flatMap((col, i) => {
      const note = card.cells[r][i].check?.note?.trim();
      return note
        ? [{ key: `${row.key}-${col.key}`, row: row.label, column: col.label, text: cellText(card.cells[r][i]), note }]
        : [];
    }),
  );
}

/** Linha de baixo do cabeçalho da coluna, sem repetir a de cima (etapa "FEV" ou "FEV-MAR" com os mesmos meses: uma linha só, hífen ou travessão tanto faz). */
const sameLabel = (a: string, b: string) => a.replace(/[-‐-―]/g, "-") === b.replace(/[-‐-―]/g, "-");
const subLabel = (label: string, sub: string | undefined) => (sub && !sameLabel(sub, label) ? sub : undefined);

/** Grupo de ações com a mesma lista de responsáveis (na mesma ordem), como no Doc 04. */
export type ResponsibleGroup<C extends MonthCard = MonthCard> = {
  key: string;
  responsible: string;
  fill: string;
  /** Responsável a definir (sem ninguém ou só provisório): grupo à parte, antes dos demais. */
  pending: boolean;
  cards: C[];
};

/**
 * Grupo que existe mesmo sem ações, para levar no fim um acompanhamento que não é uma ação: o Plano de formação, sempre
 * do DME.
 */
export type PinnedGroup = { key: string; responsible: string; fill: string; sort: ResponsibleSortKey[] };

/** O grupo do DME: a primeira área com a diretoria de Métodos Educativos; sem ela, um grupo "DME" no fim. */
export function trainingGroup(
  areas: Pick<Area, "id" | "short" | "color" | "controlDirectorates">[],
  areaRank: (areaId: string) => number | undefined,
): PinnedGroup {
  const area = areas.find((a) => a.controlDirectorates.includes("metodos_educativos"));
  const responsible = area?.short ?? "DME";
  return {
    key: area ? `r:${area.id}` : "dme",
    responsible,
    fill: areaFill(area?.color ?? null),
    sort: [{ rank: (area && areaRank(area.id)) ?? Number.POSITIVE_INFINITY, name: responsible }],
  };
}

/** Um responsável para ordenar: `rank` = posição da área em Configurações › Áreas; adulto (sem posição) = Infinity. */
export type ResponsibleSortKey = { rank: number; name: string };

const compareSortKey = (a: ResponsibleSortKey, b: ResponsibleSortKey) =>
  (a.rank === b.rank ? 0 : a.rank < b.rank ? -1 : 1) || a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" });

/**
 * Ordem dos grupos, como o organograma (a mesma ordem das áreas da Frequência): pelo responsável principal, depois
 * pelos demais, na ordem gravada, cada um pela ordem das áreas ("DF" < "DF e Etiane" < "DF e Zanini"). Adultos depois
 * de todas as áreas, por nome. Sem responsável primeiro: é o que falta decidir.
 */
export function compareResponsibles(a: ResponsibleSortKey[], b: ResponsibleSortKey[]): number {
  if (!a.length || !b.length) return Number(!b.length) - Number(!a.length);
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const order = compareSortKey(a[i], b[i]);
    if (order) return order;
  }
  return a.length - b.length;
}

/** As canceladas depois das outras, sem mudar a ordem de cada parte. */
export const closedLast = <C extends { task: TaskRow }>(cards: readonly C[]): C[] => [
  ...cards.filter((card) => !closedAs(card.task)),
  ...cards.filter((card) => closedAs(card.task)),
];

/**
 * Junta os cartões em grupos de responsável, mantendo a ordem dos cartões dentro de cada grupo. Os de responsável a
 * definir vêm antes, separados dos já definidos. As canceladas caem para o fim do grupo, e o grupo só delas, para o
 * fim da lista, em cinza. `pinned` garante o grupo dele, mesmo sem cartões.
 */
export function responsibleGroups<C extends MonthCard>(cards: C[], pinned?: PinnedGroup): ResponsibleGroup<C>[] {
  const groups = new Map<string, { group: ResponsibleGroup<C>; sort: ResponsibleSortKey[] }>();
  if (pinned) {
    const { key, responsible, fill, sort } = pinned;
    groups.set(key, { group: { key, responsible, fill, pending: false, cards: [] }, sort });
  }
  for (const card of closedLast(cards)) {
    const pending = taskPendingFields(card.task).has("responsavel");
    const key = pending ? `?${card.responsibleKey}` : card.responsibleKey;
    const found = groups.get(key);
    if (found) found.group.cards.push(card);
    else
      groups.set(key, {
        group: { key, responsible: card.responsible, fill: card.fill, pending, cards: [card] },
        sort: card.responsibleSort,
      });
  }
  const closed = ({ cards: own }: ResponsibleGroup<C>) => own.length > 0 && own.every((card) => closedAs(card.task));
  return [...groups.values()]
    .sort(
      (a, b) =>
        Number(closed(a.group)) - Number(closed(b.group)) ||
        Number(b.group.pending) - Number(a.group.pending) ||
        compareResponsibles(a.sort, b.sort),
    )
    .map(({ group }) => (closed(group) ? { ...group, fill: AREA_COLOR_FILL.cinza, pending: false } : group));
}

/** Ordem das ações dentro de um grupo: pelo tipo (Datas, contínuas, sem data fixa) e, nas Datas, pela data. */
const blockOf = (kind: TaskRow["kind"]) => MONTH_BLOCKS.findIndex((block) => block.kinds.includes(kind));
const cardWhen = (c: MonthCard) => c.task.eventStartsOn ?? c.task.dueOn ?? "9999-12-31";
export const compareCardsByKind = (a: MonthCard, b: MonthCard) =>
  blockOf(a.task.kind) - blockOf(b.task.kind) || cardWhen(a).localeCompare(cardWhen(b));

export type MonthBlock = {
  key: string;
  label: string;
  byResponsible?: boolean;
  /** O bloco leva o Plano de formação, no fim deste grupo de responsável. */
  pinned?: PinnedGroup;
  cards: MonthCard[];
};

/** Cartão de uma ação na página de `month` (`month` = fim do plano mostra o ano todo, como no detalhe). */
export function monthCard(input: {
  task: TaskRow;
  month: string;
  checks: Map<string, TaskCheck>;
  plan: Pick<TaskPlan, "startsOn" | "year">;
  today: string;
  sectionName: (id: string) => string;
  branchOf: (id: string) => string | null;
  groupRowColor?: AreaColor;
  scouterBranchOf?: (associateId: string) => string | null;
  currentMonth?: string;
  /**
   * Seção de serviço de cada mês: as colunas do responsável "Seção de serviço" levam a cor (e o nome) da seção do seu
   * mês; o cabeçalho do cartão, a do mês da página.
   */
  service?: ServiceResolver;
  /** Falso na visão do ano (página da ação, lista anual, Calendário): o cabeçalho fica "Seção de serviço". */
  serviceLabel?: boolean;
  /** Posição da área em Configurações › Áreas, para ordenar os grupos de responsável; sem ela, só pelo nome. */
  areaRank?: (areaId: string) => number | undefined;
}): MonthCard {
  const { task, month, checks, plan, today } = input;
  const scouterBranchOf = input.scouterBranchOf ?? (() => null);
  const byService = task.responsibles.some((r) => r.service);
  const responsibles =
    input.serviceLabel === false
      ? task.responsibles
      : resolveService(task.responsibles, input.service?.(task.planId, month) ?? null);
  /** Área da seção de serviço do mês da coluna (etapa: o mês final, o prazo). */
  const serviceOf = (columnMonth: string | null) => {
    if (!byService || !input.service || !columnMonth) return null;
    const area = input.service(task.planId, columnMonth);
    return area
      ? { fill: taskFill(resolveService(task.responsibles, area), input.branchOf, scouterBranchOf), label: area.label }
      : null;
  };
  const chosenColor = task.kind === "evento" ? task.eventColor : task.kind === "mes" ? task.color : null;
  const chosenFill = chosenColor ? AREA_COLOR_FILL[chosenColor] : null;
  const gridView = () => {
    const sections = task.sectionIds
      .map((id) => ({ id, branch: input.branchOf(id), name: input.sectionName(id) }))
      .sort(compareSections);
    const grid = taskGrid({ ...task, sectionIds: sections.map((section) => section.id) }, month, checks, plan, today);
    const selected = selectedSingleMonths(task, plan);
    const person = new Map(task.people.map((p) => [p.associateId, personShortName(p.name, p.nickname)]));
    return {
      columns: grid.columns.map((c) => {
        const service = serviceOf(c.kind === "mes" ? c.key : c.kind === "etapa" ? c.end : null);
        return {
          key: c.key ?? c.stageId ?? "unico",
          period: c.key,
          stageId: c.stageId,
          label:
            c.kind === "mes"
              ? monthHeading(c.key!, c.key! < `${plan.year}-01-01`)
              : c.kind === "etapa"
                ? (c.label ?? "").toUpperCase()
                : "",
          sub: subLabel(
            c.kind === "etapa" ? (c.label ?? "").toUpperCase() : "",
            // acompanhamento único: sem rótulo de meses (a Data já diz quando); só a seção de serviço, se houver
            c.kind === "etapa" ? stageWindow(c.start, c.end) : service?.label,
          ),
          current: selected.length
            ? selected.includes(input.currentMonth ?? month)
            : input.currentMonth
              ? c.start <= input.currentMonth && input.currentMonth <= c.end
              : c.current,
          na: c.na,
          fill: service?.fill,
        };
      }),
      rows: grid.rows.map((u) => {
        const scouterBranch = u.associateId ? scouterBranchOf(u.associateId) : null;
        return {
          key: `${u.sectionId ?? ""}|${u.associateId ?? ""}`,
          label: u.sectionId
            ? input.sectionName(u.sectionId)
            : u.associateId
              ? (person.get(u.associateId) ?? "?")
              : task.unit === "secao"
                ? "Grupo"
                : "",
          sectionId: u.sectionId,
          associateId: u.associateId,
          // ação de um evento ou do mês com cor escolhida: a grade usa a mesma cor do Calendário (as seções, a sua)
          fill: u.sectionId
            ? sectionFill(input.branchOf(u.sectionId))
            : chosenFill
              ? chosenFill
              : u.kind === "grupo" && task.unit === "secao"
                ? AREA_COLOR_FILL[input.groupRowColor ?? "azul"]
                : scouterBranch
                  ? sectionFill(scouterBranch)
                  : null,
        };
      }),
      cells: grid.cells.map((row) => row.map((c) => ({ ...c, text: cellText(c) }))),
    };
  };
  return {
    task,
    fill: taskFill(responsibles, input.branchOf, scouterBranchOf),
    responsible: responsiblesLabel(responsibles),
    responsibleKey: responsibles
      .map((r) => (r.associateId ? `a:${r.associateId}` : r.areaId ? `r:${r.areaId}` : "s"))
      .join("|"),
    // a seção de serviço já resolvida entra na posição da área da seção do mês; adulto (sem posição) depois das áreas
    responsibleSort: responsibles.map((r) => ({
      rank: (r.areaId ? input.areaRank?.(r.areaId) : undefined) ?? Number.POSITIVE_INFINITY,
      name: r.label,
    })),
    date: taskDateLabel(task, plan.year),
    origin: originsLabel(task.origins),
    ...gridView(),
    state: taskState(task, checks, plan, today),
    openSince: openSince(task, checks, plan, today),
    today,
  };
}

/** Meses civis em que existe pelo menos uma ação visível, considerando todos os planos. */
export function monthsWithActions(tasks: TaskRow[], checks: TaskCheck[], plans: TaskPlan[]): string[] {
  const index = indexChecks(checks);
  const months = new Set<string>();
  const byPlan = new Map(plans.map((plan) => [plan.id, { plan, months: planMonths(plan) }]));
  for (const task of tasks) {
    const owner = byPlan.get(task.planId);
    if (!owner) continue;
    for (const month of owner.months) {
      if (!months.has(month) && visibleIn(task, month, index, owner.plan)) months.add(month);
    }
  }
  return [...months].sort();
}

/** Blocos da página do mês. */
export function monthBlocks(input: {
  tasks: TaskRow[];
  checks: TaskCheck[];
  plans: TaskPlan[];
  month: string;
  today: string;
  sectionName: (id: string) => string;
  branchOf: (id: string) => string | null;
  groupRowColor?: AreaColor;
  scouterBranchOf?: (associateId: string) => string | null;
  service?: ServiceResolver;
  onlyMine?: boolean;
  byResponsible?: boolean;
  areaRank?: (areaId: string) => number | undefined;
  /** Com o Plano de formação no mês: o grupo do DME (`trainingGroup`). Por tipo, ele entra nas ações contínuas. */
  pinned?: PinnedGroup;
}): MonthBlock[] {
  const { pinned } = input;
  const index = indexChecks(input.checks);
  const byPlan = new Map(input.plans.map((plan) => [plan.id, plan]));
  const cards = input.tasks.flatMap((task) => {
    const plan = byPlan.get(task.planId);
    if (!plan || (input.onlyMine && !task.mine) || !visibleIn(task, input.month, index, plan)) return [];
    return [monthCard({ ...input, task, plan, checks: index })];
  });
  if (input.byResponsible) {
    return responsibleGroups([...cards].sort(compareCardsByKind), pinned).map((group) => ({
      key: group.key,
      label: group.responsible,
      byResponsible: true,
      pinned: group.key === pinned?.key ? pinned : undefined,
      cards: group.cards,
    }));
  }
  const pinnedIn = (block: (typeof MONTH_BLOCKS)[number]) => (block.kinds.includes("continua") ? pinned : undefined);
  return MONTH_BLOCKS.filter(
    (block) =>
      block.kinds.includes("evento") || pinnedIn(block) || cards.some((c) => block.kinds.includes(c.task.kind)),
  ).map((block) => {
    const inBlock = cards.filter((c) => block.kinds.includes(c.task.kind));
    // Datas: eventos e ações do mês por data (a ação do mês, com prazo no último dia, fica depois dos eventos do mês)
    if (block.kinds.includes("evento")) inBlock.sort((a, b) => cardWhen(a).localeCompare(cardWhen(b)));
    return { key: block.label, label: block.label, pinned: pinnedIn(block), cards: closedLast(inBlock) };
  });
}
