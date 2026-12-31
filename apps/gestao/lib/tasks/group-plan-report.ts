import { dateBR } from "@/lib/format";
import {
  GOAL_OUTCOME_LABELS,
  INDICATOR_AREAS,
  actionMonth,
  answerLabel,
  codeLines,
  indicatorLabel,
  parseStatement,
  tasksByIndicator,
  usualDueYear,
  type GroupPlan,
  type IndicatorArea,
  type PlanGoal,
  type PlanIndicator,
  type StatementPart,
} from "@/lib/tasks/group-plan";
import { closedAs, TASK_STATE_LABELS } from "@/lib/tasks/periods";
import { responsiblesLabel, taskDateLabel } from "@/lib/tasks/labels";
import { taskPendingFields, type Area, type TaskRow } from "@/lib/tasks/model";
import { monthsLabel } from "@/lib/tasks/dates";

// Documento 2 (Plano de Grupo) em PDF, no desenho do documento do grupo: os indicadores por área, uma tabela por
// indicador (diagnóstico, metas e ações do ano) e a legenda das siglas usadas.

/**
 * Cores das áreas no documento impresso, as que o grupo já conhece do Doc 02 (verde e rosa um pouco mais escuros, para o
 * branco ter contraste). Só no PDF: na tela a área se reconhece por ícone e lugar.
 */
export const DOC_AREA_FILL: Record<IndicatorArea, { fill: string; color: string }> = {
  Valores: { fill: "#7030A0", color: "#FFFFFF" },
  "Programa de Jovens": { fill: "#1F7F1F", color: "#FFFFFF" },
  "Recursos Humanos": { fill: "#0052A5", color: "#FFFFFF" },
  Gestão: { fill: "#C50000", color: "#FFFFFF" },
  Finanças: { fill: "#F49B00", color: "#000000" },
  Crescimento: { fill: "#C23894", color: "#FFFFFF" },
};

/** Siglas do grupo que não são áreas; no PDF entram só as que aparecem no texto. */
const GLOSSARY: Record<string, string> = {
  APF: "Assessor Pessoal de Formação",
  CDE: "Conselho de Dirigentes e Escotistas",
  CML: "Comunidade Martin Luther",
  CNPJ: "Cadastro Nacional da Pessoa Jurídica",
  EpUD: "Escoteiro por Um Dia",
  FLP: "Fórum de Lei e Promessa",
  GEAS: "Grupo Escoteiro Albert Schweitzer – 38º/RS",
  IBOA: "Inspeção, Bandeira, Oração e Avisos",
  MutCom: "Mutirão Nacional de Ação Comunitária",
  "n.e.": "Nova edição do documento Façamos um Plano de Grupo",
  OASE: "Ordem Auxiliadora de Senhoras Evangélicas",
  POP: "Procedimento Operacional Padrão",
  PPF: "Plano Pessoal de Formação",
  UEL: "Unidade Escoteira Local",
};

export type DocGoal = {
  id: string;
  parts: StatementPart[];
  /** Prazo fora do usual, resultado e responsável, já em texto. */
  notes: string[];
};
export type DocAction = {
  id: string;
  title: string;
  /** Etapas: "1. 1º semestre". */
  steps: string[];
  responsibles: string;
  due: string;
  dueSteps: string[];
  /** "Cancelada", embaixo do prazo. */
  state: string | null;
  /** A definir: em vermelho, como no documento. */
  pending: { due: boolean; responsibles: boolean };
};
export type DocIndicator = {
  code: string;
  codeLines: string[];
  text: string;
  area: IndicatorArea;
  answer: string;
  situation: string | null;
  goals: DocGoal[];
  actions: DocAction[];
};
export type GroupPlanDoc = {
  title: string;
  year: number;
  dueYear: number;
  notes: string[];
  areas: { name: IndicatorArea; codes: string[] }[];
  indicators: DocIndicator[];
  legend: { short: string; name: string }[];
};

