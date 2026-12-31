import { statusLabels as trainingStatusLabels } from "@/lib/associates/training";
import { FILL_COLOR_LABELS } from "@geas/ui/lib/fill-colors";
import { upperCaseName } from "@geas/ui/lib/text";
import { functionKindLabels } from "@/lib/associates/controls";
import { VOLUNTEER_CHECK_LABELS, volunteerOriginLabels } from "@/lib/associates/volunteer";
import { ENROLLMENT_CHECK_LABELS, enrollmentFlowLabels, enrollmentOriginLabels } from "@/lib/associates/enrollment";
import { directorateLabels, statusLabels } from "@/lib/associates/controls";
import { branchLabels } from "@/lib/associates/model";
import { dateBR, money } from "@/lib/format";
import {
  CONDITION_LABELS,
  MOVEMENT_LABELS,
  ORIGIN_LABELS,
  REVIEW_LABELS,
  TRACKING_LABELS,
  WRITE_OFF_LABELS,
} from "@/lib/inventory/vocabulary";
import {
  CHECK_LABELS,
  PLAN_STATUS_LABELS,
  TASK_CADENCE_LABELS,
  SATURDAY_PLACE_LABELS,
  TASK_KIND_LABELS,
  TASK_UNIT_LABELS,
} from "@/lib/tasks/model";

// Histórico de alterações por módulo (067): `audit_log` devolve os eventos de `audit_events` de um módulo; aqui viram
// texto (título, registro, mudanças campo a campo). Os eventos do lançamento usam o texto de lib/finance/entry-history.

export const AUDIT_MODULES = ["financeiro", "inventario", "associados", "acoes"] as const;
export type AuditModule = (typeof AUDIT_MODULES)[number];

/** Linha de `audit_log`. */
export type AuditLogRow = {
  id: number;
  created_at: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  actor_id: string | null;
  actor_label: string | null;
  /** Nome atual do registro, senão o gravado no evento; "Nome oculto" quando a pessoa não vê de quem é. */
  entity_label: string | null;
  /** O registro ainda existe (dá para abrir). */
  entity_live: boolean;
  /** Item de controle das situações (control_status.*). */
  item_label: string | null;
  details: Record<string, unknown> | null;
};

export type AuditChange = { label: string; before?: string; after?: string };
export type AuditItem = {
  id: number;
  at: string;
  actor: string;
  title: string;
  entityType: string;
  /** Tipo do registro ("Item de controle"). */
  kind: string;
  /** Nome do registro, quando há. */
  name: string | null;
  href: string | null;
  changes: AuditChange[];
};

/** Tipos de registro de cada módulo, para o filtro e para a linha ("Item de controle · Site"). */
export const AUDIT_ENTITY_TYPES: Record<AuditModule, Record<string, string>> = {
  financeiro: {
    ledger_entry: "Lançamento",
    category: "Rubrica",
    account: "Conta",
    payment_method: "Forma de pagamento",
    debt: "Dívida",
    associate: "Associado",
    reconciliation: "Conciliação",
    statement_import: "Extrato importado",
    statement_line: "Linha do extrato",
    import_profile: "Perfil de leitura",
    group: "Configurações",
  },
  inventario: {
    inventory_material: "Material",
    inventory_lot: "Lote",
    inventory_unit: "Peça",
    inventory_location: "Divisão",
    inventory_family: "Família",
    inventory_count: "Contagem",
    inventory_movement: "Movimentação",
  },
  associados: {
    associate: "Associado",
    relative: "Familiar",
    control_item: "Item de controle",
    section: "Seção",
    patrol: "Equipe",
    group: "Grupo",
  },
  acoes: {
    task: "Ação",
    task_event: "Evento",
    task_plan: "Plano do ano",
    task_area: "Área",
    areas: "Áreas",
    task_organizer: "Órgão",
    task_space: "Espaço",
    task_comment: "Comentário",
    task_booking: "Reserva",
    task_responsible_alias: "Responsável importado",
    group_indicator: "Indicador",
    group_plan: "Plano de Grupo",
    group_plan_goal: "Meta",
    group: "Grupo",
  },
};

