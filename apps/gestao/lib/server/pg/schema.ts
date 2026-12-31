// Gerado por scripts/db-types.mjs a partir do banco local; não edite à mão (`npm run db:types`).
/* eslint-disable */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Enums = {
  account_kind: "corrente" | "poupanca" | "caixa" | "outro";
  associate_function_kind:
    "escotista" | "dirigente" | "honorifico" | "comissao_fiscal" | "colaborador" | "contribuinte";
  associate_movement_kind: "entrada" | "saida";
  associate_registration: "provisorio" | "definitivo";
  category_kind: "receita" | "despesa";
  control_audience: "jovem" | "adulto" | "responsavel";
  control_item_kind: "documento" | "sistema" | "canal" | "etapa";
  control_status:
    | "ok"
    | "pendente"
    | "desatualizado"
    | "a_verificar"
    | "convidado"
    | "nao_se_aplica"
    | "a_remover"
    | "removido"
    | "nao";
  control_value_kind: "situacao" | "ano" | "data" | "data_registro" | "data_etapa";
  debt_origin: "manual" | "lancamento" | "venda" | "mensalidade";
  directorate: "metodos_educativos" | "administrativa" | "financeira" | "comunicacao";
  fee_due_rule: "dia_fixo" | "dia_util" | "fim_do_mes";
  fee_status: "pago" | "atencao" | "nao_pago" | "isento";
  inventory_condition: "novo" | "bom" | "regular" | "ruim" | "manutencao" | "inservivel";
  inventory_movement_kind: "entrada" | "transferencia" | "condicao" | "ajuste" | "baixa" | "edicao";
  inventory_origin: "compra" | "doacao" | "fabricacao" | "nao_informada";
  inventory_review_status: "para_revisar" | "revisado";
  inventory_tracking: "unit" | "lot";
  inventory_write_off_reason: "perda" | "extravio" | "descarte" | "doacao" | "consumo" | "venda";
  relative_kinship: "mae" | "pai" | "outro";
  scout_branch: "filhote" | "lobinho" | "escoteiro" | "senior" | "pioneiro" | "adulto";
  statement_line_status: "aberta" | "conciliada" | "ignorada";
  task_cadence: "mensal" | "continua" | "etapas" | "unica";
  task_kind: "evento" | "continua" | "sem_data" | "mes";
};

