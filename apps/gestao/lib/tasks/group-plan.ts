// Plano de Grupo (Doc 02): indicadores do grupo, um plano por ano, diagnóstico e metas trienais. Regras puras; o banco repete as que
// protegem os dados (`group_plan_*`).
import type { Issue } from "@geas/ui/lib/live-validation";
import type { PlanStatus, TaskOrigin } from "@/lib/tasks/model";

export const INDICATOR_AREAS = [
  "Valores",
  "Programa de Jovens",
  "Recursos Humanos",
  "Gestão",
  "Finanças",
  "Crescimento",
] as const;
export type IndicatorArea = (typeof INDICATOR_AREAS)[number];

export const isIndicatorArea = (value: string): value is IndicatorArea =>
  (INDICATOR_AREAS as readonly string[]).includes(value);

export type Priority = 1 | 2 | 3;
export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 1, label: "Máxima" },
  { value: 2, label: "Média" },
  { value: 3, label: "Sem prioridade" },
];
export const priorityLabel = (priority: Priority | null) =>
  PRIORITIES.find((item) => item.value === priority)?.label ?? "Não classificado";

/** Limite por edição (o plano do grupo costuma ter de 15 a 20). */
export const MAX_PLAN_INDICATORS = 30;
export const STATEMENT_MAX = 1000;
export const SITUATION_MAX = 2000;
export const VERIFICATION_MAX = 1000;
export const INDICATOR_MAX = 600;
export const RESULT_MAX = 80;

export type GroupIndicator = {
  code: string;
  area: IndicatorArea;
  text: string;
  /** Códigos antigos unidos a este (070 e 071 no 069). */
  merged: string[];
  priority: Priority | null;
  /** Número na nova edição do Façamos um Plano de Grupo. */
  edition: string | null;
  active: boolean;
  /** Ações, de todos os anos, com ele na origem. */
  tasks: number;
  /** O texto em cada plano em que está, do mais novo ao mais antigo. */
  plans: { year: number; text: string }[];
};

/** "069-070-071": como o plano cita o indicador que uniu outros. */
export const indicatorLabel = (code: string, merged: readonly string[] = []) => [code, ...merged].join("-");
/** Criado pelo grupo (G01…), fora do catálogo. */
export const isOwnIndicator = (code: string) => code.startsWith("G");

/** O ano (`task_plans`), com quantos indicadores foram escolhidos; 0 = só as ações, ainda sem Plano de Grupo. */
export type GroupPlan = { id: string; startYear: number; status: PlanStatus; indicators: number };
/** `wholeYear`: guarda também os eventos e as ações sem indicador (as de antes do ano único, não). */
export type PlanVersion = { id: string; number: number; label: string; createdAt: string; wholeYear: boolean };
/** Prazo sugerido para uma meta nova: o fim do terceiro ano. As que continuam de outro plano guardam o delas. */
export const defaultDueYear = (planYear: number) => planYear + 2;
/** Quem muda indicadores, diagnóstico e metas: em rascunho, quem planeja; aprovado, quem corrige; encerrado, ninguém (`group_plan_for_edit`). */
export const canEditPlan = (
  can: (permission: "acoes:planejar" | "acoes:corrigir-plano-de-grupo") => boolean,
  status: PlanStatus,
) => (status === "rascunho" ? can("acoes:planejar") : status === "aprovado" && can("acoes:corrigir-plano-de-grupo"));
/** Códigos unidos em linhas de três: ["127-128-129", "131-132-133"]. */
export const codeLines = (code: string, merged: readonly string[] = []) => {
  const all = [code, ...merged];
  return Array.from({ length: Math.ceil(all.length / 3) }, (_, line) => all.slice(line * 3, line * 3 + 3).join("-"));
};

/** Plano pedido (`?plano=`), senão o do ano que vem, o deste ano ou o mais recente. */
export function chooseGroupPlan(plans: GroupPlan[], today: string, year?: number | null): GroupPlan | null {
  const sorted = [...plans].sort((a, b) => b.startYear - a.startYear);
  if (year) return sorted.find((plan) => plan.startYear === year) ?? null;
  const current = Number(today.slice(0, 4));
  // no fim do ano, o trabalho já é no plano seguinte (o Indaba é em novembro)
  const target = Number(today.slice(5, 7)) >= 11 ? current + 1 : current;
  return sorted.find((plan) => plan.startYear <= target) ?? sorted[0] ?? null;
}

export type Answer = "sim" | "parcial" | "nao";
export const ANSWERS: { value: Answer; label: string }[] = [
  { value: "sim", label: "Sim" },
  { value: "parcial", label: "Em parte" },
  { value: "nao", label: "Não" },
];
export const isAnswer = (value: string): value is Answer => ANSWERS.some((answer) => answer.value === value);
export const answerLabel = (answer: Answer | null) =>
  ANSWERS.find((item) => item.value === answer)?.label ?? "Sem diagnóstico";