/** Títulos das ações que o sufixo não explica bem. */
const ACTION_TITLES: Record<string, string> = {
  "associate.left": "Desligou",
  "associate.rejoined": "Reintegrou",
  "associate.moved": "Registrou passagem",
  "associate.quick": "Cadastrou pelo registro rápido",
  "associate.reviewed": "Marcou revisado",
  "associate.entry_corrected": "Corrigiu a entrada",
  "associate.deletion_requested": "Pediu a exclusão",
  "associate.deletion_canceled": "Restaurou (cancelou a exclusão)",
  "associate.deleted": "Apagou de vez (fim da quarentena)",
  "associate.purge_skipped": "Não apagou na quarentena",
  "associate.function_added": "Incluiu função",
  "associate.function_updated": "Alterou função",
  "associate.function_ended": "Encerrou função",
  "associate.function_deleted": "Excluiu função",
  "associate.movement_added": "Registrou entrada ou saída",
  "associate.movement_removed": "Removeu entrada ou saída",
  "associate.movements_imported": "Importou as entradas e saídas",
  "associate.life_notes_set": "Alterou as notas da vida escoteira",
  "associate.life_period_added": "Incluiu período na vida escoteira",
  "associate.life_periods_added": "Incluiu períodos na vida escoteira",
  "associate.life_period_updated": "Alterou período da vida escoteira",
  "associate.life_period_deleted": "Excluiu período da vida escoteira",
  "associate.life_period_followed": "Vida escoteira acompanhou o cadastro",
  "associate.life_period_switched": "Trocou o período vigente",
  "associate.life_event_added": "Incluiu fato na vida escoteira",
  "associate.life_event_updated": "Alterou fato da vida escoteira",
  "associate.life_event_deleted": "Excluiu fato da vida escoteira",
  "associate.life_exclusion_added": "Incluiu tempo que não conta",
  "associate.life_exclusion_updated": "Alterou tempo que não conta",
  "associate.life_exclusion_deleted": "Excluiu tempo que não conta",
  "associate.star_delivered": "Entregou estrela",
  "associate.star_undelivered": "Desfez entrega de estrela",
  "associate.star_branch_set": "Mudou o ramo da estrela",
  "associate.transition_started": "Marcou início da transição",
  "associate.transition_cleared": "Desmarcou a transição",
  "associates.imported": "Importou associados",
  "relative.linked": "Vinculou familiar a jovem",
  "relative.unlinked": "Desvinculou familiar de jovem",
  "relative.link_updated": "Alterou o vínculo do familiar",
  "enrollment.started": "Abriu inscrição (POP 01)",
  "enrollment.checked": "Assinalou item da inscrição",
  "enrollment.unchecked": "Desmarcou item da inscrição",
  "enrollment.updated": "Alterou datas da inscrição",
  "enrollment.finished": "Concluiu inscrição",
  "enrollment.payment": "Anotou pagamento do registro (inscrição)",
  "enrollment.volunteer_started": "Abriu inscrição de voluntário (POP 03)",
  "enrollment.volunteer_checked": "Assinalou item da inscrição de voluntário",
  "enrollment.volunteer_unchecked": "Desmarcou item da inscrição de voluntário",
  "enrollment.volunteer_updated": "Alterou datas da inscrição de voluntário",
  "enrollment.volunteer_enrolled": "Cadastrou o voluntário no grupo",
  "enrollment.volunteer_trial": "Registrou a experiência do voluntário (ATV)",
  "enrollment.volunteer_finished": "Encerrou a inscrição de voluntário",
  "control_status.set": "Registrou situação",
  "control_status.cleared": "Limpou situação",
  "attendance.youth_set": "Lançou frequência dos jovens",
  "attendance.adult_set": "Lançou frequência dos adultos",
  "attendance.adult_note": "Anotou observação na frequência dos adultos",
  "attendance.day_off": "Marcou sábado sem atividade",
  "attendance.period_set": "Mudou o período de atividades dos jovens",
  "attendance.settings_set": "Mudou a frequência a destacar dos adultos",
  "finance_publication.set": "Mudou as contas publicadas no site",
  "associates_publication.set": "Mudou a contagem de associados no site",
  "attendance.absence_ack": "Deu OK no alerta de faltas",
  "attendance.day_on": "Desfez sábado sem atividade",
  "attendance.session_linked": "Vinculou evento à frequência dos adultos",
  "attendance.forecast_set": "Respondeu à previsão de presença",
  "attendance.forecast_cleared": "Limpou a resposta da previsão de presença",
  "attendance.session_created": "Incluiu lançamento de frequência",
  "attendance.session_updated": "Alterou lançamento de frequência",
  "attendance.session_deleted": "Excluiu lançamento de frequência",
  "attendance.session_moved": "Mudou a ordem de um lançamento de frequência",
  "attendance.flagged": "Marcou frequência para revisar",
  "attendance.reviewed": "Revisou frequência",
  "training.adult_saved": "Alterou o plano de formação",
  "training.adult_removed": "Tirou do plano de formação",
  "training.price_set": "Mudou o valor do curso",
  "training.participation_set": "Registrou participação em curso",
  "training.need_planned": "Planejou necessidade de formação",
  "training.need_marked": "Marcou necessidade de formação",
  "training.need_reviewed": "Conferiu o aviso de inscrição em curso",
  "training.action_saved": "Salvou ação de formação",
  "training.action_status": "Mudou a situação de ação de formação",
  "training.action_deleted": "Excluiu ação de formação",
  "control_item.placed": "Mudou de lugar",
  "control_items.seeded": "Criou os itens de controle iniciais",
  "debt.paid": "Registrou pagamento",
  "debt_account.updated": "Alterou o acordo de pagamento",
  "fee.recorded": "Registrou mensalidade",
  "fee.exempted": "Isentou de mensalidade",
  "fee.exemption_removed": "Tirou isenção de mensalidade",
  "fee.price_set": "Definiu preço individual da mensalidade",
  "fee.price_removed": "Tirou preço individual da mensalidade",
  "fee.settings_updated": "Alterou configurações das mensalidades",
  "fee.year_settings_updated": "Alterou mensalidades do ano",
  "fee.adult_pays_set": "Mudou se o adulto paga mensalidade",
  "registration.settings_updated": "Alterou dados do registro anual",
  "donation_signature.updated": "Alterou a assinatura dos recibos",
  "payment_method.default_account_set": "Definiu a conta padrão",
  "statement.imported": "Importou extrato",
  "statement.import_deleted": "Desfez importação de extrato",
  "statement_line.ignored": "Ignorou linha do extrato",
  "statement_line.reopened": "Reabriu linha do extrato",
  "import_profile.renamed": "Renomeou",
  "inventory.entrada": "Entrada",
  "inventory.baixa": "Baixa",
  "inventory.ajuste": "Correção de contagem",
  "inventory.transferencia": "Transferência",
  "inventory.condicao": "Mudança de estado",
  "inventory.edicao": "Edição",
  "inventory.count_recorded": "Registrou contagem",
  "inventory.family_created": "Criou família",
  "inventory.family_updated": "Alterou família",
  "inventory.location_created": "Criou divisão",
  "inventory.location_updated": "Alterou divisão",
  "inventory.location_color": "Mudou a cor da divisão",
  "inventory.material_merged": "Unificou materiais",
  "inventory.location_moved": "Mudou divisão de lugar",
  "inventory.location_deleted": "Excluiu divisão",
  "inventory.family_deleted": "Excluiu família",
  "inventory.materials_ordered": "Ordenou materiais",
  "inventory.variants_ordered": "Ordenou as variações",
  "inventory.reviewed": "Marcou revisado",
  "task.checked": "Marcou acompanhamento",
  "task.outcome": "Mudou a situação",
  "tasks.reordered": "Reordenou",
  "tasks.reviewed": "Marcou revisados",
  "task_event.outcome": "Confirmou se aconteceu",
  "task_event.flagged": "Sinalizou para revisar",
  "task_event.attendance": "Respondeu presença",
  "group_indicator.retired": "Aposentou",
  "group_indicator.reactivated": "Reativou",
  "group_plan.status_set": "Mudou a situação",
  "group_plan.indicator_added": "Incluiu indicador no plano",
  "group_plan.indicator_removed": "Tirou indicador do plano",
  "group_plan.diagnosis_saved": "Alterou o diagnóstico",
  "group_plan.version_saved": "Guardou uma versão",
  "task_plan.month_saved": "Alterou meses do plano",
  "task_plan.saturday_saved": "Alterou o local do sábado",
  "task_booking.status": "Mudou a situação da reserva",
  "task_group_row_color.saved": "Mudou a cor da linha do grupo",
  "task_area.member_order_saved": "Reordenou os membros da área",
};

