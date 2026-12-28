-- Permissões por escopo, etapa 4 (docs/permissoes.md): Financeiro, extrato, recibos, mensalidades e dívidas passam a obedecer às
-- permissões da pessoa, não mais ao nível. O Financeiro deixa de ler o cadastro inteiro (só nome, ramo, seção e situação), o CPF do
-- extrato e dos recibos fica para quem precisa dele, e "quem deve" pede dividas:ver-nomes. Vem depois de 2026-12-28-1.
begin;
set local check_function_bodies = false;

CREATE OR REPLACE FUNCTION public.account_balance_before(p_account_id uuid, p_date date) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  acc record;
  movements bigint;
  entry_count int;
begin
  if p_date is null then raise exception 'informe_a_data'; end if;
  select id, opening_balance_cents, opening_date into acc from public.accounts where id = p_account_id
    and public.has_permission(group_id, 'financeiro:ver-resumo');
  if acc.id is null then raise exception 'conta_nao_encontrada'; end if;

  -- O saldo inicial vale no começo de opening_date; antes dela o sistema não sabe o saldo.
  if acc.opening_date is not null and p_date < acc.opening_date then
    return jsonb_build_object('date', p_date, 'opening_balance_cents', acc.opening_balance_cents, 'opening_date', acc.opening_date,
      'before_opening', true, 'movements_cents', null, 'entry_count', null, 'balance_cents', null);
  end if;

  select coalesce(sum(e.total_cents), 0), count(*) into movements, entry_count
  from public.ledger_entries e
  where e.account_id = p_account_id and e.entry_date < p_date
    and (acc.opening_date is null or e.entry_date >= acc.opening_date);

  return jsonb_build_object('date', p_date, 'opening_balance_cents', acc.opening_balance_cents, 'opening_date', acc.opening_date,
    'before_opening', false, 'movements_cents', movements, 'entry_count', entry_count,
    'balance_cents', acc.opening_balance_cents + movements);
end;
$$;

