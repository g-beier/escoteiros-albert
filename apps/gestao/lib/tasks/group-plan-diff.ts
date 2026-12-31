// O que mudou no ano entre duas versões (`group_plan_snapshot`), como num git diff: por indicador, meta, evento e ação,
// campo a campo e palavra a palavra. Puro.
import {
  GOAL_OUTCOME_LABELS,
  answerLabel,
  plainStatement,
  type Answer,
  type GoalOutcome,
} from "@/lib/tasks/group-plan";
import { shortRange } from "@/lib/tasks/dates";
import { eventDatesLabel, taskDateLabel } from "@/lib/tasks/labels";
import { TASK_STATE_LABELS } from "@/lib/tasks/periods";
import type { DateOption, EventPart, EventPendingField, TaskOutcome, TaskRow, TaskStage } from "@/lib/tasks/model";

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
> & {
  stages: Omit<TaskStage, "id">[];
  responsibles: SnapshotResponsible[];
  codes: string[] | null;
  eventId?: string | null;
  /** Origens que não são indicador. Ausente nas versões de antes de guardá-las: não se compara. */
  origins?: string[];
  /** Ausente = de antes de existir cancelar (nenhuma estava). */
  outcome?: TaskOutcome | null;
  outcomeNote?: string | null;
};
export type SnapshotEvent = {
  id: string;
  title: string;
  startsOn: string;
  endsOn: string | null;
  timeText: string | null;
  location: string | null;
  theme: string | null;
  registrationUntil: string | null;
  cancelled: boolean;
  pending: EventPendingField[];
  organizer: string;
  sections: string[];
  alternatives: DateOption[];
  parts: EventPart[];
};
export type PlanSnapshot = {
  /** Versão com o ano inteiro. Sem ele (guardada antes do ano único): só as ações com indicador, sem eventos. */
  scope?: "ano";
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
  events?: SnapshotEvent[];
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
  kind: "indicador" | "meta" | "evento" | "acao";
  id: string;
  title: string;
  op: "entrou" | "saiu" | "mudou";
  codes: string[];
  fields: FieldDiff[];
  /** Faz parte do Plano de Grupo: indicador, meta ou o que tem (ou tinha) indicador. */
  inPlan: boolean;
  /** A ação que acompanha o evento, comparada junto com ele. */
  taskId?: string;
};
/** Nome curto de quem responde; quem foi excluído do cadastro não volta a aparecer. */
export type DiffNames = {
  area: (id: string) => string | undefined;
  adult: (id: string) => string | undefined;
};

type Described = { title: string; codes: string[]; fields: [label: string, value: string][]; taskId?: string };