const SUFFIX_TITLES: Record<string, string> = {
  created: "Criou",
  updated: "Alterou",
  saved: "Salvou",
  deleted: "Excluiu",
  activated: "Reativou",
  deactivated: "Desativou",
  reviewed: "Marcou revisado",
  imported: "Importou",
};

export function auditTitle(action: string): string {
  if (ACTION_TITLES[action]) return ACTION_TITLES[action];
  const suffix = action.slice(action.lastIndexOf(".") + 1);
  return SUFFIX_TITLES[suffix] ?? suffix.replaceAll("_", " ");
}

/** Nomes dos campos gravados nos retratos (antes/depois). */
const FIELD_LABELS: Record<string, string> = {
  name: "Nome",
  finance_until: "Contas no site até",
  associates_count: "Contagem no site",
  title: "Título",
  short: "Nome curto",
  nickname: "Apelido",
  notes: "Observação",
  note: "Observação",
  active: "Ativo",
  position: "Posição",
  directorate: "Diretoria",
  kind: "Tipo",
  value_kind: "Mostra na célula",
  validity_months: "Validade (meses)",
  remove_on_leave: "Remover no desligamento",
  removal_hint: "Como remover",
  removal_url: "Link de remoção",
  audiences: "Se aplica a",
  branch: "Ramo",
  registration: "Registro",
  birth_date: "Nascimento",
  promise_date: "Promessa",
  joined_on: "Entrada",
  status: "Situação",
  status_date: "Data da situação",
  valid_until: "Validade",
  value_year: "Ano",
  value: "Marca",
  done_on: "Feita em",
  planned: "Prevista",
  quantity: "Quantidade",
  condition: "Estado",
  tracking: "Controle",
  consumable: "Consumível",
  minimum_quantity: "Quantidade mínima",
  description: "Descrição",
  expires_on: "Validade",
  acquired_on: "Aquisição",
  origin: "Origem",
  supplier: "Fornecedor",
  invoice: "Nota fiscal",
  variant: "Variante",
  write_off_reason: "Motivo da baixa",
  reason: "Motivo",
  for_sale: "À venda",
  tag: "Etiqueta",
  code: "Código",
  ledger_code: "Conta contábil",
  sells_items: "Venda de itens",
  donation: "Doação",
  bank: "Banco",
  branch_number: "Agência",
  number: "Número",
  opening_date: "Data do saldo inicial",
  cadence: "Acompanhamento",
  unit: "Por",
  due_kind: "Prazo",
  due_on: "Prazo",
  date_text: "Data",
  event_date_label: "Data como na planilha",
  super_saturday: "Supersábado",
  holiday: "Feriado",
  place: "Local",
  service_section_id: "Seção de serviço",
  starts_on: "Início",
  ends_on: "Fim",
  time_text: "Horário",
  location: "Local",
  theme: "Tema",
  link: "Link",
  months: "Meses",
  outcome: "Resultado",
  outcome_note: "Observação da situação",
  year: "Ano",
  month: "Mês",
  date: "Data",
  debt_date: "Data",
  review_status: "Revisão",
  color: "Cor",
  merged: "Juntou num lote existente",
  elected: "Eleito",
  function_kind: "Função",
  section: "Seção",
  monthly_cents: "Valor mensal (centavos)",
  annual_discount_pct: "Desconto do integral (%)",
  annual_deadline: "Prazo do desconto",
  sibling_discount_pct: "Desconto de irmãos (%)",
  sibling_discount_from: "Desconto a partir do irmão",
  pays: "Paga mensalidade",
  key: "Item",
  checks: "Itens assinalados",
  flow: "Fluxo",
  modality: "Registro",
  medical_due_on: "Ficha médica até",
  welcome_on: "Acolhida",
  board_approved_on: "Aprovação da Diretoria",
  interview_on: "Entrevista",
  trial_start: "Início da experiência",
  trial_end: "Término da experiência",
  members: "Membros",
  advisor: "APF",
  training_lines: "Situação formativa",
  training_needs: "Necessidades de formação",
  training_need: "Necessidade",
  training_status: "Situação",
  course: "Curso",
  funded: "Custeado pelo grupo",
  price_cents: "Valor por pessoa",
  amount: "Valor",
  unit_value: "Valor unitário",
  sale_price: "Preço de venda",
  opening_balance: "Saldo inicial",
  default_account: "Conta padrão",
};

