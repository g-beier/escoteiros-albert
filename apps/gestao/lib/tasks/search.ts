// Busca das Ações: o texto em que um evento é procurado (tela de Eventos e busca do Início) e a ordem dos resultados.

import { normalizeSearch } from "@/lib/inventory/search";
import { eventDatesLabel, responsiblesLabel, taskDateLabel } from "@/lib/tasks/labels";
import type { EventRow, TaskRow } from "@/lib/tasks/model";

const hasTerms = (text: string, terms: string[]) => {
  const normalized = normalizeSearch(text);
  return terms.every((term) => normalized.includes(term));
};

/** Evento com todas as palavras (`searchTerms`) no nome, apelido, tema ou local. */
export const eventMatches = (
  event: Pick<EventRow, "title" | "short" | "theme" | "location" | "parts">,
  terms: string[],
) =>
  hasTerms(
    [event.title, event.short, event.theme, event.location, ...event.parts.map((part) => part.location)].join(" "),
    terms,
  );

type Ranked = { inTitle: boolean; from: string; until: string };

/** Primeiro quem tem as palavras no nome; depois o que está por vir, do mais próximo, e por fim o que já passou, do mais recente. */
const compare = (today: string) => (a: Ranked, b: Ranked) => {
  if (a.inTitle !== b.inTitle) return a.inTitle ? -1 : 1;
  const aPast = a.until < today;
  const bPast = b.until < today;
  if (aPast !== bPast) return aPast ? 1 : -1;
  return aPast ? b.until.localeCompare(a.until) : a.from.localeCompare(b.from);
};

function ranked<T>(items: T[], today: string, rank: (item: T) => Ranked): T[] {
  const order = compare(today);
  return items
    .map((item) => ({ item, rank: rank(item) }))
    .sort((a, b) => order(a.rank, b.rank))
    .map(({ item }) => item);
}

const titleText = (item: { title: string; short: string | null }) => `${item.title} ${item.short ?? ""}`;

export const rankEvents = (events: EventRow[], terms: string[], today: string) =>
  ranked(
    events.filter((event) => eventMatches(event, terms)),
    today,
    (event) => ({
      inTitle: hasTerms(titleText(event), terms),
      from: event.startsOn,
      until: event.endsOn ?? event.startsOn,
    }),
  );

/**
 * Ações já filtradas pelas palavras. A ação que acompanha um evento repete o nome dele: some quando o próprio evento
 * está entre os achados (`eventIds`). Sem data, vale o ano do plano.
 */
export const rankTasks = (tasks: TaskRow[], eventIds: ReadonlySet<string>, terms: string[], today: string) =>
  ranked(
    tasks.filter((task) => !(task.kind === "evento" && task.eventId && eventIds.has(task.eventId))),
    today,
    (task) => {
      const day = task.dueOn ?? task.eventStartsOn;
      return {
        inTitle: hasTerms(titleText(task), terms),
        from: day ?? `${task.planYear}-12-31`,
        until: day ?? `${task.planYear}-12-31`,
      };
    },
  );

/** "16-17.1 · Diretoria"; de outro ano, com o ano. */
export function eventDetail(event: EventRow, year: number): string {
  const dates = event.pendingFields.includes("data") ? "Data a definir" : eventDatesLabel(event, year);
  return [dates, event.outcome === "cancelado" && "cancelado", event.organizerShort ?? event.organizerName]
    .filter(Boolean)
    .join(" · ");
}

export function taskDetail(task: TaskRow, year: number): string {
  const dated = task.dueOn ?? task.eventStartsOn;
  return [
    taskDateLabel(task, year),
    !dated && task.planYear !== year && task.planYear,
    responsiblesLabel(task.responsibles),
  ]
    .filter(Boolean)
    .join(" · ");
}