/** Linhas das tabelas e visões do schema public (colunas de visão sempre anuláveis). */
export type Tables = {
  accounts: {
    id: string;
    group_id: string;
    name: string;
    kind: Enums["account_kind"];
    bank: string | null;
    branch: string | null;
    number: string | null;
    opening_balance_cents: number;
    opening_date: string | null;
    active: boolean;
    created_at: string;
    updated_at: string;
    ledger_code: unknown | null;
  };
  associate_audiences: {
    associate_id: string | null;
    group_id: string | null;
    audience: Enums["control_audience"] | null;
  };
  associate_enrollments: {
    id: string;
    group_id: string;
    associate_id: string;
    flow: string;
    modality: string;
    origin: string;
    checks: Json;
    medical_due_on: string | null;
    welcome_on: string | null;
    board_approved_on: string | null;
    note: string | null;
    started_at: string;
    started_by: string | null;
    finished_at: string | null;
    finished_by: string | null;
    outcome: string | null;
  };
  associate_function_rows: {
    id: string | null;
    group_id: string | null;
    associate_id: string | null;
    associate_name: string | null;
    kind: Enums["associate_function_kind"] | null;
    title: string | null;
    started_on: string | null;
    ended_on: string | null;
    active: boolean | null;
    created_at: string | null;
    section_id: string | null;
    section: string | null;
    elected: boolean | null;
  };
  associate_functions: {
    id: string;
    group_id: string;
    associate_id: string;
    kind: Enums["associate_function_kind"];
    title: string | null;
    started_on: string | null;
    ended_on: string | null;
    created_by: string | null;
    created_at: string;
    section_id: string | null;
    elected: boolean;
  };
  associate_life_events: {
    id: string;
    group_id: string;
    associate_id: string;
    event_date: string;
    title: string;
    description: string | null;
    created_by: string | null;
    created_at: string;
  };
  associate_life_exclusions: {
    id: string;
    group_id: string;
    associate_id: string;
    started_on: string;
    ended_on: string;
    reason: string;
    note: string | null;
    created_by: string | null;
    created_at: string;
  };
  associate_life_periods: {
    id: string;
    group_id: string;
    associate_id: string;
    branch: Enums["scout_branch"];
    started_on: string;
    ended_on: string | null;
    place: string | null;
    source: string;
    created_by: string | null;
    created_at: string;
    updated_at: string;
  };
  associate_movements: {
    id: string;
    group_id: string;
    associate_id: string;
    movement_date: string;
    kind: Enums["associate_movement_kind"];
    reason: string | null;
    created_by: string | null;
    created_at: string;
  };
  associate_moves: {
    id: string;
    group_id: string;
    associate_id: string;
    move_date: string;
    from_branch: Enums["scout_branch"];
    to_branch: Enums["scout_branch"];
    from_section_id: string | null;
    to_section_id: string | null;
    to_patrol_id: string | null;
    created_by: string | null;
    created_at: string;
  };
  associate_profile_rows: {
    id: string | null;
    group_id: string | null;
    name: string | null;
    branch: Enums["scout_branch"] | null;
    active: boolean | null;
    section_id: string | null;
    section: string | null;
    patrol_id: string | null;
    patrol: string | null;
    created_at: string | null;
    updated_at: string | null;
    birth_date: string | null;
    promise_date: string | null;
    joined_on: string | null;
    notes: string | null;
    left_on: string | null;
    review_status: string | null;
    transition_started_on: string | null;
    registration: Enums["associate_registration"] | null;
    nickname: string | null;
  };
  associate_rows: {
    id: string | null;
    group_id: string | null;
    name: string | null;
    branch: Enums["scout_branch"] | null;
    active: boolean | null;
    section_id: string | null;
    section: string | null;
    patrol_id: string | null;
    patrol: string | null;
    created_at: string | null;
    updated_at: string | null;
  };
  associate_stars: {
    associate_id: string;
    star: number;
    group_id: string;
    branch: Enums["scout_branch"] | null;
    delivered_on: string | null;
    updated_by: string | null;
    updated_at: string;
  };
  associates: {
    id: string;
    group_id: string;
    name: string;
    branch: Enums["scout_branch"];
    active: boolean;
    created_at: string;
    updated_at: string;
    section_id: string | null;
    patrol_id: string | null;
    birth_date: string | null;
    promise_date: string | null;
    joined_on: string | null;
    notes: string | null;
    review_status: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
    transition_started_on: string | null;
    registration: Enums["associate_registration"];
    nickname: string | null;
    life_notes: string | null;
    deletion_due_on: string | null;
    deletion_requested_at: string | null;
    deletion_requested_by: string | null;
    deletion_reason: string | null;
    definitive_on: string | null;
  };
  attendance_absence_acks: {
    group_id: string;
    associate_id: string;
    through_day: string;
    created_by: string | null;
    created_at: string;
  };
  attendance_adult_forecasts: {
    session_id: string;
    associate_id: string;
    mark: string;
    note: string | null;
    review_status: string;
  };
  attendance_adult_marks: {
    group_id: string;
    session_id: string;
    associate_id: string;
    mark: string;
    review_status: string;
    updated_by: string | null;
    updated_at: string;
    note: string | null;
  };
  attendance_periods: {
    group_id: string;
    year: number;
    starts_on: string;
    ends_on: string;
    updated_by: string | null;
    updated_at: string;
  };
  attendance_section_off: {
    group_id: string;
    section_id: string;
    day: string;
    created_by: string | null;
    created_at: string;
  };
  attendance_sessions: {
    id: string;
    group_id: string;
    day: string | null;
    label: string | null;
    position: number;
    created_by: string | null;
    created_at: string;
    event_id: string | null;
    event_year: number | null;
    date_revision: number;
  };
  attendance_settings: {
    group_id: string;
    adult_highlight_pct: number | null;
    updated_by: string | null;
    updated_at: string;
  };
  attendance_youth_marks: {
    group_id: string;
    associate_id: string;
    section_id: string;
    day: string;
    mark: string;
    review_status: string;
    updated_by: string | null;
    updated_at: string;
  };
  audit_events: {
    id: number;
    group_id: string;
    actor_id: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    details: Json;
    created_at: string;
  };
  categories: {
    id: string;
    group_id: string;
    name: string;
    active: boolean;
    created_at: string;
    code: string | null;
    kind: Enums["category_kind"] | null;
    parent_id: string | null;
    ledger_code: unknown | null;
    position: number;
    sells_items: boolean;
    transfer: boolean;
    donation: boolean;
  };
  client_submissions: {
    group_id: string;
    client_key: string;
    kind: string;
    result_id: string;
    created_by: string;
    created_at: string;
  };
  control_item_audiences: {
    item_id: string;
    group_id: string;
    audience: Enums["control_audience"];
    initial_status: Enums["control_status"] | null;
  };
  control_items: {
    id: string;
    group_id: string;
    name: string;
    kind: Enums["control_item_kind"];
    value_kind: Enums["control_value_kind"];
    directorate: Enums["directorate"];
    validity_months: number | null;
    remove_on_leave: boolean;
    active: boolean;
    position: number;
    created_at: string;
    updated_at: string;
    allow_no: boolean;
    removal_hint: string | null;
    removal_url: string | null;
  };
  control_status_rows: {
    id: string | null;
    group_id: string | null;
    associate_id: string | null;
    relative_id: string | null;
    item_id: string | null;
    status: Enums["control_status"] | null;
    effective_status: Enums["control_status"] | null;
    status_date: string | null;
    valid_until: string | null;
    value_year: number | null;
    note: string | null;
    updated_at: string | null;
    updated_by: string | null;
  };
  control_statuses: {
    id: string;
    group_id: string;
    associate_id: string | null;
    relative_id: string | null;
    item_id: string;
    status: Enums["control_status"];
    status_date: string | null;
    valid_until: string | null;
    value_year: number | null;
    note: string | null;
    updated_by: string | null;
    updated_at: string;
  };
  debt_accounts: {
    group_id: string;
    associate_id: string;
    agreement: string | null;
    updated_by: string | null;
    updated_at: string;
  };
  debts: {
    id: string;
    group_id: string;
    associate_id: string;
    debt_date: string;
    amount_cents: number;
    description: string;
    created_by: string | null;
    created_at: string;
    updated_by: string | null;
    updated_at: string;
    category_id: string;
    origin: Enums["debt_origin"];
    origin_entry_id: string | null;
    fee_record_id: string | null;
  };
  donation_pending_rows: {
    entry_id: string | null;
    group_id: string | null;
    entry_date: string | null;
    name: string | null;
    donation_cents: number | null;
    receipted_cents: number | null;
  };
  donation_receipt_waivers: {
    entry_id: string;
    group_id: string;
    donor_name: string;
    donor_cnpj: string;
    created_by: string | null;
    created_at: string;
  };
  donation_receipts: {
    id: string;
    group_id: string;
    year: number;
    number: number;
    entry_id: string | null;
    signature_id: string | null;
    donor_name: string;
    donor_document: string;
    amount_cents: number;
    received_on: string;
    payment_kind: string;
    payment_other: string | null;
    entry_reference: string;
    issued_by: string | null;
    issued_at: string;
    canceled_at: string | null;
    canceled_by: string | null;
    cancel_reason: string | null;
    kind: string;
    description: string | null;
  };
  donation_signatures: {
    id: string;
    group_id: string;
    president_name: string;
    president_cpf: string;
    png: Uint8Array;
    created_by: string | null;
    created_at: string;
  };
  entry_attachments: {
    id: string;
    group_id: string;
    entry_id: string;
    storage_path: string;
    file_name: string;
    content_type: string;
    size_bytes: number;
    uploaded_by: string | null;
    created_at: string;
    split_id: string | null;
    kind: string;
  };
  entry_sale_draws: {
    id: number;
    group_id: string;
    entry_id: string | null;
    material_id: string;
    lot_id: string;
    quantity: number;
    created_at: string;
    debt_id: string | null;
  };
  entry_sale_items: {
    id: string;
    group_id: string;
    entry_id: string | null;
    split_id: string | null;
    material_id: string;
    quantity: number;
    unit_price_cents: number;
    position: number;
    created_at: string;
    lot_id: string;
    debt_id: string | null;
  };
  entry_split_rows: {
    split_id: string | null;
    entry_id: string | null;
    group_id: string | null;
    entry_date: string | null;
    entry_name: string | null;
    account_id: string | null;
    account_name: string | null;
    account_ledger_code: unknown | null;
    payment_method_id: string | null;
    payment_method_name: string | null;
    document: string | null;
    document_filed: boolean | null;
    entry_total_cents: number | null;
    amount_cents: number | null;
    description: string | null;
    category_id: string | null;
    category_code: string | null;
    category_name: string | null;
    category_kind: Enums["category_kind"] | null;
    category_ledger_code: unknown | null;
    associate_id: string | null;
    associate_name: string | null;
    external_ids: string[] | null;
    reconciled: boolean | null;
    outside_statement: boolean | null;
    search_text: string | null;
    review_status: string | null;
    revenue_invoice_id: string | null;
    bank_time: string | null;
    bank_seq: number | null;
  };
  entry_splits: {
    id: string;
    entry_id: string;
    category_id: string;
    amount_cents: number;
    created_at: string;
    description: string;
    associate_id: string | null;
    debt_id: string | null;
    document: string | null;
    document_filed: boolean;
    revenue_invoice_id: string | null;
  };
  fee_adult_payers: {
    group_id: string;
    associate_id: string;
    year: number;
    updated_by: string | null;
    updated_at: string;
  };
  fee_associate_prices: {
    id: string;
    group_id: string;
    associate_id: string;
    year: number;
    monthly_cents: number;
    reason: string;
    updated_by: string | null;
    updated_at: string;
  };
  fee_exemptions: {
    id: string;
    group_id: string;
    associate_id: string;
    year: number;
    reason: string;
    updated_by: string | null;
    updated_at: string;
  };
  fee_record_splits: {
    fee_record_id: string;
    split_id: string;
  };
  fee_records: {
    id: string;
    group_id: string;
    associate_id: string;
    year: number;
    month: number;
    status: Enums["fee_status"];
    note: string | null;
    updated_by: string | null;
    updated_at: string;
  };
  fee_settings: {
    group_id: string;
    due_rule: Enums["fee_due_rule"];
    due_day: number;
    category_id: string | null;
    updated_by: string | null;
    updated_at: string;
  };
  fee_split_candidates: {
    split_id: string | null;
    group_id: string | null;
    associate_id: string | null;
    entry_id: string | null;
    entry_date: string | null;
    entry_name: string | null;
    amount_cents: number | null;
    description: string | null;
    linked_periods: number[] | null;
  };
  fee_year_settings: {
    group_id: string;
    year: number;
    monthly_cents: number;
    annual_discount_pct: number;
    annual_deadline: string | null;
    updated_by: string | null;
    updated_at: string;
    sibling_discount_pct: number;
    sibling_discount_from: number;
  };
  finance_associate_rows: {
    id: string | null;
    group_id: string | null;
    name: string | null;
    branch: Enums["scout_branch"] | null;
    active: boolean | null;
    section_id: string | null;
    section: string | null;
    patrol_id: string | null;
  };
  group_indicators: {
    group_id: string;
    code: string;
    area: string;
    text: string;
    merged_into: string | null;
    priority: number | null;
    edition: string | null;
    active: boolean;
  };
  group_plan_goal_indicators: {
    goal_id: string;
    plan_id: string;
    group_id: string;
    code: string;
  };
  group_plan_goals: {
    id: string;
    group_id: string;
    plan_id: string;
    statement: string;
    area_id: string | null;
    position: number;
    created_at: string;
    updated_at: string;
    verification: string | null;
    continues_id: string | null;
  };
  group_plan_indicators: {
    plan_id: string;
    group_id: string;
    code: string;
    area: string;
    text: string;
    answer: string | null;
    situation: string | null;
  };
  group_plan_versions: {
    id: string;
    plan_id: string;
    group_id: string;
    number: number;
    label: string;
    content: Json;
    created_at: string;
    created_by: string | null;
  };
  groups: {
    id: string;
    name: string;
    created_at: string;
  };
  import_profiles: {
    id: string;
    group_id: string;
    name: string;
    format: string;
    header_signature: string | null;
    settings: Json;
    created_by: string | null;
    created_at: string;
    updated_by: string | null;
    updated_at: string;
  };
  inventory_counts: {
    id: string;
    group_id: string;
    year: number;
    material_id: string;
    location_id: string;
    quantity: number;
    notes: string | null;
    recorded_by: string | null;
    recorded_at: string;
  };
  inventory_families: {
    id: string;
    group_id: string;
    name: string;
    code: string | null;
    active: boolean;
    created_at: string;
  };
  inventory_location_paths: {
    id: string | null;
    group_id: string | null;
    parent_id: string | null;
    name: string | null;
    active: boolean | null;
    path: string | null;
    depth: number | null;
    ancestors: string[] | null;
    sort_key: number[] | null;
    color: string | null;
  };
  inventory_locations: {
    id: string;
    group_id: string;
    parent_id: string | null;
    name: string;
    description: string | null;
    active: boolean;
    created_at: string;
    position: number;
    color: string | null;
  };
  inventory_lots: {
    id: string;
    group_id: string;
    material_id: string;
    location_id: string;
    quantity: number;
    condition: Enums["inventory_condition"] | null;
    unit_value_cents: number | null;
    expires_on: string | null;
    acquired_on: string | null;
    origin: Enums["inventory_origin"];
    supplier: string | null;
    invoice: string | null;
    notes: string | null;
    created_at: string;
    updated_at: string;
    variant: string | null;
    for_sale: boolean;
    sale_price_cents: number | null;
  };
  inventory_material_positions: {
    group_id: string;
    material_id: string;
    location_id: string;
    position: number;
  };
  inventory_material_rows: {
    id: string | null;
    group_id: string | null;
    name: string | null;
    tracking: Enums["inventory_tracking"] | null;
    consumable: boolean | null;
    minimum_quantity: number | null;
    description: string | null;
    active: boolean | null;
    family_id: string | null;
    family_name: string | null;
    family_code: string | null;
    quantity: number | null;
    lots: number | null;
    estimated_value_cents: number | null;
    next_expiry: string | null;
    below_minimum: boolean | null;
    updated_at: string | null;
    search_text: string | null;
    for_sale: boolean | null;
    sale_price_cents: number | null;
  };
  inventory_material_variants: {
    group_id: string;
    material_id: string;
    variant: string;
    position: number;
  };
  inventory_materials: {
    id: string;
    group_id: string;
    family_id: string | null;
    name: string;
    tracking: Enums["inventory_tracking"];
    consumable: boolean;
    minimum_quantity: number | null;
    description: string | null;
    active: boolean;
    created_by: string | null;
    created_at: string;
    updated_at: string;
  };
  inventory_movements: {
    id: number;
    group_id: string;
    kind: Enums["inventory_movement_kind"];
    material_id: string;
    lot_id: string | null;
    unit_id: string | null;
    quantity: number | null;
    from_location_id: string | null;
    to_location_id: string | null;
    from_condition: Enums["inventory_condition"] | null;
    to_condition: Enums["inventory_condition"] | null;
    write_off_reason: Enums["inventory_write_off_reason"] | null;
    notes: string | null;
    details: Json;
    review_status: Enums["inventory_review_status"];
    reviewed_by: string | null;
    reviewed_at: string | null;
    created_by: string | null;
    created_at: string;
    review_notes: string | null;
    channel: string;
  };
  inventory_stock_by_location: {
    group_id: string | null;
    material_id: string | null;
    location_id: string | null;
    quantity: number | null;
    value_cents: number | null;
    next_expiry: string | null;
    worst_condition: Enums["inventory_condition"] | null;
    conditions: Json | null;
    min_unit_cents: number | null;
    max_unit_cents: number | null;
    sale_quantity: number | null;
    min_sale_cents: number | null;
    max_sale_cents: number | null;
  };
  inventory_units: {
    id: string;
    group_id: string;
    material_id: string;
    location_id: string;
    tag: string | null;
    legacy_code: string | null;
    description: string | null;
    condition: Enums["inventory_condition"] | null;
    unit_value_cents: number | null;
    acquired_on: string | null;
    origin: Enums["inventory_origin"];
    supplier: string | null;
    invoice: string | null;
    notes: string | null;
    written_off_at: string | null;
    write_off_reason: Enums["inventory_write_off_reason"] | null;
    created_at: string;
    updated_at: string;
  };
  ledger_entries: {
    id: string;
    group_id: string;
    entry_date: string;
    document: string | null;
    total_cents: number;
    created_by: string;
    created_at: string;
    updated_at: string;
    payment_method_id: string;
    document_filed: boolean;
    name: string;
    account_id: string;
    outside_statement: boolean;
    notes: string | null;
    review_status: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
    review_note: string | null;
  };
  ledger_entry_rows: {
    entry_id: string | null;
    group_id: string | null;
    entry_date: string | null;
    created_at: string | null;
    name: string | null;
    account_id: string | null;
    account_name: string | null;
    account_ledger_code: unknown | null;
    payment_method_id: string | null;
    payment_method_name: string | null;
    document: string | null;
    document_filed: boolean | null;
    total_cents: number | null;
    split_count: number | null;
    category_ids: string[] | null;
    associate_ids: string[] | null;
    has_split_without_associate: boolean | null;
    external_ids: string[] | null;
    reconciled: boolean | null;
    outside_statement: boolean | null;
    search_text: string | null;
    review_status: string | null;
    bank_time: string | null;
    bank_seq: number | null;
  };
  membership_permissions: {
    group_id: string;
    user_id: string;
    permission: string;
  };
  memberships: {
    group_id: string;
    user_id: string;
    created_at: string;
    associate_id: string | null;
  };
  patrols: {
    id: string;
    group_id: string;
    section_id: string;
    name: string;
    active: boolean;
    created_at: string;
    updated_at: string;
  };
  payment_methods: {
    id: string;
    group_id: string;
    name: string;
    active: boolean;
    created_at: string;
    default_account_id: string | null;
  };
  permission_presets: {
    id: string;
    group_id: string;
    name: string;
    description: string;
    permissions: string[];
    created_at: string;
  };
  permissions: {
    code: string;
    position: number;
    requires: string[];
  };
  planning_indicators: {
    code: string;
    area: string;
    text: string;
    merged_into: string | null;
  };
  reconciliation_link_rows: {
    link_id: string | null;
    link_set_id: string | null;
    group_id: string | null;
    account_id: string | null;
    statement_line_id: string | null;
    line_date: string | null;
    line_description: string | null;
    line_kind: string | null;
    line_counterparty: string | null;
    line_amount_cents: number | null;
    line_external_id: string | null;
    line_trn_type: string | null;
    ledger_entry_id: string | null;
    entry_date: string | null;
    entry_name: string | null;
    entry_total_cents: number | null;
    amount_cents: number | null;
    created_at: string | null;
    line_time: string | null;
    line_seq: number | null;
    correction: Json | null;
  };
  reconciliation_links: {
    id: string;
    statement_line_id: string;
    ledger_entry_id: string;
    amount_cents: number;
    created_by: string | null;
    created_at: string;
    link_set_id: string;
    correction: Json | null;
  };
  reconciliation_rejections: {
    statement_line_id: string;
    ledger_entry_id: string;
    rejected_by: string | null;
    rejected_at: string;
  };
  registration_renewal_reviews: {
    id: string;
    group_id: string;
    associate_id: string;
    entry_id: string | null;
    validity_item_id: string;
    year_item_id: string;
    previous_validity: Json | null;
    previous_year: Json | null;
    next_validity: Json;
    next_year: Json;
    created_by: string | null;
    created_at: string;
    decision: string | null;
    reviewed_by: string | null;
    reviewed_at: string | null;
  };
  registration_settings: {
    group_id: string;
    amount_cents: number | null;
    expense_category_id: string | null;
    income_category_id: string | null;
    provisional_amount_cents: number | null;
  };
  relative_link_rows: {
    id: string | null;
    group_id: string | null;
    associate_id: string | null;
    relative_id: string | null;
    relative_name: string | null;
    relative_associate_id: string | null;
    kinship: Enums["relative_kinship"] | null;
    kinship_note: string | null;
    legal: boolean | null;
    financial: boolean | null;
    position: number | null;
    sibling_count: number | null;
  };
  relative_links: {
    id: string;
    group_id: string;
    associate_id: string;
    relative_id: string;
    kinship: Enums["relative_kinship"];
    kinship_note: string | null;
    legal: boolean;
    financial: boolean;
    position: number;
    created_at: string;
  };
  relatives: {
    id: string;
    group_id: string;
    name: string;
    associate_id: string | null;
    notes: string | null;
    created_at: string;
    updated_at: string;
  };
  revenue_invoice_eligible_categories: {
    id: string | null;
    group_id: string | null;
    code: string | null;
    name: string | null;
    active: boolean | null;
  };
  revenue_invoice_group_categories: {
    category_id: string;
    invoice_group_id: string;
  };
  revenue_invoice_group_totals: {
    group_id: string | null;
    invoice_group_id: string | null;
    category_id: string | null;
    reference_month: string | null;
    cash_cents: number | null;
    issued_cents: number | null;
    pending_cents: number | null;
  };
  revenue_invoice_groups: {
    id: string;
    group_id: string;
    name: string;
  };
  revenue_invoice_totals: {
    group_id: string | null;
    category_id: string | null;
    reference_month: string | null;
    cash_cents: number | null;
    issued_cents: number | null;
    pending_cents: number | null;
  };
  revenue_invoices: {
    id: string;
    group_id: string;
    category_id: string | null;
    reference_month: string;
    number: string;
    issued_on: string;
    amount_cents: number;
    created_by: string | null;
    created_at: string;
    invoice_group_id: string | null;
  };
  sections: {
    id: string;
    group_id: string;
    branch: Enums["scout_branch"];
    name: string;
    active: boolean;
    created_at: string;
    updated_at: string;
  };
  site_publication: {
    group_id: string;
    finance_until: string | null;
    associates_count: boolean;
    updated_at: string;
  };
  statement_imports: {
    id: string;
    group_id: string;
    account_id: string;
    profile_id: string | null;
    profile_settings: Json | null;
    file_name: string;
    imported_by: string | null;
    imported_at: string;
    period_from: string;
    period_to: string;
    line_count: number;
    duplicate_count: number;
    opening_balance_cents: number | null;
    closing_balance_cents: number | null;
  };
  statement_line_refs: {
    id: string | null;
    group_id: string | null;
    external_id: string | null;
    line_date: string | null;
    line_time: string | null;
    seq: number | null;
  };
  statement_lines: {
    id: string;
    group_id: string;
    account_id: string;
    import_id: string;
    line_date: string;
    description: string;
    kind: string | null;
    counterparty: string | null;
    external_id: string | null;
    amount_cents: number;
    balance_cents: number | null;
    fingerprint: string;
    status: Enums["statement_line_status"];
    ignored_reason: string | null;
    created_at: string;
    trn_type: string | null;
    check_number: string | null;
    reference: string | null;
    payee: string | null;
    line_time: string | null;
    seq: number;
  };
  task_alert_prefs: {
    group_id: string;
    user_id: string;
    scope: string;
    window_days: number;
  };
  task_area_members: {
    area_id: string;
    associate_id: string;
    group_id: string;
    position: number;
  };
  task_areas: {
    id: string;
    group_id: string;
    name: string;
    short: string;
    color: string | null;
    section_id: string | null;
    position: number;
    control_directorates: Enums["directorate"][];
    home_alert_modules: string[];
    members_from: string | null;
    member_order: string[];
  };
  task_checks: {
    id: string;
    task_id: string;
    group_id: string;
    period: string | null;
    section_id: string | null;
    value: string | null;
    done_on: string | null;
    note: string | null;
    updated_by: string | null;
    updated_at: string;
    associate_id: string | null;
    stage_id: string | null;
    review_status: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
    planned: boolean;
  };
  task_comment_notices: {
    comment_id: string;
    user_id: string;
    group_id: string;
    kind: string;
    created_at: string;
    read_at: string | null;
  };
  task_comments: {
    id: string;
    group_id: string;
    task_id: string | null;
    event_id: string | null;
    parent_id: string | null;
    author_id: string | null;
    author_associate_id: string | null;
    body: string | null;
    created_at: string;
    edited_at: string | null;
  };
  task_display_settings: {
    group_id: string;
    group_row_color: string;
  };
  task_event_alternatives: {
    id: string;
    event_id: string;
    group_id: string;
    starts_on: string;
    ends_on: string | null;
  };
  task_event_parts: {
    id: string;
    event_id: string;
    group_id: string;
    mode: string;
    starts_on: string;
    ends_on: string | null;
    location: string;
    position: number;
  };
  task_event_rows: {
    id: string | null;
    group_id: string | null;
    plan_id: string | null;
    plan_year: number | null;
    organizer_id: string | null;
    organizer_name: string | null;
    organizer_short: string | null;
    external: boolean | null;
    organizer_position: number | null;
    title: string | null;
    short: string | null;
    starts_on: string | null;
    ends_on: string | null;
    time_text: string | null;
    location: string | null;
    theme: string | null;
    super_saturday: boolean | null;
    registration_until: string | null;
    link: string | null;
    notes: string | null;
    created_by: string | null;
    section_ids: string[] | null;
    pending_fields: string[] | null;
    alternatives: Json | null;
    parts: Json | null;
    review_status: string | null;
    outcome: string | null;
    color: string | null;
    holiday: boolean | null;
    plan_status: string | null;
    comments: number | null;
  };
  task_event_sections: {
    event_id: string;
    section_id: string;
    group_id: string;
  };
  task_events: {
    id: string;
    group_id: string;
    plan_id: string;
    organizer_id: string;
    title: string;
    short: string | null;
    starts_on: string;
    ends_on: string | null;
    time_text: string | null;
    location: string | null;
    theme: string | null;
    registration_until: string | null;
    link: string | null;
    notes: string | null;
    created_by: string | null;
    created_at: string;
    updated_at: string;
    pending_fields: string[];
    review_status: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
    outcome: string | null;
    outcome_by: string | null;
    outcome_at: string | null;
    import_code: string | null;
    color: string | null;
    holiday: boolean;
    continues_id: string | null;
  };
  task_organizers: {
    id: string;
    group_id: string;
    name: string;
    short: string | null;
    external: boolean;
    position: number;
    commemorative: boolean;
    courses: boolean;
  };
  task_origins: {
    id: string;
    task_id: string;
    group_id: string;
    indicator_code: string | null;
    position: number;
    label: string | null;
  };
  task_people: {
    task_id: string;
    associate_id: string;
    group_id: string;
    position: number;
  };
  task_plan_months: {
    plan_id: string;
    month: string;
    group_id: string;
    service_section_id: string | null;
    notes: string | null;
    super_saturday: string | null;
  };
  task_plan_saturdays: {
    plan_id: string;
    saturday: string;
    group_id: string;
    place: string;
  };
  task_plans: {
    id: string;
    group_id: string;
    year: number;
    title: string;
    starts_on: string;
    status: string;
    notes: string | null;
    created_at: string;
    updated_at: string;
  };
  task_responsible_aliases: {
    group_id: string;
    source_key: string;
    source: string;
    refs: Json;
    pending: boolean;
    updated_at: string;
  };
  task_responsibles: {
    id: string;
    task_id: string;
    group_id: string;
    associate_id: string | null;
    area_id: string | null;
    position: number;
    service: boolean;
  };
  task_rows: {
    id: string | null;
    group_id: string | null;
    plan_id: string | null;
    plan_year: number | null;
    kind: Enums["task_kind"] | null;
    cadence: Enums["task_cadence"] | null;
    title: string | null;
    short: string | null;
    event_id: string | null;
    event_title: string | null;
    event_short: string | null;
    event_starts_on: string | null;
    event_ends_on: string | null;
    event_registration_until: string | null;
    event_organizer_id: string | null;
    starts_on: string | null;
    due_on: string | null;
    date_text: string | null;
    months: number[] | null;
    remind_days: number | null;
    notes: string | null;
    position: number | null;
    created_by: string | null;
    created_at: string | null;
    updated_at: string | null;
    responsibles: Json | null;
    unit: string | null;
    group_line: boolean | null;
    due_kind: string | null;
    stages: Json | null;
    people: Json | null;
    origins: Json | null;
    section_ids: string[] | null;
    mine: boolean | null;
    search_text: string | null;
    pending_fields: string[] | null;
    event_pending_fields: string[] | null;
    event_alternatives: Json | null;
    event_parts: Json | null;
    review_status: string | null;
    event_theme: string | null;
    event_date_label: string | null;
    event_color: string | null;
    color: string | null;
    plan_status: string | null;
    outcome: string | null;
    outcome_note: string | null;
    outcome_on: string | null;
    event_outcome: string | null;
    comments: number | null;
  };
  task_sections: {
    task_id: string;
    section_id: string;
    group_id: string;
  };
  task_space_bookings: {
    id: string;
    group_id: string;
    space_id: string | null;
    booked_on: string;
    starts_at: string | null;
    ends_at: string | null;
    event_id: string | null;
    section_id: string | null;
    area_id: string | null;
    status: string;
    notes: string | null;
    created_by: string | null;
    created_at: string;
  };
  task_spaces: {
    id: string;
    group_id: string;
    name: string;
    needs_request: boolean;
    position: number;
    request_url: string | null;
  };
  task_stages: {
    id: string;
    task_id: string;
    group_id: string;
    position: number;
    label: string;
    starts_on: string;
    ends_on: string;
  };
  tasks: {
    id: string;
    group_id: string;
    plan_id: string;
    kind: Enums["task_kind"];
    cadence: Enums["task_cadence"];
    title: string;
    short: string | null;
    event_id: string | null;
    starts_on: string | null;
    due_on: string | null;
    date_text: string | null;
    months: number[];
    remind_days: number | null;
    notes: string | null;
    position: number;
    created_by: string | null;
    created_at: string;
    updated_at: string;
    unit: string;
    group_line: boolean;
    due_kind: string;
    pending_fields: string[];
    review_status: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
    import_code: string | null;
    event_date_label: string | null;
    color: string | null;
    outcome: string | null;
    outcome_note: string | null;
    outcome_on: string | null;
    continues_id: string | null;
  };
  training_courses: {
    event_id: string;
    group_id: string;
    price_cents: number | null;
    updated_by: string | null;
    updated_at: string;
  };
  training_lines: {
    associate_id: string;
    group_id: string;
    line: string;
    branch: Enums["scout_branch"] | null;
    completed: number;
    course: number;
    position: number;
  };
  training_need_events: {
    need_id: string;
    event_id: string;
    associate_id: string;
    group_id: string;
    position: number;
    reviewed: boolean;
  };
  training_needs: {
    id: string;
    associate_id: string;
    group_id: string;
    line: string | null;
    branch: Enums["scout_branch"] | null;
    level: number | null;
    title: string | null;
    done: boolean;
    done_on: string | null;
    position: number;
    month: string | null;
  };
  training_participations: {
    event_id: string;
    associate_id: string;
    group_id: string;
    status: string;
    reason: string | null;
    funded: boolean;
    updated_by: string | null;
    updated_at: string;
  };
  training_profiles: {
    associate_id: string;
    group_id: string;
    advisor_id: string | null;
    notes: string | null;
    updated_by: string | null;
    updated_at: string;
  };
  volunteer_admissions: {
    id: string;
    group_id: string;
    associate_id: string | null;
    candidate_name: string | null;
    origin: string;
    intended_kind: Enums["associate_function_kind"] | null;
    intended_title: string | null;
    interview_on: string;
    enrolled_on: string | null;
    checks: Json;
    medical_due_on: string | null;
    board_approved_on: string | null;
    function_id: string | null;
    supervisor_id: string | null;
    trial_start: string | null;
    trial_end: string | null;
    note: string | null;
    started_at: string;
    started_by: string | null;
    finished_at: string | null;
    finished_by: string | null;
    outcome: string | null;
  };
};

