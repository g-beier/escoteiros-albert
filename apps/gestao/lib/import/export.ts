import { compareSections } from "@/lib/associates/model";
import { stagesText } from "@/lib/tasks/stages";
import {
  AUDIENCE_INITIAL_CHOICES,
  BRANCH_CHOICES,
  CONDITION_CHOICES,
  CONTROL_STATUS_CHOICES,
  DIRECTORATE_CHOICES,
  EXCLUSION_CHOICES,
  FUNCTION_CHOICES,
  ITEM_KIND_CHOICES,
  KINSHIP_CHOICES,
  REGISTRATION_CHOICES,
  VALUE_KIND_CHOICES,
  fileSpec,
  type FileKind,
} from "@/lib/import/contract";
import type { ImportState, StateStatus, StateTasks } from "@/lib/import/state";
import { showChoice, showDate } from "@/lib/import/plan";
import { writeImportCsv } from "@/lib/import/read";
import { nameKey } from "@/lib/import/values";
import { SERVICE_REF } from "@/lib/tasks/model";

/**
 * "Baixar dados atuais" e modelos: o mesmo formato do contrato, para conferir, corrigir numa planilha e reimportar
 * (a ida e volta dá tudo "igual": ver export.test.ts).
 */

export type PersonExport = {
  id: string;
  name: string;
  nickname: string | null;
  birth_date: string | null;
  branch: string;
  section: string | null;
  patrol: string | null;
  registration: string;
  joined_on: string | null;
  promise_date: string | null;
  active: boolean;
  left_on: string | null;
  notes: string | null;
};

export type SectionExport = { branch: string; section: string; patrol: string | null; active: boolean };

const header = (kind: FileKind) => fileSpec(kind).columns.map((column) => column.header);

export function peopleCsv(people: PersonExport[]): string {
  return writeImportCsv(
    header("pessoas"),
    people.map((p) => [
      p.id,
      p.name,
      p.nickname,
      showDate(p.birth_date),
      showChoice(BRANCH_CHOICES, p.branch),
      p.section,
      p.patrol,
      showChoice(REGISTRATION_CHOICES, p.registration),
      showDate(p.joined_on),
      showDate(p.promise_date),
      p.active ? "ativo" : "desligado",
      p.active ? "" : showDate(p.left_on),
      "",
      p.notes,
    ]),
  );
}

export function sectionsCsv(sections: SectionExport[]): string {
  return writeImportCsv(
    header("secoes"),
    sections.map((s) => [showChoice(BRANCH_CHOICES, s.branch), s.section, s.patrol, s.active ? "sim" : "não"]),
  );
}

export type FunctionExport = {
  person_id: string;
  person: string;
  birth_date: string | null;
  kind: string;
  title: string | null;
  section: string | null;
  started_on: string | null;
  ended_on: string | null;
  elected: boolean;
};

export type RelativeExport = {
  youth_id: string;
  youth: string;
  youth_birth: string | null;
  relative: string;
  kinship: string;
  kinship_note: string | null;
  legal: boolean;
  financial: boolean;
  relative_associate: string | null;
  notes: string | null;
};

const yesNo = (value: boolean) => (value ? "sim" : "não");

export function functionsCsv(functions: FunctionExport[]): string {
  return writeImportCsv(
    header("funcoes"),
    functions.map((f) => [
      f.person_id,
      f.person,
      showDate(f.birth_date),
      showChoice(FUNCTION_CHOICES, f.kind),
      f.title,
      f.section,
      showDate(f.started_on),
      showDate(f.ended_on),
      f.kind === "dirigente" ? yesNo(f.elected) : "",
    ]),
  );
}

export function relativesCsv(links: RelativeExport[]): string {
  return writeImportCsv(
    header("responsaveis"),
    links.map((l) => [
      l.youth_id,
      l.youth,
      showDate(l.youth_birth),
      l.relative,
      showChoice(KINSHIP_CHOICES, l.kinship),
      l.kinship_note,
      yesNo(l.legal),
      yesNo(l.financial),
      l.relative_associate,
      l.notes,
    ]),
  );
}

const initial = (audiences: Record<string, string | null>, audience: string) =>
  !(audience in audiences)
    ? "não"
    : audiences[audience] === null
      ? "sim"
      : showChoice(AUDIENCE_INITIAL_CHOICES, audiences[audience]);