export function buildGroupPlanDoc(input: {
  plan: Pick<GroupPlan, "startYear" | "status">;
  indicators: PlanIndicator[];
  goals: PlanGoal[];
  tasks: TaskRow[];
  areas: Pick<Area, "name" | "short">[];
  /** Número de cada indicador na nova edição do Façamos um Plano de Grupo. */
  editions: Map<string, string | null>;
  /** Dia da primeira aprovação; nulo = nunca aprovado. */
  approvedOn: string | null;
  issuedOn: string;
}): GroupPlanDoc {
  const { plan, indicators, goals } = input;
  const dueYear = usualDueYear(goals, plan.startYear);
  const labels = new Map(indicators.map((item) => [item.code, indicatorLabel(item.code, item.merged)]));
  const byIndicator = tasksByIndicator(input.tasks, indicators);

  const docGoal = (goal: PlanGoal): DocGoal => {
    const [latest] = goal.results;
    return {
      id: goal.id,
      parts: parseStatement(goal.statement),
      notes: [
        goal.dueYear !== dueYear ? `Prazo: fim de ${goal.dueYear}` : null,
        goal.outcome ? GOAL_OUTCOME_LABELS[goal.outcome] : null,
        latest ? `${latest.result} em ${dateBR(latest.date)}` : null,
        goal.area ? `Responsável: ${goal.area}` : null,
      ].filter((note) => note !== null),
    };
  };
  const docAction = (task: TaskRow): DocAction => {
    const pending = taskPendingFields(task);
    const steps = task.cadence === "etapas" ? task.stages : [];
    const closed = closedAs(task);
    return {
      id: task.id,
      title: task.title,
      state: closed && TASK_STATE_LABELS[closed],
      steps: steps.map((stage, index) => `${index + 1}. ${stage.label}`),
      responsibles: responsiblesLabel(task.responsibles),
      due: steps.length ? "" : taskDateLabel(task, plan.startYear) || "A definir",
      dueSteps: steps.map((stage, index) => `${index + 1}. ${stageMonths(stage.startsOn, stage.endsOn)}`),
      pending: {
        due: pending.has("data"),
        responsibles: pending.has("responsavel") || task.responsibles.length === 0,
      },
    };
  };
  const month = (task: TaskRow) => actionMonth(task, plan.startYear) ?? "9999";

  const list = indicators.map((item): DocIndicator => ({
    code: item.code,
    codeLines: codeLines(item.code, item.merged),
    text: item.text,
    area: item.area,
    answer: answerLabel(item.answer),
    situation: item.situation,
    goals: goals.filter((goal) => goal.codes.includes(item.code)).map((goal) => docGoal(goal)),
    actions: [...(byIndicator.get(item.code) ?? [])]
      .sort(
        (a, b) =>
          Number(Boolean(closedAs(a.task))) - Number(Boolean(closedAs(b.task))) ||
          month(a.task).localeCompare(month(b.task)) ||
          a.task.position - b.task.position,
      )
      .map((entry) => docAction(entry.task)),
  }));
  const areas = INDICATOR_AREAS.map((name) => ({
    name,
    codes: indicators
      .filter((item) => item.area === name)
      .map((item) => {
        const edition = input.editions.get(item.code);
        return `${labels.get(item.code)}${edition ? ` (${edition} n.e.)` : ""}`;
      }),
  })).filter((area) => area.codes.length > 0);

  const text = [
    ...areas.flatMap((area) => area.codes),
    ...list.flatMap((item) => [
      item.text,
      item.situation ?? "",
      ...item.goals.flatMap((goal) => [goal.parts.map((part) => part.text).join(""), ...goal.notes]),
      ...item.actions.flatMap((action) => [action.title, action.responsibles, action.due, ...action.steps]),
    ]),
  ].join("\n");
  const names = { ...GLOSSARY, ...Object.fromEntries(input.areas.map((area) => [area.short, area.name])) };
  return {
    title: `Plano de Grupo ${plan.startYear}${plan.status === "rascunho" ? " – Rascunho" : ""}`,
    year: plan.startYear,
    dueYear,
    notes: [
      plan.status === "rascunho"
        ? `Rascunho de ${dateBR(input.issuedOn)}, ainda não aprovado.`
        : `${input.approvedOn ? `Aprovado em ${dateBR(input.approvedOn)}. ` : ""}Texto de ${dateBR(input.issuedOn)}, com as alterações feitas até esse dia.`,
      `As ações são as de ${plan.startYear}. As metas vencem no fim de ${dueYear}, salvo quando outro prazo está indicado.`,
      "Uma ação ou meta ligada a mais de um indicador é a mesma em todos, com registro único de execução.",
      ...(text.includes("n.e.") ? ["“n.e.”: número na nova edição do documento Façamos um Plano de Grupo."] : []),
    ],
    areas,
    indicators: list,
    legend: Object.entries(names)
      .filter(([short, name]) => short !== name && isAcronym(short) && mentions(text, short))
      .map(([short, name]) => ({ short, name }))
      .sort((a, b) => a.short.localeCompare(b.short, "pt-BR", { sensitivity: "base" })),
  };
}

/** "DME", "EpUD", "n.e."; um nome curto comum ("Chefias") dispensa legenda. */
const isAcronym = (short: string) => /\p{Lu}.*\p{Lu}/u.test(short) || short.includes(".");
/** A sigla inteira no texto, também no plural ("APFs"). */
const mentions = (text: string, short: string) =>
  new RegExp(`(?<![\\p{L}\\d])${short.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?![\\p{L}\\d])`, "u").test(text);

function stageMonths(from: string, to: string) {
  const [start, end] = [Number(from.slice(5, 7)), Number(to.slice(5, 7))];
  return from.slice(0, 4) === to.slice(0, 4)
    ? monthsLabel(Array.from({ length: end - start + 1 }, (_, i) => start + i)) || "Ano todo"
    : `${monthsLabel([start])}/${from.slice(2, 4)}-${monthsLabel([end])}/${to.slice(2, 4)}`;
}

/** Nome do rodapé e do arquivo. */
export const groupPlanFooter = (year: number) => `Documento 2 - Plano de Grupo ${year}`;
export const groupPlanFile = (year: number, issuedOn: string) => `doc-02-plano-de-grupo-${year}-${issuedOn}.pdf`;