/** Valores de enumerações, por campo. */
const VALUE_LABELS: Record<string, Record<string, string>> = {
  directorate: directorateLabels,
  training_status: trainingStatusLabels,
  branch: branchLabels,
  condition: CONDITION_LABELS,
  tracking: TRACKING_LABELS,
  origin: { ...ORIGIN_LABELS, ...enrollmentOriginLabels, ...volunteerOriginLabels },
  write_off_reason: WRITE_OFF_LABELS,
  review_status: REVIEW_LABELS,
  cadence: TASK_CADENCE_LABELS,
  unit: TASK_UNIT_LABELS,
  value: CHECK_LABELS,
  registration: { provisorio: "Provisório", definitivo: "Definitivo" },
  value_kind: { situacao: "Situação", ano: "Ano", data: "Data" },
  movement: MOVEMENT_LABELS,
  outcome: {
    realizado: "Realizado",
    cancelado: "Cancelado",
    cancelada: "Cancelada",
    concluida: "Concluída",
    desistencia: "Desistência",
  },
  // cor de área, de divisão e de evento (vazia: a automática)
  color: FILL_COLOR_LABELS,
  flow: enrollmentFlowLabels,
  place: SATURDAY_PLACE_LABELS,
  modality: { provisorio: "Provisório", definitivo: "Definitivo" },
  function_kind: functionKindLabels,
  key: { ...ENROLLMENT_CHECK_LABELS, ...VOLUNTEER_CHECK_LABELS },
  checks: { ...ENROLLMENT_CHECK_LABELS, ...VOLUNTEER_CHECK_LABELS },
};

