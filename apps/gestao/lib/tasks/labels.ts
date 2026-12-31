// Nomes curtos ("resumir nomes"): a sigla da área, o apelido do adulto, o nome curto da ação ou do evento.

import {
  type Adult,
  AREA_COLOR_FILL,
  type Area,
  type AreaColor,
  type DateOption,
  type EventPendingField,
  type EventPart,
  PART_MODE_SHORT,
  type Responsible,
  type TaskOrigin,
  type TaskRow,
} from "@/lib/tasks/model";
import { monthName, monthsLabel, optionsLabel, shortRange } from "@/lib/tasks/dates";
import { BRANCH_COLORS } from "@/lib/associates/reports";

/** "A", "A e B", "A, B e C" (como a planilha: "Presidente, DME e Chefias"). */
export function joinPt(items: string[]): string {
  const list = items.filter(Boolean);
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}`;
}

/** "Presidente, DME e Chefias"; sem responsável (marcado a definir), "A definir". */
export const responsiblesLabel = (responsibles: Pick<Responsible, "label">[]) =>
  responsibles.length ? joinPt(responsibles.map((r) => r.label)) : "A definir";

/** Área que responde como "Seção de serviço" numa ação do plano `planId` no mês `month` (aaaa-mm-01), ou nulo. */
export type ServiceResolver = (planId: string, month: string) => Responsible | null;

/**
 * Seção de serviço de cada mês (Plano do ano › meses) → a área da seção, como responsável. Sem seção no mês, ou sem área
 * da seção, nulo (o responsável fica "Seção de serviço").
 */
export function serviceResolver(
  months: { planId: string; month: string; serviceSectionId: string | null }[],
  areas: Pick<Area, "id" | "name" | "short" | "color" | "sectionId">[],
): ServiceResolver {
  const bySection = new Map(areas.filter((a) => a.sectionId).map((a) => [a.sectionId!, a]));
  const byMonth = new Map(months.map((m) => [`${m.planId}|${m.month.slice(0, 7)}`, m.serviceSectionId]));
  return (planId, month) => {
    const sectionId = byMonth.get(`${planId}|${month.slice(0, 7)}`);
    const area = sectionId ? bySection.get(sectionId) : undefined;
    return area
      ? {
          associateId: null,
          areaId: area.id,
          service: false,
          label: area.short,
          name: area.name,
          color: area.color,
          sectionId: area.sectionId,
        }
      : null;
  };
}

/** Troca o responsável "Seção de serviço" pela área da seção de serviço do mês (sem repetir uma área já listada). */
export function resolveService<R extends Responsible>(responsibles: R[], service: Responsible | null): Responsible[] {
  if (!service || !responsibles.some((r) => r.service)) return responsibles;
  const out: Responsible[] = [];
  for (const r of responsibles) {
    const next = r.service ? service : r;
    if (!out.some((o) => o.areaId && o.areaId === next.areaId)) out.push(next);
  }
  return out;
}

/** Nome curto de uma ação ou evento: o curto, senão o título. */
export const shortTitle = (item: { short: string | null; title: string }) => item.short ?? item.title;

export function eventThemeLabel(theme: string | null, pending: readonly EventPendingField[]) {
  return theme?.trim() || (pending.includes("tema") ? "Tema a definir" : null);
}

export function taskEventContext(task: Pick<TaskRow, "kind" | "eventTitle" | "eventTheme" | "eventPendingFields">) {
  if (!task.eventTitle) return null;
  const theme = eventThemeLabel(task.eventTheme, task.eventPendingFields);
  if (task.kind === "evento") return theme;
  return theme ? `${task.eventTitle} · ${theme}` : null;
}

/** Origens para ler, cada indicador com os códigos unidos a ele: "(069-070-071) · (110) · Calendário". */
export const originsLabel = (origins: TaskOrigin[]): string =>
  [
    ...origins.flatMap((o) => (o.kind === "indicador" ? [`(${[o.code, ...(o.merged ?? [])].join("-")})`] : [])),
    ...origins.flatMap((o) => (o.kind === "outra" ? [o.name] : [])),
  ].join(" · ");

/** Código de indicador digitado: 1 a 3 dígitos viram 3; g1 vira G01 (do grupo). Nulo = não é código. */
function indicatorCode(text: string): string | null {
  if (/^\d{1,3}$/.test(text)) return text.padStart(3, "0");
  return /^g\d{1,2}$/i.test(text) ? `G${text.slice(1).padStart(2, "0")}` : null;
}

/** O que não vale como nome de origem: separaria ou viraria código no texto da planilha (`parseOrigins`). */
export function originNameIssue(name: string): string | null {
  if (/[;\n]/.test(name) || name.startsWith("(")) return "Use um nome sem ponto e vírgula e sem parêntese no começo.";
  return indicatorCode(name) ? "Este nome parece o código de um indicador." : null;
}

/**
 * Lê a coluna de origem da planilha: "059, 070; Calendário; Doc01" ou "(069-070-071)" → origens. O ponto e vírgula separa;
 * vírgula e hífen só separam quando há códigos.
 */
export function parseOrigins(text: string): TaskOrigin[] {
  const out = new Map<string, TaskOrigin>();
  for (const raw of text.split(/[;\n]+|(?<=\))\s*(?=\()/)) {
    const part = raw
      .trim()
      .replace(/^\((.*)\)$/, "$1")
      .trim();
    if (!part) continue;
    const pieces = part.split(/\s*,\s*|\s*-\s*(?=g?\d)/i).filter(Boolean);
    for (const piece of pieces.some((item) => indicatorCode(item)) ? pieces : [part]) {
      const code = indicatorCode(piece);
      if (code) out.set(code, { kind: "indicador", code });
      else out.set(`n:${piece.toLowerCase()}`, { kind: "outra", name: piece });
    }
  }
  return [...out.values()];
}

/** Texto do campo de origem a partir das origens (inverso de `parseOrigins`). */
export const originsInput = (origins: TaskOrigin[]) =>
  origins.map((o) => (o.kind === "indicador" ? o.code : o.name)).join("; ");

/** Cor de fundo de um responsável/área: cor escolhida, ou a do ramo da seção, senão azul. */
export function areaFill(color: AreaColor | null, sectionBranch?: string | null): string {
  if (color) return AREA_COLOR_FILL[color];
  if (sectionBranch && sectionBranch in BRANCH_COLORS)
    return BRANCH_COLORS[sectionBranch as keyof typeof BRANCH_COLORS];
  return AREA_COLOR_FILL.azul;
}

/** Cor de uma seção pelo ramo (eventos, presença, reservas). */
export function sectionFill(branch: string | null | undefined): string {
  if (branch && branch in BRANCH_COLORS) return BRANCH_COLORS[branch as keyof typeof BRANCH_COLORS];
  return AREA_COLOR_FILL.azul;
}

/** Ramo de cada escotista: o da primeira seção ativa em que atua; sem seção, null. */
export function scouterBranches(
  adults: Pick<Adult, "id" | "scouterSectionIds">[],
  sections: { id: string; branch: string | null; active: boolean }[],
): (associateId: string) => string | null {
  const active = sections.filter((section) => section.active);
  const branches = new Map(
    adults.map((adult) => [
      adult.id,
      active.find((section) => adult.scouterSectionIds.includes(section.id))?.branch ?? null,
    ]),
  );
  return (associateId) => branches.get(associateId) ?? null;
}

/**
 * Cor do cartão de uma ação: a do primeiro responsável. Área: a cor escolhida ou a do ramo da seção; escotista: a do
 * ramo em que atua; os demais (dirigente, sem seção), azul.
 */
export function taskFill(
  responsibles: Pick<Responsible, "color" | "sectionId" | "associateId">[],
  branchOf: (sectionId: string) => string | null,
  scouterBranchOf: (associateId: string) => string | null,
) {
  const first = responsibles[0];
  if (!first) return AREA_COLOR_FILL.azul;
  if (first.associateId) return sectionFill(scouterBranchOf(first.associateId));
  return areaFill(first.color, first.sectionId ? branchOf(first.sectionId) : null);
}

/** Cor de um evento sem cor própria: cinza é só o cancelado, então um responsável cinza dá o azul de sempre. */
export const eventFill = (fill: string) => (fill === AREA_COLOR_FILL.cinza ? AREA_COLOR_FILL.azul : fill);

/** Datas das partes de um evento: "EAD 24.2-3.4 · Pres. 10-11.4". */
export const partsLabel = (parts: EventPart[], year?: number) =>
  parts.map((p) => `${PART_MODE_SHORT[p.mode]} ${shortRange(p.startsOn, p.endsOn, year)}`).join(" · ");

/** Datas de um evento: as partes; senão com as alternativas, "17 ou 24.4"; senão "16-17.1". */
export function eventDatesLabel(
  e: { startsOn: string; endsOn: string | null; alternatives?: DateOption[]; parts?: EventPart[] },
  year?: number,
): string {
  if (e.parts?.length) return partsLabel(e.parts, year);
  return optionsLabel([{ startsOn: e.startsOn, endsOn: e.endsOn }, ...(e.alternatives ?? [])], year);
}

export function taskDateLabel(
  task: Pick<TaskRow, "dateText" | "kind" | "dueOn" | "eventStartsOn" | "eventEndsOn" | "eventRegistrationUntil"> &
    Partial<Pick<TaskRow, "cadence" | "dueKind" | "eventAlternatives" | "eventParts" | "months" | "eventDateLabel">>,
  year?: number,
): string {
  if (task.kind === "evento" && task.eventStartsOn && task.eventDateLabel) return task.eventDateLabel;
  // A preparação sem prazo próprio acompanha o calendário, inclusive quando a planilha trouxe a data antiga em texto.
  const followsEventDate = task.kind === "evento" && task.eventStartsOn && !task.dueOn;
  if (task.dateText && !followsEventDate) return task.dateText;
  // sem data fixa feita uma vez: os meses marcados são o prazo ("mar, jun"; todos = "Sem data fixa")
  if (task.kind === "sem_data" && task.cadence === "unica") return monthsLabel(task.months ?? []) || "Sem data fixa";
  if (task.dueOn && task.dueKind === "mes") return monthName(task.dueOn);
  if (task.dueOn && task.dueKind === "ate") return `Até ${shortRange(task.dueOn, null, year)}`;
  if (task.dueOn) return shortRange(task.dueOn, null, year);
  if (task.cadence === "etapas") return "Conforme etapas";
  if (task.eventStartsOn)
    return eventDatesLabel(
      {
        startsOn: task.eventStartsOn,
        endsOn: task.eventEndsOn,
        alternatives: task.eventAlternatives,
        parts: task.eventParts,
      },
      year,
    );
  if (task.kind === "sem_data") return task.cadence === "continua" ? "Ao longo do ano" : "Sem data fixa";
  return task.kind === "continua" ? "Sempre" : "";
}