export function itemsCsv(state: ImportState): string {
  return writeImportCsv(
    header("itens-controle"),
    state.items
      .filter((item) => item.active)
      .map((item) => [
        item.name,
        showChoice(DIRECTORATE_CHOICES, item.directorate),
        showChoice(ITEM_KIND_CHOICES, item.kind),
        showChoice(VALUE_KIND_CHOICES, item.valueKind),
        item.validityMonths,
        yesNo(item.removeOnLeave),
        initial(item.audiences, "jovem"),
        initial(item.audiences, "adulto"),
        initial(item.audiences, "responsavel"),
      ]),
  );
}

/** Célula do controle no formato que `parseControlCell` lê de volta. */
export function controlCell(status: StateStatus | undefined, valueKind: string): string {
  if (!status) return "";
  const label = showChoice(CONTROL_STATUS_CHOICES, status.status);
  let text: string;
  if (valueKind === "ano")
    text = status.status === "ok" && status.year ? String(status.year) : [label, status.year].filter(Boolean).join(" ");
  else if (valueKind === "data")
    text =
      status.status === "ok" && status.validUntil
        ? showDate(status.validUntil)
        : [label, showDate(status.validUntil)].filter(Boolean).join(" ");
  else if (valueKind === "data_registro")
    text =
      status.status === "ok" && status.statusDate
        ? showDate(status.statusDate)
        : [label, showDate(status.statusDate)].filter(Boolean).join(" ");
  else if (valueKind === "data_etapa")
    text =
      status.status === "pendente" && status.statusDate
        ? showDate(status.statusDate)
        : status.status === "ok"
          ? "OK"
          : label;
  else text = [label, showDate(status.statusDate)].filter(Boolean).join(" ");
  return status.note ? `${text} - ${status.note}` : text;
}

/** Matriz do controle: associados ativos e os responsáveis dos jovens ativos, uma coluna por item ativo. */
export function controlsCsv(state: ImportState): string {
  const items = state.items.filter((item) => item.active);
  const statusOf = new Map(state.statuses.map((s) => [`${s.associateId ?? s.relativeId}|${s.itemId}`, s]));
  const fixed = fileSpec("controle").columns.map((column) => column.header);
  const people = state.people.filter((p) => p.active);
  const byId = new Map(people.map((p) => [p.id, p]));
  const rows: (string | null)[][] = [];
  for (const p of people) {
    rows.push([
      p.branch === "adulto" ? "adulto" : "jovem",
      p.id,
      p.name,
      showDate(p.birth),
      "",
      "",
      ...items.map((item) => controlCell(statusOf.get(`${p.id}|${item.id}`), item.valueKind)),
    ]);
  }
  for (const relative of state.relatives) {
    const youth = state.links
      .map((l) => (l.relativeId === relative.id ? byId.get(l.associateId) : undefined))
      .find((p) => p && p.branch !== "adulto");
    if (!youth) continue;
    rows.push([
      "familiar",
      "",
      relative.name,
      "",
      youth.name,
      showDate(youth.birth),
      ...items.map((item) => controlCell(statusOf.get(`${relative.id}|${item.id}`), item.valueKind)),
    ]);
  }
  return writeImportCsv([...fixed, ...items.map((item) => item.name)], rows);
}

/** Início de período: `mm/aaaa` no dia 1º, senão a data. */
function startCell(iso: string) {
  return iso.endsWith("-01") ? `${iso.slice(5, 7)}/${iso.slice(0, 4)}` : showDate(iso);
}