/** Valores que dependem do módulo (o mesmo nome de campo quer dizer coisas diferentes). */
const MODULE_VALUE_LABELS: Partial<Record<AuditModule, Record<string, Record<string, string>>>> = {
  financeiro: {
    status: { pago: "Pago", atencao: "Atenção", nao_pago: "Não pago", isento: "Isento" },
    origin: { manual: "Lançada à mão", lancamento: "Lançamento", venda: "Venda", mensalidade: "Mensalidade" },
  },
  associados: { status: statusLabels },
  // "em execução" só aparece em registros de antes do ano único
  acoes: { kind: TASK_KIND_LABELS, status: { ...PLAN_STATUS_LABELS, em_execucao: "Em execução" } },
};

/** Campos que não dizem nada para quem lê (ids, canal, carimbo de hora). */
const HIDDEN = new Set(["id", "action", "channel", "movement_id", "created_at", "updated_at", "quick", "bulk"]);
const hidden = (key: string) => HIDDEN.has(key) || key === "id" || key.endsWith("_id") || key.endsWith("_ids");

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function show(key: string, value: unknown, module: AuditModule): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value === "number") return key.endsWith("_cents") ? money(value / 100) : String(value);
  if (typeof value === "string") {
    if (UUID.test(value)) return "(registro)";
    const labels = MODULE_VALUE_LABELS[module]?.[key] ?? VALUE_LABELS[key];
    if (labels?.[value]) return labels[value];
    if (ISO_DATE.test(value)) return dateBR(value);
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length && value.every((v) => typeof v === "string" && UUID.test(v)))
      return `${value.length} ${value.length === 1 ? "registro" : "registros"}`;
    if (value.every((v) => typeof v === "string" || typeof v === "number"))
      return value.length ? value.map((v) => show(key, v, module)).join(", ") : "—";
    if (key === "audiences")
      return (
        value
          .map((a) => (a as { audience?: string }).audience)
          .filter(Boolean)
          .join(", ") || "—"
      );
    return `${value.length} ${value.length === 1 ? "item" : "itens"}`;
  }
  return "(alterado)";
}

