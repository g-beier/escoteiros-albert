/**
 * Cobertura do "Exportar tudo" (lib/import/export.ts): cada tabela do schema (db/init/schema.sql) é exportada (o ZIP
 * reimportado num banco vazio recria as linhas iguais) ou fica de fora com o motivo. `npm run export:check` confere a
 * ida e volta no banco local; `coverage.test.ts` garante que toda tabela nova entra nesta lista.
 *
 * Colunas que nunca são comparadas (ver IGNORED_COLUMNS): o grupo (o banco novo cria o seu), quem e quando gravou
 * (usuários não vão no ZIP; o histórico fica de fora) e a revisão (tudo entra revisado).
 */

export type Coverage =
  /** No ZIP. `ignore`: colunas que não voltam iguais, com o motivo em `note`; `rank`: posição comparada pela ordem. */
  | {
      status: "exportado";
      ignore?: readonly string[];
      note?: string;
      rank?: { column: string; within: readonly string[] };
    }
  /** Fora de propósito. */
  | { status: "fora"; reason: string }
  /** Ainda não vai no ZIP: recurso sem uso no grupo. `export:check` falha se a tabela tiver linhas. */
  | { status: "pendente"; reason: string };

/** Colunas de registro (quem/quando/revisão), comparadas em nenhuma tabela. */
export const IGNORED_COLUMNS = [
  "group_id",
  "created_at",
  "created_by",
  "updated_at",
  "updated_by",
  "recorded_at",
  "recorded_by",
  "reviewed_at",
  "reviewed_by",
  // carimbo do resultado do evento; o resultado em si vai no CSV
  "outcome_at",
  "outcome_by",
  "review_status",
  "review_note",
] as const;

const USERS = "Usuários e acessos não vão no ZIP: o banco novo cadastra os seus em /usuarios (decisão de 2026-12-14).";
const RECEIPTS = "Recibos ficam de fora (decisão de 2026-12-14): emitidos de novo no banco novo, se preciso.";
const OFX = "Extrato OFX e conciliação ficam de fora: o extrato é importado de novo do banco.";

