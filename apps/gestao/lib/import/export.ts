import { compareSections } from "@/lib/associates/model";
import { OFFSITE_LABEL } from "@/lib/tasks/bookings";
import { stagesText } from "@/lib/tasks/stages";
import {
  AUDIENCE_INITIAL_CHOICES,
  BRANCH_CHOICES,
  CONDITION_CHOICES,
  CONTROL_STATUS_CHOICES,
  LIFE_SOURCE_CHOICES,
  MOVEMENT_CHOICES,
  DIRECTORATE_CHOICES,
  EXCLUSION_CHOICES,
  FUNCTION_CHOICES,
  ITEM_KIND_CHOICES,
  KINSHIP_CHOICES,
  ACCOUNT_KIND_CHOICES,
  BOOKING_STATUS_CHOICES,
  CHECK_VALUE_CHOICES,
  TASK_OUTCOME_CHOICES,
  EVENT_OUTCOME_CHOICES,
  PLAN_STATUS_CHOICES,
  FEE_DUE_RULE_CHOICES,
  FEE_STATUS_CHOICES,
  ORIGIN_CHOICES,
  REGISTRATION_CHOICES,
  VALUE_KIND_CHOICES,
  fileSpec,
  type FileKind,
  YOUTH_ATTENDANCE_CHOICES,
  TRAINING_LINE_CHOICES,
  INDICATOR_PRIORITY_CHOICES,
  DIAGNOSIS_CHOICES,
  GOAL_OUTCOME_CHOICES,
  TRAINING_STATUS_CHOICES,
  ADULT_ATTENDANCE_CHOICES,
} from "@/lib/import/contract";
import { EMPTY_ATTENDANCE, EMPTY_FORECAST, EMPTY_TRAINING } from "@/lib/import/state";
import type {
  ImportState,
  StateFinance,
  StateGroupPlan,
  StateItem,
  StateStatus,
  StateTasks,
  StateTasksExtra,
} from "@/lib/import/state";
import { showChoice, showDate } from "@/lib/import/plan";
import { partText, pendingText, placesText, rangeText } from "@/lib/import/plan-tasks";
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
  transition_started_on: string | null;
  left_reason: string | null;
  definitive_on?: string | null;
};

export type SectionExport = { branch: string; section: string; patrol: string | null; active: boolean };

const header = (kind: FileKind) => fileSpec(kind).columns.flatMap((column) => (column.legacy ? [] : [column.header]));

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
      p.active ? "" : p.left_reason,
      p.notes,
      p.active ? showDate(p.transition_started_on) : "",
      p.registration === "definitivo" ? showDate(p.definitive_on ?? null) : "",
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
    state.items.map((item) => [
      item.name,
      showChoice(DIRECTORATE_CHOICES, item.directorate),
      showChoice(ITEM_KIND_CHOICES, item.kind),
      showChoice(VALUE_KIND_CHOICES, item.valueKind),
      item.validityMonths,
      yesNo(item.removeOnLeave),
      item.removalHint ?? "",
      item.removalUrl ?? "",
      initial(item.audiences, "jovem"),
      initial(item.audiences, "adulto"),
      initial(item.audiences, "responsavel"),
      item.position,
      yesNo(item.active),
    ]),
  );
}

/** Célula do controle no formato que `parseControlCell` lê de volta: a curta quando ela leva tudo, senão a completa. */
export function controlCell(status: StateStatus | undefined, valueKind: string): string {
  if (!status) return "";
  const label = showChoice(CONTROL_STATUS_CHOICES, status.status);
  const ok = status.status === "ok";
  const pending = status.status === "pendente";
  const { year, statusDate: date, validUntil: until } = status;
  let text: string;
  if (valueKind === "ano" && ok && year && !date && !until) text = String(year);
  else if (valueKind === "data" && ok && until && !date) text = showDate(until);
  else if (valueKind === "data_registro" && ok && date && !until) text = showDate(date);
  else if (valueKind === "data_etapa" && pending && date && !until) text = showDate(date);
  else if (
    valueKind !== "data" &&
    !until &&
    !(valueKind === "ano" && year && date) &&
    !(valueKind === "data_etapa" && pending && date)
  )
    // `<situação> [ano]` ou `<situação> [data]`: a data é a da situação (no item de data seria a validade)
    text = [label, valueKind === "ano" ? year : "", showDate(date)].filter(Boolean).join(" ");
  else
    text = [
      label,
      valueKind === "ano" ? year : "",
      date ? `em ${showDate(date)}` : "",
      until ? `até ${showDate(until)}` : "",
    ]
      .filter(Boolean)
      .join(" ");
  return status.note ? `${text} - ${status.note}` : text;
}