/** Fim (exclusivo no banco, inclusivo no CSV): o mês anterior quando cai no dia 1º, senão o dia anterior. */
function endCell(iso: string | null) {
  if (!iso) return "";
  const date = new Date(`${iso}T00:00:00Z`);
  if (iso.endsWith("-01")) {
    date.setUTCMonth(date.getUTCMonth() - 1);
    return `${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;
  }
  date.setUTCDate(date.getUTCDate() - 1);
  return showDate(date.toISOString().slice(0, 10));
}

export function lifeCsv(state: ImportState): string {
  const people = new Map(state.people.map((p) => [p.id, p]));
  const rows: (string | number | null)[][] = [];
  const base = (associateId: string) => {
    const p = people.get(associateId);
    return p ? [p.id, p.name, showDate(p.birth)] : null;
  };
  const push = (associateId: string, cells: (string | number | null)[]) => {
    const who = base(associateId);
    if (who) rows.push([...who, ...cells]);
  };
  //          tipo, ramo, início, fim, outro grupo, motivo, data, título, descrição, estrela, entregue em
  for (const p of state.life.periods)
    push(p.associateId, [
      "período",
      showChoice(BRANCH_CHOICES, p.branch),
      startCell(p.started),
      endCell(p.ended),
      p.place,
      "",
      "",
      "",
      "",
      "",
      "",
    ]);
  for (const e of state.life.exclusions)
    push(e.associateId, [
      "exclusão",
      "",
      startCell(e.started),
      endCell(e.ended),
      "",
      showChoice(EXCLUSION_CHOICES, e.reason),
      "",
      "",
      e.note,
      "",
      "",
    ]);
  for (const e of state.life.events)
    push(e.associateId, ["evento", "", "", "", "", "", showDate(e.date), e.title, e.description, "", ""]);
  for (const s of state.life.stars)
    push(s.associateId, [
      "estrela",
      showChoice(BRANCH_CHOICES, s.branch),
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      s.star,
      showDate(s.delivered),
    ]);
  // uma linha de anotação por linha do texto (a importação junta de novo, com quebra de linha)
  for (const [associateId, notes] of Object.entries(state.life.notes)) {
    for (const line of notes
      .split(/\r?\n/)
      .map((text) => text.trim())
      .filter(Boolean))
      push(associateId, ["anotação", "", "", "", "", "", "", "", line, "", ""]);
  }
  // por pessoa, mantendo a ordem dos fatos (as anotações ficam na ordem do texto)
  rows.sort((a, b) => String(a[1]).localeCompare(String(b[1]), "pt-BR"));
  return writeImportCsv(header("vida-escoteira"), rows);
}

export type LotExport = {
  location: string;
  family_code: string | null;
  family: string | null;
  material: string;
  material_description: string | null;
  consumable: boolean;
  minimum: number | null;
  quantity: number | null;
  condition: string | null;
  expires_on: string | null;
  unit_value_cents: number | null;
  variant: string | null;
  notes: string | null;
  counts: Record<string, number> | null;
};

export type UnitExport = {
  tag: string | null;
  legacy_code: string | null;
  material: string;
  family_code: string | null;
  family: string | null;
  location: string;
  condition: string | null;
  description: string | null;
  unit_value_cents: number | null;
  notes: string | null;
};

const money = (cents: number | null) => (cents == null ? "" : (cents / 100).toFixed(2).replace(".", ","));

/** Lotes com saldo e, numa linha de quantidade 0, as contagens de material e divisão sem lote; uma coluna por ano contado. */
export function lotsCsv(lots: LotExport[]): string {
  const years = [...new Set(lots.flatMap((lot) => Object.keys(lot.counts ?? {})))].sort();
  return writeImportCsv(
    [...header("inventario-lotes"), ...years.map((year) => `contagem ${year}`)],
    lots.map((lot) => [
      lot.location,
      lot.family_code,
      lot.family,
      lot.material,
      lot.material_description,
      yesNo(lot.consumable),
      lot.minimum,
      lot.quantity ?? 0,
      showChoice(CONDITION_CHOICES, lot.condition),
      showDate(lot.expires_on),
      money(lot.unit_value_cents),
      lot.variant,
      lot.notes,
      ...years.map((year) => lot.counts?.[year] ?? ""),
    ]),
  );
}

export function unitsCsv(units: UnitExport[]): string {
  return writeImportCsv(
    header("inventario-pecas"),
    units.map((unit) => [
      unit.tag,
      unit.legacy_code,
      unit.material,
      unit.family_code,
      unit.family,
      unit.location,
      showChoice(CONDITION_CHOICES, unit.condition),
      unit.description,
      money(unit.unit_value_cents),
      unit.notes,
    ]),
  );
}

export type EntryExport = {
  entry_id: string;
  entry_date: string;
  name: string;
  account: string;
  payment_method: string;
  document: string | null;
  document_filed: boolean;
  amount_cents: number;
  category_code: string | null;
  category_name: string;
  description: string;
  associate: string | null;
  notes: string | null;
  /** Quantos rateios o lançamento tem: com mais de um, as linhas levam o id do lançamento também em `lançamento`. */
  split_count: number;
};

/** Um rateio por linha, com o `id` do lançamento: reimportar dá tudo "igual". Valor sem sinal (o tipo vem da rubrica). */
export function entriesCsv(rows: EntryExport[]): string {
  return writeImportCsv(
    header("lancamentos"),
    rows.map((r) => [
      r.entry_id,
      r.split_count > 1 ? r.entry_id.slice(0, 8) : "",
      showDate(r.entry_date),
      r.name,
      r.account,
      r.payment_method,
      r.document,
      yesNo(r.document_filed),
      money(Math.abs(r.amount_cents)),
      [r.category_code, r.category_name].filter(Boolean).join(" "),
      r.description,
      r.associate,
      r.notes,
    ]),
  );
}

const TASK_KIND_TEXT: Record<string, string> = {
  evento: "evento",
  continua: "contínua",
  sem_data: "sem data fixa",
  mes: "ação do mês",
};
const TASK_CADENCE_TEXT: Record<string, string> = {
  mensal: "mensal",
  continua: "todo mês do ano",
  etapas: "por etapas",
  unica: "uma vez",
};

type ExportSection = { id: string; name: string; branch?: string };

function sectionList(sections: ExportSection[]) {
  const byId = new Map(sections.map((section) => [section.id, section]));
  return (ids: string[]) =>
    ids
      .map((id) => byId.get(id) ?? { id, name: "" })
      .sort(compareSections)
      .map((section) => section.name)
      .join("; ");
}

/** acoes-eventos.csv com o `id`: reimportar dá tudo "igual". */
export function taskEventsCsv(tasks: StateTasks, sections: ExportSection[]): string {
  const sectionNames = sectionList(sections);
  return writeImportCsv(
    header("acoes-eventos"),
    tasks.events.map((e) => [
      e.id,
      String(e.year),
      e.organizer,
      e.title,
      e.short,
      showDate(e.startsOn),
      showDate(e.endsOn),
      e.timeText,
      e.location,
      e.theme,
      sectionNames(e.sectionIds),
      yesNo(e.highlight),
      showDate(e.registrationUntil),
      e.link,
      yesNo(e.attendance),
      e.notes,
      e.importCode,
    ]),
  );
}

/** acoes.csv com o `id`; o evento pelo nome curto (ou nome), os responsáveis pela sigla ou apelido. */
export function tasksCsv(tasks: StateTasks, sections: ExportSection[]): string {
  const sectionNames = sectionList(sections);
  const event = new Map(tasks.events.map((e) => [e.id, e]));
  const area = new Map(tasks.areas.map((a) => [a.id, a.short]));
  const adult = new Map(tasks.adults.map((a) => [a.id, a.nickname ?? a.name]));
  return writeImportCsv(
    header("acoes"),
    tasks.tasks.map((t) => {
      const e = t.eventId ? event.get(t.eventId) : undefined;
      // nome curto só se identifica o evento no ano; senão o nome (e a data, se outro evento tem o mesmo nome)
      const eventName = e
        ? e.short && tasks.events.filter((x) => x.year === e.year && x.short === e.short).length === 1
          ? e.short
          : e.title
        : "";
      const sameName = e
        ? tasks.events.filter((x) => x.year === e.year && nameKey(x.title) === nameKey(e.title)).length > 1
        : false;
      const responsibles = t.responsibles.map((r) =>
        r === SERVICE_REF
          ? "seção de serviço"
          : ((r.startsWith("r:") ? area.get(r.slice(2)) : adult.get(r.slice(2))) ?? ""),
      );
      if (t.responsiblePending) responsibles.push("a definir");
      return [
        t.id,
        String(t.year),
        TASK_KIND_TEXT[t.kind] ?? t.kind,
        t.title,
        t.short,
        eventName,
        responsibles.join("; "),
        TASK_CADENCE_TEXT[t.cadence] ?? t.cadence,
        showDate(t.startsOn),
        showDate(t.dueOn),
        t.dateText,
        t.months.join(";"),
        sectionNames(t.sectionIds),
        t.origins,
        t.remindDays === null ? "" : String(t.remindDays),
        t.notes,
        t.unit === "secao" ? "seção" : t.unit,
        t.unit === "secao" ? yesNo(t.groupLine) : "",
        t.cadence === "etapas" ? stagesText(t.stages, t.year) : "",
        t.people.map((id) => adult.get(id) ?? "").join("; "),
        t.dueKind === "ate" ? "até" : t.dueKind === "mes" ? "no mês" : "na data",
        e && sameName && !(e.short && eventName === e.short) ? showDate(e.startsOn) : "",
        t.importCode,
      ];
    }),
  );
}

/** Modelo para baixar: cabeçalho e as linhas de exemplo (nomes fictícios) do contrato. */
export function templateCsv(kind: FileKind): string {
  const spec = fileSpec(kind);
  return writeImportCsv(spec.example.header, spec.example.rows);
}

/** Tipos com "Baixar dados atuais" (os outros chegam com os próximos arquivos do contrato). */
export const EXPORTABLE: readonly FileKind[] = [
  "secoes",
  "itens-controle",
  "pessoas",
  "funcoes",
  "responsaveis",
  "controle",
  "vida-escoteira",
  "inventario-lotes",
  "inventario-pecas",
  "lancamentos",
  "acoes-eventos",
  "acoes",
];
