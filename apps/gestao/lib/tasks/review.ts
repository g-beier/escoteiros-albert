// "Para revisar" e "a confirmar" nas Ações (050). Para revisar vem do banco (`toReview`); a confirmar é calculado:
// - marca prevista (gravada com data futura) cuja data já passou;
// - evento do grupo (órgão nem de fora nem comemorativo) que terminou e ainda não tem realização (realizado/cancelado).
import { dayMonth, monthName, shortRange } from "@/lib/tasks/dates";
import {
  CHECK_LABELS,
  EVENT_OUTCOME_LABELS,
  personShortName,
  TASK_KIND_LABELS,
  type EventRow,
  type TaskCheck,
  type TaskRow,
} from "@/lib/tasks/model";
import { closedAs } from "@/lib/tasks/periods";

/** Marca prevista cuja data passou: pede "aconteceu?". No próprio dia já dá para confirmar, mas ainda não cobra. */
export function checkToConfirm(check: Pick<TaskCheck, "planned" | "doneOn"> | null | undefined, today: string) {
  return !!check?.planned && !!check.doneOn && check.doneOn < today;
}

/** A marca prevista já pode ser confirmada (a data chegou). */
export function checkConfirmable(check: Pick<TaskCheck, "planned" | "doneOn"> | null | undefined, today: string) {
  return !!check?.planned && !!check.doneOn && check.doneOn <= today;
}

/** Evento do grupo que terminou sem realização confirmada. */
export function eventToConfirm(
  event: Pick<EventRow, "outcome" | "startsOn" | "endsOn" | "external" | "organizerId">,
  today: string,
  commemorative: ReadonlySet<string>,
) {
  if (event.outcome || event.external || commemorative.has(event.organizerId)) return false;
  return (event.endsOn ?? event.startsOn) < today;
}

export type ReviewItem = {
  kind: "task" | "event" | "check";
  id: string;
  title: string;
  /** Seção/pessoa e período da marca, data do evento… */
  detail: string;
  href: string;
};

/** O que espera revisão e o que espera confirmação, do ponto de vista de quem vê a tela. */
export function reviewQueue(input: {
  tasks: TaskRow[];
  events: EventRow[];
  checks: TaskCheck[];
  today: string;
  commemorative: ReadonlySet<string>;
  sectionName: (id: string) => string;
  /** Quem revisa as Ações vê tudo; os outros veem só o que é deles para confirmar. */
  canReview: boolean;
}) {
  const { checks, today, commemorative, sectionName, canReview } = input;
  // ano encerrado não muda mais: nada a revisar nem a confirmar nele
  const tasks = input.tasks.filter((t) => t.planStatus !== "encerrado");
  const events = input.events.filter((e) => e.planStatus !== "encerrado");
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const mineEvent = new Set(tasks.filter((t) => t.mine && t.kind === "evento" && t.eventId).map((t) => t.eventId!));
  const checkDetail = (c: TaskCheck, task: TaskRow) => {
    const unit = c.sectionId
      ? sectionName(c.sectionId)
      : c.associateId
        ? (() => {
            const p = task.people.find((person) => person.associateId === c.associateId);
            return p ? personShortName(p.name, p.nickname) : "Pessoa";
          })()
        : "";
    const period = c.period
      ? monthName(c.period)
      : c.stageId
        ? (task.stages.find((s) => s.id === c.stageId)?.label ?? "")
        : "";
    const mark = c.doneOn
      ? `${c.planned ? "prevista " : ""}${dayMonth(c.doneOn)}`
      : c.value
        ? CHECK_LABELS[c.value]
        : "";
    return [unit, period, mark].filter(Boolean).join(" · ");
  };
  const eventDetail = (e: EventRow) => [e.organizerName, shortRange(e.startsOn, e.endsOn)].join(" · ");
  const checkItem = (c: TaskCheck): ReviewItem | null => {
    const task = taskById.get(c.taskId);
    if (!task || !c.id) return null;
    return { kind: "check", id: c.id, title: task.title, detail: checkDetail(c, task), href: `/acoes/${task.id}` };
  };
  const toReview: ReviewItem[] = canReview
    ? [
        ...tasks
          .filter((t) => t.toReview)
          .map((t): ReviewItem => ({
            kind: "task",
            id: t.id,
            title: t.title,
            detail: TASK_KIND_LABELS[t.kind],
            href: `/acoes/${t.id}`,
          })),
        ...events
          .filter((e) => e.toReview)
          .map((e): ReviewItem => ({
            kind: "event",
            id: e.id,
            title: e.title,
            detail: [eventDetail(e), e.outcome && EVENT_OUTCOME_LABELS[e.outcome]].filter(Boolean).join(" · "),
            href: `/acoes/eventos#evento-${e.id}`,
          })),
        ...checks.filter((c) => c.toReview).flatMap((c) => checkItem(c) ?? []),
      ]
    : [];
  const confirmEvents = events
    .filter((e) => eventToConfirm(e, today, commemorative) && (canReview || mineEvent.has(e.id)))
    .map((e) => ({ event: e, detail: eventDetail(e) }));
  const confirmChecks = checks
    .filter((c) => {
      const task = taskById.get(c.taskId);
      return task && !closedAs(task) && checkToConfirm(c, today) && (canReview || task.mine);
    })
    .flatMap((c) => checkItem(c) ?? []);
  return { toReview, confirmEvents, confirmChecks };
}