export const COVERAGE: Record<string, Coverage> = {
  // ── fora ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  "auth.users": { status: "fora", reason: USERS },
  "auth.sessions": { status: "fora", reason: USERS },
  "public.memberships": { status: "fora", reason: USERS },
  "public.task_comment_notices": {
    status: "fora",
    reason: "Lido e não lido do sininho, de cada usuário (usuários ficam de fora).",
  },
  "public.task_alert_prefs": { status: "fora", reason: "Preferência de cada usuário (usuários ficam de fora)." },
  "public.groups": { status: "fora", reason: "O grupo é criado no banco novo (bootstrap); os dados entram nele." },
  "public.planning_indicators": { status: "fora", reason: "Catálogo global, vem do schema." },
  "public.audit_events": { status: "fora", reason: "Histórico de alterações fica de fora." },
  "public.associate_enrollments": {
    status: "fora",
    reason: "Andamento das inscrições (POP 01): registro do processo, como o histórico.",
  },
  "public.volunteer_admissions": {
    status: "fora",
    reason: "Andamento da inscrição de voluntários (POP 03): registro do processo, com candidatos ainda sem cadastro.",
  },
  "public.site_publication": {
    status: "fora",
    reason: "O que aparece no site é escolhido de novo no banco novo (nasce desligado).",
  },
  "public.client_submissions": { status: "fora", reason: "Controle técnico da fila sem sinal (reenvios)." },
  "public.donation_receipts": { status: "fora", reason: RECEIPTS },
  "public.donation_signatures": { status: "fora", reason: RECEIPTS },
  "public.donation_receipt_waivers": { status: "fora", reason: RECEIPTS },
  "public.entry_attachments": {
    status: "fora",
    reason: "Os anexos são arquivos no Blob Storage (recurso desligado).",
  },
  "public.statement_imports": { status: "fora", reason: OFX },
  "public.statement_lines": { status: "fora", reason: OFX },
  "public.reconciliation_links": { status: "fora", reason: OFX },
  "public.reconciliation_rejections": { status: "fora", reason: OFX },
  "public.import_profiles": { status: "fora", reason: OFX },
  "public.task_responsible_aliases": {
    status: "fora",
    reason: "Apelidos escolhidos na conversão da planilha Doc 04: a próxima importação dela pergunta de novo.",
  },
  "public.inventory_movements": {
    status: "fora",
    reason: "Histórico de movimentações: a carga do inventário grava as suas (canal importação).",
  },

  // ── pendentes: recursos ainda sem uso no grupo ─────────────────────────────────────────────────────────────────────
  "public.attendance_absence_acks": {
    status: "pendente",
    reason: 'Ciência das faltas ("OK" no alerta de faltas): ainda sem uso.',
  },
  "public.registration_renewal_reviews": {
    status: "pendente",
    reason: "Revisão da renovação do registro: ainda sem uso.",
  },
  "public.revenue_invoices": { status: "pendente", reason: "Notas fiscais de receita: ainda sem uso." },
  "public.revenue_invoice_groups": { status: "pendente", reason: "Notas fiscais de receita: ainda sem uso." },
  "public.revenue_invoice_group_categories": { status: "pendente", reason: "Notas fiscais de receita: ainda sem uso." },
  "public.task_display_settings": {
    status: "pendente",
    reason: "Cor da linha do grupo nas Ações: ainda sem uso (padrão azul).",
  },
  "public.associate_moves": { status: "pendente", reason: "Passagens de ramo: ainda nenhuma registrada no app." },

  // ── Associados ───────────────────────────────────────────────────────────────────────────────────────────────────
  "public.sections": { status: "exportado" },
  "public.patrols": { status: "exportado" },
  "public.associates": { status: "exportado" },
  "public.associate_movements": { status: "exportado" },
  "public.associate_functions": { status: "exportado" },
  "public.relatives": { status: "exportado" },
  "public.relative_links": { status: "exportado" },
  "public.control_items": { status: "exportado" },
  "public.control_item_audiences": { status: "exportado" },
  "public.control_statuses": { status: "exportado" },
  "public.associate_life_periods": { status: "exportado" },
  "public.associate_life_events": { status: "exportado" },
  "public.associate_life_exclusions": { status: "exportado" },
  "public.associate_stars": { status: "exportado" },
  "public.attendance_sessions": {
    status: "exportado",
    rank: { column: "position", within: ["day"] },
    ignore: ["date_revision"],
    note: "Contador interno de mudanças da data. O vínculo com o evento vai em frequencia-previsao.csv.",
  },
  "public.attendance_adult_forecasts": { status: "exportado" },
  "public.attendance_youth_marks": { status: "exportado" },
  "public.attendance_adult_marks": { status: "exportado" },
  "public.attendance_section_off": { status: "exportado" },
  "public.attendance_periods": { status: "exportado" },
  "public.attendance_settings": { status: "exportado" },
  "public.training_profiles": { status: "exportado" },
  "public.training_lines": { status: "exportado" },
  "public.training_needs": { status: "exportado" },
  "public.training_need_events": { status: "exportado" },
  "public.training_courses": { status: "exportado" },
  "public.training_participations": { status: "exportado" },

  // ── Inventário ───────────────────────────────────────────────────────────────────────────────────────────────────
  "public.inventory_families": { status: "exportado" },
  "public.inventory_locations": { status: "exportado" },
  "public.inventory_materials": { status: "exportado" },
  "public.inventory_material_positions": { status: "exportado" },
  "public.inventory_material_variants": {
    status: "fora",
    reason:
      "Ordem das variações da Lojinha (P, M, G…): guarda também variações esgotadas, que não estão nas linhas de lote do CSV; refeita no diálogo Lojinha do material (decisão de 2026-12-18).",
  },
  "public.inventory_lots": { status: "exportado" },
  "public.inventory_units": { status: "exportado" },
  "public.inventory_counts": { status: "exportado" },

  // ── Financeiro ───────────────────────────────────────────────────────────────────────────────────────────────────
  "public.categories": { status: "exportado" },
  "public.accounts": { status: "exportado" },
  "public.payment_methods": { status: "exportado" },
  "public.ledger_entries": {
    status: "exportado",
    ignore: ["document", "outside_statement"],
    note: "Fora do extrato: marca da conciliação, que não vai no ZIP. Documento antigo do lançamento: o documento vive em cada rateio (entry_splits.document), que vai.",
  },
  "public.entry_splits": { status: "exportado" },
  "public.entry_sale_items": { status: "exportado" },
  "public.entry_sale_draws": { status: "exportado" },
  "public.fee_settings": { status: "exportado" },
  "public.fee_year_settings": { status: "exportado" },
  "public.fee_associate_prices": { status: "exportado" },
  "public.fee_exemptions": { status: "exportado" },
  "public.fee_adult_payers": { status: "exportado" },
  "public.fee_records": { status: "exportado" },
  "public.fee_record_splits": { status: "exportado" },
  "public.debt_accounts": { status: "exportado" },
  "public.debts": { status: "exportado" },
  "public.registration_settings": { status: "exportado" },

  // ── Ações ────────────────────────────────────────────────────────────────────────────────────────────────────────
  "public.task_plans": { status: "exportado" },
  "public.task_plan_months": { status: "exportado" },
  "public.task_plan_saturdays": { status: "exportado" },
  "public.task_organizers": { status: "exportado" },
  "public.task_areas": { status: "exportado" },
  "public.task_area_members": { status: "exportado" },
  "public.task_events": { status: "exportado" },
  "public.task_event_parts": { status: "exportado" },
  "public.task_event_alternatives": { status: "exportado" },
  "public.task_event_sections": { status: "exportado" },
  "public.tasks": { status: "exportado" },
  "public.task_sections": { status: "exportado" },
  "public.task_people": { status: "exportado" },
  "public.task_responsibles": { status: "exportado" },
  "public.task_origins": { status: "exportado" },
  "public.task_stages": { status: "exportado" },
  "public.task_checks": { status: "exportado" },
  "public.task_spaces": { status: "exportado" },
  "public.group_indicators": { status: "exportado" },
  "public.group_plan_indicators": { status: "exportado" },
  "public.group_plan_versions": {
    status: "exportado",
    ignore: ["content"],
    note: "O conteúdo é JSON com as áreas por id, que mudam no banco novo: vai pela sigla (testado em plan-group-plan.test.ts).",
  },
  "public.group_plan_goals": {
    status: "exportado",
    ignore: ["position"],
    note: "A ordem das metas é a do arquivo; os números da posição são refeitos sem buracos.",
  },
  "public.group_plan_goal_indicators": {
    status: "exportado",
    ignore: ["plan_id"],
    note: "Repete o plano da meta (chave composta); o plano ganha id novo.",
  },
  "public.task_space_bookings": { status: "exportado" },
  "public.task_comments": {
    status: "exportado",
    ignore: ["author_id"],
    note: "O autor volta pelo associado; o usuário, não (usuários ficam de fora).",
  },
};

/** Tabelas sem `group_id`: como achar as linhas do grupo (coluna → tabela que tem o grupo). */
export const GROUP_SCOPE: Record<string, { column: string; parent: string }> = {
  "public.entry_splits": { column: "entry_id", parent: "public.ledger_entries" },
  "public.attendance_adult_forecasts": { column: "session_id", parent: "public.attendance_sessions" },
  "public.fee_record_splits": { column: "fee_record_id", parent: "public.fee_records" },
  "public.revenue_invoice_group_categories": { column: "invoice_group_id", parent: "public.revenue_invoice_groups" },
  "public.reconciliation_links": { column: "statement_line_id", parent: "public.statement_lines" },
  "public.reconciliation_rejections": { column: "statement_line_id", parent: "public.statement_lines" },
};

/** Nomes `schema.tabela` de db/init/schema.sql. */
export function schemaTables(schemaSql: string): string[] {
  return [...schemaSql.matchAll(/^CREATE TABLE ([a-z_]+\.[a-z_0-9]+)/gm)].map((m) => m[1]).sort();
}