const labelOf = (key: string) => {
  const bare = key.replace(/_cents$/, "");
  return FIELD_LABELS[key] ?? FIELD_LABELS[bare] ?? (bare.charAt(0).toUpperCase() + bare.slice(1)).replaceAll("_", " ");
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Campos que mudaram entre dois retratos. */
export function diffChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  module: AuditModule,
): AuditChange[] {
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => !hidden(key));
  const changes: AuditChange[] = [];
  for (const key of keys) {
    if (JSON.stringify(before[key] ?? null) === JSON.stringify(after[key] ?? null)) continue;
    changes.push({ label: labelOf(key), before: show(key, before[key], module), after: show(key, after[key], module) });
  }
  return changes;
}

/** Campos gravados num evento sem antes/depois (criação, movimento): pares `from_x`/`to_x` viram "x: de → para". */
export function flatChanges(details: Record<string, unknown>, module: AuditModule): AuditChange[] {
  const changes: AuditChange[] = [];
  const done = new Set<string>();
  for (const [key, value] of Object.entries(details)) {
    if (done.has(key) || hidden(key)) continue;
    const pair = key.match(/^(from|to)_(.+)$/);
    if (pair) {
      const field = pair[2];
      done.add(`from_${field}`).add(`to_${field}`);
      if (hidden(field)) continue;
      const from = details[`from_${field}`];
      const to = details[`to_${field}`];
      if (from === undefined && to === undefined) continue;
      changes.push({ label: labelOf(field), before: show(field, from, module), after: show(field, to, module) });
      continue;
    }
    if (isRecord(value) || value === null || value === "" || (Array.isArray(value) && value.length === 0)) continue;
    changes.push({ label: labelOf(key), after: show(key, value, module) });
  }
  return changes;
}

/** Rótulo do antes/depois gravado como um valor só, sem campos. */
const SINGLE_VALUE_LABELS: Record<string, string> = {
  "debt_account.updated": "Acordo",
  "associate.transition_started": "Início da transição",
};

/** Mudanças de um evento: antes/depois quando há, senão os campos gravados. */
export function auditChanges(row: AuditLogRow, module: AuditModule): AuditChange[] {
  const details = row.details ?? {};
  if (row.action === "control_item.placed") {
    const changes: AuditChange[] = [];
    if (details.to_directorate)
      changes.push({
        label: "Diretoria",
        before: show("directorate", details.from_directorate, module),
        after: show("directorate", details.to_directorate, module),
      });
    changes.push({ label: "Posição", before: show("", details.from, module), after: show("", details.to, module) });
    return changes;
  }
  // só ids, na ordem: o título e o nome da área já dizem o que mudou
  if (row.action === "task_area.member_order_saved") return [];
  // o texto do comentário nunca vai para o histórico; o título já é o nome do registro
  if (row.action.startsWith("task_comment.")) return [];
  const before = details.before;
  const after = details.after;
  const prefix: AuditChange[] = row.item_label ? [{ label: "Item", after: row.item_label }] : [];
  const rest = Object.fromEntries(Object.entries(details).filter(([key]) => key !== "before" && key !== "after"));
  if (isRecord(before) || isRecord(after)) {
    return [
      ...prefix,
      ...diffChanges(isRecord(before) ? before : {}, isRecord(after) ? after : {}, module),
      ...flatChanges(rest, module),
    ];
  }
  if (before === undefined && after === undefined) return [...prefix, ...flatChanges(details, module)];
  // antes/depois de um valor só (o acordo, uma data) ou de uma lista de ids (a ordem), que não diz nada a quem lê
  const [from, to] = [show("", before, module), show("", after, module)];
  const label = SINGLE_VALUE_LABELS[row.action] ?? "Valor";
  return [...prefix, ...(from === to ? [] : [{ label, before: from, after: to }]), ...flatChanges(rest, module)];
}