function diffItems<T>(
  kind: ItemDiff["kind"],
  before: T[],
  after: T[],
  idOf: (item: T) => string,
  describe: (item: T) => Described,
): ItemDiff[] {
  const old = new Map(before.map((item) => [idOf(item), item]));
  const kept = new Set(after.map(idOf));
  const out: ItemDiff[] = [];
  const inPlan = (...codes: string[][]) => kind === "indicador" || kind === "meta" || codes.some((list) => list.length);
  const whole = (item: T, op: "entrou" | "saiu") => {
    const { title, codes, fields, taskId } = describe(item);
    out.push({
      taskId,
      inPlan: inPlan(codes),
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
    const was = describe(previous);
    const now = describe(item);
    const fields = now.fields.flatMap(([label, value], index) =>
      value === was.fields[index][1] ? [] : [{ label, parts: wordDiff(was.fields[index][1], value) }],
    );
    if (fields.length)
      out.push({
        kind,
        id: idOf(item),
        title: now.title,
        op: "mudou",
        codes: now.codes,
        fields,
        inPlan: inPlan(was.codes, now.codes),
        taskId: now.taskId,
      });
  }
  for (const item of before) if (!kept.has(idOf(item))) whole(item, "saiu");
  return out;
}

const spaced = (codes: string[] | null) => [...(codes ?? [])].sort().join(", ");

/**
 * O ponto de partida quando a primeira versão é de antes do ano único: dela vêm indicadores, metas, ações com indicador e
 * as datas dos eventos dessas ações; o que ela não guardava (as outras ações e os eventos) vem da primeira versão completa.
 */
export function completeBaseline(first: PlanSnapshot, full: PlanSnapshot): PlanSnapshot {
  if (first.scope === "ano") return first;
  const known = new Set(first.tasks.map((task) => task.id));
  const eventOf = new Map(full.tasks.map((task) => [task.id, task.eventId]));
  const dates = new Map(
    first.tasks.flatMap((task) => {
      const eventId = eventOf.get(task.id);
      return eventId && task.eventStartsOn ? [[eventId, task] as const] : [];
    }),
  );
  return {
    ...first,
    scope: "ano",
    tasks: [
      ...first.tasks.map((task) => ({ ...task, eventId: eventOf.get(task.id) })),
      ...full.tasks.filter((task) => !task.codes?.length && !known.has(task.id)),
    ],
    events: full.events?.map((event) => {
      const was = dates.get(event.id);
      return was
        ? {
            ...event,
            startsOn: was.eventStartsOn!,
            endsOn: was.eventEndsOn,
            registrationUntil: was.eventRegistrationUntil,
          }
        : event;
    }),
  };
}

/** Com um dos lados de antes do ano único, só dá para comparar o que os dois guardavam. */
function comparable(before: PlanSnapshot, after: PlanSnapshot): [PlanSnapshot, PlanSnapshot] {
  if (before.scope === "ano" && after.scope === "ano") return [before, after];
  const cut = (side: PlanSnapshot, other: PlanSnapshot): PlanSnapshot => {
    const there = new Set(other.tasks.map((task) => task.id));
    return { ...side, events: [], tasks: side.tasks.filter((task) => task.codes?.length || there.has(task.id)) };
  };
  return [cut(before, after), cut(after, before)];
}

type TrackedEvent = { event: SnapshotEvent; task?: SnapshotTask };
/** Evento e a ação que o acompanha são uma coisa só na comparação, como na tela. */
function splitEvents({ events = [], tasks }: PlanSnapshot) {
  const tracking = new Map(
    tasks.flatMap((task) => (task.kind === "evento" && task.eventId ? [[task.eventId, task] as const] : [])),
  );
  const list = events.map((event): TrackedEvent => ({ event, task: tracking.get(event.id) }));
  const merged = new Set(list.map(({ task }) => task?.id));
  return { events: list, tasks: tasks.filter((task) => !merged.has(task.id)) };
}

export function diffPlans(from: PlanSnapshot, to: PlanSnapshot, year: number, names: DiffNames): ItemDiff[] {
  const [before, after] = comparable(from, to);
  const [old, now] = [splitEvents(before), splitEvents(after)];
  const who = (list: SnapshotResponsible[]) =>
    list
      .map((r) =>
        r.service
          ? "Seção de serviço"
          : ((r.areaId ? names.area(r.areaId) : r.associateId ? names.adult(r.associateId) : null) ??
            "(fora do cadastro)"),
      )
      .join(", ");
  // uma versão de antes de guardar as origens não diz quais eram: comparar mostraria como novo o que já estava
  const knowsOrigins = [before, after].every((side) => side.tasks.every((task) => task.origins));
  const originsOf = (task?: SnapshotTask) => (knowsOrigins ? (task?.origins ?? []).join(", ") : "");
  const outcomeOf = (task: SnapshotTask) =>
    task.outcome ? [TASK_STATE_LABELS[task.outcome], task.outcomeNote].filter(Boolean).join(": ") : "";
  const stagesOf = (task: SnapshotTask) =>
    task.stages.map((s) => `${s.label} (${shortRange(s.startsOn, s.endsOn, year)})`).join("; ");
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
      "evento",
      old.events,
      now.events,
      ({ event }) => event.id,
      ({ event: e, task: t }) => {
        const or = (value: string | null, field: EventPendingField) =>
          e.pending.includes(field) ? [value, "a definir"].filter(Boolean).join(", ") : (value ?? "");
        return {
          title: e.title,
          codes: t?.codes ?? [],
          taskId: t?.id,
          fields: [
            ["Evento", e.title],
            ["Situação", e.cancelled ? "Cancelado" : ""],
            ["Data", or(eventDatesLabel(e, year), "data")],
            ["Horário", or(e.timeText, "horario")],
            ["Local", or([e.location, ...e.parts.map((part) => part.location)].filter(Boolean).join("; "), "local")],
            ["Tema", or(e.theme, "tema")],
            ["Inscrições", e.registrationUntil ? `até ${shortRange(e.registrationUntil, null, year)}` : ""],
            ["Órgão", e.organizer],
            ["Seções", e.sections.join(", ")],
            ["Acompanhamento", t ? "Sim" : ""],
            ["Ação", t && t.title !== e.title ? t.title : ""],
            ["Responsáveis", t ? who(t.responsibles) : ""],
            ["Prazo", t?.dueOn ? taskDateLabel(t, year) : ""],
            ["Etapas", t ? stagesOf(t) : ""],
            ["Indicadores", spaced(t?.codes ?? null)],
            ["Origem", originsOf(t)],
          ],
        };
      },
    ),
    ...diffItems(
      "acao",
      old.tasks,
      now.tasks,
      (t) => t.id,
      (t) => ({
        title: t.title,
        codes: t.codes ?? [],
        fields: [
          ["Ação", t.title],
          ["Situação", outcomeOf(t)],
          ["Responsáveis", who(t.responsibles)],
          ["Prazo", taskDateLabel(t, year)],
          ["Etapas", stagesOf(t)],
          ["Indicadores", spaced(t.codes)],
          ["Origem", originsOf(t)],
        ],
      }),
    ),
  ];
}
