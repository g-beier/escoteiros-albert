// Nomes curtos ("resumir nomes"): a sigla da área, o apelido do adulto, o nome curto da ação ou do evento.

import { AREA_COLOR_FILL, type AreaColor, type Responsible, type TaskOrigin, type TaskRow } from "@/lib/tasks/model";
import { monthName, shortRange } from "@/lib/tasks/dates";
import { BRANCH_COLORS } from "@/lib/associates/reports";

/** "A", "A e B", "A, B e C" (como a planilha: "Presidente, DME e chefias"). */
export function joinPt(items: string[]): string {
  const list = items.filter(Boolean);
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}`;
}

export const responsiblesLabel = (responsibles: Pick<Responsible, "label">[]) =>
  joinPt(responsibles.map((r) => r.label));

/** Nome curto de uma ação ou evento: o curto, senão o título. */
export const shortTitle = (item: { short: string | null; title: string }) => item.short ?? item.title;

/** Origens no formato da coluna INDICADOR: "(069-070-071)", "(calendário)", "Doc01"; juntas por " · ". */
export function originsLabel(origins: TaskOrigin[]): string {
  const codes = origins.flatMap((o) => (o.kind === "indicador" ? [o.code] : []));
  const parts: string[] = [];
  if (codes.length) parts.push(`(${codes.join("-")})`);
  if (origins.some((o) => o.kind === "calendario")) parts.push("(calendário)");
  for (const o of origins) if (o.kind === "documento") parts.push(o.label);
  return parts.join(" · ");
}

/** Lê o campo de origem digitado: "059, 070; calendário; Doc01" → origens. Códigos de 1 a 3 dígitos viram 3. */
export function parseOrigins(text: string): TaskOrigin[] {
  const out: TaskOrigin[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/[;,()\n]+|\s-\s|-(?=\d)/)) {
    const part = raw.trim();
    if (!part) continue;
    let origin: TaskOrigin;
    if (/^\d{1,3}$/.test(part)) origin = { kind: "indicador", code: part.padStart(3, "0") };
    else if (/^calend[aá]rio$/i.test(part)) origin = { kind: "calendario" };
    else origin = { kind: "documento", label: part.slice(0, 40) };
    const key = origin.kind === "indicador" ? origin.code : origin.kind === "documento" ? `d:${origin.label}` : "c";
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(origin);
  }
  return out;
}

/** Texto do campo de origem a partir das origens (inverso de `parseOrigins`). */
export function originsInput(origins: TaskOrigin[]): string {
  return origins
    .map((o) => (o.kind === "indicador" ? o.code : o.kind === "calendario" ? "calendário" : o.label))
    .join("; ");
}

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

/** Cor do cartão de uma ação: a do primeiro responsável. */
export function taskFill(
  responsibles: Pick<Responsible, "color" | "sectionId">[],
  branchOf: (sectionId: string) => string | null,
) {
  const first = responsibles[0];
  if (!first) return AREA_COLOR_FILL.azul;
  return areaFill(first.color, first.sectionId ? branchOf(first.sectionId) : null);
}

/**
 * Data da ação como na coluna DATA da planilha: o texto livre ("Sempre", "A cada ciclo de programa"), senão calculado:
 * "Até 10.05" / "Até ABRIL" (prazo até), "Maio" (ação do mês), "Semestralmente" / "Primeiro semestre", o período do
 * evento ("16–17.01") ou a data.
 */
export function taskDateLabel(
  task: Pick<TaskRow, "dateText" | "kind" | "dueOn" | "eventStartsOn" | "eventEndsOn" | "eventRegistrationUntil"> &
    Partial<Pick<TaskRow, "cadence" | "dueKind" | "semesters">>,
  year?: number,
): string {
  if (task.dateText) return task.dateText;
  if (task.dueOn && task.dueKind === "mes") return monthName(task.dueOn);
  if (task.dueOn && (task.dueKind === "ate" || task.kind === "pontual"))
    return `Até ${shortRange(task.dueOn, null, year)}`;
  if (task.dueOn) return shortRange(task.dueOn, null, year);
  if (task.cadence === "semestral" && task.semesters?.length) {
    return task.semesters.length === 2
      ? "Semestralmente"
      : task.semesters[0] === 1
        ? "Primeiro semestre"
        : "Segundo semestre";
  }
  if (task.kind === "inscricao" && task.eventRegistrationUntil)
    return `Até ${shortRange(task.eventRegistrationUntil, null, year)}`;
  if (task.eventStartsOn) return shortRange(task.eventStartsOn, task.eventEndsOn, year);
  return task.kind === "continua" || task.cadence === "continua" ? "Sempre" : "";
}