/** Página do registro, quando ele ainda existe e tem uma. */
export function auditHref(entityType: string, entityId: string | null, live: boolean): string | null {
  if (!entityId || !/^[0-9a-f-]{36}$/i.test(entityId)) return null;
  // lançamento apagado ainda abre: a página mostra "Lançamento excluído"
  if (entityType === "ledger_entry") return `/financeiro/lancamentos/${entityId}`;
  if (!live) return null;
  switch (entityType) {
    case "associate":
      return `/associados/${entityId}`;
    case "inventory_material":
      return `/inventario/materiais/${entityId}`;
    case "task":
      return `/acoes/${entityId}`;
    case "task_event":
      return `/acoes/eventos#evento-${entityId}`;
    default:
      return null;
  }
}

/** Texto de cada evento; `custom` responde pelos eventos que o módulo descreve do seu jeito (lançamentos). */
/** Quem fez: o associado ligado ao acesso (nome completo, em maiúsculas), senão o e-mail; "Sistema" e "Usuário removido" ficam como vêm. */
export const auditActorLabel = (label: string | null) =>
  !label
    ? "Sistema"
    : label.includes("@") || label === "Sistema" || label === "Usuário removido"
      ? label
      : upperCaseName(label);

/** Registros que são pessoas: o nome completo em maiúsculas, como nas outras telas. */
const PERSON_ENTITIES = new Set(["associate", "relative", "debt"]);

/** O que `audit_log` põe no lugar do nome de quem deve ou paga. */
const HIDDEN_NAME = "Nome oculto";

export function describeAudit(
  rows: AuditLogRow[],
  module: AuditModule,
  custom?: (row: AuditLogRow) => { title: string; changes: AuditChange[] } | null,
): AuditItem[] {
  return rows.map((row) => {
    const own = custom?.(row);
    return {
      id: row.id,
      at: row.created_at,
      actor: auditActorLabel(row.actor_label),
      title: own?.title ?? auditTitle(row.action),
      entityType: row.entity_type,
      kind: AUDIT_ENTITY_TYPES[module][row.entity_type] ?? row.entity_type,
      name:
        row.entity_label && row.entity_label !== HIDDEN_NAME && PERSON_ENTITIES.has(row.entity_type)
          ? upperCaseName(row.entity_label)
          : row.entity_label,
      href: auditHref(row.entity_type, row.entity_id, row.entity_live),
      changes: own?.changes ?? auditChanges(row, module),
    };
  });
}

/** Filtros da tela (`?tipo=&quem=&de=&ate=&registro=&antes=`). */
export type AuditFilters = {
  entityType: string | null;
  entityId: string | null;
  actor: string | null;
  from: string | null;
  to: string | null;
  before: number | null;
};

const UUID = /^[0-9a-f-]{36}$/i;

export function readAuditFilters(
  module: AuditModule,
  params: Record<string, string | string[] | undefined>,
): AuditFilters {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() || null;
  };
  const tipo = one("tipo");
  const date = (key: string) => {
    const value = one(key);
    return value && ISO_DATE.test(value) ? value : null;
  };
  const before = Number(one("antes"));
  const registro = one("registro");
  return {
    entityType: tipo && tipo in AUDIT_ENTITY_TYPES[module] ? tipo : null,
    entityId: registro && registro.length <= 64 ? registro : null,
    actor: one("quem") && UUID.test(one("quem")!) ? one("quem") : null,
    from: date("de"),
    to: date("ate"),
    before: Number.isInteger(before) && before > 0 ? before : null,
  };
}

/** Query string dos filtros (sem a página), para os links. */
export function auditQuery(filters: AuditFilters, extra: Record<string, string> = {}): string {
  const query = new URLSearchParams();
  if (filters.entityType) query.set("tipo", filters.entityType);
  if (filters.entityId) query.set("registro", filters.entityId);
  if (filters.actor) query.set("quem", filters.actor);
  if (filters.from) query.set("de", filters.from);
  if (filters.to) query.set("ate", filters.to);
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  const text = query.toString();
  return text ? `?${text}` : "";
}