/** Funções SQL chamáveis por `rpc()`: argumentos (os com padrão são opcionais) e retorno como o `rpc` entrega. */
export type Functions = {
  account_balance_before: { Args: { p_account_id: string; p_date: string }; Returns: Json };
  account_snapshot: { Args: { p_account_id: string }; Returns: Json };
  add_associate_movement: {
    Args: { p_associate_id: string; p_date: string; p_kind: Enums["associate_movement_kind"]; p_reason: string };
    Returns: string;
  };
  add_entry_attachment: {
    Args: {
      p_entry_id: string;
      p_storage_path: string;
      p_file_name: string;
      p_content_type: string;
      p_size_bytes: number;
      p_kind?: string;
      p_split_id?: string;
    };
    Returns: string;
  };
  admin_add_member: { Args: { p_group_id: string; p_email: string; p_permissions: string[] }; Returns: string };
  admin_bootstrap_group: { Args: { p_admin_email: string; p_group_name: string }; Returns: string };
  admin_delete_permission_preset: { Args: { p_group_id: string; p_preset_id: string }; Returns: undefined };
  admin_end_sessions: { Args: { p_group_id: string; p_user_id: string }; Returns: number };
  admin_link_member_associate: {
    Args: { p_group_id: string; p_user_id: string; p_associate_id: string };
    Returns: undefined;
  };
  admin_remove_member: { Args: { p_group_id: string; p_user_id: string }; Returns: undefined };
  admin_save_permission_preset: {
    Args: { p_group_id: string; p_preset_id: string; p_name: string; p_description: string; p_permissions: string[] };
    Returns: string;
  };
  admin_set_permissions: {
    Args: { p_group_id: string; p_user_id: string; p_grant: string[]; p_revoke: string[] };
    Returns: boolean;
  };
  append_entry_note: { Args: { p_existing: string; p_line: string; p_max: number }; Returns: string };
  apply_statement_data: { Args: { p_entry_id: string; p_changes: Json; p_reason: string }; Returns: Json };
  associate_audience_of: { Args: { p_associate_id: string }; Returns: Enums["control_audience"] };
  associate_function_snapshot: { Args: { p_function_id: string }; Returns: Json };
  associate_provisional_due_on: { Args: { p_associate_id: string }; Returns: string };
  associate_quarantined: { Args: { p_associate_id: string }; Returns: boolean };
  associate_snapshot: { Args: { p_associate_id: string }; Returns: Json };
  associate_undo_review: { Args: { p_id: string; p_reason: string }; Returns: undefined };
  associates_add_function: {
    Args: {
      p_associate_id: string;
      p_kind: Enums["associate_function_kind"];
      p_title: string;
      p_started_on: string;
      p_section_id?: string;
      p_elected?: boolean;
    };
    Returns: string;
  };
  associates_bulk_edit: {
    Args: {
      p_group_id: string;
      p_ids: string[];
      p_operation: string;
      p_section_id?: string;
      p_patrol_id?: string;
      p_date?: string;
      p_reason?: string;
    };
    Returns: number;
  };
  associates_cancel_deletion: { Args: { p_associate_id: string }; Returns: undefined };
  associates_check_details: {
    Args: { p_name: string; p_birth_date: string; p_promise_date: string; p_joined_on: string; p_notes: string };
    Returns: string;
  };
  associates_check_function_section: {
    Args: { p_group_id: string; p_kind: Enums["associate_function_kind"]; p_section_id: string; p_current: string };
    Returns: undefined;
  };
  associates_check_placement: {
    Args: { p_group_id: string; p_branch: Enums["scout_branch"]; p_section_id: string; p_patrol_id: string };
    Returns: undefined;
  };
  associates_correct_entry: { Args: { p_associate_id: string; p_date: string }; Returns: undefined };
  associates_create: {
    Args: {
      p_group_id: string;
      p_name: string;
      p_branch: Enums["scout_branch"];
      p_section_id: string;
      p_patrol_id: string;
      p_birth_date: string;
      p_promise_date: string;
      p_joined_on: string;
      p_notes: string;
    };
    Returns: string;
  };
  associates_create_quick: {
    Args: {
      p_group_id: string;
      p_name: string;
      p_branch: Enums["scout_branch"];
      p_section_id: string;
      p_patrol_id: string;
      p_birth_date: string;
      p_promise_date: string;
      p_joined_on: string;
      p_notes: string;
    };
    Returns: string;
  };
  associates_delete_function: { Args: { p_function_id: string }; Returns: undefined };
  associates_deletion_days: { Args: Record<string, never>; Returns: number };
  associates_end_function: { Args: { p_function_id: string; p_ended_on: string }; Returns: undefined };
  associates_function_taken: {
    Args: {
      p_associate_id: string;
      p_kind: Enums["associate_function_kind"];
      p_section_id: string;
      p_title: string;
      p_except: string;
    };
    Returns: boolean;
  };
  associates_leave: { Args: { p_associate_id: string; p_date: string; p_reason: string }; Returns: undefined };
  associates_move: {
    Args: {
      p_associate_id: string;
      p_date: string;
      p_branch: Enums["scout_branch"];
      p_section_id: string;
      p_patrol_id: string;
    };
    Returns: string;
  };
  associates_my_control_directorates: { Args: { p_group_id: string }; Returns: Enums["directorate"][] };
  associates_next_branch: { Args: { p_branch: Enums["scout_branch"] }; Returns: Enums["scout_branch"] };
  associates_publication_counts: { Args: { p_group_id: string }; Returns: { youth: number; adults: number }[] };
  associates_publication_set: { Args: { p_group_id: string; p_enabled: boolean }; Returns: undefined };
  associates_purge_due: { Args: Record<string, never>; Returns: number };
  associates_quarantine: {
    Args: { p_group_id: string };
    Returns: {
      id: string;
      name: string;
      branch: Enums["scout_branch"];
      active: boolean;
      deletion_due_on: string;
      deletion_requested_at: string;
      requested_by: string;
      deletion_reason: string;
    }[];
  };
  associates_quarantined_names: { Args: { p_group_id: string }; Returns: string[] };
  associates_rejoin: { Args: { p_associate_id: string; p_date: string; p_reason: string }; Returns: undefined };
  associates_request_deletion: { Args: { p_associate_id: string; p_reason: string }; Returns: string };
  associates_review: { Args: { p_group_id: string; p_associate_ids: string[] }; Returns: number };
  associates_section_alert_rows: {
    Args: { p_group_id: string };
    Returns: {
      id: string;
      name: string;
      active: boolean;
      branch: Enums["scout_branch"];
      birth_date: string;
      promise_date: string;
      transition_started_on: string;
    }[];
  };
  associates_section_star_rows: {
    Args: { p_group_id: string };
    Returns: { associate_id: string; periods: Json; stars: Json; exclusions: Json }[];
  };
  associates_seed_control_items: { Args: { p_group_id: string }; Returns: number };
  associates_set_transition: { Args: { p_associate_id: string; p_date: string }; Returns: undefined };
  associates_update: {
    Args: {
      p_associate_id: string;
      p_name: string;
      p_birth_date: string;
      p_promise_date: string;
      p_joined_on: string;
      p_notes: string;
      p_registration: Enums["associate_registration"];
      p_nickname: string;
      p_branch?: Enums["scout_branch"];
      p_section_id?: string;
      p_patrol_id?: string;
    };
    Returns: undefined;
  };
  associates_update_function: {
    Args: {
      p_function_id: string;
      p_kind: Enums["associate_function_kind"];
      p_section_id: string;
      p_title: string;
      p_started_on: string;
      p_ended_on: string;
      p_elected?: boolean;
    };
    Returns: undefined;
  };
  associates_writes_for_review: { Args: { p_group_id: string }; Returns: boolean };
  attachment_path_entry: { Args: { p_name: string }; Returns: { group_id: string; entry_id: string } | null };
  attendance_absence_ack: {
    Args: { p_group_id: string; p_associate_id: string; p_through_day: string };
    Returns: undefined;
  };
  attendance_adult_areas: {
    Args: { p_group_id: string };
    Returns: {
      area_id: string;
      name: string;
      short: string;
      position: number;
      color: string;
      associate_id: string;
      members_from: string;
      section_id: string;
      member_position: number;
      member_order: string[];
    }[];
  };
  attendance_adult_note: {
    Args: { p_group_id: string; p_session_id: string; p_associate_id: string; p_mark: string; p_note: string };
    Returns: undefined;
  };
  attendance_adult_set: { Args: { p_group_id: string; p_cells: Json; p_mark: string }; Returns: number };
  attendance_forecast_data: { Args: { p_group_id: string; p_year: number }; Returns: Json };
  attendance_forecast_export: { Args: { p_group_id: string }; Returns: Json };
  attendance_forecast_pending: { Args: { p_group_id: string }; Returns: number };
  attendance_forecast_set: {
    Args: {
      p_group_id: string;
      p_session_id: string;
      p_associate_id: string;
      p_date_revision: number;
      p_mark: string;
      p_note: string;
    };
    Returns: undefined;
  };
  attendance_period_set: {
    Args: { p_group_id: string; p_year: number; p_starts_on: string; p_ends_on: string };
    Returns: undefined;
  };
  attendance_provisional_sessions: {
    Args: { p_group_id: string; p_year: number };
    Returns: { id: string; label: string; event_id: string; provisional_day: string }[];
  };
  attendance_review_set: {
    Args: { p_group_id: string; p_youth: Json; p_adult: Json; p_status: string };
    Returns: number;
  };
  attendance_section_data: { Args: { p_group_id: string; p_year: number }; Returns: Json };
  attendance_section_off_set: { Args: { p_section_id: string; p_day: string; p_off: boolean }; Returns: undefined };
  attendance_session_delete: { Args: { p_id: string }; Returns: undefined };
  attendance_session_events: {
    Args: { p_group_id: string; p_year: number };
    Returns: { id: string; title: string; day: string; session_id: string }[];
  };
  attendance_session_link: { Args: { p_group_id: string; p_event_id: string; p_session_id: string }; Returns: string };
  attendance_session_move: {
    Args: { p_group_id: string; p_id: string; p_target: string; p_place: string };
    Returns: undefined;
  };
  attendance_session_save: {
    Args: { p_group_id: string; p_id: string; p_day: string; p_label: string };
    Returns: string;
  };
  attendance_settings_set: { Args: { p_group_id: string; p_adult_highlight_pct: number }; Returns: undefined };
  attendance_youth_set: { Args: { p_group_id: string; p_cells: Json; p_mark: string }; Returns: number };
  audit_actor_label: { Args: { p_group_id: string; p_user_id: string }; Returns: string };
  audit_actors: {
    Args: { p_group_id: string; p_module: string };
    Returns: { actor_id: string; actor_label: string }[];
  };
  audit_details: {
    Args: { p_details: Json; p_visibility: string; p_action: string; p_permissions: string[] };
    Returns: Json;
  };
  audit_log: {
    Args: {
      p_group_id: string;
      p_module: string;
      p_entity_type?: string;
      p_entity_id?: string;
      p_actor?: string;
      p_from?: string;
      p_to?: string;
      p_before?: number;
      p_limit?: number;
    };
    Returns: {
      id: number;
      created_at: string;
      action: string;
      entity_type: string;
      entity_id: string;
      actor_id: string;
      actor_label: string;
      entity_label: string;
      entity_live: boolean;
      item_label: string;
      details: Json;
    }[];
  };
  audit_module: { Args: { p_action: string }; Returns: string };
  audit_permissions: { Args: { p_group_id: string }; Returns: string[] };
  audit_visibility: {
    Args: {
      p_permissions: string[];
      p_associates: string[];
      p_action: string;
      p_entity_type: string;
      p_entity_id: string;
    };
    Returns: string;
  };
  brl: { Args: { p_cents: number }; Returns: string };
  bulk_audit_entries: { Args: { p_group_id: string; p_before: Json }; Returns: number };
  bulk_ids: { Args: { p_ids: string[]; p_what: string }; Returns: string[] };
  bulk_lock_entries: { Args: { p_group_id: string; p_entry_ids: string[] }; Returns: undefined };
  bulk_snapshots: { Args: { p_entry_ids: string[] }; Returns: Json };
  can_create_debts: { Args: { p_group_id: string }; Returns: boolean };
  can_delete_attachment_object: { Args: { p_name: string }; Returns: boolean };
  can_import_associates: { Args: { p_group_id: string }; Returns: boolean };
  can_import_finance: { Args: { p_group_id: string }; Returns: boolean };
  can_import_inventory: { Args: { p_group_id: string }; Returns: boolean };
  can_import_tasks: { Args: { p_group_id: string }; Returns: boolean };
  can_open_finance: { Args: { p_group_id: string }; Returns: boolean };
  can_read_associates: { Args: { p_group_id: string }; Returns: boolean };
  can_read_attachment_object: { Args: { p_name: string }; Returns: boolean };
  can_read_audit: { Args: { p_group_id: string; p_module: string }; Returns: boolean };
  can_read_finance: { Args: { p_group_id: string }; Returns: boolean };
  can_read_inventory: { Args: { p_group_id: string }; Returns: boolean };
  can_read_tasks: { Args: { p_group_id: string }; Returns: boolean };
  can_see_statement_documents: { Args: { p_group_id: string }; Returns: boolean };
  can_write_attachment_object: { Args: { p_name: string }; Returns: boolean };
  category_code_key: { Args: { p_code: string }; Returns: number[] };
  category_sells_items: { Args: { p_category_id: string }; Returns: boolean };
  category_snapshot: { Args: { p_category_id: string }; Returns: Json };
  category_subtree: { Args: { p_category_id: string }; Returns: { id: string; depth: number }[] };
  check_category_kind_fits: { Args: { p_ids: string[]; p_kind: Enums["category_kind"] }; Returns: undefined };
  check_category_parent: {
    Args: { p_group_id: string; p_parent_id: string; p_height: number };
    Returns: Tables["categories"];
  };
  checked_permissions: { Args: { p_codes: string[] }; Returns: string[] };
  client_submission_allowed: { Args: { p_group_id: string; p_kind: string }; Returns: boolean };
  client_submission_record: {
    Args: { p_group_id: string; p_client_key: string; p_kind: string; p_result_id: string };
    Returns: undefined;
  };
  client_submission_result: { Args: { p_group_id: string; p_client_key: string; p_kind: string }; Returns: string };
  cnpj_valid: { Args: { p: string }; Returns: boolean };
  confirm_fee_suggestions: { Args: { p_items: Json }; Returns: number };
  control_item_applies: { Args: { p_item_id: string; p_audience: Enums["control_audience"] }; Returns: boolean };
  control_item_check: {
    Args: {
      p_group_id: string;
      p_item_id: string;
      p_name: string;
      p_kind: Enums["control_item_kind"];
      p_directorate: Enums["directorate"];
      p_audiences: Json;
      p_validity_months: number;
    };
    Returns: string;
  };
  control_item_check_removal: { Args: { p_hint: string; p_url: string }; Returns: undefined };
  control_item_create: {
    Args: {
      p_group_id: string;
      p_name: string;
      p_kind: Enums["control_item_kind"];
      p_directorate: Enums["directorate"];
      p_audiences: Json;
      p_validity_months: number;
      p_remove_on_leave: boolean;
      p_value_kind?: Enums["control_value_kind"];
      p_allow_no?: boolean;
      p_removal_hint?: string;
      p_removal_url?: string;
    };
    Returns: string;
  };
  control_item_delete: { Args: { p_item_id: string }; Returns: number };
  control_item_place: {
    Args: { p_item_id: string; p_position: number; p_directorate?: Enums["directorate"] };
    Returns: undefined;
  };
  control_item_save_audiences: {
    Args: { p_item_id: string; p_group_id: string; p_audiences: Json };
    Returns: undefined;
  };
  control_item_snapshot: { Args: { p_item_id: string }; Returns: Json };
  control_item_update: {
    Args: {
      p_item_id: string;
      p_name: string;
      p_kind: Enums["control_item_kind"];
      p_directorate: Enums["directorate"];
      p_audiences: Json;
      p_validity_months: number;
      p_remove_on_leave: boolean;
      p_active: boolean;
      p_value_kind?: Enums["control_value_kind"];
      p_allow_no?: boolean;
      p_removal_hint?: string;
      p_removal_url?: string;
    };
    Returns: undefined;
  };
  control_items_renumber: { Args: { p_group_id: string; p_directorate: Enums["directorate"] }; Returns: undefined };
  control_items_seed: { Args: { p_group_id: string }; Returns: number };
  control_status_check: {
    Args: {
      p_group_id: string;
      p_item_id: string;
      p_audience: Enums["control_audience"];
      p_who: string;
      p_status: Enums["control_status"];
      p_status_date: string;
      p_valid_until: string;
      p_note: string;
      p_value_year: number;
    };
    Returns: { o_status: Enums["control_status"]; o_valid_until: string } | null;
  };
  control_status_clear: { Args: { p_associate_id: string; p_item_id: string }; Returns: undefined };
  control_status_clear_relative: { Args: { p_relative_id: string; p_item_id: string }; Returns: undefined };
  control_status_set: {
    Args: {
      p_associate_id: string;
      p_item_id: string;
      p_status: Enums["control_status"];
      p_status_date: string;
      p_valid_until: string;
      p_note: string;
      p_value_year?: number;
    };
    Returns: undefined;
  };
  control_status_set_relative: {
    Args: {
      p_relative_id: string;
      p_item_id: string;
      p_status: Enums["control_status"];
      p_status_date: string;
      p_valid_until: string;
      p_note: string;
      p_value_year?: number;
    };
    Returns: undefined;
  };
  control_status_snapshot: { Args: { p_associate_id: string; p_item_id: string }; Returns: Json };
  control_status_snapshot_relative: { Args: { p_relative_id: string; p_item_id: string }; Returns: Json };
  control_status_standardize: {
    Args: {
      p_item_id: string;
      p_people: Json;
      p_status: Enums["control_status"];
      p_status_date: string;
      p_valid_until: string;
      p_value_year: number;
    };
    Returns: number;
  };
  control_statuses_drop_audience: {
    Args: { p_item_id: string; p_audience: Enums["control_audience"] };
    Returns: number;
  };
  control_statuses_init: {
    Args: { p_group_id: string; p_associate_id: string; p_relative_id: string; p_audience: Enums["control_audience"] };
    Returns: number;
  };
  control_statuses_init_audience: {
    Args: { p_item_id: string; p_audience: Enums["control_audience"] };
    Returns: number;
  };
  cpf_valid: { Args: { p: string }; Returns: boolean };
  create_account: {
    Args: {
      p_group_id: string;
      p_name: string;
      p_kind: Enums["account_kind"];
      p_bank: string;
      p_branch: string;
      p_number: string;
      p_opening_balance_cents: number;
      p_opening_date: string;
      p_ledger_code: string;
    };
    Returns: string;
  };
  create_category: {
    Args: { p_group_id: string; p_parent_id: string; p_name: string; p_ledger_code: string };
    Returns: string;
  };
  create_debt_lines: { Args: { p_group_id: string; p_debt_date: string; p_lines: Json }; Returns: string[] };
  create_entries_from_statement_lines: { Args: { p_items: Json }; Returns: number };
  create_entry_from_statement_line: {
    Args: {
      p_statement_line_id: string;
      p_entry_date: string;
      p_name: string;
      p_payment_method_id: string;
      p_document: string;
      p_document_filed: boolean;
      p_total_cents: number;
      p_splits: Json;
      p_notes?: string;
    };
    Returns: string;
  };
  create_ledger_entry: {
    Args: {
      p_group_id: string;
      p_entry_date: string;
      p_name: string;
      p_payment_method_id: string;
      p_document: string;
      p_document_filed: boolean;
      p_total_cents: number;
      p_splits: Json;
      p_account_id?: string;
      p_notes?: string;
    };
    Returns: string;
  };
  create_patrol: { Args: { p_section_id: string; p_name: string }; Returns: string };
  create_payment_method: { Args: { p_group_id: string; p_name: string }; Returns: string };
  create_quick_ledger_entry: {
    Args: {
      p_group_id: string;
      p_entry_date: string;
      p_name: string;
      p_payment_method_id: string;
      p_total_cents: number;
      p_category_id: string;
      p_description?: string;
      p_notes?: string;
    };
    Returns: string;
  };
  create_section: { Args: { p_group_id: string; p_branch: Enums["scout_branch"]; p_name: string }; Returns: string };
  data_export_record: { Args: { p_group_id: string; p_files: string[]; p_period?: string }; Returns: undefined };
  debt_money: { Args: { p_cents: number }; Returns: string };
  debt_paid_cents: { Args: { p_debt_id: string }; Returns: number };
  debt_rows: {
    Args: { p_group_id: string };
    Returns: {
      id: string;
      debt_date: string;
      amount_cents: number;
      paid_cents: number;
      description: string;
      agreement: string;
      associate_id: string;
      associate_name: string;
      debtor_number: number;
      payments: Json;
      category_id: string;
      category_label: string;
      origin: Enums["debt_origin"];
      origin_entry_id: string;
      fee_year: number;
      fee_month: number;
      updated_at: string;
    }[];
  };
  debt_settle_fee: { Args: { p_debt_id: string }; Returns: undefined };
  debt_snapshot: { Args: { p_id: string }; Returns: Json };
  delete_account: { Args: { p_account_id: string }; Returns: undefined };
  delete_associate_movement: { Args: { p_movement_id: string }; Returns: undefined };
  delete_debt: { Args: { p_id: string }; Returns: undefined };
  delete_entry_attachment: { Args: { p_attachment_id: string }; Returns: string };
  delete_failed_notes: { Args: { p_group_id: string; p_items: Json }; Returns: number };
  delete_import_profile: { Args: { p_profile_id: string }; Returns: Json };
  delete_ledger_entries: { Args: { p_group_id: string; p_entry_ids: string[] }; Returns: Json };
  delete_ledger_entry: { Args: { p_entry_id: string }; Returns: undefined };
  delete_payment_method: { Args: { p_payment_method_id: string }; Returns: undefined };
  delete_statement_import: { Args: { p_import_id: string }; Returns: Json };
  dissolve_reconciliation_sets: {
    Args: { p_set_ids: string[]; p_reason: string; p_restore?: boolean };
    Returns: number;
  };
  donation_receipt_cancel: { Args: { p_receipt_id: string; p_reason: string }; Returns: undefined };
  donation_receipt_issue: {
    Args: {
      p_entry_id: string;
      p_donor_name: string;
      p_donor_document: string;
      p_amount_cents: number;
      p_received_on: string;
      p_payment_kind: string;
      p_payment_other?: string;
    };
    Returns: string;
  };
  donation_signature_set: {
    Args: { p_group_id: string; p_president_name: string; p_president_cpf: string; p_png?: Uint8Array };
    Returns: string;
  };
  donation_waiver_remove: { Args: { p_entry_id: string }; Returns: undefined };
  donation_waiver_set: { Args: { p_entry_id: string; p_donor_name: string; p_donor_cnpj: string }; Returns: undefined };
  enrollment_actor_label: { Args: { p_group_id: string; p_user_id: string }; Returns: string };
  enrollment_apply_fields: { Args: { p_id: string; p_fields: Json }; Returns: undefined };
  enrollment_check: { Args: { p_id: string; p_key: string; p_done: boolean; p_note?: string }; Returns: undefined };
  enrollment_check_key: { Args: { p_key: string }; Returns: undefined };
  enrollment_finish: { Args: { p_id: string; p_outcome: string }; Returns: undefined };
  enrollment_make_definitive: { Args: { p_id: string }; Returns: undefined };
  enrollment_registration_payment: {
    Args: {
      p_id: string;
      p_entry_date: string;
      p_payment_method_id: string;
      p_paid_cents: number;
      p_owed_cents: number;
    };
    Returns: string;
  };
  enrollment_set: { Args: { p_id: string; p_fields: Json }; Returns: undefined };
  enrollment_snapshot: { Args: { p_id: string }; Returns: Json };
  enrollment_start: {
    Args: {
      p_associate_id: string;
      p_flow: string;
      p_modality: string;
      p_origin: string;
      p_checks: string[];
      p_fields: Json;
    };
    Returns: string;
  };
  entry_bank_moment: { Args: { p_entry_id: string }; Returns: { bank_time: string; bank_seq: number }[] };
  entry_debt_lines: {
    Args: { p_entry_id: string };
    Returns: {
      id: string;
      category_id: string;
      description: string;
      associate_id: string;
      amount_cents: number;
      paid_cents: number;
    }[];
  };
  entry_external_ids: { Args: { p_entry_id: string }; Returns: string[] };
  entry_splits_in_order: { Args: { p_entry_id: string }; Returns: { id: string; place: number }[] };
  entry_statement_lines: {
    Args: { p_entry_id: string };
    Returns: {
      statement_line_id: string;
      line_date: string;
      line_time: string;
      line_description: string;
      line_kind: string;
      line_counterparty: string;
      line_amount_cents: number;
      line_external_id: string;
      line_trn_type: string;
    }[];
  };
  entry_touches_debts: { Args: { p_entry_id: string; p_splits: Json }; Returns: boolean };
  err: { Args: { p_key: string; p_args?: Json }; Returns: string };
  fallback_account: { Args: { p_group_id: string }; Returns: string };
  fee_category_ids: { Args: { p_group_id: string }; Returns: string[] };
  fee_month_cents: { Args: { p_associate_id: string; p_year: number }; Returns: number };
  fee_record_snapshot: { Args: { p_record_id: string }; Returns: Json };
  fee_sibling_rank: { Args: { p_associate_id: string; p_year: number }; Returns: number };
  fee_year_data: { Args: { p_group_id: string; p_year: number }; Returns: Json };
  finance_entry_range: { Args: { p_group_id: string }; Returns: { first_date: string; last_date: string }[] };
  finance_publication_set: { Args: { p_group_id: string; p_until: string }; Returns: undefined };
  finance_sale_lots: {
    Args: { p_group_id: string };
    Returns: {
      id: string;
      material_id: string;
      material_name: string;
      variant: string;
      location_path: string;
      condition: Enums["inventory_condition"];
      expires_on: string;
      for_sale: boolean;
      sale_price_cents: number;
      quantity: number;
    }[];
  };
  finance_usage: { Args: { p_group_id: string }; Returns: { kind: string; id: string; uses: number }[] };
  flag_ledger_entries_for_review: {
    Args: { p_group_id: string; p_entry_ids: string[]; p_reason: string };
    Returns: number;
  };
  group_indicator_delete: { Args: { p_group_id: string; p_code: string }; Returns: undefined };
  group_indicator_save: {
    Args: { p_group_id: string; p_code: string; p_area: string; p_text: string; p_priority: number; p_edition: string };
    Returns: string;
  };
  group_indicator_set_active: { Args: { p_group_id: string; p_code: string; p_active: boolean }; Returns: undefined };
  group_indicators_seed: { Args: { p_group_id: string }; Returns: undefined };
  group_plan_content: { Args: { p_plan_id: string }; Returns: Json };
  group_plan_create: {
    Args: { p_group_id: string; p_start_year: number; p_copy_from?: string; p_codes?: string[] };
    Returns: string;
  };
  group_plan_delete: { Args: { p_plan_id: string }; Returns: undefined };
  group_plan_diagnosis_save: {
    Args: { p_plan_id: string; p_code: string; p_answer: string; p_situation: string; p_refresh?: boolean };
    Returns: undefined;
  };
  group_plan_for_edit: { Args: { p_plan_id: string }; Returns: Tables["task_plans"] };
  group_plan_goal_delete: { Args: { p_id: string }; Returns: undefined };
  group_plan_goal_save: {
    Args: {
      p_plan_id: string;
      p_id: string;
      p_statement: string;
      p_codes: string[];
      p_area_id: string;
      p_verification?: string;
    };
    Returns: string;
  };
  group_plan_indicator_set: { Args: { p_plan_id: string; p_code: string; p_selected: boolean }; Returns: undefined };
  group_plan_indicators_replace: { Args: { p_plan_id: string; p_codes: string[] }; Returns: undefined };
  group_plan_set_status: { Args: { p_plan_id: string; p_status: string }; Returns: undefined };
  group_plan_snapshot: { Args: { p_plan_id: string }; Returns: Json };
  group_plan_version_add: { Args: { p_plan_id: string; p_label: string; p_user: string }; Returns: undefined };
  group_plan_version_save: { Args: { p_plan_id: string; p_label: string }; Returns: undefined };
  group_users: {
    Args: { p_group_id: string };
    Returns: { user_id: string; email: string; last_sign_in_at: string; associate_id: string; permissions: string[] }[];
  };
  has_permission: { Args: { p_group_id: string; p_permission: string }; Returns: boolean };
  ignore_statement_line: { Args: { p_id: string; p_reason: string }; Returns: undefined };
  ignore_statement_lines: { Args: { p_ids: string[]; p_reason: string }; Returns: number };
  import_accounts: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_attendance_adult: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_attendance_config: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_attendance_forecast: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_attendance_youth: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_batch: { Args: { p_group_id: string; p_files: Json }; Returns: Json };
  import_categories: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_category_id: { Args: { p_group_id: string; p_row: Json; p_key?: string }; Returns: string };
  import_cited_associate: { Args: { p_group_id: string; p_row: Json }; Returns: string };
  import_control_items: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_control_relative: { Args: { p_group_id: string; p_row: Json }; Returns: string };
  import_controls: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_date: { Args: { p_row: Json; p_key: string }; Returns: string };
  import_debts: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_defer_inactive: { Args: { p_table: string; p_id: string }; Returns: undefined };
  import_fee_config: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_fee_people: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_fee_records: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_find_associate: {
    Args: { p_group_id: string; p_id: string; p_name: string; p_birth: string };
    Returns: string;
  };
  import_finish_inactive: { Args: { p_group_id: string }; Returns: undefined };
  import_finish_plans: { Args: Record<string, never>; Returns: undefined };
  import_functions: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_group_indicators: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_group_plan_goals: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_group_plan_versions: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_group_plans: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_inventory_divisions: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_inventory_families: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_inventory_family: { Args: { p_group_id: string; p_code: string; p_name: string }; Returns: string };
  import_inventory_location: { Args: { p_group_id: string; p_path: string }; Returns: string };
  import_inventory_lots: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_inventory_material: {
    Args: { p_group_id: string; p_row: Json; p_tracking: Enums["inventory_tracking"] };
    Returns: string;
  };
  import_inventory_position: {
    Args: { p_group_id: string; p_material_id: string; p_location_id: string; p_position: number };
    Returns: undefined;
  };
  import_inventory_units: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_inventory_wipe: { Args: { p_group_id: string }; Returns: undefined };
  import_ledger_entries: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_ledger_entries_guard: { Args: { p_group_id: string }; Returns: undefined };
  import_life: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_movements: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_name_key: { Args: { p_text: string }; Returns: string };
  import_patrol: { Args: { p_section_id: string; p_name: string }; Returns: string };
  import_payment_methods: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_people: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_relatives: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_sale_items: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_section: { Args: { p_group_id: string; p_branch: Enums["scout_branch"]; p_name: string }; Returns: string };
  import_section_by_name: { Args: { p_group_id: string; p_name: string }; Returns: string };
  import_sections: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_set_id: { Args: { p_table: string; p_id: string }; Returns: undefined };
  import_statement_lines: {
    Args: {
      p_account_id: string;
      p_profile_id: string;
      p_profile_settings: Json;
      p_file_name: string;
      p_period_from: string;
      p_period_to: string;
      p_opening_balance_cents: number;
      p_closing_balance_cents: number;
      p_lines: Json;
    };
    Returns: Json;
  };
  import_task_areas: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_task_bookings: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_task_checks: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_task_comments: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_task_events: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_task_new_areas: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_task_organizers: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_task_plan_rows: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_task_plans: { Args: { p_group_id: string; p_rows: Json }; Returns: number };
  import_task_responsible_aliases: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_task_section: { Args: { p_group_id: string; p_row: Json; p_prefix?: string }; Returns: string };
  import_task_section_ids: { Args: { p_group_id: string; p_ids: Json }; Returns: string[] };
  import_task_spaces: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_tasks: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_text: { Args: { p_row: Json; p_key: string }; Returns: string };
  import_training: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_training_courses: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  import_training_current: { Args: { p_associate_id: string; p_part: string }; Returns: Json };
  import_training_guard: { Args: { p_group_id: string }; Returns: undefined };
  import_training_needs: { Args: { p_group_id: string; p_rows: Json }; Returns: Json };
  inventory_add_lot: {
    Args: {
      p_material_id: string;
      p_location_id: string;
      p_quantity: number;
      p_condition: Enums["inventory_condition"];
      p_unit_value_cents: number;
      p_expires_on: string;
      p_acquired_on: string;
      p_origin: Enums["inventory_origin"];
      p_supplier: string;
      p_invoice: string;
      p_notes: string;
      p_variant?: string;
      p_for_sale?: boolean;
      p_sale_price_cents?: number;
    };
    Returns: string;
  };
  inventory_add_unit: {
    Args: {
      p_material_id: string;
      p_location_id: string;
      p_tag: string;
      p_legacy_code: string;
      p_description: string;
      p_condition: Enums["inventory_condition"];
      p_unit_value_cents: number;
      p_acquired_on: string;
      p_origin: Enums["inventory_origin"];
      p_supplier: string;
      p_invoice: string;
      p_notes: string;
    };
    Returns: string;
  };
  inventory_adjust_lot: { Args: { p_lot_id: string; p_quantity: number; p_notes: string }; Returns: undefined };
  inventory_bulk: {
    Args: { p_group_id: string; p_action: string; p_targets: Json; p_args: Json; p_notes?: string };
    Returns: number;
  };
  inventory_check_location: { Args: { p_group_id: string; p_location_id: string }; Returns: undefined };
  inventory_check_tag: {
    Args: { p_group_id: string; p_material_id: string; p_unit_id: string; p_tag: string };
    Returns: string;
  };
  inventory_clean: { Args: { p_text: string }; Returns: string };
  inventory_close_review: {
    Args: { p_movement: Tables["inventory_movements"]; p_reason: string; p_outcome: string };
    Returns: undefined;
  };
  inventory_condition_rank: { Args: { c: Enums["inventory_condition"] }; Returns: number };
  inventory_convert_to_units: { Args: { p_material_id: string; p_expected: Json }; Returns: number };
  inventory_correct_movement: {
    Args: {
      p_id: number;
      p_quantity: number;
      p_location_id: string;
      p_condition: Enums["inventory_condition"];
      p_reason: string;
    };
    Returns: undefined;
  };
  inventory_delete_family: { Args: { p_family_id: string }; Returns: undefined };
  inventory_delete_location: { Args: { p_location_id: string }; Returns: undefined };
  inventory_lock_lot: { Args: { p_lot_id: string }; Returns: Tables["inventory_lots"] };
  inventory_lock_unit: { Args: { p_unit_id: string }; Returns: Tables["inventory_units"] };
  inventory_log: {
    Args: {
      p_group_id: string;
      p_kind: Enums["inventory_movement_kind"];
      p_material_id: string;
      p_lot_id: string;
      p_unit_id: string;
      p_quantity: number;
      p_from_location: string;
      p_to_location: string;
      p_from_condition: Enums["inventory_condition"];
      p_to_condition: Enums["inventory_condition"];
      p_reason: Enums["inventory_write_off_reason"];
      p_notes: string;
      p_details: Json;
    };
    Returns: number;
  };
  inventory_matching_lot: {
    Args: {
      p_material_id: string;
      p_location_id: string;
      p_condition: Enums["inventory_condition"];
      p_expires_on: string;
      p_variant: string;
      p_except: string;
      p_for_sale: boolean;
      p_sale_price_cents: number;
    };
    Returns: Tables["inventory_lots"];
  };
  inventory_merge_materials: { Args: { p_keep: string; p_drop: string }; Returns: string };
  inventory_merge_materials_many: { Args: { p_keep: string; p_drops: string[] }; Returns: number };
  inventory_merged_value: {
    Args: { p_value: number; p_quantity: number; p_added_value: number; p_added: number };
    Returns: number;
  };
  inventory_next_location_position: { Args: { p_group_id: string; p_parent_id: string }; Returns: number };
  inventory_next_tag: { Args: { p_family_id: string }; Returns: string };
  inventory_order_materials: { Args: { p_location_id: string; p_material_ids: string[] }; Returns: number };
  inventory_pending_movement: { Args: { p_id: number; p_reason: string }; Returns: Tables["inventory_movements"] };
  inventory_place_location: { Args: { p_id: string; p_target: string; p_place: string }; Returns: undefined };
  inventory_quick: { Args: { p_action: string; p_args: Json }; Returns: Json };
  inventory_record_count: {
    Args: { p_material_id: string; p_location_id: string; p_year: number; p_quantity: number; p_notes: string };
    Returns: string;
  };
  inventory_review_movements: { Args: { p_group_id: string; p_ids: number[]; p_notes: string }; Returns: number };
  inventory_save_family: {
    Args: { p_group_id: string; p_id: string; p_name: string; p_code: string; p_active?: boolean };
    Returns: string;
  };
  inventory_save_location: {
    Args: {
      p_group_id: string;
      p_id: string;
      p_parent_id: string;
      p_name: string;
      p_description: string;
      p_active?: boolean;
    };
    Returns: string;
  };
  inventory_save_material: {
    Args: {
      p_group_id: string;
      p_id: string;
      p_family_id: string;
      p_name: string;
      p_tracking: Enums["inventory_tracking"];
      p_consumable: boolean;
      p_minimum_quantity: number;
      p_description: string;
      p_active?: boolean;
    };
    Returns: string;
  };
  inventory_save_variants: { Args: { p_material_id: string; p_variants: Json }; Returns: Json };
  inventory_search_normalize: { Args: { p_text: string }; Returns: string };
  inventory_set_location_color: { Args: { p_id: string; p_color: string }; Returns: undefined };
  inventory_set_lot_condition: {
    Args: { p_lot_id: string; p_condition: Enums["inventory_condition"]; p_quantity: number; p_notes: string };
    Returns: string;
  };
  inventory_set_lot_sale: {
    Args: { p_lot_id: string; p_for_sale: boolean; p_sale_price_cents: number; p_quantity?: number };
    Returns: string;
  };
  inventory_set_unit_condition: {
    Args: { p_unit_id: string; p_condition: Enums["inventory_condition"]; p_notes: string };
    Returns: undefined;
  };
  inventory_split_lot: {
    Args:
      | {
          p_lot: Tables["inventory_lots"];
          p_quantity: number;
          p_location_id: string;
          p_condition: Enums["inventory_condition"];
        }
      | {
          p_lot: Tables["inventory_lots"];
          p_quantity: number;
          p_location_id: string;
          p_condition: Enums["inventory_condition"];
          p_for_sale: boolean;
          p_sale_price_cents: number;
        };
    Returns: string;
  };
  inventory_transfer_lot: {
    Args: { p_lot_id: string; p_to_location_id: string; p_quantity: number; p_notes: string };
    Returns: string;
  };
  inventory_transfer_unit: {
    Args: { p_unit_id: string; p_to_location_id: string; p_notes: string };
    Returns: undefined;
  };
  inventory_undo_review: { Args: { p_id: number; p_reason: string }; Returns: undefined };
  inventory_update_lot: {
    Args: {
      p_lot_id: string;
      p_unit_value_cents: number;
      p_expires_on: string;
      p_acquired_on: string;
      p_origin: Enums["inventory_origin"];
      p_supplier: string;
      p_invoice: string;
      p_notes: string;
      p_variant?: string;
    };
    Returns: undefined;
  };
  inventory_update_unit: {
    Args: {
      p_unit_id: string;
      p_tag: string;
      p_legacy_code: string;
      p_description: string;
      p_unit_value_cents: number;
      p_acquired_on: string;
      p_origin: Enums["inventory_origin"];
      p_supplier: string;
      p_invoice: string;
      p_notes: string;
    };
    Returns: undefined;
  };
  inventory_write_off_lot: {
    Args: { p_lot_id: string; p_quantity: number; p_reason: Enums["inventory_write_off_reason"]; p_notes: string };
    Returns: undefined;
  };
  inventory_write_off_unit: {
    Args: { p_unit_id: string; p_reason: Enums["inventory_write_off_reason"]; p_notes: string };
    Returns: undefined;
  };
  is_group_member: { Args: { requested_group_id: string }; Returns: boolean };
  ledger_entry_history: {
    Args: { p_entry_id: string };
    Returns: { id: number; created_at: string; action: string; actor_email: string; details: Json }[];
  };
  ledger_entry_snapshot: { Args: { p_entry_id: string }; Returns: Json };
  ledger_entry_undo_review: { Args: { p_id: string; p_reason: string }; Returns: undefined };
  life_associate_for_edit: { Args: { p_associate_id: string }; Returns: Tables["associates"] };
  life_event_delete: { Args: { p_event_id: string }; Returns: undefined };
  life_event_save: {
    Args: { p_associate_id: string; p_event_id: string; p_date: string; p_title: string; p_description: string };
    Returns: string;
  };
  life_exclusion_delete: { Args: { p_exclusion_id: string }; Returns: undefined };
  life_exclusion_save: {
    Args: {
      p_associate_id: string;
      p_exclusion_id: string;
      p_started_on: string;
      p_ended_on: string;
      p_reason: string;
      p_note: string;
    };
    Returns: string;
  };
  life_expected_branch: {
    Args: { p_associate_id: string; p_branch: Enums["scout_branch"]; p_active: boolean; p_on: string };
    Returns: Enums["scout_branch"];
  };
  life_follow: {
    Args: { p_associate_id: string; p_on: string; p_expected: Enums["scout_branch"] };
    Returns: undefined;
  };
  life_notes_set: { Args: { p_associate_id: string; p_notes: string }; Returns: undefined };
  life_period_check: {
    Args: {
      p_associate_id: string;
      p_branch: Enums["scout_branch"];
      p_started_on: string;
      p_ended_on: string;
      p_place: string;
      p_except: string;
    };
    Returns: undefined;
  };
  life_period_delete: { Args: { p_period_id: string }; Returns: undefined };
  life_period_save: {
    Args: {
      p_associate_id: string;
      p_period_id: string;
      p_branch: Enums["scout_branch"];
      p_started_on: string;
      p_ended_on: string;
      p_place: string;
    };
    Returns: string;
  };
  life_period_snapshot: { Args: { p_period_id: string }; Returns: Json };
  life_period_switch: {
    Args: { p_associate_id: string; p_date: string; p_branch: Enums["scout_branch"] };
    Returns: undefined;
  };
  life_periods_add: { Args: { p_associate_id: string; p_periods: Json; p_source: string }; Returns: number };
  life_star_deliver: { Args: { p_associate_id: string; p_star: number; p_date: string }; Returns: undefined };
  life_star_set_branch: {
    Args: { p_associate_id: string; p_star: number; p_branch: Enums["scout_branch"] };
    Returns: undefined;
  };
  life_today: { Args: Record<string, never>; Returns: string };
  link_reconciliation: {
    Args: { p_statement_line_ids: string[]; p_ledger_entry_ids: string[]; p_names?: Json };
    Returns: string;
  };
  linkable_associates: { Args: { p_group_id: string }; Returns: { id: string; name: string; active: boolean }[] };
  mask_cpf: { Args: { p_text: string }; Returns: string };
  merge_ledger_entries: { Args: { p_group_id: string; p_split_ids: string[]; p_entry: Json }; Returns: string };
  move_ledger_entries_account: { Args: { p_entry_ids: string[]; p_account_id: string }; Returns: Json };
  my_group_ids: { Args: { p_check: string }; Returns: string[] };
  my_section_associate_ids: { Args: Record<string, never>; Returns: string[] };
  my_section_relative_ids: { Args: Record<string, never>; Returns: string[] };
  next_category_position: { Args: { p_parent_id: string }; Returns: number };
  open_debts: {
    Args: { p_group_id: string };
    Returns: {
      id: string;
      associate_id: string;
      category_id: string;
      description: string;
      debt_date: string;
      amount_cents: number;
      open_cents: number;
    }[];
  };
  patrol_snapshot: { Args: { p_patrol_id: string }; Returns: Json };
  payment_receipt_issue: {
    Args: {
      p_entry_id: string;
      p_payee_name: string;
      p_payee_document: string;
      p_amount_cents: number;
      p_received_on: string;
      p_description: string;
      p_payment_kind: string;
      p_payment_other?: string;
    };
    Returns: string;
  };
  pioneer_init_controls: { Args: { p_associate_id: string; p_group_id: string }; Returns: undefined };
  preview_statement_lines: {
    Args: { p_account_id: string; p_period_from: string; p_period_to: string; p_lines: Json };
    Returns: Json;
  };
  public_associates: { Args: { p_group_name: string }; Returns: Json };
  public_finance: { Args: { p_group_name: string }; Returns: Json };
  quarantined_associate_ids: { Args: Record<string, never>; Returns: string[] };
  realized_by_month: {
    Args: { p_group_id: string; p_year: number };
    Returns: { category_id: string; month: number; amount_cents: number }[];
  };
  receipt_notes_line: { Args: { p_number: number; p_year: number }; Returns: string };
  receipt_number: { Args: { p_number: number; p_year: number }; Returns: string };
  registration_payment_write: {
    Args: {
      p_group_id: string;
      p_associate_id: string;
      p_entry_date: string;
      p_payment_method_id: string;
      p_paid_cents: number;
      p_owed_cents: number;
      p_notes: string;
    };
    Returns: string;
  };
  registration_renew: {
    Args: {
      p_request_id: string;
      p_group_id: string;
      p_associate_id: string;
      p_date: string;
      p_name: string;
      p_payment_method_id: string;
      p_document: string;
      p_document_filed: boolean;
      p_total_cents: number;
      p_splits: Json;
      p_account_id: string;
      p_notes: string;
    };
    Returns: string;
  };
  registration_renewal_review: {
    Args: { p_id: string; p_decision: string; p_validity: string; p_year: number; p_reason: string };
    Returns: undefined;
  };
  reject_reconciliation_suggestion: {
    Args: { p_statement_line_id: string; p_ledger_entry_id: string };
    Returns: undefined;
  };
  relative_financial_candidate: { Args: { p_associate_id: string; p_except: string }; Returns: string };
  relative_link_snapshot: { Args: { p_link_id: string }; Returns: Json };
  relatives_check_associate: { Args: { p_associate_id: string }; Returns: string };
  relatives_check_details: {
    Args: { p_group_id: string; p_name: string; p_relative_associate_id: string; p_notes: string };
    Returns: string;
  };
  relatives_check_kinship: { Args: { p_kinship: Enums["relative_kinship"]; p_kinship_note: string }; Returns: string };
  relatives_create: {
    Args: {
      p_associate_id: string;
      p_name: string;
      p_kinship: Enums["relative_kinship"];
      p_kinship_note: string;
      p_legal: boolean;
      p_financial: boolean;
      p_relative_associate_id: string;
    };
    Returns: string;
  };
  relatives_insert_link: {
    Args: {
      p_group_id: string;
      p_associate_id: string;
      p_relative_id: string;
      p_kinship: Enums["relative_kinship"];
      p_kinship_note: string;
      p_legal: boolean;
      p_financial: boolean;
    };
    Returns: string;
  };
  relatives_link: {
    Args: {
      p_associate_id: string;
      p_relative_id: string;
      p_kinship: Enums["relative_kinship"];
      p_kinship_note: string;
      p_legal: boolean;
      p_financial: boolean;
    };
    Returns: string;
  };
  relatives_rename: {
    Args: { p_relative_id: string; p_name: string; p_relative_associate_id: string; p_notes: string };
    Returns: undefined;
  };
  relatives_set_financial: { Args: { p_link_id: string }; Returns: undefined };
  relatives_unlink: { Args: { p_link_id: string }; Returns: undefined };
  relatives_update_link: {
    Args: {
      p_link_id: string;
      p_kinship: Enums["relative_kinship"];
      p_kinship_note: string;
      p_legal: boolean;
      p_financial: boolean;
    };
    Returns: undefined;
  };
  rename_import_profile: { Args: { p_profile_id: string; p_name: string }; Returns: undefined };
  renumber_categories: { Args: { p_group_id: string }; Returns: undefined };
  reopen_statement_line: { Args: { p_id: string }; Returns: undefined };
  resolve_entry_account: {
    Args: { p_group_id: string; p_payment_method_id: string; p_account_id: string };
    Returns: string;
  };
  restore_split_documents: {
    Args: { p_entry_id: string; p_previous: Json; p_preserve_manual: boolean; p_preserve_invoice: boolean };
    Returns: undefined;
  };
  revenue_invoice_file_splits: { Args: { p_invoice_id: string }; Returns: undefined };
  revenue_invoice_group_save: {
    Args: { p_group_id: string; p_id: string; p_name: string; p_categories: string[] };
    Returns: undefined;
  };
  revenue_invoice_register: {
    Args: {
      p_group_id: string;
      p_category_id: string;
      p_month: string;
      p_number: string;
      p_issued_on: string;
      p_amount_cents: number;
    };
    Returns: undefined;
  };
  revenue_invoice_register_for_scope: {
    Args: {
      p_group_id: string;
      p_invoice_group_id: string;
      p_category_id: string;
      p_month: string;
      p_number: string;
      p_issued_on: string;
      p_amount_cents: number;
    };
    Returns: undefined;
  };
  review_ledger_entries: { Args: { p_group_id: string; p_entry_ids: string[] }; Returns: number };
  save_category_tree: { Args: { p_group_id: string; p_nodes: Json; p_deleted: Json }; Returns: Json };
  save_import_profile: {
    Args: {
      p_group_id: string;
      p_profile_id: string;
      p_name: string;
      p_format: string;
      p_header_signature: string;
      p_settings: Json;
    };
    Returns: string;
  };
  section_check_conflicts: { Args: { p_section_id: string; p_target_id: string }; Returns: number };
  section_delete: { Args: { p_section_id: string; p_target_id?: string; p_functions?: string }; Returns: Json };
  section_delete_preview: { Args: { p_group_id: string }; Returns: Json };
  section_function_conflicts: { Args: { p_section_id: string; p_target_id: string }; Returns: string[] };
  section_link_counts: { Args: { p_section_id: string }; Returns: Json };
  section_snapshot: { Args: { p_section_id: string }; Returns: Json };
  seed_accounts: { Args: { p_group_id: string }; Returns: undefined };
  seed_categories: { Args: { p_group_id: string }; Returns: undefined };
  seed_payment_methods: { Args: { p_group_id: string }; Returns: undefined };
  seed_permission_presets: { Args: { p_group_id: string }; Returns: undefined };
  set_account_active: { Args: { p_account_id: string; p_active: boolean }; Returns: undefined };
  set_category_active: { Args: { p_category_id: string; p_active: boolean }; Returns: undefined };
  set_debt_agreement: { Args: { p_group_id: string; p_associate_id: string; p_agreement: string }; Returns: undefined };
  set_entries_document_filed: {
    Args: { p_group_id: string; p_entry_ids: string[]; p_filed: boolean };
    Returns: number;
  };
  set_entries_payment_method: {
    Args: { p_group_id: string; p_entry_ids: string[]; p_payment_method_id: string };
    Returns: number;
  };
  set_entry_document_filed: { Args: { p_entry_id: string; p_filed: boolean }; Returns: undefined };
  set_entry_manual_documents: { Args: { p_entry_id: string }; Returns: undefined };
  set_fee_adult_pays: { Args: { p_associate_id: string; p_year: number; p_pays: boolean }; Returns: undefined };
  set_fee_associate_price: {
    Args: { p_associate_id: string; p_year: number; p_monthly_cents: number; p_reason: string };
    Returns: undefined;
  };
  set_fee_exemption: { Args: { p_associate_id: string; p_year: number; p_reason: string }; Returns: undefined };
  set_fee_record: {
    Args: {
      p_associate_id: string;
      p_year: number;
      p_month: number;
      p_status: Enums["fee_status"];
      p_note: string;
      p_split_ids: string[];
    };
    Returns: undefined;
  };
  set_fee_settings: {
    Args: { p_group_id: string; p_due_rule: Enums["fee_due_rule"]; p_due_day: number; p_category_id: string };
    Returns: undefined;
  };
  set_fee_year_settings: {
    Args: {
      p_group_id: string;
      p_year: number;
      p_monthly_cents: number;
      p_discount_pct: number;
      p_deadline: string;
      p_sibling_pct?: number;
      p_sibling_from?: number;
    };
    Returns: undefined;
  };
  set_ledger_entry_account: { Args: { p_entry_id: string; p_account_id: string }; Returns: undefined };
  set_ledger_entry_outside_statement: { Args: { p_entry_id: string; p_outside: boolean }; Returns: undefined };
  set_payment_method_active: { Args: { p_payment_method_id: string; p_active: boolean }; Returns: undefined };
  set_payment_method_default_account: {
    Args: { p_payment_method_id: string; p_account_id: string };
    Returns: undefined;
  };
  set_registration_settings: {
    Args:
      | { p_group_id: string; p_amount_cents: number; p_expense_category_id: string; p_income_category_id: string }
      | {
          p_group_id: string;
          p_amount_cents: number;
          p_expense_category_id: string;
          p_income_category_id: string;
          p_provisional_amount_cents: number;
        };
    Returns: undefined;
  };
  set_split_document: {
    Args: { p_group_id: string; p_split_ids: string[]; p_document: string; p_file: boolean };
    Returns: number;
  };
  set_split_documents_filed: { Args: { p_group_id: string; p_split_ids: string[]; p_filed: boolean }; Returns: number };
  set_splits_associate: {
    Args: { p_group_id: string; p_split_ids: string[]; p_associate_id: string };
    Returns: number;
  };
  set_splits_category: { Args: { p_group_id: string; p_split_ids: string[]; p_category_id: string }; Returns: number };
  split_ledger_entry_splits: { Args: { p_group_id: string; p_split_ids: string[] }; Returns: number };
  statement_description_key: { Args: { p_description: string }; Returns: string };
  statement_line_fingerprint: {
    Args: { p_account_id: string; p_date: string; p_amount_cents: number; p_description: string; p_occurrence: number };
    Returns: string;
  };
  statement_line_snapshot: { Args: { p_line_id: string }; Returns: Json };
  sync_entry_sales: { Args: { p_entry_id: string }; Returns: undefined };
  sync_sales: { Args: { p_entry_id: string; p_debt_id: string }; Returns: undefined };
  task_alert_prefs_save: { Args: { p_group_id: string; p_scope: string; p_window_days: number }; Returns: undefined };
  task_area_default_control_directorate: { Args: { p_short: string; p_name: string }; Returns: Enums["directorate"] };
  task_area_default_home_alert_modules: {
    Args: { p_short: string; p_name: string; p_section_id: string };
    Returns: string[];
  };
  task_area_delete: { Args: { p_id: string }; Returns: undefined };
  task_area_people: { Args: { p_group_id: string }; Returns: { area_id: string; associate_id: string }[] };
  task_area_save: {
    Args: {
      p_group_id: string;
      p_id: string;
      p_name: string;
      p_short: string;
      p_color: string;
      p_member_ids: string[];
    };
    Returns: string;
  };
  task_area_save_home_settings: {
    Args: {
      p_group_id: string;
      p_id: string;
      p_name: string;
      p_short: string;
      p_color: string;
      p_member_ids: string[];
      p_directorates: Enums["directorate"][];
      p_modules: string[];
    };
    Returns: string;
  };
  task_area_save_member_order: { Args: { p_group_id: string; p_id: string; p_ids: string[] }; Returns: undefined };
  task_area_save_with_control: {
    Args: {
      p_group_id: string;
      p_id: string;
      p_name: string;
      p_short: string;
      p_color: string;
      p_member_ids: string[];
      p_directorates: Enums["directorate"][];
    };
    Returns: string;
  };
  task_booking_can: { Args: { p_group_id: string; p_section_id: string; p_area_id: string }; Returns: boolean };
  task_booking_delete: { Args: { p_booking_id: string }; Returns: undefined };
  task_booking_save: {
    Args: {
      p_group_id: string;
      p_booking_id: string;
      p_space_id: string;
      p_booked_on: string;
      p_starts_at: string;
      p_ends_at: string;
      p_event_id: string;
      p_section_id: string;
      p_area_id: string;
      p_notes: string;
    };
    Returns: string;
  };
  task_booking_set_status: { Args: { p_booking_id: string; p_status: string }; Returns: undefined };
  task_bookings_data: { Args: { p_group_id: string; p_from: string; p_to: string }; Returns: Json };
  task_check_set: {
    Args: {
      p_task_id: string;
      p_period: string;
      p_section_id: string;
      p_value: string;
      p_done_on: string;
      p_note: string;
      p_associate_id?: string;
      p_stage_id?: string;
      p_quick?: boolean;
    };
    Returns: undefined;
  };
  task_check_undo_review: { Args: { p_id: string; p_reason: string }; Returns: undefined };
  task_checks_settle: { Args: { p_plan_id: string; p_cells: Json }; Returns: number };
  task_color_set: { Args: { p_id: string; p_color: string }; Returns: undefined };
  task_comment_add: {
    Args: { p_task_id: string; p_event_id: string; p_parent_id: string; p_body: string };
    Returns: string;
  };
  task_comment_counts: { Args: Record<string, never>; Returns: { target_id: string; comments: number }[] };
  task_comment_delete: { Args: { p_id: string }; Returns: undefined };
  task_comment_edit: { Args: { p_id: string; p_body: string }; Returns: undefined };
  task_comment_for_edit: { Args: { p_id: string; p_moderate: boolean }; Returns: Tables["task_comments"] };
  task_comment_notices_read: { Args: { p_group_id: string; p_ids?: string[] }; Returns: number };
  task_comment_notify: { Args: { p_comment_id: string; p_only_mentions?: boolean }; Returns: undefined };
  task_comment_people: { Args: { p_group_id: string }; Returns: { id: string; name: string; nickname: string }[] };
  task_comment_text: { Args: { p_body: string }; Returns: string };
  task_delete: { Args: { p_task_id: string }; Returns: undefined };
  task_edit_undo_review: { Args: { p_id: string; p_event: boolean; p_reason: string }; Returns: undefined };
  task_event_alternatives_set: { Args: { p_event_id: string; p_dates: Json }; Returns: undefined };
  task_event_color_set: { Args: { p_id: string; p_color: string }; Returns: undefined };
  task_event_copy: {
    Args: { p_event_id: string; p_plan_id: string; p_day: string; p_date_pending: boolean; p_carry: boolean };
    Returns: string;
  };
  task_event_delete: {
    Args: { p_event_id: string } | { p_event_id: string; p_delete_task_ids: string[] };
    Returns: undefined;
  };
  task_event_duplicate: { Args: { p_event_id: string; p_copies: Json }; Returns: string[] };
  task_event_flag_review: { Args: { p_event_id: string }; Returns: undefined };
  task_event_for_edit: { Args: { p_event_id: string }; Returns: Tables["task_events"] };
  task_event_holiday_set: { Args: { p_id: string; p_on: boolean }; Returns: undefined };
  task_event_is_mine: { Args: { p_event_id: string }; Returns: boolean };
  task_event_outcome_set: { Args: { p_event_id: string; p_outcome: string }; Returns: undefined };
  task_event_parts_set: { Args: { p_event_id: string; p_parts: Json }; Returns: undefined };
  task_event_save: {
    Args: {
      p_group_id: string;
      p_event_id: string;
      p_plan_id: string;
      p_organizer_id: string;
      p_title: string;
      p_short: string;
      p_starts_on: string;
      p_ends_on: string;
      p_time_text: string;
      p_location: string;
      p_theme: string;
      p_registration_until: string;
      p_link: string;
      p_notes: string;
      p_section_ids: string[];
    };
    Returns: string;
  };
  task_event_snapshot: { Args: { p_event_id: string }; Returns: Json };
  task_for_edit: { Args: { p_task_id: string }; Returns: Tables["tasks"] };
  task_group_row_color_save: { Args: { p_group_id: string; p_color: string }; Returns: undefined };
  task_is_mine: { Args: { p_task_id: string }; Returns: boolean };
  task_organizer_delete: { Args: { p_id: string }; Returns: undefined };
  task_organizer_save: {
    Args: {
      p_group_id: string;
      p_id: string;
      p_name: string;
      p_short: string;
      p_external: boolean;
      p_commemorative: boolean;
      p_courses?: boolean;
    };
    Returns: string;
  };
  task_origins_copy: { Args: { p_task_id: string }; Returns: Json };
  task_outcome_set: {
    Args: { p_task_id: string; p_outcome: string; p_note?: string; p_on?: string };
    Returns: undefined;
  };
  task_pending_set: { Args: { p_kind: string; p_id: string; p_fields: string[] }; Returns: undefined };
  task_people_copy: { Args: { p_task_id: string; p_active: boolean }; Returns: string[] };
  task_people_rows: { Args: Record<string, never>; Returns: { task_id: string; people: Json }[] };
  task_plan_month_save: {
    Args: {
      p_plan_id: string;
      p_month: string;
      p_service_section_id: string;
      p_notes: string;
      p_super_saturday: string;
    };
    Returns: undefined;
  };
  task_plan_months_save: { Args: { p_plan_id: string; p_months: Json }; Returns: number };
  task_plan_saturday_place_set: { Args: { p_plan_id: string; p_day: string; p_place: string }; Returns: undefined };
  task_plan_save: {
    Args: {
      p_group_id: string;
      p_plan_id: string;
      p_year: number;
      p_title: string;
      p_starts_on: string;
      p_notes: string;
    };
    Returns: string;
  };
  task_plan_super_saturday_set: { Args: { p_plan_id: string; p_day: string; p_on: boolean }; Returns: undefined };
  task_responsibles_copy: { Args: { p_task_id: string; p_active: boolean }; Returns: Json };
  task_responsibles_rows: { Args: Record<string, never>; Returns: { task_id: string; responsibles: Json }[] };
  task_save: {
    Args: {
      p_group_id: string;
      p_task_id: string;
      p_plan_id: string;
      p_kind: Enums["task_kind"];
      p_cadence: Enums["task_cadence"];
      p_title: string;
      p_short: string;
      p_event_id: string;
      p_starts_on: string;
      p_due_on: string;
      p_date_text: string;
      p_months: number[];
      p_section_ids: string[];
      p_remind_days: number;
      p_notes: string;
      p_responsibles: Json;
      p_origins: Json;
      p_unit?: string;
      p_group_line?: boolean;
      p_people?: string[];
      p_due_kind?: string;
      p_stages?: Json;
      p_pending_fields?: string[];
      p_event_date_label?: string;
    };
    Returns: string;
  };
  task_snapshot: { Args: { p_task_id: string }; Returns: Json };
  task_space_delete: { Args: { p_id: string }; Returns: undefined };
  task_space_save: {
    Args: { p_group_id: string; p_id: string; p_name: string; p_needs_request: boolean; p_request_url?: string };
    Returns: string;
  };
  task_year_carry: { Args: { p_plan_id: string; p_task_ids: string[]; p_events: Json }; Returns: number };
  task_year_check: { Args: { p_plan_id: string; p_permissions?: string[] }; Returns: undefined };
  tasks_adults: {
    Args: { p_group_id: string };
    Returns: {
      id: string;
      name: string;
      nickname: string;
      active: boolean;
      scouter_section_ids: string[];
      dirigente: boolean;
    }[];
  };
  tasks_audit: {
    Args: { p_group_id: string; p_action: string; p_type: string; p_id: string; p_details?: Json };
    Returns: undefined;
  };
  tasks_clean: { Args: { p_text: string }; Returns: string };
  tasks_me: { Args: Record<string, never>; Returns: { group_id: string; associate_id: string; areas: string[] }[] };
  tasks_my_areas: { Args: { p_group_id: string }; Returns: string[] };
  tasks_my_associate: { Args: { p_group_id: string }; Returns: string };
  tasks_my_home_alert_modules: { Args: { p_group_id: string }; Returns: string[] };
  tasks_order: { Args: { p_group_id: string; p_kind: string; p_ids: string[] }; Returns: undefined };
  tasks_require: { Args: { p_group_id: string; p_permission: string }; Returns: undefined };
  tasks_review: {
    Args: { p_group_id: string; p_task_ids: string[]; p_event_ids: string[]; p_check_ids: string[] };
    Returns: number;
  };
  tasks_section_of_group: { Args: { p_group_id: string; p_section_id: string }; Returns: undefined };
  tasks_seed: { Args: { p_group_id: string }; Returns: undefined };
  tasks_today: { Args: Record<string, never>; Returns: string };
  training_adult_for_edit: { Args: { p_associate_id: string }; Returns: Tables["associates"] };
  training_adult_remove: { Args: { p_associate_id: string }; Returns: undefined };
  training_adult_save: {
    Args: {
      p_associate_id: string;
      p_advisor_id: string;
      p_notes: string;
      p_lines: Json;
      p_needs: Json;
      p_version?: string;
    };
    Returns: undefined;
  };
  training_adult_snapshot: { Args: { p_associate_id: string }; Returns: Json };
  training_audit: {
    Args: { p_group_id: string; p_action: string; p_type: string; p_id: string; p_details: Json };
    Returns: undefined;
  };
  training_board: { Args: { p_group_id: string }; Returns: Json };
  training_course_event: { Args: { p_event_id: string }; Returns: Tables["task_events"] };
  training_course_price_set: { Args: { p_event_id: string; p_price_cents: number }; Returns: undefined };
  training_courses_of: { Args: { p_group_id: string; p_year: number }; Returns: Json };
  training_need_events_write: { Args: { p_need_id: string; p_event_ids: string[] }; Returns: undefined };
  training_need_for_edit: { Args: { p_need_id: string }; Returns: Tables["training_needs"] };
  training_need_mark: { Args: { p_need_id: string; p_done: boolean }; Returns: undefined };
  training_need_plan: { Args: { p_need_id: string; p_event_ids: string[]; p_month: string }; Returns: undefined };
  training_need_reviewed: { Args: { p_need_id: string; p_event_id: string }; Returns: undefined };
  training_need_text: { Args: { p_id: string }; Returns: string };
  training_participation_set: {
    Args: { p_event_id: string; p_associate_id: string; p_status: string; p_reason: string; p_funded: boolean };
    Returns: undefined;
  };
  training_year: { Args: { p_group_id: string; p_year: number }; Returns: Json };
  undo_fee_suggestions: { Args: { p_items: Json }; Returns: number };
  undo_statement_data: { Args: { p_entry_id: string; p_correction: Json }; Returns: undefined };
  unlink_reconciliation: { Args: { p_statement_line_id: string }; Returns: undefined };
  update_account: {
    Args: {
      p_account_id: string;
      p_name: string;
      p_kind: Enums["account_kind"];
      p_bank: string;
      p_branch: string;
      p_number: string;
      p_opening_balance_cents: number;
      p_opening_date: string;
      p_ledger_code: string;
    };
    Returns: undefined;
  };
  update_category: {
    Args: { p_category_id: string; p_parent_id: string; p_name: string; p_ledger_code: string };
    Returns: undefined;
  };
  update_debt_line: {
    Args: { p_id: string; p_debt_date: string; p_amount_cents: number; p_category_id: string; p_description: string };
    Returns: undefined;
  };
  update_entry_attachment: {
    Args: { p_attachment_id: string; p_kind: string; p_split_id: string };
    Returns: undefined;
  };
  update_ledger_entry: {
    Args: {
      p_entry_id: string;
      p_entry_date: string;
      p_name: string;
      p_payment_method_id: string;
      p_document: string;
      p_document_filed: boolean;
      p_total_cents: number;
      p_splits: Json;
      p_account_id?: string;
      p_notes?: string;
    };
    Returns: undefined;
  };
  update_patrol: { Args: { p_patrol_id: string; p_name: string; p_active: boolean }; Returns: undefined };
  update_payment_method: { Args: { p_payment_method_id: string; p_name: string }; Returns: undefined };
  update_section: { Args: { p_section_id: string; p_name: string; p_active: boolean }; Returns: undefined };
  validate_entry_totals: { Args: { p_total_cents: number; p_splits: Json }; Returns: undefined };
  volunteer_audit: { Args: { p_id: string; p_action: string; p_details: Json }; Returns: undefined };
  volunteer_check: { Args: { p_id: string; p_key: string; p_done: boolean; p_note?: string }; Returns: undefined };
  volunteer_enroll: { Args: { p_id: string; p_associate_id: string }; Returns: undefined };
  volunteer_finish: { Args: { p_id: string; p_outcome: string }; Returns: undefined };
  volunteer_for_edit: { Args: { p_id: string }; Returns: Tables["volunteer_admissions"] };
  volunteer_registration_payment: {
    Args: {
      p_id: string;
      p_entry_date: string;
      p_payment_method_id: string;
      p_paid_cents: number;
      p_owed_cents: number;
    };
    Returns: string;
  };
  volunteer_set: { Args: { p_id: string; p_fields: Json }; Returns: undefined };
  volunteer_snapshot: { Args: { p_id: string }; Returns: Json };
  volunteer_start: {
    Args: {
      p_group_id: string;
      p_associate_id: string;
      p_name: string;
      p_origin: string;
      p_kind: Enums["associate_function_kind"];
      p_title: string;
      p_interview_on: string;
      p_checks: string[];
    };
    Returns: string;
  };
  volunteer_trial: {
    Args: { p_id: string; p_function_id: string; p_supervisor_id: string; p_start: string; p_end: string };
    Returns: undefined;
  };
  write_entry_splits: {
    Args: { p_entry_id: string; p_group_id: string; p_splits: Json; p_previous_splits?: Json };
    Returns: undefined;
  };
};