CREATE OR REPLACE FUNCTION public.add_associate_movement(p_associate_id uuid, p_date date, p_kind public.associate_movement_kind, p_reason text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare associate_group uuid; new_id uuid;
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.has_permission(associate_group, 'mensalidades:editar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if p_date is null or p_kind is null then raise exception 'informe_a_data_e_o_tipo'; end if;
  if char_length(trim(p_reason)) > 120 then raise exception 'motivo_no_maximo_120_caracteres'; end if;
  insert into public.associate_movements(group_id, associate_id, movement_date, kind, reason, created_by)
  values (associate_group, p_associate_id, p_date, p_kind, nullif(trim(p_reason), ''), auth.uid())
  returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), 'associate.movement_added', 'associate', p_associate_id::text,
    jsonb_build_object('date', p_date, 'kind', p_kind, 'reason', nullif(trim(p_reason), '')));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.add_entry_attachment(p_entry_id uuid, p_storage_path text, p_file_name text, p_content_type text, p_size_bytes bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  entry_group uuid;
  path_parts record;
  object_type text := lower(btrim(coalesce(p_content_type, '')));
  object_size bigint := coalesce(p_size_bytes, 0);
  clean_name text := btrim(coalesce(p_file_name, ''));
  new_id uuid;
begin
  select group_id into entry_group from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.has_permission(entry_group, 'financeiro:lancar') then raise exception 'lancamento_nao_encontrado_ou_sem_permissao'; end if;
  select * into path_parts from public.attachment_path_entry(p_storage_path);
  if path_parts.group_id is distinct from entry_group or path_parts.entry_id is distinct from p_entry_id then
    raise exception 'caminho_do_anexo_invalido';
  end if;
  if clean_name = '' then raise exception 'informe_o_nome_do_arquivo'; end if;
  clean_name := left(clean_name, 200);

  if object_type not in ('application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif') then
    raise exception 'tipo_de_arquivo_nao_aceito_envie_pdf_jpg_png_ou_heic';
  end if;
  if object_size < 1 or object_size > 10485760 then raise exception 'o_arquivo_deve_ter_ate_10_mb'; end if;

  insert into public.entry_attachments(group_id, entry_id, storage_path, file_name, content_type, size_bytes, uploaded_by)
  values (entry_group, p_entry_id, p_storage_path, clean_name, object_type, object_size, auth.uid())
  returning id into new_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.attachment_added', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('attachment_id', new_id, 'file_name', clean_name, 'content_type', object_type,
      'size_bytes', object_size, 'storage_path', p_storage_path));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.bulk_lock_entries(p_group_id uuid, p_entry_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  IF NOT public.has_permission(p_group_id, 'financeiro:editar-em-lote') THEN
    raise exception 'acoes_em_lote_sao_do_administrador_do_financeiro';
  END IF;
  PERFORM 1 FROM public.ledger_entries WHERE id = ANY(p_entry_ids) ORDER BY id FOR UPDATE;
  IF (
    SELECT count(*) FROM public.ledger_entries
    WHERE id = ANY(p_entry_ids) AND group_id = p_group_id
  ) <> cardinality(p_entry_ids) THEN
    raise exception 'lancamento_nao_encontrado_ou_sem_permissao';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.can_delete_attachment_object(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(public.has_permission((public.attachment_path_entry(p_name)).group_id, 'financeiro:lancar'), false);
$$;

CREATE OR REPLACE FUNCTION public.can_read_attachment_object(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(public.has_permission((public.attachment_path_entry(p_name)).group_id, 'financeiro:ver-lancamentos'), false);
$$;

CREATE OR REPLACE FUNCTION public.can_read_audit(p_group_id uuid, p_module text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_module
    when 'financeiro' then (public.has_permission(p_group_id, 'financeiro:revisar-lancamentos') or public.has_permission(p_group_id, 'financeiro:configurar'))
      -- a auditoria do módulo traz lançamentos, mensalidades e dívidas com nome
      and public.can_read_finance(p_group_id) and public.has_permission(p_group_id, 'mensalidades:ver')
      and public.has_permission(p_group_id, 'dividas:ver-nomes')
    when 'inventario' then public.can_manage_inventory(p_group_id)
    when 'associados' then public.can_manage_associates(p_group_id)
    when 'acoes' then (public.has_permission(p_group_id, 'acoes:revisar-acoes') or public.has_permission(p_group_id, 'acoes:configurar'))
    else public.is_any_module_admin(p_group_id)
  end;
$$;

CREATE OR REPLACE FUNCTION public.can_read_finance(p_group_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select public.has_permission(p_group_id, 'financeiro:ver-lancamentos');
$$;

CREATE OR REPLACE FUNCTION public.can_write_attachment_object(p_name text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (
    select 1 from public.ledger_entries e
    where e.id = (public.attachment_path_entry(p_name)).entry_id
      and e.group_id = (public.attachment_path_entry(p_name)).group_id
      and public.has_permission(e.group_id, 'financeiro:lancar'));
$$;

CREATE OR REPLACE FUNCTION public.client_submission_allowed(p_group_id uuid, p_kind text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select case p_kind
    when 'lancamento' then public.has_permission(p_group_id, 'financeiro:lancar')
    when 'retirada' then public.can_edit_inventory(p_group_id)
    when 'material' then public.can_edit_inventory(p_group_id)
    when 'associado' then public.can_write_associates(p_group_id)
    else false end;
$$;

CREATE OR REPLACE FUNCTION public.create_account(p_group_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid;
begin
  if not public.has_permission(p_group_id, 'financeiro:configurar') then raise exception 'sem_permissao_para_alterar_contas_neste_grupo'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'informe_o_nome_da_conta'; end if;
  if exists (select 1 from public.accounts where group_id = p_group_id and lower(name) = lower(trim(p_name))) then
    raise exception 'ja_existe_uma_conta_com_esse_nome';
  end if;
  insert into public.accounts(group_id, name, kind, bank, branch, number, opening_balance_cents, opening_date, ledger_code)
  values (p_group_id, trim(p_name), coalesce(p_kind, 'corrente'), nullif(trim(p_bank), ''), nullif(trim(p_branch), ''),
    nullif(trim(p_number), ''), coalesce(p_opening_balance_cents, 0), p_opening_date, nullif(trim(p_ledger_code), ''))
  returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'account.created', 'account', new_id::text, public.account_snapshot(new_id));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.create_category(p_group_id uuid, p_parent_id uuid, p_name text, p_ledger_code text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid; parent public.categories;
begin
  if not public.has_permission(p_group_id, 'financeiro:configurar') then raise exception 'sem_permissao_para_alterar_rubricas_neste_grupo'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 100 then raise exception 'informe_um_nome_com_2_a_100_caracteres'; end if;
  parent := public.check_category_parent(p_group_id, p_parent_id, 0);
  insert into public.categories(group_id, parent_id, position, name, ledger_code, kind)
  values (p_group_id, parent.id, public.next_category_position(parent.id), trim(p_name), nullif(trim(p_ledger_code), ''), parent.kind)
  returning id into new_id;
  perform public.renumber_categories(p_group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'category.created', 'category', new_id::text, public.category_snapshot(new_id));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.create_debt_lines(p_group_id uuid, p_debt_date date, p_lines jsonb) RETURNS uuid[]
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  line jsonb;
  item jsonb;
  item_lot public.inventory_lots;
  line_id uuid;
  line_associate uuid;
  line_category uuid;
  line_description text;
  line_amount bigint;
  has_items boolean;
  total bigint;
  position_ integer;
  result uuid[] := '{}';
begin
  if not public.can_create_debts(p_group_id) then raise exception 'sem_permissao_para_lancar_no_financeiro'; end if;
  if p_debt_date is null then raise exception 'informe_a_data'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'informe_ao_menos_uma_linha_de_divida'; end if;
  for line in select value from jsonb_array_elements(p_lines) loop
    line_associate := nullif(line->>'associate_id', '')::uuid;
    line_category := nullif(line->>'category_id', '')::uuid;
    line_description := nullif(trim(line->>'description'), '');
    has_items := jsonb_typeof(line->'items') = 'array' and jsonb_array_length(line->'items') > 0;
    if not exists (select 1 from public.associates where id = line_associate and group_id = p_group_id and active) then
      raise exception 'escolha_o_associado_de_cada_linha_de_divida';
    end if;
    if not exists (select 1 from public.categories where id = line_category and group_id = p_group_id and active and kind = 'receita') then
      raise exception 'escolha_a_rubrica_de_receita_de_cada_linha_de_divida';
    end if;
    if line_description is null or char_length(line_description) not between 2 and 200 then raise exception 'descricao_de_2_a_200_caracteres'; end if;
    if has_items and not public.category_sells_items(line_category) then raise exception '%', public.err('a_rubrica_da_linha_nao_vende_itens_do_inventario', jsonb_build_array(line_description)); end if;
    line_amount := coalesce(nullif(line->>'amount_cents', '')::bigint, 0);
    if not has_items and line_amount <= 0 then raise exception '%', public.err('informe_o_valor_da_linha', jsonb_build_array(line_description)); end if;

    perform 1 from public.debts where associate_id = line_associate for update;
    insert into public.debts(group_id, associate_id, debt_date, amount_cents, description, category_id, origin, created_by, updated_by)
    values (p_group_id, line_associate, p_debt_date, greatest(line_amount, 1), line_description, line_category,
      case when has_items then 'venda'::public.debt_origin else 'manual' end, auth.uid(), auth.uid())
    returning id into line_id;
    if has_items then
      total := 0;
      position_ := 0;
      for item in select value from jsonb_array_elements(line->'items') loop
        item_lot := null;
        select * into item_lot from public.inventory_lots where id = nullif(item->>'lot_id', '')::uuid and group_id = p_group_id and for_sale;
        if item_lot.id is null then raise exception 'lote_a_venda_invalido'; end if;
        if coalesce((item->>'quantity')::integer, 0) <= 0 then raise exception 'informe_a_quantidade_de_cada_item_vendido'; end if;
        if (item->>'unit_price_cents')::bigint is null or (item->>'unit_price_cents')::bigint < 0 then raise exception 'informe_o_preco_de_cada_item_vendido'; end if;
        insert into public.entry_sale_items(group_id, debt_id, material_id, lot_id, quantity, unit_price_cents, position)
        values (p_group_id, line_id, item_lot.material_id, item_lot.id, (item->>'quantity')::integer, (item->>'unit_price_cents')::bigint, position_);
        total := total + (item->>'quantity')::integer * (item->>'unit_price_cents')::bigint;
        position_ := position_ + 1;
      end loop;
      if total <= 0 then raise exception 'a_venda_precisa_de_valor_maior_que_zero'; end if;
      update public.debts set amount_cents = total where id = line_id;
      perform public.sync_sales(null, line_id);
    end if;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'debt.created', 'debt', line_id::text, jsonb_build_object('after', public.debt_snapshot(line_id)));
    result := result || line_id;
  end loop;
  return result;
end;
$$;

CREATE OR REPLACE FUNCTION public.create_entry_from_statement_line(p_statement_line_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_notes text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  line public.statement_lines%rowtype;
  new_entry_id uuid;
begin
  select * into line from public.statement_lines where id = p_statement_line_id for update;
  if line.id is null or not public.has_permission(line.group_id, 'extrato:conciliar') then raise exception 'linha_do_extrato_nao_encontrada_ou_sem_permissao'; end if;
  if line.status <> 'aberta' then raise exception 'a_linha_do_extrato_ja_foi_conciliada_ou_ignorada'; end if;
  if p_total_cents is distinct from line.amount_cents then raise exception 'o_total_do_lancamento_precisa_ser_igual_ao_valor_da_linha_do'; end if;

  new_entry_id := public.create_ledger_entry(line.group_id, coalesce(p_entry_date, line.line_date), p_name, p_payment_method_id,
    p_document, p_document_filed, p_total_cents, p_splits, line.account_id, p_notes);
  perform public.link_reconciliation(array[line.id], array[new_entry_id]);
  return new_entry_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.create_ledger_entry(p_group_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_entry_id uuid; entry_account uuid;
begin
  if not public.has_permission(p_group_id, 'financeiro:lancar') then raise exception 'sem_permissao_para_lancar_neste_grupo'; end if;
  if public.entry_touches_debts(null, p_splits) and not public.has_permission(p_group_id, 'dividas:ver-nomes') then
    raise exception 'sem_permissao_para_lancar_dividas';
  end if;
  perform public.validate_entry_totals(p_total_cents, p_splits);
  if not exists (select 1 from public.payment_methods where id = p_payment_method_id and group_id = p_group_id and active) then
    raise exception 'forma_de_pagamento_invalida';
  end if;
  if p_account_id is not null and not exists (select 1 from public.accounts where id = p_account_id and group_id = p_group_id and active) then
    raise exception 'conta_invalida';
  end if;
  if char_length(p_notes) > 2000 then raise exception 'observacoes_no_maximo_2_000_caracteres'; end if;
  entry_account := public.resolve_entry_account(p_group_id, p_payment_method_id, p_account_id);

  insert into public.ledger_entries (group_id, entry_date, name, account_id, payment_method_id, document, document_filed, total_cents, created_by, notes)
  values (p_group_id, p_entry_date, trim(p_name), entry_account, p_payment_method_id, nullif(trim(p_document), ''), coalesce(p_document_filed, false), p_total_cents, auth.uid(), nullif(trim(p_notes), ''))
  returning id into new_entry_id;

  perform public.write_entry_splits(new_entry_id, p_group_id, p_splits);
  perform public.sync_entry_sales(new_entry_id);
  return new_entry_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.create_payment_method(p_group_id uuid, p_name text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare new_id uuid;
begin
  if not public.has_permission(p_group_id, 'financeiro:configurar') then raise exception 'sem_permissao_para_alterar_formas_de_pagamento_neste_grupo'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'informe_um_nome_com_2_a_60_caracteres'; end if;
  if exists (select 1 from public.payment_methods where group_id = p_group_id and lower(name) = lower(trim(p_name))) then
    raise exception 'ja_existe_uma_forma_de_pagamento_com_esse_nome';
  end if;
  insert into public.payment_methods(group_id, name) values (p_group_id, trim(p_name)) returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'payment_method.created', 'payment_method', new_id::text, jsonb_build_object('name', trim(p_name)));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.debt_rows(p_group_id uuid) RETURNS TABLE(id uuid, debt_date date, amount_cents bigint, paid_cents bigint, description text, agreement text, associate_id uuid, associate_name text, debtor_number integer, payments jsonb, category_id uuid, category_label text, origin public.debt_origin, origin_entry_id uuid, fee_year integer, fee_month integer, updated_at timestamp with time zone)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  with access as (select public.has_permission(p_group_id, 'dividas:ver') as member, public.has_permission(p_group_id, 'dividas:ver-nomes') as names,
    public.can_read_finance(p_group_id) as entries),
  debtors as (
    select associate_id, dense_rank() over (order by min(created_at), min(debt_date), associate_id)::integer as debtor_number
    from public.debts where group_id = p_group_id group by associate_id
  )
  select d.id, d.debt_date, d.amount_cents, public.debt_paid_cents(d.id), d.description, acc.agreement,
    case when access.names then d.associate_id end,
    case when access.names then a.name end,
    debtors.debtor_number,
    case when access.names then coalesce((
      select jsonb_agg(jsonb_build_object('entryId', case when access.entries then e.id end, 'entryDate', e.entry_date, 'entryName', case when access.entries then e.name end, 'splitId', s.id, 'amountCents', s.amount_cents)
        order by e.entry_date, e.id)
      from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id where s.debt_id = d.id), '[]'::jsonb) end,
    d.category_id, concat_ws(' ', c.code, c.name), d.origin,
    case when access.names and access.entries then d.origin_entry_id end,
    r.year, r.month, d.updated_at
  from public.debts d
  cross join access
  join public.associates a on a.id = d.associate_id
  join debtors on debtors.associate_id = d.associate_id
  join public.categories c on c.id = d.category_id
  left join public.fee_records r on r.id = d.fee_record_id
  left join public.debt_accounts acc on acc.associate_id = d.associate_id
  where d.group_id = p_group_id and access.member
  order by d.debt_date desc, d.created_at desc;
$$;

CREATE OR REPLACE FUNCTION public.delete_associate_movement(p_movement_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare movement public.associate_movements%rowtype;
begin
  select * into movement from public.associate_movements where id = p_movement_id for update;
  if movement.id is null or not public.has_permission(movement.group_id, 'mensalidades:editar') then raise exception 'movimentacao_nao_encontrada_ou_sem_permissao'; end if;
  delete from public.associate_movements where id = p_movement_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (movement.group_id, auth.uid(), 'associate.movement_removed', 'associate', movement.associate_id::text,
    jsonb_build_object('date', movement.movement_date, 'kind', movement.kind, 'reason', movement.reason));
end;
$$;

CREATE OR REPLACE FUNCTION public.delete_debt(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare debt_group uuid; before_state jsonb;
begin
  select group_id into debt_group from public.debts where id = p_id;
  if debt_group is null or not public.has_permission(debt_group, 'dividas:editar') then raise exception 'divida_nao_encontrada_ou_sem_permissao'; end if;
  if exists (select 1 from public.entry_splits where debt_id = p_id) then
    raise exception 'a_divida_tem_pagamento_exclua_ou_troque_os_rateios_que_a';
  end if;
  if exists (select 1 from public.debts where id = p_id and fee_record_id is not null) then
    raise exception 'divida_de_mensalidade_mude_o_mes_na_grade_de_mensalidades';
  end if;
  before_state := public.debt_snapshot(p_id);
  -- itens vendidos voltam ao estoque (022)
  delete from public.entry_sale_items where debt_id = p_id;
  perform public.sync_sales(null, p_id);
  delete from public.debts where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (debt_group, auth.uid(), 'debt.deleted', 'debt', p_id::text, jsonb_build_object('before', before_state));
end;
$$;

CREATE OR REPLACE FUNCTION public.delete_entry_attachment(p_attachment_id uuid) RETURNS text
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare attachment public.entry_attachments;
begin
  select * into attachment from public.entry_attachments where id = p_attachment_id for update;
  if attachment.id is null or not public.has_permission(attachment.group_id, 'financeiro:lancar') then raise exception 'anexo_nao_encontrado_ou_sem_permissao'; end if;
  delete from public.entry_attachments where id = p_attachment_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (attachment.group_id, auth.uid(), 'ledger_entry.attachment_removed', 'ledger_entry', attachment.entry_id::text,
    jsonb_build_object('attachment_id', attachment.id, 'file_name', attachment.file_name, 'content_type', attachment.content_type,
      'size_bytes', attachment.size_bytes, 'storage_path', attachment.storage_path));
  return attachment.storage_path;
end;
$$;

CREATE OR REPLACE FUNCTION public.delete_import_profile(p_profile_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  profile public.import_profiles;
  used_by int;
begin
  select * into profile from public.import_profiles where id = p_profile_id for update;
  if profile.id is null or not public.has_permission(profile.group_id, 'extrato:conciliar') then raise exception 'perfil_nao_encontrado'; end if;
  select count(*) into used_by from public.statement_imports where profile_id = profile.id;

  delete from public.import_profiles where id = profile.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (profile.group_id, auth.uid(), 'import_profile.deleted', 'import_profile', profile.id::text,
    jsonb_build_object('before', jsonb_build_object('name', profile.name, 'format', profile.format,
      'header_signature', profile.header_signature, 'settings', profile.settings), 'imports', used_by));
  return jsonb_build_object('imports', used_by);
end;
$$;

CREATE OR REPLACE FUNCTION public.delete_failed_notes(p_group_id uuid, p_items jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  item jsonb;
  line text;
  event public.audit_events%rowtype;
  entry_row public.ledger_entries%rowtype;
  written integer := 0;
begin
  if not public.has_permission(p_group_id, 'financeiro:editar-em-lote') then raise exception 'sem_permissao_acoes_em_lote_sao_do_administrador_do'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'acao_em_lote_invalida'; end if;

  for item in select value from jsonb_array_elements(p_items) loop
    line := btrim(coalesce(item->>'line', ''), E' \t\r\n');
    if line = '' or char_length(line) > 300 then raise exception 'acao_em_lote_invalida'; end if;

    select * into event from public.audit_events a
    where a.group_id = p_group_id and a.action = 'ledger_entry.delete_failed' and a.entity_type = 'ledger_entry'
      and a.entity_id = item->>'id' and a.actor_id = auth.uid() and not a.details ? 'note'
    order by a.id desc limit 1
    for update;
    if event.id is null then continue; end if;

    select * into entry_row from public.ledger_entries where id = (item->>'id')::uuid and group_id = p_group_id for update;
    if entry_row.id is null then continue; end if;

    if event.details->>'field' = 'review_note' then
      update public.ledger_entries
      set review_note = public.append_entry_note(entry_row.review_note, line, 500), updated_at = now()
      where id = entry_row.id;
    else
      update public.ledger_entries
      set notes = public.append_entry_note(entry_row.notes, line, 2000), updated_at = now()
      where id = entry_row.id;
    end if;
    update public.audit_events set details = details || jsonb_build_object('note', line) where id = event.id;
    written := written + 1;
  end loop;
  return written;
end;
$$;

CREATE OR REPLACE FUNCTION public.delete_ledger_entry(p_entry_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid;
begin
  select group_id into entry_group from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.has_permission(entry_group, 'financeiro:lancar') then raise exception 'lancamento_nao_encontrado_ou_sem_permissao'; end if;
  if public.entry_touches_debts(p_entry_id, null) and not public.has_permission(entry_group, 'dividas:ver-nomes') then
    raise exception 'sem_permissao_para_lancar_dividas';
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.deleted', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('before', public.ledger_entry_snapshot(p_entry_id)));
  -- dívidas geradas pela diferença (023): saem junto se não tiverem pagamento
  if exists (select 1 from public.debts d join public.entry_splits s on s.debt_id = d.id where d.origin_entry_id = p_entry_id and s.entry_id <> p_entry_id) then
    raise exception 'este_lancamento_gerou_divida_que_ja_tem_pagamento_exclua_ou';
  end if;
  delete from public.debts where origin_entry_id = p_entry_id;
  -- itens vendidos voltam ao estoque (019)
  delete from public.entry_sale_items where entry_id = p_entry_id;
  perform public.sync_entry_sales(p_entry_id);
  delete from public.ledger_entries where id = p_entry_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.delete_statement_import(p_import_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  import_row public.statement_imports%rowtype;
  set_ids uuid[];
  unlinked int := 0;
  removed int;
begin
  select * into import_row from public.statement_imports where id = p_import_id for update;
  if import_row.id is null or not public.has_permission(import_row.group_id, 'extrato:conciliar') then raise exception 'importacao_nao_encontrada_ou_sem_permissao'; end if;
  select array_agg(distinct rl.link_set_id) into set_ids
  from public.reconciliation_links rl join public.statement_lines l on l.id = rl.statement_line_id
  where l.import_id = p_import_id;
  if set_ids is not null then unlinked := public.dissolve_reconciliation_sets(set_ids, 'importação desfeita'); end if;
  delete from public.statement_lines where import_id = p_import_id;
  get diagnostics removed = row_count;
  delete from public.statement_imports where id = p_import_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (import_row.group_id, auth.uid(), 'statement.import_deleted', 'statement_import', p_import_id::text,
    jsonb_build_object('account_id', import_row.account_id, 'file_name', import_row.file_name,
      'period_from', import_row.period_from, 'period_to', import_row.period_to, 'lines', removed, 'unlinked_sets', unlinked));
  return jsonb_build_object('lines', removed, 'unlinked', unlinked);
end;
$$;

CREATE OR REPLACE FUNCTION public.donation_receipt_cancel(p_receipt_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare r public.donation_receipts%rowtype; line text;
begin
  select * into r from public.donation_receipts where id = p_receipt_id for update;
  if r.id is null or not public.has_permission(r.group_id, 'recibos:emitir') then
    raise exception 'recibo_nao_encontrado_ou_sem_permissao_para_cancelar';
  end if;
  if r.canceled_at is not null then raise exception 'recibo_ja_cancelado'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'informe_o_motivo_do_cancelamento'; end if;
  update public.donation_receipts set canceled_at = now(), canceled_by = auth.uid(), cancel_reason = btrim(p_reason)
    where id = r.id;
  if r.kind = 'pagamento' and r.entry_id is not null then
    line := public.receipt_notes_line(r.number, r.year);
    -- só a linha exata do recibo; se alguém a apagou ou mudou, a observação fica como está
    update public.ledger_entries e
    set notes = array_to_string(array(
          select case when l = line and char_length(e.notes) + 12 <= 2000 then l || ' (cancelado)' else l end
          from unnest(string_to_array(e.notes, E'\n')) with ordinality as u(l, i) order by i), E'\n'),
        updated_at = now()
    where e.id = r.entry_id and line = any(string_to_array(e.notes, E'\n'));
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (r.group_id, auth.uid(), 'ledger_entry.receipt_canceled', 'ledger_entry', coalesce(r.entry_id::text, ''),
    jsonb_build_object('receipt_id', r.id, 'kind', r.kind, 'number', r.number, 'year', r.year,
      'reason', btrim(p_reason)));
end;
$$;

CREATE OR REPLACE FUNCTION public.donation_receipt_issue(p_entry_id uuid, p_donor_name text, p_donor_document text, p_amount_cents bigint, p_received_on date, p_payment_kind text, p_payment_other text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare e public.ledger_entries%rowtype; signature uuid; used bigint; y int; n int; new_id uuid;
begin
  select * into e from public.ledger_entries where id = p_entry_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'recibos:emitir') then
    raise exception 'lancamento_nao_encontrado_ou_sem_permissao_para_emitir';
  end if;
  if e.total_cents <= 0 then raise exception 'recibo_de_doacao_so_para_lancamento_de_receita'; end if;
  if exists (select 1 from public.donation_receipt_waivers where entry_id = e.id) then
    raise exception 'este_lancamento_esta_dispensado_de_recibo_doacao_de_empresa';
  end if;
  if char_length(btrim(coalesce(p_donor_name, ''))) < 3 then raise exception 'informe_o_nome_completo_do_doador'; end if;
  if not (public.cpf_valid(p_donor_document) or public.cnpj_valid(p_donor_document)) then
    raise exception 'cpf_ou_cnpj_do_doador_invalido';
  end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'informe_o_valor_da_doacao'; end if;
  if p_received_on is null then raise exception 'informe_a_data_do_recebimento'; end if;
  if p_payment_kind is null or p_payment_kind not in ('pix', 'transferencia', 'dinheiro', 'outra') then
    raise exception 'escolha_a_forma_de_pagamento';
  end if;
  if p_payment_kind = 'outra' and char_length(btrim(coalesce(p_payment_other, ''))) < 2 then
    raise exception 'especifique_a_outra_forma_de_pagamento';
  end if;
  select coalesce(sum(amount_cents), 0) into used from public.donation_receipts
    where entry_id = e.id and canceled_at is null;
  if used + p_amount_cents > e.total_cents then
    raise exception '%', public.err('o_valor_passa_do_total_do_lancamento_r_ja_em_outros_recibos', jsonb_build_array(public.brl(used)));
  end if;
  select id into signature from public.donation_signatures where group_id = e.group_id
    order by created_at desc, id desc limit 1;
  if signature is null then
    raise exception 'cadastre_a_assinatura_do_presidente_em_configuracoes_recibos';
  end if;

  y := extract(year from p_received_on)::int;
  -- numeração sem buracos nem repetição: uma emissão por vez por grupo e ano
  perform pg_advisory_xact_lock(hashtextextended('donation_receipt:' || e.group_id || ':' || y, 0));
  select coalesce(max(number), 0) + 1 into n from public.donation_receipts
    where group_id = e.group_id and kind = 'doacao' and year = y;

  insert into public.donation_receipts(group_id, kind, year, number, entry_id, signature_id, donor_name, donor_document,
    amount_cents, received_on, payment_kind, payment_other, entry_reference, issued_by)
  values (e.group_id, 'doacao', y, n, e.id, signature, btrim(p_donor_name), p_donor_document, p_amount_cents,
    p_received_on, p_payment_kind, case when p_payment_kind = 'outra' then btrim(p_payment_other) end,
    to_char(e.entry_date, 'DD/MM/YYYY') || ' · ' || e.name, auth.uid())
  returning id into new_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_issued', 'ledger_entry', e.id::text,
    jsonb_build_object('receipt_id', new_id, 'kind', 'doacao', 'number', n, 'year', y,
      'donor_name', btrim(p_donor_name), 'amount_cents', p_amount_cents));
  return new_id;
end;
$_$;

CREATE OR REPLACE FUNCTION public.donation_signature_set(p_group_id uuid, p_president_name text, p_president_cpf text, p_png bytea DEFAULT NULL::bytea) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare image bytea := p_png; previous public.donation_signatures%rowtype; new_id uuid;
begin
  if not public.has_permission(p_group_id, 'recibos:configurar') then
    raise exception 'sem_permissao_a_assinatura_dos_recibos_e_do_administrador_do';
  end if;
  if char_length(btrim(coalesce(p_president_name, ''))) < 3 then raise exception 'informe_o_nome_do_presidente'; end if;
  if not public.cpf_valid(p_president_cpf) then raise exception 'cpf_do_presidente_invalido'; end if;
  select * into previous from public.donation_signatures where group_id = p_group_id
    order by created_at desc, id desc limit 1;
  if image is null then
    if previous.id is null then raise exception 'envie_a_imagem_da_assinatura_png'; end if;
    image := previous.png;
  end if;
  if substring(image from 1 for 8) <> '\x89504e470d0a1a0a'::bytea then raise exception 'a_assinatura_precisa_ser_um_png'; end if;
  if octet_length(image) > 1048576 then raise exception 'assinatura_no_maximo_1_mb'; end if;
  insert into public.donation_signatures(group_id, president_name, president_cpf, png, created_by)
    values (p_group_id, btrim(p_president_name), p_president_cpf, image, auth.uid()) returning id into new_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'donation_signature.updated', 'group', p_group_id::text,
    jsonb_build_object('signature_id', new_id,
      'before', case when previous.id is null then null else jsonb_build_object('president_name', previous.president_name) end,
      'after', jsonb_build_object('president_name', btrim(p_president_name)),
      'image_changed', p_png is not null));
  return new_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.donation_waiver_remove(p_entry_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare w public.donation_receipt_waivers%rowtype;
begin
  select * into w from public.donation_receipt_waivers where entry_id = p_entry_id for update;
  if w.entry_id is null or not public.has_permission(w.group_id, 'recibos:emitir') then
    raise exception 'dispensa_nao_encontrada_ou_sem_permissao';
  end if;
  delete from public.donation_receipt_waivers where entry_id = w.entry_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (w.group_id, auth.uid(), 'ledger_entry.receipt_waiver_removed', 'ledger_entry', w.entry_id::text,
    jsonb_build_object('donor_name', w.donor_name));
end;
$$;

CREATE OR REPLACE FUNCTION public.donation_waiver_set(p_entry_id uuid, p_donor_name text, p_donor_cnpj text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare e public.ledger_entries%rowtype;
begin
  select * into e from public.ledger_entries where id = p_entry_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'recibos:emitir') then
    raise exception 'lancamento_nao_encontrado_ou_sem_permissao_para_dispensar_o';
  end if;
  if e.total_cents <= 0 then raise exception 'dispensa_de_recibo_so_para_lancamento_de_receita'; end if;
  if exists (select 1 from public.donation_receipts where entry_id = e.id and canceled_at is null) then
    raise exception 'o_lancamento_ja_tem_recibo_emitido_cancele_o_recibo_antes_de';
  end if;
  if char_length(btrim(coalesce(p_donor_name, ''))) < 3 then raise exception 'informe_o_nome_da_empresa_doadora'; end if;
  if not public.cnpj_valid(p_donor_cnpj) then raise exception 'cnpj_da_empresa_invalido'; end if;
  insert into public.donation_receipt_waivers(entry_id, group_id, donor_name, donor_cnpj, created_by)
    values (e.id, e.group_id, btrim(p_donor_name), p_donor_cnpj, auth.uid())
  on conflict (entry_id) do update set donor_name = excluded.donor_name, donor_cnpj = excluded.donor_cnpj,
    created_by = excluded.created_by, created_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_waived', 'ledger_entry', e.id::text,
    jsonb_build_object('donor_name', btrim(p_donor_name)));
end;
$$;

CREATE OR REPLACE FUNCTION public.enrollment_registration_payment(p_id uuid, p_entry_date date, p_payment_method_id uuid, p_paid_cents bigint, p_owed_cents bigint) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
-- Pagamento do registro anotado no assistente do POP 01: recebido vira lançamento de receita na rubrica do registro
-- (Configurações › Mensalidades), o que falta vira linha de dívida do associado; o lançamento fica para revisar.
-- Devolve o lançamento (nulo quando só há dívida).
declare
  e public.associate_enrollments%rowtype;
  person public.associates%rowtype;
  income uuid;
  entry_name text;
  new_entry uuid;
  owed jsonb := '[]'::jsonb;
begin
  select * into e from public.associate_enrollments where id = p_id;
  if e.id is null or not public.can_write_associates(e.group_id) then raise exception 'inscricao_nao_encontrada_ou_sem_permissao'; end if;
  if not public.has_permission(e.group_id, 'financeiro:lancar') then raise exception 'sem_permissao_para_lancar_no_financeiro'; end if;
  if e.finished_at is not null then raise exception 'a_inscricao_ja_foi_concluida'; end if;
  if p_entry_date is null then raise exception 'informe_a_data'; end if;
  if coalesce(p_paid_cents, 0) < 0 or coalesce(p_owed_cents, 0) < 0 then raise exception 'valores_do_registro_nao_podem_ser_negativos'; end if;
  if coalesce(p_paid_cents, 0) = 0 and coalesce(p_owed_cents, 0) = 0 then raise exception 'informe_o_valor_pago_ou_a_divida_do_registro'; end if;
  select * into person from public.associates where id = e.associate_id;
  select s.income_category_id into income from public.registration_settings s
    join public.categories c on c.id = s.income_category_id and c.active and c.kind = 'receita'
    where s.group_id = e.group_id;
  if income is null then raise exception 'configure_a_rubrica_de_receita_do_registro'; end if;
  entry_name := left('Registro escoteiro — ' || upper(person.name), 200);
  if coalesce(p_owed_cents, 0) > 0 then
    owed := jsonb_build_array(jsonb_build_object('kind', 'divida', 'category_id', income, 'associate_id', person.id,
      'description', 'Registro escoteiro', 'amount_cents', p_owed_cents));
  end if;
  if coalesce(p_paid_cents, 0) > 0 then
    if p_payment_method_id is null then raise exception 'escolha_a_forma_de_pagamento'; end if;
    new_entry := public.create_ledger_entry(e.group_id, p_entry_date, entry_name, p_payment_method_id, null, false,
      p_paid_cents, jsonb_build_array(jsonb_build_object('category_id', income, 'associate_id', person.id,
        'description', 'Registro escoteiro', 'amount_cents', p_paid_cents)) || owed,
      null, 'Anotado na inscrição (POP 01).');
    update public.ledger_entries set review_status = 'para_revisar' where id = new_entry;
  else
    perform public.create_debt_lines(e.group_id, p_entry_date, owed);
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'enrollment.payment', 'associate', person.id::text,
    jsonb_strip_nulls(jsonb_build_object('enrollment_id', e.id, 'flow', e.flow, 'entry_id', new_entry,
      'paid_cents', nullif(p_paid_cents, 0), 'owed_cents', nullif(p_owed_cents, 0))));
  return new_entry;
end;
$$;

CREATE OR REPLACE FUNCTION public.entry_debt_lines(p_entry_id uuid) RETURNS TABLE(id uuid, category_id uuid, description text, associate_id uuid, amount_cents bigint, paid_cents bigint)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select d.id, d.category_id, d.description, case when public.has_permission(e.group_id, 'dividas:ver-nomes') then d.associate_id end, d.amount_cents, public.debt_paid_cents(d.id)
  from public.debts d join public.ledger_entries e on e.id = d.origin_entry_id
  where d.origin_entry_id = p_entry_id and public.has_permission(e.group_id, 'financeiro:ver-lancamentos')
  order by d.created_at, d.id;
$$;

CREATE OR REPLACE FUNCTION public.entry_external_ids(p_entry_id uuid) RETURNS text[]
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(distinct l.external_id order by l.external_id) filter (where l.external_id is not null), '{}')
  from public.reconciliation_links rl
  join public.statement_line_refs l on l.id = rl.statement_line_id
  where rl.ledger_entry_id = p_entry_id;
$$;

CREATE OR REPLACE FUNCTION public.entry_bank_moment(p_entry_id uuid) RETURNS TABLE(bank_time time without time zone, bank_seq bigint)
    LANGUAGE sql STABLE ROWS 1
    AS $$
  -- sem `SET search_path` de propósito: com ele o Postgres não embute a função na view e a chama linha a linha
  -- hora e ordem no extrato da linha mais antiga vinculada ao lançamento (nada quando não está conciliado)
  select l.line_time, l.seq
  from public.reconciliation_links rl
  join public.statement_line_refs l on l.id = rl.statement_line_id
  where rl.ledger_entry_id = p_entry_id
  order by l.line_date, l.line_time nulls last, l.seq
  limit 1;
$$;

CREATE OR REPLACE FUNCTION public.fee_month_cents(p_associate_id uuid, p_year integer) RETURNS bigint
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  individual bigint;
  settings public.fee_year_settings;
  rank integer;
begin
  select monthly_cents into individual from public.fee_associate_prices p
  where p.associate_id = p_associate_id and p.year = p_year and public.has_permission(p.group_id, 'mensalidades:ver');
  if individual is not null then return individual; end if;
  select s.* into settings from public.fee_year_settings s join public.associates a on a.group_id = s.group_id
  where a.id = p_associate_id and s.year = p_year;
  if settings.group_id is null or not public.has_permission(settings.group_id, 'mensalidades:ver') then return null; end if;
  if settings.monthly_cents is null then return null; end if;
  if settings.sibling_discount_pct > 0 then
    rank := public.fee_sibling_rank(p_associate_id, p_year);
    if rank >= settings.sibling_discount_from then
      return round(settings.monthly_cents * (100 - settings.sibling_discount_pct) / 100);
    end if;
  end if;
  return settings.monthly_cents;
end;
$$;

CREATE OR REPLACE FUNCTION public.finance_sale_lots(p_group_id uuid) RETURNS TABLE(id uuid, material_id uuid, material_name text, variant text, location_path text, condition public.inventory_condition, expires_on date, for_sale boolean, sale_price_cents bigint, quantity integer)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select l.id, l.material_id, m.name, l.variant, p.path, l.condition, l.expires_on, l.for_sale, l.sale_price_cents, l.quantity
  from public.inventory_lots l
  join public.inventory_materials m on m.id = l.material_id
  left join public.inventory_location_paths p on p.id = l.location_id
  left join public.inventory_material_variants w on w.material_id = l.material_id and w.variant = l.variant
  where l.group_id = p_group_id and (public.can_read_finance(p_group_id) or public.has_permission(p_group_id, 'dividas:ver-nomes'))
    and ((l.for_sale and l.quantity > 0) or exists (select 1 from public.entry_sale_items i where i.lot_id = l.id))
  order by m.name, l.variant is not null, w.position nulls last, l.variant, p.path, l.sale_price_cents;
$$;

CREATE OR REPLACE FUNCTION public.flag_ledger_entries_for_review(p_group_id uuid, p_entry_ids uuid[], p_reason text) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  reason text := nullif(trim(p_reason), '');
  flagged record;
  total integer := 0;
begin
  if not public.has_permission(p_group_id, 'financeiro:lancar') then
    raise exception 'sem_permissao_para_sinalizar_lancamentos_neste_grupo';
  end if;
  if (select count(distinct x) from unnest(p_entry_ids) x) > 1 and not public.has_permission(p_group_id, 'financeiro:editar-em-lote') then
    raise exception 'sinalizar_em_lote_e_do_administrador_do_financeiro_sinalize';
  end if;
  if reason is null then raise exception 'escreva_o_motivo_o_que_precisa_ser_conferido'; end if;
  if char_length(reason) > 500 then raise exception 'motivo_longo_demais_ate_500_caracteres'; end if;
  if exists (select 1 from unnest(p_entry_ids) x
             where not exists (select 1 from public.ledger_entries e where e.id = x and e.group_id = p_group_id)) then
    raise exception 'lancamento_nao_encontrado_neste_grupo';
  end if;

  for flagged in
    with before as (
      select id, review_status, review_note from public.ledger_entries
      where group_id = p_group_id and id = any(p_entry_ids)
      for update
    )
    update public.ledger_entries e set review_status = 'para_revisar', review_note = reason
    from before b
    where e.id = b.id and (b.review_status <> 'para_revisar' or b.review_note is distinct from reason)
    returning e.id, b.review_status as previous_status, b.review_note as previous_note
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.flagged', 'ledger_entry', flagged.id::text,
      jsonb_strip_nulls(jsonb_build_object(
        'reason', reason,
        'previous_note', flagged.previous_note,
        'was_reviewed', flagged.previous_status = 'revisado',
        'bulk', case when cardinality(p_entry_ids) > 1 then true end)));
    total := total + 1;
  end loop;
  return total;
end;
$$;

CREATE OR REPLACE FUNCTION public.ignore_statement_line(p_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_group uuid; line_status public.statement_line_status;
begin
  select group_id, status into line_group, line_status from public.statement_lines where id = p_id for update;
  if line_group is null or not public.has_permission(line_group, 'extrato:conciliar') then raise exception 'linha_do_extrato_nao_encontrada_ou_sem_permissao'; end if;
  if line_status <> 'aberta' then raise exception 'so_linhas_abertas_podem_ser_ignoradas'; end if;
  if char_length(trim(coalesce(p_reason, ''))) not between 2 and 200 then raise exception 'informe_o_motivo_ate_200_caracteres'; end if;
  update public.statement_lines set status = 'ignorada', ignored_reason = trim(p_reason) where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (line_group, auth.uid(), 'statement_line.ignored', 'statement_line', p_id::text, jsonb_build_object('reason', trim(p_reason)));
end;
$$;

CREATE OR REPLACE FUNCTION public.import_ledger_entries_guard(p_group_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  if not public.can_import_finance(p_group_id) then raise exception 'importar_lancamentos_e_do_administrador_do_financeiro'; end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.import_statement_lines(p_account_id uuid, p_profile_id uuid, p_profile_settings jsonb, p_file_name text, p_period_from date, p_period_to date, p_opening_balance_cents bigint, p_closing_balance_cents bigint, p_lines jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  account_group uuid;
  account_active boolean;
  used_settings jsonb := p_profile_settings;
  line jsonb;
  idx bigint;
  total int;
  inserted int;
  skipped int;
  first_date date;
  last_date date;
  new_import_id uuid;
begin
  select group_id, active into account_group, account_active from public.accounts where id = p_account_id;
  if account_group is null or not public.has_permission(account_group, 'extrato:conciliar') then raise exception 'conta_nao_encontrada_ou_sem_permissao'; end if;
  if not account_active then raise exception 'a_conta_esta_inativa'; end if;

  if p_profile_id is not null then
    select coalesce(used_settings, p.settings) into used_settings from public.import_profiles p where p.id = p_profile_id and p.group_id = account_group;
    if not found then raise exception 'perfil_de_importacao_invalido'; end if;
  end if;
  if used_settings is not null and jsonb_typeof(used_settings) <> 'object' then raise exception 'configuracoes_do_perfil_invalidas'; end if;

  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'nenhuma_linha_para_importar'; end if;
  total := jsonb_array_length(p_lines);
  if total > 10000 then raise exception 'arquivo_grande_demais_importe_no_maximo_10_000_linhas_por'; end if;

  for line, idx in select value, ordinality from jsonb_array_elements(p_lines) with ordinality
  loop
    if jsonb_typeof(line) <> 'object' then raise exception '%', public.err('linha_formato_invalido', jsonb_build_array(idx)); end if;
    if jsonb_typeof(line->'date') is distinct from 'string' or (line->>'date') !~ '^\d{4}-\d{2}-\d{2}$'
      or not pg_input_is_valid(line->>'date', 'date') then
      raise exception '%', public.err('linha_data_invalida', jsonb_build_array(idx));
    end if;
    if (case when jsonb_typeof(line->'amountCents') = 'number' and pg_input_is_valid(line->>'amountCents', 'bigint')
      then (line->>'amountCents')::bigint = 0 else true end) then
      raise exception '%', public.err('linha_valor_invalido_centavos_inteiros_diferente_de_zero', jsonb_build_array(idx));
    end if;
    if jsonb_typeof(line->'description') is distinct from 'string' or char_length(trim(line->>'description')) not between 1 and 500 then
      raise exception '%', public.err('linha_historico_obrigatorio_ate_500_caracteres', jsonb_build_array(idx));
    end if;
    if exists (select 1 from unnest(array['kind', 'counterparty', 'externalId', 'payee']) k
      where line ? k and jsonb_typeof(line->k) <> 'null' and (jsonb_typeof(line->k) <> 'string' or char_length(line->>k) > 200)) then
      raise exception '%', public.err('linha_tipo_favorecido_ou_identificador_invalido_texto_de_ate', jsonb_build_array(idx));
    end if;
    if exists (select 1 from unnest(array['trnType', 'checkNumber', 'reference']) k
      where line ? k and jsonb_typeof(line->k) <> 'null' and (jsonb_typeof(line->k) <> 'string' or char_length(line->>k) > case k when 'trnType' then 20 else 60 end)) then
      raise exception '%', public.err('linha_trntype_checknum_ou_refnum_invalido', jsonb_build_array(idx));
    end if;
    if line ? 'time' and jsonb_typeof(line->'time') <> 'null'
      and (jsonb_typeof(line->'time') <> 'string' or (line->>'time') !~ '^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$') then
      raise exception '%', public.err('linha_hora_invalida', jsonb_build_array(idx));
    end if;
    if line ? 'position' and jsonb_typeof(line->'position') <> 'null'
      and (jsonb_typeof(line->'position') <> 'number' or not pg_input_is_valid(line->>'position', 'integer') or (line->>'position')::int < 0) then
      raise exception '%', public.err('linha_posicao_invalida', jsonb_build_array(idx));
    end if;
    if line ? 'skip' and jsonb_typeof(line->'skip') not in ('boolean', 'null') then raise exception '%', public.err('linha_skip_invalido', jsonb_build_array(idx)); end if;
    if line ? 'balanceCents' and jsonb_typeof(line->'balanceCents') <> 'null'
      and (jsonb_typeof(line->'balanceCents') <> 'number' or not pg_input_is_valid(line->>'balanceCents', 'bigint')) then
      raise exception '%', public.err('linha_saldo_invalido_centavos_inteiros', jsonb_build_array(idx));
    end if;
  end loop;

  select min((value->>'date')::date), max((value->>'date')::date) into first_date, last_date from jsonb_array_elements(p_lines);
  if coalesce(p_period_from, first_date) > coalesce(p_period_to, last_date) then raise exception 'periodo_invalido'; end if;

  insert into public.statement_imports(group_id, account_id, profile_id, profile_settings, file_name, imported_by,
    period_from, period_to, opening_balance_cents, closing_balance_cents)
  values (account_group, p_account_id, p_profile_id, used_settings, coalesce(nullif(trim(p_file_name), ''), 'extrato'), auth.uid(),
    coalesce(p_period_from, first_date), coalesce(p_period_to, last_date), p_opening_balance_cents, p_closing_balance_cents)
  returning id into new_import_id;

  with input as (
    select t.ord,
      (t.v->>'date')::date as line_date,
      (t.v->>'time')::time as line_time,
      (t.v->>'position')::int as position,
      (t.v->>'amountCents')::bigint as amount_cents,
      trim(t.v->>'description') as description,
      nullif(trim(t.v->>'kind'), '') as kind,
      nullif(trim(t.v->>'counterparty'), '') as counterparty,
      nullif(trim(t.v->>'externalId'), '') as external_id,
      (t.v->>'balanceCents')::bigint as balance_cents,
      upper(nullif(trim(t.v->>'trnType'), '')) as trn_type,
      nullif(trim(t.v->>'checkNumber'), '') as check_number,
      nullif(trim(t.v->>'reference'), '') as reference,
      nullif(trim(t.v->>'payee'), '') as payee,
      coalesce((t.v->>'skip')::boolean, false) as skip
    from jsonb_array_elements(p_lines) with ordinality as t(v, ord)
  ), numbered as (
    select input.*, row_number() over (
      partition by line_date, amount_cents, public.statement_description_key(description) order by ord) as occurrence
    from input
  )
  insert into public.statement_lines(group_id, account_id, import_id, line_date, description, kind, counterparty,
    external_id, amount_cents, balance_cents, fingerprint, trn_type, check_number, reference, payee, line_time)
  select account_group, p_account_id, new_import_id, line_date, description, kind, counterparty,
    external_id, amount_cents, balance_cents,
    public.statement_line_fingerprint(p_account_id, line_date, amount_cents, description, occurrence::int),
    trn_type, check_number, reference, payee, line_time
  -- na ordem do extrato (`position`, do mais antigo ao mais novo), que `seq` guarda
  from numbered where not skip order by position nulls last, ord
  on conflict do nothing;
  get diagnostics inserted = row_count;
  select count(*) into skipped from jsonb_array_elements(p_lines) v where coalesce((v->>'skip')::boolean, false);

  update public.statement_imports set line_count = inserted, duplicate_count = total - skipped - inserted where id = new_import_id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (account_group, auth.uid(), 'statement.imported', 'statement_import', new_import_id::text,
    jsonb_build_object('account_id', p_account_id, 'profile_id', p_profile_id, 'file_name', p_file_name,
      'period_from', coalesce(p_period_from, first_date), 'period_to', coalesce(p_period_to, last_date),
      'inserted', inserted, 'skipped_duplicates', total - skipped - inserted, 'skipped_by_user', skipped));

  return jsonb_build_object('import_id', new_import_id, 'inserted', inserted, 'skipped_duplicates', total - skipped - inserted,
    'skipped_by_user', skipped);
end;
$_$;

CREATE OR REPLACE FUNCTION public.ledger_entries_contributor_review() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  -- fora do app (manutenção) e quem revisa gravam direto; os demais deixam para revisar
  if auth.uid() is null or public.has_permission(coalesce(new.group_id, old.group_id), 'financeiro:revisar-lancamentos')
    or not public.has_permission(coalesce(new.group_id, old.group_id), 'financeiro:lancar') then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.review_status = 'revisado' or exists (
      select 1 from public.audit_events a
      where a.entity_type = 'ledger_entry' and a.entity_id = old.id::text and a.action in ('ledger_entry.reviewed', 'ledger_entry.flagged')
    ) then
      raise exception 'lancamento_ja_revisado_peca_a_um_editor_do_financeiro_para';
    end if;
    return old;
  end if;
  new.review_status := 'para_revisar';
  new.reviewed_by := null;
  new.reviewed_at := null;
  return new;
end;
$$;

CREATE OR REPLACE FUNCTION public.ledger_entry_history(p_entry_id uuid) RETURNS TABLE(id bigint, created_at timestamp with time zone, action text, actor_email text, details jsonb)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid; sees_documents boolean;
begin
  select e.group_id into entry_group from public.ledger_entries e where e.id = p_entry_id;
  if entry_group is null then
    -- excluído ou agrupado: o grupo vem do próprio evento, e só para quem lê o Financeiro dele
    select ev.group_id into entry_group from public.audit_events ev
    where ev.entity_type = 'ledger_entry' and ev.entity_id = p_entry_id::text
      and ev.action in ('ledger_entry.deleted', 'ledger_entry.merged')
      and public.has_permission(ev.group_id, 'financeiro:ver-lancamentos')
    order by ev.created_at desc limit 1;
    if entry_group is null then return; end if;
  elsif not public.has_permission(entry_group, 'financeiro:ver-lancamentos') then
    return;
  end if;
  sees_documents := public.can_see_statement_documents(entry_group);
  return query
  select ev.id, ev.created_at, ev.action, u.email::text,
    case when sees_documents then ev.details else public.mask_cpf(ev.details::text)::jsonb end
  from public.audit_events ev
  left join auth.users u on u.id = ev.actor_id
  where ev.group_id = entry_group
    and (
      (ev.entity_type = 'ledger_entry' and ev.entity_id = p_entry_id::text)
      or (ev.entity_type = 'reconciliation' and ev.details->'ledger_entry_ids' ? p_entry_id::text)
      or (ev.action = 'reconciliation.suggestion_rejected' and ev.details->>'ledger_entry_id' = p_entry_id::text)
    )
  order by ev.created_at desc, ev.id desc
  limit 500;
end;
$$;

CREATE OR REPLACE FUNCTION public.ledger_entry_undo_review(p_id uuid, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  e public.ledger_entries;
  change record;
  previous jsonb;
  current_state jsonb;
begin
  select * into e from public.ledger_entries where id = p_id for update;
  if not found or not public.has_permission(e.group_id, 'financeiro:revisar-lancamentos') or e.review_status <> 'para_revisar' then
    raise exception 'lancamento_fora_da_revisao_ou_sem_permissao';
  end if;
  if nullif(trim(p_reason), '') is null or char_length(p_reason) > 400 then raise exception 'informe_o_motivo_com_ate_400_caracteres'; end if;
  select id, details, created_at into change from public.audit_events
  where group_id = e.group_id and entity_id = e.id::text and action = 'ledger_entry.updated'
  order by id desc limit 1;
  current_state := public.ledger_entry_snapshot(e.id);
  if not found or change.details->'after' is distinct from current_state or change.created_at <= e.reviewed_at then
    raise exception 'sem_versao_anterior_confirmada_corrija_o_lancamento_pelo';
  end if;
  previous := change.details->'before';
  if previous is null or previous - array['name', 'notes'] is distinct from current_state - array['name', 'notes'] then
    raise exception 'esta_alteracao_requer_correcao_no_lancamento';
  end if;
  update public.ledger_entries set name = previous->>'name', notes = previous->>'notes', updated_at = now()
  where id = e.id;
  perform public.review_ledger_entries(e.group_id, array[e.id]);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.review_undone', 'ledger_entry', e.id::text,
    jsonb_build_object('reason', trim(p_reason), 'audit_id', change.id, 'before', current_state, 'after', previous));
end;
$$;

CREATE OR REPLACE FUNCTION public.link_reconciliation(p_statement_line_ids uuid[], p_ledger_entry_ids uuid[]) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  line_ids uuid[];
  entry_ids uuid[];
  set_id uuid := gen_random_uuid();
  first_group uuid;
  first_account uuid;
  line_count int;
  entry_count int;
  line_sum bigint;
  entry_sum bigint;
  moved record;
begin
  select coalesce(array_agg(distinct x), '{}') into line_ids from unnest(p_statement_line_ids) x where x is not null;
  select coalesce(array_agg(distinct x), '{}') into entry_ids from unnest(p_ledger_entry_ids) x where x is not null;
  line_count := cardinality(line_ids);
  entry_count := cardinality(entry_ids);
  if line_count = 0 or entry_count = 0 then raise exception 'selecione_ao_menos_uma_linha_do_extrato_e_um_lancamento'; end if;
  if line_count > 1 and entry_count > 1 then
    raise exception 'vincule_uma_linha_a_varios_lancamentos_ou_um_lancamento_a';
  end if;
  if line_count > 200 or entry_count > 200 then raise exception 'selecao_grande_demais'; end if;

  -- trava as linhas e os lançamentos na mesma ordem para evitar corridas
  perform 1 from public.statement_lines where id = any(line_ids) order by id for update;
  perform 1 from public.ledger_entries where id = any(entry_ids) order by id for update;

  select min(group_id::text)::uuid, min(account_id::text)::uuid into first_group, first_account
  from public.statement_lines where id = any(line_ids);
  if first_group is null or not public.has_permission(first_group, 'extrato:conciliar') then raise exception 'linha_do_extrato_nao_encontrada_ou_sem_permissao'; end if;

  if (select count(*) from public.statement_lines where id = any(line_ids) and group_id = first_group and account_id = first_account) <> line_count then
    raise exception 'as_linhas_do_extrato_precisam_ser_da_mesma_conta';
  end if;
  if (select count(*) from public.ledger_entries where id = any(entry_ids) and group_id = first_group) <> entry_count then
    raise exception 'lancamento_nao_encontrado_ou_sem_permissao';
  end if;
  -- Lançamentos ainda em "A definir" (digitados sem conta) passam para a conta do extrato ao vincular.
  for moved in
    update public.ledger_entries e set account_id = first_account, updated_at = now()
    from public.accounts a
    where e.id = any(entry_ids) and a.id = e.account_id and a.name = 'A definir' and a.group_id = first_group
    returning e.id, a.id as from_account
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (first_group, auth.uid(), 'ledger_entry.account_changed', 'ledger_entry', moved.id::text,
      jsonb_build_object('from', moved.from_account, 'to', first_account, 'reason', 'conciliação'));
  end loop;
  if exists (select 1 from public.ledger_entries where id = any(entry_ids) and account_id <> first_account) then
    raise exception 'os_lancamentos_precisam_ser_da_mesma_conta_do_extrato';
  end if;
  if exists (select 1 from public.statement_lines where id = any(line_ids) and status <> 'aberta') then
    raise exception 'alguma_linha_do_extrato_ja_foi_conciliada_ou_ignorada';
  end if;
  if exists (select 1 from public.reconciliation_links where ledger_entry_id = any(entry_ids)) then
    raise exception 'algum_lancamento_ja_esta_conciliado';
  end if;
  if exists (select 1 from public.ledger_entries where id = any(entry_ids) and outside_statement) then
    raise exception 'algum_lancamento_esta_marcado_como_fora_do_extrato';
  end if;

  select sum(amount_cents) into line_sum from public.statement_lines where id = any(line_ids);
  select sum(total_cents) into entry_sum from public.ledger_entries where id = any(entry_ids);
  if line_sum <> entry_sum then
    raise exception '%', public.err('as_somas_nao_batem_extrato_e_lancamentos_centavos', jsonb_build_array(line_sum, entry_sum));
  end if;

  -- cada lado soma o próprio valor: 1:N usa o total de cada lançamento; N:1, o valor de cada linha
  if line_count = 1 then
    insert into public.reconciliation_links(statement_line_id, ledger_entry_id, amount_cents, created_by, link_set_id)
    select line_ids[1], e.id, e.total_cents, auth.uid(), set_id from public.ledger_entries e where e.id = any(entry_ids);
  else
    insert into public.reconciliation_links(statement_line_id, ledger_entry_id, amount_cents, created_by, link_set_id)
    select l.id, entry_ids[1], l.amount_cents, auth.uid(), set_id from public.statement_lines l where l.id = any(line_ids);
  end if;

  update public.statement_lines set status = 'conciliada' where id = any(line_ids);

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (first_group, auth.uid(), 'reconciliation.linked', 'reconciliation', set_id::text,
    jsonb_build_object('account_id', first_account, 'statement_line_ids', to_jsonb(line_ids),
      'ledger_entry_ids', to_jsonb(entry_ids), 'amount_cents', line_sum));
  return set_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.my_group_ids(p_check text) RETURNS uuid[]
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(array_agg(m.group_id), '{}'::uuid[])
  from public.memberships m
  where m.user_id = auth.uid() and case p_check
    when 'read_finance' then public.can_read_finance(m.group_id)
    when 'read_tasks' then public.can_read_tasks(m.group_id)
    when 'read_spaces' then public.can_read_tasks(m.group_id) or public.has_permission(m.group_id, 'espacos:configurar')
      or public.has_permission(m.group_id, 'espacos:confirmar-reservas') or public.has_permission(m.group_id, 'espacos:reservar-para-todos')
    when 'read_associates' then public.can_read_associates(m.group_id)
    when 'read_inventory' then public.can_read_inventory(m.group_id)
    when 'open_finance' then public.can_open_finance(m.group_id)
    when 'finance_summary' then public.has_permission(m.group_id, 'financeiro:ver-resumo')
    when 'finance_people' then public.can_read_finance(m.group_id) or public.has_permission(m.group_id, 'mensalidades:ver')
      or public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'reconcile' then public.has_permission(m.group_id, 'extrato:conciliar')
    when 'read_receipts' then public.has_permission(m.group_id, 'recibos:ver')
    when 'read_fees' then public.has_permission(m.group_id, 'mensalidades:ver')
    when 'read_debtors' then public.has_permission(m.group_id, 'dividas:ver-nomes')
    when 'publish_finance' then public.has_permission(m.group_id, 'site:publicar-contas')
    when 'member' then true
  end;
$$;

CREATE OR REPLACE FUNCTION public.move_ledger_entries_account(p_entry_ids uuid[], p_account_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  entry_ids uuid[];
  entry_count int;
  target_group uuid;
  moved record;
  moved_count int := 0;
  unlinked_count int;
begin
  select coalesce(array_agg(distinct x), '{}') into entry_ids from unnest(p_entry_ids) x where x is not null;
  entry_count := cardinality(entry_ids);
  if entry_count = 0 then raise exception 'selecione_ao_menos_um_lancamento'; end if;
  if entry_count > 500 then raise exception 'selecao_grande_demais_no_maximo_500_lancamentos_por_vez'; end if;

  select group_id into target_group from public.accounts where id = p_account_id and active;
  if target_group is null then raise exception 'conta_invalida'; end if;
  if not public.has_permission(target_group, 'financeiro:editar-em-lote') then raise exception 'sem_permissao_acoes_em_lote_sao_do_administrador_do'; end if;

  perform 1 from public.ledger_entries where id = any(entry_ids) order by id for update;
  if (select count(*) from public.ledger_entries where id = any(entry_ids) and group_id = target_group) <> entry_count then
    raise exception 'lancamento_nao_encontrado_ou_sem_permissao';
  end if;

  select count(distinct rl.link_set_id) into unlinked_count
  from public.reconciliation_links rl
  join public.ledger_entries e on e.id = rl.ledger_entry_id
  where e.id = any(entry_ids) and e.account_id <> p_account_id;

  for moved in
    update public.ledger_entries e set account_id = p_account_id, updated_at = now()
    from (select id, account_id from public.ledger_entries where id = any(entry_ids) and account_id <> p_account_id) old
    where e.id = old.id
    returning e.id, old.account_id as from_account
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (target_group, auth.uid(), 'ledger_entry.account_changed', 'ledger_entry', moved.id::text,
      jsonb_build_object('from', moved.from_account, 'to', p_account_id, 'reason', 'em lote'));
    moved_count := moved_count + 1;
  end loop;

  return jsonb_build_object('moved', moved_count, 'unchanged', entry_count - moved_count, 'unlinked', unlinked_count);
end;
$$;

CREATE OR REPLACE FUNCTION public.open_debts(p_group_id uuid) RETURNS TABLE(id uuid, associate_id uuid, category_id uuid, description text, debt_date date, amount_cents bigint, open_cents bigint)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select d.id, d.associate_id, d.category_id, d.description, d.debt_date, d.amount_cents, d.amount_cents - public.debt_paid_cents(d.id)
  from public.debts d
  where d.group_id = p_group_id and public.can_create_debts(p_group_id) and d.amount_cents > public.debt_paid_cents(d.id)
  order by d.debt_date, d.created_at;
$$;

CREATE OR REPLACE FUNCTION public.payment_receipt_issue(p_entry_id uuid, p_payee_name text, p_payee_document text, p_amount_cents bigint, p_received_on date, p_description text, p_payment_kind text, p_payment_other text DEFAULT NULL::text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare e public.ledger_entries%rowtype; used bigint; y int; n int; new_id uuid; line text; new_notes text;
begin
  select * into e from public.ledger_entries where id = p_entry_id for update;
  if e.id is null or not public.has_permission(e.group_id, 'recibos:emitir') then
    raise exception 'lancamento_nao_encontrado_ou_sem_permissao_para_emitir';
  end if;
  if e.total_cents >= 0 then raise exception 'recibo_de_pagamento_so_para_lancamento_de_despesa'; end if;
  if char_length(btrim(coalesce(p_payee_name, ''))) < 3 then raise exception 'informe_o_nome_completo_de_quem_recebeu'; end if;
  if not (public.cpf_valid(p_payee_document) or public.cnpj_valid(p_payee_document)) then
    raise exception 'cpf_ou_cnpj_de_quem_recebeu_invalido';
  end if;
  if coalesce(p_amount_cents, 0) <= 0 then raise exception 'informe_o_valor_pago'; end if;
  if p_received_on is null then raise exception 'informe_a_data_do_recebimento'; end if;
  if char_length(btrim(coalesce(p_description, ''))) < 3 then raise exception 'informe_a_que_se_refere_o_pagamento'; end if;
  if char_length(btrim(p_description)) > 300 then raise exception 'descricao_no_maximo_300_caracteres'; end if;
  if p_payment_kind is null or p_payment_kind not in ('pix', 'transferencia', 'dinheiro', 'outra') then
    raise exception 'escolha_a_forma_de_pagamento';
  end if;
  if p_payment_kind = 'outra' and char_length(btrim(coalesce(p_payment_other, ''))) < 2 then
    raise exception 'especifique_a_outra_forma_de_pagamento';
  end if;
  select coalesce(sum(amount_cents), 0) into used from public.donation_receipts
    where entry_id = e.id and canceled_at is null;
  if used + p_amount_cents > -e.total_cents then
    raise exception '%', public.err('o_valor_passa_do_total_do_lancamento_r_ja_em_outros_recibos', jsonb_build_array(public.brl(used)));
  end if;

  y := extract(year from p_received_on)::int;
  -- numeração própria dos recibos de pagamento, sem buracos nem repetição
  perform pg_advisory_xact_lock(hashtextextended('payment_receipt:' || e.group_id || ':' || y, 0));
  select coalesce(max(number), 0) + 1 into n from public.donation_receipts
    where group_id = e.group_id and kind = 'pagamento' and year = y;

  line := public.receipt_notes_line(n, y);
  new_notes := case when coalesce(btrim(e.notes), '') = '' then line else rtrim(e.notes, E'\n ') || E'\n' || line end;
  if char_length(new_notes) > 2000 then
    raise exception 'a_observacao_do_lancamento_esta_cheia_encurte_a_para_caber_o';
  end if;

  insert into public.donation_receipts(group_id, kind, year, number, entry_id, donor_name, donor_document,
    amount_cents, received_on, description, payment_kind, payment_other, entry_reference, issued_by)
  values (e.group_id, 'pagamento', y, n, e.id, btrim(p_payee_name), p_payee_document, p_amount_cents, p_received_on,
    btrim(p_description), p_payment_kind, case when p_payment_kind = 'outra' then btrim(p_payment_other) end,
    to_char(e.entry_date, 'DD/MM/YYYY') || ' · ' || e.name, auth.uid())
  returning id into new_id;

  update public.ledger_entries set notes = new_notes, updated_at = now() where id = e.id;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (e.group_id, auth.uid(), 'ledger_entry.receipt_issued', 'ledger_entry', e.id::text,
    jsonb_build_object('receipt_id', new_id, 'kind', 'pagamento', 'number', n, 'year', y,
      'donor_name', btrim(p_payee_name), 'amount_cents', p_amount_cents, 'notes_line', line));
  return new_id;
end;
$_$;

CREATE OR REPLACE FUNCTION public.preview_statement_lines(p_account_id uuid, p_period_from date, p_period_to date, p_lines jsonb) RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare account_group uuid; result jsonb;
begin
  select group_id into account_group from public.accounts where id = p_account_id;
  if account_group is null or not public.has_permission(account_group, 'extrato:conciliar') then raise exception 'conta_nao_encontrada_ou_sem_permissao'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then raise exception 'linhas_invalidas_2'; end if;
  if jsonb_array_length(p_lines) > 10000 then raise exception 'arquivo_grande_demais_no_maximo_10_000_linhas_por_vez'; end if;

  with input as (
    select t.ord,
      (t.v->>'date')::date as line_date,
      (t.v->>'amountCents')::bigint as amount_cents,
      trim(t.v->>'description') as description,
      nullif(trim(t.v->>'externalId'), '') as external_id
    from jsonb_array_elements(p_lines) with ordinality as t(v, ord)
  ), numbered as (
    select input.*, public.statement_line_fingerprint(p_account_id, line_date, amount_cents, description,
      (row_number() over (partition by line_date, amount_cents, public.statement_description_key(description) order by ord))::int) as fingerprint
    from input
  ), exact as (
    select n.ord, coalesce(
      (select l.id from public.statement_lines l where l.account_id = p_account_id and l.fingerprint = n.fingerprint),
      (select l.id from public.statement_lines l where l.account_id = p_account_id and n.external_id is not null
        and l.external_id = n.external_id and l.line_date = n.line_date and l.amount_cents = n.amount_cents)
    ) as match_id
    from numbered n
  ), unexplained as (
    -- linhas já gravadas na conta que nenhuma linha do arquivo repete exatamente
    select l.* from public.statement_lines l
    where l.account_id = p_account_id and l.status <> 'ignorada'
      and l.line_date between coalesce(p_period_from, (select min(line_date) from input)) and coalesce(p_period_to, (select max(line_date) from input))
      and not exists (select 1 from exact e where e.match_id = l.id)
  ), classified as (
    select n.ord, n.line_date, n.amount_cents, e.match_id,
      case when e.match_id is not null then null else (
        select u.id from unexplained u where u.line_date = n.line_date and u.amount_cents = n.amount_cents order by u.id limit 1
      ) end as suspect_id
    from numbered n join exact e on e.ord = n.ord
  )
  select jsonb_build_object(
    'lines', coalesce((select jsonb_agg(jsonb_build_object(
        'index', c.ord,
        'status', case when c.match_id is not null then 'importada' when c.suspect_id is not null then 'suspeita' else 'nova' end,
        'matchDescription', (select l.description from public.statement_lines l where l.id = coalesce(c.match_id, c.suspect_id)),
        'matchStatus', (select l.status from public.statement_lines l where l.id = coalesce(c.match_id, c.suspect_id))
      ) order by c.ord) from classified c), '[]'::jsonb),
    'orphans', coalesce((select jsonb_agg(jsonb_build_object(
        'id', u.id, 'date', u.line_date, 'description', u.description, 'amountCents', u.amount_cents, 'status', u.status
      ) order by u.line_date, u.amount_cents)
      from unexplained u where not exists (select 1 from classified c where c.suspect_id = u.id)), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

CREATE OR REPLACE FUNCTION public.realized_by_month(p_group_id uuid, p_year integer) RETURNS TABLE(category_id uuid, month integer, amount_cents bigint)
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select s.category_id, extract(month from e.entry_date)::int as month, sum(s.amount_cents)::bigint as amount_cents
  from public.entry_splits s
  join public.ledger_entries e on e.id = s.entry_id
  where e.group_id = p_group_id and public.has_permission(p_group_id, 'financeiro:ver-resumo')
    and e.entry_date >= make_date(p_year, 1, 1)
    and e.entry_date < make_date(p_year + 1, 1, 1)
  group by s.category_id, extract(month from e.entry_date);
$$;

CREATE OR REPLACE FUNCTION public.registration_renew(p_request_id uuid, p_group_id uuid, p_associate_id uuid, p_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid, p_notes text) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  person public.associates;
  validity_id uuid;
  validity_directorate public.directorate;
  year_id uuid;
  old_validity jsonb;
  old_year jsonb;
  new_date date;
  new_year integer := extract(year from now() at time zone 'America/Sao_Paulo');
  new_entry uuid;
  previous_request public.registration_renewal_reviews;
begin
  if not public.has_permission(p_group_id, 'financeiro:lancar') then raise exception 'sem_permissao_para_registrar_a_renovacao'; end if;
  select * into person from public.associates where id = p_associate_id and group_id = p_group_id and active for update;
  if not found then raise exception 'associado_ativo_nao_encontrado'; end if;
  select * into previous_request from public.registration_renewal_reviews where id = p_request_id;
  if found then
    if previous_request.associate_id <> person.id or previous_request.created_by is distinct from auth.uid()
      or previous_request.entry_id is null then raise exception 'esta_renovacao_ja_foi_registrada'; end if;
    return previous_request.entry_id;
  end if;
  if exists (select 1 from public.registration_renewal_reviews where associate_id = person.id and decision is null) then
    raise exception 'ja_existe_uma_renovacao_para_revisar_na_ficha_do_associado';
  end if;
  if p_total_cents >= 0 or not exists (
    select 1 from jsonb_array_elements(p_splits) s
    join public.categories c on c.id = (s->>'category_id')::uuid
    where c.group_id = p_group_id and c.kind = 'despesa'
      and not exists (
        select 1 from public.registration_settings r where r.group_id = p_group_id
          and r.expense_category_id is not null and r.expense_category_id <> c.id
      )
      and (s->>'associate_id')::uuid = person.id and (s->>'amount_cents')::bigint < 0
  ) then raise exception 'vincule_ao_associado_um_rateio_de_despesa_da_renovacao'; end if;

  select i.id, i.directorate into validity_id, validity_directorate
  from public.control_items i
  left join public.control_statuses s on s.item_id = i.id and s.associate_id = person.id
  where i.group_id = p_group_id and i.active and i.value_kind = 'data'
    and lower(trim(i.name)) = 'validade do registro'
    and public.control_item_applies(i.id, public.associate_audience_of(person.id))
  order by s.valid_until desc nulls last, i.position, i.id
  limit 1;
  select id into year_id from public.control_items
  where group_id = p_group_id and active and value_kind = 'ano' and lower(trim(name)) = 'ano-base do registro'
    and public.control_item_applies(id, public.associate_audience_of(person.id))
  order by (directorate = validity_directorate) desc, position, id
  limit 1;
  if validity_id is null or year_id is null
  then raise exception 'configure_a_validade_e_o_ano_base_do_registro_no_controle_de'; end if;

  perform 1 from public.control_statuses where associate_id = person.id and item_id in (validity_id, year_id)
    order by item_id for update;
  old_validity := public.control_status_snapshot(person.id, validity_id);
  old_year := public.control_status_snapshot(person.id, year_id);
  -- Provisório: a validade gravada é a do prazo de 30 dias (nota "provisório"); o ano conta do pagamento.
  new_date := ((case when person.registration = 'provisorio'
      and (old_validity->>'valid_until' is null or old_validity->>'note' = 'provisório') then p_date
    else (old_validity->>'valid_until')::date end) + interval '12 months')::date;
  if new_date is null then raise exception 'informe_a_validade_anterior_no_controle_de_dados_antes_de'; end if;

  new_entry := public.create_ledger_entry(p_group_id, p_date, p_name, p_payment_method_id, p_document,
    p_document_filed, p_total_cents, p_splits, p_account_id, p_notes);

  insert into public.control_statuses(group_id, associate_id, item_id, status, status_date, valid_until, value_year, updated_by)
  values (p_group_id, person.id, validity_id, 'ok', p_date, new_date, null, auth.uid()),
    (p_group_id, person.id, year_id, 'ok', p_date, null, new_year, auth.uid())
  on conflict (associate_id, item_id) do update set status = excluded.status, status_date = excluded.status_date,
    valid_until = excluded.valid_until, value_year = excluded.value_year,
    note = case when control_statuses.note = 'provisório' then null else control_statuses.note end,
    updated_by = excluded.updated_by, updated_at = now();

  insert into public.registration_renewal_reviews(id, group_id, associate_id, entry_id, validity_item_id, year_item_id,
    previous_validity, previous_year, next_validity, next_year)
  values (p_request_id, p_group_id, person.id, new_entry, validity_id, year_id, old_validity, old_year,
    public.control_status_snapshot(person.id, validity_id), public.control_status_snapshot(person.id, year_id));

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'associate.registration_renewed', 'associate', person.id::text,
    jsonb_build_object('entry_id', new_entry, 'valid_until', new_date, 'value_year', new_year, 'review_id', p_request_id));
  return new_entry;
end;
$$;

CREATE OR REPLACE FUNCTION public.reject_reconciliation_suggestion(p_statement_line_id uuid, p_ledger_entry_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_group uuid;
begin
  select group_id into line_group from public.statement_lines where id = p_statement_line_id;
  if line_group is null or not public.has_permission(line_group, 'extrato:conciliar') then raise exception 'linha_do_extrato_nao_encontrada_ou_sem_permissao'; end if;
  if not exists (select 1 from public.ledger_entries where id = p_ledger_entry_id and group_id = line_group) then
    raise exception 'lancamento_nao_encontrado_ou_sem_permissao';
  end if;
  insert into public.reconciliation_rejections(statement_line_id, ledger_entry_id, rejected_by)
  values (p_statement_line_id, p_ledger_entry_id, auth.uid())
  on conflict do nothing;
  if found then
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (line_group, auth.uid(), 'reconciliation.suggestion_rejected', 'statement_line', p_statement_line_id::text,
      jsonb_build_object('ledger_entry_id', p_ledger_entry_id));
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION public.rename_import_profile(p_profile_id uuid, p_name text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  profile public.import_profiles;
  new_name text := trim(coalesce(p_name, ''));
begin
  select * into profile from public.import_profiles where id = p_profile_id for update;
  if profile.id is null or not public.has_permission(profile.group_id, 'extrato:conciliar') then raise exception 'perfil_nao_encontrado'; end if;
  if char_length(new_name) not between 2 and 80 then raise exception 'informe_um_nome_de_perfil_com_2_a_80_caracteres'; end if;
  if exists (select 1 from public.import_profiles where group_id = profile.group_id and lower(name) = lower(new_name) and id <> profile.id) then
    raise exception 'ja_existe_um_perfil_com_esse_nome';
  end if;
  if new_name = profile.name then return; end if;

  update public.import_profiles set name = new_name, updated_by = auth.uid(), updated_at = now() where id = profile.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (profile.group_id, auth.uid(), 'import_profile.renamed', 'import_profile', profile.id::text,
    jsonb_build_object('before', jsonb_build_object('name', profile.name), 'after', jsonb_build_object('name', new_name)));
end;
$$;

CREATE OR REPLACE FUNCTION public.reopen_statement_line(p_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_group uuid; line_status public.statement_line_status; previous_reason text;
begin
  select group_id, status, ignored_reason into line_group, line_status, previous_reason from public.statement_lines where id = p_id for update;
  if line_group is null or not public.has_permission(line_group, 'extrato:conciliar') then raise exception 'linha_do_extrato_nao_encontrada_ou_sem_permissao'; end if;
  if line_status <> 'ignorada' then raise exception 'so_linhas_ignoradas_podem_ser_reabertas_para_conciliadas'; end if;
  update public.statement_lines set status = 'aberta', ignored_reason = null where id = p_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (line_group, auth.uid(), 'statement_line.reopened', 'statement_line', p_id::text, jsonb_build_object('previous_reason', previous_reason));
end;
$$;

CREATE OR REPLACE FUNCTION public.revenue_invoice_group_save(p_group_id uuid, p_id uuid, p_name text, p_categories uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  saved_id uuid := p_id;
  clean_name text := trim(p_name);
  chosen uuid[] := coalesce(p_categories, '{}');
  previous jsonb;
begin
  if not public.has_permission(p_group_id, 'recibos:emitir') then raise exception 'sem_permissao_para_configurar_os_grupos_de_notas'; end if;
  if clean_name is null or char_length(clean_name) not between 2 and 100 then
    raise exception 'informe_um_nome_de_2_a_100_caracteres';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('revenue_invoice_groups:' || p_group_id, 0));
  if exists (
    select 1 from unnest(chosen) as selected(id)
    left join public.revenue_invoice_eligible_categories c on c.id = selected.id and c.group_id = p_group_id
    where c.id is null
  ) then raise exception 'escolha_apenas_rubricas_de_receita_elegiveis_deste_grupo'; end if;
  if exists (
    select 1 from public.revenue_invoice_group_categories c
    where c.category_id = any(chosen) and c.invoice_group_id is distinct from saved_id
  ) then raise exception 'uma_das_rubricas_selecionadas_ja_pertence_a_outro_grupo_de'; end if;
  if saved_id is null then
    if cardinality(chosen) = 0 then raise exception 'escolha_pelo_menos_uma_rubrica'; end if;
    insert into public.revenue_invoice_groups(group_id, name) values (p_group_id, clean_name) returning id into saved_id;
  else
    select jsonb_build_object('name', g.name, 'categories', array(
      select c.category_id from public.revenue_invoice_group_categories c where c.invoice_group_id = g.id order by c.category_id
    )) into previous
    from public.revenue_invoice_groups g where g.id = saved_id and g.group_id = p_group_id;
    if not found then raise exception 'grupo_de_notas_nao_encontrado'; end if;
    update public.revenue_invoice_groups set name = clean_name where id = saved_id;
  end if;
  delete from public.revenue_invoice_group_categories where invoice_group_id = saved_id and not (category_id = any(chosen));
  insert into public.revenue_invoice_group_categories(category_id, invoice_group_id)
  select distinct id, saved_id from unnest(chosen) as selected(id)
  on conflict (category_id) do nothing;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'finance.revenue_invoice_group_saved', 'revenue_invoice_group', saved_id::text,
    jsonb_build_object('before', previous, 'after', jsonb_build_object('name', clean_name, 'categories', chosen)));
exception when unique_violation then
  raise exception 'ja_existe_um_grupo_de_notas_com_esse_nome';
end;
$$;

CREATE OR REPLACE FUNCTION public.revenue_invoice_register_for_scope(p_group_id uuid, p_invoice_group_id uuid, p_category_id uuid, p_month date, p_number text, p_issued_on date, p_amount_cents bigint) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare invoice_id uuid;
begin
  if not public.has_permission(p_group_id, 'recibos:emitir') then raise exception 'sem_permissao_para_registrar_notas_fiscais'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('revenue_invoice_groups:' || p_group_id, 0));
  if num_nonnulls(p_invoice_group_id, p_category_id) <> 1 or not exists (
    select 1 from public.revenue_invoice_group_totals t
    where t.group_id = p_group_id and t.reference_month = p_month and t.cash_cents > 0
      and t.invoice_group_id is not distinct from p_invoice_group_id
      and t.category_id is not distinct from p_category_id
  ) then raise exception 'nao_ha_receitas_neste_agrupamento_e_mes_atualize_a_pagina'; end if;
  if exists (
    select 1 from public.revenue_invoices i
    left join public.revenue_invoice_group_categories m on m.category_id = i.category_id
    where i.group_id = p_group_id and i.reference_month = p_month and i.number = trim(p_number)
      and coalesce(i.invoice_group_id, m.invoice_group_id) is not distinct from p_invoice_group_id
      and (p_invoice_group_id is not null or i.category_id = p_category_id)
  ) then raise exception 'esta_nota_ja_esta_registrada_para_o_mes_e_agrupamento'; end if;
  insert into public.revenue_invoices(group_id, invoice_group_id, category_id, reference_month, number, issued_on, amount_cents)
  values (p_group_id, p_invoice_group_id, p_category_id, p_month, trim(p_number), p_issued_on, p_amount_cents)
  returning id into invoice_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'finance.revenue_invoice_registered', 'revenue_invoice', invoice_id::text,
    jsonb_build_object('number', trim(p_number), 'invoice_group_id', p_invoice_group_id, 'category_id', p_category_id,
      'reference_month', p_month, 'issued_on', p_issued_on, 'amount_cents', p_amount_cents));
end;
$$;

CREATE OR REPLACE FUNCTION public.review_ledger_entries(p_group_id uuid, p_entry_ids uuid[]) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare done record; total integer := 0;
begin
  if not public.has_permission(p_group_id, 'financeiro:revisar-lancamentos') then raise exception 'sem_permissao_para_revisar_lancamentos_neste_grupo'; end if;
  if (select count(distinct x) from unnest(p_entry_ids) x) > 1 and not public.has_permission(p_group_id, 'financeiro:editar-em-lote') then
    raise exception 'revisar_em_lote_e_do_administrador_do_financeiro_marque_cada';
  end if;
  for done in
    with before as (
      select id, review_note from public.ledger_entries
      where group_id = p_group_id and id = any(p_entry_ids) and review_status = 'para_revisar'
      for update
    )
    update public.ledger_entries e
    set review_status = 'revisado', reviewed_by = auth.uid(), reviewed_at = now(), review_note = null
    from before b where e.id = b.id
    returning e.id, b.review_note
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.reviewed', 'ledger_entry', done.id::text,
      jsonb_strip_nulls(jsonb_build_object('note', done.review_note)));
    total := total + 1;
  end loop;
  return total;
end;
$$;

CREATE OR REPLACE FUNCTION public.save_category_tree(p_group_id uuid, p_nodes jsonb, p_deleted jsonb) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
declare
  node jsonb;
  del jsonb;
  keys jsonb := '{}';
  new_id uuid;
  node_id uuid;
  new_parent uuid;
  target public.categories;
  deleted_ids uuid[];
  before jsonb;
  after jsonb;
  item record;
  bad record;
  created int := 0;
  updated int := 0;
  split_count int := 0;
  moved int;
  entry_count int := 0;
begin
  if not public.has_permission(p_group_id, 'financeiro:configurar') then raise exception 'sem_permissao_para_alterar_rubricas_neste_grupo'; end if;
  if jsonb_typeof(p_nodes) <> 'array' or jsonb_typeof(p_deleted) <> 'array' then raise exception 'dados_invalidos'; end if;
  perform 1 from public.categories where group_id = p_group_id for update;
  select jsonb_object_agg(id, public.category_snapshot(id)) into before from public.categories where group_id = p_group_id;

  select coalesce(array_agg((value->>'id')::uuid), '{}') into deleted_ids from jsonb_array_elements(p_deleted);
  if exists (
    select 1 from unnest(deleted_ids) d
    where not exists (select 1 from public.categories c where c.id = d and c.group_id = p_group_id and not (c.parent_id is null and c.code is not null))
  ) then raise exception 'rubrica_excluida_invalida_as_raizes_1_e_2_nao_saem'; end if;

  -- 1. chaves: rubricas existentes conferidas; novas inseridas fora da árvore (pai e código vêm depois)
  for node in select value from jsonb_array_elements(p_nodes) loop
    if char_length(trim(coalesce(node->>'name', ''))) not between 2 and 100 then
      raise exception '%', public.err('rubrica_informe_um_nome_com_2_a_100_caracteres', jsonb_build_array(coalesce(trim(node->>'name'), '')));
    end if;
    if nullif(node->>'id', '') is null then
      insert into public.categories(group_id, name) values (p_group_id, trim(node->>'name')) returning id into new_id;
      keys := keys || jsonb_build_object(node->>'key', new_id);
      created := created + 1;
    else
      node_id := (node->>'id')::uuid;
      if node_id = any(deleted_ids) or not exists (
        select 1 from public.categories where id = node_id and group_id = p_group_id and not (parent_id is null and code is not null)
      ) then raise exception '%', public.err('rubrica_nao_encontrada_2', jsonb_build_array(node->>'name')); end if;
      keys := keys || jsonb_build_object(node->>'key', node_id);
    end if;
  end loop;

  -- 2. pai, posição, nome, conta contábil e ativa
  for node in select value from jsonb_array_elements(p_nodes) loop
    node_id := (keys->>(node->>'key'))::uuid;
    new_parent := coalesce(keys->>(node->>'parent'), case when node->>'parent' ~ '^[0-9a-f-]{36}$' then node->>'parent' end)::uuid;
    if new_parent is null or new_parent = any(deleted_ids)
      or not exists (select 1 from public.categories where id = new_parent and group_id = p_group_id) then
      raise exception '%', public.err('rubrica_rubrica_pai_invalida_ou_excluida', jsonb_build_array(node->>'name'));
    end if;
    update public.categories set
      parent_id = new_parent,
      position = coalesce((node->>'position')::int, 0),
      name = trim(node->>'name'),
      ledger_code = nullif(trim(node->>'ledgerCode'), ''),
      active = coalesce((node->>'active')::boolean, true),
      sells_items = coalesce((node->>'sellsItems')::boolean, false),
      donation = coalesce((node->>'donation')::boolean, false)
    where id = node_id;
  end loop;

  -- 3. árvore sem ciclos e com até 5 níveis: todas as rubricas com pai precisam ser alcançadas a partir das raízes
  with recursive tree as (
    select id, 0 as depth from public.categories where group_id = p_group_id and parent_id is null and code is not null
    union all
    select c.id, tree.depth + 1 from public.categories c join tree on c.parent_id = tree.id
    where tree.depth < 10 and not c.id = any(deleted_ids)
  )
  select
    (select count(*) from public.categories c where c.group_id = p_group_id and c.parent_id is not null and not c.id = any(deleted_ids)
       and not exists (select 1 from tree where tree.id = c.id)) as orphans,
    (select max(depth) from tree) as depth
  into bad;
  if bad.orphans > 0 then raise exception 'a_arvore_ficou_com_uma_rubrica_dentro_dela_mesma'; end if;
  if bad.depth > 4 then raise exception 'a_arvore_de_rubricas_tem_no_maximo_5_niveis_ex_2_1_1_1_1'; end if;

  -- 4. exclusões: rateios para o destino (com evento no histórico de cada lançamento), depois as rubricas
  for del in select value from jsonb_array_elements(p_deleted) loop
    node_id := (del->>'id')::uuid;
    target := null;
    select * into target from public.categories
    where id = coalesce(keys->>(del->>'target'), case when del->>'target' ~ '^[0-9a-f-]{36}$' then del->>'target' end)::uuid
      and group_id = p_group_id and not id = any(deleted_ids);
    if target.id is null then
      if exists (select 1 from public.entry_splits where category_id = node_id) then
        raise exception '%', public.err('escolha_a_rubrica_que_recebe_os_rateios_de', jsonb_build_array(before->(node_id::text)->>'name'));
      end if;
      continue;
    end if;
    for item in
      select s.entry_id, count(*) as splits from public.entry_splits s where s.category_id = node_id group by s.entry_id
    loop
      entry_count := entry_count + 1;
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'ledger_entry.category_merged', 'ledger_entry', item.entry_id::text,
        jsonb_build_object('from', jsonb_build_array(jsonb_build_object('code', before->(node_id::text)->>'code', 'name', before->(node_id::text)->>'name')),
          'to', jsonb_build_object('id', target.id, 'name', target.name), 'splits', item.splits));
    end loop;
    update public.entry_splits set category_id = target.id where category_id = node_id;
    get diagnostics moved = row_count;
    split_count := split_count + moved;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'category.deleted', 'category', node_id::text,
      jsonb_build_object('before', before->(node_id::text), 'target_id', target.id, 'splits', moved));
  end loop;
  -- exclusões sem destino (sem rateios) também ficam na auditoria
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  select p_group_id, auth.uid(), 'category.deleted', 'category', d::text, jsonb_build_object('before', before->(d::text), 'splits', 0)
  from unnest(deleted_ids) d
  where not exists (select 1 from public.audit_events a where a.entity_type = 'category' and a.entity_id = d::text and a.action = 'category.deleted');
  update public.fee_settings set category_id = null where category_id = any(deleted_ids);
  update public.categories set parent_id = null where id = any(deleted_ids);
  delete from public.categories where id = any(deleted_ids);

  -- 5. códigos e tipos; rateio com o sinal errado para o novo ramo recusa tudo
  perform public.renumber_categories(p_group_id);
  select c.code, c.name, c.kind into bad
  from public.entry_splits s join public.categories c on c.id = s.category_id
  where c.group_id = p_group_id and ((c.kind = 'receita' and s.amount_cents < 0) or (c.kind = 'despesa' and s.amount_cents > 0))
  limit 1;
  if found then
    raise exception '%', public.err('a_rubrica_ficou_em_mas_tem_rateios_de', jsonb_build_array(bad.code, bad.name, case bad.kind when 'receita' then 'Receitas' else 'Despesas' end, case bad.kind when 'receita' then 'despesa (saída)' else 'receita (entrada)' end));
  end if;

  -- 5b. Lojinha (019): só receitas vendem itens; rubrica com itens vendidos continua vendendo
  select c.code, c.name into bad from public.categories c
  where c.group_id = p_group_id and c.sells_items and c.kind is distinct from 'receita' limit 1;
  if found then raise exception '%', public.err('a_rubrica_e_de_despesa_so_receitas_vendem_itens_do', jsonb_build_array(bad.code, bad.name)); end if;
  select c.code, c.name into bad from public.entry_sale_items i join public.entry_splits s on s.id = i.split_id
    join public.categories c on c.id = s.category_id
  where i.group_id = p_group_id and not public.category_sells_items(c.id) limit 1;
  if found then raise exception '%', public.err('a_rubrica_tem_lancamentos_com_itens_vendidos_continue', jsonb_build_array(bad.code, bad.name)); end if;

  -- 5c. Doações (048): só receitas
  select c.code, c.name into bad from public.categories c
  where c.group_id = p_group_id and c.donation and c.kind is distinct from 'receita' limit 1;
  if found then raise exception '%', public.err('a_rubrica_e_de_despesa_so_receitas_sao_doacao', jsonb_build_array(bad.code, bad.name)); end if;

  -- 6. auditoria das criadas e alteradas (inclusive código renumerado)
  for item in select id from public.categories where group_id = p_group_id loop
    after := public.category_snapshot(item.id);
    if not before ? item.id::text then
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'category.created', 'category', item.id::text, after);
    elsif before->(item.id::text) is distinct from after then
      updated := updated + 1;
      insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
      values (p_group_id, auth.uid(), 'category.updated', 'category', item.id::text, jsonb_build_object('before', before->(item.id::text), 'after', after));
    end if;
  end loop;

  return jsonb_build_object('created', created, 'updated', updated, 'deleted', coalesce(array_length(deleted_ids, 1), 0),
    'splits', split_count, 'entries', entry_count);
end;
$_$;

CREATE OR REPLACE FUNCTION public.save_import_profile(p_group_id uuid, p_profile_id uuid, p_name text, p_format text, p_header_signature text, p_settings jsonb) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  profile_id uuid := p_profile_id;
  before_state jsonb;
begin
  if not public.has_permission(p_group_id, 'extrato:conciliar') then raise exception 'sem_permissao_para_alterar_perfis_de_importacao_neste_grupo'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'informe_um_nome_de_perfil_com_2_a_80_caracteres'; end if;
  if p_format is null or p_format not in ('csv', 'ofx') then raise exception 'formato_de_arquivo_invalido'; end if;
  if p_settings is null or jsonb_typeof(p_settings) <> 'object' then raise exception 'configuracoes_do_perfil_invalidas'; end if;
  if exists (select 1 from public.import_profiles where group_id = p_group_id and lower(name) = lower(trim(p_name))
    and id is distinct from p_profile_id) then
    raise exception 'ja_existe_um_perfil_com_esse_nome';
  end if;

  if profile_id is null then
    insert into public.import_profiles(group_id, name, format, header_signature, settings, created_by, updated_by)
    values (p_group_id, trim(p_name), p_format, nullif(trim(p_header_signature), ''), p_settings, auth.uid(), auth.uid())
    returning id into profile_id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'import_profile.created', 'import_profile', profile_id::text,
      jsonb_build_object('name', trim(p_name), 'format', p_format, 'settings', p_settings));
  else
    select jsonb_build_object('name', name, 'format', format, 'header_signature', header_signature, 'settings', settings)
    into before_state from public.import_profiles where id = profile_id and group_id = p_group_id for update;
    if before_state is null then raise exception 'perfil_nao_encontrado'; end if;
    update public.import_profiles set
      name = trim(p_name), format = p_format, header_signature = nullif(trim(p_header_signature), ''),
      settings = p_settings, updated_by = auth.uid(), updated_at = now()
    where id = profile_id;
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'import_profile.updated', 'import_profile', profile_id::text,
      jsonb_build_object('before', before_state, 'after',
        jsonb_build_object('name', trim(p_name), 'format', p_format, 'header_signature', nullif(trim(p_header_signature), ''), 'settings', p_settings)));
  end if;
  return profile_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.set_account_active(p_account_id uuid, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare account_group uuid; cleared int := 0;
begin
  select group_id into account_group from public.accounts where id = p_account_id for update;
  if account_group is null or not public.has_permission(account_group, 'financeiro:configurar') then raise exception 'conta_nao_encontrada_ou_sem_permissao'; end if;
  update public.accounts set active = coalesce(p_active, false), updated_at = now() where id = p_account_id;
  if not coalesce(p_active, false) then
    update public.payment_methods set default_account_id = null where default_account_id = p_account_id;
    get diagnostics cleared = row_count;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (account_group, auth.uid(), case when p_active then 'account.activated' else 'account.deactivated' end, 'account', p_account_id::text,
    jsonb_build_object('active', coalesce(p_active, false), 'cleared_payment_method_defaults', cleared));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_category_active(p_category_id uuid, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare category_group uuid;
begin
  select group_id into category_group from public.categories where id = p_category_id for update;
  if category_group is null or not public.has_permission(category_group, 'financeiro:configurar') then raise exception 'rubrica_nao_encontrada_ou_sem_permissao'; end if;
  update public.categories set active = coalesce(p_active, false) where id = p_category_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (category_group, auth.uid(), case when p_active then 'category.activated' else 'category.deactivated' end, 'category',
    p_category_id::text, jsonb_build_object('active', coalesce(p_active, false)));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_debt_agreement(p_group_id uuid, p_associate_id uuid, p_agreement text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare clean text := nullif(trim(p_agreement), ''); before text;
begin
  if not public.has_permission(p_group_id, 'dividas:editar') then raise exception 'sem_permissao_para_anotar_dividas'; end if;
  if not exists (select 1 from public.associates where id = p_associate_id and group_id = p_group_id) then raise exception 'associado_nao_encontrado_2'; end if;
  if char_length(clean) > 300 then raise exception 'acordo_no_maximo_300_caracteres'; end if;
  select agreement into before from public.debt_accounts where associate_id = p_associate_id;
  insert into public.debt_accounts(group_id, associate_id, agreement, updated_by) values (p_group_id, p_associate_id, clean, auth.uid())
  on conflict (associate_id) do update set agreement = excluded.agreement, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'debt_account.updated', 'associate', p_associate_id::text, jsonb_build_object('before', before, 'after', clean));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_entry_document_filed(p_entry_id uuid, p_filed boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid;
begin
  select group_id into entry_group from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.has_permission(entry_group, 'financeiro:revisar-lancamentos') then raise exception 'lancamento_nao_encontrado_ou_sem_permissao'; end if;
  update public.ledger_entries set document_filed = p_filed, updated_at = now() where id = p_entry_id;
  perform public.set_entry_manual_documents(p_entry_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.document_filed', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('filed', p_filed));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_fee_adult_pays(p_associate_id uuid, p_year integer, p_pays boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare a public.associates;
begin
  select * into a from public.associates where id = p_associate_id;
  if a.id is null or not public.has_permission(a.group_id, 'mensalidades:editar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if a.branch <> 'adulto' then raise exception 'so_adultos_sao_isentos_por_padrao'; end if;
  if p_year not between 2000 and 2100 then raise exception 'ano_invalido'; end if;
  if p_pays then
    insert into public.fee_adult_payers(group_id, associate_id, year, updated_by) values (a.group_id, a.id, p_year, auth.uid())
    on conflict (associate_id, year) do nothing;
  else
    delete from public.fee_adult_payers where associate_id = a.id and year = p_year;
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (a.group_id, auth.uid(), 'fee.adult_pays_set', 'associate', a.id::text, jsonb_build_object('year', p_year, 'pays', p_pays));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_fee_associate_price(p_associate_id uuid, p_year integer, p_monthly_cents bigint, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare associate_group uuid; before_state jsonb; new_reason text := nullif(trim(p_reason), '');
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.has_permission(associate_group, 'mensalidades:editar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if p_year not between 2000 and 2100 then raise exception 'ano_invalido'; end if;
  select jsonb_build_object('monthly_cents', p.monthly_cents, 'reason', p.reason) into before_state
  from public.fee_associate_prices p where p.associate_id = p_associate_id and p.year = p_year;
  if p_monthly_cents is null then
    delete from public.fee_associate_prices where associate_id = p_associate_id and year = p_year;
  else
    if p_monthly_cents < 0 then raise exception 'valor_invalido'; end if;
    if new_reason is null or char_length(new_reason) not between 2 and 120 then raise exception 'informe_o_motivo_2_a_120_caracteres'; end if;
    insert into public.fee_associate_prices(group_id, associate_id, year, monthly_cents, reason, updated_by)
    values (associate_group, p_associate_id, p_year, p_monthly_cents, new_reason, auth.uid())
    on conflict (associate_id, year) do update set monthly_cents = excluded.monthly_cents, reason = excluded.reason,
      updated_by = excluded.updated_by, updated_at = now();
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), case when p_monthly_cents is null then 'fee.price_removed' else 'fee.price_set' end, 'associate',
    p_associate_id::text, jsonb_build_object('year', p_year, 'before', before_state,
      'after', case when p_monthly_cents is null then null else jsonb_build_object('monthly_cents', p_monthly_cents, 'reason', new_reason) end));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_fee_exemption(p_associate_id uuid, p_year integer, p_reason text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare associate_group uuid; reason text := nullif(trim(p_reason), '');
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.has_permission(associate_group, 'mensalidades:editar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if p_year not between 2000 and 2100 then raise exception 'ano_invalido'; end if;
  if reason is null then
    delete from public.fee_exemptions where associate_id = p_associate_id and year = p_year;
  else
    if char_length(reason) not between 2 and 120 then raise exception 'informe_o_motivo_2_a_120_caracteres'; end if;
    insert into public.fee_exemptions(group_id, associate_id, year, reason, updated_by)
    values (associate_group, p_associate_id, p_year, reason, auth.uid())
    on conflict (associate_id, year) do update set reason = excluded.reason, updated_by = excluded.updated_by, updated_at = now();
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), case when reason is null then 'fee.exemption_removed' else 'fee.exempted' end, 'associate', p_associate_id::text,
    jsonb_build_object('year', p_year, 'reason', reason));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_fee_record(p_associate_id uuid, p_year integer, p_month integer, p_status public.fee_status, p_note text, p_split_ids uuid[]) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  associate_group uuid;
  record_id uuid;
  before_state jsonb;
  categories uuid[];
  debt public.debts;
  fee_category uuid;
  month_cents bigint;
begin
  select group_id into associate_group from public.associates where id = p_associate_id;
  if associate_group is null or not public.has_permission(associate_group, 'mensalidades:editar') then raise exception 'associado_nao_encontrado_ou_sem_permissao'; end if;
  if p_month not between 3 and 12 then raise exception 'mes_invalido_marco_a_dezembro'; end if;
  if p_year not between 2000 and 2100 then raise exception 'ano_invalido'; end if;
  if char_length(p_note) > 200 then raise exception 'nota_no_maximo_200_caracteres'; end if;

  select id into record_id from public.fee_records where associate_id = p_associate_id and year = p_year and month = p_month for update;
  before_state := case when record_id is null then null else public.fee_record_snapshot(record_id) end;
  if record_id is not null then select * into debt from public.debts where fee_record_id = record_id for update; end if;

  -- Dívida do mês (023): com pagamento, só pode continuar Não pago ou Pago; sem pagamento, sai ao deixar Não pago.
  if debt.id is not null and coalesce(p_status::text, '') <> 'nao_pago' then
    if exists (select 1 from public.entry_splits where debt_id = debt.id) then
      if p_status is distinct from 'pago' then
        raise exception 'este_mes_tem_divida_com_pagamento_exclua_ou_troque_o_rateio';
      end if;
    else
      delete from public.debts where id = debt.id;
      debt := null;
    end if;
  end if;

  if p_status is null then
    if record_id is not null then delete from public.fee_records where id = record_id; end if;
  else
    categories := public.fee_category_ids(associate_group);
    if exists (
      select 1 from unnest(coalesce(p_split_ids, '{}')) x
      where not exists (select 1 from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
        where s.id = x and e.group_id = associate_group and s.associate_id = p_associate_id and s.category_id = any(categories))
    ) then raise exception 'rateio_invalido_use_um_rateio_de_mensalidade_deste_associado'; end if;

    insert into public.fee_records(group_id, associate_id, year, month, status, note, updated_by)
    values (associate_group, p_associate_id, p_year, p_month, p_status, nullif(trim(p_note), ''), auth.uid())
    on conflict (associate_id, year, month) do update
      set status = excluded.status, note = excluded.note, updated_by = excluded.updated_by, updated_at = now()
    returning id into record_id;
    if debt.id is null or p_status <> 'pago' then
      delete from public.fee_record_splits where fee_record_id = record_id;
      insert into public.fee_record_splits(fee_record_id, split_id)
      select record_id, x from (select distinct unnest(coalesce(p_split_ids, '{}')) as x) d;
    end if;

    -- A dívida do mês precisa da rubrica de mensalidade e do valor do mês; sem eles, o mês fica Não pago sem dívida.
    if p_status = 'nao_pago' and debt.id is null then
      select category_id into fee_category from public.fee_settings where group_id = associate_group;
      select public.fee_month_cents(p_associate_id, p_year) into month_cents;
    end if;
    if p_status = 'nao_pago' and debt.id is null and fee_category is not null and coalesce(month_cents, 0) > 0 then
      insert into public.debts(group_id, associate_id, debt_date, amount_cents, description, category_id, origin, fee_record_id, created_by, updated_by)
      values (associate_group, p_associate_id, make_date(p_year, p_month, 1), month_cents,
        'Mensalidade ' || (array['jan.','fev.','mar.','abr.','mai.','jun.','jul.','ago.','set.','out.','nov.','dez.'])[p_month] || '/' || p_year,
        fee_category, 'mensalidade', record_id, auth.uid(), auth.uid());
    end if;
  end if;

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (associate_group, auth.uid(), 'fee.recorded', 'associate', p_associate_id::text,
    jsonb_build_object('year', p_year, 'month', p_month, 'before', before_state,
      'after', case when p_status is null then null else public.fee_record_snapshot(record_id) end));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_fee_settings(p_group_id uuid, p_due_rule public.fee_due_rule, p_due_day integer, p_category_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare before_state jsonb;
begin
  if not public.has_permission(p_group_id, 'mensalidades:configurar') then raise exception 'sem_permissao_para_alterar_as_configuracoes_de_mensalidade'; end if;
  if p_due_rule is null then raise exception 'escolha_a_regra_de_vencimento'; end if;
  if p_due_rule = 'dia_fixo' and coalesce(p_due_day, 0) not between 1 and 28 then raise exception 'dia_do_vencimento_entre_1_e_28'; end if;
  if p_due_rule = 'dia_util' and coalesce(p_due_day, 0) not between 1 and 20 then raise exception 'dia_util_entre_1_e_20'; end if;
  if p_category_id is not null and not exists (select 1 from public.categories where id = p_category_id and group_id = p_group_id) then
    raise exception 'rubrica_invalida';
  end if;
  select to_jsonb(s) - 'group_id' - 'updated_by' - 'updated_at' into before_state from public.fee_settings s where s.group_id = p_group_id;
  insert into public.fee_settings(group_id, due_rule, due_day, category_id, updated_by)
  values (p_group_id, p_due_rule, case when p_due_rule = 'fim_do_mes' then 10 else p_due_day end, p_category_id, auth.uid())
  on conflict (group_id) do update set due_rule = excluded.due_rule, due_day = excluded.due_day, category_id = excluded.category_id,
    updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'fee.settings_updated', 'group', p_group_id::text,
    jsonb_build_object('before', before_state, 'after', jsonb_build_object('due_rule', p_due_rule, 'due_day', p_due_day, 'category_id', p_category_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_fee_year_settings(p_group_id uuid, p_year integer, p_monthly_cents bigint, p_discount_pct numeric, p_deadline date, p_sibling_pct numeric DEFAULT 0, p_sibling_from integer DEFAULT 2) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare before_state jsonb;
begin
  if not public.has_permission(p_group_id, 'mensalidades:configurar') then raise exception 'sem_permissao_para_alterar_as_configuracoes_de_mensalidade'; end if;
  if p_year not between 2000 and 2100 then raise exception 'ano_invalido'; end if;
  if coalesce(p_monthly_cents, 0) <= 0 then raise exception 'informe_o_valor_da_mensalidade'; end if;
  if coalesce(p_discount_pct, 0) not between 0 and 100 then raise exception 'desconto_entre_0_e_100'; end if;
  if coalesce(p_discount_pct, 0) > 0 and p_deadline is null then raise exception 'informe_a_data_limite_do_desconto'; end if;
  if coalesce(p_sibling_pct, 0) not between 0 and 100 then raise exception 'desconto_de_irmaos_entre_0_e_100'; end if;
  if coalesce(p_sibling_from, 2) not between 2 and 10 then raise exception 'o_desconto_de_irmaos_comeca_do_2_ao_10_irmao'; end if;
  select to_jsonb(s) - 'group_id' - 'updated_by' - 'updated_at' into before_state from public.fee_year_settings s where s.group_id = p_group_id and s.year = p_year;
  insert into public.fee_year_settings(group_id, year, monthly_cents, annual_discount_pct, annual_deadline, sibling_discount_pct,
    sibling_discount_from, updated_by)
  values (p_group_id, p_year, p_monthly_cents, coalesce(p_discount_pct, 0), p_deadline, coalesce(p_sibling_pct, 0),
    coalesce(p_sibling_from, 2), auth.uid())
  on conflict (group_id, year) do update set monthly_cents = excluded.monthly_cents, annual_discount_pct = excluded.annual_discount_pct,
    annual_deadline = excluded.annual_deadline, sibling_discount_pct = excluded.sibling_discount_pct,
    sibling_discount_from = excluded.sibling_discount_from, updated_by = excluded.updated_by, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'fee.year_settings_updated', 'group', p_group_id::text,
    jsonb_build_object('year', p_year, 'before', before_state,
      'after', jsonb_build_object('monthly_cents', p_monthly_cents, 'annual_discount_pct', coalesce(p_discount_pct, 0),
        'annual_deadline', p_deadline, 'sibling_discount_pct', coalesce(p_sibling_pct, 0), 'sibling_discount_from', coalesce(p_sibling_from, 2))));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_ledger_entry_account(p_entry_id uuid, p_account_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid; old_account uuid;
begin
  select group_id, account_id into entry_group, old_account from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.has_permission(entry_group, 'extrato:conciliar') then raise exception 'lancamento_nao_encontrado_ou_sem_permissao'; end if;
  if p_account_id is null or not exists (select 1 from public.accounts where id = p_account_id and group_id = entry_group and active) then
    raise exception 'conta_invalida';
  end if;
  if p_account_id = old_account then return; end if;
  update public.ledger_entries set account_id = p_account_id, updated_at = now() where id = p_entry_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.account_changed', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('from', old_account, 'to', p_account_id));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_ledger_entry_outside_statement(p_entry_id uuid, p_outside boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare entry_group uuid;
begin
  select group_id into entry_group from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.has_permission(entry_group, 'extrato:conciliar') then raise exception 'lancamento_nao_encontrado_ou_sem_permissao'; end if;
  if coalesce(p_outside, false) and exists (select 1 from public.reconciliation_links where ledger_entry_id = p_entry_id) then
    raise exception 'o_lancamento_esta_conciliado_com_o_extrato_desfaca_o_vinculo';
  end if;
  update public.ledger_entries set outside_statement = coalesce(p_outside, false), updated_at = now() where id = p_entry_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.outside_statement', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('outside_statement', coalesce(p_outside, false)));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_payment_method_active(p_payment_method_id uuid, p_active boolean) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare method_group uuid;
begin
  select group_id into method_group from public.payment_methods where id = p_payment_method_id for update;
  if method_group is null or not public.has_permission(method_group, 'financeiro:configurar') then raise exception 'forma_de_pagamento_nao_encontrada_ou_sem_permissao'; end if;
  update public.payment_methods set active = coalesce(p_active, false) where id = p_payment_method_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (method_group, auth.uid(), case when p_active then 'payment_method.activated' else 'payment_method.deactivated' end,
    'payment_method', p_payment_method_id::text, jsonb_build_object('active', coalesce(p_active, false)));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_payment_method_default_account(p_payment_method_id uuid, p_account_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare method_group uuid; previous uuid;
begin
  select group_id, default_account_id into method_group, previous from public.payment_methods where id = p_payment_method_id for update;
  if method_group is null or not public.has_permission(method_group, 'financeiro:configurar') then raise exception 'forma_de_pagamento_nao_encontrada_ou_sem_permissao'; end if;
  if p_account_id is not null and not exists (select 1 from public.accounts where id = p_account_id and group_id = method_group and active) then
    raise exception 'conta_invalida';
  end if;
  update public.payment_methods set default_account_id = p_account_id where id = p_payment_method_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (method_group, auth.uid(), 'payment_method.default_account_set', 'payment_method', p_payment_method_id::text,
    jsonb_build_object('from', previous, 'to', p_account_id));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare provisional_amount integer;
begin
  if not public.has_permission(p_group_id, 'mensalidades:configurar') then
    raise exception 'sem_permissao_para_alterar_as_configuracoes_de_registro';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('registration_settings:' || p_group_id, 0));
  select provisional_amount_cents into provisional_amount
    from public.registration_settings where group_id = p_group_id;
  perform public.set_registration_settings(
    p_group_id, p_amount_cents, p_expense_category_id, p_income_category_id, provisional_amount);
end;
$$;

CREATE OR REPLACE FUNCTION public.set_registration_settings(p_group_id uuid, p_amount_cents integer, p_expense_category_id uuid, p_income_category_id uuid, p_provisional_amount_cents integer) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare before_state jsonb;
begin
  if not public.has_permission(p_group_id, 'mensalidades:configurar') then
    raise exception 'sem_permissao_para_alterar_as_configuracoes_de_registro';
  end if;
  if p_expense_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_expense_category_id and group_id = p_group_id and active and kind = 'despesa' and parent_id is not null
  ) then raise exception 'escolha_uma_rubrica_de_despesa_ativa'; end if;
  if p_income_category_id is not null and not exists (
    select 1 from public.categories
    where id = p_income_category_id and group_id = p_group_id and active and kind = 'receita' and parent_id is not null
  ) then raise exception 'escolha_uma_rubrica_de_receita_ativa'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('registration_settings:' || p_group_id, 0));
  select to_jsonb(s) - 'group_id' into before_state from public.registration_settings s where s.group_id = p_group_id;
  insert into public.registration_settings(group_id, amount_cents, expense_category_id, income_category_id, provisional_amount_cents)
  values (p_group_id, p_amount_cents, p_expense_category_id, p_income_category_id, p_provisional_amount_cents)
  on conflict (group_id) do update set amount_cents = excluded.amount_cents,
    expense_category_id = excluded.expense_category_id, income_category_id = excluded.income_category_id,
    provisional_amount_cents = excluded.provisional_amount_cents;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'registration.settings_updated', 'group', p_group_id::text,
    jsonb_build_object('before', before_state, 'after', jsonb_build_object(
      'amount_cents', p_amount_cents, 'expense_category_id', p_expense_category_id,
      'income_category_id', p_income_category_id, 'provisional_amount_cents', p_provisional_amount_cents)));
end;
$$;

CREATE OR REPLACE FUNCTION public.set_split_document(p_group_id uuid, p_split_ids uuid[], p_document text, p_file boolean) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_split_ids, 'rateio');
  clean_document text := nullif(btrim(p_document), '');
  changed record;
  total integer := 0;
begin
  if not public.has_permission(p_group_id, 'financeiro:revisar-lancamentos') then raise exception 'sem_permissao_para_documentar_rateios'; end if;
  if clean_document is null or char_length(clean_document) > 60 then
    raise exception 'informe_um_numero_de_documento_de_ate_60_caracteres';
  end if;

  perform 1 from public.ledger_entries e
    where e.group_id = p_group_id and exists (select 1 from public.entry_splits s where s.entry_id = e.id and s.id = any(ids))
    order by e.id for update;
  if (select count(*) from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
      where e.group_id = p_group_id and s.id = any(ids)) <> cardinality(ids) then
    raise exception 'um_dos_rateios_selecionados_mudou_ou_nao_esta_acessivel';
  end if;
  if exists (select 1 from public.entry_splits where id = any(ids) and revenue_invoice_id is not null) then
    raise exception 'ha_rateios_com_nota_fiscal_ja_vinculada_retire_esses_rateios';
  end if;

  for changed in
    with previous as (
      select s.id, s.entry_id, s.document,
        s.document_filed as filed
      from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
      where e.group_id = p_group_id and s.id = any(ids)
    )
    update public.entry_splits s
    set document = clean_document, document_filed = case when p_file then true else s.document_filed end
    from previous p
    where p.id = s.id and (s.document is distinct from clean_document or (p_file and not p.filed))
    returning s.id, s.entry_id, p.document as previous_document, p.filed as previous_filed,
      (p.filed or coalesce(p_file, false)) as filed
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.split_document_changed', 'ledger_entry', changed.entry_id::text,
      jsonb_build_object('split_id', changed.id, 'before', changed.previous_document, 'after', clean_document,
        'before_filed', changed.previous_filed, 'filed', changed.filed));
    total := total + 1;
  end loop;
  return total;
end;
$$;

CREATE OR REPLACE FUNCTION public.set_split_documents_filed(p_group_id uuid, p_split_ids uuid[], p_filed boolean) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  ids uuid[] := public.bulk_ids(p_split_ids, 'rateio');
  changed record;
  total integer := 0;
begin
  if not public.has_permission(p_group_id, 'financeiro:revisar-lancamentos') then raise exception 'sem_permissao_para_documentar_rateios'; end if;
  if p_filed is null then raise exception 'escolha_arquivado_ou_pendente'; end if;
  perform 1 from public.ledger_entries e
    where e.group_id = p_group_id and exists (select 1 from public.entry_splits s where s.entry_id = e.id and s.id = any(ids))
    order by e.id for update;
  if (select count(*) from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id
      where e.group_id = p_group_id and s.id = any(ids)) <> cardinality(ids) then
    raise exception 'um_dos_rateios_selecionados_mudou_ou_nao_esta_acessivel';
  end if;
  for changed in
    update public.entry_splits s set document_filed = p_filed
    from public.ledger_entries e
    where e.id = s.entry_id and e.group_id = p_group_id and s.id = any(ids)
      and s.revenue_invoice_id is null and s.document_filed is distinct from p_filed
    returning s.id, s.entry_id
  loop
    insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
    values (p_group_id, auth.uid(), 'ledger_entry.document_filed', 'ledger_entry', changed.entry_id::text,
      jsonb_build_object('split_id', changed.id, 'filed', p_filed));
    total := total + 1;
  end loop;
  return total;
end;
$$;

CREATE OR REPLACE FUNCTION public.unlink_reconciliation(p_statement_line_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare line_group uuid; set_ids uuid[];
begin
  select group_id into line_group from public.statement_lines where id = p_statement_line_id for update;
  if line_group is null or not public.has_permission(line_group, 'extrato:conciliar') then raise exception 'linha_do_extrato_nao_encontrada_ou_sem_permissao'; end if;
  select array_agg(distinct link_set_id) into set_ids from public.reconciliation_links where statement_line_id = p_statement_line_id;
  if set_ids is null then raise exception 'a_linha_nao_esta_conciliada'; end if;
  perform public.dissolve_reconciliation_sets(set_ids, 'desfeito');
end;
$$;

CREATE OR REPLACE FUNCTION public.update_account(p_account_id uuid, p_name text, p_kind public.account_kind, p_bank text, p_branch text, p_number text, p_opening_balance_cents bigint, p_opening_date date, p_ledger_code text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare account_group uuid; before_state jsonb;
begin
  select group_id into account_group from public.accounts where id = p_account_id for update;
  if account_group is null or not public.has_permission(account_group, 'financeiro:configurar') then raise exception 'conta_nao_encontrada_ou_sem_permissao'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'informe_o_nome_da_conta'; end if;
  if exists (select 1 from public.accounts where group_id = account_group and id <> p_account_id and lower(name) = lower(trim(p_name))) then
    raise exception 'ja_existe_uma_conta_com_esse_nome';
  end if;
  before_state := public.account_snapshot(p_account_id);
  update public.accounts set
    name = trim(p_name),
    kind = coalesce(p_kind, kind),
    bank = nullif(trim(p_bank), ''),
    branch = nullif(trim(p_branch), ''),
    number = nullif(trim(p_number), ''),
    opening_balance_cents = coalesce(p_opening_balance_cents, 0),
    opening_date = p_opening_date,
    ledger_code = nullif(trim(p_ledger_code), ''),
    updated_at = now()
  where id = p_account_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (account_group, auth.uid(), 'account.updated', 'account', p_account_id::text,
    jsonb_build_object('before', before_state, 'after', public.account_snapshot(p_account_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.update_category(p_category_id uuid, p_parent_id uuid, p_name text, p_ledger_code text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare cat public.categories; parent public.categories; before_state jsonb; subtree uuid[]; height int;
begin
  select * into cat from public.categories where id = p_category_id for update;
  if cat.id is null or not public.has_permission(cat.group_id, 'financeiro:configurar') then raise exception 'rubrica_nao_encontrada_ou_sem_permissao'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 100 then raise exception 'informe_um_nome_com_2_a_100_caracteres'; end if;
  before_state := public.category_snapshot(p_category_id);
  if p_parent_id is distinct from cat.parent_id then
    if cat.parent_id is null and cat.code is not null then raise exception 'as_rubricas_raiz_1_receitas_2_despesas_nao_mudam_de_lugar'; end if;
    if p_parent_id is null then raise exception 'escolha_a_rubrica_pai'; end if;
    select array_agg(id), max(depth) into subtree, height from public.category_subtree(p_category_id);
    if p_parent_id = any(subtree) then raise exception 'uma_rubrica_nao_pode_ficar_dentro_dela_mesma'; end if;
    parent := public.check_category_parent(cat.group_id, p_parent_id, height);
    perform public.check_category_kind_fits(subtree, parent.kind);
    update public.categories set parent_id = parent.id, position = public.next_category_position(parent.id) where id = p_category_id;
  end if;
  update public.categories set name = trim(p_name), ledger_code = nullif(trim(p_ledger_code), '') where id = p_category_id;
  perform public.renumber_categories(cat.group_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (cat.group_id, auth.uid(), 'category.updated', 'category', p_category_id::text,
    jsonb_build_object('before', before_state, 'after', public.category_snapshot(p_category_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.update_debt_line(p_id uuid, p_debt_date date, p_amount_cents bigint, p_category_id uuid, p_description text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old public.debts; before_state jsonb; clean_description text := nullif(trim(p_description), '');
begin
  select * into old from public.debts where id = p_id for update;
  if old.id is null or not public.has_permission(old.group_id, 'dividas:editar') then raise exception 'divida_nao_encontrada_ou_sem_permissao'; end if;
  if p_debt_date is null then raise exception 'informe_a_data_da_divida'; end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'informe_um_valor_maior_que_zero'; end if;
  if not exists (select 1 from public.categories where id = p_category_id and group_id = old.group_id and kind = 'receita') then
    raise exception 'escolha_a_rubrica_de_receita_da_divida';
  end if;
  if clean_description is null or char_length(clean_description) not between 2 and 200 then raise exception 'descricao_de_2_a_200_caracteres'; end if;
  if (old.fee_record_id is not null or old.origin = 'venda') and (old.amount_cents <> p_amount_cents or old.category_id <> p_category_id) then
    raise exception '%', public.err('divida_de_valor_e_rubrica_vem_da_origem', jsonb_build_array(case when old.fee_record_id is not null then 'mensalidade' else 'venda' end));
  end if;
  if old.category_id <> p_category_id and exists (select 1 from public.entry_splits where debt_id = p_id) then
    raise exception 'a_divida_ja_tem_pagamento_a_rubrica_nao_muda';
  end if;
  if p_amount_cents < public.debt_paid_cents(p_id) then raise exception 'o_valor_nao_pode_ficar_abaixo_do_que_ja_foi_pago'; end if;
  before_state := public.debt_snapshot(p_id);
  update public.debts set debt_date = p_debt_date, amount_cents = p_amount_cents, category_id = p_category_id, description = clean_description,
    updated_by = auth.uid(), updated_at = now()
  where id = p_id;
  perform public.debt_settle_fee(p_id);
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (old.group_id, auth.uid(), 'debt.updated', 'debt', p_id::text, jsonb_build_object('before', before_state, 'after', public.debt_snapshot(p_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.update_ledger_entry(p_entry_id uuid, p_entry_date date, p_name text, p_payment_method_id uuid, p_document text, p_document_filed boolean, p_total_cents bigint, p_splits jsonb, p_account_id uuid DEFAULT NULL::uuid, p_notes text DEFAULT NULL::text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare split_documents jsonb;
  entry_group uuid;
  old_payment_method uuid;
  old_account uuid;
  before_state jsonb;
  documents_per_split boolean;
begin
  select group_id, payment_method_id, account_id into entry_group, old_payment_method, old_account
  from public.ledger_entries where id = p_entry_id for update;
  if entry_group is null or not public.has_permission(entry_group, 'financeiro:lancar') then raise exception 'lancamento_nao_encontrado_ou_sem_permissao'; end if;
  if public.entry_touches_debts(p_entry_id, p_splits) and not public.has_permission(entry_group, 'dividas:ver-nomes') then
    raise exception 'sem_permissao_para_lancar_dividas';
  end if;
  perform public.validate_entry_totals(p_total_cents, p_splits);
  if not exists (
    select 1 from public.payment_methods where id = p_payment_method_id and group_id = entry_group
      and (active or id = old_payment_method)
  ) then raise exception 'forma_de_pagamento_invalida'; end if;
  if p_account_id is not null and not exists (
    select 1 from public.accounts where id = p_account_id and group_id = entry_group and (active or id = old_account)
  ) then raise exception 'conta_invalida'; end if;

  if char_length(p_notes) > 2000 then raise exception 'observacoes_no_maximo_2_000_caracteres'; end if;

  before_state := public.ledger_entry_snapshot(p_entry_id);

  -- Chamadas antigas ainda podem informar um documento comum. O formulário envia os dois campos em cada rateio.
  select not exists (
    select 1 from jsonb_array_elements(p_splits) split
    where coalesce(split->>'kind', 'rateio') <> 'divida'
      and not (split ? 'document' and split ? 'document_filed')
  ) into documents_per_split;

  update public.ledger_entries set
    entry_date = p_entry_date,
    name = trim(p_name),
    account_id = coalesce(p_account_id, old_account),
    payment_method_id = p_payment_method_id,
    document = case when documents_per_split then document else nullif(trim(p_document), '') end,
    document_filed = case when documents_per_split then document_filed else coalesce(p_document_filed, false) end,
    total_cents = p_total_cents,
    notes = nullif(trim(p_notes), ''),
    updated_at = now()
  where id = p_entry_id;

  select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) into split_documents from public.entry_splits s where s.entry_id = p_entry_id;
  if documents_per_split then
    select coalesce(jsonb_agg(value - 'document' - 'document_filed'), '[]'::jsonb)
    into split_documents from jsonb_array_elements(split_documents);
  end if;
  delete from public.entry_splits where entry_id = p_entry_id;
  perform public.write_entry_splits(p_entry_id, entry_group, p_splits, before_state->'splits');
  perform public.restore_split_documents(p_entry_id, split_documents, (before_state->>'document_filed')::boolean = coalesce(p_document_filed, false), (before_state->>'entry_date')::date = p_entry_date);
  perform public.sync_entry_sales(p_entry_id);

  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (entry_group, auth.uid(), 'ledger_entry.updated', 'ledger_entry', p_entry_id::text,
    jsonb_build_object('before', before_state, 'after', public.ledger_entry_snapshot(p_entry_id)));
end;
$$;

CREATE OR REPLACE FUNCTION public.update_payment_method(p_payment_method_id uuid, p_name text) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare method_group uuid; previous text;
begin
  select group_id, name into method_group, previous from public.payment_methods where id = p_payment_method_id for update;
  if method_group is null or not public.has_permission(method_group, 'financeiro:configurar') then raise exception 'forma_de_pagamento_nao_encontrada_ou_sem_permissao'; end if;
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'informe_um_nome_com_2_a_60_caracteres'; end if;
  if exists (select 1 from public.payment_methods where group_id = method_group and id <> p_payment_method_id and lower(name) = lower(trim(p_name))) then
    raise exception 'ja_existe_uma_forma_de_pagamento_com_esse_nome';
  end if;
  update public.payment_methods set name = trim(p_name) where id = p_payment_method_id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (method_group, auth.uid(), 'payment_method.updated', 'payment_method', p_payment_method_id::text,
    jsonb_build_object('from', previous, 'to', trim(p_name)));
end;
$$;

CREATE OR REPLACE FUNCTION public.delete_account(p_account_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare account public.accounts%rowtype; cleared int := 0;
begin
  select * into account from public.accounts where id = p_account_id for update;
  if account.id is null or not public.has_permission(account.group_id, 'financeiro:configurar') then raise exception 'conta_nao_encontrada_ou_sem_permissao'; end if;
  if exists (select 1 from public.ledger_entries where account_id = account.id)
    or exists (select 1 from public.statement_lines where account_id = account.id)
    or exists (select 1 from public.statement_imports where account_id = account.id) then
    raise exception 'conta_em_uso_nao_pode_ser_excluida';
  end if;
  select count(*) into cleared from public.payment_methods where default_account_id = account.id;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (account.group_id, auth.uid(), 'account.deleted', 'account', account.id::text,
    jsonb_build_object('name', account.name, 'kind', account.kind, 'bank', account.bank, 'branch', account.branch,
      'number', account.number, 'opening_balance_cents', account.opening_balance_cents, 'opening_date', account.opening_date,
      'ledger_code', account.ledger_code, 'active', account.active, 'cleared_payment_method_defaults', cleared));
  delete from public.accounts where id = account.id;
end;
$$;

CREATE OR REPLACE FUNCTION public.delete_payment_method(p_payment_method_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare method public.payment_methods%rowtype;
begin
  select * into method from public.payment_methods where id = p_payment_method_id for update;
  if method.id is null or not public.has_permission(method.group_id, 'financeiro:configurar') then raise exception 'forma_de_pagamento_nao_encontrada_ou_sem_permissao'; end if;
  if exists (select 1 from public.ledger_entries where payment_method_id = method.id) then
    raise exception 'forma_de_pagamento_em_uso_nao_pode_ser_excluida';
  end if;
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (method.group_id, auth.uid(), 'payment_method.deleted', 'payment_method', method.id::text,
    jsonb_build_object('name', method.name, 'active', method.active, 'default_account_id', method.default_account_id));
  delete from public.payment_methods where id = method.id;
end;
$$;

CREATE OR REPLACE FUNCTION public.finance_publication_set(p_group_id uuid, p_until date) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare old date;
begin
  if not public.has_permission(p_group_id, 'site:publicar-contas') then raise exception 'so_o_administrador_do_financeiro_publica_as_contas'; end if;
  -- só mês encerrado: o mês corrente ainda recebe lançamentos
  if p_until is not null and (extract(day from p_until + 1) <> 1
      or p_until >= date_trunc('month', now() at time zone 'America/Sao_Paulo')::date) then
    raise exception 'publique_ate_um_mes_encerrado';
  end if;
  select finance_until into old from public.site_publication where group_id = p_group_id for update;
  if old is not distinct from p_until then return; end if;
  insert into public.site_publication(group_id, finance_until) values (p_group_id, p_until)
  on conflict (group_id) do update set finance_until = excluded.finance_until, updated_at = now();
  insert into public.audit_events(group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group_id, auth.uid(), 'finance_publication.set', 'group', p_group_id::text,
    jsonb_build_object('before', jsonb_build_object('finance_until', old),
                       'after', jsonb_build_object('finance_until', p_until)));
end;
$$;

create or replace function public.adjustable_permissions() returns text[]
language sql immutable set search_path to ''
as $$
  select array[
    'financeiro:ver-resumo', 'financeiro:ver-lancamentos', 'financeiro:lancar', 'financeiro:revisar-lancamentos',
    'financeiro:editar-em-lote', 'financeiro:configurar', 'extrato:conciliar', 'recibos:ver', 'recibos:emitir', 'recibos:configurar',
    'mensalidades:ver', 'mensalidades:editar', 'mensalidades:configurar', 'dividas:ver', 'dividas:ver-nomes', 'dividas:editar',
    'site:publicar-contas',
    'controle:editar', 'presenca:responder-por-outros',
    'acoes:ver', 'acoes:marcar-minhas', 'acoes:marcar-todas', 'acoes:criar', 'acoes:editar-acoes', 'acoes:editar-eventos',
    'acoes:revisar-acoes', 'acoes:planejar', 'acoes:configurar',
    'espacos:reservar-para-todos', 'espacos:confirmar-reservas', 'espacos:configurar',
    'usuarios:gerenciar', 'dados:exportar', 'dados:importar'
  ];
$$;

create or replace function public.can_open_finance(p_group_id uuid) returns boolean
language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.membership_permissions where group_id = p_group_id and user_id = auth.uid()
    and permission in ('financeiro:ver-resumo', 'mensalidades:ver', 'mensalidades:configurar', 'dividas:ver', 'site:publicar-contas'));
$$;

create or replace function public.can_create_debts(p_group_id uuid) returns boolean
language sql stable security definer set search_path to ''
as $$
  select public.has_permission(p_group_id, 'dividas:editar')
    or (public.has_permission(p_group_id, 'financeiro:lancar') and public.has_permission(p_group_id, 'dividas:ver-nomes'));
$$;

create or replace function public.can_import_finance(p_group_id uuid) returns boolean
language sql stable security definer set search_path to ''
as $$
  select not exists (
    select 1 from unnest(array['financeiro:editar-em-lote', 'financeiro:configurar', 'mensalidades:editar', 'mensalidades:configurar',
      'dividas:editar']) code
    where not public.has_permission(p_group_id, code)
  );
$$;

create or replace function public.entry_touches_debts(p_entry_id uuid, p_splits jsonb) returns boolean
language sql stable security definer set search_path to ''
as $$
  select exists (select 1 from public.entry_splits where entry_id = p_entry_id and debt_id is not null)
    or exists (select 1 from public.debts where origin_entry_id = p_entry_id)
    or exists (select 1 from jsonb_array_elements(coalesce(p_splits, '[]')) split
      where split->>'kind' = 'divida' or nullif(split->>'debt_id', '') is not null);
$$;

create or replace function public.can_see_statement_documents(p_group_id uuid) returns boolean
language sql stable security definer set search_path to ''
as $$
  select public.has_permission(p_group_id, 'extrato:conciliar') or public.has_permission(p_group_id, 'recibos:emitir');
$$;

create or replace function public.mask_cpf(p_text text) returns text
language sql immutable set search_path to ''
as $$
  select regexp_replace(p_text, '(?<![0-9A-Za-z.-])([0-9]{3}|[*•]{3})[.]?[0-9]{3}[.]?[0-9]{3}-?([0-9]{2}|[*•]{2})(?![0-9A-Za-z-])', '***', 'g');
$$;

create or replace function public.entry_statement_lines(p_entry_id uuid) returns table(statement_line_id uuid, line_date date, line_time time,
  line_description text, line_kind text, line_counterparty text, line_amount_cents bigint, line_external_id text, line_trn_type text)
language sql stable security definer set search_path to ''
as $$
  select l.id, l.line_date, l.line_time, case when d.sees then l.description else public.mask_cpf(l.description) end, l.kind,
    case when d.sees then l.counterparty else public.mask_cpf(l.counterparty) end, l.amount_cents, l.external_id, l.trn_type
  from public.reconciliation_links rl
  join public.statement_lines l on l.id = rl.statement_line_id
  cross join lateral (select public.can_see_statement_documents(l.group_id) as sees) d
  where rl.ledger_entry_id = p_entry_id and public.can_read_finance(l.group_id)
  order by l.line_date, l.line_time nulls last, l.seq;
$$;

create or replace function public.finance_usage(p_group_id uuid) returns table(kind text, id uuid, uses bigint)
language sql stable security definer set search_path to ''
as $$
  select u.kind, u.id, count(*) from (
    select 'rubrica' as kind, s.category_id as id from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id where e.group_id = p_group_id
    union all select 'forma', e.payment_method_id from public.ledger_entries e where e.group_id = p_group_id
    union all select 'conta', e.account_id from public.ledger_entries e where e.group_id = p_group_id
    union all select 'extrato', l.account_id from public.statement_lines l where l.group_id = p_group_id
  ) u where public.can_open_finance(p_group_id) group by u.kind, u.id;
$$;

create or replace function public.fee_year_data(p_group_id uuid, p_year integer) returns jsonb
language plpgsql stable security definer set search_path to ''
as $$
declare
  full_ boolean := public.has_permission(p_group_id, 'mensalidades:ver');
  reads_relatives boolean := public.can_read_associates(p_group_id);
  reads_entries boolean := public.can_read_finance(p_group_id);
  salt text := gen_random_uuid()::text;
begin
  if not full_ and not public.has_permission(p_group_id, 'financeiro:ver-resumo') then
    return null;
  end if;
  return (
    with people as materialized (
      select a.*, s.name as section, p.name as patrol,
        case when full_ then a.id else md5(salt || a.id)::uuid end as key,
        row_number() over (order by a.birth_date nulls last, a.name, a.id)::int as age_rank
      from public.associates a left join public.sections s on s.id = a.section_id left join public.patrols p on p.id = a.patrol_id
      where a.group_id = p_group_id and a.deletion_due_on is null
    ), fee_categories as materialized (select public.fee_category_ids(p_group_id) as ids)
    select jsonb_build_object(
      'associates', coalesce((select jsonb_agg(jsonb_build_object('id', key, 'name', case when full_ then name else '' end, 'branch', branch,
          'section', section, 'patrol', patrol, 'active', active, 'registration', registration, 'definitiveOn', definitive_on,
          'birth_date', case when full_ then birth_date when birth_date is not null then date '1900-01-01' + age_rank end) order by name, id) from people), '[]'),
      'individual', coalesce((select jsonb_agg(jsonb_build_object('associate_id', x.key, 'monthly_cents', f.monthly_cents,
          'reason', case when full_ then f.reason else '' end) order by x.key)
        from public.fee_associate_prices f join people x on x.id = f.associate_id where f.year = p_year), '[]'),
      'movements', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'associate_id', x.key, 'movement_date', m.movement_date, 'kind', m.kind,
          'reason', case when full_ then m.reason end) order by m.movement_date, m.id)
        from public.associate_movements m join people x on x.id = m.associate_id), '[]'),
      'records', coalesce((select jsonb_agg(jsonb_build_object('associate_id', x.key, 'month', r.month, 'status', r.status,
          'note', case when full_ then r.note end, 'split_ids', coalesce((select jsonb_agg(rs.split_id order by rs.split_id)
            from public.fee_record_splits rs where rs.fee_record_id = r.id), '[]')) order by x.key, r.month)
        from public.fee_records r join people x on x.id = r.associate_id where r.year = p_year), '[]'),
      'exemptions', coalesce((select jsonb_agg(jsonb_build_object('associate_id', x.key, 'reason', case when full_ then f.reason else '' end) order by x.key)
        from public.fee_exemptions f join people x on x.id = f.associate_id where f.year = p_year), '[]'),
      'adult_payers', coalesce((select jsonb_agg(x.key) from public.fee_adult_payers f join people x on x.id = f.associate_id where f.year = p_year), '[]'),
      'splits', coalesce((select jsonb_agg(jsonb_build_object('split_id', s.id, 'associate_id', x.key,
          'entry_id', case when full_ and reads_entries then e.id end, 'entry_date', e.entry_date, 'amount_cents', s.amount_cents,
          'description', case when full_ then s.description else '' end,
          'linked_periods', coalesce((select jsonb_agg(r.year * 100 + r.month order by r.year, r.month)
            from public.fee_record_splits rs join public.fee_records r on r.id = rs.fee_record_id where rs.split_id = s.id), '[]')) order by e.entry_date, s.id)
        from public.entry_splits s join public.ledger_entries e on e.id = s.entry_id join people x on x.id = s.associate_id cross join fee_categories c
        where e.group_id = p_group_id and s.category_id = any (c.ids)
          and e.entry_date between make_date(p_year - 1, 1, 1) and make_date(p_year + 1, 12, 31)), '[]'),
      -- quem paga: agrupa irmãos para o desconto; o nome do familiar é da ficha, só para quem a lê
      'payers', coalesce((select jsonb_agg(jsonb_build_object('associate_id', x.key, 'relative_id', md5(salt || r.id)::uuid,
          'relative_name', case when full_ and reads_relatives then r.name end, 'relative_associate_id', y.key) order by r.name, x.key)
        from public.relative_links l join people x on x.id = l.associate_id join public.relatives r on r.id = l.relative_id
          left join people y on y.id = r.associate_id where l.financial), '[]')
    ));
end;
$$;

create or replace function public.finance_entry_range(p_group_id uuid) returns table(first_date date, last_date date)
language sql stable security definer set search_path to ''
as $$
  select min(entry_date), max(entry_date) from public.ledger_entries
  where group_id = p_group_id and public.can_open_finance(p_group_id);
$$;

revoke all on function public.can_open_finance(uuid) from public;
grant execute on function public.can_open_finance(uuid) to authenticated;
revoke all on function public.can_create_debts(uuid) from public;
grant execute on function public.can_create_debts(uuid) to authenticated;
revoke all on function public.can_import_finance(uuid) from public;
grant execute on function public.can_import_finance(uuid) to authenticated;
revoke all on function public.entry_touches_debts(uuid, jsonb) from public;
revoke all on function public.can_see_statement_documents(uuid) from public;
revoke all on function public.mask_cpf(text) from public;
revoke all on function public.entry_statement_lines(uuid) from public;
grant execute on function public.entry_statement_lines(uuid) to authenticated;
revoke all on function public.finance_usage(uuid) from public;
grant execute on function public.finance_usage(uuid) to authenticated;
revoke all on function public.fee_year_data(uuid, integer) from public;
grant execute on function public.fee_year_data(uuid, integer) to authenticated;
revoke all on function public.finance_entry_range(uuid) from public;
grant execute on function public.finance_entry_range(uuid) to authenticated;

CREATE OR REPLACE VIEW public.finance_associate_rows WITH (security_barrier='true') AS
 SELECT a.id, a.group_id, a.name, a.branch, a.active, a.section_id, s.name AS section, a.patrol_id
   FROM public.associates a
     LEFT JOIN public.sections s ON s.id = a.section_id
  WHERE a.deletion_due_on IS NULL AND a.group_id = ANY ((SELECT public.my_group_ids('finance_people'::text))::uuid[]);
CREATE OR REPLACE VIEW public.statement_line_refs WITH (security_barrier='true') AS
 SELECT l.id, l.group_id, l.external_id, l.line_date, l.line_time, l.seq
   FROM public.statement_lines l
  WHERE l.group_id = ANY ((SELECT public.my_group_ids('read_finance'::text))::uuid[]);
CREATE OR REPLACE VIEW public.ledger_entry_rows WITH (security_invoker='true') AS
 SELECT e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.created_at,
    e.name,
    e.account_id,
    acc.name AS account_name,
    acc.ledger_code AS account_ledger_code,
    e.payment_method_id,
    pm.name AS payment_method_name,
    sp.document,
    COALESCE(sp.document_filed, e.document_filed) AS document_filed,
    e.total_cents,
    sp.split_count,
    COALESCE(sp.category_ids, '{}'::uuid[]) AS category_ids,
    COALESCE(sp.associate_ids, '{}'::uuid[]) AS associate_ids,
    COALESCE(sp.has_split_without_associate, true) AS has_split_without_associate,
    x.external_ids,
    (EXISTS ( SELECT 1
           FROM public.reconciliation_links rl
          WHERE (rl.ledger_entry_id = e.id))) AS reconciled,
    e.outside_statement,
    concat_ws(' '::text, e.name, sp.descriptions, array_to_string(x.external_ids, ' '::text), e.notes, sp.associate_names) AS search_text,
    e.review_status,
    b.bank_time,
    b.bank_seq
   FROM (((((public.ledger_entries e
     JOIN public.payment_methods pm ON ((pm.id = e.payment_method_id)))
     JOIN public.accounts acc ON ((acc.id = e.account_id)))
     LEFT JOIN LATERAL ( SELECT CASE WHEN count(s.document) = count(*) AND min(s.document) = max(s.document) THEN min(s.document) END AS document,
            bool_and(((s.revenue_invoice_id IS NOT NULL) OR s.document_filed)) AS document_filed,
            (count(*))::integer AS split_count,
            array_agg(DISTINCT s.category_id) AS category_ids,
            array_agg(DISTINCT s.associate_id) FILTER (WHERE (s.associate_id IS NOT NULL)) AS associate_ids,
            bool_or((s.associate_id IS NULL)) AS has_split_without_associate,
            string_agg(s.description, ' '::text) AS descriptions,
            string_agg(DISTINCT a.name, ' '::text) AS associate_names
           FROM (public.entry_splits s
             LEFT JOIN public.finance_associate_rows a ON ((a.id = s.associate_id)))
          WHERE (s.entry_id = e.id)) sp ON (true))
     LEFT JOIN LATERAL ( SELECT COALESCE(array_agg(DISTINCT l.external_id ORDER BY l.external_id) FILTER (WHERE (l.external_id IS NOT NULL)), '{}'::text[]) AS external_ids
           FROM (public.reconciliation_links rl
             JOIN public.statement_line_refs l ON ((l.id = rl.statement_line_id)))
          WHERE (rl.ledger_entry_id = e.id)) x ON (true))
     LEFT JOIN LATERAL public.entry_bank_moment(e.id) b(bank_time, bank_seq) ON (true));
CREATE OR REPLACE VIEW public.entry_split_rows WITH (security_invoker='true') AS
 SELECT s.id AS split_id,
    e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.name AS entry_name,
    e.account_id,
    acc.name AS account_name,
    acc.ledger_code AS account_ledger_code,
    e.payment_method_id,
    pm.name AS payment_method_name,
    COALESCE(( SELECT ('NF '::text || i.number)
           FROM public.revenue_invoices i
          WHERE (i.id = s.revenue_invoice_id)), s.document) AS document,
    ((s.revenue_invoice_id IS NOT NULL) OR s.document_filed) AS document_filed,
    e.total_cents AS entry_total_cents,
    s.amount_cents,
    s.description,
    s.category_id,
    c.code AS category_code,
    c.name AS category_name,
    c.kind AS category_kind,
    c.ledger_code AS category_ledger_code,
    s.associate_id,
    a.name AS associate_name,
    x.external_ids,
    (EXISTS ( SELECT 1
           FROM public.reconciliation_links rl
          WHERE (rl.ledger_entry_id = e.id))) AS reconciled,
    e.outside_statement,
    concat_ws(' '::text, e.name, s.description, array_to_string(x.external_ids, ' '::text), e.notes, a.name) AS search_text,
    e.review_status,
    s.revenue_invoice_id,
    b.bank_time,
    b.bank_seq
   FROM (((((((public.entry_splits s
     JOIN public.ledger_entries e ON ((e.id = s.entry_id)))
     JOIN public.payment_methods pm ON ((pm.id = e.payment_method_id)))
     JOIN public.accounts acc ON ((acc.id = e.account_id)))
     JOIN public.categories c ON ((c.id = s.category_id)))
     LEFT JOIN public.finance_associate_rows a ON ((a.id = s.associate_id)))
     LEFT JOIN LATERAL ( SELECT COALESCE(array_agg(DISTINCT l.external_id ORDER BY l.external_id) FILTER (WHERE (l.external_id IS NOT NULL)), '{}'::text[]) AS external_ids
           FROM (public.reconciliation_links rl
             JOIN public.statement_line_refs l ON ((l.id = rl.statement_line_id)))
          WHERE (rl.ledger_entry_id = e.id)) x ON (true))
     LEFT JOIN LATERAL public.entry_bank_moment(e.id) b(bank_time, bank_seq) ON (true));
CREATE OR REPLACE VIEW public.donation_pending_rows WITH (security_invoker='true') AS
 WITH RECURSIVE donation_categories AS (
         SELECT categories.id
           FROM public.categories
          WHERE (categories.donation AND (categories.kind = 'receita'::public.category_kind))
        UNION
         SELECT c.id
           FROM (public.categories c
             JOIN donation_categories d_1 ON ((c.parent_id = d_1.id)))
        ), donations AS (
         SELECT s.entry_id,
            (sum(s.amount_cents))::bigint AS donation_cents
           FROM (public.entry_splits s
             JOIN donation_categories d_1 ON ((d_1.id = s.category_id)))
          GROUP BY s.entry_id
        )
 SELECT e.id AS entry_id,
    e.group_id,
    e.entry_date,
    e.name,
    d.donation_cents,
    (COALESCE(r.receipted_cents, (0)::numeric))::bigint AS receipted_cents
   FROM ((donations d
     JOIN public.ledger_entries e ON (((e.id = d.entry_id) AND (e.total_cents > 0))))
     LEFT JOIN LATERAL ( SELECT sum(donation_receipts.amount_cents) AS receipted_cents
           FROM public.donation_receipts
          WHERE ((donation_receipts.entry_id = e.id) AND (donation_receipts.kind = 'doacao'::text) AND (donation_receipts.canceled_at IS NULL))) r ON (true))
  WHERE ((e.group_id = ANY (( SELECT public.my_group_ids('read_receipts'::text) AS my_group_ids)::uuid[])) AND (d.donation_cents > 0) AND (COALESCE(r.receipted_cents, (0)::numeric) < (d.donation_cents)::numeric) AND (NOT (EXISTS ( SELECT 1
           FROM public.donation_receipt_waivers w
          WHERE (w.entry_id = e.id)))));
REVOKE ALL ON TABLE public.finance_associate_rows FROM PUBLIC, authenticated;
GRANT SELECT ON TABLE public.finance_associate_rows TO authenticated;
REVOKE ALL ON TABLE public.statement_line_refs FROM PUBLIC, authenticated;
GRANT SELECT ON TABLE public.statement_line_refs TO authenticated;

drop policy if exists "editors read debt accounts" on public.debt_accounts;
CREATE POLICY "editors read debt accounts" ON public.debt_accounts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_debtors'::text) AS my_group_ids)::uuid[])));
drop policy if exists "editors read debts" on public.debts;
CREATE POLICY "editors read debts" ON public.debts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_debtors'::text) AS my_group_ids)::uuid[])));
drop policy if exists "finance readers read adult payers" on public.fee_adult_payers;
CREATE POLICY "finance readers read adult payers" ON public.fee_adult_payers FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_fees'::text) AS my_group_ids)::uuid[])));
drop policy if exists "finance readers read associates" on public.associates;
drop policy if exists "finance readers read donation receipt waivers" on public.donation_receipt_waivers;
CREATE POLICY "finance readers read donation receipt waivers" ON public.donation_receipt_waivers FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_receipts'::text) AS my_group_ids)::uuid[])));
drop policy if exists "finance readers read donation receipts" on public.donation_receipts;
CREATE POLICY "finance readers read donation receipts" ON public.donation_receipts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_receipts'::text) AS my_group_ids)::uuid[])));
drop policy if exists "finance readers read donation signatures" on public.donation_signatures;
CREATE POLICY "finance readers read donation signatures" ON public.donation_signatures FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('read_receipts'::text) AS my_group_ids)::uuid[])));
drop policy if exists "finance readers read registration settings" on public.registration_settings;
CREATE POLICY "finance readers read registration settings" ON public.registration_settings FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('open_finance'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read accounts" on public.accounts;
CREATE POLICY "members read accounts" ON public.accounts FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('finance_summary'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read categories" on public.categories;
CREATE POLICY "members read categories" ON public.categories FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('open_finance'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read fee associate prices" on public.fee_associate_prices;
CREATE POLICY "members read fee associate prices" ON public.fee_associate_prices FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_fees'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
drop policy if exists "members read fee exemptions" on public.fee_exemptions;
CREATE POLICY "members read fee exemptions" ON public.fee_exemptions FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_fees'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
drop policy if exists "members read fee record splits" on public.fee_record_splits;
CREATE POLICY "members read fee record splits" ON public.fee_record_splits FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.fee_records r
  WHERE ((r.id = fee_record_splits.fee_record_id) AND (r.group_id = ANY (( SELECT public.my_group_ids('read_fees'::text) AS my_group_ids)::uuid[]))))));
drop policy if exists "members read fee records" on public.fee_records;
CREATE POLICY "members read fee records" ON public.fee_records FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_fees'::text) AS my_group_ids)::uuid[])) AND ((associate_id IS NULL) OR (NOT (associate_id = ANY (( SELECT public.quarantined_associate_ids() AS quarantined_associate_ids)::uuid[]))))));
drop policy if exists "members read fee settings" on public.fee_settings;
CREATE POLICY "members read fee settings" ON public.fee_settings FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('open_finance'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read fee year settings" on public.fee_year_settings;
CREATE POLICY "members read fee year settings" ON public.fee_year_settings FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('open_finance'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read import profiles" on public.import_profiles;
CREATE POLICY "members read import profiles" ON public.import_profiles FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('reconcile'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read payment methods" on public.payment_methods;
CREATE POLICY "members read payment methods" ON public.payment_methods FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('open_finance'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read reconciliation links" on public.reconciliation_links;
CREATE POLICY "members read reconciliation links" ON public.reconciliation_links FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.ledger_entries e
  WHERE ((e.id = reconciliation_links.ledger_entry_id) AND (e.group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[]))))));
drop policy if exists "members read reconciliation rejections" on public.reconciliation_rejections;
CREATE POLICY "members read reconciliation rejections" ON public.reconciliation_rejections FOR SELECT USING ((EXISTS ( SELECT 1
   FROM public.statement_lines l
  WHERE ((l.id = reconciliation_rejections.statement_line_id) AND (l.group_id = ANY (( SELECT public.my_group_ids('reconcile'::text) AS my_group_ids)::uuid[]))))));
drop policy if exists "members read sale items" on public.entry_sale_items;
CREATE POLICY "members read sale items" ON public.entry_sale_items FOR SELECT USING (((group_id = ANY (( SELECT public.my_group_ids('read_finance'::text) AS my_group_ids)::uuid[])) OR ((debt_id IS NOT NULL) AND (group_id = ANY (( SELECT public.my_group_ids('read_debtors'::text) AS my_group_ids)::uuid[])))));
drop policy if exists "members read statement imports" on public.statement_imports;
CREATE POLICY "members read statement imports" ON public.statement_imports FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('reconcile'::text) AS my_group_ids)::uuid[])));
drop policy if exists "members read statement lines" on public.statement_lines;
CREATE POLICY "members read statement lines" ON public.statement_lines FOR SELECT USING ((group_id = ANY (( SELECT public.my_group_ids('reconcile'::text) AS my_group_ids)::uuid[])));
drop policy if exists "module readers read site publication" on public.site_publication;
CREATE POLICY "module readers read site publication" ON public.site_publication FOR SELECT TO authenticated
  USING ((group_id = ANY (( SELECT public.my_group_ids('publish_finance'::text) AS my_group_ids)::uuid[]))
    OR (group_id = ANY (( SELECT public.my_group_ids('read_associates'::text) AS my_group_ids)::uuid[])));

drop function if exists public.can_admin_finance(uuid);
drop function if exists public.can_edit_group(uuid);
drop function if exists public.can_write_finance(uuid);

commit;
