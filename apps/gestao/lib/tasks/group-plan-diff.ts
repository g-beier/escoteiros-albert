// O que mudou no Plano de Grupo entre duas versões (`group_plan_snapshot`), como num git diff: por indicador, meta e ação,
// campo a campo e palavra a palavra. Puro.
import {
  GOAL_OUTCOME_LABELS,
  answerLabel,
  plainStatement,
  type Answer,
  type GoalOutcome,
} from "@/lib/tasks/group-plan";
import { shortRange } from "@/lib/tasks/dates";
import { taskDateLabel } from "@/lib/tasks/labels";
import type { TaskRow, TaskStage } from "@/lib/tasks/model";

type SnapshotResponsible = { areaId: string | null; associateId: string | null; service: boolean };
export type SnapshotTask = Pick<
  TaskRow,
  | "id"
  | "title"
  | "kind"
  | "cadence"
  | "startsOn"
  | "dueOn"
  | "dueKind"
  | "dateText"
  | "months"
  | "eventStartsOn"
  | "eventEndsOn"
  | "eventRegistrationUntil"
  | "eventDateLabel"
> & { stages: Omit<TaskStage, "id">[]; responsibles: SnapshotResponsible[]; codes: string[] };
export type PlanSnapshot = {
  indicators: { code: string; area: string; text: string; answer: Answer | null; situation: string | null }[];
  goals: {
    id: string;
    statement: string;
    dueYear: number;
    verification: string | null;
    areaId: string | null;
    outcome: GoalOutcome | null;
    codes: string[] | null;
  }[];
  tasks: SnapshotTask[];
};

export type DiffPart = { text: string; op: "igual" | "saiu" | "entrou" };

/** Diferença por palavras (maior sequência comum), com os trechos seguidos do mesmo tipo juntos. */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = before.match(/\s+|[^\s]+/g) ?? [];
  const b = after.match(/\s+|[^\s]+/g) ?? [];
  const common = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
  const parts: DiffPart[] = [];
  const push = (text: string, op: DiffPart["op"]) => {
    const last = parts.at(-1);
    if (last?.op === op) last.text += text;
    else parts.push({ text, op });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push(a[i++], "igual");
      j++;
    } else if (i < a.length && (j === b.length || common[i + 1][j] >= common[i][j + 1])) push(a[i++], "saiu");
    else push(b[j++], "entrou");
  }
  return parts;
}

export type FieldDiff = { label: string; parts: DiffPart[] };
export type ItemDiff = {
  kind: "indicador" | "meta" | "acao";
  id: string;
  title: string;
  op: "entrou" | "saiu" | "mudou";
  codes: string[];
  fields: FieldDiff[];
};
/** Nome curto de quem responde; quem foi excluído do cadastro não volta a aparecer. */
export type DiffNames = { area: (id: string) => string | undefined; adult: (id: string) => string | undefined };

type Fields = [label: string, value: string][];

function diffItems<T>(
  kind: ItemDiff["kind"],
  before: T[],
  after: T[],
  idOf: (item: T) => string,
  describe: (item: T) => { title: string; codes: string[]; fields: Fields },
): ItemDiff[] {
  const old = new Map(before.map((item) => [idOf(item), item]));
  const kept = new Set(after.map(idOf));
  const out: ItemDiff[] = [];
  const whole = (item: T, op: "entrou" | "saiu") => {
    const { title, codes, fields } = describe(item);
    out.push({
      kind,
      id: idOf(item),
      title,
      op,
      codes,
      fields: fields.flatMap(([label, value]) => (value ? [{ label, parts: [{ text: value, op }] }] : [])),
    });
  };
  for (const item of after) {
    const previous = old.get(idOf(item));
    if (!previous) {
      whole(item, "entrou");
      continue;
    }
    const was = describe(previous).fields;
    const now = describe(item);
    const fields = now.fields.flatMap(([label, value], index) =>
      value === was[index][1] ? [] : [{ label, parts: wordDiff(was[index][1], value) }],
    );
    if (fields.length) out.push({ kind, id: idOf(item), title: now.title, op: "mudou", codes: now.codes, fields });
  }
  for (const item of before) if (!kept.has(idOf(item))) whole(item, "saiu");
  return out;
}

const spaced = (codes: string[] | null) => [...(codes ?? [])].sort().join(", ");

export function diffPlans(before: PlanSnapshot, after: PlanSnapshot, year: number, names: DiffNames): ItemDiff[] {
  const who = (list: SnapshotResponsible[]) =>
    list
      .map((r) =>
        r.service
          ? "Seção de serviço"
          : ((r.areaId ? names.area(r.areaId) : r.associateId ? names.adult(r.associateId) : null) ??
            "(fora do cadastro)"),
      )
      .join(", ");
  return [
    ...diffItems(
      "indicador",
      before.indicators,
      after.indicators,
      (i) => i.code,
      (i) => ({
        title: i.text,
        codes: [i.code],
        fields: [
          ["Indicador", i.text],
          ["Resposta", i.answer ? answerLabel(i.answer) : ""],
          ["Situação atual", i.situation ?? ""],
        ],
      }),
    ),
    ...diffItems(
      "meta",
      before.goals,
      after.goals,
      (g) => g.id,
      (g) => ({
        title: plainStatement(g.statement),
        codes: g.codes ?? [],
        fields: [
          ["Meta", plainStatement(g.statement)],
          ["Prazo", `fim de ${g.dueYear}`],
          ["Verificação", g.verification ?? ""],
          ["Responsável", g.areaId ? (names.area(g.areaId) ?? "(fora do cadastro)") : ""],
          ["Indicadores", spaced(g.codes)],
          ["Resultado", g.outcome ? GOAL_OUTCOME_LABELS[g.outcome] : ""],
        ],
      }),
    ),
    ...diffItems(
      "acao",
      before.tasks,
      after.tasks,
      (t) => t.id,
      (t) => ({
        title: t.title,
        codes: t.codes,
        fields: [
          ["Ação", t.title],
          ["Responsáveis", who(t.responsibles)],
          ["Prazo", taskDateLabel(t, year)],
          ["Etapas", t.stages.map((s) => `${s.label} (${shortRange(s.startsOn, s.endsOn, year)})`).join("; ")],
          ["Indicadores", spaced(t.codes)],
        ],
      }),
    ),
  ];
}