export type PlanIndicator = {
  code: string;
  area: IndicatorArea;
  /** Texto do momento da escolha (o plano aprovado não muda com o cadastro). */
  text: string;
  merged: string[];
  answer: Answer | null;
  situation: string | null;
  /** O texto do cadastro, quando já não é o do plano. */
  currentText: string | null;
};

export type GoalOutcome = "atingida" | "nao_atingida";
export const GOAL_OUTCOME_LABELS: Record<GoalOutcome, string> = { atingida: "Atingida", nao_atingida: "Não atingida" };
export const isGoalOutcome = (value: string): value is GoalOutcome => Object.hasOwn(GOAL_OUTCOME_LABELS, value);

export type PlanGoal = {
  id: string;
  statement: string;
  areaId: string | null;
  area: string | null;
  outcome: GoalOutcome | null;
  codes: string[];
  /** Vence no fim deste ano. */
  dueYear: number;
  verification: string | null;
  /** Ano do plano em que a meta começou, se veio de outro. */
  since: number | null;
  /** Do mais recente ao mais antigo, com os dos planos de onde a meta veio (`own` = deste). */
  results: GoalResult[];
};
export type GoalResult = { date: string; result: string; comment: string | null; own: boolean };

/** Ordem do plano: as áreas do documento e, dentro delas, o código (os do grupo por último). */
export function compareIndicators(a: { area: string; code: string }, b: { area: string; code: string }) {
  const place = (area: string) => (INDICATOR_AREAS as readonly string[]).indexOf(area);
  return place(a.area) - place(b.area) || a.code.localeCompare(b.code);
}

// Enunciado da meta ----------------------------------------------------------------------------------------------------

/**
 * O que vai entre asteriscos no enunciado: `alvo` = quanto (tem número: "100%", "3 fontes"); `medida` = o que se mede.
 * "Ter *100%* dos jovens *demonstrando por meio de ações* a sua valorização da vida".
 */
export type StatementPart = { text: string; mark: "alvo" | "medida" | null };

/** Trechos entre asteriscos, sem espaço junto deles; `**assim**` também vale. Asterisco sozinho é texto. */
const MARK = /(\*{1,2})(?=\S)([^*\n]*[^*\s])\1/g;

export function parseStatement(statement: string): StatementPart[] {
  const parts: StatementPart[] = [];
  let end = 0;
  for (const match of statement.matchAll(MARK)) {
    if (match.index > end) parts.push({ text: statement.slice(end, match.index), mark: null });
    parts.push({ text: match[2], mark: /\d/.test(match[2]) ? "alvo" : "medida" });
    end = match.index + match[0].length;
  }
  if (end < statement.length) parts.push({ text: statement.slice(end), mark: null });
  return parts;
}

/** O enunciado sem os asteriscos (busca, avisos, histórico). */
export const plainStatement = (statement: string) =>
  parseStatement(statement)
    .map((part) => part.text)
    .join("");

/**
 * Botão "Destacar": põe asteriscos em volta do trecho selecionado, sem os espaços das pontas; num trecho já marcado,
 * tira. Sem seleção, a palavra onde está o cursor. Devolve o texto e a nova seleção.
 */
export function toggleMark(text: string, from: number, to: number): { text: string; from: number; to: number } {
  let start = Math.min(from, to);
  let end = Math.max(from, to);
  if (start === end) {
    while (start > 0 && /[^\s*]/.test(text[start - 1])) start--;
    while (end < text.length && /[^\s*]/.test(text[end])) end++;
  }
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (start === end) return { text, from, to };
  if (text[start] === "*" && text[end - 1] === "*" && end - start > 2)
    return { text: text.slice(0, start) + text.slice(start + 1, end - 1) + text.slice(end), from: start, to: end - 2 };
  if (text[start - 1] === "*" && text[end] === "*")
    return {
      text: text.slice(0, start - 1) + text.slice(start, end) + text.slice(end + 1),
      from: start - 1,
      to: end - 1,
    };
  // marca não passa de uma linha nem engole outra marca
  const inner = text.slice(start, end).replace(/\*/g, "");
  if (inner.includes("\n")) return { text, from, to };
  return { text: `${text.slice(0, start)}*${inner}*${text.slice(end)}`, from: start + 1, to: start + 1 + inner.length };
}

// Formulários ------------------------------------------------------------------------------------------------------------

const value = (data: FormData, key: string) => String(data.get(key) ?? "").trim();

export function goalIssues(data: FormData): Issue[] {
  const issues: Issue[] = [];
  const statement = value(data, "statement");
  if (statement.length < 5) issues.push({ field: "statement", message: "Escreva a meta.", missing: true });
  if (!data.getAll("code").length)
    issues.push({ field: "code", message: "Ligue a meta a pelo menos um indicador.", missing: true });
  return issues;
}

export function indicatorIssues(data: FormData): Issue[] {
  return value(data, "text").length < 5
    ? [{ field: "text", message: "Escreva o indicador, em forma de pergunta.", missing: true }]
    : [];
}