/** Item que, ao cadastrar a pessoa, já ganha uma situação inicial: sem situação na origem, a célula diz `vazio`. */
const hasInitial = (item: StateItem, audience: string) => Boolean(item.audiences[audience]);

/** Matriz do controle: associados ativos e os responsáveis dos jovens ativos, uma coluna por item ativo. */
export function controlsCsv(state: ImportState): string {
  const items = state.items.filter((item) => item.active);
  const statusOf = new Map(state.statuses.map((s) => [`${s.associateId ?? s.relativeId}|${s.itemId}`, s]));
  const fixed = fileSpec("controle").columns.map((column) => column.header);
  // Também quem saiu: as situações dele (ex.: "a remover") voltam iguais.
  const people = state.people;
  const byId = new Map(people.map((p) => [p.id, p]));
  const rows: (string | null)[][] = [];
  // Situação que sobrou fora do público do item (a matriz também ignora) não sai.
  // Pioneiro: nos itens que não valem para jovem, é controlado como responsável (control_status_set).
  const cell = (id: string, base: string, branch?: string) =>
    items.map((item) => {
      const audience = branch === "pioneiro" && !("jovem" in item.audiences) ? "responsavel" : base;
      if (!(audience in item.audiences)) return "";
      const status = statusOf.get(`${id}|${item.id}`);
      return status ? controlCell(status, item.valueKind) : hasInitial(item, audience) ? "vazio" : "";
    });
  for (const p of people) {
    rows.push([
      p.branch === "adulto" ? "adulto" : "jovem",
      p.id,
      p.name,
      showDate(p.birth),
      "",
      "",
      ...cell(p.id, p.branch === "adulto" ? "adulto" : "jovem", p.branch),
    ]);
  }
  // Familiares: pelo jovem de nome menor (os ids dos familiares não voltam iguais), em ordem de jovem e de nome.
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "pt-BR");
  const relativeRows = state.relatives.flatMap((relative) => {
    const youth = state.links
      .map((l) => (l.relativeId === relative.id ? byId.get(l.associateId) : undefined))
      .filter((p) => p && p.branch !== "adulto")
      .sort((a, b) => byName(a!, b!) || a!.id.localeCompare(b!.id))[0];
    return youth ? [{ relative, youth }] : [];
  });
  relativeRows.sort((a, b) => byName(a.youth, b.youth) || byName(a.relative, b.relative));
  for (const { relative, youth } of relativeRows) {
    rows.push([
      "familiar",
      "",
      relative.name,
      "",
      youth.name,
      showDate(youth.birth),
      ...cell(relative.id, "responsavel"),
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

/** frequencia-jovens.csv: sábados sem atividade (sem pessoa) e marcas, por data, seção e nome. */
export function youthAttendanceCsv(state: ImportState): string {
  const attendance = state.attendance ?? EMPTY_ATTENDANCE;
  const people = new Map(state.people.map((p) => [p.id, p]));
  const sections = new Map(state.sections.map((section) => [section.id, section.name]));
  const rows: { sort: string; cells: (string | null)[] }[] = [];
  for (const o of attendance.off) {
    const section = sections.get(o.sectionId);
    if (section)
      rows.push({ sort: `${o.day}|${section}|`, cells: ["", "", "", section, showDate(o.day), "sem atividade"] });
  }
  for (const m of attendance.youth) {
    const p = people.get(m.associateId);
    const section = sections.get(m.sectionId);
    if (p && section)
      rows.push({
        sort: `${m.day}|${section}|${p.name}|${p.id}`,
        cells: [
          p.id,
          p.name,
          showDate(p.birth),
          section,
          showDate(m.day),
          showChoice(YOUTH_ATTENDANCE_CHOICES, m.mark),
        ],
      });
  }
  rows.sort((a, b) => a.sort.localeCompare(b.sort, "pt-BR"));
  return writeImportCsv(
    header("frequencia-jovens"),
    rows.map((row) => row.cells),
  );
}

/** frequencia-adultos.csv: cada lançamento na ordem da data; sem marcas, uma linha só com o lançamento. */
export function adultAttendanceCsv(state: ImportState): string {
  const attendance = state.attendance ?? EMPTY_ATTENDANCE;
  const people = new Map(state.people.map((p) => [p.id, p]));
  const bySession = new Map<string, typeof attendance.adult>();
  for (const m of attendance.adult) bySession.set(m.sessionId, [...(bySession.get(m.sessionId) ?? []), m]);
  const sessions = [...attendance.sessions].sort((a, b) => a.day.localeCompare(b.day) || a.position - b.position);
  const rows: (string | null)[][] = [];
  for (const session of sessions) {
    const marks = (bySession.get(session.id) ?? [])
      .map((m) => ({ m, p: people.get(m.associateId) }))
      .filter((x) => x.p)
      .sort((a, b) => a.p!.name.localeCompare(b.p!.name, "pt-BR") || a.p!.id.localeCompare(b.p!.id));
    if (!marks.length) rows.push([showDate(session.day), session.label ?? "", "", "", "", "", ""]);
    for (const { m, p } of marks)
      rows.push([
        showDate(session.day),
        session.label ?? "",
        p!.id,
        p!.name,
        showDate(p!.birth),
        showChoice(ADULT_ATTENDANCE_CHOICES, m.mark),
        m.note ?? "",
      ]);
  }
  return writeImportCsv(header("frequencia-adultos"), rows);
}

/** movimentacoes.csv: as entradas e saídas de cada pessoa, na ordem em que aconteceram. */
export function movementsCsv(state: ImportState): string {
  const people = new Map(state.people.map((p) => [p.id, p]));
  const rows = (state.movements ?? [])
    .map((m, index) => ({ m, p: people.get(m.associateId), index }))
    .filter((x) => x.p)
    .sort((a, b) => a.p!.name.localeCompare(b.p!.name, "pt-BR") || a.p!.id.localeCompare(b.p!.id) || a.index - b.index)
    .map(({ m, p }) => [
      p!.id,
      p!.name,
      showDate(p!.birth),
      showDate(m.date),
      showChoice(MOVEMENT_CHOICES, m.kind),
      m.reason,
    ]);
  return writeImportCsv(header("movimentacoes"), rows);
}

/** frequencia-config.csv: um ano por linha (período); o destaque do grupo vai na primeira (ou num ano só com ele). */
export function attendanceConfigCsv(state: ImportState): string {
  const attendance = state.attendance ?? EMPTY_ATTENDANCE;
  const periods = attendance.periods ?? [];
  const highlight = attendance.highlight ?? null;
  const rows: (string | null)[][] = periods.map((p, index) => [
    String(p.year),
    showDate(p.starts),
    showDate(p.ends),
    index === 0 && highlight !== null ? String(highlight) : "",
  ]);
  if (!rows.length && highlight !== null) rows.push([String(new Date().getFullYear()), "", "", String(highlight)]);
  return writeImportCsv(header("frequencia-config"), rows);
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
  //          tipo, ramo, início, fim, outro grupo, motivo, data, título, descrição, estrela, entregue em, origem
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
      showChoice(LIFE_SOURCE_CHOICES, p.source),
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

/** Aquisição, origem, fornecedor, nota, ordem do material na divisão e se o material está ativo. */
type AcquisitionExport = {
  acquired_on: string | null;
  origin: string;
  supplier: string | null;
  invoice: string | null;
  position: number | null;
  material_active: boolean;
};

const acquisitionCells = (row: AcquisitionExport) => [
  showDate(row.acquired_on),
  row.origin === "nao_informada" ? "" : showChoice(ORIGIN_CHOICES, row.origin),
  row.supplier,
  row.invoice,
  row.position,
  row.material_active ? "" : "não",
];

export type FamilyExport = { code: string | null; name: string; active: boolean };
export type DivisionExport = { path: string; description: string | null; active: boolean; color: string | null };

export function familiesCsv(families: FamilyExport[]): string {
  return writeImportCsv(
    header("inventario-familias"),
    families.map((family) => [family.code, family.name, yesNo(family.active)]),
  );
}

export function divisionsCsv(divisions: DivisionExport[]): string {
  return writeImportCsv(
    header("inventario-divisoes"),
    divisions.map((division) => [division.path, division.description, yesNo(division.active), division.color]),
  );
}

export type LotExport = AcquisitionExport & {
  /** Vazia = material sem saldo em nenhuma divisão. */
  location: string | null;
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
  for_sale: boolean;
  sale_price_cents: number | null;
};

export type UnitExport = AcquisitionExport & {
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
      lot.for_sale ? "sim" : "",
      lot.for_sale ? money(lot.sale_price_cents) : "",
      ...acquisitionCells(lot),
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
      ...acquisitionCells(unit),
    ]),
  );
}

/** Pessoa citada (pessoa id + pessoa + nascimento), como nas outras planilhas. */
type CitedExport = { person_id: string; person: string; birth_date: string | null };
const citedCells = (r: CitedExport) => [r.person_id, r.person, showDate(r.birth_date)];
const percent = (value: number) => String(value).replace(".", ",");
const monthText = (iso: string) => showDate(iso).slice(3);

export type CategoryExport = {
  code: string;
  name: string;
  ledger_code: string | null;
  sells_items: boolean;
  donation: boolean;
  active: boolean;
};

/** rubricas.csv: pais antes dos filhos (ordem do código); sem as raízes e as simples transferências. */
export function categoriesCsv(rows: CategoryExport[]): string {
  return writeImportCsv(
    header("rubricas"),
    rows.map((r) => [r.code, r.name, r.ledger_code, yesNo(r.sells_items), yesNo(r.donation), yesNo(r.active)]),
  );
}

export type AccountExport = {
  name: string;
  kind: string;
  bank: string | null;
  branch: string | null;
  number: string | null;
  opening_balance_cents: number;
  opening_date: string | null;
  ledger_code: string | null;
  active: boolean;
};

export function accountsCsv(rows: AccountExport[]): string {
  return writeImportCsv(
    header("contas"),
    rows.map((r) => [
      r.name,
      showChoice(ACCOUNT_KIND_CHOICES, r.kind),
      r.bank,
      r.branch,
      r.number,
      money(r.opening_balance_cents),
      showDate(r.opening_date),
      r.ledger_code,
      yesNo(r.active),
    ]),
  );
}

export type PaymentMethodExport = { name: string; default_account: string | null; active: boolean };

export function paymentMethodsCsv(rows: PaymentMethodExport[]): string {
  return writeImportCsv(
    header("formas-pagamento"),
    rows.map((r) => [r.name, r.default_account, yesNo(r.active)]),
  );
}

/** mensalidades-config.csv: um ano por linha; o vencimento, a rubrica e o registro do grupo vão na primeira. */
export function feeConfigCsv(
  fees: NonNullable<StateFinance["fees"]>,
  categoryCode: string | null,
  registrationCodes: { expense: string | null; income: string | null } = { expense: null, income: null },
): string {
  const settings = fees.settings;
  const registration = fees.registration;
  return writeImportCsv(
    header("mensalidades-config"),
    fees.years.map((y, index) => [
      String(y.year),
      money(y.monthly),
      percent(y.annualDiscount),
      showDate(y.annualDeadline),
      percent(y.siblingDiscount),
      String(y.siblingFrom),
      index === 0 && settings ? showChoice(FEE_DUE_RULE_CHOICES, settings.dueRule) : "",
      index === 0 && settings ? String(settings.dueDay) : "",
      index === 0 ? (categoryCode ?? "") : "",
      index === 0 && registration?.amount != null ? money(registration.amount) : "",
      index === 0 ? (registrationCodes.expense ?? "") : "",
      index === 0 ? (registrationCodes.income ?? "") : "",
    ]),
  );
}

export type FeePersonExport = CitedExport & {
  year: number;
  price_cents: number | null;
  price_reason: string | null;
  exemption: string | null;
  adult_pays: boolean;
};

export function feePeopleCsv(rows: FeePersonExport[]): string {
  return writeImportCsv(
    header("mensalidades-associados"),
    rows.map((r) => [
      ...citedCells(r),
      String(r.year),
      money(r.price_cents),
      r.price_reason,
      r.exemption,
      r.adult_pays ? "sim" : "",
    ]),
  );
}

export type FeeRecordExport = CitedExport & { year: number; month: number; status: string; note: string | null };

/** mensalidades.csv: mês com dívida sai como não pago (o pagamento volta pelos rateios de lancamentos.csv). */
export function feeRecordsCsv(rows: FeeRecordExport[]): string {
  return writeImportCsv(
    header("mensalidades"),
    rows.map((r) => [
      ...citedCells(r),
      String(r.year),
      String(r.month),
      showChoice(FEE_STATUS_CHOICES, r.status),
      r.note,
    ]),
  );
}

export type DebtExport = CitedExport & {
  id: string;
  debt_date: string;
  category_code: string;
  amount_cents: number;
  description: string;
  fee_month: string | null;
  agreement: string | null;
};

/** dividas.csv: as dívidas avulsas e as de mensalidade (as de dentro de um lançamento vão em lancamentos.csv). */
export function debtsCsv(rows: DebtExport[]): string {
  return writeImportCsv(
    header("dividas"),
    rows.map((r) => [
      r.id,
      ...citedCells(r),
      showDate(r.debt_date),
      r.category_code,
      money(r.amount_cents),
      r.description,
      r.fee_month ? monthText(r.fee_month) : "",
      r.agreement,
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
  /** Quantas linhas o lançamento tem: com mais de uma, as linhas levam o id do lançamento também em `lançamento`. */
  split_count: number;
  associate_id: string | null;
  /** Linha de dívida dentro do lançamento (fora do total). */
  is_debt: boolean;
  debt_id: string | null;
  pays_debt: string | null;
  /** Meses de mensalidade pagos pelo rateio (AAAA-MM-01). */
  fee_months: string[] | null;
};

/** Um rateio por linha, com o `id` do lançamento: reimportar dá tudo "igual". Valor sem sinal (o tipo vem da rubrica). */
export function entriesCsv(rows: EntryExport[]): string {
  return writeImportCsv(
    header("lancamentos"),
    rows.map((r) => [
      r.entry_id,
      r.split_count > 1 ? r.entry_id : "",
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
      r.associate_id,
      r.is_debt ? "dívida" : "",
      r.debt_id,
      r.pays_debt,
      (r.fee_months ?? []).map(monthText).join("; "),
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
      yesNo(e.superSaturday),
      showDate(e.registrationUntil),
      e.link,
      e.notes,
      e.importCode,
      (e.parts ?? []).map(partText).join("; "),
      (e.alternatives ?? []).map(rangeText).join("; "),
      pendingText(e.pendingFields ?? []),
      e.outcome ? showChoice(EVENT_OUTCOME_CHOICES, e.outcome) : "",
      e.color ?? "",
      yesNo(e.holiday ?? false),
      e.continues ?? "",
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
        t.kind === "evento" ? (t.eventDateLabel ?? "") : "",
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
        t.datePending ? "sim" : "",
        t.color ?? "",
        t.outcome ? showChoice(TASK_OUTCOME_CHOICES, t.outcome) : "",
        t.outcomeNote ?? "",
        showDate(t.outcomeOn),
        t.continues ?? "",
      ];
    }),
  );
}

type ExportPerson = { id: string; name: string; birth: string | null };

/** Pessoa citada pelo id (pessoa id + pessoa + nascimento). */
function personCells(people: ExportPerson[]) {
  const byId = new Map(people.map((person) => [person.id, person]));
  return (id: string | null) => {
    const person = id ? byId.get(id) : undefined;
    return person ? [person.id, person.name, showDate(person.birth)] : ["", "", ""];
  };
}

/** acoes-plano.csv: um mês por linha; as colunas do plano na primeira linha do ano. */
export function taskPlanCsv(extra: StateTasksExtra, sections: ExportSection[]): string {
  const sectionName = new Map(sections.map((section) => [section.id, section.name]));
  const rows: (string | null)[][] = [];
  for (const plan of extra.plans) {
    const months = extra.months.filter((month) => month.year === plan.year);
    const planCells = [plan.title, showDate(plan.startsOn), showChoice(PLAN_STATUS_CHOICES, plan.status), plan.notes];
    if (!months.length) rows.push([String(plan.year), ...planCells, "", "", "", "", ""]);
    months.forEach((month, index) =>
      rows.push([
        String(plan.year),
        ...(index === 0 ? planCells : ["", "", "", ""]),
        showDate(month.month).slice(3),
        month.serviceSectionId ? (sectionName.get(month.serviceSectionId) ?? "") : "",
        showDate(month.superSaturday),
        month.notes,
        placesText(month.places ?? {}),
      ]),
    );
  }
  return writeImportCsv(header("acoes-plano"), rows);
}

export function taskOrganizersCsv(extra: StateTasksExtra): string {
  return writeImportCsv(
    header("acoes-orgaos"),
    extra.organizers.map((o) => [o.name, o.short, yesNo(o.external), yesNo(o.commemorative), yesNo(o.courses)]),
  );
}

/** indicadores.csv: os que valem por si (os unidos a outro voltam com o catálogo do banco novo). */
export function groupIndicatorsCsv(group: StateGroupPlan): string {
  return writeImportCsv(
    header("indicadores"),
    group.indicators.map((i) => [
      i.code,
      i.area,
      i.text,
      showChoice(INDICATOR_PRIORITY_CHOICES, i.priority === null ? null : String(i.priority)),
      i.edition,
      yesNo(i.active),
    ]),
  );
}

/** plano-de-grupo.csv: uma linha por indicador do ano (o ano e a situação vão em acoes-plano.csv). */
export function groupPlansCsv(group: StateGroupPlan): string {
  return writeImportCsv(
    header("plano-de-grupo"),
    group.plans.flatMap((plan) =>
      plan.indicators.map((i) => [
        String(plan.startYear),
        i.code,
        i.area,
        i.text,
        showChoice(DIAGNOSIS_CHOICES, i.answer),
        i.situation,
      ]),
    ),
  );
}

export function groupPlanGoalsCsv(group: StateGroupPlan): string {
  return writeImportCsv(
    header("plano-metas"),
    group.plans.flatMap((plan) =>
      plan.goals.map((goal) => [
        goal.id,
        String(plan.startYear),
        goal.statement,
        goal.codes.join("; "),
        goal.area,
        String(goal.dueYear),
        goal.verification,
        goal.continues,
        showChoice(GOAL_OUTCOME_CHOICES, goal.outcome),
      ]),
    ),
  );
}

export function groupPlanResultsCsv(group: StateGroupPlan): string {
  return writeImportCsv(
    header("plano-resultados"),
    group.plans.flatMap((plan) =>
      plan.goals.flatMap((goal) => goal.results.map((r) => [goal.id, showDate(r.date), r.result, r.comment])),
    ),
  );
}

/** plano-versoes.csv: as áreas vão pela sigla, porque ganham id novo em outro banco; as pessoas mantêm o id. */
export function groupPlanVersionsCsv(group: StateGroupPlan, areas: StateTasks["areas"]): string {
  const short = new Map(areas.map((area) => [area.id, area.short]));
  const byShort = <T extends { areaId: string | null }>({ areaId, ...rest }: T) => ({
    ...rest,
    area: areaId ? (short.get(areaId) ?? null) : null,
  });
  return writeImportCsv(
    header("plano-versoes"),
    group.plans.flatMap((plan) =>
      (plan.versions ?? []).map(({ number, label, createdAt, content }) => [
        String(plan.startYear),
        String(number),
        label,
        showDate(createdAt),
        JSON.stringify({
          ...content,
          goals: content.goals.map(byShort),
          tasks: content.tasks.map((task) => ({ ...task, responsibles: task.responsibles.map(byShort) })),
        }),
      ]),
    ),
  );
}

const DIRECTORATE_TEXT = (value: string) => showChoice(DIRECTORATE_CHOICES, value);

export function taskAreasCsv(extra: StateTasksExtra, tasks: StateTasks, sections: ExportSection[]): string {
  const sectionName = new Map(sections.map((section) => [section.id, section.name]));
  const adult = new Map(tasks.adults.map((a) => [a.id, a.nickname ?? a.name]));
  return writeImportCsv(
    header("acoes-areas"),
    extra.areas.map((a) => [
      a.short,
      a.name,
      a.color,
      a.sectionId ? (sectionName.get(a.sectionId) ?? "") : "",
      (a.sectionId || a.membersFrom ? (a.memberOrder ?? []) : a.members)
        .map((id) => adult.get(id) ?? "")
        .filter(Boolean)
        .join("; "),
      a.directorates.map(DIRECTORATE_TEXT).join("; "),
      a.alerts.join("; "),
    ]),
  );
}

export function taskSpacesCsv(extra: StateTasksExtra): string {
  return writeImportCsv(
    header("acoes-espacos"),
    extra.spaces.map((s) => [s.name, yesNo(s.needsRequest), s.requestUrl]),
  );
}

/** acoes-acompanhamento.csv: uma marca por linha, com o id da ação (o código e o nome só para conferir). */
export function taskChecksCsv(
  extra: StateTasksExtra,
  tasks: StateTasks,
  sections: ExportSection[],
  people: ExportPerson[],
): string {
  const task = new Map(tasks.tasks.map((t) => [t.id, t]));
  const sectionName = new Map(sections.map((section) => [section.id, section.name]));
  const person = personCells(people);
  return writeImportCsv(
    header("acoes-acompanhamento"),
    extra.checks.flatMap((c) => {
      const t = task.get(c.taskId);
      if (!t) return [];
      const stage = c.stageId ? t.stages.find((s) => s.id === c.stageId) : undefined;
      return [
        [
          t.id,
          String(t.year),
          t.importCode,
          t.title,
          c.period && t.cadence !== "unica" ? showDate(c.period).slice(3) : "",
          stage?.label ?? "",
          c.sectionId ? (sectionName.get(c.sectionId) ?? "") : "",
          ...person(c.associateId),
          c.value ? showChoice(CHECK_VALUE_CHOICES, c.value) : "",
          showDate(c.doneOn),
          c.note,
        ],
      ];
    }),
  );
}

export function taskBookingsCsv(extra: StateTasksExtra, tasks: StateTasks, sections: ExportSection[]): string {
  const space = new Map(extra.spaces.map((s) => [s.id, s.name]));
  const event = new Map(tasks.events.map((e) => [e.id, e]));
  const area = new Map(extra.areas.map((a) => [a.id, a.short]));
  const sectionName = new Map(sections.map((section) => [section.id, section.name]));
  return writeImportCsv(
    header("acoes-reservas"),
    extra.bookings.map((b) => [
      b.spaceId ? (space.get(b.spaceId) ?? "") : OFFSITE_LABEL,
      showDate(b.date),
      b.startsAt,
      b.endsAt,
      b.eventId,
      b.eventId ? (event.get(b.eventId)?.title ?? "") : "",
      b.sectionId ? (sectionName.get(b.sectionId) ?? "") : "",
      b.areaId ? (area.get(b.areaId) ?? "") : "",
      showChoice(BOOKING_STATUS_CHOICES, b.status),
      b.notes,
    ]),
  );
}

/** `aaaa-mm-ddThh:mm:ss` → `dd/mm/aaaa hh:mm:ss`. */
const showMoment = (moment: string | null) => (moment ? `${showDate(moment.slice(0, 10))} ${moment.slice(11)}` : "");

/** acoes-comentarios.csv: cada comentário depois do que ele responde. */
export function taskCommentsCsv(extra: StateTasksExtra, tasks: StateTasks, people: ExportPerson[]): string {
  const title = new Map([...tasks.tasks, ...tasks.events].map(({ id, title }) => [id, title]));
  const person = personCells(people);
  const comments = extra.comments ?? [];
  return writeImportCsv(
    header("acoes-comentarios"),
    [...comments.filter((c) => !c.parentId), ...comments.filter((c) => c.parentId)].map((c) => [
      c.id,
      c.taskId,
      c.eventId,
      title.get(c.taskId ?? c.eventId ?? "") ?? "",
      c.parentId,
      ...person(c.associateId),
      showMoment(c.createdAt),
      showMoment(c.editedAt),
      c.body === null ? "sim" : "",
      c.body,
    ]),
  );
}

/** lojinha-vendas.csv: itens vendidos, com os dados que acham o lote (o id dele muda na importação). */
export function saleItemsCsv(finance: StateFinance): string {
  return writeImportCsv(
    header("lojinha-vendas"),
    (finance.sales ?? []).map((item) => [
      item.entryId,
      item.split === null ? "" : String(item.split),
      item.debtId,
      item.material,
      item.location,
      item.variant,
      showChoice(CONDITION_CHOICES, item.condition),
      showDate(item.expires),
      money(item.unitValue),
      String(item.quantity),
      money(item.price),
    ]),
  );
}

/** frequencia-previsao.csv: as respostas de cada lançamento e, sem nenhuma, só a ligação dele com o evento. */
export function forecastCsv(state: ImportState): string {
  const forecast = state.forecast ?? EMPTY_FORECAST;
  const person = personCells(state.people);
  const names = new Map(state.people.map((p) => [p.id, p.name]));
  const rows = forecast.sessions.flatMap((session) => {
    const cells = [showDate(session.day), session.label, session.eventId, session.event];
    const answers = forecast.responses
      .filter((r) => r.sessionId === session.id && names.has(r.associateId))
      .sort(
        (a, b) =>
          names.get(a.associateId)!.localeCompare(names.get(b.associateId)!, "pt-BR") ||
          a.associateId.localeCompare(b.associateId),
      );
    if (!answers.length) return session.eventId ? [[...cells, "", "", "", "", "", ""]] : [];
    return answers.map((r) => [
      ...cells,
      ...person(r.associateId),
      showChoice(ADULT_ATTENDANCE_CHOICES, r.mark),
      r.note,
      yesNo(r.stale),
    ]);
  });
  return writeImportCsv(header("frequencia-previsao"), rows);
}

/** Pessoas com algo no plano de formação, por nome. */
function trainingPeople(state: ImportState, ids: Iterable<string>) {
  const wanted = new Set(ids);
  return state.people
    .filter((p) => wanted.has(p.id))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR") || a.id.localeCompare(b.id));
}

/** formacao.csv: uma linha por linha de formação; APF e observação na primeira da pessoa. */
export function trainingCsv(state: ImportState): string {
  const training = state.training ?? EMPTY_TRAINING;
  const person = personCells(state.people);
  const profiles = new Map(training.profiles.map((profile) => [profile.associateId, profile]));
  const people = trainingPeople(state, [...profiles.keys(), ...training.lines.map((line) => line.associateId)]);
  return writeImportCsv(
    header("formacao"),
    people.flatMap((p) => {
      const profile = profiles.get(p.id);
      const lines = training.lines.filter((line) => line.associateId === p.id);
      return (lines.length ? lines : [null]).map((line, index) => [
        ...person(p.id),
        ...(index ? ["", "", "", ""] : [...person(profile?.advisorId ?? null), profile?.notes ?? ""]),
        showChoice(TRAINING_LINE_CHOICES, line?.line),
        showChoice(BRANCH_CHOICES, line?.branch),
        line ? String(line.completed) : "",
        line?.course ? String(line.course) : "",
      ]);
    }),
  );
}

export function trainingNeedsCsv(state: ImportState): string {
  const training = state.training ?? EMPTY_TRAINING;
  const person = personCells(state.people);
  const people = trainingPeople(
    state,
    training.needs.map((need) => need.associateId),
  );
  return writeImportCsv(
    header("formacao-necessidades"),
    people.flatMap((p) =>
      training.needs
        .filter((need) => need.associateId === p.id)
        .map((need) => [
          need.id,
          ...person(p.id),
          showChoice(TRAINING_LINE_CHOICES, need.line),
          showChoice(BRANCH_CHOICES, need.branch),
          need.level === null ? "" : String(need.level),
          need.title,
          showDate(need.month).slice(3),
          yesNo(need.done),
          showDate(need.doneOn),
          need.events.map((event) => event.id).join("; "),
          need.events.map((event) => event.title).join("; "),
          need.events
            .filter((event) => event.reviewed)
            .map((event) => event.id)
            .join("; "),
        ]),
    ),
  );
}

/** formacao-cursos.csv: o valor na primeira linha do curso; curso sem valor nem pessoas não sai. */
export function trainingCoursesCsv(state: ImportState): string {
  const training = state.training ?? EMPTY_TRAINING;
  const person = personCells(state.people);
  return writeImportCsv(
    header("formacao-cursos"),
    training.courses.flatMap((course) => {
      const records = training.participations.filter((entry) => entry.eventId === course.id);
      const people = trainingPeople(
        state,
        records.map((entry) => entry.associateId),
      ).map((p) => records.find((entry) => entry.associateId === p.id)!);
      if (!people.length && course.price === null) return [];
      return (people.length ? people : [null]).map((entry, index) => [
        course.id,
        course.title,
        index ? "" : money(course.price),
        ...person(entry?.associateId ?? null),
        showChoice(TRAINING_STATUS_CHOICES, entry?.status),
        entry?.reason ?? "",
        entry ? yesNo(entry.funded) : "",
      ]);
    }),
  );
}

/** Modelo para baixar: cabeçalho e as linhas de exemplo (nomes fictícios) do contrato. */
export function templateCsv(kind: FileKind): string {
  const spec = fileSpec(kind);
  return writeImportCsv(spec.example.header, spec.example.rows);
}

/** Arquivos com "Dados atuais" (e no ZIP de "Exportar tudo"), na ordem de gravação. */
export const EXPORTABLE = [
  "secoes",
  "itens-controle",
  "pessoas",
  "movimentacoes",
  "funcoes",
  "responsaveis",
  "controle",
  "vida-escoteira",
  "frequencia-jovens",
  "frequencia-adultos",
  "frequencia-config",
  "inventario-familias",
  "inventario-divisoes",
  "inventario-lotes",
  "inventario-pecas",
  "rubricas",
  "contas",
  "formas-pagamento",
  "mensalidades-config",
  "mensalidades-associados",
  "mensalidades",
  "dividas",
  "lancamentos",
  "lojinha-vendas",
  "acoes-plano",
  "acoes-orgaos",
  "acoes-areas",
  "acoes-espacos",
  "indicadores",
  "plano-de-grupo",
  "plano-metas",
  "plano-resultados",
  "plano-versoes",
  "acoes-eventos",
  "acoes",
  "acoes-acompanhamento",
  "acoes-reservas",
  "acoes-comentarios",
  "frequencia-previsao",
  "formacao",
  "formacao-necessidades",
  "formacao-cursos",
] as const satisfies readonly FileKind[];
export type ExportableKind = (typeof EXPORTABLE)[number];

export const isExportable = (kind: string): kind is ExportableKind => (EXPORTABLE as readonly string[]).includes(kind);