/** O prazo da maioria das metas do plano: aparece uma vez no título, e só as que fogem dele mostram o seu. */
export function usualDueYear(goals: readonly Pick<PlanGoal, "dueYear">[], planYear: number): number {
  const count = new Map<number, number>();
  for (const goal of goals) count.set(goal.dueYear, (count.get(goal.dueYear) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? defaultDueYear(planYear);
}

/**
 * Mês em que a ação aparece na lista do indicador (aaaa-mm), pelo prazo, pelo evento ou pelo primeiro mês marcado; nulo
 * = sem mês certo (contínua, etapas, sem data).
 */
export function actionMonth(
  task: {
    kind: string;
    cadence: string;
    dueOn: string | null;
    eventStartsOn: string | null;
    months: readonly number[];
  },
  year: number,
): string | null {
  if (task.kind === "continua") return null;
  const date = task.kind === "evento" ? (task.eventStartsOn ?? task.dueOn) : task.dueOn;
  if (date) return date.slice(0, 7);
  if (task.cadence !== "unica" || !task.months.length || task.months.length === 12) return null;
  return `${year}-${String(Math.min(...task.months)).padStart(2, "0")}`;
}

/** Um indicador na origem da ação: a pergunta e, se estiver no Plano de Grupo do ano, o diagnóstico e as metas. */
export type TaskMotive = {
  code: string;
  merged: string[];
  text: string;
  /** Nulo = o indicador não está no Plano de Grupo do ano. */
  plan:
    (Pick<PlanIndicator, "answer" | "situation"> & { goals: Pick<PlanGoal, "id" | "statement" | "dueYear">[] }) | null;
};

/** Um código unido a outro (070 no 069) leva ao que o uniu; dois códigos do mesmo indicador aparecem uma vez. */
export function taskMotives(
  origins: readonly TaskOrigin[],
  sources: {
    catalog: readonly Pick<GroupIndicator, "code" | "merged" | "text">[];
    indicators: readonly PlanIndicator[];
    goals: readonly PlanGoal[];
  },
): TaskMotive[] {
  const motives = new Map<string, TaskMotive>();
  for (const origin of origins) {
    if (origin.kind !== "indicador") continue;
    const has = (item: { code: string; merged: readonly string[] }) =>
      item.code === origin.code || item.merged.includes(origin.code);
    const inPlan = sources.indicators.find(has);
    const known = inPlan ?? sources.catalog.find(has) ?? { code: origin.code, merged: [], text: "" };
    motives.set(known.code, {
      code: known.code,
      merged: [...known.merged],
      text: known.text,
      plan: inPlan
        ? {
            answer: inPlan.answer,
            situation: inPlan.situation,
            goals: sources.goals
              .filter((goal) => goal.codes.includes(inPlan.code))
              .map(({ id, statement, dueYear }) => ({ id, statement, dueYear })),
          }
        : null,
    });
  }
  return [...motives.values()];
}

/** A pergunta de um indicador, para mostrar junto da ação. */
export type Question = { label: string; text: string };

/**
 * As perguntas dos indicadores de uma ação, com o texto do plano do ano dela (ou o do cadastro). Devolve sempre o mesmo
 * objeto para o mesmo indicador: a página o manda uma vez só, mesmo com muitas ações.
 */
export function questionResolver(catalog: readonly Pick<GroupIndicator, "code" | "merged" | "text" | "plans">[]) {
  const byCode = new Map(catalog.flatMap((item) => [item.code, ...item.merged].map((code) => [code, item] as const)));
  const made = new Map<string, Question>();
  return (origins: readonly TaskOrigin[], year: number): Question[] => {
    const found = new Set<Question>();
    for (const origin of origins) {
      const item = origin.kind === "indicador" ? byCode.get(origin.code) : undefined;
      if (!item) continue;
      const text = item.plans.find((plan) => plan.year === year)?.text ?? item.text;
      const key = `${item.code}|${text}`;
      const question = made.get(key) ?? { label: indicatorLabel(item.code, item.merged), text };
      made.set(key, question);
      found.add(question);
    }
    return [...found];
  };
}

/**
 * Ações de cada indicador do plano, pela origem delas. Códigos antigos unidos a outro (070 no 069) contam para o que os
 * uniu; `codes` = todos os indicadores do plano em que a ação está.
 */
export function tasksByIndicator<
  T extends { origins: readonly ({ kind: "indicador"; code: string } | { kind: string })[] },
>(
  tasks: readonly T[],
  indicators: readonly Pick<PlanIndicator, "code" | "merged">[],
): Map<string, { task: T; codes: string[] }[]> {
  const main = new Map(indicators.flatMap((item) => [item.code, ...item.merged].map((code) => [code, item.code])));
  const result = new Map<string, { task: T; codes: string[] }[]>(indicators.map((item) => [item.code, []]));
  for (const task of tasks) {
    const codes = [
      ...new Set(task.origins.flatMap((origin) => ("code" in origin ? (main.get(origin.code) ?? []) : []))),
    ];
    for (const code of codes) result.get(code)!.push({ task, codes });
  }
  return result;
}
